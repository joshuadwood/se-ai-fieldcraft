// Ten ranked recommendations for the Settings page redesign.

const sNoteStyles = {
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

const S_RECS = [
  {
    n: '01', color: 'var(--dt-purple-soft)', tag: 'Layout',
    title: 'Replace the brown banner with a left-rail navigation pattern',
    problem: 'The page is one infinitely long single-column scroll across 11 sections (App Info, API Access, Anthropic, skill_watcher, API Reference, Upload Defaults, Source Categories, Skill Categories, Document Visibility, Skill Platforms, Topology). Finding a specific setting means reading every section title to get there.',
    fix: 'Standard settings pattern: 240px left rail grouping sections under "App / Content / Other", with the active section highlighted (purple-tinted bg + 2px purple left-border). Right pane shows only the active section. The page never scrolls more than one section deep. New sections like skill_watcher get a small green NEW tag on the rail.',
  },
  {
    n: '02', color: 'var(--warn)', tag: 'Banner',
    title: 'Kill the brown "SETTINGS" banner',
    problem: 'A 530×60 brown gradient slab labeled "SETTINGS" sits at the top of the page. It\'s outside the brand palette, reads as a warning, and adds no information — the active tab already says Settings.',
    fix: 'Standard page header: breadcrumb → "Settings" title → one-sentence subtitle → unsaved-changes pill on the right.',
  },
  {
    n: '03', color: 'var(--dt-blue-soft)', tag: 'Type',
    title: 'Stop using a purple eyebrow as a section header',
    problem: 'Every section is labeled with an uppercase purple eyebrow ("API ACCESS", "ANTHROPIC INTEGRATION") followed by a bright underline divider. The dividers come in three colors — purple, green, and blue — for no apparent semantic reason. Nine purple eyebrows in a row drain the color of meaning.',
    fix: 'Eyebrows are reserved for sub-groups inside a section ("Other", "App"). The section title itself is a real 20px/600 heading. Dividers are `--border-soft` only. Color is reserved for state, not chrome.',
  },
  {
    n: '04', color: 'var(--dt-green)', tag: 'Form rows',
    title: 'Standardize every form row to one pattern',
    problem: 'Fields use 5 different layouts: inline label + input + Save button, stacked label + input, inline label + buttons + help text, etc. Help text appears above some fields and below others. Some controls are 320px wide, some are 100%.',
    fix: 'One canonical row: 280px label column (name + description) on the left, control + footer on the right. Controls have a consistent height (38px). Footer shows save-state ("✓ Saved · 2d ago" / "● Edited · unsaved") and any inline hint.',
  },
  {
    n: '05', color: 'var(--warn)', tag: 'Save state',
    title: 'Replace the lone bottom button with a sticky save bar',
    problem: 'The only Save Settings button is a low-contrast outline at the very bottom of the page. To save a change to API Access, the user has to scroll past 8 sections. There is no indication anywhere that a change is unsaved.',
    fix: 'Sticky save bar at the bottom of the content pane: amber "● 2 unsaved changes · API access" status on the left, [Discard] (ghost) + [Save changes] (purple primary) on the right. Each rail item with unsaved changes shows a small amber count badge.',
  },
  {
    n: '06', color: 'var(--dt-purple-soft)', tag: 'Secrets',
    title: 'Rebuild the API-key fields as a proper secret field',
    problem: 'API key fields render the masked value as bare 16px dots with letter-spacing tightened to look like a long line. There is no copy button. Show/Save Key appear inconsistently — the DT token has only a "Show" link; the Anthropic key has "Show" + "Save Key". The Save Key button is dimmed/disabled-looking even when there\'s nothing to save.',
    fix: 'Secret field component used everywhere: monospace masked input + [Show] + [Copy] pill buttons + a footer line showing scope requirements ("Required scopes: document.read, document.write") and save state. When the field has unsaved edits, its border turns amber.',
  },
  {
    n: '07', color: 'var(--dt-blue-soft)', tag: 'Components',
    title: 'Replace bare checkboxes with toggle switches for booleans',
    problem: 'Boolean settings ("Auto-recommend skills", "Show isolated nodes") use bare 14×14 checkboxes wedged into a text row. They\'re tiny, easy to miss, and don\'t look like settings — they look like task list items.',
    fix: 'Use a real toggle switch component (28×16 track, white knob, purple when on) with an inline state label ("Enabled / Disabled"). Aligns with the rest of the design system\'s controls.',
  },
  {
    n: '08', color: 'var(--dt-lime)', tag: 'Visibility',
    title: 'Refactor "Make all Public / Private" into a destructive button cluster',
    problem: 'The Document Visibility section mixes three different controls inline: a Default visibility segmented control, then two "Make all 🌐 Public / Make all 🔒 Private" links styled as bold body text. Bulk-update actions look the same as the per-default toggle — easy to bulk-flip every document by accident.',
    fix: 'Default visibility stays as a segmented control in its own row. Bulk-update actions move into a second row labeled "Bulk update" with two real buttons ([Make all public] [Make all private]) styled as destructive ghost buttons, requiring a confirmation modal.',
  },
  {
    n: '09', color: 'var(--dt-green)', tag: 'Downloads',
    title: 'Rebuild the skill_watcher downloads as a real artifact list',
    problem: 'The new skill_watcher section presents three downloads (Linux binary, Windows binary, TOML config) as identical-looking bordered cards with emoji-tinted square chips on the left and a grey "Download" button on the right. No platform pill, no file size, no checksum, no indication which one the visiting user actually needs.',
    fix: 'Each row gets a type-colored icon tile (lime=Linux, blue=Windows, purple=Config), a mono filename, and a meta row: platform pill (lime/blue/purple) · file size · SHA hash. Download is a real ghost button with a down-arrow icon. Footer is a quiet info strip with the config-file hint and a "Config reference →" link, not body text.',
  },
  {
    n: '10', color: 'var(--dt-blue-soft)', tag: 'API reference',
    title: 'Treat the API reference like real API docs',
    problem: 'The "Skill Submission API" section lists 5 endpoint rows with right-aligned dropdown arrows that don\'t open anything visible. The curl example overflows horizontally on a scrollbar with no copy button, no syntax highlighting, and no language tabs. Auth and Doc type are rendered in orange inline text — the same orange as the warning banner.',
    fix: 'Endpoint rows become expandable cards with a verb-colored pill on the left (GET=blue, POST=green, PUT=warn, DELETE=danger) and an inline action label. Code samples render in a real code block: language tabs (curl / TypeScript / Python), syntax highlighting, copy button. The OpenAPI download moves into the section header as a primary ghost button.',
  },
];

function SettingsAnnotations() {
  return (
    <div style={sNoteStyles.wrap}>
      <div>
        <p style={sNoteStyles.h}>Recommendations · Settings</p>
        <h1 style={sNoteStyles.title}>Ten changes, ranked by impact</h1>
        <p style={sNoteStyles.sub}>
          Same playbook as the other Fieldcraft redesigns. Settings is the densest screen
          in the app — 11 sections, 30+ controls, every input pattern, plus a brand-new
          skill_watcher downloads area. Getting it right is mostly about consistency: one
          form row, one secret field, one save state, one way to navigate.
        </p>
      </div>

      <div style={sNoteStyles.grid}>
        {S_RECS.map((r) => (
          <div key={r.n} style={sNoteStyles.card}>
            <div style={sNoteStyles.num(r.color)}>{r.n}</div>
            <div style={sNoteStyles.cardBody}>
              <div>
                <span style={sNoteStyles.cardTitle}>{r.title}</span>
                <span style={sNoteStyles.cardTag}>{r.tag}</span>
              </div>
              <div style={sNoteStyles.bullet}>
                <div style={sNoteStyles.bLabel}>Problem</div>
                <div style={sNoteStyles.bText}>{r.problem}</div>
              </div>
              <div style={sNoteStyles.bullet}>
                <div style={{ ...sNoteStyles.bLabel, color: r.color }}>Fix</div>
                <div style={sNoteStyles.bText}>{r.fix}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

window.SettingsAnnotations = SettingsAnnotations;
