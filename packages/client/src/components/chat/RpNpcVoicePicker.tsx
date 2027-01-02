import { lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { GameNpcVoice, PresentCharacter } from "@marinara-engine/shared";
import { useUpdateChatMetadata } from "../../hooks/use-chats";
import { useTTSConfig } from "../../hooks/use-tts";
import { parseChatMetadata } from "../../lib/chat-display";
import { readRpNpcVoices, resolveRpNpcVoice } from "../../lib/rp-npc-voices";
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
  iconClassName,
}: {
  chatId: string;
  target: string | PresentCharacter;
  iconClassName?: string;
}) {
  const { t } = useTranslation();
  const { data: config } = useTTSConfig();
  const chat = useChatStore((s) => s.activeChat);
  const present = useGameStateStore((s) => (s.current?.chatId === chatId ? s.current.presentCharacters : undefined));
  const { mutateAsync } = useUpdateChatMetadata({ serialize: true });
  const name = (typeof target === "string" ? target : target.name).trim();
  if (!config?.enabled || chat?.id !== chatId || chat.mode !== "roleplay" || !name || isTTSNarratorSpeaker(name))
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
