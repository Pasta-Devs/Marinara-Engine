// ──────────────────────────────────────────────
// Ultrawide: a chat's latest turns, drawn with the real message components
//
// Used by the Settings live preview (the last chat, redrawn as Appearance settings change) and by Home's
// Continue panel. Messages are read-only here: no message buttons, no swipes, nothing is sent.
// With no chat (a new install), a fixed sample stands in so the preview still shows the current look.
// ──────────────────────────────────────────────
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { normalizeAvatarCrop, type Message } from "@marinara-engine/shared";
import { useChat, useChatMessagePeek } from "../../../hooks/use-chats";
import { useCharacterSummaries, usePersonas } from "../../../hooks/use-characters";
import { useUIStore } from "../../../stores/ui.store";
import { ChatMessage } from "../../chat/ChatMessage";
import { ConversationMessage } from "../../chat/ConversationMessage";
import type { CharacterMap, PersonaInfo } from "../../chat/chat-area.types";

export type PreviewMode = "roleplay" | "conversation";

const SAMPLE_CHARACTER_ID = "uw-preview-character";

function sampleMessage(id: string, role: Message["role"], content: string, minutesAgo: number): Message {
  return {
    id,
    chatId: "uw-preview",
    role,
    characterId: role === "assistant" ? SAMPLE_CHARACTER_ID : null,
    content,
    activeSwipeIndex: 0,
    swipeCount: 1,
    createdAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    extra: { displayText: null, isGenerated: role === "assistant", tokenCount: null, generationInfo: null },
  };
}

/** The fixed sample: a short exchange with narration, dialogue and emphasis, so text colours show. */
export function useSampleTurns(mode: PreviewMode) {
  const { t } = useTranslation();
  return useMemo(() => {
    const messages =
      mode === "roleplay"
        ? [
            sampleMessage("uw-s1", "user", t("ultrawide.preview.sample.rpUser"), 3),
            sampleMessage("uw-s2", "assistant", t("ultrawide.preview.sample.rpReply"), 2),
          ]
        : [
            sampleMessage("uw-s1", "user", t("ultrawide.preview.sample.convoUser"), 3),
            sampleMessage("uw-s2", "assistant", t("ultrawide.preview.sample.convoReply"), 2),
          ];
    const characterMap: CharacterMap = new Map([
      [SAMPLE_CHARACTER_ID, { name: t("ultrawide.preview.sample.character"), avatarUrl: null }],
    ]);
    const personaInfo: PersonaInfo = { name: t("ultrawide.preview.sample.you") };
    return { messages, characterMap, personaInfo };
  }, [mode, t]);
}

/** A real chat's latest `limit` messages, its characters and its persona, ready for the message components. */
export function useChatTurns(chatId: string | null, limit: number) {
  const { data: chat } = useChat(chatId);
  const peek = useChatMessagePeek(chatId, limit, !!chatId);
  const { data: summaries } = useCharacterSummaries(chat?.characterIds ?? [], !!chat);
  const { data: personas } = usePersonas(!!chat);
  const characterMap = useMemo<CharacterMap>(() => {
    const map: CharacterMap = new Map();
    for (const summary of Array.isArray(summaries) ? summaries : [])
      map.set(summary.id, {
        name: summary.name,
        avatarUrl: summary.avatarUrl,
        avatarCrop: normalizeAvatarCrop(summary.avatarCrop),
      });
    return map;
  }, [summaries]);
  const personaInfo = useMemo<PersonaInfo | undefined>(() => {
    const persona =
      (chat?.personaId ? personas?.find((row) => row.id === chat.personaId) : undefined) ??
      personas?.find((row) => row.isActive);
    if (!persona) return undefined;
    return {
      id: persona.id,
      source: "persona",
      name: persona.name,
      convoDisplayName: persona.convoDisplayName,
      avatarUrl: persona.avatarPath ?? undefined,
      avatarCrop: normalizeAvatarCrop(persona.avatarCrop),
      nameColor: persona.nameColor || undefined,
      dialogueColor: persona.dialogueColor || undefined,
      boxColor: persona.boxColor || undefined,
      nameAliases: persona.nameAliases,
    };
  }, [chat?.personaId, personas]);
  return {
    chat: chat ?? null,
    messages: Array.isArray(peek.data) ? peek.data : null,
    loading: !!chatId && peek.isLoading,
    refetch: peek.refetch,
    characterMap,
    personaInfo,
  };
}

/** Draws messages with the chat's own components, read-only. */
export function ChatTurns({
  mode,
  messages,
  characterMap,
  personaInfo,
  chatCharacterIds,
}: {
  mode: PreviewMode;
  messages: Message[];
  characterMap: CharacterMap;
  personaInfo?: PersonaInfo;
  chatCharacterIds?: string[];
}) {
  const conversationMessageStyle = useUIStore((state) => state.conversationMessageStyle);
  const ids = chatCharacterIds ?? Array.from(characterMap.keys());
  if (mode === "conversation")
    return (
      <div className="uw-turns uw-turns--conversation" data-component="Ultrawide.ChatTurns">
        {messages.map((message, index) => (
          <ConversationMessage
            key={message.id}
            message={message as never}
            isGrouped={index > 0 && messages[index - 1]?.role === message.role}
            hideActions
            characterMap={characterMap}
            personaInfo={personaInfo}
            chatCharacterIds={ids}
            messageStyle={conversationMessageStyle}
            messageIndex={index + 1}
            messageOrderIndex={index}
            messageDepth={messages.length - 1 - index}
          />
        ))}
      </div>
    );
  return (
    <div className="uw-turns uw-turns--roleplay" data-component="Ultrawide.ChatTurns">
      {messages.map((message, index) => (
        <div key={message.id}>
          <ChatMessage
            message={message}
            characterMap={characterMap}
            personaInfo={personaInfo}
            chatMode="roleplay"
            chatCharacterIds={ids}
            messageIndex={index + 1}
            messageOrderIndex={index}
            messageDepth={messages.length - 1 - index}
          />
        </div>
      ))}
    </div>
  );
}
