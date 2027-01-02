// @ts-check
// The third-party notices (#11270): the link at the foot of the connect screen shows, in the screen's place, the file
// that the app's build wrote from what the app holds (../build-notices.mjs). The link leads to a fragment of this page,
// so Android's Back returns through the web view's history, and the address form keeps what was typed.
import { strings } from "./strings.mjs";

const screen = /** @type {HTMLElement} */ (document.querySelector("main"));
const link = /** @type {HTMLAnchorElement} */ (document.getElementById("notices-link"));
const notices = /** @type {HTMLElement} */ (document.getElementById("notices"));
const back = /** @type {HTMLButtonElement} */ (notices.querySelector("button"));
const text = /** @type {HTMLElement} */ (notices.querySelector("pre"));

link.textContent = strings.notices.title;
/** @type {HTMLElement} */ (document.getElementById("notices-title")).textContent = strings.notices.title;
back.textContent = strings.notices.back;

/** The app's own file, which its web view answers without the network. */
async function readNotices() {
  const answer = await fetch("third-party-notices.txt");
  if (!answer.ok) throw new Error(String(answer.status));
  return answer.text();
}

/** Shows the notices or the connect screen, whichever the page's address names. */
async function show() {
  const open = location.hash === link.hash;
  notices.hidden = !open;
  screen.hidden = open;
  if (open) /** @type {HTMLElement} */ (text.parentElement).scrollTop = 0;
  (open ? back : link).focus();
  if (open && !text.textContent) text.textContent = await readNotices().catch(() => strings.notices.failed);
}

back.addEventListener("click", () => history.back());
addEventListener("hashchange", () => void show());
if (location.hash === link.hash) void show();
