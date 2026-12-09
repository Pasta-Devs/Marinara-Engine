// #10212: Professor Mari edits a card's Wardrobe item by item through `character.wardrobe.get|update` (`itemOps`).
// Drives the REAL MariDbService against a file-native store: an update by name changes only that item and keeps the
// others exactly as stored (pictures, sprite link, keys the schema doesn't know); an add without an id gets one from
// its name and lands after the named item; remove takes a name; default moves; unknown, ambiguous or broken input is
// refused with nothing saved. Works on a persona card too.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createFileNativeDB } from "../../../packages/server/src/db/file-backed-store.js";
import { eq } from "../../../packages/server/src/db/file-query.js";
import { characters } from "../../../packages/server/src/db/schema/characters.js";
import { MariDbService } from "../../../packages/server/src/services/mari-db/mari-db.service.js";

const previousFileStorageDir = process.env.FILE_STORAGE_DIR;
const dir = mkdtempSync(join(tmpdir(), "marinara-wardrobe-ops-"));
process.env.FILE_STORAGE_DIR = dir;

type Item = Record<string, unknown> & { id: string; name: string };

try {
  const db = await createFileNativeDB();
  try {
    const mari = new MariDbService(db);
    const drainKeep = async () => {
      for (const approval of mari.getPendingApprovals()) await mari.keepAppliedReview(approval.id);
    };
    const items = async (id: string) => {
      const [row] = await db.select().from(characters).where(eq(characters.id, id));
      assert.ok(row, "the card exists");
      const data = (typeof row.data === "string" ? JSON.parse(row.data) : row.data) as {
        extensions?: { wardrobe?: { items?: Item[] } };
      };
      return data.extensions?.wardrobe?.items ?? [];
    };
    const update = async (characterId: string, itemOps: unknown) => {
      const result = await mari.executeAction({
        action: "character.wardrobe.update",
        characterId,
        itemOps,
        reason: "test",
        apply: true,
      });
      await drainKeep();
      return result;
    };

    const hoodie = {
      id: "hoodie",
      name: "Pikachu hoodie",
      mode: "outfit",
      prose: "An oversized yellow hoodie with ears.",
      description: "yellow hoodie",
      tags: ["loungewear", "home"],
      triggerTags: ["home"],
      spriteFolderId: "folder-hoodie",
      images: [{ path: "/api/lorebooks/entry-images/11111111-1111-4111-8111-111111111111.png", caption: "front" }],
      futureKey: "kept as stored",
    };
    const date = { id: "cafe-date", name: "Café date", mode: "outfit", prose: "Dolphin shorts.", default: true };
    const wolf = { id: "wolf", name: "Werewolf", mode: "transformation", prose: "Grey fur, yellow eyes." };
    const created = await mari.executeAction({
      action: "character.create",
      id: "miyu",
      data: { name: "Miyu", description: "A student.", extensions: { wardrobe: { items: [hoodie, date, wolf] } } },
      apply: true,
    });
    assert.equal(created.ok, true, `character.create succeeds: ${created.error ?? ""}`);
    await drainKeep();

    // The read: every item, pictures as a count, nothing else from the card.
    const read = (await mari.executeAction({ action: "character.wardrobe.get", characterId: "miyu" })).output as {
      items: Item[];
      count: number;
    };
    assert.equal(read.count, 3);
    assert.equal(read.items[0]!.pictures, 1, "pictures come back as a count");
    assert.equal(read.items[0]!.images, undefined, "picture paths stay out of the read");

    // Update by name (case-insensitive): only the description changes; the others are byte-for-byte as stored.
    const before = await items("miyu");
    const edited = await update("miyu", {
      update: [{ name: "café DATE", description: "denim jacket, dolphin shorts" }],
    });
    assert.equal(edited.ok, true, `update succeeds: ${edited.error ?? ""}`);
    assert.deepEqual((edited.output as { itemCounts: unknown }).itemCounts, { added: 0, updated: 1, removed: 0 });
    let after = await items("miyu");
    assert.deepEqual(after[0], before[0], "the hoodie is untouched: pictures, sprite link, unknown key");
    assert.deepEqual(after[2], before[2], "the transformation is untouched");
    assert.equal(after[1]!.description, "denim jacket, dolphin shorts");
    assert.equal(after[1]!.prose, "Dolphin shorts.", "omitted fields stay");
    assert.equal(after[1]!.default, true, "the default stays on");

    // Add without an id, placed after the hoodie; a keyword that isn't a tag is dropped with a notice.
    const added = await update("miyu", {
      add: [
        {
          name: "Rainy day!",
          mode: "outfit",
          prose: "A yellow raincoat.",
          tags: ["rain"],
          triggerTags: ["rain", "storm"],
        },
      ],
      after: "hoodie",
    });
    assert.equal(added.ok, true, `add succeeds: ${added.error ?? ""}`);
    after = await items("miyu");
    assert.deepEqual(
      after.map((item) => item.id),
      ["hoodie", "rainy-day", "cafe-date", "wolf"],
      "the new item gets an id from its name and lands after the hoodie",
    );
    assert.deepEqual(after[1]!.triggerTags, ["rain"]);
    const addNotices = (added.validation?.notices ?? []).map((notice) => notice.message).join("\n");
    assert.match(addNotices, /storm/, "the dropped keyword is named");

    // A second add of the same name gets a fresh id, so two items can share a display name.
    await update("miyu", { add: [{ name: "Rainy day!", mode: "outfit" }] });
    after = await items("miyu");
    assert.equal(after.at(-1)!.id, "rainy-day-2");

    // An ambiguous name is refused with the item list, and nothing changes.
    const snapshot = await items("miyu");
    const ambiguous = await update("miyu", { remove: ["rainy day!"] });
    assert.equal(ambiguous.ok, false);
    assert.match(ambiguous.error ?? "", /more than one item matches/);
    assert.match(ambiguous.error ?? "", /"Pikachu hoodie" \(hoodie\)/, "the refusal lists the items");
    assert.deepEqual(await items("miyu"), snapshot, "a refusal saves nothing");

    // Remove by id; default moves to the hoodie and comes off the café date.
    const moved = await update("miyu", { remove: ["rainy-day-2"], update: [{ id: "hoodie", default: true }] });
    assert.equal(moved.ok, true, `default move succeeds: ${moved.error ?? ""}`);
    after = await items("miyu");
    assert.equal(after.length, 4);
    assert.equal(after.find((item) => item.id === "hoodie")!.default, true);
    assert.equal(after.find((item) => item.id === "cafe-date")!.default, undefined, "only one default");
    assert.equal(after.find((item) => item.id === "hoodie")!.images !== undefined, true, "an update keeps pictures");

    // Dropping a tag also drops its stored keyword, and the notice says so (CodeRabbit on #10214).
    const untagged = await update("miyu", { update: [{ id: "hoodie", tags: ["loungewear"] }] });
    assert.equal(untagged.ok, true, `tag change succeeds: ${untagged.error ?? ""}`);
    const untagNotices = (untagged.validation?.notices ?? []).map((notice) => notice.message).join("\n");
    assert.match(untagNotices, /triggerTags home are dropped/, "a stored keyword that loses its tag is named");
    assert.equal((await items("miyu"))[0]!.triggerTags, undefined);

    // #10255: a Form keeps its keywords like an outfit; an update can't blank a name (the Tracker skips unnamed items).
    const formKeyword = await update("miyu", { update: [{ id: "wolf", tags: ["moon"], triggerTags: ["moon"] }] });
    assert.equal(formKeyword.ok, true, `form keyword succeeds: ${formKeyword.error ?? ""}`);
    assert.deepEqual((await items("miyu")).find((item) => item.id === "wolf")!.triggerTags, ["moon"]);
    const beforeBlank = await items("miyu");
    const blank = await update("miyu", { update: [{ id: "wolf", name: "  " }] });
    assert.equal(blank.ok, false);
    assert.match(blank.error ?? "", /needs a name/);
    assert.deepEqual(await items("miyu"), beforeBlank, "a refused rename saves nothing");

    // Moving it back while the same call edits the hoodie (the old default) keeps it on the café date.
    const back = await update("miyu", {
      update: [
        { id: "cafe-date", default: true },
        { id: "hoodie", description: "big yellow hoodie" },
      ],
    });
    assert.equal(back.ok, true, `default move back succeeds: ${back.error ?? ""}`);
    after = await items("miyu");
    assert.equal(after.find((item) => item.id === "cafe-date")!.default, true, "the sent default wins");
    assert.equal(
      after.find((item) => item.id === "hoodie")!.default,
      undefined,
      "an untouched default doesn't take it back",
    );
    // An item echoed from the read (pictures is a count there) is accepted; the count is not stored.
    const echoed = await update("miyu", { update: [{ ...read.items[0]!, prose: "A yellow hoodie with ears." }] });
    assert.equal(echoed.ok, true, `an echoed item is accepted: ${echoed.error ?? ""}`);
    // The default outfit turned into a transformation quietly stops being the default.
    const turned = await update("miyu", { update: [{ id: "cafe-date", mode: "transformation" }] });
    assert.equal(turned.ok, true, `mode change succeeds: ${turned.error ?? ""}`);
    assert.equal((await items("miyu")).find((item) => item.id === "cafe-date")!.default, undefined);
    await update("miyu", { update: [{ id: "cafe-date", mode: "outfit" }] });

    // null clears an optional field; a rename needs the id.
    await update("miyu", { update: [{ id: "hoodie", name: "Big hoodie", spriteFolderId: null }] });
    after = await items("miyu");
    assert.equal(after[0]!.name, "Big hoodie");
    assert.equal(after[0]!.spriteFolderId, undefined);
    assert.equal(after[0]!.futureKey, "kept as stored", "an edit keeps stored keys the schema doesn't know");

    // Two claims, the later one removed in the same call: the earlier claim wins, alone (CodeRabbit on #10214).
    await update("miyu", {
      add: [{ id: "spare", name: "Spare", mode: "outfit" }],
      update: [{ id: "cafe-date", default: true }],
    });
    const claims = await update("miyu", {
      update: [
        { id: "wolf", mode: "outfit", default: true },
        { id: "spare", default: true },
      ],
      remove: ["spare"],
    });
    assert.equal(claims.ok, true, `two claims succeed: ${claims.error ?? ""}`);
    after = await items("miyu");
    assert.deepEqual(
      after.filter((item) => item.default === true).map((item) => item.id),
      ["wolf"],
      "only the surviving claim is the default",
    );
    // The removed claim's id reused by an add in the same call: the new item doesn't inherit the claim.
    await update("miyu", { add: [{ id: "spare", name: "Spare", mode: "outfit" }] });
    const reused = await update("miyu", {
      update: [{ id: "spare", default: true }],
      remove: ["spare"],
      add: [{ id: "spare", name: "Spare again", mode: "outfit" }],
    });
    assert.equal(reused.ok, true, `id reuse succeeds: ${reused.error ?? ""}`);
    after = await items("miyu");
    assert.deepEqual(
      after.filter((item) => item.default === true).map((item) => item.id),
      ["wolf"],
      "the earlier default stays; the re-added item has no claim",
    );
    await update("miyu", { remove: ["spare"] });
    // A claim cleared by a later update in the same call (null, or turned into a transformation) doesn't count, so
    // the earlier default stays (CodeRabbit on #10214).
    await update("miyu", { add: [{ id: "spare", name: "Spare", mode: "outfit" }] });
    for (const undo of [
      { id: "spare", default: null },
      { id: "spare", mode: "transformation" },
    ]) {
      const cleared = await update("miyu", { update: [{ id: "spare", default: true }, undo] });
      assert.equal(cleared.ok, true, `cleared claim succeeds: ${cleared.error ?? ""}`);
      after = await items("miyu");
      assert.deepEqual(
        after.filter((item) => item.default === true).map((item) => item.id),
        ["wolf"],
        `a claim undone by ${JSON.stringify(undo)} leaves the earlier default`,
      );
      await update("miyu", { update: [{ id: "spare", mode: "outfit" }] });
    }
    await update("miyu", { remove: ["spare"] });
    await update("miyu", {
      update: [
        { id: "wolf", mode: "transformation" },
        { id: "cafe-date", default: true },
      ],
    });

    // An explicit name matches names only, never another item's id (CodeRabbit on #10214).
    await update("miyu", {
      add: [
        { id: "work", name: "Casual", mode: "outfit" },
        { id: "casual", name: "Gym", mode: "outfit" },
      ],
    });
    const byName = await update("miyu", { update: [{ name: "casual", description: "new clothes" }] });
    assert.equal(byName.ok, true, `update by name succeeds: ${byName.error ?? ""}`);
    after = await items("miyu");
    assert.equal(after.find((item) => item.id === "work")!.description, "new clothes", "the item named Casual changed");
    assert.equal(after.find((item) => item.id === "casual")!.description, undefined, "the item with id casual did not");
    await update("miyu", { remove: ["work", "casual"] });

    // Refusals: unknown key, unknown op, a transformation as default, an id change, an existing id, nothing to do.
    const refusals: Array<[unknown, RegExp]> = [
      [{ update: [{ id: "wolf", colour: "grey" }] }, /unknown item key\(s\) colour/],
      [{ replace: [] }, /accepts add, update, remove and after/],
      [{ update: [{ id: "wolf", default: true }] }, /only an outfit can be the default/],
      [{ update: [{ id: "vampire", prose: "Pale." }] }, /no item matches "vampire"/],
      [{ add: [{ id: "wolf", name: "Wolf again", mode: "transformation" }] }, /already exists/],
      [{ add: [{ name: "No mode" }] }, /mode/],
      [{}, /nothing to do/],
      [undefined, /^character\.wardrobe\.update: itemOps is missing \(none was sent\)/],
      ['{"add":[]}', /itemOps must be a JSON object, not a string/],
    ];
    for (const [ops, pattern] of refusals) {
      const result = await update("miyu", ops);
      assert.equal(result.ok, false, `refused: ${JSON.stringify(ops)}`);
      assert.match(result.error ?? "", pattern);
    }

    // A persona card takes the same actions, and stays a persona.
    const persona = await mari.executeAction({
      action: "persona.create",
      id: "fel",
      data: {
        name: "Fel",
        description: "A traveller.",
        appearance: "Tall, grey cloak.",
        extensions: { imageNegativeTags: "hat", personaStats: { enabled: true, bars: [] } },
      },
      apply: true,
    });
    assert.equal(persona.ok, true, `persona.create succeeds: ${persona.error ?? ""}`);
    await drainKeep();
    const personaId = "fel";
    const cardData = async () => {
      const [row] = await db.select().from(characters).where(eq(characters.id, personaId));
      const data = (typeof row!.data === "string" ? JSON.parse(row!.data) : row!.data) as Record<string, any>;
      const { wardrobe: _w, ...extensions } = data.extensions ?? {};
      return { ...data, extensions };
    };
    const personaBefore = await cardData();
    const personaAdd = await update(personaId, { add: [{ name: "Cloak", mode: "outfit" }] });
    assert.equal(personaAdd.ok, true, `persona add succeeds: ${personaAdd.error ?? ""}`);
    assert.deepEqual(
      (await items(personaId)).map((item) => item.id),
      ["cloak"],
    );
    // 2026-12-09: DeepSeek 4.1 Flash sent persona.wardrobe.update four times with only personaId and reason. The
    // refusal names the action she called, the id key that goes with it, and one whole call she can copy.
    for (const [action, idKey] of [
      ["persona.wardrobe.update", "personaId"],
      ["character.wardrobe.update", "characterId"],
    ] as const) {
      const bare = await mari.executeAction({ action, [idKey]: personaId, reason: "test", apply: true });
      assert.equal(bare.ok, false, `${action} without itemOps is refused`);
      const error = bare.error ?? "";
      assert.ok(error.startsWith(`${action}: itemOps is missing (none was sent)`), `names ${action}: ${error}`);
      const other = action === "persona.wardrobe.update" ? "character.wardrobe.update" : "persona.wardrobe.update";
      assert.ok(!error.includes(other), `does not name ${other}: ${error}`);
      const example = JSON.parse(error.slice(error.indexOf("Example: ") + "Example: ".length)) as Record<string, any>;
      assert.equal(example.action, action, "the example calls the same action");
      assert.equal(example[idKey], "<id>", `the example carries ${idKey}`);
      assert.equal(example.itemOps.add[0].name, "Volleyball kit", "the example adds one item");
      // The example itself is a call that works.
      const copied = await mari.executeAction({ ...example, [idKey]: personaId });
      await drainKeep();
      assert.equal(copied.ok, true, `the example call succeeds: ${copied.error ?? ""}`);
      await update(personaId, { remove: ["volleyball-kit"] });
    }
    const [personaRow] = await db.select().from(characters).where(eq(characters.id, personaId));
    assert.equal((personaRow as { library?: string }).library, "persona", "the card stays in the persona library");
  } finally {
    await db._fileStore.close();
  }
} finally {
  if (previousFileStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousFileStorageDir;
  rmSync(dir, { recursive: true, force: true });
}

console.log("Mari character wardrobe ops regression passed.");
