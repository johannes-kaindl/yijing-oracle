// vendored from obsidian-kit@0.172.0, src/apps/yijing-oracle/obsidian/view.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Orakel-Konsole: ein einziger Sidebar-View (UI-STANDARD §4) im Auftrags-Fenster des Kits (`buildPromptPanel`). Der Rahmen trägt Ziel, Modellzeile, Auftragsfeld („freiwilliger Hinweis“), Lauf,
// Gedankenblock, Kopieren, Runden, Übernehmen, Verwerfen und Schließen; dieses Modul zeichnet nur das Eigene (Ausnahme A1): Station 3 Frage und Wurf, Station 5 Weissagung, Deutung und Bild,
// darunter den Verlauf. Wurf, Sitzung und Schreibwege liegen in `./desk`.
import { ButtonComponent, Component, ItemView, MarkdownRenderer, TextComponent, TFile, type WorkspaceLeaf } from "obsidian";
import { letModEnterThrough } from "../../../kit-obsidian/mod-enter";
import { buildPromptPanel, type PromptPanel, type PromptPanelSlots } from "../../../kit-obsidian/prompt-panel";
import { renderMarkdownGuarded } from "../../../kit-obsidian/dom-guard";
import { openNote } from "../../../kit-obsidian/open-note";
import { readImageGenApi } from "../../../kit-obsidian/capability-apis";
import { type ModelBarThinkingResult } from "../../../kit-obsidian/model-bar";
import { neutralizeModelMarkdown } from "../../../kit/safe-markdown";
import { t } from "../../../kit/i18n";
import { type Reading } from "../core/reading";
import { rulingSentence } from "../core/ruling";
import { getHexagram } from "../core/data";
import { type CurrentCast, type OracleDesk, type OracleHost, type OracleRound, type OracleSession } from "./desk";
import { HISTORY_LIMIT, readingFiles, readingHexagram } from "./readings";
import { makeActivatable } from "../../../kit-obsidian/activatable";

export const VIEW_TYPE_YIJING = "yijing-oracle-panel";

export type { OracleHost } from "./desk";

/** Sechs Linien als Hexagramm-Figur, oben = Linie 6. { solid, changing } je Zeile. */
function figureRows(reading: Reading): { yang: boolean; changing: boolean }[] {
  return reading.lines
    .map((l) => {
      const yang = l.value === 7 || l.value === 9;
      const changing = l.value === 6 || l.value === 9;
      return { yang, changing };
    })
    .reverse();
}

/** Wodurch sich der Endpunkt ändert, an dem die Modell-Liste hängt: die Wahl und die Adressen der Zeilen. */
function listKey(host: OracleHost): string {
  return JSON.stringify([host.settings.llm.choice ?? null, host.settings.llm.endpoints.map((e) => e.url)]);
}

export class OracleView extends ItemView {
  private panel: PromptPanel | null = null;
  private offs: (() => void)[] = [];
  /** Klapp-Zustände der Kästen (überleben das Neuzeichnen). */
  private readingOpen = true;
  private interpretationOpen = true;
  private historyOpen = false;
  /** Von Hand eingegebene Würfe (Wert 6..9 je Linie, unterste zuerst; "" = noch offen) und ob das Feld offen ist: beides überlebt das Neuzeichnen. */
  private manualOpen = false;
  private manual: string[] = ["", "", "", "", "", ""];
  /** Besitzer des zuletzt gerenderten Markdowns der Vorschau. */
  private md: Component | null = null;
  private artworkHost: HTMLElement | null = null;
  private historyHost: HTMLElement | null = null;
  private seenKey = "";

  constructor(
    leaf: WorkspaceLeaf,
    private readonly host: OracleHost,
    private readonly desk: OracleDesk,
  ) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE_YIJING;
  }
  getDisplayText(): string {
    return t("view.title");
  }
  getIcon(): string {
    return "sparkles";
  }

  onOpen(): Promise<void> {
    letModEnterThrough(this);
    this.release();
    const root = this.contentEl;
    root.empty();
    root.addClass("yijing-oracle");
    root.createEl("h2", { text: t("view.title"), cls: "yijing-title" });
    this.seenKey = listKey(this.host);
    this.panel = buildPromptPanel<OracleRound, OracleSession>(root, this.desk.panelHost, this.desk.panelDeps(), this.slots());
    this.historyHost = root.createDiv({ cls: "yijing-history-host" });
    this.offs.push(
      this.desk.panelHost.subscribe((event) => {
        if (event === "session") { this.syncCastClass(); this.renderHistory(); }
        if (event === "run" && !this.desk.panelHost.running()) { this.desk.checkTarget(); this.desk.settleArtwork(); }
      }),
      this.desk.onChange(() => { this.syncCastClass(); this.renderArtwork(); this.renderHistory(); }),
    );
    this.syncCastClass();
    this.renderHistory();
    this.desk.checkTarget();
    this.desk.settleArtwork();
    return Promise.resolve();
  }

  onClose(): Promise<void> {
    // Obsidian wartet in onClose nicht auf einen Dialog: die Rückfrage läuft nach destroy() weiter und erreicht den Halter (Verwerfen verwirft, jeder andere Ausgang behält).
    const panel = this.panel;
    this.panel = null;
    if (panel) {
      void panel.requestClose();
      panel.destroy();
    }
    this.release();
    this.contentEl.empty();
    return Promise.resolve();
  }

  private release(): void {
    for (const off of this.offs) off();
    this.offs = [];
    this.panel?.destroy();
    this.panel = null;
    this.md?.unload();
    this.md = null;
    this.artworkHost = null;
    this.historyHost = null;
  }

  /** Ziel von `registerThinkingCommand`: der Rahmen dieser Ansicht. */
  thinkingTarget(): { toggleThinking(): Promise<ModelBarThinkingResult> } | null {
    return this.panel;
  }

  /** Das Plugin ruft das, wenn sich Endpunkt, Modell, Denkstufe oder Ausgabeart außerhalb des Fensters ändern (Einstellungen). */
  syncModelRow(): void {
    if (!this.panel) return;
    const key = listKey(this.host);
    if (key !== this.seenKey) {
      this.seenKey = key;
      this.panel.reloadModels();
    }
    this.panel.refreshModelBar();
    this.panel.refreshAccept();
  }

  /** Der Endpunkt-Manager kam oder ging: die Modell-Liste neu laden. */
  reloadModelRow(): void {
    this.panel?.reloadModels();
    this.panel?.refreshModelBar();
  }

  /** Ohne Wurf gibt es nichts zu deuten: das Auftragsfeld und Senden stehen erst mit Wurf (CSS). */
  private syncCastClass(): void {
    this.contentEl.toggleClass("is-uncast", this.desk.session().cast === null);
  }

  private slots(): PromptPanelSlots<OracleRound, OracleSession> {
    return {
      instructionOptional: true,
      renderControls: (hostEl) => { this.renderCastControls(hostEl); },
      renderPreview: (hostEl, round) => { this.renderPreview(hostEl, round); },
      canPreviewBase: () => true,
      renderChanges: () => undefined,
      roundLabel: (round) => t(round.kind === "cast" ? "view.roundCast" : round.kind === "image" ? "view.roundImage" : "view.interpretationHead"),
      roundMeta: (round) => round.model,
      roundText: (round) => round.answer,
      quality: () => ({ measured: true, text: "" }),
      acceptWays: (s) => this.desk.ways(s),
    };
  }

  /** Station 3: Frage und Wurf. */
  private renderCastControls(hostEl: HTMLElement): void {
    const box = hostEl.createDiv({ cls: "yijing-controls" });
    const q = new TextComponent(box);
    q.setPlaceholder(t("view.questionPlaceholder"));
    q.setValue(this.desk.question);
    q.onChange((v) => (this.desk.question = v));
    q.inputEl.addClass("yijing-question");
    const row = box.createDiv({ cls: "yijing-actions" });
    const button = new ButtonComponent(row)
      .setButtonText(this.desk.session().cast ? t("view.recast") : t("view.cast"))
      .onClick(() => void this.desk.cast());
    if (!this.desk.session().cast) button.setCta();
    this.renderManualThrows(box);
  }

  /** Sechs eigene Würfe mit drei Münzen statt des Zufalls (Kopf zählt 3, Zahl 2: 3 × Kopf = 9, 2 × Kopf = 8, 1 × Kopf = 7, 3 × Zahl = 6). */
  private renderManualThrows(box: HTMLElement): void {
    const details = box.createEl("details", { cls: "yijing-manual" });
    details.open = this.manualOpen;
    details.addEventListener("toggle", () => { this.manualOpen = details.open; });
    details.createEl("summary", { text: t("view.ownThrows"), cls: "yijing-box-summary" });
    details.createEl("p", { text: t("view.ownThrowsHint"), cls: "yijing-empty" });
    const rows = details.createDiv({ cls: "yijing-manual-rows" });
    let use: ButtonComponent | null = null;
    const complete = (): boolean => this.manual.every((v) => v !== "");
    this.manual.forEach((value, i) => {
      const label = rows.createEl("label", { cls: "yijing-manual-row" });
      label.createSpan({ text: t("view.throwLine", i + 1) });
      const select = label.createEl("select", { cls: "dropdown" });
      for (const [option, key] of [["", "view.throwNone"], ["9", "view.throwHHH"], ["8", "view.throwHHT"], ["7", "view.throwHTT"], ["6", "view.throwTTT"]] as const) {
        select.createEl("option", { text: t(key), value: option });
      }
      select.value = value;
      select.addEventListener("change", () => {
        this.manual[i] = select.value;
        use?.setDisabled(!complete());
      });
    });
    use = new ButtonComponent(details.createDiv({ cls: "yijing-actions" }))
      .setButtonText(t("view.useThrows"))
      .setDisabled(!complete())
      .onClick(() => void this.useThrows());
  }

  private async useThrows(): Promise<void> {
    if (!this.manual.every((v) => v !== "")) return;
    const lines = this.manual.map((v) => ({ value: Number(v) }));
    const before = this.desk.session().cast;
    this.manualOpen = false;
    await this.desk.cast(lines);
    // Nur nach einem angenommenen Wurf leeren: beim Abbruch der Rückfrage bleibt die Eingabe stehen.
    if (this.desk.session().cast !== before) this.manual = ["", "", "", "", "", ""];
    else this.manualOpen = true;
  }

  /** Ein neuer Besitzer für gerendertes Markdown; der vorige wird entladen (seine Einbettungen und Abos mit ihm). */
  private freshOwner(): Component {
    this.md?.unload();
    this.md = new Component();
    this.md.load();
    return this.md;
  }

  /** Station 5: Weissagung, Deutung (die gewählte Runde, sonst die gespeicherte) und Bildmeditation. */
  private renderPreview(root: HTMLElement, round: OracleRound | null): void {
    const owner = this.freshOwner();
    this.artworkHost = null;
    const c = this.desk.session().cast;
    if (!c) return;
    this.renderReadingBox(root, c, owner);
    const interpretation = round?.kind === "interpretation" ? round : c.saved;
    if (interpretation) this.renderInterpretation(root, interpretation, owner);
    this.artworkHost = root.createDiv();
    this.renderArtwork();
  }

  private renderReadingBox(root: HTMLElement, c: CurrentCast, owner: Component): void {
    const lang = this.host.resolveReadingLang();
    const register = this.host.settings.register;
    const primary = getHexagram(c.reading.primaryNumber, lang, register);

    const readingBox = root.createEl("details", { cls: "yijing-reading" });
    readingBox.open = this.readingOpen;
    readingBox.addEventListener("toggle", () => {
      this.readingOpen = readingBox.open;
    });
    const summary = readingBox.createEl("summary", { cls: "yijing-reading-summary" });
    let summaryText = `${primary.unicode} ${primary.number} · ${primary.nameLocal}`;
    if (c.reading.resultingNumber !== null) {
      const resulting = getHexagram(c.reading.resultingNumber, lang, register);
      summaryText += ` → ${resulting.unicode} ${resulting.number} · ${resulting.nameLocal}`;
    }
    summary.setText(summaryText);

    // Hexagramm-Figur + Untertitel + Vorschau (im Klapp-Körper).
    const head = readingBox.createDiv({ cls: "yijing-figure-head" });
    const fig = head.createDiv({ cls: "yijing-figure" });
    for (const row of figureRows(c.reading)) {
      const line = fig.createDiv({ cls: "yijing-line" });
      line.toggleClass("is-yang", row.yang);
      line.toggleClass("is-yin", !row.yang);
      line.toggleClass("is-changing", row.changing);
    }
    const sub = [primary.nameLatin, primary.nameChinese, primary.pinyin].filter(Boolean).join(" · ");
    if (sub) head.createDiv({ text: sub, cls: "yijing-name" });

    // Maßgeblich-nach-Tradition-Hinweis (dieselbe Quelle wie in der Note) — volle Zeile unter dem Figur-Kopf, vor der Vorschau.
    const ruling = rulingSentence(c.reading, lang);
    readingBox.createDiv({ text: `${ruling.label}: ${ruling.text}`, cls: "yijing-ruling" });

    // Markdown-Vorschau OHNE H1/Untertitel — die Kopfzeile oben trägt den Titel bereits.
    const preview = readingBox.createDiv({ cls: "yijing-preview" });
    void MarkdownRenderer.render(this.app, c.rendered.previewBody, preview, "", owner);
  }

  private renderInterpretation(root: HTMLElement, interpretation: OracleRound, owner: Component): void {
    const box = root.createEl("details", { cls: "yijing-interpretation" });
    box.open = this.interpretationOpen;
    box.addEventListener("toggle", () => {
      this.interpretationOpen = box.open;
    });
    box.createEl("summary", { text: t("view.interpretationHead"), cls: "yijing-box-summary" });
    const body = box.createDiv({ cls: "yijing-interpretation-inner" }).createDiv({ cls: "yijing-interpretation-body" });
    // Modelltext: hinter der Regex-Neutralisierung läuft der Wächter des Kits (gefährliche Link-Ziele, `obsidian://` und lokale Bilder je nach Schalter).
    void renderMarkdownGuarded(this.app, neutralizeModelMarkdown(interpretation.answer), body, "", owner, {
      allowObsidianLinks: this.host.settings.allowObsidianLinks,
      allowLocalImages: this.host.settings.allowLocalImages,
    });
  }

  /** Bildmeditations-Kasten: nur, wenn local-image-generator da ist (Kit-Vertrag `image-gen-provider`); Button → Vorschau; „Neu generieren“ unter dem Bild. */
  private renderArtwork(): void {
    const root = this.artworkHost;
    if (!root) return;
    root.empty();
    const c = this.desk.session().cast;
    if (!c || readImageGenApi(this.app) === null) return;
    const box = root.createEl("details", { cls: "yijing-artwork" });
    box.open = true;
    box.createEl("summary", { text: t("view.artworkHead"), cls: "yijing-box-summary" });
    const area = box.createDiv({ cls: "yijing-artwork-inner" });

    if (c.imageBusy) {
      area.createEl("p", { text: t("view.generatingImage"), cls: "yijing-empty" });
      return;
    }
    if (c.artwork) {
      const file = this.app.vault.getFileByPath(c.artwork.path);
      if (file) {
        const imgEl = area.createEl("img", { cls: "yijing-artwork-img" });
        imgEl.src = this.app.vault.getResourcePath(file);
      } else {
        area.createEl("p", { text: t("view.imageMissing"), cls: "yijing-empty" });
      }
      area.createDiv({ text: c.artwork.scene, cls: "yijing-artwork-scene" });
    }
    const row = area.createDiv({ cls: "yijing-actions" });
    new ButtonComponent(row)
      .setButtonText(t(c.artwork ? "view.regenerate" : "view.generateImage"))
      .onClick(() => void this.desk.generateArtwork());
  }

  /** Verlauf unter dem Fenster. */
  private renderHistory(): void {
    const root = this.historyHost;
    if (!root) return;
    root.empty();
    const section = root.createEl("details", { cls: "yijing-history" });
    section.open = this.historyOpen;
    section.addEventListener("toggle", () => {
      this.historyOpen = section.open;
    });
    section.createEl("summary", { text: t("view.historyHead"), cls: "yijing-box-summary" });

    const files = readingFiles(this.app, this.host.settings.readingsFolder).slice(0, HISTORY_LIMIT);
    if (files.length === 0) {
      section.createEl("p", { text: t("view.historyEmpty"), cls: "yijing-empty" });
      return;
    }
    const list = section.createEl("ul", { cls: "yijing-history-list" });
    for (const f of files) {
      const number = readingHexagram(this.app, f, this.host.settings.frontmatterFields);
      const hex = number === null ? "" : `${number} · `;
      const li = list.createEl("li");
      const a = li.createEl("a", { text: `${hex}${f.basename}`, cls: "yijing-history-link" });
      makeActivatable(a, (e) => {
        e.preventDefault();
        void this.openHistoryEntry(f, e);
      }, { role: "link" });
    }
  }

  /** History-Klick: Wurf aus dem Frontmatter ins Panel holen UND die Notiz öffnen. */
  private async openHistoryEntry(f: TFile, event: MouseEvent | KeyboardEvent): Promise<void> {
    await this.desk.restore(f);
    // Kit `openNote`: Strg/Cmd-Klick oder Strg/Cmd+Enter öffnet wie überall in Obsidian einen neuen Tab.
    await openNote(this.app, f, { event });
  }
}
