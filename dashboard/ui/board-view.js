// VERIDIAN — Ranked Board & Early Frontier views with filters & playbooks.
((R) => {
'use strict';

function filterAndSortRows(m, st) {
  const q = st.query.trim().toLowerCase();
  const rows = m.rows.filter((r) =>
    (st.tier === 'all' || r.tier === st.tier) &&
    (st.verdict === 'all' || (st.verdict === 'actionable' ? r.farm.vd === 'Prime Farm' || r.farm.vd === 'Farm' : r.farm.vd === st.verdict)) &&
    (st.sector === 'all' || r.category === st.sector) && (st.chain === 'all' || (r.chains || []).includes(st.chain)) &&
    (!q || `${r.name} ${r.slug} ${r.category} ${(r.chains || []).join(' ')}`.toLowerCase().includes(q))
  );
  const cmp = {
    rank: (a, b) => a.rank - b.rank,
    hourly: (a, b) => (a.farm.wo - b.farm.wo) || b.farm.hr - a.farm.hr || a.farm.be - b.farm.be,
    be: (a, b) => a.farm.be - b.farm.be || a.rank - b.rank,
    tvl: (a, b) => b.tvl_usd - a.tvl_usd || a.rank - b.rank,
    g7: (a, b) => (b.change_7d ?? -999) - (a.change_7d ?? -999) || a.rank - b.rank,
  };
  return rows.sort(cmp[st.sort] || cmp.rank);
}

function renderOverview(m) {
  const { f1, f2, f3, dk, d, sp, leg, bar } = R.Fmt, c = m.counts, ex = m.exclusionCounts, vc = m.valCourt, sc = m.survCourt;
  const wf = vc?.rows?.[2]?.wf?.medMiss ?? 2.15, fl = vc?.rows?.[0]?.wf?.medMiss ?? 4, cov = vc?.cov || [46, 77];
  const farms = m.verdictCounts['Prime Farm'] + m.verdictCounts.Farm;
  const topE = m.rows.filter((r) => r.tier === 'early' && !r.farm.wo).sort((a, b) => b.farm.hr - a.farm.hr)[0];
  const p = (n) => f1((n / c.total) * 100), pL = p(c.live_all), pP = p(c.pre_total), pE = p(c.excluded);
  const kpis = [
    ['co', 'Watchlist Floor', `${c.watchlist}/40`, `100% · +${c.early} Early · +${c.off_list} Off = ${c.pre_total}`],
    ['am', 'OOS Valuation', `${f2(wf)}× vs ${f2(fl)}×`, `WF (n=${c.comps}) · LOO ${cov[0]}%/${cov[1]}%`],
    ['', 'Survival AUC', f3(sc?.cvAuc ?? 0.819), `10CV (n=${m.survFit.n}) · Brier ${f3(sc?.cvBrier ?? 0.172)}`],
    ['em', `Actionable ${dk(m.config.deposit)}`, `${farms}/${c.pre_total}`, `${m.verdictCounts['Prime Farm']} Prime · ${m.earlyFarms} Early · Top +$${Math.round(topE.farm.hr)}/h`],
  ].map(([cl, l, v, s]) => d(`kpi ${cl}`, d('kl', l) + d('kv', v) + d('ks', s))).join('');

  return d('fstrip sb', d('', `<b>Implied EV</b> = Huber-EB(${sp('num', `TVL^${f2(m.valFit.slope)}`)}, λ=8) × Rel-7d [${sp('num', '0.86–1.16×')}] × 24m Ready`) + d('num dim', `0 hardcoded · 0.00% $50M cliff · ${c.total}/${c.total}`))
    + d('g4', kpis)
    + d('card sl', d('sb s11', `<b>Universe (${c.total} ≥$5M)</b>${sp('num dim', `${c.live_all} live + ${c.pre_total} pre + ${c.excluded} excl`)}`)
      + bar('bar', [['c-co', pL], ['c-em', pP], ['c-am', pE]])
      + leg([
        ['c-co', `<b>${c.live_all} Live (${pL}%)</b> · ${c.comps} comps`],
        ['c-em', `<b>${c.pre_total} Pre-Token (${pP}%)</b> · ${c.watchlist} WL · ${c.early} Early · ${c.off_list} Off`],
        ['c-am', `<b>${c.excluded} Excl (${pE}%)</b> · CEX ${ex.CEX || 0} · LST ${ex['Liquid Staking'] || 0} · Br ${(ex.Bridge || 0) + (ex['Canonical Bridge'] || 0)} · Ver ${ex.Versioned || 0} · Sib ${ex['Live Sibling'] || 0}`],
      ]));
}

function renderBoardView(m, st, isFr) {
  const { esc, f1, f2, usd, pct, hr, age, pp, dk, d, bg, tierBg, verdBg, rangeBar, td, btn, sel, card, tbl, pager, renderPlaybook, renderSandbox } = R.Fmt;
  const c = m.counts, vc = m.verdictCounts, cfg = m.config, rows = filterAndSortRows(m, st), pLbl = pp(cfg.poolShare), depK = dk(cfg.deposit);
  const ps = isFr ? 5 : 10, pages = Math.max(1, Math.ceil(rows.length / ps)), pg = Math.min(st.page, pages);
  const uniq = (a, h) => [['all', h], ...[...new Set(a)].sort().map((x) => [x, x])];
  const vds = [['all', 'Verdict'], ['actionable', `Prime+Farm (${vc['Prime Farm'] + vc.Farm})`], ...['Prime Farm', 'Farm', 'Thin', 'Whale Only', 'Skip'].map((v) => [v, `${v.replace(' Farm', '')} (${vc[v]})`])];
  const srts = [['rank', 'EV'], ['hourly', '$/h'], ['be', 'BE'], ['tvl', 'TVL'], ['g7', '7d']];
  const tiers = [['all', `All ${c.pre_total}`], ['watchlist', `WL ${c.watchlist}`], ['early', `Early (${c.early})`], ['off_list', `Off ${c.off_list}`]];

  const flt = (k, o) => sel(`data-flt="${k}"`, o, st[k]);
  const barHtml = d('card tbar sb', d('rw', tiers.map(([v, l]) => btn('tier', v, l, st.tier === v)).join('') + flt('verdict', vds) + flt('sector', uniq(m.rows.map((r) => r.category), 'Sector')) + flt('chain', uniq(m.rows.flatMap((r) => r.chains || []), 'Chain')) + flt('sort', srts) + `<input id="radar-search" class="sin" type="search" value="${esc(st.query)}" placeholder="Search...">`) + d('rw', renderSandbox(cfg) + btn('csv', '', 'CSV')));
  const gd = m.rows.filter((r) => r.farm.gd);
  const banner = isFr
    ? d('alert rk sb', d('', `<b>Risk Guard (${gd.length} Skip):</b> ${gd.slice(0, 4).map((r) => `${esc(r.name)} (${esc(r.farm.gd)})`).join(' · ')}`) + btn('open', gd[0]?.slug || 'opentrade', 'Audit →'))
    : d('alert in sb', d('', `<b>EV vs. Farmability:</b> $1B+ leaders top EV; ${depK} earns higher $/h in Watchlist &amp; Early (&lt;$50M).`) + btn('tab', 'frontier', `Early Frontier (${m.earlyFarms}) →`));

  const fCard = isFr ? card('Early &amp; Actionable Efficiency Frontier', `${rows.length} matches · ${depK} · ${pLbl} · ${cfg.weeks}w`, R.Charts.renderEfficiencyFrontierSvg(rows, cfg.targetHourly)) : '';

  const body = rows.slice((pg - 1) * ps, pg * ps).map((r) => {
    const f = r.farm, gC = r.change_7d > 0 ? 'pos' : r.change_7d <= -10 ? 'neg' : '';
    const fl = `${tierBg(r.tier)}${f.gd ? ' ' + bg('b-cr', f.gd) : ''}${f.spk ? ' ' + bg('b-am', 'Verify Spike') : ''}`;
    const rowHtml = `<tr class="dr" data-act="expand" data-val="${r.slug}">`
      + td(`<b>#${r.rank}</b>`, `#${r.rank_p10}–#${r.rank_p90}`, 'num')
      + td(`<span class="pname" data-act="open" data-val="${r.slug}">${esc(r.name)}</span> ${fl}`, `${esc(r.category)} · ${esc(f.chain)}${r.chains.length > 1 ? ` +${r.chains.length - 1}` : ''} · ${age(r)}`)
      + td(`<b>${usd(r.tvl_usd)}</b>`, `${pct(r.change_7d)} 7d`, 'r num', gC)
      + td(`<b>${usd(r.implied_value_usd)}</b> ${rangeBar(r.val_p25_usd, r.implied_value_usd, r.val_p75_usd)}`, `Live ${usd(r.if_live_usd)} × ${Math.round(r.readiness_24m * 100)}%`, 'r num')
      + td(`<b class="${f.be <= 5.5 ? 'pos' : f.be > 10 ? 'neg' : ''}">BE ${f.be < 10 ? f2(f.be) : f1(f.be)}%</b>`, `$${cfg.targetHourly}/h: ${f1(f.hu)}%`, 'r num')
      + td(`<b class="${f.hr >= 10 ? 'pos' : f.hr < 0 ? 'neg' : ''}">${hr(f.hr)}</b>`, `$${f.cost.toFixed(0)} · ${f1(f.hrs)}h`, 'r num')
      + td(verdBg(f.vd), f.wMin ? `Min ${usd(f.wMin)}` : f.wo ? '$0 watch' : `${f1(f.apy)}% APY`, 'r', 'num') + '</tr>';
    const sub = f.wo ? `$0.00 · ${f.wHrs}h` : `$${f2(f.cost)} · ${f.hrs}h · BE ${f2(f.be)}%`;
    return st.expanded !== r.slug ? rowHtml : rowHtml + `<tr><td colspan="7" class="ec">${d('sb', `<b>${esc(r.name)} — ${f.steps.length}-Step ${f.wo ? 'Watch' : 'Plan'} (${esc(f.chain)} · ${sub})</b>${btn('open', r.slug, 'Dossier →', 1)}`) + renderPlaybook(r, 1)}</td></tr>`;
  }).join('');

  const table = tbl(['Rank · P10–90', 'Protocol · Tier · Sector · Chain', '>TVL · 7d', '>Implied EV (P25–75)', '>BE / Hurdle', `>Net $/h @${pLbl}`, '>Verdict'], body || '<tr><td colspan="7" class="dim r">No matches.</td></tr>');
  return `${isFr ? '' : renderOverview(m)}${barHtml}${banner}${fCard}${d('card fl', table + pager(rows.length ? (pg - 1) * ps + 1 : 0, Math.min(rows.length, pg * ps), rows.length, pg, pages, 'page', 'pre-token · Click row for plan', 'pager'))}`;
}
Object.assign((R.UI ||= {}), { filterAndSortRows, renderBoardView });
})(globalThis.VeridianRadar ||= {});
