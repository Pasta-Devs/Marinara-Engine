// Chats and messages as the app loads them: older messages hydrated, chats normalized for the response, chats sorted
// by recent activity, generation waiting for pending chat metadata saves, a queued metadata save kept in the cached
// chat until its own answer, message page cursors, and a chat's newest page loading while the store is still writing
// to disk.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Message } from "../../../packages/shared/src/types/chat.js";
import {
  trackChatMetadataSave,
  waitForPendingChatMetadataSaves,
} from "../../../packages/client/src/lib/chat-metadata-save-barrier.js";
import {
  compareChatsByActivityDesc,
  compareChatsByCreatedAtAsc,
  compareChatsByCreatedAtDesc,
} from "../../../packages/client/src/lib/chat-recency.js";
import {
  CHAT_LIST_OMITTED_METADATA_KEYS,
  chatListQueryError,
  normalizeChatForResponse,
  omitChatListMetadata,
  pageChatList,
} from "../../../packages/server/src/services/chats/chat-records.js";
import { normalizeHydratedMessage } from "../../../packages/client/src/lib/message-hydration.js";

assert.deepEqual(
  normalizeHydratedMessage({
    id: "legacy-reactions",
    chatId: "chat-legacy",
    role: "assistant",
    content: { reactions: [{ emoji: "💖", count: 1 }] },
    createdAt: "2026-08-09T00:00:00.000Z",
  } as unknown as Message),
  {
    id: "legacy-reactions",
    chatId: "chat-legacy",
    role: "assistant",
    content: "",
    extra: {
      displayText: null,
      isGenerated: true,
      tokenCount: null,
      generationInfo: null,
      reactions: [{ emoji: "💖", count: 1 }],
    },
    createdAt: "2026-08-09T00:00:00.000Z",
    activeSwipeIndex: 0,
  },
);
assert.deepEqual(
  normalizeChatForResponse({
    id: "fresh-chat",
    characterIds: '["character-a","character-b"]',
    metadata: '{"tags":["saved-tag"],"gameNpcs":[]}',
  }),
  {
    id: "fresh-chat",
    characterIds: ["character-a", "character-b"],
    metadata: { tags: ["saved-tag"], gameNpcs: [] },
    personaCharacterId: null,
  },
  "Fresh chat responses must expose parsed tags and character IDs",
);
const olderActiveChat = {
  id: "older-active",
  createdAt: "2026-01-01T00:00:00.000Z",
  lastMessageAt: "2026-07-31T10:00:00.000Z",
};
const newerIdleChat = {
  id: "newer-idle",
  createdAt: "2026-07-30T00:00:00.000Z",
  lastMessageAt: "2026-07-30T01:00:00.000Z",
};
assert.deepEqual(
  [newerIdleChat, olderActiveChat].sort(compareChatsByActivityDesc).map((chat) => chat.id),
  ["older-active", "newer-idle"],
  "Recent chat sorting must use last-message activity",
);
assert.deepEqual(
  [olderActiveChat, newerIdleChat].sort(compareChatsByCreatedAtDesc).map((chat) => chat.id),
  ["newer-idle", "older-active"],
  "Newest chat sorting must use creation time",
);
assert.deepEqual(
  [newerIdleChat, olderActiveChat].sort(compareChatsByCreatedAtAsc).map((chat) => chat.id),
  ["older-active", "newer-idle"],
  "Oldest chat sorting must use creation time",
);
const metadataSaveOrder: string[] = [];
let releaseFirstMetadataSave!: () => void;
const firstMetadataSaveBlocker = new Promise<void>((resolve) => {
  releaseFirstMetadataSave = resolve;
});
const firstMetadataSave = trackChatMetadataSave("chat-prose-swipe", async () => {
  await firstMetadataSaveBlocker;
  metadataSaveOrder.push("first");
});
const secondMetadataSave = trackChatMetadataSave("chat-prose-swipe", async () => {
  metadataSaveOrder.push("second");
});
let metadataWaitFinished = false;
const pendingMetadataWait = waitForPendingChatMetadataSaves("chat-prose-swipe").then(() => {
  metadataWaitFinished = true;
});
assert.equal(metadataWaitFinished, false, "swipe generation should remain blocked while preferences are saving");
releaseFirstMetadataSave();
await Promise.all([firstMetadataSave, secondMetadataSave, pendingMetadataWait]);
assert.deepEqual(metadataSaveOrder, ["first", "second"]);

{
  // #10944: a queued metadata save's change stays in the cached chat while it waits. Game NPC saves take their place in
  // the queue first and their version only when sent, so a window layout queued behind them has an older version
  // than their answers, which do not have the layout yet.
  const stored = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key),
    },
  });
  const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
  const React = requireClient("react");
  const { renderToStaticMarkup } = requireClient("react-dom/server");
  const { QueryClient, QueryClientProvider } =
    await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js");
  const { chatKeys, useUpdateChatMetadata } = await import("../../../packages/client/src/hooks/use-chats.js");
  const { api } = await import("../../../packages/client/src/lib/api-client.js");
  const queryClient = new QueryClient();
  let npcSave!: ReturnType<typeof useUpdateChatMetadata>;
  let layoutSave!: ReturnType<typeof useUpdateChatMetadata>;
  function Probe() {
    npcSave = useUpdateChatMetadata();
    layoutSave = useUpdateChatMetadata({ serialize: true });
    return null;
  }
  renderToStaticMarkup(React.createElement(QueryClientProvider, { client: queryClient }, React.createElement(Probe)));
  // The server, which answers each save with every key it has saved so far.
  const chatId = "game-layout-queue";
  const saved: Record<string, unknown> = { windowLayout: null, gameNpcs: [] };
  const sent: Array<{ body: Record<string, unknown>; answer: () => void }> = [];
  api.patch = ((_path: string, body: Record<string, unknown>) =>
    new Promise((resolve) => {
      sent.push({
        body,
        answer: () => {
          Object.assign(saved, body);
          resolve({ id: chatId, metadata: { ...saved }, updatedAt: "2026-12-16T00:00:00.000Z" });
        },
      });
    })) as typeof api.patch;
  queryClient.setQueryData(chatKeys.detail(chatId), {
    id: chatId,
    metadata: { ...saved },
    updatedAt: "2026-12-16T00:00:00.000Z",
  });
  const cachedMetadata = () =>
    (queryClient.getQueryData(chatKeys.detail(chatId)) as { metadata: Record<string, unknown> }).metadata;
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const answerNext = async () => {
    await settle();
    sent.shift()!.answer();
    await settle();
  };

  const layout = { version: 1, windows: { "control:session": { minimized: false } } };
  const firstNpc = trackChatMetadataSave(chatId, () => npcSave.mutateAsync({ id: chatId, gameNpcs: ["Mira"] }));
  const secondNpc = trackChatMetadataSave(chatId, () =>
    npcSave.mutateAsync({ id: chatId, gameNpcs: ["Mira", "Oren"] }),
  );
  const layoutSaved = layoutSave.mutateAsync({ id: chatId, windowLayout: layout });
  await settle();
  assert.deepEqual(cachedMetadata().windowLayout, layout, "the layout shows while its save waits");
  await answerNext();
  await answerNext();
  assert.deepEqual(sent[0]?.body, { windowLayout: layout }, "the layout save is sent after both NPC saves");
  assert.deepEqual(
    cachedMetadata().windowLayout,
    layout,
    "NPC saves answered before the layout is saved leave the waiting layout in the cached chat",
  );
  assert.deepEqual(cachedMetadata().gameNpcs, ["Mira", "Oren"], "the NPC saves' own answers still land");
  await answerNext();
  await Promise.all([firstNpc, secondNpc, layoutSaved]);
  assert.deepEqual(cachedMetadata(), { windowLayout: layout, gameNpcs: ["Mira", "Oren"] });

  // Once the layout is saved, an answer sets it again: a newer copy from the server replaces the cached one.
  const movedLayout = { version: 1, windows: { "control:session": { minimized: true } } };
  const npcAfter = npcSave.mutateAsync({ id: chatId, gameNpcs: ["Mira"] });
  await settle();
  saved.windowLayout = movedLayout;
  await answerNext();
  await npcAfter;
  assert.deepEqual(cachedMetadata().windowLayout, movedLayout, "an answer sets a key no save is waiting to change");
}

{
  const { parseMessageCursor } = await import("../../../packages/server/src/services/storage/chats.storage.js");
  assert.deepEqual(parseMessageCursor("2026-08-09T12:00:00.000Z|message%7C42"), {
    createdAt: "2026-08-09T12:00:00.000Z",
    id: "message|42",
  });
  assert.equal(parseMessageCursor("2026-08-09T12:00:00.000Z"), null, "bare timestamps are not cursors");
  assert.equal(parseMessageCursor("not-a-date|42"), null, "cursor timestamps must be valid");
  assert.equal(parseMessageCursor("2026-08-09T12:00:00.000Z|%"), null, "cursor ids must be valid URI components");
}

{
  // GET /chats leaves heavy metadata out (#10579); every other key reaches the list, and the chat keeps its own.
  const metadata: Record<string, unknown> = {
    summaryEntries: [{ id: "entry-1", content: "A long recap." }],
    summary: "The old rolling summary.",
    archivedCharacterSnapshots: { "char-1": { name: "Ada" } },
    spatialSharedWorldLink: { worldId: "world-1" },
    multiplayer: null,
    autonomousMessages: true,
    windowLayout: { chat: { x: 0 } },
  };
  const listed = omitChatListMetadata(metadata);
  for (const key of CHAT_LIST_OMITTED_METADATA_KEYS) {
    assert.equal(Object.hasOwn(listed, key), false, `the list leaves out ${key}`);
  }
  assert.deepEqual(listed, { multiplayer: null, autonomousMessages: true, windowLayout: { chat: { x: 0 } } });
  assert.equal(Array.isArray(metadata.summaryEntries), true, "the chat's own metadata keeps its summaries");
}

{
  // GET /chats paging: no query keeps the whole list; a page never splits chats with one updatedAt.
  const list = ["05", "04", "03", "03", "03", "02", "01"].map((day, index) => ({
    id: `chat-${index}`,
    updatedAt: `2026-08-${day}T00:00:00.000Z`,
  }));
  const ids = (rows: typeof list) => rows.map((row) => row.id);
  assert.deepEqual(ids(pageChatList(list, {})), ids(list), "no paging query returns every chat");
  assert.deepEqual(ids(pageChatList(list, { limit: "2" })), ["chat-0", "chat-1"]);
  const second = pageChatList(list, { limit: "2", before: "2026-08-04T00:00:00.000Z" });
  assert.deepEqual(ids(second), ["chat-2", "chat-3", "chat-4"], "a page keeps same-time chats together");
  const third = pageChatList(list, { limit: "2", before: second.at(-1)!.updatedAt });
  assert.deepEqual(ids(third), ["chat-5", "chat-6"], "the next page continues after the tie");
  assert.deepEqual(ids(pageChatList(list, { limit: "nope" })), ids(list), "a bad limit is ignored");
  assert.equal(chatListQueryError({}), null, "no query is valid");
  assert.equal(chatListQueryError({ limit: "40", before: "2026-08-04T00:00:00.000Z" }), null);
  for (const limit of ["0", "-1", "abc", "10abc", "1e9", ""])
    assert.ok(chatListQueryError({ limit }), `limit=${limit} is rejected`);
  for (const before of ["2026", "Jan 1 2026", "2026-08-09T14:00:00+02:00", "nope"]) {
    assert.ok(chatListQueryError({ before }), `before=${before} is rejected`);
  }
}

{
  // #10105: a chat's newest page loads while a disk flush is still writing. As a transaction it queued behind the
  // flush (or any transaction ahead of it), and a Game chat stayed on its loading spinner.
  const dataDir = mkdtempSync(join(tmpdir(), "marinara-page-during-flush-"));
  // The store reads FILE_STORAGE_DIR when it is created. DATA_DIR was fixed when chats.routes.js loaded above.
  process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
  const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
  const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
  const { chats, messages } = await import("../../../packages/server/src/db/schema/index.js");
  const { eq } = await import("../../../packages/server/src/db/file-query.js");
  let releaseTransaction = () => {};
  let releaseWrite!: () => void;
  const writeHeld = new Promise<void>((resolve) => {
    releaseWrite = resolve;
  });
  let writeStarted!: () => void;
  const flushWriting = new Promise<string>((resolve) => {
    writeStarted = () => resolve("writing");
  });
  let holdWrites = false;
  const db = await createFileNativeDB({
    beforeTableWrite: async () => {
      if (!holdWrites) return;
      writeStarted();
      await writeHeld;
    },
  });
  // Settles with `timedOut` after 1 s, and clears its timer so the process does not linger.
  const within1s = async (promise: Promise<unknown>, timedOut: string) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([promise, new Promise((resolve) => (timer = setTimeout(resolve, 1_000, timedOut)))]);
    } finally {
      clearTimeout(timer);
    }
  };
  try {
    await db.insert(chats).values({ id: "flushing-chat", name: "Flushing", mode: "game" });
    await db.insert(messages).values({
      id: "flushing-message",
      chatId: "flushing-chat",
      role: "assistant",
      content: "The bridge creaks.",
      createdAt: "2026-12-02T12:44:38.000Z",
    });
    holdWrites = true;
    const flush = db._fileStore.flush();
    assert.equal(await within1s(flushWriting, "no write"), "writing");
    const page = createChatsStorage(db)
      .listMessagesPaginated("flushing-chat", 20)
      .then((rows) => rows.map((row) => row.id));
    assert.deepEqual(
      await within1s(page, "still waiting for the flush"),
      ["flushing-message"],
      "the newest page must not wait for a disk flush in progress",
    );
    releaseWrite();
    await flush;

    // A page read while a transaction that removed the chat's messages is still open, before it rolls back: the
    // page and its cursor see the committed rows, so the newest page keeps them and an older page neither fails
    // nor skips one. A page that waited for the transaction would time out here.
    await db.insert(messages).values({
      id: "older-message",
      chatId: "flushing-chat",
      role: "user",
      content: "Cross it.",
      createdAt: "2026-12-02T12:44:37.000Z",
    });
    const transactionHeld = new Promise<void>((resolve) => (releaseTransaction = resolve));
    let removed!: (value: string) => void;
    const messagesRemoved = new Promise<string>((resolve) => (removed = resolve));
    const rolledBack = db
      .transaction(async (tx) => {
        await tx.delete(messages).where(eq(messages.chatId, "flushing-chat"));
        removed("removed");
        await transactionHeld;
        throw new Error("rolled back");
      })
      .then(
        () => "committed",
        (error: Error) => error.message,
      );
    assert.equal(await within1s(messagesRemoved, "not removed"), "removed");
    const storage = createChatsStorage(db);
    const pageIds = (before?: string) =>
      storage.listMessagesPaginated("flushing-chat", 20, before).then((rows) => rows.map((row) => row.id));
    assert.deepEqual(
      await within1s(pageIds(), "waited for the transaction"),
      ["older-message", "flushing-message"],
      "the newest page shows committed rows while a transaction that removed them is open",
    );
    assert.deepEqual(
      await within1s(pageIds("2026-12-02T12:44:38.000Z|flushing-message"), "waited for the transaction"),
      ["older-message"],
      "an older page accepts a cursor the open transaction removed and returns the rows before it",
    );
    releaseTransaction();
    assert.equal(await rolledBack, "rolled back");
    assert.deepEqual(await pageIds(), ["older-message", "flushing-message"], "the rollback restored both messages");
  } finally {
    releaseTransaction();
    releaseWrite();
    await db._fileStore.close();
    rmSync(dataDir, { recursive: true, force: true });
  }
}
