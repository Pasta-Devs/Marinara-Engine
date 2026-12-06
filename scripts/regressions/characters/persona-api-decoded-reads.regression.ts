import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cleanTrackerCardColorConfig } from "../../../packages/client/src/lib/tracker-card-colors.js";

const legacyTrackerColors = {
  mode: "custom",
  nameColorOpacity: "41.6",
  boxColorOpacity: 80,
  tintIntensity: 50,
  portraitFocusY: 999,
  portraitZoom: "5",
};
assert.deepEqual(cleanTrackerCardColorConfig(JSON.stringify(legacyTrackerColors)), {
  mode: "custom",
  nameColorOpacity: 42,
  boxColorOpacity: 40,
  portraitFocusY: 140,
  portraitZoom: 2.35,
});
assert.deepEqual(
  cleanTrackerCardColorConfig(legacyTrackerColors),
  cleanTrackerCardColorConfig(JSON.stringify(legacyTrackerColors)),
  "decoded and serialized tracker colors must share one normalization path",
);
assert.deepEqual(cleanTrackerCardColorConfig("{bad"), { mode: "chat" });

// ── Bounded PersonaEditor read/write boundary guard ──
// The editor must hydrate from the shared decoded Persona (no private
// serialized-row adapter, no JSON.parse of raw row fields) and must keep the
// Part 2 PATCH/storage boundary serialized. These source-level assertions fail
// fast if the stale serialized-row read adapter is reintroduced or the write
// boundary stops serializing JSON-backed values.
// The editor's form projection lives beside it in persona-card-view.ts (#10015 D4d-2a) and its version snapshot in
// persona-editor-helpers.ts and its handlers in use-persona-card-actions.tsx (D4d-2b); read them all.
const personaEditorSource = [
  "../../../packages/client/src/components/cards/CardEditorScreen.tsx",
  "../../../packages/client/src/components/personas/use-persona-card-actions.tsx",
  "../../../packages/client/src/components/personas/persona-card-view.ts",
  "../../../packages/client/src/components/personas/persona-editor-helpers.ts",
]
  .map((path) => readFileSync(new URL(path, import.meta.url), "utf8"))
  .join("\n");
assert.equal(
  /allPersonas\s+as\s+PersonaRow/.test(personaEditorSource),
  false,
  "PersonaEditor must not cast the decoded usePersonas list to PersonaRow[]",
);
assert.equal(
  /JSON\.parse\(\s*rawPersona\./.test(personaEditorSource),
  false,
  "PersonaEditor must hydrate from decoded Persona values instead of JSON.parse on raw row fields",
);
assert.match(personaEditorSource, /personaStats:\s*persona\.personaStats\s*\?\?\s*null/);
assert.match(personaEditorSource, /tags:\s*persona\.tags\s*\?\?\s*\[\]/);
assert.match(personaEditorSource, /savedStatusOptions:\s*persona\.savedStatusOptions\s*\?\?\s*\[\]/);
assert.match(personaEditorSource, /convoBehavior:\s*persona\.convoBehavior\s*\?\?\s*null/);
assert.match(personaEditorSource, /tags:\s*JSON\.stringify\(formData\.tags\)/);
assert.match(
  personaEditorSource,
  /personaStats:\s*formData\.personaStats\s*\?\s*JSON\.stringify\(formData\.personaStats\)\s*:\s*""/,
);
assert.match(personaEditorSource, /savedStatusOptions:\s*JSON\.stringify\(formData\.savedStatusOptions\)/);
assert.match(
  personaEditorSource,
  /avatarCrop:\s*formData\.avatarCrop\s*\?\s*JSON\.stringify\(formData\.avatarCrop\)\s*:\s*""/,
);
assert.match(
  personaEditorSource,
  /convoBehavior:\s*formData\.convoBehavior\s*&&\s*formData\.convoBehavior\.instruction\?\.trim\(\)\s*\?\s*JSON\.stringify\(formData\.convoBehavior\)\s*:\s*""/,
);

const dataDir = mkdtempSync(join(tmpdir(), "marinara-persona-decoded-reads-"));
const previousDataDir = process.env.DATA_DIR;
const previousFileStorageDir = process.env.FILE_STORAGE_DIR;

let app: {
  close(): Promise<void>;
  ready(): Promise<unknown>;
  inject(options: Record<string, unknown>): Promise<{
    statusCode: number;
    json(): unknown;
  }>;
} | null = null;

try {
  const fileStorageDir = join(dataDir, "file-storage");
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = fileStorageDir;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";

  const [
    { buildApp },
    { getDB },
    { insertPersonaRows, selectPersonaRow, selectPersonaRows },
    { createCharactersStorage, flatPersonaRow },
    { resolveChatUserIdentity },
    { MariDbService },
    { PROFESSOR_MARI_APP_DATA_ACTIONS },
    { completePersonaRow, personaRowFromStored, personaWriteFromEncoded, storedPersonaFromRow },
  ] = await Promise.all([
    import("../../../packages/server/src/app.js"),
    import("../../../packages/server/src/db/connection.js"),
    import("../fixtures/persona-card-rows.js"),
    import("../../../packages/server/src/services/storage/characters.storage.js"),
    import("../../../packages/server/src/services/chat-user-identity.js"),
    import("../../../packages/server/src/services/mari-db/mari-db.service.js"),
    import("../../../packages/server/src/services/professor-mari/workspace-agent.service.js"),
    import("../../../packages/server/src/services/personas/persona-card-storage.js"),
  ]);

  app = await buildApp();
  await app.ready();
  const db = await getDB();

  async function requestJson(method: string, url: string, payload?: unknown) {
    const response = await app!.inject({
      method,
      url,
      ...(payload === undefined ? {} : { payload }),
    });
    assert.equal(response.statusCode, 200, `${method} ${url}`);
    return response.json() as Record<string, unknown>;
  }

  function assertDecodedPersona(value: Record<string, unknown>, expectedId?: string) {
    if (expectedId) assert.equal(value.id, expectedId);
    assert.equal(typeof value.isActive, "boolean");
    assert.equal(Array.isArray(value.tags), true);
    assert.equal(Array.isArray(value.savedStatusOptions), true);
    assert.equal(
      value.avatarCrop === null || (typeof value.avatarCrop === "object" && !Array.isArray(value.avatarCrop)),
      true,
    );
    assert.equal(
      value.personaStats == null || (typeof value.personaStats === "object" && !Array.isArray(value.personaStats)),
      true,
    );
    assert.equal(
      value.convoBehavior == null || (typeof value.convoBehavior === "object" && !Array.isArray(value.convoBehavior)),
      true,
    );
    // Image-prompt override: always projected as a real boolean + string, even
    // for rows written before the columns existed (#7053).
    assert.equal(typeof value.imageAppearanceEnabled, "boolean");
    assert.equal(typeof value.imageAppearance, "string");
    assert.equal(
      value.trackerCardColors !== null &&
        typeof value.trackerCardColors === "object" &&
        !Array.isArray(value.trackerCardColors),
      true,
    );
  }

  /** Exact valid decoded fixture values for the seeded "decoded-read-active" persona. */
  function assertExactActivePersona(value: Record<string, unknown>) {
    // Storage format 12 (#10015) keeps no active flag on the card; the active persona lives in settings.
    assert.equal(value.isActive, false);
    assert.deepEqual(value.avatarCrop, { srcX: 0.1, srcY: 0.2, srcWidth: 0.5, srcHeight: 0.5 });
    assert.deepEqual(value.trackerCardColors, { mode: "custom", nameColorOpacity: 42 });
    assert.deepEqual(value.personaStats, {
      enabled: true,
      bars: [{ name: "Energy", value: 4, max: 10, color: "#0c0" }],
    });
    assert.deepEqual(value.tags, ["decoded"]);
    assert.deepEqual(value.savedStatusOptions, ["Available"]);
    assert.deepEqual(value.convoBehavior, {
      instruction: "Stay in character.",
      insertionStrategy: "constant_after",
    });
  }

  const activeId = "decoded-read-active";
  const malformedId = "decoded-read-malformed";
  const timestamps = {
    createdAt: "2099-01-01T00:00:00.000Z",
    updatedAt: "2099-01-02T00:00:00.000Z",
  };
  await insertPersonaRows(
    db,
    [
      {
        id: activeId,
        name: "Active Persona",
        avatarCrop: JSON.stringify({ srcX: 0.1, srcY: 0.2, srcWidth: 0.5, srcHeight: 0.5 }),
        isActive: "true",
        trackerCardColors: JSON.stringify({ mode: "custom", nameColorOpacity: 42 }),
        personaStats: JSON.stringify({
          enabled: true,
          bars: [{ name: "Energy", value: 4, max: 10, color: "#0c0" }],
        }),
        tags: JSON.stringify(["decoded"]),
        savedStatusOptions: JSON.stringify(["Available"]),
        convoBehavior: JSON.stringify({ instruction: "Stay in character.", insertionStrategy: "constant_after" }),
        ...timestamps,
      },
      {
        id: malformedId,
        name: "Malformed Persona",
        avatarCrop: "{bad",
        isActive: "false",
        trackerCardColors: "{bad",
        personaStats: "{bad",
        tags: "{bad",
        savedStatusOptions: "{bad",
        convoBehavior: "{bad",
        ...timestamps,
      },
    ].map((row) => storedPersonaFromRow(completePersonaRow(row))),
  );

  const list = (await requestJson("GET", "/api/characters/personas/list")) as unknown as Array<Record<string, unknown>>;
  const listedActive = list.find((persona) => persona.id === activeId)!;
  assertDecodedPersona(listedActive, activeId);
  assertExactActivePersona(listedActive);
  const malformed = list.find((persona) => persona.id === malformedId)!;
  assertDecodedPersona(malformed, malformedId);
  assert.equal(malformed.avatarCrop, null);
  assert.deepEqual(malformed.tags, []);
  assert.deepEqual(malformed.trackerCardColors, { mode: "chat" });

  const page = await requestJson("GET", "/api/characters/personas/list?limit=100");
  const pageActive = (page.items as Array<Record<string, unknown>>).find((persona) => persona.id === activeId)!;
  assertDecodedPersona(pageActive, activeId);

  // ── Back-compat: rows inserted WITHOUT the image-override columns (#7053) ──
  // The fixtures above never set the image-override columns, so this models a
  // persona row written before those columns existed. `normalizeRow` fills a
  // missing key from the column's declared default, so such a row must READ as
  // disabled + empty rather than throwing or surfacing undefined.
  //
  // Do not assert key absence on a `db.select()` result: the select path returns
  // the normalized resident row, where the defaults have already been
  // materialized. The absence is a property of the stored shard JSON, and the
  // observable contract is the decoded value asserted below.
  assert.equal(listedActive.imageAppearanceEnabled, false, "a legacy row must read as disabled, not throw");
  assert.equal(listedActive.imageAppearance, "", "a legacy row must read as an empty override");
  assert.equal(malformed.imageAppearanceEnabled, false);
  assert.equal(malformed.imageAppearance, "");

  const detail = await requestJson("GET", `/api/characters/personas/${activeId}`);
  assertDecodedPersona(detail, activeId);

  const charactersStorage = createCharactersStorage(db);
  for (const mode of ["conversation", "roleplay", "game"]) {
    assert.equal(
      await resolveChatUserIdentity(charactersStorage, { mode, personaId: null }),
      null,
      `${mode} must remain anonymous despite a legacy active Persona`,
    );
    assert.equal(
      await resolveChatUserIdentity(charactersStorage, { mode, personaId: "missing-persona" }),
      null,
      `${mode} must not replace a missing explicit Persona with a legacy active Persona`,
    );
    assert.equal((await resolveChatUserIdentity(charactersStorage, { mode, personaId: activeId }))?.id, activeId);
    assert.equal((await resolveChatUserIdentity(charactersStorage, { mode, personaId: malformedId }))?.id, malformedId);
  }

  assert.equal(
    await requestJson("GET", "/api/characters/personas/active"),
    null,
    "The compatibility endpoint must not expose a global selection",
  );
  const beforeActivation = await selectPersonaRows(db);
  const activation = await app.inject({
    method: "PUT",
    url: `/api/characters/personas/${malformedId}/activate`,
    payload: {},
  });
  assert.equal(activation.statusCode, 410);
  assert.deepEqual(
    await selectPersonaRows(db),
    beforeActivation,
    "Retired activation must not change saved flags, timestamps, or Persona content",
  );
  assertExactActivePersona(await requestJson("GET", `/api/characters/personas/${activeId}`));

  const mari = new MariDbService(db);
  for (const result of [
    await mari.executeAction({ action: "persona.active" }),
    await mari.executeCli({ argv: ["personas", "active"] }),
  ]) {
    assert.equal(result.ok, true);
    assert.equal(result.output, null, "Legacy Mari active-persona reads must remain compatible and inert");
  }
  assert.equal((PROFESSOR_MARI_APP_DATA_ACTIONS as readonly string[]).includes("persona.active"), false);

  const chat = await requestJson("POST", "/api/chats", {
    name: "Explicit identity",
    mode: "conversation",
    personaId: activeId,
  });
  const sent = await requestJson("POST", `/api/chats/${chat.id}/messages`, { role: "user", content: "Saved identity" });
  const sentExtra = typeof sent.extra === "string" ? JSON.parse(sent.extra) : sent.extra;
  assert.equal(sentExtra.personaSnapshot.personaId, activeId);
  await requestJson("PATCH", `/api/chats/${chat.id}`, { personaId: null });
  const savedMessages = (await requestJson("GET", `/api/chats/${chat.id}/messages`)) as unknown as Array<
    Record<string, unknown>
  >;
  const saved = savedMessages.find((message) => message.id === sent.id)!;
  assert.deepEqual(
    typeof saved.extra === "string" ? JSON.parse(saved.extra) : saved.extra,
    sentExtra,
    "Clearing a chat identity must preserve previously captured user identity snapshots",
  );
  const anonymous = await requestJson("POST", `/api/chats/${chat.id}/messages`, {
    role: "user",
    content: "Anonymous now",
  });
  const anonymousExtra = typeof anonymous.extra === "string" ? JSON.parse(anonymous.extra) : anonymous.extra;
  assert.equal(anonymousExtra?.personaSnapshot, undefined);

  const created = await requestJson("POST", "/api/characters/personas", {
    name: "Serialized Writer",
    tags: JSON.stringify(["created"]),
  });
  assertDecodedPersona(created);
  assert.deepEqual(created.tags, ["created"]);

  const createdId = created.id as string;
  const updated = await requestJson("PATCH", `/api/characters/personas/${createdId}`, {
    tags: JSON.stringify(["updated"]),
  });
  assertDecodedPersona(updated, createdId);
  assert.deepEqual(updated.tags, ["updated"]);

  // ── Round-trip: the persona image-prompt override must actually persist (#7053) ──
  // This is the regression for the silent-data-loss bug: the editor sent both
  // keys but the persona column allowlist dropped them, so the override
  // vanished on save. Proven here through the real API + a fresh read.
  const overrideText = "1girl, silver hair, green eyes, oversized hoodie";
  const savedOverride = await requestJson("PATCH", `/api/characters/personas/${createdId}`, {
    imageAppearanceEnabled: true,
    imageAppearance: overrideText,
  });
  assertDecodedPersona(savedOverride, createdId);
  assert.equal(savedOverride.imageAppearanceEnabled, true);
  assert.equal(savedOverride.imageAppearance, overrideText);

  const rereadOverride = await requestJson("GET", `/api/characters/personas/${createdId}`);
  assert.equal(rereadOverride.imageAppearanceEnabled, true, "override must survive a save -> reopen cycle");
  assert.equal(rereadOverride.imageAppearance, overrideText);

  // The stored column is the text convention this table already uses.
  const storedOverrideStored = await selectPersonaRow(db, createdId);
  const storedOverrideRow = storedOverrideStored ? personaRowFromStored(storedOverrideStored) : undefined;
  assert.equal(storedOverrideRow?.imageAppearanceEnabled, "true");
  assert.equal(storedOverrideRow?.imageAppearance, overrideText);

  // Disabling must not erase the authored text (the user can toggle back on).
  const disabledOverride = await requestJson("PATCH", `/api/characters/personas/${createdId}`, {
    imageAppearanceEnabled: false,
  });
  assert.equal(disabledOverride.imageAppearanceEnabled, false);
  assert.equal(disabledOverride.imageAppearance, overrideText, "toggling off must keep the typed override");
  await requestJson("PATCH", `/api/characters/personas/${createdId}`, { imageAppearanceEnabled: true });

  // A create that sets both fields must persist them too (not just update).
  const createdWithOverride = await requestJson("POST", "/api/characters/personas", {
    name: "Override On Create",
    imageAppearanceEnabled: true,
    imageAppearance: "1boy, black coat",
  });
  assert.equal(createdWithOverride.imageAppearanceEnabled, true);
  assert.equal(createdWithOverride.imageAppearance, "1boy, black coat");
  assert.equal(
    (await requestJson("GET", `/api/characters/personas/${createdWithOverride.id}`)).imageAppearance,
    "1boy, black coat",
  );

  // resolveChatUserIdentity must keep the override SEPARATE from `appearance`.
  // `appearance` stays the authored text because narrator/roleplay prompt text
  // and `{{appearance}}` macros read it; the image path reads
  // `imageAppearanceOverride` instead. Collapsing them here would leak the
  // image-optimized tags into roleplay lore (#7053).
  const identityWithOverride = await resolveChatUserIdentity(charactersStorage, {
    mode: "conversation",
    personaId: createdWithOverride.id as string,
  });
  assert.equal(identityWithOverride?.imageAppearanceOverride, "1boy, black coat");
  assert.notEqual(
    identityWithOverride?.appearance,
    "1boy, black coat",
    "the image override must not replace the authored appearance on the identity",
  );

  const painted = await requestJson("PATCH", `/api/characters/personas/${createdId}/tracker-card-colors`, {
    paint: { mode: "custom", nameColor: "#c00" },
  });
  assertDecodedPersona(painted, createdId);
  assert.deepEqual(painted.trackerCardColors, { mode: "custom", nameColor: "#c00" });

  const duplicate = await requestJson("POST", `/api/characters/personas/${activeId}/duplicate`, {});
  assertDecodedPersona(duplicate);
  assert.equal(duplicate.isActive, false);

  const versions = (await requestJson("GET", `/api/characters/personas/${createdId}/versions`)) as unknown as Array<
    Record<string, unknown>
  >;
  const restorableVersion = versions.find((version) => !String(version.id).startsWith("current:"));
  assert.ok(restorableVersion, "updating a Persona must create a restorable version");
  const restored = await requestJson(
    "POST",
    `/api/characters/personas/${createdId}/versions/${encodeURIComponent(restorableVersion.id as string)}/restore`,
    {},
  );
  assertDecodedPersona(restored, createdId);
  const reset = await requestJson("POST", `/api/characters/personas/${createdId}/versions/reset`, {});
  assertDecodedPersona(reset, createdId);

  const onePixelPng =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const avatar = await requestJson("POST", `/api/characters/personas/${activeId}/avatar`, {
    avatar: onePixelPng,
  });
  assertDecodedPersona(avatar, activeId);
  assert.ok(avatar.avatarPath);
  const beforeRemoval = await requestJson("PATCH", `/api/characters/personas/${activeId}`, {
    avatarCrop: { srcX: 0.1, srcY: 0.2, srcWidth: 0.6, srcHeight: 0.6 },
  });
  const removed = await requestJson("DELETE", `/api/characters/personas/${activeId}/avatar`);
  assertDecodedPersona(removed, activeId);
  assert.equal(removed.avatarPath, null);
  assert.equal(removed.avatarCrop, null);
  assert.equal(removed.name, beforeRemoval.name);
  assert.equal(removed.description, beforeRemoval.description);
  const reloaded = await requestJson("GET", `/api/characters/personas/${activeId}`);
  assert.equal(reloaded.avatarPath, null);
  assert.equal(reloaded.avatarCrop, null);
  assert.equal((await requestJson("DELETE", `/api/characters/personas/${activeId}/avatar`)).avatarPath, null);
  const missingRemoval = await app.inject({ method: "DELETE", url: "/api/characters/personas/missing/avatar" });
  assert.equal(missingRemoval.statusCode, 404);
  const frozenPersona = await charactersStorage.createPersona(
    personaWriteFromEncoded({ name: "Frozen identity", description: "", versioningEnabled: "false" }),
  );
  assert.ok(frozenPersona);
  assert.equal(flatPersonaRow(frozenPersona).versioningEnabled, "false");
  const frozenAvatar = await requestJson("POST", `/api/characters/personas/${frozenPersona.id}/avatar`, {
    avatar: onePixelPng,
  });
  const frozenChat = await requestJson("POST", "/api/chats", {
    name: "Frozen persona avatar",
    mode: "conversation",
    characterIds: [],
  });
  const frozenMessage = await requestJson("POST", `/api/chats/${frozenChat.id}/messages`, {
    role: "user",
    content: "Keep my original identity",
    extra: {
      personaSnapshot: {
        personaId: frozenPersona.id,
        name: frozenPersona.data.name,
        avatarUrl: frozenAvatar.avatarPath,
      },
    },
  });
  const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
  const snapshotStorage = createChatsStorage(db);
  const savedSnapshot = await snapshotStorage.updateMessageExtra(String(frozenMessage.id), {
    personaSnapshot: {
      personaId: frozenPersona.id,
      name: frozenPersona.data.name,
      avatarUrl: String(frozenAvatar.avatarPath),
    },
  });
  assert.ok(savedSnapshot);
  const snapshotExtra = typeof savedSnapshot.extra === "string" ? JSON.parse(savedSnapshot.extra) : savedSnapshot.extra;
  assert.equal(snapshotExtra.personaSnapshot.avatarUrl, frozenAvatar.avatarPath);
  await requestJson("POST", `/api/characters/personas/${frozenPersona.id}/avatar`, {
    avatar:
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2ioAAAAASUVORK5CYII=",
  });
  assert.equal(
    (await app.inject({ method: "GET", url: String(frozenAvatar.avatarPath) })).statusCode,
    200,
    "replacing an unversioned persona avatar must preserve a frozen chat identity's file",
  );
  const frozenRemoval = await requestJson("DELETE", `/api/characters/personas/${frozenPersona.id}/avatar`);
  assert.equal(frozenRemoval.avatarPath, null);
  assert.equal(
    (await app.inject({ method: "GET", url: String(frozenAvatar.avatarPath) })).statusCode,
    200,
    "removing the current avatar must preserve a frozen chat identity's file",
  );

  // Force the real reassignment route to fail AFTER its last old avatar reference
  // has been overwritten. The manual rollback still needs that old file.
  const { unlinkAvatarFilesIfUnreferenced } =
    await import("../../../packages/server/src/services/image/avatar-file-lifecycle.js");
  const { messageSwipes: swipeTable } = await import("../../../packages/server/src/db/schema/index.js");
  await requestJson("PATCH", `/api/chats/${frozenChat.id}`, { personaId: activeId });
  let releaseSnapshot!: () => void;
  const snapshotGate = new Promise<void>((resolve) => {
    releaseSnapshot = resolve;
  });
  let signalSnapshotWritten!: () => void;
  const snapshotWritten = new Promise<void>((resolve) => {
    signalSnapshotWritten = resolve;
  });
  const update = db.update;
  let intercepted = false;
  db.update = ((table: Parameters<typeof update>[0]) => {
    const builder = update(table);
    if (table !== swipeTable) return builder;
    return {
      set: (patch: Record<string, unknown>) => {
        const writer = builder.set(patch);
        const extra = typeof patch.extra === "string" ? JSON.parse(patch.extra) : null;
        if (intercepted || extra?.personaSnapshot?.personaId !== activeId) return writer;
        return {
          ...writer,
          where: async (condition: Parameters<typeof writer.where>[0]) => {
            await writer.where(condition);
            intercepted = true;
            signalSnapshotWritten();
            await snapshotGate;
            throw new Error("Injected failure after replacing the last frozen identity reference");
          },
        };
      },
    };
  }) as typeof update;
  const reassignment = Promise.resolve(
    app.inject({
      method: "POST",
      url: `/api/chats/${frozenChat.id}/messages/reassign-persona`,
      payload: { scope: "all" },
    }),
  );
  try {
    await Promise.race([
      snapshotWritten,
      reassignment.then(() => assert.fail("reassignment ended before snapshot write")),
    ]);
  } finally {
    db.update = update;
  }
  let cleanupSettled = false;
  const pendingCleanup = unlinkAvatarFilesIfUnreferenced({ db, avatarPaths: [String(frozenAvatar.avatarPath)] }).then(
    (count) => {
      cleanupSettled = true;
      return count;
    },
  );
  await new Promise<void>((resolve) => setImmediate(resolve));
  const cleanupWaited = !cleanupSettled;
  releaseSnapshot();
  assert.equal((await reassignment).statusCode, 500, "the injected route failure must trigger snapshot rollback");
  assert.equal(await pendingCleanup, 0, "cleanup must preserve the old avatar restored by rollback");
  assert.equal(cleanupWaited, true, "cleanup must wait until reassignment rollback has finished");
  assert.equal(
    (await app.inject({ method: "GET", url: String(frozenAvatar.avatarPath) })).statusCode,
    200,
    "a rolled-back real route must still display its frozen avatar",
  );
} finally {
  await app?.close();
  for (const [key, previous] of [
    ["DATA_DIR", previousDataDir],
    ["FILE_STORAGE_DIR", previousFileStorageDir],
  ] as const) {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  }
  rmSync(dataDir, { recursive: true, force: true });
}

console.info("Persona API decoded-read regression passed.");
