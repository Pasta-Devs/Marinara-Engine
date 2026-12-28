import assert from "node:assert/strict";
import { gameCardIds, mergeCardsById, withChatPersona } from "../../../packages/client/src/lib/chat-cards.js";

const gameSetupConfig = { partyCharacterIds: ["party"], gmCharacterId: "gm" };
assert.deepEqual(gameCardIds({ gameSetupConfig }), ["party", "gm"]);
assert.deepEqual(gameCardIds({ gameSetupConfig, gameGmCharacterId: "new", gamePartyCharacterIds: ["guest"] }), [
  "guest",
  "new",
]);
assert.deepEqual(gameCardIds({ gameSetupConfig, gameGmCharacterId: null, gamePartyCharacterIds: [] }), []);
assert.deepEqual(gameCardIds({ gamePartyCharacterIds: [null, 2, " "] }), []);

const first = { id: "a", name: "First" };
const second = { id: "b", name: "Second" };
const moved = { id: "c", name: "Moved" };
const list = [second, first, second];
const extra = [null, first, moved, undefined, moved];
assert.deepEqual(mergeCardsById(list, extra), [second, first, moved]);
assert.deepEqual(list, [second, first, second]);
assert.deepEqual(extra, [null, first, moved, undefined, moved]);
assert.deepEqual(mergeCardsById(undefined, extra), [first, moved]);
assert.deepEqual(mergeCardsById(undefined, [null, undefined]), []);
assert.deepEqual(withChatPersona([second, first], moved), [second, first, moved]);
assert.deepEqual(withChatPersona([first, first], first), [first]);
assert.deepEqual(withChatPersona(undefined, moved), [moved]);
assert.deepEqual(withChatPersona([first], null), [first]);
assert.deepEqual(withChatPersona(undefined, undefined), []);
assert.equal(mergeCardsById([first], [first])[0], first);
process.stdout.write("Chat cards regression passed.\n");
