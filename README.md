# Exalted Chess

Exalted Chess is a browser game for standard chess. The GitHub
Pages version runs the original Luau rules and bots in a browser worker. Bot
matches, profiles, board themes, and replays work locally.
In Guided Practice, Hint highlights a suggested move on your turn. During an
opponent’s turn, click or drag your pieces to queue premoves. Tinted pieces
show the planned position, and you can keep planning from their new squares.
Undo the last premove or clear the queue using the controls below the board.
Each premove is checked against the actual board when your turn starts.

Classic is the shared monochrome board and interface. The profile counts
actual captures, starting at zero once for profiles from the old shop release.

## Play and Practice

The Chess tab offers bot games, online matches, and private challenges.
Learn → Practice contains interactive checkmate, tactics, and endgame exercises.
Finished bot and player games are analyzed in a worker. Verified mistakes and
strong decisions feed the Profile insights and Learn recommendations.

Move Review compares completed scores for the best move and the move played
from the same root. The loss bands measure changes in estimated expected
score, where a draw counts as half a point. These estimates use the existing
engine and a configurable conversion from evaluation.

## Project layout

```text
index.html                     GitHub Pages entry point and shared navigation markup
assets/
  favicon.svg                  Browser tab and header brand (Staunton rook)
  pieces/                      Shared SVG artwork and additional army palettes
styles/
  site.css                     Stylesheet entry point
  base.css                     Shared colors, layouts, navigation, and controls
  board.css                    Squares, coordinates, pieces, and move indicators
  match.css                    Match controls, ratings, clocks, and move history
  collection.css               Profile and replay layouts
  learn.css                    Course cards, diagrams, and practice controls
ui/
  site-navigation.js           Tab routing and site-wide event wiring
  match-view.js                Shared interface for both chess modes
  chessboard.js                Board rendering and square interactions
  chess-pieces.js              SVG piece artwork
  board-themes.js              Classic board palette
tabs/
  chess.js                     Standard chess tab
  profile.js                   Ratings, match history, and replay controls
  learn.js                     Interactive course and saved progress
  learn-lessons.js             Chess basics, positions, and exercises
  opening-lines.js             Opening names, move lists, and teaching notes
  opening-tree.js              Turns authored lines into legal positions and branches
  learn-openings.js            Interactive opening lesson board and controls
  puzzles.js                   Puzzle board, tier picker, and solution review
game/
  session.js                   Browser state, storage, audio, and match commands
  local-worker.js              Browser worker for local matches and replays
  position-worker.js           Browser worker for evaluation, lessons, and puzzles
  puzzle-progress.js           Browser-local puzzle progress and rating
  puzzle-library.js            Difficulty bands and puzzle selection
  puzzle-pool.js               Published index, payloads, and freshness
  board-drag.js                Pointer-based piece dragging
  luau-runtime.js              Loads Luau modules and exchanges data with JavaScript
  web-adapter.luau             Browser and server bridge to the original game modules
  match-service.luau           Match lifecycle, rewards, profiles, and matchmaking
  board-catalog.luau           Board names, square colors, and UI palettes
  rules/
    standard-chess.luau        Standard rules and draw conditions
  engine/
    chess-engine.luau          Bot moves, search, position evaluation, and move analysis
  vendor/
    luau-web.js                Vendored Luau Web loader
    LICENSE                    Luau Web license
    lib/
      luau-asyncify.js          Luau Web fallback runtime
      luau-jspi.js              Luau Web runtime for browsers with JSPI support
server/
  match-server.mjs             Optional multiplayer HTTP service
tests/
  match-admission-test.mjs     Checks seat assignment and stale move validation
  engine-search-test.mjs       Checks bot legality, terminal states, and both modes
  engine-benchmark.mjs         Runs color-swapped standard games against a Git revision
  standard-chess-test.mjs      Runs the rules tests through the Luau runtime
  standard-chess-cases.luau    Positions and assertions for the rules tests
  puzzles-test.mjs             Tactical proofs, puzzle rating, and save recovery
  learn-course-test.mjs        Course diagrams, rule checks, and legal solutions
reference/
  roblox-client.luau           Original Roblox client retained for reference
```

## Piece artwork

The board, lessons, puzzles, analysis, promotions, captured pieces, avatars, and drag ghosts use the assets in `assets/pieces/`. All SVGs share a canvas and baseline. Edit the hand-drawn paths or palettes in `scripts/build-piece-art.mjs` and run `node scripts/build-piece-art.mjs` to regenerate the pieces and matching rook emblem. The renderer recognizes the four historical army colors and gray, but the current web game only offers standard chess.

## Run locally

Serve the repository root with any static HTTP server. For example:

```sh
python -m http.server 8080
```

Open `http://localhost:8080/`. Use Node.js 22 or newer to run the rules tests:

```sh
node tests/standard-chess-test.mjs
node tests/match-admission-test.mjs
node tests/engine-search-test.mjs
node tests/puzzles-test.mjs
node tests/puzzle-progression-test.mjs
```

## Online matches

GitHub Pages supports untimed bot matches and browser-local profiles. Online
opponents, matchmaking, timed online games, and shared profiles require the
optional service. Start it with Node.js 22 or newer:

```sh
node server/match-server.mjs
```

The service also serves the website. `PORT` sets the listening port, which
defaults to 8080. `EXALTED_DATA` sets the persistent JSON file, which defaults to
`~/.exalted-chess/profiles.json`. Store it on a persistent volume outside the
document root, and place the service behind HTTPS for public access.

To keep using GitHub Pages with a separately hosted service, set the
`exalted-server` meta tag in `index.html` to the service's HTTPS URL ending in
`/api`. Set `EXALTED_SITE_ORIGIN` on the service to the Pages origin without a
trailing slash. Multiple frontend origins can be listed with commas.

Render deployments support two ways to keep accounts through restarts:

- Set `EXALTED_DATABASE_URL` in Render to a Neon PostgreSQL connection string.
  The server creates its storage table at startup. The existing local profile
  file is imported only when the database has no saved snapshot.
- Mount a persistent disk and set `EXALTED_DATA` to a file on it, such as
  `/var/data/profiles.json`.

Keep the connection string in Render’s environment settings and run one match
server instance against the profile store. On Render without either setting,
guest play and Rankings stay available and public signup shows a storage
message. Local development can use its normal profile file.

Signup creates a session immediately. Passwords use salted scrypt hashes and
the store keeps digests of session tokens. Sessions expire after 30 days.
Changing a password revokes the other sessions on the account. Guest match history is temporary. Guest puzzle progress stays in the current browser.
Bot history and practice progress remain browser-local and are separated by
account. Public records use results recorded by the match server.

Rankings count completed standard online matches by selected time control.
Each category starts at 400 Elo and ranks players after their first result.
Legacy matches had no per-category rating history, so they do not affect these
leaderboards.

The browser uses authenticated HTTP long polling at `/api/events`. Online
matches leave when the page unloads or reloads. If the browser cannot notify
the server, inactivity ends the connection after 30 seconds. Live matches
are held in memory and end if the service restarts. Bot games run in a browser
worker, so their turns keep working through a connection interruption.
The persistent file stores accounts, sessions, server profiles and results.

**Challenge** creates a private link using the host’s selected time control.
Open the link in a separate browser session to join. A match needs two players. The clocks stay paused in the waiting
room and start when the last player joins. An unused link expires after 30
minutes. Public matchmaking pairs players who chose the same time control.

## Engine limits and comparison

Teacher uses one engine with 15 difficulty targets from 200 to 3000 Elo.
Higher settings search deeper and consistently favor the highest-scoring moves.
The opening book uses every continuation from Learn. Lower settings follow the
book less often. These ratings are difficulty targets, with no external
human Elo calibration.

Run `node tests/teacher-test.mjs` for rating selection, rematches, and opening
coverage. Run `node tests/bot-ladder-benchmark.mjs --positions-only` for a
tactical comparison, or use `--production --short --games-only` for seeded
games at normal search budgets.

## Game review

Finished matches offer a rematch and a move-by-move review. In standard
chess, review reconstructs the position after each move and uses the original
engine to estimate how the balance changed. Show best move highlights the
engine’s recommendation for the side to move. Standard matches opened from
Profile history also show the evaluation bar. During live play, the evaluation
bar is available in guided games and standard bot games. Online New Game queues for a different opponent through the
optional match server.

## Learn

Chess Foundations is an eleven-module course for standard chess. Practice
boards use the same move and attack rules as the main game. Course progress
is stored in the current browser and lessons can be revisited individually.

```sh
node tests/learn-course-test.mjs
```

## Puzzles

Each puzzle category has ten Elo bands of 25 puzzles. Ten distinct puzzles
with a saved score of at least one star in a band unlock its next band.
Automatic selection tries unplayed puzzles first, then unfinished attempts.
Any unlocked puzzle can be selected directly by number.

Attempts start with three hearts. The result is capped by remaining hearts
and hints used. Four hints or an unfinished attempt earns no stars. Replays
save only the highest score. Profile Puzzle Elo is the highest band with a
qualifying solve, across both categories.

See [the library documentation](assets/puzzles/README.md) for verification and
publishing.

```sh
node tests/puzzles-test.mjs
node tests/puzzle-progression-test.mjs
```

### Playable catalog audit

Run `node scripts/audit-playable-catalog.mjs /tmp/exalted-catalog-audit 2500 all`.
The third argument sets the per-position search budget. Use `puzzles` or
`learn` as the last argument to audit one part of the catalog.

The audit writes `summary.json` and `entries.jsonl.gz`. Each entry records
its source, ID, objective, replay or teaching path, and decisions the
verifier classified or left open. A position marked for correction needs
review before its saved content is changed. The material scan checks
forcing continuations and flags moves that still need a lasting-gain
and king-safety proof. Dynamic Learn playouts may require separate
objective-specific verification.
