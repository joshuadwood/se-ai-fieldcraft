# Handoff: SE Fieldcraft — System Prompt Builder Redesign

## Overview

Visual + structural redesign of the **System Prompt Builder** screen in the internal SE Fieldcraft tool. The redesign kills the brown banner, demotes the 7-button action cluster into a single primary CTA plus a quiet secondary toolbar, adds a sticky left-rail outline for navigating long prompts, replaces the bordered-rectangle sections with proper section cards, and rebuilds the markdown editor toolbar as a real segmented control. It applies the same Dynatrace palette and semantic-color discipline as the Skills Catalog redesign.

## About the Design Files

The files in this bundle are **design references created in HTML** — prototypes that show the intended look and behavior, not production code to copy directly. Your task is to **recreate these designs inside the SE Fieldcraft codebase's existing environment** (React + whatever component library it uses) using its established patterns. If the codebase has no chosen framework yet, pick the most appropriate one and implement there.

The HTML uses inline-JSX + Babel for fast iteration; expect to translate it into the project's actual component/style system (e.g. styled-components, Tailwind, CSS modules, design-token primitives).

## Fidelity

**High-fidelity.** Final colors, type, spacing, layout, and interactions. Reproduce pixel-faithfully using the codebase's existing libraries — but if the codebase has a design system, prefer its primitive components (Button, Card, Input, IconButton, DropdownMenu, etc.) over hand-rolled DOM. Match the visual result, not the implementation.

## Screens / Views

### System Prompt Builder (main screen)

**Purpose:** Author, organize, and version a CLAUDE.md-style system prompt composed of a preamble plus N numbered sections. Users load starter content, edit markdown per section, drag-reorder, mark sections as "persisted" (survive starter loads), and save/download the result.

**Layout (1500px design width, ~1180px tall):**

```
┌─ Top nav (1 row, 18px 36px, bottom border)
│   brand mark · "SE Fieldcraft" · version  ·  [Skills | System Prompt* | Topology | Settings]
├─ Page header (32px 36px 20px, bottom border)
│   ├ breadcrumb: System Prompt › Competitive Threats — AI Observability
│   ├ title: "Competitive Threats — AI Observability" + "v3" muted + green "Private" pill
│   ├ meta line (mono): 8 sections · 4,210 tokens · 5 skills referenced · ✓ Saved 09:14
│   └ actions (right): [✦ Make recommendation] [↓ Download] [Save (purple primary)]
├─ Secondary toolbar (12px 36px, bottom border, semi-transparent bg)
│   [↑ Load starter] [⟳ History (12)]  |  [🔗 View 5 referenced skills]    autosave indicator (right)
└─ Body (two-column grid: 260px outline | 1fr editor)
    ├─ Outline rail (left)
    │   "OUTLINE" eyebrow
    │   ├ 00 Preamble
    │   ├ 01 Think before coding   ← active (blue left border + tinted bg)
    │   ├ 02 Match existing patterns
    │   ├ 03 …
    │   └ [+ Add section]   (dashed-border CTA)
    └─ Editor column (24px 36px 48px, gap 18px)
        ├ "Sections" h2 + hint + [Collapse all][Expand all]
        ├ Section card · Preamble
        └ Section card · 01 · Think before coding
```

**Section card structure (12px radius, `bg-1` surface, `border` outline):**

1. **Section header** (14px 18px, bottom border)
   - drag handle · chevron · `00` mono eyebrow · **section title** (14/600) · "· no heading" subtitle OR green "✓ Persisted" pill · overflow-menu button (⋯) on the right
   - Active section's card uses a soft blue border (`rgba(20, 150, 255, 0.4)`)
2. **Section body** (16px 18px, vertical gap 12px)
   - Optional helper text (12px, fg-3)
   - **Markdown toolbar** — inline segmented control (3px padding, bg-2 well, border-soft outline, 8px radius). Buttons grouped with 1px dividers: `[B] [I]  |  [\`] [\`\`\`]  |  [H1] [H2] [H3]  |  [•]`. Each button 30×28, 5px radius, hover bg-2.
   - **Editor surface** — darker inset (`bg` vs the card's `bg-1`), 8px radius, 16px padding, mono 13px/1.6. Syntax tinting: `# heading` in purple-soft, `**bold callouts**` in lime — these are decorative previews; the real implementation should hand off to whatever markdown/code editor the codebase already uses (CodeMirror, Monaco, ProseMirror, etc.).
   - **Editor footer** — 11px mono row: "318 tokens · Markdown · ⌘+/ for commands" with optional "✓ Lints OK" green status on the right.

## Interactions & Behavior

- **Tab nav** — active tab has purple-tinted background + purple border. System Prompt is the active tab.
- **Title visibility pill** — green pill ("Private") sits inline with the title. Click opens a visibility dropdown (Private / Shared / Org).
- **Header actions** — `Save` is the primary purple button; `Download` and `Make recommendation` are ghost buttons. They never compete for the eye.
- **Secondary toolbar** — Load starter, History, and View Referenced Skills live here, demoted from the main action row. History badge shows count.
- **Autosave** — right-aligned mono indicator updates every save: "Edits autosaved · last v3 saved 09:14".
- **Outline rail** — clicking an item scrolls the editor to that section card; dragging reorders. Active item gets a 2px blue left-border + tinted bg.
- **Section card overflow menu (⋯)** — replaces inline +Above / +Below / Remove. Menu items: Insert above, Insert below, Duplicate, Toggle persist, Remove (destructive, separated by a divider).
- **Persist toggle** — Persisted sections show a green check-pill in the header. State, not action — toggling it lives inside the overflow menu.
- **Markdown toolbar** — standard text-formatting interactions. Tab/Shift-Tab in the editor indents lists. ⌘+B / ⌘+I shortcuts.
- **Drag handles** — both the section-card head and outline rows are draggable. Cursor `grab` → `grabbing`.
- **Collapse / Expand all** — toggles the body of every section card; the head + outline rail are always visible.

## State Management

- `prompt: { id, name, version, visibility, savedAt, sections: Section[] }`
- `Section: { id, num, title, body, persisted: boolean, collapsed: boolean }`
- `activeSectionId: id | null` — outline highlight + scrollspy
- `history: { entries: PromptVersion[] }` — drives the History (N) button
- `referencedSkills: SkillRef[]` — drives the "View 5 referenced skills" link
- `autosave: { status: 'idle' | 'saving' | 'saved' | 'error', lastSavedAt }`
- Data: `GET /api/prompts/:id`, `PUT /api/prompts/:id`, `POST /api/prompts/:id/versions`, `GET /api/prompts/:id/history`.

## Design Tokens

Identical to the Skills Catalog handoff — these screens share one design system. If you've already lifted tokens for that work, reuse them.

### Colors

| Token | Hex | Semantic role |
|---|---|---|
| `--bg` | `#0B0F1A` | Canvas / full-screen background |
| `--bg-1` | `#131826` | Section cards, panels, raised surfaces |
| `--bg-2` | `#1A2033` | Inputs, markdown toolbar well, hover surfaces |
| `--border` | `#232A3D` | Card outlines, dividers |
| `--border-soft` | `#1B2235` | Subtle separators inside cards |
| `--fg` | `#EDF1FA` | Primary text |
| `--fg-2` | `#B5BDD1` | Secondary text |
| `--fg-3` | `#7A8299` | Tertiary text / labels |
| `--fg-mute` | `#535B72` | Decorative text only |
| `--dt-purple` | `#6F2DA8` | **Primary action** (Save), active tab, brand moments |
| `--dt-purple-soft` | `#8B47C7` | Markdown heading syntax tint |
| `--dt-blue` | `#1496FF` | Links, secondary toolbar actions, active outline item |
| `--dt-blue-soft` | `#3FA9FF` | Blue link text on tinted surfaces |
| `--dt-lime` | `#BEDF2A` | Markdown bold-callout tint, future data viz |
| `--dt-green` | `#73BE28` | Status: Private, Persisted, Saved, Lints OK |
| `--warn` | `#E0A800` | Warnings (lint warnings, unsaved state) |
| `--danger` | `#E5484D` | Destructive (Remove section in overflow menu) |

**Discipline rule:** each accent has exactly **one** semantic job. The previous design put the prompt name in purple body text — drop that. Purple is for primary buttons and the active tab only.

### Type

- **Family:** `IBM Plex Sans` (UI), `IBM Plex Mono` (versions, token counts, section numbers, autosave timestamps, editor surface)
- Scale:
  - `display` — 30 / 600 — page title
  - `h2` — 18 / 600 — "Sections" header
  - `body` — 14 / 600 — section title
  - `body-2` — 13 / 400 — outline item, editor body
  - `caption` — 11–12 / 500 — eyebrow / label / meta line
  - `mono-sm` — 11 / 400 — section number, autosave timestamp, footer

### Spacing

- Page horizontal padding: 36px
- Header vertical: 32px top / 20px bottom
- Body grid: 260px (outline) | 1fr (editor)
- Editor column padding: 24px 36px 48px
- Section card padding: 14px 18px (head) / 16px 18px (body)
- Section card vertical gap: 18px between cards, 12px inside body
- Markdown toolbar padding: 3px; button 30×28; divider 1×16px

### Radii

- `--radius` 8px — buttons, inputs, editor inset surface, markdown toolbar
- `--radius-lg` 12px — section cards
- Markdown buttons: 5px

### Status chip pattern (reused everywhere)

- `display: inline-flex; gap: 5–6px; padding: 3px 8–10px; border-radius: 999px;`
- Background = 12% alpha of the status color
- Border = 25–30% alpha of the status color
- Text = the status color at full saturation
- Tiny icon (12×12) on the left, uppercase 10–11px label, 0.08–0.10em tracking, 600 weight

Used for: Private (green), Persisted (green), future Draft (warn), future Conflict (danger).

## Assets

- No raster images required.
- Icons are inline SVGs (Lucide-style 24×24 stroke icons). Used: download/upload arrows, save (floppy), history (clock-back), link, plus, chevron-down, drag (6-dot), lock, check, sparkle, more (3-dot horizontal). Sizes 12–16px, `stroke-width="2"`, `fill="none"`. Replace with the codebase's icon library (likely Lucide or Phosphor).
- Brand mark in the nav is a 24×24 6px-radius square with a 135° gradient from `--dt-purple` to `--dt-blue`. Replace with the real SE Fieldcraft brand mark when available.

## Files in this bundle

- `SE Fieldcraft System Prompt Design Recommendations.html` — main entry. Open in a browser to see all artboards: current state, recommended redesign, color system, and annotated recommendations.
- `redesign/tokens.css` — CSS custom properties for the full token set (shared with Skills Catalog).
- `redesign/RecommendedPromptMockup.jsx` — **the canonical design**. Contains the page header, secondary toolbar, outline rail, and section cards.
- `redesign/CurrentPromptMockup.jsx` — recreation of the existing screen for before/after context.
- `redesign/SystemCard.jsx` — palette + type-scale reference (shared with Skills Catalog).
- `redesign/PromptAnnotations.jsx` — 10 ranked design recommendations with problem → fix copy.
- `redesign/design-canvas.jsx` — pan/zoom canvas shell (not part of the product, just the bundle viewer).
- `redesign/tweaks-panel.jsx` — interactive tweaks scaffold (not part of the product).

## Implementation notes

1. **Reuse tokens.** If you implemented the Skills Catalog handoff first, every color, type, and radius value is already in your codebase. Don't fork.
2. **Replace the brown banner with the page-header pattern.** Same pattern as the Skills Catalog: breadcrumb → title (with version + visibility pill) → meta line → action cluster. Establish it as a shared `PageHeader` component if one doesn't exist yet.
3. **Demote the action row.** Three buttons in the header (Save primary, Download ghost, Make-recommendation ghost). Move Load Starter / History / View Referenced Skills into a secondary toolbar component.
4. **Build the outline rail as a real component.** It scrolls the editor (scrollspy) and drives drag-reorder; both connect to the same `sections` array. Sticky positioning on its own scroll container.
5. **Build the section card.** Get card chrome (head with drag/caret/eyebrow/title/status/overflow) right first, then drop in the markdown editor inside the body. The HTML mock uses a static `<div>` for the editor — replace with the codebase's real markdown component (CodeMirror, Monaco, ProseMirror, etc.) and style its container to match the inset bg + 8px radius.
6. **Markdown toolbar.** Build as a real segmented control (3px padding, divider lines, hover states, keyboard shortcuts). Don't ship the plain-text "B I ` ``` H1 H2 H3 •" row from the current screen.
7. **State chips are not buttons.** "Private", "Persisted", "Saved", "Lints OK" use the chip pattern above and are never clickable. State transitions happen in menus or modals.
8. **Destructive actions** (Remove section) move out of the header — they belong in the overflow menu with a divider above them and `--danger` color.
9. **Autosave is mandatory.** Show the indicator in the secondary toolbar. The current "Save to History" button suggests manual versioning; keep that, but autosave the working copy continuously.
10. **Keep the existing tabs** (Skills, System Prompt, Topology, Settings). Only their visual treatment changes.
