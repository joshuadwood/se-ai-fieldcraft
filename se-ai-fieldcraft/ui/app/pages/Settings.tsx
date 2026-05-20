import React, { useEffect, useState } from "react";
import { Button } from "@dynatrace/strato-components/buttons";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import { PageTitle } from "../components/PageTitle";
import { Select } from "@dynatrace/strato-components/forms";
import { ProgressBar } from "@dynatrace/strato-components/content";
import {
  defaultSettings,
  listSkills,
  loadSettings,
  normalizeSettings,
  patchSkill,
  PROTECTED_SOURCES,
  saveSettings,
  type AppSettings,
} from "../../lib/storage";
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

export const SettingsPage = () => {
  const [settings, setSettings] = useState<AppSettings>(defaultSettings());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newSource, setNewSource] = useState("");
  const [showToken, setShowToken] = useState(false);

  const [categories, setCategories] = useState<CategoryEntry[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [newCategory, setNewCategory] = useState("");

  useEffect(() => {
    loadSettings()
      .then(setSettings)
      .catch((e) => console.error("[Settings] load:", e))
      .finally(() => setLoading(false));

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
    // Persist to settings
    const updated = normalizeSettings({ ...settings, customCategories: [...(settings.customCategories ?? []), trimmed] });
    setSettings(updated);
    saveSettings(updated).catch((e) => console.error("[Settings] save customCategories:", e));
    setNewCategory("");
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
                <Text color="secondary">0.13.0</Text>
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
