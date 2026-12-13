// Model constants, exclusion rules, math utilities, Gaussian solver & FNV-1a.
((R) => {
'use strict';
const T = globalThis.__RADAR_TABLES__ || {};
R.CONST = {
  RISK_FREE_APR: 4.25, EB_SECTOR_PRIOR: 8, SURVIVAL_RIDGE: 2.5, UNKNOWN_AGE_DAYS: 1850, HORIZON_DAYS: 730,
  EXCLUSION_CATEGORIES: new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']),
  EXCHANGE_PREFIXES: T.EXCHANGE_PREFIXES || [], BRAND_STOPWORDS: new Set(T.BRAND_STOPWORDS || []),
  CHAIN_FEES: T.CHAIN_FEES || {}, NON_EVM_WALLETS: T.NON_EVM_WALLETS || {},
  SECTOR_PLAYBOOKS: T.SECTOR_PLAYBOOKS || {}, DEFAULT_PLAYBOOK: T.DEFAULT_PLAYBOOK,
  VERSION_RE: /\s+(?:v\d+(?:\.\d+)*|\d+\.\d+)$/i, WRAPPED_RE: /\b(?:wrapped|staked|staking)\b/i,
};

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const sigmoid = (z) => 1 / (1 + Math.exp(-clamp(z, -25, 25)));
const logTvlRatio = (tvl) => Math.log(Math.max(tvl, 1) / 50e6);
const round2 = (v) => Math.round(v * 100) / 100, round3 = (v) => Math.round(v * 1e3) / 1e3;
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const bySlug = (a, b) => (a.slug < b.slug ? -1 : 1);

function median(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : 0.5 * (s[m - 1] + s[m]);
}
function quantile(s, q) {
  if (!s.length) return 0;
  const p = clamp(q, 0, 1) * (s.length - 1), i = Math.floor(p);
  return s[i] + (p - i) * (s[Math.min(s.length - 1, i + 1)] - s[i]);
}
function solveLinearSystem(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]), x = Array(n).fill(0);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = Math.abs(M[c][c]) < 1e-12 ? 1e-12 : M[c][c];
    for (let r = c + 1; r < n; r++) { const f = M[r][c] / d; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / (Math.abs(M[r][r]) < 1e-12 ? 1e-12 : M[r][r]);
  }
  return x;
}
function fnv1aHex(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}
R.MathUtil = { clamp, sigmoid, logTvlRatio, round2, round3, dot, bySlug, median, quantile, solveLinearSystem, fnv1aHex };
})(globalThis.VeridianRadar ||= {});
