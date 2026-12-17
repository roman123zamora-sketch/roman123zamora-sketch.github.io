import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chessPieceAsset, chessPieceSide, createChessPiece, showPromotionChoices } from "../ui/chess-pieces.js";

const pieces = ["k", "q", "b", "n", "r", "p"];
const sides = { w: "white", b: "black", R: "red", B: "blue", Y: "yellow", G: "green", X: "gray" };
for (const piece of pieces) {
  let geometry;
  for (const [side, color] of Object.entries(sides)) {
    const asset = chessPieceAsset(piece.toUpperCase(), side);
    assert.equal(chessPieceSide(side), color);
    assert.equal(chessPieceAsset(piece, color), asset);
    assert.ok(asset.endsWith(`/assets/pieces/${color}-${piece}.svg`));
    const svg = await readFile(new URL(asset), "utf-8");
    assert.match(svg, /viewBox="0 0 280 280"/);
    assert.ok(svg.includes(piece === "n" ? 'transform="translate(140 8) scale(-1 1)"' : 'transform="translate(140 8)"'));
    assert.match(svg, /<linearGradient /);
    assert.match(svg, /<radialGradient /);
    assert.doesNotMatch(svg, /<(image|rect|script|foreignObject)\b|\b(href|src)=/i);
    const curves = [...svg.matchAll(/\b(?:d|cx|cy|r|transform)="([^"]+)"/g)].map(match => match[0]);
    assert.ok(curves.length >= 8);
    if (geometry) assert.deepEqual(curves, geometry, `same ${piece} geometry across colors`);
    geometry = curves;
  }
}
assert.equal(chessPieceAsset("../", "white"), undefined);
assert.equal(chessPieceAsset("q", "__proto__"), undefined);

globalThis.document = {
  createElement: tag => ({
    tag, dataset: {}, children: [],
    append(node) { this.children.push(node); },
  }),
};
const rook = createChessPiece("R", "B", "test-theme");
assert.deepEqual(rook.dataset, { pieceSide: "blue", art: "r-blue", artTheme: "test-theme" });
assert.equal(rook.children.length, 1);
assert.equal(rook.children[0].draggable, false);
assert.equal(rook.children[0].alt, "");
assert.equal(rook.children[0].src, chessPieceAsset("r", "blue"));

const buttons = ["Q", "R", "B", "N"].map(value => ({
  value,
  querySelector() { return this.previous; },
  prepend(piece) { this.previous = { piece, remove: () => { this.previous = null; } }; },
}));
const dialog = { querySelectorAll: () => buttons, showModal() { this.visible = true; } };
showPromotionChoices(dialog, "w");
showPromotionChoices(dialog, "G");
assert.equal(dialog.visible, true);
for (const b of buttons) assert.equal(b.previous.piece.children[0].src, chessPieceAsset(b.value, "green"));
console.log("42 consistent vector pieces and shared renderer/promotion hooks verified");
