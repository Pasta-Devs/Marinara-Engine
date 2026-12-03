import {
  CHAT_PRESET_EXCLUDED_METADATA_KEYS,
  agentLorebookAttachmentsSchema,
  normalizeAdvancedMemorySettings,
  type Chat,
  type PresetChoiceRemaps,
} from "@marinara-engine/shared";
import { getChatCharacterIds } from "./chat-macros";

export type ChatWizardMode = "conversation" | "roleplay";
export interface ChatWizardDefaults {
  connectionId: string | null;
  promptPresetId: string | null;
  personaId: string | null;
  personaCharacterId: string | null;
  characterIds: string[];
  metadata: Record<string, unknown>;
}

// Reuse the profile's generated-state exclusions, but keep identity/setup choices:
// defaults are a wizard snapshot, not a profile or a copy of a running chat.
// ponytail: Author's Notes stay in wizard defaults only because #8957 scoped them out of profiles alone;
// dropping them here too needs reusableChatWizardDefaults to strip them from defaults saved earlier.
const excluded = new Set([
  ...CHAT_PRESET_EXCLUDED_METADATA_KEYS.filter(
    (key) =>
      ![
        "activeLorebookIds",
        "agentLorebookAttachments",
        "presetChoices",
        "authorNotes",
        "authorNotesDepth",
        "spriteCharacterIds",
      ].includes(key),
  ),
  "conversationSetupComplete",
  "advancedMemoryState",
]);

export function captureChatWizardDefaults(chat: Chat, overrides: Record<string, unknown> = {}): ChatWizardDefaults {
  const metadata = { ...readChatMetadata(chat), ...overrides };
  if (metadata.advancedMemory) {
    metadata.advancedMemory = {
      ...normalizeAdvancedMemorySettings(metadata.advancedMemory),
      knowledgeStarts: {},
      knowledgeConfirmed: false,
    };
  }
  return {
    connectionId: chat.connectionId ?? null,
    promptPresetId: chat.promptPresetId ?? null,
    personaId: chat.personaId ?? null,
    personaCharacterId: chat.personaCharacterId ?? null,
    characterIds: getChatCharacterIds(chat),
    metadata: Object.fromEntries(Object.entries(metadata).filter(([key]) => !excluded.has(key))),
  };
}

export function readChatMetadata(chat: Chat): Record<string, unknown> {
  try {
    const raw = typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : chat.metadata;
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

/** Shared mode defaults cannot carry a binding owned by the source chat. Keep full snapshots for same-chat reset. */
export function reusableChatWizardDefaults(defaults: ChatWizardDefaults): ChatWizardDefaults {
  const metadata = { ...defaults.metadata };
  delete metadata.agentLorebookAttachments;
  return { ...defaults, metadata };
}

export function wizardDefaultsMetadataPatch(current: ChatWizardDefaults, target: ChatWizardDefaults) {
  const patch = { ...Object.fromEntries(Object.keys(current.metadata).map((key) => [key, null])), ...target.metadata };
  if (
    Object.hasOwn(current.metadata, "agentLorebookAttachments") ||
    Object.hasOwn(target.metadata, "agentLorebookAttachments")
  ) {
    const currentAttachments = agentLorebookAttachmentsSchema.safeParse(current.metadata.agentLorebookAttachments);
    const targetAttachments = agentLorebookAttachmentsSchema.safeParse(target.metadata.agentLorebookAttachments);
    // The route merges maps: explicitly disable reset entries, leaving concurrently added agents untouched.
    patch.agentLorebookAttachments = {
      ...Object.fromEntries(
        Object.keys(currentAttachments.success ? currentAttachments.data : {}).map((id) => [
          id,
          { enabled: false, lorebookId: null },
        ]),
      ),
      ...(targetAttachments.success ? targetAttachments.data : {}),
    };
  }
  return patch;
}

/**
 * Restoring the built-in preset's defaults moved the saved chat setup defaults on the server to its rewritten option
 * text. Returns this tab's copy moved the same way, or null when nothing moved; the settings sync would otherwise
 * save the old text back over the server's.
 */
export function remapChatWizardDefaultsChoices(
  all: Partial<Record<ChatWizardMode, ChatWizardDefaults>>,
  presetId: string,
  choiceRemaps: PresetChoiceRemaps,
): Partial<Record<ChatWizardMode, ChatWizardDefaults>> | null {
  const remaps = new Map(choiceRemaps.map(([variableName, values]) => [variableName, new Map(values)]));
  let changed = false;
  const remap = (variableName: string, item: unknown) => {
    const next = typeof item === "string" && item ? remaps.get(variableName)?.get(item) : undefined;
    if (next === undefined) return item;
    changed = true;
    return next;
  };
  const remapped = Object.fromEntries(
    Object.entries(all).map(([mode, defaults]) => {
      const choices = defaults?.promptPresetId === presetId ? defaults.metadata.presetChoices : null;
      if (!choices || typeof choices !== "object") return [mode, defaults];
      const presetChoices = Object.fromEntries(
        Object.entries(choices).map(([variableName, picked]) => [
          variableName,
          Array.isArray(picked) ? picked.map((item) => remap(variableName, item)) : remap(variableName, picked),
        ]),
      );
      return [mode, { ...defaults, metadata: { ...defaults.metadata, presetChoices } }];
    }),
  );
  return changed ? remapped : null;
}
