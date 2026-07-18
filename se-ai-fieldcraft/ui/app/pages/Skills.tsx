import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ProgressBar } from "@dynatrace/strato-components/content";
import { computeTokenWeight, isSkillFile, parseSkillFile, scanToolTargets } from "../../lib/skillParser";
import {
  backfillUsageFromHistory,
  debugListAllDocuments,
  deleteSkill,
  listSkills,
  loadAnthropicKey,
  loadDownloadEvents,
  loadSettings,
  loadUsageEvents,
  patchSkill,
  saveSkill,
  setSkillVisibility,
  type AppSettings,
  type DownloadEvent,
  type Skill,
  type SkillReference,
  type UsageEvent,
} from "../../lib/storage";
import {
  DEFAULT_ANTHROPIC_MODEL,
  enrichContextTriggers,
  enrichDependsOn,
  type EnrichConfig,
} from "../../lib/anthropicEnrich";
import { VersionHistoryModal } from "../components/VersionHistoryModal";
import { downloadAllSkillsZip, downloadSkillZip } from "../../lib/skillDownload";
import { importSkillsZip } from "../../lib/skillImport";
import { onCommand } from "../../lib/commandBus";
import { useIsMobile } from "../../lib/useMediaQuery";
import { computeSkillQuality } from "../../lib/skillQuality";
import { computeOverlaps } from "../../lib/skillSimilarity";
import { namesToIds } from "../../lib/skillRefs";

// ── Helpers ───────────────────────────────────────────────────────────────────
const SOURCE_DOT_COLORS: Record<string, string> = {
  "Claude Code": "var(--dt-blue)",
  "Claude Chat": "var(--dt-purple-soft)",
  "Claude Code (Personal)": "var(--dt-green)",
  "Github CoPilot": "var(--dt-lime)",
};
function sourceDotColor(source: string): string {
  return SOURCE_DOT_COLORS[source] ?? "var(--dt-blue)";
}

interface FileWithPath extends File {
  webkitRelativePath: string;
}

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

// Sparkline path generator (matches design handoff CardSparkline)
function sparkPath(values: number[], w: number, h: number, pad = 2): string {
  if (values.length === 0) return "";
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const step = (w - pad * 2) / Math.max(values.length - 1, 1);
  return values
    .map((v, i) => {
      const x = pad + i * step;
      const y = pad + (h - pad * 2) * (1 - (v - min) / range);
      return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

function eventsToBuckets(events: { timestamp: string }[], days = 14): number[] {
  const now = Date.now();
  const buckets = Array<number>(days).fill(0);
  for (const e of events) {
    const idx = days - 1 - Math.floor((now - new Date(e.timestamp).getTime()) / 86400000);
    if (idx >= 0 && idx < days) buckets[idx] += 1;
  }
  return buckets;
}

// Pulls a "USE FOR: ..." or "DO NOT USE FOR: ..." sentence to the front so
// truncation doesn't bury the highest-signal line. Returns the original text
// unchanged if no marker is present.
function prioritizeUseFor(text: string): string {
  if (!text) return "";
  const match = text.match(/(do\s*not\s*use\s*for|use\s*for)\s*[:\-]?\s*[^.!?\n]+[.!?]?/i);
  if (!match) return text;
  const captured = match[0].trim();
  const rest = text.replace(match[0], "").replace(/\s+/g, " ").trim();
  return rest ? `${captured} — ${rest}` : captured;
}

function uploadsToBuckets(skills: Skill[], days = 14): number[] {
  const now = Date.now();
  const buckets = Array<number>(days).fill(0);
  for (const s of skills) {
    const idx = days - 1 - Math.floor((now - new Date(s.uploadedAt).getTime()) / 86400000);
    if (idx >= 0 && idx < days) buckets[idx] += 1;
  }
  return buckets;
}

// ── Per-card sparkline (14d downloads / prompt uses) ──────────────────────────
function CardSparkline({
  values,
  total,
  isNew,
  label = "Downloads · 14d",
  noun = "download",
  color = "#BEDF2A",
}: {
  values: number[];
  total: number;
  isNew: boolean;
  label?: string;
  noun?: string;
  color?: string;
}) {
  const W = 180, H = 36;
  const path = sparkPath(values, W, H);
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const lastY = 2 + (H - 4) * (1 - (values[values.length - 1] - min) / range);
  const gradId = useMemo(() => `g${Math.random().toString(36).slice(2, 8)}`, []);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0 2px", borderTop: "1px solid var(--border-soft)" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 2, flexShrink: 0 }}>
        <span style={{ fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--fg-mute)" }}>
          {label}
        </span>
        {total === 0 && isNew ? (
          <span style={{
            fontSize: 11,
            fontWeight: 600,
            color: "var(--dt-lime)",
            background: "rgba(190, 223, 42, 0.15)",
            border: "1px solid rgba(190, 223, 42, 0.45)",
            padding: "2px 8px",
            borderRadius: 4,
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            width: "fit-content",
          }}>
            <span style={{ width: 5, height: 5, borderRadius: "50%", background: "var(--dt-lime)" }} />
            New
          </span>
        ) : (
          <span style={{ fontFamily: "ui-monospace, 'IBM Plex Mono', monospace", fontSize: 14, color: "var(--fg)", fontWeight: 500 }}>
            {total}
          </span>
        )}
      </div>
      <div style={{ position: "relative", flex: 1, height: H, marginLeft: "auto" }}>
        {total > 0 && (
          <span
            title={`Peak: ${max} ${noun}${max === 1 ? "" : "s"} in a day`}
            style={{
              position: "absolute",
              top: 0,
              right: 2,
              fontFamily: "ui-monospace, 'IBM Plex Mono', monospace",
              fontSize: 10,
              color: "var(--fg-mute)",
              lineHeight: 1,
              pointerEvents: "none",
            }}
          >
            {max}
          </span>
        )}
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: H }} preserveAspectRatio="none">
          <defs>
            <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.35" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {total > 0 && (
            <>
              <path d={`${path} L ${W - 2} ${H} L 2 ${H} Z`} fill={`url(#${gradId})`} />
              <path d={path} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx={W - 2} cy={lastY} r="2.5" fill={color} />
            </>
          )}
        </svg>
      </div>
    </div>
  );
}

// ── Stat strip sparkline (uploads · 14d) ──────────────────────────────────────
// ── Compact inline sparkline for stat tiles that headline a number ────────────
// (Downloads, Prompt uses) — sits next to the big number rather than replacing it.
function MiniSparkChart({ values, color }: { values: number[]; color: string }) {
  const gradId = useMemo(() => `ms${Math.random().toString(36).slice(2, 8)}`, []);
  if (!values.some((v) => v > 0)) return null;
  const W = 80, H = 28, pad = 2;
  const path = sparkPath(values, W, H, pad);
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const lastY = pad + (H - pad * 2) * (1 - (values[values.length - 1] - min) / range);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: 80, height: H, flexShrink: 0, marginBottom: 4 }} preserveAspectRatio="none">
      <defs>
        <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${path} L ${W - pad} ${H} L ${pad} ${H} Z`} fill={`url(#${gradId})`} />
      <path d={path} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={W - pad} cy={lastY} r="2" fill={color} />
    </svg>
  );
}

function StatUploadsSparkline({ values }: { values: number[] }) {
  if (values.every((v) => v === 0)) {
    return <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: "auto" }}>No uploads yet</div>;
  }

  const W = 200, H = 56, pad = 4;
  const path = sparkPath(values, W, H, pad);
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const lastY = pad + (H - pad * 2) * (1 - (values[values.length - 1] - min) / range);

  const [tooltip, setTooltip] = useState<{ x: number; y: number; label: string } | null>(null);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width * W;
    const step = (W - pad * 2) / Math.max(values.length - 1, 1);
    const idx = Math.max(0, Math.min(values.length - 1, Math.round((relX - pad) / step)));
    const count = values[idx];
    const daysAgo = values.length - 1 - idx;
    const date = new Date(Date.now() - daysAgo * 86400000);
    const dateStr = date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    setTooltip({ x: e.clientX, y: e.clientY, label: `${dateStr} — ${count} upload${count !== 1 ? "s" : ""}` });
  };

  return (
    <div style={{ position: "relative" }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: "100%", height: H, marginTop: 4, cursor: "crosshair" }}
        preserveAspectRatio="none"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setTooltip(null)}
      >
        <defs>
          <linearGradient id="statSpark" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#BEDF2A" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#BEDF2A" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${path} L ${W - pad} ${H} L ${pad} ${H} Z`} fill="url(#statSpark)" />
        <path d={path} fill="none" stroke="#BEDF2A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={W - pad} cy={lastY} r="3" fill="#BEDF2A" />
      </svg>
      {tooltip && (
        <div style={{
          position: "fixed",
          left: tooltip.x + 14,
          top: tooltip.y - 32,
          background: "var(--bg-1)",
          border: "1px solid var(--border)",
          borderRadius: 6,
          padding: "4px 9px",
          fontSize: 11,
          color: "var(--fg-2)",
          pointerEvents: "none",
          zIndex: 200,
          whiteSpace: "nowrap",
          boxShadow: "0 4px 12px rgba(0,0,0,0.45)",
        }}>
          {tooltip.label}
        </div>
      )}
    </div>
  );
}

// ── Stat strip category bars ──────────────────────────────────────────────────
function CategoryBars({ skills, colorMap }: { skills: Skill[]; colorMap: Map<string, string> }) {
  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const s of skills) {
      const cat = s.category || "Uncategorized";
      c.set(cat, (c.get(cat) ?? 0) + 1);
    }
    return Array.from(c.entries()).sort((a, b) => b[1] - a[1]);
  }, [skills]);

  const max = Math.max(1, ...counts.map(([, n]) => n));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
      {counts.slice(0, 6).map(([name, n]) => (
        <div key={name} style={{ display: "grid", gridTemplateColumns: "110px 1fr 24px", alignItems: "center", gap: 8, fontSize: 11, color: "var(--fg-2)" }}>
          <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{name}</span>
          <div style={{ height: 6, background: "var(--bg-2)", borderRadius: 3, overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${(n / max) * 100}%`, background: colorMap.get(name) ?? "var(--fg-mute)", borderRadius: 3 }} />
          </div>
          <span style={{ textAlign: "right", fontFamily: "ui-monospace, 'IBM Plex Mono', monospace", color: "var(--fg-3)" }}>{n}</span>
        </div>
      ))}
      {counts.length === 0 && (
        <span style={{ fontSize: 11, color: "var(--fg-3)" }}>No skills yet</span>
      )}
    </div>
  );
}

// ── Filter chip dropdown (native <select> styled as a chip) ───────────────────
function ChipDropdown({
  label,
  value,
  options,
  onChange,
  active,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (v: string) => void;
  active: boolean;
}) {
  const display = active ? (options.find((o) => o.value === value)?.label ?? label) : label;
  return (
    <div
      style={{
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        padding: "7px 12px",
        borderRadius: 999,
        background: active ? "rgba(20, 150, 255, 0.12)" : "var(--bg-1)",
        border: active ? "1px solid rgba(20, 150, 255, 0.5)" : "1px solid var(--border)",
        color: active ? "var(--dt-blue-soft)" : "var(--fg-2)",
        fontSize: 12,
        cursor: "pointer",
        fontWeight: 500,
      }}
    >
      <span style={{ pointerEvents: "none" }}>{display}</span>
      {active ? (
        <button
          onClick={() => onChange("all")}
          aria-label={`Clear ${label}`}
          style={{ background: "transparent", border: "none", color: "inherit", cursor: "pointer", padding: 0, display: "inline-flex" }}
        >
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M18 6L6 18M6 6l12 12" /></svg>
        </button>
      ) : (
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ pointerEvents: "none" }}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      )}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          position: "absolute",
          inset: 0,
          opacity: 0,
          cursor: "pointer",
          appearance: "none",
        }}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} style={{ background: "#0c1220", color: "#fff" }}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

// ── Multi-select chip (used for source filter) ────────────────────────────────
function MultiChip({
  label,
  values,
  options,
  onChange,
}: {
  label: string;
  values: string[];
  options: Array<{ value: string; label: string; count?: number }>;
  onChange: (v: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = values.length > 0;
  const display = !active
    ? label
    : values.length === 1
    ? (options.find((o) => o.value === values[0])?.label ?? values[0])
    : `${values.length} selected`;

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  const toggle = (v: string) => {
    onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v]);
  };

  return (
    <div ref={ref} style={{ position: "relative", display: "inline-block" }}>
      <button
        onClick={() => setOpen((v) => !v)}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          padding: "7px 12px",
          borderRadius: 999,
          background: active ? "rgba(20, 150, 255, 0.12)" : "var(--bg-1)",
          border: active ? "1px solid rgba(20, 150, 255, 0.5)" : "1px solid var(--border)",
          color: active ? "var(--dt-blue-soft)" : "var(--fg-2)",
          fontSize: 12,
          cursor: "pointer",
          fontWeight: 500,
        }}
      >
        <span>{display}</span>
        {active ? (
          <span
            onClick={(e) => { e.stopPropagation(); onChange([]); }}
            style={{ display: "inline-flex", cursor: "pointer" }}
            aria-label={`Clear ${label}`}
          >
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </span>
        ) : (
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9l6 6 6-6" /></svg>
        )}
      </button>
      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            left: 0,
            zIndex: 10,
            background: "var(--bg-1)",
            border: "1px solid var(--border)",
            borderRadius: 8,
            padding: 6,
            minWidth: 200,
            maxHeight: 280,
            overflowY: "auto",
            boxShadow: "0 8px 20px rgba(0,0,0,0.5)",
          }}
        >
          {options.map((opt) => {
            const checked = values.includes(opt.value);
            return (
              <label
                key={opt.value}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "6px 8px",
                  borderRadius: 4,
                  cursor: "pointer",
                  fontSize: 12,
                  color: "var(--fg-2)",
                  background: checked ? "rgba(20, 150, 255, 0.08)" : "transparent",
                }}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(opt.value)}
                  style={{ accentColor: "var(--dt-blue)" }}
                />
                <span style={{ flex: 1 }}>{opt.label}</span>
                {opt.count !== undefined && (
                  <span style={{ color: "var(--fg-mute)", fontFamily: "ui-monospace, monospace", fontSize: 11 }}>{opt.count}</span>
                )}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Slider chip (used for token weight filter) ────────────────────────────────
function SliderChip({
  label,
  value,
  max,
  step,
  onChange,
  formatValue,
}: {
  label: string;
  value: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  formatValue: (v: number) => string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = value > 0;
  const display = active ? formatValue(value) : label;

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  return (
    <div ref={ref} style={{ position: "relative", display: "inline-block" }}>
      <button
        onClick={() => setOpen((v) => !v)}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          padding: "7px 12px",
          borderRadius: 999,
          background: active ? "rgba(20, 150, 255, 0.12)" : "var(--bg-1)",
          border: active ? "1px solid rgba(20, 150, 255, 0.5)" : "1px solid var(--border)",
          color: active ? "var(--dt-blue-soft)" : "var(--fg-2)",
          fontSize: 12,
          cursor: "pointer",
          fontWeight: 500,
        }}
      >
        <span>{display}</span>
        {active ? (
          <span
            onClick={(e) => { e.stopPropagation(); onChange(0); }}
            style={{ display: "inline-flex", cursor: "pointer" }}
            aria-label={`Clear ${label}`}
          >
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </span>
        ) : (
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9l6 6 6-6" /></svg>
        )}
      </button>
      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            left: 0,
            zIndex: 10,
            background: "var(--bg-1)",
            border: "1px solid var(--border)",
            borderRadius: 8,
            padding: 12,
            minWidth: 240,
            boxShadow: "0 8px 20px rgba(0,0,0,0.5)",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, color: "var(--fg-3)" }}>
            <span style={{ letterSpacing: "0.1em", textTransform: "uppercase" }}>{label}</span>
            <span style={{ fontFamily: "ui-monospace, monospace", color: "var(--fg)" }}>{active ? formatValue(value) : "no limit"}</span>
          </div>
          <input
            type="range"
            min={0}
            max={max}
            step={step}
            value={active ? value : max}
            onChange={(e) => {
              const v = Number(e.target.value);
              onChange(v >= max ? 0 : v);
            }}
            style={{ width: "100%", accentColor: "var(--dt-blue)" }}
          />
        </div>
      )}
    </div>
  );
}

// ── Add-filter overflow chip ──────────────────────────────────────────────────
function AddFilterChip({
  available,
  onAdd,
}: {
  available: Array<{ key: string; label: string }>;
  onAdd: (key: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);
  if (available.length === 0) return null;
  return (
    <div ref={ref} style={{ position: "relative", display: "inline-block" }}>
      <button
        onClick={() => setOpen((v) => !v)}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          padding: "7px 12px",
          borderRadius: 999,
          background: "transparent",
          border: "1px dashed var(--border)",
          color: "var(--fg-3)",
          fontSize: 12,
          cursor: "pointer",
          fontWeight: 500,
        }}
      >
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14" /></svg>
        Add filter
      </button>
      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            left: 0,
            zIndex: 10,
            background: "var(--bg-1)",
            border: "1px solid var(--border)",
            borderRadius: 8,
            padding: 6,
            minWidth: 180,
            boxShadow: "0 8px 20px rgba(0,0,0,0.5)",
          }}
        >
          {available.map((opt) => (
            <button
              key={opt.key}
              onClick={() => { onAdd(opt.key); setOpen(false); }}
              style={{
                display: "block",
                width: "100%",
                textAlign: "left",
                padding: "6px 8px",
                borderRadius: 4,
                background: "transparent",
                border: "none",
                color: "var(--fg-2)",
                fontSize: 12,
                cursor: "pointer",
              }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = "var(--bg-2)"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = "transparent"; }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Skill card (4-row redesign) ───────────────────────────────────────────────
function SkillCard({
  skill,
  downloadEvents,
  usageEvents,
  quality,
  overlapCount,
  viewMode,
  categoryColor,
  categories,
  platforms,
  depResolver,
  allSkills,
  selected,
  onSelect,
  onPinToggle,
  onVisibilityToggle,
  onCategoryChange,
  onPlatformChange,
  onDelete,
  onHistoryClick,
  onDownload,
}: {
  skill: Skill;
  downloadEvents: DownloadEvent[];
  usageEvents: UsageEvent[];
  quality: { score: number; grade: "good" | "fair" | "poor" };
  overlapCount: number;
  viewMode: "grid" | "list";
  categoryColor: string;
  categories: string[];
  platforms: string[];
  depResolver: Map<string, { id: string; name: string }>;
  allSkills: Skill[];
  selected: boolean;
  onSelect: (id: string, checked: boolean) => void;
  onPinToggle: (id: string, pinned: boolean) => void;
  onVisibilityToggle: (id: string, isPublic: boolean) => void;
  onCategoryChange: (id: string, category: string) => void;
  onPlatformChange: (id: string, platform: string) => void;
  onDelete: (id: string) => void;
  onHistoryClick: (skill: Skill) => void;
  onDownload: (id: string) => void;
}) {
  const [togglingVis, setTogglingVis] = useState(false);
  const [editingCat, setEditingCat] = useState(false);
  const [editingPlatform, setEditingPlatform] = useState(false);
  const buckets = useMemo(() => eventsToBuckets(downloadEvents, 14), [downloadEvents]);
  const totalDownloads = downloadEvents.length;
  const usageBuckets = useMemo(() => eventsToBuckets(usageEvents, 14), [usageEvents]);
  const totalUses = usageEvents.length;
  const isNewlyUploaded = (Date.now() - new Date(skill.uploadedAt).getTime()) < 14 * 86400000;

  const updated = new Date(skill.versionedAt ?? skill.uploadedAt);
  const pad = (n: number) => String(n).padStart(2, "0");
  const updatedStr = `${updated.getFullYear()}-${pad(updated.getMonth() + 1)}-${pad(updated.getDate())}`;
  const daysSinceUpdate = Math.floor((Date.now() - updated.getTime()) / 86400000);
  const tokens = (skill.token_weight ?? computeTokenWeight(skill.content)).toLocaleString();
  const status = skill.isPublic ? { label: "Shared", color: "var(--dt-blue)", halo: "rgba(20, 150, 255, 0.18)" } : { label: "Private", color: "var(--dt-green)", halo: "rgba(115, 190, 40, 0.18)" };
  const categoryLabel = skill.category ?? "Uncategorized";

  const cardStyle: React.CSSProperties = {
    background: "var(--bg-1)",
    border: selected ? "1px solid rgba(20, 150, 255, 0.6)" : "1px solid var(--border)",
    borderRadius: 12,
    padding: 22,
    display: "flex",
    flexDirection: viewMode === "list" ? "row" : "column",
    gap: 14,
    position: "relative",
    transition: "border-color .15s",
    boxShadow: selected ? "0 0 0 2px rgba(20, 150, 255, 0.12)" : undefined,
  };

  const handleVisToggle = async () => {
    if (togglingVis) return;
    setTogglingVis(true);
    try {
      await onVisibilityToggle(skill.id, !skill.isPublic);
    } finally {
      setTogglingVis(false);
    }
  };

  return (
    <div id={`skill-${skill.id}`} style={cardStyle} onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "#3a4360"; }} onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "var(--border)"; }}>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
        {/* Row 1 — identity */}
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 10, minWidth: 0, flex: 1 }}>
            <input
              type="checkbox"
              checked={selected}
              onChange={(e) => onSelect(skill.id, e.target.checked)}
              onClick={(e) => e.stopPropagation()}
              aria-label={`Select ${skill.name}`}
              style={{ marginTop: 2, accentColor: "var(--dt-blue)", flexShrink: 0, cursor: "pointer", width: 14, height: 14 }}
            />
          <div style={{ minWidth: 0 }}>
            <Link
              to={`/skills/${skill.id}`}
              style={{
                fontFamily: "ui-monospace, 'IBM Plex Mono', monospace",
                fontSize: 13,
                fontWeight: 600,
                color: "var(--fg)",
                letterSpacing: "-0.005em",
                textDecoration: "none",
                display: "block",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {skill.name}
            </Link>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
              {editingCat ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <select
                    value={skill.category ?? "Uncategorized"}
                    onChange={(e) => { onCategoryChange(skill.id, e.target.value); setEditingCat(false); }}
                    onBlur={() => setEditingCat(false)}
                    autoFocus
                    style={{ background: "var(--bg-2)", border: "1px solid var(--border)", color: "var(--fg)", borderRadius: 4, padding: "2px 4px", fontSize: 11, colorScheme: "dark" }}
                  >
                    {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </span>
              ) : (
                <button
                  onClick={() => setEditingCat(true)}
                  title="Click to change category"
                  style={{
                    fontSize: 11,
                    padding: "2px 8px",
                    borderRadius: 4,
                    background: `${categoryColor.replace("var(--", "color-mix(in srgb, var(--").replace(")", ") 15%, transparent)")}`,
                    color: categoryColor,
                    border: `1px solid ${categoryColor.replace("var(--", "color-mix(in srgb, var(--").replace(")", ") 40%, transparent)")}`,
                    cursor: "pointer",
                    fontWeight: 500,
                  }}
                >
                  {categoryLabel}
                </button>
              )}
              {editingPlatform ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <select
                    value={skill.platform ?? ""}
                    onChange={(e) => { onPlatformChange(skill.id, e.target.value); setEditingPlatform(false); }}
                    onBlur={() => setEditingPlatform(false)}
                    autoFocus
                    style={{ background: "var(--bg-2)", border: "1px solid var(--border)", color: "var(--fg)", borderRadius: 4, padding: "2px 4px", fontSize: 11, colorScheme: "dark" }}
                  >
                    <option value="">No platform</option>
                    {platforms.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </span>
              ) : skill.platform ? (
                <button
                  onClick={() => setEditingPlatform(true)}
                  title="Click to change platform"
                  style={{ fontSize: 11, color: "var(--fg-3)", background: "transparent", border: "none", cursor: "pointer", padding: 0 }}
                >
                  · {skill.platform}
                </button>
              ) : (
                <button
                  onClick={() => setEditingPlatform(true)}
                  title="Add platform"
                  style={{ fontSize: 11, color: "var(--fg-mute)", background: "transparent", border: "none", cursor: "pointer", padding: 0 }}
                >
                  + platform
                </button>
              )}
            </div>
          </div>
          </div>{/* end checkbox+name wrapper */}
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
              onClick={() => onPinToggle(skill.id, !skill.pinned)}
              title={skill.pinned ? "Unpin from favorites" : "Add to favorites"}
              aria-pressed={skill.pinned}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                padding: "5px 9px",
                borderRadius: 6,
                background: skill.pinned ? "rgba(190, 223, 42, 0.18)" : "transparent",
                border: skill.pinned ? "1px solid rgba(190, 223, 42, 0.55)" : "1px solid var(--border)",
                color: skill.pinned ? "var(--dt-lime)" : "var(--fg-3)",
                cursor: "pointer",
                fontSize: 12,
                fontWeight: 600,
                lineHeight: 1,
              }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill={skill.pinned ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2"><path d="M12 17.27l5.18 3.13-1.37-5.92L20.5 9.5l-6.06-.52L12 3.5l-2.44 5.48L3.5 9.5l4.69 4.98-1.37 5.92z" /></svg>
              {skill.pinned ? "Pinned" : "Pin"}
            </button>
            <button
              onClick={handleVisToggle}
              disabled={togglingVis}
              title={skill.isPublic ? "Shared with tenant — click to make private" : "Private to you — click to share"}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "5px 10px",
                borderRadius: 6,
                background: skill.isPublic ? "rgba(20, 150, 255, 0.18)" : "rgba(115, 190, 40, 0.18)",
                border: `1px solid ${skill.isPublic ? "rgba(20, 150, 255, 0.55)" : "rgba(115, 190, 40, 0.55)"}`,
                color: status.color,
                fontSize: 11,
                fontWeight: 600,
                cursor: togglingVis ? "wait" : "pointer",
                lineHeight: 1,
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  background: status.color,
                  boxShadow: `0 0 0 2px ${status.halo}`,
                }}
              />
              {status.label}
            </button>
          </div>
        </div>

        {/* Row 2 — meta */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: 11,
              padding: "3px 8px",
              borderRadius: 4,
              background: "rgba(20, 150, 255, 0.1)",
              color: "var(--dt-blue-soft)",
              border: "1px solid rgba(20, 150, 255, 0.25)",
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: sourceDotColor(skill.source) }} />
            {skill.source}
          </span>
          <button
            onClick={() => onHistoryClick(skill)}
            title="Version history"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              fontSize: 11,
              fontFamily: "ui-monospace, 'IBM Plex Mono', monospace",
              color: "var(--fg-3)",
              background: "transparent",
              border: "none",
              cursor: "pointer",
              padding: 0,
            }}
          >
            v{skill.version ?? "1.0"}
          </button>
          {(skill.references?.length ?? 0) > 0 && (
            <span style={{ fontSize: 11, fontFamily: "ui-monospace, 'IBM Plex Mono', monospace", color: "var(--fg-3)" }}>
              · {skill.references!.length} refs
            </span>
          )}
          {daysSinceUpdate > 30 && (
            <span style={{ fontSize: 10, color: "var(--warn)", fontFamily: "ui-monospace, 'IBM Plex Mono', monospace" }}>
              · {daysSinceUpdate}d stale
            </span>
          )}
          <span
            title={`Skill quality ${quality.score}/100 (${quality.grade}) — open the skill for the full breakdown`}
            style={{
              marginLeft: "auto",
              fontSize: 10,
              fontWeight: 700,
              fontFamily: "ui-monospace, 'IBM Plex Mono', monospace",
              padding: "1px 6px",
              borderRadius: 4,
              color: quality.grade === "good" ? "var(--dt-green)" : quality.grade === "fair" ? "var(--warn)" : "var(--danger)",
              background: quality.grade === "good" ? "rgba(115, 190, 40, 0.12)" : quality.grade === "fair" ? "rgba(255, 159, 64, 0.12)" : "rgba(229, 72, 77, 0.12)",
              border: `1px solid ${quality.grade === "good" ? "rgba(115, 190, 40, 0.4)" : quality.grade === "fair" ? "rgba(255, 159, 64, 0.4)" : "rgba(229, 72, 77, 0.4)"}`,
            }}
          >
            Q {quality.score}
          </span>
          {overlapCount > 0 && (
            <span
              title={`${overlapCount} near-duplicate skill${overlapCount === 1 ? "" : "s"} — possible consolidation candidate`}
              style={{ fontSize: 10, color: "var(--dt-purple-soft)", fontFamily: "ui-monospace, 'IBM Plex Mono', monospace" }}
            >
              ⧉ {overlapCount}
            </span>
          )}
        </div>

        {/* Row 2.5 — depends_on */}
        {(skill.depends_on?.length ?? 0) > 0 && (
          <div style={{ display: "flex", alignItems: "flex-start", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--fg-mute)", flexShrink: 0, lineHeight: "20px" }}>
              Depends
            </span>
            {skill.depends_on!.map((dep) => {
              const target = depResolver.get(dep) ?? depResolver.get(dep.toLowerCase());
              return target ? (
                <a
                  key={dep}
                  href={`#skill-${target.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById(`skill-${target.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
                  }}
                  style={{
                    fontSize: 11,
                    padding: "2px 7px",
                    borderRadius: 4,
                    background: "rgba(20, 150, 255, 0.08)",
                    color: "var(--dt-blue-soft)",
                    border: "1px solid rgba(20, 150, 255, 0.2)",
                    textDecoration: "none",
                    cursor: "pointer",
                  }}
                >
                  {target.name}
                </a>
              ) : (
                <span
                  key={dep}
                  title={`No skill found for "${dep}" in the catalog`}
                  style={{
                    fontSize: 11,
                    padding: "2px 7px",
                    borderRadius: 4,
                    background: "rgba(224, 168, 0, 0.08)",
                    color: "var(--warn)",
                    border: "1px solid rgba(224, 168, 0, 0.3)",
                  }}
                >
                  ⚠ {dep}
                </span>
              );
            })}
          </div>
        )}

        {/* Row 3 — context triggers + summary (3-line clamp, USE FOR pulled forward) */}
        {(() => {
          const triggers = skill.context_triggers ?? [];
          const rawSummary = (skill.summary || skill.description || "").replace(/\n+/g, " · ").trim();
          const summaryText = prioritizeUseFor(rawSummary);
          if (triggers.length === 0 && !summaryText) {
            return <div style={{ fontSize: 13, color: "var(--fg-3)", fontStyle: "italic" }}>No triggers or summary</div>;
          }
          return (
            <div
              style={{
                fontSize: 13,
                color: "var(--fg-2)",
                lineHeight: 1.55,
                display: "-webkit-box",
                WebkitLineClamp: 3,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
            >
              {triggers.length > 0 && (
                <span style={{ color: "var(--fg-3)" }}>
                  <span style={{ fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--fg-mute)", marginRight: 6 }}>
                    Triggers
                  </span>
                  {triggers.slice(0, 4).join(" · ")}
                  {summaryText ? " — " : ""}
                </span>
              )}
              {summaryText}
            </div>
          );
        })()}

        {/* Row 4 — sparkline */}
        {viewMode === "grid" && <CardSparkline values={buckets} total={totalDownloads} isNew={isNewlyUploaded} />}
        {viewMode === "grid" && (
          <CardSparkline
            values={usageBuckets}
            total={totalUses}
            isNew={false}
            label="Used in prompts · 14d"
            noun="use"
            color="#1496FF"
          />
        )}

        {/* Row 5 — footer */}
        <div
          style={{
            display: "flex",
            gap: 16,
            fontSize: 11,
            color: "var(--fg-3)",
            paddingTop: 12,
            borderTop: "1px solid var(--border-soft)",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--fg-mute)" }}>Tokens</span>
            <span style={{ fontFamily: "ui-monospace, 'IBM Plex Mono', monospace", fontSize: 12, color: "var(--fg-2)" }}>{tokens}</span>
          </div>
          <div style={{ width: 1, height: 24, background: "var(--border)" }} />
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--fg-mute)" }}>Updated</span>
            <span style={{ fontFamily: "ui-monospace, 'IBM Plex Mono', monospace", fontSize: 12, color: "var(--fg-2)" }}>{updatedStr}</span>
          </div>
          <div style={{ marginLeft: "auto", display: "flex", gap: 6, alignItems: "center" }}>
            <button
              onClick={() => onDelete(skill.id)}
              title="Remove from catalog"
              style={{
                background: "transparent",
                border: "none",
                cursor: "pointer",
                color: "var(--fg-mute)",
                padding: 4,
                display: "inline-flex",
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /></svg>
            </button>
            <button
              onClick={() => {
                downloadSkillZip(skill, allSkills);
                onDownload(skill.id);
              }}
              style={{
                padding: "6px 10px",
                fontSize: 12,
                borderRadius: 6,
                border: "1px solid var(--border)",
                color: "var(--fg-2)",
                background: "transparent",
                cursor: "pointer",
                fontWeight: 500,
              }}
            >
              Download
            </button>
            <Link
              to={`/skills/${skill.id}`}
              style={{
                padding: "6px 14px",
                fontSize: 12,
                borderRadius: 6,
                border: "none",
                background: "var(--dt-purple)",
                color: "#fff",
                fontWeight: 600,
                textDecoration: "none",
                boxShadow: "0 1px 0 rgba(255,255,255,0.08) inset",
              }}
            >
              View
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Upload modal ──────────────────────────────────────────────────────────────
function UploadModal({
  open,
  onClose,
  source,
  setSource,
  customSource,
  setCustomSource,
  recursive,
  setRecursive,
  sources,
  saving,
  showDebug,
  setShowDebug,
  debugLog,
  onPickFolder,
  onListAllDocs,
}: {
  open: boolean;
  onClose: () => void;
  source: string;
  setSource: (v: string) => void;
  customSource: string;
  setCustomSource: (v: string) => void;
  recursive: boolean;
  setRecursive: (v: boolean) => void;
  sources: string[];
  saving: boolean;
  showDebug: boolean;
  setShowDebug: (fn: (v: boolean) => boolean) => void;
  debugLog: string[];
  onPickFolder: () => void;
  onListAllDocs: () => void;
}) {
  if (!open) return null;
  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{ background: "var(--bg-1)", border: "1px solid var(--border)", borderRadius: 12, padding: 28, maxWidth: 540, width: "90vw", display: "flex", flexDirection: "column", gap: 16, color: "var(--fg)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h2 style={{ fontSize: 20, fontWeight: 600, margin: 0, letterSpacing: "-0.01em" }}>Add skill</h2>
          <button onClick={onClose} style={{ background: "transparent", border: "none", color: "var(--fg-3)", cursor: "pointer", fontSize: 18 }}>✕</button>
        </div>
        <p style={{ fontSize: 13, color: "var(--fg-2)", margin: 0, lineHeight: 1.5 }}>
          Select a folder containing one or more <code style={{ background: "var(--bg-2)", padding: "1px 5px", borderRadius: 3 }}>SKILL.md</code> files. Each skill becomes its own catalog entry.
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 11, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--fg-3)" }}>Source</span>
          <select
            value={source}
            onChange={(e) => setSource(e.target.value)}
            style={{ background: "var(--bg-2)", border: "1px solid var(--border)", color: "var(--fg)", padding: "8px 10px", borderRadius: 6, fontSize: 13, colorScheme: "dark" }}
          >
            {sources.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          {source === "Other" && (
            <input
              value={customSource}
              onChange={(e) => setCustomSource(e.target.value)}
              placeholder="e.g. MCP Plugin"
              style={{ background: "var(--bg-2)", border: "1px solid var(--border)", color: "var(--fg)", padding: "8px 10px", borderRadius: 6, fontSize: 13 }}
            />
          )}
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--fg-2)", cursor: "pointer", userSelect: "none" }}>
          <input type="checkbox" checked={recursive} onChange={(e) => setRecursive(e.target.checked)} />
          Scan subdirectories recursively
        </label>

        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 8 }}>
          <button
            onClick={() => setShowDebug((v) => !v)}
            style={{ padding: "10px 16px", borderRadius: 8, border: "1px solid var(--border)", background: "transparent", color: "var(--fg-2)", fontSize: 13, cursor: "pointer" }}
          >
            {showDebug ? "Hide debug" : "Debug"}
          </button>
          <button
            onClick={onPickFolder}
            disabled={saving}
            style={{ padding: "10px 18px", borderRadius: 8, border: "none", background: "var(--dt-purple)", color: "#fff", fontSize: 13, fontWeight: 600, cursor: saving ? "wait" : "pointer", boxShadow: "0 1px 0 rgba(255,255,255,0.08) inset" }}
          >
            {saving ? "Importing…" : "Choose folder"}
          </button>
        </div>

        {saving && <ProgressBar aria-label="Importing…" />}

        {showDebug && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <button
              onClick={onListAllDocs}
              style={{ padding: "6px 10px", borderRadius: 6, border: "1px solid var(--border)", background: "transparent", color: "var(--fg-2)", fontSize: 12, alignSelf: "flex-start", cursor: "pointer" }}
            >
              List all docs
            </button>
            <pre
              style={{
                fontFamily: "ui-monospace, monospace",
                fontSize: 11,
                background: "var(--bg-2)",
                border: "1px solid var(--border)",
                borderRadius: 6,
                padding: 12,
                maxHeight: 240,
                overflow: "auto",
                margin: 0,
                whiteSpace: "pre-wrap",
                color: "var(--fg-2)",
              }}
            >
              {debugLog.length === 0 ? "(no log entries yet)" : debugLog.join("\n")}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Toast helper type ─────────────────────────────────────────────────────────
interface ToastMessage {
  id: string;
  level: "error" | "success";
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}

// ── Main page ─────────────────────────────────────────────────────────────────
export const SkillsPage = () => {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [anthropicKey, setAnthropicKey] = useState<string | null>(null);
  const [source, setSource] = useState("Claude Code");
  const [customSource, setCustomSource] = useState("");
  const [filterSources, setFilterSources] = useState<string[]>([]);
  const [filterCategory, setFilterCategory] = useState<string>("all");
  const [filterPlatform, setFilterPlatform] = useState<string>("all");
  const [maxTokenWeightFilter, setMaxTokenWeightFilter] = useState<number>(0);
  const [filterToolTarget, setFilterToolTarget] = useState<string>("all");
  const [filterDependency, setFilterDependency] = useState<string>("all");
  const [filterTimeRange, setFilterTimeRange] = useState<string>("all");
  const [filterStaleOnly, setFilterStaleOnly] = useState<boolean>(false);
  const [filterFavoritesOnly, setFilterFavoritesOnly] = useState<boolean>(false);
  const [filterVisibility, setFilterVisibility] = useState<string>("all");
  const [attentionDismissed, setAttentionDismissed] = useState<boolean>(false);
  const [activeExtras, setActiveExtras] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [debugLog, setDebugLog] = useState<string[]>([]);
  const [showDebug, setShowDebug] = useState(false);
  const [recursive, setRecursive] = useState(false);
  const [historySkill, setHistorySkill] = useState<Skill | null>(null);
  const [downloadEvents, setDownloadEvents] = useState<DownloadEvent[]>([]);
  const [usageEvents, setUsageEvents] = useState<UsageEvent[]>([]);
  const [showDownloadAllConfirm, setShowDownloadAllConfirm] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [downloadAllProgress, setDownloadAllProgress] = useState<[number, number] | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [enriching, setEnriching] = useState(false);
  const [enrichProgress, setEnrichProgress] = useState<[number, number] | null>(null);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<[number, number] | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importFileInputRef = useRef<HTMLInputElement>(null);

  // Mobile breakpoint — drives the header stack, stat strip, filter drawer
  const isMobile = useIsMobile();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const effectiveViewMode: "grid" | "list" = isMobile ? "grid" : viewMode;

  const log = useCallback((msg: string) => {
    const stamp = new Date().toLocaleTimeString();
    setDebugLog((prev) => [...prev, `[${stamp}] ${msg}`].slice(-200));
    console.log("[Skills]", msg);
  }, []);

  const pushToast = useCallback(
    (level: ToastMessage["level"], text: string, action?: { label: string; onAction: () => void }) => {
      const id = uid();
      setToasts((prev) => [...prev, { id, level, text, actionLabel: action?.label, onAction: action?.onAction }]);
      setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), action ? 6000 : level === "error" ? 8000 : 4000);
    },
    []
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listSkills();
      setSkills(data);
    } catch (e) {
      pushToast("error", `Failed to load skills: ${String(e)}`);
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    loadSettings().then((s) => { setSettings(s); setSource(s.defaultSource); }).catch((e) => log(`Settings load failed: ${String(e)}`));
    loadAnthropicKey().then(setAnthropicKey).catch((e) => log(`Anthropic key load failed: ${String(e)}`));
    loadDownloadEvents().then(setDownloadEvents).catch((e) => log(`Download events load failed: ${String(e)}`));
    backfillUsageFromHistory()
      .then((n) => { if (n > 0) log(`Backfilled ${n} usage event(s) from prompt history`); })
      .catch((e) => log(`Usage backfill failed: ${String(e)}`))
      .finally(() => {
        loadUsageEvents().then(setUsageEvents).catch((e) => log(`Usage events load failed: ${String(e)}`));
      });
    refresh();
  }, [refresh, log]);

  // Command palette actions targeting this page
  useEffect(() => {
    const offAdd = onCommand("add-skill", () => setUploadOpen(true));
    const offDownload = onCommand("download-all-skills", () => setShowDownloadAllConfirm(true));
    return () => { offAdd(); offDownload(); };
  }, []);

  const handleFiles = useCallback(
    async (files: FileList) => {
      const all = Array.from(files as unknown as FileWithPath[]);
      log(`File picker returned ${all.length} file(s)`);

      const skillFiles = all.filter((f) => {
        const path = f.webkitRelativePath || f.name;
        if (!isSkillFile(path)) return false;
        if (!recursive) {
          const parts = path.split("/").filter(Boolean);
          if (parts.length > 2) return false;
        }
        return true;
      });
      log(`Matched ${skillFiles.length} SKILL.md file(s) (recursive=${recursive})`);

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

      if (skillFiles.length === 0) {
        pushToast("error", "No SKILL.md files found. A skill folder should contain a SKILL.md file.");
        return;
      }

      const effectiveSource = source === "Other" && customSource.trim() ? customSource.trim() : source;

      // Name → existing skill map for staleness comparison
      const existingByName = new Map(skills.map((s) => [s.name.toLowerCase(), s]));

      setSaving(true);
      let newCount = 0;
      let updatedCount = 0;
      let skippedCount = 0;
      const failures: string[] = [];
      const warnings: string[] = [];

      for (const file of skillFiles) {
        const path = file.webkitRelativePath || file.name;
        try {
          const text = await file.text();
          const parsed = parseSkillFile(file.name, text, path);
          const tokenWeight = computeTokenWeight(text);
          const toolTargets = scanToolTargets(text);

          // Pre-commit validation — non-blocking, surfaced in the debug log and summary toast
          if (parsed.description === "No description provided." || parsed.description.trim().length < 10) {
            warnings.push(`${parsed.name}: missing or very short description`);
            log(`warning: ${parsed.name} has no meaningful description`);
          }

          // Staleness check: skip if the local file is not newer than the remote skill
          const existingSkill = existingByName.get(parsed.name.toLowerCase());
          if (existingSkill) {
            const fileModMs = file.lastModified;
            const remoteMs = new Date(existingSkill.versionedAt ?? existingSkill.uploadedAt).getTime();
            if (fileModMs <= remoteMs) {
              log(`skip ${parsed.name}: local file (${new Date(fileModMs).toISOString()}) not newer than remote (${new Date(remoteMs).toISOString()})`);
              skippedCount++;
              continue;
            }
            log(`update ${parsed.name}: local file is newer — re-uploading`);
          }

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
              log(`failed to read reference ${rfPath}: ${String(e)}`);
            }
          }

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
          // saveSkill detects name collision and bumps version automatically
          const saved = await saveSkill(skill, isPublic);
          if (existingSkill) updatedCount++; else newCount++;

          // Always enrich if a key is available
          if (anthropicKey) {
            const enrichConfig: EnrichConfig = {
              model: settings?.anthropicModel ?? DEFAULT_ANTHROPIC_MODEL,
            };
            try {
              const existingNames = skills.map((s) => s.name).filter((n) => n !== parsed.name);
              const [triggers, deps] = await Promise.all([
                enrichContextTriggers(text, enrichConfig),
                enrichDependsOn(text, existingNames, enrichConfig),
              ]);
              await patchSkill({ ...saved, context_triggers: triggers, depends_on: namesToIds(deps, skills) });
            } catch (e) {
              log(`enrichment failed for ${parsed.name}: ${String(e)}`);
            }
          }
        } catch (e) {
          const msg = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
          failures.push(`${path}: ${msg}`);
          log(`failed ${path}: ${msg}`);
        }
      }

      setSaving(false);
      const succeeded = newCount + updatedCount;
      if (succeeded > 0 || skippedCount > 0) {
        const parts: string[] = [];
        if (newCount > 0) parts.push(`${newCount} new`);
        if (updatedCount > 0) parts.push(`${updatedCount} updated`);
        if (skippedCount > 0) parts.push(`${skippedCount} unchanged`);
        pushToast("success", parts.join(" · ") + ".");
        if (succeeded > 0) setUploadOpen(false);
      }
      if (failures.length > 0) {
        pushToast("error", `${failures.length} skill(s) failed to save. Open Debug Log for details.`);
        setShowDebug(true);
      }
      if (warnings.length > 0) {
        pushToast("error", `${warnings.length} skill(s) uploaded with a thin description. Open Debug Log for details.`);
        setShowDebug(true);
      }
      await refresh();
    },
    [source, customSource, recursive, pushToast, refresh, log, anthropicKey, settings, skills]
  );

  const handleImportZip = useCallback(
    async (file: File) => {
      const effectiveSource = source === "Other" && customSource.trim() ? customSource.trim() : source;
      setImporting(true);
      setImportProgress(null);
      try {
        const result = await importSkillsZip(file, {
          source: effectiveSource,
          isPublic: settings?.documentVisibility === "public",
          onProgress: (done, total) => setImportProgress([done, total]),
        });
        if (result.imported > 0) {
          pushToast("success", `Imported ${result.imported} skill(s) from ${file.name}.`);
        }
        if (result.warnings.length > 0) {
          for (const w of result.warnings) log(`import warning: ${w}`);
          pushToast("error", `${result.warnings.length} imported skill(s) have a thin description. Open Debug Log for details.`);
          setShowDebug(true);
        }
        if (result.failures.length > 0) {
          for (const f of result.failures) log(`import failed: ${f}`);
          pushToast("error", `${result.failures.length} folder(s) failed to import. Open Debug Log for details.`);
          setShowDebug(true);
        }
        if (result.imported === 0 && result.failures.length === 0) {
          pushToast("error", `No skill folders found in ${file.name}. Expected the structure produced by "Download all".`);
        }
      } catch (e) {
        pushToast("error", `Import failed: ${String(e)}`);
      } finally {
        setImporting(false);
        setImportProgress(null);
      }
      await refresh();
    },
    [source, customSource, settings, pushToast, log, refresh]
  );

  const handleDelete = useCallback(async (id: string) => {
    const snapshot = skills.find((s) => s.id === id);
    try {
      await deleteSkill(id);
      pushToast(
        "success",
        "Skill removed.",
        snapshot
          ? {
              label: "Undo",
              onAction: async () => {
                try {
                  await saveSkill({ ...snapshot, id: "" }, snapshot.isPublic ?? false);
                  pushToast("success", "Skill restored.");
                  await refresh();
                } catch (e) {
                  pushToast("error", `Restore failed: ${String(e)}`);
                }
              },
            }
          : undefined
      );
      await refresh();
    } catch (e) {
      pushToast("error", `Delete failed: ${String(e)}`);
    }
  }, [skills, pushToast, refresh]);

  const handlePinToggle = useCallback(async (id: string, pinned: boolean) => {
    try {
      const skill = skills.find((s) => s.id === id);
      if (!skill) return;
      const patched = await patchSkill({ ...skill, pinned });
      setSkills((prev) => prev.map((s) => s.id === id ? patched : s));
    } catch (e) {
      pushToast("error", `Pin update failed: ${String(e)}`);
    }
  }, [skills, pushToast]);

  const handleVisibilityToggle = useCallback(async (id: string, isPublic: boolean) => {
    try {
      await setSkillVisibility(id, isPublic);
      setSkills((prev) => prev.map((s) => s.id === id ? { ...s, isPublic } : s));
    } catch (e) {
      pushToast("error", `Visibility update failed: ${String(e)}`);
    }
  }, [pushToast]);

  const handleCategoryChange = useCallback(async (id: string, category: string) => {
    try {
      const skill = skills.find((s) => s.id === id);
      if (!skill) return;
      const patched = await patchSkill({ ...skill, category });
      setSkills((prev) => prev.map((s) => s.id === id ? patched : s));
    } catch (e) {
      pushToast("error", `Category update failed: ${String(e)}`);
    }
  }, [skills, pushToast]);

  const handlePlatformChange = useCallback(async (id: string, platform: string) => {
    try {
      const skill = skills.find((s) => s.id === id);
      if (!skill) return;
      const patched = await patchSkill({ ...skill, platform: platform || undefined });
      setSkills((prev) => prev.map((s) => s.id === id ? patched : s));
    } catch (e) {
      pushToast("error", `Platform update failed: ${String(e)}`);
    }
  }, [skills, pushToast]);

  const handleSelect = useCallback((id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      checked ? next.add(id) : next.delete(id);
      return next;
    });
  }, []);

  // Shared enrichment loop — enriches triggers + depends_on for a list of skills,
  // reporting progress and patching each as it completes. Returns the success count.
  const runEnrich = useCallback(async (toEnrich: Skill[]): Promise<number> => {
    setEnriching(true);
    setEnrichProgress([0, toEnrich.length]);

    const enrichConfig: EnrichConfig = {
      model: settings?.anthropicModel ?? DEFAULT_ANTHROPIC_MODEL,
    };
    const allNames = skills.map((s) => s.name);
    let done = 0;
    let succeeded = 0;

    for (const skill of toEnrich) {
      try {
        const existingNames = allNames.filter((n) => n !== skill.name);
        const [triggers, deps] = await Promise.all([
          enrichContextTriggers(skill.content, enrichConfig),
          enrichDependsOn(skill.content, existingNames, enrichConfig),
        ]);
        const patched = await patchSkill({ ...skill, context_triggers: triggers, depends_on: namesToIds(deps, skills) });
        setSkills((prev) => prev.map((s) => s.id === skill.id ? patched : s));
        succeeded++;
      } catch (e) {
        log(`enrichment failed for ${skill.name}: ${String(e)}`);
      }
      done++;
      setEnrichProgress([done, toEnrich.length]);
    }

    setEnriching(false);
    setEnrichProgress(null);
    return succeeded;
  }, [skills, settings, log]);

  const handleReenrich = useCallback(async () => {
    if (!anthropicKey) {
      pushToast("error", "No Anthropic API key configured. Add it in Settings.");
      return;
    }
    const toEnrich = skills.filter((s) => selectedIds.has(s.id));
    if (toEnrich.length === 0) return;
    const succeeded = await runEnrich(toEnrich);
    setSelectedIds(new Set());
    pushToast("success", `Re-enriched ${succeeded} skill${succeeded !== 1 ? "s" : ""}.`);
  }, [anthropicKey, skills, selectedIds, pushToast, runEnrich]);

  const handleEnrichMissingTriggers = useCallback(async () => {
    if (!anthropicKey) {
      pushToast("error", "No Anthropic API key configured. Add it in Settings.");
      return;
    }
    const toEnrich = skills.filter((s) => (s.context_triggers?.length ?? 0) === 0);
    if (toEnrich.length === 0) return;
    const succeeded = await runEnrich(toEnrich);
    pushToast("success", `Enriched ${succeeded} skill${succeeded !== 1 ? "s" : ""} that were missing triggers.`);
  }, [anthropicKey, skills, pushToast, runEnrich]);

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
    for (const s of skills) counts.set(s.source, (counts.get(s.source) ?? 0) + 1);
    return counts;
  }, [skills]);

  // Feature 3: per-skill quality score (name-collision check needs the full list).
  const qualityById = useMemo(() => {
    const m = new Map<string, { score: number; grade: "good" | "fair" | "poor" }>();
    for (const s of skills) {
      const q = computeSkillQuality(s, skills);
      m.set(s.id, { score: q.score, grade: q.grade });
    }
    return m;
  }, [skills]);

  // Feature 4: how many near-duplicates each skill has, from pairwise overlap.
  const overlapCountById = useMemo(() => {
    const m = new Map<string, number>();
    for (const { a, b } of computeOverlaps(skills)) {
      m.set(a.id, (m.get(a.id) ?? 0) + 1);
      m.set(b.id, (m.get(b.id) ?? 0) + 1);
    }
    return m;
  }, [skills]);

  const availableCategories = useMemo(() => {
    const cats = new Set<string>();
    for (const s of skills) if (s.category) cats.add(s.category);
    return Array.from(cats).sort();
  }, [skills]);

  const allPlatforms = useMemo(() => {
    const plats = new Set<string>();
    for (const s of skills) if (s.platform) plats.add(s.platform);
    for (const p of (settings?.customPlatforms ?? [])) plats.add(p);
    return Array.from(plats).sort();
  }, [skills, settings]);

  const allCategoryNames = useMemo(() => {
    const cats = new Set<string>(["General", ...availableCategories]);
    for (const c of (settings?.customCategories ?? [])) cats.add(c);
    return Array.from(cats).sort();
  }, [availableCategories, settings]);

  const categoryColorMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of skills) {
      const cat = s.category || "Uncategorized";
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    const palette = ["var(--dt-lime)", "var(--dt-purple-soft)", "var(--dt-blue)", "var(--dt-green)", "var(--fg-3)", "var(--fg-mute)"];
    const m = new Map<string, string>();
    sorted.forEach(([name], i) => m.set(name, palette[Math.min(i, palette.length - 1)]));
    return m;
  }, [skills]);

  const allToolTargets = useMemo(() => {
    const t = new Set<string>();
    for (const s of skills) for (const x of (s.tool_targets ?? [])) t.add(x);
    return Array.from(t).sort();
  }, [skills]);

  // Distinct depends_on entries as { value: stored id/name, label: current name }.
  // The dropdown shows the resolved name; the filter still matches the stored value.
  const allDependencies = useMemo(() => {
    const byName = new Map<string, { id: string; name: string }>();
    for (const s of skills) {
      byName.set(s.id, { id: s.id, name: s.name });
      byName.set(s.name.toLowerCase(), { id: s.id, name: s.name });
    }
    const seen = new Map<string, string>(); // value → label
    for (const s of skills) {
      for (const x of s.depends_on ?? []) {
        if (seen.has(x)) continue;
        const target = byName.get(x) ?? byName.get(x.toLowerCase());
        seen.set(x, target?.name ?? x);
      }
    }
    return Array.from(seen.entries())
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [skills]);

  // Resolves a depends_on entry (an id, or a pre-migration name) to the current
  // skill, keyed by both id and lowercased name.
  const depResolver = useMemo(() => {
    const m = new Map<string, { id: string; name: string }>();
    for (const s of skills) {
      m.set(s.id, { id: s.id, name: s.name });
      m.set(s.name.toLowerCase(), { id: s.id, name: s.name });
    }
    return m;
  }, [skills]);

  const maxTokenWeightInSkills = useMemo(() => {
    return Math.max(2000, ...skills.map((s) => s.token_weight ?? computeTokenWeight(s.content)));
  }, [skills]);

  const TIME_RANGE_MS: Record<string, number | null> = {
    all: null,
    "24h": 86400000,
    "7d": 7 * 86400000,
    "30d": 30 * 86400000,
    "90d": 90 * 86400000,
  };

  const filteredSkills = useMemo(() => {
    const tokenMax = maxTokenWeightFilter === 0 ? Infinity : maxTokenWeightFilter;
    const rangeCutoff = TIME_RANGE_MS[filterTimeRange] ?? null;
    const now = Date.now();
    const filtered = skills.filter((s) => {
      if (filterSources.length > 0 && !filterSources.includes(s.source)) return false;
      if (filterCategory !== "all" && (s.category ?? "Uncategorized") !== filterCategory) return false;
      if (filterPlatform !== "all" && (s.platform ?? "") !== filterPlatform) return false;
      if (tokenMax !== Infinity) {
        const tw = s.token_weight ?? computeTokenWeight(s.content);
        if (tw > tokenMax) return false;
      }
      if (filterToolTarget !== "all" && !(s.tool_targets ?? []).includes(filterToolTarget)) return false;
      if (filterDependency !== "all" && !(s.depends_on ?? []).includes(filterDependency)) return false;
      if (rangeCutoff !== null && now - new Date(s.uploadedAt).getTime() > rangeCutoff) return false;
      if (filterStaleOnly) {
        const days = (now - new Date(s.versionedAt ?? s.uploadedAt).getTime()) / 86400000;
        if (days <= 30) return false;
      }
      if (filterFavoritesOnly && !s.pinned) return false;
      if (filterVisibility === "shared" && !s.isPublic) return false;
      if (filterVisibility === "private" && s.isPublic) return false;
      if (search) {
        const needle = search.toLowerCase();
        const hay = `${s.name} ${s.description} ${s.summary} ${(s.context_triggers ?? []).join(" ")} ${s.tags.join(" ")} ${s.tools.join(" ")} ${s.category ?? ""} ${s.platform ?? ""}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
    return filtered.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
  }, [skills, filterSources, filterCategory, filterPlatform, maxTokenWeightFilter, filterToolTarget, filterDependency, filterTimeRange, filterStaleOnly, filterFavoritesOnly, filterVisibility, search]);

  const handleSelectAll = useCallback(() => {
    setSelectedIds((prev) =>
      prev.size === filteredSkills.length
        ? new Set()
        : new Set(filteredSkills.map((s) => s.id))
    );
  }, [filteredSkills]);

  // Active filter count — drives mobile "Filters (N)" badge
  const activeFilterCount =
    (filterFavoritesOnly ? 1 : 0) +
    (filterSources.length > 0 ? 1 : 0) +
    (filterCategory !== "all" ? 1 : 0) +
    (filterPlatform !== "all" ? 1 : 0) +
    (maxTokenWeightFilter > 0 ? 1 : 0) +
    activeExtras.size;

  // Stat strip data
  const uploadBuckets = useMemo(() => uploadsToBuckets(skills, 14), [skills]);
  const downloadBuckets = useMemo(() => eventsToBuckets(downloadEvents, 14), [downloadEvents]);
  const usageBuckets = useMemo(() => eventsToBuckets(usageEvents, 14), [usageEvents]);
  const skillsThisWeek = useMemo(() => {
    const cutoff = Date.now() - 7 * 86400000;
    return skills.filter((s) => new Date(s.uploadedAt).getTime() >= cutoff).length;
  }, [skills]);
  const lastDownload = useMemo(() => {
    if (downloadEvents.length === 0) return null;
    const last = downloadEvents.reduce((a, b) => new Date(a.timestamp) > new Date(b.timestamp) ? a : b);
    return new Date(last.timestamp);
  }, [downloadEvents]);
  const lastUse = useMemo(() => {
    if (usageEvents.length === 0) return null;
    const last = usageEvents.reduce((a, b) => new Date(a.timestamp) > new Date(b.timestamp) ? a : b);
    return new Date(last.timestamp);
  }, [usageEvents]);

  // Needs-attention: skills that are being used in prompts but have gone stale.
  const ATTENTION_STALE_DAYS = 30;
  const needsAttention = useMemo(() => {
    const uses = new Map<string, number>();
    for (const e of usageEvents) uses.set(e.skillId, (uses.get(e.skillId) ?? 0) + 1);
    const now = Date.now();
    return skills
      .map((s) => ({
        skill: s,
        uses: uses.get(s.id) ?? 0,
        days: Math.floor((now - new Date(s.versionedAt ?? s.uploadedAt).getTime()) / 86400000),
      }))
      .filter((x) => x.uses > 0 && x.days > ATTENTION_STALE_DAYS)
      .sort((a, b) => b.uses - a.uses);
  }, [skills, usageEvents]);

  const skillsMissingTriggers = useMemo(
    () => skills.filter((s) => (s.context_triggers?.length ?? 0) === 0),
    [skills]
  );

  const onListAllDocs = useCallback(async () => {
    try {
      const all = await debugListAllDocuments();
      log(`debug: listed ${all.length} total document(s)`);
      const byType = new Map<string, number>();
      for (const d of all) byType.set(d.type, (byType.get(d.type) ?? 0) + 1);
      log(`debug: types: ${Array.from(byType.entries()).map(([t, n]) => `${t}=${n}`).join(", ")}`);
      for (const d of all.slice(0, 20)) log(`  id=${d.id.slice(0, 8)} type="${d.type}" name="${d.name}"`);
    } catch (e) {
      log(`debug listing failed: ${String(e)}`);
    }
  }, [log]);

  // Chips block — rendered inline on desktop toolbar, stacked in the mobile drawer
  const filterChipsJsx = (
    <>
      <button
        onClick={() => setFilterFavoritesOnly((v) => !v)}
        title="Show only pinned/favorited skills"
        aria-pressed={filterFavoritesOnly}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          padding: "7px 12px",
          borderRadius: 999,
          background: filterFavoritesOnly ? "rgba(190, 223, 42, 0.18)" : "var(--bg-1)",
          border: filterFavoritesOnly ? "1px solid rgba(190, 223, 42, 0.55)" : "1px solid var(--border)",
          color: filterFavoritesOnly ? "var(--dt-lime)" : "var(--fg-2)",
          fontSize: 12,
          cursor: "pointer",
          fontWeight: 500,
        }}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill={filterFavoritesOnly ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2"><path d="M12 17.27l5.18 3.13-1.37-5.92L20.5 9.5l-6.06-.52L12 3.5l-2.44 5.48L3.5 9.5l4.69 4.98-1.37 5.92z" /></svg>
        Favorites
      </button>
      <MultiChip
        label="All sources"
        values={filterSources}
        options={Array.from(sourceCounts.entries()).map(([s, n]) => ({ value: s, label: s, count: n }))}
        onChange={setFilterSources}
      />
      <ChipDropdown
        label="All categories"
        value={filterCategory}
        options={[{ value: "all", label: "All categories" }, ...availableCategories.map((c) => ({ value: c, label: c }))]}
        onChange={setFilterCategory}
        active={filterCategory !== "all"}
      />
      <ChipDropdown
        label="Any platform"
        value={filterPlatform}
        options={[{ value: "all", label: "Any platform" }, ...allPlatforms.map((p) => ({ value: p, label: p }))]}
        onChange={setFilterPlatform}
        active={filterPlatform !== "all"}
      />
      <SliderChip
        label="Any tokens"
        value={maxTokenWeightFilter}
        max={maxTokenWeightInSkills}
        step={500}
        onChange={setMaxTokenWeightFilter}
        formatValue={(v) => `≤ ${v >= 1000 ? `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k` : v} tokens`}
      />
      {activeExtras.has("toolTarget") && (
        <ChipDropdown
          label="Tool target"
          value={filterToolTarget}
          options={[{ value: "all", label: "Any tool" }, ...allToolTargets.map((t) => ({ value: t, label: t }))]}
          onChange={(v) => { setFilterToolTarget(v); if (v === "all") setActiveExtras((s) => { const ns = new Set(s); ns.delete("toolTarget"); return ns; }); }}
          active={filterToolTarget !== "all"}
        />
      )}
      {activeExtras.has("dependency") && (
        <ChipDropdown
          label="Dependency"
          value={filterDependency}
          options={[{ value: "all", label: "Any dep" }, ...allDependencies]}
          onChange={(v) => { setFilterDependency(v); if (v === "all") setActiveExtras((s) => { const ns = new Set(s); ns.delete("dependency"); return ns; }); }}
          active={filterDependency !== "all"}
        />
      )}
      {activeExtras.has("timeRange") && (
        <ChipDropdown
          label="Any time"
          value={filterTimeRange}
          options={[
            { value: "all", label: "Any time" },
            { value: "24h", label: "Last 24 hours" },
            { value: "7d", label: "Last 7 days" },
            { value: "30d", label: "Last 30 days" },
            { value: "90d", label: "Last 90 days" },
          ]}
          onChange={(v) => { setFilterTimeRange(v); if (v === "all") setActiveExtras((s) => { const ns = new Set(s); ns.delete("timeRange"); return ns; }); }}
          active={filterTimeRange !== "all"}
        />
      )}
      {activeExtras.has("stale") && (
        <button
          onClick={() => { setFilterStaleOnly(false); setActiveExtras((s) => { const ns = new Set(s); ns.delete("stale"); return ns; }); }}
          style={{
            display: "inline-flex", alignItems: "center", gap: 8,
            padding: "7px 12px", borderRadius: 999,
            background: "rgba(224, 168, 0, 0.12)", border: "1px solid rgba(224, 168, 0, 0.5)",
            color: "var(--warn)", fontSize: 12, cursor: "pointer", fontWeight: 500,
          }}
        >
          Stale (&gt; 30 days)
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M18 6L6 18M6 6l12 12" /></svg>
        </button>
      )}
      {activeExtras.has("visibility") && (
        <ChipDropdown
          label="Visibility"
          value={filterVisibility}
          options={[
            { value: "all", label: "Any visibility" },
            { value: "private", label: "Private only" },
            { value: "shared", label: "Shared only" },
          ]}
          onChange={(v) => { setFilterVisibility(v); if (v === "all") setActiveExtras((s) => { const ns = new Set(s); ns.delete("visibility"); return ns; }); }}
          active={filterVisibility !== "all"}
        />
      )}
      <AddFilterChip
        available={[
          { key: "toolTarget", label: "Tool target" },
          { key: "dependency", label: "Dependency" },
          { key: "timeRange", label: "Time range" },
          { key: "stale", label: "Stale only (>30d)" },
          { key: "visibility", label: "Visibility (private/shared)" },
        ].filter((opt) => !activeExtras.has(opt.key))}
        onAdd={(key) => {
          setActiveExtras((s) => new Set([...s, key]));
          if (key === "stale") setFilterStaleOnly(true);
        }}
      />
    </>
  );

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div style={{ background: "var(--bg)", color: "var(--fg)", minHeight: "100%" }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      {/* Page header */}
      <div
        style={{
          padding: isMobile ? "20px 16px 16px" : "32px 36px 24px",
          display: "flex",
          flexDirection: isMobile ? "column" : "row",
          alignItems: isMobile ? "stretch" : "flex-end",
          gap: isMobile ? 16 : 24,
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--fg-3)", marginBottom: 10 }}>
            <span>Library</span>
            <span style={{ width: 4, height: 4, borderRadius: "50%", background: "var(--fg-mute)" }} />
            <span style={{ color: "var(--fg-2)" }}>Skills</span>
          </div>
          <h1 style={{ fontSize: isMobile ? 24 : 30, fontWeight: 600, letterSpacing: "-0.015em", margin: 0 }}>Skills catalog</h1>
          <p style={{ fontSize: isMobile ? 13 : 14, color: "var(--fg-2)", margin: "6px 0 0", maxWidth: 560, lineHeight: 1.5 }}>
            {skills.length} reusable agent skill{skills.length !== 1 ? "s" : ""} across {sourceCounts.size} source{sourceCounts.size !== 1 ? "s" : ""}. Browse, search, and install into your fieldcraft context.
          </p>
        </div>
        <div style={{ marginLeft: isMobile ? 0 : "auto", display: "flex", gap: 10 }}>
          <button
            onClick={() => setShowDownloadAllConfirm(true)}
            disabled={skills.length === 0 || downloadingAll}
            title={isMobile ? "Download all skills as ZIP" : undefined}
            aria-label="Download all skills"
            style={{
              padding: isMobile ? "10px 14px" : "10px 16px",
              borderRadius: 8,
              border: "1px solid var(--border)",
              color: "var(--fg)",
              background: "transparent",
              fontSize: 13,
              fontWeight: 500,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              cursor: skills.length === 0 ? "not-allowed" : "pointer",
              opacity: skills.length === 0 ? 0.5 : 1,
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></svg>
            {isMobile
              ? (downloadingAll && downloadAllProgress ? `${downloadAllProgress[0]}/${downloadAllProgress[1]}` : null)
              : (downloadingAll && downloadAllProgress ? `${downloadAllProgress[0]}/${downloadAllProgress[1]}` : "Download all")}
          </button>
          <button
            onClick={() => importFileInputRef.current?.click()}
            disabled={importing}
            title={isMobile ? "Import a catalog ZIP" : undefined}
            aria-label="Import skills from a ZIP file"
            style={{
              padding: isMobile ? "10px 14px" : "10px 16px",
              borderRadius: 8,
              border: "1px solid var(--border)",
              color: "var(--fg)",
              background: "transparent",
              fontSize: 13,
              fontWeight: 500,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              cursor: importing ? "not-allowed" : "pointer",
              opacity: importing ? 0.5 : 1,
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 9v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9M7 8l5-5 5 5M12 3v13" /></svg>
            {isMobile
              ? (importing && importProgress ? `${importProgress[0]}/${importProgress[1]}` : null)
              : (importing && importProgress ? `${importProgress[0]}/${importProgress[1]}` : "Import")}
          </button>
          <button
            onClick={() => setUploadOpen(true)}
            style={{
              padding: "10px 18px",
              borderRadius: 8,
              border: "none",
              background: "var(--dt-purple)",
              color: "#fff",
              fontSize: 13,
              fontWeight: 600,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              cursor: "pointer",
              boxShadow: "0 1px 0 rgba(255,255,255,0.08) inset",
              flex: isMobile ? 1 : "0 0 auto",
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14" /></svg>
            Add skill
          </button>
        </div>
      </div>

      {/* Toasts */}
      {toasts.length > 0 && (
        <div style={{ padding: isMobile ? "0 16px 12px" : "0 36px 12px", display: "flex", flexDirection: "column", gap: 6 }}>
          {toasts.map((t) => (
            <div
              key={t.id}
              style={{
                background: t.level === "error" ? "rgba(229, 72, 77, 0.12)" : "rgba(115, 190, 40, 0.12)",
                border: `1px solid ${t.level === "error" ? "var(--danger)" : "var(--dt-green)"}`,
                color: t.level === "error" ? "var(--danger)" : "var(--dt-green)",
                borderRadius: 6,
                padding: "8px 12px",
                fontSize: 13,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <span>{t.text}</span>
              {t.actionLabel && t.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    t.onAction!();
                    setToasts((prev) => prev.filter((x) => x.id !== t.id));
                  }}
                  style={{
                    flexShrink: 0,
                    background: "transparent",
                    border: "1px solid currentColor",
                    color: "inherit",
                    borderRadius: 4,
                    padding: "3px 10px",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {t.actionLabel}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Stat strip */}
      <div
        style={{
          padding: isMobile ? "0 16px 20px" : "0 36px 28px",
          display: "grid",
          gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr 1.3fr 1.3fr 1.6fr 2fr",
          gap: isMobile ? 10 : 16,
        }}
      >
        <div style={statStyle}>
          <div style={statLabelStyle}>Total skills</div>
          <div style={statNumStyle}>{skills.length}</div>
          <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: "auto" }}>
            {skillsThisWeek > 0 && (
              <>
                <span style={{ fontSize: 11, color: "var(--dt-green)", fontFamily: "ui-monospace, monospace" }}>+{skillsThisWeek}</span>{" "}
              </>
            )}
            this week
          </div>
        </div>
        <div style={statStyle}>
          <div style={statLabelStyle}>Sources</div>
          <div style={statNumStyle}>{sourceCounts.size}</div>
          <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: "auto", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {Array.from(sourceCounts.keys()).join(" · ") || "No sources yet"}
          </div>
        </div>
        <div style={statStyle}>
          <div style={statLabelStyle}>Downloads</div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 10 }}>
            <div style={statNumStyle}>{downloadEvents.length}</div>
            <MiniSparkChart values={downloadBuckets} color="#BEDF2A" />
          </div>
          <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: "auto" }}>
            {lastDownload ? `Last: ${lastDownload.toLocaleDateString()}` : "None yet"}
          </div>
        </div>
        <div style={statStyle}>
          <div style={statLabelStyle}>Prompt uses</div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 10 }}>
            <div style={statNumStyle}>{usageEvents.length}</div>
            <MiniSparkChart values={usageBuckets} color="#1496FF" />
          </div>
          <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: "auto" }}>
            {lastUse ? `Last: ${lastUse.toLocaleDateString()}` : "None yet"}
          </div>
        </div>
        <div style={statStyle}>
          <div style={statLabelStyle}>Uploads · 14 days</div>
          <StatUploadsSparkline values={uploadBuckets} />
        </div>
        <div style={statStyle}>
          <div style={statLabelStyle}>By category</div>
          <CategoryBars skills={skills} colorMap={categoryColorMap} />
        </div>
      </div>

      {/* Needs-attention strip — used-in-prompts skills that have gone stale */}
      {needsAttention.length > 0 && !attentionDismissed && (
        <div
          style={{
            margin: isMobile ? "0 16px 16px" : "0 36px 20px",
            padding: "12px 16px",
            background: "rgba(255, 159, 64, 0.06)",
            border: "1px solid var(--warn)",
            borderRadius: 10,
            display: "flex",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--warn)", flexShrink: 0 }}>
            ⚠ {needsAttention.length} in-use skill{needsAttention.length !== 1 ? "s" : ""} may need a refresh
          </span>
          <span style={{ fontSize: 12, color: "var(--fg-3)", flexShrink: 0 }}>
            Referenced in prompts but not updated in {ATTENTION_STALE_DAYS}+ days:
          </span>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", flex: 1, minWidth: 0 }}>
            {needsAttention.slice(0, 5).map(({ skill, uses, days }) => (
              <Link
                key={skill.id}
                to={`/skills/${skill.id}`}
                title={`${uses} prompt use${uses !== 1 ? "s" : ""} · ${days}d since update`}
                style={{
                  fontSize: 11,
                  fontFamily: "ui-monospace, 'IBM Plex Mono', monospace",
                  color: "var(--fg-2)",
                  background: "var(--bg-1)",
                  border: "1px solid var(--border)",
                  borderRadius: 4,
                  padding: "3px 8px",
                  textDecoration: "none",
                  whiteSpace: "nowrap",
                }}
              >
                {skill.name} <span style={{ color: "var(--warn)" }}>· {uses}×</span>
              </Link>
            ))}
            {needsAttention.length > 5 && (
              <span style={{ fontSize: 11, color: "var(--fg-3)", alignSelf: "center" }}>
                +{needsAttention.length - 5} more
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => { setFilterStaleOnly(true); setAttentionDismissed(true); }}
            style={{ fontSize: 11, fontWeight: 600, color: "var(--warn)", background: "transparent", border: "1px solid var(--warn)", borderRadius: 6, padding: "5px 12px", cursor: "pointer", flexShrink: 0 }}
          >
            Review stale
          </button>
          <button
            type="button"
            onClick={() => setAttentionDismissed(true)}
            aria-label="Dismiss"
            style={{ fontSize: 13, color: "var(--fg-3)", background: "transparent", border: "none", cursor: "pointer", flexShrink: 0, padding: "0 4px" }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Batch-enrich: skills with no context triggers can be enriched in one pass */}
      {anthropicKey && skillsMissingTriggers.length > 0 && (
        <div
          style={{
            margin: isMobile ? "0 16px 16px" : "0 36px 20px",
            padding: "12px 16px",
            background: "rgba(148, 106, 224, 0.06)",
            border: "1px solid var(--dt-purple)",
            borderRadius: 10,
            display: "flex",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--dt-purple)", flexShrink: 0 }}>
            ✨ {skillsMissingTriggers.length} skill{skillsMissingTriggers.length !== 1 ? "s" : ""} missing context triggers
          </span>
          <span style={{ fontSize: 12, color: "var(--fg-3)", flex: 1, minWidth: 0 }}>
            Triggers help agents pick the right skill. Enrich them in one pass.
          </span>
          <button
            type="button"
            disabled={enriching}
            onClick={handleEnrichMissingTriggers}
            style={{ fontSize: 11, fontWeight: 600, color: "var(--dt-purple)", background: "transparent", border: "1px solid var(--dt-purple)", borderRadius: 6, padding: "5px 12px", cursor: enriching ? "wait" : "pointer", flexShrink: 0, opacity: enriching ? 0.7 : 1 }}
          >
            {enriching && enrichProgress
              ? `Enriching ${enrichProgress[0]} / ${enrichProgress[1]}…`
              : `Enrich all ${skillsMissingTriggers.length}`}
          </button>
        </div>
      )}

      {/* Toolbar */}
      <div
        style={{
          padding: isMobile ? "10px 16px" : "14px 36px",
          display: "flex",
          alignItems: "center",
          gap: isMobile ? 8 : 12,
          borderTop: "1px solid var(--border-soft)",
          borderBottom: "1px solid var(--border-soft)",
          background: "rgba(19, 24, 38, 0.6)",
          position: "sticky",
          top: 0,
          zIndex: 2,
          backdropFilter: "blur(6px)",
          flexWrap: "wrap",
        }}
      >
        <label
          title={selectedIds.size === filteredSkills.length && filteredSkills.length > 0 ? "Deselect all" : "Select all visible"}
          style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer", flexShrink: 0 }}
        >
          <input
            type="checkbox"
            checked={filteredSkills.length > 0 && selectedIds.size === filteredSkills.length}
            ref={(el) => { if (el) el.indeterminate = selectedIds.size > 0 && selectedIds.size < filteredSkills.length; }}
            onChange={handleSelectAll}
            style={{ accentColor: "var(--dt-blue)", width: 14, height: 14, cursor: "pointer" }}
          />
        </label>
        <div style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--bg-1)", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px", flex: isMobile ? "1 1 auto" : "0 0 280px", color: "var(--fg-3)", minWidth: 0 }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></svg>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={skills.length > 0 ? `Search ${skills.length} skill${skills.length !== 1 ? "s" : ""}…` : "Search skills…"}
            style={{ background: "transparent", border: "none", outline: "none", color: "var(--fg)", fontSize: 13, flex: 1, minWidth: 0 }}
          />
        </div>
        {isMobile && (
          <button
            onClick={() => setMobileFiltersOpen(true)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "8px 12px",
              borderRadius: 8,
              background: activeFilterCount > 0 ? "rgba(111, 45, 168, 0.14)" : "var(--bg-1)",
              border: `1px solid ${activeFilterCount > 0 ? "rgba(111, 45, 168, 0.4)" : "var(--border)"}`,
              color: activeFilterCount > 0 ? "var(--fg)" : "var(--fg-2)",
              fontSize: 12,
              cursor: "pointer",
              fontWeight: 500,
              flexShrink: 0,
            }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z" /></svg>
            Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
          </button>
        )}
        {!isMobile && filterChipsJsx}
        {!isMobile && <div style={{ marginLeft: "auto", display: "flex", background: "var(--bg-1)", border: "1px solid var(--border)", borderRadius: 8, padding: 3 }}>
          <button
            onClick={() => setViewMode("grid")}
            title="Grid view"
            style={{
              padding: "6px 10px",
              borderRadius: 5,
              background: viewMode === "grid" ? "var(--bg-2)" : "transparent",
              color: viewMode === "grid" ? "var(--fg)" : "var(--fg-3)",
              fontSize: 12,
              cursor: "pointer",
              border: "none",
              display: "inline-flex",
              alignItems: "center",
            }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /></svg>
          </button>
          <button
            onClick={() => setViewMode("list")}
            title="List view"
            style={{
              padding: "6px 10px",
              borderRadius: 5,
              background: viewMode === "list" ? "var(--bg-2)" : "transparent",
              color: viewMode === "list" ? "var(--fg)" : "var(--fg-3)",
              fontSize: 12,
              cursor: "pointer",
              border: "none",
              display: "inline-flex",
              alignItems: "center",
            }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></svg>
          </button>
        </div>}
      </div>

      {/* Catalog */}
      <div style={{
        padding: isMobile ? "16px 16px 80px" : "24px 36px 48px",
        display: "grid",
        gridTemplateColumns: isMobile ? "1fr" : (effectiveViewMode === "grid" ? "repeat(auto-fill, minmax(340px, 1fr))" : "1fr"),
        gap: isMobile ? 12 : 18,
      }}>
        {loading ? (
          <div style={{ gridColumn: "1 / -1", padding: 48 }}>
            <ProgressBar aria-label="Loading skills…" />
          </div>
        ) : filteredSkills.length === 0 ? (
          <div style={{ gridColumn: "1 / -1", padding: 64, textAlign: "center", border: "1px dashed var(--border)", borderRadius: 12, color: "var(--fg-3)" }}>
            {skills.length === 0
              ? "No skills yet. Click \"Add skill\" to upload a folder containing SKILL.md files."
              : "No skills match the current filters."}
          </div>
        ) : (
          filteredSkills.map((skill) => (
            <SkillCard
              key={skill.id}
              skill={skill}
              viewMode={effectiveViewMode}
              downloadEvents={downloadEvents.filter((e) => e.skillId === skill.id)}
              usageEvents={usageEvents.filter((e) => e.skillId === skill.id)}
              quality={qualityById.get(skill.id) ?? { score: 0, grade: "poor" }}
              overlapCount={overlapCountById.get(skill.id) ?? 0}
              categoryColor={categoryColorMap.get(skill.category ?? "Uncategorized") ?? "var(--fg-mute)"}
              categories={allCategoryNames}
              platforms={allPlatforms}
              depResolver={depResolver}
              allSkills={skills}
              selected={selectedIds.has(skill.id)}
              onSelect={handleSelect}
              onPinToggle={handlePinToggle}
              onVisibilityToggle={handleVisibilityToggle}
              onCategoryChange={handleCategoryChange}
              onPlatformChange={handlePlatformChange}
              onDelete={handleDelete}
              onHistoryClick={setHistorySkill}
              onDownload={(id) => setDownloadEvents((prev) => [...prev, { skillId: id, timestamp: new Date().toISOString() }])}
            />
          ))
        )}
      </div>

      {/* Bulk action bar — appears when skills are selected */}
      {selectedIds.size > 0 && (
        <div
          style={{
            position: "fixed",
            bottom: isMobile ? `calc(16px + env(safe-area-inset-bottom))` : 28,
            left: "50%",
            transform: "translateX(-50%)",
            background: "var(--bg-1)",
            border: "1px solid var(--border)",
            borderRadius: 12,
            padding: "12px 20px",
            display: "flex",
            alignItems: "center",
            gap: 16,
            zIndex: 300,
            boxShadow: "0 8px 32px rgba(0,0,0,0.55)",
            whiteSpace: "nowrap",
          }}
        >
          <span style={{ fontSize: 13, color: "var(--fg-2)", fontWeight: 500 }}>
            {enrichProgress
              ? `Enriching ${enrichProgress[0]} / ${enrichProgress[1]}…`
              : `${selectedIds.size} skill${selectedIds.size !== 1 ? "s" : ""} selected`}
          </span>
          {!enriching && (
            <button
              onClick={() => setSelectedIds(new Set())}
              style={{
                background: "transparent",
                border: "1px solid var(--border)",
                borderRadius: 6,
                padding: "6px 12px",
                fontSize: 12,
                color: "var(--fg-3)",
                cursor: "pointer",
              }}
            >
              Clear
            </button>
          )}
          <button
            onClick={handleReenrich}
            disabled={enriching}
            title={!anthropicKey ? "No Anthropic API key — add it in Settings" : undefined}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              background: anthropicKey ? "var(--dt-purple)" : "var(--bg-2)",
              border: "none",
              borderRadius: 6,
              padding: "7px 16px",
              fontSize: 12,
              fontWeight: 600,
              color: anthropicKey ? "#fff" : "var(--fg-mute)",
              cursor: enriching || !anthropicKey ? "not-allowed" : "pointer",
              opacity: enriching ? 0.7 : 1,
            }}
          >
            {enriching ? (
              <>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ animation: "spin 1s linear infinite" }}>
                  <path d="M21 12a9 9 0 1 1-9-9" strokeLinecap="round" />
                </svg>
                Enriching…
              </>
            ) : (
              <>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6z" /></svg>
                Re-enrich with AI
              </>
            )}
          </button>
        </div>
      )}

      {/* Hidden file input (driven by upload modal) */}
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

      {/* Hidden file input for catalog ZIP import */}
      <input
        ref={importFileInputRef}
        type="file"
        accept=".zip"
        style={{ display: "none" }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleImportZip(file);
          e.target.value = "";
        }}
      />

      {/* Mobile filter drawer — bottom sheet that hosts the chip set */}
      {isMobile && mobileFiltersOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 0, 0, 0.55)",
            zIndex: 950,
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-end",
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setMobileFiltersOpen(false); }}
        >
          <div
            style={{
              background: "var(--bg-1)",
              borderTop: "1px solid var(--border)",
              borderTopLeftRadius: 16,
              borderTopRightRadius: 16,
              padding: "16px 20px calc(20px + env(safe-area-inset-bottom))",
              display: "flex",
              flexDirection: "column",
              gap: 14,
              maxHeight: "85vh",
              overflowY: "auto",
              color: "var(--fg)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: 15, fontWeight: 600 }}>
                Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
              </span>
              <button
                onClick={() => {
                  setFilterFavoritesOnly(false);
                  setFilterSources([]);
                  setFilterCategory("all");
                  setFilterPlatform("all");
                  setMaxTokenWeightFilter(0);
                  setFilterToolTarget("all");
                  setFilterDependency("all");
                  setFilterTimeRange("all");
                  setFilterStaleOnly(false);
                  setFilterVisibility("all");
                  setActiveExtras(new Set());
                }}
                disabled={activeFilterCount === 0}
                style={{
                  background: "transparent",
                  border: "none",
                  color: activeFilterCount === 0 ? "var(--fg-mute)" : "var(--dt-blue)",
                  fontSize: 12,
                  cursor: activeFilterCount === 0 ? "not-allowed" : "pointer",
                  padding: 0,
                }}
              >
                Clear all
              </button>
              <button
                onClick={() => setMobileFiltersOpen(false)}
                style={{
                  marginLeft: "auto",
                  padding: "8px 18px",
                  borderRadius: 8,
                  border: "none",
                  background: "var(--dt-purple)",
                  color: "#fff",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Done
              </button>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {filterChipsJsx}
            </div>
          </div>
        </div>
      )}

      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        source={source}
        setSource={setSource}
        customSource={customSource}
        setCustomSource={setCustomSource}
        recursive={recursive}
        setRecursive={setRecursive}
        sources={settings?.sources ?? ["Claude Code"]}
        saving={saving}
        showDebug={showDebug}
        setShowDebug={setShowDebug}
        debugLog={debugLog}
        onPickFolder={() => fileInputRef.current?.click()}
        onListAllDocs={onListAllDocs}
      />

      {historySkill && (
        <VersionHistoryModal skill={historySkill} onClose={() => setHistorySkill(null)} />
      )}

      {downloadingAll && downloadAllProgress && (
        <div
          style={{
            position: "fixed",
            zIndex: 900,
            background: "var(--bg-1)",
            border: "1px solid var(--border)",
            ...(isMobile
              ? {
                  left: 12,
                  right: 12,
                  bottom: `calc(12px + env(safe-area-inset-bottom))`,
                  borderRadius: 10,
                  padding: "14px 18px",
                }
              : {
                  bottom: 24,
                  right: 24,
                  borderRadius: 8,
                  padding: "16px 24px",
                  minWidth: 240,
                }),
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 600, color: "var(--dt-blue)", marginBottom: 8 }}>
            Building ZIP… {downloadAllProgress[0]}/{downloadAllProgress[1]}
          </div>
          <ProgressBar aria-label="Generating ZIP…" />
        </div>
      )}

      {showDownloadAllConfirm && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowDownloadAllConfirm(false); }}
        >
          <div style={{ background: "var(--bg-1)", border: "1px solid var(--border)", borderRadius: 12, padding: 28, maxWidth: 480, width: "90vw", display: "flex", flexDirection: "column", gap: 16, color: "var(--fg)" }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Download all skills</h2>
            <p style={{ margin: 0, fontSize: 13, color: "var(--fg-2)", lineHeight: 1.5 }}>
              This will generate a single ZIP archive containing all <strong style={{ color: "var(--fg)" }}>{skills.length} skill{skills.length !== 1 ? "s" : ""}</strong>, each with its <code>SKILL.md</code>, <code>README.md</code>, and any reference files.
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button
                onClick={() => setShowDownloadAllConfirm(false)}
                style={{ padding: "10px 16px", borderRadius: 8, border: "1px solid var(--border)", background: "transparent", color: "var(--fg-2)", fontSize: 13, cursor: "pointer" }}
              >
                Cancel
              </button>
              <button
                onClick={handleDownloadAll}
                style={{ padding: "10px 18px", borderRadius: 8, border: "none", background: "var(--dt-purple)", color: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer" }}
              >
                Confirm download
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ── Shared style fragments ────────────────────────────────────────────────────
const statStyle: React.CSSProperties = {
  background: "var(--bg-1)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  padding: "18px 20px",
  display: "flex",
  flexDirection: "column",
  gap: 6,
  minHeight: 116,
};
const statLabelStyle: React.CSSProperties = {
  fontSize: 11,
  letterSpacing: "0.12em",
  textTransform: "uppercase",
  color: "var(--fg-3)",
};
const statNumStyle: React.CSSProperties = {
  fontSize: 32,
  fontWeight: 600,
  letterSpacing: "-0.02em",
  lineHeight: 1,
  color: "var(--fg)",
};
