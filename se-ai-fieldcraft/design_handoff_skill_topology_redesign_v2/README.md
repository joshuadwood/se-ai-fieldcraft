# Handoff: SE Fieldcraft — Skill Topology Redesign

## Overview

Visual + structural redesign of the **Skill Topology** page in SE Fieldcraft (the PMI-scored skill graph). Kills the brown banner, regroups the toolbar so filters and primary actions stop competing, replaces the rainbow filter pills with a segmented control, restructures the page into a three-panel layout (facets · canvas · inspector), and finally **colors edges by relationship type** so a 142-edge graph stops reading as faint lime spaghetti. Applies the same Dynatrace palette and color discipline as the rest of the SE Fieldcraft redesigns.

## About the Design Files

The files in this bundle are **design references created in HTML** — prototypes that show the intended look and behavior, not production code to copy directly. Your task is to **recreate these designs inside the SE Fieldcraft codebase's existing environment** (React + whatever graph library it uses — React Flow, Cytoscape, D3, or hand-rolled SVG) using its established patterns. If the codebase has no chosen framework yet, pick the most appropriate one and implement there.

## Fidelity

**High-fidelity.** Final colors, type, spacing, layout, and interactions. Reproduce pixel-faithfully using the codebase's existing libraries — but if a graph library is already in use (Cytoscape with `cytoscape.js-fcose` is the strongest fit for 50+ node PMI graphs), drive nodes and edges through its component model and style its outputs to match the spec below. React Flow also works well at this scale. Match the visual result, not the implementation.

## Screens / Views

### Skill Topology · Graph (main screen)

**Purpose:** Visualize the PMI-scored relationship graph of every skill in the catalog. Filter by category, source, edge type, and PMI threshold. Click a node to inspect its metadata + outgoing/incoming edges. Click Recompute to re-run PMI scoring.

**Layout (1500px design width, ~980px tall):**

```
┌─ Top nav (1 row, 14px 36px, bottom border)
│   brand · "SE Fieldcraft" · v0.25.0  ·  [Skills | System Prompt | Topology* | Settings]
├─ Page header (24px 36px 16px)
│   ├ breadcrumb: Topology › Skill graph
│   ├ title: "Skill topology" (26/600)
│   ├ subtitle (mono): "56 skills · 142 edges · recomputed 12m ago"
│   └ actions (right): [Clusters] (ghost) [↻ Recompute] (purple primary)
├─ Toolbar (10px 36px 12px, top + bottom border, semi-transparent bg, flex-wrap)
│   ┌ search input · [All categories ▾] · [All sources ▾]
│   │   1×22 divider
│   ┌ edge-type segmented control [● Co-occurs | ● Depends | ● Refs]
│   │   1×22 divider
│   ┌ PMI ≥ slider [────|──────] 0.40
│   ┌ "Isolated nodes" lime filter chip
│   └ right cluster: [▦ Auto-layout] [⊡ Fit to view]
└─ Body (3-col grid: 240px facets | 1fr canvas | 300px inspector)
    ├─ Facets (left, semi-transparent bg)
    │   ├ Head: "Skills" + count "56 / 56" (mono mute)
    │   ├ Group "On graph" with [All · None] inline links (blue-soft, muted)
    │   └ Rows: 14×14 checkbox + mono skill name (truncated with ellipsis)
    ├─ Canvas (center, dot-grid bg)
    │   ├ Mode badge top-left: ● 56 nodes · 142 edges
    │   ├ Legend top-right: blue/purple/green edge swatches with labels
    │   ├ Tool palette top-right: reset layout
    │   ├ Nodes (see contract below)
    │   ├ Edges (see contract below)
    │   ├ Minimap bottom-left: 180×110, category-colored node dots + viewport rect
    │   └ Zoom group bottom-right: [+] [100%] [−]
    └─ Inspector (right, semi-transparent bg)
        ├ Head: "SELECTED SKILL" eyebrow + mono name + category/source/version pills
        ├ Metadata: Tokens, PMI score, Edges (N outgoing · N incoming), Last ingest
        ├ Outgoing list: edge-type bar · mono name · PMI value
        ├ Incoming list: same row pattern
        └ Footer: "Focus on this skill" full-width ghost button
```

### Component contracts

**Skill node card** (`bg-1`, 10px radius, 12×14/10 padding, 200px min width, drop shadow `0 4 14 rgba(0,0,0,0.45)`):
1. **Left accent rail** — 3px wide, full inner height minus 12px margins, color = category accent
2. **Head row** — mono name (13/600) on the left, mono version (10/`--fg-mute`) on the right
3. **Tag row** — outlined category pill (color-tinted) + outlined source pill (neutral). Both use the chip pattern.
4. **Foot row** — mono token count + thin 3px PMI bar filling at the node's PMI score (colored in the category accent) + mono "PMI 0.78"
5. **Selected state** — border becomes 1.5px `--dt-purple`, plus a 6px halo `box-shadow: 0 0 0 6px rgba(111,45,168,0.18), 0 4px 14px rgba(0,0,0,0.5)`

**Edge** (SVG `<line>` between node-rectangle midpoints, drawn under nodes):
- **Co-occurs**: stroke `#1496FF` (blue), `stroke-dasharray="6 5"`, **no arrowhead** (undirected)
- **Depends**: stroke `#8B47C7` (purple-soft), `stroke-dasharray="3 6"`, **arrowhead at target** (directed)
- **Refs**: stroke `#73BE28` (green), `stroke-dasharray="3 6"`, **arrowhead at target** (directed)
- **Stroke weight scales with PMI score**: `0.8 + pmi * 1.6` (so 0.40 = 1.44px, 0.78 = 2.05px). Cap at 2.4px.
- **Animated marching dashes** — every edge animates `stroke-dashoffset` to convey flow/motion:
  ```css
  @keyframes rsk-march { to { stroke-dashoffset: -36; } }
  .rsk-edge        { animation: rsk-march 1.6s linear infinite; }  /* co-occurs */
  .rsk-edge--slow  { animation: rsk-march 2.4s linear infinite; }  /* depends / refs */
  ```
  Co-occurs flows in either direction (undirected); depends/refs flow toward the target alongside the arrowhead. Respect `prefers-reduced-motion` — set `animation: none` for users who opt out.
- **Opacity** 0.85 by default; 1.0 when either endpoint is selected; 0.3 when neither endpoint is in the selection's neighborhood.
- **Hover** — stroke becomes `--dt-lime` and a tooltip appears with `"<from> →[type]→ <to>  ·  PMI 0.61"`.

**Category → color map** (skill category accent system):
- Observability       → `--dt-blue`        (`rgb(20, 150, 255)`)
- AI / ML             → `--dt-purple-soft` (`rgb(139, 71, 199)`)
- Infrastructure      → `--dt-lime`        (`rgb(190, 223, 42)`)
- Ingest              → `--dt-green`       (`rgb(115, 190, 40)`)
- UX / Frontend       → `--warn`           (`rgb(224, 168, 0)`)
- Security            → `--danger`         (`rgb(229, 72, 77)`)
- General (unmapped)  → `--fg-2`           (neutral)

Categories that don't fit the existing palette should use neutral `--fg-2` rather than be assigned ad-hoc colors. **Don't paint a node whatever color "looks nice"** — that's the failure mode the redesign corrects.

**Clustered view (collapsed mode)** — toggled from the page-header "Clusters" button (becomes the purple-primary "Clusters collapsed" when active). When active:
- The 56 individual skill cards are replaced by **cluster bubbles**, one per detected cluster.
- **Cluster bubble** (`bg-1`, 14px radius, 12×14/10 padding, 160px wide, soft halo `0 0 0 6px rgba(<cluster color>, 0.10), 0 6px 18px rgba(0,0,0,0.45)`):
  1. **Head row** — 8×8 colored dot + cluster label (13/600) + count chip on the right (mono, `rgba(<cluster color>, 0.14)` bg, `rgba(<cluster color>, 0.3)` border)
  2. **Member preview** — first 3 member skill names in mono 10/`--fg-3`, ellipsis-truncated
  3. **Footer** — chevron-down + "Expand" link (mono 10/`--fg-mute`); clicking re-expands just that cluster back into individual skill nodes, leaving other clusters collapsed
- Edges between clusters are **aggregated**: stroke weight scales with member-pair count rather than per-pair PMI; same color-by-type rules apply.
- The **mode badge** in the canvas swaps to `"N clusters · M skills"`.
- The **minimap** also collapses to show one dot per cluster (8px round) instead of per skill (4px square).

**Cluster detection** runs on `/api/topology/cluster?algo=louvain` (default) or `?algo=leiden`. Results cached server-side; user can re-detect via the Recompute button.

**Edge-type segmented control** (toolbar):
- Outer: `bg-1`, 1px `--border`, 8px radius, 3px padding
- Each button: 5×10 padding, 5px radius, 11/500 font. Active = `bg-2` + `--fg`. Inactive = transparent + `--fg-3`.
- Leading 8×8 dot in the relationship-type color (color appears **once per row**, not three times — that was the rainbow problem).

**PMI slider**:
- Track: 110×4, `--bg-2` base
- Fill + knob: `--dt-lime` (single data-viz accent — never blue; blue is for the Co-occurs edge type)
- Knob: 14×14 circle, 2px `--bg` stroke
- Label: `PMI ≥` uppercase eyebrow (11/`--fg-3`, 0.1em tracking)
- Value readout: mono 12px, 32px right-aligned column

**Inspector edge row** (used in Outgoing / Incoming sections):
- Container: `bg-1`, 6px radius, 6×8 padding, 11px font
- Layout: 14×2 color bar (matches edge type) · mono name (flex 1, ellipsis truncate) · mono PMI value
- Click → focuses the connected node on the canvas (pan + selection swap)

## Interactions & Behavior

- **Recompute** — primary purple button in the header. Confirmation modal warns "This will re-score ~3,000 skill pairs and may take ~30s." Triggers `/api/topology/recompute`; on completion, re-fetches `/api/topology/graph` and updates the meta line's "recomputed Nm ago" timestamp.
- **Clusters** — toggles cluster-detection mode. Cluster hulls appear behind nodes at low opacity, colored by cluster id. Toggling on switches the mode badge to "12 clusters · 56 nodes".
- **Search** — filters facets + dims non-matching nodes on the canvas to 0.2 opacity. Edges connecting two dimmed nodes also dim.
- **Category / Source selects** — multi-select dropdowns. Filtered nodes hide; their edges hide too.
- **Edge-type segmented control** — multi-toggle (you can have all three on simultaneously, or just one). Hiding a type also hides its arrowhead markers.
- **PMI slider** — live-filters edges. Edges below the threshold disappear from canvas, minimap, and inspector lists. Counter in meta line updates.
- **Isolated nodes filter** — when on, hide nodes that have zero edges above the current PMI threshold. When off (default), show them.
- **Auto-layout** — runs a force-directed layout (fcose / d3-force) on the current filtered subgraph. 400ms ease-out animation to new positions.
- **Fit to view** — scales + pans so all visible nodes fit with 32px padding.
- **Reset layout** — restores the canonical positions from the server-stored layout for this graph version.
- **Node click** — selects the node, updates the inspector. Border + halo treatment applied. URL hash updates to `#skill=<id>`.
- **Node double-click** — pans + zooms to focus, dims everything outside the 1-hop neighborhood. Effectively the "Focus on this skill" action from the inspector.
- **Edge click** — selects the edge (inspector shows edge details: from, to, type, PMI, last seen).
- **Empty selection** — inspector shows a global summary: total nodes, total edges, top 5 clusters, top 5 highest-PMI edges.
- **Minimap** — clicking pans the main viewport. The lime viewport rect is draggable.
- **Zoom** — buttons + mouse wheel + ⌘/Ctrl-scroll. Clamp 25%–400%.

## State Management

- `graph: { nodes: SkillNode[], edges: SkillEdge[], computedAt: timestamp }`
  - `SkillNode: { id, name, version, category, source, tokens, pmi, position }`
  - `SkillEdge: { id, from, to, type: 'cooccurs' | 'depends' | 'refs', pmi }`
- `filters: { search, categories: Set, sources: Set, edgeTypes: Set, pmiMin, showIsolated }`
- `selection: { kind: 'node' | 'edge' | 'none', id }`
- `viewport: { x, y, zoom }`
- `cluster: { mode: 'off' | 'on', detected: Cluster[] }`
- API:
  - `GET /api/topology/graph` — full graph
  - `POST /api/topology/recompute` — kicks off PMI rescoring
  - `GET /api/topology/cluster?algo=louvain` — cluster detection
- Persist `viewport` + `filters` to URL/localStorage so the user's view survives reload.

## Design Tokens

Identical to the rest of the Fieldcraft handoffs. **If you've already lifted tokens for any of the other Fieldcraft pages, reuse them.**

### Colors

| Token | Hex | Semantic role |
|---|---|---|
| `--bg` | `#0B0F1A` | Canvas background base (under the dot grid) |
| `--bg-1` | `#131826` | Node cards, inspector cards, panels |
| `--bg-2` | `#1A2033` | Inputs, segmented-control active cell, slider track |
| `--border` | `#232A3D` | Card outlines, control borders |
| `--border-soft` | `#1B2235` | Subtle separators inside panels |
| `--fg` | `#EDF1FA` | Primary text |
| `--fg-2` | `#B5BDD1` | Secondary text |
| `--fg-3` | `#7A8299` | Tertiary text / labels |
| `--fg-mute` | `#535B72` | Decorative / disabled text |
| `--dt-purple` | `#6F2DA8` | Primary action (Recompute), active tab, selected-node border + halo |
| `--dt-purple-soft` | `#8B47C7` | **Depends edge** color, AI/ML category accent |
| `--dt-blue` | `#1496FF` | **Co-occurs edge** color, Observability category accent, "All / None" links |
| `--dt-blue-soft` | `#3FA9FF` | Link text on tinted surfaces |
| `--dt-lime` | `#BEDF2A` | PMI slider fill + knob, hover edge highlight, Infrastructure category accent, minimap viewport rect, "Isolated" filter chip |
| `--dt-green` | `#73BE28` | **Refs edge** color, Ingest category accent, "active" mode-badge dot |
| `--warn` | `#E0A800` | UX category accent |
| `--danger` | `#E5484D` | Security category accent, destructive actions |

**Discipline rule:** the edge type → color mapping is permanent and never changes — Co-occurs is always blue, Depends is always purple, Refs is always green. **Don't paint edges by category color or by PMI gradient** — relationship type is the most important attribute, and the user needs to learn it once.

### Type

- **Family:** `IBM Plex Sans` (UI), `IBM Plex Mono` (skill names, versions, token counts, PMI scores, edge labels, counts)
- Scale:
  - `display` — 26 / 600 — page title
  - `h2` — 15 / 600 — inspector skill name
  - `body` — 13 / 600 — node name (mono)
  - `body-2` — 12 / 400 — facets row, controls, dropdown values
  - `caption` — 11 / 500 — eyebrows (uppercase, 0.14em tracking), labels, status text
  - `mono-sm` — 10–11 / 400 — version, PMI value, foot rows
  - `nano` — 9 / 600 — category pill, edge legend label

### Spacing

- Page horizontal padding: 36px
- Header vertical: 24 top / 16 bottom
- Toolbar: 10 top / 12 bottom; control-group separators are 1×22 dividers
- Body grid: `240px minmax(0, 1fr) 300px` — left and right panels are fixed width
- Facets internal padding: 16/18 outer head, 6/10 per row
- Inspector body padding: 14×18, vertical gap 16
- Canvas: no inner padding — nodes are positioned absolutely in graph coordinates
- Node card padding: 12 top / 14 right / 10 bottom / 14 left
- Edge marker arrowhead viewBox 0 0 10 10, `markerWidth/Height="6"`, `refX="9"`, `orient="auto-start-reverse"`

### Radii

- `--radius` 8px — buttons, inputs, selects, slider track, segmented controls
- `--radius-lg` 10px — node cards, panels
- Status pills: 999px

### Dot-grid canvas background

```css
background: var(--bg);
background-image: radial-gradient(circle at center, rgba(170, 188, 226, 0.08) 1px, transparent 1px);
background-size: 20px 20px;
```

Static in screen-space (intentional — graph zoom changes node sizes but not the background grid; this provides a stable spatial reference).

### Status chip pattern (reused everywhere)

- `display: inline-flex; gap: 5–6px; padding: 2–6px 7–12px; border-radius: 999px;`
- Background = 10–14% alpha of the status color
- Border = 25–35% alpha of the status color
- Text = the status color at full saturation
- Uppercase 9–11px label, 0.06–0.10em tracking, 600 weight

Used for: category pills on nodes & inspector, "active" mode-badge, source pills (using neutral `bg-2` + `--fg-3`), edge-type segmented-control color dots (8×8 plain dots, not pills).

## Assets

- **No raster images required.**
- Icons are inline SVGs (Lucide-style 24×24 stroke icons). Used: search, plus, minus, check, chevron-down, refresh-cw, layout-grid, maximize, grid-2x2, dots-six (drag handle pattern), zoom-in, zoom-out, external-link. Sizes 11–13px, `stroke-width="2"` (occasionally 2.5 for emphasis), `fill="none"`.
- Brand mark in the nav is a 24×24 6px-radius square with a 135° gradient from `--dt-purple` to `--dt-blue`. Replace with the real SE Fieldcraft brand mark when available.

## Files in this bundle

- `SE Fieldcraft Skill Topology Design Recommendations.html` — main entry. Open in a browser to see all artboards.
- `redesign/tokens.css` — CSS custom properties for the full token set (shared with the other Fieldcraft handoffs).
- `redesign/RecommendedSkillTopologyMockup.jsx` — **the canonical design**. Page chrome, toolbar groups, facets, canvas with full chrome, inspector.
- `redesign/CurrentSkillTopologyMockup.jsx` — recreation of the existing screen for before/after context (with dashed lime spaghetti edges intentionally preserved to communicate the problem).
- `redesign/SystemCard.jsx` — palette + type-scale reference (shared with the other Fieldcraft handoffs).
- `redesign/SkillTopologyAnnotations.jsx` — 10 ranked design recommendations with problem → fix copy.
- `redesign/design-canvas.jsx` — pan/zoom canvas shell (not part of the product, just the bundle viewer).
- `redesign/tweaks-panel.jsx` — interactive tweaks scaffold (not part of the product).

## Implementation notes

1. **Reuse tokens.** If you implemented any of the other Fieldcraft handoffs first, every color, type, and radius value is already in your codebase. Don't fork.
2. **Pick a graph library before you start.** For 50–500 nodes with custom-styled cards as node bodies, **Cytoscape with `cytoscape.js-fcose`** is the strongest fit — it handles force-directed layout, clustering, multi-edge styling, panning/zoom, and minimap out of the box. React Flow also works and is more React-idiomatic. Hand-rolled SVG works only if you're prepared to re-implement layout and clustering yourself.
3. **Build the toolbar first.** Edge-type segmented control + PMI slider + Isolated chip + layout actions + primary CTA. Get the grouping and divider rhythm right — it sets the visual baseline.
4. **Build the node card next.** Category-colored left accent + mono name + outlined pills + PMI bar foot row. This is the most-repeated element on the page; one good template renders 56× cleanly.
5. **Build the edge styling.** Three distinct types with three distinct colors + three line treatments (dashed/solid+arrow/solid+arrow) + PMI-scaled stroke weight. Get the arrow markers right (`refX="9"`, `orient="auto-start-reverse"`).
6. **Build the canvas chrome.** Mode badge top-left, legend top-right, tool palette top-right next to it, minimap bottom-left, zoom group bottom-right. Four corners give the user spatial reference at all times.
7. **Build the facets panel.** Standard pattern: search + group labels + checkbox rows. Truncate skill names with ellipsis — they get long.
8. **Build the inspector last.** It's a passive observer of `selection` state. Outgoing/Incoming edge rows reuse the edge color from the canvas — same color appears in two places, never different shades.
9. **Persist the graph layout.** The server should store the canonical node positions per recompute. localStorage-cache the user's pan/zoom so they return to where they were.
10. **Keep the existing tabs.** Only their visual treatment changes — purple-tinted active background + purple border, no glow.
