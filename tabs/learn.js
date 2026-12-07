import { learnPractice } from "./practice-lessons.js";
import { basicLevels } from "./basic-lessons.js";
import { openBasics } from "./learn-basics.js";
import { accountStorageKey, readSetting, writeSetting } from "../game/session.js";
import { movementLessons } from "../game/piece-movement.js";
import { openingFamilies, openingLines } from "./opening-lines.js";
import { openOpening } from "./learn-openings.js";
import { openMovement } from "./learn-movement.js";

const progressKey = "exalted-chess-learn-v2";
const movementCount = movementLessons.reduce((count, lesson) => count + lesson.exercises.length, 0);

export default function learn(content) {
  let saved;
  try { saved = JSON.parse(readSetting(accountStorageKey(progressKey))); } catch { /* Start with a fresh view. */ }
  saved ??= {};
  const openings = saved.openings ?? {};
  const expanded = saved.expanded ?? {};
  const movement = saved.movement ?? {};
  const basics = saved.basics ?? {};
  const practice = saved.practice ?? {};
  if (movement.completed) movement.completed = movement.completed.filter(id => !["P-2", "P-3", "P-5"].includes(id));
  let closeExercise;
  const panel = document.createElement("article");
  panel.className = "panel page learn";
  content.append(panel);

  const save = () => writeSetting(accountStorageKey(progressKey), JSON.stringify({ ...saved, openings, expanded, movement, basics, practice }));

  function practiceGroup(group) {
    const key = "learn-practice-" + group.id;
    return `<details class="learn-section" data-section="${key}" ${expanded[key] ? "open" : ""}>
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
            <div class="action-row">${lesson.exercises.map((exercise, index) => `
              <button type="button" data-practice-lesson="${lesson.id}" data-practice-step="${index}"
                aria-label="Exercise ${index + 1}${completed.includes(exercise.id) ? ", complete" : ""}">
                ${index + 1}${completed.includes(exercise.id) ? " ✓" : ""}
              </button>`).join("")}</div>
          </div>
        </details>`;
      }).join("")}

      </div>
    </details>`;
  }
  const practicePages = learnPractice.flatMap(group => group.groups ?? [group]);

  function home(focus = false) {
    closeExercise?.();
    closeExercise = undefined;
    panel.classList.remove("learn-in-lesson");
    panel.innerHTML = `
      <h1 tabindex="-1">Learn</h1>
      <details class="learn-section learn-basics" data-section="basics" ${expanded.basics !== false ? "open" : ""}>
        <summary><h2>Basics</h2></summary>
        <div class="learn-basics-sections">
      <details class="learn-section" data-section="movement" ${expanded.movement !== false ? "open" : ""}>
        <summary><h2>Piece Movement</h2></summary>
        <div class="learn-summary">
          <progress max="${movementCount}" value="${movement.completed?.length ?? 0}" aria-label="Movement exercise completion"></progress>
          <span>${movement.completed?.length ?? 0} of ${movementCount} exercises complete</span>
          <button type="button" class="primary" data-movement>${movement.board ? "Continue exercises" : "Start exercises"}</button>
        </div>
      </details>
      ${basicLevels.map(level => `
        <details class="learn-section" data-section="${level.id}" ${expanded[level.id] ? "open" : ""}>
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
      <details class="learn-section learn-openings" data-section="openings" ${expanded.openings ? "open" : ""}>
        <summary><h2>Openings</h2></summary>
        <p class="help opening-group-note">Grouped by the side that usually chooses the opening. You can practice either side.</p>
        ${[["w", "White openings"], ["b", "Black defenses"]].map(([side, title]) => `
          <section class="opening-group">
            <h3>${title}</h3>
            ${openingFamilies.filter(family => family.side === side).map(family => `
              <details class="opening-family" data-section="${family.id}" ${expanded[family.id] ? "open" : ""}>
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
      </details>`;
    for (const group of panel.querySelectorAll("details[data-section]")) {
      group.ontoggle = () => { expanded[group.dataset.section] = group.open; save(); };
    }
    for (const button of panel.querySelectorAll("[data-opening]")) {
      button.onclick = () => {
        const lesson = openingLines.find(item => item.id === button.dataset.opening);
        closeExercise = openOpening(panel, lesson, openings, save, () => {
          home();
          panel.querySelector(`[data-opening="${lesson.id}"]`)?.focus();
        }, button.dataset.start);
      };
    }
    for (const button of panel.querySelectorAll("[data-basic]")) {
      button.onclick = () => {
        const id = button.dataset.basic;
        const level = basicLevels.find(level => level.lessons.some(lesson => lesson.id === id));
        const lesson = level.lessons.find(lesson => lesson.id === id);
        closeExercise = openBasics(panel, level, lesson, basics, save, () => {
          home();
          panel.querySelector(`[data-basic="${id}"]`)?.focus();
        });
      };
    }
    for (const button of panel.querySelectorAll("[data-practice-lesson]")) {
      button.onclick = () => {
        const id = button.dataset.practiceLesson;
        const level = practicePages.find(page => page.lessons?.some(lesson => lesson.id === id));
        const lesson = level.lessons.find(item => item.id === id);
        closeExercise = openBasics(panel, level, lesson, practice, save, () => {
          home();
          panel.querySelector(`[data-section="learn-topic-${id}"] > summary`)?.focus();
        }, button.dataset.practiceStep === undefined ? undefined : Number(button.dataset.practiceStep));
      };
    }
    panel.querySelector("[data-movement]").onclick = () => {
      closeExercise = openMovement(panel, movement, save, () => {
        home();
        panel.querySelector("[data-movement]")?.focus();
      });
    };
    if (focus) panel.querySelector("h1").focus();
  }

  if (location.hash === "#learn/practice") expanded["learn-practice-root"] = true;
  home();
  const route = location.hash.match(/^#learn\/practice\/([\w-]+)(?:\/([\w-]+))?$/);
  if (route) {
    const [, lessonId, exerciseId] = route;
    const level = practicePages.find(page => page.lessons?.some(lesson => lesson.id === lessonId));
    const lesson = level?.lessons.find(item => item.id === lessonId);
    if (lesson) {
      const step = lesson.exercises.findIndex(item => item.id === exerciseId);
      closeExercise = openBasics(panel, level, lesson, practice, save, () => { location.hash = "#learn"; },
        step < 0 ? undefined : step);
    }
  }
  return () => closeExercise?.();
}
