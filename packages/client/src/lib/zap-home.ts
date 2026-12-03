/**
 * Zap home (#10240): on a computer, a window or panel closed by hand shrinks into the top-bar button it lives in, so
 * you see where it went. The button can move on the way (a dock or the sidebar gives its room back to the top bar),
 * so the flight is re-aimed at it every frame.
 */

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

/**
 * For what goes at once when it closes (the sidebar, Prof. Mari): a picture of `element`, a copy where it shows now,
 * zaps into `button` over the page while `close` takes the real one away. `rect` is where the picture starts
 * (default: where the element is drawn); `prepare` styles the copy before it shows.
 */
export function zapPictureInto(
  element: HTMLElement,
  button: HTMLElement,
  close: () => void,
  { layer, rect, prepare }: { layer: HTMLElement; rect?: DOMRect; prepare?: (picture: HTMLElement) => void },
): Animation {
  const from = rect ?? element.getBoundingClientRect();
  const picture = element.cloneNode(true) as HTMLElement;
  // A copy only to look at: nothing finds it, focuses it or reads it out.
  for (const node of [picture, ...picture.querySelectorAll<HTMLElement>("[data-component], [data-tour], [id]")]) {
    node.removeAttribute("data-component");
    node.removeAttribute("data-tour");
    node.removeAttribute("id");
  }
  picture.setAttribute("aria-hidden", "true");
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
    zIndex: "60",
    pointerEvents: "none",
    transition: "none",
    transform: "none",
    transformOrigin: "50% 50%",
  });
  layer.appendChild(picture);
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
