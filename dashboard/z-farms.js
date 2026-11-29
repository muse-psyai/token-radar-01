const FarmModel = typeof window !== 'undefined' ? window.RadarModel : require('./a-model.js');
// The preliminary board supplies priority and density without changing the value model.
// Page and main.ts share this model. y-parse.js reads b-inputs.js and e-inputs-rest.js.
//   peers    = token-recorded protocols with a usable cap (128 on this snapshot)
//   curve    = Theil-Sen fit of log(market cap) on log(TVL) over the peers
//   momentum = 1 + clamp(change_7d, -30, +30) / 200 (0.85-1.15; none: 1)
//   maturity = 1 + min(months tracked, 36) / 144    (1.00-1.25; none: 1)
//   implied  = round(curve(TVL) x momentum x maturity), at least $1
// Rows also carry a held-out range (c-validate.js) and a peer-density grade.
function preparePlans(inputs) {
  const model = FarmModel;
  const real = model.farmSteps;
  model.farmSteps = () => [];
  const rows = model.buildBoard(inputs);
  model.farmSteps = real;
  model.indexPlanRows(rows);
}
// Questions to verify, not claims that a product has these features.
const farmQuestions = {
  'Risk Curators': ['check which allocation is largest, if disclosed', 'compare disclosed exposures'],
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
  'Basis Trading': ['check how both legs could be closed', 'compare any funding costs with the basis'],
  'Yield': ['find the disclosed source of yield', 'check whether returns cover exit costs'],
  'Yield Aggregator': ['identify any underlying strategies', 'compare their exposures and exit terms'],
  'Liquidity Manager': ['check who can change the liquidity range', 'compare fees with losses from price moves'],
  'Prediction Market': ['check how the outcome is resolved', 'review settlement dates and disputes'],
  'Farm': ['check what can be deposited and withdrawn', 'review any lock period and exit costs'],
  'Anchor BTC': ['check any backing and redemption route', 'review backing disclosures and exit terms'],
  'Leveraged Farming': ['check any leverage and liquidation threshold', 'review the buffer before increasing exposure'],
  'Dual-Token Stablecoin': ['check which side can be redeemed', 'compare any redemption price with the peg'],
  'Decentralized BTC': ['check who can authorize redemption', 'review settlement and any signer changes'],
  'CDP Manager': ['check who can adjust a debt position', 'review any collateral buffer and manager changes'],
  'OTC Marketplace': ['check how a quote is settled', 'compare quoted and settled proceeds'],
  'Crypto Card Issuer': ['check eligibility and any conversion fee', 'reconcile posted charges with quoted fees'],
  'Options Vault': ['check any expiry and settlement terms', 'review exposure at the next expiry'],
  'Uncollateralized Lending': ['check recourse if a borrower misses payment', 'review disclosed repayments and arrears'],
  'Privacy': ['check how to recover a withdrawal', 'verify receipt and recovery records'],
  'Indexes': ['check the disclosed weights and rebalance rule', 'compare weights after a rebalance'],
  'Interest Rate Derivatives': ['check how a rate position can be closed', 'review any margin and reset terms'],
  'Cross Chain Bridge': ['check settlement and the return route', 'review settlement and return terms'],
};
function farmSteps(p, part = 'steps') {
  const n = FarmModel.planNumbers(p), fmt = v => '$' + v.toLocaleString('en-US');
  const c = p.change_7d, {weeks, fee} = n;
  const move = Math.abs(c) < 0.05 ? 'less than 0.1' : Math.abs(c).toFixed(1);
  const decision = n.phase === 'observe' ? 'Log a second weekly TVL.' :
    weeks ? `TVL fell ${move}%. Wait for ${weeks === 1 ? 'a flat or rising week' : 'two flat or rising weeks in a row'}.` :
    `${c ? `TVL rose ${move}%. ` : ''}Test the exit only if total costs are $${fee} or less.`;
  if (part === 'decision') return decision;
  const capital = fmt(n.low) + (n.high === n.low ? '' : '–' + fmt(n.high));
  const [question, review] = farmQuestions[p.category] || ['check whether the official route has a reversible test', 'review the terms and exit route'];
  const chain = p.chains.length ? p.chains[0] + ' is listed. ' : '';
  const change = p.change_7d === null ? 'The 7d change is missing. ' : p.change_7d === 0 ? 'TVL was flat. ' : '';
  const first = n.phase === 'observe' ? `Date the ${fmt(p.tvl_usd)} TVL observation and open a log at $0. Establish direction at the next weekly reading.` : n.phase === 'pause' ? `Keep ${capital} uncommitted until two consecutive flat or rising weekly changes.` : n.phase === 'wait' ? `Compare next week's TVL with ${fmt(p.tvl_usd)}. Keep ${capital} unspent while TVL falls.` : `Reconcile the test before using more of the ${capital} working budget.`;
  const check = n.phase === 'test' ? `check the official route, accepted asset and a way back` : `check the official route, accepted asset and withdrawal terms`;
  const spend = n.phase === 'observe' ? `If the next weekly change is -10% or worse, wait for two consecutive flat or rising weeks. After a smaller fall wait for one. Once clear, consider a reversible test within ${capital}.` : n.phase === 'pause' ? 'After two consecutive flat or rising weeks, consider a small reversible test.' : n.phase === 'wait' ? 'After a flat or rising weekly reading, try the smallest reversible position.' : 'Try the smallest round trip. Compare starting and returned balances and count all charges before a second deposit.';
  return [
    `${change}${decision} ${first}`,
    `${chain}Spend 10 minutes to ${check}; ${question}. Leave $0 committed if terms are unclear.`,
    `Skip at or below the TVL stop. Also skip for missing quotes, a minimum over ${fmt(n.high)}, or total entry, test, use and exit costs over ${fmt(n.fee)}. ${spend}`,
    `Review for 15 min/week for at least eight weeks. ${n.phase === 'test' && p.category === 'Risk Curators' ? 'Check whether the curator discloses a remaining allocation limit before committing the balance. ' : ''}${review[0].toUpperCase() + review.slice(1)} before adding. Reserve exit costs.`,
    `Date the TVL, balance, receipts and fee log (5 min/week)${n.phase === 'test' ? ', with the amount recovered if tested' : ''}. The snapshot gives no reward terms.`,
    `Stop adding at TVL of ${fmt(n.stop)} or less. Withdraw on wind-down or official rule-out. Use the official claim page only if a claim is announced.`,
  ];
}
if (typeof window !== 'undefined') { window.RadarModel.farmSteps = farmSteps; window.RadarModel.preparePlans = preparePlans; }
if (typeof module !== 'undefined') module.exports = { farmSteps, preparePlans };
