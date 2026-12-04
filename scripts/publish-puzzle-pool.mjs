// Publish pre-verified, individually rated positions without disturbing retained IDs.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { levels, levelLabel, levelOf, puzzleCategories, puzzlesPerCategory, puzzlesPerLevel } from "../game/puzzle-library.js";
import { puzzleIdea } from "../game/puzzle-pool.js";

const args = process.argv.slice(2);
const allowShortfall = args.includes("--allow-shortfall");
const candidates = (await Promise.all(args.filter(arg => arg !== "--allow-shortfall").map(async path =>
  JSON.parse(await readFile(path, "utf8"))))).flat();
const identities = new Set();
const verified = [];
for (const puzzle of candidates) {
  if (!puzzleCategories.includes(puzzle.category) || !puzzle.fen || !puzzle.source ||
      !Number.isFinite(puzzle.difficulty) || puzzle.difficulty < levels[0][0] || puzzle.difficulty > levels.at(-1)[1]) continue;
  const idea = puzzleIdea(puzzle);
  const position = puzzle.fen.split(" ")[0];
  if (identities.has(puzzle.id) || identities.has(idea) || identities.has(position)) continue;
  identities.add(puzzle.id);
  identities.add(idea);
  identities.add(position);
  verified.push({ ...puzzle, idea });
}

const selected = levels.flatMap((level, band) => {
  const entries = verified.filter(puzzle => levelOf(puzzle.difficulty) === band);
  const groups = puzzleCategories.map(category =>
    entries.filter(puzzle => puzzle.category === category));
  const puzzles = groups.flat();
  console.log(levelLabel(level), groups.map(group => group.length).join(" / "), "·", puzzles.length, "published · minimum", puzzlesPerLevel);
  return puzzles;
});
for (const band of levels.keys()) for (const category of puzzleCategories) {
  const count = selected.filter(puzzle => levelOf(puzzle.difficulty) === band && puzzle.category === category).length;
  if (count > puzzlesPerCategory || (!allowShortfall && count < puzzlesPerCategory)) {
    throw new Error(`${category} ${levelLabel(levels[band])} has ${count}/${puzzlesPerCategory} verified puzzles.`);
  }
}

const index = {};
for (const category of puzzleCategories) {
  const puzzles = selected.filter(puzzle => puzzle.category === category);
  const folder = new URL(`../assets/puzzles/${category}/`, import.meta.url);
  await mkdir(folder, { recursive: true });
  index[category] = puzzles.map(({ id, difficulty, idea, revision }) => ({ id, difficulty, idea, revision }));
  await Promise.all(puzzles.map(puzzle => writeFile(new URL(puzzle.id + ".json", folder), JSON.stringify(puzzle) + "\n")));
}
await writeFile(new URL("../assets/puzzles/index.json", import.meta.url), JSON.stringify(index, null, 2) + "\n");
