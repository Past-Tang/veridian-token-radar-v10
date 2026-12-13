// VERIDIAN — Build-time out-of-sample evidence courts (Node 22, zero dependencies).
// Runs LOO, walk-forward, 10-permutation shuffled-sector placebo, stratified 10-fold CV
// survival ablation, and 200-draw Huber bootstrap rank intervals using the exact same
// dashboard/engine/{valuation-huber,survival-hazard}.js functions shipped to the browser.

interface EngineNamespace {
  CONST: { EB_SECTOR_PRIOR: number; SURVIVAL_RIDGE: number };
  MathUtil: {
    sigmoid: (z: number) => number;
    round2: (v: number) => number;
    round3: (v: number) => number;
    dot: (a: number[], b: number[]) => number;
    bySlug: (a: { slug: string }, b: { slug: string }) => number;
    median: (arr: number[]) => number;
    quantile: (sorted: number[], q: number) => number;
  };
  Valuation: {
    fitHuberValuationModel: (comps: ProtocolItem[], ebPrior?: number) => ValuationFit;
    predictIfLiveValuation: (p: ProtocolItem, fit: ValuationFit, mkt7d: number, useSec?: boolean) => ValuationPred;
  };
  Survival: {
    primaryChainOf: (p: ProtocolItem) => string;
    buildSmoothedLogOdds: (rows: Array<ProtocolItem & { y: number }>, keyFn: (p: ProtocolItem) => string, prior: number) => unknown;
    fitRidgeLogistic: (xRows: number[][], ys: number[], ridge: number) => number[];
    buildFeatureVector: (p: ProtocolItem, ageOv: number | null, secT: unknown, chT: unknown, loY: number | null, mask?: number[]) => number[];
  };
}

interface ProtocolItem {
  slug: string;
  category: string;
  tvl_usd: number;
  mcap_usd: number | null;
  listed_at: string | null;
  brand_key: string;
  chains?: string[];
  readiness_24m?: number;
  [key: string]: unknown;
}

interface ValuationFit {
  q10: number;
  q25: number;
  q75: number;
  q90: number;
}

interface ValuationPred {
  baseValueUsd: number;
  ifLiveLog: number;
  ifLiveUsd: number;
}

function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sortIndicesByDate(rows: ProtocolItem[]): number[] {
  return rows
    .map((p, i) => ({ i, k: p.listed_at || '2020-01-01', s: p.slug }))
    .sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : a.s < b.s ? -1 : 1))
    .map((x) => x.i);
}

function computeRocAuc(ys: number[], scores: number[]): number {
  const ps = ys.map((y, i) => ({ y, s: scores[i]! })).sort((a, b) => b.s - a.s);
  const pos = ys.reduce((s, y) => s + y, 0);
  const neg = ys.length - pos;
  if (!pos || !neg) return 0.5;
  let cum = 0;
  let area = 0;
  for (let i = 0; i < ps.length; ) {
    let j = i;
    let gp = 0;
    let gn = 0;
    while (j < ps.length && ps[j]!.s === ps[i]!.s) {
      if (ps[j]!.y === 1) gp++;
      else gn++;
      j++;
    }
    area += gn * (cum + 0.5 * gp);
    cum += gp;
    i = j;
  }
  return area / (pos * neg);
}

export function runEvidenceCourts(
  comps: ProtocolItem[],
  liveClean: ProtocolItem[],
  preToken: ProtocolItem[],
  rankedRows: ProtocolItem[],
  mkt7d: number,
) {
  const R = (globalThis as unknown as { VeridianRadar: EngineNamespace }).VeridianRadar;
  const C = R.CONST;
  const M = R.MathUtil;
  const V = R.Valuation;
  const S = R.Survival;

  const errStats = (es: number[]) => ({
    rmse: M.round3(Math.sqrt(es.reduce((s, e) => s + e * e, 0) / Math.max(1, es.length))),
    medMiss: M.round2(Math.exp(M.median(es.map(Math.abs)))),
  });

  // Stage 1: Brand-grouped LOO, chronological 60/40 Walk-Forward & 10-perm shuffled-sector placebo
  const nC = comps.length;
  const ordC = sortIndicesByDate(comps);
  const splitC = Math.floor(nC * 0.6);

  const scoreOne = (t: ProtocolItem, fit: ValuationFit, useSec: boolean, useFl: boolean) => {
    const pr = V.predictIfLiveValuation(t, fit, mkt7d, useSec);
    const err = Math.log(t.mcap_usd!) - (useFl ? pr.ifLiveLog : Math.log(pr.baseValueUsd));
    return { err, pred: pr.baseValueUsd, c5: err >= fit.q25 && err <= fit.q75, c8: err >= fit.q10 && err <= fit.q90 };
  };

  const runValSpec = (data: ProtocolItem[], useSec: boolean, useFl: boolean, keepLoo = false) => {
    const lE: number[] = [];
    const looEntries: Record<string, { looPredUsd: number; missRatio: number }> = {};
    let c5 = 0, c8 = 0, w5 = 0, w8 = 0;
    for (let i = 0; i < nC; i++) {
      const t = data[i]!;
      const tr = data.filter((p, j) => j !== i && p.brand_key !== t.brand_key);
      const fit = V.fitHuberValuationModel(tr, useSec ? C.EB_SECTOR_PRIOR : 0);
      const r = scoreOne(t, fit, useSec, useFl);
      lE.push(r.err);
      if (r.c5) c5++;
      if (r.c8) c8++;
      if (keepLoo) looEntries[t.slug] = { looPredUsd: r.pred, missRatio: M.round2(Math.exp(Math.abs(r.err))) };
    }
    const wfFit = V.fitHuberValuationModel(ordC.slice(0, splitC).map((i) => data[i]!), useSec ? C.EB_SECTOR_PRIOR : 0);
    const te = ordC.slice(splitC).map((i) => data[i]!);
    const wE = te.map((t) => {
      const r = scoreOne(t, wfFit, useSec, useFl);
      if (r.c5) w5++;
      if (r.c8) w8++;
      return r.err;
    });
    return {
      loo: errStats(lE),
      wf: errStats(wE),
      looEntries,
      cov: [Math.round((c5 / nC) * 100), Math.round((c8 / nC) * 100), Math.round((w5 / te.length) * 100), Math.round((w8 / te.length) * 100)],
    };
  };

  const flat = (xs: ProtocolItem[]) => errStats(xs.map((p) => Math.log(p.mcap_usd!) - Math.log(Math.max(1, 0.25 * p.tvl_usd))));
  const sz = runValSpec(comps, false, false);
  const sec = runValSpec(comps, true, false, true);
  const flw = runValSpec(comps, true, true);

  const randP = mulberry32(20261114);
  const cats = comps.map((p) => p.category);
  const perms = 10;
  const pSum = [0, 0, 0, 0];
  for (let k = 0; k < perms; k++) {
    const sh = [...cats];
    for (let i = sh.length - 1; i > 0; i--) {
      const j = Math.floor(randP() * (i + 1));
      [sh[i], sh[j]] = [sh[j]!, sh[i]!];
    }
    const r = runValSpec(comps.map((p, i) => ({ ...p, category: sh[i]! })), true, false);
    pSum[0]! += r.loo.rmse;
    pSum[1]! += r.loo.medMiss;
    pSum[2]! += r.wf.rmse;
    pSum[3]! += r.wf.medMiss;
  }

  const valCourt = {
    n: nC,
    wfTrainCount: splitC,
    wfTestCount: nC - splitC,
    cov: sec.cov,
    looBySlug: sec.looEntries,
    rows: [
      { name: 'Flat 0.25× TVL Baseline', loo: flat(comps), wf: flat(ordC.slice(splitC).map((i) => comps[i]!)), status: 'baseline' },
      { name: 'Huber Size Curve: ln(TVL)', loo: sz.loo, wf: sz.wf, status: 'kept' },
      { name: 'Huber + Weighted EB Sector (λ=8)', loo: sec.loo, wf: sec.wf, status: 'kept' },
      {
        name: 'Shuffled-Sector Placebo (10 perms)',
        loo: { rmse: M.round3(pSum[0]! / perms), medMiss: M.round2(pSum[1]! / perms) },
        wf: { rmse: M.round3(pSum[2]! / perms), medMiss: M.round2(pSum[3]! / perms) },
        status: 'rejected',
      },
      { name: '+ Bounded Rel-7d Momentum [0.86-1.16×]', loo: flw.loo, wf: flw.wf, status: 'kept' },
    ],
  };

  // Stage 2: Stratified 10-fold CV + 65/35 Walk-Forward stepwise survival ablation
  const lS = liveClean.map((p) => ({ ...p, y: 1 })).sort(M.bySlug);
  const pS = preToken.map((p) => ({ ...p, y: 0 })).sort(M.bySlug);
  const sData = [...lS, ...pS];
  const nS = sData.length;
  const foldOf = [...lS.map((_, i) => i % 10), ...pS.map((_, i) => i % 10)];
  const ordS = sortIndicesByDate(sData);
  const splitS = Math.floor(nS * 0.65);
  const wfTr = ordS.slice(0, splitS).map((i) => sData[i]!);
  const wfTe = ordS.slice(splitS).map((i) => sData[i]!);
  const yAll = sData.map((d) => d.y);
  const yWf = wfTe.map((d) => d.y);
  const base = lS.length / nS;
  const brier = (ys: number[], ps: number[]) => M.round3(ys.reduce((s, y, i) => s + (y - ps[i]!) ** 2, 0) / ys.length);

  const fitTe = (tr: Array<ProtocolItem & { y: number }>, te: Array<ProtocolItem & { y: number }>, mask: number[]) => {
    const sT = S.buildSmoothedLogOdds(tr, (p) => p.category || 'Other', 6);
    const cT = S.buildSmoothedLogOdds(tr, S.primaryChainOf, 6);
    const w = S.fitRidgeLogistic(tr.map((p) => S.buildFeatureVector(p, null, sT, cT, p.y, mask)), tr.map((p) => p.y), C.SURVIVAL_RIDGE);
    return te.map((p) => M.sigmoid(M.dot(S.buildFeatureVector(p, null, sT, cT, null, mask), w)));
  };

  const labels = [
    'Unconditional Base Rate',
    '+ Age S-curve (listed_at)',
    '+ Size: ln(TVL)',
    '+ Sector LOO Log-Odds',
    '+ Chain LOO Log-Odds',
    '+ Brand Suite (5-Term Kept)',
  ];
  const survRows = labels.map((label, k) => {
    const mask = Array.from({ length: 6 }, (_, i) => (i <= k ? 1 : 0));
    const cv = Array<number>(nS).fill(base);
    if (k > 0) {
      for (let f = 0; f < 10; f++) {
        const tr: Array<ProtocolItem & { y: number }> = [];
        const te: Array<ProtocolItem & { y: number }> = [];
        const ix: number[] = [];
        for (let i = 0; i < nS; i++) {
          if (foldOf[i] === f) { te.push(sData[i]!); ix.push(i); }
          else tr.push(sData[i]!);
        }
        fitTe(tr, te, mask).forEach((v, j) => { cv[ix[j]!] = v; });
      }
    }
    const wf = k > 0 ? fitTe(wfTr, wfTe, mask) : wfTe.map(() => wfTr.reduce((s, r) => s + r.y, 0) / wfTr.length);
    return { label, cvAuc: M.round3(computeRocAuc(yAll, cv)), cvBrier: brier(yAll, cv), wfAuc: M.round3(computeRocAuc(yWf, wf)), wfBrier: brier(yWf, wf) };
  });
  const lastSurv = survRows[survRows.length - 1]!;
  const fullSurvFit = (R.Survival as unknown as {
    fitSurvivalReadinessModel: (l: ProtocolItem[], p: ProtocolItem[]) => { scoreReadiness: (p: ProtocolItem) => { cdfNow: number; readiness24m: number } };
  }).fitSurvivalReadinessModel(liveClean, preToken);
  const ageBins: Array<[string, number, number]> = [
    ['0-0.5y', 0, 183], ['0.5-1y', 183, 365], ['1-2y', 365, 730], ['2-3y', 730, 1095],
    ['3-4y', 1095, 1460], ['4y+', 1460, 1e9], ['Pre-2021', -1, -1],
  ];
  const cohorts = ageBins.map(([label, lo, hi]) => {
    const xs = sData.filter((p) => {
      const a = p.age_days as number | null;
      return lo < 0 ? a == null : a != null && a >= lo && a < hi;
    });
    const k = xs.length || 1;
    const avg = (fn: (m: ProtocolItem & { y: number }) => number) => M.round3(xs.reduce((s, m) => s + fn(m), 0) / k);
    return {
      label, n: xs.length, liveRate: avg((m) => m.y),
      fittedCdf: avg((m) => fullSurvFit.scoreReadiness(m).cdfNow),
      readiness24m: avg((m) => fullSurvFit.scoreReadiness(m).readiness24m),
    };
  });
  const survCourt = { n: nS, cvAuc: lastSurv.cvAuc, cvBrier: lastSurv.cvBrier, wfAuc: lastSurv.wfAuc, wfBrier: lastSurv.wfBrier, rows: survRows, cohorts };

  // 200-draw Huber comparable bootstrap rank P10-P90 intervals
  const randB = mulberry32(9021077);
  const rankMap = new Map<string, number[]>(rankedRows.map((r) => [r.slug, []]));
  for (let d = 0; d < 200; d++) {
    const sample = Array.from({ length: nC }, () => comps[Math.floor(randB() * nC)]!);
    const fit = V.fitHuberValuationModel(sample);
    rankedRows
      .map((r) => ({ slug: r.slug, s: V.predictIfLiveValuation(r, fit, mkt7d).ifLiveUsd * (r.readiness_24m ?? 0.5) }))
      .sort((a, b) => b.s - a.s || M.bySlug(a, b))
      .forEach((x, i) => rankMap.get(x.slug)!.push(i + 1));
  }
  const rankBands: Record<string, [number, number]> = {};
  for (const [slug, arr] of rankMap) {
    arr.sort((a, b) => a - b);
    rankBands[slug] = [Math.round(M.quantile(arr, 0.1)), Math.round(M.quantile(arr, 0.9))];
  }

  // Precompute 4 nearest held-out live comparables per pre-token protocol
  const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
  const peersBySlug: Record<string, Array<{ name: string; symbol: string; category: string; tvl_usd: number; mcap_usd: number; loo_pred_usd: number; miss_ratio: number }>> = {};
  for (const row of rankedRows) {
    const r7 = row.change_7d as number | null;
    peersBySlug[row.slug] = comps
      .map((c) => {
        const dT = Math.abs(Math.log(Math.max(c.tvl_usd, 1) / Math.max(row.tvl_usd, 1)));
        const c7 = c.change_7d as number | null;
        const d7 = r7 != null && c7 != null ? Math.abs(clamp(c7, -60, 60) - clamp(r7, -60, 60)) / 30 : 0.4;
        const loo = sec.looEntries[c.slug] || { looPredUsd: c.mcap_usd!, missRatio: 1 };
        return {
          slug: c.slug,
          name: String(c.name || c.slug),
          symbol: String(c.symbol || c.gecko_id || 'LIVE'),
          category: c.category,
          tvl_usd: c.tvl_usd,
          mcap_usd: c.mcap_usd!,
          loo_pred_usd: loo.looPredUsd,
          miss_ratio: loo.missRatio,
          dist: dT + 0.35 * d7 + (c.category === row.category ? 0 : 1.35),
        };
      })
      .sort((a, b) => a.dist - b.dist || M.bySlug(a, b))
      .slice(0, 4)
      .map(({ name, symbol, category, tvl_usd, mcap_usd, loo_pred_usd, miss_ratio }) => ({ name, symbol, category, tvl_usd, mcap_usd, loo_pred_usd, miss_ratio }));
  }

  return { valCourt, survCourt, rankBands, peersBySlug };
}
