import { sha256Hex } from "../../utils/sha256.js";
import { and, eq } from "../../db/file-query.js";
import {
  BUILT_IN_AGENTS,
  DEFAULT_AGENT_PROMPT_TEMPLATE_ID,
  getDefaultAgentPrompt,
  getDefaultBuiltInAgentSettings,
  ILLUSTRATOR_APPEARANCE_DEFAULT_VERSION,
  normalizeAgentPhaseForType,
  normalizeAgentPromptTemplateOptions,
  parseAgentSettingsRecord,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { agentConfigs } from "../../db/schema/index.js";
import { logger } from "../../lib/logger.js";

const LEGACY_V1_DEFAULT_AGENT_PROMPT_HASHES: Record<string, readonly string[]> = {
  background: ["9f4fd2708eb348513e6b2b95587489cd979a7dc4b75f123954ec8b099db8851e"],
  "card-evolution-auditor": ["072541f4141f847d8cf2baa6f72453ce246bd5c740c79cb542608a919e67b47f"],
  "character-tracker": [
    "218f705897344e1e80e1fe46ea7141e73d49a82a7c67d503dd2d52c5b7582fad",
    "e420dbe6b465f567034b02f33a721fd7eb42db120705f7841ed512b2857a62c3",
  ],
  combat: ["f87d476689f057e3734122fc82b8d6b0242c3a2ce10c7ffb2a9433507483cfa8"],
  continuity: ["dc641e82eeb0829f486e99251b238ec22abb909e96f76d6f85b89bf2693fc709"],
  "custom-tracker": [
    "1aee6c869521f11de7ca095bf1b1eaf6292edce863e2e8400fe2f9091025df30",
    "5890c0fea70a509743cd75fa208d1a7b7026842fdd4464fb18940026d853b948",
  ],
  cyoa: ["bea961d2292f945599fd16ff3a5860c40f86bd2277e5c65787c13eda5b568b36"],
  director: ["644db63004a6cf58e747b2ca762084100789e8d5c0b29a3f1bdb1fec40ca4419"],
  "echo-chamber": ["ffaedffd762de790445333550a22319daee5be6176c03dfee772dda37636191e"],
  expression: ["a0dae5ce04e79b55bcb95e375e65d1bbbbdcf36df4c2882635053a4a25e37d2e"],
  haptic: [
    "b859e11b47cfaf71addf1098d89f220e463eae709e74c7a11351a4647034a26f",
    "cd4c7a5c21c310b7c8a3798a8d1bcc9d6eb62fb1753a409de8f3d732e623c85e",
  ],
  html: [
    "2a0e9739c529c39dd5b9e879b3eed9f05f8dec0f0f46319b6fd159515079dec0",
    "4675d053812349b7500998044af68f319dc6a947ba047614a07e83fab4a87bf6",
  ],
  "inventory-tracker": ["ed1c38fb445c42ae19dd409266786e4de697a484b23dbc1e0e2a0ac385de9a19"],
  illustrator: ["4ea814bcf6c4037faa2431e7163bb889f74736400e708bb817497899b3a8c117"],
  "knowledge-retrieval": ["4fa6d82e162c5c6249e726d618b5a4dfb04f51166ee9a06a5a82c7b1e8fe6e16"],
  "knowledge-router": ["c9c06d85a9966b8d4391542a5e41faee743e02723f0f239780a6c1c2ee2d29be"],
  "lorebook-keeper": ["fcadcc038895e3afaf9fa421decdfbbd4cac883d2c1212b14e2ba1fa26adffed"],
  "persona-stats": [
    "1231c0c952de1dbb031756f371c89467d3a2ef53f7aaa126247ec34b74b118e5",
    "50733b7f8f37c62459b1ac49e6dff49d259d73897bab91e53850184be0ce99b3",
  ],
  "prose-guardian": ["8cf9672b67ded7204efc3ffd4ab31ad3796896b0cadb2191fe6d0a728129956b"],
  quest: ["74ed682013c1b99742e184fdb6df5f7d6ba8bfc9d6fb52f809d5e9b0ac86645b"],
  spotify: ["228be333d2af8de652cf868cb033f9d2091bc991ec9f316f7e8115b438386581"],
  "world-state": [
    "08e275fbcf15de0bc7962ff0f950f0635381af8dca5aeab83e1c928ce2010512",
    "2f1e61c849c8b9e1db31b3ae7083514cfad14dfe3b1a46f331c1929a7336f31a",
  ],
};

const LEGACY_BUILT_IN_AGENT_DESCRIPTIONS: Record<string, readonly string[]> = {
  html: [
    "Adds immersive HTML/CSS/JS formatting instructions to the last Roleplay user prompt without running a separate agent call.",
  ],
};

const ILLUSTRATOR_DEFAULT_PROMPT_TEMPLATE_MIGRATION_VERSION = 2;

function normalizedPromptHash(value: string): string {
  return sha256Hex(value.trim().replace(/\r\n/g, "\n"));
}

function normalizedText(value: string): string {
  return value.trim().replace(/\r\n/g, "\n");
}

function defaultPromptHashes(agentType: string, currentDefault?: string): Set<string> {
  const hashes = new Set(LEGACY_V1_DEFAULT_AGENT_PROMPT_HASHES[agentType] ?? []);
  const current = currentDefault ?? getDefaultAgentPrompt(agentType);
  if (current?.trim()) hashes.add(normalizedPromptHash(current));
  return hashes;
}

function isKnownDefaultPrompt(agentType: string, prompt: string, currentDefault?: string): boolean {
  if (!prompt.trim()) return false;
  return defaultPromptHashes(agentType, currentDefault).has(normalizedPromptHash(prompt));
}

function isKnownDefaultDescription(agentType: string, description: string, currentDescription: string): boolean {
  const normalized = normalizedText(description);
  if (!normalized) return true;
  if (normalized === normalizedText(currentDescription)) return true;
  return (LEGACY_BUILT_IN_AGENT_DESCRIPTIONS[agentType] ?? []).some((legacy) => normalized === normalizedText(legacy));
}

function migratePromptTemplateOptions(agentType: string, settings: unknown) {
  const parsed = parseAgentSettingsRecord(settings);
  if (!getDefaultAgentPrompt(agentType).trim()) return { settings: parsed, changed: false };
  const savedOptions = normalizeAgentPromptTemplateOptions(parsed.promptTemplates);
  if (savedOptions.length === 0) return { settings: parsed, changed: false };

  const defaultSettings = getDefaultBuiltInAgentSettings(agentType);
  const defaultOptions = new Map(
    normalizeAgentPromptTemplateOptions(defaultSettings.promptTemplates).map((option) => [option.id, option]),
  );
  let changed = false;
  const promptTemplates = savedOptions.flatMap((option) => {
    const defaultOption = defaultOptions.get(option.id);
    if (!defaultOption) {
      if (isKnownDefaultPrompt(agentType, option.promptTemplate)) {
        changed = true;
        return [];
      }
      return [option];
    }
    if (!isKnownDefaultPrompt(agentType, option.promptTemplate, defaultOption.promptTemplate)) return option;
    if (option.promptTemplate === defaultOption.promptTemplate) return option;
    changed = true;
    return [{ ...defaultOption, ...option, promptTemplate: defaultOption.promptTemplate }];
  });

  if (!changed) return { settings: parsed, changed: false };
  return { settings: { ...parsed, promptTemplates }, changed: true };
}

export function buildLegacyDefaultAgentConfigUpdate(row: typeof agentConfigs.$inferSelect) {
  const update: Partial<typeof agentConfigs.$inferInsert> = {};
  const hasKnownDefaultPrompt = isKnownDefaultPrompt(row.type, row.promptTemplate);
  if (hasKnownDefaultPrompt && getDefaultAgentPrompt(row.type).trim()) {
    update.promptTemplate = "";
  }

  const settingsMigration = migratePromptTemplateOptions(row.type, row.settings);
  let settings = settingsMigration.settings;

  const builtIn = BUILT_IN_AGENTS.find((agent) => agent.id === row.type);
  if (builtIn) {
    const hasKnownDefaultDescription = isKnownDefaultDescription(row.type, row.description, builtIn.description);
    if (hasKnownDefaultDescription) {
      update.description = builtIn.description;
    }

    const normalizedStoredPhase = normalizeAgentPhaseForType(row.type, row.phase);
    if (row.phase !== normalizedStoredPhase) update.phase = normalizedStoredPhase;
    if (row.type === "html" && hasKnownDefaultPrompt && hasKnownDefaultDescription && row.phase !== builtIn.phase) {
      update.phase = builtIn.phase;
    }

    const defaults = getDefaultBuiltInAgentSettings(builtIn.id);
    let settingsChanged = settingsMigration.changed;
    // A staging release accidentally persisted Background as Illustrator's global
    // default. Repair it once; the marker prevents later explicit user choices
    // from being overwritten on every startup. Per-chat selections live in chat
    // metadata and are intentionally unaffected.
    if (
      row.type === "illustrator" &&
      settings.illustratorDefaultPromptTemplateMigrationVersion !==
        ILLUSTRATOR_DEFAULT_PROMPT_TEMPLATE_MIGRATION_VERSION
    ) {
      settings = {
        ...settings,
        ...(settings.defaultPromptTemplateId === "background"
          ? { defaultPromptTemplateId: DEFAULT_AGENT_PROMPT_TEMPLATE_ID }
          : {}),
        illustratorDefaultPromptTemplateMigrationVersion: ILLUSTRATOR_DEFAULT_PROMPT_TEMPLATE_MIGRATION_VERSION,
      };
      settingsChanged = true;
    }
    // Attach card appearance became on by default. Setups from before then stored the package's Off
    // whether or not anyone touched it, so turn it on once; the marker keeps a later explicit Off.
    if (
      row.type === "illustrator" &&
      settings.illustratorAppearanceDefaultVersion !== ILLUSTRATOR_APPEARANCE_DEFAULT_VERSION
    ) {
      settings = {
        ...settings,
        includeCharacterAppearance: true,
        illustratorAppearanceDefaultVersion: ILLUSTRATOR_APPEARANCE_DEFAULT_VERSION,
      };
      settingsChanged = true;
    }
    // Existing configs with a custom raw prompt remain on the legacy Default
    // option unless the user selects another named prompt mode.
    if (
      row.type === "illustrator" &&
      row.promptTemplate.trim() &&
      !hasKnownDefaultPrompt &&
      settings.defaultPromptTemplateId === undefined
    ) {
      settings = { ...settings, defaultPromptTemplateId: DEFAULT_AGENT_PROMPT_TEMPLATE_ID };
      settingsChanged = true;
    }
    for (const [key, value] of Object.entries(defaults)) {
      if (key === "promptTemplates") continue;
      if (key === "resultType") {
        if (settings[key] !== value) {
          settings = { ...settings, [key]: value };
          settingsChanged = true;
        }
        continue;
      }
      if (settings[key] === undefined) {
        settings = { ...settings, [key]: value };
        settingsChanged = true;
      }
    }

    if (settingsChanged) update.settings = JSON.stringify(settings);
  } else if (settingsMigration.changed) {
    update.settings = JSON.stringify(settings);
  }

  return update;
}

export async function migrateLegacyDefaultAgentPrompts(db: DB) {
  const rows = await db.select().from(agentConfigs);
  let migratedPromptTemplates = 0;
  let migratedPromptTemplateOptions = 0;

  for (const row of rows) {
    const update = buildLegacyDefaultAgentConfigUpdate(row);
    if (update.promptTemplate !== undefined) {
      migratedPromptTemplates += 1;
    }

    if (update.settings !== undefined) {
      migratedPromptTemplateOptions += 1;
    }

    if (Object.keys(update).length > 0) {
      // The server answers by now, so a row edited since it was read keeps the edit.
      const unchanged = and(
        eq(agentConfigs.id, row.id),
        eq(agentConfigs.promptTemplate, row.promptTemplate),
        eq(agentConfigs.settings, row.settings),
        eq(agentConfigs.description, row.description),
        eq(agentConfigs.phase, row.phase),
      );
      await db.update(agentConfigs).set(update).where(unchanged);
    }
  }

  if (migratedPromptTemplates > 0 || migratedPromptTemplateOptions > 0) {
    logger.info(
      "[migration] Agent default prompts migrated: %d prompt templates, %d named options",
      migratedPromptTemplates,
      migratedPromptTemplateOptions,
    );
  }
}
