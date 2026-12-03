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
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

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
    for (const node of nav.querySelectorAll(".drop-before, .drop-after")) {
      node.classList.remove("drop-before", "drop-after");
    }
  }

  nav.addEventListener("dragstart", event => event.preventDefault());
  nav.addEventListener("pointerdown", event => {
    const link = event.target.closest("a");
    if (event.button !== 0 || !event.isPrimary || !link) return;
    suppressClick = false;
    drag = { pointer: event.pointerId, link, x: event.clientX, y: event.clientY };
  });
  function targetAt(x, y) {
    const bounds = nav.getBoundingClientRect();
    if (x < bounds.left - 12 || x > bounds.right + 12 || y < bounds.top - 12 || y > bounds.bottom + 12) return;
    const placeholder = drag.placeholder.getBoundingClientRect();
    if (x >= placeholder.left && x <= placeholder.right && y >= placeholder.top && y <= placeholder.bottom) return;
    let closest;
    let distance = Infinity;
    for (const [link, rect] of drag.slots) {
      const dx = Math.max(rect.left - x, x - rect.right, 0);
      const dy = Math.max(rect.top - y, y - rect.bottom, 0);
      const gap = dx * dx + 4 * dy * dy;
      if (gap < distance) {
        distance = gap;
        closest = { link, after: x > rect.left + rect.width / 2 };
      }
    }
    return closest;
  }

  window.addEventListener("pointermove", event => {
    if (drag?.pointer !== event.pointerId) return;
    if (!drag.placeholder) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 7) return;
      const rect = drag.link.getBoundingClientRect();
      drag.offsetX = drag.x - rect.left;
      drag.offsetY = drag.y - rect.top;
      const placeholder = document.createElement("span");
      placeholder.className = "tab-placeholder";
      placeholder.setAttribute("aria-hidden", "true");
      placeholder.textContent = drag.link.textContent;
      for (const element of [placeholder, drag.link]) {
        element.style.inlineSize = rect.width + "px";
        element.style.blockSize = rect.height + "px";
      }
      drag.link.before(placeholder);
      drag.placeholder = placeholder;
      suppressClick = true;
      nav.classList.add("reordering-tabs");
      drag.link.classList.add("tab-dragging");
      drag.slots = new Map([...links.values()].filter(link => link !== drag.link)
        .map(link => [link, link.getBoundingClientRect()]));
      try { nav.setPointerCapture(event.pointerId); } catch { /* Global pointer listeners remain active. */ }
    }
    drag.link.style.transform = `translate(${event.clientX - drag.offsetX}px, ${event.clientY - drag.offsetY}px)`;
    clearTarget();
    const target = targetAt(event.clientX, event.clientY);
    if (target) {
      const { link, after } = target;
      link.classList.add(after ? "drop-after" : "drop-before");
      const neighbor = after ? link.nextElementSibling : link.previousElementSibling;
      const rect = drag.slots.get(neighbor);
      if (rect && Math.abs(rect.top - drag.slots.get(link).top) < 2) {
        neighbor.classList.add(after ? "drop-before" : "drop-after");
      }
    }
  });

  function finish(event) {
    if (drag?.pointer !== event.pointerId) return;
    const { link, placeholder, pointer } = drag;
    const released = event.type === "pointerup";
    const target = released && placeholder && targetAt(event.clientX, event.clientY);
    const floating = placeholder && link.getBoundingClientRect();
    drag = undefined;
    clearTarget();
    placeholder?.remove();
    link.classList.remove("tab-dragging");
    for (const property of ["inline-size", "block-size", "transform"]) link.style.removeProperty(property);
    nav.classList.remove("reordering-tabs");
    if (nav.hasPointerCapture(pointer)) nav.releasePointerCapture(pointer);
    if (!released) return;
    if (!placeholder && event.pointerType === "touch" &&
        document.elementFromPoint(event.clientX, event.clientY)?.closest("a") === link) {
      suppressClick = true;
      link.click();
    }
    if (target) {
      let before = target.after ? target.link.nextElementSibling : target.link;
      if (before === link) before = link.nextElementSibling;
      commit(link.hash.slice(1), before?.hash.slice(1));
      if (!reducedMotion.matches && link.animate) {
        const landed = link.getBoundingClientRect();
        const x = Math.max(-16, Math.min(16, floating.left - landed.left));
        const y = Math.max(-10, Math.min(10, floating.top - landed.top));
        link.animate([{ transform: `translate(${x}px, ${y}px) scale(1.035)` }, { transform: "none" }],
          { duration: 120, easing: "ease-out" });
      }
    }
  }
  window.addEventListener("pointerup", finish);
  window.addEventListener("pointercancel", finish);
  nav.addEventListener("lostpointercapture", event => { if (event.target === nav) finish(event); });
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
    if (event.key === "Escape" && drag) {
      finish({ pointerId: drag.pointer, type: "pointercancel" });
      return;
    }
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
