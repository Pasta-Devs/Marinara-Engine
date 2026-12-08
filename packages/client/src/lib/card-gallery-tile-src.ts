import { BACKGROUND_THUMBNAIL_WIDTH } from "@marinara-engine/shared";

/**
 * A card gallery grid tile shows the server's small preview, never the original: a gallery of hundreds of full-size
 * pictures decoded every one of them at once, gigabytes of memory, and the page froze and flickered (#10400). The
 * lightbox, downloads and the avatar keep the original.
 */
export function cardGalleryTileSrc(url: string): string {
  return /^\/api\/characters\/(?:personas\/)?[^/?#]+\/gallery\/file\/[^/?#]+$/.test(url)
    ? `${url}?w=${BACKGROUND_THUMBNAIL_WIDTH}`
    : url;
}
