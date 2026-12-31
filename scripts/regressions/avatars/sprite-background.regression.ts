import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import {
  applySpriteBackgroundInstruction,
  removeUniformSpriteBackgroundPng,
  spriteBackgroundContract,
  selectSpriteChromaMatte,
  SPRITE_CLEANUP_REVISION,
} from "../../../packages/server/src/services/image/sprite-background.service.js";
import {
  buildFullBodyReferenceContract,
  resolveSpriteNativeTransparency,
  resolveSpriteSheetCanvas,
  resolveSpriteTransparencyTags,
  spriteBackgroundNegatives,
} from "../../../packages/server/src/services/sprites/sprite-prompts.js";
import { spritesRoutes } from "../../../packages/server/src/routes/sprites.routes.js";
import type { ImageGenerationDefaultsProfile } from "../../../packages/shared/src/types/image-generation-defaults.js";

// Resolve the optional native dependency from the server package where it is
// declared instead of from this root-level regression script.
const requireFromServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const sharp = requireFromServer("sharp");

assert.equal(selectSpriteChromaMatte("black hair, red coat").id, "green");
assert.equal(selectSpriteChromaMatte("long green hair, emerald dress").id, "magenta");
assert.equal(selectSpriteChromaMatte("green hair, magenta coat").id, "cyan");

const prompt = applySpriteBackgroundInstruction("portrait on a solid white background", {
  matte: selectSpriteChromaMatte("green hair"),
  nativeTransparentPng: true,
  removeBackground: true,
});
assert.match(prompt, /transparent PNG/iu);
assert.match(prompt, /chroma magenta #FF00FF/iu);
assert.doesNotMatch(prompt, /pure white #ffffff/iu);
assert.equal(prompt.match(/transparent PNG format/giu)?.length, 1);

const chromaOnlyPrompt = applySpriteBackgroundInstruction("full-body character on a solid white background", {
  matte: selectSpriteChromaMatte("black hair, red coat"),
  nativeTransparentPng: false,
  removeBackground: true,
});
assert.match(chromaOnlyPrompt, /chroma green #00FF00/iu);
assert.match(chromaOnlyPrompt, /no painted transparency checkerboard/iu);
// Each excluded backdrop carries its own "no", so a compiler that moves "no" items to the negatives moves them all.
assert.match(
  chromaOnlyPrompt,
  /no white background, no off-white background, no gray background, no checkerboard pattern/iu,
);
assert.doesNotMatch(chromaOnlyPrompt, /solid white background/iu);
// NovelAI is asked with its transparency tags and no flat-colour fallback: a tag model paints "green background".
const novelAiOptions = {
  matte: selectSpriteChromaMatte("black hair"),
  nativeTransparentPng: true,
  removeBackground: true,
};
const novelAiPrompt = applySpriteBackgroundInstruction("portrait on a solid white background", {
  ...novelAiOptions,
  transparencyTags: true,
});
assert.equal(novelAiPrompt, "portrait on a transparent background, alpha transparency, no background");
assert.doesNotMatch(novelAiPrompt, /green|#00FF00|transparent PNG/iu);
assert.equal(spriteBackgroundContract({ ...novelAiOptions, transparencyTags: true }), "");
assert.match(spriteBackgroundContract(novelAiOptions), /MANDATORY BACKGROUND CONTRACT/u);
const novelAi = (model: string, baseUrl = "https://image.novelai.net") => ({
  model,
  baseUrl,
  imageGenerationSource: "novelai",
  imageService: "novelai",
});
assert.equal(resolveSpriteNativeTransparency(novelAi("nai-diffusion-5-full"), true), true);
assert.equal(resolveSpriteNativeTransparency(novelAi("nai-diffusion-5-curated"), true), true);
assert.equal(resolveSpriteNativeTransparency(novelAi("nai-diffusion-4-5-full"), true), false, "V4.5 draws no alpha");
assert.equal(
  resolveSpriteNativeTransparency(novelAi("nai-diffusion-5-full", "https://proxy.example.com/v1"), true),
  false,
  "a proxy is not NovelAI's own service",
);
assert.equal(resolveSpriteTransparencyTags(novelAi("nai-diffusion-5-full")), true);
assert.equal(resolveSpriteTransparencyTags({ model: "gpt-image-1", baseUrl: "https://api.openai.com/v1" }), false);
// Tags only where they reach NovelAI V5 on its own host: a proxy or V4.5 set to Supported keeps the sentence,
// its colour fallback and the matte contract.
assert.equal(
  resolveSpriteTransparencyTags(novelAi("nai-diffusion-5-full", "https://proxy.example.com/v1")),
  false,
  "a proxy can't read the tags",
);
assert.equal(resolveSpriteTransparencyTags(novelAi("nai-diffusion-4-5-full")), false, "V4.5 ignores the tags");
assert.equal(resolveSpriteTransparencyTags(novelAi("nai-diffusion-5-full", "https://api.novelai.net")), true);
// Tagged requests keep every background negative except the transparency terms that would cancel the tags.
const taggedNegatives = spriteBackgroundNegatives({ nativeTransparentPng: true, transparencyTags: true });
for (const term of ["scenery", "floor line", "visible grid lines", "panel borders", "white background"]) {
  assert.ok(taggedNegatives.includes(term), term);
}
assert.doesNotMatch(taggedNegatives, /transparen/iu);
assert.match(
  spriteBackgroundNegatives({ nativeTransparentPng: true, transparencyTags: false }),
  /fake transparency, transparency grid/u,
);

// A Model is asked for a see-through sprite only when it draws one: its Transparent backgrounds setting, else
// the models known to (Automatic). Any other Model gets the flat chroma colour, never "transparent PNG".
const openAI = (model: string) => ({ model, baseUrl: "https://api.openai.com/v1" });
assert.equal(resolveSpriteNativeTransparency(openAI("gpt-image-2"), true), false);
assert.equal(resolveSpriteNativeTransparency(openAI("gpt-image-2-preview"), true), false);
assert.equal(resolveSpriteNativeTransparency(openAI("gpt-image-1.5"), true), true);
assert.equal(resolveSpriteNativeTransparency(openAI("gpt-image-1.5"), false), false);
assert.equal(resolveSpriteNativeTransparency(openAI("gpt-image-2"), false), false);
assert.equal(
  resolveSpriteNativeTransparency({ model: "openai/gpt-image-1", baseUrl: "https://openrouter.ai/api/v1" }, true),
  true,
);
assert.equal(
  resolveSpriteNativeTransparency({ model: "gpt-image-1.5", baseUrl: "https://toapis.com/v1" }, true),
  false,
  "ToAPIs refuses see-through requests",
);
const comfy = { model: "sdxl", baseUrl: "http://127.0.0.1:8188", imageService: "comfyui" };
assert.equal(resolveSpriteNativeTransparency(comfy, true), false, "Automatic: an unknown model draws a flat colour");
assert.equal(resolveSpriteNativeTransparency({ ...comfy, imageTransparency: "supported" }, true), true);
assert.equal(
  resolveSpriteNativeTransparency({ ...openAI("gpt-image-1.5"), imageTransparency: "unsupported" }, true),
  false,
);
assert.equal(resolveSpriteNativeTransparency(null, true), false);

assert.deepEqual(resolveSpriteSheetCanvas({ cols: 1, rows: 1, spriteType: "full-body", model: "gpt-image-2" }), {
  sheetWidth: 1024,
  sheetHeight: 1536,
  cellWidth: 1024,
  cellHeight: 1536,
});
assert.deepEqual(resolveSpriteSheetCanvas({ cols: 1, rows: 1, spriteType: "full-body", model: "sdxl" }), {
  sheetWidth: 1024,
  sheetHeight: 1536,
  cellWidth: 1024,
  cellHeight: 1536,
});

const fullBodyReferenceContract = buildFullBodyReferenceContract([
  { kind: "neutral-full-body" },
  { kind: "expression", expression: "happy" },
  { kind: "identity" },
]);
assert.match(fullBodyReferenceContract, /Reference image 1 is the user-approved neutral full-body design/iu);
assert.match(fullBodyReferenceContract, /Preserve its exact clothing, footwear, accessories/iu);
assert.match(fullBodyReferenceContract, /Reference image 2 is the saved portrait for the "happy" expression/iu);
assert.match(fullBodyReferenceContract, /Match its face, gaze, mouth, eyebrows, and emotional intensity/iu);
assert.match(fullBodyReferenceContract, /Reference image 3 is an additional identity reference/iu);
assert.match(fullBodyReferenceContract, /one uninterrupted head-to-toe sprite/iu);

function solidImage(width: number, height: number, color: [number, number, number, number]) {
  return Buffer.alloc(width * height * 4).fill(Buffer.from(color));
}

function setPixel(pixels: Buffer, width: number, xPos: number, yPos: number, color: [number, number, number, number]) {
  const offset = (yPos * width + xPos) * 4;
  pixels.set(color, offset);
}

async function encodeRaw(pixels: Buffer, width: number, height: number): Promise<Buffer> {
  return sharp(pixels, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
}

async function decodeRaw(input: Buffer) {
  return sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

function pixelAt(data: Buffer, width: number, xPos: number, yPos: number) {
  const offset = (yPos * width + xPos) * 4;
  return {
    red: data[offset] ?? 0,
    green: data[offset + 1] ?? 0,
    blue: data[offset + 2] ?? 0,
    alpha: data[offset + 3] ?? 0,
  };
}

const width = 40;
const height = 40;
const chromaPixels = solidImage(width, height, [0, 255, 0, 255]);
for (let yPos = 10; yPos < 30; yPos++) {
  for (let xPos = 10; xPos < 30; xPos++) {
    const edge = xPos === 10 || xPos === 29 || yPos === 10 || yPos === 29;
    setPixel(chromaPixels, width, xPos, yPos, edge ? [128, 128, 0, 255] : [255, 0, 0, 255]);
  }
}
for (let yPos = 16; yPos < 24; yPos++) {
  for (let xPos = 16; xPos < 24; xPos++) setPixel(chromaPixels, width, xPos, yPos, [0, 255, 0, 255]);
}
setPixel(chromaPixels, width, 5, 5, [0, 80, 0, 255]);
setPixel(chromaPixels, width, 3, 3, [12, 80, 12, 255]);
// The wide halo leaves the left red edge without original key-matte neighbors within three pixels.
for (let yPos = 14; yPos < 27; yPos++) {
  for (let xPos = 2; xPos < 10; xPos++) setPixel(chromaPixels, width, xPos, yPos, [0, 72, 0, 255]);
}
setPixel(chromaPixels, width, 20, 9, [80, 160, 0, 255]);
const chromaCleanup = await removeUniformSpriteBackgroundPng(await encodeRaw(chromaPixels, width, height), 35);
assert.ok(chromaCleanup.confidence > 0.8, `expected a confident flat matte, received ${chromaCleanup.confidence}`);
const chromaOutput = await decodeRaw(chromaCleanup.buffer);
assert.ok(pixelAt(chromaOutput.data, width, 0, 0).alpha <= 4, "flat chroma corner should be transparent");
assert.ok(pixelAt(chromaOutput.data, width, 13, 13).alpha >= 250, "opaque subject should be preserved");
assert.ok(
  pixelAt(chromaOutput.data, width, 20, 20).alpha <= 4,
  "an enclosed chroma pocket between subject regions should be transparent",
);
const chromaEdge = pixelAt(chromaOutput.data, width, 10, 20);
assert.ok(
  chromaEdge.alpha > 40 && chromaEdge.alpha < 220,
  `soft subject edge should keep partial alpha, got ${chromaEdge.alpha}`,
);
assert.ok(chromaEdge.green < 80, `soft subject edge should be despilled, got green=${chromaEdge.green}`);
const chromaFringe = pixelAt(chromaOutput.data, width, 20, 9);
assert.ok(chromaFringe.alpha < 180, `mixed chroma fringe should lose matte opacity, got alpha=${chromaFringe.alpha}`);
assert.ok(
  chromaFringe.green - (chromaFringe.red + chromaFringe.blue) / 2 <= 2,
  `mixed chroma fringe should have no residual green dominance, got rgb=${chromaFringe.red},${chromaFringe.green},${chromaFringe.blue}`,
);
const isolatedChroma = pixelAt(chromaOutput.data, width, 5, 5);
assert.ok(
  isolatedChroma.alpha <= 4,
  `an isolated dark chroma pixel surrounded by backdrop should be transparent, got alpha=${isolatedChroma.alpha}`,
);
assert.ok(pixelAt(chromaOutput.data, width, 3, 3).alpha <= 4, "slight color noise must not leave a dark green speck");
const wideChromaHalo = pixelAt(chromaOutput.data, width, 8, 20);
assert.ok(
  wideChromaHalo.green - (wideChromaHalo.red + wideChromaHalo.blue) / 2 <= 2,
  `a wide dark chroma halo beyond the local edge band should have no green spill, got rgb=${wideChromaHalo.red},${wideChromaHalo.green},${wideChromaHalo.blue}`,
);
for (let pixelIndex = 0; pixelIndex < width * height; pixelIndex++) {
  const xPos = pixelIndex % width;
  const yPos = Math.floor(pixelIndex / width);
  const pixel = pixelAt(chromaOutput.data, width, xPos, yPos);
  if (pixel.alpha <= 4) continue;
  assert.ok(
    pixel.green - (pixel.red + pixel.blue) / 2 <= 2,
    `visible output pixel ${xPos},${yPos} retained green matte dominance: rgb=${pixel.red},${pixel.green},${pixel.blue}`,
  );
}

const legacyWhitePixels = solidImage(width, height, [255, 255, 255, 255]);
for (let yPos = 8; yPos < 32; yPos++) {
  for (let xPos = 8; xPos < 32; xPos++) setPixel(legacyWhitePixels, width, xPos, yPos, [40, 40, 40, 255]);
}
for (let yPos = 16; yPos < 24; yPos++) {
  for (let xPos = 16; xPos < 24; xPos++) setPixel(legacyWhitePixels, width, xPos, yPos, [255, 255, 255, 255]);
}
const legacyCleanup = await removeUniformSpriteBackgroundPng(await encodeRaw(legacyWhitePixels, width, height), 35);
const legacyOutput = await decodeRaw(legacyCleanup.buffer);
assert.ok(pixelAt(legacyOutput.data, width, 0, 0).alpha <= 4, "legacy white background should be removed");
assert.ok(pixelAt(legacyOutput.data, width, 20, 20).alpha >= 250, "enclosed white subject detail should remain");

const partiallyTransparentPixels = solidImage(width, height, [255, 255, 255, 255]);
for (let yPos = 8; yPos < 32; yPos++) {
  for (let xPos = 8; xPos < 32; xPos++) setPixel(partiallyTransparentPixels, width, xPos, yPos, [35, 35, 35, 255]);
}
for (let yPos = 17; yPos < 23; yPos++) {
  for (let xPos = 17; xPos < 23; xPos++) setPixel(partiallyTransparentPixels, width, xPos, yPos, [80, 80, 80, 128]);
}
const partiallyTransparentCleanup = await removeUniformSpriteBackgroundPng(
  await encodeRaw(partiallyTransparentPixels, width, height),
  35,
);
assert.equal(
  partiallyTransparentCleanup.alreadyTransparent,
  false,
  "small transparent subject details must not make an opaque backdrop look already clean",
);
const partiallyTransparentOutput = await decodeRaw(partiallyTransparentCleanup.buffer);
assert.ok(pixelAt(partiallyTransparentOutput.data, width, 0, 0).alpha <= 4);
assert.equal(pixelAt(partiallyTransparentOutput.data, width, 20, 20).alpha, 128);

const transparentPixels = solidImage(width, height, [0, 0, 0, 0]);
for (let yPos = 12; yPos < 28; yPos++) {
  for (let xPos = 12; xPos < 28; xPos++) setPixel(transparentPixels, width, xPos, yPos, [50, 80, 220, 255]);
}
const transparentCleanup = await removeUniformSpriteBackgroundPng(
  await encodeRaw(transparentPixels, width, height),
  35,
);
assert.equal(transparentCleanup.alreadyTransparent, true);
const transparentOutput = await decodeRaw(transparentCleanup.buffer);
assert.equal(pixelAt(transparentOutput.data, width, 0, 0).alpha, 0);
assert.equal(pixelAt(transparentOutput.data, width, 20, 20).blue, 220);

// Opaque costume ribbons are foreground even when green exceeds the average of red and blue.
const detailWidth = 96;
const detailHeight = 96;
const detailPixels = solidImage(detailWidth, detailHeight, [0, 255, 0, 255]);
for (let yPos = 12; yPos < 84; yPos++) {
  for (let xPos = 58; xPos < 80; xPos++) setPixel(detailPixels, detailWidth, xPos, yPos, [42, 48, 65, 255]);
}
const ribbonColors: Array<[number, number, number, number]> = [
  [120, 200, 230, 255],
  [220, 180, 80, 255],
  [80, 150, 220, 255],
  [224, 212, 160, 255],
];
for (const [row, color] of ribbonColors.entries()) {
  for (let xPos = 10; xPos < 59; xPos++) {
    const yPos = 18 + row * 17 + Math.floor((58 - xPos) / 7);
    setPixel(detailPixels, detailWidth, xPos, yPos, color);
    if (row % 2) setPixel(detailPixels, detailWidth, xPos, yPos + 1, color);
  }
}
setPixel(detailPixels, detailWidth, 66, 40, [120, 200, 230, 255]);
setPixel(detailPixels, detailWidth, 66, 50, [220, 180, 80, 255]);
setPixel(detailPixels, detailWidth, 66, 60, [40, 180, 175, 255]);
const detailCleanup = await removeUniformSpriteBackgroundPng(
  await encodeRaw(detailPixels, detailWidth, detailHeight),
  35,
);
const detailOutput = await decodeRaw(detailCleanup.buffer);
for (let yPos = 0; yPos < detailHeight; yPos++) {
  for (let xPos = 0; xPos < detailWidth; xPos++) {
    const original = pixelAt(detailPixels, detailWidth, xPos, yPos);
    const actual = pixelAt(detailOutput.data, detailWidth, xPos, yPos);
    if (original.red === 0 && original.green === 255 && original.blue === 0) {
      assert.ok(actual.alpha <= 4, `the matte around ribbons must be removed at ${xPos},${yPos}`);
    } else {
      assert.deepEqual(actual, original, `opaque ribbon/body color must remain intact at ${xPos},${yPos}`);
    }
  }
}

// Textured opaque gold stays intact beyond the three-pixel matte-neighbor band.
const textureWidth = 64;
const texturePixels = solidImage(textureWidth, textureWidth, [0, 255, 0, 255]);
for (let yPos = 8; yPos < 56; yPos++) {
  for (let xPos = 8; xPos < 56; xPos++) {
    const color: [number, number, number, number] = (xPos + yPos) % 2 ? [210, 172, 76, 255] : [220, 180, 80, 255];
    setPixel(texturePixels, textureWidth, xPos, yPos, color);
  }
}
const textureOutput = await decodeRaw(
  (await removeUniformSpriteBackgroundPng(await encodeRaw(texturePixels, textureWidth, textureWidth), 35)).buffer,
);
for (let yPos = 11; yPos < 53; yPos++) {
  for (let xPos = 11; xPos < 53; xPos++) {
    const matteDistance = Math.min(xPos - 7, 56 - xPos, yPos - 7, 56 - yPos);
    if (matteDistance > 16) continue;
    assert.deepEqual(
      pixelAt(textureOutput.data, textureWidth, xPos, yPos),
      pixelAt(texturePixels, textureWidth, xPos, yPos),
      `opaque textured gold ${matteDistance}px from the matte must retain RGBA at ${xPos},${yPos}`,
    );
  }
}

// A real four-pixel half-red/half-green band stays connected to the matte during cleanup.
const wideBlendPixels = solidImage(width, height, [0, 255, 0, 255]);
for (let yPos = 8; yPos < 32; yPos++) {
  for (let xPos = 8; xPos < 30; xPos++) {
    setPixel(wideBlendPixels, width, xPos, yPos, xPos < 12 ? [128, 127, 0, 255] : [255, 0, 0, 255]);
  }
}
const wideBlendOutput = await decodeRaw(
  (await removeUniformSpriteBackgroundPng(await encodeRaw(wideBlendPixels, width, height), 35)).buffer,
);
const wideBlendEdge = pixelAt(wideBlendOutput.data, width, 11, 20);
assert.ok(
  wideBlendEdge.alpha >= 120 && wideBlendEdge.alpha <= 136,
  `wide true blends must keep half coverage, got ${wideBlendEdge.alpha}`,
);
assert.deepEqual(
  { red: wideBlendEdge.red, green: wideBlendEdge.green, blue: wideBlendEdge.blue },
  { red: 255, green: 0, blue: 0 },
  "wide true blends must lose their green matte color",
);

// A nearby opaque shade is not necessarily a noisy mixture of another shade and the key color.
const shadePixels = solidImage(width, height, [0, 255, 0, 255]);
for (let yPos = 8; yPos < 32; yPos++) {
  for (let xPos = 10; xPos < 30; xPos++) setPixel(shadePixels, width, xPos, yPos, [130, 150, 250, 255]);
  setPixel(shadePixels, width, 9, yPos, [100, 150, 210, 255]);
}
// This pixel really is an 80% foreground / 20% green matte mixture and still needs decontamination.
setPixel(shadePixels, width, 8, 20, [104, 171, 200, 255]);
setPixel(shadePixels, width, 8, 22, [116, 171, 200, 255]);
const shadeCleanup = await removeUniformSpriteBackgroundPng(await encodeRaw(shadePixels, width, height), 35);
const shadeOutput = await decodeRaw(shadeCleanup.buffer);
assert.deepEqual(
  pixelAt(shadeOutput.data, width, 9, 20),
  pixelAt(shadePixels, width, 9, 20),
  "an opaque blue edge shade must not be recolored or faded to a neighboring shade",
);
const realBlueFringe = pixelAt(shadeOutput.data, width, 8, 20);
assert.ok(realBlueFringe.alpha >= 195 && realBlueFringe.alpha <= 215, "a true blue/green fringe keeps its coverage");
assert.deepEqual(
  { red: realBlueFringe.red, green: realBlueFringe.green, blue: realBlueFringe.blue },
  { red: 130, green: 150, blue: 250 },
  "a true blue/green fringe must still lose its green matte color",
);
const noisyBlueFringe = pixelAt(shadeOutput.data, width, 8, 22);
assert.ok(
  noisyBlueFringe.alpha >= 195 && noisyBlueFringe.alpha <= 215,
  "a slightly noisy true blue fringe keeps partial coverage",
);
assert.deepEqual(
  { red: noisyBlueFringe.red, green: noisyBlueFringe.green, blue: noisyBlueFringe.blue },
  { red: 130, green: 150, blue: 250 },
  "a slightly noisy true blue fringe must still lose its green matte color",
);

for (const [matte, subject] of [
  [
    [255, 0, 255],
    [0, 255, 0],
  ],
  [
    [0, 255, 255],
    [255, 0, 0],
  ],
]) {
  const pixels = solidImage(width, height, [...matte!, 255] as [number, number, number, number]);
  for (let yPos = 10; yPos < 30; yPos++) {
    for (let xPos = 10; xPos < 30; xPos++) {
      const edge = xPos === 10 || xPos === 29 || yPos === 10 || yPos === 29;
      const rgb = edge ? subject!.map((value, index) => Math.round((value + matte![index]!) / 2)) : subject!;
      setPixel(pixels, width, xPos, yPos, [...rgb, 255] as [number, number, number, number]);
    }
  }
  if (matte![0] === 255) setPixel(pixels, width, 10, 20, [132, 125, 128, 255]);
  const output = await decodeRaw(
    (await removeUniformSpriteBackgroundPng(await encodeRaw(pixels, width, height), 35)).buffer,
  );
  assert.ok(pixelAt(output.data, width, 0, 0).alpha <= 4, "other supported chroma mattes must still be removed");
  assert.deepEqual(pixelAt(output.data, width, 15, 15), pixelAt(pixels, width, 15, 15));
  const edge = pixelAt(output.data, width, 10, 20);
  assert.ok(edge.alpha >= 120 && edge.alpha <= 136, "other chroma mattes retain true half-coverage edges");
  assert.deepEqual([edge.red, edge.green, edge.blue], subject, "other chroma mattes still despill true edges");
}

// A subject can share the backdrop's dominant channels without being a blend of the backdrop and an edge.
for (const [matte, subject] of [
  [
    [0, 255, 255, 255],
    [42, 157, 152, 255],
  ],
  [
    [0, 255, 0, 255],
    [90, 155, 100, 255],
  ],
  [
    [255, 0, 255, 255],
    [149, 58, 150, 255],
  ],
] as const) {
  const pixels = solidImage(width, height, [...matte]);
  for (let y = 10; y < 30; y++) {
    for (let x = 10; x < 30; x++) setPixel(pixels, width, x, y, [...subject]);
  }
  // Contrasting ink just inside the costume must not turn its outer color into spill.
  for (let y = 16; y <= 24; y++) setPixel(pixels, width, 26, y, [40, 40, 40, 255]);
  const blend = (channel: 0 | 1 | 2) => Math.round((matte[channel] + subject[channel]) / 2);
  setPixel(pixels, width, 9, 20, [blend(0), blend(1), blend(2), 255]);
  const { data } = await decodeRaw(
    (await removeUniformSpriteBackgroundPng(await encodeRaw(pixels, width, height))).buffer,
  );
  assert.equal(pixelAt(data, width, 8, 20).alpha, 0);
  const edge = pixelAt(data, width, 9, 20);
  assert.ok(edge.alpha >= 120 && edge.alpha <= 136, `keep the blended edge of ${subject} on ${matte}`);
  assert.deepEqual([edge.red, edge.green, edge.blue], subject.slice(0, 3));
  for (let y = 10; y < 30; y++) {
    for (let x = 10; x < 30; x++) {
      assert.deepEqual(
        pixelAt(data, width, x, y),
        pixelAt(pixels, width, x, y),
        `keep ${subject} on ${matte} at ${x},${y}`,
      );
    }
  }
}

// The soft band includes this 20% gray stroke on green. Estimate its opacity just once.
const softPixels = solidImage(width, height, [0, 255, 0, 255]);
for (let y = 10; y < 30; y++) {
  for (let x = 10; x < 30; x++) setPixel(softPixels, width, x, y, [100, 100, 100, 255]);
  for (const x of [9, 30]) setPixel(softPixels, width, x, y, [20, 224, 20, 255]);
}
const softOutput = await decodeRaw(
  (await removeUniformSpriteBackgroundPng(await encodeRaw(softPixels, width, height), 35)).buffer,
);
for (const x of [9, 30]) {
  assert.deepEqual(pixelAt(softOutput.data, width, x, 20), { red: 100, green: 100, blue: 100, alpha: 51 });
}

// The same muted green continues into the fabric even when its inner shade falls below the spill threshold.
const mutedPixels = solidImage(width, height, [0, 255, 0, 255]);
for (let y = 10; y < 30; y++) {
  for (let x = 12; x < 28; x++) setPixel(mutedPixels, width, x, y, [235, 235, 235, 255]);
  for (const x of [11, 28]) setPixel(mutedPixels, width, x, y, [90, 98, 95, 255]);
  for (const x of [10, 29]) setPixel(mutedPixels, width, x, y, [90, 105, 95, 255]);
}
const mutedOutput = await decodeRaw(
  (await removeUniformSpriteBackgroundPng(await encodeRaw(mutedPixels, width, height), 35)).buffer,
);
for (const x of [10, 11, 28, 29]) {
  assert.deepEqual(pixelAt(mutedOutput.data, width, x, 20), pixelAt(mutedPixels, width, x, 20));
}

// A one-pixel trim can touch the matte directly while the fabric behind it is dark.
for (const [matte, trim] of [
  [
    [0, 255, 0, 255],
    [36, 175, 84, 255],
  ],
  [
    [255, 0, 255, 255],
    [195, 35, 131, 255],
  ],
  [
    [0, 255, 255, 255],
    [42, 157, 152, 255],
  ],
] as const) {
  const pixels = solidImage(width, height, [...matte]);
  for (let y = 10; y < 30; y++) {
    for (let x = 11; x <= 28; x++) setPixel(pixels, width, x, y, [50, 50, 50, 255]);
    setPixel(pixels, width, 10, y, [...trim]);
    setPixel(pixels, width, 29, y, trim[0] === 36 && y % 2 ? [42, 170, 80, 255] : [...trim]);
  }
  const { data } = await decodeRaw(
    (await removeUniformSpriteBackgroundPng(await encodeRaw(pixels, width, height), 35)).buffer,
  );
  for (const x of [10, 29]) {
    for (const y of [19, 20]) {
      assert.deepEqual(
        pixelAt(data, width, x, y),
        pixelAt(pixels, width, x, y),
        `keep the trim at ${x},${y} on ${matte}`,
      );
    }
  }
}

// The half-covered pixel belongs to the thin outline, even when the fill contrasts more with the key (#11841).
for (const [matte, ink, fill, detail] of [
  [[0, 255, 0, 255], 48, 235, [36, 175, 84, 255]],
  [[255, 0, 255, 255], 128, 30, [195, 35, 131, 255]],
] as const) {
  const pixels = solidImage(width, height, [...matte]);
  const blend = (channel: 0 | 1 | 2) => Math.round((matte[channel] + ink) / 2);
  for (let y = 10; y < 30; y++) {
    for (let x = 11; x <= 28; x++) setPixel(pixels, width, x, y, [fill, fill, fill, 255]);
    for (const x of [10, 29]) setPixel(pixels, width, x, y, [ink, ink, ink, 255]);
    for (const x of [9, 30]) setPixel(pixels, width, x, y, [blend(0), blend(1), blend(2), 255]);
  }
  for (const x of [11, 28]) setPixel(pixels, width, x, 20, [...detail]);
  // Adjacent edge pixels can vary too much to fit a blend with any one fill color.
  setPixel(pixels, width, 9, 17, [blend(0) + 17, blend(1), blend(2) - 16, 255]);
  const { data } = await decodeRaw(
    (await removeUniformSpriteBackgroundPng(await encodeRaw(pixels, width, height), 35)).buffer,
  );
  const noisy = pixelAt(data, width, 9, 17);
  assert.ok(noisy.alpha > 90 && noisy.alpha < 165, "keep partial coverage on a noisy edge");
  const outsideGreen = matte[0] === 0 ? (noisy.red + noisy.blue) / 2 : Math.min(noisy.red, noisy.blue);
  assert.ok(Math.abs(outsideGreen - noisy.green) <= 1, "remove the matte color from a noisy edge");
  for (const x of [8, 31]) assert.equal(pixelAt(data, width, x, 20).alpha, 0);
  for (const x of [10, 11, 12, 27, 28, 29]) {
    assert.deepEqual(
      pixelAt(data, width, x, 20),
      pixelAt(pixels, width, x, 20),
      `keep the opaque detail at ${x} on ${matte}`,
    );
  }
  for (const x of [9, 30]) {
    const { red, green, blue, alpha } = pixelAt(data, width, x, 20);
    assert.ok(alpha >= 120 && alpha <= 136, `expected half coverage at ${x} on ${matte}, got ${alpha}`);
    assert.ok(red === green && blue === green && Math.abs(red - ink) <= 1, `remove the fringe at ${x} on ${matte}`);
  }
}

// A noisy backdrop shows through several pixels between hair strands. The solid accent behind the ink stays put.
for (const [matte, band, accent] of [
  [
    [255, 0, 255, 255],
    [
      [204, 18, 184, 255],
      [194, 44, 153, 255],
      [160, 62, 143, 255],
      [123, 80, 119, 255],
    ],
    [195, 35, 131, 255],
  ],
  [
    [0, 255, 0, 255],
    [
      [19, 209, 39, 255],
      [37, 196, 74, 255],
      [49, 157, 85, 255],
      [74, 128, 82, 255],
    ],
    [36, 175, 84, 255],
  ],
] as const) {
  const pixels = solidImage(width, height, [...matte]);
  for (let y = 8; y < 32; y++) {
    for (let x = 12; x < 28; x++) setPixel(pixels, width, x, y, [90, 90, 90, 255]);
    for (const [i, color] of band.entries()) {
      setPixel(pixels, width, 8 + i, y, [...color]);
      setPixel(pixels, width, 31 - i, y, [...color]);
    }
    // A one-pixel and a two-pixel stripe both touch the fade, without a neutral outline.
    if (y < 15) {
      for (const x of [10, 11, 29]) setPixel(pixels, width, x, y, [...accent]);
      setPixel(pixels, width, 28, y, [90, 90, 90, 255]);
    }
    setPixel(pixels, width, 13, y, [...accent]);
  }
  const { data } = await decodeRaw(
    (await removeUniformSpriteBackgroundPng(await encodeRaw(pixels, width, height))).buffer,
  );
  for (const x of [8, 9, 10, 11, 28, 29, 30, 31]) {
    const { red, green, blue, alpha } = pixelAt(data, width, x, 20);
    const tint = matte[0] === 0 ? green - Math.max(red, blue) : Math.min(red, blue) - green;
    assert.ok(
      tint <= 8 && alpha > 0 && alpha < 255,
      `remove the tint but retain the strand at ${x} on ${matte}: ${[red, green, blue, alpha]}`,
    );
  }
  for (const x of [10, 11, 13, 29]) {
    for (let y = 8; y < 15; y++) {
      assert.deepEqual(
        pixelAt(data, width, x, y),
        pixelAt(pixels, width, x, y),
        `keep stripe at ${x},${y} on ${matte}`,
      );
    }
  }
  if (matte[0] === 255) {
    // When the band beside a solid stripe is less saturated, the stripe is not part of that fade.
    for (let y = 8; y < 32; y++) setPixel(pixels, width, 30, y, [y % 2 ? 160 : 175, 64, 143, 255]);
    const noisy = await decodeRaw(
      (await removeUniformSpriteBackgroundPng(await encodeRaw(pixels, width, height))).buffer,
    );
    for (let y = 8; y < 15; y++) {
      assert.deepEqual(pixelAt(noisy.data, width, 29, y), pixelAt(pixels, width, 29, y), `keep the stripe at 29,${y}`);
      const edge = pixelAt(noisy.data, width, 30, y);
      assert.ok(
        Math.min(edge.red, edge.blue) - edge.green <= 8 && edge.alpha > 0 && edge.alpha < 255,
        `clear the adjacent fade at 30,${y}`,
      );
    }
  }
}

// At the top of a curve the same blend can run along the edge before it turns back into the backdrop.
const curved = solidImage(width, height, [255, 0, 255, 255]);
for (let x = 10; x < 30; x++) {
  for (let y = 11; y < 28; y++) setPixel(curved, width, x, y, [88, 164, 166, 255]);
  setPixel(curved, width, x, 10, Math.abs(x - 20) <= 3 ? [118, 37, 146, 255] : [169, 28, 167, 255]);
}
const curve = await decodeRaw((await removeUniformSpriteBackgroundPng(await encodeRaw(curved, width, height))).buffer);
const crest = pixelAt(curve.data, width, 20, 10);
assert.ok(Math.min(crest.red, crest.blue) - crest.green <= 8 && crest.alpha > 0 && crest.alpha < 255);
assert.deepEqual(pixelAt(curve.data, width, 20, 11), pixelAt(curved, width, 20, 11));

// A separate speck of the backdrop across clean ink is not part of this stripe.
for (let x = 10; x < 30; x++) {
  if (Math.abs(x - 20) > 3) setPixel(curved, width, x, 10, [88, 164, 166, 255]);
}
setPixel(curved, width, 26, 10, [169, 28, 167, 255]);
const separated = await decodeRaw(
  (await removeUniformSpriteBackgroundPng(await encodeRaw(curved, width, height))).buffer,
);
assert.deepEqual(pixelAt(separated.data, width, 20, 10), pixelAt(curved, width, 20, 10));

// A closed gap between two fingers can hold no pure matte pixel, near the backdrop or far from it (#11841). The skin
// around it explains its color. Gems of the same size have a color of their own.
for (const [matte, ...gems] of [
  [
    [255, 0, 255],
    [195, 35, 131],
    [210, 0, 255],
  ],
  [
    [0, 255, 0],
    [36, 175, 84],
    [0, 210, 45],
  ],
  [
    [0, 255, 255],
    [42, 157, 152],
    [0, 210, 255],
  ],
] as const) {
  const size = 96;
  const skin = [212, 156, 130] as const;
  const gold = [212, 156, 30] as const;
  const ink = [40, 28, 30] as const;
  const pixels = solidImage(size, size, [...matte, 255]);
  const paint = (x: number, y: number, color: readonly number[], shows = 0) => {
    const [red, green, blue] = color.map((value, channel) => Math.round(value + (matte[channel]! - value) * shows));
    setPixel(pixels, size, x, y, [red!, green!, blue!, 255]);
  };
  for (let y = 8; y < 88; y++) for (let x = 8; x < 88; x++) paint(x, y, y > 40 && x < 30 ? gold : skin);
  // Near the backdrop, deep inside, in gold, in a thin gold band, and long and narrow.
  for (let y = 19; y < 27; y++) for (let x = 43; x < 49; x++) paint(x, y, gold);
  const gaps: { x: number; y: number; color: readonly number[]; shows: number }[] = [];
  for (const [left, top, wide, high, color] of [
    [12, 24, 4, 6, skin],
    [34, 34, 4, 6, skin],
    [18, 60, 4, 6, gold],
    [44, 20, 4, 6, gold],
    [60, 14, 3, 30, skin],
  ] as const) {
    for (let y = 0; y < high; y++) {
      for (let x = 0; x < wide; x++) {
        // The backdrop shows through the middle at 60% and through the rim at 25%.
        const rim = x === 0 || x === wide - 1 || y === 0 || y === high - 1;
        gaps.push({ x: left + x, y: top + y, color, shows: rim ? 0.25 : 0.6 });
      }
    }
  }
  for (const { x, y, color, shows } of gaps) paint(x, y, color, shows);
  // Dark ink around a gap hides the skin that its color could be compared with.
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < 6; x++) {
      const outline = x === 0 || x === 5 || y === 0 || y === 5;
      paint(34 + x, 60 + y, ink, outline ? 0.3 : 0.9);
    }
  }
  // A small soft gap shows less of the backdrop, and the ink line at its edge mixes in.
  const line = skin.map((value, channel) => (value + ink[channel]!) / 2);
  const soft = [
    [skin, 0.15],
    [skin, 0.44],
    [skin, 0.38],
    [skin, 0.27],
    [line, 0.27],
    [ink, 0],
  ] as const;
  for (let y = 0; y < 6; y++) soft.forEach(([color, shows], x) => paint(33 + x, 74 + y, color, shows));
  const kept: [number, number][] = [];
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < 4; x++) {
      gems.forEach((gem, index) => {
        paint(74 + x, 20 + 14 * index + y, gem);
        kept.push([74 + x, 20 + 14 * index + y]);
      });
    }
  }
  // An iris can have the color of a gap, but it goes around a pupil.
  for (let y = 51; y < 82; y++) {
    for (let x = 49; x < 80; x++) {
      const distance = Math.hypot(x - 64, y - 66);
      if (distance > 15) continue;
      if (distance > 12) paint(x, y, skin, 0.6);
      else paint(x, y, ink);
      kept.push([x, y]);
    }
  }
  // A painted shimmer in the color of a gap fades out slowly.
  for (let y = 33; y < 48; y++) {
    for (let x = 43; x < 58; x++) {
      paint(x, y, skin, Math.max(0, 0.42 - Math.hypot(x - 50, y - 40) * 0.06));
      kept.push([x, y]);
    }
  }

  const { data } = await decodeRaw(
    (await removeUniformSpriteBackgroundPng(await encodeRaw(pixels, size, size))).buffer,
  );
  for (const { x, y, color, shows } of gaps) {
    const { red, green, blue, alpha } = pixelAt(data, size, x, y);
    const label = `${x},${y} on ${matte}: ${[red, green, blue, alpha]}`;
    assert.ok(Math.abs(alpha - 255 * (1 - shows)) <= 3, `see through the gap at ${label}`);
    assert.ok(
      [red, green, blue].every((value, channel) => Math.abs(value - color[channel]!) <= 4),
      `leave the color around the gap at ${label}`,
    );
  }
  for (let y = 61; y < 65; y++) {
    for (let x = 35; x < 39; x++) {
      assert.ok(pixelAt(data, size, x, y).alpha <= 32, `see through the outlined gap at ${x},${y} on ${matte}`);
    }
    const outline = pixelAt(data, size, 34, y);
    assert.ok(
      [outline.red, outline.green, outline.blue].every((value, channel) => Math.abs(value - ink[channel]!) <= 12),
      `leave ink color in the outline at 34,${y} on ${matte}: ${JSON.stringify(outline)}`,
    );
  }
  for (let y = 74; y < 80; y++) {
    soft.forEach(([color, shows], x) => {
      const { red, green, blue, alpha } = pixelAt(data, size, 33 + x, y);
      const label = `${33 + x},${y} on ${matte}: ${[red, green, blue, alpha]}`;
      assert.ok(Math.abs(alpha - 255 * (1 - shows)) <= 24, `see through the soft gap at ${label}`);
      assert.ok(
        [red, green, blue].every((value, channel) => Math.abs(value - color[channel]!) <= 24),
        `leave the color around the soft gap at ${label}`,
      );
    });
  }
  for (const [x, y] of kept) {
    assert.deepEqual(pixelAt(data, size, x, y), pixelAt(pixels, size, x, y), `keep ${x},${y} on ${matte}`);
  }
}

// A gray shade can look like a blend of dark ink and white. It must not extend cleanup into the interior.
const stripedPixels = solidImage(width, height, [255, 255, 255, 255]);
for (let y = 8; y < 32; y++) {
  for (let x = 8; x < 32; x++) {
    setPixel(stripedPixels, width, x, y, x % 9 === 6 ? [29, 28, 30, 255] : [159, 157, 154, 255]);
  }
}
const stripedOutput = await decodeRaw(
  (await removeUniformSpriteBackgroundPng(await encodeRaw(stripedPixels, width, height))).buffer,
);
assert.equal(pixelAt(stripedOutput.data, width, 7, 20).alpha, 0);
assert.deepEqual(pixelAt(stripedOutput.data, width, 20, 20), pixelAt(stripedPixels, width, 20, 20));
for (const x of [15, 24]) {
  assert.deepEqual(pixelAt(stripedOutput.data, width, x, 20), pixelAt(stripedPixels, width, x, 20));
}

// Keep a four-pixel soft edge on both sides of the figure without propagating through interior shading.
const softGrayPixels = solidImage(width, height, [255, 255, 255, 255]);
for (let y = 8; y < 32; y++) {
  for (let x = 8; x < 32; x++) {
    const value = x < 12 || x >= 28 ? 148 : 40;
    setPixel(softGrayPixels, width, x, y, [value, value, value, 255]);
  }
}
const softGrayOutput = await decodeRaw(
  (await removeUniformSpriteBackgroundPng(await encodeRaw(softGrayPixels, width, height))).buffer,
);
for (const x of [11, 28]) {
  const edge = pixelAt(softGrayOutput.data, width, x, 20);
  assert.ok(edge.alpha >= 120 && edge.alpha <= 136, `keep half coverage at x=${x}, got ${edge.alpha}`);
  assert.deepEqual([edge.red, edge.green, edge.blue], [40, 40, 40]);
}

// Optional metadata is additive: existing cleanup requests/cells still work and advertise the corrected host.
const cleanupApp = requireFromServer("fastify")();
await cleanupApp.register(spritesRoutes);
try {
  const status = await cleanupApp.inject({ method: "GET", url: "/cleanup/status" });
  assert.equal(status.statusCode, 200);
  assert.equal(status.json().cleanupRevision, SPRITE_CLEANUP_REVISION);
  const response = await cleanupApp.inject({
    method: "POST",
    url: "/cleanup",
    payload: {
      engine: "builtin",
      cleanupStrength: 35,
      cells: [
        {
          expression: "feathers",
          base64: (await encodeRaw(detailPixels, detailWidth, detailHeight)).toString("base64"),
        },
      ],
    },
  });
  assert.equal(response.statusCode, 200, response.body);
  const result = response.json();
  assert.equal(result.cleanupRevision, SPRITE_CLEANUP_REVISION);
  assert.equal(result.engine, "builtin");
  assert.equal(result.builtinProcessed, 1);
  assert.equal(result.backgroundRemoverProcessed, 0);
  assert.equal(result.cells[0].expression, "feathers");
  const cleaned = await decodeRaw(Buffer.from(result.cells[0].base64, "base64"));
  assert.equal(pixelAt(cleaned.data, detailWidth, 20, 23).alpha, 255);

  // Cleaning a saved sprite keeps the original in a backup outside the sprite set, and restoring puts it back.
  // The runner gives this file a throwaway DATA_DIR.
  const owner = "saved-cleanup-owner";
  const spriteDir = join(process.env.DATA_DIR!, "sprites", owner);
  mkdirSync(spriteDir, { recursive: true });
  const original = await encodeRaw(chromaPixels, width, height);
  writeFileSync(join(spriteDir, "happy.png"), original);
  const savedCleanup = await cleanupApp.inject({
    method: "POST",
    url: `/${owner}/cleanup-saved`,
    payload: { engine: "builtin" },
  });
  assert.equal(savedCleanup.statusCode, 200, savedCleanup.body);
  const { backupId, processed, sprites } = savedCleanup.json();
  assert.equal(processed, 1);
  assert.deepEqual(
    sprites.map((sprite: { filename: string }) => sprite.filename),
    ["happy.png"],
    "the backup is not a sprite",
  );
  const active = await decodeRaw(readFileSync(join(spriteDir, "happy.png")));
  assert.ok(pixelAt(active.data, width, 0, 0).alpha <= 4, "the cleaned sprite is the active one");
  assert.deepEqual(readFileSync(join(spriteDir, ".cleanup-backups", backupId, "happy.png")), original);
  const restored = await cleanupApp.inject({ method: "POST", url: `/${owner}/cleanup-restore`, payload: { backupId } });
  assert.equal(restored.statusCode, 200, restored.body);
  assert.equal(restored.json().restored, 1);
  assert.deepEqual(readFileSync(join(spriteDir, "happy.png")), original, "restoring brings the original back");
} finally {
  await cleanupApp.close();
}

console.info("Sprite background regression passed.");

// ── styleProfileId threading (#5095) ─────────────────────────────────────────
// The sprite compiler must honor an explicit per-request style profile, keep
// byte-identical output when the field is absent, and degrade unknown ids the
// same way the gallery path does (findImageStyleProfile falls back gracefully).
{
  const { compileSpritePrompt } = await import("../../../packages/server/src/services/sprites/sprite-prompts.js");
  const { normalizeImageStyleProfileSettings, findImageStyleProfile } =
    await import("../../../packages/shared/src/constants/image-style-profiles.js");
  const settings = normalizeImageStyleProfileSettings(null);
  const nonDefault = settings.profiles.find((profile) => profile.id !== settings.defaultProfileId);
  assert.ok(nonDefault, "built-in profiles must include a non-default profile for this regression");

  const base = { appearance: "a test subject", styleProfiles: settings };
  const omitted = compileSpritePrompt("sprite of the subject", base);
  const explicitDefault = compileSpritePrompt("sprite of the subject", {
    ...base,
    styleProfileId: settings.defaultProfileId,
  });
  assert.deepEqual(explicitDefault, omitted, "explicitly passing the default profile must equal omitting the field");

  const overridden = compileSpritePrompt("sprite of the subject", { ...base, styleProfileId: nonDefault.id });
  assert.notDeepEqual(overridden, omitted, "an explicit non-default profile must change the compiled prompt");

  const unknown = compileSpritePrompt("sprite of the subject", { ...base, styleProfileId: "no-such-profile" });
  const fallbackProfile = findImageStyleProfile(settings, "no-such-profile");
  const fallbackDirect = compileSpritePrompt("sprite of the subject", { ...base, styleProfileId: fallbackProfile.id });
  assert.deepEqual(unknown, fallbackDirect, "unknown ids must degrade exactly like findImageStyleProfile");

  const blank = compileSpritePrompt("sprite of the subject", { ...base, styleProfileId: "   " });
  assert.deepEqual(blank, omitted, "a blank styleProfileId must behave like an omitted one");

  // Connection-scoped default: imageDefaults.styleProfileId is the middle link of
  // the compiler's `explicit ?? connection default ?? user default` chain, which the
  // `base` object (no imageDefaults) never exercises. A styleProfileId-only defaults
  // object is prompt/negative-prefix-neutral (the prefixes come from the per-service
  // sub-objects, left unset here), so its only effect on the compiled prompt is which
  // profile the chain resolves to.
  const connectionDefault: ImageGenerationDefaultsProfile = {
    version: 1,
    service: "automatic1111",
    seed: 0,
    styleProfileId: nonDefault.id,
  };
  const viaConnectionDefault = compileSpritePrompt("sprite of the subject", {
    ...base,
    imageDefaults: connectionDefault,
  });
  assert.deepEqual(
    viaConnectionDefault,
    overridden,
    "omitting styleProfileId must fall back to the connection's imageDefaults.styleProfileId",
  );
  assert.notDeepEqual(
    viaConnectionDefault,
    omitted,
    "the connection default must move the compiled prompt off the user's default profile",
  );

  const explicitOverridesConnectionDefault = compileSpritePrompt("sprite of the subject", {
    ...base,
    imageDefaults: connectionDefault,
    styleProfileId: settings.defaultProfileId,
  });
  assert.deepEqual(
    explicitOverridesConnectionDefault,
    omitted,
    "an explicit styleProfileId must override the connection's imageDefaults.styleProfileId",
  );
  console.log("sprite styleProfileId threading regression passed");
}

// ── Talking-head faces ───────────────────────────────────────────────────────
// Faces made for a 2D avatar must start with open eyes and a closed mouth, or its blink and talk pictures
// change nothing; the rule is added after compiling, so the tag compiler can't drop it.
{
  const { withTalkingHeadFaceContract } =
    await import("../../../packages/server/src/services/sprites/sprite-prompts.js");
  const compiled = { prompt: "happy, portrait", negativePrompt: "blurry" };
  assert.deepEqual(
    withTalkingHeadFaceContract(compiled, { talkingHeadFaces: false }),
    compiled,
    "other sprites are drawn as before",
  );
  const faces = withTalkingHeadFaceContract(compiled, { talkingHeadFaces: true });
  assert.ok(faces.prompt.startsWith("happy, portrait\n\n"), "the compiled prompt stays first");
  assert.match(faces.prompt, /both eyes are fully open/u);
  assert.match(faces.prompt, /lips are closed/u);
  assert.match(faces.prompt, /happy face smiles with open eyes and closed lips/u);
  assert.match(faces.prompt, /angry face glares under lowered brows with its lips pressed shut/u);
  assert.match(faces.prompt, /surprised face has wide-open eyes and raised brows with a closed mouth/u);
  assert.match(faces.negativePrompt, /^blurry, closed eyes, .*open mouth/u);
  assert.doesNotMatch(faces.prompt, /Draw each face like this/u, "no faces asked for, no looks");
}

// ── Talking-head face looks ──────────────────────────────────────────────────
// Each of the 29 faces gets a look that keeps the eyes open and the lips closed, and a prompt describes only the
// faces it asks for.
{
  const { TALKING_HEAD_FACE_LOOKS, withTalkingHeadFaceContract } =
    await import("../../../packages/server/src/services/sprites/sprite-prompts.js");
  const { AVATAR_EMOTIONS, AVATAR_EXTRA_FEELINGS } = await import("../../../packages/shared/src/types/avatars.js");
  const faces = [...AVATAR_EMOTIONS, ...AVATAR_EXTRA_FEELINGS];
  assert.equal(faces.length, 29);
  assert.deepEqual(Object.keys(TALKING_HEAD_FACE_LOOKS).sort(), [...faces].sort(), "every face has a look");
  for (const [face, look] of Object.entries(TALKING_HEAD_FACE_LOOKS)) {
    assert.doesNotMatch(look, /open mouth|teeth|closed eyes|wink|laugh/iu, `${face} keeps open eyes and closed lips`);
  }

  const compiled = { prompt: "portrait", negativePrompt: "" };
  const sheet = withTalkingHeadFaceContract(compiled, {
    talkingHeadFaces: true,
    expressions: ["neutral", "pride", "realization", "my_custom_face"],
  });
  assert.ok(sheet.prompt.includes("visible teeth. Separate blinking and talking pictures are made from these faces"));
  const looksLine = sheet.prompt.split("\n").find((line) => line.startsWith("Draw each face like this: "));
  assert.ok(looksLine, "a sheet's faces get their looks");
  assert.equal(
    looksLine,
    `Draw each face like this: neutral: ${TALKING_HEAD_FACE_LOOKS.neutral}; pride: ${TALKING_HEAD_FACE_LOOKS.pride}; realization: ${TALKING_HEAD_FACE_LOOKS.realization}.`,
    "only the faces asked for, in order; a custom label gets no look",
  );
  assert.doesNotMatch(sheet.prompt, /happy: |grief: /u, "faces not asked for get no look");

  const oneFace = withTalkingHeadFaceContract(
    compiled,
    { talkingHeadFaces: true, expressions: ["neutral", "pride", "grief"] },
    ["grief"],
  );
  assert.match(
    oneFace.prompt,
    new RegExp(`Draw each face like this: grief: ${TALKING_HEAD_FACE_LOOKS.grief}\\.$`, "u"),
  );
  assert.doesNotMatch(oneFace.prompt, /neutral: |pride: /u, "a one-face picture describes only its own face");
  assert.equal(
    withTalkingHeadFaceContract(compiled, { talkingHeadFaces: false, expressions: ["neutral"] }),
    compiled,
    "other sprites get no looks",
  );
}

// #9574: a picture is judged by its own pixels. Real alpha is kept untouched; a Model asked for a see-through
// picture that came back solid is left as drawn and marked, never cleaned unasked; any other is cleaned.
{
  const { settleSpriteBackground } =
    await import("../../../packages/server/src/services/image/sprite-background.service.js");
  const size = 32;
  const cutout = solidImage(size, size, [0, 0, 0, 0]);
  for (let yPos = 8; yPos < 24; yPos++)
    for (let xPos = 8; xPos < 24; xPos++) setPixel(cutout, size, xPos, yPos, [200, 40, 40, 255]);
  const cutoutPng = await encodeRaw(cutout, size, size);
  const kept = await settleSpriteBackground(cutoutPng, {
    askedForTransparency: false,
    clean: true,
    cleanupStrength: 35,
  });
  assert.equal(kept.buffer, cutoutPng, "a see-through picture is kept byte for byte");
  assert.equal(kept.opaque, undefined);

  const onGreen = solidImage(size, size, [0, 255, 0, 255]);
  for (let yPos = 8; yPos < 24; yPos++)
    for (let xPos = 8; xPos < 24; xPos++) setPixel(onGreen, size, xPos, yPos, [200, 40, 40, 255]);
  const onGreenPng = await encodeRaw(onGreen, size, size);
  const reported = await settleSpriteBackground(onGreenPng, {
    askedForTransparency: true,
    clean: true,
    cleanupStrength: 35,
  });
  assert.equal(reported.buffer, onGreenPng, "an unexpected solid background is not changed unasked");
  assert.equal(reported.opaque, true);

  const cleaned = await settleSpriteBackground(onGreenPng, {
    askedForTransparency: false,
    clean: true,
    cleanupStrength: 35,
  });
  assert.equal(cleaned.opaque, undefined);
  const cleanedPixels = await decodeRaw(cleaned.buffer);
  assert.equal(
    pixelAt(cleanedPixels.data, size, 1, 1).alpha,
    0,
    "a Model without alpha still gets its flat colour removed",
  );

  const untouched = await settleSpriteBackground(onGreenPng, {
    askedForTransparency: false,
    clean: false,
    cleanupStrength: 35,
  });
  assert.equal(untouched.buffer, onGreenPng);

  // A solid picture at another size is still reported, and its padding keeps one flat background for a later
  // cleanup: the check runs on what the Model drew, before the picture is fitted.
  const { fitSpriteToSize } = await import("../../../packages/server/src/services/sprites/sprite-generation.js");
  const fitted = await fitSpriteToSize(reported.buffer, size, size + 16);
  const fittedPixels = await decodeRaw(fitted);
  assert.equal(fittedPixels.info.height, size + 16);
  assert.deepEqual(
    [pixelAt(fittedPixels.data, size, 1, 1).alpha, pixelAt(fittedPixels.data, size, 1, 1).green],
    [255, 255],
    "a solid picture is padded with its own background colour, not see-through bars",
  );
  const fittedCutout = await decodeRaw(await fitSpriteToSize(cutoutPng, size, size + 16));
  assert.equal(pixelAt(fittedCutout.data, size, 1, 1).alpha, 0, "a see-through picture gets see-through bars");

  // Clear only at its corners (too little for the ratio test): still padded with see-through bars.
  const cornersOnly = solidImage(size, size, [200, 40, 40, 255]);
  for (const [cx, cy] of [
    [0, 0],
    [size - 1, 0],
    [0, size - 1],
    [size - 1, size - 1],
  ])
    setPixel(cornersOnly, size, cx, cy, [0, 0, 0, 0]);
  const fittedCorners = await decodeRaw(
    await fitSpriteToSize(await encodeRaw(cornersOnly, size, size), size, size + 16),
  );
  assert.equal(pixelAt(fittedCorners.data, size, 1, 1).alpha, 0, "a clear corner keeps the padding see-through");
}

// #9657: a reviewed prompt is the preview's text with its contracts, and it is sent as the review showed it. An edit
// that takes words out of a contract (a refused face's "a bead of sweat") stays out, and no contract is doubled.
{
  const { createServer } = await import("node:http");
  const { getDB } = await import("../../../packages/server/src/db/connection.js");
  const { createConnectionsStorage } =
    await import("../../../packages/server/src/services/storage/connections.storage.js");
  const sent: string[] = [];
  const answer = (await encodeRaw(solidImage(64, 64, [0, 255, 0, 255]), 64, 64)).toString("base64");
  const provider = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    sent.push(String(JSON.parse(Buffer.concat(chunks).toString()).prompt));
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ data: [{ b64_json: answer }] }));
  });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  assert.ok(address && typeof address === "object");
  const db = await getDB();
  const app = requireFromServer("fastify")();
  app.decorate("db", db);
  await app.register(spritesRoutes);
  const count = (text: string, heading: string) => text.split(heading).length - 1;
  try {
    const connections = createConnectionsStorage(db);
    // GPT Image 2 draws both faces in one sheet; GPT Image 1 draws each face on its own.
    for (const model of ["gpt-image-2", "gpt-image-1"]) {
      const connection = await connections.create({
        name: model,
        provider: "image_generation",
        imageGenerationSource: "openai",
        baseUrl: `http://127.0.0.1:${address.port}/v1`,
        apiKey: "fixture-key",
        model,
      });
      const body = {
        connectionId: connection!.id,
        appearance: "silver hair, red coat",
        expressions: ["grief", "nervousness"],
        cols: 2,
        rows: 1,
        spriteType: "expressions",
        noBackground: true,
        talkingHeadFaces: true,
      };
      const preview = await app.inject({ method: "POST", url: "/generate-sheet/preview", payload: body });
      assert.equal(preview.statusCode, 200, preview.body);
      const items = preview.json().items as Array<{ id: string; prompt: string; negativePrompt?: string }>;
      assert.equal(items.length, model === "gpt-image-2" ? 1 : 2);
      assert.ok(
        items.some((item) => item.prompt.includes(", a bead of sweat")),
        "the review shows the face's look",
      );

      sent.length = 0;
      const plain = await app.inject({ method: "POST", url: "/generate-sheet", payload: body });
      assert.equal(plain.statusCode, 200, plain.body);
      assert.equal(sent.length, items.length);
      for (const prompt of sent) {
        assert.equal(count(prompt, "MANDATORY TALKING-HEAD FACES"), 1, `${model}: a plain request has the rule once`);
        assert.equal(count(prompt, "MANDATORY BACKGROUND CONTRACT"), 1, `${model}: and the background contract once`);
      }

      sent.length = 0;
      const edited = items.map((item) => ({ ...item, prompt: item.prompt.replace(", a bead of sweat", "") }));
      const reviewed = await app.inject({
        method: "POST",
        url: "/generate-sheet",
        payload: { ...body, promptOverrides: edited },
      });
      assert.equal(reviewed.statusCode, 200, reviewed.body);
      assert.equal(sent.length, items.length);
      for (const [index, prompt] of sent.entries()) {
        assert.ok(prompt.startsWith(edited[index]!.prompt), `${model}: the reviewed prompt is sent as it was left`);
        assert.equal(count(prompt, "MANDATORY TALKING-HEAD FACES"), 1, `${model}: the rule is not added again`);
        assert.equal(count(prompt, "MANDATORY BACKGROUND CONTRACT"), 1, `${model}: nor the background contract`);
        assert.doesNotMatch(prompt, /a bead of sweat/u, `${model}: words taken out of a contract stay out`);
      }
    }

    // #11975: sprites drawn from the card's character sheet need no appearance; without the sheet, or on a connection
    // that sends no pictures, they still do.
    const connect = (name: string, extra: Record<string, unknown>) =>
      connections.create({ name, provider: "image_generation", apiKey: "fixture-key", ...extra } as never);
    const gptImage = await connect("Takes pictures", {
      imageGenerationSource: "openai",
      baseUrl: `http://127.0.0.1:${address.port}/v1`,
      model: "gpt-image-2",
    });
    const textOnly = await connect("Text only", {
      imageGenerationSource: "openai",
      baseUrl: `http://127.0.0.1:${address.port}/v1`,
      model: "dall-e-3",
    });
    const novelAiV5 = await connect("NovelAI", {
      imageGenerationSource: "novelai",
      imageService: "novelai",
      baseUrl: "https://image.novelai.net",
      model: "nai-diffusion-5-full",
    });
    const post = (url: string, connectionId: string, extra: Record<string, unknown>) =>
      app.inject({
        method: "POST",
        url,
        payload: { connectionId, expressions: ["happy", "sad"], cols: 2, rows: 1, ...extra },
      });
    const kinds: Record<string, unknown>[] = [
      { spriteType: "expressions" },
      { spriteType: "expressions", expressions: ["happy"], cols: 1 },
      { spriteType: "full-body" },
      { spriteType: "full-body", expressions: ["idle"], cols: 1 },
      { spriteType: "full-body", fullBodyExpressionMode: true },
      { spriteType: "full-body", fullBodyExpressionMode: true, expressions: ["happy"], cols: 1 },
    ];
    for (const kind of kinds) {
      const label = JSON.stringify(kind);
      assert.equal((await post("/generate-sheet/preview", gptImage!.id, kind)).statusCode, 400, `${label}: no sheet`);
      const fromSheet = { ...kind, characterSheetReference: true };
      for (const [connection, words] of [
        [gptImage!, 1],
        [novelAiV5!, 0],
      ] as const) {
        const shown = await post("/generate-sheet/preview", connection.id, fromSheet);
        assert.equal(shown.statusCode, 200, `${label}: ${shown.body}`);
        for (const { prompt } of shown.json().items as Array<{ prompt: string }>) {
          assert.equal(
            count(prompt, "the character in the reference picture,"),
            words,
            `${connection.name}: ${prompt}`,
          );
          assert.doesNotMatch(prompt, /,\s*,|undefined/u, `${connection.name} ${label}: no hole in the prompt`);
        }
      }
      const refused = await post("/generate-sheet/preview", textOnly!.id, fromSheet);
      assert.equal(refused.statusCode, 400, `${label}: this connection never sees the sheet`);
      assert.match(refused.json().error, /can't take reference pictures/u);
    }
    // #12129: unless that connection names another one for them, which then draws the sheet's sprites.
    const withSheet = {
      ...kinds[0],
      characterSheetReference: true,
      referenceImages: [`data:image/png;base64,${answer}`],
    };
    assert.equal((await post("/generate-sheet/preview", textOnly!.id, withSheet)).statusCode, 400);
    await connections.update(textOnly!.id, { imageReferenceConnectionId: gptImage!.id });
    const handedOver = await post("/generate-sheet/preview", textOnly!.id, withSheet);
    const direct = await post("/generate-sheet/preview", gptImage!.id, withSheet);
    assert.equal(handedOver.statusCode, 200, handedOver.body);
    assert.deepEqual(handedOver.json(), direct.json(), "the review is the second connection's");
    for (const url of ["/generate-sheet", "/generate-animated-expressions"]) {
      const withoutPicture = await post(url, gptImage!.id, { characterSheetReference: true });
      assert.equal(withoutPicture.statusCode, 400, `${url}: the sheet itself has to come along`);
      assert.match(withoutPicture.json().error, /appearance description is required/u);
    }
    const video = await connections.create({
      name: "Clips",
      provider: "video_generation",
      baseUrl: `http://127.0.0.1:${address.port}/v1`,
      apiKey: "fixture-key",
      model: "fixture",
    } as never);
    const animated = { spriteType: "expressions", expressions: ["happy"] };
    assert.equal((await post("/generate-animated-expressions/preview", video!.id, animated)).statusCode, 400);
    const clip = await post("/generate-animated-expressions/preview", video!.id, {
      ...animated,
      characterSheetReference: true,
    });
    assert.equal(clip.statusCode, 200, clip.body);
    assert.match(clip.json().items[0].prompt, /the character in the reference picture/u);
    const workflowWithoutSlot = await connections.create({
      name: "Clips from text",
      provider: "video_generation",
      baseUrl: `http://127.0.0.1:${address.port}`,
      model: "",
      videoService: "comfyui",
      videoGenerationSource: "comfyui",
      comfyuiWorkflow: JSON.stringify({ 1: { class_type: "Text", inputs: { text: "%prompt%" } } }),
    } as never);
    const sheetSent = {
      ...animated,
      characterSheetReference: true,
      referenceImages: [`data:image/png;base64,${Buffer.from("not a picture").toString("base64")}`],
    };
    for (const url of ["/generate-animated-expressions/preview", "/generate-animated-expressions"]) {
      const unseen = await post(url, workflowWithoutSlot!.id, sheetSent);
      assert.equal(unseen.statusCode, 400, `${url}: a workflow without a picture slot never sees the sheet`);
      assert.match(unseen.json().error, /can't take reference pictures/u);
    }
    // Called past the route, which first asks for ffmpeg.
    const { prepareAnimatedExpressions } =
      await import("../../../packages/server/src/services/sprites/sprite-animated.js");
    await assert.rejects(
      prepareAnimatedExpressions(db, { ...sheetSent, connectionId: video!.id }, video as never, connections, ["happy"]),
      /sheet couldn't be read/u,
    );
    const unreadable = await post("/generate-sheet", gptImage!.id, {
      ...sheetSent,
      referenceImages: ["data:image/png;base64,?"],
    });
    assert.equal(unreadable.statusCode, 400, "a sheet that can't be read is no likeness");
    assert.match(unreadable.body, /sheet couldn't be read/u);
  } finally {
    await app.close();
    provider.closeAllConnections();
    await new Promise<void>((resolve, reject) => provider.close((error) => (error ? reject(error) : resolve())));
  }
}
