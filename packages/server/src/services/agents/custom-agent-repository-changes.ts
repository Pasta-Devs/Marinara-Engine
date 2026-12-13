// Custom agent repositories without the download, archive, hashes or files: the ruleset checks and namespaced ids, the
// agent settings built from a definition, which local agents a repository manages, which of their fields changed and
// whether a sync needs confirming. custom-agent-repositories.service.ts downloads, reads and hashes the archive and keeps
// the repository list on disk.
import { z } from "zod";
import {
  communityRulesetId,
  CUSTOM_AGENT_IMPORT_SOURCE_SETTING,
  CUSTOM_AGENT_PERMISSIONS_EXPLICIT_SETTING,
  normalizeCustomAgentCapabilities,
  parseAgentSettingsRecord,
  parseRulesetDefinition,
  RULESET_LOCAL_NAMESPACE,
  type CreateAgentConfigInput,
  type CustomAgentRepository,
  type CustomAgentRepositoryPreview,
  type PackagedAgentDefinition,
  type RulesetDefinition,
} from "@marinara-engine/shared";
import type { createAgentsStorage } from "../storage/agents.storage.js";

const SOURCE_SETTINGS_KEY = "customAgentRepositorySource";

const sourceSchema = z
  .object({
    repositoryId: z.string(),
    repositoryUrl: z.string().url(),
    agentId: z.string(),
  })
  .strict();

export type RepositoryIdentity = Pick<CustomAgentRepository, "id" | "url" | "owner" | "name">;
export type StoredAgent = Awaited<ReturnType<ReturnType<typeof createAgentsStorage>["list"]>>[number];

/** One `<top>/rulesets/*.json` entry as it came out of the archive. `text` is null when the file is
 *  too large or not valid UTF-8, which makes that one file unusable (`issue` says why) rather than
 *  refusing the whole repository. */
export interface RepositoryRulesetFile {
  file: string;
  text: string | null;
  issue?: string;
}

export interface CustomAgentRepositoryContents {
  definitions: PackagedAgentDefinition[];
  rulesets: RepositoryRulesetFile[];
}

/** One ruleset file after validation: either a ruleset ready to store, or the reasons it is not one.
 *  An unusable file is a single row the user sees and the confirm skips, never a failed repository:
 *  one author's typo must not take the agents and the other rulesets down with it. */
export interface RepositoryRulesetCandidate {
  file: string;
  ruleset: { rulesetId: string; definition: RulesetDefinition; text: string } | null;
  issues: string[];
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entry]) => `${JSON.stringify(key)}:${stableJson(entry)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

/** Validate each ruleset file and give it the namespaced id it would be installed under. The
 *  document itself always carries the bare id; the repository owner is the namespace, so two authors
 *  can both publish a `v20` and neither can take an official ruleset's id. Pure. */
export function classifyRepositoryRulesets(
  owner: string,
  files: readonly RepositoryRulesetFile[],
): RepositoryRulesetCandidate[] {
  const claimedBy = new Map<string, string>();
  return files.map(({ file, text, issue }): RepositoryRulesetCandidate => {
    const unusable = (...issues: string[]): RepositoryRulesetCandidate => ({ file, ruleset: null, issues });
    // `local/` is where rulesets imported from a file live. A GitHub account that happens to be
    // called "local" must not be able to file its rulesets among the user's own.
    if (owner === RULESET_LOCAL_NAMESPACE) {
      return unusable(`Rulesets cannot be installed from an account named "${RULESET_LOCAL_NAMESPACE}"`);
    }
    if (text === null) return unusable(issue ?? "The file is not valid UTF-8 text");
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return unusable("The file is not valid JSON");
    }
    // Reserved ids fail here: `parseRulesetDefinition` already refuses the Engine's own ruleset ids.
    const parsed = parseRulesetDefinition(json);
    if (!parsed.ok) return unusable(...parsed.issues.slice(0, 5));
    const claimed = claimedBy.get(parsed.definition.id);
    if (claimed) return unusable(`${claimed} already publishes the ruleset id "${parsed.definition.id}"`);
    try {
      const rulesetId = communityRulesetId(owner, parsed.definition.id);
      claimedBy.set(parsed.definition.id, file);
      return { file, ruleset: { rulesetId, definition: parsed.definition, text }, issues: [] };
    } catch (error) {
      return unusable(error instanceof Error ? error.message : "The ruleset id cannot be namespaced");
    }
  });
}

function sourceFor(settings: unknown) {
  return sourceSchema.safeParse(parseAgentSettingsRecord(settings)[SOURCE_SETTINGS_KEY]).data ?? null;
}

export function withoutSource(settings: unknown): Record<string, unknown> {
  const parsed = parseAgentSettingsRecord(settings);
  const { [SOURCE_SETTINGS_KEY]: _source, ...rest } = parsed;
  return rest;
}

export function buildRepositoryAgentInput(
  repository: RepositoryIdentity,
  definition: PackagedAgentDefinition,
): CreateAgentConfigInput {
  const requestedSettings: Record<string, unknown> = {
    ...(definition.defaultSettings ?? {}),
    ...(definition.author ? { author: definition.author } : {}),
    ...(definition.defaultTools ? { enabledTools: [...definition.defaultTools] } : {}),
    ...(definition.promptTemplates
      ? { promptTemplates: definition.promptTemplates.map((template) => ({ ...template })) }
      : {}),
    ...(definition.defaultInjectAsSection !== undefined ? { injectAsSection: definition.defaultInjectAsSection } : {}),
    ...(definition.runInterval !== undefined ? { runInterval: definition.runInterval } : {}),
    ...(definition.resultType !== undefined ? { resultType: definition.resultType } : {}),
    ...(definition.modeAllowlist ? { modeAllowlist: [...definition.modeAllowlist] } : {}),
    category: definition.category,
  };
  const requestedCapabilities = normalizeCustomAgentCapabilities({
    ...requestedSettings,
    [CUSTOM_AGENT_PERMISSIONS_EXPLICIT_SETTING]: false,
  });
  const settings: Record<string, unknown> = {
    ...requestedSettings,
    customCapabilities: requestedCapabilities,
    [CUSTOM_AGENT_PERMISSIONS_EXPLICIT_SETTING]: true,
    [CUSTOM_AGENT_IMPORT_SOURCE_SETTING]: "repository",
    [SOURCE_SETTINGS_KEY]: {
      repositoryId: repository.id,
      repositoryUrl: repository.url,
      agentId: definition.id,
    },
  };
  return {
    type: `repo-${repository.id}-${definition.id}`,
    name: definition.name,
    description: definition.description,
    phase: definition.phase,
    connectionId: null,
    imagePath: null,
    promptTemplate: definition.defaultPromptTemplate,
    settings,
  };
}

export function changedFields(current: StoredAgent, desired: CreateAgentConfigInput): string[] {
  const fields: string[] = [];
  if (current.name !== desired.name) fields.push("name");
  if (current.description !== desired.description) fields.push("description");
  if (current.phase !== desired.phase) fields.push("phase");
  if (current.promptTemplate !== desired.promptTemplate) fields.push("prompt");
  if (stableJson(parseAgentSettingsRecord(current.settings)) !== stableJson(desired.settings))
    fields.push("settings/tools");
  return fields;
}

export function managedAgentsForRepository(agents: StoredAgent[], repositoryId: string) {
  const managed = new Map<string, StoredAgent>();
  for (const agent of agents) {
    const source = sourceFor(agent.settings);
    if (source?.repositoryId !== repositoryId) continue;
    if (managed.has(source.agentId)) throw new Error(`Repository has duplicate local agent ${source.agentId}`);
    managed.set(source.agentId, agent);
  }
  return managed;
}

export function hasContentChanges(preview: CustomAgentRepositoryPreview) {
  // An unusable or conflicting ruleset changes nothing on confirm, so it does not ask for one.
  return (
    preview.changes.some((change) => change.status !== "unchanged") ||
    preview.rulesets.some((ruleset) => ruleset.status === "new" || ruleset.status === "new-version")
  );
}
