# Token Radar v12 build report

This commit on branch `v12` applies the Astra review to parent `7ca6f85e43cb8184324eeea05db1202ca535ed5b`. It restores the 18 category question pairs, makes the phase-specific plans put the stop, quote, minimum and cost conditions before funding, and restores the watchlist reversal and valuation context. The commit containing this report is the revised v12 commit; use `git rev-parse HEAD` to identify it without a self-referential hash. No push, bundle or submission was made.

## Acceptance evidence

- The v6 value projection is byte-identical, SHA-256 `39a5526f2bd10634808007bb37db06aaf34bddce45d1ac29db04f810d76ed46a`; counts are 201 ranked, 40 watchlist, 128 fit, 416 token-recorded and 141 screened. Every non-farm board field agrees with v6. All 201 rows pass arithmetic, displayed operand precision, category median, held-out band and deletion-range checks.
- The external `verify/v12_gates.mjs` now requires a question pair for each of the 35 ranked categories, verifies its use, checks the exact phase sentences and shared step-3 skip conditions for all 201 rows, and exercises missing, -10%, just above -10%, and zero boundaries. Phase counts are 2 observe / 44 pause / 98 wait / 57 test; the name, digit and chain strip confirms distinct wait and exit-test actions. All 416 directory records match snapshot membership, order, caps and fit flags.
- The browser capture checks operate the visible Reverse order button for watchlist multiple sorting and confirm both directions, other sort controls, 18px numeric cells, directory search, scrolling and return, and all 201 detail plans. At the capture sizes, the cover has 11 complete rows, all six detail steps fit (last ends at y=791.9 of 1100), three directory rows fit (Lido ends at y=1054.3), and nine filtered rows fit (ninth ends at y=691.3 of 800). The packed sheet was visually inspected; fresh captures match the shipped JPEGs byte for byte.
- Two clean offline builds match throughout. The pinned cutter's strengthened gate passes: all 201 P and 128 L records, complete validation tail and fenced `planNumbers` through its binding, the blank-cap Binance record, parse/analyse/build calls, declarations and all eight includes survive. Raw frame: **64,847 / 65,536 bytes**; escaped compact text: **29,831 / 29,904 bytes**; three images use **2,320 image tokens**. Pack AF was regenerated from the final dossier and an independent pinned-kit recut matched `view.txt`, `cover.jpg` and `sheet.jpg` byte for byte.
- The pinned kit's offline worktree check with the existing v8 transcript archive passed **14 passed / 0 failed / 6 skipped**, with five checks deferred to submission. This is a local check, not a server grade. The browser used local Chromium's print-to-PDF path with the existing sandbox shutdown shim and 96 dpi rasterization; the runtime was Node v24.22.1.

## Deterministic hashes

| Final output | SHA-256 |
| --- | --- |
| board.json | `fc10392c7307b92880653afb23f1e20ca10393c9e4ba128fb0fd36b794b687d1` |
| dossier.json | `1b53ca74c0165a4e3f2d60c8700cfcae890d979990241971b1dd126f9f8d619b` |
| 01-board.jpg | `37d1b4b0d9a4257edd213794473facdd02765816474507a35f8c353fe6550d82` |
| 02-detail.jpg | `1d0cc6f17e8af8e3d6fe7d7bc631ba4ba37270aa54bfb200c91999bfd2061d3f` |
| 03-filtered.jpg | `1499624e7d465fa0e24256c5e82887f89e5e2062d57bf8512c86b0978f39e66a` |
