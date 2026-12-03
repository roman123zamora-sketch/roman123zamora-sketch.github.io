// Every lesson edge is authored as SAN and a position-specific explanation.
// The rules engine resolves SAN to a legal move and returns its coordinates.
const notes = text => text.trim().split("\n").map(row => {
  const divider = row.indexOf("|");
  return { san: row.slice(0, divider), reason: row.slice(divider + 1) };
});

const e4 = notes(`e4|Control d5 and open the bishop’s route from f1.`);
const openGame = [...e4, ...notes(`
e5|Control d4. If White advances there now, the e5 pawn can take it.
Nf3|Bring the knight out to attack the pawn on e5.
Nc6|Bring a knight out to guard the pawn on e5.
`)];
const italian = [...openGame, ...notes(`Bc4|Attack f7 along the open diagonal. Black’s king defends that pawn.`)];
const piano = [...italian, ...notes(`Bc5|Bring the bishop out to attack the pawn on f2.`)];
const knights = [...italian, ...notes(`Nf6|Attack e4. White can also move a knight to g5 to attack f7.`)];
const spanish = [...openGame, ...notes(`Bb5|Attack the knight on c6, which guards the pawn on e5.`)];
const morphy = [...spanish, ...notes(`a6|Attack the bishop and ask White to trade on c6 or move back to a4.`)];
const spanishCastle = [...morphy, ...notes(`
Ba4|Keep attacking the knight on c6 with the bishop.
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
Nc3|Develop the knight on b1 and defend e4.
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

function family(id, title, side, main, recognition, lines) {
  return { id, title, side, lines: [{ id: id + "-main", title, edges: main, jump: 0, decision: main.length - 1, recognition }, ...lines] };
}
function line(id, title, shared, text, recognition, { jump = shared.length, decision = jump, plan } = {}) {
  return { id, title, edges: [...shared, ...notes(text)], jump, decision, recognition, plan };
}

const caro = [...e4, ...notes(`
c6|Prepare a pawn move to d5 with support from the c-pawn.
d4|Build a strong pawn center.
d5|Challenge e4 with support from c6.
`)];
const caroExchange = [...caro, ...notes(`
exd5|Trade the e-pawn for Black’s d-pawn.
cxd5|Take back and leave Black with no pawn on the c-file.
`)];
const london = [...queensGambit.slice(0, 2), ...notes(`Bf4|Bring the bishop out before playing e3 so the pawn won’t block it.`)];
const indian = [...queensGambit.slice(0, 1), ...notes(`Nf6|Control e4 without committing a central pawn.`)];
const kingsIndian = [...indian, ...notes(`c4|Take more space in the center and control d5.
g6|Prepare to develop the bishop on g7.`)];
const kingsIndianCenter = [...kingsIndian, ...notes(`
Nc3|Support e4 with the queenside knight.
Bg7|Put the bishop on the long diagonal. Black’s own knight currently blocks it on f6.
e4|Build a strong pawn center.
d6|Control e5 and give the c8 bishop a route out.
`)];
const nimzo = [...indian, ...notes(`
c4|Control d5 with the c-pawn.
e6|Open a route for the bishop to b4.
Nc3|Develop the knight and support e4.
Bb4|Pin the knight to the king, preventing it from moving.
`)];
const english = notes(`c4|Control d5 from the side and leave the d-pawn flexible.`);
const reversedSicilian = [...english, ...notes(`
e5|Take space in the center. The pawn structure resembles a Sicilian with colors reversed.
Nc3|Develop and add control of d5.
Nf6|Develop while controlling e4 and d5.
`)];

export const openingFamilies = [
  family("italian", "Italian Game", "w", italian, { 5: "Italian Game" }, [
    line("pianissimo", "Giuoco Pianissimo", piano, `
d3|Support e4 and open a diagonal for the c1 bishop.
Nf6|Attack e4 before White opens the center.
O-O|Get your king to safety before a trade in the center.
d6|Support e5 and free the c8 bishop.
c3|Support a future d4 and leave c2 available for the bishop.
O-O|Castle and place the rook on f8.
Re1|Support the e4 pawn from behind.
a6|Make a7 available as a bishop move back.
Bb3|Keep the diagonal toward f7 and clear c4.
Ba7|Keep the bishop on the diagonal toward f2.
h3|Control g4, where Black’s bishop could pin the knight on f3.
Re8|Back the e5 pawn from e8.
Nbd2|Develop the knight on b1 with a possible route through f1.
Be6|Attack the bishop on b3.
Bc2|Save the bishop. White’s pawn on d3 currently blocks the diagonal toward h7.
d5|Attack e4 and challenge the center before White plays d4.
`, { 6: "Italian Game → Giuoco Piano", 7: "Italian Game → Giuoco Pianissimo" }),
    line("classical-italian", "Giuoco Piano, Classical Variation", piano, `
c3|Prepare d4 immediately, with a pawn that can take back there.
Nf6|Attack e4 before White advances.
d4|Attack both the bishop on c5 and the e5 pawn.
exd4|Take the d-pawn and remove its attack on the bishop on c5.
cxd4|Restore a pawn on d4 and attack the bishop again.
Bb4+|Move back with check so White must respond.
Bd2|Block the check and attack the bishop on b4.
Bxd2+|Trade bishops with check.
Nbxd2|Take back with the knight on b1 and develop it.
`, { 8: "Giuoco Piano → Classical Variation" }),
    line("knight-attack", "Two Knights Defense, Knight Attack", knights, `
Ng5|Add the knight to the bishop’s attack on f7.
d5|Attack the bishop on c4 and block its diagonal to f7.
exd5|Take the d-pawn. White’s own pawn now blocks the bishop’s line to f7.
Na5|Attack the bishop on c4 with the knight on c6.
Bb5+|Save the bishop with check along b5–c6–d7–e8.
c6|Block the check and attack the bishop on b5 and the pawn on d5.
dxc6|Take the blocking pawn on c6.
bxc6|Take back with the b-pawn, attacking the bishop on b5.
Be2|Save the bishop and keep it available for kingside defense.
h6|Attack the knight on g5.
`, { 6: "Italian Game → Two Knights Defense", 7: "Two Knights Defense → Knight Attack" }, { jump: 5, decision: 6 }),
    line("evans", "Evans Gambit, Accepted", piano, `
b4|Offer the pawn to draw the bishop onto b4, where c3 can attack it.
Bxb4|Take the offered pawn and enter the accepted line.
c3|Attack the bishop on b4 and prepare d4.
Ba5|Save the bishop on a5.
d4|Attack e5 and open the c1 bishop’s diagonal.
exd4|Exchange on d4 and open the center.
O-O|Get your king to safety before continuing central play.
d6|Control e5 and open the c8 bishop’s diagonal.
cxd4|Restore the central pawns on d4 and e4. White has space in the center for the gambit pawn.
`, { 7: "Italian Game → Evans Gambit", 8: "Evans Gambit → Accepted" })
  ]),
  family("ruy", "Ruy Lopez", "w", spanish, { 5: "Ruy Lopez" }, [
    line("chigorin", "Closed Ruy Lopez, Chigorin Defense", spanishCastle, `
Be7|Clear f8 for castling and enter the Closed branch.
Re1|Give e4 rook support.
b5|Attack the bishop on a4 and gain queenside space.
Bb3|Move back and keep the diagonal toward f7.
d6|Defend e5 and free the c8 bishop.
c3|Prepare d4 and clear c2 for the bishop.
O-O|Castle and bring the rook to f8.
h3|Control g4 and reduce opportunities to pin the knight on f3.
Na5|Attack the bishop on b3 and clear c6 for the c-pawn. This is the Chigorin decision.
Bc2|Keep the bishop on the diagonal toward h7.
c5|Use the cleared c-pawn to control d4.
d4|Attack both e5 and c5.
Qc7|Support c5 and d6. The d6 pawn blocks the queen’s diagonal to e5.
Nbd2|Develop the knight on b1 with a possible route through f1.
`, { 6: "Ruy Lopez → Morphy Defense", 10: "Ruy Lopez → Closed Variation", 18: "Closed Ruy Lopez → Chigorin Defense" }, { decision: 17 }),
    line("berlin", "Berlin Defense, Berlin Endgame", spanish, `
Nf6|Attack e4 immediately and enter the Berlin Defense.
O-O|Castle before opening the center.
Nxe4|Take e4 and test White’s central response.
d4|Attack e5 and prepare to open the d-file.
Nd6|Move back while attacking the bishop on b5.
Bxc6|Trade the bishop for the knight.
dxc6|Open the d-file and accept two pawns on the c-file.
dxe5|Recover a pawn and attack the knight on d6.
Nf5|Save the attacked knight.
Qxd8+|Take the queen along the clear d-file. Black must answer the check.
Kxd8|Take back with the king. Black loses castling rights and reaches the Berlin Endgame.
`, { 6: "Ruy Lopez → Berlin Defense", 16: "Berlin Defense → Berlin Endgame" }),
    line("spanish-exchange", "Ruy Lopez, Exchange Variation", morphy, `
Bxc6|Take the knight that protects Black’s e5 pawn.
dxc6|Keep both bishops and accept two pawns on the c-file.
O-O|Secure White’s king on g1.
f6|Give e5 pawn support and clear f7.
d4|Attack e5 with another pawn.
exd4|Exchange the e-pawn for the d-pawn.
Nxd4|Take back and centralize the knight on f3.
`, { 7: "Ruy Lopez → Exchange Variation" }),
    line("spanish-open", "Ruy Lopez, Open Variation", spanishCastle, `
Nxe4|Take the pawn while White’s rook is still on f1.
d4|Attack e5 and free the c1 bishop.
b5|Gain time by attacking the bishop on a4.
Bb3|Save the bishop and keep the diagonal toward f7.
d5|Support the knight on e4 and free the c8 bishop.
dxe5|Recover a pawn on e5.
Be6|Develop and support d5.
`, { 10: "Ruy Lopez → Open Variation" })
  ]),
  family("sicilian", "Sicilian Defense", "b", sicilian, { 2: "Sicilian Defense" }, [
    line("najdorf", "Najdorf, English Attack", openSicilian, `
a6|Control b5 and prepare to expand with a pawn move to b5.
Be3|Clear c1 for queenside castling and start the English Attack setup.
e5|Attack the knight on d4 and claim space.
Nb3|Save the knight and control a5 and c5.
Be6|Develop and control d5, which the e-pawn no longer controls.
f3|Support e4 and prepare a later g4.
Be7|Clear f8 for castling.
Qd2|Clear d1 for queenside castling and back the bishop on e3.
O-O|Place Black’s king on g8.
O-O-O|Put the king on c1 and the rook on d1.
Nbd7|Develop the knight on b8 and support the knight on f6.
g4|Prepare g5 against the knight on f6.
b5|Prepare a pawn move to b4 against the knight on c3 near White’s king. Both sides are racing on opposite wings.
`, { 9: "Open Sicilian", 10: "Sicilian Defense → Najdorf", 11: "Najdorf → English Attack" }),
    line("dragon", "Dragon, Yugoslav Attack", openSicilian, `
g6|Make room on g7 so the bishop can develop there.
Be3|Free c1 for castling.
Bg7|Develop onto the long diagonal, currently blocked by Black’s knight on f6.
f3|Help guard e4 and control g4.
O-O|Castle behind the bishop on g7.
Qd2|Move the queen out of d1 and prepare to move your bishop to h6 to challenge Black’s bishop on g7.
Nc6|Develop and attack the knight on d4.
Bc4|Put pressure on f7 and control d5.
Bd7|Develop and free c8 for a rook.
O-O-O|Move White’s king to the queenside.
Rc8|Put the rook on the c-file to attack on the queen’s side. In the Najdorf example, Black pushes the b-pawn instead.
`, { 10: "Sicilian Defense → Dragon", 14: "Dragon → Yugoslav Attack" }),
    line("richter-rauzer", "Classical Sicilian, Richter–Rauzer Attack", openSicilian, `
Nc6|Bring out the knight on b8 and attack White’s knight on d4.
Bg5|Attack the knight on f6 and enter the Richter–Rauzer Attack.
e6|Control d5 and open the f8 bishop’s diagonal.
Qd2|Clear d1 for queenside castling.
Be7|Support the knight on f6 and clear f8.
O-O-O|Put the king on c1 and the rook on d1.
O-O|Castle on the opposite wing and bring the rook to f8.
`, { 10: "Sicilian Defense → Classical Sicilian", 11: "Classical Sicilian → Richter–Rauzer Attack" }),
    line("alapin", "Alapin Variation", sicilian, `
c3|Prepare d4 with c-pawn support.
d5|Attack e4 before White forms a two-pawn center.
exd5|Exchange the e-pawn for Black’s d-pawn.
Qxd5|Take back and look down the d-file.
d4|Claim the center and attack c5.
Nc6|Develop and pressure d4.
Nf3|Defend d4 with the knight.
Bg4|The bishop aims at the queen through the knight. White can move the knight, but then Black can take the queen.
`, { 3: "Sicilian Defense → Alapin Variation" })
  ]),
  family("french", "French Defense", "b", french, { 2: "French Defense" }, [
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
Bd7|Develop the light-squared bishop and support the knight on c6.
O-O|Castle while offering the d4 pawn for activity.
Nxd4|Accept the offer with the knight on c6.
Nxd4|Trade the knight on f3 for Black’s knight.
Qxd4|Take back and keep the extra pawn.
Nc3|Develop the knight on b1. White has activity and Black’s queen is exposed in the center.
`, { 5: "French Defense → Advance Variation", 11: "French Advance → Milner–Barry Gambit", 15: "Milner–Barry Gambit → Main Line" }),
    line("french-exchange", "French Defense, Exchange Variation", french, `
exd5|Trade the e-pawn for Black’s d-pawn.
exd5|Take back with the e-pawn, opening the e-file and creating a symmetrical center.
Nf3|Develop and control e5.
Nf6|Develop and control e4.
Bd3|Aim toward h7 and clear the castling path.
Bd6|Aim toward h2 and clear Black’s castling path.
O-O|Get White’s king to safety and bring the rook closer to the center.
O-O|Get Black’s king to safety and bring the rook closer to the center.
Re1|Use the open e-file created on move three.
`, { 5: "French Defense → Exchange Variation" }),
    line("tarrasch", "Tarrasch Variation, Open System", french, `
Nd2|Defend e4 while keeping the c-pawn free to move.
c5|Attack d4 and enter the Open System.
exd5|Exchange White’s e-pawn for the d-pawn.
exd5|Take back and retain central pawns on c5 and d5.
Ngf3|Develop the knight on g1 and support d4.
Nc6|Develop the knight on b8 and pressure d4.
Bb5|Pin the knight on c6 to the king on e8.
Bd6|Develop toward h2 and clear f8.
O-O|Secure White’s king with the center available for exchanges.
`, { 5: "French Defense → Tarrasch Variation", 6: "Tarrasch Variation → Open System" }),
    line("winawer", "Winawer Variation, Poisoned Pawn", french, `
Nc3|Develop a defender of e4 and leave Black to choose a variation.
Bb4|Pin the knight to the king. Moving it would expose check.
e5|Gain space and control f6.
c5|Attack the base of the chain on d4.
a3|Ask the bishop to move back or trade.
Bxc3+|Take the knight with check.
bxc3|Take back, keeping both bishops and accepting two pawns on the c-file.
Ne7|Develop the knight on g8 while avoiding f6, which White controls.
Qg4|Attack g7.
Qc7|Aim the queen toward c3. Black can attack on that side if White takes the kingside pawns.
Qxg7|Take the pawn and threaten to win the rook on h8.
Rg8|Save the rook and attack the queen.
Qxh7|Move the queen away while taking another pawn.
cxd4|Capture on d4 and open the queen’s line from c7 to c3.
`, { 6: "French Defense → Winawer Variation", 14: "Winawer Variation → Poisoned Pawn" })
  ]),
  family("queens-gambit", "Queen’s Gambit", "w", queensGambit, { 3: "Queen’s Gambit" }, [
    line("orthodox", "Queen’s Gambit Declined, Orthodox Defense", declinedKnights, `
Bg5|Pin the knight on f6 to the queen on d8.
Be7|Put the bishop between the knight and queen, and clear f8 for castling.
e3|Defend d4 and free the f1 bishop.
O-O|Secure Black’s king.
Nf3|Help guard d4 and control e5.
Nbd7|Develop the knight on b8 and support the knight on f6, completing the Orthodox setup here.
Rc1|Put the rook on the c-file for future exchanges.
c6|Add pawn support to d5.
Bd3|Develop toward h7 and clear the castling path.
dxc4|Take on c4 and draw the bishop away from d3.
Bxc4|Recover the pawn and aim toward f7.
Nd5|Centralize the knight and uncover the bishop on e7’s attack on the bishop on g5.
Bxe7|Trade bishops while the capture is available.
Qxe7|Take back and clear d8 for a rook.
O-O|Secure White’s king.
Nxc3|Trade the d5 knight for the knight on c3.
Rxc3|Take back and keep the rook active on the c-file.
`, { 4: "Queen’s Gambit → Declined", 12: "Queen’s Gambit Declined → Orthodox Defense" }, { jump: 3 }),
    line("qgd-exchange", "Queen’s Gambit Declined, Exchange Variation", declinedKnights, `
cxd5|Trade the c-pawn for Black’s d-pawn.
exd5|Take back and give White a half-open c-file and Black a half-open e-file.
Bg5|Pin the knight on f6 to the queen.
c6|Help guard d5 and establish the Carlsbad pawn structure.
Qc2|Aim toward g6 and prepare a battery with the bishop on d3.
Be7|Break the pin to the queen.
e3|Support d4 and free the f1 bishop.
Nbd7|Develop the knight on b8 and support the knight on f6.
Bd3|Develop toward h7.
O-O|Secure Black’s king.
Nf3|Develop and control e5. A future b4–b5 can challenge the c6 support pawn.
`, { 7: "Queen’s Gambit Declined → Exchange Variation" }, { plan: ["b4", "b5", "c6"] }),
    line("qga", "Queen’s Gambit Accepted, Classical Defense", queensGambit, `
dxc4|Take the offered pawn and leave d5.
Nf3|Control e5 while developing.
Nf6|Control e4 while developing.
e3|Open the f1 bishop’s route to c4.
e6|Free the f8 bishop and prepare a fight for the center.
Bxc4|Recover the pawn while developing.
c5|Challenge d4 with the c-pawn.
O-O|Secure White’s king.
a6|Make it easier to play a pawn move to b5 next, which would push the bishop off c4.
Qe2|Support a future e4 and move the queen off the d-file.
b5|Attack the bishop on c4 and open b7 for the light-squared bishop.
Bb3|Move back and keep the diagonal toward f7.
`, { 4: "Queen’s Gambit → Accepted", 10: "Queen’s Gambit Accepted → Classical Defense" }),
    line("slav", "Slav Defense, Czech Variation", queensGambit, `
c6|Support d5 and preserve the c8 bishop’s route to f5.
Nf3|Support d4 and control e5.
Nf6|Support d5 and control e4.
Nc3|Add pressure to d5.
dxc4|Take on c4 with the d-pawn.
a4|Control b5 so Black has a harder time holding c4 with a pawn move to b5.
Bf5|Get the bishop out before playing a pawn move to e6. From f5 it controls e4.
e3|Free the f1 bishop to recover on c4.
e6|Free the f8 bishop and defend the bishop on f5.
Bxc4|Recover the pawn with development.
Bb4|Pin the knight on c3 to the king on e1.
O-O|Move the king away from e1 and lift the pin.
`, { 4: "Queen’s Gambit → Slav Defense", 10: "Slav Defense → Czech Variation" })
  ]),
  family("caro-kann", "Caro–Kann Defense", "b", caro, { 2: "Caro–Kann Defense" }, [
    line("caro-short", "Advance Variation, Short Variation", caro, `
e5|Gain space and stop Black’s knight from safely moving to f6.
Bf5|Develop the light-squared bishop before closing its route with a pawn move to e6.
Nf3|Support d4 and develop toward castling.
e6|Support d5 and free the f8 bishop.
Be2|Clear f1 to castle.
c5|Attack d4, the base of White’s pawn chain.
O-O|Get your king to safety before the center opens.
Nc6|Add a second attacker to d4.
Be3|Develop and add another defender to d4.
cxd4|Exchange the c-pawn and open the c-file.
Nxd4|Recover the pawn and bring the knight into the center.
Nge7|Develop the knight on g8 and support the knight on c6.
`, { 5: "Caro–Kann Defense → Advance Variation", 7: "Advance Variation → Short Variation" }),
    line("caro-classical", "Classical Variation", caro, `
Nc3|Develop and add a defender to e4.
dxe4|Exchange the d-pawn for White’s e-pawn.
Nxe4|Recover the pawn with the knight.
Bf5|Develop by attacking the knight on e4.
Ng3|Save the knight and attack the bishop on f5.
Bg6|Save the bishop while keeping an eye on the h7–b1 diagonal.
h4|Prepare h5 to gain space and chase the bishop.
h6|Clear h7 as a move back for the bishop.
Nf3|Develop and defend d4.
Nd7|Develop the queenside knight and help prepare …the knight on f6.
h5|Attack the bishop on g6.
Bh7|Move back along the same diagonal.
Bd3|Attack the bishop on h7 along the diagonal.
Bxd3|Trade bishops and draw White’s queen to d3.
Qxd3|Take back and clear d1 for possible queenside castling.
`, { 8: "Caro–Kann Defense → Classical Variation" }),
    line("caro-exchange", "Exchange Variation", caroExchange, `
Bd3|Develop the bishop toward h7 and clear f1.
Nc6|Develop and put pressure on d4.
c3|Support d4 and free c2 for the queen.
Nf6|Develop and control e4.
Bf4|Develop the bishop outside the pawn chain and control e5.
Bg4|Develop with an attack on the queen along g4–f3–e2–d1.
Qb3|Save the queen and attack b7 and d5.
Qd7|Defend b7 along the seventh rank.
Nd2|Develop the knight on b1 and support f3.
e6|Give d5 pawn support and free the f8 bishop.
`, { 5: "Caro–Kann Defense → Exchange Variation" }),
    line("caro-panov", "Panov Attack", caroExchange, `
c4|Challenge d5 immediately and open up the center.
Nf6|Develop and defend d5.
Nc3|Add another attacker to d5.
e6|Give d5 pawn support and open the f8 bishop’s diagonal.
Nf3|Develop and support d4.
Bb4|Pin the knight on c3 to the king so the knight cannot move.
cxd5|Trade the c-pawn for Black’s d-pawn.
Nxd5|Take back and attack the knight on c3 twice, with the knight and bishop.
Bd2|Develop, defend the knight on c3 and remove the pin to the king.
Nc6|Develop and add pressure to d4.
`, { 5: "Caro–Kann Defense → Exchange Variation", 7: "Caro–Kann Defense → Panov Attack" })
  ]),
  family("london", "London System", "w", london, { 3: "London System" }, [
    line("london-standard", "Standard London against …d5", queensGambit.slice(0, 2), `
Nf3|Develop and control e5.
Nf6|Develop and control e4.
Bf4|Get the bishop outside the pawn chain before e3.
e6|Support d5 and free the f8 bishop.
e3|Support d4 and open the f1 bishop’s diagonal.
Bd6|Challenge the London bishop on f4.
Bg3|Keep the bishop and invite a trade on g3.
O-O|Secure Black’s king.
Bd3|Develop with a clear diagonal toward h7.
c5|Challenge White’s d4 pawn.
c3|Help guard d4 and build the London pawn triangle.
Nc6|Develop and add pressure to d4.
Nbd2|Develop the knight on b1 and support f3 and e4.
`, { 5: "London System → Standard London" }),
    line("london-jobava", "Jobava London", indian, `
Nc3|Develop early so the knight can jump to b5.
d5|Take space in the center and control e4.
Bf4|Bring the bishop out before the pawns block its path and aim at c7.
e6|Support d5 and open the bishop’s route to e7.
Nb5|Combine the knight and bishop against c7.
Na6|Defend c7 with the queenside knight.
e3|Support d4 and clear the way for the bishop on d3.
Be7|Develop and clear f8 for castling.
Nf3|Develop and clear g1 for castling.
O-O|Secure Black’s king.
Bd3|Aim the bishop toward h7 and clear f1.
c5|Challenge d4 with the c-pawn.
c3|Help guard d4 now that the knight has left c3.
`, { 5: "London System → Jobava London" }),
    line("london-fianchetto", "London against a kingside fianchetto", indian, `
Nf3|Develop and control e5.
g6|Move the g-pawn so the bishop can go to g7.
Bf4|Develop before e3 closes the bishop’s route.
Bg7|Place the bishop on the long diagonal, currently blocked by Black’s knight.
e3|Help guard d4 and free the f1 bishop.
O-O|Castle on the king’s side, near the bishop on g7.
Be2|Clear f1 so White can castle.
d6|Control e5 and free the c8 bishop.
O-O|Secure White’s king.
Nbd7|Develop the knight on b8 and prepare to support a pawn move to e5.
h3|Control g4 and give the f4 bishop a move back to h2.
Re8|Prepare to support a pawn move to e5 from behind.
Bh2|Use the move back opened by h3 and keep the bishop on the h2–b8 diagonal.
`, { 6: "London System → Kingside fianchetto setup" }),
    line("london-early-c5", "London against early …c5", london, `
c5|Attack d4 before White has time to help guard it with e3.
e3|Give d4 pawn support and free the f1 bishop.
Nc6|Develop and add pressure to d4.
c3|Support d4 and give the queen access to b3.
Nf6|Develop and control e4.
Nd2|Develop the knight and help prepare e4.
Qb6|Attack b2 and line up with d4. Black’s own c5 pawn currently blocks that diagonal.
Qb3|Defend b2 and challenge Black’s queen.
c4|Gain space and attack the queen on b3.
Qc2|Save the queen and keep b2 defended.
Bf5|Develop the bishop and attack the queen on c2.
Qc1|Save the queen while still defending b2.
`, { 4: "London System → Early …c5" })
  ]),
  family("kings-indian", "King’s Indian Defense", "b", kingsIndianCenter, { 8: "King’s Indian Defense" }, [
    line("kid-mar-del-plata", "Classical Variation, Mar del Plata", kingsIndianCenter, `
Nf3|Develop and support d4.
O-O|Castle before challenging the center.
Be2|Prepare to castle without committing the bishop to an attack.
e5|Challenge d4 with a second pawn break.
O-O|Secure White’s king before closing the center.
Nc6|Develop and attack d4.
d5|Close the center and attack the knight on c6.
Ne7|Move back and prepare to support a pawn move to f5.
Ne1|Clear f3 so the f-pawn can advance and free a route to d3.
Nd7|Move the knight on f6 clear of the f-pawn’s path.
Be3|Develop and support a pawn push on the queen’s side by controlling c5.
f5|Start an attack on the king’s side by attacking e4.
`, { 9: "King’s Indian Defense → Classical Variation", 16: "Classical Variation → Mar del Plata" }),
    line("kid-samisch", "Sämisch Variation", kingsIndianCenter, `
f3|Support e4 and give White the option of a kingside pawn advance.
O-O|Get your king to safety before opening the center.
Be3|Develop and control c5 and d4.
e5|Challenge d4.
d5|Close the center and gain space.
c6|Attack the d5 pawn from the side.
Qd2|Support the bishop and clear d1 for possible queenside castling.
cxd5|Trade pawns on d5 and leave Black with no pawn on the c-file.
cxd5|Restore a pawn on d5 and keep the e4 pawn beside it.
`, { 9: "King’s Indian Defense → Sämisch Variation" }),
    line("kid-fianchetto", "Fianchetto Variation", kingsIndian, `
Nf3|Develop first while keeping the c3 square available.
Bg7|Develop on the long diagonal toward the center.
g3|Clear g2 for White’s bishop.
O-O|Castle near the bishop on g7.
Bg2|Point the bishop toward the center behind the knight on f3.
d6|Support a possible pawn move to e5 and open the c8 bishop’s diagonal.
O-O|Castle on the king’s side, near the bishop on g2.
Nbd7|Develop the knight on b8 and prepare a pawn move to e5.
Nc3|Develop and support e4.
e5|Challenge d4 and take space in the center.
e4|Build a broad center supported by the knight on c3.
`, { 7: "King’s Indian Defense → Fianchetto Variation" }),
    line("kid-four-pawns", "Four Pawns Attack", kingsIndianCenter, `
f4|Build a four-pawn center and control e5.
O-O|Castle before attacking White’s broad center.
Nf3|Develop and defend d4.
c5|Attack d4 from the side.
d5|Gain space by pushing the pawn farther into Black’s side.
e6|Attack the advanced d5 pawn.
Be2|Develop and clear f1 for castling.
exd5|Exchange on d5 and open the e-file for Black.
cxd5|Keep a pawn on d5 and preserve White’s e4–f4 pair.
`, { 9: "King’s Indian Defense → Four Pawns Attack" })
  ]),
  family("nimzo-indian", "Nimzo-Indian Defense", "b", nimzo, { 6: "Nimzo-Indian Defense" }, [
    line("nimzo-rubinstein", "Rubinstein System", nimzo, `
e3|Support d4 and open the f1 bishop’s diagonal.
O-O|Castle before committing the central pawns.
Bd3|Develop toward h7 and clear f1.
d5|Challenge c4 and stake a claim in the center.
Nf3|Develop, defend d4 and prepare to castle.
c5|Attack d4 and create tension across the center.
O-O|Get your king to safety and release the pin on the knight on c3.
Nc6|Develop and add pressure to d4.
a3|Force the bishop to decide whether to move back or take the knight.
Bxc3|Trade the bishop for the knight and invite two pawns on the c-file.
bxc3|Keep the bishop pair and help guard d4 from c3.
`, { 7: "Nimzo-Indian Defense → Rubinstein System" }),
    line("nimzo-noa", "Classical Variation, Noa Variation", nimzo, `
Qc2|Prepare to take back on c3 with the queen and avoid two pawns on one file.
d5|Challenge c4 and take space in the center.
cxd5|Exchange the c-pawn for Black’s d-pawn.
exd5|Restore a pawn on d5 and free the c8 bishop.
Bg5|Pin the knight on f6 to Black’s queen.
h6|Ask the bishop to trade or move back.
Bh4|Save the bishop while keeping the pin.
c5|Challenge d4 before White completes development.
dxc5|Take the c5 pawn and open the d-file toward Black’s central pawn.
`, { 7: "Nimzo-Indian Defense → Classical Variation", 8: "Classical Variation → Noa Variation" }),
    line("nimzo-samisch", "Sämisch Variation", nimzo, `
a3|Ask the bishop to trade or move back immediately.
Bxc3+|Take the knight with check and force a response.
bxc3|Take back and keep both bishops, accepting two pawns on the c-file.
c5|Attack d4 and put pressure on White’s center.
e3|Help guard d4 and free the f1 bishop.
Nc6|Develop and increase pressure on d4.
Bd3|Develop toward h7 and clear f1.
O-O|Secure Black’s king.
Ne2|Bring the knight out without blocking the pawn on f2.
b6|Prepare to develop the c8 bishop on b7.
`, { 7: "Nimzo-Indian Defense → Sämisch Variation" }),
    line("nimzo-kasparov", "Three Knights Variation, g3 setup", nimzo, `
Nf3|Develop and support d4.
c5|Challenge d4 from the side.
g3|Make room for the bishop on g2.
Nc6|Add pressure to d4 and control e5.
Bg2|Develop on the long diagonal toward the center.
Ne4|Occupy e4 and add a second attack on the knight on c3.
O-O|Secure White’s king and release the pin on the knight on c3.
Bxc3|Exchange the bishop for the knight while it is still on c3.
bxc3|Keep both bishops and use the recapturing pawn to help guard d4.
`, { 7: "Nimzo-Indian Defense → Three Knights Variation" })
  ]),
  family("english-opening", "English Opening", "w", english, { 1: "English Opening" }, [
    line("english-symmetrical", "Symmetrical English", english, `
c5|Mirror White’s flank move and control d4.
Nc3|Add control of d5 and develop the knight.
Nc6|Add control of d4 and develop Black’s knight.
g3|Prepare to bring the bishop to g2.
g6|Make room for Black’s bishop on g7.
Bg2|Develop along the long diagonal behind the knight on c3.
Bg7|Develop along the long diagonal behind the knight on c6.
Nf3|Develop and clear g1 for castling.
Nf6|Develop and clear g8 for castling.
O-O|Castle on the side where White’s bishop is on g2.
O-O|Secure Black’s king and maintain the symmetry.
d4|Break the symmetry and challenge the c5 pawn.
cxd4|Exchange the c-pawn for White’s d-pawn.
Nxd4|Recover the pawn and bring the knight into the center.
`, { 2: "English Opening → Symmetrical English" }),
    line("english-four-knights", "Reversed Sicilian, Four Knights Variation", reversedSicilian, `
Nf3|Develop and attack e5.
Nc6|Defend e5 and complete the four-knight setup.
g3|Prepare to develop the bishop on g2.
Bb4|Attack the knight on c3 and prepare to castle.
Bg2|Develop the bishop and clear f1.
O-O|Secure Black’s king.
O-O|Secure White’s king before the center opens.
e4|Advance with an attack on the knight at f3.
Ng5|Save the knight and attack the e4 pawn.
Bxc3|Trade the bishop for the queenside knight.
bxc3|Keep both bishops and open the b-file for a rook.
Re8|Support the e4 pawn from behind.
`, { 2: "English Opening → Reversed Sicilian", 6: "Reversed Sicilian → Four Knights Variation" }),
    line("english-bremen", "Reversed Sicilian, Carls–Bremen System", reversedSicilian, `
g3|Make room for the bishop on g2 before moving the knight on g1.
d5|Open the center while White is developing.
cxd5|Exchange the flank pawn for Black’s central pawn.
Nxd5|Recover the pawn with an active knight.
Bg2|Develop along the long diagonal toward d5.
Nb6|Preserve the knight and keep control of c4 and d5.
Nf3|Develop and attack the pawn on e5.
Nc6|Defend e5 and develop the queenside knight.
O-O|Secure White’s king.
Be7|Develop and clear f8 for castling.
d3|Support e4 and open the c1 bishop’s diagonal.
O-O|Secure Black’s king.
`, { 2: "English Opening → Reversed Sicilian", 5: "Reversed Sicilian → Carls–Bremen System", 6: "Carls–Bremen System → Reversed Dragon" }),
    line("english-anglo-indian", "Anglo-Indian Defense, King’s Indian setup", english, `
Nf6|Develop and control e4 without committing a central pawn.
Nc3|Develop and add control of d5.
g6|Make room for the bishop on g7.
g3|Make room for your bishop on g2.
Bg7|Develop on the long diagonal and clear f8.
Bg2|Place the bishop on the long diagonal and clear f1.
O-O|Castle on the side where Black’s bishop is on g7.
Nf3|Develop and clear g1.
d6|Prepare a pawn move to e5 with pawn support.
O-O|Secure White’s king.
e5|Take space in the center and control d4.
d3|Open the c1 bishop’s diagonal and help prepare e4.
Nc6|Develop and add pressure on d4.
Rb1|Prepare b4 by putting the rook behind the b-pawn.
a5|Control b4 and slow White’s a pawn push on the queen’s side.
`, { 2: "English Opening → Anglo-Indian Defense", 10: "Anglo-Indian Defense → King’s Indian setup" })
  ])
];

export const openingLines = openingFamilies.flatMap(group =>
  group.lines.map(lesson => ({ ...lesson, family: group.id })));

export const openingDecisions = new Map([
  ["e4", "Black can push the pawn to e5 to fight for the center, or to c5 to fight from the side. Moving a pawn to e6 or c6 prepares a pawn move to d5."],
  ["e4 e5 Nf3 Nc6", "Move the bishop to c4 to attack the pawn on f7 and play the Italian. Move it to b5 to attack the knight that guards e5 and play the Ruy Lopez."],
  ["e4 e5 Nf3 Nc6 Bc4", "Black’s bishop can move to c5 and attack the pawn on f2. Black’s knight can move to f6 and attack the pawn on e4."],
  ["e4 e5 Nf3 Nc6 Bc4 Bc5", "Move a pawn to d3 to guard e4, to c3 to prepare a pawn move to d4, or to b4 to offer a pawn and gain time."],
  ["e4 e5 Nf3 Nc6 Bb5", "Black can move the pawn to a6 to attack the bishop on b5, or move the knight to f6 to attack the pawn on e4."],
  ["e4 e5 Nf3 Nc6 Bb5 a6", "Take the knight on c6 to remove a guard of e5, or move the bishop to a4 to keep attacking that knight."],
  ["e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O", "Black can move the bishop to e7 to get ready to castle, or take the pawn on e4 with the knight."],
  ["e4 c5", "Move the knight to f3 to prepare the Open Sicilian, or move a pawn to c3 to help support a pawn move to d4."],
  ["e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3", "Black can move a pawn to a6 to control b5, move a pawn to g6 to make room for the bishop, or move the knight to c6 to attack the white knight on d4."],
  ["e4 e6 d4 d5", "Push the e-pawn to e5 to close the center, or take the pawn on d5 to open it. Move the knight to d2 to leave the c-pawn free, or to c3 to guard e4."],
  ["d4 d5 c4", "Black can guard d5 with a pawn on e6 or c6, or use the d-pawn to take on c4. A pawn on c6 leaves the bishop on c8 free to come out."],
  ["d4 d5 c4 e6 Nc3 Nf6", "Move the bishop to g5 to pin the knight to the queen, or take the pawn on d5 to start the Exchange Variation."],
  ["e4 c6 d4 d5", "Push the e-pawn to e5 to gain space, move the knight to c3 to guard e4, or take the pawn on d5 to open the e-file after Black takes back."],
  ["e4 c6 d4 d5 exd5 cxd5", "Move the bishop to d3 in the Exchange Variation, or push the pawn to c4 to put pressure on d5 in the Panov Attack."],
  ["d4 d5", "Move the pawn to c4 for the Queen’s Gambit. Move the bishop to f4 for the London. Moving the knight to f3 keeps your options open."],
  ["d4 Nf6 c4 g6", "Move the knight to c3 to help guard e4. Or move the other knight to f3 and leave room to bring your bishop to g2."],
  ["d4 Nf6 c4 g6 Nc3 Bg7 e4 d6", "Move the knight to f3 in the Classical. Push the f-pawn to f3 to guard e4 in the Sämisch, or to f4 in the Four Pawns Attack."],
  ["d4 Nf6 c4 e6 Nc3 Bb4", "Move the pawn to e3 to guard d4, the queen to c2 to help on c3, the pawn to a3 to attack the bishop, or the knight to f3 to guard d4."],
  ["c4", "Black can match White with a pawn on c5, take space in the center with a pawn on e5, or bring the knight out to f6."],
  ["c4 e5 Nc3 Nf6", "Move the knight to f3 to attack the pawn on e5, or move a pawn to g3 to make room for the bishop on g2."]
]);
