// platform/game-assets-bundle-hash.ts for the phone build (#11270): the hash the phone build recorded in the list of
// shipped files with the Node version (scripts/build-web-core.mjs), so a phone's start reads none of the default game
// assets to hash them.
import type * as Platform from "../platform/game-assets-bundle-hash.js";
import type { WebVersionOf } from "./shape.js";
import { shippedFolderHash } from "./shipped-files.js";
import type * as Web from "./game-assets-bundle-hash.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export const gameAssetsBundleHash: typeof Platform.gameAssetsBundleHash = async (folder) => {
  const hash = shippedFolderHash(folder);
  if (hash === undefined) {
    throw new Error(`shipped.json records no hash of ${folder}: write it with scripts/build-web-core.mjs`);
  }
  return hash;
};
