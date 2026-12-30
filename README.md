# Yijing Oracle

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](https://github.com/johannes-kaindl/yijing-oracle/blob/main/LICENSE) [![Docs: CC BY-SA 4.0](https://img.shields.io/badge/docs-CC%20BY--SA%204.0-lightgrey.svg)](https://github.com/johannes-kaindl/yijing-oracle/blob/main/LICENSE-DOCS) [![Release](https://img.shields.io/github/v/release/johannes-kaindl/yijing-oracle?label=release)](https://github.com/johannes-kaindl/yijing-oracle/releases) ![Platform](https://img.shields.io/badge/platform-Obsidian%201.16.2%2B%20·%20desktop%20%26%20mobile-7c3aed)

> 🇬🇧 English · [🇩🇪 Deutsch](https://github.com/johannes-kaindl/yijing-oracle/blob/main/README.de.md)

Cast the *I Ching* (Yijing) inside Obsidian. A three-coin oracle with the classic Richard Wilhelm hexagram texts — and you can save every reading as a **vault note**: searchable, linkable, part of your thinking. Local-first, no account; casting needs no network.

> Native Obsidian re-implementation of the oracle core from the [Yijing web/app project](https://git.jkaindl.de/jkaindl/Yijing). Not a port of the whole thing — a focused plugin where the vault is the oracle journal.

<p align="center"><img src="https://raw.githubusercontent.com/johannes-kaindl/yijing-oracle/main/docs/images/hero-clip.webp" width="800" alt="A question is typed, the coins are cast, the reading with its moving line appears, and Save turns it into a note."></p>

<p align="center">Ask a question, cast the coins, and save the reading as a note.</p>

## Features

- **Sidebar panel** — ask a question (or don't), cast the coins (or enter six throws of your own), see the hexagram figure, changing lines and the resulting hexagram, then save.
- **Readings as notes** — each cast you save becomes a Markdown note with frontmatter (`hexagram`, `changing_lines`, `resulting`, `question`, …) in a folder of your choice, or inserted at the cursor of the current note.
- **Bilingual DE + EN** — hexagram texts and UI in German or English; follows your Obsidian language or a fixed setting.
- **Register** — classic (Wilhelm) or gender-neutral phrasing.
- **Two direct commands** — *Cast into a new note* and *Cast at the cursor* — plus the panel.
- **AI interpretation (optional)** — stream a reading interpretation from an OpenAI-compatible LLM server: by default one on your own computer (`http://127.0.0.1:1234`, e.g. LM Studio), or any endpoint you enter, hosted services included. System prompt, endpoints and reasoning display are configurable. Your reading is sent only when you press **Interpret with AI**.
- **Meditation image (optional)** — generate one image per reading from the hexagram's curated motif, through the Local Image Generator plugin (where the image is computed is set in that plugin). Panel preview + note embed. Appears once that plugin is installed — see [docs/image-generation.md](https://github.com/johannes-kaindl/yijing-oracle/blob/main/docs/image-generation.md) for setup.

## Requirements

- **Obsidian 1.16.2+** (desktop or mobile).
- Nothing else for the oracle itself — the hexagram data is bundled, and casting works fully offline.
- **Optional, for AI interpretation:** an OpenAI-compatible server, local (e.g. [LM Studio](https://lmstudio.ai) or [Ollama](https://ollama.com)) or hosted with an API key. Endpoint and model (one per endpoint row) are set in the plugin settings. CORS on the server is optional on the desktop and for a server without an API key: Obsidian's renderer sends `Origin: app://obsidian.md`, and most local servers reject that by default. The plugin then repeats the request without streaming, so the interpretation arrives in one piece instead of word by word. To get the live stream, enable CORS (LM Studio: `lms server start --cors`). On a phone or tablet, a server that needs an API key must allow CORS, otherwise no interpretation arrives.
- **Optional, for meditation images:** the Local Image Generator plugin (it brings the image backend: built-in engine, Draw Things, A1111, ComfyUI, …). Without it there are no images. See the [setup guide](https://github.com/johannes-kaindl/yijing-oracle/blob/main/docs/image-generation.md).

**What leaves your computer.** Casting and reading send nothing. With the default endpoint the interpretation stays on your computer. If you enter another endpoint (a machine in your network or a hosted service), your question, the reading texts and the system prompt go there when you press **Interpret with AI**, together with the API key of that row. Opening the panel asks the endpoint for its model list. The meditation image stays off until Local Image Generator is installed, and goes wherever that plugin's backend is. With LLM Endpoint Manager installed, the interpretation uses its endpoint: if you chose one and it is switched off, deleted or missing its key, nothing is sent and the panel says why.

## Install

### Community plugins (recommended)

Search for **Yijing Oracle** in **Settings → Community plugins → Browse**, then click **Install** and **Enable**.

### Manual

Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/johannes-kaindl/yijing-oracle/releases) and place them in `<vault>/.obsidian/plugins/yijing-oracle/`, then enable the plugin under **Settings → Community plugins**.

### From source

```bash
git clone https://git.jkaindl.de/jkaindl/yijing-oracle
cd yijing-oracle
npm install
npm run build   # produces main.js
```

Then copy `main.js`, `manifest.json` and `styles.css` into `<vault>/.obsidian/plugins/yijing-oracle/` and reload Obsidian.

## Usage

Open the panel via the **sparkles** ribbon icon or the *Open sidebar* command. Type a question (optional) and hit **Cast the coins** — you get the hexagram figure, its changing lines and the resulting hexagram.

From there:

- **Save** and **Insert** at the bottom of the panel write the reading as a note; **Insert** also puts a link at your cursor. Which of the two comes first follows the *Default output* setting. Once the note exists, **Save** updates it in place; the previous version is kept and the command *Versions of this file* brings it back.
- **Interpret with AI** streams an interpretation into the panel, if an LLM endpoint is configured; **Cancel** stops it. Each cast and each interpretation is a round you can switch between: write what should change into the field above the button and interpret again. **Generate image** does the same for the meditation image. When you save, the interpretation is written into the note with remote images (including reference-style ones), Mermaid diagrams that would load remote images, and dataview/dataviewjs/js-engine blocks defused (shown as plain text), so opening the note does not load anything from the web.
- You may close the panel while an interpretation runs: it keeps running, the status bar says so (setting **Status bar**), and a click brings the result back. Nothing is written until you save.
- **Your own throws.** If you prefer to throw the coins yourself, open **Enter your own throws** under the cast button, choose the result of each of the six throws (heads counts 3, tails 2; the first throw is the bottom line) and press **Use these throws**. The reading and the note are the same as after a random cast.
- **New question** casts again with what is in the question field. If the current reading has an unsaved interpretation or image, the panel asks first; **Discard** drops the current rounds.
- Past readings are listed below the panel — clicking one **reconstructs the cast** from its frontmatter.

<p><a href="https://raw.githubusercontent.com/johannes-kaindl/yijing-oracle/main/docs/images/panel.png"><img src="https://raw.githubusercontent.com/johannes-kaindl/yijing-oracle/main/docs/images/thumbs/panel.png" width="380" alt="The oracle panel: question field, cast button, the hexagram as six lines, and the reading preview"></a><br><sub>The panel after a cast — click to enlarge</sub></p>

<img src="https://raw.githubusercontent.com/johannes-kaindl/yijing-oracle/main/docs/images/reading-note.png" width="600" alt="A saved reading as a note: the question, the primary hexagram with its trigrams, judgment and image, the changing line, and the resulting hexagram">
<br><sub>A saved cast becomes a note like this — searchable, linkable, yours.</sub>

Two commands skip the panel entirely and cast straight away:

| Command | What it does |
|---|---|
| *Cast a reading into a new note* | Casts and writes the note, no question. |
| *Cast a reading at the cursor* | Casts and inserts a link in the active note. |

### The two optional features

<table>
<tr>
<td><img src="https://raw.githubusercontent.com/johannes-kaindl/yijing-oracle/main/docs/images/interpretation.png" width="408" alt="The AI interpretation box in the panel with a finished reading interpretation and a collapsed reasoning trace"><br><sub>AI interpretation, streamed from a local model</sub></td>
<td><img src="https://raw.githubusercontent.com/johannes-kaindl/yijing-oracle/main/docs/images/artwork.png" width="408" alt="The meditation image box in the panel showing a generated image and the scene sentence below it"><br><sub>Meditation image, generated locally</sub></td>
</tr>
</table>

## Command line

The plugin adds commands to Obsidian's command line interface (it has to be switched on in Obsidian's general settings; the interface exists since Obsidian 1.12.2, and this plugin needs 1.16.2 anyway). They run as `obsidian <command>`, work against the running desktop app and answer in English. In a vault that is not the default vault, put `vault=<name>` **in front of** the command, otherwise the answer is `Error: Command … not found`. The exit code of the command line is 0 even when a command fails: a failure is a line starting with `Error:` on standard output, or `"ok": false` with `format=json`.

| Command | Parameters | What it does |
|---|---|---|
| `yijing-oracle:status` | | Lists the commands and the settings that decide what a cast writes |
| `yijing-oracle:cast` | `question=`, `lang=de\|en` | Casts a reading and prints it with its texts. Writes nothing, the panel stays as it is |
| `yijing-oracle:cast-note` | `question=`, `lang=de\|en`, `dry-run` | Casts a reading and saves it as a new note in the **Readings folder** of the settings |
| `yijing-oracle:readings` | `limit=` (default 30), `folder=` | Lists the saved reading notes, newest first |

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

A dry run and the real call (answers shortened to the fields that carry the result; here with the filename scheme set to `Reading {question}`):

```text
$ obsidian yijing-oracle:cast-note "question=Evening question" dry-run format=json
{"ok":true,"effect":"none","dry_run":true,"planned":{"effect":"created","paths":["Yijing/Fresh/Reading Evening question.md"]}, …}

$ obsidian yijing-oracle:cast-note "question=Evening question" format=json
{"ok":true,"effect":"created","paths":["Yijing/Fresh/Reading Evening question.md"],"data":{"question":"Evening question","hexagram":{"number":2,"name":"THE RECEPTIVE", …},"changing_lines":[4], …}}
```

A cast is random: `dry-run` casts too, and the real call casts again. It writes nothing and tells where a note would go; hexagram, content and (with `{time}` or `{hexpair}` in the filename scheme) the name of the real note differ.

A folder that cannot take a note is refused, and nothing is written:

```text
$ obsidian yijing-oracle:cast-note format=json
{"ok":false,"error":{"code":"refused","message":"the readings folder of the settings cannot take a note: \"Archive/Far reading.md\" is a file","hint":"Change the readings folder in the settings of the plugin."}, …}
```

- **Besides the file in `paths`**, `cast-note` creates the readings folder when it is missing. A taken name gets a number; no note is overwritten, and the note is not opened, whatever **Open note after saving** says. With the Filename Sanitizer plugin installed, a name it changes is entered in that plugin's own log.
- **The note** is the one the palette command *Cast a reading into a new note* writes, with your frontmatter, callout and footnote settings, here also with a question.
- **Not on the command line:** inserting a link at the cursor, the AI interpretation and the meditation image. They stay in the panel.

## Configuration

**Settings → Yijing Oracle**, grouped into nine sections:

| Section | What's in it |
|---|---|
| **General** | Reading language (or follow Obsidian), register (classic / gender-neutral), default output (new note / at cursor). |
| **Reading note** | Open after saving, Wilhelm's footnotes. |
| **Frontmatter** | On/off plus a renameable key per field. |
| **Note layout (callouts)** | Callout wrapping per section, and the callout type. |
| **AI interpretation** | System prompt (built-in templates or your own, one per language) and how the thinking is written into the note. |
| **Image generation** | Where the images come from (the Local Image Generator plugin) and the style suffix. Server, size and negative prompt are set in that plugin. See the [setup guide](https://github.com/johannes-kaindl/yijing-oracle/blob/main/docs/image-generation.md). |
| **Storage** | Readings folder, filename scheme (`{date}` `{time}` `{hex}` `{resulting}` `{hexpair}` `{question}`). |
| **Appearance** | Status bar entry, links in the answers. |
| **Connection** | Endpoints (each row with its own API key and model), the **Request** section (temperature and thinking level per model family). |

**On endpoints:** add them one row at a time — the **first reachable one wins**, so the order is the priority (**Try this endpoint first** moves a row up). That way one config covers every network (localhost at your desk, LAN IP on the go) without switching anything. Each row has its own **Test connection** button with a plain-language result, and its own optional API key and model.

**The model row** sits at the top of the panel, above the question field, in one line without a caption: a dropdown with the model used for the interpretation ("Automatic" lets the endpoint decide, "Other endpoint …" opens the LLM Endpoint Manager when it is installed; a long model name is shortened, the full name appears as a tooltip), a dropdown with the thinking levels the model offers, and a reload button (44 × 44 px on a phone). Choosing a model there writes it to the active endpoint row, exactly like the setting; with the LLM Endpoint Manager the manager decides which endpoint is used, and the row only offers its models. The row is locked while an interpretation starts or runs, and it follows changes you make in the settings without a new cast.

**On API keys:** each row's key is kept in Obsidian's keychain (OS-encrypted, per device), not in the vault — so it is never synced or backed up along with your notes, and you enter it once per row on each device. Leave it empty for local servers. A key you set up before 0.11 (one key for all rows) is copied into every row on the first start; the old keychain entry stays untouched. A key belongs to the server it was entered for: if the address of a row changes to another host or port, or from `https` to `http`, also through a settings file from another device, the key is held back and the row offers **Use it here too**. With the LLM Endpoint Manager installed, the endpoints and keys come from there instead.

**Model profiles:** with a version of the LLM Endpoint Manager that has model profiles, the interpretation uses the values of the profile assigned to the model (temperature, sampling values, thinking level, context window, answer length). Your own settings under **Request** come first, and the section names the profile a value comes from. A thinking level you pick for a model whose profile sets one is stored for that model in `data.json` (`request.thinkingByModel`).

<p><a href="https://raw.githubusercontent.com/johannes-kaindl/yijing-oracle/main/docs/images/settings.png"><img src="https://raw.githubusercontent.com/johannes-kaindl/yijing-oracle/main/docs/images/thumbs/settings.png" width="380" alt="The plugin settings from top to bottom: general, note and storage, note content, AI interpretation, image generation"></a><br><sub>The full settings page — click to enlarge</sub></p>

## How it works

Three coins per line (distribution 1:3:3:1), six lines built bottom-up, mapped to the King-Wen sequence. Changing lines yield a second, resulting hexagram. All of this is pure, tested logic (the app core in obsidian-kit, `src/apps/yijing-oracle/core/`) with a parity gate proving the King-Wen table matches the bundled data — the fourth canonical copy alongside the web app, build script and the native OracleKit.

## Development

```bash
npm install
npm run dev      # esbuild watch → main.js
npm run gate     # lint + typecheck + test + check:pure + check:bundle
```

The plugin's code lives in obsidian-kit as the app `yijing-oracle` and is vendored into `src/vendor/kit-app/yijing-oracle/` (`tools/kit-sync.json`); this repo keeps `src/main.ts`, the manifest, the generated `styles.css` (`npm run styles`) and the docs. Changes to behaviour go into the kit, where the unit tests live; the oracle core never imports `obsidian` (enforced by `check:pure`).

## Documentation

- [Documentation index](https://github.com/johannes-kaindl/yijing-oracle/blob/main/docs/README.md) — all guides in one place.
- [Getting started](https://github.com/johannes-kaindl/yijing-oracle/blob/main/docs/getting-started.md) — from the install to your first saved reading.
- [Troubleshooting](https://github.com/johannes-kaindl/yijing-oracle/blob/main/docs/troubleshooting.md) — the exact message, its cause and the fix.

## License

Source code: **AGPL-3.0-or-later** (see [`LICENSE`](https://github.com/johannes-kaindl/yijing-oracle/blob/main/LICENSE)). The German hexagram texts are Richard Wilhelm’s translation (public domain); the English texts are a machine translation of Wilhelm’s German text, licensed AGPL-3.0-or-later like the code. © 2026 Johannes Kaindl.
