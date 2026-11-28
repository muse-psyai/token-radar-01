// The page recomputes the board from the shipped inputs, using the same model and plans as main.ts.

const inputs = RadarInputs.parseInputs(window.RADAR_INPUTS_TEXT, window.RADAR_INPUTS_REST_TEXT),
  info = RadarModel.analyse(inputs),
  rows = RadarModel.buildBoard(inputs),
  priorities = new Map(watchlistOrder(rows).map((r, i) => [r.slug, i + 1])),
  live = RadarInputs.liveRows(inputs),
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
  const by = {
    rank(a, b) { return a.rank - b.rank; },
    priority(a, b) { return priorities.get(a.slug) - priorities.get(b.slug); },
    tvl(a, b) { return b.tvl_usd - a.tvl_usd; },
    change(a, b) { return (b.change_7d ?? -Infinity) - (a.change_7d ?? -Infinity); },
    multiple(a, b) { return b.multiple - a.multiple; },
    name(a, b) { return a.name.localeCompare(b.name); },
  };
  const sorted = out.sort(by[state.sort]);
  return state.dir === 1 ? sorted : sorted.reverse();
}

function renderBoard() {
  const list = visible();
  $('count').textContent = `${list.length} of ${rows.length} protocols`;
  const wlLabel = $('wl-label');
  wlLabel.hidden = !state.wlOnly;
  wlLabel.textContent = `Snapshot watchlist · ${list.length} of ${priorities.size} plans · priority by held-out low ÷ TVL`;
  $('priority-head').hidden = !state.wlOnly;
  $('board').classList.toggle('priority-view', state.wlOnly);
  $('rows').innerHTML = list.map((r) => `
<tr data-slug="${esc(r.slug)}"${r.rank <= 3 ? ` class="rank${r.rank}"` : ''}>
<td class="num">${r.rank}</td>${state.wlOnly ? `<td class="num priority">${priorities.get(r.slug)}</td>` : ''}
<td class="name">${esc(r.name)}${r.watchlist ? '<span class="wl">WATCHLIST</span>' : ''}</td>
<td>${esc(r.category ?? 'Uncategorised')}</td>
<td class="num">${money(r.tvl_usd)}</td>
<td class="num">${r.change_7d === null ? '<span class="muted">-</span>' : `<span class="${r.change_7d >= 0 ? 'pos' : 'neg'}">${r.change_7d >= 0 ? '+' : ''}${r.change_7d.toFixed(1)}%</span>`}</td>
<td class="num">${r.multiple.toFixed(2)}x</td>
<td class="num value">${money(r.implied_value_usd)}</td>
<td><span class="conf ${r.confidence}">${r.confidence}</span></td>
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
      s.textContent = state.dir === 1 ? ' ▾' : ' ▴';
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
<td>${p.peer ? '<span class="peer">PEER</span>' : '<span class="muted">no usable cap</span>'}</td>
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
  const mom = RadarModel.momentumFactor(r.change_7d);
  const mat = RadarModel.maturityFactor(r.months_listed);
  const fit = info.fit;
  const curve = info.anchor100 * Math.pow(r.tvl_usd / 100000000, fit.slope);
  const cat = esc(r.category ?? 'uncategorised');
  const catPeers = categoryPeers(r.category);
  let contextLine;
  if (catPeers.length === 0) {
    contextLine = `No traded protocol in the ${cat} category has a usable market cap in the snapshot, so no category evidence stands behind this row at all - the curve, fitted across every category, is the whole of it.`;
  } else if (catPeers.length <= 4) {
    const named = catPeers.map((p) => `${esc(p.name)} at ${p.ratio.toFixed(2)}x (TVL ${money(p.tvl)})`).join(', ');
    contextLine = catPeers.length === 1
      ? `For context, the ${cat} category's only traded peer is ${named}. A constant category multiple would carry that one ratio to any size; the curve instead asks what a protocol of this TVL is worth across all ${info.pts.length} peers, because a multiple observed at one size does not survive unchanged at another.`
      : `For context, the ${cat} category's traded peers are ${named}. The curve does not use their median: it asks what a protocol of this TVL is worth across all ${info.pts.length} peers, because a multiple observed at one size does not survive unchanged at another.`;
  } else {
    const med = catPeers[Math.floor(catPeers.length / 2)].ratio;
    contextLine = `For context, the ${cat} category has ${catPeers.length} traded peers, median ratio ${med.toFixed(2)}x. The curve does not use that median: it asks what a protocol of this TVL is worth across all ${info.pts.length} peers, because a multiple observed at one size does not survive unchanged at another.`;
  }
  const near = nearestPeers(r.tvl_usd, 3)
    .map((p) => `${esc(p.name)} (TVL ${money(p.tvl)}, cap ${money(p.mcap)})`).join(', ');
  const del = RadarModel.deletionRange(inputs, r.tvl_usd, mom * mat);
  return `
<h3>How this value is derived</h3>
<p>The model is one size curve over all ${info.pts.length} traded peers - a Theil-Sen fit of log market cap on log TVL (median pairwise slope ${fit.slope.toFixed(3)}), worth ${money(info.anchor100)} at $100M of TVL. Ten times the TVL multiplies the value by about ${Math.pow(10, fit.slope).toFixed(1)}x, not ten times, so the multiple shrinks as size grows: at this row's TVL it is ${r.multiple.toFixed(2)}x.</p>
<p class="work-line">Curve: ${money(info.anchor100)} x (TVL ${money(r.tvl_usd)} / $100M)^${fit.slope.toFixed(3)} = ${money(Math.round(curve))}.</p>
<p class="work-line">Value: curve ${money(Math.round(curve))} x momentum ${mom.toFixed(3)} x maturity ${mat.toFixed(3)} = ${money(r.implied_value_usd)}.</p>
<p class="work-line">The full formula's leave-one-out median peer-cap error is ${info.looFullCurve.toFixed(2)}x, against ${info.looFullInc.toFixed(2)}x for the category baseline. On the ${info.splitTest} peers listed on or after ${esc(info.splitDate)}, it is ${info.tsFullCurve.toFixed(2)}x against ${info.tsFullInc.toFixed(2)}x.</p>
<p class="work-line">Train-only band ${info.calibQ1.toFixed(2)}x–${info.calibQ3.toFixed(2)}x covers ${info.calibCover}/${info.splitTest} later peers.</p>
<p>${contextLine}</p>
<p>Nearest peers by size: ${near}. The range above applies the central half of the full formula's leave-one-out ratios: half of the peers' actual caps ran from ${info.bandQ1.toFixed(2)}x to ${info.bandQ3.toFixed(2)}x of their predictions. Peer density is ${r.confidence} - ${r.peers} traded peers sit within x1.5 of this TVL. The grade counts local evidence for the curve, not accuracy: on this snapshot the densest group is not the most accurate one.</p>
<p class="work-note">Refitting the curve without each peer puts this value between ${money(Math.round(del.min))} and ${money(Math.round(del.max))}. Top-10 membership stayed the same in 128/128 single-peer deletion refits, and 124/201 rows kept their exact board rank.</p>`;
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
<div class="fact"><b>${money(r.band_low_usd)} - ${money(r.band_high_usd)}</b><span>Held-out range (central half)</span></div>
<div class="fact"><b>${money(r.tvl_usd)}</b><span>TVL</span></div>
<div class="fact"><b>${r.change_7d === null ? '-' : `${r.change_7d >= 0 ? '+' : ''}${r.change_7d.toFixed(1)}%`}</b><span>7d TVL change</span></div>
<div class="fact"><b>${r.multiple.toFixed(2)}x</b><span>Curve multiple at this TVL</span></div>
<div class="fact"><b>${months}</b><span>Months tracked, no token</span></div>
</div>
<div class="bandbar">
<div class="bb-track"><span class="bb-marker" style="left:${(r.band_high_usd - r.band_low_usd) > 0 ? Math.max(0, Math.min(100, ((r.implied_value_usd - r.band_low_usd) / (r.band_high_usd - r.band_low_usd)) * 100)).toFixed(1) : 50}%"></span></div>
<div class="bb-labels"><span>Held-out low ${money(r.band_low_usd)}</span><b>Implied ${money(r.implied_value_usd)}</b><span>Held-out high ${money(r.band_high_usd)}</span></div>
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
function init() {
  $('stamp').innerHTML = `Snapshot ${esc(inputs.as_of)}<br>${inputs.pre.length + inputs.live.length + inputs.screened_count} protocols scanned`;
  const wl = rows.filter((r) => r.watchlist).length;
  const total = rows.reduce((s, r) => s + r.implied_value_usd, 0);
  const peerCount = live.filter((p) => p.peer).length;
  $('summary-counts').textContent = `${rows.length} ranked · ${wl} watchlist plans · ${peerCount} launched peers, separate directory`;
  $('summary-validation').textContent = `Median peer-cap error ${info.looFullCurve.toFixed(2)}x vs ${info.looFullInc.toFixed(2)}x baseline`;
  $('model-strip').innerHTML = `
<div class="stat"><b>${money(total)}</b><span>combined implied value</span></div>
<div class="stat"><b>${money(rows[0].implied_value_usd)}</b><span>top of the board: ${esc(rows[0].name)}</span></div>
<button class="stat statbtn" data-el="stat-live" type="button"><b>${live.length}</b><span>token-recorded protocols · Open directory</span></button>`;
  $('stat-live').addEventListener('click', () => show('live-view'));
  const aboveFloor = rows.filter((r) => !r.watchlist && r.tvl_usd >= inputs.floor_usd).length;
  const belowFloor = rows.length - wl - aboveFloor;
  $('subline').textContent = `The snapshot records ${inputs.pre.length + inputs.screened_count} protocols with no token: ${rows.length} are ranked above - the ${wl} watchlist members, ${aboveFloor} more at or above the $${(inputs.floor_usd / 1e6).toFixed(0)}M watchlist floor, and ${belowFloor} below it - and ${inputs.screened_count} are screened out by the radar's eligibility rule. The ${live.length} token-recorded protocols are not ranked; the model fits its size curve to the ${peerCount} of them whose market cap is recorded.`;
  $('validation').innerHTML = `
<p class="work-line">Leave-one-out, full board formula: each of the ${info.pts.length} peers predicted from a fit made without it, with its own momentum and maturity applied - median peer-cap error ${info.looFullCurve.toFixed(2)}x for the size curve, ${info.looFullInc.toFixed(2)}x for the previous category-multiple model. The curve alone, before the two adjustments: ${info.looCurve.toFixed(2)}x.</p>
<p class="work-line">Time split, full formula: fit on the ${info.splitTrain} peers listed before ${esc(info.splitDate)}, tested on the ${info.splitTest} listed later - median peer-cap error ${info.tsFullCurve.toFixed(2)}x for the curve, ${info.tsFullInc.toFixed(2)}x for the category model.</p>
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
  $('wl-only').addEventListener('change', (e) => {
    state.wlOnly = e.target.checked;
    const sort = $('sort');
    sort.querySelector('[value="priority"]').hidden = !state.wlOnly;
    if (!state.wlOnly && state.sort === 'priority') {
      sort.value = state.sort = 'rank';
      state.dir = 1;
    }
    renderBoard();
  });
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
  renderBoard();
  renderLive();
}

init();
