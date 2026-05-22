// Simplified recreation of the CURRENT design — meant to communicate the
// problems (rainbow accents, brown banner, dense cards, no hierarchy).

const curStyles = {
  app: { background: '#15182A', color: '#E4E7F1', fontFamily: 'IBM Plex Sans, sans-serif', minHeight: '100%', display: 'flex', flexDirection: 'column' },
  nav: { display: 'flex', alignItems: 'center', padding: '20px 32px', gap: 32 },
  brand: { fontWeight: 700, letterSpacing: '0.02em' },
  ver: { color: '#7d6fb8', fontSize: 11, marginLeft: 6 },
  navItems: { marginLeft: 'auto', display: 'flex', gap: 28, fontSize: 14, color: '#9aa3c1' },
  // The infamous brown banner
  hero: { background: 'linear-gradient(90deg, #5a2c1f 0%, #3a1f17 100%)', borderLeft: '4px solid #d97706', padding: '22px 32px', color: '#f0e0d3' },
  heroTitle: { fontSize: 18, letterSpacing: '0.1em', fontWeight: 700 },
  sectionLabel: { fontSize: 11, letterSpacing: '0.18em', color: '#8b5cf6', padding: '24px 32px 12px', textTransform: 'uppercase' },
  // Stat row with mismatched accents
  statRow: { display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 14, padding: '0 32px' },
  stat: (color) => ({
    background: 'transparent', border: '1px solid #232745', borderTop: `2px solid ${color}`,
    borderLeft: `2px solid ${color}`, padding: 16, minHeight: 110,
  }),
  statLabel: { fontSize: 10, letterSpacing: '0.16em', color: '#9aa3c1', textTransform: 'uppercase' },
  statNum: { fontSize: 32, fontWeight: 700, margin: '8px 0 4px' },
  statSub: { fontSize: 11, color: '#7a82a0' },
  // Filter row
  filters: { display: 'flex', gap: 10, padding: '20px 32px 8px', flexWrap: 'wrap', alignItems: 'center' },
  dd: { background: '#1d2240', border: '1px solid #2c3358', padding: '8px 12px', borderRadius: 4, fontSize: 12, color: '#cfd3e6', minWidth: 130 },
  // Skill cards row
  cards: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, padding: '0 32px 32px' },
  card: (top) => ({
    background: 'transparent', border: '1px solid #232745', borderTop: `2px solid ${top}`,
    padding: 14, fontSize: 11, color: '#bfc4de', lineHeight: 1.5,
  }),
  cardTitle: { fontSize: 12, fontFamily: 'IBM Plex Mono', fontWeight: 600, letterSpacing: '0.04em' },
  badge: (bg, fg) => ({ display: 'inline-block', background: bg, color: fg, fontSize: 9, padding: '2px 6px', borderRadius: 3, marginLeft: 6, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }),
};

function CurrentMockup() {
  const lorem = "Operate the Bindplane CLI for managing OpenTelemetry telemetry pipelines. Covers installation, authentication, resource management, YAML-based apply/export, rollouts, fleet management, and AI skill installation. USE FOR: managing Bindplane resources from the terminal, configuring OTel collector pipelines, listing/updating sources.";
  return (
    <div style={curStyles.app}>
      <div style={curStyles.nav}>
        <span style={curStyles.brand}>SE AI Fieldcraft</span>
        <span style={curStyles.ver}>v0.20.2</span>
        <div style={curStyles.navItems}>
          <span style={{ color: '#b794f4', borderBottom: '2px solid #b794f4', paddingBottom: 2 }}>Skills</span>
          <span>System Prompt</span><span>Topology</span><span>Settings</span>
        </div>
      </div>

      <div style={curStyles.hero}>
        <div style={curStyles.heroTitle}>SKILLS CATALOG</div>
      </div>

      <div style={curStyles.sectionLabel}>OVERVIEW</div>
      <div style={curStyles.statRow}>
        {[
          ['#8b5cf6', 'Total skills', '27', 'across 3 sources'],
          ['#8b5cf6', 'Sources', '3', 'Github CoPilot, Claude Code'],
          ['#73BE28', 'Total downloads', '38', 'last: 5/21/2026'],
          ['#73BE28', 'Uploads over time', '', ''],
          ['#1496FF', 'Skills by category', '', ''],
        ].map(([c, l, n, s], i) => (
          <div key={i} style={curStyles.stat(c)}>
            <div style={curStyles.statLabel}>{l}</div>
            {n && <div style={curStyles.statNum}>{n}</div>}
            <div style={curStyles.statSub}>{s}</div>
            {i === 3 && (
              <svg viewBox="0 0 100 30" style={{ width: '100%', height: 32, marginTop: 4 }}>
                <rect x="80" y="4" width="10" height="26" fill="#BEDF2A" />
              </svg>
            )}
            {i === 4 && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
                <div style={{ width: 40, height: 40, borderRadius: '50%', border: '8px solid #1496FF', borderTopColor: '#BEDF2A', borderRightColor: '#6F2DA8' }} />
                <div style={{ fontSize: 9, color: '#9aa3c1', lineHeight: 1.6 }}>
                  20 Observability<br/>2 AI/ML · 1 Azure<br/>1 UI · 1 AWS
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <div style={curStyles.sectionLabel}>SKILL CATALOG</div>
      <div style={curStyles.filters}>
        {['All sources', 'All categories', 'All time', 'All platforms', 'All tool targets', 'All dependencies'].map((f) => (
          <div key={f} style={curStyles.dd}>{f} ▾</div>
        ))}
        <div style={{ ...curStyles.dd, minWidth: 180 }}>Search…</div>
        <div style={{ background: '#2c3358', padding: '8px 14px', borderRadius: 4, fontSize: 12 }}>Refresh</div>
      </div>

      <div style={curStyles.cards}>
        {[
          ['#BEDF2A', 'BINDPLANE-CLI', '#8b5cf6', 'observability'],
          ['#BEDF2A', 'BINDPLANE-AGENTIC', '#8b5cf6', 'observability'],
          ['#73BE28', 'AZURE-APPSERVICE', '#8b5cf6', 'azure'],
          ['#1496FF', 'DT-OBS-FRONTENDS', '#3aa843', 'ui / frontend'],
        ].map(([top, name, srcBg, cat], i) => (
          <div key={i} style={curStyles.card(top)}>
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={curStyles.cardTitle}>{name}</span>
              <span style={curStyles.badge(srcBg, '#fff')}>github copilot</span>
              <span style={curStyles.badge('#2c3358', '#9aa3c1')}>{cat}</span>
            </div>
            <div style={{ display: 'flex', gap: 6, margin: '6px 0' }}>
              <span style={{ background: '#6F2DA8', color: '#fff', fontSize: 9, padding: '1px 5px', borderRadius: 3 }}>V1.2</span>
              <span style={{ color: '#73BE28', fontSize: 10 }}>🔒 Private</span>
            </div>
            <div style={{ fontSize: 10, color: '#9aa3c1', lineHeight: 1.5 }}>{lorem}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

window.CurrentMockup = CurrentMockup;
