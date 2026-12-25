// vendored from obsidian-kit@0.169.0, src/apps/yijing-oracle/core/draw.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Ein Wurf samt gerendertem Reading — der eine Weg für den Panel-Knopf, die Paletten-Befehle und die CLI-Aktionen. Rein (kein Obsidian, keine Uhr: die Zeitmarke kommt vom Aufrufer).
import { cast, type CoinRng, type Line } from "./casting";
import { type Lang } from "./data";
import { buildReading, type Reading } from "./reading";
import { renderReading, type RenderedReading } from "./render";
import { type PluginSettings } from "./settings";

export interface Draw {
  reading: Reading;
  rendered: RenderedReading;
  /** Bereits getrimmt vom Aufrufer; "" = ohne Frage. */
  question: string;
  /** ISO-nahe Zeitmarke ohne Sekunden. */
  date: string;
  lang: Lang;
}

export interface DrawInput {
  lang: Lang;
  question: string;
  date: string;
  /** Münze (nur Tests); sonst die Standardmünze aus `casting`. */
  coin?: CoinRng;
  /** Von Hand geworfen: sechs Linien, die erste die unterste; dann wirft niemand. */
  lines?: Line[];
}

/** Wirft die Münzen und rendert das Reading nach den Einstellungen (Register, Frontmatter, Callouts, Anmerkungen). Schreibt nichts. */
export function drawReading(settings: PluginSettings, input: DrawInput): Draw {
  const { lang, question, date } = input;
  const reading = buildReading(input.lines ?? cast(input.coin));
  const rendered = renderReading(reading, {
    lang,
    register: settings.register,
    date,
    question,
    includeFrontmatter: settings.includeFrontmatter,
    frontmatterFields: settings.frontmatterFields,
    callouts: settings.callouts,
    includeNotes: settings.showNotes,
  });
  return { reading, rendered, question, date, lang };
}
