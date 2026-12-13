// vendored from obsidian-kit@0.152.0, src/apps/yijing-oracle/obsidian/cli.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Die Befehle des Plugins am Obsidian-CLI (Vertrag: code-kit `cli-contract`, Anmeldung: obsidian-kit `cli-actions`). Jede Aktion übersetzt nur: Wurf (`drawReading`), Anlegen der Note
 *  (`writeReading`) und die Auswahl der gespeicherten Befragungen (`readingFiles`) sind dieselben Funktionen wie am Panel und an der Befehlspalette. Die Texte sind Englisch und laufen nicht
 *  über die Sprachtexte des Plugins. KI-Deutung und Meditationsbild sind nicht angebunden. */
import type { Plugin } from "obsidian";
import { cliStateText, cliNumberParam, CliActionError, type CliOutcome, type CliParamSpec } from "../../../kit/cli-contract";
import { registerCliActions, type CliAction, type CliCall, type CliRegistration } from "../../../kit-obsidian/cli-actions";
import { readImageGenApi } from "../../../kit-obsidian/capability-apis";
import { localIso } from "../../../kit/local-stamp";
import { getHexagram, type Lang } from "../core/data";
import { drawReading, type Draw } from "../core/draw";
import { rulingSentence } from "../core/ruling";
import { type PluginSettings } from "../core/settings";
import { noteInput, peekReadingPath, writeReading } from "./reading-writer";
import { HISTORY_LIMIT, readingFiles, readingHexagram } from "./readings";

/** Der Lese-Ordner der Einstellungen; leer heißt Vault-Wurzel. */
const folderSetting = (s: PluginSettings): string => s.readingsFolder.trim() || "/";

/** Was die Aktionen vom Ablauf brauchen. */
export interface YijingOracleCliHost {
  readonly settings: PluginSettings;
  resolveReadingLang(): Lang;
}

const QUESTION: CliParamSpec = { name: "question", value: "<text>", description: "The question the reading is cast for. Without it the reading carries none." };
const LANG: CliParamSpec = { name: "lang", value: "<de|en>", description: "Language of the reading texts (default: the reading language of the settings)." };
const LIMIT: CliParamSpec = { name: "limit", value: "<n>", description: `At most this many readings, newest first (default ${HISTORY_LIMIT}, as in the panel).` };

function questionOf(values: Readonly<Record<string, string>>): string {
  const raw = values.question;
  if (raw === undefined) return "";
  const question = raw.trim();
  if (question === "") throw new CliActionError("usage", "parameter \"question\" is empty", "Leave it out for a reading without a question.");
  return question;
}

function langOf(host: YijingOracleCliHost, values: Readonly<Record<string, string>>): Lang {
  const raw = values.lang;
  if (raw === undefined) return host.resolveReadingLang();
  if (raw === "de" || raw === "en") return raw;
  throw new CliActionError("usage", `parameter "lang" has to be de or en, got "${cliStateText(raw).slice(0, 40)}"`);
}

/** Beide Wurf-Aktionen: Parameter prüfen, dann werfen. */
function drawFor(host: YijingOracleCliHost, call: CliCall): Draw {
  const question = questionOf(call.values);
  const lang = langOf(host, call.values);
  return drawReading(host.settings, { lang, question, date: localIso(new Date(), { seconds: false }) });
}

const hexagramData = (n: number, d: Draw, host: YijingOracleCliHost): { number: number; symbol: string; name: string; pinyin: string } => {
  const h = getHexagram(n, d.lang, host.settings.register);
  return { number: h.number, symbol: h.unicode, name: h.nameLocal, pinyin: h.pinyin };
};

/** Was Wurf und Note über das Reading berichten. */
function facts(host: YijingOracleCliHost, d: Draw): { phrase: string; data: Record<string, unknown> } {
  const { reading } = d;
  const primary = hexagramData(reading.primaryNumber, d, host);
  const resulting = reading.resultingNumber === null ? null : hexagramData(reading.resultingNumber, d, host);
  const changing = reading.changingPositions;
  const phrase = resulting === null
    ? `hexagram ${primary.number} (${primary.name}), no changing lines`
    : `hexagram ${primary.number} (${primary.name}), changing ${changing.length === 1 ? "line" : "lines"} ${changing.join(", ")}, becoming hexagram ${resulting.number} (${resulting.name})`;
  return {
    phrase,
    data: {
      language: d.lang, register: host.settings.register, date: d.date, question: d.question,
      hexagram: primary, changing_lines: changing, resulting,
    },
  };
}

function castOnly(host: YijingOracleCliHost, call: CliCall): CliOutcome {
  const d = drawFor(host, call);
  const f = facts(host, d);
  const ruling = rulingSentence(d.reading, d.lang);
  const markdown = d.rendered.previewBody;
  return {
    summary: `Cast ${f.phrase}. Nothing was written.`,
    effect: "none",
    details: markdown.trimEnd().split("\n"),
    data: { ...f.data, line_values: d.reading.lines.map((l) => l.value), ruling: { label: ruling.label, text: ruling.text }, markdown },
  };
}

const NAME_MAY_DIFFER = "The Filename Sanitizer plugin would change this name; the real note follows its rules.";

async function planNote(host: YijingOracleCliHost, call: CliCall): Promise<{ draw: Draw; path: string; nameMayDiffer: boolean }> {
  const draw = drawFor(host, call);
  const peek = await peekReadingPath(call.app, noteInput(draw, host.settings), host.settings);
  if (!peek.ok) {
    throw new CliActionError("refused", `the readings folder of the settings cannot take a note: ${peek.message}`, "Change the readings folder in the settings of the plugin.");
  }
  return { draw, path: peek.path, nameMayDiffer: peek.nameMayDiffer };
}

async function previewNote(host: YijingOracleCliHost, call: CliCall): Promise<CliOutcome> {
  const { draw, path, nameMayDiffer } = await planNote(host, call);
  const f = facts(host, draw);
  return {
    summary: `Would create a reading note: ${path} (this preview cast ${f.phrase}).`,
    effect: "created",
    paths: [path],
    details: ["A real run casts again: hexagram, name and content will differ from this preview.", ...(nameMayDiffer ? [NAME_MAY_DIFFER] : [])],
    data: { ...f.data, folder: folderSetting(host.settings), random: true },
  };
}

async function createNoteNow(host: YijingOracleCliHost, call: CliCall): Promise<CliOutcome> {
  const { draw } = await planNote(host, call);
  const result = await writeReading(call.app, noteInput(draw, host.settings), "note", host.settings);
  if (!result.file) throw new CliActionError("failed", "no reading note was created");
  const f = facts(host, draw);
  return {
    summary: `Created a reading note: ${result.file.path} (${f.phrase}).`,
    effect: "created",
    paths: [result.file.path],
    data: { ...f.data, folder: folderSetting(host.settings) },
  };
}

function listReadings(host: YijingOracleCliHost, call: CliCall): CliOutcome {
  const limit = cliNumberParam(call.values, "limit", { fallback: HISTORY_LIMIT, min: 1, whole: true });
  const named = call.target?.kind === "folder" ? call.target.folder.path : null;
  const folder = named ?? folderSetting(host.settings);
  const where = named === null ? `${folder} (the readings folder of the settings)` : folder;
  const files = readingFiles(call.app, folder);
  const items = files.slice(0, limit).map((f) => ({ path: f.path, hexagram: readingHexagram(call.app, f, host.settings.frontmatterFields), created: new Date(f.stat.ctime).toISOString() }));
  const total = files.length;
  return {
    summary: total === 0
      ? `No reading note in folder ${where}.`
      : `Showing ${items.length} of ${total} reading ${total === 1 ? "note" : "notes"} in folder ${where}, newest first.`,
    effect: "none",
    details: [
      ...items.map((i) => `${i.path}${i.hexagram === null ? "" : ` (hexagram ${i.hexagram})`}`),
      ...(total > items.length ? [`${total - items.length} more not shown (limit=${limit})`] : []),
    ],
    data: { folder, total, truncated: total > items.length, items },
  };
}

export function yijingOracleCliActions(host: YijingOracleCliHost): CliAction[] {
  return [
    {
      name: "cast",
      description: "Throw the three coins for six lines and answer with the reading (hexagram, changing lines, resulting hexagram and the texts). Random on every call. Writes nothing and does not touch the panel.",
      writes: false,
      params: [QUESTION, LANG],
      run: (call) => castOnly(host, call),
    },
    {
      name: "cast-note",
      description: "Cast a reading and save it as a new note in the readings folder of the settings (created if missing); a taken name gets a number, no file is overwritten, the note is not opened. Random: a dry run casts too, the real run casts again. If the Filename Sanitizer plugin changes the name, it adds a line to its own log.",
      writes: true,
      dryRun: true,
      writesTo: { description: "a new note in the readings folder of the settings", state: "readings_folder" },
      params: [QUESTION, LANG],
      preview: (call) => previewNote(host, call),
      run: (call) => createNoteNow(host, call),
    },
    {
      name: "readings",
      description: "List the saved reading notes (frontmatter marker yijing_reading) below the readings folder of the settings, or below folder=, newest first. Writes nothing.",
      writes: false,
      scope: ["folder"],
      params: [LIMIT],
      run: (call) => listReadings(host, call),
    },
  ];
}

/** Was der Statusbefehl zeigt: ausgewählte Einstellungen und Zähler, nichts über Endpunkte, Schlüssel oder Prompts. */
export function yijingOracleCliState(plugin: Plugin, host: YijingOracleCliHost): Record<string, unknown> {
  const s = host.settings;
  return {
    readings_folder: cliStateText(folderSetting(s)),
    readings: readingFiles(plugin.app, s.readingsFolder).length,
    reading_language: host.resolveReadingLang(),
    register: s.register,
    include_frontmatter: s.includeFrontmatter,
    include_notes: s.showNotes,
    image_generator_ready: readImageGenApi(plugin.app) !== null,
  };
}

export function registerYijingOracleCli(plugin: Plugin, host: YijingOracleCliHost): CliRegistration {
  return registerCliActions(plugin, yijingOracleCliActions(host), { state: () => yijingOracleCliState(plugin, host) });
}
