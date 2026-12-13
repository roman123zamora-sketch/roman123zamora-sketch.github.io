// Verify archived standard-start SAN leads. Writes proofs for editorial review.
// Usage: node scripts/verify-challenge-mates.mjs leads.jsonl audit.json
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { LuauState } from "../game/vendor/luau-web.js";
import { minimumChallengeMoves } from "../game/puzzle-library.js";

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error("Expected input JSONL and audit output path");
const paths = ["rules/standard-chess.luau", "engine/chess-engine.luau", "challenge-proof.luau"];
const sources = await Promise.all(paths.map(path => readFile(new URL("../game/" + path, import.meta.url), "utf8")));
const wrap = (name, source) => `local ${name}=(function()\n${source}\nend)()\n`;
const vm = await LuauState.createAsync();
const findings = [];
const seen = new Set();
function plain(value) {
  if (!value || typeof value.keys !== "function") return value;
  const keys = value.keys();
  if (keys.length && keys.every((key, index) => key === index + 1)) return keys.map(key => plain(value.get(key)));
  return Object.fromEntries(keys.map(key => [key, plain(value.get(key))]));
}
try {
  await vm.loadstring(sources.map((source, index) => wrap(["Chess", "Bot", "Challenge"][index], source)).join("") + `
function verify(history, distance, suggestions, id)
 local state=Chess.initial()
 for _,san in ipairs(history) do
  local legal=Chess.allLegal(state)
  local step
  for _,move in ipairs(legal) do
   if Chess.sanStem(state,move,legal)==string.gsub(san,"[+#]$","") then step=move; break end
  end
  if not step then return "invalid-history",0 end
  state=Chess.apply(state,step)
 end
 local estimate,details=Bot.choose(Chess,state,1800,{depth=5,nodes=9000,timeMs=150})
 local hints={}
 local position=state
 for _,suggestion in ipairs(suggestions) do
  local chosen
  for _,move in ipairs(Chess.legalMoves(position,string.sub(suggestion,1,2))) do
   if move.from..move.to..(move.promotion or "")==suggestion then chosen=move; break end
  end
  if not chosen then break end
  hints[Chess.positionKey(position)]=suggestion
  position=Chess.apply(position,chosen,false)
 end
 local first=hints[Chess.positionKey(state)] or (estimate and estimate.from..estimate.to..(estimate.promotion or ""))
 local settings={moves=distance,firstMove=first,nodes=60000,seconds=1.5}
 local result=Challenge.mate(Chess,state,{moves=distance,firstMove=first,hints=hints,nodes=settings.nodes,seconds=settings.seconds})
 local candidate
 if result.status=="passes" then
  candidate=Challenge.puzzle(Chess,state,result,{id=id,settings=settings})
 end
 return result.status,result.nodes,Chess.positionKey(state),details and details.depth or 0,candidate
end`, "Challenge audit", true)();
  const leads = (await readFile(input, "utf8")).trim().split("\n").filter(Boolean).map(JSON.parse);
  for (const lead of leads) {
    if (!Array.isArray(lead.history) || !lead.history.every(san => typeof san === "string" && /^[A-Za-z0-9=+#-]+$/.test(san))) continue;
    if (lead.fen && seen.has(lead.fen)) continue;
    if (lead.fen) seen.add(lead.fen);
    const suggestions = (lead.pv ?? []).filter(move => typeof move === "string" && /^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(move))
      .map(move => JSON.stringify(move.slice(0, 4).toLowerCase() + move.slice(4).toUpperCase())).join(",");
    const distance = Number.isInteger(lead.mate) && lead.mate >= minimumChallengeMoves && lead.mate <= 14
      ? lead.mate : minimumChallengeMoves;
    const moves = lead.history.map(san => JSON.stringify(san)).join(",");
    const id = "challenge-mate-" + createHash("sha256").update(JSON.stringify(lead.history)).digest("hex").slice(0, 16);
    const [status, nodes, position, filterDepth, candidate] = await vm.loadstring(
      `return verify({${moves}},${distance},{${suggestions}},"${id}")`, "Verify archived lead", true
    )();
    findings.push({ source: lead.source, fen: lead.fen, distance, status, nodes, filterDepth, position, candidate: plain(candidate) });
  }
  await writeFile(output, JSON.stringify(findings, null, 2) + "\n");
  console.log(Object.fromEntries([...new Set(findings.map(row => row.status))].map(status => [
    status, findings.filter(row => row.status === status).length
  ])));
} finally {
  vm.destroy();
}
