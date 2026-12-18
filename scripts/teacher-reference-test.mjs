// Reproducible reference check, not a human/Elo conversion.
// STOCKFISH=/path/to/pinned/binary node scripts/teacher-reference-test.mjs [--baseline=<commit>] [--ratings=400,1800,3000]
import { spawn, execFileSync } from "node:child_process";
import { writeFile, readFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { openingBook } from "../game/opening-book.js";
import { createRuntime } from "../game/luau-runtime.js";

const writeBook = process.argv.includes("--write-book");
const referenceNodes = writeBook ? 40000 : 30000;
const stockfish = spawn(process.env.STOCKFISH || "stockfish", [], { stdio: ["pipe", "pipe", "inherit"] });
const log = [];
let pending;
const output = createInterface({ input: stockfish.stdout });
output.on("line", line => {
  log.push(line);
  if (pending?.pattern.test(line)) {
    const { resolve, start, timer } = pending;
    pending = undefined;
    clearTimeout(timer);
    resolve(log.slice(start));
  }
});
function step(pattern, command) {
  if (pending) throw Error("Stockfish commands must be sequential.");
  return new Promise((resolve, reject) => {
    pending = { resolve, pattern, start: log.length, timer: setTimeout(() => reject(Error(command + " timed out")), 15000) };
    stockfish.stdin.write(command + "\n");
  });
}
const rights = ["wK", "wQ", "bK", "bQ"];
const files = "abcdefgh";
function parseFen(fen) {
  const [boardFen, turn, castle, enPassant, halfmove, fullmove] = fen.split(" ");
  const board = {};
  for (const [row, rank] of boardFen.split("/").entries()) {
    let file = 0;
    for (const piece of rank) {
      if (/\d/.test(piece)) file += Number(piece);
      else board[files[file++] + (8 - row)] = (piece === piece.toUpperCase() ? "w" : "b") + piece.toUpperCase();
    }
  }
  return { board, turn, castling: Object.fromEntries(rights.map((right, i) => [right, castle.includes("KQkq"[i])])),
    ep: enPassant === "-" ? undefined : enPassant, halfmove: Number(halfmove), fullmove: Number(fullmove), history: [], positions: {} };
}
function bookFen(key) {
  const [turn, ...parts] = key.split("/");
  const castle = parts.splice(0, 4).map((right, i) => right === "-" ? "" : "KQkq"[i]).join("") || "-";
  const ep = parts.shift();
  const ranks = [];
  for (let rank = 7; rank >= 0; --rank) {
    ranks.push(parts.slice(rank * 8, rank * 8 + 8).map(piece =>
      piece === "-" ? "1" : piece[0] === "w" ? piece[1] : piece[1].toLowerCase()).join("").replace(/1+/g, ones => ones.length));
  }
  return [ranks.join("/"), turn, castle, ep, 0, 10].join(" ");
}
const fixed = [
  ["start", "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"],
  ["hanging queen", "7k/q7/8/8/8/8/8/R5K1 w - - 0 12"],
  ["mate in one", "7k/5Q2/5K2/8/8/8/8/8 w - - 0 16"],
  ["poisoned rook", "4k3/6p1/4b3/3r4/3Q4/8/6P1/7K w - - 0 20"],
  ["quiet defense", "7k/8/8/8/1b6/8/R5PN/4r1K1 w - - 0 20"],
  ["Black closing net", "8/8/8/8/8/5k2/5q2/7K b - - 0 20"],
  ["pawn endgame", "8/8/8/3k4/8/4K3/4P3/8 w - - 0 40"],
  ["rook endgame", "8/5pk1/6p1/8/1r6/7P/5PP1/5RK1 w - - 0 40"],
];
const keys = [...openingBook.keys()].sort();
const starts = Array.from({length: 14}, (_, index) => [`book ${index + 1}`,bookFen(keys[Math.floor((index+.5)*keys.length/14)])]);
function makeFen({ board, turn, castling, ep, halfmove, fullmove }) {
  const ranks = [];
  for (let rank=8; rank>=1; rank--) {
    const cells = Array.from(files, file => {
      const piece = board[file+rank];
      return !piece ? "1" : piece[0]==="w" ? piece[1] : piece[1].toLowerCase();
    });
    ranks.push(cells.join("").replace(/1+/g, gap => gap.length));
  }
  const castles = rights.map((right, i) => castling?.[right] ? "KQkq"[i] : "").join("") || "-";
  return [ranks.join("/"),turn,castles,ep ?? "-",halfmove ?? 0,fullmove ?? 1].join(" ");
}
if (!writeBook) {
  const raw = await readFile(new URL("../assets/puzzles/index.json",import.meta.url),"utf8");
  const pool = JSON.parse(raw).material.filter(entry => entry.difficulty>=1500 && entry.stage?.includes("middlegame"));
  for (let i=0; i<12; ++i) {
    const entry=pool[Math.floor((i+.5)*pool.length/12)];
    if (!entry) break;
    const puzzle=JSON.parse(await readFile(new URL("../assets/puzzles/material/"+entry.id+".json",import.meta.url),"utf8"));
    fixed.push([`middlegame ${entry.id}`,makeFen(puzzle.origin)]);
  }
}
const parseArg=(name,fallback)=>process.argv.find(x=>x.startsWith(name+"="))?.split("=")[1]??fallback;
const ratings=parseArg("--ratings","400,1800,2400,3000").split(",").map(Number);
const baseline=parseArg("--baseline","");
const openingPairs=Number(parseArg("--pairs","0"));
const anchor=Number(parseArg("--anchor","1800"));
const plyCap=Number(parseArg("--ply-cap","180"));
const referenceMs=Number(parseArg("--reference-ms","500"));
if (![openingPairs,anchor,plyCap,referenceMs,...ratings].every(Number.isSafeInteger) ||
    openingPairs<0 || openingPairs>14 || anchor<1320 || anchor>3190 || plyCap<2 || referenceMs<10)
  throw Error("Invalid benchmark options.");
if (writeBook && openingPairs) throw Error("Use --write-book or --pairs, not both.");
const root = new URL("../", import.meta.url);
const read = path => readFile(new URL(path, new URL("game/", root)), "utf8");
const baselineEngine=baseline?execFileSync("git",["show",baseline+":game/engine/chess-engine.luau"],{cwd:root,encoding:"utf8"}):null;
const targets=[];
function bookHash(entries) {
  let hash = 2166136261;
  for (const character of JSON.stringify([...entries])) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return hash >>> 0;
}
async function command(u) { return step(/^readyok$/, u+"\nisready"); }
async function estimate(fen, move) {
  // Clear hash so a previous candidate cannot subsidize this search.
  await command("setoption name Clear Hash");
  const lines=await step(/^bestmove /,`position fen ${fen}\ngo nodes ${referenceNodes}${move ? " searchmoves "+move : ""}`);
  const result=lines.filter(line=>line.startsWith("info depth ")&&!/\b(?:lowerbound|upperbound)\b/.test(line)).map(line=>{
    const score=line.match(/\bscore (cp|mate) (-?\d+)/);
    return score?{kind:score[1],value:Number(score[2])}:null;
  }).filter(Boolean).at(-1);
  if (!result) throw Error("No exact Stockfish score: "+lines.at(-1));
  return result;
}
function loss(best,played) {
  if (best.kind==="mate") {
    if (best.value>0 && !(played.kind==="mate"&&played.value>0)) return { droppedMate: true };
    if (best.value<0) return { alreadyLost: true };
    if (best.value===1 && played.value!==1) return { delayedMate:true };
  }
  if (played.kind==="mate"&&played.value<0) return { allowedMate:true };
  return { centipawns: best.kind==="cp"&&played.kind==="cp" ? Math.max(0,best.value-played.value) : 0 };
}
function median(values) {
  const ordered=[...values].sort((a,b)=>a-b), mid=Math.floor(ordered.length/2);
  return ordered.length%2?ordered[mid]:(ordered[mid-1]+ordered[mid])/2;
}
try {
  const [engineInfo, vm, oldVm]=await Promise.all([
    step(/^uciok$/, "uci"),
    writeBook?null:createRuntime(read),
    baselineEngine&&!writeBook?createRuntime(path=>path==="engine/chess-engine.luau"?Promise.resolve(baselineEngine):read(path)):null
  ]);
  if(vm)targets.push(["candidate",vm]); if(oldVm)targets.unshift(["baseline",oldVm]);
  console.log(engineInfo.find(line=>line.startsWith("id name")), "| fixed nodes",referenceNodes,"| positions",fixed.length+starts.length);
  await command("setoption name Threads value 1\nsetoption name Hash value 32\nsetoption name UCI_LimitStrength value false");
  if(openingPairs) {
    // UCI_Elo labels are anchor settings, not measured ratings in this setup.
    // Count only completed games; never adjudicate a cap from the eval.
    await command(`setoption name UCI_Elo value ${anchor}\nsetoption name UCI_LimitStrength value true`);
    for (const [version,dispatch] of targets) for (const rating of ratings) {
      const counts={win:0,draw:0,loss:0,unfinished:0};
      for (let pair=0;pair<openingPairs;pair++) for (const teacherSide of ["w","b"]) {
        const [name,fen]=starts[Math.floor(pair*starts.length/openingPairs)];
        const setup=parseFen(fen);
        const moves=[],uci=[];
        await command("ucinewgame");
        let result="unfinished";
        for (let ply=0;ply<=plyCap;ply++) {
          const frames=await dispatch("review",0,0,{variant:"chess",setup,moves});
          const position=frames.at(-1);
          if (position.status==="checkmate") {
            result=position.turn===teacherSide?"loss":"win";
            break;
          }
          if (["draw","stalemate"].includes(position.status)||position.claimReason) { result="draw"; break; }
          if (ply===plyCap) break;
          let played;
          if (position.turn===teacherSide) {
            const {move}=await dispatch("botPreview",0,0,{rating,state:position,seed:7919+pair*2179+ply*97});
            if (!move) throw Error("Teacher returned no legal move");
            played=move.from+move.to+(move.promotion??"").toLowerCase();
          } else {
            const positionCommand=`position fen ${fen}${uci.length?" moves "+uci.join(" "):""}`;
            const lines=await step(/^bestmove /,`${positionCommand}\ngo movetime ${referenceMs}`);
            played=lines.at(-1).split(" ")[1];
            if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(played)) throw Error("Stockfish returned no legal move");
          }
          uci.push(played);
          moves.push({f:played.slice(0,2),t:played.slice(2,4),p:played[4]?.toUpperCase(),c:position.turn});
        }
        counts[result]++;
        console.log(JSON.stringify({version,rating,anchor,referenceMs,start:name,teacherSide,result,plies:uci.length,moves:uci.join(" ")}));
      }
      console.log(JSON.stringify({version,rating,anchor,referenceMs,openingPairs,...counts}));
    }
  } else if(writeBook) {
    const masks=[];
    const losses=[];
    let dubious=0;
    for (const [key,moves] of openingBook) {
      if (moves.length>30) throw Error("Opening row exceeds mask length");
      const fen=bookFen(key);
      const best=await estimate(fen);
      let mask=0;
      for (const [index,move] of moves.entries()) {
        const played=await estimate(fen,move.toLowerCase());
        const gap=loss(best,played);
        if (gap.centipawns>=100||gap.droppedMate||gap.allowedMate||gap.delayedMate) dubious++;
        if (gap.centipawns!==undefined&&gap.centipawns<=25) mask|=1<<index;
        losses.push(gap);
      }
      masks.push(mask);
    }
    const destination=new URL("../game/teacher-book-data.js",import.meta.url);
    await writeFile(destination,`// Generated with Stockfish 19, 40000 nodes, 25cp tolerance. Run scripts/teacher-reference-test.mjs --write-book.\nexport const sourceOpeningHash = ${bookHash(openingBook)};\nexport const vettedOpeningMasks = ${JSON.stringify(masks)};\n`);
    console.log(JSON.stringify({verified:masks.reduce((sum,mask)=>sum+mask.toString(2).replaceAll("0","").length,0),positions:masks.length,pairs:losses.length,dubious100cpOrMate:dubious}));
  } else {
  const rows=[];
  for (const [name, fen] of [...fixed,...starts]) {
    const best=await estimate(fen), scores=new Map();
    for (const [version,dispatch] of targets) for (const rating of ratings) {
      const start=performance.now();
      const {move,details}=await dispatch("botPreview",0,0,{rating,seed:7241,state:parseFen(fen)});
      const wallMs=Math.round(performance.now()-start);
      if (!move) throw Error(name + ": Teacher returned no move");
      const uci=move.from+move.to+(move.promotion??"").toLowerCase();
      if (!scores.has(uci)) scores.set(uci,await estimate(fen,uci));
      rows.push({name,version,rating,move:uci,wallMs,depth:details.depth,book:Boolean(details.book),nodes:details.nodes??0,...loss(best,scores.get(uci))});
    }
    console.log(name, rows.slice(-targets.length*ratings.length).map(r=>`${r.version} ${r.rating}: ${r.move} (d${r.depth}, ${r.wallMs}ms, ${r.centipawns ?? (r.allowedMate?'allowed mate':r.droppedMate?'dropped mate':r.delayedMate?'delayed mate':'already lost')})`).join(" | "));
  }
  for (const [version] of targets) for (const rating of ratings) {
    const measurements=rows.filter(row=>row.version===version&&row.rating===rating);
    const cp=measurements.flatMap(row=>row.centipawns===undefined?[]:[row.centipawns]);
    console.log(JSON.stringify({version,rating,positions:measurements.length,
      book:measurements.filter(x=>x.book).length, medianSearchDepth:median(measurements.filter(x=>!x.book).map(x=>x.depth)),
      medianSearchNodes:median(measurements.filter(x=>!x.book).map(x=>x.nodes)),
      medianMs:median(measurements.map(x=>x.wallMs)),maxMs:Math.max(...measurements.map(x=>x.wallMs)),
      cpSamples:cp.length,medianCentipawnLoss:median(cp),meanCentipawnLoss:Math.round(cp.reduce((a,b)=>a+b,0)/cp.length),
      lossesAtLeast100:cp.filter(x=>x>=100).length,allowedMate:measurements.filter(x=>x.allowedMate).length,droppedMate:measurements.filter(x=>x.droppedMate).length,delayedMate:measurements.filter(x=>x.delayedMate).length}));
  }
  }
} finally {
  for (const [,dispatch] of targets)dispatch.close();
  if (!stockfish.killed)stockfish.kill();
  output.close();
}
