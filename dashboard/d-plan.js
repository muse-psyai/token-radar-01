const PM = typeof window === 'undefined' ? require('./a-model.js') : window.RadarModel;
function planNumbers(p) {
  const r = PM.planRows.get(p.slug), v = p.tvl_usd, t = v >= 5e8 ? 3 : v >= 1e8 ? 2 : v >= 2e7 ? 1 : 0;
  const ranges = [[100,500],[250,1000],[500,2000],[1000,5000]], old = [40,60,100,150][t];
  const low = r.priority ? (r.priority <= 14 ? 2500 : r.priority <= 27 ? 1000 : 250) / (r.confidence === 'Sparse' ? 2 : 1) : ranges[t][0];
  const high = r.priority ? low : ranges[t][1], fee = Math.min(old, Math.floor(low/10));
  const c = p.change_7d, weeks = c <= -10 ? 2 : c < 0 ? 1 : 0;
  const phase = c === null ? 'observe' : ['test', 'wait', 'pause'][weeks];
  return {low, high, fee, stop: Math.floor(v/2), phase,
    decision: c === null ? 'Log a second weekly TVL.' :
      weeks ? `After a ${-c}% fall, wait for ${weeks} flat or rising week${weeks > 1 ? 's in a row' : ''}.` :
      `${c ? `TVL rose ${c}%. ` : ''}Test the exit if total costs fit $${fee}.`};
}
PM.planNumbers = planNumbers;
if (typeof module !== 'undefined') module.exports = { planNumbers };
