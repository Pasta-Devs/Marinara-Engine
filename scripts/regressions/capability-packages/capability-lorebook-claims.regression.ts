/**
 * Capability API 1.849: a package that injects some lorebooks itself claims them for a chat, and the Engine's scan
 * skips them however they are attached (global here), the World Maps `current_location` entries included. Claims
 * only apply when the caller passes the chat id, die with the package's registration, and a broken or async
 * resolver claims nothing.
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
  CapabilityLorebookProviderFn,
  CapabilityLorebookContributionEntry,
  CapabilityLorebookProviderRequest,
} from "../../../packages/shared/src/types/capability-runtime.js";
import type { AssemblerInput } from "../../../packages/server/src/services/prompt/assembler.js";

const dir = mkdtempSync(join(tmpdir(), "marinara-lorebook-claims-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
const { toLorebookScanSnapshot, withRestoredLorebookSnapshot } =
  await import("../../../packages/server/src/routes/generate/lorebook-scan-snapshot.js");
const {
  processLorebooks,
  rescanLorebooks,
  scopeLorebookScanResultToCharacter,
  scopeLorebookScanResultToCharacterContext,
  withRestoredLorebookEntries,
} = await import("../../../packages/server/src/services/lorebook/index.js");
const { scopeLorebookPromptMessagesForCharacter } =
  await import("../../../packages/server/src/services/generation/prompt-message-scope.js");
const { LIMITS } = await import("../../../packages/shared/src/index.js");
const { resolveLorebookScopeExclusions } =
  await import("../../../packages/server/src/services/lorebook/game-lorebook-scope.js");
const {
  registerCapabilityLorebookClaims,
  collectCapabilityLorebookClaims,
  registerCapabilityLorebookProvider,
  hasCapabilityLorebookProvider,
  hasCapabilityLorebookProviders,
  collectCapabilityLorebookContributions,
} = await import("../../../packages/server/src/services/capability-packages/capability-lorebook-claims.service.js");
const { registerCapabilityPromptContext } =
  await import("../../../packages/server/src/services/capability-packages/capability-prompt-context.service.js");
const { capabilityPromptLocation, claimedLorebookFallback, injectCapabilityContexts } =
  await import("../../../packages/server/src/services/generation/capability-prompt-runtime.js");
const { supportedCapabilityApi } = await import("../../../packages/shared/src/schemas/capability-package.schema.js");
const { assemblePrompt, extractPresetOutletNames } =
  await import("../../../packages/server/src/services/prompt/assembler.js");
const { promptSection } = await import("../fixtures/prompt-helpers.js");

const db = await getDB();
try {
  const lorebooks = createLorebooksStorage(db);
  const create = (name: string) =>
    lorebooks.create({ name, isGlobal: true } as Parameters<typeof lorebooks.create>[0]) as unknown as Promise<{
      id: string;
    }>;
  const managed = await create("Fae Courts");
  const plain = await create("Weather");
  const entry = (lorebookId: string, name: string, keys: string[]) =>
    lorebooks.createEntry({ lorebookId, name, keys, content: `${name} lore.` } as Parameters<
      typeof lorebooks.createEntry
    >[0]) as unknown as Promise<{ id: string }>;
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
      covered: inner.covered,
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
  const castForB = await scopeLorebookScanResultToCharacter(db, castTurn, "char-b");
  assert.ok(!castForB.activatedEntryIds.includes(secret.id));
  const bText = scopeLorebookPromptMessagesForCharacter(
    [{ role: "system", content: cast.text }],
    castTurn,
    castForB,
  )[0]!.content;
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

  // 1.850 providers use Engine placement, not a second prompt-context block.
  assert.ok(supportedCapabilityApi.major === 1 && supportedCapabilityApi.minor >= 850);
  const chatId = "placement-chat";
  const meta = { mode: "roleplay", excludedLorebookIds: [] as string[] };
  const releasePlacementClaim = registerCapabilityLorebookClaims("placement", (request) =>
    request.chatId === chatId && request.chatMode === "roleplay" ? [managed.id] : null,
  );
  const seenProviderRequests: CapabilityLorebookProviderRequest[] = [];
  let entries: CapabilityLorebookContributionEntry[] = [];
  const register = (
    handler: CapabilityLorebookProviderFn = (request, context) => {
      assert.equal(context.packageId, "placement");
      assert.equal(context.version, "1.0.0");
      seenProviderRequests.push(request);
      return { entries };
    },
  ) => registerCapabilityLorebookProvider({ packageId: "placement", version: "1.0.0", handler });
  let releaseProvider = register();
  assert.equal(hasCapabilityLorebookProviders(), true);
  const inline = (
    content: string,
    overrides: Partial<CapabilityLorebookContributionEntry> = {},
  ): CapabilityLorebookContributionEntry => ({ lorebookId: managed.id, content, ...overrides });
  const run = (
    wrapFormat: "xml" | "markdown" | "none" = "xml",
    userExcludedLorebookIds = meta.excludedLorebookIds,
    options: Partial<NonNullable<Parameters<typeof processLorebooks>[3]>> = {},
  ) => {
    const scope = resolveLorebookScopeExclusions(
      "roleplay",
      { ...meta, excludedLorebookIds: userExcludedLorebookIds },
      { chatId, regenerateMessageId: "msg-7", currentLocation: location },
    );
    return processLorebooks(db, [{ role: "user", content: "court" }], null, {
      chatId,
      characterIds: [],
      activeLorebookIds: [],
      ...scope,
      wrapFormat,
      resolveContent: (content) => content.replaceAll("{{user}}", "Mari").replaceAll("{{empty}}", ""),
      ...options,
    });
  };

  await lorebooks.updateEntry(rain.id, { order: 20 });
  await lorebooks.updateEntry(court.id, {
    position: 1,
    order: 33,
    depth: 3,
    role: "assistant",
    outletName: "DB Outlet",
    ephemeral: 3,
    sticky: 3,
    images: [{ path: "/api/lorebooks/entry-images/00000000-0000-4000-8000-000000000001.png", caption: "Court" }],
  });
  entries = [
    inline("first {{user}}", { order: 10 }),
    inline("last", { order: 30 }),
    { lorebookId: managed.id, entryId: court.id, content: "heading {{user}}", source: "retrieval", score: 0.9 },
    inline("depth-one", { position: "depth", depth: 0, role: "assistant", groupTag: "memories", order: 1 }),
    inline("depth-two", { position: "depth", depth: 0, role: "assistant", groupTag: "memories", order: 2 }),
    inline("user-depth", { position: "depth", depth: 0, role: "user", groupTag: "memories", order: 3 }),
    inline("outlet {{user}}", { position: "outlet", outletName: "Cast" }),
  ];
  const placed = await run();
  assert.equal(placed.worldInfoBefore, "first Mari\n\nRain lore.\n\nlast", "native and provider order interleave");
  assert.equal(placed.worldInfoAfter, "heading Mari", "DB placement defaults and raw content override");
  assert.equal(placed.outlets.Cast, "outlet Mari");
  assert.equal(placed.depthEntries.length, 2, "same depth/role/tag merges, a different role stays separate");
  assert.deepEqual(
    placed.depthEntries.map(({ depth, role }) => ({ depth, role })),
    [
      { depth: 0, role: "assistant" },
      { depth: 0, role: "user" },
    ],
  );
  assert.match(placed.depthEntries[0]!.content, /<memories>[\s\S]*depth-one[\s\S]*depth-two[\s\S]*<\/memories>/);
  assert.equal(placed.activatedEntries.find(({ id }) => id === court.id)?.source, "retrieval");
  assert.equal(placed.activatedEntries.find(({ id }) => id === court.id)?.score, 0.9);
  assert.equal(placed.imageEntries?.[0]?.id, court.id, "provider entries retain stored images");
  assert.equal(placed.imageEntries?.[0]?.content, "heading Mari");
  assert.deepEqual(
    placed.updatedEntryStateOverrides?.[court.id],
    { ephemeral: 2 },
    "stored provider entries consume per-chat ephemeral state",
  );
  assert.equal(seenProviderRequests.at(-1)?.mode, "roleplay");
  assert.equal(seenProviderRequests.at(-1)?.regenerateMessageId, "msg-7");
  assert.deepEqual(seenProviderRequests.at(-1)?.currentLocation, location);
  const authoritativeScope = resolveLorebookScopeExclusions(
    "roleplay",
    { mode: "game", chatMode: "conversation" },
    { chatId },
  );
  assert.equal(authoritativeScope.capabilityProvider?.mode, "roleplay");
  const authoritative = await run("xml", [], authoritativeScope);
  assert.match(authoritative.worldInfoBefore, /first Mari/, "DB mode wins over stale metadata when collecting claims");
  const requestsBeforeDirectCall = seenProviderRequests.length;
  await collectCapabilityLorebookContributions({
    chatId,
    mode: "roleplay",
    chatMeta: { mode: "game", chatMode: "conversation" },
    characterIds: [],
    activeLorebookIds: [],
    excludedLorebookIds: [],
    scanMessages: [],
    claims: collectCapabilityLorebookClaims({
      chatId: chatId,
      chatMode: "roleplay",
      chatMeta: { mode: "game", chatMode: "conversation" },
    }).byPackage,
  });
  assert.equal(seenProviderRequests.length, requestsBeforeDirectCall + 1, "the direct call reached the provider");
  assert.equal(
    seenProviderRequests.at(-1)?.mode,
    "roleplay",
    "explicit mode wins over both conflicting metadata fields",
  );
  assert.equal(
    placed.updatedEntryTimingStates?.[court.id],
    undefined,
    "provider entries don't enter native timing state",
  );
  const storedCourt = (await lorebooks.getEntry(court.id)) as unknown as { content: string };
  assert.equal(storedCourt.content, "Unseelie Court lore.", "stored content is untouched");
  const scoped = scopeLorebookScanResultToCharacterContext(
    placed,
    await lorebooks.listEligibleEntriesByIds([rain.id]),
    { characterId: "reader" },
  );
  assert.deepEqual(placed.providerCoveredLorebookIds, [managed.id]);
  assert.deepEqual(scoped.providerCoveredLorebookIds, [managed.id], "and so does a responder's scoped copy");
  assert.equal(scoped.worldInfoAfter, placed.worldInfoAfter, "responder filtering retains provider placement");
  assert.deepEqual(scoped.depthEntries, placed.depthEntries, "responder filtering retains inline entries and groups");

  const section = (id: string, content: string, extra: Partial<AssemblerInput["sections"][number]> = {}) =>
    promptSection({ id, identifier: id, name: id, content, skipWrap: "true", ...extra });
  const sections = [
    section("outlet", "{{ OUTLET :: Cast }} {{outlet::Cast}}"),
    section("disabled", "{{outlet::Disabled}}", { enabled: "false" }),
    section("hidden-group", "{{outlet::Hidden}}", { groupId: "off" }),
    section("before", "", { isMarker: "true", markerConfig: JSON.stringify({ type: "world_info_before" }) }),
    section("after", "", { isMarker: "true", markerConfig: JSON.stringify({ type: "world_info_after" }) }),
    section("history", "", { isMarker: "true", markerConfig: JSON.stringify({ type: "chat_history" }) }),
  ];
  const input: AssemblerInput = {
    db,
    chatId,
    characterIds: [],
    personaName: "Mari",
    personaDescription: "",
    chatMessages: [{ role: "user", content: "court" }],
    preset: {
      id: "placement",
      name: "Placement",
      sectionOrder: JSON.stringify(sections.map(({ id }) => id)),
      groupOrder: "[]",
      wrapFormat: "xml",
      parameters: "{}",
      variableGroups: "[]",
      variableValues: "{}",
    },
    sections,
    groups: [
      { id: "off", presetId: "placement", name: "off", parentGroupId: null, order: 0, enabled: "false", createdAt: "" },
    ],
    choiceBlocks: [],
    chatChoices: {},
    previewOnly: true,
    activeLorebookIds: [],
    excludedLorebookIds: [managed.id],
    capabilityLorebookContext: {
      mode: "roleplay",
      capabilityContext: meta,
      userExcludedLorebookIds: [],
      claims: collectCapabilityLorebookClaims({ chatId: chatId, chatMode: "roleplay", chatMeta: meta }).byPackage,
    },
  };
  assert.deepEqual(
    extractPresetOutletNames([
      { content: "{{OUTLET:: Cast }} {{outlet::Cast}} {{outlet::cast}}" },
      { enabled: false, content: "{{outlet::off}}" },
      { content: "{{outlet:: }} {{outlet::broken {{ outlet :: Space }}" },
    ]),
    ["Cast", "cast"],
    "outlets preserve case, trim and deduplicate; disabled sections are ignored",
  );
  const requestCount = seenProviderRequests.length;
  const assembled = await assemblePrompt(input);
  assert.deepEqual(
    assembled.lorebookScanResult?.providerCoveredLorebookIds,
    [managed.id],
    "the assembled turn's scan keeps what its provider covered",
  );
  assert.equal(seenProviderRequests.length, requestCount + 1, "outlets and lorebook markers share one provider scan");
  assert.deepEqual(seenProviderRequests.at(-1)?.presetOutletNames, ["Cast"]);
  assert.equal(seenProviderRequests.at(-1)?.previewOnly, true);
  assert.deepEqual(seenProviderRequests.at(-1)?.activeLorebookIds, []);
  assert.deepEqual(seenProviderRequests.at(-1)?.excludedLorebookIds, []);
  const prompt = assembled.messages.map(({ content }) => content).join("\n");
  assert.match(prompt, /outlet Mari/);
  assert.match(prompt, /heading Mari/);
  assert.match(prompt, /first Mari[\s\S]*Rain lore[\s\S]*last/);
  assert.ok(assembled.messages.some(({ role, content }) => role === "assistant" && content.includes("depth-one")));
  assert.ok(assembled.messages.some(({ role, content }) => role === "user" && content.includes("user-depth")));

  for (const position of ["after", "depth", "outlet"] as const) {
    const native = (await lorebooks.createEntry({
      lorebookId: plain.id,
      name: `native ${position}`,
      content: `native-${position}`,
      keys: ["court"],
      position: { after: 1, depth: 2, outlet: 7 }[position],
      depth: 0,
      role: "assistant",
      outletName: "Cast",
      order: 20,
    })) as unknown as { id: string };
    entries = [10, 30].map((order) =>
      inline(`provider-${order}`, { position, depth: 0, role: "assistant", outletName: "Cast", order }),
    );
    const interleaved = await run("none");
    const text =
      position === "after"
        ? interleaved.worldInfoAfter
        : position === "outlet"
          ? interleaved.outlets.Cast!
          : interleaved.depthEntries.map(({ content }) => content).join("\n");
    assert.match(text, new RegExp(`provider-10[\\s\\S]*native-${position}[\\s\\S]*provider-30`));
    const assembledInterleaved = await assemblePrompt({ ...input, preset: { ...input.preset, wrapFormat: "none" } });
    assert.match(
      assembledInterleaved.messages.map(({ content }) => content).join("\n"),
      new RegExp(`provider-10[\\s\\S]*native-${position}[\\s\\S]*provider-30`),
    );
    await lorebooks.removeEntry(native.id);
  }

  // Group only visible, adjacent entries inside each placement bucket, after macro expansion.
  for (const wrapFormat of ["xml", "markdown", "none"] as const) {
    entries = (["before", "after", "outlet", "depth"] as const).flatMap((position) => [
      inline("{{empty}}", { position, outletName: "Cast", groupTag: "empty", order: 1 }),
      inline("A {{user}}", { position, outletName: "Cast", groupTag: " locations ", order: 2 }),
      inline("{{empty}}", { position, outletName: "Cast", groupTag: "locations", order: 3 }),
      inline("B", { position, outletName: "Cast", groupTag: "locations", order: 4 }),
      inline("separator", { position, outletName: "Cast", order: 5 }),
      inline("C", { position, outletName: "Cast", groupTag: "locations", order: 6 }),
    ]);
    const grouped = await run(wrapFormat);
    for (const text of [
      grouped.worldInfoBefore,
      grouped.worldInfoAfter,
      grouped.outlets.Cast!,
      grouped.depthEntries.map(({ content }) => content).join("\n"),
    ]) {
      assert.doesNotMatch(text, /<empty>|## empty/);
      for (const part of ["A Mari", "B", "separator", "C"]) assert.ok(text.indexOf(part) >= 0, `${part} is placed`);
      assert.ok(text.indexOf("A Mari") < text.indexOf("B") && text.indexOf("B") < text.indexOf("separator"));
      assert.ok(text.indexOf("separator") < text.indexOf("C"));
      if (wrapFormat === "xml") {
        // Exactly two wrappers per bucket: the first holds A and B (no split group), the second C after the separator.
        const wrappers = [...text.matchAll(/<locations>([\s\S]*?)<\/locations>/g)];
        assert.equal(wrappers.length, 2, "two locations wrappers per bucket");
        assert.match(wrappers[0]![1]!, /^\s*A Mari[\s\S]*B\s*$/, "the first wrapper holds both A and B");
        assert.match(wrappers[1]![1]!, /^\s*C\s*$/, "the second wrapper holds C alone");
        assert.ok(wrappers[0]!.index! < text.indexOf("separator") && text.indexOf("separator") < wrappers[1]!.index!);
      }
      if (wrapFormat === "markdown") assert.equal(text.match(/## locations/g)?.length, 2);
      if (wrapFormat === "none") assert.doesNotMatch(text, /locations|<|##/);
    }
  }
  // "none" has no wrapper to share, so adjacent tagged depth entries stay separate messages; the others group them.
  entries = [
    inline("tagged-one", { position: "depth", depth: 0, role: "assistant", groupTag: "memories", order: 1 }),
    inline("tagged-two", { position: "depth", depth: 0, role: "assistant", groupTag: "memories", order: 2 }),
  ];
  assert.deepEqual(
    (await run("none")).depthEntries.map(({ content }) => content),
    ["tagged-one", "tagged-two"],
  );
  assert.equal((await run("xml")).depthEntries.length, 1, "a wrapper still groups them");
  entries = [inline("safe wrapper", { groupTag: "<2 Places!>" })];
  assert.match((await run()).worldInfoBefore, /<group_2_places>/, "group tags produce a valid XML name");

  // Missing content uses the enabled DB entry; explicit placement overrides its saved defaults.
  entries = [{ lorebookId: managed.id, entryId: court.id, position: "depth" }];
  const dbDefaults = await run();
  assert.deepEqual(dbDefaults.depthEntries, [
    { content: "Unseelie Court lore.", depth: 3, role: "assistant", order: 33 },
  ]);
  entries = [{ lorebookId: managed.id, entryId: court.id, position: "outlet" }];
  assert.equal((await run()).outlets["DB Outlet"], "Unseelie Court lore.");
  entries = [
    { lorebookId: managed.id, entryId: court.id, content: "discarded" },
    { lorebookId: managed.id, entryId: court.id, content: "last contribution" },
  ];
  const deduplicated = await run();
  assert.equal(deduplicated.activatedEntryIds.filter((id) => id === court.id).length, 1);
  assert.equal(deduplicated.worldInfoAfter, "last contribution");

  // Includes and macros take the same path for stored and inline contributions.
  entries = [inline("{{include::Moonlit Hall}} {{user}}")];
  assert.match((await run()).worldInfoBefore, /Moonlit Hall lore\. Mari/);
  entries = [inline("{{empty}}", { groupTag: "gone" })];
  assert.doesNotMatch((await run()).worldInfoBefore, /gone/);

  // Scope gates apply to inline and stored contributions, including books claimed by the provider.
  entries = [inline("scoped inline"), { lorebookId: managed.id, entryId: court.id }];
  for (const [scope, allowed] of [
    [{ mode: "all", chatIds: [] }, true],
    [{ mode: "specific", chatIds: [chatId] }, true],
    [{ mode: "specific", chatIds: ["another-chat"] }, false],
    [{ mode: "disabled", chatIds: [] }, false],
  ] as const) {
    await lorebooks.update(managed.id, { scope: { mode: scope.mode, chatIds: [...scope.chatIds] } });
    const scopedScan = await run();
    assert.equal(scopedScan.activatedEntryIds.includes(court.id), allowed);
    assert.equal(scopedScan.worldInfoBefore.includes("scoped inline"), allowed);
  }
  await lorebooks.update(managed.id, { scope: { mode: "all", chatIds: [] } });

  // Native and provider entries validate the same active swipe, even across chats.
  const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
  const chatsForAnchors = createChatsStorage(db);
  const anchorChat = await chatsForAnchors.create({ name: "Anchors", mode: "roleplay", characterIds: [] });
  assert(anchorChat);
  const anchor = await chatsForAnchors.createMessage({
    chatId: anchorChat.id,
    role: "assistant",
    content: "Original",
    characterId: null,
  });
  assert(anchor);
  await chatsForAnchors.addSwipe(anchor.id, "Replacement");
  const anchoredProvider = await lorebooks.createEntry({
    lorebookId: managed.id,
    name: "Anchored provider",
    content: "Anchored provider lore",
    sourceMessageRefs: [{ id: anchor.id, swipeIndex: 0 }],
  });
  const anchoredNative = await lorebooks.createEntry({
    lorebookId: plain.id,
    name: "Anchored native",
    content: "Anchored native lore",
    constant: true,
    sourceMessageRefs: [{ id: anchor.id, swipeIndex: 0 }],
  });
  assert(anchoredProvider && anchoredNative);
  entries = [{ lorebookId: managed.id, entryId: anchoredProvider.id }];
  for (const [swipeIndex, allowed] of [
    [0, true],
    [1, false],
    [0, true],
  ] as const) {
    await chatsForAnchors.setActiveSwipe(anchor.id, swipeIndex);
    const anchoredScan = await run();
    for (const id of [anchoredProvider.id, anchoredNative.id])
      assert.equal(anchoredScan.activatedEntryIds.includes(id), allowed, `active swipe ${swipeIndex}`);
  }
  await lorebooks.updateEntry(anchoredProvider.id, {
    sourceAgentId: "placement",
    sourceMessageRefs: [{ id: "missing-anchor", swipeIndex: null }],
  });
  assert.equal((await run()).activatedEntryIds.includes(anchoredProvider.id), false, "missing source fails closed");
  await lorebooks.removeEntry(anchoredProvider.id);
  await lorebooks.removeEntry(anchoredNative.id);

  // A bare entryId whose stored text came from a swipe no longer shown reads as its earlier version; text the package
  // sends is kept as sent.
  const earlierAnchor = await chatsForAnchors.createMessage({
    chatId: anchorChat.id,
    role: "assistant",
    content: "Earlier",
    characterId: null,
  });
  assert(earlierAnchor);
  const rewritten = await lorebooks.createEntry({
    lorebookId: managed.id,
    name: "Rewritten",
    content: "Earlier provider text.",
    sourceAgentId: "placement",
    sourceMessageRefs: [{ id: earlierAnchor.id, swipeIndex: 0 }],
  });
  assert(rewritten);
  await lorebooks.updateEntry(rewritten.id, {
    content: "Later provider text.",
    sourceAgentId: "placement",
    sourceMessageRefs: [{ id: anchor.id, swipeIndex: 0 }],
  });
  await chatsForAnchors.setActiveSwipe(anchor.id, 1);
  entries = [{ lorebookId: managed.id, entryId: rewritten.id }];
  const bareRef = (await run()).worldInfoBefore;
  assert.match(bareRef, /Earlier provider text\./, "a bare reference reads as the active swipe's version");
  assert.doesNotMatch(bareRef, /Later provider text/);
  entries = [{ lorebookId: managed.id, entryId: rewritten.id, content: "Package's own text." }];
  assert.match((await run()).worldInfoBefore, /Package's own text\./, "text the package sent is kept");
  await chatsForAnchors.setActiveSwipe(anchor.id, 0);
  await lorebooks.removeEntry(rewritten.id);

  // Empty text keeps stored images; a truly empty contribution rolls back its macro effects.
  await lorebooks.updateEntry(court.id, { content: "" });
  entries = [{ lorebookId: managed.id, entryId: court.id }];
  assert.ok((await run()).activatedEntryIds.includes(court.id), "blank stored text retains images");
  let commits = 0;
  let rollbacks = 0;
  const resolveEmpty = () => ({
    content: "",
    commit: () => {
      commits++;
    },
    rollback: () => {
      rollbacks++;
    },
  });
  const imageOnly = await run("xml", [], { resolveContent: resolveEmpty, onlyLorebookIds: [managed.id] });
  assert.ok(imageOnly.activatedEntryIds.includes(court.id));
  assert.equal(imageOnly.imageEntries?.[0]?.content, "");
  assert.equal(commits, 1);
  const courtImages = imageOnly.imageEntries![0]!.images;
  await lorebooks.updateEntry(court.id, { images: [] });
  const empty = await run("xml", [], { resolveContent: resolveEmpty, onlyLorebookIds: [managed.id] });
  assert.equal(empty.activatedEntryIds.includes(court.id), false);
  assert.equal(empty.updatedEntryStateOverrides?.[court.id], undefined, "dropped entries do not consume a count");
  assert.equal(rollbacks, 1);
  await lorebooks.updateEntry(court.id, { content: "Unseelie Court lore.", images: courtImages });

  entries = [{ lorebookId: managed.id, entryId: court.id }, inline("no countdown")];
  const entryStateOverrides = { [court.id]: { ephemeral: 1 } };
  const liveEphemeral = await run("xml", [], { entryStateOverrides });
  assert.deepEqual(liveEphemeral.updatedEntryStateOverrides?.[court.id], { ephemeral: 0, enabled: false });
  assert.equal(liveEphemeral.activatedEntries.find(({ id }) => id === court.id)?.providerEntry?.ephemeral, 1);
  assert.deepEqual(
    Object.keys(liveEphemeral.updatedEntryStateOverrides!),
    [court.id],
    "inline entries have no countdown",
  );
  const previewEphemeral = await run("xml", [], { entryStateOverrides, previewOnly: true });
  assert.equal(previewEphemeral.updatedEntryStateOverrides, undefined);
  assert.equal(previewEphemeral.activatedEntries.find(({ id }) => id === court.id)?.providerEntry?.ephemeral, 1);
  assert.deepEqual(entryStateOverrides, { [court.id]: { ephemeral: 1 } }, "input overrides stay untouched");
  assert.equal((await lorebooks.getEntry(court.id))?.ephemeral, 3, "global default stays untouched");
  const nullEphemeral = await run("xml", [], { entryStateOverrides: { [court.id]: { ephemeral: null } } });
  assert.equal(nullEphemeral.updatedEntryStateOverrides?.[court.id]?.ephemeral, null, "null disables countdown");

  // An outlet with no name has no target: its entry is dropped before it spends a use or runs its macros.
  const outletProbe = (await lorebooks.createEntry({
    lorebookId: managed.id,
    name: "Outlet probe",
    content: "probe text",
  })) as unknown as { id: string };
  let probeCommits = 0;
  const probeRun = () =>
    run("xml", [], {
      onlyLorebookIds: [managed.id],
      entryStateOverrides: { [outletProbe.id]: { ephemeral: 1 } },
      resolveContent: (content) => ({
        content,
        commit: () => {
          probeCommits++;
        },
      }),
    });
  entries = [{ lorebookId: managed.id, entryId: outletProbe.id, position: "outlet", outletName: " " }];
  const unnamedOutlet = await probeRun();
  assert.equal(unnamedOutlet.activatedEntryIds.includes(outletProbe.id), false);
  assert.deepEqual(unnamedOutlet.updatedEntryStateOverrides?.[outletProbe.id], { ephemeral: 1 }, "no use is spent");
  assert.equal(probeCommits, 0, "and no macros run");
  entries = [{ lorebookId: managed.id, entryId: outletProbe.id, position: "outlet", outletName: "Cast" }];
  const namedOutlet = await probeRun();
  assert.equal(namedOutlet.outlets.Cast, "probe text");
  assert.deepEqual(namedOutlet.updatedEntryStateOverrides?.[outletProbe.id], { ephemeral: 0, enabled: false });
  assert.equal(probeCommits, 1);
  await lorebooks.removeEntry(outletProbe.id);

  // A package naming more stored entries than one lookup returns gets all of them.
  const bulkIds: string[] = [];
  for (let index = 0; index <= LIMITS.MAX_LOREBOOK_ENTRIES; index++) {
    const bulk = (await lorebooks.createEntry({
      lorebookId: managed.id,
      name: `Bulk ${index}`,
      content: `bulk-${index}`,
    })) as unknown as { id: string };
    bulkIds.push(bulk.id);
  }
  entries = bulkIds.map((entryId) => ({ lorebookId: managed.id, entryId }));
  const bulkScan = await run("xml", [], { onlyLorebookIds: [managed.id] });
  assert.equal(
    bulkScan.activatedEntryIds.filter((id) => bulkIds.includes(id)).length,
    bulkIds.length,
    "references past the lookup's page size are not cut off",
  );
  for (const id of bulkIds) await lorebooks.removeEntry(id);

  const disabledBook = await create("disabled provider book");
  await lorebooks.update(disabledBook.id, { enabled: false });
  const disabledEntry = (await lorebooks.createEntry({
    lorebookId: managed.id,
    name: "off",
    enabled: false,
    content: "BAD",
  })) as unknown as { id: string };
  const folder = (await lorebooks.createFolder(managed.id, { name: "off folder", enabled: false })) as unknown as {
    id: string;
  };
  const folderEntry = (await lorebooks.createEntry({
    lorebookId: managed.id,
    folderId: folder!.id,
    name: "in folder",
    content: "BAD",
  })) as unknown as { id: string };
  const releaseDisabledClaim = registerCapabilityLorebookClaims("disabled-provider", () => [disabledBook.id]);
  const releaseDisabledProvider = registerCapabilityLorebookProvider({
    packageId: "disabled-provider",
    version: "1",
    handler: () => ({ entries: [{ lorebookId: disabledBook.id, content: "BAD" }] }),
  });
  entries = [
    inline("BAD", { lorebookId: plain.id }),
    inline("BAD", { entryId: rain.id }), // lies about the DB entry's book
    inline("BAD", { entryId: disabledEntry!.id }),
    inline("BAD", { entryId: folderEntry!.id }),
    inline("BAD", { entryId: "missing" }),
    inline("BAD", { depth: -1 }),
    inline("BAD", { name: "x".repeat(201) }),
    inline("fallback-named", { name: "   " }),
  ];
  const filteredResult = await run();
  assert.equal(
    filteredResult.worldInfoBefore,
    "Rain lore.\n\nfallback-named",
    "unclaimed, mismatched, disabled, overlong-name and malformed entries drop without failing the scan",
  );
  assert.equal(
    filteredResult.activatedEntries.find((entry) => entry.content === "fallback-named")?.name,
    "Package lore",
    "whitespace inline name keeps fallback name",
  );
  entries = [{ lorebookId: managed.id, entryId: court.id }];
  assert.equal(
    (
      await processLorebooks(db, [], null, {
        chatId,
        characterIds: [],
        entryStateOverrides: { [court.id]: { enabled: false } },
        capabilityProvider: {
          mode: "roleplay",
          capabilityContext: meta,
          userExcludedLorebookIds: [],
          claims: collectCapabilityLorebookClaims({ chatId: chatId, chatMode: "roleplay", chatMeta: meta }).byPackage,
        },
      })
    ).totalEntries,
    0,
    "per-chat entryStateOverrides disable provider-backed entries too",
  );
  entries = [inline("BAD")];
  assert.equal(
    (await run("xml", [managed.id])).worldInfoBefore,
    "Rain lore.",
    "explicit user exclusions also gate inline entries",
  );
  assert.deepEqual(seenProviderRequests.at(-1)?.excludedLorebookIds, [managed.id]);
  releaseDisabledProvider();
  releaseDisabledClaim();
  await lorebooks.update(managed.id, { sourceAgentId: "excluded-source" });
  const sourceScope = resolveLorebookScopeExclusions("roleplay", meta, { chatId });
  const sourceExcluded = await processLorebooks(db, [], null, {
    chatId,
    ...sourceScope,
    excludedSourceAgentIds: ["excluded-source"],
  });
  assert.equal(sourceExcluded.totalEntries, 0, "source exclusions also gate inline contributions");
  await lorebooks.update(managed.id, { sourceAgentId: null });

  // Zero native entries and no active books still reaches the provider, including an inline-only book.
  await lorebooks.update(plain.id, { enabled: false });
  entries = [inline("only provider")];
  assert.equal((await run()).worldInfoBefore, "only provider");
  entries = [];
  assert.equal((await run()).totalEntries, 0, "successful empty result never rescans claimed books");
  const callsBeforeExact = seenProviderRequests.length;
  assert.equal(
    (
      await processLorebooks(db, [], null, {
        chatId,
        activeLorebookIds: [],
        forcedEntriesOnly: true,
        capabilityProvider: {
          mode: "roleplay",
          capabilityContext: meta,
          userExcludedLorebookIds: [],
          claims: collectCapabilityLorebookClaims({ chatId: chatId, chatMode: "roleplay", chatMeta: meta }).byPackage,
        },
      })
    ).totalEntries,
    0,
    "exact player selections do not run providers",
  );
  assert.equal(seenProviderRequests.length, callsBeforeExact, "exact player selections do not call providers");
  const callsBeforeOtherChat = seenProviderRequests.length;
  await processLorebooks(db, [], null, {
    chatId: "other-chat",
    capabilityProvider: {
      mode: "roleplay",
      capabilityContext: meta,
      claims: collectCapabilityLorebookClaims({ chatId: "other-chat", chatMode: "roleplay", chatMeta: meta }).byPackage,
    },
  });
  assert.equal(seenProviderRequests.length, callsBeforeOtherChat, "no matching per-chat claim means no provider call");

  // One failed provider restores only its claimed books; a healthy empty provider keeps its books claimed.
  await lorebooks.updateEntry(court.id, { position: 0 });
  await lorebooks.update(plain.id, { enabled: true });
  const releaseHealthyClaim = registerCapabilityLorebookClaims("healthy", () => [plain.id]);
  const releaseHealthyProvider = registerCapabilityLorebookProvider({
    packageId: "healthy",
    version: "1",
    handler: () => ({ entries: [] }),
  });
  releaseProvider();
  const keepAlive = setInterval(() => {}, 1_000);
  try {
    for (const handler of [
      () => {
        throw new Error("broken");
      },
      () => ({ entries: null }) as unknown as ReturnType<CapabilityLorebookProviderFn>,
      () => new Promise<never>(() => {}),
    ] satisfies CapabilityLorebookProviderFn[]) {
      releaseProvider = register(handler);
      const fallback = await run();
      assert.deepEqual(
        fallback.activatedEntryIds,
        [court.id],
        "only the failed package's book returns to native scanning",
      );
      assert.equal((await run("xml", [managed.id])).totalEntries, 0, "fallback cannot undo the user's exclusion");
      releaseProvider();
    }
  } finally {
    clearInterval(keepAlive);
  }
  releaseProvider = register(() => {
    throw new Error("collector failure");
  });
  const failureReport = await collectCapabilityLorebookContributions({
    chatId,
    mode: "roleplay",
    chatMeta: meta,
    characterIds: [],
    activeLorebookIds: [],
    excludedLorebookIds: [],
    scanMessages: [],
    claims: collectCapabilityLorebookClaims({ chatId: chatId, chatMode: "roleplay", chatMeta: meta }).byPackage,
  });
  assert.deepEqual(failureReport.failedPackageIds, ["placement"]);
  assert.deepEqual(failureReport.failedLorebookIds, [managed.id]);
  assert.deepEqual(failureReport.handledPackageIds, ["healthy"]);
  releaseProvider();
  releaseProvider = register(() => ({ entries: [], handledLorebookIds: [] }));
  assert.deepEqual((await run()).activatedEntryIds, [court.id], "an explicit unhandled book is scanned natively");
  releaseProvider();
  const staleProvider = register(() => {
    throw new Error("old activation");
  });
  releaseProvider = register(() => ({ entries: [] }));
  staleProvider();
  assert.equal((await run()).totalEntries, 0, "stale cleanup leaves the replacement provider live");
  releaseProvider();
  releaseHealthyProvider();
  releaseHealthyClaim();

  // Overlapping claims: if another provider handles a shared book cleanly, a failed/unhandled peer cannot reopen native scan.
  const releaseOverlapClaim = registerCapabilityLorebookClaims("healthy", () => [plain.id, managed.id]);
  const releaseOverlapProvider = registerCapabilityLorebookProvider({
    packageId: "healthy",
    version: "1",
    handler: () => ({ entries: [] }),
  });
  releaseProvider = register(() => {
    throw new Error("overlapping failure");
  });
  const overlapFailed = await collectCapabilityLorebookContributions({
    chatId,
    mode: "roleplay",
    chatMeta: meta,
    characterIds: [],
    activeLorebookIds: [],
    excludedLorebookIds: [],
    scanMessages: [],
    claims: collectCapabilityLorebookClaims({ chatId: chatId, chatMode: "roleplay", chatMeta: meta }).byPackage,
  });
  assert.deepEqual(overlapFailed.failedLorebookIds, []);
  assert.equal((await run()).totalEntries, 0, "healthy overlap suppresses native fallback after peer failure");
  releaseProvider();
  releaseProvider = register(() => ({ entries: [], handledLorebookIds: [] }));
  const overlapUnhandled = await collectCapabilityLorebookContributions({
    chatId,
    mode: "roleplay",
    chatMeta: meta,
    characterIds: [],
    activeLorebookIds: [],
    excludedLorebookIds: [],
    scanMessages: [],
    claims: collectCapabilityLorebookClaims({ chatId: chatId, chatMode: "roleplay", chatMeta: meta }).byPackage,
  });
  assert.deepEqual(overlapUnhandled.unhandledLorebookIds, []);
  assert.equal((await run()).totalEntries, 0, "healthy overlap suppresses native fallback after peer leaves unhandled");
  releaseProvider();
  releaseOverlapProvider();
  releaseOverlapClaim();

  // Stored provider entries still obey host character and generation-trigger filters.
  await lorebooks.update(plain.id, { enabled: false });
  const restricted = (await lorebooks.createEntry({
    lorebookId: managed.id,
    name: "Restricted Court",
    keys: ["court"],
    content: "Char A secret.",
    characterFilterMode: "include",
    characterFilterIds: ["char-a"],
    generationTriggerFilterMode: "exclude",
    generationTriggerFilters: ["narrator"],
  } as Parameters<typeof lorebooks.createEntry>[0])) as unknown as { id: string };
  releaseProvider = register(() => ({
    entries: [{ lorebookId: managed.id, entryId: restricted.id }],
  }));
  const forA = await run("xml", meta.excludedLorebookIds, { characterIds: ["char-a"], generationTriggers: ["chat"] });
  assert.deepEqual(forA.activatedEntryIds, [restricted.id]);
  const forB = await run("xml", meta.excludedLorebookIds, { characterIds: ["char-b"], generationTriggers: ["chat"] });
  assert.deepEqual(forB.activatedEntryIds, []);
  const forNarrator = await run("xml", meta.excludedLorebookIds, {
    characterIds: ["char-a"],
    generationTriggers: ["narrator"],
  });
  assert.deepEqual(forNarrator.activatedEntryIds, []);
  await lorebooks.update(plain.id, { enabled: true });

  // A provider package whose prompt-context then fails: the scan already placed (or natively re-scanned) its books,
  // so the prompt-context fallback must not put them in a second time.
  assert.equal(hasCapabilityLorebookProvider("placement"), true);
  const releasePlacementContext = registerCapabilityPromptContext("placement", () => {
    throw new Error("state lines crashed");
  });
  // The fallback comes from a real scan: it knows which books the scan's provider covered.
  const placementScope = resolveLorebookScopeExclusions("roleplay", meta, { chatId });
  // The entry stays stored and the turn is char-a's, so the provider's placement is really exercised.
  const placementScan = await run("xml", meta.excludedLorebookIds, { characterIds: ["char-a"] });
  assert.ok(placementScan.activatedEntryIds.includes(restricted.id), "the provider placed its stored entry");
  const placementFallback = claimedLorebookFallback(placementScan, placementScope)!;
  assert.deepEqual([...placementFallback.covered], [managed.id]);
  const placementRescans: string[][] = [];
  await injectCapabilityContexts(
    [{ role: "system", content: "System." }],
    { chatId, chatMeta: meta, mode: "roleplay", wrapFormat: "xml" },
    db,
    new Map(),
    {
      claimedLorebooks: {
        ...placementFallback,
        rescan: (ids) => {
          placementRescans.push(ids);
          return placementFallback.rescan(ids);
        },
      },
    },
  );
  assert.deepEqual(placementRescans, [], "provider-placed books are not re-scanned");
  releasePlacementContext();
  await lorebooks.removeEntry(restricted.id);
  releaseProvider();

  // A book a failing provider shares with a contributor-only package is not handed to the native scan: that
  // contributor delivers it, so the native copy would be a second one. Provider "placement" fails; legacy claimant B
  // claims its book and one of its own. B's contributor delivers: the scan and the fallback leave both books alone.
  const releaseLegacyClaim = registerCapabilityLorebookClaims("legacy-b", (request) =>
    request.chatId === chatId ? [managed.id, plain.id] : null,
  );
  releaseProvider = register(() => {
    throw new Error("provider failed");
  });
  const deliveredScope = resolveLorebookScopeExclusions("roleplay", meta, { chatId });
  const deliveredScan = await run();
  assert.deepEqual(deliveredScan.activatedEntryIds, [], "the shared book is left to the contributor, not scanned");
  assert.deepEqual(deliveredScan.providerCoveredLorebookIds ?? [], [], "and the provider did not cover it");
  const releaseDelivering = registerCapabilityPromptContext("legacy-b", () => "B picks.");
  const deliveredRescans: string[][] = [];
  const deliveredFallback = claimedLorebookFallback(deliveredScan, deliveredScope)!;
  const deliveredMessages = [{ role: "system" as const, content: "System." }];
  await injectCapabilityContexts(
    deliveredMessages,
    { chatId, chatMeta: meta, mode: "roleplay", wrapFormat: "xml" },
    db,
    new Map(),
    {
      claimedLorebooks: {
        ...deliveredFallback,
        rescan: (ids) => {
          deliveredRescans.push(ids);
          return deliveredFallback.rescan(ids);
        },
      },
    },
  );
  assert.deepEqual(deliveredRescans, [], "a delivering claimant needs no fallback");
  assert.doesNotMatch(deliveredMessages[0]!.content, /Unseelie Court lore|Rain lore/);
  releaseDelivering();
  // Its contributor fails: the fallback restores the shared book once, and B's own book.
  const releaseLegacyContext = registerCapabilityPromptContext("legacy-b", () => {
    throw new Error("legacy contributor failed");
  });
  const legacyScope = resolveLorebookScopeExclusions("roleplay", meta, { chatId });
  const legacyScan = await run();
  assert.deepEqual(legacyScan.activatedEntryIds, [], "neither claimed book is scanned natively");
  const legacyFallback = claimedLorebookFallback(legacyScan, legacyScope)!;
  assert.deepEqual([...legacyFallback.covered], [], "the failed provider covered nothing");
  const legacyRescans: string[][] = [];
  const legacyMessages = [{ role: "system" as const, content: "System." }];
  const legacyTurn = await injectCapabilityContexts(
    legacyMessages,
    { chatId, chatMeta: meta, mode: "roleplay", wrapFormat: "xml" },
    db,
    new Map(),
    {
      claimedLorebooks: {
        ...legacyFallback,
        rescan: (ids) => {
          legacyRescans.push(ids);
          return legacyFallback.rescan(ids);
        },
      },
    },
  );
  assert.deepEqual(legacyRescans, [[managed.id], [plain.id]], "each book is restored once, the shared one first");
  assert.match(legacyMessages[0]!.content, /Rain lore./);
  assert.equal(legacyMessages[0]!.content.match(/Unseelie Court lore/g)?.length, 1, "the shared book is added once");
  assert.equal(
    withRestoredLorebookEntries(legacyScan, legacyTurn.restoredLorebookScans)?.providerCoveredLorebookIds,
    undefined,
    "a scan merged with its restored entries still covers nothing",
  );
  releaseLegacyContext();
  releaseLegacyClaim();
  releaseProvider();

  // Providers answer for the claims that excluded books from this scan, not a second resolver answer.
  let flipCalls = 0;
  const releaseFlipClaim = registerCapabilityLorebookClaims("flip", (request) => {
    if (request.chatId !== chatId) return null;
    flipCalls++;
    return flipCalls === 1 ? [plain.id] : [managed.id];
  });
  const releaseFlipProvider = registerCapabilityLorebookProvider({
    packageId: "flip",
    version: "1",
    handler: () => ({ entries: [] }),
  });
  const flipScan = await run();
  assert.equal(flipCalls, 1, "the scan resolves claims once");
  assert.deepEqual(flipScan.providerCoveredLorebookIds, [plain.id], "dispatch and hand-back use the first answer");
  releaseFlipProvider();
  // The same snapshot drives hand-back: a provider that leaves its first-answer book unhandled gets it scanned natively.
  flipCalls = 0;
  const releaseFlipUnhandled = registerCapabilityLorebookProvider({
    packageId: "flip",
    version: "1",
    handler: () => ({ entries: [], handledLorebookIds: [] }),
  });
  assert.ok((await run()).activatedEntryIds.includes(rain.id), "the first answer's book returns to the native scan");
  releaseFlipUnhandled();
  releaseFlipClaim();

  // A provider released while its handler runs: the stale result is dropped and its books return to the native scan.
  const releaseStaleClaim = registerCapabilityLorebookClaims("stale", (request) =>
    request.chatId === chatId ? [plain.id] : null,
  );
  let releaseStaleProvider = () => {};
  releaseStaleProvider = registerCapabilityLorebookProvider({
    packageId: "stale",
    version: "1",
    handler: () => {
      releaseStaleProvider();
      return { entries: [{ lorebookId: plain.id, content: "stale lore" }] };
    },
  });
  const staleScan = await run();
  assert.doesNotMatch(JSON.stringify(staleScan), /stale lore/, "a result from a released provider is discarded");
  assert.ok(staleScan.activatedEntryIds.includes(rain.id), "and its books are scanned natively");
  releaseStaleClaim();

  // A covered book's sticky state is carried forward, not dropped with its entries; a handed-back book updates natively.
  const stickyState = { lastActivatedAt: 0, stickyCount: 2, cooldownRemaining: 0, delayRemaining: 0 };
  releaseProvider = register(() => ({ entries: [] }));
  const heldTiming = await run("xml", meta.excludedLorebookIds, { entryTimingStates: { [court.id]: stickyState } });
  assert.deepEqual(heldTiming.updatedEntryTimingStates?.[court.id], stickyState, "a covered book keeps its timing");
  releaseProvider();
  releaseProvider = register(() => {
    throw new Error("provider failed");
  });
  const handedBackTiming = await run("xml", meta.excludedLorebookIds, {
    entryTimingStates: { [court.id]: stickyState },
  });
  assert.ok(handedBackTiming.updatedEntryTimingStates?.[court.id], "the handed-back entry has timing state");
  assert.notEqual(
    handedBackTiming.updatedEntryTimingStates?.[court.id]?.stickyCount,
    stickyState.stickyCount,
    "a book handed back to the native scan keeps normal timing updates",
  );
  releaseProvider();

  // Provider lore doesn't count against the Engine's budget, so it can't block a failed contributor's book coming back.
  const releaseBudgetClaim = registerCapabilityLorebookClaims("budget-legacy", (request) =>
    request.chatId === chatId ? [plain.id] : null,
  );
  const releaseBudgetContext = registerCapabilityPromptContext("budget-legacy", () => {
    throw new Error("legacy contributor failed");
  });
  releaseProvider = register(() => ({ entries: [inline("big provider lore ".repeat(200))] }));
  const budgetScope = resolveLorebookScopeExclusions("roleplay", meta, { chatId });
  const budgetScan = await run("xml", meta.excludedLorebookIds, { tokenBudget: 100 });
  assert.ok(budgetScan.totalTokensEstimate > 100, "the provider lore alone is over the budget");
  assert.ok((budgetScan.nativeTokensEstimate ?? 0) <= 100, "but the native part is not");
  const budgetFallback = claimedLorebookFallback(budgetScan, budgetScope)!;
  const budgetMessages = [{ role: "system" as const, content: "System." }];
  await injectCapabilityContexts(
    budgetMessages,
    { chatId, chatMeta: meta, mode: "roleplay", wrapFormat: "xml" },
    db,
    new Map(),
    { claimedLorebooks: budgetFallback },
  );
  assert.match(budgetMessages[0]!.content, /Rain lore./, "the failed contributor's book is restored");
  releaseProvider();
  releaseBudgetContext();
  releaseBudgetClaim();

  // A provider released (or replaced) while an earlier one runs is not called; its claimed books were
  // already skipped by the scan, so they go back to the native scan instead of going missing for the turn.
  const releaseGoneClaim = registerCapabilityLorebookClaims("gone", (request) =>
    request.chatId === chatId ? [plain.id] : null,
  );
  let goneCalls = 0;
  const registerGone = (version: string) =>
    registerCapabilityLorebookProvider({
      packageId: "gone",
      version,
      handler: () => {
        goneCalls++;
        return { entries: [] };
      },
    });
  let releaseGone = registerGone("1");
  let replaceGone = () => {};
  releaseProvider = register(() => {
    releaseGone();
    replaceGone();
    return { entries: [] };
  });
  const goneScan = await run();
  assert.equal(goneCalls, 0, "a released provider is not invoked");
  assert.ok(goneScan.activatedEntryIds.includes(rain.id), "its books are scanned natively");
  releaseGone = registerGone("1");
  assert.equal((await run("xml", [plain.id])).activatedEntryIds.includes(rain.id), false, "the user's exclusion wins");
  releaseGone = registerGone("1");
  replaceGone = () => {
    releaseGone = registerGone("2");
  };
  const replacedScan = await run();
  assert.equal(goneCalls, 0, "a replaced provider is not invoked either");
  assert.ok(replacedScan.activatedEntryIds.includes(rain.id), "and its books are scanned natively");
  releaseGone();
  releaseGoneClaim();
  releaseProvider();

  // Each provider is handed its own copy of the request: one that edits it changes neither the native scan nor the
  // next provider. A scan with no swipe to replace reads regenerateMessageId as null, not undefined.
  const manual = (await lorebooks.create({ name: "Manual", isGlobal: false } as Parameters<
    typeof lorebooks.create
  >[0])) as unknown as { id: string };
  const manualEntry = await entry(manual.id, "Manual Court", ["court"]);
  const releaseSeerClaim = registerCapabilityLorebookClaims("seer", (request) =>
    request.chatId === chatId ? [plain.id] : null,
  );
  const seerRequests: CapabilityLorebookProviderRequest[] = [];
  const releaseSeer = registerCapabilityLorebookProvider({
    packageId: "seer",
    version: "1",
    handler: (request) => {
      seerRequests.push(request);
      return { entries: [] };
    },
  });
  const editedRequests: CapabilityLorebookProviderRequest[] = [];
  releaseProvider = register((request) => {
    editedRequests.push(request);
    request.activeLorebookIds.splice(0);
    request.characterIds.push("intruder");
    request.scanMessages[0]!.content = "edited";
    request.scanMessages.push({ role: "user", content: "extra" });
    request.excludedLorebookIds.push(manual.id);
    request.generationTriggers?.push("edited");
    (request.chatMeta as Record<string, unknown>).edited = true;
    return { entries: [] };
  });
  const noSwipeScope = resolveLorebookScopeExclusions("roleplay", meta, { chatId });
  const isolated = await processLorebooks(db, [{ role: "user", content: "court" }], null, {
    chatId,
    characterIds: [],
    activeLorebookIds: [manual.id],
    generationTriggers: ["chat"],
    ...noSwipeScope,
  });
  assert.ok(isolated.activatedEntryIds.includes(manualEntry.id), "a provider editing its request can't drop a book");
  assert.equal(editedRequests.at(-1)?.regenerateMessageId, null, "no swipe reads as null, not undefined");
  assert.deepEqual(
    Object.keys(editedRequests.at(-1)!).filter((key) => ["claims", "capabilityContext", "timeoutMs"].includes(key)),
    [],
    "host-only scan state is not handed to the provider",
  );
  const seerSaw = seerRequests.at(-1)!;
  assert.deepEqual(seerSaw.activeLorebookIds, [manual.id]);
  assert.deepEqual(seerSaw.characterIds, []);
  assert.deepEqual(seerSaw.scanMessages, [{ role: "user", content: "court" }]);
  assert.deepEqual(seerSaw.excludedLorebookIds, []);
  assert.deepEqual(seerSaw.generationTriggers, ["chat"]);
  assert.equal("edited" in (seerSaw.chatMeta ?? {}), false, "chat metadata is copied too");
  releaseProvider();

  // The preset preview selects its provider claims once, for exclusion and dispatch alike: a provider that only
  // appears afterwards is never run, and one released after selection hands its books back to the native scan.
  const previewScope = resolveLorebookScopeExclusions("roleplay", meta, { chatId });
  const claimsOf = (packageId: string) => previewScope.claims.filter((claim) => claim.packageId === packageId);
  let lateCalls = 0;
  const releaseLateProvider = registerCapabilityLorebookProvider({
    packageId: "seer",
    version: "2",
    handler: () => {
      lateCalls++;
      return { entries: [{ lorebookId: plain.id, content: "late lore" }] };
    },
  });
  const previewScan = (claims: typeof previewScope.claims, claimsAreProviders: boolean) =>
    processLorebooks(db, [{ role: "user", content: "court" }], null, {
      chatId,
      characterIds: [],
      activeLorebookIds: [],
      excludedLorebookIds: [...new Set(claims.flatMap((claim) => claim.lorebookIds))],
      capabilityProvider: { ...previewScope.capabilityProvider!, claims, claimsAreProviders },
    });
  const unselected = await previewScan([], true);
  assert.equal(lateCalls, 0, "a provider registered after selection is not dispatched");
  assert.doesNotMatch(JSON.stringify(unselected), /late lore/);
  assert.ok(unselected.activatedEntryIds.includes(rain.id), "its book was never excluded from the native scan");
  releaseLateProvider();
  releaseSeer();
  const releasedAfterSelection = await previewScan(claimsOf("seer"), true);
  assert.ok(
    releasedAfterSelection.activatedEntryIds.includes(rain.id),
    "a provider released after selection hands back",
  );
  assert.deepEqual(releasedAfterSelection.providerCoveredLorebookIds ?? [], []);
  const contributorOnly = await previewScan(claimsOf("seer"), false);
  assert.equal(
    contributorOnly.activatedEntryIds.includes(rain.id),
    false,
    "without the flag, a claim with no provider is a contributor's book and stays excluded",
  );
  releaseSeerClaim();
  await lorebooks.update(manual.id, { enabled: false });

  releasePlacementClaim();
  assert.equal(hasCapabilityLorebookProviders(), false);

  // Exercise the public API through a verified package activation, including permission and stale-API guards.
  const { capabilityModuleRuntime } =
    await import("../../../packages/server/src/services/capability-packages/capability-module-runtime.service.js");
  const { getCapabilityService } =
    await import("../../../packages/server/src/services/capability-packages/capability-service-registry.service.js");
  const { lorebooksRoutes } = await import("../../../packages/server/src/routes/lorebooks.routes.js");
  const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
  const Fastify = requireServer("fastify") as typeof import("fastify").default;
  const app = Fastify();
  app.decorate("db", db);
  await app.register(lorebooksRoutes, { prefix: "/api/lorebooks" });
  const placementSource = `export function activate({ api }) {
    api.registerLorebookProvider(() => ({
      entries: [{ lorebookId: ${JSON.stringify(managed.id)}, id: "inline-scan-1", name: "Inline Scan", content: "runtime placement" }],
    }));
    api.registerLorebookClaims(() => [${JSON.stringify(managed.id)}]);
    api.registerService("placement-api", api);
  }`;
  // A package whose module cleanup hangs until the test opens its gate, to watch what teardown releases first.
  const blockingSource = `export function activate({ api }) {
    api.registerLorebookProvider(() => ({ entries: [] }));
    return () => new Promise((resolve) => { globalThis.__lorebookCleanupGate = resolve; });
  }`;
  const fixturePermissions: Record<string, string[]> = {
    "allowed-placement": ["prompt-context", "chat-read"],
    "blocking-placement": ["prompt-context", "chat-read"],
    "nochatread-placement": ["prompt-context"],
    "denied-placement": [],
  };
  const fixtures = Object.keys(fixturePermissions).map((id) => {
    const source = id === "blocking-placement" ? blockingSource : placementSource;
    const manifest = {
      schemaVersion: 2,
      id,
      name: id,
      version: "1.0.0",
      description: "Lorebook placement proof",
      engine: { min: "2.3.0", maxExclusive: "3.0.0" },
      kind: ["agent"],
      capabilityApi: { major: 1, minor: 840 },
      builtAgainst: { engineVersion: "2.5.2", engineCommit: "0".repeat(40) },
      entrypoints: { server: "server.mjs" },
      permissions: fixturePermissions[id],
      restartRequired: false,
      files: [
        {
          path: "server.mjs",
          bytes: Buffer.byteLength(source),
          sha256: createHash("sha256").update(source).digest("hex"),
        },
      ],
    };
    const root = join(dir, "capability-packages", "versions", id, "1.0.0");
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, "manifest.json"), JSON.stringify(manifest));
    writeFileSync(join(root, "server.mjs"), source);
    return {
      id,
      version: "1.0.0",
      manifest,
      installedAt: new Date().toISOString(),
      status: "active",
      readiness: "ready",
      error: null,
      legacy: false,
    };
  });
  writeFileSync(
    join(dir, "capability-packages", "installed.json"),
    JSON.stringify({ schemaVersion: 1, packages: fixtures }),
  );
  try {
    await capabilityModuleRuntime.activatePackage(app, "allowed-placement");
    assert.match((await run()).worldInfoBefore, /runtime placement/);
    const chats = createChatsStorage(db);
    const scanChat = await chats.create({
      name: "Scan route inline proof",
      mode: "roleplay",
      characterIds: [],
      metadata: JSON.stringify(meta),
    });
    assert(scanChat);
    await chats.createMessage({ chatId: scanChat.id, role: "user", content: "Hello", characterId: null });
    const scanResponse = await app.inject({ method: "GET", url: `/api/lorebooks/scan/${scanChat.id}` });
    assert.equal(scanResponse.statusCode, 200, scanResponse.body);
    const scanBody = scanResponse.json() as { entries: Array<{ name: string; content: string; lorebookName: string }> };
    assert.ok(
      scanBody.entries.some((entry) => entry.name === "Inline Scan" && entry.content === "runtime placement"),
      "scan route returns inline provider entries alongside token counts",
    );
    const cachedScan = await run();
    const cachedInline = cachedScan.activatedEntries.find(({ providerEntry }) => providerEntry?.name === "Inline Scan");
    assert(cachedInline?.providerEntry);
    assert.equal(await lorebooks.getEntry(cachedInline.id), null, "inline entries have no stored row");
    const assistant = await chats.createMessage({
      chatId: scanChat.id,
      role: "assistant",
      content: "Cached reply",
      characterId: null,
    });
    assert(assistant);
    // Read the saved snapshot, even after the provider is gone. Unknown fields cannot escape normalization.
    const cachedActivation = {
      ...cachedInline,
      providerEntry: { ...cachedInline.providerEntry, internalOnly: "omit" },
    };
    await chats.updateMessageExtra(assistant.id, {
      lorebookScan: { ...cachedScan, activatedEntries: [cachedActivation] },
    });
    await capabilityModuleRuntime.deactivatePackage("allowed-placement");
    const cachedResponse = await app.inject({ method: "GET", url: `/api/lorebooks/scan/${scanChat.id}` });
    assert.equal(cachedResponse.statusCode, 200, cachedResponse.body);
    const cachedRows = cachedResponse.json().entries;
    assert.equal(cachedRows.length, 1);
    for (const field of ["id", "lorebookId", "name", "content", "order", "keys", "constant", "selective"] as const)
      assert.deepEqual(cachedRows[0][field], cachedInline.providerEntry[field], `cached provider ${field}`);
    assert.equal(cachedRows[0].internalOnly, undefined);
    for (const providerEntry of [
      { ...cachedInline.providerEntry, id: "mismatched" },
      { ...cachedInline.providerEntry, order: "100" },
      { ...cachedInline.providerEntry, keys: [5] },
      { ...cachedInline.providerEntry, constant: "true" },
      null,
    ]) {
      await chats.updateMessageExtra(assistant.id, {
        lorebookScan: { ...cachedScan, activatedEntries: [{ ...cachedInline, providerEntry }] },
      });
      const invalid = await app.inject({ method: "GET", url: `/api/lorebooks/scan/${scanChat.id}` });
      assert.equal(invalid.statusCode, 200, invalid.body);
      assert.deepEqual(invalid.json().entries, [], "malformed cached provider entries drop");
    }
    // A compacted scan drops provider text for an entry with a stored row: the provider's name and order still apply,
    // and the text comes from the row. Without a stored row a textless provider entry stays out.
    const storedCourt = await lorebooks.getEntry(court.id);
    assert(storedCourt, "the stored court entry exists");
    const { content: _inlineContent, ...textlessInline } = cachedInline.providerEntry;
    await chats.updateMessageExtra(assistant.id, {
      lorebookScan: {
        ...cachedScan,
        activatedEntries: [
          {
            ...cachedInline,
            id: court.id,
            content: undefined,
            providerEntry: { ...textlessInline, id: court.id, name: "Provider Court", order: 7 },
          },
          { ...cachedInline, content: undefined, providerEntry: textlessInline },
        ],
      },
    });
    const compactedRows = (await app.inject({ method: "GET", url: `/api/lorebooks/scan/${scanChat.id}` })).json()
      .entries;
    assert.equal(compactedRows.length, 1, "a textless provider entry without a stored row stays out");
    assert.equal(compactedRows[0].name, "Provider Court", "the provider's name survives compaction");
    assert.equal(compactedRows[0].order, 7, "the provider's order survives compaction");
    assert.equal(compactedRows[0].content, storedCourt.content, "the stored row supplies the compacted text");
    await capabilityModuleRuntime.activatePackage(app, "allowed-placement");
    const api =
      getCapabilityService<
        import("../../../packages/shared/src/types/capability-runtime.js").CapabilityServerPackageApi
      >("placement-api");
    assert.equal(typeof api?.registerLorebookProvider, "function");
    const publicRequests: CapabilityLorebookProviderRequest[] = [];
    api!.registerLorebookProvider!(
      async (request) => {
        publicRequests.push(request);
        await new Promise((resolve) => setTimeout(resolve, 2_100));
        return { entries: [{ lorebookId: managed.id, content: "slow provider" }] };
      },
      { timeoutMs: 5_000 },
    );
    const publicRequest = {
      chatId: scanChat.id,
      mode: "roleplay",
      chatMeta: { mode: "game", chatMode: "conversation" },
      regenerateMessageId: "msg-7",
      currentLocation: location,
      characterIds: [],
      activeLorebookIds: [],
      excludedLorebookIds: [],
      scanMessages: [],
      claims: collectCapabilityLorebookClaims({
        chatId: scanChat.id,
        chatMode: "roleplay",
        chatMeta: { mode: "game", chatMode: "conversation" },
      }).byPackage,
    };
    const slow = await collectCapabilityLorebookContributions(publicRequest);
    assert.deepEqual(slow.failedPackageIds, [], "public registration timeout extends the default 2 s deadline");
    assert.equal(slow.contributions[0]?.content, "slow provider");
    assert.equal(publicRequests[0]?.mode, "roleplay");
    assert.equal(publicRequests[0]?.regenerateMessageId, "msg-7");
    assert.deepEqual(publicRequests[0]?.currentLocation, location);
    const callerDeadline = await collectCapabilityLorebookContributions({ ...publicRequest, timeoutMs: 2_000 });
    assert.deepEqual(callerDeadline.failedPackageIds, ["allowed-placement"], "caller deadline overrides registration");
    await capabilityModuleRuntime.deactivatePackage("allowed-placement");
    assert.equal(hasCapabilityLorebookProviders(), false, "deactivation releases the provider");
    assert.throws(() => api!.registerLorebookProvider!(() => ({ entries: [] })), /activation ended/);
    await assert.rejects(capabilityModuleRuntime.activatePackage(app, "denied-placement"), /prompt-context/);
    assert.equal(hasCapabilityLorebookProviders(), false, "permission failure cannot leave a provider registered");
    // The handler receives message text, so prompt-context alone is not enough.
    await assert.rejects(capabilityModuleRuntime.activatePackage(app, "nochatread-placement"), /chat-read/);
    assert.equal(hasCapabilityLorebookProviders(), false, "a provider without chat-read is never registered");
    // Teardown releases the provider with the other prompt registrations, before the module cleanup wait.
    await capabilityModuleRuntime.activatePackage(app, "blocking-placement");
    assert.equal(hasCapabilityLorebookProviders(), true);
    const tearingDown = capabilityModuleRuntime.deactivatePackage("blocking-placement");
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(hasCapabilityLorebookProviders(), false, "the provider is gone while module cleanup still waits");
    (globalThis as { __lorebookCleanupGate?: () => void }).__lorebookCleanupGate?.();
    await tearingDown;
  } finally {
    await capabilityModuleRuntime.stop();
    await app.close();
  }

  // Let a swallowed rejection settle before the process could report it as unhandled.
  await new Promise((resolve) => setTimeout(resolve, 20));
  console.log("capability-lorebook-claims regression passed");
} finally {
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
