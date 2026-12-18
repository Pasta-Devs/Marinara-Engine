import { basename } from "../../utils/posix-path.js";
import { openMediaStore } from "../../platform/media-store.js";

const gallery = openMediaStore("gallery");

/** The image's file relative to the gallery folder: its stored path, else the legacy chat-relative one. */
export function findGalleryImageFile(image: { chatId: string; filePath: string }): string | null {
  const normalizedPath = image.filePath.replace(/\\/g, "/");
  const filename = basename(normalizedPath);
  const candidates = new Set([normalizedPath, `${image.chatId}/${filename}`]);
  for (const candidate of candidates) {
    if (!candidate || candidate.includes("..") || candidate.includes("\0")) continue;
    try {
      if (gallery.existsSync(candidate)) return candidate;
    } catch {
      // Try the legacy chat-relative path before treating the image as missing.
    }
  }
  return null;
}

export function resolveGalleryImagePath(image: { chatId: string; filePath: string }): string | null {
  const file = findGalleryImageFile(image);
  return file ? gallery.pathOf(file) : null;
}

/** The image's bytes, or null when its file is missing. */
export async function readGalleryImage(image: { chatId: string; filePath: string }): Promise<Uint8Array | null> {
  const file = findGalleryImageFile(image);
  return file ? gallery.read(file) : null;
}
