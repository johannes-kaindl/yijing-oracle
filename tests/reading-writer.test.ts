// writeReading legt die Reading-Note über Kit `createNote` an (Welle 39): ein belegter Name wird nummeriert,
// zwei gleichzeitige Würfe mit demselben Namen überschreiben einander nicht. Die Gegenstelle ist ein Vault-Stub,
// der sich wie Obsidian 1.15 verhält: `vault.create` wirft bei zwei gleichzeitigen Aufrufen mit demselben Pfad
// nicht, der zweite überschreibt den ersten (gemessen im Kit-Pilot `auswahl-notiz`, K3).
import { describe, expect, it } from "vitest";
import { TFile } from "obsidian";
import { writeReading, type WriteInput } from "../src/obsidian/reading-writer";
import { DEFAULT_SETTINGS, type PluginSettings } from "../src/core/settings";

function fakeApp() {
  const files = new Map<string, string>();
  const dirs = new Set<string>([""]);
  const tick = () => new Promise<void>((r) => setTimeout(r, 1));
  const vault = {
    getAbstractFileByPath: (p: string) => (files.has(p) ? Object.assign(new TFile(), { path: p }) : null),
    adapter: {
      exists: async (p: string) => { await tick(); return files.has(p) || dirs.has(p); },
      mkdir: async (p: string) => { await tick(); dirs.add(p); },
    },
    createFolder: async (p: string) => { await tick(); dirs.add(p); }, // nur der Alt-Code rief es; für die Gegenprobe da
    create: async (p: string, content: string) => {
      await tick();
      files.set(p, content); // wie Obsidian: kein Wurf, überschreibt still
      return Object.assign(new TFile(), { path: p, basename: p.split("/").pop()!.replace(/\.md$/, "") });
    },
  };
  return { app: { vault } as never, files, dirs };
}

function input(body: string): WriteInput {
  return {
    rendered: { frontmatter: "", body } as never,
    date: "2026-12-01T15:44",
    question: "",
    hexNumber: 3,
    resultingNumber: null,
    lang: "de",
    interpretation: null,
    thinkingInNote: "none",
  };
}

const settings: PluginSettings = { ...DEFAULT_SETTINGS, readingsFolder: "Yijing/Readings" };

describe("writeReading legt die Note über createNote an", () => {
  it("legt den Ordner an und schreibt unter dem Namen aus der Vorlage", async () => {
    const f = fakeApp();
    const r = await writeReading(f.app, input("eins"), "note", settings);
    expect(r.file?.path).toBe("Yijing/Readings/2026-12-01 1544 Yijing H3.md");
    expect(f.dirs.has("Yijing/Readings")).toBe(true);
    expect(f.files.get("Yijing/Readings/2026-12-01 1544 Yijing H3.md")).toBe("eins");
  });

  it("nummeriert einen belegten Namen, statt ihn zu überschreiben", async () => {
    const f = fakeApp();
    await writeReading(f.app, input("eins"), "note", settings);
    const r = await writeReading(f.app, input("zwei"), "note", settings);
    expect(r.file?.path).toBe("Yijing/Readings/2026-12-01 1544 Yijing H3 2.md");
    expect(f.files.get("Yijing/Readings/2026-12-01 1544 Yijing H3.md")).toBe("eins");
  });

  it("zwei gleichzeitige Würfe mit demselben Namen ergeben zwei Notizen (Datenfix)", async () => {
    const f = fakeApp();
    const [a, b] = await Promise.all([
      writeReading(f.app, input("eins"), "note", settings),
      writeReading(f.app, input("zwei"), "note", settings),
    ]);
    expect(a.file?.path).not.toBe(b.file?.path);
    expect(f.files.size).toBe(2);
    expect([...f.files.values()].sort()).toEqual(["eins", "zwei"]);
  });
});
