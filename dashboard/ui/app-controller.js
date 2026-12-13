// VERIDIAN — Central state store, live refit parity check & event controller.
((R) => {
'use strict';
const appEl = document.getElementById('app'), snap = globalThis.__RADAR_SNAPSHOT__, mf = globalThis.__RADAR_MANIFEST__ || {};
if (!appEl || !snap || !R.buildRadarModel) return;

const DEF = { tier: 'all', verdict: 'all', sector: 'all', chain: 'all', sort: 'rank', query: '', page: 1, expanded: '' };
const st = { tab: 'board', ...DEF, detailSlug: 'opentrade', ledgerBucket: 'live', ledgerPage: 1, config: { deposit: 1e4, poolShare: 0.075, weeks: 12, targetHourly: 25 } };
let model = R.buildRadarModel(snap, st.config);
const ok = Boolean(mf.checksum && mf.checksum === model.checksum);
const openFrontier = (p) => {
  st.tier = p?.get('tier') || 'early'; st.verdict = p?.get('verdict') || 'actionable'; st.sort = p?.get('sort') || 'hourly'; st.page = 1;
  st.expanded = p?.get('expand') || R.UI.filterAndSortRows(model, st)[0]?.slug || '';
};

function applyHash() {
  const p = new URLSearchParams((location.hash || '').replace(/^#/, '')), tab = p.get('tab');
  if (['board', 'detail', 'frontier', 'evidence'].includes(tab)) st.tab = tab;
  if (tab === 'frontier') openFrontier(p);
  if (p.get('slug')) st.detailSlug = p.get('slug');
}

function renderApp() {
  const saved = R.Feel.captureFocusState(), { UI, Fmt } = R;
  const body = st.tab === 'detail' ? UI.renderDetailView(model, st) : st.tab === 'evidence' ? UI.renderEvidenceView(model, st) : UI.renderBoardView(model, st, st.tab === 'frontier');
  appEl.innerHTML = Fmt.renderMasthead(model, st, ok) + `<main class="page">${body}<footer class="foot">VERIDIAN · Empirical claims from DefiLlama (${model.as_of}), never guarantees · / search · Esc board.</footer></main>`;
  R.Feel.restoreFocusState(saved);
}

const actions = {
  open: (v, e) => { e.stopPropagation(); st.detailSlug = v; st.tab = 'detail'; },
  tab: (v) => { st.tab = v; if (v === 'frontier') openFrontier(); else if (v === 'board') Object.assign(st, DEF); },
  tier: (v) => { st.tier = v; st.page = 1; st.expanded = ''; },
  expand: (v) => { st.expanded = st.expanded === v ? '' : v; },
  page: (v) => { st.page = Math.max(1, +v || 1); st.expanded = ''; },
  lbucket: (v) => { st.ledgerBucket = v; st.ledgerPage = 1; },
  lpage: (v) => { st.ledgerPage = Math.max(1, +v || 1); },
  csv: () => {
    const cols = 'rank slug name tier category tvl_usd change_7d if_live_usd readiness_24m implied_value_usd'.split(' ');
    R.Feel.triggerTextDownload('veridian-board.csv', [cols.join(','), ...R.UI.filterAndSortRows(model, st).map((r) => cols.map((c) => JSON.stringify(r[c] ?? '')).join(','))].join('\n'));
  },
};

appEl.addEventListener('click', (e) => { const t = e.target.closest('[data-act]'); if (!t) return; actions[t.dataset.act]?.(t.dataset.val, e); if (t.dataset.act !== 'csv') renderApp(); });
appEl.addEventListener('change', (e) => {
  const { cfg: ck, flt: fk } = e.target.dataset;
  if (ck) { st.config[ck] = +e.target.value; model = R.buildRadarModel(snap, st.config); renderApp(); }
  else if (fk) { st[fk] = e.target.value; if (fk !== 'detailSlug') { st.page = 1; st.expanded = ''; } renderApp(); }
});
appEl.addEventListener('input', (e) => { if (e.target.id === 'radar-search') { st.query = e.target.value; st.page = 1; renderApp(); } });

addEventListener('hashchange', () => { applyHash(); renderApp(); });
R.Feel.bindKeyboardShortcuts(() => { if (st.tab !== 'board') { st.tab = 'board'; renderApp(); } });
applyHash();
renderApp();
})(globalThis.VeridianRadar ||= {});
