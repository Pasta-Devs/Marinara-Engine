// Character and persona card versions: renaming saved versions, starting at 1.0, advancing only on Save version
// (never on Save, an autosave, an avatar change or creation), and resetting. Runs on a fresh database in a temporary folder.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { characterDataSchema } from "../../../packages/shared/src/schemas/character.schema.js";
import {
  bumpCardVersion,
  createCharactersStorage,
  flatPersonaRow,
} from "../../../packages/server/src/services/storage/characters.storage.js";
import { personaWriteFromEncoded } from "../../../packages/server/src/services/personas/persona-card-storage.js";
import { createChatPresetsStorage } from "../../../packages/server/src/services/storage/chat-presets.storage.js";

const storageRoot = mkdtempSync(join(tmpdir(), "marinara-character-versions-"));
const previousFileStorageDir = process.env.FILE_STORAGE_DIR;
process.env.FILE_STORAGE_DIR = storageRoot;
let closeDb: (() => Promise<void>) | null = null;
try {
  const { closeDB, getDB } = await import("../../../packages/server/src/db/connection.js");
  closeDb = closeDB;
  const db = await getDB();
  const characterStorage = createCharactersStorage(db);
  const chatPresetStorage = createChatPresetsStorage(db);
  await chatPresetStorage.ensureDefaults();
  // Issues #4130 / #5202 — saved card versions can be renamed; newly created
  // cards start at 1.0; enabled versioning advances on edits; disabled
  // versioning preserves the visible number without retaining new snapshots;
  // and reset returns to a clean 1.0 state.
  const versionControlCharacter = await characterStorage.create(
    characterDataSchema.parse({ name: "Version control character" }),
  );
  assert.ok(versionControlCharacter);
  const createdVersionControlCharacterData = JSON.parse(versionControlCharacter.data) as {
    character_version: string;
    extensions: { versioningEnabled?: boolean };
  };
  assert.equal(createdVersionControlCharacterData.character_version, "1.0");
  assert.equal(createdVersionControlCharacterData.extensions.versioningEnabled, true);
  assert.equal(bumpCardVersion("2.4.3"), "2.4.4");
  assert.equal(bumpCardVersion(" 1.0-rc1 "), "1.0-rc1");
  const versionOf = (row: { data?: string } | null | undefined) =>
    (JSON.parse(row?.data ?? "{}") as { character_version?: string }).character_version;
  const savedCharacterCount = async () =>
    (await characterStorage.listVersions(versionControlCharacter.id)).filter((version) => !version.isCurrent).length;
  // An autosave (no bumpVersion) keeps the number but still records the replaced card in history.
  const autosavedCharacter = await characterStorage.update(versionControlCharacter.id, {
    creator_notes: "Autosaved from the chat's card editor",
  });
  assert.equal(versionOf(autosavedCharacter), "1.0");
  assert.equal(await savedCharacterCount(), 1);
  const avatarCharacter = await characterStorage.updateAvatar(versionControlCharacter.id, "/api/avatars/file/x.png");
  assert.equal(versionOf(avatarCharacter), "1.0");
  // The editor's Save (Ctrl+S) changes what the card says but keeps its number; history still records the save
  // (QC panel 6, p3-06/p6-13: every Save used to raise it, v1.0 → v1.4 in minutes).
  const plainSaves = await characterStorage.listVersions(versionControlCharacter.id);
  const plainSavedCharacter = await characterStorage.update(
    versionControlCharacter.id,
    { description: "Saved with Save" },
    undefined,
  );
  assert.equal(versionOf(plainSavedCharacter), "1.0");
  assert.equal((await characterStorage.listVersions(versionControlCharacter.id)).length, plainSaves.length + 1);
  // Save version (Ctrl+Shift+S) raises the minor number, 1.0 → 1.1, and keeps the 1.0 card in history.
  const editedVersionControlCharacter = await characterStorage.update(
    versionControlCharacter.id,
    { description: "Saved with Save version" },
    undefined,
    { bumpVersion: true },
  );
  assert.equal(versionOf(editedVersionControlCharacter), "1.1");
  assert.ok(
    (await characterStorage.listVersions(versionControlCharacter.id)).some(
      (version) => !version.isCurrent && version.version === "1.0",
    ),
  );
  // Save version with nothing else changed still gives the card a new number.
  const unchangedSaveVersion = await characterStorage.update(versionControlCharacter.id, {}, undefined, {
    bumpVersion: true,
  });
  assert.equal(versionOf(unchangedSaveVersion), "1.2");
  // A number typed in the same write wins over the bump.
  const typedVersion = await characterStorage.update(
    versionControlCharacter.id,
    { character_version: "1.5" },
    undefined,
    {
      bumpVersion: true,
    },
  );
  assert.equal(versionOf(typedVersion), "1.5");
  await characterStorage.update(versionControlCharacter.id, { extensions: { versioningEnabled: false } });
  const characterSavedCountBeforeDisabledEdit = await savedCharacterCount();
  // With versioning off the number stays (the editor's Version field is locked then) and no snapshot is kept.
  const disabledVersionControlCharacter = await characterStorage.update(
    versionControlCharacter.id,
    { personality: "This edit is deliberately not versioned" },
    undefined,
    { bumpVersion: true },
  );
  assert.equal(versionOf(disabledVersionControlCharacter), "1.5");
  assert.equal(await savedCharacterCount(), characterSavedCountBeforeDisabledEdit);
  await characterStorage.update(versionControlCharacter.id, { extensions: { versioningEnabled: true } });
  const reenabledVersionControlCharacter = await characterStorage.update(
    versionControlCharacter.id,
    { scenario: "Versioning is active again" },
    undefined,
    { bumpVersion: true },
  );
  assert.equal(versionOf(reenabledVersionControlCharacter), "1.6");
  await characterStorage.update(versionControlCharacter.id, { character_version: "2.0" });
  const characterVersionsBeforeReset = await characterStorage.listVersions(versionControlCharacter.id);
  const savedCharacterVersion = characterVersionsBeforeReset.find((version) => !version.isCurrent);
  assert.ok(savedCharacterVersion);
  const renamedCharacterVersion = await characterStorage.renameVersion(
    versionControlCharacter.id,
    savedCharacterVersion.id,
    "1.0-fixed",
  );
  assert.equal(renamedCharacterVersion?.version, "1.0-fixed");
  assert.equal(renamedCharacterVersion?.data.character_version, "1.0-fixed");
  const resetCharacter = await characterStorage.resetVersions(versionControlCharacter.id);
  assert.equal((JSON.parse(resetCharacter?.data ?? "{}") as { character_version?: string }).character_version, "1.0");
  const characterVersionsAfterReset = await characterStorage.listVersions(versionControlCharacter.id);
  assert.equal(characterVersionsAfterReset.length, 1);
  assert.equal(characterVersionsAfterReset[0]?.isCurrent, true);
  assert.equal(characterVersionsAfterReset[0]?.revision, 1);
  const versionControlPersona = await characterStorage.createPersona({
    persona: { name: "Version control persona", description: "Regression fixture", personaVersion: "1.0" },
  });
  assert.ok(versionControlPersona);
  assert.equal(versionControlPersona.data.character_version, "1.0");
  assert.equal(flatPersonaRow(versionControlPersona).versioningEnabled, "true");
  const autosavedPersona = await characterStorage.updatePersona(versionControlPersona.id, {
    persona: { creatorNotes: "Autosaved from the chat's card editor" },
  });
  assert.equal(autosavedPersona?.data.character_version, "1.0");
  // Save keeps the persona's number; Save version raises it, with or without other edits.
  const plainSavedPersona = await characterStorage.updatePersona(versionControlPersona.id, {
    persona: { description: "Saved with Save" },
  });
  assert.equal(plainSavedPersona?.data.character_version, "1.0");
  const editedVersionControlPersona = await characterStorage.updatePersona(
    versionControlPersona.id,
    { persona: { description: "Saved with Save version" } },
    { bumpVersion: true },
  );
  assert.equal(editedVersionControlPersona?.data.character_version, "1.1");
  const unchangedPersonaSaveVersion = await characterStorage.updatePersona(
    versionControlPersona.id,
    {},
    { bumpVersion: true },
  );
  assert.equal(unchangedPersonaSaveVersion?.data.character_version, "1.2");
  await characterStorage.updatePersona(
    versionControlPersona.id,
    personaWriteFromEncoded({ versioningEnabled: "false" }),
  );
  const personaSavedCountBeforeDisabledEdit = (
    await characterStorage.listPersonaVersions(versionControlPersona.id)
  ).filter((version) => !version.isCurrent).length;
  const disabledVersionControlPersona = await characterStorage.updatePersona(
    versionControlPersona.id,
    { persona: { personality: "This edit is deliberately not versioned" } },
    { bumpVersion: true },
  );
  assert.equal(disabledVersionControlPersona?.data.character_version, "1.2");
  assert.equal(
    (await characterStorage.listPersonaVersions(versionControlPersona.id)).filter((version) => !version.isCurrent)
      .length,
    personaSavedCountBeforeDisabledEdit,
  );
  await characterStorage.updatePersona(
    versionControlPersona.id,
    personaWriteFromEncoded({ versioningEnabled: "true" }),
  );
  const reenabledVersionControlPersona = await characterStorage.updatePersona(
    versionControlPersona.id,
    { persona: { scenario: "Versioning is active again" } },
    { bumpVersion: true },
  );
  assert.equal(reenabledVersionControlPersona?.data.character_version, "1.3");
  await characterStorage.updatePersona(versionControlPersona.id, { persona: { personaVersion: "2.0" } });
  const personaVersionsBeforeReset = await characterStorage.listPersonaVersions(versionControlPersona.id);
  const savedPersonaVersion = personaVersionsBeforeReset.find((version) => !version.isCurrent);
  assert.ok(savedPersonaVersion);
  const renamedPersonaVersion = await characterStorage.renamePersonaVersion(
    versionControlPersona.id,
    savedPersonaVersion.id,
    "1.0-fixed",
  );
  assert.equal(renamedPersonaVersion?.version, "1.0-fixed");
  assert.equal(renamedPersonaVersion?.data.personaVersion, "1.0-fixed");
  const resetPersona = await characterStorage.resetPersonaVersions(versionControlPersona.id);
  assert.equal(resetPersona?.data.character_version, "1.0");
  const personaVersionsAfterReset = await characterStorage.listPersonaVersions(versionControlPersona.id);
  assert.equal(personaVersionsAfterReset.length, 1);
  assert.equal(personaVersionsAfterReset[0]?.isCurrent, true);
  assert.equal(personaVersionsAfterReset[0]?.revision, 1);
} finally {
  await closeDb?.();
  if (previousFileStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousFileStorageDir;
  rmSync(storageRoot, { recursive: true, force: true });
}
