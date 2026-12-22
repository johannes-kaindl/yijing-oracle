// vendored from obsidian-kit@0.161.0, src/apps/yijing-oracle/core/artwork.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Bildmeditations-Block für die Reading-Note: Attachment-Embed + Szenen-Zeile,
// idempotent zwischen eigenen Markern eingesetzt (Muster von llm/insert.ts).
// Pure — die Attachment-I/O macht reading-writer.ts.
import { type Lang } from "./data";
import { type CalloutOption } from "./note-callouts";
import { wrapCallout } from "../../../kit/callout";
import { upsertZone, type ZoneMarkers } from "../../../kit/marker-zone";
import { BrokenZoneError, MARKER_END as DEUTUNG_END } from "./llm-insert";

export const ARTWORK_MARKER_START = "<!-- yijing:bild:start -->";
export const ARTWORK_MARKER_END = "<!-- yijing:bild:end -->";
const ARTWORK_MARKERS: ZoneMarkers = { begin: ARTWORK_MARKER_START, end: ARTWORK_MARKER_END };

// Label hängt an der READING-Sprache (wie die Sektions-Labels in render.ts).
const ARTWORK_LABELS: Record<Lang, string> = { de: "Bildmeditation", en: "Meditation Image" };

export interface ArtworkBlockInput {
  /** Fertiger Embed-Link, z.B. "![[reading.png]]". */
  embed: string;
  /** Szenen-Satz als Bildunterschrift. */
  scene: string;
  lang: Lang;
  callout: CalloutOption;
}

export function renderArtworkBlock(i: ArtworkBlockInput): string {
  const label = ARTWORK_LABELS[i.lang];
  const body = `${i.embed}\n\n*${i.scene}*`;
  // Ausgeklappt ("+"), aber einklappbar — das Bild soll beim Öffnen der Note sichtbar sein.
  return i.callout.enabled ? wrapCallout(label, body, i.callout.type, true) : `### ${label}\n\n${body}`;
}

/** Setzt/ersetzt den Bild-Block (Kit `upsertZone`): vorhandenen Block ersetzen, sonst hinter den Deutungs-End-Marker (Bild unter der Deutung), sonst vor die
 *  erste "## "-Überschrift, sonst ans Ende. Wirft `BrokenZoneError`, wenn nicht geschrieben werden darf. Pure. */
export function insertArtwork(body: string, block: string): string {
  const result = upsertZone(body, ARTWORK_MARKERS, block, { anchor: [{ after: DEUTUNG_END }, { beforeLine: "## " }] });
  if (!result.ok) throw new BrokenZoneError("bild", result.reason);
  return result.body;
}
