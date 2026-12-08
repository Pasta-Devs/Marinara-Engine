// ──────────────────────────────────────────────
// Conversation: a reply whose lines are still being shown one by one
// ──────────────────────────────────────────────
// Classic Conversation shows a saved reply's lines with a pause between them, after the stream has ended. Until the
// last line shows, the reply is still coming for the person reading it: the message box keeps Stop (p11-04), and
// Stop shows the rest at once instead of letting lines keep appearing.
import { create } from "zustand";

type ConversationRevealState = {
  /** Chats with lines still waiting to show. */
  revealing: Record<string, true>;
  /** Bumped by Stop: the chat's view shows every waiting line now. */
  flushRequests: Record<string, number>;
  setRevealing: (chatId: string, revealing: boolean) => void;
  flush: (chatId: string) => void;
};

export const useConversationRevealStore = create<ConversationRevealState>((set) => ({
  revealing: {},
  flushRequests: {},
  setRevealing: (chatId, revealing) =>
    set((state) => {
      if (!!state.revealing[chatId] === revealing) return state;
      const next = { ...state.revealing };
      if (revealing) next[chatId] = true;
      else delete next[chatId];
      return { revealing: next };
    }),
  flush: (chatId) =>
    set((state) =>
      state.revealing[chatId]
        ? { flushRequests: { ...state.flushRequests, [chatId]: (state.flushRequests[chatId] ?? 0) + 1 } }
        : state,
    ),
}));

/** Whether this chat still has reply lines waiting to show. */
export function useConversationRevealing(chatId: string | null | undefined): boolean {
  return useConversationRevealStore((state) => (chatId ? state.revealing[chatId] === true : false));
}
