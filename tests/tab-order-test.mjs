import assert from "node:assert/strict";
import { defaultTabOrder, normalizeTabOrder } from "../game/tab-order.js";

assert.deepEqual(normalizeTabOrder(null), defaultTabOrder);
assert.deepEqual(normalizeTabOrder(["learn", "4-player-chess", "inventory", "practice", "learn", "chess"]),
  ["learn", "chess", "profile", "rankings", "tools"]);
const reversed = [...defaultTabOrder].reverse();
assert.deepEqual(normalizeTabOrder(reversed), reversed);
console.log("Default, customized, duplicate, retired, and missing tabs normalize to one complete order.");
