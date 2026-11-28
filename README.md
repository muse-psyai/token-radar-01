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
  symbol) and is not a wrapped, staked or bridged product of a token that already trades —
  the snapshot watchlist's own rule, applied at every TVL, so the board holds all 40
  watchlist protocols plus the early ones below the $50M floor (201 rows on this snapshot).
- **Multiple.** Each category's traded protocols contribute a market-cap / TVL ratio. The
  board uses the category median, shrunk toward the global median by the peer count —
  `(n × category median + 4 × global median) / (n + 4)` — with ratios winsorised to
  [0.02, 4] so one outlier cannot carry a category.
- **Adjustments.** The multiple is applied to TVL, then adjusted by seven-day momentum
  (clamped to ±30%, worth at most ±15%) and by the tokenless track record (up to +25% at
  three years listed with no token).
- **Bands and confidence.** Each row carries a peer band (the category's Q1–Q3 ratios, or
  the global quartiles when the category has fewer than four peers) and a confidence grade
  from the peer count, so a reader can see how much of a rank is evidence.

## The dashboard

`dashboard/` is a static page (no framework, no network): a sortable, filterable board
(search, category, minimum TVL, watchlist-only), a detail view per protocol with the
model's working and the farm plan, and the method stated on the page.

## Run it

```
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

Node 22, standard library only. The run is deterministic: the same snapshot bytes give
the same `board.json`, `data.js`, `dashboard/`, `screenshots/` and `dossier.json` bytes.

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
