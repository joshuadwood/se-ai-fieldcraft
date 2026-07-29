import { describe, it, expect, vi, afterEach } from "vitest";
import { documentsClient } from "@dynatrace-sdk/client-document";
import recommendSkills, { parseRecommendations, validatePayload } from "./recommend-skills.function";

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

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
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

describe("validatePayload", () => {
  const skills = [{ id: "1", name: "Alpha", context_triggers: ["deploying code"] }];

  it("accepts a well-formed payload and normalizes skills", () => {
    expect(validatePayload({ tasksContent: "task", skills, model: "m" })).toEqual({
      tasksContent: "task", model: "m", skills,
    });
  });

  it("rejects missing tasksContent, non-array skills, or missing model", () => {
    expect(validatePayload({ tasksContent: "", skills, model: "m" })).toBeNull();
    expect(validatePayload({ tasksContent: "task", skills: undefined, model: "m" })).toBeNull();
    expect(validatePayload({ tasksContent: "task", skills, model: "" })).toBeNull();
    expect(validatePayload(null)).toBeNull();
  });

  it("drops malformed skill entries", () => {
    const v = validatePayload({ tasksContent: "t", model: "m", skills: [{ id: "1", name: "Alpha" }, { name: "NoId" }] });
    expect(v?.skills).toEqual([{ id: "1", name: "Alpha", context_triggers: [] }]);
  });
});

describe("default export handler", () => {
  const skills = [{ id: "1", name: "Alpha", context_triggers: ["deploying code"] }];

  it("returns [] for an invalid payload without calling the API", async () => {
    stubCredentials("key");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await recommendSkills({ tasksContent: "", skills, model: "m" })).toEqual([]);
    expect(await recommendSkills({ tasksContent: "task", skills: undefined, model: "m" })).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns up to 5 recommendations from the model response", async () => {
    stubCredentials("key");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ content: [{ type: "text", text: '[{"skillId":"1","skillName":"Alpha","reason":"fits"}]' }] }),
      })
    );
    const result = await recommendSkills({ tasksContent: "deploy this", skills, model: "m" });
    expect(result).toEqual([{ skillId: "1", skillName: "Alpha", reason: "fits" }]);
  });

  it("throws when no Anthropic key is configured", async () => {
    stubCredentials(null);
    vi.stubGlobal("fetch", vi.fn());
    await expect(recommendSkills({ tasksContent: "deploy this", skills, model: "m" })).rejects.toThrow(/not configured/);
  });

  it("returns a status-coded error without leaking the upstream body", async () => {
    stubCredentials("key");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 500, text: async () => "server error" })
    );
    await expect(recommendSkills({ tasksContent: "deploy this", skills, model: "m" })).rejects.toThrow(
      /Anthropic API request failed \(status 500\)/
    );
  });
});
