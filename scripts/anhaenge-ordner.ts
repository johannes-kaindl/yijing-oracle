/**
 * Messung W48 b-text: in welchen Ordner schreibt der Bildweg das Meditationsbild (Kit desk.imageTargetFolder)?
 * Je Einstellung `attachmentFolderPath` x Lese-Ordner (vorhanden mit Notiz / nicht vorhanden) wird der echte Bildweg
 * ueber das Panel gefahren (Fake-Anbieter zeichnet `targetFolder` auf). Erwartet: bei ./-Einstellungen unter dem Lese-Ordner.
 * Lauf: `RUNNER=anhaenge-ordner` ueber `tools/obsidian-cdp/messlauf.sh` (--port, --bilder). Keine Reparatur, nur Messung.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Cdp, attachTo, pollUntil, requireVisible, bereiteInstanzVor } from "../../../tools/obsidian-cdp/cdp.js";
import { capture } from "../../../tools/obsidian-cdp/shot.js";

const PLUGIN_ID = "yijing-oracle";
const PANEL_CMD = `${PLUGIN_ID}:open-view`;
const schlaf = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

function flag(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function bestaetige(cdp: Cdp): Promise<void> {
  await cdp.evaluate(`const b = [...document.querySelectorAll(".modal-container .modal-button-container button")].pop(); if (b) { b.click(); await new Promise((r) => setTimeout(r, 400)); } return true;`);
}

async function ligFake(cdp: Cdp): Promise<void> {
  await cdp.evaluate(`
    const reg = app.plugins.plugins; const id = "local-image-generator";
    if (!("__ligVorher" in window)) window.__ligVorher = reg[id] ?? null;
    const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
    window.__lig = { calls: [] };
    reg[id] = { api: { version: 1, generateImage: async (prompt, o) => {
      window.__lig.calls.push({ targetFolder: o.targetFolder });
      return { error: "busy", message: "stub" };
    } } };
    return true;`);
}

async function ligZurueck(cdp: Cdp): Promise<void> {
  await cdp.evaluate(`
    const reg = app.plugins.plugins; const id = "local-image-generator";
    if ("__ligVorher" in window) { const v = window.__ligVorher; if (v === null || v === undefined) delete reg[id]; else reg[id] = v; delete window.__ligVorher; }
    delete window.__lig; return true;`);
}

async function neuesPanelMitWurf(cdp: Cdp): Promise<boolean> {
  await cdp.evaluate(`for (const l of app.workspace.getLeavesOfType("yijing-oracle-panel")) l.detach(); await new Promise((r) => setTimeout(r, 300)); return true;`);
  await bestaetige(cdp);
  await cdp.evaluate(`app.commands.executeCommandById(${JSON.stringify(PANEL_CMD)}); await new Promise((r) => setTimeout(r, 700)); return true;`);
  const da = await pollUntil<boolean>(cdp, `return Boolean(document.querySelector(".yijing-oracle .yijing-title"));`, 8000, 400);
  if (!da) return false;
  const ok = await cdp.evaluate<boolean>(`const el = document.querySelector(".yijing-oracle .yijing-controls .yijing-actions button"); if (!el) return false; el.click(); await new Promise((r) => setTimeout(r, 400)); return true;`);
  await bestaetige(cdp);
  await schlaf(600);
  return ok;
}

interface Fall { lese: "Lesungen" | "NichtDa"; einstellung: string; erwartet: string }

async function main(): Promise<void> {
  const port = Number(flag("--port"));
  const bilder = flag("--bilder");
  const vault = flag("--vault") ?? process.env.SMOKE_VAULT ?? "yijing-oracle";
  if (!Number.isInteger(port)) throw new Error("--port fehlt");
  const cdp = await attachTo("workspace", port, vault);
  if (!cdp) throw new Error(`kein Fenster fuer ${vault} auf ${port}`);
  await cdp.send("Page.enable");
  await requireVisible(cdp);
  if (!(await cdp.evaluate<boolean>(`return Boolean(app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]);`))) {
    await bereiteInstanzVor(cdp, { pluginIds: [PLUGIN_ID], nurVault: vault, sprache: "en" });
  }
  if (bilder) mkdirSync(bilder, { recursive: true });

  const vorherConfig = await cdp.evaluate<unknown>(`return app.vault.getConfig("attachmentFolderPath") ?? null;`);
  const vorherLese = await cdp.evaluate<string>(`return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].settings.readingsFolder;`);
  // Lese-Ordner "Lesungen" mit einer Notiz
  await cdp.evaluate(`
    if (!app.vault.getAbstractFileByPath("Lesungen")) await app.vault.createFolder("Lesungen");
    if (!app.vault.getAbstractFileByPath("Lesungen/Probe.md")) await app.vault.create("Lesungen/Probe.md", "probe");
    return true;`);

  const faelle: Fall[] = [];
  for (const lese of ["Lesungen", "NichtDa"] as const) {
    faelle.push({ lese, einstellung: "/", erwartet: "" });
    faelle.push({ lese, einstellung: "./bilder", erwartet: `${lese}/bilder` });
    faelle.push({ lese, einstellung: "./", erwartet: lese });
    faelle.push({ lese, einstellung: "Anhaenge", erwartet: "Anhaenge" });
  }

  await ligFake(cdp);
  const zeilen: string[] = [];
  let befunde = 0;
  try {
    for (const f of faelle) {
      await cdp.evaluate(`
        app.vault.setConfig("attachmentFolderPath", ${JSON.stringify(f.einstellung)});
        const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
        p.settings.readingsFolder = ${JSON.stringify(f.lese)};
        return true;`);
      if (!(await neuesPanelMitWurf(cdp))) { zeilen.push(`| ${f.lese} | \`${f.einstellung}\` | PANEL/WURF FEHLT | ${f.erwartet || "(Wurzel)"} | nichts gemessen |`); continue; }
      await cdp.evaluate(`window.__lig.calls.length = 0; return true;`);
      const geklickt = await cdp.evaluate<boolean>(`const b = document.querySelector(".yijing-artwork .yijing-actions button"); if (!b) return false; b.click(); return true;`);
      const ziel = geklickt
        ? await pollUntil<string>(cdp, `const c = window.__lig.calls[0]; return c ? JSON.stringify(c.targetFolder) : null;`, 6000, 150)
        : null;
      const wert = ziel === null ? null : (JSON.parse(ziel) as string);
      // Gegenmessung: was Obsidian fuer eine echte Notiz im Lese-Ordner sagte (nur wo es sie gibt).
      let echt: string | null = null;
      if (f.lese === "Lesungen") {
        echt = await cdp.evaluate<string>(`
          const p = await app.fileManager.getAvailablePathForAttachment("yijing-image.png", "Lesungen/Probe.md");
          const s = p.lastIndexOf("/"); return s === -1 ? "" : p.slice(0, s);`);
      }
      const ok = wert === f.erwartet;
      if (!ok) befunde++;
      zeilen.push(`| ${f.lese} | \`${f.einstellung}\` | ${wert === null ? "kein Aufruf" : JSON.stringify(wert)}${echt !== null ? ` (App fuer echte Notiz: ${JSON.stringify(echt)})` : ""} | ${f.erwartet === "" ? "(Wurzel)" : JSON.stringify(f.erwartet)} | ${ok ? "Ja" : "Nein"} |`);
      if (bilder && f.lese === "Lesungen" && f.einstellung === "./bilder") {
        const png = await capture(cdp);
        writeFileSync(join(bilder, "lese-fenster.png"), png);
      }
      // Von der Gegenmessung angelegte Ordner wieder weg (nur leere, nicht Lesungen).
      await cdp.evaluate(`
        for (const n of ["bilder", "Lesungen/bilder", "Anhaenge"]) {
          const x = app.vault.getAbstractFileByPath(n);
          if (x && x.children && x.children.length === 0) await app.vault.delete(x, true);
        }
        return true;`);
    }
  } finally {
    await ligZurueck(cdp).catch(() => undefined);
    await cdp.evaluate(`
      app.vault.setConfig("attachmentFolderPath", ${JSON.stringify(vorherConfig)});
      app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].settings.readingsFolder = ${JSON.stringify(vorherLese)};
      for (const l of app.workspace.getLeavesOfType("yijing-oracle-panel")) l.detach();
      for (const n of ["Lesungen/Probe.md", "Lesungen", "NichtDa", "Anhaenge", "bilder"]) { const x = app.vault.getAbstractFileByPath(n); if (x) await app.vault.delete(x, true); }
      return true;`).catch(() => undefined);
  }
  const tabelle = ["| Lese-Ordner | attachmentFolderPath | Ergebnis-Ordner | erwartet | Ja/Nein |", "|---|---|---|---|---|", ...zeilen].join("\n");
  console.log(`\n${tabelle}\n\nBefunde (Nein): ${befunde} von ${faelle.length}`);
  if (bilder) writeFileSync(join(bilder, "anhaenge-ordner.md"), `${tabelle}\n`);
  cdp.close();
  process.exit(0);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(2); });
