import assert from "node:assert/strict";
import { chosenGameSetting, filledInGameSetting } from "../../../packages/client/src/lib/game-setting";

// The empty Setting box's stand-in is not shown or used as a name (QC panel 8, p11-21).
assert.equal(filledInGameSetting(["Fantasy", "Horror"]), "A fantasy world");
assert.equal(filledInGameSetting([]), "A fantasy world");
assert.equal(chosenGameSetting({ setting: "A fantasy world", genre: "Fantasy" }), null);
assert.equal(chosenGameSetting({ setting: "A sci-fi world", genre: "Sci-Fi, Mystery" }), null);
assert.equal(chosenGameSetting({ setting: "A fantasy world", genre: "" }), null);
assert.equal(chosenGameSetting({ setting: "  ", genre: "Fantasy" }), null);
assert.equal(chosenGameSetting(null), null);
// A setting the player typed stays, even one that names a world.
assert.equal(chosenGameSetting({ setting: "A drowned city of  bells", genre: "Fantasy" }), "A drowned city of bells");
assert.equal(chosenGameSetting({ setting: "A fantasy world", genre: "Horror" }), "A fantasy world");
console.log("game-setting-stand-in: ok");
