function addFarmPlans(rows, protocols) {
  const order = watchlistOrder(rows);
  const bySlug = new Map(protocols.map((p) => [p.slug, p]));
  for (const row of rows) {
    const chain = bySlug.get(row.slug).chains[0] ?? 'a verified chain';
    const [commit, use] = categoryAction(row.category).split('|');
    const { capital, cap, plan } = farmBudget(row, order.indexOf(row), order.length);
    row.farm_steps = [
      verifyRoute(row.name, chain, cap),
      `Commit. ${commit} on ${chain} with ${capital} in working capital.`,
      `Use. ${use}. Allow about 15 minutes per review.`,
      plan, farmRecord, farmExit(row),
    ];
  }
}

function categoryAction(category) {
  return Object.hasOwn(farmActions, category) ? farmActions[category] : farmActions.general;
}

// First action | follow-up.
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

function farmPriority(row) { return row.band_low_usd / row.tvl_usd; }

function watchlistOrder(rows) {
  return rows.filter((r) => r.watchlist)
    .sort((a, b) => farmPriority(b) - farmPriority(a) || a.rank - b.rank);
}

function verifyRoute(name, chain, cap) {
  return `Verify. Open ${name}'s official app via its DefiLlama listing. Confirm three things on ${chain}: product live, asset accepted, and how withdrawals work. Stop with $0 committed unless all three pass within about 10 minutes. Skip if quoted entry + exit costs exceed $${cap}.`;
}

function farmBudget(row, index, count) {
  const tvl = row.tvl_usd;
  const tier = tvl >= 500000000 ? 3 : tvl >= 100000000 ? 2 : tvl >= 20000000 ? 1 : 0;
  const ranges = [[100, 500], [250, 1000], [500, 2000], [1000, 5000]];
  const ceilings = [40, 60, 100, 150];
  const budgets = [2500, 1000, 250];
  const divisor = row.confidence === 'Sparse' ? 2 : 1;
  const amounts = index < 0 ? ranges[tier] : [budgets[Math.floor(3 * index / count)] / divisor];
  const capital = amounts.map((v) => '$' + v.toLocaleString('en-US')).join('-');
  const cap = Math.min(ceilings[tier], Math.floor(amounts[0] / 10));
  const priority = index < 0 ? '' :
    ` Watchlist priority #${index + 1} of ${count} (low cap / TVL ${farmPriority(row).toFixed(3)}x).`;
  const plan = `Plan block. Illustrative test budget ${capital} (capital sizing heuristic only). Non-recoverable costs capped at $${cap} (fees, spreads, interest). Plan at least 8 weeks. Exit trigger if TVL halves, the product winds down or a token is officially ruled out.${priority}`;
  return { capital, cap, plan };
}

const farmRecord = 'Record. No reward terms are published in this snapshot. Keep a dated log of deposits, withdrawals, balances and fees (5 minutes weekly). Nothing in the log is owed to you.';

function farmExit(row) {
  const weekly = row.change_7d < 0 ? ' If 7d TVL fell, wait for the next weekly TVL check before upsizing.' : '';
  return `Exit. Stop adding if TVL halves. Withdraw if the product shuts down or at the next review if a token is officially ruled out. Use only the official claim page if one is officially announced.${weekly}`;
}

if (typeof window !== 'undefined') window.RadarModel.addFarmPlans = addFarmPlans;
if (typeof module !== 'undefined') module.exports = { addFarmPlans, watchlistOrder };
