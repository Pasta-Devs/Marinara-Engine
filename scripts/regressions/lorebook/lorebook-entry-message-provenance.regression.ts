// Deleted-message lorebook cascade, part 1: entry provenance.
//
// Agent-written lorebook entries had no message linkage, so deleting the chat
// turn a keeper entry was extracted from left the lore live: later generations
// kept being steered by "facts" from a turn the user removed: an invented
// "current state" claim re-armed every turn by its keys, plus a keeper rewrite
// of an older, innocent entry in place.
//
// Part 1 pins the attribution layer:
//   - createEntry accepts an optional sourceAgentId + sourceMessageRefs and
//     persists them; entries created without them read back as unattributed.
//   - updateEntry on behalf of an agent (sourceAgentId present) snapshots the
//     pre-write content + refs (depth-1 undo, mirroring how addSwipe backfills
//     the outgoing swipe) and stamps the new refs — last write wins.
//   - a content-bearing update WITHOUT provenance is a human edit: attribution
//     is cleared, so the cascade must never touch the entry again.
//
// Part 2 pins the cascade — deleting a message unwinds agent lore:
//   - a rewrite whose last-write turn is deleted reverts to its pre-write
//     snapshot (content + refs), when the snapshot's own sources survive;
//   - a poisoned snapshot (its sources are in the same deletion batch) is
//     discarded first, so the entry deletes instead of reverting to lore
//     whose source is gone;
//   - a keeper create whose only turn is deleted has nothing to revert to
//     and is removed;
//   - deleting an old turn that no longer feeds the current content leaves
//     the entry (and its snapshot) alone;
//   - manual entries and unrelated entries are never touched.
//
// Project imports are DYNAMIC, after the env assignments (see the gallery
// suites for why).
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "marinara-lore-provenance-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
const { createChatsStorage, withChatMetadataPatchQueue } =
  await import("../../../packages/server/src/services/storage/chats.storage.js");
const { lorebookEntries } = await import("../../../packages/server/src/db/schema/lorebooks.js");
const { eq } = await import("../../../packages/server/src/db/file-query.js");
const { MariDbService } = await import("../../../packages/server/src/services/mari-db/mari-db.service.js");

const db = await getDB();
const lorebooks = createLorebooksStorage(db);
const chats = createChatsStorage(db);

try {
  const book = await lorebooks.create({ name: "Provenance lore" });
  assert.ok(book);

  {
    const orderedBook = await lorebooks.create({ name: "Ordered memories" });
    const add = (name: string, writerOrder?: number | "growing") =>
      lorebooks.createEntry({ lorebookId: orderedBook.id, name }, writerOrder);
    assert.equal((await add("First", "growing"))?.order, 1);
    assert.equal((await add("Fixed", 130))?.order, 130);
    const concurrent = await Promise.all([add("Next", "growing"), add("Last", "growing")]);
    assert.deepEqual(
      concurrent.map((entry) => entry?.order),
      [131, 132],
    );
    assert.equal((await add("Legacy default"))?.order, 100);
    await lorebooks.createEntry({ lorebookId: orderedBook.id, name: "Imported", order: 140.5 });
    assert.equal((await add("After imported order", "growing"))?.order, 141);
  }

  {
    const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
    const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
    const { buildLorebookWriteApprovalProposal } =
      await import("../../../packages/server/src/routes/generate/agent-write-approval.js");
    const orderedBook = await lorebooks.create({ name: "Approved memories" });
    const chat = await chats.create({ name: "Approval", mode: "roleplay", characterIds: [] });
    const proposal = buildLorebookWriteApprovalProposal({
      chatId: chat.id,
      agentType: "custom-keeper",
      agentName: "Keeper",
      preferredTargetLorebookId: orderedBook.id,
      writableLorebookIds: [orderedBook.id],
      writerOrder: "growing",
      updates: [
        { name: "New memory", content: "The lantern went out.", order: 5 },
        { name: "Old memory", content: "The lantern was lit.", order: 9 },
      ],
    });
    assert.doesNotMatch(proposal.text, /^Order:/mu, "configured order supersedes model order in the proposal");
    await lorebooks.createEntry({ lorebookId: orderedBook.id, name: "Old memory", order: 150 });
    const app = Fastify();
    app.decorate("db", db);
    await app.register(chatsRoutes, { prefix: "/api/chats" });
    try {
      const result = await app.inject({
        method: "POST",
        url: `/api/chats/${chat.id}/agent-write-approval/commit`,
        payload: proposal,
      });
      assert.equal(result.statusCode, 200, result.body);
      const entries = await lorebooks.listEntries(orderedBook.id);
      assert.deepEqual(
        entries.map(({ name, order }) => [name, order]),
        [
          ["Old memory", 150],
          ["New memory", 151],
        ],
      );
      const fixedProposal = buildLorebookWriteApprovalProposal({
        chatId: chat.id,
        agentType: "custom-keeper",
        agentName: "Keeper",
        preferredTargetLorebookId: orderedBook.id,
        writableLorebookIds: [orderedBook.id],
        writerOrder: 100,
        updates: [{ name: "Fixed memory", content: "The lantern was lit again.", order: 30 }],
      });
      const fixed = await app.inject({
        method: "POST",
        url: `/api/chats/${chat.id}/agent-write-approval/commit`,
        payload: fixedProposal,
      });
      assert.equal(fixed.statusCode, 200, fixed.body);
      const fixedEntry = (await lorebooks.listEntries(orderedBook.id)).find((entry) => entry.name === "Fixed memory");
      assert.equal(fixedEntry?.order, 100);
    } finally {
      await app.close();
    }
  }

  // ── createEntry persists agent attribution + source refs ──
  {
    const created = await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Ledger evidence",
      content: "The ledger shows the curator took the key.",
      keys: ["ledger", "archive"],
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [
        { id: "m-user-1", swipeIndex: null },
        { id: "m-assist-1", swipeIndex: 0 },
      ],
    });
    assert.ok(created, "entry create failed");
    assert.equal(created.sourceAgentId, "lorebook-keeper");
    assert.deepEqual(created.sourceMessageRefs, [
      { id: "m-user-1", swipeIndex: null },
      { id: "m-assist-1", swipeIndex: 0 },
    ]);
    const reread = await lorebooks.getEntry(created.id);
    assert.deepEqual(
      reread?.sourceMessageRefs,
      [
        { id: "m-user-1", swipeIndex: null },
        { id: "m-assist-1", swipeIndex: 0 },
      ],
      "refs must survive the row parse round-trip",
    );
    const listed = await lorebooks.listEntries(book.id);
    assert.ok(listed.some((entry) => entry.id === created.id && entry.sourceAgentId === "lorebook-keeper"));
    const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
    const { lorebooksRoutes } = await import("../../../packages/server/src/routes/lorebooks.routes.js");
    const app = Fastify();
    app.decorate("db", db);
    await app.register(lorebooksRoutes, { prefix: "/api/lorebooks" });
    try {
      const result = await app.inject(
        `/api/lorebooks/${book.id}/entries?sourceMessageId=m-user-1&sourceMessageId=other`,
      );
      assert.equal(result.statusCode, 200, result.body);
      assert.deepEqual(
        result.json().map((entry: { id: string }) => entry.id),
        [created.id],
      );
    } finally {
      await app.close();
    }
  }

  // ── createEntry without provenance reads back unattributed ──
  {
    const manual = await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Handwritten",
      content: "Author wrote this.",
      keys: ["hand"],
    });
    assert.ok(manual);
    assert.equal(manual.sourceAgentId, null);
    assert.deepEqual(manual.sourceMessageRefs, []);
  }

  // ── agent rewrite snapshots pre-write state and stamps the new refs ──
  {
    const created = await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Slap rumor",
      content: "Kael is rumored to have defaced a shrine.",
      keys: ["kael", "rumor"],
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [{ id: "m-n", swipeIndex: null }],
    });
    assert.ok(created);
    const updated = await lorebooks.updateEntry(created.id, {
      content: "Kael is rumored to have defaced 3 shrines.",
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [{ id: "m-n10", swipeIndex: 2 }],
    });
    assert.ok(updated);
    assert.deepEqual(updated.sourceMessageRefs, [{ id: "m-n10", swipeIndex: 2 }], "last write wins on refs");
    assert.equal(updated.content, "Kael is rumored to have defaced 3 shrines.");
    const row = (
      await db.select().from((await import("../../../packages/server/src/db/schema/lorebooks.js")).lorebookEntries)
    ).find((entry: { id: string }) => entry.id === created.id);
    assert.equal(row.previousContent, "Kael is rumored to have defaced a shrine.", "pre-write content snapshotted");
    assert.deepEqual(
      JSON.parse(row.previousSourceMessageRefs),
      [{ id: "m-n", swipeIndex: null }],
      "pre-write refs snapshotted",
    );
  }

  // ── human content edit clears attribution (cascade immunity) ──
  {
    const created = await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Keeper then human",
      content: "Agent wrote this.",
      keys: ["agent"],
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [{ id: "m-k", swipeIndex: 0 }],
    });
    assert.ok(created);
    const humanEdited = await lorebooks.updateEntry(created.id, {
      content: "Human rewrote this by hand.",
    });
    assert.ok(humanEdited);
    assert.equal(humanEdited.sourceAgentId, null, "human edit takes ownership");
    assert.deepEqual(humanEdited.sourceMessageRefs, []);
    const row = (
      await db.select().from((await import("../../../packages/server/src/db/schema/lorebooks.js")).lorebookEntries)
    ).find((entry: { id: string }) => entry.id === created.id);
    assert.equal(row.previousContent, null, "human edit leaves no revert snapshot");
  }

  // ── attribution survives non-content updates (enabled toggles etc.) ──
  {
    const created = await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Toggle me",
      content: "Still agent lore.",
      keys: ["toggle"],
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [{ id: "m-t", swipeIndex: 0 }],
    });
    assert.ok(created);
    const toggled = await lorebooks.updateEntry(created.id, { enabled: false });
    assert.ok(toggled);
    assert.equal(toggled.sourceAgentId, "lorebook-keeper", "non-content PATCH keeps attribution");
    assert.deepEqual(toggled.sourceMessageRefs, [{ id: "m-t", swipeIndex: 0 }]);
  }

  // ── part 2: message-delete cascade ──
  {
    const chat = await chats.create({ name: "Cascade chat", mode: "conversation", characterIds: [] });
    assert.ok(chat);
    const message = (role: "user" | "assistant", content: string) =>
      chats.createMessage({ chatId: chat.id, role, content }).then((row) => row!.id);
    const mN = await message("user", "Kael defaced a shrine.");
    const mAlive = await message("user", "Kael kept out of trouble since.");
    const mN10 = await message("assistant", "Rumor grows: three shrines.");
    const mN10b = await message("assistant", "Rumor grows again.");
    const mGone = await message("assistant", "Invented from whole cloth.");

    // Rewrite whose last-write turn dies → reverts to the snapshot.
    const revertMe = await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Revert me",
      content: "Kael is rumored to have defaced a shrine.",
      keys: ["kael"],
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [{ id: mN, swipeIndex: null }],
    });
    await lorebooks.updateEntry(revertMe!.id, {
      content: "Kael is rumored to have defaced 3 shrines.",
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [{ id: mN10, swipeIndex: 0 }],
    });
    await lorebooks.updateEntryEmbedding(revertMe!.id, [1, 0], "discarded-turn");

    // Keeper create whose only source dies → removed outright.
    const dieAlone = await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Die alone",
      content: "The curator reset the archive clock; the ledger shows proof.",
      keys: ["curator", "ledger"],
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [{ id: mGone, swipeIndex: 0 }],
    });

    // Two rewrites, then BOTH of their turns die in one batch → the snapshot
    // (whose source is also in the batch) is discarded, entry deleted.
    const poisoned = await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Poisoned snapshot",
      content: "First state.",
      keys: ["poison"],
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [{ id: mN, swipeIndex: null }],
    });
    await lorebooks.updateEntry(poisoned!.id, {
      content: "Second state.",
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [{ id: mN10, swipeIndex: 0 }],
    });
    await lorebooks.updateEntry(poisoned!.id, {
      content: "Third state.",
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [{ id: mN10b, swipeIndex: 0 }],
    });

    // Old turn deleted while the current content came from a live turn →
    // entry untouched (its refs no longer mention the deleted message).
    const stillAnchored = await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Still anchored",
      content: "Current state from the surviving turn.",
      keys: ["anchor"],
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [{ id: mAlive, swipeIndex: null }],
    });

    // Manual entry: never touched, whatever dies around it.
    const manual = await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Manual lore",
      content: "Handwritten and immune.",
      keys: ["manual"],
    });

    await chats.removeMessages([mN10, mN10b, mGone], chat.id);

    const reverted = await lorebooks.getEntry(revertMe!.id);
    assert.ok(reverted, "revertable entry survives its deleted rewrite turn");
    assert.equal(reverted.content, "Kael is rumored to have defaced a shrine.", "content reverted to snapshot");
    assert.deepEqual(reverted.sourceMessageRefs, [{ id: mN, swipeIndex: null }], "refs reverted to snapshot refs");
    assert.equal(reverted.embedding, null, "restored content must not retain the discarded turn's vector");
    assert.equal(reverted.embeddingSpaceId, null);

    const dead = await lorebooks.getEntry(dieAlone!.id);
    assert.equal(dead, null, "keeper create whose only turn died is removed");

    const poisonedAfter = await lorebooks.getEntry(poisoned!.id);
    assert.equal(poisonedAfter, null, "poisoned snapshot is discarded, entry removed rather than reverted");

    const anchored = await lorebooks.getEntry(stillAnchored!.id);
    assert.ok(anchored, "entry anchored to a surviving turn is untouched");
    assert.deepEqual(anchored.sourceMessageRefs, [{ id: mAlive, swipeIndex: null }]);

    const manualAfter = await lorebooks.getEntry(manual!.id);
    assert.ok(manualAfter, "manual entry never cascades");

    // Single-message removeMessage path cascades too: the reverted entry's
    // content now sources from mN, so deleting mN deletes it — the snapshot
    // was consumed by the revert, and lore whose source turn is gone must
    // not keep steering generations.
    await chats.removeMessage(mN);
    assert.equal(
      await lorebooks.getEntry(revertMe!.id),
      null,
      "removeMessage cascades; a reverted entry dies when its remaining source dies",
    );
  }

  // ── part 3: the keeper persistence path stamps provenance ──
  {
    const { persistLorebookKeeperUpdates } =
      await import("../../../packages/server/src/routes/generate/lorebook-keeper-utils.js");
    const chat = await chats.create({ name: "Keeper stamp chat", mode: "conversation", characterIds: [] });
    assert.ok(chat);
    const targetBook = await lorebooks.create({ name: "Keeper book", chatId: chat.id });
    assert.ok(targetBook);
    const mTurnUser = (await chats.createMessage({ chatId: chat.id, role: "user", content: "keeper stamp turn" }))!.id;
    const mTurnAssist = (await chats.createMessage({
      chatId: chat.id,
      role: "assistant",
      content: "keeper stamp reply",
    }))!.id;

    // Seed the pre-existing entry the second update rewrites in place.
    const seeded = await lorebooks.createEntry({
      lorebookId: targetBook.id,
      name: "Existing keeper lore",
      content: "Older state.",
      keys: ["rewrite"],
    });
    assert.ok(seeded);

    const returnedTarget = await persistLorebookKeeperUpdates({
      lorebooksStore: lorebooks,
      chatId: chat.id,
      chatName: "Keeper stamp chat",
      preferredTargetLorebookId: targetBook.id,
      writableLorebookIds: [targetBook.id],
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [
        { id: mTurnUser, swipeIndex: null },
        { id: mTurnAssist, swipeIndex: 1 },
      ],
      updates: [
        { name: "Fresh keeper lore", content: "Extracted this turn.", keys: ["fresh"] },
        { name: "Existing keeper lore", content: "Rewritten this turn.", keys: ["rewrite"] },
      ],
    });
    assert.equal(returnedTarget, targetBook.id);

    const createdEntry = (await lorebooks.listEntries(targetBook.id)).find((e) => e.name === "Fresh keeper lore");
    assert.ok(createdEntry, "keeper create landed");
    assert.equal(createdEntry.sourceAgentId, "lorebook-keeper", "keeper create is attributed");
    assert.deepEqual(createdEntry.sourceMessageRefs, [
      { id: mTurnUser, swipeIndex: null },
      { id: mTurnAssist, swipeIndex: 1 },
    ]);

    const rewrittenEntry = (await lorebooks.listEntries(targetBook.id)).find((e) => e.name === "Existing keeper lore");
    assert.ok(rewrittenEntry);
    assert.equal(rewrittenEntry.content, "Rewritten this turn.");
    assert.equal(rewrittenEntry.sourceAgentId, "lorebook-keeper", "keeper rewrite is attributed");
    assert.deepEqual(rewrittenEntry.sourceMessageRefs, [
      { id: mTurnUser, swipeIndex: null },
      { id: mTurnAssist, swipeIndex: 1 },
    ]);
    // And the delete cascade actually reaches keeper-written entries: removing
    // the turn that fed them reverts the rewrite and removes the create.
    await chats.removeMessages([mTurnAssist], chat.id);
    const afterCascade = await lorebooks.getEntry(createdEntry.id);
    assert.equal(afterCascade, null, "keeper create is cascaded away with its turn");
    const revertedKeeperEntry = await lorebooks.getEntry(rewrittenEntry.id);
    assert.ok(revertedKeeperEntry, "keeper rewrite reverts instead of vanishing");
    assert.equal(revertedKeeperEntry.content, "Older state.");
  }

  // ── part 4: injection-time staleness for discarded swipes ──
  // A regenerate keeps the message row and swaps the active swipe, so nothing
  // is deleted and the storage cascade never fires. Instead the injection
  // path lazily excludes keeper entries whose anchor swipe is no longer
  // active — and re-includes them when the user swipes back.
  {
    const { processLorebooks } = await import("../../../packages/server/src/services/lorebook/index.js");
    const chat = await chats.create({ name: "Swipe chat", mode: "conversation", characterIds: [] });
    assert.ok(chat);
    const userMsg = await chats.createMessage({ chatId: chat.id, role: "user", content: "kael rumor" });
    const assistantMsg = await chats.createMessage({ chatId: chat.id, role: "assistant", content: "kael rumor" });
    assert.ok(userMsg && assistantMsg);
    const book2 = await lorebooks.create({ name: "Swipe book", chatId: chat.id });
    assert.ok(book2);
    const keeperEntry = await lorebooks.createEntry({
      lorebookId: book2.id,
      name: "Swipe-bound lore",
      content: "kael rumor secret from swipe 0",
      keys: ["kael"],
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [{ id: assistantMsg.id, swipeIndex: 0 }],
    });
    const manualEntry = await lorebooks.createEntry({
      lorebookId: book2.id,
      name: "Manual swipe-proof",
      content: "kael rumor handwritten",
      keys: ["kael"],
    });
    assert.ok(keeperEntry && manualEntry);

    const scanMessages = [
      { role: "user", content: "kael rumor" },
      { role: "assistant", content: "kael rumor" },
    ];
    const injectedContents = async () => {
      const result = await processLorebooks(db, scanMessages as never, null, {
        chatId: chat.id,
        activeLorebookIds: [book2.id],
      });
      return `${result.worldInfoBefore}\n${result.worldInfoAfter}`;
    };

    // Swipe 0 is active (fresh message): the entry injects.
    let combined = await injectedContents();
    assert.ok(combined.includes("secret from swipe 0"), "keeper entry injects while its swipe is active");
    assert.ok(combined.includes("handwritten"), "manual entry injects");

    // Regenerate: swipe 1 becomes active. The keeper entry written during
    // swipe 0 must NOT inject — the manual entry still does.
    await chats.addSwipe(assistantMsg.id, "regenerated away from swipe 0");
    await chats.setActiveSwipe(assistantMsg.id, 1);
    combined = await injectedContents();
    assert.ok(!combined.includes("secret from swipe 0"), "stale-swipe keeper entry is excluded from injection");
    assert.ok(combined.includes("handwritten"), "manual entry unaffected by swipe staleness");

    // Swiping back re-arms the entry — nothing was destroyed.
    await chats.setActiveSwipe(assistantMsg.id, 0);
    combined = await injectedContents();
    assert.ok(combined.includes("secret from swipe 0"), "swiping back re-arms the keeper entry");
  }

  // ── part 5 (#9999): a regenerate rolls agent lore back to what the active swipe reads ──
  // Lorebook Keeper was shown a left swipe's lore as what it already knew, wrote it back under the new swipe, and the
  // abandoned reply's facts stayed for good. Prompts, lore search and Keeper now read the book as the active swipes do:
  // an older entry the left swipe rewrote reads as its earlier version, one the left swipe created is gone, and a Keeper
  // write on the new swipe builds on that and keeps the earlier version as its undo.
  {
    const { processLorebooks } = await import("../../../packages/server/src/services/lorebook/index.js");
    const { loadLorebookKeeperExistingEntries, persistLorebookKeeperUpdates } =
      await import("../../../packages/server/src/routes/generate/lorebook-keeper-utils.js");
    const chat = await chats.create({ name: "Rollback chat", mode: "conversation", characterIds: [] });
    assert.ok(chat);
    await chats.createMessage({ chatId: chat.id, role: "user", content: "who is clara" });
    const earlierReply = await chats.createMessage({ chatId: chat.id, role: "assistant", content: "clara" });
    await chats.createMessage({ chatId: chat.id, role: "user", content: "clara and the tower" });
    const reply = await chats.createMessage({ chatId: chat.id, role: "assistant", content: "clara tower" });
    const book = await lorebooks.create({ name: "Rollback book", chatId: chat.id });
    assert.ok(earlierReply && reply && book);
    const keeper = (messageId: string, swipeIndex: number) => ({
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [{ id: messageId, swipeIndex }],
    });
    // Clara is from an earlier turn; swipe 0 of the newest reply rewrote her and invented the tower.
    const clara = await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Clara",
      content: "Clara is a courier.",
      keys: ["clara"],
      ...keeper(earlierReply.id, 0),
    });
    assert.ok(clara);
    await lorebooks.updateEntry(clara.id, {
      content: "Clara is a courier.\n\n- Clara burned the tower.",
      keys: ["clara", "burned tower"],
      ...keeper(reply.id, 0),
    });
    const tower = await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Burned tower",
      content: "The tower burned down.",
      keys: ["tower"],
      ...keeper(reply.id, 0),
    });
    assert.ok(tower);

    await chats.addSwipe(reply.id, "regenerated away from swipe 0");
    await chats.setActiveSwipe(reply.id, 1);
    const injected = async () => {
      const result = await processLorebooks(db, [{ role: "user", content: "clara tower" }] as never, null, {
        chatId: chat.id,
        activeLorebookIds: [book.id],
      });
      return `${result.worldInfoBefore}\n${result.worldInfoAfter}`;
    };
    let combined = await injected();
    assert.ok(combined.includes("Clara is a courier."), "the rewritten entry reads as its earlier version");
    assert.ok(!combined.includes("burned the tower"), "the left swipe's rewrite does not reach the prompt");
    assert.ok(!combined.includes("tower burned down"), "the left swipe's new entry does not reach the prompt");
    assert.deepEqual(
      (await loadLorebookKeeperExistingEntries(lorebooks, book.id)).map((entry) => [
        entry.name,
        entry.content,
        entry.keys,
      ]),
      [["Clara", "Clara is a courier.", ["clara"]]],
      "Keeper is shown the book as the active swipe reads it, keys included",
    );
    const searched = await lorebooks.withActiveSwipes(await lorebooks.listEntries(book.id));
    assert.deepEqual(
      searched.map((entry) => entry.content),
      ["Clara is a courier."],
      "lore search reads the same view",
    );

    await persistLorebookKeeperUpdates({
      lorebooksStore: lorebooks,
      chatId: chat.id,
      chatName: "Rollback chat",
      preferredTargetLorebookId: book.id,
      writableLorebookIds: [book.id],
      ...keeper(reply.id, 1),
      updates: [
        { name: "Clara", newFacts: ["Clara met the player at the docks."] },
        { name: "Burned tower", content: "The tower still stands.", keys: ["tower"] },
      ],
    });
    const rows = async () =>
      new Map(
        (await db.select().from(lorebookEntries)).map((row: { id: string; previousContent: string | null }) => [
          row.id,
          row,
        ]),
      );
    const claraNow = await lorebooks.getEntry(clara.id);
    assert.equal(
      claraNow?.content,
      "Clara is a courier.\n\n- Clara met the player at the docks.",
      "Keeper's write on the new swipe builds on the earlier version, without the left swipe's facts",
    );
    assert.deepEqual(claraNow?.keys, ["clara"], "the left swipe's keys are not merged into the new write either");
    assert.equal(
      (await rows()).get(clara.id)?.previousContent,
      "Clara is a courier.",
      "the earlier version stays the undo",
    );
    assert.equal((await lorebooks.getEntry(tower.id))?.content, "The tower still stands.");

    // Swiping back brings swipe 0's tower back (its write is the tower's undo); Clara keeps her earlier version.
    await chats.setActiveSwipe(reply.id, 0);
    combined = await injected();
    assert.ok(combined.includes("tower burned down"), "swiping back brings back the entry that swipe wrote");
    assert.ok(!combined.includes("docks"), "the new swipe's write does not reach the old swipe");
    await chats.setActiveSwipe(reply.id, 1);

    // Deleting the reply reverts Clara to her earlier version instead of deleting her; the tower goes.
    await chats.removeMessages([reply.id], chat.id);
    assert.equal((await lorebooks.getEntry(clara.id))?.content, "Clara is a courier.");
    assert.deepEqual((await lorebooks.getEntry(clara.id))?.keys, ["clara"], "the revert restores the earlier keys");
    assert.equal(await lorebooks.getEntry(tower.id), null);
  }

  // ── parts 6–9 (#9999 review): a regenerate's own request, writes judged by their own swipe, the save_lorebook_entry
  //    tool, and deleting a swipe. Each starts from part 5's book: Clara is from an earlier reply, and swipe 0 of the
  //    newest reply rewrote her and invented the burned tower. ──
  const rollbackFixture = async (label: string) => {
    const chat = (await chats.create({ name: label, mode: "conversation", characterIds: [] }))!;
    await chats.createMessage({ chatId: chat.id, role: "user", content: "who is clara" });
    const earlierReply = (await chats.createMessage({ chatId: chat.id, role: "assistant", content: "clara" }))!;
    const nextUser = (await chats.createMessage({ chatId: chat.id, role: "user", content: "clara and the tower" }))!;
    const reply = (await chats.createMessage({ chatId: chat.id, role: "assistant", content: "clara tower" }))!;
    const book = (await lorebooks.create({ name: `${label} book`, chatId: chat.id }))!;
    const keeper = (messageId: string, swipeIndex: number) => ({
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [{ id: messageId, swipeIndex }],
    });
    const clara = (await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Clara",
      content: "Clara is a courier.",
      description: "Clara carries letters.",
      keys: ["clara"],
      ...keeper(earlierReply.id, 0),
    }))!;
    await lorebooks.updateEntry(clara.id, {
      content: "Clara is a courier.\n\n- Clara burned the tower.",
      description: "Swipe 0: Clara burned the tower.",
      keys: ["clara", "burned tower"],
      ...keeper(reply.id, 0),
    });
    const tower = (await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Burned tower",
      content: "The tower burned down.",
      description: "What swipe 0 said of the tower.",
      keys: ["tower"],
      ...keeper(reply.id, 0),
    }))!;
    return { chat, nextUser, reply, book, clara, tower, keeper };
  };
  const storedRow = async (id: string) =>
    (await db.select().from(lorebookEntries).where(eq(lorebookEntries.id, id)))[0] ?? null;

  // ── part 6: a regenerate reads the reply it replaces as gone before its new swipe exists ──
  // The new swipe is only added when the reply is saved, so until then the replaced swipe is still the active one.
  {
    const { processLorebooks } = await import("../../../packages/server/src/services/lorebook/index.js");
    const { loadLorebookKeeperExistingEntries } =
      await import("../../../packages/server/src/routes/generate/lorebook-keeper-utils.js");
    const { chat, reply, book, clara } = await rollbackFixture("Regenerate request");
    await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Summary",
      content: "SUMMARY: {{include::Burned tower}} | {{include::Clara}}",
      constant: true,
    });
    const regenerating = new Map([[reply.id, -1]]);
    const injected = async (swipeOverride?: ReadonlyMap<string, number>) => {
      const result = await processLorebooks(db, [{ role: "user", content: "clara tower" }] as never, null, {
        chatId: chat.id,
        activeLorebookIds: [book.id],
        swipeOverride,
      });
      return `${result.worldInfoBefore}\n${result.worldInfoAfter}`;
    };
    assert.ok((await injected()).includes("tower burned down"), "outside the regenerate, swipe 0 still reads");
    const combined = await injected(regenerating);
    assert.match(
      combined,
      /SUMMARY: +\| Clara is a courier\./u,
      "the including entry reads Clara's earlier version and nothing of the replaced reply's tower",
    );
    assert.ok(combined.includes("Clara is a courier."), "the rewritten entry reads as its earlier version");
    assert.ok(!combined.includes("burned the tower"), "the replaced reply's rewrite steers nothing, includes too");
    assert.ok(!combined.includes("tower burned down"), "the replaced reply's entry steers nothing, includes too");
    assert.deepEqual(
      (await loadLorebookKeeperExistingEntries(lorebooks, book.id, regenerating))
        .filter((entry) => entry.name !== "Summary")
        .map((entry) => [entry.name, entry.content]),
      [["Clara", "Clara is a courier."]],
      "Keeper is not shown the replaced reply's lore as known",
    );
    assert.deepEqual(
      (await lorebooks.withActiveSwipes(await lorebooks.listEntries(book.id), regenerating))
        .filter((entry) => entry.name !== "Summary")
        .map((entry) => entry.content),
      ["Clara is a courier."],
      "lore search reads the same view",
    );
    assert.equal(
      (await lorebooks.withActiveSwipes([(await lorebooks.getEntry(clara.id))!], regenerating))[0]?.description,
      "Clara carries letters.",
      "and the earlier version's description, which the Knowledge Router lists as the entry's summary",
    );
    assert.equal((await chats.getMessage(reply.id))?.activeSwipeIndex, 0, "reading leaves the reply on its swipe");
    const { createMessageTrashStorage } =
      await import("../../../packages/server/src/services/storage/message-trash.storage.js");
    const trash = createMessageTrashStorage(db);
    const claraNow = async () => {
      const entry = await lorebooks.getEntry(clara.id);
      return [entry?.content, entry?.description];
    };
    await trash.trashMessages(chat.id, [reply.id]);
    assert.deepEqual(
      await claraNow(),
      ["Clara is a courier.", "Clara carries letters."],
      "deleting the reply reverts the description with the content",
    );
    await trash.restore(chat.id, [(await trash.list(chat.id)).find((item) => item.messageId === reply.id)!.id]);
    assert.deepEqual(
      await claraNow(),
      ["Clara is a courier.\n\n- Clara burned the tower.", "Swipe 0: Clara burned the tower."],
      "and restoring it from the trash brings both back",
    );
  }

  // ── part 7: a write is judged by the swipe it came from, not the one shown when it lands ──
  // Keeper for swipe 1 still runs (or waits for approval) after the user swiped back to swipe 0 to compare.
  {
    const { persistLorebookKeeperUpdates } =
      await import("../../../packages/server/src/routes/generate/lorebook-keeper-utils.js");
    const { chat, reply, book, clara, keeper } = await rollbackFixture("Swipe back during Keeper");
    await chats.addSwipe(reply.id, "regenerated away from swipe 0");
    await chats.setActiveSwipe(reply.id, 0);
    await persistLorebookKeeperUpdates({
      lorebooksStore: lorebooks,
      chatId: chat.id,
      chatName: "Swipe back during Keeper",
      preferredTargetLorebookId: book.id,
      writableLorebookIds: [book.id],
      ...keeper(reply.id, 1),
      updates: [{ name: "Clara", newFacts: ["Clara met the player at the docks."] }],
    });
    assert.equal(
      (await lorebooks.getEntry(clara.id))?.content,
      "Clara is a courier.\n\n- Clara met the player at the docks.",
      "swipe 1's write builds on what swipe 1 reads, though swipe 0 is shown",
    );
    assert.equal(
      (await lorebooks.getEntry(clara.id))?.description,
      "Clara carries letters.",
      "nor does it keep swipe 0's description",
    );
    assert.equal(
      (await storedRow(clara.id))?.previousContent,
      "Clara is a courier.",
      "the earlier version stays the undo",
    );
    await chats.removeMessages([reply.id], chat.id);
    assert.equal(
      (await lorebooks.getEntry(clara.id))?.content,
      "Clara is a courier.",
      "deleting the reply reverts Clara instead of deleting her",
    );
  }

  // ── part 8: the save_lorebook_entry tool holds a regenerate's writes until its swipe is saved ──
  // Before the save the new swipe does not exist and the replaced reply is still shown, so the writes wait in the
  // request (a regenerate that saves no swipe never applies them). On save they are written under the new swipe,
  // building on the same view as Keeper. Two agents write in the same request.
  {
    const { resolveGenerationTools } =
      await import("../../../packages/server/src/services/generation/tool-resolution-runtime.js");
    const { chat, reply, book, clara, tower } = await rollbackFixture("Tool writer");
    const before = { clara: await storedRow(clara.id), tower: await storedRow(tower.id) };
    const agent = (id: string) =>
      ({
        id,
        type: id,
        name: id,
        phase: "parallel",
        promptTemplate: "Save facts",
        connectionId: null,
        settings: { enabledTools: ["save_lorebook_entry"], writableLorebookId: book.id },
        isCustomAgent: true,
        provider: {},
        model: "fixture",
      }) as any;
    const [first, second] = [agent("tool-writer"), agent("second-writer")];
    const swipeOverride = new Map([[reply.id, -1]]);
    const run = new AbortController();
    // A regenerate has no user message and no saved reply until the save, so its refs are empty until then.
    let refs: Array<{ id: string; swipeIndex: number | null }> = [];
    const tools = await resolveGenerationTools({
      requestBody: {},
      chatId: chat.id,
      chatMetadata: {},
      chats,
      agentsStore: {},
      customToolsStore: { listEnabled: async () => [] },
      lorebooksStore: lorebooks,
      resolvedAgents: [first, second],
      enabledConfigs: [],
      promptCharacterIds: [],
      personaId: null,
      activeLorebookIds: [],
      excludedLorebookIds: [],
      excludedSourceAgentIds: [],
      gameState: null,
      gameSpotifyMusicEnabled: false,
      agentContext: {
        chatId: chat.id,
        chatMode: "conversation",
        recentMessages: [],
        mainResponse: null,
        gameState: null,
        characters: [],
        persona: null,
        memory: {},
        writableLorebookIds: [book.id],
        chatSummary: null,
        signal: run.signal,
      },
      emitMetadataPatch() {},
      getLorebookSourceMessageRefs: () => refs,
      swipeOverride,
    } as any);
    const save = async (writer: any, name: string, content: string, mode: string) =>
      JSON.parse(
        await writer.toolContext.executeToolCall({
          id: name,
          type: "function",
          function: {
            name: "save_lorebook_entry",
            arguments: JSON.stringify({ name, content, keys: ["tower"], mode }),
          },
        }),
      );
    const created = await save(first, "Burned tower", "The tower still stands.", "create");
    assert.deepEqual(
      [created.applied, created.action],
      [true, "created"],
      "an entry only the replaced reply made is free, and the tool answers as for a write",
    );
    await save(first, "Clara", "Clara met the player at the docks.", "append");
    await save(second, "Clara", "Clara heard the bell.", "append");
    assert.deepEqual(
      [
        (await save(first, "Docks", "Ships dock at dawn.", "create")).action,
        (await save(second, "Docks", "Ships leave at dusk.", "create")).action,
      ],
      ["created", "exists"],
      "a create finds the entry an earlier held call makes",
    );
    assert.deepEqual(
      [await storedRow(clara.id), await storedRow(tower.id)],
      [before.clara, before.tower],
      "nothing is written before the new swipe is saved",
    );
    assert.equal((await lorebooks.listEntries(book.id)).length, 2, "nor created");

    await chats.addSwipe(reply.id, "swipe 1");
    swipeOverride.set(reply.id, 1);
    refs = [{ id: reply.id, swipeIndex: 1 }];
    await tools.applyHeldLorebookWrites();
    const towerNow = await lorebooks.getEntry(tower.id);
    assert.deepEqual(
      [towerNow?.content, towerNow?.description, towerNow?.sourceMessageRefs],
      ["The tower still stands.", "", refs],
      "on save the write lands under the new swipe, without the replaced reply's description",
    );
    const claraNow = await lorebooks.getEntry(clara.id);
    assert.equal(
      claraNow?.content,
      "Clara is a courier.\n\nClara met the player at the docks.\n\nClara heard the bell.",
      "append builds on the earlier version, without the replaced reply's facts",
    );
    assert.deepEqual(claraNow?.keys, ["clara", "tower"], "nor its keys");
    assert.equal(claraNow?.description, "Clara carries letters.", "nor its description");
    assert.equal(
      (await storedRow(clara.id))?.previousContent,
      "Clara is a courier.",
      "the second agent's write keeps the earlier version as the undo",
    );
    assert.deepEqual(
      (await lorebooks.listEntries(book.id)).filter((entry) => entry.name === "Docks").map((entry) => entry.content),
      ["Ships dock at dawn."],
      "one Docks entry",
    );
    await save(first, "Gate", "The gate is shut.", "create");
    assert.deepEqual(
      (await lorebooks.listEntries(book.id)).find((entry) => entry.name === "Gate")?.sourceMessageRefs,
      refs,
      "a call after the save writes at once",
    );
    // A run cancelled for its reply (regenerated again, or a swipe deleted) can still have a call on its way.
    run.abort();
    assert.ok((await save(first, "Gate", "The gate fell.", "replace")).error, "a cancelled run's call is refused");
    assert.equal(
      (await lorebooks.listEntries(book.id)).find((entry) => entry.name === "Gate")?.content,
      "The gate is shut.",
      "and writes nothing",
    );

    await chats.setActiveSwipe(reply.id, 0);
    assert.deepEqual(
      (await lorebooks.withActiveSwipes(await lorebooks.listEntries(book.id))).map((entry) => entry.content).sort(),
      ["Clara is a courier.", "The tower burned down."],
      "swiping back reads the replaced reply's tower again and none of the new swipe's lore",
    );
  }

  // ── part 9: deleting a swipe renumbers the lore written from the others ──
  // The swipes after it move down one, so refs to them follow; lore the deleted swipe wrote reverts or goes, as for a
  // deleted message. Lore the trash keeps from an earlier delete follows too.
  {
    const { createMessageTrashStorage } =
      await import("../../../packages/server/src/services/storage/message-trash.storage.js");
    const trash = createMessageTrashStorage(db);
    const chat = (await chats.create({ name: "Swipe delete", mode: "conversation", characterIds: [] }))!;
    const user = (await chats.createMessage({ chatId: chat.id, role: "user", content: "open the gate" }))!;
    const reply = (await chats.createMessage({ chatId: chat.id, role: "assistant", content: "swipe 0" }))!;
    const book = (await lorebooks.create({ name: "Swipe delete book", chatId: chat.id }))!;
    const keeperOn = (swipeIndex: number, extraRefs: Array<{ id: string; swipeIndex: number | null }> = []) => ({
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [...extraRefs, { id: reply.id, swipeIndex }],
    });
    const entry = async (name: string, content: string, provenance: ReturnType<typeof keeperOn>) =>
      (await lorebooks.createEntry({ lorebookId: book.id, name, content, keys: [name.toLowerCase()], ...provenance }))!;
    const abandoned = await entry("Abandoned", "Swipe 0 invented this.", keeperOn(0));
    const tower = await entry("Tower", "The tower stands.", keeperOn(0));
    await chats.addSwipe(reply.id, "swipe 1");
    await lorebooks.updateEntry(tower.id, { content: "The tower fell.", ...keeperOn(1) });
    const clara = await entry("Clara", "Clara is a courier.", keeperOn(1));
    await chats.addSwipe(reply.id, "swipe 2");
    const gate = await entry("Gate", "The gate is open.", keeperOn(2));
    const note = await entry("Note", "The note is signed.", keeperOn(2, [{ id: user.id, swipeIndex: null }]));
    await trash.trashMessages(chat.id, [user.id]);
    assert.equal(await lorebooks.getEntry(note.id), null, "trashing the user turn takes its note");

    await chats.removeSwipe(reply.id, 0);
    assert.ok(
      !db._fileStore.getFullyResidentLazyTables().has("message_trash"),
      "the delete reads only this chat's trash, not every chat's",
    );
    assert.equal((await chats.getMessage(reply.id))?.activeSwipeIndex, 1, "the shown swipe moved down to 1");
    assert.equal(await lorebooks.getEntry(abandoned.id), null, "lore only the deleted swipe wrote goes with it");
    const refs = async (id: string) => (await lorebooks.getEntry(id))?.sourceMessageRefs;
    assert.deepEqual(await refs(clara.id), [{ id: reply.id, swipeIndex: 0 }], "refs follow their swipe down");
    assert.deepEqual(await refs(gate.id), [{ id: reply.id, swipeIndex: 1 }]);
    const towerRow = await storedRow(tower.id);
    assert.deepEqual(
      [towerRow?.content, JSON.parse(towerRow!.sourceMessageRefs), towerRow?.previousContent],
      ["The tower fell.", [{ id: reply.id, swipeIndex: 0 }], null],
      "an undo the deleted swipe wrote is dropped",
    );
    const shown = async () =>
      (await lorebooks.withActiveSwipes(await lorebooks.listEntries(book.id))).map((item) => item.content).sort();
    assert.deepEqual(await shown(), ["The gate is open."], "the shown swipe reads only its own lore");
    await chats.setActiveSwipe(reply.id, 0);
    assert.deepEqual(await shown(), ["Clara is a courier.", "The tower fell."], "the old swipe 1 keeps its lore at 0");
    await chats.setActiveSwipe(reply.id, 1);

    const trashed = (await trash.list(chat.id)).find((item) => item.messageId === user.id)!;
    await trash.restore(chat.id, [trashed.id]);
    assert.deepEqual(
      await refs(note.id),
      [
        { id: user.id, swipeIndex: null },
        { id: reply.id, swipeIndex: 1 },
      ],
      "restored lore comes back under the renumbered swipe",
    );
  }

  // ── parts 10–15 (#9999 second review): a regenerate cancels the replaced swipe's agents only once it has saved its
  //    swipe (10, 13), a swipe delete waits for the agents it cancels (12), two agents in one turn (11), the generate
  //    route holds a regenerate's tool writes until it saves a swipe (13), lore timing (14) and what {{include::}}
  //    looks up (15). ──

  // ── part 10: a regenerate that saves no swipe leaves the replaced reply's agents running ──
  // The reply stays shown, so its Lorebook Keeper and trackers must finish. This regenerate fails at once: no connection.
  {
    const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
    const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
    const chat = (await chats.create({ name: "Failed regenerate keeps agents", mode: "roleplay", characterIds: [] }))!;
    await chats.createMessage({ chatId: chat.id, role: "user", content: "go on" });
    const reply = (await chats.createMessage({ chatId: chat.id, role: "assistant", content: "swipe 0" }))!;
    const app = Fastify();
    app.decorate("db", db);
    await generateRoutes(app as never);
    const runs = (app as unknown as { activeAgentRuns: Map<string, Set<unknown>> }).activeAgentRuns;
    const shown = { abortController: new AbortController(), backendUrl: null, messageId: reply.id, swipeIndex: 0 };
    runs.set(chat.id, new Set([shown]));
    try {
      await app.inject({ method: "POST", url: "/", payload: { chatId: chat.id, regenerateMessageId: reply.id } });
      assert.equal((await chats.getSwipes(reply.id)).length, 1, "the regenerate saved nothing");
      assert.equal(shown.abortController.signal.aborted, false, "the shown reply's agents go on");
    } finally {
      runs.clear();
      await app.close();
    }
  }

  // ── part 11: a second agent writing an entry in the same turn keeps the turn's undo ──
  // Keeper writes the tower from swipe 1 over swipe 0's; a custom agent then writes it from the same swipe.
  {
    const { persistLorebookKeeperUpdates } =
      await import("../../../packages/server/src/routes/generate/lorebook-keeper-utils.js");
    const { chat, reply, book, tower } = await rollbackFixture("Two agents one turn");
    await chats.addSwipe(reply.id, "swipe 1");
    const write = (sourceAgentId: string, update: Record<string, unknown>) =>
      persistLorebookKeeperUpdates({
        lorebooksStore: lorebooks,
        chatId: chat.id,
        chatName: "Two agents one turn",
        preferredTargetLorebookId: book.id,
        writableLorebookIds: [book.id],
        sourceAgentId,
        sourceMessageRefs: [{ id: reply.id, swipeIndex: 1 }],
        updates: [update],
      });
    await write("lorebook-keeper", { name: "Burned tower", content: "Keeper: the tower still stands." });
    await write("custom-agent", { name: "Burned tower", newFacts: ["Custom: the bell rang."] });
    const towerView = async () =>
      (await lorebooks.withActiveSwipes(await lorebooks.listEntries(book.id)))
        .filter((entry) => entry.name === "Burned tower")
        .map((entry) => entry.content);
    const [swipeOneTower] = await towerView();
    assert.ok(
      swipeOneTower?.includes("Keeper: the tower still stands.") && swipeOneTower.includes("Custom: the bell rang."),
      `swipe 1 reads both agents' writes: ${swipeOneTower}`,
    );
    assert.equal(
      (await storedRow(tower.id))?.previousContent,
      "The tower burned down.",
      "swipe 0's tower stays the undo",
    );
    await chats.setActiveSwipe(reply.id, 0);
    assert.deepEqual(await towerView(), ["The tower burned down."], "swiping back reads swipe 0's tower");
  }

  // ── part 12: deleting a swipe cancels agents still working for it or a later swipe, and waits for them ──
  // Their refs name the swipe numbers from before the delete, so their lore would land under a number that is gone or
  // now names another swipe. A cancelled run can still be writing; the delete renumbers only once it has unwound. A
  // request still generating (Conversation and Game mode run their agents until it ends) refuses the delete instead.
  {
    const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
    const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
    const chat = (await chats.create({ name: "Delete cancels", mode: "roleplay", characterIds: [] }))!;
    const reply = (await chats.createMessage({ chatId: chat.id, role: "assistant", content: "swipe 0" }))!;
    const other = (await chats.createMessage({ chatId: chat.id, role: "assistant", content: "other" }))!;
    await chats.addSwipe(reply.id, "swipe 1");
    await chats.addSwipe(reply.id, "swipe 2");
    const runs = new Map<string, Set<{ abortController: AbortController; messageId: string; swipeIndex: number }>>();
    const generations = new Map<string, { abortController: AbortController }>();
    const app = Fastify();
    app.decorate("db", db);
    app.decorate("activeAgentRuns", runs);
    app.decorate("activeGenerations", generations);
    await app.register(chatsRoutes, { prefix: "/api/chats" });
    const run = (messageId: string, swipeIndex: number) => ({
      abortController: new AbortController(),
      messageId,
      swipeIndex,
    });
    // Like a generate run, it leaves the registry when it has unwound: here 300 ms after it is cancelled, noting how
    // many swipes the message had at that point.
    let swipesWhenUnwound: number | null = null;
    const unwindsLate = (entry: ReturnType<typeof run>) => {
      entry.abortController.signal.addEventListener("abort", () => {
        setTimeout(async () => {
          swipesWhenUnwound = (await chats.getSwipes(reply.id)).length;
          runs.get(chat.id)?.delete(entry);
        }, 300);
      });
      return entry;
    };
    try {
      const generating = { abortController: new AbortController() };
      generations.set(chat.id, generating);
      for (const url of ["swipes/2", "swipes/others/2"]) {
        const refused = await app.inject({
          method: "DELETE",
          url: `/api/chats/${chat.id}/messages/${reply.id}/${url}`,
        });
        assert.equal(refused.statusCode, 409, `a generation still running refuses DELETE ${url}`);
      }
      assert.equal((await chats.getSwipes(reply.id)).length, 3, "and nothing is deleted");
      // Stopped, it is waited for as generate waits for it.
      generating.abortController.abort();
      setTimeout(() => generations.delete(chat.id), 300);

      const [onZero, onTwo, onOther] = [run(reply.id, 0), unwindsLate(run(reply.id, 2)), run(other.id, 2)];
      runs.set(chat.id, new Set([onZero, onTwo, onOther]));
      const deleted = await app.inject({
        method: "DELETE",
        url: `/api/chats/${chat.id}/messages/${reply.id}/swipes/1`,
      });
      assert.equal(deleted.statusCode, 200, deleted.body);
      assert.equal(onTwo.abortController.signal.aborted, true, "a later swipe's agents stop");
      assert.equal(swipesWhenUnwound, 3, "the delete waited for them before renumbering");
      assert.equal(onZero.abortController.signal.aborted, false, "an earlier swipe keeps its number and its agents");
      assert.equal(onOther.abortController.signal.aborted, false, "another message's agents go on");

      const kept = unwindsLate(run(reply.id, 1));
      runs.set(chat.id, new Set([kept]));
      const others = await app.inject({
        method: "DELETE",
        url: `/api/chats/${chat.id}/messages/${reply.id}/swipes/others/1`,
      });
      assert.equal(others.statusCode, 200, others.body);
      assert.equal(kept.abortController.signal.aborted, true, "the kept swipe moves down to 0, so its agents stop");

      // An agent retry that has read the chat but not yet named its swipe would keep the numbers from before the
      // delete, so the delete waits for it: refused, nothing deleted.
      await chats.addSwipe(reply.id, "swipe again");
      const pending = {
        abortController: new AbortController(),
        messageId: null,
        swipeIndex: null,
        targetPending: true,
      };
      runs.set(chat.id, new Set([pending as never]));
      const waiting = await app.inject({
        method: "DELETE",
        url: `/api/chats/${chat.id}/messages/${reply.id}/swipes/0`,
      });
      assert.equal(waiting.statusCode, 409, "a retry still naming its swipe refuses the delete");
      assert.equal(pending.abortController.signal.aborted, false, "and is left to run");
      assert.equal((await chats.getSwipes(reply.id)).length, 2, "nothing is deleted");

      // A cancelled run still registered after the wait could still land its write after the renumbering: refused.
      const stuck = run(reply.id, 1);
      runs.set(chat.id, new Set([stuck]));
      const timedOut = await app.inject({
        method: "DELETE",
        url: `/api/chats/${chat.id}/messages/${reply.id}/swipes/0`,
      });
      assert.equal(timedOut.statusCode, 409, "a cancelled run that has not unwound refuses the delete");
      assert.equal(stuck.abortController.signal.aborted, true, "it was cancelled");
      assert.equal((await chats.getSwipes(reply.id)).length, 2, "nothing is deleted");
    } finally {
      await app.close();
    }
  }

  // ── part 13: the generate route holds a regenerate's tool writes until it saves a swipe ──
  // Two custom agents add to the tower before the reply is written. A reply of commands only still adds a swipe (its
  // hidden anchor), so the writes land on it, as one turn's, and the replaced swipe's agents stop; a failed reply adds
  // none, so the writes are dropped and those agents go on.
  {
    const { createServer } = await import("node:http");
    const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
    const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
    const { createAgentsStorage } = await import("../../../packages/server/src/services/storage/agents.storage.js");
    const { createConnectionsStorage } =
      await import("../../../packages/server/src/services/storage/connections.storage.js");
    let mainReply: string | null = null;
    let towerId = "";
    // When the main request comes, the agent has already called the tool: what storage holds then.
    let towerAtMainRequest: unknown = null;
    // Each agent's tool call, by the text it saves: answered as written or not.
    const toolAnswered = new Map<string, boolean>();
    const provider = createServer(async (request, response) => {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(Buffer.from(chunk));
      const body = JSON.parse(Buffer.concat(chunks).toString());
      const agentCall = (body.tools ?? []).length > 0 || body.messages.some((m: { role: string }) => m.role === "tool");
      if (!agentCall) towerAtMainRequest = (await lorebooks.getEntry(towerId))?.content;
      if (!agentCall && mainReply === null) {
        response.writeHead(500, { "content-type": "application/json" });
        response.end(JSON.stringify({ error: { message: "provider down" } }));
        return;
      }
      const content = JSON.stringify(body.messages).includes("Ring the bell.")
        ? "The bell rang."
        : "The tower still stands.";
      const toolCall = {
        index: 0,
        id: "call_save",
        type: "function",
        function: {
          name: "save_lorebook_entry",
          arguments: JSON.stringify({ name: "Burned tower", content, mode: "append" }),
        },
      };
      const toolResult = body.messages.find((m: { role: string }) => m.role === "tool");
      if (toolResult) toolAnswered.set(content, JSON.parse(toolResult.content).applied === true);
      const [delta, finish] = !agentCall
        ? [{ content: mainReply }, "stop"]
        : toolResult
          ? [{ content: "{}" }, "stop"]
          : [{ tool_calls: [toolCall] }, "tool_calls"];
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.end(
        [
          { choices: [{ index: 0, delta, finish_reason: null }] },
          { choices: [{ index: 0, delta: {}, finish_reason: finish }] },
        ]
          .map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`)
          .join("") + "data: [DONE]\n\n",
      );
    });
    const runs = new Map<string, Set<unknown>>();
    const app = Fastify();
    app.decorate("db", db);
    app.decorate("activeAgentRuns", runs);
    await app.register(generateRoutes, { prefix: "/api/generate" });
    try {
      await new Promise<void>((done) => provider.listen(0, "127.0.0.1", done));
      const { port } = provider.address() as { port: number };
      const connection = await createConnectionsStorage(db).create({
        name: "Local fixture",
        provider: "custom",
        baseUrl: `http://127.0.0.1:${port}/v1`,
        model: "fixture",
        apiKey: "fixture",
      });
      const regenerate = async (label: string) => {
        const chat = (await chats.create({
          name: label,
          mode: "conversation",
          characterIds: [],
          connectionId: connection.id,
          promptPresetId: null,
        }))!;
        await chats.createMessage({ chatId: chat.id, role: "user", content: "Begin." });
        const reply = (await chats.createMessage({ chatId: chat.id, role: "assistant", content: "It burned." }))!;
        const book = (await lorebooks.create({ name: `${label} book`, chatId: chat.id }))!;
        const tower = (await lorebooks.createEntry({
          lorebookId: book.id,
          name: "Burned tower",
          content: "The tower burned down.",
          keys: ["tower"],
          sourceAgentId: "lorebook-keeper",
          sourceMessageRefs: [{ id: reply.id, swipeIndex: 0 }],
        }))!;
        towerId = tower.id;
        towerAtMainRequest = null;
        toolAnswered.clear();
        const saver = (promptTemplate: string) =>
          createAgentsStorage(db).create({
            type: `${label}-${promptTemplate}`.toLowerCase().replace(/\W+/g, "-"),
            name: promptTemplate,
            phase: "pre_generation",
            connectionId: connection.id,
            promptTemplate,
            settings: { enabledTools: ["save_lorebook_entry"], writableLorebookId: book.id },
          });
        const savers = [(await saver("Save the tower."))!, (await saver("Ring the bell."))!];
        await chats.patchMetadata(chat.id, { enableAgents: true, activeAgentIds: savers.map((agent) => agent.type) });
        // The replaced swipe's Lorebook Keeper, still running.
        const shownRun = {
          abortController: new AbortController(),
          backendUrl: null,
          messageId: reply.id,
          swipeIndex: 0,
        };
        runs.set(chat.id, new Set([shownRun]));
        await app.inject({
          method: "POST",
          url: "/api/generate/",
          payload: { chatId: chat.id, regenerateMessageId: reply.id },
        });
        runs.delete(chat.id);
        const entry = await lorebooks.getEntry(tower.id);
        return {
          swipe: (await chats.getMessage(reply.id))?.activeSwipeIndex,
          entry: [entry?.content, entry?.sourceMessageRefs],
          undo: (await storedRow(tower.id))?.previousContent,
          cancelled: shownRun.abortController.signal.aborted,
          reply,
        };
      };

      mainReply = '[react: emoji="😂"]';
      const anchored = await regenerate("Commands-only regenerate");
      assert.deepEqual(
        [...toolAnswered.entries()].sort(),
        [
          ["The bell rang.", true],
          ["The tower still stands.", true],
        ],
        "both agents' tool calls were answered as written",
      );
      assert.equal(towerAtMainRequest, "The tower burned down.", "but held: storage was unchanged before the save");
      assert.equal(anchored.swipe, 1, "the hidden anchor is the new swipe");
      assert.deepEqual(
        [String(anchored.entry[0]).split("\n\n").sort(), anchored.entry[1]],
        [["The bell rang.", "The tower still stands."], [{ id: anchored.reply.id, swipeIndex: 1 }]],
        "the agents' writes land on the new swipe, building on nothing of the replaced one",
      );
      assert.equal(
        anchored.undo,
        "The tower burned down.",
        "the second agent's write keeps swipe 0's tower as the undo",
      );
      assert.equal(anchored.cancelled, true, "the replaced swipe's agents stop once the new swipe is saved");

      mainReply = null;
      const failed = await regenerate("Failed regenerate");
      assert.deepEqual(
        [...toolAnswered.entries()].sort(),
        [
          ["The bell rang.", true],
          ["The tower still stands.", true],
        ],
        "both agents' tool calls were answered as written",
      );
      assert.equal(
        towerAtMainRequest,
        "The tower burned down.",
        "but held: storage was unchanged when the reply failed",
      );
      assert.equal(failed.swipe, 0, "a failed regenerate adds no swipe");
      assert.deepEqual(
        failed.entry,
        ["The tower burned down.", [{ id: failed.reply.id, swipeIndex: 0 }]],
        "the held writes are dropped, so the reply still shown keeps its lore",
      );
      assert.equal(failed.cancelled, false, "and its agents go on");
    } finally {
      provider.closeAllConnections();
      await new Promise<void>((done) => provider.close(() => done()));
      await app.close();
    }
  }

  // ── part 14: lore timing of an entry hidden only for a regenerate stays ──
  // The replaced reply's entry is on cooldown. The regenerate's scan leaves it out; if the regenerate saves no swipe
  // the entry is shown again, so its cooldown must still be there.
  {
    const { processLorebooks } = await import("../../../packages/server/src/services/lorebook/index.js");
    const { chat, reply, book, clara, tower } = await rollbackFixture("Regenerate timing");
    await lorebooks.updateEntry(tower.id, { cooldown: 3 });
    const cooling = { lastActivatedAt: 2, stickyCount: 0, cooldownRemaining: 3, delayRemaining: 0 };
    const scan = async (swipeOverride?: ReadonlyMap<string, number>) =>
      (
        await processLorebooks(db, [{ role: "user", content: "the tower" }] as never, null, {
          chatId: chat.id,
          activeLorebookIds: [book.id],
          entryTimingStates: { [tower.id]: cooling },
          swipeOverride,
        })
      ).updatedEntryTimingStates?.[tower.id];
    assert.deepEqual(
      await scan(new Map([[reply.id, -1]])),
      cooling,
      "the regenerate keeps the hidden entry's cooldown",
    );
    assert.equal((await scan())?.cooldownRemaining, 2, "an ordinary scan still counts it down");
    await lorebooks.updateEntry(clara.id, { enabled: false });
    assert.deepEqual(
      await scan(new Map([[reply.id, -1]])),
      cooling,
      "also when the hidden entry was the only one the scan had",
    );
  }

  // ── part 15: {{include::}} looks up swipes only for agent lore an include reaches ──
  // Every chat with Keeper lore would otherwise load, for a chat whose includes reach none of it.
  {
    const { loadLorebookIncludesFor } = await import("../../../packages/server/src/services/prompt/macro-context.js");
    const keeperChat = (await chats.create({ name: "Keeper elsewhere", mode: "roleplay", characterIds: [] }))!;
    const keeperReply = (await chats.createMessage({ chatId: keeperChat.id, role: "assistant", content: "far" }))!;
    const keeperBook = (await lorebooks.create({ name: "Far keeper book" }))!;
    await lorebooks.createEntry({
      lorebookId: keeperBook.id,
      name: "Far fact",
      content: "A fact from another chat.",
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [{ id: keeperReply.id, swipeIndex: 0 }],
    });
    const plainChat = (await chats.create({ name: "Plain includes", mode: "roleplay", characterIds: [] }))!;
    const plainBook = (await lorebooks.create({ name: "Plain include book" }))!;
    await lorebooks.createEntry({ lorebookId: plainBook.id, name: "Town", content: "A quiet town." });
    for (let i = 0; i < 3; i++) {
      const filler = (await chats.create({ name: `Filler ${i}`, mode: "roleplay", characterIds: [] }))!;
      await chats.createMessage({ chatId: filler.id, role: "user", content: "hi" });
    }
    await chats.createMessage({ chatId: plainChat.id, role: "user", content: "hello" });
    await db._fileStore.trimResidentChatUnits(2);
    const keeperChatLoaded = () => db._fileStore.getResidentChatUnits().has(keeperChat.id);
    assert.equal(keeperChatLoaded(), false, "the Keeper chat starts unloaded");
    const includes = await loadLorebookIncludesFor(db, plainChat.id, ["{{include::Plain include book::Town}}"]);
    assert.equal(includes?.entries.find((entry) => entry.name === "Town")?.content, "A quiet town.");
    assert.equal(keeperChatLoaded(), false, "an include of plain lore loads no chat with Keeper lore");
    const reached = await loadLorebookIncludesFor(db, plainChat.id, ["{{include::Far keeper book::Far fact}}"]);
    assert.equal(reached?.entries.find((entry) => entry.name === "Far fact")?.content, "A fact from another chat.");
    assert.equal(keeperChatLoaded(), true, "one that reaches Keeper lore looks up its swipe");
  }

  // ── part 16: an include through an entry's earlier version is viewed too ──
  // A reached entry that reads as its earlier version can include one its stored text never names; that one is looked
  // up as well, so lore only the left swipe wrote never comes back through it.
  {
    const { loadLorebookIncludesFor } = await import("../../../packages/server/src/services/prompt/macro-context.js");
    const nestChat = (await chats.create({ name: "Nested includes", mode: "roleplay", characterIds: [] }))!;
    const earlier = (await chats.createMessage({ chatId: nestChat.id, role: "assistant", content: "earlier" }))!;
    const reply = (await chats.createMessage({ chatId: nestChat.id, role: "assistant", content: "left" }))!;
    const nestBook = (await lorebooks.create({ name: "Nest book" }))!;
    const keeper = (messageId: string) => ({
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [{ id: messageId, swipeIndex: 0 }],
    });
    const outer = (await lorebooks.createEntry({
      lorebookId: nestBook.id,
      name: "Outer",
      content: "{{include::Nest book::Inner}}",
      ...keeper(earlier.id),
    }))!;
    await lorebooks.updateEntry(outer.id, { content: "Outer from the left swipe.", ...keeper(reply.id) });
    await lorebooks.createEntry({
      lorebookId: nestBook.id,
      name: "Inner",
      content: "Inner from the left swipe.",
      ...keeper(reply.id),
    });
    await chats.addSwipe(reply.id, "regenerated");
    await chats.setActiveSwipe(reply.id, 1);
    const includes = await loadLorebookIncludesFor(db, nestChat.id, ["{{include::Nest book::Outer}}"]);
    const nested = includes?.entries.filter((entry) => entry.lorebookId === nestBook.id);
    assert.deepEqual(
      nested?.map((entry) => [entry.name, entry.content]),
      [["Outer", "{{include::Nest book::Inner}}"]],
      "the earlier version's include of lore only the left swipe wrote reaches nothing",
    );
  }

  // ── an explicit-but-empty refs array still stamps (agent rewrite on a turn
  //    whose anchors were unavailable keeps its attribution + snapshot, so a
  //    later anchored rewrite can still be unwound) ──
  {
    const chat = await chats.create({ name: "Empty refs chat", mode: "conversation", characterIds: [] });
    const book3 = await lorebooks.create({ name: "Empty refs book", chatId: chat!.id });
    assert.ok(chat && book3);
    const entry = await lorebooks.createEntry({
      lorebookId: book3.id,
      name: "Anchored lore",
      content: "First state.",
      keys: ["anchor"],
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [{ id: "m-earlier", swipeIndex: 0 }],
    });
    assert.ok(entry);
    const { persistLorebookKeeperUpdates } =
      await import("../../../packages/server/src/routes/generate/lorebook-keeper-utils.js");
    await persistLorebookKeeperUpdates({
      lorebooksStore: lorebooks,
      chatId: chat!.id,
      chatName: "Empty refs chat",
      preferredTargetLorebookId: book3.id,
      writableLorebookIds: [book3.id],
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [],
      updates: [
        { name: "Anchored lore", content: "Intermediate state.", keys: ["anchor"], targetLorebook: book3.name },
        { name: "Anchored lore", content: "Second state.", keys: ["anchor"] },
        { name: "New unanchored lore", content: "Intermediate new state." },
        { name: "New unanchored lore", content: "Final new state." },
      ],
    });
    const rewritten = await lorebooks.getEntry(entry.id);
    assert.ok(rewritten);
    assert.equal(rewritten.sourceAgentId, "lorebook-keeper", "empty refs must not strip attribution");
    assert.deepEqual(rewritten.sourceMessageRefs, []);
    assert.equal(rewritten.content, "Second state.");
    const row = (
      await db.select().from((await import("../../../packages/server/src/db/schema/lorebooks.js")).lorebookEntries)
    ).find((candidate: { id: string }) => candidate.id === entry.id);
    assert.equal(row.previousContent, "First state.", "empty-refs rewrite still snapshots");
    const newEntry = (await db.select().from(lorebookEntries)).find((entry) => entry.name === "New unanchored lore");
    assert.equal(newEntry?.previousContent, null, "new entries must not acquire an intermediate undo snapshot");
  }

  // Tools can run before the assistant exists; bind their writes after save without
  // overwriting a human edit, and preserve the pre-turn snapshot across repeated calls.
  for (const hasUserSource of [true, false]) {
    const { resolveGenerationTools } =
      await import("../../../packages/server/src/services/generation/tool-resolution-runtime.js");
    const { stampLorebookWriteApprovalSource, buildLorebookWriteApprovalProposal } =
      await import("../../../packages/server/src/routes/generate/agent-write-approval.js");
    const chat = (await chats.create({ name: "Tool provenance", mode: "roleplay", characterIds: [] }))!;
    const user = (await chats.createMessage({ chatId: chat.id, role: "user", content: "Inspect the ledger" }))!;
    const toolBook = (await lorebooks.create({ name: "Tool lore" }))!;
    let refs: Array<{ id: string; swipeIndex: number | null }> = hasUserSource
      ? [{ id: user.id, swipeIndex: null }]
      : [];
    const agent = {
      id: "tool-keeper",
      type: "tool-keeper",
      name: "Tool keeper",
      phase: "parallel",
      promptTemplate: "Save facts",
      connectionId: null,
      settings: {
        enabledTools: ["save_lorebook_entry"],
        writableLorebookId: toolBook.id,
        newLorebookEntryOrder: hasUserSource ? "growing" : 42,
      },
      isCustomAgent: true,
      provider: {},
      model: "fixture",
    } as any;
    const runtime = await resolveGenerationTools({
      requestBody: {},
      chatId: chat.id,
      chatMetadata: {},
      chats,
      agentsStore: {},
      customToolsStore: { listEnabled: async () => [] },
      lorebooksStore: lorebooks,
      resolvedAgents: [agent],
      enabledConfigs: [],
      promptCharacterIds: [],
      personaId: null,
      activeLorebookIds: [],
      excludedLorebookIds: [],
      excludedSourceAgentIds: [],
      gameState: null,
      gameSpotifyMusicEnabled: false,
      agentContext: {
        chatId: chat.id,
        chatMode: "roleplay",
        recentMessages: hasUserSource ? [{ id: user.id, role: "user", content: user.content }] : [],
        mainResponse: null,
        gameState: null,
        characters: [],
        persona: null,
        memory: {},
        writableLorebookIds: [toolBook.id],
        chatSummary: null,
      },
      emitMetadataPatch() {},
      getLorebookSourceMessageRefs: () => refs,
    });
    const save = async (name: string, content: string, mode: string) => {
      const result = JSON.parse(
        await agent.toolContext.executeToolCall({
          id: name,
          type: "function",
          function: {
            name: "save_lorebook_entry",
            arguments: JSON.stringify({ name, content, keys: ["ledger"], mode }),
          },
        }),
      );
      assert.equal(result.applied, true, JSON.stringify(result));
      return result.entryId as string;
    };
    const createdId = await save("New fact", "Invented claim", "create");
    await save("New fact", "Second invented claim", "append");
    assert.equal((await lorebooks.getEntry(createdId))?.order, hasUserSource ? 1 : 42);
    const original = (await lorebooks.createEntry({
      lorebookId: toolBook.id,
      name: "Old fact",
      content: "Original handwritten fact",
      keys: ["ledger"],
    }))!;
    await save("Old fact", "Invented replacement", "replace");
    await save("Old fact", "Extra invented detail", "append");
    const humanId = await save("Human owned", "Agent draft", "create");
    assert.equal((await lorebooks.getEntry(humanId))?.order, hasUserSource ? 101 : 42);
    await lorebooks.updateEntry(humanId, { content: "Human correction" });
    const assistant = (await chats.createMessage({
      chatId: chat.id,
      role: "assistant",
      content: "The invented events",
    }))!;
    refs = [...refs, { id: assistant.id, swipeIndex: 0 }];
    await runtime.finalizeLorebookWrites();
    assert.deepEqual((await lorebooks.getEntry(createdId))?.sourceMessageRefs, refs);
    assert.equal((await lorebooks.getEntry(humanId))?.sourceAgentId, null, "late binding cannot reclaim a human edit");
    const proposal = buildLorebookWriteApprovalProposal({
      chatId: chat.id,
      agentType: agent.type,
      agentName: agent.name,
      updates: [{ name: "Approved fact", content: "Claim" }],
      sourceAgentId: agent.id,
      sourceMessageRefs: [{ id: user.id, swipeIndex: null }],
    });
    const stamped = stampLorebookWriteApprovalSource({ requiresApproval: true, approval: proposal }, agent.id, refs);
    assert.deepEqual(
      stamped.approval.payload?.sourceMessageRefs,
      refs,
      "final proposals include the saved assistant and its swipe",
    );
    assert.equal(stamped.approval.text, proposal.text, "adding provenance preserves the user's approval text");
    await chats.removeMessage(assistant.id);
    assert.equal(
      await lorebooks.getEntry(createdId),
      null,
      "deleting only the assistant cascades repeated pre-save tool writes",
    );
    assert.equal(
      (await lorebooks.getEntry(original.id))?.content,
      "Original handwritten fact",
      "same-turn writes retain the original undo snapshot",
    );
    assert.equal((await lorebooks.getEntry(humanId))?.content, "Human correction");
  }

  // ── part 5: CodeRabbit review fixes ──
  {
    // (a) A chatId-scoped bulk deletion must not cascade ids it did not
    // actually remove (wrong-chat or nonexistent ids keep their messages, so
    // their lore must survive).
    const chatA = await chats.create({ name: "Scope A", mode: "conversation", characterIds: [] });
    const chatB = await chats.create({ name: "Scope B", mode: "conversation", characterIds: [] });
    const msgB = await chats.createMessage({ chatId: chatB!.id, role: "assistant", content: "scope test" });
    const scopedEntry = await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Cross-scope lore",
      content: "Anchored to a message in another chat.",
      keys: ["scope"],
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [{ id: msgB!.id, swipeIndex: 0 }],
    });
    await chats.removeMessages([msgB!.id], chatA!.id);
    assert.ok(
      await lorebooks.getEntry(scopedEntry!.id),
      "scoped deletion that kept the message must not cascade its lore",
    );
    await chats.removeMessages([msgB!.id]);
    assert.equal(await lorebooks.getEntry(scopedEntry!.id), null, "the real deletion cascades");

    // (b) Revert restores the PREVIOUS author, not the newest one.
    const chatC = await chats.create({ name: "Dual author chat", mode: "conversation", characterIds: [] });
    const msgA = await chats.createMessage({ chatId: chatC!.id, role: "user", content: "agent a turn" });
    const msgB2 = await chats.createMessage({ chatId: chatC!.id, role: "assistant", content: "agent b turn" });
    const dual = await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Dual author",
      content: "Agent A state.",
      keys: ["dual"],
      sourceAgentId: "agent-a",
      sourceMessageRefs: [{ id: msgA!.id, swipeIndex: null }],
    });
    await lorebooks.updateEntry(dual!.id, {
      content: "Agent B state.",
      sourceAgentId: "agent-b",
      sourceMessageRefs: [{ id: msgB2!.id, swipeIndex: 0 }],
    });
    await chats.removeMessages([msgB2!.id], chatC!.id);
    const dualReverted = await lorebooks.getEntry(dual!.id);
    assert.ok(dualReverted, "agent B rewrite reverts");
    assert.equal(dualReverted.content, "Agent A state.");
    assert.equal(dualReverted.sourceAgentId, "agent-a", "revert restores the previous author");

    // (c) Folder clones are user-directed copies: born manual, immune to the
    // source entries' message cascade.
    const chatD = await chats.create({ name: "Clone chat", mode: "conversation", characterIds: [] });
    const msgD = await chats.createMessage({ chatId: chatD!.id, role: "assistant", content: "clone test" });
    const folder = await lorebooks.createFolder(book.id, { name: "To clone" });
    const folderEntry = await lorebooks.createEntry({
      lorebookId: book.id,
      folderId: folder!.id,
      name: "Folder lore",
      content: "Authored inside a folder.",
      keys: ["folder"],
      sourceAgentId: "lorebook-keeper",
      sourceMessageRefs: [{ id: msgD!.id, swipeIndex: 0 }],
    });
    const clonedRoot = (await lorebooks.cloneFolder(folder!.id, book.id)) as { id: string } | null;
    const newRootId = clonedRoot!.id;
    const clones = (await lorebooks.listEntries(book.id)).filter((e) => e.folderId === newRootId);
    assert.equal(clones.length, 1, "clone landed in the cloned folder");
    assert.equal(clones[0].sourceAgentId, null, "clone is born manual, not attributed");
    assert.deepEqual(clones[0].sourceMessageRefs, [], "clone carries no source refs");
    await chats.removeMessages([msgD!.id]);
    assert.equal(await lorebooks.getEntry(folderEntry!.id), null, "original cascaded with its message");
    const cloneAfter = (await lorebooks.listEntries(book.id)).find((e) => e.folderId === newRootId);
    assert.ok(cloneAfter, "clone survives the source message's deletion");
  }

  // Message deletion must release its transaction before waiting on metadata queues.
  // Each nonempty chunk commits message and lore deletion together, with one lore scan.
  for (const bulk of [false, true]) {
    const chat = (await chats.create({ name: "Queued lore cleanup", mode: "roleplay", characterIds: [] }))!;
    const first = (await chats.createMessage({ chatId: chat.id, role: "assistant", content: "First" }))!;
    const last = (await chats.createMessage({ chatId: chat.id, role: "assistant", content: "Last" }))!;
    const entry = (await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Queued fact",
      content: "Invented",
      sourceAgentId: "keeper",
      sourceMessageRefs: [{ id: first.id, swipeIndex: 0 }],
    }))!;
    await chats.patchMetadata(chat.id, { entryStateOverrides: { [entry.id]: { enabled: false } } });
    let releaseMetadata!: () => void;
    const metadataGate = new Promise<void>((resolve) => {
      releaseMetadata = resolve;
    });
    let metadataAcquired!: () => void;
    const acquired = new Promise<void>((resolve) => {
      metadataAcquired = resolve;
    });
    const edit = withChatMetadataPatchQueue(chat.id, async () => {
      metadataAcquired();
      await metadataGate;
      await chats.patchMetadata(chat.id, { concurrentSetting: "retained" }, { metadataQueueHeld: true });
    });
    await acquired;
    const originalTransaction = db.transaction;
    const originalSelect = db.select;
    let transactionEntered!: () => void;
    const entered = new Promise<void>((resolve) => {
      transactionEntered = resolve;
    });
    let loreScans = 0;
    db.transaction = ((operation: any) =>
      originalTransaction.call(db, async (tx: any) => {
        transactionEntered();
        return operation(tx);
      })) as typeof db.transaction;
    db.select = ((...args: any[]) => {
      const query = (originalSelect as any).apply(db, args);
      const from = query.from;
      query.from = (table: any) => {
        if (table === lorebookEntries) loreScans += 1;
        return from.call(query, table);
      };
      return query;
    }) as typeof db.select;
    // An uncaught watchdog also fails when a lock inversion prevents finally/closeDB from completing.
    const watchdog = setTimeout(() => {
      throw new Error("Message deletion and queued metadata deadlocked");
    }, 3000);
    try {
      const deletion = bulk
        ? chats.removeMessages([first.id, ...Array.from({ length: 499 }, (_, i) => `missing-${i}`), last.id], chat.id)
        : chats.removeMessage(first.id);
      await entered;
      releaseMetadata();
      await Promise.all([edit, deletion]);
      assert.equal(loreScans, bulk ? 2 : 1, "one agent-lore scan per nonempty deletion chunk");
    } finally {
      clearTimeout(watchdog);
      releaseMetadata();
      db.transaction = originalTransaction;
      db.select = originalSelect;
    }
    const metadata = JSON.parse((await chats.getById(chat.id))!.metadata);
    assert.equal(metadata.concurrentSetting, "retained");
    assert.deepEqual(metadata.entryStateOverrides, {});
    assert.equal(await lorebooks.getEntry(entry.id), null);
  }

  // A later chunk failure still cleans up lore from chunks already committed.
  {
    const chat = (await chats.create({ name: "Partial deletion", mode: "roleplay", characterIds: [] }))!;
    const entries = [];
    const messageIds = [];
    for (const content of ["Committed", "Failed"]) {
      const message = (await chats.createMessage({ chatId: chat.id, role: "assistant", content }))!;
      messageIds.push(message.id);
      entries.push(
        (await lorebooks.createEntry({
          lorebookId: book.id,
          name: content,
          content,
          sourceAgentId: "keeper",
          sourceMessageRefs: [{ id: message.id, swipeIndex: 0 }],
        }))!,
      );
    }
    await chats.patchMetadata(chat.id, {
      entryStateOverrides: Object.fromEntries(entries.map((entry) => [entry.id, { enabled: false }])),
    });
    const originalTransaction = db.transaction;
    const failure = new Error("Second deletion chunk failed");
    let transactions = 0;
    db.transaction = ((operation: any) => {
      if (++transactions === 2) return Promise.reject(failure);
      return originalTransaction.call(db, operation);
    }) as typeof db.transaction;
    try {
      await assert.rejects(
        chats.removeMessages(
          [messageIds[0], ...Array.from({ length: 499 }, (_, i) => `absent-${i}`), messageIds[1]],
          chat.id,
        ),
        (error) => error === failure,
      );
    } finally {
      db.transaction = originalTransaction;
    }
    assert.equal(await chats.getMessage(messageIds[0]), null);
    assert.ok(await chats.getMessage(messageIds[1]));
    assert.equal(await lorebooks.getEntry(entries[0].id), null, "committed deletion cascades despite a later failure");
    assert.ok(await lorebooks.getEntry(entries[1].id), "failed deletion preserves its lore");
    assert.deepEqual(JSON.parse((await chats.getById(chat.id))!.metadata).entryStateOverrides, {
      [entries[1].id]: { enabled: false },
    });
  }

  // A lore-write failure rolls back the message deletion in the same chunk.
  {
    const chat = (await chats.create({ name: "Atomic lore cleanup", mode: "roleplay", characterIds: [] }))!;
    const message = (await chats.createMessage({ chatId: chat.id, role: "assistant", content: "Retained" }))!;
    const entry = (await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Retained fact",
      content: "Retained",
      sourceAgentId: "keeper",
      sourceMessageRefs: [{ id: message.id, swipeIndex: 0 }],
    }))!;
    const originalDelete = db.delete;
    const failure = new Error("Lore deletion failed");
    db.delete = ((table: any) => {
      if (table === lorebookEntries) throw failure;
      return originalDelete.call(db, table);
    }) as typeof db.delete;
    try {
      await assert.rejects(chats.removeMessages([message.id], chat.id), (error) => error === failure);
    } finally {
      db.delete = originalDelete;
    }
    assert.ok(await chats.getMessage(message.id), "failed lore cleanup rolls back its message deletion");
    assert.ok(await lorebooks.getEntry(entry.id), "failed chunk preserves both sides of the source link");
  }

  // Mari treats provenance arrays as JSON, including their stored undo references.
  {
    const mari = new MariDbService(db);
    const entry = (await lorebooks.createEntry({
      lorebookId: book.id,
      name: "JSON provenance",
      content: "Fixture",
      sourceAgentId: "keeper",
      sourceMessageRefs: [{ id: "json-source", swipeIndex: 0 }],
    }))!;
    const result = await mari.executeCli({ argv: ["db", "get", "--parsed", "lorebook_entries", entry.id] });
    assert.deepEqual((result.output as any).sourceMessageRefs, [{ id: "json-source", swipeIndex: 0 }]);
    for (const key of ["sourceMessageRefs", "previousSourceMessageRefs"] as const) {
      await db
        .update(lorebookEntries)
        .set({ [key]: "broken JSON" })
        .where(eq(lorebookEntries.id, entry.id));
      const validation = await mari.validate("lorebook_entries");
      assert.ok(validation.errors.some((issue) => issue.id === entry.id && issue.message.includes(key)));
      await db
        .update(lorebookEntries)
        .set({ [key]: "[]" })
        .where(eq(lorebookEntries.id, entry.id));
    }
  }

  console.log("Lorebook entry message provenance regressions passed.");
} finally {
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
