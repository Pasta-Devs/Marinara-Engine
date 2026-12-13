// A Game map without an id is known by a slug of its name, or by its place in the list. The client's map list,
// map panel and newly generated maps all use getMapId from the Game Mode store, and it must name a map the way the
// server does, because the server moves the party on the map with that id.
import assert from "node:assert/strict";
import type { GameMap } from "@marinara-engine/shared";
import { getMapId } from "../../../packages/client/src/stores/game-mode.store.js";
import { getGameMapId } from "../../../packages/server/src/services/game/map-position.service.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const fixtures: Array<[name: string, map: Partial<GameMap> | null, index: number, id: string | null]> = [
  ["a trimmed id wins over the name", { id: " harbor ", name: "Harbor Ward" }, 0, "harbor"],
  ["a name becomes a slug", { name: "  Old Town Square! " }, 0, "old-town-square"],
  ["letters outside a-z drop out of the slug", { name: "Ünder—the Hill" }, 1, "nder-the-hill"],
  ["a name with no letters falls back to its place", { name: "!!" }, 2, "map-3"],
  ["a blank id and name fall back to its place", { id: "   ", name: "" }, 0, "map-1"],
  ["no map has no id", null, 0, null],
];

await runNamedCases(
  fixtures.map(([name, map, index, id]) => ({
    name,
    run: () => {
      const gameMap = map as GameMap | null;
      assert.equal(getMapId(gameMap, index), id);
      assert.equal(getMapId(gameMap, index), getGameMapId(gameMap, index), "client and server agree");
    },
  })),
);
