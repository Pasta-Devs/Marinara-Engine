// A Game map without an id is known by a slug of its name, or by its place in the list. The client's map list,
// map panel and newly generated maps all use getMapId from the Game Mode store, and it must name a map the way the
// server does, because the server moves the party on the map with that id.
import assert from "node:assert/strict";
import type { GameMap } from "@marinara-engine/shared";
import { getMapId } from "../../../packages/client/src/stores/game-mode.store.js";
import { getGameMapId } from "../../../packages/server/src/services/game/map-position.service.js";

const cases: Array<[map: Partial<GameMap> | null, index: number, id: string | null]> = [
  [{ id: " harbor ", name: "Harbor Ward" }, 0, "harbor"],
  [{ name: "  Old Town Square! " }, 0, "old-town-square"],
  [{ name: "Ünder—the Hill" }, 1, "nder-the-hill"],
  [{ name: "!!" }, 2, "map-3"],
  [{ id: "   ", name: "" }, 0, "map-1"],
  [null, 0, null],
];

for (const [map, index, id] of cases) {
  const gameMap = map as GameMap | null;
  assert.equal(getMapId(gameMap, index), id, JSON.stringify(map));
  assert.equal(
    getMapId(gameMap, index),
    getGameMapId(gameMap, index),
    `client and server agree: ${JSON.stringify(map)}`,
  );
}

console.log("map-ids: ok");
