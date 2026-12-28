// @ts-check
// The app's very first screen, once per install and before it opens any Engine: whether the person is 18 or older, and
// then the terms of use in short with a button to accept them. The Engine's own client asks the same on a computer
// (packages/client/src/components/onboarding/FirstStartTermsScreen.tsx) and leaves it to the app where it runs in one.
// The app keeps the Yes, and the version of the terms, each with its time (HostPlugin). It keeps nothing of a No.
import { privacyUrl, strings, termsUrl } from "./strings.mjs";

/** Raised together with TERMS_OF_USE_VERSION (packages/shared/src/constants/terms-of-use.ts), which says where else. */
export const termsVersion = 1;

/** In sessionStorage after a No: a reload does not ask again, and the app does once it was closed and opened. */
const REFUSED = "marinara-first-start-refused";

function wasRefused() {
  try {
    return sessionStorage.getItem(REFUSED) !== null;
  } catch (_) {
    return false;
  }
}

/**
 * Asks in the screen's place, which the caller has hidden. Resolves when an adult has accepted the terms.
 * @param {{ adult: boolean, declared?: boolean, onYes: () => void, onNo: () => void }} options `adult`: the person said Yes
 *   at an earlier start, so only the terms show. `declared`: Apple answered the question for them, as Yes or No.
 */
export function askFirst({ adult, declared, onYes, onNo }) {
  /** @template {HTMLElement} [T=HTMLElement] @param {string} selector */
  const find = (selector) => /** @type {T} */ (document.querySelector(`#first ${selector}`));
  const text = strings.first;
  const screen = /** @type {HTMLElement} */ (document.getElementById("first"));
  const title = find("h1");
  const yes = find("[data-answer=yes]");
  const no = find("[data-answer=no]");
  const accept = find("[data-answer=accept]");

  yes.textContent = text.age.yes;
  no.textContent = text.age.no;
  for (const point of [
    text.points.adults,
    text.points.ai,
    text.points.yours,
    text.points.data,
    text.points.forbidden,
  ]) {
    find("ul").appendChild(document.createElement("li")).textContent = point;
  }
  find("#agree").textContent = text.agree;
  for (const [name, address] of [
    [text.link, termsUrl],
    [strings.privacy, privacyUrl],
  ]) {
    const link = find(".links").appendChild(document.createElement("a"));
    link.textContent = name;
    link.href = address;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
  accept.textContent = text.accept;
  find("#adults-only").textContent = text.adultsOnly.closeApp;

  /** @param {"age" | "terms" | "adultsOnly"} step */
  const show = (step) => {
    title.textContent = step === "terms" ? text.title : text[step].title;
    find("#age").hidden = step !== "age";
    find("#terms").hidden = step !== "terms";
    find("#adults-only").hidden = step !== "adultsOnly";
    screen.scrollTop = 0;
    // The button that had the focus is gone: a screen reader goes on at the new title.
    title.focus();
  };

  return new Promise((/** @type {(accepted: void) => void} */ resolve) => {
    const sayYes = () => {
      show("terms");
      onYes();
    };
    const sayNo = () => {
      try {
        sessionStorage.setItem(REFUSED, "1");
      } catch (_) {
        // The answer holds until the page is left.
      }
      show("adultsOnly");
      onNo();
    };
    yes.addEventListener("click", sayYes);
    no.addEventListener("click", sayNo);
    accept.addEventListener("click", () => {
      screen.hidden = true;
      resolve();
    });
    screen.hidden = false;
    if (declared === true) sayYes();
    else if (declared === false) sayNo();
    else show(adult ? "terms" : wasRefused() ? "adultsOnly" : "age");
  });
}
