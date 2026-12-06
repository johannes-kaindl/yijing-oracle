// vendored from obsidian-kit@0.136.0, src/apps/yijing-oracle/obsidian/settings-llm.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// KI-Deutung: Verbindung (Quelle, Endpunkte mit Modell je Zeile, Anfrage), Prompts, Thinking.
import { type Setting, getLanguage } from "obsidian";
import { getLang, pickLang, t } from "../../../kit/i18n";
import { settingBodyHost } from "../../../kit-obsidian/settings_walker";
import { systemPromptSettingDefinition } from "../../../kit-obsidian/system-prompt-setting";
import { PROMPT_PRESETS } from "../core/prompt-presets";
import { DEFAULT_SYSTEM_PROMPT } from "../core/llm-defaults";
import { type LlmSettings } from "../core/llm-settings";
import { type SectionCtx, type SettingRow } from "./settings-ctx";

/** Verbindung: Quelle, Endpunkte mit Modell je Zeile und Anfrage (Kit `llm-connection`) in einer Zeile; sie steht im festen Bereich „Verbindung“. */
export function llmConnectionRow(ctx: SectionCtx): SettingRow {
  return {
    name: t("set.llmEndpoints"),
    desc: t("set.llmEndpointsDesc"),
    // Ein maskiertes Feld (API-Schlüssel je Endpunkt) ist schwerer wiederzufinden als ein
    // beschriftetes: der Wert ist unlesbar, es bleibt die Beschriftung — und die hängt an der
    // UI-Sprache. Diese Begriffe sind bewusst NICHT übersetzt: sie sind in beiden Sprachen die,
    // unter denen gesucht wird. Dazu die Begriffe des Abschnitts „Anfrage“ (er gehört zur Verbindung).
    aliases: ["api key", "api-key", "apikey", "token", "bearer", "schluessel", "schlüssel", "temperature", "thinking", "sampling"],
    // Die Verbindung zeichnet Quelle (Manager oder lokal), Endpunkt-Liste und den Abschnitt
    // „Anfrage“ in einem Zug. Sie leert ihren Container beim Neuzeichnen — deshalb ein eigener
    // Host (die Zeile selbst, zum Block-Container gemacht), nie der Tab.
    render: (setting: Setting) => {
      ctx.llm.renderSettings(settingBodyHost(setting), { lang: getLang() });
    },
  };
}

/** KI-Deutung: die Prompt-Vorlage, die zwei Systemprompts und wohin das Denken der Antwort in der Notiz kommt. */
export function llmRows(ctx: SectionCtx): SettingRow[] {
  const llm: LlmSettings = ctx.host.settings.llm;
  const uiLang = pickLang(getLanguage());

  return [
    {
      name: t("set.llmPreset"),
      desc: t("set.llmPresetDesc"),
      // Kein Settings-Wert, sondern eine Aktion: das Dropdown füllt beide Prompt-Felder und
      // steht danach wieder auf "wählen". Deshalb Hatch statt Control.
      render: (setting: Setting) => {
        setting.addDropdown((d) => {
          d.addOption("", t("set.llmPresetChoose"));
          for (const p of PROMPT_PRESETS) d.addOption(p.id, p.label[uiLang]);
          d.setValue("");
          d.onChange((id) => {
            const preset = PROMPT_PRESETS.find((p) => p.id === id);
            if (!preset) return;
            llm.systemPromptDe = preset.body.de;
            llm.systemPromptEn = preset.body.en;
            ctx.save();
            ctx.rerender();
          });
        });
      },
    },
    promptRow(ctx, t("set.llmSysDe"), "llm.systemPromptDe", () => llm.systemPromptDe, DEFAULT_SYSTEM_PROMPT.de),
    promptRow(ctx, t("set.llmSysEn"), "llm.systemPromptEn", () => llm.systemPromptEn, DEFAULT_SYSTEM_PROMPT.en),
    {
      name: t("set.llmThinkNote"),
      desc: t("set.llmThinkNoteDesc"),
      control: {
        type: "dropdown",
        key: "llm.thinkingInNote",
        options: {
          "closed-callout": t("set.thinkClosed"),
          "open-callout": t("set.thinkOpen"),
          text: t("set.thinkText"),
          none: t("set.thinkNone"),
        },
      },
    },
  ];
}

/** System-Prompt DE/EN: Kit-Zeile (ausgelieferter Text als Platzhalter, leer heißt ausgeliefert, Zurücksetzen kopiert eigenen Text erst in die Zwischenablage). */
function promptRow(
  ctx: SectionCtx,
  name: string,
  key: "llm.systemPromptDe" | "llm.systemPromptEn",
  get: () => string,
  shipped: string,
): SettingRow {
  return systemPromptSettingDefinition({
    value: get(),
    shipped,
    onChange: (v) => {
      ctx.write(key, v);
    },
    rows: 4,
    strings: { lang: getLang() === "de" ? "de" : "en", name },
  });
}
