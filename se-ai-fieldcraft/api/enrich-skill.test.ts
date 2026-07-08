import { describe, it, expect, vi, afterEach } from "vitest";
import enrichSkill, { buildPrompt, parseJsonArray } from "./enrich-skill.function";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("buildPrompt", () => {
  it("builds a context_triggers prompt asking for 3-5 phrases", () => {
    const prompt = buildPrompt({ type: "context_triggers", content: "Some skill content", apiKey: "x", model: "y" });
    expect(prompt).toContain("3-5 short trigger phrases");
    expect(prompt).toContain("Some skill content");
  });

  it("clamps content to 4000 characters for context_triggers", () => {
    const longContent = "a".repeat(5000);
    const prompt = buildPrompt({ type: "context_triggers", content: longContent, apiKey: "x", model: "y" });
    expect(prompt).toContain("a".repeat(4000));
    expect(prompt).not.toContain("a".repeat(4001));
  });

  it("builds a depends_on prompt listing the existing catalog names", () => {
    const prompt = buildPrompt({ type: "depends_on", content: "Some content", existingNames: ["Alpha", "Beta"], apiKey: "x", model: "y" });
    expect(prompt).toContain("Alpha, Beta");
    expect(prompt).toContain("Return [] if none apply");
  });

  it("clamps existingNames to the first 60 entries for depends_on", () => {
    const names = Array.from({ length: 100 }, (_, i) => `Skill${i}`);
    const prompt = buildPrompt({ type: "depends_on", content: "c", existingNames: names, apiKey: "x", model: "y" });
    expect(prompt).toContain("Skill59");
    expect(prompt).not.toContain("Skill60");
  });

  it("clamps content to 3000 characters for depends_on", () => {
    const longContent = "b".repeat(4000);
    const prompt = buildPrompt({ type: "depends_on", content: longContent, apiKey: "x", model: "y" });
    expect(prompt).toContain("b".repeat(3000));
    expect(prompt).not.toContain("b".repeat(3001));
  });
});

describe("parseJsonArray", () => {
  it("parses a well-formed JSON array of strings", () => {
    expect(parseJsonArray('Here you go: ["a", "b", "c"]')).toEqual(["a", "b", "c"]);
  });

  it("returns an empty array when no array is present", () => {
    expect(parseJsonArray("no array here")).toEqual([]);
  });

  it("returns an empty array for malformed JSON", () => {
    expect(parseJsonArray("[a, b, c]")).toEqual([]);
  });

  it("filters out non-string entries", () => {
    expect(parseJsonArray('[1, "valid", null, "also valid"]')).toEqual(["valid", "also valid"]);
  });

  it("trims whitespace and drops empty strings", () => {
    expect(parseJsonArray('["  padded  ", ""]')).toEqual(["padded"]);
  });
});

function mockAnthropicResponse(text: string, ok = true, status = 200) {
  return vi.fn().mockResolvedValue({
    ok,
    status,
    text: async () => (ok ? "" : "error body"),
    json: async () => ({ content: [{ type: "text", text }] }),
  });
}

describe("default export handler", () => {
  it("returns up to 5 context_triggers from the model response", () => {
    vi.stubGlobal("fetch", mockAnthropicResponse('["trigger one", "trigger two"]'));
    return enrichSkill({ type: "context_triggers", content: "content", apiKey: "key", model: "model" }).then((result) => {
      expect(result).toEqual(["trigger one", "trigger two"]);
    });
  });

  it("filters depends_on results down to only names present in existingNames", () => {
    vi.stubGlobal("fetch", mockAnthropicResponse('["Alpha", "NotInCatalog"]'));
    return enrichSkill({ type: "depends_on", content: "content", existingNames: ["Alpha", "Beta"], apiKey: "key", model: "model" }).then((result) => {
      expect(result).toEqual(["Alpha"]);
    });
  });

  it("throws a descriptive error when the Anthropic API responds non-OK", async () => {
    vi.stubGlobal("fetch", mockAnthropicResponse("", false, 429));
    await expect(
      enrichSkill({ type: "context_triggers", content: "content", apiKey: "key", model: "model" })
    ).rejects.toThrow(/Anthropic API error 429/);
  });
});
