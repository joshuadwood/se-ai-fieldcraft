// Recommended redesign of the System Prompt Builder.
// Applies the same color discipline as the Skills catalog redesign:
//   purple → primary CTA, active tab
//   blue   → links / info / source tags
//   lime   → single data-viz / progress highlight
//   green  → status (saved, persisted, valid)

const rxSpStyles = {
  app: { background: 'var(--bg)', color: 'var(--fg)', minHeight: '100%', display: 'flex', flexDirection: 'column' },

  // ── Nav (matches the recommended Skills catalog)
  nav: { display: 'flex', alignItems: 'center', padding: '18px 36px', gap: 28, borderBottom: '1px solid var(--border-soft)' },
  brand: { display: 'flex', alignItems: 'baseline', gap: 10 },
  brandMark: { width: 24, height: 24, borderRadius: 6, background: 'linear-gradient(135deg, var(--dt-purple) 0%, var(--dt-blue) 100%)', display: 'inline-block', position: 'relative', top: 4 },
  brandName: { fontWeight: 600, fontSize: 15, letterSpacing: '-0.005em' },
  ver: { color: 'var(--fg-mute)', fontFamily: 'IBM Plex Mono', fontSize: 11 },
  tabs: { marginLeft: 40, display: 'flex', gap: 4 },
  tab: (active) => ({
    fontSize: 13, padding: '8px 14px', borderRadius: 6, color: active ? 'var(--fg)' : 'var(--fg-3)',
    background: active ? 'rgba(111, 45, 168, 0.18)' : 'transparent',
    border: active ? '1px solid rgba(111, 45, 168, 0.45)' : '1px solid transparent',
    cursor: 'pointer', fontWeight: active ? 500 : 400,
  }),

  // ── Page header (replaces brown banner)
  header: { padding: '32px 36px 20px', display: 'flex', alignItems: 'flex-end', gap: 24, borderBottom: '1px solid var(--border-soft)' },
  crumb: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--fg-3)', marginBottom: 10 },
  crumbDot: { width: 4, height: 4, borderRadius: '50%', background: 'var(--fg-mute)' },
  pageTitle: { fontSize: 30, fontWeight: 600, letterSpacing: '-0.015em', margin: 0, display: 'flex', alignItems: 'center', gap: 14 },
  visibilityPill: { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, padding: '4px 10px', borderRadius: 999, background: 'rgba(115, 190, 40, 0.12)', color: 'var(--dt-green)', border: '1px solid rgba(115, 190, 40, 0.3)', textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 600 },
  metaLine: { display: 'flex', gap: 18, fontSize: 12, color: 'var(--fg-3)', marginTop: 8, alignItems: 'center', fontFamily: 'IBM Plex Mono' },
  metaSep: { color: 'var(--fg-mute)' },
  savedTag: { color: 'var(--dt-green)', display: 'inline-flex', alignItems: 'center', gap: 6 },
  headerActions: { marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' },
  btnGhost: { padding: '9px 14px', borderRadius: 8, border: '1px solid var(--border)', color: 'var(--fg-2)', background: 'transparent', fontSize: 12, fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer' },
  btnPrimary: { padding: '9px 16px', borderRadius: 8, border: 'none', background: 'var(--dt-purple)', color: '#fff', fontSize: 12, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer', boxShadow: '0 1px 0 rgba(255,255,255,0.08) inset' },
  iconBtn: { width: 34, height: 34, borderRadius: 8, border: '1px solid var(--border)', display: 'grid', placeItems: 'center', color: 'var(--fg-2)', background: 'transparent', cursor: 'pointer' },

  // ── Secondary toolbar (history + import/export, demoted)
  subToolbar: { padding: '12px 36px', display: 'flex', alignItems: 'center', gap: 16, borderBottom: '1px solid var(--border-soft)', background: 'rgba(19, 24, 38, 0.5)', fontSize: 12, color: 'var(--fg-3)' },
  subGroup: { display: 'flex', alignItems: 'center', gap: 4 },
  subLink: { padding: '6px 10px', borderRadius: 6, color: 'var(--fg-2)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 },
  subLinkAccent: { padding: '6px 10px', borderRadius: 6, color: 'var(--dt-blue-soft)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 500 },
  subDivider: { width: 1, height: 18, background: 'var(--border)' },

  // ── Two-column layout: outline + editor
  body: { display: 'grid', gridTemplateColumns: '260px 1fr', flex: 1, minHeight: 0 },
  outline: { borderRight: '1px solid var(--border-soft)', padding: '24px 18px', display: 'flex', flexDirection: 'column', gap: 4, background: 'rgba(19, 24, 38, 0.4)' },
  outlineLabel: { fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--fg-mute)', padding: '0 8px 10px' },
  outlineItem: (active) => ({
    display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 6,
    background: active ? 'rgba(20, 150, 255, 0.08)' : 'transparent',
    color: active ? 'var(--fg)' : 'var(--fg-2)', cursor: 'pointer', fontSize: 13,
    borderLeft: active ? '2px solid var(--dt-blue)' : '2px solid transparent',
  }),
  outlineNum: { fontFamily: 'IBM Plex Mono', fontSize: 11, color: 'var(--fg-mute)', width: 20, flexShrink: 0 },
  outlineDrag: { color: 'var(--fg-mute)', marginLeft: 'auto', cursor: 'grab', opacity: 0.6 },
  outlineAdd: { display: 'flex', alignItems: 'center', gap: 8, padding: '10px', marginTop: 8, borderRadius: 6, border: '1px dashed var(--border)', color: 'var(--fg-3)', fontSize: 12, justifyContent: 'center', cursor: 'pointer' },

  editor: { padding: '24px 36px 48px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 18 },
  sectionsHeader: { display: 'flex', alignItems: 'baseline', gap: 16, marginBottom: 4 },
  sectionsTitle: { fontSize: 18, fontWeight: 600, margin: 0 },
  sectionsHint: { fontSize: 12, color: 'var(--fg-3)' },
  sectionsRight: { marginLeft: 'auto', display: 'flex', gap: 4 },
  collapseLink: { padding: '6px 10px', borderRadius: 6, color: 'var(--fg-3)', fontSize: 12, cursor: 'pointer' },

  // ── Card section (replaces noisy bordered block)
  section: { background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' },
  sectionHead: { display: 'flex', alignItems: 'center', gap: 12, padding: '14px 18px', borderBottom: '1px solid var(--border-soft)' },
  drag: { color: 'var(--fg-mute)', cursor: 'grab', display: 'flex' },
  caret: { color: 'var(--fg-3)', display: 'flex' },
  sectionEyebrow: { fontFamily: 'IBM Plex Mono', fontSize: 11, color: 'var(--fg-mute)' },
  sectionTitle: { fontSize: 14, fontWeight: 600, color: 'var(--fg)' },
  persistChip: { display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10, padding: '3px 8px', borderRadius: 4, background: 'rgba(115, 190, 40, 0.12)', color: 'var(--dt-green)', border: '1px solid rgba(115, 190, 40, 0.25)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600 },
  sectionMenu: { marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 2 },
  menuBtn: { width: 28, height: 28, borderRadius: 6, color: 'var(--fg-3)', display: 'grid', placeItems: 'center', cursor: 'pointer', background: 'transparent', border: 'none' },

  sectionBody: { padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 },
  helper: { fontSize: 12, color: 'var(--fg-3)' },

  // Markdown toolbar — proper segmented icon row
  mdBar: { display: 'inline-flex', gap: 2, padding: 3, background: 'var(--bg-2)', border: '1px solid var(--border-soft)', borderRadius: 8, alignSelf: 'flex-start' },
  mdBtn: { width: 30, height: 28, borderRadius: 5, color: 'var(--fg-2)', display: 'grid', placeItems: 'center', cursor: 'pointer', background: 'transparent', border: 'none', fontSize: 13 },
  mdDivider: { width: 1, height: 16, background: 'var(--border)', alignSelf: 'center', margin: '0 2px' },

  editorBox: { background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: 16, fontFamily: 'IBM Plex Mono, monospace', fontSize: 13, color: 'var(--fg)', lineHeight: 1.6, whiteSpace: 'pre-wrap', minHeight: 100 },
  editorFoot: { display: 'flex', gap: 14, fontSize: 11, color: 'var(--fg-mute)', fontFamily: 'IBM Plex Mono' },
};

// — small inline icon helpers
const Icn = ({ d, w = 14, sw = 2 }) => (
  <svg width={w} height={w} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);
const IcDown = <Icn d={<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/></>} />;
const IcUp = <Icn d={<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/></>} />;
const IcSave = <Icn d={<><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8"/><path d="M7 3v5h8"/></>} />;
const IcHistory = <Icn d={<><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>} />;
const IcSparkle = <Icn d={<path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z"/>} />;
const IcLink = <Icn d={<><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></>} />;
const IcPlus = <Icn d={<><path d="M12 5v14"/><path d="M5 12h14"/></>} sw={2.5} />;
const IcDots = <Icn d={<><circle cx="5" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="19" cy="12" r="1.5" fill="currentColor"/></>} />;
const IcChevron = <Icn d={<path d="M6 9l6 6 6-6"/>} />;
const IcDrag = <Icn d={<><circle cx="9" cy="6" r="1" fill="currentColor"/><circle cx="9" cy="12" r="1" fill="currentColor"/><circle cx="9" cy="18" r="1" fill="currentColor"/><circle cx="15" cy="6" r="1" fill="currentColor"/><circle cx="15" cy="12" r="1" fill="currentColor"/><circle cx="15" cy="18" r="1" fill="currentColor"/></>} />;
const IcLock = <Icn d={<><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></>} />;
const IcCheck = <Icn d={<path d="M5 12l5 5L20 7"/>} sw={2.5} />;

const OUTLINE = [
  { num: '00', label: 'Preamble', active: false },
  { num: '01', label: 'Think before coding', active: true },
  { num: '02', label: 'Match existing patterns', active: false },
  { num: '03', label: 'Verify before declaring done', active: false },
  { num: '04', label: 'Handle errors honestly', active: false },
  { num: '05', label: 'Edit boundaries', active: false },
  { num: '06', label: 'Communication style', active: false },
  { num: '07', label: 'Competitive context', active: false },
];

function RecommendedPromptMockup({ tweaks = {} }) {
  const primary = tweaks.primaryAccent || 'var(--dt-purple)';
  const showOutline = tweaks.showOutline !== false;
  const showSubToolbar = tweaks.showSubToolbar !== false;

  return (
    <div style={rxSpStyles.app}>
      {/* Nav */}
      <div style={rxSpStyles.nav}>
        <div style={rxSpStyles.brand}>
          <span style={rxSpStyles.brandMark}></span>
          <span style={rxSpStyles.brandName}>SE Fieldcraft</span>
          <span style={rxSpStyles.ver}>v0.24.1</span>
        </div>
        <div style={rxSpStyles.tabs}>
          <span style={rxSpStyles.tab(false)}>Skills</span>
          <span style={rxSpStyles.tab(true)}>System Prompt</span>
          <span style={rxSpStyles.tab(false)}>Topology</span>
          <span style={rxSpStyles.tab(false)}>Settings</span>
        </div>
      </div>

      {/* Header — breadcrumb → title → meta → actions */}
      <div style={rxSpStyles.header}>
        <div>
          <div style={rxSpStyles.crumb}>
            <span>System Prompt</span>
            <span style={rxSpStyles.crumbDot}></span>
            <span style={{ color: 'var(--fg-2)' }}>Competitive Threats — AI Observability</span>
          </div>
          <h1 style={rxSpStyles.pageTitle}>
            Competitive Threats — AI Observability
            <span style={{ color: 'var(--fg-3)', fontWeight: 400, fontSize: 22 }}>v3</span>
            <span style={rxSpStyles.visibilityPill}>{IcLock} Private</span>
          </h1>
          <div style={rxSpStyles.metaLine}>
            <span>8 sections</span>
            <span style={rxSpStyles.metaSep}>·</span>
            <span>4,210 tokens</span>
            <span style={rxSpStyles.metaSep}>·</span>
            <span>5 skills referenced</span>
            <span style={rxSpStyles.metaSep}>·</span>
            <span style={rxSpStyles.savedTag}>{IcCheck} Saved 09:14</span>
          </div>
        </div>
        <div style={rxSpStyles.headerActions}>
          <button style={rxSpStyles.btnGhost}>{IcSparkle} Make recommendation</button>
          <button style={rxSpStyles.btnGhost}>{IcDown} Download</button>
          <button style={{ ...rxSpStyles.btnPrimary, background: primary }}>{IcSave} Save</button>
        </div>
      </div>

      {/* Secondary toolbar — load/save/import demoted from main header */}
      {showSubToolbar && (
        <div style={rxSpStyles.subToolbar}>
          <div style={rxSpStyles.subGroup}>
            <span style={rxSpStyles.subLinkAccent}>{IcUp} Load starter</span>
            <span style={rxSpStyles.subLinkAccent}>{IcHistory} History (12)</span>
          </div>
          <span style={rxSpStyles.subDivider}></span>
          <div style={rxSpStyles.subGroup}>
            <span style={rxSpStyles.subLink}>{IcLink} View 5 referenced skills</span>
          </div>
          <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--fg-mute)', fontFamily: 'IBM Plex Mono' }}>
            Edits autosaved · last v3 saved 09:14
          </span>
        </div>
      )}

      {/* Two-column body */}
      <div style={rxSpStyles.body}>
        {showOutline && (
          <div style={rxSpStyles.outline}>
            <div style={rxSpStyles.outlineLabel}>Outline</div>
            {OUTLINE.map((o) => (
              <div key={o.num} style={rxSpStyles.outlineItem(o.active)}>
                <span style={rxSpStyles.outlineNum}>{o.num}</span>
                <span>{o.label}</span>
                <span style={rxSpStyles.outlineDrag}>{IcDrag}</span>
              </div>
            ))}
            <div style={rxSpStyles.outlineAdd}>{IcPlus} Add section</div>
          </div>
        )}

        <div style={rxSpStyles.editor}>
          <div style={rxSpStyles.sectionsHeader}>
            <h2 style={rxSpStyles.sectionsTitle}>Sections</h2>
            <span style={rxSpStyles.sectionsHint}>Drag in the outline to reorder.</span>
            <div style={rxSpStyles.sectionsRight}>
              <span style={rxSpStyles.collapseLink}>Collapse all</span>
              <span style={rxSpStyles.collapseLink}>Expand all</span>
            </div>
          </div>

          {/* Preamble */}
          <div style={rxSpStyles.section}>
            <div style={rxSpStyles.sectionHead}>
              <span style={rxSpStyles.drag}>{IcDrag}</span>
              <span style={rxSpStyles.caret}>{IcChevron}</span>
              <span style={rxSpStyles.sectionEyebrow}>00</span>
              <span style={rxSpStyles.sectionTitle}>Preamble</span>
              <span style={{ ...rxSpStyles.sectionEyebrow, color: 'var(--fg-3)' }}>· no heading</span>
              <div style={rxSpStyles.sectionMenu}>
                <button style={rxSpStyles.menuBtn}>{IcDots}</button>
              </div>
            </div>
            <div style={rxSpStyles.sectionBody}>
              <div style={rxSpStyles.helper}>Optional. Leave the heading empty for a headerless preamble.</div>
              <div style={rxSpStyles.mdBar}>
                <button style={rxSpStyles.mdBtn}><b>B</b></button>
                <button style={rxSpStyles.mdBtn}><i>I</i></button>
                <span style={rxSpStyles.mdDivider}></span>
                <button style={{ ...rxSpStyles.mdBtn, fontFamily: 'IBM Plex Mono' }}>`</button>
                <button style={{ ...rxSpStyles.mdBtn, fontFamily: 'IBM Plex Mono', fontSize: 11 }}>```</button>
                <span style={rxSpStyles.mdDivider}></span>
                <button style={rxSpStyles.mdBtn}>H1</button>
                <button style={rxSpStyles.mdBtn}>H2</button>
                <button style={rxSpStyles.mdBtn}>H3</button>
                <span style={rxSpStyles.mdDivider}></span>
                <button style={rxSpStyles.mdBtn}>•</button>
              </div>
              <div style={rxSpStyles.editorBox}>
                <span style={{ color: 'var(--dt-purple-soft)' }}># CLAUDE.md</span>{`
Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

`}<span style={{ color: 'var(--dt-lime)' }}>**Tradeoff:**</span>{` These guidelines bias toward caution over speed. For trivial tasks, use judgment.`}
              </div>
              <div style={rxSpStyles.editorFoot}>
                <span>432 tokens</span>
                <span>·</span>
                <span>Markdown</span>
                <span style={{ marginLeft: 'auto' }}>⌘+/ for commands</span>
              </div>
            </div>
          </div>

          {/* Think Before Coding */}
          <div style={{ ...rxSpStyles.section, borderColor: 'rgba(20, 150, 255, 0.4)' }}>
            <div style={rxSpStyles.sectionHead}>
              <span style={rxSpStyles.drag}>{IcDrag}</span>
              <span style={rxSpStyles.caret}>{IcChevron}</span>
              <span style={rxSpStyles.sectionEyebrow}>01</span>
              <span style={rxSpStyles.sectionTitle}>Think before coding</span>
              <span style={rxSpStyles.persistChip}>{IcCheck} Persisted</span>
              <div style={rxSpStyles.sectionMenu}>
                <button style={rxSpStyles.menuBtn}>{IcDots}</button>
              </div>
            </div>
            <div style={rxSpStyles.sectionBody}>
              <div style={rxSpStyles.mdBar}>
                <button style={rxSpStyles.mdBtn}><b>B</b></button>
                <button style={rxSpStyles.mdBtn}><i>I</i></button>
                <span style={rxSpStyles.mdDivider}></span>
                <button style={{ ...rxSpStyles.mdBtn, fontFamily: 'IBM Plex Mono' }}>`</button>
                <button style={{ ...rxSpStyles.mdBtn, fontFamily: 'IBM Plex Mono', fontSize: 11 }}>```</button>
                <span style={rxSpStyles.mdDivider}></span>
                <button style={rxSpStyles.mdBtn}>H1</button>
                <button style={rxSpStyles.mdBtn}>H2</button>
                <button style={rxSpStyles.mdBtn}>H3</button>
                <span style={rxSpStyles.mdDivider}></span>
                <button style={rxSpStyles.mdBtn}>•</button>
              </div>
              <div style={rxSpStyles.editorBox}>
                <span style={{ color: 'var(--dt-lime)' }}>**Don't assume. Don't hide confusion. Surface tradeoffs.**</span>{`

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them — don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.`}
              </div>
              <div style={rxSpStyles.editorFoot}>
                <span>318 tokens</span>
                <span>·</span>
                <span>Markdown</span>
                <span style={{ marginLeft: 'auto', color: 'var(--dt-green)' }}>{IcCheck} Lints OK</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

window.RecommendedPromptMockup = RecommendedPromptMockup;
