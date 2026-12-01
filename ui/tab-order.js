import { defaultTabOrder, normalizeTabOrder } from "../game/tab-order.js";
import { accountStorageKey, changeAccount, readSetting, session, writeSetting } from "../game/session.js";

export function createTabOrder(nav) {
  const links = new Map([...nav.querySelectorAll("a")].map(link => [link.hash.slice(1), link]));
  const status = document.createElement("span");
  status.className = "nav-order-status";
  status.setAttribute("role", "status");
  nav.after(status);
  for (const link of links.values()) link.setAttribute("aria-keyshortcuts", "Alt+ArrowLeft Alt+ArrowRight");
  const key = () => accountStorageKey("exalted-tab-order");
  let order = defaultTabOrder;
  let drag;
  let suppressClick = false;
  const saving = new Set();

  function read() {
    try { return JSON.parse(readSetting(key())); } catch { return null; }
  }

  function apply(next) {
    order = normalizeTabOrder(next);
    for (const [index, id] of order.entries()) {
      const link = links.get(id);
      if (nav.children[index] !== link) nav.insertBefore(link, nav.children[index] ?? null);
    }
  }

  async function sync() {
    const owner = key();
    if (!session.account || saving.has(owner)) return;
    saving.add(owner);
    try {
      while (key() === owner) {
        const entry = read();
        if (!entry?.pending) break;
        await changeAccount({ kind: "tabOrder", order: entry.order });
        if (key() !== owner) break;
        const latest = read();
        if (JSON.stringify(latest?.order) === JSON.stringify(entry.order)) {
          writeSetting(owner, JSON.stringify({ order: entry.order, pending: false }));
          break;
        }
      }
    } catch {
      // The local order remains usable and will sync on reconnect or sign-in.
    } finally {
      saving.delete(owner);
    }
  }

  function saveOrder(next, announcement) {
    apply(next);
    writeSetting(key(), JSON.stringify({ order, pending: Boolean(session.account) }));
    status.textContent = announcement;
    sync();
  }

  function commit(id, before) {
    const next = order.filter(tab => tab !== id);
    const index = before ? next.indexOf(before) : next.length;
    next.splice(index, 0, id);
    if (next.every((tab, position) => order[position] === tab)) return;
    const focused = document.activeElement === links.get(id);
    saveOrder(next, `${links.get(id).textContent} moved to position ${index + 1} of ${order.length}.`);
    if (focused) links.get(id).focus({ preventScroll: true });
  }

  function clearTarget() {
    nav.querySelector(".drop-before, .drop-after")?.classList.remove("drop-before", "drop-after");
  }

  nav.addEventListener("dragstart", event => event.preventDefault());
  nav.addEventListener("pointerdown", event => {
    const link = event.target.closest("a");
    if (event.button !== 0 || !event.isPrimary || !link) return;
    suppressClick = false;
    drag = { pointer: event.pointerId, link, x: event.clientX, y: event.clientY };
  });
  window.addEventListener("pointermove", event => {
    if (drag?.pointer !== event.pointerId) return;
    if (!drag.active) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 7) return;
      drag.active = true;
      suppressClick = true;
      nav.classList.add("reordering-tabs");
      drag.link.classList.add("tab-dragging");
    }
    clearTarget();
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest("nav a");
    drag.target = target && nav.contains(target) && target !== drag.link ? target : undefined;
    if (!drag.target) return;
    const rect = drag.target.getBoundingClientRect();
    drag.after = event.clientX > rect.left + rect.width / 2;
    drag.target.classList.add(drag.after ? "drop-after" : "drop-before");
  });
  function finish(event) {
    if (drag?.pointer !== event.pointerId) return;
    const { link, target, after, active } = drag;
    drag = undefined;
    clearTarget();
    link.classList.remove("tab-dragging");
    nav.classList.remove("reordering-tabs");
    if (event.type !== "pointerup") return;
    if (!active && event.pointerType === "touch"
      && document.elementFromPoint(event.clientX, event.clientY)?.closest("a") === link) {
      // A browser may suppress its synthetic click immediately after a touch reorder.
      suppressClick = true;
      link.click();
    }
    if (target && nav.contains(document.elementFromPoint(event.clientX, event.clientY))) {
      let before = after ? target.nextElementSibling : target;
      if (before === link) before = link.nextElementSibling;
      commit(link.hash.slice(1), before?.hash.slice(1));
    }
  }
  window.addEventListener("pointerup", finish);
  window.addEventListener("pointercancel", finish);
  window.addEventListener("blur", () => {
    if (drag) finish({ pointerId: drag.pointer, type: "pointercancel" });
  });
  nav.addEventListener("click", event => {
    if (!suppressClick || !event.detail) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    suppressClick = false;
  }, { capture: true });
  nav.addEventListener("keydown", event => {
    if (!event.altKey || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    const link = event.target.closest("a");
    if (!link) return;
    event.preventDefault();
    const index = order.indexOf(link.hash.slice(1));
    const backward = event.key === "ArrowLeft";
    if ((backward && index > 0) || (!backward && index < order.length - 1)) {
      commit(order[index], order[index + (backward ? -1 : 2)]);
    }
  });
  window.addEventListener("online", sync);
  window.addEventListener("focus", sync);
  return {
    reset() { saveOrder(defaultTabOrder, "Default tab order restored."); },
    load() {
      const local = read();
      apply(local?.pending || !session.account?.tabOrder ? local?.order : session.account.tabOrder);
      sync();
    }
  };
}
