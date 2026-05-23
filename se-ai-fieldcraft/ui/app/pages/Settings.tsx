import React, { useEffect, useState } from "react";
import { downloadOpenApiSpec, SKILL_API_SPEC } from "../../lib/openApiSpec";
import { Button } from "@dynatrace/strato-components/buttons";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import { PageTitle } from "../components/PageTitle";
import { Select } from "@dynatrace/strato-components/forms";
import { ProgressBar } from "@dynatrace/strato-components/content";
import {
  defaultSettings,
  listSkills,
  loadAnthropicKey,
  loadSettings,
  normalizeSettings,
  patchSkill,
  PROTECTED_SOURCES,
  saveAnthropicKey,
  saveSettings,
  setAllDocumentsVisibility,
  listBinaryAssets,
  downloadBinaryAsset,
  type AppSettings,
  type BinaryAsset,
} from "../../lib/storage";
import { ANTHROPIC_MODELS, DEFAULT_ANTHROPIC_MODEL } from "../../lib/anthropicEnrich";
import { Section } from "../components/Section";
import { Panel, Badge } from "../components/Panel";

interface CategoryEntry {
  name: string;
  count: number;
  editing: boolean;
  editValue: string;
  saving: boolean;
}

const inputStyle: React.CSSProperties = {
  background: "var(--dt-color-background-input-default)",
  border: "1px solid var(--dt-color-border-default)",
  borderRadius: 4,
  color: "var(--dt-color-text-primary)",
  padding: "6px 10px",
  fontSize: 14,
  height: 36,
};

const codeStyle: React.CSSProperties = {
  background: "var(--dt-color-background-base-default)",
  border: "1px solid var(--dt-color-border-default)",
  borderRadius: 4,
  padding: "10px 14px",
  fontSize: 12,
  fontFamily: "monospace",
  color: "var(--dt-color-text-primary)",
  whiteSpace: "pre",
  overflowX: "auto",
};

function ApiReferencePanel({ tenantHost }: { tenantHost: string }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const paths = SKILL_API_SPEC.paths as Record<string, Record<string, { summary: string; description?: string }>>;
  const sampleCurl = `# Step 1: Build a skill JSON file (skill.json)
# See schema below for all required fields.

curl -X POST "https://${tenantHost}/platform/document/v1/documents" \\
  -H "Authorization: Api-Token <your-platform-token>" \\
  -F 'metadata={"name":"my-skill","type":"se-ai-fieldcraft-skill","description":"Short description"}' \\
  -F 'content=@skill.json;type=application/json'`;

  const schemaProps = SKILL_API_SPEC.components.schemas.Skill.properties as Record<
    string,
    { type: string; description?: string; format?: string }
  >;

  return (
    <Panel
      title="Skill Submission API"
      subtitle="OpenAPI spec for programmatically submitting SKILL.md files to this app."
      accentColor="#BEDF2A"
    >
      <Flex flexDirection="column" gap={12}>
        <Flex gap={8} alignItems="center" flexWrap="wrap">
          <Text style={{ fontSize: 12, color: "var(--dt-color-text-secondary)" }}>
            Base URL: <span style={{ fontFamily: "monospace", color: "var(--dt-color-text-primary)" }}>
              https://{tenantHost}
            </span>
          </Text>
          <Text style={{ fontSize: 12, color: "var(--dt-color-text-secondary)" }}>
            Auth: <span style={{ fontFamily: "monospace", color: "#BEDF2A" }}>Api-Token</span>
          </Text>
          <Text style={{ fontSize: 12, color: "var(--dt-color-text-secondary)" }}>
            Doc type: <span style={{ fontFamily: "monospace", color: "#1496FF" }}>se-ai-fieldcraft-skill</span>
          </Text>
          <Button variant="accent" onClick={() => downloadOpenApiSpec(tenantHost.split(".")[0])}>
            Download OpenAPI Spec
          </Button>
        </Flex>

        {/* Endpoints */}
        <Flex flexDirection="column" gap={4}>
          {Object.entries(paths).map(([path, methods]) =>
            Object.entries(methods).map(([method, op]) => {
              const key = `${method}:${path}`;
              const isOpen = expanded === key;
              const methodColor: Record<string, string> = {
                get: "#1496FF", post: "#73BE28", put: "#BEDF2A", delete: "#FF6B6B",
              };
              return (
                <div
                  key={key}
                  style={{
                    border: "1px solid var(--dt-color-border-default)",
                    borderRadius: 4,
                    overflow: "hidden",
                  }}
                >
                  <button
                    onClick={() => setExpanded(isOpen ? null : key)}
                    style={{
                      width: "100%",
                      background: "var(--dt-color-background-base-default)",
                      border: "none",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "8px 12px",
                      textAlign: "left",
                    }}
                  >
                    <span style={{
                      fontFamily: "monospace",
                      fontSize: 11,
                      fontWeight: 700,
                      color: methodColor[method] ?? "#BEDF2A",
                      textTransform: "uppercase",
                      minWidth: 40,
                    }}>
                      {method}
                    </span>
                    <span style={{ fontFamily: "monospace", fontSize: 12, color: "#e0e8f0", flex: 1 }}>
                      {path}
                    </span>
                    <span style={{ fontSize: 11, color: "#8fa8c0" }}>{op.summary}</span>
                    <span style={{ fontSize: 10, color: "#8fa8c0" }}>{isOpen ? "▲" : "▼"}</span>
                  </button>
                  {isOpen && (
                    <div style={{ padding: "8px 12px", borderTop: "1px solid var(--dt-color-border-default)", background: "var(--dt-color-background-container-default)" }}>
                      <Text style={{ fontSize: 12, color: "var(--dt-color-text-secondary)" }}>
                        {op.description ?? op.summary}
                      </Text>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </Flex>

        {/* Sample curl */}
        <Flex flexDirection="column" gap={4}>
          <Text style={{ fontSize: 12, fontWeight: 600 }}>Submit a skill — example</Text>
          <pre style={codeStyle}>{sampleCurl}</pre>
        </Flex>

        {/* Skill schema */}
        <Flex flexDirection="column" gap={4}>
          <button
            onClick={() => setExpanded((v) => v === "schema" ? null : "schema")}
            style={{ background: "none", border: "none", cursor: "pointer", textAlign: "left", padding: 0 }}
          >
            <Text style={{ fontSize: 12, fontWeight: 600, color: "#1496FF" }}>
              {expanded === "schema" ? "▼" : "▶"} Skill JSON Schema
            </Text>
          </button>
          {expanded === "schema" && (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
              <thead>
                <tr>
                  {["Field", "Type", "Description"].map((h) => (
                    <th key={h} style={{ textAlign: "left", padding: "4px 8px", borderBottom: "1px solid var(--dt-color-border-default)", color: "var(--dt-color-text-secondary)", fontWeight: 500 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(schemaProps).map(([field, def]) => (
                  <tr key={field} style={{ borderBottom: "1px solid var(--dt-color-border-default)" }}>
                    <td style={{ padding: "3px 8px", fontFamily: "monospace", color: "#1496FF" }}>{field}</td>
                    <td style={{ padding: "3px 8px", fontFamily: "monospace", color: "#BEDF2A" }}>{def.type}{def.format ? ` (${def.format})` : ""}</td>
                    <td style={{ padding: "3px 8px", color: "var(--dt-color-text-secondary)" }}>{def.description ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Flex>
      </Flex>
    </Panel>
  );
}

export const SettingsPage = () => {
  const [settings, setSettings] = useState<AppSettings>(defaultSettings());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newSource, setNewSource] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [anthropicKey, setAnthropicKey] = useState("");
  const [showAnthropicKey, setShowAnthropicKey] = useState(false);
  const [savingAnthropicKey, setSavingAnthropicKey] = useState(false);

  const [categories, setCategories] = useState<CategoryEntry[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [newCategory, setNewCategory] = useState("");
  const [newPlatform, setNewPlatform] = useState("");
  const [bulkVisibilityProgress, setBulkVisibilityProgress] = useState<{ done: number; total: number } | null>(null);

  const [binaryAssets, setBinaryAssets] = useState<BinaryAsset[]>([]);
  const [binaryAssetsLoading, setBinaryAssetsLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    loadSettings()
      .then(setSettings)
      .catch((e) => console.error("[Settings] load:", e))
      .finally(() => setLoading(false));

    loadAnthropicKey()
      .then((k) => setAnthropicKey(k ?? ""))
      .catch((e) => console.error("[Settings] anthropic key load:", e));

    listBinaryAssets()
      .then(setBinaryAssets)
      .catch((e) => console.error("[Settings] binary assets load:", e))
      .finally(() => setBinaryAssetsLoading(false));

    Promise.all([listSkills(), loadSettings()])
      .then(([skills, s]) => {
        const counts = new Map<string, number>();
        for (const skill of skills) {
          const cat = skill.category || "General";
          counts.set(cat, (counts.get(cat) ?? 0) + 1);
        }
        // Merge custom categories with 0 count if not already present
        for (const cat of s.customCategories ?? []) {
          if (!counts.has(cat)) counts.set(cat, 0);
        }
        const entries = Array.from(counts.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([name, count]) => ({ name, count, editing: false, editValue: name, saving: false }));
        setCategories(entries);
      })
      .catch((e) => console.error("[Settings] categories load:", e))
      .finally(() => setCategoriesLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    try {
      await saveSettings(settings);
      setSaved(true);
      setError(null);
      setTimeout(() => setSaved(false), 3000);
    } catch (e) {
      setError(`Save failed: ${String(e)}`);
    } finally {
      setSaving(false);
    }
  };

  const addSource = () => {
    const trimmed = newSource.trim();
    if (!trimmed) return;
    if (settings.sources.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setError(`"${trimmed}" already exists in the source list.`);
      return;
    }
    setSettings(normalizeSettings({ ...settings, sources: [...settings.sources, trimmed] }));
    setNewSource("");
    setError(null);
  };

  const removeSource = (name: string) => {
    if ((PROTECTED_SOURCES as readonly string[]).includes(name)) return;
    setSettings(normalizeSettings({ ...settings, sources: settings.sources.filter((s) => s !== name) }));
  };

  const sanitizePath = (raw: string) =>
    raw.replace(/[`<>${}|;&]/g, "").slice(0, 256);

  const setSourcePath = (name: string, path: string) => {
    setSettings({
      ...settings,
      sourcePaths: { ...(settings.sourcePaths ?? {}), [name]: sanitizePath(path) },
    });
  };

  const addCategory = () => {
    const trimmed = newCategory.trim();
    if (!trimmed) return;
    if (categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) return;
    setCategories((prev) => [...prev, { name: trimmed, count: 0, editing: false, editValue: trimmed, saving: false }]);
    const updated = normalizeSettings({ ...settings, customCategories: [...(settings.customCategories ?? []), trimmed] });
    setSettings(updated);
    saveSettings(updated).catch((e) => console.error("[Settings] save customCategories:", e));
    setNewCategory("");
  };

  const addPlatform = () => {
    const trimmed = newPlatform.trim();
    if (!trimmed) return;
    if ((settings.customPlatforms ?? []).some((p) => p.toLowerCase() === trimmed.toLowerCase())) return;
    const updated = normalizeSettings({ ...settings, customPlatforms: [...(settings.customPlatforms ?? []), trimmed] });
    setSettings(updated);
    saveSettings(updated).catch((e) => console.error("[Settings] save customPlatforms:", e));
    setNewPlatform("");
  };

  const removePlatform = (name: string) => {
    const updated = normalizeSettings({ ...settings, customPlatforms: (settings.customPlatforms ?? []).filter((p) => p !== name) });
    setSettings(updated);
    saveSettings(updated).catch((e) => console.error("[Settings] save customPlatforms:", e));
  };

  const startEdit = (name: string) =>
    setCategories((prev) => prev.map((c) => c.name === name ? { ...c, editing: true, editValue: c.name } : c));

  const cancelEdit = (name: string) =>
    setCategories((prev) => prev.map((c) => c.name === name ? { ...c, editing: false, editValue: c.name } : c));

  const setEditValue = (name: string, value: string) =>
    setCategories((prev) => prev.map((c) => c.name === name ? { ...c, editValue: value } : c));

  const applyRename = async (oldName: string) => {
    const entry = categories.find((c) => c.name === oldName);
    if (!entry) return;
    const newName = entry.editValue.trim();
    if (!newName || newName === oldName) {
      cancelEdit(oldName);
      return;
    }
    setCategories((prev) => prev.map((c) => c.name === oldName ? { ...c, saving: true } : c));
    try {
      const skills = await listSkills();
      const toUpdate = skills.filter((s) => (s.category || "General") === oldName);
      await Promise.all(toUpdate.map((s) => patchSkill({ ...s, category: newName })));
      setCategories((prev) =>
        prev.map((c) => c.name === oldName ? { ...c, name: newName, editValue: newName, editing: false, saving: false } : c)
      );
    } catch (e) {
      console.error("[Settings] rename category:", e);
      setCategories((prev) => prev.map((c) => c.name === oldName ? { ...c, saving: false } : c));
    }
  };

  return (
    <Flex flexDirection="column" padding={24} gap={20} style={{ maxWidth: 720 }}>
      <PageTitle title="Settings" />

      {loading ? (
        <ProgressBar aria-label="Loading settings…" />
      ) : (
        <>
          <Section title="App Info" />
          <Panel title="Identity" accentColor="#9C67D7">
            <Flex flexDirection="column" gap={8}>
              <Flex gap={16}>
                <Text style={{ fontWeight: 600, minWidth: 140 }}>App ID</Text>
                <Text color="secondary" style={{ fontFamily: "monospace", fontSize: 13 }}>
                  my.se.ai.fieldcraft
                </Text>
              </Flex>
              <Flex gap={16}>
                <Text style={{ fontWeight: 600, minWidth: 140 }}>Version</Text>
                <Text color="secondary">0.25.0</Text>
              </Flex>
              <Flex gap={16}>
                <Text style={{ fontWeight: 600, minWidth: 140 }}>DT Environment</Text>
                <Text color="secondary" style={{ fontFamily: "monospace", fontSize: 13 }}>
                  qof78400.apps.dynatrace.com
                </Text>
              </Flex>
            </Flex>
          </Panel>

          <Section title="API Access" />
          <Panel
            title="DT Platform API token"
            subtitle="Used by System Prompt Builder to fetch saved prompts via the Dynatrace Document API."
            accentColor="#9C67D7"
          >
            <Flex gap={8} alignItems="center">
              <input
                type={showToken ? "text" : "password"}
                value={settings.apiToken ?? ""}
                onChange={(e) =>
                  setSettings({ ...settings, apiToken: e.target.value || undefined })
                }
                placeholder="dt0s01.XXXX…"
                style={{ ...inputStyle, flex: 1 }}
              />
              <Button variant="default" onClick={() => setShowToken((v) => !v)}>
                {showToken ? "Hide" : "Show"}
              </Button>
            </Flex>
          </Panel>

          <Section title="Anthropic Integration" />
          <Panel
            title="Anthropic API credentials"
            subtitle="Used at ingest time to enrich skills with context triggers and dependency analysis. Stored as a dedicated DT document, separate from general settings."
            accentColor="#9C67D7"
          >
            <Flex flexDirection="column" gap={12}>
              <Flex flexDirection="column" gap={4}>
                <Text style={{ fontSize: 12, fontWeight: 600 }}>API key</Text>
                <Flex gap={8} alignItems="center">
                  <input
                    type={showAnthropicKey ? "text" : "password"}
                    value={anthropicKey}
                    onChange={(e) => setAnthropicKey(e.target.value)}
                    placeholder="sk-ant-api03-…"
                    style={{ ...inputStyle, flex: 1 }}
                  />
                  <Button variant="default" onClick={() => setShowAnthropicKey((v) => !v)}>
                    {showAnthropicKey ? "Hide" : "Show"}
                  </Button>
                  <Button
                    variant="accent"
                    disabled={savingAnthropicKey}
                    onClick={async () => {
                      setSavingAnthropicKey(true);
                      try {
                        await saveAnthropicKey(anthropicKey.trim());
                      } catch (e) {
                        setError(`Failed to save Anthropic key: ${String(e)}`);
                      } finally {
                        setSavingAnthropicKey(false);
                      }
                    }}
                  >
                    {savingAnthropicKey ? "Saving…" : "Save Key"}
                  </Button>
                </Flex>
              </Flex>
              <Flex flexDirection="column" gap={4} style={{ maxWidth: 360 }}>
                <Text style={{ fontSize: 12, fontWeight: 600 }}>Model for enrichment</Text>
                <Select
                  value={settings.anthropicModel ?? DEFAULT_ANTHROPIC_MODEL}
                  onChange={(v) => setSettings({ ...settings, anthropicModel: (v as string) ?? DEFAULT_ANTHROPIC_MODEL })}
                >
                  <Select.Trigger width="340px" />
                  <Select.Content width="content">
                    {ANTHROPIC_MODELS.map((m) => (
                      <Select.Option key={m.id} value={m.id}>{m.label}</Select.Option>
                    ))}
                  </Select.Content>
                </Select>
              </Flex>
              <Text color="secondary" style={{ fontSize: 11 }}>
                At ingest time: one API call for context triggers, one for dependency analysis.
                The key is stored in a dedicated DT Document separate from other settings.
              </Text>
              <Flex alignItems="center" gap={8}>
                <input
                  type="checkbox"
                  id="autoRecommend"
                  checked={settings.autoRecommend ?? false}
                  onChange={(e) => setSettings({ ...settings, autoRecommend: e.target.checked })}
                  style={{ cursor: "pointer" }}
                />
                <label htmlFor="autoRecommend" style={{ fontSize: 13, cursor: "pointer", color: "var(--dt-color-text-primary)" }}>
                  Auto-recommend skills in System Prompt
                </label>
                <Text color="secondary" style={{ fontSize: 11 }}>
                  (debounces Tasks section changes — 2s delay)
                </Text>
              </Flex>
            </Flex>
          </Panel>

          <Section title="skill_watcher" />
          <Panel
            title="Download skill_watcher"
            subtitle="Standalone background tool that watches a directory for SKILL.md files and uploads new ones automatically. No runtime required — just the binary and a config file."
            accentColor="#BEDF2A"
          >
            {binaryAssetsLoading ? (
              <Text color="secondary" style={{ fontSize: 13 }}>Loading…</Text>
            ) : binaryAssets.length === 0 ? (
              <Text color="secondary" style={{ fontSize: 13 }}>No binaries found in storage.</Text>
            ) : (
              <Flex flexDirection="column" gap={8}>
                {[
                  { key: "skill-watcher-linux",   icon: "🐧", label: "Linux",   ext: "" },
                  { key: "skill-watcher-windows",  icon: "🪟", label: "Windows", ext: ".exe" },
                  { key: "skill-watcher-config",   icon: "⚙️", label: "Config",  ext: ".toml" },
                ].map(({ key, icon, label, ext }) => {
                  const asset = binaryAssets.find((a) => a.name === key);
                  if (!asset) return null;
                  const isDownloading = downloadingId === asset.id;
                  return (
                    <Flex key={key} alignItems="center" gap={12} style={{
                      padding: "10px 14px",
                      background: "var(--bg-1)",
                      border: "1px solid var(--border-soft)",
                      borderRadius: 6,
                    }}>
                      <span style={{ fontSize: 18, lineHeight: 1 }}>{icon}</span>
                      <Flex flexDirection="column" gap={2} style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: 600 }}>
                          skill_watcher{ext}
                        </Text>
                        <Text color="secondary" style={{ fontSize: 11 }}>{asset.info} · {label}</Text>
                      </Flex>
                      <Button
                        variant="accent"
                        disabled={isDownloading}
                        onClick={async () => {
                          setDownloadingId(asset.id);
                          try {
                            await downloadBinaryAsset(asset);
                          } catch (e) {
                            setError(`Download failed: ${String(e)}`);
                          } finally {
                            setDownloadingId(null);
                          }
                        }}
                      >
                        {isDownloading ? "Downloading…" : "Download"}
                      </Button>
                    </Flex>
                  );
                })}
                <Text color="secondary" style={{ fontSize: 11, marginTop: 4 }}>
                  Edit <code style={{ fontFamily: "monospace" }}>skill_watcher.toml</code> with your directory and token, then run the binary. See the config file for all options.
                </Text>
              </Flex>
            )}
          </Panel>

          <Section title="API Reference" />
          <ApiReferencePanel tenantHost="qof78400.apps.dynatrace.com" />

          <Section title="Upload Defaults" />
          <Panel
            title="Default skill source"
            subtitle="Pre-selects the source category when uploading new skills."
            accentColor="#1496FF"
          >
            <Flex flexDirection="column" gap={8} style={{ maxWidth: 320 }}>
              <Select
                value={settings.defaultSource}
                onChange={(v) =>
                  setSettings({ ...settings, defaultSource: (v as string) ?? settings.sources[0] })
                }
              >
                <Select.Trigger width="240px" />
                <Select.Content width="content">
                  {settings.sources.map((opt) => (
                    <Select.Option key={opt} value={opt}>{opt}</Select.Option>
                  ))}
                </Select.Content>
              </Select>
            </Flex>
          </Panel>

          <Section title="Source Categories" />
          <Panel
            title="Manage upload sources"
            subtitle="Add or remove categories shown in the upload dropdown. Built-in sources cannot be removed."
            accentColor="#1496FF"
          >
            <Flex flexDirection="column" gap={8}>
              {settings.sources.map((src) => {
                const isProtected = (PROTECTED_SOURCES as readonly string[]).includes(src);
                return (
                  <Flex
                    key={src}
                    flexDirection="column"
                    gap={4}
                    style={{
                      padding: "8px 12px",
                      background: "var(--dt-color-background-base-default)",
                      border: "1px solid var(--dt-color-border-default)",
                      borderRadius: 4,
                    }}
                  >
                    <Flex alignItems="center" gap={12}>
                      <Text style={{ flex: 1, fontSize: 13, fontWeight: 600 }}>{src}</Text>
                      {isProtected ? (
                        <Badge label="Built-in" />
                      ) : (
                        <Button variant="emphasized" color="critical" onClick={() => removeSource(src)}>
                          Remove
                        </Button>
                      )}
                    </Flex>
                    <input
                      value={(settings.sourcePaths ?? {})[src] ?? ""}
                      onChange={(e) => setSourcePath(src, e.target.value)}
                      placeholder="Skills path (e.g. ~/claude/skills/claude-code)"
                      style={{ ...inputStyle, fontSize: 12, height: 30 }}
                    />
                  </Flex>
                );
              })}
            </Flex>
            <Flex gap={8} alignItems="flex-end" style={{ marginTop: 8 }}>
              <Flex flexDirection="column" gap={4} style={{ flex: 1 }}>
                <Text style={{ fontSize: 12, fontWeight: 600 }}>Add a source category</Text>
                <input
                  value={newSource}
                  onChange={(e) => setNewSource(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") addSource(); }}
                  placeholder="e.g. MCP Plugin"
                  style={inputStyle}
                />
              </Flex>
              <Button variant="accent" onClick={addSource}>Add</Button>
            </Flex>
          </Panel>

          <Section title="Skill Categories" />
          <Panel
            title="Manage categories"
            subtitle="Rename a category to update all skills assigned to it."
            accentColor="#9C67D7"
          >
            {categoriesLoading ? (
              <ProgressBar aria-label="Loading categories…" />
            ) : categories.length === 0 ? (
              <Text color="secondary" style={{ fontSize: 13 }}>No skills uploaded yet.</Text>
            ) : (
              <Flex flexDirection="column" gap={8}>
                {categories.map((cat) => (
                  <Flex
                    key={cat.name}
                    alignItems="center"
                    gap={12}
                    style={{
                      padding: "6px 12px",
                      background: "var(--dt-color-background-base-default)",
                      border: "1px solid var(--dt-color-border-default)",
                      borderRadius: 4,
                    }}
                  >
                    {cat.editing ? (
                      <>
                        <input
                          value={cat.editValue}
                          onChange={(e) => setEditValue(cat.name, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") applyRename(cat.name);
                            if (e.key === "Escape") cancelEdit(cat.name);
                          }}
                          autoFocus
                          style={{ ...inputStyle, flex: 1, height: 30, fontSize: 13 }}
                        />
                        <Text color="secondary" style={{ fontSize: 11, whiteSpace: "nowrap" }}>
                          {cat.count} skill{cat.count !== 1 ? "s" : ""}
                        </Text>
                        <Button
                          variant="accent"
                          onClick={() => applyRename(cat.name)}
                          disabled={cat.saving}
                        >
                          {cat.saving ? "Saving…" : "Save"}
                        </Button>
                        <Button variant="default" onClick={() => cancelEdit(cat.name)} disabled={cat.saving}>
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <>
                        <Text style={{ flex: 1, fontSize: 13 }}>{cat.name}</Text>
                        <Text color="secondary" style={{ fontSize: 11, whiteSpace: "nowrap" }}>
                          {cat.count} skill{cat.count !== 1 ? "s" : ""}
                        </Text>
                        <Button variant="default" onClick={() => startEdit(cat.name)}>
                          Rename
                        </Button>
                      </>
                    )}
                  </Flex>
                ))}
              </Flex>
            )}
            <Flex gap={8} alignItems="flex-end" style={{ marginTop: 8 }}>
              <Flex flexDirection="column" gap={4} style={{ flex: 1 }}>
                <Text style={{ fontSize: 12, fontWeight: 600 }}>Add a skill category</Text>
                <input
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") addCategory(); }}
                  placeholder="e.g. Scripting"
                  style={inputStyle}
                />
              </Flex>
              <Button variant="accent" onClick={addCategory}>Add</Button>
            </Flex>
          </Panel>

          <Section title="Document Visibility" />
          <Panel
            title="Public / Private"
            subtitle="Controls whether skills and prompts are visible to all users in this Dynatrace tenant or only to you. Applies to new uploads; use the buttons below to bulk-update existing documents."
            accentColor="#73BE28"
          >
            <Flex flexDirection="column" gap={12}>
              <Flex alignItems="center" gap={12}>
                <Text style={{ fontSize: 13, fontWeight: 600, minWidth: 160 }}>Default visibility</Text>
                <Flex gap={8}>
                  {(["private", "public"] as const).map((v) => (
                    <button
                      key={v}
                      onClick={() => setSettings({ ...settings, documentVisibility: v })}
                      style={{
                        background: settings.documentVisibility === v
                          ? (v === "public" ? "rgba(115,190,40,0.2)" : "rgba(150,150,150,0.15)")
                          : "var(--dt-color-background-base-default)",
                        border: `1px solid ${settings.documentVisibility === v
                          ? (v === "public" ? "#73BE28" : "var(--dt-color-border-default)")
                          : "var(--dt-color-border-default)"}`,
                        color: settings.documentVisibility === v
                          ? (v === "public" ? "#73BE28" : "var(--dt-color-text-primary)")
                          : "var(--dt-color-text-secondary)",
                        borderRadius: 4,
                        padding: "6px 16px",
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {v === "public" ? "🌐 Public" : "🔒 Private"}
                    </button>
                  ))}
                </Flex>
                <Text color="secondary" style={{ fontSize: 11 }}>
                  {settings.documentVisibility === "public"
                    ? "New skills will be readable by all users in the tenant."
                    : "New skills will only be readable by your account."}
                </Text>
              </Flex>

              {bulkVisibilityProgress && (
                <Text style={{ fontSize: 12, color: "var(--dt-color-text-secondary)" }}>
                  Updating… {bulkVisibilityProgress.done} / {bulkVisibilityProgress.total}
                </Text>
              )}
              {bulkVisibilityProgress && <ProgressBar aria-label="Updating visibility…" />}

              <Flex gap={8} flexWrap="wrap">
                {(["public", "private"] as const).map((v) => (
                  <Button
                    key={v}
                    variant="default"
                    disabled={!!bulkVisibilityProgress}
                    onClick={async () => {
                      setBulkVisibilityProgress({ done: 0, total: 0 });
                      try {
                        await setAllDocumentsVisibility("se-ai-fieldcraft-skill", v === "public", (done, total) => {
                          setBulkVisibilityProgress({ done, total });
                        });
                        await setAllDocumentsVisibility("se-ai-fieldcraft", v === "public", () => {});
                      } catch (e) {
                        setError(`Bulk visibility update failed: ${String(e)}`);
                      } finally {
                        setBulkVisibilityProgress(null);
                      }
                    }}
                  >
                    Make all {v === "public" ? "🌐 Public" : "🔒 Private"}
                  </Button>
                ))}
              </Flex>
              <Text color="secondary" style={{ fontSize: 11 }}>
                "Make all" updates every skill document and the prompts blob in this tenant.
              </Text>
            </Flex>
          </Panel>

          <Section title="Skill Platforms" />
          <Panel
            title="Manage platforms"
            subtitle="Platforms are the second taxonomy dimension (e.g. AWS, Kubernetes, Java). Applied per skill alongside Domain."
            accentColor="#4ECDC4"
          >
            <Flex flexDirection="column" gap={8}>
              {(settings.customPlatforms ?? []).length === 0 ? (
                <Text color="secondary" style={{ fontSize: 13 }}>No platforms defined yet.</Text>
              ) : (
                (settings.customPlatforms ?? []).map((p) => (
                  <Flex
                    key={p}
                    alignItems="center"
                    gap={12}
                    style={{
                      padding: "6px 12px",
                      background: "var(--dt-color-background-base-default)",
                      border: "1px solid var(--dt-color-border-default)",
                      borderRadius: 4,
                    }}
                  >
                    <Text style={{ flex: 1, fontSize: 13 }}>{p}</Text>
                    <Button variant="emphasized" color="critical" onClick={() => removePlatform(p)}>
                      Remove
                    </Button>
                  </Flex>
                ))
              )}
            </Flex>
            <Flex gap={8} alignItems="flex-end" style={{ marginTop: 8 }}>
              <Flex flexDirection="column" gap={4} style={{ flex: 1 }}>
                <Text style={{ fontSize: 12, fontWeight: 600 }}>Add a platform</Text>
                <input
                  value={newPlatform}
                  onChange={(e) => setNewPlatform(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") addPlatform(); }}
                  placeholder="e.g. AWS, Kubernetes, Java"
                  style={inputStyle}
                />
              </Flex>
              <Button variant="accent" onClick={addPlatform}>Add</Button>
            </Flex>
          </Panel>

          <Section title="Topology" />
          <Panel
            title="Graph settings"
            subtitle="Controls the Topology page behavior: PMI threshold, cluster detection, and auto-recompute cadence."
            accentColor="#1496FF"
          >
            <Flex flexDirection="column" gap={12}>
              <Flex alignItems="center" gap={16}>
                <Text style={{ fontSize: 13, fontWeight: 600, minWidth: 200 }}>PMI threshold default</Text>
                <Flex alignItems="center" gap={8}>
                  <input
                    type="range" min={0} max={1} step={0.05}
                    value={settings.pmiThreshold ?? 0.4}
                    onChange={(e) => setSettings({ ...settings, pmiThreshold: parseFloat(e.target.value) })}
                    style={{ width: 120 }}
                  />
                  <Text style={{ fontSize: 13, minWidth: 32 }}>{(settings.pmiThreshold ?? 0.4).toFixed(2)}</Text>
                </Flex>
              </Flex>

              <Flex alignItems="center" gap={16}>
                <Text style={{ fontSize: 13, fontWeight: 600, minWidth: 200 }}>Graph traversal depth</Text>
                <Flex alignItems="center" gap={8}>
                  <input
                    type="range" min={1} max={5} step={1}
                    value={settings.graphDepth ?? 2}
                    onChange={(e) => setSettings({ ...settings, graphDepth: parseInt(e.target.value) })}
                    style={{ width: 120 }}
                  />
                  <Text style={{ fontSize: 13, minWidth: 32 }}>{settings.graphDepth ?? 2} hops</Text>
                </Flex>
              </Flex>

              <Flex alignItems="center" gap={16}>
                <Text style={{ fontSize: 13, fontWeight: 600, minWidth: 200 }}>Auto-recompute every N saves</Text>
                <Flex alignItems="center" gap={8}>
                  <input
                    type="range" min={1} max={20} step={1}
                    value={settings.autoRecomputeEvery ?? 5}
                    onChange={(e) => setSettings({ ...settings, autoRecomputeEvery: parseInt(e.target.value) })}
                    style={{ width: 120 }}
                  />
                  <Text style={{ fontSize: 13, minWidth: 32 }}>{settings.autoRecomputeEvery ?? 5}</Text>
                </Flex>
              </Flex>

              <Flex alignItems="center" gap={8}>
                <input
                  type="checkbox"
                  id="showIsolatedNodes"
                  checked={settings.showIsolatedNodes ?? true}
                  onChange={(e) => setSettings({ ...settings, showIsolatedNodes: e.target.checked })}
                  style={{ cursor: "pointer" }}
                />
                <label htmlFor="showIsolatedNodes" style={{ fontSize: 13, cursor: "pointer", color: "var(--dt-color-text-primary)" }}>
                  Show isolated nodes (skills with no edges above threshold)
                </label>
              </Flex>
            </Flex>
          </Panel>

          {saving && <ProgressBar aria-label="Saving…" />}
          {error && <Text color="critical" style={{ fontSize: 13 }}>{error}</Text>}
          {saved && <Text color="success" style={{ fontSize: 13 }}>Settings saved.</Text>}

          <Button
            variant="accent"
            onClick={handleSave}
            disabled={saving}
            style={{ alignSelf: "flex-start" }}
          >
            Save Settings
          </Button>
        </>
      )}
    </Flex>
  );
};
