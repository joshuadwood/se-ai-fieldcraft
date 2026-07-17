import { functions } from "@dynatrace-sdk/app-utils";

// The Anthropic key is no longer sent from the browser — App Functions read it
// server-side from the credentials document. Only the (non-secret) model is passed.
export interface EnrichConfig {
  model: string;
}

export const ANTHROPIC_MODELS = [
  { id: "claude-haiku-4-5-20251001", label: "Haiku 4.5 (fast, recommended)" },
  { id: "claude-sonnet-4-6",         label: "Sonnet 4.6" },
  { id: "claude-opus-4-7",           label: "Opus 4.7" },
] as const;

export const DEFAULT_ANTHROPIC_MODEL = ANTHROPIC_MODELS[0].id;

async function callEnrichFunction(
  type: "context_triggers" | "depends_on",
  content: string,
  existingNames: string[],
  config: EnrichConfig
): Promise<string[]> {
  try {
    const response = await functions.call("enrich-skill", {
      data: { type, content, existingNames, model: config.model },
    });
    return response.json() as Promise<string[]>;
  } catch (err: unknown) {
    // functions.call throws { message, cause: Response } on non-OK responses
    const cause = (err as { cause?: Response }).cause;
    if (cause instanceof Response) {
      const body = await cause.text().catch(() => "(no body)");
      throw new Error(`Function failed (${cause.status}): ${body.slice(0, 400)}`);
    }
    throw err;
  }
}

export async function enrichContextTriggers(
  content: string,
  config: EnrichConfig
): Promise<string[]> {
  return callEnrichFunction("context_triggers", content, [], config);
}

export async function enrichDependsOn(
  content: string,
  existingSkillNames: string[],
  config: EnrichConfig
): Promise<string[]> {
  if (existingSkillNames.length === 0) return [];
  return callEnrichFunction("depends_on", content, existingSkillNames, config);
}

// ── Feature 1: One-click improve ──────────────────────────────────────────────
export type ImprovableAspect = "description" | "use_for" | "do_not_use_for" | "triggers";

export interface SkillImprovement {
  description?: string;
  use_for?: string;
  do_not_use_for?: string;
  context_triggers?: string[];
}

// Asks the server-side function to draft fixes for the given weak quality aspects.
export async function improveSkill(
  content: string,
  weakAspects: ImprovableAspect[],
  config: EnrichConfig
): Promise<SkillImprovement> {
  if (weakAspects.length === 0) return {};
  try {
    const response = await functions.call("improve-skill", {
      data: { content, weakAspects, model: config.model },
    });
    return response.json() as Promise<SkillImprovement>;
  } catch (err: unknown) {
    const cause = (err as { cause?: Response }).cause;
    if (cause instanceof Response) {
      const body = await cause.text().catch(() => "(no body)");
      throw new Error(`Function failed (${cause.status}): ${body.slice(0, 400)}`);
    }
    throw err;
  }
}

export interface SkillRecommendation {
  skillId: string;
  skillName: string;
  reason: string;
}

export async function recommendSkills(
  tasksContent: string,
  skills: Array<{ id: string; name: string; context_triggers: string[] }>,
  config: EnrichConfig
): Promise<SkillRecommendation[]> {
  try {
    const response = await functions.call("recommend-skills", {
      data: { tasksContent, skills, model: config.model },
    });
    return response.json() as Promise<SkillRecommendation[]>;
  } catch (err: unknown) {
    const cause = (err as { cause?: Response }).cause;
    if (cause instanceof Response) {
      const body = await cause.text().catch(() => "(no body)");
      throw new Error(`Function failed (${cause.status}): ${body.slice(0, 400)}`);
    }
    throw err;
  }
}

// End-to-end check of the enrichment path: the App Function reads the stored
// key server-side and makes a tiny Anthropic call. Resolves on success; throws
// a descriptive error (missing key, invalid key, bad model) otherwise.
export async function checkAnthropicHealth(model: string): Promise<void> {
  try {
    await functions.call("anthropic-health", { data: { model } });
  } catch (err: unknown) {
    const cause = (err as { cause?: Response }).cause;
    if (cause instanceof Response) {
      const body = await cause.text().catch(() => "(no body)");
      throw new Error(`Function failed (${cause.status}): ${body.slice(0, 400)}`);
    }
    throw err;
  }
}
