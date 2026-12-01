import assert from "node:assert/strict";
import {
  isGameStateLoaded,
  noteGameStateLoaded,
  useGameStateStore,
} from "../../../packages/client/src/stores/game-state.store.js";

// QC Dec 1 #24: a chat without a game state left the store empty, so every view that loads it on mount asked the
// server again (opening Chat settings over a Roleplay chat fetched it once more). An empty answer counts as loaded for
// a short while, but never while another chat's state is still in the store.
const store = () => useGameStateStore.getState();

store().setGameState(null);
assert.equal(isGameStateLoaded("a"), false, "nothing known yet: load it");
noteGameStateLoaded("a", null);
assert.equal(isGameStateLoaded("a"), true, "chat a had none a moment ago: no second request");

store().setGameState({ chatId: "b" } as never);
noteGameStateLoaded("b", { chatId: "b" } as never);
assert.equal(isGameStateLoaded("b"), true, "chat b's state is in the store");
assert.equal(isGameStateLoaded("a"), false, "back to chat a with b's state still shown: load a again");

store().setGameState(null);
const realNow = Date.now;
Date.now = () => realNow() + 31_000;
assert.equal(isGameStateLoaded("a"), false, "an empty answer is only trusted for a short while");
Date.now = realNow;
noteGameStateLoaded("a", { chatId: "a" } as never);
assert.equal(isGameStateLoaded("a"), false, "a state that arrived later clears the empty note");
