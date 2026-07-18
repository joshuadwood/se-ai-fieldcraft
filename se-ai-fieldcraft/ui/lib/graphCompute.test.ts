import { describe, it, expect } from "vitest";
import {
  buildCooccurrenceMatrix,
  computePMI,
  buildEdgeTable,
  detectClusters,
  extractSkillIdsFromSections,
  convexHull,
  expandHull,
  type Point,
} from "./graphCompute";
import type { Skill, PromptEntry, StoredGraphEdge, CooccurrenceMatrix } from "./storage";

function skill(overrides: Partial<Skill> & { id: string; name: string }): Skill {
  return {
    description: "",
    source: "Claude Code",
    tags: [],
    tools: [],
    summary: "",
    bodyLineCount: 1,
    content: "",
    uploadedAt: new Date().toISOString(),
    ...overrides,
  };
}

function promptEntry(skill_ids: string[]): PromptEntry {
  return { id: Math.random().toString(36).slice(2), name: "p", sections: [], createdAt: new Date().toISOString(), skill_ids };
}

describe("buildCooccurrenceMatrix", () => {
  it("returns an empty matrix for empty history", () => {
    const result = buildCooccurrenceMatrix([]);
    expect(result.total_prompts).toBe(0);
    expect(result.matrix).toEqual({});
    expect(result.skill_frequency).toEqual({});
  });

  it("skips entries with no skill_ids", () => {
    const result = buildCooccurrenceMatrix([promptEntry([]), { ...promptEntry([]), skill_ids: undefined }]);
    expect(result.total_prompts).toBe(0);
  });

  it("counts a symmetric co-occurrence for a single prompt", () => {
    const result = buildCooccurrenceMatrix([promptEntry(["a", "b"])]);
    expect(result.total_prompts).toBe(1);
    expect(result.matrix.a.b).toBe(1);
    expect(result.matrix.b.a).toBe(1);
    expect(result.skill_frequency.a).toBe(1);
    expect(result.skill_frequency.b).toBe(1);
  });

  it("accumulates counts across multiple prompts", () => {
    const result = buildCooccurrenceMatrix([promptEntry(["a", "b"]), promptEntry(["a", "b"]), promptEntry(["a", "c"])]);
    expect(result.total_prompts).toBe(3);
    expect(result.matrix.a.b).toBe(2);
    expect(result.matrix.a.c).toBe(1);
    expect(result.skill_frequency.a).toBe(3);
  });
});

describe("computePMI", () => {
  it("returns empty scores when there are no prompts", () => {
    const result = computePMI({ matrix: {}, skill_frequency: {}, total_prompts: 0, computed_at: "" });
    expect(result).toEqual({ scores: {}, maxScore: 0 });
  });

  it("is symmetric: pmi(a,b) equals pmi(b,a)", () => {
    const co = buildCooccurrenceMatrix([promptEntry(["a", "b"]), promptEntry(["a", "b"]), promptEntry(["a", "c"]), promptEntry(["b", "c"])]);
    const { scores } = computePMI(co);
    expect(scores.a.b).toBeCloseTo(scores.b.a, 10);
  });

  it("normalizes the highest-scoring pair to 1", () => {
    // a+b always co-occur (half the prompts); c appears alone the other half,
    // so it never enters the matrix and can't dilute a/b's PMI toward 0.
    const co = buildCooccurrenceMatrix([promptEntry(["a", "b"]), promptEntry(["a", "b"]), promptEntry(["a", "b"]), promptEntry(["c"]), promptEntry(["c"]), promptEntry(["c"])]);
    const { scores } = computePMI(co);
    const allScores = Object.values(scores).flatMap((row) => Object.values(row));
    expect(allScores.length).toBeGreaterThan(0);
    expect(Math.max(...allScores)).toBeCloseTo(1, 10);
  });

  it("clamps negative PMI values to 0", () => {
    // "c" co-occurs with almost everything (high marginal frequency) while
    // rarely with "a" specifically — pushes raw PMI(a,c) negative.
    const co = buildCooccurrenceMatrix([
      promptEntry(["a", "c"]),
      promptEntry(["c", "d"]),
      promptEntry(["c", "e"]),
      promptEntry(["c", "f"]),
      promptEntry(["c", "g"]),
    ]);
    const { scores } = computePMI(co);
    for (const row of Object.values(scores)) {
      for (const v of Object.values(row)) expect(v).toBeGreaterThanOrEqual(0);
    }
  });

  it("always reports maxScore as 1 once total_prompts > 0, even with no positive pairs", () => {
    // Single skill appearing alone across prompts never co-occurs with anything.
    const co: CooccurrenceMatrix = { matrix: {}, skill_frequency: { a: 3 }, total_prompts: 3, computed_at: "" };
    const result = computePMI(co);
    expect(result.maxScore).toBe(1);
    expect(result.scores).toEqual({});
  });
});

describe("buildEdgeTable", () => {
  const skills = [skill({ id: "1", name: "Alpha" }), skill({ id: "2", name: "Beta" }), skill({ id: "3", name: "Gamma" })];

  it("builds a deduplicated co_occurs_with edge for a symmetric PMI pair", () => {
    const pmi = { scores: { "1": { "2": 0.5 }, "2": { "1": 0.5 } }, maxScore: 1 };
    const coMatrix: CooccurrenceMatrix = { matrix: { "1": { "2": 4 }, "2": { "1": 4 } }, skill_frequency: {}, total_prompts: 4, computed_at: "" };
    const edges = buildEdgeTable(skills, pmi, coMatrix);
    const behavioral = edges.filter((e) => e.relationship_type === "co_occurs_with");
    expect(behavioral).toHaveLength(1);
    expect(behavioral[0].co_occurrence_count).toBe(4);
  });

  it.each([
    [0.9, "high"],
    [0.7, "high"],
    [0.69, "medium"],
    [0.4, "medium"],
    [0.39, "low"],
  ])("assigns confidence tier for score %s -> %s", (score, expected) => {
    const pmi = { scores: { "1": { "2": score } }, maxScore: 1 };
    const coMatrix: CooccurrenceMatrix = { matrix: {}, skill_frequency: {}, total_prompts: 1, computed_at: "" };
    const edges = buildEdgeTable(skills, pmi, coMatrix);
    expect(edges[0].confidence).toBe(expected);
  });

  it("creates a declared depends_on edge from an id-based dependency", () => {
    const withDeps = [skill({ id: "1", name: "Alpha", depends_on: ["2"] }), skill({ id: "2", name: "Beta" })];
    const edges = buildEdgeTable(withDeps, { scores: {}, maxScore: 0 }, { matrix: {}, skill_frequency: {}, total_prompts: 0, computed_at: "" });
    expect(edges).toEqual([
      expect.objectContaining({ source_id: "1", target_id: "2", relationship_type: "depends_on", confidence: "high" }),
    ]);
  });

  it("still resolves a depends_on name for pre-migration data (case-insensitive)", () => {
    const withDeps = [skill({ id: "1", name: "Alpha", depends_on: ["beta"] }), skill({ id: "2", name: "Beta" })];
    const edges = buildEdgeTable(withDeps, { scores: {}, maxScore: 0 }, { matrix: {}, skill_frequency: {}, total_prompts: 0, computed_at: "" });
    expect(edges).toEqual([
      expect.objectContaining({ source_id: "1", target_id: "2", relationship_type: "depends_on", confidence: "high" }),
    ]);
  });

  it("does not create an edge for a depends_on name that doesn't match any skill", () => {
    const withDeps = [skill({ id: "1", name: "Alpha", depends_on: ["nonexistent-skill"] })];
    const edges = buildEdgeTable(withDeps, { scores: {}, maxScore: 0 }, { matrix: {}, skill_frequency: {}, total_prompts: 0, computed_at: "" });
    expect(edges).toHaveLength(0);
  });

  it("skips a self-referential depends_on edge", () => {
    const withDeps = [skill({ id: "1", name: "Alpha", depends_on: ["alpha"] })];
    const edges = buildEdgeTable(withDeps, { scores: {}, maxScore: 0 }, { matrix: {}, skill_frequency: {}, total_prompts: 0, computed_at: "" });
    expect(edges).toHaveLength(0);
  });

  it("creates an internal references edge when the reference filename matches a catalog skill", () => {
    const withRefs = [
      skill({ id: "1", name: "Alpha", references: [{ filename: "beta.md", path: "references/beta.md", content: "" }] }),
      skill({ id: "2", name: "Beta" }),
    ];
    const edges = buildEdgeTable(withRefs, { scores: {}, maxScore: 0 }, { matrix: {}, skill_frequency: {}, total_prompts: 0, computed_at: "" });
    expect(edges).toEqual([
      expect.objectContaining({ source_id: "1", target_id: "2", relationship_type: "references" }),
    ]);
  });

  it("creates a virtual ref: node when the reference doesn't match any catalog skill", () => {
    const withRefs = [skill({ id: "1", name: "Alpha", references: [{ filename: "external-doc.md", path: "references/external-doc.md", content: "" }] })];
    const edges = buildEdgeTable(withRefs, { scores: {}, maxScore: 0 }, { matrix: {}, skill_frequency: {}, total_prompts: 0, computed_at: "" });
    expect(edges).toEqual([
      expect.objectContaining({ source_id: "1", target_id: "ref:external-doc", relationship_type: "references" }),
    ]);
  });
});

describe("detectClusters", () => {
  it("groups two skills connected by an above-threshold edge into one cluster", () => {
    const edges: StoredGraphEdge[] = [
      { source_id: "a", target_id: "b", relationship_type: "co_occurs_with", pmi_score: 0.6, co_occurrence_count: 2, derived_by: "behavioral", confidence: "medium" },
    ];
    const clusters = detectClusters(edges, ["a", "b", "c"], 0.4);
    expect(clusters).toHaveLength(1);
    expect(clusters[0].skill_ids.sort()).toEqual(["a", "b"]);
    expect(clusters[0].avg_pmi).toBeCloseTo(0.6);
  });

  it("excludes singleton skills from the cluster list", () => {
    const clusters = detectClusters([], ["a", "b", "c"], 0.4);
    expect(clusters).toHaveLength(0);
  });

  it("does not cluster edges below the threshold", () => {
    const edges: StoredGraphEdge[] = [
      { source_id: "a", target_id: "b", relationship_type: "co_occurs_with", pmi_score: 0.2, co_occurrence_count: 1, derived_by: "behavioral", confidence: "low" },
    ];
    const clusters = detectClusters(edges, ["a", "b"], 0.4);
    expect(clusters).toHaveLength(0);
  });

  it("ignores mutually_exclusive edges even above threshold", () => {
    const edges: StoredGraphEdge[] = [
      { source_id: "a", target_id: "b", relationship_type: "mutually_exclusive", pmi_score: 0.9, co_occurrence_count: 1, derived_by: "behavioral", confidence: "high" },
    ];
    const clusters = detectClusters(edges, ["a", "b"], 0.4);
    expect(clusters).toHaveLength(0);
  });
});

describe("extractSkillIdsFromSections", () => {
  const skills = [skill({ id: "1", name: "MySkill" }), skill({ id: "2", name: "OtherSkill", pinned: true })];

  it("matches a /skillName reference case-insensitively", () => {
    const result = extractSkillIdsFromSections([{ name: "Tasks", content: "- Consider using /myskill here" }], skills);
    expect(result.skill_ids).toEqual(["1"]);
    expect(result.section_placements["1"]).toBe("TASKS");
  });

  it("flags pinned skills in persist_flagged", () => {
    const result = extractSkillIdsFromSections([{ name: "Tasks", content: "/otherskill" }], skills);
    expect(result.persist_flagged).toEqual(["2"]);
  });

  it("only counts a skill once even if referenced in multiple sections", () => {
    const result = extractSkillIdsFromSections(
      [{ name: "Goal", content: "/myskill" }, { name: "Tasks", content: "/myskill again" }],
      skills
    );
    expect(result.skill_ids).toEqual(["1"]);
  });

  it("ignores references that don't match any catalog skill", () => {
    const result = extractSkillIdsFromSections([{ name: "Tasks", content: "/nonexistent" }], skills);
    expect(result.skill_ids).toEqual([]);
  });

  it("matches a backtick-wrapped skill name (the picker's insertion format)", () => {
    const result = extractSkillIdsFromSections(
      [{ name: "Tasks", content: "- Consult skill `MySkill` at `~/claude/skills/my`." }],
      skills
    );
    expect(result.skill_ids).toEqual(["1"]);
  });

  it("does not false-match a backtick-wrapped path or code snippet", () => {
    const result = extractSkillIdsFromSections(
      [{ name: "Tasks", content: "Run `~/claude/skills/whatever` and `npm test`." }],
      skills
    );
    expect(result.skill_ids).toEqual([]);
  });
});

describe("convexHull", () => {
  it("returns points unchanged when there are fewer than 3", () => {
    const points: Point[] = [[0, 0], [1, 1]];
    expect(convexHull(points)).toEqual(points);
  });

  it("returns exactly the 4 corners for a square with no interior points", () => {
    const points: Point[] = [[0, 0], [4, 0], [4, 4], [0, 4], [2, 2]];
    const hull = convexHull(points);
    expect(hull).toHaveLength(4);
    expect(hull).not.toContainEqual([2, 2]);
  });
});

describe("expandHull", () => {
  it("returns the hull unchanged when it has fewer than 2 points", () => {
    const hull: Point[] = [[1, 1]];
    expect(expandHull(hull, 10)).toEqual(hull);
  });

  it("pushes each point away from the centroid by the padding distance", () => {
    const hull: Point[] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    const expanded = expandHull(hull, 5);
    // Centroid is (5,5); corner (0,0) is sqrt(50) away, direction (-1,-1)/sqrt(2).
    const [x, y] = expanded[0];
    expect(x).toBeCloseTo(0 - (5 / Math.sqrt(2)), 5);
    expect(y).toBeCloseTo(0 - (5 / Math.sqrt(2)), 5);
  });
});
