import { describe, it, expect } from "vitest";
import { computeSkillQuality } from "./skillQuality";
import type { Skill } from "./storage";

function skill(partial: Partial<Skill> & { id: string; name: string }): Skill {
  return {
    description: "",
    source: "Test",
    tags: [],
    tools: [],
    summary: "",
    bodyLineCount: 0,
    content: "",
    uploadedAt: "2026-01-01T00:00:00.000Z",
    ...partial,
  };
}

describe("computeSkillQuality", () => {
  it("scores a well-formed skill highly", () => {
    const s = skill({
      id: "1",
      name: "great-skill",
      description: "A thorough, specific description of exactly what this skill does and covers.",
      content: "USE FOR: deploying. DO NOT USE FOR: local dev.",
      context_triggers: ["deploy app", "ship release", "push to prod"],
      token_weight: 1200,
    });
    const r = computeSkillQuality(s, [s]);
    expect(r.score).toBe(100);
    expect(r.grade).toBe("good");
  });

  it("penalizes a vague, unenriched, oversized skill", () => {
    const s = skill({
      id: "1",
      name: "x",
      description: "does stuff",
      content: "lots of content ".repeat(3000), // > 8000 tokens
      context_triggers: [],
    });
    const r = computeSkillQuality(s, [s]);
    expect(r.grade).toBe("poor");
    const failed = r.checks.filter((c) => !c.pass).map((c) => c.id).sort();
    expect(failed).toEqual(["description", "do_not_use_for", "token_weight", "triggers", "use_for"]);
  });

  it("flags name collisions using the full catalog", () => {
    const a = skill({ id: "1", name: "dup", description: "x".repeat(50), context_triggers: ["a", "b", "c"], content: "USE FOR x DO NOT USE FOR y", token_weight: 100 });
    const b = skill({ id: "2", name: "DUP" });
    const r = computeSkillQuality(a, [a, b]);
    const nameCheck = r.checks.find((c) => c.id === "unique_name")!;
    expect(nameCheck.pass).toBe(false);
    expect(nameCheck.detail).toContain("2 skills");
  });

  it("falls back to computed token weight when token_weight is absent", () => {
    const s = skill({ id: "1", name: "n", content: "a".repeat(40000) }); // ~10000 tokens
    const r = computeSkillQuality(s, [s]);
    expect(r.checks.find((c) => c.id === "token_weight")!.pass).toBe(false);
  });
});
