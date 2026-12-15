import { action, changeAccount, readSetting, session, writeSetting } from "../game/session.js";
import { createChessPiece, pieceName } from "./chess-pieces.js";

const guestAvatarKey = "exalted-guest-avatar";
const choices = ["guest", ...["w", "b"].flatMap(side => [..."PNBRQK"].map(piece => side + piece))];
const label = avatar => avatar === "guest" ? "Default silhouette" :
  `${avatar[0] === "w" ? "White" : "Black"} ${pieceName(avatar[1])}`;

export const pencilIcon = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m4 16-.8 4.8L8 20l11.6-11.6a2.8 2.8 0 0 0-4-4L4 16Zm9.6-9.6 4 4M4 16l4 4"/></svg>';
const silhouette = '<svg viewBox="0 0 48 48" aria-hidden="true" fill="currentColor"><circle cx="24" cy="16" r="8"/><path d="M8 41v-4a16 12 0 0 1 32 0v4Z"/><path d="M14 36c1.1-3.3 3.5-5.4 6.8-6.3" fill="none" stroke="#102e46" stroke-width="1.6" stroke-linecap="round"/></svg>';

export function currentAvatar() {
  return (session.account ? session.account.avatar : readSetting(guestAvatarKey)) || "guest";
}

export function playerAvatar(value) {
  const avatar = choices.includes(value) ? value : "guest";
  const node = document.createElement("span");
  node.className = "player-avatar";
  node.setAttribute("aria-hidden", "true");
  if (avatar === "guest") node.innerHTML = silhouette;
  else node.append(createChessPiece(avatar[1], avatar[0] === "w" ? "white" : "black"));
  return node;
}

export function avatarEditor() {
  const section = document.createElement("div");
  section.className = "avatar-editor";
  section.innerHTML = `<button type="button" class="avatar-edit" aria-label="Change profile picture" aria-haspopup="dialog">
    <span class="avatar-pencil">${pencilIcon}</span></button>
    <dialog class="panel avatar-dialog" aria-label="Choose profile picture">
      <form>
        <header><h2>Profile picture</h2><button type="button" data-avatar-close aria-label="Close profile picture editor">×</button></header>
        <div class="avatar-preview"><span></span><p>Preview <strong></strong></p></div>
        <div class="avatar-choices" role="group" aria-label="Profile picture choices"></div>
        <footer><p role="status"></p><button type="submit" class="primary">Save</button></footer>
      </form>
    </dialog>`;
  const edit = section.querySelector(".avatar-edit");
  const dialog = section.querySelector("dialog");
  const close = section.querySelector("[data-avatar-close]");
  const preview = section.querySelector(".avatar-preview > span");
  const previewName = section.querySelector(".avatar-preview strong");
  const status = section.querySelector('[role="status"]');
  const save = section.querySelector('[type="submit"]');
  const picker = section.querySelector(".avatar-choices");
  let selected;
  function choose(value) {
    selected = value;
    preview.replaceChildren(playerAvatar(value));
    previewName.textContent = label(value);
    for (const option of picker.children) option.setAttribute("aria-pressed", String(option.value === value));
  }
  function refresh() { edit.querySelector(".player-avatar")?.remove(); edit.prepend(playerAvatar(currentAvatar())); }
  for (const value of choices) {
    const option = document.createElement("button");
    option.type = "button";
    option.value = value;
    option.title = label(value);
    option.setAttribute("aria-label", label(value));
    option.append(playerAvatar(value));
    option.onclick = () => choose(value);
    picker.append(option);
  }
  edit.onclick = () => {
    status.textContent = "";
    choose(currentAvatar());
    dialog.showModal();
  };
  close.onclick = () => dialog.close();
  section.querySelector("form").onsubmit = async event => {
    event.preventDefault();
    const avatar = selected;
    save.disabled = close.disabled = true;
    try {
      if (session.account) await changeAccount({ kind: "avatar", avatar });
      else {
        writeSetting(guestAvatarKey, avatar);
        if (session.network) action("avatar", { avatar });
      }
      refresh();
      dialog.close();
    } catch (error) { status.textContent = error.message; }
    finally { save.disabled = close.disabled = false; }
  };
  refresh();
  return section;
}
