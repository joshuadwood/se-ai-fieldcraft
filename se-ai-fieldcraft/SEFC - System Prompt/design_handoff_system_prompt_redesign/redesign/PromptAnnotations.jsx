// Ten ranked recommendations specifically for the System Prompt Builder.

const spNoteStyles = {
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

const SP_RECS = [
  {
    n: '01', color: 'var(--dt-purple-soft)', tag: 'Layout',
    title: 'Kill the brown banner here too — promote a real page header',
    problem: 'The same orange/brown "SYSTEM PROMPT BUILDER" band that hurts the Skills page recurs here. It reads as an error/warning state and pushes the actual document title further down the page.',
    fix: 'Replace with breadcrumb → prompt title (with version + visibility pill) → meta line (sections / tokens / referenced skills / saved-state) → primary CTA cluster on the right. The page identifies itself in one glance.',
  },
  {
    n: '02', color: 'var(--dt-blue-soft)', tag: 'IA · Actions',
    title: 'Demote the seven-button cluster into a primary CTA + a quiet toolbar',
    problem: 'Load Starter, Load from History, Save to History, View Skills, Make Recommendation, Download, Private — seven controls of equal weight crowded onto one row. No clue which is the day-to-day action.',
    fix: 'Three buttons in the header: Save (purple, primary), Download, Make recommendation. Move Load Starter, History, and View Skills into a quieter secondary toolbar. Visibility becomes a pill next to the title, not a button.',
  },
  {
    n: '03', color: 'var(--dt-lime)', tag: 'Information',
    title: 'Surface the metadata users actually need at a glance',
    problem: 'The "PROMPT DETAILS" panel only shows the name (which is already in the title above). Tokens, section count, last-saved time, and referenced-skill count — the things users actually want to know — are nowhere.',
    fix: 'Inline meta line under the title: "8 sections · 4,210 tokens · 5 skills referenced · Saved 09:14". Live counters update as the user edits. Saved-state earns a green checkmark.',
  },
  {
    n: '04', color: 'var(--dt-purple-soft)', tag: 'Navigation',
    title: 'Add a left-rail outline; the page has no map',
    problem: 'A real prompt has 8–20 sections. Today the only way to navigate is to scroll. There is no overview of the document and no fast way to jump or reorder without dragging long blocks past each other.',
    fix: 'Sticky left rail listing every section with its number, name, and a drag handle. Click jumps to the section; drag reorders. The current section is marked with a blue accent border.',
  },
  {
    n: '05', color: 'var(--dt-blue-soft)', tag: 'Color',
    title: 'Stop using the brand purple for body text',
    problem: 'The prompt name renders in bright purple at full saturation — the same color reserved for primary actions. This drains purple of its meaning everywhere else and makes the title feel like a hover state.',
    fix: 'Title = primary foreground (off-white). Purple stays for primary buttons and the active tab only. The "active" visual signal is a pill or chip, never bare colored text.',
  },
  {
    n: '06', color: 'var(--dt-green)', tag: 'Components',
    title: 'Replace bordered-block sections with cards that have real chrome',
    problem: 'Each section is a thin blue rectangle. The drag handle, caret, +Above/+Below/Remove links all sit at the same weight, and "Persist" reads as a verb users might tap to perform an action — not the status it actually is.',
    fix: 'Card surface (bg-1) with a soft border. Section head: drag · caret · 01 · title · status chip · overflow menu. Move +Above/+Below/Remove into the overflow menu — they\'re destructive and they belong out of the main scan path.',
  },
  {
    n: '07', color: 'var(--dt-lime)', tag: 'Editor',
    title: 'Rebuild the markdown toolbar as a real segmented control',
    problem: 'The "B I ` ``` H1 H2 H3 •" row is just plain text characters strung together. There is no grouping, no hover affordance, and no visual difference between a heading level and inline formatting.',
    fix: 'Segmented control with grouped buttons (inline | code | headings | list), monospaced characters where appropriate, divider lines, and proper button hit targets (28×30). Render the editor surface itself as a real code block with subtle syntax tinting.',
  },
  {
    n: '08', color: 'var(--dt-green)', tag: 'Status',
    title: 'Make "Persist" and "Private" look like states, not links',
    problem: '"Persist" is a blue link in the section header — indistinguishable from "+ Above". "🔒 Private" sits inside a button-shaped pill at the end of the action row. Neither communicates state — both look clickable in the wrong way.',
    fix: 'Persisted sections show a green check-pill ("Persisted") next to the title. Document visibility renders next to the page title as a green pill ("Private"). State chips have the same shape everywhere, never compete with action buttons.',
  },
  {
    n: '09', color: 'var(--dt-purple-soft)', tag: 'Density',
    title: 'Tighten the vertical rhythm — the page is mostly air',
    problem: 'Before any prompt content appears, the user has scrolled past: the brown banner, the loud purple title, an eyebrow, a button-cluster row, another eyebrow, and a sections header. That\'s ~360px of chrome.',
    fix: 'Single header band (title + meta + actions) ~140px tall, optional secondary toolbar ~44px. Section cards sit immediately below the toolbar. Page content starts inside the first viewport, not after a scroll.',
  },
  {
    n: '10', color: 'var(--dt-blue-soft)', tag: 'Affordance',
    title: 'Give the editor enough room and signal what it is',
    problem: 'The body of each section is a flat rectangle with no monospace contrast, no padding cues, and no indicator that it\'s a code/markdown editor. Empty sections look identical to filled ones.',
    fix: 'Inset the editor on a darker surface (bg, vs the section\'s bg-1) with a soft border and corner radius — it visually reads as "code area." Show a small footer: token count · format · keyboard hint ("⌘+/ for commands") · lint status.',
  },
];

function PromptAnnotations() {
  return (
    <div style={spNoteStyles.wrap}>
      <div>
        <p style={spNoteStyles.h}>Recommendations · System Prompt</p>
        <h1 style={spNoteStyles.title}>Ten changes, ranked by impact</h1>
        <p style={spNoteStyles.sub}>
          Same three goals as the Skills catalog work: (1) restore visual hierarchy with disciplined
          use of the Dynatrace palette, (2) make the document scannable at any size, (3) give every
          control one clear job — actions, states, and metadata stop competing.
        </p>
      </div>

      <div style={spNoteStyles.grid}>
        {SP_RECS.map((r) => (
          <div key={r.n} style={spNoteStyles.card}>
            <div style={spNoteStyles.num(r.color)}>{r.n}</div>
            <div style={spNoteStyles.cardBody}>
              <div>
                <span style={spNoteStyles.cardTitle}>{r.title}</span>
                <span style={spNoteStyles.cardTag}>{r.tag}</span>
              </div>
              <div style={spNoteStyles.bullet}>
                <div style={spNoteStyles.bLabel}>Problem</div>
                <div style={spNoteStyles.bText}>{r.problem}</div>
              </div>
              <div style={spNoteStyles.bullet}>
                <div style={{ ...spNoteStyles.bLabel, color: r.color }}>Fix</div>
                <div style={spNoteStyles.bText}>{r.fix}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

window.PromptAnnotations = PromptAnnotations;
