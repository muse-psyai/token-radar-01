function farmPriority(row) { return row.band_low_usd / row.tvl_usd; }

function watchlistOrder(rows) {
  return rows.filter((r) => r.watchlist)
    .sort((a, b) => farmPriority(b) - farmPriority(a) || a.rank - b.rank);
}

function testCapital(row, index, count) {
  const tier = [2500, 1000, 250][Math.floor(3 * index / count)];
  return row.confidence === 'Sparse' ? tier / 2 : tier;
}

const farmOrder = ['Verify', 'Commit', 'Use', 'Plan block', 'Record', 'Exit'];
const farmChecks = 'product live, asset accepted, and how withdrawals work';
const farmStop = 'Stop with $0 committed unless all three pass within about 10 minutes.';
const farmBudgetRule = 'Capital|Non-recoverable costs|Plan at least 8 weeks|Set exit trigger';
const farmRecord = 'No reward terms are published. Nothing in the log is owed to you.';
const farmExit = 'Stop adding if TVL halves. Withdraw if the product shuts down.';
const farmUpsize = 'If 7d TVL fell, wait for the next weekly TVL check before upsizing.';

const riskCurators = 'Enter a curated vault|Review market allocations and caps weekly';
const capitalAllocator = 'Enter a strategy vault|Compare its drawdown with holding monthly';
const lending = 'Supply collateral|Borrow at low LTV and test repayment and withdrawal';
const rwa = 'Verify onboarding and enter the fund|Review assets and redemption terms monthly';
const basisTrading = 'Open a small hedged basis position|Check funding and hedge drift weekly';
const yieldVault = 'Enter a yield vault|Check the source of yield and redemption terms monthly';
const cdp = 'Post collateral and mint conservatively|Check liquidation buffer weekly';
const dexs = 'Make a small swap|Check execution and monitor pool exposure weekly';
const derivatives = 'Open a small margin position|Review margin and close the position';
const restaking = 'Enter a restaking vault|Check operators, slashing and exit terms monthly';
const yieldAggregator = 'Enter an aggregator vault|Review underlying strategies monthly';
const chain = 'Use the canonical bridge|Test a native app and the route back';
const payments = 'Fund a working wallet|Make real payments and check settlement weekly';

const farmActions = {
  ...(typeof window === 'undefined' ? require('./z-farm-actions.js') : window.RadarFarmActions),
  'Risk Curators': riskCurators,
  'Onchain Capital Allocator': capitalAllocator,
  Lending: lending,
  RWA: rwa,
  'Basis Trading': basisTrading,
  Yield: yieldVault,
  CDP: cdp,
  Dexs: dexs,
  Derivatives: derivatives,
  Restaking: restaking,
  'Yield Aggregator': yieldAggregator,
  Chain: chain,
  Payments: payments,
};

function feeCap(tvl) {
  if (tvl >= 500000000) return 150;
  if (tvl >= 100000000) return 100;
  return tvl >= 20000000 ? 60 : 40;
}

function stakeTier(tvl) {
  if (tvl >= 500000000) return '$1,000-$5,000';
  if (tvl >= 100000000) return '$500-$2,000';
  return tvl >= 20000000 ? '$250-$1,000' : '$100-$500';
}

function farmSteps(row, protocol, index, count) {
  const watch = index !== undefined;
  const venue = protocol.chains[0] ?? 'a chain confirmed in the official app';
  const capital = watch ? '$' + testCapital(row, index, count).toLocaleString('en-US') : stakeTier(row.tvl_usd);
  const allocation = watch
    ? `Watchlist priority #${index + 1} of ${count} (low band / TVL ${farmPriority(row).toFixed(3)}x). Test capital is an allocation heuristic, not a reward estimate.`
    : 'Set working capital before starting.';
  const action = Object.hasOwn(farmActions, row.category) ? farmActions[row.category] : farmActions.general;
  const [commit, use] = action.split('|');
  const verify = `Open ${row.name}'s official app via its DefiLlama listing. Confirm three things on ${venue}: ${farmChecks}. ${farmStop}`;
  const weeklyCheck = row.change_7d < 0 ? ' ' + farmUpsize : '';
  const [capitalRule, costRule, horizonRule, exitRule] = farmBudgetRule.split('|');
  const budget = `${capitalRule} ${capital}. ${costRule} capped at $${feeCap(row.tvl_usd)} (fees, spreads, interest). ${horizonRule}. ${exitRule}: TVL halves, the product winds down or a token is officially ruled out. ${allocation}`;
  const record = `Keep a dated log of deposits, withdrawals, balances and fees (5 minutes weekly). ${farmRecord}`;
  const exit = `${farmExit} Withdraw at the next review if a token is officially ruled out. If a claim process is officially announced, use only the official claim page.${weeklyCheck}`;
  const steps = [verify, `${commit} on ${venue} with ${capital} in working capital.`,
    `${use}. Allow about 15 minutes per review.`, budget, record, exit];
  return farmOrder.map((name, i) => `${name}. ${steps[i]}`);
}

function addFarmPlans(rows, protocols) {
  const order = watchlistOrder(rows);
  const priorities = new Map(order.map((row, i) => [row.slug, i]));
  const bySlug = new Map(protocols.map((p) => [p.slug, p]));
  for (const row of rows) {
    row.farm_steps = farmSteps(row, bySlug.get(row.slug), priorities.get(row.slug), order.length);
  }
}

if (typeof window !== 'undefined') window.RadarModel.addFarmPlans = addFarmPlans;
if (typeof module !== 'undefined') module.exports = { addFarmPlans, watchlistOrder };
