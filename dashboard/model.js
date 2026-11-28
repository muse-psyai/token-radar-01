// The token launch radar's model, shared by the page and the program: main.ts (Node)
// and this page load this same file, so the values the page shows are computed here
// from the shipped inputs (z-inputs.js), never copied from a table the reader cannot
// check. Implied value, the same way for every row, from the snapshot's own figures:
//   peers    = protocols in the same category whose token already trades (a positive
//              market cap is recorded), each contributing its market-cap / TVL ratio
//   multiple = the category's median ratio shrunk toward the global median by the peer
//              count, (n x category median + 6 x global median) / (n + 6), ratios
//              winsorised to [0.02, 4]; at n = 1 the global median still holds six
//              sevenths of the weight, so one traded peer cannot carry a rank
//   momentum = 1 + clamp(change_7d, -30, +30) / 200   (0.85 to 1.15; unreported: 1)
//   maturity = 1 + min(months listed, 36) / 144       (1.00 to 1.25; unlisted: 1)
//   implied  = round(TVL x multiple x momentum x maturity), at least $1
// Each row also carries the peer band (the category's quartile ratios applied the same
// way, or the global quartiles with fewer than four peers) and a confidence grade from
// the peer count. No protocol name is ever special-cased.
const RadarModel = (() => {
  const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
  const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

  // The inputs ship as delimited text (z-inputs.js), parsed here so the page and the
  // program read the same bytes. One record per line, fields split on '|' (no name or
  // slug in the snapshot contains one):
  //   A<as_of>|<floor_usd>|<screened-out count>     C<category>|...     H<chain>|...
  //   W<watchlist slug>|...
  //   P<slug>|<name>|<category index>|<tvl>|<change_7d>|<listed YYYYMMDD>|<chain indexes>
  //   L<name>|<symbol>|<category index>|<tvl>|<market cap>
  // An empty field is null. P records expand to positional arrays before use; the
  // protocols the rule screens out are not shipped (only their count, in the A line).
  function parseInputs(text) {
    const inputs = { as_of: null, floor_usd: 0, screened_count: 0, cats: [], chains: [], watchlist: [], pre: [], live: [] };
    const num = (s) => (s === '' ? null : Number(s));
    const day = (s) => (s === '' ? null : s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8));
    for (const line of text.split('\n')) {
      if (line === '') continue;
      const f = line.slice(1).split('|');
      switch (line[0]) {
        case 'A': inputs.as_of = f[0]; inputs.floor_usd = Number(f[1]); inputs.screened_count = Number(f[2]); break;
        case 'C': inputs.cats = f; break;
        case 'H': inputs.chains = f; break;
        case 'W': inputs.watchlist = f; break;
        case 'P': inputs.pre.push([f[0], f[1], Number(f[2]), Number(f[3]), num(f[4]), day(f[5]), f[6] === '' ? [] : f[6].split(',').map(Number)]); break;
        case 'L': inputs.live.push([f[0], f[1] === '' ? null : f[1], Number(f[2]), Number(f[3]), num(f[4])]); break;
      }
    }
    return inputs;
  }

  function expandPre(inputs, rec) {
    return {
      slug: rec[0], name: rec[1],
      category: rec[2] < 0 ? null : inputs.cats[rec[2]],
      chains: rec[6].map((i) => inputs.chains[i]),
      tvl_usd: rec[3], change_7d: rec[4], mcap_usd: null,
      listed_at: rec[5], gecko_id: null, symbol: null,
    };
  }
  function expandLive(inputs, rec) {
    return {
      slug: null, name: rec[0], symbol: rec[1],
      category: rec[2] < 0 ? null : inputs.cats[rec[2]],
      chains: [], tvl_usd: rec[3], change_7d: null, mcap_usd: rec[4],
      listed_at: null, gecko_id: null,
    };
  }

  // The radar's eligibility rule, without the watchlist's TVL floor: category not
  // excluded, no version marker in the name, no whole word wrapped / staked / staking,
  // and the name does not begin with an exchange's name. (Every pre record records no
  // token by construction; the snapshot's own watchlist array, shipped in the inputs,
  // decides coverage - it is DefiLlama's list, not re-derived here.)
  function isRadarEligible(p) {
    if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
    if (/\s(?:V2|v2|2\.0|V3|v3)\s*$/.test(p.name)) return false;
    if (/\b(?:wrapped|staked|staking)\b/i.test(p.name)) return false;
    for (const prefix of EXCHANGE_PREFIXES) {
      if (p.name === prefix || p.name.startsWith(prefix + ' ')) return false;
    }
    return true;
  }

  function median(sorted) {
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }
  function quartile(sorted, q) {
    const at = Math.min(sorted.length - 1, Math.max(0, Math.ceil((q / 4) * sorted.length) - 1));
    return sorted[at];
  }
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

  // The peer table: for each category, the winsorised ratios of its traded protocols,
  // each with the protocol's name so a detail view can name the evidence.
  function peerTable(inputs) {
    const byCategory = new Map();
    const global = [];
    for (const rec of inputs.live) {
      const p = expandLive(inputs, rec);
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
    const band = n >= 4
      ? { q1: quartile(ratios, 1), q3: quartile(ratios, 3) }
      : { q1: globalQ1, q3: globalQ3 };
    return { peers: n, multiple, q1: band.q1, q3: band.q3, catMedian, globalMedian };
  }

  function peerStatsFor(category, table) {
    const entries = category === null ? [] : (table.byCategory.get(category) || []);
    const stats = statsFrom(entries.map((e) => e.ratio), table.global);
    stats.peerNames = entries.map((e) => ({ name: e.name, ratio: e.ratio }));
    return stats;
  }

  // The same statistics with the category's largest-ratio peer removed: the
  // sensitivity a detail view shows for a rank resting on thin evidence.
  function peerStatsWithoutLargest(category, table) {
    const entries = (category === null ? [] : (table.byCategory.get(category) || [])).slice();
    if (entries.length === 0) return null;
    entries.splice(entries.length - 1, 1);
    return statsFrom(entries.map((e) => e.ratio), table.global);
  }

  function confidenceFor(peers) {
    if (peers >= 8) return 'High';
    if (peers >= 3) return 'Medium';
    return 'Low';
  }

  function stakeTier(tvlUsd) {
    if (tvlUsd >= 500000000) return '$1,000-$5,000';
    if (tvlUsd >= 100000000) return '$500-$2,000';
    if (tvlUsd >= 20000000) return '$250-$1,000';
    return '$100-$500';
  }
  function chainPhrase(chains) {
    if (chains.length === 0) return 'its main chain';
    if (chains.length === 1) return chains[0];
    return chains.slice(0, 3).join(', ');
  }
  function monthYear(day) {
    if (day === null) return null;
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const m = Number(day.slice(5, 7));
    if (!(m >= 1 && m <= 12)) return null;
    return months[m - 1] + ' ' + day.slice(0, 4);
  }
  function feeCap(tvlUsd) {
    if (tvlUsd >= 500000000) return '$150';
    if (tvlUsd >= 100000000) return '$100';
    if (tvlUsd >= 20000000) return '$60';
    return '$40';
  }

  // The farm plan for one protocol: six concrete steps with amounts, costs and time,
  // from the category's archetype. The protocol's own name, chains, size and
  // tracked-since date are filled in; committed capital is named as committed, never
  // as a cost. The last step is the review rule: when to stop adding, and what to do
  // the week a launch is actually announced.
  function farmSteps(p) {
    const stake = stakeTier(p.tvl_usd);
    const chains = chainPhrase(p.chains);
    const since = monthYear(p.listed_at);
    const history = since === null ? '' : ' DefiLlama has tracked it since ' + since + '; judge it by that history, not by social posts.';
    const open = 'Open the official ' + p.name + ' app from its verified listing and connect a fresh wallet on ' + chains + '; never sign from a search-result link (about 10 minutes, no cost but network fees).' + history;
    const record = 'Keep a dated log of every deposit, fee and point balance in ' + p.name + '; launch allocations reward wallets with a long, steady record, and the log is your proof (5 minutes a week).';
    const spread = 'Spread activity over at least 8 separate weeks rather than one burst: return weekly, repeat the core action and let balances sit between visits, which reads as a real user, not a one-day farm (about 30 minutes a week).';
    const review = 'Review monthly against two signals: if ' + p.name + "'s TVL halves from here, stop adding and only hold; if a token and a claim process are officially announced, follow only the official claim page within the first week. Keep total running fees under " + feeCap(p.tvl_usd) + '; past that with no points or allocation in sight, hold what you have and add nothing more.';
    switch (p.category) {
      case 'Lending':
        return [open,
          'Supply ' + stake + ' of a major stablecoin or ETH as collateral in ' + p.name + "'s largest market; supplying is the activity a launch counts first, and the capital is committed, not spent (one transaction, under $5 in fees on most chains).",
          'Borrow against the collateral, about 20-30% of its value, and repay after a few days; one full borrow-repay cycle shows real use and costs only the interest for those days.',
          spread, record, review];
      case 'Dexs':
      case 'Derivatives':
        return [open,
          'Make your first swaps or trades in ' + p.name + ' with ' + stake + ' of working capital; trade both directions so volume builds on real activity, not wash size (fees are the spread plus network costs).',
          'Add a small liquidity position if ' + p.name + ' offers pools, or keep a resting order open if it is an order book; liquidity held for weeks is what launches reward most (about 20 minutes to set up).',
          spread, record, review];
      case 'Risk Curators':
        return [open,
          'Deposit ' + stake + ' into ' + p.name + '\u2019s main curated vault on ' + chains + '; the capital is committed, not spent - the curator allocates it across lending markets from there (one transaction, network fees only).',
          'Read the vault\u2019s allocation and risk notes before adding more - which markets the curator uses, and the largest share - and stay through its rebalances; that staying is what a launch counts (about 15 minutes).',
          spread, record, review];
      case 'Onchain Capital Allocator':
        return [open,
          'Allocate ' + stake + ' to ' + p.name + '\u2019s main strategy vault on ' + chains + '; the capital is committed, not spent, and the allocator moves it between venues from there (one transaction, network fees only).',
          'Check the strategy\u2019s performance and drawdowns monthly against simply holding the asset; allocators reward capital that stayed allocated, not capital that chased one good month (about 10 minutes a month).',
          spread, record, review];
      case 'Yield':
      case 'Yield Aggregator':
        return [open,
          'Deposit ' + stake + ' into ' + p.name + '\u2019s main yield vault on ' + chains + ' and hold the receipt token; the capital is committed, not spent (one transaction, network fees only).',
          'Harvest or compound the yield monthly, and check where it comes from - trading fees, lending interest or incentives; a launch counts depositors with a long, boring history (about 10 minutes a month).',
          spread, record, review];
      case 'CDP':
      case 'CDP Manager':
        return [open,
          'Deposit ' + stake + ' of collateral and mint ' + p.name + '\u2019s stablecoin against it at a conservative ratio - keep the position at least twice as collateralised as the liquidation line (one or two transactions, network fees only).',
          'Use a small part of the minted stablecoin inside the ecosystem - a swap or a deposit - and keep the rest; check the collateral ratio weekly and top up as it drifts toward the line (about 10 minutes a week).',
          spread, record, review];
      case 'Prediction Market':
        return [open,
          'Fund the account with ' + stake + ' of working capital and take small positions on both sides of liquid markets in ' + p.name + '; the capital turns over rather than sitting, and normal trading fees apply per trade.',
          'Place resting limit orders inside the spread on a few active markets and leave them working for days; provided liquidity and steady volume are what a launch can count (about 20 minutes to set up).',
          spread, record, review];
      case 'Basis Trading':
        return [open,
          'Post ' + stake + ' as margin in ' + p.name + ' and open the basis position the product is built around - long the asset, short its future, or the reverse; the margin is committed, not spent (one or two transactions, network fees only).',
          'Check the funding or basis rate weekly and rebalance only when it flips sign for a full week; what counts is a position held through several funding cycles, not frequent flips (about 10 minutes a week).',
          spread, record, review];
      case 'RWA':
      case 'Insurance':
        return [open,
          'Complete the onboarding ' + p.name + ' asks for, including identity checks where the asset class requires them, before depositing anything; verified accounts are the ones a launch can pay (about 20 minutes, no fee).',
          'Allocate ' + stake + ' into ' + p.name + '\u2019s flagship vault or policy and hold it; real-world-asset launches count capital that stayed, so avoid round trips in and out (one transaction, network fees only).',
          spread, record, review];
      case 'Chain':
      case 'Payments':
        return [open,
          'Bridge ' + stake + ' onto ' + p.name + ' through its canonical bridge and leave it there; the capital is committed, not spent, and bridged-and-held balances are the clearest early-user signal a chain launch counts (bridge fee usually under $10).',
          'Use two or three native apps on ' + p.name + ' each week - a swap, a payment, a name action - so the wallet shows breadth, not one repeated transaction (about 20 minutes a week, small fees).',
          spread, record, review];
      default:
        return [open,
          'Deposit ' + stake + ' into ' + p.name + "'s main vault or product on " + chains + ' and hold the position; the capital is committed, not spent, and a balance that stays for months is the record a launch allocation reads first (one transaction, network fees only).',
          'Use the product as it is meant to be used once a week - rebalance, claim and restake rewards, or add a small top-up - so the wallet\u2019s history shows the full loop, not a parked deposit (about 15 minutes a week).',
          spread, record, review];
    }
  }

  // Score one pre-token protocol into a board row (rank assigned after the sort).
  // The exported multiple is rounded to three decimals for display only, after the
  // value has been computed from the full-precision figure.
  function scoreProtocol(p, inputs, table, watchlist) {
    const stats = peerStatsFor(p.category, table);
    const months = monthsListed(p.listed_at, inputs.as_of);
    const factors = momentumFactor(p.change_7d) * maturityFactor(months);
    const implied = Math.max(1, Math.min(100000000000000, Math.round(p.tvl_usd * stats.multiple * factors)));
    return {
      slug: p.slug, name: p.name, rank: 0, implied_value_usd: implied,
      farm_steps: farmSteps(p),
      category: p.category, tvl_usd: p.tvl_usd, change_7d: p.change_7d,
      multiple: Math.round(stats.multiple * 1000) / 1000,
      band_low_usd: Math.max(1, Math.round(p.tvl_usd * stats.q1 * factors)),
      band_high_usd: Math.max(1, Math.round(p.tvl_usd * stats.q3 * factors)),
      peers: stats.peers, confidence: confidenceFor(stats.peers),
      watchlist: watchlist.has(p.slug), months_listed: months,
    };
  }

  // The whole board: eligible pre-token protocols scored, sorted by value, ranked.
  function buildBoard(inputs) {
    const table = peerTable(inputs);
    const watchlist = new Set(inputs.watchlist);
    const rows = inputs.pre
      .map((rec) => expandPre(inputs, rec))
      .filter(isRadarEligible)
      .map((p) => scoreProtocol(p, inputs, table, watchlist));
    rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1));
    rows.forEach((row, i) => { row.rank = i + 1; });
    return rows;
  }

  // The token-recorded protocols, for the page's second view: what the snapshot
  // records for each, and whether it supplied one of the model's peer ratios.
  function liveRows(inputs) {
    return inputs.live.map((rec) => {
      const p = expandLive(inputs, rec);
      return {
        name: p.name, symbol: p.symbol, category: p.category,
        tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd,
        peer: p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0,
      };
    }).sort((a, b) => b.tvl_usd - a.tvl_usd || (a.name < b.name ? -1 : 1));
  }

  return {
    parseInputs, expandPre, expandLive, isRadarEligible, peerTable,
    peerStatsFor, peerStatsWithoutLargest, monthsListed, momentumFactor,
    maturityFactor, farmSteps, buildBoard, liveRows,
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = RadarModel;
if (typeof window !== 'undefined') window.RadarModel = RadarModel;
