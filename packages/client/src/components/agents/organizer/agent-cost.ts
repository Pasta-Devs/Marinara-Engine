import type { BuiltInAgentManifest } from "@marinara-engine/shared";

/** How many steps the How to list skips: an installed package needs no "Tap Get" (panel 4, #26). */
export function howToSteps<T>(steps: readonly T[], installed: boolean): readonly T[] {
  return installed ? steps.slice(1) : steps;
}

export type AgentCostLine = { key: string; params: Record<string, string | number> };

/**
 * What running an agent costs, in one line under its description (panel 4, #26): each run is one extra model call,
 * on the agent's own model when it has one, or the chat's. Only an agent the Engine runs in its reply pipeline gets
 * the when; one it runs another way, or one not installed yet, gets the plain sentence.
 */
export function agentCostLine(
  agent: Pick<BuiltInAgentManifest, "phase" | "runInterval" | "execution" | "requiresConnection"> | undefined,
  agentModelName: string | null,
): AgentCostLine {
  if (!agent || (agent.execution && agent.execution !== "pipeline")) {
    return { key: "ui.agents.organizer.cost.generic", params: {} };
  }
  if (!agentModelName && agent.requiresConnection) return { key: "ui.agents.organizer.cost.generic", params: {} };
  const model = agentModelName ?? "";
  const modelParams: Record<string, string> = model ? { model } : {};
  const suffix = model ? "" : "OnChatModel";
  if (agent.runInterval && agent.runInterval > 1) {
    return { key: `ui.agents.organizer.cost.everyN${suffix}`, params: { count: agent.runInterval, ...modelParams } };
  }
  const when =
    agent.phase === "pre_generation" ? "beforeReply" : agent.phase === "parallel" ? "alongsideReply" : "afterReply";
  return { key: `ui.agents.organizer.cost.${when}${suffix}`, params: modelParams };
}
