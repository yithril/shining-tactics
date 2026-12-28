const SWATCHES = [
  { name: '--bg', hex: '#0c1220', role: 'App canvas' },
  { name: '--panel', hex: '#141c2f', role: 'Primary panel' },
  { name: '--surface', hex: '#1b2540', role: 'Hover / elevated' },
  { name: '--cobalt', hex: '#1d3c8a', role: 'SF dialog fill' },
  { name: '--accent', hex: '#4e8dff', role: 'Primary action' },
  { name: '--gold', hex: '#f5cc58', role: 'Highlight / Ship' },
  { name: '--cyan', hex: '#7af0ff', role: 'IDs & Magic' },
  { name: '--crimson', hex: '#e04658', role: 'Enemy / Danger' },
  { name: '--success', hex: '#46d978', role: 'Ready / Verified' },
];

export function UiStyleKitView() {
  return (
    <main style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 920, margin: '0 auto' }}>
      <section className="wb-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <strong style={{ fontSize: 16 }}>Official UI Stylesheet · Tokens</strong>
          <span className="wb-chip-id">src/styles/ui-kit.css</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 10 }}>
          {SWATCHES.map((s) => (
            <div key={s.name} className="wb-subcard" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 6,
                  background: s.hex,
                  border: '1px solid var(--border-strong)',
                  flexShrink: 0,
                }}
              />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700 }}>{s.name}</div>
                <div style={{ fontSize: 10, color: 'var(--muted)' }}>
                  {s.hex} · {s.role}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="wb-panel" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong style={{ fontSize: 14, color: 'var(--gold)' }}>Buttons &amp; Badges</strong>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="wb-btn">Default</button>
            <button className="wb-btn wb-btn-primary">Primary</button>
            <button className="wb-btn wb-btn-gold">Gold Action</button>
            <button className="wb-btn wb-btn-success">Promote</button>
            <button className="wb-btn wb-btn-danger">Discard</button>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="wb-badge wb-badge-ready">READY</span>
            <span className="wb-badge wb-badge-draft">DRAFT</span>
            <span className="wb-badge wb-badge-error">ERROR</span>
            <span className="wb-chip-id">mapId: oakhaven_town</span>
            <span className="wb-chip-id">skillId: frost_bolt</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong style={{ fontSize: 14, color: 'var(--gold)' }}>Form Controls</strong>
          <label className="wb-label">
            Entity ID (snake_case)
            <input className="wb-input" defaultValue="ch1_frozen_bridge" />
          </label>
          <label className="wb-label">
            Portal Destination
            <select className="wb-select" defaultValue="oakhaven_hq">
              <option value="oakhaven_town">oakhaven_town</option>
              <option value="oakhaven_hq">oakhaven_hq</option>
              <option value="ch1_frozen_bridge">ch1_frozen_bridge</option>
            </select>
          </label>
        </div>
      </section>

      <section className="wb-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <strong style={{ fontSize: 14, color: 'var(--gold)' }}>Classic Shining Force Beveled Dialogue Preview</strong>
        <div className="wb-retro-box" style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 4,
              border: '2px solid var(--gold)',
              background: '#101d42',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              fontSize: 22,
            }}
          >
            🛡️
          </div>
          <div style={{ flex: 1, fontSize: 13, lineHeight: 1.55 }}>
            <div style={{ color: 'var(--gold)', fontWeight: 700, marginBottom: 4 }}>KAEL · KNIGHT</div>
            <div>Every map, character, skill, and portal shares one strict ID and one visual contract.</div>
          </div>
        </div>
      </section>
    </main>
  );
}
