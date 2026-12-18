import { lineIcon } from "../ui/icon-art.js";
import { chessPieceAsset } from "../ui/chess-pieces.js";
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

const tracks = {
  Basics: { piece: "p", description: "Learn the moves and rules, one skill at a time." },
  Practice: { piece: "n", description: "Train a tactic, checkmate, or endgame at your own pace." },
  Openings: { piece: "b", description: "Explore opening plans and playable lines for both colors." },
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
  let view;
  let lastLesson = saved.lastLesson ?? (saved.view?.opening ? undefined : saved.view);
  let filter = "";
  let search = "";
  let shown = 12;
  let returnKey;
  let returnScroll;
  let returnWindow;
  let category = location.hash.startsWith("#learn/practice") ? "Practice" : saved.category ?? "Basics";
  if (!Object.hasOwn(tracks, category)) category = "Basics";
  const panel = document.createElement("article");
  panel.className = "panel page learn";
  content.append(panel);

  const save = () => writeSetting(key, JSON.stringify({ ...saved, learnMenuVersion: 1, expanded, movement, basics, practice, view, lastLesson, category }));

  function exerciseGrid(items, attributes, score) {
    return `<div class="puzzle-number-grid">${items.map((item, index) => {
      const stars = score(item, index) ?? 0;
      return `<button type="button" ${attributes} data-step="${index}" aria-label="Exercise ${index + 1}, ${stars} of 3 stars">
        ${index + 1}<span class="puzzle-stars">${starDisplay(stars)}</span></button>`;
    }).join("")}</div>`;
  }

  const exitExercise = () => {
    view = undefined;
    save();
    if (location.hash !== "#learn") history.replaceState(history.state, "", "#learn");
    home(true);
    panel.closest("main").scrollTop = returnScroll ?? 0;
    window.scrollTo(0, returnWindow ?? 0);
  };

  const practicePages = learnPractice.flatMap(function lessonPages(group) {
    return [...(group.lessons ? [group] : []), ...(group.groups ?? []).flatMap(lessonPages)];
  });
  const allLessons = group => [...(group.lessons ?? []), ...(group.groups ?? []).flatMap(allLessons)];
  const pieceProgress = (piece, step) => movement.completed?.includes(movementExerciseId(piece, step));
  const makeTopic = (lesson, group, type) => {
    const items = lesson.exercises;
    const id = lesson.id;
    const progress = type === "basic" ? basics : practice;
    return {
      title: lesson.title, group, items, key: id,
      attributes: `data-${type}="${id}"`,
      done: items.filter((item, step) => progress[id]?.includes(item.id ?? step)).length,
      score: (item, step) => progress.scores?.[id]?.[item.id ?? step],
    };
  };
  function topics() {
    if (category === "Practice") return learnPractice.flatMap(group =>
      allLessons(group).map(lesson => makeTopic(lesson, group.title, "practice-lesson")));
    return [
      ...movementLessons.map((piece, index) => ({
        title: piece.name, group: "Piece movement", items: piece.exercises,
        key: `piece-${index}`, attributes: `data-movement="${index}"`,
        done: piece.exercises.filter((_, step) => pieceProgress(piece, step)).length,
        score: (_, step) => movement.scores?.[movementExerciseId(piece, step)],
      })),
      ...basicLevels.flatMap(level => allLessons(level).map(lesson => makeTopic(lesson, level.title, "basic"))),
    ];
  }
  function topicCard({title, group, items, key, attributes, done, score}) {
    return `<article class="exercise-card">
      <button type="button" class="exercise-launch" ${attributes} data-focus-key="${key}" aria-label="${done && done < items.length ? "Continue" : "Play"}: ${title}">
        <span class="exercise-card-label"><strong>${title}</strong><small>${group} · ${done}/${items.length} complete</small></span>
        <span class="exercise-card-arrow">${lineIcon("forward")}</span>
      </button>
      <details class="exercise-picker" name="exercise-picker"><summary>Pick an exercise</summary>
        ${exerciseGrid(items, attributes, score)}
      </details>
    </article>`;
  }

  function lessonName(entry) {
    if (entry.movement) return movementLessons[entry.piece]?.name;
    return (entry.basic ? basicLevels : learnPractice).flatMap(allLessons)
      .find(lesson => lesson.id === (entry.basic ?? entry.practiceLesson))?.title;
  }
  const pieceArt = (piece, className = "") =>
    `<img class="${className}" src="${chessPieceAsset(piece, "white")}" alt="" draggable="false">`;


  function home(focus = false) {
    closeExercise?.();
    closeExercise = undefined;
    panel.classList.remove("learn-in-lesson");
    panel.innerHTML = `
      <div class="learn-academy">
        <header class="academy-masthead">
          <div>
          <h1 tabindex="-1">Learn chess</h1>
          <p>Start with the rules, build a skill, or study an opening.</p></div>
          <div class="academy-illustration" aria-hidden="true">${pieceArt("n")}${pieceArt("k")}${pieceArt("p")}</div>
        </header>
        <nav class="academy-tracks" aria-label="Learn sections">
          ${Object.entries(tracks).map(([name, track]) => `<button type="button" data-category="${name}" aria-pressed="${name === category}" aria-controls="learn-catalog">
            ${pieceArt(track.piece)}<span><strong>${name}</strong><small>${track.description}</small></span>
          </button>`).join("")}
        </nav>
        <section class="learn-catalog academy-catalog" id="learn-catalog" aria-labelledby="learn-category-heading">
          <div class="learn-catalog-content"></div>
        </section>
      </div>`;
    for (const button of panel.querySelectorAll("[data-category]")) {
      button.onclick = () => {
        category = button.dataset.category;
        filter = ""; search = ""; shown = 12;
        save();
        for (const option of panel.querySelectorAll("[data-category]")) {
          option.setAttribute("aria-pressed", String(option === button));
        }
        renderCatalog();
      };
    }
    renderCatalog();
    if (focus) {
      const origin = [...panel.querySelectorAll("[data-focus-key]")].find(button => button.dataset.focusKey === returnKey);
      (origin ?? panel.querySelector("h1")).focus({preventScroll: true});
    }
  }

  function renderCatalog() {
    const catalog = panel.querySelector(".learn-catalog-content");
    const archived = lastLesson && (category === "Practice" ? lastLesson.practiceLesson :
      category === "Basics" ? lastLesson.basic || lastLesson.movement : false) && lessonName(lastLesson);
    const openingCatalog = () => `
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
      `;
    if (category === "Openings") {
      catalog.innerHTML = `<h2 id="learn-category-heading">Opening library</h2>${openingCatalog()}`;
    } else {
      const choices = topics();
      const options = [...new Set(choices.map(topic => topic.group))];
      catalog.innerHTML = `${archived ? `<div class="academy-next">
        <strong>${archived}</strong>
        <button type="button" data-continue data-focus-key="resume" class="primary">Resume ${lineIcon("forward")}</button>
        </div>` : ""}
        <div class="academy-list-heading"><h2 id="learn-category-heading">${category} exercises</h2></div>
        <div class="exercise-filters">
          <label>Find an exercise<input type="search" data-exercise-search placeholder="${category === "Practice" ? "Try forks or endgames" : "Try pawn or castling"}" autocomplete="off"></label>
          <label>Topic<select data-exercise-filter><option value="">All topics</option>${options.map(name =>
            `<option>${name}</option>`).join("")}</select></label>
        </div>
        <p class="exercise-status" role="status"></p>
        <div class="exercise-results"></div>
        <button type="button" class="exercise-more" hidden>Show more exercises</button>`;
      const input = catalog.querySelector("[data-exercise-search]");
      const select = catalog.querySelector("[data-exercise-filter]");
      const results = catalog.querySelector(".exercise-results");
      const more = catalog.querySelector(".exercise-more");
      function update(moveFocus = false) {
        const words = search.trim().toLowerCase().split(/\s+/);
        const matches = choices.filter(topic => (!filter || topic.group === filter) &&
          words.every(word => `${topic.title} ${topic.group}`.toLowerCase().includes(word)));
        const previous = results.children.length;
        results.innerHTML = matches.slice(0, shown).map(topicCard).join("") ||
          '<p class="empty-state">No matches. Try another search or choose All topics.</p>';
        catalog.querySelector(".exercise-status").textContent = matches.length
          ? `Showing ${Math.min(shown, matches.length)} of ${matches.length} topics`
          : "0 topics";
        more.hidden = matches.length <= shown;
        if (moveFocus) results.children[previous]?.querySelector(".exercise-launch")?.focus();
      }
      input.value = search;
      select.value = filter;
      input.oninput = () => { search = input.value; shown = 12; update(); };
      select.onchange = () => { filter = select.value; shown = 12; update(); };
      more.onclick = () => { shown += 12; update(true); };
      update();
    }
    for (const group of catalog.querySelectorAll("details[data-section]")) {
      group.ontoggle = () => { expanded[group.dataset.section] = group.open; save(); };
    }
    catalog.onclick = event => {
      const button = event.target.closest("button");
      if (!button || !button.matches("[data-continue], [data-opening], [data-basic], [data-practice-lesson], [data-movement]")) return;
      returnKey = button.dataset.focusKey ?? button.closest(".exercise-card")?.querySelector(".exercise-launch")?.dataset.focusKey;
      returnScroll = panel.closest("main").scrollTop;
      returnWindow = window.scrollY;
      if (button.hasAttribute("data-continue")) openView(lastLesson);
      else {
        const { opening, basic, practiceLesson, step, movement: piece, start } = button.dataset;
        openView(opening ? { opening } : basic ? { basic, practiceStep: step } :
          practiceLesson ? { practiceLesson, practiceStep: step } : { movement: true, piece: Number(piece), practiceStep: step }, start);
      }
      panel.closest("main").scrollTop = 0;
      window.scrollTo(0, 0);
      panel.querySelector("h1")?.setAttribute("tabindex", "-1");
      panel.querySelector("h1")?.focus({preventScroll: true});
    };
  }

  function openView(next, start) {
    if (!next) return;
    const { opening, basic, practiceLesson, practiceStep, movement: movementView } = next;
    const pages = basic ? basicLevels : practicePages;
    const id = basic ?? practiceLesson;
    const level = id && pages.find(item => item.lessons?.some(lesson => lesson.id === id));
    const lesson = opening ? openingLines.find(item => item.id === opening) : level?.lessons.find(item => item.id === id);
    if (!lesson && !movementView) return;
    view = opening ? undefined : next;
    if (!opening) lastLesson = view;
    save();
    if (opening) closeExercise = openOpening(panel, lesson, exitExercise, start);
    else if (movementView) closeExercise = openMovement(panel, movement, save, exitExercise, next.piece,
      practiceStep === undefined ? undefined : Number(practiceStep), (piece, step) => {
        lastLesson = view = { movement: true, piece, practiceStep: step };
        save();
      });
    else closeExercise = openBasics(panel, level, lesson, basic ? basics : practice, save, exitExercise,
      practiceStep === undefined ? undefined : Number(practiceStep), (entryId, step) => {
        view = { ...(basic ? { basic: entryId } : { practiceLesson: entryId }), practiceStep: step };
        lastLesson = view;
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
  }
  return () => closeExercise?.();
}
