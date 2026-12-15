import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { resolve } from "node:path";
import { once } from "node:events";
import { createGzip } from "node:zlib";
import { createRuntime } from "../game/luau-runtime.js";
import { adaptiveBands, adaptiveLabel } from "../game/puzzle-modes.js";
import { movementLessons, movementTargets } from "../game/piece-movement.js";
import { movementExerciseId } from "../tabs/learn-movement.js";
import { basicLevels, lessonResult, moveOptions } from "../tabs/basic-lessons.js";
import { learnPractice } from "../tabs/practice-lessons.js";
import { buildOpeningTree, moveKey } from "../tabs/opening-tree.js";

const output = resolve(process.argv[2] ?? "/tmp/exalted-catalog-audit");
const nodes = Number(process.argv[3] ?? 2500);
const scope = process.argv[4] ?? "all";
if (!["all", "puzzles", "learn"].includes(scope)) throw new Error("Scope must be all, puzzles, or learn.");
if (!Number.isSafeInteger(nodes) || nodes < 1) throw new Error("Provide a positive node budget.");
const read = path => readFile(new URL(path, import.meta.url), "utf8");
const load = async path => JSON.parse(await read(path));
const readGame = path => read("../game/" + path);
const index = await load("../assets/puzzles/index.json");
function rotatingRuntime(options) {
  let runtime;
  let requests = 0;
  return {
    async run(op, data) {
      if (!runtime || requests >= 400) {
        runtime?.close();
        runtime = await createRuntime(readGame, options);
        requests = 0;
      }
      requests++;
      return runtime(op, 0, 0, data);
    },
    close() { runtime?.close(); }
  };
}

const rules = rotatingRuntime({ puzzleOnly: true });
const lessons = rotatingRuntime();
const run = lessons.run;
const values = value => Object.values(value ?? {});
await mkdir(output, { recursive: true });
const artifact = createWriteStream(resolve(output, "entries.jsonl.gz"));
const stream = createGzip();
stream.pipe(artifact);
const totals = {};
const completed = new Set();
const checkpoint = process.argv[5];
const identityOf = (section, id) => section + "/" + id;
async function record(entry) {
  const identity = identityOf(entry.section, entry.id);
  if (completed.has(identity)) throw new Error("Duplicate report entry " + identity);
  completed.add(identity);
  const row = totals[entry.section] ??= {
    found: 0, verified: 0, unresolved: 0, needsCorrection: 0, fixed: 0,
    branches: 0, branchesVerified: 0, branchesUnresolved: 0, branchesNeedCorrection: 0,
    decisions: 0, acceptedMoves: 0, rejectedMoves: 0, unresolvedMoves: 0
  };
  row.found++;
  const decisions = values(entry.decisions);
  const blocker = entry.problem || decisions.some(node => node.problem || node.authoredDisagreement || node.missingAnswer);
  const unknown = entry.blocker || decisions.some(node => values(node.unresolved).length);
  entry.result = blocker ? "needsCorrection" : unknown ? "unresolved" : "verified";
  row[entry.result]++;
  row.branches += entry.branches ?? 1;
  const branchResults = new Map();
  for (const decision of decisions) {
    const path = decision.path?.split(".").slice(0, -1).join(".") || "main";
    const broken = decision.problem || decision.authoredDisagreement || decision.missingAnswer;
    const result = broken ? 2 : decision.blocker || values(decision.unresolved).length ? 1 : 0;
    branchResults.set(path, Math.max(result, branchResults.get(path) ?? 0));
  }
  for (const result of branchResults.values()) row[["branchesVerified", "branchesUnresolved", "branchesNeedCorrection"][result]]++;
  const unseen = (entry.branches ?? 1) - branchResults.size;
  if (unseen > 0) row[entry.result === "verified" ? "branchesVerified" : entry.result === "unresolved" ? "branchesUnresolved" : "branchesNeedCorrection"] += unseen;
  row.decisions += decisions.length;
  for (const decision of decisions) {
    row.acceptedMoves += values(decision.accepted).length;
    row.rejectedMoves += values(decision.rejected).length;
    row.unresolvedMoves += values(decision.unresolved).length;
  }
  if (!stream.write(JSON.stringify(entry) + "\n")) await once(stream, "drain");
}

if (checkpoint) {
  // Accept only complete JSONL records from an interrupted run of the same scope.
  const rows = (await readFile(checkpoint, "utf8")).split("\n");
  for (const line of rows.slice(0, -1)) if (line) await record(JSON.parse(line));
}

const deck = ["checkmate", "material"].flatMap(category => [
  ...index[category].map(entry => ({ section: category + "/" + adaptiveLabel(adaptiveBands.find(([low, high]) => entry.difficulty >= low && entry.difficulty < high)), category, entry })),
  ...index.challenge[category].map(entry => ({ section: "Challenge/" + category, category, entry }))
]);
const ids = new Set();
for (const { section, category, entry } of scope === "learn" ? [] : deck) {
  const identity = category + "/" + entry.id;
  if (ids.has(identity)) throw new Error("Duplicate published ID " + identity);
  ids.add(identity);
  if (completed.has(identityOf(section, entry.id))) continue;
  try {
    const puzzle = await load("../assets/puzzles/" + identity + ".json");
    if (puzzle.id !== entry.id || puzzle.revision !== entry.revision || puzzle.difficulty !== entry.difficulty) {
      await record({ section, id: entry.id, problem: "manifest and playable asset disagree" });
      continue;
    }
    const audit = await rules.run("puzzleAudit", { puzzle, budget: { nodes, seconds: .3 } });
    await record({ section, id: entry.id, rating: entry.difficulty, startingPosition: puzzle.fen ?? puzzle.origin, objective: puzzle.objective ?? {
      type: category, moves: puzzle.steps.length, gain: puzzle.gain
    }, historyPlies: puzzle.origin.history?.length ?? 0, authored: puzzle.line, ...audit });
  } catch (error) {
    await record({ section, id: entry.id, problem: String(error.message ?? error) });
  }
  if (ids.size % 1000 === 0) console.log("Audited published positions:", ids.size);
}

function auditMovement(piece, exercise) {
  const side = exercise.color ?? "w";
  const positionKey = ({ square, type, apples }) => [square, type, ...apples].join(":");
  const root = { square: exercise.start, type: piece.type, apples: exercise.apples };
  const queue = [root];
  const edges = new Map();
  const predecessors = new Map();
  const goals = [];
  const seen = new Set([positionKey(root)]);
  for (const position of queue) {
    const key = positionKey(position);
    if (!position.apples.length) { goals.push(key); continue; }
    const moves = movementTargets(position.square, position.type, side, position.apples).flatMap(move =>
      (move.promotion ? ["Q", "R", "B", "N"] : [position.type]).map(type => {
        const next = { square: move.to, type, apples: position.apples.filter(apple => apple !== move.capture) };
        const target = positionKey(next);
        if (!seen.has(target)) { seen.add(target); queue.push(next); }
        if (!predecessors.has(target)) predecessors.set(target, new Set());
        predecessors.get(target).add(key);
        return { key: position.square + move.to + (move.promotion ? type : ""), target };
      }));
    edges.set(key, moves);
  }
  const distance = new Map(goals.map(key => [key, 0]));
  for (const target of goals) for (const previous of predecessors.get(target) ?? []) {
    if (distance.has(previous)) continue;
    distance.set(previous, distance.get(target) + 1);
    goals.push(previous);
  }
  const decisions = [...edges].map(([position, moves], index) => ({
    path: "main." + index, position,
    accepted: moves.filter(move => distance.has(move.target)).map(move => move.key),
    rejected: moves.filter(move => !distance.has(move.target)).map(move => move.key),
    optimal: moves.filter(move => distance.get(move.target) + 1 === distance.get(position)).map(move => move.key)
  }));
  return { side, shortest: distance.get(positionKey(root)), decisions };
}

for (const piece of scope === "puzzles" ? [] : movementLessons) for (const [index, exercise] of piece.exercises.entries()) {
  if (completed.has(identityOf("Learn/Basics/Piece Movement", movementExerciseId(piece, index)))) continue;
  const { side, shortest, decisions } = auditMovement(piece, exercise);
  await record({ section: "Learn/Basics/Piece Movement", id: movementExerciseId(piece, index),
    startingPosition: { square: exercise.start, piece: piece.type, side, apples: exercise.apples },
    objective: "Collect apples in the fewest moves", decisions,
    ...(Number.isFinite(shortest) ? { shortest } : { problem: "No route collects all apples" }) });
}

const entries = [
  ...basicLevels.map(group => ({ section: "Learn/Basics/" + group.title, lessons: group.lessons })),
  ...learnPractice.flatMap(group => (group.groups ?? [group]).map(subgroup => ({
    section: "Learn/Practice/" + group.title + (group === subgroup ? "" : "/" + subgroup.title), lessons: subgroup.lessons
  })))
];
for (const group of scope === "puzzles" ? [] : entries) for (const lesson of group.lessons) for (const [index, exercise] of lesson.exercises.entries()) {
  const row = { section: group.section, id: lesson.id + "/" + (exercise.id ?? index),
    startingPosition: exercise.setup ?? exercise.placement,
    objective: exercise.instruction, authored: exercise.sequence ?? exercise.solution, decisions: [] };
  if (completed.has(identityOf(row.section, row.id))) continue;
  try {
    if (exercise.placement) {
      const board = { ...exercise.placement.board };
      const available = new Set(exercise.placement.from);
      for (const move of exercise.solution) {
        const legal = [...available].flatMap(from =>
          movementTargets(from, board[from][1], "w", Object.keys(board)).filter(step => !board[step.to]).map(step => ({ ...step, from })));
        const accepted = legal.filter(step => exercise.placement.targets[step.to] === board[step.from]).map(moveKey);
        row.decisions.push({ path: "main." + row.decisions.length, position: { ...board }, accepted,
          rejected: legal.map(moveKey).filter(key => !accepted.includes(key)) });
        if (!accepted.includes(moveKey(move))) throw new Error("Authored placement misses its target");
        board[move.to] = board[move.from];
        delete board[move.from];
        available.delete(move.from);
      }
    } else {
      const line = exercise.sequence ?? exercise.setup.line ?? [];
      const frames = values((await run("courseLesson", { ...exercise.setup, line, workbench: true })).frames);
      if (frames.length !== line.length + 1) throw new Error("Authored line did not replay");
      for (let ply = 0; ply < (exercise.sequence ? line.length : 1); ply += 2) {
        const frame = frames[ply];
        const decision = { path: "main." + ply, position: frame.state.openingKey, accepted: [], rejected: [], unresolved: [] };
        row.decisions.push(decision);
        const single = !exercise.sequence && !exercise.mate && !exercise.playout && !exercise.idle && exercise.goal !== "combat";
        const mate = !exercise.sequence && exercise.mate;
        const authored = exercise.sequence?.[ply] ?? exercise.solution?.[0];
        const legal = values(frame.legal);
        const mateBudget = Math.max(100, Math.floor(nodes / Math.max(1, legal.length)));
        for (const move of legal) {
          const key = moveKey(move);
          if (single || mate) {
            const result = await run("basicLessonMove", { state: frame.state, move,
              ...moveOptions(exercise, mate || undefined), follow: exercise.follow, bounded: mateBudget });
            if (!result?.state || result.mateVerdict === "unavailable") decision.unresolved.push(key);
            else {
              const qualifies = mate ? result.forcesMate : exercise.follow ? result.verifiedFollow && result.reply :
                lessonResult(exercise, frame.state, result) === "complete";
              decision[qualifies ? "accepted" : "rejected"].push(key);
            }
          } else decision.unresolved.push(key);
        }
        if (authored && decision.rejected.includes(moveKey(authored))) decision.authoredDisagreement = true;
        if (decision.unresolved.length) decision.blocker = mate ? "Bounded mate search did not settle every legal move" :
          "Dynamic teaching objective or endgame continuation needs a dedicated proof";
      }
    }
  } catch (error) { row.problem = String(error.message ?? error); }
  await record(row);
}

const tree = scope === "puzzles" ? null : await buildOpeningTree({ run });
for (const lesson of tree?.lines.values() ?? []) {
  if (completed.has(identityOf("Learn/Opening Lessons", lesson.id))) continue;
  const decisions = lesson.edges.map((edge, index) => {
    const frame = lesson.frames[index];
    const known = tree.positions.get(frame.key).edges;
    const accepted = [...known].filter(([, branch]) => branch.choices.some(choice =>
      tree.lines.get(choice.id).family === lesson.family)).map(([key]) => key);
    return { path: "main." + index, position: frame.key, accepted,
      rejected: values(frame.legal).map(moveKey).filter(key => !accepted.includes(key)),
      problem: !accepted.includes(moveKey(edge.move)) ? "Authored edge missing from teaching branches" : undefined };
  });
  await record({ section: "Learn/Opening Lessons", id: lesson.id, startingPosition: lesson.frames[0].key,
    objective: "Follow an authored line in this opening family", authored: lesson.edges.map(edge => edge.san), decisions });
}
rules.close();
lessons.close();
const finished = once(artifact, "finish");
stream.end();
await finished;
await writeFile(resolve(output, "summary.json"), JSON.stringify({ nodeBudget: nodes, published: ids.size, scope, totals }, null, 2) + "\n");
console.log("Wrote per-entry results and totals to", output);
