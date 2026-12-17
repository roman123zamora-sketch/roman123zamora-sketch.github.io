import { cardArt, lineIcon } from "./icon-art.js";
import { action, changeAccount, readSetting, session, writeSetting } from "../game/session.js";
import { createChessPiece, pieceName } from "./chess-pieces.js";

const guestAvatarKey = "exalted-guest-avatar";
const choices = ["guest", ...["w", "b"].flatMap(side => [..."PNBRQK"].map(piece => side + piece))];
const label = avatar => avatar === "guest" ? "Default silhouette" :
  `${avatar[0] === "w" ? "White" : "Black"} ${pieceName(avatar[1])}`;

export const pencilIcon = lineIcon("edit");
const silhouette = cardArt('<path d="M20 3 35 9v9c0 9-6.4 14.8-15 19-8.6-4.2-15-10-15-19V9Z" fill="#78a7ca"/>' +
  '<path d="m20 5 12.6 5.5v7.6c0 7.6-5.35 13-12.6 16.65C12.75 31.1 7.4 25.7 7.4 18.1v-7.6Z" fill="#1c3d5e" stroke="none"/>' +
  '<circle cx="20" cy="15.5" r="4.3"/><path d="M11 26c.95-3.85 4.55-6.1 9-6.1s8.05 2.25 9 6.1c-2.5 3.3-5.45 5.38-9 7.2-3.55-1.82-6.5-3.9-9-7.2Z"/>');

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
        <header><h2>Profile picture</h2><button type="button" data-avatar-close aria-label="Close profile picture editor">${lineIcon("close")}</button></header>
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
