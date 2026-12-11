// vendored from obsidian-kit@0.149.0, src/obsidian/filename-template-setting.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// obsidian-kit/src/obsidian/filename-template-setting.ts
//
// Die Zeile „Dateinamen-Schema“ (Welle 42, Einstellungs-Angleichung D5): ein Textfeld mit einfachen Klammern und darunter die Vorschau des Ergebnisses. Ausgewertet von code-kit `pure/filename-template`.
//
// Vertrag:
// - Der gespeicherte Wert steht im Feld, wie er ist, und wird nie umgeschrieben; gespeichert wird bei jeder Eingabe, wie getippt.
// - **Alte Platzhalter** liest `filename` (`FilenameOptions`: `aliases` für alte Namen wie `{datum}`, `doubleBraces` für `{{note}}`, `onInvalid`). Der Träger übergibt **dieselben Optionen wie sein Export**,
//   sonst zeigt die Vorschau etwas anderes, als entsteht.
// - Die Vorschau rechnet mit Beispielwerten des Trägers (schon gekappt, wie beim Export) und, wo der Träger beim Speichern umschreibt, mit `normalize`.
// Styles: `SETTING_STATUS_CSS` und `STATUS_INDICATOR_CSS`.
import type { Setting, SettingDefinitionRender } from "obsidian";
import { buildFilename, type FilenameOptions } from "../kit/filename-template";
import { fillText, kitTexts, settingStatusBlock } from "./setting-status";

export interface FilenameTemplateTexts {
  name: string;
  /** `{list}`: die Platzhalter. */
  desc: string;
  /** `{name}`: der entstehende Dateiname. */
  preview: string;
  previewEmpty: string;
}

export const FILENAME_TEMPLATE_TEXTS_EN: FilenameTemplateTexts = {
  name: "Filename template",
  desc: "Placeholders: {list}",
  preview: "Result: {name}",
  previewEmpty: "This template gives no name.",
};

export const FILENAME_TEMPLATE_TEXTS_DE: FilenameTemplateTexts = {
  name: "Dateinamen-Schema",
  desc: "Platzhalter: {list}",
  preview: "Ergebnis: {name}",
  previewEmpty: "Dieses Schema ergibt keinen Namen.",
};

/** Die Texte von `lang` (Vorgabe Englisch), die angegebenen Felder ersetzt. */
export function resolveFilenameTemplateTexts(override?: Partial<FilenameTemplateTexts> & { lang?: "en" | "de" }): FilenameTemplateTexts {
  return kitTexts({ en: FILENAME_TEMPLATE_TEXTS_EN, de: FILENAME_TEMPLATE_TEXTS_DE }, override);
}

export interface FilenameTemplateOptions {
  /** Das gespeicherte Schema, bei jedem Zeichnen frisch gelesen. */
  value: () => string;
  /** Das neue Schema, je Tastendruck. Der Aufrufer speichert und ruft hier kein `update()`: es baute das Feld neu und nähme ihm den Fokus. */
  onChange: (template: string) => void | Promise<void>;
  /** Beispielwerte; die Schlüssel sind die Platzhalter, die die Beschreibung nennt. */
  sample: () => Readonly<Record<string, string>>;
  /** Die Optionen des Exports (`aliases`, `doubleBraces`, `onInvalid`, `fallbacks`, `lastResort`, `maxLength`). */
  filename?: FilenameOptions;
  /** Was der Träger aus dem Getippten speichert (etwa „leer heißt Standard-Schema“): die Vorschau rechnet damit, sonst zeigt sie bei leerem Feld etwas anderes, als der Export erzeugt.
   *  Wirkt nur auf die Vorschau; Feld und `onChange` bleiben beim Getippten. */
  normalize?: (typed: string) => string;
  /** Endung mit Punkt, an die Vorschau gehängt (`.pdf`). */
  extension?: string;
  /** Das ausgelieferte Schema als Platzhalter des Felds. */
  placeholder?: string;
  name?: string;
  desc?: string;
  aliases?: string[];
  lang?: "en" | "de";
  texts?: Partial<FilenameTemplateTexts>;
}

/** Die Zeile „Dateinamen-Schema“ als deklarative Definition (Render-Hatch). */
export function filenameTemplateSettingDefinition(o: FilenameTemplateOptions): SettingDefinitionRender {
  const texts = resolveFilenameTemplateTexts({ ...o.texts, lang: o.lang });
  const name = o.name ?? texts.name;
  const desc = o.desc ?? fillText(texts.desc, { list: Object.keys(o.sample()).map((k) => `{${k}}`).join(" ") });
  const draw = (setting: Setting): void => {
    setting.setName(name).setDesc(desc);
    const status = settingStatusBlock(setting);
    const preview = (template: string): void => {
      const result = buildFilename(o.normalize ? o.normalize(template) : template, o.sample(), o.filename);
      status([{ phase: "idle", text: result === "" ? texts.previewEmpty : fillText(texts.preview, { name: `${result}${o.extension ?? ""}` }) }]);
    };
    setting.addText((t) => {
      t.setValue(o.value());
      if (o.placeholder !== undefined) t.setPlaceholder(o.placeholder);
      t.inputEl.setAttribute("aria-label", name);
      t.inputEl.setAttribute("spellcheck", "false");
      t.onChange((v) => { preview(v); void o.onChange(v); });
    });
    preview(o.value());
  };
  return { name, desc, ...(o.aliases !== undefined ? { aliases: o.aliases } : {}), render: draw };
}
