import type { AgentProgressEntry } from "../stores/agent.store";

export type AgentTaskAgent = AgentProgressEntry["agents"][number];

/** One block of Agent activity: an agent's own requests, or one shared request that ran several agents together. */
export interface AgentTaskBlock {
  key: string;
  agents: AgentTaskAgent[];
  calls: AgentProgressEntry[];
}

/**
 * A chat's agent requests as Agent activity shows them (QC7 p11-11). Requests that ran the same agents in one run
 * share a block, so a batch of three agents is one block with its totals once, not three copies with identical
 * numbers. Also counts the agents and the requests, so the header can say "3 agents, 1 request".
 */
export function agentTaskBlocks(
  progress: readonly AgentProgressEntry[],
  chatId: string,
): { blocks: AgentTaskBlock[]; agentCount: number; requestCount: number } {
  const blocks = new Map<string, AgentTaskBlock>();
  const agentIds = new Set<string>();
  const requests = new Set<string>();
  for (const call of progress) {
    if (call.chatId !== chatId || call.agents.length === 0) continue;
    const ids = [...new Set(call.agents.map((agent) => agent.id))].sort();
    const key = `${call.runId}:${ids.join(",")}`;
    const block = blocks.get(key) ?? { key, agents: [], calls: [] };
    for (const agent of call.agents) {
      if (!block.agents.some((known) => known.id === agent.id)) block.agents.push(agent);
      agentIds.add(agent.id);
    }
    block.calls.push(call);
    blocks.set(key, block);
    requests.add(`${call.runId}:${call.callId}`);
  }
  return { blocks: [...blocks.values()], agentCount: agentIds.size, requestCount: requests.size };
}
