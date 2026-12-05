# AGENTS.md

Orientierung für KI-Agenten (Claude Code, Codex, …) und Mitwirkende an diesem Repository.

> **Workspace-Standards (maintainer-lokal):** Die verbindliche Leitkonvention steht in `_docs/CONVENTIONS.md` im Multi-Projekt-Workspace des Maintainers, `../../workspace/_docs` relativ zu diesem Repo — nicht Teil dieses Repos, ignorieren falls im Klon nicht vorhanden. Modell comply-or-explain.

**Profil:** `ts-node` · `obsidian-plugin`.

## Project character

Obsidian-Plugin `yijing-oracle` (Autor: Johannes Kaindl): Drei-Münzen-I-Ging-Orakel im Vault — Hexagramm-Texte nach Richard Wilhelm (DE + EN), jede Befragung wird eine durchsuchbare Vault-Note. Local-first, optional KI-Deutung und Meditationsbild über lokale Server (OpenAI-kompatibel für die Deutung; das Bild kommt über den Kit-Vertrag `image-gen-provider` vom Plugin `local-image-generator`, ohne dieses gibt es keine Bilder). Native Re-Implementierung des Orakel-Kerns der Yijing-Web-App (Schwester-Repo `yijing`) — kein Port. Nicht mit der Top-Level-Web-App verwechseln: dies ist das Plugin.

## Commands

```bash
npm run dev            # esbuild Watch-Build
npm run build          # Typecheck + Produktions-Bundle
npm test               # vitest run (nur Verdrahtung; die Fachtests laufen in obsidian-kit)
npm run styles         # styles.css aus den vendorten CSS-Konstanten erzeugen
npm run lint           # eslint src
npm run gate           # lint + typecheck + typecheck:test + test + check:pure + check:bundle
npm run deploy         # Build + Kopie nach $OBSIDIAN_PLUGIN_DIR (muss gesetzt sein)
npm run release        # Release-Skript (nur auf Zuruf)
```

## Conventions

**Der Code liegt seit Welle 41 (2026-12-03) in obsidian-kit, nicht hier:** App `src/apps/yijing-oracle/` (Kern, Obsidian-Teil, Texte, CSS, Hexagramm-JSON, Tests in `tests/apps/yijing-oracle/`), vendort über `tools/kit-sync.json` nach `src/vendor/kit-app/yijing-oracle/`. Hier bleiben `src/main.ts` (ruft `mountYijingOracle`), Manifest, `styles.css` (`npm run styles` nach jedem Vendoring, `tests/wiring.test.ts` prüft), Doku und GUI-Smoke. Eine Änderung am Verhalten braucht Kit-Branch, Kit-Tag und Neu-Vendoring; vendorte Dateien nie von Hand ändern. Pfade wie `src/core/…` oder `src/obsidian/…` in den Absätzen unten meinen die gleichnamigen Dateien der App (Sektionen: `obsidian/settings-*.ts`, `core/llm/*` und `core/settings/*` liegen flach in `core/`). Das Befragen läuft seit Welle 42 im Auftrags-Fenster des Kits: `obsidian/desk.ts` hält Sitzung, Lauf und Schreibwege, `obsidian/view.ts` zeichnet nur; die Modellzeile kommt aus dem Rahmen.

**Erledigt am 2026-09-02: die Statusklasse `unauthorized`.** Hier stand ein Sperrvermerk — dieses Repo führte die Endpunkt-Statusklassen über `t()`, hatte aber die alte Fassung von `endpoint_diagnostics.ts` vendored, und ein beiläufiger Kit-Nachzug hätte `t()` auf den Schlüsselnamen zurückfallen lassen: in der Endpunkt-Zeile stünde `set.ep.status.unauthorized`, aussehend wie ein String, nicht wie ein Fehler (in `markdown-presentation` und `vault-crews` bereits eingetreten). Beides ist jetzt da: der Schlüssel in EN und DE, die Datei auf Kit 0.29.0.

**Was an seine Stelle trat, ist kein Vermerk, sondern ein Wächter — und er liegt seit obsidian-kit 0.56.0 im Kit.** Das Plugin führt keine eigenen Status-Schlüssel mehr: die Texte der Endpunkt-Zeile kommen aus `endpointStatusText`, der Wächter ist `tests/endpoint-status-text.test.ts` im Kit (ein `Record<EndpointStatusKind, true>`; bringt ein Kit-Nachzug eine weitere Statusklasse mit, bricht er dort am Typcheck, bevor ein roher Schlüssel eine Oberfläche erreicht, CORE-TEST-04). Der frühere Wächter `tests/i18n-status-keys.test.ts` ist mit dem Tausch (Welle 18) entfallen.

**Die Lehre gilt über diesen Fall hinaus:** ein Sperrvermerk in einer Datei ist eine Notiz, die nur wirkt, wenn jemand sie liest — und Vendoring ist der Vorgang, bei dem niemand liest. Wo ein Vermerk „nicht beiläufig nachziehen" sagt, gehört stattdessen etwas hin, das beim Nachziehen bricht.

**Settings sind rein deklarativ — `getSettingDefinitions()` ist die Wahrheit.** Obsidian rendert die Einstellungen aus den Definitionen (nur so landen sie in der Einstellungs-Suche); ein `display()` gibt es seit dem Floor 1.15.1 nicht mehr. Wer eine Zeile ergänzt, ergänzt sie **einmal** in der Sektionsdatei — und beachtet vier gemessene Fallstricke: bedingte Zeilen **weglassen** statt `visible: false` (der native Renderer wertet es an Gruppen-Items nicht aus), Werte über `core/settings/controls.ts` schreiben (der Host prüft nur den Control-Typ, nicht unsere Grenzen), nach einer Zustandsänderung `refreshSettingsTab` anstoßen (der Host rendert gecachte `settingItems`), und **alles, was das `inputEl` braucht, ist eine `render`-Hatch** — die deklarative API kennt kein Passwortfeld: `SettingTextControl` trägt genau `type: 'text'` und `placeholder` (gemessen an `obsidian.d.ts` 1.13.1, dazu `SecretComponent`/`SecretStorage` als eigene, ungenutzte Schiene). Das kostet die Auffindbarkeit **nicht** — am 2026-09-02 gegen 1.13.7 gemessen, nicht abgeleitet: `searchable`/`aliases` sitzen auf `SettingDefinitionBase`, von der auch `SettingDefinitionRender` erbt, und Prüfpunkt **F6** findet die maskierte Zeile über einen Alias (ohne `aliases` 0 Treffer, mit 1). Betroffen ist heute die Verbindungs-Zeile „Endpunkte“ (Kit-Baustein, enthält die maskierten Schlüsselfelder je Zeile).

**Gib einer maskierten Zeile `aliases`**: ihr Wert ist unlesbar, es bleibt die Beschriftung — und die hängt an der UI-Sprache. Prüfpunkte F1–F4 im GUI-Smoke messen genau das.

**Die Bilderzeugung gehört `local-image-generator`, nicht diesem Plugin (Entscheidung Johannes 2026-10-13, umgesetzt in Welle 22).** `readImageGenApi` aus dem Kit (`src/vendor/kit-obsidian/capability-apis.ts`, seit Welle 24; vorher `src/obsidian/image-gen.ts`) liest den Anbieter bei jedem Zeichnen frisch aus dem Plugin-Register und prüft die Form mit `isImageGenProviderApi` (Kit-Vertrag `src/vendor/kit/image-gen-provider.ts`); Fehlertexte kommen aus `imageGenErrorText` (Kit `provider-error-texts`), nie eine Versionszahl allein und nie Interna von LIG. `desk.ts` ruft `generateImage(prompt, { targetFolder })`; der Anbieter schreibt die Datei in den Vault (Zielordner: der Anhänge-Ordner, den Obsidian für eine Note im Lese-Ordner wählen würde), `CurrentCast.artwork` hält den Pfad, die Vorschau liest `vault.getResourcePath`, `reading-writer.ts` bettet die vorhandene Datei ein und kopiert nichts. Ein ungespeichertes Bild ist Wegwerfware (`discardArtwork`: neues Bild, neuer Wurf → `trashFile`), ein von einer Note eingebettetes nie. Der Kasten fehlt ohne Anbieter. `ImageSettings` ist nur noch `styleSuffix`; `normalizeImageSettings` wirft die Schlüssel der früheren Eigenbau-Anbindung (A1111, ComfyUI) beim Laden weg. Der Kit-Vertrag kennt weder Seed noch Größe noch Negativ-Prompt: Die Zusage „gleiche Frage, gleiches Bild“ der alten Anbindung gilt nicht mehr (CHANGELOG). Der Smoke fährt D/E gegen einen Fake-Anbieter im Plugin-Register (echtes PNG, kein Server, kein Modell) und D10 gegen den echten Anbieter ohne Modell (`--lig <gebauter Plugin-Ordner>`); die echte Bilderzeugung gehört in die Modell-Runde.

**Die LLM-Anbindung ist die Kit-Verbindung, die API-Schlüssel liegen je Endpunkt-Zeile im Schlüsselbund, nicht in `data.json`** (seit Welle 15, 2026-10-09; vorher ein globaler Schlüssel, seit 2026-09-03 im Schlüsselbund). `src/obsidian/connection.ts` baut `createLlmConnection` (fester Modus `creative`); sie zeichnet die Settings-Abschnitte „Endpunkte“ und „Anfrage“ (die Zeile in `llm-section.ts` ist nur ihr Host, ein eigener Container, nie der Tab) und löst Quelle, Familie, Backend und Sampling-Profil auf. Aufrufer holen einen Schlüssel aus `(await llm.resolve()).config`, nicht aus den Settings. `LlmSettings.endpoints` ist eine `EndpointConfig[]`; `migrateLlmSettings` (`core/settings/migrate.ts`) hebt die Alt-Formen (Textarea-String, `string[]` plus `llm.apiKey`, Schlüsselbund-Eintrag `yijing-oracle-llm-api-key`) beim Laden, `migrateLocalEndpoints` legt die Klartext-Schlüssel sofort je Zeile in den Schlüsselbund (`yijing-oracle-ep-<id>`) — auch mit installiertem Manager. Der alte Eintrag wird nur für die alte Form gelesen und nie gelöscht; einen Downgrade-Pfad trägt das nicht (0.10 lädt die Objekt-Liste nicht). Die Verbindung merkt sich ihre Auflösung: wer `llm.endpoints` oder `llm.choice` im Code ändert, ruft danach `llm.invalidate()` (der Settings-Tab tut es); das Modell steht je Zeile, das Panel setzt es mit `llm.setModel()`, im Rückfall bei leerem Modell und über die Modellzeile (`src/obsidian/model-row.ts`, Kit `buildModelBar`, Aufgabe Deutung, Welle 27: `ModelRowSlot` gibt die Zeile vor jedem Voll-Neuzeichnen frei, `sync()` nach `starting = true` und im `finally`, `saveSettings` und der Manager-Abo-Haken ziehen sie nach; der Treiber-Selektor für die zweite Aktionsreihe darf nicht an `nth-of-type` hängen, die Zeile ist ein `div` mehr) (Welle 17: das globale Feld `llm.model` ist abgeschafft, `migrateLlmSettings` verteilt den Altwert einmal auf die Zeilen). Wer den Smoke fährt: B5–B8 messen die Migration, F7/F8 das Feld der Zeile, V1–V9 Schlüssel, Schwärzung und Neutralisierung; Z-a–Z-i und Z-m die Modellzeile (der Stub braucht `kontext`, sonst erkennt das Kit kein Backend und zeichnet keine Denkstufe); das `finally` setzt alle Schlüsselbund-Einträge mit dem Präfix zurück.

**Historie:** `secret-store.ts` war zwischen Welle 12 und 12b eigener Code (damals `minAppVersion` 1.8.7); seit 12b kommt `secrets` aus dem Kit.

**Befehle am Obsidian-CLI (`status`, `cast`, `cast-note`, `readings`) gebaut und am echten CLI bewiesen (45/45, 2026-12-04), ungetaggt; Release liegt beim Dach.** Code in der Kit-App (`obsidian/cli.ts`), Doku in README § „Command line“; KI-Deutung und Meditationsbild sind nicht angebunden.

## UI-Abweichungen

Deklaration nach `UI-STANDARD.md` §1a — von einem verbindlichen §8-Baustein abzuweichen ist erlaubt, stillschweigend abzuweichen nicht.

Keine Abweichung deklariert. Die Endpunkt-Liste ist seit dem Verbindungs-Tausch (2026-10-09, Welle 15) der Kit-Baustein; die frühere Deklaration `endpoint-list` entfällt.

- Conventional Commits, deutsche Beschreibung erlaubt. Nur berührte Dateien stagen.
- `src/vendor/kit/**` und der App-Kern (`src/vendor/kit-app/yijing-oracle/core/`) importieren nie `obsidian` (`check:pure`-gated).
- Zweisprachigkeit DE/EN: Hexagramm-Texte + UI hängen an Reading- bzw. UI-Sprache.

## Memory

- **SDD-Artefakte (seit 2026-07-16): Cockpit, nicht Repo** — Specs/Plans/Task-Reports leben im Coding-Cockpit des Maintainers (`$VAULT/25_Coding/yijing-oracle/_SDD/`, CORE-META-14, maintainer-lokal). Sie tragen Arbeitskontext (Vault-Pfade, Schwester-Repo-Interna), der in einem public Repo niemandem nützt. Das Repo behält die Design-Essenz in dieser Datei + `CHANGELOG.md`.
- **Specs und Pläne** liegen im Vault-Cockpit unter `_SDD/` (CORE-META-14); `docs/superpowers/` gibt es im Repo nicht mehr — nichts Neues dort ablegen.
- **Nie im Repo:** absolute Pfade außerhalb des Repos (`/Users/…`, Vault-Pfade) — Platzhalter nutzen (`$VAULT/…`, `~/…`, repo-relativ). Herkunftsnachweise als Repo-Name + `Datei:Zeile` sind dagegen erwünscht. Gate: `scripts/check-no-abs-paths.mjs` (Teil von `npm test`).

## Dach-Kontext (obsidian-plugins)

Dieses Repo liegt unter einem Koordinations-Dach. Vor dem Lösen eines Problems: `../AGENTS.md` (Kit-first-Regel), `../REGISTRY.md` (Lösungs-Registry) und `../KIT-MATRIX.md` prüfen; vor UI-Arbeit ist `../UI-STANDARD.md` verbindlich.
