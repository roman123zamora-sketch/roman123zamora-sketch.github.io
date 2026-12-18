import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { moveBadges } from "../game/winning-odds.js";
import { moveBadgeArt, checkCharm } from "../ui/move-badge-art.js";
import { appleIcon, heartIcon, brokenHeart, lineIcon } from "../ui/icon-art.js";
import { bestMoveCharm } from "../ui/best-move-charm.js";
import { timeIcon } from "../ui/time-control-art.js";
import { toolIcon } from "../ui/tool-art.js";
import { starDisplay } from "../ui/training-stars.js";

const grades = Object.keys(moveBadges);
assert.equal(grades.length, 12);
const charms = grades.map(moveBadgeArt);
assert.equal(new Set(charms).size, grades.length);
for (const art of charms) {
  assert.match(art, /viewBox="0 0 32 32"/);
  assert.match(art, /class="move-medal"/);
  assert.match(art, /<g [^>]*>[\s\S]*<\/g>/);
}
assert.equal(moveBadgeArt("__proto__"), "");
assert.equal(lineIcon("__proto__"), "");
assert.equal(bestMoveCharm, moveBadgeArt("Best Move"));
assert.match(bestMoveCharm, /data-symbol="star"/);
assert.match(moveBadgeArt("Tricky"), /data-symbol="forked-path"/);
assert.match(moveBadgeArt("Excellent"), /data-symbol="thumbs-up"/);
assert.doesNotMatch(moveBadgeArt("Good"), /data-symbol=/);
assert.match(timeIcon("Bullet"), /rotate\(24 20 20\)/);

for (const art of [...charms, appleIcon, checkCharm, heartIcon(true), brokenHeart,
  ...["profile", "chess", "rankings", "learn", "tools", "settings"].map(lineIcon),
  ...["Bullet", "Blitz", "Rapid"].map(timeIcon),
  ...["analysis", "editor", "import", "trash", "completion"].map(toolIcon), starDisplay(2)]) {
  assert.match(art, /^<svg [^>]*aria-hidden="true"/);
  assert.doesNotMatch(art, /<(?:image|script|foreignObject|text)\b|\bid=|\bhref=/i);
}
assert.equal((starDisplay(2).match(/data-filled="true"/g) ?? []).length, 2);
assert.match(heartIcon(false), /data-filled="false"/);
const source = await readFile(new URL("../tabs/learn.js", import.meta.url), "utf8");
assert.doesNotMatch(source, /Recommended next|function nextLesson/);
assert.match(source, /data-continue[^>]*>Resume/);
assert.doesNotMatch(source, /data-chapter|Exalted Chess \/ Training/);
execFileSync(process.execPath, [new URL("../scripts/build-interface-art.mjs", import.meta.url).pathname, "--check"]);
console.log("All 12 original move medals and shared SVGs verified; Learn keeps Resume without recommendations.");
