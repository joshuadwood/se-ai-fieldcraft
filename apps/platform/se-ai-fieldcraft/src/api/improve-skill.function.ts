import { callAnthropicText } from "./_shared/anthropic";

// ── Feature 1: One-click skill improvement ────────────────────────────────────
// Given a SKILL.md and the set of quality checks it fails (from skillQuality.ts),
// asks Claude to draft only the missing pieces: a tighter description, explicit
// USE FOR / DO NOT USE FOR guidance, and context triggers. Returns a structured
// object the UI shows as a reviewable diff — nothing is saved server-side.

// Aspects the model can fix with text. Matches the fixable QualityCheck ids.
const IMPROVABLE = ["description", "use_for", "do_not_use_for", "triggers"] as const;
type ImprovableAspect = (typeof IMPROVABLE)[number];

type ImprovePayload = {
  content: string;
  weakAspects: ImprovableAspect[];
  model: string;
};

export type SkillImprovement = {
  description?: string;
  use_for?: string;
  do_not_use_for?: string;
  context_triggers?: string[];
};

export function validatePayload(payload: unknown): ImprovePayload | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  if (typeof p.content !== "string" || p.content.length === 0) return null;
  if (typeof p.model !== "string" || p.model.length === 0) return null;
  const weakAspects = Array.isArray(p.weakAspects)
    ? p.weakAspects.filter((a): a is ImprovableAspect => IMPROVABLE.includes(a as ImprovableAspect))
    : [];
  if (weakAspects.length === 0) return null;
  return { content: p.content, weakAspects, model: p.model };
}

export function buildPrompt(p: ImprovePayload): string {
  const want = new Set(p.weakAspects);
  const asks: string[] = [];
  if (want.has("description"))
    asks.push(`- "description": a single specific sentence (40-200 chars) stating what this skill does and when to reach for it.`);
  if (want.has("use_for"))
    asks.push(`- "use_for": one sentence describing the concrete situations this skill is FOR.`);
  if (want.has("do_not_use_for"))
    asks.push(`- "do_not_use_for": one sentence describing situations this skill should NOT be used for.`);
  if (want.has("triggers"))
    asks.push(`- "context_triggers": an array of 3-5 short phrases (each under 10 words) describing when a user would invoke this skill.`);

  return `You are improving a Claude SKILL.md. Draft ONLY the fields listed below, grounded strictly in the skill's actual content — do not invent capabilities it doesn't have. Return ONLY a valid JSON object with exactly these keys, nothing else:\n${asks.join(
    "\n"
  )}\n\nSKILL.md:\n${p.content.slice(0, 4000)}`;
}

// Parses the first {...} object from the model text and keeps only the expected,
// correctly-typed fields. Returns {} on any malformed output.
export function parseImprovement(text: string): SkillImprovement {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return {};
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(match[0]) as Record<string, unknown>;
  } catch {
    return {};
  }
  const out: SkillImprovement = {};
  if (typeof obj.description === "string" && obj.description.trim()) out.description = obj.description.trim();
  if (typeof obj.use_for === "string" && obj.use_for.trim()) out.use_for = obj.use_for.trim();
  if (typeof obj.do_not_use_for === "string" && obj.do_not_use_for.trim())
    out.do_not_use_for = obj.do_not_use_for.trim();
  if (Array.isArray(obj.context_triggers)) {
    const triggers = obj.context_triggers
      .filter((t): t is string => typeof t === "string")
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 5);
    if (triggers.length) out.context_triggers = triggers;
  }
  return out;
}

export default async function (payload: unknown = undefined): Promise<SkillImprovement> {
  const p = validatePayload(payload);
  if (!p) throw new Error("Invalid request payload");

  const text = await callAnthropicText(p.model, buildPrompt(p), 1024);
  const improvement = parseImprovement(text);

  // Only return fields that were actually requested, so the UI never shows an
  // unsolicited edit the user didn't opt into.
  const want = new Set(p.weakAspects);
  const filtered: SkillImprovement = {};
  if (want.has("description")) filtered.description = improvement.description;
  if (want.has("use_for")) filtered.use_for = improvement.use_for;
  if (want.has("do_not_use_for")) filtered.do_not_use_for = improvement.do_not_use_for;
  if (want.has("triggers")) filtered.context_triggers = improvement.context_triggers;
  return filtered;
}
