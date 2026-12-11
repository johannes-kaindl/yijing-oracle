// vendored from obsidian-kit@0.149.0, src/apps/yijing-oracle/obsidian/readings.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Die gespeicherten Befragungen im Lese-Ordner: eine Auswahlregel für die Liste im Panel, die CLI-Aktion `readings` und den Statusbefehl. Liest nur.
import { type App, type TFile, normalizePath } from "obsidian";
import { MARKER_KEY } from "../core/frontmatter";
import type { PluginSettings } from "../core/settings";

/** Wie viele Einträge die Liste im Panel zeigt (und `readings` ohne `limit=`). */
export const HISTORY_LIMIT = 30;

/** Alle Markdown-Notizen unterhalb von `folder` mit dem Marker der Befragung, die jüngste (`ctime`) zuerst. `""` und `/` sind die Vault-Wurzel. */
export function readingFiles(app: App, folder: string): TFile[] {
  const normalized = normalizePath(folder);
  const prefix = normalized === "" || normalized === "/" ? "" : `${normalized}/`;
  return app.vault
    .getMarkdownFiles()
    .filter((f) => f.path.startsWith(prefix))
    .filter((f) => app.metadataCache.getFileCache(f)?.frontmatter?.[MARKER_KEY] === true)
    .sort((a, b) => b.stat.ctime - a.stat.ctime);
}

/** Die Nummer des Hexagramms, wie die Liste sie zeigt: der eingestellte Frontmatter-Key des Felds `hexagram`, sonst der Standardname
 *  (Notizen von vor dem Umbenennen); `null`, wenn die Notiz keine trägt. */
export function readingHexagram(app: App, file: TFile, fields: PluginSettings["frontmatterFields"]): number | null {
  const fm = app.metadataCache.getFileCache(file)?.frontmatter;
  const key = fields.find((f) => f.id === "hexagram")?.key ?? "hexagram";
  const hex: unknown = fm?.[key] ?? fm?.hexagram;
  return typeof hex === "number" ? hex : null;
}
