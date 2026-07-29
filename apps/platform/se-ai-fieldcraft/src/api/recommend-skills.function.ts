import { callAnthropicText } from "./_shared/anthropic";

type RecommendPayload = {
  tasksContent: string;
  skills: Array<{ id: string; name: string; context_triggers: string[] }>;
  model: string;
};

export interface SkillRecommendation {
  skillId: string;
  skillName: string;
  reason: string;
}

export function parseRecommendations(text: string): Array<{ skillId: string; skillName: string; reason: string }> {
  const match = text.match(/\[[\s\S]*?\]/);
  if (!match) return [];
  try {
    const arr = JSON.parse(match[0]) as unknown[];
    return arr
      .filter((v): v is Record<string, unknown> => typeof v === "object" && v !== null)
      .map((v) => ({
        skillId: typeof v.skillId === "string" ? v.skillId : "",
        skillName: typeof v.skillName === "string" ? v.skillName : "",
        reason: typeof v.reason === "string" ? v.reason : "",
      }))
      .filter((v) => v.skillId && v.skillName);
  } catch {
    return [];
  }
}

// Validates the untrusted client payload. Returns null when required fields are missing.
export function validatePayload(payload: unknown): RecommendPayload | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  if (typeof p.tasksContent !== "string" || p.tasksContent.length === 0) return null;
  if (typeof p.model !== "string" || p.model.length === 0) return null;
  if (!Array.isArray(p.skills)) return null;
  const skills = p.skills
    .filter((s): s is Record<string, unknown> => typeof s === "object" && s !== null)
    .map((s) => ({
      id: typeof s.id === "string" ? s.id : "",
      name: typeof s.name === "string" ? s.name : "",
      context_triggers: Array.isArray(s.context_triggers)
        ? s.context_triggers.filter((t): t is string => typeof t === "string")
        : [],
    }))
    .filter((s) => s.id && s.name);
  return { tasksContent: p.tasksContent, model: p.model, skills };
}

export default async function (payload: unknown = undefined): Promise<SkillRecommendation[]> {
  const p = validatePayload(payload);
  if (!p) return [];

  const skillList = p.skills
    .slice(0, 80)
    .map((s) => `- id: "${s.id}", name: "${s.name}", triggers: [${(s.context_triggers ?? []).map((t) => `"${t}"`).join(", ")}]`)
    .join("\n");

  const prompt = `You are a Claude Code skill recommender. Given the user's task context and a library of skills with their context triggers, return the top 5 most relevant skills as a JSON array.

Each item in the array must be: { "skillId": "<id>", "skillName": "<name>", "reason": "<one sentence why this skill fits>" }

Return ONLY the JSON array, nothing else. If no skills are relevant, return [].

Available skills:
${skillList}

User's task context:
${p.tasksContent.slice(0, 2000)}`;

  const text = await callAnthropicText(p.model, prompt, 1024);
  return parseRecommendations(text).slice(0, 5);
}
