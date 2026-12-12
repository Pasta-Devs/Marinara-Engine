// The Prompt viewer is called AIO now (owner call, fix round 4). Search lists it as "AIO", and typing its old name or
// "inspect" still finds it.
import assert from "node:assert/strict";
import { DEFAULT_COMMAND_CENTER_LABELS } from "../../../packages/client/src/lib/command-center-definitions.js";
import { createSystemCommandDefinitions } from "../../../packages/client/src/lib/command-center-system-commands.js";
import { searchOmnibar } from "../../../packages/client/src/lib/omnibar-search.js";

const commands = createSystemCommandDefinitions({});
const aio = commands.find((command) => command.id === "prompt-viewer");
assert.ok(aio, "AIO is a Search command");
assert.equal(aio.title, "AIO");
assert.equal(DEFAULT_COMMAND_CENTER_LABELS.promptViewer, "AIO");

const ids = (query: string) =>
  searchOmnibar(query, { commands, chats: [], resources: [], connections: [], askProfessorTitle: "Ask" }).map(
    (row) => row.id,
  );
for (const query of ["aio", "prompt viewer", "inspect", "pancake"]) {
  assert.ok(ids(query).includes("prompt-viewer"), `"${query}" finds AIO`);
}
assert.equal(ids("aio")[0], "prompt-viewer", "its name puts it first");

console.log("AIO search name: ok");
