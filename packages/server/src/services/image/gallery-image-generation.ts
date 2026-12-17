import type { ImageGenRequest } from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import { openMediaStore } from "../../platform/media-store.js";
import { DECISION_MEDIA_LIMITS, resizeDecisionPicture } from "../decision/decision-media.js";
import { pictureFileDataUrl } from "../decision/picture-decisions.js";
import { MAX_FILE_IMAGE_BYTES, MAX_FILE_IMAGE_PIXELS, type SavedImageGenResult } from "./generated-image-files.js";
import { generateAndSaveGalleryImage, removeSavedImageFromDisk } from "./image-generation.js";

/** Own generated files until their gallery rows exist. Failed writes and unselected pictures are removed. */
export function createPendingGalleryImages(chatId: string) {
  const pending = new Set<string>();
  const remove = (filePath: string) => {
    if (!pending.has(filePath)) return;
    try {
      removeSavedImageFromDisk(filePath);
      pending.delete(filePath);
    } catch (error) {
      logger.warn(error, "[image-gen] Could not remove an unrecorded gallery image");
    }
  };
  return {
    async generate(source: string, baseUrl: string, apiKey: string, serviceHint: string, request: ImageGenRequest) {
      const image = await generateAndSaveGalleryImage(chatId, source, baseUrl, apiKey, serviceHint, request, {
        shared: true,
      });
      pending.add(image.filePath);
      return image;
    },
    keep(image: SavedImageGenResult) {
      pending.delete(image.filePath);
    },
    discard(image: SavedImageGenResult) {
      remove(image.filePath);
    },
    cleanup() {
      for (const path of pending) remove(path);
    },
  };
}

export async function generatedGalleryPictureDataUrl(image: SavedImageGenResult): Promise<string | null> {
  try {
    const gallery = openMediaStore("gallery");
    const path = gallery.pathOf(image.filePath);
    const file = await gallery.stat(image.filePath);
    if (!file) throw new Error("The generated picture's file is missing");
    const { size } = file;
    if (size > MAX_FILE_IMAGE_BYTES) return null;
    if (size <= DECISION_MEDIA_LIMITS.imageBytes) return pictureFileDataUrl(path);
    // The decision model needs only a preview. Keep the original pixels and file for the gallery.
    return resizeDecisionPicture(path, MAX_FILE_IMAGE_PIXELS);
  } catch (error) {
    logger.debug(error, "[image-gen] Could not open a generated picture for its check");
    return null;
  }
}
