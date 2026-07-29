import { describe, it, expect } from "vitest";
import { buildReadme } from "./skillDownload";
import type { Skill } from "./storage";

function skill(overrides: Partial<Skill> = {}): Skill {
  return {
    id: "1",
    name: "My Skill",
    description: "Does a thing well.",
    source: "Claude Code",
    tags: [],
    tools: [],
    summary: "",
    bodyLineCount: 10,
    content: "a".repeat(40), // 40 chars -> 10 tokens at ~4 chars/token
    uploadedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("buildReadme", () => {
  it("includes the name, description, and core metadata table", () => {
    const md = buildReadme(skill());
    expect(md).toContain("# My Skill");
    expect(md).toContain("Does a thing well.");
    expect(md).toContain("| Source | Claude Code |");
    expect(md).toContain("| Category | General |"); // no category set -> falls back to "General"
    expect(md).toContain("| Version | v1.0 |"); // no version set -> falls back to "1.0"
    expect(md).toContain("| Lines | 10 |");
    expect(md).toContain("| Token weight | ~10 tokens |");
  });

  it("uses the skill's own token_weight when present instead of recomputing", () => {
    const md = buildReadme(skill({ token_weight: 999 }));
    expect(md).toContain("| Token weight | ~999 tokens |");
  });

  it("omits optional sections when the corresponding fields are empty", () => {
    const md = buildReadme(skill());
    expect(md).not.toContain("## Dependencies");
    expect(md).not.toContain("## Context Triggers");
    expect(md).not.toContain("## References");
    expect(md).not.toContain("| Tags |");
    expect(md).not.toContain("| Tools |");
  });

  it("includes a Dependencies section listing each depends_on entry", () => {
    const md = buildReadme(skill({ depends_on: ["skill-a", "skill-b"] }));
    expect(md).toContain("## Dependencies");
    expect(md).toContain("- skill-a");
    expect(md).toContain("- skill-b");
  });

  it("includes a Context Triggers section", () => {
    const md = buildReadme(skill({ context_triggers: ["when doing X"] }));
    expect(md).toContain("## Context Triggers");
    expect(md).toContain("- when doing X");
  });

  it("includes a References section pointing at the references/ folder", () => {
    const md = buildReadme(skill({ references: [{ filename: "guide.md", path: "references/guide.md", content: "" }] }));
    expect(md).toContain("## References");
    expect(md).toContain("- `references/guide.md`");
  });

  it("includes tags and tools rows only when present", () => {
    const md = buildReadme(skill({ tags: ["a", "b"], tools: ["Claude Code"] }));
    expect(md).toContain("| Tags | a, b |");
    expect(md).toContain("| Tools | Claude Code |");
  });

  it("includes the model row only when a model is set", () => {
    expect(buildReadme(skill())).not.toContain("| Model |");
    expect(buildReadme(skill({ model: "claude-opus" }))).toContain("| Model | claude-opus |");
  });
});
