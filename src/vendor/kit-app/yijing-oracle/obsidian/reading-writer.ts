// vendored from obsidian-kit@0.145.0, src/apps/yijing-oracle/obsidian/reading-writer.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Schreibt ein gerendertes Reading in den Vault — als neue Note ODER an den Cursor der
// aktiven Note. Einzige Stelle mit Datei-I/O; render.ts bleibt rein.
import { type App, Notice, TFile, normalizePath } from "obsidian";
import { type RenderedReading } from "../core/render";
import { buildFilename } from "../core/filename";
import { type Lang } from "../core/data";
import { renderInterpretationBlock, type InterpretationData, type ThinkingInNote } from "../core/interpretation";
import { BrokenZoneError, insertInterpretation } from "../core/llm-insert";
import { insertArtwork, renderArtworkBlock } from "../core/artwork";
import { t } from "../../../kit/i18n";
import { errorMessage } from "../../../kit/error-message";
import { mainMarkdownView } from "../../../kit-obsidian/main-markdown-view";
import { createNote } from "../../../kit-obsidian/create-note";
import { pathReserved } from "../../../kit-obsidian/path-reservation";
import { readPluginApi } from "../../../kit-obsidian/plugin-api";
import { obsidianWritePorts } from "../../../kit-obsidian/write-ports";
import { editAtomic } from "../../../kit/note-edit";
import { applyPolicy, DEFAULT_FILENAME_POLICY, firstFreeNameAsync } from "../../../kit/filename-policy";
import { FILENAME_SANITIZER_PLUGIN_ID, isFilenameSanitizerApi } from "../../../kit/filename-sanitizer-source";
import { type Draw } from "../core/draw";
import { type OutputMode, type PluginSettings } from "../core/settings";

export interface WriteResult {
  file: TFile | null;
  /** Der tatsächlich verwendete Modus (kann bei fehlendem Editor von "cursor" auf "note" fallen). */
  mode: OutputMode;
}

/** Zerlegt die ISO-nahe Zeitmarke "2026-07-12T10:34" in Datums- und HHMM-Teil. */
function splitStamp(stamp: string): { date: string; time: string } {
  const [date = "", time = ""] = stamp.split("T");
  return { date, time: time.replace(":", "") };
}

export interface WriteInput {
  rendered: RenderedReading;
  date: string;
  question: string;
  hexNumber: number;
  resultingNumber: number | null;
  /** Reading-Sprache — steuert die Labels des Deutungs-Blocks. */
  lang: Lang;
  /** Optionale KI-Deutung; null → keine Deutung einbetten. */
  interpretation?: InterpretationData | null;
  /** Generiertes Meditationsbild; null/undefined → kein Bild-Abschnitt. */
  artwork?: { path: string; scene: string } | null;
  /** Wie Reasoning in die Note wandert. */
  thinkingInNote: ThinkingInNote;
  /** Ist die Note zu diesem Wurf schon vorhanden, wird sie modifiziert statt neu angelegt. */
  existingFile?: TFile | null;
}

/** Baut den Deutungs-Markdown-Block, wenn eine Deutung vorliegt — sonst null. */
function interpretationBlock(input: WriteInput): string | null {
  if (!input.interpretation) return null;
  return renderInterpretationBlock(input.interpretation, {
    lang: input.lang,
    thinkingInNote: input.thinkingInNote,
  });
}

/** Der Bild-Block für die Note unter `notePath`; wirft, wenn die Bilddatei nicht mehr im Vault liegt. */
export function artworkBlockFor(app: App, notePath: string, artwork: { path: string; scene: string }, lang: Lang, settings: PluginSettings): string {
  const att = app.vault.getFileByPath(artwork.path);
  if (!att) throw new Error(`image file missing: ${artwork.path}`);
  const raw = app.fileManager.generateMarkdownLink(att, notePath);
  const embed = raw.startsWith("!") ? raw : `!${raw}`;
  return renderArtworkBlock({ embed, scene: artwork.scene, lang, callout: settings.callouts.artwork });
}

/** Ändert eine vorhandene Reading-Note in einem Zug (Kit `editAtomic`): im Quellmodus über den Editor (ungespeicherter Stand zählt, Rückgängig wirkt), sonst über `vault.process`.
 *  Ein Wurf von `change` (kaputtes Marker-Paar) kommt beim Aufrufer an; ein Schreibfehler ebenso. */
async function editReading(app: App, file: TFile, change: (current: string) => string): Promise<void> {
  const result = await editAtomic(obsidianWritePorts(app), file.path, (current) => ({ outcome: null, next: change(current) }));
  if (result.kind === "error") throw new Error(`${result.reason}: ${file.path}: ${errorMessage(result.error)}`);
}

/** Setzt den Bild-Block idempotent in die Note ein. Die Bilddatei liegt schon im Vault (local-image-generator hat sie
 *  geschrieben); die Note verweist nur darauf. Fehler brechen das Speichern der Note NICHT ab (Spec §Fehler). `true`: das Bild steht in der Note. */
export async function attachArtwork(
  app: App,
  file: TFile,
  artwork: { path: string; scene: string },
  lang: Lang,
  settings: PluginSettings,
): Promise<boolean> {
  try {
    const block = artworkBlockFor(app, file.path, artwork, lang, settings);
    await editReading(app, file, (cur) => insertArtwork(cur, block));
    return true;
  } catch (e) {
    new Notice(e instanceof BrokenZoneError ? t("notice.zoneBroken", t("zone.bild")) : t("notice.imageSaveError"));
    console.error("[yijing-oracle]", e);
    return false;
  }
}

/** Die Eingaben zum Anlegen der Note eines frischen Wurfs (ohne Deutung und Bild). */
export function noteInput(draw: Draw, settings: PluginSettings): WriteInput {
  return {
    rendered: draw.rendered,
    date: draw.date,
    question: draw.question,
    hexNumber: draw.reading.primaryNumber,
    resultingNumber: draw.reading.resultingNumber,
    lang: draw.lang,
    interpretation: null,
    thinkingInNote: settings.llm.thinkingInNote,
  };
}

/** Name der Note (ohne `.md`) nach dem Schema der Einstellungen. */
function readingNoteName(input: WriteInput, settings: PluginSettings): string {
  const { date, time } = splitStamp(input.date);
  return buildFilename(settings.filenameTemplate, {
    date,
    time,
    hexagram: input.hexNumber,
    resulting: input.resultingNumber,
    question: input.question,
  });
}

export type ReadingPathPeek =
  | { ok: true; path: string; /** Der Plugin `filename-sanitizer` würde den Namen noch ändern; `path` folgt dann den Kit-Regeln. */ nameMayDiffer: boolean }
  | { ok: false; reason: string };

/** Wohin `writeReading` eine neue Note legen würde — liest nur: kein Ordner, keine Datei, kein Protokoll. Die Regeln sind die von Kit `createNote` (Ordner, Name, erster freier Name);
 *  anders als dort wird `filename-sanitizer` nur befragt (`checkName`), denn sein `sanitizeName` protokolliert eine Änderung. */
export async function peekReadingPath(app: App, input: WriteInput, settings: PluginSettings): Promise<ReadingPathPeek> {
  const raw = settings.readingsFolder.trim();
  if (raw.split(/[\\/]/).some((part) => part === "." || part === "..")) return { ok: false, reason: `"${raw}" contains "." or ".."` };
  const folder = normalizePath(raw);
  const atRoot = folder === "" || folder === "/";
  if (!atRoot) {
    const parts = folder.split("/");
    for (let i = 1; i <= parts.length; i++) {
      const prefix = parts.slice(0, i).join("/");
      if (app.vault.getAbstractFileByPath(prefix) instanceof TFile) return { ok: false, reason: `"${prefix}" is a file` };
    }
  }
  const wanted = `${readingNoteName(input, settings)}.md`;
  const sanitizer = readPluginApi(app, FILENAME_SANITIZER_PLUGIN_ID, isFilenameSanitizerApi);
  let name = wanted;
  let nameMayDiffer = false;
  if (sanitizer === null) name = applyPolicy(wanted, DEFAULT_FILENAME_POLICY, "file").name;
  else {
    const check = sanitizer.checkName(wanted);
    if (!("valid" in check) || !check.valid) {
      name = applyPolicy(wanted, DEFAULT_FILENAME_POLICY, "file").name;
      nameMayDiffer = true;
    }
  }
  const taken = async (p: string): Promise<boolean> => pathReserved(app, p) !== null || app.vault.getAbstractFileByPath(p) !== null || (await app.vault.adapter.exists(p));
  const path = await firstFreeNameAsync(atRoot ? name : `${folder}/${name}`, "file", taken);
  return { ok: true, path, nameMayDiffer };
}

/** Ordner, Name (ohne `.md`) und Inhalt einer neuen Reading-Note — mit Frontmatter-Zäunen nur, wenn welches vorhanden ist. */
export function readingNote(input: WriteInput, settings: PluginSettings): { folder: string; name: string; content: string } {
  const { rendered } = input;
  const block = interpretationBlock(input);
  const body = block ? insertInterpretation(rendered.body, block) : rendered.body;
  const content = rendered.frontmatter
    ? `---\n${rendered.frontmatter}\n---\n\n${body}`
    : body;
  return { folder: settings.readingsFolder, name: readingNoteName(input, settings), content };
}

/** Der Deutungs-Block der Eingabe, idempotent in `current` gesetzt; ohne Deutung bleibt der Text. */
export function withInterpretation(current: string, input: WriteInput): string {
  const block = interpretationBlock(input);
  return block ? insertInterpretation(current, block) : current;
}

/** Setzt einen Link auf `file` an der Cursor-Position der aktiven Note (nicht-destruktiv). `false` (mit Meldung): es gibt keinen Editor. */
export function insertReadingLink(app: App, file: TFile): boolean {
  // Beim Klick auf den Panel-Knopf ist das Sidebar-Panel die aktive Ansicht; das Kit nimmt dann die zuletzt benutzte Notiz.
  // `editor` ist im Lesemodus null (dort verpufft `replaceRange`).
  const main = mainMarkdownView(app);
  if (main?.editor) {
    const link = app.fileManager.generateMarkdownLink(file, main.file.path);
    main.editor.replaceRange(link, main.editor.getCursor("to"));
    return true;
  }
  new Notice(t("notice.noEditor"));
  return false;
}

/** Legt die Reading-Note an; nie über eine vorhandene Datei. */
async function createReadingNote(app: App, input: WriteInput, settings: PluginSettings): Promise<TFile> {
  // Kit `createNote` (Welle 39): legt den Ordner an, nummeriert einen belegten Namen (`Name 2`, bis 0.20 `Name (2)`) und reserviert den Pfad bis zum Anlegen —
  // zwei Würfe in derselben Minute überschreiben einander nicht mehr (Obsidians `vault.create` wirft bei gleichzeitigen Aufrufen mit demselben Pfad nicht).
  const result = await createNote(app, { ...readingNote(input, settings), caller: "yijing-oracle" });
  if (!result.ok) throw new Error(`createNote ${result.code}: ${result.path}: ${result.message}`);
  return result.file;
}

/** Beide Modi legen eine Note an. "cursor" fügt zusätzlich einen Link darauf an der
 *  Cursor-Position der aktiven Note ein (nicht-destruktiv — ersetzt keine Selektion,
 *  überschreibt nie die Notiz). Ohne aktive Note bleibt es bei der reinen Note. */
export async function writeReading(
  app: App,
  input: WriteInput,
  mode: OutputMode,
  settings: PluginSettings,
): Promise<WriteResult> {
  // Existiert die Note zu diesem Wurf schon (z.B. „Deutung nachtragen"), idempotent
  // am Marker aktualisieren statt zu duplizieren.
  if (input.existingFile) {
    const block = interpretationBlock(input);
    if (block) {
      try {
        await editReading(app, input.existingFile, (cur) => insertInterpretation(cur, block));
      } catch (e) {
        if (!(e instanceof BrokenZoneError)) throw e;
        new Notice(t("notice.zoneBroken", t("zone.deutung")));
      }
    }
    if (input.artwork) await attachArtwork(app, input.existingFile, input.artwork, input.lang, settings);
    return { file: input.existingFile, mode: "note" };
  }

  const file = await createReadingNote(app, input, settings);
  if (input.artwork) await attachArtwork(app, file, input.artwork, input.lang, settings);

  if (mode === "cursor" && insertReadingLink(app, file)) return { file, mode: "cursor" };

  return { file, mode: "note" };
}
