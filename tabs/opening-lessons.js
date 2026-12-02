// Every lesson edge is authored as SAN and a position-specific explanation.
// The rules engine resolves SAN to a legal move and returns its coordinates.
const notes = text => text.trim().split("\n").map(row => {
  const divider = row.indexOf("|");
  return { san: row.slice(0, divider), reason: row.slice(divider + 1) };
});

const e4 = notes(`e4|Control d5 and open the bishop’s route from f1.`);
const openGame = [...e4, ...notes(`
e5|Control d4. If White advances there now, the e5 pawn can take it.
Nf3|Attack the e5 pawn while developing the knight.
Nc6|Develop a knight that defends the e5 pawn.
`)];
const italian = [...openGame, ...notes(`Bc4|Attack f7 along the open diagonal. Black’s king defends that pawn.`)];
const piano = [...italian, ...notes(`Bc5|Develop with a clear line to f2. White can build with d3, prepare d4 with c3, or offer b4.`)];
const knights = [...italian, ...notes(`Nf6|Attack e4. With Black’s bishop still on f8, White can add pressure on f7 with Ng5.`)];
const spanish = [...openGame, ...notes(`Bb5|Pressure the c6 knight defending e5. Removing that defender still leaves White to calculate whether taking e5 is safe.`)];
const morphy = [...spanish, ...notes(`a6|Attack the bishop and ask White to trade on c6 or retreat to a4.`)];
const spanishCastle = [...morphy, ...notes(`
Ba4|Keep the bishop and its pressure on Nc6.
Nf6|Develop and attack the e4 pawn.
O-O|Castle so the rook can soon defend e4 from e1.
`)];
const sicilian = [...e4, ...notes(`c5|Control d4 with the c-pawn. An exchange on d4 can leave Black a half-open c-file and White a central knight.`)];
const openSicilian = [...sicilian, ...notes(`
Nf3|Develop and prepare d4.
d6|Control e5 and open the c8 bishop’s diagonal.
d4|Challenge the c5 pawn and open the center.
cxd4|Exchange the c-pawn for White’s d-pawn.
Nxd4|Take back with the knight, putting it in the center.
Nf6|Develop with an attack on e4.
Nc3|Develop the b1 knight and defend e4.
`)];
const french = [...e4, ...notes(`
e6|Prepare to support d5. The pawn on e6 limits the c8 bishop’s diagonal.
d4|Build a two-pawn center and open the c1 bishop’s diagonal.
d5|Attack e4 with support from the e6 pawn.
`)];
const queensGambit = notes(`
d4|Control e5 and open the c1 bishop’s diagonal.
d5|Control e4 and open the c8 bishop’s diagonal.
c4|Challenge d5 and offer the c-pawn.
`);
const declined = [...queensGambit, ...notes(`e6|Support d5. The c8 bishop will need another route out.`)];
const declinedKnights = [...declined, ...notes(`
Nc3|Add pressure to d5.
Nf6|Bring out the knight and give the d5 pawn another defender.
`)];

function family(id, title, main, recognition, lines) {
  return { id, title, lines: [{ id: id + "-main", title, edges: main, jump: 0, decision: main.length - 1, recognition }, ...lines] };
}
function line(id, title, shared, text, recognition, { jump = shared.length, decision = jump, plan } = {}) {
  return { id, title, edges: [...shared, ...notes(text)], jump, decision, recognition, plan };
}

export const openingFamilies = [
  family("italian", "Italian Game", italian, { 5: "Italian Game" }, [
    line("pianissimo", "Giuoco Pianissimo", piano, `
d3|Support e4 and open a diagonal for the c1 bishop.
Nf6|Attack e4 before White opens the center.
O-O|Secure the king before a central exchange.
d6|Support e5 and free the c8 bishop.
c3|Support a future d4 and leave c2 available for the bishop.
O-O|Castle and place the rook on f8.
Re1|Support the e4 pawn from behind.
a6|Make a7 available as a bishop retreat.
Bb3|Keep the diagonal toward f7 and clear c4.
Ba7|Keep the bishop on the diagonal toward f2.
h3|Control g4, where Black’s bishop could pin Nf3.
Re8|Back the e5 pawn from e8.
Nbd2|Develop the b1 knight with a possible route through f1.
Be6|Attack the bishop on b3.
Bc2|Save the bishop. White’s pawn on d3 currently blocks the diagonal toward h7.
d5|Attack e4 and challenge the center before White plays d4.
`, { 6: "Italian Game → Giuoco Piano", 7: "Italian Game → Giuoco Pianissimo" }),
    line("classical-italian", "Giuoco Piano, Classical Variation", piano, `
c3|Prepare d4 immediately, with a pawn that can recapture there.
Nf6|Attack e4 before White advances.
d4|Attack both the bishop on c5 and the e5 pawn.
exd4|Take the d-pawn and remove its attack on Bc5.
cxd4|Restore a pawn on d4 and attack the bishop again.
Bb4+|Retreat with check so White must respond.
Bd2|Block the check and attack the bishop on b4.
Bxd2+|Trade bishops with check.
Nbxd2|Recapture with the b1 knight and develop it.
`, { 8: "Giuoco Piano → Classical Variation" }),
    line("knight-attack", "Two Knights Defense, Knight Attack", knights, `
Ng5|Add the knight to the bishop’s attack on f7.
d5|Attack Bc4 and block its diagonal to f7.
exd5|Take the d-pawn. White’s own pawn now blocks the bishop’s line to f7.
Na5|Attack the bishop on c4 with the c6 knight.
Bb5+|Save the bishop with check along b5–c6–d7–e8.
c6|Block the check and attack Bb5 and the pawn on d5.
dxc6|Take the blocking pawn on c6.
bxc6|Recapture with the b-pawn, attacking Bb5.
Be2|Save the bishop and keep it available for kingside defense.
h6|Attack the knight on g5.
`, { 6: "Italian Game → Two Knights Defense", 7: "Two Knights Defense → Knight Attack" }, { jump: 5, decision: 6 }),
    line("evans", "Evans Gambit, Accepted", piano, `
b4|Offer the pawn to draw the bishop onto b4, where c3 can attack it.
Bxb4|Take the offered pawn and enter the accepted line.
c3|Attack Bb4 and prepare d4.
Ba5|Save the bishop on a5.
d4|Attack e5 and open the c1 bishop’s diagonal.
exd4|Exchange on d4 and open the center.
O-O|Secure the king before continuing central play.
d6|Control e5 and open the c8 bishop’s diagonal.
cxd4|Restore the central pawns on d4 and e4. White has central space for the gambit pawn.
`, { 7: "Italian Game → Evans Gambit", 8: "Evans Gambit → Accepted" })
  ]),
  family("ruy", "Ruy Lopez", spanish, { 5: "Ruy Lopez" }, [
    line("chigorin", "Closed Ruy Lopez, Chigorin Defense", spanishCastle, `
Be7|Clear f8 for castling and enter the Closed branch.
Re1|Give e4 rook support.
b5|Attack Ba4 and gain queenside space.
Bb3|Retreat and keep the diagonal toward f7.
d6|Defend e5 and free the c8 bishop.
c3|Prepare d4 and clear c2 for the bishop.
O-O|Castle and bring the rook to f8.
h3|Control g4 and reduce opportunities to pin Nf3.
Na5|Attack Bb3 and clear c6 for the c-pawn. This is the Chigorin decision.
Bc2|Keep the bishop on the diagonal toward h7.
c5|Use the cleared c-pawn to control d4.
d4|Attack both e5 and c5.
Qc7|Support c5 and d6. The d6 pawn blocks the queen’s diagonal to e5.
Nbd2|Develop the b1 knight with a possible route through f1.
`, { 6: "Ruy Lopez → Morphy Defense", 10: "Ruy Lopez → Closed Variation", 18: "Closed Ruy Lopez → Chigorin Defense" }, { decision: 17 }),
    line("berlin", "Berlin Defense, Berlin Endgame", spanish, `
Nf6|Attack e4 immediately and enter the Berlin Defense.
O-O|Castle before opening the center.
Nxe4|Take e4 and test White’s central response.
d4|Attack e5 and prepare to open the d-file.
Nd6|Retreat while attacking Bb5.
Bxc6|Trade the bishop for the knight.
dxc6|Open the d-file and accept doubled c-pawns.
dxe5|Recover a pawn and attack Nd6.
Nf5|Save the attacked knight.
Qxd8+|Take the queen along the clear d-file. Black must answer the check.
Kxd8|Recapture with the king. Black loses castling rights and reaches the Berlin Endgame.
`, { 6: "Ruy Lopez → Berlin Defense", 16: "Berlin Defense → Berlin Endgame" }),
    line("spanish-exchange", "Ruy Lopez, Exchange Variation", morphy, `
Bxc6|Take the knight that protects Black’s e5 pawn.
dxc6|Keep both bishops and accept doubled c-pawns.
O-O|Secure White’s king on g1.
f6|Give e5 pawn support and vacate f7.
d4|Attack e5 with another pawn.
exd4|Exchange the e-pawn for the d-pawn.
Nxd4|Recapture and centralize the f3 knight.
`, { 7: "Ruy Lopez → Exchange Variation" }),
    line("spanish-open", "Ruy Lopez, Open Variation", spanishCastle, `
Nxe4|Take the pawn while White’s rook is still on f1.
d4|Attack e5 and free the c1 bishop.
b5|Gain time by attacking Ba4.
Bb3|Save the bishop and keep the diagonal toward f7.
d5|Support the knight on e4 and free the c8 bishop.
dxe5|Recover a pawn on e5.
Be6|Develop and support d5.
`, { 10: "Ruy Lopez → Open Variation" })
  ]),
  family("sicilian", "Sicilian Defense", sicilian, { 2: "Sicilian Defense" }, [
    line("najdorf", "Najdorf, English Attack", openSicilian, `
a6|Control b5 and prepare to expand with …b5.
Be3|Clear c1 for queenside castling and start the English Attack setup.
e5|Attack Nd4 and claim space.
Nb3|Save the knight and control a5 and c5.
Be6|Develop and control d5, which the e-pawn no longer controls.
f3|Support e4 and prepare a later g4.
Be7|Clear f8 for castling.
Qd2|Clear d1 for queenside castling and back Be3.
O-O|Place Black’s king on g8.
O-O-O|Put the king on c1 and the rook on d1.
Nbd7|Develop the b8 knight and support Nf6.
g4|Prepare g5 against Nf6.
b5|Prepare …b4 against Nc3 near White’s king. Both sides are racing on opposite wings.
`, { 9: "Open Sicilian", 10: "Sicilian Defense → Najdorf", 11: "Najdorf → English Attack" }),
    line("dragon", "Dragon, Yugoslav Attack", openSicilian, `
g6|Make room on g7 so the bishop can develop there.
Be3|Free c1 for castling.
Bg7|Develop onto the long diagonal, currently blocked by Black’s Nf6.
f3|Reinforce e4 and control g4.
O-O|Castle behind the bishop on g7.
Qd2|Clear d1 and prepare Bh6 to challenge Bg7.
Nc6|Develop and attack Nd4.
Bc4|Put pressure on f7 and control d5.
Bd7|Develop and free c8 for a rook.
O-O-O|Move White’s king to the queenside.
Rc8|Use the half-open c-file to pressure the queenside. The Najdorf sample uses …b5–b4 instead.
`, { 10: "Sicilian Defense → Dragon", 14: "Dragon → Yugoslav Attack" }),
    line("richter-rauzer", "Classical Sicilian, Richter–Rauzer Attack", openSicilian, `
Nc6|Bring out the b8 knight and attack White’s knight on d4.
Bg5|Attack Nf6 and enter the Richter–Rauzer Attack.
e6|Control d5 and open the f8 bishop’s diagonal.
Qd2|Clear d1 for queenside castling.
Be7|Support Nf6 and clear f8.
O-O-O|Put the king on c1 and the rook on d1.
O-O|Castle on the opposite wing and bring the rook to f8.
`, { 10: "Sicilian Defense → Classical Sicilian", 11: "Classical Sicilian → Richter–Rauzer Attack" }),
    line("alapin", "Alapin Variation", sicilian, `
c3|Prepare d4 with c-pawn support.
d5|Attack e4 before White forms a two-pawn center.
exd5|Exchange the e-pawn for Black’s d-pawn.
Qxd5|Recapture and look down the d-file.
d4|Claim the center and attack c5.
Nc6|Develop and pressure d4.
Nf3|Defend d4 with the knight.
Bg4|Pin Nf3 to the queen on d1. Moving the knight off that diagonal can expose the queen. The pin is to the queen, so it does not automatically make knight moves illegal.
`, { 3: "Sicilian Defense → Alapin Variation" })
  ]),
  family("french", "French Defense", french, { 2: "French Defense" }, [
    line("milner-barry", "Advance Variation, Milner–Barry Gambit", french, `
e5|Gain space, control f6, and leave d4 as the base of the pawn chain.
c5|Attack the base of White’s chain on d4.
c3|Give d4 pawn support.
Nc6|Attack both d4 and e5.
Nf3|Add a defender to d4.
Qb6|Attack b2 and line up against d4. Black’s c5 pawn currently blocks that diagonal.
Bd3|Develop toward h7 and clear f1 for castling.
cxd4|Exchange on d4 and clear c5 for the queen’s diagonal.
cxd4|Restore a pawn on d4.
Bd7|Develop the light-squared bishop and support Nc6.
O-O|Castle while offering the d4 pawn for activity.
Nxd4|Accept the offer with the c6 knight.
Nxd4|Trade the f3 knight for Black’s knight.
Qxd4|Recapture and keep the extra pawn.
Nc3|Develop the b1 knight. White has activity and Black’s queen is exposed in the center.
`, { 5: "French Defense → Advance Variation", 11: "French Advance → Milner–Barry Gambit", 15: "Milner–Barry Gambit → Main Line" }),
    line("french-exchange", "French Defense, Exchange Variation", french, `
exd5|Trade the e-pawn for Black’s d-pawn.
exd5|Recapture with the e-pawn, opening the e-file and creating a symmetrical center.
Nf3|Develop and control e5.
Nf6|Develop and control e4.
Bd3|Aim toward h7 and clear the castling path.
Bd6|Aim toward h2 and clear Black’s castling path.
O-O|Secure White’s king and activate the rook.
O-O|Secure Black’s king and activate the rook.
Re1|Use the open e-file created on move three.
`, { 5: "French Defense → Exchange Variation" }),
    line("tarrasch", "Tarrasch Variation, Open System", french, `
Nd2|Defend e4 while keeping the c-pawn free to move.
c5|Attack d4 and enter the Open System.
exd5|Exchange White’s e-pawn for the d-pawn.
exd5|Recapture and retain central pawns on c5 and d5.
Ngf3|Develop the g1 knight and support d4.
Nc6|Develop the b8 knight and pressure d4.
Bb5|Pin Nc6 to the king on e8.
Bd6|Develop toward h2 and clear f8.
O-O|Secure White’s king with the center available for exchanges.
`, { 5: "French Defense → Tarrasch Variation", 6: "Tarrasch Variation → Open System" }),
    line("winawer", "Winawer Variation, Poisoned Pawn", french, `
Nc3|Develop a defender of e4 and leave Black to choose a variation.
Bb4|Pin the knight to the king. Moving it would expose check.
e5|Gain space and control f6.
c5|Attack the base of the chain on d4.
a3|Ask the bishop to retreat or trade.
Bxc3+|Take the knight with check.
bxc3|Recapture, keeping both bishops and accepting doubled c-pawns.
Ne7|Develop the g8 knight while avoiding f6, which White controls.
Qg4|Attack g7.
Qc7|Aim the queen toward c3. Black can attack on that side if White takes the kingside pawns.
Qxg7|Take the pawn and threaten to win the rook on h8.
Rg8|Save the rook and attack the queen.
Qxh7|Move the queen away while taking another pawn.
cxd4|Capture on d4 and open the queen’s line from c7 to c3.
`, { 6: "French Defense → Winawer Variation", 14: "Winawer Variation → Poisoned Pawn" })
  ]),
  family("queens-gambit", "Queen’s Gambit", queensGambit, { 3: "Queen’s Gambit" }, [
    line("orthodox", "Queen’s Gambit Declined, Orthodox Defense", declinedKnights, `
Bg5|Pin Nf6 to the queen on d8.
Be7|Put the bishop between the knight and queen, and clear f8 for castling.
e3|Defend d4 and free the f1 bishop.
O-O|Secure Black’s king.
Nf3|Reinforce d4 and control e5.
Nbd7|Develop the b8 knight and support Nf6, completing the Orthodox setup here.
Rc1|Put the rook on the c-file for future exchanges.
c6|Add pawn support to d5.
Bd3|Develop toward h7 and clear the castling path.
dxc4|Take on c4 and draw the bishop away from d3.
Bxc4|Recover the pawn and aim toward f7.
Nd5|Centralize the knight and uncover Be7’s attack on Bg5.
Bxe7|Trade bishops while the capture is available.
Qxe7|Recapture and clear d8 for a rook.
O-O|Secure White’s king.
Nxc3|Trade the d5 knight for the c3 knight.
Rxc3|Recapture and keep the rook active on the c-file.
`, { 4: "Queen’s Gambit → Declined", 12: "Queen’s Gambit Declined → Orthodox Defense" }, { jump: 3 }),
    line("qgd-exchange", "Queen’s Gambit Declined, Exchange Variation", declinedKnights, `
cxd5|Trade the c-pawn for Black’s d-pawn.
exd5|Recapture and give White a half-open c-file and Black a half-open e-file.
Bg5|Pin Nf6 to the queen.
c6|Reinforce d5 and establish the Carlsbad pawn structure.
Qc2|Aim toward g6 and prepare a battery with Bd3.
Be7|Break the pin to the queen.
e3|Support d4 and free the f1 bishop.
Nbd7|Develop the b8 knight and support Nf6.
Bd3|Develop toward h7.
O-O|Secure Black’s king.
Nf3|Develop and control e5. A future b4–b5 can challenge the c6 support pawn.
`, { 7: "Queen’s Gambit Declined → Exchange Variation" }, { plan: ["b4", "b5", "c6"] }),
    line("qga", "Queen’s Gambit Accepted, Classical Defense", queensGambit, `
dxc4|Take the offered pawn and leave d5.
Nf3|Control e5 while developing.
Nf6|Control e4 while developing.
e3|Open the f1 bishop’s route to c4.
e6|Free the f8 bishop and prepare central counterplay.
Bxc4|Recover the pawn while developing.
c5|Challenge d4 with the c-pawn.
O-O|Secure White’s king.
a6|Make it easier to play …b5 next, which would push the bishop off c4.
Qe2|Support a future e4 and move the queen off the d-file.
b5|Attack Bc4 and open b7 for the light-squared bishop.
Bb3|Retreat and keep the diagonal toward f7.
`, { 4: "Queen’s Gambit → Accepted", 10: "Queen’s Gambit Accepted → Classical Defense" }),
    line("slav", "Slav Defense, Czech Variation", queensGambit, `
c6|Support d5 and preserve the c8 bishop’s route to f5.
Nf3|Support d4 and control e5.
Nf6|Support d5 and control e4.
Nc3|Add pressure to d5.
dxc4|Take on c4 with the d-pawn.
a4|Control b5 so Black has a harder time holding c4 with …b5.
Bf5|Get the bishop out before playing …e6. From f5 it controls e4.
e3|Free the f1 bishop to recover on c4.
e6|Free the f8 bishop and defend Bf5.
Bxc4|Recover the pawn with development.
Bb4|Pin Nc3 to the king on e1.
O-O|Move the king away from e1 and lift the pin.
`, { 4: "Queen’s Gambit → Slav Defense", 10: "Slav Defense → Czech Variation" })
  ])
];

export const openingLines = openingFamilies.flatMap(group =>
  group.lines.map(lesson => ({ ...lesson, family: group.id })));

export const openingDecisions = new Map([
  ["e4", "…e5 contests d4 directly. …c5 contests d4 from the flank. …e6 prepares to challenge e4 with …d5."],
  ["e4 e5 Nf3 Nc6", "Bc4 attacks f7 and enters the Italian. Bb5 pressures the defender of e5 and enters the Ruy Lopez."],
  ["e4 e5 Nf3 Nc6 Bc4", "…Bc5 attacks f2. …Nf6 attacks e4 and gives White the option of Ng5."],
  ["e4 e5 Nf3 Nc6 Bc4 Bc5", "d3 supports e4 before the center opens. c3 prepares d4 right away. b4 offers a pawn to gain time."],
  ["e4 e5 Nf3 Nc6 Bb5", "…a6 attacks Bb5 and enters the Morphy Defense. …Nf6 attacks e4 and enters the Berlin."],
  ["e4 e5 Nf3 Nc6 Bb5 a6", "Bxc6 removes the defender of e5. Ba4 keeps the bishop and maintains pressure on Nc6."],
  ["e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O", "…Be7 prepares castling in the Closed Variation. …Nxe4 takes the pawn in the Open Variation."],
  ["e4 c5", "Nf3 prepares the Open Sicilian with d4. c3 prepares d4 with pawn support in the Alapin."],
  ["e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3", "…a6 controls b5. …g6 makes room for the bishop on g7. …Nc6 immediately attacks Nd4."],
  ["e4 e6 d4 d5", "e5 locks the center. exd5 opens it after the recapture. Nd2 leaves the c-pawn free. Nc3 develops and allows the Winawer pin."],
  ["d4 d5 c4", "…e6 supports d5 with the e-pawn. …dxc4 takes the offered pawn. …c6 supports d5 and leaves the c8 bishop’s route open."],
  ["d4 d5 c4 e6 Nc3 Nf6", "Bg5 pins the knight and can lead to the Orthodox setup. cxd5 starts the Exchange Variation."]
]);

const pieceNames = { P: "pawn", N: "knight", B: "bishop", R: "rook", Q: "queen", K: "king" };
export const moveKey = move => move.from + move.to + (move.promotion ?? "");

export async function buildOpeningTree(tools) {
  const lines = new Map();
  const positions = new Map();
  function position(key) {
    if (!positions.has(key)) positions.set(key, { edges: new Map() });
    return positions.get(key);
  }
  for (const lesson of openingLines) {
    const { frames: data } = await tools.run("courseLesson", { opening: true, line: lesson.edges.map(edge => edge.san) });
    const frames = Object.values(data);
    const edges = lesson.edges.map(({ reason }, index) => {
      const before = frames[index];
      const after = frames[index + 1];
      const { move, san } = after;
      const piece = pieceNames[before.state.board[move.from][1]];
      const attack = new Set(Object.values(after.attacks[move.to] ?? {}));
      const namedSquares = reason.match(/\b[a-h][1-8]\b/g) ?? [];
      const immediate = /attack|pressure|control|defend|support|pin/i.test(reason) && !/currently block/i.test(reason) ?
        namedSquares.filter(square => attack.has(square)) : [];
      const plan = /prepare|future|possible route/i.test(reason) ? namedSquares.filter(square => !immediate.includes(square)) : [];
      const instruction = move.special?.startsWith("castle") ? `Castle ${san.startsWith("O-O-O") ? "queenside" : "kingside"} with the king.` :
        `Move the ${piece} from ${move.from} to ${move.to}.`;
      return { move, san, reason, instruction, immediate, plan };
    });
    const compiled = { ...lesson, frames, edges };
    lines.set(lesson.id, compiled);
    for (const [index, edge] of edges.entries()) {
      const root = position(frames[index].key);
      const key = moveKey(edge.move);
      if (!root.edges.has(key)) root.edges.set(key, { ...edge, choices: [] });
      root.edges.get(key).choices.push({ id: lesson.id, index });
      const comparison = openingDecisions.get(edges.slice(0, index).map(item => item.san).join(" "));
      if (comparison) root.comparison = comparison;
    }
    for (const [ply, label] of Object.entries(lesson.recognition)) {
      const root = position(frames[ply].key);
      if (!root.recognition || Number(ply) >= root.recognition.ply) root.recognition = { label, ply: Number(ply) };
    }
  }
  return { lines, positions };
}
