export interface EnrichConfig {
  apiKey: string;
  model: string;
}

export const ANTHROPIC_MODELS = [
  { id: "claude-haiku-4-5-20251001", label: "Haiku 4.5 (fast, recommended)" },
  { id: "claude-sonnet-4-6",         label: "Sonnet 4.6" },
  { id: "claude-opus-4-7",           label: "Opus 4.7" },
] as const;

export const DEFAULT_ANTHROPIC_MODEL = ANTHROPIC_MODELS[0].id;

const ANTHROPIC_API = "https://api.anthropic.com/v1/messages";

async function callClaude(prompt: string, config: EnrichConfig): Promise<string> {
  const resp = await fetch(ANTHROPIC_API, {
    method: "POST",
    headers: {
      "x-api-key": config.apiKey,
      "anthropic-version": "2023-06-01",
      // Required for direct browser API calls
      "anthropic-dangerous-direct-browser-access": "true",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: 512,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`Anthropic API error ${resp.status}: ${err.slice(0, 200)}`);
  }
  const data = (await resp.json()) as {
    content: Array<{ type: string; text: string }>;
  };
  return data.content.find((c) => c.type === "text")?.text ?? "";
}

function parseJsonArray(text: string): string[] {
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

export async function enrichContextTriggers(
  content: string,
  config: EnrichConfig
): Promise<string[]> {
  const text = await callClaude(
    `Analyze this skill file and return exactly 3-5 short trigger phrases (each under 10 words) describing when a user would invoke this skill. Return ONLY a valid JSON array of strings, nothing else.\n\n${content.slice(0, 4000)}`,
    config
  );
  return parseJsonArray(text).slice(0, 5);
}

export async function enrichDependsOn(
  content: string,
  existingSkillNames: string[],
  config: EnrichConfig
): Promise<string[]> {
  if (existingSkillNames.length === 0) return [];
  const nameList = existingSkillNames.slice(0, 60).join(", ");
  const text = await callClaude(
    `Analyze this skill and identify which of the following existing skills it depends on or works best with. Return ONLY a valid JSON array of skill names chosen from the provided list, nothing else. Return [] if none apply.\n\nExisting skills: ${nameList}\n\nSkill:\n${content.slice(0, 3000)}`,
    config
  );
  const result = parseJsonArray(text);
  const nameSet = new Set(existingSkillNames);
  return result.filter((n) => nameSet.has(n));
}
