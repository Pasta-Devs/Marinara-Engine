// ──────────────────────────────────────────────
// UI overhaul: Settings as one page with seven plain tabs
//
// Every real settings section is kept and placed in one of seven tabs; the
// sections themselves are the app's own components, so nothing loses
// behaviour. Chips under the tabs jump to a section; search covers all tabs.
// ──────────────────────────────────────────────
import { scrollBehavior } from "../../lib/reduced-motion";
import { isMarinaraAndroidShell } from "../../lib/android-bridge";
import { onRovingTabsKeyDown } from "../../hooks/roving-tabs";
import { useBackDismiss } from "../../hooks/use-back-dismiss";
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useWalkthroughDevice } from "../../lib/walkthroughs";
import { APP_VERSION, type SettingsSectionId } from "@marinara-engine/shared";
import { useThemes } from "../../hooks/use-themes";
import { useShallow } from "zustand/react/shallow";
import { useUIStore } from "../../stores/ui.store";
import { useMatchMedia } from "../../hooks/use-match-media";
import { useOverhaulMobile, useOverhaulStore, type OverhaulSettingsTab } from "../../stores/overhaul.store";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { useEngineTranslation } from "../../localization/use-engine-translation";
import { HelpTooltip } from "../ui/HelpTooltip";
import { cn } from "../../lib/utils";
import { focusJumpTarget, highlightJumpTarget } from "../../lib/jump-highlight";
import { preloadedLazy } from "../../lib/preloaded-lazy";
import { DelayedFallback } from "../ui/DelayedFallback";
import { openLibrarySection } from "./library-navigation";
import {
  OVERHAUL_SETTINGS_TABS,
  jumpLandsOnSection,
  overhaulSettingsSearchTabs,
  overhaulSettingsTabFor,
  overhaulSettingsTabsFor,
} from "./settings-tabs";
import { useHiddenSettings } from "../../hooks/use-source-mode";
import { canReportProblem } from "../../lib/problem-report";
import { useHasKeyboard } from "../../lib/hardware-keyboard";
import { SETTINGS_SEARCHABLE_CONTROLS, SETTINGS_SECTIONS } from "../../lib/settings-registry";
import { useMainAreaLevel } from "./ultrawide/main-area-level";
import { UwShowPanel, useUwPanelHidden } from "./ultrawide/UwPanel";
import { SETTINGS_PREVIEW_PAGE_KEY, SETTINGS_PREVIEW_TABS } from "./ultrawide/settings-home-layout";

export { OVERHAUL_SETTINGS_TABS };

// Ultrawide only: loaded the first time a wide main area shows it, so phones and tablets never fetch it.
const SettingsLivePreview = lazy(() =>
  import("./ultrawide/SettingsLivePreview").then((m) => ({ default: m.SettingsLivePreview })),
);

const OverhaulSettingsSections = preloadedLazy(() =>
  import("../panels/SettingsPanel").then((m) => m.OverhaulSettingsSections),
);
/** Settings' sections load with the Library pages while idle, so a Settings page never shows "Loading…". */
export function preloadOverhaulSettingsSections() {
  return OverhaulSettingsSections.preload();
}

const SECTION_LABELS: Partial<Record<SettingsSectionId, string>> = {};

function sectionLabel(id: SettingsSectionId) {
  return SECTION_LABELS[id] ?? SETTINGS_SECTIONS.find((section) => section.id === id)?.label ?? id;
}

/**
 * Scrolls the settings list (only the list, never the page around it) to a section and flashes
 * it, so you can see which block the chip meant.
 */
function scrollingAncestor(target: HTMLElement): HTMLElement | null {
  for (let el = target.parentElement; el; el = el.parentElement) {
    const overflow = getComputedStyle(el).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && el.scrollHeight > el.clientHeight + 1) return el;
    if (el.matches(".ov-settings")) break;
  }
  return target.closest<HTMLElement>(".ov-settings__scroll");
}

/** The box that scrolls the page: `.ov-settings__scroll` on a computer; on a tablet the page around it scrolls and
 *  it only grows with its content, so a place kept in it was lost on every tab change. */
function settingsPageScroller(scrollEl: HTMLElement): HTMLElement {
  const page = scrollEl.parentElement;
  if (page?.matches(".ov-settings") && /^(auto|scroll)$/u.test(getComputedStyle(page).overflowY)) return page;
  return scrollEl;
}

/** How far down the page the header ends, where the tab strip starts: the tablet page adds its own top padding. */
function headEnd(scrollEl: HTMLElement, head: HTMLElement | null): number {
  if (!head) return 0;
  const scroller = settingsPageScroller(scrollEl);
  return head.getBoundingClientRect().bottom - scroller.getBoundingClientRect().top + scroller.scrollTop;
}

/** How much of the top of a settings scroller stays covered while it scrolls: its sticky tab strip or page title. */
function pinnedHeight(scroller: HTMLElement): number {
  const tabs = scroller.querySelector<HTMLElement>(
    ":scope > .ov-settings__tabs, :scope > .ov-settings__scroll > .ov-settings__tabs",
  );
  if (tabs) return tabs.offsetHeight;
  // A phone section page (Settings search opens one) keeps its title bar stuck over the list's top.
  const head = scroller.querySelector<HTMLElement>(".ovm-drill-page__head");
  return head && head.offsetParent !== null && getComputedStyle(head).position === "sticky" ? head.offsetHeight : 0;
}

function scrollToSection(id: SettingsSectionId, attempt = 0, controlId?: string | null, focus = false) {
  window.requestAnimationFrame(() => {
    const target =
      (controlId ? document.getElementById(`settings-control-${controlId}`) : null) ??
      // Search and Professor Mari rows keep the anchors they had in the omnibar's settings view.
      (controlId ? document.getElementById(`omnibar-setting-${controlId}`) : null) ??
      document.getElementById(`settings-section-${id}`);
    // The nearest box that really scrolls: on phones `.ov-settings__scroll` grows with its content and the
    // page around it scrolls instead, so the jump went nowhere (keyboard QC round 2, PN17).
    const scroller = target ? scrollingAncestor(target) : null;
    if (!target || !scroller || target.offsetParent === null) {
      // The tab's sections load lazily; try again for a moment after a tab switch.
      if (attempt < 20) window.setTimeout(() => scrollToSection(id, attempt + 1, controlId, focus), 100);
      return;
    }
    // What stays pinned at the top of the list covers that much of it: land below it. That is the tab strip on a
    // computer or tablet (on a tablet the scroller is the page around `.ov-settings__scroll`), and a phone section
    // page's own title bar, which hid the row the first time a phone jumped to it.
    const pinned = pinnedHeight(scroller);
    // A setting near the top of its section lands with the section's title in view too, instead of the title sitting
    // under the tab strip (QC panel 6, p1-05); one further down lands on itself.
    const section = target.closest<HTMLElement>('[id^="settings-section-"]');
    // A setting that still shows whole with its section's title above it lands with that title in view too, so the
    // settings above it in the section are not hidden under the tab strip (QC panel 8, p1-11: Chat font size landed
    // with Display size and the title out of sight).
    const anchor = () => {
      if (!section || section === target) return target;
      const box = target.getBoundingClientRect();
      const below = box.top - section.getBoundingClientRect().top;
      return jumpLandsOnSection(below, box.height, scroller.clientHeight - pinned) ? section : target;
    };
    // Held to what the list can scroll: WebKit drops a smooth scroll asked to go past the end (TB-7 on an iPad).
    const targetTop = () =>
      Math.min(
        scroller.scrollHeight - scroller.clientHeight,
        Math.max(
          0,
          anchor().getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 8 - pinned,
        ),
      );
    scroller.scrollTo({ top: targetTop(), behavior: scrollBehavior() });
    highlightJumpTarget(target, scroller);
    // A setting picked by name (this page's search, Search, Professor Mari): the keyboard goes to it too. A section
    // picked by name takes the keyboard itself, so Tab carries on inside it: focus fell to the page's title when the
    // picked result went away (QC panel 7, p7-04).
    if (focus && controlId && target.id !== `settings-section-${id}`) focusJumpTarget(target);
    else if (focus) {
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    }
    followTargetWhileLoading(scroller, target, targetTop);
  });
}

/**
 * QC panel 3 p6-08: Settings search answers ↓ and Enter like Search does. ↓ from the box goes to the first result,
 * ↑ and ↓ move between results (↑ from the first one goes back to the box), Enter in the box picks the first result,
 * Esc goes back to the box.
 */
function onSettingsSearchKeyDown(event: KeyboardEvent<HTMLElement>) {
  const root = event.currentTarget;
  const input = root.querySelector<HTMLInputElement>("input");
  const results = Array.from(root.querySelectorAll<HTMLButtonElement>(".ov-settings__results > button"));
  const at = results.indexOf(event.target as HTMLButtonElement);
  if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
  if (event.key === "ArrowDown" && results.length) {
    event.preventDefault();
    results[Math.min(at + 1, results.length - 1)]?.focus();
  } else if (event.key === "ArrowUp" && at >= 0) {
    event.preventDefault();
    if (at === 0) input?.focus();
    else results[at - 1]?.focus();
  } else if (event.key === "Enter" && event.target === input && results.length) {
    event.preventDefault();
    results[0]!.click();
  } else if (event.key === "Escape" && at >= 0) {
    event.preventDefault();
    input?.focus();
  }
}

/**
 * TB-7: sections above the row are still loading when the jump starts (lazy sections, pictures, lists), and
 * each one that arrives pushes the row down; on a tablet it landed ~900 px off. For a short while, every time
 * the list's size changes the row is scrolled back into place, until you scroll yourself.
 */
function followTargetWhileLoading(scroller: HTMLElement, target: HTMLElement, targetTop: () => number) {
  if (typeof ResizeObserver === "undefined") return;
  let frame = 0;
  // The first call only reports the sizes things already have.
  let first = true;
  const settle = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!target.isConnected || Math.abs(scroller.scrollTop - targetTop()) <= 4) return;
      scroller.scrollTop = targetTop();
      // Moved after the flash may have played off screen: flash again where it is now seen (QC panel 6, p1-04).
      highlightJumpTarget(target, scroller);
    });
  };
  const observer = new ResizeObserver(() => {
    if (first) {
      first = false;
      return;
    }
    settle();
  });
  // The smooth scroll can also stop short with nothing resizing (WebKit, while the tab is still drawing),
  // so the row is checked once more after the scroll should have finished.
  // An iPad drew the rest of a long tab for over 3 s (QC panel 6, p1-04: the jump ended ~530px past the row).
  const late = [900, 2000, 3500].map((ms) => window.setTimeout(settle, ms));
  const stop = () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
    for (const id of late) window.clearTimeout(id);
    for (const type of ["wheel", "touchstart", "keydown", "pointerdown"] as const)
      scroller.removeEventListener(type, stop);
  };
  for (const child of Array.from(scroller.children)) observer.observe(child);
  observer.observe(target);
  for (const type of ["wheel", "touchstart", "keydown", "pointerdown"] as const)
    scroller.addEventListener(type, stop, { passive: true, once: true });
  const timer = window.setTimeout(stop, 5000);
}

/**
 * A setting picked somewhere else (omnibar, Professor Mari, a link): the navigation already chose
 * this page's tab; here the page goes to the section or row and flashes it, then forgets the request.
 */
function useSettingsJumpTarget(
  onJump: (sectionId: SettingsSectionId, controlId: string | null) => void,
  tabs: readonly (typeof OVERHAUL_SETTINGS_TABS)[number][] = OVERHAUL_SETTINGS_TABS,
) {
  const controlId = useUIStore((s) => s.settingsTargetControlId);
  const targetSectionId = useUIStore((s) => s.settingsTargetSectionId);
  const jump = useRef(onJump);
  jump.current = onJump;
  useEffect(() => {
    if (!controlId && !targetSectionId) return;
    const sectionId = (targetSectionId ??
      SETTINGS_SEARCHABLE_CONTROLS.find((control) => control.id === controlId)?.sectionId ??
      null) as SettingsSectionId | null;
    const ui = useUIStore.getState();
    ui.setSettingsTargetControlId(null);
    ui.setSettingsTargetSectionId(null);
    if (!sectionId) return;
    // The tab shown for it here (Touch gestures sit under General on a tablet without a keyboard).
    const tab = tabs.find((item) => item.sections.includes(sectionId))?.id ?? overhaulSettingsTabFor(sectionId);
    if (tab && useOverhaulStore.getState().settingsTab !== tab) useOverhaulStore.getState().setSettingsTab(tab);
    jump.current(sectionId, controlId);
  }, [controlId, targetSectionId, tabs]);
}

type Chip = { id: SettingsSectionId; label: string };

/**
 * The jump chips, read from what is on screen: one per top-level section (rows nested inside
 * another section don't get their own), labelled with the section's own title, in page order.
 */
function useSectionChips(container: HTMLElement | null, fallback: SettingsSectionId[]): Chip[] {
  const [chips, setChips] = useState<Chip[]>(() => fallback.map((id) => ({ id, label: sectionLabel(id) })));
  useEffect(() => {
    if (!container) return;
    const read = () => {
      const anchors = Array.from(container.querySelectorAll<HTMLElement>('[id^="settings-section-"]')).filter(
        (el) => el.offsetParent !== null && !el.parentElement?.closest('[id^="settings-section-"]'),
      );
      const next = anchors.map((el) => {
        const id = el.id.replace("settings-section-", "") as SettingsSectionId;
        const titleNode = el.querySelector(":scope > div:first-child .font-semibold")?.firstChild;
        const title = titleNode?.textContent?.trim();
        return { id, label: title || sectionLabel(id) };
      });
      setChips((current) =>
        current.length === next.length &&
        current.every((chip, i) => chip.id === next[i]!.id && chip.label === next[i]!.label)
          ? current
          : next,
      );
    };
    read();
    let frame = 0;
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(read);
    });
    observer.observe(container, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [container]);
  return chips;
}

/** Settings that live on another Library page now, still found by Settings search. */
const ELSEWHERE: { id: SettingsSectionId; page: "extensions"; label: string }[] = [
  { id: "personal-extensions", page: "extensions", label: "Extensions" },
];

export function OverhaulSettingsPage() {
  const mobile = useOverhaulMobile();
  return mobile ? <OverhaulSettingsMobile /> : <OverhaulSettingsDesktop />;
}

type SettingsSearchHit = {
  tab: (typeof OVERHAUL_SETTINGS_TABS)[number];
  id: SettingsSectionId;
  page?: "extensions";
  /** The setting that matched, when the search found a setting rather than its section. */
  control?: { id: string; label: string };
};

/**
 * Sections that match the search by their own name and words, or by one of their settings' names and words: a search
 * for "Theme overlays" found nothing, because only section names were searched (QC panel 1, M4).
 */
function useSettingsSearch(
  query: string,
  tabs: readonly (typeof OVERHAUL_SETTINGS_TABS)[number][] = OVERHAUL_SETTINGS_TABS,
): SettingsSearchHit[] {
  // What this window does not have (source mode is only in the desktop app's own) is not found either.
  const hiddenSettings = useHiddenSettings();
  return useMemo(() => {
    // Every word, in any order: "reduce motion" found nothing because the words were matched as one phrase
    // (QC panel Dec 1, p7-06).
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    const matches = (text: string) => {
      const haystack = text.toLowerCase();
      return words.every((word) => haystack.includes(word));
    };
    const matchesWholeWords = (text: string) => {
      const tokens = text.toLowerCase().split(/[^\p{L}\p{N}]+/u);
      return words.every((word) => tokens.includes(word));
    };
    const sectionMatches = (id: SettingsSectionId) => {
      const meta = SETTINGS_SECTIONS.find((section) => section.id === id);
      return matches(
        [sectionLabel(id), meta?.label, meta?.description, ...(meta?.aliases ?? [])].filter(Boolean).join(" "),
      );
    };
    const matchingControls = (id: SettingsSectionId) =>
      SETTINGS_SEARCHABLE_CONTROLS.filter(
        (control) =>
          control.sectionId === id &&
          !hiddenSettings.has(control.id) &&
          matches([control.label, control.description, ...control.aliases, ...(control.keywords ?? [])].join(" ")),
      );
    return overhaulSettingsSearchTabs(tabs)
      .flatMap((item) =>
        item.sections.flatMap((id): SettingsSearchHit[] => {
          if (hiddenSettings.has(id)) return [];
          // A setting's own name wins over its section's words, so the result names the setting asked for.
          const controls = matchingControls(id);
          // Whole words first, so "focused" finds "…is focused" before "…is unfocused".
          const control =
            controls.find((candidate) => matchesWholeWords(candidate.label)) ??
            controls.find((candidate) => matches(candidate.label)) ??
            controls[0];
          if (control && matches(control.label)) {
            return [{ tab: item, id, control: { id: control.id, label: control.label } }];
          }
          if (sectionMatches(id)) return [{ tab: item, id }];
          return control ? [{ tab: item, id, control: { id: control.id, label: control.label } }] : [];
        }),
      )
      .concat(
        ELSEWHERE.filter((item) => sectionMatches(item.id)).map((item) => ({
          tab: { id: item.page, label: item.label } as unknown as (typeof OVERHAUL_SETTINGS_TABS)[number],
          id: item.id,
          page: item.page,
        })),
      )
      .slice(0, 12);
  }, [query, tabs, hiddenSettings]);
}

/** Words for generation settings, which are set per chat and per connection, not in Settings. */
const GENERATION_WORDS =
  /\b(temp|temperature|sampl\w*|tokens?|max_tokens|stop|top ?[pk]|min ?p|penalt\w*|rep pen|context( size| length)?|response length)\b/i;

/** What a search says under its results: "No settings match." when there are none, and where generation settings
 *  live when the words were about those, with or without results ("temperature" alone finds the tracker's
 *  Temperature unit) (QC panel Dec 1, #9). */
function SettingsNoMatch({
  query,
  className,
  hasResults = false,
}: {
  query: string;
  className?: string;
  hasResults?: boolean;
}) {
  const localize = useLocalizedUiText();
  const generation = GENERATION_WORDS.test(query);
  if (hasResults && !generation) return null;
  return (
    <p className={className} role="status">
      {hasResults ? null : localize("No settings match.")}
      {generation ? (
        <>
          {hasResults ? null : " "}
          {localize(
            "Temperature, max tokens, stop sequences and other samplers are set in each preset under Presets \u203a Parameters, per chat in Chat settings \u203a Advanced parameters, and per connection in Connections.",
          )}
        </>
      ) : null}
    </p>
  );
}

/** Phones and tablets: a shorter line under each tab, and how the tab opens. */
const MOBILE_TABS: Partial<
  Record<OverhaulSettingsTab, { blurb: string; onePage?: boolean; inline?: SettingsSectionId[] }>
> = {
  general: { blurb: "Language, confirmations, notifications", onePage: true },
  chatting: { blurb: "Replies, message box, swipes, thinking" },
  appearance: { blurb: "Theme, fonts, colors and backgrounds" },
  conversation: { blurb: "How Conversation chats look", onePage: true },
  roleplay: { blurb: "Tracker panel, avatars, visual novel" },
  game: { blurb: "Game mode text, art and assets", onePage: true },
  media: { blurb: "Image and video generation", inline: ["overall-generations"] },
  data: { blurb: "Imports, backups, storage and deleting data" },
  advanced: { blurb: "Updates, server, requests and security" },
};

/** Sections whose risky buttons (deletes) only show after tapping Edit. Theme's one reset asks before it does
 * anything, so it shows at the page's end without an Edit that changed nothing else (QC panel 3, p9-23). */
const EDIT_SECTIONS = new Set<SettingsSectionId>(["danger-zone"]);

// The Android app (APK), not Chrome on Android: Layout's Android controls need the app's bridge, so in Chrome the
// section was an empty page (QC panel 2, #13).
const IS_ANDROID = isMarinaraAndroidShell();
/** Layout holds a computer-only setting and an Android-app-only one; elsewhere it would be empty. */
const HIDDEN_ON_DEVICE = new Set<SettingsSectionId>(IS_ANDROID ? [] : ["layout"]);

const VISUAL_THEME_LABELS: Record<string, string> = { default: "Marinara", sillytavern: "SillyTavern", stage: "Stage" };
const AVATAR_LABELS: Record<string, string> = {
  none: "None",
  circles: "Small circles",
  rectangles: "Small rectangles",
  panel: "Side panel",
  faded: "Faded",
};
const WIDGET_LABELS: Record<string, string> = { default: "Default", dottore: "Dottore", mari: "Mari" };

/** The current value shown in grey on a section's row, where one short value says it. */
function useSectionValues(): Partial<Record<SettingsSectionId, string>> {
  const s = useUIStore(
    useShallow((state) => ({
      visualTheme: state.visualTheme,
      theme: state.theme,
      fontFamily: state.fontFamily,
      fontSize: state.fontSize,
      chatFontColor: state.chatFontColor,
      weatherEffects: state.weatherEffects,
      chatBackground: state.chatBackground,
      chatWidgetPreset: state.chatWidgetPreset,
      trackerPanelEnabled: state.trackerPanelEnabled,
      roleplayAvatarStyle: state.roleplayAvatarStyle,
      roleplayDisplayStyle: state.roleplayDisplayStyle,
      enableStreaming: state.enableStreaming,
      enterToSendRP: state.enterToSendRP,
    })),
  );
  const localize = useLocalizedUiText();
  // The synced theme list, not the pre-sync local one (which always said None; theming panel).
  const { data: syncedThemes = [] } = useThemes();
  const customTheme = syncedThemes.find((item) => item.isActive);
  return {
    "app-style": `${VISUAL_THEME_LABELS[s.visualTheme] ?? s.visualTheme} · ${localize(s.theme === "light" ? "Light" : "Dark")}`,
    "text-scale": `${s.fontFamily ? s.fontFamily.split(",")[0]!.replace(/["']/g, "").trim() : localize("Default")} · ${s.fontSize} px`,
    "text-colors": localize(s.chatFontColor ? "Custom" : "Default"),
    "motion-backgrounds": localize(s.weatherEffects ? "Weather on" : "Weather off"),
    "chat-backgrounds": localize(s.chatBackground ? "Custom" : "None"),
    "chat-widgets": localize(WIDGET_LABELS[s.chatWidgetPreset] ?? s.chatWidgetPreset),
    "theme-library": customTheme?.name ?? localize("None"),
    "roleplay-tracker": localize(s.trackerPanelEnabled ? "On" : "Off"),
    "roleplay-avatars": localize(AVATAR_LABELS[s.roleplayAvatarStyle] ?? s.roleplayAvatarStyle),
    "visual-novel": localize(s.roleplayDisplayStyle === "visual-novel" ? "On" : "Off"),
    responses: localize(s.enableStreaming ? "Streaming" : "All at once"),
    "input-editing": localize(s.enterToSendRP ? "Enter sends" : "Enter adds a line"),
    updates: `v${APP_VERSION}`,
  };
}

/**
 * Phones: Settings is three levels of pages. The nine tabs are rows; a tab opens a list of its
 * sections (small tabs open as one page); a section opens a page of its settings. Search jumps
 * straight to a section's page. Back returns to where you were. From about 700px wide (iPad)
 * it is a split view instead: tabs on the left, the tab's sections on the right.
 */
function OverhaulSettingsMobile() {
  const tablet = useMatchMedia("(min-width: 700px)");
  return tablet ? <OverhaulSettingsDesktop tablet /> : <OverhaulSettingsPhone />;
}

function EditToggle({ editing, onToggle }: { editing: boolean; onToggle: () => void }) {
  const localize = useLocalizedUiText();
  return (
    <button type="button" className="ovm-settings__edit" aria-pressed={editing} onClick={onToggle}>
      {localize(editing ? "Done" : "Edit")}
    </button>
  );
}

function SettingsSearchField({ query, setQuery }: { query: string; setQuery: (value: string) => void }) {
  const localize = useLocalizedUiText();
  return (
    <div className="ov-settings__search">
      <label className="ov-search">
        <Search size={14} aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={localize("Search all settings")}
          aria-label={localize("Search all settings")}
        />
      </label>
    </div>
  );
}

/** Sections that are a phone page of their own, never added under another section's page. */
const SHORTCUT_PAGES = new Set<SettingsSectionId>(["keyboard-shortcuts", "touch-gestures"]);

function OverhaulSettingsPhone() {
  const localize = useLocalizedUiText();
  const { t } = useEngineTranslation();
  const hasKeyboard = useHasKeyboard();
  const tabId = useOverhaulStore((s) => s.settingsTab);
  const setTab = useOverhaulStore((s) => s.setSettingsTab);
  const [level, setLevel] = useState<"root" | "tab" | "section">("root");
  const [sectionId, setSectionId] = useState<SettingsSectionId | null>(null);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(false);
  const results = useSettingsSearch(query).filter((result) => !HIDDEN_ON_DEVICE.has(result.id));
  const values = useSectionValues();
  const tab = OVERHAUL_SETTINGS_TABS.find((item) => item.id === tabId) ?? OVERHAUL_SETTINGS_TABS[0]!;
  const mobileTab = MOBILE_TABS[tab.id] ?? { blurb: tab.blurb };
  const inline = mobileTab.inline ?? [];
  const rootRef = useRef<HTMLElement>(null);
  const scrolls = useRef<Record<string, number>>({});
  const restore = useRef<number | null>(null);
  // Section titles exactly as the sections print them, read from an off-screen copy of the tab.
  const [probeEl, setProbeEl] = useState<HTMLDivElement | null>(null);
  const chips = useSectionChips(probeEl, tab.sections).filter((chip) => !HIDDEN_ON_DEVICE.has(chip.id));
  const onePage = mobileTab.onePage || chips.length === 1;
  const rowChips = chips.filter((chip) => !inline.includes(chip.id));

  const go = (next: "root" | "tab" | "section", back = false) => {
    const el = rootRef.current;
    if (el && !back) scrolls.current[level] = el.scrollTop;
    restore.current = back ? (scrolls.current[next] ?? 0) : 0;
    setEditing(false);
    setLevel(next);
  };
  // Safari's back and the left-edge swipe go up one level, the same as the page's own ‹ button (QC Nov 21, MOB1).
  // The Touch gestures row opens its section straight from the list: back goes back to the list.
  const sectionFromRoot = useRef(false);
  const backFromSection = () => go(sectionFromRoot.current ? "root" : "tab", true);
  useBackDismiss(level !== "root", () => (level === "section" ? backFromSection() : go("root", true)));
  // Phone: a picked setting opens its section's page (a small tab is one page: open the tab there).
  useSettingsJumpTarget((target, controlId) => {
    const tabEntry = OVERHAUL_SETTINGS_TABS.find((item) => item.sections.includes(target));
    const small = tabEntry ? MOBILE_TABS[tabEntry.id]?.onePage : false;
    setQuery("");
    scrolls.current.tab = 0;
    // Touch gestures has its own row on the list, so its Back goes to the list (the Home card's "All gestures").
    sectionFromRoot.current = SHORTCUT_PAGES.has(target);
    setSectionId(target);
    go(small ? "tab" : "section");
    if (small) scrollToSectionIn(target, rootRef.current);
    else if (controlId) scrollToSection(target, 0, controlId, true);
  });
  useLayoutEffect(() => {
    if (restore.current === null) return;
    const top = restore.current;
    restore.current = null;
    rootRef.current?.scrollTo({ top });
  }, [level, sectionId, tab.id]);

  const row = (key: string, label: string, value: string | null | undefined, onClick: () => void) => (
    <button key={key} type="button" className="ovm-drill-row" onClick={onClick}>
      <span className="ovm-drill-row__title">{label}</span>
      {value ? <span className="ovm-drill-row__value">{value}</span> : null}
      <ChevronRight size={16} className="ovm-drill-row__chev" aria-hidden="true" />
    </button>
  );
  const head = (title: string, onBack: () => void, edit = false, help?: string) => (
    <div className="ovm-drill-page__head">
      <button type="button" className="ovm-drill-page__back" aria-label={localize("Back")} onClick={onBack}>
        <ChevronLeft size={26} aria-hidden="true" />
      </button>
      <h1 className="ovm-drill-page__title">{title}</h1>
      {edit ? (
        <EditToggle editing={editing} onToggle={() => setEditing((on) => !on)} />
      ) : help ? (
        <HelpTooltip
          text={help}
          topic={title}
          wide
          side="bottom"
          className="ovm-drill-page__help"
          buttonClassName="ovm-drill-page__help-button"
          size={20}
        />
      ) : (
        <span aria-hidden="true" />
      )}
    </div>
  );
  const sectionTitle = sectionId ? (chips.find((chip) => chip.id === sectionId)?.label ?? sectionLabel(sectionId)) : "";
  const loading = (
    <DelayedFallback>
      <p className="ov-gallery__note">{localize("Loading…")}</p>
    </DelayedFallback>
  );

  return (
    <section
      ref={rootRef}
      className="ov-settings ovm-settings"
      data-component="OverhaulSettingsPage"
      data-ovm-level={level}
      data-ovm-edit={editing ? "" : undefined}
      data-ovm-android={IS_ANDROID ? "" : undefined}
    >
      {level === "root" ? (
        <>
          <header className="ov-settings__head">
            <h1 data-mari-part="page-title">{localize("Settings")}</h1>
            <SettingsSearchField query={query} setQuery={setQuery} />
          </header>
          <div className="ovm-settings__rows">
            {query.trim()
              ? results.length
                ? [
                    ...results.map((result) =>
                      row(
                        `${result.tab.id}:${result.id}`,
                        localize(result.control?.label ?? sectionLabel(result.id)),
                        localize(result.control ? sectionLabel(result.id) : result.tab.label),
                        () => {
                          setQuery("");
                          if (result.page) {
                            openLibrarySection(result.page);
                            return;
                          }
                          scrolls.current.tab = 0;
                          setTab(result.tab.id);
                          const small = MOBILE_TABS[result.tab.id]?.onePage;
                          // Touch gestures and Keyboard shortcuts are rows of the list: Back goes there.
                          sectionFromRoot.current = SHORTCUT_PAGES.has(result.id);
                          setSectionId(result.id);
                          go(small ? "tab" : "section");
                          if (small) scrollToSectionIn(result.id, rootRef.current);
                          else if (result.control) scrollToSection(result.id, 0, result.control.id, true);
                        },
                      ),
                    ),
                    <SettingsNoMatch key="hint" query={query} className="ovm-drill-help" hasResults />,
                  ]
                : [<SettingsNoMatch key="none" query={query} className="ovm-drill-help" />]
              : OVERHAUL_SETTINGS_TABS.flatMap((item) => [
                  // Touch gestures gets its own row, one tap from the top (owner call, Dec 11: the gestures were two
                  // levels down under Shortcuts, where nobody found them). It is their only row; the keys get a
                  // Keyboard shortcuts row only once a keyboard is seen (QC panel 8, V-35).
                  ...(item.id === "shortcuts"
                    ? [
                        row("touch-gestures", localize("Touch gestures"), localize("Swipes and press and hold"), () => {
                          sectionFromRoot.current = true;
                          setTab("shortcuts");
                          setSectionId("touch-gestures");
                          go("section");
                        }),
                        ...(hasKeyboard
                          ? [
                              row(
                                "keyboard-shortcuts",
                                localize("Keyboard shortcuts"),
                                localize("Search, Back and Forward, tabs, the message box and editors"),
                                () => {
                                  sectionFromRoot.current = true;
                                  setTab("shortcuts");
                                  setSectionId("keyboard-shortcuts");
                                  go("section");
                                },
                              ),
                            ]
                          : []),
                      ]
                    : [
                        row(item.id, localize(item.label), localize(MOBILE_TABS[item.id]?.blurb ?? item.blurb), () => {
                          scrolls.current.tab = 0;
                          setTab(item.id);
                          go("tab");
                        }),
                      ]),
                ])}
            {!query.trim() && canReportProblem()
              ? row("report-problem", t("reportProblem.title"), null, () =>
                  useUIStore.getState().openModal("report-problem"),
                )
              : null}
          </div>
        </>
      ) : null}
      {level === "tab" ? (
        <>
          {/* Appearance: a phone has no line under Theme, so its "?" says which look picker does what (QC panel 8,
              V-91). */}
          {head(
            localize(tab.label),
            () => go("root", true),
            false,
            tab.id === "appearance" ? t("settings.appearance.lookPickers") : undefined,
          )}
          {onePage ? (
            // Small tabs (and Media before the Illustrator Agent is installed) are one page.
            <div className="ov-settings__scroll ovm-settings__section ovm-settings__onepage">
              <Suspense fallback={loading}>
                <OverhaulSettingsSections key={tab.id} sectionIds={tab.sections} />
              </Suspense>
            </div>
          ) : (
            <>
              {inline.length ? (
                <div className="ov-settings__scroll ovm-settings__section ovm-settings__onepage ovm-settings__inline">
                  <Suspense fallback={loading}>
                    <OverhaulSettingsSections key={`${tab.id}:inline`} sectionIds={inline} />
                  </Suspense>
                </div>
              ) : null}
              <div className="ovm-settings__rows">
                {rowChips.map((chip) =>
                  row(chip.id, chip.label, values[chip.id], () => {
                    sectionFromRoot.current = false;
                    setSectionId(chip.id);
                    go("section");
                  }),
                )}
              </div>
            </>
          )}
        </>
      ) : null}
      {level === "section" && sectionId ? (
        <>
          {head(sectionTitle, backFromSection, EDIT_SECTIONS.has(sectionId))}
          <div className="ov-settings__scroll ovm-settings__section ovm-settings__single">
            <Suspense fallback={loading}>
              <OverhaulSettingsSections
                key={sectionId}
                // Sections nested inside this one (Professor Mari inside App Behavior) show on its page.
                // Touch gestures and Keyboard shortcuts are pages of their own: the gestures page opened on the keyboard
                // tables, which came first (QC panel 8, V-35).
                sectionIds={[
                  sectionId,
                  ...tab.sections.filter(
                    (id) => id !== sectionId && !SHORTCUT_PAGES.has(id) && !chips.some((chip) => chip.id === id),
                  ),
                ]}
              />
            </Suspense>
          </div>
        </>
      ) : null}
      {level === "tab" ? (
        <div className="ovm-settings__probe" ref={setProbeEl} aria-hidden="true">
          <Suspense fallback={null}>
            <OverhaulSettingsSections key={tab.id} sectionIds={tab.sections} />
          </Suspense>
        </div>
      ) : null}
    </section>
  );
}

/** Scrolls a phone one-page tab to a section once it has loaded. */
function scrollToSectionIn(id: SettingsSectionId, root: HTMLElement | null, attempt = 0) {
  window.requestAnimationFrame(() => {
    const target = document.querySelector<HTMLElement>(`.ovm-settings__onepage #settings-section-${id}`);
    if (!target || !root) {
      if (attempt < 20) window.setTimeout(() => scrollToSectionIn(id, root, attempt + 1), 100);
      return;
    }
    const top = target.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop;
    root.scrollTo({ top: Math.max(0, top - 56) });
    highlightJumpTarget(target, root);
  });
}

/** iPad (from about 700px wide): tabs on the left, the selected tab's sections on the right. */
/**
 * Computers, and tablets from about 700px wide (her call 2026-11-21: the tablet's tabs-on-the-left split view
 * looked nothing like the computer's): title and search, the tab strip, section chips, the sections.
 * On a tablet, computer-only sections and settings are left out.
 */
function OverhaulSettingsDesktop({ tablet = false }: { tablet?: boolean }) {
  const localize = useLocalizedUiText();
  const { t } = useEngineTranslation();
  const tabId = useOverhaulStore((s) => s.settingsTab);
  const setTab = useOverhaulStore((s) => s.setSettingsTab);
  const [query, setQuery] = useState("");
  // A touch screen keeps Touch gestures at the end of General, its one home; a Keyboard shortcuts tab shows only when
  // a keyboard is seen (QC panel 8, V-35). Computers keep the Shortcuts tab with both.
  const touchScreen = useWalkthroughDevice() !== "desktop";
  const tabs = overhaulSettingsTabsFor(tablet || touchScreen, useHasKeyboard());
  // A hidden tab asked for by name (the Shortcuts page link, "?") still opens, with no tab marked.
  const tab =
    tabs.find((item) => item.id === tabId) ??
    OVERHAUL_SETTINGS_TABS.find((item) => item.id === tabId) ??
    OVERHAUL_SETTINGS_TABS[0]!;
  const sectionIds = tablet ? tab.sections.filter((id) => !HIDDEN_ON_DEVICE.has(id)) : tab.sections;
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);
  const headRef = useRef<HTMLElement | null>(null);
  const chips = useSectionChips(scrollEl, sectionIds);
  // A new tab starts at its top: just under the pinned tab strip when the title has scrolled away, so the strip
  // you tapped stays where it is.
  // Read before the new tab replaces the old one: the swap shortens the page for a moment, which pulls the scroll to 0.
  const tabTop = useRef({ tab: tab.id, top: 0 });
  if (tabTop.current.tab !== tab.id) {
    tabTop.current = {
      tab: tab.id,
      top: scrollEl ? Math.min(settingsPageScroller(scrollEl).scrollTop, headEnd(scrollEl, headRef.current)) : 0,
    };
  }
  useEffect(() => {
    if (!scrollEl) return;
    const scroller = settingsPageScroller(scrollEl);
    const top = tabTop.current.top;
    let frame = 0;
    let tries = 0;
    const apply = () => {
      scroller.scrollTo({ top });
      // The tab's sections can arrive a frame or two later; until then the page may be too short to hold the place.
      if (Math.abs(scroller.scrollTop - top) > 1 && ++tries < 30) frame = requestAnimationFrame(apply);
    };
    apply();
    return () => cancelAnimationFrame(frame);
  }, [scrollEl, tab.id]);
  // The tab strip is one row that scrolls sideways when it doesn't fit: the open tab is brought into it.
  useEffect(() => {
    const list = scrollEl?.querySelector<HTMLElement>(".ov-settings__tabs [role='tablist']");
    const on = list?.querySelector<HTMLElement>("[role='tab'][aria-selected='true']");
    if (!list || !on || list.scrollWidth <= list.clientWidth) return;
    const box = list.getBoundingClientRect();
    const rect = on.getBoundingClientRect();
    if (rect.left < box.left) list.scrollLeft -= box.left - rect.left;
    else if (rect.right > box.right) list.scrollLeft += rect.right - box.right;
  }, [scrollEl, tab.id]);
  // A strip that doesn't fit fades at the edge that has more tabs past it, in place of a scrollbar (QC panel 7,
  // p9-20, p1-17: "Advanc" cut at a tablet's edge above a raw grey scrollbar).
  useEffect(() => {
    const list = scrollEl?.querySelector<HTMLElement>(".ov-settings__tabs [role='tablist']");
    if (!list || typeof ResizeObserver === "undefined") return;
    const check = () => {
      const past = Math.abs(list.scrollLeft);
      const rest = list.scrollWidth - list.clientWidth - past;
      list.toggleAttribute("data-more-start", past > 2);
      list.toggleAttribute("data-more-end", rest > 2);
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(list);
    list.addEventListener("scroll", check, { passive: true });
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", check);
    };
  }, [scrollEl]);
  useSettingsJumpTarget((sectionId, controlId) => scrollToSection(sectionId, 0, controlId, true), tabs);

  const results = useSettingsSearch(query, tabs).filter((result) => !tablet || !HIDDEN_ON_DEVICE.has(result.id));
  // Ultrawide (main area 120rem and up): the tabs that change how chats look get a Live preview beside the
  // columns. Below that nothing here renders and the page is as it always was.
  const uwLevel = useMainAreaLevel(!tablet);
  const [previewHidden] = useUwPanelHidden(SETTINGS_PREVIEW_PAGE_KEY);
  const previewTab = uwLevel !== "base" && SETTINGS_PREVIEW_TABS.has(tab.id);

  return (
    <section
      className={cn("ov-settings", tablet && "ovm-settings-tablet")}
      data-component="OverhaulSettingsPage"
      data-ovm-android={tablet && IS_ANDROID ? "" : undefined}
      data-uw-preview={previewTab && !previewHidden ? "" : undefined}
      data-uw-preview-hidden={uwLevel !== "base" && previewHidden ? "" : undefined}
    >
      {/* Title, search, tabs and chips scroll with the sections, and only the tab strip stays pinned: at large text
          the fixed header took 540 of 900px (QC panel 4 #31). */}
      <div className="ov-settings__scroll" ref={setScrollEl}>
        <header className="ov-settings__head" ref={headRef}>
          {/* No subtitle: it listed the same sections as the tabs and chips below (audit C8). */}
          <h1 data-mari-part="page-title">{localize("Settings")}</h1>
          <div className="ov-settings__search" onKeyDown={onSettingsSearchKeyDown}>
            <label className="ov-search">
              <Search size={14} aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={localize("Search all settings")}
                aria-label={localize("Search all settings")}
              />
            </label>
            {/* Plain buttons, so no listbox role: it promised arrow keys the list never had (QC panel Dec 1, p7-06). */}
            {query.trim() && !results.length ? (
              <div className="ov-settings__results">
                <SettingsNoMatch query={query} className="ov-settings__no-match" />
              </div>
            ) : null}
            {results.length ? (
              <div className="ov-settings__results">
                {results.map((result) => (
                  <button
                    key={`${result.tab.id}:${result.id}`}
                    type="button"
                    onClick={() => {
                      setQuery("");
                      if (result.page) {
                        openLibrarySection(result.page);
                        return;
                      }
                      setTab(result.tab.id);
                      scrollToSection(result.id, 0, result.control?.id, true);
                    }}
                  >
                    <span>{localize(result.control?.label ?? sectionLabel(result.id))}</span>
                    <small>{localize(result.control ? sectionLabel(result.id) : result.tab.label)}</small>
                  </button>
                ))}
                <SettingsNoMatch query={query} className="ov-settings__no-match" hasResults />
              </div>
            ) : null}
          </div>
          {/* No Touch gestures button by the title: it repeated the General chip, and Search finds it (QC panel 8,
              V-35). */}
          {previewTab ? <UwShowPanel pageKey={SETTINGS_PREVIEW_PAGE_KEY} /> : null}
          {tablet && canReportProblem() ? (
            <button
              type="button"
              className="ov-chip ml-auto shrink-0"
              onClick={() => useUIStore.getState().openModal("report-problem")}
            >
              {t("reportProblem.title")}
            </button>
          ) : null}
        </header>
        <div className="ov-settings__tabs">
          {/* A11Y11: one Tab stop; arrows move focus and Enter or Space opens the tab (manual: a tab takes a moment). */}
          <div
            role="tablist"
            aria-label={localize("Settings categories")}
            onKeyDown={(event) => onRovingTabsKeyDown(event, "manual")}
          >
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                id={`ov-settings-tab-${item.id}`}
                aria-controls="ov-settings-panel"
                aria-selected={item.id === tab.id}
                tabIndex={item.id === tab.id ? 0 : -1}
                className={cn(item.id === tab.id && "is-on")}
                onClick={() => setTab(item.id)}
              >
                {localize(item.label)}
              </button>
            ))}
          </div>
        </div>
        {/* Shown for a one-section tab too (Media), so the first section never jumps up 55px between tabs (QC p9-08). */}
        {chips.length > 0 ? (
          <div className="ov-settings__chips">
            {chips.map((chip) => (
              <button key={chip.id} type="button" className="ov-chip" onClick={() => scrollToSection(chip.id)}>
                {chip.label}
              </button>
            ))}
          </div>
        ) : null}
        <div id="ov-settings-panel" role="tabpanel" aria-labelledby={`ov-settings-tab-${tab.id}`}>
          <Suspense fallback={<p className="ov-gallery__note">{localize("Loading…")}</p>}>
            <OverhaulSettingsSections key={tab.id} sectionIds={sectionIds} />
          </Suspense>
        </div>
      </div>
      {previewTab ? (
        <Suspense fallback={null}>
          <SettingsLivePreview tab={tab.id} />
        </Suspense>
      ) : null}
    </section>
  );
}

/** The Extensions page: Personal Extensions (moved here from Settings > Addons). */
