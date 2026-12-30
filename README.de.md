# Yijing Oracle

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](https://github.com/johannes-kaindl/yijing-oracle/blob/main/LICENSE) [![Docs: CC BY-SA 4.0](https://img.shields.io/badge/docs-CC%20BY--SA%204.0-lightgrey.svg)](https://github.com/johannes-kaindl/yijing-oracle/blob/main/LICENSE-DOCS) [![Release](https://img.shields.io/github/v/release/johannes-kaindl/yijing-oracle?label=release)](https://github.com/johannes-kaindl/yijing-oracle/releases) ![Platform](https://img.shields.io/badge/platform-Obsidian%201.16.2%2B%20·%20Desktop%20%26%20Mobil-7c3aed)

> 🇩🇪 Deutsch · [🇬🇧 English](https://github.com/johannes-kaindl/yijing-oracle/blob/main/README.md)

> **Hinweis:** Diese Übersetzung folgt der englischen [`README.md`](https://github.com/johannes-kaindl/yijing-oracle/blob/main/README.md). Bei Abweichungen gilt die englische Fassung.

Das *I Ging* (Yijing) in Obsidian befragen. Ein Drei-Münzen-Orakel mit den klassischen Hexagramm-Texten von Richard Wilhelm — und jede Befragung lässt sich als **Notiz im Vault** speichern: durchsuchbar, verlinkbar, Teil deines Denkens. Local-first, kein Konto; das Werfen braucht kein Netz.

> Native Obsidian-Neuimplementierung des Orakel-Kerns aus dem [Yijing-Web-/App-Projekt](https://git.jkaindl.de/jkaindl/Yijing). Keine Portierung des Ganzen — ein fokussiertes Plugin, in dem der Vault das Orakel-Journal ist.

<p align="center"><img src="https://raw.githubusercontent.com/johannes-kaindl/yijing-oracle/main/docs/images/hero-clip.webp" width="800" alt="Eine Frage wird getippt, die Münzen werden geworfen, die Befragung mit ihrer wandelnden Linie erscheint, und „Save“ macht daraus eine Notiz."></p>

<p align="center">Frage stellen, Münzen werfen und die Befragung als Notiz speichern.</p>

## Features

- **Seitenleisten-Panel** — Frage stellen (oder nicht), Münzen werfen (oder sechs eigene Würfe eingeben), Hexagramm-Figur, Wandellinien und Zielhexagramm sehen, dann speichern.
- **Befragungen als Notizen** — jeder gespeicherte Wurf wird eine Markdown-Notiz mit Frontmatter (`hexagram`, `changing_lines`, `resulting`, `question`, …) in einem Ordner deiner Wahl, oder an der Cursorposition der aktuellen Notiz eingefügt.
- **Zweisprachig DE + EN** — Hexagramm-Texte und Oberfläche auf Deutsch oder Englisch; folgt der Obsidian-Sprache oder einer festen Einstellung.
- **Register** — klassische (Wilhelm) oder geschlechtsneutrale Formulierung.
- **Zwei direkte Befehle** — *In neue Notiz werfen* und *An der Cursorposition werfen* — zusätzlich zum Panel.
- **KI-Deutung (optional)** — eine Deutung von einem OpenAI-kompatiblen LLM-Server streamen: standardmäßig einem auf deinem Rechner (`http://127.0.0.1:1234`, z. B. LM Studio), oder jedem Endpunkt, den du einträgst, auch gehosteten Diensten. System-Prompt, Endpunkte und Reasoning-Anzeige sind konfigurierbar. Deine Befragung wird erst gesendet, wenn du **Mit KI deuten** drückst.
- **Meditationsbild (optional)** — ein Bild je Befragung aus dem kuratierten Motiv des Hexagramms erzeugen, über das Plugin Local Image Generator (wo das Bild gerechnet wird, stellst du dort ein). Vorschau im Panel, Einbettung in der Notiz. Erscheint, sobald dieses Plugin installiert ist — Einrichtung siehe [docs/image-generation.md](https://github.com/johannes-kaindl/yijing-oracle/blob/main/docs/image-generation.md).

## Voraussetzungen

- **Obsidian 1.16.2+** (Desktop oder Mobil).
- Sonst nichts für das Orakel selbst — die Hexagramm-Daten sind mitgeliefert, das Werfen funktioniert vollständig offline.
- **Optional, für die KI-Deutung:** ein OpenAI-kompatibler Server, lokal (z.B. [LM Studio](https://lmstudio.ai) oder [Ollama](https://ollama.com)) oder gehostet mit API-Schlüssel. Endpunkt und Modell (eins je Endpunkt-Zeile) werden in den Plugin-Einstellungen gesetzt. CORS am Server ist am Desktop und für einen Server ohne API-Schlüssel optional: Obsidians Renderer sendet `Origin: app://obsidian.md`, und die meisten lokalen Server weisen das standardmäßig ab. Das Plugin wiederholt die Anfrage dann ohne Streaming, die Deutung erscheint am Stück statt Wort für Wort. Für den Live-Stream CORS aktivieren (LM Studio: `lms server start --cors`). Auf Handy und Tablet muss ein Server, der einen API-Schlüssel braucht, CORS erlauben, sonst kommt keine Deutung an.
- **Optional, für Meditationsbilder:** das Plugin Local Image Generator (es bringt das Bild-Backend mit: eingebaute Engine, Draw Things, A1111, ComfyUI, …). Ohne es gibt es keine Bilder. Siehe die [Einrichtungsanleitung](https://github.com/johannes-kaindl/yijing-oracle/blob/main/docs/image-generation.md).

**Was deinen Rechner verlässt.** Werfen und Lesen senden nichts. Mit dem voreingestellten Endpunkt bleibt die Deutung auf deinem Rechner. Trägst du einen anderen Endpunkt ein (ein Gerät in deinem Netz oder einen gehosteten Dienst), gehen beim Druck auf **Mit KI deuten** deine Frage, die Texte der Befragung und der System-Prompt dorthin, zusammen mit dem API-Schlüssel der Zeile. Schon das Öffnen des Panels fragt den Endpunkt nach der Modell-Liste. Das Meditationsbild bleibt aus, bis Local Image Generator installiert ist, und geht dorthin, wo dessen Backend läuft. Ist der LLM Endpoint Manager installiert, läuft die Deutung über seinen Endpunkt: Hast du dort einen gewählt und er ist abgeschaltet, gelöscht oder ohne Schlüssel, wird nichts gesendet, und das Panel nennt den Grund.

## Installation

### Community-Plugins (empfohlen)

In **Einstellungen → Community-Plugins → Durchsuchen** nach **Yijing Oracle** suchen, dann **Installieren** und **Aktivieren**.

### Manuell

`main.js`, `manifest.json` und `styles.css` aus dem [neuesten Release](https://github.com/johannes-kaindl/yijing-oracle/releases) herunterladen, nach `<vault>/.obsidian/plugins/yijing-oracle/` legen und das Plugin unter **Einstellungen → Community-Plugins** aktivieren.

### Aus dem Quelltext

```bash
git clone https://git.jkaindl.de/jkaindl/yijing-oracle
cd yijing-oracle
npm install
npm run build   # erzeugt main.js
```

Danach `main.js`, `manifest.json` und `styles.css` nach `<vault>/.obsidian/plugins/yijing-oracle/` kopieren und Obsidian neu laden.

## Verwendung

Das Panel über das **Funken**-Ribbon-Icon oder den Befehl *Seitenleiste öffnen* öffnen. Eine Frage eintippen (optional) und **Münzen werfen** drücken — du bekommst die Hexagramm-Figur, ihre Wandellinien und das Zielhexagramm.

Von dort aus:

- **Speichern** und **Einfügen** unten im Panel schreiben die Befragung als Notiz; **Einfügen** setzt zusätzlich einen Link an die Cursorposition. Welcher der beiden zuerst steht, folgt der Einstellung *Standard-Ausgabe*. Gibt es die Notiz schon, zieht **Speichern** sie nach; der vorige Stand wird aufgehoben und kommt mit dem Befehl *Stände dieser Datei anzeigen* zurück.
- **Mit KI deuten** streamt eine Deutung ins Panel, sofern ein LLM-Endpunkt konfiguriert ist; **Abbrechen** hält sie an. Jeder Wurf und jede Deutung ist eine Runde, zwischen denen du wechseln kannst: Schreib in das Feld über dem Knopf, was sich ändern soll, und deute erneut. **Bild erzeugen** tut dasselbe für das Meditationsbild. Beim Speichern wird die Deutung mit entschärften Fernbildern und dataview-/dataviewjs-/js-engine-Blöcken (als einfacher Text) in die Notiz geschrieben, sodass beim Öffnen der Notiz nichts aus dem Netz geladen wird.
- Du darfst das Panel schließen, während eine Deutung läuft: Sie läuft weiter, die Statusleiste zeigt es (Einstellung **Statusleiste**), ein Klick holt das Ergebnis zurück. Geschrieben wird erst beim Speichern.
- **Eigene Würfe.** Wer lieber selbst wirft: unter dem Wurf-Knopf **Eigene Würfe eingeben** öffnen, für jeden der sechs Würfe das Ergebnis wählen (Kopf zählt 3, Zahl 2; der erste Wurf ist die unterste Linie) und **Diese Würfe verwenden** drücken. Befragung und Notiz sind dieselben wie nach einem Zufallswurf.
- **Neue Frage** wirft erneut, mit dem, was im Fragefeld steht. Hat die aktuelle Befragung eine ungespeicherte Deutung oder ein ungespeichertes Bild, fragt das Panel vorher; **Verwerfen** wirft die aktuellen Runden weg.
- Frühere Befragungen stehen unter dem Panel — ein Klick darauf **rekonstruiert den Wurf** aus ihrem Frontmatter.

<p><a href="https://raw.githubusercontent.com/johannes-kaindl/yijing-oracle/main/docs/images/panel.png"><img src="https://raw.githubusercontent.com/johannes-kaindl/yijing-oracle/main/docs/images/thumbs/panel.png" width="380" alt="Das Orakel-Panel: Frage-Feld, Wurf-Knopf, das Hexagramm als sechs Linien und die Weissagungs-Vorschau"></a><br><sub>Das Panel nach einem Wurf — zum Vergrößern klicken</sub></p>

<img src="https://raw.githubusercontent.com/johannes-kaindl/yijing-oracle/main/docs/images/reading-note.png" width="600" alt="Eine gespeicherte Befragung als Notiz: die Frage, das Ausgangs-Hexagramm mit Trigrammen, Urteil und Bild, die wandelnde Linie und das resultierende Hexagramm">
<br><sub>Ein gespeicherter Wurf wird zu einer Notiz wie dieser — durchsuchbar, verlinkbar, deine.</sub>

Zwei Befehle übergehen das Panel und werfen sofort:

| Befehl | Was er tut |
|---|---|
| *Befragung in neue Notiz werfen* | Wirft und schreibt die Notiz, ohne Frage. |
| *Befragung an der Cursorposition werfen* | Wirft und fügt einen Link in die aktive Notiz ein. |

### Die beiden optionalen Funktionen

<table>
<tr>
<td><img src="https://raw.githubusercontent.com/johannes-kaindl/yijing-oracle/main/docs/images/interpretation.png" width="408" alt="Der Deutungs-Kasten im Panel mit einer fertigen Deutung und der zugeklappten Denkspur"><br><sub>KI-Deutung, gestreamt von einem lokalen Modell</sub></td>
<td><img src="https://raw.githubusercontent.com/johannes-kaindl/yijing-oracle/main/docs/images/artwork.png" width="408" alt="Der Bildmeditations-Kasten im Panel mit erzeugtem Bild und dem Szenen-Satz darunter"><br><sub>Bildmeditation, lokal erzeugt</sub></td>
</tr>
</table>

## Kommandozeile

Das Plugin ergänzt Befehle an Obsidians Kommandozeile (sie muss in Obsidians allgemeinen Einstellungen eingeschaltet sein; die Schnittstelle gibt es seit Obsidian 1.12.2, dieses Plugin braucht ohnehin 1.16.2). Sie laufen als `obsidian <befehl>`, arbeiten gegen die laufende Desktop-App und antworten auf Englisch. In einem Vault, der nicht der Standard-Vault ist, steht `vault=<Name>` **vor** dem Befehl, sonst kommt `Error: Command … not found`. Der Exit-Code der Kommandozeile ist auch bei einem Fehlschlag 0: Ein Fehler ist eine Zeile, die mit `Error:` beginnt, auf der Standardausgabe, oder `"ok": false` mit `format=json`.

| Befehl | Parameter | Was er tut |
|---|---|---|
| `yijing-oracle:status` | | Nennt die Befehle und die Einstellungen, die bestimmen, was ein Wurf schreibt |
| `yijing-oracle:cast` | `question=`, `lang=de\|en` | Wirft ein Reading und gibt es samt Texten aus. Schreibt nichts, das Panel bleibt, wie es ist |
| `yijing-oracle:cast-note` | `question=`, `lang=de\|en`, `dry-run` | Wirft ein Reading und speichert es als neue Notiz im **Reading-Ordner** der Einstellungen |
| `yijing-oracle:readings` | `limit=` (Vorgabe 30), `folder=` | Listet die gespeicherten Befragungen, die jüngste zuerst |

```text
$ obsidian yijing-oracle:cast
Cast hexagram 43 (BREAK-THROUGH (Resoluteness)), changing line 2, becoming hexagram 49 (REVOLUTION (MOULTING)). Nothing was written.
> Guai · 夬 · guài
> [!note]- ䷪ No. 43 BREAK-THROUGH (Resoluteness)  →  ䷰ No. 49 REVOLUTION (MOULTING)
> **Changing Lines:** 2
> **Decisive by tradition:** One moving line — its text is decisive.
…

$ obsidian yijing-oracle:readings
Showing 2 of 2 reading notes in folder Yijing/Readings (the readings folder of the settings), newest first.
Yijing/Readings/older/Invented second reading.md (hexagram 29)
Yijing/Readings/Invented first reading.md (hexagram 3)
```

Probelauf und echter Aufruf (Antworten auf die Felder gekürzt, die das Ergebnis tragen; hier mit dem Dateiname-Schema `Reading {question}`):

```text
$ obsidian yijing-oracle:cast-note "question=Evening question" dry-run format=json
{"ok":true,"effect":"none","dry_run":true,"planned":{"effect":"created","paths":["Yijing/Fresh/Reading Evening question.md"]}, …}

$ obsidian yijing-oracle:cast-note "question=Evening question" format=json
{"ok":true,"effect":"created","paths":["Yijing/Fresh/Reading Evening question.md"],"data":{"question":"Evening question","hexagram":{"number":2,"name":"THE RECEPTIVE", …},"changing_lines":[4], …}}
```

Ein Wurf ist zufällig: `dry-run` wirft auch, und der echte Aufruf wirft neu. Der Probelauf schreibt nichts und sagt, wohin eine Notiz käme; Hexagramm, Inhalt und (mit `{time}` oder `{hexpair}` im Dateiname-Schema) der Name der echten Notiz weichen ab.

Ein Ordner, der keine Notiz aufnehmen kann, wird abgelehnt, geschrieben wird nichts:

```text
$ obsidian yijing-oracle:cast-note format=json
{"ok":false,"error":{"code":"refused","message":"the readings folder of the settings cannot take a note: \"Archive/Far reading.md\" is a file","hint":"Change the readings folder in the settings of the plugin."}, …}
```

- **Außer der Datei in `paths`** legt `cast-note` den Reading-Ordner an, wenn er fehlt. Ein belegter Name wird nummeriert; keine Notiz wird überschrieben, und die Notiz wird nicht geöffnet, egal was **Note nach Speichern öffnen** sagt. Ist das Plugin Filename Sanitizer installiert, trägt es einen Namen, den es ändert, in sein eigenes Protokoll ein.
- **Die Notiz** ist die, die der Befehl der Befehlspalette *Befragung in neue Note werfen* schreibt, mit deinen Einstellungen für Frontmatter, Callouts und Anmerkungen, hier auch mit Frage.
- **Nicht an der Kommandozeile:** Link an der Cursor-Stelle, KI-Deutung und Meditationsbild. Sie bleiben im Panel.

## Konfiguration

**Einstellungen → Yijing Oracle**, in neun Bereichen:

| Abschnitt | Was drinsteht |
|---|---|
| **Allgemein** | Sprache der Befragung (oder Obsidian folgen), Register (klassisch / geschlechtsneutral), Standard-Ausgabe (neue Notiz / an der Cursorposition). |
| **Reading-Notiz** | Nach dem Speichern öffnen, Wilhelms Fußnoten. |
| **Frontmatter** | An/aus samt umbenennbarem Schlüssel je Feld. |
| **Notiz-Layout (Callouts)** | Callout-Rahmen je Abschnitt und dessen Typ. |
| **KI-Deutung** | System-Prompt (mitgelieferte Vorlagen oder eigener, je Sprache) und wie das Denken in die Notiz kommt. |
| **Bildgenerierung** | Woher die Bilder kommen (das Plugin Local Image Generator) und das Stil-Suffix. Server, Größe und Negativ-Prompt stehen in dessen Einstellungen. Siehe die [Einrichtungsanleitung](https://github.com/johannes-kaindl/yijing-oracle/blob/main/docs/image-generation.md). |
| **Ablage** | Ordner für Befragungen, Dateinamen-Schema (`{date}` `{time}` `{hex}` `{resulting}` `{hexpair}` `{question}`). |
| **Darstellung** | Eintrag in der Statusleiste, Links in den Antworten. |
| **Verbindung** | Endpunkte (jede Zeile mit eigenem API-Schlüssel und Modell), Abschnitt **Anfrage** (Temperatur und Denkstufe je Modellfamilie). |

**Zu den Endpunkten:** eine Zeile nach der anderen hinzufügen — der **erste erreichbare gewinnt**, die Reihenfolge ist also die Priorität (**Diesen Endpunkt zuerst versuchen** schiebt eine Zeile nach oben). So deckt eine Konfiguration jedes Netz ab (localhost am Schreibtisch, LAN-IP unterwegs), ohne dass etwas umgestellt werden muss. Jede Zeile hat ihren eigenen Knopf **Verbindung prüfen** mit einem Ergebnis in Klartext sowie einen eigenen, optionalen API-Schlüssel und ein optionales Modell.

**Die Modellzeile** steht oben im Panel, über dem Fragefeld, in einer Zeile ohne Beschriftung: ein Dropdown mit dem Modell der Deutung („Automatisch“ überlässt es dem Endpunkt, „Anderer Endpunkt …“ öffnet mit dem LLM Endpoint Manager den Manager; ein langer Modellname wird gekürzt, der volle Name steht als Tooltip), ein Dropdown mit den Denkstufen, die das Modell anbietet, und ein Neu-laden-Knopf (auf dem Handy 44 × 44 px). Ein Modell, das du dort wählst, landet in der aktiven Endpunkt-Zeile, genau wie in den Einstellungen; mit dem LLM Endpoint Manager entscheidet er, welcher Endpunkt gilt, die Zeile bietet nur seine Modelle an. Während eine Deutung startet oder läuft, ist die Zeile gesperrt; Änderungen in den Einstellungen übernimmt sie ohne neuen Wurf.

**Zu den API-Schlüsseln:** der Schlüssel jeder Zeile liegt im Schlüsselbund von Obsidian (vom Betriebssystem verschlüsselt, je Gerät), nicht im Vault — er wird also nie mit den Notizen synchronisiert oder gesichert, und du trägst ihn je Zeile einmal pro Gerät ein. Für lokale Server bleibt er leer. Ein Schlüssel aus der Zeit vor 0.11 (einer für alle Zeilen) wird beim ersten Start in jede Zeile kopiert; der alte Schlüsselbund-Eintrag bleibt unangetastet. Ein Schlüssel gehört zu dem Server, für den er eingegeben wurde: Wechselt die Adresse einer Zeile auf einen anderen Host oder Port oder von `https` auf `http`, auch durch eine Einstellungsdatei von einem anderen Gerät, wird der Schlüssel zurückgehalten, und die Zeile bietet **Hier auch verwenden** an. Ist der LLM Endpoint Manager installiert, kommen Endpunkte und Schlüssel von dort.

**Modellprofile:** Mit einer Version des LLM Endpoint Managers, die Modellprofile kennt, nutzt die Deutung die Werte des Profils, das dem Modell zugeordnet ist (Temperatur, Sampling-Werte, Denkstufe, Kontextfenster, Antwortlänge). Deine eigenen Einstellungen unter **Anfrage** gehen vor, und der Abschnitt nennt das Profil, aus dem ein Wert stammt. Eine Denkstufe, die du für ein Modell wählst, dessen Profil eine setzt, wird für dieses Modell in `data.json` gespeichert (`request.thinkingByModel`).

<p><a href="https://raw.githubusercontent.com/johannes-kaindl/yijing-oracle/main/docs/images/settings.png"><img src="https://raw.githubusercontent.com/johannes-kaindl/yijing-oracle/main/docs/images/thumbs/settings.png" width="380" alt="Die Plugin-Einstellungen von oben nach unten: Allgemein, Notiz und Ablage, Notiz-Inhalt, KI-Deutung, Bildgenerierung"></a><br><sub>Die vollständige Einstellungsseite — zum Vergrößern klicken</sub></p>

## Funktionsweise

Drei Münzen je Linie (Verteilung 1:3:3:1), sechs Linien von unten nach oben aufgebaut, auf die King-Wen-Reihenfolge abgebildet. Wandellinien ergeben ein zweites, resultierendes Hexagramm. Das alles ist pure, getestete Logik (der Kern der App in obsidian-kit, `src/apps/yijing-oracle/core/`) mit einem Paritäts-Gate, das beweist, dass die King-Wen-Tabelle zu den mitgelieferten Daten passt — die vierte kanonische Kopie neben Web-App, Build-Skript und dem nativen OracleKit.

## Entwicklung

```bash
npm install
npm run dev      # esbuild watch → main.js
npm run gate     # lint + typecheck + test + check:pure + check:bundle
```

Der Code des Plugins liegt in obsidian-kit als App `yijing-oracle` und wird nach `src/vendor/kit-app/yijing-oracle/` vendort (`tools/kit-sync.json`); dieses Repo trägt `src/main.ts`, das Manifest, die erzeugte `styles.css` (`npm run styles`) und die Doku. Verhaltensänderungen gehen ins Kit, dort liegen auch die Unit-Tests; der Orakel-Kern importiert nie `obsidian` (erzwungen von `check:pure`).

## Dokumentation

- [Dokumentations-Index](https://github.com/johannes-kaindl/yijing-oracle/blob/main/docs/README.md) — alle Anleitungen an einem Ort (englisch).
- [Getting started](https://github.com/johannes-kaindl/yijing-oracle/blob/main/docs/getting-started.md) — von der Installation zur ersten gespeicherten Befragung (englisch).
- [Troubleshooting](https://github.com/johannes-kaindl/yijing-oracle/blob/main/docs/troubleshooting.md) — die genaue Meldung, ihre Ursache und die Abhilfe (englisch).

## Lizenz

Quellcode: **AGPL-3.0-or-later** (siehe [`LICENSE`](https://github.com/johannes-kaindl/yijing-oracle/blob/main/LICENSE)). Die deutschen Hexagramm-Texte sind Richard Wilhelms Übersetzung (gemeinfrei); die englischen Texte sind eine maschinelle Übersetzung des deutschen Wilhelm-Texts und stehen wie der Code unter AGPL-3.0-or-later. © 2026 Johannes Kaindl.
