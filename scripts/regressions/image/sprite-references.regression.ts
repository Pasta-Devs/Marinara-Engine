// Portrait expression sprites start from the avatar, not the full-body character sheet (which made faces come out
// full body), and the generator says how many image requests a run sends before it starts.
import assert from "node:assert/strict";
import {
  characterSheetReferenceStartsOn,
  spriteImageRequestCount,
} from "../../../packages/client/src/lib/sprite-references.js";

// Portrait faces: the avatar is the reference; the sheet only when there is no avatar.
assert.equal(characterSheetReferenceStartsOn("expressions", "/sheet.png", "/avatar.png"), false);
assert.equal(characterSheetReferenceStartsOn("expressions", "/sheet.png", null), true);
// The card's "Use Character Sheet as Reference" brings the sheet in for portrait faces too.
assert.equal(characterSheetReferenceStartsOn("expressions", "/sheet.png", "/avatar.png", true), true);
assert.equal(characterSheetReferenceStartsOn("expressions", null, "/avatar.png", true), false);
// Full-body sprites start from the sheet.
assert.equal(characterSheetReferenceStartsOn("full-body", "/sheet.png", "/avatar.png"), true);
// No sheet, nothing to choose.
assert.equal(characterSheetReferenceStartsOn("full-body", null, "/avatar.png"), false);

// A NovelAI 2x3 sheet is six faces drawn one by one: six requests.
assert.equal(
  spriteImageRequestCount({ portraitStill: true, faceBatchCount: null, facesDrawnEach: true, faceCount: 6 }),
  6,
);
// The server draws at most eight faces one by one per sheet.
assert.equal(
  spriteImageRequestCount({ portraitStill: true, faceBatchCount: null, facesDrawnEach: true, faceCount: 9 }),
  8,
);
// A model that draws the whole grid at once: one request.
assert.equal(
  spriteImageRequestCount({ portraitStill: true, faceBatchCount: null, facesDrawnEach: false, faceCount: 6 }),
  1,
);
// Faces split into pictures: one request per picture.
assert.equal(
  spriteImageRequestCount({ portraitStill: true, faceBatchCount: 3, facesDrawnEach: false, faceCount: 12 }),
  3,
);
// Full-body and animated runs count their own way.
assert.equal(
  spriteImageRequestCount({ portraitStill: false, faceBatchCount: null, facesDrawnEach: true, faceCount: 6 }),
  1,
);

console.log("sprite references: ok");
