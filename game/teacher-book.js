import { openingBook } from "./opening-book.js";
import { sourceOpeningHash, vettedOpeningMasks } from "./teacher-book-data.js";

// Masks correspond to the exact generated Learn book order. If the openings
// change without rerunning the audit, never use stale masks for Teacher.
export function openingFingerprint(entries) {
  let hash = 2166136261;
  for (const c of JSON.stringify([...entries])) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  return hash >>> 0;
}
export function vettedTeacherBook(book) {
  if (book.size !== vettedOpeningMasks.length || openingFingerprint(book) !== sourceOpeningHash) return new Map();
  return new Map([...book].flatMap(([position, moves], index) => {
    const allowed = moves.filter((_, i) => vettedOpeningMasks[index] & (1 << i));
    return allowed.length ? [[position, allowed]] : [];
  }));
}
export const teacherBook = vettedTeacherBook(openingBook);
