#!/usr/bin/env python3
"""
skill_watcher — Watch a directory for new SKILL.md files and upload them
to the SE AI Fieldcraft app via the Dynatrace Document API.

Config file (skill_watcher.toml) is loaded from the current directory,
the script's own directory, or the path given by --config. CLI flags
always override config file values.

Usage:
  ./skill_watcher.py [--config skill_watcher.toml] [--dry-run] [--interval 0]

Run as a background process:
  nohup ./skill_watcher.py >> ~/skill-watcher.log 2>&1 &
"""

import argparse
import json
import os
import re
import sys
import time
import tomllib
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

try:
    import requests
except ImportError:
    print("Missing dependency: pip install requests", file=sys.stderr)
    sys.exit(1)


# ── Constants ──────────────────────────────────────────────────────────────────

DOC_TYPE = "se-ai-fieldcraft-skill"

CATEGORY_RULES = [
    ("Presentation",   ["pptx", "powerpoint", "presentation", "slides", "slide deck", "deck", "keynote", "slideshow"]),
    ("CLI Tooling",    ["cli", "command line", "command-line", "terminal", "bash shell", "shell command"]),
    ("API Integration",["rest api", "graphql", "http endpoint", "webhook", "openapi", "swagger"]),
    ("Code Review",    ["code review", "pull request review", "audit code", "lint", "static analysis"]),
    ("Testing",        ["unit test", "integration test", "test runner", "pytest", "jest", "vitest", "playwright"]),
    ("Deployment",     ["deploy", "release", "rollout", "ci/cd", "pipeline run"]),
    ("DevOps",         ["docker", "kubernetes", "k8s", "terraform", "ansible", "helm chart"]),
    ("Observability",  ["telemetry", "monitor", "observability", "tracing", "metrics", "logs", "dynatrace", "opentelemetry", "otel"]),
    ("Security",       ["security review", "vulnerability", "exploit", "owasp", "authentication", "authorization", "secret"]),
    ("Data Analysis",  ["data analysis", "analytics", "data science", "pandas", "sql query"]),
    ("Documentation",  ["documentation", "readme", "docs site", "changelog", "release notes"]),
    ("AI/ML",          ["llm", "claude", "gpt", "anthropic", "openai", "machine learning", "embedding", "prompt"]),
    ("UI / Frontend",  ["react component", "vue component", "css", "tailwind", "frontend", "browser"]),
]


# ── Skill parsing (mirrors skillParser.ts) ────────────────────────────────────

def is_skill_file(path: str) -> bool:
    return os.path.basename(path).lower() == "skill.md"


def strip_quotes(value: str) -> str:
    v = value.strip()
    if len(v) >= 2 and ((v[0] == '"' and v[-1] == '"') or (v[0] == "'" and v[-1] == "'")):
        return v[1:-1]
    return v


def parse_inline_array(value: str) -> list[str]:
    inner = value[1:-1]
    return [strip_quotes(p.strip()) for p in inner.split(",") if p.strip()]


def to_string_array(value) -> list[str]:
    if not value:
        return []
    if isinstance(value, list):
        return [str(v).strip() for v in value if str(v).strip()]
    if isinstance(value, str):
        return [v.strip() for v in re.split(r"[,;]\s*", value) if v.strip()]
    return []


def parse_frontmatter(content: str) -> tuple[dict, str]:
    text = content.lstrip("﻿")
    match = re.match(r"^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)", text)
    if not match:
        return {}, text

    yaml_block = match.group(1)
    body = text[match.end():]
    data: dict = {}
    pending_key: Optional[str] = None
    pending_items: list[str] = []

    def flush():
        nonlocal pending_key, pending_items
        if pending_key:
            data[pending_key] = pending_items[:]
        pending_key = None
        pending_items = []

    for line in yaml_block.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue

        list_item = re.match(r"^\s+-\s*(.+)$", line)
        if list_item and pending_key:
            pending_items.append(strip_quotes(list_item.group(1)))
            continue

        kv = re.match(r"^([A-Za-z_][\w-]*)\s*:\s*(.*)$", line)
        if not kv:
            continue
        flush()
        key, raw = kv.group(1), kv.group(2).strip()
        if not raw:
            pending_key = key
            pending_items = []
            continue
        if raw.startswith("[") and raw.endswith("]"):
            data[key] = parse_inline_array(raw)
        else:
            data[key] = strip_quotes(raw)

    flush()
    return data, body


def infer_category(name: str, description: str, body: str) -> str:
    haystack = f"{name} {description} {body}".lower()
    best_cat, best_score = "General", 0
    for category, keywords in CATEGORY_RULES:
        score = sum(len(re.findall(r"\b" + re.escape(kw) + r"\b", haystack)) for kw in keywords)
        if score > best_score:
            best_cat, best_score = category, score
    return best_cat


def first_paragraph(body: str) -> str:
    for block in re.split(r"\n\s*\n", body):
        cleaned = " ".join(
            l for l in block.splitlines() if not l.strip().startswith("#")
        ).strip()
        cleaned = re.sub(r"\s+", " ", cleaned)
        if cleaned:
            return cleaned
    return ""


def extract_bullets(body: str, max_count: int = 4) -> list[str]:
    bullets = []
    for line in body.splitlines():
        m = re.match(r"^\s*[-*]\s+(.+)", line)
        if m:
            text = re.sub(r"\*\*|`", "", m.group(1)).strip()
            if text:
                bullets.append(text)
            if len(bullets) >= max_count:
                break
    return bullets


def parse_skill_file(filepath: str, relative_path: Optional[str] = None) -> dict:
    with open(filepath, encoding="utf-8") as f:
        content = f.read()

    path = relative_path or filepath
    segments = [s for s in path.replace("\\", "/").split("/") if s]
    base = segments[-1] if segments else filepath
    folder_name = segments[-2] if len(segments) >= 2 else ""

    data, body = parse_frontmatter(content)

    name = (
        (data.get("name", "").strip() if isinstance(data.get("name"), str) else "")
        or folder_name
        or re.sub(r"\.md$", "", base, flags=re.IGNORECASE)
    )

    fallback_desc = first_paragraph(body)[:200]
    description = (
        (data.get("description", "").strip() if isinstance(data.get("description"), str) else "")
        or fallback_desc
        or "No description provided."
    )

    explicit_category = (
        (data.get("category", "").strip() if isinstance(data.get("category"), str) else "")
        or (data.get("type", "").strip() if isinstance(data.get("type"), str) else "")
    )
    category = explicit_category or infer_category(name, description, body)

    bullets = extract_bullets(body)
    summary = (
        "\n".join(f"• {b}" for b in bullets)
        if bullets
        else first_paragraph(body)[:200]
    )

    return {
        "id": str(uuid.uuid4()),
        "name": name,
        "description": description,
        "category": category,
        "tags": to_string_array(data.get("tags")),
        "tools": to_string_array(data.get("tools")),
        "model": data.get("model", "").strip() if isinstance(data.get("model"), str) else None,
        "summary": summary,
        "bodyLineCount": len(body.splitlines()),
        "content": content,
        "uploadedAt": datetime.now(timezone.utc).isoformat(),
    }


# ── DT Document API client ────────────────────────────────────────────────────

class DTDocumentClient:
    def __init__(self, base_url: str, token: str):
        self.base_url = base_url.rstrip("/")
        self.session = requests.Session()
        self.session.headers.update({
            "Authorization": f"Api-Token {token}",
        })

    def list_skills(self) -> list[dict]:
        """Return all documents of type se-ai-fieldcraft-skill."""
        url = f"{self.base_url}/platform/document/v1/documents"
        results = []
        next_page = None

        while True:
            params: dict = {"filter": f"type == '{DOC_TYPE}'"}
            if next_page:
                params["page-key"] = next_page

            resp = self.session.get(url, params=params, timeout=30)
            resp.raise_for_status()
            body = resp.json()
            results.extend(body.get("documents", []))
            next_page = body.get("nextPageKey")
            if not next_page:
                break

        return results

    def upload_skill(self, skill: dict, source: str) -> dict:
        """POST a new skill document. Returns the created document record."""
        url = f"{self.base_url}/platform/document/v1/documents"

        metadata = json.dumps({
            "name": skill["name"],
            "type": DOC_TYPE,
            "description": skill["description"],
        })

        payload_with_source = {**skill, "source": source}
        content_bytes = json.dumps(payload_with_source, ensure_ascii=False).encode("utf-8")

        # DT Document API requires name + type as query params in addition to multipart body
        resp = self.session.post(
            url,
            params={"name": skill["name"], "type": DOC_TYPE},
            files={
                "metadata": (None, metadata, "application/json"),
                "content": ("skill.json", content_bytes, "application/json"),
            },
            timeout=30,
        )
        resp.raise_for_status()
        return resp.json()

    def get_doc_version(self, doc_id: str) -> str:
        """Return the current optimistic locking version of a document."""
        resp = self.session.get(
            f"{self.base_url}/platform/document/v1/documents/{doc_id}",
            timeout=30,
        )
        resp.raise_for_status()
        return resp.json().get("version", "")

    def update_skill_content(self, doc_id: str, version: str, skill: dict) -> None:
        """PUT updated skill content back, applying enrichment fields."""
        content_bytes = json.dumps(skill, ensure_ascii=False).encode("utf-8")
        resp = self.session.put(
            f"{self.base_url}/platform/document/v1/documents/{doc_id}/content",
            params={"optimistic-locking-version": version},
            files={"content": ("skill.json", content_bytes, "application/json")},
            timeout=30,
        )
        resp.raise_for_status()


# ── Anthropic enrichment ──────────────────────────────────────────────────────

def _parse_json_array(text: str) -> list[str]:
    start, end = text.find("["), text.rfind("]")
    if start < 0 or end <= start:
        return []
    try:
        arr = json.loads(text[start:end + 1])
        return [str(v).strip() for v in arr if isinstance(v, str) and str(v).strip()]
    except json.JSONDecodeError:
        return []


def call_anthropic(prompt: str, api_key: str, model: str) -> list[str]:
    resp = requests.post(
        "https://api.anthropic.com/v1/messages",
        headers={
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
        },
        json={
            "model": model,
            "max_tokens": 512,
            "messages": [{"role": "user", "content": prompt}],
        },
        timeout=30,
    )
    resp.raise_for_status()
    for block in resp.json().get("content", []):
        if block.get("type") == "text":
            return _parse_json_array(block["text"])
    return []


# ── Watcher loop ──────────────────────────────────────────────────────────────

def find_skill_files(directory: str) -> list[str]:
    """Recursively find all SKILL.md files under directory."""
    found = []
    for root, _dirs, files in os.walk(directory):
        for fname in files:
            if fname.lower() == "skill.md":
                found.append(os.path.join(root, fname))
    return found


def log(msg: str) -> None:
    ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{ts}] {msg}", flush=True)


def _bump_version(current: str, versioned_at: str) -> tuple[str, str]:
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc)
    new_versioned_at = now.isoformat()
    if not current:
        return "1.0", new_versioned_at
    parts = current.split(".")
    maj = int(parts[0]) if parts else 1
    min_ = int(parts[1]) if len(parts) > 1 else 0
    today = now.strftime("%Y-%m-%d")
    last_day = versioned_at[:10] if versioned_at and len(versioned_at) >= 10 else ""
    if today == last_day:
        min_ += 1
    else:
        maj += 1
        min_ = 0
    return f"{maj}.{min_}", new_versioned_at


def _enrich_and_patch(
    client: "DTDocumentClient",
    doc_id: str,
    skill: dict,
    all_skill_names: list[str],
    anthropic_key: str,
    anthropic_model: str,
) -> None:
    log(f"      enriching {skill['name']} ...")
    try:
        trigger_prompt = (
            "Analyze this skill file and return exactly 3-5 short trigger phrases "
            "(each under 10 words) describing when a user would invoke this skill. "
            "Return ONLY a valid JSON array of strings, nothing else.\n\n"
            + skill["content"][:4000]
        )
        triggers = call_anthropic(trigger_prompt, anthropic_key, anthropic_model)[:5]
        skill["context_triggers"] = triggers
    except Exception as e:
        log(f"WARN  context_triggers enrichment failed for {skill['name']}: {e}")
        skill.setdefault("context_triggers", [])

    deps: list[str] = []
    if all_skill_names:
        try:
            name_list = ", ".join(all_skill_names[:60])
            deps_prompt = (
                "Analyze this skill and identify which of the following existing skills "
                "it depends on or works best with. Return ONLY a valid JSON array of skill "
                "names chosen from the provided list, nothing else. Return [] if none apply.\n\n"
                f"Existing skills: {name_list}\n\nSkill:\n{skill['content'][:3000]}"
            )
            raw_deps = call_anthropic(deps_prompt, anthropic_key, anthropic_model)
            name_set = set(all_skill_names)
            deps = [d for d in raw_deps if d in name_set]
        except Exception as e:
            log(f"WARN  depends_on enrichment failed for {skill['name']}: {e}")
    skill["depends_on"] = deps

    try:
        version = client.get_doc_version(doc_id)
        client.update_skill_content(doc_id, version, skill)
        log(f"      enriched: {len(skill.get('context_triggers', []))} trigger(s), {len(deps)} dep(s)")
    except Exception as e:
        log(f"WARN  enrichment patch failed for {skill['name']}: {e}")


def run_once(
    client: "DTDocumentClient",
    directory: str,
    source: str,
    dry_run: bool,
    anthropic_key: str = "",
    anthropic_model: str = "claude-haiku-4-5-20251001",
) -> int:
    """Single scan-and-upload cycle. Returns count of new + updated skills."""
    log(f"Scanning {directory} ...")

    # name (lower) → doc id — for staleness detection
    existing_by_name: dict[str, str] = {}
    all_skill_names: list[str] = []
    if dry_run:
        log("Remote: (skipped in dry-run mode)")
    else:
        try:
            remote_docs = client.list_skills()
        except requests.HTTPError as e:
            log(f"ERROR listing skills: {e}")
            return 0
        for doc in remote_docs:
            name = doc.get("name", "")
            doc_id = doc.get("id", "")
            if name and doc_id:
                existing_by_name[name.lower()] = doc_id
                all_skill_names.append(name)
        log(f"Remote: {len(existing_by_name)} skill(s) already uploaded")

    skill_files = find_skill_files(directory)
    log(f"Local:  {len(skill_files)} SKILL.md file(s) found")

    uploaded = 0
    for filepath in skill_files:
        try:
            rel = os.path.relpath(filepath, directory)
            skill = parse_skill_file(filepath, relative_path=rel)
        except Exception as e:
            log(f"WARN  parse error {filepath}: {e}")
            continue

        file_mtime = os.path.getmtime(filepath)  # seconds since epoch
        existing_id = existing_by_name.get(skill["name"].lower())

        if existing_id:
            if dry_run:
                log(f"DRY   would check staleness: {skill['name']}")
                continue
            # Fetch remote content to compare timestamps
            try:
                remote_content = client.get_doc_content(existing_id)
            except Exception as e:
                log(f"WARN  cannot fetch content for {skill['name']}: {e}")
                continue

            remote_ts = remote_content.get("versionedAt") or remote_content.get("uploadedAt", "")
            from datetime import datetime, timezone
            try:
                remote_dt = datetime.fromisoformat(remote_ts.replace("Z", "+00:00")) if remote_ts else datetime.min.replace(tzinfo=timezone.utc)
                remote_mtime = remote_dt.timestamp()
            except Exception:
                remote_mtime = 0.0

            local_dt = datetime.fromtimestamp(file_mtime, tz=timezone.utc)
            remote_dt_fmt = datetime.fromtimestamp(remote_mtime, tz=timezone.utc).strftime("%Y-%m-%d %H:%M:%SZ") if remote_mtime else "unknown"
            log(f"CHECK {skill['name']} — local {local_dt.strftime('%Y-%m-%d %H:%M:%SZ')} | remote {remote_dt_fmt} ({remote_ts})")

            if file_mtime <= remote_mtime:
                log(f"UP-TO-DATE {skill['name']}")
                continue

            log(f"STALE {skill['name']} — updating")

            # Bump version
            new_version, new_versioned_at = _bump_version(
                remote_content.get("version", ""),
                remote_content.get("versionedAt", ""),
            )

            # Build snapshot and updated content
            snapshot = {
                "version": remote_content.get("version", ""),
                "versionedAt": remote_ts,
                "content": remote_content.get("content", ""),
            }
            history = list(remote_content.get("versionHistory") or [])
            history.append(snapshot)

            remote_content.update({
                "content": skill["content"],
                "description": skill["description"],
                "category": skill["category"],
                "tags": skill["tags"],
                "tools": skill["tools"],
                "model": skill.get("model"),
                "summary": skill["summary"],
                "bodyLineCount": skill["bodyLineCount"],
                "uploadedAt": skill["uploadedAt"],
                "source": source,
                "version": new_version,
                "versionedAt": new_versioned_at,
                "versionHistory": history,
                "context_triggers": [],
                "depends_on": [],
            })

            try:
                lock_ver = client.get_doc_version(existing_id)
                client.update_skill_content_raw(existing_id, lock_ver, remote_content)
                log(f"OK    updated: {skill['name']} → v{new_version}")
            except Exception as e:
                log(f"ERROR updating {skill['name']}: {e}")
                continue

            if anthropic_key:
                skill_for_enrich = {**remote_content, "name": skill["name"]}
                _enrich_and_patch(client, existing_id, skill_for_enrich, all_skill_names, anthropic_key, anthropic_model)

            all_skill_names.append(skill["name"])
            uploaded += 1
            continue

        # New skill
        if dry_run:
            log(f"DRY   would upload: {skill['name']} ({skill['category']})")
            uploaded += 1
            continue

        try:
            result = client.upload_skill(skill, source)
            doc_id = result.get("id", "?")
            log(f"OK    uploaded: {skill['name']} → doc {doc_id}")
            existing_by_name[skill["name"].lower()] = doc_id
        except requests.HTTPError as e:
            log(f"ERROR uploading {skill['name']}: {e} — {e.response.text[:200]}")
            continue

        if anthropic_key and doc_id != "?":
            skill_for_enrich = {**skill, "source": source}
            _enrich_and_patch(client, doc_id, skill_for_enrich, all_skill_names, anthropic_key, anthropic_model)

        all_skill_names.append(skill["name"])
        uploaded += 1

    if uploaded == 0:
        log("No new or updated skills.")
    else:
        log(f"Done. {uploaded} skill(s) {'would be ' if dry_run else ''}processed.")

    return uploaded


DEFAULTS = {
    "directory": None,
    "token": None,
    "source": "Claude Code",
    "base_url": "https://qof78400.apps.dynatrace.com",
    "interval": 60,
    "dry_run": False,
    "anthropic_key": "",
    "anthropic_model": "claude-haiku-4-5-20251001",
}

CONFIG_SEARCH_PATHS = [
    Path.cwd() / "skill_watcher.toml",
    Path(__file__).parent / "skill_watcher.toml",
    Path(__file__).parent / "dist" / "skill_watcher.toml",  # canonical location alongside binaries
]


def load_config(path: Optional[str]) -> dict:
    """Load skill_watcher.toml; return {} if not found."""
    candidates = [Path(path)] if path else CONFIG_SEARCH_PATHS
    for p in candidates:
        if p.exists():
            with open(p, "rb") as f:
                cfg = tomllib.load(f)
            log(f"Config loaded from {p}")
            return cfg.get("skill_watcher", cfg)  # allow top-level or [skill_watcher] section
    if path:
        print(f"ERROR: config file not found: {path}", file=sys.stderr)
        sys.exit(1)
    return {}


def main() -> None:
    # Pre-parse just --config so we can load it before the full parse
    pre = argparse.ArgumentParser(add_help=False)
    pre.add_argument("--config", "-c")
    pre.add_argument("--dry-run", action="store_true")
    known, _ = pre.parse_known_args()

    cfg = load_config(known.config)

    parser = argparse.ArgumentParser(
        description="Watch a directory for SKILL.md files and upload new ones to SE AI Fieldcraft.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__,
    )
    parser.add_argument("--config", "-c", help="Path to skill_watcher.toml (default: auto-detected)")
    parser.add_argument("--directory", "-d", default=cfg.get("directory"), help="Directory to scan for SKILL.md files")
    parser.add_argument("--token", "-t", default=cfg.get("token"), help="Dynatrace platform token (dt0s16.XXX)")
    parser.add_argument("--source", "-s", default=cfg.get("source", DEFAULTS["source"]), help='Skill source label (default: "Claude Code")')
    parser.add_argument("--base-url", default=cfg.get("base_url", DEFAULTS["base_url"]), help="Dynatrace environment base URL")
    parser.add_argument("--interval", "-i", type=int, default=cfg.get("interval", DEFAULTS["interval"]), help="Poll interval in seconds (default: 60). 0 = run once and exit.")
    parser.add_argument("--dry-run", action="store_true", default=cfg.get("dry_run", DEFAULTS["dry_run"]), help="Report what would be uploaded; do not POST")
    parser.add_argument("--anthropic-key", default=cfg.get("anthropic_key", DEFAULTS["anthropic_key"]), help="Anthropic API key for enriching context_triggers and depends_on")
    parser.add_argument("--anthropic-model", default=cfg.get("anthropic_model", DEFAULTS["anthropic_model"]), help="Anthropic model for enrichment (default: claude-haiku-4-5-20251001)")
    args = parser.parse_args()

    if not args.directory:
        parser.error("--directory is required (or set directory in skill_watcher.toml)")
    if not args.token:
        parser.error("--token is required (or set token in skill_watcher.toml)")

    directory = os.path.expanduser(args.directory)
    if not os.path.isdir(directory):
        print(f"ERROR: directory not found: {directory}", file=sys.stderr)
        sys.exit(1)

    client = DTDocumentClient(base_url=args.base_url, token=args.token)

    enrich_msg = f"enabled ({args.anthropic_model})" if args.anthropic_key else "disabled (no anthropic_key)"
    log(f"skill_watcher starting — dir={directory} source='{args.source}' interval={args.interval}s dry_run={args.dry_run} enrich={enrich_msg}")

    if args.interval == 0:
        run_once(client, directory, args.source, args.dry_run, args.anthropic_key, args.anthropic_model)
        return

    while True:
        run_once(client, directory, args.source, args.dry_run, args.anthropic_key, args.anthropic_model)
        log(f"Sleeping {args.interval}s ...")
        time.sleep(args.interval)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        log("Interrupted.")
        sys.exit(0)
