import { cardArt, iconColors } from "../ui/icon-art.js";
import { board } from "../ui/chessboard.js";
import { getTheme } from "../ui/board-themes.js";
import { starDisplay } from "../ui/training-stars.js";
import { learnPractice } from "./practice-lessons.js";
import { basicLevels } from "./basic-lessons.js";
import { openBasics } from "./learn-basics.js";
import { accountStorageKey, readSetting, writeSetting } from "../game/session.js";
import { movementLessons } from "../game/piece-movement.js";
import { openingFamilies, openingLines } from "./opening-lines.js";
import { openOpening, openingLineColors } from "./learn-openings.js";
import { movementExerciseId, openMovement } from "./learn-movement.js";

const progressKey = "exalted-chess-learn-v2";

const categoryArt = {
  Basics: `
    <path d="M11 27c5-3 6-8 6-12h6c0 4 1 9 6 12v3H11Z"/>
    <circle cx="20" cy="10" r="6"/>
    <path d="M10 29h20l3 6H7Z" fill="${iconColors.accent}"/>
    <path d="M14 22h12" fill="none"/>`,
  Practice: `
    <circle cx="18" cy="22" r="14"/>
    <circle cx="18" cy="22" r="9" fill="${iconColors.accent}"/>
    <circle cx="18" cy="22" r="4"/>
    <path d="m19 22 12-12" fill="none" stroke-width="3"/>
    <path d="m29 12 1-7 3 3 4 1-5 5Z" fill="${iconColors.accent}"/>`,
  Openings: `
    <path d="M20 11C16 7 10 6 4 8v23c6-2 12-1 16 3 4-4 10-5 16-3V8c-6-2-12-1-16 3Z"/>
    <path d="M20 11v23c4-4 10-5 16-3V8c-6-2-12-1-16 3Z" fill="${iconColors.accent}"/>
    <path d="M9 15c2 0 5 .6 7 2m-7 4c2 0 5 .6 7 2m8-6c2-1.4 5-2 7-2m-7 8c2-1.4 5-2 7-2" fill="none" stroke-width="1.6"/>`,
};

export default function learn(content) {
  const key = accountStorageKey(progressKey);
  let saved;
  try { saved = JSON.parse(readSetting(key)); } catch { /* Start with a fresh view. */ }
  saved ??= {};
  const expanded = saved.learnMenuVersion === 1 ? saved.expanded ?? {} : {};
  const movement = saved.movement ?? {};
  const basics = saved.basics ?? {};
  const practice = saved.practice ?? {};
  if (movement.completed) movement.completed = movement.completed.filter(id => !["P-2", "P-3", "P-5"].includes(id));
  let closeExercise;
  let view = saved.view?.opening ? undefined : saved.view;
  let category = location.hash.startsWith("#learn/practice") ? "Practice" : saved.category ?? "Basics";
  if (!Object.hasOwn(categoryArt, category)) category = "Basics";
  const panel = document.createElement("article");
  panel.className = "panel page learn";
  content.append(panel);

  const save = () => writeSetting(key, JSON.stringify({ ...saved, learnMenuVersion: 1, expanded, movement, basics, practice, view, category }));

  function exerciseGrid(items, attributes, score) {
    return `<div class="puzzle-number-grid">${items.map((item, index) => {
      const stars = score(item, index) ?? 0;
      return `<button type="button" ${attributes} data-step="${index}" aria-label="Exercise ${index + 1}, ${stars} of 3 stars">
        ${index + 1}<span class="puzzle-stars">${starDisplay(stars)}</span></button>`;
    }).join("")}</div>`;
  }

  function exerciseTopic(title, completed, items, attributes, score) {
    return `<details class="learn-practice-topic puzzle-menu" name="learn-topic">
      <summary><span>${title}</span><span class="movement-count">${completed}/${items.length}</span></summary>
      <div class="practice-exercise-picker">
        <button type="button" class="learn-row" ${attributes}>
          <strong>${completed === items.length ? "Replay lesson" : completed ? "Continue" : "Start lesson"}</strong><span aria-hidden="true">→</span>
        </button>
        ${exerciseGrid(items, attributes, score)}
      </div>
    </details>`;
  }

  function practiceGroup(group) {
    return `<section class="learn-catalog-group"><h3>${group.title}</h3>
      ${(group.groups ?? []).map(practiceGroup).join("")}
      ${(group.lessons ?? []).map(lesson => exerciseTopic(lesson.title,
        lesson.exercises.filter(exercise => practice[lesson.id]?.includes(exercise.id)).length,
        lesson.exercises, `data-practice-lesson="${lesson.id}"`, (exercise, index) => practice.scores?.[lesson.id]?.[exercise.id ?? index])).join("")}
    </section>`;
  }
  const exitExercise = () => {
    view = undefined;
    save();
    if (location.hash !== "#learn") location.hash = "#learn";
    else home(true);
  };

  const practicePages = learnPractice.flatMap(group => group.groups ?? [group]);

  function home(focus = false) {
    closeExercise?.();
    closeExercise = undefined;
    panel.classList.remove("learn-in-lesson");
    panel.innerHTML = `
      <div class="learn-overview board-layout">
        <nav class="learn-switcher panel" aria-label="Learn sections">
          <div class="time-category-grid">
          ${Object.entries(categoryArt).map(([name, art]) => `<button type="button" class="time-card" data-category="${name}" aria-pressed="${name === category}" aria-controls="learn-catalog">
            <strong>${name}</strong>${cardArt(art)}
          </button>`).join("")}
          </div>
        </nav>
        <div class="learn-preview board-stage" aria-label="Empty lesson board"><div class="board-slot"></div></div>
        <section class="learn-catalog" id="learn-catalog" aria-labelledby="learn-category-heading">
          <h1 id="learn-category-heading" tabindex="-1">${category}</h1><div class="learn-catalog-content" role="group" aria-label="Lesson list" tabindex="0"></div>
        </section>
      </div>`;

    panel.querySelector(".board-slot").append(board(getTheme(), false, { state: { board: {} } }));
    for (const button of panel.querySelectorAll("[data-category]")) {
      button.onclick = () => {
        category = button.dataset.category;
        save();
        for (const option of panel.querySelectorAll("[data-category]")) {
          option.setAttribute("aria-pressed", String(option === button));
        }
        panel.querySelector("h1").textContent = category;
        renderCatalog();
      };
    }
    renderCatalog();
    if (focus) panel.querySelector("h1").focus();
  }

  function renderCatalog() {
    const catalog = panel.querySelector(".learn-catalog-content");
    const groups = {
      Basics: () => `<section class="learn-catalog-group"><h3>Piece Movement</h3>
        ${movementLessons.map((piece, index) => exerciseTopic(piece.name,
          piece.exercises.filter((_, step) => movement.completed?.includes(movementExerciseId(piece, step))).length,
          piece.exercises, `data-movement="${index}"`, (_, step) => movement.scores?.[movementExerciseId(piece, step)])).join("")}
        </section>${basicLevels.map(level => `<section class="learn-catalog-group"><h3>${level.title}</h3>
          ${level.lessons.map(lesson => exerciseTopic(lesson.title, basics[lesson.id]?.length ?? 0,
            lesson.exercises, `data-basic="${lesson.id}"`, (item, index) => basics.scores?.[lesson.id]?.[item.id ?? index])).join("")}
        </section>`).join("")}`,
      Practice: () => learnPractice.map(practiceGroup).join(""),
      Openings: () => `
        ${[["w", "White openings"], ["b", "Black defenses"]].map(([side, title]) => `
          <section class="learn-catalog-group opening-group">
            <h3>${title}</h3>
            ${openingFamilies.filter(family => family.side === side).map(family => `
              <details class="opening-family puzzle-menu" name="learn-opening" data-section="${family.id}" ${expanded[family.id] ? "open" : ""}>
                <summary><h4>${family.title}</h4></summary>
                <ul>${family.lines.map((line, index) => {
                  const shortTitle = line.title.startsWith(family.title)
                    ? line.title.slice(family.title.length).replace(/^[, ]+/, "")
                    : line.title;
                  return `
                  <li class="opening-lesson-row" style="--line-color: ${openingLineColors.get(line.id)}">
                    <strong class="opening-lesson-title" id="opening-title-${line.id}">${index ? shortTitle : "Opening overview"}</strong>
                    <div class="opening-starts" role="group" aria-labelledby="opening-title-${line.id}">
                      <button type="button" data-opening="${line.id}" data-start="first">Start</button>
                      ${line.jump > 0 ? `<button type="button" data-opening="${line.id}" data-start="decision">Decision</button>` : ""}
                    </div>
                  </li>`;
                }).join("")}</ul>
              </details>`).join("")}
          </section>`).join("")}
      `,
    };
    catalog.innerHTML = groups[category]();
    catalog.scrollTo({ top: 0, behavior: "instant" });
    for (const group of catalog.querySelectorAll("details[data-section]")) {
      group.ontoggle = () => { expanded[group.dataset.section] = group.open; save(); };
    }
    for (const button of catalog.querySelectorAll("[data-opening], [data-basic], [data-practice-lesson], [data-movement]")) {
      button.onclick = () => {
        const { opening, basic, practiceLesson, step, movement: piece, start } = button.dataset;
        openView(opening ? { opening } : basic ? { basic, practiceStep: step } :
          practiceLesson ? { practiceLesson, practiceStep: step } : { movement: true, piece: Number(piece), practiceStep: step }, start);
      };
    }
  }

  function openView(next, start) {
    if (!next) return;
    const { opening, basic, practiceLesson, practiceStep, movement: movementView } = next;
    const pages = basic ? basicLevels : practicePages;
    const id = basic ?? practiceLesson;
    const level = id && pages.find(item => item.lessons.some(lesson => lesson.id === id));
    const lesson = opening ? openingLines.find(item => item.id === opening) : level?.lessons.find(item => item.id === id);
    if (!lesson && !movementView) return;
    view = opening ? undefined : next;
    save();
    if (opening) closeExercise = openOpening(panel, lesson, exitExercise, start);
    else if (movementView) closeExercise = openMovement(panel, movement, save, exitExercise, next.piece, practiceStep === undefined ? undefined : Number(practiceStep));
    else closeExercise = openBasics(panel, level, lesson, basic ? basics : practice, save, exitExercise,
      practiceStep === undefined ? undefined : Number(practiceStep), (entryId, step) => {
        view = { ...(basic ? { basic: entryId } : { practiceLesson: entryId }), practiceStep: step };
        save();
      });
  }

  const route = location.hash.match(/^#learn\/practice\/([\w-]+)(?:\/([\w-]+))?$/);
  home();
  if (route) {
    const [, lessonId, exerciseId] = route;
    const level = practicePages.find(page => page.lessons?.some(lesson => lesson.id === lessonId));
    const lesson = level?.lessons.find(item => item.id === lessonId);
    const step = lesson?.exercises.findIndex(item => item.id === exerciseId);
    openView({ practiceLesson: lessonId, practiceStep: step >= 0 ? step : undefined });
  } else if (location.hash === "#learn") openView(view);
  return () => closeExercise?.();
}
