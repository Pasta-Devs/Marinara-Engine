// Professor Mari edits Card Field Alternatives one at a time through `character.alternatives.get|update`.
// Drives the REAL MariDbService against a file-native store: an edit changes only the alternative it names, a chat can
// be assigned only where the card plays, a chat taken for one alternative leaves the same field's others, and every
// broken write (here or through character.update) is refused with nothing saved, since the app reads the list all or
// nothing. Works on a persona card too.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createFileNativeDB } from "../../../packages/server/src/db/file-backed-store.js";
import { eq } from "../../../packages/server/src/db/file-query.js";
import { characters } from "../../../packages/server/src/db/schema/characters.js";
import { chats } from "../../../packages/server/src/db/schema/index.js";
import { MariDbService } from "../../../packages/server/src/services/mari-db/mari-db.service.js";

const previousFileStorageDir = process.env.FILE_STORAGE_DIR;
const dir = mkdtempSync(join(tmpdir(), "marinara-alternative-ops-"));
process.env.FILE_STORAGE_DIR = dir;

type Alternative = Record<string, unknown> & { id: string; field: string; chatIds: string[] };

try {
  const db = await createFileNativeDB();
  try {
    const mari = new MariDbService(db);
    const drainKeep = async () => {
      for (const approval of await mari.getPendingApprovals()) await mari.keepAppliedReview(approval.id);
    };
    const stored = async (id: string) => {
      const [row] = await db.select().from(characters).where(eq(characters.id, id));
      assert.ok(row, "the card exists");
      const data = (typeof row.data === "string" ? JSON.parse(row.data) : row.data) as {
        extensions?: { cardFieldAlternatives?: Alternative[] };
      };
      return data.extensions?.cardFieldAlternatives ?? [];
    };
    const update = async (characterId: string, alternativeOps: unknown, action = "character.alternatives.update") => {
      const result = await mari.executeAction({ action, characterId, alternativeOps, reason: "test", apply: true });
      await drainKeep();
      return result;
    };
    const notices = (result: { validation?: { notices: { message: string }[] } }) =>
      (result.validation?.notices ?? []).map((notice) => notice.message).join("\n");
    const addChat = async (id: string, name: string, fields: Record<string, unknown>) => {
      const timestamp = new Date().toISOString();
      await db.insert(chats).values({
        id,
        name,
        mode: "roleplay",
        characterIds: "[]",
        metadata: "{}",
        sortOrder: 0,
        createdAt: timestamp,
        updatedAt: timestamp,
        ...fields,
      });
    };

    const rainy = {
      id: "alt-rainy",
      field: "description",
      label: "Rainy",
      value: "Soaked and grumpy.",
      chatIds: ["chat-a"],
      futureKey: "kept as stored",
    };
    const plain = { id: "alt-plain", field: "description", value: "Plain day.", chatIds: [] };
    const created = await mari.executeAction({
      action: "character.create",
      id: "miyu",
      data: {
        name: "Miyu",
        description: "A student.",
        comment: "keep me",
        extensions: { cardFieldAlternatives: [rainy, plain] },
      },
      apply: true,
    });
    assert.equal(created.ok, true, `character.create succeeds: ${created.error ?? ""}`);
    await drainKeep();
    // A new card is in no chat, so picks copied from another card are cleared, as the app's own create does.
    assert.deepEqual(
      (await stored("miyu")).map((alternative) => alternative.chatIds),
      [[], []],
    );
    assert.match(notices(created), /chatIds were cleared/);
    // The row's own columns, which every alternatives and wardrobe edit must keep (checked at the end).
    await db
      .update(characters)
      .set({ avatarPath: "/api/avatars/file/miyu.png", spriteFolderPath: "miyu-sprites" })
      .where(eq(characters.id, "miyu"));
    await addChat("chat-a", "Beach day", { characterIds: JSON.stringify(["miyu"]) });
    await addChat("chat-b", "Asylum", { characterIds: JSON.stringify(["miyu"]) });
    await addChat("chat-c", "Someone else's chat", {});
    const assigned = await update("miyu", { update: [{ id: "alt-rainy", chatIds: ["chat-a"] }] });
    assert.equal(assigned.ok, true, `assigning a chat succeeds: ${assigned.error ?? ""}`);

    // The read: the alternatives as stored, and only the chats this card is in.
    const read = (await mari.executeAction({ action: "character.alternatives.get", characterId: "miyu" })).output as {
      alternatives: Alternative[];
      chats: { id: string; name: string }[];
      fields: string[];
      problem?: string;
    };
    assert.deepEqual(
      read.alternatives.map((alternative) => alternative.id),
      ["alt-rainy", "alt-plain"],
    );
    assert.deepEqual(
      read.chats.map((chat) => chat.id),
      ["chat-b", "chat-a"],
      "the card's chats, by name; not a chat it isn't in",
    );
    assert.ok(read.fields.includes("description"));
    assert.ok(!read.fields.includes("summary"), "a Summary is never sent, so she is not offered alternatives of it");
    assert.equal(read.problem, undefined);

    // Add: an id is made, the chat is assigned, and the others stay exactly as stored.
    const before = await stored("miyu");
    const added = await update("miyu", {
      add: [{ field: "appearance", value: "Red parka.", chatIds: ["chat-b"], imageAppearance: "red parka" }],
    });
    assert.equal(added.ok, true, `add succeeds: ${added.error ?? ""}`);
    assert.deepEqual((added.output as { alternativeCounts: unknown }).alternativeCounts, {
      added: 1,
      updated: 0,
      removed: 0,
    });
    let after = await stored("miyu");
    assert.deepEqual(after.slice(0, 2), before, "untouched alternatives are byte-for-byte as stored");
    assert.equal(after.length, 3);
    assert.ok(after[2]!.id.length > 0, "the added alternative has an id");
    assert.deepEqual(after[2]!.chatIds, ["chat-b"]);
    assert.equal(after[2]!.imageAppearance, "red parka");

    // Update by label (case-insensitive): only the value changes; a key this version doesn't know stays.
    const edited = await update("miyu", { update: [{ label: "rainy", value: "Soaked, grumpy, dripping." }] });
    assert.equal(edited.ok, true, `update succeeds: ${edited.error ?? ""}`);
    after = await stored("miyu");
    assert.equal(after[0]!.value, "Soaked, grumpy, dripping.");
    assert.equal(after[0]!.label, "Rainy", "the label was the selector, not a rename");
    assert.deepEqual(after[0]!.chatIds, ["chat-a"], "chats stay when chatIds isn't sent");
    assert.equal(after[0]!.futureKey, "kept as stored");

    // A chat taken by one alternative leaves the same field's other alternative, with a notice; other fields keep it.
    const moved = await update("miyu", { update: [{ id: "alt-plain", chatIds: ["chat-a", "chat-b"] }] });
    assert.equal(moved.ok, true, `chat move succeeds: ${moved.error ?? ""}`);
    after = await stored("miyu");
    assert.deepEqual(after[0]!.chatIds, [], "the Rainy alternative gave up Beach day");
    assert.deepEqual(after[1]!.chatIds, ["chat-a", "chat-b"]);
    assert.deepEqual(after[2]!.chatIds, ["chat-b"], "an appearance alternative keeps its chat");
    assert.match(notices(moved), /"Rainy" \(alt-rainy\) is no longer used in "Beach day"/);
    // An add that takes a chat does the same.
    const snowy = await update("miyu", {
      add: [{ id: "alt-snow", field: "description", value: "Snow.", chatIds: ["chat-b"] }],
    });
    assert.equal(snowy.ok, true, `an add taking a chat succeeds: ${snowy.error ?? ""}`);
    after = await stored("miyu");
    assert.deepEqual(after[1]!.chatIds, ["chat-a"], "the plain alternative gave up Asylum to the new one");
    assert.deepEqual(after[3]!.chatIds, ["chat-b"]);
    assert.match(notices(snowy), /\(alt-plain\) is no longer used in "Asylum"/);
    await update("miyu", { remove: ["alt-snow"], update: [{ id: "alt-plain", chatIds: ["chat-a", "chat-b"] }] });

    // null clears the label; [] sends the chats back to the original field.
    await update("miyu", {
      update: [
        { id: "alt-rainy", label: null },
        { id: "alt-plain", chatIds: [] },
      ],
    });
    after = await stored("miyu");
    assert.equal(after[0]!.label, undefined);
    assert.deepEqual(after[1]!.chatIds, []);

    // Refusals save nothing. Two alternatives of different fields share a label, so that label is ambiguous.
    await update("miyu", {
      update: [
        { id: "alt-plain", label: "Twin" },
        { id: after[2]!.id, label: "Twin" },
      ],
    });
    const snapshot = await stored("miyu");
    const refusals: Array<[unknown, RegExp]> = [
      [{ update: [{ id: "alt-plain", chatIds: ["chat-c"] }] }, /isn't in chat\(s\) chat-c.*"Beach day" \(chat-a\)/],
      [{ add: [{ field: "description", value: "Elsewhere.", chatIds: ["chat-c"] }] }, /isn't in chat\(s\) chat-c/],
      [{ update: [{ label: "twin", value: "Which one?" }] }, /more than one alternative matches "twin"/],
      [{ update: [{ id: "alt-plain", colour: "red" }] }, /unknown key\(s\) colour/],
      [{ update: [{ id: "alt-plain", field: "scenario" }] }, /can't move to another field/],
      [{ update: [{ label: "Snowy", value: "Cold." }] }, /no alternative matches "Snowy"/],
      [{ add: [{ field: "first_mes", value: "Hi." }] }, /field/],
      [{ add: [{ id: "alt-plain", field: "description", value: "Again." }] }, /already exists/],
      [{ replace: [] }, /accepts add, update and remove/],
      [{}, /nothing to do/],
      [undefined, /needs alternativeOps/],
    ];
    for (const [ops, pattern] of refusals) {
      const result = await update("miyu", ops);
      assert.equal(result.ok, false, `refused: ${JSON.stringify(ops)}`);
      assert.match(result.error ?? "", pattern);
    }
    assert.deepEqual(await stored("miyu"), snapshot, "a refusal saves nothing");

    // A chat that was deleted stays on the alternative, and sending it back with a new chat is accepted.
    await db.delete(chats).where(eq(chats.id, "chat-b"));
    const stale = await update("miyu", { update: [{ id: after[2]!.id, chatIds: ["chat-b", "chat-a"] }] });
    assert.equal(stale.ok, true, `an echoed deleted chat is accepted: ${stale.error ?? ""}`);
    assert.deepEqual((await stored("miyu"))[2]!.chatIds, ["chat-b", "chat-a"]);
    const staleNew = await update("miyu", { update: [{ id: "alt-rainy", chatIds: ["chat-b"] }] });
    assert.equal(staleNew.ok, false, "a deleted chat is still refused as a new pick");

    // An add that reuses a removed alternative's id is new: it takes none of the removed one's stored keys.
    const reused = await update("miyu", {
      remove: ["alt-rainy"],
      add: [{ id: "alt-rainy", field: "description", value: "Fresh." }],
    });
    assert.equal(reused.ok, true, `id reuse succeeds: ${reused.error ?? ""}`);
    const fresh = (await stored("miyu")).find((alternative) => alternative.id === "alt-rainy")!;
    assert.equal(fresh.futureKey, undefined);
    assert.equal(fresh.value, "Fresh.");

    // Remove by id.
    const removed = await update("miyu", { remove: [after[2]!.id] });
    assert.equal(removed.ok, true, `remove succeeds: ${removed.error ?? ""}`);
    assert.equal((await stored("miyu")).length, 2);

    // A whole list through character.update: a list the app couldn't read is refused instead of hiding them all.
    const kept = await stored("miyu");
    for (const broken of [
      [...kept, { field: "appearance", value: "Scarred." }],
      [
        { ...kept[0]!, chatIds: ["chat-a"] },
        { ...kept[1]!, chatIds: ["chat-a"] },
      ],
    ]) {
      const result = await mari.executeAction({
        action: "character.update",
        characterId: "miyu",
        patch: { extensions: { cardFieldAlternatives: broken } },
        reason: "test",
        apply: true,
      });
      await drainKeep();
      assert.equal(result.ok, false, `a broken list is refused: ${JSON.stringify(broken)}`);
      assert.match(result.error ?? "", /would show no alternatives/);
      assert.deepEqual(await stored("miyu"), kept, "a refused list saves nothing");
    }
    // A valid list that leaves one out says what it removes.
    const shorter = await mari.executeAction({
      action: "character.update",
      characterId: "miyu",
      patch: { extensions: { cardFieldAlternatives: [kept[1]] } },
      reason: "test",
      apply: true,
    });
    await drainKeep();
    assert.equal(shorter.ok, true, `a valid list saves: ${shorter.error ?? ""}`);
    assert.match(notices(shorter), /removes "Twin" \(alt-plain\)/);

    // Every write above kept the row's own columns.
    const [miyuRow] = await db.select().from(characters).where(eq(characters.id, "miyu"));
    assert.equal(miyuRow!.comment, "keep me");
    assert.equal(miyuRow!.avatarPath, "/api/avatars/file/miyu.png");
    assert.equal(miyuRow!.spriteFolderPath, "miyu-sprites");

    // A card whose stored list is already broken (an old whole-list write): the read shows it and how to repair it,
    // an edit is refused rather than dropping the hidden alternatives, and echoing it back doesn't block other edits.
    const brokenList = [
      { field: "description", value: "No id.", chatIds: [] },
      { id: "ok", field: "scenario", value: "Fine.", chatIds: [] },
    ];
    const writeBroken = async (id: string) => {
      const [row] = await db.select().from(characters).where(eq(characters.id, id));
      const data = typeof row!.data === "string" ? JSON.parse(row!.data) : row!.data;
      data.extensions = { ...data.extensions, cardFieldAlternatives: brokenList };
      await db
        .update(characters)
        .set({ data: typeof row!.data === "string" ? JSON.stringify(data) : data })
        .where(eq(characters.id, id));
    };
    await writeBroken("miyu");
    const brokenRead = (await mari.executeAction({ action: "character.alternatives.get", characterId: "miyu" }))
      .output as { count: number; problem?: string; stored?: unknown };
    assert.equal(brokenRead.count, 0);
    assert.match(brokenRead.problem ?? "", /character\.update patch\.extensions\.cardFieldAlternatives/);
    assert.deepEqual(brokenRead.stored, brokenList);
    const onBroken = await update("miyu", { add: [{ field: "personality", value: "New." }] });
    assert.equal(onBroken.ok, false, "an edit on a broken list is refused");
    assert.match(
      onBroken.error ?? "",
      /already invalid.*Repair it first: send the corrected whole list in character\.update/,
    );
    assert.deepEqual(await stored("miyu"), brokenList, "the hidden alternatives are kept");
    // Sent back with its keys in another order, as a model may rewrite it, the list is still unchanged.
    const reordered = brokenList.map((alternative) => Object.fromEntries(Object.entries(alternative).reverse()));
    const echoed = await mari.executeAction({
      action: "character.update",
      characterId: "miyu",
      patch: { extensions: { cardFieldAlternatives: reordered, nameColor: "#ff0000" } },
      reason: "test",
      apply: true,
    });
    await drainKeep();
    assert.equal(echoed.ok, true, `an unchanged list doesn't block the rest: ${echoed.error ?? ""}`);
    assert.deepEqual(await stored("miyu"), brokenList);

    // A persona card takes the same actions in the chats it plays in, and stays a persona. Its create clears copied
    // chat picks too.
    const persona = await mari.executeAction({
      action: "persona.create",
      id: "fel",
      data: {
        name: "Fel",
        description: "A traveller.",
        extensions: {
          cardFieldAlternatives: [{ id: "p-old", field: "scenario", value: "Elsewhere.", chatIds: ["chat-x"] }],
        },
      },
      apply: true,
    });
    assert.equal(persona.ok, true, `persona.create succeeds: ${persona.error ?? ""}`);
    await drainKeep();
    assert.deepEqual(
      (await stored("fel")).map((alternative) => alternative.chatIds),
      [[]],
    );
    assert.match(notices(persona), /chatIds were cleared/);
    await update("fel", { remove: ["p-old"] }, "persona.alternatives.update");
    await addChat("chat-fel", "Fel's road", { personaId: "fel" });
    const personaAdd = await update(
      "fel",
      { add: [{ field: "description", label: "Disguised", value: "A merchant.", chatIds: ["chat-fel"] }] },
      "persona.alternatives.update",
    );
    assert.equal(personaAdd.ok, true, `persona add succeeds: ${personaAdd.error ?? ""}`);
    const personaAlternatives = await stored("fel");
    assert.deepEqual(
      personaAlternatives.map((alternative) => [alternative.label, alternative.chatIds]),
      [["Disguised", ["chat-fel"]]],
    );
    const [personaRow] = await db.select().from(characters).where(eq(characters.id, "fel"));
    assert.equal((personaRow as { library?: string }).library, "persona", "the card stays in the persona library");
    // A persona's repair goes through persona.update.
    await writeBroken("fel");
    const personaBroken = (await mari.executeAction({ action: "persona.alternatives.get", characterId: "fel" }))
      .output as { problem?: string };
    assert.match(personaBroken.problem ?? "", /persona\.update patch\.extensions\.cardFieldAlternatives/);
  } finally {
    await db._fileStore.close();
  }
} finally {
  if (previousFileStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousFileStorageDir;
  rmSync(dir, { recursive: true, force: true });
}

console.log("Mari card field alternative ops regression passed.");
