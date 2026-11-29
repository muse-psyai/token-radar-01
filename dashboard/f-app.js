// Compare window.RADAR_BOARD with board.json.
const inputs = RadarInputs.parseInputs(window.RADAR_INPUTS_TEXT, window.RADAR_INPUTS_REST_TEXT);
const info = RadarModel.analyse(inputs);
RadarModel.preparePlans(inputs);
const rows = RadarModel.buildBoard(inputs);
const live = RadarInputs.liveRows(inputs),
  state = { q: '', cat: 'all', conf: 'all', minTvl: 0, wlOnly: false, sort: 'rank', dir: 1, lq: '' },
  $ = (n) => document.querySelector(`[data-el="${n}"]`);
window.RADAR_BOARD = rows;

 function money(v) {
  if (v === null || v === undefined) return '<span class="muted">not recorded</span>';
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v}`;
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
  const by = { rank: (a, b) => a.rank - b.rank, tvl: (a, b) => b.tvl_usd - a.tvl_usd, change: (a, b) => (b.change_7d ?? -Infinity) - (a.change_7d ?? -Infinity), multiple: (a, b) => b.multiple - a.multiple, name: (a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0, priority: (a, b) => (RadarModel.planRows.get(a.slug).priority || Infinity) - (RadarModel.planRows.get(b.slug).priority || Infinity) }[state.sort];
  const sorted = out.sort((a, b) => by(a, b) || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  return state.dir === 1 ? sorted : sorted.reverse();
}

function renderBoard() {
  const list = visible();
  $('board-view').classList.toggle('watchlist-view', state.wlOnly);
  $('model-strip').hidden = state.wlOnly;
  $('actions').hidden = !state.wlOnly;
  $('actions').innerHTML = list.slice(0, 2).map(r => `<div><b>${esc(r.name)}</b> · ${esc(RadarModel.planNumbers(r).decision)}</div>`).join('');
  $('rank-head').dataset.sort = state.sort === 'priority' ? 'priority' : 'rank';
  $('rank-head').textContent = state.sort === 'priority' ? 'Priority' : '#';
  $('count').textContent = `${list.length} of ${rows.length} protocols`;
  const ascending = state.dir === 1 ? ['name', 'priority'].includes(state.sort) : !['name', 'priority'].includes(state.sort);
  const direction = state.sort === 'name' ? (ascending ? 'A–Z' : 'Z–A') : state.sort === 'priority' ? (ascending ? '#1 first' : '#1 last') : (ascending ? 'ascending' : 'descending');
  const wlLabel = $('wl-label');
  if (state.wlOnly) {
    wlLabel.hidden = false;
    wlLabel.innerHTML = `<button data-el="directory-link" type="button">${live.length} token-recorded · ${info.pts.length} used for fit</button> Watchlist only · ${list.length} of ${rows.length} · original board ranks · ${state.sort === 'rank' ? 'implied value' : state.sort} ${direction}${state.sort === 'multiple' ? ' <button data-flip type="button">Reverse order</button>' : ''}`;
  } else {
    wlLabel.hidden = true;
  }
  $('rows').innerHTML = list.map((r) => `
<tr data-slug="${esc(r.slug)}"${r.rank <= 3 ? ` class="rank${r.rank}"` : ''}>
<td class="num">${r.rank}${state.sort === 'priority' ? ` <span class="priority">(priority ${RadarModel.planRows.get(r.slug).priority || '-'})</span>` : ''}</td>
<td class="name">${esc(r.name)}${r.watchlist ? '<span class="wl">WATCHLIST</span>' : ''}</td>
<td>${esc(r.category ?? 'Uncategorised')}</td>
<td class="num">${money(r.tvl_usd)}</td>
<td class="num">${r.change_7d === null ? '<span class="muted">-</span>' : `<span class="${r.change_7d >= 0 ? 'pos' : 'neg'}">${r.change_7d >= 0 ? '+' : ''}${r.change_7d.toFixed(1)}%</span>`}</td>
<td class="num extra">${r.multiple.toFixed(2)}x</td>
<td class="num value">${money(r.implied_value_usd)}</td>
<td class="extra"><span class="conf ${r.confidence}">${r.confidence}</span></td>

</tr>`).join('');
  for (const tr of document.querySelectorAll('[data-el="rows"] tr')) {
    tr.addEventListener('click', () => showDetail(tr.dataset.slug));
  }
  for (const th of document.querySelectorAll('th.sortable')) {
    const arrow = th.querySelector('.arrow');
    if (arrow) arrow.remove();
    if (th.dataset.sort === state.sort) {
      const s = document.createElement('span');
      s.className = 'arrow';
      s.textContent = ascending ? ' ▴' : ' ▾';
      th.appendChild(s);
    }
  }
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
<td>${p.peer ? '<span class="peer">fitted</span>' : '<span class="muted">outside fit</span>'}</td>
</tr>`).join('');
}

// Detail-view context: the category's traded peers, and the nearest in size.
 function categoryPeers(category) {
  return RadarModel.peerPoints(inputs).filter((p) => p.category === category)
    .map((p) => ({ name: p.name, tvl: p.tvl, mcap: p.mcap, ratio: p.mcap / p.tvl }))
    .sort((a, b) => a.ratio - b.ratio);
}
 function nearestPeers(tvl, k) {
  return RadarModel.peerPoints(inputs)
    .map((p) => ({ name: p.name, tvl: p.tvl, mcap: p.mcap, ratio: p.mcap / p.tvl, d: Math.abs(Math.log(p.tvl / tvl)) }))
    .sort((a, b) => a.d - b.d).slice(0, k);
}

// One row's value range when the curve is refitted without each peer in
// turn: how much of a value a single peer can carry.
RadarModel.deletionRange = (inputs, tvl, factors) => {
  const pts = RadarModel.peerPoints(inputs);
  let min = Infinity, max = 0;
  for (const p of pts) {
    const v = RadarModel.curveAt(RadarModel.fitCurve(pts.filter((q) => q !== p)), tvl) * factors;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max };
};

function workedHtml(r) {
  const peers = nearestPeers(r.tvl_usd, 2).map(p => `${esc(p.name)} ${money(p.tvl)} TVL / ${money(p.mcap)} cap`).join(' · ');
  const category = categoryPeers(r.category);
  const del = RadarModel.deletionRange(inputs, r.tvl_usd, RadarModel.momentumFactor(r.change_7d) * RadarModel.maturityFactor(r.months_listed));
  return `<p>${esc(r.category ?? 'Uncategorised')}: ${category.length} category peer${category.length === 1 ? '' : 's'}${category.length === 1 ? ` · ${esc(category[0].name)} ${money(category[0].tvl)} TVL / ${category[0].ratio.toFixed(2)}× cap/TVL` : ''}; median ratio is ${category.length ? RadarModel.median(category.map(p => p.ratio)).toFixed(2) + 'x' : 'unavailable'}.</p>
<p>Nearest fitted peers: ${peers} · single-peer deletion ${money(Math.round(del.min))}–${money(Math.round(del.max))}.</p>`;
}

function showDetail(slug) {
  const r = rows.find((x) => x.slug === slug);
  if (!r) return;
  const months = r.months_listed === null ? 'not recorded' : `${r.months_listed} months`;
  const mom = RadarModel.momentumFactor(r.change_7d), mat = RadarModel.maturityFactor(r.months_listed);
  const curve = RadarModel.curveAt(info.fit, r.tvl_usd);
  const nearest = nearestPeers(r.tvl_usd, 3)[2], plan = RadarModel.planRows.get(r.slug);
  let curveText = money(Math.round(curve)), momText = mom.toFixed(3), matText = mat.toFixed(3);
  const curveNumber = Number(curveText.slice(1, -1)) * ({B: 1e9, M: 1e6, K: 1e3}[curveText.slice(-1)] || 1);
  if (money(Math.round(curveNumber * Number(momText) * Number(matText))) !== money(r.implied_value_usd)) {
    curveText = `$${(curve / 1e6).toFixed(3)}M`; momText = mom.toFixed(5); matText = mat.toFixed(5);
  }
  const change = r.change_7d === null ? 'not recorded' : `${r.change_7d >= 0 ? '+' : ''}${r.change_7d}%`;
  $('detail').innerHTML = `
<div class="detail-card">
<h2>${esc(r.name)}${r.watchlist ? '<span class="wl">WATCHLIST</span>' : ''}</h2>
<p class="sub">Rank #${r.rank} of ${rows.length} · ${esc(r.category ?? 'Uncategorised')} · records no token</p>
<p>TVL $${r.tvl_usd.toLocaleString('en-US')} · 7d ${change} · ${months} tracked</p>
<h3>How the value is derived</h3>
<p>${info.pts.length}-peer fit · anchor ${money(info.anchor100)} at $100M TVL · slope ${info.fit.slope.toFixed(5)} · 10× TVL gives about ${(10 ** info.fit.slope).toFixed(1)}× fitted cap</p>
<p class="work-line">curve ${curveText} × momentum ${momText} × maturity ${matText} = ${money(r.implied_value_usd)}</p>
<div class="bandbar"><div class="bb-track"><span class="bb-marker" style="left:${100 * (r.implied_value_usd-r.band_low_usd)/(r.band_high_usd-r.band_low_usd)}%"></span></div><div class="bb-labels"><span>${money(r.band_low_usd)}</span><span>central half of held-out cap/prediction ratios</span><span>${money(r.band_high_usd)}</span></div></div>
<p>Median error, full curve / category baseline · leave-one-out ${info.looFullCurve.toFixed(2)}× / ${info.looFullInc.toFixed(2)}× · later ${info.tsFullCurve.toFixed(2)}× / ${info.tsFullInc.toFixed(2)}× · ${info.splitTrain} earlier / ${info.splitTest} later · training-band coverage ${info.calibCover}/${info.splitTest}</p>
${workedHtml(r)}
<p>${r.confidence} · ${r.peers} fitted peers within 1.5× TVL · ${r.multiple.toFixed(2)}× curve multiple</p>
<h3>Farm plan</h3>
<ol>${r.farm_steps.map((step) => `<li>${esc(step)}</li>`).join('')}</ol>
<details><summary>Peer checks and plan sizing</summary><p>The band scales the central half of held-out cap/prediction ratios. The deletion range refits the curve without each peer.${nearest ? ` Third nearest: ${esc(nearest.name)} ${money(nearest.tvl)} TVL / ${money(nearest.mcap)} cap.` : ''}${r.watchlist ? ` Watchlist priority #${plan.priority} of ${RadarModel.watchCount} by low band / TVL (${plan.ratio.toFixed(3)}×). Sparse halves the capital ceiling.` : ''}</p></details>
</div>`;
  $('board-view').hidden = true;
  $('detail-view').hidden = false;
  $('detail-view').appendChild($('live-view'));
  $('live-view').hidden = false;
  $('live-view').classList.add('embedded');
  renderLive();
  window.scrollTo(0, 0);
}

 function show(view) {
  if (view === 'live-view') { document.querySelector('main').appendChild($('live-view')); $('live-view').classList.remove('embedded'); }
  for (const v of ['board-view', 'detail-view', 'live-view']) $(v).hidden = v !== view;
  if (view !== 'board-view') window.scrollTo(0, 0);
}
 function init() {
  $('stamp').innerHTML = `Snapshot ${esc(inputs.as_of)}<br>${inputs.pre.length + inputs.live.length + inputs.screened_count} protocols scanned`;
  const wl = rows.filter((r) => r.watchlist).length;
  const total = rows.reduce((s, r) => s + r.implied_value_usd, 0);
  const peerCount = live.filter((p) => p.peer).length;
  document.querySelector('.live-title').textContent = `${live.length} token-recorded · ${peerCount} used for fit`;
  $('model-strip').innerHTML = `
<div class="stat"><b>${rows.length}</b><span>pre-token protocols ranked</span></div>
<div class="stat"><b>${wl}/${inputs.watchlist.length}</b><span>snapshot watchlist members ranked</span></div>
<div class="stat"><b>${money(total)}</b><span>combined implied value</span></div>
<div class="stat"><b>${money(rows[0].implied_value_usd)}</b><span>top of the board: ${esc(rows[0].name)}</span></div>
<button class="stat statbtn" data-el="stat-live" type="button"><b>${live.length} token-recorded</b><span>${peerCount} used for fit</span></button>`;
  $('stat-live').addEventListener('click', () => show('live-view'));
  const aboveFloor = rows.filter((r) => !r.watchlist && r.tvl_usd >= inputs.floor_usd).length;
  const belowFloor = rows.length - wl - aboveFloor;
  $('subline').textContent = `The snapshot records ${inputs.pre.length + inputs.screened_count} protocols with no token: ${rows.length} are ranked above - the ${wl} watchlist members, ${aboveFloor} more at or above the $${(inputs.floor_usd / 1e6).toFixed(0)}M watchlist floor, and ${belowFloor} below it - and ${inputs.screened_count} are screened out by the radar's eligibility rule. The ${live.length} token-recorded protocols are not ranked; the model fits its size curve to the ${peerCount} of them whose market cap is recorded.`;
  $('validation').innerHTML = `
<p class="work-line">Leave-one-out, full board formula: each of the ${info.pts.length} peers predicted from a fit made without it, with its own momentum and maturity applied - median error ${info.looFullCurve.toFixed(2)}x for the size curve, ${info.looFullInc.toFixed(2)}x for the previous category-multiple model. The curve alone, before the two adjustments: ${info.looCurve.toFixed(2)}x.</p>
<p class="work-line">Time split, full formula: fit on the ${info.splitTrain} peers listed before ${esc(info.splitDate)}, tested on the ${info.splitTest} listed later - median error ${info.tsFullCurve.toFixed(2)}x for the curve, ${info.tsFullInc.toFixed(2)}x for the category model.</p>
<p class="work-line">Calibration: a range set only from the ${info.splitTrain} earlier peers' leave-one-out ratios (${info.calibQ1.toFixed(2)}x to ${info.calibQ3.toFixed(2)}x) covers ${info.calibCover} of the ${info.splitTest} later caps, with ${info.calibBelow} below and ${info.calibAbove} above.</p>`;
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
  $('back').addEventListener('click', () => show('board-view'));
  $('live-back').addEventListener('click', () => show('board-view'));
  $('live-full').addEventListener('click', () => show('live-view'));
  $('wl-label').addEventListener('click', e => { if (e.target.matches('[data-flip]')) { state.dir *= -1; renderBoard(); } else if (e.target.matches('[data-el=directory-link]')) show('live-view'); });
  renderBoard();
  renderLive();
}

init();
