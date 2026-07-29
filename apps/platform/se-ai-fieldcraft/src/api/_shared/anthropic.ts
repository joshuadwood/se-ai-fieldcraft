import { documentsClient } from "@dynatrace-sdk/client-document";

// Doc coordinates must match ui/lib/storage.ts.
const DOC_TYPE_BLOB = "se-ai-fieldcraft";
const DOC_NAME_ANTHROPIC = "anthropic-credentials";

function escapeFilterValue(value: string): string {
  return value.replace(/'/g, "''");
}

// Robustly turn a downloadDocumentContent result into text across runtimes
// (Binary.get, Blob, Response, string, ArrayBuffer) — mirrors storage.readDocumentText.
async function readDocumentText(id: string): Promise<string> {
  const result: unknown = await documentsClient.downloadDocumentContent({ id });
  if (result && typeof (result as { get?: (t: string) => unknown }).get === "function") {
    const binary = result as { get: (t: string) => unknown };
    const text: unknown = binary.get("text");
    if (typeof text === "string") return text;
    if (text instanceof Promise) {
      const resolved: unknown = await text;
      if (typeof resolved === "string") return resolved;
    }
    const blob = binary.get("blob") as Blob | Promise<Blob>;
    const resolvedBlob = blob instanceof Promise ? await blob : blob;
    return await resolvedBlob.text();
  }
  if (typeof Blob !== "undefined" && result instanceof Blob) return await result.text();
  if (typeof Response !== "undefined" && result instanceof Response) return await result.text();
  if (typeof result === "string") return result;
  if (result instanceof ArrayBuffer) return new TextDecoder().decode(result);
  throw new Error("Could not read credentials document content");
}

// Reads the Anthropic API key from its dedicated document, server-side. The key
// is never accepted from the client payload, so it is not sent from the browser
// on each AI call. Throws a generic error if unset.
export async function getAnthropicKey(): Promise<string> {
  const list = await documentsClient.listDocuments({
    filter: `type == '${escapeFilterValue(DOC_TYPE_BLOB)}' and name == '${escapeFilterValue(DOC_NAME_ANTHROPIC)}'`,
  });
  const doc = list.documents?.[0];
  if (!doc?.id) throw new Error("Anthropic API key is not configured. Set it in Settings.");
  const raw = JSON.parse(await readDocumentText(doc.id)) as { apiKey?: string };
  const key = (raw.apiKey ?? "").trim();
  if (!key) throw new Error("Anthropic API key is not configured. Set it in Settings.");
  return key;
}

// Calls the Anthropic Messages API and returns the assistant's text. Upstream
// error bodies are NOT propagated to the client — only a status-coded message.
export async function callAnthropicText(model: string, prompt: string, maxTokens: number): Promise<string> {
  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": await getAnthropicKey(),
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({ model, max_tokens: maxTokens, messages: [{ role: "user", content: prompt }] }),
  });

  if (!resp.ok) {
    // Log the detail server-side; return only a coarse message to the caller.
    const detail = await resp.text().catch(() => "");
    console.warn(`[anthropic] API error ${resp.status}: ${detail.slice(0, 500)}`);
    throw new Error(`Anthropic API request failed (status ${resp.status})`);
  }

  const data = (await resp.json()) as { content: Array<{ type: string; text: string }> };
  return data.content.find((c) => c.type === "text")?.text ?? "";
}
