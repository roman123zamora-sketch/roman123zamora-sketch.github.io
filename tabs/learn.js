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
const practiceGroups = new Map();
for (const { section, topic } of practiceBank) {
  if (!practiceGroups.has(section)) practiceGroups.set(section, new Set());
  practiceGroups.get(section).add(topic);
}
const practiceTopics = new Set([...practiceGroups.values()].flatMap(items => [...items]));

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
  let section = "", search = "", page = 0, practicePage = 0, practiceBrowseOpen = false;
  const selectedTopics = new Set((Array.isArray(saved.practiceTopics) ? saved.practiceTopics : []).filter(name => practiceTopics.has(name)));
  let closeExercise, returnId, returnScroll = 0, returnWindow = 0;
  const panel = document.createElement("article");
  panel.className = "panel page learn";
  content.append(panel);

  const save = () => writeSetting(key, JSON.stringify({ ...saved, movement, basics, practice, lastLesson, category, practiceTopics: [...selectedTopics] }));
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
  function matches() {
    if (category === "Practice") {
      const eligible = practiceBank.filter(entry => selectedTopics.has(entry.topic));
      return selectedTopics.size === 1 ? eligible : mixTopics(eligible);
    }
    const terms = search.trim().toLowerCase().split(/\s+/);
    return banks[category].filter(entry => (!section || entry.section === section) &&
      terms.every(term => `${entry.title} ${entry.topic} ${entry.section}`.toLowerCase().includes(term)));
  }
  function resetFilters() { section = search = ""; page = 0; }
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
    const origin = returnId === "@play" ? panel.querySelector("[data-bank-play]") :
      [...panel.querySelectorAll("[data-bank-entry]")].find(control => control.dataset.bankEntry === returnId && control.getClientRects().length);
    (origin ?? panel.querySelector("h1")).focus({ preventScroll: true });
    panel.closest("main").scrollTop = returnScroll;
    window.scrollTo(0, returnWindow);
  };

  const pieceArt = piece => `<img src="${chessPieceAsset(piece, "white")}" alt="" draggable="false">`;
  function home() {
    panel.classList.remove("learn-in-lesson");
    panel.innerHTML = `<div class="learn-academy">
      <header class="academy-masthead">
        <div><h1 tabindex="-1">Learn chess</h1>
          <p>Learn the rules, train a tactic, or explore an opening.</p></div>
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
    return `<li class="bank-row${isOpening ? " bank-opening-row" : ""}"${isOpening ? ` style="--line-color:${openingLineColors.get(entry.line.id)}"` : ""}>
      <button type="button" class="exercise-launch bank-launch" data-bank-entry="${safe(entry.id)}" ${legacyMotion} aria-label="Play ${label}">
        <span class="bank-entry-title"><strong>${label}</strong><small>${safe(details)}</small></span>
        ${!isOpening && stars(entry) ? `<span class="puzzle-stars" aria-label="${stars(entry)} of 3 stars">${starDisplay(stars(entry))}</span>` : ""}
        ${!isOpening && !stars(entry) && badge ? `<small>${badge}</small>` : ""}
        <span class="bank-play">${lineIcon("forward")}</span>
      </button>
      ${isOpening && entry.line.jump > 0 ? `<button type="button" class="bank-decision" data-bank-entry="${safe(entry.id)}" data-decision aria-label="Go to decision: ${label}">Decision</button>` : ""}
    </li>`;
  }

  function launch(entry, list, button, start) {
    if (!entry) return;
    returnId = button?.hasAttribute("data-bank-play") ? "@play" : entry.id;
    returnScroll = panel.closest("main").scrollTop;
    returnWindow = window.scrollY;
    open(entry, start, list);
  }

  function updateRows(area, list, pageIndex) {
    const units = category === "Openings" ? "lines" : "exercises";
    const pages = Math.max(1, Math.ceil(list.length / pageSize));
    pageIndex = Math.max(0, Math.min(pageIndex, pages - 1));
    const part = list.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
    area.querySelector(".bank-list").innerHTML = part.map(row).join("");
    const count = area.querySelector("[data-bank-count]");
    if (count) count.textContent = list.length
      ? `${pageIndex * pageSize + 1}–${pageIndex * pageSize + part.length} of ${list.length.toLocaleString()} ${units}` : `0 ${units}`;
    area.querySelector("[data-bank-empty]").hidden = Boolean(list.length);
    area.querySelector(".bank-pages").hidden = pages === 1;
    area.querySelector("[data-bank-page-label]").textContent = `Page ${pageIndex + 1} of ${pages}`;
    area.querySelector('[data-bank-page="-1"]').disabled = pageIndex === 0;
    area.querySelector('[data-bank-page="1"]').disabled = pageIndex + 1 >= pages;
    return pageIndex;
  }

  const rowsHtml = `<ul class="bank-list"></ul>
    <div class="empty-state" data-bank-empty hidden>No matches. Try a different filter.</div>
    <nav class="bank-pages" aria-label="Exercise pages">
      <button type="button" data-bank-page="-1">Previous</button><span data-bank-page-label></span><button type="button" data-bank-page="1">Next</button>
    </nav>`;

  function renderPractice() {
    const area = body();
    const recent = recentEntry();
    area.innerHTML = `<section class="panel practice-filter-card" aria-labelledby="practice-heading">
      <header class="bank-section-head">
        <h2 id="practice-heading">Practice</h2>
        <p>Check the subjects you want to train, then press Play.</p>
      </header>
      <form class="practice-filter-form" data-practice-filter>
        <div class="puzzle-filter-heading">
          <strong>Filter</strong>
          <select data-practice-jump aria-label="Jump to a Practice section">
            <option value="">Go to section</option>
            ${["Mating patterns", "Tactics", "Endgames", "Piece checkmates"].map(name => `<option>${name}</option>`).join("")}
          </select>
          <button type="button" data-select-topics>Select all</button>
        </div>
        <div class="puzzle-topic-filter practice-topic-filter" aria-label="Practice topics">
          ${[["Mating patterns", "Piece checkmates"], ["Tactics", "Endgames"]].map(groups => `<div class="practice-topic-column">
            ${groups.map(group => `<fieldset data-practice-section="${safe(group)}"><legend>${safe(group)}</legend>
              ${[...practiceGroups.get(group)].map(topic => `<label><input name="topic" type="checkbox" data-bank-topic="${safe(topic)}"${selectedTopics.has(topic) ? " checked" : ""}> <span>${safe(topic)}</span></label>`).join("")}
            </fieldset>`).join("")}
          </div>`).join("")}
        </div>
        <footer class="practice-filter-footer">
          <p data-practice-count role="status"></p>
          <div class="action-row">
            ${recent ? `<button type="button" data-continue hidden>Resume</button>` : ""}
            <button type="submit" class="primary" data-bank-play>Play</button>
          </div>
        </footer>
      </form>
    </section>
    <details class="panel practice-browse-card" data-practice-browse${practiceBrowseOpen ? " open" : ""} hidden>
      <summary>Browse matching exercises</summary>
      <div class="practice-browse-body">${rowsHtml}</div>
    </details>`;
    const form = area.querySelector("form");
    const browse = area.querySelector("[data-practice-browse]");
    const all = [...form.querySelectorAll("[data-bank-topic]")];
    const select = form.querySelector("[data-select-topics]");
    const play = form.querySelector("[data-bank-play]");
    const resume = form.querySelector("[data-continue]");
    let list = [];
    function update() {
      list = matches();
      form.querySelector("[data-practice-count]").textContent = selectedTopics.size
        ? `${list.length.toLocaleString()} of ${practiceBank.length.toLocaleString()} exercises · ${selectedTopics.size} ${selectedTopics.size === 1 ? "topic" : "topics"} selected`
        : `Select a topic to play · ${practiceBank.length.toLocaleString()} exercises available`;
      play.disabled = !list.length;
      if (resume) resume.hidden = !list.some(item => item.id === recent.id);
      select.textContent = all.every(input => input.checked) ? "Clear all" : "Select all";
      browse.hidden = !list.length;
      if (browse.open && list.length) practicePage = updateRows(browse, list, practicePage);
    }
    function change() {
      selectedTopics.clear();
      for (const input of all) if (input.checked) selectedTopics.add(input.dataset.bankTopic);
      practicePage = 0;
      save();
      update();
    }
    form.onchange = event => {
      if (event.target.hasAttribute("data-bank-topic")) change();
    };
    form.querySelector("[data-practice-jump]").onchange = event => {
      const group = [...form.querySelectorAll("[data-practice-section]")]
        .find(entry => entry.dataset.practiceSection === event.target.value);
      if (!group) return;
      const scroller = form.querySelector(".practice-topic-filter");
      const delta = group.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      scroller.scrollTop += delta - 12;
      event.target.value = "";
    };
    select.onclick = () => {
      const enabled = all.some(input => !input.checked);
      for (const input of all) input.checked = enabled;
      change();
    };
    form.onsubmit = event => {
      event.preventDefault();
      launch(list.find(entry => !completed(entry)) ?? list[0], list, play);
    };
    if (resume) resume.onclick = () => {
      if (list.some(item => item.id === recent.id)) launch(recent, list, play);
    };
    browse.ontoggle = () => {
      practiceBrowseOpen = browse.open;
      if (browse.open && list.length) practicePage = updateRows(browse, list, practicePage);
    };
    browse.onclick = event => {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.hasAttribute("data-bank-page")) {
        practicePage = updateRows(browse, list, practicePage + Number(button.dataset.bankPage));
        browse.querySelector("summary").focus();
      } else launch(list.find(entry => entry.id === button.dataset.bankEntry), list, button);
    };
    update();
  }

  function renderBank() {
    if (category === "Practice") { renderPractice(); return; }
    const recent = recentEntry();
    const opening = category === "Openings";
    body().innerHTML = `<section class="panel bank-library">
      <header class="bank-section-head">
        <h2 tabindex="-1">${opening ? "Opening library" : "Basics"}</h2>
        <p>${opening ? "Choose a line to play from the start or jump to a decision." : "Choose an exercise and go straight to the board."}</p>
      </header>
      <div class="bank-toolbar">
        <div class="bank-sections" role="group" aria-label="Exercise sections">
          ${["", ...sections()].map(name => `<button type="button" data-section="${safe(name)}" aria-pressed="${name === section}">${safe(name || (opening ? "Both sides" : "All topics"))}</button>`).join("")}
        </div>
        <label class="bank-search"><span>Search ${opening ? "openings" : "Basics"}</span><input type="search" data-bank-search placeholder="${opening ? "Italian, Sicilian…" : "Pawn, castling…"}" autocomplete="off"></label>
      </div>
      <div class="bank-list-hud">
        <p data-bank-count role="status"></p>
        ${recent ? `<button type="button" data-continue title="${safe(recent.title)}">Resume</button>` : ""}
      </div>
      ${rowsHtml}
    </section>`;
    const area = body();
    const field = area.querySelector("[data-bank-search]");
    field.value = search;
    function update() { page = updateRows(area, matches(), page); }
    field.oninput = () => { search = field.value; page = 0; update(); };
    area.onclick = event => {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.hasAttribute("data-section")) {
        section = button.dataset.section;
        page = 0;
        for (const chip of area.querySelectorAll("[data-section]")) chip.setAttribute("aria-pressed", String(chip === button));
        update(); return;
      }
      if (button.hasAttribute("data-bank-page")) {
        page += Number(button.dataset.bankPage);
        update();
        area.querySelector(".bank-section-head h2").focus();
        return;
      }
      const list = matches();
      const choice = button.hasAttribute("data-continue") ? recent :
        list.find(entry => entry.id === button.dataset.bankEntry);
      launch(choice, list, button, button.hasAttribute("data-decision") ? "decision" : undefined);
    };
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
