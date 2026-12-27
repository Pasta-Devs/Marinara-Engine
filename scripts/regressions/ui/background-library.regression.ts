// The background library: folder organization drops invalid folders and assignments and follows a renamed or removed
// background, new folders get the next free name, and the picker filters by tag and sorts.
import assert from "node:assert/strict";
import {
  moveBackgroundAssignment,
  normalizeBackgroundLibraryOrganization,
  removeBackgroundFolder,
} from "../../../packages/server/src/services/background-library-organization.js";
import {
  filterAndSortBackgrounds,
  getNextBackgroundFolderName,
} from "../../../packages/client/src/lib/background-library.js";
import { cycleTagFilter, matchesTagFilter } from "../../../packages/client/src/lib/tag-filter.js";
import {
  chatBackgroundMetadataToUrl,
  chatBackgroundUrlToMetadata,
  getBackgroundBlurStyle,
} from "../../../packages/client/src/lib/backgrounds.js";

const backgroundOrganization = normalizeBackgroundLibraryOrganization({
  folders: [
    {
      id: "folder-night",
      name: "Night",
      createdAt: "2026-07-16T00:00:00.000Z",
      updatedAt: "2026-07-16T00:00:00.000Z",
    },
    { id: "", name: "Invalid" },
  ],
  assignments: {
    "user:moonlit-garden.jpg": "folder-night",
    "game:backgrounds:fantasy:castle": "missing-folder",
  },
});
assert.equal(backgroundOrganization.folders.length, 1);
assert.equal(backgroundOrganization.assignments["user:moonlit-garden.jpg"], "folder-night");
assert.equal(backgroundOrganization.assignments["game:backgrounds:fantasy:castle"], undefined);
const renamedBackgroundOrganization = moveBackgroundAssignment(
  backgroundOrganization,
  "user:moonlit-garden.jpg",
  "user:moonlit-courtyard.jpg",
);
assert.equal(renamedBackgroundOrganization.assignments["user:moonlit-garden.jpg"], undefined);
assert.equal(renamedBackgroundOrganization.assignments["user:moonlit-courtyard.jpg"], "folder-night");
assert.deepEqual(removeBackgroundFolder(renamedBackgroundOrganization, "folder-night"), {
  folders: [],
  assignments: {},
  favorites: [],
});
assert.equal(getNextBackgroundFolderName([{ name: "Unnamed" }, { name: "unnamed 2" }]), "unnamed 3");
const backgroundLibraryFixtures = [
  {
    id: "user:forest.jpg",
    filename: "Forest.jpg",
    originalName: "Forest.jpg",
    tags: ["nature", "day"],
    source: "user" as const,
    createdAt: "2026-07-14T00:00:00.000Z",
  },
  {
    id: "game:backgrounds:modern:city-night",
    filename: "City Night.webp",
    originalName: "backgrounds:modern:city-night",
    tag: "backgrounds:modern:city-night",
    tags: ["modern", "night"],
    source: "game_asset" as const,
    createdAt: "2026-07-16T00:00:00.000Z",
  },
];
assert.deepEqual(
  filterAndSortBackgrounds(backgroundLibraryFixtures, {
    search: "",
    includedTags: new Set(["night"]),
    sort: "name-asc",
  }).map((background) => background.id),
  ["game:backgrounds:modern:city-night"],
);
assert.deepEqual(
  filterAndSortBackgrounds(backgroundLibraryFixtures, {
    search: "",
    includedTags: new Set(),
    sort: "newest",
  }).map((background) => background.id),
  ["game:backgrounds:modern:city-night", "user:forest.jpg"],
);
assert.deepEqual(
  filterAndSortBackgrounds(backgroundLibraryFixtures, {
    search: "",
    includedTags: ["nature", "day"],
    tagMode: "all",
    sort: "name-asc",
  }).map((background) => background.id),
  ["user:forest.jpg"],
);
assert.deepEqual(
  filterAndSortBackgrounds(backgroundLibraryFixtures, {
    search: "",
    includedTags: ["nature", "night"],
    tagMode: "all",
    sort: "name-asc",
  }).map((background) => background.id),
  [],
);
assert.deepEqual(
  filterAndSortBackgrounds(backgroundLibraryFixtures, {
    search: "",
    includedTags: ["nature", "night"],
    tagMode: "any",
    sort: "name-asc",
  }).map((background) => background.id),
  ["game:backgrounds:modern:city-night", "user:forest.jpg"],
);
assert.deepEqual(
  filterAndSortBackgrounds(backgroundLibraryFixtures, {
    search: "",
    includedTags: [],
    excludedTags: ["night"],
    tagMode: "all",
    sort: "name-asc",
  }).map((background) => background.id),
  ["user:forest.jpg"],
);
const step1 = cycleTagFilter("Fantasy", [], []);
assert.deepEqual(step1, { included: ["Fantasy"], excluded: [] });
const step2 = cycleTagFilter("fantasy", step1.included, step1.excluded);
assert.deepEqual(step2, { included: [], excluded: ["fantasy"] });
const step3 = cycleTagFilter("FANTASY", step2.included, step2.excluded);
assert.deepEqual(step3, { included: [], excluded: [] });
assert.equal(matchesTagFilter(["Fantasy", "RPG"], ["fantasy", "rpg"], [], "all"), true);
assert.equal(matchesTagFilter(["Fantasy"], ["fantasy", "rpg"], [], "all"), false);
assert.equal(matchesTagFilter(["Fantasy"], ["fantasy", "rpg"], [], "any"), true);
assert.equal(matchesTagFilter(["Fantasy", "Horror"], ["fantasy"], ["horror"], "all"), false);
assert.equal(({} as { tags?: string[] }).tags, undefined, "Background metadata must not mutate Object.prototype");

// The blur Roleplay, Conversation and Game backgrounds share: none at 0 or below, otherwise a blur scaled up a
// little so its soft edges stay off screen, never past 1.08.
assert.deepEqual(getBackgroundBlurStyle(0), {});
assert.deepEqual(getBackgroundBlurStyle(-3), {});
assert.deepEqual(getBackgroundBlurStyle(8), { filter: "blur(8px)", transform: "scale(1.02)" });
assert.deepEqual(getBackgroundBlurStyle(40), { filter: "blur(40px)", transform: "scale(1.08)" });

// A small view asks for the server's preview, also of a game's background, and saving that address keeps the picture's
// own name.
for (const [background, preview] of [
  ["moonlit garden.jpg", "/api/backgrounds/file/moonlit%20garden.jpg?w=320"],
  ["gameAsset:backgrounds/castle hall.png", "/api/game-assets/file/backgrounds/castle%20hall.png?w=320"],
  ["/api/game-assets/file/backgrounds/castle.png", "/api/game-assets/file/backgrounds/castle.png?w=320"],
] as const) {
  assert.equal(chatBackgroundMetadataToUrl(background, 320), preview);
}
assert.equal(
  chatBackgroundUrlToMetadata("/api/game-assets/file/backgrounds/castle%20hall.png?w=320"),
  "gameAsset:backgrounds/castle hall.png",
);
