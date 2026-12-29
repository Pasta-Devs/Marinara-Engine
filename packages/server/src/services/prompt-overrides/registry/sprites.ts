// Registered prompt-override keys: sprite generation
//
// Sprite-sheet generation is a 4-way switch in
// services/sprites/sprite-prompts.ts. Each branch is its own
// override key so users can customise them
// independently.
import type { PromptOverrideKeyDef } from "../types.js";

// Multi-cell expression sheet

export interface SpritesExpressionSheetCtx extends Record<string, string | number | undefined> {
  cols: number;
  rows: number;
  expressionCount: number;
  expressionList: string;
  appearance: string;
  sheetWidth?: number;
  sheetHeight?: number;
  cellWidth?: number;
  cellHeight?: number;
}

export const SPRITES_EXPRESSION_SHEET: PromptOverrideKeyDef<SpritesExpressionSheetCtx> = {
  key: "sprites.expressionSheet",
  description: "Multi-cell character expression sprite sheet (the default sprite-generation flow).",
  variables: [
    { name: "cols", description: "Columns in the grid.", example: "2" },
    { name: "rows", description: "Rows in the grid.", example: "3" },
    { name: "expressionCount", description: "Total cells (cols × rows).", example: "6" },
    {
      name: "expressionList",
      description: "Expression labels in left-to-right top-to-bottom order, comma-separated.",
      example: "neutral, happy, sad, angry, surprised, embarrassed",
    },
    {
      name: "appearance",
      description: "Character appearance description.",
      example: "auburn hair, green eyes, leather jacket",
    },
    { name: "sheetWidth", description: "Target output canvas width in pixels.", example: "1024" },
    { name: "sheetHeight", description: "Target output canvas height in pixels.", example: "1024" },
    { name: "cellWidth", description: "Target width of each slice cell in pixels.", example: "256" },
    { name: "cellHeight", description: "Target height of each slice cell in pixels.", example: "256" },
  ],
  defaultBuilder: (ctx) =>
    [
      `character expression sprite sheet source image, designed to be sliced into cells,`,
      ctx.sheetWidth && ctx.sheetHeight && ctx.cellWidth && ctx.cellHeight
        ? `target output canvas is ${ctx.sheetWidth}x${ctx.sheetHeight} pixels, with each cell exactly ${ctx.cellWidth}x${ctx.cellHeight} pixels,`
        : undefined,
      `EXACTLY ${ctx.expressionCount} total portrait cells and every cell must be filled,`,
      `strict ${ctx.cols} columns by ${ctx.rows} rows grid, no extra rows, no extra columns, no extra panels,`,
      `${ctx.expressionCount} equally sized square cells arranged in one perfectly uniform grid,`,
      ctx.cellWidth && ctx.cellHeight
        ? `all vertical grid cuts are evenly spaced every ${ctx.cellWidth} pixels and all horizontal grid cuts every ${ctx.cellHeight} pixels,`
        : undefined,
      `solid white background, every cell set apart from its neighbours only by even empty background space, without any drawn line between cells,`,
      `same character in every cell, same outfit, same camera distance, same lighting, consistent art style,`,
      `expressions in reading order, left-to-right then top-to-bottom, one cell per expression: ${ctx.expressionList},`,
      `every listed expression exactly once,`,
      ctx.appearance && `${ctx.appearance},`,
      `each cell shows one head-and-shoulders portrait with the requested facial expression, centered with no cropping,`,
      `no single large portrait, no poster, no comic page, no collage, no diagonal layout, no merged composition,`,
      `all cells same size, perfectly aligned, no overlapping, no merged cells, no blank cells,`,
      `the final image stops after row ${ctx.rows}, no bonus rows, no bonus expressions, no extra characters,`,
      `no text, no labels, no numbers, no captions, no watermark`,
    ]
      .filter((part): part is string => Boolean(part))
      .join(" "),
  exampleContext: {
    cols: 2,
    rows: 3,
    expressionCount: 6,
    expressionList: "neutral, happy, sad, angry, surprised, embarrassed",
    appearance: "auburn hair, green eyes, leather jacket",
    sheetWidth: 1024,
    sheetHeight: 1536,
    cellWidth: 512,
    cellHeight: 512,
  },
};

// Single portrait (1×1, head & shoulders)
//
// Used both for explicit 1×1 portrait requests and as the GPT-Image
// fallback path that generates expressions one at a time. Same prompt
// shape, same variables — one key serves both call sites.

export interface SpritesSinglePortraitCtx extends Record<string, string | number | undefined> {
  appearance: string;
  expression: string;
}

export const SPRITES_SINGLE_PORTRAIT: PromptOverrideKeyDef<SpritesSinglePortraitCtx> = {
  key: "sprites.singlePortrait",
  description: "Single head-and-shoulders portrait sprite (1×1, also used per-expression for GPT-Image models).",
  variables: [
    {
      name: "appearance",
      description: "Character appearance description.",
      example: "auburn hair, green eyes, leather jacket",
    },
    { name: "expression", description: "Facial expression for this single image.", example: "neutral" },
  ],
  defaultBuilder: (ctx) =>
    [
      `single character portrait sprite, one character only,`,
      `head and shoulders portrait, centered in frame, no cropping,`,
      `solid white studio background,`,
      ctx.appearance && `${ctx.appearance},`,
      `facial expression: ${ctx.expression},`,
      `anime/game sprite style, consistent character design,`,
      `no grid, no panel borders, no text, no labels, no watermark`,
    ]
      .filter(Boolean)
      .join(" "),
  exampleContext: {
    appearance: "auburn hair, green eyes, leather jacket",
    expression: "neutral",
  },
};

// Animated portrait expression clip

export interface SpritesAnimatedPortraitCtx extends Record<string, string | number | undefined> {
  appearance: string;
  expression: string;
  durationSeconds: number;
  aspectRatio: string;
  backgroundInstruction: string;
}

export const SPRITES_ANIMATED_PORTRAIT: PromptOverrideKeyDef<SpritesAnimatedPortraitCtx> = {
  key: "sprites.animatedPortrait",
  description: "Short animated portrait clip for Expression Engine GIF sprites.",
  variables: [
    {
      name: "appearance",
      description: "Character appearance description and identity constraints.",
      example: "Dottore wearing a mask that covers his eyes, blue hair, ornate coat",
    },
    { name: "expression", description: "Facial expression to animate.", example: "angry" },
    { name: "durationSeconds", description: "Clip duration in seconds.", example: "3" },
    { name: "aspectRatio", description: "Requested video aspect ratio.", example: "9:16" },
    {
      name: "backgroundInstruction",
      description: "Background preference for the animated portrait.",
      example: "Use a flat clean white or transparent-looking background.",
    },
  ],
  defaultBuilder: (ctx) =>
    [
      `Create a ${ctx.durationSeconds}-second ${ctx.aspectRatio} animated portrait clip for a visual novel Expression Engine sprite.`,
      `Character appearance and constraints: ${ctx.appearance.replace(/[.\s]+$/, "")}.`,
      `Expression to animate: ${ctx.expression}.`,
      `Start on the neutral reference face, transition into ${ctx.expression}, hold the expression briefly, then return to the exact same neutral reference face by the final frame so the GIF loops cleanly.`,
      `The first frame and final frame must match: same pose, expression, gaze, crop, hair, outfit, lighting, and background, with no visible jump when looped.`,
      `Use the supplied reference image as the exact identity and art style reference. Preserve masks, covered features, hairstyle, outfit cues, proportions, and any "do not show" visual constraints in the appearance text.`,
      `Do not invent hidden eyes, facial features, accessories, or clothing changes unless the appearance text or expression request explicitly says to reveal or change them.`,
      `Keep a stable head-and-shoulders portrait composition, centered in frame, no camera shake, no cuts, no scene change.`,
      ctx.backgroundInstruction,
      `Single character only. No extra people. No text, captions, UI, logos, watermarks, speech bubbles, split panels, or collage.`,
    ].join(" "),
  exampleContext: {
    appearance: "Dottore wearing a mask that covers his eyes, blue hair, ornate coat",
    expression: "angry",
    durationSeconds: 3,
    aspectRatio: "9:16",
    backgroundInstruction: "Use a flat clean white or transparent-looking background.",
  },
};

// Single full-body sprite (1×1)

export interface SpritesSingleFullBodyCtx extends Record<string, string | number | undefined> {
  appearance: string;
  pose: string;
}

export const SPRITES_SINGLE_FULL_BODY: PromptOverrideKeyDef<SpritesSingleFullBodyCtx> = {
  key: "sprites.singleFullBody",
  description: "Single full-body character sprite, one pose.",
  variables: [
    {
      name: "appearance",
      description: "Character appearance description.",
      example: "auburn hair, green eyes, leather jacket",
    },
    { name: "pose", description: "Pose or action for this image.", example: "idle" },
  ],
  defaultBuilder: (ctx) =>
    [
      `single full-body character sprite, one character only,`,
      `tall pulled-back long-shot composition, entire body visible continuously from the top of the hair through both shoes and the soles of both feet,`,
      `centered in frame with generous empty space above the head and below the feet, character occupies no more than 76% of the canvas height,`,
      `no waist-up crop, no portrait framing, no close-up, no missing legs or feet,`,
      `solid white studio background,`,
      ctx.appearance && `${ctx.appearance},`,
      `pose/action: ${ctx.pose},`,
      `anime/game sprite style, consistent character design,`,
      `no grid, no panel borders, no text, no labels, no watermark`,
    ]
      .filter(Boolean)
      .join(" "),
  exampleContext: {
    appearance: "auburn hair, green eyes, leather jacket",
    pose: "idle",
  },
};

// Multi-cell full-body pose sheet

export interface SpritesFullBodySheetCtx extends Record<string, string | number | undefined> {
  cols: number;
  rows: number;
  cellCount: number;
  poseCount: number;
  poseList: string;
  appearance: string;
  sheetWidth: number;
  sheetHeight: number;
  cellWidth: number;
  cellHeight: number;
}

export const SPRITES_FULL_BODY_SHEET: PromptOverrideKeyDef<SpritesFullBodySheetCtx> = {
  key: "sprites.fullBodySheet",
  description: "Multi-cell full-body pose sprite sheet (e.g. idle, walk, run, attack).",
  variables: [
    { name: "cols", description: "Columns in the grid.", example: "2" },
    { name: "rows", description: "Rows in the grid.", example: "3" },
    { name: "cellCount", description: "Total grid cells (cols × rows).", example: "6" },
    { name: "poseCount", description: "Requested pose cells before any filler cells.", example: "6" },
    { name: "sheetWidth", description: "Requested output sheet width in pixels.", example: "1024" },
    { name: "sheetHeight", description: "Requested output sheet height in pixels.", example: "2304" },
    { name: "cellWidth", description: "Requested width of each slice cell in pixels.", example: "512" },
    { name: "cellHeight", description: "Requested height of each slice cell in pixels.", example: "768" },
    {
      name: "poseList",
      description: "Pose labels in left-to-right top-to-bottom order.",
      example: "idle, walking, running, attacking, defending, casting",
    },
    {
      name: "appearance",
      description: "Character appearance description.",
      example: "auburn hair, green eyes, leather jacket",
    },
  ],
  defaultBuilder: (ctx) => {
    const fillerCount = Math.max(0, ctx.cellCount - ctx.poseCount);
    return [
      `full-body character pose sprite sheet source image, designed to be sliced into cells,`,
      `target output canvas is ${ctx.sheetWidth}x${ctx.sheetHeight} pixels, with each cell exactly ${ctx.cellWidth}x${ctx.cellHeight} pixels,`,
      `EXACTLY ${ctx.cellCount} total grid cells and every cell must be filled,`,
      `strict ${ctx.cols} columns by ${ctx.rows} rows grid, no extra rows, no extra columns, no extra panels,`,
      `${ctx.cellCount} equally sized tall rectangular cells arranged in one perfectly uniform grid,`,
      `all vertical grid cuts are evenly spaced every ${ctx.cellWidth} pixels and all horizontal grid cuts every ${ctx.cellHeight} pixels,`,
      `solid white background, every cell set apart from its neighbours only by even empty background space, without any drawn line between cells,`,
      `same character in every cell, same outfit, same proportions, same scale, consistent art style,`,
      `first ${ctx.poseCount} cells in reading order, left-to-right then top-to-bottom, one cell per pose: ${ctx.poseList},`,
      `every listed pose exactly once,`,
      fillerCount > 0
        ? `fill the remaining ${fillerCount} cells with neutral idle full-body filler sprites; filler cells are ignored after slicing,`
        : undefined,
      ctx.appearance && `${ctx.appearance},`,
      `each cell shows one complete full-body character from head to toe, centered upright, feet visible, no cropping,`,
      `the character must use no more than 78% of the cell height; leave at least 10% empty padding above the head and 12% empty padding below the feet inside every cell,`,
      `feet and shoes must be clearly above the bottom edge of the cell, especially in the final row, never touching or cut by the cell edge,`,
      `keep every sprite fully inside its own cell; no hair, feet, clothing, weapons, shadows, or effects may cross into another cell,`,
      `leave enough whitespace around each full-body pose so feet, hair, weapons, and hands are fully visible inside that cell,`,
      `do not make one single large full-body image, do not make a poster, comic page, collage, diagonal layout, or merged composition,`,
      `all cells same size, perfectly aligned, no overlapping, no merged cells, no blank cells,`,
      `the final image must stop after row ${ctx.rows}; do not draw bonus rows, bonus poses, or extra characters,`,
      `no text, no labels, no numbers, no captions, no watermark`,
    ]
      .filter((part): part is string => Boolean(part))
      .join(" ");
  },
  exampleContext: {
    cols: 2,
    rows: 3,
    cellCount: 6,
    poseCount: 6,
    poseList: "idle, walking, running, attacking, defending, casting",
    appearance: "auburn hair, green eyes, leather jacket",
    sheetWidth: 1024,
    sheetHeight: 2304,
    cellWidth: 512,
    cellHeight: 768,
  },
};

// Full-body framing, added after every full-body sprite prompt

/**
 * The framing rule added after a full-body sprite prompt is compiled, so the tag compiler can't drop it. It follows the
 * Single Full Body and Full Body Sheet templates, so it is its own key: blank appends nothing. The framing negative tags
 * are not part of it and always stay.
 */
export const SPRITES_FULL_BODY_FRAMING: PromptOverrideKeyDef<Record<string, never>> = {
  key: "sprites.fullBodyFraming",
  label: "Full-body sprite framing",
  description:
    "Sprites → Full-body → Generate sprites: the framing rule added after every full-body sprite prompt, single pictures and sheets. Save it blank to add nothing; the full-body negative tags stay.",
  allowEmpty: true,
  variables: [],
  defaultBuilder: () =>
    [
      `MANDATORY FULL-BODY COMPOSITION: use tall, pulled-back long shots. In every requested image or sheet cell, show the complete character continuously from the top of the hair through both shoes and the soles of both feet. Keep every silhouette inside its frame with generous empty matte above the head, beside the body, and below the feet. Each character may occupy at most 76% of its image or cell height. A waist-up, knees-up, bust, portrait, close-up, cropped-leg, or missing-feet result is invalid.`,
      `Portrait reference images define identity and facial expression only. Never copy their camera distance, crop, canvas proportions, or missing lower body.`,
    ].join("\n\n"),
  exampleContext: {},
};
