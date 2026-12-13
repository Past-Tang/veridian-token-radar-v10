// VERIDIAN — Shared formatters, DOM builders, masthead, sandbox & playbooks.
((R) => {
'use strict';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const f1 = (v) => v.toFixed(1), f2 = (v) => v.toFixed(2), f3 = (v) => v.toFixed(3);
const usd = (v) => {
  const a = Math.abs(v), s = v < 0 ? '-' : '';
  return a >= 1e9 ? `${s}$${f2(a / 1e9)}B` : a >= 1e6 ? `${s}$${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1)}M` : a >= 1e3 ? `${s}$${(a / 1e3).toFixed(0)}K` : `${s}$${Math.round(a)}`;
};
const pct = (v) => (Number.isFinite(v) ? `${v > 0 ? '+' : ''}${f1(v)}%` : 'n/a');
const hr = (v) => `${v >= 0 ? '+' : '-'}$${f1(Math.abs(v))}/h`;
const age = (r) => (r.age_days == null ? 'Pre-2021' : r.age_days < 365 ? `${r.age_days}d` : `${f1(r.age_days / 365)}y`);
const sgn = (v, n = 0) => `${v >= 0 ? '+' : '-'}$${Math.abs(v).toFixed(n)}`;
const pp = (p) => `${(p * 100).toFixed(p === 0.075 ? 1 : 0)}%`;
const dk = (v) => `$${(v / 1e3).toFixed(v % 1e3 ? 1 : 0)}K`;
const d = (cl, b) => `<div${cl ? ` class="${cl}"` : ''}>${b}</div>`, sp = (cl, b) => `<span class="${cl}">${b}</span>`;
const bg = (cl, t) => sp(`bg ${cl}`, esc(t));
const tierBg = (t) => bg(t === 'watchlist' ? 'b-co' : t === 'early' ? 'b-em' : 'b-am', t === 'watchlist' ? 'Watchlist' : t === 'early' ? 'Early <$50M' : 'Off-List');
const verdBg = (v) => bg({ 'Prime Farm': 'b-pr', Farm: 'b-em', Thin: 'b-am', 'Whale Only': 'b-co' }[v] || 'b-cr', v);
const rangeBar = (p25, ev, p75) => {
  const p = (v) => Math.max(2, Math.min(98, ((Math.log10(Math.max(2e5, v)) - 5.301) / 3.176) * 100)), l = p(p25);
  return sp('rt', `<span class="rs" style="left:${f1(l)}%;width:${f1(Math.max(4, p(p75) - l))}%"></span><span class="rd" style="left:${f1(p(ev))}%"></span>`);
};
const td = (m, sub, cl, sCl) => `<td${cl ? ` class="${cl}"` : ''}>${m}${sub ? d(`meta${sCl ? ' ' + sCl : ''}`, sub) : ''}</td>`;
const tr = (cs, cl) => `<tr${cl ? ` class="${cl}"` : ''}>${cs.map((c) => (c[0] === '>' ? `<td class="r num">${c.slice(1)}</td>` : `<td>${c}</td>`)).join('')}</tr>`;
const btn = (a, v, l, on, sm) => `<button class="btn${on ? ' on' : ''}${sm ? ' sm' : ''}" data-act="${a}" data-val="${esc(v)}">${l}</button>`;
const sel = (at, ps, cur, x = '') => `<select class="sel" ${at} ${x}>${ps.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
const card = (t, s, b) => d('card', d('chd', d('ctitle', t) + d('csub', s)) + b);
const tbl = (cols, bd, sm) => `<table class="tbl${sm ? ' sm' : ''}"><thead><tr>${cols.map((c) => `<th${c[0] === '>' ? ' class="r"' : ''}>${c[0] === '>' ? c.slice(1) : c}</th>`).join('')}</tr></thead><tbody>${bd}</tbody></table>`;
const mini = (sm, big, cl) => d('mini', `<small>${sm}</small><b${cl ? ` class="${cl}"` : ''}>${big}</b>`);
const dot = (cl) => `<i class="dot ${cl}"></i>`;
const leg = (items, cl = 'leg') => d(cl, items.map(([c, t]) => `<span>${dot(c)}${t}</span>`).join(''));
const bar = (cl, segs) => d(cl, segs.map(([c, w]) => `<div class="${c}" style="width:${w}%"></div>`).join(''));
const pager = (lo, hi, tot, pg, pgs, act, note, cl) =>
  d(`sb ${cl}`, `<span>${note ? `<b>${lo}–${hi}</b>/${tot} ${note}` : sp('dim', `${lo}–${hi}/${tot}`)}</span>` + d('rw', `<button class="btn sm" data-act="${act}" data-val="${pg - 1}"${pg <= 1 ? ' disabled' : ''}>←</button>${sp('num', `${pg}/${pgs}`)}<button class="btn sm" data-act="${act}" data-val="${pg + 1}"${pg >= pgs ? ' disabled' : ''}>→</button>`));
const renderMasthead = (m, st, ok) => `<header class="mh sb"><div class="rw" style="gap:10px">${d('bmark', 'V')}${d('', d('btitle', 'VERIDIAN · Token Launch Radar') + d('bsub', `DefiLlama ${m.as_of} · ${m.counts.total} ≥$5M · Zero Network`))}</div><nav class="rw">${[['board', `1. Board (${m.counts.pre_total})`], ['detail', '2. Dossier'], ['frontier', `3. Early (${m.earlyFarms})`], ['evidence', `4. Evidence (${m.counts.total})`]].map(([id, l]) => `<button class="ntab${st.tab === id ? ' on' : ''}" data-act="tab" data-val="${id}">${l}</button>`).join('')}</nav>${d('vpill', `● Live Refit${ok ? ' Verified' : ''} · FNV ${m.checksum}${ok ? ' ✓' : ''}`)}</header>`;
const renderPlaybook = (row, twoCol) => d(twoCol ? 'sgrid' : 'pblist', row.farm.steps.map((s, i) =>
  d(row.farm.wo ? 'step w' : 'step', d('shd', `<span>${i + 1}. ${esc(s.stage)} — ${esc(s.title)}</span>${sp('num', `${s.minutes ? `${s.minutes}m` : 'incl.'} · $${f2(s.costUsd)}`)}`) + d('', esc(s.text.slice(s.text.indexOf(': ') + 2))))
).join(''));
const renderSandbox = (c) => d('sbox', sel('data-cfg="deposit"', [2500, 1e4, 25e3, 5e4, 1e5].map((v) => [v, dk(v)]), c.deposit) + sel('data-cfg="poolShare"', [0.05, 0.075, 0.1, 0.15].map((v) => [v, pp(v)]), c.poolShare) + sel('data-cfg="weeks"', [8, 12, 24].map((v) => [v, `${v}w`]), c.weeks));

R.Fmt = { esc, f1, f2, f3, usd, pct, hr, age, sgn, pp, dk, d, sp, bg, tierBg, verdBg, rangeBar, td, tr, btn, sel, card, tbl, mini, leg, bar, pager, renderMasthead, renderPlaybook, renderSandbox };
})(globalThis.VeridianRadar ||= {});
