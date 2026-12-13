// VERIDIAN — Shared SVG primitives, 6-Stage Waterfall & 92-Comp Huber Scatter.
((R) => {
'use strict';
const P = { N: '#0f1d32', E: '#0b7a5c', C: '#1c5696', A: '#9e5b0e', G: '#c48a20', R: '#b32d2e', M: '#475569', D: '#64748b' };
const f = (n) => (+n).toFixed(1);
const logScale = (lo, hi, a, b) => {
  const l0 = Math.log10(lo), sp = Math.max(0.1, Math.log10(hi) - l0);
  return (v) => a + ((Math.log10(Math.max(lo, Math.min(hi, v))) - l0) / sp) * (b - a);
};
const ln = (x1, y1, x2, y2, st, da, cl) => `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}"${cl ? ` class="${cl}"` : ''}${st ? ` stroke="${st}"` : ''}${da ? ` stroke-dasharray="${da}"` : ''}/>`;
const rc = (x, y, w, h, fl, st, rx) => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}"${rx ? ` rx="${rx}"` : ''} fill="${fl}"${st ? ` stroke="${st}"` : ''}/>`;
const ci = (cx, cy, r, fl, st, sw, op) => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${fl}"${st ? ` stroke="${st}"` : ''}${sw ? ` stroke-width="${sw}"` : ''}${op ? ` fill-opacity="${op}"` : ''}/>`;
const pl = (pts, st, sw = 2, da) => `<polyline points="${pts}" fill="none" stroke="${st}" stroke-width="${sw}"${da ? ` stroke-dasharray="${da}"` : ''}/>`;
const tx = (x, y, s, an, sz = 10, fw, fl = P.M, mn) => `<text x="${f(x)}" y="${f(y)}"${an ? ` text-anchor="${an}"` : ''} font-size="${sz}"${fw ? ` font-weight="${fw}"` : ''}${mn ? ' class="mono"' : ''} fill="${fl}">${s}</text>`;
const axisGrid = (w, h, pL, pR, pT, pB, yTs, yOf, xTs, xOf) => [
  ...yTs.map(([v, l]) => { const y = yOf(v); return ln(pL, y, w - pR, y, '', '', 'grid') + tx(pL - 6, y + 3.5, l, 'end', 10, 0, P.M, 1); }),
  ...(xTs || []).map(([v, l]) => { const x = xOf(v); return ln(x, pT, x, h - pB, '', '', 'grid') + tx(x, h - pB + 13, l, 'middle', 10, 0, P.M, 1); }),
];
const wrap = (w, h, p) => `<svg class="chart" viewBox="0 0 ${w} ${h}">${p.join('')}</svg>`;
R.Svg = { PAL: P, f, logScale, ln, rc, ci, pl, tx, axisGrid, wrap };

function renderValuationWaterfallSvg(r, usd) {
  const v = r.val, sz = Math.round(v.anchorUsd * v.sizeMult);
  const step = (l, a, b, m, p, n) => [l, Math.max(a, b), Math.min(a, b), b, m, b >= a ? p : n];
  const st = [
    ['$50M Anchor', v.anchorUsd, 0, v.anchorUsd, '', '#5c6f88'],
    step('Size Curve', v.anchorUsd, sz, `×${v.sizeMult.toFixed(2)}`, P.E, P.R),
    step('Sector EB', sz, v.baseValueUsd, `×${v.sectorMult.toFixed(2)}`, P.C, P.R),
    step('Rel 7d Flow', v.baseValueUsd, r.if_live_usd, `×${v.flowMult.toFixed(2)}`, P.E, P.R),
    step('24m Ready', r.if_live_usd, r.implied_value_usd, `×${r.readiness_24m.toFixed(2)}`, P.G, P.G),
    ['Implied EV', r.implied_value_usd, 0, r.implied_value_usd, '', P.N],
  ];
  const maxV = Math.max(...st.map((s) => s[1]), 1) * 1.15, yOf = (x) => 24 + 112 * (1 - x / maxV), svg = [];
  st.forEach(([l, top, bot, val, m, fl], i) => {
    const cx = 65 + i * 102, x = cx - 33, y1 = yOf(top), y2 = yOf(bot), bh = Math.max(4, y2 - y1);
    if (i) svg.push(ln(cx - 69, yOf(st[i - 1][3]), x, yOf(st[i - 1][3]), '#cbd5e1', '3,2'));
    svg.push(rc(x, y1, 66, bh, fl, '', 3), tx(cx, y1 - 5, m || usd(val), 'middle', 11, 700, fl, 1));
    if (m) svg.push(tx(cx, bh >= 17 ? y1 + bh / 2 + 3.5 : y2 + 11, usd(val), 'middle', bh >= 17 ? 10 : 9.5, 700, bh >= 17 ? '#fff' : P.M, 1));
    svg.push(tx(cx, 159, l, 'middle', 10.5, i === 5 ? 700 : 600, i === 5 ? P.N : P.M));
  });
  return wrap(640, 166, svg);
}

function renderCompsScatterSvg(r, m, usd) {
  const xOf = logScale(4e6, 1.2e10, 50, 626), yOf = logScale(4e5, 1.2e10, 160, 20);
  const svg = axisGrid(640, 190, 50, 14, 20, 30,
    [[1e6, '$1M'], [1e7, '$10M'], [1e8, '$100M'], [1e9, '$1B'], [1e10, '$10B']], yOf,
    [[1e7, '$10M'], [5e7, '$50M'], [2.5e8, '$250M'], [1e9, '$1B'], [5e9, '$5B']], xOf);
  const fit = m.valFit, xs = [5e6, 2e7, 5e7, 2e8, 1e9, 1e10];
  const pr = (t, q = 0) => Math.exp(fit.beta[0] + fit.beta[1] * Math.log(t / 50e6) + q);
  const pts = (fn, a = xs) => a.map((t) => `${f(xOf(t))},${f(yOf(fn(t)))}`).join(' ');
  svg.push(`<polygon points="${pts((t) => pr(t, fit.q75))} ${pts((t) => pr(t, fit.q25), [...xs].reverse())}" fill="${P.E}" fill-opacity=".11"/>`,
    pl(pts(pr), P.N, 2), pl(pts((t) => 0.25 * t), P.R, 1.3, '4,3'));
  for (const c of m.comparables) {
    const same = c.category === r.category;
    svg.push(ci(xOf(c.tvl_usd), yOf(c.mcap_usd), same ? 4.2 : 2.6, same ? P.E : '#94a3b8', '', 0, same ? 0.9 : 0.55));
  }
  const px = xOf(r.tvl_usd), pyL = yOf(r.if_live_usd), pyE = yOf(r.implied_value_usd);
  const lx = px > 460 ? px - 150 : px + 10, ly = Math.max(23, Math.min(138, pyE - 10));
  svg.push(ln(px, pyL, px, pyE, P.R, '2,2'), ci(px, pyL, 4.8, '#fff', P.C, 2.2), ci(px, pyE, 5.2, P.R, '#fff', 1.6),
    rc(lx, ly, 140, 19, '#fff', P.R, 4), tx(lx + 70, ly + 13, `${r.name.slice(0, 14)} (${usd(r.implied_value_usd)})`, 'middle', 10.2, 700, P.R),
    tx(53, 12, `― Huber TVL^${fit.slope.toFixed(2)} + P25-75 <tspan fill="${P.E}">● ${r.category}</tspan> <tspan fill="${P.R}">-- 0.25× TVL</tspan> <tspan fill="${P.C}">○ If-Live</tspan>`, '', 10, 600, P.N),
    tx(338, 187, 'Protocol TVL (log USD)', 'middle', 9.8, 0, P.D));
  return wrap(640, 190, svg);
}
Object.assign((R.Charts ||= {}), { renderValuationWaterfallSvg, renderCompsScatterSvg });
})(globalThis.VeridianRadar ||= {});
