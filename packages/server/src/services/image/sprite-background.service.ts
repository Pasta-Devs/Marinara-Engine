import { NOVELAI_TRANSPARENCY_TAGS } from "@marinara-engine/shared";
import {
  getBackgroundRemoverStatus,
  tryRemoveBackgroundWithBackgroundRemover,
} from "../../platform/background-remover.js";
import { clampByte, clampUnit, getSharp, type RgbColor } from "./sharp-runtime.js";

export type SpriteCleanupEngine = "auto" | "backgroundremover" | "builtin";
export type UsedSpriteCleanupEngine = "backgroundremover" | "builtin";

/** Builtin matte cleanup revision, advertised so clients can refresh derived cutout caches. */
export const SPRITE_CLEANUP_REVISION = 7;

export type SpriteChromaMatte = {
  id: "green" | "magenta" | "cyan";
  label: string;
  hex: string;
  rgb: RgbColor;
};

const SPRITE_CHROMA_MATTES: Array<SpriteChromaMatte & { conflictingColors: RegExp }> = [
  {
    id: "green",
    label: "chroma green",
    hex: "#00FF00",
    rgb: { red: 0, green: 255, blue: 0 },
    conflictingColors: /\b(?:green|lime|emerald|olive|mint|chartreuse|teal|turquoise)\b/giu,
  },
  {
    id: "magenta",
    label: "chroma magenta",
    hex: "#FF00FF",
    rgb: { red: 255, green: 0, blue: 255 },
    conflictingColors: /\b(?:pink|magenta|fuchsia|purple|violet|lavender|rose|mauve)\b/giu,
  },
  {
    id: "cyan",
    label: "chroma cyan",
    hex: "#00FFFF",
    rgb: { red: 0, green: 255, blue: 255 },
    conflictingColors: /\b(?:blue|cyan|aqua|turquoise|teal|navy|azure|cobalt|indigo)\b/giu,
  },
];

function countColorConflicts(input: string, pattern: RegExp): number {
  pattern.lastIndex = 0;
  return Array.from(input.matchAll(pattern)).length;
}

/** Pick a saturated matte that is least likely to overlap the described subject. */
export function selectSpriteChromaMatte(appearance: string): SpriteChromaMatte {
  const normalized = appearance.toLowerCase();
  let selected = SPRITE_CHROMA_MATTES[0]!;
  let selectedConflicts = countColorConflicts(normalized, selected.conflictingColors);

  for (const candidate of SPRITE_CHROMA_MATTES.slice(1)) {
    const conflicts = countColorConflicts(normalized, candidate.conflictingColors);
    if (conflicts < selectedConflicts) {
      selected = candidate;
      selectedConflicts = conflicts;
    }
  }

  const { conflictingColors: _conflictingColors, ...matte } = selected;
  return matte;
}

/** The flat matte as Danbooru tags, for a tag prompt (NovelAI). */
export function spriteChromaMatteTags(matte: SpriteChromaMatte): string {
  return `${matte.id} background`;
}

export function spriteChromaMatteInstruction(matte: SpriteChromaMatte): string {
  return [
    `use one perfectly flat, uniform ${matte.label} ${matte.hex} background across the entire canvas and every sheet gutter`,
    `this must be a real solid-color backdrop`,
    // Each excluded item says "no" itself: a prompt compiler moves only a "no" item to the negative prompt, and
    // a shared "no a, b, c" list left b and c asking for a gray background and a checkerboard.
    `no painted transparency checkerboard, no fake alpha preview`,
    `no white background, no off-white background, no gray background, no checkerboard pattern, no transparency grid, no scenery, no floor line, no texture, no gradient, no glow, no lighting variation, no cast shadow, no contact shadow, no grid border, no panel border, no separator line`,
    `keep the character fully separated from the canvas edges and do not reflect or spill the background color onto the character`,
  ].join(", ");
}

export function applySpriteBackgroundInstruction(
  prompt: string,
  options: {
    matte: SpriteChromaMatte;
    nativeTransparentPng: boolean;
    removeBackground: boolean;
    /** NovelAI: ask with its transparency tags, and no flat-colour fallback for it to paint. */
    transparencyTags?: boolean;
    /** A tag prompt (NovelAI): the flat matte is asked for as tags, not the instruction's sentences. */
    tags?: boolean;
  },
): string {
  if (!options.nativeTransparentPng && !options.removeBackground) return prompt;

  const chromaFallback = options.tags
    ? spriteChromaMatteTags(options.matte)
    : spriteChromaMatteInstruction(options.matte);
  const replacement = !options.nativeTransparentPng
    ? chromaFallback
    : options.transparencyTags
      ? `${NOVELAI_TRANSPARENCY_TAGS}, no background`
      : `no background, transparent PNG format. If native transparency is unsupported, ${chromaFallback}`;
  const updated = prompt.replace(
    /\b(?:(?:solid|plain) white(?: studio)? background|white studio background|white background)\b/giu,
    () => replacement,
  );

  if (updated !== prompt) return updated;
  return `${updated}, ${replacement}`;
}

export function spriteBackgroundContract(options: {
  matte: SpriteChromaMatte;
  nativeTransparentPng: boolean;
  removeBackground: boolean;
  transparencyTags?: boolean;
  tags?: boolean;
}): string {
  if (!options.nativeTransparentPng && !options.removeBackground) return "";
  // A tag prompt already asks for its backdrop as tags; the contract is sentences.
  if (options.tags) return "";
  // The tags already ask; the contract's colour fallback and its "transparency" negatives would undo them.
  if (options.nativeTransparentPng && options.transparencyTags) return "";
  const matteInstruction = spriteChromaMatteInstruction(options.matte);
  return options.nativeTransparentPng
    ? `MANDATORY BACKGROUND CONTRACT: output native transparency with no backdrop. If the provider cannot return alpha transparency, ${matteInstruction}.`
    : `MANDATORY BACKGROUND CONTRACT: ${matteInstruction}.`;
}

function rgbDistance(a: RgbColor, b: RgbColor): number {
  return Math.hypot(a.red - b.red, a.green - b.green, a.blue - b.blue);
}

function medianNumber(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? fallback;
}

function percentile(values: number[], ratio: number, fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.max(0, Math.min(sorted.length - 1, Math.round((sorted.length - 1) * ratio)));
  return sorted[index] ?? fallback;
}

type MatteAnalysis = {
  color: RgbColor;
  confidence: number;
  variation: number;
  alreadyTransparent: boolean;
};

/** A see-through background already: a tenth of the picture is see-through, or a little of it is and some of
 *  that reaches the border (a cut-out with a soft edge, not a stray pixel). */
function hasTransparentBackground(rgba: Buffer, width: number, height: number, channels: number): boolean {
  const pixelCount = width * height;
  let transparentPixels = 0;
  for (let pixelIndex = 0; pixelIndex < pixelCount; pixelIndex++) {
    if ((rgba[pixelIndex * channels + 3] ?? 255) < 245) transparentPixels += 1;
  }
  let transparentBorderPixels = 0;
  let borderPixels = 0;
  const countBorderAlpha = (pixelIndex: number) => {
    borderPixels += 1;
    if ((rgba[pixelIndex * channels + 3] ?? 255) < 245) transparentBorderPixels += 1;
  };
  for (let xPos = 0; xPos < width; xPos++) {
    countBorderAlpha(xPos);
    if (height > 1) countBorderAlpha((height - 1) * width + xPos);
  }
  for (let yPos = 1; yPos < height - 1; yPos++) {
    countBorderAlpha(yPos * width);
    if (width > 1) countBorderAlpha(yPos * width + width - 1);
  }
  const transparentRatio = transparentPixels / Math.max(1, pixelCount);
  const transparentBorderRatio = transparentBorderPixels / Math.max(1, borderPixels);
  return (
    transparentRatio >= 0.1 || (transparentPixels >= Math.max(8, pixelCount * 0.0025) && transparentBorderRatio >= 0.02)
  );
}

/** Whether a picture already has a see-through background, by the test the matte cleanup uses to leave a
 *  picture as it is. */
export async function hasSpriteTransparency(input: Buffer): Promise<boolean> {
  const sharp = await getSharp();
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return info.width > 0 && info.height > 0 && hasTransparentBackground(data, info.width, info.height, info.channels);
}

function analyzeBorderMatte(rgba: Buffer, width: number, height: number, channels: number): MatteAnalysis {
  const alreadyTransparent = hasTransparentBackground(rgba, width, height, channels);

  const samples: RgbColor[] = [];
  const sampleStep = Math.max(1, Math.floor(Math.min(width, height) / 256));
  const samplePixel = (pixelIndex: number) => {
    const offset = pixelIndex * channels;
    if ((rgba[offset + 3] ?? 255) <= 32) return;
    samples.push({
      red: rgba[offset] ?? 0,
      green: rgba[offset + 1] ?? 0,
      blue: rgba[offset + 2] ?? 0,
    });
  };

  for (let xPos = 0; xPos < width; xPos += sampleStep) {
    samplePixel(xPos);
    samplePixel((height - 1) * width + xPos);
  }
  for (let yPos = sampleStep; yPos < height - sampleStep; yPos += sampleStep) {
    samplePixel(yPos * width);
    samplePixel(yPos * width + width - 1);
  }

  if (samples.length === 0) {
    return {
      color: { red: 255, green: 255, blue: 255 },
      confidence: alreadyTransparent ? 1 : 0,
      variation: 0,
      alreadyTransparent,
    };
  }

  const buckets = new Map<string, RgbColor[]>();
  const bucketSize = 24;
  for (const sample of samples) {
    const key = `${Math.floor(sample.red / bucketSize)}:${Math.floor(sample.green / bucketSize)}:${Math.floor(sample.blue / bucketSize)}`;
    const bucket = buckets.get(key);
    if (bucket) bucket.push(sample);
    else buckets.set(key, [sample]);
  }

  const dominant = [...buckets.values()].sort((left, right) => right.length - left.length)[0] ?? samples;
  const seed = {
    red: medianNumber(
      dominant.map((sample) => sample.red),
      255,
    ),
    green: medianNumber(
      dominant.map((sample) => sample.green),
      255,
    ),
    blue: medianNumber(
      dominant.map((sample) => sample.blue),
      255,
    ),
  };
  const seedNeighbors = samples.filter((sample) => rgbDistance(sample, seed) <= 56);
  const color = {
    red: medianNumber(
      seedNeighbors.map((sample) => sample.red),
      seed.red,
    ),
    green: medianNumber(
      seedNeighbors.map((sample) => sample.green),
      seed.green,
    ),
    blue: medianNumber(
      seedNeighbors.map((sample) => sample.blue),
      seed.blue,
    ),
  };
  const distances = samples.map((sample) => rgbDistance(sample, color));
  const variation = percentile(
    seedNeighbors.map((sample) => rgbDistance(sample, color)),
    0.9,
    0,
  );
  const coverageCutoff = Math.max(28, variation * 1.8 + 12);
  const coverage = distances.filter((distance) => distance <= coverageCutoff).length / samples.length;
  const confidence = clampUnit((coverage - 0.18) / 0.7);

  return { color, confidence, variation, alreadyTransparent };
}

export type SpriteMatteCleanupResult = {
  buffer: Buffer;
  confidence: number;
  matteColor: RgbColor;
  alreadyTransparent: boolean;
};

/**
 * Remove a flat border-connected matte of any color, including old white
 * sprites. A soft alpha transition and foreground-neighbor despill keep the
 * original matte from surviving as a pale or colored fringe.
 */
export async function removeUniformSpriteBackgroundPng(
  input: Buffer,
  cleanupStrength = 35,
): Promise<SpriteMatteCleanupResult> {
  const sharp = await getSharp();
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (!info.width || !info.height) {
    return {
      buffer: await sharp(input).png().toBuffer(),
      confidence: 0,
      matteColor: { red: 255, green: 255, blue: 255 },
      alreadyTransparent: false,
    };
  }

  const rgba = Buffer.from(data);
  const width = info.width;
  const height = info.height;
  const channels = info.channels;
  const pixelCount = width * height;
  const analysis = analyzeBorderMatte(rgba, width, height, channels);
  if (analysis.alreadyTransparent) {
    return {
      buffer: await sharp(rgba, { raw: { width, height, channels } }).png().toBuffer(),
      confidence: 1,
      matteColor: analysis.color,
      alreadyTransparent: true,
    };
  }

  const strength = Math.max(0, Math.min(100, cleanupStrength));
  const hardCutoff = Math.max(12, Math.min(48, 12 + analysis.variation * 1.4 + strength * 0.12));
  const softCutoff = hardCutoff + 30 + strength * 0.28;
  const haloCutoff = softCutoff + 24 + strength * 0.12;
  const matteMask = new Uint8Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  let queueStart = 0;
  let queueEnd = 0;

  const pixelOffset = (pixelIndex: number) => pixelIndex * channels;
  const readPixel = (pixelIndex: number, source: Buffer = rgba): RgbColor => {
    const offset = pixelOffset(pixelIndex);
    return {
      red: source[offset] ?? 0,
      green: source[offset + 1] ?? 0,
      blue: source[offset + 2] ?? 0,
    };
  };
  const matteDistance = (pixelIndex: number) => rgbDistance(readPixel(pixelIndex), analysis.color);
  const isMatteCandidate = (pixelIndex: number, cutoff = softCutoff) => {
    const offset = pixelOffset(pixelIndex);
    if ((rgba[offset + 3] ?? 255) <= 4) return true;
    return matteDistance(pixelIndex) <= cutoff;
  };
  const enqueueMatte = (pixelIndex: number) => {
    if (matteMask[pixelIndex] || !isMatteCandidate(pixelIndex)) return;
    matteMask[pixelIndex] = 1;
    queue[queueEnd++] = pixelIndex;
  };

  for (let xPos = 0; xPos < width; xPos++) {
    enqueueMatte(xPos);
    enqueueMatte((height - 1) * width + xPos);
  }
  for (let yPos = 0; yPos < height; yPos++) {
    enqueueMatte(yPos * width);
    enqueueMatte(yPos * width + width - 1);
  }

  // A chroma backdrop can be completely enclosed by the subject — for
  // example, the negative space between an arm and the torso. Border-only
  // flood filling leaves those pockets behind. The selected matte is a
  // saturated color chosen to avoid the character, so exact interior chroma
  // pixels are safe additional flood-fill seeds. Keep neutral/white legacy
  // mattes border-connected so pale costume details remain intact.
  const matteChannels = [analysis.color.red, analysis.color.green, analysis.color.blue];
  const matteSaturation = Math.max(...matteChannels) - Math.min(...matteChannels);
  const matteHighChannels = matteChannels
    .map((channel, index) => ({ channel, index }))
    .filter(({ channel }) => channel >= Math.max(...matteChannels) - 48)
    .map(({ index }) => index);
  const matteLowChannels = matteChannels
    .map((channel, index) => ({ channel, index }))
    .filter(({ channel }) => channel <= Math.min(...matteChannels) + 48)
    .map(({ index }) => index);
  const chromaDominance = (color: RgbColor) => {
    const channels = [color.red, color.green, color.blue];
    const high = Math.min(...matteHighChannels.map((index) => channels[index] ?? 0));
    const low =
      matteLowChannels.reduce((sum, index) => sum + (channels[index] ?? 0), 0) / Math.max(1, matteLowChannels.length);
    return high - low;
  };
  const chromaExcess = (color: RgbColor) => {
    const channels = [color.red, color.green, color.blue];
    const high = Math.min(...matteHighChannels.map((index) => channels[index] ?? 0));
    const low = Math.max(...matteLowChannels.map((index) => channels[index] ?? 0));
    return high - low;
  };
  const matteChromaDominance = chromaDominance(analysis.color);
  const chromaTolerance = 16;
  const isMatteShade = (color: RgbColor, dominance: number) => {
    const scale = clampUnit(dominance / matteChromaDominance);
    // A small neutral offset changes all three channels together.
    return (
      Math.abs(color.red - analysis.color.red * scale) <= chromaTolerance &&
      Math.abs(color.green - analysis.color.green * scale) <= chromaTolerance &&
      Math.abs(color.blue - analysis.color.blue * scale) <= chromaTolerance
    );
  };
  if (matteSaturation >= 120) {
    for (let pixelIndex = 0; pixelIndex < pixelCount; pixelIndex++) {
      if (matteMask[pixelIndex] || matteDistance(pixelIndex) > hardCutoff) continue;
      matteMask[pixelIndex] = 1;
      queue[queueEnd++] = pixelIndex;
    }
  }

  while (queueStart < queueEnd) {
    const pixelIndex = queue[queueStart++]!;
    const xPos = pixelIndex % width;
    const yPos = Math.floor(pixelIndex / width);
    if (xPos > 0) enqueueMatte(pixelIndex - 1);
    if (xPos < width - 1) enqueueMatte(pixelIndex + 1);
    if (yPos > 0) enqueueMatte(pixelIndex - width);
    if (yPos < height - 1) enqueueMatte(pixelIndex + width);
  }

  const forEachNeighbor = (index: number, visit: (neighbor: number) => void) => {
    const x = index % width;
    const y = Math.floor(index / width);
    for (let row = Math.max(0, y - 1); row <= Math.min(height - 1, y + 1); row++) {
      for (let col = Math.max(0, x - 1); col <= Math.min(width - 1, x + 1); col++) {
        const neighbor = row * width + col;
        if (neighbor !== index) visit(neighbor);
      }
    }
  };

  /** chromaExcess of every original pixel. Stays empty on a neutral matte. */
  const tint = new Uint8Array(matteSaturation >= 120 ? pixelCount : 0);
  for (let i = 0; i < tint.length; i++) {
    let high = 255;
    let low = 0;
    for (const channel of matteHighChannels) high = Math.min(high, data[i * channels + channel]!);
    for (const channel of matteLowChannels) low = Math.max(low, data[i * channels + channel]!);
    tint[i] = Math.max(0, high - low);
  }

  const chromaCleanupRadius = matteSaturation >= 120 ? 16 : 0;
  const matteProximity = new Uint8Array(pixelCount);
  if (chromaCleanupRadius > 0) {
    const proximityQueue = new Int32Array(pixelCount);
    let proximityStart = 0;
    let proximityEnd = 0;
    for (let pixelIndex = 0; pixelIndex < pixelCount; pixelIndex++) {
      if (!matteMask[pixelIndex]) continue;
      matteProximity[pixelIndex] = 1;
      proximityQueue[proximityEnd++] = pixelIndex;
    }

    while (proximityStart < proximityEnd) {
      const pixelIndex = proximityQueue[proximityStart++]!;
      const distance = matteProximity[pixelIndex] ?? 0;
      if (distance > chromaCleanupRadius) continue;
      forEachNeighbor(pixelIndex, (sampleIndex) => {
        if (matteProximity[sampleIndex]) return;
        matteProximity[sampleIndex] = distance + 1;
        proximityQueue[proximityEnd++] = sampleIndex;
      });
    }
  }

  const findForegroundNeighborColor = (pixelIndex: number) => {
    const xPos = pixelIndex % width;
    const yPos = Math.floor(pixelIndex / width);
    const samples: Array<RgbColor & { distance: number; weight: number }> = [];

    for (let radius = 1; radius <= 6; radius++) {
      for (let yOffset = -radius; yOffset <= radius; yOffset++) {
        const sampleY = yPos + yOffset;
        if (sampleY < 0 || sampleY >= height) continue;
        for (let xOffset = -radius; xOffset <= radius; xOffset++) {
          if (Math.max(Math.abs(xOffset), Math.abs(yOffset)) !== radius) continue;
          const sampleX = xPos + xOffset;
          if (sampleX < 0 || sampleX >= width) continue;
          const sampleIndex = sampleY * width + sampleX;
          if (matteMask[sampleIndex]) continue;
          const sampleOffset = pixelOffset(sampleIndex);
          const alpha = rgba[sampleOffset + 3] ?? 255;
          if (alpha <= 32) continue;
          const weight = alpha / 255 / Math.max(1, Math.hypot(xOffset, yOffset));
          samples.push({
            red: rgba[sampleOffset] ?? 0,
            green: rgba[sampleOffset + 1] ?? 0,
            blue: rgba[sampleOffset + 2] ?? 0,
            distance: matteDistance(sampleIndex),
            weight,
          });
        }
      }
    }

    const maxDistance = samples.reduce((maximum, sample) => Math.max(maximum, sample.distance), 0);
    const foregroundSamples = samples.filter((sample) => sample.distance >= maxDistance - 28);
    let redTotal = 0;
    let greenTotal = 0;
    let blueTotal = 0;
    let weightTotal = 0;
    for (const sample of foregroundSamples) {
      redTotal += sample.red * sample.weight;
      greenTotal += sample.green * sample.weight;
      blueTotal += sample.blue * sample.weight;
      weightTotal += sample.weight;
    }
    if (weightTotal === 0) return null;
    return {
      red: redTotal / weightTotal,
      green: greenTotal / weightTotal,
      blue: blueTotal / weightTotal,
    };
  };

  const findNearestForegroundDistance = (pixelIndex: number) => {
    const xPos = pixelIndex % width;
    const yPos = Math.floor(pixelIndex / width);
    for (let radius = 1; radius <= 6; radius++) {
      for (let yOffset = -radius; yOffset <= radius; yOffset++) {
        const sampleY = yPos + yOffset;
        if (sampleY < 0 || sampleY >= height) continue;
        for (let xOffset = -radius; xOffset <= radius; xOffset++) {
          if (Math.max(Math.abs(xOffset), Math.abs(yOffset)) !== radius) continue;
          const sampleX = xPos + xOffset;
          if (sampleX < 0 || sampleX >= width) continue;
          const sampleIndex = sampleY * width + sampleX;
          if (matteMask[sampleIndex]) continue;
          const sampleOffset = pixelOffset(sampleIndex);
          if ((rgba[sampleOffset + 3] ?? 255) <= 32) continue;
          const sampleColor = readPixel(sampleIndex);
          if (matteDistance(sampleIndex) <= haloCutoff || chromaExcess(sampleColor) > 8) continue;
          return radius;
        }
      }
    }
    return null;
  };

  // A solid trim can share the key's hue. Only treat a uniform edge as spill if the
  // original ink next to it explains the color. Use the original pixels on both sides.
  const isMixedEdge = (pixelIndex: number, color: RgbColor, coverage: number) => {
    const x = pixelIndex % width;
    const y = Math.floor(pixelIndex / width);
    let hasForeground = false;
    let varyingSpill = false;
    let matchesInk = false;
    for (let row = Math.max(0, y - 6); row <= Math.min(height - 1, y + 6); row++) {
      for (let col = Math.max(0, x - 6); col <= Math.min(width - 1, x + 6); col++) {
        const sample = row * width + col;
        if (sample === pixelIndex || matteProximity[sample]! < 2 || (data[pixelOffset(sample) + 3] ?? 255) <= 32)
          continue;
        const inside = readPixel(sample, data);
        const excess = tint[sample]!;
        const radius = Math.max(Math.abs(row - y), Math.abs(col - x));
        if (radius <= 2) {
          const difference = rgbDistance(inside, color);
          if (matteProximity[sample] === 2 && excess > 8 && difference > chromaTolerance) varyingSpill = true;
          if (matteProximity[sample]! > 2 && radius === 1 && difference <= chromaTolerance) return false;
        }
        if (excess > 8) continue;
        hasForeground = true;
        const expected = {
          red: inside.red * coverage + analysis.color.red * (1 - coverage),
          green: inside.green * coverage + analysis.color.green * (1 - coverage),
          blue: inside.blue * coverage + analysis.color.blue * (1 - coverage),
        };
        if (rgbDistance(color, expected) <= chromaTolerance) matchesInk = true;
      }
    }
    if (matchesInk) return true;
    if (!hasForeground) return false;
    if (varyingSpill) return true;
    // A curve can flatten along one row or column. Follow only the same unbroken,
    // tinted outer edge, never a nearby splash across clean ink or a gap.
    const transition = Math.max(matteChromaDominance / 2, tint[pixelIndex]! + chromaTolerance);
    for (const step of [-width, width, -1, 1]) {
      for (let distance = 1; distance <= 6; distance++) {
        const sample = pixelIndex + step * distance;
        if (Math.abs(step) === 1 && Math.floor(sample / width) !== y) break;
        if (matteProximity[sample] !== 2) break;
        if (tint[sample]! <= 8) break;
        if (tint[sample]! > transition) return true;
      }
    }
    return false;
  };

  /** How much of `foreground` is left in `observed` when the matte shines through it, and how far off that blend is. */
  const matteBlend = (observed: RgbColor, foreground: RgbColor) => {
    const matte = analysis.color;
    const red = foreground.red - matte.red;
    const green = foreground.green - matte.green;
    const blue = foreground.blue - matte.blue;
    const lengthSquared = red ** 2 + green ** 2 + blue ** 2;
    if (lengthSquared <= 256) return null;
    const coverage = clampUnit(
      ((observed.red - matte.red) * red +
        (observed.green - matte.green) * green +
        (observed.blue - matte.blue) * blue) /
        lengthSquared,
    );
    const residual = Math.hypot(
      observed.red - matte.red - red * coverage,
      observed.green - matte.green - green * coverage,
      observed.blue - matte.blue - blue * coverage,
    );
    return { coverage, residual };
  };

  const unmixPixel = (offset: number, color: RgbColor, coverage: number) => {
    if (coverage <= 0.02) {
      rgba[offset + 3] = 0;
      return;
    }
    const matteWeight = 1 - coverage;
    rgba[offset] = clampByte((color.red - analysis.color.red * matteWeight) / coverage);
    rgba[offset + 1] = clampByte((color.green - analysis.color.green * matteWeight) / coverage);
    rgba[offset + 2] = clampByte((color.blue - analysis.color.blue * matteWeight) / coverage);
    // A soft matte pixel already has a coverage estimate. Cap its alpha instead of multiplying the two.
    rgba[offset + 3] = Math.min(rgba[offset + 3] ?? 255, clampByte((data[offset + 3] ?? 255) * coverage));
  };

  const despillPixel = (pixelIndex: number, matteWeight: number) => {
    if (matteWeight <= 0) return;
    const offset = pixelOffset(pixelIndex);
    const neighbor = findForegroundNeighborColor(pixelIndex);
    if (neighbor) {
      const blend = clampUnit(matteWeight * (0.72 + strength / 500));
      rgba[offset] = clampByte((rgba[offset] ?? 0) * (1 - blend) + neighbor.red * blend);
      rgba[offset + 1] = clampByte((rgba[offset + 1] ?? 0) * (1 - blend) + neighbor.green * blend);
      rgba[offset + 2] = clampByte((rgba[offset + 2] ?? 0) * (1 - blend) + neighbor.blue * blend);
      return;
    }

    const foregroundWeight = Math.max(0.14, 1 - matteWeight);
    const removableMatte = Math.min(0.86, matteWeight);
    rgba[offset] = clampByte(((rgba[offset] ?? 0) - analysis.color.red * removableMatte) / foregroundWeight);
    rgba[offset + 1] = clampByte(((rgba[offset + 1] ?? 0) - analysis.color.green * removableMatte) / foregroundWeight);
    rgba[offset + 2] = clampByte(((rgba[offset + 2] ?? 0) - analysis.color.blue * removableMatte) / foregroundWeight);
  };

  for (let pixelIndex = 0; pixelIndex < pixelCount; pixelIndex++) {
    if (!matteMask[pixelIndex]) continue;
    const offset = pixelOffset(pixelIndex);
    const originalAlpha = rgba[offset + 3] ?? 255;
    const distance = matteDistance(pixelIndex);
    const edgeCoverage = clampUnit((distance - hardCutoff) / Math.max(1, softCutoff - hardCutoff));
    const softenedCoverage = edgeCoverage * edgeCoverage * (3 - 2 * edgeCoverage);
    const outputAlpha = clampByte(originalAlpha * softenedCoverage);
    rgba[offset + 3] = outputAlpha;
    if (outputAlpha > 4) despillPixel(pixelIndex, 1 - softenedCoverage);
  }

  for (let pixelIndex = 0; pixelIndex < pixelCount; pixelIndex++) {
    if (matteMask[pixelIndex]) continue;
    if (matteSaturation >= 120 && !matteProximity[pixelIndex]) continue;
    const xPos = pixelIndex % width;
    const yPos = Math.floor(pixelIndex / width);
    let matteNeighbors = 0;
    // Chroma blends can extend the mask. For neutral mattes use a fixed four-pixel band on every side.
    const matteNeighborRadius = matteSaturation >= 120 ? 3 : 4;
    for (let yOffset = -matteNeighborRadius; yOffset <= matteNeighborRadius; yOffset++) {
      const sampleY = yPos + yOffset;
      if (sampleY < 0 || sampleY >= height) continue;
      for (let xOffset = -matteNeighborRadius; xOffset <= matteNeighborRadius; xOffset++) {
        if (xOffset === 0 && yOffset === 0) continue;
        const sampleX = xPos + xOffset;
        if (sampleX < 0 || sampleX >= width) continue;
        if (matteMask[sampleY * width + sampleX]) matteNeighbors += 1;
      }
    }

    const distance = matteDistance(pixelIndex);
    const offset = pixelOffset(pixelIndex);
    const originalAlpha = rgba[offset + 3] ?? 255;
    let foreground: RgbColor | null = null;
    let nearestForegroundDistance: number | null = null;
    if (matteSaturation >= 120) {
      const observed = readPixel(pixelIndex);
      const observedDominance = chromaDominance(observed);
      nearestForegroundDistance = observedDominance > 8 ? findNearestForegroundDistance(pixelIndex) : null;
      if (nearestForegroundDistance !== null) foreground = findForegroundNeighborColor(pixelIndex);
      const foregroundDominance = foreground ? chromaDominance(foreground) : 0;
      // Classify against the strongest non-key channel; keep the average only for linear blend estimation.
      const foregroundExcess = foreground ? chromaExcess(foreground) : 0;
      const hasChromaSpill = chromaExcess(observed) > Math.max(8, foregroundExcess + 6);

      // Teal on cyan can share the key's dominant channels. Only remove the key and its shadows
      // outright. Other colors need to fit a blend with a nearby foreground color below.
      if (hasChromaSpill && isMatteShade(observed, observedDominance)) {
        if (matteNeighbors === 0 && (nearestForegroundDistance === null || nearestForegroundDistance > 2)) {
          rgba[offset + 3] = 0;
          continue;
        }
        const foregroundCoverage = clampUnit(
          (matteChromaDominance - observedDominance) / Math.max(1, matteChromaDominance - foregroundDominance),
        );
        const matteContact = clampUnit(matteNeighbors / 40);

        if (matteContact >= 0.85) {
          rgba[offset + 3] = 0;
        } else if (foreground && foregroundDominance < observedDominance - 6) {
          unmixPixel(offset, observed, foregroundCoverage);
        } else {
          rgba[offset + 3] = 0;
        }
        // Classified spill remains matte contact for the next foreground edge.
        matteMask[pixelIndex] = 1;
        continue;
      }
    }

    if (matteNeighbors === 0) continue;
    foreground ??= findForegroundNeighborColor(pixelIndex);
    if (foreground) {
      const blend = matteBlend(readPixel(pixelIndex), foreground);
      if (blend) {
        const { coverage: foregroundCoverage, residual } = blend;
        // A chroma blend must closely fit the key/foreground line, not merely resemble a neighboring shade.
        const projectionTolerance = matteSaturation >= 120 ? chromaTolerance : 38 + strength * 0.18;
        if (foregroundCoverage < 0.995 && residual <= projectionTolerance) {
          rgba[offset] = clampByte(foreground.red);
          rgba[offset + 1] = clampByte(foreground.green);
          rgba[offset + 2] = clampByte(foreground.blue);
          rgba[offset + 3] = clampByte(originalAlpha * foregroundCoverage);
          // On neutral backgrounds ordinary shading can fit the blend too. Keep the original edge fixed.
          if (matteSaturation >= 120 && foregroundCoverage < 0.9) matteMask[pixelIndex] = 1;
          continue;
        }
      }
    }

    if (distance > haloCutoff) continue;
    const similarity = 1 - clampUnit((distance - softCutoff) / Math.max(1, haloCutoff - softCutoff));
    const cleanupWeight = similarity * clampUnit(matteNeighbors / 5) * (0.28 + strength / 260);
    despillPixel(pixelIndex, cleanupWeight);
    rgba[offset + 3] = clampByte(originalAlpha * (1 - cleanupWeight * 0.28));
  }

  if (matteSaturation >= 120) {
    // A noisy matte can fade over several pixels between strands. Trace that fade from the original
    // boundary, stopping at clean ink. A solid strip of the same hue is not evidence of a fade.
    const fringe = new Uint8Array(pixelCount);
    let start = 0;
    let end = 0;
    const traceFringe = (index: number, seed: boolean) => {
      if (fringe[index] || matteProximity[index]! < 2) return;
      const color = readPixel(index, data);
      const own = tint[index]!;
      if (own <= 8 || (seed && own < matteChromaDominance / 2)) return;
      let similar = 0;
      let continues = false;
      let fades = false;
      let stronger = matteProximity[index] === 2;
      forEachNeighbor(index, (neighbor) => {
        if (matteProximity[neighbor]! < 2) return;
        const sample = readPixel(neighbor, data);
        const difference = rgbDistance(color, sample);
        if (difference <= chromaTolerance / 2) {
          similar++;
          // The last pixel of a stripe has only one neighbor of its color.
          const beyond = neighbor + (neighbor - index);
          if (
            matteProximity[beyond]! >= 2 &&
            Math.abs((beyond % width) - (index % width)) <= 2 &&
            difference + rgbDistance(sample, readPixel(beyond, data)) <= chromaTolerance / 2
          )
            continues = true;
        }
        const excess = tint[neighbor]!;
        if (excess > 8 && excess < own - chromaTolerance) fades = true;
        if (excess > own + chromaTolerance) stronger = true;
      });
      // Keep solid fabric and narrow trim, even if a soft edge touches them.
      // A fade needs stronger tint on the way out as well as weaker tint on the way in.
      const stripe = similar === 1 ? continues : similar >= 2 && !(fades && stronger);
      if (similar >= 3 || (stripe && own > matteChromaDominance / 4)) return;
      if (seed && !fades) return;
      fringe[index] = 1;
      queue[end++] = index;
    };
    // Start beside the original matte. A blend that recovered a key-colored subject cannot start a trail.
    for (let i = 0; i < pixelCount; i++) {
      if (matteProximity[i] === 2 && (!matteMask[i] || chromaExcess(readPixel(i)) <= 8)) traceFringe(i, true);
    }
    while (start < end) forEachNeighbor(queue[start++]!, (next) => traceFringe(next, false));

    const residualDominanceFloor = 2;
    for (let pixelIndex = 0; pixelIndex < pixelCount; pixelIndex++) {
      if (!matteProximity[pixelIndex]) continue;
      const offset = pixelOffset(pixelIndex);
      const originalAlpha = rgba[offset + 3] ?? 255;
      if (originalAlpha <= 4) continue;

      const color = readPixel(pixelIndex);
      if (chromaExcess(color) <= 8) continue;
      const residualDominance = chromaDominance(color);
      if (!isMatteShade(color, residualDominance)) {
        const proximity = matteProximity[pixelIndex]!;
        const edge = proximity === 1 || (proximity === 2 && !matteMask[pixelIndex]);
        if (!edge && !fringe[pixelIndex]) continue;
        const observed = readPixel(pixelIndex, data);
        const coverage = clampUnit(1 - chromaDominance(observed) / matteChromaDominance);
        // Keep a recovered foreground color unless it still belongs to the noisy fade.
        if (fringe[pixelIndex] || (edge && isMixedEdge(pixelIndex, observed, coverage))) {
          unmixPixel(offset, observed, coverage);
          continue;
        }
        // Only the original matte and its already softened halo can lose residual tint without a fade.
        const softenedHalo =
          originalAlpha < (data[offset + 3] ?? 255) && rgbDistance(observed, analysis.color) <= haloCutoff;
        if (proximity !== 1 && !softenedHalo) continue;
      }

      const spillAmount = residualDominance - residualDominanceFloor;
      const channels = [color.red, color.green, color.blue];
      for (const channelIndex of matteHighChannels) {
        channels[channelIndex] = clampByte((channels[channelIndex] ?? 0) - spillAmount);
      }
      rgba[offset] = channels[0] ?? 0;
      rgba[offset + 1] = channels[1] ?? 0;
      rgba[offset + 2] = channels[2] ?? 0;

      const matteFraction = clampUnit(spillAmount / Math.max(1, matteChromaDominance - residualDominanceFloor));
      rgba[offset + 3] = clampByte(originalAlpha * (1 - matteFraction));
    }

    // A closed gap between fingers or strands can hold no pure matte pixel, so nothing above finds it. There the tint
    // is a small peak, and taking the matte out of its middle leaves a color that is already right beside it. A gem or
    // a stripe leaves a color of its own.
    // ponytail: a small gem in the color that a gap would have there still reads as one, and a tinted detail that touches
    // a gap loses its tint like an outline. The upgrade path is passing in the character's described colors.
    // Farther from its strongest pixel than this, a tinted spot is more often a painted stripe than a gap.
    const gapReach = 32;
    const judged = new Uint8Array(pixelCount);
    for (let peak = 0; peak < pixelCount; peak++) {
      const peakTint = tint[peak]!;
      // Weaker tint is hard to see, and painted shading has it too.
      if (judged[peak] || peakTint < 40 || matteProximity[peak] === 1) continue;
      const isCore = (index: number) => tint[index]! > peakTint / 2;
      const gap = [peak];
      const seen = new Set(gap);
      let closed = true;
      for (let i = 0; i < gap.length && closed; i++) {
        const index = gap[i]!;
        const core = isCore(index);
        if (core) judged[index] = 1;
        const xOffset = (index % width) - (peak % width);
        const yOffset = Math.floor(index / width) - Math.floor(peak / width);
        if (Math.max(Math.abs(xOffset), Math.abs(yOffset)) > gapReach) {
          if (core) closed = false;
          continue;
        }
        forEachNeighbor(index, (next) => {
          // This is not the peak, or the gap is open and the passes above own its edge.
          if (tint[next]! > peakTint || (core && matteProximity[next] === 1)) closed = false;
          if (seen.has(next) || tint[next]! <= 8 || matteProximity[next] === 1) return;
          // Follow the fade down to clean ink, but not up into another tinted detail.
          if (!isCore(next) && tint[next]! > tint[index]!) return;
          seen.add(next);
          gap.push(next);
        });
      }
      if (!closed) continue;

      const rim: number[] = [];
      const beyond: number[] = [];
      let ring = gap;
      for (let reach = 1; reach <= 3; reach++) {
        const outer: number[] = [];
        for (const index of ring) {
          forEachNeighbor(index, (next) => {
            if (seen.has(next) || tint[next]! > 8 || matteProximity[next] === 1) return;
            seen.add(next);
            outer.push(next);
            (reach === 1 ? rim : beyond).push(next);
          });
        }
        ring = outer;
      }
      // An iris goes around its pupil and a gem around its highlight. A gap has nothing inside it.
      const core = new Set(gap.filter(isCore));
      const isInside = (index: number) =>
        !core.has(index) &&
        [-width, -1, 1, width].every((step) => {
          for (let distance = 1; distance <= gapReach * 2; distance++)
            if (core.has(index + step * distance)) return true;
          return false;
        });
      if (gap.some(isInside) || rim.some(isInside)) continue;

      /** The colors of these pixels, with near duplicates left out. */
      const colorsOf = (indexes: number[]) => {
        const colors = new Map<number, RgbColor>();
        for (const index of indexes) {
          const color = readPixel(index, data);
          colors.set(((color.red >> 2) << 12) | ((color.green >> 2) << 6) | (color.blue >> 2), color);
        }
        return [...colors.values()];
      };
      const besideColors = colorsOf([...rim, ...beyond]);
      // The first clean pixel can still hold a little of the gap, so the ones after it give the color to restore.
      const beyondColors = colorsOf(beyond);
      const bestBlend = (index: number, colors: RgbColor[]) => {
        const observed = readPixel(index, data);
        let best = { coverage: 1, residual: Infinity };
        for (const color of colors) {
          const blend = matteBlend(observed, color);
          if (blend && blend.residual < best.residual) best = blend;
        }
        return best;
      };
      // In a small gap the ink line at its edge mixes in too, so each color also counts half darkened by the darkest one.
      const white = { red: 255, green: 255, blue: 255 };
      const ink = besideColors.reduce((dark, color) => (rgbLuma(color) < rgbLuma(dark) ? color : dark), white);
      const inkedColors = besideColors.map((color) => ({
        red: (color.red + ink.red) / 2,
        green: (color.green + ink.green) / 2,
        blue: (color.blue + ink.blue) / 2,
      }));
      const mixes = [...besideColors, ...inkedColors];
      const blends = [...core].map((index) => bestBlend(index, mixes));
      const middle = blends.sort((left, right) => left.coverage - right.coverage).slice(0, Math.ceil(core.size / 2));
      // How much of the backdrop shows, for the middle as a whole: single pixels of a small gap vary too much.
      const strength = 1 - middle[Math.floor(middle.length / 2)]!.coverage;
      // Where little of it shows, a gap still ends at the edge of a finger. A painted shimmer fades out slowly.
      const hasHardEdge = () => {
        const drops = [...core].map((index) => {
          let drop = 0;
          forEachNeighbor(index, (next) => {
            if (!core.has(next)) drop = Math.max(drop, tint[index]! - tint[next]!);
          });
          return drop;
        });
        return medianNumber(drops.filter(Boolean), 0) >= peakTint * 0.4;
      };
      const isStrong = strength >= 0.35 || (strength >= 0.3 && hasHardEdge());
      const backdrop = isStrong ? middle.filter(({ residual }) => residual <= 9) : [];
      // An outline hides the color beside the gap. Strong backdrop with only dark ink mixed in needs no comparison.
      const peakColor = readPixel(peak, data);
      const isOutlined = peakTint >= matteChromaDominance * 0.6 && isMatteShade(peakColor, chromaDominance(peakColor));
      if (!isOutlined && backdrop.length <= middle.length * 0.6) continue;
      for (const index of [...gap, ...rim]) {
        const observed = readPixel(index, data);
        const isRim = tint[index]! <= 8;
        let blend = bestBlend(index, beyondColors);
        // The gap can also lie in a band as thin as its rim.
        if (!isRim && blend.residual > chromaTolerance) blend = bestBlend(index, mixes);
        // A color of its own is not a mix with the colors beside it. Clean ink stays, and a tinted outline loses its tint.
        const isMix = blend.residual <= chromaTolerance;
        if (isRim && !isMix) continue;
        const tintCoverage = 1 - tint[index]! / matteChromaDominance;
        unmixPixel(pixelOffset(index), observed, isMix ? Math.min(blend.coverage, tintCoverage) : tintCoverage);
      }
    }
  }

  return {
    buffer: await sharp(rgba, { raw: { width, height, channels: 4 } })
      .png()
      .toBuffer(),
    confidence: analysis.confidence,
    matteColor: analysis.color,
    alreadyTransparent: false,
  };
}

function rgbLuma(color: RgbColor): number {
  return color.red * 0.2126 + color.green * 0.7152 + color.blue * 0.0722;
}

function rgbSpread(color: RgbColor): number {
  return Math.max(color.red, color.green, color.blue) - Math.min(color.red, color.green, color.blue);
}

async function softenBackgroundRemoverMask(
  originalInput: Buffer,
  aiOutput: Buffer,
  cleanupStrength = 35,
): Promise<Buffer> {
  const strength = Math.max(0, Math.min(100, cleanupStrength));
  if (strength >= 99) return aiOutput;

  const sharp = await getSharp();
  const original = await sharp(originalInput).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (!original.info.width || !original.info.height) return aiOutput;

  const width = original.info.width;
  const height = original.info.height;
  const pixelCount = width * height;
  const originalRgba = Buffer.from(original.data);
  const originalChannels = original.info.channels;
  const ai = await sharp(aiOutput)
    .ensureAlpha()
    .resize(width, height, { fit: "fill" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const outputRgba = Buffer.from(ai.data);
  const outputChannels = ai.info.channels;
  const transparentAlpha = 16 + ((100 - strength) / 100) * 18;
  const backgroundMask = new Uint8Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  let queueStart = 0;
  let queueEnd = 0;

  const originalOffset = (pixelIndex: number) => pixelIndex * originalChannels;
  const outputOffset = (pixelIndex: number) => pixelIndex * outputChannels;
  const outputAlpha = (pixelIndex: number) => outputRgba[outputOffset(pixelIndex) + 3] ?? 255;
  const isOutputTransparent = (pixelIndex: number) => outputAlpha(pixelIndex) <= transparentAlpha;

  const markBackground = (pixelIndex: number) => {
    if (backgroundMask[pixelIndex] || !isOutputTransparent(pixelIndex)) return;
    backgroundMask[pixelIndex] = 1;
    queue[queueEnd++] = pixelIndex;
  };

  for (let xPos = 0; xPos < width; xPos++) {
    markBackground(xPos);
    markBackground((height - 1) * width + xPos);
  }
  for (let yPos = 0; yPos < height; yPos++) {
    markBackground(yPos * width);
    markBackground(yPos * width + width - 1);
  }

  while (queueStart < queueEnd) {
    const pixelIndex = queue[queueStart++]!;
    const xPos = pixelIndex % width;
    const yPos = Math.floor(pixelIndex / width);
    if (xPos > 0) markBackground(pixelIndex - 1);
    if (xPos < width - 1) markBackground(pixelIndex + 1);
    if (yPos > 0) markBackground(pixelIndex - width);
    if (yPos < height - 1) markBackground(pixelIndex + width);
  }

  const hasForegroundNeighbor = (pixelIndex: number): boolean => {
    const xPos = pixelIndex % width;
    const yPos = Math.floor(pixelIndex / width);
    for (let yOffset = -2; yOffset <= 2; yOffset++) {
      const sampleY = yPos + yOffset;
      if (sampleY < 0 || sampleY >= height) continue;
      for (let xOffset = -2; xOffset <= 2; xOffset++) {
        if (xOffset === 0 && yOffset === 0) continue;
        const sampleX = xPos + xOffset;
        if (sampleX < 0 || sampleX >= width) continue;
        if (outputAlpha(sampleY * width + sampleX) >= 168) return true;
      }
    }
    return false;
  };

  const hasOriginalDetailNeighbor = (pixelIndex: number): boolean => {
    const xPos = pixelIndex % width;
    const yPos = Math.floor(pixelIndex / width);
    for (let yOffset = -2; yOffset <= 2; yOffset++) {
      const sampleY = yPos + yOffset;
      if (sampleY < 0 || sampleY >= height) continue;
      for (let xOffset = -2; xOffset <= 2; xOffset++) {
        const sampleX = xPos + xOffset;
        if (sampleX < 0 || sampleX >= width) continue;
        const offset = originalOffset(sampleY * width + sampleX);
        const alpha = originalRgba[offset + 3] ?? 255;
        if (alpha <= 8) continue;
        const color = {
          red: originalRgba[offset] ?? 255,
          green: originalRgba[offset + 1] ?? 255,
          blue: originalRgba[offset + 2] ?? 255,
        };
        if (rgbLuma(color) < 166 || rgbSpread(color) > 42) return true;
      }
    }
    return false;
  };

  const restorePixel = (pixelIndex: number, restoreWeight: number) => {
    const originalPixelOffset = originalOffset(pixelIndex);
    const outputPixelOffset = outputOffset(pixelIndex);
    const originalAlpha = originalRgba[originalPixelOffset + 3] ?? 255;
    const currentAlpha = outputRgba[outputPixelOffset + 3] ?? 255;
    const weight = clampUnit(restoreWeight);
    if (weight <= 0 || currentAlpha >= originalAlpha) return;

    outputRgba[outputPixelOffset] = clampByte(
      (outputRgba[outputPixelOffset] ?? 0) * (1 - weight) + (originalRgba[originalPixelOffset] ?? 0) * weight,
    );
    outputRgba[outputPixelOffset + 1] = clampByte(
      (outputRgba[outputPixelOffset + 1] ?? 0) * (1 - weight) + (originalRgba[originalPixelOffset + 1] ?? 0) * weight,
    );
    outputRgba[outputPixelOffset + 2] = clampByte(
      (outputRgba[outputPixelOffset + 2] ?? 0) * (1 - weight) + (originalRgba[originalPixelOffset + 2] ?? 0) * weight,
    );
    outputRgba[outputPixelOffset + 3] = clampByte(
      Math.max(currentAlpha, currentAlpha * (1 - weight) + originalAlpha * weight),
    );
  };

  const enclosedRestoreWeight = clampUnit((105 - strength) / 70);
  const edgeRestoreWeight = clampUnit((62 - strength) / 85) * 0.55;

  for (let pixelIndex = 0; pixelIndex < pixelCount; pixelIndex++) {
    if (!isOutputTransparent(pixelIndex)) continue;

    if (!backgroundMask[pixelIndex]) {
      restorePixel(pixelIndex, enclosedRestoreWeight);
      continue;
    }

    if (edgeRestoreWeight > 0 && hasForegroundNeighbor(pixelIndex) && hasOriginalDetailNeighbor(pixelIndex)) {
      restorePixel(pixelIndex, edgeRestoreWeight);
    }
  }

  return sharp(outputRgba, {
    raw: {
      width,
      height,
      channels: 4,
    },
  })
    .png()
    .toBuffer();
}

/**
 * The sprite background cleanup: the AI remover (backgroundremover) when it is the configured engine,
 * otherwise the built-in matte, with the AI remover as a second try when the matte finds no flat
 * background. Sprite generation, sprite cleanup and the avatar agents all clean pictures through this.
 * `fallback` is true when the AI remover was wanted for that second try but is missing or failed.
 */
export async function removeSpriteBackgroundPng(
  input: Buffer,
  cleanupStrength = 35,
  engine: SpriteCleanupEngine = "auto",
): Promise<{ buffer: Buffer; engine: UsedSpriteCleanupEngine; fallback?: true }> {
  // A picture that is already see-through keeps its own edges: the remover would only soften good alpha. An
  // engine picked by hand still runs, since the user asked for it.
  if (engine === "auto" && (await hasSpriteTransparency(input))) {
    const sharp = await getSharp();
    return { buffer: await sharp(input).png().toBuffer(), engine: "builtin" };
  }
  const configuredEngine = engine === "auto" ? getBackgroundRemoverStatus().engine : engine;
  if (configuredEngine === "backgroundremover") {
    const aiOutput = await tryRemoveBackgroundWithBackgroundRemover(input, {
      required: true,
    });
    if (aiOutput) {
      return {
        buffer: await softenBackgroundRemoverMask(input, aiOutput, cleanupStrength),
        engine: "backgroundremover",
      };
    }
  }

  const matteOutput = await removeUniformSpriteBackgroundPng(input, cleanupStrength);
  if (configuredEngine === "builtin" || matteOutput.alreadyTransparent || matteOutput.confidence >= 0.62) {
    return { buffer: matteOutput.buffer, engine: "builtin" };
  }

  const aiOutput = await tryRemoveBackgroundWithBackgroundRemover(input, { required: false });
  if (aiOutput) {
    return {
      buffer: await softenBackgroundRemoverMask(input, aiOutput, cleanupStrength),
      engine: "backgroundremover",
    };
  }

  return { buffer: matteOutput.buffer, engine: "builtin", fallback: true };
}

/**
 * What happens to one generated sprite's background, by its own pixels:
 * - already see-through: kept exactly as it came, whatever was asked;
 * - drawn by a Model that was asked for a see-through picture but came back solid: left as it is and marked
 *   `opaque`, so the review step says so and offers the clean-up instead of changing it unasked;
 * - otherwise: the flat chroma colour is removed when `clean` is on.
 */
export async function settleSpriteBackground(
  input: Buffer,
  options: { askedForTransparency: boolean; clean: boolean; cleanupStrength: number },
): Promise<{ buffer: Buffer; opaque?: true }> {
  if (await hasSpriteTransparency(input)) return { buffer: input };
  if (options.askedForTransparency) return { buffer: input, opaque: true };
  if (!options.clean) return { buffer: input };
  return { buffer: (await removeSpriteBackgroundPng(input, options.cleanupStrength)).buffer };
}
