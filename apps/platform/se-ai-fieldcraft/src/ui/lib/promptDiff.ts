import type { Section } from "./storage";

export type LineOp = "same" | "add" | "del";
export interface LineDiff {
  type: LineOp;
  text: string;
}

// LCS-based line diff between two blocks of text. Lines only in `next` are
// "add", only in `prev` are "del", common lines are "same".
export function diffLines(prevText: string, nextText: string): LineDiff[] {
  // Treat empty text as zero lines ("".split("\n") is [""], not []).
  const a = prevText === "" ? [] : prevText.split("\n");
  const b = nextText === "" ? [] : nextText.split("\n");
  const n = a.length;
  const m = b.length;
  // LCS length table.
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const out: LineDiff[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ type: "same", text: a[i] });
      i++; j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      out.push({ type: "del", text: a[i] });
      i++;
    } else {
      out.push({ type: "add", text: b[j] });
      j++;
    }
  }
  while (i < n) out.push({ type: "del", text: a[i++] });
  while (j < m) out.push({ type: "add", text: b[j++] });
  return out;
}

export type SectionStatus = "added" | "removed" | "changed" | "unchanged";
export interface SectionDiff {
  name: string;
  status: SectionStatus;
  prevContent: string;
  nextContent: string;
  lines: LineDiff[];
}

// Diffs two prompts section-by-section, matched by section name. Sections in
// `next` come first (in their order), then any removed-only sections.
export function diffSections(prev: Section[], next: Section[]): SectionDiff[] {
  const prevByName = new Map(prev.map((s) => [s.name, s.content]));
  const nextByName = new Map(next.map((s) => [s.name, s.content]));
  const out: SectionDiff[] = [];

  for (const s of next) {
    const before = prevByName.get(s.name);
    if (before === undefined) {
      out.push({ name: s.name, status: "added", prevContent: "", nextContent: s.content, lines: diffLines("", s.content) });
    } else if (before !== s.content) {
      out.push({ name: s.name, status: "changed", prevContent: before, nextContent: s.content, lines: diffLines(before, s.content) });
    } else {
      out.push({ name: s.name, status: "unchanged", prevContent: before, nextContent: s.content, lines: [] });
    }
  }
  for (const s of prev) {
    if (!nextByName.has(s.name)) {
      out.push({ name: s.name, status: "removed", prevContent: s.content, nextContent: "", lines: diffLines(s.content, "") });
    }
  }
  return out;
}

export interface DiffSummary {
  added: number;
  removed: number;
  changed: number;
}

export function summarize(diffs: SectionDiff[]): DiffSummary {
  return {
    added: diffs.filter((d) => d.status === "added").length,
    removed: diffs.filter((d) => d.status === "removed").length,
    changed: diffs.filter((d) => d.status === "changed").length,
  };
}
