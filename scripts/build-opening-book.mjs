import { readFile, writeFile } from "node:fs/promises";
import { createRuntime } from "../game/luau-runtime.js";
import { buildOpeningTree } from "../tabs/opening-lessons.js";

const runtime = await createRuntime(path => readFile(new URL("../game/" + path, import.meta.url), "utf8"));
const { positions } = await buildOpeningTree({ run: (op, data) => runtime(op, 0, 1, data) });
const rows = [...positions].filter(([, node]) => node.edges.size)
  .map(([key, node]) => JSON.stringify([key, [...node.edges.keys()].sort()])).sort();
await writeFile(new URL("../game/opening-book.js", import.meta.url),
  "// Generated from the Learn openings. Run node scripts/build-opening-book.mjs to update.\n" +
  "export const openingBook = new Map([\n" + rows.map(row => "  " + row).join(",\n") + "\n]);\n");
