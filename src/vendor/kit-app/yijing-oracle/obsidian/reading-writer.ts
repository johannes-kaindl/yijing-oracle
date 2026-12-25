// vendored from obsidian-kit@0.171.0, src/apps/yijing-oracle/obsidian/reading-writer.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Schreibt ein gerendertes Reading in den Vault — als neue Note ODER an den Cursor der
// aktiven Note. Einzige Stelle mit Datei-I/O; render.ts bleibt rein.
import { type App, type MarkdownView, Notice, type TFile } from "obsidian";
import { type RenderedReading } from "../core/render";
import { buildFilename } from "../core/filename";
import { type Lang } from "../core/data";
import { renderInterpretationBlock, type InterpretationData, type ThinkingInNote } from "../core/interpretation";
import { BrokenZoneError, insertInterpretation } from "../core/llm-insert";
import { insertArtwork, renderArtworkBlock } from "../core/artwork";
import { t } from "../../../kit/i18n";
import { errorMessage } from "../../../kit/error-message";
import { mainMarkdownView } from "../../../kit-obsidian/main-markdown-view";
import { noteSettled } from "../../../kit-obsidian/note-settled";
import { createNote, previewNotePath, type PreviewNotePathResult } from "../../../kit-obsidian/create-note";
import { obsidianWritePorts } from "../../../kit-obsidian/write-ports";
import { KEEP_LISTS } from "../../../kit/editor-write";
import { editAtomic } from "../../../kit/note-edit";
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
    new Notice(e instanceof BrokenZoneError ? t(e.noticeKey, t("zone.bild")) : t("notice.imageSaveError"));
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

/** Wohin `writeReading` eine neue Note legen würde — liest nur: kein Ordner, keine Datei, kein Protokoll (Kit `previewNotePath`, dieselben Regeln wie `createNote`). */
export function peekReadingPath(app: App, input: WriteInput, settings: PluginSettings): Promise<PreviewNotePathResult> {
  return previewNotePath(app, { folder: settings.readingsFolder, name: readingNoteName(input, settings) });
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

/** Die Notiz, in die der Link gehört, und die Ansicht, in der sie beim Klick steht. */
export interface LinkPlace { view: MarkdownView; note: TFile }

/** Wohin der Link kommt, gefragt beim Klick und VOR dem ersten `await`: Bis die Befragung angelegt ist, kann im selben Tab eine andere Notiz stehen. `null`: Keine Notiz ist zum Bearbeiten offen. */
export function linkPlace(app: App): LinkPlace | null {
  // Beim Klick auf den Panel-Knopf ist das Sidebar-Panel die aktive Ansicht; das Kit nimmt dann die zuletzt benutzte Notiz.
  // `editor` ist im Lesemodus null (dort verpufft `replaceRange`).
  const main = mainMarkdownView(app);
  return main?.editor ? { view: main.view, note: main.file } : null;
}

/** Setzt einen Link auf `file` an die Cursor-Position in `place` (nicht-destruktiv). `false` (mit Meldung): Es gab keinen Editor, oder die Ansicht zeigt inzwischen etwas anderes. */
export async function insertReadingLink(app: App, file: TFile, place: LinkPlace | null): Promise<boolean> {
  if (place === null) {
    new Notice(t("notice.noEditor"));
    return false;
  }
  const { view, note } = place;
  const settled = await noteSettled(app, view, note);
  // Ab hier kein `await`: Prüfen und Schreiben sind ein Zug.
  if (!settled || view.file !== note || view.getMode() !== "source") {
    new Notice(t("notice.linkNotInserted", file.basename, note.basename));
    return false;
  }
  view.editor.replaceRange(app.fileManager.generateMarkdownLink(file, note.path), view.editor.getCursor("to"), undefined, KEEP_LISTS);
  return true;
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
 *  überschreibt nie die Notiz). Ohne aktive Note bleibt es bei der reinen Note, ebenso, wenn
 *  dort inzwischen eine andere steht. */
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
        new Notice(t(e.noticeKey, t("zone.deutung")));
      }
    }
    if (input.artwork) await attachArtwork(app, input.existingFile, input.artwork, input.lang, settings);
    return { file: input.existingFile, mode: "note" };
  }

  const place = mode === "cursor" ? linkPlace(app) : null;
  const file = await createReadingNote(app, input, settings);
  if (input.artwork) await attachArtwork(app, file, input.artwork, input.lang, settings);

  if (mode === "cursor" && (await insertReadingLink(app, file, place))) return { file, mode: "cursor" };

  return { file, mode: "note" };
}
