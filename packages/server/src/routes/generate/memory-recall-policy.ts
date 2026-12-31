import { normalizeAdvancedMemorySettings } from "@marinara-engine/shared";
import type { AgentInjection } from "../../services/agents/agent-pipeline.js";

/**
 * Whether a chat's own Memory Recall is on: its switch, else the default for its kind (on in Conversation and in an
 * active scene). Advanced Memory replaces it in Roleplay and Game chats.
 */
export function isMemoryRecallOn(chatMode: string, chatMeta: Record<string, unknown>): boolean {
  const canUseAdvancedMemory = chatMode === "roleplay" || chatMode === "game";
  if (canUseAdvancedMemory && normalizeAdvancedMemorySettings(chatMeta.advancedMemory).enabled) return false;
  if (chatMeta.enableMemoryRecall !== undefined) return chatMeta.enableMemoryRecall === true;
  return chatMode === "conversation" || chatMeta.sceneStatus === "active";
}

/**
 * Decide where a turn's recalled memories go (#8359). An active Long-term memory package
 * replaces the built-in `memory_chunks` recall in the main prompt, regenerated turns included,
 * and its text goes in the conversation `memories` slot when the preset has one.
 */
export function resolveMemoryRecallPolicy(input: { longTermMemoryActive: boolean; memoriesSlot: boolean }): {
  builtInRecall: boolean;
  longTermMemoryPlacement: "memories-slot" | "agent" | "none";
} {
  if (!input.longTermMemoryActive) return { builtInRecall: true, longTermMemoryPlacement: "none" };
  return { builtInRecall: false, longTermMemoryPlacement: input.memoriesSlot ? "memories-slot" : "agent" };
}

/** On a slot-mode regenerate, cached Long-term memory notes fill the slot and stay out of the runtime-section replay. */
export function splitCachedLongTermMemory(injections: AgentInjection[]): {
  slotText: string;
  replay: AgentInjection[];
} {
  return {
    slotText: injections
      .filter((injection) => injection.agentType === "long-term-memory")
      .map((injection) => injection.text)
      .join("\n\n"),
    replay: injections.filter((injection) => injection.agentType !== "long-term-memory"),
  };
}
