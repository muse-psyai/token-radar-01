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
  const compact = (v, lossless = false) => {
    const [unit, suffix, digits] = v >= 1e9 ? [1e9, 'B', 2] :
      v >= 1e6 ? [1e6, 'M', 1] : [1e3, 'K', 1];
    if (v < 1e3 || (lossless && v % (unit / 10 ** digits) !== 0)) return fmt(v);
    return '$' + (v / unit).toFixed(digits) + suffix;
  };
  const capital = compact(n.low, true) + (n.high === n.low ? '' : '–' + compact(n.high, true));
  const [question, review] = farmQuestions[p.category] || ['check whether the official route has a reversible test', 'review the terms and exit route'];
  const listing = `the ${p.name} listing`;
  const place = p.chains.length === 1 ? `${p.chains[0]} in ${listing}` :
    p.chains.length ? `${listing} (${p.chains.slice(0, 3).join(', ')})` : listing;
  const allocation = p.category === 'Risk Curators' || p.category === 'Onchain Capital Allocator';
  const focus = allocation ? `${question}. For the route, start with ${place}` : `start with ${place} and ${question}`;
  let first;
  switch (n.phase) {
    case 'observe':
      first = `The 7d change is missing. ${decision} Open a dated log at $0 with the snapshot TVL (about ${compact(p.tvl_usd)}). While waiting for the next weekly reading to establish direction, ${focus}.`;
      break;
    case 'pause':
      first = `${decision} Keep ${capital} uncommitted. During the pause, ${focus}.`;
      break;
    case 'wait':
      first = `Start with ${place}. While ${capital} stays unspent, ${question}. ${decision} Compare next week's reading with the exact snapshot TVL (about ${compact(p.tvl_usd)}).`;
      break;
    case 'test':
      first = `${c === 0 ? 'TVL was flat. ' : ''}${decision} Before the smallest round trip, ${focus}. Reconcile the test before using more of the ${capital} working budget.`;
      break;
  }
  const back = n.phase === 'test' ? 'a way back' : 'the withdrawal terms';
  const route = `Confirm the official route, the accepted asset and ${back}.`;
  const checks = allocation ? `Give the allocation question and the route 10 minutes in total. ${route}` :
    `${route} Allow 10 minutes for this and the question above together.`;
  const spend = n.phase === 'observe' ? `If the next weekly change is -10% or worse, wait for two consecutive flat or rising weeks. After a smaller fall wait for one. Once clear, consider a reversible test within ${capital}.` : n.phase === 'pause' ? 'After two consecutive flat or rising weeks, consider a small reversible test.' : n.phase === 'wait' ? 'After a flat or rising weekly reading, try the smallest reversible position.' : 'Try the smallest round trip. Compare starting and returned balances and count all charges before a second deposit.';
  const limit = n.phase === 'test' && p.category === 'Risk Curators' ?
    'Before committing the balance, check whether the curator discloses a remaining allocation limit. ' : '';
  return [
    first,
    `${checks} If terms are unclear, leave $0 committed.`,
    `Skip funding at or below the TVL stop. Also skip if a quote is missing, the minimum exceeds ${fmt(n.high)}, or entry, test, use and exit together cost more than ${fmt(n.fee)}. ${spend}`,
    `Set aside 15 min/week for at least eight weeks of review. Before adding, ${review}. ${limit}Reserve exit costs.`,
    `Keep a dated record of TVL, balance, receipts and fees (5 min/week). ${n.phase === 'test' ? 'If you tested the exit, record the amount recovered. ' : ''}The snapshot gives no reward terms.`,
    `Halve the snapshot TVL and round down to the dollar (about ${compact(n.stop)}). Stop adding at or below that level. Withdraw if the product winds down or a token is officially ruled out. Use the official claim page only if a claim is announced.`,
  ];
}
if (typeof window !== 'undefined') { window.RadarModel.farmSteps = farmSteps; window.RadarModel.preparePlans = preparePlans; }
if (typeof module !== 'undefined') module.exports = { farmSteps, preparePlans };
