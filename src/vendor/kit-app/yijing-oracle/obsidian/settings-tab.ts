// vendored from obsidian-kit@0.129.1, src/apps/yijing-oracle/obsidian/settings-tab.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Settings-Tab: der Host zeichnet aus `getSettingDefinitions()` (Floor 1.15.1, kein `display()`).
// Bedingte Zeilen werden WEGGELASSEN, nicht per `visible` versteckt — der native Renderer wertet `visible` an Gruppen-Items nicht aus.
//
// Die Sektionen waren bis 2026-07-20 einklappbar (vendored kit-obsidian/collapsible).
// Aufgegeben, weil einklappbare Sektionen und die deklarative API sich ausschließen:
// SettingDefinitionGroup kennt kein Collapse. Suchbarkeit löst das Auffinden besser.
import { type App, type Plugin, PluginSettingTab, type SettingDefinitionItem } from "obsidian";
import { getLang, t } from "../../../kit/i18n";
import { installUpdateOnShow } from "../../../kit-obsidian/settings_walker";
import { statusBarEnabled, statusBarSettingDefinition } from "../../../kit-obsidian/status-bar-item";
import { type ControlKey, readControl, writeControl } from "../core/settings-controls";
import {
  calloutRows,
  frontmatterRows,
  generalRows,
  noteContentRows,
  noteStorageRows,
} from "./settings-note";
import { helpSettingDefinitionFor } from "../../../kit-obsidian/help-setting";
import { llmRows } from "./settings-llm";
import { linkSettingDefinitions, resolveLinkSettingsStrings } from "../../../kit-obsidian/link-settings";
import { readImageGenApi } from "../../../kit-obsidian/capability-apis";
import { DEFAULT_IMAGE_SETTINGS } from "../core/image-settings";
import { type SectionCtx, type SettingRow } from "./settings-ctx";
import { type SettingsHost } from "../core/settings";
import { type LlmConnection } from "../../../kit-obsidian/llm-connection";

/** Linkschutz der Deutung: die zwei Schalter des Kits („Links und Bilder in Antworten“), beide aus. Die Zeilen und ihre Texte (EN/DE) kommen aus `link-settings`; hier steht nur, wohin sie schreiben. */
export function linkRows(ctx: SectionCtx): SettingRow[] {
  const s = ctx.host.settings;
  return linkSettingDefinitions({
    allowObsidianLinks: s.allowObsidianLinks,
    allowLocalImages: s.allowLocalImages,
    strings: { lang: getLang() },
    heading: false,
    onChange: (key, value) => {
      ctx.host.settings[key] = value;
      ctx.save();
    },
  });
}

/** Bildmeditation: der Bild-Server, die Größe und der Negativ-Prompt gehören local-image-generator; hier steht der Stil-Zusatz und der Hinweis, woher die Bilder kommen. */
export function imageRows(ctx: SectionCtx): SettingRow[] {
  const vorhanden = readImageGenApi(ctx.app) !== null;
  return [
    {
      name: t("set.imgProvider"),
      desc: vorhanden ? t("set.imgProviderReady") : t("set.imgProviderMissing"),
    },
    {
      name: t("set.imgStyle"),
      desc: t("set.imgStyleDesc"),
      control: { type: "text", key: "image.styleSuffix", placeholder: DEFAULT_IMAGE_SETTINGS.styleSuffix },
    },
  ];
}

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
      {
        type: "group",
        heading: t("set.secGeneral"),
        items: [
          ...generalRows(),
          // Kit-Baustein Statusleisten-Eintrag (UI-STANDARD § 8): Schalter für den Eintrag, solange eine Deutung ohne offenes Panel läuft oder wartet.
          statusBarSettingDefinition({
            value: statusBarEnabled(this.host.settings.showStatusBar),
            onChange: async (v) => {
              this.host.settings.showStatusBar = v;
              this.host.setStatusBarVisible(v);
              await this.host.saveSettings();
            },
            strings: { lang: getLang() === "de" ? "de" : "en" },
          }),
        ],
      },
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
