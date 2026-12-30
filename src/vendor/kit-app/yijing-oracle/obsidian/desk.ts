// vendored from obsidian-kit@0.172.0, src/apps/yijing-oracle/obsidian/desk.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Der Stand hinter dem Orakel-Fenster (Welle 42, Auftrags-Fenster Etappe 5): Wurf, Sitzung, Lauf und Schreibwege leben im Halter des Kits (`createPromptPanelHost`) und überstehen das Schließen
// der Ansicht. Die Ansicht (`./view`) zeichnet nur: Station 3 (Frage, Wurf) und Station 5 (Weissagung, Deutung, Bild); Abbrechen, Runden, Schnappschuss und Schließen trägt der Rahmen.
//
// Eine Runde ist ein ungespeicherter Stand: der Wurf selbst (damit er sich auch ohne Deutung speichern lässt), eine Deutung oder ein Meditationsbild zu einer schon gespeicherten Note. Nach dem
// Übernehmen hat die Sitzung keine Runde mehr, ihr Ziel ist die geschriebene Note; der Wurf bleibt sichtbar.
import { Notice, type App, type Plugin, type TFile, normalizePath } from "obsidian";
import { peekAttachmentFolderForNewNote, peekAttachmentPath } from "../../../kit-obsidian/attachment-path";
import { createPromptPanelHost, type PromptPanelHost } from "../../../kit-obsidian/prompt-panel-host";
import { type PromptPanelDeps, type PromptPanelWay } from "../../../kit-obsidian/prompt-panel";
import { type PromptPanelStrings } from "../../../kit-obsidian/prompt-panel-strings";
import { resolveAcceptStrings } from "../../../kit-obsidian/panel-accept-strings";
import { confirmAction } from "../../../kit-obsidian/confirm";
import { openPluginSettings } from "../../../kit-obsidian/plugin-settings";
import { statusBarEnabled } from "../../../kit-obsidian/status-bar-item";
import { obsidianWritePorts } from "../../../kit-obsidian/write-ports";
import { mainMarkdownView } from "../../../kit-obsidian/main-markdown-view";
import { openNote } from "../../../kit-obsidian/open-note";
import { readImageGenApi } from "../../../kit-obsidian/capability-apis";
import { type LlmConnection } from "../../../kit-obsidian/llm-connection";
import { isManagerErrorCode, managerErrorText, resolveLlmConnectionStrings } from "../../../kit-obsidian/llm-connection-strings";
import { readNoteText } from "../../../kit/note-edit";
import { parseFrontmatter } from "../../../kit/frontmatter";
import { imageGenErrorText } from "../../../kit/provider-error-texts";
import { type HostRunCall, type HostRunResult } from "../../../kit/panel-host";
import { type PanelSession, type Target } from "../../../kit/panel-session";
import { EMPTY_ROUNDS, pushRound } from "../../../kit/rounds";
import { effectivePrompt } from "../../../kit/prompt-override";
import { transportErrorSentence } from "../../../kit-obsidian/transport-error-texts";
import { getLang, t } from "../../../kit/i18n";
import { localIso } from "../../../kit/local-stamp";
import { onLevelFor, thinkingFor, withThinkingLevel } from "../../../kit/sampling-profiles";
import type { Line } from "../core/casting";
import { drawReading } from "../core/draw";
import { reconstructReading, type Reading } from "../core/reading";
import { renderReading, type RenderedReading } from "../core/render";
import { getHexagram, type Lang, type Register } from "../core/data";
import { type FieldId } from "../core/frontmatter";
import { buildInterpretationMessages } from "../core/prompt";
import { DEFAULT_SYSTEM_PROMPT } from "../core/llm-defaults";
import { effectiveModel } from "../core/llm-settings";
import { BrokenZoneError } from "../core/llm-insert";
import { insertArtwork } from "../core/artwork";
import { buildSdPrompt, composeImageRequest } from "../core/image-scene";
import { MODE } from "../core/request-settings";
import { type OutputMode, type PluginSettings } from "../core/settings";
import { artworkBlockFor, attachArtwork, insertReadingLink, linkPlace, readingNote, withInterpretation, type LinkPlace, type WriteInput } from "./reading-writer";
import { vaultDirname } from "../../../kit/vault-path";
import { createSignal } from "../../../kit/typed-emitter";

export interface OracleHost {
  settings: PluginSettings;
  resolveReadingLang(): Lang;
  /** Die LLM-Verbindung (Kit): Quelle, Modellliste, Anfrage-Parameter, Client, Sitzung. */
  llm: LlmConnection;
  /** Schreibt die Einstellungen (die Modellzeile speichert damit die Denkstufe). */
  saveSettings(): Promise<void>;
}

/** Eine Runde des Fensters: der ungespeicherte Wurf, ein ungespeichertes Bild oder eine Deutung. */
export interface OracleRound {
  kind: "cast" | "image" | "interpretation";
  answer: string;
  reasoning: string;
  model: string;
}

export interface CurrentCast {
  reading: Reading;
  rendered: RenderedReading;
  question: string;
  date: string;
  lang: Lang;
  /** Generiertes Meditationsbild (oder null): die Datei im Vault, die local-image-generator geschrieben hat. `saved` heißt:
   *  die Reading-Note verweist darauf — dann gehört die Datei der Note und wird nie weggeräumt. `orphaned`: diese Note wurde
   *  gelöscht; die nächste neue Note bettet das Bild wieder ein. */
  artwork: { path: string; scene: string; saved: boolean; orphaned?: boolean } | null;
  imageBusy: boolean;
  /** Von Hand geworfen: die Würfe gibt es nur einmal, also wird vor dem Ersetzen gefragt. */
  manual?: boolean;
  /** Bereits gespeicherte Note zu diesem Wurf (null → noch nicht gespeichert). */
  file: TFile | null;
  /** Die zuletzt geschriebene Deutung: sie bleibt nach dem Übernehmen sichtbar. */
  saved: OracleRound | null;
}

export interface OracleSession extends PanelSession<OracleRound> {
  cast: CurrentCast | null;
}

type SavedCast = CurrentCast & { file: TFile };

const plainRound = (kind: "cast" | "image"): OracleRound => ({ kind, answer: "", reasoning: "", model: "" });
const emptySession = (): OracleSession => ({ target: { kind: "new" }, rounds: EMPTY_ROUNDS, cast: null });
const fileTarget = (file: TFile): Target => ({ kind: "file", path: file.path, label: file.basename });
const savedSession = (cast: SavedCast): OracleSession => ({ target: fileTarget(cast.file), rounds: EMPTY_ROUNDS, cast });
const isSaved = (cast: CurrentCast | null): cast is SavedCast => cast !== null && cast.file !== null;

/** Hat die Sitzung etwas, das beim Ersetzen des Wurfs verloren ginge? Ein bloßer Wurf zählt nicht (neu werfen ist frei). */
export function hasUnsavedWork(s: OracleSession): boolean {
  return (s.cast?.manual === true && s.cast.file === null) || s.rounds.rounds.some((r) => r.kind !== "cast") || (s.cast?.artwork != null && !s.cast.artwork.saved);
}

/** Die Texte, die Rahmen und Halter von diesem Plugin bekommen; alles andere bleibt beim Kit. */
export function oraclePanelStrings(): Partial<PromptPanelStrings> {
  return {
    targetNew: t("view.targetNew"),
    targetEdit: (label) => t("view.targetFile", label),
    targetKept: (label) => t("view.targetKept", label),
    modelLabel: t("view.modelLabel"),
    create: t("view.interpret"),
    refine: t("view.interpret"),
    reasoning: t("view.reasoningHead"),
    previewBase: t("view.savedState"),
    thinkingOff: t("chat.think.off"),
    thinkingOn: (level) => t("chat.think.on", level),
    thinkingPicker: t("request.thinkingLevel"),
  };
}

export interface OracleDeskOptions {
  plugin: Plugin;
  host: OracleHost;
  /** Öffnet das Panel (Klick auf den Eintrag der Statusleiste). */
  open(): void;
  /** Rückfrage vor dem Ersetzen ungespeicherter Ergebnisse; Standard: `confirmAction` des Kits. */
  confirm?(message: string): Promise<boolean>;
}

export class OracleDesk {
  readonly panelHost: PromptPanelHost<OracleSession>;
  /** Der Inhalt des Fragefelds (überlebt Neuzeichnen und Schließen). */
  question = "";
  /** Die Sitzung, die das nächste `fresh` des Halters liefert (neuer Wurf, Verlauf, gelungenes Übernehmen). */
  private next: OracleSession | null = null;
  /** Was nach einem gelungenen Übernehmen noch geschieht (Meldung, Öffnen, Link). */
  private after: (() => Promise<void>) | null = null;
  /** Wohin „Einfügen“ den Link setzt: die Notiz, die beim Klick offen war. */
  private place: LinkPlace | null = null;
  /** Erfüllt, sobald kein Übernehmen mehr schreibt. Ein Bild, das mitten im Schreiben fertig wird, wartet darauf: sonst ginge seine Runde verloren und das gerade eingebettete ältere Bild in den Papierkorb. */
  private writing: Promise<void> = Promise.resolve();
  private readonly changes = createSignal({ onListenerError: (e) => { console.warn("yijing-oracle: listener failed", e); } });
  /** Würfe, deren Note gelöscht wurde, solange das Fenster sie noch als gespeichert führt (während eines Laufs). */
  private readonly lost = new WeakSet<CurrentCast>();

  constructor(private readonly o: OracleDeskOptions) {
    const inner = createPromptPanelHost<OracleSession>(
      {
        plugin: o.plugin,
        name: t("view.title"),
        open: () => { o.open(); },
        statusBar: () => statusBarEnabled(o.host.settings.showStatusBar),
        unapplied: (s) => (hasUnsavedWork(s) ? 1 : 0),
        lang: this.uiLang(),
        strings: oraclePanelStrings(),
        fresh: (target) => this.fresh(target),
        run: (call) => this.run(call),
        model: () => o.host.llm.source().model,
      },
      emptySession(),
    );
    this.panelHost = {
      ...inner,
      accept: async (write) => {
        const place = linkPlace(this.app);
        let done: () => void = () => {};
        const mine = new Promise<void>((resolve) => { done = resolve; });
        this.writing = Promise.all([this.writing, mine]).then(() => undefined);
        try {
          const out = await inner.accept(async (s) => {
            this.forget();
            this.place = place;
            const result = await write(s);
            if (!result.ok) this.forget();
            return result;
          });
          if (out?.ok) {
            const after = this.after;
            this.after = null;
            await after?.();
            this.changed();
          }
          return out;
        } finally {
          done();
        }
      },
    };
  }

  private get app(): App {
    return this.o.plugin.app;
  }

  private get settings(): PluginSettings {
    return this.o.host.settings;
  }

  private uiLang(): "en" | "de" {
    return getLang() === "de" ? "de" : "en";
  }

  private forget(): void {
    this.next = null;
    this.after = null;
  }

  session(): OracleSession {
    return this.panelHost.session();
  }

  /** Meldet Änderungen am Wurf, die der Halter nicht selbst meldet (Bild in Arbeit, nach dem Schreiben). */
  onChange(listener: () => void): () => void {
    return this.changes.on(listener);
  }

  private changed(): void {
    this.changes.emit();
  }

  /** Was Rahmen und Schreibwege vom Plugin brauchen. */
  panelDeps(): PromptPanelDeps {
    const host = this.o.host;
    return {
      app: this.app,
      lang: this.uiLang(),
      llm: host.llm,
      thinking: {
        family: () => host.llm.source().family,
        backend: () => host.llm.source().backend,
        current: () => thinkingFor(host.settings.request, MODE, host.llm.thinkingContext()),
        onLevel: () => onLevelFor(host.settings.request, MODE),
        setLevel: async (level) => {
          host.settings.request = withThinkingLevel(host.settings.request, MODE, level, host.llm.thinkingContext());
          await host.saveSettings();
        },
        // Pflichtfeld des Kit-Typs, ohne Wirkung: die Zeile zeigt die Stufen immer als Dropdown. Der gespeicherte Schalter `levelPickerInChat` steuert nichts mehr (Kit 0.76.0).
        levelPicker: () => false,
      },
      readTargetText: (target) => (target.kind === "file" ? readNoteText(obsidianWritePorts(this.app), target.path).catch(() => null) : Promise.resolve(null)),
      openSettings: () => { this.openSettings(); },
      pluginId: this.o.plugin.manifest.id,
      accept: {
        app: this.app,
        ports: obsidianWritePorts(this.app),
        lastEditor: () => mainMarkdownView(this.app)?.view ?? null,
        strings: resolveAcceptStrings({ lang: this.uiLang() }),
        readingMode: "refuse",
      },
      strings: oraclePanelStrings(),
    };
  }

  private openSettings(): void {
    openPluginSettings(this.app, this.o.plugin.manifest.id);
  }

  // ── Wurf, Verlauf ──────────────────────────────────────────────────────────

  /** `lines`: von Hand geworfene Linien (unterste zuerst); ohne sie wirft das Plugin. */
  async cast(lines?: Line[]): Promise<void> {
    if (this.panelHost.busy() || !(await this.mayReplace())) return;
    const draw = drawReading(this.settings, {
      lang: this.o.host.resolveReadingLang(),
      question: this.question.trim(),
      date: localIso(new Date(), { seconds: false }),
      ...(lines ? { lines } : {}),
    });
    // Frage ist im Wurf erfasst → Feld leeren, damit kein alter Text stehen bleibt.
    this.question = "";
    const cast: CurrentCast = { ...draw, ...(lines ? { manual: true } : {}), artwork: null, imageBusy: false, file: null, saved: null };
    this.replace({ target: { kind: "new" }, rounds: pushRound(EMPTY_ROUNDS, plainRound("cast")), cast });
  }

  /** Verlauf: den Wurf aus dem Frontmatter der Note ins Fenster holen. `false`: nichts ersetzt. */
  async restore(file: TFile): Promise<boolean> {
    const restored = this.restoreFromNote(file);
    if (!restored || this.panelHost.busy() || !(await this.mayReplace())) return false;
    this.question = restored.question;
    this.replace(savedSession(restored));
    return true;
  }

  private async mayReplace(): Promise<boolean> {
    if (!hasUnsavedWork(this.session())) return true;
    const message = t("confirm.replace");
    if (this.o.confirm) return this.o.confirm(message);
    return confirmAction(this.app, { message, confirmLabel: t("confirm.discard"), cancelLabel: t("confirm.keep"), warning: true });
  }

  private replace(next: OracleSession): void {
    this.next = next;
    if (!this.panelHost.startNew()) this.next = null;
    this.changed();
  }

  /** `fresh` des Halters: „Neu“ und „Verwerfen“ räumen ungespeicherte Bilder weg; „Verwerfen“ an einer gespeicherten Note behält den Wurf. */
  private fresh(target: Target): OracleSession {
    // Der Halter ruft `fresh` erst nach seinem Bau (die Startsitzung kommt als zweites Argument): `session()` ist hier die alte Sitzung.
    const old = this.session().cast;
    const carried = this.next;
    this.next = null;
    if (carried !== null) {
      if (old && old !== carried.cast) this.dropArtwork(old);
      return carried;
    }
    const keep = target.kind === "file" && isSaved(old) && old.file.path === target.path ? old : null;
    if (old) this.dropArtwork(old);
    return keep ? savedSession(keep) : emptySession();
  }

  /** Ein noch nicht in eine Note übernommenes Bild ist Wegwerfware: weg damit. Ein gespeichertes gehört der Note und bleibt. */
  private dropArtwork(c: CurrentCast): void {
    const a = c.artwork;
    if (!a || a.saved) return;
    c.artwork = null;
    this.trash(a.path);
  }

  private trash(path: string): void {
    const f = this.app.vault.getFileByPath(path);
    if (f) void this.app.fileManager.trashFile(f).catch((e: unknown) => { console.error("[yijing-oracle]", e); });
  }

  // ── Gelöschte Note ─────────────────────────────────────────────────────────

  /** Eine Datei oder ein Ordner wurde gelöscht. */
  noteDeleted(path: string): void {
    const cast = this.session().cast;
    if (!isSaved(cast) || (cast.file.path !== path && !cast.file.path.startsWith(`${path}/`))) return;
    this.lost.add(cast);
    this.checkTarget();
  }

  /** Führt die Sitzung eine Note, die es nicht mehr gibt, wird der Wurf wieder ungespeichert: gespeicherte Deutung und eingebettetes Bild gehen in die neue Note mit.
   *  Im Lauf wirkungslos; die Ansicht ruft es am Ende des Laufs und beim Öffnen. */
  checkTarget(): void {
    const s = this.session();
    const cast = s.cast;
    if (!isSaved(cast) || this.panelHost.busy()) return;
    if (!this.lost.has(cast) && this.app.vault.getFileByPath(cast.file.path)) return;
    this.lost.delete(cast);
    const name = cast.file.basename;
    const carried = cast.saved;
    Object.assign(cast, { file: null, saved: null });
    if (cast.artwork?.saved) cast.artwork.orphaned = true;
    let rounds = s.rounds;
    if (carried && !rounds.rounds.some((r) => r.kind === "interpretation")) rounds = pushRound(rounds, carried);
    if (rounds.rounds.length === 0) rounds = pushRound(rounds, plainRound("cast"));
    this.panelHost.setSession({ target: { kind: "new" }, rounds, cast });
    // Die Statuszeile nennt sonst weiter den Erfolg an der Datei, die es nicht mehr gibt; was geschah, sagt die Meldung.
    this.panelHost.setStatus("idle", "");
    new Notice(t("notice.noteGone", name));
    this.changed();
  }

  // ── Deutung ────────────────────────────────────────────────────────────────

  private async run(call: HostRunCall<OracleSession>): Promise<HostRunResult<OracleSession>> {
    const cast = call.session.cast;
    if (!cast) return { ok: false, kind: "error", message: t("notice.castFirst") };
    call.io.start();
    const connection = this.o.host.llm;
    // Die Verbindung löst Quelle (Manager zuerst, sonst die lokale Liste), Familie, Backend und Sampling-Profil selbst auf.
    // `force`: die Verbindung merkt sich auch eine FEHLGESCHLAGENE Auflösung; geprüft wird bei jedem Lauf.
    const resolved = await connection.resolve({ force: true });
    if (call.signal.aborted) return { ok: false, kind: "aborted" };
    // Scheiterte die ausdrückliche Wahl (abgeschaltet, gelöscht, Schlüssel fehlt), nennt die Meldung diesen Grund statt „kein Endpunkt“.
    const noEndpoint = ({ kind, reason }: { kind: string; reason?: string }): HostRunResult<OracleSession> => ({
      ok: false, kind: "no-endpoint",
      detail: reason === "insecure-key" || (kind === "manager" && reason !== undefined && isManagerErrorCode(reason) && reason !== "no-endpoint")
        ? managerErrorText(resolveLlmConnectionStrings({ lang: getLang() }), reason)
        : t(kind === "manager" ? "notice.noEndpointManaged" : "notice.noEndpoint"),
    });
    if (!resolved.config) return noEndpoint(resolved);

    // Modell: das aufgelöste gewinnt; ist keins gesetzt, das erste der Live-Liste. Lokal merkt es `setModel` in der aktiven Zeile; beim Manager entscheidet er.
    let model = resolved.model.trim();
    let fallbackModel: string | undefined;
    if (!model) {
      const listed = await connection.models();
      model = effectiveModel("", listed.models);
      if (model) {
        fallbackModel = model;
        if (resolved.kind !== "manager") await connection.setModel(model);
      }
    }
    if (call.signal.aborted) return { ok: false, kind: "aborted" };
    if (!model) return noEndpoint(resolved);

    const llm = this.settings.llm;
    const active = call.session.rounds.rounds[call.session.rounds.active];
    const previous = active?.kind === "interpretation" ? active.answer : cast.saved?.answer;
    const messages = buildInterpretationMessages({
      rendered: cast.rendered,
      question: cast.question,
      lang: cast.lang,
      systemPrompt: effectivePrompt(cast.lang === "de" ? llm.systemPromptDe : llm.systemPromptEn, DEFAULT_SYSTEM_PROMPT[cast.lang]),
      hint: call.instruction,
      ...(previous !== undefined ? { previous } : {}),
    });

    let reasoning = "";
    const res = await connection.complete({ messages }, {
      ...(fallbackModel !== undefined ? { model: fallbackModel } : {}),
      onToken: (tok) => { call.io.onToken(tok); },
      onReasoning: (tok) => { reasoning += tok; call.io.onReasoning(tok); },
      // Gemma schreibt sein Denken ohne Öffner in den Antworttext und meldet es erst mit `<channel|>`: bis dahin gesammelter Text ist Denken.
      onContentReset: () => { call.io.onContentReset(); },
      signal: call.signal,
    });
    if (!res.ok) {
      if (res.kind === "aborted") return { ok: false, kind: "aborted" };
      if (res.kind === "no-endpoint") return noEndpoint(res.source);
      console.error("[yijing-oracle]", res.kind, res.detail);
      // Der Servergrund (`detail`) steht hinter dem eigenen Satz, nicht an seiner Stelle.
      return { ok: false, kind: "error", message: `${t("notice.llmError")} ${transportErrorSentence(res.detail, getLang()) ?? res.detail}` };
    }
    if (!res.content.trim()) return { ok: false, kind: "error", message: t("notice.noInterpretation") };
    const round: OracleRound = { kind: "interpretation", answer: res.content, reasoning, model };
    return { ok: true, session: { ...call.session, rounds: pushRound(call.session.rounds, round) }, message: t("view.ready") };
  }

  // ── Schreibwege ────────────────────────────────────────────────────────────

  private inputOf(cast: CurrentCast, interpretation: OracleRound | null): WriteInput {
    return {
      rendered: cast.rendered,
      date: cast.date,
      question: cast.question,
      hexNumber: cast.reading.primaryNumber,
      resultingNumber: cast.reading.resultingNumber,
      lang: cast.lang,
      interpretation,
      thinkingInNote: this.settings.llm.thinkingInNote,
    };
  }

  /** Die Schreibwege der Sitzung: ohne Note „Speichern“ und „Einfügen“ (der erste folgt der Einstellung), mit Note „Speichern“ (idempotent an den Markern, mit Schnappschuss). */
  ways(s: OracleSession): PromptPanelWay<OracleSession>[] {
    const cast = s.cast;
    if (!cast) return [];
    const active = s.rounds.rounds[s.rounds.active];
    const interpretation = active?.kind === "interpretation" ? active : null;
    if (isSaved(cast)) {
      return [{
        id: "save",
        label: t("view.saveNote"),
        kind: () => "refine",
        target: () => fileTarget(cast.file),
        spec: { compute: (current) => this.update(current ?? "", cast, interpretation) },
      }];
    }
    const create = (id: OutputMode, label: string): PromptPanelWay<OracleSession> => ({
      id,
      label,
      kind: () => "create",
      where: "note",
      spec: {
        compute: () => ({ ok: true, text: cast.rendered.body }),
        newNote: () => ({ ...readingNote(this.inputOf(cast, interpretation), this.settings), origin: "foreign" }),
        caller: "yijing-oracle",
        onCreated: (path) => this.created(path, cast, interpretation, id),
      },
    });
    const note = create("note", t("view.saveNote"));
    const cursor = create("cursor", t("view.insertCursor"));
    return this.settings.defaultOutput === "cursor" ? [cursor, note] : [note, cursor];
  }

  private async created(path: string, cast: CurrentCast, interpretation: OracleRound | null, mode: OutputMode): Promise<void> {
    const file = this.app.vault.getFileByPath(path);
    if (!file) return;
    const saved: SavedCast = Object.assign(cast, { file });
    if (interpretation) saved.saved = interpretation;
    this.next = savedSession(saved);
    const artwork = saved.artwork;
    if (artwork && (!artwork.saved || artwork.orphaned) && (await attachArtwork(this.app, file, artwork, saved.lang, this.settings))) {
      artwork.saved = true;
      artwork.orphaned = false;
    }
    const { place } = this;
    this.after = async () => {
      this.settleArtwork();
      new Notice(t("notice.saved", file.basename));
      const inserted = mode === "cursor" && (await insertReadingLink(this.app, file, place));
      if (!inserted && this.settings.openAfterCreate) await openNote(this.app, file);
    };
  }

  /** Eine vorhandene Reading-Note idempotent an den Markern nachziehen. Alles oder nichts für die Deutung; ein fehlendes Bild verhindert das Speichern nicht. */
  private update(current: string, cast: SavedCast, interpretation: OracleRound | null): { ok: true; text: string } | { ok: false; problem: string } {
    // Steht im Frontmatter eine andere Hexagramm-Nummer, trägt der Pfad inzwischen eine andere Befragung: nichts schreiben.
    const found = parseFrontmatter(current).data[this.fmKey("hexagram")];
    if (found !== undefined && Number(found) !== cast.reading.primaryNumber) return { ok: false, problem: t("notice.otherReading", String(found), String(cast.reading.primaryNumber)) };
    let text: string;
    try {
      text = withInterpretation(current, this.inputOf(cast, interpretation));
    } catch (e) {
      if (!(e instanceof BrokenZoneError)) throw e;
      return { ok: false, problem: t(e.noticeKey, t("zone.deutung")) };
    }
    // `orphaned`: das Einbetten in die neue Note ist gescheitert, das Bild steht noch aus.
    const artwork = cast.artwork && (!cast.artwork.saved || cast.artwork.orphaned) ? cast.artwork : null;
    let withImage = false;
    if (artwork) {
      try {
        text = insertArtwork(text, artworkBlockFor(this.app, cast.file.path, artwork, cast.lang, this.settings));
        withImage = true;
      } catch (e) {
        new Notice(e instanceof BrokenZoneError ? t(e.noticeKey, t("zone.bild")) : t("notice.imageSaveError"));
        console.error("[yijing-oracle]", e);
      }
    }
    this.next = savedSession(cast);
    // Erst nach dem gelungenen Schreiben gelten die Merker.
    this.after = async () => {
      if (interpretation) cast.saved = interpretation;
      if (artwork && withImage) Object.assign(artwork, { saved: true, orphaned: false });
      // Die Vorschau stand schon neu, bevor die Merker galten: noch einmal zeichnen.
      this.panelHost.setSession({ ...this.session() });
      this.settleArtwork();
      new Notice(t("notice.saved", cast.file.basename));
      if (this.settings.openAfterCreate) await openNote(this.app, cast.file);
    };
    return { ok: true, text };
  }

  // ── Bildmeditation ─────────────────────────────────────────────────────────

  /** Ordner für das Bild: der Anhänge-Ordner, den Obsidian für eine Note im Lese-Ordner wählen würde (die Note gibt es noch nicht, das Bild entsteht vor ihr). */
  private async imageTargetFolder(): Promise<string> {
    const source = `${normalizePath(this.settings.readingsFolder)}/x.md`;
    // Die Note gibt es noch nicht: die App läse eine fehlende Quelle als Vault-Wurzel, `./x` und `./` landeten dann außerhalb des Lese-Ordners (gemessen an 1.15.1, Welle 48).
    // Der Kit-Aufruf nimmt den Ordner aus dem Pfad und legt nichts an (scheitert das Bild, bleibt kein leerer Anhänge-Ordner; den Ordner legt local-image-generator beim Schreiben an).
    const folder = peekAttachmentFolderForNewNote(this.app, source);
    if (folder !== null) return folder;
    // `null`: die Einstellung ist nicht lesbar, dann wie bisher die App fragen.
    const probe = (await peekAttachmentPath(this.app, "yijing-image.png", source))
      ?? (await this.app.fileManager.getAvailablePathForAttachment("yijing-image.png", source));
    return vaultDirname(probe);
  }

  /** Baut Szene und Prompt deterministisch aus dem Wurf und lässt das Bild von local-image-generator erzeugen. */
  async generateArtwork(): Promise<void> {
    const c = this.session().cast;
    if (!c || c.imageBusy) return;
    const api = readImageGenApi(this.app);
    if (api === null) {
      new Notice(t("notice.imageNoProvider"));
      return;
    }
    const register = this.settings.register;
    const primary = getHexagram(c.reading.primaryNumber, c.lang, register);
    const resulting = c.reading.resultingNumber !== null ? getHexagram(c.reading.resultingNumber, c.lang, register) : null;
    const { scene } = composeImageRequest({
      primaryMotif: primary.imageAssociation,
      resultingMotif: resulting?.imageAssociation ?? "",
      question: c.question,
      primaryNumber: c.reading.primaryNumber,
    });
    c.imageBusy = true;
    this.changed();
    try {
      const res = await api.generateImage(buildSdPrompt(scene, this.settings.image.styleSuffix), { targetFolder: await this.imageTargetFolder() });
      await this.writing;
      if (typeof res !== "string") {
        new Notice(imageGenErrorText(res, getLang()));
        console.error("[yijing-oracle]", res.error, res.message);
      } else if (this.session().cast !== c) {
        // Der Wurf ist inzwischen ein anderer: das Bild gehört niemandem mehr.
        this.trash(res);
      } else {
        this.dropArtwork(c);
        c.artwork = { path: res, scene, saved: false };
      }
    } catch (e) {
      // Der Vertrag wirft nicht; das hier fängt einen Anbieter, der es trotzdem tut.
      new Notice(t("notice.imageError", String((e as Error)?.message ?? e)));
      console.error("[yijing-oracle]", e);
    } finally {
      c.imageBusy = false;
      this.settleArtwork();
      this.changed();
    }
  }

  /** Ein Bild, das noch nicht in der gespeicherten Note steht (ungespeichert, oder das Einbetten ist gescheitert), braucht eine Runde, sonst gäbe es keinen Schreibweg. Im Lauf wirkungslos; die Ansicht ruft es am Ende des Laufs noch einmal. */
  settleArtwork(): void {
    const s = this.session();
    const a = s.cast?.artwork;
    if (s.rounds.rounds.length > 0 || !a || (a.saved && !a.orphaned)) return;
    this.panelHost.setSession({ ...s, rounds: pushRound(EMPTY_ROUNDS, plainRound("image")) });
  }

  // ── Wiederherstellen ───────────────────────────────────────────────────────

  /** Aktuell konfigurierter YAML-Key für ein Feld (Fallback: der Feld-Default-Name). */
  private fmKey(id: FieldId): string {
    return this.settings.frontmatterFields.find((field) => field.id === id)?.key ?? id;
  }

  /** Rekonstruiert einen Wurf aus dem Frontmatter — best-effort. null, wenn die Kern-Felder (Hexagramm-Nr) fehlen oder das Reading nicht baubar ist. */
  private restoreFromNote(f: TFile): SavedCast | null {
    const fm = this.app.metadataCache.getFileCache(f)?.frontmatter;
    if (!fm) return null;
    const read = (id: FieldId): unknown => fm[this.fmKey(id)] ?? fm[id];
    const hex = read("hexagram");
    if (typeof hex !== "number") return null;
    const rawChanging = read("changing_lines");
    const changing = Array.isArray(rawChanging) ? rawChanging.filter((x): x is number => typeof x === "number") : [];
    let reading: Reading;
    try {
      reading = reconstructReading(hex, changing);
    } catch {
      return null;
    }
    const langRaw = read("language");
    const lang: Lang = langRaw === "de" || langRaw === "en" ? langRaw : this.o.host.resolveReadingLang();
    const regRaw = read("register");
    const register: Register = regRaw === "classic" || regRaw === "neutral" ? regRaw : this.settings.register;
    const qRaw = read("question");
    const question = typeof qRaw === "string" ? qRaw : "";
    const dRaw = read("date");
    const date = typeof dRaw === "string" ? dRaw : "";
    const rendered = renderReading(reading, {
      lang,
      register,
      date,
      question,
      includeFrontmatter: this.settings.includeFrontmatter,
      frontmatterFields: this.settings.frontmatterFields,
      callouts: this.settings.callouts,
      includeNotes: this.settings.showNotes,
    });
    return { reading, rendered, question, date, lang, artwork: null, imageBusy: false, file: f, saved: null };
  }
}
