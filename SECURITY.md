# Security Policy

## Supported Versions

Security updates are provided for the most recently released version of Yijing Oracle. Older versions do not receive backported fixes; please update to the latest release.

## Reporting a Vulnerability

Please do **not** report security vulnerabilities through public issues. Report them privately by email to **code@jkaindl.de** (PGP-encrypted mail is welcome). You will receive a prompt acknowledgement and updates as the fix progresses.

## Data Handling / Scope

Casting, the texts and the diary work on your device, without an account and without telemetry. Only the optional AI parts send something:

- **What the interpretation sends, and when:** your question, the texts of the reading and the system prompt, when you press **Interpret with AI**. Opening the panel asks the endpoint for its model list.
- **Where it goes:** to the endpoint you chose. If it is not available, nothing is sent and no other endpoint steps in. On "automatic" the first available endpoint is used. With a server on your own machine everything stays there; with a hosted service your question goes to that service.
- **Keys.** An API key you enter in the plugin's own endpoint list is kept in the Obsidian keychain, not in `data.json`. A key is sent only over `https` or to your own machine; plain `http` to another device needs a switch on that endpoint. A key belongs to the server it was entered for on this device: if the address of a row changes to another server, also through a synced settings file, the key is not sent there until you enter it again or choose **Use it here too**.
- **The meditation image** is made by the Local Image Generator plugin, if it is installed. The image prompt goes where that plugin sends it.
- **A model answer is treated as untrusted.** Remote images are neutralised in the panel and in the saved note, so they do not load by themselves. Links that would trigger an Obsidian action and pictures from your vault are blocked in the panel unless you allow them in the settings. In a saved reading note, queries and commands of other plugins in that text stay text.
- **Writes to the vault:** the reading notes and the image, in the folders you set. An unsaved image that you discard goes to the trash.
- **Your questions are stored in plain text** in the notes you save. If your vault is synced, they go along.

If you have questions about the plugin's data handling beyond what is described here, the same private contact applies.
