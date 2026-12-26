// What the introduction to AI roleplay remembers (#11696)
//
// One small object in the synced settings. Every start of the app reads it, so this file stays free of the cards, which
// load on their own only when the introduction is on screen (ai-introduction-cards.ts).

/**
 * `new`: a new install, which is asked once the tour has ended. `no`: asked, and answered No, or "go on" dismissed.
 * `running`: a card is on screen. `left`: left before the end, and Home offers to go on. `done`: finished.
 */
export const INTRODUCTION_STATUSES = ["new", "no", "running", "left", "done"] as const;
export type IntroductionStatus = (typeof INTRODUCTION_STATUSES)[number];

/** The answers that decide which cards come next. */
export interface IntroductionChoices {
  character?: "write" | "pick";
  persona?: "make" | "none";
  connection?: "free" | "key" | "none";
}

/** The ids of what the person made since the introduction started. */
export interface IntroductionMade {
  character?: string;
  persona?: string;
  connection?: string;
  chat?: string;
}

export interface IntroductionState {
  status: IntroductionStatus;
  /** The card on screen, or the one to go on from. */
  card: string | null;
  choices: IntroductionChoices;
  made: IntroductionMade;
  /** The cards before it, on the way the person took: what Back goes through. */
  trail: string[];
}

/** More than the introduction has cards; going back and forth drops the oldest. */
export const MAX_TRAIL = 60;

const CHOICES = {
  character: ["write", "pick"],
  persona: ["make", "none"],
  connection: ["free", "key", "none"],
} as const satisfies { [Key in keyof Required<IntroductionChoices>]: readonly IntroductionChoices[Key][] };
const MADE = ["character", "persona", "connection", "chat"] as const satisfies readonly (keyof IntroductionMade)[];
/** Longer than any id the app makes; a longer one is damage. */
const MAX_ID_LENGTH = 200;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_ID_LENGTH;
}

/**
 * The saved value as the app uses it. Missing (an install from before the introduction), or damaged, is `null`: not
 * asked and not running. A damaged part of a good value is dropped on its own.
 */
export function readIntroduction(value: unknown): IntroductionState | null {
  if (!isRecord(value) || !INTRODUCTION_STATUSES.includes(value.status as IntroductionStatus)) return null;
  const savedChoices = isRecord(value.choices) ? value.choices : {};
  const savedMade = isRecord(value.made) ? value.made : {};
  const choices: Record<string, string> = {};
  for (const [key, allowed] of Object.entries(CHOICES)) {
    const saved = savedChoices[key];
    if ((allowed as readonly unknown[]).includes(saved)) choices[key] = saved as string;
  }
  const made: IntroductionMade = {};
  for (const key of MADE) if (isId(savedMade[key])) made[key] = savedMade[key];
  return {
    status: value.status as IntroductionStatus,
    card: isId(value.card) ? value.card : null,
    choices: choices as IntroductionChoices,
    made,
    trail: Array.isArray(value.trail) ? value.trail.filter(isId).slice(-MAX_TRAIL) : [],
  };
}

export function introductionStatus(value: unknown): IntroductionStatus | null {
  return readIntroduction(value)?.status ?? null;
}

/** The introduction from its first card, or as the question if no card is given. */
export function freshIntroduction(status: IntroductionStatus): IntroductionState {
  return { status, card: null, choices: {}, made: {}, trail: [] };
}

/**
 * Whether this start is a new install's, decided where the settings sync finds that the server has never saved any
 * settings (`use-settings-sync.ts`). An install from before the introduction has saved settings on its server, also in
 * a new browser or one whose storage was cleared, so it is never asked. Neither is a browser that has already ended the
 * tour: its server lost its settings, the install is not new.
 */
export function isNewInstall(browser: { hasCompletedOnboarding: boolean; aiIntroduction: unknown }): boolean {
  return !browser.hasCompletedOnboarding && introductionStatus(browser.aiIntroduction) === null;
}

/** The question or a card is on screen, or comes next, so the app's other first windows wait. */
export function isIntroductionOpen(settings: { hasCompletedOnboarding: boolean; aiIntroduction: unknown }): boolean {
  const status = introductionStatus(settings.aiIntroduction);
  return settings.hasCompletedOnboarding && (status === "new" || status === "running");
}

/** Records something the person made, while an introduction is under way (also between leaving it and going on). */
export function withMadeInIntroduction(
  value: IntroductionState | null,
  key: keyof IntroductionMade,
  id: string,
): IntroductionState | null {
  const state = readIntroduction(value);
  if (!state || (state.status !== "running" && state.status !== "left") || state.made[key] === id) return value;
  return { ...state, made: { ...state.made, [key]: id } };
}

/**
 * The introduction ends with a chat of the person's own, also for someone who skipped the connection ("Add a connection
 * when you're ready, then come back and say hi!"). Its chat cards are the one place where a new Conversation can be
 * set up without one.
 */
export function introductionMakesChat(value: unknown): boolean {
  const state = readIntroduction(value);
  return state?.status === "running" && state.card?.startsWith("chat-") === true;
}
