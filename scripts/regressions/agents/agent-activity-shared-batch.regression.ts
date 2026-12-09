// QC7 p11-11: Agent activity shows one shared request for a batch of agents once, with its numbers once, and counts
// agents and requests apart ("3 agents, 1 request"), not "1 agent triggered" beside three identical copies.
import assert from "node:assert/strict";
import { agentTaskBlocks } from "../../../packages/client/src/lib/agent-task-blocks.js";

const call = (runId: string, callId: string, agents: Array<[string, string]>) => ({
  chatId: "chat",
  runId,
  callId,
  agents: agents.map(([id, type]) => ({ id, type, name: type, phase: "post_processing" })),
  stage: "received" as const,
  receivedChunks: 4,
  receivedCharacters: 40,
  elapsedMs: 1000,
  startedAt: 0,
  receivedAt: 0,
});

const batch = agentTaskBlocks(
  [
    call("run", "batch", [
      ["a", "world-state"],
      ["b", "expression"],
      ["c", "background"],
    ]),
  ],
  "chat",
);
assert.equal(batch.blocks.length, 1, "one block for the shared request");
assert.equal(batch.blocks[0]!.agents.length, 3);
assert.equal(batch.agentCount, 3);
assert.equal(batch.requestCount, 1);

// An agent with two requests of its own in one run is one block of two requests; another run is its own block.
const own = agentTaskBlocks(
  [
    call("run", "one", [["a", "echo"]]),
    call("run", "two", [["a", "echo"]]),
    call("other", "three", [["a", "echo"]]),
    { ...call("run", "elsewhere", [["z", "echo"]]), chatId: "another chat" },
  ],
  "chat",
);
assert.deepEqual(
  own.blocks.map((block) => block.calls.length),
  [2, 1],
);
assert.equal(own.agentCount, 1);
assert.equal(own.requestCount, 3);
console.log("agent activity shared batch: ok");
