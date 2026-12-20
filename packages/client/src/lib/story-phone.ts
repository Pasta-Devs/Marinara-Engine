import {
  getRoleplayDmReply,
  getRoleplayPersonaDm,
  readRoleplayPersonaDmText,
  type Message,
} from "@marinara-engine/shared";
import { parseMessageExtraRecord } from "./chat-message-extra";

export interface StoryText {
  id: string;
  sent: boolean;
  name: string;
  characterId: string | null;
  text: string;
}

export interface StoryThread {
  key: string;
  chatId: string;
  private: boolean;
  texts: StoryText[];
}

/** Read the story's own /dm rows, never the linked Conversation or out-of-character messages. */
export function storyThreads(chatId: string, rows: readonly Message[]): StoryThread[] {
  const threads = new Map<string, StoryThread>();
  for (const row of rows) {
    if (row.chatId !== chatId || row.role !== "system") continue;
    const extra = parseMessageExtraRecord(row.extra);
    if (extra.hiddenFromUser === true) continue;
    const reply = getRoleplayDmReply(extra);
    const dm = reply ?? getRoleplayPersonaDm(extra);
    if (!dm?.chatId) continue;
    // A linked group shares a destination. Private chats stay separate even for the same character.
    const key = (dm.private ? "private:" : "linked:") + dm.chatId;
    const thread: StoryThread = threads.get(key) ?? { key, chatId: dm.chatId, private: dm.private, texts: [] };
    thread.texts.push({
      id: row.id,
      sent: !reply,
      name: dm.characterName,
      characterId: dm.characterId,
      text: readRoleplayPersonaDmText(row.content),
    });
    // The last activity determines the inbox order. Rows arrive in transcript order.
    threads.delete(key);
    threads.set(key, thread);
  }
  return [...threads.values()].reverse();
}
