// VERIDIAN — Protocol Dossier: hero, waterfall, comps scatter, 2D matrix & playbook.
((R) => {
'use strict';

function renderCounterfactuals(row, m) {
  const { esc, f1, f2, usd, d, sp } = R.Fmt;
  return d('cfgrid', m.computeCounterfactuals(row).map((cf) => {
    const w = f1(Math.max(8, Math.min(100, cf.ratio * 58)));
    const cl = cf.ratio > 1.005 ? 'c-em' : cf.ratio < 0.995 ? 'c-cr' : 'c-co';
    const tc = cf.ratio > 1.005 ? 'pos' : cf.ratio < 0.995 ? 'neg' : '';
    return d('cfrow', `<span>${esc(cf.label)}</span>${d('cftrk', `<div class="cffill ${cl}" style="width:${w}%"></div>`)}${sp(`r num ${tc}`, `<b>${usd(cf.impliedUsd)}</b> (${f2(cf.ratio)}×)`)}`);
  }).join(''));
}

function renderMatrix(row, m) {
  const { hr, sgn, pp, dk, d } = R.Fmt, mat = m.getMatrix(row), curD = m.config.deposit, curP = m.config.poolShare;
  const hd = mat.pools.map((p) => `<th>${p ? pp(p) : '0% Loss'}</th>`).join('');
  const bd = mat.grid.map((line, i) => {
    const dep = mat.deposits[i];
    return `<tr><th class="num">${dk(dep)}${dep === curD ? ' •' : ''}</th>${line.map((c, j) => {
      const p = mat.pools[j], on = dep === curD && Math.abs(p - curP) < 1e-4;
      return `<td class="${c.net >= 0 ? 'mp' : 'mn'}${on ? ' ma' : ''} num">${d('', sgn(c.net))}<small>${p ? hr(c.hr) : '0% drop'}</small></td>`;
    }).join('')}</tr>`;
  }).join('');
  return `<table class="mtbl"><thead><tr><th>Dep \\ Pool</th>${hd}</tr></thead><tbody>${bd}</tbody></table>`;
}

function renderDetailView(m, st) {
  const { esc, f1, f2, f3, usd, pct, hr, age, sgn, pp, d, sp, tierBg, verdBg, tr, btn, sel, card, tbl, mini, leg, bar, renderPlaybook, renderSandbox } = R.Fmt;
  const { renderValuationWaterfallSvg, renderCompsScatterSvg } = R.Charts;
  const row = m.rows.find((r) => r.slug === st.detailSlug) || m.rows.find((r) => r.slug === 'opentrade') || m.rows[0];
  const f = row.farm, cfg = m.config, pLbl = pp(cfg.poolShare);
  const picker = sel('data-flt="detailSlug"', m.rows.map((r) => [r.slug, `#${r.rank} ${r.name} (${usd(r.implied_value_usd)})`]), row.slug);
  const tot = Math.max(1, f.gas + f.slip + f.carry + Math.max(0, f.net)), p = (v) => f1((v / tot) * 100);
  const pBody = m.getNearestComps(row).map((x) => tr([`<b>${esc(x.name)}</b> ${sp('dim num', esc(x.symbol))}`, esc(x.category), `>${usd(x.tvl_usd)}`, `><b>${usd(x.mcap_usd)}</b>`, `>${usd(x.loo_pred_usd)} ${sp('dim', `(${f2(x.miss_ratio)}×)`)}`])).join('');

  const boxes = [
    ['Implied EV', usd(row.implied_value_usd), `P25–75 ${usd(row.val_p25_usd)}–${usd(row.val_p75_usd)}`],
    ['If-Live · 24m', usd(row.if_live_usd), `Ready ${Math.round(row.readiness_24m * 100)}% (${Math.round(row.sv.cdfNow * 100)}→${Math.round(row.sv.cdfFwd * 100)}%)`],
    [`BE / $${cfg.targetHourly}h`, `${f2(f.be)}% / ${f1(f.hu)}%`, `${f3(f.bps)} bps`],
    [`Net @${pLbl}`, hr(f.hr), `${sgn(f.net, 1)} · -$${f2(f.cost)}`, f.hr >= 0 ? '#6ee7b7' : '#fca5a5'],
  ].map(([sm, big, s, col]) => d('hbox', `<small>${sm}</small><b${col ? ` style="color:${col}"` : ''}>${big}</b><span>${s}</span>`)).join('');

  const c1 = card('6-Stage Valuation Waterfall &amp; Counterfactuals', `${usd(row.val.anchorUsd)} → ${usd(row.if_live_usd)} × ${f2(row.readiness_24m)}`, renderValuationWaterfallSvg(row, usd) + renderCounterfactuals(row, m));
  const c2 = card('92-Comp Huber Regression &amp; Nearest LOO Peers', `β₁ = ${f3(m.valFit.slope)} · ${esc(row.category)}`, renderCompsScatterSvg(row, m, usd) + tbl(['Live Comp', 'Sector', '>TVL', '>MCap', '>LOO (Miss)'], pBody, 1));
  const c3 = card('Farm Economics &amp; 2D Pool Matrix', `${pLbl} × ${usd(row.implied_value_usd)} · ${f3(f.bps)} bps`, d('stat4', mini('BE Pool', `${f2(f.be)}%`) + mini(`$${cfg.targetHourly}/h`, `${f1(f.hu)}%`) + mini(`Cost ${cfg.weeks}w`, `$${f2(f.cost)}`) + mini('0% Loss', `-$${f2(f.cost)}`, 'neg')) + bar('bar sm', [['c-co', p(f.gas)], ['c-gd', p(f.slip)], ['c-cr', p(f.carry)], ['c-em', p(Math.max(0, f.net))]]) + leg([['c-co', `Gas $${f2(f.gas)}`], ['c-gd', `Slip $${f2(f.slip)}`], ['c-cr', `Carry $${f2(f.carry)} (${f.baseApr}% vs 4.25%)`], ['c-em', `Net ${sgn(f.net, 2)}`]], 'leg s11') + renderMatrix(row, m));
  const c4 = card(`${f.steps.length}-Step Costed Playbook (${esc(f.chain)})`, f.wo ? `Watch: $0.00 · ${f.wHrs}h` : `$${f2(f.cost)} · ${f.hrs}h · ${f.vd}`, renderPlaybook(row, 0));

  return d('sb', d('rw', btn('tab', 'board', '← Board') + picker) + renderSandbox(cfg))
    + `<section class="hero sb">${d('', `<h1>${esc(row.name)} ${tierBg(row.tier)} ${verdBg(f.vd)}</h1>` + d('bsub', `#${row.rank}/${m.counts.pre_total} (Boot #${row.rank_p10}–#${row.rank_p90}) · ${esc(row.category)} · TVL ${usd(row.tvl_usd)} (${pct(row.change_7d)} vs ${pct(m.marketMedian7d)} mkt) · ${row.listed_at || 'Pre-2021'} (${age(row)}) · ${esc(f.chain)}`))}${d('rw', boxes)}</section>`
    + d('g2', c1 + c2 + c3 + c4);
}
(R.UI ||= {}).renderDetailView = renderDetailView;
})(globalThis.VeridianRadar ||= {});
