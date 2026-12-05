const colors = { w: "White", b: "Black" };
const signatures = new WeakMap();

export function drawMoveList(list, history, ply, selectPly) {
  const rows = [];
  let number = history[0]?.number ?? 1;
  for (const [index, move] of history.entries()) {
    const color = move.c ?? move.color ?? (index % 2 ? "b" : "w");
    number = move.number ?? number;
    if (color === "w" || !rows.length || rows.at(-1).number !== number) rows.push({ number });
    rows.at(-1)[color] = { move, step: index + 1 };
    if (color === "b") number++;
  }
  const signature = JSON.stringify(rows);
  if (signatures.get(list) !== signature) {
    signatures.set(list, signature);
    const elements = rows.map(row => {
      const item = document.createElement("li");
      item.className = "move-number-row";
      const label = document.createElement("span");
      label.textContent = row.number + (row.w ? "." : "...");
      item.append(label);
      for (const color of ["w", "b"]) {
        if (!row[color]) continue;
        const { move, step } = row[color];
        const button = document.createElement("button");
        button.type = "button";
        button.className = "move-history-entry";
        button.dataset.ply = step;
        button.textContent = move.san || ((move.f ?? move.from) + "–" + (move.t ?? move.to) +
          ((move.p ?? move.promotion) ? "=" + (move.p ?? move.promotion) : ""));
        button.setAttribute("aria-label", colors[color] + " " + button.textContent);
        button.addEventListener("click", () => selectPly(step));
        item.append(button);
      }
      return item;
    });
    if (!elements.length) {
      const empty = document.createElement("li");
      empty.className = "empty-moves";
      empty.textContent = "No moves yet.";
      elements.push(empty);
    }
    list.replaceChildren(...elements);
  }
  const previous = list.querySelector('[aria-current="step"]');
  const current = list.querySelector(`[data-ply="${ply}"]`);
  if (current === previous) return;
  previous?.removeAttribute("aria-current");
  if (!current) { list.scrollTop = 0; return; }
  current.setAttribute("aria-current", "step");
  const row = current.parentElement;
  if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
  else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) {
    list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
  }
}
