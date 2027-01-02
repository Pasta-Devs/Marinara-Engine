import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import {
  elevenLabsModelSupportsSpeed,
  normalizeElevenLabsTtsModelId,
  setCharacterVoiceAssignment,
  TTS_API_KEY_MASK,
  ttsConfigSchema,
  type TTSConfig,
} from "../../../packages/shared/src/types/tts.js";
import {
  buildTTSVoiceRequests,
  cleanTTSInputText,
  splitTTSChunks,
  filterTTSText,
  findTTSCharacterIdBySpeakerName,
  isTTSSpeakerAmbiguous,
  getTTSEmotionCacheKeyParts,
  getTTSVoiceSourceKey,
  getCharacterNameVoice,
  withTTSVoiceRequestCacheKeys,
  getCharacterVoiceAssignment,
  getTTSPersonaVoice,
  resolveTTSMessagePersona,
  resolveTTSVoiceForSpeaker,
} from "../../../packages/client/src/lib/tts-dialogue.ts";
import {
  isCardSpeaker,
  readRpNpcVoices,
  resolveRpNpcVoice,
  rpNpcNamesRepeat,
  rpVoiceLookup,
} from "../../../packages/client/src/lib/rp-npc-voices.ts";
import { buildExtractedRoleplayTTSVoiceRequests } from "../../../packages/client/src/lib/tts-roleplay-speaker-extractor.ts";
import { isTTSUserMessageReady } from "../../../packages/client/src/lib/tts-autoplay.ts";
import { normalizeTTSPlaybackDelayMs, ttsService } from "../../../packages/client/src/lib/tts-service.ts";
import {
  buildOfficialPocketTtsForm,
  buildElevenLabsTextInput,
  fetchAllElevenLabsVoiceOptions,
  fetchElevenLabsVoiceOptions,
  parseElevenLabsModelOptions,
  resolvePocketTtsApiMode,
} from "../../../packages/server/src/services/audio/tts-provider.ts";
import {
  buildRoleplaySpeakerExtractorPrompt,
  buildRoleplaySpeakerExtractorUserPrompt,
  parseRoleplaySpeakerExtractorOutput,
} from "../../../packages/server/src/services/audio/tts-speaker-extractor.ts";
import {
  maskTTSConfigForResponse,
  prepareTTSConfigForStorage,
} from "../../../packages/server/src/services/audio/tts-settings.ts";

const encryptForTest = (value: string) => (value ? `encrypted:${value}` : "");
const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

assert.equal(resolvePocketTtsApiMode({ paths: { "/tts": {}, "/health": {} } }), "official");
assert.equal(resolvePocketTtsApiMode({ paths: { "/v1/audio/speech": {}, "/v1/voices": {} } }), "openai");
assert.deepEqual(Object.fromEntries(buildOfficialPocketTtsForm("Hello from Marinara.", "alba").entries()), {
  text: "Hello from Marinara.",
  voice_url: "alba",
});
const ttsRouteSource = ["tts-provider.ts", "tts-settings.ts", "tts-speaker-extractor.ts"]
  .map((file) => readFileSync(join(repositoryRoot, "packages/server/src/services/audio", file), "utf8"))
  .join("\n");
assert.match(
  ttsRouteSource,
  /if \(!response\.ok\) \{[\s\S]{0,120}pocketTtsApiModeCache\.delete\(base\)[\s\S]{0,180}catch \{[\s\S]{0,120}pocketTtsApiModeCache\.delete\(base\)/u,
  "Failed PocketTTS OpenAPI probes must not remain cached",
);
assert.match(
  ttsRouteSource,
  /clearPocketTtsApiModeCache\(existing\);\s*clearPocketTtsApiModeCache\(storedConfig\);/u,
  "Saving TTS settings must invalidate the old and new PocketTTS mode cache entries",
);
assert.match(
  ttsRouteSource,
  /\[debug\/tts\/speaker-extractor\] raw response:/u,
  "Speaker extractor debug mode must log the provider's raw response",
);

assert.deepEqual(
  parseElevenLabsModelOptions([
    { model_id: "eleven_v3", name: "Eleven v3", can_do_text_to_speech: true },
    { model_id: "eleven_ttv_v3", name: "Voice Design", can_do_text_to_speech: false },
    { name: "Missing ID", can_do_text_to_speech: true },
  ]),
  [{ id: "eleven_v3", name: "Eleven v3" }],
);

process.env.TTS_LOCAL_URLS_ENABLED = "true";
const observedVoiceRequests: Array<{
  apiKey: string | undefined;
  pathname: string;
  pageSize: string | null;
}> = [];
const unexpectedVoiceRequests: string[] = [];
const elevenLabsMock = createServer((request, response) => {
  const url = new URL(request.url ?? "/", "http://localhost");
  const apiKey = request.headers["xi-api-key"];
  observedVoiceRequests.push({
    apiKey: typeof apiKey === "string" ? apiKey : undefined,
    pathname: url.pathname,
    pageSize: url.searchParams.get("page_size"),
  });
  if (
    (apiKey !== "test-elevenlabs-key" && apiKey !== "compressed-error-key") ||
    url.pathname !== "/v2/voices" ||
    url.searchParams.get("page_size") !== "100" ||
    (url.searchParams.has("next_page_token") && url.searchParams.get("next_page_token") !== "custom-page-2")
  ) {
    const detail = `Unexpected voice request: key=${String(apiKey)}, path=${url.pathname}, page_size=${String(url.searchParams.get("page_size"))}`;
    unexpectedVoiceRequests.push(detail);
    response.writeHead(500, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ detail }));
    return;
  }
  if (apiKey === "compressed-error-key") {
    const body = gzipSync(
      JSON.stringify({
        detail: {
          status: "invalid_api_key",
          message:
            url.searchParams.get("voice_type") === "saved"
              ? "Saved ElevenLabs voices are unavailable for this key."
              : "The supplied ElevenLabs API key is invalid.",
        },
      }),
    );
    response.writeHead(401, {
      "Content-Type": "application/json",
      "Content-Encoding": "gzip",
      "Content-Length": String(body.length),
    });
    response.end(body);
    return;
  }

  if (url.searchParams.get("voice_type") === "saved") {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(
      JSON.stringify({
        voices: [
          { voice_id: "personal-second", name: "Personal Second", category: "generated" },
          { voice_id: "saved-custom", name: "Saved Custom Voice", category: "professional" },
        ],
        has_more: false,
        next_page_token: null,
      }),
    );
    return;
  }
  response.writeHead(200, { "Content-Type": "application/json" });
  if (!url.searchParams.get("next_page_token")) {
    response.end(
      JSON.stringify({
        voices: [{ voice_id: "personal-first", name: "Personal First", category: "cloned" }],
        has_more: true,
        next_page_token: "custom-page-2",
      }),
    );
    return;
  }
  response.end(
    JSON.stringify({
      voices: [{ voice_id: "personal-second", name: "Personal Second", category: "generated" }],
      has_more: false,
      next_page_token: null,
    }),
  );
});
await new Promise<void>((resolve) => elevenLabsMock.listen(0, "127.0.0.1", resolve));
try {
  const address = elevenLabsMock.address();
  assert.ok(address && typeof address !== "string");
  const paginatedVoices = await fetchElevenLabsVoiceOptions(`http://127.0.0.1:${address.port}`, "test-elevenlabs-key", {
    voice_type: "personal",
  });
  assert.deepEqual(
    paginatedVoices.map((voice) => voice.id),
    ["personal-first", "personal-second"],
  );
  const allVoices = await fetchAllElevenLabsVoiceOptions(`http://127.0.0.1:${address.port}`, "test-elevenlabs-key");
  assert.deepEqual(
    allVoices.map((voice) => voice.id),
    ["personal-first", "personal-second", "saved-custom"],
  );
  await assert.rejects(
    fetchElevenLabsVoiceOptions(`http://127.0.0.1:${address.port}`, "compressed-error-key"),
    /The supplied ElevenLabs API key is invalid\./,
  );
  await assert.rejects(
    fetchAllElevenLabsVoiceOptions(`http://127.0.0.1:${address.port}`, "compressed-error-key"),
    (error) => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /^ElevenLabs voice discovery failed:/);
      assert.match(error.message, /The supplied ElevenLabs API key is invalid\./);
      assert.match(error.message, /Saved ElevenLabs voices are unavailable for this key\./);
      return true;
    },
  );
  assert.ok(observedVoiceRequests.length > 0);
  assert.ok(observedVoiceRequests.every(({ pathname, pageSize }) => pathname === "/v2/voices" && pageSize === "100"));
  assert.deepEqual(unexpectedVoiceRequests, []);
} finally {
  await new Promise<void>((resolve, reject) => {
    elevenLabsMock.close((error) => (error ? reject(error) : resolve()));
  });
}

const legacyConfigWithoutDialoguePause = ttsConfigSchema.parse({});
assert.equal(legacyConfigWithoutDialoguePause.dialoguePauseMs, 1000);
assert.equal(legacyConfigWithoutDialoguePause.skipTagContent, false);
assert.equal(legacyConfigWithoutDialoguePause.skipCodeBlocks, true);
assert.equal(legacyConfigWithoutDialoguePause.skipBracketedText, false);
const filteredConfig = ttsConfigSchema.parse({ skipTagContent: true, skipBracketedText: true });
const detailedCue = "[Low, steady voice, restrained urgency] Stay close. [Brief pause] Keep moving.";
const emotionalConfig = ttsConfigSchema.parse({
  skipBracketedText: true,
  roleplaySpeakerExtractorEmotionsEnabled: true,
});
assert.deepEqual(splitTTSChunks(detailedCue, emotionalConfig), [detailedCue]);
for (const cue of [
  "[Low, steady voice, restrained urgency]",
  "[Quietly with controlled fear]",
  "[Quietly. With controlled fear]",
]) {
  const line = `${"word ".repeat(177)}${cue} stay close.`;
  const chunks = splitTTSChunks(line, emotionalConfig);
  assert.ok(chunks.length > 1 && chunks.every((chunk) => chunk.length <= 900));
  assert.ok(
    chunks.some((chunk) => chunk.includes(cue)),
    "a detailed cue must stay in one audio request",
  );
  assert.equal(chunks.join(" "), line.trim(), "chunking preserves the words and the complete delivery cue");
}
const unclosedBracketLine = `${"word ".repeat(181)}[unfinished cue`;
const unclosedBracketChunks = splitTTSChunks(unclosedBracketLine, emotionalConfig);
assert.ok(unclosedBracketChunks.length > 1 && unclosedBracketChunks.every((chunk) => chunk.length <= 900));
assert.equal(
  unclosedBracketChunks.join("").replace(/\s/g, ""),
  unclosedBracketLine.replace(/\s/g, ""),
  "splitting oversized speech retains an unclosed bracket and every non-whitespace character",
);
assert.deepEqual(splitTTSChunks(detailedCue, filteredConfig), ["Stay close. Keep moving."]);
assert.equal(cleanTTSInputText("[main] [happy] Hello. [side]", emotionalConfig), "[happy] Hello.");
assert.equal(
  cleanTTSInputText("[Mari][main][angry]: [Quietly, with controlled fear] Stay.", emotionalConfig),
  "[Quietly, with controlled fear] Stay.",
  "speaker structure stays silent while descriptive delivery cues survive",
);
const detailedSource = '"Stay close. Keep moving."';
const annotatedDialogue = '[Low, steady voice, restrained urgency] "Stay close. [Brief pause] Keep moving."';
const detailedSegments = parseRoleplaySpeakerExtractorOutput(
  JSON.stringify({ dialogue: [{ speaker: "Mari", text: detailedSource, speech: annotatedDialogue }] }),
  detailedSource,
  true,
).segments;
assert.equal(buildExtractedRoleplayTTSVoiceRequests(detailedSegments, emotionalConfig)[0]?.text, annotatedDialogue);
assert.equal(
  buildExtractedRoleplayTTSVoiceRequests(detailedSegments, filteredConfig)[0]?.text,
  detailedSource,
  "turning emotional cues off keeps the existing skip-brackets behavior",
);
// Exercise the component's cache helpers without mounting its browser-only combat surface.
const combatSource = ts.createSourceFile(
  "GameCombatUI.tsx",
  readFileSync(join(repositoryRoot, "packages/client/src/components/game/GameCombatUI.tsx"), "utf8"),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const combatCacheFunctions = ["hashCombatVoiceKey", "buildCombatVoiceConfigSignature", "buildCombatVoiceLineKey"];
const combatCacheCode = combatCacheFunctions
  .map((name) => {
    const declaration = combatSource.statements.find(
      (statement) => ts.isFunctionDeclaration(statement) && statement.name?.text === name,
    );
    assert.ok(declaration, `${name} remains available for the combat cache regression`);
    return declaration.getText(combatSource);
  })
  .join("\n");
const combatCache = new Function(
  "getTTSEmotionCacheKeyParts",
  `${ts.transpileModule(combatCacheCode, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText}
   return { signature: buildCombatVoiceConfigSignature, key: buildCombatVoiceLineKey };`,
)(getTTSEmotionCacheKeyParts) as {
  signature: (config: typeof filteredConfig) => string;
  key: (
    signature: string,
    line: { character: string; type: string; content: string },
    chunks: string[],
    voice?: string,
  ) => string;
};
const combatLine = { character: "Mari", type: "main", content: "Strike! [Private tactic] <secret>Wait.</secret>" };
const combatConfig = ttsConfigSchema.parse({});
const combatSignature = combatCache.signature(combatConfig);
const combatKey = combatCache.key(combatSignature, combatLine, splitTTSChunks(combatLine.content, combatConfig));
for (const flag of ["skipTagContent", "skipCodeBlocks", "skipBracketedText"] as const) {
  const changed = { ...combatConfig, [flag]: !combatConfig[flag] };
  assert.notEqual(combatCache.signature(changed), combatSignature, `${flag} must invalidate combat audio`);
  assert.notEqual(
    combatCache.key(combatCache.signature(changed), combatLine, splitTTSChunks(combatLine.content, changed)),
    combatKey,
  );
}
assert.notEqual(
  combatCache.key(combatSignature, combatLine, ["Strike!", "Wait."]),
  combatCache.key(combatSignature, combatLine, ["Strike! Wait."]),
  "A changed filtered chunk boundary cannot reuse audio by chunk index",
);
assert.notEqual(
  combatCache.key(combatSignature, combatLine, ["Strike!"]),
  combatCache.key(combatSignature, combatLine, ["Wait."]),
  "Combat audio is keyed to the text actually spoken",
);
assert.equal(
  cleanTTSInputText("Visible <simulation>private <b>nested</b> planning</simulation> ending.", filteredConfig),
  "Visible ending.",
);
assert.equal(
  cleanTTSInputText("Visible <!-- <unclosed> --> <div>card</div> ending.", filteredConfig),
  "Visible ending.",
);
assert.equal(
  cleanTTSInputText("<div>Readable card</div> [aside]", legacyConfigWithoutDialoguePause),
  "Readable card [aside]",
);
assert.deepEqual(splitTTSChunks("Before.\n```xml\n<secret>hidden</secret>\n```\nAfter.", filteredConfig), [
  "Before.",
  "After.",
]);
assert.equal(cleanTTSInputText("Before '''\nprivate code\n''' after.", filteredConfig), "Before after.");
assert.equal(
  cleanTTSInputText("Before ```text\nspoken code\n``` after.", { skipCodeBlocks: false }),
  "Before spoken code after.",
);
assert.equal(
  cleanTTSInputText("Before [private aside] [linked aside](https://example.invalid) after.", filteredConfig),
  "Before after.",
);
assert.deepEqual(
  buildTTSVoiceRequests(
    '<speaker="Mari">"Hello." <simulation>"Do not read."</simulation></speaker>',
    filteredConfig,
  ).map((request) => ({ text: request.text, speaker: request.speaker })),
  [{ text: "Hello.", speaker: "Mari" }],
);
assert.ok(
  !filterTTSText("Visible <simulation>secret thought</simulation>", filteredConfig).includes("secret"),
  "Speaker extraction must receive filtered text",
);

// #10798: a chat character's "Name:" line prefix picks the voice and is never read, as the Conversation bubble hides
// it, and spoken lines skip emojis, shortcodes and stickers (on by default).
assert.equal(legacyConfigWithoutDialoguePause.skipEmojis, true);
const prefixCast = [
  ["mira-id", { name: "Mira" }],
  ["lilya-id", { name: "Lilya" }],
  ["kai-id", { name: "Kai Okada", convoDisplayName: "Kai" }],
] as const;
const prefixConfig = ttsConfigSchema.parse({
  voice: "shared-voice",
  voiceMode: "per-character",
  voiceAssignments: [
    { characterId: "mira-id", characterName: "Mira", voice: "mira-voice" },
    { characterId: "lilya-id", characterName: "Lilya", voice: "lilya-voice" },
    { characterId: "kai-id", characterName: "Kai Okada", voice: "kai-voice" },
  ],
});
const prefixLines = (text: string, config: TTSConfig = prefixConfig) =>
  buildTTSVoiceRequests(text, config, "Mira", "mira-id", (speaker) =>
    findTTSCharacterIdBySpeakerName(speaker, prefixCast),
  ).map((request) => [request.text, request.voice]);
assert.deepEqual(prefixLines("Hello! How are you doing today?\n\nLilya: I was hoping you'd stop by!"), [
  ["Hello! How are you doing today?", "mira-voice"],
  ["I was hoping you'd stop by!", "lilya-voice"],
]);
assert.deepEqual(
  prefixLines("Kai: Morning.\nStill here.\nNote: keep this."),
  [["Morning. Still here. Note: keep this.", "kai-voice"]],
  "a Conversation display name is a prefix; a word that names nobody stays in the line",
);
assert.deepEqual(
  prefixLines('Lilya: "Stay," she said.', ttsConfigSchema.parse({ ...prefixConfig, dialogueOnly: true })),
  [["Stay,", "lilya-voice"]],
);
const emojiDefaults = ttsConfigSchema.parse({});
assert.equal(
  cleanTTSInputText("Hi 👋🏽 there :wave: sticker:party_cat: 🇺🇸 👨‍👩‍👧 :fire::fire: 1️⃣ ok!", emojiDefaults),
  "Hi there ok!",
);
assert.equal(
  cleanTTSInputText("Meet at 10:30:45, std::vector:: too.", emojiDefaults),
  "Meet at 10:30:45, std::vector:: too.",
);
assert.deepEqual(buildTTSVoiceRequests("😂👍!!\n\nsticker:kekw:", emojiDefaults), [], "nothing to synthesize");
assert.equal(cleanTTSInputText("😂 `hidden` !!", emojiDefaults), "", "what is left once code goes is no speech");
assert.deepEqual(
  prefixLines("<code>\nLilya: do not read this\n</code>\nVisible."),
  [["Visible.", "mira-voice"]],
  "a name line inside a non-speech block does not split the block open",
);
assert.equal(
  cleanTTSInputText("Hi 👋 sticker:cat: there", { ...emojiDefaults, skipEmojis: false }),
  "Hi 👋 sticker:cat: there",
);
assert.equal(cleanTTSInputText("[sighs] Fine 🙄", emotionalConfig), "[sighs] Fine", "emotion cues stay");
assert.deepEqual(
  buildExtractedRoleplayTTSVoiceRequests([{ kind: "dialogue", speaker: "Lilya", text: "[Happy] 😂" }], emotionalConfig),
  [],
  "a cue left alone once the emoji goes is no speech",
);
assert.equal(cleanTTSInputText("[Happy] 😂", { ...emotionalConfig, skipEmojis: false }), "[Happy] 😂");
assert.deepEqual(
  prefixLines('<div title="\nLilya: hidden\n">Visible.</div>'),
  [["Visible.", "mira-voice"]],
  "a name line inside a tag does not split the tag open",
);
assert.deepEqual(
  prefixLines('<p title="\nLilya: hidden\n"><speaker="Lilya">Hi.</speaker></p>'),
  [["Hi.", "lilya-voice"]],
  "speaker tags survive the markup that goes before the split",
);
assert.deepEqual(
  prefixLines("`Lilya: do not read`\nVisible."),
  [["Visible.", "mira-voice"]],
  "a name line inside inline code does not split the code open",
);

const legacySubSecondPause = ttsConfigSchema.parse({ dialoguePauseMs: 300 });
assert.equal(legacySubSecondPause.dialoguePauseMs, 1000);

const dialogueConfig = ttsConfigSchema.parse({ dialogueOnly: true, dialoguePauseMs: 3000 });
const twoUtterances = buildTTSVoiceRequests('"First line." "Second line."', dialogueConfig);
assert.deepEqual(
  twoUtterances.map((request) => request.pauseAfterMs),
  [3000, undefined],
);

const threeUtterances = buildTTSVoiceRequests('"First." "Second." "Third."', dialogueConfig);
assert.deepEqual(
  threeUtterances.map((request) => request.pauseAfterMs),
  [3000, 3000, undefined],
);

const longDialogue = `${"A".repeat(950)}. Short ending.`;
const splitUtteranceRequests = buildTTSVoiceRequests(`"${longDialogue}" "Next line."`, dialogueConfig);
assert.ok(splitUtteranceRequests.length > 2);
assert.ok(splitUtteranceRequests.slice(0, -2).every((request) => request.pauseAfterMs === undefined));
assert.equal(splitUtteranceRequests.at(-2)?.pauseAfterMs, 3000);
assert.equal(splitUtteranceRequests.at(-1)?.pauseAfterMs, undefined);

const fullMessageConfig = ttsConfigSchema.parse({ dialogueOnly: false, dialoguePauseMs: 3000 });
const fullMessageRequests = buildTTSVoiceRequests('"First." "Second."', fullMessageConfig);
assert.ok(fullMessageRequests.every((request) => request.pauseAfterMs === undefined));

const legacyZeroPauseConfig = ttsConfigSchema.parse({ dialogueOnly: true, dialoguePauseMs: 0 });
const legacyZeroPauseRequests = buildTTSVoiceRequests('"First." "Second."', legacyZeroPauseConfig);
assert.deepEqual(
  legacyZeroPauseRequests.map((request) => request.pauseAfterMs),
  [1000, undefined],
);

const maximumPauseConfig = ttsConfigSchema.parse({ dialogueOnly: true, dialoguePauseMs: 60_000 });
const maximumPauseRequests = buildTTSVoiceRequests('"First." "Second."', maximumPauseConfig);
assert.deepEqual(
  maximumPauseRequests.map((request) => request.pauseAfterMs),
  [60_000, undefined],
);
assert.equal(normalizeTTSPlaybackDelayMs(60_000), 60_000);
assert.equal(normalizeTTSPlaybackDelayMs(60_001), 60_000);
assert.equal(normalizeTTSPlaybackDelayMs(-1), 0);
assert.equal(normalizeTTSPlaybackDelayMs(Number.NaN), 0);
assert.throws(() => ttsConfigSchema.parse({ dialoguePauseMs: 60_001 }));

const originalFetch = globalThis.fetch;
const originalAudioDescriptor = Object.getOwnPropertyDescriptor(globalThis, "Audio");
let activeTTSRequests = 0;
let peakActiveTTSRequests = 0;
const startedTTSChunks: number[] = [];
const observedSequenceRequests: Array<Record<string, unknown>> = [];

class RegressionAudio {
  volume = 1;
  muted = false;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;

  src = "";
  constructor(_url?: string) {}
  removeAttribute(name: string): void {
    if (name === "src") this.src = "";
  }
  load(): void {}

  play(): Promise<void> {
    if (!this.src.startsWith("data:audio/")) setTimeout(() => this.onended?.(), 0);
    return Promise.resolve();
  }

  pause(): void {}
}

try {
  Object.defineProperty(globalThis, "Audio", { configurable: true, value: RegressionAudio });
  globalThis.fetch = async (input, init) => {
    assert.equal(input, "/api/tts/speak");
    observedSequenceRequests.push(JSON.parse(String(init?.body)));
    activeTTSRequests += 1;
    peakActiveTTSRequests = Math.max(peakActiveTTSRequests, activeTTSRequests);
    const exceedsProviderConcurrency = activeTTSRequests > 1;
    await new Promise((resolve) => setTimeout(resolve, 5));
    activeTTSRequests -= 1;
    if (exceedsProviderConcurrency) {
      return new Response(JSON.stringify({ error: "Provider concurrency limit reached" }), {
        status: 502,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(new Blob(["audio"]), { status: 200, headers: { "Content-Type": "audio/mpeg" } });
  };

  await ttsService.speakSequence(
    [
      { text: "First narration.", voice: "first-voice" },
      { text: "Second narration.", voice: "second-voice" },
      { text: "Third narration.", voice: "third-voice" },
    ],
    "tts-concurrency-regression",
    {
      throwOnError: true,
      audioConnectionId: "selected-tts-connection",
      onChunkStart: (_request, index) => startedTTSChunks.push(index),
    },
  );
  assert.equal(peakActiveTTSRequests, 1, "Non-progressive TTS pre-generation must respect serial providers");
  assert.deepEqual(startedTTSChunks, [0, 1, 2], "A provider limit must not silently remove narration chunks");
  assert.deepEqual(
    observedSequenceRequests.map(({ voice, audioConnectionId }) => ({ voice, audioConnectionId })),
    [
      { voice: "first-voice", audioConnectionId: "selected-tts-connection" },
      { voice: "second-voice", audioConnectionId: "selected-tts-connection" },
      { voice: "third-voice", audioConnectionId: "selected-tts-connection" },
    ],
    "each actual chunk uses the selected speech connection and its own assigned voice",
  );
  assert.equal(ttsService.getState(), "idle");
  assert.equal(ttsService.getPlayback(), null);

  let failedProgressiveFetches = 0;
  globalThis.fetch = async () => {
    failedProgressiveFetches += 1;
    return new Response(JSON.stringify({ error: "First chunk failed" }), {
      status: 502,
      headers: { "Content-Type": "application/json" },
    });
  };
  await ttsService.speakSequence(
    [{ text: "Failed first chunk." }, { text: "Must not start." }, { text: "Also must not start." }],
    "tts-progressive-failure",
    { progressive: true },
  );
  assert.equal(failedProgressiveFetches, 1, "Progressive TTS must not start a later request after a chunk fails");

  const callerAbortController = new AbortController();
  const callerSignal = callerAbortController.signal;
  const callerAddEventListener = callerSignal.addEventListener.bind(callerSignal);
  const callerRemoveEventListener = callerSignal.removeEventListener.bind(callerSignal);
  let callerAbortListenersAdded = 0;
  let callerAbortListenersRemoved = 0;
  Object.defineProperty(callerSignal, "addEventListener", {
    configurable: true,
    value: (...args: Parameters<AbortSignal["addEventListener"]>) => {
      if (args[0] === "abort") callerAbortListenersAdded += 1;
      return callerAddEventListener(...args);
    },
  });
  Object.defineProperty(callerSignal, "removeEventListener", {
    configurable: true,
    value: (...args: Parameters<AbortSignal["removeEventListener"]>) => {
      if (args[0] === "abort") callerAbortListenersRemoved += 1;
      return callerRemoveEventListener(...args);
    },
  });
  let staleFetchStarted!: () => void;
  const staleFetchReady = new Promise<void>((resolve) => {
    staleFetchStarted = resolve;
  });
  globalThis.fetch = async (_input, init) => {
    const request = JSON.parse(String(init?.body));
    assert.equal(request.audioConnectionId, "", "an explicit legacy-settings sentinel is forwarded unchanged");
    assert.equal(request.voice, "cancel-voice");
    staleFetchStarted();
    return await new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    });
  };
  const staleSequence = ttsService.speakSequence(
    [{ text: "Cancelled narration.", voice: "cancel-voice", cacheKey: "tts-abort-cleanup-regression" }],
    "tts-abort-cleanup",
    { signal: callerSignal, audioConnectionId: "" },
  );
  await staleFetchReady;
  ttsService.stop();
  await staleSequence;
  assert.equal(callerAbortListenersAdded, 1, "TTS should attach one caller abort listener per sequence");
  assert.equal(callerAbortListenersRemoved, 1, "A superseded TTS sequence must detach its caller abort listener");
  assert.equal(ttsService.getState(), "idle", "cancelling the chosen connection returns speech to idle");
  assert.equal(ttsService.getPlayback(), null);
} finally {
  ttsService.stop();
  globalThis.fetch = originalFetch;
  if (originalAudioDescriptor) Object.defineProperty(globalThis, "Audio", originalAudioDescriptor);
  else Reflect.deleteProperty(globalThis, "Audio");
}

assert.equal(legacyConfigWithoutDialoguePause.roleplaySpeakerExtractorEnabled, false);
assert.equal(legacyConfigWithoutDialoguePause.roleplaySpeakerExtractorConnectionId, "");
assert.equal(legacyConfigWithoutDialoguePause.roleplaySpeakerExtractorEmotionsEnabled, false);

assert.deepEqual(
  parseRoleplaySpeakerExtractorOutput(
    '{"dialogue":[]}',
    '<speaker="Mira">Wait</speaker><speaker="Mira">Listen</speaker>',
    false,
  ).segments,
  [
    { kind: "dialogue", speaker: "Mira", text: "Wait" },
    { kind: "dialogue", speaker: "Mira", text: "Listen" },
  ],
);

const wrapped = '<speaker="Mira">"Yes."</speaker>';
const annotated = (speech: string) =>
  parseRoleplaySpeakerExtractorOutput(
    JSON.stringify({ dialogue: [{ speaker: "Mira", text: wrapped, speech }] }),
    wrapped,
    true,
  ).segments;
assert.deepEqual(annotated('[bright] "Yes."'), [{ kind: "dialogue", speaker: "Mira", text: '[bright] "Yes."' }]);
assert.throws(() => annotated('[bright] "No."'), /changed dialogue/);

const taggedReply = '<speaker="Mira">"Wait."</speaker> A bell rings. <speaker="Ash">"Wait."</speaker> "Go!"';
const taggedOutput = JSON.stringify({
  dialogue: [
    { speaker: "Wrong", text: '"Wait."', speech: '[quiet] "Wait."' },
    { speaker: "Wrong", text: '"Wait."' },
    { speaker: "Lee", text: '"Go!"' },
  ],
});
assert.deepEqual(parseRoleplaySpeakerExtractorOutput(taggedOutput, taggedReply, true).segments, [
  { kind: "dialogue", speaker: "Mira", text: '[quiet] "Wait."' },
  { kind: "narration", text: "A bell rings." },
  { kind: "dialogue", speaker: "Ash", text: '"Wait."' },
  { kind: "dialogue", speaker: "Lee", text: '"Go!"' },
]);
assert.deepEqual(
  parseRoleplaySpeakerExtractorOutput(
    '{"dialogue":[]}',
    '&lt;speaker=&quot;Mira&quot;&gt;First&lt;/speaker&gt;<speaker="Ash">Next</speaker>',
    false,
  ).segments,
  [
    { kind: "dialogue", speaker: "Mira", text: "First" },
    { kind: "dialogue", speaker: "Ash", text: "Next" },
  ],
);

// A tag without a usable name leaves the speaker to the model instead of failing the whole script.
for (const name of ["", " ", "x".repeat(121)])
  assert.deepEqual(
    parseRoleplaySpeakerExtractorOutput(
      '{"dialogue":[{"speaker":"Mira","text":"Hi."}]}',
      `<speaker="${name}">Hi.</speaker>`,
      false,
    ).segments,
    [{ kind: "dialogue", speaker: "Mira", text: "Hi." }],
  );

// Actions inside a tag are read by the narrator; emphasis, missed quotes and stray markup stay with the speaker.
const actionReply =
  '<speaker="Raven">*She folds her arms.* I *really* mean it. She looks away. Go.</speaker><speaker="Ash">*Grins.* "Fine." "Later."</speaker>';
assert.deepEqual(
  parseRoleplaySpeakerExtractorOutput(
    JSON.stringify({
      dialogue: [
        { speaker: "Raven", text: "I *really* mean it.", speech: "[flat] I *really* mean it." },
        { speaker: "Raven", text: "Go." },
        { speaker: "Ash", text: '"Fine."' },
      ],
    }),
    actionReply,
    true,
  ).segments,
  [
    { kind: "narration", text: "*She folds her arms.*" },
    { kind: "dialogue", speaker: "Raven", text: "[flat] I *really* mean it." },
    { kind: "narration", text: "She looks away." },
    { kind: "dialogue", speaker: "Raven", text: "Go." },
    { kind: "narration", text: "*Grins.*" },
    { kind: "dialogue", speaker: "Ash", text: '"Fine." "Later."' },
  ],
);

// A quoted word inside an action is not speech, also when the model leaves the quote marks out of a line. Speech it
// missed between actions stays with the speaker.
const taggedTurn = (reply: string, ...lines: string[]) =>
  parseRoleplaySpeakerExtractorOutput(
    JSON.stringify({ dialogue: lines.map((text) => ({ speaker: "Ash", text })) }),
    `<speaker="Ash">${reply}</speaker>`,
    false,
  ).segments.map((segment) => `${segment.kind}: ${segment.text}`);
assert.deepEqual(taggedTurn('She points at the "Exit" sign. "Go."', '"Go."'), [
  'narration: She points at the "Exit" sign.',
  'dialogue: "Go."',
]);
assert.deepEqual(taggedTurn('She smiles. "Go." She waits. "Now."', "Go.", "Now."), [
  "narration: She smiles.",
  'dialogue: "Go."',
  "narration: She waits.",
  'dialogue: "Now."',
]);
assert.deepEqual(taggedTurn("“Go.” He turns. “I mean it,” he adds. “Now.”", "“Go.”", "“Now.”"), [
  "dialogue: “Go.”",
  "narration: He turns.",
  "dialogue: “I mean it,”",
  "narration: he adds.",
  "dialogue: “Now.”",
]);
assert.deepEqual(taggedTurn('"Go." "Later"', '"Go."'), ['dialogue: "Go." "Later"']);

// A word a long reply repeats is refused as a sound effect quickly: every cue used to read the whole reply each time.
const repetitive = "Thud goes the door. ".repeat(5000);
const soundsStarted = performance.now();
assert.equal(
  parseRoleplaySpeakerExtractorOutput(
    JSON.stringify({
      dialogue: [{ speaker: "Ash", text: '"Go."' }],
      sounds: Array.from({ length: 10 }, () => ({ text: "Thud", speech: "[dull] Thud" })),
    }),
    `${repetitive}"Go."`,
    true,
  ).segments.length,
  2,
);
assert.ok(performance.now() - soundsStarted < 2000, "ten cues in a long reply are checked in well under two seconds");

// A sound effect on its own gets a line with its cue. A bad one is left alone and never costs the dialogue.
const soundReply = 'You push. *Whumm.* Gold rolls up. "What?" The door goes thud and shuts.\n\nSPLOOSH\n\nSilence.';
const withSounds = (sounds: unknown) =>
  parseRoleplaySpeakerExtractorOutput(
    JSON.stringify({ dialogue: [{ speaker: "Suzu", text: '"What?"' }], sounds }),
    soundReply,
    true,
  ).segments.map((segment) => segment.text);
assert.deepEqual(
  withSounds([
    { text: "Whumm.", speech: "[deep boom] Whumm." },
    { text: "thud", speech: "[dull] thud" },
    { text: "SPLOOSH", speech: "[huge wet splash] SPLOOSH" },
    { text: "Silence.", speech: "[quiet] Nothing." },
    { text: "Bang!", speech: "[sharp] Bang!" },
  ]),
  [
    "You push.",
    "[deep boom] Whumm.",
    "Gold rolls up.",
    '"What?"',
    "The door goes thud and shuts.",
    "[huge wet splash] SPLOOSH",
    "Silence.",
  ],
);
// The same sound inside a sentence first: the one that stands on its own gets the cue.
assert.deepEqual(
  parseRoleplaySpeakerExtractorOutput(
    JSON.stringify({
      dialogue: [{ speaker: "Suzu", text: '"What?"' }],
      sounds: [{ text: "Thud", speech: "[dull] Thud" }],
    }),
    'Thud goes the door. "What?"\n\nThe wall says Thud again.\n\nThud\n\nSilence.',
    true,
  ).segments.map((segment) => segment.text),
  ["Thud goes the door.", '"What?"', "The wall says Thud again.", "[dull] Thud", "Silence."],
);
assert.equal(withSounds("nonsense").length, 3);
assert.equal(withSounds(undefined).length, 3);

const extractorMessage = 'Dottore sighs. "Enough of this," he says. A pause follows. "Skill issue," Mari chuckles.';
const extractedSegments = parseRoleplaySpeakerExtractorOutput(
  JSON.stringify({
    dialogue: [
      { speaker: "Dottore", text: '"Enough of this,"', speech: '[irritated] "Enough of this,"' },
      { speaker: "Mari", text: '"Skill issue,"', speech: '[chuckle] "Skill issue,"' },
    ],
  }),
  extractorMessage,
  true,
).segments;
assert.deepEqual(extractedSegments, [
  { kind: "narration", text: "Dottore sighs." },
  { kind: "dialogue", speaker: "Dottore", text: '[irritated] "Enough of this,"' },
  { kind: "narration", text: "he says. A pause follows." },
  { kind: "dialogue", speaker: "Mari", text: '[chuckle] "Skill issue,"' },
  { kind: "narration", text: "Mari chuckles." },
]);
assert.throws(
  () =>
    parseRoleplaySpeakerExtractorOutput(
      JSON.stringify({ dialogue: [{ speaker: "Dottore", text: '"Changed dialogue"' }] }),
      extractorMessage,
      false,
    ),
  /changed or could not locate/,
);
assert.throws(
  () =>
    parseRoleplaySpeakerExtractorOutput(
      JSON.stringify({
        dialogue: [
          {
            speaker: "Dottore",
            text: '"Enough of this,"',
            speech: '[irritated] "I have had enough,"',
          },
        ],
      }),
      extractorMessage,
      true,
    ),
  /changed dialogue while adding emotion indicators/,
);
assert.throws(
  () =>
    parseRoleplaySpeakerExtractorOutput(
      JSON.stringify({
        dialogue: [{ speaker: "Dottore", text: '"Wait  here."', speech: '[tense] "Wait here."' }],
      }),
      'Dottore says, "Wait  here."',
      true,
    ),
  /changed dialogue while adding emotion indicators/,
  "emotion annotation must not normalize or rewrite source whitespace",
);
assert.deepEqual(
  parseRoleplaySpeakerExtractorOutput(
    JSON.stringify({
      dialogue: [{ speaker: "Dottore", text: '"Use [A] now."', speech: '[firm] "Use [A] now."' }],
    }),
    'Dottore orders, "Use [A] now."',
    true,
  ).segments,
  [
    { kind: "narration", text: "Dottore orders," },
    { kind: "dialogue", speaker: "Dottore", text: '[firm] "Use [A] now."' },
  ],
  "source-authored brackets must survive alongside inserted emotion indicators",
);
assert.match(
  buildRoleplaySpeakerExtractorPrompt({
    group: "Lab group",
    user: "Mari",
    characters: ["Dottore", "Mari"],
    messageAuthor: "Dottore",
    includeEmotions: true,
  }),
  /"speech":"Exact dialogue with only inserted \[indicators\]"/,
);
assert.match(
  buildRoleplaySpeakerExtractorPrompt({
    group: "Lab group",
    user: "Mari",
    characters: ["Dottore", "Mari"],
    messageAuthor: "Dottore",
    includeEmotions: true,
  }),
  /\[Low, steady voice, restrained irritation\].*\[Firm, controlled impatience\].*\[sigh\]/s,
);
assert.match(
  buildRoleplaySpeakerExtractorPrompt({
    group: "Lab group",
    user: "Mari",
    characters: ["Dottore", "Maukie"],
    messageAuthor: "Maukie",
    includeEmotions: true,
  }),
  /response was generated for Maukie.*exact name.*not explicitly attributed to a different speaker/su,
);
const responsesCompatibleExtractorInput = buildRoleplaySpeakerExtractorUserPrompt('Columbina says, "Sing."');
assert.match(responsesCompatibleExtractorInput, /\bjson\b/u);
assert.match(responsesCompatibleExtractorInput, /Message to prepare:\nColumbina says, "Sing\."/u);

const reportedLongRoleplayMessage = `Columbina guides the clam’s narrow hinge into the freshly scored bolt.

“One verse. When it ends, the sea remembers its weight.”

Her first note vibrates through Mari’s teeth. Moonlight spreads in pale rings, and the surrounding ocean leans away from Belleau. Mari’s new Hydro sense reels beneath the scale of it: tons of water peel from the maintenance throat and gather in a revolving halo behind Columbina.

Warm air hisses through the rosette.

The scratched bolt turns by a quarter. Hidden cams retract all five corroded fasteners at once. The shell fractures between Mari’s fingers; the brass cover springs outward and lands neatly in Columbina’s waiting palm.

A shoulder-wide passage climbs into Belleau. Fresh scrapes mark its lower wall. Eleven meters in, an open isolation wheel gleams beneath a blue lamp.

Red light floods the shaft.

An alarm shudders through the station—the same one now screaming around Maukie’s tea table. Fagio’s cable lashes upward. Columbina catches its hook between two fingers, and the line draws taut enough to sing.

A warning races across Fagio’s distant slate:

> **INNER ISOLATION: OPEN**
> **FLOOD DEFENSE CYCLE: 00:43**
> **CLOSE VALVE OR RESTORE COVER**

Columbina continues her verse. Each note keeps the ocean curved around the opening.

The first red digit falls.

**00:42.**`;
const reportedLongRoleplaySegments = parseRoleplaySpeakerExtractorOutput(
  JSON.stringify({
    dialogue: [
      {
        speaker: "Columbina",
        text: "“One verse. When it ends, the sea remembers its weight.”",
      },
    ],
  }),
  reportedLongRoleplayMessage,
  false,
).segments;
const reportedLongRoleplayRequests = buildExtractedRoleplayTTSVoiceRequests(
  reportedLongRoleplaySegments,
  ttsConfigSchema.parse({ source: "openai", voice: "alloy", narratorVoiceEnabled: true, narratorVoice: "sage" }),
  "Columbina",
);
const reportedLongRoleplaySpeech = reportedLongRoleplayRequests.map(({ text }) => text).join(" ");
assert.match(reportedLongRoleplaySpeech, /Her first note vibrates through Mari’s teeth\./);
assert.match(reportedLongRoleplaySpeech, /Red light floods the shaft\./);
assert.match(reportedLongRoleplaySpeech, /INNER ISOLATION: OPEN/);
assert.match(reportedLongRoleplaySpeech, /The first red digit falls\. 00:42\./);
assert.ok(
  reportedLongRoleplayRequests.length <= 4,
  "Adjacent narration paragraphs should be packed instead of creating a provider request burst",
);

const extractedVoiceConfig = ttsConfigSchema.parse({
  source: "openai",
  voice: "global",
  voiceMode: "per-character",
  voiceAssignments: [
    { characterId: "dottore-id", characterName: "Dottore", voice: "dottore-voice" },
    { characterId: "mari-id", characterName: "Mari", voice: "mari-voice" },
  ],
  narratorVoiceEnabled: true,
  narratorVoice: "narrator-voice",
});
const extractedCharacterIds: Record<string, string> = { Dottore: "dottore-id", Mari: "mari-id" };
const extractedVoiceRequests = buildExtractedRoleplayTTSVoiceRequests(
  extractedSegments,
  extractedVoiceConfig,
  "Dottore",
  "dottore-id",
  (speaker) => extractedCharacterIds[speaker ?? ""],
);
assert.deepEqual(
  extractedVoiceRequests.map(({ speaker, voice, text }) => ({ speaker, voice, text })),
  [
    { speaker: "Narrator", voice: "narrator-voice", text: "Dottore sighs." },
    { speaker: "Dottore", voice: "dottore-voice", text: '[irritated] "Enough of this,"' },
    { speaker: "Narrator", voice: "narrator-voice", text: "he says. A pause follows." },
    { speaker: "Mari", voice: "mari-voice", text: '[chuckle] "Skill issue,"' },
    { speaker: "Narrator", voice: "narrator-voice", text: "Mari chuckles." },
  ],
);
// #9970: with a narrator source of its own, narration is marked for it and its clips are keyed by it.
const narratorIdentity = { source: "openai" as const, baseUrl: "http://narrator/v1", model: "kokoro", voice: "" };
const narratorSourceKeys = (
  narratorSource: string,
  narratorSourceIdentity: (typeof narratorIdentity & { sendEmotion?: boolean }) | null = narratorIdentity,
  main: Partial<TTSConfig> = {},
) => {
  const config = { ...extractedVoiceConfig, ...main, narratorSource, narratorSourceIdentity };
  const requests = buildExtractedRoleplayTTSVoiceRequests(
    extractedSegments,
    config,
    "Dottore",
    "dottore-id",
    (speaker) => extractedCharacterIds[speaker ?? ""],
  );
  return withTTSVoiceRequestCacheKeys(requests, config, "message-id").map(({ narrator, cacheKey, speaker }) => ({
    narrator,
    cacheKey,
    speaker,
  }));
};
const [narratorOnA, narratorOnB] = [narratorSourceKeys("connection-a"), narratorSourceKeys("connection-b")];
assert.deepEqual(
  narratorOnA.map(({ narrator }) => narrator),
  [true, undefined, true, undefined, true],
);
assert.notEqual(narratorOnA[0]!.cacheKey, narratorOnB[0]!.cacheKey, "narration from two sources never shares a clip");
assert.equal(narratorOnA[1]!.cacheKey, narratorOnB[1]!.cacheKey, "dialogue keeps its clip");
// A new model or address on the narrator's source makes new narration clips; dialogue keeps its clips.
const narratorOnNewModel = narratorSourceKeys("connection-a", { ...narratorIdentity, model: "eleven_v4" });
assert.notEqual(narratorOnA[0]!.cacheKey, narratorOnNewModel[0]!.cacheKey, "a new model never replays the old clip");
assert.equal(narratorOnA[1]!.cacheKey, narratorOnNewModel[1]!.cacheKey);
// So does its own Send emotion switch, which reads the same words in another tone.
const [narratorWithTone, narratorWithoutTone] = [true, false].map((sendEmotion) =>
  narratorSourceKeys("connection-a", { ...narratorIdentity, sendEmotion }),
);
assert.equal(new Set([narratorOnA, narratorWithTone!, narratorWithoutTone!].map(([line]) => line!.cacheKey)).size, 3);
assert.equal(narratorOnA[1]!.cacheKey, narratorWithTone![1]!.cacheKey);
assert.ok(
  narratorSourceKeys("").every(({ narrator }) => narrator === undefined),
  "without a narrator source no line is marked",
);
// A source the server no longer reports (gone, or ElevenLabs with no voice) leaves narration to the main source, so
// ElevenLabs with no narrator voice skips the narration and still reads the dialogue.
assert.deepEqual(
  narratorSourceKeys("connection-a", null, { source: "elevenlabs", voice: "", narratorVoice: "" }).map(
    ({ narrator, speaker }) => ({ narrator, speaker }),
  ),
  [
    { narrator: undefined, speaker: "Dottore" },
    { narrator: undefined, speaker: "Mari" },
  ],
);
const extractedGlobalNarrationRequests = buildExtractedRoleplayTTSVoiceRequests(
  extractedSegments,
  { ...extractedVoiceConfig, narratorVoiceEnabled: false, narratorVoice: "" },
  "Dottore",
  "dottore-id",
  (speaker) => extractedCharacterIds[speaker ?? ""],
);
assert.deepEqual(
  extractedGlobalNarrationRequests
    .filter(({ speaker }) => speaker === "Narrator")
    .map(({ speaker, voice }) => ({ speaker, voice })),
  [
    { speaker: "Narrator", voice: "global" },
    { speaker: "Narrator", voice: "global" },
    { speaker: "Narrator", voice: "global" },
  ],
);
const extractedDialogueOnlyRequests = buildExtractedRoleplayTTSVoiceRequests(
  extractedSegments,
  { ...extractedVoiceConfig, dialogueOnly: true, dialoguePauseMs: 2000 },
  "Dottore",
  "dottore-id",
);
assert.deepEqual(
  extractedDialogueOnlyRequests.map(({ speaker, pauseAfterMs }) => ({ speaker, pauseAfterMs })),
  [
    { speaker: "Dottore", pauseAfterMs: 2000 },
    { speaker: "Mari", pauseAfterMs: undefined },
  ],
);

const extractedVoiceFallbackConfig = ttsConfigSchema.parse({
  source: "openai",
  voice: "global-voice",
  voiceMode: "per-character",
  voiceAssignments: [{ characterId: "columbina-id", characterName: "Columbina", voice: "columbina-voice" }],
  npcDefaultVoicesEnabled: true,
  npcDefaultMaleVoices: ["random-npc-voice"],
  npcDefaultFemaleVoices: ["random-npc-voice"],
});
const extractedVoiceFallbackRequests = buildExtractedRoleplayTTSVoiceRequests(
  [
    { kind: "dialogue", speaker: "Columbina", text: '"Come closer."' },
    { kind: "dialogue", speaker: "Dottore", text: '"How unfortunate."' },
    { kind: "dialogue", speaker: "Fatui Guard", text: '"At once."' },
  ],
  extractedVoiceFallbackConfig,
  null,
  null,
  (speaker) =>
    speaker === "Columbina" ? "columbina-id" : speaker === "Dottore" ? "dottore-without-assignment-id" : null,
);
assert.deepEqual(
  extractedVoiceFallbackRequests.map(({ speaker, voice }) => ({ speaker, voice })),
  [
    { speaker: "Columbina", voice: "columbina-voice" },
    { speaker: "Dottore", voice: "random-npc-voice" },
    { speaker: "Fatui Guard", voice: "random-npc-voice" },
  ],
);
const extractedDecoratedSpeakerRequests = buildExtractedRoleplayTTSVoiceRequests(
  [{ kind: "dialogue", speaker: "**Maukie:** [chuckle]", text: '[chuckle] "I said it."' }],
  {
    ...extractedVoiceFallbackConfig,
    voiceAssignments: [{ characterId: "maukie-id", characterName: "Maukie", voice: "maukie-voice" }],
  },
  null,
  null,
  (speaker) => findTTSCharacterIdBySpeakerName(speaker, [["maukie-id", { name: "Maukie" }]] as const),
);
assert.deepEqual(
  extractedDecoratedSpeakerRequests.map(({ speaker, voice }) => ({ speaker, voice })),
  [{ speaker: "**Maukie:** [chuckle]", voice: "maukie-voice" }],
  "Extractor label formatting must not send a known character through the Random NPC Voice pool",
);
assert.equal(
  findTTSCharacterIdBySpeakerName("Maukie", [
    ["maukie-one", { name: "Maukie" }],
    ["maukie-two", { name: "Maukie" }],
  ]),
  null,
  "duplicate exact character names must not select an arbitrary voice assignment",
);

// The extractor names an NPC by a short form of a voiced card's name, such as "Junpei" for "Junpei Iori" (#8638).
const npcCardVoiceRows = [
  { characterId: "aigis-id", characterName: "Aigis", voice: "aigis-voice" },
  { characterId: "junpei-id", characterName: "Junpei Iori", voice: "junpei-voice" },
];
const aigisOnlyChat = [["aigis-id", { name: "Aigis" }]] as const;
assert.deepEqual(
  buildExtractedRoleplayTTSVoiceRequests(
    [
      { kind: "dialogue", speaker: "Aigis", text: '"Understood."' },
      { kind: "dialogue", speaker: "Junpei", text: '"Dude, seriously?"' },
    ],
    ttsConfigSchema.parse({
      source: "elevenlabs",
      voice: "",
      voiceMode: "per-character",
      voiceAssignments: npcCardVoiceRows,
    }),
    "Aigis",
    "aigis-id",
    (speaker) => findTTSCharacterIdBySpeakerName(speaker, aigisOnlyChat),
  ).map(({ speaker, voice }) => ({ speaker, voice })),
  [
    { speaker: "Aigis", voice: "aigis-voice" },
    { speaker: "Junpei", voice: "junpei-voice" },
  ],
  "a card outside the chat must voice a speaker named by a short form of its name",
);
const npcCardVoice = (
  voiceAssignments: Array<{ characterId: string; characterName: string; voice: string }>,
  speaker: string,
  characterId: string | null = null,
) =>
  resolveTTSVoiceForSpeaker(
    { source: "openai", voice: "default-voice", voiceMode: "per-character", voiceAssignments },
    speaker,
    characterId,
  );
assert.equal(npcCardVoice(npcCardVoiceRows, "Junpei"), "junpei-voice");
assert.equal(npcCardVoice(npcCardVoiceRows, "Iori"), "junpei-voice");
for (const decoratedSpeaker of ["**Junpei:** [chuckle]", "Junpei (drunk)", "Junpei — flustered"]) {
  assert.equal(
    npcCardVoice(npcCardVoiceRows, decoratedSpeaker),
    "junpei-voice",
    `extractor label formatting must not hide the card a short name belongs to: ${decoratedSpeaker}`,
  );
}
const twoJunpeis = [
  ...npcCardVoiceRows,
  { characterId: "kurosawa-id", characterName: "Junpei Kurosawa", voice: "kurosawa-voice" },
];
assert.equal(
  npcCardVoice(twoJunpeis, "Junpei"),
  "default-voice",
  "a first name shared by two voiced cards must not pick one of them",
);
assert.equal(
  npcCardVoice(
    [...twoJunpeis, { characterId: "junpei-plain-id", characterName: "Junpei", voice: "plain-voice" }],
    "Junpei",
  ),
  "plain-voice",
  "an exact name match wins over cards the name is only a short form of",
);
assert.equal(
  npcCardVoice(npcCardVoiceRows, "Junpei", "junpei-chat-card-id"),
  "default-voice",
  "a speaker found as a card of its own keeps that card's voice, not another card's",
);
const aliasChat = [
  ["magik", { name: "Magik", nameAliases: ["Illyana", "ILLYANA", "Dark Child", "Narrator", "You"] }],
  ["other", { name: "Illyana Smith" }],
] as const;
const aliasConfig = ttsConfigSchema.parse({
  source: "openai",
  voice: "default-voice",
  voiceMode: "per-character",
  voiceAssignments: [
    { characterId: "outside", characterName: "Illyana", voice: "unrelated" },
    { characterId: "magik", characterName: "Magik", voice: "magik-voice" },
  ],
});
const aliasId = (name?: string | null) => findTTSCharacterIdBySpeakerName(name, aliasChat);
assert.equal(aliasId("Illyana"), "magik");
assert.equal(aliasId("**Illyana:** [quiet]"), "magik");
assert.equal(aliasId(" dark_child "), "magik");
assert.equal(aliasId("Dark"), null);
assert.equal(aliasId("Narrator"), null);
assert.equal(findTTSCharacterIdBySpeakerName("You", aliasChat, { id: "p", name: "Ash" }), "p");
assert.equal(findTTSCharacterIdBySpeakerName("Illyana", [...aliasChat, ["exact", { name: "Illyana" }]]), "exact");
assert.equal(
  findTTSCharacterIdBySpeakerName("Illyana", [
    ...aliasChat,
    ["display", { name: "Yana", convoDisplayName: "Illyana" }],
  ]),
  "display",
);
const sharedAlias = [...aliasChat, ["second", { name: "Other", nameAliases: ["illyana"] }]] as const;
assert.equal(isTTSSpeakerAmbiguous("Illyana", sharedAlias), true);
for (const cards of [aliasChat, sharedAlias]) {
  const checks = [
    (name?: string | null) => findTTSCharacterIdBySpeakerName(name, cards),
    undefined,
    (name?: string | null) => isTTSSpeakerAmbiguous(name, cards),
  ] as const;
  for (const requests of [
    buildTTSVoiceRequests('<speaker="Illyana">"Hello."</speaker>', aliasConfig, null, null, ...checks),
    buildExtractedRoleplayTTSVoiceRequests(
      [{ kind: "dialogue", speaker: "Illyana", text: '"Hello."' }],
      aliasConfig,
      null,
      null,
      ...checks,
    ),
  ]) {
    assert.equal(requests.length, 1);
    assert.equal(requests[0]?.speaker, "Illyana");
    assert.equal(requests[0]?.voice, cards === aliasChat ? "magik-voice" : "default-voice");
  }
}
const rpConfig = ttsConfigSchema.parse({
  source: "openai",
  voice: "default",
  voiceMode: "per-character",
  voiceAssignments: [{ characterId: "card", characterName: "Suzu", voice: "card-voice" }],
});
const suzu = { characterId: "npc-1", name: "Suzu" };
const rpPick = { id: "bright", source: getTTSVoiceSourceKey(rpConfig) };
const rpEntries = resolveRpNpcVoice([], [suzu], "suzu").update(rpPick);
const rpMeta = JSON.stringify({ rpNpcVoices: rpEntries });
const lookup = rpVoiceLookup(rpMeta, [suzu]);
assert.deepEqual(lookup?.("Suzu"), rpPick);
assert.deepEqual(rpVoiceLookup(rpMeta, [])?.("Suzu"), rpPick);
assert.equal(rpVoiceLookup({}, [suzu]), undefined);
// Two guards in two towns: only then does an older message need its own scene, and there it finds its own guard.
const guard = (characterId: string) => ({ characterId, name: "Guard" });
const oneGuard = { rpNpcVoices: [{ ids: ["guard-1"], name: "Guard", voice: { id: "bright", source: "x" } }] };
const twoGuards = {
  rpNpcVoices: [...oneGuard.rpNpcVoices, { ids: ["guard-2"], name: "Guard", voice: { id: "dark", source: "x" } }],
};
assert.equal(rpNpcNamesRepeat(rpMeta, [suzu]), false);
assert.equal(rpNpcNamesRepeat(oneGuard, [guard("guard-1")]), false);
assert.equal(rpNpcNamesRepeat(oneGuard, []), false);
assert.equal(rpNpcNamesRepeat(oneGuard, [guard("guard-2")]), true);
assert.equal(rpNpcNamesRepeat(twoGuards, []), true);
assert.equal(rpVoiceLookup(twoGuards, [guard("guard-1")])?.("Guard")?.id, "bright");
assert.equal(rpVoiceLookup(twoGuards, [guard("guard-2")])?.("Guard")?.id, "dark");
// Playback gives these names to a card or the persona, so picking an NPC voice for them would do nothing.
const chatCards = [
  { id: "alice", data: JSON.stringify({ name: "Alice Liddell", extensions: { nameAliases: ["Lis"] } }) },
  { id: "bob-1", data: { name: "Bob Stone", extensions: { convoDisplayName: "Bobby" } } },
  { id: "bob-2", data: { name: "Bob Reed" } },
  { id: "broken", data: "{" },
];
for (const name of ["Alice Liddell", "alice", "Lis", "Bobby", "Bob", "Ylva"])
  assert.equal(isCardSpeaker(name, chatCards, { id: "me", name: "Ylva" }), true, name);
for (const name of ["Suzu", "Guard"])
  assert.equal(isCardSpeaker(name, chatCards, { id: "me", name: "Ylva" }), false, name);
assert.equal(rpVoiceLookup(rpMeta, [{ ...suzu, characterId: "new" }])?.("Suzu"), null);
assert.equal(rpVoiceLookup(rpMeta, [suzu, { ...suzu, characterId: "new" }])?.("Suzu"), null);
assert.deepEqual(rpVoiceLookup(rpMeta, [{ characterId: "new", idAliases: ["npc-1"], name: "Sue" }])?.("Sue"), rpPick);
assert.deepEqual(resolveRpNpcVoice(rpEntries, [suzu], suzu).update(null), []);
const unbound = resolveRpNpcVoice([], [], "Suzu").update(rpPick);
assert.deepEqual(resolveRpNpcVoice(unbound, [suzu], suzu).voice, rpPick);
assert.deepEqual(readRpNpcVoices([{ ids: [null], name: "Suzu", voice: rpPick }, null]), []);
const rpTag = '<speaker="Suzu">"Hi."</speaker>';
assert.equal(
  buildTTSVoiceRequests(rpTag, rpConfig, null, null, undefined, null, undefined, lookup)[0]?.voice,
  "bright",
);
assert.equal(
  buildTTSVoiceRequests(rpTag, rpConfig, null, null, () => "card", null, undefined, lookup)[0]?.voice,
  "card-voice",
);
assert.equal(
  buildTTSVoiceRequests(
    rpTag,
    { ...rpConfig, connectionId: "other" },
    null,
    null,
    undefined,
    null,
    undefined,
    lookup,
  )[0]?.voice,
  "card-voice",
);
assert.equal(
  buildExtractedRoleplayTTSVoiceRequests(
    [{ kind: "dialogue", speaker: "Suzu", text: "Hi." }],
    rpConfig,
    null,
    null,
    undefined,
    null,
    undefined,
    lookup,
  )[0]?.voice,
  "bright",
);

// A chat card claims its own short name first, so it never speaks with another card's voice.
const unvoicedJunpeiChat = [...aigisOnlyChat, ["iori-chat-id", { name: "Junpei Iori" }]] as const;
assert.equal(findTTSCharacterIdBySpeakerName("Junpei", unvoicedJunpeiChat), "iori-chat-id");
assert.equal(
  findTTSCharacterIdBySpeakerName("Junpei", [...unvoicedJunpeiChat, ["kurosawa-chat-id", { name: "Junpei Kurosawa" }]]),
  null,
  "a first name shared by two chat cards must not pick one of them",
);
assert.deepEqual(
  buildExtractedRoleplayTTSVoiceRequests(
    [{ kind: "dialogue", speaker: "Junpei", text: '"Yo!"' }],
    ttsConfigSchema.parse({
      source: "openai",
      voice: "default-voice",
      voiceMode: "per-character",
      voiceAssignments: [{ characterId: "kurosawa-id", characterName: "Junpei Kurosawa", voice: "kurosawa-voice" }],
    }),
    "Aigis",
    "aigis-id",
    (speaker) => findTTSCharacterIdBySpeakerName(speaker, unvoicedJunpeiChat),
  ).map(({ speaker, characterId, voice }) => ({ speaker, characterId, voice })),
  [{ speaker: "Junpei", characterId: "iori-chat-id", voice: "default-voice" }],
  "a chat card without a voice must not borrow the voice of a card outside the chat that shares its first name",
);
assert.equal(
  npcCardVoice(
    [{ characterId: "dottore-id", characterName: "Fatui Harbinger Dottore", voice: "dottore-voice" }],
    "Fatui Guard",
  ),
  "default-voice",
  "sharing one word with a card's name is not enough to take its voice",
);
assert.equal(
  npcCardVoice([{ characterId: "li-mei-id", characterName: "Li Mei", voice: "li-mei-voice" }], "Li"),
  "li-mei-voice",
  "a two-letter first name is a short form of the card's name",
);
assert.equal(
  npcCardVoice([{ characterId: "kirijo-id", characterName: "Mitsuru Kirijo", voice: "kirijo-voice" }], "Ms. Kirijo"),
  "kirijo-voice",
  "a title in front of the surname still names the card",
);
assert.equal(
  npcCardVoice([{ characterId: "kirijo-id", characterName: "Mitsuru Kirijo", voice: "kirijo-voice" }], "Mr"),
  "default-voice",
  "a title on its own names nobody",
);
assert.equal(
  npcCardVoice(
    [{ characterId: "tanaka-mrs-id", characterName: "Mrs. Tanaka", voice: "mrs-tanaka-voice" }],
    "Mr. Tanaka",
  ),
  "default-voice",
  "two different titles on one surname are two people",
);
assert.equal(findTTSCharacterIdBySpeakerName("Mr. Tanaka", [["t", { name: "Mrs. Tanaka" }]]), null);
assert.equal(findTTSCharacterIdBySpeakerName("Tanaka Jr", [["t", { name: "Kenji Tanaka Sr" }]]), null);
assert.equal(findTTSCharacterIdBySpeakerName("Tanaka", [["t", { name: "Mrs. Tanaka" }]]), "t");
assert.equal(
  findTTSCharacterIdBySpeakerName("J. Smith", [["bob", { name: "Bob Smith" }]]),
  null,
  "an initial must fit",
);
assert.equal(findTTSCharacterIdBySpeakerName("J. Smith", [["john", { name: "John Smith" }]]), "john");

// A first name that fits two cards in the chat is one of them, so it never takes an outside card's voice.
const twoJunpeiChat = [
  ["iori-chat-id", { name: "Junpei Iori" }],
  ["kato-chat-id", { name: "Junpei Kato" }],
] as const;
assert.equal(isTTSSpeakerAmbiguous("Junpei", twoJunpeiChat), true);
assert.equal(isTTSSpeakerAmbiguous("Junpei", unvoicedJunpeiChat), false);
assert.equal(isTTSSpeakerAmbiguous("Kato", twoJunpeiChat), false);
const satoLibrary = ttsConfigSchema.parse({
  source: "openai",
  voice: "default-voice",
  voiceMode: "per-character",
  voiceAssignments: [{ characterId: "sato-id", characterName: "Junpei Sato", voice: "sato-voice" }],
});
const chatSpeakerChecks = [
  (speaker?: string | null) => findTTSCharacterIdBySpeakerName(speaker, twoJunpeiChat),
  undefined,
  (speaker?: string | null) => isTTSSpeakerAmbiguous(speaker, twoJunpeiChat),
] as const;
assert.deepEqual(
  buildExtractedRoleplayTTSVoiceRequests(
    [{ kind: "dialogue", speaker: "Junpei", text: '"Yo!"' }],
    satoLibrary,
    "Aigis",
    "aigis-id",
    ...chatSpeakerChecks,
  ).map(({ speaker, voice }) => ({ speaker, voice })),
  [{ speaker: "Junpei", voice: "default-voice" }],
  "a first name that fits two chat cards never takes the voice of a card outside the chat",
);
assert.deepEqual(
  buildTTSVoiceRequests(
    '<speaker="Junpei">"Yo!"</speaker>',
    satoLibrary,
    "Aigis",
    "aigis-id",
    ...chatSpeakerChecks,
  ).map(({ speaker, voice }) => ({ speaker, voice })),
  [{ speaker: "Junpei", voice: "default-voice" }],
  "the same holds for speaker-tagged replies",
);
assert.deepEqual(
  buildExtractedRoleplayTTSVoiceRequests(
    [{ kind: "dialogue", speaker: "Junpei", text: '"Yo!"' }],
    satoLibrary,
    "Aigis",
    "aigis-id",
    (speaker) => findTTSCharacterIdBySpeakerName(speaker, aigisOnlyChat),
    undefined,
    (speaker) => isTTSSpeakerAmbiguous(speaker, aigisOnlyChat),
  ).map(({ speaker, voice }) => ({ speaker, voice })),
  [{ speaker: "Junpei", voice: "sato-voice" }],
  "with no chat card named Junpei, the card outside the chat still voices him (#8638)",
);
assert.equal(
  npcCardVoice([{ characterId: "narrator-card-id", characterName: "The Narrator", voice: "card-voice" }], "Narrator"),
  "default-voice",
  "narration keeps the narrator setting instead of a card named after it",
);

// The Character Editor's Voice section edits one character's row of the shared list (Agents#1176).
const sharedVoiceRows = [
  { characterId: "alice-original", characterName: "Alice", voice: "original-voice" },
  { characterId: "dottore-id", characterName: "Dottore", voice: "dottore-voice" },
];
const withAuVoice = setCharacterVoiceAssignment(
  sharedVoiceRows,
  { characterId: "alice-au", characterName: "Alice" },
  "au-voice",
);
assert.deepEqual(withAuVoice, [
  ...sharedVoiceRows,
  { characterId: "alice-au", characterName: "Alice", voice: "au-voice" },
]);
assert.equal(sharedVoiceRows.length, 2, "setting a voice must not mutate the saved list");
assert.equal(getCharacterVoiceAssignment(withAuVoice, "alice-au"), "au-voice");
const characterVoiceConfig = ttsConfigSchema.parse({
  source: "openai",
  voice: "default-voice",
  voiceMode: "per-character",
  voiceAssignments: withAuVoice,
});
assert.equal(
  resolveTTSVoiceForSpeaker(characterVoiceConfig, "Alice", "alice-au"),
  "au-voice",
  "a character's own voice must win over an earlier card that only shares its name",
);
assert.equal(resolveTTSVoiceForSpeaker(characterVoiceConfig, "Alice", "alice-original"), "original-voice");
assert.equal(
  resolveTTSVoiceForSpeaker(characterVoiceConfig, "Alice", null),
  "original-voice",
  "speakers known only by name keep the first matching row",
);
const renamedDottore = setCharacterVoiceAssignment(
  withAuVoice,
  { characterId: "dottore-id", characterName: "Il Dottore" },
  "new-dottore-voice",
);
assert.deepEqual(
  renamedDottore.map(({ characterName, voice }) => `${characterName}:${voice}`),
  ["Alice:original-voice", "Il Dottore:new-dottore-voice", "Alice:au-voice"],
  "changing a voice updates the existing row in place with the current name",
);
const clearedDottore = setCharacterVoiceAssignment(
  [...renamedDottore, { characterId: "dottore-id", characterName: "Dottore", voice: "" }],
  { characterId: "dottore-id", characterName: "Il Dottore" },
  " ",
);
assert.deepEqual(
  clearedDottore.map(({ characterId }) => characterId),
  ["alice-original", "alice-au"],
  "a blank voice removes every row for that character",
);
assert.equal(
  resolveTTSVoiceForSpeaker({ ...characterVoiceConfig, voiceAssignments: clearedDottore }, "Il Dottore", "dottore-id"),
  "default-voice",
  "a character without its own row falls back to the default voice",
);
// Without a row of its own, a card still speaks with a voice set for its name, so the section must say so.
const auCard = { characterId: "alice-au", characterName: "Alice" };
assert.equal(
  resolveTTSVoiceForSpeaker({ ...characterVoiceConfig, voiceAssignments: sharedVoiceRows }, "Alice", "alice-au"),
  "original-voice",
);
assert.equal(getCharacterNameVoice(sharedVoiceRows, auCard), "original-voice", "an AU card shows the voice it uses");
assert.equal(getCharacterNameVoice(withAuVoice, auCard), "original-voice", "its own row is not the name's voice");
assert.equal(getCharacterNameVoice(withAuVoice, { characterId: "dottore-id", characterName: "Dottore" }), "");
assert.equal(
  getCharacterNameVoice([{ characterId: "alice-au", characterName: "Alice (Modern AU)", voice: "au-voice" }], {
    characterId: "alice-original",
    characterName: "Alice",
  }),
  "au-voice",
  "a voice shared by every variant of the name counts too",
);
assert.equal(
  getCharacterNameVoice([{ characterId: "", characterName: "Alice", voice: "legacy-voice" }], auCard),
  "legacy-voice",
  "a row saved with only a name counts too",
);
// Replay and autoplay find the speaking card the same way, so same-named cards in one chat keep their voices.
const twoAlices = new Map([
  ["alice-original", { name: "Alice" }],
  ["alice-au", { name: "Alice" }],
]);
assert.deepEqual(
  buildTTSVoiceRequests('"Hello there."', characterVoiceConfig, "Alice", "alice-au", (speaker) =>
    findTTSCharacterIdBySpeakerName(speaker, twoAlices),
  ).map(({ voice }) => voice),
  ["au-voice"],
);
for (const file of ["ChatArea.tsx", "ChatMessage.tsx"]) {
  assert.match(
    readFileSync(join(repositoryRoot, "packages/client/src/components/chat", file), "utf8"),
    /findTTSCharacterIdBySpeakerName\([^)]*\)/u,
    `${file} must find the speaking card like the other chat playback path`,
  );
}

// Engine result rows are not new player speech, while other modes keep their existing message behavior.
const readyUserMessage = { id: "tts-new-user", role: "user", content: "I will begin." };
for (const content of [
  "[combat_result]\nOUTCOME: VICTORY\n[/combat_result]",
  "I use my Potion.\n\n[item_used]\nMari heals 4 HP.\n[/item_used]",
  "[COMBAT_RESULT]\r\nOUTCOME: VICTORY\r\n[/combat_result]",
  "[item_used]Potion consumed.[/item_used] After [combat_result]Won.[/combat_result]",
]) {
  assert.equal(isTTSUserMessageReady({ ...readyUserMessage, content }, "game"), false);
  for (const mode of [undefined, "conversation", "roleplay"]) {
    assert.equal(
      isTTSUserMessageReady({ ...readyUserMessage, content }, mode),
      true,
      "the Game-only result filter must not change the default notifier or other modes",
    );
  }
}
for (const content of [
  "I will begin.",
  "I use my Potion.",
  "I mentioned [combat_result] in my explanation.",
  "The literal [item_used] marker is documented here.",
  "[combat_result]unfinished",
  "[/item_used]",
  "[item_used]mismatched[/combat_result]",
]) {
  assert.equal(
    isTTSUserMessageReady({ ...readyUserMessage, content }, "game"),
    true,
    "normal input, item-use fallback and incomplete or literal marker text remain eligible",
  );
}
for (const mode of [undefined, "conversation", "roleplay", "game"]) {
  for (const extra of [{ hiddenFromUser: true }, JSON.stringify({ hiddenFromUser: true })]) {
    assert.equal(isTTSUserMessageReady({ ...readyUserMessage, extra }, mode), false);
  }
  assert.equal(isTTSUserMessageReady({ ...readyUserMessage, content: " \n\t" }, mode), false);
  for (const role of ["assistant", "narrator", "system"]) {
    assert.equal(isTTSUserMessageReady({ ...readyUserMessage, role }, mode), false);
  }
}

// A persona shares the saved voice-row format, but never borrows another identity's voice by name.
const oldPersona = { id: "persona-old-id", name: "Mari" };
const currentPersona = { id: "persona-current-id", name: "Current Mari" };
const personaVoiceConfig = ttsConfigSchema.parse({
  source: "openai",
  voice: "global-voice",
  voiceMode: "per-character",
  voiceAssignments: [
    { characterId: "dottore-id", characterName: "Dottore", voice: "dottore-voice" },
    { characterId: "mari-character-id", characterName: "Mari", voice: "same-name-character-voice" },
    { characterId: oldPersona.id, characterName: oldPersona.name, voice: "old-persona-voice" },
    { characterId: currentPersona.id, characterName: currentPersona.name, voice: "current-persona-voice" },
  ],
  narratorVoiceEnabled: true,
  narratorVoice: "narrator-voice",
  npcDefaultVoicesEnabled: true,
  npcDefaultMaleVoices: ["npc-voice"],
  npcDefaultFemaleVoices: ["npc-voice"],
});
for (const extra of [
  { personaSnapshot: { personaId: oldPersona.id, name: oldPersona.name } },
  JSON.stringify({ personaSnapshot: { personaId: oldPersona.id, name: oldPersona.name, source: "persona" } }),
  { personaSnapshot: { personaId: oldPersona.id, name: oldPersona.name, source: "character" } },
]) {
  const identity = resolveTTSMessagePersona({ role: "user", extra }, currentPersona);
  assert.deepEqual(
    identity,
    oldPersona,
    "manual replay keeps the message's snapshotted identity after switching personas",
  );
  assert.equal(getTTSPersonaVoice(personaVoiceConfig, identity), "old-persona-voice");
}
assert.deepEqual(resolveTTSMessagePersona({ role: "user" }, currentPersona), currentPersona);
assert.equal(
  resolveTTSMessagePersona({ role: "user" }),
  null,
  "a legacy message without a known persona stays unknown",
);
assert.deepEqual(
  resolveTTSMessagePersona({ role: "user", extra: "{invalid" }, currentPersona),
  currentPersona,
  "invalid legacy extra follows the existing empty-extra fallback policy",
);
for (const extra of [{ personaSnapshot: null }, { personaSnapshot: { personaId: "", name: "Mari" } }]) {
  assert.equal(
    resolveTTSMessagePersona({ role: "user", extra }, currentPersona),
    null,
    "a malformed saved snapshot must not silently reassign an old message to the current persona",
  );
}
assert.equal(getTTSPersonaVoice(personaVoiceConfig, { ...oldPersona, name: "Renamed Mari" }), "old-persona-voice");
for (const persona of [undefined, null, { name: "Mari" }, { id: "unassigned-persona-id", name: "Mari" }]) {
  assert.equal(
    getTTSPersonaVoice(personaVoiceConfig, persona),
    "",
    "an unknown or unassigned persona cannot borrow a same-name character, global, or NPC voice",
  );
}
assert.equal(getTTSPersonaVoice({ ...personaVoiceConfig, voiceMode: "single" }, oldPersona), "");
assert.equal(getTTSPersonaVoice({ ...personaVoiceConfig, voiceAssignments: [] }, oldPersona), "");
assert.equal(
  resolveTTSVoiceForSpeaker(personaVoiceConfig, "Mari", "mari-character-id"),
  "same-name-character-voice",
  "persona rows preserve a character's explicit ID assignment",
);
assert.equal(resolveTTSVoiceForSpeaker(personaVoiceConfig, "Narrator"), "narrator-voice");
assert.equal(
  findTTSCharacterIdBySpeakerName("Mari", [["mari-character-id", { name: "Mari" }]], oldPersona),
  null,
  "a persona and character with the same name cannot select each other's voice arbitrarily",
);
const personaCast = [["dottore-id", { name: "Dottore" }]] as const;
for (const speaker of ["Mari", "mArI", "You", "Player"]) {
  assert.equal(findTTSCharacterIdBySpeakerName(speaker, personaCast, oldPersona), oldPersona.id);
}
assert.equal(findTTSCharacterIdBySpeakerName("Dottore", personaCast, oldPersona), "dottore-id");
assert.equal(findTTSCharacterIdBySpeakerName("Unknown", personaCast, oldPersona), null);
const personaDialogue = [
  { kind: "dialogue" as const, speaker: "Mari", text: "I will begin." },
  { kind: "dialogue" as const, speaker: "Dottore", text: "Proceed." },
  { kind: "narration" as const, text: "Silence returns." },
];
const taggedPersonaDialogue =
  '<speaker="Mari">I will begin.</speaker><speaker="Dottore">Proceed.</speaker>Silence returns.';
const personaRequests = (
  voiceConfig: typeof personaVoiceConfig,
  persona = oldPersona,
  cast: ReadonlyArray<readonly [string, { name: string }]> = personaCast,
  includePersona = true,
) => {
  const context = includePersona ? persona : undefined;
  const resolveSpeaker = (speaker?: string | null) => findTTSCharacterIdBySpeakerName(speaker, cast, context);
  return [
    buildTTSVoiceRequests(taggedPersonaDialogue, voiceConfig, "Dottore", "dottore-id", resolveSpeaker, context),
    buildExtractedRoleplayTTSVoiceRequests(
      personaDialogue,
      voiceConfig,
      "Dottore",
      "dottore-id",
      resolveSpeaker,
      context,
    ),
  ];
};
for (const requests of personaRequests(personaVoiceConfig)) {
  assert.deepEqual(
    requests.map(({ speaker, characterId, voice }) => ({ speaker, characterId, voice })),
    [
      { speaker: "Mari", characterId: oldPersona.id, voice: "old-persona-voice" },
      { speaker: "Dottore", characterId: "dottore-id", voice: "dottore-voice" },
      { speaker: "Narrator", characterId: undefined, voice: "narrator-voice" },
    ],
    "both actual builders route generated persona, character and narrator lines independently",
  );
}
for (const [voiceConfig, persona] of [
  [personaVoiceConfig, { ...oldPersona, id: "unassigned-persona-id" }],
  [{ ...personaVoiceConfig, voiceMode: "single" as const }, oldPersona],
  [
    {
      ...personaVoiceConfig,
      source: "elevenlabs" as const,
      voiceMode: "single" as const,
      npcDefaultMaleVoices: [],
      npcDefaultFemaleVoices: [],
    },
    oldPersona,
  ],
] as const) {
  const legacy = personaRequests(voiceConfig, persona, personaCast, false);
  for (const [index, requests] of personaRequests(voiceConfig, persona).entries()) {
    const spoken = (lines: typeof requests) => lines.map(({ text, speaker, voice }) => ({ text, speaker, voice }));
    assert.deepEqual(
      spoken(requests),
      spoken(legacy[index]!),
      "unassigned personas retain existing speech and fallback voices",
    );
  }
}
for (const requests of personaRequests(personaVoiceConfig, oldPersona, [
  ...personaCast,
  ["mari-character-id", { name: "Mari" }],
])) {
  assert.deepEqual(
    requests.map(({ speaker }) => speaker),
    ["Mari", "Dottore", "Narrator"],
    "ambiguous persona tags do not remove previously spoken dialogue",
  );
  assert.notEqual(requests[0]?.voice, "old-persona-voice", "an ambiguous name cannot select the new persona's voice");
}
assert.equal(
  buildTTSVoiceRequests(
    "A legacy user message.",
    { ...personaVoiceConfig, voiceMode: "single" },
    oldPersona.name,
    oldPersona.id,
    undefined,
    oldPersona,
  )[0]?.voice,
  "global-voice",
  "manual user playback keeps the existing global voice without an active persona assignment",
);
assert.equal(
  buildTTSVoiceRequests(
    "An explicitly identified character speaks.",
    personaVoiceConfig,
    "Mari",
    "mari-character-id",
    () => null,
    oldPersona,
  )[0]?.voice,
  "same-name-character-voice",
  "an explicit character owner still keeps its voice when its name matches the persona",
);
assert.equal(
  buildTTSVoiceRequests("My own message.", personaVoiceConfig, "Narrator", oldPersona.id, undefined, {
    ...oldPersona,
    name: "Narrator",
  })[0]?.voice,
  "old-persona-voice",
  "an explicitly identified persona named Narrator is not reassigned to the narrator voice",
);
assert.equal(buildElevenLabsTextInput('"Skill issue."', "chuckle", "eleven_v3"), '[chuckle] "Skill issue."');
assert.equal(buildElevenLabsTextInput('[chuckle] "Skill issue."', "chuckle", "eleven_v3"), '[chuckle] "Skill issue."');

const legacyOpenAiConfig = ttsConfigSchema.parse({
  enabled: true,
  source: "openai",
  baseUrl: "https://speech.example.test/v1",
  apiKey: "encrypted:openai-secret",
  model: "custom-speech-model",
  voice: "nova",
  speed: 1.25,
});

const maskedOpenAiConfig = maskTTSConfigForResponse(legacyOpenAiConfig);
assert.equal(maskedOpenAiConfig.apiKey, TTS_API_KEY_MASK);
assert.equal(maskedOpenAiConfig.sourceProfiles.openai?.apiKey, TTS_API_KEY_MASK);

const switchToElevenLabs = ttsConfigSchema.parse({
  ...maskedOpenAiConfig,
  source: "elevenlabs",
  baseUrl: "https://api.elevenlabs.io",
  apiKey: "eleven-secret",
  model: "eleven_v3",
  voice: "eleven-voice-id",
  speed: 1.1,
});
const storedElevenLabs = prepareTTSConfigForStorage(switchToElevenLabs, legacyOpenAiConfig, encryptForTest);

assert.equal(storedElevenLabs.apiKey, "encrypted:eleven-secret");
assert.equal(storedElevenLabs.sourceProfiles.openai?.apiKey, "encrypted:openai-secret");
assert.equal(storedElevenLabs.sourceProfiles.openai?.model, "custom-speech-model");
assert.equal(storedElevenLabs.sourceProfiles.elevenlabs?.voice, "eleven-voice-id");

const maskedElevenLabs = maskTTSConfigForResponse(storedElevenLabs);
assert.equal(maskedElevenLabs.apiKey, TTS_API_KEY_MASK);
assert.equal(maskedElevenLabs.sourceProfiles.openai?.apiKey, TTS_API_KEY_MASK);
assert.equal(maskedElevenLabs.sourceProfiles.elevenlabs?.apiKey, TTS_API_KEY_MASK);
const savedOpenAiProfile = maskedElevenLabs.sourceProfiles.openai;
assert.ok(savedOpenAiProfile);

const switchToNewPocketTts = ttsConfigSchema.parse({
  ...maskedElevenLabs,
  source: "pockettts",
  baseUrl: "http://localhost:8000",
  apiKey: "",
  model: "pocket-tts",
  voice: "alba",
});
const storedPocketTts = prepareTTSConfigForStorage(switchToNewPocketTts, storedElevenLabs, encryptForTest);
assert.equal(storedPocketTts.apiKey, "");
assert.equal(storedPocketTts.sourceProfiles.openai?.apiKey, "encrypted:openai-secret");
assert.equal(storedPocketTts.sourceProfiles.elevenlabs?.apiKey, "encrypted:eleven-secret");

const switchBackToOpenAi = ttsConfigSchema.parse({
  ...maskedElevenLabs,
  source: "openai",
  ...savedOpenAiProfile,
});
const restoredOpenAi = prepareTTSConfigForStorage(switchBackToOpenAi, storedElevenLabs, encryptForTest);

assert.equal(restoredOpenAi.apiKey, "encrypted:openai-secret");
assert.equal(restoredOpenAi.baseUrl, "https://speech.example.test/v1");
assert.equal(restoredOpenAi.model, "custom-speech-model");
assert.equal(restoredOpenAi.voice, "nova");
assert.equal(restoredOpenAi.speed, 1.25);
assert.equal(restoredOpenAi.sourceProfiles.elevenlabs?.apiKey, "encrypted:eleven-secret");

// Eleven v3 and both Eleven v4 models have no speed setting; the older models keep it.
for (const model of ["eleven_v3", "tts_v3", "ElevenLabs_V3", "eleven_v4", "eleven_v4_turbo", " Eleven_V4 "])
  assert.equal(elevenLabsModelSupportsSpeed(model), false, model);
for (const model of ["eleven_multilingual_v2", "eleven_flash_v2_5", "eleven_turbo_v2_5"])
  assert.equal(elevenLabsModelSupportsSpeed(model), true, model);
// Ids that name Object.prototype members are not aliases.
for (const model of ["constructor", "toString", "__proto__"]) {
  assert.equal(normalizeElevenLabsTtsModelId(model), model);
  assert.equal(elevenLabsModelSupportsSpeed(model), true, model);
}

console.info("TTS source persistence regression checks passed.");
