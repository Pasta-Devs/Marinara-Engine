// ──────────────────────────────────────────────
// Message actions: which ones sit on the bar, and in what order
//
// A message shows its pinned actions in the saved order, then a More button with every other action that applies to
// it, in the order below. Each chat mode keeps its own pins (synced, so every device agrees). The ids are what the
// setting stores, so renaming one drops it from everyone's pins.
// ──────────────────────────────────────────────

export type MessageActionMode = "roleplay" | "conversation";

/** Every Roleplay action, in the order More lists them. */
export const ROLEPLAY_MESSAGE_ACTION_IDS = [
  "copy",
  "edit",
  "regenerate",
  "delete",
  "translate",
  "speak",
  "rewrite",
  "marks",
  "conversationStart",
  "hideFromAi",
  "peekPrompt",
  "storedGuidance",
  "reasoning",
  "branch",
  "cloneScene",
] as const;

/** Every Conversation action, in the order More lists them. */
export const CONVERSATION_MESSAGE_ACTION_IDS = [
  "reply",
  "react",
  "copy",
  "edit",
  "regenerate",
  "translate",
  "speak",
  "marks",
  "hideFromAi",
  "peekPrompt",
  "storedGuidance",
  "reasoning",
  "branch",
  "delete",
] as const;

export type MessageActionPins = Record<MessageActionMode, string[]>;

export const MESSAGE_ACTION_IDS: Record<MessageActionMode, readonly string[]> = {
  roleplay: ROLEPLAY_MESSAGE_ACTION_IDS,
  conversation: CONVERSATION_MESSAGE_ACTION_IDS,
};

export const DEFAULT_MESSAGE_ACTION_PINS: MessageActionPins = {
  roleplay: ["copy", "edit", "regenerate", "delete"],
  conversation: ["reply", "react", "copy", "edit", "regenerate"],
};

function normalizeModePins(mode: MessageActionMode, value: unknown): string[] {
  // A mode never saved keeps the defaults; an empty list is a choice (everything in More) and stays empty.
  if (!Array.isArray(value)) return [...DEFAULT_MESSAGE_ACTION_PINS[mode]];
  const known = MESSAGE_ACTION_IDS[mode];
  const pins: string[] = [];
  for (const id of value) {
    if (typeof id === "string" && known.includes(id) && !pins.includes(id)) pins.push(id);
  }
  return pins;
}

/** Reads saved pins: unknown ids and repeats go, a missing mode gets its defaults. */
export function normalizeMessageActionPins(value: unknown): MessageActionPins {
  const record = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return {
    roleplay: normalizeModePins("roleplay", record.roleplay),
    conversation: normalizeModePins("conversation", record.conversation),
  };
}

/** Splits the actions that apply to one message into the bar (saved order) and More (canonical order). */
export function splitMessageActions<T extends { id: string }>(
  mode: MessageActionMode,
  available: readonly T[],
  pins: readonly string[],
): { bar: T[]; more: T[] } {
  const byId = new Map(available.map((action) => [action.id, action]));
  const bar = pins.flatMap((id) => {
    const action = byId.get(id);
    return action ? [action] : [];
  });
  const order = MESSAGE_ACTION_IDS[mode];
  const rank = (id: string) => {
    const index = order.indexOf(id);
    return index < 0 ? order.length : index;
  };
  const more = available.filter((action) => !pins.includes(action.id)).sort((a, b) => rank(a.id) - rank(b.id));
  return { bar, more };
}

/** Pins an action at the end of the bar, or unpins it. */
export function toggleMessageActionPin(pins: readonly string[], id: string): string[] {
  return pins.includes(id) ? pins.filter((pinned) => pinned !== id) : [...pins, id];
}

/** Moves a pinned action to `index` (clamped); an id that isn't pinned leaves the list as it is. */
export function moveMessageActionPin(pins: readonly string[], id: string, index: number): string[] {
  const from = pins.indexOf(id);
  if (from < 0) return [...pins];
  const next = pins.filter((pinned) => pinned !== id);
  const to = Math.max(0, Math.min(index, next.length));
  next.splice(to, 0, id);
  return next;
}
