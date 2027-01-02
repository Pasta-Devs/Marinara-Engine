// Behavioral regression for #10313: edited TTS emotion scripts and per-line audio takes.
import assert from "node:assert/strict";
import { ttsConfigSchema, type TTSRoleplaySpeakerSegment } from "../../../packages/shared/src/types/tts.js";
import {
  __resetTTSMemoryCacheForTests,
  deleteCachedTTSAudioKeys,
  getCachedTTSAudioBlob,
  getOrCreateCachedTTSAudioBlob,
  setCachedTTSAudioBlob,
  ttsRequestCacheKey,
} from "../../../packages/client/src/lib/tts-audio-cache.js";
import {
  __resetTTSTakesForTests,
  allocateNextLineTake,
  allocateNextLineTakes,
  applyActiveTTSTakes,
  applyTakeToTTSVoiceRequest,
  clearLineTakes,
  clearLineTakesForMessage,
  collectAllTakeCacheRequests,
  getActiveLineTake,
  getLineTakeState,
  removeEarlierLineTake,
  selectEarlierLineTake,
  getTTSTakesSnapshotVersion,
  migrateLineTakesForRequests,
  removeLineTake,
  rollbackLineTake,
  selectLineTake,
  stripTakeFromCacheKey,
  subscribeTTSTakes,
  takeCacheKey,
} from "../../../packages/client/src/lib/tts-audio-takes.js";
import {
  roleplaySoundCuePlaces,
  placeRoleplaySoundCues,
} from "../../../packages/client/src/lib/roleplay-tts-sounds.js";
import { roleplayPersonaWhispers } from "../../../packages/client/src/lib/roleplay-tts-whispers.js";
import { getTTSAutoplayRevision } from "../../../packages/client/src/lib/tts-autoplay.js";
import { buildTTSVoiceRequests, withTTSVoiceRequestCacheKeys } from "../../../packages/client/src/lib/tts-dialogue.js";
import {
  __resetEditedTTSScriptsForTests,
  buildExtractedRoleplayTTSVoiceRequests,
  buildExtractedRoleplayTTSVoiceRequestsWithOrigins,
  buildMessageTTSVoiceRequests,
  computeTTSSpeakerSegmentsCacheKey,
  keyTTSRequestsWithOrigins,
  mapTTSRequestOrigins,
  readCachedRoleplayTTSSegments,
  saveCachedRoleplayTTSSegments,
  extractRoleplayTTSSpeakers,
} from "../../../packages/client/src/lib/tts-roleplay-speaker-extractor.js";
import { withRoleplayTTSParagraphs } from "../../../packages/client/src/lib/roleplay-vn-tts.js";
import { ttsService } from "../../../packages/client/src/lib/tts-service.js";
import { runNamedCases } from "../fixtures/named-cases.js";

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

const config = ttsConfigSchema.parse({
  source: "openai",
  voice: "alloy",
  roleplaySpeakerExtractorEnabled: true,
  roleplaySpeakerExtractorEmotionsEnabled: true,
});

function createBaseRequests(messageId = "msg-takes-1") {
  return withTTSVoiceRequestCacheKeys(
    [
      { text: "[softly] Good evening.", speaker: "Mira", voice: "alloy" },
      { text: "She sets the lantern down.", speaker: "Narrator", voice: "alloy" },
    ],
    config,
    messageId,
  );
}

const WHISPER_REPLY = 'Mira leans closer. "Stay here." She walks to the door.';

/** The place the server saves for a command written before `next`: its offset and the text that leads up to it. */
function placeBefore(content: string, next: string) {
  const contentOffset = content.indexOf(next);
  return { contentOffset, contentAnchor: contentOffset ? content.slice(0, contentOffset) : content };
}

/** A Roleplay reply by Mira with the command activity the server saves for each whisper, at `before` in its text. */
function replyWithWhispers(
  content: string,
  whispers: Array<{ to: string; text: string; before?: string; kind?: "persona" | "character" }>,
) {
  return {
    id: "msg-whisper",
    role: "assistant",
    content,
    extra: {
      roleplayCommandActivity: whispers.map(({ to, text, before, kind = "persona" }) => ({
        command: { type: "whisper", character: to, text },
        raw: "[whisper]",
        whisperRecipient: { id: to, kind },
        ...(before ? placeBefore(content, before) : {}),
      })),
    },
  };
}

function standardLines(message: ReturnType<typeof replyWithWhispers>, options: { dialogueOnly?: boolean } = {}) {
  const lineConfig = { ...config, roleplaySpeakerExtractorEnabled: false, ...options };
  const whispers = roleplayPersonaWhispers(message.content, message, "ash");
  return withTTSVoiceRequestCacheKeys(
    buildTTSVoiceRequests(message.content, lineConfig, "Mira", null, undefined, null, undefined, undefined, whispers),
    lineConfig,
    message.id,
  );
}

async function withMockAudioAndFetch(
  fn: (ctx: { getSynthCalls: () => number; setFailNextSynth: (fail: boolean) => void }) => Promise<void>,
) {
  const originalAudio = Object.getOwnPropertyDescriptor(globalThis, "Audio");
  const originalFetch = globalThis.fetch;
  let synthCalls = 0;
  let failNextSynth = false;

  Object.defineProperty(globalThis, "Audio", { configurable: true, value: FixtureAudio });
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
  __resetEditedTTSScriptsForTests();
  try {
    await fn({
      getSynthCalls: () => synthCalls,
      setFailNextSynth: (fail) => {
        failNextSynth = fail;
      },
    });
  } finally {
    ttsService.stop();
    __resetTTSMemoryCacheForTests();
    __resetTTSTakesForTests();
    __resetEditedTTSScriptsForTests();
    globalThis.fetch = originalFetch;
    if (originalAudio) Object.defineProperty(globalThis, "Audio", originalAudio);
    else delete (globalThis as Record<string, unknown>).Audio;
  }
}

await runNamedCases([
  {
    name: "Take 0 vs Take 1+ cache keys and alias handling",
    run: () => {
      __resetTTSMemoryCacheForTests();
      __resetTTSTakesForTests();
      const [line0] = createBaseRequests();
      assert.ok(line0);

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
      assert.deepEqual(
        appliedTake1.cacheAliases,
        [],
        "Take 1+ drops text-hash aliases so it never collides with Take 0",
      );
    },
  },
  {
    name: "Take store lifecycle: allocate, select, rollback, remove, collectAll, clear",
    run: async () => {
      __resetTTSMemoryCacheForTests();
      __resetTTSTakesForTests();
      const baseRequests = createBaseRequests();
      const line0 = baseRequests[0]!;
      const line1 = baseRequests[1]!;

      let notifications = 0;
      const unsubscribe = subscribeTTSTakes(() => {
        notifications += 1;
      });
      try {
        const versionBefore = getTTSTakesSnapshotVersion();

        assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0], activeTake: 0 });
        const firstAlloc = allocateNextLineTake(line0.cacheKey);
        assert.deepEqual(firstAlloc, { nextTake: 1, previousActiveTake: 0, previousActiveEarlier: undefined });
        assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0, 1], activeTake: 1 });
        assert.equal(getActiveLineTake(line0.cacheKey), 1);
        assert.equal(notifications, 1);
        assert.equal(getTTSTakesSnapshotVersion(), versionBefore + 1);

        const secondAlloc = allocateNextLineTake(line0.cacheKey);
        assert.deepEqual(secondAlloc, { nextTake: 2, previousActiveTake: 1, previousActiveEarlier: undefined });
        assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0, 1, 2], activeTake: 2 });

        rollbackLineTake(line0.cacheKey, secondAlloc.nextTake, secondAlloc.previousActiveTake);
        assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0, 1], activeTake: 1 });

        selectLineTake(line0.cacheKey, 0);
        assert.equal(getActiveLineTake(line0.cacheKey), 0);
        selectLineTake(line0.cacheKey, 99);
        assert.equal(getActiveLineTake(line0.cacheKey), 0);
        selectLineTake(line0.cacheKey, 1);
        assert.equal(getActiveLineTake(line0.cacheKey), 1);

        const activeBatch = applyActiveTTSTakes(baseRequests);
        assert.equal(activeBatch[0]!.cacheKey, `${line0.cacheKey}:take:1`);
        assert.deepEqual(activeBatch[0]!.cacheAliases, []);
        assert.equal(activeBatch[1]!.cacheKey, line1.cacheKey);
        assert.deepEqual(activeBatch[1]!.cacheAliases, line1.cacheAliases);

        const blobTake0 = new Blob(["take-0"]);
        const blobTake1 = new Blob(["take-1"]);
        await getOrCreateCachedTTSAudioBlob(line0.cacheKey, async () => blobTake0, line0.cacheAliases);
        await getOrCreateCachedTTSAudioBlob(takeCacheKey(line0.cacheKey, 1), async () => blobTake1);
        await removeLineTake(line0.cacheKey, 1, line0.cacheAliases);
        assert.equal(
          await getCachedTTSAudioBlob(takeCacheKey(line0.cacheKey, 1)),
          null,
          "removed take blob is deleted",
        );
        assert.equal(await getCachedTTSAudioBlob(line0.cacheKey), blobTake0, "remaining take blob is preserved");
        assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0], activeTake: 0 });

        allocateNextLineTake(line0.cacheKey); // take 1
        allocateNextLineTake(line0.cacheKey); // take 2
        allocateNextLineTake(line1.cacheKey); // take 1
        const collected = collectAllTakeCacheRequests(baseRequests);
        assert.deepEqual(
          collected.map((entry) => entry.cacheKey),
          [
            line0.cacheKey,
            `${line0.cacheKey}:take:1`,
            `${line0.cacheKey}:take:2`,
            line1.cacheKey,
            `${line1.cacheKey}:take:1`,
          ],
        );
        assert.deepEqual(collected[0]!.cacheAliases, line0.cacheAliases);
        assert.deepEqual(collected[3]!.cacheAliases, line1.cacheAliases);

        clearLineTakes([line0.cacheKey]);
        assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0], activeTake: 0 });
        assert.deepEqual(getLineTakeState(line1.cacheKey), { takes: [0, 1], activeTake: 1 });
        clearLineTakes([line1.cacheKey]);
      } finally {
        unsubscribe();
        __resetTTSMemoryCacheForTests();
        __resetTTSTakesForTests();
      }
    },
  },
  {
    name: "Playback caches takes, replays Take 0 without re-synthesizing, and rolls back failed takes",
    run: async () => {
      await withMockAudioAndFetch(async ({ getSynthCalls, setFailNextSynth }) => {
        const baseRequests = createBaseRequests();
        const line0 = baseRequests[0]!;

        await ttsService.speakSequence([applyActiveTTSTakes(baseRequests)[0]!], "msg-takes-1:line:0", {
          throwOnError: true,
        });
        assert.equal(getSynthCalls(), 1, "Take 0 synthesizes once");
        assert.equal(await ttsService.hasCachedAudio(line0), true, "Take 0 reports cached");

        const goodTake = allocateNextLineTake(line0.cacheKey);
        const take1Req = applyTakeToTTSVoiceRequest(line0, goodTake.nextTake);
        assert.equal(await ttsService.hasCachedAudio(take1Req), false, "new take is uncached before synthesis");
        await ttsService.speakSequence([take1Req], "msg-takes-1:line:0", { throwOnError: true });
        assert.equal(getSynthCalls(), 2, "Take 1 synthesizes a fresh clip");
        assert.equal(await ttsService.hasCachedAudio(take1Req), true, "Take 1 is cached after synthesis");

        selectLineTake(line0.cacheKey, 0);
        await ttsService.speakSequence([applyTakeToTTSVoiceRequest(line0, 0)], "msg-takes-1:line:0", {
          throwOnError: true,
        });
        assert.equal(getSynthCalls(), 2, "switching back to Take 0 replays from cache without re-synthesizing");

        const failedTake = allocateNextLineTake(line0.cacheKey);
        const take2Req = applyTakeToTTSVoiceRequest(line0, failedTake.nextTake);
        setFailNextSynth(true);
        await assert.rejects(
          () => ttsService.speakSequence([take2Req], "msg-takes-1:line:0", { throwOnError: true }),
          /Upstream voice error/,
        );
        assert.equal(await ttsService.hasCachedAudio(take2Req), false, "failed take was not cached");
        rollbackLineTake(line0.cacheKey, failedTake.nextTake, failedTake.previousActiveTake);
        assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0, 1], activeTake: 0 });
      });
    },
  },
  {
    name: "Edited speaker script reuses unchanged clips and survives Clear cached voice",
    run: async () => {
      await withMockAudioAndFetch(async ({ getSynthCalls }) => {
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
        const fetchAudio = globalThis.fetch;
        const paths: string[] = [];
        try {
          globalThis.fetch = async (url, init) => {
            paths.push(String(url));
            if (!init?.body)
              return Response.json([
                { characterId: "mira", name: "Alias" },
                { characterId: "npc-1", name: " mira " },
                { characterId: "npc-2", name: "Suzu", thoughts: "private" },
                { characterId: "npc-3", name: "Suzu" },
              ]);
            const body = JSON.parse(String(init.body));
            assert.deepEqual(body.characters, ["Mira", "Disabled card", "Suzu"]);
            assert.ok(!("scene" in body) && !String(init.body).includes("private"));
            return Response.json({ segments: [] });
          };
          await extractRoleplayTTSSpeakers({
            message: scriptInput.text,
            group: "Tavern",
            user: "Ash",
            debugMode: false,
            characters: ["Mira", "Disabled card"],
            scene: { chatId: "room", messageId: "reply", swipeIndex: 2, cardIds: ["mira", "disabled"] },
          });
          assert.ok(paths[0]?.endsWith("/chats/room/messages/reply/scene-characters?swipeIndex=2"));
          assert.ok(paths[1]?.endsWith("/tts/roleplay-speaker-extractor"));
        } finally {
          globalThis.fetch = fetchAudio;
        }
        const tagged = computeTTSSpeakerSegmentsCacheKey({
          ...scriptInput,
          text: '<speaker="Mira">"Hi!"</speaker>',
        });
        assert.ok(tagged);
        const previousKey = tagged.speakersCacheKey.replace("tagged-v3:", "");
        assert.notEqual(previousKey, tagged.speakersCacheKey);
        await saveCachedRoleplayTTSSegments(previousKey, [{ kind: "narration", text: "</speaker>" }], {
          userEdited: false,
        });
        assert.equal(await readCachedRoleplayTTSSegments(tagged.speakersCacheKey), null);
        const edited = await saveCachedRoleplayTTSSegments(previousKey, [
          { kind: "dialogue", speaker: "Mira", text: "My edit" },
        ]);
        assert.deepEqual(await readCachedRoleplayTTSSegments(tagged.speakersCacheKey), edited);
        const computed = computeTTSSpeakerSegmentsCacheKey(scriptInput);
        assert.ok(computed, "extractor cache key is computed when enabled");
        assert.equal(
          await readCachedRoleplayTTSSegments(computed.speakersCacheKey),
          null,
          "uncached script reads null",
        );

        const initialSegments: TTSRoleplaySpeakerSegment[] = [
          { kind: "narration", text: "Mira smiles." },
          { kind: "dialogue", speaker: "Mira", text: "[warmly] Welcome back!" },
          { kind: "narration", text: "She closes the door." },
        ];
        const savedExtracted = await saveCachedRoleplayTTSSegments(computed.speakersCacheKey, initialSegments, {
          userEdited: false,
        });
        assert.deepEqual(savedExtracted, initialSegments);
        assert.deepEqual(await readCachedRoleplayTTSSegments(computed.speakersCacheKey), initialSegments);

        const initialRequests = withTTSVoiceRequestCacheKeys(
          buildExtractedRoleplayTTSVoiceRequests(savedExtracted, config, "Mira"),
          config,
          "msg-script-1",
        );
        await ttsService.speakSequence(initialRequests, "msg-script-1", { throwOnError: true });
        assert.equal(getSynthCalls(), 3, "all three initial lines synthesize once");

        const editedSegments: TTSRoleplaySpeakerSegment[] = [
          initialSegments[0]!,
          { kind: "dialogue", speaker: "Mira", text: "[whispering] Welcome back!" },
          initialSegments[2]!,
        ];
        await saveCachedRoleplayTTSSegments(computed.speakersCacheKey, editedSegments, { userEdited: true });
        assert.deepEqual(await readCachedRoleplayTTSSegments(computed.speakersCacheKey), editedSegments);

        const rebuilt = await buildMessageTTSVoiceRequests({
          ...scriptInput,
          fallbackSpeaker: "Mira",
          cachedOnly: true,
        });
        assert.equal(rebuilt.speakersCacheKey, computed.speakersCacheKey);
        const editedRequests = withTTSVoiceRequestCacheKeys(rebuilt.requests, config, "msg-script-1");
        assert.equal(editedRequests.length, 3);
        assert.deepEqual(editedRequests[0]!.cacheAliases, initialRequests[0]!.cacheAliases);
        assert.notEqual(editedRequests[1]!.cacheKey, initialRequests[1]!.cacheKey);
        assert.deepEqual(editedRequests[2]!.cacheAliases, initialRequests[2]!.cacheAliases);

        const callsBeforeEditedPlay = getSynthCalls();
        await ttsService.speakSequence(editedRequests, "msg-script-1", { throwOnError: true });
        assert.equal(
          getSynthCalls(),
          callsBeforeEditedPlay + 1,
          "replaying after editing one line synthesizes only that edited line and reuses unchanged clips",
        );

        // Clear cached voice deletes speakersCacheKey + clips, but preserves manual user script edits.
        await ttsService.clearCachedAudio([
          ...collectAllTakeCacheRequests(editedRequests),
          { cacheKey: computed.speakersCacheKey },
        ]);
        assert.deepEqual(
          await readCachedRoleplayTTSSegments(computed.speakersCacheKey),
          editedSegments,
          "Clear cached voice preserves user-edited speaker scripts",
        );
        const afterClear = await buildMessageTTSVoiceRequests({
          ...scriptInput,
          fallbackSpeaker: "Mira",
          cachedOnly: true,
        });
        assert.equal(afterClear.requests[1]?.text, "[whispering] Welcome back!");

        // Explicit re-extraction replaces the manual edit with fresh auto-extracted segments.
        await saveCachedRoleplayTTSSegments(computed.speakersCacheKey, initialSegments, { userEdited: false });
        assert.deepEqual(await readCachedRoleplayTTSSegments(computed.speakersCacheKey), initialSegments);
        await deleteCachedTTSAudioKeys([computed.speakersCacheKey]);
        assert.equal(
          await readCachedRoleplayTTSSegments(computed.speakersCacheKey),
          null,
          "clearing auto-extracted script forgets it when no manual edit exists",
        );
      });
    },
  },
  {
    name: "Saving a script migrates unchanged lines' takes and audio across shifted indices",
    run: async () => {
      __resetTTSMemoryCacheForTests();
      __resetTTSTakesForTests();
      try {
        const beforeRequests = withTTSVoiceRequestCacheKeys(
          [
            { text: "Line A", speaker: "Mira", voice: "alloy" },
            { text: "Line B", speaker: "Mira", voice: "alloy" },
          ],
          config,
          "msg-shift-1",
        );
        const reqB = beforeRequests[1]!;
        const alloc = allocateNextLineTake(reqB.cacheKey);
        assert.equal(alloc.nextTake, 1);
        const take1Blob = new Blob(["line-b-take-1"]);
        const identity = "openai:alloy";
        const qualifiedOldKey = ttsRequestCacheKey(takeCacheKey(reqB.cacheKey, 1), identity);
        await setCachedTTSAudioBlob(qualifiedOldKey, take1Blob);

        // Remove Line A -> Line B moves from index 1 to index 0.
        const afterRequests = withTTSVoiceRequestCacheKeys(
          [{ text: "Line B", speaker: "Mira", voice: "alloy" }],
          config,
          "msg-shift-1",
        );
        const shiftedB = afterRequests[0]!;
        assert.notEqual(shiftedB.cacheKey, reqB.cacheKey, "index shift produces a new base key");

        await migrateLineTakesForRequests(beforeRequests, afterRequests);

        assert.deepEqual(
          getLineTakeState(shiftedB.cacheKey),
          { takes: [0, 1], activeTake: 1 },
          "shifted unchanged line keeps its take inventory and active take selection",
        );
        const qualifiedNewKey = ttsRequestCacheKey(takeCacheKey(shiftedB.cacheKey, 1), identity);
        assert.equal(
          await getCachedTTSAudioBlob(qualifiedNewKey),
          take1Blob,
          "identity-qualified Take 1 audio blob moves to the shifted key",
        );
        assert.equal(
          await getCachedTTSAudioBlob(qualifiedOldKey),
          null,
          "old identity-qualified take key is cleaned up after migration",
        );
      } finally {
        __resetTTSMemoryCacheForTests();
        __resetTTSTakesForTests();
      }
    },
  },
  {
    name: "setCachedTTSAudioBlob invalidates an older in-flight getOrCreateCachedTTSAudioBlob write",
    run: async () => {
      __resetTTSMemoryCacheForTests();
      try {
        const key = "tts-speaker-segments-v1:race-check";
        let signalCreatorStarted!: () => void;
        const creatorStarted = new Promise<void>((resolve) => {
          signalCreatorStarted = resolve;
        });
        let releaseInFlight!: (blob: Blob) => void;
        const pendingCreate = new Promise<Blob>((resolve) => {
          releaseInFlight = resolve;
        });

        const inFlightPromise = getOrCreateCachedTTSAudioBlob(key, () => {
          signalCreatorStarted();
          return pendingCreate;
        });
        // Wait until create() is actually running before the user replacement lands.
        await creatorStarted;

        const replacementBlob = new Blob(['{"segments":[{"kind":"narration","text":"Edited"}]}']);
        await setCachedTTSAudioBlob(key, replacementBlob);

        const staleBlob = new Blob(['{"segments":[{"kind":"narration","text":"Stale"}]}']);
        releaseInFlight(staleBlob);
        await inFlightPromise;

        assert.equal(
          await getCachedTTSAudioBlob(key),
          replacementBlob,
          "older in-flight write must not overwrite a newer replacement",
        );
      } finally {
        __resetTTSMemoryCacheForTests();
      }
    },
  },
  {
    name: "Batch take allocation preserves all 301 lines and coordinated eviction deletes evicted take audio",
    run: async () => {
      __resetTTSMemoryCacheForTests();
      __resetTTSTakesForTests();
      try {
        // Seed an older line with a cached Take 1 audio clip first.
        const oldKey = "chat-voice-line-v2:old-msg:0:hash-old";
        allocateNextLineTake(oldKey);
        await setCachedTTSAudioBlob(takeCacheKey(oldKey, 1), new Blob(["old-take-1"]));

        // Allocate takes for a 301-line script in one batch -> none of the 301 lines may be evicted.
        const scriptKeys = Array.from({ length: 301 }, (_, idx) => `chat-voice-line-v2:big-msg:${idx}:hash-${idx}`);
        const batch = allocateNextLineTakes(scriptKeys);
        assert.equal(batch.length, 301);
        assert.deepEqual(
          getLineTakeState(scriptKeys[0]!),
          { takes: [0, 1], activeTake: 1 },
          "first line of a 301-line script keeps its take metadata",
        );
        assert.deepEqual(
          getLineTakeState(scriptKeys[300]!),
          { takes: [0, 1], activeTake: 1 },
          "last line of a 301-line script keeps its take metadata",
        );

        // Wait a microtask for coordinated audio eviction on oldKey.
        await Promise.resolve();
        assert.deepEqual(
          getLineTakeState(oldKey),
          { takes: [0], activeTake: 0 },
          "older unprotected line beyond cap is evicted",
        );
        assert.equal(
          await getCachedTTSAudioBlob(takeCacheKey(oldKey, 1)),
          null,
          "evicted line's Take 1 audio blob is deleted together with its metadata",
        );
      } finally {
        __resetTTSMemoryCacheForTests();
        __resetTTSTakesForTests();
      }
    },
  },
  {
    name: "Dialogue segment tone is forwarded into voice requests and cache keys",
    run: () => {
      const whisperSegments: TTSRoleplaySpeakerSegment[] = [
        { kind: "dialogue", speaker: "Mira", text: "Stay close.", tone: "whispered" },
      ];
      const urgentSegments: TTSRoleplaySpeakerSegment[] = [
        { kind: "dialogue", speaker: "Mira", text: "Stay close.", tone: "urgent" },
      ];
      const whisperReqs = withTTSVoiceRequestCacheKeys(
        buildExtractedRoleplayTTSVoiceRequests(whisperSegments, config, "Mira"),
        config,
        "msg-tone-1",
      );
      const urgentReqs = withTTSVoiceRequestCacheKeys(
        buildExtractedRoleplayTTSVoiceRequests(urgentSegments, config, "Mira"),
        config,
        "msg-tone-1",
      );

      assert.equal(whisperReqs[0]?.tone, "whispered");
      assert.equal(urgentReqs[0]?.tone, "urgent");
      assert.notEqual(
        whisperReqs[0]?.cacheKey,
        urgentReqs[0]?.cacheKey,
        "changing tone produces a distinct voice request cache key",
      );
    },
  },
  {
    name: "Manual edited speaker scripts survive audio cache eviction and fail loudly when browser storage throws",
    run: async () => {
      __resetTTSMemoryCacheForTests();
      __resetEditedTTSScriptsForTests();
      const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
      const backing = new Map<string, string>();
      let throwOnWrite = false;

      const mockLocalStorage = {
        getItem: (key: string) => backing.get(key) ?? null,
        setItem: (key: string, value: string) => {
          if (throwOnWrite) {
            throw new Error("QuotaExceededError");
          }
          backing.set(key, value);
        },
        removeItem: (key: string) => {
          backing.delete(key);
        },
      };

      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: { localStorage: mockLocalStorage },
      });

      try {
        const key = "tts-speaker-segments-v1:non-evictable";
        const edited: TTSRoleplaySpeakerSegment[] = [
          { kind: "dialogue", speaker: "Mira", text: "[quietly] Hold the lantern.", tone: "soft" },
        ];
        await saveCachedRoleplayTTSSegments(key, edited, { userEdited: true });

        // Overflow the 150-entry audio memory cache with unrelated clips.
        for (let i = 0; i < 165; i += 1) {
          await setCachedTTSAudioBlob(`chat-voice-line-v2:flood:${i}:hash`, new Blob([`clip-${i}`]));
        }

        assert.deepEqual(
          await readCachedRoleplayTTSSegments(key),
          edited,
          "manual edited script survives audio cache eviction",
        );

        throwOnWrite = true;
        await assert.rejects(
          () => saveCachedRoleplayTTSSegments(key, [{ kind: "narration", text: "Should fail." }], { userEdited: true }),
          /QuotaExceededError/,
          "failed persistent write for manual script throws instead of silently succeeding",
        );
      } finally {
        __resetTTSMemoryCacheForTests();
        __resetEditedTTSScriptsForTests();
        if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
        else delete (globalThis as Record<string, unknown>).window;
      }
    },
  },
  {
    name: "A changed line keeps its recorded takes, and gets them back as its own when it is changed back",
    run: async () => {
      __resetTTSMemoryCacheForTests();
      __resetTTSTakesForTests();
      try {
        const keyed = (text: string, voice: string) =>
          withTTSVoiceRequestCacheKeys(
            [{ text, speaker: "Mira", characterId: "mira", voice }],
            config,
            "msg-earlier-1",
          );
        const change = (from: ReturnType<typeof keyed>, to: ReturnType<typeof keyed>) =>
          migrateLineTakesForRequests(from, to, { originIndices: [0], purgeObsolete: true });
        const original = keyed("Yes.", "alloy");
        const edited = keyed("Oh, yes.", "alloy");
        const revoiced = keyed("Oh, yes.", "nova");
        const key = original[0]!.cacheKey;
        allocateNextLineTake(key);
        const first = new Blob(["first"]);
        const second = new Blob(["second"]);
        await setCachedTTSAudioBlob(key, first);
        await setCachedTTSAudioBlob(takeCacheKey(key, 1), second);

        // Two quick changes in a row. The edited text was never read, so it leaves no take behind.
        await Promise.all([change(original, edited), change(edited, revoiced)]);
        assert.deepEqual(
          getLineTakeState(revoiced[0]!.cacheKey).earlier?.map((take) => [take.text, take.voice]),
          [
            ["Yes.", "alloy"],
            ["Yes.", "alloy"],
          ],
        );
        assert.equal(applyActiveTTSTakes(revoiced)[0]!.cacheKey, revoiced[0]!.cacheKey, "the new version plays");
        assert.equal(await getCachedTTSAudioBlob(takeCacheKey(key, 1)), second, "the old audio is still there");

        selectEarlierLineTake(revoiced[0]!.cacheKey, takeCacheKey(key, 1));
        // The line may belong to someone else by now; the old take stays Mira's.
        const played = applyActiveTTSTakes([{ ...revoiced[0]!, speaker: "Ash", characterId: "ash" }])[0]!;
        assert.deepEqual(
          [played.text, played.voice, played.speaker, played.characterId, played.cacheKey],
          ["Yes.", "alloy", "Mira", "mira", takeCacheKey(key, 1)],
        );

        await change(revoiced, original);
        assert.deepEqual(getLineTakeState(key), { takes: [0, 1], activeTake: 1 }, "changed back: its own takes again");

        // Line 1 takes over the words of line 0, which is gone: line 0's takes are not line 1's.
        const other = withTTSVoiceRequestCacheKeys(
          [{ text: "Yes.", speaker: "Mira", voice: "alloy" }, { text: "No." }],
          config,
          "msg-earlier-2",
        );
        const taken = withTTSVoiceRequestCacheKeys(
          [{ text: "Yes.", speaker: "Mira", voice: "alloy" }],
          config,
          "msg-earlier-2",
        );
        allocateNextLineTake(other[0]!.cacheKey);
        await setCachedTTSAudioBlob(other[1]!.cacheKey, new Blob(["no"]));
        await migrateLineTakesForRequests(other, taken, { originIndices: [1], purgeObsolete: true });
        const takenState = getLineTakeState(taken[0]!.cacheKey);
        assert.deepEqual([takenState.takes, takenState.earlier?.map((take) => take.text)], [[0], ["No."]]);
        // As read back from storage, where unset fields are gone: the old take must not borrow the new line's.
        delete takenState.earlier![0]!.voice;
        delete takenState.earlier![0]!.speaker;
        selectEarlierLineTake(taken[0]!.cacheKey, other[1]!.cacheKey);
        const borrowed = applyActiveTTSTakes(taken)[0]!;
        assert.deepEqual([borrowed.text, borrowed.voice, borrowed.speaker], ["No.", undefined, undefined]);

        await change(original, edited);
        await removeEarlierLineTake(edited[0]!.cacheKey, key);
        assert.equal(await getCachedTTSAudioBlob(key), null);
        assert.equal(getLineTakeState(edited[0]!.cacheKey).earlier?.length, 1);
        await clearLineTakesForMessage("msg-earlier-1");
        assert.equal(await getCachedTTSAudioBlob(takeCacheKey(key, 1)), null, "clearing the message clears old takes");
        assert.deepEqual(getLineTakeState(edited[0]!.cacheKey), { takes: [0], activeTake: 0 });
      } finally {
        __resetTTSMemoryCacheForTests();
        __resetTTSTakesForTests();
      }
    },
  },
  {
    name: "Earlier takes that go, over the limit or with their line, take their audio along",
    run: async () => {
      __resetTTSMemoryCacheForTests();
      __resetTTSTakesForTests();
      try {
        const keyed = (texts: string[], messageId: string) =>
          withTTSVoiceRequestCacheKeys(
            texts.map((text) => ({ text, speaker: "Mira", voice: "alloy" })),
            config,
            messageId,
          );
        const record = async (request: ReturnType<typeof keyed>[number]) => {
          const blob = new Blob([request.text]);
          for (const key of [request.cacheKey, ...request.cacheAliases!]) await setCachedTTSAudioBlob(key, blob);
        };
        const isCached = async (request: ReturnType<typeof keyed>[number]) =>
          Promise.all(
            [request.cacheKey, ...request.cacheAliases!].map(async (key) => Boolean(await getCachedTTSAudioBlob(key))),
          );

        // Twenty-two recorded versions of one line: the two oldest are over the limit of twenty.
        const versions = Array.from({ length: 23 }, (_, index) => keyed([`Version ${index}.`], "msg-limit"));
        for (let index = 0; index < 22; index += 1) {
          await record(versions[index]![0]!);
          await migrateLineTakesForRequests(versions[index]!, versions[index + 1]!, { originIndices: [0] });
        }
        assert.equal(getLineTakeState(versions[22]![0]!.cacheKey).earlier?.length, 20);
        assert.deepEqual(
          [await isCached(versions[1]![0]!), await isCached(versions[2]![0]!)],
          [
            [false, false],
            [true, true],
          ],
        );

        // Both lines once said "Yes." The removed one takes its earlier take along; the other still plays that text.
        const before = keyed(["Yes.", "Well.", "Yes."], "msg-purge");
        const edited = keyed(["Oh.", "Hm.", "Yes."], "msg-purge");
        for (const request of before) await record(request);
        await migrateLineTakesForRequests(before, edited, { originIndices: [0, 1, 2], purgeObsolete: true });
        const left = keyed(["Yes."], "msg-purge");
        await migrateLineTakesForRequests(edited, left, { originIndices: [2], purgeObsolete: true });
        assert.deepEqual(await isCached(before[1]!), [false, false], "the recording is gone under every name");
        assert.ok(await getCachedTTSAudioBlob(left[0]!.cacheAliases![0]!), "the line that stays keeps its clip");

        // Two lines share one recording, and both have it as an earlier take. Removing one leaves it to the other.
        const twins = keyed(["Right.", "Right."], "msg-shared");
        await record(twins[0]!);
        const changed = keyed(["Oh.", "Hm."], "msg-shared");
        await migrateLineTakesForRequests(twins, changed, { originIndices: [0, 1], purgeObsolete: true });
        const one = keyed(["Hm."], "msg-shared");
        await migrateLineTakesForRequests(changed, one, { originIndices: [1], purgeObsolete: true });
        assert.equal(getLineTakeState(one[0]!.cacheKey).earlier?.length, 1);
        assert.ok(await getCachedTTSAudioBlob(twins[1]!.cacheAliases![0]!), "its earlier take still plays");
      } finally {
        __resetTTSMemoryCacheForTests();
        __resetTTSTakesForTests();
      }
    },
  },
  {
    name: "Repeated identical lines migrate takes via originIndices and purge obsolete takes",
    run: async () => {
      __resetTTSMemoryCacheForTests();
      __resetTTSTakesForTests();
      try {
        const beforeRequests = withTTSVoiceRequestCacheKeys(
          [
            { text: "Yes.", speaker: "Mira", voice: "alloy" },
            { text: "Yes.", speaker: "Mira", voice: "alloy" },
            { text: "Goodbye.", speaker: "Mira", voice: "alloy" },
          ],
          config,
          "msg-dup-1",
        );
        const row0 = beforeRequests[0]!;
        const row1 = beforeRequests[1]!;
        const row2 = beforeRequests[2]!;

        // Row 1 has Take 1; Row 2 has Take 1 (and will be edited/deleted).
        allocateNextLineTake(row1.cacheKey);
        allocateNextLineTake(row2.cacheKey);
        const row1Take1Blob = new Blob(["row1-take-1"]);
        const row2Take1Blob = new Blob(["row2-take-1"]);
        await setCachedTTSAudioBlob(takeCacheKey(row1.cacheKey, 1), row1Take1Blob);
        await setCachedTTSAudioBlob(takeCacheKey(row2.cacheKey, 1), row2Take1Blob);

        // User deletes row 0 and row 2 -> surviving row 0 originated from row 1.
        const afterRequests = withTTSVoiceRequestCacheKeys(
          [{ text: "Yes.", speaker: "Mira", voice: "alloy" }],
          config,
          "msg-dup-1",
        );
        const surviving = afterRequests[0]!;
        assert.equal(surviving.cacheKey, row0.cacheKey, "surviving identical line now occupies index 0's cacheKey");

        await migrateLineTakesForRequests(beforeRequests, afterRequests, {
          originIndices: [1],
          purgeObsolete: true,
        });

        assert.deepEqual(
          getLineTakeState(surviving.cacheKey),
          { takes: [0, 1], activeTake: 1 },
          "row 1's takes migrate unambiguously onto surviving row 0",
        );
        assert.equal(
          await getCachedTTSAudioBlob(takeCacheKey(surviving.cacheKey, 1)),
          row1Take1Blob,
          "row 1's Take 1 audio blob moves onto surviving row 0",
        );
        assert.deepEqual(
          getLineTakeState(row2.cacheKey),
          { takes: [0], activeTake: 0 },
          "deleted row 2's take metadata is purged",
        );
        assert.equal(
          await getCachedTTSAudioBlob(takeCacheKey(row2.cacheKey, 1)),
          null,
          "deleted row 2's Take 1 audio blob is purged",
        );
      } finally {
        __resetTTSMemoryCacheForTests();
        __resetTTSTakesForTests();
      }
    },
  },
  {
    name: "rollbackLineTake preserves a newer user selection and clearLineTakesForMessage clears earlier script versions",
    run: async () => {
      __resetTTSMemoryCacheForTests();
      __resetTTSTakesForTests();
      try {
        const [line0] = createBaseRequests("msg-rollback-1");
        assert.ok(line0);
        allocateNextLineTake(line0.cacheKey); // take 1
        const pending = allocateNextLineTake(line0.cacheKey); // take 2, previousActiveTake = 1
        assert.equal(pending.nextTake, 2);

        // User manually switches to Take 0 while Take 2 is still generating.
        selectLineTake(line0.cacheKey, 0);
        rollbackLineTake(line0.cacheKey, pending.nextTake, pending.previousActiveTake);
        assert.deepEqual(
          getLineTakeState(line0.cacheKey),
          { takes: [0, 1], activeTake: 0 },
          "rolling back a non-active failed take keeps the user's current active take",
        );

        // Seed an earlier script version's key for the same message plus another message's key.
        const staleVersionKey = "chat-voice-line-v2:msg-rollback-1:4:old-hash";
        const otherMessageKey = "chat-voice-line-v2:msg-other:0:other-hash";
        allocateNextLineTake(staleVersionKey);
        allocateNextLineTake(otherMessageKey);
        await setCachedTTSAudioBlob(takeCacheKey(staleVersionKey, 1), new Blob(["stale-take-1"]));
        await setCachedTTSAudioBlob(takeCacheKey(otherMessageKey, 1), new Blob(["other-take-1"]));

        await clearLineTakesForMessage("msg-rollback-1");
        assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0], activeTake: 0 });
        assert.deepEqual(getLineTakeState(staleVersionKey), { takes: [0], activeTake: 0 });
        assert.equal(await getCachedTTSAudioBlob(takeCacheKey(staleVersionKey, 1)), null);
        assert.deepEqual(
          getLineTakeState(otherMessageKey),
          { takes: [0, 1], activeTake: 1 },
          "clearing one message leaves other messages' takes intact",
        );
      } finally {
        __resetTTSMemoryCacheForTests();
        __resetTTSTakesForTests();
      }
    },
  },
  {
    name: "Multi-tab take persistence merges with latest localStorage instead of overwriting another tab",
    run: () => {
      __resetTTSTakesForTests();
      const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
      const backing = new Map<string, string>();
      const listeners = new Map<string, Set<(event: { key?: string | null }) => void>>();

      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: {
          localStorage: {
            getItem: (key: string) => backing.get(key) ?? null,
            setItem: (key: string, value: string) => {
              backing.set(key, value);
            },
            removeItem: (key: string) => {
              backing.delete(key);
            },
          },
          addEventListener: (type: string, fn: (event: { key?: string | null }) => void) => {
            if (!listeners.has(type)) listeners.set(type, new Set());
            listeners.get(type)!.add(fn);
          },
        },
      });

      try {
        const keyTabA = "chat-voice-line-v2:msg-tab-a:0:hash-a";
        const keyTabB = "chat-voice-line-v2:msg-tab-b:0:hash-b";

        // Tab A writes its take.
        allocateNextLineTake(keyTabA);

        // Simulate Tab B writing a take for a different message directly to localStorage.
        const raw = backing.get("marinara:tts-audio-takes-v1");
        assert.ok(raw);
        const parsed = JSON.parse(raw) as Record<string, { takes: number[]; activeTake: number }>;
        parsed[keyTabB] = { takes: [0, 1], activeTake: 1 };
        backing.set("marinara:tts-audio-takes-v1", JSON.stringify(parsed));

        // Tab A allocates another take on msg-tab-a -> must preserve Tab B's entry.
        allocateNextLineTake(keyTabA);
        const afterRaw = backing.get("marinara:tts-audio-takes-v1");
        assert.ok(afterRaw);
        const afterParsed = JSON.parse(afterRaw) as Record<string, { takes: number[]; activeTake: number }>;
        assert.deepEqual(afterParsed[keyTabA]?.takes, [0, 1, 2]);
        assert.deepEqual(
          afterParsed[keyTabB]?.takes,
          [0, 1],
          "another tab's take selection for a different message is preserved on write",
        );

        // A queued stale storage event must not overwrite Tab A's newer persisted selection.
        selectLineTake(keyTabA, 0);
        const stalePayload = JSON.stringify({ [keyTabA]: { takes: [0, 1, 2], activeTake: 2 } });
        for (const fn of listeners.get("storage") ?? []) {
          fn({ key: "marinara:tts-audio-takes-v1", newValue: stalePayload } as unknown as { key?: string | null });
        }
        assert.equal(
          getActiveLineTake(keyTabA),
          0,
          "stale storage event payload does not replace the newer persisted selection",
        );
      } finally {
        __resetTTSTakesForTests();
        if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
        else delete (globalThis as Record<string, unknown>).window;
      }
    },
  },
  {
    name: "Unpersisted take state survives localStorage quota failure across subsequent allocations",
    run: () => {
      __resetTTSTakesForTests();
      const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
      const backing = new Map<string, string>();
      let failWrites = true;

      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: {
          localStorage: {
            getItem: (key: string) => backing.get(key) ?? null,
            setItem: (key: string, value: string) => {
              if (failWrites) throw new Error("QuotaExceededError");
              backing.set(key, value);
            },
            removeItem: (key: string) => {
              backing.delete(key);
            },
          },
          addEventListener: () => {},
        },
      });

      try {
        const keyA = "chat-voice-line-v2:msg-quota-a:0:hash-a";
        const keyB = "chat-voice-line-v2:msg-quota-b:0:hash-b";
        allocateNextLineTake(keyA);
        allocateNextLineTake(keyB);
        assert.deepEqual(
          getLineTakeState(keyA),
          { takes: [0, 1], activeTake: 1 },
          "first unpersisted allocation is not dropped when a second allocation merges with empty storage",
        );
        assert.deepEqual(getLineTakeState(keyB), { takes: [0, 1], activeTake: 1 });

        failWrites = false;
        selectLineTake(keyB, 0);
        const persisted = JSON.parse(backing.get("marinara:tts-audio-takes-v1") ?? "{}") as Record<
          string,
          { takes: number[]; activeTake: number }
        >;
        assert.deepEqual(persisted[keyA], { takes: [0, 1], activeTake: 1 });
        assert.deepEqual(persisted[keyB], { takes: [0, 1], activeTake: 0 });
      } finally {
        __resetTTSTakesForTests();
        if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
        else delete (globalThis as Record<string, unknown>).window;
      }
    },
  },
  {
    name: "Row provenance maps takes through dialogueOnly filtering and multi-chunk splitting",
    run: async () => {
      __resetTTSMemoryCacheForTests();
      __resetTTSTakesForTests();
      try {
        const dialogueOnlyConfig = ttsConfigSchema.parse({
          source: "openai",
          voice: "alloy",
          dialogueOnly: true,
          roleplaySpeakerExtractorEnabled: true,
        });
        const longChunkA = "First spoken sentence. ".repeat(140).trim();
        const longChunkB = "Second spoken sentence. ".repeat(140).trim();
        const splitDialogue = `${longChunkA}\n\n${longChunkB}`;

        const prevSegments: TTSRoleplaySpeakerSegment[] = [
          { kind: "narration", text: "She steps into the room." },
          { kind: "dialogue", speaker: "Mira", text: splitDialogue },
        ];
        const prevBuilt = buildExtractedRoleplayTTSVoiceRequestsWithOrigins(prevSegments, dialogueOnlyConfig, "Mira");
        assert.ok(prevBuilt.length >= 2, "long dialogue splits into multiple spoken chunks");
        const prevRequests = withTTSVoiceRequestCacheKeys(
          prevBuilt.map((entry) => entry.request),
          dialogueOnlyConfig,
          "msg-split-1",
        );
        allocateNextLineTake(prevRequests[0]!.cacheKey);
        allocateNextLineTake(prevRequests[1]!.cacheKey);

        // Delete narration (0) and append a new narration -> surviving dialogue moves from segment 1 to segment 0.
        const nextSegments: TTSRoleplaySpeakerSegment[] = [
          { kind: "dialogue", speaker: "Mira", text: splitDialogue },
          { kind: "narration", text: "She waits for a reply." },
        ];
        const nextBuilt = buildExtractedRoleplayTTSVoiceRequestsWithOrigins(nextSegments, dialogueOnlyConfig, "Mira");
        const nextRequests = withTTSVoiceRequestCacheKeys(
          nextBuilt.map((entry) => entry.request),
          dialogueOnlyConfig,
          "msg-split-1",
        );
        const { originIndices, merged } = mapTTSRequestOrigins(
          { origins: prevBuilt, requests: prevRequests },
          { origins: nextBuilt, requests: nextRequests },
          [1, undefined],
        );
        assert.deepEqual([originIndices[0], originIndices[1], merged.length], [0, 1, 0]);

        await migrateLineTakesForRequests(prevRequests, nextRequests, {
          originIndices,
          purgeObsolete: true,
        });
        assert.deepEqual(
          getLineTakeState(nextRequests[0]!.cacheKey),
          { takes: [0, 1], activeTake: 1 },
          "first split chunk keeps Take 1",
        );
        assert.deepEqual(
          getLineTakeState(nextRequests[1]!.cacheKey),
          { takes: [0, 1], activeTake: 1 },
          "second split chunk keeps Take 1",
        );
      } finally {
        __resetTTSMemoryCacheForTests();
        __resetTTSTakesForTests();
      }
    },
  },
  {
    name: "A line that loses a clip keeps every clip's takes, and a failed take returns to the selected old one",
    run: async () => {
      __resetTTSMemoryCacheForTests();
      __resetTTSTakesForTests();
      try {
        const line = (...texts: string[]) => ({
          requests: withTTSVoiceRequestCacheKeys(
            texts.map((text) => ({ text, voice: "alloy" })),
            config,
            "msg-fewer-clips",
          ),
          origins: texts.map((_text, chunkIndex) => ({ segmentIndex: 0, chunkIndex })),
        });
        const before = line("Rain falls.", "Nobody moves.", "A bell rings.");
        const after = line("Rain falls. Nobody moves.", "A bell rings.");
        for (const { cacheKey } of before.requests) {
          allocateNextLineTake(cacheKey);
          await setCachedTTSAudioBlob(takeCacheKey(cacheKey, 1), new Blob([cacheKey]));
        }
        const origins = mapTTSRequestOrigins(before, after, [0]);
        assert.deepEqual(origins, { originIndices: [0, 2], merged: [[1, 1]] });
        await migrateLineTakesForRequests(before.requests, after.requests, { ...origins, purgeObsolete: true });

        const [changed, last] = after.requests.map((request) => request.cacheKey);
        assert.deepEqual(
          getLineTakeState(changed!).earlier?.map((take) => take.text),
          ["Rain falls."],
        );
        const lastState = getLineTakeState(last!);
        assert.deepEqual([lastState.takes, lastState.activeTake], [[0, 1], 1], "the unchanged clip keeps its own take");
        assert.deepEqual(
          lastState.earlier?.map((take) => take.text),
          ["Nobody moves."],
        );
        const old = lastState.earlier![0]!.cacheKey;
        assert.ok(await getCachedTTSAudioBlob(old), "the audio of the clip that is gone is still there");

        selectEarlierLineTake(last!, old);
        const failed = allocateNextLineTake(last!);
        assert.equal(getLineTakeState(last!).activeEarlier, undefined, "the new take is selected while it is made");
        rollbackLineTake(last!, failed.nextTake, failed.previousActiveTake, failed.previousActiveEarlier);
        assert.equal(getLineTakeState(last!).activeEarlier, old);
      } finally {
        __resetTTSMemoryCacheForTests();
        __resetTTSTakesForTests();
      }
    },
  },
  {
    name: "Clips cut at a sound cue or paragraph stay with their script line",
    run: () => {
      const config = ttsConfigSchema.parse({ source: "openai", voice: "alloy", roleplaySpeakerExtractorEnabled: true });
      const narration = "The door creaks open. Cold air rolls in.";
      const paragraphs = "Rain falls.\n\nNobody moves.";
      const text = `${narration}\n\n"Who is there?"\n\n${paragraphs}`;
      const entries = buildExtractedRoleplayTTSVoiceRequestsWithOrigins(
        [
          { kind: "narration", text: narration },
          { kind: "dialogue", speaker: "Mira", text: "Who is there?" },
          { kind: "narration", text: paragraphs },
        ],
        config,
        "Mira",
      );
      const { requests, origins } = keyTTSRequestsWithOrigins(entries, (lines) =>
        withTTSVoiceRequestCacheKeys(
          placeRoleplaySoundCues(withRoleplayTTSParagraphs(lines, text, config), text, [
            { offset: text.indexOf("Cold"), description: "wind" },
          ]).lines,
          config,
          "msg-cut",
        ),
      );
      assert.deepEqual(
        requests.map((request, index) => [origins[index]!.segmentIndex, origins[index]!.chunkIndex, request.text]),
        [
          [0, 0, "The door creaks open."],
          [0, 1, "Cold air rolls in."],
          [1, 0, "Who is there?"],
          [2, 0, "Rain falls."],
          [2, 1, "Nobody moves."],
        ],
      );
      const plain = withTTSVoiceRequestCacheKeys(
        requests.map(({ segmentIndex: _line, cacheKey: _key, cacheAliases: _aliases, ...request }) => request),
        config,
        "msg-cut",
      );
      assert.deepEqual(
        requests.map((request) => request.cacheKey),
        plain.map((request) => request.cacheKey),
        "the script line is not part of the cache key, so saved audio is still found",
      );
    },
  },
  {
    name: "Re-extract propagates manual override removal failure and onChunkReady skips cancelled chunks",
    run: async () => {
      __resetTTSMemoryCacheForTests();
      __resetEditedTTSScriptsForTests();
      const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
      const backing = new Map<string, string>();
      let failRemoval = false;

      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: {
          localStorage: {
            getItem: (key: string) => backing.get(key) ?? null,
            setItem: (key: string, value: string) => {
              backing.set(key, value);
            },
            removeItem: (key: string) => {
              if (failRemoval) throw new Error("StorageDeleteBlocked");
              backing.delete(key);
            },
          },
        },
      });

      try {
        const key = "tts-speaker-segments-v1:reextract-remove-fail";
        await saveCachedRoleplayTTSSegments(key, [{ kind: "narration", text: "Manual edit." }], { userEdited: true });
        failRemoval = true;
        await assert.rejects(
          () =>
            saveCachedRoleplayTTSSegments(key, [{ kind: "narration", text: "Auto extracted." }], { userEdited: false }),
          /StorageDeleteBlocked/,
          "failed removal of an active manual override rejects instead of silently succeeding",
        );
      } finally {
        __resetTTSMemoryCacheForTests();
        __resetEditedTTSScriptsForTests();
        if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
        else delete (globalThis as Record<string, unknown>).window;
      }

      // Verify onChunkReady only records chunks that actually completed before cancellation.
      await withMockAudioAndFetch(async () => {
        const reqs = createBaseRequests("msg-cancel-ready");
        const readyIndexes: number[] = [];
        await ttsService.speakSequence(reqs, "msg-cancel-ready", {
          throwOnError: true,
          onChunkReady: (_req, index) => {
            readyIndexes.push(index);
            if (index === 0) ttsService.stop();
          },
        });
        assert.deepEqual(
          readyIndexes,
          [0],
          "cancelling during batch synthesis does not mark ungenerated lines as ready",
        );
      });
    },
  },
  {
    name: "A whisper to the user's persona is read where it was written, and no other whisper is (#11880)",
    run: () => {
      const reply = replyWithWhispers(WHISPER_REPLY, [
        { to: "ash", text: "I know who took it.", before: "She walks" },
        { to: "sofia", kind: "character", text: "He must never learn this." },
        { to: "other-persona", text: "This was for somebody else." },
        { to: "ash", kind: "character", text: "A character with the persona's id." },
      ]);
      assert.deepEqual(
        standardLines(reply).map(({ text, speaker, tone }) => [text, speaker, tone]),
        [
          ['Mira leans closer. "Stay here."', "Mira", undefined],
          ["I know who took it.", "Mira", "whispered"],
          ["She walks to the door.", "Mira", undefined],
        ],
      );
      assert.deepEqual(
        standardLines(reply, { dialogueOnly: true }).map(({ text, tone }) => [text, tone]),
        [
          ["Stay here.", undefined],
          ["I know who took it.", "whispered"],
        ],
        "Only read dialogues still reads a whisper written without quotes",
      );
      assert.deepEqual(
        standardLines(replyWithWhispers(WHISPER_REPLY, [{ to: "ash", text: 'She breathes, "Run." Then, "Now."' }]), {
          dialogueOnly: true,
        }).map(({ text }) => text),
        ["Stay here.", "Run.", "Now."],
        "a quoted whisper reads its quotes, and one that saved no place is read at the end",
      );
      assert.deepEqual(roleplayPersonaWhispers(reply.content, { ...reply, role: "user" }, "ash"), []);

      const forPersona = replyWithWhispers("", [{ to: "ash", text: "Follow me." }]);
      assert.deepEqual(
        standardLines(forPersona, { dialogueOnly: true }).map(({ text, tone }) => [text, tone]),
        [["Follow me.", "whispered"]],
        "a reply that is only a whisper to the persona is speakable",
      );
      assert.ok(getTTSAutoplayRevision(forPersona), "and Auto-play reads it");
      const revisions = [
        ["ash", "persona", "First."],
        ["ash", "persona", "Second."],
        ["sofia", "character", "First."],
        ["sofia", "character", "Second."],
      ] as const;
      const [first, second, secret, otherSecret] = revisions.map(([to, kind, text]) =>
        getTTSAutoplayRevision(replyWithWhispers(WHISPER_REPLY, [{ to, kind, text }])),
      );
      assert.notEqual(first, second, "a reading stops when a whisper it includes is edited");
      assert.equal(secret, otherSecret);
      const forSofia = replyWithWhispers("", [{ to: "sofia", kind: "character", text: "Keep this from him." }]);
      assert.deepEqual(standardLines(forSofia), []);
      assert.equal(
        getTTSAutoplayRevision(forSofia),
        null,
        "a reply that is only a secret between characters is silent",
      );
    },
  },
  {
    name: "Lines around a whisper keep their cache keys and takes, and each swipe reads its own whisper (#11880)",
    run: () => {
      const keysOf = (lines: ReturnType<typeof standardLines>) =>
        lines.map(({ cacheKey, cacheAliases }) => ({ cacheKey, cacheAliases }));
      const plain = standardLines(replyWithWhispers(WHISPER_REPLY, []), { dialogueOnly: true });
      const swipe = (text: string) =>
        standardLines(replyWithWhispers(WHISPER_REPLY, [{ to: "ash", text, before: "Mira leans" }]), {
          dialogueOnly: true,
        });
      const [first, second] = [swipe("The first secret."), swipe("The second secret.")];
      assert.equal(first[0]?.text, "The first secret.");
      assert.equal(second[0]?.text, "The second secret.");
      assert.notEqual(first[0]?.cacheKey, second[0]?.cacheKey, "the whisper is part of its line's key");
      assert.deepEqual(keysOf(first.slice(1)), keysOf(plain), "audio saved before whispers were read still plays");
      const spoken = replyWithWhispers("Follow me.", [{ to: "ash", text: "Follow me." }]);
      const [aloud, whispered] = standardLines(spoken);
      assert.notEqual(aloud?.cacheKey, whispered?.cacheKey);
      assert.notDeepEqual(
        aloud?.cacheAliases,
        whispered?.cacheAliases,
        "the same words are not whispered with old audio",
      );
    },
  },
  {
    name: "Sounds and whispers keep the order the character wrote them in (#11880)",
    run: () => {
      const reply = replyWithWhispers(WHISPER_REPLY, [{ to: "ash", text: "Listen.", before: "She walks" }]);
      const sound = (description: string) => ({
        command: { type: "sound", description },
        raw: "[sound]",
        ...placeBefore(WHISPER_REPLY, "She walks"),
      });
      const extra = {
        roleplayCommandActivity: [sound("before"), ...reply.extra.roleplayCommandActivity, sound("after")],
      };
      const lines = standardLines({ ...reply, extra } as typeof reply);
      const places = roleplaySoundCuePlaces(WHISPER_REPLY, extra);
      const placed = placeRoleplaySoundCues(lines, WHISPER_REPLY, places);
      assert.deepEqual(
        places.map(({ description }, index) => [description, placed.lines[placed.indexes[index]!]?.text]),
        [
          ["before", "Listen."],
          ["after", "She walks to the door."],
        ],
      );
    },
  },
  {
    name: "The speaker extractor and its script include a whisper to the persona, without sending it (#11880)",
    run: async () => {
      __resetTTSMemoryCacheForTests();
      __resetEditedTTSScriptsForTests();
      const originalFetch = globalThis.fetch;
      const asked: string[] = [];
      const answer: TTSRoleplaySpeakerSegment[] = [
        { kind: "narration", text: "Mira leans closer." },
        { kind: "dialogue", speaker: "Mira", text: "Stay here." },
        { kind: "narration", text: "She walks to the door." },
      ];
      globalThis.fetch = async (_url, init) => {
        asked.push(String(init?.body));
        return Response.json({ segments: answer });
      };
      try {
        const input = (message: ReturnType<typeof replyWithWhispers>) => ({
          text: message.content,
          config,
          fallbackSpeaker: "Mira",
          whispers: roleplayPersonaWhispers(message.content, message, "ash"),
          speakers: { chatName: "Tavern", characters: ["Mira", "Sofia"], user: "Ash", debugMode: false },
        });
        const textsOf = async (message: ReturnType<typeof replyWithWhispers>) =>
          (await buildMessageTTSVoiceRequests(input(message))).requests.map(({ text, tone }) => [text, tone]);
        const plain = replyWithWhispers(WHISPER_REPLY, [
          { to: "sofia", kind: "character", text: "He must never learn this." },
        ]);
        const reply = replyWithWhispers(WHISPER_REPLY, [
          { to: "ash", text: "I know who took it.", before: "She walks" },
          { to: "sofia", kind: "character", text: "He must never learn this." },
        ]);
        const plainLines = answer.map(({ text }) => [text, undefined]);
        const whisperLine = ["I know who took it.", "whispered"];
        const withWhisper = [...plainLines.slice(0, 2), whisperLine, plainLines[2]];

        assert.deepEqual(await textsOf(plain), plainLines, "a whisper to a character stays silent");
        assert.deepEqual(await textsOf(reply), withWhisper);
        assert.equal(asked.length, 1, "the answer the extractor gave before is used again");
        assert.ok(!asked.join().includes("took it") && !asked.join().includes("never learn"), "no whisper is sent");
        assert.deepEqual(await textsOf(replyWithWhispers("", [{ to: "ash", text: "Follow me." }])), [
          ["Follow me.", "whispered"],
        ]);
        assert.equal(asked.length, 1, "a reply that is only a whisper needs no extractor");

        // A script edited before whispers were read gets them; one saved with them is read as it was saved.
        const before = computeTTSSpeakerSegmentsCacheKey(input(plain))!;
        await saveCachedRoleplayTTSSegments(before.speakersCacheKey, [answer[0]!, answer[2]!], { userEdited: true });
        assert.deepEqual(await textsOf(reply), [plainLines[0], whisperLine, plainLines[2]]);
        const script = computeTTSSpeakerSegmentsCacheKey(input(reply))!;
        const segments = await readCachedRoleplayTTSSegments(script.speakersCacheKey, script.addWhispers);
        assert.equal(segments?.length, 3);
        await saveCachedRoleplayTTSSegments(
          script.speakersCacheKey,
          segments!.map((segment) => (segment.kind === "dialogue" ? { ...segment, text: "I saw him." } : segment)),
          { userEdited: true },
        );
        const edited = (await buildMessageTTSVoiceRequests(input(reply))).requests;
        assert.deepEqual(
          edited.map(({ text }) => text),
          ["Mira leans closer.", "I saw him.", "She walks to the door."],
        );
        assert.ok(edited[1]?.whisper, "a saved whisper line is still known as one");
        const rewritten = replyWithWhispers(WHISPER_REPLY, [
          { to: "ash", text: "Nobody saw me.", before: "She walks" },
        ]);
        assert.deepEqual(
          await textsOf(rewritten),
          [plainLines[0], ["Nobody saw me.", "whispered"], plainLines[2]],
          "an edited whisper is read as it is now, and the script's other edits stay",
        );
        assert.deepEqual(await textsOf(plain), [plainLines[0], plainLines[2]], "as they do once it is removed");
        const changed = computeTTSSpeakerSegmentsCacheKey(input(rewritten))!;
        await saveCachedRoleplayTTSSegments(changed.speakersCacheKey, [answer[2]!], { userEdited: true });
        assert.deepEqual(
          await textsOf(reply),
          [whisperLine, plainLines[2]],
          "the last saved script of a text is the one that counts",
        );
        await saveCachedRoleplayTTSSegments(script.speakersCacheKey, answer, { userEdited: false });
        assert.deepEqual(await textsOf(reply), withWhisper, "Re-extract drops the edits and keeps the whisper");
      } finally {
        globalThis.fetch = originalFetch;
        __resetTTSMemoryCacheForTests();
        __resetEditedTTSScriptsForTests();
      }
    },
  },
]);

console.log("TTS script editor & per-line audio takes regression passed");
