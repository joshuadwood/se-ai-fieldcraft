export interface ParsedSkill {
  name: string;
  description: string;
  category?: string;
  tags: string[];
  tools: string[];
  model?: string;
  summary: string;
  bodyLineCount: number;
  content: string;
}

// ── Ingest-time metadata (no API call) ───────────────────────────────────────

export function computeTokenWeight(content: string): number {
  // ~4 characters per token — matches GPT/Claude tokenizer approximation
  return Math.round(content.length / 4);
}

const TOOL_TARGET_PATTERNS: Array<{ target: string; re: RegExp }> = [
  { target: "Claude Code",                    re: /claude\s*code/i },
  { target: "Copilot",                        re: /(?:github\s+)?copilot/i },
  { target: "Cursor",                         re: /\bcursor\s+(ide|editor|ai)\b|\bcursor\b.*\b(ai|code)\b/i },
  { target: "MCP",                            re: /\bMCP\b|model\s+context\s+protocol/i },
  { target: ".github/copilot-instructions",   re: /\.github\/copilot-instructions/i },
  { target: "Windsurf",                       re: /\bwindsurf\b/i },
  { target: "Claude.ai",                      re: /claude\.ai/i },
];

export function scanToolTargets(content: string): string[] {
  return TOOL_TARGET_PATTERNS
    .filter(({ re }) => re.test(content))
    .map(({ target }) => target);
}

export function isSkillFile(filename: string): boolean {
  const base = (filename.split("/").pop() ?? filename).toLowerCase();
  return base === "skill.md";
}

interface Frontmatter {
  data: Record<string, unknown>;
  body: string;
}

function stripQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseInlineArray(value: string): string[] {
  // [foo, "bar", 'baz']
  return value
    .slice(1, -1)
    .split(",")
    .map((v) => stripQuotes(v.trim()))
    .filter(Boolean);
}

function parseFrontmatter(content: string): Frontmatter {
  const text = content.replace(/^﻿/, "");
  const match = text.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/);
  if (!match) return { data: {}, body: text };

  const yaml = match[1];
  const body = text.slice(match[0].length);
  const data: Record<string, unknown> = {};

  const lines = yaml.split(/\r?\n/);
  let pendingArrayKey: string | null = null;
  let pendingArrayItems: string[] = [];

  const flushArray = () => {
    if (pendingArrayKey) {
      data[pendingArrayKey] = pendingArrayItems;
      pendingArrayKey = null;
      pendingArrayItems = [];
    }
  };

  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith("#")) continue;

    // List item continuation for a pending array key
    const listItem = line.match(/^\s+-\s*(.+)$/);
    if (listItem && pendingArrayKey) {
      pendingArrayItems.push(stripQuotes(listItem[1]));
      continue;
    }

    // New top-level key
    const kv = line.match(/^([A-Za-z_][\w-]*)\s*:\s*(.*)$/);
    if (!kv) continue;
    flushArray();
    const [, key, rawValue] = kv;
    const value = rawValue.trim();
    if (!value) {
      // Maybe a list follows on subsequent lines
      pendingArrayKey = key;
      pendingArrayItems = [];
      continue;
    }
    if (value.startsWith("[") && value.endsWith("]")) {
      data[key] = parseInlineArray(value);
      continue;
    }
    data[key] = stripQuotes(value);
  }
  flushArray();

  return { data, body };
}

function toStringArray(value: unknown): string[] {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    return value.split(/[,;]\s*/).map((v) => v.trim()).filter(Boolean);
  }
  return [];
}

const CATEGORY_RULES: Array<{ category: string; keywords: string[] }> = [
  { category: "Presentation", keywords: ["pptx", "powerpoint", "presentation", "slides", "slide deck", "deck", "keynote", "slideshow"] },
  { category: "CLI Tooling", keywords: ["cli", "command line", "command-line", "terminal", "bash shell", "shell command"] },
  { category: "API Integration", keywords: ["rest api", "graphql", "http endpoint", "webhook", "openapi", "swagger"] },
  { category: "Code Review", keywords: ["code review", "pull request review", "audit code", "lint", "static analysis"] },
  { category: "Testing", keywords: ["unit test", "integration test", "test runner", "pytest", "jest", "vitest", "playwright"] },
  { category: "Deployment", keywords: ["deploy", "release", "rollout", "ci/cd", "pipeline run"] },
  { category: "DevOps", keywords: ["docker", "kubernetes", "k8s", "terraform", "ansible", "helm chart"] },
  { category: "Observability", keywords: ["telemetry", "monitor", "observability", "tracing", "metrics", "logs", "dynatrace", "opentelemetry", "otel"] },
  { category: "Security", keywords: ["security review", "vulnerability", "exploit", "owasp", "authentication", "authorization", "secret"] },
  { category: "Data Analysis", keywords: ["data analysis", "analytics", "data science", "pandas", "sql query"] },
  { category: "Documentation", keywords: ["documentation", "readme", "docs site", "changelog", "release notes"] },
  { category: "AI/ML", keywords: ["llm", "claude", "gpt", "anthropic", "openai", "machine learning", "embedding", "prompt"] },
  { category: "UI / Frontend", keywords: ["react component", "vue component", "css", "tailwind", "frontend", "browser"] },
];

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function inferCategory(name: string, description: string, body: string): string {
  const haystack = `${name} ${description} ${body}`.toLowerCase();
  let best: { category: string; score: number } = { category: "General", score: 0 };
  for (const rule of CATEGORY_RULES) {
    let score = 0;
    for (const kw of rule.keywords) {
      const re = new RegExp(`\\b${escapeRegex(kw)}\\b`, "g");
      const matches = haystack.match(re);
      if (matches) score += matches.length;
    }
    if (score > best.score) best = { category: rule.category, score };
  }
  return best.category;
}

function firstParagraph(body: string): string {
  const blocks = body.split(/\n\s*\n/);
  for (const block of blocks) {
    const cleaned = block
      .split("\n")
      .filter((l) => !l.trim().startsWith("#"))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (cleaned) return cleaned;
  }
  return "";
}

function extractBullets(body: string, max = 4): string[] {
  const bullets: string[] = [];
  for (const line of body.split(/\r?\n/)) {
    const m = line.match(/^\s*[-*]\s+(.+)/);
    if (m) {
      const text = m[1].trim().replace(/\*\*/g, "").replace(/`/g, "");
      if (text) bullets.push(text);
      if (bullets.length >= max) break;
    }
  }
  return bullets;
}

export function parseSkillFile(
  filename: string,
  content: string,
  relativePath?: string
): ParsedSkill {
  const path = relativePath ?? filename;
  const segments = path.split("/").filter(Boolean);
  const base = segments[segments.length - 1] ?? filename;
  const folderName = segments.length >= 2 ? segments[segments.length - 2] : "";

  const { data, body } = parseFrontmatter(content);

  const name =
    (typeof data.name === "string" && data.name.trim()) ||
    folderName ||
    base.replace(/\.md$/i, "");

  const fallbackDescription = firstParagraph(body).slice(0, 200);
  const description =
    (typeof data.description === "string" && data.description.trim()) ||
    fallbackDescription ||
    "No description provided.";

  const explicitCategory =
    (typeof data.category === "string" && data.category.trim()) ||
    (typeof data.type === "string" && data.type.trim()) ||
    "";
  const category = explicitCategory || inferCategory(name, description, body);

  const bullets = extractBullets(body);
  const summary = bullets.length > 0
    ? bullets.map((b) => `• ${b}`).join("\n")
    : firstParagraph(body).slice(0, 200);

  return {
    name,
    description,
    category,
    tags: toStringArray(data.tags),
    tools: toStringArray(data.tools),
    model: typeof data.model === "string" ? data.model.trim() : undefined,
    summary,
    bodyLineCount: body.split("\n").length,
    content,
  };
}
