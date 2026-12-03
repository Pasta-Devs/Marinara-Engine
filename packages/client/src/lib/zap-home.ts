/**
 * Zap home (#10240): on a computer, a window or panel closed by hand shrinks into the top-bar button it lives in, so
 * you see where it went. The button can move on the way (a dock or the sidebar gives its room back to the top bar),
 * so the flight is re-aimed at it every frame.
 */
import { isPanelFloatAvailable } from "../stores/ui.store";

/** How long a zap takes. */
export const ZAP_MS = 260;
/** Slow off the mark, then quick into the button. */
const ZAP_EASE = "cubic-bezier(0.55, 0, 0.75, 0.2)";
/** How small it is when it reaches the button. */
const ZAP_END_SCALE = 0.06;
/** The button keeps its glow a moment after the zap lands in it. */
const BEACON_LINGER_MS = 420;

export const zapReducedMotion = () =>
  typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The element matching `selector` while it is drawn on screen, or null (missing, hidden, or folded away). */
export function shownElement(selector: string): HTMLElement | null {
  const element = document.querySelector<HTMLElement>(selector);
  const rect = element?.getBoundingClientRect();
  return element && rect && rect.width > 0 && rect.height > 0 ? element : null;
}

/** Where the zapped element starts: its box in viewport pixels and the point it scales around, inside that box. */
export interface ZapStart {
  box: { left: number; top: number; width: number; height: number };
  ox: number;
  oy: number;
}

/** Into the button's centre: its own centre, scaled down around its origin, lands there. */
function towardButton({ box, ox, oy }: ZapStart, button: HTMLElement, first: Keyframe): Keyframe[] {
  const home = button.getBoundingClientRect();
  const s = ZAP_END_SCALE;
  const dx = home.left + home.width / 2 - (box.left + ox + s * (box.width / 2 - ox));
  const dy = home.top + home.height / 2 - (box.top + oy + s * (box.height / 2 - oy));
  const round = Math.min(box.width, box.height) / 2;
  return [first, { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0, borderRadius: `${round}px` }];
}

/**
 * Zaps `element` into `button`, re-aimed at the button every frame, while the button glows. The animation holds its
 * end (`fill: "forwards"`); the caller removes or hides the element once it has finished. Cancelled, it stops
 * following.
 */
export function zapInto(element: HTMLElement, button: HTMLElement, start: ZapStart): Animation {
  const style = getComputedStyle(element);
  const first: Keyframe = { transform: "none", opacity: style.opacity, borderRadius: style.borderRadius };
  const zap = element.animate(towardButton(start, button, first), {
    duration: ZAP_MS,
    easing: ZAP_EASE,
    fill: "forwards",
  });
  button.dataset.homeBeacon = "near";
  let following = requestAnimationFrame(function follow() {
    (zap.effect as KeyframeEffect | null)?.setKeyframes(towardButton(start, button, first));
    following = requestAnimationFrame(follow);
  });
  const done = () => {
    cancelAnimationFrame(following);
    window.setTimeout(() => {
      if (button.dataset.homeBeacon === "near") delete button.dataset.homeBeacon;
    }, BEACON_LINGER_MS);
  };
  zap.finished.then(done, done);
  return zap;
}

/** The sidebar's panel, its box without the slide's translate (it may still be sliding open). */
function restingRect(element: HTMLElement): DOMRect {
  const rect = element.getBoundingClientRect();
  const transform = getComputedStyle(element).transform;
  const matrix = transform && transform !== "none" ? new DOMMatrixReadOnly(transform) : null;
  return new DOMRect(
    rect.left - (matrix?.e ?? 0),
    rect.top - (matrix?.f ?? 0),
    element.offsetWidth,
    element.offsetHeight,
  );
}

/** A panel's top-bar button, for any panel in the sidebar (not only those that float): Chats' is the sidebar toggle. */
const sidebarButtonSelector = (panel: string) =>
  panel === "chats"
    ? '[data-component="TopBar"] [data-tour="sidebar-toggle"]'
    : `[data-component="TopBar"] [data-tour="panel-${panel}"]`;

/**
 * The sidebar showing `panel` (or "chats", the chat list), closed by hand on a computer (its X, its top-bar button,
 * Escape): a picture of it zaps into its top-bar button while `close` shuts the sidebar, which closes in the zap's
 * time (`data-zap-home`, globals.css). Anywhere else (a phone's sheet, reduced motion, no button on screen) `close`
 * just runs.
 */
export function zapSidebarHome(panel: string, close: () => void) {
  const element = document.querySelector<HTMLElement>('[data-component="SidebarSlotPanel"]');
  const slot = element?.parentElement;
  const shell = element?.closest<HTMLElement>('[data-component="AppShell"]');
  const button = shownElement(sidebarButtonSelector(panel));
  if (
    !element ||
    !slot ||
    !shell ||
    !button ||
    !element.offsetWidth ||
    !isPanelFloatAvailable() ||
    zapReducedMotion()
  ) {
    close();
    return;
  }
  slot.dataset.zapHome = "";
  const zap = zapPictureInto(element, button, close, {
    layer: shell,
    rect: restingRect(element),
    // Its width comes from the slot's variable, which the copy leaves behind.
    prepare: (picture) =>
      picture.style.setProperty("--mari-right-panel-width", slot.style.getPropertyValue("--mari-right-panel-width")),
  });
  const done = () => delete slot.dataset.zapHome;
  zap.finished.then(done, done);
}

/** A copy of `element` where it shows now (`from`), only to look at: nothing finds it, focuses it or reads it out. */
function pictureOf(
  element: HTMLElement,
  from: DOMRect,
  layer: HTMLElement,
  { prepare, zIndex = "60" }: { prepare?: (picture: HTMLElement) => void; zIndex?: string } = {},
): HTMLElement {
  const picture = element.cloneNode(true) as HTMLElement;
  for (const node of [picture, ...picture.querySelectorAll<HTMLElement>("[data-component], [data-tour], [id]")]) {
    node.removeAttribute("data-component");
    node.removeAttribute("data-tour");
    node.removeAttribute("id");
  }
  picture.setAttribute("aria-hidden", "true");
  picture.setAttribute("data-zap-picture", "");
  picture.inert = true;
  prepare?.(picture);
  Object.assign(picture.style, {
    position: "fixed",
    left: `${from.left}px`,
    top: `${from.top}px`,
    right: "auto",
    bottom: "auto",
    width: `${from.width}px`,
    height: `${from.height}px`,
    margin: "0",
    zIndex,
    pointerEvents: "none",
    transition: "none",
    transform: "none",
    transformOrigin: "50% 50%",
  });
  layer.appendChild(picture);
  return picture;
}

/**
 * For what goes at once when it closes (the sidebar): a picture of `element` zaps into `button` over the page while
 * `close` takes the real one away. `rect` is where the picture starts (default: where the element is drawn);
 * `prepare` styles the copy before it shows.
 */
export function zapPictureInto(
  element: HTMLElement,
  button: HTMLElement,
  close: () => void,
  { layer, rect, prepare }: { layer: HTMLElement; rect?: DOMRect; prepare?: (picture: HTMLElement) => void },
): Animation {
  const from = rect ?? element.getBoundingClientRect();
  const picture = pictureOf(element, from, layer, { prepare });
  close();
  const zap = zapInto(picture, button, {
    box: { left: from.left, top: from.top, width: from.width, height: from.height },
    ox: from.width / 2,
    oy: from.height / 2,
  });
  const remove = () => picture.remove();
  zap.finished.then(remove, remove);
  return zap;
}

/** Prof. Mari folds into her portrait's circle this long, then rises into the top bar this long. */
const MARI_FOLD_MS = 240;
const MARI_RISE_MS = 220;
/** Her circle's radius: the pull's circle at full size (`.mari-pull-portrait`, 72 px). */
const MARI_CIRCLE_R = 36;

/**
 * Prof. Mari closed by hand on a computer (#10240), in any of her shapes: the pull that brought her out, in reverse. A
 * picture of her window folds into a circle at its middle while her portrait comes up in it, and the circle rises
 * into the top bar's middle and is gone. `close` takes the real window away at once. Phones, reduced motion and no
 * top bar on screen: `close` just runs.
 */
export function zapMariHome(dialog: HTMLElement, portrait: string, close: () => void) {
  const bar = shownElement('[data-component="TopBar"]');
  if (!bar || !dialog.offsetWidth || !isPanelFloatAvailable() || zapReducedMotion()) {
    close();
    return;
  }
  const from = dialog.getBoundingClientRect();
  const layer = document.body;
  const zIndex = "var(--mari-layer-omnibar)";
  const picture = pictureOf(dialog, from, layer, { zIndex });
  close();
  const x = from.width / 2;
  const y = from.height / 2;
  const reach = Math.hypot(x, y);
  const fold = picture.animate(
    [
      { clipPath: `circle(${reach}px at ${x}px ${y}px)`, opacity: 1 },
      { clipPath: `circle(${MARI_CIRCLE_R}px at ${x}px ${y}px)`, opacity: 1, offset: 0.75 },
      { clipPath: `circle(${MARI_CIRCLE_R}px at ${x}px ${y}px)`, opacity: 0 },
    ],
    { duration: MARI_FOLD_MS, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" },
  );
  // Her portrait, in the circle the window folds into, as on the pull.
  const circle = document.createElement("div");
  circle.className = "mari-zap-home-circle";
  circle.setAttribute("aria-hidden", "true");
  const image = document.createElement("img");
  image.src = portrait;
  image.alt = "";
  image.draggable = false;
  circle.appendChild(image);
  const cx = from.left + x;
  const cy = from.top + y;
  Object.assign(circle.style, {
    left: `${cx - MARI_CIRCLE_R}px`,
    top: `${cy - MARI_CIRCLE_R}px`,
    width: `${2 * MARI_CIRCLE_R}px`,
    height: `${2 * MARI_CIRCLE_R}px`,
    zIndex,
  });
  layer.appendChild(circle);
  const home = bar.getBoundingClientRect();
  const dx = home.left + home.width / 2 - cx;
  const dy = home.top + home.height / 2 - cy;
  // Whole until it reaches the bar, then gone into it.
  const folded = MARI_FOLD_MS / (MARI_FOLD_MS + MARI_RISE_MS);
  const rise = circle.animate(
    [
      { transform: "scale(1.6)", opacity: 0, easing: "cubic-bezier(0.2, 0, 0, 1)" },
      { transform: "scale(1)", opacity: 1, offset: folded, easing: "cubic-bezier(0.55, 0, 0.75, 0.2)" },
      { transform: `translate(${dx * 0.85}px, ${dy * 0.85}px) scale(0.5)`, opacity: 1, offset: 0.9 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.3)`, opacity: 0 },
    ],
    { duration: MARI_FOLD_MS + MARI_RISE_MS, fill: "forwards" },
  );
  const removePicture = () => picture.remove();
  fold.finished.then(removePicture, removePicture);
  const removeCircle = () => circle.remove();
  rise.finished.then(removeCircle, removeCircle);
}
