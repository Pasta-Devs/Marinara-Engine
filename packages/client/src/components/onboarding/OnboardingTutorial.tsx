// ──────────────────────────────────────────────
// Onboarding Tutorial — first-time guided tour
// ──────────────────────────────────────────────
import { useOverlayFocus } from "../../hooks/use-overlay-focus";
import { useState, useEffect, useCallback, useMemo, useRef, useLayoutEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createPortal } from "react-dom";
import { type SettingsSectionId } from "@marinara-engine/shared";
import { useMobileShellMediaQuery, useUIStore, type ChatModeShortcut, type Panel } from "../../stores/ui.store";
import { useChatStore } from "../../stores/chat.store";
import { useTrackAchievement } from "../../hooks/use-achievements";
import { docsLanguageKeys, useDocsLanguage, type DocsLanguageStatus } from "../../hooks/use-docs-language";
import { api } from "../../lib/api-client";
import { declineIntroductionQuestion, startIntroduction } from "../../lib/ai-introduction";
import { RUNS_ON_PHONE } from "../../lib/build-flags";
import { motion } from "framer-motion";
import { BookOpen, ChevronRight, GraduationCap, MessageCircle, X } from "lucide-react";
import { toast } from "sonner";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useDialogFocusScope } from "../../hooks/use-dialog-focus-scope";
import { useMatchMedia } from "../../hooks/use-match-media";
import { useMariAppearancePack } from "../../hooks/use-mari-appearance-pack";
import { type MariPose } from "../../lib/mari-work-animations";
import { formatShortcutKey } from "../../lib/keyboard-shortcuts";
import { rememberAnnouncementWasShown } from "../modals/WhatsNewModal";
import { LanguagePicker } from "../ui/LanguagePicker";
import {
  useOverhaulStore,
  type LibrarySection,
  type OverhaulSettingsTab,
  type OverhaulSidePane,
} from "../../stores/overhaul.store";
import {
  endDeviceWalkthroughReplay,
  isDeviceWalkthroughReplay,
  clearTourStartView,
  readTourStartView,
  useWalkthroughDevice,
  type WalkthroughDevice,
} from "../../lib/walkthroughs";
import { useConnections } from "../../hooks/use-connections";
import { answerAiBasicsOffer, holdAiBasicsOfferThisSession } from "../../lib/guide-quests-progress";
import { AI_BASICS_QUESTS } from "../../lib/guide-quests";
import { startGuideQuest } from "../../stores/guide-card.store";
import { useDeviceWalkthroughDue } from "../../hooks/use-device-walkthrough-due";
import { claimFirstRunSlot, releaseFirstRunSlot, useChatCovered, useDeviceTourPutOff } from "../../lib/first-run-queue";
import { openLibrarySection } from "../overhaul/library-navigation";
import { useHasKeyboard } from "../../lib/hardware-keyboard";
import { inertOutsideLive } from "../../lib/inert-outside";
import { fitPhoneTourCard, isPageSizedTourTarget, phoneTourCardBand } from "../../lib/tour-phone-placement";
import { docsKeys } from "../../hooks/use-docs";

// Step definitions

type TourPanel = "characters" | "lorebooks" | "presets" | "connections" | "agents" | "personas" | "settings";

interface TourStep {
  /** data-tour attribute value of the element to highlight, or null for centered modal */
  target: string | null;
  /** Additional data-tour targets highlighted alongside the primary target */
  highlightTargets?: string[];
  title?: string;
  body?: string;
  /** Semantic localization keys for newly authored tutorial copy. */
  titleKey?: string;
  bodyKey?: string;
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
  /** Optional settings tab to show when the Settings panel is open */
  settingsTab?: string;
  /** Render the documentation-language picker inside this step's card */
  docsLanguagePicker?: boolean;
  /** Professor Mari sprite to display */
  sprite?: { pose: MariPose; flip?: boolean };
  /** Body used instead of bodyKey on a phone-width screen, where this step's control is not on screen */
  phoneBodyKey?: string;
  /** Body used on a phone or tablet (a touch screen), whichever shell it shows; wins over phoneBodyKey */
  touchBodyKey?: string;
  /** Body used on a tablet, which has both layouts (upright and sideways); wins over touchBodyKey */
  tabletBodyKey?: string;
  /** New layout: Settings tab to show while the Library's Settings page is open */
  overhaulSettingsTab?: OverhaulSettingsTab;
  /** New layout: place the card beside its target by `side` alone, never on top of the pane it describes */
  besideTarget?: boolean;
  /** New layout on phones and tablets: the Settings section to open, since their Settings page starts on a list */
  phoneSettingsSection?: SettingsSectionId;
  /** New layout on phones: show the sidebar page on its Library view instead of opening `openPanel`'s page */
  phoneLibraryPage?: boolean;
  /** Phones: when the target fills the screen, light only these (the rows the text names) and keep the card off them */
  phoneFocusTargets?: string[];
  /** The phone body for a phone with a keyboard attached (it may mention shortcuts); wins over phoneBodyKey */
  phoneKeyboardBodyKey?: string;
  /** Body used on a touch screen showing the computer layout (a tablet held sideways), in place of bodyKey */
  touchWideBodyKey?: string;
  /** Bodies used instead of bodyKey / phoneBodyKey once a connection exists (no "add a connection" nudge then) */
  connectedBodyKey?: string;
  connectedPhoneBodyKey?: string;
  /** New layout: the Settings section to open and scroll into view (every device) */
  settingsSection?: SettingsSectionId;
  /** Phones: the text names the page's bottom bar (Settings, Docs, All tabs), so the card never grows over it */
  phoneKeepBottomBar?: boolean;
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
    body: "Connections are the first thing to set up before chatting. Add your provider, model, endpoint, and API key here, so you can chat with your AI.",
    side: "bottom",
    openPanel: "connections",
    sprite: { pose: "point-up", flip: true },
  },
  {
    target: "panel-agents",
    title: "Agents",
    // Calls, maps and most chat games are agents with code of their own for the Engine, which a phone cannot run.
    bodyKey: RUNS_ON_PHONE ? "onboarding.agents.phoneBody" : undefined,
    body: "Agents add optional features without making the base app heavy. Open Browse agents here to find and install image and video generation, trackers, writers, maps, audio and video calls, and various chat games, then enable the ones you want for each chat. You can update or uninstall them from the same catalog.",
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
    target: "sidebar-toggle",
    title: "Chats",
    body: "Now let's open the Chats tab. This is where your Conversations, Roleplays, and Games live. You can create new chats, switch between them, and manage them here.",
    side: "right",
    openSidebar: true,
    sprite: { pose: "point-middle" },
  },
  {
    target: "chat-mode-conversation",
    title: "Conversation Mode",
    body: "Conversation mode is like chatting via DMs or groups on Discord. Use it for general texting with your characters. Mind that they have their lives, can trade selfies with you and even message you on their own!",
    side: "right",
    chatMode: "conversation",
    sprite: { pose: "point-middle" },
  },
  {
    target: "chat-mode-roleplay",
    title: "Roleplay Mode",
    body: "Roleplay mode is for roleplaying scenes and immersive stories. It supports richer narration, lorebooks, agents, long-time memory systems, author's notes, trackers, and co-writing controls.",
    side: "right",
    chatMode: "roleplay",
    sprite: { pose: "point-middle" },
  },
  {
    target: "chat-mode-game",
    title: "Game Mode",
    body: "Game mode turns the chat into a cinematic RPG-style adventure with an AI Game Master. Sit back and enjoy the game, having party members, goals, maps, dice rolls, session history, journals, combat, and custom HUD widgets.",
    side: "right",
    chatMode: "game",
    sprite: { pose: "point-middle" },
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
    target: "home-address",
    titleKey: "onboarding.homeNavigation.title",
    bodyKey: "onboarding.homeNavigation.body",
    phoneBodyKey: "onboarding.homeNavigation.phoneBody",
    side: "bottom",
    openHome: true,
    sprite: { pose: "point-up" },
  },
  {
    target: "home-documentation",
    highlightTargets: ["home-tutorial", "home-faq", "home-widgets"],
    titleKey: "onboarding.homeTools.title",
    bodyKey: "onboarding.homeTools.body",
    side: "bottom",
    openHome: true,
    sprite: { pose: "point-up", flip: true },
  },
  {
    target: "panel-settings",
    title: "Migrating from SillyTavern?",
    body: "If you have characters, chats, or presets from SillyTavern, open Settings and use the Import tab. I can bring those files in so you do not have to rebuild your library by hand.",
    side: "bottom",
    openPanel: "settings",
    settingsTab: "import",
    sprite: { pose: "thinking" },
  },
  {
    target: "panel-connections",
    titleKey: "onboarding.finish.title",
    bodyKey: "onboarding.finish.body",
    side: "bottom",
    openPanel: "connections",
    sprite: { pose: "greet" },
  },
  {
    target: "home-documentation",
    title: "One Last Thing: Guide Language",
    body: "The highlighted Documentation button on Home opens Marinara's built-in guides. Pick a language below, and I'll use it whenever you open them. You can change this anytime in Settings under General. Guides that are not translated yet will show in English.",
    side: "top",
    openHome: true,
    docsLanguagePicker: true,
    sprite: { pose: "explaining" },
  },
];

/**
 * The tour for the new layout: Chats and the Library share one sidebar on the right, tabs and search in the top bar.
 * It explains the three chat modes once, points at the Docs, and never points at old-layout controls.
 */
const OVERHAUL_STEPS: TourStep[] = [
  {
    target: null,
    titleKey: "onboarding.overhaul.welcome.title",
    bodyKey: "onboarding.overhaul.welcome.body",
    touchBodyKey: "onboarding.overhaul.welcome.touchBody",
    tabletBodyKey: "onboarding.overhaul.welcome.tabletBody",
    sprite: { pose: "wave" },
  },
  {
    target: "library-nav",
    highlightTargets: ["panel-buttons", "library-switch"],
    titleKey: "onboarding.overhaul.library.title",
    bodyKey: "onboarding.overhaul.library.body",
    phoneBodyKey: "onboarding.overhaul.library.phoneBody",
    phoneFocusTargets: ["library-row-characters", "library-row-personas", "library-row-connections"],
    phoneKeepBottomBar: true,
    side: "left",
    besideTarget: true,
    openPanel: "characters",
    // Phones: the Library tab of the sidebar page, lit like the Chats tab on the next step (Nov 15).
    phoneLibraryPage: true,
    sprite: { pose: "point-up", flip: true },
  },
  {
    target: "sidebar",
    highlightTargets: ["sidebar-toggle"],
    titleKey: "onboarding.overhaul.chats.title",
    bodyKey: "onboarding.overhaul.chats.body",
    phoneBodyKey: "onboarding.overhaul.chats.phoneBody",
    phoneFocusTargets: ["sidebar-toggle", "chat-modes"],
    side: "left",
    besideTarget: true,
    openSidebar: true,
    sprite: { pose: "point-middle" },
  },
  {
    target: "chat-modes",
    titleKey: "onboarding.overhaul.modes.title",
    bodyKey: "onboarding.overhaul.modes.body",
    side: "left",
    besideTarget: true,
    openSidebar: true,
    sprite: { pose: "explaining" },
  },
  {
    // The page's New connection button, which the card names; the card sits below it, never on it (QC panel 8,
    // V-10). Its Library row (or, on phones, the Library button) lights too.
    target: "new-connection",
    highlightTargets: ["panel-connections", "panel-buttons"],
    titleKey: "onboarding.overhaul.connections.title",
    bodyKey: "onboarding.overhaul.connections.body",
    side: "bottom",
    besideTarget: true,
    openPanel: "connections",
    sprite: { pose: "point-middle", flip: true },
  },
  // No Agents step: optional add-ons are not where a first-timer starts, and the Docs step points to the guides
  // (QC panel Dec 1, p1-04: the desktop tour ran nine steps of words like Agents and Regex).
  {
    target: "panel-settings",
    // Phones: the section's row is inside the closed Library page, so its Library button lights instead (PH-15).
    highlightTargets: ["panel-buttons"],
    titleKey: "onboarding.overhaul.settings.title",
    bodyKey: "onboarding.overhaul.settings.body",
    // Phones: Settings is a list of pages there, not tabs (QC panel 8, V-14).
    phoneBodyKey: "onboarding.overhaul.settings.phoneBody",
    side: "left",
    besideTarget: true,
    openPanel: "settings",
    // Data › SillyTavern import, as the text says, scrolled into view (QC panel 8, V-14).
    overhaulSettingsTab: "data",
    settingsSection: "sillytavern-import",
    sprite: { pose: "thinking" },
  },
  {
    target: "omnibar-button",
    highlightTargets: ["tab-strip"],
    titleKey: "onboarding.overhaul.search.title",
    bodyKey: "onboarding.overhaul.search.body",
    phoneBodyKey: "onboarding.overhaul.search.phoneBody",
    phoneKeyboardBodyKey: "onboarding.overhaul.search.phoneBodyKeyboard",
    // A tablet held sideways: tap, not click, and the title to tap once it is upright (owner call, Dec 11).
    touchWideBodyKey: "onboarding.overhaul.search.tabletWideBody",
    side: "bottom",
    besideTarget: true,
    openHome: true,
    sprite: { pose: "point-up" },
  },
  {
    target: "docs-button",
    titleKey: "onboarding.overhaul.docs.title",
    bodyKey: "onboarding.overhaul.docs.body",
    phoneBodyKey: "onboarding.overhaul.docs.phoneBody",
    connectedBodyKey: "onboarding.overhaul.docs.connectedBody",
    connectedPhoneBodyKey: "onboarding.overhaul.docs.connectedPhoneBody",
    side: "bottom",
    besideTarget: true,
    openHome: true,
    docsLanguagePicker: true,
    sprite: { pose: "greet" },
  },
];

/** Phones and tablets: the swipes and long-presses that replace hover buttons there. */
const GESTURES_STEP: TourStep = {
  target: null,
  titleKey: "onboarding.device.gestures.title",
  // A tablet held sideways shows the computer layout, whose tab strip has no title to swipe.
  bodyKey: "onboarding.device.gestures.wideBody",
  phoneBodyKey: "onboarding.device.gestures.body",
  sprite: { pose: "explaining" },
};

/** The new-layout tour for a first-time user: on a touch screen it also teaches the gestures. */
function overhaulTourSteps(device: WalkthroughDevice): TourStep[] {
  if (device === "desktop") return OVERHAUL_STEPS;
  const docsIndex = OVERHAUL_STEPS.length - 1;
  return [...OVERHAUL_STEPS.slice(0, docsIndex), GESTURES_STEP, ...OVERHAUL_STEPS.slice(docsIndex)];
}

function overhaulStep(target: string): TourStep {
  const step = OVERHAUL_STEPS.find((candidate) => candidate.target === target);
  if (!step) throw new Error(`Missing tour step ${target}`);
  return step;
}

/**
 * The first time a computer, tablet or phone opens Marinara after the user already finished the tour
 * somewhere else: where things live on this kind of device, plus its gestures on touch screens.
 */
function deviceTourSteps(device: WalkthroughDevice, replay: boolean): TourStep[] {
  const computerReplay = replay && device === "desktop";
  const welcome: TourStep = {
    target: null,
    titleKey: `onboarding.device.${device}.title`,
    bodyKey: computerReplay ? "onboarding.device.desktop.replayBody" : `onboarding.device.${device}.body`,
    sprite: { pose: "wave" },
  };
  const done: TourStep = {
    target: "docs-button",
    titleKey: "onboarding.device.done.title",
    bodyKey: "onboarding.device.done.body",
    phoneBodyKey: "onboarding.device.done.phoneBody",
    side: "bottom",
    besideTarget: true,
    openHome: true,
    sprite: { pose: "greet" },
  };
  // The Library first: it is what the sidebar button opens, and Chats is the other half of it.
  const places = [overhaulStep("library-nav"), overhaulStep("sidebar"), overhaulStep("omnibar-button")];
  if (device !== "desktop") return [welcome, ...places, GESTURES_STEP, done];
  // The welcome tour is the computer tour, so a replay on a computer shows only what a computer adds (QC panel 8,
  // V-08). A first visit after a phone or tablet tour still shows where things are.
  return computerReplay ? [welcome, ...COMPUTER_STEPS, done] : [welcome, ...places, ...COMPUTER_STEPS, done];
}

/** What only the computer layout has: the tab menu, preview tabs, split view, and windows docked beside a chat. */
const COMPUTER_STEPS: TourStep[] = [
  {
    target: "tab-strip",
    titleKey: "onboarding.device.desktopTabs.title",
    bodyKey: "onboarding.device.desktopTabs.body",
    side: "bottom",
    besideTarget: true,
    openHome: true,
    sprite: { pose: "point-up" },
  },
  {
    target: null,
    titleKey: "onboarding.device.desktopWindows.title",
    bodyKey: "onboarding.device.desktopWindows.body",
    sprite: { pose: "explaining" },
  },
];

export type TourKind = "full" | "device";

// ─── Spotlight overlay helpers ────────────────

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface SpotlightRect extends Rect {
  target: string;
}

const PAD = 8; // px padding around the spotlight cutout
/** Popovers the tour card opens (its language list), portaled to body above the tour. */
const TOUR_POPOVER_SELECTOR = "[data-chat-floating-panel], .mari-modal, [data-language-picker-portal]";
const MOBILE_BREAKPOINT = 640;
const TOPBAR_FALLBACK_HEIGHT = 48;
const TUTORIAL_TOP_GAP = 12;
const TUTORIAL_DESKTOP_WIDTH = 340;
export const TUTORIAL_CARD_CLASS =
  "mari-chrome-token-scope pointer-events-auto relative rounded-2xl border border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--marinara-chat-chrome-panel-bg)] p-5 shadow-2xl ring-1 ring-[var(--marinara-chat-chrome-focus-ring)]";
// The card scrolls only when its step doesn't fit. A card that was a scroller all the time lost its frame, padding
// and shadow on the tablet walkthrough's last step in Safari/WebKit (QC panel Dec 1, p8-25, p7-21).
const TUTORIAL_CARD_SCROLL_CLASS = "overflow-x-hidden overflow-y-auto";
// Skip is as big a target as Next (it was a bare word, and taps on it went astray on WebKit: QC panel 5, p5-09).
export const TUTORIAL_SECONDARY_BUTTON_CLASS =
  "ov-hit-y flex items-center rounded-lg border border-[var(--marinara-chat-chrome-button-border)] px-4 py-1.5 text-xs text-[var(--marinara-chat-chrome-panel-muted)] transition-colors hover:bg-[var(--marinara-chat-chrome-highlight-bg)] hover:text-[var(--marinara-chat-chrome-panel-text)]";
// Next / Get Started: the solid accent fill, so the main step reads at 4.5:1 (QC p7-10: accent text on grey was 2.8:1).
export const TUTORIAL_PRIMARY_BUTTON_CLASS =
  "ov-hit-y flex items-center gap-1.5 rounded-lg border border-transparent bg-[var(--primary)] px-4 py-1.5 text-xs font-semibold text-[var(--primary-foreground)] shadow-sm transition-all hover:bg-[color-mix(in_srgb,var(--primary)_88%,#fff)] active:scale-95";
// Documentation and Teach me the AI basics: the plain secondary button (text on the secondary fill, at least 4.5:1).
// The chrome's "active" tokens read as a disabled button at about 3.1:1 in some themes (QC panel 8, V-96).
export const TUTORIAL_DOCUMENTATION_BUTTON_CLASS =
  "flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-4 py-2.5 text-sm font-semibold text-[var(--foreground)] shadow-sm transition-all hover:bg-[var(--accent)] hover:text-[var(--accent-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)] active:scale-[0.98]";

function visibleBox(el: Element): DOMRect | null {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? r : null;
}

/** The target as the user sees it: the first one on screen (a layout can keep a hidden copy), and for a
 *  stretchy container marked data-tour-fit="children" (the tab strip) only the part its children fill. */
function getTargetRect(target: string): SpotlightRect | null {
  const el = [...document.querySelectorAll(`[data-tour="${target}"]`)].find((candidate) => visibleBox(candidate));
  if (!el) return null;
  let box: { top: number; left: number; right: number; bottom: number } = el.getBoundingClientRect();
  if (el.getAttribute("data-tour-fit") === "children") {
    const parts = [...el.children].map(visibleBox).filter((rect): rect is DOMRect => rect !== null);
    // No tabs open: nothing to ring there, so only the + lights (QC panel 8, V-07).
    if (!parts.length) return null;
    box = {
      top: Math.min(...parts.map((rect) => rect.top)),
      left: Math.min(...parts.map((rect) => rect.left)),
      right: Math.max(...parts.map((rect) => rect.right)),
      bottom: Math.max(...parts.map((rect) => rect.bottom)),
    };
  }
  return { target, top: box.top, left: box.left, width: box.right - box.left, height: box.bottom - box.top };
}

/** Which way Professor Mari points: her pointing poses face left as drawn, so she turns when the target is to
 *  the card's right, and points up only when the target is above the card. Other poses stay as written. */
function aimSprite(sprite: TourStep["sprite"], targets: readonly Rect[], card: Rect | null): TourStep["sprite"] {
  if (!sprite || !targets.length || !card || !sprite.pose.startsWith("point-")) return sprite;
  // The main target decides; when it sits straight above the card she leans toward the other lit controls
  // (Tabs and Search lights the title and the tabs button).
  const cardX = card.left + card.width / 2;
  const centerX = (rect: Rect) => rect.left + rect.width / 2;
  const [main, ...rest] = targets;
  const nearCenter = Math.max(24, card.width * 0.15);
  const targetX =
    Math.abs(centerX(main) - cardX) >= nearCenter || !rest.length
      ? centerX(main)
      : rest.reduce((sum, rect) => sum + centerX(rect), 0) / rest.length;
  const flip = Math.abs(targetX - cardX) < nearCenter ? sprite.flip : targetX > cardX;
  const above = targets.some((rect) => rect.top + rect.height <= card.top + 8);
  return { pose: above ? "point-up" : "point-middle", flip };
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
}

function spotlightRectsMatch(previous: readonly SpotlightRect[], next: readonly SpotlightRect[]): boolean {
  return (
    previous.length === next.length &&
    previous.every((rect, index) => {
      const candidate = next[index];
      return (
        candidate?.target === rect.target &&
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

/**
 * The top of the sidebar page's bottom bar (Settings, Docs, All tabs) on phones and upright tablets, or the window's
 * bottom when it isn't showing: the Library step talks about that bar, so its card stays above it (QC panel 5, p1-15).
 */
function getBottomBarTop(): number {
  const viewportHeight = getViewportHeight();
  if (typeof document === "undefined") return viewportHeight;
  const dock = document.querySelector<HTMLElement>(".ovm-sidepage__dock");
  const rect = dock?.getBoundingClientRect();
  return rect && rect.height > 0 && rect.top < viewportHeight ? rect.top : viewportHeight;
}

function getTopbarBottom(): number {
  if (typeof document === "undefined") return TOPBAR_FALLBACK_HEIGHT;
  const topbar = document.querySelector<HTMLElement>('[data-component="TopBar"]');
  return Math.max(TOPBAR_FALLBACK_HEIGHT, topbar?.getBoundingClientRect().bottom ?? TOPBAR_FALLBACK_HEIGHT);
}

export function getTutorialTopOffset(): number {
  return getTopbarBottom() + TUTORIAL_TOP_GAP;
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

function isChatModeTourTarget(target: string | null): boolean {
  return target?.startsWith("chat-mode-") ?? false;
}

/** The padded highlight box, kept inside the window so its outline is never cut off at an edge. */
function clampSpotlightToViewport(rect: Rect, pad = PAD): Rect {
  const vw = getViewportWidth();
  const vh = getViewportHeight();
  const top = Math.max(1, rect.top - pad);
  const left = Math.max(1, rect.left - pad);
  const right = Math.min(vw - 1, rect.left + rect.width + pad);
  const bottom = Math.min(vh - 1, rect.top + rect.height + pad);
  return { top, left, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

// Tooltip position

function computeTooltipStyle(rect: Rect, step: TourStep): React.CSSProperties {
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

  if (isPanelTourTarget(step.target) && !step.besideTarget) {
    const top = Math.max(topOffset, rect.top + rect.height + GAP);
    const left = clampNumber(rect.left + rect.width - TOOLTIP_W, VIEWPORT_MARGIN, vw - TOOLTIP_W - VIEWPORT_MARGIN);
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

  if (isTopbarTourTarget(step.target) && !step.besideTarget) {
    const top = topOffset;
    const left = clampNumber(rect.left + rect.width + GAP, VIEWPORT_MARGIN, vw - TOOLTIP_W - VIEWPORT_MARGIN);
    return {
      position: "fixed",
      top,
      left,
      width: TOOLTIP_W,
      maxHeight: `${availableViewportHeight}px`,
      overflowY: "auto",
      overflowX: "hidden",
      overscrollBehavior: "contain",
    };
  }

  if (isChatModeTourTarget(step.target) && !step.besideTarget) {
    const top = Math.max(topOffset, rect.top);
    const left = clampNumber(rect.left + rect.width + GAP, VIEWPORT_MARGIN, vw - TOOLTIP_W - VIEWPORT_MARGIN);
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

  // A target that fills most of the screen (a tablet's Library or Chats page, held upright) leaves no side to sit
  // beside: the card sits at the bottom, as tall as its text needs, instead of a squeezed box that cut it off (TB-8).
  if (rect.height > vh * 0.6 && rect.width > vw * 0.6) {
    return {
      position: "fixed",
      bottom: vh - getBottomBarTop() + VIEWPORT_MARGIN,
      left: (vw - TOOLTIP_W) / 2,
      width: TOOLTIP_W,
      maxHeight: `${Math.round(availableViewportHeight * 0.75)}px`,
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
  stepCount,
  currentStep,
  isLast,
  onNext,
  onBack,
  onSkip,
  pickerSlot,
  device,
  sprite: spriteOverride,
  hideSprite = false,
  connected = false,
  moreBelow = false,
}: {
  /** A connection exists: steps with a connected body drop their "add a connection" nudge */
  connected?: boolean;
  /** The card's text runs past its bottom: a fade over the buttons' top edge says it scrolls (QC panel 8, V-15) */
  moreBelow?: boolean;
  /** Phones, when the card sits beside what it explains: no sprite, so the card stays off the named rows */
  hideSprite?: boolean;
  device: WalkthroughDevice;
  /** The step's sprite turned toward its target (see aimSprite) */
  sprite?: TourStep["sprite"];
  step: number;
  stepCount: number;
  currentStep: TourStep;
  isLast: boolean;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
  /** Extra interactive content rendered between the body and the progress dots */
  pickerSlot?: React.ReactNode;
}) {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const { poses } = useMariAppearancePack();
  // UX-06: the phone shell (landscape too) has no search field to point at; the same step tells the user about the pull-down.
  const mobileShell = useMatchMedia(useMobileShellMediaQuery());
  // A phone without a keyboard has no shortcut to mention (QC panel 4 #41).
  const hasKeyboard = useHasKeyboard();
  const bodyKey =
    currentStep.tabletBodyKey && device === "tablet"
      ? currentStep.tabletBodyKey
      : currentStep.touchBodyKey && device !== "desktop"
        ? currentStep.touchBodyKey
        : currentStep.phoneBodyKey && mobileShell
          ? currentStep.phoneKeyboardBodyKey && hasKeyboard
            ? currentStep.phoneKeyboardBodyKey
            : currentStep.phoneBodyKey
          : currentStep.touchWideBodyKey && device !== "desktop"
            ? currentStep.touchWideBodyKey
            : currentStep.bodyKey;
  // Already connected: the same text without "Next step: add a connection" (QC panel 8, V-08).
  const shownBodyKey =
    connected && bodyKey === currentStep.bodyKey && currentStep.connectedBodyKey
      ? currentStep.connectedBodyKey
      : connected && bodyKey === currentStep.phoneBodyKey && currentStep.connectedPhoneBodyKey
        ? currentStep.connectedPhoneBodyKey
        : bodyKey;
  const localizedBody = shownBodyKey
    ? localizeUi(shownBodyKey, { mod: formatShortcutKey("Mod") })
    : localize(currentStep.body ?? "");
  const localizedTitle = resolveTourStepTitle(currentStep, localizeUi, localize);
  const sprite = hideSprite ? undefined : (spriteOverride ?? currentStep.sprite);
  const closeLabel = localizeUi("onboarding.actions.closeTour");
  return (
    <>
      {sprite && (
        <div className="mb-2 flex justify-center">
          <img
            src={poses[sprite.pose]}
            // Decoded ahead by the tour (see spritesReady), so draw it in the same frame as the card.
            decoding="sync"
            alt={localizeUi("ui.onboarding.tourcardcontent.professorMari")}
            className="h-32 max-h-[15vh] w-auto object-contain drop-shadow-lg [image-rendering:pixelated]"
            style={sprite.flip ? { transform: "scaleX(-1)" } : undefined}
            draggable={false}
          />
        </div>
      )}

      {/* Header */}
      <div className="mb-3">
        <h3 className="pr-8 text-sm font-semibold text-[var(--marinara-chat-chrome-panel-title)] rtl:pl-8 rtl:pr-0">
          {localizedTitle}
        </h3>
      </div>

      <p className="mb-4 break-words text-xs leading-relaxed text-[var(--marinara-chat-chrome-panel-muted)]">
        {localizedBody.split("\n").map((line, i, arr) => (
          // Lists (one point per line) get a little air between points so they scan.
          <span key={i} className={arr.length > 2 && i > 0 ? "mt-1.5 block" : undefined}>
            {line.split(/(\*\*[^*]+\*\*)/).map((part, j) =>
              part.startsWith("**") && part.endsWith("**") ? (
                <strong key={j} className="font-semibold text-[var(--marinara-chat-chrome-panel-text)]">
                  {part.slice(2, -2)}
                </strong>
              ) : (
                <span key={j}>{part}</span>
              ),
            )}
            {arr.length <= 2 && i < arr.length - 1 && <br />}
          </span>
        ))}
      </p>

      {pickerSlot}

      {/* Progress and buttons stay pinned to the card's bottom: on a short phone a long step scrolls
          under them instead of pushing Next off the screen. Rounded like the card, so its corners never show
          square past the card's (QC panel 8, V-97). */}
      <div className="sticky -bottom-5 -mx-5 -mb-5 rounded-b-2xl bg-[var(--marinara-chat-chrome-panel-bg)] px-5 pb-5 pt-2">
        {moreBelow ? (
          <div
            aria-hidden="true"
            data-component="OnboardingTutorial.MoreBelow"
            className="pointer-events-none absolute inset-x-0 -top-8 h-8 bg-gradient-to-t from-[var(--marinara-chat-chrome-panel-bg)] to-transparent"
          />
        ) : null}
        {/* Progress dots */}
        <div className="mb-3 flex items-center justify-center gap-1.5" data-component="OnboardingTutorial.Progress">
          <span className="mr-1.5 text-[0.6875rem] tabular-nums text-[var(--marinara-chat-chrome-panel-muted)]">
            {localizeUi("onboarding.stepCount", { step: step + 1, total: stepCount })}
          </span>
          {Array.from({ length: stepCount }, (_, i) => (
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

        {/* Buttons */}
        <div className="flex items-center justify-between">
          {/* The last step has one way to finish, Get started (and the X, which does the same): a Close beside it
              behaved differently with no hint (QC panel 8, V-09). */}
          {isLast ? (
            <span />
          ) : (
            <button type="button" onClick={onSkip} className={TUTORIAL_SECONDARY_BUTTON_CLASS}>
              {localizeUi("onboarding.actions.skip")}
            </button>
          )}
          <div className="flex items-center gap-2">
            {step > 0 && (
              <button type="button" onClick={onBack} className={TUTORIAL_SECONDARY_BUTTON_CLASS}>
                {localizeUi("onboarding.actions.back")}
              </button>
            )}
            <button type="button" data-tour-primary="" onClick={onNext} className={TUTORIAL_PRIMARY_BUTTON_CLASS}>
              {localizeUi(isLast ? "onboarding.actions.getStarted" : "onboarding.actions.next")}
              {!isLast && <ChevronRight size="0.75rem" />}
            </button>
          </div>
        </div>
      </div>
      {/* A visible way out on every step, as on the other cards: Skip's, and on the last step Get started's (it keeps
          the language picked). Last in the focus order, after Next (QC panel 8, V-16); drawn in the top corner. */}
      <button
        type="button"
        onClick={isLast ? onNext : onSkip}
        aria-label={closeLabel}
        title={closeLabel}
        data-component="OnboardingTutorial.Close"
        className="absolute right-2 top-2 z-[1] flex h-9 w-9 items-center justify-center rounded-lg text-[var(--marinara-chat-chrome-panel-muted)] transition-colors hover:bg-[var(--marinara-chat-chrome-highlight-bg)] hover:text-[var(--marinara-chat-chrome-panel-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)] rtl:left-2 rtl:right-auto"
      >
        <X size="1rem" aria-hidden="true" />
      </button>
    </>
  );
}

// Main component

export function OnboardingTutorial() {
  const hasCompleted = useUIStore((s) => s.hasCompletedOnboarding);
  const deviceTourDue = useDeviceWalkthroughDue();
  const device = useWalkthroughDevice();
  const deviceTourShowing = useDeviceTourSlot(hasCompleted && deviceTourDue);
  // Whether the tour was seen is a synced setting: a fresh browser on a lived-in install reads "not seen" until the
  // server's settings arrive, and showed the welcome tour over Home meanwhile (QC panel 7, p2-27). Wait for them.
  const settingsSyncReady = useUIStore((s) => s.settingsSyncReady);
  // The tour goes to Home and closes open editors, so it doesn't start while one holds unsaved changes.
  const editorDirty = useUIStore((s) => s.editorDirty);
  if (!hasCompleted)
    return settingsSyncReady && !editorDirty ? <OnboardingTutorialInner kind="full" device={device} /> : null;
  if (deviceTourShowing) return <OnboardingTutorialInner key={device} kind="device" device={device} />;
  return null;
}

/**
 * A device's walkthrough becomes due the first time Marinara opens on that kind of device, often while something is
 * open: on a first tablet visit it came up over an open Chat settings sheet. It waits until nothing covers the chat
 * (no sheet, page, window, menu or other tip), then takes the one first-run slot, so no tip opens over it either.
 * Once it shows it stays until finished or skipped, even while its own steps open panels.
 */
function useDeviceTourSlot(due: boolean): boolean {
  const covered = useChatCovered();
  const [showing, setShowing] = useState(false);
  const steppedAside = useDeviceTourPutOff((state) => state.putOff);
  // A new walkthrough (first visit or Replay) starts not yet engaged.
  useEffect(() => {
    deviceTourEngaged = false;
  }, []);
  useEffect(() => {
    if (!due) {
      // Seen, or not this device's turn: a later Replay starts fresh.
      setShowing(false);
      deviceTourEngaged = false;
      return;
    }
    if (showing || covered || steppedAside) return;
    const tryStart = () => {
      if (!claimFirstRunSlot("device-tour")) return false;
      setShowing(true);
      return true;
    };
    if (tryStart()) return;
    // A menu or another tip is open: look again shortly.
    const timer = window.setInterval(() => {
      if (tryStart()) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [covered, due, showing, steppedAside]);
  useEffect(() => {
    if (!showing) return;
    return () => releaseFirstRunSlot("device-tour");
  }, [showing]);
  // Not started yet and something else opens over the chat: it steps aside and comes back when that closes.
  useEffect(() => {
    if (showing && covered && !deviceTourEngaged) setShowing(false);
  }, [covered, showing]);
  // Not started yet and you tap past it (to open a chat, say): it waits for the next time Marinara opens on this
  // device (or Settings > Replay) instead of floating over whatever you went to.
  useEffect(() => {
    if (!showing) return;
    const onPointerDown = (event: PointerEvent) => {
      if (deviceTourEngaged) return;
      if (event.target instanceof Element && event.target.closest('[data-component="OnboardingTutorial.Card"]')) return;
      useDeviceTourPutOff.setState({ putOff: true });
      setShowing(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [showing]);
  return due && showing;
}

/** Next was pressed on the device walkthrough. */
let deviceTourEngaged = false;

function OnboardingTutorialInner({ kind, device }: { kind: TourKind; device: WalkthroughDevice }) {
  const setCompleted = useUIStore((s) => s.setHasCompletedOnboarding);
  const openRightPanel = useUIStore((s) => s.openRightPanel);
  const closeRightPanel = useUIStore((s) => s.closeRightPanel);
  const closeAllDetails = useUIStore((s) => s.closeAllDetails);
  const tourSettingsTabRef = useRef<ReturnType<typeof useOverhaulStore.getState>["settingsTab"] | null>(null);
  const setSettingsTab = useUIStore((s) => s.setSettingsTab);
  const setSidebarOpen = useUIStore((s) => s.setSidebarOpen);
  const requestChatModeShortcut = useUIStore((s) => s.requestChatModeShortcut);
  const setActiveChatId = useChatStore((s) => s.setActiveChatId);
  const uiLanguage = useUIStore((s) => s.language);
  const trackAchievement = useTrackAchievement();
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const modal = useUIStore((s) => s.modal);

  const [step, setStep] = useState(0);
  // Where the person was when the tour started: Skip puts them back there instead of on the step's page (p9-17).
  const startViewRef = useRef<{
    libraryPage: LibrarySection | null;
    sidePane: OverhaulSidePane;
    chatId: string | null;
    rightPanel: Panel | null;
    sidebarOpen: boolean;
  } | null>(null);
  if (startViewRef.current === null) {
    const ui = useUIStore.getState();
    const overhaul = useOverhaulStore.getState();
    // A replay from Settings went Home to start: it ends back on Settings (QC panel 8, V-63).
    const returnView = readTourStartView();
    startViewRef.current = {
      libraryPage: returnView ? returnView.libraryPage : overhaul.libraryPage,
      sidePane: returnView ? returnView.sidePane : overhaul.sidePane,
      chatId: useChatStore.getState().activeChatId,
      rightPanel: ui.rightPanelOpen ? ui.rightPanel : null,
      sidebarOpen: ui.sidebarOpen,
    };
  }
  const [spotlightRects, setSpotlightRects] = useState<SpotlightRect[]>([]);
  // Opening a chat or Search (a shortcut, a link, Back) pauses the tour; it comes back where it was once you are on
  // Home again, instead of floating over the chat (QC panel 4 #41). A chat already open when it started doesn't count.
  const activeChatId = useChatStore((s) => s.activeChatId);
  const omnibarOpen = useUIStore((s) => s.omnibarOpen);
  const startChatRef = useRef(activeChatId);
  useEffect(() => {
    if (activeChatId === null) startChatRef.current = null;
  }, [activeChatId]);
  const paused = omnibarOpen || (activeChatId !== null && activeChatId !== startChatRef.current);
  const [isMobileViewport, setIsMobileViewport] = useState(() => getViewportWidth() < MOBILE_BREAKPOINT);
  const rafRef = useRef<number>(0);
  const cardRef = useRef<HTMLDivElement>(null);

  // The new layout gets its own tour; the classic layout keeps the original one.
  const overhaulEnabled = useOverhaulStore((s) => s.enabled);
  // Settings › Replay on a computer: the computer cards only (the welcome tour already showed the places).
  const [replay] = useState(() => kind === "device" && isDeviceWalkthroughReplay());
  const steps = useMemo(
    () => (kind === "device" ? deviceTourSteps(device, replay) : overhaulEnabled ? overhaulTourSteps(device) : STEPS),
    [device, kind, overhaulEnabled, replay],
  );
  const connected = (useConnections().data?.length ?? 0) > 0;
  const currentStep = steps[Math.min(step, steps.length - 1)];

  // Every pose the tour uses is fetched and decoded up front, and the card waits (at most 0.5 s) for the
  // first one: a pose that loaded on its step left the card without Mari for a few frames, then grew
  // it (Nov 14 phone clip), and each later step swapped in a blank picture on tablets.
  const { poses } = useMariAppearancePack();
  const [spritesReady, setSpritesReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const urls = [...new Set(steps.flatMap((candidate) => (candidate.sprite ? [poses[candidate.sprite.pose]] : [])))];
    const decoded = urls.map((url) => {
      const image = new Image();
      image.src = url;
      return image.decode().catch(() => undefined);
    });
    const ready = () => {
      if (!cancelled) setSpritesReady(true);
    };
    const timer = window.setTimeout(ready, 500);
    void (decoded[0] ?? Promise.resolve()).then(ready);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [poses, steps]);
  const isLast = step >= steps.length - 1;
  const targetRect = spotlightRects.find((rect) => rect.target === currentStep.target) ?? null;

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

  useDialogFocusScope(!modal, cardRef, undefined, undefined, TOUR_POPOVER_SELECTOR);

  /**
   * Commit the picked docs language when the tour completes via "Get Started".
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
    // after "Get Started", and v5 drops mutate() callbacks on unmount — these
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
    const updateViewportMode = () => setIsMobileViewport(getViewportWidth() < MOBILE_BREAKPOINT);
    updateViewportMode();
    window.addEventListener("resize", updateViewportMode);
    return () => window.removeEventListener("resize", updateViewportMode);
  }, []);

  // Side-effects when step changes
  useEffect(() => {
    if (currentStep.openHome) {
      // New layout: also leave any Library page or Docs tab, as the top bar's Home button does.
      const overhaul = useOverhaulStore.getState();
      if (overhaul.enabled) {
        overhaul.leaveDocs();
        overhaul.setLibraryPage(null);
      }
      closeAllDetails();
      setActiveChatId(null);
      closeRightPanel();
      setSidebarOpen(false);
      useOverhaulStore.getState().setMobileSidePageOpen(false);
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

    if (currentStep.phoneLibraryPage) {
      const overhaul = useOverhaulStore.getState();
      if (overhaul.enabled && !overhaul.desktop) {
        setSidebarOpen(false);
        closeRightPanel();
        overhaul.setSidePane("library");
        overhaul.setMobileSidePageOpen(true);
        return;
      }
    }

    if (currentStep.openPanel) {
      setSidebarOpen(false);
      // New layout: the right sidebar shows its Library view for these steps (phones: the page closes, the
      // section's own page shows).
      useOverhaulStore.getState().setSidePane("library");
      useOverhaulStore.getState().setMobileSidePageOpen(false);
      if (currentStep.overhaulSettingsTab) {
        // Remember the tab the user had, so finishing the tour doesn't leave Settings on the tour's tab.
        tourSettingsTabRef.current ??= useOverhaulStore.getState().settingsTab;
        useOverhaulStore.getState().setSettingsTab(currentStep.overhaulSettingsTab);
      }
      openRightPanel(currentStep.openPanel);
      // New layout: the section's page opens in the main area too, as the step says (Characters, Connections,
      // Agents, Settings on Data); the classic panel alone left Home on screen (NB-6, AU-11).
      if (useOverhaulStore.getState().enabled) openLibrarySection(currentStep.openPanel);
      if (
        currentStep.phoneSettingsSection &&
        useOverhaulStore.getState().enabled &&
        !useOverhaulStore.getState().desktop
      )
        useUIStore.getState().setSettingsTargetSectionId(currentStep.phoneSettingsSection);
      const section = currentStep.settingsSection;
      if (section && useOverhaulStore.getState().enabled) {
        useUIStore.getState().setSettingsTargetSectionId(section);
        // The page renders its sections over a few frames, and a jump made before they are there landed on the
        // page's end (Backup & restore) with the named block off screen (QC panel 8, V-14): bring it into view.
        const timers = [250, 700].map((delay) =>
          window.setTimeout(() => {
            document
              .getElementById(`settings-section-${section}`)
              ?.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior });
          }, delay),
        );
        return () => timers.forEach((timer) => window.clearTimeout(timer));
      }
      if (currentStep.settingsTab) {
        setSettingsTab(currentStep.settingsTab);
      }
    }
  }, [
    closeAllDetails,
    closeRightPanel,
    currentStep,
    openRightPanel,
    requestChatModeShortcut,
    setActiveChatId,
    setSettingsTab,
    setSidebarOpen,
  ]);

  // Fullscreen hides the top bar until the pointer reaches the top edge; the tour points into it, so it stays
  // in view while the tour shows (NB-7, AU-12).
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-ov-topbar-pinned", "");
    return () => root.removeAttribute("data-ov-topbar-pinned");
  }, []);

  // Track the target element position (handles resize/scroll)
  const lastSpotlightRectsRef = useRef<SpotlightRect[]>([]);
  const missingSinceRef = useRef<number | null>(null);
  const updateRect = useCallback(() => {
    if (!currentStep?.target) {
      if (lastSpotlightRectsRef.current.length > 0) {
        lastSpotlightRectsRef.current = [];
        setSpotlightRects([]);
      }
      return;
    }
    // Each target once: a step can name the same control as a highlight and a phone focus row (the Chats step
    // names sidebar-toggle twice), and a repeated target gave two rings with one React key, which outlived the step.
    let nextRects = [
      ...new Set([
        currentStep.target,
        ...(currentStep.highlightTargets ?? []),
        ...(isMobileViewport ? (currentStep.phoneFocusTargets ?? []) : []),
      ]),
    ]
      .map(getTargetRect)
      .filter((rect): rect is SpotlightRect => rect !== null);
    // A second ring on top of the main one doubled its outline (QC panel 8, V-97): an extra highlight that overlaps
    // the main target is left out. Phone focus rows sit inside a page-sized target on purpose and stay.
    const main = nextRects.find((rect) => rect.target === currentStep.target);
    if (main) {
      const extras = new Set(currentStep.highlightTargets ?? []);
      nextRects = nextRects.filter((rect) => rect === main || !extras.has(rect.target) || !rectsOverlap(rect, main));
    }
    // A step that opens a page first finds its control a few frames later. Keep the last highlight (and
    // the dimming around it) meanwhile, so the screen doesn't flash undimmed between steps; give up
    // after 400 ms.
    if (nextRects.length === 0 && lastSpotlightRectsRef.current.length > 0) {
      const now = performance.now();
      missingSinceRef.current ??= now;
      if (now - missingSinceRef.current < 400) nextRects = lastSpotlightRectsRef.current;
    } else if (nextRects.length > 0) missingSinceRef.current = null;
    if (!spotlightRectsMatch(lastSpotlightRectsRef.current, nextRects)) {
      lastSpotlightRectsRef.current = nextRects;
      setSpotlightRects(nextRects);
    }
    rafRef.current = requestAnimationFrame(updateRect);
  }, [currentStep?.highlightTargets, currentStep?.phoneFocusTargets, currentStep?.target, isMobileViewport]);

  useEffect(() => {
    updateRect();
    return () => cancelAnimationFrame(rafRef.current);
  }, [updateRect]);

  // Skip (and Escape) end the tour without its achievement, and answer the "New to AI chat?" offer: it never
  // follows the tour. The tour and the AI basics stay in Things to try.
  const finish = useCallback(
    (skipped: boolean, teachBasics = false) => {
      // Phones and tablets: a step may have slid the sidebar page open; the tour leaves the screen clear.
      useOverhaulStore.getState().setMobileSidePageOpen(false);
      if (tourSettingsTabRef.current) {
        useOverhaulStore.getState().setSettingsTab(tourSettingsTabRef.current);
        tourSettingsTabRef.current = null;
      }
      if (kind === "device") endDeviceWalkthroughReplay();
      clearTourStartView();
      // Skip and Get started both put you back where the tour started (a replay from Settings ends on Settings), with
      // the sidebar as it was (QC panel 8, V-63, p5-26).
      const start = startViewRef.current;
      if (start) {
        const overhaul = useOverhaulStore.getState();
        if (overhaul.enabled) {
          overhaul.setSidePane(start.sidePane);
          overhaul.setLibraryPage(start.libraryPage);
        }
        if (start.rightPanel) openRightPanel(start.rightPanel);
        else closeRightPanel();
        if (start.chatId !== useChatStore.getState().activeChatId) setActiveChatId(start.chatId);
        useUIStore.getState().setSidebarOpen(start.sidebarOpen);
      }
      // A new user has just met this release in the tour, so What's New must not open right after it.
      rememberAnnouncementWasShown();
      // Either tour shows where things live on this kind of device, so its own walkthrough is done too.
      if (useOverhaulStore.getState().enabled) useUIStore.getState().markWalkthroughDeviceSeen(device);
      // One onboarding prompt at most: the "New to AI chat?" window never follows a tour in the same session
      // (QC panel 6, p4-14: it opened right after Skip on the device walkthrough).
      holdAiBasicsOfferThisSession();
      if (kind === "device") return;
      // The last card offers the introduction to AI roleplay itself, so its question never follows the tour.
      declineIntroductionQuestion();
      setCompleted(true);
      if (skipped) {
        // Skipping the tour answers the offer too, so it doesn't come back after a reload (QC panel 6, p2-15/p5-02).
        // The AI basics stay in Home's Things to try.
        answerAiBasicsOffer("skipped");
        useUIStore.setState({ aiBasicsOfferAnswered: true });
        return;
      }
      // The tour's last card already offered the AI basics, so the "New to AI chat?" window does not open
      // right after it as a second layer (QC panel Dec 1, #6). The basics stay in Home's Things to try.
      answerAiBasicsOffer(teachBasics ? "taught" : "skipped");
      useUIStore.setState({ aiBasicsOfferAnswered: true });
      trackAchievement.mutate("tutorial_completed");
      if (teachBasics) startGuideQuest(AI_BASICS_QUESTS[0]!.id);
    },
    [closeRightPanel, device, kind, openRightPanel, setActiveChatId, setCompleted, trackAchievement],
  );
  const skip = useCallback(() => finish(true), [finish]);

  // "Get Started" on the final step commits the docs-language pick; Skip never does.
  const next = useCallback(() => {
    // From the first Next on, the walkthrough is yours: its steps open panels, and it no longer steps aside.
    if (kind === "device") deviceTourEngaged = true;
    if (isLast) {
      commitDocsLanguage();
      finish(false);
    } else {
      setStep((s) => s + 1);
    }
  }, [isLast, kind, commitDocsLanguage, finish]);
  const back = useCallback(() => setStep((s) => Math.max(0, s - 1)), []);
  const teachBasics = useCallback(() => {
    commitDocsLanguage();
    finish(false, true);
  }, [commitDocsLanguage, finish]);
  const playIntroduction = useCallback(() => {
    commitDocsLanguage();
    finish(false);
    startIntroduction();
  }, [commitDocsLanguage, finish]);

  // A step whose control isn't on screen yet (the sidebar is still switching views) keeps the card where
  // the last step put it for that moment, instead of centering it and then jumping beside the control
  // (tablet walkthrough jitter, Nov 15).
  const lastTooltipStyleRef = useRef<React.CSSProperties | null>(null);
  // Coming from a centered step there is no last place to hold, so the card waits unseen (at most
  // 0.6 s) for the control, then appears beside it, rather than showing centered and jumping.
  const [targetWaitOverStep, setTargetWaitOverStep] = useState(-1);
  useEffect(() => {
    const timer = window.setTimeout(() => setTargetWaitOverStep(step), 600);
    return () => window.clearTimeout(timer);
  }, [step]);
  const holdingForTarget =
    !isMobileViewport &&
    !currentStep.centerCard &&
    !!currentStep.target &&
    !targetRect &&
    !lastTooltipStyleRef.current &&
    targetWaitOverStep !== step;
  // Only for that moment: a control that stays gone (a tablet turned upright hides the top bar's Docs button) leaves
  // the card centred, not stuck where the old layout put it (QC panel 8, p12-14).
  const waitingForTarget =
    !isMobileViewport &&
    !currentStep.centerCard &&
    !!currentStep.target &&
    !targetRect &&
    !!lastTooltipStyleRef.current &&
    targetWaitOverStep !== step;
  // Phones: the card sat centred over the rows its text names (QC panel 4 #41). Beside-target steps now light those
  // rows (only the named ones when the target is a whole page) and the card takes the tallest free band, spriteless.
  const phoneLit = useMemo(() => {
    if (!isMobileViewport || !currentStep.besideTarget || currentStep.centerCard || !targetRect) return null;
    const viewportHeight = getViewportHeight();
    const focus = currentStep.phoneFocusTargets ?? [];
    const lit = isPageSizedTourTarget(targetRect.height, viewportHeight)
      ? spotlightRects.filter((rect) => focus.includes(rect.target))
      : spotlightRects.filter(
          (rect) => !focus.includes(rect.target) && !isPageSizedTourTarget(rect.height, viewportHeight),
        );
    return lit.length > 0 ? lit : null;
  }, [currentStep, isMobileViewport, spotlightRects, targetRect]);
  // The card's full height on this step (its text), measured after it shows: a band too short for it lets the card
  // grow (to 60% of the screen) rather than scroll its text in a slit (QC panel 6, p1-15).
  const [phoneCardNeed, setPhoneCardNeed] = useState({ step: -1, height: 0 });
  const phoneBandTop = getTopbarBottom() + 4;
  const phoneBandBottom = getBottomBarTop() - 8;
  const phoneBand = phoneLit
    ? fitPhoneTourCard(
        phoneTourCardBand(
          phoneLit.map((rect) => ({ top: rect.top, bottom: rect.top + rect.height })),
          phoneBandTop,
          phoneBandBottom,
        ),
        phoneCardNeed.step === step ? phoneCardNeed.height : 0,
        phoneBandTop,
        currentStep.phoneKeepBottomBar ? phoneBandBottom : getViewportHeight() - 12,
        getViewportHeight(),
      )
    : null;
  // A card shorter than its band sits at the band's foot, so the rows right under the lit ones (the first chats
  // under the mode switch) stay in view (QC panel 8, V-14).
  const phoneCardTop =
    phoneBand && phoneCardNeed.step === step && phoneCardNeed.height > 0 && phoneCardNeed.height < phoneBand.maxHeight
      ? phoneBand.top + phoneBand.maxHeight - phoneCardNeed.height
      : (phoneBand?.top ?? 0);
  useLayoutEffect(() => {
    if (!phoneLit) return;
    const height = cardRef.current?.scrollHeight ?? 0;
    if (height > 0 && (phoneCardNeed.step !== step || Math.abs(phoneCardNeed.height - height) > 1))
      setPhoneCardNeed({ step, height });
  });
  // Under about 12rem the text would scroll in a slit: stay centred, as before.
  const phonePlaced = phoneBand !== null && phoneBand.maxHeight >= 190;
  const isCentered =
    (isMobileViewport && !phonePlaced) ||
    currentStep.centerCard ||
    !currentStep.target ||
    (!targetRect && !waitingForTarget);
  const tooltipStyle: React.CSSProperties | null =
    phonePlaced && phoneBand
      ? {
          position: "fixed",
          top: phoneCardTop,
          left: 16,
          width: getViewportWidth() - 32,
          maxHeight: `${phoneBand.maxHeight}px`,
          overflowY: "auto",
          overflowX: "hidden",
          overscrollBehavior: "contain",
        }
      : targetRect
        ? computeTooltipStyle(targetRect, currentStep)
        : lastTooltipStyleRef.current;
  if (!isCentered && targetRect) lastTooltipStyleRef.current = tooltipStyle;
  if (isCentered) lastTooltipStyleRef.current = null;

  // A11Y4: the card takes focus (its Next button) on every step, Tab stays in it (the page behind is dimmed),
  // and Escape ends the tour from anywhere, as Skip does. A window opened above the tour keeps its own Escape.
  useOverlayFocus(cardRef, {
    active: !holdingForTarget && !paused,
    initialFocus: "[data-tour-primary]",
    focusKey: `${step}:${isCentered}`,
    onEscape: () => {
      if (useUIStore.getState().modal) return false;
      // The language list open on the last card takes Escape first (QC panel 8, V-50).
      if (cardRef.current?.querySelector('[aria-expanded="true"]')) return false;
      if (document.activeElement?.closest(TOUR_POPOVER_SELECTOR)) return false;
      skip();
    },
  });

  // Mari turns toward the highlighted control, wherever the card ended up beside (or, on a phone, below) it.
  const [cardBox, setCardBox] = useState<Rect | null>(null);
  const [cardOverflows, setCardOverflows] = useState(false);
  const [cardAtEnd, setCardAtEnd] = useState(true);
  const moreBelow = cardOverflows && !cardAtEnd;
  const onCardScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const card = event.currentTarget;
    setCardAtEnd(card.scrollTop + card.clientHeight >= card.scrollHeight - 2);
  };
  useEffect(() => {
    const measure = () => {
      const card = cardRef.current;
      const box = card?.getBoundingClientRect();
      setCardBox(box ? { top: box.top, left: box.left, width: box.width, height: box.height } : null);
      if (card) {
        setCardOverflows(card.scrollHeight > card.clientHeight + 1);
        setCardAtEnd(card.scrollTop + card.clientHeight >= card.scrollHeight - 2);
      }
    };
    const frame = requestAnimationFrame(measure);
    // A step can resize the card (more or fewer lines), so measure again once it has settled.
    const settled = window.setTimeout(measure, 350);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(settled);
    };
  }, [step, spotlightRects, isCentered]);
  const aimedSprite = aimSprite(currentStep.sprite, spotlightRects, cardBox);
  const centeredTopOffset = getTutorialTopOffset();
  const centeredCardMaxHeight = Math.max(0, getViewportHeight() - centeredTopOffset - 16);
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
      {kind === "full" && isLast ? (
        // The AI basics and the introduction to AI roleplay, inside the tour's last card instead of windows after it.
        <>
          <button type="button" onClick={teachBasics} className={TUTORIAL_DOCUMENTATION_BUTTON_CLASS}>
            <GraduationCap size="1rem" />
            {localizeUi("onboarding.aiBasics.button")}
          </button>
          {overhaulEnabled ? (
            <button type="button" onClick={playIntroduction} className={TUTORIAL_DOCUMENTATION_BUTTON_CLASS}>
              <MessageCircle size="1rem" />
              {localizeUi("onboarding.introduction.entry")}
            </button>
          ) : null}
        </>
      ) : null}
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

  // The tour is modal on every device: the page behind is dimmed on every step and can't be tapped or focused
  // (the card is on body, outside #root). A window opened from the tour (Docs) sits above it and stays usable.
  // The phone and tablet Library / Chats page its steps open is on body too: it goes inert with the page, and the
  // tour (data-top-layer) stays live above it. Before, the page made the tour inert, so taps on Next and Skip fell
  // through to the page under the card (QC panel 7, p6-01 / p10-01).
  const blocking = spritesReady && !paused && !modal;
  const layerRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const layer = layerRef.current;
    if (!blocking || !layer) return;
    // The language list the last card opens is portaled to body: it stays live (QC panel 8, V-50).
    return inertOutsideLive(layer, TOUR_POPOVER_SELECTOR);
  }, [blocking]);
  // Focus stays on the card: a step that opens a page (its heading takes focus) or anything else that grabs focus
  // behind the dimmed page hands it back to Next (QC panel 8, V-16).
  useEffect(() => {
    if (!blocking) return;
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target || layerRef.current?.contains(target) || target.closest(TOUR_POPOVER_SELECTOR)) return;
      if (useUIStore.getState().modal) return;
      cardRef.current?.querySelector<HTMLElement>("[data-tour-primary]")?.focus({ preventScroll: true });
    };
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, [blocking]);

  if (!spritesReady || paused) return null;

  const focusOnly = currentStep.phoneFocusTargets ?? [];
  const shownSpotlights =
    phonePlaced && phoneLit ? phoneLit : spotlightRects.filter((rect) => !focusOnly.includes(rect.target));
  const showSpotlights = !isMobileViewport || currentStep.besideTarget;
  // The dim layer: holes where the step's lit controls are (the main one; on a phone, every row it names).
  const holes =
    showSpotlights && currentStep.besideTarget
      ? (phonePlaced ? shownSpotlights : shownSpotlights.slice(0, 1)).map((rect) => clampSpotlightToViewport(rect, 3))
      : [];

  // On body, not inside the app shell: the phone's Chats page is a body-level sheet above the whole
  // shell, and the tour card has to sit above it (steps 2 and 3 open it).
  return createPortal(
    <div
      ref={layerRef}
      className="mari-chrome-token-scope pointer-events-none fixed inset-0 z-[9999]"
      data-component="OnboardingTutorial"
      data-top-layer={blocking ? "" : undefined}
    >
      <svg
        aria-hidden="true"
        data-component="OnboardingTutorial.Backdrop"
        className="pointer-events-auto fixed inset-0 h-full w-full"
      >
        <defs>
          <mask id="onboarding-tour-holes">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {holes.map((hole, index) => (
              <rect
                key={index}
                x={hole.left}
                y={hole.top}
                width={hole.width}
                height={hole.height}
                rx="12"
                fill="black"
              />
            ))}
          </mask>
        </defs>
        <rect x="0" y="0" width="100%" height="100%" fill="rgb(0 0 0 / 0.42)" mask="url(#onboarding-tour-holes)" />
      </svg>
      {/* Pulsing highlight rings around the current target elements */}
      {/* Phones too: the card sits centered there, but the control it talks about still lights up. */}
      {showSpotlights &&
        shownSpotlights.map((rect) => (
          <div
            key={rect.target}
            data-component="OnboardingTutorial.Spotlight"
            data-tour-target={rect.target}
            className={
              currentStep.besideTarget
                ? "pointer-events-none fixed rounded-xl"
                : "pointer-events-none fixed animate-pulse rounded-xl ring-2 ring-[var(--marinara-chat-chrome-focus-ring)]"
            }
            style={{
              // New-layout steps hug the control (a wide pad reached into neighbours and theme art).
              ...clampSpotlightToViewport(rect, currentStep.besideTarget ? 3 : PAD),
              // New-layout steps: a solid accent outline (the backdrop above dims the rest of the screen).
              ...(currentStep.besideTarget
                ? {
                    outline: "2px solid var(--primary)",
                    outlineOffset: -2,
                    boxShadow: "0 0 18px 2px color-mix(in srgb, var(--primary) 45%, transparent)",
                  }
                : {
                    boxShadow:
                      "0 0 16px 4px color-mix(in srgb, var(--marinara-chat-chrome-focus-ring) 40%, transparent)",
                  }),
            }}
          />
        ))}

      {/* Centered steps use a flex wrapper so Framer Motion transforms don't override CSS centering */}
      {isCentered ? (
        <div
          data-component="OnboardingTutorial.CenteredStage"
          className="pointer-events-none fixed inset-x-0 bottom-3 flex items-center justify-center px-3"
          style={{ top: centeredTopOffset }}
        >
          {/* One card for the whole tour: only its first appearance moves, and it never fades. Fading each
              step out and the next one in left the screen without a card (and the page under it undimmed)
              for half a second per step, and a fading first card let the page show through it (Nov 14). */}
          <motion.div
            // No entrance motion: the tour opens while the app is still busy starting up, and on an iPad the
            // little rise-and-grow stuttered (Nov 15: the walkthrough's first step jitters).
            initial={false}
            animate={{ y: 0, scale: 1 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className={cardOverflows ? `${TUTORIAL_CARD_CLASS} ${TUTORIAL_CARD_SCROLL_CLASS}` : TUTORIAL_CARD_CLASS}
            ref={cardRef}
            role="dialog"
            aria-modal="true"
            aria-label={dialogLabel}
            data-component="OnboardingTutorial.Card"
            onScroll={onCardScroll}
            style={{
              width: Math.min(380, getViewportWidth() - 32),
              maxHeight: centeredCardMaxHeight,
              visibility: holdingForTarget ? "hidden" : undefined,
            }}
          >
            <TourCardContent
              step={step}
              stepCount={steps.length}
              currentStep={currentStep}
              isLast={isLast}
              onNext={next}
              onBack={back}
              onSkip={skip}
              pickerSlot={pickerSlot}
              device={device}
              sprite={aimedSprite}
              connected={connected}
              moreBelow={moreBelow}
            />
          </motion.div>
        </div>
      ) : (
        <motion.div
          // No entrance motion: the tour opens while the app is still busy starting up, and on an iPad the
          // little rise-and-grow stuttered (Nov 15: the walkthrough's first step jitters).
          initial={false}
          animate={{ y: 0, scale: 1 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className={cardOverflows ? `${TUTORIAL_CARD_CLASS} ${TUTORIAL_CARD_SCROLL_CLASS}` : TUTORIAL_CARD_CLASS}
          ref={cardRef}
          role="dialog"
          aria-modal="true"
          aria-label={dialogLabel}
          data-component="OnboardingTutorial.Card"
          onScroll={onCardScroll}
          style={{
            ...tooltipStyle,
            // Between steps the card glides to its next place rather than jumping.
            transition: "top 0.2s ease, left 0.2s ease, right 0.2s ease, bottom 0.2s ease",
          }}
        >
          <TourCardContent
            step={step}
            stepCount={steps.length}
            currentStep={currentStep}
            isLast={isLast}
            onNext={next}
            onBack={back}
            onSkip={skip}
            pickerSlot={pickerSlot}
            device={device}
            sprite={aimedSprite}
            hideSprite={phonePlaced}
            connected={connected}
            moreBelow={moreBelow}
          />
        </motion.div>
      )}
    </div>,
    document.body,
  );
}
