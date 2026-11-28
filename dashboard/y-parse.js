// The radar's input plumbing: parses the shipped input texts and expands
// their compact records into protocol objects. The scoring model itself is
// a-model.js; this file only turns bytes into records, one rule for both the
// page and the program (main.ts), so they can never read the inputs two ways.
// The texts are delimited, one record per line, fields split on '|':
//   A<as_of>|<floor_usd>|<screened-out count>|<optional radix>  C<category>|...  H<chain>|...
//   W<watchlist slug>|...
//   P<slug if distinct from slugFromName>|<name>|<category index>|<tvl>|<change x 10^4>|<listed day>|<chain indexes>
//   L<name>|<symbol>|<category index>|<tvl>|<market cap>|<listed day>|<change x 10^4>
//   (a listed day is base36 days since 2020-01-01; the validation checks need
//   the peers' listing dates and seven-day changes, the board itself does not)
//   X<exclusion reason>|<slug>|...  (the screened-out protocols, grouped by
//   the first rule that excluded them, so the count can be checked)
// b-inputs.js carries the header, dictionaries, watchlist, every ranked record
// and the peer records; e-inputs-rest.js the rest. In radix 36, TVL, cap and
// scaled change use base36 for safe integers and '=' plus decimal otherwise.
const RadarInputs = (() => {
  function slugFromName(name) {
    return name.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-|-$/g, '');
  }

  function parseInputs(coreText, restText) {
    const inputs = { as_of: null, floor_usd: 0, screened_count: 0, cats: [], chains: [], watchlist: [], pre: [], live: [], excluded: [] };
    let radix = 10;
    const decode = (s) => radix === 10 ? Number(s) : s.startsWith('=') ? Number(s.slice(1)) : parseInt(s, radix);
    for (const text of [coreText, restText || '']) {
      for (const line of text.split('\n')) {
        if (line === '') continue;
        const f = line.slice(1).split('|');
        switch (line[0]) {
          case 'A':
            inputs.as_of = f[0];
            inputs.floor_usd = Number(f[1]);
            inputs.screened_count = Number(f[2]);
            radix = f[3] === '36' ? 36 : 10;
            break;
          case 'C': inputs.cats = f; break;
          case 'H': inputs.chains = f; break;
          case 'W': inputs.watchlist = f; break;
          case 'P': inputs.pre.push([f[0] || slugFromName(f[1]), f[1], Number(f[2]), decode(f[3]), f[4] === '' ? null : decode(f[4]), (f[5] === '' || f[5] === undefined ? null : new Date(Date.UTC(2020, 0, 1) + parseInt(f[5], 36) * 86400000).toISOString().slice(0, 10)), f[6] === '' ? [] : f[6].split(',').map(Number)]); break;
          case 'L': inputs.live.push([f[0], f[1] === '' ? null : f[1], Number(f[2]), decode(f[3]), f[4] === '' ? null : decode(f[4]), (f[5] === '' || f[5] === undefined ? null : new Date(Date.UTC(2020, 0, 1) + parseInt(f[5], 36) * 86400000).toISOString().slice(0, 10)), f[6] === '' || f[6] === undefined ? null : decode(f[6])]); break;
          case 'X': inputs.excluded.push({ reason: f[0], slugs: f.slice(1) }); break;
        }
      }
    }
    return inputs;
  }

  function expandPre(inputs, rec) {
    return { slug: rec[0], name: rec[1], category: rec[2] < 0 ? null : inputs.cats[rec[2]],
      chains: rec[6].map((i) => inputs.chains[i]), tvl_usd: rec[3], change_7d: rec[4] === null ? null : rec[4] / 10000,
      mcap_usd: null, listed_at: rec[5], gecko_id: null, symbol: null };
  }
  function expandLive(inputs, rec) {
    return { slug: null, name: rec[0], symbol: rec[1], category: rec[2] < 0 ? null : inputs.cats[rec[2]],
      chains: [], tvl_usd: rec[3], change_7d: rec[6] === null ? null : rec[6] / 10000, mcap_usd: rec[4], listed_at: rec[5], gecko_id: null };
  }

  // The token-recorded protocols, for the page's second view: what the
  // snapshot records for each, and whether it supplied a peer ratio.
  function liveRows(inputs) {
    return inputs.live.map((rec) => {
      const p = expandLive(inputs, rec);
      return { name: p.name, symbol: p.symbol, category: p.category, tvl_usd: p.tvl_usd,
        mcap_usd: p.mcap_usd, peer: p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 };
    }).sort((a, b) => b.tvl_usd - a.tvl_usd || (a.name < b.name ? -1 : 1));
  }

  return { parseInputs, expandPre, expandLive, liveRows, slugFromName };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = RadarInputs;
if (typeof window !== 'undefined') window.RadarInputs = RadarInputs;
