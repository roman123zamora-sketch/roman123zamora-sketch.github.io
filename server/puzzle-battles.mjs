import { randomBytes, randomInt } from "node:crypto";
import { isLegalPuzzleMove, puzzleChoice } from "../game/puzzle-library.js";

const roomLifetime = 2 * 60 * 60 * 1000;
const square = /^[a-h][1-8]$/;

export function createPuzzleBattles({ readIndex, readPuzzle, verifyAlternative, now = Date.now }) {
  const rooms = new Map();
  let deck;
  function getDeck() {
    deck ??= readIndex().then(index => ["checkmate", "material"].flatMap(category =>
      index[category].map(entry => ({ ...entry, category }))).sort((a, b) => a.difficulty - b.difficulty))
      .catch(error => { deck = undefined; throw error; });
    return deck;
  }

  function player(user) {
    const { id, name } = user;
    const image = user.account?.profile?.avatar;
    const avatar = typeof image === "string" && /^[wb][PNBRQK]$/.test(image) ? image : "wP";
    return { id, name, avatar, voted: false, results: [], misses: 0, round: 0, step: 0, puzzle: null };
  }

  function expire(room) {
    if (room.state === "playing" && room.deadline && now() >= room.deadline) {
      room.state = "finished";
    }
  }

  function roomDeck(entries) {
    const deck = [...entries];
    for (let start = 0; start < deck.length;) {
      let end = start + 1;
      const band = Math.floor(deck[start].difficulty / 100);
      while (end < deck.length && Math.floor(deck[end].difficulty / 100) === band) end++;
      for (let index = end - 1; index > start; index--) {
        const other = randomInt(start, index + 1);
        [deck[index], deck[other]] = [deck[other], deck[index]];
      }
      start = end;
    }
    return deck;
  }

  async function start(room) {
    room.state = "starting";
    try { room.deck = roomDeck(await getDeck()); }
    catch (error) { room.state = "lobby"; throw error; }
    room.state = "playing";
    if (!room.settings.group) room.deadline = now() + room.settings.seconds * 1000;
  }

  async function loadRound(room, member) {
    if (room.state !== "playing" || member.eliminated || member.waiting || member.puzzle) return;
    const entry = room.deck[member.round];
    if (!entry) { member.eliminated = true; return; }
    room.loads ??= new Map();
    if (!room.loads.has(entry.id)) {
      const load = readPuzzle(entry).catch(error => { room.loads.delete(entry.id); throw error; });
      room.loads.set(entry.id, load);
      if (room.loads.size > 16) room.loads.delete(room.loads.keys().next().value);
    }
    const round = member.round;
    const puzzle = await room.loads.get(entry.id);
    if (room.state === "playing" && member.round === round && !member.puzzle) member.puzzle = puzzle;
  }

  function finishRound(room, member, solved) {
    member.results[member.round] = solved;
    if (!solved) member.misses++;
    member.eliminated = member.misses >= room.settings.fails;
    member.waiting = !member.eliminated;
    member.pointer = null;
    function advance(target) {
      target.round++;
      target.step = 0;
      target.puzzle = null;
      target.waiting = false;
    }
    const alive = [...room.players.values()].filter(item => !item.eliminated);
    if (!room.settings.group && !member.eliminated) advance(member);
    if (room.settings.group && alive.every(item => item.waiting)) alive.forEach(advance);
    if (!alive.length) room.state = "finished";
  }

  async function play(room, member, data) {
    if (room.state !== "playing" || member.eliminated || member.waiting || !member.puzzle ||
        member.checking || data.round !== member.round || data.step !== member.step) return;
    const { from, to, promotion } = data.move ?? {};
    const move = { from, to, promotion };
    const puzzle = member.puzzle;
    let step = puzzle.steps[member.step];
    if (!isLegalPuzzleMove(step, move)) return;
    let accepted = puzzleChoice(step, move);
    if (!accepted && puzzle.exactSolutions) {
      if (Object.values(step.rejected ?? {}).some(candidate => candidate.from === from && candidate.to === to &&
          (candidate.promotion ?? null) === (promotion ?? null))) {
        finishRound(room, member, false);
        return;
      }
      if (puzzle.category !== "material") {
        member.notice = "That move could not be verified. Try a different line.";
        return;
      }
    }
    if (!accepted) {
      member.checking = true;
      let proof;
      try {
        proof = await verifyAlternative({
          origin: puzzle.exactSolutions ? puzzle.origin : undefined,
          history: puzzle.origin.history, prefix: puzzle.line.slice(0, member.step * 2),
          remaining: puzzle.steps.length - member.step, category: puzzle.category, gain: puzzle.gain, move
        });
      } finally { member.checking = false; }
      expire(room);
      if (room.state !== "playing" || member.puzzle !== puzzle || data.round !== member.round || data.step !== member.step) return;
      if (proof?.status === "wrong") { finishRound(room, member, false); return; }
      if (proof?.status !== "verified") { member.notice = "That move could not be verified. Try a different line."; return; }
      accepted = proof.branch;
    }
    if (accepted.steps) {
      member.puzzle = { ...puzzle, steps: [...puzzle.steps.slice(0, member.step), ...accepted.steps],
        line: [...puzzle.line.slice(0, member.step * 2), ...accepted.line] };
      step = accepted.steps[0];
    }
    member.notice = "";
    member.pointer = null;
    member.step++;
    if (member.step === member.puzzle.steps.length) finishRound(room, member, true);
  }

  function sanitizePointer(pointer) {
    if (!pointer || !Number.isFinite(pointer.x) || !Number.isFinite(pointer.y) ||
        Math.min(pointer.x, pointer.y) < 0 || Math.max(pointer.x, pointer.y) > 1) return null;
    return { x: pointer.x, y: pointer.y, pressed: pointer.pressed === true,
      from: square.test(pointer.from) ? pointer.from : undefined };
  }

  function snapshot(room, member, viewed) {
    let viewing = member;
    if ((member.waiting || member.eliminated) && room.state === "playing") {
      const target = room.players.get(viewed);
      if (target && !target.waiting && !target.eliminated && target.puzzle) viewing = target;
    }
    const p = viewing.puzzle;
    const position = viewing.step ? p?.steps[viewing.step - 1]?.position : p?.origin;
    const players = [...room.players.values()].map(item => ({
      id: item.id, name: item.name, avatar: item.avatar, voted: item.voted, eliminated: Boolean(item.eliminated),
      waiting: Boolean(item.waiting), results: item.results
    }));
    const scores = players.map(item => ({ id: item.id, solved: item.results.filter(Boolean).length,
      reached: item.results.length - 1, lastSolved: item.results.lastIndexOf(true) }));
    const sort = room.deadline
      ? (a, b) => b.solved - a.solved || b.lastSolved - a.lastSolved
      : (a, b) => b.reached - a.reached || b.lastSolved - a.lastSolved;
    scores.sort(sort);
    return {
      code: room.code, state: room.state, settings: room.settings, deadline: room.deadline, now: now(),
      players, winner: room.state === "finished" ? scores.filter(score => !sort(scores[0], score)).map(score => score.id) : [],
      self: member.id, viewing: viewing.id, round: viewing.round, step: viewing.step,
      notice: member.notice, board: position && { board: position.board, turn: position.turn, status: position.status, lastMove: position.lastMove },
      category: p?.category, difficulty: p?.difficulty, side: p?.side,
      legal: viewing === member && room.state === "playing" && !member.waiting && !member.eliminated ? p?.steps[member.step]?.legal : undefined,
      pointer: viewing !== member ? viewing.pointer : undefined,
      annotations: viewing !== member ? viewing.annotations : undefined
    };
  }

  return async function battle(user, data) {
    const time = now();
    for (const [code, candidate] of rooms) if (time - candidate.created > roomLifetime) rooms.delete(code);
    let room = rooms.get(data?.code);
    if (data?.command === "create") {
      const { seats, fails, seconds, group } = data.settings ?? {};
      if (!Number.isInteger(seats) || seats < 2 || seats > 6 || !Number.isInteger(fails) || fails < 1 || fails > 20 ||
          !Number.isInteger(seconds) || seconds < 30 || seconds > 600 || seconds % 30 !== 0 || typeof group !== "boolean") {
        return { error: "Choose valid battle settings." };
      }
      if (rooms.size >= 400 || [...rooms.values()].some(candidate => candidate.owner === user.id && candidate.state !== "finished")) {
        return { error: "Finish or leave your current battle first." };
      }
      const code = randomBytes(9).toString("hex");
      room = { code, owner: user.id, created: time, state: "lobby", settings: { seats, fails, seconds, group },
        players: new Map([[user.id, player(user)]]) };
      rooms.set(code, room);
    }
    if (!room) return { error: "This battle link has expired." };
    let member = room.players.get(user.id);
    if (!member) {
      if (data.command !== "join" || room.state !== "lobby" || room.players.size >= room.settings.seats) {
        return { error: "This battle has already started or is full." };
      }
      member = player(user);
      room.players.set(user.id, member);
      for (const item of room.players.values()) item.voted = false;
      if (room.players.size === room.settings.seats) await start(room);
    }
    expire(room);
    if (data.command === "leave") {
      if (room.state === "lobby") {
        room.players.delete(user.id);
        if (room.owner === user.id) rooms.delete(room.code);
      } else if (room.state === "playing" && !member.eliminated) {
        member.misses = room.settings.fails - 1;
        finishRound(room, member, false);
      }
      return {};
    }
    if (data.command === "vote" && room.state === "lobby") {
      member.voted = true;
      if (room.players.size >= 2 && [...room.players.values()].every(item => item.voted)) await start(room);
    }
    if (data.command === "move") await play(room, member, data);
    if (data.command === "poll" && room.state === "playing" && !member.waiting && !member.eliminated &&
        data.round === member.round && data.step === member.step) {
      member.pointer = sanitizePointer(data.pointer);
      if (member.pointer?.from && !Object.values(member.puzzle?.steps[member.step]?.legal ?? {}).some(move => move.from === member.pointer.from)) {
        delete member.pointer.from;
      }
      const { arrows, marks } = data.annotations ?? {};
      member.annotations = {
        marks: Array.isArray(marks) ? marks.slice(0, 64).filter(item => typeof item === "string" && square.test(item)) : [],
        arrows: Array.isArray(arrows) ? arrows.slice(0, 32).filter(route =>
          Array.isArray(route) && route.length >= 2 && route.length <= 3 && route.every(item => typeof item === "string" && square.test(item))) : []
      };
    }
    await loadRound(room, member);
    if ([...room.players.values()].every(item => item.eliminated)) room.state = "finished";
    return snapshot(room, member, data.viewed);
  };
}
