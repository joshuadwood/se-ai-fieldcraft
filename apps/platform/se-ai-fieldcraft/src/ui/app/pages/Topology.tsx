import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import cytoscape, { Core, ElementDefinition, EventObject, NodeSingular } from "cytoscape";
// eslint-disable-next-line @typescript-eslint/no-var-requires
const fcose = require("cytoscape-fcose");
import {
  listSkills,
  loadPrompts,
  loadSettings,
  loadGraphEdges,
  saveGraphEdges,
  loadGraphClusters,
  saveGraphClusters,
  renameCluster,
  saveCooccurrenceMatrix,
  loadGraphCentrality,
  saveGraphCentrality,
  backfillUsageFromHistory,
  loadUsageEvents,
  type Skill,
  type StoredGraphEdge,
  type StoredCluster,
  type StoredCentrality,
  type CentralityScore,
} from "../../lib/storage";
import { keystoneSkills } from "../../lib/graphCentrality";
import { detectCycles } from "../../lib/depGraph";
import {
  buildCooccurrenceMatrix,
  computePMI,
  buildEdgeTable,
  detectClusters,
} from "../../lib/graphCompute";

cytoscape.use(fcose);

// ── Color discipline (design tokens) ──────────────────────────────────────────
// Edge type → permanent color map. NEVER paint edges by category or PMI gradient.
const EDGE_COLOR: Record<string, string> = {
  co_occurs_with: "#1496FF", // blue
  depends_on: "#8B47C7",     // purple-soft
  references: "#73BE28",     // green
};
const EDGE_DASH: Record<string, number[]> = {
  co_occurs_with: [6, 5],
  depends_on: [3, 6],
  references: [3, 6],
};
const EDGE_LABEL: Record<string, string> = {
  co_occurs_with: "Co-occurs",
  depends_on: "Depends",
  references: "Refs",
};

// Skill category accent system (drives the 3px left rail + the chip pill)
const CATEGORY_ACCENT: Record<string, string> = {
  observability: "#1496FF",     // blue
  "ai/ml": "#8B47C7",
  ai_ml: "#8B47C7",
  ai: "#8B47C7",
  ml: "#8B47C7",
  infrastructure: "#BEDF2A",     // lime
  ingest: "#73BE28",             // green
  "ux/frontend": "#E0A800",
  ux: "#E0A800",
  frontend: "#E0A800",
  security: "#E5484D",
};
const FG_2 = "#B5BDD1";
function categoryAccent(cat?: string): string {
  if (!cat) return FG_2;
  return CATEGORY_ACCENT[cat.toLowerCase().trim()] ?? FG_2;
}

const PMI_TOOLTIP =
  "Pointwise Mutual Information (normalized 0–1): higher = stronger co-occurrence relationship.";

const NODE_W = 220;
const NODE_H = 90;
const POSITIONS_KEY = "fieldcraft:topology:positions:v2";

function relativeTime(iso?: string): string {
  if (!iso) return "—";
  const dt = Date.parse(iso);
  if (Number.isNaN(dt)) return "—";
  const sec = Math.floor((Date.now() - dt) / 1000);
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

// ── Chip / pill primitives ────────────────────────────────────────────────────
function catChipStyle(color: string): React.CSSProperties {
  // chip pattern: 12% bg, 30% border, full color text, uppercase
  // color is hex; build rgba via inline conversion
  const r = parseInt(color.slice(1, 3), 16);
  const g = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    fontSize: 9,
    padding: "2px 7px",
    borderRadius: 999,
    background: `rgba(${r}, ${g}, ${b}, 0.12)`,
    color: color,
    border: `1px solid rgba(${r}, ${g}, ${b}, 0.3)`,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    fontWeight: 600,
    whiteSpace: "nowrap",
  };
}
const srcChipStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  fontSize: 9,
  padding: "2px 7px",
  borderRadius: 999,
  background: "var(--bg-2)",
  color: "var(--fg-3)",
  border: "1px solid var(--border)",
  fontWeight: 500,
  whiteSpace: "nowrap",
};

// ── Skill node card (HTML overlay) ────────────────────────────────────────────
interface NodeCardProps {
  skill: Skill;
  pmi: number;
  selected: boolean;
  focused: boolean;
  dimmed: boolean;
  highlighted?: boolean;
  onFocusToggle: (id: string) => void;
}
const NodeCard = React.memo(function NodeCard({
  skill,
  pmi,
  selected,
  focused,
  dimmed,
  highlighted,
  onFocusToggle,
}: NodeCardProps) {
  const accent = categoryAccent(skill.category);
  return (
    <div
      style={{
        position: "relative",
        width: NODE_W,
        minHeight: NODE_H,
        background: "var(--bg-1)",
        border: selected
          ? "1.5px solid var(--dt-purple)"
          : highlighted
          ? "1.5px solid var(--dt-lime)"
          : "1px solid var(--border)",
        borderRadius: 10,
        padding: "12px 14px 10px 18px",
        color: "var(--fg)",
        boxShadow: selected
          ? "0 0 0 6px rgba(111, 45, 168, 0.18), 0 4px 14px rgba(0,0,0,0.5)"
          : highlighted
          ? "0 0 0 5px rgba(190, 223, 42, 0.18), 0 4px 14px rgba(0,0,0,0.5)"
          : "0 4px 14px rgba(0, 0, 0, 0.45)",
        opacity: dimmed ? 0.25 : 1,
        transition: "opacity 140ms ease",
        cursor: "grab",
        boxSizing: "border-box",
        userSelect: "none",
      }}
    >
      {/* Left accent rail (3px, category color) */}
      <span
        aria-hidden
        style={{
          position: "absolute",
          left: 4,
          top: 12,
          bottom: 12,
          width: 3,
          background: accent,
          borderRadius: 2,
        }}
      />
      {/* Focus toggle (eye) */}
      <button
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onFocusToggle(skill.id);
        }}
        title={focused ? "Unfocus — show all skills" : "Focus — show only direct neighbors"}
        style={{
          position: "absolute",
          top: 6,
          right: 6,
          background: focused ? "rgba(111, 45, 168, 0.22)" : "transparent",
          border: "none",
          cursor: "pointer",
          fontSize: 10,
          color: focused ? "var(--dt-purple-soft)" : "var(--fg-mute)",
          padding: "2px 4px",
          borderRadius: 4,
          lineHeight: 1,
          pointerEvents: "auto",
        }}
      >
        👁
      </button>

      {/* Head row */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10, paddingRight: 16 }}>
        <span
          style={{
            fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
            fontSize: 13,
            fontWeight: 600,
            color: "var(--fg)",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            flex: 1,
            minWidth: 0,
          }}
        >
          {skill.name}
        </span>
        <span style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", fontSize: 10, color: "var(--fg-mute)", flexShrink: 0 }}>
          v{skill.version ?? "1.0"}
        </span>
      </div>

      {/* Tag row */}
      <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
        {skill.category && <span style={catChipStyle(accent)}>{skill.category}</span>}
        <span style={srcChipStyle}>{skill.source}</span>
      </div>

      {/* Foot row */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginTop: 8,
          fontSize: 10,
          color: "var(--fg-3)",
          fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
        }}
      >
        <span>{skill.token_weight ? `${skill.token_weight.toLocaleString()} tok` : "—"}</span>
        <div style={{ flex: 1, height: 3, background: "var(--bg-2)", borderRadius: 2, position: "relative" }}>
          <span
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              height: "100%",
              width: `${Math.min(100, Math.round(pmi * 100))}%`,
              background: accent,
              borderRadius: 2,
            }}
          />
        </div>
        <span title={PMI_TOOLTIP} style={{ cursor: "help" }}>PMI {pmi.toFixed(2)}</span>
      </div>
    </div>
  );
});

// ── Ref node (external document) ──────────────────────────────────────────────
function RefCard({ refName, dimmed }: { refName: string; dimmed: boolean }) {
  return (
    <div
      style={{
        width: 160,
        minHeight: 52,
        background: "rgba(139, 71, 199, 0.10)",
        border: "1px dashed rgba(139, 71, 199, 0.5)",
        borderRadius: 8,
        padding: "8px 10px",
        textAlign: "center",
        color: "var(--dt-purple-soft)",
        opacity: dimmed ? 0.15 : 0.9,
        cursor: "grab",
        boxSizing: "border-box",
        userSelect: "none",
      }}
    >
      <div
        style={{
          fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
          fontSize: 10,
          fontWeight: 600,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {refName}
      </div>
      <div
        style={{
          fontSize: 8,
          marginTop: 3,
          letterSpacing: "0.12em",
          fontWeight: 700,
          color: "rgba(139, 71, 199, 0.7)",
        }}
      >
        REF
      </div>
    </div>
  );
}

// ── Facets panel (left) ───────────────────────────────────────────────────────
function FacetsPanel({
  skills,
  facetSkillIds,
  onSkillsChange,
  collapsed,
  onToggleCollapsed,
}: {
  skills: Skill[];
  facetSkillIds: Set<string> | null;
  onSkillsChange: (next: Set<string> | null) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}) {
  const allChecked = facetSkillIds === null;
  const isChecked = (id: string) => allChecked || facetSkillIds!.has(id);
  const toggle = (id: string) => {
    const next = allChecked ? new Set(skills.map((s) => s.id)) : new Set(facetSkillIds!);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSkillsChange(next);
  };
  const count = allChecked ? skills.length : facetSkillIds!.size;

  if (collapsed) {
    return (
      <aside
        style={{
          borderRight: "1px solid var(--border-soft)",
          background: "rgba(19, 24, 38, 0.45)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          minWidth: 0,
          overflow: "hidden",
          padding: "10px 0",
          gap: 12,
        }}
      >
        <button
          onClick={onToggleCollapsed}
          title={`Expand Skills (${count} / ${skills.length})`}
          aria-label="Expand Skills panel"
          style={{
            width: 26,
            height: 26,
            borderRadius: 6,
            border: "1px solid var(--border)",
            background: "transparent",
            color: "var(--fg-2)",
            display: "grid",
            placeItems: "center",
            cursor: "pointer",
          }}
        >
          <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </button>
        <div
          style={{
            writingMode: "vertical-rl",
            transform: "rotate(180deg)",
            fontSize: 11,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: "var(--fg-3)",
            fontWeight: 600,
            marginTop: 4,
          }}
        >
          Skills · {count} / {skills.length}
        </div>
      </aside>
    );
  }

  return (
    <aside
      style={{
        borderRight: "1px solid var(--border-soft)",
        background: "rgba(19, 24, 38, 0.45)",
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
        overflow: "hidden",
      }}
    >
      <div style={{ padding: "16px 18px 8px", display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--fg)" }}>Skills</span>
        <span style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", fontSize: 11, color: "var(--fg-mute)", marginLeft: "auto" }}>
          {count} / {skills.length}
        </span>
        <button
          onClick={onToggleCollapsed}
          title="Collapse Skills panel"
          aria-label="Collapse Skills panel"
          style={{
            width: 22,
            height: 22,
            borderRadius: 5,
            border: "1px solid var(--border)",
            background: "transparent",
            color: "var(--fg-3)",
            display: "grid",
            placeItems: "center",
            cursor: "pointer",
            marginLeft: 4,
          }}
        >
          <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
      </div>
      <div
        style={{
          padding: "10px 18px 6px",
          fontSize: 10,
          letterSpacing: "0.14em",
          textTransform: "uppercase",
          color: "var(--fg-mute)",
          fontWeight: 600,
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        On graph
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <button
            onClick={() => onSkillsChange(null)}
            style={facetLinkBtnStyle}
          >
            All
          </button>
          <span style={{ color: "var(--border)" }}>·</span>
          <button
            onClick={() => onSkillsChange(new Set())}
            style={facetLinkBtnStyle}
          >
            None
          </button>
        </div>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "0 8px 16px" }}>
        {skills.map((s) => {
          const checked = isChecked(s.id);
          return (
            <label
              key={s.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "6px 10px",
                borderRadius: 6,
                cursor: "pointer",
                background: checked ? "rgba(20, 150, 255, 0.06)" : "transparent",
              }}
            >
              <span
                aria-hidden
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 3,
                  background: checked ? "var(--dt-blue)" : "transparent",
                  border: `1px solid ${checked ? "var(--dt-blue)" : "var(--border)"}`,
                  display: "grid",
                  placeItems: "center",
                  color: "#fff",
                  fontSize: 9,
                  fontWeight: 700,
                  flexShrink: 0,
                }}
              >
                {checked ? "✓" : ""}
              </span>
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggle(s.id)}
                style={{ display: "none" }}
              />
              <span
                style={{
                  fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
                  fontSize: 12,
                  color: "var(--fg-2)",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  flex: 1,
                  minWidth: 0,
                }}
              >
                {s.name}
              </span>
            </label>
          );
        })}
      </div>
    </aside>
  );
}
const facetLinkBtnStyle: React.CSSProperties = {
  background: "transparent",
  border: "none",
  color: "var(--dt-blue-soft)",
  fontSize: 10,
  cursor: "pointer",
  padding: 0,
  fontWeight: 500,
  textTransform: "none",
  letterSpacing: 0,
};

// ── Inspector panel (right) ───────────────────────────────────────────────────
function Inspector({
  skill,
  edges,
  skills,
  persistCounts,
  usageCounts,
  centrality,
  totalPrompts,
  onFocus,
  onSeedPrompt,
}: {
  skill: Skill | null;
  edges: StoredGraphEdge[];
  skills: Skill[];
  persistCounts: Record<string, number>;
  usageCounts: Record<string, number>;
  centrality: Record<string, CentralityScore>;
  totalPrompts: number;
  onFocus: (id: string) => void;
  onSeedPrompt: (ids: string[]) => void;
}) {
  const skillById = useMemo(() => {
    const m = new Map<string, Skill>();
    for (const s of skills) m.set(s.id, s);
    return m;
  }, [skills]);

  if (!skill) {
    // Empty selection: global summary
    const topEdges = [...edges]
      .filter((e) => !e.target_id.startsWith("ref:"))
      .sort((a, b) => b.pmi_score - a.pmi_score)
      .slice(0, 5);
    const totalNodes = skills.length;
    const totalEdges = edges.filter((e) => !e.target_id.startsWith("ref:")).length;
    return (
      <aside style={inspectorStyle}>
        <div style={{ padding: "16px 18px 12px", borderBottom: "1px solid var(--border-soft)" }}>
          <div style={inspEyebrowStyle}>Overview</div>
          <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2, color: "var(--fg)" }}>Skill graph</div>
        </div>
        <div style={{ padding: "14px 18px", display: "flex", flexDirection: "column", gap: 16, overflowY: "auto", flex: 1 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <StatTile label="Nodes" value={String(totalNodes)} />
            <StatTile label="Edges" value={String(totalEdges)} />
          </div>
          {topEdges.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span style={inspSectionLabelStyle}>Top PMI edges</span>
              {topEdges.map((e, i) => (
                <div key={i} style={edgeRowStyle}>
                  <span
                    style={{
                      width: 14,
                      height: 2,
                      background: EDGE_COLOR[e.relationship_type] ?? "#888",
                      borderRadius: 1,
                      flexShrink: 0,
                    }}
                  />
                  <span style={edgeRowNameStyle}>
                    {skillById.get(e.source_id)?.name ?? e.source_id}
                    {" → "}
                    {skillById.get(e.target_id)?.name ?? e.target_id}
                  </span>
                  <span style={edgeRowPmiStyle}>{e.pmi_score.toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    );
  }

  const accent = categoryAccent(skill.category);
  const outgoing = edges
    .filter((e) => e.source_id === skill.id && e.pmi_score > 0)
    .sort((a, b) => b.pmi_score - a.pmi_score);
  const incoming = edges
    .filter((e) => e.target_id === skill.id && e.pmi_score > 0)
    .sort((a, b) => b.pmi_score - a.pmi_score);
  const persistRate = totalPrompts > 0 ? (persistCounts[skill.id] ?? 0) / totalPrompts : 0;
  const allMyEdges = edges.filter((e) => e.source_id === skill.id || e.target_id === skill.id);
  const avgPmi =
    allMyEdges.length > 0
      ? allMyEdges.reduce((s, e) => s + e.pmi_score, 0) / allMyEdges.length
      : 0;

  return (
    <aside style={inspectorStyle}>
      <div style={{ padding: "16px 18px 12px", borderBottom: "1px solid var(--border-soft)" }}>
        <div style={inspEyebrowStyle}>Selected skill</div>
        <div
          style={{
            fontSize: 15,
            fontWeight: 600,
            marginTop: 2,
            fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
            color: "var(--fg)",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
          title={skill.name}
        >
          {skill.name}
        </div>
        <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
          {skill.category && <span style={catChipStyle(accent)}>{skill.category}</span>}
          <span style={srcChipStyle}>{skill.source}</span>
          <span
            style={{
              ...srcChipStyle,
              color: "var(--dt-green)",
              borderColor: "rgba(115, 190, 40, 0.3)",
              background: "rgba(115, 190, 40, 0.10)",
            }}
          >
            v{skill.version ?? "1.0"}
          </span>
        </div>
      </div>
      <div style={{ padding: "14px 18px", display: "flex", flexDirection: "column", gap: 16, overflowY: "auto", flex: 1 }}>
        <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={inspSectionLabelStyle}>Metadata</span>
          <InspRow k="Tokens" v={skill.token_weight ? skill.token_weight.toLocaleString() : "—"} />
          <InspRow k="Avg PMI" v={avgPmi > 0 ? avgPmi.toFixed(2) : "—"} />
          <InspRow k="Keystone" v={centrality[skill.id] ? `${Math.round(centrality[skill.id].score * 100)}%` : "—"} />
          <InspRow k="Prompt uses" v={String(usageCounts[skill.id] ?? 0)} />
          <InspRow k="Edges" v={`${outgoing.length} out · ${incoming.length} in`} />
          <InspRow k="Persist" v={totalPrompts > 0 ? `${Math.round(persistRate * 100)}%` : "—"} />
          <InspRow k="Last ingest" v={relativeTime(skill.uploadedAt)} />
        </section>

        {outgoing.length > 0 && (
          <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span style={inspSectionLabelStyle}>Outgoing · {outgoing.length}</span>
            {outgoing.slice(0, 8).map((e, i) => (
              <div key={i} style={edgeRowStyle}>
                <span
                  style={{
                    width: 14,
                    height: 2,
                    background: EDGE_COLOR[e.relationship_type] ?? "#888",
                    borderRadius: 1,
                    flexShrink: 0,
                  }}
                />
                <span style={edgeRowNameStyle}>
                  {skillById.get(e.target_id)?.name ?? e.target_id.replace(/^ref:/, "")}
                </span>
                <span style={edgeRowPmiStyle}>{e.pmi_score.toFixed(2)}</span>
              </div>
            ))}
          </section>
        )}
        {incoming.length > 0 && (
          <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span style={inspSectionLabelStyle}>Incoming · {incoming.length}</span>
            {incoming.slice(0, 8).map((e, i) => (
              <div key={i} style={edgeRowStyle}>
                <span
                  style={{
                    width: 14,
                    height: 2,
                    background: EDGE_COLOR[e.relationship_type] ?? "#888",
                    borderRadius: 1,
                    flexShrink: 0,
                  }}
                />
                <span style={edgeRowNameStyle}>{skillById.get(e.source_id)?.name ?? e.source_id}</span>
                <span style={edgeRowPmiStyle}>{e.pmi_score.toFixed(2)}</span>
              </div>
            ))}
          </section>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: "auto" }}>
          <button onClick={() => onFocus(skill.id)} style={ghostBtnStyle}>
            Focus on this skill
          </button>
          <button onClick={() => onSeedPrompt([skill.id])} style={primaryBtnStyle}>
            Seed Prompt
          </button>
        </div>
      </div>
    </aside>
  );
}
const inspectorStyle: React.CSSProperties = {
  borderLeft: "1px solid var(--border-soft)",
  background: "rgba(19, 24, 38, 0.45)",
  display: "flex",
  flexDirection: "column",
  minWidth: 0,
  overflow: "hidden",
};
const inspEyebrowStyle: React.CSSProperties = {
  fontSize: 10,
  letterSpacing: "0.14em",
  textTransform: "uppercase",
  color: "var(--fg-mute)",
  fontWeight: 600,
};
const inspSectionLabelStyle: React.CSSProperties = {
  fontSize: 10,
  letterSpacing: "0.14em",
  textTransform: "uppercase",
  color: "var(--fg-mute)",
  fontWeight: 600,
};
const edgeRowStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  padding: "6px 8px",
  borderRadius: 6,
  background: "var(--bg-1)",
  fontSize: 11,
};
const edgeRowNameStyle: React.CSSProperties = {
  fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
  fontSize: 11,
  color: "var(--fg-2)",
  flex: 1,
  minWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};
const edgeRowPmiStyle: React.CSSProperties = {
  fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
  fontSize: 11,
  color: "var(--fg-mute)",
};
function InspRow({ k, v }: { k: string; v: string }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "90px 1fr", gap: 8, fontSize: 12, alignItems: "baseline" }}>
      <span style={{ color: "var(--fg-3)", fontSize: 11 }}>{k}</span>
      <span
        style={{
          color: "var(--fg)",
          fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
          fontSize: 12,
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {v}
      </span>
    </div>
  );
}
function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ background: "var(--bg-1)", border: "1px solid var(--border-soft)", borderRadius: 8, padding: "10px 12px" }}>
      <div style={{ fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--fg-mute)", fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 600, marginTop: 4, color: "var(--fg)", fontFamily: "'IBM Plex Mono', ui-monospace, monospace" }}>{value}</div>
    </div>
  );
}

// Shared button styles
const ghostBtnStyle: React.CSSProperties = {
  padding: "8px 14px",
  borderRadius: 8,
  border: "1px solid var(--border)",
  color: "var(--fg-2)",
  background: "var(--bg-1)",
  fontSize: 12,
  fontWeight: 500,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 7,
  justifyContent: "center",
};
const primaryBtnStyle: React.CSSProperties = {
  padding: "8px 14px",
  borderRadius: 8,
  border: "none",
  background: "var(--dt-purple)",
  color: "#fff",
  fontSize: 12,
  fontWeight: 600,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 7,
  justifyContent: "center",
};

// ── Topology canvas (cytoscape + HTML overlays) ───────────────────────────────
interface CanvasProps {
  skills: Skill[];
  graphEdges: StoredGraphEdge[];
  filterIds: Set<string>; // ids of skills currently on the graph
  pmiThreshold: number;
  edgeTypeFilter: Set<string>;
  selectedSkillId: string | null;
  focusedSkillId: string | null;
  highlightIds: Set<string> | null;
  onSelect: (id: string | null) => void;
  onFocusToggle: (id: string) => void;
}
function TopologyCanvas({
  skills,
  graphEdges,
  filterIds,
  pmiThreshold,
  edgeTypeFilter,
  selectedSkillId,
  focusedSkillId,
  highlightIds,
  onSelect,
  onFocusToggle,
}: CanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  const rafRef = useRef<number | null>(null);
  const dashOffsetRef = useRef(0);

  // Force overlay re-render via a tick (cytoscape doesn't tell React when pan/zoom changes)
  const [, setTick] = useState(0);
  const bump = useCallback(() => setTick((t) => (t + 1) % 1_000_000), []);

  // Compute visible elements
  const visibleSkillIds = useMemo(() => {
    const s = new Set<string>();
    for (const skill of skills) if (filterIds.has(skill.id)) s.add(skill.id);
    return s;
  }, [skills, filterIds]);

  const visibleEdges = useMemo(() => {
    return graphEdges.filter(
      (e) =>
        e.pmi_score >= pmiThreshold &&
        edgeTypeFilter.has(e.relationship_type) &&
        visibleSkillIds.has(e.source_id) &&
        (visibleSkillIds.has(e.target_id) || e.target_id.startsWith("ref:"))
    );
  }, [graphEdges, pmiThreshold, edgeTypeFilter, visibleSkillIds]);

  // Set of all ref nodes referenced by visible edges
  const visibleRefIds = useMemo(() => {
    const s = new Set<string>();
    for (const e of visibleEdges) if (e.target_id.startsWith("ref:")) s.add(e.target_id);
    return s;
  }, [visibleEdges]);

  const skillById = useMemo(() => {
    const m = new Map<string, Skill>();
    for (const s of skills) m.set(s.id, s);
    return m;
  }, [skills]);

  // Avg PMI per node (used by the foot-row bar)
  const avgPmiById = useMemo(() => {
    const m: Record<string, number[]> = {};
    for (const e of graphEdges) {
      (m[e.source_id] ??= []).push(e.pmi_score);
      (m[e.target_id] ??= []).push(e.pmi_score);
    }
    const r: Record<string, number> = {};
    for (const [id, arr] of Object.entries(m)) r[id] = arr.reduce((a, b) => a + b, 0) / arr.length;
    return r;
  }, [graphEdges]);

  // Focus-mode neighborhood
  const focusAdjacent = useMemo(() => {
    if (!focusedSkillId) return null;
    const s = new Set<string>([focusedSkillId]);
    for (const e of graphEdges) {
      if (e.source_id === focusedSkillId) s.add(e.target_id);
      if (e.target_id === focusedSkillId) s.add(e.source_id);
    }
    return s;
  }, [focusedSkillId, graphEdges]);

  // Build cytoscape elements (memo'd)
  const elementsKey = useMemo(
    () => `${[...visibleSkillIds].sort().join(",")}|${[...visibleRefIds].sort().join(",")}|${visibleEdges.length}`,
    [visibleSkillIds, visibleRefIds, visibleEdges.length]
  );

  // Initialize / rebuild cytoscape
  useEffect(() => {
    if (!containerRef.current) return;

    // Load saved positions
    let savedPos: Record<string, { x: number; y: number }> = {};
    try {
      savedPos = JSON.parse(localStorage.getItem(POSITIONS_KEY) ?? "{}");
    } catch {}

    const elements: ElementDefinition[] = [
      ...[...visibleSkillIds].map((id) => ({
        group: "nodes" as const,
        data: { id, kind: "skill" },
        position: savedPos[id],
      })),
      ...[...visibleRefIds].map((id) => ({
        group: "nodes" as const,
        data: { id, kind: "ref" },
        position: savedPos[id],
      })),
      ...visibleEdges.map((e, i) => ({
        group: "edges" as const,
        data: {
          id: `${e.source_id}->${e.target_id}:${e.relationship_type}:${i}`,
          source: e.source_id,
          target: e.target_id,
          type: e.relationship_type,
          pmi: e.pmi_score,
          color: EDGE_COLOR[e.relationship_type] ?? "#888",
          width: Math.min(2.4, 0.8 + e.pmi_score * 1.6),
          dash1: EDGE_DASH[e.relationship_type]?.[0] ?? 4,
          dash2: EDGE_DASH[e.relationship_type]?.[1] ?? 4,
          arrow: e.relationship_type === "co_occurs_with" ? "none" : "triangle",
        },
      })),
    ];

    const cy = cytoscape({
      container: containerRef.current,
      elements,
      wheelSensitivity: 0.2,
      minZoom: 0.25,
      maxZoom: 4,
      style: [
        {
          selector: "node",
          style: {
            "background-opacity": 0,
            "border-width": 0,
            width: NODE_W,
            height: NODE_H,
            shape: "round-rectangle",
            label: "",
          },
        },
        {
          selector: 'node[kind = "ref"]',
          style: {
            width: 160,
            height: 52,
          },
        },
        {
          selector: "edge",
          style: {
            "curve-style": "bezier",
            "line-color": "data(color)",
            "target-arrow-color": "data(color)",
            "target-arrow-shape": "data(arrow)" as any,
            width: "data(width)" as any,
            opacity: 0.85,
            "line-style": "dashed",
          } as any,
        },
      ],
      // Use preset positions only when EVERY visible node has a saved position
      // (otherwise refs land at 0,0 and pile up on each other).
      layout:
        [...visibleSkillIds, ...visibleRefIds].every((id) => savedPos[id]) &&
        Object.keys(savedPos).length > 0
          ? { name: "preset" }
          : ({
              name: "fcose",
              quality: "default",
              animate: false,
              randomize: true,
              nodeRepulsion: 5500,
              idealEdgeLength: 180,
              edgeElasticity: 0.45,
              gravity: 0.25,
              tile: false,
              packComponents: true,
            } as any),
    });

    // Apply per-edge dash-pattern manually (cytoscape style API requires this for arrays)
    cy.edges().forEach((edge) => {
      const d1 = edge.data("dash1") ?? 4;
      const d2 = edge.data("dash2") ?? 4;
      edge.style("line-dash-pattern", [d1, d2]);
    });

    cyRef.current = cy;

    // Sync overlays to cytoscape viewport. Listen only to user-driven events;
    // the marching-ant animation triggers `render` every frame, which we don't
    // want to react to since positions are unchanged.
    cy.on("pan zoom", () => bump());
    cy.on("position", "node", () => bump());
    cy.on("layoutstop", () => bump());

    // Selection wiring
    cy.on("tap", "node", (evt: EventObject) => {
      onSelect(evt.target.id());
    });
    cy.on("tap", (evt: EventObject) => {
      if (evt.target === cy) onSelect(null);
    });

    // Persist on drag-free
    let persistT: ReturnType<typeof setTimeout> | null = null;
    cy.on("dragfree", "node", () => {
      if (persistT) clearTimeout(persistT);
      persistT = setTimeout(() => {
        const positions: Record<string, { x: number; y: number }> = {};
        cy.nodes().forEach((n) => {
          const p = n.position();
          positions[n.id()] = { x: p.x, y: p.y };
        });
        try {
          const existing = JSON.parse(localStorage.getItem(POSITIONS_KEY) ?? "{}");
          localStorage.setItem(POSITIONS_KEY, JSON.stringify({ ...existing, ...positions }));
        } catch {}
      }, 250);
    });

    // Marching-ant animation via line-dash-offset
    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!prefersReduced) {
      const tick = () => {
        dashOffsetRef.current = (dashOffsetRef.current - 0.4) % 100;
        cy.edges().style("line-dash-offset", dashOffsetRef.current);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    }

    cy.fit(undefined, 48);
    bump();

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      cy.destroy();
      cyRef.current = null;
    };
  }, [elementsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Project graph coords → screen coords
  const projectPos = useCallback((nodeId: string) => {
    const cy = cyRef.current;
    if (!cy) return null;
    const n = cy.$id(nodeId);
    if (!n || n.empty()) return null;
    const pos = n.position();
    const zoom = cy.zoom();
    const pan = cy.pan();
    return { x: pos.x * zoom + pan.x, y: pos.y * zoom + pan.y, zoom };
  }, []);

  // Zoom controls
  const handleZoom = useCallback((dir: 1 | -1) => {
    const cy = cyRef.current;
    if (!cy) return;
    const factor = dir === 1 ? 1.2 : 1 / 1.2;
    const bbox = cy.extent();
    const cx = (bbox.x1 + bbox.x2) / 2;
    const cy_ = (bbox.y1 + bbox.y2) / 2;
    cy.zoom({ level: cy.zoom() * factor, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
  }, []);

  const handleFit = useCallback(() => {
    cyRef.current?.fit(undefined, 48);
  }, []);

  const handleResetLayout = useCallback(() => {
    try {
      localStorage.removeItem(POSITIONS_KEY);
    } catch {}
    const cy = cyRef.current;
    if (!cy) return;
    cy.layout({
      name: "fcose",
      quality: "default",
      animate: "end",
      animationDuration: 400,
      randomize: true,
      nodeRepulsion: 5500,
      idealEdgeLength: 180,
      edgeElasticity: 0.45,
      gravity: 0.25,
    } as any).run();
    setTimeout(() => cy.fit(undefined, 48), 450);
  }, []);

  // Compute zoom % for the readout
  const zoomPct = cyRef.current ? Math.round(cyRef.current.zoom() * 100) : 100;

  return (
    <div
      style={{
        position: "relative",
        background: "var(--bg)",
        backgroundImage: "radial-gradient(circle at center, rgba(170, 188, 226, 0.08) 1px, transparent 1px)",
        backgroundSize: "20px 20px",
        overflow: "hidden",
        minHeight: 0,
        minWidth: 0,
      }}
    >
      {/* Cytoscape renders edges + handles pan/zoom/drag */}
      <div ref={containerRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />

      {/* HTML overlay layer — pointer-events: none so cytoscape handles drag */}
      <div
        style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      >
        {cyRef.current &&
          cyRef.current.nodes().map((n) => {
            const id = n.id();
            const pos = projectPos(id);
            if (!pos) return null;
            const kind = n.data("kind") as string;
            const clusterDim = highlightIds !== null ? !highlightIds.has(id) : false;
            const adjDim =
              (focusAdjacent !== null ? !focusAdjacent.has(id) : false) || clusterDim;
            const w = kind === "ref" ? 160 : NODE_W;
            const h = kind === "ref" ? 52 : NODE_H;
            const left = pos.x - (w * pos.zoom) / 2;
            const top = pos.y - (h * pos.zoom) / 2;
            return (
              <div
                key={id}
                style={{
                  position: "absolute",
                  left,
                  top,
                  width: w,
                  height: h,
                  transform: `scale(${pos.zoom})`,
                  transformOrigin: "top left",
                  pointerEvents: "none",
                }}
              >
                {kind === "ref" ? (
                  <RefCard refName={id.replace(/^ref:/, "")} dimmed={adjDim} />
                ) : (
                  (() => {
                    const skill = skillById.get(id);
                    if (!skill) return null;
                    return (
                      <NodeCard
                        skill={skill}
                        pmi={avgPmiById[id] ?? 0}
                        selected={selectedSkillId === id}
                        focused={focusedSkillId === id}
                        dimmed={adjDim}
                        highlighted={highlightIds?.has(id) ?? false}
                        onFocusToggle={onFocusToggle}
                      />
                    );
                  })()
                )}
              </div>
            );
          })}
      </div>

      {/* Mode badge (top-left) */}
      <div
        style={{
          position: "absolute",
          left: 16,
          top: 16,
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          padding: "6px 12px",
          borderRadius: 999,
          background: "var(--bg-1)",
          border: "1px solid var(--border)",
          fontSize: 11,
          color: "var(--fg-2)",
        }}
      >
        <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--dt-green)" }} />
        <span style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace" }}>
          {visibleSkillIds.size + visibleRefIds.size} nodes · {visibleEdges.length} edges
        </span>
      </div>

      {/* Legend (top-right area) */}
      <div
        style={{
          position: "absolute",
          right: 64,
          top: 16,
          display: "flex",
          gap: 14,
          alignItems: "center",
          background: "var(--bg-1)",
          border: "1px solid var(--border)",
          borderRadius: 999,
          padding: "6px 14px",
          fontSize: 11,
          color: "var(--fg-3)",
        }}
      >
        {(["co_occurs_with", "depends_on", "references"] as const).map((t) => (
          <span key={t} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 18, height: 2, background: EDGE_COLOR[t], borderRadius: 1 }} />
            {EDGE_LABEL[t]}
          </span>
        ))}
      </div>

      {/* Tool palette (top-right) */}
      <div
        style={{
          position: "absolute",
          right: 16,
          top: 16,
          display: "flex",
          gap: 4,
          background: "var(--bg-1)",
          border: "1px solid var(--border)",
          borderRadius: 8,
          padding: 4,
        }}
      >
        <button title="Reset layout" onClick={handleResetLayout} style={toolBtnStyle}>
          ↻
        </button>
      </div>

      {/* Minimap (bottom-left) */}
      {cyRef.current && visibleSkillIds.size + visibleRefIds.size > 0 && (
        <div
          style={{
            position: "absolute",
            left: 16,
            bottom: 16,
            width: 180,
            height: 110,
            background: "var(--bg-1)",
            border: "1px solid var(--border)",
            borderRadius: 8,
            padding: 6,
            overflow: "hidden",
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              fontSize: 9,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: "var(--fg-mute)",
              fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
              marginBottom: 2,
            }}
          >
            Minimap
          </div>
          <Minimap cy={cyRef.current} skillById={skillById} />
        </div>
      )}

      {/* Zoom group (bottom-right) */}
      <div
        style={{
          position: "absolute",
          right: 16,
          bottom: 16,
          display: "flex",
          flexDirection: "column",
          gap: 4,
          background: "var(--bg-1)",
          border: "1px solid var(--border)",
          borderRadius: 8,
          padding: 4,
        }}
      >
        <button onClick={() => handleZoom(1)} title="Zoom in" style={toolBtnStyle}>
          +
        </button>
        <div
          style={{
            textAlign: "center",
            fontSize: 10,
            color: "var(--fg-mute)",
            fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
            padding: "2px 0",
            minWidth: 32,
          }}
        >
          {zoomPct}%
        </div>
        <button onClick={() => handleFit()} title="Fit to view" style={toolBtnStyle}>
          ⊡
        </button>
        <button onClick={() => handleZoom(-1)} title="Zoom out" style={toolBtnStyle}>
          −
        </button>
      </div>
    </div>
  );
}
const toolBtnStyle: React.CSSProperties = {
  width: 28,
  height: 28,
  borderRadius: 5,
  border: "none",
  background: "transparent",
  color: "var(--fg-2)",
  cursor: "pointer",
  display: "grid",
  placeItems: "center",
  fontSize: 14,
  fontWeight: 600,
};

// ── Minimap (inner SVG) ───────────────────────────────────────────────────────
function Minimap({ cy, skillById }: { cy: Core; skillById: Map<string, Skill> }) {
  // Compute graph bounding box (just from positions)
  const nodes = cy.nodes();
  if (nodes.empty()) return null;
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  nodes.forEach((n) => {
    const p = n.position();
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  });
  const pad = 80;
  minX -= pad; minY -= pad; maxX += pad; maxY += pad;
  const gw = Math.max(1, maxX - minX);
  const gh = Math.max(1, maxY - minY);
  const mw = 168; const mh = 90;
  const sx = mw / gw; const sy = mh / gh;
  const s = Math.min(sx, sy);

  // Viewport rect in graph coords
  const pan = cy.pan();
  const zoom = cy.zoom();
  const vpX = (-pan.x) / zoom;
  const vpY = (-pan.y) / zoom;
  const vpW = cy.width() / zoom;
  const vpH = cy.height() / zoom;

  return (
    <svg width={mw} height={mh} viewBox={`0 0 ${mw} ${mh}`}>
      {nodes.toArray().map((n) => {
        const id = n.id();
        const p = n.position();
        const skill = skillById.get(id);
        const color = skill ? categoryAccent(skill.category) : "rgba(139, 71, 199, 0.7)";
        return (
          <rect
            key={id}
            x={(p.x - minX) * s - 2}
            y={(p.y - minY) * s - 2}
            width={4}
            height={4}
            fill={color}
            rx={0.5}
          />
        );
      })}
      <rect
        x={Math.max(0, (vpX - minX) * s)}
        y={Math.max(0, (vpY - minY) * s)}
        width={Math.min(mw, vpW * s)}
        height={Math.min(mh, vpH * s)}
        fill="none"
        stroke="var(--dt-lime)"
        strokeWidth={1}
        opacity={0.7}
      />
    </svg>
  );
}

// ── Main page shell ──────────────────────────────────────────────────────────
export const TopologyPage = () => {
  const navigate = useNavigate();

  const [skills, setSkills] = useState<Skill[]>([]);
  const [graphEdges, setGraphEdges] = useState<StoredGraphEdge[]>([]);
  const [clusters, setClusters] = useState<StoredCluster[]>([]);
  const [centrality, setCentrality] = useState<Record<string, CentralityScore>>({});
  const [persistCounts, setPersistCounts] = useState<Record<string, number>>({});
  const [usageCounts, setUsageCounts] = useState<Record<string, number>>({});
  const [totalPrompts, setTotalPrompts] = useState(0);
  const [computedAt, setComputedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMsg, setLoadingMsg] = useState("Loading skills…");
  const [coldStart, setColdStart] = useState(false);

  // Toolbar state
  const [pmiThreshold, setPmiThreshold] = useState(0.4);
  const [showIsolated, setShowIsolated] = useState(true);
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterSource, setFilterSource] = useState("all");
  const [nodeSearch, setNodeSearch] = useState("");
  const [edgeTypeFilter, setEdgeTypeFilter] = useState<Set<string>>(
    new Set(["co_occurs_with", "depends_on", "references"])
  );

  // Facets
  const [facetSkillIds, setFacetSkillIds] = useState<Set<string> | null>(null);
  const [facetsCollapsed, setFacetsCollapsed] = useState<boolean>(() => {
    try {
      return typeof window !== "undefined" && window.localStorage.getItem("sefc.topology.facetsCollapsed") === "1";
    } catch {
      return false;
    }
  });
  const toggleFacetsCollapsed = useCallback(() => {
    setFacetsCollapsed((v) => {
      const next = !v;
      try { window.localStorage.setItem("sefc.topology.facetsCollapsed", next ? "1" : "0"); } catch { /* ignore */ }
      return next;
    });
  }, []);

  // Selection / focus
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [focusedSkillId, setFocusedSkillId] = useState<string | null>(null);
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(null);
  const [cyclesHighlighted, setCyclesHighlighted] = useState(false);

  // Dependency cycles (a design smell) and the union of their member ids.
  const dependencyCycles = useMemo(() => detectCycles(skills), [skills]);
  const cycleMemberIds = useMemo(
    () => new Set(dependencyCycles.flat()),
    [dependencyCycles]
  );

  // Members of the selected cluster (or the cycle set, when that toggle is on) —
  // dims non-members and rings members on the canvas. Cycles take precedence.
  const clusterHighlightIds = useMemo(() => {
    if (cyclesHighlighted && cycleMemberIds.size > 0) return cycleMemberIds;
    if (!selectedClusterId) return null;
    const c = clusters.find((cl) => cl.cluster_id === selectedClusterId);
    return c ? new Set(c.skill_ids) : null;
  }, [cyclesHighlighted, cycleMemberIds, selectedClusterId, clusters]);

  const handleRenameCluster = useCallback(async (clusterId: string, currentName: string) => {
    const name = window.prompt("Rename cluster", currentName);
    if (name === null) return;
    const trimmed = name.trim();
    setClusters((prev) => prev.map((c) => (c.cluster_id === clusterId ? { ...c, custom_name: trimmed || undefined } : c)));
    try { await renameCluster(clusterId, trimmed); } catch { /* non-fatal; local state already updated */ }
  }, []);

  const allCategories = useMemo(
    () => [...new Set(skills.map((s) => s.category).filter(Boolean) as string[])],
    [skills]
  );
  const allSources = useMemo(() => [...new Set(skills.map((s) => s.source))], [skills]);

  const onSeedPrompt = useCallback(
    (ids: string[]) => navigate("/prompt", { state: { preSelectedSkillIds: ids } }),
    [navigate]
  );

  const recompute = useCallback(
    async (loadedSkills: Skill[], loadedHistory: Awaited<ReturnType<typeof loadPrompts>>) => {
      setLoadingMsg("Computing co-occurrence matrix…");
      const coMatrix = buildCooccurrenceMatrix(loadedHistory);
      const pmi = computePMI(coMatrix);
      const edges = buildEdgeTable(loadedSkills, pmi, coMatrix);
      const skillIds = loadedSkills.map((s) => s.id);
      const clusterResult = detectClusters(edges, skillIds, pmiThreshold);
      const keystones = keystoneSkills(edges, skillIds, skillIds.length);
      const centrality: StoredCentrality = {
        scores: Object.fromEntries(keystones.map((k) => [k.id, { pageRank: k.pageRank, betweenness: k.betweenness, score: k.score }])),
        computed_at: new Date().toISOString(),
      };

      const counts: Record<string, number> = {};
      for (const entry of loadedHistory) {
        for (const id of entry.persist_flagged ?? []) {
          counts[id] = (counts[id] ?? 0) + 1;
        }
      }
      setPersistCounts(counts);
      setTotalPrompts(coMatrix.total_prompts);

      setLoadingMsg("Saving graph data…");
      await saveGraphEdges(edges);
      await saveGraphClusters(clusterResult);
      await saveCooccurrenceMatrix(coMatrix);
      await saveGraphCentrality(centrality);

      setGraphEdges(edges);
      setClusters(clusterResult);
      setCentrality(centrality.scores);
      setComputedAt(new Date().toISOString());
    },
    [pmiThreshold]
  );

  // Initial load
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoadingMsg("Loading skills…");
        const [loadedSkills, loadedHistory, loadedEdges, loadedClusters, loadedCentrality, settings] = await Promise.all([
          listSkills(),
          loadPrompts(),
          loadGraphEdges(),
          loadGraphClusters(),
          loadGraphCentrality(),
          loadSettings(),
        ]);
        if (cancelled) return;

        setSkills(loadedSkills);
        if (loadedCentrality) setCentrality(loadedCentrality.scores);
        setPmiThreshold(settings.pmiThreshold ?? 0.4);
        setShowIsolated(settings.showIsolatedNodes ?? true);

        // Seed usage from history (once) and tally per-skill prompt uses.
        await backfillUsageFromHistory().catch(() => 0);
        const usageEvents = await loadUsageEvents().catch(() => []);
        if (!cancelled) {
          const uCounts: Record<string, number> = {};
          for (const e of usageEvents) uCounts[e.skillId] = (uCounts[e.skillId] ?? 0) + 1;
          setUsageCounts(uCounts);
        }

        const counts: Record<string, number> = {};
        for (const entry of loadedHistory) {
          for (const id of entry.persist_flagged ?? []) {
            counts[id] = (counts[id] ?? 0) + 1;
          }
        }
        const usableHistory = loadedHistory.filter((h) => (h.skill_ids?.length ?? 0) > 0);
        setPersistCounts(counts);
        setTotalPrompts(usableHistory.length);

        if (loadedHistory.length < 3 || usableHistory.length === 0) {
          setColdStart(true);
          if (loadedEdges.length === 0) {
            const emptyMatrix = {
              matrix: {},
              skill_frequency: {},
              total_prompts: 0,
              computed_at: new Date().toISOString(),
            };
            const declaredEdges = buildEdgeTable(loadedSkills, { scores: {}, maxScore: 0 }, emptyMatrix);
            setGraphEdges(declaredEdges);
          } else {
            setGraphEdges(loadedEdges);
          }
          setClusters(loadedClusters);
        } else {
          setColdStart(false);
          if (loadedEdges.length > 0) {
            setGraphEdges(loadedEdges);
            setClusters(loadedClusters);
          } else {
            await recompute(loadedSkills, loadedHistory);
          }
        }
      } catch (e) {
        console.error("[Topology] load error:", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleRecompute = useCallback(async () => {
    setLoading(true);
    try {
      const [loadedSkills, loadedHistory] = await Promise.all([listSkills(), loadPrompts()]);
      setSkills(loadedSkills);
      await recompute(loadedSkills, loadedHistory);
      setColdStart(false);
    } catch (e) {
      console.error("[Topology] recompute error:", e);
    } finally {
      setLoading(false);
    }
  }, [recompute]);

  const toggleEdgeType = (type: string) => {
    setEdgeTypeFilter((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  };

  // Edge counts for the connected check
  const connectedIds = useMemo(() => {
    const s = new Set<string>();
    for (const e of graphEdges) {
      if (e.pmi_score >= pmiThreshold && edgeTypeFilter.has(e.relationship_type)) {
        s.add(e.source_id);
        s.add(e.target_id);
      }
    }
    return s;
  }, [graphEdges, pmiThreshold, edgeTypeFilter]);

  // Skills visible after toolbar filters (no facet filter) — drives the sidebar list
  const toolbarFilteredSkills = useMemo(() => {
    const search = nodeSearch.toLowerCase().trim();
    return skills.filter((s) => {
      if (filterCategory !== "all" && s.category !== filterCategory) return false;
      if (filterSource !== "all" && s.source !== filterSource) return false;
      if (!showIsolated && !connectedIds.has(s.id)) return false;
      if (search) {
        const inName = s.name.toLowerCase().includes(search);
        const inDesc = (s.description ?? "").toLowerCase().includes(search);
        if (!inName && !inDesc) return false;
      }
      return true;
    });
  }, [skills, filterCategory, filterSource, showIsolated, connectedIds, nodeSearch]);

  // Reset facet selection when toolbar filters change so the sidebar stays consistent
  useEffect(() => {
    setFacetSkillIds(null);
  }, [filterCategory, filterSource, nodeSearch, showIsolated]);

  // Effective filtered skill IDs (toolbar + facet combined → drives the canvas)
  const filterIds = useMemo(() => {
    const ids = new Set<string>();
    for (const s of toolbarFilteredSkills) {
      if (facetSkillIds && !facetSkillIds.has(s.id)) continue;
      ids.add(s.id);
    }
    return ids;
  }, [toolbarFilteredSkills, facetSkillIds]);

  const selectedSkill = useMemo(
    () => skills.find((s) => s.id === selectedSkillId) ?? null,
    [skills, selectedSkillId]
  );

  const visibleEdgeCount = useMemo(
    () =>
      graphEdges.filter(
        (e) =>
          e.pmi_score >= pmiThreshold &&
          edgeTypeFilter.has(e.relationship_type) &&
          filterIds.has(e.source_id) &&
          (filterIds.has(e.target_id) || e.target_id.startsWith("ref:"))
      ).length,
    [graphEdges, pmiThreshold, edgeTypeFilter, filterIds]
  );

  const subtitle = `${filterIds.size} skills · ${visibleEdgeCount} edges${
    computedAt ? ` · recomputed ${relativeTime(computedAt)}` : ""
  }`;

  const handleFocusToggle = useCallback((id: string) => {
    setFocusedSkillId((prev) => (prev === id ? null : id));
  }, []);

  // PMI fill % for the slider visual
  const pmiPct = Math.round(pmiThreshold * 100);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "calc(100vh - 56px)",
        overflow: "hidden",
        background: "var(--bg)",
        color: "var(--fg)",
      }}
    >
      {/* Page header */}
      <header style={{ padding: "24px 36px 16px", display: "flex", alignItems: "flex-end", gap: 24 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--fg-3)", marginBottom: 6 }}>
            <span>Topology</span>
            <span style={{ width: 4, height: 4, borderRadius: "50%", background: "var(--fg-mute)" }} />
            <span style={{ color: "var(--fg-2)" }}>Skill graph</span>
          </div>
          <h1 style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.015em", margin: 0, color: "var(--fg)" }}>
            Skill topology
          </h1>
          <p
            style={{
              fontSize: 13,
              color: "var(--fg-3)",
              margin: "4px 0 0",
              fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
            }}
          >
            {subtitle}
          </p>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 10 }}>
          <button onClick={handleRecompute} disabled={loading} style={{ ...primaryBtnStyle, opacity: loading ? 0.7 : 1, cursor: loading ? "wait" : "pointer" }}>
            {loading ? "Computing…" : "↻ Recompute"}
          </button>
        </div>
      </header>

      {/* Toolbar */}
      <div
        style={{
          padding: "10px 36px 12px",
          display: "flex",
          alignItems: "center",
          gap: 14,
          borderTop: "1px solid var(--border-soft)",
          borderBottom: "1px solid var(--border-soft)",
          background: "rgba(19, 24, 38, 0.5)",
          flexWrap: "wrap",
        }}
      >
        {/* Search */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--bg-1)", border: "1px solid var(--border)", borderRadius: 8, padding: "7px 12px", minWidth: 220 }}>
          <span aria-hidden style={{ color: "var(--fg-mute)", fontSize: 12 }}>⌕</span>
          <input
            type="text"
            value={nodeSearch}
            onChange={(e) => setNodeSearch(e.target.value)}
            placeholder="Search skills…"
            style={{ background: "transparent", border: "none", outline: "none", color: "var(--fg)", fontSize: 13, flex: 1, fontFamily: "inherit" }}
          />
        </div>

        {/* Category select */}
        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          style={selectStyle}
        >
          <option value="all">All categories</option>
          {allCategories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        {/* Source select */}
        <select
          value={filterSource}
          onChange={(e) => setFilterSource(e.target.value)}
          style={selectStyle}
        >
          <option value="all">All sources</option>
          {allSources.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        <span style={{ width: 1, height: 22, background: "var(--border)" }} />

        {/* Edge-type segmented control */}
        <div style={{ display: "inline-flex", alignItems: "center", gap: 2, background: "var(--bg-1)", border: "1px solid var(--border)", borderRadius: 8, padding: 3 }}>
          {(["co_occurs_with", "depends_on", "references"] as const).map((t) => {
            const active = edgeTypeFilter.has(t);
            return (
              <button
                key={t}
                onClick={() => toggleEdgeType(t)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "5px 10px",
                  borderRadius: 5,
                  fontSize: 11,
                  fontWeight: 500,
                  background: active ? "var(--bg-2)" : "transparent",
                  color: active ? "var(--fg)" : "var(--fg-3)",
                  cursor: "pointer",
                  border: "none",
                  whiteSpace: "nowrap",
                }}
              >
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: EDGE_COLOR[t], flexShrink: 0 }} />
                {EDGE_LABEL[t]}
              </button>
            );
          })}
        </div>

        <span style={{ width: 1, height: 22, background: "var(--border)" }} />

        {/* PMI slider */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span
            title={PMI_TOOLTIP}
            style={{
              fontSize: 11,
              color: "var(--fg-3)",
              textTransform: "uppercase",
              letterSpacing: "0.1em",
              fontWeight: 500,
              cursor: "help",
            }}
          >
            PMI ≥
          </span>
          <div style={{ width: 110, height: 4, background: "var(--bg-2)", borderRadius: 2, position: "relative" }}>
            <span style={{ position: "absolute", height: "100%", left: 0, width: `${pmiPct}%`, background: "var(--dt-lime)", borderRadius: 2 }} />
            <span style={{ position: "absolute", left: `calc(${pmiPct}% - 7px)`, top: -5, width: 14, height: 14, borderRadius: "50%", background: "var(--dt-lime)", border: "2px solid var(--bg)", pointerEvents: "none" }} />
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={pmiThreshold}
              onChange={(e) => setPmiThreshold(parseFloat(e.target.value))}
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                opacity: 0,
                cursor: "pointer",
                margin: 0,
                padding: 0,
              }}
            />
          </div>
          <span style={{ fontSize: 12, fontFamily: "'IBM Plex Mono', ui-monospace, monospace", color: "var(--fg)", width: 32, textAlign: "right" }}>
            {pmiThreshold.toFixed(2)}
          </span>
        </div>

        {/* Isolated chip */}
        <button
          onClick={() => setShowIsolated((v) => !v)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "6px 12px",
            borderRadius: 8,
            background: showIsolated ? "rgba(190, 223, 42, 0.10)" : "transparent",
            border: `1px solid ${showIsolated ? "rgba(190, 223, 42, 0.4)" : "var(--border)"}`,
            color: showIsolated ? "var(--dt-lime)" : "var(--fg-3)",
            fontSize: 12,
            cursor: "pointer",
            whiteSpace: "nowrap",
            fontWeight: 500,
          }}
        >
          Isolated nodes
        </button>

        {/* Right cluster of layout actions */}
        <span style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          {focusedSkillId && (
            <button onClick={() => setFocusedSkillId(null)} style={ghostBtnStyle}>
              Clear focus
            </button>
          )}
        </span>
      </div>

      {/* Cold-start banner */}
      {coldStart && (
        <div
          style={{
            margin: "8px 36px 0",
            padding: "8px 12px",
            background: "rgba(190, 223, 42, 0.1)",
            border: "1px solid rgba(190, 223, 42, 0.4)",
            borderRadius: 6,
            fontSize: 12,
            color: "var(--fg-2)",
            flexShrink: 0,
          }}
        >
          Behavioral edges require at least 3 saved system prompts with skill references. Showing declared dependencies only.
        </div>
      )}

      {/* Clusters + cycles band — surfaces the co-occurrence clusters and dependency cycles */}
      {!loading && (clusters.length > 0 || dependencyCycles.length > 0) && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 36px",
            borderBottom: "1px solid var(--border-soft)",
            background: "rgba(19, 24, 38, 0.35)",
            flexWrap: "wrap",
            flexShrink: 0,
          }}
        >
          {dependencyCycles.length > 0 && (
            <button
              onClick={() => setCyclesHighlighted((v) => !v)}
              title="Highlight skills that participate in a dependency cycle"
              style={{
                display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 10px", borderRadius: 8,
                background: cyclesHighlighted ? "rgba(224, 168, 0, 0.12)" : "var(--bg-1)",
                border: `1px solid ${cyclesHighlighted ? "rgba(224, 168, 0, 0.5)" : "var(--border)"}`,
                color: cyclesHighlighted ? "#E0A800" : "var(--fg-2)", fontSize: 12, cursor: "pointer", fontWeight: 500,
              }}
            >
              ⚠ {dependencyCycles.length} dependency cycle{dependencyCycles.length !== 1 ? "s" : ""}
            </button>
          )}
          {clusters.length > 0 && (
            <span style={{ fontSize: 11, color: "var(--fg-3)", textTransform: "uppercase", letterSpacing: "0.1em", fontWeight: 500 }}>
              Clusters
            </span>
          )}
          {clusters.map((c) => {
            const active = selectedClusterId === c.cluster_id;
            const label = c.custom_name || c.cluster_name;
            return (
              <span
                key={c.cluster_id}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "5px 10px",
                  borderRadius: 8,
                  background: active ? "rgba(190, 223, 42, 0.12)" : "var(--bg-1)",
                  border: `1px solid ${active ? "rgba(190, 223, 42, 0.5)" : "var(--border)"}`,
                  color: active ? "var(--dt-lime)" : "var(--fg-2)",
                  fontSize: 12,
                }}
              >
                <button
                  onClick={() => setSelectedClusterId(active ? null : c.cluster_id)}
                  title={active ? "Clear cluster highlight" : "Highlight this cluster on the graph"}
                  style={{ background: "transparent", border: "none", color: "inherit", cursor: "pointer", fontSize: 12, fontWeight: 500, padding: 0, display: "inline-flex", alignItems: "center", gap: 6 }}
                >
                  {label}
                  <span style={{ color: "var(--fg-mute)", fontFamily: "'IBM Plex Mono', ui-monospace, monospace" }}>
                    {c.skill_ids.length}
                  </span>
                </button>
                <button
                  onClick={() => handleRenameCluster(c.cluster_id, label)}
                  title="Rename cluster"
                  aria-label={`Rename ${label}`}
                  style={{ background: "transparent", border: "none", color: "var(--fg-mute)", cursor: "pointer", fontSize: 11, padding: 0 }}
                >
                  ✎
                </button>
              </span>
            );
          })}
          {(selectedClusterId || cyclesHighlighted) && (
            <button onClick={() => { setSelectedClusterId(null); setCyclesHighlighted(false); }} style={ghostBtnStyle}>
              Clear highlight
            </button>
          )}
        </div>
      )}

      {/* Body grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `${facetsCollapsed ? "36px" : "240px"} minmax(0, 1fr) 300px`,
          flex: 1,
          minHeight: 0,
          transition: "grid-template-columns 180ms ease",
        }}
      >
        <FacetsPanel
          skills={[...toolbarFilteredSkills].sort((a, b) => a.name.localeCompare(b.name))}
          facetSkillIds={facetSkillIds}
          onSkillsChange={setFacetSkillIds}
          collapsed={facetsCollapsed}
          onToggleCollapsed={toggleFacetsCollapsed}
        />

        {loading ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 12, background: "var(--bg)" }}>
            <div style={{ fontSize: 13, color: "var(--fg-3)" }}>{loadingMsg}</div>
          </div>
        ) : (
          <TopologyCanvas
            skills={skills}
            graphEdges={graphEdges}
            filterIds={filterIds}
            pmiThreshold={pmiThreshold}
            edgeTypeFilter={edgeTypeFilter}
            selectedSkillId={selectedSkillId}
            focusedSkillId={focusedSkillId}
            highlightIds={clusterHighlightIds}
            onSelect={setSelectedSkillId}
            onFocusToggle={handleFocusToggle}
          />
        )}

        <Inspector
          skill={selectedSkill}
          edges={graphEdges}
          skills={skills}
          persistCounts={persistCounts}
          usageCounts={usageCounts}
          centrality={centrality}
          totalPrompts={totalPrompts}
          onFocus={(id) => setFocusedSkillId(id)}
          onSeedPrompt={onSeedPrompt}
        />
      </div>
    </div>
  );
};

const selectStyle: React.CSSProperties = {
  background: "var(--bg-1)",
  border: "1px solid var(--border)",
  color: "var(--fg)",
  borderRadius: 8,
  padding: "7px 12px",
  cursor: "pointer",
  colorScheme: "dark",
  fontSize: 12,
  minWidth: 140,
  fontFamily: "inherit",
};
