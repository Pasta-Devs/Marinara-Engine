// Sprite prompts
// The prompt plan for an expression or full-body sheet, a single sprite and an animated expression, and the contracts
// added after a prompt is compiled (layout, background, talking-head faces, full-body composition, references).
import {
  isOpenAIGptImageModel,
  imageConnectionMakesTransparentPicture,
  imageConnectionUsesTransparencyTags,
  normalizeSpriteExpressionKey,
  normalizeSpriteExpressionLabel,
  supportsOpenAIImageCustomSize,
  type AvatarEmotion,
  type AvatarExtraFeeling,
  type ImageGenerationDefaultsProfile,
  type ImageStyleProfileSettings,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import type { AvatarPromptOverride } from "../avatars/generation/pngtuber-variants.js";
import { compileImagePrompt } from "../image/image-prompt-compiler.js";
import {
  applySpriteBackgroundInstruction,
  selectSpriteChromaMatte,
  spriteBackgroundContract,
  type SpriteChromaMatte,
} from "../image/sprite-background.service.js";
import {
  loadPrompt,
  SPRITES_ANIMATED_PORTRAIT,
  SPRITES_EXPRESSION_SHEET,
  SPRITES_SINGLE_PORTRAIT,
  SPRITES_SINGLE_FULL_BODY,
  SPRITES_FULL_BODY_SHEET,
} from "../prompt-overrides/index.js";
import { createPromptOverridesStorage } from "../storage/prompt-overrides.storage.js";

const MAX_SPRITE_GRID_DIMENSION = 8;
const MAX_INDIVIDUAL_SPRITE_EXPRESSIONS = 8;
const MAX_ANIMATED_SPRITE_EXPRESSIONS = 16;
export const ANIMATED_EXPRESSION_ASPECT_RATIO = "9:16" as const;

type SpriteType = "expressions" | "full-body";

type SpriteExpressionReference = {
  expression?: string;
  image?: string;
};

export type SpriteCompiledPrompt = {
  prompt: string;
  negativePrompt: string;
};

export type SpriteGenerateSheetBody = {
  connectionId?: string;
  appearance?: string;
  referenceImage?: string;
  referenceImages?: string[];
  expressions?: string[];
  cols?: number;
  rows?: number;
  spriteType?: SpriteType;
  fullBodyExpressionMode?: boolean;
  noBackground?: boolean;
  cleanupStrength?: number;
  nativeTransparentPng?: boolean;
  neutralFullBodyReference?: string;
  expressionReferences?: SpriteExpressionReference[];
  promptOverrides?: AvatarPromptOverride[];
  /** Optional style-profile override for the bake (#5095); absent keeps the
   *  active-profile resolution unchanged. */
  styleProfileId?: string | null;
  /** Faces for a 2D avatar's talking head: open eyes and a closed mouth in every face. */
  talkingHeadFaces?: boolean;
  /** Ask a decision model that reads pictures whether each face shows its expression, and flag those that do not. */
  checkExpressions?: boolean;
};

export type SpriteGenerateAnimatedBody = Omit<
  SpriteGenerateSheetBody,
  "cols" | "rows" | "spriteType" | "fullBodyExpressionMode"
> & {
  durationSeconds?: number;
};

function coerceSpriteGridDimension(raw: unknown, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1) return fallback;
  return Math.min(MAX_SPRITE_GRID_DIMENSION, n);
}

export function isInvalidSpriteGridDimension(raw: unknown): boolean {
  if (raw === undefined || raw === null) return false;
  const numeric = Number(raw);
  return !Number.isFinite(numeric) || !Number.isInteger(numeric) || numeric < 1 || numeric > MAX_SPRITE_GRID_DIMENSION;
}

export type SpritePromptPlan = {
  expressions: string[];
  cols: number;
  rows: number;
  spriteType?: SpriteType;
  fullBodyExpressionMode: boolean;
  generateExpressionsIndividually: boolean;
  appearance: string;
  prompt: string;
  matte: SpriteChromaMatte;
  nativeTransparentPng: boolean;
  /** NovelAI: the see-through request is written as its transparency tags. */
  transparencyTags: boolean;
  backgroundContract: string;
  talkingHeadFaces: boolean;
  sheetWidth: number;
  sheetHeight: number;
  cellWidth: number;
  cellHeight: number;
  promptOverrides: Map<string, SpriteCompiledPrompt>;
  promptOverridesStorage: ReturnType<typeof createPromptOverridesStorage>;
};

export function spritePromptReviewId(
  kind: "sheet" | "expression",
  spriteType: string | undefined,
  label: string,
): string {
  const normalizedLabel = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9,_-]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 120);
  return `sprite:${spriteType ?? "expressions"}:${kind}:${normalizedLabel || "request"}`;
}

export function animatedSpritePromptReviewId(expression: string): string {
  return spritePromptReviewId("expression", "animated-portrait", expression);
}

/** An image connection row as far as its see-through pictures go (see imageConnectionMakesTransparentPicture). */
export type SpriteTransparencyConnection = {
  model?: string | null;
  baseUrl?: string | null;
  imageGenerationSource?: string | null;
  imageService?: string | null;
  imageTransparency?: string | null;
};

/** Ask the image service itself for a see-through sprite only when its Model draws one (its "Transparent
 *  backgrounds" setting, or a model known to). Any other Model is asked for a flat chroma colour Marinara removes. */
export function resolveSpriteNativeTransparency(
  connection: SpriteTransparencyConnection | null | undefined,
  requested: boolean,
): boolean {
  if (!requested || !connection) return false;
  const model = connection.model || "";
  const source = connection.imageGenerationSource || model;
  return imageConnectionMakesTransparentPicture({
    source,
    baseUrl: connection.baseUrl || "https://image.pollinations.ai",
    serviceHint: connection.imageService || source,
    model,
    imageTransparency:
      connection.imageTransparency === "supported" || connection.imageTransparency === "unsupported"
        ? connection.imageTransparency
        : null,
  });
}

/** Whether a see-through sprite request to this connection is written as NovelAI's transparency tags. */
export function resolveSpriteTransparencyTags(connection: SpriteTransparencyConnection | null | undefined): boolean {
  if (!connection) return false;
  const model = connection.model || "";
  const source = connection.imageGenerationSource || model;
  return imageConnectionUsesTransparencyTags({
    source,
    baseUrl: connection.baseUrl || "https://image.pollinations.ai",
    serviceHint: connection.imageService || source,
    model,
  });
}

export function resolveSpriteSheetCanvas({
  cols,
  rows,
  spriteType,
  model,
}: {
  cols: number;
  rows: number;
  spriteType?: string;
  model?: string;
}) {
  const singleFullBody = spriteType === "full-body" && cols === 1 && rows === 1;
  const preferredCellWidth = singleFullBody ? 1024 : 512;
  const preferredCellHeight = singleFullBody ? 1536 : spriteType === "full-body" ? 768 : 512;
  const requestedSheetWidth = cols * preferredCellWidth;
  const requestedSheetHeight = rows * preferredCellHeight;

  if (!isOpenAIGptImageModel(model) || (spriteType !== "full-body" && supportsOpenAIImageCustomSize(model))) {
    return {
      sheetWidth: requestedSheetWidth,
      sheetHeight: requestedSheetHeight,
      cellWidth: preferredCellWidth,
      cellHeight: preferredCellHeight,
    };
  }

  const ratio = requestedSheetWidth / Math.max(1, requestedSheetHeight);
  const sheetWidth = ratio > 1.12 ? 1536 : 1024;
  const sheetHeight = ratio > 1.12 ? 1024 : ratio < 0.88 ? 1536 : 1024;

  return {
    sheetWidth,
    sheetHeight,
    cellWidth: Math.floor(sheetWidth / cols),
    cellHeight: Math.floor(sheetHeight / rows),
  };
}

export function compileSpritePrompt(
  prompt: string,
  options: {
    negativePrompt?: string;
    appearance?: string;
    styleProfiles: ImageStyleProfileSettings;
    imageDefaults?: ImageGenerationDefaultsProfile | null;
    /** Per-request style override (#5095). Absent → the compiler's existing
     *  chain (connection image defaults ?? the user's default profile), i.e.
     *  exactly today's behavior. Unknown ids degrade the same way the gallery
     *  path degrades — findImageStyleProfile simply finds nothing. */
    styleProfileId?: string | null;
  },
): SpriteCompiledPrompt {
  const requestedStyleProfileId =
    typeof options.styleProfileId === "string" && options.styleProfileId.trim()
      ? options.styleProfileId.trim().slice(0, 120)
      : undefined;
  const compiled = compileImagePrompt({
    kind: "sprite",
    prompt,
    negativePrompt: options.negativePrompt,
    userPositive: options.appearance,
    styleProfiles: options.styleProfiles,
    imageDefaults: options.imageDefaults,
    styleProfileId: requestedStyleProfileId,
  });
  return {
    prompt: compiled.prompt,
    negativePrompt: compiled.negativePrompt,
  };
}

export function resolveSpritePromptOverride(
  override: SpriteCompiledPrompt | undefined,
  fallback: SpriteCompiledPrompt,
) {
  return { value: override ?? fallback, overridden: !!override };
}

export function withSpriteSheetLayoutContract(
  prompt: SpriteCompiledPrompt,
  plan: SpritePromptPlan,
  options: { reviewedOverride?: boolean } = {},
): SpriteCompiledPrompt {
  if (plan.generateExpressionsIndividually || options.reviewedOverride) return prompt;

  const totalCells = plan.cols * plan.rows;
  const expressionList = plan.expressions.map(formatSpriteLabelForPrompt).join(", ");
  const wrongNineCellGuard =
    totalCells === 9 ? "" : " Do not return a 3x3 grid, 9 cells, or fewer cells than requested.";
  const layoutContract = [
    `MANDATORY SPRITE SHEET LAYOUT: return one ${plan.sheetWidth}x${plan.sheetHeight}px image containing exactly ${totalCells} separate cells in a strict ${plan.cols} columns by ${plan.rows} rows grid.`,
    `Each cell is exactly ${plan.cellWidth}x${plan.cellHeight}px; vertical grid cuts are every ${plan.cellWidth}px and horizontal grid cuts are every ${plan.cellHeight}px.`,
    `Fill every cell. The first ${plan.expressions.length} cells, read left-to-right then top-to-bottom, must be: ${expressionList}.`,
    `No missing cells, no extra cells, no merged cells, no blank cells, no uneven grid, and no one-large-image composition.${wrongNineCellGuard}`,
  ].join(" ");
  const negativeLayout = [
    prompt.negativePrompt,
    `missing cells, fewer than ${totalCells} cells, extra cells, merged cells, blank cells, uneven grid, one large image spanning cells`,
    totalCells === 9 ? "" : `3x3 grid, 9 cells`,
  ]
    .filter(Boolean)
    .join(", ");

  return {
    prompt: `${prompt.prompt}\n\n${layoutContract}`,
    negativePrompt: negativeLayout,
  };
}

const SPRITE_BACKGROUND_NEGATIVES =
  "white background, off-white background, gray background, checkerboard background, fake transparency, transparency grid, textured background, gradient background, scenery, floor line, cast shadow, contact shadow, color spill, visible grid lines, panel borders, separator lines";

/** The background negatives for a plan. A tag-prompted see-through request (NovelAI V5) keeps them all except the
 *  transparency terms, which would cancel its tags. */
export function spriteBackgroundNegatives(plan: Pick<SpritePromptPlan, "nativeTransparentPng" | "transparencyTags">) {
  if (!(plan.nativeTransparentPng && plan.transparencyTags)) return SPRITE_BACKGROUND_NEGATIVES;
  return SPRITE_BACKGROUND_NEGATIVES.split(", ")
    .filter((term) => !/transparen/i.test(term))
    .join(", ");
}

export function withSpriteBackgroundContract(
  prompt: SpriteCompiledPrompt,
  plan: SpritePromptPlan,
): SpriteCompiledPrompt {
  const tagged = plan.nativeTransparentPng && plan.transparencyTags;
  if (!plan.backgroundContract && !tagged) return prompt;

  return {
    prompt: plan.backgroundContract ? `${prompt.prompt}\n\n${plan.backgroundContract}` : prompt.prompt,
    negativePrompt: [prompt.negativePrompt, spriteBackgroundNegatives(plan)].filter(Boolean).join(", "),
  };
}

/** How each talking-head face looks with open eyes and closed lips. Unasked, models draw amusement, excitement,
 *  fear, grief and disgust with an open mouth, shut eyes or teeth, and can't draw vague labels such as approval
 *  or realization at all. */
export const TALKING_HEAD_FACE_LOOKS: Readonly<Record<AvatarEmotion | AvatarExtraFeeling, string>> = Object.freeze({
  neutral: "calm resting face, relaxed brows, eyes open and looking ahead, lips closed in a relaxed line",
  happy: "warm closed-lip smile with lifted cheeks, bright open eyes, relaxed brows",
  angry: "glare under lowered, drawn-together brows, lips pressed shut, tense jaw",
  sad: "brows tilted up at the inner ends, open eyes with a lowered gaze, closed mouth turned down at the corners",
  relaxed: "peaceful, content look, soft brows, calm open eyes, faint closed-lip smile",
  surprised: "eyes wide open, brows raised high, lips closed",
  curiosity: "interested look, one brow raised, head tilted slightly, attentive open eyes, lips closed",
  admiration: "eyes bright and wide with interest, brows lifted, soft closed-lip smile, looking up a little",
  amusement: "playful closed-lip grin with lifted cheeks, bright, merry open eyes, relaxed brows",
  desire:
    "wistful, longing look, soft open eyes gazing slightly aside, brows gently raised, small hopeful closed-lip smile",
  embarrassment:
    "flushed pink cheeks, open eyes glancing aside, brows raised in the middle, small awkward closed-lip smile",
  excitement: "eyes wide and sparkling, brows high, big closed-lip smile with lifted cheeks",
  gratitude: "warm thankful look, brows softly raised, open eyes slightly glistening, gentle closed-lip smile",
  optimism: "hopeful look, bright open eyes looking slightly upward, brows lifted, confident closed-lip smile",
  pride: "chin raised, self-assured open-eyed gaze, relaxed brows, satisfied closed-lip smile",
  annoyance: "flat, unimpressed stare under slightly lowered brows, eyes still fully open, lips pressed to one side",
  disapproval:
    "stern look, brows drawn together and slightly lowered, open eyes, lips pressed into a thin line, chin slightly raised",
  disgust: "nose wrinkled, brows lowered, head pulled back slightly, closed lips pulled down at one corner",
  disappointment:
    "brows tilted up at the inner ends, open eyes with a dropped gaze, closed mouth turned down, slight slump",
  grief:
    "deep sorrow, brows pulled up at the inner ends, open eyes glistening with tears, closed trembling lips turned down",
  nervousness:
    "uneasy look, brows raised and drawn together, open eyes glancing sideways, lips pressed in a tight wavy line, a bead of sweat",
  remorse:
    "guilty look, head slightly bowed, brows tilted up at the inner ends, open eyes looking down, lips pressed together",
  approval: "calm, confident look, steady open-eyed gaze, relaxed brows, small closed-lip smile",
  caring: "gentle, tender look, brows softly raised, warm open eyes, soft closed-lip smile, head tilted slightly",
  love: "affectionate soft gaze with open eyes, light blush on the cheeks, gentle closed-lip smile",
  relief: "brows relaxed and slightly raised, shoulders lowered, open eyes, soft closed-lip smile",
  confusion:
    "puzzled look, one brow raised and the other lowered, head tilted, open eyes, lips closed and pushed to one side",
  fear: "eyes very wide with the whites showing, brows raised and pulled together, lips pressed tightly shut, tense shoulders",
  realization: 'eyes widening slightly, brows lifting, lips closed, a sudden "I see" look',
});

/** A talking head's blink and talk pictures close the eyes and open the mouth of each face, so every face
 *  has to start with open eyes and a closed mouth. Unasked, models draw "happy" as a closed-eye smile and
 *  "angry" and "surprised" with an open mouth, and the swap then changes nothing. Added after the prompt is compiled,
 *  like the background contract, so the tag compiler can't drop it. The faces asked for get their look; a custom
 *  label gets none. */
export function withTalkingHeadFaceContract(
  prompt: SpriteCompiledPrompt,
  plan: Pick<SpritePromptPlan, "talkingHeadFaces"> & { expressions?: readonly string[] },
  expressions: readonly string[] = plan.expressions ?? [],
): SpriteCompiledPrompt {
  if (!plan.talkingHeadFaces) return prompt;

  const rule = `MANDATORY TALKING-HEAD FACES: in every face both eyes are fully open with the irises visible, and the lips are closed. Show each feeling with the eyebrows, the shape of the open eyes and the cheeks: a happy face smiles with open eyes and closed lips, an angry face glares under lowered brows with its lips pressed shut, and a surprised face has wide-open eyes and raised brows with a closed mouth. Never draw a closed-eye smile (^_^), a wink, eyes squeezed shut, an open-mouth laugh, gasp or shout, gritted or bared teeth, or any visible teeth. Separate blinking and talking pictures are made from these faces later.`;
  const looks = expressions.flatMap((label) => {
    const key = normalizeSpriteExpressionKey(label) as keyof typeof TALKING_HEAD_FACE_LOOKS;
    return Object.hasOwn(TALKING_HEAD_FACE_LOOKS, key)
      ? [`${formatSpriteLabelForPrompt(label)}: ${TALKING_HEAD_FACE_LOOKS[key]}`]
      : [];
  });

  return {
    prompt: [prompt.prompt, looks.length > 0 ? `${rule}\nDraw each face like this: ${looks.join("; ")}.` : rule].join(
      "\n\n",
    ),
    negativePrompt: [
      prompt.negativePrompt,
      "closed eyes, eyes shut, closed-eye smile, ^_^, winking, squinting, open mouth, parted lips, laughing, gasping, shouting, gritted teeth, bared teeth, visible teeth, tongue out",
    ]
      .filter(Boolean)
      .join(", "),
  };
}

/** A talking head's set: the same face three times in one picture, so the blink and talk pictures match it.
 *  Added after the prompt is compiled, like the other contracts, so the tag compiler can't drop it. */
export function withTalkingHeadSetContract(prompt: SpriteCompiledPrompt, face: string): SpriteCompiledPrompt {
  const key = normalizeSpriteExpressionKey(face) as keyof typeof TALKING_HEAD_FACE_LOOKS;
  const look = Object.hasOwn(TALKING_HEAD_FACE_LOOKS, key) ? `, ${TALKING_HEAD_FACE_LOOKS[key]}` : "";
  return {
    prompt: [
      prompt.prompt,
      `MANDATORY TALKING-HEAD SET: the three cells show the same character as the same picture: identical pose, head angle, framing, size, position in the cell, hair, outfit, lighting and colours. Only the eyes and the mouth differ.`,
      `Cell 1: the ${formatSpriteLabelForPrompt(face)} face${look}, both eyes fully open, lips closed.`,
      `Cell 2: exactly cell 1 with both eyes closed, relaxed eyelids as in a blink; the mouth and everything else unchanged.`,
      `Cell 3: exactly cell 1 with the mouth open as if saying a clear "ah"; the eyes and everything else unchanged.`,
    ].join("\n\n"),
    negativePrompt: [
      prompt.negativePrompt,
      "different pose in each cell, different framing in each cell, different hair in each cell, different outfit in each cell, head turned, zoomed cell",
    ]
      .filter(Boolean)
      .join(", "),
  };
}

export function withFullBodyCompositionContract(
  prompt: SpriteCompiledPrompt,
  spriteType: SpriteType | undefined,
): SpriteCompiledPrompt {
  if (spriteType !== "full-body") return prompt;

  return {
    prompt: [
      prompt.prompt,
      `MANDATORY FULL-BODY COMPOSITION: use tall, pulled-back long shots. In every requested image or sheet cell, show the complete character continuously from the top of the hair through both shoes and the soles of both feet. Keep every silhouette inside its frame with generous empty matte above the head, beside the body, and below the feet. Each character may occupy at most 76% of its image or cell height. A waist-up, knees-up, bust, portrait, close-up, cropped-leg, or missing-feet result is invalid.`,
      `Portrait reference images define identity and facial expression only. Never copy their camera distance, crop, canvas proportions, or missing lower body.`,
    ].join("\n\n"),
    negativePrompt: [
      prompt.negativePrompt,
      "waist-up, bust portrait, close-up, medium shot, cowboy shot, knees-up crop, cropped legs, cropped feet, missing feet, cut-off shoes, body outside frame, oversized character",
    ]
      .filter(Boolean)
      .join(", "),
  };
}

export function formatSpriteLabelForPrompt(label: string): string {
  return label.trim().replace(/[_-]+/g, " ");
}

export function normalizeSpriteExpression(raw: string): string {
  return normalizeSpriteExpressionLabel(raw, { fullBody: /^\s*full[_\s-]+/iu.test(raw) });
}

function buildFullBodyExpressionSheetPrompt({
  cols,
  rows,
  expressions,
  appearance,
  sheetWidth,
  sheetHeight,
  cellWidth,
  cellHeight,
}: {
  cols: number;
  rows: number;
  expressions: string[];
  appearance: string;
  sheetWidth: number;
  sheetHeight: number;
  cellWidth: number;
  cellHeight: number;
}): string {
  const cellCount = cols * rows;
  const readableExpressions = expressions.map(formatSpriteLabelForPrompt);
  const fillerCount = Math.max(0, cellCount - readableExpressions.length);

  return [
    `full-body character expression sprite sheet source image, designed to be sliced into cells,`,
    `target output canvas is ${sheetWidth}x${sheetHeight} pixels, with each cell exactly ${cellWidth}x${cellHeight} pixels,`,
    `strict ${cols} columns by ${rows} rows grid, exactly ${cellCount} equally sized tall rectangular cells,`,
    `all vertical grid cuts are evenly spaced every ${cellWidth} pixels and all horizontal grid cuts every ${cellHeight} pixels,`,
    `solid white background, thin straight borders or clean gutters separating every cell,`,
    `same character in every cell, same outfit, same proportions, same scale, consistent art style,`,
    `first ${readableExpressions.length} cells left-to-right top-to-bottom must match these facial expressions while keeping the same relaxed standing idle pose: ${readableExpressions.join(", ")},`,
    fillerCount > 0
      ? `fill the remaining ${fillerCount} cells with neutral relaxed standing idle filler sprites; filler cells are ignored after slicing,`
      : undefined,
    `${appearance},`,
    `each cell shows one complete full-body character from head to toe, centered upright, feet visible, no cropping,`,
    `the character must use no more than 78% of the cell height; leave at least 10% empty padding above the head and 12% empty padding below the feet inside every cell,`,
    `feet and shoes must be clearly above the bottom border or gutter, especially in the final row, never touching or cut by the cell edge,`,
    `keep every sprite fully inside its own cell; no hair, feet, clothing, weapons, shadows, or effects may cross into another cell,`,
    `only the face and mood change between the expression cells; body pose stays idle and relaxed,`,
    `do not create action, walking, running, attack, casting, combat, jumping, sitting, or victory poses,`,
    `leave enough whitespace around each full-body sprite so feet, hair, weapons, and hands are fully visible inside that cell,`,
    `do not make one single large full-body image, do not make a poster, comic page, collage, diagonal layout, or merged composition,`,
    `all cells same size, perfectly aligned, no overlapping, no merged cells, no blank cells,`,
    `the final image must stop after row ${rows}; do not draw bonus rows, bonus poses, or extra characters,`,
    `no text, no labels, no numbers, no captions, no watermark`,
  ]
    .filter((part): part is string => Boolean(part))
    .join(" ");
}

export type FullBodyReferenceRole =
  { kind: "neutral-full-body" } | { kind: "expression"; expression: string } | { kind: "identity" };

export function buildFullBodyReferenceContract(roles: FullBodyReferenceRole[]): string {
  if (roles.length === 0) return "";

  const instructions = roles.map((role, index) => {
    const imageNumber = index + 1;
    if (role.kind === "neutral-full-body") {
      return `Reference image ${imageNumber} is the user-approved neutral full-body design. Preserve its exact clothing, footwear, accessories, body proportions, colors, and art style.`;
    }
    if (role.kind === "expression") {
      return `Reference image ${imageNumber} is the saved portrait for the "${formatSpriteLabelForPrompt(role.expression)}" expression. Match its face, gaze, mouth, eyebrows, and emotional intensity while expanding the result into the required complete full body.`;
    }
    return `Reference image ${imageNumber} is an additional identity reference. Preserve recognizable facial and design traits without copying its crop or pose.`;
  });

  return [
    "MANDATORY REFERENCE CONTRACT:",
    ...instructions,
    "The references are source material, not a requested collage or panel layout. Output one character only, in one uninterrupted head-to-toe sprite.",
  ].join(" ");
}

export function readSpritePromptOverrides(raw: unknown): Map<string, SpriteCompiledPrompt> {
  return new Map(
    (Array.isArray(raw) ? raw : []).flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const override = item as Record<string, unknown>;
      if (typeof override.id !== "string" || typeof override.prompt !== "string") return [];
      return [
        [
          override.id,
          {
            prompt: override.prompt.trim(),
            negativePrompt: typeof override.negativePrompt === "string" ? override.negativePrompt.trim() : "",
          },
        ] as const,
      ];
    }),
  );
}

export function buildAnimatedExpressionList(body: SpriteGenerateAnimatedBody): string[] {
  const seen = new Set<string>();
  return (body.expressions ?? [])
    .slice(0, MAX_ANIMATED_SPRITE_EXPRESSIONS)
    .map((expression) => normalizeSpriteExpression(String(expression)))
    .filter((expression) => {
      if (!expression || seen.has(expression)) return false;
      seen.add(expression);
      return true;
    });
}

export function withVideoNegativePrompt(prompt: SpriteCompiledPrompt): string {
  return prompt.negativePrompt ? `${prompt.prompt}\n\nAvoid: ${prompt.negativePrompt}` : prompt.prompt;
}

export async function buildAnimatedExpressionPrompt(input: {
  promptOverridesStorage: ReturnType<typeof createPromptOverridesStorage>;
  promptOverrides: Map<string, SpriteCompiledPrompt>;
  appearance: string;
  expression: string;
  durationSeconds: number;
  noBackground: boolean;
}) {
  const prompt = await loadPrompt(input.promptOverridesStorage, SPRITES_ANIMATED_PORTRAIT, {
    appearance: input.appearance,
    expression: input.expression,
    durationSeconds: input.durationSeconds,
    aspectRatio: ANIMATED_EXPRESSION_ASPECT_RATIO,
    backgroundInstruction: input.noBackground
      ? "Use a flat clean white or transparent-looking background with no scenery, shadows, gradients, floor line, or texture behind the character."
      : "Use a simple clean portrait background that does not distract from the character.",
  });
  const override = input.promptOverrides.get(animatedSpritePromptReviewId(input.expression));
  return resolveSpritePromptOverride(override, {
    prompt,
    negativePrompt:
      "text, captions, subtitles, speech bubbles, UI, watermark, logo, extra people, multiple faces, split panel, collage, scene cut, camera shake, identity drift, changed outfit",
  }).value;
}

export async function buildSpritePromptPlan(
  db: DB,
  body: SpriteGenerateSheetBody,
  imgModel: string,
  connection?: SpriteTransparencyConnection,
): Promise<SpritePromptPlan> {
  const cols = coerceSpriteGridDimension(body.cols, 2);
  const rows = coerceSpriteGridDimension(body.rows, 3);
  const fullBodyExpressionMode = body.spriteType === "full-body" && body.fullBodyExpressionMode === true;
  let expressions = (body.expressions ?? []).slice(0, cols * rows);

  const singlePortrait = body.spriteType !== "full-body" && expressions.length === 1 && cols === 1 && rows === 1;
  const singleFullBody = body.spriteType === "full-body" && expressions.length === 1 && cols === 1 && rows === 1;
  const generateExpressionsIndividually =
    body.spriteType !== "full-body" &&
    !singlePortrait &&
    isOpenAIGptImageModel(imgModel) &&
    !supportsOpenAIImageCustomSize(imgModel);
  if (generateExpressionsIndividually && expressions.length > MAX_INDIVIDUAL_SPRITE_EXPRESSIONS) {
    expressions = expressions.slice(0, MAX_INDIVIDUAL_SPRITE_EXPRESSIONS);
  }
  const expressionList = expressions.join(", ");
  const promptOverridesStorage = createPromptOverridesStorage(db);
  const trimmedAppearance = body.appearance?.trim() || "";
  const nativeTransparentPng = resolveSpriteNativeTransparency(connection, body.nativeTransparentPng === true);
  const transparencyTags = nativeTransparentPng && resolveSpriteTransparencyTags(connection);
  const matte = selectSpriteChromaMatte(trimmedAppearance);
  const backgroundOptions = {
    matte,
    nativeTransparentPng,
    removeBackground: body.noBackground === true,
    transparencyTags,
  };
  const { sheetWidth, sheetHeight, cellWidth, cellHeight } = resolveSpriteSheetCanvas({
    cols,
    rows,
    spriteType: body.spriteType,
    model: imgModel,
  });

  let prompt = "";
  if (fullBodyExpressionMode) {
    prompt = buildFullBodyExpressionSheetPrompt({
      cols,
      rows,
      expressions,
      appearance: trimmedAppearance,
      sheetWidth,
      sheetHeight,
      cellWidth,
      cellHeight,
    });
  } else if (singleFullBody) {
    prompt = await loadPrompt(promptOverridesStorage, SPRITES_SINGLE_FULL_BODY, {
      appearance: trimmedAppearance,
      pose: expressions[0] ?? "idle",
    });
  } else if (body.spriteType === "full-body") {
    prompt = await loadPrompt(promptOverridesStorage, SPRITES_FULL_BODY_SHEET, {
      cols,
      rows,
      cellCount: cols * rows,
      poseCount: expressions.length,
      poseList: expressionList,
      appearance: trimmedAppearance,
      sheetWidth,
      sheetHeight,
      cellWidth,
      cellHeight,
    });
  } else if (singlePortrait) {
    prompt = await loadPrompt(promptOverridesStorage, SPRITES_SINGLE_PORTRAIT, {
      appearance: trimmedAppearance,
      expression: expressions[0] ?? "neutral",
    });
  } else {
    prompt = await loadPrompt(promptOverridesStorage, SPRITES_EXPRESSION_SHEET, {
      cols,
      rows,
      expressionCount: cols * rows,
      expressionList,
      appearance: trimmedAppearance,
      sheetWidth,
      sheetHeight,
      cellWidth,
      cellHeight,
    });
  }
  prompt = applySpriteBackgroundInstruction(prompt, backgroundOptions);

  return {
    expressions,
    cols,
    rows,
    spriteType: body.spriteType,
    fullBodyExpressionMode,
    generateExpressionsIndividually,
    appearance: trimmedAppearance,
    prompt,
    matte,
    nativeTransparentPng,
    transparencyTags,
    backgroundContract: spriteBackgroundContract(backgroundOptions),
    talkingHeadFaces: body.talkingHeadFaces === true && body.spriteType !== "full-body",
    sheetWidth,
    sheetHeight,
    cellWidth,
    cellHeight,
    promptOverrides: readSpritePromptOverrides(body.promptOverrides),
    promptOverridesStorage,
  };
}
