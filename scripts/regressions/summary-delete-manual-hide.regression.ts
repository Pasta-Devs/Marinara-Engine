import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// A summary saved with "Hide summarised messages" off hid nothing, so deleting it, or branching inside its range,
// must not show a covered message the user hid by hand afterwards.
const dataDir = mkdtempSync(join(tmpdir(), "marinara-summary-delete-manual-hide-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
process.env.MARINARA_LITE = "true";

let app: {
  close(): Promise<void>;
  ready(): Promise<unknown>;
  inject(options: Record<string, unknown>): Promise<any>;
} | null = null;

try {
  const { buildApp } = await import("../../packages/server/src/app.js");
  const { getDB } = await import("../../packages/server/src/db/connection.js");
  const { createChatsStorage } = await import("../../packages/server/src/services/storage/chats.storage.js");
  app = await buildApp();
  await app.ready();
  const chats = createChatsStorage(await getDB());

  const request = async (method: string, url: string, payload: unknown) => {
    const response = await app!.inject({ method, url, payload });
    assert.equal(response.statusCode, 200, response.body);
    return response.json();
  };
  const extraOf = async (chatId: string, index: number) => {
    const message = (await chats.listMessages(chatId))[index];
    assert(message);
    return (typeof message.extra === "string" ? JSON.parse(message.extra) : (message.extra ?? {})) as Record<
      string,
      unknown
    >;
  };
  const hiddenFromAI = async (chatId: string, index: number) => (await extraOf(chatId, index)).hiddenFromAI === true;

  const chat = await request("POST", "/api/chats", { name: "Manual hide", mode: "roleplay", characterIds: [] });
  const messages = [];
  for (const content of ["First", "Second", "Third", "Fourth"]) {
    messages.push(await request("POST", `/api/chats/${chat.id}/messages`, { role: "user", content }));
  }
  const summarized = await request("PATCH", `/api/chats/${chat.id}/summary-entries`, {
    operation: "replace",
    entry: { id: "covering", content: "They met.", sourceMode: "range", rangeStartIndex: 1, rangeEndIndex: 3 },
  });
  const [covering] = summarized.metadata.summaryEntries;
  assert.equal(covering.messageIds.length, 3);
  assert.equal(covering.hiddenMessageIds, undefined, "hiding is off, so the summary hid nothing");
  await request("PATCH", `/api/chats/${chat.id}/messages/bulk-hidden`, { messageIds: [messages[1].id], hidden: true });
  assert.equal(await hiddenFromAI(chat.id, 1), true);

  const branch = await request("POST", `/api/chats/${chat.id}/branch`, { upToMessageId: messages[1].id });
  assert.equal(await hiddenFromAI(branch.id, 1), true, "branching inside the summary keeps the manual hide");

  await request("PATCH", `/api/chats/${chat.id}/summary-entries`, { operation: "delete", entryId: "covering" });
  assert.equal(await hiddenFromAI(chat.id, 1), true, "deleting a summary that hid nothing keeps the manual hide");

  // A summary that did hide a message gives it back on delete, unless the user hid it by hand since (#10925).
  await chats.patchMetadata(
    chat.id,
    {
      summaryEntries: [
        { id: "owning", content: "They met again.", messageIds: [messages[2].id], hiddenMessageIds: [messages[2].id] },
      ],
    },
    { withSummaryEntries: true },
  );
  await chats.bulkSetHiddenFromAI(chat.id, [messages[2].id], true);
  await request("PATCH", `/api/chats/${chat.id}/messages/bulk-hidden`, { messageIds: [messages[2].id], hidden: true });
  await request("PATCH", `/api/chats/${chat.id}/summary-entries`, { operation: "delete", entryId: "owning" });
  assert.equal(await hiddenFromAI(chat.id, 2), true, "deleting the owning summary keeps a later manual hide");

  // A message the user showed by hand that a summary hides later is the summary's to give back (#10925).
  {
    const shown = await request("POST", "/api/chats", { name: "Manual show", mode: "roleplay", characterIds: [] });
    const rows = [];
    for (const content of ["One", "Two", "Three"]) {
      rows.push(await request("POST", `/api/chats/${shown.id}/messages`, { role: "user", content }));
    }
    await request("PATCH", `/api/chats/${shown.id}/messages/bulk-hidden`, { messageIds: [rows[0].id], hidden: false });
    await request("PATCH", `/api/chats/${shown.id}/metadata`, { hideSummarisedMessages: true, summaryTailMessages: 0 });
    await request("PATCH", `/api/chats/${shown.id}/summary-entries`, {
      operation: "replace",
      entry: { id: "saved", content: "One.", sourceMode: "range", rangeStartIndex: 1, rangeEndIndex: 1 },
    });
    assert.equal(await hiddenFromAI(shown.id, 0), true, "saving a summary of it hides it");
    await request("PATCH", `/api/chats/${shown.id}/summary-entries`, { operation: "delete", entryId: "saved" });
    assert.equal(await hiddenFromAI(shown.id, 0), false, "deleting that summary shows it again");

    // Turning hiding on and off again does the same.
    await request("PATCH", `/api/chats/${shown.id}/metadata`, { hideSummarisedMessages: false });
    await request("PATCH", `/api/chats/${shown.id}/messages/bulk-hidden`, { messageIds: [rows[1].id], hidden: false });
    await request("PATCH", `/api/chats/${shown.id}/summary-entries`, {
      operation: "replace",
      entry: { id: "kept", content: "Two.", sourceMode: "range", rangeStartIndex: 2, rangeEndIndex: 2 },
    });
    await request("PATCH", `/api/chats/${shown.id}/metadata`, { hideSummarisedMessages: true });
    assert.equal(await hiddenFromAI(shown.id, 1), true, "turning hiding on hides it");
    await request("PATCH", `/api/chats/${shown.id}/metadata`, { hideSummarisedMessages: false });
    assert.equal(await hiddenFromAI(shown.id, 1), false, "turning hiding off shows it again");
    assert.equal((await extraOf(shown.id, 1)).visibilityManual, true, "and the user's choice is still marked");
  }

  // A summary-owned hide in different hands: the single-message hide takes it over, a per-character choice
  // does not, and a by-hand mark left from before (staging) does not either.
  {
    const owned = await request("POST", "/api/chats", { name: "Owned hides", mode: "roleplay", characterIds: [] });
    const rows = [];
    for (const content of ["P", "Q", "R", "S"]) {
      rows.push(await request("POST", `/api/chats/${owned.id}/messages`, { role: "user", content }));
    }
    const ownedIds = rows.slice(0, 3).map((row) => row.id);
    await chats.patchMetadata(
      owned.id,
      {
        hideSummarisedMessages: true,
        summaryEntries: [{ id: "owner", content: "P to R.", messageIds: ownedIds, hiddenMessageIds: ownedIds }],
      },
      { withSummaryEntries: true },
    );
    await chats.bulkSetHiddenFromAI(owned.id, ownedIds, true);
    await chats.bulkSetHiddenFromAI(owned.id, [rows[2].id], true, { visibilityManual: true });
    await request("PATCH", `/api/chats/${owned.id}/messages/${rows[0].id}/extra`, { hiddenFromAI: true });
    await request("PATCH", `/api/chats/${owned.id}/messages/${rows[1].id}/extra`, {
      hiddenFromAICharacterIds: ["someone"],
    });
    await request("PATCH", `/api/chats/${owned.id}/metadata`, { hideSummarisedMessages: false });
    assert.equal(await hiddenFromAI(owned.id, 0), true, "a single-message hide stays after hiding is turned off");
    assert.equal(await hiddenFromAI(owned.id, 1), false, "a per-character choice does not keep it hidden from all");
    assert.deepEqual((await extraOf(owned.id, 1)).hiddenFromAICharacterIds, ["someone"], "and stays as chosen");
    assert.equal(await hiddenFromAI(owned.id, 2), false, "an old by-hand mark does not keep a summary's hide");
  }

  // A branch that drops the owning summary keeps a later manual hide on its copy.
  {
    const source = await request("POST", "/api/chats", { name: "Branch source", mode: "roleplay", characterIds: [] });
    const rows = [];
    for (const content of ["A", "B", "C"]) {
      rows.push(await request("POST", `/api/chats/${source.id}/messages`, { role: "user", content }));
    }
    await chats.patchMetadata(
      source.id,
      {
        summaryEntries: [
          { id: "spanning", content: "A to C.", messageIds: rows.map((row) => row.id), hiddenMessageIds: [rows[0].id] },
        ],
      },
      { withSummaryEntries: true },
    );
    await chats.bulkSetHiddenFromAI(source.id, [rows[0].id], true);
    await request("PATCH", `/api/chats/${source.id}/messages/bulk-hidden`, { messageIds: [rows[0].id], hidden: true });
    const cut = await request("POST", `/api/chats/${source.id}/branch`, { upToMessageId: rows[1].id });
    assert.equal(await hiddenFromAI(cut.id, 0), true, "the branch keeps the manual hide");
  }

  // A summary save that fails after hiding a message the user showed by hand shows it again, mark intact.
  {
    const db = await getDB();
    const schema = await import("../../packages/server/src/db/schema/index.js");
    const failing = await request("POST", "/api/chats", { name: "Failed save", mode: "roleplay", characterIds: [] });
    const rows = [];
    for (const content of ["Shown", "Later"]) {
      rows.push(await request("POST", `/api/chats/${failing.id}/messages`, { role: "user", content }));
    }
    await request("PATCH", `/api/chats/${failing.id}/messages/bulk-hidden`, {
      messageIds: [rows[0].id],
      hidden: false,
    });
    await request("PATCH", `/api/chats/${failing.id}/metadata`, {
      hideSummarisedMessages: true,
      summaryTailMessages: 0,
    });
    const originalUpdate = db.update;
    db.update = ((table: unknown) => {
      if (table !== schema.messages && table !== schema.messageSwipes) {
        throw new Error("injected metadata write failure");
      }
      return originalUpdate(table as never);
    }) as typeof db.update;
    try {
      const response = await app!.inject({
        method: "PATCH",
        url: `/api/chats/${failing.id}/summary-entries`,
        payload: {
          operation: "replace",
          entry: { id: "doomed", content: "Shown.", sourceMode: "range", rangeStartIndex: 1, rangeEndIndex: 1 },
        },
      });
      assert.notEqual(response.statusCode, 200, "the save fails");
    } finally {
      db.update = originalUpdate;
    }
    assert.equal(await hiddenFromAI(failing.id, 0), false, "the rollback shows it again");
    assert.equal((await extraOf(failing.id, 0)).visibilityManual, true, "with the user's mark intact");
  }

  // A by-hand hide whose flag write fails has already taken the hide from the summary, so neither deleting the
  // summary nor turning hiding off shows the message (the hide the user asked for stays).
  {
    const db = await getDB();
    const schema = await import("../../packages/server/src/db/schema/index.js");
    const torn = await request("POST", "/api/chats", { name: "Torn hide", mode: "roleplay", characterIds: [] });
    const rows = [];
    for (const content of ["Bulk", "Single", "After"]) {
      rows.push(await request("POST", `/api/chats/${torn.id}/messages`, { role: "user", content }));
    }
    await chats.patchMetadata(
      torn.id,
      {
        hideSummarisedMessages: true,
        summaryEntries: [
          { id: "bulk-owner", content: "Bulk.", messageIds: [rows[0].id], hiddenMessageIds: [rows[0].id] },
          { id: "single-owner", content: "Single.", messageIds: [rows[1].id], hiddenMessageIds: [rows[1].id] },
        ],
      },
      { withSummaryEntries: true },
    );
    await chats.bulkSetHiddenFromAI(torn.id, [rows[0].id, rows[1].id], true);
    const originalUpdate = db.update;
    db.update = ((table: unknown) => {
      if (table === schema.messages) throw new Error("injected message write failure");
      return originalUpdate(table as never);
    }) as typeof db.update;
    try {
      const bulk = await app!.inject({
        method: "PATCH",
        url: `/api/chats/${torn.id}/messages/bulk-hidden`,
        payload: { messageIds: [rows[0].id], hidden: true },
      });
      assert.notEqual(bulk.statusCode, 200, "the bulk hide's flag write fails");
      const single = await app!.inject({
        method: "PATCH",
        url: `/api/chats/${torn.id}/messages/${rows[1].id}/extra`,
        payload: { hiddenFromAI: true },
      });
      assert.notEqual(single.statusCode, 200, "the single hide's flag write fails");
    } finally {
      db.update = originalUpdate;
    }
    await request("PATCH", `/api/chats/${torn.id}/summary-entries`, { operation: "delete", entryId: "bulk-owner" });
    assert.equal(await hiddenFromAI(torn.id, 0), true, "deleting the summary keeps the bulk hide");
    await request("PATCH", `/api/chats/${torn.id}/metadata`, { hideSummarisedMessages: false });
    assert.equal(await hiddenFromAI(torn.id, 1), true, "turning hiding off keeps the single hide");
  }

  // A hide sent to a swipe that doesn't exist is refused and leaves the summary owning its hide.
  {
    const gone = await request("POST", "/api/chats", { name: "Gone swipe", mode: "roleplay", characterIds: [] });
    const row = await request("POST", `/api/chats/${gone.id}/messages`, { role: "user", content: "Only" });
    await chats.patchMetadata(
      gone.id,
      {
        hideSummarisedMessages: true,
        summaryEntries: [{ id: "keeper", content: "Only.", messageIds: [row.id], hiddenMessageIds: [row.id] }],
      },
      { withSummaryEntries: true },
    );
    await chats.bulkSetHiddenFromAI(gone.id, [row.id], true);
    const refused = await app!.inject({
      method: "PATCH",
      url: `/api/chats/${gone.id}/messages/${row.id}/extra?swipeIndex=99`,
      payload: { hiddenFromAI: true },
    });
    assert.equal(refused.statusCode, 404, refused.body);
    await request("PATCH", `/api/chats/${gone.id}/summary-entries`, { operation: "delete", entryId: "keeper" });
    assert.equal(await hiddenFromAI(gone.id, 0), false, "the summary still gives its hide back");
  }

  console.log("summary delete manual hide regression passed");
} finally {
  await app?.close();
  rmSync(dataDir, { recursive: true, force: true });
}
