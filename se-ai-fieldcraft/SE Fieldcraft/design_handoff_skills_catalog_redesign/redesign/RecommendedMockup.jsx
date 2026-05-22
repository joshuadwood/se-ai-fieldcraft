// Recommended redesign of the Skills Catalog.
// Applies the Dynatrace palette with semantic roles:
//   purple  → primary CTA, active tab, brand moments
//   blue    → links, source tags
//   lime    → single-series data viz highlight
//   green   → status (active / private / verified)

const rxStyles = {
  app: { background: 'var(--bg)', color: 'var(--fg)', minHeight: '100%', display: 'flex', flexDirection: 'column' },
  // ── Nav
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
  navRight: { marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 14 },
  iconBtn: { width: 34, height: 34, borderRadius: 8, border: '1px solid var(--border)', display: 'grid', placeItems: 'center', color: 'var(--fg-2)', background: 'transparent' },
  avatar: { width: 30, height: 30, borderRadius: '50%', background: 'var(--dt-purple)', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 600 },

  // ── Page header (replaces the brown banner)
  header: { padding: '32px 36px 24px', display: 'flex', alignItems: 'flex-end', gap: 24 },
  crumb: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--fg-3)', marginBottom: 10 },
  crumbDot: { width: 4, height: 4, borderRadius: '50%', background: 'var(--fg-mute)' },
  pageTitle: { fontSize: 30, fontWeight: 600, letterSpacing: '-0.015em', margin: 0 },
  pageSub: { fontSize: 14, color: 'var(--fg-2)', margin: '6px 0 0', maxWidth: 560, lineHeight: 1.5 },
  headerActions: { marginLeft: 'auto', display: 'flex', gap: 10 },
  btnGhost: { padding: '10px 16px', borderRadius: 8, border: '1px solid var(--border)', color: 'var(--fg)', background: 'transparent', fontSize: 13, fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' },
  btnPrimary: { padding: '10px 18px', borderRadius: 8, border: 'none', background: 'var(--dt-purple)', color: '#fff', fontSize: 13, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', boxShadow: '0 1px 0 rgba(255,255,255,0.08) inset' },

  // ── Stat strip
  stats: { padding: '0 36px 28px', display: 'grid', gridTemplateColumns: '1.1fr 1.1fr 1.1fr 1.6fr 2fr', gap: 16 },
  stat: { background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 12, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 6, minHeight: 116 },
  statLabel: { fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--fg-3)' },
  statNum: { fontSize: 32, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1 },
  statFoot: { fontSize: 12, color: 'var(--fg-3)', marginTop: 'auto' },
  delta: { fontSize: 11, color: 'var(--dt-green)', fontFamily: 'IBM Plex Mono' },

  // ── Toolbar (filters)
  toolbar: { padding: '14px 36px', display: 'flex', alignItems: 'center', gap: 12, borderTop: '1px solid var(--border-soft)', borderBottom: '1px solid var(--border-soft)', background: 'rgba(19, 24, 38, 0.6)', position: 'sticky', top: 0, zIndex: 2, backdropFilter: 'blur(6px)' },
  search: { display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', flex: '0 0 280px', color: 'var(--fg-3)' },
  searchInput: { background: 'transparent', border: 'none', outline: 'none', color: 'var(--fg)', fontSize: 13, fontFamily: 'inherit', flex: 1 },
  chip: (active) => ({
    display: 'inline-flex', alignItems: 'center', gap: 8, padding: '7px 12px', borderRadius: 999,
    background: active ? 'rgba(20, 150, 255, 0.12)' : 'var(--bg-1)',
    border: active ? '1px solid rgba(20, 150, 255, 0.5)' : '1px solid var(--border)',
    color: active ? 'var(--dt-blue-soft)' : 'var(--fg-2)',
    fontSize: 12, cursor: 'pointer', fontWeight: 500,
  }),
  viewToggle: { marginLeft: 'auto', display: 'flex', background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 8, padding: 3 },
  viewBtn: (active) => ({
    padding: '6px 10px', borderRadius: 5, background: active ? 'var(--bg-2)' : 'transparent',
    color: active ? 'var(--fg)' : 'var(--fg-3)', fontSize: 12, cursor: 'pointer', border: 'none',
  }),

  // ── Skill cards
  catalog: { padding: '24px 36px 48px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 18 },
  card: { background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 12, padding: 22, display: 'flex', flexDirection: 'column', gap: 14, position: 'relative', transition: 'border-color .15s' },
  cardHead: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  cardName: { fontFamily: 'IBM Plex Mono', fontSize: 13, fontWeight: 600, color: 'var(--fg)', letterSpacing: '-0.005em' },
  cardCat: { fontSize: 11, color: 'var(--fg-3)', marginTop: 4 },
  cardStatus: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--dt-green)', fontWeight: 500 },
  statusDot: { width: 7, height: 7, borderRadius: '50%', background: 'var(--dt-green)', boxShadow: '0 0 0 3px rgba(115, 190, 40, 0.18)' },
  cardDesc: { fontSize: 13, color: 'var(--fg-2)', lineHeight: 1.55, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' },
  metaRow: { display: 'flex', gap: 16, fontSize: 11, color: 'var(--fg-3)', paddingTop: 12, borderTop: '1px solid var(--border-soft)', alignItems: 'center' },
  metaItem: { display: 'flex', flexDirection: 'column', gap: 2 },
  metaLabel: { fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--fg-mute)' },
  metaVal: { fontFamily: 'IBM Plex Mono', fontSize: 12, color: 'var(--fg-2)' },
  sourcePill: { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, padding: '3px 8px', borderRadius: 4, background: 'rgba(20, 150, 255, 0.1)', color: 'var(--dt-blue-soft)', border: '1px solid rgba(20, 150, 255, 0.25)' },
  vTag: { display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontFamily: 'IBM Plex Mono', color: 'var(--fg-3)' },
};

// Build a small sparkline path from an array of values normalized into a viewBox.
function sparkPath(values, w = 180, h = 36, pad = 2) {
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const step = (w - pad * 2) / (values.length - 1);
  return values
    .map((v, i) => {
      const x = pad + i * step;
      const y = pad + (h - pad * 2) * (1 - (v - min) / range);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

function CardSparkline({ values, total, color = 'var(--dt-lime)' }) {
  const W = 180, H = 36;
  const path = sparkPath(values, W, H);
  const lastY = (() => {
    const max = Math.max(...values, 1);
    const min = Math.min(...values, 0);
    const range = max - min || 1;
    return 2 + (H - 4) * (1 - (values[values.length - 1] - min) / range);
  })();
  const gradId = React.useMemo(() => `g${Math.random().toString(36).slice(2, 8)}`, []);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0 2px', borderTop: '1px solid var(--border-soft)' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flexShrink: 0 }}>
        <span style={{ fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--fg-mute)' }}>Downloads · 14d</span>
        <span style={{ fontFamily: 'IBM Plex Mono', fontSize: 14, color: 'var(--fg)', fontWeight: 500 }}>{total}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ flex: 1, height: H, marginLeft: 'auto' }} preserveAspectRatio="none">
        <defs>
          <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={color === 'var(--dt-lime)' ? '#BEDF2A' : color} stopOpacity="0.35" />
            <stop offset="100%" stopColor={color === 'var(--dt-lime)' ? '#BEDF2A' : color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${path} L ${W - 2} ${H} L 2 ${H} Z`} fill={`url(#${gradId})`} />
        <path d={path} fill="none" stroke={color === 'var(--dt-lime)' ? '#BEDF2A' : color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={W - 2} cy={lastY} r="2.5" fill={color === 'var(--dt-lime)' ? '#BEDF2A' : color} />
      </svg>
    </div>
  );
}

const SkillCard = ({ name, cat, src, desc, version, refs, tokens, downloads, total, tweaks }) => {
  const t = tweaks || {};
  const clamp = t.descLines || 3;
  const showSpark = t.showSparklines !== false;
  const primaryColor = t.primaryAccent || 'var(--dt-purple)';
  const sparkColor = t.sparklineColor || 'var(--dt-lime)';
  const density = t.density || 'comfortable';
  const cardPad = density === 'compact' ? 16 : 22;
  const cardGap = density === 'compact' ? 10 : 14;
  const bodySize = density === 'compact' ? 12 : 13;
  return (
    <div style={{ ...rxStyles.card, padding: cardPad, gap: cardGap }}>
      <div style={rxStyles.cardHead}>
        <div>
          <div style={rxStyles.cardName}>{name}</div>
          <div style={rxStyles.cardCat}>{cat}</div>
        </div>
        <div style={rxStyles.cardStatus}>
          <span style={rxStyles.statusDot}></span>
          Private
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <span style={rxStyles.sourcePill}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--dt-blue)' }}></span>
          {src}
        </span>
        <span style={rxStyles.vTag}>v{version}</span>
        {refs && <span style={rxStyles.vTag}>· {refs} refs</span>}
      </div>

      <div style={{ ...rxStyles.cardDesc, WebkitLineClamp: clamp === 0 ? 'unset' : clamp, fontSize: bodySize }}>{desc}</div>

      {showSpark && downloads && <CardSparkline values={downloads} total={total} color={sparkColor} />}

      <div style={rxStyles.metaRow}>
        <div style={rxStyles.metaItem}>
          <span style={rxStyles.metaLabel}>Tokens</span>
          <span style={rxStyles.metaVal}>{tokens}</span>
        </div>
        <div style={{ width: 1, height: 24, background: 'var(--border)' }}></div>
        <div style={rxStyles.metaItem}>
          <span style={rxStyles.metaLabel}>Updated</span>
          <span style={rxStyles.metaVal}>5/21</span>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          <button style={{ ...rxStyles.btnGhost, padding: '6px 10px', fontSize: 12 }}>View</button>
          <button style={{ padding: '6px 10px', fontSize: 12, borderRadius: 6, border: 'none', background: primaryColor, color: '#fff', cursor: 'pointer', fontWeight: 500 }}>Install</button>
        </div>
      </div>
    </div>
  );
};

const SKILLS = [
  { name: 'bindplane-cli', cat: 'Observability · CLI tooling', src: 'GitHub Copilot', desc: 'Operate the Bindplane CLI for managing OpenTelemetry telemetry pipelines. Covers installation, authentication, resource management, and fleet rollouts.', version: '1.2', tokens: '4,210', total: 14, downloads: [0, 1, 0, 1, 2, 1, 2, 1, 2, 1, 2, 3, 4, 5] },
  { name: 'bindplane-agentic', cat: 'Observability · Agent ops', src: 'GitHub Copilot', desc: 'Comprehensive agentic skill for Bindplane telemetry pipeline management via CLI and REST. Covers fleet operations, OTTL transforms, and attribute promotion.', version: '1.1', tokens: '5,890', total: 9, downloads: [0, 0, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 2, 3] },
  { name: 'azure-appservice-connection', cat: 'Azure · Connectivity', src: 'GitHub Copilot', desc: 'Azure App Service dual-channel connection patterns: Kudu SCM API with exponential backoff, ARM REST API fallback for 403 environments, bearer-token acquisition.', version: '1.0', refs: '3', tokens: '7,402', total: 6, downloads: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 1, 1] },
  { name: 'dt-obs-frontends', cat: 'UI / Frontend · RUM', src: 'Claude Code', desc: 'Real User Monitoring, Web Vitals, user sessions, mobile crashes, page performance, and frontend errors. Query web and mobile frontend telemetry.', version: '2.1', refs: '24', tokens: '6,113', total: 22, downloads: [1, 2, 1, 2, 1, 2, 1, 2, 3, 2, 3, 2, 3, 4] },
  { name: 'aws-lambda-traces', cat: 'AWS · Tracing', src: 'Claude Code', desc: 'Capture, correlate, and query AWS Lambda traces in Dynatrace. Includes cold-start attribution, layer instrumentation, and span enrichment for X-Ray bridge.', version: '0.9', tokens: '3,720', total: 4, downloads: [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1] },
  { name: 'dt-app-dashboards', cat: 'Documentation · Apps SDK', src: 'Local', desc: 'Build dashboards and notebooks in the Dynatrace Apps platform. Patterns for tiles, filters, DQL composition, drilldowns, and embedded visualizations.', version: '1.4', refs: '11', tokens: '5,055', total: 11, downloads: [0, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 2] },
];

function RecommendedMockup({ tweaks = {} }) {
  const cols = tweaks.columns || 3;
  const showStats = tweaks.showStats !== false;
  const primary = tweaks.primaryAccent || 'var(--dt-purple)';
  return (
    <div style={rxStyles.app}>
      {/* Nav */}
      <div style={rxStyles.nav}>
        <div style={rxStyles.brand}>
          <span style={rxStyles.brandMark}></span>
          <span style={rxStyles.brandName}>SE Fieldcraft</span>
          <span style={rxStyles.ver}>v0.20.2</span>
        </div>
        <div style={rxStyles.tabs}>
          <span style={rxStyles.tab(true)}>Skills</span>
          <span style={rxStyles.tab(false)}>System Prompt</span>
          <span style={rxStyles.tab(false)}>Topology</span>
          <span style={rxStyles.tab(false)}>Settings</span>
        </div>

      </div>

      {/* Header — replaces the brown banner */}
      <div style={rxStyles.header}>
        <div>
          <div style={rxStyles.crumb}>
            <span>Library</span><span style={rxStyles.crumbDot}></span><span style={{ color: 'var(--fg-2)' }}>Skills</span>
          </div>
          <h1 style={rxStyles.pageTitle}>Skills catalog</h1>
          <p style={rxStyles.pageSub}>27 reusable agent skills across 3 sources. Browse, search, and install into your fieldcraft context.</p>
        </div>
        <div style={rxStyles.headerActions}>
          <button style={rxStyles.btnGhost}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>
            Download all
          </button>
          <button style={{ ...rxStyles.btnPrimary, background: primary }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14"/></svg>
            Add skill
          </button>
        </div>
      </div>

      {/* Stats */}
      {showStats && (
      <div style={rxStyles.stats}>
        <div style={rxStyles.stat}>
          <div style={rxStyles.statLabel}>Total skills</div>
          <div style={rxStyles.statNum}>27</div>
          <div style={rxStyles.statFoot}>
            <span style={rxStyles.delta}>+4</span> this week
          </div>
        </div>
        <div style={rxStyles.stat}>
          <div style={rxStyles.statLabel}>Sources</div>
          <div style={rxStyles.statNum}>3</div>
          <div style={rxStyles.statFoot}>Copilot · Claude Code · Local</div>
        </div>
        <div style={rxStyles.stat}>
          <div style={rxStyles.statLabel}>Downloads</div>
          <div style={rxStyles.statNum}>38</div>
          <div style={rxStyles.statFoot}>Last: today, 09:11</div>
        </div>
        {/* Sparkline */}
        <div style={rxStyles.stat}>
          <div style={rxStyles.statLabel}>Uploads · 14 days</div>
          <svg viewBox="0 0 200 60" style={{ width: '100%', height: 60, marginTop: 4 }} preserveAspectRatio="none">
            <defs>
              <linearGradient id="spark" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#BEDF2A" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#BEDF2A" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d="M0 55 L15 55 L30 52 L45 53 L60 50 L75 50 L90 48 L105 47 L120 45 L135 40 L150 38 L165 28 L180 12 L200 8 L200 60 L0 60 Z" fill="url(#spark)" />
            <path d="M0 55 L15 55 L30 52 L45 53 L60 50 L75 50 L90 48 L105 47 L120 45 L135 40 L150 38 L165 28 L180 12 L200 8" fill="none" stroke="#BEDF2A" strokeWidth="2" />
            <circle cx="200" cy="8" r="3" fill="#BEDF2A" />
          </svg>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--fg-mute)', fontFamily: 'IBM Plex Mono' }}>
            <span>5/8</span><span>5/14</span><span>5/21</span>
          </div>
        </div>
        {/* Category — replaced donut with horizontal bar */}
        <div style={rxStyles.stat}>
          <div style={rxStyles.statLabel}>By category</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
            {[
              ['Observability', 20, 'var(--dt-lime)'],
              ['AI / ML', 2, 'var(--dt-purple-soft)'],
              ['Azure', 1, 'var(--dt-blue)'],
              ['UI / Frontend', 1, 'var(--dt-green)'],
              ['AWS', 1, 'var(--fg-3)'],
              ['Documentation', 1, 'var(--fg-mute)'],
            ].map(([name, n, c]) => (
              <div key={name} style={{ display: 'grid', gridTemplateColumns: '110px 1fr 24px', alignItems: 'center', gap: 8, fontSize: 11, color: 'var(--fg-2)' }}>
                <span>{name}</span>
                <div style={{ height: 6, background: 'var(--bg-2)', borderRadius: 3, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${(n / 20) * 100}%`, background: c, borderRadius: 3 }} />
                </div>
                <span style={{ textAlign: 'right', fontFamily: 'IBM Plex Mono', color: 'var(--fg-3)' }}>{n}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      )}

      {/* Toolbar */}
      <div style={rxStyles.toolbar}>
        <div style={rxStyles.search}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>
          <input style={rxStyles.searchInput} placeholder="Search skills, sources, dependencies…" />
        </div>
        <span style={rxStyles.chip(false)}>All sources <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9l6 6 6-6"/></svg></span>
        <span style={rxStyles.chip(true)}>Observability <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M18 6L6 18M6 6l12 12"/></svg></span>
        <span style={rxStyles.chip(false)}>Any platform <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9l6 6 6-6"/></svg></span>
        <span style={rxStyles.chip(false)}>≤ 8k tokens <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9l6 6 6-6"/></svg></span>
        <div style={rxStyles.viewToggle}>
          <button style={rxStyles.viewBtn(true)}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
          </button>
          <button style={rxStyles.viewBtn(false)}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
          </button>
        </div>
      </div>

      {/* Catalog */}
      <div style={{ ...rxStyles.catalog, gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {SKILLS.map((s) => (
          <SkillCard key={s.name} {...s} tweaks={tweaks} />
        ))}
      </div>
    </div>
  );
}

window.RecommendedMockup = RecommendedMockup;
