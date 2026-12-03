import { reviewSavedGame } from "../game/practice.js";
import { libraryEntries, puzzleElo } from "../game/puzzle-library.js";
import { loadPractice } from "../game/puzzle-progress.js";
import { startingElo } from "../game/match-season.js";
import { bindBoardAnnotations } from "../ui/board-annotations.js";
import { createMoveClassification, createReviewLoader, describeGrade, prepareReviewGrades } from "../ui/move-classification.js";
import { addAccountControls } from "../ui/account-view.js";
import { drawMoveList } from "../ui/move-history.js";
import { createPositionTools } from "../game/position-tools.js";
import { createEvaluationBar } from "../ui/evaluation-bar.js";
import { createBestMoveControl } from "../ui/review-best-move.js";
import { board } from "../ui/chessboard.js";
import { getTheme } from "../ui/board-themes.js";
import { action, playManualStepSound, replay, session, subscribe } from "../game/session.js";

export default function profile(content, resetTabOrder, shared) {
  let disposed = false;
  let opening = false;
  let replayTools;
  let closeReplay;
  const panel = document.createElement("section");
  panel.className = "panel page";
  content.append(panel);

  function history(returnId) {
    panel.classList.remove("profile-replay");
    closeReplay?.();
    closeReplay = undefined;
    opening = false;
    const data = session.profile;
    const records = Object.values(data.history ?? {});
    const hasBotHistory = records.some(record => ["bot", "fourBot"].includes(record.mode));
    panel.innerHTML = `
      <h1>Profile</h1>
      <dl class="profile-stats">
        <div><dt>Bullet Elo</dt><dd>${data.ranked?.bullet?.rating ?? startingElo}</dd></div>
        <div><dt>Blitz Elo</dt><dd>${data.ranked?.blitz?.rating ?? startingElo}</dd></div>
        <div><dt>Rapid Elo</dt><dd>${data.ranked?.rapid?.rating ?? startingElo}</dd></div>
        <div><dt>4-Player Elo</dt><dd>${data.fourElo}</dd></div>
        <div><dt>Puzzle Elo</dt><dd data-puzzle-elo>Unrated</dd></div>
        <div><dt>All-time pieces captured</dt><dd>${Number(data.allTimeCaptures ?? 0).toLocaleString()}</dd></div>
      </dl>
      <div class="replay-heading">
        <h2 tabindex="-1">Game history</h2>
        ${hasBotHistory ? '<button type="button" data-clear-bot-history>Delete bot match history</button>' : ""}
      </div>
      <p class="help history-notice" role="status"></p>
      <div class="game-history"></div>
      <section class="inset profile-tab-order">
        <div><h2>Tab order</h2><p>Drag tabs to rearrange them, or focus a tab and press Alt + Left or Right.</p></div>
        <button type="button" data-reset-tabs>Restore default order</button>
      </section>`;
    panel.querySelector("[data-reset-tabs]").addEventListener("click", resetTabOrder);
    addAccountControls(panel);
    const puzzleRating = panel.querySelector("[data-puzzle-elo]");
    void libraryEntries().then(entries => {
      if (!disposed && puzzleRating.isConnected) puzzleRating.textContent = puzzleElo(entries, loadPractice());
    }).catch(() => {});
    const list = panel.querySelector(".game-history");
    const clear = panel.querySelector("[data-clear-bot-history]");
    clear?.addEventListener("click", () => {
      if (!confirm("Permanently delete your saved standard and four-player bot matches?")) return;
      clear.disabled = true;
      action("clearBotHistory");
    });
    if (!records.length) list.innerHTML = '<p class="empty-state">No games recorded. Finished matches will appear here.</p>';
    for (const record of records) {
      const row = document.createElement("article");
      row.className = "inset history-entry";
      const summary = document.createElement("div");
      summary.className = "history-summary";
      const title = document.createElement("strong");
      title.textContent = record.place ? `Placed ${record.place}` : record.result;
      const detail = document.createElement("p");
      detail.textContent = [record.v === "four" ? "4-Player Chess" : "Chess", record.opp, record.reason].filter(Boolean).join(" · ");
      summary.append(title, detail);
      const controls = document.createElement("div");
      controls.className = "action-row";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Delete";
      remove.dataset.deleteMatch = "";
      remove.disabled = !record.id;
      remove.addEventListener("click", () => {
        if (opening || !confirm("Delete this match from your history?")) return;
        remove.disabled = true;
        remove.dataset.deleting = "true";
        action("deleteHistoryMatch", { id: record.id });
      });
      const item = document.createElement("button");
      item.type = "button";
      item.textContent = "Review";
      item.dataset.openReplay = "";
      item.addEventListener("click", () => void openRecord(record));
      controls.append(item, remove);
      row.append(summary, controls);
      list.append(row);
      if (returnId && returnId === record.id) item.focus({ preventScroll: true });
    }
    if (returnId && !list.contains(document.activeElement)) panel.querySelector("h2").focus();
  }

  async function openRecord(record) {
    if (opening) return;
    if (!shared) reviewSavedGame(record, session.account?.username);
    opening = true;
    const loader = createReviewLoader(panel);
    const worker = createPositionTools();
    replayTools = worker;
    let canceled = false;
    loader.open(() => { canceled = true; worker.close(); });
    try {
      let positions;
      if (record.v === "four" && !record.fourStates && !shared) {
        positions = (await replay(record)).map(board => ({ board }));
      } else {
        positions = Object.values(await worker.run("review", {
          variant: record.v, moves: Object.values(record.moves),
          fourStates: record.fourStates && Object.values(record.fourStates)
        }));
      }
      if (positions.length !== Object.values(record.moves).length + 1 || positions.some(position => !position?.board)) {
        throw new Error("Replay is incomplete.");
      }
      const match = replayContext(record);
      const intents = Object.values(record.moves).map((move, index) => ({ from: move.f, to: move.t, promotion: move.p, color: move.c ?? positions[index]?.turn }));
      const grades = await prepareReviewGrades(worker, positions, intents, match, loader.progress);
      if (!disposed && !canceled) showReplay(record, positions, grades, match);
    } catch {
      if (!disposed && !canceled) panel.querySelector(".history-notice").textContent = "Replay unavailable. Try again.";
    } finally {
      loader.close();
      worker.close();
      if (replayTools === worker) { replayTools = undefined; opening = Boolean(closeReplay); }
    }
  }

  function replayContext(record) {
    return { variant: record.v, side: record.side,
      baseSeconds: ({ bullet: 60, blitz: 180, rapid: 600 })[record.category],
      ratings: record.botRating ? { [record.side === "w" ? "b" : "w"]: record.botRating } : undefined };
  }

  function showReplay(record, positions, grades, match) {
    let ply = 0;
    panel.classList.add("profile-replay");
    panel.innerHTML = `
      <div class="board-layout">
        <header class="panel replay-heading">
          <h1 tabindex="-1">Match replay</h1>
          <button type="button" class="return-history">Back to history</button>
        </header>
        <section class="board-stage" aria-label="Replay board">
          <p class="replay-turn board-turn-label" role="status" hidden></p>
          <div class="board-and-eval">
            <div class="bot-eval" hidden aria-label="Engine estimate, in pawns">
              <div class="eval-meter" aria-hidden="true"><div class="eval-white"></div></div>
              <output></output>
            </div>
            <div class="board-slot"></div>
          </div>
          <div class="action-row replay-actions">
            <button type="button" data-step="-1" aria-label="Previous move">←</button>
            <output aria-live="polite"></output>
            <button type="button" data-step="1" aria-label="Next move">→</button>
            <button type="button" data-best-move>Show best move</button>
          </div>
        </section>
        <section class="panel replay-details">
          <h2>Move history</h2>
          <p class="help best-move-status replay-best-move" role="status"></p>
          <p class="help replay-classification" role="status"></p>
          <ol class="inset move-list replay-moves" aria-label="Move history"></ol>
        </section>
      </div>`;
    panel.querySelector(".return-history").addEventListener("click", () => shared ? location.hash = shared.back : history(record.id));
    const evaluation = createEvaluationBar(panel.querySelector(".bot-eval"));
    const bestMove = createBestMoveControl(panel.querySelector("[data-best-move]"),
      panel.querySelector(".best-move-status"), draw);
    let grade;
    const classification = panel.querySelector(".replay-classification");
    const classifier = createMoveClassification((result, odds) => {
      grade = result;
      classification.textContent = describeGrade(result.name, odds);
      draw();
    }, () => { classification.textContent = "Move grade unavailable."; });
    const annotations = bindBoardAnnotations(panel.querySelector(".board-slot"));
    closeReplay = () => { evaluation.close(); bestMove.close(); classifier.close(); annotations.destroy(); };
    const output = panel.querySelector(".replay-actions output");
    const holder = panel.querySelector(".board-slot");
    const buttons = [...panel.querySelectorAll("[data-step]")];
    const turn = panel.querySelector(".replay-turn");
    const moves = Object.values(record.moves).map((move, index) => {
      const before = positions[index].board;
      const piece = before[move.f]?.[1];
      const changesFile = move.f[0] !== move.t[0];
      const castled = piece === "K" && (Math.abs(move.f.charCodeAt(0) - move.t.charCodeAt(0)) === 2 ||
        Math.abs(Number(move.f.slice(1)) - Number(move.t.slice(1))) === 2);
      return { ...move, captured: Boolean(before[move.t]) || (piece === "P" && changesFile && record.v !== "four"),
        special: castled ? "castle" : undefined };
    });
    const list = panel.querySelector(".move-list");
    const names = { w: "White", b: "Black", R: "Red", B: "Blue", Y: "Yellow", G: "Green" };
    function draw() {
      const side = positions[ply].turn;
      turn.hidden = !names[side];
      turn.dataset.side = side ?? "";
      turn.textContent = names[side] ? `${names[side]} to move` : "";
      evaluation.update(match, { positions, ply }, undefined, null, { outcome: ply === positions.length - 1 ? record.result : undefined });
      bestMove.update(positions[ply].turn ? positions[ply] : undefined, record.v, grades[ply + 1]?.best);
      const frame = board(getTheme(), record.v === "four", false, {
        frame: holder.firstElementChild,
        state: { ...positions[ply], lastMove: positions[ply].lastMove ?? (ply ? { from: moves[ply - 1].f, to: moves[ply - 1].t } : undefined) }, side: record.side, bestMove: bestMove.move, grade
      });
      if (frame !== holder.firstElementChild) holder.replaceChildren(frame);
      output.textContent = `Move ${ply} of ${positions.length - 1}`;
      drawMoveList(list, moves, ply, goToPly);
      buttons[0].disabled = ply === 0;
      buttons[1].disabled = ply === positions.length - 1;
    }
    const intents = moves.map((move, index) => ({ from: move.f, to: move.t, promotion: move.p, color: move.c ?? positions[index]?.turn }));
    function goToPly(next) {
      const target = Math.max(0, Math.min(positions.length - 1, next));
      if (target !== ply && (record.v === "four" || target === 0)) playManualStepSound(moves[target - 1], target < ply);
      ply = target;
      grade = undefined;
      classification.textContent = "";
      classifier.update(positions, intents, target, match, {
        sound: true,
        prepared: grades
      });
      draw();
    }
    for (const button of buttons) button.addEventListener("click", () =>
      goToPly(ply + Number(button.dataset.step)));

    draw();
    panel.querySelector("h1").focus();
  }

  if (shared) {
    panel.innerHTML = `<a href="${shared.back}">← Back to player</a><p class="history-notice" role="status"></p>`;
    void openRecord(shared.record);
  } else history();
  const stop = subscribe(kind => {
    if (shared) return;
    if (kind === "profile" && !opening) history();
    if (kind === "error" && !opening) {
      const clear = panel.querySelector("[data-clear-bot-history]");
      const pending = [...panel.querySelectorAll("[data-delete-match]:disabled")].filter(button => button.dataset.deleting);
      if (clear?.disabled || pending.length) {
        if (clear) clear.disabled = false;
        for (const button of pending) {
          button.disabled = false;
          delete button.dataset.deleting;
        }
        panel.querySelector(".history-notice").textContent = session.notice;
      }
    }
  });
  return () => { disposed = true; replayTools?.close(); closeReplay?.(); stop(); };
}
