import type { FastifyInstance } from "fastify";
import { createChatFolderSchema, moveChatToFolderSchema } from "@marinara-engine/shared";
import { createChatFoldersStorage } from "../services/storage/chat-folders.storage.js";
import { createChatsStorage } from "../services/storage/chats.storage.js";
import { registerFolderCrudRoutes } from "./folder-routes.shared.js";
import { notFound } from "../utils/not-found.js";

export async function chatFoldersRoutes(app: FastifyInstance) {
  const storage = createChatFoldersStorage(app.db);
  const chatsStorage = createChatsStorage(app.db);

  registerFolderCrudRoutes(app, createChatFolderSchema, storage);

  // Move a chat into (or out of) a folder
  app.post("/move-chat", async (req, reply) => {
    const { chatId, folderId } = moveChatToFolderSchema.parse(req.body);
    // Validate folder exists if non-null
    if (folderId) {
      const folder = await storage.getById(folderId);
      if (!folder) return notFound(reply, "Folder not found");
    }
    // Propagate the folder to every branch in the group so later branch
    // creation/deletion doesn't drop the tree back into Uncategorized.
    const chat = await chatsStorage.setFolderForChat(chatId, folderId);
    return reply.send(chat);
  });
}
