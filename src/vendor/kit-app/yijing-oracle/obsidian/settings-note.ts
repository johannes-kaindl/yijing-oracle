// vendored from obsidian-kit@0.164.4, src/apps/yijing-oracle/obsidian/settings-note.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Sektionen rund um Orakel-Grundlagen, Ablage und Notiz-Inhalt. Dünn: nur Definitionen,
// keine Entscheidungslogik (UI-STANDARD §6) — Werte laufen über core/settings/controls.ts.
import { type Setting } from "obsidian";
import { getLang, t } from "../../../kit/i18n";
import { fieldMappingSettingDefinitions } from "../../../kit-obsidian/field-mapping-settings";
import { filenameTemplateSettingDefinition } from "../../../kit-obsidian/filename-template-setting";
import { MARKER_KEY } from "../core/frontmatter";
import { DEFAULT_FILENAME_TEMPLATE, FILENAME_OPTIONS, sampleFilenameSubs } from "../core/filename";
import { CALLOUT_SECTIONS } from "../core/note-callouts";
import { writeControl } from "../core/settings-controls";
import { type SectionCtx, type SettingRow } from "./settings-ctx";

/** Allgemein: was geworfen und in welcher Sprache/Register gedeutet wird. */
export function generalRows(): SettingRow[] {
  return [
    {
      name: t("set.readingLang"),
      desc: t("set.readingLangDesc"),
      control: {
        type: "dropdown",
        key: "readingLang",
        options: { auto: t("set.langAuto"), de: "Deutsch", en: "English" },
      },
    },
    {
      name: t("set.register"),
      desc: t("set.registerDesc"),
      control: {
        type: "dropdown",
        key: "register",
        options: { classic: t("set.regClassic"), neutral: t("set.regNeutral") },
      },
    },
    {
      name: t("set.output"),
      desc: t("set.outputDesc"),
      control: {
        type: "dropdown",
        key: "defaultOutput",
        options: { note: t("set.outNote"), cursor: t("set.outCursor") },
      },
    },
  ];
}

/** Ablage: wohin die Reading-Note geschrieben wird und wie sie heißt. */
export function storageRows(ctx: SectionCtx): SettingRow[] {
  return [
    {
      name: t("set.folder"),
      desc: t("set.folderDesc"),
      // "folder" statt "text": ab 1.13 rendert Obsidian dafür ein Ordner-Control, im
      // Fallback hängt der Walker ein Ordner-Autocomplete ans Textfeld.
      control: { type: "folder", key: "readingsFolder", placeholder: "Yijing/Readings" },
    },
    // Kit-Zeile „Dateinamen-Schema“ (D5) mit Vorschau; Optionen und Platzhalter wie beim Export (`buildFilename`). Name und Wortlaut des Kits, die Beschreibung bleibt die eigene
    // (sie erklärt `{hexpair}`, Fachwissen, das der Kit-Text nicht kennt). Gespeichert wird je Tastendruck über die Registry (leer fällt auf das Standard-Schema zurück).
    filenameTemplateSettingDefinition({
      value: () => ctx.host.settings.filenameTemplate,
      onChange: async (template) => {
        writeControl(ctx.host.settings, "filenameTemplate", template);
        await ctx.host.saveSettings();
      },
      sample: sampleFilenameSubs,
      // Vorschau wie gespeichert: ein leeres Feld fällt auf das Standard-Schema zurück (`writeControl`).
      normalize: (typed) => typed.trim() || DEFAULT_FILENAME_TEMPLATE,
      filename: FILENAME_OPTIONS,
      placeholder: DEFAULT_FILENAME_TEMPLATE,
      desc: t("set.filenameDesc"),
      lang: getLang() === "de" ? "de" : "en",
    }),
  ];
}

/** Notiz: öffnen nach dem Speichern und Wilhelms Fußnoten. */
export function noteRows(): SettingRow[] {
  return [
    {
      name: t("set.openAfter"),
      desc: t("set.openAfterDesc"),
      control: { type: "toggle", key: "openAfterCreate" },
    },
    {
      name: t("set.showNotes"),
      desc: t("set.showNotesDesc"),
      control: { type: "toggle", key: "showNotes" },
    },
  ];
}

/** Frontmatter: Master-Schalter und eine Zeile je Feld (Kit-Zeile „Feld-Zuordnung“, K7): Schalter und Schlüssel in derselben Zeile, leer heißt Standard. Die Feld-Zeilen sind nur bei eingeschaltetem
 *  Master sichtbar (`visible`, ausgewertet bei jedem Zeichnen; der Schalter ruft danach `update()`). Gespeichert wird beim Verlassen des Felds. */
export function frontmatterRows(ctx: SectionCtx): SettingRow[] {
  const s = ctx.host.settings;
  const field = (id: string) => s.frontmatterFields.find((f) => f.id === id);
  return [
    {
      name: t("set.fmInclude"),
      desc: t("set.fmIncludeDesc", MARKER_KEY),
      control: { type: "toggle", key: "includeFrontmatter" },
    },
    ...fieldMappingSettingDefinitions({
      fields: s.frontmatterFields.map((f) => ({ id: f.id, label: t(`fm.${f.id}`), defaultKey: f.id, key: () => f.key, enabled: () => f.enabled })),
      onKeyChange: (id, key) => { const f = field(id); if (f) { f.key = key; ctx.save(); } },
      onToggle: (id, on) => { const f = field(id); if (f) { f.enabled = on; ctx.save(); } },
      visible: () => s.includeFrontmatter,
      lang: getLang() === "de" ? "de" : "en",
    }),
  ];
}

/** Callouts: eine Zeile je Wilhelm-Abschnitt (Kit-Zeile „Feld-Zuordnung“, K7): Schalter und Callout-Typ; ein Typ darf sich wiederholen (`checkDuplicates: false`), leer heißt `quote`. */
export function calloutRows(ctx: SectionCtx): SettingRow[] {
  const s = ctx.host.settings;
  return [
    // Erklaerzeile ohne eigenen Regler. Als Hatch, NICHT als Definition mit blossem `desc`:
    // der native 1.13-Renderer ueberspringt eine Definition ohne Namen und ohne Control
    // stillschweigend (gemessen 2026-08-16 gegen 1.13.7 — im Fallback stand die Zeile, im
    // nativen Pfad fehlte sie). Eine `render`-Hatch zeichnen beide Pfade.
    {
      name: "",
      searchable: false,
      render: (setting: Setting) => {
        setting.setDesc(t("set.calloutDesc"));
      },
    },
    ...fieldMappingSettingDefinitions({
      fields: CALLOUT_SECTIONS.map((key) => ({ id: key, label: t(`set.callout.${key}`), defaultKey: "quote", key: () => s.callouts[key].type, enabled: () => s.callouts[key].enabled })),
      onKeyChange: (id, type) => { const opt = s.callouts[id as keyof typeof s.callouts]; if (opt) { opt.type = type; ctx.save(); } },
      onToggle: (id, on) => { const opt = s.callouts[id as keyof typeof s.callouts]; if (opt) { opt.enabled = on; ctx.save(); } },
      checkDuplicates: false,
      lang: getLang() === "de" ? "de" : "en",
    }),
  ];
}
