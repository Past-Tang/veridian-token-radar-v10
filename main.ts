// VERIDIAN — Token Launch Radar entrypoint (Node 22, standard library only, zero network).
//
// Reads /input/snapshot.json (or --input), executes the exact same modular core engine under
// dashboard/engine/ so Node and browser refit results match byte-for-byte via FNV-1a checksum,
// computes build-time out-of-sample evidence courts (LOO, walk-forward, 10-perm placebo,
// stratified 10-fold CV, 200-draw bootstrap) via lib/evidence-courts.ts, writes /output/board.json
// and /output/data.js, copies dashboard/ and screenshots/, and builds /output/dossier.json.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';
import { runEvidenceCourts } from './lib/evidence-courts.ts';
import { RADAR_TABLES } from './lib/tables.ts';

import './dashboard/engine/core-math.js';
import './dashboard/engine/classify-universe.js';
import './dashboard/engine/valuation-huber.js';
import './dashboard/engine/survival-hazard.js';
import './dashboard/engine/farm-planner.js';
import './dashboard/engine/pipeline.js';

interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

interface SnapshotDoc {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  implied_value_usd: number;
  farm_steps: string[];
  [key: string]: unknown;
}

interface RadarResult {
  checksum: string;
  marketMedian7d: number;
  counts: {
    total: number;
    pre_total: number;
    watchlist: number;
    off_list: number;
    early: number;
    live_all: number;
    comps: number;
    excluded: number;
  };
  comparables: Array<Record<string, unknown>>;
  liveClean: Array<Record<string, unknown>>;
  preToken: Array<Record<string, unknown>>;
  rows: Array<Record<string, unknown>>;
  board: BoardRow[];
}

interface VeridianNamespace {
  buildRadarModel: (snapshot: SnapshotDoc, config?: Record<string, number>, courts?: unknown) => RadarResult;
}

const here = fileURLToPath(new URL('.', import.meta.url));
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const DASHBOARD_CAPS = { max_files: 400, max_bytes: 4_194_304 };
const PLAIN_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function readCliArg(flag: string, fallback: string): string {
  const index = process.argv.indexOf(`--${flag}`);
  if (index >= 0 && index + 1 < process.argv.length) return process.argv[index + 1]!;
  const prefix = `--${flag}=`;
  const prefixed = process.argv.find((item) => item.startsWith(prefix));
  return prefixed === undefined ? fallback : prefixed.slice(prefix.length);
}

function parseSnapshot(raw: string): SnapshotDoc {
  const parsed = JSON.parse(raw) as Partial<SnapshotDoc>;
  if (!parsed || !Array.isArray(parsed.protocols) || !Array.isArray(parsed.watchlist)) {
    throw new Error('snapshot.json must carry protocols[] and watchlist[]');
  }
  if (typeof parsed.floor_usd !== 'number' || !Number.isFinite(parsed.floor_usd)) {
    throw new Error('snapshot.json must carry a finite floor_usd');
  }
  return {
    as_of: String(parsed.as_of || '2026-11-14'),
    source: String(parsed.source || 'DefiLlama sealed snapshot'),
    floor_usd: parsed.floor_usd,
    protocols: parsed.protocols,
    watchlist: parsed.watchlist,
  };
}

function validateBoard(board: BoardRow[], snapshot: SnapshotDoc): string | null {
  if (board.length < 100 || board.length > 4000) return `board row count ${board.length} outside [100, 4000]`;
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  let prevValue = Infinity;
  let minValue = Infinity;
  let maxValue = -Infinity;

  const sorted = board.slice().sort((a, b) => a.rank - b.rank);
  for (let i = 0; i < sorted.length; i++) {
    const row = sorted[i]!;
    if (!known.has(row.slug)) return `unknown slug ${row.slug}`;
    if (seen.has(row.slug)) return `duplicate slug ${row.slug}`;
    seen.add(row.slug);
    if (row.rank !== i + 1) return `non-contiguous rank ${row.rank}`;
    if (!Number.isSafeInteger(row.implied_value_usd) || row.implied_value_usd < 1 || row.implied_value_usd > 1e14) {
      return `invalid implied_value_usd ${row.implied_value_usd} on ${row.slug}`;
    }
    if (row.implied_value_usd > prevValue) return `implied_value_usd rises at rank ${row.rank} (${row.slug})`;
    prevValue = row.implied_value_usd;
    if (row.implied_value_usd < minValue) minValue = row.implied_value_usd;
    if (row.implied_value_usd > maxValue) maxValue = row.implied_value_usd;
    if (!Array.isArray(row.farm_steps) || row.farm_steps.length < 3 || row.farm_steps.length > 12) {
      return `farm_steps length invalid on ${row.slug}`;
    }
    for (const step of row.farm_steps) {
      const trimmed = typeof step === 'string' ? step.trim() : '';
      if (trimmed.length < 20 || trimmed.length > 600) return `farm step length ${trimmed.length} invalid on ${row.slug}`;
    }
  }
  if (minValue === maxValue) return 'all implied_value_usd values are identical';
  for (const slug of snapshot.watchlist) {
    if (!seen.has(slug)) return `missing watchlist protocol ${slug}`;
  }
  return null;
}

function copyTreeRecursive(fromDir: string, toDir: string): string[] {
  if (!existsSync(fromDir)) return [];
  mkdirSync(toDir, { recursive: true });
  const copied: string[] = [];
  const entries = readdirSync(fromDir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const src = join(fromDir, entry.name);
    const dst = join(toDir, entry.name);
    if (entry.isDirectory()) {
      for (const child of copyTreeRecursive(src, dst)) copied.push(`${entry.name}/${child}`);
    } else if (entry.isFile()) {
      copyFileSync(src, dst);
      copied.push(entry.name);
    }
  }
  return copied;
}

function copyFlatImages(fromDir: string, toDir: string): string[] {
  if (!existsSync(fromDir)) return [];
  mkdirSync(toDir, { recursive: true });
  const copied: string[] = [];
  const names = readdirSync(fromDir).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  for (const name of names) {
    if (name.startsWith('.')) continue;
    const src = join(fromDir, name);
    if (!statSync(src).isFile()) continue;
    copyFileSync(src, join(toDir, name));
    copied.push(name);
  }
  return copied;
}

function buildDataScript(snapshot: SnapshotDoc, model: RadarResult, courts: unknown): string {
  const manifest = {
    checksum: model.checksum,
    rows: model.board.length,
    watchlist: model.counts.watchlist,
    early: model.counts.early,
    off_list: model.counts.off_list,
    live: model.counts.live_all,
    excluded: model.counts.excluded,
    as_of: snapshot.as_of,
  };
  const safeJson = (obj: unknown): string => JSON.stringify(obj).replace(/<\//g, '<\\/');
  return `window.__RADAR_TABLES__=${safeJson(RADAR_TABLES)};\nwindow.__RADAR_SNAPSHOT__=${safeJson(snapshot)};\nwindow.__RADAR_MANIFEST__=${safeJson(manifest)};\nwindow.__RADAR_COURTS__=${safeJson(courts)};\n`;
}

const inputArg = readCliArg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`veridian: missing snapshot at ${inputFile}\n`);
  process.exit(2);
}

const outDir = readCliArg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const engine = (globalThis as unknown as { VeridianRadar?: VeridianNamespace }).VeridianRadar;
if (!engine || typeof engine.buildRadarModel !== 'function') {
  process.stderr.write('veridian: failed to initialize dashboard/engine pipeline\n');
  process.exit(1);
}

const baseModel = engine.buildRadarModel(snapshot);
const courts = runEvidenceCourts(
  baseModel.comparables as never,
  baseModel.liveClean as never,
  baseModel.preToken as never,
  baseModel.rows as never,
  baseModel.marketMedian7d,
);
const model = engine.buildRadarModel(snapshot, undefined, courts);

const board: BoardRow[] = model.rows.map((r) => {
  const farm = r.farm as { vd: string; be: number; hr: number; stepStrings: string[] };
  return {
    rank: r.rank as number,
    slug: r.slug as string,
    name: r.name as string,
    category: r.category as string,
    chains: r.chains as string[],
    tvl_usd: r.tvl_usd as number,
    change_7d: r.change_7d as number | null,
    listed_at: r.listed_at as string | null,
    tier: r.tier as string,
    if_live_usd: r.if_live_usd as number,
    readiness_24m: r.readiness_24m as number,
    implied_value_usd: r.implied_value_usd as number,
    verdict: farm.vd,
    breakeven_pool_pct: farm.be,
    net_hourly_usd: farm.hr,
    farm_steps: farm.stepStrings,
  };
});

const issue = validateBoard(board, snapshot);
if (issue !== null) {
  process.stderr.write(`veridian: board validation failed: ${issue}\n`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ as_of: snapshot.as_of, checksum: model.checksum, rows: board })}\n`);
writeFileSync(join(outDir, 'data.js'), buildDataScript(snapshot, { ...model, board }, courts));

const dashFiles = copyTreeRecursive(join(here, 'dashboard'), join(outDir, 'dashboard'));
const shotFiles = copyFlatImages(join(here, 'screenshots'), join(outDir, 'screenshots'));

if (shotFiles.length < 3 || shotFiles.length > 4) {
  process.stderr.write(`veridian: screenshots/ holds ${shotFiles.length} images (expected 3 or 4)\n`);
  process.exit(1);
}
for (const name of shotFiles) {
  if (!PLAIN_NAME.test(name)) {
    process.stderr.write(`veridian: invalid screenshot filename ${name}\n`);
    process.exit(1);
  }
}

const dossierBytes = buildDossier(outDir, {
  text_max_bytes: TEXT_MAX_BYTES,
  screenshots: SCREENSHOT_CAPS,
  dashboard: DASHBOARD_CAPS,
});
writeFileSync(join(outDir, 'dossier.json'), dossierBytes);

process.stdout.write(
  `veridian: ${model.counts.total} protocols -> ${model.counts.pre_total} ranked (${model.counts.watchlist} watchlist, ${model.counts.off_list} off-list, ${model.counts.early} early), ${model.counts.live_all} live (${model.counts.comps} comps), ${model.counts.excluded} excluded | checksum=${model.checksum}\n` +
    `veridian: wrote board.json, data.js, dashboard/ (${dashFiles.length} files), screenshots/ (${shotFiles.length} images), dossier.json (${dossierBytes.length} bytes)\n`,
);
