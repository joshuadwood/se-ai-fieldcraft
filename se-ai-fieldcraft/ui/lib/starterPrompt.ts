import type { Section } from "./storage";

function sid(name: string): string {
  return `starter-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
}

export const STARTER_SECTIONS: Section[] = [
  {
    id: sid("preamble"),
    name: "",
    content: `# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.`,
  },
  {
    id: sid("think-before-coding"),
    name: "1. Think Before Coding",
    content: `**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.`,
  },
  {
    id: sid("simplicity-first"),
    name: "2. Simplicity First",
    content: `**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.`,
  },
  {
    id: sid("surgical-changes"),
    name: "3. Surgical Changes",
    content: `**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.`,
  },
  {
    id: sid("goal-driven-execution"),
    name: "4. Goal-Driven Execution",
    content: `**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
\`\`\`
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
\`\`\`

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.`,
  },
  {
    id: sid("project-specific-guidelines"),
    name: "Project-Specific Guidelines",
    content: `- Find existing Dynatrace agentic skills and use them where relevant
- Employ Dynatrace MCP and/or \`dtctl\` to interact with an environment specified by the user, selecting the relevant tool where needed
- Dynatrace apps shall use the Strato framework for layout
- Dynatrace apps and dashboards should try to use the Dynatrace color schema where possible: #BEDF2A, #1496FF, #73BE28, and #6F2DA8
- For Dynatrace apps and dashboards, the UI(s) shall focus on simplicity, consistency, high contrast, and accessibility to enhance user experience
- For Dynatrace apps and dashboards, the UI(s) shall employ an "F" pattern for how the content is tracked over the page
- All errors shall be gracefully handled and logged, where appropriate
- All exposed API endpoints must have tests
- Refer to the file \`example-app.png\` for Dynatrace app recommendations`,
  },
  {
    id: sid("goal"),
    name: "Goal",
    content: `- This is a Dynatrace Strato app that surveys and lists the competitive threats to Dynatrace in an installed environment from Arize, Fiddler, Datadog, and other AI observability tools.`,
  },
  {
    id: sid("guardrails"),
    name: "Guardrails",
    content: `- Coding shall not be done in violation of the principles outlined in this document.
- Plans must be approved by me prior to proceeding.
- Justify your work - why you do something is as important as the how.`,
  },
  {
    id: sid("tasks"),
    name: "Tasks",
    content: `- Produce a user-friendly UI for reporting the skills present to Claude and for building a system prompt.
- The app shall have a top navbar that is static. The rest of the page should be scrollable, but the top navbar remains there.
- The app shall have a settings page for the app. The settings page shall be located in that top navbar.`,
  },
  {
    id: sid("persistence"),
    name: "Persistence",
    content: `- Every 2000 tokens, persist your progress to \`CLAUDE.md\`.
- Persist to \`CLAUDE.md\` before compactification.`,
  },
  {
    id: sid("documentation"),
    name: "Documentation",
    content: `- Document this project to a \`README.md\` file.
- Documentation should be clean and easy to understand.
- The README.md file should have a Quick Start section, if relevant.
- Documentation should be performed before every major change.`,
  },
];
