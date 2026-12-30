// vendored from obsidian-kit@0.172.0, src/apps/yijing-oracle/index.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Yijing Oracle als App im Kit (Welle 41): Drei-Münzen-I-Ging im Vault — Hexagramm-Texte nach Richard Wilhelm (DE/EN), jede Befragung eine durchsuchbare Notiz, dazu optional KI-Deutung und Meditationsbild.
 *  Das Plugin im Repo trägt nur Manifest, `main.ts` (Klasse `extends Plugin`, ruft `mountYijingOracle`), `styles.css` (`YIJING_ORACLE_CSS` aus `./styles` und die Kit-Bausteine) und Doku.
 *  Die Hexagramm-Daten liegen als JSON in `data/` und werden mitvendort (`tools/kit-sync`, byte-gleich). Kein Export über das Haupt-Barrel; vendort wird `src/apps/yijing-oracle/` nach `src/vendor/kit-app/yijing-oracle/`. */
import type { Plugin } from "obsidian";
import { initPluginLanguage } from "../../kit-obsidian/plugin-language";
import type { PluginSettings } from "./core/settings";
import { YijingOracleApp } from "./obsidian/app";
import { YIJING_ORACLE_STRINGS } from "./strings";
import { watchExternalSettings } from "../../kit-obsidian/external-settings";

export { YIJING_ORACLE_STRINGS, YIJING_ORACLE_STRINGS_EN, YIJING_ORACLE_STRINGS_DE } from "./strings";
export { YijingOracleApp } from "./obsidian/app";
export { VIEW_TYPE_YIJING } from "./obsidian/view";
export type { PluginSettings } from "./core/settings";

/** Was `mountYijingOracle` am Plugin-Objekt bereitstellt (die Naht für GUI-Smoke, Aufnahme-Treiber und das Dach-Werkzeug `setPluginSetting`). */
export interface YijingOracleSeam {
  settings: PluginSettings;
  readonly llm: YijingOracleApp["llm"];
  saveSettings(): Promise<void>;
  resolveReadingLang(): ReturnType<YijingOracleApp["resolveReadingLang"]>;
}

/** Registriert Texte, Einstellungen, Ansicht, Befehle, Ribbon und Einstellungs-Tab. Aufrufort: `onload`. */
export async function mountYijingOracle(plugin: Plugin): Promise<YijingOracleApp> {
  // Die Sprache vor jedem sichtbaren Text: Obsidian liest Befehlsnamen nur beim Registrieren.
  initPluginLanguage({ strings: YIJING_ORACLE_STRINGS });
  const app = new YijingOracleApp(plugin);
  Object.defineProperties(plugin, {
    settings: { get: () => app.settings, set: (v: PluginSettings) => { app.settings = v; }, configurable: true },
    llm: { get: () => app.llm, set: (v: YijingOracleApp["llm"]) => { app.llm = v; }, configurable: true },
    saveSettings: { value: () => app.saveSettings(), configurable: true },
    resolveReadingLang: { value: () => app.resolveReadingLang(), configurable: true },
  });
  // Vor dem ersten loadData: Sync vom anderen Gerät neu einlesen (Kit `external-settings`).
  const external = watchExternalSettings(plugin, () => app.settings, (data) => { app.reloadSettings(data); });
  await external.start(() => app.load());
  return app;
}
