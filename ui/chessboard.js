import { appleIcon } from "./icon-art.js";
import { checkCharm, moveBadgeArt } from "./move-badge-art.js";
import { drawBoardCues, moveCue } from "./board-cues.js";
import { chessPieceSide, createChessPiece, pieceName } from "./chess-pieces.js";

const standard = "rnbqkbnr";
const previewPosition = { a4: "bR", b4: "bN", c1: "wN", d1: "wR" };
const boardLayouts = new WeakMap();
const boardOptions = new WeakMap();
const squareVisuals = new WeakMap();
const guidanceByBoard = new WeakMap();

function updateGuidance(frame, element, options) {
  let guidance = guidanceByBoard.get(element);
  if (!options.bestMove || !options.state?.board) {
    if (guidance) {
      guidance.layer.remove();
      guidance.overflow.remove();
      guidanceByBoard.delete(element);
    }
    return;
  }
  if (!guidance) {
    const layer = document.createElement("div");
    layer.className = "opening-teacher position-board-cues";
    const overflow = document.createElement("div");
    overflow.className = "opening-teacher-overflow";
    overflow.hidden = true;
    frame.classList.add("board-frame-with-cues");
    frame.append(layer, overflow);
    guidance = { layer, overflow };
    guidanceByBoard.set(element, guidance);
  }
  const cue = moveCue(options.bestMove, options.bestMove.dialogue);
  guidance.draw = () => {
    if (!element.isConnected) return;
    const { layer, overflow } = guidance;
    Object.assign(layer.style, {
      left: element.offsetLeft + "px", top: element.offsetTop + "px",
      width: element.offsetWidth + "px", height: element.offsetHeight + "px"
    });
    drawBoardCues(layer, overflow, [cue], element, options.state);
  };
  queueMicrotask(() => guidance.draw());
}

if (typeof window !== "undefined") {
  window.addEventListener("resize", () => {
    for (const frame of document.querySelectorAll(".board-frame-with-cues")) guidanceByBoard.get(frame.firstElementChild)?.draw();
  });
}

function startingPosition() {
  const squares = new Map();
  const place = (row, column, type, side) => squares.set(`${row},${column}`, { type, side });

  for (let i = 0; i < 8; i++) {
    place(0, i, standard[i], "black");
    place(1, i, "p", "black");
    place(6, i, "p", "white");
    place(7, i, standard[i], "white");
  }

  return squares;
}

const directions = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

function bindKeyboardMoves(element, size) {
  element.addEventListener("keydown", event => {
    const direction = directions[event.key];
    if (!direction || !event.target.matches("button.square")) return;
    const index = [...element.children].indexOf(event.target);
    const [rankStep, fileStep] = direction;
    let rank = Math.floor(index / size) + rankStep;
    let file = index % size + fileStep;
    event.preventDefault();
    while (rank >= 0 && rank < size && file >= 0 && file < size) {
      const square = element.children[rank * size + file];
      if (square.matches("button.square")) {
        square.focus({ preventScroll: true });
        return;
      }
      rank += rankStep;
      file += fileStep;
    }
  });
}

export function board(theme, sample = false, options = {}) {
  const size = sample ? 4 : 8;
  const layout = `${size}:${options.side === "b"}:${Boolean(options.select)}`;
  const existing = !sample && options.frame;
  const reuse = existing && boardLayouts.get(existing) === layout;
  const element = reuse ? existing.firstElementChild : document.createElement("div");
  if (!reuse) {
    element.className = sample ? "board sample" : "board";
    if (sample) element.setAttribute("aria-hidden", "true");
    else element.setAttribute("aria-label", "Chessboard");
    element.style.setProperty("--size", size);
  }
  for (const color of ["light", "dark", "frame", "stroke"]) {
    const property = "--" + color;
    if (element.style.getPropertyValue(property) !== theme[color]) element.style.setProperty(property, theme[color]);
  }
  boardOptions.set(element, options);
  const targets = new Map(options.targets?.map(target => [target.to, target]));
  // A premove or an optimistic move can change the visible attack lines.
  // Only draw check on the confirmed position that the engine evaluated.
  const state = options.state;
  const projected = options.preview?.board && options.preview.board !== state?.board;
  const checkedColors = new Set(projected ? [] : state?.status === "check" || state?.status === "checkmate" ? [state.turn] : []);
  const last = options.state?.lastMove;

  const reverse = options.side === "b";
  const files = Array.from({ length: size }, (_, index) => "abcdefgh"[reverse ? size - index - 1 : index]);
  const ranks = Array.from({ length: size }, (_, index) => reverse ? index + 1 : size - index);
  const position = !sample && !options.state ? startingPosition() : null;
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const address = files[column] + ranks[row];
      const square = reuse ? element.children[row * size + column]
        : document.createElement(options.select ? "button" : "div");
      const encoded = sample ? previewPosition[address] : (options.preview?.board ?? options.state?.board)?.[address];
      const piece = sample || options.state ? (encoded && { type: encoded[1], side: chessPieceSide(encoded[0]) }) : position?.get(`${size - ranks[row]},${"abcdefgh".indexOf(files[column])}`);
      const art = piece && `${piece.type.toLowerCase()}-${piece.side}`;
      const checked = piece?.type.toUpperCase() === "K" && options.state?.board[address] === encoded && checkedColors.has(encoded?.[0]);
      const steps = options.preview?.trail?.get(address);
      const legalTarget = targets.get(address);
      const isSelected = options.selected === address;
      const isMarked = options.marks?.has(address);
      const apple = options.apples?.has(address);
      const isPlanned = options.preview?.destinations?.has(address);
      const isLast = last?.from === address || last?.to === address;
      const suggestion = (options.bestMove?.from === address || options.hintOrigin === address) ? "from" : options.bestMove?.to === address ? "to" : "";
      const draggable = options.select && options.canDrag?.(address);
      const dragging = options.dragSource === address;
      const wrong = options.wrong === address;
      const grade = piece && options.grade?.square === address ? options.grade.name : null;
      const visual = [apple, grade, art, theme.id, checked, steps?.join("·"), Boolean(legalTarget),
        Boolean(legalTarget?.capture), isSelected, isMarked, isPlanned, isLast, suggestion, draggable, dragging, wrong].join("|");
      if (reuse && squareVisuals.get(square) === visual) continue;
      squareVisuals.set(square, visual);

      let image;
      if (reuse) {
        for (const child of [...square.children]) {
          if (child.classList.contains("chess-piece")) image = child;
          else child.remove();
        }
      }
      const annotationMark = square.classList.contains("analysis-marked");
      square.className = (row + column) % 2 ? "square dark" : "square";
      if (annotationMark) square.classList.add("analysis-marked");
      if (draggable) square.classList.add("drag-enabled");
      if (dragging) square.classList.add("drag-source");
      if (wrong) square.classList.add("puzzle-wrong");
      if (!sample) {
        const description = piece ? `${piece.side} ${pieceName(piece.type)}` : apple ? "apple" : "empty";
        square.dataset.square = address;
        square.setAttribute("aria-label", `${address}, ${description}`);
        if (column === 0) square.dataset.rank = ranks[row];
        if (row === size - 1) square.dataset.file = files[column];
      }
      if (image && (!piece || image.dataset.art !== art || image.dataset.artTheme !== theme.id)) {
        image.remove();
        image = undefined;
      }
      if (piece) {
        if (!image) {
          image = createChessPiece(piece.type, piece.side, theme.id);
          square.append(image);
        }
      }
      if (apple) {
        const icon = marker("lesson-apple");
        icon.innerHTML = appleIcon;
        square.append(icon);
      }
      const gradeArt = grade ? moveBadgeArt(grade) : "";
      if (gradeArt) {
        const badge = marker("classification-marker");
        badge.innerHTML = gradeArt;
        badge.title = grade;
        square.setAttribute("aria-label", square.getAttribute("aria-label") + ", " + grade);
        square.append(badge);
      }
      if (checked) {
        square.classList.add("checked");
        const check = marker("check-marker");
        check.innerHTML = checkCharm;
        square.append(check);
        square.setAttribute("aria-label", square.getAttribute("aria-label") + ", in check");
      }
      if (!sample) {
        square.classList.toggle("selected", options.selected === address);
        if (legalTarget) {
          square.setAttribute("aria-label", square.getAttribute("aria-label") + ", legal destination");
          square.append(marker(legalTarget.capture || piece ? "move-marker capture-marker" : "move-marker"));
        }
        square.classList.toggle("target", Boolean(legalTarget));
      }
      if (!sample) {
        square.classList.toggle("last-move", isLast);
        if (isPlanned) {
          square.classList.add("premove-preview");
          square.setAttribute("aria-label", square.getAttribute("aria-label") + ", planned position");
        }
        if (steps) {
          square.classList.add("premove-trail");
          square.append(marker("premove-marker", steps.join("·")));
          square.setAttribute("aria-label", square.getAttribute("aria-label") +
            `, queued ${steps.length === 1 ? "move" : "moves"} ${steps.join(", ")}`);
        }
        if (suggestion) {
          const target = suggestion === "to";
          square.classList.add(target ? "best-move-to" : "best-move-from");
          square.setAttribute("aria-label", square.getAttribute("aria-label") +
            (target ? ", best move destination" : ", best move origin"));
        }
      }
      if (options.select) {
        square.type = "button";
        square.setAttribute("aria-pressed", String(options.selected === address));
        if (!reuse) {
          square.addEventListener("click", () => boardOptions.get(element).select(address));
          square.addEventListener("contextmenu", event => {
            const { mark } = boardOptions.get(element);
            if (!mark) return;
            event.preventDefault();
            square.classList.toggle("marked");
            mark(address);
          });
        }
        square.classList.toggle("marked", options.marks?.has(address) ?? false);
      }
      if (!reuse) element.append(square);
    }
  }
  if (sample) return element;
  if (reuse) { updateGuidance(existing, element, options); return existing; }
  if (options.select) bindKeyboardMoves(element, size);

  const frame = document.createElement("div");
  frame.className = "board-frame";
  frame.append(element);
  boardLayouts.set(frame, layout);
  updateGuidance(frame, element, options);
  return frame;
}


function marker(className, text = "") {
  const element = document.createElement("span");
  element.className = className;
  element.setAttribute("aria-hidden", "true");
  element.textContent = text;
  return element;
}
