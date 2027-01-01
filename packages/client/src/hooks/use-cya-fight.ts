// React Query: the two requests a Choose Your Action fight makes, and whether its end was already told
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CombatSummary, CyaCommand, CyaView, Message, RulesetLiveStates } from "@marinara-engine/shared";
import { api, ApiError } from "../lib/api-client";
import { parseMessageExtraRecord } from "../lib/chat-message-extra";
import { invalidateChatRecords } from "../lib/chat-keys";
import { generateClientId } from "../lib/utils";
import { useUIStore } from "../stores/ui.store";

export type CyaFightView = CyaView & {
  anchor: string;
  /** The party's ruleset sheets as the fight leaves them. */
  lives?: RulesetLiveStates;
  summary?: CombatSummary;
  earned?: string[];
};

/** Starts the fight of that message, or reads the one saved under it. */
export function useCyaStart() {
  const queryClient = useQueryClient();
  return useMutation({
    // (a request held back while the browser thinks it is offline leaves the waiting screen standing for good)
    networkMode: "always",
    mutationFn: async (from: { chatId: string; anchor: string }) =>
      (
        await api.post<{ fight: CyaFightView }>("/game/cya/start", {
          ...from,
          debugMode: useUIStore.getState().debugMode,
        })
      ).fight,
    // What the fight keeps in the chat, and what a step took out of the bags, shows on the other screens at once.
    onSuccess: (_fight, { chatId }) => void invalidateChatRecords(queryClient, [chatId]),
  });
}

/** Leaves a fight that is still being set up to the story. The fight, where it had begun after all: then it is played. */
export async function leaveCyaSetup(chatId: string, anchor: string): Promise<CyaFightView | null> {
  const leaving = generateClientId();
  for (let tries = 0; tries < 3; tries++)
    try {
      return (await api.post<{ fight: CyaFightView | null }>("/game/cya/leave", { chatId, anchor, leaving })).fight;
    } catch (failed) {
      // Its rules are gone: there is nothing to play, so the story has it. One that was lost is said again.
      if (failed instanceof ApiError) break;
      await new Promise((done) => setTimeout(done, 1000));
    }
  return null;
}

/** Plays one command on the fight as it was seen (`revision`). */
export function useCyaCommand() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (step: { chatId: string; anchor: string; revision: number; command: CyaCommand }) =>
      (await api.post<{ fight: CyaFightView }>("/game/cya/command", step)).fight,
    onSuccess: (_fight, { chatId }) => void invalidateChatRecords(queryClient, [chatId]),
  });
}

/** Whether the story already has this fight's result: it was ended in another tab too. */
export async function cyaResultTold(chatId: string, anchor: string): Promise<boolean> {
  try {
    const latest = await api.get<Message[]>(`/chats/${encodeURIComponent(chatId)}/messages?limit=30`);
    // What stood before a loaded checkpoint was told of a fight that has been taken back.
    const from = latest.findLastIndex(
      (message) =>
        message.id === anchor || parseMessageExtraRecord(message.extra).gameStateAnchor === "checkpoint_restore",
    );
    return latest
      .slice(from + 1)
      .some((message) => message.role === "user" && message.content.includes("[combat_result]"));
  } catch {
    // Not knowing, the result is sent: told twice is better than never.
    return false;
  }
}
