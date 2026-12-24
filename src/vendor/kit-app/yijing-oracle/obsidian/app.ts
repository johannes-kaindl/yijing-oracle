// vendored from obsidian-kit@0.164.4, src/apps/yijing-oracle/obsidian/app.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Yijing Oracle — der Ablauf (Welle 41, gehoben aus yijing-oracle@0.22.0 `src/main.ts`): Einstellungen samt Migrationen, Verbindung, Panel, Befehle, Ribbon, Einstellungs-Tab und der Direktwurf ohne Panel.
// Die Orakel-Logik lebt im puren Kern (`../core/`), die Oberfläche in den Nachbardateien. Unterschiede zum Träger, mit Grund: Texte und Sprache meldet `initPluginLanguage` (Kit) an, die Sprache liest
// `readObsidianLanguage`; die eigene Uhr-Datei entfiel (code-kit `localIso` direkt).
import { MarkdownView, Notice, type Plugin } from "obsidian";
import { getLang, t } from "../../../kit/i18n";
import { mergeSettings } from "../../../kit/settings";
import { localIso } from "../../../kit/local-stamp";
import { loadRequestSettings } from "../../../kit/sampling-profiles";
import { errorMessage } from "../../../kit/error-message";
import { drawReading, type Draw } from "../core/draw";
import { mergeCallouts } from "../core/note-callouts";
import { LEGACY_API_KEY_SECRET_ID, migrateLlmSettings } from "../core/settings-migrate";
import { REQUEST_MIGRATIONS } from "../core/request-settings";
import { normalizeImageSettings } from "../core/image-settings";
import { type Lang } from "../core/data";
import { DEFAULT_SETTINGS, resolveReadingLang, type OutputMode, type PluginSettings } from "../core/settings";
import { type LlmConnection } from "../../../kit-obsidian/llm-connection";
import { obsidianSecretStore } from "../../../kit-obsidian/secrets";
import { migrateLocalEndpoints } from "../../../kit-obsidian/endpoint-secrets";
import { onEndpointManagerChanged } from "../../../kit-obsidian/endpoint-source";
import { openNote } from "../../../kit-obsidian/open-note";
import { mainMarkdownView } from "../../../kit-obsidian/main-markdown-view";
import { addOpenSidebarCommand, openSidebarView } from "../../../kit-obsidian/sidebar-view";
import { readObsidianLanguage } from "../../../kit-obsidian/plugin-language";
import { SettingsTab } from "./settings-tab";
import { OracleView, VIEW_TYPE_YIJING } from "./view";
import { OracleDesk, type OracleHost } from "./desk";
import { registerThinkingCommand } from "../../../kit-obsidian/model-bar";
import { addSnapshotBrowserCommand } from "../../../kit-obsidian/snapshot-browser";
import { noteInput, writeReading } from "./reading-writer";
import { registerYijingOracleCli } from "./cli";
import { type CliRegistration } from "../../../kit-obsidian/cli-actions";
import { createOracleConnection } from "./connection";

export class YijingOracleApp implements OracleHost {
  settings: PluginSettings = DEFAULT_SETTINGS;

  /** Die ganze LLM-Anbindung: Endpunkt-Quelle, Modellliste, Anfrage-Parameter, Client und die
   *  Settings-Abschnitte „Endpunkte“ und „Anfrage“ (Kit `createLlmConnection`). */
  llm!: LlmConnection;

  /** Der Stand hinter dem Fenster: Halter des Kits, Wurf und Schreibwege (`./desk`). */
  desk!: OracleDesk;

  /** Was die Anmeldung am Obsidian-CLI ergeben hat (`./cli`); `null` vor `load()`. */
  cli: CliRegistration | null = null;
  private settingTab: SettingsTab | null = null;

  constructor(private readonly plugin: Plugin) {}

  private get app(): Plugin["app"] {
    return this.plugin.app;
  }

  /** data.json kam von außen (Sync): derselbe Prüfweg wie beim Start, ohne zu speichern. */
  reloadSettings(data: Record<string, unknown>): void {
    this.logDropped(this.readSettings(data));
    this.llm.invalidate();
    this.setStatusBarVisible(this.settings.showStatusBar);
    for (const v of this.views()) { v.reloadModelRow(); v.syncModelRow(); }
    this.settingTab?.refresh();
  }

  private logDropped(report: { requestDropped: unknown[]; endpointsDropped: number }): void {
    if (report.requestDropped.length > 0) console.warn("[yijing-oracle] ungueltige request-Einstellungen verworfen:", report.requestDropped);
    if (report.endpointsDropped > 0) console.warn(`[yijing-oracle] ${report.endpointsDropped} ungueltige Endpunkt-Eintraege verworfen`);
  }

  /** Vorgaben, Migrationen und Schlüsselbund-Umzug auf das Gespeicherte; `changed`: die Datei sollte neu geschrieben werden. */
  private readSettings(raw: unknown): { changed: boolean; requestDropped: unknown[]; endpointsDropped: number } {
    const plugin = this.plugin;
    const settings = mergeSettings(DEFAULT_SETTINGS, raw);
    // Das frühere `uiCollapsed` (Auf-/Zu-Zustand einklappbarer Sektionen, seit 2026-07-20 ohne Leser) kopiert mergeSettings aus einer alten data.json mit; es fehlt nach dem nächsten Speichern.
    delete (settings as { uiCollapsed?: unknown }).uiCollapsed;
    // frontmatterFields sind Objekte — mergeSettings klont nur die Array-Ebene, nicht die
    // Elemente. Tief kopieren, damit die Settings-UI nie DEFAULT_FRONTMATTER_FIELDS mutiert.
    settings.frontmatterFields = settings.frontmatterFields.map((f) => ({ ...f }));
    // Sampling-Profile: request-Block saeubern und das alte `llm.requestThinking` einmalig nach
    // `request.thinking.creative` migrieren — aus dem ROHEN Bestand, BEVOR migrateLlmSettings das
    // Feld streicht. `dropped` wird nach registerI18n gemeldet (Notice braucht t()).
    const requestLoad = loadRequestSettings(raw, REQUEST_MIGRATIONS);
    settings.request = requestLoad.request;
    // Endpunkt-Liste: Textarea-String / string[] + ein globaler Schluessel → EndpointConfig[] mit
    // Schluessel je Zeile (das Kit ueberfuehrt ihn beim ersten Aufloesen in den Schluesselbund).
    // Der alte Schluesselbund-Eintrag wird nur fuer die ALTE Form gelesen und nie geloescht.
    const rawLlm = raw !== null && typeof raw === "object" ? (raw as { llm?: unknown }).llm : undefined;
    const store = obsidianSecretStore(this.app);
    const llmLoad = migrateLlmSettings(rawLlm, store.get(LEGACY_API_KEY_SECRET_ID) ?? "");
    // Ein Klartext-Schluessel ohne Zeile: in den Schluesselbund (alter Eintrag), nicht im Klartext lassen.
    if (llmLoad.strandedKey) {
      try { store.set(LEGACY_API_KEY_SECRET_ID, llmLoad.strandedKey); }
      catch (e) { console.warn("[yijing-oracle] API-Schluessel ohne Endpunkt-Zeile konnte nicht gesichert werden:", e); }
    }
    // Klartext-Schluessel sofort in den Schluesselbund (je Zeile ein Eintrag), nicht erst beim ersten
    // Aufloesen: mit installiertem Manager wird die lokale Liste gar nicht aufgeloest.
    const secured = migrateLocalEndpoints(this.app, plugin.manifest.id, llmLoad.llm.endpoints);
    settings.llm = { ...llmLoad.llm, endpoints: secured.list };
    // mergeSettings ist shallow; der image-Block wird neu aufgebaut (die Schlüssel der früheren Eigenbau-Anbindung fallen weg).
    settings.image = normalizeImageSettings(settings.image);
    settings.callouts = mergeCallouts(settings.callouts);
    // Erst hier übernehmen: wirft eine Prüfung oben, bleibt der bisherige Stand.
    this.settings = settings;
    return { changed: llmLoad.migrated || secured.changed, requestDropped: requestLoad.dropped, endpointsDropped: llmLoad.dropped };
  }

  async load(): Promise<void> {
    const plugin = this.plugin;
    const raw: unknown = await plugin.loadData();
    const report = this.readSettings(raw);
    this.llm = createOracleConnection({
      app: this.app,
      pluginId: plugin.manifest.id,
      settings: () => this.settings,
      save: () => this.saveSettings(),
    });
    if (report.changed) await this.saveSettings();

    if (report.requestDropped.length > 0) new Notice(t("request.dropped", String(report.requestDropped.length)));
    this.logDropped(report);

    this.desk = new OracleDesk({ plugin, host: this, open: () => void this.activateView() });
    plugin.register(() => { this.desk.panelHost.destroy(); });
    // Wird die Befragungsnotiz gelöscht, gilt der Wurf wieder als ungespeichert (er lässt sich als neue Notiz speichern); eine später am selben Pfad angelegte Notiz bleibt unberührt.
    plugin.registerEvent(this.app.vault.on("delete", (gone) => { this.desk.noteDeleted(gone.path); }));
    plugin.registerView(VIEW_TYPE_YIJING, (leaf) => new OracleView(leaf, this, this.desk));

    plugin.addRibbonIcon("sparkles", t("ribbon.tooltip"), () => {
      void this.activateView();
    });

    addOpenSidebarCommand(plugin, { id: "open-view", lang: getLang(), open: () => void this.activateView() });
    plugin.addCommand({
      id: "cast-note",
      name: t("cmd.castNote"),
      callback: () => void this.castDirect("note"),
    });
    plugin.addCommand({
      id: "cast-cursor",
      name: t("cmd.castCursor"),
      checkCallback: (checking) => {
        const can = this.commandNoteOpen();
        if (can && !checking) void this.castDirect("cursor");
        return can;
      },
    });

    // „Stände dieser Datei“: vor jedem Überschreiben einer Reading-Note legt das Fenster einen Schnappschuss an.
    addSnapshotBrowserCommand(plugin, { pluginId: plugin.manifest.id, strings: { lang: getLang() === "de" ? "de" : "en" } });
    registerThinkingCommand(plugin, () => this.views()[0]?.thinkingTarget(), { strings: { lang: getLang() === "de" ? "de" : "en" } });

    const settingsTab = new SettingsTab(this.app, plugin, this, this.llm);
    this.settingTab = settingsTab;
    plugin.addSettingTab(settingsTab);
    plugin.register(() => { settingsTab.dispose(); });
    // Der Host rendert beim Oeffnen des Tabs die bei addSettingTab gecachten Definitionen (SettingsTab-Kommentar "Fallstrick 2") —
    // installiert sich der LLM Endpoint Manager erst NACH diesem Zeitpunkt, bliebe die Endpunkt-Zeile sonst veraltet. Seit Kit 0.61.0
    // zieht das Abo selbst nach, wenn der Manager erst nach dem Plugin erscheint, und ruft `cb` dann einmal.
    plugin.register(onEndpointManagerChanged(this.app, () => {
      settingsTab.refresh();
      for (const v of this.views()) v.reloadModelRow();
    }));

    this.cli = registerYijingOracleCli(plugin, this);
  }

  resolveReadingLang(): Lang {
    return resolveReadingLang(this.settings, readObsidianLanguage());
  }

  async saveSettings(): Promise<void> {
    await this.plugin.saveData(this.settings);
    // Endpunkt, Modell und Denkstufe ändern sich auch in den Einstellungen: die Modellzeile des offenen Panels zieht nach.
    for (const v of this.views()) v.syncModelRow();
  }

  setStatusBarVisible(on: boolean): void {
    this.desk.panelHost.setStatusBarVisible(on);
  }

  private views(): OracleView[] {
    return this.app.workspace.getLeavesOfType(VIEW_TYPE_YIJING).flatMap((leaf) => (leaf.view instanceof OracleView ? [leaf.view] : []));
  }

  /** Kit `openSidebarView`: vorhandenes Blatt aufdecken, sonst rechts anlegen (ohne Seitenleiste ein Tab). */
  private async activateView(): Promise<void> {
    await openSidebarView(this.app.workspace, VIEW_TYPE_YIJING);
  }

  /** Hat der Befehl „an der Schreibmarke“ eine beschreibbare Notiz? Liegt der Fokus in der eigenen Seitenleiste, gilt die zuletzt benutzte Notiz (`editorCallback` fand dort keine; gemessen in 1.15.1). */
  private commandNoteOpen(): boolean {
    const { workspace } = this.app;
    if (workspace.getActiveViewOfType(MarkdownView) === null && workspace.getActiveViewOfType(OracleView) === null) return false;
    return Boolean(mainMarkdownView(this.app)?.editor);
  }

  /** Direkter Wurf ohne Panel (Command). Fragelos; nutzt die Standard-Einstellungen. */
  private async castDirect(mode: OutputMode): Promise<void> {
    let draw: Draw;
    try {
      draw = drawReading(this.settings, { lang: this.resolveReadingLang(), question: "", date: localIso(new Date(), { seconds: false }) });
    } catch (e) {
      new Notice(t("notice.dataError"));
      console.error("[yijing-oracle]", e);
      return;
    }
    // Ab hier sind die Daten in Ordnung: was jetzt wirft, ist das Anlegen oder Öffnen der Datei.
    try {
      const result = await writeReading(this.app, noteInput(draw, this.settings), mode, this.settings);
      if (result.file) {
        new Notice(t("notice.saved", result.file.basename));
        if (result.mode === "note" && this.settings.openAfterCreate) {
          await openNote(this.app, result.file);
        }
      }
    } catch (e) {
      new Notice(t("notice.writeError", errorMessage(e)));
      console.error("[yijing-oracle]", e);
    }
  }
}
