// Convo schedules are owned by the character card, not by each chat. A chat's
// `metadata.characterSchedules` is only a resolved cache. This regression pins
// the two behaviors that move depends on:
//   1. a legacy chat-only schedule is hoisted onto the character card, and
//   2. a schedule saved on the character resolves into every chat that has it.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { WeekSchedule } from "../../../packages/shared/src/utils/conversation-presence.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-character-schedule-ownership-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Monday of the current week, so `scheduleNeedsRefresh` treats it as fresh. */
function currentWeekStart(): string {
  const now = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  monday.setHours(0, 0, 0, 0);
  return monday.toISOString();
}

function makeSchedule(activity: string): WeekSchedule {
  return {
    weekStart: currentWeekStart(),
    days: Object.fromEntries(DAYS.map((day) => [day, [{ time: "09:00-17:00", activity, status: "dnd" as const }]])),
    inactivityThresholdMinutes: 90,
    talkativeness: 70,
  };
}

let app: { close(): Promise<void> } | null = null;

try {
  const { buildApp } = await import("../../../packages/server/src/app.js");
  const { getDB } = await import("../../../packages/server/src/db/connection.js");
  const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
  const { createCharactersStorage } =
    await import("../../../packages/server/src/services/storage/characters.storage.js");

  app = await buildApp();
  const db = await getDB();
  const chats = createChatsStorage(db);
  const chars = createCharactersStorage(db);

  const character = await chars.create({ name: "Il Dottore", description: "", personality: "" } as never);
  assert.ok(character, "character was created");
  const characterId = character!.id;

  const readCardSchedule = async (): Promise<WeekSchedule | undefined> => {
    const row = await chars.getById(characterId);
    const data = JSON.parse(row!.data as string) as { extensions?: { conversationSchedule?: WeekSchedule } };
    return data.extensions?.conversationSchedule;
  };

  // ── 1. Legacy hoist: schedule lives only in a chat's metadata ──
  const legacy = makeSchedule("Legacy research");
  const legacyChat = await chats.create({
    name: "Legacy chat",
    mode: "conversation",
    characterIds: [characterId],
  } as never);
  await chats.patchMetadata(legacyChat!.id, {
    conversationSchedulesEnabled: true,
    characterSchedules: { [characterId]: legacy },
  });
  assert.equal(await readCardSchedule(), undefined, "card starts with no schedule");

  const legacyResolved = (await chats.resolveConversationPresenceState(legacyChat!.id)).schedules;
  assert.deepEqual(legacyResolved[characterId], legacy, "legacy chat keeps its schedule");
  assert.deepEqual(await readCardSchedule(), legacy, "legacy schedule is hoisted onto the card");

  // ── 2. The card is the source of truth for every other chat ──
  const shared = makeSchedule("Shared lab work");
  const row = await chars.getById(characterId);
  const cardData = JSON.parse(row!.data as string) as { extensions?: Record<string, unknown> };
  await chars.update(
    characterId,
    { extensions: { ...(cardData.extensions ?? {}), conversationSchedule: shared } } as never,
    undefined,
    { skipVersionSnapshot: true },
  );

  const otherChat = await chats.create({
    name: "Other chat",
    mode: "conversation",
    characterIds: [characterId],
  } as never);
  const otherResolved = (await chats.resolveConversationPresenceState(otherChat!.id)).schedules;
  assert.deepEqual(otherResolved[characterId], shared, "a new chat resolves the card's schedule");

  const legacyRefreshed = (await chats.resolveConversationPresenceState(legacyChat!.id)).schedules;
  assert.deepEqual(legacyRefreshed[characterId], shared, "the existing chat picks up the card's newer schedule");

  // ── 3. The per-chat kill switch is scoped to that chat ──
  await chats.patchMetadata(otherChat!.id, { conversationSchedulesEnabled: false, characterSchedules: {} });
  assert.deepEqual(
    (await chats.resolveConversationPresenceState(otherChat!.id)).schedules,
    {},
    "disabled chat resolves nothing",
  );
  assert.deepEqual(await readCardSchedule(), shared, "disabling one chat leaves the card intact");
  assert.deepEqual(
    (await chats.resolveConversationPresenceState(legacyChat!.id)).schedules[characterId],
    shared,
    "the other chat still resolves the schedule",
  );

  // ── 4. Adding a scheduled character reuses its routine unless explicitly disabled. ──
  const optOutChat = await chats.create({
    name: "Never used schedules",
    mode: "conversation",
    characterIds: [],
  } as never);
  await chats.update(optOutChat!.id, { characterIds: [characterId] } as never);
  assert.deepEqual(
    (await chats.resolveConversationPresenceState(optOutChat!.id)).schedules,
    { [characterId]: shared },
    "adding a scheduled character inherits the existing character routine",
  );

  // ── 5. Presence in a chat with schedules off is always-online and never
  //       falls through to the character's global schedule-derived status ──
  const { parseClock, resolveLiveConversationStatus, statusDotClass, statusLabelKey } =
    await import("../../../packages/client/src/lib/conversation-presence-status.js");
  assert.deepEqual(
    resolveLiveConversationStatus(
      { conversationSchedulesEnabled: false, characterSchedules: {} },
      characterId,
      new Date(),
    ),
    { status: "online", activity: "" },
    "a disabled chat reports online rather than deferring to the card",
  );
  // The presence dot and name and the schedule times that the presence card, the schedule list and About Me share.
  assert.deepEqual(["online", "idle", "dnd", "offline", undefined, null].map(statusDotClass), [
    "bg-[var(--mari-status-online)]",
    "bg-[var(--mari-status-idle)]",
    "bg-[var(--mari-status-dnd)]",
    "bg-[var(--mari-status-offline)]",
    "bg-[var(--mari-status-online)]",
    "bg-[var(--mari-status-online)]",
  ]);
  assert.deepEqual(["online", "idle", "dnd", "offline", undefined, null].map(statusLabelKey), [
    "chat.presence.status.online",
    "chat.presence.status.away",
    "chat.presence.status.busy",
    "chat.presence.status.offline",
    "chat.presence.status.online",
    "chat.presence.status.online",
  ]);
  assert.deepEqual(
    ["9:30", " 07:05 ", "0:00", "24:00", "24:30", "25:00", "9:60", "930", "", undefined].map(parseClock),
    [570, 425, 0, 1440, null, null, null, null, null, null],
  );

  // ── 6. A manual presence override belongs to the character too ──
  const cardWithOverride = await chars.getById(characterId);
  const overrideExtensions = (JSON.parse(cardWithOverride!.data as string) as { extensions?: Record<string, unknown> })
    .extensions;
  const beforeVersion = (JSON.parse(cardWithOverride!.data as string) as { character_version: string })
    .character_version;
  await chars.update(
    characterId,
    {
      extensions: {
        ...(overrideExtensions ?? {}),
        conversationStatusOverride: { status: "dnd", activity: "heads down", createdAt: new Date().toISOString() },
      },
    } as never,
    undefined,
    { skipVersionSnapshot: true },
  );

  const legacyPresence = await chats.resolveConversationPresenceState(legacyChat!.id);
  assert.equal(legacyPresence.statusOverrides[characterId]?.status, "dnd", "the override reaches one chat");
  const otherPresence = await chats.resolveConversationPresenceState(otherChat!.id);
  assert.equal(
    otherPresence.statusOverrides[characterId]?.status,
    "dnd",
    "the override reaches a chat with schedules switched off",
  );

  // ── 7. Schedule and presence are runtime state, so they never bump the card
  //       version or snapshot a revision ──
  const bumped = await chars.getById(characterId);
  assert.equal(
    (JSON.parse(bumped!.data as string) as { character_version: string }).character_version,
    beforeVersion,
    "a presence write leaves the card version alone",
  );
  const withSchedule = JSON.parse(bumped!.data as string) as { extensions: Record<string, unknown> };
  await chars.update(characterId, {
    extensions: { ...withSchedule.extensions, conversationSchedule: makeSchedule("Rewritten") },
  } as never);
  const afterScheduleEdit = await chars.getById(characterId);
  assert.equal(
    (JSON.parse(afterScheduleEdit!.data as string) as { character_version: string }).character_version,
    beforeVersion,
    "editing only the schedule does not bump the card version",
  );
  await chars.update(characterId, { description: "Autosaved description" } as never);
  const afterAutosave = await chars.getById(characterId);
  assert.equal(
    (JSON.parse(afterAutosave!.data as string) as { character_version: string }).character_version,
    beforeVersion,
    "an edit without a deliberate Save keeps the card version",
  );
  await chars.update(characterId, { description: "Versioned description" } as never, undefined, { bumpVersion: true });
  const afterContentEdit = await chars.getById(characterId);
  assert.notEqual(
    (JSON.parse(afterContentEdit!.data as string) as { character_version: string }).character_version,
    beforeVersion,
    "a deliberate Save bumps the card version",
  );

  // ── 8. Last week's schedule survives. Dropping it on read blanked the panel
  //       and hid the staleness from `needsRefresh`, so it never regenerated ──
  const staleSchedule = makeSchedule("Last week's rounds");
  const lastMonday = new Date(currentWeekStart());
  lastMonday.setDate(lastMonday.getDate() - 7);
  staleSchedule.weekStart = lastMonday.toISOString();
  const staleCard = JSON.parse((await chars.getById(characterId))!.data as string) as {
    extensions: Record<string, unknown>;
  };
  await chars.update(
    characterId,
    { extensions: { ...staleCard.extensions, conversationSchedule: staleSchedule } } as never,
    undefined,
    { skipVersionSnapshot: true },
  );
  assert.deepEqual(
    (await chats.resolveConversationPresenceState(legacyChat!.id)).schedules[characterId],
    staleSchedule,
    "a schedule from last week still resolves instead of being cleared",
  );

  // ── 9. The schedule is stored whole: a dropped linkStamps key stays dropped, and null clears it ──
  const saveSchedule = async (schedule: WeekSchedule | null) => {
    const current = JSON.parse((await chars.getById(characterId))!.data as string) as {
      extensions: Record<string, unknown>;
    };
    await chars.update(
      characterId,
      { extensions: { ...current.extensions, conversationSchedule: schedule } } as never,
      undefined,
      { skipVersionSnapshot: true },
    );
  };
  await saveSchedule({ ...makeSchedule("Stamped"), linkStamps: { a: "x", b: "y" } });
  assert.deepEqual((await readCardSchedule())?.linkStamps, { a: "x", b: "y" }, "link stamps are stored");
  await saveSchedule({ ...makeSchedule("Stamped"), linkStamps: { a: "x" } });
  assert.deepEqual((await readCardSchedule())?.linkStamps, { a: "x" }, "a removed link stamp does not come back");
  await saveSchedule(null);
  assert.equal(await readCardSchedule(), undefined, "null removes the schedule");

  // ── 10. Copies and imports start without the source's shared plans and link stamps ──
  const planned: WeekSchedule = {
    ...makeSchedule("Planned"),
    linkStamps: { partner: "x" },
    sharedPlans: [{ days: ["Monday"], time: "07:00-08:00", activity: "training", memberIds: ["a", "b"] }],
  };
  const persona = await chars.createPersona({
    persona: { name: "Planner" },
    data: { extensions: { conversationSchedule: planned } },
  } as never);
  assert.deepEqual(persona?.data.extensions?.conversationSchedule?.linkStamps, { partner: "x" }, "source keeps stamps");
  const personaCopy = await chars.duplicatePersona(persona!.id);
  const copiedSchedule = personaCopy?.data.extensions?.conversationSchedule as WeekSchedule | undefined;
  assert.ok(copiedSchedule, "the persona copy keeps the schedule");
  assert.equal(copiedSchedule.linkStamps, undefined, "the persona copy drops link stamps");
  assert.equal(copiedSchedule.sharedPlans, undefined, "the persona copy drops shared plans");
  assert.ok(
    (await chars.getPersona(persona!.id))?.data.extensions?.conversationSchedule?.sharedPlans,
    "the persona source is unchanged",
  );

  const { importSTCharacter } = await import("../../../packages/server/src/services/import/st-character.importer.js");
  const imported = await importSTCharacter(
    { name: "Imported Planner", extensions: { conversationSchedule: planned } },
    db,
  );
  assert.ok(imported.success && imported.characterId, "the card imported");
  const importedRow = JSON.parse((await chars.getById(imported.characterId!))!.data as string) as {
    extensions?: { conversationSchedule?: WeekSchedule };
  };
  assert.ok(importedRow.extensions?.conversationSchedule, "the imported card keeps its schedule");
  assert.equal(importedRow.extensions?.conversationSchedule?.linkStamps, undefined, "an import drops link stamps");
  assert.equal(importedRow.extensions?.conversationSchedule?.sharedPlans, undefined, "an import drops shared plans");

  console.log("character-schedule-ownership regression passed");
} finally {
  await app?.close();
  rmSync(dataDir, { recursive: true, force: true });
}
