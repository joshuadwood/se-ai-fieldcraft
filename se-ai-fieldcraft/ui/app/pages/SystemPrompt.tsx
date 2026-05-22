import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@dynatrace/strato-components/buttons";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import { PageTitle } from "../components/PageTitle";
import { Markdown, ProgressBar } from "@dynatrace/strato-components/content";
import {
  listSkills,
  loadAnthropicKey,
  loadPrompts,
  loadPromptsVisibility,
  loadSettings,
  savePrompts,
  saveSettings,
  setPromptsVisibility,
  type AppSettings,
  type PromptEntry,
  type Section as PromptSection,
  type Skill,
} from "../../lib/storage";
import {
  DEFAULT_ANTHROPIC_MODEL,
  recommendSkills,
  type SkillRecommendation,
  type EnrichConfig,
} from "../../lib/anthropicEnrich";
import { extractSkillIdsFromSections } from "../../lib/graphCompute";
import { STARTER_SECTIONS } from "../../lib/starterPrompt";
import { Section } from "../components/Section";
import { Panel } from "../components/Panel";

const SS_KEY = "se-ai-fieldcraft:system-prompt";

// Shared button border style for consistent visibility
const BTN_BORDER = { border: "1px solid var(--dt-color-border-default)" } as React.CSSProperties;

// Source color helpers (same as Skills page)
const KNOWN_SOURCE_COLORS: Record<string, string> = {
  "Claude Code": "#1496FF",
  "Claude Chat": "#9C67D7",
  "Claude Code (Personal)": "#73BE28",
  "Claude Cowork": "#9C67D7",
  "Github CoPilot": "#BEDF2A",
  Other: "#BEDF2A",
};
const FALLBACK_COLORS = ["#1496FF", "#9C67D7", "#73BE28", "#BEDF2A"];
function colorFor(source: string): string {
  if (KNOWN_SOURCE_COLORS[source]) return KNOWN_SOURCE_COLORS[source];
  let hash = 0;
  for (let i = 0; i < source.length; i += 1) hash = (hash * 31 + source.charCodeAt(i)) >>> 0;
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
}

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function assembleMd(sections: PromptSection[]): string {
  return sections
    .filter((s) => s.name.trim() || s.content.trim())
    .map((s) => {
      const name = s.name.trim();
      const content = s.content.trim();
      return name ? `## ${name}\n\n${content}` : content;
    })
    .join("\n\n");
}

const HEADER_ORANGE = "rgba(255, 159, 64, 0.16)";

function MarkdownToolbar({
  onInsert,
}: {
  onInsert: (before: string, after?: string) => void;
}) {
  const tools = [
    { label: "B", title: "Bold", before: "**", after: "**" },
    { label: "I", title: "Italic", before: "_", after: "_" },
    { label: "`", title: "Inline code", before: "`", after: "`" },
    { label: "```", title: "Code block", before: "```\n", after: "\n```" },
    { label: "H1", title: "Heading 1", before: "# " },
    { label: "H2", title: "Heading 2", before: "## " },
    { label: "H3", title: "Heading 3", before: "### " },
    { label: "•", title: "Bullet list", before: "- " },
  ];

  return (
    <Flex gap={4} flexWrap="wrap" style={{ marginBottom: 4 }}>
      {tools.map((t) => (
        <button
          key={t.label}
          title={t.title}
          onClick={() => onInsert(t.before, t.after)}
          style={{
            background: "var(--dt-color-background-base-default)",
            border: "1px solid var(--dt-color-border-default)",
            color: "var(--dt-color-text-primary)",
            borderRadius: 4,
            padding: "2px 10px",
            fontSize: 12,
            fontFamily: "monospace",
            cursor: "pointer",
            fontWeight: t.label === "B" ? 700 : 400,
            fontStyle: t.label === "I" ? "italic" : undefined,
          }}
        >
          {t.label}
        </button>
      ))}
    </Flex>
  );
}

interface SectionEditorProps {
  section: PromptSection;
  collapsed: boolean;
  isDragging: boolean;
  dropIndicator: "above" | "below" | null;
  onChange: (updated: PromptSection) => void;
  onRemove: () => void;
  onToggleCollapsed: () => void;
  onInsertAbove: () => void;
  onInsertBelow: () => void;
  onPersist: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
}

function SectionEditor({
  section,
  collapsed,
  isDragging,
  dropIndicator,
  onChange,
  onRemove,
  onToggleCollapsed,
  onInsertAbove,
  onInsertBelow,
  onPersist,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
}: SectionEditorProps) {
  const taRef = useRef<HTMLTextAreaElement>(null);

  const handleInsert = (before: string, after = "") => {
    const ta = taRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const selected = ta.value.slice(start, end);

    // Bullet on a multi-line selection: prefix each non-empty line independently
    if (before === "- " && !after && selected.includes("\n")) {
      const prefixed = selected
        .split("\n")
        .map((line) => (line.length > 0 ? `- ${line}` : line))
        .join("\n");
      const next = ta.value.slice(0, start) + prefixed + ta.value.slice(end);
      onChange({ ...section, content: next });
      setTimeout(() => {
        ta.focus();
        ta.setSelectionRange(start, start + prefixed.length);
      }, 0);
      return;
    }

    const replacement = before + selected + after;
    const next = ta.value.slice(0, start) + replacement + ta.value.slice(end);
    onChange({ ...section, content: next });
    setTimeout(() => {
      ta.focus();
      ta.setSelectionRange(
        start + before.length,
        start + before.length + selected.length
      );
    }, 0);
  };

  return (
    <div
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      style={{
        background: "var(--dt-color-background-container-default)",
        border: "1px solid var(--dt-color-border-default)",
        borderTop:
          dropIndicator === "above"
            ? "3px solid #BEDF2A"
            : "2px solid #1496FF",
        borderBottom:
          dropIndicator === "below"
            ? "3px solid #BEDF2A"
            : "1px solid var(--dt-color-border-default)",
        borderRadius: 6,
        opacity: isDragging ? 0.4 : 1,
        transition: "opacity 80ms, border-color 80ms",
      }}
    >
      <div
        draggable
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        style={{
          background: HEADER_ORANGE,
          padding: "10px 16px",
          display: "flex",
          alignItems: "center",
          gap: 10,
          cursor: "grab",
          borderTopLeftRadius: 4,
          borderTopRightRadius: 4,
          borderBottom: "1px solid var(--dt-color-border-default)",
          userSelect: "none",
        }}
        title="Drag to reorder"
      >
        <span
          aria-hidden
          style={{
            color: "var(--dt-color-text-secondary)",
            fontSize: 14,
            letterSpacing: -2,
            fontFamily: "monospace",
            lineHeight: 1,
          }}
        >
          ⋮⋮
        </span>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleCollapsed();
          }}
          title={collapsed ? "Expand" : "Collapse"}
          style={{
            background: "transparent",
            border: "1px solid var(--dt-color-border-default)",
            color: "var(--dt-color-text-primary)",
            cursor: "pointer",
            fontSize: 12,
            padding: "0 4px",
            width: 24,
            height: 24,
            textAlign: "center",
            borderRadius: 3,
          }}
        >
          {collapsed ? "▶" : "▼"}
        </button>
        <span
          style={{
            color: "#1496FF",
            fontSize: 13,
            fontWeight: 700,
            letterSpacing: 1,
            textTransform: "uppercase",
            flex: 1,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {section.name || "Preamble (no heading)"}
        </span>
        {section.name.trim() && (
          <Button variant="default" style={BTN_BORDER} onClick={onPersist} title="Save as template">
            Persist
          </Button>
        )}
        <Button variant="default" style={BTN_BORDER} onClick={onInsertAbove}>
          + Above
        </Button>
        <Button variant="default" style={BTN_BORDER} onClick={onInsertBelow}>
          + Below
        </Button>
        <Button variant="emphasized" color="critical" style={BTN_BORDER} onClick={onRemove}>
          Remove
        </Button>
      </div>

      {!collapsed && (
        <Flex flexDirection="column" gap={8} style={{ padding: 16 }}>
          <input
            value={section.name}
            onChange={(e) => onChange({ ...section, name: e.target.value })}
            placeholder="Section name (e.g. Goal). Leave empty for a headerless preamble."
            style={{
              background: "var(--dt-color-background-input-default)",
              border: "1px solid var(--dt-color-border-default)",
              borderRadius: 4,
              color: "var(--dt-color-text-primary)",
              padding: "6px 10px",
              fontSize: 14,
              fontWeight: 600,
            }}
          />
          <MarkdownToolbar onInsert={handleInsert} />
          <textarea
            ref={taRef}
            value={section.content}
            onChange={(e) => onChange({ ...section, content: e.target.value })}
            placeholder="Section content…"
            rows={8}
            style={{
              width: "100%",
              background: "var(--dt-color-background-base-default)",
              border: "1px solid #1496FF",
              borderRadius: 4,
              color: "var(--dt-color-text-primary)",
              padding: "8px 10px",
              fontSize: 13,
              fontFamily: "monospace",
              resize: "vertical",
              boxSizing: "border-box",
            }}
          />
        </Flex>
      )}
    </div>
  );
}

export const SystemPromptPage = () => {
  const location = useLocation();
  const [sections, setSections] = useState<PromptSection[]>([
    { id: uid(), name: "Goal", content: "" },
  ]);
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});
  const [history, setHistory] = useState<PromptEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [promptName, setPromptName] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [showSkillsTable, setShowSkillsTable] = useState(false);
  const [skillsTable, setSkillsTable] = useState<Skill[]>([]);
  const [skillsTableLoading, setSkillsTableLoading] = useState(false);
  const [tableSort, setTableSort] = useState<"none" | "asc" | "desc">("none");
  const [tableFilterSource, setTableFilterSource] = useState("all");
  const [tableFilterCategory, setTableFilterCategory] = useState("all");
  const [tableFilterPlatform, setTableFilterPlatform] = useState("all");
  const [tableSearch, setTableSearch] = useState("");
  const [tablePage, setTablePage] = useState(0);
  const TABLE_PAGE_SIZE = 10;
  const [addedSkillId, setAddedSkillId] = useState<string | null>(null);
  const [selectedSkillIds, setSelectedSkillIds] = useState<Set<string>>(new Set());
  const [recommendations, setRecommendations] = useState<SkillRecommendation[]>([]);
  const [recommendLoading, setRecommendLoading] = useState(false);
  const [recommendError, setRecommendError] = useState<string | null>(null);
  const [anthropicKey, setAnthropicKey] = useState<string | null>(null);
  const autoRecommendTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [dropPosition, setDropPosition] = useState<"above" | "below" | null>(null);
  const [previewMode, setPreviewMode] = useState<"rendered" | "raw">("rendered");
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [fetching, setFetching] = useState(false);
  const [promptsIsPublic, setPromptsIsPublic] = useState<boolean | null>(null);
  const sessionRestored = useRef(false);

  // Restore state from sessionStorage on mount
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(SS_KEY);
      if (saved) {
        const { sections: s, promptName: n } = JSON.parse(saved) as {
          sections: PromptSection[];
          promptName: string;
        };
        if (Array.isArray(s) && s.length > 0) setSections(s);
        if (typeof n === "string") setPromptName(n);
      }
    } catch {}
    sessionRestored.current = true;
  }, []);

  // Persist state to sessionStorage on every change
  useEffect(() => {
    if (!sessionRestored.current) return;
    try {
      sessionStorage.setItem(SS_KEY, JSON.stringify({ sections, promptName }));
    } catch {}
  }, [sections, promptName]);

  // Accept pre-selected skill IDs from Topology "Seed Prompt" / "Build from cluster"
  useEffect(() => {
    const state = location.state as { preSelectedSkillIds?: string[] } | null;
    if (!state?.preSelectedSkillIds?.length) return;
    const seedIds = state.preSelectedSkillIds;
    setShowSkillsTable(true);
    if (skillsTable.length > 0) {
      setSelectedSkillIds(new Set(seedIds));
    } else {
      setSkillsTableLoading(true);
      listSkills()
        .then((skills) => {
          setSkillsTable(skills);
          setSelectedSkillIds(new Set(seedIds));
        })
        .catch((e) => console.error("[SystemPrompt] seed load:", e))
        .finally(() => setSkillsTableLoading(false));
    }
  }, [location.state]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    loadPrompts()
      .then(setHistory)
      .catch((e) => console.error("[SystemPrompt] load history:", e))
      .finally(() => setLoadingHistory(false));

    loadSettings()
      .then(setSettings)
      .catch((e) => console.error("[SystemPrompt] load settings:", e));

    loadAnthropicKey()
      .then(setAnthropicKey)
      .catch(() => {});

    loadPromptsVisibility()
      .then(setPromptsIsPublic)
      .catch(() => {});
  }, []);

  const addSection = () =>
    setSections((prev) => [...prev, { id: uid(), name: "", content: "" }]);

  const insertSectionAt = (index: number) => {
    const newSection: PromptSection = { id: uid(), name: "", content: "" };
    setSections((prev) => {
      const next = [...prev];
      next.splice(index, 0, newSection);
      return next;
    });
  };

  const updateSection = (updated: PromptSection) => {
    setSections((prev) =>
      prev.map((s) => {
        if (s.id !== updated.id) return s;
        // Pre-fill content from template when name changes and content is empty
        if (
          updated.name !== s.name &&
          !updated.content.trim() &&
          settings?.sectionTemplates
        ) {
          const key = Object.keys(settings.sectionTemplates).find(
            (k) => k.toLowerCase() === updated.name.toLowerCase()
          );
          if (key) {
            return { ...updated, content: settings.sectionTemplates![key] };
          }
        }
        return updated;
      })
    );
  };

  const removeSection = (id: string) =>
    setSections((prev) => prev.filter((s) => s.id !== id));

  const toggleCollapsed = (id: string) =>
    setCollapsedMap((prev) => ({ ...prev, [id]: !prev[id] }));

  const persistSection = useCallback(
    async (section: PromptSection) => {
      if (!section.name.trim()) return;
      try {
        const s = await loadSettings();
        const updated = {
          ...s,
          sectionTemplates: {
            ...(s.sectionTemplates ?? {}),
            [section.name]: section.content,
          },
        };
        await saveSettings(updated);
        setSettings(updated);
      } catch (e) {
        console.error("[SystemPrompt] persist section:", e);
      }
    },
    []
  );

  const addSkillToSection = (skill: Skill) => {
    const skillPath = settings?.sourcePaths?.[skill.source] ?? "";
    const pathPart = skillPath ? ` at \`${skillPath}\`` : "";
    const head = `- Consider using \`/${skill.name}\`${pathPart} to assist.`;
    const triggers = skill.context_triggers ?? [];
    const block = triggers.length > 0
      ? `${head}\n${triggers.map((t) => `  - ${t}`).join("\n")}`
      : head;
    setSections((prev) => {
      const tasksIdx = prev.findIndex((s) => s.name.toLowerCase() === "tasks");
      if (tasksIdx >= 0) {
        const existing = prev[tasksIdx];
        const newContent = existing.content ? `${existing.content}\n${block}` : block;
        return prev.map((s, i) => i === tasksIdx ? { ...s, content: newContent } : s);
      }
      return [...prev, { id: uid(), name: "Tasks", content: block }];
    });
    setAddedSkillId(skill.id);
    setTimeout(() => setAddedSkillId(null), 1500);
  };

  const addSelectedSkills = () => {
    const toAdd = skillsTable.filter((s) => selectedSkillIds.has(s.id));
    for (const skill of toAdd) addSkillToSection(skill);
    setSelectedSkillIds(new Set());
  };

  const toggleSelectSkill = (id: string) => {
    setSelectedSkillIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = (ids: string[]) => {
    setSelectedSkillIds((prev) => {
      if (ids.every((id) => prev.has(id))) return new Set();
      return new Set(ids);
    });
  };

  const handleRecommend = useCallback(async () => {
    if (!anthropicKey) {
      setRecommendError("Anthropic API key not configured. Add it in Settings.");
      return;
    }
    const tasksSection = sections.find((s) => s.name.toLowerCase() === "tasks");
    const tasksContent = tasksSection?.content?.trim() ?? "";
    if (!tasksContent) {
      setRecommendError("The Tasks section is empty. Add some task context first.");
      return;
    }
    setRecommendLoading(true);
    setRecommendError(null);
    try {
      let skills = skillsTable;
      if (skills.length === 0) {
        skills = await listSkills();
        setSkillsTable(skills);
      }
      const config: EnrichConfig = {
        apiKey: anthropicKey,
        model: settings?.anthropicModel ?? DEFAULT_ANTHROPIC_MODEL,
      };
      const results = await recommendSkills(
        tasksContent,
        skills.map((s) => ({ id: s.id, name: s.name, context_triggers: s.context_triggers ?? [] })),
        config
      );
      setRecommendations(results);
      if (results.length === 0) setRecommendError("No matching skills found for the current task context.");
    } catch (e) {
      setRecommendError(`Recommendation failed: ${String(e)}`);
    } finally {
      setRecommendLoading(false);
    }
  }, [anthropicKey, sections, skillsTable, settings]);

  // Auto-recommend: debounce Tasks section changes when autoRecommend is enabled
  useEffect(() => {
    if (!settings?.autoRecommend || !anthropicKey) return;
    const tasksSection = sections.find((s) => s.name.toLowerCase() === "tasks");
    if (!tasksSection?.content?.trim()) return;
    if (autoRecommendTimer.current) clearTimeout(autoRecommendTimer.current);
    autoRecommendTimer.current = setTimeout(() => {
      handleRecommend();
    }, 2000);
    return () => {
      if (autoRecommendTimer.current) clearTimeout(autoRecommendTimer.current);
    };
  }, [sections, settings?.autoRecommend, anthropicKey, handleRecommend]);

  const fetchClaudeMdFromApi = async () => {
    if (!settings?.apiToken) {
      setError("No API token configured. Add one in Settings.");
      return;
    }
    setFetching(true);
    setError(null);
    try {
      const base = window.location.origin;
      const filter = `type == 'se-ai-fieldcraft' and name == 'prompts'`;
      const listResp = await fetch(
        `${base}/platform/document/v1/documents?filter=${encodeURIComponent(filter)}&pageSize=1`,
        { headers: { Authorization: `Api-Token ${settings.apiToken}` } }
      );
      if (!listResp.ok) throw new Error(`API error: ${listResp.status} ${listResp.statusText}`);
      const list = await listResp.json() as { documents?: { id: string }[] };
      const doc = list.documents?.[0];
      if (!doc) throw new Error("No saved prompts document found in this environment.");

      const contentResp = await fetch(
        `${base}/platform/document/v1/documents/${doc.id}/content`,
        { headers: { Authorization: `Api-Token ${settings.apiToken}` } }
      );
      if (!contentResp.ok) throw new Error(`Content error: ${contentResp.status}`);
      const prompts = JSON.parse(await contentResp.text()) as PromptEntry[];
      if (!prompts.length) throw new Error("No prompts saved yet.");

      const entry = prompts[0];
      setSections(entry.sections.map((s) => ({ ...s, id: uid() })));
      setCollapsedMap({});
      setPromptName(entry.name);
      setShowHistory(false);
    } catch (e) {
      setError(`Fetch failed: ${String(e)}`);
    } finally {
      setFetching(false);
    }
  };

  const handleDragStart = (id: string) => (e: React.DragEvent) => {
    setDraggedId(id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", id);
  };

  const handleDragEnd = () => {
    setDraggedId(null);
    setDropTargetId(null);
    setDropPosition(null);
  };

  const handleDragOver = (id: string) => (e: React.DragEvent) => {
    if (!draggedId || draggedId === id) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const midpoint = rect.top + rect.height / 2;
    const position: "above" | "below" = e.clientY < midpoint ? "above" : "below";
    setDropTargetId(id);
    setDropPosition(position);
  };

  const handleDragLeave = (id: string) => () => {
    if (dropTargetId === id) {
      setDropTargetId(null);
      setDropPosition(null);
    }
  };

  const handleDrop = (id: string) => (e: React.DragEvent) => {
    e.preventDefault();
    const sourceId = draggedId;
    const targetId = id;
    const position = dropPosition;
    setDraggedId(null);
    setDropTargetId(null);
    setDropPosition(null);
    if (!sourceId || sourceId === targetId || !position) return;

    setSections((prev) => {
      const sourceIndex = prev.findIndex((s) => s.id === sourceId);
      if (sourceIndex < 0) return prev;
      const without = prev.filter((s) => s.id !== sourceId);
      const targetIndex = without.findIndex((s) => s.id === targetId);
      if (targetIndex < 0) return prev;
      const insertAt = position === "above" ? targetIndex : targetIndex + 1;
      const next = [...without];
      next.splice(insertAt, 0, prev[sourceIndex]);
      return next;
    });
  };

  const saveToHistory = useCallback(async () => {
    const { skill_ids, section_placements, persist_flagged } =
      extractSkillIdsFromSections(sections, skillsTable);
    const entry: PromptEntry = {
      id: uid(),
      name: promptName.trim() || `Prompt ${new Date().toLocaleString()}`,
      sections,
      createdAt: new Date().toISOString(),
      skill_ids,
      section_placements,
      persist_flagged,
    };
    const updated = [entry, ...history].slice(0, 50);
    setSaving(true);
    try {
      await savePrompts(updated);
      setHistory(updated);
      setError(null);
    } catch (e) {
      setError(`Save failed: ${String(e)}`);
      console.error("[SystemPrompt] save:", e);
    } finally {
      setSaving(false);
    }
  }, [sections, promptName, history, skillsTable]);

  const loadFromHistory = (entry: PromptEntry) => {
    setSections(entry.sections.map((s) => ({ ...s, id: uid() })));
    setCollapsedMap({});
    setPromptName(entry.name);
    setShowHistory(false);
  };

  const deleteFromHistory = useCallback(
    async (id: string) => {
      const updated = history.filter((h) => h.id !== id);
      try {
        await savePrompts(updated);
        setHistory(updated);
      } catch (e) {
        console.error("[SystemPrompt] delete history:", e);
      }
    },
    [history]
  );

  const downloadClaudeMd = () => {
    const md = assembleMd(sections);
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "CLAUDE.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  const previewMd = assembleMd(sections);

  return (
    <Flex flexDirection="column" padding={24} gap={20}>
      <PageTitle title="System Prompt Builder" />

      {promptName && (
        <Text
          style={{
            fontSize: 15,
            color: "#9C67D7",
            fontWeight: 600,
            marginTop: -12,
            letterSpacing: 0.3,
          }}
        >
          {promptName}
        </Text>
      )}

      <Section title="Prompt Metadata" />
      <Panel title="Prompt details" accentColor="#1496FF">
        <Flex alignItems="flex-end" gap={12} flexWrap="wrap">
          <Flex flexDirection="column" gap={4} style={{ flex: 1, minWidth: 240 }}>
            <Text style={{ fontSize: 12, fontWeight: 600 }}>Prompt name</Text>
            <input
              value={promptName}
              onChange={(e) => setPromptName(e.target.value)}
              placeholder="Optional name"
              style={{
                background: "var(--dt-color-background-input-default)",
                border: "1px solid var(--dt-color-border-default)",
                borderRadius: 4,
                color: "var(--dt-color-text-primary)",
                padding: "6px 10px",
                fontSize: 14,
                height: 36,
              }}
            />
          </Flex>
          <Button
            variant="default"
            style={BTN_BORDER}
            onClick={() => {
              setSections(STARTER_SECTIONS.map((s) => ({ ...s, id: `${s.id}-${Date.now()}` })));
              setCollapsedMap({});
            }}
          >
            Load Starter CLAUDE.md
          </Button>
          <Button variant="emphasized" style={BTN_BORDER} onClick={() => setShowHistory((v) => !v)}>
            {showHistory ? "Hide History" : "Load from History"}
          </Button>
          <Button variant="accent" style={BTN_BORDER} onClick={saveToHistory} disabled={saving}>
            Save to History
          </Button>
          <Button
            variant="default"
            style={BTN_BORDER}
            onClick={async () => {
              setShowSkillsTable((v) => !v);
              if (!showSkillsTable && skillsTable.length === 0) {
                setSkillsTableLoading(true);
                try {
                  const skills = await listSkills();
                  setSkillsTable(skills);
                } catch (e) {
                  console.error("[SystemPrompt] load skills:", e);
                } finally {
                  setSkillsTableLoading(false);
                }
              }
            }}
          >
            {showSkillsTable ? "Hide Skills" : "View Skills"}
          </Button>
          <Button
            variant="emphasized"
            style={{ ...BTN_BORDER, borderColor: "#9C67D7" }}
            onClick={handleRecommend}
            disabled={recommendLoading || !anthropicKey}
            title={anthropicKey ? "Recommend skills based on Tasks section content" : "Configure Anthropic API key in Settings first"}
          >
            {recommendLoading ? "Analyzing…" : "✦ Make Recommendation"}
          </Button>
          <Button variant="accent" style={BTN_BORDER} onClick={downloadClaudeMd}>
            Download CLAUDE.md
          </Button>
          {promptsIsPublic !== null && (
            <button
              onClick={async () => {
                const next = !promptsIsPublic;
                try {
                  await setPromptsVisibility(next);
                  setPromptsIsPublic(next);
                } catch (e) {
                  console.error("[SystemPrompt] setPromptsVisibility:", e);
                }
              }}
              title={promptsIsPublic ? "Prompt history is Public — click to make Private" : "Prompt history is Private — click to make Public"}
              style={{
                background: promptsIsPublic ? "rgba(115,190,40,0.15)" : "rgba(150,150,150,0.12)",
                border: `1px solid ${promptsIsPublic ? "#73BE28" : "var(--dt-color-border-default)"}`,
                color: promptsIsPublic ? "#73BE28" : "var(--dt-color-text-secondary)",
                borderRadius: 4,
                padding: "6px 12px",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {promptsIsPublic ? "🌐 Public" : "🔒 Private"}
            </button>
          )}
        </Flex>

        {/* History carousel — last 5 prompts */}
        {showHistory && (
          <div style={{ marginTop: 8, borderTop: "1px solid var(--dt-color-border-default)", paddingTop: 12 }}>
            {loadingHistory ? (
              <ProgressBar aria-label="Loading history…" />
            ) : history.length === 0 ? (
              <Text color="secondary" style={{ fontSize: 13 }}>No saved prompts yet.</Text>
            ) : (
              <Flex flexDirection="column" gap={8}>
                {(() => {
                  const slice = history.slice(0, 5);
                  const idx = Math.min(historyIndex, slice.length - 1);
                  const entry = slice[idx];
                  return (
                    <Flex alignItems="center" gap={12}>
                      <button
                        onClick={() => setHistoryIndex((i) => Math.max(0, i - 1))}
                        disabled={idx === 0}
                        style={{ background: "none", border: "1px solid var(--dt-color-border-default)", borderRadius: 4, color: "var(--dt-color-text-primary)", cursor: idx === 0 ? "default" : "pointer", padding: "4px 10px", opacity: idx === 0 ? 0.3 : 1 }}
                      >◀</button>
                      <Flex flexDirection="column" style={{ flex: 1 }}>
                        <Text style={{ fontWeight: 600, fontSize: 13 }}>{entry.name}</Text>
                        <Text color="secondary" style={{ fontSize: 11 }}>
                          {new Date(entry.createdAt).toLocaleString()} · {entry.sections.length} section{entry.sections.length !== 1 ? "s" : ""} · {idx + 1} of {slice.length}
                        </Text>
                      </Flex>
                      <button
                        onClick={() => setHistoryIndex((i) => Math.min(slice.length - 1, i + 1))}
                        disabled={idx === slice.length - 1}
                        style={{ background: "none", border: "1px solid var(--dt-color-border-default)", borderRadius: 4, color: "var(--dt-color-text-primary)", cursor: idx === slice.length - 1 ? "default" : "pointer", padding: "4px 10px", opacity: idx === slice.length - 1 ? 0.3 : 1 }}
                      >▶</button>
                      <Button variant="emphasized" style={BTN_BORDER} onClick={() => loadFromHistory(entry)}>Load</Button>
                      <Button variant="emphasized" color="critical" style={BTN_BORDER} onClick={() => deleteFromHistory(entry.id)}>Delete</Button>
                      <Button
                        variant="default"
                        style={BTN_BORDER}
                        onClick={fetchClaudeMdFromApi}
                        disabled={fetching}
                        title={settings?.apiToken ? "Fetch latest prompt from DT Document API" : "Configure API token in Settings first"}
                      >
                        {fetching ? "Fetching…" : "Fetch via API"}
                      </Button>
                    </Flex>
                  );
                })()}
              </Flex>
            )}
          </div>
        )}

        {/* Skills reference table */}
        {showSkillsTable && (
          <div style={{ marginTop: 8, borderTop: "1px solid var(--dt-color-border-default)", paddingTop: 12 }}>
            {skillsTableLoading ? (
              <ProgressBar aria-label="Loading skills…" />
            ) : skillsTable.length === 0 ? (
              <Text color="secondary" style={{ fontSize: 13 }}>No skills uploaded yet.</Text>
            ) : (() => {
              // Compute unique filter options from the full table
              const tableSources = Array.from(new Set(skillsTable.map((s) => s.source))).sort();
              const tableCategories = Array.from(new Set(skillsTable.map((s) => s.category ?? "General"))).sort();
              const tablePlatforms = Array.from(new Set(skillsTable.flatMap((s) => s.platform ? [s.platform] : []))).sort();

              // Apply filters
              const filtered = skillsTable.filter((s) => {
                if (tableFilterSource !== "all" && s.source !== tableFilterSource) return false;
                if (tableFilterCategory !== "all" && (s.category ?? "General") !== tableFilterCategory) return false;
                if (tableFilterPlatform !== "all" && (s.platform ?? "") !== tableFilterPlatform) return false;
                if (tableSearch) {
                  const needle = tableSearch.toLowerCase();
                  const hay = `${s.name} ${s.description} ${(s.context_triggers ?? []).join(" ")} ${s.category ?? ""} ${s.platform ?? ""}`.toLowerCase();
                  if (!hay.includes(needle)) return false;
                }
                return true;
              });

              // Sort
              const sortedSkills = tableSort === "none"
                ? filtered
                : [...filtered].sort((a, b) => {
                    const ca = (a.category ?? "General").toLowerCase();
                    const cb = (b.category ?? "General").toLowerCase();
                    return tableSort === "asc" ? ca.localeCompare(cb) : cb.localeCompare(ca);
                  });

              // Paginate
              const totalPages = Math.max(1, Math.ceil(sortedSkills.length / TABLE_PAGE_SIZE));
              const safePage = Math.min(tablePage, totalPages - 1);
              const pageSkills = sortedSkills.slice(safePage * TABLE_PAGE_SIZE, (safePage + 1) * TABLE_PAGE_SIZE);
              const allIds = pageSkills.map((s) => s.id);
              const allSelected = allIds.length > 0 && allIds.every((id) => selectedSkillIds.has(id));

              const inputStyle: React.CSSProperties = {
                background: "var(--dt-color-background-input-default)",
                border: "1px solid var(--dt-color-border-default)",
                borderRadius: 4,
                color: "var(--dt-color-text-primary)",
                padding: "4px 8px",
                fontSize: 12,
                height: 28,
                colorScheme: "dark",
              };
              const optStyle: React.CSSProperties = { background: "#0c1220", color: "#fff" };
              return (
                <div>
                  {/* Filter bar */}
                  <Flex gap={8} flexWrap="wrap" alignItems="center" style={{ marginBottom: 8 }}>
                    <select
                      value={tableFilterSource}
                      onChange={(e) => { setTableFilterSource(e.target.value); setTablePage(0); }}
                      style={inputStyle}
                    >
                      <option value="all" style={optStyle}>All sources</option>
                      {tableSources.map((s) => <option key={s} value={s} style={optStyle}>{s}</option>)}
                    </select>
                    <select
                      value={tableFilterCategory}
                      onChange={(e) => { setTableFilterCategory(e.target.value); setTablePage(0); }}
                      style={inputStyle}
                    >
                      <option value="all" style={optStyle}>All categories</option>
                      {tableCategories.map((c) => <option key={c} value={c} style={optStyle}>{c}</option>)}
                    </select>
                    {tablePlatforms.length > 0 && (
                      <select
                        value={tableFilterPlatform}
                        onChange={(e) => { setTableFilterPlatform(e.target.value); setTablePage(0); }}
                        style={inputStyle}
                      >
                        <option value="all" style={optStyle}>All platforms</option>
                        {tablePlatforms.map((p) => <option key={p} value={p} style={optStyle}>{p}</option>)}
                      </select>
                    )}
                    <input
                      value={tableSearch}
                      onChange={(e) => { setTableSearch(e.target.value); setTablePage(0); }}
                      placeholder="Search skills…"
                      style={{ ...inputStyle, minWidth: 160 }}
                    />
                    {(tableFilterSource !== "all" || tableFilterCategory !== "all" || tableFilterPlatform !== "all" || tableSearch) && (
                      <button
                        onClick={() => { setTableFilterSource("all"); setTableFilterCategory("all"); setTableFilterPlatform("all"); setTableSearch(""); setTablePage(0); }}
                        style={{ background: "none", border: "none", color: "var(--dt-color-text-secondary)", fontSize: 11, cursor: "pointer" }}
                      >
                        ✕ Clear
                      </button>
                    )}
                    <Text color="secondary" style={{ fontSize: 11, marginLeft: "auto" }}>
                      {sortedSkills.length} skill{sortedSkills.length !== 1 ? "s" : ""}
                    </Text>
                  </Flex>

                  {selectedSkillIds.size > 0 && (
                    <Flex gap={8} alignItems="center" style={{ marginBottom: 8 }}>
                      <button
                        onClick={addSelectedSkills}
                        style={{
                          background: "#1496FF22",
                          border: "1px solid #1496FF",
                          color: "#1496FF",
                          borderRadius: 4,
                          padding: "4px 12px",
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        + Add Selected ({selectedSkillIds.size})
                      </button>
                      <button
                        onClick={() => setSelectedSkillIds(new Set())}
                        style={{ background: "none", border: "none", color: "var(--dt-color-text-secondary)", cursor: "pointer", fontSize: 12 }}
                      >
                        Clear
                      </button>
                    </Flex>
                  )}
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                      <thead>
                        <tr style={{ background: "var(--dt-color-background-base-default)" }}>
                          <th style={{ padding: "6px 10px", borderBottom: "1px solid var(--dt-color-border-default)", width: 32 }}>
                            <input
                              type="checkbox"
                              checked={allSelected}
                              onChange={() => toggleSelectAll(allIds)}
                              style={{ cursor: "pointer" }}
                              title={allSelected ? "Deselect all" : "Select all"}
                            />
                          </th>
                          <th style={{ textAlign: "left", padding: "6px 10px", borderBottom: "1px solid var(--dt-color-border-default)", color: "var(--dt-color-text-secondary)", fontWeight: 500, letterSpacing: 0.5, textTransform: "uppercase", fontSize: 10 }}>Name</th>
                          <th
                            style={{ textAlign: "left", padding: "6px 10px", borderBottom: "1px solid var(--dt-color-border-default)", color: "var(--dt-color-text-secondary)", fontWeight: 500, letterSpacing: 0.5, textTransform: "uppercase", fontSize: 10, cursor: "pointer", userSelect: "none", whiteSpace: "nowrap" }}
                            onClick={() => setTableSort((s) => s === "none" ? "asc" : s === "asc" ? "desc" : "none")}
                            title="Click to sort by category"
                          >
                            Category {tableSort === "asc" ? "▲" : tableSort === "desc" ? "▼" : "↕"}
                          </th>
                          <th style={{ textAlign: "left", padding: "6px 10px", borderBottom: "1px solid var(--dt-color-border-default)", color: "var(--dt-color-text-secondary)", fontWeight: 500, letterSpacing: 0.5, textTransform: "uppercase", fontSize: 10 }}>Source</th>
                          <th style={{ textAlign: "left", padding: "6px 10px", borderBottom: "1px solid var(--dt-color-border-default)", color: "var(--dt-color-text-secondary)", fontWeight: 500, letterSpacing: 0.5, textTransform: "uppercase", fontSize: 10, width: "100%" }}>Context Triggers</th>
                          <th style={{ padding: "6px 10px", borderBottom: "1px solid var(--dt-color-border-default)" }} />
                        </tr>
                      </thead>
                      <tbody>
                        {pageSkills.map((skill) => {
                          const srcColor = colorFor(skill.source);
                          const wasAdded = addedSkillId === skill.id;
                          const isSelected = selectedSkillIds.has(skill.id);
                          const isPinned = skill.pinned;
                          return (
                            <tr
                              key={skill.id}
                              style={{
                                borderBottom: "1px solid var(--dt-color-border-default)",
                                background: isSelected ? "rgba(20,150,255,0.06)" : undefined,
                              }}
                            >
                              <td style={{ padding: "6px 10px" }}>
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleSelectSkill(skill.id)}
                                  style={{ cursor: "pointer" }}
                                />
                              </td>
                              <td style={{ padding: "6px 10px", fontWeight: 600, whiteSpace: "nowrap" }}>
                                {isPinned && (
                                  <span title="Mandatory skill" style={{ color: "#D63C3C", marginRight: 4, fontSize: 12 }}>!</span>
                                )}
                                <Link to={`/skills/${skill.id}`} style={{ color: "#1496FF", textDecoration: "none" }}>
                                  {skill.name}
                                </Link>
                              </td>
                              <td style={{ padding: "6px 10px", color: "var(--dt-color-text-secondary)" }}>{skill.category ?? "General"}</td>
                              <td style={{ padding: "4px 10px" }}>
                                <span style={{
                                  display: "inline-block",
                                  background: `${srcColor}22`,
                                  border: `1px solid ${srcColor}55`,
                                  color: srcColor,
                                  borderRadius: 4,
                                  padding: "2px 8px",
                                  fontSize: 11,
                                  fontWeight: 600,
                                }}>
                                  {skill.source}
                                </span>
                              </td>
                              <td style={{ padding: "6px 10px", color: "var(--dt-color-text-secondary)", fontSize: 11 }}>
                                {(skill.context_triggers?.length ?? 0) > 0
                                  ? skill.context_triggers!.join("; ")
                                  : <span style={{ opacity: 0.4 }}>—</span>}
                              </td>
                              <td style={{ padding: "4px 10px", whiteSpace: "nowrap" }}>
                                <button
                                  onClick={() => addSkillToSection(skill)}
                                  title="Add to Tasks section"
                                  style={{
                                    background: wasAdded ? "#73BE2822" : "var(--dt-color-background-base-default)",
                                    border: `1px solid ${wasAdded ? "#73BE28" : "var(--dt-color-border-default)"}`,
                                    color: wasAdded ? "#73BE28" : "var(--dt-color-text-secondary)",
                                    borderRadius: 4,
                                    padding: "2px 8px",
                                    fontSize: 11,
                                    cursor: "pointer",
                                    transition: "all 200ms",
                                  }}
                                >
                                  {wasAdded ? "✓ Added" : "+ Add"}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {/* Pagination */}
                  {totalPages > 1 && (
                    <Flex gap={8} alignItems="center" justifyContent="flex-end" style={{ marginTop: 8 }}>
                      <button
                        onClick={() => setTablePage((p) => Math.max(0, p - 1))}
                        disabled={safePage === 0}
                        style={{
                          background: "none",
                          border: "1px solid var(--dt-color-border-default)",
                          borderRadius: 4,
                          color: safePage === 0 ? "var(--dt-color-text-secondary)" : "var(--dt-color-text-primary)",
                          padding: "3px 10px",
                          cursor: safePage === 0 ? "default" : "pointer",
                          opacity: safePage === 0 ? 0.4 : 1,
                          fontSize: 12,
                        }}
                      >
                        ◀ Prev
                      </button>
                      <Text color="secondary" style={{ fontSize: 11, whiteSpace: "nowrap" }}>
                        Page {safePage + 1} of {totalPages}
                      </Text>
                      <button
                        onClick={() => setTablePage((p) => Math.min(totalPages - 1, p + 1))}
                        disabled={safePage === totalPages - 1}
                        style={{
                          background: "none",
                          border: "1px solid var(--dt-color-border-default)",
                          borderRadius: 4,
                          color: safePage === totalPages - 1 ? "var(--dt-color-text-secondary)" : "var(--dt-color-text-primary)",
                          padding: "3px 10px",
                          cursor: safePage === totalPages - 1 ? "default" : "pointer",
                          opacity: safePage === totalPages - 1 ? 0.4 : 1,
                          fontSize: 12,
                        }}
                      >
                        Next ▶
                      </button>
                    </Flex>
                  )}
                </div>
              );
            })()}
          </div>
        )}

        {/* AI Recommendations panel */}
        {(recommendations.length > 0 || recommendError || recommendLoading) && (
          <div style={{
            marginTop: 8,
            borderTop: "1px solid var(--dt-color-border-default)",
            paddingTop: 12,
          }}>
            <Flex gap={8} alignItems="center" style={{ marginBottom: 8 }}>
              <span style={{ color: "#9C67D7", fontSize: 12, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase" }}>
                AI Recommendations
              </span>
              {recommendations.length > 0 && (
                <button
                  onClick={() => {
                    const toAdd = skillsTable.filter((s) => recommendations.some((r) => r.skillId === s.id));
                    for (const skill of toAdd) addSkillToSection(skill);
                    setRecommendations([]);
                  }}
                  style={{
                    background: "#9C67D722",
                    border: "1px solid #9C67D7",
                    color: "#9C67D7",
                    borderRadius: 4,
                    padding: "2px 10px",
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Add All
                </button>
              )}
              <button
                onClick={() => { setRecommendations([]); setRecommendError(null); }}
                style={{ background: "none", border: "none", color: "var(--dt-color-text-secondary)", cursor: "pointer", fontSize: 12, marginLeft: "auto" }}
              >
                ✕ Dismiss
              </button>
            </Flex>
            {recommendLoading && <ProgressBar aria-label="Getting recommendations…" />}
            {recommendError && (
              <Text style={{ fontSize: 12, color: "#FF8080" }}>{recommendError}</Text>
            )}
            {recommendations.map((rec, i) => {
              const skill = skillsTable.find((s) => s.id === rec.skillId);
              return (
                <div key={rec.skillId} style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  padding: "8px 0",
                  borderBottom: i < recommendations.length - 1 ? "1px solid var(--dt-color-border-default)" : undefined,
                }}>
                  <span style={{
                    background: "#9C67D7",
                    color: "#fff",
                    borderRadius: 3,
                    padding: "1px 6px",
                    fontSize: 10,
                    fontWeight: 700,
                    minWidth: 20,
                    textAlign: "center",
                    flexShrink: 0,
                    marginTop: 2,
                  }}>
                    {i + 1}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Link to={`/skills/${rec.skillId}`} style={{ color: "#1496FF", textDecoration: "none", fontWeight: 600, fontSize: 12 }}>
                      {rec.skillName}
                    </Link>
                    <div style={{ color: "var(--dt-color-text-secondary)", fontSize: 11, marginTop: 2 }}>
                      {rec.reason}
                    </div>
                  </div>
                  {skill && (
                    <button
                      onClick={() => {
                        addSkillToSection(skill);
                        setRecommendations((prev) => prev.filter((r) => r.skillId !== rec.skillId));
                      }}
                      style={{
                        background: "#1496FF22",
                        border: "1px solid #1496FF",
                        color: "#1496FF",
                        borderRadius: 4,
                        padding: "2px 8px",
                        fontSize: 11,
                        cursor: "pointer",
                        flexShrink: 0,
                      }}
                    >
                      + Add
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {saving && <ProgressBar aria-label="Saving…" />}
        {error && <Text color="critical" style={{ fontSize: 13 }}>{error}</Text>}
      </Panel>

      <Section
        title="Sections"
        right={
          <Flex gap={6} alignItems="center">
            <Text color="secondary" style={{ fontSize: 11 }}>
              Drag a header bar to reorder.
            </Text>
            <Button
              variant="default"
              style={BTN_BORDER}
              onClick={() =>
                setCollapsedMap(
                  Object.fromEntries(sections.map((s) => [s.id, true]))
                )
              }
            >
              Collapse all
            </Button>
            <Button variant="default" style={BTN_BORDER} onClick={() => setCollapsedMap({})}>
              Expand all
            </Button>
            <Button variant="default" style={BTN_BORDER} onClick={addSection}>
              + Add Section
            </Button>
          </Flex>
        }
      />
      <Flex flexDirection="column" gap={12}>
        {sections.map((section, index) => (
          <SectionEditor
            key={section.id}
            section={section}
            collapsed={!!collapsedMap[section.id]}
            isDragging={draggedId === section.id}
            dropIndicator={
              dropTargetId === section.id ? dropPosition : null
            }
            onChange={updateSection}
            onRemove={() => removeSection(section.id)}
            onToggleCollapsed={() => toggleCollapsed(section.id)}
            onInsertAbove={() => insertSectionAt(index)}
            onInsertBelow={() => insertSectionAt(index + 1)}
            onPersist={() => persistSection(section)}
            onDragStart={handleDragStart(section.id)}
            onDragEnd={handleDragEnd}
            onDragOver={handleDragOver(section.id)}
            onDragLeave={handleDragLeave(section.id)}
            onDrop={handleDrop(section.id)}
          />
        ))}
      </Flex>

      {previewMd.trim() && (
        <>
          <Section title="Preview" />
          <Panel title="CLAUDE.md preview" accentColor="#73BE28">
            <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}>
              <Button
                variant="default"
                style={BTN_BORDER}
                onClick={() => setPreviewMode((m) => m === "rendered" ? "raw" : "rendered")}
              >
                {previewMode === "rendered" ? "Raw" : "Rendered"}
              </Button>
            </div>
            {previewMode === "rendered" ? (
              <div
                style={{
                  background: "var(--dt-color-background-base-default)",
                  border: "1px solid var(--dt-color-border-default)",
                  borderRadius: 4,
                  padding: 12,
                  maxHeight: 400,
                  overflow: "auto",
                }}
              >
                <Markdown>{previewMd}</Markdown>
              </div>
            ) : (
              <pre
                style={{
                  fontFamily: "monospace",
                  fontSize: 12,
                  color: "var(--dt-color-text-primary)",
                  whiteSpace: "pre-wrap",
                  margin: 0,
                  background: "var(--dt-color-background-base-default)",
                  border: "1px solid var(--dt-color-border-default)",
                  borderRadius: 4,
                  padding: 12,
                  maxHeight: 400,
                  overflow: "auto",
                }}
              >
                {previewMd}
              </pre>
            )}
          </Panel>
        </>
      )}
    </Flex>
  );
};
