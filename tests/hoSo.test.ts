import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FIGURES, MOODS, MOOD_ORDER } from "@/lib/hoSo/figures";
import { FIGURE_ORDER, HO_SO_START, TOTAL_FACTS, openCount, openFacts, shelfFigures, todayFact } from "@/lib/hoSo/schedule";

describe("Hồ sơ nhân vật content", () => {
  it("30 figures, 3 complete facts each, stable keys, a drawing each", () => {
    expect(FIGURES).toHaveLength(30);
    const keys = FIGURES.map((f) => f.key);
    expect(new Set(keys).size).toBe(30);
    for (const f of FIGURES) {
      expect(f.key).toMatch(/^[a-z][a-z0-9_]{1,47}$/);
      expect(f.name.trim()).not.toBe("");
      expect(f.role.trim()).not.toBe("");
      expect(f.facts).toHaveLength(3);
      for (const x of f.facts) {
        for (const s of [x.title, x.story, x.tip, x.source]) expect(s.trim().length, f.key).toBeGreaterThan(3);
        expect(MOOD_ORDER).toContain(x.mood);
        expect(x.story).not.toMatch(/\*/);
      }
      expect(existsSync(`public/ho-so/${f.key}.svg`), f.key).toBe(true);
    }
    expect(Object.keys(MOODS).sort()).toEqual([...MOOD_ORDER].sort());
  });

  it("drawings are plain SVG made for the app (no photos, no outside links, no scripts)", () => {
    for (const f of FIGURES) {
      const svg = readFileSync(`public/ho-so/${f.key}.svg`, "utf8");
      expect(svg.startsWith("<svg")).toBe(true);
      expect(svg).not.toMatch(/<script|<image|href=|https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
    }
  });

  it("names no child (public repo) and gives no orders", () => {
    const text = readFileSync("lib/hoSo/figures.ts", "utf8");
    expect(text).not.toMatch(/Nguyên|con phải|con nên/);
  });

  it("the parents' reading copy matches the pack", () => {
    const md = readFileSync("docs/ho-so/HO_SO_NHAN_VAT.md", "utf8");
    for (const f of FIGURES) for (const s of [f.name, f.role, ...f.facts.flatMap((x) => [x.title, x.story, x.tip, x.source])]) expect(md, s).toContain(s);
  });
});

describe("Hồ sơ nhân vật schedule", () => {
  it("every figure comes once; shelves take turns (never 3 in a row from one shelf)", () => {
    expect(new Set(FIGURE_ORDER.map((f) => f.key)).size).toBe(30);
    expect(TOTAL_FACTS).toBe(90);
    expect(FIGURE_ORDER.slice(0, 6).map((f) => f.key)).toEqual(["lincoln", "holmes", "epictetus", "edison", "conan_doyle", "marcus_aurelius"]);
    for (let i = 2; i < FIGURE_ORDER.length; i++) {
      const s = FIGURE_ORDER[i]!.shelf;
      expect(FIGURE_ORDER[i - 1]!.shelf === s && FIGURE_ORDER[i - 2]!.shelf === s, `at ${i}`).toBe(false);
    }
  });

  it("one new fact a day; days not looked at stay open; 90 at most", () => {
    expect(openCount("2026-12-01")).toBe(1);
    expect(openCount(HO_SO_START)).toBe(1);
    expect(todayFact(HO_SO_START)).toMatchObject({ index: 0, day: 1 });
    expect(todayFact(HO_SO_START).figure.key).toBe("lincoln");
    expect(todayFact("2026-12-19")).toMatchObject({ index: 2, day: 3 });
    expect(todayFact("2026-12-20").figure.key).toBe("holmes");
    expect(openFacts("2026-12-22")).toHaveLength(6);
    expect(openCount("2027-03-16")).toBe(90);
    expect(openCount("2027-12-01")).toBe(90);
    expect(openCount("not a day")).toBe(1);
  });

  it("the shelf shows each figure once with its open facts", () => {
    expect(shelfFigures(HO_SO_START)).toEqual([{ figure: FIGURE_ORDER[0], open: 1 }]);
    expect(shelfFigures("2026-12-20").map((x) => [x.figure.key, x.open])).toEqual([
      ["lincoln", 3],
      ["holmes", 1],
    ]);
    expect(shelfFigures("2027-12-01")).toHaveLength(30);
  });
});
