// Panel 4, #26: Autonomous Messages and agent pages say each run is a model call, and an installed package's
// How to no longer starts with "Tap Get".
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  agentCostLine,
  agentRunsOn,
  howToSteps,
} from "../../../packages/client/src/components/agents/organizer/agent-cost.js";

const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;

// Autonomous Messages: the cost note sits in the new chat's setup and in Chat settings.
assert.match(
  en["ui.chat.conversationquicksetup.charactersCanMessageYouFirstWhenYouAreInactive"]!,
  /Each message is a model call/u,
);
assert.match(
  en["ui.chat.chatsettingsdrawer.charactersMessageYouWhenYouReInactiveEvenWithout"]!,
  /Each message is a model call/u,
);

// How to: installed skips step 1 ("Tap Get"), the rest renumber from 1 on the page.
assert.deepEqual(howToSteps([1, 2, 3], false), [1, 2, 3]);
assert.deepEqual(howToSteps([1, 2, 3], true), [2, 3]);
for (const type of ["agent", "app", "game"]) assert.match(en[`ui.agents.organizer.steps.${type}.step1`]!, /Get/u);

// Cost line.
const pipeline = { phase: "post_processing" as const };
assert.deepEqual(agentCostLine(undefined, null), { key: "ui.agents.organizer.cost.generic", params: {} });
assert.deepEqual(agentCostLine(pipeline, null), { key: "ui.agents.organizer.cost.afterReplyOnChatModel", params: {} });
assert.deepEqual(agentCostLine({ phase: "pre_generation" }, "Fast model"), {
  key: "ui.agents.organizer.cost.beforeReply",
  params: { model: "Fast model" },
});
assert.deepEqual(agentCostLine({ phase: "parallel", runInterval: 5 }, null), {
  key: "ui.agents.organizer.cost.everyNOnChatModel",
  params: { count: 5 },
});
assert.equal(agentCostLine({ phase: "parallel", execution: "feature" }, null).key, "ui.agents.organizer.cost.generic");
assert.equal(
  agentCostLine({ phase: "post_processing", requiresConnection: "image" }, null).key,
  "ui.agents.organizer.cost.generic",
  "an image agent never runs on the chat model",
);
// QC panel 8 V-72: an image agent names both calls, the text model's prompt and the image service's picture.
assert.deepEqual(agentCostLine({ id: "illustrator", phase: "post_processing" }, "NovelAI (Agents job)"), {
  key: "ui.agents.organizer.cost.image",
  params: { model: "NovelAI (Agents job)" },
});
assert.match(en["ui.agents.organizer.cost.image"]!, /text-model call on \{\{model\}\}.*image service/u);
for (const phase of ["pre_generation", "parallel", "post_processing"] as const) {
  for (const model of [null, "M"]) {
    const line = agentCostLine({ phase }, model);
    assert.ok(en[line.key], `${line.key} has words`);
    assert.match(en[line.key]!, /model call/u);
  }
}
for (const model of [null, "M"]) assert.ok(en[agentCostLine({ phase: "parallel", runInterval: 3 }, model).key]);

console.info("Agent cost notes: Autonomous Messages and agent pages state the model call; no Tap Get once installed.");

// QC panel 6 p4-01: with no model of its own, an agent names the Agents job's model, as the server runs it.
const rows = [
  { id: "chat", name: "Chat model" },
  { id: "jobs", model: "mock-small-8b", defaultForAgents: "true" },
];
const runsOn = (ownConnectionId: string | null, sidecarAsAgentsDefault = false) =>
  agentRunsOn({ ownConnectionId, connections: rows, sidecarAsAgentsDefault, sidecarModelName: "Gemma on device" });
assert.deepEqual(runsOn("chat"), { name: "Chat model", agentsJob: false });
assert.deepEqual(runsOn(null), { name: "mock-small-8b", agentsJob: true });
assert.deepEqual(runsOn(null, true), { name: "Gemma on device", agentsJob: true });
assert.equal(
  agentRunsOn({
    ownConnectionId: null,
    connections: [rows[0]!],
    sidecarAsAgentsDefault: false,
    sidecarModelName: null,
  }),
  null,
  "no Agents job model: the chat's model",
);
assert.match(en["ui.agents.organizer.cost.agentsJobModel"]!, /\{\{model\}\}/u);
