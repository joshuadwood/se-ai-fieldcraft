// Recommended redesign of the Settings page (v0.26.0).
// Two-column layout: grouped left-rail nav + active-section content with
// standardized form rows + a sticky save bar surfacing unsaved-changes state.
// Same color discipline as the rest of the Fieldcraft redesigns:
//   purple → primary action (Save changes), active nav item
//   blue   → links, info, secondary actions
//   lime   → highlight / sliders / "Built-in" tag
//   green  → success / "saved" / GET methods / Add buttons
//   amber  → "unsaved" state
//   red    → DELETE methods / destructive overflow actions

const rsStyles = {
  app: { background: 'var(--bg)', color: 'var(--fg)', minHeight: '100%', display: 'flex', flexDirection: 'column' },

  // Top nav
  nav: { display: 'flex', alignItems: 'center', padding: '14px 36px', gap: 24, borderBottom: '1px solid var(--border-soft)' },
  brand: { display: 'flex', alignItems: 'baseline', gap: 10 },
  brandMark: { width: 24, height: 24, borderRadius: 6, background: 'linear-gradient(135deg, var(--dt-purple) 0%, var(--dt-blue) 100%)', display: 'inline-block', position: 'relative', top: 4 },
  brandName: { fontWeight: 600, fontSize: 15, letterSpacing: '-0.005em' },
  ver: { color: 'var(--fg-mute)', fontFamily: 'IBM Plex Mono', fontSize: 11 },
  tabs: { marginLeft: 24, display: 'flex', gap: 2 },
  tab: (active) => ({
    fontSize: 13, padding: '7px 14px', borderRadius: 6, color: active ? 'var(--fg)' : 'var(--fg-3)',
    background: active ? 'rgba(111, 45, 168, 0.16)' : 'transparent',
    border: active ? '1px solid rgba(111, 45, 168, 0.4)' : '1px solid transparent',
    cursor: 'pointer', fontWeight: active ? 500 : 400,
  }),

  // Page header
  header: { padding: '24px 36px 18px', display: 'flex', alignItems: 'flex-end', gap: 24, borderBottom: '1px solid var(--border-soft)' },
  crumb: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--fg-3)', marginBottom: 6 },
  crumbDot: { width: 4, height: 4, borderRadius: '50%', background: 'var(--fg-mute)' },
  title: { fontSize: 26, fontWeight: 600, letterSpacing: '-0.015em', margin: 0 },
  sub: { fontSize: 13, color: 'var(--fg-3)', margin: '4px 0 0', maxWidth: 600, lineHeight: 1.5, fontFamily: 'IBM Plex Mono' },
  headerActions: { marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 14 },
  unsavedPill: { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 999, background: 'rgba(224, 168, 0, 0.12)', color: 'var(--warn)', border: '1px solid rgba(224, 168, 0, 0.3)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600 },

  // Body
  body: { display: 'grid', gridTemplateColumns: '240px minmax(0, 1fr)', flex: 1, minHeight: 0 },

  // Left rail
  rail: { borderRight: '1px solid var(--border-soft)', padding: '20px 12px 24px', display: 'flex', flexDirection: 'column', gap: 4, background: 'rgba(19, 24, 38, 0.5)', overflowY: 'auto' },
  railGroup: { padding: '12px 12px 6px', fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--fg-mute)', fontWeight: 600 },
  railItem: (active) => ({
    display: 'flex', alignItems: 'center', gap: 10, padding: '7px 12px', borderRadius: 6, fontSize: 13,
    background: active ? 'rgba(111, 45, 168, 0.14)' : 'transparent',
    color: active ? 'var(--fg)' : 'var(--fg-2)',
    borderLeft: active ? '2px solid var(--dt-purple)' : '2px solid transparent',
    cursor: 'pointer', fontWeight: active ? 500 : 400,
  }),
  railDot: (color) => ({ width: 6, height: 6, borderRadius: '50%', background: color, flexShrink: 0 }),
  railBadge: { marginLeft: 'auto', fontSize: 10, padding: '2px 6px', borderRadius: 999, background: 'rgba(224, 168, 0, 0.14)', color: 'var(--warn)', border: '1px solid rgba(224, 168, 0, 0.3)', fontWeight: 600 },
  railNew: { marginLeft: 'auto', fontSize: 9, padding: '2px 6px', borderRadius: 999, background: 'rgba(115, 190, 40, 0.14)', color: 'var(--dt-green)', border: '1px solid rgba(115, 190, 40, 0.3)', fontWeight: 600, letterSpacing: '0.08em' },

  // Content
  content: { padding: '24px 36px 100px', display: 'flex', flexDirection: 'column', gap: 28, overflowY: 'auto', minWidth: 0 },
  sectionHead: { display: 'flex', alignItems: 'baseline', gap: 12 },
  sectionEyebrow: { fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--fg-mute)', fontWeight: 600 },
  sectionTitle: { fontSize: 20, fontWeight: 600, margin: 0, letterSpacing: '-0.005em' },
  sectionSub: { fontSize: 13, color: 'var(--fg-2)', lineHeight: 1.5, maxWidth: 680, margin: '4px 0 0' },

  // Card + form row
  card: { background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' },
  row: { display: 'grid', gridTemplateColumns: '280px 1fr', gap: 32, padding: '18px 22px', borderTop: '1px solid var(--border-soft)' },
  rowFirst: { borderTop: 'none' },
  rowLabel: { display: 'flex', flexDirection: 'column', gap: 4 },
  rowName: { fontSize: 13, fontWeight: 600, color: 'var(--fg)' },
  rowDesc: { fontSize: 12, color: 'var(--fg-3)', lineHeight: 1.5 },
  rowControl: { display: 'flex', flexDirection: 'column', gap: 8 },

  // Inputs
  textField: { display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px' },
  inputMono: { flex: 1, background: 'transparent', border: 'none', outline: 'none', color: 'var(--fg)', fontSize: 13, fontFamily: 'IBM Plex Mono', letterSpacing: '-0.02em' },
  input: { flex: 1, background: 'transparent', border: 'none', outline: 'none', color: 'var(--fg)', fontSize: 13, fontFamily: 'inherit' },
  pillBtn: { background: 'transparent', border: '1px solid var(--border)', color: 'var(--fg-2)', borderRadius: 6, padding: '4px 10px', fontSize: 11, cursor: 'pointer', fontWeight: 500 },
  fieldFoot: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: 'var(--fg-mute)' },
  savedTag: { display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--dt-green)' },

  select: { display: 'inline-flex', alignItems: 'center', gap: 10, background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', fontSize: 13, color: 'var(--fg)', cursor: 'pointer', justifyContent: 'space-between', width: 320 },

  toggle: { display: 'inline-flex', alignItems: 'center', gap: 10 },
  toggleTrack: (on) => ({
    width: 32, height: 18, borderRadius: 999, background: on ? 'var(--dt-purple)' : 'var(--bg-2)',
    border: '1px solid ' + (on ? 'var(--dt-purple)' : 'var(--border)'),
    position: 'relative', flexShrink: 0,
  }),
  toggleKnob: (on) => ({ position: 'absolute', top: 1, left: on ? 15 : 1, width: 14, height: 14, borderRadius: '50%', background: '#fff' }),
  toggleLabel: { fontSize: 13, color: 'var(--fg)' },

  // Slider
  sliderRow: { display: 'grid', gridTemplateColumns: '1fr 64px', alignItems: 'center', gap: 16 },
  sliderTrack: { position: 'relative', height: 4, background: 'var(--bg-2)', borderRadius: 2 },
  sliderFill: (pct, color) => ({ position: 'absolute', height: '100%', left: 0, width: `${pct * 100}%`, background: color, borderRadius: 2 }),
  sliderKnob: (pct, color) => ({ position: 'absolute', left: `calc(${pct * 100}% - 7px)`, top: -6, width: 14, height: 14, borderRadius: '50%', background: color, border: '2px solid var(--bg)' }),
  sliderVal: { textAlign: 'right', fontFamily: 'IBM Plex Mono', fontSize: 12, color: 'var(--fg)' },

  // Segmented control (default-visibility, etc.)
  seg: { display: 'inline-flex', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: 3, gap: 2 },
  segBtn: (active) => ({
    padding: '6px 14px', borderRadius: 5, fontSize: 12, fontWeight: 500,
    background: active ? 'var(--bg-2)' : 'transparent',
    color: active ? 'var(--fg)' : 'var(--fg-3)',
    border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
  }),

  // Sticky save bar
  saveBar: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: '12px 36px 12px 276px', background: 'rgba(11, 15, 26, 0.92)', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 16, backdropFilter: 'blur(10px)' },
  saveBarText: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--fg-2)' },
  ghostBtn: { padding: '8px 14px', borderRadius: 8, border: '1px solid var(--border)', color: 'var(--fg-2)', background: 'transparent', fontSize: 12, fontWeight: 500, cursor: 'pointer' },
  primaryBtn: { padding: '8px 18px', borderRadius: 8, border: 'none', background: 'var(--dt-purple)', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 },

  // skill_watcher download card
  dlCard: { display: 'flex', alignItems: 'center', gap: 14, padding: '12px 14px', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 10 },
  dlIconBox: (color) => ({ width: 32, height: 32, borderRadius: 8, background: `rgba(${color}, 0.12)`, border: `1px solid rgba(${color}, 0.3)`, color: `rgb(${color})`, display: 'grid', placeItems: 'center', flexShrink: 0 }),
  dlInfo: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, flex: 1 },
  dlName: { fontFamily: 'IBM Plex Mono', fontSize: 13, fontWeight: 600 },
  dlMeta: { display: 'flex', gap: 10, fontSize: 11, color: 'var(--fg-3)', alignItems: 'center' },
  dlOsChip: (color) => ({
    display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 9, padding: '2px 6px', borderRadius: 999,
    background: `rgba(${color}, 0.12)`, color: `rgb(${color})`, border: `1px solid rgba(${color}, 0.25)`,
    textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600,
  }),
  dlBtn: { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-1)', color: 'var(--fg)', fontSize: 12, fontWeight: 500, cursor: 'pointer' },

  // Source row (built-in vs user)
  srcRow: { display: 'flex', alignItems: 'center', gap: 14, padding: '14px 22px', borderTop: '1px solid var(--border-soft)' },
  srcInfo: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, flex: 1 },
  srcName: { fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 },
  srcPath: { fontFamily: 'IBM Plex Mono', fontSize: 11, color: 'var(--fg-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  srcMuted: { color: 'var(--fg-3)' },
  typeBadge: (color) => ({
    display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 9, padding: '2px 7px', borderRadius: 999,
    background: `rgba(${color}, 0.12)`, color: `rgb(${color})`, border: `1px solid rgba(${color}, 0.3)`,
    textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600,
  }),
  iconBtn28: { width: 28, height: 28, borderRadius: 6, border: '1px solid var(--border)', background: 'transparent', color: 'var(--fg-3)', display: 'grid', placeItems: 'center', cursor: 'pointer' },
};

const RAIL = [
  { group: 'App' },
  { id: 'info',       label: 'App info',          color: 'var(--dt-blue)',        active: false },
  { id: 'api',        label: 'API access',        color: 'var(--dt-purple-soft)', active: true,  unsaved: 1 },
  { id: 'anthropic',  label: 'Anthropic',         color: 'var(--dt-purple-soft)', active: false },
  { id: 'watcher',    label: 'skill_watcher',     color: 'var(--dt-lime)',        active: false, isNew: true },
  { id: 'api-ref',    label: 'API reference',     color: 'var(--dt-blue)',        active: false },
  { group: 'Content' },
  { id: 'sources',    label: 'Source categories', color: 'var(--dt-green)',       active: false },
  { id: 'categories', label: 'Skill categories',  color: 'var(--dt-green)',       active: false },
  { id: 'platforms',  label: 'Skill platforms',   color: 'var(--dt-green)',       active: false },
  { id: 'visibility', label: 'Document visibility', color: 'var(--dt-lime)',      active: false },
  { id: 'upload',     label: 'Upload defaults',   color: 'var(--dt-lime)',        active: false },
  { group: 'Other' },
  { id: 'topology',   label: 'Topology',          color: 'var(--dt-blue)',        active: false },
];

const Icn = ({ d, w = 13, sw = 2 }) => (
  <svg width={w} height={w} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);

function RecommendedSettingsMockup() {
  return (
    <div style={{ ...rsStyles.app, position: 'relative' }}>
      {/* Top nav */}
      <div style={rsStyles.nav}>
        <div style={rsStyles.brand}>
          <span style={rsStyles.brandMark}></span>
          <span style={rsStyles.brandName}>SE Fieldcraft</span>
          <span style={rsStyles.ver}>v0.26.0</span>
        </div>
        <div style={rsStyles.tabs}>
          <span style={rsStyles.tab(false)}>Skills</span>
          <span style={rsStyles.tab(false)}>System Prompt</span>
          <span style={rsStyles.tab(false)}>Topology</span>
          <span style={rsStyles.tab(true)}>Settings</span>
        </div>
      </div>

      {/* Header */}
      <div style={rsStyles.header}>
        <div>
          <div style={rsStyles.crumb}>
            <span>SE Fieldcraft</span><span style={rsStyles.crumbDot}></span><span style={{ color: 'var(--fg-2)' }}>Settings</span>
          </div>
          <h1 style={rsStyles.title}>Settings</h1>
          <p style={rsStyles.sub}>11 sections · tokens, sources, taxonomies, graph behavior</p>
        </div>
        <div style={rsStyles.headerActions}>
          <span style={rsStyles.unsavedPill}>
            <Icn d={<><circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/></>} w={11} />
            1 unsaved change
          </span>
        </div>
      </div>

      {/* Body */}
      <div style={rsStyles.body}>
        {/* Left rail */}
        <div style={rsStyles.rail}>
          {RAIL.map((it, i) => it.group ? (
            <div key={`g${i}`} style={rsStyles.railGroup}>{it.group}</div>
          ) : (
            <div key={it.id} style={rsStyles.railItem(it.active)}>
              <span style={rsStyles.railDot(it.color)}></span>
              <span>{it.label}</span>
              {it.unsaved && <span style={rsStyles.railBadge}>{it.unsaved}</span>}
              {it.isNew && <span style={rsStyles.railNew}>NEW</span>}
            </div>
          ))}
        </div>

        {/* Content — multiple sections visible to show how each pattern applies */}
        <div style={rsStyles.content}>
          {/* ── Section: API access ─────────────────────────── */}
          <div>
            <h2 style={rsStyles.sectionTitle}>API access</h2>
            <p style={rsStyles.sectionSub}>Tokens Fieldcraft uses to talk to Dynatrace and Anthropic at ingest and query time.</p>
          </div>

          {/* Identity (read-only) */}
          <div style={rsStyles.card}>
            <div style={{ ...rsStyles.row, ...rsStyles.rowFirst }}>
              <div style={rsStyles.rowLabel}>
                <span style={rsStyles.rowName}>Identity</span>
                <span style={rsStyles.rowDesc}>Read-only metadata about this Fieldcraft install.</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 18, rowGap: 8, fontSize: 12 }}>
                <span style={{ color: 'var(--fg-3)' }}>App ID</span><span style={{ fontFamily: 'IBM Plex Mono', color: 'var(--fg-2)' }}>my.se.ai.fieldcraft</span>
                <span style={{ color: 'var(--fg-3)' }}>Version</span><span style={{ fontFamily: 'IBM Plex Mono', color: 'var(--fg-2)' }}>0.26.0</span>
                <span style={{ color: 'var(--fg-3)' }}>Environment</span><span style={{ fontFamily: 'IBM Plex Mono', color: 'var(--dt-blue-soft)' }}>qof78400.apps.dynatrace.com</span>
              </div>
            </div>
          </div>

          {/* Tokens */}
          <div style={rsStyles.card}>
            <div style={{ ...rsStyles.row, ...rsStyles.rowFirst }}>
              <div style={rsStyles.rowLabel}>
                <span style={rsStyles.rowName}>DT platform API token</span>
                <span style={rsStyles.rowDesc}>Used by System Prompt Builder to fetch saved prompts via the Document API.</span>
              </div>
              <div style={rsStyles.rowControl}>
                <div style={rsStyles.textField}>
                  <input style={rsStyles.inputMono} type="password" value="dt0c01.****************************************" readOnly />
                  <button style={rsStyles.pillBtn}>Show</button>
                  <button style={rsStyles.pillBtn}>Copy</button>
                </div>
                <div style={rsStyles.fieldFoot}>
                  <span style={rsStyles.savedTag}>
                    <Icn d={<path d="M5 12l5 5L20 7"/>} w={11} sw={2.5} />
                    Saved · 2d ago
                  </span>
                  <span style={{ marginLeft: 'auto' }}>Scopes: <span style={{ fontFamily: 'IBM Plex Mono', color: 'var(--fg-3)' }}>document.read, document.write</span></span>
                </div>
              </div>
            </div>

            <div style={rsStyles.row}>
              <div style={rsStyles.rowLabel}>
                <span style={rsStyles.rowName}>Anthropic API key</span>
                <span style={rsStyles.rowDesc}>Used at ingest time to enrich skills with context triggers and dependency analysis. Stored in its own DT document.</span>
              </div>
              <div style={rsStyles.rowControl}>
                <div style={{ ...rsStyles.textField, borderColor: 'rgba(224, 168, 0, 0.45)' }}>
                  <input style={rsStyles.inputMono} type="password" value="sk-ant-api03-•••••••••••••••••••••••••••••••••" readOnly />
                  <button style={rsStyles.pillBtn}>Show</button>
                  <button style={rsStyles.pillBtn}>Copy</button>
                </div>
                <div style={rsStyles.fieldFoot}>
                  <span style={{ color: 'var(--warn)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Icn d={<><circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/></>} w={11} />
                    Edited · unsaved
                  </span>
                </div>
              </div>
            </div>

            <div style={rsStyles.row}>
              <div style={rsStyles.rowLabel}>
                <span style={rsStyles.rowName}>Model for enrichment</span>
                <span style={rsStyles.rowDesc}>Two calls per ingest: one for context triggers, one for dependency analysis.</span>
              </div>
              <div style={rsStyles.rowControl}>
                <div style={rsStyles.select}>
                  <span>Haiku 4.5 (fast, recommended)</span>
                  <Icn d={<path d="M6 9l6 6 6-6"/>} w={12} />
                </div>
                <div style={rsStyles.fieldFoot}>
                  <span>~ $0.002 per skill at ingest. <span style={{ color: 'var(--dt-blue-soft)' }}>Compare models →</span></span>
                </div>
              </div>
            </div>

            <div style={rsStyles.row}>
              <div style={rsStyles.rowLabel}>
                <span style={rsStyles.rowName}>Auto-recommend skills</span>
                <span style={rsStyles.rowDesc}>Suggest relevant skills in the System Prompt builder as the user types. Debounces Tasks section changes — 2s delay.</span>
              </div>
              <div style={rsStyles.rowControl}>
                <div style={rsStyles.toggle}>
                  <div style={rsStyles.toggleTrack(true)}><span style={rsStyles.toggleKnob(true)}></span></div>
                  <span style={rsStyles.toggleLabel}>Enabled</span>
                </div>
              </div>
            </div>
          </div>

          {/* ── Section: skill_watcher (NEW) ─────────────────── */}
          <div style={{ marginTop: 8 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
              <h2 style={rsStyles.sectionTitle}>skill_watcher</h2>
              <span style={{ ...rsStyles.typeBadge('115, 190, 40') }}>New</span>
            </div>
            <p style={rsStyles.sectionSub}>Standalone background tool that watches a directory for SKILL.md files and uploads new ones automatically. No runtime required — just the binary and a config file.</p>
          </div>

          <div style={rsStyles.card}>
            <div style={{ ...rsStyles.row, ...rsStyles.rowFirst, display: 'flex', flexDirection: 'column', gap: 12 }}>
              {[
                {
                  name: 'skill_watcher', os: 'Linux', osColor: '224, 168, 0', size: '8.4 MB', sha: 'a2f1…7c40',
                  iconColor: '190, 223, 42',
                  icon: <Icn d={<><path d="M8 9l4 4 4-4"/><path d="M12 3v10"/><rect x="3" y="15" width="18" height="6" rx="2"/></>} w={14} />,
                },
                {
                  name: 'skill_watcher.exe', os: 'Windows', osColor: '20, 150, 255', size: '8.9 MB', sha: 'b14a…9d22',
                  iconColor: '20, 150, 255',
                  icon: <Icn d={<><rect x="3" y="3" width="8" height="8"/><rect x="13" y="3" width="8" height="8"/><rect x="3" y="13" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/></>} w={14} />,
                },
                {
                  name: 'skill_watcher.toml', os: 'Config', osColor: '139, 71, 199', size: '1.2 KB', sha: '—',
                  iconColor: '139, 71, 199',
                  icon: <Icn d={<><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></>} w={14} />,
                },
              ].map((d) => (
                <div key={d.name} style={rsStyles.dlCard}>
                  <span style={rsStyles.dlIconBox(d.iconColor)}>{d.icon}</span>
                  <div style={rsStyles.dlInfo}>
                    <div style={rsStyles.dlName}>{d.name}</div>
                    <div style={rsStyles.dlMeta}>
                      <span style={rsStyles.dlOsChip(d.osColor)}>{d.os}</span>
                      <span>{d.size}</span>
                      <span style={{ color: 'var(--fg-mute)' }}>·</span>
                      <span style={{ fontFamily: 'IBM Plex Mono' }}>SHA · {d.sha}</span>
                    </div>
                  </div>
                  <button style={rsStyles.dlBtn}>
                    <Icn d={<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/></>} w={11} />
                    Download
                  </button>
                </div>
              ))}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: 'var(--fg-3)', padding: '10px 12px', background: 'var(--bg-2)', border: '1px solid var(--border-soft)', borderRadius: 8 }}>
                <Icn d={<><circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/></>} w={12} />
                <span>Edit <span style={{ fontFamily: 'IBM Plex Mono', color: 'var(--fg-2)' }}>skill_watcher.toml</span> with your directory and token, then run the binary.</span>
                <a style={{ color: 'var(--dt-blue-soft)', marginLeft: 'auto', cursor: 'pointer' }}>Config reference →</a>
              </div>
            </div>
          </div>

          {/* ── Section: Source categories ───────────────────── */}
          <div style={{ marginTop: 8 }}>
            <span style={rsStyles.sectionEyebrow}>Content</span>
            <h2 style={{ ...rsStyles.sectionTitle, marginTop: 2 }}>Source categories</h2>
            <p style={rsStyles.sectionSub}>Add or remove categories shown in the upload dropdown. Built-in sources cannot be removed.</p>
          </div>

          <div style={rsStyles.card}>
            {[
              { name: 'Claude Code',            path: 'C:\\Users\\josh.wood\\.claude\\skills',  builtin: true,  count: 18 },
              { name: 'Claude Chat',            path: 'C:\\Users\\josh.wood\\.claude\\skills',  builtin: true,  count:  6 },
              { name: 'Claude Cowork',          path: 'C:\\Users\\josh.wood\\.claude\\skills',  builtin: true,  count:  3 },
              { name: 'Claude Code (Personal)', path: '~/claude/skills/claude-code',            builtin: false, count: 12, placeholder: false },
              { name: 'Github CoPilot',         path: 'C:\\Users\\josh.wood\\.agents\\skills',  builtin: false, count:  9 },
              { name: 'Other',                  path: '~/claude/skills/claude-code',            builtin: false, count:  0, placeholder: true },
            ].map((s, i) => (
              <div key={s.name} style={{ ...rsStyles.srcRow, ...(i === 0 ? { borderTop: 'none' } : {}) }}>
                <Icn d={<><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></>} w={14} sw={2} />
                <div style={rsStyles.srcInfo}>
                  <span style={rsStyles.srcName}>
                    {s.name}
                    {s.builtin
                      ? <span style={rsStyles.typeBadge('190, 223, 42')}>Built-in</span>
                      : <span style={rsStyles.typeBadge('115, 190, 40')}>User</span>}
                  </span>
                  <span style={{ ...rsStyles.srcPath, color: s.placeholder ? 'var(--fg-mute)' : 'var(--fg-3)' }}>{s.path}</span>
                </div>
                <span style={{ fontFamily: 'IBM Plex Mono', fontSize: 11, color: 'var(--fg-3)', flexShrink: 0 }}>{s.count} skills</span>
                <button style={rsStyles.iconBtn28} title="More">
                  <Icn d={<><circle cx="5" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="19" cy="12" r="1.5" fill="currentColor"/></>} w={13} />
                </button>
              </div>
            ))}
            <div style={rsStyles.row}>
              <div style={rsStyles.rowLabel}>
                <span style={rsStyles.rowName}>Add a source category</span>
                <span style={rsStyles.rowDesc}>Optional path. Without a path, the source is selection-only.</span>
              </div>
              <div style={rsStyles.rowControl}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <div style={{ ...rsStyles.textField, flex: 1 }}>
                    <input style={rsStyles.input} placeholder="e.g. MCP Plugin" />
                  </div>
                  <button style={rsStyles.ghostBtn}>
                    <Icn d={<><path d="M12 5v14M5 12h14"/></>} w={11} sw={2.5} />
                    Add
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* ── Section: Document visibility ─────────────────── */}
          <div style={{ marginTop: 8 }}>
            <span style={rsStyles.sectionEyebrow}>Content</span>
            <h2 style={{ ...rsStyles.sectionTitle, marginTop: 2 }}>Document visibility</h2>
            <p style={rsStyles.sectionSub}>Whether new skills and prompts are private to you or shared across the tenant.</p>
          </div>

          <div style={rsStyles.card}>
            <div style={{ ...rsStyles.row, ...rsStyles.rowFirst }}>
              <div style={rsStyles.rowLabel}>
                <span style={rsStyles.rowName}>Default visibility</span>
                <span style={rsStyles.rowDesc}>Applies to new uploads only. Existing documents keep their current visibility.</span>
              </div>
              <div style={rsStyles.rowControl}>
                <div style={rsStyles.seg}>
                  <button style={rsStyles.segBtn(true)}>
                    <Icn d={<><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></>} w={11} />
                    Private
                  </button>
                  <button style={rsStyles.segBtn(false)}>
                    <Icn d={<><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18"/></>} w={11} />
                    Public
                  </button>
                </div>
              </div>
            </div>

            <div style={rsStyles.row}>
              <div style={rsStyles.rowLabel}>
                <span style={rsStyles.rowName}>Bulk update existing</span>
                <span style={rsStyles.rowDesc}>Destructive — flips every existing skill + prompt in this tenant. Requires confirmation.</span>
              </div>
              <div style={rsStyles.rowControl}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button style={{ ...rsStyles.ghostBtn, color: 'rgb(229, 72, 77)', borderColor: 'rgba(229, 72, 77, 0.4)' }}>
                    Make all public
                  </button>
                  <button style={{ ...rsStyles.ghostBtn, color: 'rgb(229, 72, 77)', borderColor: 'rgba(229, 72, 77, 0.4)' }}>
                    Make all private
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* ── Section: Topology · slider example ───────────── */}
          <div style={{ marginTop: 8 }}>
            <span style={rsStyles.sectionEyebrow}>Other</span>
            <h2 style={{ ...rsStyles.sectionTitle, marginTop: 2 }}>Topology · graph settings</h2>
            <p style={rsStyles.sectionSub}>PMI threshold, traversal depth, and auto-recompute cadence. Drives the Topology page.</p>
          </div>

          <div style={rsStyles.card}>
            {[
              { label: 'PMI threshold default', desc: 'Edges below this PMI score are hidden by default.', val: '0.40', pct: 0.4 },
              { label: 'Graph traversal depth', desc: 'How many hops out from a focused skill to render.', val: '2 hops', pct: 0.33 },
              { label: 'Auto-recompute every N saves', desc: 'Re-runs PMI scoring after this many edits.', val: '5', pct: 0.5 },
            ].map((s, i) => (
              <div key={s.label} style={{ ...rsStyles.row, ...(i === 0 ? rsStyles.rowFirst : {}) }}>
                <div style={rsStyles.rowLabel}>
                  <span style={rsStyles.rowName}>{s.label}</span>
                  <span style={rsStyles.rowDesc}>{s.desc}</span>
                </div>
                <div style={rsStyles.rowControl}>
                  <div style={rsStyles.sliderRow}>
                    <div style={rsStyles.sliderTrack}>
                      <span style={rsStyles.sliderFill(s.pct, 'var(--dt-lime)')}></span>
                      <span style={rsStyles.sliderKnob(s.pct, 'var(--dt-lime)')}></span>
                    </div>
                    <span style={rsStyles.sliderVal}>{s.val}</span>
                  </div>
                </div>
              </div>
            ))}
            <div style={rsStyles.row}>
              <div style={rsStyles.rowLabel}>
                <span style={rsStyles.rowName}>Show isolated nodes</span>
                <span style={rsStyles.rowDesc}>Include skills with no edges above the current threshold in the graph view.</span>
              </div>
              <div style={rsStyles.rowControl}>
                <div style={rsStyles.toggle}>
                  <div style={rsStyles.toggleTrack(true)}><span style={rsStyles.toggleKnob(true)}></span></div>
                  <span style={rsStyles.toggleLabel}>Enabled</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky save bar */}
      <div style={rsStyles.saveBar}>
        <span style={rsStyles.saveBarText}>
          <span style={{ color: 'var(--warn)' }}>●</span>
          1 unsaved change · <span style={{ color: 'var(--fg-3)' }}>API access · Anthropic API key</span>
        </span>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 10 }}>
          <button style={rsStyles.ghostBtn}>Discard</button>
          <button style={rsStyles.primaryBtn}>
            <Icn d={<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>} w={12} />
            Save changes
          </button>
        </div>
      </div>
    </div>
  );
}

window.RecommendedSettingsMockup = RecommendedSettingsMockup;
