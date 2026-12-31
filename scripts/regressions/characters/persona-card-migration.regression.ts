import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "../../../packages/server/src/db/file-query.js";
import { appSettings } from "../../../packages/server/src/db/schema/index.js";
import { insertPersonaRows, selectPersonaRow } from "../fixtures/persona-card-rows.js";
import {
  migrateLegacyPersonaRow,
  personaRowNeedsCardMigration,
} from "../../../packages/server/src/db/persona-card-migration.js";
import { MariDbService } from "../../../packages/server/src/services/mari-db/mari-db.service.js";
import { sanitizeProfileTableRows } from "../../../packages/server/src/services/backup/profile-rows.js";
import { projectPersona } from "../../../packages/shared/src/utils/persona-flat-view.js";
import {
  createCharactersStorage,
  flatPersonaRow,
} from "../../../packages/server/src/services/storage/characters.storage.js";
import {
  completePersonaRow,
  personaRowFromStored,
  personaWriteFromEncoded,
  storedPersonaFromRow,
  type PersonaStorageRow,
  type StoredPersonaRow,
} from "../../../packages/server/src/services/personas/persona-card-storage.js";

process.env.NODE_ENV = "production";
const { createFileNativeDB, encodeShardKey, STORAGE_VERSION, StorageFormatTooNewError } =
  await import("../../../packages/server/src/db/file-backed-store.js");

const previousStorageDir = process.env.FILE_STORAGE_DIR;
const roots: string[] = [];

function tempRoot() {
  const root = mkdtempSync(join(tmpdir(), "marinara-persona-v12-"));
  roots.push(root);
  process.env.FILE_STORAGE_DIR = root;
  return root;
}

const shardDir = (root: string) => join(root, "tables", "personas");
/** Where format 12 keeps the merged persona table's files. */
const retiredDir = (root: string) => join(root, "tables", "personas.pre-v12");
const retiredDirs = (root: string) =>
  readdirSync(join(root, "tables"))
    .filter((name) => name.startsWith("personas.pre-v12"))
    .sort();
const markerPath = (root: string) => join(root, "persona-library-merge.done");
const shardPath = (root: string, id: string) => join(shardDir(root), `${encodeShardKey(id)}.json`);
const readManifest = (root: string) => JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));

/** A flat format-10 persona row with every authored column set to a distinct value. */
function legacyRow(id: string, name: string): PersonaStorageRow {
  return completePersonaRow({
    id,
    name,
    comment: `${name} comment`,
    creator: "Ylli",
    personaVersion: "2.1",
    versioningEnabled: "true",
    creatorNotes: "notes",
    phoneticName: "fo-NET-ik",
    cardFieldAlternatives: JSON.stringify([
      { id: "alt-1", field: "description", label: "Short", value: "short", active: false },
    ]),
    summary: "a summary",
    mes_example: "<START>\n{{user}}: hi",
    description: `${name} description`,
    personality: "curious",
    scenario: "a scenario",
    backstory: "a backstory",
    appearance: "tall",
    imageAppearanceEnabled: "true",
    imageAppearance: "tall, red coat",
    avatarPath: `avatars/${id}.png`,
    characterSheetImageId: "sheet-1",
    useCharacterSheetAsReference: "true",
    avatarCrop: JSON.stringify({ zoom: 1.5, offsetX: 0.1, offsetY: -0.2 }),
    isActive: "true",
    nameColor: "#ff0000",
    dialogueColor: "#00ff00",
    boxColor: "#0000ff",
    trackerCardColors: JSON.stringify({ mode: "chat" }),
    personaStats: JSON.stringify({ enabled: false, bars: [] }),
    tags: JSON.stringify(["hero", "test"]),
    savedStatusOptions: JSON.stringify(["online"]),
    nameAliases: JSON.stringify(["Alias One", "Alias Two"]),
    convoDisplayName: `${name} (convo)`,
    aboutMe: "about me",
    convoBehavior: "chatty",
    embedding: null,
    createdAt: "2026-10-01T00:00:00.000Z",
    updatedAt: "2026-10-02T00:00:00.000Z",
  });
}

/** Build a booted store, then rewrite it on disk as format 10 with flat persona shards. */
async function writeFormat10Profile(rows: Array<Record<string, unknown>>) {
  const root = tempRoot();
  const db = await createFileNativeDB();
  // An untouched store writes no manifest; one row makes the first flush land it.
  await db.insert(appSettings).values({ key: "fixture", value: "v10", updatedAt: "2026-10-01" });
  await db._fileStore.close();
  mkdirSync(shardDir(root), { recursive: true });
  for (const row of rows) writeFileSync(shardPath(root, String(row.id)), JSON.stringify([row], null, 2));
  const manifest = readManifest(root);
  manifest.version = 10;
  manifest.tables = { ...manifest.tables, personas: rows.length };
  writeFileSync(join(root, "manifest.json"), JSON.stringify(manifest, null, 2));
  return root;
}

try {
  assert.equal(
    STORAGE_VERSION,
    13,
    "format 13 (summary entries in their own table) follows format 12, which files personas in the character tables",
  );

  // 1. A format-10 profile (flat persona rows) converts on boot and lands in `characters`: same flat
  //    view, the original table kept byte-for-byte as tables/personas.pre-v12.
  {
    const ada = legacyRow("persona-ada", "Ada");
    const bo = legacyRow("persona-bo", "Bo");
    const root = await writeFormat10Profile([ada, bo]);
    const originals = new Map([ada, bo].map((row) => [row.id, readFileSync(shardPath(root, row.id))]));

    const db = await createFileNativeDB();
    for (const row of [ada, bo]) {
      const stored = await selectPersonaRow(db, row.id);
      assert.ok(stored, `${row.id} survives the migration as a persona card`);
      assert.equal(typeof stored.data, "string", "the row now carries a card");
      assert.deepEqual(
        projectPersona(personaRowFromStored(stored)),
        projectPersona({ ...row, isActive: "false" }),
        `${row.id} reads back with every authored field (the active flag lives in settings now)`,
      );
    }
    await db._fileStore.close();

    assert.equal(existsSync(shardDir(root)), false, "the persona table directory is set aside");
    for (const [id, bytes] of originals) {
      const kept = join(retiredDir(root), `${encodeShardKey(id)}.json`);
      assert.ok(readFileSync(kept).equals(bytes), `${id}'s original shard is kept byte-identical`);
    }
    assert.equal(readManifest(root).version, 13, "the manifest moves to the current format 13");
    assert.ok(existsSync(markerPath(root)), "the merge marker records the merged rows");
    const check = await createFileNativeDB();
    const [noticeRow] = await check.select().from(appSettings).where(eq(appSettings.key, "storage-migration-notice"));
    await check._fileStore.close();
    const notice = JSON.parse(String(noticeRow?.value ?? "{}")) as {
      fromFormat?: number;
      migratedTables?: string[];
      convertedTables?: string[];
    };
    assert.equal(notice.fromFormat, 10, "the migration notice names the old format");
    assert.deepEqual(
      notice.convertedTables,
      ["persona_library"],
      "the notice names the library merge, not the format-11 conversion (its .pre-v11 text would be wrong)",
    );
    assert.deepEqual(notice.migratedTables, [], "the migration notice lists no newly sharded table");

    // 2. A second boot changes nothing and sets nothing else aside.
    const markerBefore = readFileSync(markerPath(root), "utf8");
    const again = await createFileNativeDB();
    await again._fileStore.close();
    assert.deepEqual(retiredDirs(root), ["personas.pre-v12"], "a second boot sets nothing else aside");
    assert.equal(readFileSync(markerPath(root), "utf8"), markerBefore, "a second boot leaves the marker alone");
  }

  // 3. An earlier .pre-v12 directory is never clobbered; the new one gets a timestamped name.
  {
    const row = legacyRow("persona-clobber", "Clobber");
    const root = await writeFormat10Profile([row]);
    mkdirSync(retiredDir(root), { recursive: true });
    writeFileSync(join(retiredDir(root), "older.json"), "older copy");
    const db = await createFileNativeDB();
    await db._fileStore.close();
    const kept = retiredDirs(root);
    assert.equal(kept.length, 2, "the older directory stays and a second one is added");
    assert.equal(readFileSync(join(retiredDir(root), "older.json"), "utf8"), "older copy");
  }

  // 4. A legacy directory left behind after a finished merge (a rename that failed) is not merged
  //    again: the marker names its rows, so a newer edit is never overwritten by the old row.
  {
    const row = legacyRow("persona-left-behind", "LeftBehind");
    const root = await writeFormat10Profile([row]);
    const original = readFileSync(shardPath(root, row.id));
    let db = await createFileNativeDB();
    await createCharactersStorage(db).updatePersona(row.id, { persona: { description: "edited after the merge" } });
    await db._fileStore.close();
    mkdirSync(shardDir(root), { recursive: true });
    writeFileSync(shardPath(root, row.id), original);
    db = await createFileNativeDB();
    const after = await createCharactersStorage(db).getPersona(row.id);
    await db._fileStore.close();
    assert.equal(after?.data.description, "edited after the merge", "the newer edit survives the leftover row");

    // 4b. The same with an unreadable marker: a row already in the character tables is never overwritten.
    writeFileSync(markerPath(root), "{not json");
    mkdirSync(shardDir(root), { recursive: true });
    writeFileSync(shardPath(root, row.id), original);
    db = await createFileNativeDB();
    const afterBadMarker = await createCharactersStorage(db).getPersona(row.id);
    await db._fileStore.close();
    assert.equal(
      afterBadMarker?.data.description,
      "edited after the merge",
      "an unreadable marker never lets the old row overwrite the edit",
    );

    // 4c. A marker that parses but isn't one the merge wrote counts as unreadable too.
    for (const marker of ["{}", "[]", '{"keys":"x"}', '{"keys":[1]}']) {
      writeFileSync(markerPath(root), marker);
      mkdirSync(shardDir(root), { recursive: true });
      writeFileSync(shardPath(root, row.id), original);
      db = await createFileNativeDB();
      const kept = await createCharactersStorage(db).getPersona(row.id);
      await db._fileStore.close();
      assert.equal(kept?.data.description, "edited after the merge", `marker ${marker} keeps the edit`);
    }

    // 4c2. A missing marker with the legacy table still there keeps the edit too.
    rmSync(markerPath(root), { force: true });
    mkdirSync(shardDir(root), { recursive: true });
    writeFileSync(shardPath(root, row.id), original);
    db = await createFileNativeDB();
    const afterNoMarker = await createCharactersStorage(db).getPersona(row.id);
    await db._fileStore.close();
    assert.equal(afterNoMarker?.data.description, "edited after the merge", "a missing marker keeps the edit");

    // 4c3. Recovery that skips the edited persona and moves another one records both in its new marker,
    //      so a later start that finds the legacy table again (a failed rename) still keeps the edit.
    const late = legacyRow("persona-late", "Late");
    const lateShard = JSON.stringify([late], null, 2);
    rmSync(markerPath(root), { force: true });
    mkdirSync(shardDir(root), { recursive: true });
    writeFileSync(shardPath(root, row.id), original);
    writeFileSync(shardPath(root, late.id), lateShard);
    db = await createFileNativeDB();
    await db._fileStore.close();
    const markerKeys = (JSON.parse(readFileSync(markerPath(root), "utf8")) as { keys: string[] }).keys;
    assert.ok(markerKeys.includes(`personas:${row.id}`), "the skipped persona is in the new marker");
    assert.ok(markerKeys.includes(`personas:${late.id}`), "and so is the one it moved");
    mkdirSync(shardDir(root), { recursive: true });
    writeFileSync(shardPath(root, row.id), original);
    db = await createFileNativeDB();
    const afterReplay = await createCharactersStorage(db).getPersona(row.id);
    const lateMoved = await createCharactersStorage(db).getPersona(late.id);
    await db._fileStore.close();
    assert.equal(afterReplay?.data.description, "edited after the merge", "a later start keeps the edit");
    assert.equal(lateMoved?.data.name, "Late", "the other persona was moved");
  }

  // 4d. With an unreadable marker, a persona whose id is a character's still blocks the start.
  {
    const row = legacyRow("persona-bad-marker-clash", "Clash");
    const root = await writeFormat10Profile([row]);
    writeFileSync(markerPath(root), "{not json");
    const characterDir = join(root, "tables", "characters");
    mkdirSync(characterDir, { recursive: true });
    writeFileSync(
      join(characterDir, `${encodeShardKey(row.id)}.json`),
      JSON.stringify([
        {
          id: row.id,
          data: JSON.stringify({ name: "A character" }),
          comment: "",
          avatarPath: null,
          spriteFolderPath: null,
          library: "character",
          embedding: null,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        },
      ]),
    );
    let blocked = false;
    try {
      const db = await createFileNativeDB();
      await db._fileStore.close();
    } catch (error) {
      blocked = (error as Error).name === "StorageMigrationCollisionError" || /share|same id/i.test(String(error));
    }
    assert.equal(blocked, true, "the collision blocks the start");
    assert.ok(existsSync(shardPath(root, row.id)), "the persona stays in its table");
  }

  // 5. Rows keyed by db column names (hand-edited or very old) convert too.
  {
    const flat = legacyRow("persona-snake", "Snake");
    const snake: Record<string, unknown> = {
      id: flat.id,
      name: flat.name,
      description: flat.description,
      creator_notes: flat.creatorNotes,
      mes_example: flat.mes_example,
      avatar_path: flat.avatarPath,
      is_active: flat.isActive,
      tags: ["parsed", "array"],
      created_at: flat.createdAt,
      updated_at: flat.updatedAt,
    };
    const migrated = migrateLegacyPersonaRow(snake) as StoredPersonaRow;
    const view = personaRowFromStored(migrated);
    assert.equal(view.creatorNotes, flat.creatorNotes);
    assert.equal(view.mes_example, flat.mes_example);
    assert.equal(view.avatarPath, flat.avatarPath);
    assert.equal(view.isActive, "true");
    assert.equal(view.createdAt, flat.createdAt);
    assert.deepEqual(JSON.parse(view.tags), ["parsed", "array"], "a parsed JSON value is stringified first");
  }

  // 6. The converter profile import calls (backup.routes.ts) is idempotent and keeps every field.
  {
    const flat = legacyRow("persona-import", "Import");
    assert.equal(personaRowNeedsCardMigration(flat), true);
    const migrated = migrateLegacyPersonaRow(flat);
    assert.equal(personaRowNeedsCardMigration(migrated), false);
    assert.equal(migrateLegacyPersonaRow(migrated), migrated, "the conversion is idempotent");
    assert.deepEqual(projectPersona(personaRowFromStored(migrated as StoredPersonaRow)), projectPersona(flat));
  }

  // 6b. A profile export writes personas flat, so a format-10 install can import it; importing it
  // here converts it back to the same persona, with the columns that are newer than format 11.
  {
    const newer = {
      publicFace: "a well-known pianist",
      imageNegativeTags: "blurry, hat",
      wardrobe: JSON.stringify({ items: [{ id: "coat", name: "Coat", mode: "outfit", prose: "a red coat" }] }),
      trackerCustomFieldDefaults: JSON.stringify([{ name: "Injuries", value: "None" }]),
    };
    const stored = storedPersonaFromRow({ ...legacyRow("persona-export", "Export"), ...newer });
    const [exported] = sanitizeProfileTableRows("personas", [stored]);
    assert.equal(exported!.data, undefined, "no card blob in the exported row");
    assert.equal(exported!.name, "Export");
    assert.equal(exported!.nameAliases, JSON.stringify(["Alias One", "Alias Two"]), "aliases leave in the flat row");
    assert.equal(personaRowNeedsCardMigration(exported!), true, "the importer converts it like any legacy row");
    assert.deepEqual(
      projectPersona(personaRowFromStored(migrateLegacyPersonaRow(exported!) as StoredPersonaRow)),
      projectPersona(personaRowFromStored(stored as StoredPersonaRow)),
    );
    assert.deepEqual(
      projectPersona(personaRowFromStored(migrateLegacyPersonaRow(exported!) as StoredPersonaRow)).nameAliases,
      ["Alias One", "Alias Two"],
      "aliases survive the profile import",
    );
    const restored = personaRowFromStored(migrateLegacyPersonaRow(exported!) as StoredPersonaRow);
    assert.deepEqual(
      Object.fromEntries(Object.keys(newer).map((key) => [key, restored[key as keyof typeof newer]])),
      newer,
      "columns newer than format 11 survive the profile import",
    );
  }

  // 7. This build refuses a newer format than its own, as shipped format-10 builds refuse 11.
  {
    const root = await writeFormat10Profile([]);
    const manifest = readManifest(root);
    manifest.version = STORAGE_VERSION + 1;
    writeFileSync(join(root, "manifest.json"), JSON.stringify(manifest, null, 2));
    await assert.rejects(createFileNativeDB(), StorageFormatTooNewError, "a newer format is refused, not rewritten");
  }

  // 8. A save failing while the merged rows are written leaves the manifest at 12, so no older build
  //    reads the half-moved state, and the next boot finishes the merge.
  {
    const row = legacyRow("persona-failed-flush", "Failed");
    const root = await writeFormat10Profile([row]);
    let failed = false;
    try {
      const db = await createFileNativeDB({
        beforeTableWrite: (table) => {
          if (table.startsWith("characters")) throw new Error("injected card write failure");
        },
      });
      await db._fileStore.close();
    } catch {
      failed = true;
    }
    assert.equal(failed, true, "the injected write failure stops the first boot");
    assert.equal(readManifest(root).version, 13, "the manifest already says 13, so older builds refuse the profile");
    assert.ok(existsSync(shardDir(root)), "the persona table is still in place");
    assert.equal(existsSync(markerPath(root)), false, "no marker before the rows are on disk");
    const db = await createFileNativeDB();
    const stored = await selectPersonaRow(db, row.id);
    await db._fileStore.close();
    assert.deepEqual(
      projectPersona(personaRowFromStored(stored!)),
      projectPersona({ ...row, isActive: "false" }),
      "the next boot finishes the merge",
    );
    assert.deepEqual(retiredDirs(root), ["personas.pre-v12"], "and sets the table aside once");
  }

  // 8b. The same holds when a crash left only manifest.json.bak: the format guards read the version
  //     from the backup, so the raise must not skip a missing primary.
  {
    const row = legacyRow("persona-bak-manifest", "BakManifest");
    const root = await writeFormat10Profile([row]);
    renameSync(join(root, "manifest.json"), join(root, "manifest.json.bak"));
    let failed = false;
    try {
      const db = await createFileNativeDB({
        beforeTableWrite: (table) => {
          if (table.startsWith("characters")) throw new Error("injected card write failure");
        },
      });
      await db._fileStore.close();
    } catch {
      failed = true;
    }
    assert.equal(failed, true, "the injected write failure stops the first boot");
    assert.equal(
      existsSync(join(root, "manifest.json")) ? readManifest(root).version : null,
      13,
      "a primary manifest saying 13 exists before any merged row is written",
    );
  }

  // 8c. With no manifest at all (the loader rebuilds it from the table files), a format-12 manifest is
  //     still written before any merged row.
  {
    const row = legacyRow("persona-no-manifest", "NoManifest");
    const root = await writeFormat10Profile([row]);
    rmSync(join(root, "manifest.json"));
    let failed = false;
    try {
      const db = await createFileNativeDB({
        beforeTableWrite: (table) => {
          if (table.startsWith("characters")) throw new Error("injected card write failure");
        },
      });
      await db._fileStore.close();
    } catch {
      failed = true;
    }
    assert.equal(failed, true, "the injected write failure stops the first boot");
    assert.equal(readManifest(root).version, 13, "a manifest saying 13 exists before any merged row is written");
    const db = await createFileNativeDB();
    const stored = await selectPersonaRow(db, row.id);
    await db._fileStore.close();
    assert.ok(stored, "the next boot finishes the merge");
  }

  // 8d. A merge save slower than the save debounce, then failing: the debounced save that queued
  //     behind it must not retry once the start has failed and the writer lease is released.
  {
    const row = legacyRow("persona-slow-failed-flush", "SlowFailed");
    const root = await writeFormat10Profile([row]);
    let startFailed = false;
    let failedOnce = false;
    let writesAfterFailure = 0;
    let rejected = false;
    try {
      await createFileNativeDB({
        beforeTableWrite: async (table) => {
          if (startFailed) writesAfterFailure++;
          if (!failedOnce && table.startsWith("characters")) {
            failedOnce = true;
            await new Promise((resolve) => setTimeout(resolve, 1_200));
            throw new Error("injected slow card write failure");
          }
        },
      });
    } catch {
      rejected = true;
    }
    startFailed = true;
    assert.equal(rejected, true, "the injected failure stops the start");
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    assert.equal(writesAfterFailure, 0, "no save runs after the failed start returned");
    assert.equal(existsSync(join(root, ".writer-lease")), false, "the writer lease is released");
  }

  // 9. A shard's .bak is kept with the set-aside table too.
  {
    const row = legacyRow("persona-bak", "Bak");
    const root = await writeFormat10Profile([row]);
    const older = JSON.stringify([{ ...row, description: "older description" }], null, 2);
    writeFileSync(`${shardPath(root, row.id)}.bak`, older);
    const db = await createFileNativeDB();
    await db._fileStore.close();
    assert.equal(
      readFileSync(join(retiredDir(root), `${encodeShardKey(row.id)}.json.bak`), "utf8"),
      older,
      "the .bak is preserved too",
    );
  }

  // 10. A persona row without an id cannot be converted or moved; it stays only in the set-aside copy.
  {
    assert.equal(personaRowNeedsCardMigration({ name: "Ghost", description: "no id" }), false);
    const root = await writeFormat10Profile([]);
    writeFileSync(join(shardDir(root), "ghost.json"), JSON.stringify([{ name: "Ghost" }]));
    const db = await createFileNativeDB();
    const personas = await createCharactersStorage(db).listPersonas();
    await db._fileStore.close();
    assert.deepEqual(personas, [], "an id-less row becomes no persona");
    assert.ok(existsSync(join(retiredDir(root), "ghost.json")), "its file is kept for manual recovery");
  }

  // 11. A Mari review saved before the upgrade holds flat persona snapshots; Restore must still
  //     bring back the authored fields, not just the record columns.
  {
    const row = legacyRow("persona-review", "Review");
    const root = tempRoot();
    const db = await createFileNativeDB();
    await insertPersonaRows(db, storedPersonaFromRow(row));
    const mari = new MariDbService(db);
    const edited = await mari.executeAction({
      action: "persona.update",
      personaId: row.id,
      data: { description: "edited by Mari" },
      apply: true,
    });
    assert.equal(edited.ok, true);
    const reviewId = edited.approval?.id;
    assert.ok(reviewId, "the edit leaves a pending review");
    const sidecar = join(root, "journal", "pending", `${reviewId}.json`);
    const record = JSON.parse(readFileSync(sidecar, "utf8"));
    // Rewrite the sidecar as a format-10 build would have saved it: the persona table, flat rows.
    for (const change of record.plan.changes) {
      if (change.table !== "characters") continue;
      change.table = "personas";
      if (change.beforeRaw) change.beforeRaw = personaRowFromStored({ ...change.beforeRaw, isActive: "false" });
      if (change.afterRaw) change.afterRaw = personaRowFromStored({ ...change.afterRaw, isActive: "false" });
    }
    writeFileSync(sidecar, JSON.stringify(record));
    const restarted = new MariDbService(db);
    await restarted.restoreAppliedReview(reviewId);
    const restored = await selectPersonaRow(db, row.id);
    await db._fileStore.close();
    assert.equal(
      restored && personaRowFromStored(restored).description,
      row.description,
      "Restore of a pre-upgrade review brings back the authored description",
    );
  }

  // 12. Each update rewrites the whole card, so concurrent updates of different fields must both land.
  {
    const row = legacyRow("persona-concurrent", "Concurrent");
    tempRoot();
    const db = await createFileNativeDB();
    await insertPersonaRows(db, storedPersonaFromRow(row));
    const storage = createCharactersStorage(db);
    await Promise.all([
      storage.updatePersona(row.id, { persona: { description: "from the editor" } }),
      storage.updatePersona(row.id, { persona: { backstory: "from Mari" } }),
      storage.updatePersona(row.id, { persona: { appearance: "from the gallery" } }),
    ]);
    const after = await storage.getPersona(row.id);
    await db._fileStore.close();
    assert.equal(after?.data.description, "from the editor", "the first concurrent update survives");
    assert.equal(after?.data.extensions.backstory, "from Mari", "the second concurrent update survives");
    assert.equal(after?.data.extensions.appearance, "from the gallery", "the third concurrent update survives");
  }

  // 13. Mari's persona.create and persona.update carry other names (they used to drop the key).
  {
    tempRoot();
    const db = await createFileNativeDB();
    const mari = new MariDbService(db);
    const created = await mari.executeAction({
      action: "persona.create",
      data: { name: "Clark", nameAliases: ["Kal-El", " Mr. Kent ", "Kal-El", "  "] },
      apply: true,
    });
    assert.equal(created.ok, true, JSON.stringify(created));
    const storage = createCharactersStorage(db);
    const [made] = (await storage.listPersonas()).filter((persona) => persona.data.name === "Clark");
    assert.deepEqual(
      projectPersona(flatPersonaRow(made!)).nameAliases,
      ["Kal-El", "Mr. Kent"],
      "persona.create keeps other names",
    );
    const updated = await mari.executeAction({
      action: "persona.update",
      personaId: made!.id,
      data: { name_aliases: ["Superman"] },
      apply: true,
    });
    assert.equal(updated.ok, true, JSON.stringify(updated));
    const after = await storage.getPersona(made!.id);
    await db._fileStore.close();
    assert.deepEqual(
      projectPersona(flatPersonaRow(after!)).nameAliases,
      ["Superman"],
      "persona.update replaces other names",
    );
  }

  // 14. Other names are versioned: changing them snapshots the card, and a restore brings them back.
  {
    const row = legacyRow("persona-versioned-aliases", "Versioned");
    tempRoot();
    const db = await createFileNativeDB();
    await insertPersonaRows(db, storedPersonaFromRow({ ...row, nameAliases: '["Old name"]' }));
    const storage = createCharactersStorage(db);
    await storage.updatePersona(row.id, personaWriteFromEncoded({ nameAliases: '["New name"]' }));
    const edited = await storage.getPersona(row.id);
    assert.deepEqual(
      projectPersona(flatPersonaRow(edited!)).nameAliases,
      ["New name"],
      "the edit replaces the other names before the restore",
    );
    const versions = await storage.listPersonaVersions(row.id);
    const before = versions.find((version) => version.data.nameAliases === '["Old name"]');
    assert.ok(before, "changing other names snapshots the earlier ones");
    await storage.restorePersonaVersion(row.id, before!.id);
    const after = await storage.getPersona(row.id);
    await db._fileStore.close();
    assert.deepEqual(
      projectPersona(flatPersonaRow(after!)).nameAliases,
      ["Old name"],
      "a restore brings back the other names",
    );
  }

  console.info("Persona card migration regression passed.");
} finally {
  if (previousStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousStorageDir;
  for (const root of roots) rmSync(root, { recursive: true, force: true });
}
