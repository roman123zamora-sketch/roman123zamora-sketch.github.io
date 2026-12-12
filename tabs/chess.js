import puzzleBattle from "./puzzle-battle.js";
import tools, { selfGameActive } from "./tools.js";
import { renderMatch } from "../ui/match-view.js";

import { session } from "../game/session.js";

export default function chess(content) {
  if (location.hash === "#chess/battle" || location.hash.startsWith("#chess/battle/")) return puzzleBattle(content);
  if (location.hash.startsWith("#chess/self") || (location.hash === "#chess" && selfGameActive() && !session.invite && (!session.match || session.result))) {
    history.replaceState(history.state, "", "#chess/self");
    return tools(content, { self: true });
  }
  return renderMatch(content, {
    title: "Chess",
    idlePuzzles: true
  });
}
