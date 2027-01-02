import { useMemo } from "react";
import { greetingTitleOf, hasGreetingTags } from "../lib/character-greetings";
import { useMessageSwipes } from "./use-chats";

export const isGeneratedSwipe = (extra: unknown) => {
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
    const written = enabled ? (data ?? []).filter((swipe) => !isGeneratedSwipe(swipe.extra)) : [];
    // The same card-wide rule as the list: a single bracketed opener such as `[OOC]` is text, not a tag.
    const tagged = hasGreetingTags(written.map((swipe) => swipe.content));
    const titled = written.filter((swipe) => greetingTitleOf(swipe.content, tagged)).length;
    return { several: written.length > 1, tagged, mostlyTitled: titled * 2 > written.length };
  }, [data, enabled]);
}
