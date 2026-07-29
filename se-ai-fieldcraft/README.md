# SE AI Fieldcraft

This is the app directory. The full documentation — features, screenshots, Quick Start, installation & token permissions, architecture, storage schema, the `skill_watcher` sync daemon, API reference, and more — lives in the **canonical README at the repository root**:

➡️ **[../../README.md](../../README.md)**

Quick pointers for working in this directory:

```bash
npm install      # install dependencies
npm run start    # dev server with hot reload
npm test         # Vitest unit + mocked suites
npm run build    # production build to dist/
DT_APP_PLATFORM_TOKEN=<token> npm run deploy   # build + deploy
```

- App metadata & version: `app.config.json` and `ui/app/components/Header.tsx` (`APP_VERSION`) — keep them in sync.
- Screenshots: `docs/screenshots/`
- Local sync daemon: `scripts/` (`skill_watcher.go` / `skill_watcher.py`, prebuilt binaries in `scripts/dist/`)
