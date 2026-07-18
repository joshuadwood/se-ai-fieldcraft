// Recommended redesign of the Skill Topology page.
// Applies the same color discipline as the rest of the Fieldcraft redesigns:
//   purple → primary action (Recompute), active tab, "depends-on" edges
//   blue   → "co-occurs" edges, info, selected node halo
//   lime   → "isolated" filter, data-viz hover highlight
//   green  → "refs" edges, "saved" status
//   amber  → "low PMI" warning state
//
// Three-panel layout: facets (left) · canvas with full chrome (center) · inspector (right).
// Edges are typed and colored, not all dashed-lime spaghetti.

const rskStyles = {
  app: { background: 'var(--bg)', color: 'var(--fg)', minHeight: '100%', display: 'flex', flexDirection: 'column' },

  // Nav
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
  header: { padding: '24px 36px 16px', display: 'flex', alignItems: 'flex-end', gap: 24 },
  crumb: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--fg-3)', marginBottom: 6 },
  crumbDot: { width: 4, height: 4, borderRadius: '50%', background: 'var(--fg-mute)' },
  pageTitle: { fontSize: 26, fontWeight: 600, letterSpacing: '-0.015em', margin: 0 },
  pageSub: { fontSize: 13, color: 'var(--fg-3)', margin: '4px 0 0', fontFamily: 'IBM Plex Mono' },
  headerRight: { marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 },

  // Toolbar
  toolbar: { padding: '10px 36px 12px', display: 'flex', alignItems: 'center', gap: 14, borderTop: '1px solid var(--border-soft)', borderBottom: '1px solid var(--border-soft)', background: 'rgba(19, 24, 38, 0.5)', flexWrap: 'wrap' },
  search: { display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 8, padding: '7px 12px', minWidth: 220 },
  searchInput: { background: 'transparent', border: 'none', outline: 'none', color: 'var(--fg)', fontSize: 13, fontFamily: 'inherit', flex: 1 },
  select: { display: 'inline-flex', alignItems: 'center', gap: 8, background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 8, padding: '7px 12px', fontSize: 12, color: 'var(--fg)', cursor: 'pointer', minWidth: 140, justifyContent: 'space-between' },
  divider: { width: 1, height: 22, background: 'var(--border)' },

  // Edge-type filter group (replaces rainbow pills)
  edgeGroup: { display: 'inline-flex', alignItems: 'center', gap: 2, background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 8, padding: 3 },
  edgeBtn: (active, color) => ({
    display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: 5, fontSize: 11, fontWeight: 500,
    background: active ? 'var(--bg-2)' : 'transparent',
    color: active ? 'var(--fg)' : 'var(--fg-3)',
    cursor: 'pointer', border: 'none', whiteSpace: 'nowrap',
  }),
  edgeDot: (color) => ({ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0 }),

  // PMI slider in toolbar
  pmiWrap: { display: 'flex', alignItems: 'center', gap: 10 },
  pmiLabel: { fontSize: 11, color: 'var(--fg-3)', textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 500 },
  pmiTrack: { width: 110, height: 4, background: 'var(--bg-2)', borderRadius: 2, position: 'relative' },
  pmiFill: { position: 'absolute', height: '100%', left: 0, width: '40%', background: 'var(--dt-lime)', borderRadius: 2 },
  pmiKnob: { position: 'absolute', left: 'calc(40% - 7px)', top: -5, width: 14, height: 14, borderRadius: '50%', background: 'var(--dt-lime)', border: '2px solid var(--bg)' },
  pmiVal: { fontSize: 12, fontFamily: 'IBM Plex Mono', color: 'var(--fg)', width: 32, textAlign: 'right' },

  toolToggle: (on) => ({
    display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 8,
    background: on ? 'rgba(190, 223, 42, 0.10)' : 'transparent',
    border: '1px solid ' + (on ? 'rgba(190, 223, 42, 0.4)' : 'var(--border)'),
    color: on ? 'var(--dt-lime)' : 'var(--fg-3)',
    fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: 500,
  }),
  iconBtn: { width: 30, height: 30, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg-1)', color: 'var(--fg-2)', display: 'grid', placeItems: 'center', cursor: 'pointer' },
  ghostBtn: { padding: '7px 14px', borderRadius: 8, border: '1px solid var(--border)', color: 'var(--fg-2)', background: 'var(--bg-1)', fontSize: 12, fontWeight: 500, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 7 },
  primaryBtn: { padding: '7px 14px', borderRadius: 8, border: 'none', background: 'var(--dt-purple)', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 7 },

  // Body — three-panel layout
  body: { display: 'grid', gridTemplateColumns: '240px minmax(0, 1fr) 300px', flex: 1, minHeight: 0 },

  // Facets panel (left)
  facets: { borderRight: '1px solid var(--border-soft)', background: 'rgba(19, 24, 38, 0.45)', display: 'flex', flexDirection: 'column', minWidth: 0 },
  facetsHead: { padding: '16px 18px 8px', display: 'flex', alignItems: 'baseline', gap: 8 },
  facetsTitle: { fontSize: 13, fontWeight: 600 },
  facetsCount: { fontFamily: 'IBM Plex Mono', fontSize: 11, color: 'var(--fg-mute)', marginLeft: 'auto' },
  facetGroup: { padding: '10px 18px 6px', fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--fg-mute)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 },
  facetGroupAct: { marginLeft: 'auto', fontSize: 10, color: 'var(--dt-blue-soft)', cursor: 'pointer', textTransform: 'none', letterSpacing: 0, fontWeight: 500 },
  facetList: { flex: 1, overflowY: 'auto', padding: '0 8px 16px' },
  facetRow: (active) => ({
    display: 'flex', alignItems: 'center', gap: 10, padding: '6px 10px', borderRadius: 6,
    background: active ? 'rgba(20, 150, 255, 0.06)' : 'transparent',
    cursor: 'pointer',
  }),
  facetCb: (checked) => ({
    width: 14, height: 14, borderRadius: 3,
    background: checked ? 'var(--dt-blue)' : 'transparent',
    border: '1px solid ' + (checked ? 'var(--dt-blue)' : 'var(--border)'),
    display: 'grid', placeItems: 'center', color: '#fff', fontSize: 9, fontWeight: 700, flexShrink: 0,
  }),
  facetName: { fontSize: 12, fontFamily: 'IBM Plex Mono', color: 'var(--fg-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0, flex: 1 },

  // Canvas
  canvasWrap: { position: 'relative', background: 'var(--bg)', backgroundImage: 'radial-gradient(circle at center, rgba(170, 188, 226, 0.08) 1px, transparent 1px)', backgroundSize: '20px 20px', overflow: 'hidden', minHeight: 600 },

  // Floating canvas chrome
  modeBadge: { position: 'absolute', left: 16, top: 16, display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 12px', borderRadius: 999, background: 'var(--bg-1)', border: '1px solid var(--border)', fontSize: 11, color: 'var(--fg-2)' },
  modeBadgeStat: { fontFamily: 'IBM Plex Mono' },
  zoomGroup: { position: 'absolute', right: 16, bottom: 16, display: 'flex', flexDirection: 'column', gap: 4, background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 8, padding: 4 },
  zoomBtn: { width: 28, height: 28, borderRadius: 5, border: 'none', background: 'transparent', color: 'var(--fg-2)', cursor: 'pointer', display: 'grid', placeItems: 'center' },
  zoomLabel: { textAlign: 'center', fontSize: 10, color: 'var(--fg-mute)', fontFamily: 'IBM Plex Mono', padding: '2px 0' },
  toolPalette: { position: 'absolute', right: 16, top: 16, display: 'flex', gap: 4, background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 8, padding: 4 },
  toolBtn: { width: 28, height: 28, borderRadius: 5, border: 'none', background: 'transparent', color: 'var(--fg-3)', cursor: 'pointer', display: 'grid', placeItems: 'center' },

  minimap: { position: 'absolute', left: 16, bottom: 16, width: 180, height: 110, background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 8, padding: 6, overflow: 'hidden' },
  minimapLabel: { fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--fg-mute)', fontFamily: 'IBM Plex Mono', marginBottom: 2 },

  // Legend
  legend: { position: 'absolute', right: 60, top: 16, display: 'flex', gap: 14, alignItems: 'center', background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 999, padding: '6px 14px', fontSize: 11, color: 'var(--fg-3)' },

  // Skill node
  node: { position: 'absolute', background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 14px 10px', minWidth: 200, color: 'var(--fg)', boxShadow: '0 4px 14px rgba(0,0,0,0.45)' },
  nodeAccent: (color) => ({ position: 'absolute', left: 0, top: 12, bottom: 12, width: 3, background: color, borderRadius: 2 }),
  nodeHead: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  nodeName: { fontFamily: 'IBM Plex Mono', fontSize: 13, fontWeight: 600, color: 'var(--fg)' },
  nodeVer: { fontFamily: 'IBM Plex Mono', fontSize: 10, color: 'var(--fg-mute)' },
  nodeTags: { display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' },
  catTag: (color) => ({
    display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 9, padding: '2px 7px', borderRadius: 999,
    background: `rgba(${color}, 0.12)`, color: `rgb(${color})`, border: `1px solid rgba(${color}, 0.3)`,
    textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600,
  }),
  srcTag: { display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 9, padding: '2px 7px', borderRadius: 999, background: 'var(--bg-2)', color: 'var(--fg-3)', border: '1px solid var(--border)', fontWeight: 500 },
  nodeFoot: { display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, fontSize: 10, color: 'var(--fg-3)', fontFamily: 'IBM Plex Mono' },
  nodePmi: { flex: 1, height: 3, background: 'var(--bg-2)', borderRadius: 2, position: 'relative' },
  nodePmiFill: (pct, color) => ({ position: 'absolute', left: 0, top: 0, height: '100%', width: `${pct * 100}%`, background: color, borderRadius: 2 }),

  // Inspector
  insp: { borderLeft: '1px solid var(--border-soft)', background: 'rgba(19, 24, 38, 0.45)', display: 'flex', flexDirection: 'column', minWidth: 0 },
  inspHead: { padding: '16px 18px 12px', borderBottom: '1px solid var(--border-soft)' },
  inspEyebrow: { fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--fg-mute)', fontWeight: 600 },
  inspName: { fontSize: 15, fontWeight: 600, marginTop: 2, fontFamily: 'IBM Plex Mono' },
  inspBody: { padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 16, overflowY: 'auto' },
  inspSection: { display: 'flex', flexDirection: 'column', gap: 8 },
  inspSectionLabel: { fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--fg-mute)', fontWeight: 600 },
  inspRow: { display: 'grid', gridTemplateColumns: '90px 1fr', gap: 8, fontSize: 12, alignItems: 'baseline' },
  inspKey: { color: 'var(--fg-3)', fontSize: 11 },
  inspVal: { color: 'var(--fg)', fontFamily: 'IBM Plex Mono', fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis' },
  edgeRow: { display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 6, background: 'var(--bg-1)', fontSize: 11 },
  edgeRowName: { fontFamily: 'IBM Plex Mono', fontSize: 11, color: 'var(--fg-2)', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  edgeRowPmi: { fontFamily: 'IBM Plex Mono', fontSize: 11, color: 'var(--fg-mute)' },
};

// Category palette — rgb triplets so we can fade them
const CAT = {
  observability:  '20, 150, 255',  // blue
  ai_ml:          '139, 71, 199',  // purple-soft
  infrastructure: '190, 223, 42',  // lime
  ingest:         '115, 190, 40',  // green
  ux:             '224, 168, 0',   // warn
};

// Edge type → color
const EDGE = {
  cooccurs: '#1496FF',  // blue
  depends:  '#8B47C7',  // purple-soft
  refs:     '#73BE28',  // green
};

const SKILLS = [
  'aws-vpc-private-hosted-zone', 'azure-appservice-connection', 'bindplane-agentic',
  'bindplane-cli', 'bindplane-dynatrace-integration', 'capacity', 'customize',
  'dark-navy-pptx-generator', 'deploy-model', 'dt-app-dashboards', 'dt-app-notebooks',
  'dt-dql-essentials', 'dt-migration', 'dt-obs-aws', 'dt-obs-frontends',
  'dt-obs-hosts', 'dt-obs-kubernetes', 'dt-obs-logs', 'dt-obs-problems',
];

// Clustered view — the same 56 skills bucketed into 5 themes. Each bubble
// summarizes its members; edges between bubbles aggregate per-pair PMI.
const CLUSTERS = [
  { id: 'dql',     label: 'DQL & Notebooks',   count: 12, cat: 'observability',  x: 100, y: 200, members: ['dynatrace-dql', 'dt-dql-essentials', 'dt-app-notebooks', '+9 more'] },
  { id: 'dash',    label: 'Dashboards',        count:  8, cat: 'observability',  x: 460, y:  80, members: ['dt-app-dashboards', 'dark-navy-pptx-generator', '+6 more'] },
  { id: 'obs',     label: 'Obs domains',       count: 14, cat: 'observability',  x: 480, y: 340, members: ['dt-obs-aws', 'dt-obs-kubernetes', 'dt-obs-hosts', '+11 more'] },
  { id: 'infra',   label: 'Infrastructure',    count: 11, cat: 'infrastructure', x: 780, y: 200, members: ['aws-vpc-private-hosted-zone', 'azure-appservice-connection', 'bindplane-cli', '+8 more'] },
  { id: 'ai',      label: 'AI / ML',           count: 11, cat: 'ai_ml',          x: 120, y: 460, members: ['deploy-model', 'dt-migration', 'capacity', '+8 more'] },
];

const CLUSTER_EDGES = [
  { from: 'dql',  to: 'dash',  type: 'depends',  pmi: 0.71, count: 14 },
  { from: 'dql',  to: 'obs',   type: 'cooccurs', pmi: 0.66, count: 22 },
  { from: 'dash', to: 'obs',   type: 'cooccurs', pmi: 0.58, count: 18 },
  { from: 'obs',  to: 'infra', type: 'refs',     pmi: 0.52, count: 11 },
  { from: 'ai',   to: 'dql',   type: 'refs',     pmi: 0.44, count:  6 },
];

// Node positions (force-directed-ish, hand-tuned for a clean canvas)
const NODES = [
  { id: 'dql',       label: 'dynatrace-dql',      ver: 'v2.3', cat: 'observability',  src: 'GitHub Copilot', tokens: 2089, pmi: 0.78, x:  60, y: 220, selected: true },
  { id: 'essentials',label: 'dt-dql-essentials',  ver: 'v1.4', cat: 'observability',  src: 'GitHub Copilot', tokens: 1240, pmi: 0.71, x: 360, y: 110 },
  { id: 'notebook',  label: 'dt-app-notebooks',   ver: 'v0.9', cat: 'observability',  src: 'GitHub Copilot', tokens: 1800, pmi: 0.58, x: 360, y: 330 },
  { id: 'dash',      label: 'dt-app-dashboards',  ver: 'v1.2', cat: 'observability',  src: 'GitHub Copilot', tokens: 2350, pmi: 0.62, x: 640, y: 200 },
  { id: 'aws',       label: 'dt-obs-aws',         ver: 'v0.7', cat: 'infrastructure', src: 'AWS',            tokens:  920, pmi: 0.42, x: 660, y:  60 },
  { id: 'migration', label: 'dt-migration',       ver: 'v0.5', cat: 'ai_ml',          src: 'Anthropic',      tokens: 1480, pmi: 0.48, x: 100, y: 460 },
];

const EDGES = [
  { from: 'dql', to: 'essentials', type: 'depends',  pmi: 0.74 },
  { from: 'dql', to: 'notebook',   type: 'cooccurs', pmi: 0.55 },
  { from: 'dql', to: 'dash',       type: 'cooccurs', pmi: 0.61 },
  { from: 'essentials', to: 'dash',      type: 'refs', pmi: 0.49 },
  { from: 'notebook',   to: 'dash',      type: 'cooccurs', pmi: 0.52 },
  { from: 'aws', to: 'essentials',       type: 'refs', pmi: 0.43 },
  { from: 'migration', to: 'dql',        type: 'refs', pmi: 0.41 },
];

// Helper: project node id → canvas-center coords
function nodeCenter(n) {
  return [n.x + 100, n.y + 30]; // approx node width 200 / height 60
}
function nodeEdgePoint(from, to) {
  // attach edges from right side of source to left side of target (simple)
  return [from.x + 200, from.y + 30, to.x, to.y + 30];
}

const Icn = ({ d, w = 13, sw = 2 }) => (
  <svg width={w} height={w} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);

function RecommendedSkillTopologyMockup({ tweaks = {} }) {
  const collapsed = tweaks.collapseClusters === true;
  return (
    <div style={rskStyles.app}>
      {/* Inline keyframes for marching-ants edges */}
      <style>{`
        @keyframes rsk-march {
          to { stroke-dashoffset: -36; }
        }
        .rsk-edge { animation: rsk-march 1.6s linear infinite; }
        .rsk-edge--slow { animation: rsk-march 2.4s linear infinite; }
      `}</style>

      {/* Nav */}
      <div style={rskStyles.nav}>
        <div style={rskStyles.brand}>
          <span style={rskStyles.brandMark}></span>
          <span style={rskStyles.brandName}>SE Fieldcraft</span>
          <span style={rskStyles.ver}>v0.25.0</span>
        </div>
        <div style={rskStyles.tabs}>
          <span style={rskStyles.tab(false)}>Skills</span>
          <span style={rskStyles.tab(false)}>System Prompt</span>
          <span style={rskStyles.tab(true)}>Topology</span>
          <span style={rskStyles.tab(false)}>Settings</span>
        </div>
      </div>

      {/* Header */}
      <div style={rskStyles.header}>
        <div>
          <div style={rskStyles.crumb}>
            <span>Topology</span><span style={rskStyles.crumbDot}></span><span style={{ color: 'var(--fg-2)' }}>Skill graph</span>
          </div>
          <h1 style={rskStyles.pageTitle}>Skill topology</h1>
          <p style={rskStyles.pageSub}>56 skills · 142 edges · recomputed 12m ago</p>
        </div>
        <div style={rskStyles.headerRight}>
          <button style={collapsed ? rskStyles.primaryBtn : rskStyles.ghostBtn}>
            <Icn d={<><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></>} w={12} />
            {collapsed ? 'Clusters collapsed' : 'Clusters'}
          </button>
          <button style={rskStyles.primaryBtn}>
            <Icn d={<><path d="M3 12a9 9 0 0 1 15.9-5.7L21 8M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.9 5.7L3 16M3 21v-5h5"/></>} w={12} />
            Recompute
          </button>
        </div>
      </div>

      {/* Toolbar */}
      <div style={rskStyles.toolbar}>
        <div style={rskStyles.search}>
          <Icn d={<><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></>} w={12} />
          <input style={rskStyles.searchInput} placeholder="Search skills…" />
        </div>
        <div style={rskStyles.select}>
          <span>All categories</span>
          <Icn d={<path d="M6 9l6 6 6-6"/>} w={11} />
        </div>
        <div style={rskStyles.select}>
          <span>All sources</span>
          <Icn d={<path d="M6 9l6 6 6-6"/>} w={11} />
        </div>

        <span style={rskStyles.divider}></span>

        {/* Edge type filters */}
        <div style={rskStyles.edgeGroup}>
          <button style={rskStyles.edgeBtn(true, EDGE.cooccurs)}>
            <span style={rskStyles.edgeDot(EDGE.cooccurs)}></span>
            Co-occurs
          </button>
          <button style={rskStyles.edgeBtn(true, EDGE.depends)}>
            <span style={rskStyles.edgeDot(EDGE.depends)}></span>
            Depends
          </button>
          <button style={rskStyles.edgeBtn(true, EDGE.refs)}>
            <span style={rskStyles.edgeDot(EDGE.refs)}></span>
            Refs
          </button>
        </div>

        <span style={rskStyles.divider}></span>

        {/* PMI slider */}
        <div style={rskStyles.pmiWrap}>
          <span style={rskStyles.pmiLabel}>PMI ≥</span>
          <div style={rskStyles.pmiTrack}>
            <span style={rskStyles.pmiFill}></span>
            <span style={rskStyles.pmiKnob}></span>
          </div>
          <span style={rskStyles.pmiVal}>0.40</span>
        </div>

        <span style={rskStyles.toolToggle(true)}>
          <Icn d={<><circle cx="12" cy="12" r="2"/><circle cx="6" cy="6" r="2"/><circle cx="18" cy="18" r="2"/></>} w={11} />
          Isolated nodes
        </span>

        <span style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button style={rskStyles.iconBtn} title="Auto-layout">
            <Icn d={<><circle cx="6" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><circle cx="18" cy="6" r="3"/><path d="M9 6h6M6 9v6a3 3 0 0 0 3 3h6"/></>} />
          </button>
          <button style={rskStyles.iconBtn} title="Fit to view">
            <Icn d={<path d="M3 7V3h4M21 7V3h-4M3 17v4h4M21 17v4h-4"/>} />
          </button>
        </span>
      </div>

      {/* Body */}
      <div style={rskStyles.body}>
        {/* Facets */}
        <div style={rskStyles.facets}>
          <div style={rskStyles.facetsHead}>
            <span style={rskStyles.facetsTitle}>Skills</span>
            <span style={rskStyles.facetsCount}>56 / 56</span>
          </div>
          <div style={rskStyles.facetGroup}>
            On graph
            <span style={rskStyles.facetGroupAct}>All · None</span>
          </div>
          <div style={rskStyles.facetList}>
            {SKILLS.map((s, i) => (
              <div key={s} style={rskStyles.facetRow(i === 0)}>
                <span style={rskStyles.facetCb(true)}>
                  <Icn d={<path d="M5 12l5 5L20 7"/>} w={8} sw={3} />
                </span>
                <span style={rskStyles.facetName}>{s}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Canvas */}
        <div style={rskStyles.canvasWrap}>
          {/* Mode badge */}
          <span style={rskStyles.modeBadge}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--dt-green)' }}></span>
            <span style={rskStyles.modeBadgeStat}>{collapsed ? `${CLUSTERS.length} clusters · ${CLUSTERS.reduce((s, c) => s + c.count, 0)} skills` : '56 nodes · 142 edges'}</span>
          </span>

          {/* Legend */}
          <div style={rskStyles.legend}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 18, height: 2, background: EDGE.cooccurs, borderRadius: 1 }}></span>
              Co-occurs
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 18, height: 2, background: EDGE.depends, borderRadius: 1 }}></span>
              Depends
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 18, height: 2, background: EDGE.refs, borderRadius: 1 }}></span>
              Refs
            </span>
          </div>

          {/* Tool palette */}
          <div style={rskStyles.toolPalette}>
            <button style={rskStyles.toolBtn} title="Reset layout">
              <Icn d={<><path d="M3 12a9 9 0 1 0 9-9"/><path d="M3 4v5h5"/></>} />
            </button>
          </div>

          {/* SVG: edges (animated marching dashes) */}
          <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
            <defs>
              <marker id="arr-blue"   viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M0 0L10 5L0 10z" fill={EDGE.cooccurs} />
              </marker>
              <marker id="arr-purple" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M0 0L10 5L0 10z" fill={EDGE.depends} />
              </marker>
              <marker id="arr-green"  viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M0 0L10 5L0 10z" fill={EDGE.refs} />
              </marker>
            </defs>
            {!collapsed && EDGES.map((e, i) => {
              const from = NODES.find((n) => n.id === e.from);
              const to   = NODES.find((n) => n.id === e.to);
              if (!from || !to) return null;
              const [x1, y1, x2, y2] = nodeEdgePoint(from, to);
              const c = e.type === 'cooccurs' ? EDGE.cooccurs : (e.type === 'depends' ? EDGE.depends : EDGE.refs);
              const marker = e.type === 'cooccurs' ? 'arr-blue' : (e.type === 'depends' ? 'arr-purple' : 'arr-green');
              const stroke = 0.8 + e.pmi * 1.6; // 0.8 → 2.4
              // All edges get a marching-dash effect; co-occurs is more pronounced + undirected.
              const dash = e.type === 'cooccurs' ? '6 5' : '3 6';
              return (
                <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
                  className={e.type === 'cooccurs' ? 'rsk-edge' : 'rsk-edge rsk-edge--slow'}
                  stroke={c}
                  strokeWidth={stroke}
                  strokeLinecap="round"
                  strokeDasharray={dash}
                  opacity="0.85"
                  markerEnd={e.type === 'cooccurs' ? undefined : `url(#${marker})`}
                />
              );
            })}
            {collapsed && CLUSTER_EDGES.map((e, i) => {
              const from = CLUSTERS.find((c) => c.id === e.from);
              const to   = CLUSTERS.find((c) => c.id === e.to);
              if (!from || !to) return null;
              const x1 = from.x + 80, y1 = from.y + 40;
              const x2 = to.x + 80,   y2 = to.y + 40;
              const c = e.type === 'cooccurs' ? EDGE.cooccurs : (e.type === 'depends' ? EDGE.depends : EDGE.refs);
              const marker = e.type === 'cooccurs' ? 'arr-blue' : (e.type === 'depends' ? 'arr-purple' : 'arr-green');
              const stroke = 1.6 + (e.count / 22) * 2.4; // aggregated edges are heavier
              const dash = e.type === 'cooccurs' ? '7 6' : '3 7';
              return (
                <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
                  className={e.type === 'cooccurs' ? 'rsk-edge' : 'rsk-edge rsk-edge--slow'}
                  stroke={c}
                  strokeWidth={stroke}
                  strokeLinecap="round"
                  strokeDasharray={dash}
                  opacity="0.9"
                  markerEnd={e.type === 'cooccurs' ? undefined : `url(#${marker})`}
                />
              );
            })}
          </svg>

          {/* Nodes (skill cards) */}
          {!collapsed && NODES.map((n) => {
            const cat = CAT[n.cat] || '20, 150, 255';
            return (
              <div key={n.id} style={{
                ...rskStyles.node,
                left: n.x, top: n.y,
                ...(n.selected ? { border: '1.5px solid var(--dt-purple)', boxShadow: '0 0 0 6px rgba(111,45,168,0.18), 0 4px 14px rgba(0,0,0,0.5)' } : {}),
              }}>
                <span style={rskStyles.nodeAccent(`rgb(${cat})`)}></span>
                <div style={rskStyles.nodeHead}>
                  <div style={rskStyles.nodeName}>{n.label}</div>
                  <span style={rskStyles.nodeVer}>{n.ver}</span>
                </div>
                <div style={rskStyles.nodeTags}>
                  <span style={rskStyles.catTag(cat)}>{n.cat.replace('_', '/')}</span>
                  <span style={rskStyles.srcTag}>{n.src}</span>
                </div>
                <div style={rskStyles.nodeFoot}>
                  <span>{n.tokens.toLocaleString()} tok</span>
                  <div style={rskStyles.nodePmi}>
                    <span style={rskStyles.nodePmiFill(n.pmi, `rgb(${cat})`)}></span>
                  </div>
                  <span>PMI {n.pmi.toFixed(2)}</span>
                </div>
              </div>
            );
          })}

          {/* Collapsed cluster bubbles */}
          {collapsed && CLUSTERS.map((c) => {
            const cat = CAT[c.cat] || '20, 150, 255';
            return (
              <div key={c.id} style={{
                position: 'absolute', left: c.x, top: c.y, width: 160,
                background: 'var(--bg-1)',
                border: `1.5px solid rgba(${cat}, 0.55)`,
                borderRadius: 14,
                padding: '12px 14px 10px',
                boxShadow: `0 0 0 6px rgba(${cat}, 0.10), 0 6px 18px rgba(0,0,0,0.45)`,
                color: 'var(--fg)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: `rgb(${cat})`, flexShrink: 0 }}></span>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{c.label}</span>
                  <span style={{
                    marginLeft: 'auto', fontFamily: 'IBM Plex Mono', fontSize: 10, fontWeight: 600,
                    padding: '2px 7px', borderRadius: 999,
                    background: `rgba(${cat}, 0.14)`, color: `rgb(${cat})`,
                    border: `1px solid rgba(${cat}, 0.3)`,
                  }}>{c.count}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {c.members.slice(0, 3).map((m) => (
                    <div key={m} style={{ fontFamily: 'IBM Plex Mono', fontSize: 10, color: 'var(--fg-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {m}
                    </div>
                  ))}
                </div>
                <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 6, fontSize: 10, color: 'var(--fg-mute)', fontFamily: 'IBM Plex Mono' }}>
                  <Icn d={<path d="M6 9l6 6 6-6"/>} w={10} />
                  Expand
                </div>
              </div>
            );
          })}

          {/* Minimap */}
          <div style={rskStyles.minimap}>
            <div style={rskStyles.minimapLabel}>{collapsed ? 'Clusters' : 'Overview'}</div>
            <div style={{ position: 'relative', width: '100%', height: 'calc(100% - 14px)', background: 'var(--bg)', borderRadius: 4 }}>
              {(collapsed ? CLUSTERS : NODES).map((n, i) => (
                <span key={i} style={{
                  position: 'absolute', left: `${(n.x / 880) * 100}%`, top: `${(n.y / 560) * 100}%`,
                  width: collapsed ? 8 : 4, height: collapsed ? 8 : 4, borderRadius: collapsed ? '50%' : 1,
                  background: `rgb(${CAT[n.cat] || '20, 150, 255'})`,
                }}></span>
              ))}
              <span style={{ position: 'absolute', left: 6, top: 16, right: 6, bottom: 14, border: '1px solid var(--dt-lime)', borderRadius: 3, opacity: 0.7 }}></span>
            </div>
          </div>

          {/* Zoom group */}
          <div style={rskStyles.zoomGroup}>
            <button style={rskStyles.zoomBtn} title="Zoom in"><Icn d={<><path d="M12 5v14M5 12h14"/></>} w={11} sw={2.5} /></button>
            <div style={rskStyles.zoomLabel}>100%</div>
            <button style={rskStyles.zoomBtn} title="Zoom out"><Icn d={<path d="M5 12h14"/>} w={11} sw={2.5} /></button>
          </div>
        </div>

        {/* Inspector */}
        <div style={rskStyles.insp}>
          <div style={rskStyles.inspHead}>
            <div style={rskStyles.inspEyebrow}>Selected skill</div>
            <div style={rskStyles.inspName}>dynatrace-dql</div>
            <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
              <span style={rskStyles.catTag(CAT.observability)}>Observability</span>
              <span style={rskStyles.srcTag}>GitHub Copilot</span>
              <span style={{ ...rskStyles.srcTag, color: 'var(--dt-green)', borderColor: 'rgba(115, 190, 40, 0.3)', background: 'rgba(115, 190, 40, 0.10)' }}>v2.3</span>
            </div>
          </div>
          <div style={rskStyles.inspBody}>
            <div style={rskStyles.inspSection}>
              <span style={rskStyles.inspSectionLabel}>Metadata</span>
              <div style={rskStyles.inspRow}><span style={rskStyles.inspKey}>Tokens</span><span style={rskStyles.inspVal}>2,089</span></div>
              <div style={rskStyles.inspRow}><span style={rskStyles.inspKey}>PMI score</span><span style={rskStyles.inspVal}>0.78</span></div>
              <div style={rskStyles.inspRow}><span style={rskStyles.inspKey}>Edges</span><span style={rskStyles.inspVal}>6 outgoing · 2 incoming</span></div>
              <div style={rskStyles.inspRow}><span style={rskStyles.inspKey}>Last ingest</span><span style={rskStyles.inspVal}>3d ago</span></div>
            </div>

            <div style={rskStyles.inspSection}>
              <span style={rskStyles.inspSectionLabel}>Outgoing · 6</span>
              {[
                ['dt-dql-essentials', 'depends',  0.74],
                ['dt-app-dashboards','cooccurs',  0.61],
                ['dt-app-notebooks', 'cooccurs',  0.55],
              ].map(([name, type, pmi]) => (
                <div key={name} style={rskStyles.edgeRow}>
                  <span style={{ width: 14, height: 2, background: EDGE[type], borderRadius: 1, flexShrink: 0 }}></span>
                  <span style={rskStyles.edgeRowName}>{name}</span>
                  <span style={rskStyles.edgeRowPmi}>{pmi.toFixed(2)}</span>
                </div>
              ))}
            </div>

            <div style={rskStyles.inspSection}>
              <span style={rskStyles.inspSectionLabel}>Incoming · 2</span>
              {[
                ['dt-migration', 'refs', 0.41],
                ['bindplane-dynatrace-integration', 'depends', 0.39],
              ].map(([name, type, pmi]) => (
                <div key={name} style={rskStyles.edgeRow}>
                  <span style={{ width: 14, height: 2, background: EDGE[type], borderRadius: 1, flexShrink: 0 }}></span>
                  <span style={rskStyles.edgeRowName}>{name}</span>
                  <span style={rskStyles.edgeRowPmi}>{pmi.toFixed(2)}</span>
                </div>
              ))}
            </div>

            <div style={rskStyles.inspSection}>
              <button style={{ ...rskStyles.ghostBtn, width: '100%', justifyContent: 'center' }}>
                <Icn d={<><path d="M15 3h6v6M14 10l7-7M9 21H3v-6M10 14l-7 7"/></>} w={11} />
                Focus on this skill
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

window.RecommendedSkillTopologyMockup = RecommendedSkillTopologyMockup;
