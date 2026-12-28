// @ts-check
// The app's very first screen, once per install and before it opens any Engine: the date of birth, and for an adult the
// terms of use in short with a button to accept them. The Engine's own client asks the same on a computer
// (packages/client/src/components/onboarding/FirstStartTermsScreen.tsx) and leaves it to the app where it runs in one.
// The date is neither saved nor sent. The app keeps the version of the terms and the time (HostPlugin).
import { privacyUrl, strings, termsUrl } from "./strings.mjs";

/** Raised together with TERMS_OF_USE_VERSION (packages/shared/src/constants/terms-of-use.ts), which says where else. */
export const termsVersion = 1;

const ADULT_AGE = 18;
/** In sessionStorage: a reload does not ask again, and the app does once it was closed and opened. */
const TOO_YOUNG = "marinara-first-start-too-young";

/**
 * Whether somebody born on the typed date is an adult on `today`, the 18th birthday included, or null when that is no
 * date somebody alive can be born on. The same as isAdult in packages/client/src/lib/first-start-terms.ts.
 * @param {{ day: string, month: string, year: string }} typed
 * @param {Date} [today]
 */
export function isAdult(typed, today = new Date()) {
  const read = (/** @type {string} */ text) => {
    const digits = text.trim().replace(/[٠-٩۰-۹０-９]/g, (digit) => String(digit.charCodeAt(0) & 15));
    return /^\d+$/.test(digits) ? Number(digits) : NaN;
  };
  const year = read(typed.year);
  const month = read(typed.month);
  const day = read(typed.day);
  const born = new Date(Date.UTC(year, month - 1, day));
  if (born.getUTCMonth() !== month - 1 || born.getUTCDate() !== day) return null;
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  if (year < 1900 || born.getTime() > now) return null;
  return Date.UTC(year + ADULT_AGE, month - 1, day) <= now;
}

function wasTooYoung() {
  try {
    return sessionStorage.getItem(TOO_YOUNG) !== null;
  } catch (_) {
    return false;
  }
}

/** Asks in the screen's place, which the caller has hidden. Resolves when an adult has accepted the terms. */
export function askFirst() {
  /** @template {HTMLElement} [T=HTMLElement] @param {string} selector */
  const find = (selector) => /** @type {T} */ (document.querySelector(`#first ${selector}`));
  const text = strings.first;
  const screen = /** @type {HTMLElement} */ (document.getElementById("first"));
  const title = find("h1");
  const form = find("form");
  const error = find("#birth-error");

  /** @type {Record<string, HTMLInputElement>} */
  const fields = {};
  // In the order in which this phone writes a date, so that nobody types the month into the day's field.
  for (const { type } of new Intl.DateTimeFormat().formatToParts(new Date())) {
    if (type !== "day" && type !== "month" && type !== "year") continue;
    const label = document.createElement("label");
    label.textContent = text.birth[type];
    const input = (fields[type] = document.createElement("input"));
    input.name = type;
    input.type = "text";
    input.setAttribute("inputmode", "numeric");
    input.autocomplete = "off";
    input.maxLength = type === "year" ? 4 : 2;
    input.setAttribute("enterkeyhint", "go");
    label.appendChild(input);
    find("#birth").appendChild(label);
  }

  const say = (/** @type {string} */ message) => {
    error.textContent = message;
    for (const name of Object.keys(fields)) {
      fields[name].setAttribute("aria-invalid", String(message !== ""));
      fields[name].setAttribute("aria-describedby", "birth-error");
    }
  };
  find("#birth-note").textContent = text.birth.note;
  find("[type=submit]").textContent = text.birth.continue;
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
  find("#accept").textContent = text.accept;
  find("#too-young").textContent = text.tooYoung.body;

  /** @param {"birth" | "terms" | "tooYoung"} step */
  const show = (step) => {
    title.textContent = step === "birth" ? text.birth.title : step === "terms" ? text.title : text.tooYoung.title;
    form.hidden = step !== "birth";
    find("#terms").hidden = step !== "terms";
    find("#too-young").hidden = step !== "tooYoung";
    screen.scrollTop = 0;
    // What had the focus is gone: a screen reader goes on at the new title.
    if (step !== "birth") title.focus();
  };

  // Over a keyboard the screen has little room (fit() in connect.mjs): what is being typed and its button stay in it.
  const keepInView = () => {
    if (!form.contains(document.activeElement)) return;
    form.scrollIntoView(false);
    /** @type {Element} */ (document.activeElement).scrollIntoView({ block: "nearest" });
  };
  addEventListener("resize", keepInView);
  if (window.visualViewport) window.visualViewport.addEventListener("resize", keepInView);

  return new Promise((/** @type {(accepted: void) => void} */ resolve) => {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const adult = isAdult({ day: fields.day.value, month: fields.month.value, year: fields.year.value });
      say(adult === null ? text.birth.notADate : "");
      if (adult === null) {
        find("input").focus();
        return;
      }
      if (!adult) {
        try {
          sessionStorage.setItem(TOO_YOUNG, "1");
        } catch (_) {
          // The answer holds until the page is left.
        }
      }
      // The keyboard goes with the field.
      show(adult ? "terms" : "tooYoung");
    });
    find("#accept").addEventListener("click", () => {
      screen.hidden = true;
      resolve();
    });
    show(wasTooYoung() ? "tooYoung" : "birth");
    screen.hidden = false;
    if (form.hidden) title.focus();
  });
}
