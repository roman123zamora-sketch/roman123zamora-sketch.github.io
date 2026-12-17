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

const chapterNotes = {
  movement: ["How each piece moves, from pawns to kings.", "n"],
  fundamentals: ["Capture, protect your pieces, and learn what makes a checkmate.", "r"],
  intermediate: ["Set up the board, castle, and learn the special rules.", "k"],
  advanced: ["Think ahead: weigh trades and find short checkmates.", "q"],
  checkmates: ["Finish with the right pieces or spot a familiar mating pattern.", "q"],
  tactics: ["Find pins, forks, and other ways to win material.", "n"],
  endgames: ["Promote pawns, convert winning positions, and hold difficult draws.", "k"],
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
  const chapters = saved.chapters ?? {};
  let category = location.hash.startsWith("#learn/practice") ? "Practice" : saved.category ?? "Basics";
  if (!Object.hasOwn(tracks, category)) category = "Basics";
  const panel = document.createElement("article");
  panel.className = "panel page learn";
  content.append(panel);

  const save = () => writeSetting(key, JSON.stringify({ ...saved, learnMenuVersion: 1, expanded, movement, basics, practice, view, lastLesson, chapters, category }));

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
        <details class="academy-exercise-levels"><summary>Pick an exercise</summary>
          ${exerciseGrid(items, attributes, score)}</details>
      </div>
    </details>`;
  }

  function practiceRows(lessons) {
    return lessons.map(lesson => exerciseTopic(lesson.title,
      lesson.exercises.filter(exercise => practice[lesson.id]?.includes(exercise.id)).length,
      lesson.exercises, `data-practice-lesson="${lesson.id}"`,
      (exercise, index) => practice.scores?.[lesson.id]?.[exercise.id ?? index])).join("");
  }

  function practiceGroup(group) {
    if (group.id === "endgames") return practiceRows(allLessons(group));
    const lists = [];
    function sortTopics(lessons, sets, other) {
      const used = new Set();
      for (const [title, keys] of sets) {
        const topics = lessons.filter(lesson => keys.includes(lesson.id.slice(9)));
        topics.forEach(topic => used.add(topic.id));
        if (topics.length) lists.push([title, topics]);
      }
      const rest = lessons.filter(lesson => !used.has(lesson.id));
      if (rest.length) lists.push([other, rest]);
    }
    if (group.id === "checkmates") {
      for (const section of group.groups ?? []) {
        if (section.id !== "patterns") { lists.push([section.title, allLessons(section)]); continue; }
        sortTopics(allLessons(section), [
          ["Mates along ranks & files", ["back-rank", "pattern-diagonal-corridor", "pattern-h-file", "pattern-lawnmower", "corridor", "epaulette"]],
          ["Mates in corners & tight spaces", ["pattern-smothered", "pattern-corner", "pattern-smothered-sacrifice", "pattern-kill-box", "pattern-triangle", "dovetail", "swallows-tail", "arabian"]],
          ["Mates from special moves & checks", ["pattern-promotion", "pattern-discovered-check", "pattern-double-check", "castling-mate", "en-passant-mate"]],
        ], "Classic named mates");
      }
    } else {
      sortTopics(allLessons(group), [
        ["Direct attacks", ["pins", "skewers", "forks", "discovered-attacks", "double-check", "x-ray"]],
        ["Setting up a tactic", ["underpromotion", "clearance", "deflection", "zwischenzug"]],
      ], "Defense & mixed tactics");
    }
    return lists.map(([title, lessons]) => `<details class="academy-topic-group" name="practice-group">
      <summary><strong>${title}</strong><span>${lessons.length} lessons</span></summary>${practiceRows(lessons)}</details>`).join("");
  }
  const exitExercise = () => {
    view = undefined;
    save();
    if (location.hash !== "#learn") location.hash = "#learn";
    else home(true);
  };

  const practicePages = learnPractice.flatMap(function lessonPages(group) {
    return [...(group.lessons ? [group] : []), ...(group.groups ?? []).flatMap(lessonPages)];
  });
  const allLessons = group => [...(group.lessons ?? []), ...(group.groups ?? []).flatMap(allLessons)];
  const pieceProgress = (piece, step) => movement.completed?.includes(movementExerciseId(piece, step));
  const getStats = (entry) => {
    if (entry.id === "movement") {
      return { lessons: movementLessons.length,
        total: movementLessons.reduce((sum, piece) => sum + piece.exercises.length, 0),
        completed: movementLessons.reduce((sum, piece) => sum + piece.exercises.filter((_, step) => pieceProgress(piece, step)).length, 0) };
    }
    const lessons = allLessons(entry);
    const progress = category === "Basics" ? basics : practice;
    return { lessons: lessons.length, total: lessons.reduce((sum, lesson) => sum + lesson.exercises.length, 0),
      completed: lessons.reduce((sum, lesson) => sum + lesson.exercises.filter((item, step) =>
        progress[lesson.id]?.includes(item.id ?? step)).length, 0) };
  };
  function nextLesson() {
    if (category === "Basics") {
      const piece = movementLessons.findIndex(item => item.exercises.some((_, step) => !pieceProgress(item, step)));
      if (piece >= 0) return { movement: true, piece };
    }
    const progress = category === "Basics" ? basics : practice;
    const pages = category === "Basics" ? basicLevels : learnPractice;
    const next = pages.flatMap(allLessons).find(item => item.exercises.some((exercise, step) =>
      !progress[item.id]?.includes(exercise.id ?? step)));
    return next && (category === "Basics" ? { basic: next.id } : { practiceLesson: next.id });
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
          <div><p class="section-kicker">Exalted Chess / Training</p>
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
        chapters[category] = undefined;
        save();
        for (const option of panel.querySelectorAll("[data-category]")) {
          option.setAttribute("aria-pressed", String(option === button));
        }
        renderCatalog();
      };
    }
    renderCatalog();
    if (focus) (panel.querySelector("[data-chapter-heading]") ?? panel.querySelector("h1")).focus();
  }

  function renderCatalog(shiftFocus = false) {
    const catalog = panel.querySelector(".learn-catalog-content");
    const groups = {
      Basics: [{ id: "movement", title: "Piece Movement" }, ...basicLevels],
      Practice: learnPractice,
    };
    const entries = groups[category];
    const selected = entries?.find(entry => entry.id === chapters[category]);
    const archived = lastLesson && (category === "Practice" ? lastLesson.practiceLesson :
      category === "Basics" ? lastLesson.basic || lastLesson.movement : false) && lessonName(lastLesson);
    const suggested = archived ? lastLesson : entries ? nextLesson() : undefined;
    const suggestionTitle = suggested && lessonName(suggested);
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
    const lessonRows = entry => category === "Practice" ? practiceGroup(entry) :
      entry.id === "movement" ? movementLessons.map((piece, index) => exerciseTopic(piece.name,
        piece.exercises.filter((_, step) => pieceProgress(piece, step)).length,
        piece.exercises, `data-movement="${index}"`, (_, step) => movement.scores?.[movementExerciseId(piece, step)])).join("") :
      entry.lessons.map(lesson => exerciseTopic(lesson.title,
        lesson.exercises.filter((item, step) => basics[lesson.id]?.includes(item.id ?? step)).length,
        lesson.exercises, `data-basic="${lesson.id}"`, (item, index) => basics.scores?.[lesson.id]?.[item.id ?? index])).join("");
    if (!entries) {
      catalog.innerHTML = `<h2 id="learn-category-heading" data-chapter-heading tabindex="-1">Opening library</h2>${openingCatalog()}`;
    } else if (selected) {
      const { completed, total, lessons } = getStats(selected);
      catalog.innerHTML = `<button type="button" class="academy-back" data-chapter="">← All ${category.toLowerCase()} chapters</button>
        <header class="academy-chapter-heading"><div><p class="section-kicker">${category} / Chapter ${entries.indexOf(selected) + 1}</p>
        <h2 id="learn-category-heading" data-chapter-heading tabindex="-1">${selected.title}</h2>
        <p>${chapterNotes[selected.id][0]}</p></div>
        <div class="academy-chapter-count">${completed} of ${total} exercises complete <span>${lessons} lessons</span></div></header>
        <div class="academy-lessons">${lessonRows(selected)}</div>`;
    } else {
      catalog.innerHTML = `${suggestionTitle ? `<div class="academy-next">
        <div><p class="section-kicker">${archived ? "Pick up where you left off" : "Recommended next"}</p><strong>${suggestionTitle}</strong></div>
        <button type="button" data-continue class="primary">${archived ? "Resume lesson" : "Start lesson"} <span aria-hidden="true">→</span></button>
        </div>` : ""}
        <div class="academy-list-heading"><h2 id="learn-category-heading" data-chapter-heading tabindex="-1">${category} chapters</h2>
          <span>${entries.length} chapters</span></div>
        <div class="academy-chapters">${entries.map((entry, index) => {
          const { lessons, total, completed } = getStats(entry);
          const [description, piece] = chapterNotes[entry.id];
          return `<button class="academy-chapter" type="button" data-chapter="${entry.id}">
            <span class="academy-chapter-index">CHAPTER ${String(index + 1).padStart(2, "0")}</span>
            ${pieceArt(piece)}<strong>${entry.title}</strong><span class="academy-chapter-description">${description}</span>
            <span class="academy-chapter-meta">${lessons} lessons <span aria-hidden="true">·</span> ${completed}/${total} exercises complete <span class="academy-chapter-arrow" aria-hidden="true">→</span></span>
          </button>`;
        }).join("")}</div>`;
    }
    const main = panel.closest("main");
    if (shiftFocus) {
      main.scrollTop = 0;
      catalog.querySelector("[data-chapter-heading]")?.focus();
    }
    for (const button of catalog.querySelectorAll("[data-chapter]")) {
      button.onclick = () => { chapters[category] = button.dataset.chapter || undefined; save(); renderCatalog(true); };
    }
    const resume = catalog.querySelector("[data-continue]");
    if (resume) resume.onclick = () => openView(archived && suggested.movement ? { ...suggested, practiceStep: undefined } : suggested);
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
