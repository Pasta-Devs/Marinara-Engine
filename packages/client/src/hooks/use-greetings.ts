import { useMemo } from "react";
import { greetingTitleOf } from "../lib/character-greetings";
import { useMessageSwipes } from "./use-chats";

const isGenerated = (extra: unknown) => {
  try {
    const parsed = typeof extra === "string" ? JSON.parse(extra) : extra;
    return !!(parsed as { generationInfo?: unknown } | null)?.generationInfo;
  } catch {
    return false;
  }
};

/**
 * What is known about a first message's written greetings. Regenerated replies are swipes too, so they
 * are left out: a card with one greeting never counts as having several.
 */
export function useWrittenGreetings(chatId: string, messageId: string, enabled: boolean) {
  const { data } = useMessageSwipes(chatId, messageId, enabled);
  return useMemo(() => {
    const written = enabled ? (data ?? []).filter((swipe) => !isGenerated(swipe.extra)) : [];
    const titled = written.filter((swipe) => greetingTitleOf(swipe.content)).length;
    return { several: written.length > 1, mostlyTitled: titled * 2 > written.length };
  }, [data, enabled]);
}
