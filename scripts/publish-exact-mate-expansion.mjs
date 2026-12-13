// Certify archived positions with Exalted Chess and append qualifying puzzles.
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { LuauState } from "../game/vendor/luau-web.js";
import { puzzleIdea } from "../game/puzzle-pool.js";

const [leads, reportPath] = process.argv.slice(2);
if (!leads || !reportPath) throw new Error("Provide lead JSONL and report output");
const root = new URL("../assets/puzzles/", import.meta.url);
const asset = (category, id) => new URL(`${category}/${id}.json`, root);
const indexPath = new URL("index.json", root);
const index = JSON.parse(await readFile(indexPath, "utf8"));
const scores = [300, 450, 450];
const counts = [0, 0, 0];
const layouts = new Set();
const seen = new Set();
const ids = new Set();
const report = { published: [], rejected: 0, unresolved: 0 };
const encode = (value) => value == null ? "nil" : typeof value === "object"
  ? "{" + Object.entries(value).map(([key, item]) => "[" + JSON.stringify(key) + "]=" + encode(item)).join(",") + "}"
  : JSON.stringify(value);
const arrays = new Set(["steps", "legal", "line", "history", "alternatives", "rejected", "branches", "unresolved"]);
function plain(value, field) {
  if (!value || typeof value.keys !== "function") return value;
  const keys = value.keys();
  if ((keys.length || arrays.has(field)) && keys.every((key, i) => key === i + 1)) {
    return keys.map(key => plain(value.get(key)));
  }
  return Object.fromEntries(keys.map(key => [key, plain(value.get(key), key)]));
}
function layout(board, side) {
  return [false, true].map(mirror => Object.entries(board).map(([square, piece]) => {
    const file = square.charCodeAt(0);
    const rank = Number(square[1]);
    return String.fromCharCode(mirror ? 201 - file : file) + (side === "b" ? 9 - rank : rank) +
      (piece[0] === side ? "s" : "d") + piece[1];
  }).sort().join(",")).sort()[0];
}
for (const type of ["checkmate", "material"]) {
  for (const entry of [...index[type], ...(index.challenge?.[type] ?? [])]) {
    ids.add(entry.id);
    const p = JSON.parse(await readFile(asset(type, entry.id), "utf8"));
    layouts.add(layout(p.origin.board, p.side));
    if (type === "checkmate" && !p.challenge) counts[Math.min(3, p.steps.length) - 1]++;
    if (type === "checkmate" && p.line.length) seen.add(puzzleIdea(p));
  }
}
const [rules, proof] = await Promise.all(["rules/standard-chess.luau", "challenge-proof.luau"].map(
  path => readFile(new URL("../game/" + path, import.meta.url), "utf8")));
const vm = await LuauState.createAsync();
await vm.loadstring(`
local Chess=(function() ${rules} end)()
local Challenge=(function() ${proof} end)()
function certify(state,count,hint,id)
 if not Chess.hasLegal(state) or Chess.inCheck(state,state.turn=="w" and "b" or "w") then return "fails" end
 state.history={}
 state.positions={[Chess.positionKey(state)]=1}
 local settings={moves=count,nodes=18000,seconds=.45,firstMove=hint}
 local result=Challenge.mate(Chess,state,settings)
 if result.status~="passes" then return result.status end
 return result.status,Challenge.puzzle(Chess,state,result,{id=id,settings=settings})
end
`, "Exact archive mates", true)();
try {
  const lines = (await readFile(leads, "utf8")).split("\n").filter(Boolean).map(JSON.parse);
  const stock = index.checkmate.map(row => [row.id, row.difficulty]);
  const edition = { checkmate: counts.slice(), initialStock: stock.length };
  for (const lead of lines) {
    const bucket = Math.min(3, lead.mate) - 1;
    if (counts[bucket] >= scores[bucket]) continue;
    const parent = layout(lead.setup.board, lead.setup.turn);
    if (layouts.has(parent)) continue;
    const id = String(parseInt(createHash("sha256").update("lichess:" + lead.id).digest("hex").slice(0, 8), 16));
    if (ids.has(id)) continue;
    const [status, result] = await vm.loadstring(
      `return certify(${encode(lead.setup)},${lead.mate},${encode(lead.first)},${encode(id)})`, "Verify candidate", true)();
    if (status !== "passes") { report[status === "unresolved" ? "unresolved" : "rejected"]++; continue; }
    const puzzle = plain(result);
    const idea = puzzleIdea(puzzle);
    if (seen.has(idea) || puzzle.steps.length !== lead.mate) continue;
    puzzle.challenge = false;
    puzzle.exactSolutions = true;
    puzzle.difficulty = Math.max(100, Math.min(2500, lead.rating));
    puzzle.source = { collection: "Lichess Open Database", id: lead.id, game: lead.game };
    delete puzzle.verification.tree;
    await writeFile(asset("checkmate", id), JSON.stringify(puzzle) + "\n");
    ids.add(id);
    seen.add(idea);
    layouts.add(parent);
    counts[bucket]++;
    index.checkmate.push({ id, difficulty: puzzle.difficulty, revision: puzzle.revision, idea });
    report.published.push({ id, mate: lead.mate, rating: puzzle.difficulty, side: puzzle.side });
    if (report.published.length % 50 === 0) {
      await writeFile(indexPath, JSON.stringify(index, null, 2) + "\n");
      console.log(counts.join("/"), "verified so far");
    }
  }
  await writeFile(indexPath, JSON.stringify(index, null, 2) + "\n");
  await writeFile(reportPath, JSON.stringify({ edition, counts, ...report }, null, 2) + "\n");
  console.log(counts, report.published.length, "new verified positions");
} finally {
  vm.destroy();
}
