// The small copies the server makes of its pictures (packages/server/src/services/image/image-thumbnail.ts)
import type { BACKGROUND_THUMBNAIL_WIDTH, CHAT_IMAGE_PREVIEW_WIDTH } from "@marinara-engine/shared";

/** The sizes the server makes. It answers any other width with the original. */
export type PreviewWidth = typeof BACKGROUND_THUMBNAIL_WIDTH | typeof CHAT_IMAGE_PREVIEW_WIDTH;

const GALLERY_FILE = /^\/api\/(?:gallery\/file\/[^/?#]+|characters\/(?:personas\/)?[^/?#]+\/gallery\/file)\/[^/?#]+$/;

/** The small copy of a picture in a chat's, character's or persona's gallery. Any other address stays as it is. */
export function galleryPreviewUrl(url: string, width: PreviewWidth): string {
  return GALLERY_FILE.test(url) ? `${url}?w=${width}` : url;
}
