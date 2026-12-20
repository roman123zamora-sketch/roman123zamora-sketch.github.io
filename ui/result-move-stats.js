// The same badges used on the board, in a fixed order for both players.
import { moveBadgeArt } from "./move-badge-art.js";

export const resultGradeOrder = Object.freeze([
  "Brilliant", "Great", "Best Move", "Excellent", "Good", "Tricky",
  "Book Move", "Forced Move", "Inaccuracy", "Bad", "Miss", "Blunder"
]);

export function resultMoveStatsMarkup() {
  const rows = [["white", "White"], ["black", "Black"]];
  return `
    <section class="result-analytics" aria-label="Move classifications">
      <table class="result-analytics-table" aria-label="Move counts by player and classification">
        <thead><tr><td></td>${resultGradeOrder.map(name =>
          `<th scope="col" aria-label="${name}" title="${name}">${moveBadgeArt(name)}</th>`
        ).join("")}</tr></thead>
        <tbody>${rows.map(([side, name]) => `<tr data-grade-side="${side}">
          <th scope="row">${name}</th>
          ${resultGradeOrder.map(grade => `<td data-grade="${grade}">—</td>`).join("")}
        </tr>`).join("")}</tbody>
      </table>
      <p class="result-analytics-status help" role="status"></p>
    </section>`;
}

export function paintResultMoveStats(section, stats, moveCount) {
  const total = Math.max(0, stats?.total ?? moveCount);
  const graded = Math.min(total, Math.max(0, stats?.graded ?? 0));
  const showCounts = total === 0 || graded > 0;
  for (const row of section.querySelectorAll("[data-grade-side]")) {
    const counts = stats?.[row.dataset.gradeSide];
    for (const cell of row.querySelectorAll("[data-grade]")) {
      const value = showCounts ? String(counts?.[cell.dataset.grade] ?? 0) : "—";
      if (cell.textContent !== value) cell.textContent = value;
    }
  }
  const message = !total ? "No moves played." : graded >= total ? "" : (stats?.settled ?? graded) >= total
    ? `${graded} of ${total} moves graded. Some grades are unavailable.`
    : graded ? `Grading moves… ${graded} of ${total}` : "Preparing move grades…";
  const status = section.querySelector(".result-analytics-status");
  if (status.textContent !== message) status.textContent = message;
}
