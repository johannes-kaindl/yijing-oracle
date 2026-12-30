// vendored from obsidian-kit@0.172.0, src/obsidian/attachment-path.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** attachment-path — the path Obsidian would give a new attachment, asked without the side effect of asking Obsidian.
 *
 *  `fileManager.getAvailablePathForAttachment(name, sourcePath)` is the one honest source for that path, but it CREATES the attachment
 *  folder when it is missing (read from the app bundle of Obsidian 1.16.0: `vault.getAvailablePathForAttachments` calls `createFolder`
 *  before it looks for a free name). A dry run, a preview or a confirmation dialog that only wants to say where a file would land must not
 *  do that. `peekAttachmentPath` resolves the folder the way the app does, and
 *  - when something is at that place already, asks the app (which then creates nothing and picks the free name itself),
 *  - when nothing is there, answers `<folder>/<name>` itself: in a folder that does not exist yet every name is free.
 *
 *  `null` means "cannot be said without the app doing it": the setting cannot be read (`vault.getConfig` is not public API), the app has no
 *  `getAvailablePathForAttachment`, or the folder is missing and the name is one Obsidian would rewrite (it replaces `: # | ^ \`, line
 *  breaks, `%%`, `[[` and `]]`, collapses whitespace and cuts the name at 250 characters). The caller says so instead of guessing.
 *
 *  The source is read like the app reads it: `sourcePath` counts only if a file is there (a folder path resolves from the vault root); an
 *  empty `sourcePath` means the active file. The setting: `/` is the vault root, `.` and `./` the folder of the note, `./x` a subfolder
 *  below it, anything else a fixed folder; the folder is found regardless of case.
 *
 *  Named limits: the answer is as old as the call (a second writer can take the name before the real run); and the resolution mirrors
 *  Obsidian 1.16.0, a later version that resolves the folder differently makes the two disagree until this module follows. A consumer's
 *  test compares the preview with what the real run wrote.
 *
 *  New in 0.119.0 (line cli-vertrag, found at epub-exporter: its dry run created the attachment folder). */

import { TFile, normalizePath, type App } from "obsidian";

interface VaultInternals {
  getConfig?: (key: string) => unknown;
  getAbstractFileByPathInsensitive?: (path: string) => unknown;
  getAllLoadedFiles?: () => { path: string }[];
}
interface FileManagerInternals { getAvailablePathForAttachment?: (fileName: string, sourcePath?: string) => Promise<string> }

/** What Obsidian replaces in an attachment's name, plus the slash (a name is no path). */
const REWRITTEN = /[:#|^\\/\r\n]|%%|\[\[|\]\]/;
/** Whitespace Obsidian would collapse or trim: anything but single plain spaces inside the name. */
const LOOSE_SPACE = /\s{2,}|^\s|\s$|[^\S ]/;
const NAME_MAX = 250;

const isRoot = (folder: string): boolean => folder === "" || folder === "/";

/** The folder the setting names for this source, normalised; the vault root is `""` or `/`, whichever `normalizePath` gives. */
function attachmentFolderFor(app: App, setting: string, sourcePath: string, newNote = false): string {
  const source = sourcePath === "" ? app.workspace.getActiveFile() : app.vault.getAbstractFileByPath(sourcePath);
  // `newNote`: the note is not there yet, its folder is the one named in the path (the app itself would read a missing source as the vault root).
  const notePath = newNote && sourcePath !== "" ? sourcePath : source instanceof TFile ? source.path : "";
  const noteDir = notePath.includes("/") ? notePath.slice(0, notePath.lastIndexOf("/")) : "";
  if (setting === "." || setting === "./") return normalizePath(noteDir);
  if (setting.startsWith("./")) return normalizePath(`${noteDir === "" ? "" : `${noteDir}/`}${setting.slice(2)}`);
  return normalizePath(setting);
}

/** Whatever is at this path, regardless of case, like the app looks. */
function entryAt(app: App, path: string): unknown {
  const vault = app.vault as unknown as VaultInternals;
  if (typeof vault.getAbstractFileByPathInsensitive === "function") return vault.getAbstractFileByPathInsensitive(path) ?? null;
  const exact = app.vault.getAbstractFileByPath(path);
  if (exact !== null || typeof vault.getAllLoadedFiles !== "function") return exact;
  const lower = path.toLowerCase();
  return vault.getAllLoadedFiles().find((f) => f.path.toLowerCase() === lower) ?? null;
}

/** The name as Obsidian would write it into an empty folder (the extension in lower case), or `null` when it would rewrite the name. */
function plainAttachmentName(fileName: string): string | null {
  if (fileName === "" || REWRITTEN.test(fileName) || LOOSE_SPACE.test(fileName) || fileName !== fileName.normalize("NFC")) return null;
  const dot = fileName.lastIndexOf(".");
  if (dot <= 0 || dot === fileName.length - 1) return fileName.length > NAME_MAX ? null : fileName;
  const base = fileName.slice(0, dot);
  return base.length > NAME_MAX ? null : `${base}.${fileName.slice(dot + 1).toLowerCase()}`;
}

/** The name Obsidian writes for an attachment (read in the bundle of 1.16.2): what it does not allow becomes a space, runs of whitespace one space,
 *  the stem ends after 250 characters, the extension is in lower case. Not exported from the kit: `attachment-targets` names files of a note that is
 *  not there yet with it, where the app cannot be asked. */
export function attachmentNameAsWritten(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  const cut = dot <= 0 || dot === fileName.length - 1 ? fileName.length : dot;
  const stem = fileName.slice(0, cut).normalize("NFC").replace(new RegExp(REWRITTEN.source, "g"), " ").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
  return `${stem}${fileName.slice(cut).toLowerCase()}`;
}

/**
 * Obsidian's setting "default location for new attachments" (`attachmentFolderPath`) as stored: `/` the vault root, `./` the folder of the
 * note, `./x` a subfolder below it, anything else a fixed folder. `null`: it cannot be read (`vault.getConfig` is not public API, it throws
 * or answers no text). Never throws.
 */
export function readAttachmentFolderSetting(app: App): string | null {
  try {
    const vault = app.vault as unknown as VaultInternals;
    const setting = typeof vault.getConfig === "function" ? vault.getConfig("attachmentFolderPath") : undefined;
    return typeof setting === "string" ? setting : null;
  } catch {
    return null;
  }
}

/**
 * The vault path a new attachment named `fileName` (with its extension) would get for the note at `sourcePath`, without creating the
 * attachment folder. `null`: it cannot be said without the app creating it (see the module head). Rejects only if the app's own call does.
 */
export async function peekAttachmentPath(app: App, fileName: string, sourcePath: string): Promise<string | null> {
  const fileManager = app.fileManager as unknown as FileManagerInternals;
  const setting = readAttachmentFolderSetting(app);
  if (setting === null || typeof fileManager.getAvailablePathForAttachment !== "function") return null;
  const folder = attachmentFolderFor(app, setting, sourcePath);
  if (isRoot(folder) || entryAt(app, folder) !== null) return normalizePath(await fileManager.getAvailablePathForAttachment(fileName, sourcePath));
  const name = plainAttachmentName(fileName);
  return name === null ? null : `${folder}/${name}`;
}

/**
 * The attachment folder a note that is not there yet would get, if it were created at `notePath` (`<folder>/<name>.md`): the setting read like
 * `peekAttachmentPath` reads it, but the folder of the note is taken from the path, since the app reads a missing source as the vault root
 * (`./x` would land in `x` at the root, measured at yijing-oracle on 1.15.1, Welle 48). Creates nothing. `null`: the setting cannot be read.
 */
export function peekAttachmentFolderForNewNote(app: App, notePath: string): string | null {
  const setting = readAttachmentFolderSetting(app);
  if (setting === null) return null;
  const folder = attachmentFolderFor(app, setting, notePath, true);
  return isRoot(folder) ? "" : folder;
}
