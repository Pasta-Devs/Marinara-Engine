// Panel 4, #14: the Game view before a background, phone narration width, and the Logs dialog.
// regression-layout: source-path these are layout classes, a stylesheet rule and where the Logs dialog is drawn, inside the Game surface and narration, which need a browser (the game's audio, stores and page) to render.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../../../packages/client/src/${path}`, import.meta.url), "utf8");
const surface = read("components/game/GameSurface.tsx");
const narration = read("components/game/GameNarration.tsx");
const css = read("styles/themes/chat-widget-surfaces.css");
const en = JSON.parse(read("localization/locales/en.json")) as Record<string, string>;

// No scene picture: a themed backdrop and a prompt to make one, not a black screen.
assert.match(surface, /sceneHasNoPicture \? "mari-game-surface--no-bg" : "bg-black"/u);
assert.match(css, /\.mari-game-surface--no-bg \{[^}]*var\(--background\)/u);
assert.match(surface, /showNoPictureNotice \? \(/u);
assert.match(
  surface,
  /onClick=\{\(\) => void handleManualSceneBackground\(\)\}/u,
  "the same action as Generate background",
);
assert.equal(en["game.scene.noPicture.title"], "No scene picture yet");
assert.equal(en["game.scene.noPicture.generate"], "Generate a background");

// Phone and touch: the Branch / Copy / Translate row sits under the box, so the text keeps the full width.
assert.doesNotMatch(narration, /&& "pr-16"/u, "no box keeps a 64 px column clear down its whole height");
const row = /const ACTIVE_SEGMENT_ACTIONS_ROW =\s*"([^"]+)"/u.exec(narration)?.[1] ?? "";
assert.match(row, /max-sm:static/u);
// Touch follows the touch device (the touch: variant), not only a coarse pointer.
assert.match(row, /(?:^| )touch:static(?: |$)/u);
// A mouse keeps as much clear as the corner row is wide (QC panel 6, p8-12); phone and touch keep none.
assert.match(
  narration,
  /ACTIVE_SEGMENT_ACTIONS_CLEARANCE = "pr-\[var\(--mari-segment-actions-clear,4rem\)\] max-sm:pr-3 touch:pr-3"/u,
);
assert.match(narration, /touch:min-h-11 touch:min-w-11/u, "44 px buttons on touch");

// Logs: drawn on the page's own layer, so the main area can't clip it.
assert.match(narration, /\{logsOpen &&\s*showLogsButton &&\s*createPortal\(/u);
assert.match(narration, /document\.body,\s*\)\}/u);

console.info("Game view: themed empty scene, full-width phone narration, Logs centred in the window.");
