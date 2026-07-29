# scripts/

Developer reference for building and modifying `skill_watcher`.

For **end-user quick start** (running the pre-built binary), see [`dist/README.md`](dist/README.md).

---

## Files

| File | Purpose |
|---|---|
| `skill_watcher.go` | Go source — build this to produce the binaries |
| `skill_watcher.py` | Python reference implementation (same logic, same config) |
| `skill_watcher.toml` | Example config shared by both implementations |
| `dist/skill_watcher` | Pre-built Linux x86-64 binary |
| `dist/skill_watcher.exe` | Pre-built Windows x86-64 binary |

---

## Building from source (Go)

Requires Go 1.22+. No external dependencies — stdlib only.

**Linux:**
```bash
go build -o dist/skill_watcher skill_watcher.go
```

**Windows (cross-compiled from Linux/macOS):**
```bash
GOOS=windows GOARCH=amd64 go build -o dist/skill_watcher.exe skill_watcher.go
```

**macOS:**
```bash
GOOS=darwin GOARCH=amd64 go build -o dist/skill_watcher_mac skill_watcher.go
```

---

## Running the Python version

Requires Python 3.11+ and `requests`:

```bash
pip install requests
python skill_watcher.py --config skill_watcher.toml
```

The Python and Go implementations are functionally identical and share the same
`skill_watcher.toml` config format.

---

## Config format

There is one canonical config file: **`dist/skill_watcher.toml`**, co-located
with both binaries. Edit it directly before running.

The Python script (`skill_watcher.py`) also searches `dist/skill_watcher.toml`
automatically, so both implementations share the same file.

```toml
[skill_watcher]
directory = "~/skills"
token     = "dt0s16.YOUR_TOKEN_HERE"
source    = "Claude Code"
base_url  = "https://qof78400.apps.dynatrace.com"
interval  = 60
dry_run   = false
```

CLI flags always override config values. Run `--help` for the full flag list.
