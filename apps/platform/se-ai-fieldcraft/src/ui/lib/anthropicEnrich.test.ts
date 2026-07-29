import { describe, it, expect, vi, beforeEach } from "vitest";
import { functions } from "@dynatrace-sdk/app-utils";
import { enrichContextTriggers, enrichDependsOn, recommendSkills, improveSkill } from "./anthropicEnrich";

vi.mock("@dynatrace-sdk/app-utils", () => ({
  functions: { call: vi.fn() },
}));

const config = { model: "model" };

beforeEach(() => {
  vi.mocked(functions.call).mockReset();
});

function jsonResponse(body: unknown) {
  return { json: async () => body } as Response;
}

describe("enrichContextTriggers", () => {
  it("calls the enrich-skill function with type context_triggers and returns the parsed result", async () => {
    vi.mocked(functions.call).mockResolvedValue(jsonResponse(["trigger a", "trigger b"]));
    const result = await enrichContextTriggers("skill content", config);
    expect(result).toEqual(["trigger a", "trigger b"]);
    expect(functions.call).toHaveBeenCalledWith("enrich-skill", {
      data: { type: "context_triggers", content: "skill content", existingNames: [], model: "model" },
    });
  });
});

describe("enrichDependsOn", () => {
  it("returns [] without calling the function when there are no existing skill names", async () => {
    const result = await enrichDependsOn("content", [], config);
    expect(result).toEqual([]);
    expect(functions.call).not.toHaveBeenCalled();
  });

  it("calls the enrich-skill function with type depends_on and the existing names", async () => {
    vi.mocked(functions.call).mockResolvedValue(jsonResponse(["Alpha"]));
    const result = await enrichDependsOn("content", ["Alpha", "Beta"], config);
    expect(result).toEqual(["Alpha"]);
    expect(functions.call).toHaveBeenCalledWith("enrich-skill", {
      data: { type: "depends_on", content: "content", existingNames: ["Alpha", "Beta"], model: "model" },
    });
  });
});

describe("recommendSkills", () => {
  it("calls the recommend-skills function and returns the parsed result", async () => {
    const recs = [{ skillId: "1", skillName: "Alpha", reason: "fits" }];
    vi.mocked(functions.call).mockResolvedValue(jsonResponse(recs));
    const result = await recommendSkills("task", [{ id: "1", name: "Alpha", context_triggers: [] }], config);
    expect(result).toEqual(recs);
  });
});

describe("improveSkill", () => {
  it("returns {} without calling the function when there are no weak aspects", async () => {
    const result = await improveSkill("content", [], config);
    expect(result).toEqual({});
    expect(functions.call).not.toHaveBeenCalled();
  });

  it("calls the improve-skill function with the weak aspects and returns the improvement", async () => {
    const improvement = { description: "Better", context_triggers: ["when x"] };
    vi.mocked(functions.call).mockResolvedValue(jsonResponse(improvement));
    const result = await improveSkill("content", ["description", "triggers"], config);
    expect(result).toEqual(improvement);
    expect(functions.call).toHaveBeenCalledWith("improve-skill", {
      data: { content: "content", weakAspects: ["description", "triggers"], model: "model" },
    });
  });
});

describe("error handling", () => {
  it("wraps a Response-cause error into a descriptive Error with status and body", async () => {
    const response = new Response("rate limited", { status: 429 });
    vi.mocked(functions.call).mockRejectedValue(Object.assign(new Error("failed"), { cause: response }));
    await expect(enrichContextTriggers("content", config)).rejects.toThrow(/Function failed \(429\): rate limited/);
  });

  it("rethrows an error unchanged when its cause is not a Response", async () => {
    const original = new Error("network down");
    vi.mocked(functions.call).mockRejectedValue(original);
    await expect(enrichContextTriggers("content", config)).rejects.toBe(original);
  });

  it("applies the same Response-cause wrapping to recommendSkills", async () => {
    const response = new Response("server error", { status: 500 });
    vi.mocked(functions.call).mockRejectedValue(Object.assign(new Error("failed"), { cause: response }));
    await expect(recommendSkills("task", [], config)).rejects.toThrow(/Function failed \(500\): server error/);
  });
});
