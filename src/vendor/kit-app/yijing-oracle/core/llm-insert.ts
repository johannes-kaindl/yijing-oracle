// vendored from obsidian-kit@0.169.0, src/apps/yijing-oracle/core/llm-insert.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { upsertZone, type ZoneMarkers, type ZoneUpsert } from "../../../kit/marker-zone";

/** Gemeinsamer Anfang beider Marker; `renderInterpretationBlock` entschärft ihn im Modelltext. */
export const MARKER_START_PREFIX = "<!-- yijing:";
export const MARKER_START = "<!-- yijing:deutung:start -->";
export const MARKER_END = "<!-- yijing:deutung:end -->";
export const DEUTUNG_MARKERS: ZoneMarkers = { begin: MARKER_START, end: MARKER_END };

type ZoneRefusal = Extract<ZoneUpsert, { ok: false }>["reason"];

/** Die Marker der Note sind nicht eindeutig (Start ohne Ende, zweiter Start, zweiter Block): die Note wird nicht beschrieben (sonst würde beim nächsten Mal Text des Nutzers überschrieben). */
export class BrokenZoneError extends Error {
  constructor(readonly zone: "deutung" | "bild", readonly reason: ZoneRefusal) {
    super(`zone not written: ${reason} (${zone})`);
    this.name = "BrokenZoneError";
  }

  /** Sprachschlüssel der Meldung an den Nutzer; `{0}` ist der Name des Blocks. */
  get noticeKey(): "notice.zoneBroken" | "notice.zoneAmbiguous" {
    return this.reason === "begin-without-end" ? "notice.zoneBroken" : "notice.zoneAmbiguous";
  }
}

/** Setzt/ersetzt den Deutungs-Block zwischen den Markern (Kit `upsertZone`): vorhandenen Block ersetzen, sonst vor die erste "## "-Überschrift, sonst ans Ende.
 *  Das Zeilenende der Note (CRLF) bleibt. Wirft `BrokenZoneError`, wenn nicht geschrieben werden darf. Pure. */
export function insertInterpretation(body: string, block: string): string {
  const result = upsertZone(body, DEUTUNG_MARKERS, block, { anchor: { beforeLine: "## " } });
  if (!result.ok) throw new BrokenZoneError("deutung", result.reason);
  return result.body;
}
