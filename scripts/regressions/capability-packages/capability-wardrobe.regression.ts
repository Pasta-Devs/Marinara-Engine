import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { characterDataSchema, readChatWardrobePick } from "../../../packages/shared/src/index.js";

// #10119: packages reuse authored wardrobes, including persona cards, without keeping paths or duplicating chat rules.
const dataDir = process.env.DATA_DIR;
assert.ok(dataDir, "the regression runner provides a throwaway DATA_DIR");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createCapabilityPersistenceHost } =
  await import("../../../packages/server/src/services/capability-packages/capability-persistence.service.js");
const { createCapabilityWardrobeHost } =
  await import("../../../packages/server/src/services/capability-packages/capability-wardrobe.service.js");
const { createCapabilitySpriteHost } =
  await import("../../../packages/server/src/services/capability-packages/capability-sprites.service.js");
const { writeSpriteCatalog } = await import("../../../packages/server/src/services/sprites/sprite-catalog.js");
const { saveLorebookImage, lorebookImagesDirectory } =
  await import("../../../packages/server/src/services/lorebook/lorebook-images.js");
const { spritesRoutes } = await import("../../../packages/server/src/routes/sprites.routes.js");
const requireFromServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireFromServer("fastify") as typeof import("fastify").default;
const app = Fastify();
const db = await getDB();
app.decorate("db", db);
try {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2jX8AAAAASUVORK5CYII=",
    "base64",
  );
  const image = { ...(await saveLorebookImage(png)), caption: "Rain coat front" };
  const rainFolder = randomUUID();
  const formFolder = randomUUID();
  const items = [
    {
      id: "rain",
      name: "Rain gear",
      mode: "outfit",
      prose: "A yellow rain coat.",
      spriteFolderId: rainFolder,
      images: [image],
    },
    { id: "wolf", name: "Wolf", mode: "transformation", prose: "A grey wolf.", spriteFolderId: formFolder },
    { id: "gone-folder", name: "Old coat", mode: "outfit", spriteFolderId: randomUUID() },
    { id: "no-folder", name: "Shirt", mode: "outfit" },
  ];
  const characters = createCharactersStorage(db);
  const card = characterDataSchema.parse({ name: "Villager", extensions: { wardrobe: { items } } });
  const character = (await characters.create(card))!;
  const persona = (await characters.createPersona({ data: card }))!;
  const chat = (await createChatsStorage(db).create({
    name: "Wardrobe proof",
    mode: "roleplay",
    characterIds: [character.id],
    personaId: persona.id,
    promptPresetId: null,
  }))!;
  const host = createCapabilityWardrobeHost(db, ["chat-read", "chat-write"]);
  const persistence = createCapabilityPersistenceHost(db);
  const sprites = createCapabilitySpriteHost(db);
  const directory = join(dataDir, "sprites", character.id);
  await mkdir(directory, { recursive: true });
  for (const handle of ["happy", "angry", "rain_happy", "wolf_neutral"])
    await writeFile(join(directory, `${handle}.png`), png);
  const catalog = {
    version: 1 as const,
    folders: [
      { id: rainFolder, name: "Rain sprites", category: "expressions" as const },
      { id: formFolder, name: "Wolf sprites", category: "expressions" as const },
    ],
    sprites: {
      happy: { label: "happy", folderId: null },
      angry: { label: "angry", folderId: null },
      rain_happy: { label: "happy", folderId: rainFolder },
      wolf_neutral: { label: "neutral", folderId: formFolder },
    },
  };
  await writeSpriteCatalog(character.id, catalog);
  assert.ok(Object.isFrozen(host));
  const listed = await host.list(character.id);
  assert.deepEqual(listed[0], {
    id: "rain",
    name: "Rain gear",
    kind: "outfit",
    description: "A yellow rain coat.",
    summary: "",
    spriteFolder: "Rain sprites",
    pictures: [{ index: 0, label: "Rain coat front" }],
    tags: [],
    triggerTags: [],
  });
  assert.equal(listed[1]?.kind, "form");
  assert.equal(listed[2]?.spriteFolder, null, "a deleted folder is not exposed as a name");
  assert.equal(listed[3]?.spriteFolder, null);
  assert.deepEqual(await host.list(randomUUID()), []);
  assert.equal(
    (await host.list(persona.id))[0]?.name,
    "Rain gear",
    "persona card extensions use the same authored shape",
  );
  assert.deepEqual(await host.readPicture(character.id, "rain", 0), {
    base64: png.toString("base64"),
    mimeType: "image/png",
  });
  for (const index of [-1, 0.5, 1]) assert.equal(await host.readPicture(character.id, "rain", index), null);
  assert.equal(await host.readPicture(character.id, "missing", 0), null);
  assert.equal(await host.readPicture(randomUUID(), "rain", 0), null);

  await persistence.patchChatMetadata!(chat.id, {
    unrelated: "kept",
    wardrobe: { [`character:${character.id}`]: { outfitId: "gone", formId: "rain" } },
  });
  assert.deepEqual(
    await host.active(character.id, { chatId: chat.id }),
    { outfit: null, form: null },
    "stale and wrong-mode picks are ignored",
  );
  assert.deepEqual(await host.active(character.id, { chatId: randomUUID() }), { outfit: null, form: null });
  await host.setActive(character.id, { chatId: chat.id, outfitId: "rain", formId: "wolf" });
  assert.equal((await host.active(character.id, { chatId: chat.id })).form?.id, "wolf");
  await host.setActive(character.id, { chatId: chat.id, outfitId: null });
  const active = await host.active(character.id, { chatId: chat.id });
  assert.equal(active.outfit, null);
  assert.equal(active.form?.id, "wolf", "undefined leaves the other slot alone");
  // 1.842 (#10170): the default outfit, worn while the chat picks none; outfitOff takes it off.
  const dressed = (await characters.create(
    characterDataSchema.parse({
      name: "Wren",
      extensions: {
        wardrobe: {
          items: [
            { id: "casual", name: "Casual", mode: "outfit", prose: "A grey jumper.", default: true },
            { id: "gala", name: "Gala", mode: "outfit", prose: "A green gown." },
          ],
        },
      },
    }),
  ))!;
  assert.deepEqual(
    (await host.list(dressed.id)).map((item) => [item.id, item.default]),
    [
      ["casual", true],
      ["gala", undefined],
    ],
  );
  let worn = await host.active(dressed.id, { chatId: chat.id });
  assert.deepEqual([worn.outfit?.id, worn.outfitIsDefault, worn.outfitOff], ["casual", true, undefined]);
  assert.deepEqual(await host.active(dressed.id, { chatId: randomUUID() }), { outfit: null, form: null });
  await host.setActive(dressed.id, { chatId: chat.id, outfitOff: true });
  worn = await host.active(dressed.id, { chatId: chat.id });
  assert.deepEqual([worn.outfit, worn.outfitIsDefault, worn.outfitOff], [null, undefined, true]);
  await host.setActive(dressed.id, { chatId: chat.id, outfitId: "gala" });
  worn = await host.active(dressed.id, { chatId: chat.id });
  assert.deepEqual([worn.outfit?.id, worn.outfitIsDefault, worn.outfitOff], ["gala", undefined, undefined]);
  await host.setActive(dressed.id, { chatId: chat.id, outfitId: null });
  assert.equal((await host.active(dressed.id, { chatId: chat.id })).outfit?.id, "casual", "null puts the default back");
  await assert.rejects(host.setActive(dressed.id, { chatId: chat.id, outfitId: "gala", outfitOff: true }), /not both/u);
  await assert.rejects(
    host.setActive(dressed.id, { chatId: chat.id, outfitOff: false as unknown as true }),
    /must be true/u,
  );

  await host.setActive(persona.id, { chatId: chat.id, outfitId: "rain" });
  const withPersona = (await persistence.getChat(chat.id))!;
  assert.equal(readChatWardrobePick(withPersona.metadata, "persona", persona.id)?.outfitId, "rain");
  assert.equal((await host.active(persona.id, { chatId: chat.id })).outfit?.id, "rain");
  for (const options of [
    { outfitId: "missing" },
    { outfitId: "wolf" },
    { formId: "rain" },
    { outfitId: "rain", formId: "missing" },
  ]) {
    await assert.rejects(
      host.setActive(character.id, { chatId: chat.id, ...options }),
      /\[capability\] wardrobe\.setActive:/u,
    );
  }
  assert.equal(
    (await host.active(character.id, { chatId: chat.id })).outfit,
    null,
    "invalid updates do not partially change picks",
  );
  await host.setActive(character.id, { chatId: chat.id, formId: null });
  await host.setActive(persona.id, { chatId: chat.id, outfitId: null });
  const cleared = JSON.parse((await persistence.getChat(chat.id))!.metadata!);
  assert.equal(cleared.wardrobe, undefined, "clearing the last slot removes the metadata map");
  assert.equal(cleared.unrelated, "kept");
  await assert.rejects(host.setActive(randomUUID(), { chatId: chat.id, outfitId: "rain" }), /owner .* was not found/u);
  for (const permissions of [[], ["chat-read"], ["chat-write"]]) {
    const restricted = createCapabilityWardrobeHost(db, permissions);
    assert.equal((await restricted.list(character.id)).length, 4, "card reads need no permission");
    if (!permissions.includes("chat-read"))
      await assert.rejects(restricted.active(character.id, { chatId: chat.id }), /requires chat-read permission/u);
    if (!permissions.includes("chat-write"))
      await assert.rejects(
        restricted.setActive(character.id, { chatId: chat.id, outfitId: "rain" }),
        /requires chat-write permission/u,
      );
  }
  // Both slots share the persistence queue: concurrent writes keep each other's changes.
  await Promise.all([
    host.setActive(character.id, { chatId: chat.id, outfitId: "rain" }),
    host.setActive(character.id, { chatId: chat.id, formId: "wolf" }),
  ]);
  assert.equal((await host.active(character.id, { chatId: chat.id })).outfit?.id, "rain");
  assert.equal((await host.active(character.id, { chatId: chat.id })).form?.id, "wolf");
  // A package holding the chat's lock (a tracker mid-turn) can still set a pick: the lock store is shared, not per host.
  await persistence.withChatLock(chat.id, () => host.setActive(character.id, { chatId: chat.id, formId: null }));
  assert.equal((await host.active(character.id, { chatId: chat.id })).form, null, "setActive inside withChatLock");
  await host.setActive(character.id, { chatId: chat.id, formId: "wolf" });
  // Two picks set at once inside one lock both stay: lock-held patches take turns instead of racing.
  await persistence.withChatLock(chat.id, () =>
    Promise.all([
      host.setActive(character.id, { chatId: chat.id, outfitId: null }),
      host.setActive(character.id, { chatId: chat.id, formId: null }),
    ]),
  );
  assert.deepEqual(
    await host.active(character.id, { chatId: chat.id }),
    { outfit: null, form: null },
    "concurrent setActive calls inside one lock keep each other's change",
  );
  // A patch callback that itself sets a pick inside the lock finishes instead of waiting on its own run, and the
  // nested picks (two at once) both stay: they take turns in the running patch's own queue.
  const nested = persistence.withChatLock(chat.id, () =>
    persistence.patchChatMetadata!(chat.id, async () => {
      await Promise.all([
        host.setActive(character.id, { chatId: chat.id, outfitId: "rain" }),
        host.setActive(character.id, { chatId: chat.id, formId: "wolf" }),
      ]);
      return { nestedProbe: true };
    }),
  );
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("nested patch deadlocked")), 5000);
  });
  await Promise.race([nested, timeout]).finally(() => clearTimeout(timer));
  const afterNested = await host.active(character.id, { chatId: chat.id });
  assert.equal(afterNested.outfit?.id, "rain", "the nested Outfit pick survives the outer patch");
  assert.equal(afterNested.form?.id, "wolf", "the nested Form pick survives next to it");
  // A patch's unawaited child finishes before the next patch in the lock reads, so neither increment is lost.
  const bump = (current: Record<string, unknown>) => ({ counter: Number(current.counter ?? 0) + 1 });
  await persistence.withChatLock(chat.id, () =>
    Promise.all([
      persistence.patchChatMetadata!(chat.id, async () => {
        void persistence.patchChatMetadata!(chat.id, async (current) => {
          await new Promise((resolve) => setTimeout(resolve, 20));
          return bump(current);
        });
        return {};
      }),
      persistence.patchChatMetadata!(chat.id, bump),
    ]),
  );
  const countedRow = await createChatsStorage(db).getById(chat.id);
  const counted = (
    typeof countedRow?.metadata === "string" ? JSON.parse(countedRow.metadata) : countedRow?.metadata
  ) as Record<string, unknown> | undefined;
  assert.equal(counted?.counter, 2, "an unawaited nested patch and the next sibling both land");
  // A child started after its parent's queue closed (from a timer) takes its turn behind the patch running then.
  const late = (current: Record<string, unknown>) => ({ late: Number(current.late ?? 0) + 1 });
  await persistence.withChatLock(chat.id, () =>
    Promise.all([
      persistence.patchChatMetadata!(chat.id, () => {
        setTimeout(() => void persistence.patchChatMetadata!(chat.id, late), 30);
        return {};
      }),
      persistence.patchChatMetadata!(chat.id, async (current) => {
        await new Promise((resolve) => setTimeout(resolve, 80));
        return late(current);
      }),
    ]),
  );
  const lateRow = await createChatsStorage(db).getById(chat.id);
  const lateMeta = (typeof lateRow?.metadata === "string" ? JSON.parse(lateRow.metadata) : lateRow?.metadata) as
    Record<string, unknown> | undefined;
  assert.equal(lateMeta?.late, 2, "a late child and the patch running then both land");
  // A patch for one chat awaiting a patch for another chat that awaits one for the first chat finishes: the inner
  // patch still finds the first chat's running patch through the chain instead of queueing behind it.
  const otherChat = (await createChatsStorage(db).create({
    name: "Wardrobe proof B",
    mode: "roleplay",
    characterIds: [character.id],
    personaId: persona.id,
    promptPresetId: null,
  }))!;
  const crossChat = persistence.withChatLock(chat.id, () =>
    persistence.withChatLock(otherChat.id, () =>
      persistence.patchChatMetadata!(chat.id, async () => {
        await persistence.patchChatMetadata!(otherChat.id, async () => {
          await persistence.patchChatMetadata!(chat.id, () => ({ crossInner: true }));
          return { crossB: true };
        });
        return { crossOuter: true };
      }),
    ),
  );
  let crossTimer: NodeJS.Timeout | undefined;
  const crossTimeout = new Promise((_, reject) => {
    crossTimer = setTimeout(() => reject(new Error("cross-chat nested patch deadlocked")), 5000);
  });
  await Promise.race([crossChat, crossTimeout]).finally(() => clearTimeout(crossTimer));
  // A patch the lock's operation starts without awaiting still finishes before the next queued patch reads.
  await persistence.withChatLock(chat.id, () => {
    void host.setActive(character.id, { chatId: chat.id, formId: null });
  });
  await host.setActive(character.id, { chatId: chat.id, outfitId: null });
  assert.deepEqual(
    await host.active(character.id, { chatId: chat.id }),
    { outfit: null, form: null },
    "the lock waits for a patch it accepted before the queue moves on",
  );
  await host.setActive(character.id, { chatId: chat.id, outfitId: "rain", formId: "wolf" });
  const chosen = await sprites.resolve(character.id, {
    kind: "expression",
    expression: "happy",
    wardrobeItem: "rain",
    selected: "happy",
  });
  assert.equal(
    chosen.source === "selected" && chosen.sprite.handle,
    "happy",
    "an explicit choice outside an Outfit's folder still wins",
  );
  const lockedChoice = await sprites.resolve(character.id, {
    kind: "expression",
    expression: "happy",
    wardrobeItem: "wolf",
    selected: "happy",
  });
  assert.notEqual(lockedChoice.source, "selected", "a Form's folder lock keeps a choice from outside it out");
  const rain = await sprites.resolve(character.id, {
    kind: "expression",
    expression: "happy",
    outfit: "irrelevant",
    wardrobeItem: "rain",
  });
  assert.equal(
    rain.source === "library" && rain.sprite.handle,
    "rain_happy",
    "the wardrobe folder overrides outfit text",
  );
  const angry = await sprites.resolve(character.id, { kind: "expression", expression: "angry", wardrobeItem: "rain" });
  assert.equal(
    angry.source === "library" && angry.sprite.handle,
    "angry",
    "an Outfit permits a missing expression's stand-in",
  );
  const wolf = await sprites.resolve(character.id, { kind: "expression", expression: "happy", wardrobeItem: "wolf" });
  assert.equal(wolf.source, "reference", "a Form never matches a human's happy sprite outside its folder");
  assert.deepEqual(wolf.source === "reference" && wolf.references.map((entry) => entry.handle), ["wolf_neutral"]);
  for (const wardrobeItem of ["missing", "gone-folder", "no-folder"]) {
    const plain = await sprites.resolve(character.id, {
      kind: "expression",
      expression: "happy",
      wardrobeItem,
      outfit: "Rain sprites",
    });
    assert.equal(
      plain.source === "library" && plain.sprite.handle,
      "rain_happy",
      "no live folder preserves the outfit request",
    );
  }
  await app.register(spritesRoutes, { prefix: "/api/sprites" });
  const response = await app.inject({
    url: `/api/sprites/${character.id}/match?kind=expression&expression=happy&wardrobeItem=rain&outfit=irrelevant`,
  });
  assert.equal(response.statusCode, 200);
  assert.equal(response.json().sprite.handle, "rain_happy", "/match preserves the wardrobe item query");
  await writeSpriteCatalog(character.id, { version: 1, folders: [], sprites: {} });
  assert.equal(
    (await host.list(character.id))[0]?.spriteFolder,
    null,
    "deleting a previously live folder removes its name",
  );
  await unlink(join(lorebookImagesDirectory(), image.path.split("/").at(-1)!));
  assert.equal(await host.readPicture(character.id, "rain", 0), null, "missing image bytes return null");
} finally {
  await app.close();
  await closeDB();
}
