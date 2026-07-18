import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Markdown, ProgressBar } from "@dynatrace/strato-components/content";
import {
  clearPromptDraft,
  listSkills,
  loadAnthropicKey,
  loadGraphEdges,
  loadPrompts,
  loadPromptDraft,
  loadPromptsVisibility,
  loadSettings,
  savePromptDraft,
  recordUsages,
  savePrompts,
  saveSettings,
  setPromptsVisibility,
  type AppSettings,
  type PromptEntry,
  type Section as PromptSection,
  type Skill,
  type StoredGraphEdge,
} from "../../lib/storage";
import {
  DEFAULT_ANTHROPIC_MODEL,
  recommendSkills,
  type SkillRecommendation,
  type EnrichConfig,
} from "../../lib/anthropicEnrich";
import { extractSkillIdsFromSections } from "../../lib/graphCompute";
import { suggestRelatedSkills, findMissingDependencies } from "../../lib/promptCompose";
import { resolveDependency } from "../../lib/skillRefs";
import { STARTER_SECTIONS } from "../../lib/starterPrompt";
import { onCommand } from "../../lib/commandBus";
import { PromptDiffModal } from "../components/PromptDiffModal";

// ── Constants / helpers ───────────────────────────────────────────────────────
const SS_KEY = "se-ai-fieldcraft:system-prompt";
const AUTOSAVE_DEBOUNCE_MS = 1500;

function uid(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// Soft budget for a system prompt's token cost — the meter fills toward this,
// matching the 6k (warn) / 10k (danger) thresholds used on the count.
const TOKEN_BUDGET = 10000;

function approximateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.round(text.length / 4));
}

function assembleMd(sections: PromptSection[]): string {
  return sections
    .map((s) => {
      const heading = s.name.trim() ? `# ${s.name}\n\n` : "";
      return `${heading}${s.content.trim()}`;
    })
    .filter(Boolean)
    .join("\n\n");
}

function formatRelativeTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const now = Date.now();
  const diffMs = now - d.getTime();
  if (diffMs < 60_000) return "just now";
  if (diffMs < 3_600_000) return `${Math.floor(diffMs / 60_000)} min ago`;
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

// ── Inline SVG icons ──────────────────────────────────────────────────────────
type IcnProps = { children: React.ReactNode; w?: number; sw?: number };
const Icn = ({ children, w = 14, sw = 2 }: IcnProps) => (
  <svg width={w} height={w} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);
const IcDown = <Icn><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M7 10l5 5 5-5" /><path d="M12 15V3" /></Icn>;
const IcUp = <Icn><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M17 8l-5-5-5 5" /><path d="M12 3v12" /></Icn>;
const IcSave = <Icn><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" /><path d="M17 21v-8H7v8" /><path d="M7 3v5h8" /></Icn>;
const IcHistory = <Icn><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Icn>;
const IcSparkle = <Icn><path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z" /></Icn>;
const IcLink = <Icn><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" /><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" /></Icn>;
const IcPlus = <Icn sw={2.5}><path d="M12 5v14" /><path d="M5 12h14" /></Icn>;
const IcDots = <Icn><circle cx="5" cy="12" r="1.5" fill="currentColor" /><circle cx="12" cy="12" r="1.5" fill="currentColor" /><circle cx="19" cy="12" r="1.5" fill="currentColor" /></Icn>;
const IcChevron = <Icn><path d="M6 9l6 6 6-6" /></Icn>;
const IcDrag = <Icn><circle cx="9" cy="6" r="1" fill="currentColor" /><circle cx="9" cy="12" r="1" fill="currentColor" /><circle cx="9" cy="18" r="1" fill="currentColor" /><circle cx="15" cy="6" r="1" fill="currentColor" /><circle cx="15" cy="12" r="1" fill="currentColor" /><circle cx="15" cy="18" r="1" fill="currentColor" /></Icn>;
const IcLock = <Icn><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></Icn>;
const IcShare = <Icn><circle cx="6" cy="12" r="3" /><circle cx="18" cy="6" r="3" /><circle cx="18" cy="18" r="3" /><path d="M8.5 10.5l7-3M8.5 13.5l7 3" /></Icn>;
const IcCheck = <Icn sw={2.5}><path d="M5 12l5 5L20 7" /></Icn>;
const IcSearch = <Icn><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></Icn>;
const IcX = <Icn sw={2.5}><path d="M18 6L6 18M6 6l12 12" /></Icn>;

// ── Token-styled button defaults ──────────────────────────────────────────────
const btnGhost: React.CSSProperties = {
  padding: "9px 14px",
  borderRadius: 8,
  border: "1px solid var(--border)",
  color: "var(--fg-2)",
  background: "transparent",
  fontSize: 12,
  fontWeight: 500,
  display: "inline-flex",
  alignItems: "center",
  gap: 7,
  cursor: "pointer",
};
const btnPrimary: React.CSSProperties = {
  padding: "9px 16px",
  borderRadius: 8,
  border: "none",
  background: "var(--dt-purple)",
  color: "#fff",
  fontSize: 12,
  fontWeight: 600,
  display: "inline-flex",
  alignItems: "center",
  gap: 7,
  cursor: "pointer",
  boxShadow: "0 1px 0 rgba(255,255,255,0.08) inset",
};
const subLink: React.CSSProperties = {
  padding: "6px 10px",
  borderRadius: 6,
  color: "var(--fg-2)",
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  background: "transparent",
  border: "none",
  fontSize: 12,
  fontWeight: 500,
};
const subLinkAccent: React.CSSProperties = {
  ...subLink,
  color: "var(--dt-blue-soft)",
};

// ── Segmented markdown toolbar ────────────────────────────────────────────────
function SegmentedMdToolbar({ onInsert }: { onInsert: (before: string, after?: string) => void }) {
  const mdBtn: React.CSSProperties = {
    width: 30,
    height: 28,
    borderRadius: 5,
    color: "var(--fg-2)",
    display: "grid",
    placeItems: "center",
    cursor: "pointer",
    background: "transparent",
    border: "none",
    fontSize: 13,
  };
  const divider: React.CSSProperties = { width: 1, height: 16, background: "var(--border)", alignSelf: "center", margin: "0 2px" };
  const groups: Array<Array<{ label: React.ReactNode; before: string; after?: string; mono?: boolean; small?: boolean; title: string }>> = [
    [
      { label: <b>B</b>, before: "**", after: "**", title: "Bold (⌘+B)" },
      { label: <i>I</i>, before: "_", after: "_", title: "Italic (⌘+I)" },
    ],
    [
      { label: "`", before: "`", after: "`", mono: true, title: "Inline code" },
      { label: "```", before: "```\n", after: "\n```", mono: true, small: true, title: "Code block" },
    ],
    [
      { label: "H1", before: "# ", title: "Heading 1" },
      { label: "H2", before: "## ", title: "Heading 2" },
      { label: "H3", before: "### ", title: "Heading 3" },
    ],
    [{ label: "•", before: "- ", title: "Bullet list" }],
  ];
  return (
    <div
      style={{
        display: "inline-flex",
        gap: 2,
        padding: 3,
        background: "var(--bg-2)",
        border: "1px solid var(--border-soft)",
        borderRadius: 8,
        alignSelf: "flex-start",
      }}
      onMouseDown={(e) => e.preventDefault()}
    >
      {groups.map((group, gi) => (
        <React.Fragment key={gi}>
          {group.map((tool, ti) => (
            <button
              key={`${gi}-${ti}`}
              type="button"
              title={tool.title}
              onClick={() => onInsert(tool.before, tool.after)}
              style={{
                ...mdBtn,
                fontFamily: tool.mono ? "IBM Plex Mono, ui-monospace, monospace" : undefined,
                fontSize: tool.small ? 11 : 13,
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "var(--hover)")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            >
              {tool.label}
            </button>
          ))}
          {gi < groups.length - 1 && <span style={divider} />}
        </React.Fragment>
      ))}
    </div>
  );
}

// ── Overflow menu (⋯) ─────────────────────────────────────────────────────────
type MenuItem =
  | { kind: "item"; label: string; onClick: () => void; danger?: boolean }
  | { kind: "divider" };

function OverflowMenu({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="More actions"
        style={{
          width: 28,
          height: 28,
          borderRadius: 6,
          color: "var(--fg-3)",
          display: "grid",
          placeItems: "center",
          cursor: "pointer",
          background: open ? "var(--hover)" : "transparent",
          border: "none",
        }}
      >
        {IcDots}
      </button>
      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            right: 0,
            minWidth: 180,
            background: "var(--bg-1)",
            border: "1px solid var(--border)",
            borderRadius: 8,
            boxShadow: "0 6px 20px rgba(0,0,0,0.4)",
            padding: 4,
            zIndex: 20,
          }}
        >
          {items.map((it, i) => {
            if (it.kind === "divider") {
              return <div key={`d-${i}`} style={{ height: 1, background: "var(--border-soft)", margin: "4px 0" }} />;
            }
            return (
              <button
                key={`${i}-${it.label}`}
                type="button"
                onClick={() => { setOpen(false); it.onClick(); }}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  padding: "7px 10px",
                  borderRadius: 5,
                  background: "transparent",
                  border: "none",
                  color: it.danger ? "var(--danger)" : "var(--fg)",
                  fontSize: 12,
                  cursor: "pointer",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "var(--hover)")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                {it.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Section card ──────────────────────────────────────────────────────────────
interface SectionCardProps {
  section: PromptSection;
  index: number;
  active: boolean;
  collapsed: boolean;
  persisted: boolean;
  isDragging: boolean;
  dropIndicator: "above" | "below" | null;
  onChange: (next: PromptSection) => void;
  onJumpHere: () => void;
  onToggleCollapsed: () => void;
  onInsertAbove: () => void;
  onInsertBelow: () => void;
  onDuplicate: () => void;
  onTogglePersist: () => void;
  onRemove: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
  sectionRef: (el: HTMLDivElement | null) => void;
}

const SectionCard = React.memo(function SectionCard({
  section,
  index,
  active,
  collapsed,
  persisted,
  isDragging,
  dropIndicator,
  onChange,
  onJumpHere,
  onToggleCollapsed,
  onInsertAbove,
  onInsertBelow,
  onDuplicate,
  onTogglePersist,
  onRemove,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
  sectionRef,
}: SectionCardProps) {
  const taRef = useRef<HTMLTextAreaElement>(null);

  const handleInsert = (before: string, after = "") => {
    const ta = taRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const selected = ta.value.slice(start, end);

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
      ta.setSelectionRange(start + before.length, start + before.length + selected.length);
    }, 0);
  };

  const numLabel = String(index).padStart(2, "0");
  const tokens = approximateTokens(section.content);

  const borderColor = isDragging
    ? "var(--border-soft)"
    : active
    ? "rgba(20, 150, 255, 0.4)"
    : "var(--border)";

  return (
    <div
      ref={sectionRef}
      data-section-id={section.id}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onClick={onJumpHere}
      style={{
        background: "var(--bg-1)",
        border: `1px solid ${borderColor}`,
        borderTop:
          dropIndicator === "above" ? "3px solid var(--dt-lime)" : `1px solid ${borderColor}`,
        borderBottom:
          dropIndicator === "below" ? "3px solid var(--dt-lime)" : `1px solid ${borderColor}`,
        borderRadius: 12,
        overflow: "hidden",
        opacity: isDragging ? 0.4 : 1,
        transition: "border-color 80ms, opacity 80ms",
        scrollMarginTop: 220,
      }}
    >
      {/* Section head */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "14px 18px",
          borderBottom: collapsed ? "none" : "1px solid var(--border-soft)",
        }}
      >
        <span
          draggable
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          title="Drag to reorder"
          style={{ color: "var(--fg-mute)", cursor: "grab", display: "flex" }}
        >
          {IcDrag}
        </span>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onToggleCollapsed(); }}
          title={collapsed ? "Expand" : "Collapse"}
          style={{
            background: "transparent",
            border: "none",
            color: "var(--fg-3)",
            cursor: "pointer",
            display: "flex",
            padding: 0,
            transform: collapsed ? "rotate(-90deg)" : "rotate(0deg)",
            transition: "transform 120ms",
          }}
        >
          {IcChevron}
        </button>
        <span style={{ fontFamily: "IBM Plex Mono, ui-monospace, monospace", fontSize: 11, color: "var(--fg-mute)", minWidth: 22 }}>
          {numLabel}
        </span>
        <input
          value={section.name}
          onChange={(e) => onChange({ ...section, name: e.target.value })}
          placeholder="Section title"
          style={{
            flex: 1,
            background: "transparent",
            border: "none",
            outline: "none",
            color: "var(--fg)",
            fontSize: 14,
            fontWeight: 600,
            padding: 0,
            minWidth: 80,
          }}
          onClick={(e) => e.stopPropagation()}
        />
        {!section.name.trim() && (
          <span style={{ fontFamily: "IBM Plex Mono, ui-monospace, monospace", fontSize: 11, color: "var(--fg-3)", whiteSpace: "nowrap" }}>
            · no heading
          </span>
        )}
        {persisted && (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              fontSize: 10,
              padding: "3px 8px",
              borderRadius: 4,
              background: "rgba(115, 190, 40, 0.12)",
              color: "var(--dt-green)",
              border: "1px solid rgba(115, 190, 40, 0.25)",
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              fontWeight: 600,
              whiteSpace: "nowrap",
            }}
          >
            {IcCheck} Persisted
          </span>
        )}
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 2 }} onClick={(e) => e.stopPropagation()}>
          <OverflowMenu
            items={[
              { kind: "item", label: "Insert above", onClick: onInsertAbove },
              { kind: "item", label: "Insert below", onClick: onInsertBelow },
              { kind: "item", label: "Duplicate", onClick: onDuplicate },
              { kind: "item", label: persisted ? "Unpersist" : "Persist", onClick: onTogglePersist },
              { kind: "divider" },
              { kind: "item", label: "Remove", danger: true, onClick: onRemove },
            ]}
          />
        </div>
      </div>

      {/* Section body */}
      {!collapsed && (
        <div style={{ padding: "16px 18px", display: "flex", flexDirection: "column", gap: 12 }} onClick={(e) => e.stopPropagation()}>
          <SegmentedMdToolbar onInsert={handleInsert} />
          <textarea
            ref={taRef}
            value={section.content}
            onChange={(e) => onChange({ ...section, content: e.target.value })}
            placeholder="Section content (Markdown)…"
            rows={Math.max(6, Math.min(20, section.content.split("\n").length + 2))}
            spellCheck={false}
            style={{
              width: "100%",
              background: "var(--bg)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              padding: 16,
              fontFamily: "IBM Plex Mono, ui-monospace, monospace",
              fontSize: 13,
              lineHeight: 1.6,
              color: "var(--fg)",
              resize: "vertical",
              boxSizing: "border-box",
              outline: "none",
            }}
          />
          <div
            style={{
              display: "flex",
              gap: 14,
              fontSize: 11,
              color: "var(--fg-mute)",
              fontFamily: "IBM Plex Mono, ui-monospace, monospace",
            }}
          >
            <span>{tokens} tokens</span>
            <span>·</span>
            <span>Markdown</span>
            <span style={{ marginLeft: "auto" }}>⌘+/ for commands</span>
          </div>
        </div>
      )}
    </div>
  );
});

// ── Outline rail ──────────────────────────────────────────────────────────────
interface OutlineRailProps {
  sections: PromptSection[];
  activeId: string | null;
  draggedId: string | null;
  dropTargetId: string | null;
  dropPosition: "above" | "below" | null;
  onJump: (id: string) => void;
  onAddSection: () => void;
  onDragStart: (id: string) => (e: React.DragEvent) => void;
  onDragEnd: () => void;
  onDragOver: (id: string) => (e: React.DragEvent) => void;
  onDragLeave: (id: string) => () => void;
  onDrop: (id: string) => (e: React.DragEvent) => void;
}

function OutlineRail({
  sections,
  activeId,
  draggedId,
  dropTargetId,
  dropPosition,
  onJump,
  onAddSection,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
}: OutlineRailProps) {
  return (
    <div
      style={{
        borderRight: "1px solid var(--border-soft)",
        padding: "20px 14px",
        display: "flex",
        flexDirection: "column",
        gap: 2,
        background: "rgba(19, 24, 38, 0.4)",
        overflowY: "auto",
        position: "sticky",
        top: 0,
        alignSelf: "flex-start",
        maxHeight: "calc(100vh - 56px)",
        minWidth: 0,
      }}
    >
      <div
        style={{
          fontSize: 10,
          letterSpacing: "0.14em",
          textTransform: "uppercase",
          color: "var(--fg-mute)",
          padding: "0 8px 10px",
        }}
      >
        Outline
      </div>
      {sections.map((s, i) => {
        const active = activeId === s.id;
        const isDropTarget = dropTargetId === s.id;
        const numLabel = String(i).padStart(2, "0");
        return (
          <div
            key={s.id}
            onDragOver={onDragOver(s.id)}
            onDragLeave={onDragLeave(s.id)}
            onDrop={onDrop(s.id)}
            style={{
              borderTop: isDropTarget && dropPosition === "above" ? "2px solid var(--dt-lime)" : "2px solid transparent",
              borderBottom: isDropTarget && dropPosition === "below" ? "2px solid var(--dt-lime)" : "2px solid transparent",
              opacity: draggedId === s.id ? 0.4 : 1,
            }}
          >
            <div
              onClick={() => onJump(s.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onJump(s.id);
                }
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "8px 10px",
                borderRadius: 6,
                background: active ? "rgba(20, 150, 255, 0.10)" : "transparent",
                color: active ? "var(--fg)" : "var(--fg-2)",
                cursor: "pointer",
                fontSize: 13,
                borderLeft: active ? "2px solid var(--dt-blue)" : "2px solid transparent",
                minWidth: 0,
              }}
            >
              <span
                style={{
                  fontFamily: "IBM Plex Mono, ui-monospace, monospace",
                  fontSize: 11,
                  color: "var(--fg-mute)",
                  width: 20,
                  flexShrink: 0,
                }}
              >
                {numLabel}
              </span>
              <span
                style={{
                  flex: 1,
                  minWidth: 0,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {s.name.trim() || "Preamble"}
              </span>
              <span
                draggable
                onDragStart={onDragStart(s.id)}
                onDragEnd={onDragEnd}
                style={{ color: "var(--fg-mute)", cursor: "grab", opacity: 0.5, display: "flex" }}
                title="Drag to reorder"
              >
                {IcDrag}
              </span>
            </div>
          </div>
        );
      })}
      <button
        type="button"
        onClick={onAddSection}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: 10,
          marginTop: 8,
          borderRadius: 6,
          border: "1px dashed var(--border)",
          color: "var(--fg-3)",
          fontSize: 12,
          justifyContent: "center",
          cursor: "pointer",
          background: "transparent",
        }}
      >
        {IcPlus} Add section
      </button>
    </div>
  );
}

// ── Slide-over panel (right-side drawer) ──────────────────────────────────────
function SlideOver({
  open,
  onClose,
  title,
  children,
  width = 540,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  width?: number;
}) {
  if (!open) return null;
  return (
    <>
      <div
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.4)",
          zIndex: 30,
        }}
      />
      <div
        style={{
          position: "fixed",
          top: 0,
          right: 0,
          bottom: 0,
          width,
          maxWidth: "100vw",
          background: "var(--bg-1)",
          borderLeft: "1px solid var(--border)",
          zIndex: 31,
          display: "flex",
          flexDirection: "column",
          boxShadow: "-8px 0 24px rgba(0,0,0,0.4)",
        }}
      >
        <div
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid var(--border-soft)",
            display: "flex",
            alignItems: "center",
            gap: 12,
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 600, color: "var(--fg)" }}>{title}</div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              marginLeft: "auto",
              background: "transparent",
              border: "none",
              color: "var(--fg-3)",
              cursor: "pointer",
              display: "flex",
              padding: 4,
            }}
          >
            {IcX}
          </button>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: 20 }}>{children}</div>
      </div>
    </>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export const SystemPromptPage = () => {
  const location = useLocation();

  // Core prompt state
  const [sections, setSections] = useState<PromptSection[]>([
    { id: uid(), name: "Goal", content: "" },
  ]);
  const [persistFlagged, setPersistFlagged] = useState<Set<string>>(new Set());
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});
  const [promptName, setPromptName] = useState("");
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);

  // History
  const [history, setHistory] = useState<PromptEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [diffPair, setDiffPair] = useState<{ current: PromptEntry; previous: PromptEntry } | null>(null);

  // Skills + recommendations
  const [skillsTable, setSkillsTable] = useState<Skill[]>([]);
  const [graphEdges, setGraphEdges] = useState<StoredGraphEdge[]>([]);
  const [suggestionsDismissed, setSuggestionsDismissed] = useState(false);
  const [skillsLoaded, setSkillsLoaded] = useState(false);
  const [skillsLoading, setSkillsLoading] = useState(false);
  const [selectedSkillIds, setSelectedSkillIds] = useState<Set<string>>(new Set());
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [recommendations, setRecommendations] = useState<SkillRecommendation[]>([]);
  const [recommendLoading, setRecommendLoading] = useState(false);
  const [recommendError, setRecommendError] = useState<string | null>(null);

  // Skills table filters
  const [tableFilterSource, setTableFilterSource] = useState("all");
  const [tableFilterCategory, setTableFilterCategory] = useState("all");
  const [tableSearch, setTableSearch] = useState("");

  // Settings + creds
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [anthropicKey, setAnthropicKey] = useState<string | null>(null);
  const [promptsIsPublic, setPromptsIsPublic] = useState<boolean | null>(null);
  const autoRecommendTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Drag state (shared between outline and section cards)
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [dropPosition, setDropPosition] = useState<"above" | "below" | null>(null);

  // Autosave state
  const [autosaveStatus, setAutosaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [autosaveAt, setAutosaveAt] = useState<string | null>(null);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialHydrated = useRef(false);

  // Preview
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState<"rendered" | "raw">("rendered");

  // ── Hydration: prompt-draft (DT doc) → session storage fallback ─────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const draft = await loadPromptDraft();
        if (cancelled) return;
        if (draft && Array.isArray(draft.sections) && draft.sections.length > 0) {
          setSections(draft.sections);
          setPromptName(draft.name ?? "");
          setPersistFlagged(new Set(draft.persistFlagged ?? []));
          setAutosaveAt(draft.updatedAt ?? null);
          setAutosaveStatus("saved");
          initialHydrated.current = true;
          return;
        }
      } catch {}
      try {
        const saved = sessionStorage.getItem(SS_KEY);
        if (saved) {
          const { sections: s, promptName: n, persistFlagged: pf } = JSON.parse(saved) as {
            sections: PromptSection[];
            promptName: string;
            persistFlagged?: string[];
          };
          if (Array.isArray(s) && s.length > 0) setSections(s);
          if (typeof n === "string") setPromptName(n);
          if (Array.isArray(pf)) setPersistFlagged(new Set(pf));
        }
      } catch {}
      initialHydrated.current = true;
    })();
    return () => { cancelled = true; };
  }, []);

  // ── Persist to sessionStorage on every change ───────────────────────────────
  useEffect(() => {
    if (!initialHydrated.current) return;
    try {
      sessionStorage.setItem(
        SS_KEY,
        JSON.stringify({ sections, promptName, persistFlagged: [...persistFlagged] })
      );
    } catch {}
  }, [sections, promptName, persistFlagged]);

  // ── Debounced autosave to prompt-draft DT doc ───────────────────────────────
  useEffect(() => {
    if (!initialHydrated.current) return;
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    setAutosaveStatus("idle");
    autosaveTimer.current = setTimeout(async () => {
      setAutosaveStatus("saving");
      try {
        const now = new Date().toISOString();
        await savePromptDraft({
          name: promptName,
          sections,
          persistFlagged: [...persistFlagged],
          updatedAt: now,
        });
        setAutosaveAt(now);
        setAutosaveStatus("saved");
      } catch (e) {
        console.error("[SystemPrompt] autosave:", e);
        setAutosaveStatus("error");
      }
    }, AUTOSAVE_DEBOUNCE_MS);
    return () => {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    };
  }, [sections, promptName, persistFlagged]);

  // ── Initial data load ────────────────────────────────────────────────────────
  useEffect(() => {
    loadPrompts().then(setHistory).catch((e) => console.error("[SystemPrompt] load history:", e)).finally(() => setLoadingHistory(false));
    loadSettings().then(setSettings).catch((e) => console.error("[SystemPrompt] load settings:", e));
    loadAnthropicKey().then(setAnthropicKey).catch(() => {});
    loadPromptsVisibility().then(setPromptsIsPublic).catch(() => {});
  }, []);

  // ── Pre-selected skills (from Topology Seed) ─────────────────────────────────
  useEffect(() => {
    const state = location.state as { preSelectedSkillIds?: string[] } | null;
    if (!state?.preSelectedSkillIds?.length) return;
    const seedIds = state.preSelectedSkillIds;
    setSkillsOpen(true);
    void ensureSkillsLoaded().then(() => setSelectedSkillIds(new Set(seedIds)));
  }, [location.state]); // eslint-disable-line react-hooks/exhaustive-deps

  const ensureSkillsLoaded = useCallback(async () => {
    if (skillsLoaded || skillsLoading) return;
    setSkillsLoading(true);
    try {
      const [sk, edges] = await Promise.all([listSkills(), loadGraphEdges().catch(() => [])]);
      setSkillsTable(sk);
      setGraphEdges(edges);
      setSkillsLoaded(true);
    } catch (e) {
      console.error("[SystemPrompt] load skills:", e);
    } finally {
      setSkillsLoading(false);
    }
  }, [skillsLoaded, skillsLoading]);

  // Load skills + graph up front so the referenced-skill count, related-skill
  // suggestions, and dependency checks reflect the prompt without opening the picker.
  useEffect(() => { void ensureSkillsLoaded(); }, [ensureSkillsLoaded]);

  // ── Scrollspy for outline rail ───────────────────────────────────────────────
  const sectionRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const setSectionRef = useCallback((id: string) => (el: HTMLDivElement | null) => {
    if (el) sectionRefs.current.set(id, el);
    else sectionRefs.current.delete(id);
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const id = (visible[0].target as HTMLElement).dataset.sectionId;
          if (id) setActiveSectionId(id);
        }
      },
      { rootMargin: "-30% 0px -50% 0px", threshold: [0, 0.25, 0.5, 1] }
    );
    for (const el of sectionRefs.current.values()) observer.observe(el);
    return () => observer.disconnect();
  }, [sections]);

  // ── Section mutations ────────────────────────────────────────────────────────
  const addSection = useCallback(() => {
    const ns: PromptSection = { id: uid(), name: "", content: "" };
    setSections((prev) => [...prev, ns]);
    setActiveSectionId(ns.id);
    setTimeout(() => sectionRefs.current.get(ns.id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }, []);

  const insertSectionAt = useCallback((index: number) => {
    const ns: PromptSection = { id: uid(), name: "", content: "" };
    setSections((prev) => {
      const next = [...prev];
      next.splice(index, 0, ns);
      return next;
    });
    setActiveSectionId(ns.id);
  }, []);

  const updateSection = useCallback(
    (updated: PromptSection) => {
      setSections((prev) =>
        prev.map((s) => {
          if (s.id !== updated.id) return s;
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
    },
    [settings]
  );

  const removeSection = useCallback((id: string) => {
    setSections((prev) => prev.filter((s) => s.id !== id));
    setPersistFlagged((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, []);

  const duplicateSection = useCallback((id: string) => {
    setSections((prev) => {
      const idx = prev.findIndex((s) => s.id === id);
      if (idx < 0) return prev;
      const orig = prev[idx];
      const copy: PromptSection = { id: uid(), name: orig.name, content: orig.content };
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
  }, []);

  const toggleCollapsed = useCallback((id: string) => {
    setCollapsedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const togglePersist = useCallback(
    async (section: PromptSection) => {
      const isPersisted = persistFlagged.has(section.id);
      const nextFlagged = new Set(persistFlagged);
      if (isPersisted) nextFlagged.delete(section.id);
      else nextFlagged.add(section.id);
      setPersistFlagged(nextFlagged);

      if (!section.name.trim()) return;
      try {
        const s = await loadSettings();
        const templates = { ...(s.sectionTemplates ?? {}) };
        if (isPersisted) {
          delete templates[section.name];
        } else {
          templates[section.name] = section.content;
        }
        const updated: AppSettings = { ...s, sectionTemplates: templates };
        await saveSettings(updated);
        setSettings(updated);
      } catch (e) {
        console.error("[SystemPrompt] toggle persist:", e);
      }
    },
    [persistFlagged]
  );

  // ── Drag & drop (shared by outline + section cards) ──────────────────────────
  const handleDragStart = useCallback(
    (id: string) => (e: React.DragEvent) => {
      setDraggedId(id);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", id);
    },
    []
  );

  const handleDragEnd = useCallback(() => {
    setDraggedId(null);
    setDropTargetId(null);
    setDropPosition(null);
  }, []);

  const handleDragOver = useCallback(
    (id: string) => (e: React.DragEvent) => {
      if (!draggedId || draggedId === id) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const midpoint = rect.top + rect.height / 2;
      const position: "above" | "below" = e.clientY < midpoint ? "above" : "below";
      setDropTargetId(id);
      setDropPosition(position);
    },
    [draggedId]
  );

  const handleDragLeave = useCallback(
    (id: string) => () => {
      if (dropTargetId === id) {
        setDropTargetId(null);
        setDropPosition(null);
      }
    },
    [dropTargetId]
  );

  const handleDrop = useCallback(
    (id: string) => (e: React.DragEvent) => {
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
    },
    [draggedId, dropPosition]
  );

  // ── Save / load / download / starter ────────────────────────────────────────
  const saveToHistory = useCallback(async () => {
    const { skill_ids, section_placements } = extractSkillIdsFromSections(sections, skillsTable);
    const entry: PromptEntry = {
      id: uid(),
      name: promptName.trim() || `Prompt ${new Date().toLocaleString()}`,
      sections,
      createdAt: new Date().toISOString(),
      skill_ids,
      section_placements,
      persist_flagged: [...persistFlagged],
    };
    const updated = [entry, ...history].slice(0, 50);
    setSaving(true);
    try {
      await savePrompts(updated);
      setHistory(updated);
      await recordUsages(skill_ids);
      await clearPromptDraft();
      setError(null);
    } catch (e) {
      setError(`Save failed: ${String(e)}`);
      console.error("[SystemPrompt] save:", e);
    } finally {
      setSaving(false);
    }
  }, [sections, promptName, history, skillsTable, persistFlagged]);

  // Command palette action targeting this page
  useEffect(() => onCommand("save-prompt", () => { void saveToHistory(); }), [saveToHistory]);

  const loadFromHistory = useCallback((entry: PromptEntry) => {
    setSections(entry.sections.map((s) => ({ ...s, id: uid() })));
    setCollapsedMap({});
    setPromptName(entry.name);
    setPersistFlagged(new Set(entry.persist_flagged ?? []));
    setHistoryOpen(false);
  }, []);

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

  const loadStarter = useCallback(() => {
    const newSections = STARTER_SECTIONS.map((s) => ({ ...s, id: `${s.id}-${Date.now()}` }));
    // Merge persisted section templates
    if (settings?.sectionTemplates) {
      for (const sec of newSections) {
        const key = Object.keys(settings.sectionTemplates).find((k) => k.toLowerCase() === sec.name.toLowerCase());
        if (key) sec.content = settings.sectionTemplates[key];
      }
    }
    setSections(newSections);
    setCollapsedMap({});
  }, [settings]);

  const downloadClaudeMd = useCallback(() => {
    const md = assembleMd(sections);
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "CLAUDE.md";
    a.click();
    URL.revokeObjectURL(url);
  }, [sections]);

  // ── Skill helpers ────────────────────────────────────────────────────────────
  const addSkillToSection = useCallback(
    (skill: Skill) => {
      const skillPath = settings?.sourcePaths?.[skill.source] ?? "";
      const pathPart = skillPath ? ` at \`${skillPath}\`` : "";
      const lines: string[] = [];

      // Primary line
      lines.push(`- Consult skill \`${skill.name}\`${pathPart}.`);

      // Context triggers (how/when to invoke)
      const triggers = skill.context_triggers ?? [];
      if (triggers.length > 0) {
        lines.push(`  Triggers: ${triggers.join(" · ")}`);
      }

      // References
      const refs = skill.references ?? [];
      if (refs.length > 0) {
        lines.push(
          `  This skill has the following references, all of which can be found in the same directory as the skill:`
        );
        for (const ref of refs) {
          lines.push(`  -- ${ref.filename}`);
        }
      }

      // Depends-on — resolve each dep (id, or pre-migration name) to its skill for the description
      const deps = skill.depends_on ?? [];
      if (deps.length > 0) {
        lines.push(
          `  This skill depends on these other skills as relational knowledge:`
        );
        for (const dep of deps) {
          const depSkill = resolveDependency(dep, skillsTable);
          const label = depSkill?.name ?? dep;
          const desc = depSkill?.description ?? depSkill?.summary ?? "";
          lines.push(desc ? `  -- \`${label}\` — ${desc}` : `  -- \`${label}\``);
        }
      }

      const block = lines.join("\n");
      setSections((prev) => {
        const tasksIdx = prev.findIndex((s) => s.name.toLowerCase() === "tasks");
        if (tasksIdx >= 0) {
          const existing = prev[tasksIdx];
          const newContent = existing.content ? `${existing.content}\n${block}` : block;
          return prev.map((s, i) => (i === tasksIdx ? { ...s, content: newContent } : s));
        }
        return [...prev, { id: uid(), name: "Tasks", content: block }];
      });
    },
    [settings, skillsTable]
  );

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
        setSkillsLoaded(true);
      }
      const config: EnrichConfig = {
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

  useEffect(() => {
    if (!settings?.autoRecommend || !anthropicKey) return;
    const tasksSection = sections.find((s) => s.name.toLowerCase() === "tasks");
    if (!tasksSection?.content?.trim()) return;
    if (autoRecommendTimer.current) clearTimeout(autoRecommendTimer.current);
    autoRecommendTimer.current = setTimeout(() => { handleRecommend(); }, 2000);
    return () => { if (autoRecommendTimer.current) clearTimeout(autoRecommendTimer.current); };
  }, [sections, settings?.autoRecommend, anthropicKey, handleRecommend]);

  // ── Derived metadata ─────────────────────────────────────────────────────────
  const totalTokens = useMemo(
    () => sections.reduce((sum, s) => sum + approximateTokens(s.content) + (s.name ? 4 : 0), 0),
    [sections]
  );

  const referencedIds = useMemo(() => {
    if (skillsTable.length === 0) return [] as string[];
    const { skill_ids } = extractSkillIdsFromSections(sections, skillsTable);
    return [...new Set(skill_ids)];
  }, [sections, skillsTable]);
  const referencedSkillsCount = referencedIds.length;

  // Feature 1: skills related (via the topology graph) to what's already referenced.
  const relatedSuggestions = useMemo(
    () => suggestRelatedSkills(referencedIds, graphEdges, skillsTable),
    [referencedIds, graphEdges, skillsTable]
  );
  // Feature 2: catalog dependencies of referenced skills that aren't referenced yet.
  const missingDeps = useMemo(
    () => findMissingDependencies(referencedIds, skillsTable),
    [referencedIds, skillsTable]
  );

  const versionLabel = useMemo(() => {
    if (history.length === 0) return null;
    const matched = history.findIndex((h) => h.name === promptName.trim());
    if (matched >= 0) return `v${history.length - matched}`;
    return `v${history.length + 1}`;
  }, [history, promptName]);

  const autosaveText = useMemo(() => {
    if (autosaveStatus === "saving") return "Autosaving…";
    if (autosaveStatus === "error") return "Autosave failed";
    if (autosaveStatus === "saved" && autosaveAt) return `Edits autosaved · ${formatRelativeTime(autosaveAt)}`;
    return "Edits autosaved";
  }, [autosaveStatus, autosaveAt]);

  const toggleVisibility = useCallback(async () => {
    if (promptsIsPublic === null) return;
    const next = !promptsIsPublic;
    try {
      await setPromptsVisibility(next);
      setPromptsIsPublic(next);
    } catch (e) {
      console.error("[SystemPrompt] setPromptsVisibility:", e);
    }
  }, [promptsIsPublic]);

  const toggleSelectSkill = (id: string) => {
    setSelectedSkillIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const addSelectedSkills = () => {
    const toAdd = skillsTable.filter((s) => selectedSkillIds.has(s.id));
    for (const skill of toAdd) addSkillToSection(skill);
    setSelectedSkillIds(new Set());
  };

  // ── Render ───────────────────────────────────────────────────────────────────
  const visibilityIsPrivate = promptsIsPublic === false;
  const previewMd = useMemo(() => assembleMd(sections), [sections]);

  return (
    <div style={{ background: "var(--bg)", color: "var(--fg)", minHeight: "100%", display: "flex", flexDirection: "column" }}>
      {/* ── Page header ─────────────────────────────────────────────────────── */}
      <div
        style={{
          padding: "28px 36px 18px",
          display: "flex",
          alignItems: "flex-end",
          gap: 24,
          borderBottom: "1px solid var(--border-soft)",
          flexWrap: "wrap",
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--fg-3)", marginBottom: 10 }}>
            <span>System Prompt</span>
            <span style={{ width: 4, height: 4, borderRadius: "50%", background: "var(--fg-mute)" }} />
            <span style={{ color: "var(--fg-2)" }}>{promptName.trim() || "Untitled"}</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            <input
              value={promptName}
              onChange={(e) => setPromptName(e.target.value)}
              placeholder="Untitled prompt"
              style={{
                background: "transparent",
                border: "none",
                outline: "none",
                color: "var(--fg)",
                fontSize: 30,
                fontWeight: 600,
                letterSpacing: "-0.015em",
                padding: 0,
                minWidth: 240,
                maxWidth: 640,
              }}
            />
            {versionLabel && (
              <span style={{ color: "var(--fg-3)", fontWeight: 400, fontSize: 22, fontFamily: "IBM Plex Mono, ui-monospace, monospace" }}>
                {versionLabel}
              </span>
            )}
            {promptsIsPublic !== null && (
              <button
                type="button"
                onClick={toggleVisibility}
                title={visibilityIsPrivate ? "Private — click to share" : "Shared — click to make private"}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 11,
                  padding: "4px 10px",
                  borderRadius: 999,
                  background: visibilityIsPrivate ? "rgba(115, 190, 40, 0.12)" : "rgba(20, 150, 255, 0.12)",
                  color: visibilityIsPrivate ? "var(--dt-green)" : "var(--dt-blue-soft)",
                  border: `1px solid ${visibilityIsPrivate ? "rgba(115, 190, 40, 0.3)" : "rgba(20, 150, 255, 0.3)"}`,
                  textTransform: "uppercase",
                  letterSpacing: "0.1em",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {visibilityIsPrivate ? IcLock : IcShare}
                {visibilityIsPrivate ? "Private" : "Shared"}
              </button>
            )}
          </div>
          <div
            style={{
              display: "flex",
              gap: 18,
              fontSize: 12,
              color: "var(--fg-3)",
              marginTop: 8,
              alignItems: "center",
              fontFamily: "IBM Plex Mono, ui-monospace, monospace",
              flexWrap: "wrap",
            }}
          >
            <span>{sections.length} sections</span>
            <span style={{ color: "var(--fg-mute)" }}>·</span>
            <span
              style={{ color: totalTokens >= 10000 ? "var(--danger)" : totalTokens >= 6000 ? "var(--warn)" : undefined }}
              title="Approximate token cost of the assembled CLAUDE.md — the whole prompt (skills you reference are inlined as text) counts against every turn's context budget."
            >
              {totalTokens.toLocaleString()} tokens
            </span>
            <span
              title={`${Math.round((totalTokens / TOKEN_BUDGET) * 100)}% of a ${TOKEN_BUDGET.toLocaleString()}-token soft budget`}
              style={{ display: "inline-flex", width: 72, height: 6, borderRadius: 3, background: "var(--bg-2)", overflow: "hidden", alignSelf: "center" }}
            >
              <span
                style={{
                  width: `${Math.min(100, (totalTokens / TOKEN_BUDGET) * 100)}%`,
                  background: totalTokens >= 10000 ? "var(--danger)" : totalTokens >= 6000 ? "var(--warn)" : "var(--dt-green)",
                }}
              />
            </span>
            <span style={{ color: "var(--fg-mute)" }}>·</span>
            <span>{referencedSkillsCount} skills referenced</span>
            <span style={{ color: "var(--fg-mute)" }}>·</span>
            <span
              style={{
                color: autosaveStatus === "error" ? "var(--danger)" : "var(--dt-green)",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              {autosaveStatus === "saving" ? null : IcCheck}
              {autosaveText}
            </span>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button
            type="button"
            onClick={handleRecommend}
            disabled={recommendLoading || !anthropicKey}
            title={anthropicKey ? "Recommend skills based on the Tasks section" : "Configure Anthropic API key in Settings first"}
            style={{
              ...btnGhost,
              opacity: recommendLoading || !anthropicKey ? 0.5 : 1,
              cursor: recommendLoading || !anthropicKey ? "not-allowed" : "pointer",
            }}
          >
            {IcSparkle} {recommendLoading ? "Analyzing…" : "Make recommendation"}
          </button>
          <button type="button" onClick={downloadClaudeMd} style={btnGhost}>
            {IcDown} Download
          </button>
          <button type="button" onClick={saveToHistory} disabled={saving} style={{ ...btnPrimary, opacity: saving ? 0.6 : 1 }}>
            {IcSave} {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>

      {/* ── Secondary toolbar ──────────────────────────────────────────────── */}
      <div
        style={{
          padding: "10px 36px",
          display: "flex",
          alignItems: "center",
          gap: 16,
          borderBottom: "1px solid var(--border-soft)",
          background: "rgba(19, 24, 38, 0.5)",
          fontSize: 12,
          color: "var(--fg-3)",
          flexWrap: "wrap",
        }}
      >
        <button type="button" onClick={loadStarter} style={subLinkAccent}>
          {IcUp} Load starter
        </button>
        <button type="button" onClick={() => setHistoryOpen(true)} style={subLinkAccent}>
          {IcHistory} History ({history.length})
        </button>
        <span style={{ width: 1, height: 18, background: "var(--border)" }} />
        <button
          type="button"
          onClick={() => { setSkillsOpen(true); void ensureSkillsLoaded(); }}
          style={subLink}
        >
          {IcLink} View {referencedSkillsCount > 0 ? referencedSkillsCount : "all"} skills
        </button>
        <button
          type="button"
          onClick={() => setPreviewOpen(true)}
          style={subLink}
        >
          Preview CLAUDE.md
        </button>
        <span
          style={{
            marginLeft: "auto",
            fontSize: 11,
            color: autosaveStatus === "error" ? "var(--danger)" : "var(--fg-mute)",
            fontFamily: "IBM Plex Mono, ui-monospace, monospace",
          }}
        >
          {autosaveText}
        </span>
      </div>

      {/* ── Recommendations strip ──────────────────────────────────────────── */}
      {(recommendations.length > 0 || recommendError) && (
        <div
          style={{
            padding: "12px 36px",
            borderBottom: "1px solid var(--border-soft)",
            background: "rgba(139, 71, 199, 0.06)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: recommendError ? 0 : 8 }}>
            <span style={{ color: "var(--dt-purple-soft)", fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" }}>
              AI Recommendations
            </span>
            {recommendations.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const toAdd = skillsTable.filter((s) => recommendations.some((r) => r.skillId === s.id));
                  for (const sk of toAdd) addSkillToSection(sk);
                  setRecommendations([]);
                }}
                style={{
                  background: "rgba(139, 71, 199, 0.15)",
                  border: "1px solid var(--dt-purple-soft)",
                  color: "var(--dt-purple-soft)",
                  borderRadius: 4,
                  padding: "2px 10px",
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Add all
              </button>
            )}
            <button
              type="button"
              onClick={() => { setRecommendations([]); setRecommendError(null); }}
              style={{ marginLeft: "auto", background: "transparent", border: "none", color: "var(--fg-3)", cursor: "pointer", fontSize: 12 }}
            >
              ✕ Dismiss
            </button>
          </div>
          {recommendError && (
            <div style={{ fontSize: 12, color: "var(--danger)" }}>{recommendError}</div>
          )}
          {recommendations.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {recommendations.map((rec, i) => {
                const skill = skillsTable.find((s) => s.id === rec.skillId);
                return (
                  <div
                    key={rec.skillId}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 10,
                      padding: "6px 0",
                      borderTop: i === 0 ? "none" : "1px solid var(--border-soft)",
                    }}
                  >
                    <span
                      style={{
                        background: "var(--dt-purple-soft)",
                        color: "#0B0F1A",
                        borderRadius: 3,
                        padding: "1px 6px",
                        fontSize: 10,
                        fontWeight: 700,
                        minWidth: 20,
                        textAlign: "center",
                        flexShrink: 0,
                        marginTop: 2,
                        fontFamily: "IBM Plex Mono, ui-monospace, monospace",
                      }}
                    >
                      {i + 1}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Link to={`/skills/${rec.skillId}`} style={{ color: "var(--dt-blue-soft)", textDecoration: "none", fontWeight: 600, fontSize: 12 }}>
                        {rec.skillName}
                      </Link>
                      <div style={{ color: "var(--fg-3)", fontSize: 11, marginTop: 2 }}>{rec.reason}</div>
                    </div>
                    {skill && (
                      <button
                        type="button"
                        onClick={() => {
                          addSkillToSection(skill);
                          setRecommendations((prev) => prev.filter((r) => r.skillId !== rec.skillId));
                        }}
                        style={{
                          background: "rgba(20, 150, 255, 0.12)",
                          border: "1px solid var(--dt-blue)",
                          color: "var(--dt-blue)",
                          borderRadius: 4,
                          padding: "2px 8px",
                          fontSize: 11,
                          fontWeight: 600,
                          cursor: "pointer",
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
        </div>
      )}

      {/* ── Missing-dependency check (feature 2) ───────────────────────────── */}
      {missingDeps.length > 0 && (
        <div
          style={{
            padding: "12px 36px",
            borderBottom: "1px solid var(--border-soft)",
            background: "rgba(255, 159, 64, 0.07)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <span style={{ color: "var(--warn)", fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" }}>
              Missing dependencies ({missingDeps.length})
            </span>
            <span style={{ color: "var(--fg-3)", fontSize: 11 }}>
              Referenced skills depend on these, but they aren't in the prompt.
            </span>
            <button
              type="button"
              onClick={() => { for (const d of missingDeps) addSkillToSection(d.missing); }}
              style={{
                marginLeft: "auto",
                background: "rgba(255, 159, 64, 0.15)",
                border: "1px solid var(--warn)",
                color: "var(--warn)",
                borderRadius: 4,
                padding: "2px 10px",
                fontSize: 11,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Add all
            </button>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {missingDeps.map((d) => (
              <div key={d.missing.id} style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Link to={`/skills/${d.missing.id}`} style={{ color: "var(--dt-blue-soft)", textDecoration: "none", fontWeight: 600, fontSize: 12 }}>
                    {d.missing.name}
                  </Link>
                  <div style={{ color: "var(--fg-3)", fontSize: 11, marginTop: 2 }}>
                    Required by {d.requiredBy.map((s) => s.name).join(", ")}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => addSkillToSection(d.missing)}
                  style={{
                    background: "rgba(20, 150, 255, 0.12)",
                    border: "1px solid var(--dt-blue)",
                    color: "var(--dt-blue)",
                    borderRadius: 4,
                    padding: "2px 8px",
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  + Add
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Related-skill suggestions (feature 1) ──────────────────────────── */}
      {relatedSuggestions.length > 0 && !suggestionsDismissed && (
        <div
          style={{
            padding: "12px 36px",
            borderBottom: "1px solid var(--border-soft)",
            background: "rgba(20, 150, 255, 0.05)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <span style={{ color: "var(--dt-blue)", fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" }}>
              Skills often used together ({relatedSuggestions.length})
            </span>
            <span style={{ color: "var(--fg-3)", fontSize: 11 }}>
              Based on your topology graph — related to skills already referenced.
            </span>
            <button
              type="button"
              onClick={() => setSuggestionsDismissed(true)}
              style={{ marginLeft: "auto", background: "transparent", border: "none", color: "var(--fg-3)", cursor: "pointer", fontSize: 12 }}
            >
              ✕ Dismiss
            </button>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {relatedSuggestions.map((sug) => (
              <div key={sug.skill.id} style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Link to={`/skills/${sug.skill.id}`} style={{ color: "var(--dt-blue-soft)", textDecoration: "none", fontWeight: 600, fontSize: 12 }}>
                    {sug.skill.name}
                  </Link>
                  <div style={{ color: "var(--fg-3)", fontSize: 11, marginTop: 2 }}>{sug.reason}</div>
                </div>
                <button
                  type="button"
                  onClick={() => addSkillToSection(sug.skill)}
                  style={{
                    background: "rgba(20, 150, 255, 0.12)",
                    border: "1px solid var(--dt-blue)",
                    color: "var(--dt-blue)",
                    borderRadius: 4,
                    padding: "2px 8px",
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  + Add
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div style={{ padding: "10px 36px", background: "rgba(229, 72, 77, 0.08)", color: "var(--danger)", fontSize: 12 }}>
          {error}
        </div>
      )}

      {/* ── Body: outline | editor ─────────────────────────────────────────── */}
      <div style={{ display: "grid", gridTemplateColumns: "260px 1fr", flex: 1, minHeight: 0 }}>
        <OutlineRail
          sections={sections}
          activeId={activeSectionId}
          draggedId={draggedId}
          dropTargetId={dropTargetId}
          dropPosition={dropPosition}
          onJump={(id) => {
            setActiveSectionId(id);
            sectionRefs.current.get(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
          onAddSection={addSection}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        />

        <div style={{ padding: "24px 36px 48px", display: "flex", flexDirection: "column", gap: 14, overflowY: "auto" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 16, marginBottom: 4 }}>
            <h2 style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>Sections</h2>
            <span style={{ fontSize: 12, color: "var(--fg-3)" }}>Drag in the outline to reorder.</span>
            <div style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
              <button
                type="button"
                onClick={() => setCollapsedMap(Object.fromEntries(sections.map((s) => [s.id, true])))}
                style={{ padding: "6px 10px", borderRadius: 6, color: "var(--fg-3)", fontSize: 12, cursor: "pointer", background: "transparent", border: "none" }}
              >
                Collapse all
              </button>
              <button
                type="button"
                onClick={() => setCollapsedMap({})}
                style={{ padding: "6px 10px", borderRadius: 6, color: "var(--fg-3)", fontSize: 12, cursor: "pointer", background: "transparent", border: "none" }}
              >
                Expand all
              </button>
            </div>
          </div>

          {sections.length === 1 && !sections[0].content.trim() && history.length === 0 && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 16,
                padding: "16px 18px",
                borderRadius: 10,
                border: "1px solid var(--border)",
                background: "rgba(111, 45, 168, 0.08)",
              }}
            >
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--fg)" }}>Starting from scratch?</div>
                <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: 2 }}>
                  Load a starter template with common sections — goal, guardrails, tasks, and more.
                </div>
              </div>
              <button type="button" onClick={loadStarter} style={btnPrimary}>
                {IcUp} Load starter
              </button>
            </div>
          )}

          {sections.map((section, index) => (
            <SectionCard
              key={section.id}
              section={section}
              index={index}
              active={activeSectionId === section.id}
              collapsed={!!collapsedMap[section.id]}
              persisted={persistFlagged.has(section.id)}
              isDragging={draggedId === section.id}
              dropIndicator={dropTargetId === section.id ? dropPosition : null}
              onChange={updateSection}
              onJumpHere={() => setActiveSectionId(section.id)}
              onToggleCollapsed={() => toggleCollapsed(section.id)}
              onInsertAbove={() => insertSectionAt(index)}
              onInsertBelow={() => insertSectionAt(index + 1)}
              onDuplicate={() => duplicateSection(section.id)}
              onTogglePersist={() => togglePersist(section)}
              onRemove={() => removeSection(section.id)}
              onDragStart={handleDragStart(section.id)}
              onDragEnd={handleDragEnd}
              onDragOver={handleDragOver(section.id)}
              onDragLeave={handleDragLeave(section.id)}
              onDrop={handleDrop(section.id)}
              sectionRef={setSectionRef(section.id)}
            />
          ))}
        </div>
      </div>

      {/* ── History slide-over ─────────────────────────────────────────────── */}
      <SlideOver open={historyOpen} onClose={() => setHistoryOpen(false)} title={`Prompt History (${history.length})`}>
        {loadingHistory ? (
          <ProgressBar aria-label="Loading history…" />
        ) : history.length === 0 ? (
          <div style={{ color: "var(--fg-3)", fontSize: 13 }}>No saved prompts yet.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {history.map((entry, idx) => {
              // Previous version = the next older entry with the same name.
              const previous = history.slice(idx + 1).find((h) => h.name === entry.name) ?? null;
              return (
              <div
                key={entry.id}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                  padding: 12,
                  background: "var(--bg)",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 600 }}>{entry.name}</div>
                <div style={{ fontSize: 11, color: "var(--fg-3)", fontFamily: "IBM Plex Mono, ui-monospace, monospace" }}>
                  {new Date(entry.createdAt).toLocaleString()} · {entry.sections.length} section{entry.sections.length !== 1 ? "s" : ""}
                </div>
                <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                  <button type="button" onClick={() => loadFromHistory(entry)} style={{ ...btnGhost, padding: "5px 10px", fontSize: 11 }}>
                    Load
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiffPair({ current: entry, previous: previous! })}
                    disabled={!previous}
                    title={previous ? "Compare against the previous saved version" : "No earlier version of this prompt to compare"}
                    style={{ ...btnGhost, padding: "5px 10px", fontSize: 11, opacity: previous ? 1 : 0.4, cursor: previous ? "pointer" : "not-allowed" }}
                  >
                    Diff
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteFromHistory(entry.id)}
                    style={{ ...btnGhost, padding: "5px 10px", fontSize: 11, color: "var(--danger)", borderColor: "rgba(229,72,77,0.4)" }}
                  >
                    Delete
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        )}
      </SlideOver>

      {/* ── Skills slide-over ──────────────────────────────────────────────── */}
      <SlideOver open={skillsOpen} onClose={() => setSkillsOpen(false)} title="Skills reference" width={620}>
        {skillsLoading ? (
          <ProgressBar aria-label="Loading skills…" />
        ) : skillsTable.length === 0 ? (
          <div style={{ color: "var(--fg-3)", fontSize: 13 }}>No skills uploaded yet.</div>
        ) : (() => {
          const sources = Array.from(new Set(skillsTable.map((s) => s.source))).sort();
          const categories = Array.from(new Set(skillsTable.map((s) => s.category ?? "General"))).sort();
          const filtered = skillsTable.filter((s) => {
            if (tableFilterSource !== "all" && s.source !== tableFilterSource) return false;
            if (tableFilterCategory !== "all" && (s.category ?? "General") !== tableFilterCategory) return false;
            if (tableSearch) {
              const needle = tableSearch.toLowerCase();
              const hay = `${s.name} ${s.description} ${(s.context_triggers ?? []).join(" ")} ${s.category ?? ""}`.toLowerCase();
              if (!hay.includes(needle)) return false;
            }
            return true;
          });
          const inputStyle: React.CSSProperties = {
            background: "var(--bg)",
            border: "1px solid var(--border)",
            borderRadius: 6,
            color: "var(--fg)",
            padding: "5px 9px",
            fontSize: 12,
            height: 30,
            colorScheme: "dark",
          };
          const optStyle: React.CSSProperties = { background: "#0c1220", color: "#fff" };
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <select value={tableFilterSource} onChange={(e) => setTableFilterSource(e.target.value)} style={inputStyle}>
                  <option value="all" style={optStyle}>All sources</option>
                  {sources.map((s) => <option key={s} value={s} style={optStyle}>{s}</option>)}
                </select>
                <select value={tableFilterCategory} onChange={(e) => setTableFilterCategory(e.target.value)} style={inputStyle}>
                  <option value="all" style={optStyle}>All categories</option>
                  {categories.map((c) => <option key={c} value={c} style={optStyle}>{c}</option>)}
                </select>
                <div style={{ ...inputStyle, display: "inline-flex", alignItems: "center", gap: 6, flex: 1, minWidth: 140 }}>
                  <span style={{ color: "var(--fg-3)", display: "flex" }}>{IcSearch}</span>
                  <input
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder="Search skills…"
                    style={{ background: "transparent", border: "none", outline: "none", color: "var(--fg)", fontSize: 12, flex: 1 }}
                  />
                </div>
              </div>

              {selectedSkillIds.size > 0 && (
                <button
                  type="button"
                  onClick={addSelectedSkills}
                  style={{
                    alignSelf: "flex-start",
                    background: "rgba(20, 150, 255, 0.12)",
                    border: "1px solid var(--dt-blue)",
                    color: "var(--dt-blue)",
                    borderRadius: 6,
                    padding: "5px 12px",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  + Add selected ({selectedSkillIds.size})
                </button>
              )}

              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {filtered.map((s) => (
                  <label
                    key={s.id}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 10,
                      padding: 10,
                      background: "var(--bg)",
                      border: "1px solid var(--border)",
                      borderRadius: 8,
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={selectedSkillIds.has(s.id)}
                      onChange={() => toggleSelectSkill(s.id)}
                      style={{ accentColor: "var(--dt-blue)", marginTop: 3 }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Link to={`/skills/${s.id}`} style={{ color: "var(--dt-blue-soft)", textDecoration: "none", fontWeight: 600, fontSize: 13 }}>
                        {s.name}
                      </Link>
                      <div style={{ fontSize: 11, color: "var(--fg-3)", marginTop: 2 }}>{s.category ?? "General"} · {s.source}</div>
                      {(s.context_triggers?.length ?? 0) > 0 && (
                        <div style={{ fontSize: 11, color: "var(--fg-2)", marginTop: 4, lineHeight: 1.45 }}>
                          {(s.context_triggers ?? []).slice(0, 4).join(" · ")}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => { e.preventDefault(); addSkillToSection(s); }}
                      style={{ ...btnGhost, padding: "4px 9px", fontSize: 11 }}
                    >
                      + Add
                    </button>
                  </label>
                ))}
              </div>
            </div>
          );
        })()}
      </SlideOver>

      {/* ── Preview slide-over ─────────────────────────────────────────────── */}
      <SlideOver open={previewOpen} onClose={() => setPreviewOpen(false)} title="CLAUDE.md preview" width={680}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              onClick={() => setPreviewMode("rendered")}
              style={{
                ...btnGhost,
                background: previewMode === "rendered" ? "var(--hover)" : "transparent",
                color: previewMode === "rendered" ? "var(--fg)" : "var(--fg-3)",
                padding: "5px 10px",
                fontSize: 11,
              }}
            >
              Rendered
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode("raw")}
              style={{
                ...btnGhost,
                background: previewMode === "raw" ? "var(--hover)" : "transparent",
                color: previewMode === "raw" ? "var(--fg)" : "var(--fg-3)",
                padding: "5px 10px",
                fontSize: 11,
              }}
            >
              Raw
            </button>
          </div>
          {previewMode === "rendered" ? (
            <div style={{ background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 8, padding: 16, color: "var(--fg)" }}>
              <Markdown>{previewMd}</Markdown>
            </div>
          ) : (
            <pre
              style={{
                fontFamily: "IBM Plex Mono, ui-monospace, monospace",
                fontSize: 12,
                color: "var(--fg)",
                whiteSpace: "pre-wrap",
                margin: 0,
                background: "var(--bg)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                padding: 16,
              }}
            >
              {previewMd}
            </pre>
          )}
        </div>
      </SlideOver>

      {diffPair && (
        <PromptDiffModal current={diffPair.current} previous={diffPair.previous} onClose={() => setDiffPair(null)} />
      )}
    </div>
  );
};
