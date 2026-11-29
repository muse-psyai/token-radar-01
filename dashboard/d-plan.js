const PM = typeof window === 'undefined' ? require('./a-model.js') : window.RadarModel;
function planNumbers(p) {
  const r = PM.planRows.get(p.slug), v = p.tvl_usd, t = v >= 5e8 ? 3 : v >= 1e8 ? 2 : v >= 2e7 ? 1 : 0;
  const ranges = [[100,500],[250,1000],[500,2000],[1000,5000]], old = [40,60,100,150][t];
  const low = r.priority ? (r.priority <= 14 ? 2500 : r.priority <= 27 ? 1000 : 250) / (r.confidence === 'Sparse' ? 2 : 1) : ranges[t][0];
  const high = r.priority ? low : ranges[t][1], fee = Math.min(old, Math.floor(low/10));
  const c = p.change_7d;
  const [phase, decision] = c === null ? ['observe', 'Log a second weekly TVL before funding.'] :
    c <= -10 ? ['pause', 'Pause funding for two weekly TVL checks.'] :
    c < 0 ? ['wait', 'Wait for a flat or rising week before adding.'] :
    ['test', 'Test the exit before increasing size.'];
  return {low, high, fee, stop: Math.floor(v/2), phase, decision};
}
PM.planNumbers = planNumbers;
if (typeof module !== 'undefined') module.exports = { planNumbers };
