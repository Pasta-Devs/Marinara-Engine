// Weather and time of day versions of chat backgrounds (Nov 2026): the same room repainted in the story's
// weather and/or at its time of day, made once per picture, weather and time, and no full-screen weather while
// the story is indoors.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, writeFileSync, mkdirSync, readFileSync, readdirSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { startFakeProvider } from "../fixtures/fake-provider.js";

const dataDir = mkdtempSync(join(tmpdir(), "bg-weather-"));
process.env.DATA_DIR = dataDir;
const bgDir = join(dataDir, "backgrounds");
mkdirSync(bgDir, { recursive: true });

const shared = await import("../../../packages/shared/src/utils/scene-weather.js");
const { paintedWeatherRenderConfig, resolveWeatherRenderConfig, shelterWeatherRenderConfig } =
  await import("../../../packages/client/src/lib/weather-renderer.js");
const {
  planChatBackgroundVersion,
  chatBackgroundPlainPicture,
  isChatBackgroundWeatherVersion,
  windowMaskFromRepaint,
  chatBackgroundWindowMaskPath,
  chatBackgroundWindowMaskKnown,
  generateChatBackgroundWindowMask,
  existingChatBackgroundVersion,
  chatBackgroundVersionParts,
  chatBackgroundPainted,
  chatBackgroundTags,
  weatherNamedInPrompt,
  sceneWithoutWeatherOrTime,
  chatBackgroundPlaceWords,
  pictureDifference,
  renameChatBackgroundVersionsOf,
  removeChatBackgroundVersionsOf,
  normalizeChatBackgroundName,
} = await import("../../../packages/server/src/services/game/game-asset-generation.js");

// ── Weather words ──
assert.equal(shared.sceneWeatherCategory("Heavy thunderstorm"), "storm");
assert.equal(shared.sceneWeatherCategory("light rain"), "rain");
assert.equal(shared.sceneWeatherCategory("Overcast"), "cloudy");
assert.equal(shared.sceneWeatherCategory(""), "");
// Chat Settings → Background saves a picked weather effect as the kind's own word, which must read back as that kind.
for (const kind of shared.SCENE_WEATHER_CATEGORIES) assert.equal(shared.sceneWeatherCategory(kind), kind);
assert.equal(shared.backgroundWeatherVersion("drizzle and rain"), "rain");
// Drizzle is rain: the dropdown, the drawing and the background version all read it as rain.
assert.equal(shared.sceneWeatherCategory("Light drizzle"), "rain");
assert.equal(shared.backgroundWeatherVersion("light drizzle"), "rain");
assert.equal(resolveWeatherRenderConfig("drizzling", "noon").type, "rain");
assert.equal(resolveWeatherRenderConfig("light drizzle", "noon").isClearSky, false);
assert.equal(shared.backgroundWeatherVersion("Sunny"), "");
assert.equal(shared.backgroundWeatherVersion("windy"), "", "wind keeps the plain picture");
assert.equal(shared.backgroundWeatherVersion("Clear skies, 24°C, light breeze"), "", "mild words: plain picture");
assert.equal(shared.backgroundWeatherVersion("Partly cloudy"), "");
// Every kind a painter can show gets its own version, unusual weather in the story's own words.
assert.equal(shared.backgroundWeatherVersion("Howling blizzard"), "blizzard");
assert.equal(shared.backgroundWeatherVersion("light snow"), "snow");
assert.equal(shared.backgroundWeatherVersion("Aurora borealis overhead"), "aurora");
assert.equal(shared.backgroundWeatherVersion("cherry blossoms drifting"), "blossom");
assert.equal(shared.backgroundWeatherVersion("embers from the burning city"), "embers");
assert.equal(shared.backgroundWeatherVersion("A meteor shower"), "meteor-shower");
assert.equal(shared.backgroundWeatherVersion("Clear night, blood moon"), "blood-moon");
assert.equal(shared.backgroundWeatherVersion("Solar eclipse!! <script>"), "solar-eclipse-script", "letters only");
assert.ok(shared.unusualWeatherSlug("one two three four five six seven eight nine ten").length <= 32);
assert.equal(shared.unusualWeatherSlug("Crème brûlée haze"), "creme-brulee-haze");
// The weather drawing reports the same words as before for themes.
assert.equal(resolveWeatherRenderConfig("blizzard", "noon").category, "snow");
assert.equal(resolveWeatherRenderConfig("cherry blossoms drifting", "noon").category, "blossom");

// A painted aurora or unusual clear sky (meteor shower) is left still: nothing drawn over it.
const { paintedSkyStill, stillPaintedSky } = await import("../../../packages/client/src/lib/weather-renderer.js");
assert.equal(paintedSkyStill(resolveWeatherRenderConfig("aurora borealis", "night")), true);
assert.equal(paintedSkyStill(resolveWeatherRenderConfig("meteor shower", "night")), true);
assert.equal(paintedSkyStill(resolveWeatherRenderConfig("heavy rain", "night")), false);
const stillMeteors = stillPaintedSky(resolveWeatherRenderConfig("meteor shower", "night"));
assert.equal(stillMeteors.count + Number(stillMeteors.addStars) + Number(stillMeteors.addFireflies), 0);
assert.equal(paintedWeatherRenderConfig(resolveWeatherRenderConfig("aurora", "night"), "outdoors").count, 0);

// ── Indoors / outdoors ──
assert.equal(shared.sceneShelter("Tideglass Inn, Brinewatch"), "indoors");
assert.equal(shared.sceneShelter("Brinewatch harbour docks"), "outdoors");
assert.equal(shared.sceneShelter("Palace gardens"), "outdoors", "an open-air part of a place wins");
assert.equal(shared.sceneShelter("Lyra's bedroom"), "indoors");
assert.equal(shared.sceneShelter("Somewhere"), "");
assert.equal(shared.sceneShelter("", "room"), "indoors", "a World Maps room is indoors");
assert.equal(shared.sceneShelter("Winter Garden", "room"), "indoors", "a map room named garden is still a room");
assert.equal(shared.sceneShelter(null, "settlement"), "");

// ── Indoors the weather stays outside ──
const storm = resolveWeatherRenderConfig("thunderstorm", "night");
assert.ok(storm.count > 0);
const inside = shelterWeatherRenderConfig(storm, "indoors");
assert.equal(inside.count, 0, "no rain across the room");
assert.equal(inside.celestial, "none");
assert.equal(inside.addStars, false);
assert.equal(inside.lightning, true, "lightning light still comes through the windows");
assert.equal(inside.category, "storm", "themes still see the weather");
assert.equal(shelterWeatherRenderConfig(storm, "outdoors"), storm);
assert.equal(shelterWeatherRenderConfig(storm, ""), storm);
assert.equal(
  shelterWeatherRenderConfig(resolveWeatherRenderConfig("fog", "noon"), "indoors").type,
  "dust",
  "no fog banks indoors",
);

// ── The picture already shows the weather ──
const { backgroundShowsWeather, backgroundFileName } =
  await import("../../../packages/client/src/hooks/use-scene-shelter.js");
assert.equal(backgroundFileName("/api/backgrounds/file/old%20inn--wx-rain.png"), "old inn--wx-rain.png");
assert.equal(backgroundShowsWeather("inn--wx-rain.png", "light rain"), true);
assert.equal(backgroundShowsWeather("inn--wx-rain.png", "snow"), false, "an outdated version doesn't count");
assert.equal(backgroundShowsWeather("inn.png", "rain"), false);
assert.equal(backgroundShowsWeather("inn--wx-clear.png", "sunny"), false);
const rain = resolveWeatherRenderConfig("heavy rain", "noon");
assert.equal(
  paintedWeatherRenderConfig(rain, "").count,
  0,
  "unknown shelter + painted weather: nothing falls (a window)",
);
assert.equal(paintedWeatherRenderConfig(rain, "indoors").count, 0);
assert.equal(paintedWeatherRenderConfig(rain, "outdoors").count, Math.round(rain.count / 3), "outdoors: thinner");
const fog = resolveWeatherRenderConfig("thick fog", "noon");
assert.equal(paintedWeatherRenderConfig(fog, "outdoors").type, "dust", "no fog banks over painted fog");
assert.equal(paintedWeatherRenderConfig(fog, "outdoors").count, 0);
assert.equal(
  paintedWeatherRenderConfig(resolveWeatherRenderConfig("rain", "night"), "outdoors").celestial,
  "none",
  "no drawn moon over a painted sky",
);

// ── File names ──
assert.deepEqual(shared.parseBackgroundWeatherVersionName("generated-old-inn--wx-rain.png"), {
  baseStem: "generated-old-inn",
  ext: "png",
  version: "rain",
  time: "",
});
assert.equal(shared.parseBackgroundWeatherVersionName("my-inn.webp").version, "");
assert.deepEqual(shared.parseBackgroundWeatherVersionName("inn--wx-rain--tod-night.png"), {
  baseStem: "inn",
  ext: "png",
  version: "rain",
  time: "night",
});
assert.deepEqual(shared.parseBackgroundWeatherVersionName("inn--tod-sunset.webp"), {
  baseStem: "inn",
  ext: "webp",
  version: "",
  time: "sunset",
});
assert.equal(shared.parseBackgroundWeatherVersionName("inn--tod-noon.png").time, "", "only the four times");
assert.equal(shared.parseBackgroundWeatherVersionName("inn--wx-meteor-shower--tod-dawn.png").version, "meteor-shower");
assert.equal(shared.backgroundVersionStem("inn", "rain", "night"), "inn--wx-rain--tod-night");
assert.equal(shared.backgroundVersionStem("inn", "", "dawn"), "inn--tod-dawn");
assert.equal(isChatBackgroundWeatherVersion("a--tod-night.png"), true, "a time version follows its plain picture too");
assert.equal(isChatBackgroundWeatherVersion("a--wx-snow.png"), true);
assert.equal(isChatBackgroundWeatherVersion("a--wx-2.png"), false, "slugs are letters only");
assert.equal(isChatBackgroundWeatherVersion("a--wx-meteor-shower.png"), true);
assert.equal(shared.parseBackgroundWeatherVersionName("a--wx-a-b-c-d.png").version, "", "at most three words");
assert.equal(backgroundShowsWeather("inn--wx-meteor-shower.png", "a meteor shower"), true);

// ── Plans ──
const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
writeFileSync(join(bgDir, "inn.png"), png);
assert.deepEqual(await planChatBackgroundVersion("inn.png", { weather: "sunny" }), { kind: "keep" });
assert.deepEqual(await planChatBackgroundVersion("inn.png", { weather: "pouring rain" }), {
  kind: "generate",
  baseFilename: "inn.png",
  version: "rain",
  time: "",
  scenePrompt: "",
});
writeFileSync(join(bgDir, "inn--wx-rain.png"), png);
assert.deepEqual(await planChatBackgroundVersion("inn.png", { weather: "pouring rain" }), {
  kind: "switch",
  filename: "inn--wx-rain.png",
});
assert.deepEqual(await planChatBackgroundVersion("inn--wx-rain.png", { weather: "rain" }), { kind: "keep" });
assert.deepEqual(await planChatBackgroundVersion("inn--wx-rain.png", { weather: "clear skies" }), {
  kind: "switch",
  filename: "inn.png",
});
assert.equal((await planChatBackgroundVersion("inn--wx-rain.png", { weather: "snow" })).kind, "generate");
assert.equal(await chatBackgroundPlainPicture("inn--wx-rain.png"), "inn.png");
// A picture first painted in the rain gets a dry copy when the rain stops.
writeFileSync(join(bgDir, "dock.png"), png);
writeFileSync(join(bgDir, "scenes.json"), JSON.stringify({ "dock.png": { prompt: "a rainy dock", weather: "rain" } }));
assert.deepEqual(await planChatBackgroundVersion("dock.png", { weather: "rain" }), { kind: "keep" });
assert.deepEqual(await planChatBackgroundVersion("dock.png", { weather: "sunny" }), {
  kind: "generate",
  baseFilename: "dock.png",
  version: "clear",
  time: "",
  scenePrompt: "a rainy dock",
});
// Only real library files take part.
assert.deepEqual(await planChatBackgroundVersion("../secrets.png", { weather: "rain" }), { kind: "keep" });
assert.deepEqual(await planChatBackgroundVersion("backgrounds:forest", { weather: "rain" }), { kind: "keep" });
assert.deepEqual(await planChatBackgroundVersion("missing.png", { weather: "rain" }), { kind: "keep" });

assert.equal((await planChatBackgroundVersion("inn.png", { weather: "aurora borealis" })).kind, "generate");
assert.equal(
  ((await planChatBackgroundVersion("inn.png", { weather: "meteor shower" })) as { version?: string }).version,
  "meteor-shower",
);

// ── Time of day ──
assert.equal(shared.backgroundTimeOfDay("7:40 PM"), "sunset");
assert.equal(shared.backgroundTimeOfDay("11 p.m."), "night");
assert.equal(shared.backgroundTimeOfDay("12 AM"), "night");
assert.equal(shared.backgroundTimeOfDay("12:15 pm"), "day");
assert.equal(shared.backgroundTimeOfDay("05:30"), "dawn");
assert.equal(shared.backgroundTimeOfDay("21:15"), "night");
assert.equal(shared.backgroundTimeOfDay("Late afternoon"), "day");
assert.equal(shared.backgroundTimeOfDay("Dusk"), "sunset");
assert.equal(shared.backgroundTimeOfDay("Early morning, just after sunrise"), "dawn");
assert.equal(shared.backgroundTimeOfDay("midnight"), "night");
assert.equal(shared.backgroundTimeOfDay("Evening, 8:30 PM"), "night", "a clock reading wins over words");
assert.equal(shared.backgroundTimeOfDay(""), "");
assert.equal(shared.backgroundTimeOfDay("unknown"), "");
assert.equal(shared.backgroundTimeOfDayFromWords(["tavern-night", "cozy"]), "night");
assert.equal(shared.backgroundTimeOfDayFromWords(["tavern"]), "");
// A picture with no time on record is taken as day: daytime keeps it, night gets a version.
writeFileSync(join(bgDir, "hall.png"), png);
assert.deepEqual(await planChatBackgroundVersion("hall.png", { time: "2 PM" }), { kind: "keep" });
assert.deepEqual(await planChatBackgroundVersion("hall.png", { time: "11 PM" }), {
  kind: "generate",
  baseFilename: "hall.png",
  version: "",
  time: "night",
  scenePrompt: "",
});
writeFileSync(join(bgDir, "hall--tod-night.png"), png);
assert.deepEqual(await planChatBackgroundVersion("hall.png", { time: "midnight" }), {
  kind: "switch",
  filename: "hall--tod-night.png",
});
assert.deepEqual(await planChatBackgroundVersion("hall--tod-night.png", { time: "noon" }), {
  kind: "switch",
  filename: "hall.png",
});
assert.equal(await chatBackgroundPlainPicture("hall--tod-night.png"), "hall.png");
// Weather and time together: one picture for both, and each part keeps what is shown when only the other changes.
assert.deepEqual(await planChatBackgroundVersion("hall--tod-night.png", { weather: "rain", time: "night" }), {
  kind: "generate",
  baseFilename: "hall.png",
  version: "rain",
  time: "night",
  scenePrompt: "",
});
writeFileSync(join(bgDir, "hall--wx-rain--tod-night.png"), png);
// Making a version by hand: one made before is found (and shown) instead of made again.
assert.equal(await existingChatBackgroundVersion("hall.png", "rain", "night"), "hall--wx-rain--tod-night.png");
assert.equal(await existingChatBackgroundVersion("hall.png", "", "night"), "hall--tod-night.png");
assert.equal(
  await existingChatBackgroundVersion("hall.png", "", ""),
  "hall.png",
  "nothing picked is the plain picture",
);
assert.equal(await existingChatBackgroundVersion("hall.png", "snow", "dawn"), null, "not made yet");
// A part the plain (daytime, dry) picture already shows is left out, like the story's own versions:
// "Rain, Day" is the rain version, "Clear" needs no version at all.
assert.deepEqual(await chatBackgroundVersionParts("hall.png", "rain", "day"), { weather: "rain", time: "" });
assert.deepEqual(await chatBackgroundVersionParts("hall.png", "clear", "night"), { weather: "", time: "night" });
assert.deepEqual(await chatBackgroundVersionParts("hall.png", "", ""), { weather: "", time: "" });
// The Make version picker names what the plain picture was painted as (and doesn't offer it as a version).
assert.deepEqual(await chatBackgroundPainted("hall.png"), { weather: "clear", time: "day" });
assert.deepEqual(await chatBackgroundPainted("dock.png"), { weather: "rain", time: "day" });
// A generated background's long reason becomes a tag cut at a word boundary, never mid-word.
{
  const reason =
    "The story moved to the rain-soaked harbour district where the lanterns flicker over the black water tonight";
  const tags = chatBackgroundTags({ reason } as Parameters<typeof chatBackgroundTags>[0], "harbour");
  const reasonTag = tags.find((tag) => tag.startsWith("The story moved"))!;
  assert.ok(reasonTag.length <= 80, reasonTag);
  assert.ok(reason.startsWith(reasonTag) && reason[reasonTag.length] === " ", `cut at a word: ${reasonTag}`);
}
assert.deepEqual(await planChatBackgroundVersion("hall--tod-night.png", { weather: "rain" }), {
  kind: "switch",
  filename: "hall--wx-rain--tod-night.png",
});
assert.deepEqual(await planChatBackgroundVersion("hall--wx-rain--tod-night.png", { time: "midnight" }), {
  kind: "keep",
});
assert.deepEqual(await planChatBackgroundVersion("hall--wx-rain--tod-night.png", { weather: "clear" }), {
  kind: "switch",
  filename: "hall--tod-night.png",
});
assert.deepEqual(await planChatBackgroundVersion("hall--wx-rain--tod-night.png", { time: "1 PM" }), {
  kind: "generate",
  baseFilename: "hall.png",
  version: "rain",
  time: "",
  scenePrompt: "",
});
// A picture painted at night (on record, or by its name) needs no night version, and gets a day one.
writeFileSync(join(bgDir, "alley.png"), png);
writeFileSync(join(bgDir, "alley-at-night.png"), png);
writeFileSync(
  join(bgDir, "scenes.json"),
  JSON.stringify({
    "dock.png": { prompt: "a rainy dock", weather: "rain" },
    "alley.png": { prompt: "a dark alley", weather: "", time: "night" },
  }),
);
assert.deepEqual(await planChatBackgroundVersion("alley.png", { time: "10 PM" }), { kind: "keep" });
assert.equal(((await planChatBackgroundVersion("alley.png", { time: "9 AM" })) as { time?: string }).time, "day");
assert.deepEqual(await planChatBackgroundVersion("alley-at-night.png", { time: "23:00" }), { kind: "keep" });
// The repaint keeps the place and changes the light.
const nightPrompt = shared.backgroundVersionInstruction("", "night", "indoors");
assert.match(nightPrompt, /different time of day/);
assert.match(nightPrompt, /lamps, candles or fire/);
assert.doesNotMatch(nightPrompt, /weather/);
const both = shared.backgroundVersionInstruction("rain", "sunset", "outdoors");
assert.match(both, /different weather and at a different time of day/);
assert.match(both, /rain falling across the whole scene/);
assert.match(both, /sunset/);

// ── Gallery pictures (pinned places from a character's or persona's gallery) ──
{
  const galleryDir = join(dataDir, "gallery", "characters", "c1");
  mkdirSync(galleryDir, { recursive: true });
  const png1x1 = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  writeFileSync(join(galleryDir, "room.png"), png1x1);
  const url = "/api/characters/c1/gallery/file/room.png";
  const plan = (await planChatBackgroundVersion(url, { weather: "heavy rain" })) as {
    kind: string;
    baseFilename?: string;
    version?: string;
  };
  assert.equal(plan.kind, "generate", "a gallery picture gets weather versions too");
  assert.equal(plan.baseFilename, url, "made from the gallery picture itself");
  assert.equal(plan.version, "rain");
  assert.equal(
    (await planChatBackgroundVersion("/api/characters/c1/gallery/file/missing.png", { weather: "rain" })).kind,
    "keep",
  );
  assert.equal(
    (await planChatBackgroundVersion("/api/characters/../gallery/file/room.png", { weather: "rain" })).kind,
    "keep",
  );
  // Its version sits in the library under a stem from the address; gallery-links.json leads back.
  const { createHash } = await import("node:crypto");
  const stem = `gallery-${createHash("sha256").update("characters/c1/room.png").digest("hex").slice(0, 12)}`;
  writeFileSync(join(bgDir, `${stem}--wx-rain.png`), png1x1);
  writeFileSync(join(bgDir, "gallery-links.json"), JSON.stringify({ [stem]: url }));
  assert.deepEqual(await planChatBackgroundVersion(url, { weather: "rain" }), {
    kind: "switch",
    filename: `${stem}--wx-rain.png`,
  });
  assert.deepEqual(await planChatBackgroundVersion(`${stem}--wx-rain.png`, { weather: "sunny" }), {
    kind: "switch",
    filename: url,
  });
  assert.equal(await chatBackgroundPlainPicture(`${stem}--wx-rain.png`), url);
  // Another spelling of the same address finds the same version.
  assert.deepEqual(await planChatBackgroundVersion("/api/characters/c1/gallery/file/%72oom.png", { weather: "rain" }), {
    kind: "switch",
    filename: `${stem}--wx-rain.png`,
  });
}

// ── Window stencils ──
assert.equal(await chatBackgroundWindowMaskPath("inn--wx-rain.png"), null, "no stencil made yet");
// sharp belongs to the server package and is optional there: without it only the stencil painting
// and alpha checks are skipped.
let sharp: any = null;
try {
  sharp = createRequire(new URL("../../../packages/server/package.json", import.meta.url))("sharp");
} catch {
  console.warn("background weather versions: sharp is not installed; skipping the stencil painting checks");
}
let stencilPng: Buffer = png;
if (sharp) {
  // The picture: a grey room, a sky-blue window (x 120-200, y 30-110), an orange cushion in front of the
  // window's lower part (x 140-170, y 90-110) and a magenta rug that was always magenta.
  const W = 320;
  const H = 180;
  const picRaw = Buffer.alloc(W * H * 3, 90);
  const paint = (raw: Buffer, x0: number, x1: number, y0: number, y1: number, rgb: number[]) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) raw.set(rgb, (y * W + x) * 3);
  };
  paint(picRaw, 120, 200, 30, 110, [120, 170, 230]);
  paint(picRaw, 140, 170, 90, 110, [230, 140, 40]);
  paint(picRaw, 20, 80, 140, 170, [255, 0, 255]);
  // The model's repaint: only the outside view is magenta; the cushion and the rest are untouched.
  const answerRaw = Buffer.from(picRaw);
  paint(answerRaw, 120, 200, 30, 110, [255, 0, 255]);
  paint(answerRaw, 140, 170, 90, 110, [230, 140, 40]);
  const picture = await sharp(picRaw, { raw: { width: W, height: H, channels: 3 } })
    .png()
    .toBuffer();
  const answer = await sharp(answerRaw, { raw: { width: W, height: H, channels: 3 } })
    .png()
    .toBuffer();
  const cleaned = await windowMaskFromRepaint(answer, picture, W, H);
  assert.ok(cleaned, "one window is a usable stencil");
  const expected = (80 * 80 - 30 * 20) / (W * H);
  assert.ok(Math.abs(cleaned!.coverage - expected) < 0.01, `coverage ${cleaned!.coverage} vs ${expected}`);
  const maskMeta = await sharp(cleaned!.png).metadata();
  assert.equal(maskMeta.width, 640);
  assert.equal(maskMeta.height, 360, "the picture's aspect ratio");
  assert.equal(maskMeta.channels, 4);
  const alphaAt = async (x: number, y: number) => {
    const { data } = await sharp(cleaned!.png).extractChannel(3).raw().toBuffer({ resolveWithObject: true });
    return data[Math.round(y * 2) * 640 + Math.round(x * 2)]!;
  };
  assert.ok((await alphaAt(150, 60)) > 200, "sky through the glass is in");
  assert.ok((await alphaAt(155, 100)) < 30, "the cushion in front of the glass stays out");
  assert.ok((await alphaAt(50, 155)) < 30, "a rug that was always magenta stays out");
  assert.ok((await alphaAt(60, 60)) < 30, "the wall stays out");
  assert.equal(await windowMaskFromRepaint(picture, picture, W, H), null, "unchanged picture: no windows");
  const allMagenta = await sharp({ create: { width: W, height: H, channels: 3, background: "#ff00ff" } })
    .png()
    .toBuffer();
  assert.equal(
    await windowMaskFromRepaint(allMagenta, picture, W, H),
    null,
    "the whole room painted is a wrong answer",
  );
  stencilPng = cleaned!.png;

  // A stencil is saved only for the picture it was made from: one replaced while the model painted gets none, and
  // no stencil file is written for it. The same picture left alone gets its stencil.
  let replaceDuring = "";
  const provider = await startFakeProvider((_request, response) => {
    if (replaceDuring) writeFileSync(join(bgDir, replaceDuring), answer);
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ data: [{ b64_json: answer.toString("base64") }] }));
  });
  try {
    const makeStencil = (baseFilename: string) =>
      generateChatBackgroundWindowMask({
        baseFilename,
        chatId: "stencil-chat",
        locationSlug: "parlour",
        sceneDescription: "A parlour",
        imgSource: "openai",
        imgModel: "fixture",
        imgBaseUrl: `${provider.origin}/v1`,
        imgApiKey: "fixture",
      });
    const stencilFiles = () =>
      existsSync(join(bgDir, "weather-masks"))
        ? readdirSync(join(bgDir, "weather-masks")).filter((name) => name.startsWith("parlour"))
        : [];
    writeFileSync(join(bgDir, "parlour.png"), picture);
    replaceDuring = "parlour.png";
    assert.equal(await makeStencil("parlour.png"), null, "a picture replaced meanwhile gets no stencil");
    assert.equal(await chatBackgroundWindowMaskKnown("parlour.png"), false, "nothing recorded for it");
    assert.deepEqual(stencilFiles(), [], "and no stencil file written");
    replaceDuring = "";
    writeFileSync(join(bgDir, "parlour.png"), picture);
    const made = await makeStencil("parlour.png");
    assert.match(String(made), /^parlour-[0-9a-f]{10}\.png$/u, "the picture left alone gets its stencil");
    assert.deepEqual(stencilFiles(), [made]);
    assert.equal(await chatBackgroundWindowMaskPath("parlour.png"), join(bgDir, "weather-masks", made!));
  } finally {
    await provider.close();
  }
}
// A stencil on record is shared by every version of the picture; names come only from the record.
mkdirSync(join(bgDir, "weather-masks"), { recursive: true });
writeFileSync(join(bgDir, "weather-masks", "inn.png"), stencilPng);
writeFileSync(
  join(bgDir, "weather-masks", "masks.json"),
  JSON.stringify({ "inn.png": "inn.png", "dock.png": "none", "evil.png": "../meta.json" }),
);
assert.equal(await chatBackgroundWindowMaskPath("inn--wx-rain.png"), join(bgDir, "weather-masks", "inn.png"));
assert.equal(await chatBackgroundWindowMaskPath("inn.png"), join(bgDir, "weather-masks", "inn.png"));
assert.equal(await chatBackgroundWindowMaskPath("dock.png"), null);
writeFileSync(join(bgDir, "evil.png"), png);
assert.equal(await chatBackgroundWindowMaskPath("evil.png"), null, "never a path from the record");
assert.equal(await chatBackgroundWindowMaskKnown("dock.png"), true);
assert.equal(await chatBackgroundWindowMaskKnown("cellar.png"), false);

// ── Prompt ──
const indoorsPrompt = shared.backgroundWeatherVersionInstruction("rain", "indoors");
assert.match(indoorsPrompt, /only through the windows/);
assert.match(indoorsPrompt, /same location, composition/);
assert.match(shared.backgroundWeatherVersionInstruction("snow", "outdoors"), /across the whole scene/);
assert.match(shared.backgroundWeatherVersionInstruction("aurora", "indoors"), /aurora/);
assert.match(shared.backgroundWeatherVersionInstruction("meteor-shower", "outdoors"), /this weather: meteor shower/);

// ── Weather a written prompt names (a prompt override's picture is recorded with it) ──
assert.equal(weatherNamedInPrompt("An inn during a blizzard"), "blizzard", "blizzard stays apart from snow");
assert.equal(weatherNamedInPrompt("A village under light snowfall"), "snow");
assert.equal(
  weatherNamedInPrompt("An inn interior with a fireplace and rain outside"),
  "rain",
  "a fireplace isn't weather",
);
assert.equal(weatherNamedInPrompt("A dusty shelf by the fire, drizzle on the glass"), "rain");
assert.equal(weatherNamedInPrompt("A sunny market square"), "");

// ── Background writes belong to the newest reply ──
{
  const { showBackgroundIfUnchanged, saveDecisionPicksIfNewest } =
    await import("../../../packages/server/src/services/generation/illustrator-background-reply-guard.js");
  // A chat whose metadata writes run one at a time, like the real queue.
  const fakeChat = (newest: { id: string; activeSwipeIndex: number }) => {
    let metadata: Record<string, unknown> = { background: "inn.png" };
    let queue = Promise.resolve();
    return {
      newest,
      get metadata() {
        return metadata;
      },
      async listMessagesPaginated() {
        return [this.newest];
      },
      patchMetadata(_chatId: string, updater: (current: Record<string, unknown>) => unknown) {
        const run = queue.then(async () => {
          metadata = { ...metadata, ...((await updater({ ...metadata })) as Record<string, unknown>) };
        });
        queue = run;
        return run;
      },
    };
  };
  const older = { chatId: "c1", messageId: "m1", swipeIndex: 0 };
  const chat = fakeChat({ id: "m1", activeSwipeIndex: 0 });
  assert.equal(await showBackgroundIfUnchanged(chat, older, "inn--tod-night.png", "inn.png", () => false), true);
  assert.equal(chat.metadata.background, "inn--tod-night.png", "the newest reply shows its version");

  chat.newest = { id: "m2", activeSwipeIndex: 0 };
  assert.equal(
    await showBackgroundIfUnchanged(chat, older, "inn--wx-rain.png", "inn--tod-night.png", () => false),
    false,
    "an older reply finishing late can't replace the newer reply's picture",
  );
  assert.equal(chat.metadata.background, "inn--tod-night.png");
  await saveDecisionPicksIfNewest(chat, older, { weather: "rain", time: "night" }, () => false);
  assert.equal(chat.metadata.illustratorDecisionWeather, undefined, "an older reply's picks aren't saved");

  const newer = { chatId: "c1", messageId: "m2", swipeIndex: 0 };
  await saveDecisionPicksIfNewest(chat, newer, { weather: "snow" }, () => true);
  assert.equal(chat.metadata.illustratorDecisionWeather, undefined, "a stopped run's picks aren't saved");
  await saveDecisionPicksIfNewest(chat, newer, { time: "dawn" }, () => false);
  assert.equal(chat.metadata.illustratorDecisionTime, "dawn", "the newest reply's picks are saved");
  assert.equal(
    await showBackgroundIfUnchanged(chat, newer, "inn--tod-dawn.png", "inn.png", () => false),
    false,
    "a picture changed meanwhile stays",
  );
  assert.equal(
    await showBackgroundIfUnchanged(chat, newer, "inn--tod-dawn.png", "inn--tod-night.png", () => true),
    false,
    "a stopped run shows nothing",
  );
  chat.newest = { id: "m2", activeSwipeIndex: 1 };
  assert.equal(
    await showBackgroundIfUnchanged(chat, newer, "inn--tod-dawn.png", "inn--tod-night.png", () => false),
    false,
    "another swipe of the reply is a newer reply",
  );

  // The newest-reply check runs inside the queued write: a newer reply saved while an older write
  // waits in the queue still wins.
  const queued = fakeChat({ id: "m1", activeSwipeIndex: 0 });
  let release!: () => void;
  const held = queued.patchMetadata(
    "c1",
    () => new Promise<Record<string, unknown>>((done) => (release = () => done({}))),
  );
  const late = showBackgroundIfUnchanged(queued, older, "inn--wx-rain.png", "inn.png", () => false);
  queued.newest = { id: "m2", activeSwipeIndex: 0 };
  await new Promise((done) => setTimeout(done, 0));
  release();
  await held;
  assert.equal(await late, false);
  assert.equal(queued.metadata.background, "inn.png");

  // A failed newest-reply lookup can't prove the reply is newest, so nothing is written.
  const broken = fakeChat({ id: "m1", activeSwipeIndex: 0 });
  broken.listMessagesPaginated = async () => {
    throw new Error("database busy");
  };
  assert.equal(await showBackgroundIfUnchanged(broken, older, "inn--wx-rain.png", "inn.png", () => false), false);
  await saveDecisionPicksIfNewest(broken, older, { weather: "rain" }, () => false);
  assert.equal(broken.metadata.background, "inn.png");
  assert.equal(broken.metadata.illustratorDecisionWeather, undefined);

  // A stop that lands while the newest-reply lookup runs still stops the write.
  const slow = fakeChat({ id: "m1", activeSwipeIndex: 0 });
  let stopped = false;
  slow.listMessagesPaginated = async () => {
    stopped = true;
    return [slow.newest];
  };
  assert.equal(await showBackgroundIfUnchanged(slow, older, "inn--wx-rain.png", "inn.png", () => stopped), false);
  assert.equal(slow.metadata.background, "inn.png");
}

// ── Make a version paints the picture's own place, not "the same place" or the weather it was painted in ──
// A stored scene's weather and time clauses would fight the version asked for (NovelAI kept the rain and the night).
assert.equal(
  sceneWithoutWeatherOrTime("A rain-soaked neon alley at night, steam rising from vents, stacked crates"),
  "steam rising from vents, stacked crates",
);
assert.equal(sceneWithoutWeatherOrTime("a quiet library. tall shelves"), "a quiet library, tall shelves");
// An upload has no scene: its name and tags say what it shows, without version, weather or time words.
writeFileSync(join(bgDir, "mountain_lake.png"), png);
writeFileSync(
  join(bgDir, "meta.json"),
  JSON.stringify({ "mountain_lake.png": { tags: ["alpine", "time version", "night", "snowy peaks"] } }),
);
assert.equal(await chatBackgroundPlaceWords("mountain_lake.png"), "mountain lake, alpine");
assert.equal(await chatBackgroundPlaceWords("IMG_2024.png"), "", "a name that is only a number says nothing");

// A version that came back looking like its original is caught (Codex returned a clear day as "storm").
{
  const sharp = createRequire(new URL("../../../packages/server/package.json", import.meta.url))("sharp");
  const plain = await sharp({ create: { width: 32, height: 32, channels: 3, background: "#4a7ab0" } })
    .png()
    .toBuffer();
  const tinted = await sharp({ create: { width: 32, height: 32, channels: 3, background: "#4c7cb3" } })
    .png()
    .toBuffer();
  const night = await sharp({ create: { width: 32, height: 32, channels: 3, background: "#101830" } })
    .png()
    .toBuffer();
  assert.ok((await pictureDifference(plain, tinted))! < 0.06, "a slight tint is no version");
  assert.ok((await pictureDifference(plain, night))! > 0.2, "night is");
}

// ── Renaming or deleting a plain picture takes its versions along (QC: they lost their picture and chats broke) ──
writeFileSync(join(bgDir, "lake.png"), png);
writeFileSync(join(bgDir, "lake--wx-rain.png"), png);
writeFileSync(join(bgDir, "lake--wx-snow--tod-night.png"), png);
writeFileSync(
  join(bgDir, "scenes.json"),
  JSON.stringify({
    "lake.png": { prompt: "a still lake", weather: "" },
    "lake--wx-rain.png": { prompt: "a still lake", weather: "rain" },
  }),
);
renameSync(join(bgDir, "lake.png"), join(bgDir, "tarn.png"));
assert.deepEqual((await renameChatBackgroundVersionsOf("lake.png", "tarn.png")).sort(), [
  ["lake--wx-rain.png", "tarn--wx-rain.png"],
  ["lake--wx-snow--tod-night.png", "tarn--wx-snow--tod-night.png"],
]);
assert.equal(await chatBackgroundPlainPicture("tarn--wx-snow--tod-night.png"), "tarn.png");
assert.equal(await existingChatBackgroundVersion("tarn.png", "rain", ""), "tarn--wx-rain.png");
const renamedScenes = JSON.parse(readFileSync(join(bgDir, "scenes.json"), "utf-8"));
assert.equal(renamedScenes["tarn.png"].prompt, "a still lake");
assert.equal(renamedScenes["tarn--wx-rain.png"].weather, "rain");
assert.equal(renamedScenes["lake.png"], undefined);
assert.deepEqual((await removeChatBackgroundVersionsOf("tarn", "tarn.png")).sort(), [
  "tarn--wx-rain.png",
  "tarn--wx-snow--tod-night.png",
]);
assert.equal(existsSync(join(bgDir, "tarn--wx-rain.png")), false);
assert.equal(JSON.parse(readFileSync(join(bgDir, "scenes.json"), "utf-8"))["tarn.png"], undefined);

// A background stored as its address still counts as a library picture for versions (QC panel 4 #8).
assert.equal(normalizeChatBackgroundName("/api/backgrounds/file/My%20Inn.png?w=320"), "My Inn.png");
assert.equal(normalizeChatBackgroundName(" inn.png "), "inn.png");
assert.equal(normalizeChatBackgroundName("gameAsset:backgrounds/x.png"), "gameAsset:backgrounds/x.png");
assert.equal(normalizeChatBackgroundName("   "), null);
assert.equal(normalizeChatBackgroundName(null), null);

console.log("background weather versions: ok");
