const state = { q: '', cat: 'all', conf: 'all', minTvl: 0, wlOnly: false, sort: 'rank', dir: 1, lq: '' };

function visible() {
  const by = {
    rank: (a, b) => a.rank - b.rank,
    priority: (a, b) => priorities.get(a.slug) - priorities.get(b.slug),
    tvl: (a, b) => b.tvl_usd - a.tvl_usd,
    change: (a, b) => (b.change_7d ?? -Infinity) - (a.change_7d ?? -Infinity),
    multiple: (a, b) => b.multiple - a.multiple,
    name: (a, b) => a.name.localeCompare(b.name),
  };
  const { cat, conf, minTvl, wlOnly, q, sort, dir } = state;
  const list = rows.filter((r) =>
    (cat === 'all' || cat === r.category) && (conf === 'all' || conf === r.confidence) &&
    r.tvl_usd >= minTvl && (!wlOnly || r.watchlist) && r.name.toLowerCase().includes(q)
  ).sort(by[sort]);
  return dir === 1 ? list : list.reverse();
}

function renderBoard() {
  const list = visible();
  $('rows').innerHTML = list.map(boardRow).join('');
  updateBoardControls(list.length);
}
