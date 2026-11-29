# Token Radar v17 build report

Branch `v17` starts at v16 commit `a15fd2f5c5117596a934663fdcf306bb321e2363`. The exact patch in `verify/plan_v17.md` changes only `dashboard/z-farms.js` in the generator, and the new rank-one detail capture replaces `screenshots/02-detail.jpg`. All 1,206 emitted farm strings differ from AJ. No model measurement was run.

## Verification

- **Independent oracle and values: passed.** `verify/v17_oracle.py` in the workspace reconstructs all six strings for all 201 rows using snapshot names, chains, categories, TVLs and raw changes; the frozen v6 projection and watchlist independently determine priority and sizing; the pinned v12 declaration supplies both question strings. It does not call the candidate's formatter, plan numbers, question lookup, decision or farm builder. All 1,206 strings match; lengths are within 20–600. The 35-pair dictionary and fallback match, with declaration SHA-256 `1121d6f8c4e3988a7ea5dac4f83c3d7954acf1981fdaaaee861c20e21a7d5d96`. The ordered value projection is byte-identical to v6 with SHA-256 `39a5526f2bd10634808007bb37db06aaf34bddce45d1ac29db04f810d76ed46a`. Non-farm row fields and key order match AJ. Accounting is 758 scanned, 201 ranked, 40 watchlist, 416 token-recorded, 128 fitted, 141 screened; implied value totals $2,633,395,661. Inherited independent equations, precision fallback, deletion extrema, held-out bands and category medians pass for all 201.
- **Precision, decisions and semantics: passed.** Independently computed low, high, fee, floored stop, phase and weeks match on expanded and board-row shapes. Phase totals are observe/pause/wait/test **2/44/98/57**, watchlist **0/9/19/12**, with 137 distinct actions and 12 sub-0.1% moves. Both action consumers match AJ and an independent action renderer; null, zero, ±0.0499, ±0.05, −10, −9.999, −3 and the matched 5.645% fee examples pass. Empty/single/three-chain and fallback/category isolation probes pass. All capital endpoints reconstruct exactly, all displayed TVL and stops are within half a display quantum, and minimums and fees remain exact. The shipped builder passes 999/1,000, 999,999/1,000,000 and 999,999,999/1,000,000,000, including carry without promotion; $2.5K and $1,250 lossless examples pass. Actual instructions were checked for the ordered vetoes, route/time, phase waits, inclusive stop, review, conditional recovery, wind-down OR rule-out and claim gating. Negative controls change or remove route components, times, fee legs and comparisons, ordering, recovery conditions, withdrawal logic and claim conditions; they are rejected. Stop−1/stop/stop+1 and rounding in both directions were checked against the independently calculated integer threshold. These are checks of instructions, not execution of transfers.
- **Browser and photograph: passed.** All 201 browser detail lists match the independently verified emitted strings in order; every other measured detail, tile and opened-disclosure field matches AJ, including the Steakhouse fit, worked equation and evidence. Both directory entry points, 416 rows / six columns / 128 fitted, name and symbol search, zero/reset, scrolling, Back and retained filter/sort state pass. Cover and filtered captures match AJ byte for byte. The final-output capture matches all three installed JPEGs. At 896 × 1,100, the six steps occupy **3/2/3/2/2/3 lines**, 18 px type, 27 px leading and 8 px gaps; the list is **445 CSS px** high, the derivation-to-farm heading interval is **127.65625 px**, and directory elements have zero visible geometry. Source detail and the packed sheet were visually inspected: all six items and the claim condition are complete. The filtered panel's decoded RGB SHA-256 is `0fadb3823895077efb29f40d409e4f2f8e36ab437ccf81f27484b921b4735fbd`.
- **Cut and dependencies: passed within the inherited scope.** Complete model, keyed input, validation and numeric-plan fences match emitted sources; the plan fence executes alone, including map replacement, ties, nonmember priority and negative deletion controls. The compact view differs from AJ in exactly two counter lines and uses **29,858 / 29,904** escaped text bytes, 12,273 estimated / 12,288 entry tokens. The strict unresolved set remains exactly `RI.expandPre`, `RI.expandLive`, `RadarInputs.parseInputs`, `RadarInputs.liveRows`, `self.farmSteps`. Scoped numeric closure and dependency regression pass; strict whole-view closure still fails on those five inherited targets.
- **Rebuild and kit: passed.** With Node v24.22.1 and the sealed snapshot SHA-256 `42a71213519479f3a180cc5010cbbf6bd18a2447fa0ad29e4c5122b6c9184393`, two empty-directory builds and two independent pinned cuts agree byte for byte. An independently staged archive of the base commit with the two replacement files reproduces the output. Relative to AJ, only `dashboard/z-farms.js`, `board.json`, `screenshots/02-detail.jpg` and `dossier.json` differ; dossier shape and payloads differ only in text and the second image's bytes and digest. The worktree and committed-tree kit checks each report **14 passed / 0 failed / 6 skipped**, five submission-side checks, using the existing v8 transcript archive and the temporary Git stdin preload. This is a local check, not a server grade.

Workspace gates are `verify/v17_oracle.py`, `verify/v17_gates.mjs` and `verify/v17_actions.cjs`, alongside the inherited cut, browser and dependency harnesses. The canonical photographic pack, regenerated from the final dossier using the pinned cutter, is `verify/fixtures/packs/AK` in the workspace, including `manifest.json`. The Python text port is approximate; the two authoritative pinned cuts agree.

## Fingerprints

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| `dashboard/z-farms.js` | 9,058 | `bab38bb50a647a2d6703b242b53b9409b956611d6c193d2199fca28a5998b802` |
| `board.json` | 292,926 | `03c574306cb5ca7b49336b96acd25e06e7b2367cb57930a39b185e0440ab2a0b` |
| `01-board.jpg` | 186,131 | `37d1b4b0d9a4257edd213794473facdd02765816474507a35f8c353fe6550d82` |
| `02-detail.jpg` | 206,807 | `103318403c8d36963e3e2717c2a6637dd69dad6177f7c92c6a253b31636af27d` |
| `03-filtered.jpg` | 180,444 | `c74be7f5fd78c7b09a22d3202754c5bd43c75ce1a0b596d2b4bdae6af2af7c66` |
| `dossier.json` | 830,805 | `6253a4c2d973ebf41c7195d3480474935313a29fab0c7f8b0a1aafedbff6bdde` |
| AK `view.txt` | 29,218 | `b6edee55f25cb2137b8d5af9c35588b5756f832a3772556adaab19e9da17509f` |
| AK cover | 149,584 | `c7bd4e81c5ea6449fb0094df25f653047b4a1d2f3cdc29e944c6b4565555b72c` |
| AK sheet | 124,661 | `3c0b2ca313da64edaa4904de80cfb12c8f007ed2d19198c2047e0d14d1683100` |
| Complete packed view | 395,876 | `d0db715d204c224a358bedbd0efdf0fafd86657cf9cff7724bcebdbe5e90d50a` |
| Pinned cutter CLI | | `4d0af48fef7164aeb74af7b50c7280eb56f325f73661dc337e142a70781faf18` |

## Future Claude measurement record

Pin this dossier and AK pack. Use AJ's legacy absolute Claude Opus 5.5 rubric, transport and three repetition slots. Record each raw score, full reason and all invalid attempts; exclude invalid attempts from the mean. Before examining the mean, code each reason separately as explicit complaint, positive recognition or silence for every field below.

| Rep | Valid / invalid attempts | Raw score | Full reason | Raw figures | Exact small costs and timing | Named chain/category/phase task | Generic / templated | Dense / terse | Crowded layout | Omitted generator | Valuation credit | Separate list credit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending |
| 2 | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending |
| 3 | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending | Pending |

Valid count: pending. Raw valid scores: pending. Mean: pending. AJ had 3/3 valid scores of 0.85, mean 0.850. Wording and figure format changed together, so a score change alone cannot isolate their effects.
