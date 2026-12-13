# Verified puzzle library

The library contains 650 puzzles, with 25 Checkmate and 25 Material
positions in each of 13 bands from 200–400 to 2800–3000. The lower bound is
inclusive, the upper bound is exclusive, and the final band includes 3000.
Each puzzle includes a stable ID and a legal game history from the standard
starting position. Positions come from PGN Mentor games or Exalted self-play.

Ten distinct puzzles solved with at least one star unlock the next tier in
that category. The 13-tier migration retains prior unlocks and stores best
scores by puzzle ID. A rerated puzzle retains its ID. Newly selected positions
have their own IDs.

The existing rules engine replays the histories and every displayed move.
Checkmate verification checks the shortest line against legal defenses.
Material records use either the built-in tactical proof or bounded offline
review with multiple defensive lines. The browser checks an unexpected legal
answer in a worker and leaves the attempt untouched if the search times out.
The engine's tactical horizon limits what it can establish about deeper quiet
counterplay. The Elo bands are curriculum estimates.

## Difficulty progression

Run `python scripts/audit-puzzle-difficulty.py` with python-chess installed to
check the tier medians. The audit weighs solver decisions, quiet moves,
competing tactical moves, defensive replies, and verified lines that give up
material before the payoff. These are curriculum scores and are independent of
the displayed Elo bands. The 13-tier audit has rising median complexity in both categories. The
top Checkmate band concentrates quiet setups and shorter sacrifices, with
two mates in four and no mates in five or longer. The top Material band
has a five-decision median and includes an eight-decision promotion race.
More verified long mates and more multi-move mid-tier Material exercises
are needed to match the intended typical calculation lengths.

## Curating an offline release

1. Use standard-start game records from [PGN Mentor](https://www.pgnmentor.com/files.html).
2. Use `scripts/mine-puzzle-games.py` and `scripts/verify-puzzle-leads.mjs`
   for tactical leads and verification. The offline
   `scripts/review-checkmate-puzzles.py` also proves archived mate leads. The optional
   `scripts/review-material-puzzles.py` records multi-reply UCI review.
   Import reviewed material JSONL with
   `node scripts/import-reviewed-puzzles.mjs output.json inputs…`.
3. Run `python scripts/curate-puzzle-ladder.py selected.json verified.json …`
   with python-chess installed. It reads the current collection, retains
   distinct verified positions, and rerates them with the new candidates. Publish the selected set with
   `node scripts/publish-puzzle-pool.mjs selected.json`.
4. Run `node tests/puzzles-test.mjs` to verify the library, legal histories,
   solutions, retained progress and unlock rules.


## Challenge edition

Challenge opens independently of regular tier progress. The minimum is five
solver turns. The Checkmate edition uses early-game, middlegame, transition
and endgame positions. It stores a complete proof tree for each exact mate
and a smaller set of playable branches that uses the longest defense.

To reproduce the Checkmate screening, use the CC0 Lichess puzzle CSV with
`scripts/collect-challenge-mates.py` and run `scripts/verify-challenge-revision.mjs`
on each stage. A screened line only seeds the search. The verifier checks
all legal defenses, rules out a shorter mate and saves all qualifying solver
moves. Review the verified line and a rejected move before adding the
post-solve explanation and theme tags. See `tests/challenge-proof-test.mjs`
for proof and playable-branch checks.

## Regular puzzle bank

Adaptive, Custom and Puzzle Battle use the same regular manifest. Adaptive
uses rating bands and revisits the least-recently seen positions after fresh
positions are exhausted. Custom matches verified theme tags inside its
selected rating interval. Battle shuffles within 100-point bands once per
room so everyone plays the same positions in that session.

For a bank expansion, pipe the CC0 Lichess puzzle CSV through
`collect-bank-leads.py`, then run `verify-bank-expansion.mjs` separately for
Checkmate and Material. Exact mates are proved across every legal defense
and other legal solver move. Material proofs certify the net gain under
bounded tactical search, checking every immediate defense, recaptures,
checks and promotions. Run `screen-bank-material.py` with a local UCI engine
to reject lines that fail a separate continuation search. An unresolved
legal move does not cost a heart on the board.

`publish-bank-expansion.py` replays every new displayed branch with
python-chess and checks normalized positions, source games, similar
placements, tactical themes and solve depth before adding assets to the
manifest. It organizes primary themes and game stages across the regular
bank. Run `tag-puzzle-library.py` after publishing to refresh the Custom
taxonomy. Published ratings from the archive are solve-difficulty
estimates suitable for filtering and bands.
