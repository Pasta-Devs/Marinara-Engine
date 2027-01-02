import { useQueries } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { isGamePartyNpcId, type GameNpcVoice, type PresentCharacter } from "@marinara-engine/shared";
import { characterKeys, usePersona } from "../../hooks/use-characters";
import { useUpdateChatMetadata } from "../../hooks/use-chats";
import { useSceneCharacters } from "../../hooks/use-scene-characters";
import { useTTSConfig } from "../../hooks/use-tts";
import { api } from "../../lib/api-client";
import { parseChatMetadata } from "../../lib/chat-display";
import { getChatCharacterIds } from "../../lib/chat-macros";
import { isCardSpeaker, readRpNpcVoices, resolveRpNpcVoice } from "../../lib/rp-npc-voices";
import { isTTSNarratorSpeaker } from "../../lib/tts-dialogue";
import { useChatStore } from "../../stores/chat.store";
import { useGameStateStore } from "../../stores/game-state.store";

const Picker = lazy(() =>
  import("../game/GameVoicePicker").then(({ GameVoicePicker }) => ({ default: GameVoicePicker })),
);

// Two different pickers may save in quick succession. Read the latest chat only after the previous save settles.
const saves = new Map<string, Promise<void>>();

/** Whether NPC voices can be picked in this chat at all, so a card saves no room for a button that never shows. */
export function useRpNpcVoicesAvailable(chatId: string): boolean {
  const { data: config } = useTTSConfig();
  const roleplay = useChatStore((s) => s.activeChat?.id === chatId && s.activeChat.mode === "roleplay");
  return config?.enabled === true && roleplay;
}

export function RpNpcVoicePicker({
  chatId,
  target,
  reply,
  iconClassName,
}: {
  chatId: string;
  target: string | PresentCharacter;
  /** The reply the name was spoken in. In an older one it can mean another NPC than in the scene of now. */
  reply?: { messageId: string; swipeIndex: number };
  iconClassName?: string;
}) {
  const { t } = useTranslation();
  const { data: config } = useTTSConfig();
  const chat = useChatStore((s) => s.activeChat);
  const presentNow = useGameStateStore((s) => (s.current?.chatId === chatId ? s.current.presentCharacters : undefined));
  const isOlder = useGameStateStore(
    (s) => !!reply && (s.current?.messageId !== reply.messageId || s.current.swipeIndex !== reply.swipeIndex),
  );
  const { mutateAsync } = useUpdateChatMetadata({ serialize: true });
  const name = (typeof target === "string" ? target : target.name).trim();
  const available = config?.enabled === true && chat?.id === chatId && chat.mode === "roleplay";
  const { data: ownScene, isLoading } = useSceneCharacters(
    chatId,
    reply?.messageId ?? "",
    reply?.swipeIndex ?? 0,
    available && isOlder,
  );
  // Like playback: without a scene of its own, the one of now is the closest.
  const present = isOlder && ownScene?.length ? ownScene : presentNow;
  // The same cards the open chat has loaded already, so this reads the cache.
  const cards = useQueries({
    queries: (available ? [...new Set([...getChatCharacterIds(chat), chat.personaCharacterId ?? ""])] : [])
      .filter((id) => id && !isGamePartyNpcId(id))
      .map((id) => ({
        queryKey: characterKeys.detail(id),
        queryFn: () => api.get<{ id: string; data?: unknown }>(`/characters/${id}`),
        retry: false,
        staleTime: 5 * 60_000,
      })),
  }).flatMap(({ data }) => (data ? [data] : []));
  const { data: persona } = usePersona(available ? (chat.personaId ?? null) : null, { inChat: true });
  if (!available || isLoading || !name || isTTSNarratorSpeaker(name) || isCardSpeaker(name, cards, persona))
    return null;
  const resolve = (metadata: unknown) =>
    resolveRpNpcVoice(readRpNpcVoices(parseChatMetadata(metadata).rpNpcVoices), present ?? [], target);
  const choice = resolve(chat.metadata);
  if (choice.ambiguous) return null;
  const save = (voice: GameNpcVoice | null) => {
    const pending = (saves.get(chatId) ?? Promise.resolve())
      .then(async () => {
        const current = useChatStore.getState().activeChat;
        if (current?.id !== chatId) throw new Error("Chat changed");
        await mutateAsync({ id: chatId, rpNpcVoices: resolve(current.metadata).update(voice) });
      })
      .catch(() => {
        toast.error(t("ui.characters.voice.saveFailed"));
      })
      .finally(() => {
        if (saves.get(chatId) === pending) saves.delete(chatId);
      });
    saves.set(chatId, pending);
  };
  return (
    <Suspense fallback={null}>
      <Picker
        name={name}
        npc={{ id: typeof target === "string" ? name : target.characterId, name, ttsVoice: choice.voice }}
        iconClassName={iconClassName}
        // Without the speaker extractor, a Roleplay reply is read without Random NPC voices.
        npcPool={config.roleplaySpeakerExtractorEnabled}
        onChange={save}
      />
    </Suspense>
  );
}
