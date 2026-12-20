import { lineIcon } from "../ui/icon-art.js";
import { profileInsights } from "../game/profile-insights.js";
import { addBoardFlip, bindHistoryWheel } from "../ui/board-controls.js";
import { normalizeRecordedMoves } from "../game/game-notation.js";
import { onPracticeChange, practiceData, reviewSavedGame } from "../game/practice.js";
import { bestHearts, libraryEntries, puzzleElo } from "../game/puzzle-library.js";
import { loadPractice } from "../game/puzzle-progress.js";
import { startingElo } from "../game/match-season.js";
import { bindBoardAnnotations } from "../ui/board-annotations.js";
import { createMoveClassification, createReviewLoader, describeGrade, prepareReviewGrades } from "../ui/move-classification.js";
import { addAccountControls } from "../ui/account-view.js";
import { drawMoveList } from "../ui/move-history.js";
import { matchReviewCache } from "../ui/match-review-prep.js";
import { createPositionTools } from "../game/position-tools.js";
import { createEvaluationBar } from "../ui/evaluation-bar.js";
import { bestMoveButton, createBestMoveControl } from "../ui/review-best-move.js";
import { board } from "../ui/chessboard.js";
import { getTheme } from "../ui/board-themes.js";
import { accountStorageKey, action, readSetting, playHistoryStepSound, playManualStepSound, session, subscribe } from "../game/session.js";

const escapeInsightText = text => String(text).replace(/[&<>"]/g, character =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character]);

export default function profile(content, resetTabOrder, shared) {
  let disposed = false;
  let opening = false;
  let recommend, recommendationLoad, recommendationFailed = false;
  let replayTools;
  let closeReplay;
  const panel = document.createElement("section");
  panel.className = "panel page";
  content.append(panel);

  function showInsights() {
    const region = panel.querySelector("[data-profile-insights]");
    if (!region) return;
    const summary = profileInsights(practiceData().reviews);
    let recommendations = [];
    if (summary.mistakes.length && recommend) {
      let progress;
      try { progress = JSON.parse(readSetting(accountStorageKey("exalted-chess-learn-v2")))?.practice; } catch {}
      recommendations = recommend(summary.mistakes, summary.strengths, progress);
    } else if (summary.mistakes.length && !recommendationLoad) {
      recommendationLoad = import("./practice-recommendations.js").then(module => {
        recommend = module.practiceRecommendations;
      }, () => { recommendationFailed = true; }).then(() => {
        if (!disposed) showInsights();
      });
    }
    const emptyRecommendations = !summary.games ? "No analyzed games yet." : summary.mistakes.length && !recommend
      ? (recommendationFailed ? "Practice suggestions couldn’t load." : "Loading practice suggestions…")
      : "No matching lessons for your detected mistakes yet.";
    const markup = `
      <div class="profile-insight-columns">
        ${insightSection("Strengths", "Share of verified strong decisions by category.", summary.strong, "No strong decisions detected yet.")}
        ${insightSection("Weaknesses", "Share of detected mistakes by category.", summary.weaknesses, "No mistakes detected yet.")}
      </div>
      <section class="inset">
        <h2>What to Practice</h2>
        ${recommendations.length ? `<ul class="profile-recommendations">${recommendations.map(item => `
          <li><a href="${item.href}">${escapeInsightText(item.title)}</a>
            <small>${escapeInsightText(item.path)}</small><p>${escapeInsightText(item.reason)}</p></li>`).join("")}</ul>` :
          `<p class="help">${emptyRecommendations}</p>`}
      </section>`;
    if (region.dataset.content !== markup) {
      region.dataset.content = markup;
      region.innerHTML = markup;
    }

    function insightSection(title, description, rows, empty) {
      return `<section class="inset">
        <h2>${title}</h2><p class="help">${description}</p>
        ${rows.length ? `<dl class="profile-insight-rows">${rows.map(row =>
          `<div><dt>${escapeInsightText(row.name)}</dt><dd>${row.percent}%</dd></div>`).join("")}</dl>` :
          `<p class="empty-state">${summary.games ? empty : "No analyzed games yet."}</p>`}
      </section>`;
    }
  }

  function history(returnId) {
    panel.classList.remove("profile-replay");
    panel.classList.add("profile-overview");
    closeReplay?.();
    closeReplay = undefined;
    opening = false;
    const data = session.profile;
    const records = Object.values(data.history ?? {}).filter(record => !record.v || record.v === "chess");
    const hasBotHistory = records.some(record => record.mode === "bot");
    panel.innerHTML = `
      <header class="profile-summary">
        <div class="profile-identity">
          <p class="section-kicker">Your account</p>
          <h1 class="section-title">Profile</h1>
        </div>
        <dl class="profile-stats" aria-label="Ratings and game statistics">
        <div><dt>Bullet Elo</dt><dd>${data.ranked?.bullet?.rating ?? startingElo}</dd></div>
        <div><dt>Blitz Elo</dt><dd>${data.ranked?.blitz?.rating ?? startingElo}</dd></div>
        <div><dt>Rapid Elo</dt><dd>${data.ranked?.rapid?.rating ?? startingElo}</dd></div>
        <div><dt>Puzzle Elo</dt><dd data-puzzle-elo>Unrated</dd></div>
        <div><dt>All-time pieces captured</dt><dd>${Number(data.allTimeCaptures ?? 0).toLocaleString()}</dd></div>
        </dl>
      </header>
      <div class="profile-columns">
        <section class="profile-history" aria-label="Game history">
          <div class="replay-heading">
            <h2 tabindex="-1">Game history</h2>
            ${hasBotHistory ? '<button type="button" data-clear-bot-history>Delete Teacher match history</button>' : ""}
          </div>
          <p class="help history-notice" role="status"></p>
          <div class="game-history"></div>
        </section>
        <section class="profile-preferences" aria-label="Insights and settings">
          <div class="profile-insights" data-profile-insights></div>
          <section class="inset profile-tab-order">
            <div><h2>Tab order</h2><p>Drag tabs to rearrange them, or focus a tab and press Alt + Left or Right.</p></div>
            <button type="button" data-reset-tabs>Restore default order</button>
          </section>
        </section>
      </div>`;
    panel.querySelector("[data-reset-tabs]").addEventListener("click", resetTabOrder);
    addAccountControls(panel.querySelector(".profile-identity"));
    showInsights();
    const puzzleRating = panel.querySelector("[data-puzzle-elo]");
    const progress = loadPractice();
    const rating = puzzleElo([], progress);
    puzzleRating.textContent = rating;
    // Only legacy solves without a measured rating require the full catalog.
    if (rating === "Unrated" && Object.keys(progress.libraryProgress ?? {}).some(id => bestHearts(progress.libraryProgress, id) > 0)) {
      void libraryEntries().then(entries => {
        if (!disposed && puzzleRating.isConnected) puzzleRating.textContent = puzzleElo(entries, loadPractice());
      }).catch(() => {});
    }
    const list = panel.querySelector(".game-history");
    const clear = panel.querySelector("[data-clear-bot-history]");
    clear?.addEventListener("click", () => {
      if (!confirm("Permanently delete your saved Teacher matches?")) return;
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
      title.textContent = record.result;
      const detail = document.createElement("p");
      detail.textContent = ["Chess", record.mode === "bot" ? "Teacher" : record.opp, record.reason].filter(Boolean).join(" · ");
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
    opening = true;
    const loader = createReviewLoader(panel);
    const worker = createPositionTools();
    replayTools = worker;
    let canceled = false;
    let replay;
    loader.open(() => { canceled = true; worker.close(); });
    try {
      const savedMoves = normalizeRecordedMoves(record.moves);
      const positions = Object.values(await worker.run("review", { variant: "chess", moves: savedMoves, setup: record.setup }));
      record = { ...record, moves: savedMoves };
      if (positions.length !== Object.values(record.moves).length + 1 || positions.some(position => !position?.board)) {
        throw new Error("Replay is incomplete.");
      }
      const match = replayContext(record);
      const intents = Object.values(record.moves).map((move, index) => ({ from: move.f, to: move.t, promotion: move.p, color: move.c ?? positions[index]?.turn }));
      if (disposed || canceled) return;
      const cache = !shared && matchReviewCache();
      const grades = cache ? cache.load(record, intents) : [];
      loader.close();
      replay = showReplay(record, positions, grades, match);
      await prepareReviewGrades(worker, positions, intents, match, (_done, _total, ply) => {
        if (cache && grades[ply]) cache.save(record, intents, ply, grades[ply]);
        if (replay.ply === ply) replay.refresh();
        else if (replay.ply + 1 === ply) replay.updateBest();
      }, { grades, focus: () => replay.ply, isCurrent: () => !disposed && replayTools === worker && Boolean(closeReplay) });
      if (!shared && !disposed && replayTools === worker) reviewSavedGame(record, session.account?.username);
    } catch {
      if (replay && !disposed && replayTools === worker) replay.fail();
      if (!disposed && !canceled && !closeReplay && replayTools === worker) {
        const notice = panel.querySelector(".history-notice");
        notice.textContent = "This saved game could not be replayed. Its recorded moves are shown below.";
        if (notice.nextElementSibling?.classList.contains("legacy-moves")) notice.nextElementSibling.remove();
        const list = document.createElement("ol");
        list.className = "inset move-list legacy-moves";
        list.setAttribute("aria-label", "Recorded moves");
        try {
          drawMoveList(list, normalizeRecordedMoves(record.moves), 0, () => {});
          for (const button of list.querySelectorAll("button")) button.disabled = true;
        } catch {
          const row = document.createElement("li");
          const raw = typeof record.moves === "string" ? record.moves : Object.values(record.moves ?? {})
            .map(move => typeof move === "string" ? move : move?.san ?? [move?.f ?? move?.from, move?.t ?? move?.to].filter(Boolean).join("–")).join(" ");
          row.textContent = raw || "No readable moves.";
          list.append(row);
        }
        notice.after(list);
      }
    } finally {
      loader.close();
      worker.close();
      if (replayTools === worker) { replayTools = undefined; opening = Boolean(closeReplay); }
    }
  }

  function replayContext(record) {
    return { variant: "chess", side: record.side,
      baseSeconds: ({ bullet: 60, blitz: 180, rapid: 600 })[record.category],
      ratings: record.botRating ? { [record.side === "w" ? "b" : "w"]: record.botRating } : undefined };
  }

  function showReplay(record, positions, grades, match) {
    let ply = 0;
    panel.classList.remove("profile-overview");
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
            <button type="button" data-step="-1" aria-label="Previous move">${lineIcon("back")}</button>
            <output aria-live="polite"></output>
            <button type="button" data-step="1" aria-label="Next move">${lineIcon("forward")}</button>
            ${bestMoveButton}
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
    closeReplay = () => {
      replayTools?.close();
      replayTools = undefined;
      opening = false;
      evaluation.close();
      bestMove.close();
      classifier.close();
      annotations.destroy();
    };
    const output = panel.querySelector(".replay-actions output");
    const holder = panel.querySelector(".board-slot");
    const boardSide = addBoardFlip(holder, draw);
    bindHistoryWheel(holder, direction => direction < 0 ? ply > 0 : ply < positions.length - 1,
      direction => {
        playHistoryStepSound(moves[ply + (direction > 0 ? 0 : -1)]);
        goToPly(ply + direction, false);
      });
    const buttons = [...panel.querySelectorAll("[data-step]")];
    const turn = panel.querySelector(".replay-turn");
    const moves = Object.values(record.moves).map((move, index) => {
      const before = positions[index].board;
      const piece = before[move.f]?.[1];
      const changesFile = move.f[0] !== move.t[0];
      const castled = piece === "K" && (Math.abs(move.f.charCodeAt(0) - move.t.charCodeAt(0)) === 2 ||
        Math.abs(Number(move.f.slice(1)) - Number(move.t.slice(1))) === 2);
      return { ...move, san: positions[index + 1].san, number: positions[index].fullmove, captured: Boolean(before[move.t]) || (piece === "P" && changesFile),
        special: castled ? "castle" : undefined };
    });
    const list = panel.querySelector(".move-list");
    const names = { w: "White", b: "Black", R: "Red", B: "Blue", Y: "Yellow", G: "Green" };
    function updateBest() {
      bestMove.update(positions[ply].turn ? positions[ply] : undefined, record.v, grades[ply + 1]?.best, grades[ply + 1]?.bestEval);
    }

    function draw() {
      const side = positions[ply].turn;
      turn.hidden = !names[side];
      turn.dataset.side = side ?? "";
      turn.textContent = names[side] ? `${names[side]} to move` : "";
      evaluation.update(match, { positions, ply }, undefined, null, { orientation: boardSide(record.side), outcome: ply === positions.length - 1 ? record.result : undefined });
      updateBest();
      const frame = board(getTheme(), false, {
        frame: holder.firstElementChild,
        state: { ...positions[ply], lastMove: positions[ply].lastMove ?? (ply ? { from: moves[ply - 1].f, to: moves[ply - 1].t } : undefined) }, side: boardSide(record.side), bestMove: bestMove.move, grade
      });
      if (frame !== holder.firstElementChild) holder.replaceChildren(frame);
      output.textContent = `Move ${ply} of ${positions.length - 1}`;
      drawMoveList(list, moves, ply, goToPly);
      buttons[0].disabled = ply === 0;
      buttons[1].disabled = ply === positions.length - 1;
    }
    const intents = moves.map((move, index) => ({ from: move.f, to: move.t, promotion: move.p, color: move.c ?? positions[index]?.turn }));
    function goToPly(next, sound = true) {
      const target = Math.max(0, Math.min(positions.length - 1, next));
      if (sound && target !== ply && target === 0) playManualStepSound(moves[target - 1], target < ply);
      ply = target;
      grade = undefined;
      classification.textContent = "";
      classifier.update(positions, intents, target, match, {
        sound,
        prepared: grades,
        onPending: () => { classification.textContent = "Checking move quality…"; }
      });
      draw();
    }
    for (const button of buttons) button.addEventListener("click", () =>
      goToPly(ply + Number(button.dataset.step)));

    draw();
    panel.querySelector("h1").focus();
    return {
      get ply() { return ply; },
      refresh: () => goToPly(ply, false),
      updateBest,
      fail() { classification.textContent = "Some move grades could not be loaded."; }
    };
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
  const stopInsights = shared ? () => {} : onPracticeChange(showInsights);
  return () => { stopInsights(); disposed = true; replayTools?.close(); closeReplay?.(); stop(); };
}
