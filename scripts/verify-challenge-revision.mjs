// Certify archive leads at their proposed mate distance for editorial review.
// Usage: node scripts/verify-challenge-revision.mjs leads.jsonl output.json quota
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { LuauState } from "../game/vendor/luau-web.js";
import { minimumChallengeMoves } from "../game/puzzle-library.js";

const [leads, reportPath, limit] = process.argv.slice(2);
const quota = Number(limit);
if (!leads || !reportPath || !Number.isInteger(quota) || quota < 1) {
  throw new Error("Provide lead JSONL, report output, and a positive quota");
}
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
const [rules, proof] = await Promise.all(["rules/standard-chess.luau", "challenge-proof.luau"].map(
  path => readFile(new URL("../game/" + path, import.meta.url), "utf8")));
const vm = await LuauState.createAsync();
await vm.loadstring(`
local Chess=(function() ${rules} end)()
local Challenge=(function() ${proof} end)()
function certify(state,count,pv,id)
 if not Chess.hasLegal(state) or Chess.inCheck(state,state.turn=="w" and "b" or "w") then return "fails" end
 state.history={}
 state.positions={[Chess.positionKey(state)]=1}
 local hints={}
 local scan=state
 for _,hint in ipairs(pv) do
  local chosen
  for _,move in ipairs(Chess.legalMoves(scan,string.sub(hint,1,2))) do
   if move.from..move.to..(move.promotion or "")==hint then chosen=move; break end
  end
  if not chosen then break end
  hints[Chess.positionKey(scan)]=hint
  scan=Chess.apply(scan,chosen,false)
 end
 local settings={moves=count,nodes=1600000,seconds=14,hints=hints}
 local result=Challenge.mate(Chess,state,settings)
 if result.status~="passes" then return result.status end
 return result.status,Challenge.puzzle(Chess,state,result,{id=id,settings={moves=count,nodes=settings.nodes,seconds=settings.seconds}})
end
`, "Exact archive mates", true)();

try {
  const lines = (await readFile(leads, "utf8")).split("\n").filter(Boolean).map(JSON.parse);
  const candidates = [];
  for (const lead of lines) {
    const distance = lead.distance ?? minimumChallengeMoves;
    if (lead.setup.halfmove !== 0 || !Number.isInteger(distance) ||
        distance < minimumChallengeMoves || distance > 12) continue;
    const hash = createHash("sha256").update("challenge-v2:" + lead.id).digest("hex");
    const id = String(parseInt(hash.slice(0, 8), 16));
    const pv = lead.pv.map(encode).join(",");
    const [status, raw] = await vm.loadstring(
      `return certify(${encode(lead.setup)},${distance},{${pv}},${encode(id)})`, "Verify challenge", true)();
    if (status !== "passes") {
      console.log(lead.id, status);
      continue;
    }
    const puzzle = plain(raw);
    if (puzzle.steps.filter(step => step.legal.length > 1 && !step.alternatives?.length).length < 2) continue;
    puzzle.exactSolutions = true;
    puzzle.stage = lead.stage;
    puzzle.source = { collection: "Lichess Open Database", id: lead.id, game: lead.game };
    candidates.push(puzzle);
    await writeFile(reportPath, JSON.stringify(candidates));
    console.log(lead.stage, lead.id, Object.keys(lead.setup.board).length, candidates.length);
    if (candidates.length >= quota) break;
  }
} finally {
  vm.destroy();
}
