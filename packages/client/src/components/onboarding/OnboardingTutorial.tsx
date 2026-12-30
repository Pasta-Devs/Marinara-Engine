import {
  useState,
  useEffect,
  useLayoutEffect,
  useCallback,
  useMemo,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  isMobileShellViewport,
  MOBILE_SHELL_MEDIA_QUERY,
  selectPanelFloat,
  selectSharedSidebarWidth,
  useUIStore,
  type ChatModeShortcut,
  type SidebarSide,
} from "../../stores/ui.store";
import { useChatStore } from "../../stores/chat.store";
import { useTrackAchievement } from "../../hooks/use-achievements";
import { docsLanguageKeys, useDocsLanguage, type DocsLanguageStatus } from "../../hooks/use-docs-language";
import { api } from "../../lib/api-client";
import { askAboutIntroduction } from "../../lib/ai-introduction";
import { RUNS_ON_PHONE } from "../../lib/build-flags";
import { motion, AnimatePresence } from "framer-motion";
import { BookOpen, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useDialogFocusScope } from "../../hooks/use-dialog-focus-scope";
import { matchesMediaQuery, TOUCH_ONLY_QUERY, useMatchMedia } from "../../hooks/use-match-media";
import { useMariAppearancePack } from "../../hooks/use-mari-appearance-pack";
import { MARI_ASSET_TIER, mariImgLoading, type MariPose } from "../../lib/mari-work-animations";
import { formatShortcutKey } from "../../lib/keyboard-shortcuts";
import { holdPull, PULL_HELD_HEIGHT, PULL_HELD_WIDTH, PULL_SHEET_OVERLAP } from "../../lib/pull-to-open";
import { cn } from "../../lib/utils";
import { rememberAnnouncementWasShown } from "../modals/WhatsNewModal";
import { LanguagePicker } from "../ui/LanguagePicker";
import { usePanelFloatAvailable } from "../layout/PanelFloatHost";
import { docsKeys } from "../../hooks/use-docs";

// Step definitions

type TourPanel = "characters" | "lorebooks" | "presets" | "connections" | "agents" | "personas" | "settings";

/** Her pointing poses point to the picture's left, or its right with `flip`. */
interface MariSprite {
  pose: MariPose;
  flip?: boolean;
}

/** What a card's text depends on. */
interface TourView {
  /** The tour's version for phones and tablets. */
  touch: boolean;
  /** Chats and the panels are a sheet over the page, and a mouse cannot pull the top bar: also a computer's narrow window. */
  narrow: boolean;
  /** The control the step is about is on the screen, not in a menu or missing. */
  control: boolean;
}

interface TourStep {
  /** Only in this version of the tour: the one for computers, or the one for phones and tablets. */
  device?: "computer" | "touch";
  /** data-tour attribute value of the element to highlight, or null for centered modal */
  target: string | null;
  /** Additional data-tour targets highlighted alongside the primary target */
  highlightTargets?: string[];
  title?: string;
  body?: string;
  /** Semantic localization keys for newly authored tutorial copy. */
  titleKey?: string;
  /** Its key, or which one it is on this device and screen. */
  bodyKey?: string | ((view: TourView) => string);
  /** Preferred side for the tooltip relative to the highlighted element */
  side?: "top" | "bottom" | "left" | "right";
  /** Right-side panel to open while this step is active */
  openPanel?: TourPanel;
  /** Chat sidebar mode tab to open while this step is active */
  chatMode?: ChatModeShortcut;
  /** Open the chat sidebar without changing its mode */
  openSidebar?: boolean;
  /** Return to the unobstructed Home hub while this step is active */
  openHome?: boolean;
  /** Keep the tutorial card centered while still spotlighting its target */
  centerCard?: boolean;
  /** Search hangs half pulled down from the top bar while this step is active, where the bar can be pulled */
  showsPull?: boolean;
  /** Optional settings tab to show when the Settings panel is open */
  settingsTab?: string;
  /** Render the documentation-language picker inside this step's card */
  docsLanguagePicker?: boolean;
  /** Professor Mari as a computer shows her, and any screen without the step's control (see getMariSprite) */
  sprite?: MariSprite;
}

function resolveTourStepTitle(step: TourStep, localizeUi: (key: string) => string, localize: (text: string) => string) {
  return step.titleKey ? localizeUi(step.titleKey) : localize(step.title ?? "");
}

const STEPS: TourStep[] = [
  {
    target: null,
    title: "Welcome to Marinara Engine!",
    body: "Hi! I'm Professor Mari, your assistant and guide! First time around? Allow me to show you around. This is a quick orientation tour, so you can skip it if you already know your way around, but skipping will make me sad a little.",
    sprite: { pose: "wave" },
  },
  {
    device: "computer",
    target: "home-address",
    titleKey: "onboarding.omnibar.title",
    bodyKey: ({ narrow, control }) =>
      narrow ? "onboarding.omnibar.shortcutBody" : control ? "onboarding.omnibar.body" : "onboarding.omnibar.noBarBody",
    side: "bottom",
    openHome: true,
    showsPull: true,
    sprite: { pose: "point-up" },
  },
  {
    device: "touch",
    target: "topbar",
    titleKey: "onboarding.omnibar.title",
    bodyKey: "onboarding.omnibar.touchBody",
    openHome: true,
    centerCard: true,
    showsPull: true,
    sprite: { pose: "point-straight-up" },
  },
  {
    target: "sidebar-toggle",
    title: "Chats",
    // Once, on the first step whose button is in the bar's menu: where the menu is.
    bodyKey: ({ touch, narrow, control }) =>
      !control
        ? touch
          ? "onboarding.chats.phoneBody"
          : "onboarding.chats.narrowBody"
        : narrow
          ? "onboarding.chats.sheetBody"
          : "onboarding.chats.sidebarBody",
    side: "bottom",
    openSidebar: true,
    sprite: { pose: "point-up", flip: true },
  },
  {
    target: "chat-mode-conversation",
    title: "Conversation mode",
    body: "Conversation mode is like chatting via DMs or groups on Discord. Use it for general texting with your characters. Mind that they have their lives, can trade selfies with you and even message you on their own!",
    side: "right",
    chatMode: "conversation",
    sprite: { pose: "point-middle" },
  },
  {
    target: "chat-mode-roleplay",
    title: "Roleplay mode",
    body: "Roleplay mode is for roleplaying scenes and immersive stories. It supports richer narration, lorebooks, agents, long-time memory systems, author's notes, trackers, and co-writing controls.",
    side: "right",
    chatMode: "roleplay",
    sprite: { pose: "point-middle" },
  },
  {
    target: "chat-mode-game",
    title: "Game mode",
    body: "Game mode turns the chat into a cinematic RPG-style adventure with an AI Game Master. Sit back and enjoy the game, having party members, goals, maps, dice rolls, session history, journals, combat, and custom HUD widgets.",
    side: "right",
    chatMode: "game",
    sprite: { pose: "point-middle" },
  },
  {
    // #10224: Chats and the panels float in their own windows. No button in a narrow window, or while Chats floats.
    device: "computer",
    target: "sidebar-float",
    titleKey: "onboarding.floatPanels.title",
    bodyKey: ({ control }) => (control ? "onboarding.floatPanels.body" : "onboarding.floatPanels.noButtonBody"),
    side: "right",
    openSidebar: true,
    sprite: { pose: "point-middle" },
  },
  {
    target: "panel-characters",
    title: "Characters",
    body: "Characters are who your AI is going to play or speak as. Create them, edit their descriptions, dialogue examples, organize them into folders, or make them pretty (I can also create those for you).",
    side: "bottom",
    openPanel: "characters",
    sprite: { pose: "point-up", flip: true },
  },
  {
    target: "panel-personas",
    title: "Personas",
    body: "Personas define who you are in a chat. Give yourself a name, avatar, description, scenario details, and pretty colors, so characters know who they are speaking to.",
    side: "bottom",
    openPanel: "personas",
    sprite: { pose: "point-up", flip: true },
  },
  {
    target: "panel-lorebooks",
    title: "Lorebooks",
    body: "Lorebooks hold compendiums about worlds, memories, rules, locations, and extra character details. Entries trigger when their keys appear, giving the model extra context only when it matters (and saving your wallet from sending 200k tokens each turn).",
    side: "bottom",
    openPanel: "lorebooks",
    sprite: { pose: "point-up", flip: true },
  },
  {
    target: "panel-presets",
    title: "Presets",
    body: "Presets control prompt structure. They're templates that build what the model receives and in what order. If you're new to prompt engineering, you can leave this alone for now and use the default preset (or download one from the community).",
    side: "bottom",
    openPanel: "presets",
    sprite: { pose: "point-up", flip: true },
  },
  {
    target: "panel-connections",
    title: "Connections",
    bodyKey: "onboarding.connections.body",
    side: "bottom",
    openPanel: "connections",
    sprite: { pose: "point-up", flip: true },
  },
  {
    target: "panel-agents",
    title: "Agents",
    // Calls, maps and most chat games are agents with code of their own for the Engine, which a phone cannot run.
    bodyKey: RUNS_ON_PHONE ? "onboarding.agents.phoneBody" : undefined,
    body: "Agents add optional features without making the base app heavy. Open the Agent organizer here to browse and install image and video generation, trackers, writers, maps, audio and video calls, and various chat games, then enable the ones you want for each chat. You can update or uninstall them from the same catalog.",
    side: "bottom",
    openPanel: "agents",
    sprite: { pose: "point-up", flip: true },
  },
  {
    target: "panel-settings",
    title: "Settings",
    body: "Settings control the whole app: appearance, behavior, imports, themes, image defaults, notifications, data tools, and other global preferences.",
    side: "bottom",
    openPanel: "settings",
    settingsTab: "general",
    sprite: { pose: "point-up", flip: true },
  },
  {
    target: "home-hub",
    titleKey: "onboarding.homeHub.title",
    bodyKey: "onboarding.homeHub.body",
    side: "bottom",
    openHome: true,
    sprite: { pose: "greet" },
  },
  {
    target: "home-documentation",
    highlightTargets: ["home-tutorial", "home-faq", "home-widgets"],
    titleKey: "onboarding.homeTools.title",
    bodyKey: ({ touch, control }) =>
      control
        ? "onboarding.homeTools.body"
        : touch
          ? "onboarding.homeTools.phoneBody"
          : "onboarding.homeTools.narrowBody",
    side: "bottom",
    openHome: true,
    sprite: { pose: "point-up", flip: true },
  },
  {
    target: "panel-settings",
    title: "Migrating from SillyTavern?",
    bodyKey: "onboarding.migration.body",
    side: "bottom",
    openPanel: "settings",
    settingsTab: "import",
    sprite: { pose: "thinking" },
  },
  {
    target: "panel-connections",
    titleKey: "onboarding.finish.title",
    bodyKey: ({ touch }) => (touch ? "onboarding.finish.phoneBody" : "onboarding.finish.computerBody"),
    side: "bottom",
    openPanel: "connections",
    sprite: { pose: "greet" },
  },
  {
    target: "home-documentation",
    title: "One last thing: Guide language",
    bodyKey: ({ control }) => (control ? "onboarding.docsLanguage.body" : "onboarding.docsLanguage.phoneBody"),
    side: "top",
    openHome: true,
    docsLanguagePicker: true,
    sprite: { pose: "explaining" },
  },
];

/** A touch screen without a mouse. One wider than the phone layout goes to has the computer's screen, and its tour. */
const isTouchDevice = () => matchesMediaQuery(TOUCH_ONLY_QUERY) && isMobileShellViewport();

// Spotlight overlay helpers

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface SpotlightRect extends Rect {
  /** data-tour value of the element highlighted: the step's target, or the button standing in for it */
  target: string;
  /** The element is a button and its menu is open */
  expanded: boolean;
}

const PAD = 8; // px padding around the spotlight cutout
/** On a phone or tablet the ring keeps this far from the screen's edges: the menu button stands no farther in. */
const RING_EDGE = 2;
/** How far the glow reaches past the ring: its blur and its spread. */
const GLOW_BLUR = 16;
const GLOW_SPREAD = 4;
const MOBILE_BREAKPOINT = 640;
const TOPBAR_FALLBACK_HEIGHT = 48;
const TUTORIAL_TOP_GAP = 12;
const TUTORIAL_DESKTOP_WIDTH = 340;
/** Below this height a touch screen is a phone turned sideways. */
const SIDEWAYS_PHONE_HEIGHT = 480;
/** The height a phone's card takes with its text and buttons in view. */
const PHONE_CARD_ROOM = 400;
const PHONE_CARD_GAP = 8;
/** From the left of a sideways phone's card to the middle of Mari, who stands beside the text there. */
const SIDEWAYS_MARI_X = 40;
/** After this many frames without a move, a phone looks for one less often. */
const PHONE_STILL_FRAMES = 30;
const PHONE_STILL_CHECK_MS = 250;
export const TUTORIAL_CARD_CLASS =
  "mari-chrome-token-scope pointer-events-auto overflow-x-hidden overflow-y-auto rounded-2xl border border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--marinara-chat-chrome-panel-bg)] p-5 shadow-2xl ring-1 ring-[var(--marinara-chat-chrome-focus-ring)]";
/** On a phone the card stands on top of the page, so its see-through panel color gets a solid base. */
export const PHONE_CARD_CLASS =
  "bg-[color:var(--background)] bg-[image:linear-gradient(var(--marinara-chat-chrome-panel-bg),var(--marinara-chat-chrome-panel-bg))]";
export const TUTORIAL_SECONDARY_BUTTON_CLASS =
  "rounded-lg px-3 py-1.5 text-xs text-[var(--marinara-chat-chrome-panel-muted)] transition-colors hover:bg-[var(--marinara-chat-chrome-highlight-bg)] hover:text-[var(--marinara-chat-chrome-panel-text)]";
export const TUTORIAL_PRIMARY_BUTTON_CLASS =
  "flex items-center gap-1.5 rounded-lg border border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-button-bg-active)] px-4 py-1.5 text-xs font-medium text-[var(--marinara-chat-chrome-button-text-active)] shadow-sm transition-all hover:border-[var(--marinara-chat-chrome-button-border-hover)] hover:bg-[var(--marinara-chat-chrome-button-bg-hover)] hover:text-[var(--marinara-chat-chrome-button-text-hover)] active:scale-95";
const TUTORIAL_DOCUMENTATION_BUTTON_CLASS =
  "flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-button-bg-active)] px-4 py-2.5 text-sm font-semibold text-[var(--marinara-chat-chrome-button-text-active)] shadow-sm transition-all hover:border-[var(--marinara-chat-chrome-button-border-hover)] hover:bg-[var(--marinara-chat-chrome-button-bg-hover)] hover:text-[var(--marinara-chat-chrome-button-text-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)] active:scale-[0.98]";

function getTargetRect(target: string): SpotlightRect | null {
  const el = document.querySelector(`[data-tour="${target}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  // Hidden by CSS, as a phone's panel buttons are.
  if (r.width === 0 || r.height === 0) return null;
  const expanded = el.getAttribute("aria-expanded") === "true";
  // Search, half pulled down, starts a little above the top bar's lower edge, and must not cover the ring there.
  const height = target === "topbar" ? r.height - PULL_SHEET_OVERLAP : r.height;
  return { target, expanded, top: r.top, left: r.left, width: r.width, height };
}

/** The button to highlight when a step's own control is not on screen, or leaves the card no room. */
function getStandInTarget(target: string | null): string | null {
  if (isTopbarTourTarget(target)) return "topbar-more";
  // A phone keeps Home's bookmarks behind one button. The step's other bookmarks need no second ring on it.
  if (target === "home-documentation") return "home-bookmarks";
  return target === "home-hub" ? "topbar-home" : null;
}

/**
 * Home's top area is as wide as a phone, so Home's button is highlighted instead where the card cannot stand above or
 * below the area, and once the page is scrolled and the area is under Home's tabs or gone.
 */
function isHomeAreaOutOfReach(rect: Rect): boolean {
  if (!isMobileShellViewport()) return false;
  const page = document.querySelector('[data-component="HomeBrowserHub.Content"]')?.getBoundingClientRect();
  return (page !== undefined && rect.top < page.top) || getRoomBeside(rect) < PHONE_CARD_ROOM;
}

/** What to highlight for a target, by what is on screen now: the control itself, or the button that leads to it. */
function getSpotlightRect(target: string): SpotlightRect | null {
  const own = getTargetRect(target);
  if (own && !(target === "home-hub" && isHomeAreaOutOfReach(own))) return own;
  const standIn = getStandInTarget(target);
  return (standIn && getTargetRect(standIn)) || own;
}

// Use the smaller gap on both sides so the ring stays centered even beside a screen edge.
function ringEdges(start: number, size: number, min: number, max: number): [number, number] {
  const end = start + size;
  // A landscape toolbar button can sit flush against the edge. Inset the opposite side to match.
  const pad = Math.max(-RING_EDGE, Math.min(PAD, start - min, max - end));
  return [Math.max(min, start - pad), Math.min(max, end + pad)];
}

/**
 * The ring around a highlighted element, and its glow. On a phone or tablet the ring stays inside the top bar's edges,
 * which are clear of the notch, and the glow reaches no further than the nearest edge of the screen.
 */
export function getRingStyle(rect: Rect, mobileShell: boolean): React.CSSProperties {
  let top = rect.top - PAD;
  let left = rect.left - PAD;
  let right = rect.left + rect.width + PAD;
  let bottom = rect.top + rect.height + PAD;
  let glow = 1;
  if (mobileShell) {
    const bar = document.querySelector('[data-component="TopBar"]')?.getBoundingClientRect();
    const screenRight = getViewportWidth();
    const screenBottom = getViewportHeight();
    const limits = bar && bar.width > 0 ? bar : { top: 0, left: 0, right: screenRight };
    [left, right] = ringEdges(rect.left, rect.width, limits.left + RING_EDGE, limits.right - RING_EDGE);
    [top, bottom] = ringEdges(rect.top, rect.height, limits.top + RING_EDGE, screenBottom - RING_EDGE);
    const room = Math.min(top, left, screenRight - right, screenBottom - bottom);
    glow = clampNumber(room / (GLOW_BLUR + GLOW_SPREAD), 0, 1);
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

function spotlightRectsMatch(previous: readonly SpotlightRect[], next: readonly SpotlightRect[]): boolean {
  return (
    previous.length === next.length &&
    previous.every((rect, index) => {
      const candidate = next[index];
      return (
        candidate?.target === rect.target &&
        candidate.expanded === rect.expanded &&
        candidate.top === rect.top &&
        candidate.left === rect.left &&
        candidate.width === rect.width &&
        candidate.height === rect.height
      );
    })
  );
}

function getViewportWidth(): number {
  return typeof window === "undefined" ? 1024 : window.innerWidth;
}

function getViewportHeight(): number {
  return typeof window === "undefined" ? 768 : window.innerHeight;
}

function getTopbarBottom(): number {
  if (typeof document === "undefined") return TOPBAR_FALLBACK_HEIGHT;
  const topbar = document.querySelector<HTMLElement>('[data-component="TopBar"]');
  return Math.max(TOPBAR_FALLBACK_HEIGHT, topbar?.getBoundingClientRect().bottom ?? TOPBAR_FALLBACK_HEIGHT);
}

export function getTutorialTopOffset(): number {
  return getTopbarBottom() + TUTORIAL_TOP_GAP;
}

/** A phone, upright (or a window that narrow) or turned sideways: the card is centered below the top bar. */
export function getPhoneLayout(): "upright" | "sideways" | null {
  if (isMobileShellViewport() && getViewportHeight() < SIDEWAYS_PHONE_HEIGHT) return "sideways";
  return getViewportWidth() < MOBILE_BREAKPOINT ? "upright" : null;
}

/** The larger of the heights free above and below an element, between the top bar and the screen's end. */
function getRoomBeside(rect: Rect): number {
  const edge = PAD + PHONE_CARD_GAP;
  return Math.max(
    rect.top - edge - getTutorialTopOffset(),
    getViewportHeight() - TUTORIAL_TOP_GAP - (rect.top + rect.height + edge),
  );
}

/**
 * Where search hangs half pulled down (holdPull): in the middle of the bar's left half, or left of Home's search bar,
 * which it must not cover. A sideways phone has no room for the card under it, so there it hangs beside the card.
 */
function getHeldPull(searchBar: Rect | null, sideways: boolean): Rect {
  const bar = document.querySelector('[data-component="TopBar"]')?.getBoundingClientRect();
  const start = bar?.left ?? 0;
  const end = sideways ? start + PULL_HELD_WIDTH : searchBar ? searchBar.left - PAD : getViewportWidth() / 2;
  return {
    top: bar?.bottom ?? TOPBAR_FALLBACK_HEIGHT,
    left: (start + end - PULL_HELD_WIDTH) / 2,
    width: PULL_HELD_WIDTH,
    height: PULL_HELD_HEIGHT,
  };
}

/** Keeps a centered card off what stands around it: the margin takes that side out of the card's room. */
function getCenteredCardMargin(rects: readonly Rect[]): { marginTop: number; marginBottom: number } {
  const edge = PAD + PHONE_CARD_GAP;
  const stageTop = getTutorialTopOffset();
  const stageBottom = getViewportHeight() - TUTORIAL_TOP_GAP;
  const top = Math.min(...rects.map((rect) => rect.top)) - edge;
  const bottom = Math.max(...rects.map((rect) => rect.top + rect.height)) + edge;
  // Nothing highlighted, or a button in the top bar, which the card is below already.
  if (rects.length === 0 || bottom <= stageTop + edge) return { marginTop: 0, marginBottom: 0 };
  return stageBottom - bottom >= top - stageTop
    ? { marginTop: bottom - stageTop, marginBottom: 0 }
    : { marginTop: 0, marginBottom: stageBottom - top };
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}

function isPanelTourTarget(target: string | null): boolean {
  return target?.startsWith("panel-") ?? false;
}

function isTopbarTourTarget(target: string | null): boolean {
  return target === "sidebar-toggle" || isPanelTourTarget(target);
}

/** Inside Chats in the sidebar: its mode tabs and its header's Float button (#10224). */
function isInChatsTourTarget(target: string | null): boolean {
  return target === "sidebar-float" || (target?.startsWith("chat-mode-") ?? false);
}

// Tooltip position

/** The docked desktop sidebar the card stays clear of: its side and width (none on a phone or tablet sheet). */
interface TourSidebar {
  side: "left" | "right";
  width: number;
}

/** The card, to aim Mari from: the middle of her picture, and the card's top edge and width. */
interface MariStand {
  x: number;
  top: number;
  width: number;
}

/** Where Mari stands in the centered card, whose top edge is `top`. */
function getCenteredStand(top: number, sideways: boolean): MariStand {
  const viewportWidth = getViewportWidth();
  const width = Math.min(sideways ? 560 : 380, viewportWidth - 32);
  return { x: sideways ? (viewportWidth - width) / 2 + SIDEWAYS_MARI_X : viewportWidth / 2, top, width };
}

/** The pose that points from the card at a control above, below or beside it. */
export function getPointingSprite(control: Rect, stand: MariStand): MariSprite {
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

/** On pointing steps, aim at the visible control from wherever the card fits. */
function getMariSprite(
  step: TourStep,
  sidebar: TourSidebar | null,
  control: SpotlightRect | null,
  stand: MariStand,
): MariSprite | undefined {
  if (!step.sprite?.pose.startsWith("point-")) return step.sprite;
  if (!control) return { pose: "thinking" };
  if (!sidebar) return getPointingSprite(control, stand);
  // Home's bookmark button is at the left of its tabs, where an unflipped Mari points.
  if (control.target === "home-bookmarks") return { ...step.sprite, flip: false };
  const atSidebar = isTopbarTourTarget(step.target) || isInChatsTourTarget(step.target);
  return atSidebar ? { ...step.sprite, flip: sidebar.side === "right" } : step.sprite;
}

function computeTooltipStyle(
  rect: Rect,
  step: TourStep,
  sidebar: TourSidebar | null,
  barSide: SidebarSide,
): React.CSSProperties & { top: number; left: number; width: number } {
  const vw = getViewportWidth();
  const vh = getViewportHeight();
  const isMobile = vw < MOBILE_BREAKPOINT;
  const VIEWPORT_MARGIN = isMobile ? 12 : 16;
  const TOOLTIP_W = isMobile
    ? Math.min(vw - VIEWPORT_MARGIN * 2, 320)
    : Math.min(TUTORIAL_DESKTOP_WIDTH, vw - VIEWPORT_MARGIN * 2);
  const GAP = isMobile ? 8 : 16;
  const topOffset = getTutorialTopOffset();
  const availableViewportHeight = Math.max(0, vh - topOffset - VIEWPORT_MARGIN);
  const side = step.side ?? "right";
  const available = {
    right: vw - (rect.left + rect.width + GAP + PAD) - VIEWPORT_MARGIN,
    left: rect.left - GAP - PAD - VIEWPORT_MARGIN,
    bottom: vh - (rect.top + rect.height + GAP + PAD) - VIEWPORT_MARGIN,
    top: rect.top - GAP - PAD - topOffset,
  };

  // On small screens, always center below the topbar.
  if (isMobile) {
    return {
      position: "fixed",
      top: topOffset,
      left: (vw - TOOLTIP_W) / 2,
      width: TOOLTIP_W,
      maxHeight: `${availableViewportHeight}px`,
      overflowY: "auto" as const,
      overflowX: "hidden" as const,
      overscrollBehavior: "contain" as const,
    };
  }

  // Chats and the panel buttons sit on the sidebar's side of the top bar, on a tablet too: the card hangs under the
  // button toward the chat, so it never covers the sidebar the step opens.
  if (isTopbarTourTarget(step.target)) {
    const top = Math.max(topOffset, rect.top + rect.height + GAP);
    const left = clampNumber(
      barSide === "left" ? rect.left : rect.left + rect.width - TOOLTIP_W,
      VIEWPORT_MARGIN,
      vw - TOOLTIP_W - VIEWPORT_MARGIN,
    );
    return {
      position: "fixed",
      top,
      left,
      width: TOOLTIP_W,
      maxHeight: `${Math.max(0, vh - top - VIEWPORT_MARGIN)}px`,
      overflowY: "auto",
      overflowX: "hidden",
      overscrollBehavior: "contain",
    };
  }

  // The mode tabs and the Float button are inside Chats: the card sits beside the docked sidebar, on the chat's side.
  if (isInChatsTourTarget(step.target)) {
    const top = Math.max(topOffset, rect.top);
    const besideSidebar = !sidebar
      ? rect.left + rect.width + GAP
      : sidebar.side === "left"
        ? sidebar.width + GAP
        : vw - sidebar.width - GAP - TOOLTIP_W;
    const left = clampNumber(besideSidebar, VIEWPORT_MARGIN, vw - TOOLTIP_W - VIEWPORT_MARGIN);
    return {
      position: "fixed",
      top,
      left,
      width: TOOLTIP_W,
      maxHeight: `${Math.max(0, vh - top - VIEWPORT_MARGIN)}px`,
      overflowY: "auto",
      overflowX: "hidden",
      overscrollBehavior: "contain",
    };
  }

  const minScrollableHeight = Math.min(340, availableViewportHeight);
  const preferredVerticalSide = available.bottom >= available.top ? "bottom" : "top";
  let placement = side;

  if (side === "right" && available.right < TOOLTIP_W && available.left >= TOOLTIP_W) {
    placement = "left";
  } else if (side === "left" && available.left < TOOLTIP_W && available.right >= TOOLTIP_W) {
    placement = "right";
  } else if (side === "bottom" && available.bottom < minScrollableHeight && available.top >= minScrollableHeight) {
    placement = "top";
  } else if (side === "top" && available.top < minScrollableHeight && available.bottom >= minScrollableHeight) {
    placement = "bottom";
  } else if ((side === "right" || side === "left") && available.right < TOOLTIP_W && available.left < TOOLTIP_W) {
    placement = preferredVerticalSide;
  } else if (
    (side === "top" || side === "bottom") &&
    available.top < minScrollableHeight &&
    available.bottom < minScrollableHeight
  ) {
    placement = available.right >= available.left ? "right" : "left";
  }

  let maxHeight: number;

  let top: number;
  let left: number;

  if (placement === "right") {
    maxHeight = Math.min(Math.max(minScrollableHeight, availableViewportHeight), availableViewportHeight);
    top = rect.top + rect.height / 2 - maxHeight / 2;
    left = rect.left + rect.width + GAP + PAD;
    if (left + TOOLTIP_W > vw - VIEWPORT_MARGIN) {
      left = rect.left - TOOLTIP_W - GAP - PAD;
    }
  } else if (placement === "left") {
    maxHeight = Math.min(Math.max(minScrollableHeight, availableViewportHeight), availableViewportHeight);
    top = rect.top + rect.height / 2 - maxHeight / 2;
    left = rect.left - TOOLTIP_W - GAP - PAD;
    if (left < VIEWPORT_MARGIN) {
      left = rect.left + rect.width + GAP + PAD;
    }
  } else if (placement === "bottom") {
    maxHeight = Math.max(minScrollableHeight, Math.min(availableViewportHeight, available.bottom));
    top = rect.top + rect.height + GAP + PAD;
    left = rect.left + rect.width / 2 - TOOLTIP_W / 2;
  } else {
    maxHeight = Math.max(minScrollableHeight, Math.min(availableViewportHeight, available.top));
    top = rect.top - GAP - PAD - maxHeight;
    left = rect.left + rect.width / 2 - TOOLTIP_W / 2;
  }

  // Clamp within the viewport area below the topbar.
  left = Math.max(VIEWPORT_MARGIN, Math.min(left, vw - TOOLTIP_W - VIEWPORT_MARGIN));
  top = Math.max(topOffset, Math.min(top, Math.max(topOffset, vh - maxHeight - VIEWPORT_MARGIN)));

  return {
    position: "fixed",
    top,
    left,
    width: TOOLTIP_W,
    maxHeight: `${maxHeight}px`,
    overflowY: "auto",
    overflowX: "hidden",
    overscrollBehavior: "contain",
  };
}

// ─── Card content (shared between centered & positioned variants) ──

function TourCardContent({
  step,
  steps,
  bodyKey,
  isLast,
  onBack,
  onNext,
  onSkip,
  pressedRef,
  pickerSlot,
  sprite,
  mariBeside,
}: {
  step: number;
  steps: readonly TourStep[];
  bodyKey: string | undefined;
  isLast: boolean;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
  /** The button that led to this step; it went with its card, and the focus with it. */
  pressedRef: RefObject<"back" | "next" | null>;
  sprite?: MariSprite;
  /** A phone turned sideways, or too short: Mari stands beside the text, not above it, so the card fits. */
  mariBeside: boolean;
  /** Extra interactive content rendered between the body and the progress dots */
  pickerSlot?: React.ReactNode;
}) {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const { poses } = useMariAppearancePack();
  const currentStep = steps[step]!;
  const localizedBody = bodyKey
    ? localizeUi(bodyKey, { mod: formatShortcutKey("Mod") })
    : localize(currentStep.body ?? "");
  const localizedTitle = resolveTourStepTitle(currentStep, localizeUi, localize);
  const backRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  // The focus went with the card before, so the same button of this one takes it (Next on the first, which has no
  // Back), without a scroll that would hide the top of a long card.
  useEffect(() => {
    if (!pressedRef.current || (document.activeElement ?? document.body) !== document.body) return;
    const button = pressedRef.current === "back" ? backRef.current : null;
    (button ?? nextRef.current)?.focus({ preventScroll: true });
  }, [pressedRef]);
  // Search and Mari open over the card. Opened by Home's search bar or a pull, they give the focus back to the page.
  const omnibarOpen = useUIStore((s) => s.omnibarOpen);
  const omnibarWasOpenRef = useRef(omnibarOpen);
  useEffect(() => {
    const closed = omnibarWasOpenRef.current && !omnibarOpen;
    omnibarWasOpenRef.current = omnibarOpen;
    if (!closed) return;
    // A frame later, because a press beside search, which closes it, takes the focus off the card right after this.
    const frame = requestAnimationFrame(() => {
      const next = nextRef.current;
      if (!next || useUIStore.getState().modal) return;
      if (!next.closest('[role="dialog"]')?.contains(document.activeElement)) next.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [omnibarOpen]);
  return (
    <>
      {sprite && (
        <div className={mariBeside ? "float-left mr-4" : "mb-2 flex justify-center"}>
          <img
            src={poses[sprite.pose]}
            {...mariImgLoading(MARI_ASSET_TIER.poses[sprite.pose])}
            alt={localizeUi("ui.onboarding.tourcardcontent.professorMari")}
            className="h-32 max-h-[15vh] w-auto object-contain drop-shadow-lg [image-rendering:pixelated]"
            style={sprite.flip ? { transform: "scaleX(-1)" } : undefined}
            draggable={false}
          />
        </div>
      )}

      {/* Header */}
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-[var(--marinara-chat-chrome-panel-title)]">{localizedTitle}</h3>
      </div>

      <p className="mb-4 break-words text-xs leading-relaxed text-[var(--marinara-chat-chrome-panel-muted)]">
        {localizedBody.split("\n").map((line, i, arr) => (
          <span key={i}>
            {line.split(/(\*\*[^*]+\*\*)/).map((part, j) =>
              part.startsWith("**") && part.endsWith("**") ? (
                <strong key={j} className="font-semibold text-[var(--marinara-chat-chrome-panel-text)]">
                  {part.slice(2, -2)}
                </strong>
              ) : (
                <span key={j}>{part}</span>
              ),
            )}
            {i < arr.length - 1 && <br />}
          </span>
        ))}
      </p>

      {pickerSlot}

      {/* Progress dots */}
      <div className="mb-3 flex items-center justify-center gap-1.5">
        {steps.map((_, i) => (
          <div
            key={i}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              i === step
                ? "w-4 bg-[var(--marinara-chat-chrome-button-text-active)]"
                : i < step
                  ? "w-1.5 bg-[var(--marinara-chat-chrome-button-text-active)]/40"
                  : "w-1.5 bg-[var(--marinara-chat-chrome-panel-muted)]/25"
            }`}
          />
        ))}
      </div>

      <div className="flex items-center justify-between gap-2">
        <button onClick={onSkip} className={TUTORIAL_SECONDARY_BUTTON_CLASS}>
          {localize(step === 0 ? "Skip tutorial" : "Skip")}
        </button>
        <div className="flex items-center gap-2">
          {step > 0 && (
            <button ref={backRef} type="button" onClick={onBack} className={TUTORIAL_SECONDARY_BUTTON_CLASS}>
              {localizeUi("onboarding.actions.back")}
            </button>
          )}
          <button ref={nextRef} onClick={onNext} className={TUTORIAL_PRIMARY_BUTTON_CLASS}>
            {localize(isLast ? "Get started" : "Next")}
            {!isLast && <ChevronRight size="0.75rem" />}
          </button>
        </div>
      </div>
    </>
  );
}

// Main component

export function OnboardingTutorial() {
  const hasCompleted = useUIStore((s) => s.hasCompletedOnboarding);
  const settingsSyncReady = useUIStore((s) => s.settingsSyncReady);
  const editorOpen = useUIStore((s) => s.hasAnyDetailOpen());
  // On a phone or tablet the tour starts on Home, and going there closes the chat of the last visit for good. The saved
  // settings can still say that the tour is done, so over an open chat it waits until they arrive or fail to. It then
  // waits for an editor opened meanwhile to close, whose unsaved changes going Home would drop.
  const [waiting, setWaiting] = useState(
    () => isMobileShellViewport() && useChatStore.getState().activeChatId !== null,
  );
  if (waiting && settingsSyncReady && !editorOpen) setWaiting(false);
  if (hasCompleted || waiting) return null;
  return <OnboardingTutorialInner />;
}

function OnboardingTutorialInner() {
  const setCompleted = useUIStore((s) => s.setHasCompletedOnboarding);
  const openRightPanel = useUIStore((s) => s.openRightPanel);
  const closeRightPanel = useUIStore((s) => s.closeRightPanel);
  const closeAllDetails = useUIStore((s) => s.closeAllDetails);
  const setSettingsTab = useUIStore((s) => s.setSettingsTab);
  const setSidebarOpen = useUIStore((s) => s.setSidebarOpen);
  const requestChatModeShortcut = useUIStore((s) => s.requestChatModeShortcut);
  const setActiveChatId = useChatStore((s) => s.setActiveChatId);
  const uiLanguage = useUIStore((s) => s.language);
  const trackAchievement = useTrackAchievement();
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const modal = useUIStore((s) => s.modal);
  const omnibarOpen = useUIStore((s) => s.omnibarOpen);

  // Decided once, so that turning the phone or resizing the window never moves the person to another step.
  const [touch] = useState(isTouchDevice);
  const steps = useMemo(
    () => STEPS.filter(({ device }) => !device || device === (touch ? "touch" : "computer")),
    [touch],
  );
  const [step, setStep] = useState(0);
  const [spotlightRects, setSpotlightRects] = useState<SpotlightRect[]>([]);
  const [phoneLayout, setPhoneLayout] = useState(getPhoneLayout);
  // Read where it is needed; as a state, a new width renders the tour again.
  const [, setViewportWidth] = useState(getViewportWidth);
  const rafRef = useRef<number>(0);
  const stillTimerRef = useRef<number>(0);
  const stillFramesRef = useRef(0);
  const cardRef = useRef<HTMLDivElement>(null);
  const pressedRef = useRef<"back" | "next" | null>(null);

  const currentStep = steps[step]!;
  const isLast = step === steps.length - 1;
  const sidebarSide = useUIStore((s) => s.sidebarSide);
  const sharedSidebarWidth = useUIStore(selectSharedSidebarWidth);
  const tourSidebar: TourSidebar | null = isMobileShellViewport()
    ? null
    : { side: sidebarSide, width: sharedSidebarWidth };
  const targetRect =
    spotlightRects.find(
      (rect) => rect.target === currentStep.target || rect.target === getStandInTarget(currentStep.target),
    ) ?? null;
  const bookmarksHighlighted = targetRect?.target === "home-bookmarks";
  // The bookmarks open inside Home, under the card, so the card steps aside, and lets Tab go to them, until they close.
  const bookmarksOpen = bookmarksHighlighted && targetRect.expanded;

  // Documentation-language picker (final step)
  const { data: docsLanguageStatus } = useDocsLanguage();
  const queryClient = useQueryClient();
  const [docsLanguagePick, setDocsLanguagePick] = useState<string | null>(null);
  const docsLanguageOptions = useMemo(() => docsLanguageStatus?.available ?? [], [docsLanguageStatus?.available]);
  const activeDocsLanguage = docsLanguageStatus?.active ?? "en";
  // Pre-select the user's existing choice whenever one has been made, so an
  // untouched picker is a guaranteed no-op on tutorial replays. Only on a
  // genuinely fresh install (nothing configured yet) suggest the UI language.
  // Match the full lowercased UI locale first (pt-BR → the "pt-br" pack), then
  // fall back to a base-language match ("pt" would still find "pt-br").
  const uiLanguageLower = uiLanguage?.toLowerCase() ?? "en";
  const uiLanguageBase = uiLanguageLower.split("-")[0];
  const uiMatchedDocsLanguage =
    docsLanguageOptions.find((option) => option.code === uiLanguageLower)?.code ??
    docsLanguageOptions.find((option) => option.code.split("-")[0] === uiLanguageBase)?.code;
  const suggestedDocsLanguage =
    docsLanguageStatus?.configured || !uiMatchedDocsLanguage ? activeDocsLanguage : uiMatchedDocsLanguage;
  const effectiveDocsLanguagePick = docsLanguagePick ?? suggestedDocsLanguage;

  useDialogFocusScope(
    !modal,
    cardRef,
    undefined,
    undefined,
    "[data-chat-floating-panel]",
    undefined,
    !bookmarksOpen && !omnibarOpen,
  );

  /**
   * Commit the picked docs language when the tour completes via "Get started".
   * Fire-and-forget: finishing onboarding must never block on the server, and a
   * failure only means the user stays on English (fixable later in Settings).
   */
  const commitDocsLanguage = useCallback(() => {
    if (effectiveDocsLanguagePick === activeDocsLanguage) return;
    const info = docsLanguageOptions.find((option) => option.code === effectiveDocsLanguagePick);
    const label = info?.label ?? effectiveDocsLanguagePick;
    // A not-yet-downloaded pack keeps downloading after the tutorial closes;
    // tell the user so the eventual success/failure toast has context.
    if (effectiveDocsLanguagePick !== "en" && !(info?.installed ?? false)) {
      toast.info(localizeUi("settings.application.docsLanguage.downloadingLanguage", { language: label }));
    }
    // Plain promise, not a React Query mutation: the tutorial unmounts right
    // after "Get started", and v5 drops mutate() callbacks on unmount — these
    // handlers (and the global sonner toasts) must outlive the component.
    api
      .put<DocsLanguageStatus>("/docs/language", { language: effectiveDocsLanguagePick })
      .then((status) => {
        queryClient.setQueryData(docsLanguageKeys.status(), status);
        // "docs" mirrors docsKeys.all in use-docs.ts — every docs query refetches.
        void queryClient.invalidateQueries({ queryKey: docsKeys.all });
        toast.success(localizeUi("settings.application.docsLanguage.switched", { language: label }));
      })
      .catch((err: unknown) => {
        toast.error(
          localizeUi("settings.application.docsLanguage.switchFailed", {
            reason: err instanceof Error ? err.message : String(err),
          }),
        );
      });
  }, [activeDocsLanguage, docsLanguageOptions, effectiveDocsLanguagePick, localizeUi, queryClient]);

  useEffect(() => {
    const updateViewportMode = () => {
      setPhoneLayout(getPhoneLayout());
      setViewportWidth(getViewportWidth());
    };
    updateViewportMode();
    window.addEventListener("resize", updateViewportMode);
    return () => window.removeEventListener("resize", updateViewportMode);
  }, []);

  const openHome = useCallback(() => {
    closeAllDetails();
    setActiveChatId(null);
    closeRightPanel();
    setSidebarOpen(false);
  }, [closeAllDetails, closeRightPanel, setActiveChatId, setSidebarOpen]);

  // On a phone or tablet Chats and the panels are a sheet over Home, so the first card opens Home before it paints, and
  // again when the saved settings, which hold the open sheet of an earlier visit, arrive after it.
  const settingsSyncReady = useUIStore((s) => s.settingsSyncReady);
  const sheetBeforeSync = useUIStore((s) => !s.settingsSyncReady && (s.sidebarOpen || s.rightPanelOpen));
  useLayoutEffect(() => {
    if (step !== 0 || !isMobileShellViewport()) return;
    if (settingsSyncReady) {
      // Unsaved changes in an editor opened from Home before the settings arrived stay there, under the card.
      if (!useUIStore.getState().editorDirty) openHome();
    } else {
      closeRightPanel();
      setSidebarOpen(false);
    }
  }, [closeRightPanel, openHome, setSidebarOpen, settingsSyncReady, sheetBeforeSync, step]);

  // Side-effects when step changes
  useEffect(() => {
    if (currentStep.openHome) {
      openHome();
      return;
    }

    if (currentStep.chatMode) {
      closeRightPanel();
      requestChatModeShortcut(currentStep.chatMode);
      return;
    }

    if (currentStep.openSidebar) {
      closeRightPanel();
      setSidebarOpen(true);
      return;
    }

    if (currentStep.openPanel) {
      setSidebarOpen(false);
      openRightPanel(currentStep.openPanel);
      if (currentStep.settingsTab) {
        setSettingsTab(currentStep.settingsTab);
      }
    }
  }, [closeRightPanel, currentStep, openHome, openRightPanel, requestChatModeShortcut, setSettingsTab, setSidebarOpen]);

  // Track the target element position (handles resize/scroll)
  const lastSpotlightRectsRef = useRef<SpotlightRect[]>([]);
  const updateRect = useCallback(() => {
    if (!currentStep?.target) {
      if (lastSpotlightRectsRef.current.length > 0) {
        lastSpotlightRectsRef.current = [];
        setSpotlightRects([]);
      }
      return;
    }
    const nextRects = [currentStep.target, ...(currentStep.highlightTargets ?? [])]
      .map(getSpotlightRect)
      .filter((rect): rect is SpotlightRect => rect !== null);
    stillFramesRef.current += 1;
    if (!spotlightRectsMatch(lastSpotlightRectsRef.current, nextRects)) {
      lastSpotlightRectsRef.current = nextRects;
      setSpotlightRects(nextRects);
      stillFramesRef.current = 0;
    }
    // A phone follows every frame only while something moves, to save its battery.
    if (phoneLayout && stillFramesRef.current > PHONE_STILL_FRAMES) {
      stillTimerRef.current = window.setTimeout(updateRect, PHONE_STILL_CHECK_MS);
    } else {
      rafRef.current = requestAnimationFrame(updateRect);
    }
  }, [currentStep?.highlightTargets, currentStep?.target, phoneLayout]);

  useEffect(() => {
    stillFramesRef.current = 0;
    updateRect();
    return () => {
      cancelAnimationFrame(rafRef.current);
      window.clearTimeout(stillTimerRef.current);
    };
  }, [updateRect]);

  const finish = useCallback(() => {
    // A new user has just met this release in the tour, so What's new must not open right after it.
    rememberAnnouncementWasShown();
    setCompleted(true);
    trackAchievement.mutate("tutorial_completed");
  }, [setCompleted, trackAchievement]);

  const handleTutorialKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLElement>) => {
      if (event.key !== "Escape" || event.defaultPrevented || useUIStore.getState().modal) return;
      // A picker window opened from the card is portaled out of it (a phone sheet closes itself on Escape);
      // its key must not end the tour.
      if (event.target instanceof Node && !event.currentTarget.contains(event.target)) return;
      finish();
    },
    [finish],
  );

  // "Get started" on the final step commits the docs-language pick; Skip never does.
  const next = useCallback(() => {
    if (isLast) {
      commitDocsLanguage();
      askAboutIntroduction();
      finish();
    } else {
      pressedRef.current = "next";
      // A second tap, or a held Enter, can still reach the card that is leaving.
      setStep((s) => Math.min(steps.length - 1, s + 1));
    }
  }, [isLast, commitDocsLanguage, finish, steps]);

  const back = useCallback(() => {
    pressedRef.current = "back";
    setStep((s) => Math.max(0, s - 1));
  }, []);

  const isCentered = phoneLayout !== null || currentStep.centerCard || !currentStep.target || !targetRect;
  const centeredTopOffset = getTutorialTopOffset();
  const centeredCardMaxHeight = Math.max(0, getViewportHeight() - centeredTopOffset - 16);
  const menuHighlighted = targetRect?.target === "topbar-more";

  // The control is taken from the layout and the settings, so that a text does not change while a panel still loads.
  const mobileShell = useMatchMedia(MOBILE_SHELL_MEDIA_QUERY);
  const addressBarShown = useUIStore((s) => s.showHomeBrowserAddressBar);
  // #10224: the Float button is only in the docked Chats header, on a screen where panels can float.
  const floatAvailable = usePanelFloatAvailable();
  const chatsFloating = useUIStore((s) => selectPanelFloat(s, "chats").presentation === "float");
  const view: TourView = {
    touch,
    narrow: !tourSidebar,
    control:
      currentStep.target === "sidebar-toggle"
        ? !menuHighlighted
        : currentStep.target === "sidebar-float"
          ? floatAvailable && !chatsFloating
          : !mobileShell && (currentStep.target !== "home-address" || addressBarShown),
  };
  const bodyKey = typeof currentStep.bodyKey === "function" ? currentStep.bodyKey(view) : currentStep.bodyKey;

  const sideways = phoneLayout === "sideways";
  // Search hangs half pulled down where the top bar can be pulled: by a finger, or by a mouse outside a narrow window.
  const heldPull =
    currentStep.showsPull && (touch || !view.narrow)
      ? getHeldPull(targetRect?.target === "home-address" ? targetRect : null, sideways)
      : null;
  // It waits until Home's search bar, which it stands beside, is on the screen.
  const heldPullX =
    heldPull && !omnibarOpen && (targetRect || !view.control) ? heldPull.left + heldPull.width / 2 : null;
  // The bar can move or get lower while the place stays, as when a phone turns: what hangs from it follows.
  const heldPullTop = heldPull?.top;
  const mariBeside = sideways || (heldPull !== null && getRoomBeside(heldPull) < PHONE_CARD_ROOM);
  useEffect(() => holdPull(heldPullX), [heldPullX, heldPullTop]);
  useEffect(() => () => holdPull(null), []);

  const cardMargin = {
    ...getCenteredCardMargin([...(phoneLayout ? spotlightRects : []), ...(heldPull && !sideways ? [heldPull] : [])]),
    marginLeft: heldPull && sideways ? PULL_HELD_WIDTH : 0,
  };
  const tooltipStyle = isCentered ? null : computeTooltipStyle(targetRect!, currentStep, tourSidebar, sidebarSide);
  const stand = tooltipStyle
    ? { x: tooltipStyle.left + tooltipStyle.width / 2, top: tooltipStyle.top, width: tooltipStyle.width }
    : getCenteredStand(centeredTopOffset + cardMargin.marginTop, sideways);
  const sprite = getMariSprite(currentStep, tourSidebar, targetRect, stand);
  const dialogLabel = resolveTourStepTitle(currentStep, localizeUi, localize);

  const pickerSlot = currentStep.docsLanguagePicker ? (
    <div className="mb-4 flex flex-col gap-3 text-left">
      <button
        type="button"
        onClick={() => useUIStore.getState().openModal("docs-viewer")}
        className={TUTORIAL_DOCUMENTATION_BUTTON_CLASS}
        title={localizeUi("home.actions.documentationHelp")}
      >
        <BookOpen size="1rem" />
        {localizeUi("home.actions.documentation")}
      </button>
      <label
        htmlFor="onboarding-docs-language"
        className="text-[0.6875rem] font-medium text-[var(--marinara-chat-chrome-panel-text)]"
      >
        {localizeUi("settings.application.docsLanguage.label")}
      </label>
      <LanguagePicker
        id="onboarding-docs-language"
        label={localizeUi("settings.application.docsLanguage.label")}
        value={effectiveDocsLanguagePick}
        onChange={setDocsLanguagePick}
        options={docsLanguageOptions.length > 0 ? docsLanguageOptions : [{ code: "en", label: "English" }]}
      />
    </div>
  ) : undefined;

  return (
    <div
      className={cn(
        "mari-chrome-token-scope pointer-events-none fixed inset-0",
        // The menu the tour says to tap opens over the card. On iOS both stack on the page itself, by these layers.
        phoneLayout || menuHighlighted ? "z-[calc(var(--mari-layer-shell-overlay)-1)]" : "z-(--mari-layer-popup)",
        bookmarksOpen && "invisible",
      )}
    >
      {/* Pulsing highlight rings around the current target elements */}
      {spotlightRects.map((rect) => (
        <div
          key={rect.target}
          data-component="OnboardingTutorial.Spotlight"
          data-tour-target={rect.target}
          // The glow alone is too faint to find, so the ring itself is an outline.
          className="pointer-events-none visible fixed animate-pulse rounded-xl outline-2 -outline-offset-2 outline-[var(--marinara-chat-chrome-button-text-active)]"
          style={getRingStyle(rect, !tourSidebar)}
        />
      ))}

      {/* Centered steps use a flex wrapper so Framer Motion transforms don't override CSS centering */}
      {isCentered ? (
        <div
          data-component="OnboardingTutorial.CenteredStage"
          className="pointer-events-none fixed bottom-[max(0.75rem,var(--mari-safe-area-inset-bottom,env(safe-area-inset-bottom)))] left-(--mari-shell-inset-left) right-(--mari-shell-inset-right) flex items-center justify-center px-3"
          style={{ top: centeredTopOffset }}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className={cn(TUTORIAL_CARD_CLASS, phoneLayout && PHONE_CARD_CLASS)}
              ref={cardRef}
              role="dialog"
              onKeyDown={handleTutorialKeyDown}
              aria-label={dialogLabel}
              data-component="OnboardingTutorial.Card"
              style={{
                ...cardMargin,
                width: stand.width,
                maxHeight: `min(${centeredCardMaxHeight}px, calc(100% - ${cardMargin.marginTop + cardMargin.marginBottom}px))`,
              }}
            >
              <TourCardContent
                step={step}
                steps={steps}
                bodyKey={bodyKey}
                isLast={isLast}
                onBack={back}
                onNext={next}
                onSkip={finish}
                pressedRef={pressedRef}
                pickerSlot={pickerSlot}
                sprite={sprite}
                mariBeside={mariBeside}
              />
            </motion.div>
          </AnimatePresence>
        </div>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className={TUTORIAL_CARD_CLASS}
            ref={cardRef}
            role="dialog"
            onKeyDown={handleTutorialKeyDown}
            aria-label={dialogLabel}
            data-component="OnboardingTutorial.Card"
            style={tooltipStyle!}
          >
            <TourCardContent
              step={step}
              steps={steps}
              bodyKey={bodyKey}
              isLast={isLast}
              onBack={back}
              onNext={next}
              onSkip={finish}
              pressedRef={pressedRef}
              pickerSlot={pickerSlot}
              sprite={sprite}
              mariBeside={mariBeside}
            />
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}
