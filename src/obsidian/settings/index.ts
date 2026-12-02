// Settings-Tab: der Host zeichnet aus `getSettingDefinitions()` (Floor 1.15.1, kein `display()`).
// Bedingte Zeilen werden WEGGELASSEN, nicht per `visible` versteckt — der native Renderer wertet `visible` an Gruppen-Items nicht aus.
//
// Die Sektionen waren bis 2026-07-20 einklappbar (vendored kit-obsidian/collapsible).
// Aufgegeben, weil einklappbare Sektionen und die deklarative API sich ausschließen:
// SettingDefinitionGroup kennt kein Collapse. Suchbarkeit löst das Auffinden besser.
import { type App, type Plugin, PluginSettingTab, type SettingDefinitionItem } from "obsidian";
import { getLang, t } from "../../vendor/kit/i18n";
import { installUpdateOnShow } from "../../vendor/kit-obsidian/settings_walker";
import { type ControlKey, readControl, writeControl } from "../../core/settings/controls";
import {
  calloutRows,
  frontmatterRows,
  generalRows,
  noteContentRows,
  noteStorageRows,
} from "./note-section";
import { helpSettingDefinitionFor } from "../../vendor/kit-obsidian/help-setting";
import { llmRows } from "./llm-section";
import { linkRows } from "./link-section";
import { resolveLinkSettingsStrings } from "../../vendor/kit-obsidian/link-settings";
import { imageRows } from "./image-section";
import { type SectionCtx } from "./section-ctx";
import { type SettingsHost } from "../../core/settings";
import { type LlmConnection } from "../../vendor/kit-obsidian/llm-connection";

// Import-Pfade der Bestands-Aufrufer (main.ts, view.ts) unverändert halten.
export { DEFAULT_SETTINGS, resolveReadingLang } from "../../core/settings";
export type { OutputMode, PluginSettings, SettingsHost } from "../../core/settings";
export { DEFAULT_LLM_SETTINGS } from "../../core/llm/settings-defaults";
export type { LlmSettings } from "../../core/llm/settings-defaults";

export class SettingsTab extends PluginSettingTab {
  private readonly uninstallRefresh: () => void;

  constructor(
    app: App,
    plugin: Plugin,
    private readonly host: SettingsHost,
    private readonly llm: LlmConnection,
  ) {
    super(app, plugin);
    // Bedingte Zeilen hängen von fremdem Zustand ab (LLM Endpoint Manager): beim erneuten Zeigen die Definitionen neu lesen.
    this.uninstallRefresh = installUpdateOnShow(this);
  }

  // ── Die eine Wahrheit ──────────────────────────────────────────────────────
  getSettingDefinitions(): SettingDefinitionItem<ControlKey>[] {
    const ctx = this.ctx();
    return [
      // Hilfe-Zeile (UI-STANDARD §8): Kit-Texte nach der UI-Sprache (K17); GitHub-Repo-Name, nicht die Plugin-ID (beide heißen hier gleich).
      helpSettingDefinitionFor({ repo: "yijing-oracle", lang: getLang() }),
      { type: "group", heading: t("set.secGeneral"), items: generalRows() },
      { type: "group", heading: t("set.secNoteStorage"), items: noteStorageRows() },
      { type: "group", heading: t("set.fmHead"), items: frontmatterRows(ctx) },
      { type: "group", heading: t("set.secNoteContent"), items: noteContentRows() },
      { type: "group", heading: t("set.calloutHead"), items: calloutRows(ctx) },
      { type: "group", heading: t("set.llmHead"), items: llmRows(ctx) },
      { type: "group", heading: resolveLinkSettingsStrings({ lang: getLang() }).heading, items: linkRows(ctx) },
      { type: "group", heading: t("set.imgHead"), items: imageRows(ctx) },
    ];
  }

  // ── Wert-Vertrag der deklarativen API ──────────────────────────────────────
  getControlValue(key: string): unknown {
    return readControl(this.host.settings, key);
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    // Alles läuft durch die pure Registry: der deklarative Host prüft nur den Control-Typ,
    // nicht unsere Grenzen (Trim, Default-Rückfall, Zahl-Coercion).
    const needsRefresh = writeControl(this.host.settings, key, value);
    await this.host.saveSettings();
    if (needsRefresh) this.refresh();
  }

  // ── Was die Sektionen zum Wirken brauchen ──────────────────────────────────
  private ctx(): SectionCtx {
    return {
      host: this.host,
      llm: this.llm,
      app: this.app,
      write: (key, value) => {
        void this.setControlValue(key, value);
      },
      save: () => {
        void this.host.saveSettings();
      },
      rerender: () => {
        this.refresh();
      },
    };
  }

  /** Neu zeichnen. Öffentlich, weil `main.ts` sie auch von AUSSEN braucht: installiert oder entfernt sich der LLM Endpoint
   *  Manager, WÄHREND der Tab schon existiert (Plugin-Ladereihenfolge ist nicht garantiert), bliebe die Endpunkt-Zeile sonst
   *  bis zur nächsten eigenen Werteänderung veraltet. */
  refresh(): void {
    this.update();
  }

  /** Beim Entladen den Haken wieder lösen. */
  dispose(): void {
    this.uninstallRefresh();
  }

  hide(): void {
    this.llm.hideSettings();
  }
}
