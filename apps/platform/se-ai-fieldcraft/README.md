# SE AI Fieldcraft

A Dynatrace **AppEngine (Strato)** app for building a shared, versioned library of
Claude **Agent Skills** and composing downloadable **`CLAUDE.md`** system prompts.
It catalogs `SKILL.md` files, enriches them with AI-computed context triggers and
dependencies, visualizes how skills relate as a topology graph, and turns
usage/download telemetry into adoption insight. All data persists in the Dynatrace
Document API; outbound AI calls run server-side in App Functions, so the Anthropic
key never reaches the browser.

![SE AI Fieldcraft — Skills catalog](screenshot.png)

## What it does

- **Skills catalog** — upload `SKILL.md` folders, auto-parse frontmatter, filter/search, version, quality-score, download (ZIP), and detect near-duplicates.
- **AI enrichment** — server-side Anthropic calls compute context triggers and dependencies; a one-click **Improve** drafts fixes for weak skills.
- **Topology graph** — Cytoscape graph of co-occurrence (PMI), dependency, and reference edges, with clusters, keystone centrality, and dependency-cycle detection.
- **System-prompt builder** — assemble `CLAUDE.md` from reorderable sections, reference skills inline, get related-skill suggestions and missing-dependency checks, and download the result.
- **Adoption analytics** — which skills are actually used in saved prompts vs. never used or merely downloaded.
- **skill_watcher daemon** (`src/scripts/`) — optionally watch a local directory and auto-upload new/changed skills.

## Deploy

Prerequisites: Node.js 20+, a Dynatrace tenant with AppEngine, and a platform
token with `app-engine:apps:install` + `app-engine:apps:run` scopes.

```bash
cd src
# point the build at your tenant
#   edit app.config.json -> "environmentUrl": "https://<your-tenant>.apps.dynatrace.com/"
npm install
DT_APP_PLATFORM_TOKEN=<your-platform-token> npm run deploy
```

The app installs at `https://<your-tenant>.apps.dynatrace.com/ui/apps/my.se.ai.fieldcraft`.

## Configure & use

1. Open the app. A one-time community-disclaimer notice appears on first load.
2. *(Optional)* **Settings → Anthropic** — paste an Anthropic API key to enable enrichment, recommendations, and Improve. The app is fully functional without it (catalog, versioning, graph, prompt builder); only the AI features are disabled.
3. **Skills** — click **Add skill** and upload a folder of `SKILL.md` files to populate the catalog, or use the `skill_watcher` daemon in `src/scripts/` for continuous sync.
4. **System Prompt** — compose and download a `CLAUDE.md`.

The app requests only the Document API scopes `document:documents:read` /
`write` / `delete`, granted per-user at install; it reads and writes only its own
documents.

## Notes

- **Deployment tested:** SaaS AppEngine.
- **Full source, history, and extended docs:** https://github.com/jwood1985/se-ai-fieldcraft
- Field-developed community asset — not an official Dynatrace application and not
  supported by Dynatrace.
