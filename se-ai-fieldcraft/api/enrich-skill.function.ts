import { callAnthropicText } from "./_shared/anthropic";

type EnrichType = "context_triggers" | "depends_on";

type EnrichPayload = {
  type: EnrichType;
  content: string;
  existingNames?: string[];
  model: string;
};

export function buildPrompt(p: EnrichPayload): string {
  if (p.type === "context_triggers") {
    return `Analyze this skill file and return exactly 3-5 short trigger phrases (each under 10 words) describing when a user would invoke this skill. Return ONLY a valid JSON array of strings, nothing else.\n\n${p.content.slice(0, 4000)}`;
  }
  const nameList = (p.existingNames ?? []).slice(0, 60).join(", ");
  return `Analyze this skill and identify which of the following existing skills it depends on or works best with. Return ONLY a valid JSON array of skill names chosen from the provided list, nothing else. Return [] if none apply.\n\nExisting skills: ${nameList}\n\nSkill:\n${p.content.slice(0, 3000)}`;
}

export function parseJsonArray(text: string): string[] {
  const match = text.match(/\[[\s\S]*?\]/);
  if (!match) return [];
  try {
    return (JSON.parse(match[0]) as unknown[])
      .filter((v) => typeof v === "string")
      .map((v) => String(v).trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

// Validates the untrusted client payload before use. Returns null when invalid.
export function validatePayload(payload: unknown): EnrichPayload | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  if (p.type !== "context_triggers" && p.type !== "depends_on") return null;
  if (typeof p.content !== "string" || p.content.length === 0) return null;
  if (typeof p.model !== "string" || p.model.length === 0) return null;
  const existingNames = Array.isArray(p.existingNames)
    ? p.existingNames.filter((n): n is string => typeof n === "string")
    : [];
  return { type: p.type, content: p.content, model: p.model, existingNames };
}

export default async function (payload: unknown = undefined): Promise<string[]> {
  const p = validatePayload(payload);
  if (!p) throw new Error("Invalid request payload");

  const text = await callAnthropicText(p.model, buildPrompt(p), 512);
  const result = parseJsonArray(text);

  if (p.type === "context_triggers") {
    return result.slice(0, 5);
  }
  const nameSet = new Set(p.existingNames ?? []);
  return result.filter((n) => nameSet.has(n));
}
