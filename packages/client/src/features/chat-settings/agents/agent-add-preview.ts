// The add-agent window's starting values and what its Add button saves. Chat Settings and the chat setup wizard
// both show the window, so both build it here.
import {
  DEFAULT_AGENT_CONTEXT_SIZE,
  DEFAULT_AGENT_MAX_TOKENS,
  DEFAULT_AGENT_TOOLS,
  MIN_AGENT_MAX_TOKENS,
  mergeBuiltInAgentSettings,
  normalizeIllustratorRunInterval,
  resolveDefaultAgentPromptTemplateId,
  type AgentPhase,
} from "@marinara-engine/shared";
import type { AgentConfigRow } from "../../../hooks/use-agents";
import { getAgentRunIntervalMeta } from "../../../lib/agent-cadence";
import {
  applyAgentAddSetupToAgentSettings,
  buildAgentAddMetadataPatch,
  buildInitialAgentAddSetupState,
  type AgentAddSetupState,
  type MusicProvider,
} from "../../../components/chat/AgentAddSetupFields";

export type AvailableAgent = {
  id: string;
  name: string;
  description: string;
  category: string;
  phase: AgentPhase;
  builtIn: boolean;
  runtimeDisabled?: boolean;
  execution?: "pipeline" | "feature" | "host";
  packageId?: string;
};

export type AgentAddPreview = {
  agent: AvailableAgent;
  config: AgentConfigRow | null;
  contextSize: number;
  maxTokens: number;
  runInterval: number | null;
  setup: AgentAddSetupState;
};

export function normalizePositiveInteger(value: unknown, fallback: number, max: number, min = 1): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(value)));
}

export function normalizeAgentMaxTokens(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_AGENT_MAX_TOKENS;
  return Math.max(MIN_AGENT_MAX_TOKENS, Math.trunc(value));
}

/** The window's starting values for an agent: its budget, its Run Interval and the setup fields. */
export function buildAgentAddPreview({
  agent,
  config,
  metadata,
  musicPlayerSource,
  roleplaySpriteScale,
  allowSecretPlot,
  chatCharacters,
}: {
  agent: AvailableAgent;
  config: AgentConfigRow | null;
  metadata: Record<string, unknown>;
  musicPlayerSource: MusicProvider;
  roleplaySpriteScale: number;
  allowSecretPlot: boolean;
  /** The chat's whole roster, with display names. */
  chatCharacters: Array<{ id: string; name: string }>;
}): AgentAddPreview {
  const mergedSettings = mergeBuiltInAgentSettings(agent.id, config?.settings);
  const intervalMeta = getAgentRunIntervalMeta(agent.id, agent.builtIn);
  return {
    agent,
    config,
    contextSize: normalizePositiveInteger(
      mergedSettings.contextSize,
      DEFAULT_AGENT_CONTEXT_SIZE,
      Number.MAX_SAFE_INTEGER,
    ),
    maxTokens: normalizeAgentMaxTokens(mergedSettings.maxTokens),
    runInterval: !intervalMeta
      ? null
      : agent.id === "illustrator"
        ? // Illustrator's Run Interval belongs to this chat; the agent's value (maybe saved as text) is only its default.
          (normalizeIllustratorRunInterval(metadata.illustratorRunInterval) ??
          normalizeIllustratorRunInterval(mergedSettings.runInterval) ??
          intervalMeta.defaultValue)
        : normalizePositiveInteger(
            mergedSettings.runInterval,
            intervalMeta.defaultValue,
            intervalMeta.max,
            intervalMeta.min,
          ),
    setup: buildInitialAgentAddSetupState({
      agentId: agent.id,
      settings: mergedSettings,
      metadata,
      musicPlayerSource,
      roleplaySpriteScale,
      allowSecretPlot,
      chatCharacters,
    }),
  };
}

/**
 * What Add saves: the agent's settings, and the patch for the chat's metadata. `installed` is whether the agent's
 * package is installed; `chatRunInterval` is the Run Interval the chat keeps for Illustrator, or null to keep none.
 */
export function buildAgentAddSave({
  preview,
  installed,
  metadata,
  allowSecretPlot,
  chatRunInterval,
}: {
  preview: AgentAddPreview;
  installed: boolean;
  metadata: Record<string, unknown>;
  allowSecretPlot: boolean;
  chatRunInterval: number | null;
}): { settings: Record<string, unknown>; metadataPatch: Record<string, unknown> } {
  const { agent, config, contextSize, maxTokens, runInterval, setup } = preview;
  let settings: Record<string, unknown> = {
    ...mergeBuiltInAgentSettings(agent.id, config?.settings),
    contextSize,
    maxTokens: normalizeAgentMaxTokens(maxTokens),
  };
  const intervalMeta = getAgentRunIntervalMeta(agent.id, installed);
  // Illustrator saves its Run Interval to this chat, so the agent's value stays the default for other chats.
  if (intervalMeta && runInterval != null && agent.id !== "illustrator") settings.runInterval = runInterval;
  settings = applyAgentAddSetupToAgentSettings(agent.id, setup, settings, { allowSecretPlot });
  const enabledTools = settings.enabledTools;
  if (
    installed &&
    (!Array.isArray(enabledTools) ||
      (agent.id === "spotify" && settings.musicProvider === "spotify" && enabledTools.length === 0))
  ) {
    settings.enabledTools = DEFAULT_AGENT_TOOLS[agent.id] ?? [];
  }
  const metadataPatch = buildAgentAddMetadataPatch(agent.id, setup, metadata, {
    allowSecretPlot,
    defaultPromptTemplateId: resolveDefaultAgentPromptTemplateId(settings),
    runInterval: chatRunInterval,
    illustratorDefaults: {
      includeCharacterAppearance: settings.includeCharacterAppearance === true,
      useAvatarReferences: settings.useAvatarReferences === true,
      runInterval: intervalMeta
        ? (normalizeIllustratorRunInterval(settings.runInterval) ?? intervalMeta.defaultValue)
        : undefined,
    },
  });
  return { settings, metadataPatch };
}
