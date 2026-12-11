// The New Game wizard: adjusting Game Assets for this game, the Agents choice, exporting the setup file, and the World
// Maps place target and grounding mode through setup, import and draft generation. Reads component source; replacing
// these needs browser tests.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const gameSurfaceSource = readFileSync(
  new URL("../../../packages/client/src/components/game/GameSurface.tsx", import.meta.url),
  "utf8",
);
const gameSetupWizardSource = readFileSync(
  new URL("../../../packages/client/src/components/game/GameSetupWizard.tsx", import.meta.url),
  "utf8",
);
assert.match(gameSetupWizardSource, /ui\.game\.gamesetupwizard\.adjustGameAssetsForThisGame/u);
assert.match(gameSetupWizardSource, /selectFoldersByDefault/u);
assert.match(gameSetupWizardSource, /enableAgents: enableAgents \|\| undefined/u);
assert.match(
  gameSetupWizardSource,
  /handleExportSetup[\s\S]{0,700}buildGameSetupShareFile/u,
  "New Game's final setup step must export the same reusable setup format before starting",
);
assert.match(
  gameSetupWizardSource,
  /id="game-setup-spatial-map-target-count"[\s\S]{0,180}min=\{1\}[\s\S]{0,120}max=\{SPATIAL_CUSTOM_TARGET_LOCATION_LIMIT\}/u,
  "New Game AI map setup must expose the bounded custom place target from World Maps",
);
assert.match(
  gameSetupWizardSource,
  /targetLocationCount:\s*spatialMapTargetLocationCount/u,
  "New Game setup must preserve the selected custom place target in its post-setup map plan",
);
assert.match(
  gameSetupWizardSource,
  /setSpatialMapTargetLocationCount\(importedSpatialMapDraftOptions\.targetLocationCount\)/u,
  "New Game setup imports must restore the saved World Maps place target",
);
assert.match(
  gameSetupWizardSource,
  /setSpatialMapGroundingMode\(config\.spatialMapGroundingMode \?\? "setup"\)/u,
  "New Game setup imports must restore the saved World Maps grounding mode",
);
assert.match(
  gameSurfaceSource,
  /targetLocationCount:\s*plan\.targetLocationCount/u,
  "Game setup must send the custom place target to World Maps draft generation",
);

// Owner call 14 (one Start for a new game): the setup page's Start builds the world and the game then starts by itself,
// so the start screen never asks for the model a second time; it asks only when the game has no model.
assert.match(
  gameSurfaceSource,
  /onSuccess: \(res\) => \{\s*startAfterSetupChatIdRef\.current = chatId;/u,
  "a world built from this tab's setup page is marked to start by itself",
);
assert.match(
  gameSurfaceSource,
  /startAfterSetupChatIdRef\.current !== activeChatId\) return;[\s\S]{0,400}handleStartGameNow\(\);/u,
  "once the world is ready, the marked game starts without a second Start Game",
);
assert.match(
  gameSurfaceSource,
  /\{!startScreenHasModel && \([\s\S]{0,600}gmPartyModel/u,
  "the start screen's model field shows only when the game has no model",
);
// The bar shares the other setup pages' layout: Import and Export on the left, then the status, Save as default and
// Start, in that order (Save as default right before Start, as the shared bar's narrow-screen rules expect).
const gameBar = gameSetupWizardSource.slice(
  gameSetupWizardSource.indexOf("bar={", gameSetupWizardSource.indexOf('kind="game"')),
);
const barOrder = [
  "ui.game.gamesetupwizard.importSetup",
  "ui.game.gamesetupsummary.exportSetup",
  'className="ov-setup__status"',
  "chat.wizard.defaults.save",
  "data-setup-start",
].map((needle) => gameBar.indexOf(needle));
assert.ok(
  barOrder.every((at, index) => at >= 0 && (index === 0 || at > barOrder[index - 1]!)),
  `game setup bar order ${barOrder.join(",")}`,
);
