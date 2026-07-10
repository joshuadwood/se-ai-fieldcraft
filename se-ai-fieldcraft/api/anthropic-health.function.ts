import { callAnthropicText } from "./_shared/anthropic";

type HealthPayload = { model: string };

export interface HealthResult {
  ok: boolean;
  model: string;
}

export function validatePayload(payload: unknown): HealthPayload | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  if (typeof p.model !== "string" || p.model.length === 0) return null;
  return { model: p.model };
}

// Lightweight end-to-end check: reads the stored Anthropic key server-side and
// makes the smallest possible Messages call. Surfaces a clear error if the key
// is missing/invalid or the model is rejected, without enriching anything.
export default async function (payload: unknown = undefined): Promise<HealthResult> {
  const p = validatePayload(payload);
  if (!p) throw new Error("Invalid request payload");

  await callAnthropicText(p.model, "Reply with the single word: OK", 8);
  return { ok: true, model: p.model };
}
