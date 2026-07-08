type RecommendPayload = {
  tasksContent: string;
  skills: Array<{ id: string; name: string; context_triggers: string[] }>;
  apiKey: string;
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
        skillId: String(v.skillId ?? ""),
        skillName: String(v.skillName ?? ""),
        reason: String(v.reason ?? ""),
      }))
      .filter((v) => v.skillId && v.skillName);
  } catch {
    return [];
  }
}

export default async function (payload: unknown = undefined): Promise<SkillRecommendation[]> {
  try {
    const p = payload as RecommendPayload;

    if (!p?.apiKey || !Array.isArray(p?.skills) || !p?.tasksContent) {
      return [];
    }

    if (typeof fetch === "undefined") {
      throw new Error("fetch is not available in this runtime. Ensure the DT App Function runtime supports outbound HTTP.");
    }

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

    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": p.apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: p.model,
        max_tokens: 1024,
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!resp.ok) {
      const err = await resp.text().catch(() => "");
      throw new Error(`Anthropic API error ${resp.status}: ${err.slice(0, 200)}`);
    }

    const data = (await resp.json()) as {
      content: Array<{ type: string; text: string }>;
    };
    const text = data.content.find((c) => c.type === "text")?.text ?? "";
    return parseRecommendations(text).slice(0, 5);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    throw new Error(`Recommendation failed: ${msg}`);
  }
}
