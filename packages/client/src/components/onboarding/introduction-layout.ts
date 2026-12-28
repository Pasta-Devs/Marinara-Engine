// Where the introduction to AI roleplay's cards stand and point (AiIntroduction.tsx): its ring, its phone layout and
// Professor Mari's pointing pose. The welcome tour has its own dimmed layout (OnboardingTutorial.tsx).
import type { CSSProperties } from "react";
import type { MariPose } from "../../lib/mari-work-animations";
import { isMobileShellViewport } from "../../stores/ui.store";

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}
interface MariStand {
  /** The middle of her picture. */
  x: number;
  /** The top of the card. */
  top: number;
  /** The width of the card. */
  width: number;
}

/** Padding around the control the ring stands around. */
const PAD = 8;
const MOBILE_BREAKPOINT = 640;
/** Below this height a touch screen is a phone turned sideways. */
const SIDEWAYS_PHONE_HEIGHT = 480;
/** On a phone or tablet the ring keeps this far from the screen's edges: the menu button stands no farther in. */
const RING_EDGE = 2;
/** How far the glow reaches past the ring: its blur and its spread. */
const GLOW_BLUR = 16;
const GLOW_SPREAD = 4;
/** The card stands on top of the page, so its see-through panel color gets a solid base. */
export const PHONE_CARD_CLASS =
  "bg-[color:var(--background)] bg-[image:linear-gradient(var(--marinara-chat-chrome-panel-bg),var(--marinara-chat-chrome-panel-bg))]";

// Use the smaller gap on both sides so the ring stays centered even beside a screen edge.
function ringEdges(start: number, size: number, min: number, max: number): [number, number] {
  const end = start + size;
  // A landscape toolbar button can sit flush against the edge. Inset the opposite side to match.
  const pad = Math.max(-RING_EDGE, Math.min(PAD, start - min, max - end));
  return [Math.max(min, start - pad), Math.min(max, end + pad)];
}

export function getRingStyle(rect: Rect, mobileShell: boolean): CSSProperties {
  let top = rect.top - PAD;
  let left = rect.left - PAD;
  let right = rect.left + rect.width + PAD;
  let bottom = rect.top + rect.height + PAD;
  let glow = 1;
  if (mobileShell) {
    const bar = document.querySelector('[data-component="TopBar"]')?.getBoundingClientRect();
    const screenRight = window.innerWidth;
    const screenBottom = window.innerHeight;
    const limits = bar && bar.width > 0 ? bar : { top: 0, left: 0, right: screenRight };
    [left, right] = ringEdges(rect.left, rect.width, limits.left + RING_EDGE, limits.right - RING_EDGE);
    [top, bottom] = ringEdges(rect.top, rect.height, limits.top + RING_EDGE, screenBottom - RING_EDGE);
    const room = Math.min(top, left, screenRight - right, screenBottom - bottom);
    glow = Math.min(1, Math.max(0, room / (GLOW_BLUR + GLOW_SPREAD)));
  }
  return {
    top,
    left,
    // A control can still be sliding in from off the screen.
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
    boxShadow: `0 0 ${GLOW_BLUR * glow}px ${GLOW_SPREAD * glow}px color-mix(in srgb, var(--marinara-chat-chrome-focus-ring) 40%, transparent)`,
  };
}

/** A phone, upright (or a window that narrow) or turned sideways: the card is centered below the top bar. */
export function getPhoneLayout(): "upright" | "sideways" | null {
  if (isMobileShellViewport() && window.innerHeight < SIDEWAYS_PHONE_HEIGHT) return "sideways";
  return window.innerWidth < MOBILE_BREAKPOINT ? "upright" : null;
}

/** The pose that points from the card at a control above, below or beside it. */
export function getPointingSprite(control: Rect, stand: MariStand): { pose: MariPose; flip: boolean } {
  // Rounded, so that a fraction of a pixel does not turn her on some phones.
  const offset = Math.round(control.left + control.width / 2 - stand.x);
  const flip = offset > 0;
  if (Math.abs(offset) > stand.width / 2 && control.top + control.height > stand.top) {
    return { pose: "point-middle", flip };
  }
  // Over or under the middle third of the card, straight up or down is nearer than the slanted poses.
  const straight = Math.abs(offset) < stand.width / 6;
  if (control.top <= stand.top) return { pose: straight ? "point-straight-up" : "point-up", flip };
  return { pose: straight ? "point-straight-down" : "point-down", flip };
}
