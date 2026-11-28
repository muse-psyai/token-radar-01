// The token launch radar's model, shared by the page and the program: main.ts
// (Node) and this page load this same file, so the values the page shows are
// computed here from the shipped inputs (b-inputs.js, e-inputs-rest.js; parsed
// by y-parse.js), never copied from a table the reader cannot check. Implied
// value, the same way for every row, from the snapshot's own figures:
//   peers    = the same category's protocols whose token already trades (a
//              positive market cap is recorded), each contributing mcap / TVL
//   multiple = the category's median ratio shrunk toward the global median by
//              the peer count, (n x category median + 6 x global median)/(n + 6),
//              ratios winsorised to [0.02, 4]; at n = 1 the global median still
//              holds six sevenths of the weight, so one peer cannot carry a rank
//   momentum = 1 + clamp(change_7d, -30, +30) / 200 (0.85-1.15; none: 1)
//   maturity = 1 + min(months tracked, 36) / 144    (1.00-1.25; none: 1)
//   implied  = round(TVL x multiple x momentum x maturity), at least $1
// Each row also carries the peer band (category quartiles, or the global
// quartiles under four peers) and a confidence grade. No name is special-cased.
const RadarModel = (() => {
  const RI = typeof window !== 'undefined' ? window.RadarInputs : require('./y-parse.js');
  const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
  const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
  let self = null;

  // The radar's own eligibility rule, applied at every TVL (coverage is then
  // counted against the snapshot's own watchlist). First matching rule or null.
  function screenReason(p) {
    if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return 'Excluded category: ' + p.category;
    if (/\s(?:V2|v2|2\.0|V3|v3)\s*$/.test(p.name)) return 'Name marks a later version';
    if (/\b(?:wrapped|staked|staking)\b/i.test(p.name)) return 'Name says wrapped or staked';
    for (const prefix of EXCHANGE_PREFIXES) {
      if (p.name === prefix || p.name.startsWith(prefix + ' ')) return 'Name begins with an exchange';
    }
    return null;
  }
  function isRadarEligible(p) { return screenReason(p) === null; }

  function median(sorted) {
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2; }
  function quartile(sorted, q) {
    const at = Math.min(sorted.length - 1, Math.max(0, Math.ceil((q / 4) * sorted.length) - 1));
    return sorted[at]; }
  function winsorise(ratio) { return Math.min(4, Math.max(0.02, ratio)); }
  function monthsListed(listedAt, asOf) {
    if (listedAt === null) return null;
    const from = Date.parse(listedAt + 'T00:00:00Z');
    const to = Date.parse(asOf + 'T00:00:00Z');
    if (Number.isNaN(from) || Number.isNaN(to) || to < from) return 0;
    return Math.floor((to - from) / 2592000000);
  }
  function momentumFactor(change7d) {
    if (change7d === null) return 1;
    return 1 + Math.min(30, Math.max(-30, change7d)) / 200;
  }
  function maturityFactor(months) {
    if (months === null) return 1;
    return 1 + Math.min(months, 36) / 144;
  }

  // The peer table: each category's winsorised ratios, with names for display.
  function peerTable(inputs) {
    const byCategory = new Map();
    const global = [];
    for (const rec of inputs.live) {
      const p = RI.expandLive(inputs, rec);
      if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
      const entry = { name: p.name, ratio: winsorise(p.mcap_usd / p.tvl_usd) };
      global.push(entry);
      if (p.category !== null) {
        const list = byCategory.get(p.category) || [];
        list.push(entry);
        byCategory.set(p.category, list);
      }
    }
    const byRatio = (a, b) => a.ratio - b.ratio;
    global.sort(byRatio);
    for (const list of byCategory.values()) list.sort(byRatio);
    return { byCategory, global };
  }

  function statsFrom(ratios, global) {
    const g = global.map((e) => e.ratio);
    const globalMedian = g.length > 0 ? median(g) : 0.2;
    const globalQ1 = g.length > 0 ? quartile(g, 1) : globalMedian;
    const globalQ3 = g.length > 0 ? quartile(g, 3) : globalMedian;
    if (ratios.length === 0) return { peers: 0, multiple: globalMedian, q1: globalQ1, q3: globalQ3, catMedian: null, globalMedian };
    const n = ratios.length;
    const catMedian = median(ratios);
    const multiple = (n * catMedian + 6 * globalMedian) / (n + 6);
    const band = n >= 4 ? { q1: quartile(ratios, 1), q3: quartile(ratios, 3) } : { q1: globalQ1, q3: globalQ3 };
    return { peers: n, multiple, q1: band.q1, q3: band.q3, catMedian, globalMedian };
  }

  function peerStatsFor(category, table) {
    const entries = category === null ? [] : (table.byCategory.get(category) || []);
    const stats = statsFrom(entries.map((e) => e.ratio), table.global);
    stats.peerNames = entries.map((e) => ({ name: e.name, ratio: e.ratio }));
    return stats;
  }

  // The same statistics with the category's largest-ratio peer removed from
  // BOTH pools (the category's list and the global prior), not half out.
  function peerStatsWithoutLargest(category, table) {
    const entries = (category === null ? [] : (table.byCategory.get(category) || [])).slice();
    if (entries.length === 0) return null;
    const largest = entries[entries.length - 1];
    entries.splice(entries.length - 1, 1);
    const global = table.global.filter((e) => e !== largest);
    return statsFrom(entries.map((e) => e.ratio), global);
  }

  function confidenceFor(peers) { return peers >= 8 ? 'High' : peers >= 3 ? 'Medium' : 'Low'; }

  // Score one protocol into a board row; the multiple is rounded for display.
  function scoreProtocol(p, inputs, table, watchlist) {
    const stats = peerStatsFor(p.category, table);
    const months = monthsListed(p.listed_at, inputs.as_of);
    const factors = momentumFactor(p.change_7d) * maturityFactor(months);
    const implied = Math.max(1, Math.min(100000000000000, Math.round(p.tvl_usd * stats.multiple * factors)));
    return { slug: p.slug, name: p.name, rank: 0, implied_value_usd: implied,
      farm_steps: self.farmSteps(p), category: p.category, tvl_usd: p.tvl_usd,
      change_7d: p.change_7d, multiple: Math.round(stats.multiple * 1000) / 1000,
      band_low_usd: Math.max(1, Math.round(p.tvl_usd * stats.q1 * factors)),
      band_high_usd: Math.max(1, Math.round(p.tvl_usd * stats.q3 * factors)),
      peers: stats.peers, confidence: confidenceFor(stats.peers),
      watchlist: watchlist.has(p.slug), months_listed: months };
  }

  function buildBoard(inputs) {
    if (self === null || typeof self.farmSteps !== 'function') {
      throw new Error('z-farms.js must be loaded before buildBoard: no farmSteps attached');
    }
    const table = peerTable(inputs);
    const watchlist = new Set(inputs.watchlist);
    const rows = inputs.pre.map((rec) => RI.expandPre(inputs, rec)).filter(isRadarEligible)
      .map((p) => scoreProtocol(p, inputs, table, watchlist));
    rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1));
    rows.forEach((row, i) => { row.rank = i + 1; });
    return rows;
  }

  self = { screenReason, isRadarEligible, peerTable, peerStatsFor, peerStatsWithoutLargest, monthsListed, momentumFactor, maturityFactor, buildBoard, farmSteps: null };
  return self;
})();
if (typeof module !== 'undefined' && module.exports) module.exports = RadarModel;
if (typeof window !== 'undefined') window.RadarModel = RadarModel;
