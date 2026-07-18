// Ten ranked recommendations for the Skill Topology page.

const stkNoteStyles = {
  wrap: { padding: 36, background: 'var(--bg)', color: 'var(--fg)', minHeight: '100%' },
  h: { fontSize: 13, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--fg-3)', margin: 0 },
  title: { fontSize: 28, fontWeight: 600, margin: '4px 0 8px', letterSpacing: '-0.01em' },
  sub: { fontSize: 14, color: 'var(--fg-2)', maxWidth: 720, lineHeight: 1.55, margin: '0 0 28px' },
  grid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 },
  card: { background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 12, padding: 22, display: 'flex', gap: 18, alignItems: 'flex-start' },
  num: (c) => ({ width: 32, height: 32, borderRadius: 8, background: c, color: '#0B0F1A', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 14, fontFamily: 'IBM Plex Mono', flexShrink: 0 }),
  cardBody: { flex: 1, minWidth: 0 },
  cardTitle: { fontSize: 15, fontWeight: 600, margin: 0, color: 'var(--fg)' },
  cardTag: { display: 'inline-block', fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--fg-3)', marginLeft: 8, padding: '2px 6px', borderRadius: 4, background: 'var(--bg-2)', verticalAlign: 'middle' },
  bullet: { display: 'grid', gridTemplateColumns: '60px 1fr', gap: 10, marginTop: 8, fontSize: 12.5 },
  bLabel: { fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--fg-mute)', paddingTop: 2 },
  bText: { color: 'var(--fg-2)', lineHeight: 1.5 },
};

const STK_RECS = [
  {
    n: '01', color: 'var(--warn)', tag: 'Banner',
    title: 'Kill the brown "SKILL TOPOLOGY" banner',
    problem: 'A small orange-on-brown plate at the top-left says "SKILL TOPOLOGY". Outside the brand palette, reads as a warning, and adds zero information beyond the active "Topology" tab.',
    fix: 'Standard page header: breadcrumb → "Skill topology" (26/600) → mono meta line ("56 skills · 142 edges · recomputed 12m ago"). Right-aligned: Clusters (ghost), Recompute (purple primary).',
  },
  {
    n: '02', color: 'var(--dt-blue-soft)', tag: 'Toolbar',
    title: 'Stop using rainbow filter pills for edge types',
    problem: 'Co-occurs (saturated blue bg + blue border + blue text), Depends (green/green/green), Refs (purple/purple/purple), Isolated (lime/lime/lime). Four solidly-colored buttons in a row scream like four equally-loud status banners.',
    fix: 'Segmented control with a leading 8px color dot per option (Co-occurs/Depends/Refs). Active button = `bg-2` cell, inactive = transparent. The color appears once per row, not three times. "Isolated" becomes a separate filter chip outside the segmented group.',
  },
  {
    n: '03', color: 'var(--dt-purple-soft)', tag: 'Layout',
    title: 'Three-panel layout: facets · canvas · inspector',
    problem: 'Today\'s page is two regions: a tall canvas and a narrow vertical facets panel that scrolls 56 skill names. There is no place for "what is this node?" — the user clicks a node and gets a tiny eye icon and nothing else.',
    fix: 'Same pattern as the Topology Builder: 240px facets (left) · 1fr canvas (center) · 300px inspector (right). Inspector shows the selected skill\'s metadata, outgoing/incoming edge list (with PMI scores), and a "Focus on this skill" action.',
  },
  {
    n: '04', color: 'var(--dt-blue-soft)', tag: 'Edges',
    title: 'Color edges by relationship type — not all dashed lime',
    problem: 'Every edge in the current screen is a faint dashed lime line at the same opacity. With 142 edges, the canvas reads as a wireframe blanket; you can\'t tell what relates to what or which edges matter.',
    fix: 'Color edges by type: Co-occurs = blue (dashed, undirected), Depends = purple (solid, directed, arrowhead), Refs = green (solid, directed, arrowhead). Stroke weight scales with PMI score (0.8px → 2.4px) so strong relationships read first. Legend pill in the canvas top-right.',
  },
  {
    n: '05', color: 'var(--dt-purple-soft)', tag: 'Nodes',
    title: 'Redesign nodes to surface metadata at a glance',
    problem: 'Nodes use a saturated lime category pill ("OBSERVABILITY"), a saturated green source pill ("GitHub CoPilot"), a tokens line, and a blue PMI bar with no value readout. Four colors per node × 56 nodes = visual chaos.',
    fix: '3px left accent rail in the category color (Observability=blue, AI/ML=purple, Infrastructure=lime, Ingest=green). Mono name + version (top-right). Outlined category and source pills (low-saturation, on a tinted bg). Token count + PMI bar + PMI value in one compact mono foot row.',
  },
  {
    n: '06', color: 'var(--dt-green)', tag: 'Canvas chrome',
    title: 'Give the canvas the same chrome as the Topology Builder',
    problem: 'Today: a Reset Layout link top-left, two tiny zoom buttons bottom-left, and nothing else. No minimap, no mode badge, no node/edge counts, no fit-to-view. Navigating a 56-node graph is pan-and-pray.',
    fix: 'Mode badge top-left ("56 nodes · 142 edges"), edge-type legend pill top-right, tool palette (reset layout) top-right next to it, minimap bottom-left with category-colored node positions and a viewport rect, zoom group bottom-right with current %.',
  },
  {
    n: '07', color: 'var(--dt-lime)', tag: 'Facets',
    title: 'Rebuild the facets panel as a real component',
    problem: 'The facets panel is a vertical list of 56 dotted-underlined blue-tinted skill names with blue checkboxes. Names overflow horizontally. There is no grouping ("on graph vs hidden", "by category"), no search, and the "All / None" controls are buried under a "SKILLS · 56/56" label.',
    fix: 'Header row with title + count. Group section labels ("On graph · 56", "Hidden · 0"). Rows: 14px checkbox + mono name truncated with ellipsis. Hover state lights the row. "All / None" links sit inline with the group label in muted blue, not as floating headlines.',
  },
  {
    n: '08', color: 'var(--dt-blue-soft)', tag: 'Selection',
    title: 'Make selection visible and useful',
    problem: 'Today\'s selected node is the same lime-bordered card as any other node. The only "selected" affordance is an eye icon, and selecting a node doesn\'t reveal its connections — the user is left counting dashed lines.',
    fix: 'Selected node gets a 1.5px purple border and a soft 6px purple halo glow. The inspector populates with outgoing + incoming edge rows, each prefixed with a colored bar matching the edge type and showing PMI on the right. Clicking a row in the inspector pans the canvas to the connected node.',
  },
  {
    n: '09', color: 'var(--dt-blue-soft)', tag: 'CTA',
    title: 'Promote Recompute to a real primary action',
    problem: '"↻ Recompute" is a low-contrast text link at the far right of the toolbar — easy to miss for what is the highest-stakes action on the page (re-runs PMI scoring for every skill). "Clusters" sits at the same weight next to it.',
    fix: 'Move both to the page-header right cluster. Clusters = ghost button. Recompute = purple primary with a refresh icon. The toolbar below is filtering only — it should never compete with destination actions.',
  },
  {
    n: '10', color: 'var(--dt-lime)', tag: 'PMI slider',
    title: 'Standardize the PMI slider component',
    problem: 'The PMI slider is mid-toolbar with a blue track, blue fill, blue knob, and a mono "0.40" readout — the same blue treatment used for buttons, links, and the Co-occurs edge type. PMI has nothing to do with co-occurrence color-semantically.',
    fix: 'Slider uses `--dt-lime` (the project\'s data-viz accent) for both fill and knob. Knob has a 2px `--bg` stroke to pop against the track. "PMI ≥" label is a tiny uppercase eyebrow on the left; value is mono on the right. Identical to the slider components used in Settings → Topology.',
  },
];

function SkillTopologyAnnotations() {
  return (
    <div style={stkNoteStyles.wrap}>
      <div>
        <p style={stkNoteStyles.h}>Recommendations · Skill Topology</p>
        <h1 style={stkNoteStyles.title}>Ten changes, ranked by impact</h1>
        <p style={stkNoteStyles.sub}>
          Same playbook as the rest of the SE Fieldcraft redesigns: kill the brown banner,
          regroup toolbar controls by purpose, add real canvas chrome and a right-side
          inspector, and color edges by type so a 142-edge graph stops reading as wireframe
          spaghetti.
        </p>
      </div>

      <div style={stkNoteStyles.grid}>
        {STK_RECS.map((r) => (
          <div key={r.n} style={stkNoteStyles.card}>
            <div style={stkNoteStyles.num(r.color)}>{r.n}</div>
            <div style={stkNoteStyles.cardBody}>
              <div>
                <span style={stkNoteStyles.cardTitle}>{r.title}</span>
                <span style={stkNoteStyles.cardTag}>{r.tag}</span>
              </div>
              <div style={stkNoteStyles.bullet}>
                <div style={stkNoteStyles.bLabel}>Problem</div>
                <div style={stkNoteStyles.bText}>{r.problem}</div>
              </div>
              <div style={stkNoteStyles.bullet}>
                <div style={{ ...stkNoteStyles.bLabel, color: r.color }}>Fix</div>
                <div style={stkNoteStyles.bText}>{r.fix}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

window.SkillTopologyAnnotations = SkillTopologyAnnotations;
