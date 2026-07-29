import type { Skill, UsageEvent, DownloadEvent } from "./storage";
import { computeSkillQuality } from "./skillQuality";

// ── Feature 4: Adoption analytics ─────────────────────────────────────────────
// Turns the raw usage/download event streams into the curation signals a growing
// catalog needs: which skills are dead weight (never referenced), which are the
// workhorses (most referenced), and which get downloaded but never actually used
// in a prompt (a discovery-vs-adoption gap). All pure and deterministic.

export interface SkillCount {
  skill: Skill;
  count: number;
}

function countBySkillId(events: Array<{ skillId: string }>): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of events) m.set(e.skillId, (m.get(e.skillId) ?? 0) + 1);
  return m;
}

// Skills never referenced in a saved prompt. Sorted by name for a stable list.
export function neverUsedSkills(skills: Skill[], usage: UsageEvent[]): Skill[] {
  const used = countBySkillId(usage);
  return skills
    .filter((s) => (used.get(s.id) ?? 0) === 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}

// Skills ordered by prompt-reference count, most-used first. Zero-use skills are
// excluded (they belong in neverUsedSkills). `limit` caps the list.
export function mostUsedSkills(skills: Skill[], usage: UsageEvent[], limit = 10): SkillCount[] {
  const used = countBySkillId(usage);
  return skills
    .map((s) => ({ skill: s, count: used.get(s.id) ?? 0 }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count || a.skill.name.localeCompare(b.skill.name))
    .slice(0, limit);
}

// Skills that have been downloaded but never used in a prompt — the discovery vs.
// adoption gap. Includes the download count for context, most-downloaded first.
export function downloadedNeverUsed(
  skills: Skill[],
  usage: UsageEvent[],
  downloads: DownloadEvent[]
): SkillCount[] {
  const used = countBySkillId(usage);
  const downloaded = countBySkillId(downloads);
  return skills
    .map((s) => ({ skill: s, count: downloaded.get(s.id) ?? 0 }))
    .filter((r) => r.count > 0 && (used.get(r.skill.id) ?? 0) === 0)
    .sort((a, b) => b.count - a.count || a.skill.name.localeCompare(b.skill.name));
}

export interface AdoptionSummary {
  totalSkills: number;
  neverUsedCount: number;
  adoptionGapCount: number; // downloaded but never used
  mostUsed: SkillCount | null;
  avgQuality: number; // 0–100, rounded
}

export function summarizeAdoption(
  skills: Skill[],
  usage: UsageEvent[],
  downloads: DownloadEvent[]
): AdoptionSummary {
  const mostUsed = mostUsedSkills(skills, usage, 1);
  const avgQuality =
    skills.length === 0
      ? 0
      : Math.round(
          skills.reduce((sum, s) => sum + computeSkillQuality(s, skills).score, 0) / skills.length
        );
  return {
    totalSkills: skills.length,
    neverUsedCount: neverUsedSkills(skills, usage).length,
    adoptionGapCount: downloadedNeverUsed(skills, usage, downloads).length,
    mostUsed: mostUsed[0] ?? null,
    avgQuality,
  };
}
