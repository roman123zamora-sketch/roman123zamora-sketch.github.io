// Verify archived standard-start SAN leads. Writes proofs for editorial review.
// Usage: node scripts/verify-challenge-mates.mjs leads.jsonl audit.json
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { LuauState } from "../game/vendor/luau-web.js";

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
function verify(history, distance, hint, id)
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
 if not hint and estimate then hint=estimate.from..estimate.to..(estimate.promotion or "") end
 local settings={moves=distance,firstMove=hint,nodes=60000,seconds=1.5}
 local result=Challenge.mate(Chess,state,settings)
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
    const hint = typeof lead.pv?.[0] === "string" && /^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(lead.pv[0])
      ? lead.pv[0].slice(0, 4).toLowerCase() + lead.pv[0].slice(4).toUpperCase() : undefined;
    const distance = Number.isInteger(lead.mate) && lead.mate >= 10 && lead.mate <= 14 ? lead.mate : 10;
    const moves = lead.history.map(san => JSON.stringify(san)).join(",");
    const id = "challenge-mate-" + createHash("sha256").update(JSON.stringify(lead.history)).digest("hex").slice(0, 16);
    const [status, nodes, position, filterDepth, candidate] = await vm.loadstring(
      `return verify({${moves}},${distance},${hint ? JSON.stringify(hint) : "nil"},"${id}")`, "Verify archived lead", true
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
