import { agentRequiredConnection, type BuiltInAgentManifest } from "@marinara-engine/shared";

/** How many steps the How to list skips: an installed package needs no "Tap Get" (panel 4, #26). */
export function howToSteps<T>(steps: readonly T[], installed: boolean): readonly T[] {
  return installed ? steps.slice(1) : steps;
}

/**
 * The model an installed agent runs on, as the server picks it (agent-resolution.ts): its own pick, else the Agents
 * job's model (the on-device model when that is the Agents job), else none, which is the chat's model.
 */
export function agentRunsOn(args: {
  ownConnectionId: string | null | undefined;
  connections: ReadonlyArray<{ id: string; name?: unknown; model?: unknown; defaultForAgents?: unknown }> | undefined;
  sidecarAsAgentsDefault: boolean;
  sidecarModelName: string | null | undefined;
}): { name: string; agentsJob: boolean } | null {
  const label = (connection: { name?: unknown; model?: unknown } | undefined) =>
    (typeof connection?.name === "string" && connection.name.trim()) ||
    (typeof connection?.model === "string" && connection.model.trim()) ||
    null;
  if (args.ownConnectionId) {
    const name = label(args.connections?.find((connection) => connection.id === args.ownConnectionId));
    return name ? { name, agentsJob: false } : null;
  }
  if (args.sidecarAsAgentsDefault && args.sidecarModelName) return { name: args.sidecarModelName, agentsJob: true };
  const name = label(
    args.connections?.find(
      (connection) => connection.defaultForAgents === true || connection.defaultForAgents === "true",
    ),
  );
  return name ? { name, agentsJob: true } : null;
}

export type AgentCostLine = { key: string; params: Record<string, string | number> };

/**
 * What running an agent costs, in one line under its description (panel 4, #26): each run is one extra model call,
 * on the agent's own model when it has one, or the chat's. Only an agent the Engine runs in its reply pipeline gets
 * the when; one it runs another way, or one not installed yet, gets the plain sentence.
 */
export function agentCostLine(
  agent:
    | (Pick<BuiltInAgentManifest, "phase" | "runInterval" | "execution" | "requiresConnection"> & { id?: string })
    | undefined,
  agentModelName: string | null,
): AgentCostLine {
  if (!agent || (agent.execution && agent.execution !== "pipeline")) {
    return { key: "ui.agents.organizer.cost.generic", params: {} };
  }
  // An agent that draws makes two calls of different kinds: a text model writes the prompt, then the image
  // service draws it. Naming one model for both read as if the image service wrote the prompt (QC panel 8 V-72).
  if (
    agentModelName &&
    (agent.requiresConnection ?? (agent.id ? agentRequiredConnection(agent.id) : null)) === "image"
  ) {
    return { key: "ui.agents.organizer.cost.image", params: { model: agentModelName } };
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
