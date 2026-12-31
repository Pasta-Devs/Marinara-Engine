// Pictures drawn from a character sheet alone (#11975): with `characterSheetReference`, a request that sends the card's
// sheet among its reference pictures may leave the appearance empty, because the sheet shows the looks.
import { avatarImageService } from "../avatars/generation/generation-context.js";
import { resolveImageConnectionFallback } from "../generation/media-connection-fallback.js";
import { imageConnectionTakesReferencePicture } from "./image-generation.js";
import { suppressesReferencePromptLine } from "./illustrator-references.js";

export type SheetAppearanceBody = {
  appearance?: string;
  /** The card's character sheet is one of the reference pictures, so the appearance may be empty. */
  characterSheetReference?: boolean;
  referenceImage?: string;
  referenceImages?: string[];
};

/** Stands in a prompt where the appearance would, for a picture drawn from the sheet alone. */
export const SHEET_APPEARANCE = "the character in the reference picture";

export const SHEET_REFERENCE_UNSUPPORTED_MESSAGE =
  "This connection can't take reference pictures, so the character sheet isn't enough. Write an appearance description.";

/** Whether the request says neither what the character looks like nor that their sheet shows it. */
export function appearanceMissing(body: SheetAppearanceBody): boolean {
  return !body.appearance?.trim() && body.characterSheetReference !== true;
}

/** `appearanceMissing` for a request that draws: the sheet has to be in it. */
export function appearanceMissingToDraw(body: SheetAppearanceBody): boolean {
  const sendsPicture = [body.referenceImage, ...(body.referenceImages ?? [])].some((image) => image?.trim());
  return !body.appearance?.trim() && !(body.characterSheetReference === true && sendsPicture);
}

/** Refuses a picture drawn from the sheet alone when none of its reference pictures could be read. */
export function requireReadableSheet(appearance: string | undefined, references: readonly unknown[]): void {
  if (appearance?.trim() || references.some(Boolean)) return;
  throw Object.assign(new Error("The character sheet couldn't be read. Write an appearance description."), {
    statusCode: 400,
  });
}

type ImageConnection = Parameters<typeof avatarImageService>[0];

/** Whether an empty appearance can't stand, because this image connection would never see the sheet. */
export function sheetReferenceUnsupported(body: SheetAppearanceBody, conn: ImageConnection): boolean {
  return !body.appearance?.trim() && !imageConnectionTakesReferencePicture(avatarImageService(conn));
}

/**
 * The appearance a prompt is built with, and the fallback connection to draw with. For a picture drawn from the sheet
 * alone the appearance only points at the reference picture (nothing on connections that get no such words, like
 * NovelAI), and a fallback that would never see the sheet is left out: it would draw a stranger.
 */
export async function resolveSheetAppearance(
  connections: Parameters<typeof resolveImageConnectionFallback>[0],
  body: SheetAppearanceBody,
  conn: ImageConnection & { id?: string | null },
): Promise<{ appearance: string; fallback: Awaited<ReturnType<typeof resolveImageConnectionFallback>> }> {
  const configured = await resolveImageConnectionFallback(connections, conn.id);
  if (body.appearance?.trim()) return { appearance: body.appearance, fallback: configured };
  const fallback = configured && imageConnectionTakesReferencePicture(configured) ? configured : undefined;
  const service = avatarImageService(conn);
  return { appearance: suppressesReferencePromptLine(service, fallback) ? "" : SHEET_APPEARANCE, fallback };
}
