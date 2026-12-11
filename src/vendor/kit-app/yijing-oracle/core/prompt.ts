// vendored from obsidian-kit@0.149.0, src/apps/yijing-oracle/core/prompt.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import type { RenderedReading } from "./render";
import { type Lang } from "./data";

export interface ChatMessage { role: "system" | "user" | "assistant"; content: string; reasoning?: string }

const USER_LABEL: Record<Lang, { intro: string; question: string; ask: string; hint: string; again: string }> = {
  de: { intro: "Hier ist der Wurf:", question: "Frage:", ask: "Bitte deute diesen Wurf.", hint: "Zusätzlicher Hinweis:", again: "Bitte deute diesen Wurf noch einmal, neu." },
  en: { intro: "Here is the casting:", question: "Question:", ask: "Please interpret this casting.", hint: "Additional hint:", again: "Please interpret this casting once more, afresh." },
};

/** Baut die Chat-Messages für die Deutung: System-Prompt + User-Message mit dem gerenderten
 *  Reading-Body (Wilhelm-Texte) und optional der Frage. Pure. */
export function buildInterpretationMessages(input: {
  rendered: RenderedReading;
  question: string;
  lang: Lang;
  systemPrompt: string;
  /** Freiwilliger Hinweis aus dem Auftragsfeld des Fensters. */
  hint?: string;
  /** Die Deutung, auf der nachgeschärft wird (gewählte Runde oder die gespeicherte). */
  previous?: string;
}): ChatMessage[] {
  const L = USER_LABEL[input.lang];
  const q = input.question.trim();
  const parts = [L.intro, "", input.rendered.body.trim()];
  if (q) parts.push("", `${L.question} ${q}`);
  parts.push("", L.ask);
  const hint = input.hint?.trim() ?? "";
  const previous = input.previous?.trim() ?? "";
  if (hint && !previous) parts.push("", `${L.hint} ${hint}`);
  const messages: ChatMessage[] = [
    { role: "system", content: input.systemPrompt },
    { role: "user", content: parts.join("\n") },
  ];
  if (previous) messages.push({ role: "assistant", content: previous }, { role: "user", content: hint || L.again });
  return messages;
}
