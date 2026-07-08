type EnrichType = "context_triggers" | "depends_on";

type EnrichPayload = {
  type: EnrichType;
  content: string;
  existingNames?: string[];
  apiKey: string;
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

export default async function (payload: unknown = undefined): Promise<string[]> {
  const p = payload as EnrichPayload;

  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": p.apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: p.model,
      max_tokens: 512,
      messages: [{ role: "user", content: buildPrompt(p) }],
    }),
  });

  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`Anthropic API error ${resp.status}: ${err.slice(0, 200)}`);
  }

  const data = (await resp.json()) as {
    content: Array<{ type: string; text: string }>;
  };
  const text = data.content.find((c) => c.type === "text")?.text ?? "";
  const result = parseJsonArray(text);

  if (p.type === "context_triggers") {
    return result.slice(0, 5);
  }
  const nameSet = new Set(p.existingNames ?? []);
  return result.filter((n) => nameSet.has(n));
}
