# SE AI Fieldcraft

A Dynatrace Strato app for cataloging Claude skills and building `CLAUDE.md` system prompts. Deployed to a Dynatrace tenant, it gives your team a shared, persistent library of Claude skill files and a visual editor for crafting system prompts.

---

## Quick Start

### Prerequisites

- Node.js 20+ (Node 24 recommended by the DT toolchain)
- A Dynatrace tenant with the App Engine enabled
- A platform token with `document:documents:read/write/delete` scopes

### 1. Clone and install

```bash
git clone https://github.com/jwood1985/se-ai-fieldcraft.git
cd se-ai-fieldcraft/se-ai-fieldcraft
npm install
```

### 2. Configure your environment

Edit `app.config.json` and set your tenant URL:

```json
{
  "environmentUrl": "https://<your-tenant>.apps.dynatrace.com/"
}
```

### 3. Build

```bash
npm run build
```

### 4. Deploy

```bash
export DT_APP_PLATFORM_TOKEN=<your-platform-token>
npx dt-app deploy --non-interactive
```

The app will be available at:
```
https://<your-tenant>.apps.dynatrace.com/ui/apps/my.se.ai.fieldcraft
```

### Local development

```bash
npm run start
```

---

## Features

### Skills Catalog
- Upload skill folders (`SKILL.md` files) individually or scan subdirectories recursively
- Auto-infers skill category (Observability, CLI Tooling, AI/ML, Presentation, etc.) from content
- Filter by source, category, and time range
- Charts: uploads-over-time bar chart, skills-by-category donut chart
- Inline category editing — reclassify any skill without re-uploading
- Skill Details page renders full `SKILL.md` content as markdown

### System Prompt Builder
- Section-based editor with markdown toolbar (bold, italic, code, headings, bullets)
- Drag-and-drop section reorder; collapse/expand; insert above/below
- Load starter `CLAUDE.md` template with pre-built sections
- Save to history (up to 50 prompts); browse last 5 with carousel navigation
- View Skills reference table (name, category, source, description excerpt)
- Download finished prompt as `CLAUDE.md`
- Rendered markdown preview with raw toggle
- "Persist Section" — save any section as a named template for reuse
- State persists across page navigation (sessionStorage)

### Settings
- Manage upload source categories (add/remove; built-ins protected)
- Source path per category — annotate where each source's skills live on disk
- Manage skill categories — rename bulk-updates all matching skills
- Add custom categories for use in the skill card editor

---

## Tech Stack

| Layer | Technology |
|---|---|
| App framework | Dynatrace Strato (`@dynatrace/strato-components`) |
| Persistence | Dynatrace Document API (one doc per skill, singleton blobs for settings/prompts) |
| Build & deploy | `dt-app` CLI |
| Language | TypeScript / React |

---

## Project Structure

```
se-ai-fieldcraft/
├── app.config.json          # App ID, version, DT environment, scopes
├── ui/
│   ├── app/
│   │   ├── App.tsx          # Router: /skills, /skills/:id, /prompt, /settings
│   │   ├── components/      # Header, PageTitle, Panel, Section, Kpi
│   │   └── pages/           # Skills, SkillDetails, SystemPrompt, Settings
│   └── lib/
│       ├── skillParser.ts   # YAML frontmatter parser + category inference
│       ├── storage.ts       # DT Document API wrapper
│       └── starterPrompt.ts # Default CLAUDE.md section templates
└── README.md
```

---

## Document Storage Schema

| Document type | Key | Content |
|---|---|---|
| `se-ai-fieldcraft-skill` | skill name | JSON `Skill` object + raw `SKILL.md` content |
| `se-ai-fieldcraft` | `"settings"` | JSON `AppSettings` |
| `se-ai-fieldcraft` | `"prompts"` | JSON array of `PromptEntry` |
