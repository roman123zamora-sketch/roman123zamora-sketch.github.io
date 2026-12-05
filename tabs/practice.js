import renderTools from "./tools.js";
import { addBoardFlip } from "../ui/board-controls.js";
import { bindBoardDrag } from "../game/board-drag.js";
import { createPositionTools } from "../game/position-tools.js";
import { playSound, session, subscribe } from "../game/session.js";
import { hasLiveCoaching } from "../game/winning-odds.js";
import { renderMatch } from "../ui/match-view.js";
import { dismissExercise, firstAttempts, onPracticeChange, practiceCategory, practiceData, recordPracticeActivity, restartPendingReview, resumeReview, reviewSavedGame, reviewOdds, reviewPending, saveFirstAttempt, skills, syncPractice } from "../game/practice.js";
import { getTheme } from "../ui/board-themes.js";
import { board } from "../ui/chessboard.js";
import { createChessPiece, showPromotionChoices } from "../ui/chess-pieces.js";

function button(label, act) {
  const element = document.createElement("button");
  element.textContent = label;
  element.type = "button";
  element.addEventListener("click", act);
  return element;
}
const getExercises = () => Object.values(practiceData().reviews ?? {}).flatMap(entry => entry.exercises ?? [])
  .filter(exercise => !practiceData().dismissed?.[exercise.id]).sort((a, b) => b.date - a.date);
const moveLabel = move => move.from + " → " + move.to + (move.promotion ? " = " + move.promotion : "");

function exerciseBoard(content, exercise, source) {
  const returnToResult = source === "result" || source === "guided-result" || source === "challenge-result";
  const back = () => {
    location.hash = source === "challenge-result" ? "#practice/challenge/result" : source === "guided-result" ? "#practice/guided/result" : returnToResult ? "#chess/result" : "#practice";
  };
  const [title, defaultGoal] = skills[practiceCategory(exercise.skill)] ?? skills.planning;
  const goal = exercise.avoid ? "Find a move that prevents the opponent from winning material." : defaultGoal;
  const goalSkill = exercise.goalSkill ?? exercise.skill;
  content.innerHTML = `<section class="practice-exercise board-layout">
    <div class="panel practice-context"><a class="practice-back" href="#practice">${returnToResult ? "Back to game result" : "Back to Practice"}</a><h1>${title}</h1><p>${goal}</p></div>
    <div class="board-stage"><div class="board-slot"></div></div>
    <div class="panel practice-response"><div class="retry-match" hidden></div><h2>Try a move</h2><p class="practice-feedback" role="status"></p><div class="action-row"></div></div></section>
    <dialog class="promotion-dialog" aria-label="Promote pawn"><form method="dialog">
    <div class="action-row"><button value="Q">Queen</button><button value="R">Rook</button>
    <button value="B">Bishop</button><button value="N">Knight</button><button value="">Cancel</button></div></form></dialog>`;
  content.querySelector(".practice-back").addEventListener("click", event => {
    event.preventDefault();
    back();
  });
  if (exercise.match) {
    const panel = content.querySelector(".retry-match");
    panel.hidden = false;
    const heading = document.createElement("h2");
    heading.textContent = "Original game";
    const details = document.createElement("p");
    const date = exercise.match.startedAt && new Date(exercise.match.startedAt * 1000);
    details.textContent = [
      exercise.match.mode === "bot" ? "Bot game" : exercise.match.mode === "guidedOnline" ? "Guided Challenge" : "Player game",
      date && Number.isFinite(+date) ? date.toLocaleDateString() : "",
      "Move " + (Math.floor(exercise.ply / 2) + 1)
    ].filter(Boolean).join(" · ");
    const values = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
    const counts = { w: 0, b: 0 };
    for (const piece of Object.values(exercise.state.board)) counts[piece[0]] += values[piece[1]] ?? 0;
    const players = document.createElement("ul");
    for (const side of ["w", "b"]) {
      const color = side === "w" ? "White" : "Black";
      const other = side === "w" ? "b" : "w";
      const row = document.createElement("li");
      const name = document.createElement("strong");
      const lead = counts[side] - counts[other];
      name.textContent = [color, exercise.match.players?.[side], lead > 0 ? "+" + lead : ""].filter(Boolean).join(" · ");
      const captures = document.createElement("span");
      captures.className = "captures";
      captures.setAttribute("aria-label", "Captured pieces");
      for (const piece of exercise.match.captures ?? []) {
        if (piece[0] === other && Object.hasOwn(values, piece[1])) {
          captures.append(createChessPiece(piece[1], other === "w" ? "white" : "black"));
        }
      }
      row.append(name, captures);
      players.append(row);
    }
    panel.append(heading, details, players);
  }
  const messages = content.querySelector(".practice-feedback");
  const actions = content.querySelector(".action-row");
  const slot = content.querySelector(".board-slot");
  const boardSide = addBoardFlip(slot, draw);
  const dialog = content.querySelector("dialog");
  const tools = createPositionTools();
  let state = exercise.state;
  let legal = [];
  let selected;
  let promotion;
  let busy = true;
  messages.textContent = "Loading the position…";
  let finished = false;
  let closed = false;
  const activityForGoal = () => (practiceData().activity ?? [])
    .filter(entry => entry.goal === exercise.goal || entry.id === exercise.id);
  let assisted = activityForGoal().some(entry => entry.kind === "hint");
  let hints = 0;
  let tries = 0;
  let hintButton;
  let solutionButton;
  let replyButton;
  let tryAgain;

  function showReply(reply, nextState, follow, followState) {
    replyButton?.remove();
    if (!reply || !nextState) return;
    replyButton = button("Play the reply", () => {
      state = nextState;
      messages.textContent = `Opponent’s reply: ${moveLabel(reply)}.`;
      replyButton.remove();
      replyButton = undefined;
      if (follow && followState) {
        replyButton = button("Play the follow-up", () => {
          state = followState;
          messages.textContent = `Follow-up: ${moveLabel(follow)}.`;
          replyButton.remove();
          replyButton = undefined;
          draw();
        });
        actions.prepend(replyButton);
      }
      draw();
    });
    actions.prepend(replyButton);
  }

  function draw() {
    const canMove = !busy && !finished;
    hintButton.disabled = !canMove;
    solutionButton.disabled = busy || (finished && !tryAgain);
    slot.setAttribute("aria-busy", String(busy));
    const frame = board(getTheme(), false, {
      frame: slot.firstElementChild, state, side: boardSide(exercise.state.turn), selected,
      targets: selected ? legal.filter(move => move.from === selected)
        .map(move => ({ ...move, capture: Boolean(state.board[move.to]) || move.special === "enpassant" })) : [],
      select: canMove ? select : undefined,
      canDrag: square => canMove && legal.some(move => move.from === square)
    });
    if (frame !== slot.firstElementChild) slot.replaceChildren(frame);
  }

  async function tryMove(move) {
    busy = true;
    selected = undefined;
    messages.textContent = "Checking the move…";
    draw();
    try {
      const answer = await tools.run("practiceMove", { state: exercise.state, move, skill: goalSkill, practice: exercise.verified });
      if (closed) return;
      if (!answer) throw new Error("Move verification unavailable");
      const verified = exercise.alternatives?.some(option =>
        option.from === move.from && option.to === move.to && option.promotion === move.promotion);
      const report = answer.report;
      const opponentReply = report?.mateReply ?? report?.materialError?.reply ?? report?.reply;
      const odds = report && reviewOdds(report, exercise.context);
      const material = goalSkill === "tactics" ? report?.playedTacticGain : report?.playedGain;
      if (goalSkill !== "mate" && goalSkill !== "review" && !verified && (!odds?.best || !odds.played || !Number.isFinite(material))) {
        throw new Error("Incomplete move verification");
      }
      const gainFloor = exercise.verified ? 75 : 170;
      const lossFloor = exercise.verified ? Math.min(0, (exercise.gain ?? 0) - 75) : -150;
      const keepsResult = odds?.played && (exercise.scores?.best?.kind === "draw" ? odds.played.expected >= .49 :
        exercise.scores?.best?.kind !== "mate" || report.playedScore?.kind === "mate" && report.playedScore.side === exercise.state.turn);
      const reviewPass = verified || !report?.avoidableMate && !report?.materialError && !report?.provisional &&
        (exercise.avoidableMate ? report?.depth >= 2 : report?.depth >= 2 && keepsResult && odds.loss < .05);
      const pass = goalSkill === "review" ? reviewPass : goalSkill === "mate" ? answer.state.status === "checkmate" :
        verified || (odds.loss <= .04 && !report.avoid &&
        (["loose", "tactics"].includes(goalSkill) ? material >= Math.max(gainFloor, (exercise.gain ?? 200) - 70) : material >= lossFloor));
      let saved = true;
      try {
        if (activityForGoal().some(entry => entry.kind === "reveal")) {
          recordPracticeActivity(exercise.id, "retry", exercise.goal);
        } else {
          const first = await saveFirstAttempt(exercise, pass ? "solved" : "missed",
            assisted || activityForGoal().some(entry => entry.kind === "hint"));
          if (!first) recordPracticeActivity(exercise.id, "retry", exercise.goal);
        }
      } catch { saved = false; }
      if (closed) return;
      tries++;
      finished = true;
      state = answer.state;
      playSound(pass ? "solved" : "wrong");
      messages.textContent = pass ? `Solved on try ${tries}.` :
        opponentReply ? `That line falls short. Consider the reply ${moveLabel(opponentReply)}.` :
          goalSkill === "mate" ? "That move gives the king a way out or leaves it out of check." :
            "That move does not solve the position.";
      if (exercise.explanation) messages.textContent += " " + exercise.explanation;
      if (!saved) messages.textContent += " This attempt couldn’t be saved.";
      if (pass) {
        if (goalSkill === "tactics") showReply(report?.reply, answer.replyState, report?.playedTacticFollow, answer.followState);
        tryAgain = button("Replay position", reset);
        actions.prepend(tryAgain);
      } else {
        showReply(opponentReply, answer.replyState);
        tryAgain = button("Try again", reset);
        actions.prepend(tryAgain);
      }
    } catch {
      if (!closed) messages.textContent = "That move couldn’t be checked. You can try again.";
    } finally {
      busy = false;
      if (!closed) draw();
    }
  }

  function drop(from, to) {
    if (busy || finished) return false;
    const choices = legal.filter(move => move.from === from && move.to === to);
    if (!choices.length) return false;
    if (choices[0].promotion) {
      promotion = choices;
      showPromotionChoices(dialog, exercise.state.turn);
    } else tryMove(choices[0]);
    return true;
  }
  function select(square) {
    if (selected && drop(selected, square)) return;
    selected = legal.some(move => move.from === square) && selected !== square ? square : undefined;
    draw();
  }
  function reset() {
    tryAgain?.remove();
    tryAgain = undefined;
    replyButton?.remove();
    replyButton = undefined;
    state = exercise.state;
    finished = false;
    selected = undefined;
    messages.textContent = `${exercise.state.turn === "w" ? "White" : "Black"} to move.`;
    draw();
    hintButton.focus({ preventScroll: true });
  }
  dialog.addEventListener("close", () => {
    const move = promotion?.find(choice => choice.promotion === dialog.returnValue);
    promotion = undefined;
    if (move) tryMove(move);
  });
  hintButton = button("Hint", () => {
    if (busy || finished) return;
    assisted = true;
    recordPracticeActivity(exercise.id, "hint", exercise.goal);
    const firstHint = {
      safety: "Check what the opponent could capture immediately.",
      loose: "Look for an enemy piece that can be taken safely.",
      mate: "Look for a check and count the king’s escape squares.",
      tactics: "Look at checks and captures, then look one move past the reply.",
      defense: "Look for a safe king move, a capture of the attacker, or a block."
    };
    messages.textContent = ++hints === 1 ? firstHint[goalSkill] ?? goal :
      `Consider the piece on ${exercise.best.from}${exercise.threat ? " and the threat on " + exercise.threat : ""}.`;
  });
  solutionButton = button("Show solution", async () => {
    if (busy || (finished && !tryAgain)) return;
    busy = true;
    draw();
    try {
      const answer = await tools.run("practiceMove", {
        state: exercise.state, move: exercise.best, reply: exercise.bestReply, follow: exercise.bestFollow, demonstrate: true
      });
      if (closed) return;
      if (!answer) throw new Error("Solution unavailable");
      state = answer.state;
      finished = true;
      tryAgain?.remove();
      tryAgain = button("Replay position", reset);
      actions.prepend(tryAgain);
      messages.textContent = `Solution: ${moveLabel(exercise.best)}.${exercise.explanation ? " " + exercise.explanation : ""}`;
      showReply(exercise.bestReply, answer.replyState, exercise.bestFollow, answer.followState);
      recordPracticeActivity(exercise.id, "reveal", exercise.goal);
    } catch {
      if (!closed) messages.textContent = "The solution couldn’t be loaded.";
    } finally {
      busy = false;
      if (!closed) draw();
    }
  });
  actions.append(hintButton, solutionButton);
  dialog.returnValue = "";
  const drag = bindBoardDrag(slot, {
    begin(from) { selected = from; return true; },
    end() { draw(); },
    drop
  });
  draw();
  tools.run("practicePosition", { state: exercise.state }).then(moves => {
    if (closed) return;
    legal = Object.values(moves);
    busy = false;
    messages.textContent = `${exercise.state.turn === "w" ? "White" : "Black"} to move.`;
    draw();
  }).catch(() => { if (!closed) messages.textContent = "This position couldn’t be loaded."; });
  return () => { closed = true; drag.destroy(); tools.close(); };
}

export default function practice(content) {
  const [, id, source] = location.hash.slice(1).split("/");
  if (id === "self") return renderTools(content, { self: true, guided: true });
  if (id === "challenge") return renderMatch(content, { title: "Guided Challenge", guidedChallenge: true });
  if (id === "guided") return renderMatch(content, { title: "Guided Practice", guided: true });
  const synced = syncPractice({ pull: true });
  if (!id) void synced.then(() => {
    for (const record of Object.values(session.profile?.history ?? {}).slice(0, 20)) {
      reviewSavedGame(record, session.account?.username);
    }
  });
  if (id) {
    const find = () => getExercises().find(item => encodeURIComponent(item.id) === id);
    const exercise = find();
    if (exercise) return exerciseBoard(content, exercise, source);
    content.innerHTML = '<section class="panel"><p role="status">Looking for this position…</p><a href="#practice">Back to Practice</a></section>';
    let cleanup;
    let disposed = false;
    synced.then(() => {
      if (disposed) return;
      const cached = find();
      if (cached) cleanup = exerciseBoard(content, cached, source);
      else content.querySelector("[role=status]").textContent = "Position unavailable.";
    });
    return () => { disposed = true; cleanup?.(); };
  }
  content.innerHTML = `<section class="panel practice-home"><h1>Practice</h1>
    <section class="inset practice-guided">
      <div><h2>Guided bot game</h2><p>Play an untimed game against a bot with an evaluation bar and move grades.</p></div>
      <a class="practice-cta" href="#practice/guided"></a>
    </section>
    <section class="inset practice-guided">
      <div><h2>Guided Play Yourself</h2><p>Play both sides in a timed game that flips the board after each move. Toggle the evaluation bar and move grades anytime.</p></div>
      <a class="practice-cta" href="#practice/self">Play Yourself</a>
    </section>
    <section class="inset practice-guided practice-challenge">
      <div><h2>Guided Challenge</h2><p>Invite a friend to an untimed game with move grades and a shared evaluation bar.</p></div>
      <a class="practice-cta" href="#practice/challenge">${session.match?.mode === "guidedOnline" && !session.result ? "Return to challenge" : "Invite a friend"}</a>
    </section>
    <section class="practice-retries" aria-labelledby="retry-heading"><h2 id="retry-heading">Retry a mistake</h2>
      <div class="practice-notice" role="status"></div><div class="practice-list"></div></section></section>`;
  const list = content.querySelector(".practice-list");
  const notice = content.querySelector(".practice-notice");
  const guidedLink = content.querySelector('.practice-cta[href="#practice/guided"]');
  const categories = new Map();
  const rows = new Map();
  let generation = 0;
  for (const [skill, [title, description]] of Object.entries(skills)) {
    const section = document.createElement("details");
    section.className = "practice-category";
    section.innerHTML = `<summary><span>${title}</span><span class="practice-count"></span></summary>
      <p class="help">${description}</p><p class="practice-empty help">No positions yet.</p><div class="practice-items"></div>`;
    list.append(section);
    categories.set(skill, section);
  }

  function drawGuidedLink() {
    guidedLink.textContent = hasLiveCoaching(session.match) && !session.result ? "Resume guided game" : "Choose a bot";
  }

  async function render() {
    const current = ++generation;
    drawGuidedLink();
    const attempts = await firstAttempts().catch(() => []);
    if (current !== generation) return;
    const tried = new Set(attempts.map(attempt => attempt.goal));
    const reviewed = new Set(practiceData().activity?.filter(entry => entry.kind === "reveal").map(entry => entry.goal ?? entry.id));
    const attempted = item => tried.has(item.goal) || reviewed.has(item.goal) || reviewed.has(item.id);
    const exercises = getExercises();
    const ordered = [...exercises.filter(item => !attempted(item)), ...exercises.filter(attempted)];
    const latest = Object.entries(practiceData().reviews ?? {}).sort((a, b) => b[1].date - a[1].date)[0];
    const message = reviewPending(latest?.[1].status) ? "Analyzing your game…" :
      latest?.[1].status === "failed" ? "Your last game couldn’t be reviewed." :
      latest?.[1].status === "empty" ? "No retry positions from your last game." :
      !ordered.length ? "Finish a game against a bot or another player to find positions to retry here." : "";
    const noticeKey = latest?.[1].status === "failed" ? latest[0] : message;
    if (notice.dataset.message !== noticeKey) {
      notice.dataset.message = noticeKey;
      notice.textContent = message;
      if (latest?.[1].status === "failed") notice.append(button("Retry review", () => resumeReview(latest[0])));
    }
    for (const [skill, section] of categories) {
      const matches = ordered.filter(item => practiceCategory(item.skill) === skill);
      section.querySelector(".practice-count").textContent = String(matches.length);
      section.querySelector(".practice-empty").hidden = matches.length > 0;
      const container = section.querySelector(".practice-items");
      if (!list.dataset.loaded && matches.length && practiceCategory(ordered[0]?.skill) === skill) section.open = true;
      matches.forEach((item, index) => {
        let row = rows.get(item.id);
        if (!row) {
          row = document.createElement("div");
          row.className = "practice-item";
          const link = document.createElement("a");
          link.href = "#practice/" + encodeURIComponent(item.id);
          const label = document.createElement("strong");
          const detail = document.createElement("span");
          detail.textContent = [`Move ${Math.floor(item.ply / 2) + 1}`,
            item.state.turn === "w" ? "White" : "Black", `Exalted Bot ${item.level}`, item.motif,
            ...(item.labels ?? []).filter(label => label !== item.skill).map(label => skills[label]?.[0] ?? label)].filter(Boolean).join(" · ");
          link.append(label, detail);
          const dismiss = button("Dismiss", () => {
            dismissExercise(item.id);
            section.querySelector("summary").focus();
          });
          dismiss.setAttribute("aria-label", `Dismiss ${detail.textContent}`);
          row.append(link, dismiss);
          rows.set(item.id, row);
        }
        row.querySelector("strong").textContent = attempted(item) ? "Practice again" : "Try the position";
        if (container.children[index] !== row) container.insertBefore(row, container.children[index] ?? null);
      });
      while (container.children.length > matches.length) container.lastElementChild.remove();
    }
    for (const id of rows.keys()) if (!exercises.some(item => item.id === id)) rows.delete(id);
    if (ordered.length) list.dataset.loaded = "true";
  }
  const unsubscribe = onPracticeChange(render);
  const stop = subscribe(kind => { if (["state", "result", "leave"].includes(kind)) drawGuidedLink(); });
  restartPendingReview();
  render();
  return () => { generation++; unsubscribe(); stop(); };
}
