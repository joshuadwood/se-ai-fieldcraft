import { describe, it, expect } from "vitest";
import { resolveDependency, dependencyLabel, namesToIds, remapDependsOnToIds } from "./skillRefs";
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

const catalog = [
  skill({ id: "id-alpha", name: "Alpha" }),
  skill({ id: "id-beta", name: "Beta" }),
];

describe("resolveDependency", () => {
  it("resolves by id first", () => {
    expect(resolveDependency("id-beta", catalog)?.name).toBe("Beta");
  });

  it("falls back to case-insensitive name (pre-migration data)", () => {
    expect(resolveDependency("alpha", catalog)?.id).toBe("id-alpha");
  });

  it("returns null for a genuinely broken reference", () => {
    expect(resolveDependency("ghost", catalog)).toBeNull();
  });
});

describe("dependencyLabel", () => {
  it("shows the resolved skill's current name", () => {
    expect(dependencyLabel("id-alpha", catalog)).toBe("Alpha");
  });

  it("echoes the raw entry when unresolved", () => {
    expect(dependencyLabel("ghost-skill", catalog)).toBe("ghost-skill");
  });
});

describe("namesToIds", () => {
  it("maps names to ids, case-insensitive", () => {
    expect(namesToIds(["Alpha", "beta"], catalog)).toEqual(["id-alpha", "id-beta"]);
  });

  it("drops unmatched names and dedups", () => {
    expect(namesToIds(["Alpha", "ghost", "Alpha"], catalog)).toEqual(["id-alpha"]);
  });

  it("returns an empty array for no input", () => {
    expect(namesToIds([], catalog)).toEqual([]);
  });
});

describe("remapDependsOnToIds", () => {
  it("rewrites name-based deps to ids and flags the changed skill", () => {
    const skills = [
      skill({ id: "id-alpha", name: "Alpha", depends_on: ["Beta"] }),
      skill({ id: "id-beta", name: "Beta" }),
    ];
    const { skills: out, changedIds } = remapDependsOnToIds(skills);
    expect(out[0].depends_on).toEqual(["id-beta"]);
    expect([...changedIds]).toEqual(["id-alpha"]);
  });

  it("leaves already-id deps untouched (no change flagged)", () => {
    const skills = [
      skill({ id: "id-alpha", name: "Alpha", depends_on: ["id-beta"] }),
      skill({ id: "id-beta", name: "Beta" }),
    ];
    const { changedIds } = remapDependsOnToIds(skills);
    expect(changedIds.size).toBe(0);
  });

  it("preserves unresolved (dangling) entries as-is", () => {
    const skills = [skill({ id: "id-alpha", name: "Alpha", depends_on: ["ghost"] })];
    const { skills: out, changedIds } = remapDependsOnToIds(skills);
    expect(out[0].depends_on).toEqual(["ghost"]);
    expect(changedIds.size).toBe(0);
  });

  it("handles mixed id, name, and dangling entries", () => {
    const skills = [
      skill({ id: "id-alpha", name: "Alpha", depends_on: ["id-beta", "Gamma", "ghost"] }),
      skill({ id: "id-beta", name: "Beta" }),
      skill({ id: "id-gamma", name: "Gamma" }),
    ];
    const { skills: out, changedIds } = remapDependsOnToIds(skills);
    expect(out[0].depends_on).toEqual(["id-beta", "id-gamma", "ghost"]);
    expect(changedIds.has("id-alpha")).toBe(true);
  });
});
