const PM = typeof window === 'undefined' ? require('./a-model.js') : window.RadarModel;
PM.indexPlanRows = rows => {
  const ratio = r => r.band_low_usd / r.tvl_usd;
  const order = rows.filter(r => r.watchlist).sort((a,b) => ratio(b) - ratio(a) || a.rank - b.rank || (a.slug < b.slug ? -1 : 1));
  PM.watchCount = order.length;
  PM.planRows = new Map(rows.map(r => [r.slug, {confidence: r.confidence, priority: order.indexOf(r) + 1, ratio: ratio(r)}]));
};
function planNumbers(p) {
  const r = PM.planRows.get(p.slug), v = p.tvl_usd, t = v >= 5e8 ? 3 : v >= 1e8 ? 2 : v >= 2e7 ? 1 : 0;
  const ranges = [[100,500],[250,1000],[500,2000],[1000,5000]], old = [40,60,100,150][t];
  const low = r.priority ? (r.priority <= 14 ? 2500 : r.priority <= 27 ? 1000 : 250) / (r.confidence === 'Sparse' ? 2 : 1) : ranges[t][0];
  const high = r.priority ? low : ranges[t][1], fee = Math.min(old, Math.floor(low/10));
  const c = p.change_7d, weeks = c <= -10 ? 2 : c < 0 ? 1 : 0;
  const phase = c === null ? 'observe' : ['test', 'wait', 'pause'][weeks];
  const move = Math.abs(c) < 0.05 ? 'less than 0.1' : Math.abs(c).toFixed(1);
  return {low, high, fee, stop: Math.floor(v/2), phase,
    decision: c === null ? 'Log a second weekly TVL.' :
      weeks ? `TVL fell ${move}%. Wait for ${weeks === 1 ? 'a flat or rising week' : 'two flat or rising weeks in a row'}.` :
      `${c ? `TVL rose ${move}%. ` : ''}Test the exit only if total costs are $${fee} or less.`};
}
PM.planNumbers = planNumbers;
if (typeof module !== 'undefined') module.exports = { planNumbers };
