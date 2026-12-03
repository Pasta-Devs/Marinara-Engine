/**
 * A fight setup that failed, remembered by chat and turn, so opening the chat again shows the failure
 * and waits for Retry Combat instead of asking the model again on its own: each setup is a model call
 * that may take minutes (playtest B1). Kept in this browser only; unreadable storage remembers nothing.
 */
export interface CombatSetupFailure {
  message: string;
  cutOff: boolean;
}

const KEY = "marinara.combatSetupFailures";
/** The newest failures kept; older ones are forgotten. */
const LIMIT = 20;

type Stored = Record<string, CombatSetupFailure & { at: number }>;

function read(): Stored {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Stored) : {};
  } catch {
    return {};
  }
}

function write(stored: Stored): void {
  try {
    const kept = Object.entries(stored)
      .sort((a, b) => b[1].at - a[1].at)
      .slice(0, LIMIT);
    if (kept.length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch {
    // Storage unavailable: the failure is simply not remembered.
  }
}

const keyOf = (chatId: string, messageId: string) => `${chatId}:${messageId}`;

export function rememberCombatSetupFailure(chatId: string, messageId: string, failure: CombatSetupFailure): void {
  write({ ...read(), [keyOf(chatId, messageId)]: { ...failure, at: Date.now() } });
}

export function recalledCombatSetupFailure(chatId: string, messageId: string): CombatSetupFailure | null {
  const found = read()[keyOf(chatId, messageId)];
  return found && typeof found.message === "string" ? { message: found.message, cutOff: found.cutOff === true } : null;
}

export function forgetCombatSetupFailure(chatId: string, messageId: string): void {
  const stored = read();
  if (!(keyOf(chatId, messageId) in stored)) return;
  delete stored[keyOf(chatId, messageId)];
  write(stored);
}

/**
 * A request the browser dropped before the server answered: the page was reloaded or closed mid-setup, or
 * the connection fell. The server may still finish that setup, so it is not remembered as this turn's
 * failure; opening the chat again asks again instead of showing a failure that never happened.
 */
export function isDroppedRequest(error: unknown): boolean {
  if (error instanceof DOMException) return error.name === "AbortError";
  return error instanceof TypeError && /fetch|network|load failed/i.test(error.message);
}

/**
 * Why a fight could not be set up, in plain words. The raw text is a provider's own error (an HTTP status,
 * a request id, a quota in yuan), which the player can open under Details but should not have to read
 * (game panel 6, M7). Returns the localization key of the plain sentence, or null when the reason is not
 * one of these. A failed reply in any chat mode uses the same kinds for its toast (`use-generate`).
 */
export type CombatSetupFailureKind = "quota" | "auth" | "rateLimit" | "timeout" | "network";

export function combatSetupFailureKind(message: string | null | undefined): CombatSetupFailureKind | null {
  const value = (message ?? "").toLowerCase();
  if (!value) return null;
  // Before the status codes: an out-of-quota answer often comes as a 403 or a 429.
  if (/\b(insufficient|quota|credits?|balance|billing|payment required|402)\b/.test(value)) return "quota";
  if (/\b(rate limit|too many requests|429|overloaded|529)\b/.test(value)) return "rateLimit";
  if (/\b(unauthorized|forbidden|invalid api key|api key|401|403|permission denied)\b/.test(value)) return "auth";
  if (/\b(timed?\s*out|timeout|etimedout|deadline)\b/.test(value)) return "timeout";
  if (/\b(network|fetch failed|econnrefused|econnreset|enotfound|socket hang up)\b/.test(value)) return "network";
  return null;
}

/**
 * A fight setup whose reply came back but could not be read as a fight ("AI returned invalid JSON"). Kept out of
 * `combatSetupFailureKind`, which the reply toast also reads to send the player to their connection: an unusable
 * reply is the model's, not the connection's (panel 4, #13).
 */
export function isUnusableCombatReply(message: string | null | undefined): boolean {
  return /invalid json|not valid json|could not parse|couldn't parse|invalid (?:tactical )?combat (?:ai )?data|no response from ai/i.test(
    message ?? "",
  );
}

export function combatSetupFailureKey(message: string | null | undefined): string | null {
  const kind = combatSetupFailureKind(message) ?? (isUnusableCombatReply(message) ? "badReply" : null);
  return kind ? `game.combat.setupFailed.${kind}` : null;
}

/** A raw reason ended as a sentence, so the "Press Combat to try again." that follows it reads as a second one. */
export function asSentence(message: string): string {
  const trimmed = message.trim();
  return !trimmed || /[.!?…]["')\]]?$/.test(trimmed) ? trimmed : `${trimmed}.`;
}
