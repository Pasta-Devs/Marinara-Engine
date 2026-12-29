import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { ChevronRight, ExternalLink } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useDialogFocusScope, FOCUSABLE_SELECTOR, isShown } from "../../hooks/use-dialog-focus-scope";
import { useIntroductionSnapshot } from "../../hooks/use-introduction-snapshot";
import { useMariAppearancePack } from "../../hooks/use-mari-appearance-pack";
import { CHAT_VISUAL_VIEWPORT_CHANGE_EVENT } from "../../hooks/use-visual-viewport-chat-bottom";
import {
  canGoBack,
  chooseInIntroduction,
  goToCharacterCards,
  introductionCard,
  isIntroductionPanel,
  isCardDone,
  nextButton,
  nextCard,
  noteFromSnapshot,
  previousCard,
  skipCard,
  type IntroductionPlace,
  type IntroductionSection,
  type IntroductionTarget,
} from "../../lib/ai-introduction-cards";
import {
  bringIntoView,
  findTarget,
  hasText,
  isBehindDialog,
  isOnPage,
  visibleBox,
  windowAround,
} from "../../lib/ai-introduction-page";
import { keepInStage, overlap, placeIntroductionCard, type Box } from "../../lib/ai-introduction-placement";
import { readIntroduction, type IntroductionState } from "../../lib/ai-introduction-state";
import { requestCloseAllSurfaces } from "../../lib/back-layers";
import { isTypingTarget } from "../../lib/keyboard-shortcuts";
import { MARI_ASSET_TIER, mariImgLoading, type MariPose } from "../../lib/mari-work-animations";
import { cn } from "../../lib/utils";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { useChatStore } from "../../stores/chat.store";
import { isMobileShellViewport, useUIStore } from "../../stores/ui.store";
import {
  getPhoneLayout,
  getPointingSprite,
  getRingStyle,
  getTutorialTopOffset,
  PHONE_CARD_CLASS,
  TUTORIAL_CARD_CLASS,
  TUTORIAL_PRIMARY_BUTTON_CLASS,
  TUTORIAL_SECONDARY_BUTTON_CLASS,
} from "./OnboardingTutorial";

const SECTIONS = [
  "what",
  "character",
  "you",
  "ai",
  "chat",
  "goodbye",
] as const satisfies readonly IntroductionSection[];
const SECTION_TITLES: Record<IntroductionSection, string> = {
  what: "onboarding.introduction.sections.what",
  character: "onboarding.introduction.sections.character",
  you: "onboarding.introduction.sections.you",
  ai: "onboarding.introduction.sections.ai",
  chat: "onboarding.introduction.sections.chat",
  goodbye: "onboarding.introduction.sections.goodbye",
};
/** Like the tour's spotlight: every frame while something moves, then less often. */
const STILL_FRAMES = 30;
const STILL_CHECK_MS = 250;
/** Room a field needs beside the card while the on-screen keyboard is up. With less, the card waits until it closes. */
const TYPING_ROOM = 120;
/** How long a screen that is opening (an editor, a chat) has before the card says how to get to it. */
const OPENING_MS = 700;
/**
 * Over the app's dialogs and pickers, whose controls the cards point at, and under Search. Its padding moves nothing:
 * the cards read the room above the phone's system bar from it (getStage).
 */
const LAYER_CLASS =
  "mari-chrome-token-scope pointer-events-none fixed inset-0 z-[calc(var(--mari-layer-picker)+1)] pb-(--mari-bottom-clearance)";
/** From the left of a card with Mari beside its text to the middle of her picture. */
const SIDE_MARI_X = 44;
const CHOICE_BUTTON_CLASS =
  "flex min-h-11 w-full items-center justify-center rounded-xl border border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-button-bg-active)] px-4 py-2 text-sm font-semibold text-[var(--marinara-chat-chrome-button-text-active)] shadow-sm transition-all hover:border-[var(--marinara-chat-chrome-button-border-hover)] hover:bg-[var(--marinara-chat-chrome-button-bg-hover)] hover:text-[var(--marinara-chat-chrome-button-text-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)] active:scale-[0.98]";

function save(aiIntroduction: IntroductionState) {
  useUIStore.setState({ aiIntroduction });
}

/** For the screen reader's announcement: the text without its marks for bold and stress. */
const plain = (text: string) => text.replaceAll("*", "");

/** Shown over the app once the tour has ended: the question for a new install, or the card the person is at. */
export function AiIntroduction() {
  const saved = useUIStore((s) => s.aiIntroduction);
  const state = useMemo(() => readIntroduction(saved), [saved]);
  if (state?.status !== "new" && state?.status !== "running") return null;
  // Out of the app's own layers, so that the card stands over the windows it points into.
  return createPortal(
    <div className={LAYER_CLASS}>
      {state.status === "new" ? <IntroductionQuestion state={state} /> : <IntroductionCards state={state} />}
    </div>,
    document.body,
  );
}

/** `**bold**` for the app's own names, `*so*` for stress. */
function IntroductionText({ text }: { text: string }) {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).map((part, index) =>
    part.startsWith("**") ? (
      <strong key={index} className="font-semibold text-[var(--marinara-chat-chrome-panel-text)]">
        {part.slice(2, -2)}
      </strong>
    ) : part.startsWith("*") ? (
      <em key={index}>{part.slice(1, -1)}</em>
    ) : (
      part
    ),
  );
}

function MariPicture({ pose, flip, className }: { pose: MariPose; flip?: boolean; className: string }) {
  const { t } = useTranslation();
  const { poses } = useMariAppearancePack();
  return (
    <img
      src={poses[pose]}
      {...mariImgLoading(MARI_ASSET_TIER.poses[pose])}
      alt={t("ui.onboarding.tourcardcontent.professorMari")}
      className={cn("w-auto object-contain drop-shadow-lg [image-rendering:pixelated]", className)}
      style={flip ? { transform: "scaleX(-1)" } : undefined}
      draggable={false}
    />
  );
}

const ENTER = {
  initial: { opacity: 0, y: 12, scale: 0.96 },
  animate: { opacity: 1, y: 0, scale: 1 },
  transition: { duration: 0.25, ease: [0.16, 1, 0.3, 1] },
} as const;

function onResize(onChange: () => void) {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}

function IntroductionQuestion({ state }: { state: IntroductionState }) {
  const { t } = useTranslation();
  const modalOpen = useUIStore((s) => s.modal !== null);
  const cardRef = useRef<HTMLDivElement>(null);
  const phone = useSyncExternalStore(onResize, getPhoneLayout);
  useDialogFocusScope(!modalOpen, cardRef);
  if (modalOpen) return null;
  return (
    <div
      className="absolute bottom-[max(0.75rem,var(--mari-bottom-clearance))] left-(--mari-shell-inset-left) right-(--mari-shell-inset-right) flex items-center justify-center px-3"
      style={{ top: getTutorialTopOffset() }}
    >
      <motion.div
        {...ENTER}
        ref={cardRef}
        role="dialog"
        aria-labelledby="ai-introduction-title"
        aria-describedby="ai-introduction-body"
        data-component="AiIntroduction.Question"
        className={cn(TUTORIAL_CARD_CLASS, PHONE_CARD_CLASS, "max-h-full w-full")}
        style={{ maxWidth: phone === "sideways" ? 560 : 380 }}
      >
        <div className={phone === "sideways" ? "float-left mr-4" : "mb-2 flex justify-center"}>
          <MariPicture pose="greet" className="h-32 max-h-[15vh]" />
        </div>
        {/* The key that ended the tour can still be held down, so the focus starts on the question, not on Yes. */}
        <h3
          id="ai-introduction-title"
          tabIndex={-1}
          data-autofocus
          className="mb-3 text-sm font-semibold text-[var(--marinara-chat-chrome-panel-title)] outline-none"
        >
          {t("onboarding.introduction.question.title")}
        </h3>
        <p
          id="ai-introduction-body"
          className="mb-4 break-words text-xs leading-relaxed text-[var(--marinara-chat-chrome-panel-muted)]"
        >
          {t("onboarding.introduction.question.body")}
        </p>
        <div className="clear-both flex flex-col gap-2">
          <button type="button" onClick={() => save({ ...state, status: "running" })} className={CHOICE_BUTTON_CLASS}>
            {t("onboarding.introduction.question.yes")}
          </button>
          <button
            type="button"
            onClick={() => save({ ...state, status: state.card ? "left" : "no" })}
            className={cn(TUTORIAL_SECONDARY_BUTTON_CLASS, "min-h-9")}
          >
            {t("onboarding.introduction.question.no")}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

const focusStops = (root: ParentNode) =>
  [...root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter((element) => isShown(element));

/**
 * The focus, as the tour keeps it: a card that only talks keeps Tab to itself, and the focus that went with the card
 * before goes on to the next one. A card that points at a control comes right after it in the Tab order, also where a
 * dialog holds the focus (it stands over the app's dialogs, outside of them).
 */
function useCardFocus(
  cardRef: RefObject<HTMLDivElement | null>,
  targetRef: RefObject<HTMLElement | null>,
  cardId: string,
  contain: boolean,
) {
  const modalOpen = useUIStore((s) => s.modal !== null);
  useEffect(() => {
    if ((document.activeElement ?? document.body) !== document.body) return;
    const next = cardRef.current?.querySelector<HTMLElement>("[data-introduction-next]:not([disabled])");
    (next ?? cardRef.current)?.focus({ preventScroll: true });
  }, [cardId, cardRef]);
  useDialogFocusScope(!modalOpen, cardRef, cardRef, undefined, undefined, undefined, contain);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const card = cardRef.current;
      const control = targetRef.current;
      if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey || !card || !control) return;
      const active = document.activeElement;
      const inCard = focusStops(card);
      const inControl = control.matches(FOCUSABLE_SELECTOR) ? [control] : focusStops(control);
      // A control that cannot be used yet, in a window that keeps the focus: the card comes after the window's last.
      const window = control.closest('[aria-modal="true"]');
      if (inControl.length === 0 && window) inControl.push(...focusStops(window));
      let to: HTMLElement | undefined;
      if (card.contains(active)) {
        const index = inCard.findIndex((stop) => stop === active);
        if (event.shiftKey) to = index > 0 ? inCard[index - 1] : inControl.at(-1);
        else if (index < inCard.length - 1) to = inCard[index + 1];
        else {
          const page = focusStops(window ?? document).filter((stop) => !card.contains(stop));
          to = page[page.indexOf(inControl.at(-1)!) + 1] ?? page[0];
        }
      } else if (!event.shiftKey && active === inControl.at(-1)) {
        to = inCard[0];
      }
      if (!to) return;
      event.preventDefault();
      event.stopPropagation();
      to.focus();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [cardRef, targetRef]);
}

/** Opens the screen a card's control is on. Unsaved changes in an open editor are asked about first, never dropped. */
async function openPlace(place: IntroductionPlace, { made }: IntroductionState) {
  const ui = useUIStore.getState();
  if (place === "character" || place === "persona") {
    const id = made[place];
    if (!id) return ui.openRightPanel(place === "character" ? "characters" : "personas");
    if (id === (place === "character" ? ui.characterDetailId : ui.personaDetailId)) return;
    if (!(await requestCloseAllSurfaces())) return;
    if (isMobileShellViewport()) useUIStore.getState().closeRightPanel();
    return place === "character" ? ui.openCharacterDetail(id) : ui.openPersonaDetail(id);
  }
  if (isIntroductionPanel(place) && place !== "chats") return ui.openRightPanel(place);
  if (!(await requestCloseAllSurfaces())) return;
  if (place === "browser") return ui.openBotBrowser();
  if (isMobileShellViewport()) useUIStore.getState().closeRightPanel();
  if (place === "chats" || !made.chat) return useUIStore.getState().requestChatModeShortcut("conversation");
  if (isMobileShellViewport()) useUIStore.getState().setSidebarOpen(false);
  useChatStore.getState().setActiveChatId(made.chat);
}

/** What the page shows for a card, measured where the card looks for its control. */
interface PageView {
  /** The card it was measured for. */
  card: string | null;
  typed: boolean;
  seen: boolean;
  failed: boolean;
  target: IntroductionTarget | null;
  outOfView: boolean;
  /** Its screen may still be opening: the card waits with the way there. */
  opening: boolean;
  behindDialog: boolean;
  /** The controls with a ring, the card's own first. */
  rings: Box[];
  spot: { left: number; top: number };
  stage: Box;
  cardWidth: number;
  /** The on-screen keyboard is up on a phone or tablet. */
  typing: boolean;
  /** Out of the way while typing: always in a multiline field, else where the card would cover the field or its button. */
  hidden: boolean;
}

const NOTHING_SEEN: PageView = {
  card: null,
  typed: false,
  seen: false,
  failed: false,
  target: null,
  outOfView: false,
  opening: false,
  behindDialog: false,
  rings: [],
  spot: { left: 0, top: 0 },
  stage: { left: 0, top: 0, width: 0, height: 0 },
  cardWidth: 0,
  typing: false,
  hidden: false,
};

/**
 * @param beside the card stands beside a screen of the app: the panels at the side stay free
 * @param typing the on-screen keyboard is up: the card may cover the top bar, which nobody uses then
 * @param layer what the card is in (LAYER_CLASS)
 */
function getStage(phone: boolean, beside: boolean, typing: boolean, layer: Element | null | undefined): Box {
  const edge = phone ? 12 : 16;
  const bar = beside ? document.querySelector('[data-component="TopBar"]')?.getBoundingClientRect() : undefined;
  const viewport = window.visualViewport;
  const left = Math.max(bar?.left ?? 0, 0) + edge;
  const top = typing && bar ? Math.max(bar.top, viewport?.offsetTop ?? 0) + 8 : getTutorialTopOffset();
  const clearance = layer ? Number.parseFloat(getComputedStyle(layer).paddingBottom) : 0;
  const end = Math.min(
    window.innerHeight - Math.max(edge, clearance),
    viewport ? viewport.offsetTop + viewport.height - edge : Infinity,
  );
  return {
    left,
    top,
    width: Math.min(bar?.width ? bar.right : Infinity, window.innerWidth) - edge - left,
    height: Math.max(0, end - top),
  };
}

function IntroductionCards({ state }: { state: IntroductionState }) {
  const { t } = useTranslation();
  const localize = useLocalizedUiText();
  const card = introductionCard(state);
  const cardRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<HTMLElement | null>(null);
  const [view, setView] = useState(NOTHING_SEEN);
  const snapshot = useIntroductionSnapshot(view);
  const measured = view.card === card.id;

  // Where things are
  const lastView = useRef(NOTHING_SEEN);
  const latest = useRef({ card, state, snapshot });
  latest.current = { card, state, snapshot };
  /** Controls already scrolled to for this card: a person who scrolls away again is left alone. */
  const shownRef = useRef(new WeakSet<HTMLElement>());
  const stillRef = useRef(0);
  const openingSince = useRef<number | null>(null);
  /** The field a phone was turned in while typing. It keeps its keyboard, but the app takes that for closed (AppShell). */
  const turnedIn = useRef<Element | null>(null);
  /** Whether to look again in the next frame: something moved lately. */
  const measure = useCallback((): boolean => {
    const { card, state, snapshot } = latest.current;
    const element = cardRef.current;
    const page = {
      typed: hasText(typeof card.field === "function" ? card.field(state) : card.field),
      seen: isOnPage(card.sees),
      failed: isOnPage(card.fails),
    };
    const phone = getPhoneLayout();
    const { activeElement } = document;
    const typing =
      document.documentElement.hasAttribute("data-mari-software-keyboard-open") ||
      (!!activeElement && activeElement === turnedIn.current);
    const stage = getStage(phone !== null, !!card.targets, typing, element?.parentElement);
    const line = typing && activeElement instanceof HTMLInputElement ? visibleBox(activeElement) : null;
    const size = { width: element?.offsetWidth ?? 0, height: element?.offsetHeight ?? 0 };
    let found = findTarget(card, state, { ...snapshot, ...page }, element);
    // The editor keeps the caret in view while typing. A ring around a clipped textarea can point above it.
    // A chat's composer often still has the focus when the reply fails, and the card at the top leaves its caret free.
    const editingMultiline =
      typing &&
      activeElement instanceof HTMLTextAreaElement &&
      !(found?.target.press && activeElement.dataset.chatComposer);
    const away =
      !!card.place && (!found || !!found.target.away || (!!found.target.first && !isIntroductionPanel(card.place)));
    openingSince.current = away ? (openingSince.current ?? performance.now()) : null;
    const opening = openingSince.current !== null && performance.now() - openingSince.current < OPENING_MS;
    if (opening) found = null;
    // An editor that just opened scrolls to its own first section, so this goes on until the page has come to rest.
    if (!editingMultiline && found && !shownRef.current.has(found.element)) {
      if (stillRef.current >= STILL_FRAMES) shownRef.current.add(found.element);
      const box = found.element.getBoundingClientRect();
      const visible = visibleBox(found.element);
      if (!visible || visible.height < Math.min(box.height, stage.height / 2) - 1) {
        bringIntoView(found.element, stage.top);
        found = findTarget(card, state, { ...snapshot, ...page }, element);
      }
    }
    const around = found && windowAround(found.element);
    const own = !found || found.outOfView ? null : found.target.window && around ? around : visibleBox(found.element);
    const others = own
      ? (card.alsoRing ?? []).flatMap((selector) => {
          const other = document.querySelector<HTMLElement>(selector);
          const box = other && visibleBox(other);
          return box ? [box] : [];
        })
      : [];
    // While typing the card stands above the field where there is room: the button to press next is below, and the card
    // would have to change sides with the first letter.
    const spot = typing
      ? line
        ? placeIntroductionCard(stage, size, line, { ...line, height: stage.top + stage.height - line.top }, true)
        : { left: stage.left, top: stage.top }
      : opening && lastView.current.card
        ? keepInStage(stage, size, lastView.current.spot)
        : placeIntroductionCard(stage, size, own, around && own !== around ? around : null, phone === "upright");
    const covers = (box: Box | null) => !!box && overlap({ ...spot, ...size }, box) > 0;
    const next: PageView = {
      ...page,
      card: card.id,
      target: found?.target ?? null,
      outOfView: found?.outOfView ?? false,
      opening,
      behindDialog: !found && isBehindDialog(),
      rings: own && !editingMultiline ? [own, ...others] : [],
      spot,
      stage,
      cardWidth: size.width,
      typing,
      hidden:
        editingMultiline ||
        (typing && stage.height - size.height < TYPING_ROOM) ||
        (!!line && (covers(line) || (own !== around && covers(own)))),
    };
    targetRef.current = !next.hidden && found && !found.outOfView && !found.target.quiet ? found.element : null;
    const changed =
      next.target !== lastView.current.target || JSON.stringify(next) !== JSON.stringify(lastView.current);
    if (changed) {
      lastView.current = next;
      setView(next);
    }
    stillRef.current = changed || opening ? 0 : stillRef.current + 1;
    return stillRef.current <= STILL_FRAMES;
  }, []);

  useLayoutEffect(() => {
    shownRef.current = new WeakSet();
    openingSince.current = null;
    stillRef.current = 0;
  }, [card.id]);

  useLayoutEffect(() => {
    let frame = 0;
    let timer = 0;
    const follow = () => {
      if (measure()) frame = requestAnimationFrame(follow);
      else timer = window.setTimeout(follow, STILL_CHECK_MS);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
    // The app scrolls the field clear of a keyboard that came up (use-keep-focused-field-above-keyboard.ts).
    const wake = () => {
      stop();
      stillRef.current = 0;
      frame = requestAnimationFrame(follow);
    };
    const noteTurn = () => {
      if (lastView.current.typing && isTypingTarget(document.activeElement)) turnedIn.current = document.activeElement;
    };
    follow();
    window.addEventListener(CHAT_VISUAL_VIEWPORT_CHANGE_EVENT, wake);
    window.addEventListener("orientationchange", noteTurn);
    return () => {
      stop();
      window.removeEventListener(CHAT_VISUAL_VIEWPORT_CHANGE_EVENT, wake);
      window.removeEventListener("orientationchange", noteTurn);
    };
  }, [measure, snapshot, state]);

  // A card about a screen opens it, as the tour's do. Not over changes that are not saved.
  useEffect(() => {
    const { card, state } = latest.current;
    if (card.opensPlace && card.place && !useUIStore.getState().editorDirty) void openPlace(card.place, state);
  }, [card.id]);

  // A done action moves on by itself. One that was done before its card came shows Next instead (nextButton).
  const doneBefore = useRef<{ card: string; done: boolean | undefined } | null>(null);
  useEffect(() => {
    if (!measured) return;
    const noted = noteFromSnapshot(state, snapshot);
    if (noted !== state) return save(noted);
    const done = isCardDone(state, snapshot);
    const before = doneBefore.current;
    doneBefore.current = { card: card.id, done };
    if (done && before?.card === card.id && before.done === false) save(nextCard(state, snapshot));
  }, [card.id, measured, snapshot, state]);

  const { target } = view;
  const rings = target?.quiet ? [] : view.rings;
  const control = rings[0] ?? null;
  const { place } = card;
  // A card that opened its panel itself is about the panel: whether the control in it was found says nothing.
  const panelOpen = !!card.opensPlace && !!place && snapshot.panels.includes(place);
  const waitsForControl = measured && card.kind !== "choice" && !!place && !panelOpen;
  const lost = waitsForControl && !view.opening && (!target || view.outOfView);
  const failed = view.failed && !!card.fails;

  useCardFocus(cardRef, targetRef, card.id, card.kind !== "action" && !control);

  const leave = () => save({ ...state, status: "left" });
  const takeMeThere = () => {
    const found = findTarget(card, state, snapshot, cardRef.current);
    if (found?.outOfView) bringIntoView(found.element, view.stage.top);
    else if (card.place) void openPlace(card.place, state);
  };

  // The words
  const label = (name: string) => (name.includes(".") ? t(name) : localize(name));
  const labels = typeof card.labels === "function" ? card.labels(snapshot) : (card.labels ?? {});
  const names = Object.fromEntries(Object.entries(labels).map(([name, key]) => [name, label(key)]));
  const text = failed
    ? t("onboarding.introduction.hints.cardsFailed")
    : t(typeof card.textKey === "function" ? card.textKey(state, snapshot) : card.textKey, names);
  const hint = !measured
    ? null
    : target?.press && !view.outOfView
      ? t("onboarding.introduction.hints.press", { control: label(target.press) })
      : target?.first
        ? t("onboarding.introduction.hints.first", { control: label(target.first) })
        : !lost || view.outOfView
          ? null
          : view.behindDialog
            ? t("onboarding.introduction.hints.window")
            : t("onboarding.introduction.hints.away");
  const title = t(SECTION_TITLES[card.section]);
  const section = SECTIONS.indexOf(card.section);
  const next = failed ? "none" : nextButton(state, snapshot);
  const nobodyToPick = card.id === "chat-pick" && snapshot.characters === 0;
  const isLast = card.id === "goodbye";

  const buttons: { text: string; press: () => void }[] = (card.choices ?? []).map((choice) => ({
    text: choice.textKey,
    press: () => save(chooseInIntroduction(state, choice.choose, snapshot)),
  }));
  if (failed) {
    buttons.push({
      text: "onboarding.introduction.choices.write",
      press: () => save(goToCharacterCards(state, "write")),
    });
  } else if (nobodyToPick) {
    buttons.push({
      text: "onboarding.introduction.actions.makeCharacter",
      press: () => save(goToCharacterCards(state)),
    });
  } else if ((lost || target?.away) && card.place && !view.behindDialog) {
    buttons.push({ text: "onboarding.introduction.actions.takeMeThere", press: takeMeThere });
  }

  // Filled after the card came, or a screen reader would miss the first one. In parts: a new hint is read alone.
  const [spoken, setSpoken] = useState<string[]>([]);
  useEffect(() => setSpoken([title, plain(text), plain(hint ?? "")]), [hint, text, title]);

  // The card
  const phone = getPhoneLayout();
  // Beside a screen the card is small, so that the screen it is about stays in view.
  const compact = !!card.targets;
  const beside = compact || phone === "sideways";
  const width = Math.min(
    phone === "upright" && compact ? Infinity : phone === "sideways" ? (compact ? 372 : 560) : 380,
    view.stage.width || window.innerWidth - 32,
  );
  const sprite = control
    ? getPointingSprite(control, {
        x: view.spot.left + (beside ? SIDE_MARI_X : view.cardWidth / 2),
        top: view.spot.top,
        width: view.cardWidth,
      })
    : { pose: card.pose };

  return (
    <>
      {/* Read out whether or not the focus moves to the card: it stays in the field the person types in. */}
      <div aria-live="polite" className="sr-only">
        {spoken.map((line, index) => (
          <p key={index}>{line}</p>
        ))}
      </div>
      {rings.map((ring, index) => (
        <div
          key={index}
          data-component="AiIntroduction.Spotlight"
          // The tour's ring with its phone outline at every size: here the person has to find the control and press it.
          className="pointer-events-none fixed animate-pulse rounded-xl outline-2 -outline-offset-2 outline-[var(--marinara-chat-chrome-button-text-active)]"
          style={getRingStyle(ring, isMobileShellViewport())}
        />
      ))}
      <motion.div
        key={card.id}
        {...ENTER}
        ref={cardRef}
        role="dialog"
        tabIndex={-1}
        aria-label={title}
        data-component="AiIntroduction.Card"
        data-card={card.id}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || event.defaultPrevented) return;
          event.preventDefault();
          event.stopPropagation();
          leave();
        }}
        className={cn(
          TUTORIAL_CARD_CLASS,
          "fixed overscroll-contain outline-none",
          // The card stands over the app's own windows, so its see-through panel color gets a solid base.
          PHONE_CARD_CLASS,
          compact && "p-3",
          view.hidden && "invisible",
        )}
        style={{ ...view.spot, width, maxHeight: view.stage.height || undefined }}
      >
        {!view.typing && (
          <div className={beside ? "float-left mr-3 w-16 text-center" : "mb-2 flex justify-center"}>
            <MariPicture
              pose={sprite.pose}
              flip={"flip" in sprite ? sprite.flip : false}
              className={compact ? (phone ? "h-16" : "h-24") : "h-32 max-h-[15vh]"}
            />
          </div>
        )}
        <h3
          className={cn(
            "text-sm font-semibold text-[var(--marinara-chat-chrome-panel-title)]",
            compact ? "mb-1" : "mb-3",
          )}
        >
          {title}
        </h3>
        <div
          className={cn(
            "break-words text-xs leading-relaxed text-[var(--marinara-chat-chrome-panel-muted)]",
            compact ? "mb-2" : "mb-4",
          )}
        >
          <p>
            <IntroductionText text={text} />
          </p>
          {hint && !failed && !nobodyToPick && (
            <p className="mt-1.5">
              <IntroductionText text={hint} />
            </p>
          )}
        </div>
        {card.links && (
          <div className="clear-both mb-4 flex flex-col gap-2">
            {card.links.map(({ name, address }) => (
              <a
                key={address}
                href={address}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(CHOICE_BUTTON_CLASS, "gap-1.5 text-center")}
              >
                {name} <ExternalLink size="0.875rem" className="shrink-0" aria-hidden />
              </a>
            ))}
          </div>
        )}
        {buttons.length > 0 && (
          <div className={cn("clear-both flex flex-col gap-2", compact ? "mb-2" : "mb-4")}>
            {buttons.map((button) => (
              <button key={button.text} type="button" className={CHOICE_BUTTON_CLASS} onClick={button.press}>
                {t(button.text)}
              </button>
            ))}
          </div>
        )}
        {!(compact && phone) && (
          <div
            role="img"
            aria-label={t("onboarding.introduction.progress", { part: section + 1, parts: SECTIONS.length })}
            className="clear-both mb-3 flex items-center justify-center gap-1.5"
          >
            {SECTIONS.map((id, index) => (
              <div
                key={id}
                className={cn(
                  "h-1.5 rounded-full",
                  index === section
                    ? "w-4 bg-[var(--marinara-chat-chrome-button-text-active)]"
                    : index < section
                      ? "w-1.5 bg-[var(--marinara-chat-chrome-button-text-active)]/40"
                      : "w-1.5 bg-[var(--marinara-chat-chrome-panel-muted)]/25",
                )}
              />
            ))}
          </div>
        )}
        <div className="clear-both flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <button type="button" onClick={leave} className={TUTORIAL_SECONDARY_BUTTON_CLASS}>
            {t("onboarding.introduction.actions.leave")}
          </button>
          <div className="ml-auto flex items-center gap-1">
            {canGoBack(state) && (
              <button
                type="button"
                onClick={() => save(previousCard(state, snapshot))}
                className={TUTORIAL_SECONDARY_BUTTON_CLASS}
              >
                {t("onboarding.actions.back")}
              </button>
            )}
            {(card.kind === "action" || card.id === "character-choice" || failed) && (
              <button
                type="button"
                onClick={() => save(skipCard(state, snapshot))}
                className={TUTORIAL_SECONDARY_BUTTON_CLASS}
              >
                {t("onboarding.introduction.actions.skipStep")}
              </button>
            )}
            {next !== "none" && (
              <button
                type="button"
                data-introduction-next
                disabled={next === "waits"}
                onClick={() => save(nextCard(state, snapshot))}
                className={cn(TUTORIAL_PRIMARY_BUTTON_CLASS, "disabled:cursor-not-allowed disabled:opacity-50")}
              >
                {t(isLast ? "onboarding.introduction.actions.done" : "onboarding.actions.next")}
                {!isLast && <ChevronRight size="0.75rem" />}
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </>
  );
}
