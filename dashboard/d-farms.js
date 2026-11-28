const farm = typeof window !== 'undefined' ? farmSupport : require('./f-farm-support.js');

function addFarmPlans(rows, protocols) {
  const order = farm.watchlistOrder(rows);
  const bySlug = new Map(protocols.map((p) => [p.slug, p]));
  for (const row of rows) {
    const chain = bySlug.get(row.slug).chains[0] ?? 'a verified chain';
    const [commit, use] = categoryAction(row.category).split('|');
    const { capital, cap, plan } = farm.farmBudget(row, order.indexOf(row), order.length);
    row.farm_steps = [
      farm.verifyRoute(row.name, chain, cap),
      `Commit. ${commit} on ${chain} with ${capital} in working capital.`,
      `Use. ${use}. Allow about 15 minutes per review.`,
      plan, farm.farmRecord, farm.farmExit(row),
    ];
  }
}

function categoryAction(category) {
  return Object.hasOwn(farmActions, category) ? farmActions[category] : farmActions.general;
}

// First action | follow-up.
const farmActions = {
  ...farm.actions,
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
};
if (typeof module !== 'undefined') module.exports = { addFarmPlans, watchlistOrder: farm.watchlistOrder };
