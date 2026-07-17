import type { Skill } from "./storage";

// ── Feature 3: Skill consolidation ────────────────────────────────────────────
// Near-duplicate skills flagged by skillSimilarity can be merged into one. The
// merge is field-by-field so the user keeps the best of each; the removed skill's
// name is repointed out of every other skill's depends_on/references so the merge
// doesn't manufacture broken dependencies.

// Which field each side contributes to the merged survivor. The survivor keeps
// its own id/version/history; only content-bearing fields are pickable.
export type MergeField =
  | "name"
  | "description"
  | "category"
  | "tags"
  | "tools"
  | "context_triggers"
  | "depends_on"
  | "content"
  | "source"
  | "platform";

export type MergePick = "survivor" | "removed";

export type MergePicks = Partial<Record<MergeField, MergePick>>;

// Builds the merged skill. The survivor's identity (id, uploadedAt, version,
// versionHistory, references) is preserved; each pickable field takes the chosen
// side's value. Fields with no explicit pick default to the survivor's value.
export function mergeSkills(survivor: Skill, removed: Skill, picks: MergePicks): Skill {
  const pickOf = <T>(field: MergeField, s: T, r: T): T => (picks[field] === "removed" ? r : s);

  return {
    ...survivor,
    name: pickOf("name", survivor.name, removed.name),
    description: pickOf("description", survivor.description, removed.description),
    category: pickOf("category", survivor.category, removed.category),
    tags: pickOf("tags", survivor.tags ?? [], removed.tags ?? []),
    tools: pickOf("tools", survivor.tools ?? [], removed.tools ?? []),
    context_triggers: pickOf("context_triggers", survivor.context_triggers, removed.context_triggers),
    depends_on: pickOf("depends_on", survivor.depends_on, removed.depends_on),
    content: pickOf("content", survivor.content, removed.content),
    source: pickOf("source", survivor.source, removed.source),
    platform: pickOf("platform", survivor.platform, removed.platform),
  };
}

// After a merge, any OTHER skill that named the removed skill in its depends_on
// or references gets that name rewritten to the survivor's name. Returns only the
// skills that actually changed (so the caller patches the minimum set). Skips the
// survivor and removed skills themselves. If the survivor's name is already
// present alongside the removed one, the removed entry is dropped (dedup).
export function repointDependents(
  allSkills: Skill[],
  removedName: string,
  survivorName: string
): Skill[] {
  const changed: Skill[] = [];
  for (const s of allSkills) {
    if (s.name === removedName || s.name === survivorName) continue;

    const deps = s.depends_on ?? [];
    if (!deps.includes(removedName)) continue;

    const repointed = deps
      .map((d) => (d === removedName ? survivorName : d))
      .filter((d, i, arr) => arr.indexOf(d) === i); // dedup
    changed.push({ ...s, depends_on: repointed });
  }
  return changed;
}
