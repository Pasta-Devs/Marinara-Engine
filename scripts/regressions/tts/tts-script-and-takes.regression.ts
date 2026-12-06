// Behavioral regression for #10313: edited TTS emotion scripts and per-line audio takes.
import assert from "node:assert/strict";
import { ttsConfigSchema, type TTSRoleplaySpeakerSegment } from "../../../packages/shared/src/types/tts.js";
import {
  __resetTTSMemoryCacheForTests,
  getCachedTTSAudioBlob,
  getOrCreateCachedTTSAudioBlob,
} from "../../../packages/client/src/lib/tts-audio-cache.js";
import {
  __resetTTSTakesForTests,
  allocateNextLineTake,
  applyActiveTTSTakes,
  applyTakeToTTSVoiceRequest,
  clearLineTakes,
  collectAllTakeCacheRequests,
  getActiveLineTake,
  getLineTakeState,
  getTTSTakesSnapshotVersion,
  removeLineTake,
  rollbackLineTake,
  selectLineTake,
  stripTakeFromCacheKey,
  subscribeTTSTakes,
  takeCacheKey,
} from "../../../packages/client/src/lib/tts-audio-takes.js";
import { withTTSVoiceRequestCacheKeys } from "../../../packages/client/src/lib/tts-dialogue.js";
import {
  buildExtractedRoleplayTTSVoiceRequests,
  buildMessageTTSVoiceRequests,
  computeTTSSpeakerSegmentsCacheKey,
  readCachedRoleplayTTSSegments,
  saveCachedRoleplayTTSSegments,
} from "../../../packages/client/src/lib/tts-roleplay-speaker-extractor.js";
import { ttsService } from "../../../packages/client/src/lib/tts-service.js";

class FixtureAudio extends EventTarget {
  src = "";
  volume = 1;
  muted = false;
  paused = true;
  currentTime = 0;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  async play() {
    this.paused = false;
    setTimeout(() => this.onended?.(), 0);
  }
  pause() {
    this.paused = true;
  }
  removeAttribute(name: string) {
    if (name === "src") this.src = "";
  }
  load() {}
}

const originalAudio = Object.getOwnPropertyDescriptor(globalThis, "Audio");
const originalFetch = globalThis.fetch;

try {
  __resetTTSMemoryCacheForTests();
  __resetTTSTakesForTests();

  const config = ttsConfigSchema.parse({
    source: "openai",
    voice: "alloy",
    roleplaySpeakerExtractorEnabled: true,
    roleplaySpeakerExtractorEmotionsEnabled: true,
  });

  // 1. Take 0 vs Take 1+ cache keys and aliases
  const baseRequests = withTTSVoiceRequestCacheKeys(
    [
      { text: "[softly] Good evening.", speaker: "Mira", voice: "alloy" },
      { text: "She sets the lantern down.", speaker: "Narrator", voice: "alloy" },
    ],
    config,
    "msg-takes-1",
  );
  const line0 = baseRequests[0]!;
  const line1 = baseRequests[1]!;

  assert.equal(takeCacheKey(line0.cacheKey, 0), line0.cacheKey, "Take 0 keeps the base cache key");
  assert.equal(
    takeCacheKey(line0.cacheKey, 2),
    `${line0.cacheKey}:take:2`,
    "Take 1+ appends the take delimiter and index",
  );
  assert.equal(
    stripTakeFromCacheKey(`${line0.cacheKey}:take:2`),
    line0.cacheKey,
    "stripTakeFromCacheKey recovers the base cache key",
  );
  assert.equal(
    stripTakeFromCacheKey(`${line0.cacheKey}:take:notanumber`),
    `${line0.cacheKey}:take:notanumber`,
    "non-numeric suffixes are left intact",
  );

  const appliedTake0 = applyTakeToTTSVoiceRequest(line0, 0);
  assert.equal(appliedTake0.cacheKey, line0.cacheKey);
  assert.deepEqual(appliedTake0.cacheAliases, line0.cacheAliases, "Take 0 preserves text-hash aliases");

  const appliedTake1 = applyTakeToTTSVoiceRequest(line0, 1);
  assert.equal(appliedTake1.cacheKey, `${line0.cacheKey}:take:1`);
  assert.deepEqual(appliedTake1.cacheAliases, [], "Take 1+ drops text-hash aliases so it never collides with Take 0");

  // 2. Take lifecycle: allocate, select, rollback, remove, collectAll, clear
  let notifications = 0;
  const unsubscribe = subscribeTTSTakes(() => {
    notifications += 1;
  });
  const versionBefore = getTTSTakesSnapshotVersion();

  assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0], activeTake: 0 });
  const firstAlloc = allocateNextLineTake(line0.cacheKey);
  assert.deepEqual(firstAlloc, { nextTake: 1, previousActiveTake: 0 });
  assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0, 1], activeTake: 1 });
  assert.equal(getActiveLineTake(line0.cacheKey), 1);
  assert.equal(notifications, 1);
  assert.equal(getTTSTakesSnapshotVersion(), versionBefore + 1);

  const secondAlloc = allocateNextLineTake(line0.cacheKey);
  assert.deepEqual(secondAlloc, { nextTake: 2, previousActiveTake: 1 });
  assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0, 1, 2], activeTake: 2 });

  // Roll back uncommitted take 2 -> restores previousActiveTake (1)
  rollbackLineTake(line0.cacheKey, secondAlloc.nextTake, secondAlloc.previousActiveTake);
  assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0, 1], activeTake: 1 });

  // Switch active take back to 0, then to 1; ignore nonexistent take
  selectLineTake(line0.cacheKey, 0);
  assert.equal(getActiveLineTake(line0.cacheKey), 0);
  selectLineTake(line0.cacheKey, 99);
  assert.equal(getActiveLineTake(line0.cacheKey), 0);
  selectLineTake(line0.cacheKey, 1);
  assert.equal(getActiveLineTake(line0.cacheKey), 1);

  // applyActiveTTSTakes updates only lines with active take > 0
  const activeBatch = applyActiveTTSTakes(baseRequests);
  assert.equal(activeBatch[0]!.cacheKey, `${line0.cacheKey}:take:1`);
  assert.deepEqual(activeBatch[0]!.cacheAliases, []);
  assert.equal(activeBatch[1]!.cacheKey, line1.cacheKey);
  assert.deepEqual(activeBatch[1]!.cacheAliases, line1.cacheAliases);

  // Seed blobs for Take 0 (+ alias) and Take 1, then remove Take 1 and verify Take 0 stays cached
  const blobTake0 = new Blob(["take-0"]);
  const blobTake1 = new Blob(["take-1"]);
  await getOrCreateCachedTTSAudioBlob(line0.cacheKey, async () => blobTake0, line0.cacheAliases);
  await getOrCreateCachedTTSAudioBlob(takeCacheKey(line0.cacheKey, 1), async () => blobTake1);
  await removeLineTake(line0.cacheKey, 1, line0.cacheAliases);
  assert.equal(await getCachedTTSAudioBlob(takeCacheKey(line0.cacheKey, 1)), null, "removed take blob is deleted");
  assert.equal(await getCachedTTSAudioBlob(line0.cacheKey), blobTake0, "remaining take blob is preserved");
  assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0], activeTake: 0 });

  // Allocate two takes on line0 and one on line1, then verify collectAllTakeCacheRequests + clearLineTakes
  allocateNextLineTake(line0.cacheKey); // take 1
  allocateNextLineTake(line0.cacheKey); // take 2
  allocateNextLineTake(line1.cacheKey); // take 1
  const collected = collectAllTakeCacheRequests(baseRequests);
  const collectedKeys = collected.map((entry) => entry.cacheKey);
  assert.deepEqual(collectedKeys, [
    line0.cacheKey,
    `${line0.cacheKey}:take:1`,
    `${line0.cacheKey}:take:2`,
    line1.cacheKey,
    `${line1.cacheKey}:take:1`,
  ]);
  assert.deepEqual(collected[0]!.cacheAliases, line0.cacheAliases, "Take 0 keeps aliases in clear collection");
  assert.deepEqual(collected[3]!.cacheAliases, line1.cacheAliases);

  clearLineTakes([line0.cacheKey]);
  assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0], activeTake: 0 }, "cleared line resets to Take 0");
  assert.deepEqual(getLineTakeState(line1.cacheKey), { takes: [0, 1], activeTake: 1 }, "unrelated line keeps takes");
  clearLineTakes([line1.cacheKey]);
  unsubscribe();

  // 3. End-to-end playback + hasCachedAudio + failure rollback with FixtureAudio
  Object.defineProperty(globalThis, "Audio", { configurable: true, value: FixtureAudio });
  let synthCalls = 0;
  let failNextSynth = false;
  globalThis.fetch = async (_url, init) => {
    if (failNextSynth) {
      failNextSynth = false;
      return new Response(JSON.stringify({ error: "Upstream voice error" }), { status: 500 });
    }
    synthCalls += 1;
    const body = JSON.parse(String(init?.body)) as Record<string, string>;
    return new Response(new Blob([`synth-${synthCalls}:${body.text}`], { type: "audio/mpeg" }));
  };

  __resetTTSMemoryCacheForTests();
  __resetTTSTakesForTests();
  await ttsService.speakSequence([applyActiveTTSTakes(baseRequests)[0]!], "msg-takes-1:line:0", {
    throwOnError: true,
  });
  assert.equal(synthCalls, 1, "Take 0 synthesizes once");
  assert.equal(await ttsService.hasCachedAudio(line0), true, "Take 0 reports cached");

  const goodTake = allocateNextLineTake(line0.cacheKey);
  const take1Req = applyTakeToTTSVoiceRequest(line0, goodTake.nextTake);
  assert.equal(await ttsService.hasCachedAudio(take1Req), false, "new take is uncached before synthesis");
  await ttsService.speakSequence([take1Req], "msg-takes-1:line:0", { throwOnError: true });
  assert.equal(synthCalls, 2, "Take 1 synthesizes a fresh clip");
  assert.equal(await ttsService.hasCachedAudio(take1Req), true, "Take 1 is cached after synthesis");

  // Replaying Take 0 hits cache with no extra synthesis
  selectLineTake(line0.cacheKey, 0);
  await ttsService.speakSequence([applyTakeToTTSVoiceRequest(line0, 0)], "msg-takes-1:line:0", {
    throwOnError: true,
  });
  assert.equal(synthCalls, 2, "switching back to Take 0 replays from cache without re-synthesizing");

  // Failed synthesis for Take 2 leaves hasCachedAudio false so rollback restores Take 0
  const failedTake = allocateNextLineTake(line0.cacheKey);
  const take2Req = applyTakeToTTSVoiceRequest(line0, failedTake.nextTake);
  failNextSynth = true;
  await assert.rejects(
    () => ttsService.speakSequence([take2Req], "msg-takes-1:line:0", { throwOnError: true }),
    /Upstream voice error/,
  );
  assert.equal(await ttsService.hasCachedAudio(take2Req), false, "failed take was not cached");
  rollbackLineTake(line0.cacheKey, failedTake.nextTake, failedTake.previousActiveTake);
  assert.deepEqual(
    getLineTakeState(line0.cacheKey),
    { takes: [0, 1], activeTake: 0 },
    "rollback restores prior active take and removes the failed take",
  );

  // 4. Extracted speaker script cache round-trip + unchanged-line cache reuse on edit
  const disabledKey = computeTTSSpeakerSegmentsCacheKey({
    text: 'Mira says, "Hello."',
    config: { ...config, roleplaySpeakerExtractorEnabled: false },
    speakers: { chatName: "Tavern", characters: ["Mira"], user: "Ash", debugMode: false },
  });
  assert.equal(disabledKey, null, "extractor key is null when extractor is disabled");

  const scriptInput = {
    text: 'Mira smiles. "Welcome back!" She closes the door.',
    config,
    speakers: { chatName: "Tavern", characters: ["Mira"], user: "Ash", messageAuthor: "Mira", debugMode: false },
  };
  const computed = computeTTSSpeakerSegmentsCacheKey(scriptInput);
  assert.ok(computed, "extractor cache key is computed when enabled");
  assert.equal(await readCachedRoleplayTTSSegments(computed.speakersCacheKey), null, "uncached script reads null");

  const initialSegments: TTSRoleplaySpeakerSegment[] = [
    { kind: "narration", text: "Mira smiles." },
    { kind: "dialogue", speaker: "Mira", text: "[warmly] Welcome back!" },
    { kind: "narration", text: "She closes the door." },
  ];
  const savedInitial = await saveCachedRoleplayTTSSegments(computed.speakersCacheKey, initialSegments);
  assert.deepEqual(savedInitial, initialSegments);
  assert.deepEqual(await readCachedRoleplayTTSSegments(computed.speakersCacheKey), initialSegments);

  // Build and synthesize all 3 initial lines
  const initialRequests = withTTSVoiceRequestCacheKeys(
    buildExtractedRoleplayTTSVoiceRequests(savedInitial, config, "Mira"),
    config,
    "msg-script-1",
  );
  const callsBeforeInitialPlay = synthCalls;
  await ttsService.speakSequence(initialRequests, "msg-script-1", { throwOnError: true });
  assert.equal(synthCalls, callsBeforeInitialPlay + 3, "all three initial lines synthesize once");

  // Edit ONLY segment 1's emotion cue and save back into the same speakersCacheKey
  const editedSegments: TTSRoleplaySpeakerSegment[] = [
    initialSegments[0]!,
    { kind: "dialogue", speaker: "Mira", text: "[whispering] Welcome back!" },
    initialSegments[2]!,
  ];
  await saveCachedRoleplayTTSSegments(computed.speakersCacheKey, editedSegments);
  assert.deepEqual(await readCachedRoleplayTTSSegments(computed.speakersCacheKey), editedSegments);

  // buildMessageTTSVoiceRequests(cachedOnly: true) returns the edited segments without calling the extractor API
  const rebuilt = await buildMessageTTSVoiceRequests({
    ...scriptInput,
    fallbackSpeaker: "Mira",
    cachedOnly: true,
  });
  assert.equal(rebuilt.speakersCacheKey, computed.speakersCacheKey);
  const editedRequests = withTTSVoiceRequestCacheKeys(rebuilt.requests, config, "msg-script-1");
  assert.equal(editedRequests.length, 3);
  assert.deepEqual(
    editedRequests[0]!.cacheAliases,
    initialRequests[0]!.cacheAliases,
    "unchanged line 0 preserves its text-hash cache alias",
  );
  assert.notEqual(editedRequests[1]!.cacheKey, initialRequests[1]!.cacheKey, "edited line 1 gets a new cache key");
  assert.notDeepEqual(
    editedRequests[1]!.cacheAliases,
    initialRequests[1]!.cacheAliases,
    "edited line 1 gets a new text-hash alias",
  );
  assert.deepEqual(
    editedRequests[2]!.cacheAliases,
    initialRequests[2]!.cacheAliases,
    "unchanged line 2 preserves its text-hash cache alias",
  );

  // Playing the edited script synthesizes ONLY the 1 edited line, reusing cached audio for the 2 unchanged lines
  const callsBeforeEditedPlay = synthCalls;
  await ttsService.speakSequence(editedRequests, "msg-script-1", { throwOnError: true });
  assert.equal(
    synthCalls,
    callsBeforeEditedPlay + 1,
    "replaying after editing one line synthesizes only that edited line and reuses unchanged clips",
  );

  console.log("TTS script editor & per-line audio takes regression passed");
} finally {
  ttsService.stop();
  __resetTTSMemoryCacheForTests();
  __resetTTSTakesForTests();
  globalThis.fetch = originalFetch;
  if (originalAudio) Object.defineProperty(globalThis, "Audio", originalAudio);
  else delete (globalThis as Record<string, unknown>).Audio;
}
