// Token Launch Radar: renders window.RADAR (written by main.ts beside this page).
// Board with search, category / TVL / watchlist filters and five sort orders, plus a
// detail view per protocol with the model's working and the farm plan. No network.

const R = window.RADAR;
const rows = R.rows;
const state = { q: '', cat: 'all', conf: 'all', minTvl: 0, wlOnly: false, sort: 'rank', dir: 1 };

const $ = (id) => document.getElementById(id);

/** Whole dollars as $1.23B / $456M / $789K / $950. */
function money(v) {
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v}`;
}

/** A signed percentage, or a dash when the snapshot does not report one. */
function pct(v) {
  if (v === null || v === undefined) return '<span class="muted">-</span>';
  const cls = v >= 0 ? 'pos' : 'neg';
  return `<span class="${cls}">${v >= 0 ? '+' : ''}${v.toFixed(1)}%</span>`;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** The rows the current controls select, in the current sort order. */
function visible() {
  let out = rows.filter((r) =>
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

/** Mark the header of the active sort column with a direction arrow. */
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

/** The category bars: combined implied value per category, widest first; click one to filter the board. */
function renderCatBars() {
  const totals = new Map();
  for (const r of rows) {
    const c = r.category ?? 'Uncategorised';
    totals.set(c, (totals.get(c) || 0) + r.implied_value_usd);
  }
  const top = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const max = top.length ? top[0][1] : 1;
  $('catbars').innerHTML = '<h2>Implied value by category</h2>' + top.map(([cat, v]) => `
    <div class="catbar" data-cat="${esc(cat)}">
      <span class="cb-name">${esc(cat)}</span>
      <span class="cb-track"><span class="cb-fill" style="display:block;width:${Math.max(3, (v / max) * 100)}%"></span></span>
      <span class="cb-val">${money(v)}</span>
    </div>`).join('');
  for (const b of document.querySelectorAll('.catbar')) {
    b.addEventListener('click', () => {
      state.cat = b.dataset.cat === 'Uncategorised' ? 'all' : b.dataset.cat;
      $('cat').value = state.cat;
      renderBoard();
    });
  }
}

function renderBoard() {
  const list = visible();
  $('count').textContent = `${list.length} of ${rows.length} protocols`;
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
  for (const tr of document.querySelectorAll('#rows tr')) {
    tr.addEventListener('click', () => showDetail(tr.dataset.slug));
  }
  markHeaders();
}

/** Where the implied value sits inside its peer band, as a percentage along the bar. */
function bandPos(r) {
  const span = r.band_high_usd - r.band_low_usd;
  if (!(span > 0)) return 50;
  const p = ((r.implied_value_usd - r.band_low_usd) / span) * 100;
  return Math.max(0, Math.min(100, p)).toFixed(1);
}

/** The detail view: facts, the model's working for this row, and its farm plan. */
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
        <div class="fact"><b>${months}</b><span>Tokenless track record</span></div>
      </div>
      <div class="bandbar">
        <div class="bb-track"><span class="bb-marker" style="left:${bandPos(r)}%"></span></div>
        <div class="bb-labels"><span>Peer band low ${money(r.band_low_usd)}</span><b>Implied ${money(r.implied_value_usd)}</b><span>Peer band high ${money(r.band_high_usd)}</span></div>
      </div>
      <h3>How this value is derived</h3>
      <p>The ${esc(r.category ?? 'uncategorised')} category has ${r.peers} traded peer${r.peers === 1 ? '' : 's'} in the snapshot.
      Their median market-cap / TVL ratio, shrunk toward the global median and winsorised, gives the
      ${r.multiple.toFixed(2)}x multiple. Applied to ${esc(r.name)}'s TVL of ${money(r.tvl_usd)} and adjusted for
      its seven-day momentum and its ${months} without a token, the model lands on ${money(r.implied_value_usd)}.
      Confidence is ${r.confidence}: it grades the peer evidence behind the multiple, not the protocol itself.</p>
      <h3>Farm plan</h3>
      <ol>${r.farm_steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
    </div>`;
  $('board-view').hidden = true;
  $('detail-view').hidden = false;
  window.scrollTo(0, 0);
}

function showBoard() {
  $('detail-view').hidden = true;
  $('board-view').hidden = false;
}

function init() {
  $('stamp').innerHTML = `Snapshot ${esc(R.as_of)}<br>${R.protocol_count} protocols scanned`;
  const wl = rows.filter((r) => r.watchlist).length;
  const total = rows.reduce((s, r) => s + r.implied_value_usd, 0);
  $('model-strip').innerHTML = `
    <div class="stat"><b>${rows.length}</b><span>pre-token protocols ranked</span></div>
    <div class="stat"><b>${wl}</b><span>watchlist protocols (TVL &ge; ${money(R.floor_usd)})</span></div>
    <div class="stat"><b>${money(total)}</b><span>combined implied value</span></div>
    <div class="stat"><b>${money(rows[0].implied_value_usd)}</b><span>top of the board: ${esc(rows[0].name)}</span></div>
    <div class="stat"><b>${R.tokenised_count}</b><span>protocols already trade a token - the market prices those, not the radar</span></div>`;
  const cats = [...new Set(rows.map((r) => r.category ?? 'Uncategorised'))].sort();
  $('cat').innerHTML = '<option value="all">All categories</option>' +
    cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  $('q').addEventListener('input', (e) => { state.q = e.target.value.trim().toLowerCase(); renderBoard(); });
  $('cat').addEventListener('change', (e) => { state.cat = e.target.value; renderBoard(); });
  $('conf').addEventListener('change', (e) => { state.conf = e.target.value; renderBoard(); });
  $('min-tvl').addEventListener('change', (e) => { state.minTvl = Number(e.target.value); renderBoard(); });
  $('sort').addEventListener('change', (e) => { state.sort = e.target.value; state.dir = 1; renderBoard(); });
  $('wl-only').addEventListener('change', (e) => { state.wlOnly = e.target.checked; renderBoard(); });
  for (const th of document.querySelectorAll('th.sortable')) {
    th.addEventListener('click', () => {
      if (state.sort === th.dataset.sort) state.dir *= -1;
      else { state.sort = th.dataset.sort; state.dir = 1; $('sort').value = state.sort; }
      renderBoard();
    });
  }
  $('back').addEventListener('click', showBoard);
  renderCatBars();
  renderBoard();
}

init();
