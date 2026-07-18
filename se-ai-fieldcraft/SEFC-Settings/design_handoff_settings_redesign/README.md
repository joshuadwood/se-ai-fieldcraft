# Handoff: SE Fieldcraft — Settings Page Redesign

## Overview

Visual + structural redesign of the **Settings** page in SE Fieldcraft (v0.26.0). Replaces the brown banner + 11-section vertical scroll with a left-rail navigation pattern, standardizes every form row to one canonical layout, replaces bare checkboxes with toggle switches, rebuilds API-key fields as a proper secret-field component, adds a sticky save bar with live unsaved-changes state, and introduces two new component contracts for the recently-added sections: the **skill_watcher artifact card** and the **source category row**. Applies the same Dynatrace palette and color discipline as the rest of the SE Fieldcraft redesigns.

## About the Design Files

The files in this bundle are **design references created in HTML** — prototypes that show the intended look and behavior, not production code to copy directly. Your task is to **recreate these designs inside the SE Fieldcraft codebase's existing environment** (React + whatever component library it uses) using its established patterns. If the codebase has no chosen framework yet, pick the most appropriate one and implement there.

## Fidelity

**High-fidelity.** Final colors, type, spacing, layout, and interactions. Reproduce pixel-faithfully using the codebase's existing libraries — but if the codebase has a design system, prefer its primitive components (TextField, Select, Toggle, Slider, Card, Button, IconButton) over hand-rolled DOM. Match the visual result, not the implementation.

## Screens / Views

### Settings (main screen)

**Purpose:** Tokens, sources, taxonomies, and graph behavior — everything that controls how Fieldcraft ingests and surfaces skills.

**Layout (1500px design width, ~1700px tall):**

```
┌─ Top nav (1 row, 18px 36px, bottom border)
│   brand · "SE Fieldcraft" · v0.25.0  ·  [Skills | System Prompt | Topology | Settings*]
├─ Page header (28px 36px 20px, bottom border)
│   ├ breadcrumb: SE Fieldcraft › Settings
│   ├ title: "Settings" (28/600)
│   ├ subtitle: one sentence describing what's here
│   └ actions (right): amber "2 unsaved changes" status pill
├─ Body (2-col grid: 240px rail | 1fr content)
│   ├ Left rail (sticky, 240px, semi-transparent bg)
│   │   ┌ group: "App"
│   │   ├   App info        (blue dot)
│   │   ├   API access*     (purple dot, active) [2]    ← amber badge for unsaved
│   │   ├   Anthropic       (purple dot)
│   │   └   API reference   (blue dot)
│   │   ┌ group: "Content"
│   │   ├   Source categories  (green dot)
│   │   ├   Skill categories   (green dot)
│   │   ├   Skill platforms    (green dot)
│   │   ├   Document visibility (lime dot)
│   │   └   Upload defaults    (lime dot)
│   │   ┌ group: "Other"
│   │   └   Topology         (blue dot)
│   └ Content (right, 28px 36px 96px, vertical gap 32)
│       ├ Section head: eyebrow + "Section title" (20/600) + 13/400 subtitle
│       ├ Card 1 (one or more form rows)
│       └ Card 2 …
└─ Sticky save bar (absolute, left=0, right=0, bottom=0, 12×36×276 padding to align over content)
    "● 2 unsaved changes · API access"     [Discard (ghost)] [💾 Save changes (purple primary)]
```

### Form-row contract (the canonical settings row)

Every editable setting uses this row:

```
┌─ row (grid: 280px | 1fr, gap 32px, padding 20×24, top-border bg-1 except first)
│   ├ Label column (left)
│   │   ├ rowName (13/600 fg)
│   │   └ rowDesc (12/400 fg-3, line-height 1.5)
│   └ Control column (right, vertical gap 8px)
│       ├ Control (input / select / toggle / slider / button group)
│       └ Field foot (11px fg-mute, optional)
│           ├ Save state: "✓ Saved · 2d ago" (green) or "● Edited · unsaved" (amber)
│           └ Inline hint (scope requirements, cost, "Compare models →" link, etc.)
```

### Secret field contract (API tokens)

- Container: `bg`, 8px radius, 1px `--border`, padding 8×12
- Input: monospace 13px, masked by default with letter-spacing tightened, `--fg`
- Inline buttons: `[Show]` `[Copy]` — pill buttons with 1px `--border`, 11px font, 6px radius
- **Unsaved state:** container border becomes `rgba(224, 168, 0, 0.45)` (amber) — visible from across the room
- **Saved state:** field foot shows green check with "Saved · 2d ago"
- Required-scope hint goes in the field foot, right-aligned

### skill_watcher artifact card contract (new)

Used in the **skill_watcher** section for each downloadable binary or config file.

- Container: `bg`, 10px radius, 1px `--border`, padding 12×14, flex row with 14px gap
- **Icon tile** — 32×32 square, 8px radius, tinted background + matching border + matching foreground icon. Color = artifact type (lime for Linux, blue for Windows, purple for Config).
- **Info column** — mono filename (13/600), then a meta row with: platform pill (chip pattern, type-colored) · file size · mono SHA hash. Use `—` for the SHA when the artifact is text (e.g. TOML template).
- **Download button** — ghost button (`bg-1`, 1px `--border`, 8px radius, 7×14 padding) with a down-arrow icon + "Download" label.
- **Footer info strip** below the cards — `bg-2` strip, 1px `--border-soft`, 8px radius, 10×12 padding, info-circle icon + body text, with a right-aligned `--dt-blue-soft` link (e.g. "Config reference →").

### Source category row contract (new)

Used in the **Source categories** section. Each row sits inside the section card with top-border separators.

- Padding: 14×22, flex row with 14px gap
- **Leading folder icon** — 14px stroke icon, `--fg-3` color
- **Info column** — source name (13/600) with an inline type badge to the right (chip pattern, 9/600 uppercase). Two color variants:
  - **Built-in** — lime tint (`rgb(190, 223, 42)`)
  - **User** — green tint (`rgb(115, 190, 40)`)
- **Mono path** — below the name, `--fg-3`, ellipsis-truncated. Placeholder paths (user has not entered a path yet) use `--fg-mute` instead.
- **Skill count** — mono 11px, `--fg-3`, right-aligned (e.g. "18 skills")
- **Overflow menu** — 28×28 icon button (1px `--border`, 6px radius, transparent bg). Click opens a menu with View path / Rename / Change path / Remove. Built-in rows only have View path. Remove uses `--danger` color with a divider above.

### API reference endpoint row contract (refreshed)

### API reference endpoint row contract (refreshed)

Used in the **API reference** section. Replaces the chevron-only rows from the current screen.

- Row: flex, 12px gap, 10×0 padding
- **HTTP verb pill** — chip pattern, 60px fixed width, type-colored:
  - GET → `--dt-blue`
  - POST → `--dt-green`
  - PUT → `--warn`
  - DELETE → `--danger`
- **Mono path** — flex 1, ellipsis-truncated, with `{params}` highlighted in `--dt-purple-soft`
- **Action label** — right-aligned, `--fg-2`, with a chevron-down
- **Expanded state** — below the row, a panel containing tabbed code samples (curl / TypeScript / Python), syntax-highlighted via the codebase's existing highlighter (or Shiki/Prism if none), with a copy button in the top-right of each tab.
- **Section header** — the "Download OpenAPI Spec" button moves into the section's right-aligned action cluster (ghost button with a download icon).

### Toggle switch contract

- Track: 32×18, 999px radius. Off = `bg-2` + `--border`. On = `--dt-purple` filled.
- Knob: 14×14 circle white, 1px from edges, transitions 0.15s left
- Inline state label to the right of the track ("Enabled" / "Disabled"), 13px `--fg`

### Slider contract (graph settings)

- Track: 4px tall, `bg-2` base
- Fill: `--dt-lime` (single data-viz accent)
- Knob: 14×14 circle, lime fill, 2px `--bg` stroke (so it pops against the track)
- Value readout: mono 12px to the right of the track, 64px column

### Sticky save bar contract

- Position: absolute bottom, full content-pane width, semi-transparent `bg` with `backdrop-filter: blur(10px)`
- Border-top: 1px `--border`
- Left content: amber dot + "N unsaved changes · {sectionName}"
- Right content: `[Discard]` ghost + `[Save changes]` purple primary (with floppy-disk icon)
- Appears only when `unsavedCount > 0`. Slides up 8px when becoming visible.

### Rail item contract

- Padding: 8×12, 6px radius
- Active: 2px `--dt-purple` left border + `rgba(111, 45, 168, 0.14)` background + `--fg` text
- Inactive: transparent + `--fg-2` text
- Leading 6×6 color dot — entity-type accent (purple = app integration, green = content, lime = visibility, blue = read-only / info)
- Trailing amber count badge when that section has unsaved changes

## Interactions & Behavior

- **Rail click** — switches the active section. URL hash updates (`#api-access`). Smooth scroll inside the content pane only — the rail never scrolls (or scrolls independently for very long lists).
- **Form-row edits** — debounce 400ms then mark the section as `unsaved`; surface in the header pill, rail badge, and save bar. Save state in field foot updates from "Saved · N" to "● Edited · unsaved".
- **Save changes** — runs all pending mutations as a single transaction. On success → save bar slides away, all field foots flip to "Saved · just now", header pill disappears.
- **Discard** — confirmation modal, then reverts to last-saved values (refetches if needed).
- **Show / Copy** on secret fields — Show toggles between masked and unmasked for 5 seconds then re-masks. Copy puts the unmasked value on the clipboard with a 1.5s "Copied ✓" toast.
- **Bulk-update visibility actions** ("Make all public" / "Make all private") — require a confirmation modal with explicit "I understand this affects N existing documents" checkbox.
- **Category / source rename** — opens an inline editor in the row, not a modal. Counts re-render on save.
- **Category remove** — only allowed when count is 0. Disabled with a tooltip explaining why otherwise.
- **API Reference endpoint rows** — each row opens a collapsible details panel with parameter schema, response schema, and tabbed code samples (curl / TypeScript / Python).
- **Sticky save bar offset** — when on small screens or when the rail is hidden, the bar's left padding collapses to 36px so it always aligns with the content column.

## State Management

- `settings` — full settings object: `{ tokens, anthropic, sources, categories, platforms, visibility, upload, topology }`
- `draft` — same shape as `settings`; tracks user edits before save
- `unsavedSections: Set<sectionId>` — derived from `diff(draft, settings)`
- `unsavedCount: number` — derived, drives header pill + save bar
- `activeSection: sectionId` — drives both the rail highlight and which content section is rendered
- `saveBar: 'hidden' | 'visible' | 'saving' | 'saved'` — visibility + button state
- `secretReveal: Record<fieldId, expiry>` — per-secret-field reveal timers
- API:
  - `GET /api/settings` — fetch
  - `PATCH /api/settings` — atomic save of all unsaved fields
  - `POST /api/settings/visibility/bulk` — bulk-update action (separate endpoint, confirmation required)
  - `POST /api/categories` / `PATCH /api/categories/:id` / `DELETE /api/categories/:id`
  - `POST /api/sources` / `DELETE /api/sources/:id`

Persist `draft` to localStorage so the user doesn't lose edits on accidental refresh.

## Design Tokens

Identical to the rest of the Fieldcraft handoffs. **If you've already lifted tokens for Skills Catalog / System Prompt / Fleet Health / Topology Builder, reuse them.**

### Colors

| Token | Hex | Semantic role |
|---|---|---|
| `--bg` | `#0B0F1A` | Canvas, secret-field input wells |
| `--bg-1` | `#131826` | Settings cards, sticky save bar (with blur) |
| `--bg-2` | `#1A2033` | Inputs, selects, toggle off track |
| `--border` | `#232A3D` | Card outlines, control borders |
| `--border-soft` | `#1B2235` | Form-row dividers inside cards |
| `--fg` | `#EDF1FA` | Primary text |
| `--fg-2` | `#B5BDD1` | Secondary text |
| `--fg-3` | `#7A8299` | Tertiary text / description copy / labels |
| `--fg-mute` | `#535B72` | Save-state text / field foot |
| `--dt-purple` | `#6F2DA8` | Primary action (Save changes), active rail item, active tab, toggle on |
| `--dt-purple-soft` | `#8B47C7` | Rail dot for App-integration sections |
| `--dt-blue` | `#1496FF` | Rail dot for read-only/info sections, links ("Compare models →") |
| `--dt-blue-soft` | `#3FA9FF` | Link text on tinted surfaces, environment URL |
| `--dt-lime` | `#BEDF2A` | Slider fill + knob, "Visibility" rail dot |
| `--dt-green` | `#73BE28` | Saved status (check + text), "Content" rail dots |
| `--warn` | `#E0A800` | Unsaved status pill, save bar dot, secret-field amber border, rail count badge |
| `--danger` | `#E5484D` | Destructive actions (bulk visibility flip, remove source/category) |

**Discipline rule:** each accent has one job. Amber means "unsaved" everywhere (pill, badge, dot, secret-field border). Green means "saved/verified" everywhere. The rail-item dots use the type accents the rest of the app uses for the entities those sections govern.

### Type

- **Family:** `IBM Plex Sans` (UI), `IBM Plex Mono` (tokens, environment URL, App ID/Version, slider values, save-state timestamps, code samples)
- Scale:
  - `display` — 28 / 600 — page title
  - `h2` — 20 / 600 — section title
  - `body` — 13 / 400 — rowName text, control labels
  - `body-2` — 12 / 400 — rowDesc text (`--fg-3`)
  - `caption` — 11 / 600 — eyebrow (uppercase, 0.14em tracking) / status pills
  - `mono-sm` — 12 / 400 — IBM Plex Mono for identifiers, values, timestamps
  - `pill-btn` — 11 / 500 — inline pill buttons (Show, Copy, etc.)

### Spacing

- Page horizontal padding: 36px
- Header vertical: 28 top / 20 bottom
- Body grid: `240px minmax(0, 1fr)`
- Rail padding: 20×12 outer, 8×12 per item
- Content padding: 28 top / 36 sides / 96 bottom (96px reserves space above the sticky save bar)
- Card border-radius: 12px
- Form-row padding: 20×24, top-border between rows (except first)
- Form-row internal grid: `280px 1fr`, gap 32px

### Radii

- `--radius` 8px — buttons, inputs, selects, secret fields, pill buttons (rail badge uses 999px)
- `--radius-lg` 12px — settings cards
- Status pills: 999px

### Status chip pattern (used for unsaved / saved / built-in)

- `display: inline-flex; gap: 5–6px; padding: 3–5px 8–12px; border-radius: 999px;`
- Background = 10–14% alpha of the status color
- Border = 25–30% alpha of the status color
- Text = the status color at full saturation
- Optional leading icon (10–12px stroke icon) or dot (5–7px)
- Uppercase 10–11px label, 0.06–0.10em tracking, 600 weight

## Assets

- **No raster images required.**
- Icons are inline SVGs (Lucide-style 24×24 stroke icons). Used: info-circle, eye / eye-off, copy, check, chevron-down, plus, minus, x, save (floppy), trash, more-horizontal. Sizes 11–13px, `stroke-width="2"` (sometimes 2.5 for emphasis), `fill="none"`.
- Brand mark in the nav is a 24×24 6px-radius square with a 135° gradient from `--dt-purple` to `--dt-blue`. Replace with the real SE Fieldcraft brand mark when available.

## Files in this bundle

- `SE Fieldcraft Settings Design Recommendations.html` — main entry. Open in a browser to see all artboards.
- `redesign/tokens.css` — CSS custom properties for the full token set (shared with the other Fieldcraft handoffs).
- `redesign/RecommendedSettingsMockup.jsx` — **the canonical design**. Page chrome, rail, content area, form rows, sticky save bar.
- `redesign/CurrentSettingsMockup.jsx` — recreation of the existing screen for before/after context.
- `redesign/SystemCard.jsx` — palette + type-scale reference (shared with the other Fieldcraft handoffs).
- `redesign/SettingsAnnotations.jsx` — 10 ranked design recommendations with problem → fix copy.
- `redesign/design-canvas.jsx` — pan/zoom canvas shell (not part of the product, just the bundle viewer).
- `redesign/tweaks-panel.jsx` — interactive tweaks scaffold (not part of the product).

## Implementation notes

1. **Reuse tokens.** If you implemented any of the other Fieldcraft handoffs first, every color, type, and radius value is already in your codebase. Don't fork.
2. **Build the rail first.** Standard pattern, but get the grouping right ("App / Content / Other") and the color dots consistent with the rest of the app's entity-type accents.
3. **Build one form row, then duplicate.** The canonical row (280px label | control + footer) is the most reused component in this redesign — get it right once and every section becomes assembly.
4. **Build the secret field as a real component.** It's used in two places today (DT token, Anthropic key) and will be used in more (Cohere / Voyage / future LLM keys). Don't hand-roll each instance.
5. **Build the save bar last.** It's a passive observer of the draft/settings diff. Animate it in/out (translateY) when `unsavedCount` flips between 0 and >0.
6. **Don't ship the "Make all public" link.** Bulk visibility flip is a destructive operation — it gets a real button, a real confirmation modal, and the danger color treatment.
7. **API Reference is its own component.** Endpoint rows with HTTP-verb-colored status pills, tabbed code samples (curl / TS / Python) with copy buttons, and a real OpenAPI download button in the section header. Most existing API reference component libraries (Stoplight Elements, Scalar, Redocusaurus) will save you a week of work here.
8. **Keep the existing tabs.** Only their visual treatment changes — purple-tinted active background + purple border, no glow.
