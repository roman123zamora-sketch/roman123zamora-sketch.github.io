import { timeGroups } from "../game/time-controls.js";
import { personIcon, timeIcon } from "./time-control-art.js";

export function timeControlPicker(group, control, { locked = false, counts } = {}) {
  const online = (count, key) => counts ? `<span class="time-population" title="${count ?? 0} online" aria-label="${count ?? 0} online" data-presence="${key}">${personIcon}<span>${count ?? 0}</span></span>` : "";
  const disabled = locked ? " disabled" : "";
  const options = timeGroups.find(([name]) => name === group)?.[1];
  return `
    <h2>Time control</h2>
    <div class="time-category-grid">${timeGroups.map(([name, choices]) =>
      `<button type="button" class="time-card" data-time-group="${name}" aria-pressed="${name === group}"${disabled}>
        <strong>${name}</strong>${timeIcon(name)}${online(choices.reduce((sum, time) => sum + (counts?.[time] ?? 0), 0), name)}
      </button>`).join("")}</div>
    ${options ? `<div class="time-options action-row" aria-label="${group} time controls">
      ${options.map(time => `<button type="button" aria-pressed="${time === control}" data-time="${time}"${disabled}>
        ${time.endsWith(" | 0") ? time.split(" ")[0] + " min" : time}${online(counts?.[time], time)}</button>`).join("")}</div>` : ""}`;
}
