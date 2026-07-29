import { describe, it, expect } from "vitest";
import { suggestRelatedSkills, findMissingDependencies } from "./promptCompose";
import type { Skill, StoredGraphEdge } from "./storage";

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

function edge(partial: Partial<StoredGraphEdge> & { source_id: string; target_id: string }): StoredGraphEdge {
  return {
    relationship_type: "co_occurs_with",
    pmi_score: 0.5,
    co_occurrence_count: 1,
    derived_by: "behavioral",
    confidence: "medium",
    ...partial,
  };
}

const A = skill({ id: "a", name: "alpha" });
const B = skill({ id: "b", name: "beta" });
const C = skill({ id: "c", name: "gamma" });
const skills = [A, B, C];

describe("suggestRelatedSkills", () => {
  it("returns nothing when no skills are referenced", () => {
    expect(suggestRelatedSkills([], [edge({ source_id: "a", target_id: "b" })], skills)).toEqual([]);
  });

  it("suggests the unreferenced endpoint of an edge touching a referenced skill", () => {
    const out = suggestRelatedSkills(["a"], [edge({ source_id: "a", target_id: "b", pmi_score: 0.8 })], skills);
    expect(out.map((s) => s.skill.id)).toEqual(["b"]);
    expect(out[0].reason).toContain("alpha");
  });

  it("never suggests an already-referenced skill", () => {
    const out = suggestRelatedSkills(["a", "b"], [edge({ source_id: "a", target_id: "b" })], skills);
    expect(out).toEqual([]);
  });

  it("ranks declared depends/references above weak co-occurrence and dedupes by candidate", () => {
    const edges = [
      edge({ source_id: "a", target_id: "b", pmi_score: 0.2 }),
      edge({ source_id: "a", target_id: "c", relationship_type: "depends_on", pmi_score: 1 }),
      edge({ source_id: "c", target_id: "b", pmi_score: 0.9 }), // b again, higher pmi
    ];
    const out = suggestRelatedSkills(["a"], edges, skills);
    // c ranks first (depends), b appears once with its best score
    expect(out.map((s) => s.skill.id)).toEqual(["c", "b"]);
  });

  it("ignores edges to pseudo-nodes not present in the catalog (e.g. ref: targets)", () => {
    const out = suggestRelatedSkills(["a"], [edge({ source_id: "a", target_id: "ref:xyz" })], skills);
    expect(out).toEqual([]);
  });
});

describe("findMissingDependencies", () => {
  it("flags a catalog dependency that isn't referenced, attributing who requires it", () => {
    const a = skill({ id: "a", name: "alpha", depends_on: ["gamma"] });
    const out = findMissingDependencies(["a"], [a, B, C]);
    expect(out).toHaveLength(1);
    expect(out[0].missing.id).toBe("c");
    expect(out[0].requiredBy.map((s) => s.id)).toEqual(["a"]);
  });

  it("flags an id-based dependency (post-migration format)", () => {
    const a = skill({ id: "a", name: "alpha", depends_on: ["c"] });
    const out = findMissingDependencies(["a"], [a, B, C]);
    expect(out).toHaveLength(1);
    expect(out[0].missing.id).toBe("c");
  });

  it("pulls the full transitive closure (a → b → c) when only a is referenced", () => {
    const a = skill({ id: "a", name: "alpha", depends_on: ["b"] });
    const b = skill({ id: "b", name: "beta", depends_on: ["c"] });
    const out = findMissingDependencies(["a"], [a, b, C]);
    expect(out.map((m) => m.missing.id).sort()).toEqual(["b", "c"]);
  });

  it("does not flag a dependency that is already referenced", () => {
    const a = skill({ id: "a", name: "alpha", depends_on: ["gamma"] });
    expect(findMissingDependencies(["a", "c"], [a, B, C])).toEqual([]);
  });

  it("ignores dependency names not present in the catalog", () => {
    const a = skill({ id: "a", name: "alpha", depends_on: ["does-not-exist"] });
    expect(findMissingDependencies(["a"], [a, B, C])).toEqual([]);
  });

  it("merges requiredBy when two referenced skills need the same missing dependency", () => {
    const a = skill({ id: "a", name: "alpha", depends_on: ["gamma"] });
    const b = skill({ id: "b", name: "beta", depends_on: ["gamma"] });
    const out = findMissingDependencies(["a", "b"], [a, b, C]);
    expect(out).toHaveLength(1);
    expect(out[0].requiredBy.map((s) => s.id).sort()).toEqual(["a", "b"]);
  });
});
