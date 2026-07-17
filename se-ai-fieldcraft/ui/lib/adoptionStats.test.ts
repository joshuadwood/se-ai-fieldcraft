import { describe, it, expect } from "vitest";
import {
  neverUsedSkills,
  mostUsedSkills,
  downloadedNeverUsed,
  summarizeAdoption,
} from "./adoptionStats";
import type { Skill, UsageEvent, DownloadEvent } from "./storage";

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

const u = (skillId: string): UsageEvent => ({ skillId, timestamp: "2026-01-01T00:00:00.000Z" });
const d = (skillId: string): DownloadEvent => ({ skillId, timestamp: "2026-01-01T00:00:00.000Z" });

const alpha = skill({ id: "a", name: "alpha" });
const bravo = skill({ id: "b", name: "bravo" });
const charlie = skill({ id: "c", name: "charlie" });
const skills = [alpha, bravo, charlie];

describe("neverUsedSkills", () => {
  it("returns skills with zero usage events, sorted by name", () => {
    const result = neverUsedSkills(skills, [u("a"), u("a")]);
    expect(result.map((s) => s.id)).toEqual(["b", "c"]);
  });

  it("returns all skills when there is no usage", () => {
    expect(neverUsedSkills(skills, [])).toHaveLength(3);
  });
});

describe("mostUsedSkills", () => {
  it("ranks by usage count descending and excludes never-used", () => {
    const result = mostUsedSkills(skills, [u("a"), u("a"), u("a"), u("b")]);
    expect(result.map((r) => [r.skill.id, r.count])).toEqual([
      ["a", 3],
      ["b", 1],
    ]);
  });

  it("respects the limit", () => {
    const result = mostUsedSkills(skills, [u("a"), u("b"), u("c")], 2);
    expect(result).toHaveLength(2);
  });
});

describe("downloadedNeverUsed", () => {
  it("finds skills downloaded but never used, most-downloaded first", () => {
    const usage = [u("a")];
    const downloads = [d("a"), d("b"), d("b"), d("c")];
    const result = downloadedNeverUsed(skills, usage, downloads);
    // a is used → excluded; b downloaded twice, c once
    expect(result.map((r) => [r.skill.id, r.count])).toEqual([
      ["b", 2],
      ["c", 1],
    ]);
  });

  it("excludes skills that were never downloaded", () => {
    expect(downloadedNeverUsed(skills, [], [])).toEqual([]);
  });
});

describe("summarizeAdoption", () => {
  it("aggregates counts and picks the most-used skill", () => {
    const usage = [u("a"), u("a"), u("b")];
    const downloads = [d("c")];
    const summary = summarizeAdoption(skills, usage, downloads);
    expect(summary.totalSkills).toBe(3);
    expect(summary.neverUsedCount).toBe(1); // only c
    expect(summary.adoptionGapCount).toBe(1); // c downloaded, never used
    expect(summary.mostUsed?.skill.id).toBe("a");
    expect(summary.avgQuality).toBeGreaterThanOrEqual(0);
    expect(summary.avgQuality).toBeLessThanOrEqual(100);
  });

  it("handles an empty catalog without dividing by zero", () => {
    const summary = summarizeAdoption([], [], []);
    expect(summary).toMatchObject({
      totalSkills: 0,
      neverUsedCount: 0,
      adoptionGapCount: 0,
      mostUsed: null,
      avgQuality: 0,
    });
  });
});
