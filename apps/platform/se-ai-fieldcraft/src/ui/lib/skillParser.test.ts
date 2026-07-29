import { describe, it, expect } from "vitest";
import { computeTokenWeight, scanToolTargets, isSkillFile, inferCategory, parseSkillFile } from "./skillParser";

describe("computeTokenWeight", () => {
  it("approximates 4 characters per token", () => {
    expect(computeTokenWeight("a".repeat(400))).toBe(100);
  });

  it("rounds to the nearest integer", () => {
    expect(computeTokenWeight("abc")).toBe(1); // 3/4 -> 0.75 -> rounds to 1
  });

  it("returns 0 for empty content", () => {
    expect(computeTokenWeight("")).toBe(0);
  });
});

describe("scanToolTargets", () => {
  it("detects Claude Code mentions", () => {
    expect(scanToolTargets("Works great with Claude Code.")).toContain("Claude Code");
  });

  it("detects GitHub Copilot mentions", () => {
    expect(scanToolTargets("Compatible with GitHub Copilot")).toContain("Copilot");
    expect(scanToolTargets("Compatible with Copilot")).toContain("Copilot");
  });

  it("detects MCP mentions", () => {
    expect(scanToolTargets("Exposes an MCP server")).toContain("MCP");
    expect(scanToolTargets("built on the model context protocol")).toContain("MCP");
  });

  it("detects .github/copilot-instructions path mentions", () => {
    expect(scanToolTargets("See .github/copilot-instructions for setup")).toContain(".github/copilot-instructions");
  });

  it("detects multiple targets in the same content", () => {
    const targets = scanToolTargets("Works with Claude Code, Cursor IDE, and Windsurf.");
    expect(targets).toEqual(expect.arrayContaining(["Claude Code", "Cursor", "Windsurf"]));
  });

  it("returns an empty array when nothing matches", () => {
    expect(scanToolTargets("A generic skill with no tool mentions.")).toEqual([]);
  });
});

describe("isSkillFile", () => {
  it("matches SKILL.md case-insensitively", () => {
    expect(isSkillFile("SKILL.md")).toBe(true);
    expect(isSkillFile("skill.md")).toBe(true);
    expect(isSkillFile("Skill.MD")).toBe(true);
  });

  it("matches when nested in a path", () => {
    expect(isSkillFile("my-skill/SKILL.md")).toBe(true);
  });

  it("rejects non-skill files", () => {
    expect(isSkillFile("README.md")).toBe(false);
    expect(isSkillFile("notes.md")).toBe(false);
  });
});

describe("inferCategory", () => {
  it("infers DevOps from kubernetes/docker/terraform keywords", () => {
    expect(inferCategory("infra-helper", "Manage kubernetes, docker, and terraform infrastructure", "")).toBe("DevOps");
  });

  it("infers AI/ML from llm keyword", () => {
    expect(inferCategory("summarizer", "Uses an llm to summarize text", "")).toBe("AI/ML");
  });

  it("infers Observability from dynatrace/telemetry keywords", () => {
    expect(inferCategory("dt-helper", "Query dynatrace telemetry and metrics", "")).toBe("Observability");
  });

  it("falls back to General when no keywords match", () => {
    expect(inferCategory("mystery-skill", "This does something unspecified.", "")).toBe("General");
  });

  it("picks the category with the highest keyword score", () => {
    // "docker" (DevOps) appears twice, "llm" (AI/ML) appears once.
    const category = inferCategory("mixed", "docker docker llm", "");
    expect(category).toBe("DevOps");
  });
});

describe("parseSkillFile", () => {
  it("parses standard frontmatter fields", () => {
    const content = `---
name: My Skill
description: Does a thing well.
category: Testing
tags: [foo, "bar", 'baz']
tools: Claude Code, MCP
model: claude-opus
---

Body text here.`;
    const parsed = parseSkillFile("SKILL.md", content);
    expect(parsed.name).toBe("My Skill");
    expect(parsed.description).toBe("Does a thing well.");
    expect(parsed.category).toBe("Testing");
    expect(parsed.tags).toEqual(["foo", "bar", "baz"]);
    expect(parsed.tools).toEqual(["Claude Code", "MCP"]);
    expect(parsed.model).toBe("claude-opus");
  });

  it("parses a YAML list value spanning multiple lines", () => {
    const content = `---
name: List Skill
tags:
  - alpha
  - beta
  - "gamma"
---

Body.`;
    const parsed = parseSkillFile("SKILL.md", content);
    expect(parsed.tags).toEqual(["alpha", "beta", "gamma"]);
  });

  it("strips a leading BOM before parsing frontmatter", () => {
    const content = "﻿---\nname: BOM Skill\n---\n\nBody.";
    const parsed = parseSkillFile("SKILL.md", content);
    expect(parsed.name).toBe("BOM Skill");
  });

  it("handles CRLF line endings identically to LF", () => {
    const content = "---\r\nname: CRLF Skill\r\ndescription: Works on Windows.\r\n---\r\n\r\nBody.";
    const parsed = parseSkillFile("SKILL.md", content);
    expect(parsed.name).toBe("CRLF Skill");
    expect(parsed.description).toBe("Works on Windows.");
  });

  it("falls back to folder name when frontmatter has no name", () => {
    const content = "No frontmatter here, just body text.";
    const parsed = parseSkillFile("SKILL.md", content, "my-cool-skill/SKILL.md");
    expect(parsed.name).toBe("my-cool-skill");
  });

  it("falls back to the filename (minus .md) when there's no folder or frontmatter name", () => {
    const content = "Just body text.";
    const parsed = parseSkillFile("standalone-skill.md", content);
    expect(parsed.name).toBe("standalone-skill");
  });

  it("falls back to the first paragraph for description when frontmatter omits it", () => {
    const content = `---
name: No Desc Skill
---

This is the first paragraph and should become the description.

This is a second paragraph.`;
    const parsed = parseSkillFile("SKILL.md", content);
    expect(parsed.description).toBe("This is the first paragraph and should become the description.");
  });

  it("falls back to a generic description when there is no frontmatter or body text", () => {
    const parsed = parseSkillFile("SKILL.md", "---\nname: Empty\n---\n");
    expect(parsed.description).toBe("No description provided.");
  });

  it("infers a category when none is declared", () => {
    const content = `---
name: K8s Helper
description: Manage kubernetes deployments and helm charts.
---

Body.`;
    const parsed = parseSkillFile("SKILL.md", content);
    expect(parsed.category).toBe("DevOps");
  });

  it("prefers explicit type over inferred category when category key is absent", () => {
    const content = `---
name: Typed Skill
type: Documentation
---

Body about kubernetes and docker, which would otherwise infer DevOps.`;
    const parsed = parseSkillFile("SKILL.md", content);
    expect(parsed.category).toBe("Documentation");
  });

  it("extracts bullet points into the summary when present", () => {
    const content = `---
name: Bulleted
---

- First point
- Second point
- Third point`;
    const parsed = parseSkillFile("SKILL.md", content);
    expect(parsed.summary).toBe("• First point\n• Second point\n• Third point");
  });

  it("counts body line count excluding frontmatter", () => {
    // The frontmatter delimiter's trailing \s* greedily absorbs the blank line
    // separating frontmatter from body, so body starts directly at "line one".
    const content = "---\nname: Lines\n---\n\nline one\nline two\nline three";
    const parsed = parseSkillFile("SKILL.md", content);
    expect(parsed.bodyLineCount).toBe(3);
  });

  it("preserves the original content verbatim", () => {
    const content = "---\nname: Verbatim\n---\n\nBody.";
    const parsed = parseSkillFile("SKILL.md", content);
    expect(parsed.content).toBe(content);
  });
});
