import { documentsClient } from "@dynatrace-sdk/client-document";

export interface Skill {
  id: string;
  name: string;
  description: string;
  source: string;
  category?: string;
  tags: string[];
  tools: string[];
  model?: string;
  summary: string;
  bodyLineCount: number;
  content: string;
  uploadedAt: string;
  // Computed at parse time (no API)
  token_weight?: number;
  tool_targets?: string[];
  // Anthropic-enriched at ingest time (one-time API call)
  context_triggers?: string[];
  depends_on?: string[];
}

export interface Section {
  id: string;
  name: string;
  content: string;
}

export interface PromptEntry {
  id: string;
  name: string;
  sections: Section[];
  createdAt: string;
}

export interface AppSettings {
  defaultSource: string;
  sources: string[];
  customCategories?: string[];
  sourcePaths?: Record<string, string>;
  sectionTemplates?: Record<string, string>;
  apiToken?: string;
  anthropicModel?: string;
}

export const PROTECTED_SOURCES = ["Claude Code", "Claude Chat", "Claude Cowork"] as const;

export const DEFAULT_SOURCES: string[] = [
  "Claude Code",
  "Claude Chat",
  "Claude Cowork",
  "Claude Code (Personal)",
  "Github CoPilot",
  "Other",
];

export function defaultSettings(): AppSettings {
  return { defaultSource: "Claude Code", sources: [...DEFAULT_SOURCES] };
}

export function normalizeSettings(settings: Partial<AppSettings> | null | undefined): AppSettings {
  const base = defaultSettings();
  if (!settings) return base;
  const sources = Array.isArray(settings.sources) && settings.sources.length > 0
    ? Array.from(new Set([...PROTECTED_SOURCES, ...settings.sources]))
    : base.sources;
  const customCategories = Array.isArray(settings.customCategories)
    ? settings.customCategories.filter((c) => typeof c === "string" && c.trim())
    : [];
  return {
    defaultSource: typeof settings.defaultSource === "string" && sources.includes(settings.defaultSource)
      ? settings.defaultSource
      : sources[0],
    sources,
    customCategories,
    sourcePaths: typeof settings.sourcePaths === "object" && settings.sourcePaths !== null
      ? settings.sourcePaths as Record<string, string>
      : {},
    sectionTemplates: typeof settings.sectionTemplates === "object" && settings.sectionTemplates !== null
      ? settings.sectionTemplates as Record<string, string>
      : {},
    apiToken: typeof settings.apiToken === "string" ? settings.apiToken : undefined,
    anthropicModel: typeof settings.anthropicModel === "string" ? settings.anthropicModel : undefined,
  };
}

const DOC_TYPE_BLOB = "se-ai-fieldcraft";
const DOC_TYPE_SKILL = "se-ai-fieldcraft-skill";
const DOC_NAME_SKILLS_LEGACY = "skills";
const DOC_NAME_PROMPTS = "prompts";
const DOC_NAME_SETTINGS = "settings";

interface DocRef {
  id: string;
  version: string;
}

function escapeFilterValue(value: string): string {
  return value.replace(/'/g, "''");
}

async function findBlob(name: string): Promise<DocRef | null> {
  const result = await documentsClient.listDocuments({
    filter: `type == '${escapeFilterValue(DOC_TYPE_BLOB)}' and name == '${escapeFilterValue(name)}'`,
    pageSize: 1,
  });
  const items = result.documents ?? [];
  if (items.length > 0) return { id: items[0].id!, version: items[0].version };
  return null;
}

async function readBlob<T>(name: string, fallback: T): Promise<T> {
  const doc = await findBlob(name);
  if (!doc) return fallback;
  const text = await readDocumentText(doc.id);
  return JSON.parse(text) as T;
}

async function writeBlob<T>(name: string, data: T): Promise<void> {
  const json = JSON.stringify(data);
  const blob = new Blob([json], { type: "application/json" });
  const existing = await findBlob(name);
  if (existing) {
    await documentsClient.updateDocumentContent({
      id: existing.id,
      optimisticLockingVersion: existing.version,
      body: { content: blob },
    });
  } else {
    await documentsClient.createDocument({
      body: { name, type: DOC_TYPE_BLOB, content: blob },
    });
  }
}

// ── Skills: one document per skill ────────────────────────────────────────────
async function readDocumentText(id: string): Promise<string> {
  const result: unknown = await documentsClient.downloadDocumentContent({ id });
  // Dynatrace SDK returns a Binary object with a .get(type) method.
  if (
    result &&
    typeof (result as { get?: (t: string) => unknown }).get === "function"
  ) {
    const binary = result as { get: (t: string) => unknown };
    try {
      const text = binary.get("text");
      if (typeof text === "string") return text;
      if (text instanceof Promise) {
        const resolved = await text;
        if (typeof resolved === "string") return resolved;
      }
    } catch (e) {
      console.warn("[storage] Binary.get('text') threw, trying blob:", e);
    }
    try {
      const blob = binary.get("blob") as Blob | Promise<Blob>;
      const resolvedBlob = blob instanceof Promise ? await blob : blob;
      return await resolvedBlob.text();
    } catch (e) {
      console.warn("[storage] Binary.get('blob') threw:", e);
    }
  }
  if (typeof Blob !== "undefined" && result instanceof Blob) {
    return await result.text();
  }
  if (typeof Response !== "undefined" && result instanceof Response) {
    return await result.text();
  }
  if (typeof result === "string") return result;
  if (result instanceof ArrayBuffer) {
    return new TextDecoder().decode(result);
  }
  throw new Error(
    `downloadDocumentContent returned unexpected type: ${
      result === null ? "null" : typeof result
    } (keys: ${result && typeof result === "object" ? Object.keys(result as object).join(",") : "n/a"})`
  );
}

async function listAllAccessibleDocuments(): Promise<
  Array<{ id: string; name: string; type: string; owner?: string; version: string }>
> {
  const collected: Array<{
    id: string;
    name: string;
    type: string;
    owner?: string;
    version: string;
  }> = [];
  let pageKey: string | undefined;
  do {
    const result = await documentsClient.listDocuments({
      pageSize: 1000,
      pageKey,
    });
    const items = result.documents ?? [];
    for (const doc of items) {
      if (!doc.id) continue;
      collected.push({
        id: doc.id,
        name: doc.name ?? "",
        type: doc.type ?? "",
        owner: doc.owner,
        version: doc.version,
      });
    }
    pageKey = result.nextPageKey ?? undefined;
  } while (pageKey);
  return collected;
}

export async function listSkills(): Promise<Skill[]> {
  await migrateLegacySkillsBundleIfPresent();

  console.info("[storage] listSkills() listing all documents (client-side filter)…");
  const allDocs = await listAllAccessibleDocuments();
  console.info(`[storage] listSkills() total accessible docs: ${allDocs.length}`);
  const typeCounts = new Map<string, number>();
  for (const d of allDocs) typeCounts.set(d.type, (typeCounts.get(d.type) ?? 0) + 1);
  console.info(
    `[storage] listSkills() types seen:`,
    Array.from(typeCounts.entries())
      .map(([t, n]) => `${t}=${n}`)
      .join(", ")
  );

  const skillDocs = allDocs.filter((d) => d.type === DOC_TYPE_SKILL);
  console.info(`[storage] listSkills() matched ${skillDocs.length} skill doc(s)`);

  const skills = await Promise.all(
    skillDocs.map(async (doc) => {
      try {
        const text = await readDocumentText(doc.id);
        const parsed = JSON.parse(text) as Skill;
        return { ...parsed, id: doc.id };
      } catch (e) {
        console.error(`[storage] Failed to read skill doc ${doc.id}:`, e);
        return null;
      }
    })
  );
  return (skills.filter(Boolean) as Skill[]).sort((a, b) =>
    a.uploadedAt < b.uploadedAt ? 1 : -1
  );
}

export async function debugListAllDocuments(): Promise<
  Array<{ id: string; name: string; type: string; owner?: string }>
> {
  return await listAllAccessibleDocuments();
}

export async function saveSkill(skill: Skill): Promise<Skill> {
  const json = JSON.stringify(skill);
  const blob = new Blob([json], { type: "application/json" });
  const safeName = skill.name.slice(0, 128);
  const safeDescription = (skill.description ?? "").slice(0, 256);

  console.info(`[storage] saveSkill("${safeName}") → checking for existing doc…`);
  const allDocs = await listAllAccessibleDocuments();
  const existing = allDocs.find(
    (d) => d.type === DOC_TYPE_SKILL && d.name === safeName
  );

  if (existing) {
    console.info(`[storage] saveSkill: updating existing doc ${existing.id}`);
    await documentsClient.updateDocumentContent({
      id: existing.id,
      optimisticLockingVersion: existing.version,
      body: { content: blob },
    });
    return { ...skill, id: existing.id };
  }

  console.info(`[storage] saveSkill: creating new doc for "${safeName}"`);
  const created = await documentsClient.createDocument({
    body: {
      name: safeName,
      type: DOC_TYPE_SKILL,
      content: blob,
      description: safeDescription,
    },
  });
  console.info(`[storage] saveSkill: created doc id=${created.id}`);
  return { ...skill, id: created.id ?? skill.id };
}

export async function getSkill(id: string): Promise<Skill | null> {
  try {
    const text = await readDocumentText(id);
    const parsed = JSON.parse(text) as Skill;
    return { ...parsed, id };
  } catch (e) {
    console.error(`[storage] getSkill(${id}) failed:`, e);
    return null;
  }
}

export async function patchSkill(skill: Skill): Promise<void> {
  const json = JSON.stringify(skill);
  const blob = new Blob([json], { type: "application/json" });
  const meta = await documentsClient.getDocumentMetadata({ id: skill.id });
  await documentsClient.updateDocumentContent({
    id: skill.id,
    optimisticLockingVersion: meta.version,
    body: { content: blob },
  });
}

export async function deleteSkill(id: string): Promise<void> {
  const meta = await documentsClient.getDocumentMetadata({ id });
  await documentsClient.deleteDocument({
    id,
    optimisticLockingVersion: meta.version,
  });
}

interface LegacySkill {
  id: string;
  name: string;
  description: string;
  source: string;
  content: string;
  uploadedAt: string;
}

async function migrateLegacySkillsBundleIfPresent(): Promise<void> {
  const legacy = await findBlob(DOC_NAME_SKILLS_LEGACY);
  if (!legacy) return;
  try {
    const text = await readDocumentText(legacy.id);
    const items = JSON.parse(text) as LegacySkill[];
    for (const item of items) {
      const skill: Skill = {
        ...item,
        category: undefined,
        tags: [],
        tools: [],
        model: undefined,
        summary: item.description,
        bodyLineCount: item.content.split("\n").length,
      };
      await saveSkill(skill);
    }
    await documentsClient.deleteDocument({
      id: legacy.id,
      optimisticLockingVersion: legacy.version,
    });
    console.info(`[storage] Migrated ${items.length} legacy skill(s).`);
  } catch (e) {
    console.warn("[storage] Legacy skill bundle migration failed:", e);
  }
}

// ── Prompts (singleton blob) ──────────────────────────────────────────────────
export async function loadPrompts(): Promise<PromptEntry[]> {
  try {
    return await readBlob<PromptEntry[]>(DOC_NAME_PROMPTS, []);
  } catch (e) {
    console.error("[storage] loadPrompts:", e);
    return [];
  }
}
export async function savePrompts(prompts: PromptEntry[]): Promise<void> {
  return writeBlob(DOC_NAME_PROMPTS, prompts);
}

// ── Settings (singleton blob) ─────────────────────────────────────────────────
export async function loadSettings(): Promise<AppSettings> {
  try {
    const raw = await readBlob<Partial<AppSettings>>(DOC_NAME_SETTINGS, {} as Partial<AppSettings>);
    return normalizeSettings(raw);
  } catch (e) {
    console.error("[storage] loadSettings:", e);
    return defaultSettings();
  }
}
export async function saveSettings(settings: AppSettings): Promise<void> {
  return writeBlob(DOC_NAME_SETTINGS, normalizeSettings(settings));
}

// ── Anthropic credentials (dedicated doc, separate from settings) ─────────────
// Stored apart from the settings blob to provide logical credential isolation.
// The DT Document API enforces the same platform access controls.
const DOC_NAME_ANTHROPIC = "anthropic-credentials";

export async function loadAnthropicKey(): Promise<string | null> {
  try {
    const raw = await readBlob<{ apiKey?: string }>(DOC_NAME_ANTHROPIC, {});
    return raw.apiKey ?? null;
  } catch {
    return null;
  }
}

export async function saveAnthropicKey(apiKey: string): Promise<void> {
  return writeBlob(DOC_NAME_ANTHROPIC, { apiKey });
}
