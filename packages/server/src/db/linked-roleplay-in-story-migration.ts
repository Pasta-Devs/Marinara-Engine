import type { DB } from "./connection.js";
import { chats } from "./schema/index.js";
import { logger } from "../lib/logger.js";
import {
  LINKED_ROLEPLAY_IN_STORY_KEY,
  isRoleplayConversationLink,
  isActiveSceneChat,
  oldSwitchesMakeLinkInWorld,
} from "../services/conversation/roleplay-dm-thread.js";
import { createChatsStorage } from "../services/storage/chats.storage.js";
import { parseJsonRecord } from "../utils/large-json.js";

/**
 * Give every Roleplay ↔ Conversation link from before the link had its own choice (#11192) the one it behaved as:
 * part of the story when "Follow roleplay time" or "Allow character DMs" was on. Saved rather than worked out on each
 * read, so turning one of those switches on later no longer changes the link.
 *
 * Runs at every startup and after a profile import, which can bring older links. One that has the choice is left alone.
 */
export async function saveLinkedRoleplayChoices(db: DB) {
  const storage = createChatsStorage(db);
  const rows = await db
    .select({ id: chats.id, mode: chats.mode, connectedChatId: chats.connectedChatId, metadata: chats.metadata })
    .from(chats);
  const byId = new Map(rows.map((row) => [row.id, row]));
  let saved = 0;
  let failed = 0;
  for (const conversation of rows) {
    const roleplay = conversation.connectedChatId ? byId.get(conversation.connectedChatId) : undefined;
    if (!roleplay || !isRoleplayConversationLink(roleplay, conversation) || isActiveSceneChat(roleplay)) continue;
    if (typeof parseJsonRecord(conversation.metadata)[LINKED_ROLEPLAY_IN_STORY_KEY] === "boolean") continue;
    const inStory = oldSwitchesMakeLinkInWorld(roleplay, conversation);
    try {
      let filledIn = false;
      await storage.patchMetadata(
        conversation.id,
        (current) => {
          // After an import the app is in use, so a choice may have been made since the rows were read.
          filledIn = typeof current[LINKED_ROLEPLAY_IN_STORY_KEY] !== "boolean";
          return filledIn ? { [LINKED_ROLEPLAY_IN_STORY_KEY]: inStory } : {};
        },
        { touchUpdatedAt: false },
      );
      if (filledIn) saved += 1;
    } catch (error) {
      failed += 1;
      logger.warn(
        error,
        "[linked-chats] Could not save the link choice of chat %s; retrying next startup",
        conversation.id,
      );
    }
  }
  if (saved || failed) logger.info({ saved, failed }, "[linked-chats] Saved the choice of older Roleplay links");
  return { saved, failed };
}
