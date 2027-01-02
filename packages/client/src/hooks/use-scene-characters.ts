import { useQuery } from "@tanstack/react-query";
import { chatKeys } from "../lib/chat-keys";
import { fetchSceneCharacters } from "../lib/tts-roleplay-speaker-extractor";

/** Who was in the scene at one reply and swipe, for an older message whose NPCs are not the ones of now. */
export function useSceneCharacters(chatId: string, messageId: string, swipeIndex: number, enabled: boolean) {
  return useQuery({
    queryKey: chatKeys.sceneCharacters(chatId, messageId, swipeIndex),
    queryFn: () => fetchSceneCharacters(chatId, messageId, swipeIndex),
    enabled,
    retry: false,
    staleTime: 5 * 60_000,
  });
}
