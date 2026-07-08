import { describe, it, expect, vi, afterEach } from "vitest";
import { documentsClient } from "@dynatrace-sdk/client-document";
import enrichSkill, { buildPrompt, parseJsonArray, validatePayload } from "./enrich-skill.function";

vi.mock("@dynatrace-sdk/client-document", () => ({
  documentsClient: {
    listDocuments: vi.fn(),
    downloadDocumentContent: vi.fn(),
  },
}));

// Make getAnthropicKey() resolve to a key by default (credentials doc present).
function stubCredentials(apiKey: string | null = "key") {
  vi.mocked(documentsClient.listDocuments).mockResolvedValue(
    (apiKey === null ? { documents: [] } : { documents: [{ id: "cred-1" }] }) as never
  );
  vi.mocked(documentsClient.downloadDocumentContent).mockResolvedValue(
    JSON.stringify({ apiKey }) as never
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("buildPrompt", () => {
  it("builds a context_triggers prompt asking for 3-5 phrases", () => {
    const prompt = buildPrompt({ type: "context_triggers", content: "Some skill content", model: "y" });
    expect(prompt).toContain("3-5 short trigger phrases");
    expect(prompt).toContain("Some skill content");
  });

  it("clamps content to 4000 characters for context_triggers", () => {
    const longContent = "a".repeat(5000);
    const prompt = buildPrompt({ type: "context_triggers", content: longContent, model: "y" });
    expect(prompt).toContain("a".repeat(4000));
    expect(prompt).not.toContain("a".repeat(4001));
  });

  it("builds a depends_on prompt listing the existing catalog names", () => {
    const prompt = buildPrompt({ type: "depends_on", content: "Some content", existingNames: ["Alpha", "Beta"], model: "y" });
    expect(prompt).toContain("Alpha, Beta");
    expect(prompt).toContain("Return [] if none apply");
  });

  it("clamps existingNames to the first 60 entries for depends_on", () => {
    const names = Array.from({ length: 100 }, (_, i) => `Skill${i}`);
    const prompt = buildPrompt({ type: "depends_on", content: "c", existingNames: names, model: "y" });
    expect(prompt).toContain("Skill59");
    expect(prompt).not.toContain("Skill60");
  });

  it("clamps content to 3000 characters for depends_on", () => {
    const longContent = "b".repeat(4000);
    const prompt = buildPrompt({ type: "depends_on", content: longContent, model: "y" });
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

describe("validatePayload", () => {
  it("accepts a well-formed context_triggers payload", () => {
    expect(validatePayload({ type: "context_triggers", content: "x", model: "m" })).toEqual({
      type: "context_triggers", content: "x", model: "m", existingNames: [],
    });
  });

  it("rejects unknown types, empty content, or missing model", () => {
    expect(validatePayload({ type: "evil", content: "x", model: "m" })).toBeNull();
    expect(validatePayload({ type: "context_triggers", content: "", model: "m" })).toBeNull();
    expect(validatePayload({ type: "context_triggers", content: "x" })).toBeNull();
    expect(validatePayload(null)).toBeNull();
    expect(validatePayload("nope")).toBeNull();
  });

  it("ignores a client-supplied apiKey (no longer part of the contract)", () => {
    const v = validatePayload({ type: "context_triggers", content: "x", model: "m", apiKey: "sneaky" });
    expect(v).not.toBeNull();
    expect(v as Record<string, unknown>).not.toHaveProperty("apiKey");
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
  it("returns up to 5 context_triggers from the model response", async () => {
    stubCredentials("key");
    vi.stubGlobal("fetch", mockAnthropicResponse('["trigger one", "trigger two"]'));
    const result = await enrichSkill({ type: "context_triggers", content: "content", model: "model" });
    expect(result).toEqual(["trigger one", "trigger two"]);
  });

  it("filters depends_on results down to only names present in existingNames", async () => {
    stubCredentials("key");
    vi.stubGlobal("fetch", mockAnthropicResponse('["Alpha", "NotInCatalog"]'));
    const result = await enrichSkill({ type: "depends_on", content: "content", existingNames: ["Alpha", "Beta"], model: "model" });
    expect(result).toEqual(["Alpha"]);
  });

  it("rejects an invalid payload before making any API call", async () => {
    stubCredentials("key");
    const fetchMock = mockAnthropicResponse("[]");
    vi.stubGlobal("fetch", fetchMock);
    await expect(enrichSkill({ type: "nope", content: "x", model: "m" })).rejects.toThrow(/Invalid request payload/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("throws when no Anthropic key is configured", async () => {
    stubCredentials(null);
    vi.stubGlobal("fetch", mockAnthropicResponse("[]"));
    await expect(
      enrichSkill({ type: "context_triggers", content: "content", model: "model" })
    ).rejects.toThrow(/not configured/);
  });

  it("returns a status-coded error without leaking the upstream body", async () => {
    stubCredentials("key");
    vi.stubGlobal("fetch", mockAnthropicResponse("", false, 429));
    await expect(
      enrichSkill({ type: "context_triggers", content: "content", model: "model" })
    ).rejects.toThrow(/Anthropic API request failed \(status 429\)/);
  });
});
