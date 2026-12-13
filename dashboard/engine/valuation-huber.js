// VERIDIAN — Stage 1 Valuation: Huber IRLS log-TVL curve, EB sector & monotone 7d flow.
((R) => {
'use strict';
const { CONST: C, MathUtil: M } = R;

function fitHuberValuationModel(comps, ebPrior = C.EB_SECTOR_PRIOR) {
  const n = comps.length, xs = comps.map((p) => M.logTvlRatio(p.tvl_usd)), ys = comps.map((p) => Math.log(p.mcap_usd));
  const ws = Array(n).fill(1);
  let beta = [0, 0];

  for (let it = 0; it < 30; it++) {
    let s0 = 0, s1 = 0, s2 = 0.01, r0 = 0, r1 = 0;
    for (let i = 0; i < n; i++) { const w = ws[i], x = xs[i], y = ys[i]; s0 += w; s1 += w * x; s2 += w * x * x; r0 += w * y; r1 += w * x * y; }
    beta = M.solveLinearSystem([[s0, s1], [s1, s2]], [r0, r1]);
    const res = xs.map((x, i) => ys[i] - beta[0] - beta[1] * x), sc = 1.25 * (M.median(res.map(Math.abs)) * 1.4826 + 1e-6);
    for (let i = 0; i < n; i++) { const u = Math.abs(res[i]) / sc; ws[i] = u <= 1 ? 1 : 1 / u; }
  }

  const num = new Map(), den = new Map(), sectorEffects = new Map();
  comps.forEach((p, i) => {
    num.set(p.category, (num.get(p.category) || 0) + ws[i] * (ys[i] - beta[0] - beta[1] * xs[i]));
    den.set(p.category, (den.get(p.category) || 0) + ws[i]);
  });
  for (const [k, v] of num) sectorEffects.set(k, ebPrior > 0 ? v / ((den.get(k) || 0) + ebPrior) : 0);
  const res = comps.map((p, i) => ys[i] - beta[0] - beta[1] * xs[i] - (sectorEffects.get(p.category) || 0)).sort((a, b) => a - b);
  return { beta, anchorUsd: Math.round(Math.exp(beta[0])), slope: beta[1], sectorEffects, q10: M.quantile(res, 0.1), q25: M.quantile(res, 0.25), q75: M.quantile(res, 0.75), q90: M.quantile(res, 0.9) };
}

function computeMomentumMultiplier(g7, mkt7d) {
  if (!Number.isFinite(g7)) return { rel7d: 0, flowLog: 0, flowMult: 1 };
  const rel7d = M.clamp(g7 - mkt7d, -60, 60), flowLog = 0.15 * Math.tanh(rel7d / 20);
  return { rel7d: M.round2(rel7d), flowLog, flowMult: M.round3(Math.exp(flowLog)) };
}

function predictIfLiveValuation(p, fit, mkt7d, useSec = true) {
  const sL = fit.beta[1] * M.logTvlRatio(p.tvl_usd), cL = useSec ? fit.sectorEffects.get(p.category) || 0 : 0;
  const bL = fit.beta[0] + sL + cL, mom = computeMomentumMultiplier(p.change_7d, mkt7d), liveL = bL + mom.flowLog;
  return {
    anchorUsd: fit.anchorUsd, sizeMult: M.round3(Math.exp(sL)), sectorMult: M.round3(Math.exp(cL)),
    baseValueUsd: Math.max(1e3, Math.round(Math.exp(bL))), rel7d: mom.rel7d, flowMult: mom.flowMult,
    ifLiveLog: liveL, ifLiveUsd: Math.max(1e3, Math.round(Math.exp(liveL))),
  };
}
R.Valuation = { fitHuberValuationModel, computeMomentumMultiplier, predictIfLiveValuation };
})(globalThis.VeridianRadar ||= {});
