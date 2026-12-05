// vendored from obsidian-kit@0.130.0, src/apps/yijing-oracle/core/settings.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Settings-Typen + Defaults. Pure (kein obsidian-Import) — von check:pure erfasst. Die
// Render-Schicht lebt in obsidian/settings/ und re-exportiert diese Symbole, damit die
// bestehenden Import-Pfade (main.ts, view.ts) unverändert bleiben.
import { pickLang } from "../../../kit/i18n";
import { type Lang, type Register } from "./data";
import { DEFAULT_FRONTMATTER_FIELDS, type FrontmatterField } from "./frontmatter";
import { DEFAULT_FILENAME_TEMPLATE } from "./filename";
import { type CalloutConfig, DEFAULT_CALLOUTS } from "./note-callouts";
import { type LlmSettings, DEFAULT_LLM_SETTINGS } from "./llm-settings";
import { type ImageSettings, DEFAULT_IMAGE_SETTINGS } from "./image-settings";
import { type RequestSettings, DEFAULT_REQUEST_SETTINGS } from "../../../kit/sampling-profiles";

export type OutputMode = "note" | "cursor";

export interface PluginSettings {
  /** "auto" folgt der Obsidian-Sprache; sonst feste Reading-Sprache. */
  readingLang: "auto" | Lang;
  register: Register;
  defaultOutput: OutputMode;
  readingsFolder: string;
  /** Dateiname-Schema mit Platzhaltern ({date} {time} {hex} {resulting} {hexpair} {question}). */
  filenameTemplate: string;
  openAfterCreate: boolean;
  /** Frontmatter überhaupt anlegen? */
  includeFrontmatter: boolean;
  /** Pro Key: Name + Aktiv-Haken. */
  frontmatterFields: FrontmatterField[];
  /** LLM-Deutungs-Konfiguration. */
  llm: LlmSettings;
  /** Sampling-Profile (Modus creative): Ueberschreibungen, Denkstufe. Nie frei im Code — die
   *  Werte loest `resolveRequestParams` aus der Kit-Tabelle auf. */
  request: RequestSettings;
  /** Bildgenerierung (Bildmeditation). */
  image: ImageSettings;
  /** Callout-Wrapping der Wilhelm-Abschnitte in der Note. */
  callouts: CalloutConfig;
  /** Wilhelms Fußnoten als Anmerkungen-Abschnitt in die Note schreiben. */
  showNotes: boolean;
  /** Linkschutz der Deutung (Kit `dom-guard`, seit obsidian-kit 0.70.0): `obsidian://`-Links in der Antwort behalten? Default aus,
   *  eine Antwort soll keine Obsidian-Aktion auslösen (etwa einen anderen Vault öffnen). */
  allowObsidianLinks: boolean;
  /** Lokale Bilder aus dem Vault in der Antwort zeigen? Default aus; entfernte Bilder bleiben immer gesperrt. */
  allowLocalImages: boolean;
  /** Eintrag in der Statusleiste, solange eine Deutung ohne offenes Panel läuft oder wartet (Kit `status-bar-item`). Ohne Wert gilt „an“. */
  showStatusBar: boolean;
  /** Legacy: Auf-/Zu-Zustand der früher einklappbaren Settings-Sektionen. Seit dem
   *  Wegfall der Collapsibles (2026-07-20) liest den Wert kein Codepfad mehr; das Feld
   *  bleibt, damit gespeicherte Konfigurationen ohne Migration laden. */
  uiCollapsed: Record<string, boolean>;
}

export const DEFAULT_SETTINGS: PluginSettings = {
  readingLang: "auto",
  register: "neutral",
  defaultOutput: "note",
  readingsFolder: "Yijing/Readings",
  filenameTemplate: DEFAULT_FILENAME_TEMPLATE,
  openAfterCreate: true,
  includeFrontmatter: true,
  frontmatterFields: DEFAULT_FRONTMATTER_FIELDS,
  llm: DEFAULT_LLM_SETTINGS,
  request: DEFAULT_REQUEST_SETTINGS,
  image: DEFAULT_IMAGE_SETTINGS,
  callouts: DEFAULT_CALLOUTS,
  showNotes: true,
  allowObsidianLinks: false,
  allowLocalImages: false,
  showStatusBar: true,
  uiCollapsed: {},
};

/** Löst die effektive Reading-Sprache auf: "auto" → aus dem UI-Locale abgeleitet. */
export function resolveReadingLang(settings: PluginSettings, uiLocale?: string | null): Lang {
  return settings.readingLang === "auto" ? pickLang(uiLocale) : settings.readingLang;
}

/** Schmaler Vertrag der Settings-UI zum Plugin (UI-STANDARD §4: die View kennt weder Plugin
 *  noch Ports direkt). */
export interface SettingsHost {
  settings: PluginSettings;
  saveSettings(): Promise<void>;
  /** Der Schalter „Statusleiste“ wurde umgelegt (der Eintrag erscheint oder verschwindet sofort). */
  setStatusBarVisible(on: boolean): void;
}
