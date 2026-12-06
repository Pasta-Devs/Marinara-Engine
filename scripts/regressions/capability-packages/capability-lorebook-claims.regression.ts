/**
 * Capability API 1.849: a package that injects some lorebooks itself claims them for a chat, and the Engine's scan
 * skips them however they are attached (global here), the World Maps `current_location` entries included. Claims
 * only apply when the caller passes the chat id, die with the package's registration, and a broken or async
 * resolver claims nothing.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "marinara-lorebook-claims-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
const { toLorebookScanSnapshot, withRestoredLorebookSnapshot } =
  await import("../../../packages/server/src/routes/generate/lorebook-scan-snapshot.js");
const { processLorebooks, rescanLorebooks, scopeLorebookScanResultToCharacter, withRestoredLorebookEntries } =
  await import("../../../packages/server/src/services/lorebook/index.js");
const { scopeLorebookPromptMessagesForCharacter } =
  await import("../../../packages/server/src/services/generation/prompt-message-scope.js");
const { LIMITS } = await import("../../../packages/shared/src/index.js");
const { resolveLorebookScopeExclusions } =
  await import("../../../packages/server/src/services/lorebook/game-lorebook-scope.js");
const { registerCapabilityLorebookClaims, collectCapabilityLorebookClaims } =
  await import("../../../packages/server/src/services/capability-packages/capability-lorebook-claims.service.js");
const { registerCapabilityPromptContext } =
  await import("../../../packages/server/src/services/capability-packages/capability-prompt-context.service.js");
const { capabilityPromptLocation, claimedLorebookFallback, injectCapabilityContexts } =
  await import("../../../packages/server/src/services/generation/capability-prompt-runtime.js");

const db = await getDB();
try {
  const lorebooks = createLorebooksStorage(db);
  const create = (name: string) =>
    lorebooks.create({ name, isGlobal: true } as Parameters<typeof lorebooks.create>[0]) as Promise<{ id: string }>;
  const managed = await create("Fae Courts");
  const plain = await create("Weather");
  const entry = (lorebookId: string, name: string, keys: string[]) =>
    lorebooks.createEntry({ lorebookId, name, keys, content: `${name} lore.` } as Parameters<
      typeof lorebooks.createEntry
    >[0]) as Promise<{ id: string }>;
  const court = await entry(managed.id, "Unseelie Court", ["court"]);
  const hall = await entry(managed.id, "Moonlit Hall", []);
  const rain = await entry(plain.id, "Rain", ["court"]);

  const scan = (chatId: string | undefined) => {
    const exclusions = resolveLorebookScopeExclusions("roleplay", {}, { chatId });
    return processLorebooks(db, [{ role: "user", content: "We reach the court." }], null, {
      chatId,
      characterIds: [],
      activeLorebookIds: [],
      // World Maps' current location injects this entry through the same scan.
      forcedEntryIds: [hall.id],
      ...exclusions,
    });
  };

  const before = await scan("chat-1");
  assert.deepEqual(before.activatedEntryIds.sort(), [court.id, hall.id, rain.id].sort(), "nothing claimed yet");

  const seen: unknown[] = [];
  const release = registerCapabilityLorebookClaims(
    "lorebook-manager",
    (request) => {
      seen.push(request);
      return request.chatId === "chat-1" ? [managed.id, ` ${managed.id} `, "", 7 as never] : null;
    },
    "Lorebook Manager",
  );
  const brokenRelease = registerCapabilityLorebookClaims("broken", () => {
    throw new Error("boom");
  });
  const asyncRelease = registerCapabilityLorebookClaims("async", (() =>
    Promise.resolve([plain.id])) as unknown as Parameters<typeof registerCapabilityLorebookClaims>[1]);
  // A rejected promise must be swallowed, not left as an unhandled rejection that crashes the server.
  const rejectingRelease = registerCapabilityLorebookClaims("rejecting", (() =>
    Promise.reject(new Error("late boom"))) as unknown as Parameters<typeof registerCapabilityLorebookClaims>[1]);

  assert.deepEqual(collectCapabilityLorebookClaims({ chatId: "chat-1", chatMode: "roleplay", chatMeta: {} }), {
    lorebookIds: [managed.id],
    byPackage: [{ packageId: "lorebook-manager", packageName: "Lorebook Manager", lorebookIds: [managed.id] }],
  });
  assert.deepEqual(seen.at(-1), { chatId: "chat-1", chatMode: "roleplay", chatMeta: {} });

  const claimed = await scan("chat-1");
  assert.deepEqual(claimed.activatedEntryIds, [rain.id], "claimed book skipped, current_location entry included");

  const otherChat = await scan("chat-2");
  assert.deepEqual(otherChat.activatedEntryIds.sort(), [court.id, hall.id, rain.id].sort(), "claims are per chat");

  assert.deepEqual(
    resolveLorebookScopeExclusions("roleplay", { excludedLorebookIds: ["user-off"] }).excludedLorebookIds,
    ["user-off"],
    "without a chat id (membership checks, includes) claims don't apply",
  );
  assert.deepEqual(
    resolveLorebookScopeExclusions("roleplay", { excludedLorebookIds: ["user-off"] }, { chatId: "chat-1" })
      .excludedLorebookIds,
    ["user-off", managed.id],
    "claims add to the user's own exclusions",
  );

  release();
  brokenRelease();
  asyncRelease();
  rejectingRelease();
  const released = await scan("chat-1");
  assert.deepEqual(released.activatedEntryIds.sort(), [court.id, hall.id, rain.id].sort(), "released with the package");

  // Releasing a stale registration must not remove a newer one for the same package.
  const first = registerCapabilityLorebookClaims("lorebook-manager", () => [managed.id]);
  registerCapabilityLorebookClaims("lorebook-manager", () => [plain.id]);
  first();
  assert.deepEqual(
    collectCapabilityLorebookClaims({ chatId: "chat-1", chatMode: "roleplay", chatMeta: {} }).lorebookIds,
    [plain.id],
  );

  // Fallback: a claiming package whose contributor fails gets its claimed books re-scanned, so no lore is lost.
  // It re-runs the turn's own scan (same messages, current-location entries, ...), restricted to the claimed books,
  // and takes its claims from the exclusions that scan ran with.
  const releaseClaim = registerCapabilityLorebookClaims("lorebook-manager", () => [managed.id]);
  const turnExclusions = resolveLorebookScopeExclusions("roleplay", {}, { chatId: "chat-1" });
  assert.deepEqual(turnExclusions.claims, [{ packageId: "lorebook-manager", lorebookIds: [managed.id] }]);
  assert.deepEqual(turnExclusions.unclaimedExcludedLorebookIds, []);
  const courtMessages = [{ role: "user" as const, content: "We reach the court." }];
  const turnScan = await processLorebooks(db, courtMessages, null, {
    chatId: "chat-1",
    characterIds: [],
    activeLorebookIds: [],
    forcedEntryIds: [hall.id, rain.id],
    ...turnExclusions,
  });
  assert.ok(!turnScan.activatedEntryIds.includes(court.id), "the turn's scan skipped the claimed book");
  assert.equal(claimedLorebookFallback(null, turnExclusions), undefined, "no scan ran: nothing to put back");
  assert.equal(
    claimedLorebookFallback(turnScan, resolveLorebookScopeExclusions("roleplay", {})),
    undefined,
    "nothing claimed: nothing to put back",
  );
  const userOff = claimedLorebookFallback(
    turnScan,
    resolveLorebookScopeExclusions("roleplay", { excludedLorebookIds: [managed.id] }, { chatId: "chat-1" }),
  )!;
  assert.deepEqual((await userOff.rescan([managed.id]))?.activatedEntryIds, [], "the user's own exclusion still wins");
  const restoredScan = await claimedLorebookFallback(turnScan, turnExclusions)!.rescan([managed.id]);
  assert.deepEqual(
    restoredScan?.activatedEntryIds.sort(),
    [court.id, hall.id].sort(),
    "only the claimed books, current-location entries included",
  );

  // Fallback scans share the turn's token budget. A spent one restores nothing: passed on as 0 it would mean none.
  assert.equal(
    await rescanLorebooks(turnScan, {
      onlyLorebookIds: [managed.id],
      excludedLorebookIds: [],
      usedTokens: LIMITS.DEFAULT_LOREBOOK_TOKEN_BUDGET,
    }),
    null,
  );
  const unlimitedScan = await processLorebooks(db, courtMessages, null, {
    chatId: "chat-1",
    characterIds: [],
    activeLorebookIds: [],
    tokenBudget: 0,
    ...turnExclusions,
  });
  assert.ok(
    (
      await rescanLorebooks(unlimitedScan, {
        onlyLorebookIds: [managed.id],
        excludedLorebookIds: [],
        usedTokens: 1_000_000,
      })
    )?.activatedEntryIds.includes(court.id),
    "a chat without a ceiling keeps none",
  );

  const request = { chatId: "chat-1", chatMeta: {}, mode: "roleplay", wrapFormat: "xml" as const };
  const systemPrompt = () => [{ role: "system" as const, content: "System." }];
  const rescannedIds: string[][] = [];
  // A fresh fallback per turn (each tracks its own budget), counting what it re-scans.
  const fallbackFor = (
    scan = turnScan,
    exclusions = resolveLorebookScopeExclusions("roleplay", {}, { chatId: "chat-1" }),
  ) => {
    const inner = claimedLorebookFallback(scan, exclusions)!;
    return {
      claims: inner.claims,
      rescan: (ids: string[]) => {
        rescannedIds.push(ids);
        return inner.rescan(ids);
      },
    };
  };
  const turn = async (fallback = fallbackFor()) => {
    rescannedIds.length = 0;
    const messages = systemPrompt();
    const result = await injectCapabilityContexts(messages, request, db, new Map(), { claimedLorebooks: fallback });
    return { text: messages[0]!.content, result };
  };

  const releaseBroken = registerCapabilityPromptContext("lorebook-manager", () => {
    throw new Error("retrieval crashed");
  });
  const broken = await turn();
  assert.deepEqual(rescannedIds, [[managed.id]]);
  assert.match(broken.text, /Unseelie Court lore./, "the failed package's lore is put back");
  assert.deepEqual(
    broken.result.restoredLorebookScans.flatMap((scan) => scan.activatedEntryIds).sort(),
    [court.id, hall.id].sort(),
    "and handed back as entries, for what reads the turn's scan later",
  );
  // The snapshot agents read and the chat saves includes them too.
  assert.ok(
    withRestoredLorebookSnapshot(
      toLorebookScanSnapshot(turnScan),
      broken.result.restoredLorebookScans,
    ).activatedEntries.some((entry) => entry.id === court.id),
  );

  // A second failed package claiming the same book: the book comes back once.
  const releaseSecondClaim = registerCapabilityLorebookClaims("second-claimer", () => [managed.id]);
  const releaseSecondBroken = registerCapabilityPromptContext("second-claimer", () => {
    throw new Error("also crashed");
  });
  const twice = await turn();
  assert.deepEqual(rescannedIds, [[managed.id]]);
  assert.equal(twice.text.match(/Unseelie Court lore./g)?.length, 1);
  releaseSecondBroken();

  // One claimant delivered the book, the other failed: the delivered book is not put back on top of it.
  const releaseSecondWorking = registerCapabilityPromptContext("second-claimer", () => "Second picks.");
  const shared = await turn();
  assert.deepEqual(rescannedIds, [], "a book a working claimant handles is not re-scanned");
  assert.doesNotMatch(shared.text, /Unseelie Court lore/);
  assert.match(shared.text, /Second picks./);
  releaseSecondWorking();
  releaseSecondClaim();
  releaseBroken();

  // A contributor released while an earlier one runs (package disabled mid-turn) is not called, and its books come back.
  let calledAfterRelease = false;
  let releaseLate = () => {};
  const releaseEarly = registerCapabilityPromptContext("early", () => {
    releaseLate();
    return null;
  });
  releaseLate = registerCapabilityPromptContext("lorebook-manager", () => {
    calledAfterRelease = true;
    return "Compendium picks.";
  });
  const midTurn = await turn();
  assert.equal(calledAfterRelease, false, "a released contributor is not invoked");
  assert.match(midTurn.text, /Unseelie Court lore./, "its claimed books are put back");
  releaseEarly();
  // A claim with no contributor at all: nobody injects the book, so it comes back.
  assert.match((await turn()).text, /Unseelie Court lore./);

  // A contribution whose text getter throws fails the package: it is not completed, so its books come back.
  const releaseThrowingGetter = registerCapabilityPromptContext("lorebook-manager", () => ({
    get text(): string {
      throw new Error("bad getter");
    },
  }));
  const gotten = await turn();
  assert.deepEqual(gotten.result.completedPackageIds, []);
  assert.match(gotten.text, /Unseelie Court lore./);
  releaseThrowingGetter();

  // A contributor released during its own call: not completed, its late text dropped, its books come back.
  let releaseSelf = () => {};
  releaseSelf = registerCapabilityPromptContext("lorebook-manager", () => {
    releaseSelf();
    return "Late picks.";
  });
  const late = await turn();
  assert.deepEqual(late.result.completedPackageIds, []);
  assert.doesNotMatch(late.text, /Late picks/);
  assert.match(late.text, /Unseelie Court lore./);

  // Restored outlet text goes in with the fallback, so that outlet's images are eligible; another outlet's are not.
  const outletScan = {
    ...turnScan!,
    worldInfoBefore: "",
    worldInfoAfter: "",
    depthEntries: [],
    outlets: { map: "Map lore." },
    imageEntries: [
      {
        id: "pin",
        name: "Pin",
        content: "",
        position: 7,
        outletName: "map",
        images: [{ path: "pin.png", caption: "Pin" }],
      },
      {
        id: "elsewhere",
        name: "Elsewhere",
        content: "",
        position: 7,
        outletName: "other",
        images: [{ path: "x.png", caption: "X" }],
      },
    ],
  };
  const outlet = await turn({ ...fallbackFor(), rescan: async () => outletScan });
  const outletImages = outlet.result.restoredLorebookScans.flatMap((scan) => scan.imageEntries ?? []);
  assert.equal(outletImages.find((entry) => entry.id === "pin")?.outletUsed, true);
  assert.notEqual(outletImages.find((entry) => entry.id === "elsewhere")?.outletUsed, true);

  // A rescan that finds only image entries adds no text, but its images still come back with the turn's scan.
  const imageOnlyScan = {
    ...turnScan!,
    worldInfoBefore: "",
    worldInfoAfter: "",
    depthEntries: [],
    outlets: {},
    imageEntries: [{ id: "map", name: "Map", content: "", position: 0, images: [{ path: "map.png", caption: "Map" }] }],
  };
  const pictures = await turn({ ...fallbackFor(), rescan: async () => imageOnlyScan });
  assert.doesNotMatch(pictures.text, /Unseelie Court lore/);
  assert.deepEqual(
    pictures.result.restoredLorebookScans.flatMap((scan) => scan.imageEntries ?? []).map((entry) => entry.id),
    ["map"],
  );

  const releaseWorking = registerCapabilityPromptContext("lorebook-manager", () => "Compendium picks.");
  const working = await turn();
  assert.deepEqual(rescannedIds, [], "no rescan when the package delivered");
  assert.doesNotMatch(working.text, /Unseelie Court lore/);
  assert.match(working.text, /Compendium picks./);
  releaseWorking();

  // Restored lore is the turn's own: an Individual group turn for B drops an entry limited to A.
  const secret = (await lorebooks.createEntry({
    lorebookId: managed.id,
    name: "Seelie Secret",
    keys: ["court"],
    content: "Seelie Secret lore.",
    characterFilterMode: "include",
    characterFilterIds: ["char-a"],
  } as Parameters<typeof lorebooks.createEntry>[0])) as { id: string };
  const castScan = await processLorebooks(db, courtMessages, null, {
    chatId: "chat-1",
    characterIds: ["char-a", "char-b"],
    activeLorebookIds: [],
    ...turnExclusions,
  });
  const releaseCastBroken = registerCapabilityPromptContext("lorebook-manager", () => {
    throw new Error("retrieval crashed");
  });
  const cast = await turn(fallbackFor(castScan, turnExclusions));
  releaseCastBroken();
  assert.match(cast.text, /Seelie Secret lore./, "the whole cast's turn has it");
  const castTurn = withRestoredLorebookEntries(castScan, cast.result.restoredLorebookScans)!;
  assert.ok(castTurn.activatedEntryIds.includes(secret.id));
  assert.ok((await scopeLorebookScanResultToCharacter(db, castTurn, "char-a")).activatedEntryIds.includes(secret.id));
  const forB = await scopeLorebookScanResultToCharacter(db, castTurn, "char-b");
  assert.ok(!forB.activatedEntryIds.includes(secret.id));
  const bText = scopeLorebookPromptMessagesForCharacter([{ role: "system", content: cast.text }], castTurn, forB)[0]!
    .content;
  assert.doesNotMatch(bText, /Seelie Secret lore/, "B's turn drops the A-only entry");
  assert.match(bText, /Unseelie Court lore./, "and keeps the rest of the restored lore");

  // 1.849: a contributor sees which message a swipe replaces, and where the chat is on its World Maps map.
  const projection = {
    kind: "owner" as const,
    chatId: "chat-claims",
    ownerMode: "roleplay" as const,
    definitionRevision: 1,
    currentLocationId: "loc-hall",
    breadcrumb: [
      { id: "loc-faerie", name: "Faerie" },
      { id: "loc-hall", name: "Moon Hall" },
    ],
    description: "",
    modelMemory: null,
    referenceImageId: null,
    useReferenceImage: false,
    lorebookEntryIds: ["entry-hall"],
    destinations: [],
    omittedDestinationCount: 0,
  };
  assert.equal(capabilityPromptLocation(null, "roleplay"), null);
  assert.equal(capabilityPromptLocation(projection, "game"), null, "a map from another mode is not this chat's place");
  const location = capabilityPromptLocation(projection, "roleplay");
  assert.deepEqual(location, { locationId: "loc-hall", path: "Faerie > Moon Hall", lorebookEntryIds: ["entry-hall"] });
  const seenRequests: Array<{ regenerateMessageId?: string | null; currentLocation?: unknown }> = [];
  const releaseSeeing = registerCapabilityPromptContext("lorebook-manager", (contextRequest) => {
    seenRequests.push(contextRequest);
    return null;
  });
  await injectCapabilityContexts(
    systemPrompt(),
    { ...request, regenerateMessageId: "msg-7", currentLocation: location },
    db,
    new Map(),
  );
  assert.equal(seenRequests[0]?.regenerateMessageId, "msg-7");
  assert.deepEqual(seenRequests[0]?.currentLocation, location);
  releaseSeeing();
  releaseClaim();

  // Let a swallowed rejection settle before the process could report it as unhandled.
  await new Promise((resolve) => setTimeout(resolve, 20));
  console.log("capability-lorebook-claims regression passed");
} finally {
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
