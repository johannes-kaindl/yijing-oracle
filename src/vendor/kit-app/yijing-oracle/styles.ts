// vendored from obsidian-kit@0.172.0, src/apps/yijing-oracle/styles.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Die eigenen Regeln des Orakel-Panels (Welle 41, gehoben aus yijing-oracle@0.22.0 `styles.css`; nur Theme-Variablen, UI-STANDARD §3). Das Kit injiziert kein CSS: das Plugin erzeugt seine `styles.css`
 *  aus dieser Konstante und den `*_CSS`-Konstanten der vendorten Bausteine; sein Verdrahtungstest vergleicht beide. Reines Literal. */
export const YIJING_ORACLE_CSS = `/* Yijing Oracle — nur Obsidian-Theme-Variablen (UI-STANDARD: nativ-first, kein Hardcoded-Farbwert). */

.yijing-oracle {
  padding: var(--size-4-3);
}

.yijing-title {
  margin-top: 0;
}

/* Station 3: Frage und Wurf, mit Abstand zu Modellzeile und Hinweiszeile darüber. */
.yijing-controls {
  margin-top: var(--size-4-3);
}

.yijing-question {
  width: 100%;
  margin-bottom: var(--size-4-2);
}

.yijing-manual-rows {
  display: flex;
  flex-direction: column;
  gap: var(--size-4-1);
}

.yijing-manual-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--size-4-2);
}

.yijing-manual-row .dropdown {
  flex: 1 1 auto;
  min-width: 0;
  max-width: 16em;
}

/* Ohne Wurf gibt es nichts zu deuten: Hinweisfeld und Senden stehen erst mit Wurf. */
.yijing-oracle.is-uncast .okit-prompt-panel > .okit-prompt-panel-input,
.yijing-oracle.is-uncast .okit-prompt-panel > .okit-prompt-panel-actions {
  display: none;
}

.yijing-oracle .yijing-actions {
  display: flex;
  gap: var(--size-4-2);
  flex-wrap: wrap;
  margin: var(--size-4-2) 0;
}

/* ── Aktuelles Reading ─────────────────────────────────────────────────── */
/* Weissagung: eigener, einklappbarer Kasten. */
.yijing-reading {
  margin-top: var(--size-4-3);
  border: 1px solid var(--background-modifier-border);
  border-radius: var(--radius-m);
  padding: var(--size-4-2) var(--size-4-3);
}

.yijing-reading-summary {
  cursor: pointer;
  font-weight: var(--font-bold);
  font-size: 1.15em;
  list-style-position: outside;
}

/* Etwas Luft zwischen Summary und Klapp-Körper, wenn geöffnet. */
.yijing-reading[open] .yijing-figure-head {
  margin-top: var(--size-4-3);
}

.yijing-figure-head {
  display: flex;
  align-items: center;
  gap: var(--size-4-4);
  margin-bottom: var(--size-4-3);
}

/* Hexagramm-Figur: sechs Linien, oben = Linie 6. */
.yijing-figure {
  display: flex;
  flex-direction: column;
  gap: var(--size-2-3);
  width: 72px;
  flex: 0 0 auto;
}

.yijing-line {
  height: 8px;
  border-radius: 2px;
  color: var(--text-muted);
}

.yijing-line.is-yang {
  background: currentColor;
}

/* Yin: zwei Hälften mit Lücke in der Mitte. */
.yijing-line.is-yin {
  background: linear-gradient(
    to right,
    currentColor 0 42%,
    transparent 42% 58%,
    currentColor 58% 100%
  );
}

/* Wandelnde Linie hervorheben. */
.yijing-line.is-changing {
  color: var(--interactive-accent);
}

.yijing-glyph {
  font-size: 1.4em;
  font-weight: var(--font-bold);
}

.yijing-name {
  color: var(--text-muted);
  font-size: var(--font-ui-small);
}

.yijing-becomes {
  color: var(--text-accent);
  font-size: var(--font-ui-small);
  margin-top: var(--size-2-2);
}

/* Maßgeblich-nach-Tradition-Hinweis unter der Figur. */
.yijing-ruling {
  color: var(--text-muted);
  font-size: var(--font-ui-small);
  margin-bottom: var(--size-4-2);
}

.yijing-preview {
  font-size: var(--font-ui-small);
  /* Definite Deckelung → scrollt intern verlässlich (Desktop + Mobile), unabhängig
     von der View-Höhenkette. */
  max-height: 44vh;
  overflow-y: auto;
  border: 1px solid var(--background-modifier-border);
  border-radius: var(--radius-m);
  padding: var(--size-4-2) var(--size-4-3);
  background: var(--background-secondary);
}

/* ── History: eigener Klapp-Kasten ─────────────────────────────────────── */
.yijing-history {
  margin-top: var(--size-4-3);
  border: 1px solid var(--background-modifier-border);
  border-radius: var(--radius-m);
  padding: var(--size-4-2) var(--size-4-3);
}

/* Gemeinsamer Summary-Stil aller Klapp-Kästen (Deutung, History). */
.yijing-box-summary {
  cursor: pointer;
  font-weight: var(--font-bold);
  font-size: 1.05em;
}

.yijing-history-list {
  list-style: none;
  padding: 0;
  margin: 0;
}

.yijing-history-list li {
  margin: var(--size-2-2) 0;
}

.yijing-history-link {
  cursor: pointer;
  color: var(--text-normal);
  text-decoration: none;
}

.yijing-history-link:hover {
  color: var(--text-accent);
  text-decoration: underline;
}
.yijing-history-link:focus-visible { outline: 2px solid var(--interactive-accent); outline-offset: -2px; }

.yijing-empty {
  color: var(--text-muted);
  font-size: var(--font-ui-small);
}

/* ── KI-Deutung: eigener Kasten (natürliche Höhe, Body intern gedeckelt) ──── */
.yijing-interpretation {
  margin-top: var(--size-4-3);
  border: 1px solid var(--background-modifier-border);
  border-radius: var(--radius-m);
  padding: var(--size-4-2) var(--size-4-3);
}

.yijing-interpretation[open] .yijing-interpretation-inner {
  margin-top: var(--size-2-3);
}

.yijing-interpretation-body {
  user-select: text;
  margin: var(--size-2-3) 0;
  max-height: 44vh;
  overflow-y: auto;
}
/* Ein gekappter Link der fertigen Deutung (der Wächter hat das href entfernt, Klasse und Pfeil-Icon blieben) sieht aus wie Text. Dieselben zwei Regeln wie in STREAM_AREA_CSS
   (obsidian-kit 0.72.0), die dort nur unter .okit-stream-body greifen; die fertige Deutung steht in .yijing-interpretation-body, und das Kit lässt Wirte ohne .okit-stream-body die Regel kopieren. */
.yijing-interpretation-body a:not([href]) { color: inherit; text-decoration: none; cursor: inherit; }
.yijing-interpretation-body a.external-link:not([href]) { background-image: none; padding-right: 0; }

/* ── Bildmeditation ─────────────────────────────────────────────── */
.yijing-artwork-inner {
  padding: 0.25em 0;
}
.yijing-artwork-img {
  max-width: 100%;
  border-radius: var(--radius-m);
  display: block;
}
.yijing-artwork-scene {
  color: var(--text-muted);
  font-style: italic;
  font-size: var(--font-ui-smaller);
  margin-top: 0.35em;
}
`;
