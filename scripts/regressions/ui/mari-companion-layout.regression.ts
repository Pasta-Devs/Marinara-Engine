import assert from "node:assert/strict";
import {
  MARI_COMPANION_GAP_PX,
  MARI_COMPANION_WIDTH_MIN_REM,
  MARI_EDITOR_RAIL_FULL_REM,
  MARI_EDITOR_RAIL_ICONS_REM,
  resolveMariCompanionLayout,
} from "../../../packages/client/src/lib/mari-companion-layout";
import { runNamedCases } from "../fixtures/named-cases";

// Where Prof. Mari's companion panel docks beside an editor, and whether the editor's section rail folds to icons.
const rem = 16;
const gap = MARI_COMPANION_GAP_PX;
const fullPx = MARI_EDITOR_RAIL_FULL_REM * rem;
const iconsPx = MARI_EDITOR_RAIL_ICONS_REM * rem;
// `width` is the room from the shell's left edge to the right edge of the editor's content box.
const shell = (width: number) => ({ shellLeft: 100, contentRight: 100 + width, rem });

await runNamedCases([
  {
    name: "a wide editor keeps the whole rail and docks her beside it",
    run() {
      const layout = resolveMariCompanionLayout({ ...shell(1800), railLeft: 100, widthRem: 24 });
      assert.equal(layout.rail, "full");
      assert.equal(layout.left, 100 + fullPx + gap);
      assert.equal(layout.width, 24 * rem);
    },
  },
  {
    name: "a medium editor folds the rail to icons when the whole rail leaves no room",
    run() {
      // The whole rail (268px), her 384px, a 384px column and two gaps need 1060px: 1280px has it, 1000px does not.
      assert.equal(resolveMariCompanionLayout({ ...shell(1280), railLeft: 100, widthRem: 24 }).rail, "full");
      const layout = resolveMariCompanionLayout({ ...shell(1000), railLeft: 100, widthRem: 24 });
      assert.equal(layout.rail, "icons");
      assert.equal(layout.left, 100 + iconsPx + gap);
      assert.equal(layout.width, 24 * rem);
    },
  },
  {
    name: "a width too wide for the whole rail but not for the icons folds it and keeps the width",
    run() {
      const wide = resolveMariCompanionLayout({ ...shell(1140), railLeft: 100, widthRem: 30 });
      assert.equal(wide.rail, "icons");
      assert.equal(wide.width, 30 * rem);
      // Narrowing her again brings the whole rail back: the choice follows her width, not the rail's width.
      assert.equal(resolveMariCompanionLayout({ ...shell(1140), railLeft: 100, widthRem: 24 }).rail, "full");
    },
  },
  {
    name: "her width stops at what fits beside the icons, not beside the whole rail",
    run() {
      // (1100 - 24) / 16 - 3.75 - 24 = 39.5 is beyond her cap of 32, so the cap rules; at 900px the icons decide.
      assert.equal(resolveMariCompanionLayout({ ...shell(1100), railLeft: 100, widthRem: 32 }).maxRem, 32);
      const narrow = resolveMariCompanionLayout({ ...shell(900), railLeft: 100, widthRem: 32 });
      assert.equal(narrow.rail, "icons");
      assert.equal(narrow.maxRem, 27);
      assert.equal(narrow.width, 27 * rem);
    },
  },
  {
    name: "the content box's padding and scrollbar count: a shell that would fit the whole rail folds it",
    run() {
      // A 1080px shell fits the whole rail (1060px) by its own edge, but the field column ends 24px of padding and a
      // 15px scrollbar short of it, so the column would come out under its minimum.
      const padding = 24;
      const scrollbar = 15;
      const fits = resolveMariCompanionLayout({ ...shell(1080), railLeft: 100, widthRem: 24 });
      assert.equal(fits.rail, "full");
      const layout = resolveMariCompanionLayout({ ...shell(1080 - padding - scrollbar), railLeft: 100, widthRem: 24 });
      assert.equal(layout.rail, "icons");
      assert.equal(layout.left, 100 + iconsPx + gap);
      assert.equal(layout.width, 24 * rem);
    },
  },
  {
    name: "an editor with no rail docks her at the shell's left edge as before",
    run() {
      const layout = resolveMariCompanionLayout({ ...shell(1000), railLeft: null, widthRem: 24 });
      assert.equal(layout.rail, null);
      assert.equal(layout.left, 100 + gap);
      assert.equal(layout.width, 24 * rem);
      // (1000 - 24) / 16 - 24 = 37, capped at her maximum of 32.
      assert.equal(layout.maxRem, 32);
      assert.equal(resolveMariCompanionLayout({ ...shell(700), railLeft: null, widthRem: 24 }).maxRem, 18);
    },
  },
  {
    name: "she does not fit when the icons, her minimum width and the field column do not",
    run() {
      // 3.75 + 20 + 24 rem plus two 12px gaps need 788px.
      const tight = resolveMariCompanionLayout({ ...shell(780), railLeft: 100, widthRem: 24 });
      assert.ok(tight.maxRem < MARI_COMPANION_WIDTH_MIN_REM);
      const roomy = resolveMariCompanionLayout({ ...shell(800), railLeft: 100, widthRem: 24 });
      assert.ok(roomy.maxRem >= MARI_COMPANION_WIDTH_MIN_REM);
      assert.equal(roomy.rail, "icons");
    },
  },
]);
