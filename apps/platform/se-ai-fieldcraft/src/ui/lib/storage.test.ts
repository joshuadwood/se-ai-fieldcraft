import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { documentsClient } from "@dynatrace-sdk/client-document";
import { bumpVersion, normalizeSettings, defaultSettings, DEFAULT_SOURCES, DEFAULT_FEEDBACK_EMAIL, PROTECTED_SOURCES, recordDownloads, recordUsages, backfillUsageFromHistory, setAllDocumentsVisibility, listSkills } from "./storage";

vi.mock("@dynatrace-sdk/client-document", () => ({
  documentsClient: {
    listDocuments: vi.fn(),
    createDocument: vi.fn(),
    updateDocument: vi.fn(),
    updateDocumentContent: vi.fn(),
    deleteDocument: vi.fn(),
    downloadDocumentContent: vi.fn(),
  },
}));

afterEach(() => {
  vi.useRealTimers();
});

describe("bumpVersion", () => {
  it("starts a brand-new skill at version 1.0, anchored to the fallback date", () => {
    const result = bumpVersion(undefined, undefined, "2026-01-01T00:00:00.000Z");
    expect(result).toEqual({ version: "1.0", versionedAt: "2026-01-01T00:00:00.000Z" });
  });

  it("bumps the minor version for a same-day edit", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-05T15:00:00.000Z"));
    const result = bumpVersion("1.0", "2026-03-05T09:00:00.000Z", "2026-03-05T09:00:00.000Z");
    expect(result.version).toBe("1.1");
  });

  it("bumps the major version for a next-day edit", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-06T09:00:00.000Z"));
    const result = bumpVersion("1.1", "2026-03-05T09:00:00.000Z", "2026-03-05T09:00:00.000Z");
    expect(result.version).toBe("2.0");
  });

  it("does not carry the minor digit over 9 (1.9 -> 1.10, not 2.0)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-05T15:00:00.000Z"));
    const result = bumpVersion("1.9", "2026-03-05T09:00:00.000Z", "2026-03-05T09:00:00.000Z");
    expect(result.version).toBe("1.10");
  });

  it("falls back to fallbackDate for the day comparison when versionedAt is missing", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-05T15:00:00.000Z"));
    const result = bumpVersion("1.0", undefined, "2026-03-05T09:00:00.000Z");
    expect(result.version).toBe("1.1");
  });
});

describe("defaultSettings", () => {
  it("defaults to Claude Code with the built-in source list", () => {
    const settings = defaultSettings();
    expect(settings.defaultSource).toBe("Claude Code");
    expect(settings.sources).toEqual(DEFAULT_SOURCES);
  });

  it("defaults uploads to tenant-shared so a communal deployment shares its catalog", () => {
    expect(defaultSettings().documentVisibility).toBe("public");
  });

  it("returns a fresh array each call, not a shared reference", () => {
    const a = defaultSettings();
    const b = defaultSettings();
    expect(a.sources).not.toBe(b.sources);
  });
});

describe("normalizeSettings", () => {
  it("returns defaultSettings() when given null or undefined", () => {
    expect(normalizeSettings(null)).toEqual(defaultSettings());
    expect(normalizeSettings(undefined)).toEqual(defaultSettings());
  });

  it("always includes protected sources even if omitted from input", () => {
    const result = normalizeSettings({ sources: ["My Custom Source"] });
    for (const protectedSource of PROTECTED_SOURCES) {
      expect(result.sources).toContain(protectedSource);
    }
    expect(result.sources).toContain("My Custom Source");
  });

  it("falls back to the first resolved source when defaultSource isn't in the list", () => {
    const result = normalizeSettings({ defaultSource: "Not A Real Source", sources: ["Claude Code"] });
    expect(result.defaultSource).toBe(result.sources[0]);
  });

  it("filters blank/non-string entries out of customCategories and customPlatforms", () => {
    const result = normalizeSettings({ customCategories: ["Valid", "", "  ", "Also Valid"], customPlatforms: ["Web", 42 as unknown as string] });
    expect(result.customCategories).toEqual(["Valid", "Also Valid"]);
    expect(result.customPlatforms).toEqual(["Web"]);
  });

  it("only preserves documentVisibility 'public'; anything else defaults to private", () => {
    expect(normalizeSettings({ documentVisibility: "public" }).documentVisibility).toBe("public");
    expect(normalizeSettings({ documentVisibility: "private" }).documentVisibility).toBe("private");
    expect(normalizeSettings({}).documentVisibility).toBe("private");
  });

  it("defaults numeric graph-tuning fields when not numbers", () => {
    const result = normalizeSettings({});
    expect(result.pmiThreshold).toBe(0.4);
    expect(result.graphDepth).toBe(2);
    expect(result.autoRecomputeEvery).toBe(5);
    expect(result.promptsSinceLastRecompute).toBe(0);
  });

  it("preserves valid numeric graph-tuning fields", () => {
    const result = normalizeSettings({ pmiThreshold: 0.7, graphDepth: 4, autoRecomputeEvery: 10, promptsSinceLastRecompute: 3 });
    expect(result.pmiThreshold).toBe(0.7);
    expect(result.graphDepth).toBe(4);
    expect(result.autoRecomputeEvery).toBe(10);
    expect(result.promptsSinceLastRecompute).toBe(3);
  });

  it("defaults showIsolatedNodes to true when not a boolean", () => {
    expect(normalizeSettings({}).showIsolatedNodes).toBe(true);
    expect(normalizeSettings({ showIsolatedNodes: false }).showIsolatedNodes).toBe(false);
  });

  it("defaults feedbackEmail when missing or blank, and trims a valid one", () => {
    expect(normalizeSettings({}).feedbackEmail).toBe(DEFAULT_FEEDBACK_EMAIL);
    expect(normalizeSettings({ feedbackEmail: "   " }).feedbackEmail).toBe(DEFAULT_FEEDBACK_EMAIL);
    expect(normalizeSettings({ feedbackEmail: "  team@example.com  " }).feedbackEmail).toBe("team@example.com");
  });
});

// ── Mocked SDK-boundary tests ───────────────────────────────────────────────

function mockBlobDoc(id: string, name: string) {
  return { id, name, type: "se-ai-fieldcraft", version: "v1", isPrivate: true };
}

beforeEach(() => {
  vi.mocked(documentsClient.listDocuments).mockReset();
  vi.mocked(documentsClient.createDocument).mockReset();
  vi.mocked(documentsClient.updateDocument).mockReset();
  vi.mocked(documentsClient.updateDocumentContent).mockReset();
  vi.mocked(documentsClient.deleteDocument).mockReset();
  vi.mocked(documentsClient.downloadDocumentContent).mockReset();
});

describe("recordDownloads (batching)", () => {
  it("writes exactly once regardless of how many skill IDs are recorded", async () => {
    // Simulate an existing "skill-downloads" blob with no prior events.
    vi.mocked(documentsClient.listDocuments).mockResolvedValue({
      documents: [mockBlobDoc("downloads-1", "skill-downloads")],
    } as never);
    vi.mocked(documentsClient.downloadDocumentContent).mockResolvedValue(new Blob([JSON.stringify([])]) as never);
    vi.mocked(documentsClient.updateDocumentContent).mockResolvedValue(undefined as never);

    await recordDownloads(["a", "b", "c", "d", "e"]);

    expect(documentsClient.updateDocumentContent).toHaveBeenCalledTimes(1);
    const call = vi.mocked(documentsClient.updateDocumentContent).mock.calls[0][0] as { body: { content: Blob } };
    const written = JSON.parse(await call.body.content.text());
    expect(written).toHaveLength(5);
    expect(written.map((e: { skillId: string }) => e.skillId)).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("does nothing when given an empty list of skill IDs", async () => {
    await recordDownloads([]);
    expect(documentsClient.listDocuments).not.toHaveBeenCalled();
    expect(documentsClient.updateDocumentContent).not.toHaveBeenCalled();
  });
});

describe("recordUsages (prompt-save adoption KPI)", () => {
  it("appends one usage event per skill to the skill-usage blob in a single write", async () => {
    vi.mocked(documentsClient.listDocuments).mockResolvedValue({
      documents: [mockBlobDoc("usage-1", "skill-usage")],
    } as never);
    vi.mocked(documentsClient.downloadDocumentContent).mockResolvedValue(new Blob([JSON.stringify([])]) as never);
    vi.mocked(documentsClient.updateDocumentContent).mockResolvedValue(undefined as never);

    await recordUsages(["a", "b", "c"]);

    expect(documentsClient.updateDocumentContent).toHaveBeenCalledTimes(1);
    const call = vi.mocked(documentsClient.updateDocumentContent).mock.calls[0][0] as { body: { content: Blob } };
    const written = JSON.parse(await call.body.content.text());
    expect(written).toHaveLength(3);
    expect(written.map((e: { skillId: string }) => e.skillId)).toEqual(["a", "b", "c"]);
  });

  it("does nothing when no skills are referenced in the prompt", async () => {
    await recordUsages([]);
    expect(documentsClient.listDocuments).not.toHaveBeenCalled();
    expect(documentsClient.updateDocumentContent).not.toHaveBeenCalled();
  });
});

describe("backfillUsageFromHistory", () => {
  function wireBlobs(byName: Record<string, { docId: string; content: unknown } | null>) {
    vi.mocked(documentsClient.listDocuments).mockImplementation(async (params: unknown) => {
      const filter = (params as { filter?: string }).filter ?? "";
      for (const [name, blob] of Object.entries(byName)) {
        if (blob && filter.includes(`name == '${name}'`)) {
          return { documents: [mockBlobDoc(blob.docId, name)] } as never;
        }
      }
      return { documents: [] } as never;
    });
    vi.mocked(documentsClient.downloadDocumentContent).mockImplementation(async (params: unknown) => {
      const id = (params as { id: string }).id;
      const blob = Object.values(byName).find((b) => b && b.docId === id);
      return new Blob([JSON.stringify(blob ? blob.content : null)]) as never;
    });
    vi.mocked(documentsClient.updateDocumentContent).mockResolvedValue(undefined as never);
    vi.mocked(documentsClient.createDocument).mockResolvedValue({ id: "new" } as never);
  }

  it("seeds one usage event per historical skill reference, stamped at the prompt's createdAt", async () => {
    wireBlobs({
      "skill-usage-backfill": null, // marker absent → backfill runs
      "prompts": {
        docId: "prompts-1",
        content: [
          { id: "p1", name: "P1", sections: [], createdAt: "2026-01-01T00:00:00.000Z", skill_ids: ["a", "b"] },
          { id: "p2", name: "P2", sections: [], createdAt: "2026-01-02T00:00:00.000Z", skill_ids: ["a"] },
        ],
      },
      "skill-usage": { docId: "usage-1", content: [] },
    });

    const added = await backfillUsageFromHistory();

    expect(added).toBe(3);
    // The skill-usage blob is written once with the three seeded events.
    const usageWrite = vi.mocked(documentsClient.updateDocumentContent).mock.calls[0][0] as { body: { content: Blob } };
    const written = JSON.parse(await usageWrite.body.content.text());
    expect(written).toEqual([
      { skillId: "a", timestamp: "2026-01-01T00:00:00.000Z" },
      { skillId: "b", timestamp: "2026-01-01T00:00:00.000Z" },
      { skillId: "a", timestamp: "2026-01-02T00:00:00.000Z" },
    ]);
  });

  it("is idempotent — does nothing once the marker is set", async () => {
    wireBlobs({
      "skill-usage-backfill": { docId: "marker-1", content: { done: true } },
    });

    const added = await backfillUsageFromHistory();

    expect(added).toBe(0);
    expect(documentsClient.updateDocumentContent).not.toHaveBeenCalled();
    expect(documentsClient.createDocument).not.toHaveBeenCalled();
  });
});

describe("setAllDocumentsVisibility (secret protection)", () => {
  it("never exposes settings or anthropic-credentials, and re-privatizes an already-leaked secret", async () => {
    const docs = [
      { id: "skill-1", name: "some-skill", type: "se-ai-fieldcraft-skill", version: "v1", isPrivate: true },
      { id: "settings-1", name: "settings", type: "se-ai-fieldcraft", version: "v1", isPrivate: false }, // prior leak
      { id: "key-1", name: "anthropic-credentials", type: "se-ai-fieldcraft", version: "v1", isPrivate: true },
      { id: "prompts-1", name: "prompts", type: "se-ai-fieldcraft", version: "v1", isPrivate: true },
    ];
    vi.mocked(documentsClient.listDocuments).mockResolvedValue({ documents: docs, nextPageKey: undefined } as never);
    vi.mocked(documentsClient.updateDocument).mockResolvedValue(undefined as never);

    const count = await setAllDocumentsVisibility("se-ai-fieldcraft", true);

    const calls = vi.mocked(documentsClient.updateDocument).mock.calls.map((c) => c[0] as { id: string; body: { isPrivate: boolean } });
    // Only the non-sensitive blob (prompts) is toggled public.
    expect(count).toBe(1);
    expect(calls).toContainEqual({ id: "prompts-1", optimisticLockingVersion: "v1", body: { isPrivate: false } });
    // The already-public settings doc is forced back to private.
    expect(calls).toContainEqual({ id: "settings-1", optimisticLockingVersion: "v1", body: { isPrivate: true } });
    // Secrets are never made public.
    expect(calls.some((c) => (c.id === "settings-1" || c.id === "key-1") && c.body.isPrivate === false)).toBe(false);
    // The private key doc is left untouched.
    expect(calls.some((c) => c.id === "key-1")).toBe(false);
  });
});

describe("listSkills (legacy migration)", () => {
  it("migrates the legacy skills blob into per-skill documents and deletes it exactly once", async () => {
    const legacyItems = [
      { id: "old-1", name: "Old Skill One", description: "desc one", source: "Claude Code", content: "line1\nline2", uploadedAt: "2026-01-01T00:00:00.000Z" },
      { id: "old-2", name: "Old Skill Two", description: "desc two", source: "Claude Code", content: "line1", uploadedAt: "2026-01-01T00:00:00.000Z" },
    ];

    vi.mocked(documentsClient.listDocuments).mockImplementation(async (params: unknown) => {
      const filter = (params as { filter?: string }).filter ?? "";
      if (filter.includes("name == 'skills'")) {
        return { documents: [mockBlobDoc("legacy-1", "skills")] } as never;
      }
      // Unfiltered listAllAccessibleDocuments() calls (dedup check inside saveSkill,
      // and the final doc listing inside listSkills) — no pre-existing skill docs.
      return { documents: [] } as never;
    });
    vi.mocked(documentsClient.downloadDocumentContent).mockResolvedValue(new Blob([JSON.stringify(legacyItems)]) as never);
    vi.mocked(documentsClient.createDocument).mockResolvedValue({ id: "new-doc", version: "v1" } as never);
    vi.mocked(documentsClient.deleteDocument).mockResolvedValue(undefined as never);

    await listSkills();

    expect(documentsClient.createDocument).toHaveBeenCalledTimes(legacyItems.length);
    expect(documentsClient.deleteDocument).toHaveBeenCalledTimes(1);
    expect(documentsClient.deleteDocument).toHaveBeenCalledWith(
      expect.objectContaining({ id: "legacy-1" })
    );
  });

  it("does nothing when no legacy blob exists", async () => {
    vi.mocked(documentsClient.listDocuments).mockResolvedValue({ documents: [] } as never);

    const result = await listSkills();

    expect(result).toEqual([]);
    expect(documentsClient.deleteDocument).not.toHaveBeenCalled();
    expect(documentsClient.createDocument).not.toHaveBeenCalled();
  });
});
