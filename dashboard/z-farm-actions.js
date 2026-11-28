// Additional category actions. Each pair gives the first transaction and its follow-up.
const RadarFarmActions = {
  'Prediction Market': 'Place a small order in a liquid market|Review market resolution rules and exposure weekly',
  'Collateral Markets': 'Deposit into a collateral vault|Check what it secures and review slashing terms monthly',
  'CDP Manager': 'Open a managed collateral position|Review liquidation buffer and manager changes weekly',
  'Stablecoin Wrapper': 'Wrap a small stablecoin balance|Test unwrapping and check the peg weekly',
  'OTC Marketplace': 'Complete required onboarding and place a small OTC order|Verify settlement and log the quoted spread',
  CeDeFi: 'Enter the earn product after checking custody|Test a small withdrawal and review counterparty exposure monthly',
  Farm: 'Enter a verified pool|Review terms and check fees and withdrawals weekly',
  'Staking Pool': 'Stake after checking the unbonding period|Review validator exposure, fees and slashing terms monthly',
  'Cross Chain Bridge': 'Test a bridge transfer to a chain you use|Check settlement and test the return route',
  'Liquidity Manager': 'Enter a managed liquidity vault|Compare fees with impermanent loss monthly',
  'Governance Incentives': 'Enter the governance product after checking access|Review proposals and vote where eligible',
  Insurance: 'Enter an underwriting pool after reading the terms|Review claims, coverage and capacity monthly',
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

if (typeof window !== 'undefined') window.RadarFarmActions = RadarFarmActions;
if (typeof module !== 'undefined') module.exports = RadarFarmActions;
