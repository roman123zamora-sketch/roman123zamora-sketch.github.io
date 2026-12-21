# Exalted Chess sound palette

There are three separate textures:
- Physical events use dry, damped stone-on-felt resonances. One placement,
  two closely spaced capture contacts, and two more widely spaced castling
  contacts remain distinguishable at comparable loudness.
- Interface, clock, check, grades and game endings use short shaped tonal
  cues. Live checkmate has one outcome-specific accent, not a second
  stacked announcement. Self-play and replay retain the neutral cues.
- Illegal moves use a short gated electric buzz. A legal but incorrect
  puzzle move has a separate soft descending cue.

The source is original; no sampled sound or code from another chess site is
loaded. The physical model uses damped modes rather than random noise. For
context, see [van den Doel and Pai on modal synthesis](https://persianney.com/kvdoelcsubc/publications/modalpaper.pdf)
and [Lichess's guide to game sound cues](https://lichess.org/page/blind-mode-tutorial).
The same buffers drive Web Audio and the generated WAV fallback.

Verify with `node tests/soft-digital-sounds-test.mjs`, then run
`tests/interaction-browser-test.mjs` against a local match server.
