# Tricky move classification

Inspiration: [Chess.com's published move-classification rubric](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc).
This is Exalted Chess's own conservative implementation, not Chess.com's internal
classifier or a model of how often players of a given Elo would choose the move.

- Game Review, saved game replays, and imported PGNs can show the purple forked-path badge.
- Tricky does not replace a move's objective Good or Inaccuracy grade in analysis data.
  The explanation displays both labels. Book moves, forced moves, severe errors,
  shallow reports, routine recaptures, and identical best moves aren't eligible.
- The played move must create a different type of tactical pressure from the best
  move: a verified immediate mate threat, a material-winning fork, or a sacrifice
  that is tempting but unfavorable to accept. A token check or material offer
  isn't enough.
- It must leave one or two adequate replies out of at least three. For mate,
  every reply is checked for an actual legal mate in one afterward. For material
  motifs, every reply must complete at least depth three, with several serious
  practical errors and specific tactical evidence. When the evidence is missing,
  only the normal grade is shown.
- This proof runs on demand in review, not on the timed live game path. A completed
  proof is cached alongside the objective report.

Try the exact sacrifice example in **Tools → Import Game**, then advance one move:

```pgn
[SetUp "1"]
[FEN "2Nq1nk1/8/5Pp1/8/Q7/8/8/4K3 w - - 0 20"]

20. Ne7+ *
```

A human-rarity model needs held-out, rating-stratified game data and validation
across time controls. This version relies on the number and quality of legal
defenses as an explicit proxy for practical difficulty.
