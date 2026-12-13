// VERIDIAN — Capital Efficiency Frontier & 7-Cohort Survival Curve SVGs.
((R) => {
'use strict';
const { PAL: P, f, logScale, ln, rc, ci, pl, tx, axisGrid, wrap } = R.Svg;

function renderEfficiencyFrontierSvg(rows, targetHr) {
  const plot = rows.filter((r) => r.farm.hr > 0).slice(0, 26);
  if (!plot.length) return '';
  const minT = Math.max(4.5e6, Math.min(...plot.map((r) => r.tvl_usd)) * 0.85);
  const maxT = Math.max(minT * 2, Math.max(...plot.map((r) => r.tvl_usd)) * 1.15);
  const maxHr = Math.max(targetHr + 15, Math.max(...plot.map((r) => r.farm.hr)) * 1.16);
  const xOf = logScale(minT, maxT, 52, 1338), yOf = (h) => 20 + (1 - Math.min(maxHr, Math.max(0, h)) / maxHr) * 112;
  const yT = [...new Set([0, 0.25, 0.5, 0.75, 1].map((q) => Math.round((maxHr * q) / 5) * 5))].map((v) => [v, `$${v}/h`]);
  const xT = [5e6, 1e7, 2e7, 3.5e7, 5e7, 1e8, 2.5e8].filter((v) => v >= minT * 0.9 && v <= maxT * 1.05).map((t) => [t, `$${t / 1e6}M`]);
  const svg = axisGrid(1360, 160, 52, 22, 20, 28, yT, yOf, xT, xOf);
  for (const [v, col, l] of [[targetHr, P.A, `$${targetHr}/h Prime`], [10, P.E, '$10/h Floor']]) {
    const y = yOf(v); svg.push(ln(52, y, 1338, y, col, '5,3'), tx(1334, y - 4, l, 'end', 10, 700, col));
  }
  const dots = [...plot].sort((a, b) => b.farm.hr - a.farm.hr).map((r) => ({
    r, cx: xOf(r.tvl_usd), cy: yOf(r.farm.hr), rad: Math.max(4.5, Math.min(10.5, Math.sqrt(r.implied_value_usd / 1e6) * 2.3)),
  }));
  dots.forEach((d, i) => svg.push(ci(d.cx, d.cy, d.rad, d.r.farm.vd === 'Prime Farm' ? P.E : P.C, P.N, i ? 1 : 2, 0.84)));

  const placed = [], hit = (x, y, w, h, a, b, aw, ah) => x < a + aw && x + w > a && y < b + ah && y + h > b;
  dots.slice(0, 8).forEach((d, i) => {
    const nm = d.r.name.length > 20 ? d.r.name.slice(0, 19) + '…' : d.r.name;
    const text = `${nm} (+$${Math.round(d.r.farm.hr)}/h · BE ${d.r.farm.be.toFixed(1)}%)`, lw = text.length * 5.9 + 10;
    for (const [x0, y0] of [[d.cx + d.rad + 7, d.cy - 8], [d.cx - d.rad - lw - 7, d.cy - 8], [d.cx - lw / 2, d.cy - d.rad - 20], [d.cx - lw / 2, d.cy + d.rad + 5]]) {
      const x = Math.max(54, Math.min(1338 - lw, x0)), y = Math.max(22, Math.min(114, y0));
      if (!placed.some((p) => hit(x, y, lw, 16, p.x - 8, p.y - 5, p.w + 16, 26)) && !dots.some((o, j) => j !== i && hit(x, y, lw, 16, o.cx - o.rad - 4, o.cy - o.rad - 4, o.rad * 2 + 8, o.rad * 2 + 8))) {
        placed.push({ x, y, w: lw });
        svg.push(rc(x, y, lw, 16, '#ffffffeb', '#dfd9cc', 3), tx(x + 5, y + 11.5, text, '', 10, i < 3 ? 700 : 600, P.N));
        break;
      }
    }
  });
  svg.push(tx(54, 12, 'SWEET SPOT FRONTIER — Net $/hr vs TVL Dilution · Bubble = EV', '', 10.2, 700, P.E),
    tx(695, 157, 'Protocol TVL (log USD)', 'middle', 9.8, 0, P.D));
  return wrap(1360, 160, svg);
}

function renderSurvivalCurveSvg(cohorts) {
  const sw = 586 / cohorts.length, yOf = (p) => 24 + (1 - Math.max(0, Math.min(1, p))) * 116;
  const svg = axisGrid(640, 172, 40, 14, 24, 32, [0, 0.25, 0.5, 0.75, 1].map((p) => [p, `${p * 100}%`]), yOf);
  const cdf = [], rdy = [];
  cohorts.forEach((c, i) => {
    const cx = 40 + (i + 0.5) * sw, by = yOf(c.liveRate);
    svg.push(rc(cx - 21, by, 42, Math.max(2, 140 - by), '#c7d6e6', '#7c96b2', 3),
      tx(cx, 135, `${Math.round(c.liveRate * 100)}%`, 'middle', 9.8, 700, P.N, 1),
      tx(cx, 157, c.label, 'middle', 10.2, 600, '#142033'), tx(cx, 168, `n=${c.n}`, 'middle', 9.2, 0, P.D, 1));
    cdf.push([cx, yOf(c.fittedCdf)]); rdy.push([cx, yOf(c.readiness24m)]);
  });
  const pts = (a) => a.map(([x, y]) => `${f(x)},${f(y)}`).join(' ');
  svg.push(pl(pts(cdf), P.N, 2.2), pl(pts(rdy), P.E, 2.2, '5,3'),
    ...cdf.map(([x, y]) => ci(x, y, 3.3, P.N)), ...rdy.map(([x, y]) => ci(x, y, 3.3, P.E)),
    tx(42, 13, `■ Empirical <tspan fill="${P.N}">― Fitted CDF</tspan> <tspan fill="${P.E}">-- 24m Ready</tspan>`, '', 10.2, 600, P.M));
  return wrap(640, 172, svg);
}
Object.assign((R.Charts ||= {}), { renderEfficiencyFrontierSvg, renderSurvivalCurveSvg });
})(globalThis.VeridianRadar ||= {});
