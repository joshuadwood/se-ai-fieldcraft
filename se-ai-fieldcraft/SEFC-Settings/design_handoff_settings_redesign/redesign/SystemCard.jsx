// Palette + semantic role overview
const sysStyles = {
  wrap: { padding: 36, background: 'var(--bg)', color: 'var(--fg)', height: '100%', display: 'flex', flexDirection: 'column', gap: 28 },
  h: { fontSize: 13, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--fg-3)', margin: 0 },
  title: { fontSize: 28, fontWeight: 600, margin: '4px 0 0', letterSpacing: '-0.01em' },
  sub: { fontSize: 14, color: 'var(--fg-2)', maxWidth: 580, lineHeight: 1.5, margin: '8px 0 0' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16 },
  swatch: { borderRadius: 12, padding: '20px 18px 18px', position: 'relative', overflow: 'hidden', minHeight: 160, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' },
  swHex: { fontFamily: 'IBM Plex Mono', fontSize: 13, opacity: 0.9 },
  swRole: { fontWeight: 600, fontSize: 16, marginTop: 2 },
  swUse: { fontSize: 12, opacity: 0.85, lineHeight: 1.45 },
  row2: { display: 'grid', gridTemplateColumns: '1.1fr 1fr', gap: 16 },
  panel: { background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 12, padding: 20 },
  panelTitle: { fontSize: 12, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--fg-3)', margin: '0 0 14px' },
  typeRow: { display: 'flex', alignItems: 'baseline', gap: 16, padding: '10px 0', borderTop: '1px solid var(--border-soft)' },
  typeLabel: { fontSize: 11, fontFamily: 'IBM Plex Mono', color: 'var(--fg-3)', width: 80, flexShrink: 0 },
  scaleSize: { color: 'var(--fg-mute)', fontFamily: 'IBM Plex Mono', fontSize: 11, marginLeft: 'auto' },
};

function Swatch({ hex, role, use, dark = true }) {
  const fg = dark ? '#0B0F1A' : '#fff';
  return (
    <div style={{ ...sysStyles.swatch, background: hex, color: fg }}>
      <div style={sysStyles.swHex}>{hex.toUpperCase()}</div>
      <div>
        <div style={sysStyles.swRole}>{role}</div>
        <div style={sysStyles.swUse}>{use}</div>
      </div>
    </div>
  );
}

function SystemCard() {
  return (
    <div style={sysStyles.wrap}>
      <div>
        <p style={sysStyles.h}>Foundations</p>
        <h1 style={sysStyles.title}>Color system &amp; semantic roles</h1>
        <p style={sysStyles.sub}>
          Brand palette currently appears as four equally-bright accents competing for the eye.
          Assigning each a single semantic role restores hierarchy and makes the UI scannable.
        </p>
      </div>

      <div style={sysStyles.grid}>
        <Swatch hex="#6F2DA8" role="Primary · Purple" use="Brand moments, primary CTAs, selection, focus rings" dark={false} />
        <Swatch hex="#1496FF" role="Info · Blue" use="Links, secondary actions, info badges, references" dark={false} />
        <Swatch hex="#BEDF2A" role="Highlight · Lime" use="Data-viz key series, hover, single-element callouts" dark={true} />
        <Swatch hex="#73BE28" role="Status · Green" use="Success, active, private/owned, completed states" dark={false} />
      </div>

      <div style={sysStyles.row2}>
        <div style={sysStyles.panel}>
          <p style={sysStyles.panelTitle}>Surfaces · Cool navy ladder</p>
          {[
            ['#0B0F1A', 'bg', 'Canvas — full-screen background'],
            ['#131826', 'bg-1', 'Cards, panels, raised surfaces'],
            ['#1A2033', 'bg-2', 'Inputs, controls, hover wells'],
            ['#232A3D', 'border', 'Dividers, card outlines'],
          ].map(([hex, name, desc]) => (
            <div key={hex} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '10px 0', borderTop: '1px solid var(--border-soft)' }}>
              <div style={{ width: 36, height: 36, borderRadius: 8, background: hex, border: '1px solid rgba(255,255,255,0.06)' }} />
              <div style={{ fontFamily: 'IBM Plex Mono', fontSize: 12, color: 'var(--fg-2)', width: 90 }}>{name}</div>
              <div style={{ fontSize: 13, color: 'var(--fg-3)', flex: 1 }}>{desc}</div>
              <div style={{ fontFamily: 'IBM Plex Mono', fontSize: 11, color: 'var(--fg-mute)' }}>{hex}</div>
            </div>
          ))}
        </div>

        <div style={sysStyles.panel}>
          <p style={sysStyles.panelTitle}>Type · IBM Plex Sans + Mono</p>
          <div style={{ ...sysStyles.typeRow, borderTop: 'none' }}>
            <div style={sysStyles.typeLabel}>display</div>
            <div style={{ fontSize: 32, fontWeight: 600, letterSpacing: '-0.015em' }}>Skills catalog</div>
            <div style={sysStyles.scaleSize}>32 / 600</div>
          </div>
          <div style={sysStyles.typeRow}>
            <div style={sysStyles.typeLabel}>h2</div>
            <div style={{ fontSize: 20, fontWeight: 600 }}>Section title</div>
            <div style={sysStyles.scaleSize}>20 / 600</div>
          </div>
          <div style={sysStyles.typeRow}>
            <div style={sysStyles.typeLabel}>body</div>
            <div style={{ fontSize: 14, color: 'var(--fg-2)' }}>Skill description body text.</div>
            <div style={sysStyles.scaleSize}>14 / 400</div>
          </div>
          <div style={sysStyles.typeRow}>
            <div style={sysStyles.typeLabel}>caption</div>
            <div style={{ fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--fg-3)' }}>section eyebrow</div>
            <div style={sysStyles.scaleSize}>11 / 500</div>
          </div>
          <div style={sysStyles.typeRow}>
            <div style={sysStyles.typeLabel}>mono</div>
            <div style={{ fontFamily: 'IBM Plex Mono', fontSize: 13, color: 'var(--fg-2)' }}>BINDPLANE-CLI · v1.2</div>
            <div style={sysStyles.scaleSize}>13 / 400</div>
          </div>
        </div>
      </div>
    </div>
  );
}

window.SystemCard = SystemCard;
