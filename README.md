# SE AI Fieldcraft

A Dynatrace **Strato** app for building a library of AI **skills** and **system prompts**. It catalogs Claude `SKILL.md` files, enriches them with AI‑computed context triggers and dependencies, visualizes how they relate to one another as a topology graph, and composes downloadable `CLAUDE.md` system prompts from reusable sections. All data is persisted on the Dynatrace platform via the Document API.

**Current version:** `v0.31.2`
**App ID:** `my.se.ai.fieldcraft` · **Environment:** `https://qof78400.apps.dynatrace.com/`

> ⚠️ **Unofficial community application** — field developed, **not an official Dynatrace application** and not supported by Dynatrace (you cannot open a support ticket on it). Use at your own risk. A boot‑time notice states this in‑app; you may file issues on this repository or fork it for your own use.

---

## Table of Contents

- [Overview](#overview)
- [Screenshots](#screenshots)
- [Features](#features)
- [Quick Start](#quick-start)
- [Installation & Token Permissions](#installation--token-permissions)
- [Architecture](#architecture)
- [Storage Schema](#storage-schema)
- [Skill Data Model](#skill-data-model)
- [AI Enrichment & Recommendations](#ai-enrichment--recommendations)
- [Topology Graph](#topology-graph)
- [skill_watcher — background sync daemon](#skill_watcher--background-sync-daemon)
- [API Reference](#api-reference)
- [Project Structure](#project-structure)
- [Theming](#theming)
- [Available Scripts](#available-scripts)
- [Versioning](#versioning)

---

## Overview

SE AI Fieldcraft turns a scattered collection of Claude skills into a managed, searchable, versioned library, and makes it easy to author the `CLAUDE.md` system prompts that put those skills to work. Skills can be added by hand in the UI or **synced automatically** from a local folder by the bundled [`skill_watcher` daemon](#skill_watcher--background-sync-daemon). It runs entirely on Dynatrace AppEngine — the UI is TypeScript/React on the Strato design system, persistence is the Document API, and all outbound AI calls run server‑side in App Functions. The Anthropic key is entered once in Settings and stored in its own document; the App Functions read it server‑side, so it is never sent from the browser on enrichment or recommendation calls.

Eight areas, each a top‑nav tab:

| Tab | What it's for |
|---|---|
| **Skills** | Upload, browse, filter, enrich, version, and download the skill catalog |
| **System Prompt** | Compose `CLAUDE.md` from reorderable sections; reference skills inline; save history |
| **Topology** | Interactive graph of how skills co‑occur, depend on, and reference each other |
| **Adoption** | Which skills are actually used in saved prompts vs. never used or merely downloaded |
| **Field Notes** | A quick read on what the app does, why it's useful, and its impact — for anyone new to it |
| **Feedback** | A "Send feedback" mailto button addressed to the Settings → Feedback email (defaults to `josh.wood@dynatrace.com`) |
| **Settings** | Sources, categories, platforms, API credentials, visibility, feedback recipient, and graph tuning |
| **About** | App metadata (version, author, description) and the Document API permissions the app requires |

---

## Screenshots

### Skills Catalog
Browse, filter, enrich, version, and download your Claude skill library. A stats strip shows total skills, sources, downloads, prompt uses, a 14‑day upload sparkline, and category distribution; each card carries a quality score, source, version, triggers, and dependency links.

![Skills Catalog](se-ai-fieldcraft/docs/screenshots/skills-catalog.jpg)

### Skill Details
Per‑skill deep dive: parsed metadata, computed token weight and tool targets, AI‑enriched context triggers and dependencies, quality checks, version history, and similar‑skill/merge actions.

![Skill Details](se-ai-fieldcraft/docs/screenshots/skill-details.jpg)

### Topology Graph
Interactive Cytoscape graph of how skills co‑occur, depend on, and reference each other — with clusters, keystone centrality, a dependency‑cycle highlight, minimap, and top‑PMI‑edge panel.

![Topology Graph](se-ai-fieldcraft/docs/screenshots/topology.jpg)

### System Prompt Builder
Compose structured `CLAUDE.md` files from reorderable sections with a markdown toolbar. Reference your skill library inline, get AI skill recommendations from the Tasks section, save to history, and download as markdown.

![System Prompt Builder](se-ai-fieldcraft/docs/screenshots/system-prompt.jpg)

### Settings
Configure sources, categories, platforms, DT platform & Anthropic credentials, document visibility, the API reference, `skill_watcher` binaries, and topology graph parameters.

![Settings](se-ai-fieldcraft/docs/screenshots/settings.jpg)

### Community Disclaimer (on boot)
A one‑time notice shown on every load until dismissed with "Don't show this again," making clear this is an unofficial community app and linking to the repository. The dismissal is stored per‑user (Document API), so it follows you across devices.

![Community disclaimer](se-ai-fieldcraft/docs/screenshots/disclaimer.jpg)

---

## Features

### Skills Catalog
- **Upload** a skill folder of `SKILL.md` files (single or recursive directory scan) with a chosen **source** label applied to the whole batch.
- **Automatic sync** — the [`skill_watcher` daemon](#skill_watcher--background-sync-daemon) (Go or Python) watches a local directory and auto‑uploads new/changed skills on a poll interval, so on‑disk edits keep the catalog current without manual uploads.
- **Auto‑parsing** of frontmatter and body: name, description, category, tags, tools, model, summary, line count, approximate token weight, and regex‑scanned tool targets (Claude Code, Copilot, Cursor, MCP, …).
- **AI enrichment** — server‑side Anthropic calls compute `context_triggers` (3–5 "use when" phrases) and `depends_on` (related skills from your catalog). Enrich one skill or bulk‑enrich a selection.
- **Batch‑enrich missing triggers** — a one‑click strip appears when any skills have no `context_triggers`, enriching them all in a single pass with progress.
- **Versioning** — same‑day edits bump the minor version (`1.0 → 1.1`); a later‑day edit bumps major (`1.1 → 2.0`). Every change appends a snapshot to `versionHistory[]`.
- **Version history modal** — click a version badge for a field‑level diff across snapshots.
- **References** — files from a skill's `references/` subdirectory are imported and shown.
- **Download** — per‑skill ZIP (`SKILL.md` + generated `README.md` + `references/`) or **Download All** as a dated catalog ZIP, with a progress bar.
- **Download tracking** — per‑skill 14‑day download sparklines and a total‑downloads stat.
- **Usage tracking** — every skill referenced in a prompt saved to history, or copied via "Copy SKILL.md" on a skill's detail page, increments that skill's usage count; surfaced as a per‑card 14‑day "used in prompts" sparkline and a total prompt‑uses stat, the adoption counterpart to downloads.
- **Quality score** — each skill is graded 0–100 on the properties that drive correct agent selection (specific description, `USE FOR` / `DO NOT USE FOR` guidance, ≥3 triggers, reasonable size, unique name); a `Q` chip on the card and a full check‑by‑check breakdown on the detail page.
- **One‑click Improve** — when a skill fails a text‑fixable quality check, an **Improve** button asks Anthropic to draft the missing pieces (tighter description, `USE FOR` / `DO NOT USE FOR` guidance, more triggers). Each part is shown as a reviewable diff with per‑part accept toggles before it's saved (bumping the version, so it's reversible from history).
- **Overlap detection** — near‑duplicate skills (high lexical overlap of name/description/triggers) are flagged with a `⧉` count on the card and a "Similar skills" list on the detail page, so consolidation candidates surface before the catalog rots.
- **Merge** — from the "Similar skills" list, merge a near‑duplicate into the current skill: pick the winning value field‑by‑field, choose which skill survives (keeping its id and history), and the other is deleted while any dependants are automatically repointed to the survivor.
- **Referential‑integrity dependencies** — `depends_on` is stored by skill **id**, not name, so renaming a skill can't silently orphan the skills that depend on it. Dependency chips resolve to each skill's current name and link to it; genuinely missing ones show a broken‑reference warning. A one‑time upgrade‑on‑read migration converts any pre‑existing name‑based dependencies, preserving unresolved names for the warning.
- **Dependency‑cycle detection** — `depends_on` should be acyclic. If a skill participates in a cycle (A → B → A), the detail page flags it with the full cycle path; the Topology page can highlight all cycle members.
- **Needs‑attention strip** — flags skills that are actively used in prompts but haven't been updated in 30+ days, with quick links to each and a "Review stale" shortcut; connects the usage KPI to concrete hygiene action.
- **Filtering** — by source, category, platform, tool target, dependency, time range, token weight (slider), staleness, and favorites; plus full‑text search.
- **Per‑card actions** — pin/favorite, toggle visibility (Private ↔ Shared with tenant), inline category edit, view, delete, and clickable `depends_on` links that scroll to the target card.
- **Grid / list** view toggle, responsive down to a mobile filter drawer.

### System Prompt Builder
- **Reorderable section cards** with drag handles and drop indicators, plus a numbered **outline rail** with scrollspy.
- **Markdown toolbar** per section: bold, italic, inline code, code block, H1/H2/H3, bullet lists.
- **Section templates** — persist a section's content by name so it auto‑fills on future prompts.
- **Skill references** — a picker (filter by source/category, multi‑select) inserts skills as markdown with their path, context triggers, references, and dependencies expanded.
- **AI recommendations** — "Make recommendation" analyzes your **Tasks** section and suggests the top skills with a reason; optional auto‑recommend fires as you type (when enabled and an Anthropic key is set).
- **Used‑together suggestions** — a "Skills often used together" strip surfaces catalog skills related (by the topology graph's co‑occurrence, depends, and reference edges) to what you've already referenced, each a one‑click add — turning the graph from a passive view into a compose‑time assistant.
- **Dependency‑completeness check** — a "Missing dependencies" warning lists the full **transitive** `depends_on` closure of referenced skills that isn't itself in the prompt (so "Add all" pulls a dependency's own dependencies too), with per‑skill and "Add all" buttons.
- **Token‑budget meter** — the header shows the assembled prompt's approximate token cost with a fill bar against a soft budget, warning as it grows (skills you reference are inlined as text and count against every turn).
- **History** — save prompts to a rolling history (up to 50), load or delete any entry, versioned `v1, v2, …`.
- **Prompt diff** — for any saved prompt with an earlier version of the same name, a "Diff" button opens a section‑by‑section comparison (added / removed / changed) with an LCS line‑level diff of changed section content.
- **Autosave** — debounced writes to a `prompt-draft` document, with a session‑storage fallback and a live "autosaved · <time>" status.
- **Download** the assembled prompt as `CLAUDE.md`; toggle a rendered/raw **preview**; toggle visibility (Private ↔ Shared).

### Topology Graph
- Interactive **Cytoscape + fCoSE** force‑directed graph of the skill library.
- Three edge types, color‑coded: **co‑occurs** (behavioral, blue), **depends** (declared, purple), **references** (green), with animated "marching ant" dashes (respecting `prefers-reduced-motion`).
- **Focus mode** isolates a node and its neighbors; **facets** panel filters the skill set; an **inspector** panel shows per‑skill metadata (tokens, avg PMI, prompt uses, edge counts, persistence rate) and top edges.
- **Toolbar** — PMI threshold slider, edge‑type toggles, category/source filters, node search, show‑isolated toggle.
- **Clusters band** — the connected‑component clusters computed at recompute time are listed as chips; selecting one highlights its member nodes (and dims the rest) on the graph, and each cluster can be renamed.
- **Keystone centrality** — recompute also scores each skill's structural importance (PageRank for influence + betweenness for bridge skills whose removal would fragment the catalog); the inspector shows a per‑skill keystone score.
- **Dependency cycles** — a `⚠ N dependency cycles` chip highlights every skill caught in a `depends_on` cycle.
- **Seed Prompt** — jump straight to the System Prompt builder pre‑loaded with a skill.
- Zoom / fit controls, a minimap, and node positions persisted to `localStorage`.

### Adoption
- A dedicated tab that turns the usage/download event streams into curation signals: KPIs for total skills, **never used**, **adoption gap** (downloaded but never referenced), the **most‑used** skill, and **average quality**.
- Four lists — **Keystone skills** (structurally central, from the Topology graph's centrality scores), **Most referenced** (by prompt uses), **Adoption gap** (downloaded, never used), and **Never used** (candidates for review or removal) — each linking to the skill's detail page.

### Settings
Organized into a left rail with a sticky save bar (unsaved‑change tracking per section):

- **App info** — read‑only app ID, version, environment.
- **API access** — DT platform API token (masked, show/copy).
- **Anthropic** — API key (stored in an isolated document), model selector, a **Test connection** button (an end‑to‑end health check that reads the saved key server‑side and makes a tiny Anthropic call), and the auto‑recommend toggle.
- **skill_watcher** — download the Linux/Windows binaries and config template for the background sync daemon.
- **API reference** — per‑endpoint docs with curl/TypeScript/Python snippets, the skill JSON schema, and an **OpenAPI spec** download.
- **Source categories** — manage sources, per‑source filesystem paths, and see skill counts; built‑in sources are protected.
- **Skill categories** / **Skill platforms** — manage the taxonomies used in cards and filters.
- **Document visibility** — set the default for new uploads (defaults to **tenant‑shared**, so a communal deployment shares its catalog out of the box) and bulk make‑all‑public / make‑all‑private. Secret‑bearing and per‑user documents (the `settings` blob holding the DT platform token, the Anthropic key, and the per‑user disclaimer‑dismissed flag) are always excluded from bulk‑public and forced private, so sharing the catalog can never leak credentials.
- **Upload defaults** — default source pre‑selected in the upload dialog.
- **Topology** — PMI threshold, traversal depth, auto‑recompute cadence, and show‑isolated‑nodes.

---

## Quick Start

### Prerequisites
- **Node.js ≥ 16.13**
- A Dynatrace tenant with **App Platform** enabled
- The `dt-app` CLI (included as a dev dependency)
- *(Optional, for AI enrichment/recommendations)* an **Anthropic API key**

### Install & run locally
```bash
npm install
npm run start        # dev server with hot reload
```

### Deploy
```bash
DT_APP_PLATFORM_TOKEN=<your-token> npm run deploy
```
The token needs the scopes `document:documents:read`, `document:documents:write`, and `document:documents:delete`.

### Configure after deploy
1. Open the app: `https://<tenant>.apps.dynatrace.com/ui/apps/my.se.ai.fieldcraft`
2. Go to **Settings → Anthropic** and add your API key to enable enrichment and recommendations.
3. On **Skills**, upload a folder of `SKILL.md` files to populate the catalog.
4. *(Optional)* Grab the **skill_watcher** binary from Settings to keep a local skill directory in sync automatically.

---

## Installation & Token Permissions

### 1. Get the code
```bash
git clone https://github.com/jwood1985/se-ai-fieldcraft.git
cd se-ai-fieldcraft/se-ai-fieldcraft        # the app lives one level down
npm install
```

### 2. Point the build at your tenant
Set `app.config.json → environmentUrl` to your environment (default is `https://qof78400.apps.dynatrace.com/`):
```json
{ "app": { "id": "my.se.ai.fieldcraft", "version": "0.31.2" },
  "environmentUrl": "https://<your-tenant>.apps.dynatrace.com/" }
```

### 3. Create the deploy token
In your Dynatrace environment, create a **Platform token** (Settings → Platform → Tokens, or via the Account Management API) with the scopes needed to install and run an AppEngine app:

| Scope | Why |
|---|---|
| `app-engine:apps:install` | Deploy / update the app on the environment |
| `app-engine:apps:run` | Run the deployed app |

> `dt-app deploy` will tell you explicitly if your token is missing a scope — add what it reports. Keep this token out of source control; pass it inline at deploy time.

### 4. Deploy
```bash
DT_APP_PLATFORM_TOKEN=<deploy-token> npm run deploy
# or: DT_APP_PLATFORM_TOKEN=$(cat /path/to/token) npx dt-app deploy
```
Bump the version in **both** `ui/app/components/Header.tsx` (`APP_VERSION`) and `app.config.json` before each deploy — Dynatrace rejects re‑deploying the same version with a changed checksum.

### 5. App runtime scopes (granted at install, no action needed)
These are declared in `app.config.json` and requested when a user first opens the app; the platform grants them per‑user. The app reads/writes only its own documents:

| Scope | Used for |
|---|---|
| `document:documents:read` | Read persisted skills and prompt history |
| `document:documents:write` | Persist uploaded skills and saved prompts |
| `document:documents:delete` | Remove skills and prompts on user action |

### 6. Optional tokens/keys
- **Anthropic API key** — enter once in **Settings → Anthropic** to enable enrichment, recommendations, and Improve. Stored in its own document and read **server‑side** by the App Functions, so it never reaches the browser. Without it the app still catalogs, versions, graphs, and composes prompts — only the AI features are disabled.
- **In‑app DT API token** (**Settings → API access**) and **`skill_watcher`** — for scripting the Document API directly (see [API Reference](#api-reference)) or syncing a local skill folder. These use `document:documents:read` / `write` / `delete`.

### Sharing with a team (shared tenant)
Deploy once to a tenant the team can access. Uploaded skills **default to tenant‑shared** so everyone sees the communal catalog (toggle any skill private per‑card; secret‑bearing documents are never shared). The shared tenant starts with an empty catalog — seed it by **Download All** from an existing deployment and **Import** the ZIP. Each user sets their own Anthropic key, and the boot disclaimer is acknowledged per‑user.

---

## Architecture

| Layer | Technology |
|---|---|
| UI framework | Dynatrace **Strato** (`@dynatrace/strato-components` / `-preview`) |
| App runtime | Dynatrace **AppEngine** via the `dt-app` App Toolkit |
| State / routing | React 18 hooks · React Router v6 |
| Persistence | Dynatrace **Document API** (`@dynatrace-sdk/client-document`) |
| AI calls | **App Functions** (`api/*.function.ts`) — server‑side, so the Anthropic key never reaches the browser and CSP restrictions don't apply |
| Graph | **Cytoscape.js** + **fCoSE** layout; PMI scoring computed in `graphCompute.ts` |
| ZIP export | **JSZip** (client‑side) |
| Frontmatter parsing | hand‑rolled parser in `skillParser.ts` (mirrors `gray-matter`) |

**Two persistence patterns:**
- **One document per skill** (type `se-ai-fieldcraft-skill`) — scales to large catalogs; skills are discovered by listing accessible documents and filtering by type.
- **Singleton blobs** (type `se-ai-fieldcraft`) — settings, prompt history, draft, credentials, download events, and graph data each live in a single JSON document read/written atomically.

A legacy all‑in‑one `skills` blob is auto‑migrated to per‑skill documents on first load, then deleted.

---

## Storage Schema

| Document | Type | Contents |
|---|---|---|
| *(one per skill)* | `se-ai-fieldcraft-skill` | Full `Skill` JSON: content, metadata, `versionHistory[]`, `references[]` |
| `prompts` | `se-ai-fieldcraft` | Saved system‑prompt history (`PromptEntry[]`, up to 50) |
| `prompt-draft` | `se-ai-fieldcraft` | Autosave working copy of the current prompt |
| `settings` | `se-ai-fieldcraft` | Sources, categories, platforms, templates, tokens, topology params |
| `anthropic-credentials` | `se-ai-fieldcraft` | Anthropic API key (isolated document, always private) |
| `disclaimer-dismissed` | `se-ai-fieldcraft` | Per‑user boot‑disclaimer acknowledgement (always private) |
| `skill-downloads` | `se-ai-fieldcraft` | Download events `{ skillId, timestamp }[]` |
| `skill-usage` | `se-ai-fieldcraft` | Usage events (skill referenced in a saved prompt) |
| `graph-edges` | `se-ai-fieldcraft` | Computed topology edges |
| `graph-clusters` | `se-ai-fieldcraft` | Detected skill clusters |
| `graph-centrality` | `se-ai-fieldcraft` | Keystone scores `{ scores, computed_at }` |
| `cooccurrence-matrix` | `se-ai-fieldcraft` | Skill co‑occurrence counts + frequencies |
| `depends-on-id-migration` | `se-ai-fieldcraft` | One‑time marker: `depends_on` names→ids migration done |
| *(watcher assets)* | `se-ai-fieldcraft-binary` | `skill_watcher` binaries and config template |

Download tracking is batched: `recordDownloads(ids[])` reads once, appends all events, and writes once — O(1) API calls regardless of how many skills were downloaded.

---

## Skill Data Model

```typescript
interface Skill {
  id: string;                 // document id (slug)
  name: string;
  description: string;
  source: string;             // "Claude Code", "Claude Chat", …
  category?: string;          // parsed or keyword-inferred
  tags: string[];
  tools: string[];
  model?: string;
  summary: string;            // up to ~4 bullets, or first paragraph
  bodyLineCount: number;
  content: string;            // raw SKILL.md
  uploadedAt: string;         // ISO
  version?: string;           // "1.0", "2.1", …
  versionedAt?: string;       // ISO
  token_weight?: number;      // ≈ content.length / 4
  tool_targets?: string[];    // regex-scanned (Claude Code, Copilot, Cursor, MCP, …)
  context_triggers?: string[];// AI-enriched
  depends_on?: string[];      // AI-enriched
  references?: SkillReference[];      // files from references/
  versionHistory?: SkillVersionSnapshot[];
  pinned?: boolean;
  platform?: string;
  isPublic?: boolean;         // mirrors DT document visibility
}

interface SkillReference { filename: string; path: string; content: string; }
```

**Parsing (`skillParser.ts`)** extracts YAML frontmatter (BOM/CRLF safe; supports list and inline‑array values), falls back to folder/file name and first paragraph where fields are missing, infers a category via weighted keyword rules when none is declared, and computes `token_weight` and `tool_targets` locally (no API call).

---

## AI Enrichment & Recommendations

Four App Functions run server‑side (`functions.call(...)` from `anthropicEnrich.ts`). The Anthropic key is **read server‑side** from its own document — only the (non‑secret) model is passed from the browser. Each returns structured JSON:

- **`api/enrich-skill.function.ts`** — given a skill's content, returns either `context_triggers` (3–5 short "use when" phrases) or `depends_on` (skill names filtered to your existing catalog).
- **`api/recommend-skills.function.ts`** — given a Tasks description plus the catalog's skills and their triggers, returns up to 5 recommendations, each with a one‑sentence reason.
- **`api/improve-skill.function.ts`** — given a skill's content and its failing quality checks, drafts the missing pieces (tighter description, `USE FOR` / `DO NOT USE FOR` guidance, more triggers) for the **Improve** flow.
- **`api/anthropic-health.function.ts`** — an end‑to‑end connectivity check behind Settings → Anthropic → **Test connection**.

Running these server‑side keeps the API key out of the browser and sidesteps the Dynatrace app CSP, which blocks direct `connect-src` to external domains. Every exposed App Function has colocated tests (`*.test.ts`).

---

## Topology Graph

`graphCompute.ts` derives the graph from two signals:

- **Behavioral edges** — a co‑occurrence matrix is built from prompt history, scored with **PMI** (pointwise mutual information) normalized to `[0,1]`, and emitted as `co_occurs_with` edges with a confidence tier (high ≥ 0.7, medium ≥ 0.4, else low).
- **Declared edges** — `depends_on` becomes `depends_on` edges; `references[]` becomes `references` edges (internal when a reference matches a catalog skill, otherwise a virtual `ref:*` node).

Connected components above the PMI threshold are grouped into **clusters**. The graph falls back to declared edges only when there isn't enough prompt history (cold start). Threshold, traversal depth, auto‑recompute cadence, and isolated‑node visibility are all tunable in **Settings → Topology**.

---

## skill_watcher — background sync daemon

`skill_watcher` is a **polling daemon** that watches a local directory of `SKILL.md` files and **automatically uploads** new and changed skills into the app's document store — so authoring skills on disk keeps the catalog up to date with no manual uploads. It runs continuously on an interval (default **60s**), or once and exits with `--interval 0`.

- **What it does** — recursively scans a directory, parses each `SKILL.md` (same frontmatter + category logic as the browser), and uploads new/changed skills via the Document API with optimistic locking. It detects staleness by comparing local mtime to the remote `versionedAt`/`uploadedAt`, bumps versions (major on a new day, minor same day), archives prior versions, and can optionally call Anthropic for `context_triggers` and `depends_on`.
- **Two implementations (pick either)** — `skill_watcher.go` is **canonical** (stdlib‑only; pre‑built Linux and Windows binaries ship in `scripts/dist/` and are downloadable from **Settings → skill_watcher**). `skill_watcher.py` is a functionally equivalent Python 3.11+ reference (needs `requests`). Both are identical in behavior and share one `skill_watcher.toml` config.
- **Run it (foreground / one‑shot / preview):**
  ```bash
  ./skill_watcher --directory ~/.claude/skills --token dt0s16.XXXX --interval 60
  # one-shot: --interval 0   ·   preview only: --dry-run
  ```
- **Run it as a background daemon:**
  ```bash
  nohup ./skill_watcher --config skill_watcher.toml >> ~/skill-watcher.log 2>&1 &
  ```
  For a managed service, wrap that command in a **systemd** unit (Linux), a **launchd** plist (macOS), or **NSSM / Task Scheduler** (Windows) so it starts on boot and restarts on failure.
- **Config & flags** — `--source` (label, default `Claude Code`), `--base-url` (tenant), `--anthropic-key`, `--anthropic-model` (default `claude-haiku-4-5-20251001`); all settable via `skill_watcher.toml`. CLI flags override the config. See [`se-ai-fieldcraft/scripts/README.md`](se-ai-fieldcraft/scripts/README.md) for build and config details.

> The daemon needs a DT platform token with `document:documents:read` / `write` / `delete` — the same scopes the app uses (see [Installation & Token Permissions](#installation--token-permissions)).

---

## API Reference

The catalog is plain Document API data, so it's fully scriptable. `openApiSpec.ts` exposes an **OpenAPI 3.0** description of the endpoints (downloadable from **Settings → API reference**):

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/platform/document/v1/documents` | Create a skill |
| `GET` | `/platform/document/v1/documents` | List skills (filter by type) |
| `GET` | `/platform/document/v1/documents/{id}/content` | Fetch a skill's JSON |
| `PUT` | `/platform/document/v1/documents/{id}/content` | Update a skill (`optimisticLockingVersion`) |
| `DELETE` | `/platform/document/v1/documents/{id}` | Delete a skill |

Authenticate with `Authorization: Api-Token <platform-token>` and the `document:documents:*` scopes.

---

## Project Structure

```
se-ai-fieldcraft/se-ai-fieldcraft/   # the app (one level below the repo root)
├── app.config.json              # app metadata, version, DT scopes
├── package.json
├── api/                         # server-side App Functions (each with a *.test.ts)
│   ├── enrich-skill.function.ts     # Anthropic: context_triggers / depends_on
│   ├── recommend-skills.function.ts # Anthropic: skill recommendations
│   ├── improve-skill.function.ts    # Anthropic: draft fixes for failing quality checks
│   ├── anthropic-health.function.ts # connectivity health check
│   ├── _shared/                     # server-side Anthropic client + key read
│   └── tsconfig.json                # typeRoots must use ../node_modules/ paths
├── ui/
│   ├── main.tsx
│   ├── app/
│   │   ├── App.tsx              # routes + boot DisclaimerModal + CommandPalette
│   │   ├── tokens.css           # Dynatrace-tinted dark design tokens
│   │   ├── components/          # Header, Panel, Section, PageTitle, Kpi, CommandPalette,
│   │   │                        #   DisclaimerModal, ImproveSkillModal, MergeSkillsModal,
│   │   │                        #   PromptDiffModal, VersionHistoryModal
│   │   └── pages/               # Skills, SkillDetails, SystemPrompt, Topology, Adoption, FieldNotes, Feedback, Settings, About
│   ├── lib/                     # pure logic modules (most have colocated *.test.ts)
│   │   ├── storage.ts           # all Document API CRUD, events, migrations
│   │   ├── skillParser.ts       # SKILL.md frontmatter + category inference
│   │   ├── skillRefs.ts         # depends_on id resolution + name→id migration
│   │   ├── skillQuality.ts      # per-skill quality score
│   │   ├── skillSimilarity.ts   # Jaccard near-duplicate detection
│   │   ├── skillMerge.ts        # merge + dependant repointing
│   │   ├── graphCompute.ts      # co-occurrence, PMI, edges, clusters
│   │   ├── graphCentrality.ts   # PageRank + betweenness (keystone)
│   │   ├── depGraph.ts          # cycle detection, transitive closure, topo order
│   │   ├── promptCompose.ts     # related-skill + missing-dependency suggestions
│   │   ├── promptDiff.ts        # LCS section/line diff
│   │   ├── adoptionStats.ts     # usage/download analytics
│   │   ├── anthropicEnrich.ts   # App Function client wrappers
│   │   ├── skillDownload.ts     # JSZip single/bulk export
│   │   ├── skillImport.ts       # ZIP catalog import
│   │   ├── openApiSpec.ts       # OpenAPI 3.0 spec + download
│   │   ├── commandBus.ts        # cross-page command events (palette)
│   │   ├── starterPrompt.ts     # default CLAUDE.md sections
│   │   └── useMediaQuery.ts     # responsive hook
│   └── assets/                  # icons + logos (se-fieldcraft-icon.svg)
├── smoke/                       # post-deploy smoke test (run.mjs) + artifacts
├── scripts/                     # skill_watcher (Go canonical + Python ref + binaries)
└── docs/screenshots/
```

The app source lives one level down (`se-ai-fieldcraft/se-ai-fieldcraft/`); the repo root holds tooling, the `dt-vision` UI‑automation harness, and design handoffs (`design_handoff_*` mockup directories). **This file is the canonical README**; the copy inside the app directory is a pointer to it.

---

## Theming

A single **dark** palette (`ui/app/tokens.css`) tinted with the Dynatrace brand colors — purple `#6F2DA8`, blue `#1496FF`, lime `#BEDF2A`, green `#73BE28` — exposed as CSS custom properties (`--bg*`, `--fg*`, `--border*`, `--warn`, `--danger`, `--radius*`). When rendering text over colored fills, prefer Strato's theme‑aware `var(--dt-color-text-*)` tokens; never hard‑code accent colors as text (they fail WCAG AA contrast).

---

## Available Scripts

| Command | Description |
|---|---|
| `npm run start` | Dev server with hot reload |
| `npm run build` | Production build to `dist/` |
| `npm run deploy` | Build and deploy to the environment in `app.config.json` (needs `DT_APP_PLATFORM_TOKEN`) |
| `npm run uninstall` | Remove the app from the environment |
| `npm run lint` | ESLint (typescript‑eslint, react‑hooks, security, no‑secrets, MS SDL) |
| `npm test` | Run the Vitest unit + mocked suites (`*.test.ts`) |
| `npm run smoke` | Post‑deploy smoke test — logs into the live app and checks each route (needs `DT_USERNAME`/`DT_PASSWORD`) |

---

## Versioning

The app version is the single source of truth in `ui/app/components/Header.tsx` (`APP_VERSION`); `app.config.json` must match, and the Settings and About pages both read from the header constant so they never drift. Dynatrace rejects re‑deploying an existing version with a changed checksum, so **bump the version** in both `Header.tsx` and `app.config.json` before every deploy.

Skill records version independently: minor bump for same‑day edits, major bump across days, with a full snapshot appended to `versionHistory[]` on each change.
