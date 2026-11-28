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
- **Multiple.** Each category's traded protocols contribute a market-cap / TVL ratio. The
  board uses the category median, shrunk toward the global median by the peer count —
  `(n × category median + 6 × global median) / (n + 6)` — with ratios winsorised to
  [0.02, 4] so one outlier cannot carry a category.
- **Adjustments.** The multiple is applied to TVL, then adjusted by seven-day momentum
  (clamped to ±30%, worth at most ±15%) and by the months tracked with no token (up to
  +25% at three years).
- **Bands and confidence.** Each row carries a peer band (the category's Q1–Q3 ratios, or
  the global quartiles when the category has fewer than four peers) and a confidence grade
  from the peer count, so a reader can see how much of a rank is evidence.

## The dashboard

`dashboard/` is a static page (no framework, no network): a sortable, filterable board
(search, category, confidence, minimum TVL, watchlist-only — the filtered view keeps the
original ranks and labels itself "Snapshot watchlist · 40 of 201"), a detail view per
protocol with the model's working for that row — the peers behind its multiple, named
when there are few enough to name, the shrinkage arithmetic, and a sensitivity figure
with the largest peer removed from both the category and the global pool — its farm
plan, and a second view listing the 416 token-recorded protocols the model reads its
ratios from, the 128 of them that supplied a peer ratio marked as peers.

Every farm plan has the same six steps: verify the route in (the plan stops there,
with $0 committed, if the product is not live or the route is unclear), the category's
deposit action with the stake named as committed capital rather than a cost, the usage
loop, a budget capping non-recoverable costs, the dated log to keep, and the exit and
skip rules. The wording is generated per category archetype — a payments network is
told to route payments, never to bridge — with the protocol's name, chains, size tier
and tracked-since date filled in from the snapshot.

The model itself lives in `dashboard/a-model.js`, one file that this program (Node) and
the page both load, with farm plans in `dashboard/z-farms.js` and the input parsing in
`dashboard/y-parse.js`. `main.ts` projects the snapshot into two compact input texts
(generated at run time): `dashboard/b-inputs.js` — dictionaries, the watchlist, every
ranked record and every peer record — and `dashboard/e-inputs-rest.js` — the remaining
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
