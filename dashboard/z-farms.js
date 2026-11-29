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
const farmActions = {
  'Risk Curators': 'Enter a curated vault|Review allocations and caps weekly',
  'Onchain Capital Allocator': 'Enter a strategy vault|Compare drawdown with holding monthly',
  Lending: 'Supply collateral|Borrow at low LTV and test repayment and withdrawal',
  RWA: 'Check onboarding and enter the fund|Review assets and redemption monthly',
  'Basis Trading': 'Open a small hedged basis position|Check funding and hedge drift weekly',
  Yield: 'Enter a yield vault|Review yield sources and redemption monthly',
  CDP: 'Post collateral and mint conservatively|Check liquidation buffer weekly',
  Dexs: 'Make a small swap|Review execution and pool exposure weekly',
  Restaking: 'Enter a restaking vault|Check operators, slashing and exit terms monthly',
  Chain: 'Use the canonical bridge|Test a native app and the route back',
  Payments: 'Fund a Lightning wallet with a channel to a well-connected node|Pay a small invoice to verify routing and check channel balances weekly',
  'Collateral Markets': 'Enter a collateral vault|Check what it secures and review slashing monthly',
  'Stablecoin Wrapper': 'Wrap a small stablecoin balance|Test unwrapping and check the peg weekly',
  CeDeFi: 'Check custody and enter the earn product|Test withdrawal and review counterparty exposure monthly',
  'Staking Pool': 'Check the unbonding period before staking|Review validator exposure, fees and slashing monthly',
  'Governance Incentives': 'Check access and enter the governance product|Review proposals and vote where eligible',
  Insurance: 'Enter an underwriting pool after reading the terms|Review claims, coverage and capacity monthly',
  Derivatives: 'Open a small margin position|Review margin and close the position',
  'Yield Aggregator': 'Enter an aggregator vault|Review underlying strategies monthly',
  'Prediction Market': 'Place a small order in a liquid market|Review market resolution rules and exposure weekly',
  'CDP Manager': 'Open a managed collateral position|Review liquidation buffer and manager changes weekly',
  'OTC Marketplace': 'Complete required onboarding and place a small OTC order|Verify settlement and log the quoted spread',
  Farm: 'Enter a verified pool|Review terms and check fees and withdrawals weekly',
  'Cross Chain Bridge': 'Test a bridge transfer to a chain you use|Check settlement and test the return route',
  'Liquidity Manager': 'Enter a managed liquidity vault|Compare fees with impermanent loss monthly',
  'Anchor BTC': 'Test the supported BTC deposit route|Test redemption and review custodian exposure',
  'Leveraged Farming': 'Enter a vault at its lowest leverage setting|Check position health and liquidation buffer weekly',
  'Crypto Card Issuer': 'Complete required onboarding and fund a card|Track normal purchases and review conversion and card fees',
  'Options Vault': 'Enter a vault after checking option exposure|Track strike choices and results over a full cycle',
  'Dual-Token Stablecoin': 'Acquire the stablecoin side of the system|Check the peg and the redemption path weekly',
  'Decentralized BTC': 'Test a small wrapped BTC deposit|Test redemption and review bridge or signer risk',
  'Uncollateralized Lending': 'Enter a pool after checking borrowers and terms|Review repayments monthly and stop adding on missed payments',
  Privacy: 'Test a small deposit where access is permitted|Test withdrawals and retain transaction records',
  Indexes: 'Acquire a small index position|Review composition and costs at the next rebalance',
  'Interest Rate Derivatives': 'Open a small position after checking rate and margin terms|Review exposure and close or roll at cycle end',
  general: 'Test the verified main product|Review the position and test withdrawals before adding',
};

function farmSteps(p) {
  const n = FarmModel.planNumbers(p), r = FarmModel.planRows.get(p.slug), fmt = v => '$' + v.toLocaleString('en-US');
  const capital = fmt(n.low) + (n.high === n.low ? '' : '-' + fmt(n.high));
  const [commit, use] = (farmActions[p.category] || farmActions.general).split('|');
  const priority = r.priority ? ` Priority #${r.priority} of ${FarmModel.watchCount}; low / TVL ${r.ratio.toFixed(3)}x.` : '';
  return [
    `Verify. Find ${p.name}'s official route${p.chains.length ? ` on ${p.chains[0]}` : ''}, accepted asset and withdrawal terms. Stop with $0 if unresolved after 10 minutes.`,
    `Commit. Test first. Scale toward ${capital} only after the Use check clears. ${commit}.`,
    `Use. ${use}. ${n.decision}${p.change_7d !== null && p.change_7d < 0 ? " next week" : ""}. Allow 15 minutes per review.`,
    `Plan block. Capital ${capital}; cumulative deposit, test, use and withdrawal costs capped at ${fmt(n.fee)}. Plan 8+ weeks. Hold at half TVL. Withdraw on wind-down or official rule-out.${priority}`,
    'Record. Keep a dated log of deposits, withdrawals, balances and fees (5 minutes weekly). No reward terms are published in this snapshot.',
    `Exit. Stop adding at or below TVL ${fmt(n.stop)}. Withdraw on wind-down or official rule-out; claim only if officially announced, via the official page.`,
  ];
}
if (typeof window !== 'undefined') { window.RadarModel.farmSteps = farmSteps; window.RadarModel.preparePlans = preparePlans; }
if (typeof module !== 'undefined') module.exports = { farmSteps, preparePlans };
