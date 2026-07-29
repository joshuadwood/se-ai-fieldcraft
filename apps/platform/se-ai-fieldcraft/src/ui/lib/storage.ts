import { documentsClient } from "@dynatrace-sdk/client-document";
import { remapDependsOnToIds } from "./skillRefs";

export interface SkillReference {
  filename: string;  // e.g. "guide.md"
  path: string;      // relative path within references/ dir
  content: string;
}

export interface SkillVersionSnapshot {
  version: string;
  versionedAt: string;
  source: string;
  category?: string;
  token_weight?: number;
  tool_targets?: string[];
  context_triggers?: string[];
  depends_on?: string[];
  referenceFilenames?: string[];
}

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
  // Versioning: same-day modification → minor bump; different day → major bump
  version?: string;    // e.g. "1.0", "1.1", "2.0"
  versionedAt?: string; // ISO timestamp of when this version was set
  // Computed at parse time (no API)
  token_weight?: number;
  tool_targets?: string[];
  // Anthropic-enriched at ingest time (one-time API call)
  context_triggers?: string[];
  depends_on?: string[];
  // Files from the skill's references/ subdirectory
  references?: SkillReference[];
  versionHistory?: SkillVersionSnapshot[];
  // User-set flags
  pinned?: boolean;
  platform?: string;
  // Mirrors the DT Document API isPrivate flag (false = public within tenant)
  isPublic?: boolean;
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
  skill_ids?: string[];
  section_placements?: Record<string, string>;
  persist_flagged?: string[];
}

export interface AppSettings {
  defaultSource: string;
  sources: string[];
  customCategories?: string[];
  customPlatforms?: string[];
  sourcePaths?: Record<string, string>;
  sectionTemplates?: Record<string, string>;
  apiToken?: string;
  anthropicModel?: string;
  autoRecommend?: boolean;
  documentVisibility?: "public" | "private";
  pmiThreshold?: number;
  graphDepth?: number;
  autoRecomputeEvery?: number;
  showIsolatedNodes?: boolean;
  promptsSinceLastRecompute?: number;
  feedbackEmail?: string;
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

export const DEFAULT_FEEDBACK_EMAIL = "josh.wood@dynatrace.com";

export function defaultSettings(): AppSettings {
  // Default to tenant-shared uploads so a communal (shared-tenant) deployment is a
  // shared catalog out of the box; secrets (settings, Anthropic key) are never made
  // public regardless — see SENSITIVE_DOC_NAMES. Individual skills can be toggled
  // back to private per-card.
  return { defaultSource: "Claude Code", sources: [...DEFAULT_SOURCES], documentVisibility: "public", feedbackEmail: DEFAULT_FEEDBACK_EMAIL };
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
  const customPlatforms = Array.isArray(settings.customPlatforms)
    ? settings.customPlatforms.filter((c) => typeof c === "string" && c.trim())
    : [];
  return {
    defaultSource: typeof settings.defaultSource === "string" && sources.includes(settings.defaultSource)
      ? settings.defaultSource
      : sources[0],
    sources,
    customCategories,
    customPlatforms,
    sourcePaths: typeof settings.sourcePaths === "object" && settings.sourcePaths !== null
      ? settings.sourcePaths as Record<string, string>
      : {},
    sectionTemplates: typeof settings.sectionTemplates === "object" && settings.sectionTemplates !== null
      ? settings.sectionTemplates as Record<string, string>
      : {},
    apiToken: typeof settings.apiToken === "string" ? settings.apiToken : undefined,
    anthropicModel: typeof settings.anthropicModel === "string" ? settings.anthropicModel : undefined,
    autoRecommend: typeof settings.autoRecommend === "boolean" ? settings.autoRecommend : false,
    documentVisibility: settings.documentVisibility === "public" ? "public" : "private",
    pmiThreshold: typeof settings.pmiThreshold === "number" ? settings.pmiThreshold : 0.4,
    graphDepth: typeof settings.graphDepth === "number" ? settings.graphDepth : 2,
    autoRecomputeEvery: typeof settings.autoRecomputeEvery === "number" ? settings.autoRecomputeEvery : 5,
    showIsolatedNodes: typeof settings.showIsolatedNodes === "boolean" ? settings.showIsolatedNodes : true,
    promptsSinceLastRecompute: typeof settings.promptsSinceLastRecompute === "number" ? settings.promptsSinceLastRecompute : 0,
    feedbackEmail: typeof settings.feedbackEmail === "string" && settings.feedbackEmail.trim()
      ? settings.feedbackEmail.trim()
      : DEFAULT_FEEDBACK_EMAIL,
  };
}

const DOC_TYPE_BLOB = "se-ai-fieldcraft";
const DOC_TYPE_SKILL = "se-ai-fieldcraft-skill";
const DOC_NAME_SKILLS_LEGACY = "skills";
const DOC_NAME_PROMPTS = "prompts";
const DOC_NAME_PROMPT_DRAFT = "prompt-draft";
const DOC_NAME_SETTINGS = "settings";
const DOC_NAME_GRAPH_EDGES = "graph-edges";
const DOC_NAME_GRAPH_CLUSTERS = "graph-clusters";
const DOC_NAME_GRAPH_CENTRALITY = "graph-centrality";
const DOC_NAME_COOCCURRENCE = "cooccurrence-matrix";
const DOC_NAME_ANTHROPIC = "anthropic-credentials";
const DOC_NAME_DEPENDS_MIGRATION = "depends-on-id-migration";
const DOC_NAME_DISCLAIMER = "disclaimer-dismissed";

// Blob documents that must stay per-user / private and NEVER be shared tenant-wide:
// secret-bearing ones (DT platform token in settings, the Anthropic key), plus the
// per-user disclaimer-dismissed preference (private ownership is what makes it
// per-user on a shared tenant). Bulk visibility operations always skip these and
// force them private.
const SENSITIVE_DOC_NAMES: ReadonlySet<string> = new Set([DOC_NAME_SETTINGS, DOC_NAME_ANTHROPIC, DOC_NAME_DISCLAIMER]);

function escapeFilterValue(value: string): string {
  return value.replace(/'/g, "''");
}

interface DocRef {
  id: string;
  version: string;
  isPrivate?: boolean;
}

async function findBlob(name: string): Promise<DocRef | null> {
  const result = await documentsClient.listDocuments({
    filter: `type == '${escapeFilterValue(DOC_TYPE_BLOB)}' and name == '${escapeFilterValue(name)}'`,
    pageSize: 1,
  });
  const items = result.documents ?? [];
  if (items.length > 0) return { id: items[0].id!, version: items[0].version, isPrivate: items[0].isPrivate };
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

// ── Versioning ────────────────────────────────────────────────────────────────
export function bumpVersion(
  currentVersion: string | undefined,
  versionedAt: string | undefined,
  fallbackDate: string
): { version: string; versionedAt: string } {
  const now = new Date().toISOString();
  if (!currentVersion) {
    // First time a version is assigned — start at 1.0 anchored to original date
    return { version: "1.0", versionedAt: fallbackDate };
  }
  const today = new Date().toDateString();
  const lastDate = new Date(versionedAt ?? fallbackDate).toDateString();
  const [maj, min] = currentVersion.split(".").map((n) => parseInt(n, 10) || 0);
  if (today === lastDate) {
    return { version: `${maj}.${min + 1}`, versionedAt: now };
  }
  return { version: `${maj + 1}.0`, versionedAt: now };
}

function makeSnapshot(skill: Skill): SkillVersionSnapshot {
  return {
    version: skill.version ?? "1.0",
    versionedAt: skill.versionedAt ?? skill.uploadedAt,
    source: skill.source,
    category: skill.category,
    token_weight: skill.token_weight,
    tool_targets: skill.tool_targets ?? [],
    context_triggers: skill.context_triggers ?? [],
    depends_on: skill.depends_on ?? [],
    referenceFilenames: (skill.references ?? []).map((r) => r.filename),
  };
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
  Array<{ id: string; name: string; type: string; owner?: string; version: string; isPrivate?: boolean }>
> {
  const collected: Array<{
    id: string;
    name: string;
    type: string;
    owner?: string;
    version: string;
    isPrivate?: boolean;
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
        isPrivate: doc.isPrivate,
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
        // Reflect the live DT Document isPrivate flag (overrides any stale stored value)
        return { ...parsed, id: doc.id, isPublic: doc.isPrivate === false };
      } catch (e) {
        console.error(`[storage] Failed to read skill doc ${doc.id}:`, e);
        return null;
      }
    })
  );
  const sorted = (skills.filter(Boolean) as Skill[]).sort((a, b) =>
    a.uploadedAt < b.uploadedAt ? 1 : -1
  );
  return await migrateDependsOnToIdsIfNeeded(sorted);
}

export async function debugListAllDocuments(): Promise<
  Array<{ id: string; name: string; type: string; owner?: string }>
> {
  return await listAllAccessibleDocuments();
}

export async function saveSkill(skill: Skill, isPublic = false): Promise<Skill> {
  const safeName = skill.name.slice(0, 128);
  const safeDescription = (skill.description ?? "").slice(0, 256);
  const now = new Date().toISOString();

  console.info(`[storage] saveSkill("${safeName}") → checking for existing doc…`);
  const allDocs = await listAllAccessibleDocuments();
  const existing = allDocs.find(
    (d) => d.type === DOC_TYPE_SKILL && d.name === safeName
  );

  if (existing) {
    // Re-upload: read current version and bump it
    let currentVersion: string | undefined;
    let currentVersionedAt: string | undefined;
    let existingSkill: Skill | undefined;
    try {
      const existingText = await readDocumentText(existing.id);
      existingSkill = JSON.parse(existingText) as Skill;
      currentVersion = existingSkill.version;
      currentVersionedAt = existingSkill.versionedAt;
    } catch {
      // If we can't read the existing skill, start fresh
    }
    const snapshot = existingSkill ? makeSnapshot(existingSkill) : undefined;
    const history = snapshot
      ? [...(existingSkill!.versionHistory ?? []), snapshot]
      : [];
    const { version, versionedAt } = bumpVersion(currentVersion ?? "1.0", currentVersionedAt, skill.uploadedAt);
    const updated = { ...skill, id: existing.id, version, versionedAt, versionHistory: history };
    const blob = new Blob([JSON.stringify(updated)], { type: "application/json" });
    console.info(`[storage] saveSkill: updating existing doc ${existing.id} → v${version}`);
    await documentsClient.updateDocumentContent({
      id: existing.id,
      optimisticLockingVersion: existing.version,
      body: { content: blob },
    });
    return updated;
  }

  // New skill: start at v1.0
  const versioned = { ...skill, version: "1.0", versionedAt: now, isPublic };
  const blob = new Blob([JSON.stringify(versioned)], { type: "application/json" });
  console.info(`[storage] saveSkill: creating new doc for "${safeName}" v1.0 (isPublic=${isPublic})`);
  const created = await documentsClient.createDocument({
    body: {
      name: safeName,
      type: DOC_TYPE_SKILL,
      content: blob,
      description: safeDescription,
    },
  });
  console.info(`[storage] saveSkill: created doc id=${created.id}`);
  if (isPublic) {
    await documentsClient.updateDocument({
      id: created.id!,
      optimisticLockingVersion: created.version,
      body: { isPrivate: false },
    });
  }
  return { ...versioned, id: created.id ?? skill.id };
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

export async function patchSkill(skill: Skill): Promise<Skill> {
  const existingText = await readDocumentText(skill.id);
  const existing = JSON.parse(existingText) as Skill;
  const snapshot = makeSnapshot(existing);
  const history = [...(existing.versionHistory ?? []), snapshot];
  const { version, versionedAt } = bumpVersion(existing.version, existing.versionedAt, existing.uploadedAt);
  const updated = { ...skill, version, versionedAt, versionHistory: history };
  const blob = new Blob([JSON.stringify(updated)], { type: "application/json" });
  const meta = await documentsClient.getDocumentMetadata({ id: skill.id });
  await documentsClient.updateDocumentContent({
    id: skill.id,
    optimisticLockingVersion: meta.version,
    body: { content: blob },
  });
  return updated;
}

export async function deleteSkill(id: string): Promise<void> {
  const meta = await documentsClient.getDocumentMetadata({ id });
  await documentsClient.deleteDocument({
    id,
    optimisticLockingVersion: meta.version,
  });
}

export async function setSkillVisibility(id: string, isPublic: boolean): Promise<void> {
  const meta = await documentsClient.getDocumentMetadata({ id });
  await documentsClient.updateDocument({
    id,
    optimisticLockingVersion: meta.version,
    body: { isPrivate: !isPublic },
  });
}

export async function setAllDocumentsVisibility(
  type: string,
  isPublic: boolean,
  onProgress?: (done: number, total: number) => void
): Promise<number> {
  const allDocs = await listAllAccessibleDocuments();
  // Never expose secret-bearing documents (DT platform token in settings, the
  // Anthropic key) — skip them entirely so a bulk "make public" can't leak them,
  // and force any that are already public back to private (remediates a prior leak).
  for (const doc of allDocs) {
    if (SENSITIVE_DOC_NAMES.has(doc.name) && doc.isPrivate === false) {
      try {
        await documentsClient.updateDocument({
          id: doc.id,
          optimisticLockingVersion: doc.version,
          body: { isPrivate: true },
        });
      } catch (e) {
        console.warn(`[storage] setAllDocumentsVisibility: re-privatize failed for ${doc.id}:`, e);
      }
    }
  }
  const targets = allDocs.filter((d) => d.type === type && !SENSITIVE_DOC_NAMES.has(d.name));
  let done = 0;
  for (const doc of targets) {
    try {
      await documentsClient.updateDocument({
        id: doc.id,
        optimisticLockingVersion: doc.version,
        body: { isPrivate: !isPublic },
      });
    } catch (e) {
      console.warn(`[storage] setAllDocumentsVisibility: failed for ${doc.id}:`, e);
    }
    done++;
    onProgress?.(done, targets.length);
  }
  return done;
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

// One-time migration of depends_on from names to ids (referential integrity so a
// rename can't orphan a dependency). Runs at most once, guarded by a marker blob;
// persists only the skills whose depends_on actually changed, without bumping the
// version (it's a format migration, not a user edit). Returns the in-memory
// migrated skills so the first load already reflects ids. Unresolved names are
// preserved — the read path still resolves those by name for transition safety.
async function migrateDependsOnToIdsIfNeeded(skills: Skill[]): Promise<Skill[]> {
  // Nothing to migrate on an empty catalog — and don't set the marker prematurely,
  // so the migration still runs once real skills exist.
  if (skills.length === 0) return skills;

  let marker: { done: boolean };
  try {
    marker = await readBlob<{ done: boolean }>(DOC_NAME_DEPENDS_MIGRATION, { done: false });
  } catch {
    return skills;
  }
  if (marker.done) return skills;

  const { skills: remapped, changedIds } = remapDependsOnToIds(skills);
  const byId = new Map(remapped.map((s) => [s.id, s]));
  for (const id of changedIds) {
    const updated = byId.get(id);
    if (!updated) continue;
    try {
      const meta = await documentsClient.getDocumentMetadata({ id });
      const blob = new Blob([JSON.stringify(updated)], { type: "application/json" });
      await documentsClient.updateDocumentContent({
        id,
        optimisticLockingVersion: meta.version,
        body: { content: blob },
      });
    } catch (e) {
      // Non-fatal: the read path resolves names too, so a failed write still works.
      console.warn(`[storage] depends_on → id migration failed for ${id}:`, e);
    }
  }
  try {
    await writeBlob(DOC_NAME_DEPENDS_MIGRATION, { done: true });
  } catch (e) {
    console.warn("[storage] could not set depends_on migration marker:", e);
  }
  if (changedIds.size > 0) {
    console.info(`[storage] Migrated depends_on → ids for ${changedIds.size} skill(s).`);
  }
  return remapped;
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

export async function loadPromptsVisibility(): Promise<boolean | null> {
  const doc = await findBlob(DOC_NAME_PROMPTS);
  if (!doc) return null;
  return doc.isPrivate === false; // true = public, false = private, null = not created yet
}

export async function setPromptsVisibility(isPublic: boolean): Promise<void> {
  const doc = await findBlob(DOC_NAME_PROMPTS);
  if (!doc) return;
  await documentsClient.updateDocument({
    id: doc.id,
    optimisticLockingVersion: doc.version,
    body: { isPrivate: !isPublic },
  });
}

// ── Working-copy autosave (separate doc from the history list) ─────────────────
export interface PromptDraft {
  name: string;
  sections: Section[];
  persistFlagged?: string[];
  updatedAt: string;
}

export async function loadPromptDraft(): Promise<PromptDraft | null> {
  try {
    const draft = await readBlob<PromptDraft | null>(DOC_NAME_PROMPT_DRAFT, null);
    return draft && typeof draft === "object" ? draft : null;
  } catch (e) {
    console.error("[storage] loadPromptDraft:", e);
    return null;
  }
}

export async function savePromptDraft(draft: PromptDraft): Promise<void> {
  return writeBlob(DOC_NAME_PROMPT_DRAFT, draft);
}

export async function clearPromptDraft(): Promise<void> {
  return writeBlob(DOC_NAME_PROMPT_DRAFT, null);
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
// DOC_NAME_ANTHROPIC is declared with the other doc-name constants above so the
// sensitive-doc denylist can reference it.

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

// ── Disclaimer acknowledgement (per-user, private blob) ───────────────────────
// Persisted in the Document API (not localStorage) so a user's "Don't show this
// again" choice follows them across devices. Private by ownership → per-user.
export async function loadDisclaimerDismissed(): Promise<boolean> {
  try {
    const doc = await readBlob<{ dismissed?: boolean }>(DOC_NAME_DISCLAIMER, {});
    return doc.dismissed === true;
  } catch {
    return false; // on error, err toward showing the notice
  }
}

export async function saveDisclaimerDismissed(): Promise<void> {
  return writeBlob(DOC_NAME_DISCLAIMER, { dismissed: true });
}

// ── Download events (singleton blob) ─────────────────────────────────────────
export interface DownloadEvent {
  skillId: string;
  timestamp: string;
}

const DOC_NAME_DOWNLOADS = "skill-downloads";

export async function loadDownloadEvents(): Promise<DownloadEvent[]> {
  try {
    return await readBlob<DownloadEvent[]>(DOC_NAME_DOWNLOADS, []);
  } catch {
    return [];
  }
}

export async function recordDownload(skillId: string): Promise<void> {
  const events = await loadDownloadEvents();
  events.push({ skillId, timestamp: new Date().toISOString() });
  await writeBlob(DOC_NAME_DOWNLOADS, events);
}

export async function recordDownloads(skillIds: string[]): Promise<void> {
  if (skillIds.length === 0) return;
  const events = await loadDownloadEvents();
  const ts = new Date().toISOString();
  for (const skillId of skillIds) events.push({ skillId, timestamp: ts });
  await writeBlob(DOC_NAME_DOWNLOADS, events);
}

// ── Usage events (singleton blob) ────────────────────────────────────────────
// A "usage" is recorded for every skill referenced in a prompt that is saved to
// history — the adoption counterpart to downloads.
export interface UsageEvent {
  skillId: string;
  timestamp: string;
}

const DOC_NAME_USAGE = "skill-usage";

export async function loadUsageEvents(): Promise<UsageEvent[]> {
  try {
    return await readBlob<UsageEvent[]>(DOC_NAME_USAGE, []);
  } catch {
    return [];
  }
}

export async function recordUsages(skillIds: string[]): Promise<void> {
  if (skillIds.length === 0) return;
  const events = await loadUsageEvents();
  const ts = new Date().toISOString();
  for (const skillId of skillIds) events.push({ skillId, timestamp: ts });
  await writeBlob(DOC_NAME_USAGE, events);
}

// One-time seeding of usage events from existing prompt history, so the KPI
// reflects prompts saved before usage tracking existed. Guarded by a marker
// blob so it runs at most once — subsequent saves append via recordUsages.
// Each historical skill reference becomes a usage event stamped at the prompt's
// createdAt. Returns the number of events backfilled.
const DOC_NAME_USAGE_BACKFILL = "skill-usage-backfill";

export async function backfillUsageFromHistory(): Promise<number> {
  const marker = await readBlob<{ done: boolean }>(DOC_NAME_USAGE_BACKFILL, { done: false });
  if (marker.done) return 0;

  const history = await loadPrompts();
  const events = await loadUsageEvents();
  let added = 0;
  for (const entry of history) {
    for (const skillId of entry.skill_ids ?? []) {
      events.push({ skillId, timestamp: entry.createdAt });
      added++;
    }
  }
  if (added > 0) await writeBlob(DOC_NAME_USAGE, events);
  await writeBlob(DOC_NAME_USAGE_BACKFILL, { done: true });
  return added;
}

// ── Graph data (singleton blobs) ──────────────────────────────────────────────
export interface StoredGraphEdge {
  source_id: string;
  target_id: string;
  relationship_type: string;
  pmi_score: number;
  co_occurrence_count: number;
  derived_by: "behavioral" | "declared";
  confidence: "high" | "medium" | "low";
}

export interface StoredCluster {
  cluster_id: string;
  cluster_name: string;
  custom_name?: string;
  skill_ids: string[];
  avg_pmi: number;
  computed_at: string;
}

export interface CooccurrenceMatrix {
  matrix: Record<string, Record<string, number>>;
  skill_frequency: Record<string, number>;
  total_prompts: number;
  computed_at: string;
}

export async function loadGraphEdges(): Promise<StoredGraphEdge[]> {
  try { return await readBlob<StoredGraphEdge[]>(DOC_NAME_GRAPH_EDGES, []); }
  catch { return []; }
}
export async function saveGraphEdges(edges: StoredGraphEdge[]): Promise<void> {
  return writeBlob(DOC_NAME_GRAPH_EDGES, edges);
}

export async function loadGraphClusters(): Promise<StoredCluster[]> {
  try { return await readBlob<StoredCluster[]>(DOC_NAME_GRAPH_CLUSTERS, []); }
  catch { return []; }
}
export async function saveGraphClusters(clusters: StoredCluster[]): Promise<void> {
  return writeBlob(DOC_NAME_GRAPH_CLUSTERS, clusters);
}

export async function loadCooccurrenceMatrix(): Promise<CooccurrenceMatrix | null> {
  try {
    const data = await readBlob<CooccurrenceMatrix | null>(DOC_NAME_COOCCURRENCE, null);
    return data;
  } catch { return null; }
}
export async function saveCooccurrenceMatrix(data: CooccurrenceMatrix): Promise<void> {
  return writeBlob(DOC_NAME_COOCCURRENCE, data);
}

// ── Graph centrality (keystone skills) ────────────────────────────────────────
export interface CentralityScore {
  pageRank: number;
  betweenness: number;
  score: number;
}
export interface StoredCentrality {
  scores: Record<string, CentralityScore>;
  computed_at: string;
}

export async function loadGraphCentrality(): Promise<StoredCentrality | null> {
  try { return await readBlob<StoredCentrality | null>(DOC_NAME_GRAPH_CENTRALITY, null); }
  catch { return null; }
}
export async function saveGraphCentrality(data: StoredCentrality): Promise<void> {
  return writeBlob(DOC_NAME_GRAPH_CENTRALITY, data);
}

export async function renameCluster(clusterId: string, name: string): Promise<void> {
  const clusters = await loadGraphClusters();
  const updated = clusters.map((c) =>
    c.cluster_id === clusterId ? { ...c, custom_name: name } : c
  );
  await saveGraphClusters(updated);
}

// ── Binary assets (skill_watcher binaries + config) ───────────────────────────
const DOC_TYPE_BINARY = "se-ai-fieldcraft-binary";

export interface BinaryAsset {
  id: string;
  name: string;
  filename: string;
  info: string;
  updatedAt: string;
}

export async function listBinaryAssets(): Promise<BinaryAsset[]> {
  const all = await listAllAccessibleDocuments();
  const assets: BinaryAsset[] = [];
  for (const doc of all) {
    if (doc.type !== DOC_TYPE_BINARY) continue;
    let filename = doc.name;
    let info = "";
    try {
      const parsed = JSON.parse(doc.name); // fallback if name is JSON
      filename = parsed.filename ?? doc.name;
      info = parsed.info ?? "";
    } catch { /* name is a plain string */ }
    // description field holds JSON: {"filename":"…","info":"…"}
    // It's not in the list response — derive from known names
    const knownFilenames: Record<string, { filename: string; info: string }> = {
      "skill-watcher-linux":   { filename: "skill_watcher",      info: "Linux x86-64 standalone binary" },
      "skill-watcher-windows": { filename: "skill_watcher.exe",  info: "Windows x86-64 standalone binary" },
      "skill-watcher-config":  { filename: "skill_watcher.toml", info: "Configuration file template" },
    };
    const known = knownFilenames[doc.name];
    if (known) { filename = known.filename; info = known.info; }
    assets.push({
      id: doc.id,
      name: doc.name,
      filename,
      info,
      updatedAt: "",
    });
  }
  return assets;
}

async function readDocumentBlob(id: string): Promise<Blob> {
  const result: unknown = await documentsClient.downloadDocumentContent({ id });
  if (result && typeof (result as { get?: (t: string) => unknown }).get === "function") {
    const binary = result as { get: (t: string) => unknown };
    const blob = binary.get("blob") as Blob | Promise<Blob>;
    return blob instanceof Promise ? await blob : blob;
  }
  if (typeof Blob !== "undefined" && result instanceof Blob) return result;
  if (typeof Response !== "undefined" && result instanceof Response) return await result.blob();
  if (result instanceof ArrayBuffer) return new Blob([result]);
  throw new Error(`downloadDocumentContent returned unexpected type for binary: ${typeof result}`);
}

export async function downloadBinaryAsset(asset: BinaryAsset): Promise<void> {
  const blob = await readDocumentBlob(asset.id);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = asset.filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
