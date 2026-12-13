// VERIDIAN — Static execution fee & 14-sector playbook dictionaries (loaded via data.js).

export interface SectorPlaybook {
  slipBps: number;
  baseApr: number;
  setupMin: number;
  wkMin: number;
  audit: string;
  deploy: string;
  cadence: string;
  exit: string;
}

export const CHAIN_FEES: Record<string, [number, number]> = {};
for (const [gas, bridge, names] of [
  [5.5, 9.5, 'Ethereum'], [3, 5.5, 'Bitcoin'], [0.4, 1.6, 'Tron'], [0.3, 2.2, 'Bittensor'],
  [0.18, 1.5, 'Arbitrum'], [0.16, 1.6, 'Avalanche'], [0.14, 1.3, 'Binance'], [0.12, 1.5, 'Optimism,Linea,Scroll'],
  [0.1, 1.6, 'Starknet'], [0.09, 1.3, 'Base'], [0.08, 1.4, 'Mantle,Berachain'], [0.05, 1.1, 'Polygon'],
  [0.04, 1.2, 'Hyperliquid L1,Plasma'], [0.04, 1.1, 'Aleo'], [0.03, 1.2, 'Monad'], [0.03, 1.1, 'Flare,Sonic'],
  [0.02, 0.9, 'Solana'], [0.02, 1, 'Sui,Aptos,Ripple'], [0.01, 0.9, 'Stellar,Algorand'],
] as Array<[number, number, string]>) {
  for (const ch of names.split(',')) CHAIN_FEES[ch] = [gas, bridge];
}

export const NON_EVM_WALLETS: Record<string, string> = {
  Solana: 'Phantom/SOL', Sui: 'Sui Move/SUI', Aptos: 'Petra/APT', Aleo: 'Leo/ALEO',
  Stellar: 'Lobstr/XLM', Algorand: 'Pera/ALGO', Ripple: 'Xaman/XRP', Tron: 'TronLink/TRX',
  Bitcoin: 'native BTC', Bittensor: 'Subtensor/TAO', Starknet: 'Argent/STRK',
};

const parsePb = (row: string): [string, SectorPlaybook] => {
  const [k, s, a, su, wk, audit, deploy, cadence, exit] = row.split('|') as string[];
  return [k!, { slipBps: +s!, baseApr: +a!, setupMin: +su!, wkMin: +wk!, audit: audit!, deploy: deploy!, cadence: cadence!, exit: exit! }];
};

export const SECTOR_PLAYBOOKS: Record<string, SectorPlaybook> = Object.fromEntries([
  'Risk Curators|3|3.1|30|6|curator caps & markets|Deposit USDC in capped vault|Audit caps & util weekly|market pauses exits',
  'Lending|3|3.2|30|6|oracles & borrow caps|Supply stables (<40% LTV)|Keep HF >1.9 & util <90%|util >92% or bad debt',
  'Dexs|8|2.3|40|10|fee depth & IL risk|Seed wide LP + 2 swaps/wk|Rebalance monthly; fees >IL|IL beats fees >1.5%',
  'Derivatives|10|1.5|45|12|margin, funding & ADL|Post USDC & hedged <1.5x perps|Rebalance delta 2x/wk|funding >12% APR',
  'RWA|3|3.6|35|5|KYC, reserves & T+1 SLA|Mint treasury RWA receipt|Hold receipt; verify reserves|queue >T+5 or <3.5%',
  'Onchain Capital Allocator|3|3.0|30|6|venue weights & exit SLA|Deposit in allocator vault|Audit venues & NAV weekly|receipt >1% off NAV',
  'CDP|4|2.5|35|8|LTV, fees & peg|Open <45% CDP & stake stable|Hold CR >195% & check peg|stable >1.5% off peg',
  'Basis Trading|4|3.7|30|7|hedge venue & 7d queue|Stake delta-neutral basis vault|Track 8h funding weekly|14d funding <0',
  'Restaking|4|2.8|30|7|slashing & unbond queue|Deposit LST to top operator|Audit slashing bi-weekly|unbond queue >14d',
  'Collateral Markets|4|2.7|30|7|curator & resolver SLA|Supply LST in vetted vault|Audit resolver weekly|exit queue >14d',
  'Prediction Market|12|0.6|45|12|oracle rules & spreads|Quote 2-sided USDC near 50/50|Refresh quotes 3x/wk|spreads >2%',
  'Yield Aggregator|3|3.0|30|6|harvest fees & liquidity|Deposit auto-compound vault|Verify harvest & TVL weekly|yield drops >40%',
  'Yield|4|3.1|30|7|points locks & maturity|Supply liquid points pool|Track points depth weekly|points dilute',
  'Chain|6|1.5|40|10|bridge caps & native apps|Bridge canonically to 3 apps|Run weekly swap & lend txs|bridge exit stalls',
].map(parsePb));

export const DEFAULT_PLAYBOOK: SectorPlaybook = {
  slipBps: 4, baseApr: 2.8, setupMin: 35, wkMin: 7,
  audit: 'audits & queue', deploy: 'Deposit primary vault', cadence: 'Audit weekly', exit: 'liquidity thins',
};
export const BRAND_STOPWORDS = 'defi meta open prime super hyper multi omni chain crypto token vault yield stake swap lend cash coin ether bitcoin liquid global digital capital finance protocol network market usdc usdt the dao'.split(' ');
export const EXCHANGE_PREFIXES = 'binance coinbase bybit kraken bitget okx bitfinex gemini'.split(' ');
export const RADAR_TABLES = { CHAIN_FEES, NON_EVM_WALLETS, SECTOR_PLAYBOOKS, DEFAULT_PLAYBOOK, BRAND_STOPWORDS, EXCHANGE_PREFIXES };
(globalThis as unknown as { __RADAR_TABLES__: unknown }).__RADAR_TABLES__ = RADAR_TABLES;
