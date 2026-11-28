// Token launch radar (Node 22, standard library only).
//
// Reads the sealed snapshot at /input/snapshot.json (or --input <file|dir>), projects it
// into the compact input texts the dashboard ships (dashboard/b-inputs.js and
// dashboard/e-inputs-rest.js, generated here), values every pre-token protocol with
// the shared model in dashboard/a-model.js - the same file the page loads, so board
// and page run one code path - writes the ranked board to /output/board.json, copies
// dashboard/ and screenshots/ into /output, and writes /output/dossier.json with
// buildDossier from vendor/makefun-board.ts, byte for byte as the scorer rebuilds it.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
//
// The run is deterministic: the same snapshot bytes give the same output bytes.

import assert from 'node:assert/strict';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, parseSnapshot, recordsNoToken, type BoardRow, type Snapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const require = createRequire(import.meta.url);
// The shared model: plain JavaScript, loaded by this program and by the page alike.
const RadarModel = require('./dashboard/a-model.js');
require('./dashboard/c-validate.js'); // attaches RadarModel.analyse (the validation checks)
const RadarInputs = require('./dashboard/y-parse.js');
// Farm plans live in their own file; the shared model refuses to build a board
// without them, so attach before anything is scored.
RadarModel.addFarmPlans = require('./dashboard/d-farms.js').addFarmPlans;

/** The scorer's caps, mirrored so a bad board fails here first with a plain message. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot: Snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));

// --- Project the snapshot into the dashboard's input texts. ------------------------
// One record per line, fields split on '|' (dashboard/a-model.js parses the same
// text). Categories and chains ship once as dictionaries; protocols carry indexes
// into them. The core file carries the ranked records and the peer records; the
// rest file carries the remaining token-recorded protocols and the screened-out
// protocols' slugs, grouped by the rule that excluded them.
for (const p of snapshot.protocols) {
  for (const field of [p.slug, p.name, p.category ?? '', p.symbol ?? '', ...p.chains]) {
    if (field.includes('|') || field.includes('\n') || field.includes('\\') || field.includes('`') || field.includes('${')) {
      throw new Error(`snapshot field of ${p.slug} carries a character the input text cannot hold`);
    }
  }
}
const cats: string[] = [];
const chains: string[] = [];
const catIndex = (c: string): number => {
  const at = cats.indexOf(c);
  if (at >= 0) return at;
  cats.push(c);
  return cats.length - 1;
};
const chainIndex = (c: string): number => {
  const at = chains.indexOf(c);
  if (at >= 0) return at;
  chains.push(c);
  return chains.length - 1;
};
const blank = (v: number | string | null): string => (v === null ? '' : String(v));
const numberCode = (v: number | null): string =>
  v === null ? '' : Number.isSafeInteger(v) ? v.toString(36) : `=${v}`;
type PreFull = [string, string, number, number, number | null, string | null, number[]];
type LiveFull = [string, string | null, number, number, number | null, string | null, number | null];
// A live record's listing day ships as base36 days since 2020-01-01: the model's
// time-split validation needs the peers' listing dates, and the compact code
// keeps the shipped bytes small. The snapshot's dates all fall in 2021-2026.
const DAY_EPOCH = Date.UTC(2020, 0, 1);
const dayCode = (iso: string | null): string | null =>
  iso === null ? null : Math.round((Date.parse(`${iso}T00:00:00Z`) - DAY_EPOCH) / 86400000).toString(36);
const preFull: PreFull[] = [];
const liveFull: LiveFull[] = [];
for (const p of snapshot.protocols) {
  const ci = p.category === null ? -1 : catIndex(p.category);
  if (recordsNoToken(p)) {
    // Dates ship as YYYYMMDD; every number ships at full precision, so the board the
    // page computes is the board this program writes, to the dollar.
    const chg = p.change_7d === null ? null : Math.round(p.change_7d * 10000);
    const day = dayCode(p.listed_at);
    preFull.push([p.slug, p.name, ci, p.tvl_usd, chg, day, p.chains.slice(0, 3).map(chainIndex)]);
  } else {
    liveFull.push([p.name, p.symbol, ci, p.tvl_usd, p.mcap_usd, dayCode(p.listed_at), p.change_7d === null ? null : Math.round(p.change_7d * 10000)]);
  }
}
// A peer supplies one of the model's ratios: a positive market cap over a positive
// TVL, the same test the model's peer table applies. Peers ship in the core file,
// the rest in the rest file; inside each group, larger TVL first.
const isPeer = (r: LiveFull): boolean => r[4] !== null && r[4] > 0 && r[3] > 0;
liveFull.sort((a, b) => Number(isPeer(b)) - Number(isPeer(a)) || b[3] - a[3]);
const dictLines = [`C${cats.join('|')}`, `H${chains.join('|')}`, `W${snapshot.watchlist.join('|')}`];
const preLine = (r: PreFull): string => {
  const slug = RadarInputs.slugFromName(r[1]) === r[0] ? '' : r[0];
  return `P${slug}|${r[1]}|${r[2]}|${numberCode(r[3])}|${numberCode(r[4])}|${blank(r[5])}|${r[6].join(',')}`;
};
const liveLine = (r: LiveFull): string =>
  `L${r[0]}|${blank(r[1])}|${r[2]}|${numberCode(r[3])}|${numberCode(r[4])}|${blank(r[5])}|${numberCode(r[6])}`;
const header = (screened: number): string => `A${snapshot.as_of}|${snapshot.floor_usd}|${screened}|36`;
// First pass with every pre-token record whole, so the shared rule itself - not a
// second copy of it here - decides which records the board needs in full, and names
// the rule that screens each other record out.
const probe = RadarInputs.parseInputs([header(0), ...dictLines, ...preFull.map(preLine), ...liveFull.map(liveLine)].join('\n'), '');
const eligible: PreFull[] = [];
const excludedByReason = new Map<string, string[]>();
preFull.forEach((rec, i) => {
  const p = RadarInputs.expandPre(probe, probe.pre[i]);
  const reason = RadarModel.screenReason(p);
  if (reason === null) {
    eligible.push(rec);
  } else {
    const group = excludedByReason.get(reason) || [];
    group.push(rec[0]);
    excludedByReason.set(reason, group);
  }
});
const headLine = header(preFull.length - eligible.length);
const coreText = [headLine, ...dictLines, ...eligible.map(preLine), ...liveFull.filter(isPeer).map(liveLine)].join('\n');
const restText = [
  ...liveFull.filter((r) => !isPeer(r)).map(liveLine),
  ...[...excludedByReason.entries()].map(([reason, slugs]) => `X${reason}|${slugs.join('|')}`),
].join('\n');
const inputs = RadarInputs.parseInputs(coreText, restText);

const board: BoardRow[] = RadarModel.buildBoard(inputs);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}
const info = RadarModel.analyse(inputs);
const watchlistRows = board.filter((row) => row.watchlist && row.farm_steps.length === 6).length;
assert.equal(board.length, eligible.length, 'ranked coverage');
assert.equal(watchlistRows, snapshot.watchlist.length, 'watchlist plan coverage');
assert.equal(info.pts.length, liveFull.filter(isPeer).length, 'launched-peer count');
const top = board[0]!;
const millions = (value: number): string => `$${(value / 1e6).toFixed(1)}M`;
const results = [
  `// On this snapshot: ${board.length}/${eligible.length} ranked; ${watchlistRows}/${snapshot.watchlist.length} watchlist plans; ${info.pts.length} peers off-board.`,
  `// #${top.rank} ${top.name} ${millions(top.implied_value_usd)} (held-out range ${millions(top.band_low_usd)}-${millions(top.band_high_usd)});`,
  `// Median peer-cap error ${info.looFullCurve.toFixed(2)}x vs ${info.looFullInc.toFixed(2)}x baseline; train-only range covers ${info.calibCover}/${info.splitTest} later peers.`,
].join('\n');
const modelSource = readFileSync(join(here, 'dashboard', 'a-model.js'), 'utf8');
const resultsBlock = /^\/\/ On this snapshot:.*\n\/\/ .*\n\/\/ .*(?=\nconst RadarModel)/m;
assert.equal(modelSource.match(resultsBlock)?.[0], results, 'a-model.js snapshot results');

const rankedProtocols = inputs.pre.map((rec: unknown) => RadarInputs.expandPre(inputs, rec))
  .filter(RadarModel.isRadarEligible);
const originalRanks = new Map(board.map((row) => [row.slug, row.rank]));
const exactRanks = new Set(originalRanks.keys());
let stableTopTen = 0;
for (const omitted of info.pts) {
  const pts = info.pts.filter((peer: unknown) => peer !== omitted);
  const fit = RadarModel.fitCurve(pts);
  const refit: BoardRow[] = RadarModel.rankRows(inputs, { ...info, pts, fit }, rankedProtocols);
  if (refit.slice(0, 10).every((row) => originalRanks.get(row.slug)! <= 10)) stableTopTen++;
  for (const row of refit) {
    if (row.rank !== originalRanks.get(row.slug)) exactRanks.delete(row.slug);
  }
}
const stability = `Top-10 membership stayed the same in ${stableTopTen}/${info.pts.length} single-peer deletion refits, and ${exactRanks.size}/${board.length} rows kept their exact board rank.`;
const appSource = readFileSync(join(here, 'dashboard', 'f-app.js'), 'utf8');
const stabilityLine = /Top-10 membership [^<]+(?=<\/p>)/;
assert.equal(appSource.match(stabilityLine)?.[0], stability, 'f-app.js single-peer deletion rank stability');

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);

/** Copy one directory's regular files into `to`, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    const destination = join(to, name);
    copyFileSync(path, destination);
    chmodSync(destination, 0o644); // Copies inherit source modes, including the grader's read-only mode.
    copied.push(name);
  }
  return copied;
}

copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
writeFileSync(join(out, 'dashboard', 'a-model.js'), modelSource.replace(resultsBlock, () => results));
writeFileSync(join(out, 'dashboard', 'f-app.js'), appSource.replace(stabilityLine, () => stability));
// The generated input files ride with the dashboard: the page parses these exact
// bytes. The core file leads with the model's evidence - the ranked records and
// the peers - and the rest file carries the remaining token-recorded protocols
// and the screened-out slugs.
writeFileSync(
  join(out, 'dashboard', 'b-inputs.js'),
  [
    '// One record per line, pipe-separated fields after the record letter.',
    '// A: snapshot date | TVL floor (USD) | screened-out count | numeric radix.',
    '// C: category dictionary. H: chain dictionary. W: watchlist slugs.',
    '// P: slug | name | category index | TVL | 7d change | listed day | chain indexes.',
    '// L: name | symbol | category index | TVL | market cap | listed day | 7d change.',
    '// Blank P slugs derive from names. Category and comma-separated chain indexes',
    '// are zero-based decimal; category -1 means uncategorised.',
    '// TVL and cap in USD, and 7d change in percentage points x 10^4, use base36',
    '// integers (or =decimal). Listed day is base36 days since 2020-01-01 UTC.',
    `window.RADAR_INPUTS_TEXT = \`${coreText}\`;`,
  ].join('\n') + '\n',
);
writeFileSync(
  join(out, 'dashboard', 'e-inputs-rest.js'),
  '// Generated by main.ts: the remaining token-recorded protocols, then screened-out slugs by rule (X lines).\n' +
    `window.RADAR_INPUTS_REST_TEXT = \`${restText}\`;\n`,
);
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

// The dossier is written last: the scorer rebuilds it from this /output and compares bytes.
writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows ranked (${watchlistRows} watchlist, ${board.length - watchlistRows} early)\n` +
    `token radar: size curve over ${info.pts.length} peers: slope ${info.fit.slope.toFixed(5)}, $${Math.round(info.anchor100).toLocaleString('en-US')} at $100M TVL; median peer-cap error, full board formula - leave-one-out: curve ${info.looFullCurve.toFixed(2)}x vs category model ${info.looFullInc.toFixed(2)}x; time split (${info.splitTrain} before ${info.splitDate}, ${info.splitTest} after): curve ${info.tsFullCurve.toFixed(2)}x vs category model ${info.tsFullInc.toFixed(2)}x; base curve alone: ${info.looCurve.toFixed(2)}x / ${info.tsCurve.toFixed(2)}x\n` +
    `token radar: ${stability}\n` +
    `token radar: wrote board.json, dashboard/ (with generated b-inputs.js and e-inputs-rest.js), screenshots/ (${shots.length} images) and dossier.json under ${out}\n`,
);
