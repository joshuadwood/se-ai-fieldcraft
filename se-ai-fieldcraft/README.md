# SE AI Fieldcraft

A Dynatrace Strato app for cataloging Claude AI skills and building `CLAUDE.md` system prompts. Deployed to and powered by the Dynatrace platform using the Document API for persistence.

**Current version:** v0.17.6

---

## Screenshots

### Skills Catalog
Browse, filter, enrich, version, and download your Claude skill library. KPI tiles show total skills, sources, downloads over time, and a category breakdown.

![Skills Catalog](docs/screenshots/skills-catalog.jpg)

### System Prompt Builder
Compose structured `CLAUDE.md` files from reorderable sections. Reference your skill library with context triggers inline, save to history, and download as markdown.

![System Prompt Builder](docs/screenshots/system-prompt.jpg)

### Settings
Configure source categories, section templates, DT Platform API token, and Anthropic API credentials.

![Settings](docs/screenshots/settings.jpg)

---

## Features

### Skills Catalog
- Upload skill folders containing `SKILL.md` files (single or recursive)
- Auto-parses skill name, description, tags, tools, model, and line count
- **Anthropic enrichment**: AI-computed `context_triggers` and `depends_on` using a server-side DT App Function (bypasses browser CSP)
- **Versioning**: same-day edits → minor bump (1.0→1.1); different-day edits → major bump (1.0→2.0)
- **Version history modal**: click any version badge to view full field-level diff history
- **References**: imports and displays files from a skill's `references/` subdirectory
- **Download**: per-skill ZIP (SKILL.md + README.md + references/) or bulk Download All
- **Download tracking**: per-skill download sparklines (14-day) and a total downloads KPI tile
- Filter by source, category, time range, tool targets, dependencies, and token weight
- Category inline editing on each card

### System Prompt Builder
- Drag-and-drop reorderable sections with markdown toolbar
- Section templates: persist and auto-fill section content from Settings
- Load from history (up to 50 entries), save to history
- **Skills reference table**: browse all skills with context triggers for quick reference; add skills to the Tasks section with one click
- Download as `CLAUDE.md`
- Preview pane: rendered or raw markdown

### Settings
- Manage source names and default source
- Custom categories (used in skill card dropdowns)
- Per-source filesystem paths (used in System Prompt skill references)
- Section content templates
- DT Platform API token for cross-environment prompt fetch
- Anthropic API credentials (stored in a separate DT Document for isolation)
- Anthropic model selector (defaults to `claude-opus-4-7`)

---

## Quick Start

### Prerequisites
- Node.js ≥ 16
- A Dynatrace tenant with App Platform enabled
- `dt-app` CLI (included as dev dependency)

### Development

```bash
npm install
npm run start
```

### Deploy

```bash
DT_APP_PLATFORM_TOKEN=<your-token> npm run deploy
```

The token needs `document:documents:read`, `document:documents:write`, and `document:documents:delete` scopes.

### Configure after deploy

1. Open the app at `https://<tenant>.apps.dynatrace.com/ui/apps/my.se.ai.fieldcraft`
2. Go to **Settings** → add your Anthropic API key to enable AI enrichment
3. Upload a skill folder on the **Skills** tab to get started

---

## Architecture

| Layer | Technology |
|---|---|
| UI framework | Dynatrace Strato (`@dynatrace/strato-components`) |
| State | React hooks |
| Routing | React Router v6 |
| Persistence | Dynatrace Document API (one doc per skill, singleton blobs for settings/prompts/downloads) |
| AI enrichment | Anthropic API via DT App Function (`api/enrich-skill.function.ts`) — server-side, no CSP restriction |
| ZIP generation | JSZip (client-side) |

### Storage documents

| Document name | Type | Contents |
|---|---|---|
| `<skill-name>` | `se-ai-fieldcraft-skill` | Skill JSON including content, metadata, version history, references |
| `prompts` | `se-ai-fieldcraft` | Array of saved system prompt entries |
| `settings` | `se-ai-fieldcraft` | App settings (sources, templates, tokens) |
| `anthropic-credentials` | `se-ai-fieldcraft` | Anthropic API key (isolated) |
| `skill-downloads` | `se-ai-fieldcraft` | Array of download events `{skillId, timestamp}` |

---

## Available Scripts

| Command | Description |
|---|---|
| `npm run start` | Start dev server with hot reload |
| `npm run build` | Production build to `dist/` |
| `npm run deploy` | Build and deploy to DT environment |
| `npm run uninstall` | Remove app from DT environment |
| `npm run lint` | Run ESLint |
