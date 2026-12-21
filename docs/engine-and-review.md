# Exalted Chess engine and move review

## What runs in the browser

Exalted Chess uses its own Luau engine compiled to run through the browser's Luau
WebAssembly runtime. Analysis uses a separate Web Worker. This is not Stockfish,
and the Teacher labels are difficulty targets, not independently validated Elo.

The engine enumerates legal moves and searches both sides' best replies with
iterative-deepening negamax and alpha–beta pruning. Move ordering, position caching,
and principal-variation search help reduce the work. A tactical continuation
search looks beyond the normal depth for captures and check evasions. Evaluation
is handcrafted: piece values and placement, pawn structure, king safety and
other positional features. Checkmate, rule draws and promotions are handled
separately from a numerical evaluation.

| Mode | Maximum normal search depth | Node budget | Time budget |
| --- | ---: | ---: | ---: |
| Teacher 200–3000 | 1–11 half-moves | 1,400–150,000 | 55–1,400 ms |
| Teacher Max | 12 half-moves | 220,000 | 1,850 ms |
| Evaluation bar first pass | 4 half-moves | 8,000 | 115 ms |
| Evaluation bar refinement | 9 half-moves | 65,000 | 700 ms |
| Review full-width first pass | 6 half-moves | 22,000 | Node-bounded |
| Review wider refinement when needed | 8 half-moves | 105,000 | 1,150 ms |
| Review targeted refinement when wide search is shallow | 8 half-moves | 96,000 | 1,550 ms |

One half-move is one side moving. Twelve half-moves are six full turns, not twelve
moves by each side. The ceilings are not guaranteed depths: branching, device
speed and the first budget reached matter. The evaluation bar exposes achieved
depth in the score tooltip. It shows the latest completed search for the current
position, treats mate/draw separately, and ignores a numeric score from an
unfinished depth-zero iteration.

## Grade rules

Review compares the played move with the best tested alternative for the mover,
using a position-only estimated win-chance loss (neutral expected score if an
exact draw is involved). These are Exalted Chess's estimates, not Chess.com's
rating-conditioned model, and pawn numbers are not directly interchangeable with
another engine.

- **Best Move:** the best searched move or a same-score alternative; immediate
  verified mate is Best when it takes precedence over other labels.
- **Excellent, Good, Inaccuracy, Mistake, Blunder:** estimated decrease,
  respectively, below 2, 2–under 5, 5–under 10, 10–under 20, and 20+ percentage
  points. A provably avoidable immediate mate is a Blunder.
- **Miss:** a substantial missed opportunity created by the preceding move,
  assessed against that earlier position. It does not replace a Blunder.
- **Brilliant:** a sound near-best material offer with verified compensation, no
  clear simple win available instead. Includes certain indirect offers that
  enable a verified pin. It is not merely a hanging piece.
- **Great:** best with an outcome-relevant edge over the strongest alternative.
- **Tricky:** an objectively Good move or Inaccuracy that creates a verified
  hard-to-answer threat not made by the best move. Not a measured estimate of
  how frequently a player of a particular rating finds it.
- **Book Move:** a sound move in a line from Learn. **Forced Move:** only a
  legal move, or all moves allow immediate mate.
- Show no badge when the search falls short of verifying a severe or borderline
  shallow grade. One badge counts per move. Review version 7 invalidates older
  cached grades, including the false reports that prompted this change.

## Independent checks

Stockfish 17.1 Lite WASM was used as an external benchmark, not shipped as the
gameplay engine. In the castling regression it preferred O-O at depth 18
(+1.32 White); several defenses remained playable. After ...Qxe4, Re1 scored
+3.79 at depth 22. The queen can still move along the pin line; ...Qe7
Rxe7+ Bxe7 or ...Qxe1+ Qxe1+ trades the queen for a rook after it took a knight.
A shallow scan counted the capture and missed the quiet pin. Exalted Chess now
compares the shortlist at an equal completed depth and verifies the pin
continuation before using a Brilliant badge.

Reference examples: Morphy's Opera Game 16.Qb8+ forces mate in two, whereas
Kasparov–Topalov 1999 24.Rxd4 is a real offer that can be declined. Neither of
those game results alone dictates which badge a given engine/rubric should award.
The hard negative control is 1.f3 e5 2.g4??, which permits ...Qh4# immediately.

Sources: [Chess.com classification rubric](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc),
[Lichess accuracy method](https://lichess.org/page/accuracy),
[Stockfish UCI search controls](https://official-stockfish.github.io/docs/stockfish-wiki/UCI-Protocol-and-Stockfish-Commands.html),
[Morphy's Opera Game](https://www.chess.com/terms/opera-game-chess), and
[GM Leitao's Kasparov–Topalov analysis](https://www.chess.com/news/view/25-years-ago-kasparov-topalov-1999).
