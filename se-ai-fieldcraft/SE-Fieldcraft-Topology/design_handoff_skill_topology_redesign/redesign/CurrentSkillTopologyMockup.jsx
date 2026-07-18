// Recreation of the CURRENT Skill Topology page — emphasizes the problems:
// brown banner, rainbow filter pills, glow-purple active tab, oversized
// facets panel that competes with the canvas, faint dashed lime spaghetti
// edges, single floating node in the void.

const cskStyles = {
  app: { background: '#0E1224', color: '#E4E7F1', fontFamily: 'IBM Plex Sans, sans-serif', minHeight: '100%', display: 'flex', flexDirection: 'column' },

  // Top nav
  nav: { display: 'flex', alignItems: 'center', padding: '14px 32px', gap: 24, borderBottom: '1px solid #1e2542' },
  brandSquare: { width: 24, height: 24, borderRadius: 5, background: 'linear-gradient(135deg, #5b6ad8 0%, #3b4ac2 100%)' },
  brand: { fontWeight: 700, fontSize: 15 },
  ver: { color: '#7a82a0', fontSize: 11, fontFamily: 'IBM Plex Mono' },
  tabs: { marginLeft: 28, display: 'flex', gap: 28, color: '#9aa3c1', fontSize: 14 },
  tabActive: { color: '#fff', border: '1px solid #8b5cf6', padding: '6px 16px', borderRadius: 6, boxShadow: '0 0 12px rgba(139,92,246,0.3)' },

  // Brown banner
  banner: { background: 'linear-gradient(90deg, #5a2c1f 0%, #3a1f17 100%)', borderLeft: '4px solid #d97706', padding: '14px 24px', margin: '20px 32px', color: '#f0e0d3', letterSpacing: '0.1em', fontWeight: 700, fontSize: 14, width: 260 },

  // Top toolbar
  toolbar: { display: 'flex', alignItems: 'center', gap: 10, padding: '0 32px 16px', flexWrap: 'wrap' },
  searchBox: { background: 'transparent', border: '1px solid #2c3358', padding: '7px 12px', borderRadius: 4, fontSize: 12, color: '#7a82a0', minWidth: 200 },
  selectBox: { background: '#1d2240', border: '1px solid #2c3358', padding: '7px 12px', borderRadius: 4, fontSize: 12, color: '#cfd3e6', minWidth: 140 },

  // Colored filter pills (the rainbow problem)
  filtBlue:  { background: '#0a3b5e', border: '1px solid #1496FF', color: '#3FA9FF', padding: '6px 12px', borderRadius: 4, fontSize: 12, fontWeight: 600 },
  filtGreen: { background: '#1f3d12', border: '1px solid #73BE28', color: '#a3d966', padding: '6px 12px', borderRadius: 4, fontSize: 12, fontWeight: 600 },
  filtPurple:{ background: '#2c1a4d', border: '1px solid #8b5cf6', color: '#c4a8f7', padding: '6px 12px', borderRadius: 4, fontSize: 12, fontWeight: 600 },
  filtLime:  { background: '#3a4012', border: '1px solid #BEDF2A', color: '#d8e96b', padding: '6px 12px', borderRadius: 4, fontSize: 12, fontWeight: 600 },

  // PMI slider in toolbar
  pmiLabel: { fontSize: 12, color: '#cfd3e6', fontWeight: 600 },
  pmiTrack: { width: 110, height: 4, background: '#2c3358', borderRadius: 2, position: 'relative' },
  pmiFill: { position: 'absolute', height: '100%', left: 0, width: '40%', background: '#3FA9FF', borderRadius: 2 },
  pmiKnob: { position: 'absolute', left: 'calc(40% - 7px)', top: -5, width: 14, height: 14, borderRadius: '50%', background: '#3FA9FF' },
  pmiVal: { fontSize: 12, fontFamily: 'IBM Plex Mono', color: '#cfd3e6' },

  clusterLink: { fontSize: 13, color: '#cfd3e6', fontWeight: 500 },
  recomputeBtn: { fontSize: 13, color: '#cfd3e6', display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 500 },

  // Body
  body: { display: 'grid', gridTemplateColumns: '1fr 320px', gap: 0, flex: 1, padding: '0 32px 32px' },

  // Canvas
  canvas: { background: '#0a0e1d', border: '1px solid #1e2542', borderRadius: 6, position: 'relative', minHeight: 560, overflow: 'hidden' },
  resetLink: { position: 'absolute', top: 14, left: 18, fontSize: 12, color: '#cfd3e6' },

  // Node card
  node: { position: 'absolute', background: '#1a1f3a', border: '1px solid #BEDF2A', borderRadius: 8, padding: '14px 16px 12px', minWidth: 240, color: '#E4E7F1', boxShadow: '0 0 0 1px rgba(190, 223, 42, 0.2)' },
  nodeHead: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  nodeName: { fontWeight: 600, fontSize: 14, marginBottom: 8 },
  nodeVer: { fontSize: 11, color: '#7a82a0', fontFamily: 'IBM Plex Mono' },
  catLime: { display: 'inline-block', background: '#BEDF2A', color: '#0E1224', fontSize: 9, padding: '2px 8px', borderRadius: 3, letterSpacing: '0.08em', fontWeight: 700, textTransform: 'uppercase' },
  srcGreen: { display: 'inline-block', background: '#73BE28', color: '#0E1224', fontSize: 9, padding: '2px 8px', borderRadius: 3, fontWeight: 700, marginLeft: 6 },
  tokens: { fontSize: 11, color: '#9aa3c1', marginTop: 8 },
  pmiBar: { height: 3, background: '#1d2240', borderRadius: 2, marginTop: 6, position: 'relative' },
  pmiBarFill: { position: 'absolute', left: 0, top: 0, height: '100%', width: '70%', background: '#3FA9FF', borderRadius: 2 },
  pmiBarLabel: { position: 'absolute', right: -32, top: -5, fontSize: 9, color: '#3FA9FF', fontWeight: 700, letterSpacing: '0.1em' },
  eye: { color: '#7a82a0', fontSize: 14 },

  zoomBtnGroup: { position: 'absolute', left: 14, bottom: 14, display: 'flex', flexDirection: 'column', gap: 4 },
  zoomBtn: { width: 26, height: 26, borderRadius: 4, border: '1px solid #2c3358', background: '#10142a', color: '#cfd3e6', display: 'grid', placeItems: 'center', fontSize: 14 },

  // Facets panel
  facets: { background: '#10142a', border: '1px solid #1e2542', borderRadius: 6, marginLeft: 14, padding: '16px 16px 12px', display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 },
  facetsHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  facetsTitle: { fontSize: 14, fontWeight: 700 },
  caret: { color: '#cfd3e6' },
  skillsHead: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, letterSpacing: '0.12em', color: '#cfd3e6', textTransform: 'uppercase', fontWeight: 700 },
  skillsCount: { fontFamily: 'IBM Plex Mono', color: '#7a82a0', fontSize: 11 },
  toggleLink: { color: '#3FA9FF', fontSize: 12, fontWeight: 600 },
  facetList: { flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 },
  facetRow: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 },
  facetCb: { width: 14, height: 14, border: '1px solid #1496FF', borderRadius: 2, background: '#0a3b5e', display: 'grid', placeItems: 'center', color: '#fff', fontSize: 9, fontWeight: 700 },
  facetName: { color: '#3FA9FF', textDecoration: 'underline', textDecorationStyle: 'dotted' },
};

function CurrentSkillTopologyMockup() {
  const skills = [
    'aws-vpc-private-hosted-zone', 'azure-appservice-connection', 'bindplane-agentic',
    'bindplane-cli', 'bindplane-dynatrace-integration', 'capacity', 'customize',
    'dark-navy-pptx-generator', 'deploy-model', 'dt-app-dashboards', 'dt-app-notebooks',
    'dt-dql-essentials', 'dt-migration', 'dt-obs-aws', 'dt-obs-frontends',
    'dt-obs-hosts', 'dt-obs-kubernetes', 'dt-obs-logs', 'dt-obs-problems',
  ];

  return (
    <div style={cskStyles.app}>
      <div style={cskStyles.nav}>
        <span style={cskStyles.brandSquare}></span>
        <span style={cskStyles.brand}>SE AI Fieldcraft</span>
        <span style={cskStyles.ver}>v0.25.0</span>
        <div style={cskStyles.tabs}>
          <span>Skills</span><span>System Prompt</span>
          <span style={cskStyles.tabActive}>Topology</span>
          <span>Settings</span>
        </div>
      </div>

      <div style={cskStyles.banner}>SKILL TOPOLOGY</div>

      <div style={cskStyles.toolbar}>
        <div style={cskStyles.searchBox}>Search skills...</div>
        <div style={cskStyles.selectBox}>All Categories ▾</div>
        <div style={cskStyles.selectBox}>All Sources ▾</div>
        <span style={cskStyles.filtBlue}>Co-occurs</span>
        <span style={cskStyles.filtGreen}>Depends</span>
        <span style={cskStyles.filtPurple}>Refs</span>
        <span style={cskStyles.pmiLabel}>PMI ≥</span>
        <div style={cskStyles.pmiTrack}>
          <div style={cskStyles.pmiFill}></div>
          <span style={cskStyles.pmiKnob}></span>
        </div>
        <span style={cskStyles.pmiVal}>0.40</span>
        <span style={cskStyles.filtLime}>Isolated</span>
        <span style={cskStyles.clusterLink}>Clusters</span>
        <span style={cskStyles.recomputeBtn}>↻ Recompute</span>
      </div>

      <div style={cskStyles.body}>
        {/* Canvas */}
        <div style={cskStyles.canvas}>
          <span style={cskStyles.resetLink}>Reset Layout</span>

          {/* Spaghetti dashed lime edges everywhere */}
          <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
            {/* 12 random dashed lime edges to evoke the screenshot */}
            {[
              [60, 80, 700, 540], [80, 100, 850, 200], [100, 150, 900, 380], [120, 180, 980, 480],
              [60, 220, 720, 90],  [80, 260, 760, 480], [100, 290, 880, 540], [60, 330, 800, 320],
              [80, 380, 920, 80],  [100, 420, 980, 360], [60, 460, 720, 540], [80, 500, 800, 200],
              [200, 320, 950, 100], [220, 340, 900, 480], [240, 360, 1000, 60],
            ].map((e, i) => (
              <line key={i} x1={e[0]} y1={e[1]} x2={e[2]} y2={e[3]}
                stroke="#BEDF2A" strokeWidth="0.6" strokeDasharray="4 4" opacity="0.55" />
            ))}
          </svg>

          {/* The single floating node */}
          <div style={{ ...cskStyles.node, left: 100, top: 220 }}>
            <div style={cskStyles.nodeHead}>
              <div style={cskStyles.nodeName}>dynatrace-dql</div>
              <span style={cskStyles.nodeVer}>v2.3</span>
            </div>
            <div>
              <span style={cskStyles.catLime}>OBSERVABILITY</span>
              <span style={cskStyles.srcGreen}>Github CoPilot</span>
            </div>
            <div style={cskStyles.tokens}>~2,089 tokens</div>
            <div style={cskStyles.pmiBar}>
              <div style={cskStyles.pmiBarFill}></div>
              <span style={cskStyles.pmiBarLabel}>PMI</span>
            </div>
            <span style={{ position: 'absolute', top: 14, right: 50, color: '#7a82a0', fontSize: 14 }}>👁</span>
          </div>

          <div style={cskStyles.zoomBtnGroup}>
            <span style={cskStyles.zoomBtn}>+</span>
            <span style={cskStyles.zoomBtn}>−</span>
          </div>
        </div>

        {/* Facets panel */}
        <div style={cskStyles.facets}>
          <div style={cskStyles.facetsHead}>
            <span style={cskStyles.facetsTitle}>Facets</span>
            <span style={cskStyles.caret}>▾</span>
          </div>
          <div style={cskStyles.facetsHead}>
            <span style={cskStyles.skillsHead}>SKILLS <span style={cskStyles.skillsCount}>· 56/56</span></span>
            <div style={{ display: 'flex', gap: 8 }}>
              <span style={cskStyles.toggleLink}>All</span>
              <span style={{ ...cskStyles.toggleLink, color: '#cfd3e6' }}>None</span>
            </div>
          </div>
          <div style={cskStyles.facetList}>
            {skills.map((s) => (
              <div key={s} style={cskStyles.facetRow}>
                <span style={cskStyles.facetCb}>✓</span>
                <span style={cskStyles.facetName}>{s}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

window.CurrentSkillTopologyMockup = CurrentSkillTopologyMockup;
