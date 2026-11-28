// Token launch radar (Node 22, standard library only).
//
// Reads the sealed snapshot at /input/snapshot.json (or --input <file|dir>), projects it
// into the compact input text the dashboard ships (dashboard/z-inputs.js, generated
// here), values every pre-token protocol with the shared model in dashboard/model.js -
// the same file the page loads, so board and page run one code path - writes the ranked
// board to /output/board.json, copies dashboard/ and screenshots/ into /output, and
// writes /output/dossier.json with buildDossier from vendor/makefun-board.ts, byte for
// byte as the scorer rebuilds it.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
//
// The run is deterministic: the same snapshot bytes give the same output bytes.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, parseSnapshot, recordsNoToken, type Snapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const require = createRequire(import.meta.url);
// The shared model: plain JavaScript, loaded by this program and by the page alike.
const RadarModel = require('./dashboard/model.js');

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

// --- Project the snapshot into the dashboard's input text. -------------------------
// One record per line, fields split on '|' (dashboard/model.js parses the same text).
// Categories and chains ship once as dictionaries; protocols carry indexes into them.
// Pre-token protocols the eligibility rule screens out are not shipped - the header
// line carries their count - so every shipped record is one the page can value.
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
type PreFull = [string, string, number, number, number | null, string | null, number[]];
const preFull: PreFull[] = [];
const liveLines: string[] = [];
for (const p of snapshot.protocols) {
  const ci = p.category === null ? -1 : catIndex(p.category);
  if (recordsNoToken(p)) {
    // Dates ship as YYYYMMDD; every number ships at full precision, so the board the
    // page computes is the board this program writes, to the dollar.
    const chg = p.change_7d;
    const day = p.listed_at === null ? null : p.listed_at.replaceAll('-', '');
    preFull.push([p.slug, p.name, ci, p.tvl_usd, chg, day, p.chains.slice(0, 3).map(chainIndex)]);
  } else {
    liveLines.push(`L${p.name}|${blank(p.symbol)}|${ci}|${p.tvl_usd}|${blank(p.mcap_usd)}`);
  }
}
// The recorded protocols ship peers first, then by TVL: the model's evidence leads,
// so if the dossier's text cap ever trims this file's tail, what is trimmed is the
// smallest protocols that supply no ratio. (Parsing does not depend on the order.)
liveLines.sort((a, b) => {
  const fa = a.split('|');
  const fb = b.split('|');
  const peerA = Number(fa[4]) > 0 ? 0 : 1;
  const peerB = Number(fb[4]) > 0 ? 0 : 1;
  return peerA - peerB || Number(fb[3]) - Number(fa[3]);
});
const dictLines = [`C${cats.join('|')}`, `H${chains.join('|')}`, `W${snapshot.watchlist.join('|')}`];
const preLine = (r: PreFull): string => `P${r[0]}|${r[1]}|${r[2]}|${r[3]}|${blank(r[4])}|${blank(r[5])}|${r[6].join(',')}`;
// First pass with every pre-token record whole, so the shared rule itself - not a
// second copy of it here - decides which records the board needs in full. Screened-out
// records are not shipped; the A line carries their count.
const probeHead = `A${snapshot.as_of}|${snapshot.floor_usd}|0`;
const probe = RadarModel.parseInputs([probeHead, ...dictLines, ...preFull.map(preLine), ...liveLines].join('\n'));
const eligible: PreFull[] = [];
preFull.forEach((rec, i) => {
  const p = RadarModel.expandPre(probe, probe.pre[i]);
  if (RadarModel.isRadarEligible(p)) eligible.push(rec);
});
const headLine = `A${snapshot.as_of}|${snapshot.floor_usd}|${preFull.length - eligible.length}`;
const inputsText = [headLine, ...dictLines, ...eligible.map(preLine), ...liveLines].join('\n');
const inputs = RadarModel.parseInputs(inputsText);

const board = RadarModel.buildBoard(inputs);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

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
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
// The generated input file rides with the dashboard: the page parses these exact
// bytes, and the dossier's path order puts it last.
writeFileSync(
  join(out, 'dashboard', 'z-inputs.js'),
  '// Generated by main.ts from the sealed snapshot: the radar\u2019s inputs, projected\n' +
    '// compactly (dictionaries plus one delimited record per protocol, peers first).\n' +
    '// dashboard/model.js parses this text; board.json was built from the same bytes.\n' +
    `window.RADAR_INPUTS_TEXT = \`${inputsText}\`;\n`,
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

const watchlistRows = board.filter((r: { watchlist: boolean }) => r.watchlist).length;
process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows ranked (${watchlistRows} watchlist, ${board.length - watchlistRows} early)\n` +
    `token radar: wrote board.json, dashboard/ (with generated z-inputs.js), screenshots/ (${shots.length} images) and dossier.json under ${out}\n`,
);
