import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Smartphone } from "lucide-react";
import type { CharacterMap, MessageWithSwipes } from "./chat-area.types";
import { StoryPhone } from "./StoryPhone";

const OpenPhone = createContext<((messageId: string | null) => void) | null>(null);

export interface StoryPhoneHistory {
  chatId: string;
  messages: MessageWithSwipes[] | undefined;
  characterMap: CharacterMap;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
}

// Keep one phone above the virtualized rows. Scrolling the original text out of view must not close it.
export function StoryPhoneScope({ children, ...history }: StoryPhoneHistory & { children: ReactNode }) {
  const { chatId } = history;
  const [phone, setPhone] = useState<{ chatId: string; start: string | null }>();
  const open = useCallback((start: string | null) => setPhone({ chatId, start }), [chatId]);
  // Close on a chat switch without remounting the composer and the rest of the Roleplay.
  if (phone && phone.chatId !== chatId) setPhone(undefined);
  return (
    <OpenPhone.Provider value={open}>
      {children}
      {phone?.chatId === chatId && <StoryPhone {...history} start={phone.start} onClose={() => setPhone(undefined)} />}
    </OpenPhone.Provider>
  );
}

export function useOpenStoryPhone() {
  return useContext(OpenPhone);
}

export function StoryInboxButton() {
  const open = useOpenStoryPhone();
  const { t } = useTranslation();
  if (!open) return null;
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      className="flex min-h-11 items-center gap-2 self-start rounded-xl bg-[var(--primary)]/10 px-3 text-sm font-medium text-[var(--foreground)] hover:bg-[var(--primary)]/15"
      onClick={() => open(null)}
    >
      <Smartphone size="1rem" aria-hidden />
      {t("roleplay.phone.browse")}
    </button>
  );
}
