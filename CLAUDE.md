# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

## Project-Specific Guidelines

- Find existing Dynatrace agentic skills and use them where relevant
- Employ Dynatrace MCP and/or `dtctl` to interact with an environment specified by the user, selecting the relevant tool where needed
- Dynatrace apps shall use the Strato framework for layout
- Dynatrace apps and dashboards should try to use the Dynatrace color schema where possible: #BEDF2A, #1496FF, #73BE28, and #6F2DA8
- For Dynatrace apps and dashboards, the UI(s) shall focus on simplicity, consistency, high contrast, and accessibility to enhance user experience
- For Dynatrace apps and dashboards, the UI(s) shall employ an "F" pattern for how the content is tracked over the page
- All errors shall be gracefully handled and logged, where appropriate
- All exposed API endpoints must have tests
- Refer to the file `example-app.png` for Dynatrace app recommendations

## Goal
- This is a Dynatrace Strato app that is used to catalog all Claude skills and to templatize `CLAUDE.md` system prompts.

## Guardrails
- Coding shall not be done in violation of the principles outlined in this document.
- Plans must be approved by me prior to proceeding.
- Justify your work - why you do something is as important as the how.

## Tasks
- Produce a user-friendly UI for reporting the skills present to Claude and for building a system prompt.
- The app shall have a top navbar that is static. The rest of the page should be scrollable, but the top navbar remains there. 
- The app shall have a settings page for the app. The settings page shall be located in that top navbar.
- Users shall be able to upload a skill file or a skill directory, and the app shall be able to determine the name of the representative skills and a brief statement of what the skills do. 
- The skill list shall be persisted in Dynatrace storage. You can determine the best way to do this, but a lookup table is likely the most reliable. 
- When new skills are uploaded, the user shall have the option to specify the skill source, namely, Claude Code, Claude Chat, Claude Code (Personal), a free text field, etc. This category shall be applied to all skills in that upload.
- The app shall also persist old system prompts as a system prompt hisotry. You can determine the best way to do this, but a lookup table could be the most reliable. 
- The user shall be able to pull data from the system prompt history when crafting a new system prompt. This should preload a text box in the UI. 
  --> Common categories for the system prompt include goal, guardrails, tasks, persistence, documentation and notifications, among others. 
- when the user creates a new system prompt from the UI page, there should be a markdown file named `CLAUDE.md` created for the user and available for download.
- The app shall have the ability to use buttons to create markdown specific formatting, like bold text, code text, headings, etc.

## Persistence
- Every 2000 tokens, persist your progress to CLAUDE.md​.
- Persist to `CLAUDE.md​` before compactification.

## Documentation
- Document this project to a `README.md​` file.
- Documentation should be clean and easy to understand.
- The README.md​ file should have a Quick Start section, if relevant.
- Documentation should be performed before every major change.

## Notifications
- Notifications shall be sent to an Ntfy.sh topic `to-overcome-the-spiders-curse-1`.
- Notifications shall be sent after plan completion, after plan approval, and after major to-do task/project completion.
