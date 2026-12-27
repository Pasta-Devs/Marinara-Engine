// Agent Loadout Cost Estimator
// Estimates the per-turn cost of an enabled agent set, so the UI can show "~N tokens · ~M extra
// calls" beside the agent picker. Rough on purpose: it says when a loadout gets heavy, not what
// it will be billed.
//
//   - instructionTokens: sum of agents' prompt-template token estimates. Does NOT include the chat
//     context (recent messages, cards, persona, lorebook, summary) each call also carries, so real
//     usage is substantially higher. UI copy should make that clear.
//   - extraCalls: count of distinct (phase × connection × execution lane) groups, as
//     `packages/server/src/services/agents/agent-pipeline.ts` batches them into LLM calls. Rewrite
//     agents use a dedicated lane and never share tracker calls. An agent with its own request
//     (`ownRequest`) is one call of its own. Tool-using agents run alone and add one more call
//     each, which this ignores.

import type { AgentPhase } from "../types/agent.js";
import { estimateTextTokens } from "./token-estimator.js";

/** Minimal shape needed to estimate an agent's contribution. */
export interface AgentCostInput {
  /** Agent type identifier, e.g. "world-state". Used to special-case static agents. */
  type: string;
  phase: AgentPhase;
  /** Per-agent connection override; falls back to the chat default when null. */
  connectionId: string | null;
  /** Resolved prompt template (custom override OR built-in default). */
  promptTemplate: string;
  /** Resolved output format, used to isolate custom rewrite agents. */
  resultType?: string;
  /** The user turned off "Share requests with other agents", so this agent is one call of its own. */
  ownRequest?: boolean;
}

export interface AgentLoadCost {
  instructionTokens: number;
  extraCalls: number;
  /** Soft warning level. "high" when the loadout crosses a threshold likely to
   *  matter on small-context (~8k) local models. */
  level: "ok" | "high";
}

// Rough thresholds:
//   - 4 extra calls roughly doubles a typical 2-call baseline.
//   - 4000 instruction tokens fills ~50% of an 8k local-model context.
export const AGENT_COST_HIGH_CALLS = 4;
export const AGENT_COST_HIGH_TOKENS = 4000;

/**
 * Agents whose template contributes to the main prompt but do NOT trigger an
 * extra LLM call.
 *
 * `knowledge-retrieval` and `knowledge-router` ARE separate inference calls
 * (they ask the LLM to pick or summarize lorebook entries), so they are not
 * in this set.
 */
const NO_EXTRA_CALL_AGENT_TYPES = new Set<string>();
const BUILT_IN_REWRITE_AGENT_TYPES = new Set(["prose-guardian", "continuity", "html"]);

function getAgentCostLane(agent: AgentCostInput): "rewrite" | "standard" {
  return agent.resultType === "text_rewrite" || BUILT_IN_REWRITE_AGENT_TYPES.has(agent.type) ? "rewrite" : "standard";
}

export function estimateAgentLoadCost(enabled: AgentCostInput[], defaultConnectionId: string | null): AgentLoadCost {
  let instructionTokens = 0;
  const callKeys = new Set<string>();

  for (const a of enabled) {
    instructionTokens += estimateTextTokens(a.promptTemplate);
    if (NO_EXTRA_CALL_AGENT_TYPES.has(a.type)) continue;
    const connection = a.connectionId ?? defaultConnectionId ?? "default";
    callKeys.add(`${a.phase}::${connection}::${getAgentCostLane(a)}${a.ownRequest ? `::${a.type}` : ""}`);
  }

  const extraCalls = callKeys.size;
  const level: "ok" | "high" =
    extraCalls >= AGENT_COST_HIGH_CALLS || instructionTokens >= AGENT_COST_HIGH_TOKENS ? "high" : "ok";

  return { instructionTokens, extraCalls, level };
}
