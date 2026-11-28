// Types and gate checks for the token launch radar.
//
// The model itself - eligibility, the size curve, values, farm plans - lives in
// dashboard/a-model.js, one file shared by this program and the dashboard page, so the
// values the page shows are computed by the same code that writes board.json. This
// file keeps the snapshot's shape, the board row's shape, and the check that a built
// board is gate-shaped before anything is written.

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

/** One board row, as dashboard/a-model.js scores it and board.json carries it. */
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
  confidence: 'Dense' | 'Moderate' | 'Sparse';
  watchlist: boolean;
  months_listed: number | null;
}

/** A protocol records no token when both token fields are null. */
export function recordsNoToken(p: SnapshotProtocol): boolean {
  return p.gecko_id === null && p.symbol === null;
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
