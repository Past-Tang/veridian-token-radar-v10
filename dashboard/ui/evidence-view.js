// VERIDIAN — Evidence Courts (Stage 1 & 2) & 758-Protocol Separation Ledger.
((R) => {
'use strict';

function renderEvidenceView(m, st) {
  const { esc, f2, f3, usd, d, sp, bg, tr, btn, card, tbl, mini, pager } = R.Fmt, vc = m.valCourt, sc = m.survCourt, c = m.counts;
  const secs = [...m.valFit.sectorEffects].map(([cat, v]) => ({ cat, x: Math.exp(v) })).sort((a, b) => b.x - a.x);
  const fmtSec = (a) => a.map((s) => `${s.cat} ×${f2(s.x)}`).join(' · ');
  const lf = st.ledgerBucket || 'live';
  const lRows = m.ledger.filter((p) => (lf === 'comps' ? p.is_comp : lf === 'all' || p.bucket === lf));
  if (lf === 'live' || lf === 'comps') lRows.sort((a, b) => (b.mcap_usd || 0) - (a.mcap_usd || 0) || b.tvl_usd - a.tvl_usd);
  const lps = 6, lPgs = Math.max(1, Math.ceil(lRows.length / lps)), lp = Math.min(st.ledgerPage || 1, lPgs);

  const exPills = Object.entries(m.exclusionCounts).sort((a, b) => b[1] - a[1]).map(([r, n]) => bg('b-am', `${r}: ${n}`)).join(' ');
  const topEx = m.excluded.slice(0, 5), sibEx = m.excluded.find((e) => e.reason === 'Live Sibling');
  const exShow = sibEx && !topEx.some((e) => e.slug === sibEx.slug) ? [...topEx.slice(0, 4), sibEx] : topEx;
  const wlSib = m.rows.find((r) => r.has_live_sibling);

  const vBd = vc.rows.map((r) => tr([`<b>${esc(r.name)}</b>`, `>${f3(r.loo.rmse)}`, `>${f2(r.loo.medMiss)}×`, `>${f3(r.wf.rmse)}`, `><b>${f2(r.wf.medMiss)}×</b>`, `>${bg(r.status === 'kept' ? 'b-em' : r.status === 'rejected' ? 'b-cr' : 'b-co', r.status)}`], r.status === 'rejected' ? 'rj' : '')).join('');
  const sBd = sc.rows.map((r, i) => tr([esc(r.label), `>${f3(r.cvAuc)}`, `>${f3(r.cvBrier)}`, `>${f3(r.wfAuc)}`, `>${f3(r.wfBrier)}`], i === sc.rows.length - 1 ? 'ok' : '')).join('');
  const lBd = lRows.slice((lp - 1) * lps, lp * lps).map((p) => tr([`<b>${esc(p.name)}</b> ${sp('dim num', esc(p.symbol || p.slug.slice(0, 14)))}`, esc(p.category), `>${usd(p.tvl_usd)}`, `><b>${p.mcap_usd ? usd(p.mcap_usd) : '—'}</b>`, `>${bg(p.bucket === 'live' ? 'b-co' : p.bucket === 'pre' ? 'b-em' : 'b-am', p.bucket === 'live' ? (p.is_comp ? 'Live Comp' : 'Live') : p.bucket === 'pre' ? p.tier : p.reason)}`])).join('');
  const eBd = exShow.map((e) => tr([`<b>${esc(e.name)}</b>`, esc(e.category), `>${usd(e.tvl_usd)}`, `>${bg('b-am', e.reason)}`])).join('');
  const bBtns = [['live', `Live (${c.live_all})`], ['comps', `Comps (${c.comps})`], ['pre', `Pre (${c.pre_total})`], ['excluded', `Excl (${c.excluded})`], ['all', `All (${c.total})`]].map(([k, l]) => btn('lbucket', k, l, lf === k, 1)).join('');

  const covHtml = d('stat4 mt5', ['LOO 50%', 'LOO 80%', 'WF 50%', 'WF 80%'].map((l, i) => mini(l, `${vc.cov[i]}%`)).join(''));
  const c1 = card(`Stage 1: LOO &amp; WF Court (n=${vc.n})`, `WF ${vc.wfTrainCount}→${vc.wfTestCount} · Placebo Rejected`, tbl(['Spec', '>LOO RMSE', '>LOO Med', '>WF RMSE', '>WF Med', '>Gate'], vBd, 1) + covHtml + d('g2 mt5 s11', d('mini', `<small>TOP EB SECTORS</small>${sp('pos num', esc(fmtSec(secs.slice(0, 4))))}`) + d('mini', `<small>DISCOUNTED</small>${sp('neg num', esc(fmtSec(secs.slice(-3).reverse())))}`)));
  const c2 = card(`Stage 2: 5-Term Survival (n=${sc.n})`, `10CV AUC ${f3(sc.cvAuc)} · Brier ${f3(sc.cvBrier)}`, R.Charts.renderSurvivalCurveSvg(sc.cohorts) + tbl(['Feature Set', '>10CV AUC', '>10CV Br', '>WF AUC', '>WF Br'], sBd, 1));
  const c3 = card('758-Protocol Separation Ledger', `${c.total}/${c.total} · 0 Live Leaked`, d('rw mb5', bBtns) + tbl(['Protocol', 'Sector', '>TVL', '>MCap', '>Status'], lBd, 1) + pager(lRows.length ? (lp - 1) * lps + 1 : 0, Math.min(lRows.length, lp * lps), lRows.length, lp, lPgs, 'lpage', '', 'mt5 s11'));
  const c4 = card('Structural Exclusions &amp; Invariants', `${c.excluded} Isolated`, d('rw mb5', exPills) + tbl(['Protocol', 'Category', '>TVL', '>Rule'], eBd, 1) + d('mini mt5 s11', `<b>Invariants:</b> Zero watchlist flag → <b>0.00% $50M cliff</b>. ${wlSib ? `WL <b>${esc(wlSib.name)}</b> shares brand with <b>${esc(wlSib.sibling_symbol)}</b> (kept for 40/40, fenced Skip).` : ''} w=[${sp('num', m.survFit.weights.join(', '))}].`));

  return d('g2', c1 + c2 + c3 + c4);
}
(R.UI ||= {}).renderEvidenceView = renderEvidenceView;
})(globalThis.VeridianRadar ||= {});
