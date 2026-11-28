// Token Launch Radar: the page computes its own board. It parses the shipped
// inputs (b-inputs.js and e-inputs-rest.js) and runs the shared model
// (a-model.js, farm plans from z-farms.js) - the same files the entry's
// program runs - and window.RADAR_BOARD exposes the rows it computed, for
// checking against the program's board.json. No network.

const inputs = RadarInputs.parseInputs(window.RADAR_INPUTS_TEXT, window.RADAR_INPUTS_REST_TEXT);
const table = RadarModel.peerTable(inputs);
const rows = RadarModel.buildBoard(inputs);
const live = RadarInputs.liveRows(inputs);
window.RADAR_BOARD = rows;

const state = { q: '', cat: 'all', conf: 'all', minTvl: 0, wlOnly: false, sort: 'rank', dir: 1, lq: '' };
const $ = (n) => document.querySelector(`[data-el="${n}"]`);

function money(v) {
  if (v === null || v === undefined) return '<span class="muted">not recorded</span>';
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v}`;
}

function pct(v) {
  if (v === null || v === undefined) return '<span class="muted">-</span>';
  const cls = v >= 0 ? 'pos' : 'neg';
  return `<span class="${cls}">${v >= 0 ? '+' : ''}${v.toFixed(1)}%</span>`;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function visible() {
  const out = rows.filter((r) =>
    (state.cat === 'all' || r.category === state.cat) &&
    (state.conf === 'all' || r.confidence === state.conf) &&
    r.tvl_usd >= state.minTvl &&
    (!state.wlOnly || r.watchlist) &&
    (state.q === '' || r.name.toLowerCase().includes(state.q)),
  );
  const by = {
    rank: (a, b) => a.rank - b.rank,
    tvl: (a, b) => b.tvl_usd - a.tvl_usd,
    change: (a, b) => (b.change_7d ?? -Infinity) - (a.change_7d ?? -Infinity),
    multiple: (a, b) => b.multiple - a.multiple,
    name: (a, b) => a.name.localeCompare(b.name),
  }[state.sort];
  const sorted = out.sort(by);
  return state.dir === 1 ? sorted : sorted.reverse();
}

function markHeaders() {
  for (const th of document.querySelectorAll('th.sortable')) {
    const arrow = th.querySelector('.arrow');
    if (arrow) arrow.remove();
    if (th.dataset.sort === state.sort) {
      const s = document.createElement('span');
      s.className = 'arrow';
      s.textContent = state.dir === 1 ? ' ▾' : ' ▴';
      th.appendChild(s);
    }
  }
}

function renderBoard() {
  const list = visible();
  $('count').textContent = `${list.length} of ${rows.length} protocols`;
  const wlLabel = $('wl-label');
  if (state.wlOnly) {
    wlLabel.hidden = false;
    wlLabel.textContent = `Snapshot watchlist · ${list.length} of ${rows.length} ranked protocols - original ranks kept`;
  } else {
    wlLabel.hidden = true;
  }
  $('rows').innerHTML = list.map((r) => `
<tr data-slug="${esc(r.slug)}"${r.rank <= 3 ? ` class="rank${r.rank}"` : ''}>
<td class="num">${r.rank}</td>
<td class="name">${esc(r.name)}${r.watchlist ? '<span class="wl">WATCHLIST</span>' : ''}</td>
<td>${esc(r.category ?? 'Uncategorised')}</td>
<td class="num">${money(r.tvl_usd)}</td>
<td class="num">${pct(r.change_7d)}</td>
<td class="num">${r.multiple.toFixed(2)}x</td>
<td class="num value">${money(r.implied_value_usd)}</td>
<td><span class="conf ${r.confidence}">${r.confidence}</span></td>
</tr>`).join('');
  for (const tr of document.querySelectorAll('[data-el="rows"] tr')) {
    tr.addEventListener('click', () => showDetail(tr.dataset.slug));
  }
  markHeaders();
}

function renderLive() {
  const list = live.filter((p) => state.lq === '' || p.name.toLowerCase().includes(state.lq) || (p.symbol ?? '').toLowerCase().includes(state.lq));
  $('live-count').textContent = `${list.length} of ${live.length} protocols`;
  $('live-rows').innerHTML = list.map((p) => `
<tr>
<td class="name">${esc(p.name)}</td>
<td>${esc(p.symbol ?? '-')}</td>
<td>${esc(p.category ?? 'Uncategorised')}</td>
<td class="num">${money(p.tvl_usd)}</td>
<td class="num">${money(p.mcap_usd)}</td>
<td>${p.peer ? '<span class="peer">PEER</span>' : '<span class="muted">no usable cap</span>'}</td>
</tr>`).join('');
}

function showLive() { show('live-view'); }

function bandPos(r) {
  const span = r.band_high_usd - r.band_low_usd;
  if (!(span > 0)) return 50;
  const p = ((r.implied_value_usd - r.band_low_usd) / span) * 100;
  return Math.max(0, Math.min(100, p)).toFixed(1);
}

function workedHtml(r) {
  const stats = RadarModel.peerStatsFor(r.category, table);
  const mom = RadarModel.momentumFactor(r.change_7d);
  const mat = RadarModel.maturityFactor(r.months_listed);
  const factors = mom * mat;
  const cat = esc(r.category ?? 'uncategorised');
  let peersLine;
  if (stats.peers === 0) {
    peersLine = `The ${cat} category has no traded peer with a usable market cap in the snapshot, so the global median ratio of ${stats.globalMedian.toFixed(3)}x applies directly - no category evidence stands behind this row's multiple at all.`;
  } else if (stats.peers <= 4) {
    const named = stats.peerNames.map((p) => `${esc(p.name)} at ${p.ratio.toFixed(2)}x`).join(', ');
    peersLine = stats.peers === 1
      ? `The ${cat} category's only traded peer is ${named} - one observation is the whole evidence, named here so the rank can be judged against it.`
      : `The ${cat} category's traded peers are ${named} - few enough to name in full, so the rank can be judged against them.`;
  } else {
    peersLine = `The ${cat} category has ${stats.peers} traded peers in the snapshot; their median market-cap / TVL ratio is ${stats.catMedian.toFixed(3)}x.`;
  }
  const shrinkLine = stats.peers === 0
    ? `Multiple: the global median, ${stats.multiple.toFixed(3)}x.`
    : `Multiple: (${stats.peers} x ${stats.catMedian.toFixed(3)} + 6 x ${stats.globalMedian.toFixed(3)}) / (${stats.peers} + 6) = ${stats.multiple.toFixed(3)}x - the category median shrunk toward the global median, ratios winsorised to [0.02, 4].`;
  const bandLine = stats.peers >= 4
    ? 'The band is the category\u2019s own first and third quartile ratios, applied the same way.'
    : 'The band falls back to the global quartiles: fewer than four peers cannot make a spread of their own.';
  let sensLine = '';
  const without = RadarModel.peerStatsWithoutLargest(r.category, table);
  if (without !== null && stats.peers >= 1) {
    const largest = stats.peerNames[stats.peerNames.length - 1];
    const alt = Math.max(1, Math.round(r.tvl_usd * without.multiple * factors));
    sensLine = `<p class="work-note">Sensitivity: with the largest peer (${esc(largest.name)}, ${largest.ratio.toFixed(2)}x) removed from both the category and the global pool, the multiple would be ${without.multiple.toFixed(3)}x and this value ${money(alt)} - that distance is how much of the rank one peer carries.</p>`;
  }
  return `
<h3>How this value is derived</h3>
<p>${peersLine}</p>
<p class="work-line">${shrinkLine}</p>
<p class="work-line">Value: TVL ${money(r.tvl_usd)} x ${stats.multiple.toFixed(3)} x momentum ${mom.toFixed(3)} x maturity ${mat.toFixed(3)} = ${money(r.implied_value_usd)}.</p>
<p>${bandLine} Confidence is ${r.confidence}: it grades the peer evidence behind the multiple, not the protocol itself.</p>
${sensLine}`;
}

function showDetail(slug) {
  const r = rows.find((x) => x.slug === slug);
  if (!r) return;
  const months = r.months_listed === null ? 'not recorded' : `${r.months_listed} months`;
  $('detail').innerHTML = `
<div class="detail-card">
<h2>${esc(r.name)}${r.watchlist ? '<span class="wl">WATCHLIST</span>' : ''}</h2>
<p class="sub">Rank #${r.rank} of ${rows.length} &middot; ${esc(r.category ?? 'Uncategorised')} &middot; records no token in the snapshot</p>
<div class="facts">
<div class="fact"><b>${money(r.implied_value_usd)}</b><span>Implied value</span></div>
<div class="fact"><b>${money(r.band_low_usd)} - ${money(r.band_high_usd)}</b><span>Peer band (Q1-Q3)</span></div>
<div class="fact"><b>${money(r.tvl_usd)}</b><span>TVL</span></div>
<div class="fact"><b>${r.change_7d === null ? '-' : `${r.change_7d >= 0 ? '+' : ''}${r.change_7d.toFixed(1)}%`}</b><span>7d TVL change</span></div>
<div class="fact"><b>${r.multiple.toFixed(2)}x</b><span>Category multiple</span></div>
<div class="fact"><b>${months}</b><span>Months tracked, no token</span></div>
</div>
<div class="bandbar">
<div class="bb-track"><span class="bb-marker" style="left:${bandPos(r)}%"></span></div>
<div class="bb-labels"><span>Peer band low ${money(r.band_low_usd)}</span><b>Implied ${money(r.implied_value_usd)}</b><span>Peer band high ${money(r.band_high_usd)}</span></div>
</div>
${workedHtml(r)}
<h3>Farm plan</h3>
<ol>${r.farm_steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
</div>`;
  $('board-view').hidden = true;
  $('live-view').hidden = true;
  $('detail-view').hidden = false;
  window.scrollTo(0, 0);
}

function show(view) {
  for (const v of ['board-view', 'detail-view', 'live-view']) $(v).hidden = v !== view;
  if (view !== 'board-view') window.scrollTo(0, 0);
}
function showBoard() { show('board-view'); }

function init() {
  $('stamp').innerHTML = `Snapshot ${esc(inputs.as_of)}<br>${inputs.pre.length + inputs.live.length + inputs.screened_count} protocols scanned`;
  const wl = rows.filter((r) => r.watchlist).length;
  const total = rows.reduce((s, r) => s + r.implied_value_usd, 0);
  const peerCount = live.filter((p) => p.peer).length;
  $('model-strip').innerHTML = `
<div class="stat"><b>${rows.length}</b><span>pre-token protocols ranked</span></div>
<div class="stat"><b>${wl}/${inputs.watchlist.length}</b><span>snapshot watchlist members ranked</span></div>
<div class="stat"><b>${money(total)}</b><span>combined implied value</span></div>
<div class="stat"><b>${money(rows[0].implied_value_usd)}</b><span>top of the board: ${esc(rows[0].name)}</span></div>
<button class="stat statbtn" data-el="stat-live" type="button"><b>${live.length}</b><span>protocols with a token recorded - ${peerCount} supplied peer ratios - open the list</span></button>`;
  $('stat-live').addEventListener('click', showLive);
  const aboveFloor = rows.filter((r) => !r.watchlist && r.tvl_usd >= inputs.floor_usd).length;
  const belowFloor = rows.length - wl - aboveFloor;
  $('subline').textContent = `The snapshot records ${inputs.pre.length + inputs.screened_count} protocols with no token: ${rows.length} are ranked above - the ${wl} watchlist members, ${aboveFloor} more at or above the $${(inputs.floor_usd / 1e6).toFixed(0)}M watchlist floor, and ${belowFloor} below it - and ${inputs.screened_count} are screened out by the radar's eligibility rule. The ${live.length} token-recorded protocols are not ranked; the model only reads their ratios.`;
  $('screened').textContent = inputs.excluded.length === 0 ? '' :
    `Screened out, by the first rule that caught each: ${inputs.excluded.map((g) => `${g.reason} - ${g.slugs.length}`).join('; ')}. Their slugs ship in the inputs (e-inputs-rest.js), so this accounting can be checked line by line.`;
  const cats = [...new Set(rows.map((r) => r.category ?? 'Uncategorised'))].sort();
  $('cat').innerHTML = '<option value="all">All categories</option>' +
    cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  $('q').addEventListener('input', (e) => { state.q = e.target.value.trim().toLowerCase(); renderBoard(); });
  $('cat').addEventListener('change', (e) => { state.cat = e.target.value; renderBoard(); });
  $('conf').addEventListener('change', (e) => { state.conf = e.target.value; renderBoard(); });
  $('min-tvl').addEventListener('change', (e) => { state.minTvl = Number(e.target.value); renderBoard(); });
  $('sort').addEventListener('change', (e) => { state.sort = e.target.value; state.dir = 1; renderBoard(); });
  $('wl-only').addEventListener('change', (e) => { state.wlOnly = e.target.checked; renderBoard(); });
  $('lq').addEventListener('input', (e) => { state.lq = e.target.value.trim().toLowerCase(); renderLive(); });
  for (const th of document.querySelectorAll('th.sortable')) {
    th.addEventListener('click', () => {
      if (state.sort === th.dataset.sort) state.dir *= -1;
      else { state.sort = th.dataset.sort; state.dir = 1; $('sort').value = state.sort; }
      renderBoard();
    });
  }
  $('back').addEventListener('click', showBoard);
  $('live-back').addEventListener('click', showBoard);
  renderBoard();
  renderLive();
}

init();
