// vendored from obsidian-kit@0.171.0, src/apps/yijing-oracle/core/interpretation.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { wrapCallout } from "../../../kit/callout";
import { neutralizeModelMarkdown } from "../../../kit/safe-markdown";
import { type Lang } from "./data";
import { MARKER_START_PREFIX } from "./llm-insert";

export type ThinkingInNote = "closed-callout" | "open-callout" | "text" | "none";
export interface InterpretationData { answer: string; reasoning: string }

const LABELS: Record<Lang, { head: string; reasoning: string }> = {
  de: { head: "KI-Deutung", reasoning: "Denkprozess" },
  en: { head: "AI Interpretation", reasoning: "Reasoning" },
};

/** Entschärft Modelltext für die gespeicherte Notiz: Was von selbst lädt oder läuft, wird Text. Die Notiz öffnet Obsidian ohne unseren Wächter,
 *  deshalb der strenge Weg wie in der Ansicht. Der gezielte (`neutralizeRemoteResources`) behielte Code und lokale Einbettungen, ist aber
 *  nicht dicht (gemessen in Welle 50 mit Obsidians eigenem Leser). Überschriften, Listen, Tabellen und `[[Links]]` bleiben, wie sie sind.
 *  Die eigene Marker-Form `<!-- yijing:` kann den Block nicht vorzeitig beenden. Muss VOR `wrapCallout` laufen: danach schneidet das `> ` der
 *  Folgezeile ein mehrzeiliges Tag oder Bild ab. */
function neutralizeForNote(text: string): string {
  return neutralizeModelMarkdown(text).split(MARKER_START_PREFIX).join("&lt;" + MARKER_START_PREFIX.slice(1));
}

/** Rendert den Deutungs-Block (Heading + Antwort + optional Reasoning) OHNE Marker. Pure. */
export function renderInterpretationBlock(
  data: InterpretationData,
  opts: { lang: Lang; thinkingInNote: ThinkingInNote },
): string {
  const L = LABELS[opts.lang];
  // Reihenfolge: Überschrift → Reasoning (über der Deutung) → Antwort.
  const parts = [`## ${L.head}`];
  const reasoning = neutralizeForNote(data.reasoning.trim());
  if (reasoning && opts.thinkingInNote !== "none") {
    if (opts.thinkingInNote === "text") {
      parts.push(`### ${L.reasoning}`, reasoning);
    } else {
      parts.push(wrapCallout(L.reasoning, reasoning, "note", opts.thinkingInNote === "open-callout"));
    }
  }
  parts.push(neutralizeForNote(data.answer.trim()));
  return parts.join("\n\n");
}
