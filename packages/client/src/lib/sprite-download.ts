import { toastError } from "./error-text";
import { saveBlobToDevice } from "./file-download";
import { translate } from "../localization/i18n";

export type DownloadableSprite = {
  url: string;
  filename?: string | null;
  expression: string;
};

/** Fetch and save one sprite while reporting any failure through the shared app toast. */
export async function downloadSpriteFile(sprite: DownloadableSprite): Promise<void> {
  try {
    const response = await fetch(sprite.url);
    if (!response.ok) {
      throw new Error(translate("ui.sprites.downloadFailedNamed", { name: sprite.expression }));
    }

    await saveBlobToDevice(await response.blob(), sprite.filename || `${sprite.expression}.png`);
  } catch (error) {
    toastError(error, translate("ui.sprites.downloadFailed"));
  }
}
