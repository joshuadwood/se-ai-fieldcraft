import { describe, it, expect } from "vitest";
import { jaccard, tokenSet, computeOverlaps, similarSkillsFor } from "./skillSimilarity";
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

describe("tokenSet / jaccard", () => {
  it("drops stopwords and short tokens", () => {
    const s = skill({ id: "1", name: "Deploy", description: "Use this to a b of the app" });
    const set = tokenSet(s);
    expect(set.has("deploy")).toBe(true);
    expect(set.has("app")).toBe(true);
    expect(set.has("the")).toBe(false);
    expect(set.has("use")).toBe(false);
    expect(set.has("a")).toBe(false);
  });

  it("is 1 for identical sets and 0 for disjoint", () => {
    expect(jaccard(new Set(["x", "y"]), new Set(["x", "y"]))).toBe(1);
    expect(jaccard(new Set(["x"]), new Set(["y"]))).toBe(0);
    expect(jaccard(new Set(), new Set(["x"]))).toBe(0);
  });
});

describe("computeOverlaps", () => {
  const redis1 = skill({ id: "1", name: "azure-redis-publisher", description: "Publish test data to Azure Managed Redis streams" });
  const redis2 = skill({ id: "2", name: "azure-redis-shipping", description: "Ship Azure Managed Redis telemetry streams data" });
  const unrelated = skill({ id: "3", name: "aws-vpc-dns", description: "Diagnose EC2 Route 53 private hosted zone DNS" });

  it("surfaces the near-duplicate pair and excludes the unrelated skill", () => {
    const overlaps = computeOverlaps([redis1, redis2, unrelated], 0.3);
    expect(overlaps).toHaveLength(1);
    expect([overlaps[0].a.id, overlaps[0].b.id].sort()).toEqual(["1", "2"]);
    expect(overlaps[0].score).toBeGreaterThan(0.3);
  });

  it("returns nothing when the threshold is above every pair's score", () => {
    expect(computeOverlaps([redis1, redis2, unrelated], 0.99)).toEqual([]);
  });

  it("similarSkillsFor lists matches for one target only", () => {
    const out = similarSkillsFor("1", [redis1, redis2, unrelated], 0.3);
    expect(out.map((r) => r.skill.id)).toEqual(["2"]);
  });
});
