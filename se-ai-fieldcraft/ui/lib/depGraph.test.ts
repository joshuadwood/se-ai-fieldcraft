import { describe, it, expect } from "vitest";
import { buildDepAdjacency, detectCycles, transitiveDeps, topoOrder } from "./depGraph";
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

describe("buildDepAdjacency", () => {
  it("resolves ids and drops unresolved/self entries", () => {
    const skills = [
      skill({ id: "a", name: "A", depends_on: ["b", "ghost", "a"] }),
      skill({ id: "b", name: "B" }),
    ];
    const adj = buildDepAdjacency(skills);
    expect(adj.get("a")).toEqual(["b"]);
  });

  it("resolves pre-migration name-based deps", () => {
    const skills = [skill({ id: "a", name: "A", depends_on: ["B"] }), skill({ id: "b", name: "B" })];
    expect(buildDepAdjacency(skills).get("a")).toEqual(["b"]);
  });
});

describe("detectCycles", () => {
  it("finds a 2-node cycle", () => {
    const skills = [
      skill({ id: "a", name: "A", depends_on: ["b"] }),
      skill({ id: "b", name: "B", depends_on: ["a"] }),
    ];
    const cycles = detectCycles(skills);
    expect(cycles).toHaveLength(1);
    expect(cycles[0].sort()).toEqual(["a", "b"]);
  });

  it("finds a 3-node cycle", () => {
    const skills = [
      skill({ id: "a", name: "A", depends_on: ["b"] }),
      skill({ id: "b", name: "B", depends_on: ["c"] }),
      skill({ id: "c", name: "C", depends_on: ["a"] }),
    ];
    expect(detectCycles(skills)[0].sort()).toEqual(["a", "b", "c"]);
  });

  it("returns no cycles for an acyclic graph", () => {
    const skills = [
      skill({ id: "a", name: "A", depends_on: ["b"] }),
      skill({ id: "b", name: "B", depends_on: ["c"] }),
      skill({ id: "c", name: "C" }),
    ];
    expect(detectCycles(skills)).toEqual([]);
  });
});

describe("transitiveDeps", () => {
  it("returns the full dependency chain", () => {
    const skills = [
      skill({ id: "a", name: "A", depends_on: ["b"] }),
      skill({ id: "b", name: "B", depends_on: ["c"] }),
      skill({ id: "c", name: "C" }),
    ];
    expect(transitiveDeps("a", skills).sort()).toEqual(["b", "c"]);
  });

  it("is cycle-safe", () => {
    const skills = [
      skill({ id: "a", name: "A", depends_on: ["b"] }),
      skill({ id: "b", name: "B", depends_on: ["a"] }),
    ];
    expect(transitiveDeps("a", skills)).toEqual(["b"]);
  });
});

describe("topoOrder", () => {
  it("orders dependencies before their dependants", () => {
    const skills = [
      skill({ id: "a", name: "A", depends_on: ["b"] }),
      skill({ id: "b", name: "B", depends_on: ["c"] }),
      skill({ id: "c", name: "C" }),
    ];
    const { order, hasCycle } = topoOrder(["a", "b", "c"], skills);
    expect(hasCycle).toBe(false);
    expect(order.indexOf("c")).toBeLessThan(order.indexOf("b"));
    expect(order.indexOf("b")).toBeLessThan(order.indexOf("a"));
  });

  it("reports a cycle it cannot fully order", () => {
    const skills = [
      skill({ id: "a", name: "A", depends_on: ["b"] }),
      skill({ id: "b", name: "B", depends_on: ["a"] }),
    ];
    expect(topoOrder(["a", "b"], skills).hasCycle).toBe(true);
  });
});
