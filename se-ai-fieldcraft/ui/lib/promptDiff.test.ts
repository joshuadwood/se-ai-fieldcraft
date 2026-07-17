import { describe, it, expect } from "vitest";
import { diffLines, diffSections, summarize } from "./promptDiff";

describe("diffLines", () => {
  it("marks added, deleted, and common lines via LCS", () => {
    const d = diffLines("a\nb\nc", "a\nB\nc\nd");
    expect(d).toEqual([
      { type: "same", text: "a" },
      { type: "del", text: "b" },
      { type: "add", text: "B" },
      { type: "same", text: "c" },
      { type: "add", text: "d" },
    ]);
  });

  it("treats an empty previous as all-added", () => {
    expect(diffLines("", "x\ny")).toEqual([
      { type: "add", text: "x" },
      { type: "add", text: "y" },
    ]);
  });

  it("returns all-same for identical text", () => {
    expect(diffLines("x\ny", "x\ny").every((l) => l.type === "same")).toBe(true);
  });
});

describe("diffSections", () => {
  const s = (name: string, content: string) => ({ id: name, name, content });

  it("classifies added, removed, changed, and unchanged sections", () => {
    const prev = [s("Goal", "old goal"), s("Tasks", "keep")];
    const next = [s("Goal", "new goal"), s("Tasks", "keep"), s("Guardrails", "be safe")];
    const diffs = diffSections(prev, next);
    const byName = Object.fromEntries(diffs.map((d) => [d.name, d.status]));
    expect(byName).toEqual({ Goal: "changed", Tasks: "unchanged", Guardrails: "added" });
  });

  it("reports sections present only in prev as removed, listed after next sections", () => {
    const prev = [s("Goal", "g"), s("Legacy", "gone")];
    const next = [s("Goal", "g")];
    const diffs = diffSections(prev, next);
    expect(diffs.map((d) => `${d.name}:${d.status}`)).toEqual(["Goal:unchanged", "Legacy:removed"]);
  });

  it("summarize counts each change type", () => {
    const prev = [s("A", "1"), s("B", "2"), s("C", "3")];
    const next = [s("A", "1x"), s("D", "4")]; // A changed, D added, B & C removed
    expect(summarize(diffSections(prev, next))).toEqual({ added: 1, removed: 2, changed: 1 });
  });
});
