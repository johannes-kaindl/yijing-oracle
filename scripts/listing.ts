/**
 * Aufnahmen für die Store-Bilder und den README-Clip: dunkel, ohne Sprachmodell, mit schmalem Panel. Die README-Bilder bleiben bei `shots.ts`.
 * Vertrag: `docs/images/README.md` § Store listing. Gemeinsame Schritte (dunkel, Fenstermaß, Herkunft, Bild samt JSON):
 * `tools/obsidian-cdp/listing.ts` im Dach.
 *
 * Die Lesung ist ein echter Wurf: Der Treiber wirft per Knopf, bis er die Regel in `passt` erfüllt, und schreibt die Zahl der Würfe in die
 * Herkunft. `Math.random` wird nicht angefasst. Das Motiv `wurf` (Sequenz) legt die Lesung in `out/listing/lesung.json` ab; alle
 * Standbilder holen genau diese Notiz über "Past readings" zurück, `wurf` läuft deshalb zuerst.
 *
 * ```bash
 * npm run build && npm run shots -- --setup
 * # Zweitinstanz mit eigenem Profil und Port, Lock, Arbeitsbaum committet (Dach: tools/obsidian-cdp/messlauf.sh, RUNNER=listing)
 * npm run listing -- --port <port> [--only wurf,ergebnis,ergebnis-mobil]
 * ```
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { argv, cwd, env, exit } from "node:process";

import { type Cdp, attachTo, bereiteInstanzVor, closeExtraLeaves, pollUntil, requireVisible } from "../../../tools/obsidian-cdp/cdp.js";
import { mobilAus, mobilEin } from "../../../tools/obsidian-cdp/chat-layout.js";
import { bereichSetzen, dunkelBereit, herkunftAus, nimmMotiv, sequenzSchrift, type Herkunft, type Motiv } from "../../../tools/obsidian-cdp/listing.js";
import type { Schritt } from "../../../tools/obsidian-cdp/sequenz.js";
import { aufnehmen, ergebnisSchreiben } from "../../../tools/obsidian-cdp/sequenz-aufnahme.js";
import type { Rect } from "../../../tools/obsidian-cdp/shot.js";
import { buildHerkunft, stagingVaultDir } from "../../../tools/obsidian-cdp/vault.js";

const PLUGIN_ID = "yijing-oracle";
const REPO_NAME = "yijing-oracle";
const VAULT_NAME = env.SMOKE_VAULT ?? REPO_NAME;
const OUT_DIR = "out/listing";
const LESUNG = join(OUT_DIR, "lesung.json");
const BEISPIEL = JSON.parse(readFileSync(join(cwd(), "docs/images/fixture/listing/beispiel.json"), "utf-8")) as { frage: string; namen: Record<string, string>; bevorzugt: [number, number][] };
/** Vier Bildpunkte je CSS-Pixel bei Zoom 1. */
const DICHTE = 4;
/** Panel wie in der rechten Seitenleiste; im Clip steht es schmal und hoch (höchstens 409 CSS-Pixel, sonst fällt 12-px-Schrift unter 26 px). */
const PANEL_BREITE = 340;
const CLIP_HOEHE = 408;
/** `vorher` und `nachher` stehen nebeneinander in einem 508 px breiten Kasten (höchstens 19,5-mal die Schrift): schmaler als Panel und Clip. */
const VORHER_BREITE = 214;
const NACHHER_BREITE = 300;
/** Würfe: zuerst nur freundliche Paare, ab `NUR_BEVORZUGT` alle Namen der Liste; `MAX_WUERFE` und `WURF_FRIST_MS` halten den Lauf unter 900 s. */
const NUR_BEVORZUGT = 400;
const MAX_WUERFE = 600;
const WURF_FRIST_MS = 360_000;
const TELEFON: Rect = { x: 0, y: 0, width: 440, height: 956 };
/** Kein Sprachmodell in diesem Stück: ein Endpunkt, an dem niemand hört, damit die Modellzeile keine Modelle eines echten Servers nennt. */
const KEIN_ENDPUNKT = "http://127.0.0.1:9";
const KONFIG = ["theme", "cssTheme", "showRibbon", "readableLineLength", "showInlineTitle", "propertiesInDocument", "defaultViewMode"];

const PANEL = `document.querySelector(".view-content.yijing-oracle")`;
/** Die Lesesicht der Notiz im Hauptbereich. */
const NOTIZ = `app.workspace.getMostRecentLeaf(app.workspace.rootSplit)?.view?.contentEl?.querySelector(".markdown-preview-view")`;

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const flag = (name: string): string | undefined => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
function erwarte(ok: unknown, was: string): asserts ok {
  if (!ok) throw new Error(was);
}
const js = (v: unknown): string => JSON.stringify(v);

/** Was das Panel gerade zeigt; `werte` sind die sechs Linien (6 bis 9), die unterste zuerst. */
interface Wurfbild { zusammenfassung: string; nummern: number[]; werte: number[]; regel: string }
interface Lesung { pfad: string; text: string; nummern: number[]; werte: number[]; wuerfe: number; ms_je_wurf: number }

/** Zuletzt gemessene Stelle, für das Diagnosebild. */
let diagnoseStelle = ".view-content.yijing-oracle";

// --- Prüfungen: jede wirft, dann entsteht kein Bild --------------------------

/** Der erste sichtbare Treffer von `ausdruck` (ein Element) als Rechteck; wirft ohne. */
async function kasten(cdp: Cdp, ausdruck: string, was: string): Promise<Rect> {
  const r = await cdp.evaluate<Rect | null>(`const e = ${ausdruck}; if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;`);
  erwarte(r, `${was}: nicht sichtbar`);
  return r;
}
const el = (selektor: string): string => `document.querySelector(${js(selektor)})`;

/** `ausdruck` steht ganz in `rahmen`. */
async function darin(cdp: Cdp, ausdruck: string, rahmen: Rect, was: string): Promise<Rect> {
  const r = await kasten(cdp, ausdruck, was);
  erwarte(r.x >= rahmen.x - 1 && r.y >= rahmen.y - 1 && r.x + r.width <= rahmen.x + rahmen.width + 1 && r.y + r.height <= rahmen.y + rahmen.height + 1,
    `${was}: liegt außerhalb des Ausschnitts (${js(r)} in ${js(rahmen)})`);
  return r;
}

async function textDa(cdp: Cdp, ausdruck: string, teile: string[]): Promise<void> {
  const text = await cdp.evaluate<string>(`return (${ausdruck})?.textContent ?? "";`);
  for (const t of teile) erwarte(text.includes(t), `„${t}“ fehlt (steht: ${text.slice(0, 200)})`);
}

async function diagnose(cdp: Cdp, name: string): Promise<void> {
  const ordner = env.LISTING_DIAGNOSE;
  if (!ordner) return;
  mkdirSync(ordner, { recursive: true });
  const bild = await cdp.send("Page.captureScreenshot", { format: "png" }) as { result?: { data?: string } };
  if (bild.result?.data) writeFileSync(join(ordner, `${name}.png`), Buffer.from(bild.result.data, "base64"));
  const html = await cdp.evaluate<string>(`return (${el(diagnoseStelle)} ?? document.body).outerHTML.slice(0, 200000);`);
  writeFileSync(join(ordner, `${name}.html`), html);
}

// --- Zustände ----------------------------------------------------------------

const zeigerWeg = (cdp: Cdp): Promise<unknown> => cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1, buttons: 0 });

/** Plugin neu laden (die Sitzung lebt im Plugin, nicht in der Ansicht), leeres Blatt im Hauptbereich, Panel in der rechten Leiste.
 *  Erst entladen, dann die Ansicht schließen: sonst fragt sie nach ungespeicherten Runden und der Dialog liegt im nächsten Bild. */
async function frisch(cdp: Cdp, sprache: "en" | "de" = "en"): Promise<void> {
  diagnoseStelle = ".view-content.yijing-oracle";
  await cdp.evaluate(`
    const p = app.plugins.plugins[${js(PLUGIN_ID)}];
    p.settings.readingLang = ${js(sprache)};
    p.settings.llm = { ...p.settings.llm, endpoints: [{ url: ${js(KEIN_ENDPUNKT)} }] };
    await p.saveSettings();
    await app.plugins.disablePlugin(${js(PLUGIN_ID)});
    app.workspace.detachLeavesOfType("yijing-oracle-panel");
    await app.plugins.enablePlugin(${js(PLUGIN_ID)});
    await new Promise((r) => setTimeout(r, 500));
    app.workspace.iterateRootLeaves((l) => { if (l.view.getViewType() !== "empty") l.setViewState({ type: "empty" }); });
    await new Promise((r) => setTimeout(r, 200));
    app.commands.executeCommandById(${js(`${PLUGIN_ID}:open-view`)});
    await new Promise((r) => setTimeout(r, 600));
    return true;
  `);
  await closeExtraLeaves(cdp);
  erwarte(await pollUntil<boolean>(cdp, `return Boolean(${PANEL}?.querySelector(".yijing-question"));`, 8000, 200), "Panel kam nicht zustande");
  erwarte(await cdp.evaluate<boolean>(`return !document.querySelector(".modal-container");`), "ein Dialog liegt über dem Fenster");
}

/**
 * Fenster so ziehen, dass die Notiz `haupt` und die rechte Leiste `breite` CSS-Pixel breit sind; `hoehe` zählt am Notizblatt.
 * Liefert das Rechteck des Panels.
 */
async function mitPanel(cdp: Cdp, haupt: number, hoehe: number, breite = PANEL_BREITE): Promise<Rect> {
  await cdp.evaluate(`app.workspace.rightSplit.expand(); app.workspace.rightSplit.setSize(${breite + 1}); await new Promise((r) => setTimeout(r, 500)); return true;`);
  const luecke = await cdp.evaluate<number>(`return app.workspace.rightSplit.containerEl.getBoundingClientRect().right - app.workspace.getMostRecentLeaf(app.workspace.rootSplit).view.contentEl.getBoundingClientRect().right;`);
  await bereichSetzen(cdp, Math.round(haupt + luecke), hoehe, { umfang: "mit-leiste" });
  const panel = await kasten(cdp, PANEL, "Panel");
  erwarte(Math.abs(panel.width - breite) <= 8, `Panel ist ${panel.width} statt ${breite} CSS-Pixel breit`);
  return panel;
}

/** Nur die Notiz, Seitenleisten zu. */
async function nurNotiz(cdp: Cdp, breite: number, hoehe: number): Promise<void> {
  // Nach dem Panel ist dessen Blatt noch aktiv; `bereichSetzen` misst das aktive Blatt.
  await cdp.evaluate(`app.workspace.rightSplit.collapse(); app.workspace.setActiveLeaf(app.workspace.getMostRecentLeaf(app.workspace.rootSplit), { focus: true }); await new Promise((r) => setTimeout(r, 400)); return true;`);
  await bereichSetzen(cdp, breite, hoehe);
}

async function setzeFrage(cdp: Cdp, frage: string): Promise<void> {
  await cdp.evaluate(`const q = ${PANEL}.querySelector(".yijing-question"); q.value = ${js(frage)}; q.dispatchEvent(new Event("input")); return true;`);
}

/**
 * Einmal den Wurf-Knopf drücken und warten, bis das Panel die neue Lesung gezeichnet hat.
 * Ein zweiter Wurf ohne Deutung ersetzt den ersten ohne Rückfrage (`hasUnsavedWork` im Plugin).
 */
async function einWurf(cdp: Cdp, frage: string): Promise<Wurfbild> {
  const bild = await cdp.evaluate<Wurfbild | null>(`
    const p = ${PANEL};
    p.querySelector(".yijing-reading")?.setAttribute("data-listing-alt", "1");
    const q = p.querySelector(".yijing-question");
    q.value = ${js(frage)};
    q.dispatchEvent(new Event("input"));
    p.querySelector(".yijing-controls > .yijing-actions button").click();
    for (let i = 0; i < 300; i++) {
      const box = p.querySelector(".yijing-reading:not([data-listing-alt])");
      if (box && box.querySelectorAll(".yijing-line").length === 6) {
        const zusammenfassung = box.querySelector(".yijing-reading-summary").textContent;
        const werte = [...box.querySelectorAll(".yijing-line")].reverse().map((l) => {
          const yang = l.classList.contains("is-yang"), wandelt = l.classList.contains("is-changing");
          return yang ? (wandelt ? 9 : 7) : (wandelt ? 6 : 8);
        });
        return { zusammenfassung, nummern: [...zusammenfassung.matchAll(/(\\d+) · /g)].map((m) => Number(m[1])), werte, regel: box.querySelector(".yijing-ruling")?.textContent ?? "" };
      }
      await new Promise((r) => setTimeout(r, 10));
    }
    return null;
  `);
  erwarte(bild, "Wurf ohne neue Lesung");
  return bild;
}

/** Genau eine wandelnde Linie, beide Hexagramme aus der Liste (wörtlich übersetzte Namen), zuerst nur die freundlichen Paare. */
function passt(w: Wurfbild, versuch: number): boolean {
  const [a, b] = w.nummern;
  if (a === undefined || b === undefined || w.werte.filter((v) => v === 6 || v === 9).length !== 1) return false;
  if (versuch > NUR_BEVORZUGT) return String(a) in BEISPIEL.namen && String(b) in BEISPIEL.namen;
  return BEISPIEL.bevorzugt.some(([x, y]) => x === a && y === b);
}

async function wuerfeBisPassend(cdp: Cdp): Promise<{ wurf: Wurfbild; wuerfe: number; ms_je_wurf: number }> {
  const start = Date.now();
  for (let i = 1; i <= MAX_WUERFE; i++) {
    const wurf = await einWurf(cdp, BEISPIEL.frage);
    const ms = (Date.now() - start) / i;
    if (i === 20) console.log(`      · 20 Würfe, ${Math.round(ms)} ms je Wurf`);
    if (passt(wurf, i)) return { wurf, wuerfe: i, ms_je_wurf: Math.round(ms) };
    erwarte(Date.now() - start < WURF_FRIST_MS, `kein passender Wurf in ${Math.round(WURF_FRIST_MS / 1000)} s (${i} Würfe, ${Math.round(ms)} ms je Wurf)`);
  }
  throw new Error(`kein passender Wurf in ${MAX_WUERFE} Versuchen; Lauf wiederholen`);
}

/** Der Ausschnitt beginnt 8 px über dem Fragefeld: Titel und Modellzeile bleiben draußen. */
async function abFrage(cdp: Cdp, panel: Rect, hoehe: number): Promise<Rect> {
  const q = await kasten(cdp, `${PANEL}.querySelector(".yijing-question")`, "Fragefeld");
  return { x: panel.x, y: q.y - 8, width: panel.width, height: hoehe };
}

/** Das Panel so rollen, dass die Lesung `abstand` px unter seiner Oberkante beginnt. */
async function rolleZurLesung(cdp: Cdp, abstand = 8): Promise<void> {
  await cdp.evaluate(`
    const p = ${PANEL};
    p.scrollTop += p.querySelector(".yijing-reading").getBoundingClientRect().top - p.getBoundingClientRect().top - ${abstand};
    await new Promise((r) => setTimeout(r, 300));
    return true;
  `);
}

/** Notiz aufklappen: der erste Callout, dessen Titel `teil` enthält; liefert den Ausdruck für das Element. */
async function klappeAuf(cdp: Cdp, teil: string): Promise<string> {
  const finde = `[...(${NOTIZ})?.querySelectorAll(".callout") ?? []].find((c) => c.querySelector(".callout-title-inner")?.textContent.includes(${js(teil)}))`;
  // Die Lesesicht zeichnet nur, was nahe am Rollstand liegt: schrittweise abwärts, bis der Callout im DOM steht.
  erwarte(await cdp.evaluate<boolean>(`
    const s = ${NOTIZ};
    for (let i = 0; i < 40; i++) {
      const c = ${finde};
      if (c) {
        if (c.classList.contains("is-collapsed")) c.querySelector(".callout-title").click();
        await new Promise((r) => setTimeout(r, 500));
        c.scrollIntoView({ block: "start" });
        await new Promise((r) => setTimeout(r, 500));
        return true;
      }
      s.scrollTop += 200;
      await new Promise((r) => setTimeout(r, 200));
    }
    return false;
  `), `Callout „${teil}“ fehlt in der Notiz`);
  return finde;
}

const lies = (): Lesung => {
  erwarte(existsSync(LESUNG), `${LESUNG} fehlt: zuerst das Motiv wurf aufnehmen (--only wurf)`);
  return JSON.parse(readFileSync(LESUNG, "utf-8")) as Lesung;
};

/** Die gespeicherte Lesung wieder in den Vault legen (`--setup` baut ihn neu) und wie ein Nutzer über "Past readings" ins Panel holen. */
async function holeLesung(cdp: Cdp): Promise<Lesung> {
  const l = lies();
  await frisch(cdp);
  await cdp.evaluate(`
    const ordner = ${js(l.pfad)}.split("/").slice(0, -1);
    for (let i = 1; i <= ordner.length; i++) { const p = ordner.slice(0, i).join("/"); if (!app.vault.getAbstractFileByPath(p)) await app.vault.createFolder(p); }
    if (!app.vault.getAbstractFileByPath(${js(l.pfad)})) await app.vault.create(${js(l.pfad)}, ${js(l.text)});
    return true;
  `);
  const link = `[...${PANEL}.querySelectorAll(".yijing-history-link")].find((a) => a.textContent.includes(${js(l.pfad.split("/").at(-1)?.replace(/\.md$/, ""))}))`;
  // Ein neues Öffnen der Ansicht zeichnet den Verlauf, sobald Obsidians Cache das Frontmatter kennt.
  for (let i = 0; i < 20; i++) {
    if (await cdp.evaluate<boolean>(`return Boolean(${link});`)) break;
    await sleep(500);
    await frisch(cdp);
  }
  await cdp.evaluate(`const s = ${PANEL}.querySelector(".yijing-history > summary"); s.click(); await new Promise((r) => setTimeout(r, 300)); (${link}).click(); await new Promise((r) => setTimeout(r, 1200)); ${PANEL}.querySelector(".yijing-history").open = false; return true;`);
  erwarte(await pollUntil<boolean>(cdp, `return ${PANEL}?.querySelectorAll(".yijing-reading .yijing-line").length === 6;`, 8000, 200), "die gespeicherte Lesung steht nicht im Panel");
  await textDa(cdp, `${PANEL}.querySelector(".yijing-reading-summary")`, l.nummern.map((n) => BEISPIEL.namen[String(n)] as string));
  return l;
}

/** Sechs Werte in "Enter your own throws" eintragen (`werte`: unterste Linie zuerst). */
async function eigeneWuerfe(cdp: Cdp, werte: number[]): Promise<void> {
  await cdp.evaluate(`
    const d = ${PANEL}.querySelector(".yijing-manual");
    if (!d.open) d.querySelector("summary").click();
    await new Promise((r) => setTimeout(r, 300));
    const selects = d.querySelectorAll("select");
    ${js(werte)}.forEach((w, i) => { selects[i].value = String(w); selects[i].dispatchEvent(new Event("change")); });
    await new Promise((r) => setTimeout(r, 300));
    return true;
  `);
  const gesetzt = await cdp.evaluate<string>(`return [...${PANEL}.querySelectorAll(".yijing-manual select")].map((s) => s.value).join("");`);
  erwarte(gesetzt === werte.join(""), `eigene Würfe: ${gesetzt} statt ${werte.join("")}`);
}

async function loescheLesungen(cdp: Cdp): Promise<void> {
  await cdp.evaluate(`const f = app.vault.getAbstractFileByPath("Yijing"); if (f) await app.vault.delete(f, true); return true;`);
}

/** Auf Deutsch: dieselben sechs Werte als eigene Würfe, speichern, Notiz lesen. Die Notiz wird danach gelöscht. */
async function deutscheNotiz(cdp: Cdp): Promise<void> {
  const l = lies();
  await loescheLesungen(cdp);
  await frisch(cdp, "de");
  await eigeneWuerfe(cdp, l.werte);
  await cdp.evaluate(`
    ${PANEL}.querySelector(".yijing-manual > .yijing-actions button").click();
    await new Promise((r) => setTimeout(r, 1000));
    ${PANEL}.querySelector(".okit-prompt-panel-accept").click();
    await new Promise((r) => setTimeout(r, 1500));
    return true;
  `);
  erwarte(await pollUntil<boolean>(cdp, `return Boolean(${NOTIZ});`, 8000, 200), "die deutsche Notiz öffnete sich nicht");
}

// --- Standbilder -------------------------------------------------------------

interface Vorlage { name: string; hauptstelle: string; desktop(cdp: Cdp): Promise<Rect>; mobil(cdp: Cdp): Promise<void> }

/** Kachel-Ausschnitt aus der Notiz: das Element, unten auf mindestens 0,85 der Breite verlängert. Höchstens 10,9-mal die Schrift breit. */
async function kachel(cdp: Cdp, ausdruck: string): Promise<Rect> {
  const r = await kasten(cdp, ausdruck, "Kachel");
  console.log(`      · Kachel ${Math.round(r.width)} × ${Math.round(r.height)}`);
  erwarte(r.width <= 175, `Kachel ist ${Math.round(r.width)} CSS-Pixel breit, höchstens 175 bleiben lesbar`);
  // Eine Kachel zeigt nur den Anfang: ein langer Callout (Urteil mit Kommentar) wird nicht in ganzer Länge aufgenommen.
  return { x: r.x, y: r.y, width: r.width, height: Math.ceil(Math.max(r.width * 0.85, Math.min(r.height, r.width * 2))) };
}

/** Notizblatt so schmal ziehen, dass ein Callout in eine Kachel passt, und den Callout öffnen. */
async function schmalerCallout(cdp: Cdp, teil: string): Promise<Rect> {
  let breite = 230;
  for (let i = 0; i < 4; i++) {
    await nurNotiz(cdp, breite, 640);
    const finde = await klappeAuf(cdp, teil);
    const r = await kasten(cdp, finde, teil);
    if (r.width <= 174) break;
    breite -= Math.ceil(r.width - 170);
  }
  return kachel(cdp, await klappeAuf(cdp, teil));
}

/** Mobil: das Panel als Schublade offen. */
async function schublade(cdp: Cdp): Promise<void> {
  await cdp.evaluate(`app.workspace.rightSplit.expand(); app.workspace.revealLeaf(app.workspace.getLeavesOfType("yijing-oracle-panel")[0]); await new Promise((r) => setTimeout(r, 900)); return true;`);
}
async function imSchirm(cdp: Cdp, ausdruck: string, was: string): Promise<void> {
  await darin(cdp, ausdruck, TELEFON, was);
}
/** Die gespeicherte Lesung öffnen (Lesesicht), Schubladen zu. */
async function notizOeffnen(cdp: Cdp, pfad: string): Promise<void> {
  diagnoseStelle = ".workspace-split.mod-root";
  await cdp.evaluate(`
    app.workspace.rightSplit.collapse();
    const l = app.workspace.getMostRecentLeaf(app.workspace.rootSplit);
    await l.openFile(app.vault.getAbstractFileByPath(${js(pfad)}), { state: { mode: "preview" } });
    await new Promise((r) => setTimeout(r, 1200));
    return true;
  `);
  erwarte(await cdp.evaluate<boolean>(`const s = ${NOTIZ}; if (!s) return false; s.scrollTop = 0; return true;`), `${pfad}: keine Lesesicht der Notiz`);
}
const ueberblick = `[...(${NOTIZ})?.querySelectorAll(".callout") ?? []].find((c) => c.querySelector(".callout-title-inner")?.textContent.includes("→"))`;

const VORLAGEN: Vorlage[] = [
  {
    name: "ergebnis", hauptstelle: ".yijing-reading-summary",
    async desktop(cdp) {
      await holeLesung(cdp);
      const panel = await mitPanel(cdp, 420, 700);
      await rolleZurLesung(cdp);
      // Der ganze Lesungs-Kasten: darüber lägen Hinweisfeld und KI-Knopf, darunter der Verlauf.
      const lesung = await darin(cdp, `${PANEL}.querySelector(".yijing-reading")`, panel, "Lesung");
      const box = { x: panel.x, y: lesung.y - 8, width: panel.width, height: lesung.height + 16 };
      await darin(cdp, `${PANEL}.querySelector(".yijing-figure")`, box, "Figur");
      await darin(cdp, `${PANEL}.querySelector(".yijing-ruling")`, box, "Regel-Zeile");
      await textDa(cdp, `${PANEL}.querySelector(".yijing-ruling")`, ["Decisive by tradition: One moving line"]);
      return box;
    },
    async mobil(cdp) {
      await holeLesung(cdp);
      await schublade(cdp);
      await rolleZurLesung(cdp);
      await imSchirm(cdp, `${PANEL}.querySelector(".yijing-figure")`, "Figur");
      await imSchirm(cdp, `${PANEL}.querySelector(".yijing-ruling")`, "Regel-Zeile");
    },
  },
  {
    name: "vorher", hauptstelle: ".yijing-question",
    async desktop(cdp) {
      await frisch(cdp);
      const panel = await mitPanel(cdp, 420, 600, VORHER_BREITE);
      await setzeFrage(cdp, BEISPIEL.frage);
      const verlauf = await kasten(cdp, `${PANEL}.querySelector(".yijing-history")`, "Past readings");
      const box = await abFrage(cdp, panel, 0);
      // Das Bild zeigt 0,64 der Breite; "Past readings" muss ganz darunter liegen, sonst schnitte die Kante durch den Kasten.
      box.height = Math.ceil(box.width * 0.64);
      erwarte(verlauf.y >= box.y + box.height, `"Past readings" ragt ${Math.round(box.y + box.height - verlauf.y)} px in den Ausschnitt`);
      await darin(cdp, `${PANEL}.querySelector(".yijing-controls > .yijing-actions button")`, box, "Cast the coins");
      return box;
    },
    async mobil(cdp) {
      await frisch(cdp);
      await schublade(cdp);
      await setzeFrage(cdp, BEISPIEL.frage);
      await imSchirm(cdp, `${PANEL}.querySelector(".yijing-controls > .yijing-actions button")`, "Cast the coins");
    },
  },
  {
    name: "nachher", hauptstelle: ".markdown-preview-view .callout-content p",
    async desktop(cdp) {
      const l = await holeLesung(cdp);
      await nurNotiz(cdp, NACHHER_BREITE, 640);
      await notizOeffnen(cdp, l.pfad);
      const blatt = await kasten(cdp, NOTIZ, "Notiz");
      const ende = await darin(cdp, ueberblick, blatt, "Überblick");
      await textDa(cdp, NOTIZ, [BEISPIEL.frage]);
      return { x: blatt.x, y: blatt.y, width: blatt.width, height: Math.max(ende.y + ende.height + 16 - blatt.y, Math.ceil(blatt.width * 0.64)) };
    },
    async mobil(cdp) {
      const l = await holeLesung(cdp);
      await notizOeffnen(cdp, l.pfad);
      await imSchirm(cdp, ueberblick, "Überblick");
    },
  },
  {
    name: "wuerfe", hauptstelle: ".yijing-manual-row .dropdown",
    async desktop(cdp) {
      const l = lies();
      await frisch(cdp);
      const panel = await mitPanel(cdp, 420, 800);
      await eigeneWuerfe(cdp, l.werte);
      const feld = await kasten(cdp, `${PANEL}.querySelector(".yijing-manual")`, "Enter your own throws");
      const box = await abFrage(cdp, panel, 0);
      box.height = Math.max(feld.y + feld.height + 10 - box.y, Math.ceil(box.width * 1.23));
      await darin(cdp, `${PANEL}.querySelector(".yijing-manual > .yijing-actions button")`, box, "Use these throws");
      return box;
    },
    async mobil(cdp) {
      const l = lies();
      await frisch(cdp);
      await schublade(cdp);
      await eigeneWuerfe(cdp, l.werte);
      await imSchirm(cdp, `${PANEL}.querySelector(".yijing-manual > .yijing-actions button")`, "Use these throws");
    },
  },
  {
    name: "linie", hauptstelle: ".markdown-preview-view .callout-content p",
    async desktop(cdp) {
      const l = await holeLesung(cdp);
      await notizOeffnen(cdp, l.pfad);
      return schmalerCallout(cdp, "· decisive");
    },
    async mobil(cdp) {
      const l = await holeLesung(cdp);
      await notizOeffnen(cdp, l.pfad);
      await imSchirm(cdp, await klappeAuf(cdp, "· decisive"), "wandelnde Linie");
    },
  },
  {
    name: "ziel", hauptstelle: ".markdown-preview-view .callout-content p",
    async desktop(cdp) {
      const l = await holeLesung(cdp);
      await notizOeffnen(cdp, l.pfad);
      return schmalerCallout(cdp, "→");
    },
    async mobil(cdp) {
      const l = await holeLesung(cdp);
      await notizOeffnen(cdp, l.pfad);
      await imSchirm(cdp, await klappeAuf(cdp, "→"), "Überblick mit Ziel");
    },
  },
  {
    name: "deutsch", hauptstelle: ".markdown-preview-view .callout-content p",
    async desktop(cdp) {
      await deutscheNotiz(cdp);
      return schmalerCallout(cdp, "Das Urteil");
    },
    async mobil(cdp) {
      await deutscheNotiz(cdp);
      await cdp.evaluate(`app.workspace.rightSplit.collapse(); await new Promise((r) => setTimeout(r, 600)); return true;`);
      await imSchirm(cdp, await klappeAuf(cdp, "Das Urteil"), "Das Urteil");
    },
  },
];

const MOTIVE: Motiv<Cdp>[] = VORLAGEN.flatMap((v): Motiv<Cdp>[] => [
  {
    name: v.name, mobil: false, hauptstelle: v.hauptstelle,
    async run(cdp) {
      await zeigerWeg(cdp);
      const box = await v.desktop(cdp);
      await zeigerWeg(cdp);
      await sleep(500);
      return box;
    },
  },
  {
    name: `${v.name}-mobil`, mobil: true, hauptstelle: v.hauptstelle,
    async run(cdp) {
      await zeigerWeg(cdp);
      await v.mobil(cdp);
      await sleep(700);
      return TELEFON;
    },
  },
]);

// --- Sequenz -----------------------------------------------------------------

/**
 * Frage tippen → "Cast the coins" → "Save" → die Notiz im selben Ausschnitt. Passt "Save" nicht in den Ausschnitt, klappt der zweite Schritt
 * stattdessen "The Judgment" im Panel auf (`herkunft.variante`). Gespeichert wird in beiden Fällen, für die Standbilder.
 */
async function sequenz(cdp: Cdp, herkunft: Herkunft): Promise<string> {
  await loescheLesungen(cdp);
  await frisch(cdp);
  // Erst messen, wie weit das Fragefeld unter der Oberkante sitzt, dann das Fenster so ziehen, dass der Ausschnitt unten bündig mit dem Panel endet:
  // dort klebt die Zeile mit "Save".
  let blattHoehe = 520;
  let panel = await mitPanel(cdp, PANEL_BREITE, blattHoehe);
  const oben = (await abFrage(cdp, panel, CLIP_HOEHE)).y - panel.y;
  for (let i = 0; i < 2; i++) {
    blattHoehe = Math.round(blattHoehe + oben + CLIP_HOEHE - panel.height);
    panel = await mitPanel(cdp, PANEL_BREITE, blattHoehe);
  }
  const box = await abFrage(cdp, panel, CLIP_HOEHE);
  const unten = panel.y + panel.height;
  erwarte(Math.abs(unten - (box.y + box.height)) <= 48, `Panel endet bei ${Math.round(unten)}, der Ausschnitt bei ${Math.round(box.y + box.height)}`);
  await zeigerWeg(cdp);

  const klicks: { key: string; x: number; y: number }[] = [];
  const stellen: { key: string; stelle: number[] }[] = [];
  const merke = (key: string, r: Rect, rahmen: Rect): void => {
    stellen.push({ key, stelle: [r.x - rahmen.x, r.y - rahmen.y, r.width, r.height].map((n) => Math.round(n * DICHTE)) });
  };
  const klick = async (key: string, ausdruck: string, rahmen: Rect): Promise<void> => {
    const r = await darin(cdp, ausdruck, rahmen, key);
    const p = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    klicks.push({ key, x: Number(((p.x - rahmen.x) / rahmen.width).toFixed(4)), y: Number(((p.y - rahmen.y) / rahmen.height).toFixed(4)) });
    merke(key, r, rahmen);
  };
  const feld = `${PANEL}.querySelector(".yijing-question")`;
  const wurfKnopf = `${PANEL}.querySelector(".yijing-controls > .yijing-actions button")`;
  const speichern = `${PANEL}.querySelector(".okit-prompt-panel-accept")`;
  merke("frage", await darin(cdp, feld, box, "Fragefeld"), box);
  await klick("Cast", wurfKnopf, box);
  await cdp.evaluate(`${feld}.focus(); return true;`);

  let ergebnisWurf: { wurf: Wurfbild; wuerfe: number; ms_je_wurf: number } | undefined;
  let variante = "speichern";
  let notiz: Rect | undefined;
  const schritte: Schritt[] = [
    { key: BEISPIEL.frage, kind: "text", target: "Frage", halt: 0.8 },
    {
      // Die verworfenen Würfe liegen zwischen zwei Bildern: aufgenommen wird nur der passende, der Stand davor ist bei jedem derselbe.
      key: "Cast", kind: "key", target: "Cast the coins", halt: 0.8,
      aktion: async () => {
        await textDa(cdp, `{ textContent: ${feld}.value }`, [BEISPIEL.frage]);
        ergebnisWurf = await wuerfeBisPassend(cdp);
        await cdp.evaluate(`document.activeElement?.blur?.(); return true;`);
        await zeigerWeg(cdp);
        await sleep(600);
      },
    },
    {
      key: "Rollen", kind: "key", target: "Lesung", halt: 0.8,
      aktion: async () => {
        await rolleZurLesung(cdp, oben + 8);
        const figur = await darin(cdp, `${PANEL}.querySelector(".yijing-figure")`, box, "Figur nach dem Rollen");
        merke("figur", figur, box);
        merke("lesung", await kasten(cdp, `${PANEL}.querySelector(".yijing-reading-summary")`, "Namen"), box);
      },
    },
    {
      key: "Zweiter", kind: "key", target: "Save", halt: 0.8,
      aktion: async () => {
        const knopf = await kasten(cdp, speichern, "Save");
        const erreichbar = knopf.y >= box.y && knopf.y + knopf.height <= box.y + box.height;
        if (erreichbar) {
          await klick("Save", speichern, box);
          await cdp.evaluate(`(${speichern}).click(); return true;`);
          erwarte(await pollUntil<boolean>(cdp, `return Boolean(${NOTIZ});`, 8000, 200), "Save: die Notiz öffnete sich nicht");
          await sleep(1200);
          return;
        }
        console.log(`      · Save liegt außerhalb des Ausschnitts (${js(knopf)}), nehme "The Judgment"`);
        variante = "urteil";
        const titel = `[...${PANEL}.querySelectorAll(".yijing-preview .callout")].find((c) => c.querySelector(".callout-title-inner")?.textContent.trim() === "The Judgment")`;
        await cdp.evaluate(`const v = ${PANEL}.querySelector(".yijing-preview"); const c = ${titel}; v.scrollTop += c.getBoundingClientRect().top - v.getBoundingClientRect().top - 8; await new Promise((r) => setTimeout(r, 300)); return true;`);
        await klick("The Judgment", `(${titel}).querySelector(".callout-title")`, box);
        await cdp.evaluate(`const c = ${titel}; c.querySelector(".callout-title").click(); await new Promise((r) => setTimeout(r, 600)); return true;`);
        merke("urteil", await kasten(cdp, titel, "Urteil"), box);
        erwarte(await cdp.evaluate<boolean>(`return !(${titel}).classList.contains("is-collapsed");`), "The Judgment blieb zu");
      },
    },
  ];
  const dpr = await cdp.evaluate<number>("return window.devicePixelRatio;");
  const herk: Record<string, unknown> = { ...herkunft, license: "AGPL-3.0-or-later", theme: "Standard dunkel (Obsidian)", zoom: 1, inhalt: "echter Münzwurf des Plugins" };
  const opt = { modus: "schritt" as const, scale: DICHTE / dpr, anschlag: 0.08, vorhalt: 0.8, herkunft: herk, outDir: join(OUT_DIR, "wurf") };
  const ergebnis = await aufnehmen(cdp, "wurf", schritte, { ...opt, clip: box });
  erwarte(ergebnisWurf, "kein Wurf");
  const schrift = await sequenzSchrift(cdp, ".view-content.yijing-oracle .yijing-ruling", ergebnis.pixel_je_css);
  erwarte(Math.abs(schrift.dichte - DICHTE) < 0.05, `Sequenz: Dichte ${schrift.dichte} statt ${DICHTE}`);

  if (variante === "urteil") await cdp.evaluate(`(${speichern}).click(); await new Promise((r) => setTimeout(r, 1500)); return true;`);
  erwarte(await pollUntil<boolean>(cdp, `return Boolean(${NOTIZ});`, 8000, 200), "die Notiz ist nicht offen");
  const pfad = await cdp.evaluate<string>(`return app.workspace.getMostRecentLeaf(app.workspace.rootSplit).view.file?.path ?? "";`);
  erwarte(pfad.endsWith(".md"), "keine gespeicherte Lesung");
  const text = await cdp.evaluate<string>(`return await app.vault.adapter.read(${js(pfad)});`);
  const { wurf, wuerfe, ms_je_wurf } = ergebnisWurf;
  const [a, b] = wurf.nummern as [number, number];
  for (const teil of [`hexagram: ${a}`, `resulting: ${b}`, BEISPIEL.frage]) erwarte(text.includes(teil), `${pfad}: „${teil}“ fehlt`);

  if (variante === "speichern") {
    const blatt = await kasten(cdp, `app.workspace.getMostRecentLeaf(app.workspace.rootSplit).view.contentEl`, "Notiz");
    notiz = { x: blatt.x, y: blatt.y, width: box.width, height: box.height };
    erwarte(Math.abs(blatt.width - box.width) <= 8 && blatt.height >= box.height, `Notizblatt ${Math.round(blatt.width)} × ${Math.round(blatt.height)} trägt den Ausschnitt ${box.width} × ${box.height} nicht`);
    await zeigerWeg(cdp);
    merke("notiz-frage", await darin(cdp, `(${NOTIZ}).querySelector(".callout")`, notiz, "Frage in der Notiz"), notiz);
    merke("notiz-ueberblick", await darin(cdp, ueberblick, notiz, "Überblick in der Notiz"), notiz);
    // Zweiter Ausschnitt desselben Fensters in gleicher Größe: die Notiz links neben dem Panel.
    const zweit = await aufnehmen(cdp, "wurf", [], { ...opt, vorhalt: 0, clip: notiz });
    const datei = `schritt-${String(ergebnis.daten.length).padStart(3, "0")}.png`;
    erwarte(zweit.daten[0] && zweit.bilder[0], "die Notiz wurde nicht aufgenommen");
    ergebnis.daten.push(zweit.daten[0]);
    ergebnis.bilder.push({ ...zweit.bilder[0], datei, t: ergebnis.dauer, key: "Notiz" });
  }
  herk.klicks = klicks;
  herk.stellen = stellen;
  herk.variante = variante;
  herk.wurf = { wuerfe, ms_je_wurf, werte: wurf.werte, hexagramme: wurf.nummern, regel: "genau eine wandelnde Linie, beide Namen aus docs/images/fixture/listing/beispiel.json" };
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(LESUNG, `${JSON.stringify({ pfad, text, nummern: wurf.nummern, werte: wurf.werte, wuerfe, ms_je_wurf } satisfies Lesung, null, 2)}\n`);
  console.log(`      · Wurf ${a} → ${b} nach ${wuerfe} Würfen (${ms_je_wurf} ms je Wurf), Variante ${variante}`);
  return ergebnisSchreiben(join(OUT_DIR, "wurf"), { ...ergebnis, ...schrift });
}

// --- Lauf --------------------------------------------------------------------

async function main(): Promise<void> {
  // `wurf` zuerst: aus ihm kommt die Lesung aller Standbilder.
  const namen = ["wurf", ...MOTIVE.filter((m) => !m.mobil).map((m) => m.name), ...MOTIVE.filter((m) => m.mobil).map((m) => m.name)];
  if (argv.includes("--list")) { console.log(namen.join("\n")); return; }
  const port = Number(flag("--port"));
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("--port <1024-65535> ist Pflicht (Port der eigenen Zweitinstanz), es gibt keinen Standardport.");
  const nur = flag("--only")?.split(",");
  const unbekannt = (nur ?? []).filter((n) => !namen.includes(n));
  if (unbekannt.length > 0) throw new Error(`Unbekanntes Motiv ${unbekannt.join(", ")}; bekannt: ${namen.join(", ")}`);
  const dran = namen.filter((n) => !nur || nur.includes(n));
  if (!dran.includes("wurf")) lies();
  // Ein liegengebliebenes Bild eines früheren Laufs sähe nach Erfolg aus.
  for (const n of dran) for (const f of [`${n}.png`, `${n}.json`, ...(n === "wurf" ? [n, "lesung.json"] : [])]) rmSync(join(cwd(), OUT_DIR, f), { recursive: true, force: true });

  const vault = stagingVaultDir(VAULT_NAME);
  const build = buildHerkunft(join(vault, ".obsidian", "plugins", PLUGIN_ID, "main.js"), join(cwd(), "main.js"));
  erwarte(build.art === "deployt", `Der Vault trägt nicht den gebauten Stand (${build.art}): npm run build && npm run shots -- --setup`);

  const haenge = async (): Promise<Cdp> => {
    const c = await attachTo("workspace", port, VAULT_NAME);
    if (!c) throw new Error(`Kein Obsidian-Fenster mit dem Vault "${VAULT_NAME}" auf Port ${port}.`);
    await requireVisible(c);
    console.log(`Instanz: ${(await bereiteInstanzVor(c, { pluginIds: [PLUGIN_ID], nurVault: VAULT_NAME, sprache: "en" })).hinweis}`);
    return c;
  };
  let cdp = await haenge();
  let fehler = 0;
  let mobil = false;
  try {
    erwarte(await cdp.evaluate<string>("return app.vault.adapter.basePath;") === vault, `Die Instanz auf Port ${port} hat nicht den Staging-Vault geöffnet`);
    const herkunft = await herkunftAus(cdp, cwd(), PLUGIN_ID);
    const konfig = await cdp.evaluate<unknown[]>(`return ${js(KONFIG)}.map((k) => app.vault.getConfig(k) ?? null);`);
    const daten = await cdp.evaluate<unknown>(`return (await app.plugins.plugins[${js(PLUGIN_ID)}].loadData()) ?? null;`);
    const bereit = async (): Promise<void> => {
      await cdp.evaluate(`for (const [k, v] of [["showRibbon", false], ["readableLineLength", false], ["showInlineTitle", false], ["propertiesInDocument", "hidden"], ["defaultViewMode", "preview"]]) app.vault.setConfig(k, v); return true;`);
      await dunkelBereit(cdp, { zoom: 1 });
    };
    try {
      await bereit();
      for (const name of dran) {
        try {
          if (name === "wurf") {
            console.log(`  ✓ ${await sequenz(cdp, herkunft)}`);
            continue;
          }
          const motiv = MOTIVE.find((m) => m.name === name) as Motiv<Cdp>;
          if (motiv.mobil && !mobil) {
            mobil = true;
            cdp = await mobilEin(cdp, haenge, { dichte: DICHTE, breite: TELEFON.width, hoehe: TELEFON.height });
            await bereit();
          }
          const pfad = await nimmMotiv(cdp, motiv, { outDir: OUT_DIR, dichte: DICHTE, herkunft });
          const beschreibung = pfad.replace(/\.png$/, ".json");
          const l = lies();
          writeFileSync(beschreibung, `${JSON.stringify({ ...(JSON.parse(readFileSync(beschreibung, "utf-8")) as object), wurf: { wuerfe: l.wuerfe, hexagramme: l.nummern } }, null, 2)}\n`);
          console.log(`  ✓ ${pfad}`);
        } catch (e) {
          fehler++;
          console.log(`  ✗ ${name}: ${(e as Error).message}`);
          await diagnose(cdp, name).catch((d: Error) => console.log(`      · Diagnose scheitert: ${d.message}`));
          // Ohne Lesung hat kein weiteres Motiv einen Gegenstand.
          if (name === "wurf") break;
        }
      }
    } finally {
      await loescheLesungen(cdp);
      await cdp.evaluate(`
        app.workspace.detachLeavesOfType("yijing-oracle-panel");
        const werte = ${js(konfig)};
        ${js(KONFIG)}.forEach((k, i) => app.vault.setConfig(k, werte[i] ?? undefined));
        app.updateTheme();
        const p = app.plugins.plugins[${js(PLUGIN_ID)}];
        if (${js(daten)} === null) { await app.vault.adapter.remove(p.manifest.dir + "/data.json").catch(() => undefined); }
        else await p.saveData(${js(daten)});
        return true;
      `);
    }
  } finally {
    if (mobil) await mobilAus(cdp);
    cdp.close();
  }
  if (fehler > 0) throw new Error(`${fehler} Motiv(e) offen`);
  console.log("\nJetzt die Bilder ANSEHEN.");
}

main().then(() => exit(0), (e: Error) => { console.error(e.message); exit(1); });
