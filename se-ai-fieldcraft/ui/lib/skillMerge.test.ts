import { describe, it, expect } from "vitest";
import { mergeSkills, repointDependents } from "./skillMerge";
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

describe("mergeSkills", () => {
  const survivor = skill({
    id: "surv",
    name: "azure-redis",
    description: "survivor description",
    tags: ["a"],
    content: "survivor content",
    version: "2.0",
    context_triggers: ["s1"],
  });
  const removed = skill({
    id: "rem",
    name: "azure-redis-dup",
    description: "removed description",
    tags: ["b"],
    content: "removed content",
    version: "1.0",
    context_triggers: ["r1", "r2"],
  });

  it("preserves the survivor's identity (id, version) regardless of picks", () => {
    const merged = mergeSkills(survivor, removed, { name: "removed", content: "removed" });
    expect(merged.id).toBe("surv");
    expect(merged.version).toBe("2.0");
  });

  it("takes the removed side's value for fields picked as 'removed'", () => {
    const merged = mergeSkills(survivor, removed, {
      description: "removed",
      content: "removed",
      context_triggers: "removed",
    });
    expect(merged.description).toBe("removed description");
    expect(merged.content).toBe("removed content");
    expect(merged.context_triggers).toEqual(["r1", "r2"]);
  });

  it("defaults every unspecified field to the survivor's value", () => {
    const merged = mergeSkills(survivor, removed, {});
    expect(merged.description).toBe("survivor description");
    expect(merged.tags).toEqual(["a"]);
    expect(merged.content).toBe("survivor content");
    expect(merged.context_triggers).toEqual(["s1"]);
  });

  it("mixes sides per field", () => {
    const merged = mergeSkills(survivor, removed, { description: "removed", tags: "survivor" });
    expect(merged.description).toBe("removed description");
    expect(merged.tags).toEqual(["a"]);
  });
});

describe("repointDependents", () => {
  it("rewrites the removed name to the survivor name in other skills' depends_on", () => {
    const others = [
      skill({ id: "1", name: "consumer", depends_on: ["azure-redis-dup", "other"] }),
      skill({ id: "2", name: "unrelated", depends_on: ["other"] }),
    ];
    const changed = repointDependents(others, "azure-redis-dup", "azure-redis");
    expect(changed).toHaveLength(1);
    expect(changed[0].id).toBe("1");
    expect(changed[0].depends_on).toEqual(["azure-redis", "other"]);
  });

  it("dedups when a skill already depends on the survivor", () => {
    const others = [skill({ id: "1", name: "consumer", depends_on: ["azure-redis", "azure-redis-dup"] })];
    const changed = repointDependents(others, "azure-redis-dup", "azure-redis");
    expect(changed[0].depends_on).toEqual(["azure-redis"]);
  });

  it("skips the survivor and removed skills themselves", () => {
    const all = [
      skill({ id: "surv", name: "azure-redis", depends_on: ["azure-redis-dup"] }),
      skill({ id: "rem", name: "azure-redis-dup", depends_on: [] }),
    ];
    const changed = repointDependents(all, "azure-redis-dup", "azure-redis");
    expect(changed).toHaveLength(0);
  });

  it("returns an empty array when nothing referenced the removed skill", () => {
    const others = [skill({ id: "1", name: "consumer", depends_on: ["something-else"] })];
    expect(repointDependents(others, "azure-redis-dup", "azure-redis")).toEqual([]);
  });
});
