import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { AgentContext, AgentResult } from "../../packages/shared/src/index.js";
import type { AgentExecConfig } from "../../packages/server/src/services/agents/agent-executor.js";
import {
  assertCapabilityAgentRuntimeServiceRegistration,
  finalizeCapabilityAgentResults,
  prepareCapabilityAgentContexts,
  shouldDeferCapabilityAgentResult,
} from "../../packages/server/src/services/capability-packages/capability-agent-runtime.service.js";
import {
  registerCapabilityService,
  resetCapabilityServices,
} from "../../packages/server/src/services/capability-packages/capability-service-registry.service.js";
import { withDeadline } from "../../packages/server/src/services/capability-packages/capability-prompt-context.service.js";

const agent = {
  id: "memory-nag-config",
  type: "memory-nag",
  name: "Memory Nag",
  phase: "post_processing",
  connectionId: null,
  settings: {},
} as AgentExecConfig;
const context = {
  chatId: "chat-1",
  chatMode: "roleplay",
  recentMessages: [],
  mainResponse: "Pierro asks about the promise.",
  gameState: null,
  characters: [],
  memory: {},
} as AgentContext;
const result: AgentResult = {
  agentId: agent.id,
  agentType: agent.type,
  type: "memory_nag",
  data: { memoryIds: ["promise"] },
  tokensUsed: 1,
  durationMs: 1,
  success: true,
  error: null,
};

resetCapabilityServices();
assert.doesNotThrow(() =>
  assertCapabilityAgentRuntimeServiceRegistration("memory-nag", ["agent-runtime"], "agent-runtime:memory-nag"),
);
assert.throws(
  () => assertCapabilityAgentRuntimeServiceRegistration("other-package", ["agent-runtime"], "agent-runtime:memory-nag"),
  /cannot register an agent runtime for another package/,
);
assert.throws(
  () => assertCapabilityAgentRuntimeServiceRegistration("memory-nag", [], "agent-runtime:memory-nag"),
  /must declare the "agent-runtime" permission/,
);
const release = registerCapabilityService("agent-runtime:memory-nag", {
  prepareContext: () => ({ candidates: [{ id: "promise" }] }),
  finalizeResult: ({ result: input }: { result: AgentResult }) => ({
    ...input,
    data: { nags_needed: true, memoryIds: ["promise"] },
  }),
});
assert.equal(shouldDeferCapabilityAgentResult("memory-nag"), true);
assert.equal(shouldDeferCapabilityAgentResult("memory-nag", true), false);
assert.equal(shouldDeferCapabilityAgentResult("ordinary-agent"), false);

const prepared = await prepareCapabilityAgentContexts([agent], context);
assert.deepEqual(prepared.memory._capabilityAgentContexts, {
  "memory-nag": { candidates: [{ id: "promise" }] },
});
const finalized = await finalizeCapabilityAgentResults([result], [agent], prepared);
assert.deepEqual(finalized[0]?.data, { nags_needed: true, memoryIds: ["promise"] });

const retrySource = (name: string) =>
  readFileSync(
    new URL(`../../packages/server/src/services/generation/agent-retry/${name}.ts`, import.meta.url),
    "utf8",
  );
const retryExecutionSource = retrySource("retry-agent-execution");
const retryBatchStart = retryExecutionSource.indexOf("export async function executeRetryBatches(");
const retryBatchEnd = retryExecutionSource.indexOf("function mergeRetryPairedBuiltInRewriteAgents", retryBatchStart);
const retryBatchSource = retryExecutionSource.slice(retryBatchStart, retryBatchEnd);
assert.ok(retryBatchStart >= 0 && retryBatchEnd > retryBatchStart);
assert.match(
  retryBatchSource,
  /prepareCapabilityAgentContexts\(groupAgents, group\.context\)[\s\S]*executeAgentBatch\(\s*configs,\s*preparedGroupContext/u,
  "manual Agent reruns must prepare capability runtime context before building provider requests",
);
const retryRunSource = retrySource("run-agent-retry");
const retryFinalizeStart = retryRunSource.indexOf("results = await Promise.all(");
const retryResultEventsStart = retryRunSource.indexOf("// ── Pre-validate expression results", retryFinalizeStart);
const retryFinalizeSource = retryRunSource.slice(retryFinalizeStart, retryResultEventsStart);
assert.ok(retryFinalizeStart >= 0 && retryResultEventsStart > retryFinalizeStart);
assert.match(
  retryFinalizeSource,
  /finalizeCapabilityAgentResults\(\[result\], \[entry\.resolved\], preparedContext\)/u,
  "manual Agent reruns must finalize capability results before they are emitted or persisted",
);
await assert.rejects(withDeadline(new Promise(() => undefined), "agent-runtime regression", 5), /exceeded 5ms/);

release();
let activeFinalizers = 0;
let peakFinalizers = 0;
const finishRelease = registerCapabilityService("agent-runtime:memory-nag", {
  finalizeResult: async ({ result: input }: { result: AgentResult }) => {
    activeFinalizers++;
    peakFinalizers = Math.max(peakFinalizers, activeFinalizers);
    try {
      await new Promise<void>((done) => setTimeout(done, 10));
      return input;
    } finally {
      activeFinalizers--;
    }
  },
});
try {
  const agents = [agent, { ...agent, id: "second-finalizer" }];
  const results = [result, { ...result, agentId: "second-finalizer" }];
  for (const sequentialExecution of [false, true]) {
    peakFinalizers = 0;
    const finalized = await finalizeCapabilityAgentResults(results, agents, {
      ...context,
      chatMode: "game",
      sequentialExecution,
    });
    assert.deepEqual(finalized, results);
    assert.equal(
      peakFinalizers,
      sequentialExecution ? 1 : 2,
      "package finalizers share the opt-in Game sequence even when they start extra model work",
    );
  }
} finally {
  finishRelease();
}
resetCapabilityServices();
console.info("Capability agent runtime regression passed");
