import type { Skill, StoredGraphEdge } from "./storage";

// ── Feature 1: "Used together" suggestions ────────────────────────────────────
// Given the skills already referenced in a prompt, surface catalog skills that
// relate to them via the topology graph (co-occurrence, declared depends, or
// references) but aren't referenced yet — ranked strongest-first.

export interface SkillSuggestion {
  skill: Skill;
  score: number;
  reason: string;
}

function suggestionScore(edge: StoredGraphEdge): number {
  // Declared edges are stronger signal than behavioral co-occurrence.
  if (edge.relationship_type === "depends_on") return 1.5;
  if (edge.relationship_type === "references") return 1.2;
  return edge.pmi_score; // co_occurs_with, already normalized to [0,1]
}

export function suggestRelatedSkills(
  referencedIds: string[],
  edges: StoredGraphEdge[],
  skills: Skill[],
  limit = 6
): SkillSuggestion[] {
  const refSet = new Set(referencedIds);
  if (refSet.size === 0) return [];
  const byId = new Map(skills.map((s) => [s.id, s]));
  const best = new Map<string, { score: number; reason: string }>();

  for (const edge of edges) {
    const srcRef = refSet.has(edge.source_id);
    const tgtRef = refSet.has(edge.target_id);
    // Candidate = the endpoint that is NOT already referenced, when the other IS.
    if (srcRef === tgtRef) continue;
    const candidateId = srcRef ? edge.target_id : edge.source_id;
    const anchorId = srcRef ? edge.source_id : edge.target_id;
    const candidate = byId.get(candidateId);
    if (!candidate) continue; // skips ref: pseudo-nodes and unknown ids
    const anchorName = byId.get(anchorId)?.name ?? "a referenced skill";

    const score = suggestionScore(edge);
    const reason =
      edge.relationship_type === "depends_on"
        ? `Dependency link with ${anchorName}`
        : edge.relationship_type === "references"
          ? `Referenced alongside ${anchorName}`
          : `Often used with ${anchorName} (PMI ${edge.pmi_score.toFixed(2)})`;

    const prev = best.get(candidateId);
    if (!prev || score > prev.score) best.set(candidateId, { score, reason });
  }

  return [...best.entries()]
    .map(([id, v]) => ({ skill: byId.get(id)!, score: v.score, reason: v.reason }))
    .sort((a, b) => b.score - a.score || a.skill.name.localeCompare(b.skill.name))
    .slice(0, limit);
}

// ── Feature 2: Dependency-completeness check ──────────────────────────────────
// For every referenced skill, its declared depends_on targets that exist in the
// catalog but aren't themselves referenced — the silent gap in a CLAUDE.md.

export interface MissingDependency {
  missing: Skill;
  requiredBy: Skill[];
}

export function findMissingDependencies(referencedIds: string[], skills: Skill[]): MissingDependency[] {
  const refSet = new Set(referencedIds);
  const byName = new Map(skills.map((s) => [s.name.toLowerCase(), s]));
  const byMissingId = new Map<string, { missing: Skill; requiredBy: Skill[] }>();

  for (const id of referencedIds) {
    const skill = skills.find((s) => s.id === id);
    if (!skill) continue;
    for (const depName of skill.depends_on ?? []) {
      const dep = byName.get(depName.toLowerCase());
      if (!dep || refSet.has(dep.id) || dep.id === skill.id) continue; // unknown, already in, or self
      const entry = byMissingId.get(dep.id);
      if (entry) {
        if (!entry.requiredBy.some((s) => s.id === skill.id)) entry.requiredBy.push(skill);
      } else {
        byMissingId.set(dep.id, { missing: dep, requiredBy: [skill] });
      }
    }
  }

  return [...byMissingId.values()].sort((a, b) => a.missing.name.localeCompare(b.missing.name));
}
