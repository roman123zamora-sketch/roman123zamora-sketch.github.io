import assert from "node:assert/strict";
import { defaultTabOrder, normalizeTabOrder } from "../game/tab-order.js";

assert.deepEqual(normalizeTabOrder(null), defaultTabOrder);
assert.deepEqual(normalizeTabOrder(["learn", "inventory", "learn", "chess"]),
  ["learn", "chess", "profile", "4-player-chess", "practice", "puzzles", "rankings"]);
const reversed = [...defaultTabOrder].reverse();
assert.deepEqual(normalizeTabOrder(reversed), reversed);
console.log("Default, customized, duplicate, retired, and missing tabs normalize to one complete order.");
