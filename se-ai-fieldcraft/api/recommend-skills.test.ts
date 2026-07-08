import { describe, it, expect, vi, afterEach } from "vitest";
import recommendSkills, { parseRecommendations } from "./recommend-skills.function";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("parseRecommendations", () => {
  it("parses a well-formed JSON array of recommendation objects", () => {
    const text = '[{"skillId": "1", "skillName": "Alpha", "reason": "fits the task"}]';
    expect(parseRecommendations(text)).toEqual([{ skillId: "1", skillName: "Alpha", reason: "fits the task" }]);
  });

  it("returns an empty array when no array is present", () => {
    expect(parseRecommendations("no array here")).toEqual([]);
  });

  it("returns an empty array for malformed JSON", () => {
    expect(parseRecommendations("[{not valid json}]")).toEqual([]);
  });

  it("filters out entries missing skillId or skillName", () => {
    const text = '[{"skillId": "1", "skillName": "Alpha", "reason": "ok"}, {"skillId": "", "skillName": "Beta", "reason": "no id"}]';
    expect(parseRecommendations(text)).toEqual([{ skillId: "1", skillName: "Alpha", reason: "ok" }]);
  });

  it("coerces a missing reason to an empty string rather than dropping the entry", () => {
    const text = '[{"skillId": "1", "skillName": "Alpha"}]';
    expect(parseRecommendations(text)).toEqual([{ skillId: "1", skillName: "Alpha", reason: "" }]);
  });
});

describe("default export handler", () => {
  const skills = [{ id: "1", name: "Alpha", context_triggers: ["deploying code"] }];

  it("returns [] immediately when apiKey is missing", async () => {
    const result = await recommendSkills({ tasksContent: "task", skills, apiKey: "", model: "m" });
    expect(result).toEqual([]);
  });

  it("returns [] immediately when skills is not an array", async () => {
    const result = await recommendSkills({ tasksContent: "task", skills: undefined, apiKey: "key", model: "m" });
    expect(result).toEqual([]);
  });

  it("returns [] immediately when tasksContent is missing", async () => {
    const result = await recommendSkills({ tasksContent: "", skills, apiKey: "key", model: "m" });
    expect(result).toEqual([]);
  });

  it("returns up to 5 recommendations from the model response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ content: [{ type: "text", text: '[{"skillId":"1","skillName":"Alpha","reason":"fits"}]' }] }),
      })
    );
    const result = await recommendSkills({ tasksContent: "deploy this", skills, apiKey: "key", model: "m" });
    expect(result).toEqual([{ skillId: "1", skillName: "Alpha", reason: "fits" }]);
  });

  it("wraps a non-OK Anthropic response in a descriptive error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 500, text: async () => "server error" })
    );
    await expect(recommendSkills({ tasksContent: "deploy this", skills, apiKey: "key", model: "m" })).rejects.toThrow(
      /Recommendation failed.*Anthropic API error 500/s
    );
  });

  it("throws when fetch is unavailable in the runtime", async () => {
    vi.stubGlobal("fetch", undefined);
    await expect(recommendSkills({ tasksContent: "deploy this", skills, apiKey: "key", model: "m" })).rejects.toThrow(
      /fetch is not available/
    );
  });
});
