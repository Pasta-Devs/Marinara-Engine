/** The sheet a restart from Settings shows waits for an answer from the new server. */
import assert from "node:assert/strict";
import { nextRestartStep } from "../../../packages/client/src/lib/server-restart.js";

// The old server answers 503 from the restart request on, so any ok answer is the new server.
assert.equal(nextRestartStep("stopping", false), "starting");
assert.equal(nextRestartStep("starting", false), "starting");
assert.equal(nextRestartStep("starting", true), "back");
assert.equal(nextRestartStep("stopping", true), "back", "a fast restart can skip the down window");
assert.equal(nextRestartStep("back", false), "back", "back never goes backwards");
console.info("Server restart: the sheet waits for an answer from the new server.");
