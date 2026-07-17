import { describe, it, expect, vi, afterEach } from "vitest";
import { documentsClient } from "@dynatrace-sdk/client-document";
import improveSkill, { buildPrompt, parseImprovement, validatePayload } from "./improve-skill.function";

vi.mock("@dynatrace-sdk/client-document", () => ({
  documentsClient: {
    listDocuments: vi.fn(),
    downloadDocumentContent: vi.fn(),
  },
}));

function stubCredentials(apiKey: string | null = "key") {
  vi.mocked(documentsClient.listDocuments).mockResolvedValue(
    (apiKey === null ? { documents: [] } : { documents: [{ id: "cred-1" }] }) as never
  );
  vi.mocked(documentsClient.downloadDocumentContent).mockResolvedValue(
    JSON.stringify({ apiKey }) as never
  );
}

function mockAnthropicResponse(text: string, ok = true, status = 200) {
  return vi.fn().mockResolvedValue({
    ok,
    status,
    text: async () => (ok ? "" : "error body"),
    json: async () => ({ content: [{ type: "text", text }] }),
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("validatePayload", () => {
  it("accepts a payload with valid weak aspects", () => {
    expect(validatePayload({ content: "x", weakAspects: ["description", "triggers"], model: "m" })).toEqual({
      content: "x",
      weakAspects: ["description", "triggers"],
      model: "m",
    });
  });

  it("drops unknown aspects and rejects when none remain", () => {
    expect(validatePayload({ content: "x", weakAspects: ["nonsense"], model: "m" })).toBeNull();
    expect(validatePayload({ content: "x", weakAspects: [], model: "m" })).toBeNull();
  });

  it("rejects empty content, missing model, or non-objects", () => {
    expect(validatePayload({ content: "", weakAspects: ["description"], model: "m" })).toBeNull();
    expect(validatePayload({ content: "x", weakAspects: ["description"] })).toBeNull();
    expect(validatePayload(null)).toBeNull();
  });
});

describe("buildPrompt", () => {
  it("asks only for the requested aspects", () => {
    const prompt = buildPrompt({ content: "skill body", weakAspects: ["do_not_use_for"], model: "m" });
    expect(prompt).toContain('"do_not_use_for"');
    expect(prompt).not.toContain('"description"');
    expect(prompt).not.toContain('"context_triggers"');
    expect(prompt).toContain("skill body");
  });

  it("clamps content to 4000 chars", () => {
    const prompt = buildPrompt({ content: "a".repeat(5000), weakAspects: ["description"], model: "m" });
    expect(prompt).toContain("a".repeat(4000));
    expect(prompt).not.toContain("a".repeat(4001));
  });
});

describe("parseImprovement", () => {
  it("extracts the expected fields from a JSON object", () => {
    const text = 'Sure: {"description": "A tight one.", "context_triggers": ["when x", "when y"]}';
    expect(parseImprovement(text)).toEqual({
      description: "A tight one.",
      context_triggers: ["when x", "when y"],
    });
  });

  it("returns an empty object for malformed output", () => {
    expect(parseImprovement("no json here")).toEqual({});
    expect(parseImprovement("{not valid json}")).toEqual({});
  });

  it("filters non-string triggers and caps at 5", () => {
    const text = '{"context_triggers": ["a", 2, "b", "c", "d", "e", "f"]}';
    expect(parseImprovement(text).context_triggers).toEqual(["a", "b", "c", "d", "e"]);
  });
});

describe("default export handler", () => {
  it("returns only the requested fields", async () => {
    stubCredentials("key");
    vi.stubGlobal(
      "fetch",
      mockAnthropicResponse('{"description": "Better desc", "use_for": "For X", "do_not_use_for": "Not Y"}')
    );
    const result = await improveSkill({ content: "body", weakAspects: ["description"], model: "m" });
    expect(result).toEqual({ description: "Better desc" });
  });

  it("rejects an invalid payload before calling the API", async () => {
    stubCredentials("key");
    const fetchMock = mockAnthropicResponse("{}");
    vi.stubGlobal("fetch", fetchMock);
    await expect(improveSkill({ content: "x", weakAspects: [], model: "m" })).rejects.toThrow(/Invalid request payload/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("surfaces a status-coded error without leaking the upstream body", async () => {
    stubCredentials("key");
    vi.stubGlobal("fetch", mockAnthropicResponse("", false, 429));
    await expect(
      improveSkill({ content: "body", weakAspects: ["description"], model: "m" })
    ).rejects.toThrow(/Anthropic API request failed \(status 429\)/);
  });
});
