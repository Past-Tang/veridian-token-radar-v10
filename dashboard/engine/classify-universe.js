// VERIDIAN — 758-protocol separation: live tokens, exclusions & pre-token tiers.
((R) => {
'use strict';
const { CONST: C, MathUtil: M } = R;
const hasRecordedToken = (p) => p.gecko_id !== null || p.symbol !== null;

function brandKeyOf(p) {
  const t = String(p.slug || '').toLowerCase().split(/[-_\s]+/).filter(Boolean);
  return !t.length ? '' : t[0].length >= 3 && !C.BRAND_STOPWORDS.has(t[0]) ? t[0] : t[1] ? `${t[0]}-${t[1]}` : t[0];
}
function structuralExclusionOf(p) {
  const c = p.category || '', n = p.name || '';
  if (C.EXCLUSION_CATEGORIES.has(c)) return c;
  if (C.WRAPPED_RE.test(n)) return 'Wrapped/Staked';
  if (C.VERSION_RE.test(n)) return 'Versioned';
  return C.EXCHANGE_PREFIXES.some((x) => n.toLowerCase().startsWith(x)) ? 'Exchange' : null;
}

function classifyProtocolUniverse(snap) {
  const asMs = Date.parse(`${snap.as_of || '2026-11-14'}T00:00:00Z`), wl = new Set(snap.watchlist);
  const bTot = new Map(), bLive = new Map();
  for (const r of snap.protocols) {
    const k = brandKeyOf(r);
    if (!k) continue;
    bTot.set(k, (bTot.get(k) || 0) + 1);
    if (hasRecordedToken(r)) (bLive.get(k) || bLive.set(k, []).get(k)).push(r.symbol || r.gecko_id || r.slug);
  }
  const liveAll = [], liveClean = [], comparables = [], excluded = [], preToken = [], ledger = [], g7s = [];
  const exclusionCounts = {}, tiers = { watchlist: 0, off_list: 0, early: 0 };

  for (const raw of snap.protocols) {
    if (Number.isFinite(raw.change_7d)) g7s.push(raw.change_7d);
    const k = brandKeyOf(raw), live = hasRecordedToken(raw), onWl = wl.has(raw.slug);
    const ms = raw.listed_at ? Date.parse(`${raw.listed_at}T00:00:00Z`) : NaN;
    const sibs = k ? bLive.get(k) || [] : [], sib = !live && Math.max(0, sibs.length) > 0;
    const baseEx = structuralExclusionOf(raw), ex = baseEx || (!live && !onWl && sib ? 'Live Sibling' : null);
    const item = {
      ...raw, category: raw.category || 'Other', age_days: Number.isFinite(ms) ? Math.max(0, Math.round((asMs - ms) / 864e5)) : null,
      brand_key: k, brand_count: k ? bTot.get(k) || 1 : 1, on_watchlist: onWl, has_live_sibling: sib, sibling_symbol: sib ? sibs[0] : null,
    };
    if (live) {
      item.bucket = 'live'; item.is_comp = !baseEx && raw.mcap_usd > 0; liveAll.push(item);
      if (!baseEx) { liveClean.push(item); if (item.is_comp) comparables.push(item); }
    } else if (ex && !onWl) {
      item.bucket = 'excluded'; item.reason = ex; excluded.push(item);
      exclusionCounts[ex] = (exclusionCounts[ex] || 0) + 1;
    } else {
      item.bucket = 'pre'; item.tier = onWl ? 'watchlist' : raw.tvl_usd >= snap.floor_usd ? 'off_list' : 'early';
      tiers[item.tier]++; preToken.push(item);
    }
    ledger.push(item);
  }
  const byTvl = (a, b) => b.tvl_usd - a.tvl_usd || M.bySlug(a, b);
  liveAll.sort(byTvl); excluded.sort(byTvl); ledger.sort(byTvl);
  return {
    liveAll, liveClean, comparables, excluded, exclusionCounts, preToken, ledger, marketMedian7d: M.round2(M.median(g7s)),
    counts: { total: snap.protocols.length, live_all: liveAll.length, comps: comparables.length, excluded: excluded.length, pre_total: preToken.length, ...tiers },
  };
}
R.Classify = { hasRecordedToken, brandKeyOf, structuralExclusionOf, classifyProtocolUniverse };
})(globalThis.VeridianRadar ||= {});
