// The gallery file half of animating a global gallery image: the image is read only from inside the gallery folder, after
// following links, and only up to the size limit. services/capability-packages/capability-gallery-animation.service.ts
// builds the video request.
import { realpath } from "node:fs/promises";
import { basename } from "node:path";
import type { DB } from "../db/connection.js";
import { DATA_DIR } from "../utils/data-dir.js";
import { dataPath } from "./data-layout.js";
import { resolveFlatMediaFile, validateImageAssetFile } from "../utils/media-file-security.js";
import { assertInsideDir } from "../utils/security.js";
import { withGlobalGalleryImageLifecycleLocks } from "../services/image/gallery-file-lifecycle.js";
import { createGlobalGalleryStorage } from "../services/storage/global-gallery.storage.js";
import { ChatVideoError, toVideoReferenceImage } from "../services/video/chat-video-generation.js";
import type { GameVideoRuntime } from "../services/video/game-video-runtime.js";

const globalGalleryRoot = dataPath(DATA_DIR, "globalGallery");
export const maxImageBytes = 20 * 1024 * 1024;

/** The gallery image as the video's reference image: its bytes, and its gallery link unless public reference upload is on. */
export async function readGalleryReferenceImage(
  db: DB,
  input: { galleryImageId: string; signal?: AbortSignal },
  runtime: Pick<GameVideoRuntime, "publicReferenceUpload">,
) {
  return withGlobalGalleryImageLifecycleLocks([input.galleryImageId], async () => {
    const image = await createGlobalGalleryStorage(db).getImageById(input.galleryImageId);
    const storedPath = image?.filePath.replace(/\\/gu, "/");
    const path = storedPath?.startsWith("global/")
      ? resolveFlatMediaFile(globalGalleryRoot, storedPath.slice("global/".length))
      : null;
    if (!path) throw new ChatVideoError(404, "Global gallery image not found");
    let canonicalPath: string;
    try {
      canonicalPath = assertInsideDir(await realpath(globalGalleryRoot), await realpath(path));
    } catch {
      throw new ChatVideoError(404, "Global gallery image not found");
    }
    const file = await validateImageAssetFile(canonicalPath);
    if (!file) throw new ChatVideoError(400, "The selected gallery image cannot be read.");
    try {
      if (file.size > maxImageBytes) throw new ChatVideoError(400, "The selected gallery image is too large.");
      input.signal?.throwIfAborted();
      const bytes = await file.handle.readFile();
      return await toVideoReferenceImage(
        bytes.toString("base64"),
        runtime.publicReferenceUpload?.enabled
          ? undefined
          : `/api/global-gallery/file/${encodeURIComponent(basename(path))}`,
      );
    } finally {
      await file.handle.close();
    }
  });
}
