// Guards the avatar and wardrobe outfit "Generate with AI" lead prompts.
//
// The avatar path has no prompt-writing LLM: its lead goes straight to the image prompt compiler. With a Danbooru or
// tags profile a prose sentence became a clause inside a tag prompt, which NovelAI and Illustrious-style checkpoints
// treat as noise, so the built-in lead follows the prompt grammar. Since #10752 both leads are Prompt Overrides: the
// built-in text and the compiled prompt are unchanged per grammar, a saved template reaches the prompt as written on
// every grammar (the compiler no longer distills it), and the dialog's appearance goes only where the template puts
// ${appearance}.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compileImagePrompt, DEFAULT_IMAGE_STYLE_PROFILES } from "../../../packages/shared/src/index.js";
import {
  CHARACTERS_AVATAR_PORTRAIT,
  CHARACTERS_OUTFIT_PICTURE,
} from "../../../packages/server/src/services/prompt-overrides/index.js";

const subjectTags = "solo, upper body, looking at viewer, centered composition";
const avatarLead = (name: string, profileSubjectTags: string, promptMode: string) =>
  CHARACTERS_AVATAR_PORTRAIT.defaultBuilder({ name, profileSubjectTags, promptMode });
const outfitLead = (name: string, promptMode: string) =>
  CHARACTERS_OUTFIT_PICTURE.defaultBuilder({ name, profileSubjectTags: subjectTags, promptMode });

// The built-in text, byte for byte as it was before the leads became overrides (captured from the old builders).
const AVATAR_SENTENCE = "Create a polished character avatar portrait for Mira.";
const AVATAR_SENTENCE_FULL =
  "Create a polished character avatar portrait for Mira. Composition: centered face-and-shoulders portrait, readable expression, clear silhouette, suitable as a chat avatar.";
const AVATAR_TAGS = "solo, portrait, upper body, looking at viewer, centered composition";
const OUTFIT_SENTENCE =
  "Create a polished full-body character illustration of Mira. Composition: the whole figure in view from head to feet, standing, clear silhouette, plain background, so the outfit reads completely.";
const OUTFIT_TAGS = "solo, full body, standing, looking at viewer, simple background";
for (const promptMode of ["natural", "hybrid"]) {
  assert.equal(avatarLead("Mira", subjectTags, promptMode), AVATAR_SENTENCE, `${promptMode} avatar, subject tags`);
  assert.equal(avatarLead("Mira", "", promptMode), AVATAR_SENTENCE_FULL, `${promptMode} avatar, no subject tags`);
  assert.equal(outfitLead("Mira", promptMode), OUTFIT_SENTENCE, `${promptMode} outfit`);
}
for (const promptMode of ["tagged", "danbooru"]) {
  // The subject tags carry the composition, so no lead; without them, the composition as tags, never the name.
  assert.equal(avatarLead("Mira", subjectTags, promptMode), "", `${promptMode} avatar, subject tags`);
  assert.equal(avatarLead("Mira", "", promptMode), AVATAR_TAGS, `${promptMode} avatar, no subject tags`);
  assert.equal(outfitLead("Mira", promptMode), OUTFIT_TAGS, `${promptMode} outfit`);
}
assert.equal(
  avatarLead("   ", subjectTags, "natural"),
  "Create a polished character avatar portrait for Character.",
  "blank names fall back to the generic label",
);
// Any name is written into the sentence, never into the tags.
assert.equal(
  avatarLead("Delaney Rhodes", subjectTags, "natural"),
  "Create a polished character avatar portrait for Delaney Rhodes.",
);
assert.match(outfitLead("Lyra", "natural"), /full-body .* of Lyra\..*head to feet/u);
for (const promptMode of ["tagged", "danbooru"]) {
  assert.doesNotMatch(avatarLead("Delaney Rhodes", "", promptMode), /Delaney/, `${promptMode}: the name is not a tag`);
  assert.doesNotMatch(outfitLead("Lyra", promptMode), /Lyra/, `${promptMode}: the name is not a tag`);
}

// A saved template keeps its wording and separators on every grammar; only a profile tag it repeats is taken out.
const compileSaved = (profileId: string, prompt: string) => {
  const profile = DEFAULT_IMAGE_STYLE_PROFILES.find((entry) => entry.id === profileId)!;
  return compileImagePrompt({
    kind: "avatar",
    prompt,
    preserveSourcePrompt: true,
    styleProfiles: { defaultProfileId: profile.id, profiles: [profile] },
  }).prompt;
};
for (const profileId of ["off", "auto", "anime", "danbooru", "realistic"]) {
  for (const saved of ["Mira; red scarf", "Avoid red hat, blue coat", "Mira\non a plain white background"]) {
    const sent = compileSaved(profileId, saved);
    assert.ok(
      sent.replace(/\s+/g, " ").includes(saved.replace(/\s+/g, " ")),
      `${profileId}: "${saved}" is sent as written: ${sent}`,
    );
  }
}
for (const profileId of ["anime", "danbooru"]) {
  const sent = compileSaved(profileId, "Mira on a plain white background, upper body");
  assert.ok(sent.includes("Mira on a plain white background"), sent);
  assert.equal(sent.match(/upper body/g)?.length, 1, `${profileId}: a profile tag is not sent twice: ${sent}`);
}
// The settings editor starts from the default rendered with the example context, then swaps each example value back to
// its variable: the full prose sentence, then ${appearance}.
const exampleAppearance = "auburn braid, green coat, freckles";
assert.equal(
  CHARACTERS_AVATAR_PORTRAIT.defaultBuilder(CHARACTERS_AVATAR_PORTRAIT.exampleContext),
  `${AVATAR_SENTENCE_FULL} ${exampleAppearance}`,
);
assert.equal(
  CHARACTERS_OUTFIT_PICTURE.defaultBuilder(CHARACTERS_OUTFIT_PICTURE.exampleContext),
  `${OUTFIT_SENTENCE} ${exampleAppearance}`,
);
for (const def of [CHARACTERS_AVATAR_PORTRAIT, CHARACTERS_OUTFIT_PICTURE]) {
  assert.deepEqual(
    def.variables.map((variable) => [variable.name, variable.example]),
    [
      ["name", "Mira"],
      ["appearance", exampleAppearance],
    ],
    `${def.key}: the editor shows \${name} and \${appearance}`,
  );
}
// Tag grammars join the appearance as one more tag; with nothing before it, the appearance stands alone.
const withLook = (promptMode: string, profileSubjectTags: string) =>
  CHARACTERS_AVATAR_PORTRAIT.defaultBuilder({ name: "Mira", appearance: "red scarf", promptMode, profileSubjectTags });
assert.equal(withLook("danbooru", ""), `${AVATAR_TAGS}, red scarf`);
assert.equal(withLook("tagged", subjectTags), "red scarf");

// #6074: LoRA syntax in either style field must leave the character appearance intact.
const appearance = "silver-furred fox-woman, braided crown, persimmon kimono, embroidered moonflowers";
for (const promptMode of ["natural", "hybrid", "tagged", "danbooru"] as const) {
  const profile = {
    ...DEFAULT_IMAGE_STYLE_PROFILES[0]!,
    promptMode,
    positiveTags: "<lora:portrait-style:0.8>, detailed face",
    negativeTags: "<lora:negative-style:1.2>, blurry",
    subjectTags: { avatar: subjectTags },
  };
  const compiled = compileImagePrompt({
    kind: "avatar",
    prompt: avatarLead("Lyra", subjectTags, promptMode),
    userPositive: appearance,
    styleProfiles: { defaultProfileId: profile.id, profiles: [profile] },
  });
  assert.ok(compiled.prompt.includes(appearance), `${promptMode} must preserve the complete appearance`);
  assert.ok(compiled.prompt.includes("<lora:portrait-style:0.8>"));
  assert.ok(compiled.negativePrompt.includes("<lora:negative-style:1.2>"));
}

// #10462: a wardrobe item's picture shows the whole figure; with the profile's avatar subject tags left out, nothing
// crops it back to the upper body.
for (const promptMode of ["natural", "danbooru"] as const) {
  const profile = { ...DEFAULT_IMAGE_STYLE_PROFILES[0]!, promptMode, subjectTags: { avatar: subjectTags } };
  const compiled = compileImagePrompt({
    kind: "avatar",
    prompt: outfitLead("Lyra", promptMode),
    userPositive: appearance,
    styleProfiles: { defaultProfileId: profile.id, profiles: [profile] },
    omitProfileSubjectTags: true,
  });
  assert.doesNotMatch(
    compiled.prompt,
    /upper body/u,
    `${promptMode}: the outfit picture is not cropped to the upper body`,
  );
  assert.ok(compiled.prompt.includes(appearance), `${promptMode}: the outfit picture keeps the appearance`);
}

// #10752: a saved lead (preserveSourcePrompt) keeps its wording and stays positive: a name that starts with "No" is
// not read as an exclusion, an instruction such as "Draw a portrait of" is not trimmed, and "tags:" is not a label.
for (const profile of DEFAULT_IMAGE_STYLE_PROFILES.filter((entry) =>
  ["auto", "anime", "danbooru", "realistic", "off"].includes(entry.id),
)) {
  for (const lead of [
    "No Face on a plain white background",
    "Draw a portrait of Mira",
    "Draw Mira wearing dog tags: engraved silver metal",
  ]) {
    const compiled = compileImagePrompt({
      kind: "avatar",
      prompt: lead,
      preserveSourcePrompt: true,
      userPositive: appearance,
      styleProfiles: { defaultProfileId: profile.id, profiles: DEFAULT_IMAGE_STYLE_PROFILES },
      styleProfileId: profile.id,
    });
    assert.ok(compiled.prompt.includes(lead), `${profile.id}: "${lead}" is sent as written: ${compiled.prompt}`);
    assert.ok(!compiled.negativePrompt.includes("plain white"), `${profile.id}: nothing moves to the negatives`);
  }
}

// #10752: through the routes, a saved override replaces the lead, a blank one sends none, and a paused one or a reset
// brings the built-in text back. Keys that are not marked allowEmpty still refuse a blank template.
const fixtureDir = mkdtempSync(join(tmpdir(), "marinara-avatar-lead-overrides-"));
const previous = {
  DATA_DIR: process.env.DATA_DIR,
  FILE_STORAGE_DIR: process.env.FILE_STORAGE_DIR,
  MARINARA_ENV_FILE: process.env.MARINARA_ENV_FILE,
};
process.env.DATA_DIR = fixtureDir;
process.env.FILE_STORAGE_DIR = join(fixtureDir, "storage");
process.env.MARINARA_ENV_FILE = join(fixtureDir, ".env");
writeFileSync(process.env.MARINARA_ENV_FILE, "", "utf8");
let closeApp: (() => Promise<void>) | null = null;
let closeDb: (() => Promise<void>) | null = null;
try {
  const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
  const Fastify = requireServer("fastify") as typeof import("fastify").default;
  const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
  const { charactersRoutes } = await import("../../../packages/server/src/routes/characters.routes.js");
  const { connectionsRoutes } = await import("../../../packages/server/src/routes/connections.routes.js");
  const { promptOverridesRoutes } = await import("../../../packages/server/src/routes/prompt-overrides.routes.js");
  const { createConnectionsStorage } =
    await import("../../../packages/server/src/services/storage/connections.storage.js");
  const db = await getDB();
  closeDb = closeDB;
  const app = Fastify();
  app.decorate("db", db);
  await app.register(charactersRoutes, { prefix: "/api/characters" });
  await app.register(connectionsRoutes, { prefix: "/api/connections" });
  await app.register(promptOverridesRoutes, { prefix: "/api/prompt-overrides" });
  closeApp = () => app.close();

  const connection = await createConnectionsStorage(db).create({
    name: "Lead override fixture",
    provider: "image_generation",
    baseUrl: "http://127.0.0.1:9/v1",
    model: "dall-e-3",
    imageService: "openai",
    imageGenerationSource: "openai",
    apiKey: "fixture",
  });
  assert.ok(connection?.id);

  // A Natural language profile sends the built-in lead whole; Hybrid ("auto") and tag profiles distill it.
  const previewPrompt = async (purpose: "avatar" | "outfit" | "character-sheet", styleProfileId = "realistic") => {
    const response = await app.inject({
      method: "POST",
      url: "/api/characters/avatar-generation/preview",
      payload: {
        connectionId: connection.id,
        name: "Mira",
        appearance: "auburn braid, green coat",
        purpose,
        styleProfileId,
      },
    });
    assert.equal(response.statusCode, 200, response.body);
    return response.json().items[0].prompt as string;
  };
  const save = async (key: string, template: string, enabled = true) =>
    app.inject({ method: "PUT", url: `/api/prompt-overrides/${key}`, payload: { template, enabled } });

  const list = (await app.inject({ method: "GET", url: "/api/prompt-overrides" })).json() as Array<{
    key: string;
    allowEmpty: boolean;
  }>;
  // A blank avatar or outfit template would send an empty prompt, so only the full-body framing may be blank.
  assert.equal(list.find((entry) => entry.key === "characters.avatarPortrait")?.allowEmpty, false);
  assert.equal(list.find((entry) => entry.key === "characters.outfitPicture")?.allowEmpty, false);
  assert.equal(list.find((entry) => entry.key === "sprites.fullBodyFraming")?.allowEmpty, true);
  assert.equal(list.find((entry) => entry.key === "characters.referenceSheet")?.allowEmpty, false);

  for (const [purpose, key, builtIn] of [
    ["avatar", "characters.avatarPortrait", "Create a polished character avatar portrait for Mira"],
    ["outfit", "characters.outfitPicture", "Create a polished full-body character illustration of Mira"],
  ] as const) {
    const before = await previewPrompt(purpose);
    assert.ok(before.includes(builtIn), `${purpose}: the built-in lead without an override: ${before}`);
    assert.ok(before.includes("auburn braid, green coat"));

    assert.equal((await save(key, "${name} on a plain white background")).statusCode, 200);
    const custom = await previewPrompt(purpose);
    assert.ok(custom.includes("Mira on a plain white background"), `${purpose}: the saved template is sent`);
    assert.ok(!custom.includes(builtIn), `${purpose}: the saved template replaces the built-in lead`);
    assert.ok(!custom.includes("auburn braid"), `${purpose}: without \${appearance}, no appearance: ${custom}`);

    // The appearance lands where the template puts it, once.
    assert.equal((await save(key, "${appearance}, ${name} on a plain white background")).statusCode, 200);
    const placed = await previewPrompt(purpose);
    assert.ok(placed.includes("auburn braid, green coat, Mira on a plain white background"), placed);
    assert.equal(placed.match(/auburn braid/g)?.length, 1, `${purpose}: the appearance is sent once`);

    for (const blank of ["", "  \n "]) {
      const refusedBlank = await save(key, blank);
      assert.equal(refusedBlank.statusCode, 400, `${purpose}: a blank template is refused`);
    }

    assert.equal((await save(key, "${name} on a plain white background", false)).statusCode, 200);
    assert.ok((await previewPrompt(purpose)).includes(builtIn), `${purpose}: a paused template uses the built-in`);
    // Reset an active template, not only a paused one.
    assert.equal((await save(key, "${name} on a plain white background")).statusCode, 200);
    assert.ok((await previewPrompt(purpose)).includes("Mira on a plain white background"));
    const reset = await app.inject({ method: "DELETE", url: `/api/prompt-overrides/${key}` });
    assert.equal(reset.statusCode, 204, `${purpose}: reset succeeds`);
    assert.equal(await previewPrompt(purpose), before, `${purpose}: reset brings back the exact built-in prompt`);
  }

  // A saved lead reaches the prompt on every grammar. Before, Hybrid and tag profiles distilled it down to the visual
  // phrases the compiler knows, so "Mira on a plain white background" vanished on the default Auto profile. With no
  // override, every profile's prompt stays exactly what it was.
  for (const styleProfileId of ["auto", "anime", "danbooru", "realistic", "off"]) {
    for (const [purpose, key] of [
      ["avatar", "characters.avatarPortrait"],
      ["outfit", "characters.outfitPicture"],
    ] as const) {
      const label = `${styleProfileId} ${purpose}`;
      const before = await previewPrompt(purpose, styleProfileId);
      assert.equal((await save(key, "${name} on a plain white background, 1girl, ${appearance}")).statusCode, 200);
      const custom = await previewPrompt(purpose, styleProfileId);
      assert.ok(custom.includes("Mira on a plain white background"), `${label}: the saved lead is sent: ${custom}`);
      assert.ok(custom.includes("1girl"), `${label}: a tag in the saved lead is sent: ${custom}`);
      assert.ok(custom.includes("auburn braid, green coat"), `${label}: the appearance is placed`);
      assert.equal(custom.match(/auburn braid/g)?.length, 1, `${label}: the appearance is sent once: ${custom}`);
      const tagProfileAvatar = purpose === "avatar" && (styleProfileId === "anime" || styleProfileId === "danbooru");
      if (tagProfileAvatar) {
        // The profile's own avatar tags still come along, once each, even when the saved lead repeats one.
        assert.equal(custom.match(/centered composition/g)?.length, 1, `${label}: profile subject tags are added`);
        assert.equal((await save(key, "${name} on a plain white background, upper body")).statusCode, 200);
        const repeated = await previewPrompt(purpose, styleProfileId);
        assert.ok(repeated.includes("Mira on a plain white background"), `${label}: the lead with a profile tag`);
        assert.equal(
          repeated.match(/upper body/g)?.length,
          1,
          `${label}: a profile tag is not sent twice: ${repeated}`,
        );
      }
      await app.inject({ method: "DELETE", url: `/api/prompt-overrides/${key}` });
      assert.equal(await previewPrompt(purpose, styleProfileId), before, `${label}: no override, the same prompt`);
    }
  }

  // The character sheet sends its saved template too, and a reset brings the built-in prompt back.
  const sheetBefore = await previewPrompt("character-sheet");
  assert.equal(
    (await save("characters.referenceSheet", "${name} sheet, ${appearance}, plain backdrop")).statusCode,
    200,
  );
  const sheet = await previewPrompt("character-sheet");
  assert.ok(
    sheet.includes("Mira sheet, auburn braid, green coat, plain backdrop"),
    `the saved sheet template: ${sheet}`,
  );
  const sheetReset = await app.inject({ method: "DELETE", url: "/api/prompt-overrides/characters.referenceSheet" });
  assert.equal(sheetReset.statusCode, 204);
  assert.equal(await previewPrompt("character-sheet"), sheetBefore, "reset brings back the built-in sheet prompt");

  // #11975: a picture drawn from the card's character sheet needs no appearance, and the name never stands in for it.
  const gptImage = await createConnectionsStorage(db).create({
    name: "Takes pictures",
    provider: "image_generation",
    baseUrl: "http://127.0.0.1:9/v1",
    model: "gpt-image-1",
    imageService: "openai",
    imageGenerationSource: "openai",
    apiKey: "fixture",
  });
  const novelAi = await createConnectionsStorage(db).create({
    name: "NovelAI",
    provider: "image_generation",
    baseUrl: "https://image.novelai.net",
    model: "nai-diffusion-5-full",
    imageService: "novelai",
    imageGenerationSource: "novelai",
    apiKey: "fixture",
  });
  const clipsFromText = await createConnectionsStorage(db).create({
    name: "Clips from text",
    provider: "video_generation",
    baseUrl: "http://127.0.0.1:9",
    model: "",
    videoService: "comfyui",
    videoGenerationSource: "comfyui",
    comfyuiWorkflow: JSON.stringify({ 1: { class_type: "Text", inputs: { text: "%prompt%" } } }),
    apiKey: "",
  });
  assert.ok(gptImage && novelAi && clipsFromText);
  // The picture windows read from the connection list which connections would see the sheet.
  const listed = (await app.inject({ method: "GET", url: "/api/connections" })).json() as Array<
    Record<string, unknown>
  >;
  const takesPictures = (id: string) => listed.find((entry) => entry.id === id)?.takesReferencePictures;
  assert.deepEqual([gptImage.id, novelAi.id, connection.id, clipsFromText.id].map(takesPictures), [
    true,
    true,
    false,
    false,
  ]);
  // One that names another connection for them says which one draws (#12129), unless that one can't.
  const readBack = async (id: string) => {
    const rows = (await app.inject({ method: "GET", url: "/api/connections" })).json() as Array<
      Record<string, unknown>
    >;
    const row = rows.find((entry) => entry.id === id);
    return [row?.takesReferencePictures, row?.takesReferencePicturesItself, row?.referencePicturesDrawnBy];
  };
  for (const [target, expected] of [
    [` ${gptImage.id} `, [true, false, gptImage.id]],
    [clipsFromText.id, [false, false, null]],
    ["gone", [false, false, null]],
    [null, [false, false, null]],
  ] as const) {
    const saved = await app.inject({
      method: "PATCH",
      url: `/api/connections/${connection.id}`,
      payload: { imageReferenceConnectionId: target },
    });
    assert.equal(saved.statusCode, 200, saved.body);
    assert.deepEqual(await readBack(connection.id), expected, `names ${target}`);
  }
  const fromSheet = (connectionId: string, purpose: string, extra: Record<string, unknown> = {}) =>
    app.inject({
      method: "POST",
      url: "/api/characters/avatar-generation/preview",
      payload: {
        connectionId,
        name: "Mira",
        appearance: " ",
        purpose,
        styleProfileId: "realistic",
        characterSheetReference: true,
        ...(purpose === "sticker-sheet" || purpose === "emoji-sheet" ? { stickers: ["happy", "sad"] } : {}),
        ...extra,
      },
    });
  for (const purpose of ["avatar", "outfit", "sticker-sheet", "emoji-sheet"]) {
    const withoutSheet = await fromSheet(gptImage.id, purpose, { characterSheetReference: undefined });
    assert.equal(withoutSheet.statusCode, 400, `${purpose}: without the sheet the appearance is required`);
    const pointed = await fromSheet(gptImage.id, purpose);
    assert.equal(pointed.statusCode, 200, `${purpose}: ${pointed.body}`);
    assert.match(pointed.json().items[0].prompt, /the character in the reference picture/u, purpose);
    const bare = await fromSheet(novelAi.id, purpose);
    assert.equal(bare.statusCode, 200, `${purpose}: ${bare.body}`);
    assert.doesNotMatch(
      bare.json().items[0].prompt,
      /reference picture|appearance: ?\.|,\s*,/iu,
      `${purpose}: NovelAI gets no words about the reference, and no hole where the appearance was`,
    );
    const unseen = await fromSheet(connection.id, purpose);
    assert.equal(unseen.statusCode, 400, `${purpose}: DALL-E 3 never sees the sheet`);
    assert.match(unseen.json().error, /can't take reference pictures/u);
    for (const [referenceImages, reason] of [
      [undefined, /appearance description is required/u],
      [["not a picture?"], /sheet couldn't be read/u],
    ] as const) {
      const drawn = await app.inject({
        method: "POST",
        url: "/api/characters/avatar-generation",
        payload: {
          connectionId: gptImage.id,
          name: "Mira",
          purpose,
          characterSheetReference: true,
          stickers: ["happy"],
          referenceImages,
        },
      });
      assert.equal(drawn.statusCode, 400, `${purpose}: the sheet itself has to come along: ${drawn.body}`);
      assert.match(drawn.body, reason);
    }
  }
  for (const purpose of ["character-sheet", "background", "cover"]) {
    const other = await fromSheet(gptImage.id, purpose);
    assert.equal(other.statusCode, 400, `${purpose}: isn't drawn from the sheet`);
  }

  const refused = await save("characters.referenceSheet", "   ");
  assert.equal(refused.statusCode, 400, "keys without allowEmpty still refuse a blank template");
  assert.match(refused.json().error, /must not be empty/);
} finally {
  await closeApp?.();
  await closeDb?.();
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key as keyof typeof previous];
    else process.env[key as keyof typeof previous] = value;
  }
  rmSync(fixtureDir, { recursive: true, force: true });
}

console.log("Avatar lead prompt regression passed.");
