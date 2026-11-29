// ──────────────────────────────────────────────
// Is a keyboard attached to this phone or tablet?
//
// No browser says so outright, so a touch screen counts as having one when:
// - a fine pointer is attached as well (an iPad's Magic Keyboard trackpad, a mouse on an Android tablet), which
//   `(any-pointer: fine)` reports;
// - or a key was pressed that an on-screen keyboard can't send: any key while nothing that takes text has focus
//   (the on-screen keyboard only shows for a text field), or Ctrl, ⌘ or Alt with a key, Tab or Escape anywhere.
// A key seen once is remembered on this device, so Settings knows before the first key press next time.
// Computers always count as having one.
// ──────────────────────────────────────────────
import { useSyncExternalStore } from "react";
import { isTypingTarget } from "./keyboard-shortcuts";
import { isTouchDevice } from "./touch-device";

const SEEN_KEY = "marinara-hardware-keyboard-seen";
const FINE_POINTER = "(any-pointer: fine)";
const DEVICE_BUTTON_KEY =
  /^(?:Audio|Media|Browser|Launch|Mic|Brightness|TV)|^(?:GoBack|GoHome|Power|PowerOff|WakeUp|Sleep|Standby|Camera|CameraFocus|AppSwitch|Call|EndCall|HeadsetHook|VoiceDial|Dead|Process)$/;

let seen = readSeen();
const listeners = new Set<() => void>();
let installed = false;

function readSeen(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

/** True when this key press came from a real keyboard (see the header). */
export function isHardwareKeyPress(
  event: Pick<KeyboardEvent, "key" | "keyCode" | "isComposing" | "ctrlKey" | "metaKey" | "altKey">,
  typingInto: boolean,
): boolean {
  // Android's on-screen keyboards send "Unidentified" (229) while composing.
  if (event.isComposing || event.keyCode === 229 || !event.key || event.key === "Unidentified") return false;
  // A phone's or tablet's own buttons, and Bluetooth headphones or remotes, send keys too: volume, media, power, back.
  if (DEVICE_BUTTON_KEY.test(event.key)) return false;
  if (!typingInto) return true;
  if (event.key === "Tab" || event.key === "Escape") return true;
  const modifierOnly = event.key === "Control" || event.key === "Meta" || event.key === "Alt";
  return (event.ctrlKey || event.metaKey || event.altKey) && !modifierOnly;
}

function onKeyDown(event: KeyboardEvent) {
  // Keys the page sends itself (a script's Escape to close a menu) say nothing about the device.
  if (seen || !event.isTrusted) return;
  const path = typeof event.composedPath === "function" ? event.composedPath() : [event.target];
  if (
    !isHardwareKeyPress(
      event,
      path.some((node) => isTypingTarget(node)),
    )
  )
    return;
  seen = true;
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    // Private browsing: remembered for this visit only.
  }
  listeners.forEach((listener) => listener());
}

/** Starts listening for a real key press (main.tsx, on touch screens). */
export function installKeyboardDetection() {
  if (installed || typeof window === "undefined" || seen) return;
  installed = true;
  window.addEventListener("keydown", onKeyDown, true);
}

function hasKeyboardNow(): boolean {
  if (!isTouchDevice()) return true;
  if (seen) return true;
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(FINE_POINTER).matches
    : false;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  const media =
    typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(FINE_POINTER) : null;
  media?.addEventListener("change", onChange);
  return () => {
    listeners.delete(onChange);
    media?.removeEventListener("change", onChange);
  };
}

/** Whether this device has a keyboard (always true on a computer); updates when one shows up. */
export function useHasKeyboard(): boolean {
  return useSyncExternalStore(subscribe, hasKeyboardNow, () => true);
}
