// A game whose background is missing (a generated one that failed or whose file is gone) shows a library background
// naming the same place, or the neutral backdrop: never an unrelated scenic picture such as a forest for a harbour.
import assert from "node:assert/strict";
import { pickFallbackGameBackgroundTag } from "../../../packages/shared/src/index.js";

const library = [
  "backgrounds:fantasy:forest-night",
  "backgrounds:fantasy:town-square",
  "backgrounds:user:harbour_docks",
  "backgrounds:illustrations:quay-scene",
  "backgrounds:sci-fi:corridor",
];

// No background names the place: nothing (the neutral backdrop), not the first scenic picture.
assert.equal(pickFallbackGameBackgroundTag("backgrounds:generated:net-quay", library), null);
// Short tag pieces never match inside longer words ("net" is not in "cabinet", "fi" not in "fishing").
assert.equal(pickFallbackGameBackgroundTag("cabinet of fishing nets", ["backgrounds:sci-fi:net-room"]), null);
// A background that names the same place is used, plurals included; illustrations are never backgrounds.
assert.equal(
  pickFallbackGameBackgroundTag("backgrounds:generated:harbour-dock", library),
  "backgrounds:user:harbour_docks",
);
assert.equal(pickFallbackGameBackgroundTag("quay", library), null);
assert.equal(pickFallbackGameBackgroundTag("dark forest at night", library), "backgrounds:fantasy:forest-night");
// Nothing asked for, nothing picked.
assert.equal(pickFallbackGameBackgroundTag("", library), null);

console.log("game background fallback: ok");
