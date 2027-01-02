// Zustand Store: Choose Your Action Slice
// Which story message's fight is open. The fight itself is the server's; the screen reads it from there.
import { create } from "zustand";

interface CyaFightState {
  open: { chatId: string; anchor: string } | null;
}

export const useCyaFightStore = create<CyaFightState>(() => ({ open: null }));

export const openCyaFight = (chatId: string, anchor: string) =>
  useCyaFightStore.setState((now) =>
    now.open?.chatId === chatId && now.open.anchor === anchor ? now : { open: { chatId, anchor } },
  );

export const closeCyaFight = (chatId: string | null) =>
  useCyaFightStore.setState((now) => (now.open && now.open.chatId === chatId ? { open: null } : now));
