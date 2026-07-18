// Recreation of the CURRENT System Prompt Builder page — emphasizes the
// problems: brown banner, loud purple title, button-cluster header, noisy
// section chrome, flat markdown toolbar, no scannable hierarchy.

const curSpStyles = {
  app: { background: '#15182A', color: '#E4E7F1', fontFamily: 'IBM Plex Sans, sans-serif', minHeight: '100%', display: 'flex', flexDirection: 'column' },

  nav: { display: 'flex', alignItems: 'center', padding: '20px 32px', gap: 32 },
  brand: { fontWeight: 700, letterSpacing: '0.02em' },
  ver: { color: '#7d6fb8', fontSize: 11, marginLeft: 6 },
  navItems: { marginLeft: 'auto', display: 'flex', gap: 28, fontSize: 14, color: '#9aa3c1' },

  // Brown banner (the same offender as on the Skills page)
  hero: { background: 'linear-gradient(90deg, #5a2c1f 0%, #3a1f17 100%)', borderLeft: '4px solid #d97706', padding: '22px 32px', color: '#f0e0d3' },
  heroTitle: { fontSize: 18, letterSpacing: '0.1em', fontWeight: 700 },

  // Loud purple page title competing with the brown banner
  titlePurple: { color: '#b794f4', fontSize: 18, fontWeight: 600, padding: '20px 32px 0' },

  sectionLabel: { fontSize: 11, letterSpacing: '0.18em', color: '#b794f4', padding: '20px 32px 10px', textTransform: 'uppercase' },

  // Prompt-details + button cluster (7 buttons in one row)
  detailsRow: { padding: '0 32px', borderTop: '1px solid #6f8af0', borderBottom: '1px solid #6f8af0', position: 'relative' },
  detailsInner: { display: 'flex', alignItems: 'center', gap: 24, padding: '18px 0', minHeight: 80 },
  detailsLabel: { fontSize: 11, letterSpacing: '0.14em', color: '#9aa3c1', textTransform: 'uppercase', marginBottom: 4 },
  detailsName: { fontSize: 13, color: '#cfd3e6' },
  btnGrey: { background: '#2c3358', border: '1px solid #3a4170', color: '#cfd3e6', padding: '9px 14px', borderRadius: 4, fontSize: 12, whiteSpace: 'nowrap' },
  btnPrivate: { background: '#1d2240', border: '1px solid #2c3358', color: '#cfd3e6', padding: '9px 14px', borderRadius: 4, fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 },

  // Sections header
  sectionsHeaderRow: { display: 'flex', alignItems: 'center', padding: '24px 32px 12px' },
  sectionsLabel: { fontSize: 11, letterSpacing: '0.18em', color: '#b794f4', textTransform: 'uppercase' },
  sectionsActions: { marginLeft: 'auto', display: 'flex', gap: 22, fontSize: 13, color: '#cfd3e6', alignItems: 'center' },
  sectionsMuted: { fontSize: 11, color: '#7a82a0' },

  // Section block
  section: { border: '1px solid #6f8af0', borderRadius: 0, margin: '14px 32px', padding: '14px 18px', position: 'relative' },
  sectionHead: { display: 'flex', alignItems: 'center', gap: 14 },
  drag: { color: '#7d8aa8', fontSize: 18, cursor: 'grab' },
  caret: { color: '#7d8aa8', fontSize: 12 },
  sectionTitleBlue: { color: '#3aa9ff', fontWeight: 700, fontSize: 14, letterSpacing: '0.05em', textTransform: 'uppercase' },
  sectionRight: { marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 14, fontSize: 13 },
  linkBlue: { color: '#cfd3e6' },
  linkRed: { color: '#ff6b6b' },

  helper: { fontSize: 12, color: '#7a82a0', marginTop: 14 },

  // Markdown toolbar — flat plain-text characters
  mdBar: { display: 'flex', gap: 16, padding: '10px 0', fontSize: 13, color: '#cfd3e6', fontFamily: 'IBM Plex Sans' },

  body: { background: 'transparent', border: '1px solid #6f8af0', padding: 16, fontFamily: 'IBM Plex Mono, monospace', fontSize: 12, color: '#cfd3e6', lineHeight: 1.55, whiteSpace: 'pre-wrap', minHeight: 110 },

  sectionTitle: { fontSize: 14, fontWeight: 600, color: '#E4E7F1', margin: '14px 0 6px' },
};

function CurrentPromptMockup() {
  return (
    <div style={curSpStyles.app}>
      <div style={curSpStyles.nav}>
        <span style={curSpStyles.brand}>SE AI Fieldcraft</span>
        <span style={curSpStyles.ver}>v0.24.1</span>
        <div style={curSpStyles.navItems}>
          <span>Skills</span>
          <span style={{ color: '#b794f4', background: '#2c1a4d', padding: '6px 14px', borderRadius: 4 }}>System Prompt</span>
          <span>Topology</span>
          <span>Settings</span>
        </div>
      </div>

      {/* Brown banner — same offender */}
      <div style={curSpStyles.hero}>
        <div style={curSpStyles.heroTitle}>SYSTEM PROMPT BUILDER</div>
      </div>

      {/* Loud purple title */}
      <div style={curSpStyles.titlePurple}>Competitive Threats – AI Observability v3</div>

      <div style={curSpStyles.sectionLabel}>PROMPT METADATA</div>

      {/* Prompt details + button cluster */}
      <div style={curSpStyles.detailsRow}>
        <div style={curSpStyles.detailsInner}>
          <div>
            <div style={{ ...curSpStyles.detailsLabel, color: '#E4E7F1', letterSpacing: '0.12em', marginBottom: 6 }}>PROMPT DETAILS</div>
            <div style={curSpStyles.detailsLabel}>Prompt name</div>
            <div style={curSpStyles.detailsName}>Competitive Threats – AI Observability v3</div>
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ color: '#E4E7F1', fontSize: 12, fontWeight: 600 }}>Load Starter CLAUDE.md</span>
            <span style={curSpStyles.btnGrey}>Load from History</span>
            <span style={curSpStyles.btnGrey}>Save to History</span>
            <span style={{ color: '#E4E7F1', fontSize: 12, fontWeight: 600 }}>View Skills</span>
            <span style={curSpStyles.btnGrey}>✦ Make Recommendation</span>
            <span style={curSpStyles.btnGrey}>Download CLAUDE.md</span>
            <span style={curSpStyles.btnPrivate}>🔒 Private</span>
          </div>
        </div>
      </div>

      {/* Sections row */}
      <div style={curSpStyles.sectionsHeaderRow}>
        <span style={curSpStyles.sectionsLabel}>SECTIONS</span>
        <div style={curSpStyles.sectionsActions}>
          <span style={curSpStyles.sectionsMuted}>Drag a header bar to reorder.</span>
          <span style={curSpStyles.linkBlue}>Collapse all</span>
          <span style={curSpStyles.linkBlue}>Expand all</span>
          <span style={curSpStyles.linkBlue}>+ Add Section</span>
        </div>
      </div>

      {/* Preamble section */}
      <div style={curSpStyles.section}>
        <div style={curSpStyles.sectionHead}>
          <span style={curSpStyles.drag}>⋮⋮</span>
          <span style={curSpStyles.caret}>▾</span>
          <span style={curSpStyles.sectionTitleBlue}>PREAMBLE (NO HEADING)</span>
          <div style={curSpStyles.sectionRight}>
            <span style={curSpStyles.linkBlue}>+ Above</span>
            <span style={curSpStyles.linkBlue}>+ Below</span>
            <span style={curSpStyles.linkRed}>Remove</span>
          </div>
        </div>
        <div style={curSpStyles.helper}>Section name (e.g. Goal). Leave empty for a headerless preamble.</div>
        <div style={curSpStyles.mdBar}>
          <span><b>B</b></span><span><i>I</i></span><span>`</span><span>```</span>
          <span>H1</span><span>H2</span><span>H3</span><span>•</span>
        </div>
        <div style={curSpStyles.body}>{`# CLAUDE.md
Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.`}</div>
      </div>

      {/* Think Before Coding section */}
      <div style={curSpStyles.section}>
        <div style={curSpStyles.sectionHead}>
          <span style={curSpStyles.drag}>⋮⋮</span>
          <span style={curSpStyles.caret}>▾</span>
          <span style={curSpStyles.sectionTitleBlue}>1. THINK BEFORE CODING</span>
          <div style={curSpStyles.sectionRight}>
            <span style={curSpStyles.linkBlue}>Persist</span>
            <span style={curSpStyles.linkBlue}>+ Above</span>
            <span style={curSpStyles.linkBlue}>+ Below</span>
            <span style={curSpStyles.linkRed}>Remove</span>
          </div>
        </div>
        <div style={curSpStyles.sectionTitle}>1. Think Before Coding</div>
        <div style={curSpStyles.mdBar}>
          <span><b>B</b></span><span><i>I</i></span><span>`</span><span>```</span>
          <span>H1</span><span>H2</span><span>H3</span><span>•</span>
        </div>
        <div style={curSpStyles.body}>{`**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them — don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.`}</div>
      </div>
    </div>
  );
}

window.CurrentPromptMockup = CurrentPromptMockup;
