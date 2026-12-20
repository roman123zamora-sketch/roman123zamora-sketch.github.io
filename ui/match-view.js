import { lineIcon } from "./icon-art.js";
import { paintResultMoveStats, resultMoveStatsMarkup } from "./result-move-stats.js";
import { glidePiece } from "./piece-glide.js";
import { timeIcon } from "./time-control-art.js";
import { addBoardFlip, bindHistoryWheel } from "./board-controls.js";
import { teacherRatings } from "../game/teacher.js";
import { currentAvatar, playerAvatar } from "./player-avatar.js";
import { startingElo } from "../game/match-season.js";
import puzzles from "../tabs/puzzles.js";
import { timeGroups } from "../game/time-controls.js";
import { timeControlPicker } from "./time-control-picker.js";
import { bindBoardAnnotations } from "./board-annotations.js";
import { hasLiveCoaching } from "../game/winning-odds.js";
import { createMoveClassification, createReviewLoader, describeGrade, prepareReviewGrades } from "./move-classification.js";
import { drawMoveList } from "./move-history.js";
import { bestMoveButton, createBestMoveControl } from "./review-best-move.js";
import { matchReviewPreparation, subscribeMatchReview } from "./match-review-prep.js";
import { createPositionTools } from "../game/position-tools.js";
import { createEvaluationBar } from "./evaluation-bar.js";
import { bindBoardDrag } from "../game/board-drag.js";
import { board } from "./chessboard.js";
import { getTheme } from "./board-themes.js";
import { createChessPiece, pieceName, showPromotionChoices } from "./chess-pieces.js";
import { premoveIntent, projectPremoves } from "../game/premove-preview.js";
import { action, playHistoryStepSound, playManualStepSound, playSound, serverNow, session, subscribe, unlockSound, warnLowTime } from "../game/session.js";

const displayedResults = new WeakSet();

const offlineNotice = "Online play requires a connected match server. This site currently supports bot games.";

const sides = { w: "White", b: "Black" };
const captureValue = { K: 20, Q: 9, R: 5, B: 3, N: 3, P: 1 };
const captureOrder = "KQRBNP";

const preferences = { control: "3 | 0", teacherRating: 1000, side: "w" };

function boardFrame({ board, turn, lastMove, status, halfmove, fullmove, analysis, openingKey, san }) {
  return { board, turn, lastMove, status, halfmove, fullmove, analysis, openingKey, san };
}

export function renderMatch(content, { title, custom = false, idlePuzzles = false }) {
  const legacyGuided = match => hasLiveCoaching(match) || match?.mode === "guidedOnline";
  const coaching = match => legacyGuided(match) ||
    (match?.setup && match.guidedChallenge?.features?.grades && !match.guidedChallenge.gradesHidden);
  const colors = ["w", "b"];
  const variant = "chess";
  let selected;
  const premoves = [];
  let premoveRequest;
  let premoveInFlight;
  let premoveNotice = "";
  let promotion;
  let setup = location.hash === "#chess/play";
  let timeGroup;
  let choosingGame = false;
  let onlineTimeSelected = false;
  let showTimeControlPrompt = false;
  let afterResultPuzzles = idlePuzzles && Boolean(session.result) && location.hash === "#chess/puzzles";
  let stopPuzzles;
  let presenceSent;
  let grade;
  let creatingInvite = false;
  let leavingInvite = false;
  let onlineInfo = false;
  let lastMatch = session.match?.matchId;
  let lastRevision = session.match?.revision;
  let lastTheme = getTheme();
  let lastMoveCount = Object.values(session.match?.state.history ?? {}).length;
  let scrollFrame;
  let targetRequest;
  let dragSource;
  let selectedPremove = false;
  let dragMove;
  let animatedSubmission;
  let resetting = false;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let queued = false;
  let dropped;
  let starting = false;
  let claiming = false;
  let shownResult;
  let lastResultStats;
  let review;
  let reviewTools;
  let historyPly = null;
  let historyTools;
  let historyNavigationSound = false;
  let historyFrames = [];
  let notationTools;
  let notationCache;
  if (session.match?.variant === variant) {
    historyFrames[Object.values(session.match.state.history).length] = boardFrame(session.match.state);
  }

  content.innerHTML = `
    <div class="match board-layout">
      <aside class="panel setup">
        ${custom ? '<p class="section-kicker">Challenge room</p>' : ""}<h1 class="section-title">${title}</h1>
        <div class="match-controls"></div>
        <div${custom ? " hidden" : ""}>
          <div class="divider"></div>
          <h2>Your ratings</h2>
          <dl class="ratings"></dl>
        </div>
        <p class="match-notice help" aria-live="polite"></p>
      </aside>
      ${idlePuzzles ? '<div class="idle-puzzle-host" hidden></div>' : ""}
      <section class="board-area board-stage" aria-label="${title} board">
        <p class="match-review-turn board-turn-label" role="status" hidden></p>
        <button class="quick-play primary" type="button" data-action="setup">Play Teacher</button>
        <div class="board-and-eval">
          <div id="teacher-eval-bar" class="bot-eval" hidden aria-label="Engine estimate, in pawns" title="Engine estimate, in pawns">
            <div class="eval-meter" aria-hidden="true"><div class="eval-white"></div></div>
            <output></output>
          </div>
          <div class="board-slot"></div>
        </div>
        <div class="action-row board-history-controls" role="group" aria-label="Board move history" hidden>
          <button type="button" data-action="historyPrevious" aria-label="Previous move">${lineIcon("back")}</button>
          <output aria-live="polite"></output>
          <button type="button" data-action="historyNext" aria-label="Next move">${lineIcon("forward")}</button>
        </div>
      </section>
      <aside class="panel match-info" aria-label="Match details">
        <ul class="players" aria-label="Players"></ul>
        <div class="match-record">
          <h2>Move history</h2>
          <ol class="inset move-list" aria-label="Move history"></ol>
          <div class="review-controls" hidden>
            <div class="action-row">
              ${bestMoveButton}
              <button type="button" data-action="reviewExit">Exit review</button>
            </div>
            <p class="help best-move-status" role="status"></p>
            <p class="help review-analysis" aria-live="polite"></p>
          </div>
        </div>
        <div class="match-tools">
          <p class="board-status" aria-live="polite"></p>
          <p class="move-grade-status help" role="status" hidden></p>
          <div class="action-row premove-controls" hidden>
            <button type="button" data-premove-control data-action="undoPremove">Undo last premove</button>
            <button type="button" data-premove-control data-action="clearPremoves">Clear premoves</button>
          </div>
          <div class="match-actions"></div>
          <button type="button" class="match-hint" hidden>Hint</button>
          <button type="button" class="teacher-eval-toggle" aria-controls="teacher-eval-bar" aria-pressed="false" hidden>Evaluation bar</button>
          <p class="help best-move-status match-hint-status" role="status"></p>
        </div>
      </aside>
    </div>
    <dialog class="promotion-dialog result-dialog" aria-labelledby="match-result-title">
      <form method="dialog"><button type="submit" class="result-close" aria-label="Close result">${lineIcon("close")}</button></form>
      <h2 id="match-result-title"></h2>
      <p></p>
      ${resultMoveStatsMarkup()}
      <div class="result-actions">
        <button type="button" class="primary" data-action="review" autofocus>Game Review</button>
        <div class="result-followup">
          <button type="button" data-action="newOpponent" hidden>New Match</button>
          <button type="button" data-action="rematch">Rematch</button>
          <button type="button" data-action="backPuzzles">Back to Puzzles</button>
        </div>
      </div>
    </dialog>
    <dialog class="promotion-dialog" aria-labelledby="match-promotion-title">
      <form method="dialog">
        <h2 id="match-promotion-title">Promote pawn</h2>
        <div class="action-row">
          <button value="Q">Queen</button><button value="R">Rook</button>
          <button value="B">Bishop</button><button value="N">Knight</button>
          <button value="">Cancel</button>
        </div>
      </form>
    </dialog>`;
  const controls = content.querySelector(".match-controls");
  const slot = content.querySelector(".board-slot");
  const boardSide = addBoardFlip(slot, drawBoard);
  const evaluation = createEvaluationBar(content.querySelector(".bot-eval"));
  const teacherEvalButton = content.querySelector(".teacher-eval-toggle");
  let teacherEval = false;
  teacherEvalButton.addEventListener("click", () => {
    teacherEval = !teacherEval;
    drawBoard();
  });
  const status = content.querySelector(".board-status");
  const quickPlay = content.querySelector(".quick-play");
  const dialog = content.querySelector('dialog[aria-labelledby="match-promotion-title"]');
  const resultDialog = content.querySelector(".result-dialog");
  const reviewTurn = content.querySelector(".match-review-turn");
  const historyControls = content.querySelector(".board-history-controls");
  const reviewControls = content.querySelector(".review-controls");
  const bestMove = createBestMoveControl(reviewControls.querySelector("[data-best-move]"),
    reviewControls.querySelector(".best-move-status"), drawBoard);
  const hint = createBestMoveControl(content.querySelector(".match-hint"),
    content.querySelector(".match-hint-status"), drawBoard, { staged: true });
  const reviewAnalysis = content.querySelector(".review-analysis");
  const gradeStatus = content.querySelector(".move-grade-status");
  const classifier = createMoveClassification((result, odds) => {
    grade = result;
    if (review) reviewAnalysis.textContent = describeGrade(result.name, odds);
    else {
      gradeStatus.hidden = false;
      gradeStatus.textContent = `${sides[result.color]} · ${result.name}`;
    }
    drawBoard();
  }, () => {
    const output = review ? reviewAnalysis : gradeStatus;
    output.hidden = false;
    output.textContent = "Move grade unavailable.";
  });
  const match = () => session.match?.variant === variant && Boolean(session.match.setup) === custom ? session.match : null;
  const lobby = () => session.invite?.variant === variant && Boolean(session.invite.setup) === custom ? session.invite : null;
  const result = () => match()?.matchId === session.result?.matchId ? session.result : null;
  const currentTargets = () => {
    if (!targetsReady()) return [];
    const moves = !claiming && match()?.legalBySource ? Object.values(match().legalBySource[selected] ?? {}) : Object.values(session.legal.moves);
    return claiming ? moves.filter(move => move.claimable) : moves;
  };
  const active = () => match() && !match().state.terminal && !result();
  const timedOnline = data => data?.mode === "online" && Number.isFinite(data.baseSeconds) && data.baseSeconds > 0;
  const control = () => {
    const [minutes, increment] = preferences.control.split(" | ").map(Number);
    return { baseSeconds: minutes * 60, increment };
  };

  function boardAcceptsInput(executingPremove = false) {
    const data = match();
    return active() && !review &&
      (executingPremove ? data.state.turn === data.side : historyPly === null && (data.state.turn !== data.side || !premoves.length)) &&
      !session.movePending && !resetting && !promotion;
  }

  function targetsReady() {
    if (!claiming && match()?.legalBySource) return Boolean(selected);
    const reply = session.legal;
    return Boolean(reply && reply.from === selected &&
      (reply.requestId == null || reply.requestId === targetRequest));
  }

  function requestTargets(from) {
    selected = from;
    targetRequest = (targetRequest ?? 0) + 1;
    if (claiming || !match()?.legalBySource) action("legal", { from, requestId: targetRequest });
  }

  function clearSelection() {
    selectedPremove = false;
    selected = null;
    dropped = null;
  }

  function submit(move, queuedMove = false, dragged = false) {
    const data = match();
    if (!boardAcceptsInput(queuedMove) || data.state.turn !== data.side) return;
    if (claiming) {
      claiming = false;
      action("claimDraw", move);
      drawControls();
    } else {
      action("move", queuedMove ? { ...move, premove: true } : move);
    }
    dragMove = dragged ? move : undefined;
    clearSelection();
    drawBoard();
    drawStatus();
  }

  function finishDestination(from, to, dragged = false) {
    const target = currentTargets().find(move => move.to === to);
    dropped = null;
    if (!target) {
      playSound("illegal");
      clearSelection();
      drawBoard();
      status.textContent = "That move is not legal.";
      if (!reduceMotion.matches) {
        slot.querySelector(`[data-square="${from}"] .chess-piece`)?.animate(
          [{ opacity: .68 }, { opacity: 1 }], { duration: 120 }
        );
      }
      return false;
    }
    const move = { from, to };
    if (target.promotion) {
      promotion = { move, matchId: match().matchId, revision: match().revision, dragged };
      hint.update(undefined, variant);
      showPromotionChoices(dialog, match().side);
      return true;
    }
    submit(move, false, dragged);
    return true;
  }

  function chooseDestination(from, to, dragged = false, startedPremove = false) {
    const data = match();
    const canFinishPremove = startedPremove && active() && !review && historyPly === null && !resetting && !promotion;
    if ((!canFinishPremove && !boardAcceptsInput()) || !from || from === to || !to) return false;
    if (startedPremove || data.state.turn !== data.side) {
      const move = premoveIntent(plannedBoard().board, from, to, data.side);
      if (!move) {
        playSound("illegal");
        return false;
      }
      if (move.needsPromotion) {
        promotion = { preview: move, matchId: data.matchId };
        hint.update(undefined, variant);
        showPromotionChoices(dialog, data.side);
      } else {
        queuePremove(move);
        checkPremove(data);
      }
      return true;
    }
    if (selected !== from || selectedPremove) {
      selectedPremove = false;
      requestTargets(from);
    }
    if (targetsReady()) return finishDestination(from, to, dragged);
    dropped = { to, dragged };
    return true;
  }

  function plannedBoard() {
    const realBoard = match()?.state.board;
    return premoves.length ? projectPremoves(realBoard, premoves) : { board: realBoard };
  }

  function queuePremove(move) {
    premoves.push(move);
    clearSelection();
    premoveNotice = "";
    drawBoard();
    drawStatus();
  }

  function select(address) {
    if ((!boardAcceptsInput() && !selectedPremove) || review || !active() || historyPly !== null) return;
    const data = match();
    const planning = data.state.turn !== data.side;
    if (!planning && !selectedPremove && selected && currentTargets().some(move => move.to === address)) {
      chooseDestination(selected, address, false, selectedPremove);
      return;
    }
    const projected = plannedBoard().board;
    if ((planning || selectedPremove) && selected && projected[address]?.[0] === data.side &&
        premoveIntent(projected, selected, address, data.side)?.requiresCapture) {
      chooseDestination(selected, address, false, selectedPremove);
      return;
    }
    if (projected[address]?.[0] === data.side) {
      dropped = null;
      if (selected === address) clearSelection();
      else {
        if (planning) {
          selected = address;
          selectedPremove = true;
        } else if (boardAcceptsInput()) {
          selectedPremove = false;
          requestTargets(address);
        }
      }
    } else if (selected) {
      chooseDestination(selected, address, false, selectedPremove);
      return;
    }
    drawBoard();
    drawStatus();
  }

  dialog.addEventListener("close", () => {
    const choice = promotion;
    promotion = null;
    if (!choice || choice.matchId !== match()?.matchId) return;
    if (choice.preview) {
      if (dialog.returnValue && active()) {
        queuePremove({ ...choice.preview, promotion: dialog.returnValue });
      }
      checkPremove(match());
      return;
    }
    if (dialog.returnValue && choice.revision === match().revision) {
      submit({ ...choice.move, promotion: dialog.returnValue }, false, choice.dragged);
    } else drawBoard();
  });

  function clearPremoves() {
    const hadMoves = premoves.length > 0;
    premoves.length = 0;
    premoveRequest = undefined;
    premoveInFlight = undefined;
    return hadMoves;
  }

  function cancelPremoves(lastOnly = false) {
    const submitted = premoveInFlight ? 1 : 0;
    if (premoves.length <= submitted) return false;
    if (lastOnly && premoves.length > 1) premoves.pop();
    else if (submitted) premoves.length = submitted;
    else clearPremoves();
    clearSelection();
    premoveNotice = "Premove canceled.";
    drawBoard();
    drawStatus();
    return true;
  }

  function cancelPremovesOnRightClick(event) {
    if (event.composedPath().includes(dialog) || event.composedPath().includes(slot) || !cancelPremoves()) return;
    event.preventDefault();
    // A right click that cleared the queue should not also mark a square.
    event.stopPropagation();
  }

  function invalidatePremoves() {
    clearPremoves();
    clearSelection();
    premoveNotice = "Premove canceled. The move is no longer legal.";
  }

  function checkPremove(data) {
    if (!active()) {
      clearPremoves();
      return;
    }
    const next = premoves[0];
    if (!next || premoveInFlight) return;
    if (data.state.board[next.from] !== next.piece) {
      invalidatePremoves();
      return;
    }
    if (data.state.turn !== data.side || !boardAcceptsInput(true) || premoveRequest != null) return;
    if (data.legalBySource) { playPremove(data.legalBySource[next.from] ?? {}); return; }
    targetRequest = (targetRequest ?? 0) + 1;
    premoveRequest = targetRequest;
    action("legal", { from: next.from, requestId: premoveRequest });
  }

  function playPremove(moves = session.legal.moves) {
    const data = match();
    const queued = premoves[0];
    premoveRequest = undefined;
    if (!queued || !boardAcceptsInput(true) || data.state.turn !== data.side) return;
    const occupant = data.state.board[queued.to];
    const captureReady = !queued.requiresCapture || (occupant && occupant[0] !== data.side);
    const target = captureReady && Object.values(moves).find(move => move.to === queued.to &&
      (!queued.promotion || move.promotion === queued.promotion));
    if (target) {
      premoveInFlight = queued;
      submit({ from: queued.from, to: queued.to, promotion: queued.promotion }, true);
      return;
    }
    invalidatePremoves();
    drawBoard();
    drawStatus();
  }

  function drawBoard(animateMove = false) {
    drawTurn();
    const historical = historyPly === null ? undefined : historyFrames[historyPly];
    const browsing = review || historyPly !== null;
    const preview = plannedBoard();
    const submitted = session.submittedMove;
    if (submitted && match() && !browsing && !premoveInFlight) {
      const actual = match().state.board;
      const move = submitted.special?.startsWith("castle")
        ? premoveIntent(actual, submitted.from, submitted.to, match().side)
        : { ...submitted, piece: actual[submitted.from] };
      if (move?.piece) {
        const projected = projectPremoves(actual, [{ ...move, promotion: submitted.promotion }]).board;
        if (submitted.special === "enpassant") delete projected[submitted.to[0] + submitted.from.slice(1)];
        preview.board = projected;
      }
    }
    const optimistic = submitted && !premoveInFlight && !browsing && submitted !== animatedSubmission && !dragMove;
    const move = optimistic ? submitted : animateMove ? match()?.state.lastMove : null;
    if (optimistic) animatedSubmission = submitted;
    const focused = document.activeElement?.dataset.square;
    const data = match();
    hint.update(!browsing && !dialog.open && boardAcceptsInput() && hasLiveCoaching(data) && data.state.turn === data.side
      ? data.state : undefined, variant);
    teacherEvalButton.hidden = data?.mode !== "bot" || hasLiveCoaching(data) || !active() || !!review;
    teacherEvalButton.setAttribute("aria-pressed", String(teacherEval));
    evaluation.update(data, review, null, historyPly === null ? null : { state: historical }, {
      outcome: !browsing || review?.ply === review?.positions.length - 1 ? result()?.result : undefined,
      orientation: boardSide(data?.side),
      teacherEval: teacherEval && !teacherEvalButton.hidden,
      projected: Boolean(!browsing && preview.board && preview.board !== data?.state.board)
    });
    const canDrag = !review && boardAcceptsInput();
    const nextFrame = board(getTheme(), false, {
      frame: slot.firstElementChild,
      state: review?.positions[review.ply] ?? historical ?? data?.state ?? lobby()?.setup, side: boardSide(data?.side ?? lobby()?.hostSide),
      selected: browsing ? undefined : selected, targets: !browsing && selected && data.state.turn === data.side ? currentTargets() : [],
      preview: browsing ? undefined : preview.destinations || submitted ? preview : undefined,
      grade: !submitted && (!preview.destinations || browsing ||
        (coaching(data) && preview.board?.[grade?.square] === data?.state.board[grade?.square])) ? grade : undefined,
      bestMove: review ? bestMove.move : browsing ? undefined : hint.move,
      marks: !browsing && hint.origin ? new Set([hint.origin]) : undefined,
      canDrag: canDrag ? square => preview.board?.[square]?.[0] === data?.side : undefined, dragSource,
      select: active() && !browsing ? select : undefined
    });
    if (nextFrame !== slot.firstElementChild) slot.replaceChildren(nextFrame);
    if (move && !preview.destinations?.has(move.to)) glidePiece(slot, move);
    if (focused) slot.querySelector(`[data-square="${focused}"]`)?.focus({ preventScroll: true });
  }

  function drawTurn() {
    const position = review?.positions[review.ply] ??
      (historyPly !== null ? historyFrames[historyPly] : active() ? match().state : undefined);
    const side = position?.turn;
    reviewTurn.hidden = !sides[side];
    reviewTurn.dataset.side = side ?? "";
    reviewTurn.textContent = sides[side] ? `${sides[side]} to move` : "";
  }

  function drawReview(sound = false) {
    review?.preparation?.focus(review.ply);
    content.firstElementChild.toggleAttribute("data-reviewing", Boolean(review));
    reviewAnalysis.textContent = "";
    reviewControls.hidden = !review;
    bestMove.update(review?.positions[review.ply], variant, review?.grades[review.ply + 1]?.best, review?.grades[review.ply + 1]?.bestEval);
    if (!review) bestMove.close();
    if (review) classifyPosition(review.positions, review.ply, sound);
    else classifyPosition([], 0);
  }

  function classifyPosition(positions, ply, sound = false) {
    grade = undefined;
    gradeStatus.hidden = !coaching(match());
    gradeStatus.textContent = "";
    const data = match();
    classifier.update(positions, Object.values(data?.state.history ?? {}), !review && custom && !coaching(data) ? 0 : ply, data, {
      sound, prepared: review?.grades,
      onPending() {
        const output = review ? reviewAnalysis : gradeStatus;
        output.hidden = false;
        output.textContent = "Checking move quality…";
      }
    });
  }

  async function startReview() {
    const data = match();
    if (!result() || review || reviewTools) return;
    const history = Object.values(data.state.history);
    const recorded = Object.values(result().review ?? {});
    const usableRecorded = recorded.length === history.length + 1 && recorded.every(position => position?.board);
    const worker = createPositionTools();
    reviewTools = worker;
    const loader = createReviewLoader(content);
    loader.open(() => worker.close());
    status.textContent = "Loading game review…";
    classifyPosition([], 0);
    drawBoard();
    drawHistory();
    try {
      const positions = Object.values(usableRecorded ? recorded : await worker.run("review", {
        variant, setup: data.setup, moves: history.map(move => ({ f: move.from, t: move.to, c: move.color, p: move.promotion }))
      }));
      if (reviewTools !== worker || data.matchId !== match()?.matchId) return;
      const preparation = matchReviewPreparation.forResult(data.matchId);
      const current = { moves: history, positions, preparation, grades: preparation?.grades ?? [], ply: positions.length - 1 };
      review = current;
      loader.close();
      drawReview();
      drawBoard();
      drawControls();
      drawHistory();
      historyControls.querySelector("button:enabled")?.focus({ preventScroll: true });
      if (matchMedia("(width <= 37rem)").matches) {
        slot.closest(".board-stage")?.scrollIntoView({ block: "start", behavior: "instant" });
      }
      if (!preparation) await prepareReviewGrades(worker, positions, history, data, (_done, _total, ply) => {
        if (ply === current.ply) {
          drawReview();
          drawBoard();
        } else if (ply === current.ply + 1) {
          bestMove.update(positions[current.ply], variant, current.grades[ply]?.best, current.grades[ply]?.bestEval);
        }
      }, {
        grades: current.grades,
        focus: () => current.ply,
        isCurrent: () => reviewTools === worker && review === current
      });
    } catch {
      if (reviewTools === worker) {
        if (review) reviewAnalysis.textContent = "Some move grades could not be loaded.";
        else status.textContent = "Game review could not be loaded. Try again.";
      }
    } finally {
      loader.close();
      worker.close();
      if (reviewTools === worker) {
        reviewTools = undefined;
        drawHistory();
      }
    }
  }

  function updateResultStats(event) {
    const stats = event.detail;
    if (!stats || stats.matchId !== match()?.matchId ||
        (stats.startedAt != null && stats.startedAt !== match()?.startedAt)) return;
    lastResultStats = stats;
    if (resultDialog.open && result()?.matchId === stats.matchId) paintAnalytics();
  }

  function paintAnalytics() {
    const data = match();
    const stats = lastResultStats?.matchId === data?.matchId ? lastResultStats : undefined;
    paintResultMoveStats(resultDialog.querySelector(".result-analytics"), stats,
      Object.values(data?.state.history ?? {}).length);
  }

  function drawResult() {
    const outcome = result();
    if (!outcome || outcome.final === false || outcome.result === "aborted" || shownResult === outcome.matchId || (displayedResults.has(outcome) && location.hash !== "#chess/result")) return;
    displayedResults.add(outcome);
    shownResult = outcome.matchId;
    const labels = { win: "Victory", loss: "Loss", draw: outcome.reason === "Stalemate" ? "Stalemate" : "Draw" };
    const title = labels[outcome.result];
    resultDialog.querySelector("h2").textContent = title;
    resultDialog.querySelector("p").textContent = outcome.reason === title ? "" : outcome.reason;
    const data = match();
    const online = timedOnline(data);
    const followup = resultDialog.querySelector(".result-followup");
    followup.classList.toggle("result-online", online);
    followup.querySelector('[data-action="newOpponent"]').hidden = !online;
    const rematch = followup.querySelector('[data-action="rematch"]');
    const puzzles = followup.querySelector('[data-action="backPuzzles"]');
    followup.append(...(online ? [rematch, puzzles] : [puzzles, rematch]));
    paintAnalytics();
    if (dialog.open) dialog.close();
    resultDialog.showModal();
  }

  function drawStatus() {
    const data = match();
    const outcome = result();
    const controls = content.querySelector(".premove-controls");
    controls.hidden = !active() || !premoves.length;
    for (const button of controls.querySelectorAll("button")) button.disabled = Boolean(premoveInFlight) && premoves.length === 1;
    if (outcome) {
      const labels = { win: "Victory", loss: "Defeat", draw: "Draw", aborted: "Match aborted" };
      status.textContent = labels[outcome.result] +
        " · " + outcome.reason;
    } else if (data) {
      status.textContent = data.state.terminal ? "Game ended" :
        resetting ? "Resetting game…" :
        session.movePending ? "Sending move…" :
        claiming ? "Choose a move to support your draw claim." :
        [data.state.status === "check" ? "Check" : "",
          /bot/i.test(data.mode) && data.state.turn !== data.side ? "Teacher thinking" : ""].filter(Boolean).join(" · ");
    } else if (lobby()) {
      status.textContent = `Waiting for players · ${lobby().count} of ${lobby().needed} joined`;
    } else status.textContent = "";
    if (active() && premoves.length) {
      status.textContent += `${status.textContent ? " · " : ""}Premove queued: ${premoves.map(move => `${move.from}–${move.to}`).join(", ")}`;
    }
    if (active() && premoveNotice) status.textContent += `${status.textContent ? " · " : ""}${premoveNotice}`;
    status.classList.toggle("in-check", data?.state.status === "check" && !outcome);
  }

  function drawPlayers() {
    const data = match();
    const list = content.querySelector(".players");
    const timed = Boolean(data?.clocks || lobby());
    const history = Object.values(data?.state.history ?? {});
    const value = move => captureValue[move.captured[1]] ?? 0;
    const captures = Object.fromEntries(colors.map(side => [
      side, history.filter(move => move.color === side && move.captured)
    ]));
    const totals = Object.fromEntries(colors.map(side => [
      side, captures[side].reduce((sum, move) => sum + value(move), 0)
    ]));
    list.closest(".match").toggleAttribute("data-seated", Boolean(data || lobby()));
    list.replaceChildren();
    for (const side of colors) {
      const name = sides[side];
      const item = document.createElement("li");
      const label = document.createElement("span");
      label.className = "player-name";
      const player = data?.players?.[side];
      const playerName = document.createElement("span");
      playerName.textContent = timed && player ? `${name} · ${player}` : player ?? name;
      label.title = playerName.textContent;
      label.append(playerAvatar(side === data?.side ? currentAvatar() : data?.avatars?.[side]), playerName);
      const clock = document.createElement("span");
      clock.className = timed ? "clock match-clock" : "clock";
      clock.dataset.side = side;
      if (timed) {
        const icon = document.createElement("span");
        icon.className = "match-clock-icon";
        icon.setAttribute("aria-hidden", "true");
        icon.innerHTML = timeIcon("Rapid");
        const value = document.createElement("span");
        value.className = "match-clock-value";
        clock.append(icon, value);
      }
      item.classList.toggle("turn", data?.state.turn === side && !result());
      item.append(label, clock);
      const captured = captures[side].sort((first, second) => value(second) - value(first) ||
          captureOrder.indexOf(first.captured[1]) - captureOrder.indexOf(second.captured[1]));
      const lead = totals[side] - totals[side === "w" ? "b" : "w"];
      const leads = lead > 0;
      if (data) {
        const pieces = document.createElement("span");
        pieces.className = "captures";
        const descriptions = captured.map(move => {
          const type = move.captured[1];
          const color = sides[move.captured[0]];
          const piece = createChessPiece(type, color.toLowerCase());
          const description = `${color} ${pieceName(type)}`;
          piece.title = description;
          pieces.append(piece);
          return description;
        });
        if (captured.length || leads) pieces.setAttribute("role", "group");
        else pieces.setAttribute("aria-hidden", "true");
        if (leads) {
          const score = document.createElement("span");
          score.className = "capture-score";
          score.textContent = `+${lead}`;
          const unit = lead === 1 ? "point" : "points";
          const description = `${lead} more material ${unit} captured`;
          score.title = description;
          descriptions.push(description);
          pieces.append(score);
        }
        pieces.setAttribute("aria-label", descriptions.join(". "));
        item.append(pieces);
      }
      list.append(item);
    }
    updateClocks();
  }

  function updateClocks() {
    const data = match();
    for (const clock of content.querySelectorAll(".clock")) {
      const side = clock.dataset.side;
      const seconds = (result()?.clocks ?? data?.clocks)?.[side] ?? lobby()?.baseSeconds;
      if (seconds == null) {
        clock.textContent = custom ? "" : data?.ratings?.[side] ?? "";
      } else {
        const elapsed = side === data?.state.turn && !result()
          ? Math.max(0, serverNow() - data.turnStarted) : 0;
        const remaining = Math.max(0, seconds - elapsed);
        const base = data?.baseSeconds ?? lobby()?.baseSeconds ?? 180;
        const urgent = remaining <= (base <= 120 ? 10 : base <= 300 ? 30 : 60);
        clock.classList.toggle("clock-urgent", urgent);
        if (data?.clocks && side === data.side && !result() &&
            remaining > 0 && remaining <= 10 && data.state.turn === side) warnLowTime(data);
        const hundredths = Math.floor(remaining * 100);
        const whole = urgent ? Math.floor(hundredths / 100) : Math.ceil(remaining);
        const label = Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0") +
          (urgent ? "." + String(hundredths % 100).padStart(2, "0") : "");
        const value = clock.querySelector(".match-clock-value") ?? clock;
        if (value.textContent !== label) value.textContent = label;
      }
    }
  }

  function drawHistory() {
    const data = match();
    const history = Object.values(data?.state.history ?? {});
    const latest = review ? review.positions.length - 1 : history.length;
    const ply = review?.ply ?? historyPly ?? latest;
    historyControls.hidden = !data;
    historyControls.querySelector('[data-action="historyPrevious"]').disabled = Boolean(reviewTools && !review) || ply === 0;
    historyControls.querySelector('[data-action="historyNext"]').disabled = Boolean(reviewTools && !review) || ply === latest;
    historyControls.querySelector("output").textContent = review ? `Move ${ply} of ${latest}`
      : historyPly !== null ? (historyFrames[ply] ? `Viewing history · ${ply}/${latest}` : "Loading history…")
      : result() ? "Final position" : "";
    const frames = review?.positions ?? historyFrames;
    const key = history.some(move => !move.san) && history.map(move => move.from + move.to + (move.promotion ?? "")).join(" ");
    if (key && notationCache?.key !== key) {
      notationTools?.close();
      const worker = notationTools = createPositionTools();
      notationCache = { key };
      worker.run("review", { variant, setup: data.setup, moves: history.map(move => ({ f: move.from, t: move.to, c: move.color, p: move.promotion })) })
        .then(positions => {
          if (notationTools !== worker) return;
          notationCache = { key, positions: Object.values(positions) };
          drawHistory();
        }).catch(() => {}).finally(() => {
          if (notationTools === worker) notationTools = undefined;
          worker.close();
        });
    }
    drawMoveList(content.querySelector(".move-list"), history.map((move, index) => ({
      ...move, san: move.san ?? frames[index + 1]?.san ?? (key === notationCache?.key ? notationCache.positions?.[index + 1]?.san : undefined)
    })), ply, goToHistory);
  }

  function returnToLive() {
    historyPly = null;
    historyTools?.close();
    historyTools = undefined;
  }

  bindHistoryWheel(slot, direction => {
    const latest = review ? review.positions.length - 1 : Object.values(match()?.state.history ?? {}).length;
    const ply = review?.ply ?? historyPly ?? latest;
    return (!reviewTools || review) && (direction < 0 ? ply > 0 : ply < latest);
  }, direction => stepHistory(direction, true));

  function stepHistory(direction, wheel = false) {
    const ply = review?.ply ?? historyPly ?? Object.values(match()?.state.history ?? {}).length;
    if (wheel) playHistoryStepSound(Object.values(match()?.state.history ?? {})[ply + (direction > 0 ? 0 : -1)]);
    return goToHistory(ply + direction, { sound: !wheel });
  }

  async function goToHistory(ply, { sound = true } = {}) {
    if (reviewTools && !review) return;
    if (review) {
      const next = Math.max(0, Math.min(review.positions.length - 1, ply));
      if (sound && next === 0 && review.ply !== next) {
        playManualStepSound(Object.values(match().state.history)[next - 1], next < review.ply);
      }
      review.ply = next;
      drawReview(sound);
    } else {
      const data = match();
      if (!data) return;
      historyNavigationSound = sound;
      const history = Object.values(data.state.history);
      const latest = history.length;
      const next = Math.max(0, Math.min(latest, ply));
      const current = historyPly ?? latest;
      const gradeHistory = coaching(data) || Boolean(result());
      if (sound && current !== next && (!gradeHistory || next === 0)) playManualStepSound(history[next - 1], next < current);
      if (gradeHistory) classifyPosition([], 0);
      if (next === latest) {
        historyPly = null;
      } else {
        historyPly = next;
        clearBoardInput(false, Boolean(promotion));
        claiming = false;
      }
      const needsReplay = !historyFrames[next] || (gradeHistory && next > 0 && !historyFrames[next - 1]?.analysis);
      if (needsReplay && historyTools) {
        drawBoard();
        drawHistory();
        return;
      }
      if (needsReplay) {
        const worker = createPositionTools();
        historyTools = worker;
        drawBoard();
        drawHistory();
        try {
          const frames = Object.values(await worker.run("review", {
            variant, setup: data.setup,
            moves: history.map(move => ({ f: move.from, t: move.to, c: move.color, p: move.promotion })),
          }));
          if (historyTools !== worker) return;
          historyFrames = frames.map(boardFrame);
        } catch {
          if (historyTools !== worker) return;
          returnToLive();
          status.textContent = "Move history could not be loaded. Try again.";
        } finally {
          worker.close();
          if (historyTools === worker) historyTools = undefined;
        }
      }
      const shownPly = historyPly ?? latest;
      if (gradeHistory && historyFrames[shownPly - 1]?.analysis) classifyPosition(historyFrames, shownPly, historyNavigationSound);
    }
    drawBoard();
    drawHistory();
  }

  function reportTimePresence() {
    if (!session.network) return;
    const control = timeGroup ? preferences.control : null;
    const key = variant + (control ?? "");
    if (presenceSent === key) return;
    presenceSent = key;
    action("timePresence", { variant, control });
  }

  function drawControls() {
    const data = match();
    const waiting = lobby();
    const otherMatch = (session.match && !data && !session.result) || (session.invite && !waiting);
    quickPlay.hidden = !!(custom || setup || otherMatch || active() || result() || session.invite || creatingInvite || queued || session.queue);
    quickPlay.disabled = starting;
    quickPlay.setAttribute("aria-busy", String(starting));

    const selector = `<div class="bot-selection">
      <span class="bot-emblem" aria-hidden="true"></span>
      <label class="rating-choice">Teacher strength
        <select data-teacher-rating>
          ${teacherRatings.map(rating => `<option value="${rating}"${rating === preferences.teacherRating ? " selected" : ""}>${rating} Elo target</option>`).join("")}
        </select>
      </label>
    </div>
    <label class="rating-choice">Play as <select data-bot-side>
      <option value="w"${preferences.side === "w" ? " selected" : ""}>White</option>
      <option value="b"${preferences.side === "b" ? " selected" : ""}>Black</option>
    </select></label>`;
    const botMode = setup || starting || (active() && /bot/i.test(data?.mode ?? ""));
    const timeLocked = !!(otherMatch || active() || creatingInvite || queued || session.queue);
    const displayedControl = active() && data?.baseSeconds
      ? `${data.baseSeconds / 60} | ${data.increment}`
      : onlineTimeSelected ? preferences.control : undefined;
    const activeTimeGroup = active() ? timeGroups.find(([, options]) => options.includes(displayedControl))?.[0] : timeGroup;
    const counts = session.timePresence?.[variant] ?? {};
    const timeControls = botMode ? "" : timeControlPicker(activeTimeGroup, displayedControl, { locked: timeLocked, counts });
    function swapPuzzle() {
      if (!idlePuzzles) return;
      const host = content.querySelector(".idle-puzzle-host");
      const puzzleMode = !waiting && !otherMatch && !active() && !review && !reviewTools && !setup &&
        !choosingGame && !starting && !creatingInvite && !queued && !session.queue && (!result() || afterResultPuzzles);
      host.hidden = !puzzleMode;
      content.firstElementChild.querySelector(":scope > .board-area").hidden = puzzleMode;
      content.querySelector(".match-info").hidden = puzzleMode;
      if (puzzleMode && !stopPuzzles) stopPuzzles = puzzles(host, { embedded: true });
      if (!puzzleMode && stopPuzzles) { stopPuzzles(); stopPuzzles = undefined; host.replaceChildren(); }
    }
    swapPuzzle();
    if (waiting) {
      controls.innerHTML = `
        <h2>Challenge link</h2>
        <div class="invite-link">
          <input type="text" aria-label="Challenge link" readonly>
          <button type="button" data-action="copyInvite">Copy link</button>
        </div>
        <p class="help invite-feedback" role="status">Share this link to invite ${waiting.needed - 1 === 1 ? "a friend" : "three friends"}.
          ${waiting.guided || custom ? "The game starts when both players join." : "Clocks start when everyone joins."}</p>
        <button type="button" data-action="leaveInvite"${leavingInvite ? " disabled" : ""}>${waiting.host ? "Close challenge" : "Leave challenge"}</button>`;
      const url = new URL(location.href);
      url.searchParams.set("invite", waiting.code);
      url.hash = custom ? "tools/custom" : "chess";
      controls.querySelector(".invite-link input").value = url.href;
      content.querySelector(".match-actions").replaceChildren();
      drawRatings();
      return;
    }
    controls.innerHTML = custom ? '<p class="help">Untimed · Unrated</p><a class="practice-cta" href="#tools">Back to Tools</a>' +
      (active() ? '<button type="button" data-action="leave">Leave match</button>' : '') : timeControls + (otherMatch
      ? '<p class="help"><a href="#tools/custom">Return to your custom match or challenge</a>.</p>'
      : active()
        ? '<div class="action-stack"><button type="button" data-action="leave">Leave match</button></div>'
        : `
          ${botMode ? '<p class="help">Teacher ratings are difficulty targets, not verified player ratings. Games are untimed.</p>' : `
            <div class="online-actions">
              <button type="button" data-action="${session.queue || queued ? "cancelQueue" : "queue"}">${session.queue || queued ? "Cancel search" : showTimeControlPrompt ? "Select Time Control" : "Play online"}</button>
              <button type="button" data-action="createInvite"${creatingInvite ? ' disabled aria-busy="true"' : ""}>Challenge</button>
              <button type="button" data-action="selfPlay"${timeLocked ? " disabled" : ""}>Play Yourself</button>
            </div>
            <p class="online-status help" role="status">${onlineInfo && !session.network ? offlineNotice : ""}</p>`}
          ${setup ? selector : ""}
          <button type="button" class="primary" data-action="${setup ? "start" : "setup"}"${starting ? ' disabled aria-busy="true"' : ""}>${starting ? "Starting match…" : setup ? "Start match" : "Play Teacher"}</button>
          ${setup && !starting ? '<button type="button" class="lobby-return" data-action="cancelSetup">Back to time controls</button>' : ""}`);

    controls.querySelector(".bot-emblem")?.append(playerAvatar("guest"));

    if (idlePuzzles && !active() && !result() && choosingGame && !waiting && !review) {
      controls.insertAdjacentHTML("beforeend", '<button type="button" class="lobby-return" data-action="backPuzzles">Back to puzzles</button>');
    }
    if (session.offer) {
      const panel = document.createElement("div");
      const label = document.createElement("p");
      label.textContent = (session.offer.name || "A player") + (session.offer.kind === "rematchOffer" ? " wants a rematch." : " challenged you.");
      panel.className = "match-offer inset";
      panel.append(label);
      panel.insertAdjacentHTML("beforeend", '<div class="action-row"><button data-action="accept">Accept</button><button data-action="decline">Decline</button></div>');
      controls.append(panel);
    }
    const actions = content.querySelector(".match-actions");
    const bot = /bot/i.test(data?.mode ?? "");
    const abort = !custom && !bot && data?.mode !== "guidedOnline" && !Object.values(data?.state.history ?? {}).some(move => move.color === data?.side);
    const onlineFinished = timedOnline(data);
    actions.innerHTML = result() ? `<button class="primary" data-action="rematch">Rematch</button>
      ${onlineFinished && !session.queue && !queued ? '<button data-action="newOpponent">New Match</button>' : ""}
      ${review ? "" : '<button data-action="review">Game Review</button><button data-action="backPuzzles">Back to Puzzles</button>'}` :
      active() ? `${data.guidedChallenge ? challengeControls(data) : ""}${bot ? `<button data-action="undo"${Object.values(data.state.history).some(move => move.color === data.side) ? "" : " disabled"}>Undo</button>
        <button data-action="reset"${resetting ? ' disabled aria-busy="true"' : ""}>${resetting ? "Resetting…" : "Reset game"}</button>` : ""}
        ${data.state.turn === data.side && data.state.claimReason ? '<button data-action="claim">Claim draw</button>' :
          data.state.turn === data.side && data.state.mayClaimWithMove ? `<button data-action="claimMove" aria-pressed="${claiming}">${claiming ? "Cancel draw claim" : "Claim with move"}</button>` : ""}
        <button data-action="${abort ? "abort" : "resign"}">${abort ? "Abort" : "Resign"}</button>` : "";
    drawRatings();
  }

  function challengeControls(data) {
    const { request, remaining, hidden, gradesHidden, notice, features } = data.guidedChallenge;
    const controls = [
      ["undo", "take back the last move", "Request takeback", "Accept takeback", !Object.values(data.state.history).length],
      ["reset", "restart the game", "Request restart", "Restart game", !Object.values(data.state.history).length],
      ["hide", "hide the evaluation bar", "Request to hide eval bar", "Hide eval bar", hidden],
      ["hideGrades", "hide move classifications", "Request to hide move classifications", "Hide move classifications", gradesHidden]
    ];
    const eligible = controls.filter(([key]) => features ? features[key] &&
      (key !== "hide" || features.eval) && (key !== "hideGrades" || features.grades) : key !== "hideGrades");
    if (!eligible.length) return "";
    const pending = request?.from === data.side;
    const requested = controls.find(([key]) => key === request?.kind);
    const requestText = requested ? pending ? `Waiting for your opponent to respond to your request to ${requested[1]}.`
      : `Your opponent wants to ${requested[1]}.` : notice ?? "";
    const locked = request || remaining === 0;
    return `<div class="guided-request-panel">
      <p class="help">${remaining} of 3 requests left</p>
      <div class="action-row">
        ${eligible.map(([key, , text, , disabled]) =>
          `<button data-action="guidedRequest" data-request="${key}"${locked || disabled ? " disabled" : ""}>${text}</button>`).join("")}
      </div>
      <p class="help" role="status">${requestText}</p>
      ${requested && !pending ? `<div class="action-row">
        <button class="primary" data-action="guidedAccept">${requested[3]}</button>
        <button data-action="guidedDecline">Decline</button></div>` : ""}
    </div>`;
  }

  function drawRatings() {
    const profile = session.profile;
    content.querySelector(".ratings").innerHTML = `
      <div><dt>Bullet Elo</dt><dd>${profile.ranked?.bullet?.rating ?? startingElo}</dd></div>
      <div><dt>Blitz Elo</dt><dd>${profile.ranked?.blitz?.rating ?? startingElo}</dd></div>
      <div><dt>Rapid Elo</dt><dd>${profile.ranked?.rapid?.rating ?? startingElo}</dd></div>`;
    const queueStatus = session.queue ? `Waiting for players (${session.queue.players ?? session.queue.count}/${session.queue.needed})` : "";
    content.querySelector(".match-notice").textContent = session.notice || queueStatus;
  }

  async function click(event) {
    const button = event.target.closest("button");
    if (!button || dialog.contains(button) || button.closest(".idle-puzzle-host")) return;
    if (button.dataset.timeGroup) {
      timeGroup = timeGroup === button.dataset.timeGroup ? undefined : button.dataset.timeGroup;
      choosingGame = Boolean(timeGroup);
      onlineTimeSelected = false;
      const group = timeGroups.find(([name]) => name === timeGroup);
      if (group && !group[1].includes(preferences.control)) preferences.control = group[1][0];
      reportTimePresence();
      drawControls();
      controls.querySelector(`[data-time-group="${button.dataset.timeGroup}"]`)?.focus({ preventScroll: true });
      return;
    }
    if (button.dataset.time) {
      preferences.control = button.dataset.time;
      onlineTimeSelected = true;
      showTimeControlPrompt = false;
      const onlineButton = controls.querySelector('[data-action="queue"]');
      if (onlineButton) onlineButton.textContent = "Play online";
      reportTimePresence();
      for (const option of controls.querySelectorAll("[data-time]")) {
        option.setAttribute("aria-pressed", String(option === button));
      }
    }
    if (button.dataset.action === "queue" && (!timeGroup || !onlineTimeSelected)) {
      showTimeControlPrompt = true;
      button.textContent = "Select Time Control";
      (controls.querySelector("button[data-time]:not(:disabled)") ??
        controls.querySelector("button[data-time-group]:not(:disabled)"))?.focus();
      return;
    }
    if (!session.network && ["queue", "createInvite"].includes(button.dataset.action)) {
      onlineInfo = true;
      controls.querySelector(".online-status").textContent = offlineNotice;
      return;
    }
    switch (button.dataset.action) {
      case "selfPlay": location.hash = "#chess/self"; break;
      case "backPuzzles":
        resultDialog.close();
        if (!idlePuzzles) { location.hash = "#chess/puzzles"; break; }
        afterResultPuzzles = true;
        choosingGame = false;
        setup = false;
        timeGroup = undefined;
        showTimeControlPrompt = false;
        review = undefined;
        reportTimePresence();
        drawControls();
        break;
      case "undoPremove": cancelPremoves(true); break;
      case "clearPremoves": cancelPremoves(); break;
      case "review":
        resultDialog.close();
        startReview();
        break;
      case "historyPrevious": case "historyNext":
        stepHistory(button.dataset.action === "historyNext" ? 1 : -1);
        break;
      case "reviewExit":
        reviewTools?.close();
        reviewTools = undefined;
        review = undefined;
        drawReview();
        drawBoard();
        drawStatus();
        drawControls();
        drawHistory();
        content.querySelector('.match-actions [data-action="review"]')?.focus();
        break;
      case "newOpponent": {
        const data = match();
        if (!session.network || !result() || !timedOnline(data) || session.invite || creatingInvite || queued || session.queue) break;
        const previousControl = `${data.baseSeconds / 60} | ${data.increment ?? 0}`;
        const previousGroup = timeGroups.find(([, options]) => options.includes(previousControl))?.[0];
        if (previousGroup) {
          preferences.control = previousControl;
          timeGroup = previousGroup;
          onlineTimeSelected = true;
        }
        choosingGame = true;
        showTimeControlPrompt = false;
        afterResultPuzzles = false;
        resultDialog.close();
        queued = true;
        action("queue", { ...control(), newOpponent: true });
        drawControls();
        break;
      }
      case "rematch":
        resultDialog.close();
        if (session.queue || queued) {
          queued = false;
          action("cancelQueue");
        }
        action("rematch");
        break;
      case "setup":
        choosingGame = true;
        timeGroup = undefined;
        showTimeControlPrompt = false;
        reportTimePresence();
        onlineInfo = false;
        setup = true;
        drawControls();
        controls.querySelector("select")?.focus();
        break;
      case "cancelSetup":
        setup = false;
        drawControls();
        controls.querySelector('[data-action="setup"]')?.focus();
        break;
      case "start":
        if (starting || creatingInvite || session.invite || (session.match && !session.result)) break;
        if (session.queue) action("cancelQueue");
        unlockSound();
        starting = true;
        drawControls();
        action("bot", { rating: preferences.teacherRating, side: preferences.side, botMode: "play" });
        break;
      case "queue":
        queued = true;
        action("queue", control());
        drawControls();
        break;
      case "guidedRequest":
        action("guidedRequest", { matchId: match()?.matchId, revision: match()?.revision, request: button.dataset.request });
        break;
      case "guidedAccept":
      case "guidedDecline":
        action("guidedResponse", { matchId: match()?.matchId, requestId: match()?.guidedChallenge?.request?.id,
          accept: button.dataset.action === "guidedAccept" });
        break;
      case "createInvite":
        if (creatingInvite || session.invite || active()) break;
        creatingInvite = true;
        action("createInvite", { ...control() });
        drawControls();
        break;
      case "copyInvite": {
        const field = controls.querySelector(".invite-link input");
        const feedback = controls.querySelector(".invite-feedback");
        try {
          await navigator.clipboard.writeText(field.value);
          feedback.textContent = "Link copied.";
        } catch {
          field.focus();
          field.select();
          feedback.textContent = "Link selected. Use your device’s Copy command.";
        }
        break;
      }
      case "leaveInvite":
        if (leavingInvite) break;
        leavingInvite = true;
        action("leaveInvite");
        drawControls();
        break;
      case "accept": case "decline":
        action(session.offer.kind === "rematchOffer" ? "rematchRespond" : "challengeRespond", { accept: button.dataset.action === "accept" });
        drawControls();
        break;
      case "cancelQueue": queued = false; action("cancelQueue"); break;
      case "leave":
        if (!active() || confirm("Leave this match?")) action("leave");
        break;
      case "resign":
        if (confirm("Resign this match?")) action("resign");
        break;
      case "reset":
        if (!resetting && confirm("Reset this game to the starting position?")) {
          resetting = true;
          clearPremoves();
          clearBoardInput();
          drawBoard();
          drawControls();
          drawStatus();
          action("reset");
        }
        break;
      case "claim": action("claimDraw"); drawBoard(); drawStatus(); break;
      case "claimMove":
        claiming = !claiming;
        if (selected) requestTargets(selected);
        drawControls();
        drawBoard();
        drawStatus();
        break;
      case "undo": case "abort": action(button.dataset.action); break;
    }
  }

  function change(event) {
    if (event.target.matches("[data-teacher-rating]")) preferences.teacherRating = Number(event.target.value);
    if (event.target.matches("select[data-bot-side]")) preferences.side = event.target.value === "b" ? "b" : "w";
  }

  content.addEventListener("click", click);
  content.addEventListener("change", change);
  const drag = bindBoardDrag(slot, {
    captureIntent: () => Boolean(active() && match().state.turn !== match().side),
    begin(from, startedPremove) {
      if (startedPremove ? !active() || plannedBoard().board?.[from]?.[0] !== match().side : !boardAcceptsInput()) return false;
      dragSource = from;
      dropped = null;
      if (!startedPremove && match()?.state.turn === match()?.side) {
        selectedPremove = false;
        premoveNotice = "";
        requestTargets(from);
      }
      drawBoard();
      return true;
    },
    end() {
      dragSource = null;
      drawBoard();
    },
    drop: (from, to, startedPremove) => chooseDestination(from, to, true, startedPremove)
  });
  const annotations = bindBoardAnnotations(slot, { onRightClick: () => cancelPremoves() });
  document.addEventListener("contextmenu", cancelPremovesOnRightClick, true);
  function clearBoardInput(keepDrag = false, keepPromotion = false, keepSelection = false) {
    if (!keepSelection) clearSelection();
    if (!keepDrag) dragSource = null;
    if (!keepPromotion) {
      promotion = null;
      if (dialog.open) dialog.close();
    }
    if (!keepDrag) drag.cancel();
  }

  const subscription = subscribe(kind => {
    let animateMove = false;
    const showStartedBoard = kind === "state" && starting && match() && matchMedia("(pointer: coarse)").matches;
    if (kind === "legal") {
      if (premoveRequest != null && session.legal.requestId === premoveRequest) {
        playPremove();
        return;
      }
      if (!targetsReady()) return;
      if (dropped && boardAcceptsInput() && match()?.state.turn === match()?.side) finishDestination(selected, dropped.to, dropped.dragged);
      else drawBoard();
      return;
    }
    if (kind === "state" || kind === "error" || kind === "reject") {
      starting = false;
      if (kind !== "state") {
        resetting = false;
        queued = false;
      }
    }
    if (kind === "state") {
      queued = false;
      const data = match();
      const newMatch = data?.matchId !== lastMatch;
      const history = Object.values(data?.state.history ?? {});
      const moveCount = history.length;
      const lastMove = history.at(-1);
      const wasBrowsing = historyPly !== null;
      if (newMatch || moveCount !== lastMoveCount || data?.state.terminal) returnToLive();
      if (newMatch) {
        historyFrames = [];
        if (coaching(data)) classifier.warm();
      }
      else if (moveCount < lastMoveCount) {
        historyFrames.length = moveCount + 1;
        clearPremoves();
      }
      if (data) historyFrames[moveCount] = boardFrame(data.state);
      if (!review && (wasBrowsing || custom && !coaching(data))) classifyPosition([], 0);
      if (!review && coaching(data) && moveCount !== lastMoveCount) {
        if (lastMove?.bookMove || lastMove?.gradeAnalysis || (!newMatch && moveCount > lastMoveCount && historyFrames[moveCount - 1]?.analysis)) {
          classifyPosition(historyFrames, moveCount, !newMatch && moveCount > lastMoveCount);
        } else if (!newMatch && moveCount > 0) {
          void goToHistory(moveCount, { sound: moveCount > lastMoveCount });
        } else classifyPosition([], 0);
      }
      const justDragged = dragMove && lastMove?.color === data?.side &&
        lastMove.from === dragMove.from && lastMove.to === dragMove.to;
      const confirmedPremove = !newMatch && premoveInFlight && moveCount > lastMoveCount &&
        lastMove?.color === data?.side && lastMove.from === premoveInFlight.from && lastMove.to === premoveInFlight.to;
      if (confirmedPremove) {
        premoves.shift();
        premoveInFlight = undefined;
        premoveNotice = "Premove played.";
      }
      animateMove = !newMatch && moveCount === lastMoveCount + 1 && !justDragged && !(animatedSubmission && lastMove?.color === data?.side &&
        lastMove.from === animatedSubmission.from && lastMove.to === animatedSubmission.to) && !wasBrowsing;
      dragMove = undefined;
      animatedSubmission = undefined;
      lastMoveCount = moveCount;
      if (newMatch || data?.revision !== lastRevision) {
        const canKeepInput = !newMatch && !wasBrowsing && active();
        const projected = canKeepInput && plannedBoard().board;
        const keepDrag = canKeepInput && drag.intent && projected?.[drag.source]?.[0] === data.side;
        const keepSelection = canKeepInput && selectedPremove && projected?.[selected]?.[0] === data.side;
        clearBoardInput(keepDrag, canKeepInput && Boolean(promotion?.preview), keepSelection);
        premoveRequest = undefined;
        claiming = false;
      }
      if (newMatch) {
        shownResult = undefined;
        lastResultStats = undefined;
        if (data) afterResultPuzzles = false;
        resetting = false;
        reviewTools?.close();
        reviewTools = undefined;
        review = undefined;
        drawReview();
        resultDialog.close();
        annotations.clear();
        clearPremoves();
        premoveNotice = "";
        claiming = false;
        if (data && window.matchMedia("(max-width: 65rem)").matches) {
          cancelAnimationFrame(scrollFrame);
          scrollFrame = requestAnimationFrame(() => slot.scrollIntoView({ block: "nearest" }));
        }
      }
      lastMatch = data?.matchId;
      lastRevision = data?.revision;
      if (data) checkPremove(data);
    }
    if (["inviteRoom", "inviteClosed", "state", "reject", "error"].includes(kind)) {
      creatingInvite = false;
      leavingInvite = false;
    }
    if (kind === "inviteRoom") {
      queued = false;
      setup = false;
    }
    if (kind === "queueCancelled" || kind === "challengeDeclined") queued = false;
    if (["leave", "result", "undoState"].includes(kind)) returnToLive();
    if (kind === "leave" || kind === "result") resetting = false;
    if (kind === "result") {
      setup = false;
      starting = false;
      onlineInfo = false;
    }
    if (kind === "leave") {
      // The online server and the local Teacher worker can reuse numeric IDs.
      lastMatch = undefined;
      shownResult = undefined;
      lastResultStats = undefined;
      choosingGame = false;
      timeGroup = undefined;
      showTimeControlPrompt = false;
      reportTimePresence();
      reviewTools?.close();
      reviewTools = undefined;
      review = undefined;
      drawReview();
      resultDialog.close();
      setup = false;
      starting = false;
    }
    if (["undoState", "leave", "result", "reject", "error"].includes(kind)) {
      clearBoardInput();
      if (kind === "reject" && (session.notice === "Illegal move" || premoves.length)) playSound("illegal");
      clearPremoves();
      premoveNotice = "";
      claiming = false;
    }
    if (kind === "profile" || kind === "catalog") {
      const theme = getTheme();
      if (theme !== lastTheme) drawBoard();
      lastTheme = theme;
    }
    if (["state", "result", "leave", "reject", "error", "inviteRoom", "inviteClosed"].includes(kind)) {
      drawBoard(animateMove);
      drawPlayers();
      drawHistory();
      drawStatus();
    }
    // Preserve the native rating menu while unrelated profile or presence updates arrive.
    if (!["players", "legal", "profile", "catalog", "timePresence", "avatars"].includes(kind)) drawControls();
    if (showStartedBoard) slot.scrollIntoView({ block: "nearest" });
    if (kind === "profile") drawRatings();
    if (kind === "avatars") drawPlayers();
    if (kind === "network") { presenceSent = undefined; reportTimePresence(); }
    if (kind === "timePresence") {
      const counts = session.timePresence?.[variant] ?? {};
      for (const label of controls.querySelectorAll("[data-presence]")) {
        const key = label.dataset.presence;
        const group = timeGroups.find(([name]) => name === key);
        const count = group ? group[1].reduce((total, time) => total + (counts[time] ?? 0), 0) : counts[key] ?? 0;
        label.title = count + " online";
        label.setAttribute("aria-label", label.title);
        label.querySelector("span").textContent = count;
      }
    }
    if (kind === "result") drawResult();
  });
  reportTimePresence();
  if (coaching(match())) classifier.warm();
  const clock = setInterval(() => { if (match()?.clocks && !result()) updateClocks(); }, 16);
  drawControls();
  drawBoard();
  drawPlayers();
  drawHistory();
  drawStatus();
  content.addEventListener("result-move-stats", updateResultStats);
  const stopReviewPrep = subscribeMatchReview((stats, ply) => {
    if (stats.matchId !== match()?.matchId) return;
    updateResultStats({ detail: stats });
    if (!review?.preparation) return;
    if (ply === review.ply) {
      drawReview();
      drawBoard();
    } else if (ply === review.ply + 1) {
      bestMove.update(review.positions[review.ply], variant, review.grades[ply]?.best, review.grades[ply]?.bestEval);
    }
  });
  const savedStats = matchReviewPreparation.forResult(match()?.matchId)?.summary();
  if (savedStats) updateResultStats({ detail: savedStats });
  drawResult();
  if (coaching(match()) && lastMoveCount) void goToHistory(lastMoveCount, { sound: false });
  return () => {
    stopReviewPrep();
    notationTools?.close();
    notationTools = undefined;
    classifier.close();
    resultDialog.close();
    returnToLive();
    reviewTools?.close();
    reviewTools = undefined;
    subscription();
    evaluation.close();
    bestMove.close();
    hint.close();
    document.removeEventListener("contextmenu", cancelPremovesOnRightClick, true);
    clearBoardInput();
    drag.destroy();
    annotations.destroy();
    stopPuzzles?.();
    if (presenceSent && session.network && location.hash !== "#chess") action("timePresence", {});
    cancelAnimationFrame(scrollFrame);
    clearInterval(clock);
    content.removeEventListener("click", click);
    content.removeEventListener("result-move-stats", updateResultStats);
    content.removeEventListener("change", change);
  };
}
