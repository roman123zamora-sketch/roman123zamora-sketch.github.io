import { starDisplay } from "../ui/training-stars.js";
import { learnPractice } from "./practice-lessons.js";
import { basicLevels } from "./basic-lessons.js";
import { openBasics } from "./learn-basics.js";
import { accountStorageKey, readSetting, writeSetting } from "../game/session.js";
import { movementLessons } from "../game/piece-movement.js";
import { openingFamilies, openingLines } from "./opening-lines.js";
import { openOpening } from "./learn-openings.js";
import { movementExerciseId, openMovement } from "./learn-movement.js";

const progressKey = "exalted-chess-learn-v2";

export default function learn(content) {
  const key = accountStorageKey(progressKey);
  let saved;
  try { saved = JSON.parse(readSetting(key)); } catch { /* Start with a fresh view. */ }
  saved ??= {};
  const openings = saved.openings ?? {};
  const expanded = saved.learnMenuVersion === 1 ? saved.expanded ?? {} : {};
  const movement = saved.movement ?? {};
  const basics = saved.basics ?? {};
  const practice = saved.practice ?? {};
  if (movement.completed) movement.completed = movement.completed.filter(id => !["P-2", "P-3", "P-5"].includes(id));
  let closeExercise;
  let view = saved.view;
  const panel = document.createElement("article");
  panel.className = "panel page learn";
  content.append(panel);

  const save = () => writeSetting(key, JSON.stringify({ ...saved, learnMenuVersion: 1, openings, expanded, movement, basics, practice, view }));

  function practiceGroup(group) {
    const key = "learn-practice-" + group.id;
    return `<details class="learn-section puzzle-menu" data-section="${key}" ${(expanded[key] ?? group.id === "root") ? "open" : ""}>
      <summary><h2>${group.title}</h2></summary>
      <div class="learn-basics-sections">
      ${(group.groups ?? []).map(practiceGroup).join("")}
      ${(group.lessons ?? []).map(lesson => {
        const topic = "learn-topic-" + lesson.id;
        const completed = (practice[lesson.id] ?? []).filter(id => lesson.exercises.some(exercise => exercise.id === id));
        return `<details class="puzzle-menu learn-practice-topic" data-section="${topic}" ${expanded[topic] ? "open" : ""}>
          <summary><span>${lesson.title}</span><span class="movement-count">${completed.length}/${lesson.exercises.length}</span></summary>
          <div class="practice-exercise-picker">
            <button type="button" class="learn-row" data-practice-lesson="${lesson.id}">
              <strong>${completed.length === lesson.exercises.length ? "Replay lesson" : completed.length ? "Continue" : "Start lesson"}</strong><span aria-hidden="true">→</span>
            </button>
            <div class="puzzle-number-grid">${lesson.exercises.map((exercise, index) => `
              <button type="button" data-practice-lesson="${lesson.id}" data-practice-step="${index}"
                aria-label="Exercise ${index + 1}, ${practice.scores?.[lesson.id]?.[exercise.id] ?? 0} of 3 stars">
                ${index + 1} <span class="puzzle-stars">${starDisplay(practice.scores?.[lesson.id]?.[exercise.id])}</span>
              </button>`).join("")}</div>
          </div>
        </details>`;
      }).join("")}

      </div>
    </details>`;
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
      <h1 tabindex="-1">Learn</h1><div class="learn-columns">
      <details class="learn-section puzzle-menu learn-basics" data-section="basics" ${expanded.basics !== false ? "open" : ""}>
        <summary><h2>Basics</h2></summary>
        <div class="learn-basics-sections">
      <details class="learn-section puzzle-menu" data-section="movement" ${expanded.movement === true ? "open" : ""}>
        <summary><h2>Piece Movement</h2></summary>
        <ul>${movementLessons.map((piece, index) => {
          const completed = piece.exercises.filter((_, step) => movement.completed?.includes(movementExerciseId(piece, step))).length;
          return `<li><button type="button" class="learn-row" data-movement="${index}">
            <strong>${piece.name}</strong><span>${completed}/${piece.exercises.length}</span>
            <span aria-hidden="true">→</span>
          </button></li>`;
        }).join("")}</ul>
      </details>
      ${basicLevels.map(level => `
        <details class="learn-section puzzle-menu" data-section="${level.id}" ${expanded[level.id] ? "open" : ""}>
          <summary><h2>${level.title}</h2></summary>
          <ul>${level.lessons.map(lesson => `
            <li><button type="button" class="learn-row" data-basic="${lesson.id}">
              <strong>${lesson.title}</strong><span>${basics[lesson.id]?.length ?? 0}/${lesson.exercises.length}</span>
              <span aria-hidden="true">→</span>
            </button></li>`).join("")}</ul>
        </details>`).join("")}
        </div>
      </details>
      ${practiceGroup({ id: "root", title: "Practice", groups: learnPractice })}
      <details class="learn-section puzzle-menu learn-openings" data-section="openings" ${expanded.openings !== false ? "open" : ""}>
        <summary><h2>Openings</h2></summary>
        <p class="help opening-group-note">Grouped by the side that usually chooses the opening. You can practice either side.</p>
        ${[["w", "White openings"], ["b", "Black defenses"]].map(([side, title]) => `
          <section class="opening-group">
            <h3>${title}</h3>
            ${openingFamilies.filter(family => family.side === side).map(family => `
              <details class="opening-family puzzle-menu" data-section="${family.id}" ${expanded[family.id] ? "open" : ""}>
                <summary><h4>${family.title}</h4></summary>
                <ul>${family.lines.map((line, index) => `
                  <li class="opening-lesson-row">
                    <button type="button" class="learn-row" data-opening="${line.id}">
                      <strong>${index ? line.title : "Main lesson"}</strong>
                      <span>${openings[line.id]?.trail?.length ? "Resume" : "Open"}</span><span aria-hidden="true">→</span>
                    </button>
                    ${index ? `<div class="opening-starts action-row">
                      <button type="button" data-opening="${line.id}" data-start="first">Start from move one</button>
                      <button type="button" data-opening="${line.id}" data-start="decision">Jump to decision</button>
                    </div>` : ""}
                  </li>`).join("")}</ul>
              </details>`).join("")}
          </section>`).join("")}
      </details></div>`;
    for (const group of panel.querySelectorAll("details[data-section]")) {
      group.ontoggle = () => { expanded[group.dataset.section] = group.open; save(); };
    }
    for (const button of panel.querySelectorAll("[data-opening], [data-basic], [data-practice-lesson], [data-movement]")) {
      button.onclick = () => {
        const { opening, basic, practiceLesson, practiceStep, movement: piece, start } = button.dataset;
        openView(opening ? { opening } : basic ? { basic } :
          practiceLesson ? { practiceLesson, practiceStep } : { movement: true }, start, piece === undefined ? undefined : Number(piece));
      };
    }
    if (focus) panel.querySelector("h1").focus();
  }

  function openView(next, start, firstPiece) {
    if (!next) return;
    const { opening, basic, practiceLesson, practiceStep, movement: movementView } = next;
    const pages = basic ? basicLevels : practicePages;
    const id = basic ?? practiceLesson;
    const level = id && pages.find(item => item.lessons.some(lesson => lesson.id === id));
    const lesson = opening ? openingLines.find(item => item.id === opening) : level?.lessons.find(item => item.id === id);
    if (!lesson && !movementView) return;
    view = next;
    save();
    if (opening) closeExercise = openOpening(panel, lesson, openings, save, exitExercise, start);
    else if (movementView) closeExercise = openMovement(panel, movement, save, exitExercise, firstPiece);
    else closeExercise = openBasics(panel, level, lesson, basic ? basics : practice, save, exitExercise,
      practiceStep === undefined ? undefined : Number(practiceStep), (entryId, step) => {
        view = { ...(basic ? { basic: entryId } : { practiceLesson: entryId }), practiceStep: step };
        save();
      });
  }

  const route = location.hash.match(/^#learn\/practice\/([\w-]+)(?:\/([\w-]+))?$/);
  if (location.hash === "#learn/practice") expanded["learn-practice-root"] = true;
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
