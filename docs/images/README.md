# Aufnahme-Vertrag für die README-Bilder

Was jedes Bild zeigen **muss**, damit es seinen Zweck erfüllt — und wie es entsteht.
Die Standbilder erzeugt `scripts/shots.ts` (`npm run shots`), den Clip im Kopf clipwerk; geprüft von `npm run shots:check`.

Der Bild-Standard (Klassenbreiten, Budgets, Einbettungsform) ist workspace-weit und wird
hier **nicht** wiederholt: `_docs/readme/readme-spec.json`, Block `images`.

## Motive

| Datei | Klasse | referenziert von | muss zeigen |
|---|---|---|---|
| `hero-clip.webp` | hero-video | `README.md`, `README.de.md` | Der README-Clip aus clipwerk (`plugins/yijing-oracle`, gebaut mit `bin/plugin-stueck yijing-oracle`) aus der Aufnahme `wurf` (§ Store listing; Aufnahme-Commit `88470d1`, Yijing Oracle 0.26.0, Obsidian 1.15.1, kein Sprachmodell): Frage tippen, **Cast the coins**, die Lesung mit der wandelnden Linie, **Save**, die neue Notiz. Jede Handlung wird neben ihrer Stelle angesagt, bevor sie geschieht. Der Wurf ist echt, die verworfenen Würfe davor sind nicht im Bild (397 bis zum passenden). 11 s, 1280 px breit, animiertes WebP. Nicht von `npm run shots` aufgenommen. |
| `panel.png` | detail | `README.md`, `README.de.md` | Das Panel allein: die Modellzeile (Modell-Dropdown des Endpunkts, Denkstufen-Dropdown, Neu laden; ohne Beschriftung) unter dem Titel, Frage-Feld, Wurf-Knopf, das Hexagramm als sechs Linien, Name und Zeichen, die Weissagungs-Vorschau, Speichern-Knöpfe. Hoch und schmal — als Vorschaubild eingebettet. |
| `reading-note.png` | feature | `README.md`, `README.de.md` | Die erzeugte Notiz im Lesemodus, so weit sichtbar, dass die Gliederung erkennbar ist: Frage, Überblick, Wandlung, die Callouts für Ursprung und wandelnde Linien. |
| `interpretation.png` | feature | `README.md`, `README.de.md` | Den Deutungs-Kasten im Panel mit einer **fertigen** Antwort eines lokalen Modells, darüber die aufklappbare Denkspur. Belegt, dass die Deutung im Panel lebt und nicht in einem Modal. |
| `artwork.png` | feature | `README.md`, `README.de.md` | Den Bildmeditations-Kasten mit einem **echt erzeugten** Bild, darunter den Szenen-Satz und den Knopf zum Neu-Generieren. |
| `settings.png` | detail | `README.md`, `README.de.md` | Den Einstellungen-Tab ganz, von der Sprachwahl bis zur Bildgenerierung — die Länge ist die Aussage. Als Vorschaubild verlinkt auf die Vollauflösung. |

## Reproduktionsrezept

Aufgenommen wird in einer **Zweitinstanz** mit eigenem Profil und eigenem Port; die reguläre Instanz (9222) wird nie beendet und nie angefasst, sie gehört den anderen Sessions. Das vollständige Startrezept (Profil, `.asar`, Vault eintragen, Start, Lock für den eigenen Port) steht im Kopf von `scripts/shots.ts` und in `tools/obsidian-cdp/README.md` § Frisches Profil vorbereiten.

```bash
npm run build && npm run shots -- --setup                    # Vault aus dem Fixture bauen
# Zweitinstanz starten (Rezept: Kopf von scripts/shots.ts), Vault einmalig als vertrauenswürdig markieren

npm run shots -- --port <Port der Zweitinstanz>                  # alles aufnehmen
npm run shots -- --port <Port der Zweitinstanz> --only panel.png
npm run shots -- --list       # Vertrag anzeigen
```

### Was der Lauf voraussetzt

- **Das Plugin local-image-generator** im Aufnahme-Vault, installiert, aktiviert und mit einem laufenden Bildmodell eingerichtet — `artwork.png` zeigt ein echt erzeugtes Bild, kein Platzhalter. Fehlt das Plugin oder ist es nicht bereit, fehlt das Bild (und `shots:check` meldet es). Das Aufnahme-Rezept legt es nicht selbst an.
- **Ein OpenAI-kompatibler LLM-Endpunkt** unter `http://127.0.0.1:1234` für
  `interpretation.png`. Dasselbe gilt: kein Server, kein Bild.
- Die Modellzeile in `panel.png` zeigt das Modell, das der Endpunkt unter `--llm-endpoint` listet (`--model <id>` wählt eines aus der Liste; ohne Angabe ein Eintrag, den der Server nicht führt, mit dem Zusatz „gespeichert“). Aufgenommen mit `--model qwen/qwen3.6-27b` gegen den LM Studio des Maintainers; `interpretation.png` und `artwork.png` schneiden nur ihren Kasten aus und zeigen die Zeile nicht, sie ändern sich mit ihr nicht.
- Die Aufnahme-Sprache ist **Englisch**. Sie ist app-weit, nicht vault-weit — der Treiber
  stellt sie um und **nach dem Lauf wieder zurück**, sonst startet der Arbeits-Vault des
  Maintainers auf Englisch.

### Warum die Bilder trotz Zufallswurf reproduzierbar sind

Ein Münzwurf ist zufällig, und ein Bild soll es nicht sein. Der Treiber ersetzt deshalb für
die Dauer des Wurfs `Math.random` im Renderer durch einen Seed-Generator (`mulberry32`) und
stellt es danach zurück. Jeder Lauf zeigt damit dasselbe Hexagramm — ohne dafür im
Produktionscode eine Test-Hintertür zu brauchen.

Die Frage lautet in allen Bildern gleich und ist bewusst allgemein gehalten:
*„A project I have been circling is on the table. Do I take it?"*

### Beispieldaten

Der Aufnahme-Vault (`docs/images/fixture/`) enthält zwei Notizen: einen Journal-Eintrag,
in den eine Befragung verlinkt wird, und eine Referenz zur Drei-Münzen-Methode. Beides ist
erfunden und englisch — keine echten Namen, Orte oder Daten. Der Vault aktiviert **nur**
dieses Plugin, damit keine fremden Ribbon-Icons in die Bilder geraten.

## Store listing

Die Store-Bilder und der README-Clip entstehen in clipwerk aus Aufnahmen dieses Repos, die `scripts/listing.ts` macht (`npm run listing`). Er fasst die Bilder oben nicht an. Die Ausgabe (`out/listing/`) ist nicht getrackt; neben jedem Bild liegt eine JSON mit Maßen, Schriftgröße der Hauptstelle, Commit, Versionen, Datum und der Zahl der Würfe.

Zustand: Standard-Theme dunkel, englische Oberfläche, kein Ribbon, keine Statusleiste, keine Hinweise, Zoom 1, vier Bildpunkte je CSS-Pixel. Das Panel ist 340 CSS-Pixel breit (`vorher` 250, die Notiz in `nachher` 300, die Kacheln höchstens 175). **Kein Sprachmodell und kein Bildplugin:** Der Treiber trägt einen Endpunkt ein, an dem niemand hört, und keine Aufnahme zeigt eine Deutung. Am Ende stehen Einstellungen und `data.json` wieder wie vorher, die erzeugten Lesungen sind gelöscht.

**Die Lesung ist ein echter Wurf.** Der Treiber drückt den Wurf-Knopf, bis genau eine Linie wandelt und beide Hexagramme einen Namen aus `fixture/listing/beispiel.json` tragen (Namen, die die wörtliche Übersetzung des deutschen Titels sind), in den ersten 400 Würfen nur eines der dort als `bevorzugt` genannten Paare, höchstens 600 Würfe. `Math.random` bleibt unberührt. Die verworfenen Würfe sind nicht im Bild; ihre Zahl steht in der Herkunft (`wurf.wuerfe`). `wurf` läuft deshalb zuerst und legt die Lesung in `out/listing/lesung.json` ab, alle Standbilder holen diese Notiz über "Past readings" zurück.

| Aufnahme | Muss zeigen (geprüft) |
|---|---|
| `wurf/` | Sequenz im Ausschnitt 340 × 408 ab dem Fragefeld: Frage tippen, "Cast the coins", zur Lesung rollen, "Save", dann die neue Notiz in einem gleich großen Ausschnitt mit Frage und Überblick. Liegt "Save" außerhalb, stattdessen "The Judgment" im Panel aufklappen (`herkunft.variante`: `speichern` oder `urteil`). Klickstellen und Lichtfelder in `herkunft.klicks` und `herkunft.stellen`. |
| `ergebnis` | Der Lesungs-Kasten: Namen, Figur mit wandelnder Linie, "Decisive by tradition: One moving line". |
| `vorher` | Fragefeld mit Frage, "Cast the coins", "Past readings". |
| `nachher` | Die gespeicherte Notiz: Titel, Frage, Überblick mit beiden Hexagrammen. |
| `wuerfe` | "Enter your own throws" offen, sechs Werte (die der Lesung), "Use these throws". |
| `linie` | Aufgeklappte wandelnde Linie ("· decisive") in der schmalen Notiz. |
| `ziel` | Aufgeklappter Überblick mit beiden Hexagrammen. |
| `deutsch` | "Das Urteil" einer deutschen Notiz, erzeugt über eigene Würfe mit denselben sechs Werten. |
| `*-mobil` | Dieselben Zustände in der Mobil-Emulation, 440 × 956, das Panel als Schublade. |

```bash
npm run build && npm run shots -- --setup
npm run listing -- --port <port>                  # alles; --only wurf,ergebnis für eine Auswahl
```

## Befunde am Prüfling, die bei der Aufnahme auffielen

_(Hier stehen Dinge, die beim systematischen Durchgehen der Zustände sichtbar wurden und
nicht zur Bebilderung gehören. Leer = nichts gefunden.)_

- **2026-08-16 (Chronik: die Eigenbau-Anbindung an ComfyUI ist seit Welle 22 entfernt):** Der Fortschritts-Balken der Bildmeditation erscheint gegen eine
  Standard-ComfyUI nie — deren Origin-Prüfung weist den WebSocket aus dem Obsidian-Renderer
  ab. Gefunden vom GUI-Smoke am selben Tag, behoben (das Panel nennt den Grund jetzt);
  Einzelheiten in `docs/SMOKE.md`.
- **2026-08-16, beim Aufnehmen von `interpretation.png`: die KI-Deutung funktioniert gegen
  ein unverändertes LM Studio überhaupt nicht.** Der Stream läuft als `XMLHttpRequest` im
  Renderer und trägt damit `Origin: app://obsidian.md`; ohne aktiviertes CORS antwortet der
  Server auf den Preflight mit 400, und im Panel stand „Deutung fehlgeschlagen — prüfe den
  Endpunkt in den Einstellungen". **Genau dieser Rat führt in die Irre**, denn der
  Verbindungstest ist grün: er läuft über Obsidians `requestUrl` im Main-Prozess und sendet
  gar keinen Origin. Dasselbe Muster wie beim ComfyUI-WebSocket, nur trifft es hier nicht die
  Anzeige, sondern das Feature. Behoben: eigener Fehlertyp in `sse.ts`, eigene Meldung, die
  CORS nennt (`notice.llmBlocked`), und die Voraussetzung steht jetzt in beiden READMEs.
  Das Bild selbst entstand mit `lms server start --cors`; der Server wurde danach wieder
  ohne CORS gestartet.
