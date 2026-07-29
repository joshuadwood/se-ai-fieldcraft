import { describe, it, expect } from "vitest";
import { computePageRank, computeBetweenness, keystoneSkills } from "./graphCentrality";
import type { StoredGraphEdge } from "./storage";

function edge(source_id: string, target_id: string, pmi_score = 1): StoredGraphEdge {
  return {
    source_id,
    target_id,
    relationship_type: "co_occurs_with",
    pmi_score,
    co_occurrence_count: 1,
    derived_by: "behavioral",
    confidence: "high",
  };
}

describe("computePageRank", () => {
  it("returns an empty object for no skills", () => {
    expect(computePageRank([], [])).toEqual({});
  });

  it("sums to approximately 1", () => {
    const ids = ["a", "b", "c", "d"];
    const edges = [edge("a", "b"), edge("b", "c"), edge("c", "d"), edge("a", "c")];
    const pr = computePageRank(edges, ids);
    const sum = ids.reduce((s, id) => s + pr[id], 0);
    expect(sum).toBeCloseTo(1, 5);
  });

  it("ranks a hub above its leaves", () => {
    // Star: hub connected to three leaves.
    const ids = ["hub", "l1", "l2", "l3"];
    const edges = [edge("hub", "l1"), edge("hub", "l2"), edge("hub", "l3")];
    const pr = computePageRank(edges, ids);
    expect(pr["hub"]).toBeGreaterThan(pr["l1"]);
    expect(pr["hub"]).toBeGreaterThan(pr["l2"]);
  });

  it("excludes ref:* virtual nodes from propagation", () => {
    const ids = ["a", "b"];
    const edges = [edge("a", "b"), edge("a", "ref:external")];
    const pr = computePageRank(edges, ids);
    expect(Object.keys(pr).sort()).toEqual(["a", "b"]);
  });
});

describe("computeBetweenness", () => {
  it("returns zeros when fewer than 3 nodes", () => {
    expect(computeBetweenness([edge("a", "b")], ["a", "b"])).toEqual({ a: 0, b: 0 });
  });

  it("flags the bridge node in a barbell graph", () => {
    // Two triangles joined only through 'bridge': {a,b,bridge} and {c,d,bridge}.
    const ids = ["a", "b", "bridge", "c", "d"];
    const edges = [
      edge("a", "b"),
      edge("a", "bridge"),
      edge("b", "bridge"),
      edge("c", "d"),
      edge("c", "bridge"),
      edge("d", "bridge"),
    ];
    const bt = computeBetweenness(edges, ids);
    expect(bt["bridge"]).toBeGreaterThan(bt["a"]);
    expect(bt["bridge"]).toBeGreaterThan(bt["c"]);
  });

  it("gives a fully-connected triangle zero betweenness (no intermediaries needed)", () => {
    const ids = ["a", "b", "c"];
    const edges = [edge("a", "b"), edge("b", "c"), edge("a", "c")];
    const bt = computeBetweenness(edges, ids);
    expect(bt["a"]).toBe(0);
    expect(bt["b"]).toBe(0);
    expect(bt["c"]).toBe(0);
  });
});

describe("keystoneSkills", () => {
  it("returns the bridge node first in a barbell graph", () => {
    const ids = ["a", "b", "bridge", "c", "d"];
    const edges = [
      edge("a", "b"),
      edge("a", "bridge"),
      edge("b", "bridge"),
      edge("c", "d"),
      edge("c", "bridge"),
      edge("d", "bridge"),
    ];
    const ranked = keystoneSkills(edges, ids);
    expect(ranked[0].id).toBe("bridge");
    expect(ranked[0].score).toBeGreaterThan(0);
  });

  it("respects the limit and drops zero-signal nodes", () => {
    const ids = ["a", "b", "c", "isolated"];
    const edges = [edge("a", "b"), edge("b", "c"), edge("a", "c")];
    const ranked = keystoneSkills(edges, ids, 2);
    expect(ranked.length).toBeLessThanOrEqual(2);
    expect(ranked.some((k) => k.id === "isolated")).toBe(false);
  });

  it("returns [] for an empty graph", () => {
    expect(keystoneSkills([], [])).toEqual([]);
  });
});
