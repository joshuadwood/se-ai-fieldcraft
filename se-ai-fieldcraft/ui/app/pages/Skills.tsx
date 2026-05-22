import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@dynatrace/strato-components/buttons";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import { Select } from "@dynatrace/strato-components/forms";
import { ProgressBar } from "@dynatrace/strato-components/content";
import { computeTokenWeight, isSkillFile, parseSkillFile, scanToolTargets } from "../../lib/skillParser";
import {
  debugListAllDocuments,
  deleteSkill,
  listSkills,
  loadAnthropicKey,
  loadDownloadEvents,
  loadSettings,
  patchSkill,
  saveSkill,
  setSkillVisibility,
  type AppSettings,
  type DownloadEvent,
  type Skill,
  type SkillReference,
} from "../../lib/storage";
import {
  DEFAULT_ANTHROPIC_MODEL,
  enrichContextTriggers,
  enrichDependsOn,
  type EnrichConfig,
} from "../../lib/anthropicEnrich";
import { Section } from "../components/Section";
import { Panel, Badge } from "../components/Panel";
import { Kpi } from "../components/Kpi";
import { PageTitle } from "../components/PageTitle";
import { VersionHistoryModal } from "../components/VersionHistoryModal";
import { downloadAllSkillsZip, downloadSkillZip } from "../../lib/skillDownload";

function useDarkMode(): boolean {
  const [dark, setDark] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = (e: MediaQueryListEvent) => setDark(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);
  return dark;
}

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

const CHART_COLORS = ["#1496FF", "#9C67D7", "#73BE28", "#BEDF2A", "#FF9F40", "#FF6B6B", "#4ECDC4", "#A8E6CF"];

interface FileWithPath extends File {
  webkitRelativePath: string;
}

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function bytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

const TIME_RANGE_OPTIONS = [
  { label: "All time", value: "all" },
  { label: "Last 2 hours", value: "2h" },
  { label: "Last 6 hours", value: "6h" },
  { label: "Last 24 hours", value: "24h" },
  { label: "Last 7 days", value: "7d" },
  { label: "Last 30 days", value: "30d" },
  { label: "Last 90 days", value: "90d" },
  { label: "Last 365 days", value: "365d" },
];

function timeRangeMs(value: string): number | null {
  const map: Record<string, number> = {
    "2h": 2 * 3600000,
    "6h": 6 * 3600000,
    "24h": 24 * 3600000,
    "7d": 7 * 86400000,
    "30d": 30 * 86400000,
    "90d": 90 * 86400000,
    "365d": 365 * 86400000,
  };
  return map[value] ?? null;
}

// Bar chart: uploads per day over the selected time window (or last 14 days for "all")
function UploadsBarChart({ skills, timeRange }: { skills: Skill[]; timeRange: string }) {
  const rangeMs = timeRangeMs(timeRange);
  const now = Date.now();

  let bucketMs: number;
  let bucketCount: number;
  if (!rangeMs || rangeMs > 30 * 86400000) {
    bucketMs = 86400000;
    bucketCount = 14;
  } else if (rangeMs <= 6 * 3600000) {
    bucketMs = 3600000;
    bucketCount = Math.ceil(rangeMs / 3600000);
  } else if (rangeMs <= 86400000) {
    bucketMs = 3600000;
    bucketCount = 24;
  } else {
    bucketMs = 86400000;
    bucketCount = Math.ceil(rangeMs / 86400000);
  }

  const windowMs = bucketMs * bucketCount;
  // Track skills per bucket for rich tooltips
  const bucketSkills: Skill[][] = Array.from({ length: bucketCount }, () => []);

  for (const skill of skills) {
    const age = now - new Date(skill.uploadedAt).getTime();
    if (age > windowMs) continue;
    const idx = bucketCount - 1 - Math.floor(age / bucketMs);
    if (idx >= 0 && idx < bucketCount) bucketSkills[idx].push(skill);
  }

  const buckets = bucketSkills.map((s) => s.length);
  const max = Math.max(...buckets, 1);
  const W = 260;
  const H = 80;
  const padX = 4;
  const padBottom = 20;
  const chartH = H - padBottom;
  const barSlot = (W - padX * 2) / bucketCount;
  const barW = Math.max(barSlot - 2, 2);
  const labelEvery = bucketCount <= 7 ? 1 : bucketCount <= 14 ? 2 : 7;

  return (
    <div
      style={{
        background: "var(--dt-color-background-container-default)",
        border: "1px solid var(--dt-color-border-default)",
        borderLeft: "3px solid #73BE28",
        borderRadius: 6,
        padding: "12px 16px",
        flex: "2 1 260px",
        minWidth: 220,
        display: "flex",
        flexDirection: "column",
        gap: 4,
      }}
    >
      <span style={{ color: "var(--dt-color-text-secondary)", fontSize: 10, fontWeight: 500, letterSpacing: 1.5, textTransform: "uppercase" }}>
        Uploads Over Time
      </span>
      <svg width={W} height={H} style={{ display: "block", marginTop: 4 }}>
        {bucketSkills.map((skillsInBucket, i) => {
          const count = skillsInBucket.length;
          const barH = Math.max((count / max) * chartH, count > 0 ? 2 : 0);
          const x = padX + i * barSlot;
          const y = chartH - barH;
          const showLabel = i % labelEvery === 0;
          const ts = new Date(now - (bucketCount - 1 - i) * bucketMs);
          const label = bucketMs < 86400000
            ? ts.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
            : ts.toLocaleDateString(undefined, { month: "numeric", day: "numeric" });
          // Build rich tooltip
          const catCounts = new Map<string, number>();
          for (const s of skillsInBucket) {
            const c = s.category || "General";
            catCounts.set(c, (catCounts.get(c) ?? 0) + 1);
          }
          const catLines = Array.from(catCounts.entries())
            .sort((a, b) => b[1] - a[1])
            .map(([c, n]) => `  ${n} ${c}`)
            .join("\n");
          const tooltipText = count === 0
            ? `${label}: no uploads`
            : `${label}: ${count} upload${count !== 1 ? "s" : ""}\n${catLines}`;
          return (
            <g key={i}>
              <rect x={x} y={y} width={barW} height={barH} fill="#73BE28" rx={1} opacity={0.85} />
              {showLabel && (
                <text x={x + barW / 2} y={H - 4} textAnchor="middle" fontSize={9} fill="#888">
                  {label}
                </text>
              )}
              <title>{tooltipText}</title>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// Donut chart: skills by category
function CategoryPieChart({ skills }: { skills: Skill[] }) {
  const [hoveredCat, setHoveredCat] = useState<string | null>(null);
  const counts = new Map<string, number>();
  for (const s of skills) {
    const cat = s.category || "General";
    counts.set(cat, (counts.get(cat) ?? 0) + 1);
  }
  const entries = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  const total = skills.length;

  const cx = 44, cy = 44, R = 38, r = 22;
  let angle = -Math.PI / 2;

  const segments = entries.map(([cat, count], i) => {
    const frac = count / total;
    const start = angle;
    const end = angle + frac * 2 * Math.PI;
    angle = end;
    const large = frac > 0.5 ? 1 : 0;
    const x1 = cx + R * Math.cos(start), y1 = cy + R * Math.sin(start);
    const x2 = cx + R * Math.cos(end), y2 = cy + R * Math.sin(end);
    const ix1 = cx + r * Math.cos(start), iy1 = cy + r * Math.sin(start);
    const ix2 = cx + r * Math.cos(end), iy2 = cy + r * Math.sin(end);
    return {
      path: `M ${ix1} ${iy1} L ${x1} ${y1} A ${R} ${R} 0 ${large} 1 ${x2} ${y2} L ${ix2} ${iy2} A ${r} ${r} 0 ${large} 0 ${ix1} ${iy1} Z`,
      color: CHART_COLORS[i % CHART_COLORS.length],
      cat,
      count,
    };
  });

  return (
    <div
      style={{
        background: "var(--dt-color-background-container-default)",
        border: "1px solid var(--dt-color-border-default)",
        borderLeft: "3px solid #BEDF2A",
        borderRadius: 6,
        padding: "12px 16px",
        flex: "2 1 280px",
        minWidth: 240,
        display: "flex",
        flexDirection: "column",
        gap: 4,
      }}
    >
      <span style={{ color: "var(--dt-color-text-secondary)", fontSize: 10, fontWeight: 500, letterSpacing: 1.5, textTransform: "uppercase" }}>
        Skills by Category
      </span>
      {total === 0 ? (
        <Text color="secondary" style={{ fontSize: 12 }}>No skills yet</Text>
      ) : (
        <Flex gap={12} alignItems="center">
          <svg width={88} height={88} style={{ flexShrink: 0 }}>
            {segments.map((seg, i) => (
              <path
                key={i}
                d={seg.path}
                fill={seg.color}
                opacity={hoveredCat && hoveredCat !== seg.cat ? 0.25 : 1}
                style={{ transition: "opacity 120ms" }}
              >
                <title>{seg.cat}: {seg.count}</title>
              </path>
            ))}
            <text x={cx} y={cy + 5} textAnchor="middle" fill="white" fontSize={13} fontWeight={700}>
              {total}
            </text>
          </svg>
          <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
            {entries.slice(0, 6).map(([cat, count], i) => (
              <div
                key={cat}
                style={{ display: "flex", alignItems: "center", gap: 5, cursor: "default", opacity: hoveredCat && hoveredCat !== cat ? 0.4 : 1, transition: "opacity 120ms" }}
                onMouseEnter={() => setHoveredCat(cat)}
                onMouseLeave={() => setHoveredCat(null)}
              >
                <div style={{ width: 8, height: 8, borderRadius: 2, background: CHART_COLORS[i % CHART_COLORS.length], flexShrink: 0 }} />
                <span style={{ color: "var(--dt-color-text-secondary)", fontSize: 11, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {count} {cat}
                </span>
              </div>
            ))}
          </div>
        </Flex>
      )}
    </div>
  );
}

function DownloadSparkline({ events }: { events: DownloadEvent[] }) {
  const DAYS = 14;
  const now = Date.now();
  const buckets = Array<number>(DAYS).fill(0);
  for (const e of events) {
    const dayIdx = DAYS - 1 - Math.floor((now - new Date(e.timestamp).getTime()) / 86400000);
    if (dayIdx >= 0 && dayIdx < DAYS) buckets[dayIdx]++;
  }
  const max = Math.max(...buckets, 1);
  const W = 100, H = 20;
  const pts = buckets.map((v, i) =>
    `${((i / (DAYS - 1)) * W).toFixed(1)},${(H - (v / max) * (H - 2)).toFixed(1)}`
  ).join(" ");
  return (
    <svg width={W} height={H} style={{ display: "block", flexShrink: 0 }}>
      <polygon points={`0,${H} ${pts} ${W},${H}`} fill="#1496FF22" />
      <polyline points={pts} fill="none" stroke="#1496FF" strokeWidth={1.5} strokeLinejoin="round" />
    </svg>
  );
}

function SkillCard({
  skill,
  categories,
  platforms,
  downloadEvents,
  onDelete,
  onCategoryChange,
  onPlatformChange,
  onPinToggle,
  onVisibilityToggle,
  onHistoryClick,
  onDownload,
}: {
  skill: Skill;
  categories: string[];
  platforms: string[];
  downloadEvents: DownloadEvent[];
  onDelete: (id: string) => void;
  onCategoryChange: (id: string, category: string) => void;
  onPlatformChange: (id: string, platform: string) => void;
  onPinToggle: (id: string, pinned: boolean) => void;
  onVisibilityToggle: (id: string, isPublic: boolean) => void;
  onHistoryClick: (skill: Skill) => void;
  onDownload: (skillId: string) => void;
}) {
  const [editingCat, setEditingCat] = useState(false);
  const [editingPlatform, setEditingPlatform] = useState(false);
  const [togglingVisibility, setTogglingVisibility] = useState(false);
  const isDark = useDarkMode();
  const cardBg = isDark ? "#161B27" : "#F2F4F7";
  const color = colorFor(skill.source);

  const daysSinceUpdate = Math.floor(
    (Date.now() - Date.parse(skill.versionedAt ?? skill.uploadedAt)) / 86400000
  );

  return (
    <Panel
      title={skill.name}
      subtitle={skill.description}
      accentColor={skill.pinned ? "#D63C3C" : color}
      badges={
        <>
          {skill.pinned && (
            <span title="Mandatory skill" style={{ color: "#D63C3C", fontSize: 13, lineHeight: 1 }}>!</span>
          )}
          <Badge label={skill.source} color={color} />
          {/* Domain / Category inline edit */}
          {editingCat ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Select
                value={skill.category ?? "General"}
                onChange={(v) => {
                  onCategoryChange(skill.id, (v as string) ?? "General");
                  setEditingCat(false);
                }}
              >
                <Select.Trigger width="140px" />
                <Select.Content width="content">
                  {categories.map((c) => (
                    <Select.Option key={c} value={c}>{c}</Select.Option>
                  ))}
                </Select.Content>
              </Select>
              <button
                onClick={() => setEditingCat(false)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--dt-color-text-secondary)", fontSize: 12, padding: "0 2px" }}
              >
                ✕
              </button>
            </span>
          ) : (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
              {skill.category && <Badge label={skill.category} />}
              <button
                onClick={() => setEditingCat(true)}
                title="Edit domain"
                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--dt-color-text-secondary)", fontSize: 11, padding: "0 2px", lineHeight: 1 }}
              >
                ✎
              </button>
            </span>
          )}
          {/* Platform inline edit */}
          {editingPlatform ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Select
                value={skill.platform ?? ""}
                onChange={(v) => {
                  onPlatformChange(skill.id, (v as string) ?? "");
                  setEditingPlatform(false);
                }}
              >
                <Select.Trigger width="140px" />
                <Select.Content width="content">
                  <Select.Option value="">No platform</Select.Option>
                  {platforms.map((p) => (
                    <Select.Option key={p} value={p}>{p}</Select.Option>
                  ))}
                </Select.Content>
              </Select>
              <button
                onClick={() => setEditingPlatform(false)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--dt-color-text-secondary)", fontSize: 12, padding: "0 2px" }}
              >
                ✕
              </button>
            </span>
          ) : (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
              {skill.platform && <Badge label={skill.platform} color="#4ECDC4" />}
              <button
                onClick={() => setEditingPlatform(true)}
                title="Edit platform"
                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--dt-color-text-secondary)", fontSize: 11, padding: "0 2px", lineHeight: 1 }}
              >
                ⊕
              </button>
            </span>
          )}
          {skill.model && <Badge label={skill.model} />}
          <span
            onClick={(e) => { e.stopPropagation(); onHistoryClick(skill); }}
            title="View version history"
            style={{ cursor: "pointer" }}
          >
            <Badge label={`v${skill.version ?? "1.0"}`} color="#9C67D7" />
          </span>
          {(skill.references?.length ?? 0) > 0 && (
            <Badge label={`${skill.references!.length} ref${skill.references!.length !== 1 ? "s" : ""}`} color="#BEDF2A" />
          )}
          {daysSinceUpdate > 30 && (
            <span
              title={`Last updated ${daysSinceUpdate} days ago`}
              style={{
                background: "rgba(255,159,64,0.18)",
                border: "1px solid #FF9F40",
                color: "#FF9F40",
                borderRadius: 3,
                padding: "1px 5px",
                fontSize: 10,
                fontWeight: 600,
                letterSpacing: 0.3,
                whiteSpace: "nowrap",
              }}
            >
              ⏱ {daysSinceUpdate}d
            </span>
          )}
          <button
            onClick={async () => {
              if (togglingVisibility) return;
              setTogglingVisibility(true);
              try {
                await onVisibilityToggle(skill.id, !skill.isPublic);
              } finally {
                setTogglingVisibility(false);
              }
            }}
            title={skill.isPublic ? "Public — click to make private" : "Private — click to make public"}
            disabled={togglingVisibility}
            style={{
              background: skill.isPublic ? "rgba(115,190,40,0.15)" : "rgba(150,150,150,0.12)",
              border: `1px solid ${skill.isPublic ? "#73BE28" : "var(--dt-color-border-default)"}`,
              color: skill.isPublic ? "#73BE28" : "var(--dt-color-text-secondary)",
              borderRadius: 3,
              padding: "1px 6px",
              fontSize: 10,
              fontWeight: 600,
              letterSpacing: 0.3,
              cursor: togglingVisibility ? "wait" : "pointer",
              whiteSpace: "nowrap",
            }}
          >
            {skill.isPublic ? "🌐 Public" : "🔒 Private"}
          </button>
        </>
      }
      style={{ flex: "1 1 320px", maxWidth: 480, background: cardBg }}
    >
      {(skill.tags.length > 0 || skill.tools.length > 0) && (
        <Flex gap={4} flexWrap="wrap">
          {skill.tags.map((t) => (
            <Badge key={`tag-${t}`} label={`#${t}`} />
          ))}
          {skill.tools.map((t) => (
            <Badge key={`tool-${t}`} label={`tool: ${t}`} />
          ))}
        </Flex>
      )}
      {(skill.context_triggers?.length ?? 0) > 0 ? (
        <ul style={{ margin: 0, padding: "0 0 0 16px", color: "var(--dt-color-text-secondary)", fontSize: 12, lineHeight: 1.6 }}>
          {skill.context_triggers!.map((t, i) => <li key={i}>{t}</li>)}
        </ul>
      ) : skill.summary ? (
        <ul style={{ margin: 0, padding: "0 0 0 16px", color: "var(--dt-color-text-secondary)", fontSize: 12, lineHeight: 1.6 }}>
          {skill.summary.split("\n").filter(Boolean).map((line, i) => (
            <li key={i}>{line.startsWith("• ") ? line.slice(2) : line}</li>
          ))}
        </ul>
      ) : null}
      <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "3px 10px", fontSize: 11, marginTop: 4 }}>
        <span style={{ color: "#BEDF2A", fontWeight: 700, fontSize: 10, letterSpacing: 0.5, textTransform: "uppercase" }}>Token Weight</span>
        <span style={{ color: "var(--dt-color-text-primary)" }}>
          ~{(skill.token_weight ?? computeTokenWeight(skill.content)).toLocaleString()} tokens
        </span>
        <span style={{ color: "#1496FF", fontWeight: 700, fontSize: 10, letterSpacing: 0.5, textTransform: "uppercase" }}>Tool Targets</span>
        <span style={{ color: "var(--dt-color-text-primary)" }}>
          {(skill.tool_targets?.length ?? 0) > 0 ? skill.tool_targets!.join(", ") : "None"}
        </span>
        <span style={{ color: "#73BE28", fontWeight: 700, fontSize: 10, letterSpacing: 0.5, textTransform: "uppercase" }}>Dependencies</span>
        <span style={{ color: "var(--dt-color-text-primary)" }}>
          {(skill.depends_on?.length ?? 0) > 0 ? skill.depends_on!.join(", ") : "None"}
        </span>
        <span style={{ color: "#9C67D7", fontWeight: 700, fontSize: 10, letterSpacing: 0.5, textTransform: "uppercase" }}>Downloads</span>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ color: "var(--dt-color-text-primary)", fontFamily: "monospace", fontSize: 12, minWidth: 24 }}>
            {downloadEvents.length}
          </span>
          {downloadEvents.length > 0 && <DownloadSparkline events={downloadEvents} />}
        </div>
      </div>
      <Flex flexDirection="column" gap={6} style={{ marginTop: 4 }}>
        <Text color="secondary" style={{ fontSize: 11 }}>
          {new Date(skill.uploadedAt).toLocaleString()} · {skill.bodyLineCount} lines ·{" "}
          {bytes(skill.content.length)}
        </Text>
        <Flex gap={6}>
          <Button as={Link} to={`/skills/${skill.id}`} variant="default">
            Details →
          </Button>
          <Button variant="default" onClick={() => {
            downloadSkillZip(skill);
            onDownload(skill.id);
          }}>
            ↓ Download
          </Button>
          <Button
            variant="default"
            onClick={() => onPinToggle(skill.id, !skill.pinned)}
            title={skill.pinned ? "Unmark as important" : "Mark as important"}
            style={{ color: skill.pinned ? "#D63C3C" : undefined, borderColor: skill.pinned ? "#D63C3C" : undefined }}
          >
            {skill.pinned ? "! Unpin" : "📌 Pin"}
          </Button>
          <Button
            variant="emphasized"
            color="critical"
            onClick={() => onDelete(skill.id)}
          >
            Remove
          </Button>
        </Flex>
      </Flex>
    </Panel>
  );
}

interface ToastMessage {
  id: string;
  level: "error" | "success";
  text: string;
}

export const SkillsPage = () => {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [anthropicKey, setAnthropicKey] = useState<string | null>(null);
  const [source, setSource] = useState("Claude Code");
  const [customSource, setCustomSource] = useState("");
  const [filterSource, setFilterSource] = useState<string>("all");
  const [filterCategory, setFilterCategory] = useState<string>("all");
  const [filterPlatform, setFilterPlatform] = useState<string>("all");
  const [filterToolTarget, setFilterToolTarget] = useState<string>("all");
  const [filterDependency, setFilterDependency] = useState<string>("all");
  const [backfilling, setBackfilling] = useState(false);
  const [maxTokenWeightFilter, setMaxTokenWeightFilter] = useState<number>(0);
  const [timeRange, setTimeRange] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [debugLog, setDebugLog] = useState<string[]>([]);
  const [showDebug, setShowDebug] = useState(false);
  const [savingCategory, setSavingCategory] = useState<string | null>(null);
  const [recursive, setRecursive] = useState(false);
  const [historySkill, setHistorySkill] = useState<Skill | null>(null);
  const [downloadEvents, setDownloadEvents] = useState<DownloadEvent[]>([]);
  const [showDownloadAllConfirm, setShowDownloadAllConfirm] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [downloadAllProgress, setDownloadAllProgress] = useState<[number, number] | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const log = useCallback((msg: string) => {
    const stamp = new Date().toLocaleTimeString();
    setDebugLog((prev) => [...prev, `[${stamp}] ${msg}`].slice(-200));
    console.log("[Skills]", msg);
  }, []);

  const pushToast = useCallback((level: ToastMessage["level"], text: string) => {
    const id = uid();
    setToasts((prev) => [...prev, { id, level, text }]);
    setTimeout(
      () => setToasts((prev) => prev.filter((t) => t.id !== id)),
      level === "error" ? 8000 : 4000
    );
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    log("listSkills() →");
    try {
      const data = await listSkills();
      log(`listSkills() returned ${data.length} skill(s)`);
      setSkills(data);
    } catch (e) {
      log(`listSkills() FAILED: ${String(e)}`);
      pushToast("error", `Failed to load skills: ${String(e)}`);
    } finally {
      setLoading(false);
    }
  }, [pushToast, log]);

  useEffect(() => {
    log("Loading settings…");
    loadSettings()
      .then((s) => {
        log(`Settings loaded: ${s.sources.length} sources, default="${s.defaultSource}"`);
        setSettings(s);
        setSource(s.defaultSource);
      })
      .catch((e) => log(`Settings load failed: ${String(e)}`));
    loadAnthropicKey()
      .then((k) => {
        if (k) log("Anthropic API key loaded — enrichment enabled.");
        setAnthropicKey(k);
      })
      .catch((e) => log(`Anthropic key load failed: ${String(e)}`));
    loadDownloadEvents()
      .then(setDownloadEvents)
      .catch((e) => log(`Download events load failed: ${String(e)}`));
    refresh();
  }, [refresh, log]);

  const handleFiles = useCallback(
    async (files: FileList) => {
      const all = Array.from(files as unknown as FileWithPath[]);
      log(`File picker returned ${all.length} file(s)`);
      if (all.length > 0) {
        log(
          `First few paths: ${all
            .slice(0, 5)
            .map((f) => f.webkitRelativePath || f.name)
            .join(", ")}`
        );
      }

      const skillFiles = all.filter((f) => {
        const path = f.webkitRelativePath || f.name;
        if (!isSkillFile(path)) return false;
        if (!recursive) {
          // Only accept files exactly one folder deep: "folder/SKILL.md"
          const parts = path.split("/").filter(Boolean);
          if (parts.length > 2) return false;
        }
        return true;
      });
      log(`Matched ${skillFiles.length} SKILL.md file(s) (recursive=${recursive})`);

      // Build map: skill folder path → reference files
      const referencesByFolder = new Map<string, FileWithPath[]>();
      for (const f of all) {
        const p = f.webkitRelativePath || f.name;
        const refIdx = p.toLowerCase().indexOf("/references/");
        if (refIdx !== -1) {
          const folder = p.slice(0, refIdx);
          if (!referencesByFolder.has(folder)) referencesByFolder.set(folder, []);
          referencesByFolder.get(folder)!.push(f);
        }
      }
      log(`Found reference files in ${referencesByFolder.size} folder(s)`);

      if (skillFiles.length === 0) {
        pushToast(
          "error",
          "No SKILL.md files found. A skill folder should contain a SKILL.md file."
        );
        return;
      }

      const effectiveSource =
        source === "Other" && customSource.trim()
          ? customSource.trim()
          : source;
      log(`Effective source: "${effectiveSource}"`);

      setSaving(true);
      let succeeded = 0;
      const failures: string[] = [];

      for (const file of skillFiles) {
        const path = file.webkitRelativePath || file.name;
        try {
          log(`  → reading ${path}`);
          const text = await file.text();
          log(`    text length=${text.length}`);
          const parsed = parseSkillFile(file.name, text, path);
          log(
            `    parsed name="${parsed.name}", desc="${parsed.description.slice(0, 60)}…"`
          );
          const tokenWeight = computeTokenWeight(text);
          const toolTargets = scanToolTargets(text);
          log(`    token_weight=${tokenWeight}, tool_targets=[${toolTargets.join(", ")}]`);

          // Collect references/ files for this skill's folder
          const skillFolder = path.split("/").slice(0, -1).join("/");
          const refFiles = referencesByFolder.get(skillFolder) ?? [];
          const references: SkillReference[] = [];
          for (const rf of refFiles) {
            const rfPath = rf.webkitRelativePath || rf.name;
            try {
              const rfContent = await rf.text();
              const rfFilename = rfPath.split("/").pop() ?? rfPath;
              const rfRelPath = rfPath.replace(`${skillFolder}/references/`, "");
              references.push({ filename: rfFilename, path: rfRelPath, content: rfContent });
            } catch (e) {
              log(`    ⚠ failed to read reference ${rfPath}: ${String(e)}`);
            }
          }
          if (references.length > 0) log(`    ${references.length} reference file(s) found`);

          const skill: Skill = {
            id: "",
            name: parsed.name,
            description: parsed.description,
            source: effectiveSource,
            category: parsed.category,
            tags: parsed.tags,
            tools: parsed.tools,
            model: parsed.model,
            summary: parsed.summary,
            bodyLineCount: parsed.bodyLineCount,
            content: parsed.content,
            uploadedAt: new Date().toISOString(),
            token_weight: tokenWeight,
            tool_targets: toolTargets,
            context_triggers: [],
            depends_on: [],
            references,
          };
          const isPublic = settings?.documentVisibility === "public";
          log(`    calling saveSkill(${parsed.name}) isPublic=${isPublic}…`);
          const saved = await saveSkill(skill, isPublic);
          log(`    ✓ saved doc id=${saved.id}`);
          succeeded += 1;

          // Anthropic enrichment (one-time, happens on upload only)
          if (anthropicKey) {
            const enrichConfig: EnrichConfig = {
              apiKey: anthropicKey,
              model: settings?.anthropicModel ?? DEFAULT_ANTHROPIC_MODEL,
            };
            log(`    → enriching "${parsed.name}" with Anthropic (${enrichConfig.model})…`);
            try {
              const existingNames = skills
                .map((s) => s.name)
                .filter((n) => n !== parsed.name);
              const [triggers, deps] = await Promise.all([
                enrichContextTriggers(text, enrichConfig),
                enrichDependsOn(text, existingNames, enrichConfig),
              ]);
              log(`    ✓ enriched: ${triggers.length} trigger(s), ${deps.length} dep(s)`);
              await patchSkill({ ...saved, context_triggers: triggers, depends_on: deps });
              // version bump is applied inside patchSkill
            } catch (e) {
              log(`    ⚠ enrichment failed (skill saved without enrichment): ${String(e)}`);
            }
          }
        } catch (e) {
          const msg = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
          log(`    ✗ FAILED ${path}: ${msg}`);
          failures.push(`${path}: ${msg}`);
          console.error("[Skills] upload failed:", file.name, e);
        }
      }

      setSaving(false);
      if (succeeded > 0) {
        pushToast(
          "success",
          `Saved ${succeeded} skill${succeeded === 1 ? "" : "s"}.`
        );
      }
      if (failures.length > 0) {
        pushToast(
          "error",
          `${failures.length} skill(s) failed to save. Open Debug Log for details.`
        );
        setShowDebug(true);
      }
      await refresh();
    },
    [source, customSource, recursive, pushToast, refresh, log, anthropicKey, settings, skills]
  );

  const handleDelete = useCallback(
    async (id: string) => {
      try {
        await deleteSkill(id);
        pushToast("success", "Skill removed.");
        await refresh();
      } catch (e) {
        pushToast("error", `Delete failed: ${String(e)}`);
      }
    },
    [pushToast, refresh]
  );

  const handleCategoryChange = useCallback(
    async (id: string, category: string) => {
      setSavingCategory(id);
      try {
        const skill = skills.find((s) => s.id === id);
        if (!skill) return;
        const patched = await patchSkill({ ...skill, category });
        setSkills((prev) => prev.map((s) => s.id === id ? patched : s));
      } catch (e) {
        pushToast("error", `Category update failed: ${String(e)}`);
      } finally {
        setSavingCategory(null);
      }
    },
    [skills, pushToast]
  );

  const handlePlatformChange = useCallback(
    async (id: string, platform: string) => {
      try {
        const skill = skills.find((s) => s.id === id);
        if (!skill) return;
        const patched = await patchSkill({ ...skill, platform: platform || undefined });
        setSkills((prev) => prev.map((s) => s.id === id ? patched : s));
      } catch (e) {
        pushToast("error", `Platform update failed: ${String(e)}`);
      }
    },
    [skills, pushToast]
  );

  const handlePinToggle = useCallback(
    async (id: string, pinned: boolean) => {
      try {
        const skill = skills.find((s) => s.id === id);
        if (!skill) return;
        const patched = await patchSkill({ ...skill, pinned });
        setSkills((prev) => prev.map((s) => s.id === id ? patched : s));
      } catch (e) {
        pushToast("error", `Pin update failed: ${String(e)}`);
      }
    },
    [skills, pushToast]
  );

  const handleVisibilityToggle = useCallback(
    async (id: string, isPublic: boolean) => {
      try {
        await setSkillVisibility(id, isPublic);
        setSkills((prev) => prev.map((s) => s.id === id ? { ...s, isPublic } : s));
      } catch (e) {
        pushToast("error", `Visibility update failed: ${String(e)}`);
      }
    },
    [pushToast]
  );

  const handleBackfillTools = useCallback(async () => {
    setBackfilling(true);
    let updated = 0;
    try {
      for (const skill of skills) {
        if ((skill.tool_targets?.length ?? 0) > 0) continue;
        const targets = scanToolTargets(skill.content);
        if (targets.length === 0) continue;
        const patched = await patchSkill({ ...skill, tool_targets: targets });
        setSkills((prev) => prev.map((s) => s.id === skill.id ? patched : s));
        updated++;
      }
      pushToast("success", updated > 0 ? `Backfilled tool targets on ${updated} skill(s).` : "All skills already have tool targets (or none detected).");
    } catch (e) {
      pushToast("error", `Backfill failed: ${String(e)}`);
    } finally {
      setBackfilling(false);
    }
  }, [skills, pushToast]);

  const handleDownloadAll = async () => {
    setShowDownloadAllConfirm(false);
    setDownloadingAll(true);
    setDownloadAllProgress([0, skills.length]);
    try {
      await downloadAllSkillsZip(skills, (done, total) => setDownloadAllProgress([done, total]));
      const ts = new Date().toISOString();
      setDownloadEvents((prev) => [...prev, ...skills.map((s) => ({ skillId: s.id, timestamp: ts }))]);
      pushToast("success", `Downloaded ${skills.length} skill${skills.length !== 1 ? "s" : ""} as ZIP.`);
    } catch (e) {
      pushToast("error", `Download failed: ${String(e)}`);
    } finally {
      setDownloadingAll(false);
      setDownloadAllProgress(null);
    }
  };

  const sourceCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of skills) {
      counts.set(s.source, (counts.get(s.source) ?? 0) + 1);
    }
    return counts;
  }, [skills]);

  const availableCategories = useMemo(() => {
    const cats = new Set<string>();
    for (const s of skills) if (s.category) cats.add(s.category);
    return Array.from(cats).sort();
  }, [skills]);

  const allToolTargets = useMemo(() => {
    const targets = new Set<string>();
    for (const s of skills) for (const t of (s.tool_targets ?? [])) targets.add(t);
    return Array.from(targets).sort();
  }, [skills]);

  const allDependencies = useMemo(() => {
    const deps = new Set<string>();
    for (const s of skills) for (const d of (s.depends_on ?? [])) deps.add(d);
    return Array.from(deps).sort();
  }, [skills]);

  const maxTokenWeightInSkills = useMemo(() => {
    return Math.max(1000, ...skills.map((s) => s.token_weight ?? computeTokenWeight(s.content)));
  }, [skills]);

  const filteredSkills = useMemo(() => {
    const cutoff = timeRangeMs(timeRange);
    const now = Date.now();
    const filtered = skills.filter((s) => {
      if (filterSource !== "all" && s.source !== filterSource) return false;
      if (filterCategory !== "all" && (s.category ?? "General") !== filterCategory) return false;
      if (filterPlatform !== "all" && (s.platform ?? "") !== filterPlatform) return false;
      if (filterToolTarget !== "all" && !(s.tool_targets ?? []).includes(filterToolTarget)) return false;
      if (filterDependency !== "all" && !(s.depends_on ?? []).includes(filterDependency)) return false;
      if (maxTokenWeightFilter > 0) {
        const tw = s.token_weight ?? computeTokenWeight(s.content);
        if (tw > maxTokenWeightFilter) return false;
      }
      if (cutoff !== null && now - new Date(s.uploadedAt).getTime() > cutoff) return false;
      if (search) {
        const needle = search.toLowerCase();
        const hay =
          `${s.name} ${s.description} ${s.summary} ${(s.context_triggers ?? []).join(" ")} ${s.tags.join(" ")} ${s.tools.join(" ")} ${s.category ?? ""} ${s.platform ?? ""}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
    // Pinned skills always sort first
    return filtered.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
  }, [skills, filterSource, filterCategory, filterPlatform, filterToolTarget, filterDependency, maxTokenWeightFilter, timeRange, search]);

  const inputStyle: React.CSSProperties = {
    background: "var(--dt-color-background-input-default)",
    border: "1px solid var(--dt-color-border-default)",
    borderRadius: 4,
    color: "var(--dt-color-text-primary)",
    padding: "6px 10px",
    fontSize: 13,
    height: 34,
  };

  const allCategories = useMemo(() => {
    const cats = new Set<string>(["General", ...availableCategories]);
    for (const c of (settings?.customCategories ?? [])) cats.add(c);
    return Array.from(cats).sort();
  }, [availableCategories, settings]);

  const allPlatforms = useMemo(() => {
    const plats = new Set<string>();
    for (const s of skills) if (s.platform) plats.add(s.platform);
    for (const p of (settings?.customPlatforms ?? [])) plats.add(p);
    return Array.from(plats).sort();
  }, [skills, settings]);

  return (
    <Flex flexDirection="column" padding={24} gap={20}>
      <PageTitle title="Skills Catalog" />

      {/* Toasts */}
      {toasts.length > 0 && (
        <Flex flexDirection="column" gap={4}>
          {toasts.map((t) => (
            <div
              key={t.id}
              style={{
                background:
                  t.level === "error"
                    ? "rgba(214, 60, 60, 0.12)"
                    : "rgba(115, 190, 40, 0.12)",
                border: `1px solid ${t.level === "error" ? "#D63C3C" : "#73BE28"}`,
                color: t.level === "error" ? "#FF8080" : "#BEDF2A",
                borderRadius: 4,
                padding: "8px 12px",
                fontSize: 13,
              }}
            >
              {t.text}
            </div>
          ))}
        </Flex>
      )}

      {/* KPI row */}
      <Section title="Overview" />
      <Flex gap={12} flexWrap="wrap" alignItems="stretch">
        <Kpi
          label="Total Skills"
          value={skills.length}
          hint={loading ? "Loading…" : `across ${sourceCounts.size} source${sourceCounts.size !== 1 ? "s" : ""}`}
          accent="#1496FF"
        />
        <Kpi
          label="Sources"
          value={sourceCounts.size}
          hint={Array.from(sourceCounts.keys()).slice(0, 2).join(", ") || "—"}
          accent="#9C67D7"
        />
        {/* Total Downloads KPI with sparkline */}
        {(() => {
          const DAYS = 14, now = Date.now();
          const buckets = Array<number>(DAYS).fill(0);
          for (const e of downloadEvents) {
            const di = DAYS - 1 - Math.floor((now - new Date(e.timestamp).getTime()) / 86400000);
            if (di >= 0 && di < DAYS) buckets[di]++;
          }
          const max = Math.max(...buckets, 1);
          const W = 120, H = 28;
          const pts = buckets.map((v, i) =>
            `${((i / (DAYS - 1)) * W).toFixed(1)},${(H - (v / max) * (H - 2)).toFixed(1)}`
          ).join(" ");
          return (
            <div style={{
              background: "var(--dt-color-background-container-default)",
              border: "1px solid var(--dt-color-border-default)",
              borderLeft: "3px solid #BEDF2A",
              borderRadius: 6, padding: "12px 16px",
              flex: "1 1 160px", minWidth: 140,
              display: "flex", flexDirection: "column", gap: 4,
            }}>
              <span style={{ color: "var(--dt-color-text-secondary)", fontSize: 10, fontWeight: 500, letterSpacing: 1.5, textTransform: "uppercase" }}>
                Total Downloads
              </span>
              <span style={{ color: "var(--dt-color-text-primary)", fontSize: 24, fontWeight: 600, lineHeight: 1.1 }}>
                {downloadEvents.length}
              </span>
              <span style={{ color: "var(--dt-color-text-secondary)", fontSize: 11 }}>
                {downloadEvents.length > 0 ? `last: ${new Date(downloadEvents[downloadEvents.length - 1].timestamp).toLocaleDateString()}` : "none yet"}
              </span>
              {downloadEvents.length > 0 && (
                <svg width={W} height={H} style={{ marginTop: 2 }}>
                  <polygon points={`0,${H} ${pts} ${W},${H}`} fill="#BEDF2A22" />
                  <polyline points={pts} fill="none" stroke="#BEDF2A" strokeWidth={1.5} strokeLinejoin="round" />
                </svg>
              )}
            </div>
          );
        })()}
        <UploadsBarChart skills={skills} timeRange={timeRange} />
        <CategoryPieChart skills={skills} />
      </Flex>

      {/* Upload */}
      <Section title="Upload" />
      <Panel
        title="Add skills"
        subtitle="Select a folder containing one or more SKILL.md files. Each skill becomes its own catalog entry."
        accentColor="#1496FF"
      >
        <Flex alignItems="flex-end" gap={16} flexWrap="wrap">
          <Flex flexDirection="column" gap={4}>
            <Text style={{ fontSize: 12, fontWeight: 600 }}>Source category</Text>
            <Select
              value={source}
              onChange={(v) => setSource((v as string) ?? "Claude Code")}
            >
              <Select.Trigger width="240px" />
              <Select.Content width="content">
                {(settings?.sources ?? ["Claude Code"]).map((opt) => (
                  <Select.Option key={opt} value={opt}>
                    {opt}
                  </Select.Option>
                ))}
              </Select.Content>
            </Select>
          </Flex>

          {source === "Other" && (
            <Flex flexDirection="column" gap={4}>
              <Text style={{ fontSize: 12, fontWeight: 600 }}>Custom source</Text>
              <input
                value={customSource}
                onChange={(e) => setCustomSource(e.target.value)}
                placeholder="e.g. MCP Plugin"
                style={{ ...inputStyle, minWidth: 200 }}
              />
            </Flex>
          )}

          <Button
            variant="accent"
            onClick={() => fileInputRef.current?.click()}
            disabled={saving}
          >
            Upload Skill Folder
          </Button>
          <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", fontSize: 13, color: "var(--dt-color-text-secondary)", userSelect: "none" }}>
            <input
              type="checkbox"
              checked={recursive}
              onChange={(e) => setRecursive(e.target.checked)}
              style={{ cursor: "pointer" }}
            />
            Scan subdirectories recursively
          </label>
          <input
            ref={fileInputRef}
            type="file"
            // @ts-expect-error webkitdirectory is non-standard
            webkitdirectory=""
            multiple
            style={{ display: "none" }}
            onChange={(e) => {
              if (e.target.files) handleFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <Text color="secondary" style={{ fontSize: 11 }}>
            Chromium/Edge — only SKILL.md files are imported.
          </Text>
          <Button variant="default" onClick={() => setShowDebug((v) => !v)}>
            {showDebug ? "Hide Debug" : "⚙ Debug"}
          </Button>
        </Flex>
        {saving && <ProgressBar aria-label="Saving…" />}
        {showDebug && (
          <Flex flexDirection="column" gap={8}>
            <Button
              variant="default"
              onClick={async () => {
                try {
                  const all = await debugListAllDocuments();
                  log(`debug: listed ${all.length} total document(s)`);
                  const byType = new Map<string, number>();
                  for (const d of all)
                    byType.set(d.type, (byType.get(d.type) ?? 0) + 1);
                  log(`debug: types: ${Array.from(byType.entries()).map(([t, n]) => `${t}=${n}`).join(", ")}`);
                  for (const d of all.slice(0, 20))
                    log(`  id=${d.id.slice(0, 8)} type="${d.type}" name="${d.name}"`);
                } catch (e) {
                  log(`debug listing failed: ${String(e)}`);
                }
              }}
            >
              List All Docs
            </Button>
            <pre
              style={{
                fontFamily: "monospace",
                fontSize: 11,
                background: "var(--dt-color-background-base-default)",
                border: "1px solid var(--dt-color-border-default)",
                borderRadius: 4,
                padding: 12,
                maxHeight: 280,
                overflow: "auto",
                margin: 0,
                whiteSpace: "pre-wrap",
                color: "var(--dt-color-text-secondary)",
              }}
            >
              {debugLog.length === 0
                ? "(no log entries yet)"
                : debugLog.join("\n")}
            </pre>
          </Flex>
        )}
      </Panel>

      {/* Catalog */}
      <Section title="Skill Catalog" />

      {/* Filter bar */}
      <Flex flexDirection="column" gap={8}>
        <Flex gap={8} alignItems="center" flexWrap="wrap">
          <Select value={filterSource} onChange={(v) => setFilterSource((v as string) ?? "all")}>
            <Select.Trigger width="160px" />
            <Select.Content width="content">
              <Select.Option value="all">All sources</Select.Option>
              {Array.from(sourceCounts.keys()).map((s) => (
                <Select.Option key={s} value={s}>{s} ({sourceCounts.get(s)})</Select.Option>
              ))}
            </Select.Content>
          </Select>

          <Select value={filterCategory} onChange={(v) => setFilterCategory((v as string) ?? "all")}>
            <Select.Trigger width="160px" />
            <Select.Content width="content">
              <Select.Option value="all">All categories</Select.Option>
              {availableCategories.map((c) => (
                <Select.Option key={c} value={c}>{c}</Select.Option>
              ))}
            </Select.Content>
          </Select>

          <Select value={timeRange} onChange={(v) => setTimeRange((v as string) ?? "all")}>
            <Select.Trigger width="160px" />
            <Select.Content width="content">
              {TIME_RANGE_OPTIONS.map((opt) => (
                <Select.Option key={opt.value} value={opt.value}>{opt.label}</Select.Option>
              ))}
            </Select.Content>
          </Select>

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search…"
            style={{ ...inputStyle, minWidth: 200 }}
          />
          <Button variant="accent" onClick={refresh} disabled={loading}>Refresh</Button>
          <Button
            variant="default"
            onClick={handleBackfillTools}
            disabled={backfilling || skills.length === 0}
            title="Re-scan all skills with empty tool targets"
          >
            {backfilling ? "Backfilling…" : "⚙ Backfill Tools"}
          </Button>
          <Button
            variant="default"
            onClick={() => setShowDownloadAllConfirm(true)}
            disabled={skills.length === 0 || downloadingAll}
            title="Download all skills as ZIP"
          >
            {downloadingAll && downloadAllProgress
              ? `📦 ${downloadAllProgress[0]}/${downloadAllProgress[1]}`
              : "📦 Download All"}
          </Button>
        </Flex>

        <Flex gap={8} alignItems="center" flexWrap="wrap">
          <Select value={filterPlatform} onChange={(v) => setFilterPlatform((v as string) ?? "all")}>
            <Select.Trigger width="160px" />
            <Select.Content width="content">
              <Select.Option value="all">All platforms</Select.Option>
              {allPlatforms.map((p) => (
                <Select.Option key={p} value={p}>{p}</Select.Option>
              ))}
            </Select.Content>
          </Select>

          <Select value={filterToolTarget} onChange={(v) => setFilterToolTarget((v as string) ?? "all")}>
            <Select.Trigger width="180px" />
            <Select.Content width="content">
              <Select.Option value="all">All tool targets</Select.Option>
              {allToolTargets.map((t) => (
                <Select.Option key={t} value={t}>{t}</Select.Option>
              ))}
            </Select.Content>
          </Select>

          <Select value={filterDependency} onChange={(v) => setFilterDependency((v as string) ?? "all")}>
            <Select.Trigger width="200px" />
            <Select.Content width="content">
              <Select.Option value="all">All dependencies</Select.Option>
              {allDependencies.map((d) => (
                <Select.Option key={d} value={d}>{d}</Select.Option>
              ))}
            </Select.Content>
          </Select>

          <Flex alignItems="center" gap={8}>
            <Text style={{ fontSize: 12, color: "var(--dt-color-text-secondary)", whiteSpace: "nowrap" }}>
              Max token weight:
            </Text>
            <input
              type="range"
              min={0}
              max={maxTokenWeightInSkills}
              step={100}
              value={maxTokenWeightFilter === 0 ? maxTokenWeightInSkills : maxTokenWeightFilter}
              onChange={(e) => {
                const v = Number(e.target.value);
                setMaxTokenWeightFilter(v >= maxTokenWeightInSkills ? 0 : v);
              }}
              style={{ width: 140, accentColor: "#BEDF2A", cursor: "pointer" }}
            />
            <Text style={{ fontSize: 12, color: "var(--dt-color-text-secondary)", fontFamily: "monospace", minWidth: 80 }}>
              {maxTokenWeightFilter === 0 ? "no limit" : `≤ ${maxTokenWeightFilter.toLocaleString()}`}
            </Text>
          </Flex>
        </Flex>
      </Flex>

      {loading ? (
        <ProgressBar aria-label="Loading skills…" />
      ) : filteredSkills.length === 0 ? (
        <Flex
          justifyContent="center"
          alignItems="center"
          style={{
            padding: 64,
            border: "1px dashed var(--dt-color-border-default)",
            borderRadius: 8,
          }}
        >
          <Text color="secondary">
            {skills.length === 0
              ? "No skills yet. Upload a folder containing SKILL.md files to get started."
              : "No skills match the current filters."}
          </Text>
        </Flex>
      ) : (
        <Flex flexWrap="wrap" gap={16} alignItems="stretch">
          {filteredSkills.map((skill) => (
            <SkillCard
              key={skill.id}
              skill={skill}
              categories={allCategories}
              platforms={allPlatforms}
              downloadEvents={downloadEvents.filter((e) => e.skillId === skill.id)}
              onDelete={handleDelete}
              onCategoryChange={handleCategoryChange}
              onPlatformChange={handlePlatformChange}
              onPinToggle={handlePinToggle}
              onVisibilityToggle={handleVisibilityToggle}
              onHistoryClick={setHistorySkill}
              onDownload={(id) => setDownloadEvents((prev) => [...prev, { skillId: id, timestamp: new Date().toISOString() }])}
            />
          ))}
        </Flex>
      )}
      {historySkill && (
        <VersionHistoryModal skill={historySkill} onClose={() => setHistorySkill(null)} />
      )}

      {downloadingAll && downloadAllProgress && (
        <div style={{ position: "fixed", bottom: 24, right: 24, zIndex: 900, background: "#0d0f14", border: "1px solid #2a2d38", borderTop: "3px solid #1496FF", borderRadius: 8, padding: "16px 24px", minWidth: 240 }}>
          <Text style={{ fontSize: 13, fontWeight: 600, color: "#1496FF", marginBottom: 8 }}>
            Building ZIP… {downloadAllProgress[0]}/{downloadAllProgress[1]}
          </Text>
          <ProgressBar aria-label="Generating ZIP…" />
        </div>
      )}

      {showDownloadAllConfirm && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowDownloadAllConfirm(false); }}
        >
          <div style={{ background: "#0d0f14", border: "1px solid #2a2d38", borderTop: "3px solid #1496FF", borderRadius: 8, padding: 28, maxWidth: 480, width: "90vw", display: "flex", flexDirection: "column", gap: 16 }}>
            <span style={{ color: "#1496FF", fontSize: 15, fontWeight: 700, letterSpacing: 0.5 }}>📦 Download All Skills</span>
            <Text color="secondary" style={{ fontSize: 13 }}>
              This will generate a single ZIP archive containing all <strong style={{ color: "var(--dt-color-text-primary)" }}>{skills.length} skill{skills.length !== 1 ? "s" : ""}</strong>, each with its <code>SKILL.md</code>, <code>README.md</code>, and any reference files. This may take a moment.
            </Text>
            <Flex gap={8} justifyContent="flex-end">
              <Button variant="default" onClick={() => setShowDownloadAllConfirm(false)}>Cancel</Button>
              <Button variant="accent" onClick={handleDownloadAll}>Confirm Download</Button>
            </Flex>
          </div>
        </div>
      )}
    </Flex>
  );
};
