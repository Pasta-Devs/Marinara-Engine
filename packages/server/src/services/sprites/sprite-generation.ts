// Sprite generation
// Drawing a sprite sheet or one sprite per expression with an image connection, cutting a sheet into its cells,
// cleaning their backgrounds, and a talking head's face, blink and talk set.
import {
  bytesToBase64,
  type ImageGenerationDefaultsProfile,
  type ImageStyleProfileSettings,
  isImageReferenceRole,
} from "@marinara-engine/shared";
import { getImageGenTimeoutMs, getSpriteGenerationTimeoutSetting } from "../../config/runtime-config.js";
import type { DB } from "../../db/connection.js";
import { GenerationTimeoutError } from "../../lib/app-error.js";
import { logDebugOverride, logger } from "../../lib/logger.js";
import { checkPicture, pictureDataUrl, resolvePictureDecisionBackend } from "../decision/picture-decisions.js";
import {
  resolveReferenceImageConnection,
  type resolveImageConnectionFallback,
} from "../generation/media-connection-fallback.js";
import { generateImage } from "../image/image-generation.js";
import {
  resolveConnectionImageDefaults,
  resolveConnectionImageQuality,
  type ImageDefaultsConnection,
} from "../image/image-generation-defaults.js";
import { loadImageGenerationUserSettings } from "../image/image-generation-settings.js";
import { resolveImagePromptReviewSize } from "../image/image-prompt-review.js";
import { getSharp } from "../image/sharp-runtime.js";
import { requireReadableSheet, resolveSheetAppearance } from "../image/sheet-appearance.js";
import {
  applySpriteBackgroundInstruction,
  hasSpriteTransparency,
  removeSpriteBackgroundPng,
  settleSpriteBackground,
  SPRITE_CLEANUP_REVISION,
  type SpriteCleanupEngine,
  type UsedSpriteCleanupEngine,
} from "../image/sprite-background.service.js";
import {
  loadPrompt,
  SPRITES_SINGLE_PORTRAIT,
  SPRITES_SINGLE_FULL_BODY,
  hasActivePromptOverride,
} from "../prompt-overrides/index.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { extractBase64ImageData, looksLikeBase64, resolveReferenceImageBase64 } from "./sprite-files.js";
import {
  buildFullBodyReferenceContract,
  buildSpritePromptPlan,
  compileSpritePrompt,
  formatSpriteLabelForPrompt,
  normalizeSpriteExpression,
  resolveSpriteNativeTransparency,
  resolveSpritePromptOverride,
  resolveSpriteSheetCanvas,
  spritePromptReviewId,
  withFullBodyCompositionContract,
  withSpriteBackgroundContract,
  withSpriteSheetLayoutContract,
  withTalkingHeadFaceContract,
  withTalkingHeadSetContract,
  type FullBodyReferenceRole,
  type SpriteCompiledPrompt,
  type SpriteGenerateSheetBody,
  type SpritePromptPlan,
  buildSpriteTagPrompt,
} from "./sprite-prompts.js";

export type ConnectionsStorage = ReturnType<typeof createConnectionsStorage>;
/** A connection as the sprite routes read it, with its key. */
export type StoredConnection = NonNullable<Awaited<ReturnType<ConnectionsStorage["getWithKey"]>>>;

/**
 * The connection that draws a sprite request: the one `chosen` names for reference pictures when any goes along. The
 * whole request stays on one, so its sprites match.
 */
export async function resolveSpriteImageConnection(
  connections: ConnectionsStorage,
  body: SpriteGenerateSheetBody,
  chosen: StoredConnection,
): Promise<StoredConnection> {
  const pictures = [
    ...(body.referenceImages?.length ? body.referenceImages : [body.referenceImage]),
    ...(body.spriteType === "full-body" && body.fullBodyExpressionMode === true
      ? [body.neutralFullBodyReference, ...(body.expressionReferences ?? []).map((entry) => entry.image)]
      : []),
  ];
  for (const picture of pictures) {
    if (await resolveReferenceImageBase64(picture)) return resolveReferenceImageConnection(connections, chosen);
  }
  return chosen;
}

export async function getSpriteCapabilities() {
  try {
    await getSharp();
    return {
      imageProcessingAvailable: true,
      spriteGenerationAvailable: true,
      backgroundRemovalAvailable: true,
      reason: null as string | null,
    };
  } catch (error) {
    return {
      imageProcessingAvailable: false,
      spriteGenerationAvailable: false,
      backgroundRemovalAvailable: false,
      reason: error instanceof Error ? error.message : "Image processing is unavailable on this platform.",
    };
  }
}

const SPRITE_GENERATION_TIMEOUT_MS = Number(getSpriteGenerationTimeoutSetting() ?? getImageGenTimeoutMs());

export class SpriteGenerationTimeoutError extends GenerationTimeoutError {
  constructor(timeoutMs: number) {
    // The Image generation row only helps when no sprite-specific limit overrides it.
    super("Sprite generation", timeoutMs, {
      task: "sprite",
      ...(getSpriteGenerationTimeoutSetting() ? {} : { setting: "images" as const }),
    });
    this.name = "SpriteGenerationTimeoutError";
  }
}

export function withSpriteGenerationDeadline<T>(promise: Promise<T>): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  const deadline = new Promise<never>((_, reject) => {
    timeout = setTimeout(
      () => reject(new SpriteGenerationTimeoutError(SPRITE_GENERATION_TIMEOUT_MS)),
      SPRITE_GENERATION_TIMEOUT_MS,
    );
    timeout.unref?.();
  });

  return Promise.race([promise, deadline]).finally(() => {
    if (timeout) clearTimeout(timeout);
  });
}

/** A failed expression's error for the response: the provider's message without HTML tags, cut to 300 characters. */
export function failedExpressionMessage(err: unknown): string {
  const text = String((err as { message?: unknown } | null)?.message || "Generation failed");
  // One pass drops whole tags and any leftover angle bracket, so "<scr<script>ipt>" cannot leave a "<script" behind.
  return text.replace(/<[^<]*>|[<>]/g, "").slice(0, 300);
}

/**
 * Fit a finished sprite into the requested size. A see-through picture is padded with see-through bars; a solid one
 * (left as drawn, or never cleaned) with its own corner color, so a later cleanup still sees one flat background.
 */
export async function fitSpriteToSize(buffer: Buffer, width: number, height: number): Promise<Buffer> {
  const sharp = await getSharp();
  const metadata = await sharp(buffer).metadata();
  if (!metadata.width || !metadata.height || (metadata.width === width && metadata.height === height)) return buffer;
  // A clear corner means a see-through picture even when too little of it is clear for the ratio test.
  const corner = await sharp(buffer).ensureAlpha().extract({ left: 0, top: 0, width: 1, height: 1 }).raw().toBuffer();
  const clearCorner = (corner[3] ?? 255) < 245;
  const transparent = clearCorner || (await hasSpriteTransparency(buffer).catch(() => false));
  const background = transparent
    ? { r: 0, g: 0, b: 0, alpha: 0 }
    : { r: corner[0] ?? 255, g: corner[1] ?? 255, b: corner[2] ?? 255, alpha: 1 };
  return sharp(buffer).resize(width, height, { fit: "contain", background }).png().toBuffer();
}

/**
 * Marks each cell whose face does not look like its expression (`mismatch: true`), when
 * the selected decision model reads pictures. Cells are marked in place; a check that
 * cannot run marks nothing.
 */
async function flagMismatchedExpressions(
  db: Parameters<typeof resolvePictureDecisionBackend>[0],
  cells: Array<{ expression: string; base64: string; mismatch?: boolean }>,
): Promise<void> {
  const backend = await resolvePictureDecisionBackend(db);
  if (!backend) return;
  let flagged = 0;
  for (const cell of cells) {
    const picture = pictureDataUrl(cell.base64, "png");
    if (!picture) continue;
    const check = await checkPicture({
      backend,
      picture,
      lines: [{ statement: `The character's face shows this expression: ${cell.expression.replace(/[_-]+/gu, " ")}` }],
      context: "One expression sprite of a character.",
    });
    if (check && !check.passed) {
      cell.mismatch = true;
      flagged += 1;
    }
  }
  if (flagged > 0) logger.info("[sprites] %d of %d face(s) may not show their expression", flagged, cells.length);
}

/** Removes a sheet's background when asked (native transparency is preferred; a flat matte is removed when a
 *  provider cannot return alpha) and cuts it into its cells, each cleaned again on its own. Cleanup that fails
 *  keeps the picture as it is rather than failing the sheet. */
async function cutSpriteSheet(
  sheet: Buffer,
  plan: Pick<SpritePromptPlan, "cols" | "rows" | "expressions">,
  options: { clean: boolean; cleanupStrength: number; askedForTransparency?: boolean },
): Promise<{ sheetBase64: string; cells: Array<{ expression: string; base64: string; opaque?: true }> }> {
  let sheetBuffer = sheet;
  const sharp = await getSharp();
  let metadata = await sharp(sheetBuffer).metadata();
  // A sheet that came back see-through keeps its alpha. One a see-through Model drew solid is left as it is,
  // each cell marked, so the review step offers the clean-up rather than changing it unasked.
  const alreadyTransparent = await hasSpriteTransparency(sheetBuffer).catch(() => false);
  const opaque = !alreadyTransparent && options.askedForTransparency === true;
  const clean = options.clean && !alreadyTransparent && !opaque;
  if (clean) {
    try {
      sheetBuffer = (await removeSpriteBackgroundPng(sheetBuffer, options.cleanupStrength)).buffer;
      metadata = await sharp(sheetBuffer).metadata();
    } catch (bgErr) {
      logger.warn(bgErr, "Sprite background cleanup failed; continuing with original image");
      sheetBuffer = sheet;
      metadata = await sharp(sheetBuffer).metadata();
    }
  }

  const imgWidth = metadata.width ?? (plan.cols <= 2 ? 1024 : 1536);
  const imgHeight = metadata.height ?? (plan.rows <= 2 ? 1024 : 1536);
  const cellWidth = Math.floor(imgWidth / plan.cols);
  const cellHeight = Math.floor(imgHeight / plan.rows);
  const cellPromises: Promise<{ expression: string; base64: string; opaque?: true }>[] = [];
  for (let row = 0; row < plan.rows; row++) {
    for (let col = 0; col < plan.cols; col++) {
      const idx = row * plan.cols + col;
      if (idx >= plan.expressions.length) break;
      const expression = plan.expressions[idx]!;
      const left = col * cellWidth;
      const top = row * cellHeight;
      cellPromises.push(
        (async () => {
          let cellBuffer = await sharp(sheetBuffer)
            .extract({ left, top, width: cellWidth, height: cellHeight })
            .png()
            .toBuffer();
          if (clean) {
            try {
              cellBuffer = (await removeSpriteBackgroundPng(cellBuffer, options.cleanupStrength)).buffer;
            } catch (bgErr) {
              logger.warn(bgErr, 'Sprite background cleanup failed for "%s"; using the sheet crop', expression);
            }
          }
          return { expression, base64: bytesToBase64(cellBuffer), ...(opaque ? { opaque: true as const } : {}) };
        })(),
      );
    }
  }
  return { sheetBase64: bytesToBase64(sheetBuffer), cells: await Promise.all(cellPromises) };
}

/** The cells of a talking head's set, left to right: the face, then its blink and talk pictures. */
const TALKING_HEAD_SET_CELLS = ["face", "eyes-closed", "mouth-open"] as const;

/** The image connection a talking head's set is drawn with, as the avatar generator resolves it. */
export interface TalkingHeadSetConnection {
  conn: ImageDefaultsConnection & {
    apiKey?: string | null;
    imageEndpointId?: string | null;
    comfyuiWorkflow?: string | null;
  };
  fallback?: Awaited<ReturnType<typeof resolveImageConnectionFallback>>;
}

/** The prompt and sheet size of a talking head's set for one face, drawn from the appearance for an image
 *  connection that can't edit pictures. Built like the face maker's sheet (the expression sheet template, the
 *  style profile and the chroma matte it removes), with the set contract after it. */
export async function talkingHeadSetPrompt(
  db: DB,
  image: TalkingHeadSetConnection,
  request: { face: string; appearance: string },
): Promise<SpriteCompiledPrompt & { width: number; height: number }> {
  const model = image.conn.model || "";
  const face = formatSpriteLabelForPrompt(request.face);
  const body: SpriteGenerateSheetBody = {
    appearance: request.appearance,
    expressions: [face, `${face}, eyes closed`, `${face}, mouth open`],
    cols: TALKING_HEAD_SET_CELLS.length,
    rows: 1,
    spriteType: "expressions",
    noBackground: true,
    nativeTransparentPng: false,
  };
  const plan = await buildSpritePromptPlan(db, body, model, image.conn);
  const imageSettings = await loadImageGenerationUserSettings(db);
  const compiled = compileSpritePrompt(plan.prompt, {
    appearance: plan.appearance,
    spriteType: plan.spriteType,
    styleProfiles: imageSettings.styleProfiles,
    imageDefaults: resolveConnectionImageDefaults(image.conn),
  });
  const prompt = withTalkingHeadSetContract(
    withSpriteBackgroundContract(withSpriteSheetLayoutContract(compiled, plan), plan),
    request.face,
    { tags: plan.tagPrompt },
  );
  return { ...prompt, width: plan.sheetWidth, height: plan.sheetHeight };
}

/** Draws a talking head's set in one picture with `prompt` (talkingHeadSetPrompt, or the reviewed one) and
 *  cuts it into the face and its eyes-closed and mouth-open cells, each without its background (PNG). The
 *  cells are drawn separately, so they still have to be lined up with the face. */
export async function drawTalkingHeadSet(
  image: TalkingHeadSetConnection,
  request: {
    prompt: SpriteCompiledPrompt & { width: number; height: number };
    signal?: AbortSignal;
    debug: boolean;
    logLabel: string;
  },
): Promise<Record<(typeof TALKING_HEAD_SET_CELLS)[number], Buffer>> {
  const { conn } = image;
  const model = conn.model || "";
  const source = conn.imageGenerationSource || model;
  logDebugOverride(
    request.debug,
    "[debug/avatar-generation] %s set prompt (%dx%d):\n%s\nnegative: %s",
    request.logLabel,
    request.prompt.width,
    request.prompt.height,
    request.prompt.prompt,
    request.prompt.negativePrompt,
  );
  const result = await generateImage(
    source,
    conn.baseUrl || "https://image.pollinations.ai",
    conn.apiKey || "",
    conn.imageService || source,
    {
      prompt: request.prompt.prompt,
      negativePrompt: request.prompt.negativePrompt || undefined,
      model,
      width: request.prompt.width,
      height: request.prompt.height,
      transparentBackground: false,
      preserveProviderOutput: true,
      imageEndpointId: conn.imageEndpointId || undefined,
      comfyWorkflow: conn.comfyuiWorkflow || undefined,
      imageDefaults: resolveConnectionImageDefaults(conn),
      quality: resolveConnectionImageQuality(conn),
      fallback: image.fallback ?? undefined,
      signal: request.signal,
      debugMode: request.debug,
    },
  );
  const { cells } = await cutSpriteSheet(
    Buffer.from(result.base64, "base64"),
    { cols: TALKING_HEAD_SET_CELLS.length, rows: 1, expressions: [...TALKING_HEAD_SET_CELLS] },
    { clean: true, cleanupStrength: 35 },
  );
  const cell = (name: (typeof TALKING_HEAD_SET_CELLS)[number]) =>
    Buffer.from(cells.find((entry) => entry.expression === name)!.base64, "base64");
  return { face: cell("face"), "eyes-closed": cell("eyes-closed"), "mouth-open": cell("mouth-open") };
}

async function resolveFullBodyExpressionReferences(
  body: SpriteGenerateSheetBody,
  expression: string,
): Promise<{ images: string[]; roles: FullBodyReferenceRole[] }> {
  const images: string[] = [];
  const roles: FullBodyReferenceRole[] = [];
  const seen = new Set<string>();
  const addReference = async (input: string | undefined, role: FullBodyReferenceRole) => {
    const resolved = await resolveReferenceImageBase64(input);
    if (!resolved || seen.has(resolved)) return;
    seen.add(resolved);
    images.push(resolved);
    roles.push(role);
  };

  await addReference(body.neutralFullBodyReference, { kind: "neutral-full-body" });

  const normalizedExpression = normalizeSpriteExpression(expression);
  const matchingExpressionReference = (body.expressionReferences ?? []).find(
    (entry) => normalizeSpriteExpression(entry.expression ?? "") === normalizedExpression,
  );
  await addReference(matchingExpressionReference?.image, {
    kind: "expression",
    expression: normalizedExpression || expression,
  });

  const identityReferences = body.referenceImages?.length
    ? body.referenceImages
    : body.referenceImage
      ? [body.referenceImage]
      : [];
  const jobs = body.referenceRoles ?? [];
  for (const [index, reference] of identityReferences.entries()) {
    const job = jobs[index];
    await addReference(reference, isImageReferenceRole(job) ? { kind: "identity", job } : { kind: "identity" });
  }

  return { images: images.slice(0, 16), roles: roles.slice(0, 16) };
}

/** One face drawn on its own: the single-portrait template, or its tags for a tag model when it isn't customised. */
async function singlePortraitSourcePrompt(plan: SpritePromptPlan, expression: string): Promise<string> {
  if (plan.tagPrompt && !(await hasActivePromptOverride(plan.promptOverridesStorage, SPRITES_SINGLE_PORTRAIT))) {
    return buildSpriteTagPrompt({ fullBody: false, single: true, labels: [expression], appearance: plan.appearance });
  }
  const prompt = await loadPrompt(plan.promptOverridesStorage, SPRITES_SINGLE_PORTRAIT, {
    appearance: plan.appearance,
    expression,
  });
  return plan.referenceNotes ? `${prompt}\n\n${plan.referenceNotes}` : prompt;
}

async function buildIndividualFullBodyExpressionRequest({
  body,
  plan,
  expression,
  styleProfiles,
  imageDefaults,
}: {
  body: SpriteGenerateSheetBody;
  plan: SpritePromptPlan;
  expression: string;
  styleProfiles: ImageStyleProfileSettings;
  imageDefaults?: ImageGenerationDefaultsProfile | null;
}): Promise<{ prompt: SpriteCompiledPrompt; references: string[] }> {
  const readableExpression = formatSpriteLabelForPrompt(expression);
  let sourcePrompt: string;
  if (plan.tagPrompt && !(await hasActivePromptOverride(plan.promptOverridesStorage, SPRITES_SINGLE_FULL_BODY))) {
    sourcePrompt = buildSpriteTagPrompt({
      fullBody: true,
      single: true,
      labels: [expression],
      appearance: plan.appearance,
    });
  } else {
    sourcePrompt = await loadPrompt(plan.promptOverridesStorage, SPRITES_SINGLE_FULL_BODY, {
      appearance: plan.appearance,
      pose: `relaxed neutral standing pose with a clearly visible ${readableExpression} facial expression`,
    });
    sourcePrompt = `${sourcePrompt} The face must match the requested ${readableExpression} expression while the body remains in the same relaxed neutral standing pose.`;
  }
  sourcePrompt = applySpriteBackgroundInstruction(sourcePrompt, {
    matte: plan.matte,
    nativeTransparentPng: plan.nativeTransparentPng,
    removeBackground: body.noBackground === true,
    transparencyTags: plan.transparencyTags,
    tags: plan.tagPrompt,
  });

  const compiledPrompt = compileSpritePrompt(sourcePrompt, {
    appearance: plan.appearance,
    spriteType: plan.spriteType,
    styleProfiles,
    imageDefaults,
    styleProfileId: body.styleProfileId,
  });
  const reviewedPrompt = resolveSpritePromptOverride(
    plan.promptOverrides.get(spritePromptReviewId("expression", plan.spriteType, expression)),
    compiledPrompt,
  );
  const references = await resolveFullBodyExpressionReferences(body, expression);
  // A reviewed prompt is the preview's text as the user left it, its framing and reference lines included, so it is
  // sent as it is, like the sheet's: adding them again would double them and put back words the user took out.
  if (reviewedPrompt.overridden) return { prompt: reviewedPrompt.value, references: references.images };
  const referenceContract = buildFullBodyReferenceContract(references.roles);
  const fullBodyPrompt = withFullBodyCompositionContract(
    withSpriteBackgroundContract(reviewedPrompt.value, plan),
    "full-body",
    plan.fullBodyFraming,
    plan.tagPrompt,
  );

  return {
    prompt: {
      ...fullBodyPrompt,
      prompt:
        referenceContract && !plan.tagPrompt
          ? `${fullBodyPrompt.prompt}\n\n${referenceContract}`
          : fullBodyPrompt.prompt,
    },
    references: references.images,
  };
}

/** The prompts a sprite sheet request would send, for the user to review first: one per expression when each is
 *  drawn on its own, else one for the sheet. Null when no expressions remain after the grid size. */
export async function previewSpriteSheetPrompts(db: DB, request: SpriteGenerateSheetBody, conn: StoredConnection) {
  const { appearance } = await resolveSheetAppearance(createConnectionsStorage(db), request, conn);
  const body = { ...request, appearance };
  const imgModel = conn.model || "";
  const imageDefaults = resolveConnectionImageDefaults(conn);
  const imageSettings = await loadImageGenerationUserSettings(db);
  const plan = await buildSpritePromptPlan(db, body, imgModel, conn);
  if (plan.expressions.length === 0) {
    return null;
  }

  if (plan.fullBodyExpressionMode) {
    const { sheetWidth, sheetHeight } = resolveSpriteSheetCanvas({
      cols: 1,
      rows: 1,
      spriteType: "full-body",
      model: imgModel,
    });
    const items = await Promise.all(
      plan.expressions.map(async (expression) => {
        const request = await buildIndividualFullBodyExpressionRequest({
          body,
          plan,
          expression,
          styleProfiles: imageSettings.styleProfiles,
          imageDefaults,
        });
        const previewSize = resolveImagePromptReviewSize({
          connection: conn,
          prompt: request.prompt.prompt,
          width: sheetWidth,
          height: sheetHeight,
          imageDefaults,
        });
        return {
          id: spritePromptReviewId("expression", plan.spriteType, expression),
          kind: "sprite",
          title: `Full-body expression: ${expression.replace(/_/g, " ")}`,
          prompt: request.prompt.prompt,
          negativePrompt: request.prompt.negativePrompt,
          width: previewSize.width,
          height: previewSize.height,
        };
      }),
    );
    return { items };
  }

  if (plan.generateExpressionsIndividually) {
    const items = await Promise.all(
      plan.expressions.map(async (expression) => {
        let expressionPrompt = await singlePortraitSourcePrompt(plan, expression);
        expressionPrompt = applySpriteBackgroundInstruction(expressionPrompt, {
          matte: plan.matte,
          nativeTransparentPng: plan.nativeTransparentPng,
          removeBackground: body.noBackground === true,
          transparencyTags: plan.transparencyTags,
          tags: plan.tagPrompt,
        });
        const compiledPrompt = compileSpritePrompt(expressionPrompt, {
          appearance: plan.appearance,
          spriteType: plan.spriteType,
          styleProfiles: imageSettings.styleProfiles,
          imageDefaults,
          styleProfileId: body.styleProfileId,
        });
        const reviewedPrompt = resolveSpritePromptOverride(
          plan.promptOverrides.get(spritePromptReviewId("expression", plan.spriteType, expression)),
          compiledPrompt,
        );
        const finalPrompt = withTalkingHeadFaceContract(
          withSpriteBackgroundContract(reviewedPrompt.value, plan),
          plan,
          [expression],
        );
        const previewSize = resolveImagePromptReviewSize({
          connection: conn,
          prompt: finalPrompt.prompt,
          width: 1024,
          height: 1024,
          imageDefaults,
        });
        return {
          id: spritePromptReviewId("expression", plan.spriteType, expression),
          kind: "sprite",
          title: `Expression: ${expression.replace(/_/g, " ")}`,
          prompt: finalPrompt.prompt,
          negativePrompt: finalPrompt.negativePrompt,
          width: previewSize.width,
          height: previewSize.height,
        };
      }),
    );
    return { items };
  }

  const compiledPrompt = compileSpritePrompt(plan.prompt, {
    appearance: plan.appearance,
    spriteType: plan.spriteType,
    styleProfiles: imageSettings.styleProfiles,
    imageDefaults,
    styleProfileId: body.styleProfileId,
  });
  const sheetPromptId = spritePromptReviewId(
    "sheet",
    plan.spriteType,
    `${plan.cols}x${plan.rows}-${plan.expressions.join(",")}`,
  );
  const reviewedPrompt = resolveSpritePromptOverride(plan.promptOverrides.get(sheetPromptId), compiledPrompt);
  const finalPrompt = withFullBodyCompositionContract(
    withTalkingHeadFaceContract(
      withSpriteBackgroundContract(
        withSpriteSheetLayoutContract(reviewedPrompt.value, plan, {
          reviewedOverride: reviewedPrompt.overridden,
        }),
        plan,
      ),
      plan,
    ),
    plan.spriteType,
    plan.fullBodyFraming,
    plan.tagPrompt,
  );
  const previewSize = resolveImagePromptReviewSize({
    connection: conn,
    prompt: finalPrompt.prompt,
    width: plan.sheetWidth,
    height: plan.sheetHeight,
    imageDefaults,
  });
  return {
    items: [
      {
        id: sheetPromptId,
        kind: "sprite",
        title:
          plan.spriteType === "full-body"
            ? `Full-body sprites: ${plan.cols}x${plan.rows}`
            : `Expression sprites: ${plan.cols}x${plan.rows}`,
        prompt: finalPrompt.prompt,
        negativePrompt: finalPrompt.negativePrompt,
        width: previewSize.width,
        height: previewSize.height,
      },
    ],
  };
}

/** Reads what a sprite sheet request needs and returns its generation, which runs under the sprite deadline. Null
 *  when no expressions remain after the grid size. */
export async function prepareSpriteSheetGeneration(
  db: DB,
  request: SpriteGenerateSheetBody,
  conn: StoredConnection,
  connections: ConnectionsStorage,
) {
  const { appearance, fallback: imageFallback } = await resolveSheetAppearance(connections, request, conn);
  const body = { ...request, appearance };
  const cleanupStrength = Number.isFinite(body.cleanupStrength) ? Number(body.cleanupStrength) : 35;

  const imgModel = conn.model || "";
  const imgBaseUrl = conn.baseUrl || "https://image.pollinations.ai";
  const imgApiKey = conn.apiKey || "";
  const imgSource = (conn as any).imageGenerationSource || imgModel;
  const imgServiceHint = conn.imageService || imgSource;
  const imageDefaults = resolveConnectionImageDefaults(conn);
  const imageSettings = await loadImageGenerationUserSettings(db);
  const nativeTransparentPng = resolveSpriteNativeTransparency(conn, body.nativeTransparentPng === true);
  const shouldCleanBackground = body.noBackground === true || body.nativeTransparentPng === true;
  const plan = await buildSpritePromptPlan(db, body, imgModel, conn);
  if (plan.expressions.length === 0) {
    return null;
  }
  const sheetPromptId = spritePromptReviewId(
    "sheet",
    plan.spriteType,
    `${plan.cols}x${plan.rows}-${plan.expressions.join(",")}`,
  );
  const compiledSheetPrompt = compileSpritePrompt(plan.prompt, {
    appearance: plan.appearance,
    spriteType: plan.spriteType,
    styleProfiles: imageSettings.styleProfiles,
    imageDefaults,
    styleProfileId: body.styleProfileId,
  });
  const reviewedSheetPrompt = resolveSpritePromptOverride(plan.promptOverrides.get(sheetPromptId), compiledSheetPrompt);
  // A reviewed prompt is the preview's text as the user left it, its contracts included, so it is sent as it is:
  // adding them again would double them and put back words the user took out.
  const sheetPrompt = reviewedSheetPrompt.overridden
    ? reviewedSheetPrompt.value
    : withFullBodyCompositionContract(
        withTalkingHeadFaceContract(
          withSpriteBackgroundContract(withSpriteSheetLayoutContract(reviewedSheetPrompt.value, plan), plan),
          plan,
        ),
        plan.spriteType,
        plan.fullBodyFraming,
        plan.tagPrompt,
      );

  // Parse reference images to raw base64 (supports data URL, raw base64, or local avatar URL)
  const rawRefs = body.referenceImages?.length
    ? body.referenceImages
    : body.referenceImage
      ? [body.referenceImage]
      : [];
  const resolvedRefs = (await Promise.all(rawRefs.map((ref) => resolveReferenceImageBase64(ref)))).filter(
    (r): r is string => !!r,
  );
  requireReadableSheet(request.appearance, resolvedRefs);

  return async () => {
    const generated = await withSpriteGenerationDeadline(
      (async () => {
        if (plan.fullBodyExpressionMode) {
          const cells: Array<{ expression: string; base64: string; opaque?: true }> = [];
          const failedExpressions: Array<{ expression: string; error: string }> = [];
          const { sheetWidth: targetWidth, sheetHeight: targetHeight } = resolveSpriteSheetCanvas({
            cols: 1,
            rows: 1,
            spriteType: "full-body",
            model: imgModel,
          });

          for (const expression of plan.expressions) {
            try {
              const request = await buildIndividualFullBodyExpressionRequest({
                body,
                plan,
                expression,
                styleProfiles: imageSettings.styleProfiles,
                imageDefaults,
              });
              const imageResult = await generateImage(imgModel, imgBaseUrl, imgApiKey, imgServiceHint, {
                prompt: request.prompt.prompt,
                negativePrompt: request.prompt.negativePrompt || undefined,
                model: imgModel,
                width: targetWidth,
                height: targetHeight,
                referenceImage: request.references[0],
                referenceImages: request.references.length > 1 ? request.references : undefined,
                transparentBackground: nativeTransparentPng,
                preserveProviderOutput: true,
                imageEndpointId: conn.imageEndpointId || undefined,
                comfyWorkflow: conn.comfyuiWorkflow || undefined,
                imageDefaults,
                quality: resolveConnectionImageQuality(conn),
                fallback: imageFallback,
              });

              let spriteBuffer: Buffer = Buffer.from(imageResult.base64, "base64");
              // Judge the background on the picture the model drew, before any padding adds see-through bars.
              let opaque: true | undefined;
              try {
                const settled = await settleSpriteBackground(spriteBuffer, {
                  askedForTransparency: nativeTransparentPng,
                  clean: shouldCleanBackground,
                  cleanupStrength,
                });
                spriteBuffer = settled.buffer;
                opaque = settled.opaque;
              } catch (bgErr) {
                logger.warn(
                  bgErr,
                  'Full-body expression background cleanup failed for "%s"; continuing with the generated image',
                  expression,
                );
              }
              spriteBuffer = await fitSpriteToSize(spriteBuffer, targetWidth, targetHeight);

              cells.push({ expression, base64: bytesToBase64(spriteBuffer), ...(opaque ? { opaque } : {}) });
            } catch (expressionErr: any) {
              const message = failedExpressionMessage(expressionErr);
              logger.warn(expressionErr, 'Full-body expression sprite "%s" generation failed; skipping', expression);
              failedExpressions.push({ expression, error: message });
            }
          }

          if (cells.length === 0) {
            const allFailedError = new Error("All full-body expression generations failed");
            (allFailedError as Error & { failedExpressions?: typeof failedExpressions }).failedExpressions =
              failedExpressions;
            throw allFailedError;
          }

          return {
            sheetBase64: "",
            cells,
            ...(failedExpressions.length > 0 ? { failedExpressions } : {}),
          };
        }

        if (plan.generateExpressionsIndividually) {
          const cells: Array<{ expression: string; base64: string; opaque?: true }> = [];
          const failedExpressions: Array<{ expression: string; error: string }> = [];

          for (const expression of plan.expressions) {
            try {
              let expressionPrompt = await singlePortraitSourcePrompt(plan, expression);
              expressionPrompt = applySpriteBackgroundInstruction(expressionPrompt, {
                matte: plan.matte,
                nativeTransparentPng,
                removeBackground: body.noBackground === true,
                transparencyTags: plan.transparencyTags,
                tags: plan.tagPrompt,
              });
              const compiledExpressionPrompt = compileSpritePrompt(expressionPrompt, {
                appearance: plan.appearance,
                spriteType: plan.spriteType,
                styleProfiles: imageSettings.styleProfiles,
                imageDefaults,
                styleProfileId: body.styleProfileId,
              });
              const reviewedExpressionPrompt = resolveSpritePromptOverride(
                plan.promptOverrides.get(spritePromptReviewId("expression", plan.spriteType, expression)),
                compiledExpressionPrompt,
              );
              // A reviewed prompt already has its contracts (see the sheet's prompt).
              const finalExpressionPrompt = reviewedExpressionPrompt.overridden
                ? reviewedExpressionPrompt.value
                : withTalkingHeadFaceContract(
                    withSpriteBackgroundContract(reviewedExpressionPrompt.value, plan),
                    plan,
                    [expression],
                  );

              const targetSize = 1024;
              const imageResult = await generateImage(imgModel, imgBaseUrl, imgApiKey, imgServiceHint, {
                prompt: finalExpressionPrompt.prompt,
                negativePrompt: finalExpressionPrompt.negativePrompt || undefined,
                model: imgModel,
                width: targetSize,
                height: targetSize,
                referenceImage: resolvedRefs[0],
                referenceImages: resolvedRefs.length > 1 ? resolvedRefs : undefined,
                transparentBackground: nativeTransparentPng,
                preserveProviderOutput: true,
                imageEndpointId: conn.imageEndpointId || undefined,
                comfyWorkflow: conn.comfyuiWorkflow || undefined,
                imageDefaults,
                quality: resolveConnectionImageQuality(conn),
                fallback: imageFallback,
              });

              let spriteBuffer: Buffer = Buffer.from(imageResult.base64, "base64");
              // Judge the background on the picture the model drew, before any padding adds see-through bars.
              let opaque: true | undefined;
              try {
                const settled = await settleSpriteBackground(spriteBuffer, {
                  askedForTransparency: nativeTransparentPng,
                  clean: shouldCleanBackground,
                  cleanupStrength,
                });
                spriteBuffer = settled.buffer;
                opaque = settled.opaque;
              } catch (bgErr) {
                logger.warn(bgErr, "Expression sprite background cleanup failed; continuing with original image");
              }
              spriteBuffer = await fitSpriteToSize(spriteBuffer, targetSize, targetSize);

              cells.push({
                expression,
                base64: bytesToBase64(spriteBuffer),
                ...(opaque ? { opaque } : {}),
              });
            } catch (expressionErr: any) {
              const msg = failedExpressionMessage(expressionErr);
              logger.warn(expressionErr, 'Expression sprite "%s" generation failed; skipping', expression);
              failedExpressions.push({ expression, error: msg });
            }
          }

          if (cells.length === 0) {
            const allFailedError = new Error("All expression generations failed");
            (allFailedError as Error & { failedExpressions?: typeof failedExpressions }).failedExpressions =
              failedExpressions;
            throw allFailedError;
          }

          return {
            sheetBase64: "",
            cells,
            ...(failedExpressions.length > 0 ? { failedExpressions } : {}),
          };
        }

        const imageResult = await generateImage(imgModel, imgBaseUrl, imgApiKey, imgServiceHint, {
          prompt: sheetPrompt.prompt,
          negativePrompt: sheetPrompt.negativePrompt || undefined,
          model: imgModel,
          width: plan.sheetWidth,
          height: plan.sheetHeight,
          referenceImage: resolvedRefs[0],
          referenceImages: resolvedRefs.length > 1 ? resolvedRefs : undefined,
          transparentBackground: nativeTransparentPng,
          preserveProviderOutput: true,
          imageEndpointId: conn.imageEndpointId || undefined,
          comfyWorkflow: conn.comfyuiWorkflow || undefined,
          imageDefaults,
          quality: resolveConnectionImageQuality(conn),
          fallback: imageFallback,
        });

        return cutSpriteSheet(Buffer.from(imageResult.base64, "base64"), plan, {
          clean: shouldCleanBackground,
          cleanupStrength,
          askedForTransparency: nativeTransparentPng,
        });
      })(),
    );
    // Optional: a decision model that reads pictures flags faces that do not show
    // their expression, for the review step. Nothing is redrawn or held back.
    if (body.checkExpressions === true) await flagMismatchedExpressions(db, generated.cells);
    return generated;
  };
}

/** Cleans the background of generated sprite cells (base64 or data URLs) and returns them as base64 PNGs. */
export async function cleanupSpriteCells(
  cells: Array<{ expression?: string; base64?: string }>,
  cleanupStrength: number,
  cleanupEngine: SpriteCleanupEngine,
) {
  const engineCounts: Record<UsedSpriteCleanupEngine, number> = {
    backgroundremover: 0,
    builtin: 0,
  };
  const processed = await Promise.all(
    cells.map(async (cell) => {
      const base64 = extractBase64ImageData(cell.base64 ?? "");
      if (!base64 || !looksLikeBase64(base64)) {
        throw new Error(`Invalid base64 image for expression: ${cell.expression ?? "unknown"}`);
      }

      const inputBuffer = Buffer.from(base64, "base64");
      const output = await removeSpriteBackgroundPng(inputBuffer, cleanupStrength, cleanupEngine);
      engineCounts[output.engine] += 1;

      return {
        expression: cell.expression ?? "",
        base64: bytesToBase64(output.buffer),
      };
    }),
  );

  return {
    cells: processed,
    engine: cleanupEngine,
    backgroundRemoverProcessed: engineCounts.backgroundremover,
    builtinProcessed: engineCounts.builtin,
    cleanupRevision: SPRITE_CLEANUP_REVISION,
  };
}
