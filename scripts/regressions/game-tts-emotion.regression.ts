// Exercise the actual Game voice helpers without mounting their browser-only components or calling a provider.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { ttsConfigSchema, type TTSConfig } from "../../packages/shared/src/types/tts.js";
import { normalizeTextForMatch } from "../../packages/shared/src/utils/text-matching.js";
import type { GameNpc, GameNpcVoice, PartyDialogueLine } from "../../packages/shared/src/types/game.js";
import type { NarrationSegment } from "../../packages/client/src/components/game/GameNarration.js";
import { normalizeSpriteExpressionKey } from "../../packages/client/src/lib/sprite-expression-match.js";
import { normalizeGameTtsEmotion } from "../../packages/client/src/lib/game-tts-emotion.js";
import { trackChatMetadataSave } from "../../packages/client/src/lib/chat-metadata-save-barrier.js";
import { chatKeys } from "../../packages/client/src/lib/chat-keys.js";
import { parseChatMetadata } from "../../packages/client/src/lib/chat-display.js";
import { patchChatMetadata } from "../../packages/client/src/lib/chat-metadata-patch.js";
import {
  buildTTSVoiceRequests,
  withGameGmVoice,
  extractDialogueUtterances,
  getTTSNarratorSource,
  getTTSEmotionCacheKeyParts,
  getTTSNarratorSourceCacheKeyParts,
  getTTSPersonaVoice,
  isTTSNarratorSpeaker,
  resolveTTSNarratorVoice,
  resolveTTSVoiceForSpeaker,
  splitTTSChunks,
} from "../../packages/client/src/lib/tts-dialogue.js";

function componentSource(name: string): ts.SourceFile {
  return ts.createSourceFile(
    name,
    readFileSync(new URL(`../../packages/client/src/components/game/${name}`, import.meta.url), "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
}

function declarations(source: ts.SourceFile, names: string[]): string {
  return names
    .map((name) => {
      const declaration = source.statements.find(
        (statement) =>
          (ts.isFunctionDeclaration(statement) && statement.name?.text === name) ||
          (ts.isVariableStatement(statement) &&
            statement.declarationList.declarations.some(
              (entry) => ts.isIdentifier(entry.name) && entry.name.text === name,
            )),
      );
      assert.ok(declaration, `${name} remains available for the Game TTS regression`);
      return declaration.getText(source);
    })
    .join("\n");
}

type VoiceMetadata = {
  campaignNarratorSource?: string;
  audioConnectionId?: string;
  speaker?: string;
  tone?: string;
  voice?: string;
  narrator?: boolean;
  signal?: AbortSignal;
};
type VoiceRequest = VoiceMetadata & { chunks: string[] };
type VoiceJob = VoiceMetadata & { chunk: string; cacheKey: string; textCacheKey: string };
const generated: Array<{ text: string; options: VoiceMetadata }> = [];
const ttsService = {
  async generateAudio(text: string, options: VoiceMetadata) {
    generated.push({ text, options });
    return new Blob(["fixture-audio"]);
  },
};
const dependencies = {
  normalizeTextForMatch,
  normalizeSpriteExpressionKey,
  normalizeGameTtsEmotion,
  splitTTSChunks,
  getTTSNarratorSource,
  getTTSEmotionCacheKeyParts,
  getTTSNarratorSourceCacheKeyParts,
  getTTSPersonaVoice,
  isTTSNarratorSpeaker,
  resolveTTSNarratorVoice,
  resolveTTSVoiceForSpeaker,
  ttsService,
  getOrCreateCachedTTSAudioBlob: (_key: string, generate: () => Promise<Blob>) => generate(),
};
const narration = componentSource("GameNarration.tsx");
const gameCode = declarations(narration, [
  "GAME_TTS_CHUNK_ATTEMPTS",
  "resolveGameSegmentTtsEmotion",
  "hashVoiceKey",
  "buildVoiceConfigSignature",
  "buildVoiceLineTextCacheKey",
  "buildVoiceLineSegmentCacheKey",
  "buildGameVoiceAudioJobs",
  "findNpcVoiceHint",
  "normalizeGameVoiceSpeakerName",
  "getGameVoicePlayerSpeakerNames",
  "isGameVoicePlayerSpeaker",
  "isGameVoicePlayerTaggedNarration",
  "shouldSkipGameVoiceSegment",
  "getGameSegmentVoiceRequest",
  "getGameSegmentVoiceKeyForRequests",
  "getGameSideLineVoiceKeyForRequests",
  "waitForGameTTSRetry",
  "waitForGameTTSBlob",
  "generateGameVoiceJobBlob",
]);
const game = new Function(
  ...Object.keys(dependencies),
  `${ts.transpileModule(gameCode, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText}
   return {
     request: getGameSegmentVoiceRequest, jobs: buildGameVoiceAudioJobs, generate: generateGameVoiceJobBlob,
     playerNames: getGameVoicePlayerSpeakerNames, signature: buildVoiceConfigSignature,
     segmentKey: getGameSegmentVoiceKeyForRequests, sideKey: getGameSideLineVoiceKeyForRequests,
     textKey: buildVoiceLineTextCacheKey,
   };`,
)(...Object.values(dependencies)) as {
  request: (
    segment: NarrationSegment,
    config: TTSConfig,
    npcs?: GameNpc[],
    options?: {
      playerSpeakerNames?: ReadonlySet<string>;
      persona?: { id?: string; name: string } | null;
      isAmbiguousSpeaker?: (speaker?: string | null) => boolean;
    },
  ) => VoiceRequest | null;
  jobs: (key: string, requests: VoiceRequest[], config: TTSConfig) => VoiceJob[];
  generate: (job: VoiceJob, controller: AbortController) => Promise<Blob>;
  playerNames: (persona: string) => Set<string>;
  signature: (config: TTSConfig) => string;
  segmentKey: (segment: NarrationSegment, signature: string, requests: VoiceRequest[]) => string;
  sideKey: (
    segment: NarrationSegment,
    line: PartyDialogueLine,
    index: number,
    signature: string,
    requests: VoiceRequest[],
  ) => string;
  textKey: (config: TTSConfig, job: Omit<VoiceJob, "cacheKey" | "textCacheKey">) => string;
};

const config = ttsConfigSchema.parse({
  enabled: true,
  source: "elevenlabs",
  voice: "fixture-voice",
  skipBracketedText: true,
  roleplaySpeakerExtractorEmotionsEnabled: true,
});
const main: NarrationSegment = {
  id: "main",
  type: "dialogue",
  speaker: "Dottore",
  sprite: "angry",
  partyType: "main",
  content: "[whispering] Stay close. [sigh]",
  sourceMessageId: "turn",
  sourceSegmentIndex: 0,
  sourceRole: "assistant",
};
const side: NarrationSegment = {
  ...main,
  id: "side",
  speaker: "Guard",
  sprite: "amused",
  partyType: "side",
  content: "[chuckle] As you wish.",
};
const mainRequest = game.request(main, config);
const sideRequest = game.request(side, config);
assert.ok(mainRequest && sideRequest);
assert.deepEqual(mainRequest.chunks, [main.content], "Game keeps inline cues despite skip-brackets when enabled");
assert.equal(mainRequest.tone, "angry", "the existing sprite tone is preserved alongside inline cues");
assert.deepEqual(sideRequest.chunks, [side.content]);
assert.equal(sideRequest.tone, "laughing", "side-line sprite aliases resolve through the real Game helper");
const disabled = { ...config, roleplaySpeakerExtractorEmotionsEnabled: false };
const taggedDialogue = '<speaker="Guard">[angry] Stay close. [Quietly, with controlled fear] Move.</speaker>';
assert.deepEqual(
  buildTTSVoiceRequests(taggedDialogue, config).map(({ text }) => text),
  ["[angry] Stay close. [Quietly, with controlled fear] Move."],
  "speaker extraction must preserve known emotion labels alongside descriptive cues",
);
assert.deepEqual(
  buildTTSVoiceRequests(taggedDialogue, disabled).map(({ text }) => text),
  ["Stay close. Move."],
);
const quotedDialogue = '"[laughing] As you wish. [Gentle laugh, then sincere] I understand."';
assert.deepEqual(
  buildTTSVoiceRequests(quotedDialogue, { ...config, dialogueOnly: true }).map(({ text }) => text),
  ["[laughing] As you wish. [Gentle laugh, then sincere] I understand."],
  "quoted dialogue extraction must receive the configured cue-preservation option",
);
assert.deepEqual(
  buildTTSVoiceRequests(quotedDialogue, { ...disabled, dialogueOnly: true }).map(({ text }) => text),
  ["As you wish. I understand."],
);
assert.deepEqual(
  buildTTSVoiceRequests(`[sad] The room quiets. ${taggedDialogue}`, config).map(({ text }) => text),
  ["[sad] The room quiets.", "[angry] Stay close. [Quietly, with controlled fear] Move."],
  "narration around speaker tags keeps its configured cues too",
);
assert.deepEqual(
  extractDialogueUtterances('"[laughing] As you wish."'),
  [{ text: "As you wish.", speaker: undefined }],
  "unconfigured extraction callers retain their existing defaults",
);
for (const [segment, plain] of [
  [main, "Stay close."],
  [side, "As you wish."],
] as const) {
  const request = game.request(segment, disabled);
  assert.ok(request);
  assert.deepEqual(request.chunks, [plain]);
  assert.equal(request.tone, game.request(segment, config)?.tone);
}

const options = { playerSpeakerNames: game.playerNames("Mari") };
for (const segment of [
  { ...main, sourceRole: "user" },
  { ...main, sourceRole: "system" },
  { ...main, partyType: "thought" },
  { ...main, speaker: "Mari" },
  { ...main, speaker: "You" },
  { ...main, type: "narration", content: "[Mari][main]: This is the player's line." },
] satisfies NarrationSegment[]) {
  assert.equal(game.request(segment, config, [], options), null, "Game voice exclusions still apply");
}

const personaVoiceConfig: TTSConfig = {
  ...config,
  voiceMode: "per-character",
  voiceAssignments: [{ characterId: "mari-persona-id", characterName: "Mari", voice: "mari-persona-voice" }],
};
const personaOptions = {
  ...options,
  persona: { id: "mari-persona-id", name: "Mari" },
};
for (const speaker of ["Mari", "You", "Player"]) {
  const request = game.request({ ...main, speaker }, personaVoiceConfig, [], personaOptions);
  assert.ok(request, "generated Game dialogue for an explicitly voiced persona must be spoken");
  assert.equal(request.voice, "mari-persona-voice");
  assert.deepEqual(request.chunks, [main.content]);
}
for (const segment of [
  { ...main, speaker: "Mari", sourceRole: "user" },
  { ...main, speaker: "Mari", sourceRole: "system" },
  { ...main, speaker: "Mari", partyType: "thought" },
] satisfies NarrationSegment[]) {
  assert.equal(
    game.request(segment, personaVoiceConfig, [], personaOptions),
    null,
    "Game prefetch keeps committed user, system and thought lines quiet even when the persona is assigned",
  );
}
for (const current of [
  { ...personaVoiceConfig, voiceMode: "single" as const },
  { ...personaVoiceConfig, voiceAssignments: [] },
]) {
  for (const sourceRole of ["assistant", "user"] as const) {
    assert.equal(
      game.request({ ...main, sourceRole, speaker: "Mari" }, current, [], personaOptions),
      null,
      "an unassigned or inactive persona never uses the global voice",
    );
  }
}
assert.equal(
  game.request({ ...main, speaker: "Mari" }, personaVoiceConfig, [], {
    ...personaOptions,
    persona: { id: "unassigned-persona-id", name: "Mari" },
  }),
  null,
  "Game cannot borrow a different persona's matching-name assignment",
);
assert.equal(game.request(main, personaVoiceConfig, [], personaOptions)?.voice, config.voice);
assert.equal(
  game.request(
    { ...main, type: "narration", content: "The room grows quiet." },
    { ...personaVoiceConfig, narratorVoiceEnabled: true, narratorVoice: "game-narrator-voice" },
    [],
    personaOptions,
  )?.voice,
  "game-narrator-voice",
  "Game narration keeps its dedicated voice alongside the assigned persona",
);
// #9970: with a narrator source of its own, Game narration goes there even with no voice on the main source.
const gameNarration: NarrationSegment = { ...main, type: "narration", content: "The room grows quiet." };
const narratorIdentity = { source: "openai" as const, baseUrl: "http://narrator/v1", model: "kokoro", voice: "" };
const narratorSourceConfig = {
  ...config,
  voice: "",
  narratorVoiceEnabled: true,
  narratorSource: "narrator-connection",
  narratorSourceIdentity: narratorIdentity,
};
const narratorRequest = game.request(gameNarration, narratorSourceConfig);
assert.equal(narratorRequest?.narrator, true);
// A source the server no longer reports leaves narration to the main source: ElevenLabs with no voice skips it.
const narratorSourceGone = { ...narratorSourceConfig, narratorSourceIdentity: null };
assert.equal(game.request(gameNarration, narratorSourceGone), null);
// The Send emotion switch makes new clips once it is used.
assert.notEqual(game.signature({ ...config, sendEmotion: true }), game.signature({ ...config, sendEmotion: null }));
// A new model on the narrator's source makes new narration clips.
const narratorOnNewModel = { ...narratorSourceConfig, narratorSourceIdentity: { ...narratorIdentity, model: "v4" } };
assert.notEqual(game.signature(narratorOnNewModel), game.signature(narratorSourceConfig));
const narratorJob = game.jobs("narration", [narratorRequest!], narratorSourceConfig)[0]!;
assert.notEqual(game.textKey(narratorOnNewModel, narratorJob), game.textKey(narratorSourceConfig, narratorJob));

// Execute the component's actual blocking effect with finished and interrupted playback state.
function mentionsIdentifier(node: ts.Node, name: string): boolean {
  if (ts.isIdentifier(node) && node.text === name) return true;
  return ts.forEachChild(node, (child) => (mentionsIdentifier(child, name) ? true : undefined)) === true;
}
const voiceBlockingEffects: Array<ts.ArrowFunction | ts.FunctionExpression> = [];
function findVoiceBlockingEffect(node: ts.Node): void {
  if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "useEffect") {
    const callback = node.arguments[0];
    if (
      callback &&
      (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback)) &&
      mentionsIdentifier(callback, "gameVoicePlaybackBlocked") &&
      mentionsIdentifier(callback, "stopGameVoicePlayback")
    )
      voiceBlockingEffects.push(callback);
  }
  ts.forEachChild(node, findVoiceBlockingEffect);
}
findVoiceBlockingEffect(narration);
const voiceBlockingEffect = voiceBlockingEffects[0];
assert.ok(voiceBlockingEffect);
const blockingEffectCode = ts.transpileModule(`(${voiceBlockingEffect.getText(narration)})();`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;
function runVoiceBlockingEffect(overrides: Record<string, unknown> = {}) {
  const calls = { stopped: 0, retryCleared: 0 };
  const state = {
    gameVoiceEnabled: true,
    gameVoiceAvailable: true,
    isStreaming: false,
    scenePreparing: false,
    directionsActive: false,
    gameVoicePlaybackBlocked: true,
    gameVoiceExternallyBlocked: false,
    gameVoicePlayingKey: null,
    gameVoiceAudioRef: { current: null },
    lastAutoPlayedVoiceKeyRef: { current: "finished-main" },
    autoPlayedSideVoiceKeysRef: { current: new Set(["finished-side", "interrupted-side"]) },
    autoPlayInFlightVoiceKeyRef: { current: "queued-main" },
    autoPlayInFlightSideVoiceKeysRef: { current: new Set(["queued-side"]) },
    sideVoiceAutoPlayFailuresRef: { current: new Set(["failed-side"]) },
    clearSideVoiceAutoPlayRetry: () => calls.retryCleared++,
    stopGameVoicePlayback: () => calls.stopped++,
    ...overrides,
  };
  new Function(...Object.keys(state), blockingEffectCode)(...Object.values(state));
  return { ...state, calls };
}
for (const overrides of [
  {},
  { gameVoicePlayingKey: "finished-main" },
  { gameVoicePlayingKey: "finished-main", gameVoiceAudioRef: { current: { ended: true } } },
]) {
  const finished = runVoiceBlockingEffect(overrides);
  assert.equal(
    finished.lastAutoPlayedVoiceKeyRef.current,
    "finished-main",
    "persona speech cannot replay a finished main line",
  );
  assert.deepEqual([...finished.autoPlayedSideVoiceKeysRef.current], ["finished-side", "interrupted-side"]);
  assert.equal(
    finished.autoPlayInFlightVoiceKeyRef.current,
    null,
    "a blocked launch can retry after the persona finishes",
  );
  assert.equal(finished.autoPlayInFlightSideVoiceKeysRef.current.size, 0);
  assert.equal(finished.calls.stopped, 1, "persona speech still stops any pending Game playback");
}
const interruptedMain = runVoiceBlockingEffect({
  gameVoicePlayingKey: "finished-main",
  gameVoiceAudioRef: { current: { ended: false } },
});
assert.equal(interruptedMain.lastAutoPlayedVoiceKeyRef.current, null, "an actually interrupted main line can restart");
assert.equal(interruptedMain.autoPlayedSideVoiceKeysRef.current.size, 2, "finished side lines remain finished");
const interruptedSide = runVoiceBlockingEffect({
  gameVoicePlayingKey: "interrupted-side",
  gameVoiceAudioRef: { current: { ended: false } },
});
assert.equal(interruptedSide.lastAutoPlayedVoiceKeyRef.current, "finished-main");
assert.deepEqual([...interruptedSide.autoPlayedSideVoiceKeysRef.current], ["finished-side"]);
for (const flag of ["isStreaming", "scenePreparing", "directionsActive", "gameVoiceExternallyBlocked"]) {
  const legacy = runVoiceBlockingEffect({ [flag]: true });
  assert.equal(legacy.lastAutoPlayedVoiceKeyRef.current, null, `${flag} retains the original reset`);
  assert.equal(legacy.autoPlayedSideVoiceKeysRef.current.size, 0);
}
const unblocked = runVoiceBlockingEffect({ gameVoicePlaybackBlocked: false });
assert.equal(unblocked.calls.stopped, 0);
assert.equal(unblocked.lastAutoPlayedVoiceKeyRef.current, "finished-main");

const jobs = game.jobs("turn-voice", [mainRequest, sideRequest], config);
assert.deepEqual(
  jobs.map(({ tone }) => tone),
  ["angry", "laughing"],
);
for (const job of jobs) await game.generate(job, new AbortController());
assert.deepEqual(
  generated.map(({ text, options: { speaker, tone } }) => ({ text, speaker, tone })),
  [
    { text: main.content, speaker: "Dottore", tone: "angry" },
    { text: side.content, speaker: "Guard", tone: "laughing" },
  ],
  "the actual Game synthesis helper forwards inline cues with the existing tone",
);

const combat = componentSource("GameCombatUI.tsx");
const combatCode = declarations(combat, [
  "hashCombatVoiceKey",
  "buildCombatVoiceConfigSignature",
  "buildCombatVoiceLineKey",
]);
const combatCache = new Function(
  "getTTSEmotionCacheKeyParts",
  `${ts.transpileModule(combatCode, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText}
   return { signature: buildCombatVoiceConfigSignature, key: buildCombatVoiceLineKey };`,
)(getTTSEmotionCacheKeyParts) as {
  signature: (config: TTSConfig) => string;
  key: (signature: string, line: PartyDialogueLine, chunks: string[], voice?: string) => string;
};
const line: PartyDialogueLine = { character: "Guard", type: "side", expression: "angry", content: side.content };
const narrationSegment: NarrationSegment = { ...main, type: "narration", content: "[softly] The fog gathers." };
const narrationRequest = game.request(narrationSegment, config);
assert.ok(narrationRequest);
assert.deepEqual(narrationRequest.chunks, [narrationSegment.content]);
for (const flag of [
  "roleplaySpeakerExtractorEmotionsEnabled",
  "skipTagContent",
  "skipCodeBlocks",
  "skipBracketedText",
] as const) {
  const changed = { ...config, [flag]: !config[flag] };
  assert.notEqual(game.signature(changed), game.signature(config), `${flag} invalidates Game voice entries`);
  assert.notEqual(
    game.segmentKey(narrationSegment, game.signature(changed), [narrationRequest]),
    game.segmentKey(narrationSegment, game.signature(config), [narrationRequest]),
    `${flag} invalidates narration audio`,
  );
  assert.notEqual(
    game.sideKey(main, line, 0, game.signature(changed), [sideRequest]),
    game.sideKey(main, line, 0, game.signature(config), [sideRequest]),
    `${flag} invalidates side-line audio`,
  );
  assert.notEqual(
    combatCache.key(combatCache.signature(changed), line, sideRequest.chunks),
    combatCache.key(combatCache.signature(config), line, sideRequest.chunks),
    `${flag} invalidates combat audio`,
  );
}
assert.notEqual(
  game.textKey(config, jobs[0]!),
  game.textKey(config, { ...jobs[0]!, chunk: "Stay close." }),
  "the reusable text cache distinguishes a line with delivery cues from a stripped line",
);

// Execute the component's actual generateAudio call expression, with its provider replaced by a recorder.
const combatCalls: ts.CallExpression[] = [];
function findCombatSynthesis(node: ts.Node): void {
  if (
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    node.expression.expression.getText(combat) === "ttsService" &&
    node.expression.name.text === "generateAudio"
  )
    combatCalls.push(node);
  ts.forEachChild(node, findCombatSynthesis);
}
findCombatSynthesis(combat);
assert.equal(combatCalls.length, 1);
const generateCombatCall = new Function(
  "ttsService",
  "chunk",
  "line",
  "ttsConfig",
  "controller",
  "normalizeGameTtsEmotion",
  `return ${combatCalls[0]!.getText(combat)};`,
) as (
  service: typeof ttsService,
  chunk: string,
  line: PartyDialogueLine,
  config: TTSConfig,
  controller: AbortController,
  normalize: typeof normalizeGameTtsEmotion,
) => Promise<Blob>;
const generateCombat = (
  service: typeof ttsService,
  chunk: string,
  line: PartyDialogueLine,
  config: TTSConfig,
  controller: AbortController,
) => generateCombatCall(service, chunk, line, config, controller, normalizeGameTtsEmotion);
for (const current of [config, disabled]) {
  const chunks = splitTTSChunks(line.content, current);
  assert.deepEqual(chunks, [current.roleplaySpeakerExtractorEmotionsEnabled ? line.content : "As you wish."]);
  await generateCombat(ttsService, chunks[0]!, line, current, new AbortController());
  const spoken = generated.at(-1)!;
  assert.equal(spoken.text, chunks[0]);
  assert.equal(spoken.options.speaker, line.character);
  assert.equal(spoken.options.tone, line.expression);
}
// #8619: a combat line's expression is folded into the game's spoken expressions, as Game narration's are, so the
// server can map it to a documented audio tag; one that names none is sent without a tone instead of as a word.
for (const [expression, tone] of [
  ["grin", "happy"],
  ["Smirking", "smirk"],
  ["victorious", undefined],
] as const) {
  await generateCombat(ttsService, "Hold the line.", { ...line, expression }, config, new AbortController());
  assert.equal(generated.at(-1)!.options.tone, tone, `combat expression ${expression} speaks as ${tone ?? "no tone"}`);
}

// #8638: Game narration, like chat, never gives a speaker who fits several active cards the voice of a card outside
// the game; a speaker who fits none still takes the one voiced card whose name contains theirs.
const junpeiLibrary = ttsConfigSchema.parse({
  source: "openai",
  voice: "fixture-voice",
  voiceMode: "per-character",
  voiceAssignments: [{ characterId: "sato-id", characterName: "Junpei Sato", voice: "sato-voice" }],
});
const junpeiLine: NarrationSegment = { ...main, id: "junpei", speaker: "Junpei", content: "Yo!" };
assert.equal(
  game.request(junpeiLine, junpeiLibrary, [], { isAmbiguousSpeaker: () => true })?.voice,
  "fixture-voice",
  "a speaker two active cards fit never takes an outside card's voice",
);
assert.equal(
  game.request(junpeiLine, junpeiLibrary, [], { isAmbiguousSpeaker: () => false })?.voice,
  "sato-voice",
  "a speaker no active card fits still takes the outside card's voice",
);

// #10907: the voice the player picks for an NPC in the Adventure Journal wins over the Random NPC voices pool, and over a
// card that shares the NPC's name, while the voice source it was picked on speaks. Taking it back (no voice saved) is the
// pool's voice again, and a voice picked on another source falls back to the pool instead of being sent to this one.
const npcPool = ttsConfigSchema.parse({
  enabled: true,
  source: "elevenlabs",
  voice: "fixture-voice",
  voiceMode: "per-character",
  npcDefaultVoicesEnabled: true,
  npcDefaultMaleVoices: ["pool-voice"],
  npcDefaultFemaleVoices: ["pool-voice"],
});
const guardNpc: GameNpc = {
  id: "guard",
  name: "Fatui Guard",
  emoji: "",
  description: "",
  location: "",
  reputation: 0,
  notes: [],
};
const guardLine: NarrationSegment = { ...main, id: "guard", speaker: "Fatui Guard", content: "Halt!" };
const npcVoice = (npc: GameNpc, current: TTSConfig = npcPool) => game.request(guardLine, current, [npc])?.voice;
const pickedGuard: GameNpc = { ...guardNpc, ttsVoice: { id: "picked-voice", source: "tts-source:elevenlabs" } };
assert.equal(npcVoice(guardNpc), "pool-voice", "an NPC with no voice of its own takes the pool's");
assert.equal(npcVoice(pickedGuard), "picked-voice", "the voice picked for an NPC wins over the pool");
assert.equal(
  npcVoice(pickedGuard, {
    ...npcPool,
    voiceAssignments: [{ characterId: "guard-card", characterName: "Fatui Guard", voice: "card-voice" }],
  }),
  "picked-voice",
  "the voice picked for an NPC wins over a card with the NPC's name, for this game only",
);
const { ttsVoice: _resetVoice, ...resetGuard } = pickedGuard;
assert.equal(npcVoice(resetGuard), "pool-voice", "going back to the automatic voice takes the pool's again");
assert.equal(npcVoice({ ...pickedGuard, ttsVoice: null }), "pool-voice", "a cleared voice takes the pool's");
const onAudioConnection = ttsConfigSchema.parse({ ...npcPool, connectionId: "audio-connection" });
assert.equal(
  npcVoice(pickedGuard, onAudioConnection),
  "pool-voice",
  "a voice picked on another voice source is not sent to this one: the NPC takes the pool's",
);
assert.equal(
  npcVoice({ ...guardNpc, ttsVoice: { id: "connection-voice", source: "audio-connection" } }, onAudioConnection),
  "connection-voice",
  "a voice picked on the Audio connection in use is read with it",
);

// #10913: a Game line's audio entry is keyed by the voice it resolved, so a line cached before an NPC's voice was picked
// is read again in the picked voice instead of replaying the old clip.
const guardSegmentKey = (npc: GameNpc) =>
  game.segmentKey(guardLine, game.signature(npcPool), [game.request(guardLine, npcPool, [npc])!]);
assert.notEqual(guardSegmentKey(pickedGuard), guardSegmentKey(guardNpc), "a picked voice reads a cached line again");
const guardSideLine: PartyDialogueLine = { character: "Fatui Guard", type: "side", content: "Halt!" };
const guardSideKey = (npc: GameNpc) =>
  game.sideKey(main, guardSideLine, 0, game.signature(npcPool), [game.request(guardLine, npcPool, [npc])!]);
assert.notEqual(guardSideKey(pickedGuard), guardSideKey(guardNpc), "a picked voice reads a cached side line again");

// #10913: the Adventure Journal's voice pick, run as GameSurface defines it, saving through useUpdateChatMetadata's own
// request code with the options GameSurface gives it. The server replaces the whole NPC list on each save. GameSurface
// callbacks the pick calls (saveGameNpcsChange, #10924) run from their own source too.
const compile = (code: string) =>
  ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const surface = componentSource("GameSurface.tsx");
const surfaceComponent = surface.statements.find(
  (statement): statement is ts.FunctionDeclaration =>
    ts.isFunctionDeclaration(statement) && statement.name?.text === "GameSurfaceComponent",
);
assert.ok(surfaceComponent?.body);
const surfaceHooks = new Map<string, ts.CallExpression>();
let pickVoiceCallback: ts.ArrowFunction | undefined;
function findSurfaceHooks(node: ts.Node): void {
  if (
    ts.isVariableDeclaration(node) &&
    ts.isIdentifier(node.name) &&
    node.initializer &&
    ts.isCallExpression(node.initializer) &&
    ts.isIdentifier(node.initializer.expression)
  ) {
    const hook = node.initializer.expression.text;
    if (["useRef", "useUpdateChatMetadata", "useCallback"].includes(hook)) {
      surfaceHooks.set(node.name.text, node.initializer);
    }
    const [callback] = node.initializer.arguments;
    if (node.name.text === "handleNpcVoiceChange" && callback && ts.isArrowFunction(callback))
      pickVoiceCallback = callback;
  }
  ts.forEachChild(node, findSurfaceHooks);
}
findSurfaceHooks(surfaceComponent.body);
assert.ok(pickVoiceCallback, "GameSurface still saves an NPC's voice pick");
const pickVoiceNames = new Set<string>();
(function collectNames(node: ts.Node): void {
  if (ts.isIdentifier(node) && !pickVoiceNames.has(node.text)) {
    pickVoiceNames.add(node.text);
    const call = surfaceHooks.get(node.text);
    if (call && (call.expression as ts.Identifier).text === "useCallback" && call.arguments[0]) {
      collectNames(call.arguments[0]);
    }
  }
  ts.forEachChild(node, collectNames);
})(pickVoiceCallback);

const chatHooks = ts.createSourceFile(
  "use-chats.ts",
  readFileSync(new URL("../../packages/client/src/hooks/use-chats.ts", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);
let metadataRequestCode = "";
(function findMetadataRequest(node: ts.Node, inHook: boolean): void {
  const hook = inHook || (ts.isFunctionDeclaration(node) && node.name?.text === "useUpdateChatMetadata");
  if (hook && ts.isPropertyAssignment(node) && ts.isIdentifier(node.name) && node.name.text === "mutationFn") {
    metadataRequestCode = node.initializer.getText(chatHooks);
    return;
  }
  ts.forEachChild(node, (child) => findMetadataRequest(child, hook));
})(chatHooks, false);
assert.ok(metadataRequestCode, "useUpdateChatMetadata still sends its own metadata request");

type HeldSave = { gameNpcs: GameNpc[]; answer: () => void; fail: () => void };
let heldSaves: HeldSave[] = [];
let savedNpcs: GameNpc[] = [];
const metadataApi = {
  patch: (_path: string, metadata: { gameNpcs: GameNpc[] }) =>
    new Promise((resolve, reject) => {
      heldSaves.push({
        gameNpcs: metadata.gameNpcs,
        answer: () => {
          savedNpcs = metadata.gameNpcs;
          resolve({});
        },
        fail: () => reject(new Error("offline")),
      });
    }),
};
const metadataRequest = new Function(
  "api",
  "trackChatMetadataSave",
  `${compile(`const request = (options) => (${metadataRequestCode});`)}\nreturn request;`,
)(metadataApi, trackChatMetadataSave) as (options: unknown) => (variables: Record<string, unknown>) => Promise<unknown>;
const settle = () => new Promise((resolve) => setImmediate(resolve));
async function answerEveryHeldSave() {
  // The server answers the newest request first whenever more than one is in flight.
  await settle();
  while (heldSaves.length > 0) {
    heldSaves.pop()!.answer();
    await settle();
  }
}

function journalVoicePicker(chatId: string, npcs: GameNpc[]) {
  const store = {
    npcs,
    activeSessionChatId: chatId,
    setNpcs(next: GameNpc[]) {
      store.npcs = next;
    },
  };
  // The game's cached chat, which saves read when the game is no longer open.
  const cache = new Map<string, unknown>([
    [JSON.stringify(chatKeys.detail(chatId)), { id: chatId, metadata: { gameNpcs: npcs } }],
  ]);
  const queryClient = {
    getQueryData: (key: readonly unknown[]) => cache.get(JSON.stringify(key)),
    setQueryData: (key: readonly unknown[], value: unknown) => cache.set(JSON.stringify(key), value),
  };
  const toasts: string[] = [];
  const activeChatIdRef = { current: chatId };
  const scope: Record<string, unknown> = {
    activeChatId: chatId,
    activeChatIdRef,
    useGameModeStore: { getState: () => store },
    normalizeGameNpcJournalName: normalizeTextForMatch,
    cleanGameNpcDisplayName: (name: string) => name,
    localizeUi: (key: string) => key,
    toastError: (_error: unknown, message: string) => toasts.push(message),
    queryClient,
    chatKeys,
    parseChatMetadata,
    patchChatMetadata,
    trackChatMetadataSave,
    claimChatMetadataFields: () => 0,
    syncCachedChat: (client: typeof queryClient, chat: { id: string }) =>
      client.setQueryData(chatKeys.detail(chat.id), chat),
  };
  // In GameSurface's order, so a callback gets the refs and metadata saves declared before it.
  for (const [name, call] of surfaceHooks) {
    if (!pickVoiceNames.has(name) || Object.hasOwn(scope, name)) continue;
    const [initial] = call.arguments;
    const value = initial
      ? new Function(
          ...Object.keys(scope),
          `${compile(`const value = (${initial.getText(surface)});`)}\nreturn value;`,
        )(...Object.values(scope))
      : undefined;
    const hook = (call.expression as ts.Identifier).text;
    scope[name] =
      hook === "useRef" ? { current: value } : hook === "useCallback" ? value : { mutateAsync: metadataRequest(value) };
  }
  const pick = new Function(
    ...Object.keys(scope),
    `${compile(`const pick = ${pickVoiceCallback!.getText(surface)};`)}\nreturn pick;`,
  )(...Object.values(scope)) as (npcName: string, voice: GameNpcVoice | null) => Promise<void>;
  // GameSurface's own NPC list save, as a portrait upload makes it, and the list in the game's cached chat.
  const saveNpcs = scope.saveGameNpcsChange as (
    chatId: string,
    change: (npcs: GameNpc[]) => GameNpc[],
  ) => Promise<void>;
  const cachedNpcs = () =>
    (queryClient.getQueryData(chatKeys.detail(chatId)) as { metadata: { gameNpcs: GameNpc[] } }).metadata.gameNpcs;
  return { pick, store, toasts, activeChatIdRef, saveNpcs, cachedNpcs };
}
const voiceA: GameNpcVoice = { id: "voice-a", source: "tts-source:elevenlabs" };
const voiceB: GameNpcVoice = { id: "voice-b", source: "tts-source:elevenlabs" };
const pip: GameNpc = { ...guardNpc, id: "pip", name: "Pip" };
const voiceOf = (npcs: GameNpc[], name: string) => npcs.find((npc) => npc.name === name)?.ttsVoice?.id;

// Two quick picks for two NPCs: each save sends the whole list, and the first one's list must not land last.
{
  heldSaves = [];
  const picker = journalVoicePicker("campaign-a", [guardNpc, pip]);
  const picks = [picker.pick("Fatui Guard", voiceA), picker.pick("Pip", voiceB)];
  await answerEveryHeldSave();
  await Promise.all(picks);
  assert.deepEqual(
    [voiceOf(savedNpcs, "Fatui Guard"), voiceOf(savedNpcs, "Pip")],
    ["voice-a", "voice-b"],
    "two quick voice picks are both saved, whatever order the server answers in",
  );
}

// A save that fails after another campaign has loaded leaves that campaign's NPC of the same name alone.
{
  heldSaves = [];
  const picker = journalVoicePicker("campaign-b", [guardNpc]);
  const pick = picker.pick("Fatui Guard", voiceA);
  await settle();
  picker.activeChatIdRef.current = "campaign-c";
  picker.store.activeSessionChatId = "campaign-c";
  picker.store.npcs = [{ ...guardNpc, ttsVoice: voiceB }];
  heldSaves.pop()!.fail();
  await pick;
  assert.equal(voiceOf(picker.store.npcs, "Fatui Guard"), "voice-b", "a failed save never changes another campaign");
  assert.equal(picker.toasts.length, 1, "the failed save is still reported");
}

// An older pick's failed save never undoes a newer pick for the same NPC.
{
  heldSaves = [];
  const picker = journalVoicePicker("campaign-d", [guardNpc]);
  const older = picker.pick("Fatui Guard", voiceA);
  const newer = picker.pick("Fatui Guard", voiceB);
  await settle();
  heldSaves.shift()!.fail();
  await older;
  assert.equal(voiceOf(picker.store.npcs, "Fatui Guard"), "voice-b", "an older failed save keeps the newer pick");
  await answerEveryHeldSave();
  await newer;
  assert.equal(voiceOf(savedNpcs, "Fatui Guard"), "voice-b", "the newer pick is the one saved");
}

// The newest pick's failed save still goes back to the voice the NPC had.
{
  heldSaves = [];
  const picker = journalVoicePicker("campaign-e", [{ ...guardNpc, ttsVoice: voiceA }]);
  const pick = picker.pick("Fatui Guard", voiceB);
  await settle();
  heldSaves.pop()!.fail();
  await pick;
  assert.equal(voiceOf(picker.store.npcs, "Fatui Guard"), "voice-a", "a failed pick goes back to the earlier voice");
}

// Two picks in a row whose saves both fail go back to the voice last saved (here the automatic one), not to the first
// failed pick, on screen and in the cached chat. A portrait saved afterwards, with another game open, keeps that
// voice (#10924).
{
  heldSaves = [];
  const picker = journalVoicePicker("campaign-f", [guardNpc]);
  const first = picker.pick("Fatui Guard", voiceA);
  const second = picker.pick("Fatui Guard", voiceB);
  await settle();
  heldSaves.shift()!.fail();
  await first;
  await settle();
  heldSaves.shift()!.fail();
  await second;
  assert.equal(voiceOf(picker.store.npcs, "Fatui Guard"), undefined, "two failed picks go back to the saved voice");
  assert.equal(voiceOf(picker.cachedNpcs(), "Fatui Guard"), undefined, "the cached chat goes back to it too");
  picker.store.activeSessionChatId = "campaign-g";
  picker.store.npcs = [];
  const portrait = picker.saveNpcs("campaign-f", (npcs) => npcs.map((npc) => ({ ...npc, avatarUrl: "/guard.png" })));
  await answerEveryHeldSave();
  await portrait;
  assert.deepEqual(
    savedNpcs.map((npc) => [npc.avatarUrl, npc.ttsVoice?.id]),
    [["/guard.png", undefined]],
    "a later portrait saves the voice last saved",
  );
}

// #11124: the voice selected in this campaign follows the active narrator source, never a connection named by a save.
{
  const shared = { ...config, local: false };
  const source = "tts-source:elevenlabs";
  const first = withGameGmVoice(shared, { source, id: "the-first" })!;
  const second = withGameGmVoice(shared, { source, id: "the-second" })!;
  assert.equal(game.request(gameNarration, first)?.voice, "the-first");
  assert.equal(game.request({ ...main, speaker: "GM" }, first)?.voice, "the-first");
  assert.equal(game.request(main, first)?.voice, shared.voice);
  assert.equal(game.request(gameNarration, second)?.voice, "the-second");
  assert.equal(game.request(gameNarration, shared)?.voice, shared.voice);
  assert.notEqual(game.signature(first), game.signature(second));
  assert.equal(withGameGmVoice(shared, null), shared);
  assert.equal(withGameGmVoice(shared, { source: "unrelated-source", id: "voice-x" }), shared);

  const own = { ...narratorSourceConfig, local: false, narratorSourceVoice: "default-narrator" };
  const override = withGameGmVoice(own, { source: own.narratorSource, id: "narrator-a" })!;
  const lost = { ...own, narratorSourceIdentity: null };
  assert.equal(withGameGmVoice(lost, { source: own.narratorSource, id: "narrator-a" }), lost);
  assert.equal(withGameGmVoice(own, { source, id: "cast-voice" }), own);
  const ownJob = (cfg: TTSConfig) => game.jobs("same-line", [game.request(gameNarration, cfg)!], cfg)[0]!;
  const sameName = { ...shared, narratorVoiceEnabled: true, narratorVoice: "the-first" };
  assert.notEqual(game.signature(first), game.signature(sameName));
  assert.notEqual(ownJob(first).textCacheKey, ownJob(sameName).textCacheKey);
  await game.generate(ownJob(first), new AbortController());
  assert.equal(generated.at(-1)?.options.campaignNarratorSource, source);
  assert.equal(generated.at(-1)?.options.audioConnectionId, undefined);
  assert.notEqual(ownJob(override).textCacheKey, ownJob(own).textCacheKey);
  assert.notEqual(ownJob(override).cacheKey, ownJob(own).cacheKey);
  await game.generate(ownJob(override), new AbortController());
  const sent = generated.at(-1)!.options;
  assert.equal(sent.voice, "narrator-a");
  assert.equal(sent.campaignNarratorSource, own.narratorSource);
  assert.equal(sent.audioConnectionId, undefined);
  assert.equal(sent.narrator, true);
  await game.generate(ownJob(own), new AbortController());
  assert.equal(generated.at(-1)?.options.narrator, true);
  assert.equal(generated.at(-1)?.options.audioConnectionId, undefined);
}
