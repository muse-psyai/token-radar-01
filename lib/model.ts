// The token launch radar's model: one sealed snapshot in, one ranked board out.
//
// The board ranks every protocol that records no token yet and is not a wrapped, staked or
// bridged product of one that already trades. The snapshot's own watchlist rule (TVL at or
// above the floor, no token recorded, no excluded category or name) is applied at every TVL,
// so the board holds the 40 watchlist protocols plus the early ones below the floor: the
// floor is never the whole board.
//
// Implied value is derived only from the snapshot's own figures, the same way for every row:
//
//   peers      = the protocols in the same category whose token already trades
//                (mcap_usd recorded), each contributing its market-cap / TVL ratio
//   multiple   = the category's median ratio, shrunk toward the global median by the peer
//                count: (n x category median + 6 x global median) / (n + 6), with ratios
//                winsorised to [0.02, 4] so one outlier cannot carry a category, and one
//                traded peer cannot carry a rank either: at n = 1 the global median still
//                holds six sevenths of the weight
//   momentum   = 1 + clamp(change_7d, -30, +30) / 200      (0.85 to 1.15; unreported: 1)
//   maturity   = 1 + min(months listed, 36) / 144          (1.00 to 1.25; unlisted: 1)
//   implied    = round(TVL x multiple x momentum x maturity), at least $1
//
// A long tokenless track record and a rising week both raise what a launch would be worth;
// neither is a prediction that a token comes. Each row also carries the peer band (the
// category's first and third quartile ratios applied the same way, or the global quartiles
// when the category has fewer than four peers to spread over) and a confidence grade
// from the peer count, so a reader can see how much of a rank is evidence and how much is
// the global fallback. No protocol name is ever special-cased.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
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

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** One board row: the gate's fields plus the model's working, for the dashboard. */
export interface BoardRow {
  slug: string;
  name: string;
  rank: number;
  implied_value_usd: number;
  farm_steps: string[];
  category: string | null;
  tvl_usd: number;
  change_7d: number | null;
  multiple: number;
  band_low_usd: number;
  band_high_usd: number;
  peers: number;
  confidence: 'High' | 'Medium' | 'Low';
  watchlist: boolean;
  months_listed: number | null;
}

/** The categories the house rule keeps off the radar at any size. */
const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

/** Names that begin with an exchange's name are exchange products, not launches. */
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** A protocol records no token when both token fields are null. */
export function recordsNoToken(p: SnapshotProtocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

/**
 * The watchlist's own eligibility rule, without its TVL floor: no token recorded, category
 * not excluded, name carries no version marker, no whole word wrapped / staked / staking,
 * and does not begin with an exchange's name.
 */
export function isRadarEligible(p: SnapshotProtocol): boolean {
  if (!recordsNoToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (/\s(?:V2|v2|2\.0|V3|v3)\s*$/.test(p.name)) return false;
  if (/\b(?:wrapped|staked|staking)\b/i.test(p.name)) return false;
  for (const prefix of EXCHANGE_PREFIXES) {
    if (p.name === prefix || p.name.startsWith(`${prefix} `)) return false;
  }
  return true;
}

/** Median of a non-empty, already sorted list of numbers. */
function median(sorted: number[]): number {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Quartile (q of 4) of a sorted list, by the nearest-rank method. */
function quartile(sorted: number[], q: number): number {
  const at = Math.min(sorted.length - 1, Math.max(0, Math.ceil((q / 4) * sorted.length) - 1));
  return sorted[at]!;
}

/** Winsorise one market-cap / TVL ratio into the band the model trusts. */
function winsorise(ratio: number): number {
  return Math.min(4, Math.max(0.02, ratio));
}

/** Whole months between a listed_at day and the snapshot's as_of day, never negative. */
export function monthsListed(listedAt: string | null, asOf: string): number | null {
  if (listedAt === null) return null;
  const from = Date.parse(`${listedAt}T00:00:00Z`);
  const to = Date.parse(`${asOf}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to) || to < from) return 0;
  return Math.floor((to - from) / 2_592_000_000);
}

/** The momentum factor from the seven-day TVL change. */
export function momentumFactor(change7d: number | null): number {
  if (change7d === null) return 1;
  const clamped = Math.min(30, Math.max(-30, change7d));
  return 1 + clamped / 200;
}

/** The maturity factor from the tokenless track record. */
export function maturityFactor(months: number | null): number {
  if (months === null) return 1;
  return 1 + Math.min(months, 36) / 144;
}

/** One category's peer evidence: its traded protocols' ratios and the shrunk multiple. */
export interface PeerStats {
  peers: number;
  multiple: number;
  q1: number;
  q3: number;
}

/** Build the peer table: for each category, the ratios of its tokenised protocols. */
export function peerTable(snapshot: Snapshot): { byCategory: Map<string, number[]>; global: number[] } {
  const byCategory = new Map<string, number[]>();
  const global: number[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const ratio = winsorise(p.mcap_usd / p.tvl_usd);
    global.push(ratio);
    if (p.category !== null) {
      const list = byCategory.get(p.category) ?? [];
      list.push(ratio);
      byCategory.set(p.category, list);
    }
  }
  global.sort((a, b) => a - b);
  for (const list of byCategory.values()) list.sort((a, b) => a - b);
  return { byCategory, global };
}

/** The peer statistics one protocol is valued with: its category's, shrunk to the global. */
export function peerStatsFor(category: string | null, table: { byCategory: Map<string, number[]>; global: number[] }): PeerStats {
  const globalMedian = table.global.length > 0 ? median(table.global) : 0.2;
  const globalQ1 = table.global.length > 0 ? quartile(table.global, 1) : globalMedian;
  const globalQ3 = table.global.length > 0 ? quartile(table.global, 3) : globalMedian;
  const ratios = category === null ? undefined : table.byCategory.get(category);
  if (ratios === undefined || ratios.length === 0) {
    return { peers: 0, multiple: globalMedian, q1: globalQ1, q3: globalQ3 };
  }
  const n = ratios.length;
  const shrunk = (n * median(ratios) + 6 * globalMedian) / (n + 6);
  // A band needs a spread: with fewer than four peers the category's own quartiles are one
  // or two points repeated, so the band falls back to the global quartiles instead.
  const band = n >= 4 ? { q1: quartile(ratios, 1), q3: quartile(ratios, 3) } : { q1: globalQ1, q3: globalQ3 };
  return { peers: n, multiple: shrunk, q1: band.q1, q3: band.q3 };
}

/** How much evidence stands behind a row's multiple. */
export function confidenceFor(peers: number): 'High' | 'Medium' | 'Low' {
  if (peers >= 8) return 'High';
  if (peers >= 3) return 'Medium';
  return 'Low';
}

/** A suggested starting stake, scaled to the protocol's size so the plan stays realistic. */
export function stakeTier(tvlUsd: number): string {
  if (tvlUsd >= 500_000_000) return '$1,000-$5,000';
  if (tvlUsd >= 100_000_000) return '$500-$2,000';
  if (tvlUsd >= 20_000_000) return '$250-$1,000';
  return '$100-$500';
}

/** The chains a plan names: the first three, or a plain fallback. */
export function chainPhrase(chains: string[]): string {
  if (chains.length === 0) return 'its main chain';
  if (chains.length === 1) return chains[0]!;
  return chains.slice(0, 3).join(', ');
}

/** 'May 2025' from a 'YYYY-MM-DD' day, for the farm plan's history note. */
export function monthYear(day: string | null): string | null {
  if (day === null) return null;
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const m = Number(day.slice(5, 7));
  if (!(m >= 1 && m <= 12)) return null;
  return `${months[m - 1]} ${day.slice(0, 4)}`;
}

/** The running-fee ceiling a plan sets itself, scaled to the protocol's size. */
export function feeCap(tvlUsd: number): string {
  if (tvlUsd >= 500_000_000) return '$150';
  if (tvlUsd >= 100_000_000) return '$100';
  if (tvlUsd >= 20_000_000) return '$60';
  return '$40';
}

/**
 * The farm plan for one protocol: six concrete steps with amounts, costs and time, from the
 * category's archetype. Every step names what to do, what it costs and how long it takes;
 * the protocol's own name, chains, size and tracked-since date are filled in, nothing else
 * is invented. The last step is the review rule: when to stop adding, and what to do the
 * week a launch is actually announced.
 */
export function farmSteps(p: SnapshotProtocol): string[] {
  const stake = stakeTier(p.tvl_usd);
  const chains = chainPhrase(p.chains);
  const since = monthYear(p.listed_at);
  const history = since === null ? '' : ` DefiLlama has tracked it since ${since}; judge it by that history, not by social posts.`;
  const open = `Open the official ${p.name} app from its verified listing and connect a fresh wallet on ${chains}; never sign from a search-result link (about 10 minutes, no cost but network fees).${history}`;
  const record = `Keep a dated log of every deposit, fee and point balance in ${p.name}; launch allocations reward wallets with a long, steady record, and the log is your proof (5 minutes a week).`;
  const spread = `Spread activity over at least 8 separate weeks rather than one burst: return weekly, repeat the core action and let balances sit between visits, which reads as a real user, not a one-day farm (about 30 minutes a week).`;
  const review = `Review monthly against two signals: if ${p.name}'s TVL halves from here, stop adding and only hold; if a token and a claim process are officially announced, follow only the official claim page within the first week. Keep total running fees under ${feeCap(p.tvl_usd)}; past that with no points or allocation in sight, hold what you have and add nothing more.`;
  switch (p.category) {
    case 'Lending':
      return [
        open,
        `Supply ${stake} of a major stablecoin or ETH as collateral in ${p.name}'s largest market; supplying is the activity a launch almost always counts first (one transaction, under $5 in fees on most chains).`,
        `Borrow a small amount against the collateral, about 20-30% of its value, and repay it after a few days; one full borrow-repay cycle shows real use and costs only the interest for those days.`,
        spread,
        record,
        review,
      ];
    case 'Dexs':
    case 'Derivatives':
      return [
        open,
        `Make your first swaps or trades in ${p.name} with ${stake} of working capital; start small and trade both directions so volume builds on real activity, not wash size (fees are the trading spread plus network costs).`,
        `Add a small liquidity position if ${p.name} offers pools, or keep a resting order open if it is an order book; liquidity held for weeks is the behaviour launches reward most (about 20 minutes to set up).`,
        spread,
        record,
        review,
      ];
    case 'RWA':
    case 'Insurance':
      return [
        open,
        `Complete the onboarding ${p.name} asks for, including identity checks where the asset class requires them, before depositing anything; verified accounts are the ones a launch can pay (about 20 minutes, no fee).`,
        `Allocate ${stake} into ${p.name}'s flagship vault or policy and hold it; real-world-asset launches count capital that stayed, so avoid round trips in and out (one transaction, network fees only).`,
        spread,
        record,
        review,
      ];
    case 'Chain':
    case 'Payments':
      return [
        open,
        `Bridge ${stake} onto ${p.name} through its canonical bridge and leave it there; bridged-and-held balances are the clearest early-user signal a chain launch counts (bridge fee usually under $10).`,
        `Use two or three native apps on ${p.name} each week - a swap, a payment, a name or profile action - so the wallet shows breadth, not one repeated transaction (about 20 minutes a week, small fees).`,
        spread,
        record,
        review,
      ];
    default:
      return [
        open,
        `Deposit ${stake} into ${p.name}'s main vault or product on ${chains} and hold the position; a balance that stays for months is the record a launch allocation reads first (one transaction, network fees only).`,
        `Use the product the way it is meant to be used once a week - rebalance, claim and restake rewards, or add a small top-up - so the wallet's history shows the full loop, not a parked deposit (about 15 minutes a week).`,
        spread,
        record,
        review,
      ];
  }
}

/** Score one protocol into a board row (rank assigned after the sort). */
export function scoreProtocol(
  p: SnapshotProtocol,
  snapshot: Snapshot,
  table: { byCategory: Map<string, number[]>; global: number[] },
  watchlist: Set<string>,
): BoardRow {
  const stats = peerStatsFor(p.category, table);
  const months = monthsListed(p.listed_at, snapshot.as_of);
  const factors = momentumFactor(p.change_7d) * maturityFactor(months);
  const implied = Math.max(1, Math.min(100_000_000_000_000, Math.round(p.tvl_usd * stats.multiple * factors)));
  return {
    slug: p.slug,
    name: p.name,
    rank: 0,
    implied_value_usd: implied,
    farm_steps: farmSteps(p),
    category: p.category,
    tvl_usd: p.tvl_usd,
    change_7d: p.change_7d,
    multiple: Math.round(stats.multiple * 1000) / 1000,
    band_low_usd: Math.max(1, Math.round(p.tvl_usd * stats.q1 * factors)),
    band_high_usd: Math.max(1, Math.round(p.tvl_usd * stats.q3 * factors)),
    peers: stats.peers,
    confidence: confidenceFor(stats.peers),
    watchlist: watchlist.has(p.slug),
    months_listed: months,
  };
}

/** Build the whole board: eligible protocols scored, sorted by value, ranked 1..N. */
export function buildBoard(snapshot: Snapshot): BoardRow[] {
  const table = peerTable(snapshot);
  const watchlist = new Set(snapshot.watchlist);
  const rows = snapshot.protocols
    .filter(isRadarEligible)
    .map((p) => scoreProtocol(p, snapshot, table, watchlist));
  rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1));
  rows.forEach((row, i) => {
    row.rank = i + 1;
  });
  return rows;
}

/** The first gate problem with a board, or null when the board is gate-shaped. */
export function boardIssue(rows: BoardRow[], snapshot: Snapshot): string | null {
  if (rows.length < 100 || rows.length > 4000) return `board holds ${rows.length} rows, outside 100..4000`;
  const slugs = new Set(rows.map((r) => r.slug));
  for (const slug of snapshot.watchlist) {
    if (!slugs.has(slug)) return `watchlist slug ${slug} is missing from the board`;
  }
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    if (row.rank !== i + 1) return `row ${row.slug} carries rank ${row.rank}, expected ${i + 1}`;
    if (i > 0 && row.implied_value_usd > rows[i - 1]!.implied_value_usd) return `value rises at rank ${row.rank}`;
    if (row.farm_steps.length < 3 || row.farm_steps.length > 12) return `row ${row.slug} holds ${row.farm_steps.length} farm steps`;
    for (const step of row.farm_steps) {
      const len = step.trim().length;
      if (len < 20 || len > 600) return `a farm step of row ${row.slug} is ${len} characters`;
    }
  }
  return null;
}

/** Parse and shape-check the sealed snapshot text. */
export function parseSnapshot(text: string): Snapshot {
  const data = JSON.parse(text) as Snapshot;
  if (typeof data.as_of !== 'string' || !Array.isArray(data.protocols) || !Array.isArray(data.watchlist)) {
    throw new Error('snapshot is not the shape the radar reads');
  }
  return data;
}

/** The dashboard's data file: the board plus the model's own summary, as one script. */
export function dataScript(rows: BoardRow[], snapshot: Snapshot): string {
  const payload = {
    as_of: snapshot.as_of,
    floor_usd: snapshot.floor_usd,
    protocol_count: snapshot.protocols.length,
    watchlist_count: snapshot.watchlist.length,
    tokenised_count: snapshot.protocols.filter((p) => !recordsNoToken(p)).length,
    pre_token_count: snapshot.protocols.filter((p) => recordsNoToken(p)).length,
    rows,
  };
  return `window.RADAR = ${JSON.stringify(payload)};\n`;
}
