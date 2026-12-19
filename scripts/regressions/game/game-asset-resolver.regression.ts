// The Game Assets resolver that Game Mode and Roleplay sound cues share (#10012, #10013): keyword matching that reads
// a generated clip's prompt, matching by meaning with an embedding model when that setting is on (vectors kept by
// content), the client's prefetch of those matches, and a Roleplay [sound] cue taking a library clip before it
// generates one.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { runNamedCases } from "../fixtures/named-cases.js";

const directory = mkdtempSync(join(tmpdir(), "marinara-asset-resolver-"));
Object.assign(process.env, {
  DATA_DIR: directory,
  FILE_STORAGE_DIR: join(directory, "storage"),
  MARINARA_ENV_FILE: join(directory, ".env"),
  LOG_LEVEL: "silent",
});
const { assetKeywordScore, matchAssetTag, resolveAssetTag } = await import("../../../packages/shared/dist/index.js");
const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
const { buildAssetManifest, describeGeneratedGameAsset, GAME_ASSETS_DIR } =
  await import("../../../packages/server/src/services/game/asset-manifest.service.js");
const { findLibraryAsset, rankAssetsByMeaning, setAssetMeaningMatchEnabled, warmAssetMeaningVectors } =
  await import("../../../packages/server/src/services/game/asset-meaning-match.service.js");
const { resolveRoleplaySoundCue } = await import("../../../packages/server/src/services/audio/roleplay-sound-cue.js");
const { AudioGenerationConfigurationError } =
  await import("../../../packages/server/src/services/audio/generative-audio.service.js");
const client = await import("../../../packages/client/src/lib/asset-fuzzy-match.js");

// sharp is optional for the server: without it pictures are left to their text, and only the picture case is skipped.
const sharp = await (async () => {
  try {
    return createRequire(new URL("../../../packages/server/package.json", import.meta.url))(
      "sharp",
    ) as typeof import("sharp");
  } catch {
    return null;
  }
})();

const generatedHash = "0123456789abcdef0bed0123456789abcdef0123456789abcdef0123456789ab";
const files = [
  "sfx/exploration/door-creak.wav",
  "sfx/ui/click.ogg",
  `sfx/generated/${generatedHash}.mp3`,
  "ambient/interior/hearth.ogg",
  "music/drama/calm/sad_cello.mp3",
  "backgrounds/custom/castle-hall.png",
];
for (const file of files) {
  mkdirSync(join(GAME_ASSETS_DIR, file, ".."), { recursive: true });
  writeFileSync(join(GAME_ASSETS_DIR, file), Buffer.from([0]));
}
const generatedTag = `sfx:generated:${generatedHash}`;
const db = await createFileNativeDB();

// Words stand for meanings: a text gets 1 in each group it names. A text that names none gets 1 in a slot picked by its
// letters, so two unrelated texts rarely point the same way. The calibration sentences land in groups of their own,
// so they read as unrelated, as with a real model.
const groups = [
  ["door", "hinge", "creak", "squeal"],
  ["fire", "hearth", "flame", "crackl"],
  ["melancholy", "sad", "cello", "mourn"],
  ["bread", "recipe"],
  ["galax", "spacecraft"],
  ["council", "zoning"],
];
const embedded: string[] = [];
const embeddingSource = {
  spaceId: "fixture:meaning",
  label: "Fixture meanings",
  async embed(texts: string[], _signal?: AbortSignal, inputType?: string) {
    if (inputType !== "query") embedded.push(...texts);
    return texts.map((text) => {
      const meanings = groups.map((words) => (words.some((word) => text.toLowerCase().includes(word)) ? 1 : 0));
      const other = Array.from({ length: 32 }, () => 0);
      if (!meanings.includes(1)) other[[...text].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 32] = 1;
      return [...meanings, ...other];
    });
  },
};

try {
  await runNamedCases([
    {
      name: "a generated clip is found by its prompt, worded differently",
      run: () => {
        describeGeneratedGameAsset(`sfx/generated/${generatedHash}.mp3`, "Knuckles knocking on wood");
        const manifest = buildAssetManifest();
        assert.equal(manifest.assets[generatedTag]?.description, "Knuckles knocking on wood");
        assert.equal(matchAssetTag("Knocking on a wooden table", "sfx", manifest.assets), generatedTag);
        const withoutPrompt = { [generatedTag]: { path: `sfx/generated/${generatedHash}.mp3` } };
        assert.equal(matchAssetTag("Knocking on a wooden table", "sfx", withoutPrompt), null);
      },
    },
    {
      name: "hash digits, two-letter folders and filler words never make a match",
      run: () => {
        assert.equal(assetKeywordScore("a bed creaks", generatedTag, "sfx"), 0, "'bed' inside the prompt hash");
        assert.equal(assetKeywordScore("a quiet sigh", "sfx:ui:click", "sfx"), 0, "'ui' inside 'quiet'");
        assert.equal(assetKeywordScore("the wind", "sfx:foley:leather", "sfx"), 0, "'the' inside 'leather'");
        assert.equal(assetKeywordScore("a door creaks", "sfx:exploration:door-creak", "sfx"), 2);
      },
    },
    {
      name: "a word matches a tag part from its start, never from inside",
      run: () => {
        const bundled = Object.fromEntries(
          ["combat:metal-ring", "combat:sword-unsheathe", "exploration:door-close", "exploration:footstep-1"].map(
            (tag) => [`sfx:${tag}`, { path: `sfx/${tag.replace(":", "/")}.wav` }],
          ),
        );
        assert.equal(matchAssetTag("rain pattering against the window", "sfx", bundled), null, "'ring' in 'pattering'");
        assert.equal(matchAssetTag("a bat screeches", "sfx", bundled), null, "'bat' in 'combat'");
        assert.equal(assetKeywordScore("she slams the door", "sfx:combat:sword-unsheathe", "sfx"), 0, "'she'");
        assert.equal(matchAssetTag("she slams the door", "sfx", bundled), "sfx:exploration:door-close");
        assert.equal(matchAssetTag("footsteps on gravel", "sfx", bundled), "sfx:exploration:footstep-1");
        assert.equal(matchAssetTag("bells ringing", "sfx", bundled), "sfx:combat:metal-ring");
      },
    },
    {
      name: "a match by meaning wins when this manifest holds it; an unmatched background is generated, an off-switch is not",
      run: () => {
        const manifest = buildAssetManifest().assets;
        const ranked = ["sfx:gone", "ambient:interior:hearth", "sfx:ui:click"];
        assert.equal(matchAssetTag("a hinge squeals", "sfx", manifest, ranked), "sfx:ui:click");
        assert.equal(matchAssetTag("a hinge squeals", "sfx", manifest), null);
        assert.equal(resolveAssetTag("sfx:ui:click", "sfx", manifest, ["sfx:exploration:door-creak"]), "sfx:ui:click");
        assert.equal(
          resolveAssetTag("A moonlit harbor", "backgrounds", manifest),
          "backgrounds:generated:a-moonlit-harbor",
        );
        assert.equal(resolveAssetTag("none", "backgrounds", manifest, ["backgrounds:x"]), "none");
        assert.equal(resolveAssetTag(" Black", "backgrounds", manifest), "black", "the renderer compares it exactly");
        assert.equal(
          matchAssetTag("backgrounds:custom:castle-hall", "sfx", manifest),
          null,
          "a background is no sound",
        );
      },
    },
    {
      name: "a generated background's name loses its outer dashes, also on a very long tag",
      run: () => {
        const manifest = buildAssetManifest().assets;
        const slugs: Array<[string, string]> = [
          ["  A moonlit harbor!! ", "a-moonlit-harbor"],
          ["The Old Mill — at dusk", "the-old-mill-at-dusk"],
          ["---a---", "a"],
          ["-", ""],
          [`${"a".repeat(49)}!b`, `${"a".repeat(49)}-`],
        ];
        for (const [tag, slug] of slugs) {
          assert.equal(resolveAssetTag(tag, "backgrounds", manifest), `backgrounds:generated:${slug}`, tag);
        }
        // A quadratic trim takes seconds on 100,000 dashes; a linear one takes a few milliseconds.
        const started = performance.now();
        assert.equal(resolveAssetTag(`x${"-".repeat(100_000)}x`, "backgrounds", manifest), "backgrounds:generated:x-x");
        assert.equal(resolveAssetTag(`a${"-!".repeat(50_000)}a`, "backgrounds", manifest), "backgrounds:generated:a-a");
        assert.ok(performance.now() - started < 1_000, "the slug stays linear on long runs of dashes");
      },
    },
    {
      name: "matching by meaning finds assets no keyword reaches, only when it is on",
      run: async () => {
        const manifest = buildAssetManifest();
        assert.equal(await findLibraryAsset(db, "a hinge squeals", "sfx", { embeddingSource }), null);
        await setAssetMeaningMatchEnabled(db, true);
        assert.equal(
          (await findLibraryAsset(db, "a hinge squeals", "sfx", { embeddingSource }))?.tag,
          "sfx:exploration:door-creak",
        );
        assert.deepEqual(await rankAssetsByMeaning(db, "crackling flames", "ambient", { embeddingSource, manifest }), [
          "ambient:interior:hearth",
        ]);
        assert.deepEqual(await rankAssetsByMeaning(db, "mournful strings", "music", { embeddingSource, manifest }), [
          "music:drama:calm:sad_cello",
        ]);
        assert.deepEqual(
          await rankAssetsByMeaning(db, "a spaceship lands", "sfx", { embeddingSource, manifest }),
          [],
          "nothing close enough: keywords decide",
        );
      },
    },
    {
      name: "a rescan embeds only new or changed assets",
      run: async () => {
        embedded.length = 0;
        await warmAssetMeaningVectors(db, embeddingSource);
        assert.equal(embedded.length, 1, "only the background: no background request was ranked before");
        embedded.length = 0;
        await warmAssetMeaningVectors(db, embeddingSource);
        assert.equal(embedded.length, 0, "unchanged assets keep their vectors");
        writeFileSync(join(GAME_ASSETS_DIR, "sfx/exploration/footsteps.ogg"), Buffer.from([0]));
        describeGeneratedGameAsset(`sfx/generated/${generatedHash}.mp3`, "A fist pounds on an oak door");
        buildAssetManifest();
        await warmAssetMeaningVectors(db, embeddingSource);
        assert.equal(embedded.length, 2, "the new file and the clip whose prompt changed");
        assert.ok(embedded.some((text) => text.includes("A fist pounds on an oak door")));
        const kept = JSON.parse(readFileSync(join(GAME_ASSETS_DIR, ".meaning-vectors.json"), "utf8"));
        assert.equal(kept.space, "fixture:meaning");
        assert.equal(Object.keys(kept.vectors).length, 7, "a vector per asset; the old prompt's is dropped");
        describeGeneratedGameAsset(`sfx/generated/${generatedHash}.mp3`, "Knuckles knocking on wood");
        buildAssetManifest();
        await setAssetMeaningMatchEnabled(db, false);
      },
    },
    {
      name: "with a model that reads pictures, a background is embedded as its picture, read again when replaced",
      run: async () => {
        if (!sharp) {
          console.log("sharp is not installed here: the picture case is skipped");
          return;
        }
        await setAssetMeaningMatchEnabled(db, true);
        const backgroundPath = join(GAME_ASSETS_DIR, "backgrounds/custom/castle-hall.png");
        const png = (color: { r: number; g: number; b: number }) =>
          sharp({ create: { width: 64, height: 48, channels: 3, background: color } })
            .png()
            .toBuffer();
        writeFileSync(backgroundPath, await png({ r: 200, g: 40, b: 40 }));
        const pictureCalls: Array<{ picture: string; text?: string }> = [];
        let refuse = false;
        const pictureSource = {
          ...embeddingSource,
          spaceId: "fixture:pictures",
          async embedPictures(documents: Array<{ picture: string; text?: string }>) {
            pictureCalls.push(...documents);
            if (refuse) return null;
            return documents.map(() => [0, 0, 0, 0, 0, 0, 1, ...Array.from({ length: 31 }, () => 0)]);
          },
        };
        embedded.length = 0;
        await warmAssetMeaningVectors(db, pictureSource);
        assert.equal(pictureCalls.length, 1, "only the background goes as a picture");
        assert.match(pictureCalls[0]!.picture, /^data:image\/jpeg;base64,/u);
        assert.match(pictureCalls[0]!.text ?? "", /castle/u, "its name goes with its picture");
        const firstPicture = pictureCalls[0]!.picture;
        assert.ok(!embedded.some((text) => text.includes("castle")), "the background is not also embedded as text");
        pictureCalls.length = 0;
        await warmAssetMeaningVectors(db, pictureSource);
        assert.equal(pictureCalls.length, 0, "an unchanged picture keeps its vector");
        writeFileSync(backgroundPath, await png({ r: 20, g: 40, b: 220 }));
        utimesSync(backgroundPath, new Date(), new Date(Date.now() + 5000));
        await warmAssetMeaningVectors(db, pictureSource);
        assert.equal(pictureCalls.length, 1, "a replaced picture is read again");
        assert.notEqual(pictureCalls[0]!.picture, firstPicture, "the new picture is the one sent");
        pictureCalls.length = 0;
        embedded.length = 0;
        refuse = true;
        utimesSync(backgroundPath, new Date(), new Date(Date.now() + 10000));
        await warmAssetMeaningVectors(db, pictureSource);
        assert.equal(pictureCalls.length, 1);
        assert.ok(
          embedded.some((text) => text.includes("castle")),
          "a server that turns pictures down gets the text",
        );

        // A match does not wait for pictures (seconds each on a processor): it goes by text, and the picture
        // follows in the background.
        utimesSync(backgroundPath, new Date(), new Date(Date.now() + 15000));
        let release = () => {};
        const held = new Promise<void>((resolve) => (release = resolve));
        let started = () => {};
        const embeddingStarted = new Promise<"started">((resolve) => (started = () => resolve("started")));
        pictureCalls.length = 0;
        const slowSource = {
          ...pictureSource,
          spaceId: "fixture:pictures-slow",
          async embedPictures(documents: Array<{ picture: string; text?: string }>) {
            pictureCalls.push(...documents);
            started();
            await held;
            return documents.map(() => [0, 0, 0, 0, 0, 0, 1, ...Array.from({ length: 31 }, () => 0)]);
          },
        };
        const manifest = buildAssetManifest();
        const ranked = await Promise.race([
          rankAssetsByMeaning(db, "a castle hall", "backgrounds", { embeddingSource: slowSource, manifest }),
          new Promise<"waited">((resolve) => setTimeout(() => resolve("waited"), 3000)),
        ]);
        assert.notEqual(ranked, "waited", "the match answers while the picture is still being embedded");
        assert.equal(
          await Promise.race([
            embeddingStarted,
            new Promise<"never">((resolve) => setTimeout(() => resolve("never"), 3000)),
          ]),
          "started",
          "the picture is embedded in the background",
        );
        release();
        await warmAssetMeaningVectors(db, slowSource);
        assert.equal(pictureCalls.length, 1, "and kept, so the next warm does not send it again");

        // A background replaced while the query is embedded is not ranked by its old picture.
        const fire = [0, 1, ...Array.from({ length: 36 }, () => 0)];
        const fireSource = {
          ...embeddingSource,
          spaceId: "fixture:pictures-fire",
          async embedPictures(documents: Array<{ picture: string; text?: string }>) {
            return documents.map(() => fire);
          },
        };
        await warmAssetMeaningVectors(db, fireSource);
        assert.ok(
          (
            await rankAssetsByMeaning(db, "roaring flames", "backgrounds", { embeddingSource: fireSource, manifest })
          ).includes("backgrounds:custom:castle-hall"),
        );
        const replacement = await png({ r: 240, g: 200, b: 40 });
        const replacing = {
          ...fireSource,
          async embed(texts: string[], signal?: AbortSignal, inputType?: string) {
            writeFileSync(backgroundPath, replacement);
            utimesSync(backgroundPath, new Date(), new Date(Date.now() + 25000));
            return embeddingSource.embed(texts, signal, inputType);
          },
        };
        assert.ok(
          !(
            await rankAssetsByMeaning(db, "roaring flames", "backgrounds", { embeddingSource: replacing, manifest })
          ).includes("backgrounds:custom:castle-hall"),
          "a background replaced during the query embedding is not ranked by its old picture",
        );

        // A picture the model cannot read does not hold back the ones after it.
        const secondPath = join(GAME_ASSETS_DIR, "backgrounds/custom/stone-bridge.png");
        writeFileSync(secondPath, await png({ r: 90, g: 90, b: 90 }));
        buildAssetManifest();
        try {
          const sent: string[] = [];
          let unreadable = "";
          const picky = {
            ...embeddingSource,
            spaceId: "fixture:pictures-picky",
            async embedPictures(documents: Array<{ picture: string; text?: string }>) {
              const text = documents[0]!.text ?? "";
              sent.push(text);
              unreadable ||= text;
              return text === unreadable ? null : documents.map(() => fire);
            },
          };
          // An hour between warms: the failed picture's wait is over each time, and it still goes after the rest.
          const clock = Date.now;
          try {
            for (let warm = 0; warm < 3; warm += 1) {
              Date.now = () => clock() + warm * 3_600_000;
              await warmAssetMeaningVectors(db, picky);
            }
          } finally {
            Date.now = clock;
          }
          assert.ok(
            sent.some((text) => text !== unreadable),
            "the next background is embedded past the one that fails",
          );
        } finally {
          rmSync(secondPath, { force: true });
          buildAssetManifest();
        }

        // A picture whose embedding failed while the provider was down is read once the wait is over.
        let down = true;
        let tries = 0;
        const flaky = {
          ...embeddingSource,
          spaceId: "fixture:pictures-flaky",
          async embedPictures(documents: Array<{ picture: string; text?: string }>) {
            tries += 1;
            return down ? null : documents.map(() => fire);
          },
        };
        await warmAssetMeaningVectors(db, flaky);
        assert.equal(tries, 1);
        down = false;
        await warmAssetMeaningVectors(db, flaky);
        assert.equal(tries, 1, "a picture that just failed waits before it is tried again");
        const realNow = Date.now;
        Date.now = () => realNow() + 60_000;
        try {
          await warmAssetMeaningVectors(db, flaky);
          assert.equal(tries, 2, "the picture is tried again after the wait");
          await warmAssetMeaningVectors(db, flaky);
          assert.equal(tries, 2, "and kept once read");
        } finally {
          Date.now = realNow;
        }

        // A warm held behind a picture while the library is rescanned keeps the vectors the newer scan made: for an
        // asset it added, and for a clip whose description it changed.
        const addedPath = join(GAME_ASSETS_DIR, "sfx/exploration/wind-howl.ogg");
        const rescans = [
          { word: "wind", change: () => writeFileSync(addedPath, Buffer.from([0])) },
          {
            word: "whistling",
            change: () => describeGeneratedGameAsset(`sfx/generated/${generatedHash}.mp3`, "A kettle whistling"),
          },
        ];
        try {
          for (const [round, rescan] of rescans.entries()) {
            let releaseStale = () => {};
            const staleHeld = new Promise<void>((resolve) => (releaseStale = resolve));
            let staleStarted = () => {};
            const staleEmbedding = new Promise<void>((resolve) => (staleStarted = resolve));
            const staleSource = {
              ...embeddingSource,
              spaceId: `fixture:pictures-stale-${round}`,
              async embedPictures(documents: Array<{ picture: string; text?: string }>) {
                staleStarted();
                await staleHeld;
                return documents.map(() => fire);
              },
            };
            const staleWarm = warmAssetMeaningVectors(db, staleSource);
            await staleEmbedding;
            rescan.change();
            const rescanned = buildAssetManifest();
            const newerMatch = rankAssetsByMeaning(db, rescan.word, "sfx", {
              embeddingSource: staleSource,
              manifest: rescanned,
            });
            releaseStale();
            await Promise.all([staleWarm, newerMatch]);
            embedded.length = 0;
            await rankAssetsByMeaning(db, rescan.word, "sfx", { embeddingSource: staleSource, manifest: rescanned });
            assert.ok(
              !embedded.some((text) => text.includes(rescan.word)),
              `the older warm kept the vector the rescan made (${rescan.word})`,
            );
            embedded.length = 0;
            await warmAssetMeaningVectors(db, staleSource);
            assert.equal(embedded.length, 0, "a warm of the current scan still finds every vector kept");
          }
        } finally {
          rmSync(addedPath, { force: true });
          describeGeneratedGameAsset(`sfx/generated/${generatedHash}.mp3`, "Knuckles knocking on wood");
          buildAssetManifest();
        }
        await setAssetMeaningMatchEnabled(db, false);
      },
    },
    {
      name: "the client waits for the server's matches only while the setting is on",
      run: async () => {
        const manifest = buildAssetManifest().assets;
        const requests: string[] = [];
        const originalFetch = globalThis.fetch;
        globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
          requests.push(String(input));
          const body = String(input).endsWith("/meaning-match")
            ? { enabled: true }
            : {
                enabled: true,
                matches: JSON.parse(String(init?.body)).requests.map(() => ["sfx:exploration:door-creak"]),
              };
          return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
        }) as typeof fetch;
        try {
          const asks = client.assetMatchRequests([{ sfx: ["a hinge squeals", "sfx:ui:click"], background: "none" }]);
          assert.equal(client.resolveAssetTag("a hinge squeals", "sfx", manifest), "a hinge squeals");
          const pending = client.prefetchAssetMatches(asks, manifest);
          assert.ok(pending, "a request with no exact tag is matched on the server first");
          await pending;
          assert.equal(client.resolveAssetTag("a hinge squeals", "sfx", manifest), "sfx:exploration:door-creak");
          assert.equal(client.prefetchAssetMatches(asks, manifest), null, "an answered request is not asked again");
          assert.equal(requests.filter((url) => url.endsWith("/game-assets/resolve")).length, 1);
          client.setAssetMeaningMatchEnabled(false);
          assert.equal(client.prefetchAssetMatches(asks, manifest), null, "off: the turn does not wait");
          assert.equal(client.resolveAssetTag("a hinge squeals", "sfx", manifest), "a hinge squeals");
        } finally {
          globalThis.fetch = originalFetch;
        }
      },
    },
    {
      name: "an answer that comes back after the setting changes or the library is rescanned is dropped",
      run: async () => {
        const manifest = buildAssetManifest().assets;
        const originalFetch = globalThis.fetch;
        let answer = () => {};
        let answered = Promise.resolve();
        let reply: { enabled: boolean; matches: string[][] } = {
          enabled: true,
          matches: [["sfx:exploration:door-creak"]],
        };
        globalThis.fetch = (async () => {
          await answered;
          return new Response(JSON.stringify(reply), { headers: { "content-type": "application/json" } });
        }) as typeof fetch;
        const asks = [{ tag: "a hinge squeals", category: "sfx" as const }];
        try {
          for (const change of [() => client.setAssetMeaningMatchEnabled(false), client.clearAssetMeaningMatches]) {
            answered = new Promise<void>((resolve) => (answer = () => resolve()));
            client.setAssetMeaningMatchEnabled(true);
            const pending = client.prefetchAssetMatches(asks, manifest);
            change();
            answer();
            await pending;
            assert.equal(client.resolveAssetTag("a hinge squeals", "sfx", manifest), "a hinge squeals", "keywords");
            client.setAssetMeaningMatchEnabled(false);
          }
          // Turned off and on again while an answer saying it is off was on its way: that answer leaves it on.
          reply = { enabled: false, matches: [] };
          answered = new Promise<void>((resolve) => (answer = () => resolve()));
          client.setAssetMeaningMatchEnabled(true);
          const stale = client.prefetchAssetMatches(asks, manifest);
          client.setAssetMeaningMatchEnabled(false);
          client.setAssetMeaningMatchEnabled(true);
          answer();
          await stale;
          const next = client.prefetchAssetMatches(asks, manifest);
          assert.ok(next, "still on: the next turn asks");
          await next;
        } finally {
          globalThis.fetch = originalFetch;
          client.setAssetMeaningMatchEnabled(false);
        }
      },
    },
    {
      name: "a failed match by meaning is asked again a minute later, not kept as none",
      run: async () => {
        const manifest = buildAssetManifest().assets;
        const originalFetch = globalThis.fetch;
        const originalNow = Date.now;
        const originalWarn = console.warn;
        let failing = true;
        globalThis.fetch = (async () =>
          failing
            ? new Response("{}", { status: 503, headers: { "content-type": "application/json" } })
            : new Response(JSON.stringify({ enabled: true, matches: [["sfx:exploration:door-creak"]] }), {
                headers: { "content-type": "application/json" },
              })) as typeof fetch;
        console.warn = () => {};
        try {
          client.setAssetMeaningMatchEnabled(true);
          const asks = [{ tag: "a hinge squeals", category: "sfx" as const }];
          await client.prefetchAssetMatches(asks, manifest);
          assert.equal(client.resolveAssetTag("a hinge squeals", "sfx", manifest), "a hinge squeals", "keywords");
          assert.equal(client.prefetchAssetMatches(asks, manifest), null, "the next turn does not wait on it");
          failing = false;
          const later = originalNow() + 61_000;
          Date.now = () => later;
          const again = client.prefetchAssetMatches(asks, manifest);
          assert.ok(again, "asked again once the minute is up");
          await again;
          assert.equal(client.resolveAssetTag("a hinge squeals", "sfx", manifest), "sfx:exploration:door-creak");
        } finally {
          globalThis.fetch = originalFetch;
          Date.now = originalNow;
          console.warn = originalWarn;
          client.setAssetMeaningMatchEnabled(false);
        }
      },
    },
    {
      name: "an answer saying the setting was turned off elsewhere forgets the matches kept while it was on",
      run: async () => {
        const manifest = buildAssetManifest().assets;
        const originalFetch = globalThis.fetch;
        let enabled = true;
        globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
          const requests: unknown[] = JSON.parse(String(init?.body)).requests;
          const matches = requests.map(() => (enabled ? ["sfx:exploration:door-creak"] : []));
          return new Response(JSON.stringify({ enabled, matches }), {
            headers: { "content-type": "application/json" },
          });
        }) as typeof fetch;
        try {
          client.setAssetMeaningMatchEnabled(true);
          await client.prefetchAssetMatches([{ tag: "a hinge squeals", category: "sfx" }], manifest);
          assert.equal(client.resolveAssetTag("a hinge squeals", "sfx", manifest), "sfx:exploration:door-creak");
          enabled = false;
          await client.prefetchAssetMatches([{ tag: "crackling flames", category: "ambient" }], manifest);
          assert.equal(client.resolveAssetTag("a hinge squeals", "sfx", manifest), "a hinge squeals", "keywords");
          assert.equal(
            client.prefetchAssetMatches([{ tag: "a door groans", category: "sfx" }], manifest),
            null,
            "off: the next turn does not wait",
          );
        } finally {
          globalThis.fetch = originalFetch;
          client.setAssetMeaningMatchEnabled(false);
        }
      },
    },
    {
      name: "a setting read that never answers holds a turn no longer than the match deadline",
      run: async () => {
        // A fresh copy of the module, which has not read the setting yet.
        const fresh =
          (await import("../../../packages/client/src/lib/asset-fuzzy-match.js?stalled-setting")) as typeof client;
        const manifest = buildAssetManifest().assets;
        const originalFetch = globalThis.fetch;
        const originalSetTimeout = globalThis.setTimeout;
        const requests: string[] = [];
        // The server never answers; a request ends only when its signal aborts.
        globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
          requests.push(String(input));
          return new Promise<Response>((_resolve, reject) => {
            const signal = init?.signal;
            if (signal?.aborted) reject(signal.reason);
            else signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
          });
        }) as typeof fetch;
        let guard: ReturnType<typeof setTimeout> | undefined;
        try {
          const asks = [{ tag: "a hinge squeals", category: "sfx" as const }];
          // The deadline is started while the turn asks; it runs out at once here, so the case stays fast.
          globalThis.setTimeout = ((handler: () => void) => originalSetTimeout(handler, 0)) as typeof setTimeout;
          const pending = fresh.prefetchAssetMatches(asks, manifest);
          globalThis.setTimeout = originalSetTimeout;
          assert.ok(pending, "the setting is not known yet, so the turn asks");
          const stalled = new Promise((_resolve, reject) => {
            guard = originalSetTimeout(() => reject(new Error("the turn is still waiting on the setting read")), 2_000);
          });
          await Promise.race([pending, stalled]);
          assert.equal(requests.length, 1);
          assert.ok(requests[0]?.endsWith("/game-assets/meaning-match"), "no ask is sent while the setting is unknown");
          assert.equal(fresh.prefetchAssetMatches(asks, manifest), null, "an unread setting counts as off");
        } finally {
          clearTimeout(guard);
          globalThis.setTimeout = originalSetTimeout;
          globalThis.fetch = originalFetch;
        }
      },
    },
    {
      name: "a Roleplay sound cue plays a library clip before it generates one",
      run: async () => {
        const options = { connectionId: null, debugMode: false };
        assert.deepEqual(
          await resolveRoleplaySoundCue(db, "Knocking on a wooden table", { ...options, source: "library" }),
          { path: `sfx/generated/${generatedHash}.mp3`, library: true },
        );
        assert.deepEqual(
          await resolveRoleplaySoundCue(db, "Knocking on a wooden table", {
            ...options,
            source: "library_then_generate",
          }),
          { path: `sfx/generated/${generatedHash}.mp3`, library: true },
          "a library clip costs no generation",
        );
        assert.equal(await resolveRoleplaySoundCue(db, "Thunder rolls", { ...options, source: "library" }), null);
        assert.equal(
          await resolveRoleplaySoundCue(db, "backgrounds:custom:castle-hall", { ...options, source: "library" }),
          null,
          "a cue that names a background plays no image",
        );
        await assert.rejects(
          resolveRoleplaySoundCue(db, "Thunder rolls", { ...options, source: "library_then_generate" }),
          AudioGenerationConfigurationError,
          "nothing in the library: the cue goes on to generation",
        );
      },
    },
    {
      name: "a meta.json whose root is not an object reads as empty",
      run: () => {
        writeFileSync(join(GAME_ASSETS_DIR, "meta.json"), "null");
        assert.equal(buildAssetManifest().assets[generatedTag]?.description, undefined);
        assert.equal(
          describeGeneratedGameAsset(`sfx/generated/${generatedHash}.mp3`, "Knuckles knocking on wood"),
          true,
        );
        assert.equal(buildAssetManifest().assets[generatedTag]?.description, "Knuckles knocking on wood");
      },
    },
  ]);
} finally {
  rmSync(directory, { recursive: true, force: true });
}
