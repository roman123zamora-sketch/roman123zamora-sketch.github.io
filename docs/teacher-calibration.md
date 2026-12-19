# Teacher difficulty and analysis verification

## What the numbers mean
Teacher's Elo numbers are difficulty targets, not measured human ratings. The bot search is bounded by elapsed time and nodes, so a nominal maximum depth is not necessarily a completed depth. A result against one Chess.com bot is a useful report, not a conversion between providers: [Chess.com bot games are unrated](https://support.chess.com/en/articles/8614091-how-can-i-play-against-the-chess-com-bots). [Stockfish UCI_Elo](https://official-stockfish.github.io/docs/stockfish-wiki/UCI-Protocol-and-Stockfish-Commands.html#uci_elo) is anchored to CCRL 40/4 and calibrated at 120 seconds plus 1 second per move, not to human ratings or Exalted Chess's untimed games. Stockfish 19 advertises 1320–3190; use separately measured weaker anchors below that range rather than passing unsupported targets.

The strongest Teacher settings use a checked subset of the Learn book, not the curriculum's unfiltered examples. A position outside that subset is searched. The weaker settings still have intentionally imperfect move selection. Normal Teacher's evaluation bar is opt-in; leave it off when measuring unaided human play. Ranked games do not get the toggle.

## Reproduce the reference check
Get the same [Stockfish 19 release](https://github.com/official-stockfish/Stockfish/releases/tag/sf_19) for your machine. This is an offline verification tool, not a production dependency. Run Node.js 22+.
```sh
STOCKFISH=/absolute/path/to/stockfish node scripts/teacher-reference-test.mjs \
  --baseline=5b0d3ef --ratings=400,1800,2400,3000
STOCKFISH=/absolute/path/to/stockfish node scripts/teacher-reference-test.mjs \
  --ratings=2400 --pairs=1 --anchor=1800 --ply-cap=32 --reference-ms=100
```
First command: fixed opening, tactical, endgame, and held-out middlegame probes; best/played moves are independently scored by pinned Stockfish with 30,000 nodes and cleared hash. Centipawn loss and mate flags are rough reference diagnostics, not ground truth or an Elo estimate. Teacher uses wall-clock budgets, so run serially on settled hardware before comparing timing-dependent outcomes. Second command: a smoke test of the paired-color match harness; capped games are unfinished, not draws. Reference settings are reported rather than presented as calibrated ratings. For updated teaching lines, build the Learn book first and then regenerate its audited subset with `--write-book`. The browser and server disable a mismatched book instead of trusting old results.

## Calibrate before claiming a rating
1. Freeze the shipping Teacher policy, seconds/nodes, book allowance, and fallback. On a representative host and browser, record achieved depth, time, under-budget move quality, timeouts and illegal moves. Run without UI assistance.
2. Use balanced seeds with each opening played twice, swapping colors. Pick several diverse nearby anchored opponents per tier and compare adjacent Teacher tiers; include middlegames and endings in the position suite. For weaker playstyle, test held-out human moves separately from match strength, as in [Maia's original research](https://www.cs.utoronto.ca/~ashton/pubs/maia-kdd2020.pdf).
3. Collect completed wins, draws and losses, with a prespecified sample large enough for useful uncertainty. Estimate ratings relative to those anchors and confidence intervals by resampling opening pairs. Report clock, reference version, color pairing and number of games. Validate on held-out openings and do not claim one tier is stronger if their intervals overlap materially. For candidate-versus-baseline testing against a prespecified threshold, see [Stockfish Fishtest](https://official-stockfish.github.io/docs/fishtest-wiki/Creating-my-first-test.html).
4. Use results against the target human rating pool at matching controls before labeling a tier human-equivalent. If elite strength remains too low, the next architecture change is a pinned, licensed Stockfish NNUE build for strong Teacher and deeper review, with resource budgets measured on mobile and on the host. Do not raise a number to make a bot appear stronger.

## Move review and the evaluation bar
Interpret a grade relative to the engine’s best move from the same position and from the mover’s perspective. Keep forced moves, provable mate and draw outcomes distinct. Recheck low-confidence reports in full review rather than showing a precise-sounding live grade. “Brilliant” remains a rubric, not mathematical proof of the only correct description.
For future stronger evaluation, derive expected points from a trusted WDL model (`W + D/2`), not by treating the existing handcrafted pawn score as a calibrated probability. [Stockfish WDL](https://official-stockfish.github.io/docs/stockfish-wiki/Useful-data.html) models engine self-play. [Chess.com's move classifications](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc) and [Lichess accuracy](https://lichess.org/page/accuracy) use different models/thresholds. The current bar is an estimate in pawns, with mate reported separately, and no stale score from a different position.

## This audit
- Stockfish checked 501 candidate lesson continuations across 462 positions at 40,000 nodes per comparison. 475 passed the elite filter; 26 did not. Three of the rejected moves lost at least a pawn of reference evaluation or lost/allowed a forced mate.
- In the initial 34-position before/after comparison, 2400-target Teacher improved from 62 to 42 average reference centipawn loss. It found Qe3 instead of Qf7 on a held-out middlegame where Qf7 conceded nearly seven pawns of reference evaluation. 3000-target Teacher's mean was unchanged at 40 centipawns, although it searched deeper on several positions. These are diagnostic samples; the sample does not support a human rating claim.
- A 2400-target vs. Stockfish-1800-setting smoke test submitted legal moves for 32 plies with each color. Both games hit the cap; this tested the harness, not who was stronger.
- Regression checks cover legal and forced moves, both sides' mate scores, reset/undo, ranked exclusion, uncertain reviews, inaccurate book moves, stale results, and cached depth. The local browser smoke test verified entering Teacher, toggling the bar, playing a move, and the grade shown in Review.

## Expanded tactical baseline

Use node scripts/teacher-tactics-benchmark.mjs for a fixed-budget comparison, or add --production for the rating profiles' regular time budgets. The fixture selector balances White and Black, three game stages, and mate in one, two and three. It checks that the chosen move is legal and proves alternate mating moves when they differ from the stored answer. This is deliberately not an estimate of human Elo.

In the 18-position profile-budget run, 800 found 12 mates, 1600 found 14, and 1800–3000 all found 18. The same upper tiers also tied under a fixed 3,000-node cap, at 17/18. In a separate four-position quiet smoke test, 2400–3000 searched more nodes under their existing profiles, but the time budget, not the node ceiling, stopped all sampled searches. Do not infer equal competitive strength from the tie or raise node limits alone. Next, benchmark a disjoint quiet/defensive holdout against a pinned reference and run enough actual games at fixed time controls to report an uncertainty interval.
