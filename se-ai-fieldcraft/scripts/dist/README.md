# skill_watcher

Standalone background tool that watches a directory for `SKILL.md` files and
automatically uploads new ones to **SE AI Fieldcraft** via the Dynatrace
Document API.

No runtime or dependencies required — just the binary and a config file.

## Quick Start

### 1. Edit `skill_watcher.toml`

Open `skill_watcher.toml` (in this directory) and set at minimum:

```toml
[skill_watcher]
directory = "~/path/to/your/skills"
token     = "dt0s16.YOUR_TOKEN_HERE"
```

All other settings have sensible defaults (see the config file for details).

### 2. Run it

**Linux:**
```bash
./skill_watcher
```

**Windows:**
```cmd
skill_watcher.exe
```

The watcher polls every 60 seconds by default. Press `Ctrl+C` to stop.

### 3. Run once and exit

Set `interval = 0` in the config, or pass `--interval 0` on the command line:

```bash
./skill_watcher --interval 0
```

### 4. Run as a background daemon (Linux)

```bash
nohup ./skill_watcher >> ~/skill-watcher.log 2>&1 &
echo $! > ~/skill-watcher.pid     # save PID to stop it later
kill $(cat ~/skill-watcher.pid)   # stop
```

### 5. Run as a background task (Windows)

```cmd
start /b skill_watcher.exe > skill-watcher.log 2>&1
```

---

## Config file

`skill_watcher.toml` is loaded automatically from:
1. The directory where the binary lives (this folder)
2. Your current working directory

You can also point to any config file explicitly:

```bash
./skill_watcher --config /path/to/my.toml
```

### All settings

| Key | Default | Description |
|---|---|---|
| `directory` | *(required)* | Directory scanned recursively for `SKILL.md` files |
| `token` | *(required)* | Dynatrace platform token (`dt0s16.…`) |
| `source` | `Claude Code` | Source label applied to every uploaded skill |
| `base_url` | `https://qof78400.apps.dynatrace.com` | Dynatrace environment URL |
| `interval` | `60` | Seconds between scans; `0` = run once and exit |
| `dry_run` | `false` | Report what would upload without POSTing |

---

## CLI flags

Every config key has a matching flag that overrides the config file:

```
--config     path to skill_watcher.toml
--directory  directory to scan
--token      Dynatrace platform token
--source     skill source label
--base-url   Dynatrace environment base URL
--interval   poll interval in seconds (0 = run once)
--dry-run    preview without uploading
```

**Example — dry-run with a different source:**
```bash
./skill_watcher --source "Github CoPilot" --dry-run --interval 0
```

---

## How it works

1. Reads the remote skill list from the DT Document API.
2. Walks the watch directory for any `SKILL.md` file (case-insensitive, any depth).
3. Parses each file's YAML front matter (name, description, category, tags, tools, model).
4. Uploads files whose name is not already in the remote list.
5. Sleeps for `interval` seconds and repeats.

Skills already in the app are never re-uploaded or modified.
