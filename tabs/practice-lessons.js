import { expandedPracticeExercises } from "./practice-expansion.js";
import { verifiedMatePatterns } from "./verified-mate-patterns.js";
import { bareKingLessons } from "./bare-king-lessons.js";

const move = (from, to, promotion) => ({ from, to, promotion });
const setup = (board, options = {}) => ({ board, ...options });
const mate = (id, board, count, from, to, instruction, extra = {}) =>
  ({ id, setup: setup(board, extra.position), mate: count, solution: [move(from, to, extra.promotion)], instruction, feedback: extra.feedback });
const lesson = (id, title, description, exercises) => ({ id: "practice-" + id, title, description, exercises });
const drill = (id, board, exercise) => ({ id, setup: setup(board), ...exercise });

const backRank = lesson("back-rank", "Back-rank mate",
  "A heavy piece checks along the king’s home rank while its own pieces block the escape. Before committing, look for a piece that can block or take your checking piece.", [
    mate("rook-finish", { a1:"wK", a2:"wR", h8:"bK", f7:"bP",g7:"bP",h7:"bP" },1,"a2","a8","Find the rook mate. The three pawns leave the king on rank 8."),
    mate("queen-finish", { a1:"wK", c4:"wQ", g8:"bK",f7:"bP",g7:"bP",h7:"bP" },1,"c4","c8","Use the queen to cut across the king’s home rank."),
    mate("rank-blocker", { a1:"wK",h2:"wR",b8:"bK",a7:"bP",b7:"bP",c7:"bP",h8:"bN" },1,"h2","h8","Remove the knight on the last rank and give mate with the same move."),
    mate("queen-clearance", { b1:"wK",d1:"wR",d5:"wQ",d8:"bR",a8:"bR",h8:"bK",g7:"bP",h7:"bP" },2,"d5","d8","Use the doubled queen and rook. Find the sacrifice that removes both defending rooks.",
      { feedback:"The queen removes the first rook and draws the other onto the d-file. Your rook recaptures with mate." }),
    mate("promotion-finish", { h1:"wK",g7:"wP",a8:"bK",a7:"bP",b7:"bP" },1,"g7","g8","Bring a new heavy piece onto the back rank to finish.",{promotion:"Q"})
  ]);

const backRankDefense = drill("give-the-king-room", {
  g1:"wK", f2:"wP", g2:"wP", h2:"wP", a8:"bR", c5:"bB", h8:"bK"
}, {
  goal:"pawn", solution:[move("h2","h3")],
  instruction:"Black threatens ...Ra1 mate. Give your king a safe square before the rook arrives.",
  feedback:"Moving the g- or h-pawn gives your king a safe square. The f-pawn is pinned by the bishop."
});

const patterns = { id:"patterns", title:"Checkmate Patterns", lessons: [
  backRank,
  ...verifiedMatePatterns.filter(topic => !["practice-pattern-opera", "practice-pattern-lolli"].includes(topic.id)),
  lesson("corridor","Corridor mate","A rook or queen checks along a line that the king cannot leave.",[
    mate("outside-file",{ a1:"wK",a2:"wR",h6:"bK",g5:"bP",g6:"bP",g7:"bP" },1,"a2","h2","Mate along the outside file. The black pawns close the three exits into the g-file."),
    mate("queen-corridor",{h1:"wK",c2:"wQ",a5:"bK",b4:"bP",b5:"bP",b6:"bP"},1,"c2","a2","Use the queen to check up the corridor on the a-file."),
    mate("central-file",{a1:"wK",a2:"wR",e4:"bK",d3:"bN",f3:"bN",d4:"bP",f4:"bP",d5:"bP",f5:"bP"},1,"a2","e2","Find the corridor in the middle of the board. The king’s own pieces occupy the exits."),
    mate("central-rank",{h1:"wK",a1:"wR",b4:"wR",c6:"wR",e5:"bK"},1,"a1","a5","Check across rank 5. The other rooks cover ranks 4 and 6."),
    mate("clear-the-file",{a1:"wK",h1:"wR",h3:"bP",h6:"bK",g5:"bP",g6:"bP",g7:"bP"},1,"h1","h3","Capture the blocking pawn to give mate up the file.")
  ]),
  lesson("opera","Opera mate","A bishop guards the rook next to the defending king so the king cannot take it.",[
    mate("morphy-finish",{ b1:"wK",d1:"wR",g5:"wB",b8:"bN",e8:"bK",h8:"bR",a7:"bP",f7:"bP",h7:"bP" },1,"d1","d8","Find the rook check supported by the bishop on g5."),
    ...verifiedMatePatterns.find(topic => topic.id === "practice-pattern-opera").exercises.slice(1)
  ]),
  lesson("fools-mate","Fool’s mate","The f- and g-pawns can expose a diagonal to the king in the opening.",[
    { ...mate("classic",{},1,"d8","h4","Play Black. Find the queen check along the open diagonal."), setup:{line:["f3","e5","g4"]}, black:true }
  ]),
  lesson("scholars-mate","Scholar’s mate","A queen and bishop both target f7. Watch that square when the opposing queen comes out early.",[
    { ...mate("classic",{},1,"h5","f7","Find the mate on f7. Make sure the queen has support."), setup:{line:["e4","e5","Bc4","Nc6","Qh5","Nf6"]} }
  ]),
  lesson("two-knights", "Two-knights mate", "Two knights can reach a mating position with help from their king. Against a bare king, two knights generally cannot force that position from ordinary play.", [
    mate("corner-net", {g6:"wK",h6:"wN",e7:"wN",h8:"bK"},1,"h6","f7","The king and one knight already cover the exits. Use the other knight to finish.")
  ]),
  lesson("damiano", "Damiano’s mate", "An advanced pawn can support the queen’s attack near the edge.", [
    mate("pawn-on-g6", {a1:"wK",g6:"wP",h3:"wQ",g8:"bK",f8:"bR"},1,"h3","h7","Bring the queen in next to the king. The g-pawn protects the landing square.")
  ]),
  lesson("epaulette", "Epaulette mate", "The king’s own pieces occupy the squares beside it while a protected queen checks from in front.", [
    mate("rook-shoulders",{f6:"wK",b4:"wQ",e8:"bK",d8:"bR",f8:"bR",f7:"bP"},1,"b4","e7","Both rooks are in the king’s way. Bring your queen to the square your king protects.")
  ]),
  lesson("dovetail", "Dovetail mate", "A queen checks from a neighboring diagonal. Two friendly blockers close the king’s remaining exits.", [
    mate("diagonal-queen",{f3:"wK",h4:"wQ",d5:"bK",c5:"bP",d6:"bP"},1,"h4","e4","Move the queen diagonally next to the king. Your king will guard it.")
  ]),
  lesson("swallows-tail", "Swallow’s-tail mate", "A queen checks from directly in front while two of the king’s pieces block the diagonally backward escapes.", [
    mate("backward-exits",{e3:"wK",g4:"wQ",d5:"bK",c6:"bP",e6:"bP"},1,"g4","d4","Place the queen directly in front of the king. Check the two squares behind it on either diagonal.")
  ]),
  lesson("arabian", "Arabian mate", "The knight supports the mating rook and covers the cornered king’s remaining escape.", [
    mate("corner-knight",{a1:"wK",a7:"wR",f6:"wN",h8:"bK"},1,"a7","h7","Use the knight to protect the rook on the h-file and cover g8.")
  ]),
  lesson("castling-mate","Castling mate","Castling brings the rook onto a line where it can give mate.",[
    mate("rook-to-f-file",{ e1:"wK",h1:"wR",f8:"bK",e8:"bR",g8:"bR",e7:"bP",g7:"bP" },1,"e1","g1","Castle to bring the rook onto the f-file.",{position:{castling:{wK:true}}})
  ]),
  lesson("en-passant-mate","En passant mate","An en passant capture can clear two squares from a checking line.",[
    { ...mate("open-the-rank",{ a5:"wR",f6:"wK",e5:"wP",h5:"bK",h4:"bP",h6:"bP",g4:"bP",d7:"bP" },1,"e5","d6","Black just played d5. Use en passant to clear the rook’s line."),
      setup:{board:{ a5:"wR",f6:"wK",e5:"wP",h5:"bK",h4:"bP",h6:"bP",g4:"bP",d7:"bP" },turn:"b",line:[move("d7","d5")]} }
  ]),
  lesson("lolli","Lolli’s mate","An advanced pawn on f6 protects the queen beside Black’s king.",[
    mate("pawn-support",{ a1:"wK",f6:"wP",h6:"wQ",g8:"bK",h7:"bP" },1,"h6","g7","Put the queen where the advanced pawn can protect it."),
    ...verifiedMatePatterns.find(topic => topic.id === "practice-pattern-lolli").exercises.slice(1)
  ])
] };

const tactics = { id:"tactics", title:"Tactics", lessons:[
  lesson("pins","Pins","An absolute pin means moving the pinned piece would expose its king. A relative pin to a valuable piece can be broken when the trade is worth it.",[
    drill("king-pin",{ a1:"wK",c1:"wR",b4:"wB",c8:"bK",d6:"bN",c7:"bP" },{
      goal:"safeCapture",solution:[move("b4","d6")],instruction:"Take the knight on d6. Can Black’s c-pawn legally recapture?",
      feedback:"The pawn on c7 is pinned to its king. Taking on d6 would expose check from the rook." })
  ]),
  lesson("skewers","Skewers","Attack the king or a more valuable piece first. When it leaves the line, take what was behind it.",[
    drill("rook-line",{b1:"wK",a1:"wR",d6:"bK",h6:"bR"},{
      follow:move("a6","h6"),solution:[move("a1","a6")],
      instruction:"Give a check that makes the king leave the same rank as its rook.",
      feedback:"The king had to leave the sixth rank. The rook behind it was too far away for the king to protect."})
  ]),
  lesson("forks","Forks","Attack two targets with one piece. A check can force the king away before the other target escapes.",[
    drill("knight-fork",{a1:"wK",d5:"wN",g8:"bK",c8:"bQ"},{
      follow:move("e7","c8"),solution:[move("d5","e7")],
      instruction:"Fork the king and queen with your knight.",
      feedback:"The king had to answer the knight’s check. The queen on c8 was attacked at the same time."})
  ]),
  lesson("discovered-attacks","Discovered Attacks","Move the front piece to uncover a threat from a piece behind it. Giving check can make the move forcing.",[
    drill("discover-check",{ a1:"wK",a8:"wR",c8:"wB",h8:"bK" },{
      goal:"check",solution:[move("c8","d7")],instruction:"Move the bishop to uncover an attack on the king." })
  ]),
  lesson("double-check","Double Check","With two separate checks on the king, blocking or taking just one attacker cannot save it.",
    verifiedMatePatterns.find(topic => topic.id === "practice-pattern-double-check").exercises.slice(0, 2)),
  lesson("underpromotion","Underpromotion","A knight promotion can give check on a square a queen cannot attack.",[
    drill("knight-check",{ a1:"wK",e7:"wP",f6:"bK",h6:"bR" },{
      goal:"check",solution:[move("e7","e8","N")],instruction:"Promote to a piece that gives check immediately.",feedback:"The knight on e8 attacks f6. A queen on e8 does not." })
  ]),
  lesson("clearance","Clearance","Moving a friendly piece can open a line for a more dangerous piece behind it.",[
    drill("open-rook-line",{ a1:"wK",a8:"wR",c8:"wB",h8:"bK" },{
      goal:"check",solution:[move("c8","d7")],instruction:"Clear the rook’s line without moving the rook.",feedback:"The bishop leaves the rank, so the rook attacks h8." })
  ]),
  lesson("countercheck","Countercheck","You must answer the attack on your king before your own check counts.",[
    drill("block-with-check",{ e1:"wK",h5:"wQ",e8:"bR",h8:"bK",h7:"bP" },{
      goal:"check",solution:[move("h5","e5")],instruction:"Block the rook’s check and check the black king with the same move." })
  ]),
  lesson("zwischenzug","Zwischenzug","Before you recapture, see whether a check or mate is more urgent.",[
    { id:"mate-before-recapture", setup:{ board:{a1:"wK",a2:"wR",d3:"wB",e4:"wP",c5:"bN",h8:"bK",f7:"bP",g7:"bP",h7:"bP"},
        turn:"b",line:[move("c5","e4")] }, mate:1,
      solution:[move("a2","a8")], instruction:"Black just took on e4. Look for a stronger move before taking the knight back.",
      feedback:"Bxe4 would recover material. Ra8 instead ends the game immediately." }
  ]),
  lesson("x-ray","X-ray","Pieces on the same line can support a later capture, even if a nearer piece blocks the line now.",[
    drill("doubled-rooks",{a1:"wK",d1:"wR",d4:"wR",d5:"bQ",d8:"bR",h7:"bK"},{
      goal:"trade",gain:9,solution:[move("d4","d5")],instruction:"Win the queen. Look all the way down the d-file before you take." })
  ]),
  lesson("deflection","Deflection","Draw a defender away from its job. Here Black’s rook is forced onto a square where White can take it with mate.",[
    { ...backRank.exercises[3], id:"pull-the-rook", instruction:"Force the defending rook off a8 and onto your open line." }
  ]),
  lesson("escaping-with-tempo","Escaping a Threat with Tempo","Move a threatened piece somewhere safe while making a threat that needs an immediate reply.",[
    drill("queen-with-check",{ a1:"wK",d4:"wQ",d8:"bR",h7:"bK" },{
      goal:"escapeTempo",target:"d4",solution:[move("d4","h4")],
      instruction:"The rook attacks your queen. Save the queen and give check.",
      feedback:"The queen moved out of the rook’s path and gave check. Black has to answer before making a new threat." })
  ]),
  lesson("stop-threat","Stopping a Threat Before Attacking","A pawn one step from promotion can matter more than your own attack. Look for a way to stop it first.",[
    drill("block-promotion",{h3:"wK",g1:"wR",h8:"bK",b2:"bP"},{
      goal:"land",target:"b1",solution:[move("g1","b1")],instruction:"Block the passed pawn’s promotion square with your rook.",
      feedback:"Rb1 stops the b-pawn. Black can’t move a pawn straight onto an occupied square." })
  ]),
  lesson("mixed","Mixed Tactics","First check king safety, then see what your opponent can take back.",[
    drill("take-rook",{ a1:"wK",h7:"bK",d4:"wQ",d7:"bR",g4:"bN" },{
      goal:"trade",gain:5,solution:[move("d4","d7")],instruction:"Win at least five points of material." }),
    drill("bishop-guard",{ a1:"wK",h7:"bK",d4:"wQ",d7:"bR",c8:"bB",g4:"bN" },{
      goal:"safeCapture",solution:[move("d4","g4")],instruction:"Find a capture that leaves you ahead after Black’s reply.",
      feedback:"The extra bishop on c8 changes the answer. Qxd7 lets Black take your queen. Qxg4 wins the knight." })
  ])
] };

const ending = (id, title, description, exercises = []) => ({ id, title, lessons: exercises.length ? [lesson(id,title,description,exercises)] : [] });
const endgames = { id:"endgames", title:"Endgames", groups:[
  ending("opposition","Key Squares and Opposition","Your king can escort the pawn by controlling squares in front of it. Occupy those squares before pushing when the defending king can get in front.",[
    drill("escort",{c6:"wK",b6:"wP",a8:"bK"},{playout:"win",instruction:"Win from here. Keep your king near the pawn and escort it to promotion."})
  ]),
  ending("pawn-endings","Pawn Endgames","Compare how many moves the pawn needs to promote with how many the king needs to reach it.",[
    drill("outside-passer",{c6:"wK",a7:"wP",h8:"bK"},{playout:"win",conversion:true,instruction:"Promote safely to a queen or rook. Either promotion reaches a won bare-king ending."})
  ]),
  ending("minor-endings","Minor-Piece Endgames","With the wrong-colored bishop and a rook pawn, the defending king can hold the corner.",[
    drill("wrong-bishop",{c6:"wK",c1:"wB",a7:"wP",a8:"bK"},{setup:{board:{c6:"wK",c1:"wB",a7:"wP",a8:"bK"},turn:"b"},black:true,playout:"draw",instruction:"Hold the draw as Black. Find the capture that leaves White with only a bishop."})
  ]),
  ending("rook-endings","Rook Endgames","An active rook can cut the king off and force a win even when the opponent has pawns.",[
    drill("edge-cutoff",{ f6:"wK",a1:"wR",g8:"bK",a3:"bP" },{playout:"win",instruction:"Win from here. Use the rook behind the passed a-pawn, then coordinate with your king."})
  ]),
  ending("queen-endings","Queen Endgames","Check whether a queen trade gives you a winning pawn ending before simplifying.",[
    drill("queen-trade",{b6:"wK",f4:"wQ",a7:"wP",h7:"bK",f8:"bQ"},{playout:"win",instruction:"Win from here. Look for a way to simplify or use the advanced a-pawn."})
  ]),
  ending("mixed-endings","Mixed-Material Endgames","Watch checks and promotion threats when material is unbalanced.",[
    drill("stop-the-pawn",{c6:"wK",h5:"wQ",a8:"bK",g3:"bR",b2:"bP"},{playout:"win",instruction:"Win from here. Account for the pawn on b2 before chasing the king."})
  ]),
  ending("conversion","Practical Conversion and Defense","Give back material if it leaves the opponent without enough pieces to mate.",[
    drill("simplify-to-draw",{a1:"wK",d4:"wN",h8:"bK",f5:"bB"},{playout:"draw",instruction:"Hold the draw. Find a way to reduce the position to insufficient material."})
  ])
] };

function expandGroup(group) {
  const discovered = [
    ...verifiedMatePatterns.find(topic => topic.id === "practice-pattern-discovered-check").exercises,
    ...expandedPracticeExercises["practice-pattern-discovered-check"]
  ];
  const doubleCheck = [
    ...verifiedMatePatterns.find(topic => topic.id === "practice-pattern-double-check").exercises.slice(2),
    ...expandedPracticeExercises["practice-pattern-double-check"]
  ];
  const seedExercises = {
    "practice-discovered-attacks": discovered,
    "practice-clearance": discovered,
    "practice-double-check": doubleCheck
  };
  const mixedSources = [
    ["practice-pins", "Win material by taking a piece that cannot be profitably recaptured."],
    ["practice-skewers", "Find a forcing move that wins material on the following turn."],
    ["practice-stop-threat", "Neutralize the most urgent threat."],
    ["practice-underpromotion", "Find a promotion that gives check."],
    ["practice-countercheck", "Escape check and leave your opponent under attack."],
    ["practice-zwischenzug", "Look for a forced mate before recapturing."],
    ["practice-x-ray", "Win material after accounting for recaptures."],
    ["practice-forks", "Find a forcing line that wins the queen."]
  ];
  const instruction = {
    "practice-discovered-attacks": "Find a mating line by uncovering a check.",
    "practice-clearance": "Find the move that clears a line for another piece to give check.",
    "practice-double-check": "Find a mating line using double check."
  };
  return {
    ...group,
    groups: group.groups?.map(expandGroup),
    lessons: group.lessons?.map(lesson => {
      const extra = lesson.id === "practice-mixed" ? mixedSources.map(([source, instruction], index) => ({
        ...expandedPracticeExercises[source][0], id: "extra-" + index, instruction
      })) : expandedPracticeExercises[lesson.id] ?? [];
      const seeds = (seedExercises[lesson.id] ?? []).map(exercise =>
        ({ ...exercise, id: "motif-" + exercise.id, instruction: instruction[lesson.id] }));
      const exercises = [...lesson.exercises, ...extra, ...seeds].slice(0, 10);
      if (lesson.id === "practice-back-rank") exercises.push(backRankDefense);
      return { ...lesson, exercises };
    })
  };
}

export const learnPractice = [
  { id:"checkmates", title:"Checkmates", groups:[
    { id:"piece-checkmates", title:"Piece Checkmates", lessons:bareKingLessons },
    patterns
  ] },
  tactics,
  endgames
].map(expandGroup);
