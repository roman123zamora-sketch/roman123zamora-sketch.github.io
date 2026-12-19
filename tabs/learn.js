import { lineIcon } from "../ui/icon-art.js";
import { chessPieceAsset } from "../ui/chess-pieces.js";
import { starDisplay } from "../ui/training-stars.js";
import { learnPractice } from "./practice-lessons.js";
import { basicLevels } from "./basic-lessons.js";
import { openBasics } from "./learn-basics.js";
import { accountStorageKey, readSetting, writeSetting } from "../game/session.js";
import { movementLessons } from "../game/piece-movement.js";
import { openingFamilies } from "./opening-lines.js";
import { openOpening, openingLineColors } from "./learn-openings.js";
import { movementExerciseId, openMovement } from "./learn-movement.js";

const progressKey = "exalted-chess-learn-v2";
const pageSize = 18;
const tracks = {
  Basics: { piece: "p", description: "Moves, rules, and first checkmates" },
  Practice: { piece: "n", description: "Filter drills by pattern or tactic" },
  Openings: { piece: "b", description: "Play through lines for either side" },
};
const safe = value => String(value).replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const sectionNames = { patterns: "Mating patterns", "piece-checkmates": "Piece checkmates", tactics: "Tactics", endgames: "Endgames" };

function makeLessons(groups, type, section) {
  return groups.flatMap(group => {
    const name = section ?? sectionNames[group.id] ?? (type === "Basic" ? group.title : undefined);
    return [
      ...(group.lessons ?? []).flatMap(lesson => lesson.exercises.map((item, step) => ({
        id: `${lesson.id}/${item.id ?? step}`, type, title: item.title || lesson.title, topic: lesson.title,
        section: name ?? group.title, group, lesson, item, step,
      }))),
      ...makeLessons(group.groups ?? [], type, name),
    ];
  });
}
const basicBank = [
  ...movementLessons.flatMap((piece, pieceIndex) => piece.exercises.map((item, step) => ({
    id: `piece-${pieceIndex}/${movementExerciseId(piece, step)}`, type: "Movement",
    title: item.title, topic: piece.name, section: "Piece movement", piece: pieceIndex, step, item,
  }))),
  ...makeLessons(basicLevels, "Basic"),
];
const practiceBank = makeLessons(learnPractice, "Practice");
const openingsBank = openingFamilies.flatMap(family => family.lines.map(line => ({
  id: line.id, type: "Opening", title: line.title, topic: family.title,
  section: family.side === "w" ? "White openings" : "Black defenses", line,
})));
const banks = { Basics: basicBank, Practice: practiceBank, Openings: openingsBank };

function mixTopics(entries) {
  const rows = new Map();
  for (const entry of entries) {
    if (!rows.has(entry.topic)) rows.set(entry.topic, []);
    rows.get(entry.topic).push(entry);
  }
  return Array.from({ length: Math.max(0, ...[...rows.values()].map(items => items.length)) }, (_, i) =>
    [...rows.values()].flatMap(items => items[i] ? [items[i]] : [])).flat();
}

export default function learn(content) {
  const key = accountStorageKey(progressKey);
  let saved;
  try { saved = JSON.parse(readSetting(key)); } catch { /* Start with a fresh view. */ }
  saved ??= {};
  const movement = saved.movement ?? {};
  const basics = saved.basics ?? {};
  const practice = saved.practice ?? {};
  if (movement.completed) movement.completed = movement.completed.filter(id => !["P-2", "P-3", "P-5"].includes(id));
  let lastLesson = saved.lastLesson ?? (saved.view?.opening ? undefined : saved.view);
  let category = location.hash.startsWith("#learn/practice") ? "Practice" : saved.category ?? "Basics";
  if (!Object.hasOwn(tracks, category)) category = "Basics";
  let section = "", search = "", page = 0, selectedTopics = new Set();
  let closeExercise, returnId, returnScroll = 0, returnWindow = 0;
  const panel = document.createElement("article");
  panel.className = "panel page learn";
  content.append(panel);

  const save = () => writeSetting(key, JSON.stringify({ ...saved, movement, basics, practice, lastLesson, category }));
  const progressFor = entry => entry.type === "Basic" ? basics : practice;
  const exerciseKey = entry => entry.item?.id ?? entry.step;
  const pieceKey = entry => movementExerciseId(movementLessons[entry.piece], entry.step);
  const completed = entry => entry.type === "Movement" ? movement.completed?.includes(pieceKey(entry)) :
    entry.lesson && progressFor(entry)[entry.lesson.id]?.includes(exerciseKey(entry));
  const stars = entry => (entry.type === "Movement" ? movement.scores?.[pieceKey(entry)] :
    entry.lesson && progressFor(entry).scores?.[entry.lesson.id]?.[exerciseKey(entry)]) || 0;
  const recentEntry = () => {
    const last = lastLesson;
    return last && banks[category].find(entry => entry.step === Number(last.practiceStep ?? 0) &&
      (entry.type === "Movement" && last.movement && entry.piece === last.piece ||
      entry.type === "Basic" && entry.lesson.id === last.basic ||
      entry.type === "Practice" && entry.lesson.id === last.practiceLesson));
  };
  const sections = () => [...new Set(banks[category].map(entry => entry.section))];
  const visibleTopics = () => [...new Set(banks[category].filter(entry => !section || entry.section === section).map(entry => entry.topic))];
  function matches() {
    const terms = search.trim().toLowerCase().split(/\s+/);
    const eligible = banks[category].filter(entry => (!section || entry.section === section) &&
      (!selectedTopics.size || selectedTopics.has(entry.topic)) &&
      terms.every(term => `${entry.title} ${entry.topic} ${entry.section}`.toLowerCase().includes(term)));
    return category === "Practice" && selectedTopics.size !== 1 ? mixTopics(eligible) : eligible;
  }
  function resetFilters() { section = search = ""; page = 0; selectedTopics.clear(); }
  const body = () => panel.querySelector(".learn-bank-body");
  const back = (reset = false) => {
    closeExercise?.();
    closeExercise = undefined;
    if (reset) {
      category = "Basics";
      resetFilters();
      returnId = null;
      returnScroll = returnWindow = 0;
    }
    save();
    if (location.hash !== "#learn") history.replaceState(history.state, "", "#learn");
    home();
    const origin = [...panel.querySelectorAll("[data-bank-entry]")].find(control => control.dataset.bankEntry === returnId);
    (origin ?? panel.querySelector("h1")).focus({ preventScroll: true });
    panel.closest("main").scrollTop = returnScroll;
    window.scrollTo(0, returnWindow);
  };

  const pieceArt = piece => `<img src="${chessPieceAsset(piece, "white")}" alt="" draggable="false">`;
  function home() {
    panel.classList.remove("learn-in-lesson");
    panel.innerHTML = `<div class="learn-academy">
      <header class="academy-masthead"><div><h1 tabindex="-1">Learn chess</h1>
        <p>Pick what to work on and get straight to the board.</p></div>
        <div class="academy-illustration" aria-hidden="true">${pieceArt("n")}${pieceArt("k")}${pieceArt("p")}</div>
      </header>
      <nav class="academy-tracks" aria-label="Learn sections">
        ${Object.entries(tracks).map(([name, track]) => `<button type="button" data-category="${name}" ${name === category ? 'aria-current="page"' : ""} aria-pressed="${name === category}" aria-controls="learn-bank">
          ${pieceArt(track.piece)}<span><strong>${name}</strong><small>${track.description}</small></span>
        </button>`).join("")}
      </nav>
      <section class="learn-bank" id="learn-bank" aria-label="${category}"><div class="learn-bank-body"></div></section>
    </div>`;
    panel.querySelectorAll("[data-category]").forEach(button => {
      button.onclick = () => {
        if (category === button.dataset.category) return;
        category = button.dataset.category;
        resetFilters();
        returnId = null;
        save();
        for (const peer of panel.querySelectorAll("[data-category]")) {
          peer.setAttribute("aria-pressed", String(peer === button));
          if (peer === button) peer.setAttribute("aria-current", "page");
          else peer.removeAttribute("aria-current");
        }
        panel.querySelector(".learn-bank").setAttribute("aria-label", category);
        renderBank();
      };
    });
    renderBank();
  }

  function row(entry) {
    const isOpening = entry.type === "Opening";
    const numbered = entry.type !== "Opening" && entry.title === entry.topic ? ` · ${entry.step + 1}` : "";
    const details = isOpening ? entry.section : entry.title !== entry.topic ? `${entry.topic} · ${entry.section}` : entry.section;
    const label = safe(entry.title + numbered);
    const badge = completed(entry) ? "Complete" : "";
    const legacyMotion = entry.type === "Movement" ? `data-movement="${entry.piece}"` : "";
    return `<li class="bank-row"${isOpening ? ` style="--line-color:${openingLineColors.get(entry.line.id)}"` : ""}>
      <button type="button" class="exercise-launch bank-launch" data-bank-entry="${safe(entry.id)}" ${legacyMotion} aria-label="Play ${label}">
        <span class="bank-entry-title"><strong>${label}</strong><small>${safe(details)}</small></span>
        ${!isOpening && stars(entry) ? `<span class="puzzle-stars" aria-label="${stars(entry)} of 3 stars">${starDisplay(stars(entry))}</span>` : ""}
        ${!isOpening && !stars(entry) && badge ? `<small>${badge}</small>` : ""}
        <span class="bank-play">${lineIcon("forward")}</span>
      </button>
      ${isOpening && entry.line.jump > 0 ? `<button type="button" class="bank-decision" data-bank-entry="${safe(entry.id)}" data-decision aria-label="Go to decision: ${label}">Decision</button>` : ""}
    </li>`;
  }

  function renderBank() {
    const recent = recentEntry();
    body().innerHTML = `<aside class="panel learn-bank-filter" aria-label="${category} filters">
      <h2>Filter by ${category === "Openings" ? "side" : "topic"}</h2>
      <div class="bank-sections" role="group" aria-label="Exercise sections">
        ${["", ...sections()].map(name => `<button type="button" data-section="${safe(name)}" aria-pressed="${name === section}">${safe(name || (category === "Openings" ? "Both sides" : "All topics"))}</button>`).join("")}
      </div>
      <label class="bank-search">Search <input type="search" data-bank-search placeholder="${category === "Practice" ? "Fork, back-rank, endgame…" : category === "Basics" ? "Pawn, castling, capture…" : "Italian, Sicilian…"}" autocomplete="off"></label>
      <div data-bank-topics></div>
      <button type="button" data-reset-filters hidden>Clear filters</button>
    </aside>
    <div class="panel learn-bank-results">
      <header class="bank-results-head"><div><h2 tabindex="-1">${category === "Practice" ? "Practice bank" : category === "Basics" ? "Basics exercises" : "Opening library"}</h2>
        <p data-bank-count role="status"></p></div>
        <div class="action-row">
        ${recent ? `<button type="button" data-continue title="${safe(recent.title)}">Resume</button>` : ""}
        ${category === "Practice" ? '<button type="button" class="primary" data-bank-play>Start practice</button>' : ""}</div>
      </header>
      <ul class="bank-list"></ul>
      <div class="empty-state" data-bank-empty hidden>No matches. Clear a filter or try a different search.</div>
      <nav class="bank-pages" aria-label="Exercise pages">
        <button type="button" data-bank-page="-1">Previous</button><span data-bank-page-label></span><button type="button" data-bank-page="1">Next</button>
      </nav>
    </div>`;
    const area = body();
    const field = area.querySelector("[data-bank-search]");
    field.value = search;
    const topics = area.querySelector("[data-bank-topics]");
    function renderTopics() {
      // Like Custom Puzzles: pick one or more named tactics inside a section.
      topics.innerHTML = category !== "Openings" && section ? `<fieldset class="bank-topics"><legend>Choose any topics</legend>
        ${visibleTopics().map(name => `<label><input type="checkbox" data-bank-topic="${safe(name)}"${selectedTopics.has(name) ? " checked" : ""}> ${safe(name)}</label>`).join("")}
      </fieldset>` : "";
    }
    function update() {
      const list = matches();
      const units = category === "Openings" ? "lines" : "exercises";
      const pages = Math.max(1, Math.ceil(list.length / pageSize));
      page = Math.max(0, Math.min(page, pages - 1));
      const part = list.slice(page * pageSize, (page + 1) * pageSize);
      area.querySelector(".bank-list").innerHTML = part.map(row).join("");
      area.querySelector("[data-bank-count]").textContent = list.length
        ? `${page * pageSize + 1}–${page * pageSize + part.length} of ${list.length.toLocaleString()} ${units}` : `0 ${units}`;
      area.querySelector("[data-bank-empty]").hidden = Boolean(list.length);
      area.querySelector(".bank-pages").hidden = pages === 1;
      area.querySelector("[data-bank-page-label]").textContent = `Page ${page + 1} of ${pages}`;
      area.querySelector('[data-bank-page="-1"]').disabled = page === 0;
      area.querySelector('[data-bank-page="1"]').disabled = page + 1 >= pages;
      if (category === "Practice") area.querySelector("[data-bank-play]").disabled = !list.length;
      area.querySelector("[data-reset-filters]").hidden = !(section || search || selectedTopics.size);
    }
    field.oninput = () => { search = field.value; page = 0; update(); };
    topics.onchange = event => {
      const name = event.target.dataset.bankTopic;
      if (!name) return;
      if (event.target.checked) selectedTopics.add(name); else selectedTopics.delete(name);
      page = 0;
      update();
    };
    area.onclick = event => {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.hasAttribute("data-section")) {
        section = button.dataset.section;
        selectedTopics.clear();
        page = 0;
        for (const chip of area.querySelectorAll("[data-section]")) chip.setAttribute("aria-pressed", String(chip === button));
        renderTopics(); update(); return;
      }
      if (button.hasAttribute("data-reset-filters")) {
        resetFilters();
        field.value = "";
        for (const chip of area.querySelectorAll("[data-section]")) chip.setAttribute("aria-pressed", String(!chip.dataset.section));
        renderTopics(); update(); field.focus({ preventScroll: true }); return;
      }
      if (button.hasAttribute("data-bank-page")) {
        page += Number(button.dataset.bankPage);
        update();
        area.querySelector(".bank-results-head h2").focus();
        return;
      }
      const list = matches();
      const chosen = button.hasAttribute("data-continue") ? recent :
        button.hasAttribute("data-bank-play") ? (list.find(entry => !completed(entry)) ?? list[0]) :
        banks[category].find(entry => entry.id === button.dataset.bankEntry);
      if (!chosen) return;
      returnId = chosen.id;
      returnScroll = panel.closest("main").scrollTop;
      returnWindow = window.scrollY;
      open(chosen, button.hasAttribute("data-decision") ? "decision" : undefined, list);
    };
    renderTopics();
    update();
  }

  function open(entry, start, playlist) {
    if (!entry) return;
    closeExercise?.();
    closeExercise = undefined;
    const onStep = (entryId, step) => {
      lastLesson = entry.type === "Movement" ? { movement: true, piece: entryId, practiceStep: step } :
        { ...(entry.type === "Basic" ? { basic: entryId } : { practiceLesson: entryId }), practiceStep: step };
      save();
    };
    const course = options => back(options === "home");
    const list = playlist?.some(item => item.id === entry.id) ? playlist : banks[category];
    const cursor = list.findIndex(item => item.id === entry.id);
    const rest = [...list.slice(cursor + 1), ...list.slice(0, cursor)];
    const next = rest.find(item => !completed(item)) ?? rest[0];
    if (entry.type === "Opening") closeExercise = openOpening(panel, entry.line, course, start);
    else if (entry.type === "Movement") closeExercise = openMovement(panel, movement, save, course, entry.piece, entry.step, onStep, { bank: true });
    else closeExercise = openBasics(panel, entry.group, entry.lesson, progressFor(entry), save, course, entry.step, onStep,
      { bank: true, practice: entry.type === "Practice", next: next ? () => open(next, undefined, list) : undefined });
    const button = panel.querySelector("[data-course]");
    if (button) {
      button.classList.add("learn-back-to-bank");
      button.lastElementChild.textContent = "Back to " + category;
      const home = document.createElement("button");
      home.className = "learn-back-home";
      home.type = "button";
      home.textContent = "Learn home";
      home.onclick = () => back(true);
      const navigation = document.createElement("div");
      navigation.className = "learn-bank-nav";
      button.before(navigation);
      navigation.append(button, home);
    }
    panel.closest("main").scrollTop = 0;
    window.scrollTo(0, 0);
    panel.querySelector("h1")?.focus({ preventScroll: true });
  }

  home();
  const route = location.hash.match(/^#learn\/practice\/([\w-]+)(?:\/([\w-]+))?$/);
  if (route) {
    const [, lessonId, drillId] = route;
    const entry = practiceBank.find(item => item.lesson.id === lessonId && (!drillId || item.item.id === drillId));
    open(entry ?? practiceBank.find(item => item.lesson.id === lessonId), undefined, practiceBank);
  }
  return () => { closeExercise?.(); };
}
