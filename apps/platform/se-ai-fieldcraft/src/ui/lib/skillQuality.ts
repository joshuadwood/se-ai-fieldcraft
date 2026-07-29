import type { Skill } from "./storage";
import { computeTokenWeight } from "./skillParser";

// ── Feature 3: Per-skill quality score ────────────────────────────────────────
// Grades a SKILL.md on the properties that actually drive whether an agent picks
// it correctly: a specific description, explicit USE FOR / DO NOT USE FOR
// guidance, clear triggers, a reasonable size, and a non-colliding name.

export interface QualityCheck {
  id: string;
  label: string;
  pass: boolean;
  weight: number;
  detail: string;
}

export interface QualityResult {
  score: number; // 0–100
  grade: "good" | "fair" | "poor";
  checks: QualityCheck[];
}

const MIN_DESCRIPTION_CHARS = 40;
const MAX_REASONABLE_TOKENS = 8000;
const MIN_TRIGGERS = 3;

function hasMarker(haystack: string, re: RegExp): boolean {
  return re.test(haystack);
}

export function computeSkillQuality(skill: Skill, allSkills: Skill[]): QualityResult {
  const description = (skill.description ?? "").trim();
  const haystack = `${description}\n${skill.content ?? ""}`;
  const triggers = skill.context_triggers ?? [];
  const tokens = skill.token_weight ?? computeTokenWeight(skill.content ?? "");
  const nameCollisions = allSkills.filter((s) => s.name.toLowerCase() === skill.name.toLowerCase()).length;

  const checks: QualityCheck[] = [
    {
      id: "description",
      label: "Specific description",
      weight: 25,
      pass: description.length >= MIN_DESCRIPTION_CHARS,
      detail:
        description.length >= MIN_DESCRIPTION_CHARS
          ? `${description.length} chars`
          : `Only ${description.length} chars — too vague to disambiguate at selection time`,
    },
    {
      id: "use_for",
      label: "Has USE FOR guidance",
      weight: 15,
      pass: hasMarker(haystack, /use\s*for/i),
      detail: hasMarker(haystack, /use\s*for/i) ? "Present" : "No explicit 'USE FOR' cue",
    },
    {
      id: "do_not_use_for",
      label: "Has DO NOT USE FOR guidance",
      weight: 10,
      pass: hasMarker(haystack, /do\s*not\s*use\s*for/i),
      detail: hasMarker(haystack, /do\s*not\s*use\s*for/i) ? "Present" : "No 'DO NOT USE FOR' boundary",
    },
    {
      id: "triggers",
      label: `At least ${MIN_TRIGGERS} context triggers`,
      weight: 20,
      pass: triggers.length >= MIN_TRIGGERS,
      detail: triggers.length >= MIN_TRIGGERS ? `${triggers.length} triggers` : `${triggers.length} — enrich to add more`,
    },
    {
      id: "token_weight",
      label: "Reasonable size",
      weight: 15,
      pass: tokens <= MAX_REASONABLE_TOKENS,
      detail:
        tokens <= MAX_REASONABLE_TOKENS
          ? `~${tokens.toLocaleString()} tokens`
          : `~${tokens.toLocaleString()} tokens — heavy on the context budget`,
    },
    {
      id: "unique_name",
      label: "Unique name",
      weight: 15,
      pass: nameCollisions <= 1,
      detail: nameCollisions <= 1 ? "No collision" : `${nameCollisions} skills share this name`,
    },
  ];

  const totalWeight = checks.reduce((sum, c) => sum + c.weight, 0);
  const earned = checks.reduce((sum, c) => sum + (c.pass ? c.weight : 0), 0);
  const score = Math.round((earned / totalWeight) * 100);
  const grade: QualityResult["grade"] = score >= 80 ? "good" : score >= 50 ? "fair" : "poor";

  return { score, grade, checks };
}
