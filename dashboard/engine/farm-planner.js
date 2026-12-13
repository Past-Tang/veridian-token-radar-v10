// Penny-reconciled costed farm planner, risk guards & 2D pool matrix.
((R) => {
'use strict';
const { CONST: C, MathUtil: M } = R, f1 = (n) => n.toFixed(1), f2 = (n) => n.toFixed(2);
const feeOf = (ch) => C.CHAIN_FEES[ch] || [0.06, 1.3], pbOf = (cat) => C.SECTOR_PLAYBOOKS[cat] || C.DEFAULT_PLAYBOOK;

function selectCheapestChain(chains) {
  const list = chains?.length ? chains : ['Ethereum'];
  let chain = list[0], fee = feeOf(chain), alt = list[1] || null;
  for (const ch of list) { const f = feeOf(ch); if (f[0] < fee[0]) { alt = chain; chain = ch; fee = f; } }
  return { chain, alt, txGas: fee[0], bridge: fee[1] };
}

function computeEconomics(tvl, ev, pb, ch, dep, pool, wks, tHr) {
  const sh = dep / Math.max(tvl, 1), br = M.round2(ch.bridge + ch.txGas * 2), dGas = M.round2(ch.txGas * 3);
  const slip = M.round2((dep * pb.slipBps) / 1e4), dStep = M.round2(br + slip + dGas);
  const cGas = M.round2(ch.txGas * wks), uGas = M.round2(ch.txGas * 2 + 0.4), gas = M.round2(br + dGas + cGas + uGas);
  const spread = Math.max(0, C.RISK_FREE_APR - pb.baseApr), carry = M.round2((dep * (spread / 100) * wks) / 52);
  const cost = M.round2(dStep + cGas + carry + uGas), cadMin = pb.wkMin * wks;
  const hrs = M.round2((55 + pb.setupMin + cadMin) / 60), net = M.round2(ev * pool * sh - cost);
  const hr = M.round2(net / Math.max(0.25, hrs)), den = Math.max(1e-9, ev * sh);
  return {
    bps: M.round3(sh * 1e4), br, dGas, slip, dStep, cGas, uGas, gas, carry, spread, cost, cadMin, hrs, net, hr,
    be: M.round2(Math.min(99.9, (cost / den) * 100)),
    hu: M.round2(Math.min(99.9, ((cost + tHr * hrs) / den) * 100)),
    apy: M.round2(((net / Math.max(1, dep)) * (52 / wks)) * 100),
  };
}

function buildCostedFarmPlan(r, cfg = {}) {
  const dep = cfg.deposit || 1e4, pool = cfg.poolShare ?? 0.075, wks = cfg.weeks || 12, tHr = cfg.targetHourly || 25;
  const pb = pbOf(r.category), ch = selectCheapestChain(r.chains);
  const e = computeEconomics(r.tvl_usd, r.implied_value_usd, pb, ch, dep, pool, wks, tHr);
  const g7 = r.change_7d, sib = Boolean(r.has_live_sibling), spk = g7 != null && g7 >= 200;

  let gd = null, vd = 'Skip', wMin = null;
  if (g7 != null && g7 <= -20) gd = `Capital Flight (${f1(g7)}% 7d)`;
  else if (sib) gd = `Sibling Token (${r.sibling_symbol})`;
  else if (e.hr >= tHr && e.be <= 5.5) vd = 'Prime Farm';
  else if (e.hr >= 10 && e.be <= 9) vd = 'Farm';
  else if (e.hr > 0) vd = 'Thin';
  else {
    const wt = computeEconomics(r.tvl_usd, r.implied_value_usd, pb, ch, 1e5, pool, wks, tHr);
    if (wt.hr >= 10 && wt.be <= 11) {
      vd = 'Whale Only';
      wMin = M.clamp(Math.ceil(((e.cost * 1.35) / Math.max(1e-6, (r.implied_value_usd * pool) / r.tvl_usd)) / 5e3) * 5e3, 25e3, 25e4);
    }
  }

  const wal = C.NON_EVM_WALLETS[ch.chain] || `${ch.chain} EVM`, depK = `$${(dep / 1e3).toFixed(dep % 1e3 ? 1 : 0)}K`;
  const tvlM = f1(r.tvl_usd / 1e6), flrM = f1((r.tvl_usd * 0.78) / 1e6), wo = vd === 'Skip', wHrs = M.round2((15 + wks * 3) / 60);
  const note = r.tier === 'off_list' ? ' Verify standalone.' : sib ? ` Split from ${r.sibling_symbol}?` : '';
  const pace = g7 != null && g7 <= -5 ? ` Split 50/50 W1-2 (${f1(g7)}%).` : '';
  const sgn = (v, d = 1) => `${v >= 0 ? '+' : '-'}$${Math.abs(v).toFixed(d)}`;

  const raw = wo ? [
    ['Day 0', 'Preservation Gate', 15, 0, `Hold $0 on ${r.name} — ${gd || `diluted at ${depK} (BE ${f1(e.be)}%, ${sgn(e.hr)}/h)`}; check ${pb.audit}.${note}`],
    [`Wks 1-${wks}`, 'TVL & Flow Watch', wks * 3, 0, `Track $${tvlM}M on ${ch.chain}; need 2w 7d >-5%, BE <6% & ${pb.exit} clear.`],
    [`Week ${wks}`, 'T-Bill Carry & Close', 0, 0, `Keep ${depK} in ${C.RISK_FREE_APR}% T-bills ($0.00 / ${wHrs}h vs -$${f2(e.cost)} avoided).`],
  ] : [
    ['Day 0', `Audit & ${ch.chain} Wallet`, 20, 0, `Verify ${r.name} (${r.slug}) tokenless, check ${pb.audit} & isolate ${wal}.${note}`],
    ['Day 1', `Fund & Deploy ${r.category}`, 15 + pb.setupMin, e.dStep, `Bridge ${depK} to ${ch.chain}${ch.alt ? ` (alt ${ch.alt})` : ''} & ${pb.deploy} (${e.bps.toFixed(3)} bps of $${tvlM}M; $${f2(e.br)} br + $${f2(e.slip)} slip + $${f2(e.dGas)} gas).${pace}`],
    [`Wks 1-${wks}`, 'Weekly Cadence', e.cadMin, e.cGas, `${pb.cadence} (${pb.wkMin}m/wk, ~$${f2(ch.txGas)}/tx) from one wallet.`],
    ['Ongoing', 'Carry & Exit Rules', 0, e.carry, `${pb.baseApr}% APR vs ${C.RISK_FREE_APR}% T-bill (${f2(e.spread)}% spread, ${wks}w); exit if TVL <$${flrM}M, 7d <=-20%, or ${pb.exit}.`],
    [`Week ${wks}`, 'Unwind & Reconcile', 20, e.uGas, `Exit & revoke; $${f2(e.cost)} / ${e.hrs}h (BE ${f2(e.be)}%, ${sgn(e.net, 2)} @${f1(pool * 100)}%).`],
  ];
  const steps = raw.map(([stage, title, minutes, costUsd, body]) => ({ stage, title, minutes, costUsd, text: `${stage} (${minutes ? `${minutes}m` : 'incl.'}, $${f2(costUsd)}): ${body}` }));
  return { chain: ch.chain, vd, gd, spk, wMin, wo, wHrs, baseApr: pb.baseApr, ...e, steps, stepStrings: steps.map((x) => x.text) };
}

function buildSensitivityMatrix(r, cfg = {}) {
  const wks = cfg.weeks || 12, tHr = cfg.targetHourly || 25, pb = pbOf(r.category), ch = selectCheapestChain(r.chains);
  const deposits = [2500, 1e4, 25e3, 5e4, 1e5], pools = [0, 0.05, 0.075, 0.1, 0.15];
  return { deposits, pools, grid: deposits.map((d) => pools.map((p) => computeEconomics(r.tvl_usd, r.implied_value_usd, pb, ch, d, p, wks, tHr))) };
}
R.Farm = { selectCheapestChain, computeEconomics, buildCostedFarmPlan, buildSensitivityMatrix };
})(globalThis.VeridianRadar ||= {});
