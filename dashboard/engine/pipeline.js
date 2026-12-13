// VERIDIAN — Master live-refit pipeline: valuation, survival, counterfactuals & FNV-1a.
((R) => {
'use strict';
const { MathUtil: M, Classify: CL, Valuation: V, Survival: S, Farm: F } = R;

function buildRadarModel(snap, cfgIn = {}, courtsIn = null) {
  const cfg = { deposit: cfgIn.deposit || 1e4, poolShare: cfgIn.poolShare ?? 0.075, weeks: cfgIn.weeks || 12, targetHourly: cfgIn.targetHourly || 25 };
  const u = CL.classifyProtocolUniverse(snap), valFit = V.fitHuberValuationModel(u.comparables);
  const survFit = S.fitSurvivalReadinessModel(u.liveClean, u.preToken);
  const courts = courtsIn || globalThis.__RADAR_COURTS__ || {}, bands = courts.rankBands || {};

  const rows = u.preToken.map((p) => {
    const val = V.predictIfLiveValuation(p, valFit, u.marketMedian7d), sv = survFit.scoreReadiness(p);
    const implied = Math.max(1e3, Math.round(val.ifLiveUsd * sv.readiness24m));
    return {
      ...p, val, sv, if_live_usd: val.ifLiveUsd, readiness_24m: sv.readiness24m, implied_value_usd: implied,
      val_p25_usd: Math.max(1e3, Math.round(Math.exp(val.ifLiveLog + valFit.q25) * sv.readiness24m)),
      val_p75_usd: Math.max(implied, Math.round(Math.exp(val.ifLiveLog + valFit.q75) * sv.readiness24m)),
    };
  }).sort((a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd || M.bySlug(a, b));

  const verdictCounts = { 'Prime Farm': 0, Farm: 0, Thin: 0, 'Whale Only': 0, Skip: 0 };
  let earlyFarms = 0;
  rows.forEach((r, i) => {
    r.rank = i + 1;
    const b = bands[r.slug]; r.rank_p10 = b ? b[0] : r.rank; r.rank_p90 = b ? b[1] : r.rank;
    r.farm = F.buildCostedFarmPlan(r, cfg);
    verdictCounts[r.farm.vd]++;
    if (r.tier === 'early' && (r.farm.vd === 'Prime Farm' || r.farm.vd === 'Farm')) earlyFarms++;
  });

  const computeCounterfactuals = (row) => {
    const age = S.effectiveAgeDays(row), g7 = row.change_7d ?? u.marketMedian7d;
    return [
      ['TVL +100%', { tvl_usd: row.tvl_usd * 2 }], ['TVL -50%', { tvl_usd: Math.max(1e6, row.tvl_usd * 0.5) }],
      ['7d +20% Alpha', { change_7d: g7 + 20 }], ['7d -20% Shock', { change_7d: g7 - 20 }],
      ['+1 Yr Tokenless', { age_days: age + 365 }], ['Toggle Watchlist', { on_watchlist: !row.on_watchlist }],
    ].map(([label, patch]) => {
      const c = { ...row, ...patch }, val = V.predictIfLiveValuation(c, valFit, u.marketMedian7d);
      const sv = survFit.scoreReadiness(c, patch.age_days ?? null), impliedUsd = Math.max(1e3, Math.round(val.ifLiveUsd * sv.readiness24m));
      return { label, impliedUsd, ratio: M.round2(impliedUsd / Math.max(1, row.implied_value_usd)) };
    });
  };

  const checksum = M.fnv1aHex(rows.map((r) => `${r.rank}:${r.slug}:${r.implied_value_usd}`).join('|'));
  return {
    ...u, as_of: snap.as_of, config: cfg, checksum, valFit, survFit, verdictCounts, earlyFarms, rows,
    valCourt: courts.valCourt || null, survCourt: courts.survCourt || null, computeCounterfactuals,
    getNearestComps: (row) => courts.peersBySlug?.[row.slug] || [],
    getMatrix: (row) => F.buildSensitivityMatrix(row, cfg),
  };
}
R.buildRadarModel = buildRadarModel;
})(globalThis.VeridianRadar ||= {});
