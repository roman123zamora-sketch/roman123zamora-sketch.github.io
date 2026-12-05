import tools from "./tools.js";
import { timeChoices } from "../game/time-controls.js";
import { renderMatch } from "../ui/match-view.js";

export default function chess(content) {
  if (location.hash.startsWith("#chess/self")) {
    const requested = new URLSearchParams(location.hash.split("?")[1]).get("time");
    return tools(content, { self: true, control: timeChoices.has(requested) ? requested : undefined });
  }
  return renderMatch(content, {
    title: "Chess",
    idlePuzzles: true
  });
}
