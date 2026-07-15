import type { Skill } from "./storage";

// ── Feature 4: Overlap / near-duplicate detection ─────────────────────────────
// Lexical (Jaccard) similarity over the significant tokens of a skill's name,
// description, and triggers. Deterministic and offline — no embeddings/API cost.
// Two skills scoring high are candidates for consolidation, which reduces the
// selection ambiguity a growing catalog accumulates.

// Common words + SKILL.md boilerplate that would otherwise inflate similarity.
const STOPWORDS = new Set([
  "the", "and", "for", "with", "to", "of", "in", "on", "or", "is", "a", "an", "this", "that",
  "when", "using", "use", "used", "do", "not", "skill", "skills", "via", "from", "into", "at",
  "it", "as", "by", "be", "are", "you", "your", "can", "will", "any", "all",
]);

export function tokenSet(skill: Skill): Set<string> {
  const text = `${skill.name} ${skill.description ?? ""} ${(skill.context_triggers ?? []).join(" ")}`;
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
  return new Set(tokens);
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const t of a) if (b.has(t)) intersection++;
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export interface SkillOverlap {
  a: Skill;
  b: Skill;
  score: number;
}

// All pairs scoring at/above threshold, strongest first. O(n²) — fine for a
// catalog of hundreds; each token set is computed once.
export function computeOverlaps(skills: Skill[], threshold = 0.45): SkillOverlap[] {
  const sets = skills.map((s) => tokenSet(s));
  const out: SkillOverlap[] = [];
  for (let i = 0; i < skills.length; i++) {
    for (let j = i + 1; j < skills.length; j++) {
      const score = jaccard(sets[i], sets[j]);
      if (score >= threshold) out.push({ a: skills[i], b: skills[j], score });
    }
  }
  return out.sort((x, y) => y.score - x.score);
}

export interface SimilarSkill {
  skill: Skill;
  score: number;
}

// Skills similar to one target, strongest first.
export function similarSkillsFor(skillId: string, skills: Skill[], threshold = 0.45): SimilarSkill[] {
  const target = skills.find((s) => s.id === skillId);
  if (!target) return [];
  const targetSet = tokenSet(target);
  return skills
    .filter((s) => s.id !== skillId)
    .map((s) => ({ skill: s, score: jaccard(targetSet, tokenSet(s)) }))
    .filter((r) => r.score >= threshold)
    .sort((a, b) => b.score - a.score);
}
