// Chat settings › Memory Recall: Memory as one choice, Off / Simple / Advanced (p2-02), on the two fields the two old
// switches wrote. Kept here, free of React, so the regression runs it.

export type MemoryMode = "off" | "simple" | "advanced";

export interface MemoryModeState {
  /** Advanced Memory Recall exists in this chat's mode (Roleplay and Game). */
  advancedAvailable: boolean;
  /** `advancedMemory.enabled`. */
  advancedEnabled: boolean;
  /** `enableMemoryRecall` as stored; unset means the mode's default. */
  enableMemoryRecall: unknown;
  /** Memory Recall's default while unset: on in Conversation and in an active scene. */
  simpleByDefault: boolean;
}

/** The chat's memory mode. Advanced wins when an older chat has both on, as it does when a reply is made. */
export function memoryModeOf(state: MemoryModeState): MemoryMode {
  if (state.advancedAvailable && state.advancedEnabled) return "advanced";
  const simple = state.enableMemoryRecall !== undefined ? state.enableMemoryRecall === true : state.simpleByDefault;
  return simple ? "simple" : "off";
}

/**
 * The saves a pick makes, as the old switches made them: `advancedEnabled` goes to Advanced Memory's settings, and
 * `enableMemoryRecall` to the chat's metadata. Simple turns Memory Recall on, and that save turns Advanced off in the
 * same write (chats.storage exclusiveMemoryRecallPatch); Advanced turns it on, which turns Memory Recall off; Off
 * turns off whichever is on. Nothing else changes, and memories either one prepared are kept.
 */
export function memoryModeSaves(
  next: MemoryMode,
  state: MemoryModeState,
): { advancedEnabled?: boolean; enableMemoryRecall?: boolean } {
  const current = memoryModeOf(state);
  if (next === current) return {};
  if (next === "advanced") return state.advancedAvailable ? { advancedEnabled: true } : {};
  if (next === "simple") return { enableMemoryRecall: true };
  return {
    ...(state.advancedAvailable && state.advancedEnabled ? { advancedEnabled: false } : {}),
    // Written when Advanced was on too: Memory Recall left unset can mean on by default.
    ...(state.enableMemoryRecall !== false ? { enableMemoryRecall: false } : {}),
  };
}
