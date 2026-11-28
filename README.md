# Token Launch Radar

A dashboard that ranks protocols which record no token yet by **implied value** — what a
token launch would be worth if the protocol's record stayed as it is — with a concrete farm
plan for every row.

Built for the make.fun bounty
[Build the best token launch radar](https://make.fun/bounty/token-radar-01).

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/muse-psyai/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/muse-psyai/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

## The model

Every figure comes from the sealed snapshot the program reads; no protocol name is ever
special-cased.

- **Eligibility.** A protocol joins the board when it records no token (no CoinGecko id, no
  symbol) and the radar's own eligibility rule — applied at every TVL — lets it through:
  its category is not an excluded one (bridges, liquid staking/restaking, CEX), and its
  name marks it as neither a wrapped/staked product, an exchange product, nor a later
  version of a listed protocol. The board holds the watchlist members plus the early
  protocols below the $50M floor (201 rows on this snapshot: the 40 watchlist members,
  20 more at or above the floor, 141 below it). The watchlist itself is the snapshot's
  own list (DefiLlama's); coverage is measured against that list — 40 of 40 members
  ranked — not re-derived, since the list was also drawn with fields the snapshot does
  not carry. The 141 protocols the rule screens out are accounted for on the page by
  the first rule that caught each, and their slugs ship in the inputs.
- **Size curve.** The 128 traded protocols with a usable market cap are the peers. The
  model is a single curve fitted to them: a Theil–Sen fit of log market cap on log TVL
  (the median pairwise slope, then the median residual intercept) — on this snapshot,
  about $16.8M × (TVL / $100M)^0.555. A constant market-cap/TVL multiple cannot hold
  across sizes: ten times the TVL is worth about 3.6 times as much, not ten times, so
  each row's multiple is the curve's value at its own TVL divided by that TVL.
- **Adjustments.** The curve value is adjusted by seven-day momentum (clamped to ±30%,
  worth at most ±15%) and by the months tracked with no token (up to +25% at three
  years).
- **Validation.** The curve replaced a category-median multiple model on held-out
  evidence, and the checks ship with the entry (`dashboard/c-validate.js`, attached to
  the same shared model), scoring the full board formula — curve, momentum and
  maturity together: leave-one-out over all 128 peers — median peer-cap error 3.48× for the
  curve against 5.15× for the category model; and a time split (fit on the 63 peers
  listed before 2024-12-19, tested on the 32 listed later) — 2.83× against 4.91×.
  (The curve alone, before the two adjustments, scores 3.51× and 2.86×.) Both
  checks predict recorded market caps in this one snapshot; launch prices are not
  observable, so they compare models, not prophecies. Each row's range is the central
  half of the full formula's leave-one-out prediction ratios, and its peer-density
  grade counts the traded peers of comparable size (TVL within ×1.5) — a count of
  local evidence, not an accuracy grade.

## The dashboard

`dashboard/` is a static page (no framework, no network): a sortable, filterable board
(search, category, peer density, minimum TVL and watchlist-only). The watchlist view
shows plan priority alongside board rank. The **Low cap / TVL first** sort uses
held-out low divided by TVL. Each detail shows the model arithmetic, comparable peers,
held-out and deletion ranges, train-only calibration, rank stability and the farm plan. The separate directory
lists the 416 token-recorded protocols, with the 128 used to fit the curve marked as peers.

Every farm plan has the same six steps: verify the route in (three confirmations —
the product live, the asset it takes, the withdrawal terms — and the plan stops
there, with $0 committed, if any cannot be confirmed in about 10 minutes), the
category's first action on the protocol's first snapshot chain, the follow-up,
a plan block with a test budget, cost cap, horizon and exit trigger, a log of
costs and exposure, and exit rules. Skip the route before committing if quoted
entry and exit costs exceed the cap. The cap is the lesser of the TVL-based
ceiling and 10% of the test budget's lower endpoint, rounded down to dollars.
No reward terms are published in this snapshot. The top, middle and bottom
watchlist priority terciles use $2,500, $1,000 and $250 as illustrative test
budgets, halved for Sparse peer density. These are capital sizing heuristics.
A negative seven-day TVL change requires a weekly TVL recheck before upsizing.

The model itself lives in `dashboard/a-model.js` with the validation checks in
`dashboard/c-validate.js`, the farm plans and action table in `dashboard/d-farms.js`, and the input
parsing in `dashboard/y-parse.js` — the same files this program (Node) and the page
both load. `main.ts` projects the snapshot into two compact input texts (generated at
run time): `dashboard/b-inputs.js` — dictionaries, the watchlist, every ranked record
and every peer record — and `dashboard/e-inputs-rest.js` — the remaining
token-recorded protocols and the screened-out slugs. The page parses those same bytes
and computes its own board from them. The values on the page are never copied from
`board.json`; the page exposes its computed rows as `window.RADAR_BOARD` so the two can
be checked against each other (they agree on every field of every row).

## Run it

```
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

Node 22, standard library only. The run is deterministic: the same snapshot bytes give
the same `board.json`, `dashboard/` (including the generated input files),
`screenshots/` and `dossier.json` bytes.

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
