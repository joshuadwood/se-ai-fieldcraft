import React, { useCallback, useEffect, useMemo, useRef, useState, memo } from "react";
import { useNavigate } from "react-router-dom";
import ReactFlow, {
  Background,
  Controls,
  Handle,
  Position,
  useNodesState,
  useEdgesState,
  useReactFlow,
  MarkerType,
  ReactFlowProvider,
  Panel,
  type Node,
  type Edge,
  type NodeProps,
} from "reactflow";
import "reactflow/dist/style.css";
import dagre from "@dagrejs/dagre";
import { PageTitle } from "../components/PageTitle";
import {
  listSkills,
  loadPrompts,
  loadSettings,
  saveSettings,
  loadGraphEdges,
  saveGraphEdges,
  loadGraphClusters,
  saveGraphClusters,
  loadCooccurrenceMatrix,
  saveCooccurrenceMatrix,
  type Skill,
  type StoredGraphEdge,
  type StoredCluster,
} from "../../lib/storage";
import {
  buildCooccurrenceMatrix,
  computePMI,
  buildEdgeTable,
  detectClusters,
  convexHull,
  expandHull,
  type Point,
} from "../../lib/graphCompute";

const POSITIONS_KEY = "fieldcraft:topology:positions:v1";
const NODE_W = 200;
const NODE_H = 72;
const REF_W = 160;
const REF_H = 52;

// ── Color helpers (same as Skills page) ────────────────────────────────────────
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

const CATEGORY_COLORS: Record<string, string> = {
  observability: "#1496FF22",
  automation: "#73BE2822",
  development: "#9C67D722",
  security: "#FF620022",
  analytics: "#BEDF2A22",
  monitoring: "#1496FF22",
};
function categoryBg(cat?: string): string {
  const key = (cat ?? "").toLowerCase();
  return CATEGORY_COLORS[key] ?? "#88888815";
}

const PMI_TOOLTIP = "Pointwise Mutual Information (normalized 0–1): measures how much more likely two skills co-occur in saved prompts than by chance. Higher = stronger co-occurrence relationship.";

// ── Custom node component ──────────────────────────────────────────────────────
interface SkillNodeData {
  skill: Skill;
  avgPmi: number;
  persistRate: number;
  dimmed: boolean;
  selected: boolean;
  focused: boolean;
  onFocusNode: (id: string) => void;
}

const SkillNode = memo(({ data }: NodeProps<SkillNodeData>) => {
  const { skill, avgPmi, persistRate, dimmed, selected, focused, onFocusNode } = data;
  const borderColor = colorFor(skill.source);
  const catColor = categoryBg(skill.category);
  const glow = persistRate > 0.5;
  const tokens = skill.token_weight ?? 0;

  return (
    <div
      style={{
        background: "#091525",
        borderTop: `3px solid ${catColor.replace("08", "cc")}`,
        border: `2px solid ${selected || focused ? "#fff" : borderColor}`,
        borderRadius: 8,
        padding: "6px 10px 6px",
        width: NODE_W,
        minHeight: NODE_H,
        opacity: dimmed ? 0.15 : 1,
        transition: "opacity 120ms, box-shadow 120ms",
        boxShadow: selected || focused
          ? `0 0 0 2px ${borderColor}, 0 0 16px ${borderColor}88`
          : glow
          ? `0 0 12px ${borderColor}55`
          : "0 2px 8px rgba(0,0,0,0.5)",
        cursor: "pointer",
        boxSizing: "border-box",
        userSelect: "none",
        position: "relative",
      }}
    >
      <Handle type="target" position={Position.Left} style={{ opacity: 0 }} />
      <Handle type="source" position={Position.Right} style={{ opacity: 0 }} />

      {/* Eye focus icon */}
      <button
        onClick={(e) => { e.stopPropagation(); onFocusNode(skill.id); }}
        title={focused ? "Unfocus — show all skills" : "Focus — show only direct relationships"}
        style={{
          position: "absolute",
          top: 4,
          right: 4,
          background: focused ? `${borderColor}33` : "transparent",
          border: "none",
          cursor: "pointer",
          fontSize: 11,
          color: focused ? borderColor : "var(--dt-color-text-secondary)",
          padding: "1px 3px",
          borderRadius: 3,
          lineHeight: 1,
          opacity: 0.85,
        }}
      >
        👁
      </button>

      <div style={{ display: "flex", alignItems: "flex-start", paddingRight: 18 }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: "var(--dt-color-text-primary)", wordBreak: "break-word", flex: 1 }}>
          {skill.name}
        </span>
        <span style={{ fontSize: 9, color: borderColor, fontWeight: 600, marginLeft: 4, whiteSpace: "nowrap" }}>
          v{skill.version ?? "1.0"}
        </span>
      </div>

      <div style={{ display: "flex", gap: 4, marginTop: 3, flexWrap: "wrap" }}>
        {skill.category && (
          <span style={{ fontSize: 9, background: `${borderColor}22`, color: borderColor, padding: "1px 4px", borderRadius: 3, fontWeight: 600 }}>
            {skill.category.toUpperCase()}
          </span>
        )}
        <span style={{ fontSize: 9, background: "rgba(148,103,215,0.2)", color: "#9C67D7", padding: "1px 4px", borderRadius: 3 }}>
          {skill.source}
        </span>
        {skill.pinned && (
          <span style={{ fontSize: 9, background: "rgba(255,98,0,0.2)", color: "#FF6200", padding: "1px 4px", borderRadius: 3 }}>
            📌
          </span>
        )}
      </div>

      {tokens > 0 && (
        <div style={{ marginTop: 4, fontSize: 9, color: "var(--dt-color-text-secondary)" }}>
          ~{tokens.toLocaleString()} tokens
        </div>
      )}

      {avgPmi > 0 && (
        <div style={{ marginTop: 3, display: "flex", alignItems: "center", gap: 4 }}>
          <div style={{ height: 3, flex: 1, background: "rgba(255,255,255,0.12)", borderRadius: 2, overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${Math.round(avgPmi * 100)}%`, background: "#1496FF", borderRadius: 2 }} />
          </div>
          <span
            title={PMI_TOOLTIP}
            style={{ fontSize: 8, color: "#1496FF", fontWeight: 700, cursor: "help", borderBottom: "1px dotted #1496FF55" }}
          >
            PMI
          </span>
        </div>
      )}
    </div>
  );
});

// ── Ref node (external document not in catalog) ────────────────────────────────
interface RefNodeData {
  refName: string;
  sourceCount: number;
  dimmed: boolean;
}

const RefNode = memo(({ data }: NodeProps<RefNodeData>) => {
  const { refName, dimmed } = data;
  return (
    <div style={{ width: REF_W, height: REF_H, opacity: dimmed ? 0.08 : 0.8, transition: "opacity 120ms", cursor: "default" }}>
      <Handle type="target" position={Position.Left} style={{ opacity: 0 }} />
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "rgba(156,103,215,0.22)",
          clipPath: "polygon(18% 0%, 82% 0%, 100% 50%, 82% 100%, 18% 100%, 0% 50%)",
          filter: "drop-shadow(0 0 4px rgba(156,103,215,0.4))",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          boxSizing: "border-box",
          padding: "4px 30px",
          userSelect: "none",
        }}
      >
        <div style={{ fontSize: 9, fontWeight: 700, color: "#b87fd4", textAlign: "center", wordBreak: "break-word", lineHeight: 1.3 }}>
          {refName}
        </div>
        <div style={{ fontSize: 7, color: "rgba(156,103,215,0.55)", marginTop: 1, letterSpacing: 0.5, fontWeight: 600 }}>
          REF
        </div>
      </div>
    </div>
  );
});

// ── Dagre layout ──────────────────────────────────────────────────────────────
function applyDagreLayout(
  nodes: Node[],
  edges: Edge[]
): Node[] {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: "LR", ranksep: 80, nodesep: 40 });

  for (const node of nodes) {
    const isRef = node.type === "refNode";
    g.setNode(node.id, { width: isRef ? REF_W : NODE_W, height: isRef ? REF_H : NODE_H });
  }
  for (const edge of edges) {
    g.setEdge(edge.source, edge.target);
  }
  dagre.layout(g);

  return nodes.map((node) => {
    const pos = g.node(node.id);
    const isRef = node.type === "refNode";
    const w = isRef ? REF_W : NODE_W;
    const h = isRef ? REF_H : NODE_H;
    return { ...node, position: { x: pos.x - w / 2, y: pos.y - h / 2 } };
  });
}

// ── Cluster hull SVG overlay ──────────────────────────────────────────────────
function ClusterHulls({
  clusters,
  nodes,
  skills,
  selectedClusterId,
  onClusterClick,
}: {
  clusters: StoredCluster[];
  nodes: Node[];
  skills: Skill[];
  selectedClusterId: string | null;
  onClusterClick: (c: StoredCluster) => void;
}) {
  const nodeById = useMemo(() => {
    const m = new Map<string, Node>();
    for (const n of nodes) m.set(n.id, n);
    return m;
  }, [nodes]);

  const skillCatById = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of skills) m.set(s.id, s.category ?? "");
    return m;
  }, [skills]);

  return (
    <>
      {clusters.map((cluster) => {
        const clusterNodes = cluster.skill_ids
          .map((id) => nodeById.get(id))
          .filter(Boolean) as Node[];
        if (clusterNodes.length < 2) return null;

        const points: Point[] = clusterNodes.map((n) => [
          n.position.x + NODE_W / 2,
          n.position.y + NODE_H / 2,
        ]);
        const hull = expandHull(convexHull(points), 40);
        if (hull.length < 3) return null;

        const polyPoints = hull.map((p) => p.join(",")).join(" ");

        // Dominant category color
        const cats = clusterNodes.map((n) => skillCatById.get(n.id) ?? "");
        const catCount: Record<string, number> = {};
        for (const c of cats) catCount[c] = (catCount[c] ?? 0) + 1;
        const domCat = Object.entries(catCount).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
        const hullColorKey = domCat.toLowerCase();
        const hullFill =
          CATEGORY_COLORS[hullColorKey]?.replace("22", "18") ?? "rgba(100,100,100,0.08)";
        const hullStroke =
          CATEGORY_COLORS[hullColorKey]?.replace("22", "55") ?? "rgba(100,100,100,0.3)";

        const isSelected = selectedClusterId === cluster.cluster_id;
        const label = cluster.custom_name ?? cluster.cluster_name;

        // Label position: top-left of bounding box
        const minX = Math.min(...hull.map((p) => p[0]));
        const minY = Math.min(...hull.map((p) => p[1]));

        return (
          <g key={cluster.cluster_id} style={{ cursor: "pointer" }} onClick={() => onClusterClick(cluster)}>
            <polygon
              points={polyPoints}
              fill={hullFill}
              stroke={isSelected ? "#fff" : hullStroke}
              strokeWidth={isSelected ? 2 : 1}
              strokeDasharray="4 3"
            />
            <text
              x={minX + 4}
              y={minY - 6}
              fontSize={10}
              fill="var(--dt-color-text-secondary)"
              fontWeight={600}
              fontFamily="sans-serif"
            >
              {label}
            </text>
          </g>
        );
      })}
    </>
  );
}

// ── Right drawer ──────────────────────────────────────────────────────────────
function SkillDrawer({
  skill,
  edges,
  skills,
  persistCounts,
  totalPrompts,
  onClose,
  onSeedPrompt,
}: {
  skill: Skill;
  edges: StoredGraphEdge[];
  skills: Skill[];
  persistCounts: Record<string, number>;
  totalPrompts: number;
  onClose: () => void;
  onSeedPrompt: (ids: string[]) => void;
}) {
  const skillById = useMemo(() => {
    const m = new Map<string, Skill>();
    for (const s of skills) m.set(s.id, s);
    return m;
  }, [skills]);

  const neighbors = useMemo(() => {
    return edges
      .filter((e) => (e.source_id === skill.id || e.target_id === skill.id) && e.pmi_score > 0)
      .map((e) => {
        const neighborId = e.source_id === skill.id ? e.target_id : e.source_id;
        return { id: neighborId, name: skillById.get(neighborId)?.name ?? neighborId, pmi: e.pmi_score };
      })
      .sort((a, b) => b.pmi - a.pmi)
      .slice(0, 5);
  }, [edges, skill.id, skillById]);

  const persistRate = totalPrompts > 0 ? (persistCounts[skill.id] ?? 0) / totalPrompts : 0;
  const avgPmi = neighbors.length > 0 ? neighbors.reduce((s, n) => s + n.pmi, 0) / neighbors.length : 0;

  return (
    <div
      style={{
        position: "fixed",
        right: 0,
        top: 56,
        bottom: 0,
        width: 320,
        background: "#0c1220",
        borderLeft: "2px solid var(--dt-color-border-default)",
        overflowY: "auto",
        zIndex: 20,
        padding: "16px 16px",
        display: "flex",
        flexDirection: "column",
        gap: 12,
        boxShadow: "-4px 0 24px rgba(0,0,0,0.6)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#fff" }}>
            {skill.name}
          </div>
          <div style={{ fontSize: 11, color: "var(--dt-color-text-secondary)", marginTop: 2 }}>
            {skill.category ?? "—"} · {skill.source}
          </div>
        </div>
        <button
          onClick={onClose}
          style={{ background: "none", border: "none", cursor: "pointer", fontSize: 16, color: "var(--dt-color-text-secondary)", padding: 4 }}
        >
          ✕
        </button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {[
          ["TOKEN WEIGHT", skill.token_weight ? `~${skill.token_weight.toLocaleString()}` : "—"],
          ["PERSIST RATE", totalPrompts > 0 ? `${Math.round(persistRate * 100)}%` : "—"],
          ["AVG PMI", avgPmi > 0 ? avgPmi.toFixed(2) : "—"],
          ["VERSION", `v${skill.version ?? "1.0"}`],
        ].map(([label, value]) => (
          <div key={label} style={{ background: "var(--dt-color-background-base-raised)", borderRadius: 6, padding: "8px 10px" }}>
            <div style={{ fontSize: 9, color: "var(--dt-color-text-secondary)", fontWeight: 700, letterSpacing: 0.5 }}>{label}</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--dt-color-text-primary)", marginTop: 2 }}>{value}</div>
          </div>
        ))}
      </div>

      {neighbors.length > 0 && (
        <div>
          <div style={{ fontSize: 10, fontWeight: 700, color: "var(--dt-color-text-secondary)", letterSpacing: 0.5, marginBottom: 6 }}>
            TOP CO-OCCURRING
          </div>
          {neighbors.map((n) => (
            <div key={n.id} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <span style={{ fontSize: 11, flex: 1, color: "var(--dt-color-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{n.name}</span>
              <span style={{ fontSize: 10, color: "#1496FF", fontWeight: 700, minWidth: 32, textAlign: "right" }}>{n.pmi.toFixed(2)}</span>
              <div style={{ width: 40, height: 4, background: "rgba(255,255,255,0.1)", borderRadius: 2 }}>
                <div style={{ width: `${Math.round(n.pmi * 100)}%`, height: "100%", background: "#1496FF", borderRadius: 2 }} />
              </div>
            </div>
          ))}
        </div>
      )}

      {(skill.context_triggers?.length ?? 0) > 0 && (
        <div>
          <div style={{ fontSize: 10, fontWeight: 700, color: "var(--dt-color-text-secondary)", letterSpacing: 0.5, marginBottom: 4 }}>
            CONTEXT TRIGGERS
          </div>
          {skill.context_triggers!.slice(0, 4).map((t, i) => (
            <div key={i} style={{ fontSize: 11, color: "var(--dt-color-text-secondary)", marginBottom: 2 }}>· {t}</div>
          ))}
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginTop: "auto", paddingTop: 8 }}>
        <button
          onClick={() => onSeedPrompt([skill.id])}
          style={{
            flex: 1,
            background: "#1496FF",
            color: "#fff",
            border: "none",
            borderRadius: 6,
            padding: "8px 0",
            cursor: "pointer",
            fontWeight: 700,
            fontSize: 12,
          }}
        >
          Seed Prompt
        </button>
      </div>
    </div>
  );
}

function ClusterDrawer({
  cluster,
  skills,
  onClose,
  onBuildFromCluster,
}: {
  cluster: StoredCluster;
  skills: Skill[];
  onClose: () => void;
  onBuildFromCluster: (ids: string[]) => void;
}) {
  const members = skills.filter((s) => cluster.skill_ids.includes(s.id));
  return (
    <div
      style={{
        position: "fixed",
        right: 0,
        top: 56,
        bottom: 0,
        width: 320,
        background: "#0c1220",
        borderLeft: "2px solid var(--dt-color-border-default)",
        overflowY: "auto",
        zIndex: 20,
        padding: "16px 16px",
        display: "flex",
        flexDirection: "column",
        gap: 12,
        boxShadow: "-4px 0 24px rgba(0,0,0,0.6)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#fff" }}>
            {cluster.custom_name ?? cluster.cluster_name}
          </div>
          <div style={{ fontSize: 11, color: "var(--dt-color-text-secondary)", marginTop: 2 }}>
            {members.length} skills · avg PMI {cluster.avg_pmi.toFixed(2)}
          </div>
        </div>
        <button
          onClick={onClose}
          style={{ background: "none", border: "none", cursor: "pointer", fontSize: 16, color: "var(--dt-color-text-secondary)", padding: 4 }}
        >
          ✕
        </button>
      </div>

      <div>
        {members.map((s) => (
          <div key={s.id} style={{ fontSize: 11, color: "var(--dt-color-text-primary)", padding: "3px 0", borderBottom: "1px solid var(--dt-color-border-default)" }}>
            {s.name}
          </div>
        ))}
      </div>

      <button
        onClick={() => onBuildFromCluster(cluster.skill_ids)}
        style={{
          background: "#9C67D7",
          color: "#fff",
          border: "none",
          borderRadius: 6,
          padding: "8px 0",
          cursor: "pointer",
          fontWeight: 700,
          fontSize: 12,
          marginTop: "auto",
        }}
      >
        Build Prompt from Cluster
      </button>
    </div>
  );
}

// ── Main canvas (needs ReactFlowProvider) ─────────────────────────────────────
const NODE_TYPES = { skillNode: SkillNode, refNode: RefNode };

function TopologyCanvas({
  skills,
  graphEdges,
  clusters,
  persistCounts,
  totalPrompts,
  pmiThreshold,
  showIsolated,
  showClusters,
  filterCategory,
  filterSource,
  nodeSearch,
  edgeTypeFilter,
  onSeedPrompt,
}: {
  skills: Skill[];
  graphEdges: StoredGraphEdge[];
  clusters: StoredCluster[];
  persistCounts: Record<string, number>;
  totalPrompts: number;
  pmiThreshold: number;
  showIsolated: boolean;
  showClusters: boolean;
  filterCategory: string;
  filterSource: string;
  nodeSearch: string;
  edgeTypeFilter: string[];
  onSeedPrompt: (ids: string[]) => void;
}) {
  const { fitView } = useReactFlow();

  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [selectedCluster, setSelectedCluster] = useState<StoredCluster | null>(null);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);

  // Facet selections — null means "all" (no facet filtering)
  const [facetSkillIds, setFacetSkillIds] = useState<Set<string> | null>(null);
  const [facetRefIds, setFacetRefIds] = useState<Set<string> | null>(null);
  const [facetsCollapsed, setFacetsCollapsed] = useState(false);

  const handleFocusNode = useCallback((id: string) => {
    setFocusedNodeId((prev) => (prev === id ? null : id));
    setSelectedCluster(null);
  }, []);

  // IDs adjacent to focused node
  const focusAdjacentIds = useMemo(() => {
    if (!focusedNodeId) return null;
    const s = new Set<string>([focusedNodeId]);
    for (const e of graphEdges) {
      if (e.source_id === focusedNodeId) s.add(e.target_id);
      if (e.target_id === focusedNodeId) s.add(e.source_id);
    }
    return s;
  }, [focusedNodeId, graphEdges]);

  // Determine which node IDs have any edge above threshold
  const connectedIds = useMemo(() => {
    const s = new Set<string>();
    for (const e of graphEdges) {
      if (
        e.pmi_score >= pmiThreshold &&
        edgeTypeFilter.includes(e.relationship_type)
      ) {
        s.add(e.source_id);
        s.add(e.target_id);
      }
    }
    return s;
  }, [graphEdges, pmiThreshold, edgeTypeFilter]);

  // Filter skills — focus mode restricts to focused node + direct neighbors
  const filteredSkills = useMemo(() => {
    const searchLower = nodeSearch.toLowerCase();
    return skills.filter((s) => {
      if (facetSkillIds && !facetSkillIds.has(s.id)) return false;
      if (focusAdjacentIds && !focusAdjacentIds.has(s.id)) return false;
      if (filterCategory !== "all" && s.category !== filterCategory) return false;
      if (filterSource !== "all" && s.source !== filterSource) return false;
      if (!showIsolated && !connectedIds.has(s.id)) return false;
      if (searchLower && !s.name.toLowerCase().includes(searchLower) && !(s.description ?? "").toLowerCase().includes(searchLower)) return false;
      return true;
    });
  }, [skills, facetSkillIds, filterCategory, filterSource, showIsolated, connectedIds, focusAdjacentIds, nodeSearch]);

  const skillIdSet = useMemo(() => new Set(filteredSkills.map((s) => s.id)), [filteredSkills]);

  // Virtual ref nodes: external documents referenced by visible skills
  const virtualRefLayout = useMemo<Node<RefNodeData>[]>(() => {
    if (!edgeTypeFilter.includes("references")) return [];
    const refCounts = new Map<string, number>();
    for (const edge of graphEdges) {
      if (!edge.target_id.startsWith("ref:")) continue;
      if (!skillIdSet.has(edge.source_id)) continue;
      if (facetRefIds && !facetRefIds.has(edge.target_id)) continue;
      refCounts.set(edge.target_id, (refCounts.get(edge.target_id) ?? 0) + 1);
    }
    return Array.from(refCounts.entries()).map(([id, sourceCount]) => ({
      id,
      type: "refNode" as const,
      position: { x: 0, y: 0 },
      data: { refName: id.replace(/^ref:/, ""), sourceCount, dimmed: false },
    }));
  }, [graphEdges, skillIdSet, edgeTypeFilter, facetRefIds]);

  const combinedIdSet = useMemo(
    () => new Set([...skillIdSet, ...virtualRefLayout.map((n) => n.id)]),
    [skillIdSet, virtualRefLayout]
  );

  // Avg PMI per node
  const avgPmiById = useMemo(() => {
    const m: Record<string, number[]> = {};
    for (const e of graphEdges) {
      if (!m[e.source_id]) m[e.source_id] = [];
      if (!m[e.target_id]) m[e.target_id] = [];
      m[e.source_id].push(e.pmi_score);
      m[e.target_id].push(e.pmi_score);
    }
    const result: Record<string, number> = {};
    for (const [id, scores] of Object.entries(m)) {
      result[id] = scores.reduce((a, b) => a + b, 0) / scores.length;
    }
    return result;
  }, [graphEdges]);

  // Hover-adjacent node IDs
  const adjacentIds = useMemo(() => {
    if (!hoveredNodeId) return new Set<string>();
    const s = new Set<string>();
    for (const e of graphEdges) {
      if (e.source_id === hoveredNodeId) s.add(e.target_id);
      if (e.target_id === hoveredNodeId) s.add(e.source_id);
    }
    return s;
  }, [hoveredNodeId, graphEdges]);

  // Build RF nodes
  const rawNodes: Node<SkillNodeData>[] = useMemo(() => {
    return filteredSkills.map((skill) => ({
      id: skill.id,
      type: "skillNode",
      position: { x: 0, y: 0 },
      data: {
        skill,
        avgPmi: avgPmiById[skill.id] ?? 0,
        persistRate: totalPrompts > 0 ? (persistCounts[skill.id] ?? 0) / totalPrompts : 0,
        dimmed: hoveredNodeId !== null && hoveredNodeId !== skill.id && !adjacentIds.has(skill.id),
        selected: selectedSkillId === skill.id,
        focused: focusedNodeId === skill.id,
        onFocusNode: handleFocusNode,
      },
    }));
  }, [filteredSkills, avgPmiById, hoveredNodeId, adjacentIds, selectedSkillId, persistCounts, totalPrompts, focusedNodeId, handleFocusNode]);

  // Build RF edges
  const rawEdges: Edge[] = useMemo(() => {
    return graphEdges
      .filter(
        (e) =>
          e.pmi_score >= pmiThreshold &&
          combinedIdSet.has(e.source_id) &&
          combinedIdSet.has(e.target_id) &&
          edgeTypeFilter.includes(e.relationship_type)
      )
      .map((e) => {
        const isHovered =
          hoveredNodeId === e.source_id || hoveredNodeId === e.target_id;
        const thickness = Math.max(1, Math.round(e.pmi_score * 4));

        const styleMap: Record<string, React.CSSProperties> = {
          co_occurs_with: { stroke: "#1496FF", strokeWidth: thickness, opacity: isHovered ? 1 : 0.35 },
          depends_on: { stroke: "#73BE28", strokeWidth: 2, opacity: isHovered ? 1 : 0.45 },
          references: { stroke: "#9C67D7", strokeWidth: 1, strokeDasharray: "5 3", opacity: isHovered ? 1 : 0.35 },
        };

        return {
          id: `${e.source_id}→${e.target_id}:${e.relationship_type}`,
          source: e.source_id,
          target: e.target_id,
          style: styleMap[e.relationship_type] ?? { stroke: "#888", opacity: 0.3 },
          markerEnd: e.relationship_type === "depends_on"
            ? { type: MarkerType.ArrowClosed, color: "#73BE28" }
            : e.relationship_type === "references"
            ? { type: MarkerType.Arrow, color: "#9C67D7" }
            : undefined,
          animated: true,
          type: "default",
          data: e,
        };
      });
  }, [graphEdges, pmiThreshold, skillIdSet, edgeTypeFilter, hoveredNodeId]);

  // Layout: restore from localStorage or compute via dagre
  const [nodes, setNodes, onNodesChange] = useNodesState<SkillNodeData | RefNodeData>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const layoutDone = useRef(false);

  useEffect(() => {
    const allRawNodes = [...rawNodes, ...virtualRefLayout];
    if (allRawNodes.length === 0) return;

    const saved = (() => {
      try {
        return JSON.parse(localStorage.getItem(POSITIONS_KEY) ?? "{}") as Record<string, { x: number; y: number }>;
      } catch { return {}; }
    })();

    const withPositions = allRawNodes.map((n) => ({
      ...n,
      position: saved[n.id] ?? { x: 0, y: 0 },
    }));

    const needsLayout = withPositions.some((n) => n.position.x === 0 && n.position.y === 0);
    if (needsLayout || !layoutDone.current) {
      const laid = applyDagreLayout(withPositions, rawEdges);
      setNodes(laid);
      layoutDone.current = true;
    } else {
      setNodes(withPositions);
    }
    setEdges(rawEdges);
  }, [rawNodes.length, rawEdges.length, virtualRefLayout.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Update node data (hover, selection, focus) without re-layout
  useEffect(() => {
    setNodes((prev) =>
      prev.map((n) => {
        const isDimmed = hoveredNodeId !== null && hoveredNodeId !== n.id && !adjacentIds.has(n.id);
        if (n.type === "refNode") {
          return { ...n, data: { ...n.data, dimmed: isDimmed } };
        }
        return {
          ...n,
          data: {
            ...n.data,
            dimmed: isDimmed,
            selected: selectedSkillId === n.id,
            focused: focusedNodeId === n.id,
            onFocusNode: handleFocusNode,
          },
        };
      })
    );
  }, [hoveredNodeId, selectedSkillId, adjacentIds, focusedNodeId, handleFocusNode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Persist positions on drag stop (debounced)
  const persistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleNodeDragStop = useCallback((_: React.MouseEvent, node: Node) => {
    if (persistTimer.current) clearTimeout(persistTimer.current);
    persistTimer.current = setTimeout(() => {
      setNodes((current) => {
        const positions: Record<string, { x: number; y: number }> = {};
        for (const n of current) positions[n.id] = n.position;
        try { localStorage.setItem(POSITIONS_KEY, JSON.stringify(positions)); } catch {}
        return current;
      });
    }, 300);
  }, [setNodes]);

  const resetLayout = useCallback(() => {
    try { localStorage.removeItem(POSITIONS_KEY); } catch {}
    layoutDone.current = false;
    const laid = applyDagreLayout(nodes, edges);
    setNodes(laid);
    setTimeout(() => fitView({ padding: 0.1 }), 50);
  }, [nodes, edges, setNodes, fitView]);

  const selectedSkill = useMemo(
    () => skills.find((s) => s.id === selectedSkillId) ?? null,
    [skills, selectedSkillId]
  );

  // Full universe of refs (across all skills/edges) for the facet sidebar
  const allRefIds = useMemo(() => {
    const set = new Set<string>();
    for (const e of graphEdges) {
      if (e.target_id.startsWith("ref:")) set.add(e.target_id);
    }
    return [...set].sort();
  }, [graphEdges]);

  const sortedAllSkills = useMemo(
    () => [...skills].sort((a, b) => a.name.localeCompare(b.name)),
    [skills]
  );

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeMouseEnter={(_, node) => setHoveredNodeId(node.id)}
        onNodeMouseLeave={() => setHoveredNodeId(null)}
        onNodeClick={(_, node) => {
          setSelectedSkillId((prev) => (prev === node.id ? null : node.id));
          setSelectedCluster(null);
        }}
        onNodeDragStop={handleNodeDragStop}
        onPaneClick={() => { setSelectedSkillId(null); setSelectedCluster(null); setFocusedNodeId(null); }}
        fitView
        fitViewOptions={{ padding: 0.1 }}
        minZoom={0.1}
        maxZoom={2}
        style={{ background: "var(--dt-color-background-canvas)" }}
      >
        <Background color="var(--dt-color-border-default)" gap={24} size={1} />
        <Controls />
        <Panel position="top-left">
          <button
            onClick={resetLayout}
            style={{
              background: "var(--dt-color-background-base-default)",
              border: "1px solid var(--dt-color-border-default)",
              color: "var(--dt-color-text-primary)",
              borderRadius: 6,
              padding: "6px 12px",
              cursor: "pointer",
              fontSize: 12,
            }}
          >
            Reset Layout
          </button>
        </Panel>

      </ReactFlow>

      {/* Cluster hulls — must be OUTSIDE ReactFlow to avoid inheriting RF stylesheet fill */}
      {showClusters && (
        <svg
          fill="none"
          style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", pointerEvents: "none", overflow: "visible" }}
        >
          <ClusterHulls
            clusters={clusters}
            nodes={nodes}
            skills={skills}
            selectedClusterId={selectedCluster?.cluster_id ?? null}
            onClusterClick={(c) => { setSelectedCluster(c); setSelectedSkillId(null); }}
          />
        </svg>
      )}

      {selectedSkill && (
        <SkillDrawer
          skill={selectedSkill}
          edges={graphEdges}
          skills={skills}
          persistCounts={persistCounts}
          totalPrompts={totalPrompts}
          onClose={() => setSelectedSkillId(null)}
          onSeedPrompt={onSeedPrompt}
        />
      )}
      {selectedCluster && !selectedSkillId && (
        <ClusterDrawer
          cluster={selectedCluster}
          skills={skills}
          onClose={() => setSelectedCluster(null)}
          onBuildFromCluster={onSeedPrompt}
        />
      )}

      <FacetsPanel
        skills={sortedAllSkills}
        refIds={allRefIds}
        facetSkillIds={facetSkillIds}
        facetRefIds={facetRefIds}
        onSkillsChange={setFacetSkillIds}
        onRefsChange={setFacetRefIds}
        collapsed={facetsCollapsed}
        onCollapsedChange={setFacetsCollapsed}
      />
    </div>
  );
}

// ── Right-rail facets sidebar ─────────────────────────────────────────────────
function FacetsPanel({
  skills,
  refIds,
  facetSkillIds,
  facetRefIds,
  onSkillsChange,
  onRefsChange,
  collapsed,
  onCollapsedChange,
}: {
  skills: Skill[];
  refIds: string[];
  facetSkillIds: Set<string> | null;
  facetRefIds: Set<string> | null;
  onSkillsChange: (next: Set<string> | null) => void;
  onRefsChange: (next: Set<string> | null) => void;
  collapsed: boolean;
  onCollapsedChange: (v: boolean) => void;
}) {
  const skillsActive = facetSkillIds !== null;
  const refsActive = facetRefIds !== null;

  const isSkillChecked = (id: string) => !skillsActive || facetSkillIds!.has(id);
  const isRefChecked = (id: string) => !refsActive || facetRefIds!.has(id);

  const toggleSkill = (id: string) => {
    const current = skillsActive ? new Set(facetSkillIds!) : new Set(skills.map((s) => s.id));
    if (current.has(id)) current.delete(id);
    else current.add(id);
    onSkillsChange(current);
  };
  const toggleRef = (id: string) => {
    const current = refsActive ? new Set(facetRefIds!) : new Set(refIds);
    if (current.has(id)) current.delete(id);
    else current.add(id);
    onRefsChange(current);
  };

  const skillCount = skillsActive ? facetSkillIds!.size : skills.length;
  const refCount = refsActive ? facetRefIds!.size : refIds.length;

  if (collapsed) {
    return (
      <button
        onClick={() => onCollapsedChange(false)}
        title="Show facets panel"
        style={{
          position: "absolute",
          top: 12,
          right: 12,
          padding: "6px 10px",
          fontSize: 11,
          fontWeight: 600,
          borderRadius: 6,
          border: "1px solid var(--dt-color-border-default)",
          background: "var(--dt-color-background-base-default)",
          color: "var(--dt-color-text-primary)",
          cursor: "pointer",
          zIndex: 10,
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
        }}
      >
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M3 12h18M3 18h18" /></svg>
        Facets
      </button>
    );
  }

  const sectionHeader = (
    label: string,
    count: number,
    total: number,
    active: boolean,
    onAll: () => void,
    onNone: () => void,
  ) => (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 12px", borderBottom: "1px solid var(--dt-color-border-default)" }}>
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: active ? "#1496FF" : "var(--dt-color-text-secondary)" }}>
        {label} <span style={{ fontWeight: 500, marginLeft: 4, color: "var(--dt-color-text-secondary)" }}>· {count}/{total}</span>
      </div>
      <div style={{ display: "flex", gap: 4 }}>
        <button
          onClick={onAll}
          style={{ background: "transparent", border: "1px solid var(--dt-color-border-default)", color: "var(--dt-color-text-secondary)", borderRadius: 3, padding: "2px 6px", fontSize: 10, cursor: "pointer" }}
        >
          All
        </button>
        <button
          onClick={onNone}
          style={{ background: "transparent", border: "1px solid var(--dt-color-border-default)", color: "var(--dt-color-text-secondary)", borderRadius: 3, padding: "2px 6px", fontSize: 10, cursor: "pointer" }}
        >
          None
        </button>
      </div>
    </div>
  );

  return (
    <div
      style={{
        position: "absolute",
        top: 12,
        right: 12,
        bottom: 12,
        width: 260,
        display: "flex",
        flexDirection: "column",
        background: "var(--dt-color-background-base-default)",
        border: "1px solid var(--dt-color-border-default)",
        borderRadius: 8,
        boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
        zIndex: 10,
        overflow: "hidden",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 12px", borderBottom: "1px solid var(--dt-color-border-default)" }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "var(--dt-color-text-primary)" }}>Facets</div>
        <button
          onClick={() => onCollapsedChange(true)}
          title="Hide facets panel"
          style={{ background: "transparent", border: "none", color: "var(--dt-color-text-secondary)", cursor: "pointer", padding: 2, display: "inline-flex" }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9l6 6 6-6" /></svg>
        </button>
      </div>

      <div style={{ flex: 1, overflowY: "auto", minHeight: 0 }}>
        {sectionHeader(
          "Skills",
          skillCount,
          skills.length,
          skillsActive,
          () => onSkillsChange(null),
          () => onSkillsChange(new Set()),
        )}
        <div>
          {skills.map((s) => (
            <label
              key={s.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "5px 12px",
                fontSize: 12,
                color: "var(--dt-color-text-primary)",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={isSkillChecked(s.id)}
                onChange={() => toggleSkill(s.id)}
                style={{ accentColor: "#1496FF", cursor: "pointer" }}
              />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</span>
            </label>
          ))}
        </div>

        {refIds.length > 0 && sectionHeader(
          "References",
          refCount,
          refIds.length,
          refsActive,
          () => onRefsChange(null),
          () => onRefsChange(new Set()),
        )}
        <div>
          {refIds.map((id) => (
            <label
              key={id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "5px 12px",
                fontSize: 12,
                color: "var(--dt-color-text-primary)",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={isRefChecked(id)}
                onChange={() => toggleRef(id)}
                style={{ accentColor: "#9C67D7", cursor: "pointer" }}
              />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{id.replace(/^ref:/, "")}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Page shell ────────────────────────────────────────────────────────────────
export const TopologyPage = () => {
  const navigate = useNavigate();

  const [skills, setSkills] = useState<Skill[]>([]);
  const [graphEdges, setGraphEdges] = useState<StoredGraphEdge[]>([]);
  const [clusters, setClusters] = useState<StoredCluster[]>([]);
  const [persistCounts, setPersistCounts] = useState<Record<string, number>>({});
  const [totalPrompts, setTotalPrompts] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMsg, setLoadingMsg] = useState("Loading skills…");
  const [coldStart, setColdStart] = useState(false);

  // Toolbar state
  const [pmiThreshold, setPmiThreshold] = useState(0.4);
  const [showIsolated, setShowIsolated] = useState(true);
  const [showClusters, setShowClusters] = useState(false);
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterSource, setFilterSource] = useState("all");
  const [nodeSearch, setNodeSearch] = useState("");
  const [edgeTypeFilter, setEdgeTypeFilter] = useState(["co_occurs_with", "depends_on", "references"]);

  const allCategories = useMemo(() => [...new Set(skills.map((s) => s.category).filter(Boolean) as string[])], [skills]);
  const allSources = useMemo(() => [...new Set(skills.map((s) => s.source))], [skills]);

  const onSeedPrompt = useCallback(
    (ids: string[]) => {
      navigate("/prompt", { state: { preSelectedSkillIds: ids } });
    },
    [navigate]
  );

  const recompute = useCallback(
    async (loadedSkills: Skill[], loadedHistory: ReturnType<typeof loadPrompts> extends Promise<infer T> ? T : never) => {
      setLoadingMsg("Computing co-occurrence matrix…");
      const coMatrix = buildCooccurrenceMatrix(loadedHistory);
      const pmi = computePMI(coMatrix);
      const edges = buildEdgeTable(loadedSkills, pmi, coMatrix);
      const clusterResult = detectClusters(edges, loadedSkills.map((s) => s.id), pmiThreshold);

      // Compute persist counts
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

      setGraphEdges(edges);
      setClusters(clusterResult);
    },
    [pmiThreshold]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoadingMsg("Loading skills…");
        const [loadedSkills, loadedHistory, loadedEdges, loadedClusters, settings] =
          await Promise.all([
            listSkills(),
            loadPrompts(),
            loadGraphEdges(),
            loadGraphClusters(),
            loadSettings(),
          ]);

        if (cancelled) return;
        setSkills(loadedSkills);
        setPmiThreshold(settings.pmiThreshold ?? 0.4);
        setShowIsolated(settings.showIsolatedNodes ?? true);

        // Compute persist counts from history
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
          // Still show declared edges
          if (loadedEdges.length === 0) {
            const emptyMatrix = { matrix: {}, skill_frequency: {}, total_prompts: 0, computed_at: new Date().toISOString() };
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
    return () => { cancelled = true; };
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
    setEdgeTypeFilter((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 56px)", overflow: "hidden" }}>
      <div style={{ padding: "12px 24px", borderBottom: "1px solid var(--dt-color-border-default)", background: "var(--dt-color-background-base-default)", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <PageTitle title="Skill Topology" />

          <div style={{ display: "flex", alignItems: "center", gap: 8, marginLeft: "auto", flexWrap: "wrap" }}>
            {/* Search */}
            <input
              type="text"
              value={nodeSearch}
              onChange={(e) => setNodeSearch(e.target.value)}
              placeholder="Search skills…"
              style={{
                ...selectStyle,
                fontSize: 11,
                padding: "3px 8px",
                width: 140,
                outline: "none",
              }}
            />

            {/* Category filter */}
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              style={{ ...selectStyle, fontSize: 11 }}
            >
              <option value="all">All Categories</option>
              {allCategories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>

            {/* Source filter */}
            <select
              value={filterSource}
              onChange={(e) => setFilterSource(e.target.value)}
              style={{ ...selectStyle, fontSize: 11 }}
            >
              <option value="all">All Sources</option>
              {allSources.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>

            {/* Edge type toggles */}
            {[
              { type: "co_occurs_with", label: "Co-occurs", color: "#1496FF" },
              { type: "depends_on", label: "Depends", color: "#73BE28" },
              { type: "references", label: "Refs", color: "#9C67D7" },
            ].map(({ type, label, color }) => (
              <button
                key={type}
                onClick={() => toggleEdgeType(type)}
                style={{
                  padding: "3px 8px",
                  fontSize: 11,
                  fontWeight: 600,
                  borderRadius: 4,
                  border: `1px solid ${edgeTypeFilter.includes(type) ? color : "var(--dt-color-border-default)"}`,
                  background: edgeTypeFilter.includes(type) ? `${color}22` : "transparent",
                  color: edgeTypeFilter.includes(type) ? color : "var(--dt-color-text-secondary)",
                  cursor: "pointer",
                }}
              >
                {label}
              </button>
            ))}

            {/* PMI threshold */}
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span
                title={PMI_TOOLTIP}
                style={{ fontSize: 11, color: "var(--dt-color-text-secondary)", whiteSpace: "nowrap", cursor: "help", borderBottom: "1px dotted var(--dt-color-text-secondary)" }}
              >
                PMI ≥
              </span>
              <input
                type="range"
                min={0} max={1} step={0.05}
                value={pmiThreshold}
                onChange={(e) => setPmiThreshold(parseFloat(e.target.value))}
                style={{ width: 80 }}
              />
              <span style={{ fontSize: 11, color: "var(--dt-color-text-primary)", minWidth: 28 }}>{pmiThreshold.toFixed(2)}</span>
            </div>

            {/* Isolated nodes toggle */}
            <button
              onClick={() => setShowIsolated((v) => !v)}
              style={{
                padding: "3px 8px",
                fontSize: 11,
                fontWeight: 600,
                borderRadius: 4,
                border: `1px solid ${showIsolated ? "#BEDF2A" : "var(--dt-color-border-default)"}`,
                background: showIsolated ? "rgba(190,223,42,0.12)" : "transparent",
                color: showIsolated ? "#BEDF2A" : "var(--dt-color-text-secondary)",
                cursor: "pointer",
              }}
            >
              Isolated
            </button>

            {/* Cluster hulls toggle */}
            <button
              onClick={() => setShowClusters((v) => !v)}
              title="Show auto-detected cluster hulls (dashed polygons around tightly connected groups)"
              style={{
                padding: "3px 8px",
                fontSize: 11,
                fontWeight: 600,
                borderRadius: 4,
                border: `1px solid ${showClusters ? "#1496FF" : "var(--dt-color-border-default)"}`,
                background: showClusters ? "rgba(20,150,255,0.12)" : "transparent",
                color: showClusters ? "#1496FF" : "var(--dt-color-text-secondary)",
                cursor: "pointer",
              }}
            >
              Clusters
            </button>

            {/* Recompute */}
            <button
              onClick={handleRecompute}
              disabled={loading}
              style={{
                padding: "3px 10px",
                fontSize: 11,
                fontWeight: 600,
                borderRadius: 4,
                border: "1px solid var(--dt-color-border-default)",
                background: "var(--dt-color-background-base-raised)",
                color: "var(--dt-color-text-primary)",
                cursor: loading ? "wait" : "pointer",
              }}
            >
              {loading ? "Computing…" : "↺ Recompute"}
            </button>
          </div>
        </div>
      </div>

      {coldStart && (
        <div style={{
          margin: "8px 24px 0",
          padding: "8px 12px",
          background: "rgba(190,223,42,0.1)",
          border: "1px solid rgba(190,223,42,0.4)",
          borderRadius: 6,
          fontSize: 12,
          color: "var(--dt-color-text-secondary)",
          flexShrink: 0,
        }}>
          Behavioral edges require at least 3 saved system prompts with skill references. Showing declared dependencies only.
        </div>
      )}

      {loading ? (
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 12 }}>
          <div style={{ fontSize: 13, color: "var(--dt-color-text-secondary)" }}>{loadingMsg}</div>
        </div>
      ) : (
        <div style={{ flex: 1, position: "relative" }}>
          <ReactFlowProvider>
            <TopologyCanvas
              skills={skills}
              graphEdges={graphEdges}
              clusters={clusters}
              persistCounts={persistCounts}
              totalPrompts={totalPrompts}
              pmiThreshold={pmiThreshold}
              showIsolated={showIsolated}
              showClusters={showClusters}
              filterCategory={filterCategory}
              filterSource={filterSource}
              nodeSearch={nodeSearch}
              edgeTypeFilter={edgeTypeFilter}
              onSeedPrompt={onSeedPrompt}
            />
          </ReactFlowProvider>
        </div>
      )}
    </div>
  );
};

const selectStyle: React.CSSProperties = {
  background: "#0c1220",
  border: "1px solid var(--dt-color-border-default)",
  color: "var(--dt-color-text-primary)",
  borderRadius: 4,
  padding: "3px 6px",
  cursor: "pointer",
  colorScheme: "dark",
};
