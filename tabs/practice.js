import { bindBoardDrag } from "../game/board-drag.js";
import { createPositionTools } from "../game/position-tools.js";
import { playSound, session } from "../game/session.js";
import { hasLiveCoaching } from "../game/winning-odds.js";
import { renderMatch } from "../ui/match-view.js";
import { dismissExercise, firstAttempts, onPracticeChange, practiceData, recordPracticeActivity, restartPendingReview, resumeReview, reviewOdds, reviewPending, saveFirstAttempt, skills, syncPractice } from "../game/practice.js";
import { getTheme } from "../ui/board-themes.js";
import { board } from "../ui/chessboard.js";
import { showPromotionChoices } from "../ui/chess-pieces.js";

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
  const returnToResult = source === "result" || source === "guided-result";
  const back = () => {
    location.hash = source === "guided-result" ? "#practice/guided/result" : returnToResult ? "#chess/result" : "#practice";
  };
  const [title, goal] = skills[exercise.skill];
  const goalSkill = exercise.goalSkill ?? exercise.skill;
  content.innerHTML = `<section class="panel practice-exercise">
    <div><h1>${title}</h1><p>${goal}</p><p class="practice-feedback" role="status"></p>
    <div class="action-row"></div></div><div class="board-slot"></div></section>
    <dialog class="promotion-dialog" aria-label="Promote pawn"><form method="dialog">
    <div class="action-row"><button value="Q">Queen</button><button value="R">Rook</button>
    <button value="B">Bishop</button><button value="N">Knight</button><button value="">Cancel</button></div></form></dialog>`;
  const messages = content.querySelector(".practice-feedback");
  const actions = content.querySelector(".action-row");
  const slot = content.querySelector(".board-slot");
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
    const frame = board(getTheme(), false, false, {
      frame: slot.firstElementChild, state, side: exercise.state.turn, selected,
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
      const answer = await tools.run("practiceMove", { state: exercise.state, move, skill: goalSkill });
      if (closed) return;
      if (!answer || (goalSkill !== "mate" && !answer.report)) throw new Error("Move verification unavailable");
      const report = answer.report;
      const odds = report && reviewOdds(report, exercise.context);
      const material = goalSkill === "tactics" ? report?.playedTacticGain : report?.playedGain;
      if (goalSkill !== "mate" && (!odds?.best || !odds.played || !Number.isFinite(material))) {
        throw new Error("Incomplete move verification");
      }
      const pass = goalSkill === "mate" ? answer.state.status === "checkmate" :
        odds.loss <= .04 &&
        (["loose", "tactics"].includes(goalSkill) ? material >= Math.max(170, (exercise.gain ?? 200) - 70) : material >= -150);
      if (activityForGoal().some(entry => entry.kind === "reveal")) {
        recordPracticeActivity(exercise.id, "retry", exercise.goal);
      } else {
        const first = await saveFirstAttempt(exercise, pass ? "solved" : "missed",
          assisted || activityForGoal().some(entry => entry.kind === "hint"));
        if (!first) recordPracticeActivity(exercise.id, "retry", exercise.goal);
      }
      if (closed) return;
      tries++;
      finished = true;
      state = answer.state;
      playSound(pass ? "solved" : "wrong");
      messages.textContent = pass ? `Solved on try ${tries}.` :
        report?.reply ? `That line falls short. Consider the reply ${moveLabel(report.reply)}.` :
          goalSkill === "mate" ? "That move gives the king a way out or leaves it out of check." :
            "That move falls short of the material goal.";
      if (!pass) {
        showReply(report?.reply, answer.replyState);
        tryAgain = button("Try again", reset);
        actions.prepend(tryAgain);
      }
    } catch {
      if (!closed) messages.textContent = "That move couldn’t be checked or saved. You can try again.";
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
    messages.textContent = "Try a different move.";
    draw();
  }
  dialog.addEventListener("close", () => {
    const move = promotion?.find(choice => choice.promotion === dialog.returnValue);
    promotion = undefined;
    if (move) tryMove(move);
  });
  actions.append(
    button("Hint", () => {
      if (busy || finished) return;
      assisted = true;
      recordPracticeActivity(exercise.id, "hint", exercise.goal);
      const firstHint = {
        safety: "Check what the opponent could capture immediately.",
        loose: "Look for an enemy piece that can be taken safely.",
        mate: "Look for a check and count the king’s escape squares."
      };
      messages.textContent = ++hints === 1 ? firstHint[goalSkill] ?? goal :
        `Consider the piece on ${exercise.best.from}${exercise.threat ? " and the threat on " + exercise.threat : ""}.`;
    }),
    button("Show solution", async () => {
      if (busy || (finished && !tryAgain)) return;
      busy = true;
      try {
        const answer = await tools.run("practiceMove", {
          state: exercise.state, move: exercise.best, reply: exercise.bestReply, follow: exercise.bestFollow, demonstrate: true
        });
        if (closed || !answer) return;
        state = answer.state;
        finished = true;
        tryAgain?.remove();
        tryAgain = undefined;
        messages.textContent = `Solution: ${moveLabel(exercise.best)}.`;
        showReply(exercise.bestReply, answer.replyState, exercise.bestFollow, answer.followState);
        recordPracticeActivity(exercise.id, "reveal", exercise.goal);
      } catch {
        if (!closed) messages.textContent = "The solution couldn’t be loaded.";
      } finally {
        busy = false;
        if (!closed) draw();
      }
    }),
    button("Skip", () => { dismissExercise(exercise.id); back(); }),
    button(returnToResult ? "Back to game result" : "Back to Practice", back)
  );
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
    messages.textContent = "";
    draw();
  }).catch(() => { if (!closed) messages.textContent = "This position couldn’t be loaded."; });
  return () => { closed = true; drag.destroy(); tools.close(); };
}

export default function practice(content) {
  const [, id, source] = location.hash.slice(1).split("/");
  if (id === "guided") return renderMatch(content, { title: "Guided Practice", fourPlayer: false, guided: true });
  const synced = syncPractice({ pull: true });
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
    <div class="practice-grid"><section class="inset"><h2>Retry a mistake</h2><div class="practice-list"></div></section>
    <section class="inset"><h2>Guided bot game</h2><p>Play untimed with an evaluation bar, hints, and optional retries.</p><a href="#practice/guided">${hasLiveCoaching(session.match) && !session.result ? "Resume guided game" : "Choose a bot"}</a></section>
    <section class="inset"><h2>Your progress</h2><div class="practice-progress"></div><p class="help practice-save"></p></section></div></section>`;
  const list = content.querySelector(".practice-list");
  const progress = content.querySelector(".practice-progress");
  let generation = 0;
  const openCategories = new Map();
  async function render() {
    const current = ++generation;
    content.querySelector(".practice-save").textContent = practiceData().pending?.length ?
      "Saved in this browser. Account sync is pending." : "Guest progress stays in this browser. Signed-in progress syncs to your account.";
    const attempts = await firstAttempts().catch(() => null);
    if (current !== generation) return;
    const tried = new Set(attempts?.map(attempt => attempt.goal));
    const reviewed = new Set(practiceData().activity?.filter(entry => entry.kind === "reveal").map(entry => entry.goal ?? entry.id));
    const attempted = item => tried.has(item.goal) || reviewed.has(item.goal) || reviewed.has(item.id);
    const exercises = getExercises();
    const ordered = [...exercises.filter(item => !attempted(item)), ...exercises.filter(item => attempted(item))];
    const latest = Object.entries(practiceData().reviews ?? {}).sort((a, b) => b[1].date - a[1].date)[0];
    list.replaceChildren();
    const note = document.createElement("p");
    note.textContent = reviewPending(latest?.[1].status) ? "Finding a position to practice…" :
      latest?.[1].status === "failed" ? "Game review couldn’t finish." :
      latest?.[1].status === "empty" ? "No practice position found in this game." :
      !ordered.length ? "Play a bot game to get positions you can practice afterward." : "";
    if (note.textContent) list.append(note);
    if (latest?.[1].status === "failed") list.append(button("Retry review", () => resumeReview(latest[0])));
    if (!latest) {
      const link = document.createElement("a"); link.href = "#chess/play"; link.textContent = "Play a bot game"; list.append(link);
    }
    for (const [skill, [title]] of Object.entries(skills)) {
      const matches = ordered.filter(item => item.skill === skill);
      const section = document.createElement("details");
      section.className = "practice-category";
      section.open = openCategories.get(skill) ?? (matches.length > 0 && ordered[0]?.skill === skill);
      section.addEventListener("toggle", () => openCategories.set(skill, section.open));
      const summary = document.createElement("summary");
      summary.textContent = `${title} · ${matches.length}`;
      section.append(summary);
      if (!matches.length) {
        const empty = document.createElement("p");
        empty.className = "help";
        empty.textContent = "Eligible positions appear after bot games.";
        section.append(empty);
      }
      for (const item of matches) {
        const row = document.createElement("div");
        const text = document.createElement("p");
        text.textContent = `Move ${Math.floor(item.ply / 2) + 1} against Exalted Bot ${item.level}`;
        const link = document.createElement("a");
        link.href = "#practice/" + encodeURIComponent(item.id);
        link.textContent = attempted(item) ? "Practice again" : "Try the position";
        row.append(text, link, button("Dismiss", () => dismissExercise(item.id)));
        section.append(row);
      }
      list.append(section);
    }
    progress.replaceChildren();
    const activityCount = practiceData().activity?.filter(entry => entry.kind === "retry" && Date.now() - entry.date < 604800000).length;
    if (activityCount) {
      const summary = document.createElement("p");
      summary.textContent = `You retried ${activityCount} positions this week.`;
      progress.append(summary);
    }
    if (!attempts) { progress.textContent = "Progress couldn’t be loaded."; return; }
    for (const [skill, [title]] of Object.entries(skills)) {
      const label = document.createElement("h3"); label.textContent = title;
      const entries = attempts.filter(attempt => attempt.skill === skill).sort((a, b) => b.date - a.date);
      const recent = entries.slice(0, 10);
      const accuracy = rows => rows.filter(attempt => attempt.outcome === "solved" && !attempt.assisted).length;
      const description = document.createElement("p");
      description.textContent = recent.length ? `${accuracy(recent)} of ${recent.length} new positions solved on the first try without hints. ` +
        (entries.length >= 20 ? `Previous 10: ${accuracy(entries.slice(10, 20))} solved.` : "Building a baseline.") : "No first attempts yet.";
      progress.append(label, description);
      const example = ordered.find(item => item.skill === skill);
      if (example) {
        const link = document.createElement("a");
        link.href = "#practice/" + encodeURIComponent(example.id);
        link.textContent = "Practice this skill";
        progress.append(link);
      }
    }
  }
  const unsubscribe = onPracticeChange(render);
  restartPendingReview();
  render();
  return () => { generation++; unsubscribe(); };
}
