// Numbered design recommendations — what to change and why.

const noteStyles = {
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
  row: { fontSize: 13, color: 'var(--fg-2)', lineHeight: 1.55, marginTop: 10 },
  bullet: { display: 'grid', gridTemplateColumns: '60px 1fr', gap: 10, marginTop: 8, fontSize: 12.5 },
  bLabel: { fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--fg-mute)', paddingTop: 2 },
  bText: { color: 'var(--fg-2)', lineHeight: 1.5 },
};

const RECS = [
  {
    n: '01', color: 'var(--dt-purple-soft)', tag: 'Layout',
    title: 'Drop the brown banner — promote a real page header',
    problem: 'The current "SKILLS CATALOG" band reads as a warning or error state. Its dark-orange/brown hue sits outside the brand palette and creates visual dissonance immediately below the nav.',
    fix: 'Replace with a quiet header: breadcrumb → title → one-line subtitle → primary CTA on the right (purple "Add skill") + secondary "Download all". Lets users orient and act in one glance.',
  },
  {
    n: '02', color: 'var(--dt-lime)', tag: 'Color · Hierarchy',
    title: 'Give each brand color one job, not all four jobs',
    problem: 'Purple, lime, green, and blue all appear at full saturation on stat cards, card borders, badges, and chart segments — equal weight everywhere means no hierarchy.',
    fix: 'Assign one role per color: purple = primary action & selection, blue = links & source tags, lime = the single data-viz highlight (sparkline), green = "active / private" status. Use neutrals for everything else.',
  },
  {
    n: '03', color: 'var(--dt-blue-soft)', tag: 'Data Viz',
    title: 'Replace the donut with a horizontal bar chart',
    problem: 'Category counts are 20 / 2 / 1 / 1 / 1 / 1 — a donut renders this as one giant ring slice and five hairlines. Legend text is detached from the chart and uses 5 different colors for 1-skill categories.',
    fix: 'Sorted horizontal bars share a common axis, show name+count inline, and use lime for the dominant series with neutrals for the long tail. Honest about the distribution.',
  },
  {
    n: '04', color: 'var(--dt-green)', tag: 'Components',
    title: 'Rebuild the skill card around a clear visual hierarchy',
    problem: 'Cards stack title → 3 badges → version pill → "Private" → 9 lines of prose → bullets, all at similar weight. The wall of dense paragraph text dominates and bullets get lost.',
    fix: 'Establish a 4-row structure: identity row (name + status), source/version meta, 3-line clamped description, footer with tokens + updated + actions. Status uses a green dot; install CTA is purple.',
  },
  {
    n: '05', color: 'var(--dt-purple-soft)', tag: 'Filters',
    title: 'Collapse the six dropdowns into a single filter bar',
    problem: 'Six "All ___ ▾" selects in two rows take up 100px of vertical space before showing any results, and the token-weight slider lives unlabeled at the far right.',
    fix: 'Use removable filter chips next to a focused search input. Only the chips the user has applied are visible — the rest hide behind a "+ Add filter" menu. Sticky on scroll.',
  },
  {
    n: '06', color: 'var(--dt-blue-soft)', tag: 'IA',
    title: 'Demote the upload zone to a single CTA',
    problem: 'The "Add Skills" upload section consumes a full band of vertical space for an action most users perform rarely. New users mistake it for the primary content.',
    fix: 'Move "Add skill" to the page-header CTA. The folder-picker + recursive-scan options live behind it as a modal or right-side panel — discoverable when needed, invisible the rest of the time.',
  },
  {
    n: '07', color: 'var(--dt-lime)', tag: 'Type',
    title: 'Commit to a type scale; downsize body copy to 14px',
    problem: 'Mixed sizes (10–12px) across cards and stat rows force squinting. All-caps eyebrows do double duty as section titles and as labels, blurring their meaning.',
    fix: 'Set a 5-step scale (30 / 20 / 14 / 12 / 11). Reserve all-caps for eyebrows only. Use IBM Plex Mono (or your existing mono) for IDs, versions, and counts to visually separate identifiers from prose.',
  },
  {
    n: '08', color: 'var(--dt-green)', tag: 'Status',
    title: 'Standardize the "Private / Active / Owned" indicator',
    problem: 'Today the lock icon + "Private" text sits inline mid-card with no consistent placement. Some cards show "v1.2" in a purple pill, some show ref counts, some show neither.',
    fix: 'Top-right corner of every card: a green dot + label for state ("Private", "Shared", "Draft"). Version and ref count become quiet mono text below the title — never colored pills.',
  },
  {
    n: '09', color: 'var(--dt-purple-soft)', tag: 'Density',
    title: '3-column grid + clamped descriptions + view toggle',
    problem: 'Four columns of dense-text cards at this width produces narrow columns of small type. Users have to read 9 lines per card to compare two skills.',
    fix: 'Drop to 3 columns at this viewport. Clamp descriptions to 3 lines; the full text expands on hover/click. Expose a list/grid toggle so power users with 30+ skills can scan a denser view.',
  },
  {
    n: '10', color: 'var(--dt-blue-soft)', tag: 'Accessibility',
    title: 'Raise contrast on body and meta text',
    problem: 'Several pieces of meta text (token weight, last updated, dependencies) appear in low-contrast greys that fall below WCAG AA on the navy surface.',
    fix: 'Body text on bg-1 = `#EDF1FA` (primary) / `#B5BDD1` (secondary) / `#7A8299` (tertiary). Anything dimmer is decorative only. Test all status colors against the surface they land on.',
  },
];

function Annotations() {
  return (
    <div style={noteStyles.wrap}>
      <div>
        <p style={noteStyles.h}>Recommendations</p>
        <h1 style={noteStyles.title}>Ten changes, ranked by impact</h1>
        <p style={noteStyles.sub}>
          Focused on three goals: (1) restore visual hierarchy with disciplined use of the
          Dynatrace palette, (2) make the catalog scannable at a glance, (3) give every
          element one clear job. Each card below maps a current problem to a concrete fix
          shown in the "Recommended" artboard.
        </p>
      </div>

      <div style={noteStyles.grid}>
        {RECS.map((r) => (
          <div key={r.n} style={noteStyles.card}>
            <div style={noteStyles.num(r.color)}>{r.n}</div>
            <div style={noteStyles.cardBody}>
              <div>
                <span style={noteStyles.cardTitle}>{r.title}</span>
                <span style={noteStyles.cardTag}>{r.tag}</span>
              </div>
              <div style={noteStyles.bullet}>
                <div style={noteStyles.bLabel}>Problem</div>
                <div style={noteStyles.bText}>{r.problem}</div>
              </div>
              <div style={noteStyles.bullet}>
                <div style={{ ...noteStyles.bLabel, color: r.color }}>Fix</div>
                <div style={noteStyles.bText}>{r.fix}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

window.Annotations = Annotations;
