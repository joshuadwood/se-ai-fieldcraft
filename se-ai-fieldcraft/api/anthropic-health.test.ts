import { describe, it, expect, vi, afterEach } from "vitest";
import { documentsClient } from "@dynatrace-sdk/client-document";
import health, { validatePayload } from "./anthropic-health.function";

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

describe("validatePayload", () => {
  it("accepts a model string", () => {
    expect(validatePayload({ model: "m" })).toEqual({ model: "m" });
  });
  it("rejects missing/blank model", () => {
    expect(validatePayload({})).toBeNull();
    expect(validatePayload({ model: "" })).toBeNull();
    expect(validatePayload(null)).toBeNull();
  });
});

describe("default export handler", () => {
  it("resolves { ok: true } when the key works and the API responds", async () => {
    stubCredentials("key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ content: [{ type: "text", text: "OK" }] }),
    }));
    await expect(health({ model: "m" })).resolves.toEqual({ ok: true, model: "m" });
  });

  it("throws when no key is configured", async () => {
    stubCredentials(null);
    vi.stubGlobal("fetch", vi.fn());
    await expect(health({ model: "m" })).rejects.toThrow(/not configured/);
  });

  it("throws a status-coded error when the API rejects the key", async () => {
    stubCredentials("bad");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 401, text: async () => "unauthorized" }));
    await expect(health({ model: "m" })).rejects.toThrow(/status 401/);
  });

  it("rejects an invalid payload before calling the API", async () => {
    stubCredentials("key");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(health({})).rejects.toThrow(/Invalid request payload/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
