// The token launch radar's model, shared by the page and the program: main.ts
// (Node) and this page load this same file, so the values the page shows are
// computed here from the shipped inputs (b-inputs.js, e-inputs-rest.js; parsed
// by y-parse.js), never copied from a table the reader cannot check.
//   peers  = token-recorded protocols with a usable cap (128 on this snapshot)
//   curve  = a Theil-Sen fit of log(market cap) on log(TVL) over the peers:
//            median pairwise slope, then median residual intercept. A constant
//            multiple cannot hold across sizes - ten times the TVL is worth
//            about 3.6x as much, not ten times - so each row's multiple is the
//            curve's value at its own TVL, divided by that TVL.
//   momentum = 1 + clamp(change_7d, -30, +30) / 200 (0.85-1.15; none: 1)
//   maturity = 1 + min(months tracked, 36) / 144    (1.00-1.25; none: 1)
//   implied  = round(curve(TVL) x momentum x maturity), at least $1
// Each row also carries a held-out range (the central half of the curve's
// leave-one-out prediction ratios on the peers) and a confidence grade counting
// peers of comparable size (TVL within x1.5). The previous model - a category
// median multiple shrunk to the global median - is kept only as the comparator
// in the validation checks (c-validate.js, which attaches analyse()
// to this same model). No name is special-cased.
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

  function peerPoints(inputs) {
    const pts = [];
    for (const rec of inputs.live) {
      const p = RI.expandLive(inputs, rec);
      if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
      pts.push({ name: p.name, category: p.category, tvl: p.tvl_usd, mcap: p.mcap_usd, listed_at: p.listed_at });
    }
    return pts;
  }

  function fitCurve(pts) {
    const xy = pts.map((p) => [Math.log(p.tvl), Math.log(p.mcap)]);
    const slopes = [];
    for (let i = 0; i < xy.length; i++) for (let j = i + 1; j < xy.length; j++) {
      const dx = xy[j][0] - xy[i][0];
      if (dx !== 0) slopes.push((xy[j][1] - xy[i][1]) / dx);
    }
    slopes.sort((a, b) => a - b);
    const slope = median(slopes);
    const intercept = median(xy.map(([x, y]) => y - slope * x).sort((a, b) => a - b));
    return { slope, intercept };
  }
  function curveAt(fit, tvl) { return Math.exp(fit.intercept + fit.slope * Math.log(tvl)); }

  function neighbours(pts, tvl) {
    let n = 0;
    for (const p of pts) if (p.tvl >= tvl / 1.5 && p.tvl <= tvl * 1.5) n++;
    return n;
  }
  function confidenceFor(n) { return n >= 20 ? 'High' : n >= 8 ? 'Medium' : 'Low'; }

  // Score one protocol into a board row.
  function scoreProtocol(p, inputs, ctx, watchlist) {
    const base = curveAt(ctx.fit, p.tvl_usd);
    const months = monthsListed(p.listed_at, inputs.as_of);
    const factors = momentumFactor(p.change_7d) * maturityFactor(months);
    const implied = Math.max(1, Math.min(100000000000000, Math.round(base * factors)));
    const near = neighbours(ctx.pts, p.tvl_usd);
    return { slug: p.slug, name: p.name, rank: 0, implied_value_usd: implied,
      farm_steps: self.farmSteps(p), category: p.category, tvl_usd: p.tvl_usd,
      change_7d: p.change_7d, multiple: Math.round((base / p.tvl_usd) * 1000) / 1000,
      band_low_usd: Math.max(1, Math.round(implied * ctx.bandQ1)),
      band_high_usd: Math.max(1, Math.round(implied * ctx.bandQ3)),
      peers: near, confidence: confidenceFor(near),
      watchlist: watchlist.has(p.slug), months_listed: months };
  }

  function buildBoard(inputs) {
    if (self === null || typeof self.farmSteps !== 'function') {
      throw new Error('z-farms.js must be loaded before buildBoard: no farmSteps attached');
    }
    if (typeof self.analyse !== 'function') {
      throw new Error('c-validate.js must be loaded before buildBoard: no analyse attached');
    }
    const ctx = self.analyse(inputs);
    const watchlist = new Set(inputs.watchlist);
    const rows = inputs.pre.map((rec) => RI.expandPre(inputs, rec)).filter(isRadarEligible)
      .map((p) => scoreProtocol(p, inputs, ctx, watchlist));
    rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1));
    rows.forEach((row, i) => { row.rank = i + 1; });
    return rows;
  }

  // Detail-view context: the category's traded peers, and the nearest in size.
  function categoryPeers(inputs, category) {
    return peerPoints(inputs).filter((p) => p.category === category)
      .map((p) => ({ name: p.name, tvl: p.tvl, mcap: p.mcap, ratio: p.mcap / p.tvl }))
      .sort((a, b) => a.ratio - b.ratio);
  }
  function nearestPeers(inputs, tvl, k) {
    return peerPoints(inputs)
      .map((p) => ({ name: p.name, tvl: p.tvl, mcap: p.mcap, ratio: p.mcap / p.tvl, d: Math.abs(Math.log(p.tvl / tvl)) }))
      .sort((a, b) => a.d - b.d).slice(0, k);
  }

  self = { screenReason, isRadarEligible, monthsListed, momentumFactor, maturityFactor, buildBoard, peerPoints, fitCurve, curveAt, median, quartile, categoryPeers, nearestPeers, analyse: null, farmSteps: null };
  return self;
})();
if (typeof module !== 'undefined' && module.exports) module.exports = RadarModel;
if (typeof window !== 'undefined') window.RadarModel = RadarModel;
