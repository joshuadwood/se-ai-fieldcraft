import type { Skill } from "./storage";

// ── Skill dependency references ───────────────────────────────────────────────
// `Skill.depends_on` holds skill **ids** (referential integrity — a rename can't
// orphan a dependency). For transition safety and to keep the broken-dependency
// affordance meaningful, an entry may also be a legacy/dangling name that no
// longer resolves; these helpers resolve id-first, then fall back to a
// case-insensitive name match, and otherwise report the reference as broken.

// Resolves a single depends_on entry to a catalog skill: by id first, then by
// case-insensitive name (covers pre-migration data). Returns null when neither
// matches — i.e. a genuinely broken dependency.
export function resolveDependency(dep: string, skills: Skill[]): Skill | null {
  const byId = skills.find((s) => s.id === dep);
  if (byId) return byId;
  const lower = dep.toLowerCase();
  return skills.find((s) => s.name.toLowerCase() === lower) ?? null;
}

// The display label for a depends_on entry: the resolved skill's current name,
// or the raw entry itself when it doesn't resolve (so a broken ref still shows
// something identifiable).
export function dependencyLabel(dep: string, skills: Skill[]): string {
  return resolveDependency(dep, skills)?.name ?? dep;
}

// Converts a list of skill NAMES (as returned by the enrich-skill function, which
// prompts Claude with names) into catalog ids. Unmatched names are dropped —
// enrichment only ever proposes names from the existing catalog, so a miss means
// the skill is gone. De-duplicated, order preserved.
export function namesToIds(names: string[], skills: Skill[]): string[] {
  const idByName = new Map<string, string>();
  for (const s of skills) idByName.set(s.name.toLowerCase(), s.id);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const name of names) {
    const id = idByName.get(name.toLowerCase());
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

// One-time migration helper (pure). Rewrites every skill's depends_on entries from
// names to ids where they resolve; already-id and unresolved entries are left
// as-is. Returns the rewritten skills and the ids of skills whose depends_on
// actually changed (so the caller persists only those). Dedup-only differences do
// not count as changed — not worth a write.
export function remapDependsOnToIds(skills: Skill[]): { skills: Skill[]; changedIds: Set<string> } {
  const idSet = new Set(skills.map((s) => s.id));
  const idByName = new Map<string, string>();
  for (const s of skills) idByName.set(s.name.toLowerCase(), s.id);

  const changedIds = new Set<string>();
  const out = skills.map((skill) => {
    const deps = skill.depends_on ?? [];
    if (deps.length === 0) return skill;
    let changed = false;
    const converted: string[] = [];
    const seen = new Set<string>();
    for (const dep of deps) {
      let entry = dep;
      if (!idSet.has(dep)) {
        const mapped = idByName.get(dep.toLowerCase());
        if (mapped) {
          entry = mapped;
          changed = true;
        }
      }
      if (!seen.has(entry)) {
        seen.add(entry);
        converted.push(entry);
      }
    }
    if (!changed) return skill;
    changedIds.add(skill.id);
    return { ...skill, depends_on: converted };
  });
  return { skills: out, changedIds };
}
