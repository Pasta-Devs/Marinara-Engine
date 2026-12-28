// Which game asset paths and folders ship with the app, as opposed to ones a user added. A path that leaves the
// assets folder is never a bundled one.
import assert from "node:assert/strict";
import { join } from "node:path";
import { GAME_ASSETS_DIR } from "../../../packages/server/src/services/game/asset-manifest.service.js";
import {
  folderContainsBundledGameAssets,
  isBundledGameAsset,
} from "../../../packages/server/src/services/game/native-game-assets.js";

assert.equal(isBundledGameAsset(join(GAME_ASSETS_DIR, "sfx/ui/page-turn.wav")), true);
assert.equal(isBundledGameAsset(join(GAME_ASSETS_DIR, "sfx/ui/user-upload.wav")), false);
assert.equal(
  isBundledGameAsset(join(GAME_ASSETS_DIR, "backgrounds/illustrations/welcome-pavilion-golden-hour.png")),
  false,
);
assert.equal(folderContainsBundledGameAssets(join(GAME_ASSETS_DIR, "sfx/ui")), true);
assert.equal(folderContainsBundledGameAssets(join(GAME_ASSETS_DIR, "backgrounds/illustrations")), false);
assert.equal(isBundledGameAsset(join(GAME_ASSETS_DIR, "../package.json")), false);
