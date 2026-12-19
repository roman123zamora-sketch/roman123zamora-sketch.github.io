import { lineIcon } from "../ui/icon-art.js";
import { chessPieceAsset } from "../ui/chess-pieces.js";
import { starDisplay } from "../ui/training-stars.js";
import { learnPractice } from "./practice-lessons.js";
import { basicLevels } from "./basic-lessons.js";
import { openBasics } from "./learn-basics.js";
import { accountStorageKey, readSetting, writeSetting } from "../game/session.js";
import { movementLessons } from "../game/piece-movement.js";
import { openingFamilies } from "./opening-lines.js";
import { openOpening } from "./learn-openings.js";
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
const openingsBank = openingFamilies.flatMap(family => family.lines.map((line, index) => ({
  id: line.id, type: "Opening", title: line.title, topic: family.title, family, overview: index === 0,
  section: family.side === "w" ? "White openings" : "Black defenses", line: { ...line, family: family.id },
})));
const basicGroups = new Map([
  ["Piece movement", { label: "Piece movement", description: "Get comfortable with how each piece moves and captures." }],
  ["Fundamentals", { label: "Core skills", description: "Learn to capture safely, spot check, and finish with checkmate." }],
  ["Intermediate", { label: "Game rules", description: "Set up the board and practice castling, en passant, and stalemate." }],
  ["Advanced", { label: "Next steps", description: "Compare piece values and practice checkmates in two or three moves." }],
]);
const normalize = value => String(value).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/[’']/g, "").replace(/[‐‑–—-]/g, " ").trim();
const countLabel = (number, noun) => number.toLocaleString() + " " + noun + (number === 1 ? "" : "s");
const catalogRoute = { Basics: "#learn/basics", Practice: "#learn/practice", Openings: "#learn/openings" };
function openingNotation(edges, offset = 0) {
  return edges.map(({ san }, index) => {
    const ply = index + offset;
    const number = Math.floor(ply / 2) + 1;
    return ply % 2 ? (index === 0 ? number + "…" + san : san) : number + ". " + san;
  }).join(" ");
}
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
  let category = Object.keys(catalogRoute).find(name => location.hash === catalogRoute[name] ||
    location.hash.startsWith(catalogRoute[name] + "/")) ?? saved.category ?? "Basics";
  if (!Object.hasOwn(tracks, category)) category = "Basics";
  let section = "", search = "", practicePage = 0, practiceBrowseOpen = false;
  const expanded = new Set();
  const selectedTopics = new Set((Array.isArray(saved.practiceTopics) ? saved.practiceTopics : []).filter(name => practiceTopics.has(name)));
  let closeExercise, returnId, returnControl, returnScroll = 0, returnWindow = 0;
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
  function matches() {
    if (category === "Practice") {
      const eligible = practiceBank.filter(entry => selectedTopics.has(entry.topic));
      return selectedTopics.size === 1 ? eligible : mixTopics(eligible);
    }
    const terms = normalize(search).split(/\s+/).filter(Boolean);
    return banks[category].filter(entry => (!section || entry.section === section) &&
      terms.every(term => normalize([entry.title, entry.topic, entry.section, basicGroups.get(entry.section)?.label ?? "",
        entry.type === "Opening" ? openingNotation(entry.line.edges) : ""].join(" ")).includes(term)));
  }
  function resetFilters() { section = search = ""; expanded.clear(); }
  const body = () => panel.querySelector(".learn-bank-body");
  const back = (reset = false) => {
    closeExercise?.();
    closeExercise = undefined;
    if (reset) {
      category = "Basics";
      resetFilters();
      returnId = returnControl = null;
      returnScroll = returnWindow = 0;
    }
    save();
    const route = reset ? "#learn" : catalogRoute[category];
    if (location.hash !== route) history.replaceState(history.state, "", route);
    home();
    const origin = returnId === "@play" ? panel.querySelector("[data-bank-play]") :
      [...panel.querySelectorAll("[data-bank-entry]")].find(control => control.dataset.bankEntry === returnId && control.dataset.catalogAction === returnControl && control.getClientRects().length);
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
        history.replaceState(history.state, "", catalogRoute[category]);
        resetFilters();
        returnId = returnControl = null;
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
    const numbered = entry.title === entry.topic ? ` · ${entry.step + 1}` : "";
    const details = entry.title !== entry.topic ? `${entry.topic} · ${entry.section}` : entry.section;
    const label = safe(entry.title + numbered);
    const badge = completed(entry) ? "Complete" : "";
    return `<li class="bank-row">
      <button type="button" class="exercise-launch bank-launch" data-bank-entry="${safe(entry.id)}" aria-label="Play ${label}">
        <span class="bank-entry-title"><strong>${label}</strong><small>${safe(details)}</small></span>
        ${stars(entry) ? `<span class="puzzle-stars" aria-label="${stars(entry)} of 3 stars">${starDisplay(stars(entry))}</span>` : ""}
        ${!stars(entry) && badge ? `<small>${badge}</small>` : ""}
        <span class="bank-play">${lineIcon("forward")}</span>
      </button>
    </li>`;
  }

  function launch(entry, list, button, start) {
    if (!entry) return;
    returnId = button?.dataset.bankEntry ?? (button?.hasAttribute("data-bank-play") ? "@play" : entry.id);
    returnControl = button?.dataset.catalogAction;
    returnScroll = panel.closest("main").scrollTop;
    returnWindow = window.scrollY;
    open(entry, start, list);
  }

  function updateRows(area, list, pageIndex) {
    const units = "exercises";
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

  function catalogButton(entry, label, action, accessibleLabel, primary = false) {
    return `<button type="button" class="catalog-action${primary ? " primary" : ""}" data-bank-entry="${safe(entry.id)}" data-catalog-action="${action}" aria-label="${safe(accessibleLabel)}">${safe(label)}</button>`;
  }

  function catalogToggle(id, label, title, open) {
    return `<button type="button" class="catalog-action catalog-toggle" data-group-toggle="${safe(id)}" aria-controls="${safe(id)}" aria-expanded="${open}" aria-label="${safe(label + " for " + title)}"><span>${safe(label)}</span><span class="catalog-chevron" aria-hidden="true"></span></button>`;
  }

  function openingCard(entries, searching) {
    const { family } = entries[0];
    const overview = openingsBank.find(entry => entry.family === family && entry.overview);
    const variants = entries.filter(entry => !entry.overview);
    const id = "opening-" + family.id;
    const show = searching || expanded.has(id);
    return `<article class="catalog-card" aria-labelledby="${id}-title">
      <header class="catalog-card-header">
        <span class="catalog-emblem" aria-hidden="true">${pieceArt(family.side === "w" ? "b" : "n")}</span>
        <div class="catalog-card-copy">
          <h4 id="${id}-title">${safe(family.title)}</h4>
          <p class="catalog-notation" aria-label="Opening moves">${safe(openingNotation(overview.line.edges))}</p>
        </div>
        <div class="catalog-card-actions">
          ${catalogButton(overview, "Play overview", "overview", "Play " + family.title + " overview", true)}
          ${variants.length ? catalogToggle(id, countLabel(variants.length, "variant"), family.title, show) : ""}
        </div>
      </header>
      ${variants.length ? `<div class="catalog-detail" id="${id}"${show ? "" : " hidden"}>
        <h5>Variants</h5>
        <ol class="catalog-detail-list">
          ${variants.map(entry => {
            const { line } = entry;
            const keyMove = openingNotation(line.edges.slice(line.jump, line.jump + 1), line.jump);
            return `<li class="catalog-detail-row">
              <div><strong>${safe(entry.title)}</strong><small>${keyMove ? "Branch move: " + safe(keyMove) : "Starts from move one"}</small></div>
              <div class="catalog-card-actions">
                ${catalogButton(entry, "From start", "start", "Play " + entry.title + " from the start")}
                ${line.jump > 0 ? catalogButton(entry, "Jump to branch", "decision", "Play " + entry.title + " at its branch", true) : ""}
              </div>
            </li>`;
          }).join("")}
        </ol>
      </div>` : ""}
    </article>`;
  }

  function basicCard(entries, searching) {
    const entry = entries[0];
    const movementLesson = entry.type === "Movement" ? movementLessons[entry.piece] : undefined;
    const all = basicBank.filter(item => item.section === entry.section && item.topic === entry.topic);
    const done = all.filter(completed).length;
    const id = "basics-" + (movementLesson ? "piece-" + movementLesson.type.toLowerCase() : entry.lesson.id);
    const show = searching || expanded.has(id);
    const next = entries.find(item => !completed(item)) ?? entry;
    const verb = searching ? "Play match" : !done ? "Start lesson" : done < all.length ? "Continue" : "Review";
    return `<article class="catalog-card" aria-labelledby="${id}-title">
      <header class="catalog-card-header">
        <span class="catalog-emblem" aria-hidden="true">${pieceArt(movementLesson?.type.toLowerCase() ?? ({ Fundamentals: "r", Intermediate: "k", Advanced: "q" })[entry.section] ?? "p")}</span>
        <div class="catalog-card-copy">
          <h4 id="${id}-title">${safe(entry.topic)}</h4>
          <p>${countLabel(all.length, "exercise")} · ${done === all.length ? "Complete" : done + " complete"}</p>
        </div>
        <div class="catalog-card-actions">
          ${catalogButton(next, verb, "lesson", verb + ": " + entry.topic, true)}
          ${catalogToggle(id, "Exercises", entry.topic, show)}
        </div>
      </header>
      <div class="catalog-detail" id="${id}"${show ? "" : " hidden"}>
        <p class="catalog-description">${safe(movementLesson?.description ?? entry.lesson.description)}</p>
        <ol class="catalog-detail-list">
          ${entries.map(item => `<li class="catalog-detail-row catalog-exercise-row">
            <div class="catalog-exercise-name">
              <span class="catalog-step" aria-label="Exercise ${item.step + 1}">${item.step + 1}</span>
              <div><strong>${safe(item.title)}</strong>
                ${stars(item) ? `<span class="puzzle-stars" aria-label="${stars(item)} of 3 stars">${starDisplay(stars(item))}</span>` : completed(item) ? "<small>Complete</small>" : ""}
              </div>
            </div>
            ${catalogButton(item, "Play", "exercise", "Play " + item.topic + " exercise " + (item.step + 1) + ": " + item.title)}
          </li>`).join("")}
        </ol>
      </div>
    </article>`;
  }

  function renderBank() {
    if (category === "Practice") { renderPractice(); return; }
    const recent = recentEntry();
    const opening = category === "Openings";
    const groups = opening ? new Map([
      ["White openings", { label: "White openings", description: "Choose a family to learn its setup and explore its variations." }],
      ["Black defenses", { label: "Black defenses", description: "Explore replies to White’s first moves and where they branch." }],
    ]) : basicGroups;
    const filters = opening ? [["", "Both sides"], ["White openings", "White openings"], ["Black defenses", "Black defenses"]] :
      [["", "All topics"], ...[...groups].map(([name, data]) => [name, data.label])];
    body().innerHTML = `<section class="panel bank-library learn-catalog-library" aria-labelledby="catalog-title">
      <header class="bank-section-head">
        <h2 id="catalog-title" tabindex="-1">${opening ? "Opening library" : "Basics"}</h2>
        <p>${opening ? "Play an opening from move one, or jump straight to where a variant branches." : "Start a lesson right away, or open its exercise list to choose a position."}</p>
      </header>
      <div class="catalog-toolbar">
        <label class="bank-search"><span>Search ${opening ? "openings and variants" : "lessons and exercises"}</span><input type="search" data-bank-search placeholder="${opening ? "Italian, Najdorf, Caro-Kann…" : "Pawn, castling, checkmate…"}" autocomplete="off"></label>
        ${recent ? catalogButton(recent, "Resume " + recent.topic, "resume", "Resume: " + recent.title) : ""}
      </div>
      <div class="catalog-filters" role="group" aria-label="${opening ? "Opening side" : "Basics topic"}">
        ${filters.map(([name, label]) => `<button type="button" data-section="${safe(name)}" aria-pressed="${name === section}">${safe(label)}</button>`).join("")}
      </div>
      <div class="bank-list-hud"><p data-bank-count role="status"></p></div>
      <div class="catalog-results"></div>
    </section>`;
    const area = body();
    const field = area.querySelector("[data-bank-search]");
    field.value = search;
    function update() {
      const list = matches();
      const counts = new Set(list.map(entry => opening ? entry.family.id : entry.topic));
      area.querySelector("[data-bank-count]").textContent = opening
        ? `${counts.size} opening ${counts.size === 1 ? "family" : "families"}` + " · " + countLabel(list.length, "line")
        : countLabel(counts.size, "lesson") + " · " + countLabel(list.length, "exercise");
      const searching = Boolean(normalize(search));
      area.querySelector(".catalog-results").innerHTML = list.length ? [...groups].map(([sectionName, data]) => {
        const cards = new Map();
        for (const entry of list.filter(item => item.section === sectionName)) {
          const name = opening ? entry.family.id : entry.topic;
          if (!cards.has(name)) cards.set(name, []);
          cards.get(name).push(entry);
        }
        if (!cards.size) return "";
        return `<section class="catalog-group">
          <header class="catalog-group-heading"><h3>${safe(data.label)}</h3><p>${safe(data.description)}</p></header>
          ${[...cards.values()].map(entries => opening ? openingCard(entries, searching) : basicCard(entries, searching)).join("")}
        </section>`;
      }).join("") : '<p class="empty-state">No matches. Try another search or choose a different filter.</p>';
    }
    field.oninput = () => { search = field.value; update(); };
    area.onclick = event => {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.hasAttribute("data-section")) {
        section = button.dataset.section;
        for (const chip of area.querySelectorAll("[data-section]")) chip.setAttribute("aria-pressed", String(chip === button));
        update(); return;
      }
      if (button.hasAttribute("data-group-toggle")) {
        const id = button.dataset.groupToggle;
        const show = button.getAttribute("aria-expanded") !== "true";
        button.setAttribute("aria-expanded", String(show));
        area.querySelector("#" + id).hidden = !show;
        if (show) expanded.add(id); else expanded.delete(id);
        return;
      }
      const choice = banks[category].find(entry => entry.id === button.dataset.bankEntry);
      if (!choice) return;
      const list = opening ? undefined : basicBank.filter(entry => entry.section === choice.section && entry.topic === choice.topic);
      launch(choice, list, button, button.dataset.catalogAction === "decision" ? "decision" : undefined);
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
    const entry = practiceBank.find(item => item.lesson.id === lessonId && (!drillId || item.item.id === drillId)) ??
      practiceBank.find(item => item.lesson.id === lessonId);
    if (entry) {
      const filtered = matches();
      // A recommendation link can open a topic outside the saved picker. Its
      // next exercise should stay on that topic, without changing the picker.
      const playlist = filtered.includes(entry) ? filtered : practiceBank.filter(item => item.topic === entry.topic);
      open(entry, undefined, playlist);
    }
  }
  return () => { closeExercise?.(); };
}
