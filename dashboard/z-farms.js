const FarmModel = typeof window !== 'undefined' ? window.RadarModel : require('./a-model.js');
// The preliminary board supplies priority and density without changing the value model.
function preparePlans(inputs) {
  const model = FarmModel;
  const real = model.farmSteps;
  model.farmSteps = () => [];
  const rows = model.buildBoard(inputs);
  model.farmSteps = real;
  const order = rows.filter(r => r.watchlist).sort((a,b) => b.band_low_usd / b.tvl_usd - a.band_low_usd / a.tvl_usd || a.rank - b.rank || (a.slug < b.slug ? -1 : 1));
  model.watchCount = order.length;
  model.planRows = new Map(rows.map(r => [r.slug, { confidence: r.confidence, priority: order.indexOf(r) + 1, ratio: r.band_low_usd / r.tvl_usd }]));
}
// Questions to verify, not claims that a product has these features.
const farmQuestions = {
  'Risk Curators': ['identify the largest disclosed allocation', 'compare disclosed exposures'],
  'Onchain Capital Allocator': ['check disclosed allocations and withdrawal terms', 'compare disclosed exposures'],
  Lending: ['check how repayment releases collateral', 'review repayment and collateral terms'],
  RWA: ['check onboarding and redemption terms', 'review any disclosed assets and redemption terms'],
  CDP: ['check collateral-release and liquidation terms', 'review any liquidation buffer'],
  Dexs: ['check the return quote', 'compare execution and return quotes'],
  Insurance: ['check what a claim would cover and when capital could be released', 'review coverage and release terms'],
  Restaking: ['check any operator, slashing and exit terms', 'review disclosed operator exposure'],
  Chain: ['check the official route back', 'review the route back'],
  Payments: ['check payment and withdrawal terms', 'review costs and balances'],
  'Collateral Markets': ['check what collateral secures and how it is released', 'review collateral terms'],
  'Stablecoin Wrapper': ['check wrapping and redemption terms', 'review redemption terms'],
  CeDeFi: ['check custody and withdrawal terms', 'review counterparty terms'],
  'Staking Pool': ['check unbonding and validator terms', 'review disclosed validator exposure'],
  'Governance Incentives': ['check access and governance terms', 'review any proposals and eligibility'],
  Derivatives: ['check margin and closing terms', 'review margin and closing terms'],
  'Cross Chain Bridge': ['check settlement and the return route', 'review settlement and return terms'],
};
function farmSteps(p) {
  const n = FarmModel.planNumbers(p), fmt = v => '$' + v.toLocaleString('en-US');
  const capital = fmt(n.low) + (n.high === n.low ? '' : '–' + fmt(n.high));
  const [question, review] = farmQuestions[p.category] || ['check whether the official route has a reversible test', 'review the terms and exit route'];
  const chain = p.chains.length ? p.chains[0] + ' is listed. ' : '';
  const change = p.change_7d === null ? 'The 7d change is missing.' : `TVL ${p.change_7d < 0 ? 'fell' : 'rose'} ${Math.abs(p.change_7d)}%.`;
  const first = n.phase === 'observe' ? `Date the ${fmt(p.tvl_usd)} TVL observation and open a log at $0. Establish direction at the next weekly reading.` : n.phase === 'pause' ? `Keep ${capital} uncommitted until two consecutive flat or rising weekly changes.` : n.phase === 'wait' ? `Compare next week's TVL with ${fmt(p.tvl_usd)}. Keep ${capital} unspent while TVL falls.` : `Reconcile the test before using more of the ${capital} working budget.`;
  const check = n.phase === 'test' ? `check the official route, accepted asset and a way back` : `check the official route, accepted asset and withdrawal terms`;
  const spend = n.phase === 'test' ? `If the quote fits the ${fmt(n.fee)} cumulative entry-through-exit cost limit, try the smallest round trip. Compare the returned balance with the starting balance and account for both fees before a second deposit` : n.phase === 'pause' ? `After two flat or rising checks, consider a small reversible test` : n.phase === 'observe' ? `After the next reading and corresponding checks, consider a small reversible test within ${capital}` : `Once TVL clears the check, ${question}. Try the smallest reversible position`;
  return [
    `${change} ${n.decision} ${first}`,
    `${chain}Spend 10 minutes to ${check}; ${question}. Leave $0 committed if terms are unclear.`,
    `${spend}${n.phase === 'test' ? '' : ` only if terms and the ${fmt(n.fee)} cumulative entry, test, use and exit cost limit can be verified`}. ${n.phase === 'test' ? 'Reserve enough of the allowance to exit.' : ''}`,
    `Allow 15 minutes per weekly review for at least eight weeks. ${n.phase === 'wait' ? 'Defer the first test again if TVL is still falling. ' : ''}${n.phase === 'test' && p.category === 'Risk Curators' ? 'Check whether the curator discloses a remaining allocation limit before committing the balance.' : `Check and ${review} before adding.`} Reserve enough of the cost allowance to exit.`,
    `Log dated TVL, balance, receipts and fees in five minutes each week${n.phase === 'test' ? ', including the amount recovered on the test' : ''}. The snapshot supplies no reward terms.`,
    `Stop adding at TVL of ${fmt(n.stop)} or less. Withdraw on wind-down or official rule-out. Use the official claim page only if a claim is announced.`,
  ];
}
if (typeof window !== 'undefined') { window.RadarModel.farmSteps = farmSteps; window.RadarModel.preparePlans = preparePlans; }
if (typeof module !== 'undefined') module.exports = { farmSteps, preparePlans };
