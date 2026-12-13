// VERIDIAN — Stage 2 Survival: L2-regularized 5-term logistic fit & 24m readiness.
((R) => {
'use strict';
const { CONST: C, MathUtil: M } = R;
const effectiveAgeDays = (p) => (p.age_days == null ? C.UNKNOWN_AGE_DAYS : p.age_days);
const primaryChainOf = (p) => p.chains?.[0] || 'Unknown';

function buildSmoothedLogOdds(rows, keyFn, prior) {
  const cnt = new Map(), pos = new Map();
  let tot = 0;
  for (const r of rows) {
    const k = keyFn(r); cnt.set(k, (cnt.get(k) || 0) + 1);
    if (r.y === 1) { pos.set(k, (pos.get(k) || 0) + 1); tot++; }
  }
  return { cnt, pos, base: M.clamp(tot / Math.max(1, rows.length), 0.05, 0.95), prior };
}

function lookupLogOdds(t, key, loY) {
  let n = t.cnt.get(key) || 0, p = t.pos.get(key) || 0;
  if (loY != null) { n = Math.max(0, n - 1); p = Math.max(0, p - loY); }
  const pr = M.clamp((p + t.prior * t.base) / (n + t.prior), 0.03, 0.97);
  return Math.log(pr / (1 - pr)) - Math.log(t.base / (1 - t.base));
}

function fitRidgeLogistic(xRows, ys, ridge) {
  const d = xRows[0].length, w = Array(d).fill(0);
  for (let it = 0; it < 25; it++) {
    const H = Array.from({ length: d }, (_, i) => Array.from({ length: d }, (_, j) => (i === j && i > 0 ? ridge : 0)));
    const g = Array(d).fill(0);
    for (let i = 0; i < xRows.length; i++) {
      const x = xRows[i], p = M.sigmoid(M.dot(x, w)), err = ys[i] - p, wt = Math.max(1e-4, p * (1 - p));
      for (let a = 0; a < d; a++) { g[a] += err * x[a]; for (let b = 0; b < d; b++) H[a][b] += wt * x[a] * x[b]; }
    }
    for (let a = 1; a < d; a++) g[a] -= ridge * w[a];
    const step = M.solveLinearSystem(H, g);
    for (let a = 0; a < d; a++) w[a] += step[a];
    if (Math.max(...step.map(Math.abs)) < 1e-6) break;
  }
  return w;
}

function buildFeatureVector(p, ageOv, secT, chT, loY, mask) {
  const age = ageOv == null ? effectiveAgeDays(p) : ageOv;
  const v = [1, M.sigmoid((age - 850) / 200), M.logTvlRatio(p.tvl_usd), lookupLogOdds(secT, p.category || 'Other', loY), lookupLogOdds(chT, primaryChainOf(p), loY), Math.log(Math.max(1, p.brand_count || 1))];
  return mask ? v.filter((_, i) => mask[i]) : v;
}

function fitSurvivalReadinessModel(liveClean, preToken) {
  const data = [...liveClean.map((p) => ({ ...p, y: 1 })), ...preToken.map((p) => ({ ...p, y: 0 }))];
  const secT = buildSmoothedLogOdds(data, (p) => p.category || 'Other', 6), chT = buildSmoothedLogOdds(data, primaryChainOf, 6);
  const weights = fitRidgeLogistic(data.map((p) => buildFeatureVector(p, null, secT, chT, p.y)), data.map((p) => p.y), C.SURVIVAL_RIDGE);

  function scoreReadiness(p, ageOv = null) {
    const a0 = ageOv == null ? effectiveAgeDays(p) : ageOv;
    const c0 = M.sigmoid(M.dot(buildFeatureVector(p, a0, secT, chT, null), weights));
    const c1 = M.sigmoid(M.dot(buildFeatureVector(p, a0 + C.HORIZON_DAYS, secT, chT, null), weights));
    return { cdfNow: M.round3(c0), cdfFwd: M.round3(c1), readiness24m: M.round3(M.clamp((c1 - c0) / Math.max(0.08, 1 - c0), 0.22, 0.9)) };
  }
  return { n: data.length, weights: weights.map(M.round3), scoreReadiness };
}
R.Survival = { effectiveAgeDays, primaryChainOf, buildSmoothedLogOdds, fitRidgeLogistic, buildFeatureVector, fitSurvivalReadinessModel };
})(globalThis.VeridianRadar ||= {});
