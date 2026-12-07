import { practiceCategory } from "../game/practice-categories.js";
import { learnPractice } from "./practice-lessons.js";

function indexLessons(groups, parents = ["Learn", "Practice"]) {
  return groups.flatMap(group => {
    const path = [...parents, group.title];
    return [
      ...(group.lessons ?? []).map(lesson => ({
        lesson, path, skill: lesson.description,
        exercises: lesson.exercises.map((exercise, index) => ({
          id: exercise.id ?? String(index),
          prerequisite: index ? lesson.exercises[index - 1].id : undefined,
          level: exercise.playout ? "playout" :
            exercise.follow || (exercise.mate ?? 0) > 1 ? "calculation" : "introductory"
        }))
      })),
      ...indexLessons(group.groups ?? [], path)
    ];
  });
}

export const practiceTopics = new Map(indexLessons(learnPractice).map(item => [item.lesson.id, item]));
const motifs = new Map(Object.entries({
  "knight fork": ["forks", "spot knight forks and calculate the follow-up"],
  fork: ["forks", "spot a move that attacks two targets"],
  pin: ["pins", "check whether a pinned piece can legally move or recapture"],
  skewer: ["skewers", "find a forcing move that exposes the piece behind the target"],
  "discovered attack": ["discovered-attacks", "find a move that uncovers a second attack"],
  "double check": ["double-check", "use two checks together to force a king move"],
  zwischenzug: ["zwischenzug", "look for a forcing move before recapturing"],
  deflection: ["deflection", "draw a defender away from its job"],
  clearance: ["clearance", "clear the line for a stronger piece"],
  "missed mate in one": ["back-rank", "check the king’s escape squares before choosing a move"]
}));

function target(item) {
  const tags = Object.values(item.labels ?? {}).map(value => String(value).toLowerCase());
  if (tags.includes("back-rank mate allowed")) return ["back-rank", "give your king an escape square before the rook arrives", "give-the-king-room"];
  for (const tag of tags) {
    if (tag === "missed mate in one") {
      const { state, best } = item;
      if (best && /[RQ]$/.test(state?.board?.[best.from] ?? "") &&
          Object.entries(state.board).some(([square, piece]) => piece === (state.turn === "w" ? "bK" : "wK") && square[1] === best.to[1]) &&
          best.to?.[1] === (state.turn === "w" ? "8" : "1")) return motifs.get(tag);
      continue;
    }
    if (motifs.has(tag)) return motifs.get(tag);
  }
  const pieces = Object.values(item.state?.board ?? {});
  const material = pieces.map(piece => piece[1]).filter(type => type !== "K");
  switch (practiceCategory(item.skill)) {
    case "safety": return ["escaping-with-tempo", "save a threatened piece while making an immediate threat"];
    case "tactics": return tags.length && tags.some(tag => !["material loss", "tactics"].includes(tag)) ?
      undefined : ["mixed", "check forcing moves and recaptures without a motif hint"];
    case "pawn": {
      if (material.length && material.every(type => type === "P")) return ["pawn-endings", "calculate the pawn race before advancing"];
      if (/[27]/.test(item.threat?.[1] ?? "") && Object.entries(item.state?.board ?? {})
        .some(([square, piece]) => square === item.threat && piece.endsWith("P") && piece[0] !== item.state.turn))
        return ["stop-threat", "stop an advanced pawn before it promotes"];
      break;
    }
    case "trades":
      if (item.state?.board?.[item.original?.from]?.endsWith("Q") &&
          item.state?.board?.[item.original?.to]?.endsWith("Q") && material.every(type => ["Q","P"].includes(type)))
        return ["queen-endings", "calculate the pawn ending before trading queens"];
      break;
    case "endgames":
      if (material.length && material.every(type => type === "P")) return [material.length === 1 ? "opposition" : "pawn-endings",
        "compare king activity and promotion timing"];
      if (material.includes("R") && material.every(type => ["R","P"].includes(type))) return ["rook-endings", "use the rook actively against passed pawns"];
      break;
    case "practical":
      if (item.scores?.best?.kind === "draw") return ["conversion", "find a simplifying move that secures a draw"];
  }
}

export function practiceRecommendations(mistakes, strengths, progress = {}) {
  const matches = new Map();
  for (const item of mistakes) {
    const match = target(item);
    if (!match) continue;
    const [topic, reason, exerciseId] = match;
    const bucket = matches.get(exerciseId ?? topic) ?? { topic, reason, exerciseId, games: new Set(), impact: 0, count: 0 };
    bucket.games.add(item.game);
    bucket.count++;
    bucket.impact = Math.max(bucket.impact, item.severity ?? 0, item.avoidableMate ? .25 : 0);
    matches.set(exerciseId ?? topic, bucket);
  }
  return [...matches.values()].sort((a, b) =>
    b.games.size - a.games.size || b.impact - a.impact || b.count - a.count)
    .flatMap(({ topic, reason, exerciseId, games }) => {
      const entry = practiceTopics.get("practice-" + topic);
      if (!entry) return [];
      const { lesson, path, exercises } = entry;
      const completed = new Set(progress[lesson.id] ?? []);
      const verifiedForks = new Set(strengths.filter(item => item.motif === "Knight fork").map(item => item.game)).size;
      const start = topic === "forks" && completed.has(lesson.exercises[0]?.id) && verifiedForks >= 2 ? 1 : 0;
      const eligible = exercises.slice(start).filter(item => !item.prerequisite || completed.has(item.prerequisite));
      const exercise = exercises.find(item => item.id === exerciseId) ??
        eligible.find(item => !completed.has(item.id)) ?? exercises[start];
      return [{ title: lesson.title, path: [...new Set([...path, lesson.title])].join(" → "),
        href: "#learn/practice/" + encodeURIComponent(lesson.id) + "/" + encodeURIComponent(exercise.id),
        reason: games.size > 1 ? `Similar mistakes appeared in ${games.size} games. Practice how to ${reason}.` :
          `From one reviewed game, practice how to ${reason}.` }];
    }).slice(0, 3);
}
