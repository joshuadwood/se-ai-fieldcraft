import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { downloadOpenApiSpec, SKILL_API_SPEC } from "../../lib/openApiSpec";
import {
  defaultSettings,
  DEFAULT_FEEDBACK_EMAIL,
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
import { ANTHROPIC_MODELS, DEFAULT_ANTHROPIC_MODEL, checkAnthropicHealth } from "../../lib/anthropicEnrich";
import { APP_VERSION as HEADER_APP_VERSION } from "../components/Header";

// ── Section model ─────────────────────────────────────────────────────────────
type SectionId =
  | "info"
  | "api"
  | "anthropic"
  | "watcher"
  | "api-ref"
  | "feedback"
  | "sources"
  | "categories"
  | "platforms"
  | "visibility"
  | "upload"
  | "topology";

interface RailItem {
  id: SectionId;
  label: string;
  color: string;
  isNew?: boolean;
}
interface RailGroup {
  group: string;
  items: RailItem[];
}

const RAIL: RailGroup[] = [
  {
    group: "App",
    items: [
      { id: "info", label: "App info", color: "var(--dt-blue)" },
      { id: "api", label: "API access", color: "var(--dt-purple-soft)" },
      { id: "anthropic", label: "Anthropic", color: "var(--dt-purple-soft)" },
      { id: "watcher", label: "skill_watcher", color: "var(--dt-lime)", isNew: true },
      { id: "api-ref", label: "API reference", color: "var(--dt-blue)" },
      { id: "feedback", label: "Feedback", color: "var(--dt-lime)", isNew: true },
    ],
  },
  {
    group: "Content",
    items: [
      { id: "sources", label: "Source categories", color: "var(--dt-green)" },
      { id: "categories", label: "Skill categories", color: "var(--dt-green)" },
      { id: "platforms", label: "Skill platforms", color: "var(--dt-green)" },
      { id: "visibility", label: "Document visibility", color: "var(--dt-lime)" },
      { id: "upload", label: "Upload defaults", color: "var(--dt-lime)" },
    ],
  },
  {
    group: "Other",
    items: [{ id: "topology", label: "Graph settings", color: "var(--dt-blue)" }],
  },
];

// Single source of truth: the version string shown in the top-left navbar.
const APP_VERSION = HEADER_APP_VERSION.replace(/^v/, "");
const TENANT_HOST = "qof78400.apps.dynatrace.com";

// ── Draft / diff model ────────────────────────────────────────────────────────
interface Draft {
  settings: AppSettings;
  anthropicKey: string;
}
function emptyDraft(): Draft {
  return { settings: defaultSettings(), anthropicKey: "" };
}

// Which sections include which AppSettings fields. Used for the save-bar copy
// and the rail badge ("which section has unsaved edits").
const SECTION_FIELDS: Record<SectionId, (keyof AppSettings)[]> = {
  info: [],
  api: ["apiToken"],
  anthropic: ["anthropicModel", "autoRecommend"], // anthropicKey handled separately
  watcher: [],
  "api-ref": [],
  feedback: ["feedbackEmail"],
  sources: ["sources", "sourcePaths"],
  categories: ["customCategories"],
  platforms: ["customPlatforms"],
  visibility: ["documentVisibility"],
  upload: ["defaultSource"],
  topology: ["pmiThreshold", "graphDepth", "autoRecomputeEvery", "showIsolatedNodes"],
};

function diffFields(draft: Draft, saved: Draft): { section: SectionId; field: string }[] {
  const out: { section: SectionId; field: string }[] = [];
  if (draft.anthropicKey !== saved.anthropicKey) out.push({ section: "anthropic", field: "anthropicKey" });
  for (const [section, fields] of Object.entries(SECTION_FIELDS) as [SectionId, (keyof AppSettings)[]][]) {
    for (const f of fields) {
      if (JSON.stringify(draft.settings[f]) !== JSON.stringify(saved.settings[f])) {
        out.push({ section, field: String(f) });
      }
    }
  }
  return out;
}

// ── Icons (Lucide-style, inline SVG) ─────────────────────────────────────────
const Icn: React.FC<{ d: React.ReactNode; w?: number; sw?: number }> = ({ d, w = 13, sw = 2 }) => (
  <svg
    width={w}
    height={w}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={sw}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {d}
  </svg>
);
const IcnCheck = <Icn d={<path d="M5 12l5 5L20 7" />} w={11} sw={2.5} />;
const IcnInfo = <Icn d={<><circle cx="12" cy="12" r="9" /><path d="M12 8v4M12 16h.01" /></>} w={11} />;
const IcnSave = <Icn d={<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />} w={12} />;
const IcnPlus = <Icn d={<path d="M12 5v14M5 12h14" />} w={11} sw={2.5} />;
const IcnFolder = <Icn d={<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />} w={14} />;
const IcnTrash = <Icn d={<><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6M14 11v6" /></>} w={12} />;
const IcnPencil = <Icn d={<><path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4z" /></>} w={11} />;
const IcnDownload = <Icn d={<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M7 10l5 5 5-5" /><path d="M12 15V3" /></>} w={11} />;
const IcnEye = <Icn d={<><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></>} w={11} />;
const IcnCopy = <Icn d={<><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>} w={11} />;
const IcnLock = <Icn d={<><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>} w={11} />;
const IcnGlobe = <Icn d={<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18" /></>} w={11} />;

// Brand asset icons for skill_watcher
const IcnLinux = <Icn d={<><path d="M8 9l4 4 4-4" /><path d="M12 3v10" /><rect x="3" y="15" width="18" height="6" rx="2" /></>} w={14} />;
const IcnWindows = <Icn d={<><rect x="3" y="3" width="8" height="8" /><rect x="13" y="3" width="8" height="8" /><rect x="3" y="13" width="8" height="8" /><rect x="13" y="13" width="8" height="8" /></>} w={14} />;
const IcnCog = <Icn d={<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></>} w={14} />;

// ── Reusable primitives ──────────────────────────────────────────────────────
function rgba(rgb: string, a: number) {
  return `rgba(${rgb}, ${a})`;
}

const Card: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ background: "var(--bg-1)", border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden" }}>
    {children}
  </div>
);

const SectionHead: React.FC<{ eyebrow?: string; title: string; subtitle?: string; right?: React.ReactNode; badge?: React.ReactNode }> = ({
  eyebrow,
  title,
  subtitle,
  right,
  badge,
}) => (
  <div style={{ display: "flex", alignItems: "flex-end", gap: 12 }}>
    <div>
      {eyebrow && (
        <span style={{ fontSize: 10, letterSpacing: "0.14em", textTransform: "uppercase", color: "var(--fg-mute)", fontWeight: 600 }}>
          {eyebrow}
        </span>
      )}
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginTop: eyebrow ? 2 : 0 }}>
        <h2 style={{ fontSize: 20, fontWeight: 600, margin: 0, letterSpacing: "-0.005em", color: "var(--fg)" }}>{title}</h2>
        {badge}
      </div>
      {subtitle && (
        <p style={{ fontSize: 13, color: "var(--fg-2)", lineHeight: 1.5, maxWidth: 680, margin: "4px 0 0" }}>{subtitle}</p>
      )}
    </div>
    {right && <div style={{ marginLeft: "auto" }}>{right}</div>}
  </div>
);

const Row: React.FC<{
  first?: boolean;
  name: string;
  desc?: string;
  children: React.ReactNode;
  foot?: React.ReactNode;
}> = ({ first, name, desc, children, foot }) => (
  <div
    style={{
      display: "grid",
      gridTemplateColumns: "280px 1fr",
      gap: 32,
      padding: "18px 22px",
      borderTop: first ? "none" : "1px solid var(--border-soft)",
    }}
  >
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <span style={{ fontSize: 13, fontWeight: 600, color: "var(--fg)" }}>{name}</span>
      {desc && <span style={{ fontSize: 12, color: "var(--fg-3)", lineHeight: 1.5 }}>{desc}</span>}
    </div>
    <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
      {children}
      {foot && <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11, color: "var(--fg-mute)" }}>{foot}</div>}
    </div>
  </div>
);

const TextField: React.FC<{
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  mono?: boolean;
  type?: string;
  unsaved?: boolean;
  right?: React.ReactNode;
}> = ({ value, onChange, placeholder, mono, type, unsaved, right }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      gap: 8,
      background: "var(--bg)",
      border: `1px solid ${unsaved ? "rgba(224, 168, 0, 0.45)" : "var(--border)"}`,
      borderRadius: 8,
      padding: "8px 12px",
      transition: "border-color 120ms",
    }}
  >
    <input
      type={type ?? "text"}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      style={{
        flex: 1,
        background: "transparent",
        border: "none",
        outline: "none",
        color: "var(--fg)",
        fontSize: 13,
        fontFamily: mono ? "'IBM Plex Mono', ui-monospace, monospace" : "inherit",
        minWidth: 0,
      }}
    />
    {right}
  </div>
);

const PillBtn: React.FC<{ onClick?: () => void; children: React.ReactNode; title?: string }> = ({ onClick, children, title }) => (
  <button
    onClick={onClick}
    title={title}
    style={{
      background: "transparent",
      border: "1px solid var(--border)",
      color: "var(--fg-2)",
      borderRadius: 6,
      padding: "4px 10px",
      fontSize: 11,
      cursor: "pointer",
      fontWeight: 500,
      whiteSpace: "nowrap",
    }}
  >
    {children}
  </button>
);

interface SecretFieldProps {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  unsaved?: boolean;
  savedAt?: string; // relative time string
  scopesHint?: React.ReactNode;
}
const SecretField: React.FC<SecretFieldProps> = ({ value, onChange, placeholder, unsaved, savedAt, scopesHint }) => {
  const [revealed, setRevealed] = useState(false);
  // Auto re-mask 5s after Show is pressed
  useEffect(() => {
    if (!revealed) return;
    const t = setTimeout(() => setRevealed(false), 5000);
    return () => clearTimeout(t);
  }, [revealed]);

  const [copied, setCopied] = useState(false);
  const copy = useCallback(() => {
    try {
      navigator.clipboard?.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  }, [value]);

  return (
    <>
      <TextField
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        mono
        type={revealed ? "text" : "password"}
        unsaved={unsaved}
        right={
          <div style={{ display: "flex", gap: 4 }}>
            <PillBtn onClick={() => setRevealed((v) => !v)}>{revealed ? "Hide" : "Show"}</PillBtn>
            <PillBtn onClick={copy}>{copied ? "Copied ✓" : "Copy"}</PillBtn>
          </div>
        }
      />
      <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11, color: "var(--fg-mute)" }}>
        {unsaved ? (
          <span style={{ color: "var(--warn)", display: "inline-flex", alignItems: "center", gap: 5 }}>
            {IcnInfo}
            Edited · unsaved
          </span>
        ) : savedAt ? (
          <span style={{ color: "var(--dt-green)", display: "inline-flex", alignItems: "center", gap: 5 }}>
            {IcnCheck}
            Saved · {savedAt}
          </span>
        ) : (
          <span style={{ color: "var(--fg-mute)" }}>Not set</span>
        )}
        {scopesHint && <span style={{ marginLeft: "auto" }}>{scopesHint}</span>}
      </div>
    </>
  );
};

const Toggle: React.FC<{ on: boolean; onChange: (v: boolean) => void; label?: string }> = ({ on, onChange, label }) => (
  <div style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      style={{
        width: 32,
        height: 18,
        borderRadius: 999,
        background: on ? "var(--dt-purple)" : "var(--bg-2)",
        border: `1px solid ${on ? "var(--dt-purple)" : "var(--border)"}`,
        position: "relative",
        flexShrink: 0,
        cursor: "pointer",
        padding: 0,
      }}
    >
      <span
        style={{
          position: "absolute",
          top: 1,
          left: on ? 15 : 1,
          width: 14,
          height: 14,
          borderRadius: "50%",
          background: "#fff",
          transition: "left 150ms ease",
        }}
      />
    </button>
    {label && <span style={{ fontSize: 13, color: "var(--fg)" }}>{label}</span>}
  </div>
);

const Slider: React.FC<{
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  formatValue: (v: number) => string;
}> = ({ value, min, max, step, onChange, formatValue }) => {
  const pct = (value - min) / (max - min);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 64px", alignItems: "center", gap: 16, maxWidth: 480 }}>
      <div style={{ position: "relative", height: 4, background: "var(--bg-2)", borderRadius: 2 }}>
        <span style={{ position: "absolute", height: "100%", left: 0, width: `${pct * 100}%`, background: "var(--dt-lime)", borderRadius: 2 }} />
        <span
          style={{
            position: "absolute",
            left: `calc(${pct * 100}% - 7px)`,
            top: -6,
            width: 14,
            height: 14,
            borderRadius: "50%",
            background: "var(--dt-lime)",
            border: "2px solid var(--bg)",
            pointerEvents: "none",
          }}
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            opacity: 0,
            cursor: "pointer",
            margin: 0,
            padding: 0,
            height: 18,
            top: -7,
          }}
        />
      </div>
      <span style={{ textAlign: "right", fontFamily: "'IBM Plex Mono', ui-monospace, monospace", fontSize: 12, color: "var(--fg)" }}>
        {formatValue(value)}
      </span>
    </div>
  );
};

const Segmented: React.FC<{
  options: { value: string; label: string; icon?: React.ReactNode }[];
  value: string;
  onChange: (v: string) => void;
}> = ({ options, value, onChange }) => (
  <div style={{ display: "inline-flex", background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 8, padding: 3, gap: 2 }}>
    {options.map((o) => {
      const active = o.value === value;
      return (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          style={{
            padding: "6px 14px",
            borderRadius: 5,
            fontSize: 12,
            fontWeight: 500,
            background: active ? "var(--bg-2)" : "transparent",
            color: active ? "var(--fg)" : "var(--fg-3)",
            border: "none",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          {o.icon}
          {o.label}
        </button>
      );
    })}
  </div>
);

const NativeSelect: React.FC<{ value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }> = ({
  value,
  onChange,
  options,
}) => (
  <select
    value={value}
    onChange={(e) => onChange(e.target.value)}
    style={{
      background: "var(--bg)",
      border: "1px solid var(--border)",
      borderRadius: 8,
      color: "var(--fg)",
      padding: "8px 12px",
      fontSize: 13,
      cursor: "pointer",
      width: 320,
      colorScheme: "dark",
      fontFamily: "inherit",
    }}
  >
    {options.map((o) => (
      <option key={o.value} value={o.value}>
        {o.label}
      </option>
    ))}
  </select>
);

const SaveFoot: React.FC<{ unsaved: boolean }> = ({ unsaved }) =>
  unsaved ? (
    <span style={{ color: "var(--warn)", display: "inline-flex", alignItems: "center", gap: 5 }}>
      {IcnInfo}
      Edited · unsaved
    </span>
  ) : null;

const ghostBtnStyle: React.CSSProperties = {
  padding: "8px 14px",
  borderRadius: 8,
  border: "1px solid var(--border)",
  color: "var(--fg-2)",
  background: "transparent",
  fontSize: 12,
  fontWeight: 500,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 7,
};
const primaryBtnStyle: React.CSSProperties = {
  padding: "8px 18px",
  borderRadius: 8,
  border: "none",
  background: "var(--dt-purple)",
  color: "#fff",
  fontSize: 12,
  fontWeight: 600,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 8,
};
const dangerGhostBtnStyle: React.CSSProperties = {
  ...ghostBtnStyle,
  color: "var(--danger)",
  borderColor: "rgba(229, 72, 77, 0.4)",
};
const pillBtnStyleSm: React.CSSProperties = {
  background: "transparent",
  border: "1px solid var(--border)",
  color: "var(--fg-2)",
  borderRadius: 6,
  padding: "4px 10px",
  fontSize: 11,
  cursor: "pointer",
  fontWeight: 500,
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  marginRight: 8,
  marginBottom: 4,
};
const menuItemStyle: React.CSSProperties = {
  background: "transparent",
  border: "none",
  color: "var(--fg-2)",
  padding: "6px 10px",
  textAlign: "left",
  cursor: "pointer",
  fontSize: 12,
  borderRadius: 4,
  display: "flex",
  alignItems: "center",
  gap: 8,
};

// Chip primitive (uppercase, 10px, color-tinted)
function chipStyle(rgb: string): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    fontSize: 9,
    padding: "2px 7px",
    borderRadius: 999,
    background: rgba(rgb, 0.12),
    color: `rgb(${rgb})`,
    border: `1px solid ${rgba(rgb, 0.3)}`,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    fontWeight: 600,
    whiteSpace: "nowrap",
  };
}
const RGB_LIME = "190, 223, 42";
const RGB_GREEN = "115, 190, 40";
const RGB_BLUE = "20, 150, 255";
const RGB_PURPLE = "139, 71, 199";
const RGB_AMBER = "224, 168, 0";
const RGB_DANGER = "229, 72, 77";

// ── Confirm modal ────────────────────────────────────────────────────────────
const ConfirmModal: React.FC<{
  title: string;
  body: React.ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ title, body, confirmLabel, destructive, onConfirm, onCancel }) => (
  <div
    style={{
      position: "fixed",
      inset: 0,
      background: "rgba(0, 0, 0, 0.55)",
      display: "grid",
      placeItems: "center",
      zIndex: 100,
    }}
    onClick={onCancel}
  >
    <div
      onClick={(e) => e.stopPropagation()}
      style={{
        width: 440,
        maxWidth: "90vw",
        background: "var(--bg-1)",
        border: "1px solid var(--border)",
        borderRadius: 12,
        padding: 24,
        display: "flex",
        flexDirection: "column",
        gap: 16,
        color: "var(--fg)",
      }}
    >
      <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{title}</h3>
      <div style={{ fontSize: 13, color: "var(--fg-2)", lineHeight: 1.5 }}>{body}</div>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <button onClick={onCancel} style={ghostBtnStyle}>
          Cancel
        </button>
        <button
          onClick={onConfirm}
          style={destructive ? { ...primaryBtnStyle, background: "var(--danger)" } : primaryBtnStyle}
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  </div>
);

// ── Sections ─────────────────────────────────────────────────────────────────

function SectionAppInfo() {
  return (
    <>
      <SectionHead eyebrow="App" title="App info" subtitle="Read-only metadata about this Fieldcraft install." />
      <Card>
        <Row first name="Identity" desc="Used in deploy logs, support tickets, and API requests.">
          <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 18, rowGap: 8, fontSize: 12 }}>
            <span style={{ color: "var(--fg-3)" }}>App ID</span>
            <span style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", color: "var(--fg-2)" }}>my.se.ai.fieldcraft</span>
            <span style={{ color: "var(--fg-3)" }}>Version</span>
            <span style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", color: "var(--fg-2)" }}>{APP_VERSION}</span>
            <span style={{ color: "var(--fg-3)" }}>Environment</span>
            <span style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", color: "var(--dt-blue-soft)" }}>{TENANT_HOST}</span>
          </div>
        </Row>
      </Card>
    </>
  );
}

function SectionApiAccess({ draft, setDraft, saved }: { draft: Draft; setDraft: (d: Draft) => void; saved: Draft }) {
  const apiUnsaved = (draft.settings.apiToken ?? "") !== (saved.settings.apiToken ?? "");
  return (
    <>
      <SectionHead
        eyebrow="App"
        title="API access"
        subtitle="Tokens Fieldcraft uses to talk to Dynatrace at ingest and query time."
      />
      <Card>
        <Row
          first
          name="DT platform API token"
          desc="Used by System Prompt Builder to fetch saved prompts via the Document API."
        >
          <SecretField
            value={draft.settings.apiToken ?? ""}
            onChange={(v) => setDraft({ ...draft, settings: { ...draft.settings, apiToken: v || undefined } })}
            placeholder="Not set — paste a token, e.g. dt0s01.XXXX…"
            unsaved={apiUnsaved}
            savedAt={saved.settings.apiToken ? "saved" : undefined}
            scopesHint={
              <>
                Scopes: <span style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", color: "var(--fg-3)" }}>document.read, document.write</span>
              </>
            }
          />
        </Row>
      </Card>
    </>
  );
}

function SectionAnthropic({
  draft,
  setDraft,
  saved,
  savedAnthropicAt,
}: {
  draft: Draft;
  setDraft: (d: Draft) => void;
  saved: Draft;
  savedAnthropicAt: string | null;
}) {
  const keyUnsaved = draft.anthropicKey !== saved.anthropicKey;
  const modelUnsaved = (draft.settings.anthropicModel ?? "") !== (saved.settings.anthropicModel ?? "");
  const autoUnsaved = (draft.settings.autoRecommend ?? false) !== (saved.settings.autoRecommend ?? false);

  const [testState, setTestState] = useState<"idle" | "testing" | "ok" | "error">("idle");
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const runTest = async () => {
    setTestState("testing");
    setTestMsg(null);
    try {
      await checkAnthropicHealth(draft.settings.anthropicModel ?? DEFAULT_ANTHROPIC_MODEL);
      setTestState("ok");
      setTestMsg("Connected — the App Function reached Anthropic with the saved key.");
    } catch (e) {
      setTestState("error");
      setTestMsg(e instanceof Error ? e.message : String(e));
    }
  };
  const testColor = testState === "ok" ? "var(--dt-green)" : testState === "error" ? "var(--danger)" : "var(--fg-3)";

  return (
    <>
      <SectionHead
        eyebrow="App"
        title="Anthropic"
        subtitle="Used at ingest time to enrich skills with context triggers and dependency analysis."
      />
      <Card>
        <Row first name="Anthropic API key" desc="Stored in its own DT document, separate from general settings.">
          <SecretField
            value={draft.anthropicKey}
            onChange={(v) => setDraft({ ...draft, anthropicKey: v })}
            placeholder="Not set — paste a key, e.g. sk-ant-api03-…"
            unsaved={keyUnsaved}
            savedAt={savedAnthropicAt ?? undefined}
          />
        </Row>
        <Row
          name="Model for enrichment"
          desc="Two calls per ingest: one for context triggers, one for dependency analysis."
          foot={<SaveFoot unsaved={modelUnsaved} />}
        >
          <NativeSelect
            value={draft.settings.anthropicModel ?? DEFAULT_ANTHROPIC_MODEL}
            onChange={(v) => setDraft({ ...draft, settings: { ...draft.settings, anthropicModel: v } })}
            options={ANTHROPIC_MODELS.map((m) => ({ value: m.id, label: m.label }))}
          />
        </Row>
        <Row
          name="Test connection"
          desc="Runs a tiny end-to-end call through the App Function using the saved key. Save a new key before testing it."
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}>
            <button
              type="button"
              onClick={() => void runTest()}
              disabled={testState === "testing"}
              style={{ ...primaryBtnStyle, background: "var(--dt-blue)", opacity: testState === "testing" ? 0.6 : 1 }}
            >
              {testState === "testing" ? "Testing…" : testState === "ok" ? "Test again" : "Test connection"}
            </button>
            {testMsg && (
              <span style={{ fontSize: 12, color: testColor, maxWidth: 420, lineHeight: 1.4 }}>
                {testState === "ok" ? "✓ " : testState === "error" ? "✕ " : ""}{testMsg}
              </span>
            )}
          </div>
        </Row>
        <Row
          name="Auto-recommend skills"
          desc="Suggest relevant skills in the System Prompt builder as the user types. Debounces Tasks section changes — 2s delay."
          foot={<SaveFoot unsaved={autoUnsaved} />}
        >
          <Toggle
            on={draft.settings.autoRecommend ?? false}
            onChange={(v) => setDraft({ ...draft, settings: { ...draft.settings, autoRecommend: v } })}
            label={(draft.settings.autoRecommend ?? false) ? "Enabled" : "Disabled"}
          />
        </Row>
      </Card>
    </>
  );
}

function SectionSkillWatcher({
  assets,
  loading,
  downloadingId,
  onDownload,
}: {
  assets: BinaryAsset[];
  loading: boolean;
  downloadingId: string | null;
  onDownload: (asset: BinaryAsset) => void;
}) {
  const meta: Record<string, { os: string; rgb: string; iconRgb: string; icon: React.ReactNode }> = {
    "skill-watcher-linux": { os: "Linux", rgb: RGB_AMBER, iconRgb: RGB_LIME, icon: IcnLinux },
    "skill-watcher-windows": { os: "Windows", rgb: RGB_BLUE, iconRgb: RGB_BLUE, icon: IcnWindows },
    "skill-watcher-config": { os: "Config", rgb: RGB_PURPLE, iconRgb: RGB_PURPLE, icon: IcnCog },
  };
  const ordered = ["skill-watcher-linux", "skill-watcher-windows", "skill-watcher-config"]
    .map((n) => assets.find((a) => a.name === n))
    .filter(Boolean) as BinaryAsset[];

  return (
    <>
      <SectionHead
        eyebrow="App"
        title="skill_watcher"
        subtitle="Standalone background tool that watches a directory for SKILL.md files and uploads new ones automatically. No runtime required — just the binary and a config file."
        badge={<span style={chipStyle(RGB_GREEN)}>New</span>}
      />
      <Card>
        <div style={{ padding: "18px 22px", display: "flex", flexDirection: "column", gap: 12 }}>
          {loading ? (
            <span style={{ fontSize: 13, color: "var(--fg-3)" }}>Loading…</span>
          ) : ordered.length === 0 ? (
            <span style={{ fontSize: 13, color: "var(--fg-3)" }}>No binaries found in storage.</span>
          ) : (
            ordered.map((asset) => {
              const m = meta[asset.name];
              if (!m) return null;
              const isDownloading = downloadingId === asset.id;
              return (
                <div
                  key={asset.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    padding: "12px 14px",
                    background: "var(--bg)",
                    border: "1px solid var(--border)",
                    borderRadius: 10,
                  }}
                >
                  <span
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 8,
                      background: rgba(m.iconRgb, 0.12),
                      border: `1px solid ${rgba(m.iconRgb, 0.3)}`,
                      color: `rgb(${m.iconRgb})`,
                      display: "grid",
                      placeItems: "center",
                      flexShrink: 0,
                    }}
                  >
                    {m.icon}
                  </span>
                  <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flex: 1 }}>
                    <div style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", fontSize: 13, fontWeight: 600, color: "var(--fg)" }}>
                      {asset.filename}
                    </div>
                    <div style={{ display: "flex", gap: 10, fontSize: 11, color: "var(--fg-3)", alignItems: "center", flexWrap: "wrap" }}>
                      <span style={chipStyle(m.rgb)}>{m.os}</span>
                      <span>{asset.info}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => onDownload(asset)}
                    disabled={isDownloading}
                    style={{ ...ghostBtnStyle, cursor: isDownloading ? "wait" : "pointer", opacity: isDownloading ? 0.7 : 1 }}
                  >
                    {IcnDownload}
                    {isDownloading ? "Downloading…" : "Download"}
                  </button>
                </div>
              );
            })
          )}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 11,
              color: "var(--fg-3)",
              padding: "10px 12px",
              background: "var(--bg-2)",
              border: "1px solid var(--border-soft)",
              borderRadius: 8,
            }}
          >
            <span style={{ color: "var(--dt-blue)" }}>{IcnInfo}</span>
            <span>
              Edit{" "}
              <span style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", color: "var(--fg-2)" }}>skill_watcher.toml</span>{" "}
              with your directory and token, then run the binary.
            </span>
            {(() => {
              const cfg = ordered.find((a) => a.name === "skill-watcher-config");
              if (!cfg) return null;
              return (
                <button
                  onClick={() => onDownload(cfg)}
                  disabled={downloadingId === cfg.id}
                  style={{
                    marginLeft: "auto",
                    background: "transparent",
                    border: "none",
                    padding: 0,
                    color: "var(--dt-blue-soft)",
                    cursor: downloadingId === cfg.id ? "wait" : "pointer",
                    fontSize: 11,
                  }}
                >
                  Config reference →
                </button>
              );
            })()}
          </div>
        </div>
      </Card>
    </>
  );
}

type CodeLang = "curl" | "ts" | "py";

const PH_ID = "<doc-id>";
const PH_VERSION = "<version>";
const Q_OLV = "optimisticLockingVersion";
const SKILL_FILTER = "type == 'se-ai-fieldcraft-skill'";

function codeSamples(method: string, path: string, tenantHost: string): Record<CodeLang, string> {
  const base = `https://${tenantHost}`;
  const url = `${base}${path}`;
  const key = `${method.toUpperCase()} ${path}`;
  switch (key) {
    case "POST /platform/document/v1/documents":
      return {
        curl: `# Create a skill document
curl -X POST "${url}" \\
  -H "Authorization: Api-Token <your-platform-token>" \\
  -F 'metadata={"name":"my-skill","type":"se-ai-fieldcraft-skill","description":"Short description"}' \\
  -F 'content=@skill.json;type=application/json'`,
        ts: `// POST a skill
const body = new FormData();
body.append("metadata", JSON.stringify({
  name: "my-skill",
  type: "se-ai-fieldcraft-skill",
  description: "Short description",
}));
body.append("content", new Blob([JSON.stringify(skill)], { type: "application/json" }));

const res = await fetch("${url}", {
  method: "POST",
  headers: { Authorization: \`Api-Token \${token}\` },
  body,
});`,
        py: `# POST a skill
import json, requests

files = {
    "metadata": (None, json.dumps({
        "name": "my-skill",
        "type": "se-ai-fieldcraft-skill",
        "description": "Short description",
    })),
    "content": ("skill.json", json.dumps(skill), "application/json"),
}

r = requests.post(
    "${url}",
    headers={"Authorization": f"Api-Token {token}"},
    files=files,
)`,
      };
    case "GET /platform/document/v1/documents":
      return {
        curl: `# List skill documents
curl --get --data-urlencode "filter=${SKILL_FILTER}" \\
  -H "Authorization: Api-Token <your-platform-token>" \\
  "${url}"`,
        ts: `const res = await fetch(
  \`${url}?filter=\${encodeURIComponent("${SKILL_FILTER}")}\`,
  { headers: { Authorization: \`Api-Token \${token}\` } },
);
const { documents, nextPageKey } = await res.json();`,
        py: `import requests

r = requests.get(
    "${url}",
    params={"filter": "${SKILL_FILTER}"},
    headers={"Authorization": f"Api-Token {token}"},
)
data = r.json()`,
      };
    case "GET /platform/document/v1/documents/{id}/content":
      return {
        curl: `# Fetch skill content
curl "${url.replace("{id}", PH_ID)}" \\
  -H "Authorization: Api-Token <your-platform-token>"`,
        ts: `const res = await fetch(
  \`${base}/platform/document/v1/documents/\${id}/content\`,
  { headers: { Authorization: \`Api-Token \${token}\` } },
);
const skill = await res.json();`,
        py: `import requests

r = requests.get(
    f"${base}/platform/document/v1/documents/{id}/content",
    headers={"Authorization": f"Api-Token {token}"},
)
skill = r.json()`,
      };
    case "PUT /platform/document/v1/documents/{id}/content":
      return {
        curl: `# Update skill content (requires ${Q_OLV})
curl -X PUT "${url.replace("{id}", PH_ID)}?${Q_OLV}=${PH_VERSION}" \\
  -H "Authorization: Api-Token <your-platform-token>" \\
  -F 'content=@skill.json;type=application/json'`,
        ts: `const body = new FormData();
body.append("content", new Blob([JSON.stringify(skill)], { type: "application/json" }));

await fetch(
  \`${base}/platform/document/v1/documents/\${id}/content?${Q_OLV}=\${version}\`,
  { method: "PUT", headers: { Authorization: \`Api-Token \${token}\` }, body },
);`,
        py: `import json, requests

files = {"content": ("skill.json", json.dumps(skill), "application/json")}
r = requests.put(
    f"${base}/platform/document/v1/documents/{id}/content",
    params={"${Q_OLV}": version},
    headers={"Authorization": f"Api-Token {token}"},
    files=files,
)`,
      };
    case "DELETE /platform/document/v1/documents/{id}":
      return {
        curl: `# Delete a skill (requires ${Q_OLV})
curl -X DELETE "${url.replace("{id}", PH_ID)}?${Q_OLV}=${PH_VERSION}" \\
  -H "Authorization: Api-Token <your-platform-token>"`,
        ts: `await fetch(
  \`${base}/platform/document/v1/documents/\${id}?${Q_OLV}=\${version}\`,
  { method: "DELETE", headers: { Authorization: \`Api-Token \${token}\` } },
);`,
        py: `import requests

r = requests.delete(
    f"${base}/platform/document/v1/documents/{id}",
    params={"${Q_OLV}": version},
    headers={"Authorization": f"Api-Token {token}"},
)`,
      };
    default:
      return { curl: `# ${key}\n# ${url}`, ts: `// ${key}\n// ${url}`, py: `# ${key}\n# ${url}` };
  }
}

const CodeTabs: React.FC<{ samples: Record<CodeLang, string> }> = ({ samples }) => {
  const [lang, setLang] = useState<CodeLang>("curl");
  const [copied, setCopied] = useState(false);
  const labels: Record<CodeLang, string> = { curl: "curl", ts: "TypeScript", py: "Python" };
  const copy = () => {
    try {
      void navigator.clipboard?.writeText(samples[lang]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (err) {
      console.error("[Settings] clipboard write failed:", err);
    }
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 2, borderBottom: "1px solid var(--border-soft)" }}>
        {(["curl", "ts", "py"] as CodeLang[]).map((l) => {
          const active = lang === l;
          return (
            <button
              key={l}
              onClick={() => setLang(l)}
              style={{
                background: "transparent",
                border: "none",
                borderBottom: `2px solid ${active ? "var(--dt-purple)" : "transparent"}`,
                color: active ? "var(--fg)" : "var(--fg-3)",
                padding: "8px 12px",
                fontSize: 12,
                fontWeight: active ? 600 : 500,
                cursor: "pointer",
              }}
            >
              {labels[l]}
            </button>
          );
        })}
        <button onClick={copy} style={{ ...pillBtnStyleSm, marginLeft: "auto" }}>
          {IcnCopy}
          {copied ? "Copied ✓" : "Copy"}
        </button>
      </div>
      <pre
        style={{
          margin: 0,
          padding: "12px 14px",
          fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
          fontSize: 12,
          color: "var(--fg-2)",
          background: "var(--bg)",
          overflowX: "auto",
          lineHeight: 1.55,
          whiteSpace: "pre",
        }}
      >
        {samples[lang]}
      </pre>
    </div>
  );
};

function SectionApiReference() {
  const [expanded, setExpanded] = useState<string | null>(null);
  const paths = SKILL_API_SPEC.paths as Record<string, Record<string, { summary: string; description?: string }>>;
  const schemaProps = SKILL_API_SPEC.components.schemas.Skill.properties as Record<
    string,
    { type: string; description?: string; format?: string }
  >;
  const verbColor: Record<string, string> = {
    get: RGB_BLUE,
    post: RGB_GREEN,
    put: RGB_AMBER,
    delete: RGB_DANGER,
  };

  return (
    <>
      <SectionHead
        eyebrow="App"
        title="API reference"
        subtitle="OpenAPI spec for programmatically submitting SKILL.md files to this app."
        right={
          <button onClick={() => downloadOpenApiSpec(TENANT_HOST.split(".")[0])} style={ghostBtnStyle}>
            {IcnDownload}
            Download OpenAPI Spec
          </button>
        }
      />
      <Card>
        <Row first name="Base URL" desc="All endpoints are rooted here.">
          <div style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", fontSize: 13, color: "var(--dt-blue-soft)" }}>
            https://{TENANT_HOST}
          </div>
          <div style={{ display: "flex", gap: 14, fontSize: 11, color: "var(--fg-3)" }}>
            <span>
              Auth: <span style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", color: "var(--dt-lime)" }}>Api-Token</span>
            </span>
            <span>
              Doc type: <span style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", color: "var(--dt-blue)" }}>se-ai-fieldcraft-skill</span>
            </span>
          </div>
        </Row>
        <Row name="Endpoints" desc="Click a row to inspect summary and description.">
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {Object.entries(paths).map(([path, methods]) =>
              Object.entries(methods).map(([method, op]) => {
                const key = `${method}:${path}`;
                const isOpen = expanded === key;
                const verb = method.toLowerCase();
                const rgb = verbColor[verb] ?? RGB_BLUE;
                return (
                  <div key={key} style={{ border: "1px solid var(--border-soft)", borderRadius: 8, background: "var(--bg)" }}>
                    <button
                      onClick={() => setExpanded(isOpen ? null : key)}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: "10px 12px",
                        background: "transparent",
                        border: "none",
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <span style={{ ...chipStyle(rgb), minWidth: 60, justifyContent: "center" }}>{verb}</span>
                      <span style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", fontSize: 12, color: "var(--fg)", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {path.replace(/{([^}]+)}/g, (_, p) => `{${p}}`)}
                      </span>
                      <span style={{ fontSize: 11, color: "var(--fg-3)" }}>{op.summary}</span>
                      <span style={{ fontSize: 10, color: "var(--fg-mute)" }}>{isOpen ? "▲" : "▼"}</span>
                    </button>
                    {isOpen && (
                      <div style={{ borderTop: "1px solid var(--border-soft)", display: "flex", flexDirection: "column" }}>
                        <div style={{ padding: "10px 14px", fontSize: 12, color: "var(--fg-2)", lineHeight: 1.5 }}>
                          {op.description ?? op.summary}
                        </div>
                        <CodeTabs samples={codeSamples(verb, path, TENANT_HOST)} />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </Row>
        <Row name="Skill JSON schema" desc="Required fields for POST /documents.">
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
            <thead>
              <tr>
                {["Field", "Type", "Description"].map((h) => (
                  <th
                    key={h}
                    style={{
                      textAlign: "left",
                      padding: "6px 8px",
                      borderBottom: "1px solid var(--border-soft)",
                      color: "var(--fg-mute)",
                      fontWeight: 600,
                      fontSize: 10,
                      letterSpacing: "0.1em",
                      textTransform: "uppercase",
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.entries(schemaProps).map(([field, def]) => (
                <tr key={field} style={{ borderBottom: "1px solid var(--border-soft)" }}>
                  <td style={{ padding: "5px 8px", fontFamily: "'IBM Plex Mono', ui-monospace, monospace", color: "var(--dt-blue)" }}>{field}</td>
                  <td style={{ padding: "5px 8px", fontFamily: "'IBM Plex Mono', ui-monospace, monospace", color: "var(--dt-lime)" }}>
                    {def.type}
                    {def.format ? ` (${def.format})` : ""}
                  </td>
                  <td style={{ padding: "5px 8px", color: "var(--fg-3)" }}>{def.description ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Row>
      </Card>
    </>
  );
}

function SectionSources({
  draft,
  setDraft,
  saved,
  setSaved,
  skillCountsBySource,
  setSkillCountsBySource,
}: {
  draft: Draft;
  setDraft: (d: Draft) => void;
  saved: Draft;
  setSaved: (d: Draft) => void;
  skillCountsBySource: Record<string, number>;
  setSkillCountsBySource: React.Dispatch<React.SetStateAction<Record<string, number>>>;
}) {
  const [newSource, setNewSource] = useState("");
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [editingSource, setEditingSource] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const pathRefs = React.useRef<Record<string, HTMLInputElement | null>>({});
  const sanitizePath = (raw: string) => raw.replace(/[`<>${}|;&]/g, "").slice(0, 256);

  const addSource = () => {
    const trimmed = newSource.trim();
    if (!trimmed) return;
    if (draft.settings.sources.some((s) => s.toLowerCase() === trimmed.toLowerCase())) return;
    setDraft({
      ...draft,
      settings: normalizeSettings({ ...draft.settings, sources: [...draft.settings.sources, trimmed] }),
    });
    setNewSource("");
  };
  const removeSource = (name: string) => {
    if ((PROTECTED_SOURCES as readonly string[]).includes(name)) return;
    setDraft({
      ...draft,
      settings: normalizeSettings({ ...draft.settings, sources: draft.settings.sources.filter((s) => s !== name) }),
    });
    setOpenMenu(null);
  };
  const setSourcePath = (name: string, path: string) => {
    setDraft({
      ...draft,
      settings: { ...draft.settings, sourcePaths: { ...(draft.settings.sourcePaths ?? {}), [name]: sanitizePath(path) } },
    });
  };

  const viewPath = (name: string) => {
    const path = (draft.settings.sourcePaths ?? {})[name] ?? "";
    try {
      void navigator.clipboard?.writeText(path || "(no path)");
      setCopiedPath(name);
      setTimeout(() => setCopiedPath((p) => (p === name ? null : p)), 1500);
    } catch (err) {
      console.error("[Settings] clipboard write failed:", err);
    }
    setOpenMenu(null);
  };

  const startChangePath = (name: string) => {
    setOpenMenu(null);
    setTimeout(() => pathRefs.current[name]?.focus(), 0);
  };

  const startRename = (name: string) => {
    if ((PROTECTED_SOURCES as readonly string[]).includes(name)) return;
    setEditingSource(name);
    setEditValue(name);
    setOpenMenu(null);
  };

  const cancelRename = () => {
    setEditingSource(null);
    setEditValue("");
  };

  const applyRename = async (oldName: string) => {
    const newName = editValue.trim();
    if (!newName || newName === oldName) {
      cancelRename();
      return;
    }
    if (draft.settings.sources.some((s) => s.toLowerCase() === newName.toLowerCase() && s !== oldName)) {
      cancelRename();
      return;
    }
    setRenaming(true);
    try {
      // Build the renamed settings on top of `saved` so this becomes an
      // atomic, self-contained save (other unsaved fields stay in draft).
      const renamedSources = saved.settings.sources.map((s) => (s === oldName ? newName : s));
      const renamedPaths: Record<string, string> = { ...(saved.settings.sourcePaths ?? {}) };
      if (oldName in renamedPaths) {
        renamedPaths[newName] = renamedPaths[oldName];
        delete renamedPaths[oldName];
      }
      const renamedDefaultSource = saved.settings.defaultSource === oldName ? newName : saved.settings.defaultSource;
      const renamedSaved: AppSettings = normalizeSettings({
        ...saved.settings,
        sources: renamedSources,
        sourcePaths: renamedPaths,
        defaultSource: renamedDefaultSource,
      });

      const skills = await listSkills();
      const toUpdate = skills.filter((s) => s.source === oldName);
      await Promise.all(toUpdate.map((s) => patchSkill({ ...s, source: newName })));
      await saveSettings(renamedSaved);

      setSaved({ ...saved, settings: renamedSaved });

      // Apply rename on draft too, preserving any other unsaved edits.
      const draftSources = draft.settings.sources.map((s) => (s === oldName ? newName : s));
      const draftPaths: Record<string, string> = { ...(draft.settings.sourcePaths ?? {}) };
      if (oldName in draftPaths) {
        draftPaths[newName] = draftPaths[oldName];
        delete draftPaths[oldName];
      }
      const draftDefaultSource = draft.settings.defaultSource === oldName ? newName : draft.settings.defaultSource;
      setDraft({
        ...draft,
        settings: normalizeSettings({
          ...draft.settings,
          sources: draftSources,
          sourcePaths: draftPaths,
          defaultSource: draftDefaultSource,
        }),
      });

      setSkillCountsBySource((prev) => {
        const next = { ...prev };
        if (oldName in next) {
          next[newName] = (next[newName] ?? 0) + next[oldName];
          delete next[oldName];
        }
        return next;
      });
    } finally {
      setRenaming(false);
      cancelRename();
    }
  };

  return (
    <>
      <SectionHead
        eyebrow="Content"
        title="Source categories"
        subtitle="Add or remove categories shown in the upload dropdown. Built-in sources cannot be removed."
      />
      <Card>
        {draft.settings.sources.map((src, i) => {
          const isProtected = (PROTECTED_SOURCES as readonly string[]).includes(src);
          const path = (draft.settings.sourcePaths ?? {})[src] ?? "";
          const placeholder = !path;
          const count = skillCountsBySource[src] ?? 0;
          const isEditing = editingSource === src;
          if (isEditing) {
            return (
              <div
                key={src}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  padding: "14px 22px",
                  borderTop: i === 0 ? "none" : "1px solid var(--border-soft)",
                }}
              >
                <span style={{ color: "var(--fg-3)" }}>{IcnFolder}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <TextField
                    value={editValue}
                    onChange={setEditValue}
                    placeholder="New name"
                  />
                </div>
                <span style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", fontSize: 11, color: "var(--fg-3)", flexShrink: 0 }}>
                  {count} skill{count !== 1 ? "s" : ""}
                </span>
                <button onClick={() => void applyRename(src)} disabled={renaming} style={primaryBtnStyle}>
                  {renaming ? "Saving…" : "Save"}
                </button>
                <button onClick={cancelRename} disabled={renaming} style={ghostBtnStyle}>
                  Cancel
                </button>
              </div>
            );
          }
          return (
            <div
              key={src}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                padding: "14px 22px",
                borderTop: i === 0 ? "none" : "1px solid var(--border-soft)",
                position: "relative",
              }}
            >
              <span style={{ color: "var(--fg-3)" }}>{IcnFolder}</span>
              <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0, flex: 1 }}>
                <span style={{ fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 8, color: "var(--fg)" }}>
                  {src}
                  {isProtected ? <span style={chipStyle(RGB_LIME)}>Built-in</span> : <span style={chipStyle(RGB_GREEN)}>User</span>}
                  {copiedPath === src && (
                    <span style={{ fontSize: 11, color: "var(--dt-green)" }}>Copied path ✓</span>
                  )}
                </span>
                <input
                  ref={(el) => { pathRefs.current[src] = el; }}
                  value={path}
                  onChange={(e) => setSourcePath(src, e.target.value)}
                  placeholder="~/claude/skills/claude-code"
                  style={{
                    background: "transparent",
                    border: "none",
                    outline: "none",
                    color: placeholder ? "var(--fg-mute)" : "var(--fg-3)",
                    fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
                    fontSize: 11,
                    padding: 0,
                    minWidth: 0,
                  }}
                />
              </div>
              <span style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", fontSize: 11, color: "var(--fg-3)", flexShrink: 0 }}>
                {count} skill{count !== 1 ? "s" : ""}
              </span>
              <button
                onClick={() => setOpenMenu(openMenu === src ? null : src)}
                title="More"
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 6,
                  border: "1px solid var(--border)",
                  background: "transparent",
                  color: "var(--fg-3)",
                  display: "grid",
                  placeItems: "center",
                  cursor: "pointer",
                }}
              >
                ⋯
              </button>
              {openMenu === src && (
                <div
                  style={{
                    position: "absolute",
                    right: 22,
                    top: "calc(100% - 6px)",
                    background: "var(--bg-1)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    padding: 4,
                    zIndex: 10,
                    boxShadow: "0 8px 24px rgba(0, 0, 0, 0.5)",
                    minWidth: 160,
                    display: "flex",
                    flexDirection: "column",
                  }}
                >
                  <button onClick={() => viewPath(src)} style={menuItemStyle}>
                    {IcnEye}
                    View path
                  </button>
                  {!isProtected && (
                    <button onClick={() => startRename(src)} style={menuItemStyle}>
                      {IcnPencil}
                      Rename
                    </button>
                  )}
                  {!isProtected && (
                    <button onClick={() => startChangePath(src)} style={menuItemStyle}>
                      {IcnFolder}
                      Change path
                    </button>
                  )}
                  {!isProtected && (
                    <>
                      <div style={{ height: 1, background: "var(--border-soft)", margin: "4px 0" }} />
                      <button
                        onClick={() => removeSource(src)}
                        style={{ ...menuItemStyle, color: "var(--danger)" }}
                      >
                        {IcnTrash}
                        Remove
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
        <Row name="Add a source category" desc="Optional path. Without a path, the source is selection-only.">
          <div style={{ display: "flex", gap: 8 }}>
            <div style={{ flex: 1 }}>
              <TextField
                value={newSource}
                onChange={setNewSource}
                placeholder="e.g. MCP Plugin"
              />
            </div>
            <button onClick={addSource} style={ghostBtnStyle}>
              {IcnPlus}
              Add
            </button>
          </div>
        </Row>
      </Card>
    </>
  );
}

interface CategoryEntry {
  name: string;
  count: number;
}
function SectionSkillCategories({
  categories,
  setCategories,
  draft,
  setDraft,
}: {
  categories: CategoryEntry[];
  setCategories: React.Dispatch<React.SetStateAction<CategoryEntry[]>>;
  draft: Draft;
  setDraft: (d: Draft) => void;
}) {
  const [newCategory, setNewCategory] = useState("");
  const [editingName, setEditingName] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [savingRename, setSavingRename] = useState(false);

  const addCategory = () => {
    const trimmed = newCategory.trim();
    if (!trimmed) return;
    if (categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) return;
    setCategories((prev) => [...prev, { name: trimmed, count: 0 }]);
    setDraft({
      ...draft,
      settings: normalizeSettings({
        ...draft.settings,
        customCategories: [...(draft.settings.customCategories ?? []), trimmed],
      }),
    });
    setNewCategory("");
  };

  const startEdit = (name: string) => {
    setEditingName(name);
    setEditValue(name);
  };

  const applyRename = async (oldName: string) => {
    const newName = editValue.trim();
    if (!newName || newName === oldName) {
      setEditingName(null);
      return;
    }
    setSavingRename(true);
    try {
      const skills = await listSkills();
      const toUpdate = skills.filter((s) => (s.category || "General") === oldName);
      await Promise.all(toUpdate.map((s) => patchSkill({ ...s, category: newName })));
      setCategories((prev) => prev.map((c) => (c.name === oldName ? { ...c, name: newName } : c)));
    } finally {
      setSavingRename(false);
      setEditingName(null);
    }
  };

  return (
    <>
      <SectionHead
        eyebrow="Content"
        title="Skill categories"
        subtitle="Rename a category to update all skills assigned to it."
      />
      <Card>
        {categories.length === 0 ? (
          <Row first name="No categories" desc="Upload skills first or add one below.">
            <span style={{ fontSize: 13, color: "var(--fg-3)" }}>—</span>
          </Row>
        ) : (
          categories.map((cat, i) => (
            <div
              key={cat.name}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                padding: "12px 22px",
                borderTop: i === 0 ? "none" : "1px solid var(--border-soft)",
              }}
            >
              {editingName === cat.name ? (
                <>
                  <div style={{ flex: 1 }}>
                    <TextField value={editValue} onChange={setEditValue} />
                  </div>
                  <span style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", fontSize: 11, color: "var(--fg-3)" }}>
                    {cat.count} skill{cat.count !== 1 ? "s" : ""}
                  </span>
                  <button onClick={() => applyRename(cat.name)} disabled={savingRename} style={primaryBtnStyle}>
                    {savingRename ? "Saving…" : "Save"}
                  </button>
                  <button onClick={() => setEditingName(null)} disabled={savingRename} style={ghostBtnStyle}>
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <span style={{ fontSize: 13, color: "var(--fg)", flex: 1 }}>{cat.name}</span>
                  <span style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", fontSize: 11, color: "var(--fg-3)" }}>
                    {cat.count} skill{cat.count !== 1 ? "s" : ""}
                  </span>
                  <button onClick={() => startEdit(cat.name)} style={ghostBtnStyle}>
                    {IcnPencil}
                    Rename
                  </button>
                </>
              )}
            </div>
          ))
        )}
        <Row name="Add a skill category" desc="Becomes selectable when uploading new skills.">
          <div style={{ display: "flex", gap: 8 }}>
            <div style={{ flex: 1 }}>
              <TextField value={newCategory} onChange={setNewCategory} placeholder="e.g. Scripting" />
            </div>
            <button onClick={addCategory} style={ghostBtnStyle}>
              {IcnPlus}
              Add
            </button>
          </div>
        </Row>
      </Card>
    </>
  );
}

function SectionPlatforms({ draft, setDraft }: { draft: Draft; setDraft: (d: Draft) => void }) {
  const [newPlatform, setNewPlatform] = useState("");

  const addPlatform = () => {
    const trimmed = newPlatform.trim();
    if (!trimmed) return;
    if ((draft.settings.customPlatforms ?? []).some((p) => p.toLowerCase() === trimmed.toLowerCase())) return;
    setDraft({
      ...draft,
      settings: normalizeSettings({
        ...draft.settings,
        customPlatforms: [...(draft.settings.customPlatforms ?? []), trimmed],
      }),
    });
    setNewPlatform("");
  };
  const removePlatform = (name: string) => {
    setDraft({
      ...draft,
      settings: normalizeSettings({
        ...draft.settings,
        customPlatforms: (draft.settings.customPlatforms ?? []).filter((p) => p !== name),
      }),
    });
  };

  const platforms = draft.settings.customPlatforms ?? [];

  return (
    <>
      <SectionHead
        eyebrow="Content"
        title="Skill platforms"
        subtitle="Platforms are the second taxonomy dimension (e.g. AWS, Kubernetes, Java). Applied per skill alongside category."
      />
      <Card>
        {platforms.length === 0 ? (
          <Row first name="No platforms" desc="Add one below to start tagging skills.">
            <span style={{ fontSize: 13, color: "var(--fg-3)" }}>—</span>
          </Row>
        ) : (
          platforms.map((p, i) => (
            <div
              key={p}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                padding: "12px 22px",
                borderTop: i === 0 ? "none" : "1px solid var(--border-soft)",
              }}
            >
              <span style={{ fontSize: 13, color: "var(--fg)", flex: 1 }}>{p}</span>
              <button onClick={() => removePlatform(p)} style={dangerGhostBtnStyle}>
                {IcnTrash}
                Remove
              </button>
            </div>
          ))
        )}
        <Row name="Add a platform" desc="e.g. AWS, Kubernetes, Java">
          <div style={{ display: "flex", gap: 8 }}>
            <div style={{ flex: 1 }}>
              <TextField value={newPlatform} onChange={setNewPlatform} placeholder="e.g. AWS" />
            </div>
            <button onClick={addPlatform} style={ghostBtnStyle}>
              {IcnPlus}
              Add
            </button>
          </div>
        </Row>
      </Card>
    </>
  );
}

function SectionVisibility({
  draft,
  setDraft,
  saved,
  bulkProgress,
  onBulk,
}: {
  draft: Draft;
  setDraft: (d: Draft) => void;
  saved: Draft;
  bulkProgress: { done: number; total: number } | null;
  onBulk: (v: "public" | "private") => void;
}) {
  const [confirm, setConfirm] = useState<"public" | "private" | null>(null);
  const visUnsaved = (draft.settings.documentVisibility ?? "private") !== (saved.settings.documentVisibility ?? "private");
  return (
    <>
      <SectionHead
        eyebrow="Content"
        title="Document visibility"
        subtitle="Whether new skills and prompts are private to you or shared across the tenant."
      />
      <Card>
        <Row
          first
          name="Default visibility"
          desc="Applies to new uploads only. Existing documents keep their current visibility."
          foot={<SaveFoot unsaved={visUnsaved} />}
        >
          <Segmented
            options={[
              { value: "private", label: "Private", icon: IcnLock },
              { value: "public", label: "Public", icon: IcnGlobe },
            ]}
            value={draft.settings.documentVisibility ?? "private"}
            onChange={(v) => setDraft({ ...draft, settings: { ...draft.settings, documentVisibility: v as "public" | "private" } })}
          />
        </Row>
        <Row
          name="Bulk update existing"
          desc="Destructive — flips every existing skill + prompt in this tenant. Requires confirmation."
        >
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button onClick={() => setConfirm("public")} disabled={!!bulkProgress} style={dangerGhostBtnStyle}>
              Make all public
            </button>
            <button onClick={() => setConfirm("private")} disabled={!!bulkProgress} style={dangerGhostBtnStyle}>
              Make all private
            </button>
            {bulkProgress && (
              <span style={{ fontSize: 11, color: "var(--fg-3)" }}>
                Updating… {bulkProgress.done} / {bulkProgress.total}
              </span>
            )}
          </div>
        </Row>
      </Card>
      {confirm && (
        <ConfirmModal
          title={`Make all documents ${confirm}`}
          body={
            <>
              This will update <strong>every skill</strong> and the prompts blob in this tenant. The operation is not reversible per-document
              without another bulk run.
            </>
          }
          confirmLabel={`Make all ${confirm}`}
          destructive
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            const v = confirm;
            setConfirm(null);
            onBulk(v);
          }}
        />
      )}
    </>
  );
}

function SectionFeedback({ draft, setDraft, saved }: { draft: Draft; setDraft: (d: Draft) => void; saved: Draft }) {
  const email = draft.settings.feedbackEmail ?? DEFAULT_FEEDBACK_EMAIL;
  const emailUnsaved = email !== (saved.settings.feedbackEmail ?? DEFAULT_FEEDBACK_EMAIL);
  return (
    <>
      <SectionHead
        eyebrow="App"
        title="Feedback"
        subtitle="Where the app's Feedback page sends bug reports and feature requests."
      />
      <Card>
        <Row
          first
          name="Feedback email"
          desc="The mailto: recipient used by the Feedback page's 'Send feedback' button."
          foot={<SaveFoot unsaved={emailUnsaved} />}
        >
          <input
            type="email"
            value={email}
            onChange={(e) => setDraft({ ...draft, settings: { ...draft.settings, feedbackEmail: e.target.value } })}
            placeholder={DEFAULT_FEEDBACK_EMAIL}
            style={{
              background: "var(--bg)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              color: "var(--fg)",
              padding: "8px 12px",
              fontSize: 13,
              width: 320,
              fontFamily: "inherit",
            }}
          />
        </Row>
      </Card>
    </>
  );
}

function SectionUpload({ draft, setDraft, saved }: { draft: Draft; setDraft: (d: Draft) => void; saved: Draft }) {
  const defaultSourceUnsaved = draft.settings.defaultSource !== saved.settings.defaultSource;
  return (
    <>
      <SectionHead
        eyebrow="Content"
        title="Upload defaults"
        subtitle="Pre-selects the source category when uploading new skills."
      />
      <Card>
        <Row
          first
          name="Default skill source"
          desc="Used by the upload dialog as the initial selection."
          foot={<SaveFoot unsaved={defaultSourceUnsaved} />}
        >
          <NativeSelect
            value={draft.settings.defaultSource}
            onChange={(v) => setDraft({ ...draft, settings: { ...draft.settings, defaultSource: v } })}
            options={draft.settings.sources.map((s) => ({ value: s, label: s }))}
          />
        </Row>
      </Card>
    </>
  );
}

function SectionTopology({ draft, setDraft, saved }: { draft: Draft; setDraft: (d: Draft) => void; saved: Draft }) {
  const pmiUnsaved = (draft.settings.pmiThreshold ?? 0.4) !== (saved.settings.pmiThreshold ?? 0.4);
  const depthUnsaved = (draft.settings.graphDepth ?? 2) !== (saved.settings.graphDepth ?? 2);
  const recomputeUnsaved = (draft.settings.autoRecomputeEvery ?? 5) !== (saved.settings.autoRecomputeEvery ?? 5);
  const isolatedUnsaved = (draft.settings.showIsolatedNodes ?? true) !== (saved.settings.showIsolatedNodes ?? true);
  return (
    <>
      <SectionHead
        eyebrow="Other"
        title="Topology · graph settings"
        subtitle="PMI threshold, traversal depth, and auto-recompute cadence. Drives the Topology page."
      />
      <Card>
        <Row
          first
          name="PMI threshold default"
          desc="Edges below this PMI score are hidden by default."
          foot={<SaveFoot unsaved={pmiUnsaved} />}
        >
          <Slider
            value={draft.settings.pmiThreshold ?? 0.4}
            min={0}
            max={1}
            step={0.05}
            onChange={(v) => setDraft({ ...draft, settings: { ...draft.settings, pmiThreshold: v } })}
            formatValue={(v) => v.toFixed(2)}
          />
        </Row>
        <Row
          name="Graph traversal depth"
          desc="How many hops out from a focused skill to render."
          foot={<SaveFoot unsaved={depthUnsaved} />}
        >
          <Slider
            value={draft.settings.graphDepth ?? 2}
            min={1}
            max={5}
            step={1}
            onChange={(v) => setDraft({ ...draft, settings: { ...draft.settings, graphDepth: v } })}
            formatValue={(v) => `${v} hops`}
          />
        </Row>
        <Row
          name="Auto-recompute every N saves"
          desc="Re-runs PMI scoring after this many edits."
          foot={<SaveFoot unsaved={recomputeUnsaved} />}
        >
          <Slider
            value={draft.settings.autoRecomputeEvery ?? 5}
            min={1}
            max={20}
            step={1}
            onChange={(v) => setDraft({ ...draft, settings: { ...draft.settings, autoRecomputeEvery: v } })}
            formatValue={(v) => `${v}`}
          />
        </Row>
        <Row
          name="Show isolated nodes"
          desc="Include skills with no edges above the current threshold in the graph view."
          foot={<SaveFoot unsaved={isolatedUnsaved} />}
        >
          <Toggle
            on={draft.settings.showIsolatedNodes ?? true}
            onChange={(v) => setDraft({ ...draft, settings: { ...draft.settings, showIsolatedNodes: v } })}
            label={(draft.settings.showIsolatedNodes ?? true) ? "Enabled" : "Disabled"}
          />
        </Row>
      </Card>
    </>
  );
}

// ── Main page shell ──────────────────────────────────────────────────────────
export const SettingsPage = () => {
  const [saved, setSaved] = useState<Draft>(emptyDraft());
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [savedAnthropicAt, setSavedAnthropicAt] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [categories, setCategories] = useState<CategoryEntry[]>([]);
  const [skillCountsBySource, setSkillCountsBySource] = useState<Record<string, number>>({});
  const [categoriesLoading, setCategoriesLoading] = useState(true);

  const [binaryAssets, setBinaryAssets] = useState<BinaryAsset[]>([]);
  const [binaryAssetsLoading, setBinaryAssetsLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null);

  // Active section — persisted via a real route segment (/settings/:section) rather
  // than a URL fragment, since the Dynatrace platform iframe doesn't forward URL
  // fragments to the app on a fresh navigation, only the pathname.
  const { section: routeSection } = useParams<{ section?: string }>();
  const navigate = useNavigate();
  const activeSection: SectionId =
    (RAIL.flatMap((g) => g.items).find((it) => it.id === routeSection)?.id as SectionId) ?? "info";
  const goToSection = useCallback((id: SectionId) => navigate(`/settings/${id}`, { replace: true }), [navigate]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [s, key, skills, assets] = await Promise.all([
          loadSettings(),
          loadAnthropicKey(),
          listSkills(),
          listBinaryAssets(),
        ]);
        if (cancelled) return;
        const normalized = normalizeSettings(s);
        const initial: Draft = { settings: normalized, anthropicKey: key ?? "" };
        setSaved(initial);
        setDraft(initial);
        setSavedAnthropicAt(key ? "previously" : null);
        // counts by source + by category
        const catCounts = new Map<string, number>();
        const srcCounts: Record<string, number> = {};
        for (const sk of skills) {
          const cat = sk.category || "General";
          catCounts.set(cat, (catCounts.get(cat) ?? 0) + 1);
          srcCounts[sk.source] = (srcCounts[sk.source] ?? 0) + 1;
        }
        for (const c of normalized.customCategories ?? []) if (!catCounts.has(c)) catCounts.set(c, 0);
        setCategories(
          [...catCounts.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }))
        );
        setSkillCountsBySource(srcCounts);
        setBinaryAssets(assets);
      } catch (e) {
        console.error("[Settings] load:", e);
      } finally {
        if (!cancelled) {
          setLoading(false);
          setCategoriesLoading(false);
          setBinaryAssetsLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const unsavedFields = useMemo(() => diffFields(draft, saved), [draft, saved]);
  const unsavedCount = unsavedFields.length;
  const unsavedSectionIds = useMemo(() => new Set(unsavedFields.map((f) => f.section)), [unsavedFields]);
  const unsavedSectionLabels = useMemo(() => {
    const labels: string[] = [];
    for (const group of RAIL) {
      for (const it of group.items) if (unsavedSectionIds.has(it.id)) labels.push(it.label);
    }
    return labels;
  }, [unsavedSectionIds]);

  const handleSave = useCallback(async () => {
    if (unsavedCount === 0) return;
    setSaving(true);
    setError(null);
    try {
      const tasks: Promise<unknown>[] = [];
      // settings — save the whole object if any settings field differs
      const settingsChanged = unsavedFields.some((f) => f.field !== "anthropicKey");
      if (settingsChanged) tasks.push(saveSettings(draft.settings));
      const keyChanged = draft.anthropicKey !== saved.anthropicKey;
      if (keyChanged) tasks.push(saveAnthropicKey(draft.anthropicKey.trim()));
      await Promise.all(tasks);
      setSaved(draft);
      if (keyChanged) setSavedAnthropicAt("just now");
    } catch (e) {
      setError(`Save failed: ${String(e)}`);
    } finally {
      setSaving(false);
    }
  }, [unsavedCount, unsavedFields, draft, saved]);

  const handleDiscard = useCallback(() => setDraft(saved), [saved]);

  const handleBulkVisibility = useCallback(async (v: "public" | "private") => {
    setBulkProgress({ done: 0, total: 0 });
    try {
      await setAllDocumentsVisibility("se-ai-fieldcraft-skill", v === "public", (done, total) =>
        setBulkProgress({ done, total })
      );
      await setAllDocumentsVisibility("se-ai-fieldcraft", v === "public", () => {});
    } catch (e) {
      setError(`Bulk visibility update failed: ${String(e)}`);
    } finally {
      setBulkProgress(null);
    }
  }, []);

  const handleDownloadAsset = useCallback(async (asset: BinaryAsset) => {
    setDownloadingId(asset.id);
    try {
      await downloadBinaryAsset(asset);
    } catch (e) {
      setError(`Download failed: ${String(e)}`);
    } finally {
      setDownloadingId(null);
    }
  }, []);

  const renderSection = () => {
    switch (activeSection) {
      case "info":
        return <SectionAppInfo />;
      case "api":
        return <SectionApiAccess draft={draft} setDraft={setDraft} saved={saved} />;
      case "anthropic":
        return <SectionAnthropic draft={draft} setDraft={setDraft} saved={saved} savedAnthropicAt={savedAnthropicAt} />;
      case "watcher":
        return (
          <SectionSkillWatcher
            assets={binaryAssets}
            loading={binaryAssetsLoading}
            downloadingId={downloadingId}
            onDownload={handleDownloadAsset}
          />
        );
      case "api-ref":
        return <SectionApiReference />;
      case "feedback":
        return <SectionFeedback draft={draft} setDraft={setDraft} saved={saved} />;
      case "sources":
        return (
          <SectionSources
            draft={draft}
            setDraft={setDraft}
            saved={saved}
            setSaved={setSaved}
            skillCountsBySource={skillCountsBySource}
            setSkillCountsBySource={setSkillCountsBySource}
          />
        );
      case "categories":
        return <SectionSkillCategories categories={categories} setCategories={setCategories} draft={draft} setDraft={setDraft} />;
      case "platforms":
        return <SectionPlatforms draft={draft} setDraft={setDraft} />;
      case "visibility":
        return (
          <SectionVisibility
            draft={draft}
            setDraft={setDraft}
            saved={saved}
            bulkProgress={bulkProgress}
            onBulk={handleBulkVisibility}
          />
        );
      case "upload":
        return <SectionUpload draft={draft} setDraft={setDraft} saved={saved} />;
      case "topology":
        return <SectionTopology draft={draft} setDraft={setDraft} saved={saved} />;
    }
  };

  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        height: "calc(100vh - 56px)",
        overflow: "hidden",
        background: "var(--bg)",
        color: "var(--fg)",
      }}
    >
      {/* Page header */}
      <header
        style={{
          padding: "24px 36px 18px",
          display: "flex",
          alignItems: "flex-end",
          gap: 24,
          borderBottom: "1px solid var(--border-soft)",
          flexShrink: 0,
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--fg-3)", marginBottom: 6 }}>
            <span>SE Fieldcraft</span>
            <span style={{ width: 4, height: 4, borderRadius: "50%", background: "var(--fg-mute)" }} />
            <span style={{ color: "var(--fg-2)" }}>Settings</span>
          </div>
          <h1 style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.015em", margin: 0, color: "var(--fg)" }}>Settings</h1>
          <p
            style={{
              fontSize: 13,
              color: "var(--fg-3)",
              margin: "4px 0 0",
              fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
            }}
          >
            11 sections · tokens, sources, taxonomies, graph behavior
          </p>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 14 }}>
          {unsavedCount > 0 && (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "5px 12px",
                borderRadius: 999,
                background: rgba(RGB_AMBER, 0.12),
                color: "var(--warn)",
                border: `1px solid ${rgba(RGB_AMBER, 0.3)}`,
                fontSize: 11,
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                fontWeight: 600,
              }}
            >
              {IcnInfo}
              {unsavedCount} unsaved change{unsavedCount > 1 ? "s" : ""}
            </span>
          )}
        </div>
      </header>

      {/* Body */}
      <div style={{ display: "grid", gridTemplateColumns: "240px minmax(0, 1fr)", flex: 1, minHeight: 0 }}>
        {/* Rail */}
        <aside
          style={{
            borderRight: "1px solid var(--border-soft)",
            padding: "20px 12px 24px",
            display: "flex",
            flexDirection: "column",
            gap: 4,
            background: "rgba(19, 24, 38, 0.5)",
            overflowY: "auto",
          }}
        >
          {RAIL.map((group, gi) => (
            <React.Fragment key={gi}>
              <div
                style={{
                  padding: "12px 12px 6px",
                  fontSize: 10,
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  color: "var(--fg-mute)",
                  fontWeight: 600,
                }}
              >
                {group.group}
              </div>
              {group.items.map((it) => {
                const active = activeSection === it.id;
                const unsavedHere = unsavedSectionIds.has(it.id) ? unsavedFields.filter((f) => f.section === it.id).length : 0;
                return (
                  <button
                    key={it.id}
                    onClick={() => goToSection(it.id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "7px 12px",
                      borderRadius: 6,
                      fontSize: 13,
                      background: active ? "rgba(111, 45, 168, 0.14)" : "transparent",
                      color: active ? "var(--fg)" : "var(--fg-2)",
                      borderLeft: active ? "2px solid var(--dt-purple)" : "2px solid transparent",
                      borderTop: "none",
                      borderRight: "none",
                      borderBottom: "none",
                      cursor: "pointer",
                      fontWeight: active ? 500 : 400,
                      textAlign: "left",
                      width: "100%",
                    }}
                  >
                    <span style={{ width: 6, height: 6, borderRadius: "50%", background: it.color, flexShrink: 0 }} />
                    <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{it.label}</span>
                    {unsavedHere > 0 && (
                      <span
                        style={{
                          fontSize: 10,
                          padding: "2px 6px",
                          borderRadius: 999,
                          background: rgba(RGB_AMBER, 0.14),
                          color: "var(--warn)",
                          border: `1px solid ${rgba(RGB_AMBER, 0.3)}`,
                          fontWeight: 600,
                        }}
                      >
                        {unsavedHere}
                      </span>
                    )}
                    {it.isNew && (
                      <span
                        style={{
                          fontSize: 9,
                          padding: "2px 6px",
                          borderRadius: 999,
                          background: rgba(RGB_GREEN, 0.14),
                          color: "var(--dt-green)",
                          border: `1px solid ${rgba(RGB_GREEN, 0.3)}`,
                          fontWeight: 600,
                          letterSpacing: "0.08em",
                        }}
                      >
                        NEW
                      </span>
                    )}
                  </button>
                );
              })}
            </React.Fragment>
          ))}
        </aside>

        {/* Content */}
        <main
          style={{
            padding: "24px 36px",
            paddingBottom: unsavedCount > 0 ? 96 : 36,
            display: "flex",
            flexDirection: "column",
            gap: 24,
            overflowY: "auto",
            minWidth: 0,
            transition: "padding-bottom 150ms ease",
          }}
        >
          {loading ? (
            <span style={{ fontSize: 13, color: "var(--fg-3)" }}>Loading settings…</span>
          ) : (
            renderSection()
          )}
          {error && (
            <div
              style={{
                padding: "10px 14px",
                background: rgba(RGB_DANGER, 0.1),
                border: `1px solid ${rgba(RGB_DANGER, 0.4)}`,
                borderRadius: 8,
                fontSize: 13,
                color: "var(--danger)",
              }}
            >
              {error}
            </div>
          )}
        </main>
      </div>

      {/* Sticky save bar */}
      {unsavedCount > 0 && (
        <div
          style={{
            position: "absolute",
            left: 240,
            right: 0,
            bottom: 0,
            padding: "12px 36px",
            background: "rgba(11, 15, 26, 0.92)",
            borderTop: "1px solid var(--border)",
            display: "flex",
            alignItems: "center",
            gap: 16,
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            transition: "transform 200ms ease",
          }}
        >
          <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--fg-2)" }}>
            <span style={{ color: "var(--warn)" }}>●</span>
            {unsavedCount} unsaved change{unsavedCount > 1 ? "s" : ""}
            {unsavedSectionLabels.length > 0 && (
              <span style={{ color: "var(--fg-3)" }}> · {unsavedSectionLabels.join(", ")}</span>
            )}
          </span>
          <div style={{ marginLeft: "auto", display: "flex", gap: 10 }}>
            <button onClick={handleDiscard} disabled={saving} style={ghostBtnStyle}>
              Discard
            </button>
            <button onClick={handleSave} disabled={saving} style={primaryBtnStyle}>
              {IcnSave}
              {saving ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
