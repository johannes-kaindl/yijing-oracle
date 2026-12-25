// vendored from obsidian-kit@0.169.0, src/apps/yijing-oracle/obsidian/settings-tab.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Settings-Tab: der Host zeichnet aus `getSettingDefinitions()` (Floor 1.15.1, kein `display()`).
// Die Seite besteht aus den Bereichen der Kit-Übersicht (Unterseiten); bedingte Zeilen (Frontmatter-Felder) tragen `visible`, das der Host bei jedem Zeichnen auswertet.
//
// Die Sektionen waren bis 2026-07-20 einklappbar (vendored kit-obsidian/collapsible).
// Aufgegeben, weil einklappbare Sektionen und die deklarative API sich ausschließen:
// SettingDefinitionGroup kennt kein Collapse. Suchbarkeit löst das Auffinden besser.
import { type App, type Plugin, PluginSettingTab, type SettingDefinitionItem } from "obsidian";
import { getLang, t } from "../../../kit/i18n";
import { installUpdateOnShow } from "../../../kit-obsidian/settings_walker";
import { installSettingsOverviewRefresh, settingsOverviewDefinitions, type SettingsArea } from "../../../kit-obsidian/settings-overview";
import { statusBarEnabled, statusBarSettingDefinition } from "../../../kit-obsidian/status-bar-item";
import { readControl, writeControl } from "../core/settings-controls";
import {
  calloutRows,
  frontmatterRows,
  generalRows,
  noteRows,
  storageRows,
} from "./settings-note";
import { llmConnectionRow, llmRows } from "./settings-llm";
import { linkSettingDefinitions } from "../../../kit-obsidian/link-settings";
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
  private readonly uninstallOverview: () => void;

  constructor(
    app: App,
    plugin: Plugin,
    private readonly host: SettingsHost,
    private readonly llm: LlmConnection,
  ) {
    super(app, plugin);
    // Bedingte Zeilen hängen von fremdem Zustand ab (LLM Endpoint Manager): beim erneuten Zeigen die Definitionen neu lesen.
    this.uninstallRefresh = installUpdateOnShow(this);
    // Kurzwert und Warnzeichen der Bereiche nach jedem Speichern nachziehen, wenn sich etwas Sichtbares geändert hat (Kit `settings-overview`).
    this.uninstallOverview = installSettingsOverviewRefresh(this, () => this.areas(), plugin);
  }

  // ── Die eine Wahrheit ──────────────────────────────────────────────────────
  getSettingDefinitions(): SettingDefinitionItem[] {
    // Hilfe-Zeile (UI-STANDARD §8) zuerst, dann die Bereiche (Kit `settings-overview`, ab 20 Zeilen Unterseiten): Kit-Texte nach der UI-Sprache (K17); GitHub-Repo-Name, nicht die Plugin-ID (beide heißen hier gleich).
    const lang = getLang() === "de" ? "de" : "en";
    return settingsOverviewDefinitions({
      help: { repo: "yijing-oracle", lang },
      areas: this.areas(),
      lang,
      // Zeile „Aufbau der Einstellungen“ in der Darstellung; ein Wert des Settings Assistant geht vor.
      layout: {
        tab: this,
        value: () => this.host.settings.settingsLayout,
        onChange: async (value) => {
          const before = this.host.settings.settingsLayout;
          this.host.settings.settingsLayout = value;
          // Scheitert das Speichern, gilt weiter der gespeicherte Stand (der Baustein meldet den Fehler und zeichnet neu).
          try { await this.host.saveSettings(); } catch (e) { this.host.settings.settingsLayout = before; throw e; }
        },
      },
    });
  }

  /** Die Bereiche: zuerst die Fachbereiche des Plugins, dann fest Ablage, Darstellung, Verbindung. Bedingte Zeilen (Frontmatter-Felder) tragen `visible`. */
  private areas(): SettingsArea[] {
    const ctx = this.ctx();
    const lang = getLang() === "de" ? "de" : "en";
    return [
      { kind: "fach", name: t("set.secGeneral"), desc: t("set.areaGeneralDesc"), items: generalRows() },
      { kind: "fach", name: t("set.areaNote"), desc: t("set.areaNoteDesc"), items: noteRows() },
      { kind: "fach", name: t("set.fmHead"), desc: t("set.areaFmDesc"), items: frontmatterRows(ctx) },
      { kind: "fach", name: t("set.calloutHead"), desc: t("set.areaCalloutDesc"), items: calloutRows(ctx) },
      { kind: "fach", name: t("set.llmHead"), desc: t("set.areaLlmDesc"), items: llmRows(ctx) },
      { kind: "fach", name: t("set.imgHead"), desc: t("set.areaImgDesc"), items: imageRows(ctx) },
      { kind: "storage", items: storageRows(ctx) },
      {
        kind: "appearance",
        items: [
          // Kit-Baustein Statusleisten-Eintrag (UI-STANDARD § 8): Schalter für den Eintrag, solange eine Deutung ohne offenes Panel läuft oder wartet.
          statusBarSettingDefinition({
            value: statusBarEnabled(this.host.settings.showStatusBar),
            onChange: async (v) => {
              this.host.settings.showStatusBar = v;
              this.host.setStatusBarVisible(v);
              await this.host.saveSettings();
            },
            strings: { lang },
          }),
          ...linkRows(ctx),
        ],
      },
      { kind: "connection", items: [llmConnectionRow(ctx)] },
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
    this.uninstallOverview();
  }

  hide(): void {
    this.llm.hideSettings();
  }
}
