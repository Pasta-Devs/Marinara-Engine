// Reference pictures and request counts for the sprite generator.

export type SpriteGenerationType = "expressions" | "full-body";

/** The server draws at most this many faces one by one in a single sheet request. */
export const MAX_FACES_DRAWN_EACH = 8;

/**
 * Whether the character sheet starts chosen as a reference. A full-body sheet makes portrait faces come out full
 * body, so portrait expressions start from the avatar (head and shoulders) and use the sheet only when there is no
 * avatar, or when the card says to use its sheet as the reference (it then joins the avatar). Full-body sprites
 * start from the sheet.
 */
export function characterSheetReferenceStartsOn(
  spriteType: SpriteGenerationType,
  characterSheetUrl: string | null | undefined,
  avatarUrl: string | null | undefined,
  sheetIsReference = false,
): boolean {
  return !!characterSheetUrl && (spriteType === "full-body" || !avatarUrl || sheetIsReference);
}

/**
 * How many requests one run of portrait expressions sends to the image service, said before it starts since each
 * can cost credits: one per picture when the faces are split into pictures, one per face when the connection draws
 * each face on its own (NovelAI, older GPT Image), else one.
 */
export function spriteImageRequestCount(args: {
  portraitStill: boolean;
  faceBatchCount: number | null;
  facesDrawnEach: boolean;
  faceCount: number;
}): number {
  if (!args.portraitStill) return 1;
  if (args.faceBatchCount !== null) return args.faceBatchCount;
  return args.facesDrawnEach ? Math.max(1, Math.min(args.faceCount, MAX_FACES_DRAWN_EACH)) : 1;
}
