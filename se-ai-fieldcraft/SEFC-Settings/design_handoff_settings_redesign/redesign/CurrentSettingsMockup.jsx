// Recreation of the CURRENT Settings page (v0.26.0) — emphasizes the
// problems: brown banner, sea of purple eyebrows with rainbow underlines,
// single-column infinite scroll, inconsistent action styling, no save state,
// a lone "Save Settings" button buried at the bottom.

const csStyles = {
  app: { background: '#0E1224', color: '#E4E7F1', fontFamily: 'IBM Plex Sans, sans-serif', minHeight: '100%', display: 'flex', flexDirection: 'column' },

  // Top nav (matches screenshot)
  nav: { display: 'flex', alignItems: 'center', padding: '14px 32px', gap: 24, borderBottom: '1px solid #1e2542' },
  brandSquare: { width: 24, height: 24, borderRadius: 5, background: 'linear-gradient(135deg, #5b6ad8 0%, #3b4ac2 100%)' },
  brand: { fontWeight: 700, fontSize: 15 },
  ver: { color: '#7a82a0', fontSize: 11, fontFamily: 'IBM Plex Mono' },
  tabs: { marginLeft: 28, display: 'flex', gap: 28, color: '#9aa3c1', fontSize: 14 },
  tabActive: { color: '#fff', border: '1px solid #8b5cf6', padding: '6px 16px', borderRadius: 6 },

  // Brown banner
  banner: { background: 'linear-gradient(90deg, #5a2c1f 0%, #3a1f17 100%)', borderLeft: '4px solid #d97706', padding: '18px 32px', margin: '24px 36px', color: '#f0e0d3', letterSpacing: '0.1em', fontWeight: 700, fontSize: 16 },

  // Sections
  page: { padding: '0 36px 24px', display: 'flex', flexDirection: 'column', gap: 0 },
  sectionLabel: { fontSize: 11, letterSpacing: '0.18em', textTransform: 'uppercase', color: '#b794f4', marginTop: 28, marginBottom: 8 },
  divider: (color) => ({ height: 1, background: color, marginBottom: 24 }),

  card: { display: 'flex', flexDirection: 'column', gap: 14, paddingBottom: 8 },
  cardTitle: { fontSize: 14, fontWeight: 700, letterSpacing: '0.04em', color: '#E4E7F1' },
  cardDesc: { fontSize: 12, color: '#9aa3c1', lineHeight: 1.55, maxWidth: 720 },

  fieldRow: { display: 'flex', alignItems: 'center', gap: 16 },
  fieldLabel: { fontSize: 13, fontWeight: 600, color: '#E4E7F1' },

  pwInput: { flex: 1, background: '#1d2240', border: '1px solid #2c3358', borderRadius: 4, padding: '12px 14px', fontFamily: 'IBM Plex Mono', fontSize: 16, color: '#9aa3c1', letterSpacing: '-0.05em' },
  inputBox: { flex: 1, background: 'transparent', border: '1px solid #2c3358', borderRadius: 4, padding: '10px 14px', fontSize: 13, color: '#7a82a0' },
  showLink: { color: '#E4E7F1', fontSize: 13, fontWeight: 600 },
  greyBtn: { background: '#2c3358', border: '1px solid #3a4170', color: '#cfd3e6', padding: '8px 14px', borderRadius: 4, fontSize: 12 },
  saveBtn: { background: 'transparent', border: '1px solid #2c3358', color: '#7a82a0', padding: '8px 14px', borderRadius: 4, fontSize: 12 },
  removeBtn: { background: 'rgba(229, 72, 77, 0.18)', border: '1px solid rgba(229, 72, 77, 0.5)', color: '#ff6b6b', padding: '6px 14px', borderRadius: 4, fontSize: 12, fontWeight: 700 },

  selectBox: { background: '#1d2240', border: '1px solid #2c3358', borderRadius: 4, padding: '10px 14px', fontSize: 13, color: '#cfd3e6', display: 'inline-flex', alignItems: 'center', gap: 8, width: 320, justifyContent: 'space-between' },

  helpText: { fontSize: 11, color: '#7a82a0' },
  checkboxRow: { display: 'flex', alignItems: 'center', gap: 10, marginTop: 8, fontSize: 13 },
  cbBox: { width: 14, height: 14, border: '1px solid #2c3358', borderRadius: 2 },

  // skill_watcher download card
  dlCard: { display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', background: 'transparent', border: '1px solid #1e2542', borderRadius: 6 },
  dlIcon: (bg) => ({ width: 28, height: 28, borderRadius: 5, background: bg, display: 'grid', placeItems: 'center', flexShrink: 0, fontSize: 13 }),
  dlName: { fontSize: 13, fontWeight: 700 },
  dlSub: { fontSize: 11, color: '#7a82a0', marginTop: 2 },

  // API ref method label
  methodPost:   { color: '#73BE28', fontWeight: 700, fontFamily: 'IBM Plex Mono', fontSize: 13, letterSpacing: '0.05em' },
  methodGet:    { color: '#3FA9FF', fontWeight: 700, fontFamily: 'IBM Plex Mono', fontSize: 13, letterSpacing: '0.05em' },
  methodPut:    { color: '#FF8A2A', fontWeight: 700, fontFamily: 'IBM Plex Mono', fontSize: 13, letterSpacing: '0.05em' },
  methodDelete: { color: '#FF4F4F', fontWeight: 700, fontFamily: 'IBM Plex Mono', fontSize: 13, letterSpacing: '0.05em' },
  endpointPath: { fontFamily: 'IBM Plex Mono', fontSize: 12, color: '#cfd3e6' },
  endpointLabel: { color: '#3FA9FF', fontSize: 12, fontWeight: 600 },

  // List rows
  listRow: { display: 'grid', gridTemplateColumns: '1fr 100px 80px', alignItems: 'center', padding: '14px 0' },
  catName: { fontSize: 13, fontWeight: 600 },
  catCount: { fontSize: 12, color: '#7a82a0', textAlign: 'right' },
  renameLink: { fontSize: 13, fontWeight: 600, color: '#E4E7F1', textAlign: 'right' },

  // Source row (built-in or user)
  srcRow: { display: 'grid', gridTemplateColumns: '1fr auto', gap: 14, alignItems: 'center', padding: '14px 0' },
  srcName: { fontSize: 13, fontWeight: 700 },
  srcPath: { fontSize: 11, color: '#7a82a0', fontFamily: 'IBM Plex Mono', marginTop: 2 },
  builtinTag: { fontSize: 10, letterSpacing: '0.18em', color: '#cfd3e6', fontWeight: 700 },
};

function CurrentSettingsMockup() {
  return (
    <div style={csStyles.app}>
      {/* Top nav */}
      <div style={csStyles.nav}>
        <span style={csStyles.brandSquare}></span>
        <span style={csStyles.brand}>SE AI Fieldcraft</span>
        <span style={csStyles.ver}>v0.26.0</span>
        <div style={csStyles.tabs}>
          <span>Skills</span><span>System Prompt</span><span>Topology</span>
          <span style={csStyles.tabActive}>Settings</span>
        </div>
      </div>

      {/* Brown banner */}
      <div style={csStyles.banner}>SETTINGS</div>

      <div style={csStyles.page}>
        {/* APP INFO */}
        <div style={csStyles.sectionLabel}>APP INFO</div>
        <div style={csStyles.divider('#6F2DA8')}></div>
        <div style={csStyles.card}>
          <div style={csStyles.cardTitle}>IDENTITY</div>
          <div style={{ display: 'grid', gridTemplateColumns: '160px 1fr', rowGap: 8, fontSize: 13 }}>
            <span style={{ fontWeight: 600 }}>App ID</span><span style={{ fontFamily: 'IBM Plex Mono' }}>my.se.ai.fieldcraft</span>
            <span style={{ fontWeight: 600 }}>Version</span><span style={{ fontFamily: 'IBM Plex Mono' }}>0.26.0</span>
            <span style={{ fontWeight: 600 }}>DT Environment</span><span style={{ fontFamily: 'IBM Plex Mono' }}>qof78400.apps.dynatrace.com</span>
          </div>
        </div>

        {/* API ACCESS */}
        <div style={csStyles.sectionLabel}>API ACCESS</div>
        <div style={csStyles.divider('#6F2DA8')}></div>
        <div style={csStyles.card}>
          <div style={csStyles.cardTitle}>DT PLATFORM API TOKEN</div>
          <div style={csStyles.cardDesc}>Used by System Prompt Builder to fetch saved prompts via the Dynatrace Document API.</div>
          <div style={csStyles.fieldRow}>
            <div style={csStyles.pwInput}>•••••••••••••••••••••••••••••••••••••••••••••••</div>
            <span style={csStyles.showLink}>Show</span>
          </div>
        </div>

        {/* ANTHROPIC */}
        <div style={csStyles.sectionLabel}>ANTHROPIC INTEGRATION</div>
        <div style={csStyles.divider('#6F2DA8')}></div>
        <div style={csStyles.card}>
          <div style={csStyles.cardTitle}>ANTHROPIC API CREDENTIALS</div>
          <div style={csStyles.cardDesc}>Used at ingest time to enrich skills with context triggers and dependency analysis. Stored as a dedicated DT document, separate from general settings.</div>
          <div>
            <div style={{ ...csStyles.fieldLabel, marginBottom: 6 }}>API key</div>
            <div style={csStyles.fieldRow}>
              <div style={csStyles.pwInput}>•••••••••••••••••••••••••••••••••••••••••••••</div>
              <span style={csStyles.showLink}>Show</span>
              <span style={csStyles.saveBtn}>Save Key</span>
            </div>
          </div>
          <div>
            <div style={{ ...csStyles.fieldLabel, marginBottom: 6 }}>Model for enrichment</div>
            <div style={csStyles.selectBox}><span>Haiku 4.5 (fast, recommended)</span><span>▾</span></div>
          </div>
          <div style={csStyles.checkboxRow}>
            <span style={csStyles.cbBox}></span>
            <span>Auto-recommend skills in System Prompt</span>
            <span style={{ ...csStyles.helpText, marginLeft: 4 }}>(debounces Tasks section changes — 2s delay)</span>
          </div>
        </div>

        {/* SKILL_WATCHER — NEW SECTION (rainbow lime divider) */}
        <div style={csStyles.sectionLabel}>SKILL_WATCHER</div>
        <div style={csStyles.divider('#BEDF2A')}></div>
        <div style={csStyles.card}>
          <div style={csStyles.cardTitle}>DOWNLOAD SKILL_WATCHER</div>
          <div style={csStyles.cardDesc}>Standalone background tool that watches a directory for SKILL.md files and uploads new ones automatically. No runtime required — just the binary and a config file.</div>
          {[
            { icon: '🐧', bg: '#1f3d12', name: 'skill_watcher',     sub: 'Linux x86-64 standalone binary · Linux' },
            { icon: '🪟', bg: '#0a3b5e', name: 'skill_watcher.exe', sub: 'Windows x86-64 standalone binary · Windows' },
            { icon: '⚙',  bg: '#2c3358', name: 'skill_watcher.toml',sub: 'Configuration file template · Config' },
          ].map((d) => (
            <div key={d.name} style={csStyles.dlCard}>
              <div style={csStyles.dlIcon(d.bg)}>{d.icon}</div>
              <div style={{ flex: 1 }}>
                <div style={csStyles.dlName}>{d.name}</div>
                <div style={csStyles.dlSub}>{d.sub}</div>
              </div>
              <span style={csStyles.greyBtn}>Download</span>
            </div>
          ))}
          <div style={{ ...csStyles.helpText, marginTop: 4 }}>
            Edit <span style={{ fontFamily: 'IBM Plex Mono', color: '#cfd3e6' }}>skill_watcher.toml</span> with your directory and token, then run the binary. See the config file for all options.
          </div>
        </div>

        {/* API REFERENCE */}
        <div style={csStyles.sectionLabel}>API REFERENCE</div>
        <div style={csStyles.divider('#BEDF2A')}></div>
        <div style={csStyles.card}>
          <div style={csStyles.cardTitle}>SKILL SUBMISSION API</div>
          <div style={csStyles.cardDesc}>OpenAPI spec for programmatically submitting SKILL.md files to this app.</div>
          <div style={{ fontSize: 12 }}>
            <span style={{ fontWeight: 700 }}>Base URL:</span> <span style={{ fontFamily: 'IBM Plex Mono' }}>https://qof78400.apps.dynatrace.com</span>
            &nbsp;&nbsp;<span style={{ fontWeight: 700 }}>Auth:</span> <span style={{ color: '#FF8A2A', fontFamily: 'IBM Plex Mono' }}>Api-Token</span>
            &nbsp;&nbsp;<span style={{ fontWeight: 700 }}>Doc type:</span> <span style={{ color: '#FF8A2A', fontFamily: 'IBM Plex Mono' }}>se-ai-fieldcraft-skill</span>
          </div>
          <span style={{ ...csStyles.greyBtn, alignSelf: 'flex-start' }}>Download OpenAPI Spec</span>
          {[
            { m: 'POST',   c: 'methodPost',   path: '/platform/document/v1/documents',           label: 'Submit a skill' },
            { m: 'GET',    c: 'methodGet',    path: '/platform/document/v1/documents',           label: 'List skills' },
            { m: 'GET',    c: 'methodGet',    path: '/platform/document/v1/documents/{id}/content', label: 'Fetch skill content' },
            { m: 'PUT',    c: 'methodPut',    path: '/platform/document/v1/documents/{id}/content', label: 'Update a skill' },
            { m: 'DELETE', c: 'methodDelete', path: '/platform/document/v1/documents/{id}',      label: 'Delete a skill' },
          ].map((e, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: '70px 1fr auto', alignItems: 'center', gap: 14, padding: '6px 0' }}>
              <span style={csStyles[e.c]}>{e.m}</span>
              <span style={csStyles.endpointPath}>{e.path}</span>
              <span style={csStyles.endpointLabel}>{e.label} ▾</span>
            </div>
          ))}
          <div style={{ background: 'transparent', fontFamily: 'IBM Plex Mono', fontSize: 12, color: '#cfd3e6', whiteSpace: 'pre', overflowX: 'auto', padding: '12px 0', borderTop: '1px solid #1e2542' }}>
{`# Step 1: Build a skill JSON file (skill.json)
# See schema below for all required fields.
curl -X POST "https://qof78400.apps.dynatrace.com/platform/document/v1/documents" \\
  -H "Authorization: Api-Token <your-platform-token>" \\
  -F 'metadata={"name":"my-skill","type":"se-ai-fieldcraft-skill","description":"Short description"}'
  -F 'content=@skill.json;type=application/json'`}
          </div>
          <div style={{ width: '40%', height: 6, background: '#2c3358', borderRadius: 3, marginTop: 2 }}></div>
          <div style={{ marginTop: 6, fontSize: 13, color: '#3FA9FF', fontWeight: 600 }}>▸ Skill JSON Schema</div>
        </div>

        {/* UPLOAD DEFAULTS */}
        <div style={csStyles.sectionLabel}>UPLOAD DEFAULTS</div>
        <div style={csStyles.divider('#1496FF')}></div>
        <div style={csStyles.card}>
          <div style={csStyles.cardTitle}>DEFAULT SKILL SOURCE</div>
          <div style={csStyles.cardDesc}>Pre-selects the source category when uploading new skills.</div>
          <div style={csStyles.selectBox}><span>Github CoPilot</span><span>▾</span></div>
        </div>

        {/* SOURCE CATEGORIES */}
        <div style={csStyles.sectionLabel}>SOURCE CATEGORIES</div>
        <div style={csStyles.divider('#1496FF')}></div>
        <div style={csStyles.card}>
          <div style={csStyles.cardTitle}>MANAGE UPLOAD SOURCES</div>
          <div style={csStyles.cardDesc}>Add or remove categories shown in the upload dropdown. Built-in sources cannot be removed.</div>
          {[
            { name: 'Claude Code',           path: 'C:\\Users\\josh.wood\\.claude\\skills', builtin: true  },
            { name: 'Claude Chat',           path: 'C:\\Users\\josh.wood\\.claude\\skills', builtin: true  },
            { name: 'Claude Cowork',         path: 'C:\\Users\\josh.wood\\.claude\\skills', builtin: true  },
            { name: 'Claude Code (Personal)',path: 'Skills path (e.g. ~/claude/skills/claude-code)', builtin: false, placeholder: true },
            { name: 'Github CoPilot',        path: 'C:\\Users\\josh.wood\\.agents\\skills', builtin: false },
            { name: 'Other',                 path: 'Skills path (e.g. ~/claude/skills/claude-code)', builtin: false, placeholder: true },
          ].map((s) => (
            <div key={s.name} style={csStyles.srcRow}>
              <div>
                <div style={csStyles.srcName}>{s.name}</div>
                <div style={{ ...csStyles.srcPath, color: s.placeholder ? '#535B72' : '#7a82a0' }}>{s.path}</div>
              </div>
              {s.builtin ? <span style={csStyles.builtinTag}>BUILT-IN</span> : <span style={csStyles.removeBtn}>Remove</span>}
            </div>
          ))}
          <div style={{ marginTop: 14, fontWeight: 600, fontSize: 13 }}>Add a source category</div>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginTop: 6 }}>
            <div style={csStyles.inputBox}>e.g. MCP Plugin</div>
            <span style={csStyles.greyBtn}>Add</span>
          </div>
        </div>

        {/* SKILL CATEGORIES — partial */}
        <div style={csStyles.sectionLabel}>SKILL CATEGORIES</div>
        <div style={csStyles.divider('#6F2DA8')}></div>
        <div style={csStyles.card}>
          <div style={csStyles.cardTitle}>MANAGE CATEGORIES</div>
          <div style={csStyles.cardDesc}>Rename a category to update all skills assigned to it.</div>
          {[
            ['Observability', 43], ['AI/ML', 4], ['Deployment', 3], ['DevOps', 3],
            ['Presentation', 1], ['Security', 1], ['Documentation', 1], ['UI / Frontend', 1],
            ['General', 0], ['AWS', 0], ['Azure', 0], ['GCP', 0],
          ].map(([n, c]) => (
            <div key={n} style={csStyles.listRow}>
              <span style={csStyles.catName}>{n}</span>
              <span style={csStyles.catCount}>{c} {c === 1 ? 'skill' : 'skills'}</span>
              <span style={csStyles.renameLink}>Rename</span>
            </div>
          ))}
          <div style={{ marginTop: 14, fontWeight: 600, fontSize: 13 }}>Add a skill category</div>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginTop: 6 }}>
            <div style={csStyles.inputBox}>e.g. Scripting</div>
            <span style={csStyles.greyBtn}>Add</span>
          </div>
        </div>

        {/* DOCUMENT VISIBILITY */}
        <div style={csStyles.sectionLabel}>DOCUMENT VISIBILITY</div>
        <div style={csStyles.divider('#73BE28')}></div>
        <div style={csStyles.card}>
          <div style={csStyles.cardTitle}>PUBLIC / PRIVATE</div>
          <div style={csStyles.cardDesc}>Controls whether skills and prompts are visible to all users in this Dynatrace tenant or only to you. Applies to new uploads; use the buttons below to bulk-update existing documents.</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <span style={csStyles.fieldLabel}>Default visibility</span>
            <span style={{ background: '#2c3358', border: '1px solid #3a4170', padding: '8px 14px', borderRadius: 4, fontSize: 12, color: '#fff' }}>🔒 Private</span>
            <span style={{ color: '#3FA9FF', fontSize: 12, fontWeight: 600 }}>🌐 Public</span>
            <span style={csStyles.helpText}>New skills will only be readable by your account.</span>
          </div>
          <div style={{ display: 'flex', gap: 32, fontSize: 13, marginTop: 4 }}>
            <span style={{ fontWeight: 700 }}>Make all <span style={{ color: '#3FA9FF', fontWeight: 600 }}>🌐 Public</span></span>
            <span style={{ fontWeight: 700 }}>Make all <span style={{ color: '#3FA9FF', fontWeight: 600 }}>🔒 Private</span></span>
          </div>
        </div>

        {/* SKILL PLATFORMS */}
        <div style={csStyles.sectionLabel}>SKILL PLATFORMS</div>
        <div style={csStyles.divider('#BEDF2A')}></div>
        <div style={csStyles.card}>
          <div style={csStyles.cardTitle}>MANAGE PLATFORMS</div>
          <div style={csStyles.cardDesc}>Platforms are the second taxonomy dimension (e.g. AWS, Kubernetes, Java). Applied per skill alongside Domain.</div>
          <div style={{ fontSize: 13, color: '#9aa3c1' }}>No platforms defined yet.</div>
          <div style={{ marginTop: 4, fontWeight: 600, fontSize: 13 }}>Add a platform</div>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginTop: 6 }}>
            <div style={csStyles.inputBox}>e.g. AWS, Kubernetes, Java</div>
            <span style={csStyles.greyBtn}>Add</span>
          </div>
        </div>

        {/* TOPOLOGY */}
        <div style={csStyles.sectionLabel}>TOPOLOGY</div>
        <div style={csStyles.divider('#1496FF')}></div>
        <div style={csStyles.card}>
          <div style={csStyles.cardTitle}>GRAPH SETTINGS</div>
          <div style={csStyles.cardDesc}>Controls the Topology page behavior: PMI threshold, cluster detection, and auto-recompute cadence.</div>
          {[
            ['PMI threshold default', '0.40', 0.4],
            ['Graph traversal depth', '2 hops', 0.33],
            ['Auto-recompute every N saves', '5', 0.2],
          ].map(([label, val, pct]) => (
            <div key={label} style={{ display: 'grid', gridTemplateColumns: '220px 1fr 80px', alignItems: 'center', gap: 12, fontSize: 13 }}>
              <span style={{ fontWeight: 600 }}>{label}</span>
              <div style={{ height: 4, background: '#2c3358', borderRadius: 2, position: 'relative' }}>
                <div style={{ height: '100%', width: `${pct * 100}%`, background: '#3FA9FF', borderRadius: 2 }}></div>
                <span style={{ position: 'absolute', left: `calc(${pct * 100}% - 7px)`, top: -6, width: 14, height: 14, borderRadius: '50%', background: '#3FA9FF', border: '2px solid #0E1224' }}></span>
              </div>
              <span style={{ fontFamily: 'IBM Plex Mono', textAlign: 'right' }}>{val}</span>
            </div>
          ))}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
            <span style={{ width: 14, height: 14, background: '#3FA9FF', borderRadius: 2, display: 'grid', placeItems: 'center', color: '#fff', fontSize: 10 }}>✓</span>
            <span style={{ fontSize: 13 }}>Show isolated nodes (skills with no edges above threshold)</span>
          </div>
        </div>

        {/* The lone Save button at the very bottom */}
        <div style={{ marginTop: 30 }}>
          <span style={csStyles.greyBtn}>Save Settings</span>
        </div>
      </div>
    </div>
  );
}

window.CurrentSettingsMockup = CurrentSettingsMockup;
