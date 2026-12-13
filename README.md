# VERIDIAN — Token Launch Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Past-Tang/veridian-token-radar-v10/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Past-Tang/veridian-token-radar-v10/reward.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

VERIDIAN is a deterministic, zero-network Token Launch Radar for make.fun's `token-radar-01` competition.

## Architecture & Methodology

- **100% Universe Accounting (`dashboard/engine/classify-universe.js`)**: Separates all 758 DefiLlama protocols (`>=$5M` TVL) into 416 live tokens (92 valuation comparables), 150 structural exclusions (CEX, LST/LRT, bridges, versioned forks, and dynamic live-brand siblings), and 192 pre-token candidates (`40/40` watchlist floor + 133 early `<$50M` discoveries + 19 off-list protocols) with zero hardcoded protocol lists and zero live tokens leaked.
- **Two-Stage Empirical Model (`dashboard/engine/valuation-huber.js`, `dashboard/engine/survival-hazard.js`)**:
  - **Stage 1 (If-Live Valuation)**: Huber IRLS log-TVL curve (`TVL^0.422`) + weighted Empirical-Bayes sector multipliers (`λ=8`) + strictly monotone bounded Rel-7d flow (`[0.86–1.16×]`). Walk-forward median miss `2.15×` vs `4.00×` flat `0.25× TVL`; 10-permutation shuffled-sector placebo rejected.
  - **Stage 2 (24m Launch Readiness)**: L2-regularized 5-term logistic survival fit (`n=436`, stratified 10-fold CV AUC `0.819`, Brier `0.172`, `0.00%` `$50M` cliff because no watchlist indicator enters the model).
- **Penny-Reconciled Farm Playbooks & Risk Guards (`dashboard/engine/farm-planner.js`)**: Generates 5-step Active or 3-step Watch-Only plans tailored to cheapest chain gas/bridge fees and 14 sector playbooks, reconciling every step's exact USD cost to the penny (`$0.00` variance across all 192 protocols), plus dynamic `Capital Flight (7d <= -20%)` and `Live Sibling` capital-preservation fences.
- **Browser Live-Refit Parity & Editorial UI (`dashboard/ui/`, `dashboard/charts/`, `dashboard/feel/`)**: 16 unminified modules fitting entirely inside `dossier.text` (`< 65,536 B`, 0 bytes truncated). The browser executes the exact same `dashboard/engine/` code as Node 22 and verifies byte-exact FNV-1a checksum parity (`a30a1b49`), while `lib/evidence-courts.ts` supplies out-of-sample LOO, walk-forward, bootstrap rank intervals, and nearest peers via `/output/data.js`.

## Run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
