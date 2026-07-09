import React from "react";

interface NoteSection {
  label: string;
  body: React.ReactNode;
}

const SECTIONS: NoteSection[] = [
  {
    label: "What it does",
    body: "Catalogs Claude Agent Skills (SKILL.md files) from every source you use — Claude Code, Claude Chat, Copilot, or a free-text source of your own — into one searchable, versioned library. It computes AI-driven skill relationships (co-occurrence and dependency edges) and renders them as an interactive topology graph, and it's where you compose and version the CLAUDE.md system prompts that put those skills to work.",
  },
  {
    label: "Why it's useful",
    body: "Skills accumulate fast across tools and teammates, with no shared catalog they get duplicated, forgotten, or used inconsistently between system prompts. This app gives one place to browse what already exists, see what's actually being adopted — not just uploaded — and assemble a well-documented CLAUDE.md without re-discovering the same skill twice.",
  },
  {
    label: "Impact",
    body: "Downloads and Prompt uses (on each skill card and in the Topology inspector) show which skills are pulling real weight versus sitting unused. The Topology graph surfaces which skills tend to be reached for together, which should inform how you scope and name new skills going forward. Net effect: assembling a system prompt drops from hunting through folders to a few minutes of picking from a catalog that already knows what's useful.",
  },
];

export const FieldNotesPage = () => {
  return (
    <div
      style={{
        background: "var(--bg)",
        color: "var(--fg)",
        minHeight: "calc(100vh - 56px)",
        padding: "24px 36px 48px",
        overflowY: "auto",
      }}
    >
      <header style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 30, fontWeight: 700, letterSpacing: "-0.015em", margin: 0, color: "var(--fg)" }}>Field Notes</h1>
        <p style={{ fontSize: 14, color: "var(--fg-3)", marginTop: 6 }}>A quick run-down of the app for anyone new to it.</p>
      </header>

      <div
        style={{
          maxWidth: 820,
          background: "var(--bg-1)",
          border: "1px solid var(--border)",
          borderRadius: 12,
          padding: "28px 32px",
          display: "flex",
          flexDirection: "column",
          gap: 22,
        }}
      >
        {SECTIONS.map((s) => (
          <section key={s.label} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                color: "var(--fg-mute)",
              }}
            >
              {s.label}
            </span>
            <p style={{ fontSize: 14, color: "var(--fg)", lineHeight: 1.6, margin: 0 }}>{s.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
};
