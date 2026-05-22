# Handoff: SE Fieldcraft — Skills Catalog Redesign

## Overview

Visual + structural redesign of the **Skills Catalog** screen in the internal SE Fieldcraft tool. The redesign applies the Dynatrace brand palette (`#6F2DA8`, `#1496FF`, `#BEDF2A`, `#73BE28`) with disciplined semantic roles, restructures the page header, replaces the category donut with a horizontal bar chart, adds per-skill download sparklines, and rebuilds the skill card with a clear visual hierarchy.

## About the Design Files

The files in this bundle are **design references created in HTML** — prototypes that show the intended look and behavior, not production code to copy directly. Your task is to **recreate these designs inside the SE Fieldcraft codebase's existing environment** (React + whatever component library it uses) using its established patterns. If the codebase has no chosen framework yet, pick the most appropriate one and implement there.

The HTML uses inline-JSX + Babel for fast iteration; expect to translate it into the project's actual component/style system (e.g. styled-components, Tailwind, CSS modules, design-token primitives).

## Fidelity

**High-fidelity.** Final colors, type, spacing, layout, and interactions. Reproduce pixel-faithfully using the codebase's existing libraries — but if the codebase has a design system, prefer its primitive components (Button, Card, Input, etc.) over hand-rolled DOM. Match the visual result, not the implementation.

## Screens / Views

### Skills Catalog (main screen)

**Purpose:** Browse, search, filter, and install reusable agent "skills" sourced from GitHub Copilot, Claude Code, and local folders.

**Layout (1500px design width):**

```
┌─ Top nav (1 row, 18px 36px)
│   brand mark · "SE Fieldcraft" · version  ·  [Skills | System Prompt | Topology | Settings]
├─ Page header (32px 36px 24px)
│   breadcrumb → "Skills catalog" (30px) → subtitle      [Download all] [+ Add skill]
├─ Stat strip (5 cards, grid-cols 1.1 1.1 1.1 1.6 2)
│   Total skills | Sources | Downloads | Uploads sparkline | By category (bars)
├─ Sticky toolbar (14px 36px, border top/bottom)
│   [search 280px] [chip] [chip] [chip] [chip]                    [grid|list toggle]
└─ Skill cards (3-col grid by default, 18px gap, 24px 36px 48px)
    ├─ Card · Card · Card
    └─ Card · Card · Card
```

**Skill card structure (4 rows, 22px padding, 12px radius, `bg-1` surface, `border` outline):**

1. **Identity row** — mono name (13px/600) + category line (11px) on left, "● Private" green status on right
2. **Meta row** — blue source pill + version mono text + ref count
3. **Description** — 3-line clamped body text (13px/1.55), `fg-2`
4. **Sparkline row** *(new)* — "DOWNLOADS · 14D" label + total count + 14-point line chart with lime gradient fill
5. **Footer row** — Tokens + Updated meta on left, [View] [Install] buttons on right

## Interactions & Behavior

- **Tab nav** — active tab has purple-tinted background (`rgba(111, 45, 168, 0.18)`) + purple border
- **Filter chips** — clicking toggles active state (filled blue tint); clicking the × removes the chip
- **Search input** — debounced filter across name, category, source, dependencies
- **View toggle** — switches catalog grid between cards (3-col grid) and rows (1-col list)
- **Skill card hover** — border lightens slightly (`border-color .15s` transition)
- **Install button** — purple primary, persists install state; success swaps to "Installed ✓" in green
- **Sparkline** — purely decorative read; could become interactive tooltip on hover at v2
- **Sticky toolbar** — toolbar pins to top of scroll container with `backdrop-filter: blur(6px)`

## State Management

- `filters: { source, category, platform, tokenWeight }` — controls visible cards
- `searchQuery: string` — text filter
- `viewMode: 'grid' | 'list'` — toggle state
- `selectedSkill: id | null` — for the detail panel (future)
- `installState: Record<skillId, 'idle' | 'installing' | 'installed' | 'error'>`
- Data fetched from existing Skills API: `GET /api/skills` returning `Skill[]` with the shape used in `RecommendedMockup.jsx` (`SKILLS` constant).

## Design Tokens

### Colors

| Token | Hex | Semantic role |
|---|---|---|
| `--bg` | `#0B0F1A` | Canvas / full-screen background |
| `--bg-1` | `#131826` | Cards, panels, raised surfaces |
| `--bg-2` | `#1A2033` | Inputs, controls, hover wells |
| `--border` | `#232A3D` | Card outlines, dividers |
| `--border-soft` | `#1B2235` | Subtle separators (inside cards) |
| `--fg` | `#EDF1FA` | Primary text |
| `--fg-2` | `#B5BDD1` | Secondary text |
| `--fg-3` | `#7A8299` | Tertiary text / labels |
| `--fg-mute` | `#535B72` | Decorative text only |
| `--dt-purple` | `#6F2DA8` | **Primary action**, selection, brand moments |
| `--dt-purple-soft` | `#8B47C7` | Purple hover / lighter brand accent |
| `--dt-blue` | `#1496FF` | Links, source tags, info |
| `--dt-blue-soft` | `#3FA9FF` | Blue hover / chip text |
| `--dt-lime` | `#BEDF2A` | Data-viz highlight (sparklines, key series) |
| `--dt-green` | `#73BE28` | Status: active / private / verified |
| `--warn` | `#E0A800` | Warnings (not yet used) |
| `--danger` | `#E5484D` | Errors (not yet used) |

**Discipline rule:** each accent has exactly **one** semantic job. Do not paint borders, badges, and stat cards with whatever brand color "looks nice" — that is the failure mode the redesign corrects.

### Type

- **Family:** `IBM Plex Sans` (UI), `IBM Plex Mono` (IDs, versions, counts, tokens, sparkline labels)
- Scale (size / weight):
  - `display` — 30 / 600 — page title
  - `h2` — 20 / 600 — section title
  - `body` — 14 / 400 — card body / subtitle
  - `caption` — 11 / 500 — eyebrow / label (uppercase, 0.14em tracking)
  - `mono` — 13 / 400 — IBM Plex Mono for identifiers

### Spacing

- Page padding: 36px horizontal
- Section vertical rhythm: 24px / 28px
- Card padding: 22px (comfortable) or 16px (compact)
- Card internal gap: 14px (comfortable) or 10px (compact)
- Grid gap (catalog): 18px

### Radii & shadow

- `--radius` 8px — buttons, inputs, chips
- `--radius-lg` 12px — cards, panels, stat cards
- No drop shadows on cards (use border outlines instead).
- Status dot uses a 3px soft halo: `box-shadow: 0 0 0 3px rgba(115, 190, 40, 0.18)`

### Sparkline details

- ViewBox `0 0 180 36`, no fixed aspect (`preserveAspectRatio="none"`)
- 14 data points, normalized into the viewBox
- Stroke width 1.6, `stroke-linecap: round`, `stroke-linejoin: round`
- 2.5px filled dot at the last point
- Gradient fill below the line: 35% → 0% alpha of the line color
- Default line color: `#BEDF2A` (lime)
- Sits in its own row separated by a 1px `--border-soft` top border, 10px padding-top

## Assets

- No raster images required.
- Icons are inline SVGs (Lucide-style 24×24 stroke icons): magnifying glass, download arrow, plus, chevron-down, X, grid-2x2, list, color circle. Sizes 12–16px, `stroke-width="2"`, `fill="none"`.
- Brand mark in the nav is a 24×24 6px-radius square with a 135° gradient from `--dt-purple` to `--dt-blue`. Replace with the real SE Fieldcraft brand mark when available.
- Avatar/account chip and global search were intentionally removed from the top nav.

## Files in this bundle

- `SE Fieldcraft Design Recommendations.html` — main entry. Open in a browser to see all three artboards on a pan/zoom canvas: current state, recommended redesign, color system, and annotated recommendations.
- `redesign/tokens.css` — CSS custom properties for the full token set.
- `redesign/RecommendedMockup.jsx` — **the canonical design**. Contains layout, skill card, sparkline, stat strip, toolbar.
- `redesign/CurrentMockup.jsx` — recreation of the existing screen for before/after context.
- `redesign/SystemCard.jsx` — palette + type-scale reference page.
- `redesign/Annotations.jsx` — 10 ranked design recommendations with problem → fix copy.
- `redesign/design-canvas.jsx` — pan/zoom canvas shell (not part of the product, just the bundle viewer).
- `redesign/tweaks-panel.jsx` — interactive tweaks panel scaffold (not part of the product).

## Implementation notes

1. **Start by lifting the tokens** into the codebase's existing token system (Tailwind config, CSS vars, or theme object). Do not introduce new color variables outside this set.
2. **Build the skill card first** — it's the highest-density element and exercises every token. Get it right, then build outward to toolbar/stats/header.
3. **The sparkline** can be implemented with whatever charting library the codebase already uses (Recharts, Visx, custom SVG). It is intentionally simple — a stroked path + gradient area + endpoint dot.
4. **Replace the donut** in the category breakdown with a sorted horizontal bar chart. The current donut is misleading at the 20/2/1/1/1/1 distribution.
5. **Remove the brown banner** entirely. Use the standard page-header pattern.
6. **Keep the existing tabs** (Skills, System Prompt, Topology, Settings) — only their visual treatment changes.
