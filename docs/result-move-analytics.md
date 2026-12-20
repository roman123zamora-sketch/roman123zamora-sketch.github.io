# Game results and review preparation

The result dialog and its Game Review use the same classifier and one preparation queue.
The browser runs one low-priority worker for this queue; it does not change the gameplay
engine, the clocks, online move validation, or existing opt-in coaching. During live
games, only already-played positions are eligible. Online work trails the live board by
two confirmed plies and remains in memory until a final server result. No grades or
suggested moves are presented by this feature in live play. Hidden tabs pause new work.

Once a match is final, the dialog updates both players' counts as remaining grades finish.
Counts use each move's visible review badge, once only (for example, a Tricky move is not
also counted as its underlying Good or Inaccuracy). The dialog shows progress or explicitly
reports unavailable grades rather than inventing a classification. Book and Forced are
neutral categories between the positive and negative badge ranges.

Verified grades are cached in the current browser, scoped to the account, analysis version,
game identity, and exact move prefix. A Teacher undo or variation cannot borrow the later
grades of a different line. Saved games reuse the grades in Profile replay; removing the
corresponding record in Profile removes its cached grades and blocks reinsertion by a late
job. The bounded browser cache can evict older games; other browsers and cleared storage
can recompute their review. Learn's separate personalized exercise analysis is unchanged.

Local tests:
- `node tests/review-grade-cache-test.mjs`
- `node tests/match-review-prep-test.mjs`
- `node tests/move-classification-test.mjs`
- `EXALTED_QA_ORIGIN=http://127.0.0.1:8340 CDP_PORT=9362 node tests/result-summary-browser-test.mjs`
- `EXALTED_QA_ORIGIN=http://127.0.0.1:8340 CDP_PORT=9362 node tests/result-dialog-browser-test.mjs`
