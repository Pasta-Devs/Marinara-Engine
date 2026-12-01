import { LOCAL_SIDECAR_CONNECTION_ID } from "@marinara-engine/shared";
import { isLocalInferenceBaseUrl } from "../../middleware/ip-allowlist.js";

export type AgentConnectionWarning = {
  code: "local_sidecar_unavailable" | "default_agent_connection_active" | "agent_connection_unavailable";
  severity: "warning";
  message: string;
  agentNames: string[];
  fallbackPrevented?: true;
  connectionId?: string;
  connectionName?: string;
  model?: string;
};

export function isLocalSidecarConnectionId(connectionId: unknown): boolean {
  return connectionId === LOCAL_SIDECAR_CONNECTION_ID;
}

export function resolveAgentConnectionId(args: {
  requestedConnectionId: string | null | undefined;
  defaultAgentConnectionId: string | null | undefined;
  localSidecarAvailable: boolean;
}): string | null | "skip-local-sidecar" {
  if (isLocalSidecarConnectionId(args.requestedConnectionId) && !args.localSidecarAvailable) {
    return "skip-local-sidecar";
  }

  return args.requestedConnectionId ?? args.defaultAgentConnectionId ?? null;
}

/**
 * Whether agents on the default agent connection may cost money, so the "may bill that provider" warning is worth
 * showing. The built-in model and a server on this machine or this network (Ollama, KoboldCpp, llama.cpp) bill
 * nothing (QC panel 2, p4-14: the warning showed for a model at 127.0.0.1).
 */
export function defaultAgentConnectionMayBill(conn: { id: string; baseUrl?: unknown }): boolean {
  if (isLocalSidecarConnectionId(conn.id)) return false;
  const baseUrl = typeof conn.baseUrl === "string" ? conn.baseUrl.trim() : "";
  return !(baseUrl && isLocalInferenceBaseUrl(baseUrl));
}

function formatAgentNameList(agentNames: string[]): string {
  if (agentNames.length === 0) return "Agent";
  if (agentNames.length === 1) return agentNames[0]!;
  return `${agentNames.slice(0, -1).join(", ")} and ${agentNames.at(-1)}`;
}

export function buildLocalSidecarUnavailableWarning(agentNames: string[]): AgentConnectionWarning {
  const normalizedNames = agentNames.length > 0 ? agentNames : ["Agent"];
  const agentList = formatAgentNameList(normalizedNames);
  const noun = normalizedNames.length === 1 ? "this agent" : "these agents";

  return {
    code: "local_sidecar_unavailable",
    severity: "warning",
    agentNames: normalizedNames,
    fallbackPrevented: true,
    message: `${agentList} requested Local Model, but the local sidecar is unavailable. Marinara skipped ${noun} instead of falling back to a paid API connection.`,
  };
}

export function buildDefaultAgentConnectionWarning(args: {
  agentNames: string[];
  connectionId: string;
  connectionName: string;
  model: string;
}): AgentConnectionWarning {
  const normalizedNames = args.agentNames.length > 0 ? args.agentNames : ["Agent"];
  const agentList = formatAgentNameList(normalizedNames);
  const noun = normalizedNames.length === 1 ? "agent is" : "agents are";

  return {
    code: "default_agent_connection_active",
    severity: "warning",
    agentNames: normalizedNames,
    connectionId: args.connectionId,
    connectionName: args.connectionName,
    model: args.model,
    message: `${agentList} ${noun} using the default agent connection "${args.connectionName}" (${args.model}). If this is a paid API model, agent calls may bill that provider.`,
  };
}

export function buildAgentConnectionUnavailableWarning(args: {
  agentNames: string[];
  reason: string;
  connectionName?: string;
}): AgentConnectionWarning {
  const normalizedNames = args.agentNames.length > 0 ? args.agentNames : ["Agent"];
  const agentList = formatAgentNameList(normalizedNames);
  const noun = normalizedNames.length === 1 ? "this agent" : "these agents";
  const connectionText = args.connectionName ? ` "${args.connectionName}"` : "";

  return {
    code: "agent_connection_unavailable",
    severity: "warning",
    agentNames: normalizedNames,
    fallbackPrevented: true,
    connectionName: args.connectionName,
    message: `${agentList} could not use agent connection${connectionText}: ${args.reason}. Marinara skipped ${noun} instead of falling back to the main chat model.`,
  };
}
