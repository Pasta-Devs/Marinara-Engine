import { ActivationQuestionFields } from "./ActivationQuestionFields";
import { useDecisionCalibration, useDecisionReadsPictures, useHasDecisionModel } from "../../hooks/use-decision-model";
// Full-Page Agent Editor
// Click an agent → opens this editor
import {
  lazy,
  Suspense,
  useState,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import { useUIStore } from "../../stores/ui.store";
import {
  getPackageMusicSource,
  listMusicSources,
  musicSourcesVersion,
  subscribeMusicSources,
} from "../../lib/music-sources";
import { useMariCompanionEditor, useMariEditorFields } from "../../hooks/use-mari-editor-fields";
import { rebaseAgentSettings } from "../../lib/agent-settings-rebase";
import { MariFieldReview, MariFieldReviewProvider, useMariFieldReview } from "../characters/MariFieldReview";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { api, getPrivilegedActionErrorMessage } from "../../lib/api-client";
import { HostDeviceFileManagerError } from "../../lib/host-device";
import {
  agentKeys,
  useAgentConfigs,
  useUpdateAgent,
  useCreateAgent,
  type AgentConfigRow,
} from "../../hooks/use-agents";
import { useCapabilityAgentRegistry, useCapabilityCatalog } from "../../hooks/use-capability-packages";
import { useConnections } from "../../hooks/use-connections";
import { NeedsModelChip } from "../connections/NeedsModelChip";
import { ConnectionSelect } from "../connections/ConnectionSelect";
import { useOpenGameAssetsFolder } from "../../hooks/use-game-assets";
import { AgentDetailHeader } from "./AgentDetailHeader";
import { EditorSaveButton } from "../ui/EditorHeader";
import { EditorSection, EditorShell } from "../ui/EditorShell";
import { EditorRevertButton, EditorSaveFailedBanner, EditorSaveStatus } from "../ui/EditorSaveState";
import { useEditorSaveState } from "../../hooks/use-editor-save-state";
import { useEditorSections } from "../../hooks/use-editor-sections";
import {
  isCustomToolSelectable,
  useCustomToolCapabilities,
  useCustomTools,
  type CustomToolRow,
} from "../../hooks/use-custom-tools";
import {
  Activity,
  Sparkles,
  Check,
  AlertCircle,
  X,
  Zap,
  Link2,
  FileText,
  RotateCcw,
  Clock,
  Info,
  Wrench,
  Trash2,
  Plus,
  Layers,
  Music,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  BookOpen,
  FolderOpen,
  Upload,
  ImageIcon,
  Shield,
  ShieldCheck,
  UserRound,
  Shirt,
  ListChecks,
  Coins,
  LayoutGrid,
  Package,
  PenLine,
  Search,
} from "lucide-react";
import { useDeleteAgent } from "../../hooks/use-agents";
import { useLorebooks, useEntriesAcrossLorebooks } from "../../hooks/use-lorebooks";
import {
  useKnowledgeSources,
  useUploadKnowledgeSource,
  useDeleteKnowledgeSource,
} from "../../hooks/use-knowledge-sources";
import { cn } from "../../lib/utils";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import { MacroTextarea } from "../ui/MacroTextarea";
import { Select } from "../ui/Select";
import { formatEstimatedTokens } from "../../lib/character-token-count";
import { StoryboardAgentSettingsPanel } from "./StoryboardAgentSettingsPanel";
import {
  getAgentRunIntervalMeta,
  getCadenceInputValue,
  parseOptionalCadenceInputValue,
  stepCadenceValue,
} from "../../lib/agent-cadence";
import {
  DEFAULT_ECHO_CHAMBER_MESSAGE_DELAY_SECONDS,
  MAX_ECHO_CHAMBER_MESSAGE_DELAY_SECONDS,
  MIN_ECHO_CHAMBER_MESSAGE_DELAY_SECONDS,
  normalizeEchoChamberMessageDelaySeconds,
} from "../../lib/echo-chamber-queue";
import { FieldGroup } from "../ui/FieldGroup";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import { CommandCenterSegmentedChoice } from "../command-center/CommandCenterSegmentedChoice";
import { PickerChevron, useFieldWindow } from "../ui/PickerField";
import { PickerFolderList } from "../ui/PickerFolderList";
import { PickerWindow } from "../ui/PickerWindow";
import {
  BUILT_IN_AGENTS,
  agentSupportsActivationGate,
  estimateTextTokens,
  BUILT_IN_TOOLS,
  DEFAULT_AGENT_CONTEXT_SIZE,
  DEFAULT_AGENT_TOOLS,
  DEFAULT_AGENT_MAX_TOKENS,
  DEFAULT_AGENT_AUTHOR,
  CUSTOM_AGENT_CAPABILITY_IDS,
  DEFAULT_CUSTOM_AGENT_CONTEXT_SOURCES,
  CUSTOM_AGENT_IMPORT_SOURCE_SETTING,
  CUSTOM_AGENT_PERMISSIONS_EXPLICIT_SETTING,
  DEFAULT_CUSTOM_AGENT_ACTIVATION_SCAN_DEPTH,
  LOCAL_SIDECAR_CONNECTION_ID,
  UTILITY_SIDECAR_CONNECTION_ID,
  MAX_CUSTOM_AGENT_ACTIVATION_SCAN_DEPTH,
  MIN_AGENT_MAX_TOKENS,
  DEFAULT_LOREBOOK_WRITER_ORDER,
  parseLorebookWriterOrder,
  getDefaultBuiltInAgentSettings,
  getDefaultAgentPrompt,
  isAgentConfigDeleted,
  AVATAR_3D_AGENT_ID,
  isAvatarAgentId,
  mergeBuiltInAgentSettings,
  normalizeAgentPhaseForType,
  normalizeCustomAgentCapabilities,
  getAgentCardContextMode,
  getAgentLorebookContextMode,
  getAgentContextSources,
  setAgentCardContextMode,
  setAgentLorebookContextMode,
  AGENT_TRACKER_DATA_SECTIONS,
  AGENT_TRACKER_DATA_SECTIONS_SETTING,
  BUILT_IN_TRACKER_AGENT_TYPES,
  getAgentTrackerDataSections,
  type AgentTrackerDataSection,
  normalizeAgentPromptTemplateOptions,
  normalizeStoryboardAgentSettings,
  normalizeIllustratorRunInterval,
  MAX_ILLUSTRATOR_RUN_INTERVAL,
  parseAgentSettingsRecord,
  homeAgentWidgetsSchema,
  type HomeAgentWidgetDefinition,
  CUSTOM_AGENT_CONTEXT_SOURCE_IDS,
  type AgentCardContextMode,
  type AgentLorebookContextMode,
  type AgentCardContextSource,
  type AgentPhase,
  type AgentPromptTemplateOption,
  type StoryboardAgentSettings,
  type CustomAgentCapability,
  type CustomAgentCapabilityMap,
  type CustomAgentContextSource,
  type CustomAgentContextSources,
  type ToolDefinition,
  isChatProvider,
  NARRATIVE_DIRECTOR_SECRET_PLOT_PROMPT,
  DEFAULT_TRACKER_PORTRAIT_REWRITE_PROMPT,
  defaultWardrobeInstructionFor,
  isCustomTrackerWardrobeInstruction,
  serializeTrackerWardrobeSettings,
  CHARACTER_TRACKER_FIELDS,
  resolveCharacterTrackerFieldSettings,
  serializeCharacterTrackerFieldSettings,
  type CharacterTrackerField,
  DEFAULT_PERSONA_STATS_FIELDS_ON,
  PERSONA_STATS_FIELDS,
  resolvePersonaStatsFieldSettings,
  serializePersonaStatsFieldSettings,
  type PersonaStatsField,
  isCustomTrackerPortraitRewritePrompt,
  serializeTrackerPortraitRewriteSettings,
  shouldClearTrackerPortraitRewriteDraftAfterSave,
  shouldShowTrackerPortraitRewriteEditor,
  DEFAULT_WRITER_REFERENCE_INSTRUCTION,
  readWriterReferenceSettings,
  REFERENCE_PICTURE_TARGETS,
  type ReferencePictureTarget,
  isPackageMusicProvider,
  musicProviderForPlayerSource,
  normalizeMusicPlayerSource,
  type MusicPlayerSource,
} from "@marinara-engine/shared";
import {
  createAgentFolderPackageFilename,
  createAgentFolderPackageFiles,
  sanitizeAgentSettingsForTransfer,
} from "../../lib/agent-transfer";
import { CUSTOM_AGENT_RESULT_EXAMPLES, type CustomAgentResultType } from "../../lib/custom-agent-result-examples";
import { downloadZipFile } from "../../lib/download-zip";
import { useSidecarStore } from "../../stores/sidecar.store";
import { Trans, useTranslation as useUiTranslation } from "react-i18next";
import { LorebookListField, LorebookPickerField } from "../ui/LibraryPickers";
import { Spinner } from "../ui/Spinner";

// The 2D and 3D Avatars setup loads only on those agents' pages.
const AvatarAgentSetup = lazy(() =>
  import("../../features/avatars/setup/AvatarAgentSetup").then((module) => ({ default: module.AvatarAgentSetup })),
);

function parseActivationKeywordsText(value: string): string[] {
  const seen = new Set<string>();
  const keywords: string[] = [];
  for (const line of value.split(/\r?\n|,/)) {
    const keyword = line.trim();
    if (!keyword) continue;
    const dedupeKey = keyword.toLocaleLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    keywords.push(keyword);
  }
  return keywords;
}

function createCustomAgentType(name: string): string {
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "agent";
  const suffix =
    globalThis.crypto && "randomUUID" in globalThis.crypto
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `custom-${slug}-${suffix}`;
}

const LOREBOOK_WRITE_TOOL_NAME = "save_lorebook_entry";
const MESSAGE_EDIT_TOOL_NAME = "edit_chat_message";
const MAX_LOREBOOK_READ_BEHIND_MESSAGES = 100;
const DEFAULT_LOREBOOK_BACKFILL_CHUNK_SIZE = 25;
const MAX_LOREBOOK_BACKFILL_CHUNK_SIZE = 100;
const DEFAULT_PROSE_GUARDIAN_BANNED_WORDS = "ozone";
type MusicProvider = MusicPlayerSource;
type CustomMusicSource = "game-assets" | "folder";
const DEFAULT_PROSE_GUARDIAN_AVOID =
  "no repetition of any phrases or sentence structure from the last messages, if the last output started with dialogue line, this one needs to start with narration, no purple prose";

function normalizeCustomMusicFolderInput(value: string): string {
  const raw = value.trim().replace(/\\/g, "/");
  let start = 0;
  let end = raw.length;
  while (raw[start] === "/") start++;
  while (end > start && raw[end - 1] === "/") end--;
  const normalized = raw.slice(start, end);
  if (!normalized || normalized.includes("..")) return "music";
  return normalized.startsWith("music") ? normalized : `music/${normalized}`;
}

function normalizeMusicProvider(settings: Record<string, unknown>): MusicProvider {
  if (isPackageMusicProvider(settings.musicProvider)) return `package:${settings.musicProvider}`;
  return normalizeMusicPlayerSource(settings.musicPlayerSource ?? settings.musicProvider);
}

function normalizeCustomMusicSource(settings: Record<string, unknown>): CustomMusicSource {
  const source = settings.customMusicSource ?? settings.localMusicSource;
  return source === "folder" ? "folder" : "game-assets";
}

function normalizeLorebookReadBehindMessages(value: unknown): number {
  const numeric = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(numeric)) return 0;
  return Math.max(0, Math.min(MAX_LOREBOOK_READ_BEHIND_MESSAGES, Math.trunc(numeric)));
}

function normalizeLorebookBackfillChunkSize(value: unknown): number {
  const numeric = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(numeric)) return DEFAULT_LOREBOOK_BACKFILL_CHUNK_SIZE;
  return Math.max(1, Math.min(MAX_LOREBOOK_BACKFILL_CHUNK_SIZE, Math.trunc(numeric)));
}

function normalizeExternalMusicFolderInput(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

// Mirrors the server's buildSpotifyRedirectUri rule: Spotify only accepts
// https:// or http://127.0.0.1, so fall back to loopback whenever the page
// is served over plain HTTP from a non-loopback host.
function getDisplayedSpotifyRedirectUri(): string {
  if (typeof window === "undefined") return "http://127.0.0.1:7860/api/spotify/callback";
  const { protocol, hostname, origin, port } = window.location;
  const isLoopback = hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
  if (protocol === "https:" || isLoopback) return `${origin}/api/spotify/callback`;
  return `http://127.0.0.1:${port || "7860"}/api/spotify/callback`;
}

// Phase metadata
const PHASE_META: Record<AgentPhase, { label: string; color: string; icon: typeof Zap; description: string }> = {
  pre_generation: {
    label: "Pre-Generation",
    color: "text-amber-400",
    icon: Zap,
    description: "Runs before the main AI response. Can inject context or modify the prompt.",
  },
  parallel: {
    label: "Parallel",
    color: "text-sky-400",
    icon: Activity,
    description: "Runs alongside or after the main generation. Independent processing.",
  },
  post_processing: {
    label: "Post-Processing",
    color: "text-emerald-400",
    icon: Clock,
    description: "Runs after the main AI response. Can analyze and extract data from it.",
  },
};

function clampAgentMaxTokens(value: number): number {
  return Math.max(MIN_AGENT_MAX_TOKENS, Math.trunc(value));
}

const CUSTOM_AGENT_CAPABILITY_META: Array<{
  id: CustomAgentCapability;
  label: string;
  description: string;
}> = [
  {
    id: "create_characters",
    label: "settings.agentImports.capabilities.create_characters.label",
    description: "settings.agentImports.capabilities.create_characters.description",
  },
  {
    id: "create_lorebooks",
    label: "Create lorebooks",
    description: "Allow this agent to create a new agent-made lorebook when its lore output has no target.",
  },
  {
    id: "edit_lorebooks",
    label: "Edit lorebooks",
    description: "Allow lorebook entry writes or lorebook update results for selected lorebooks.",
  },
  {
    id: "edit_messages",
    label: "Edit messages",
    description: "Allow Text Rewrite output to replace generated message content.",
  },
  {
    id: "edit_trackers",
    label: "Edit trackers",
    description: "Allow tracker result types to update game, character, persona, or custom tracker state.",
  },
  {
    id: "change_frontend_styling",
    label: "Frontend styling",
    description: "Allow temporary CSS effects from this agent during generation.",
  },
  {
    id: "change_backgrounds",
    label: "settings.agentImports.capabilities.change_backgrounds.label",
    description: "settings.agentImports.capabilities.change_backgrounds.description",
  },
  {
    id: "change_sprites",
    label: "settings.agentImports.capabilities.change_sprites.label",
    description: "settings.agentImports.capabilities.change_sprites.description",
  },
  {
    id: "control_media",
    label: "settings.agentImports.capabilities.control_media.label",
    description: "settings.agentImports.capabilities.control_media.description",
  },
  {
    id: "control_haptics",
    label: "settings.agentImports.capabilities.control_haptics.label",
    description: "settings.agentImports.capabilities.control_haptics.description",
  },
  {
    id: "edit_about_me",
    label: "settings.agentImports.capabilities.edit_about_me.label",
    description: "settings.agentImports.capabilities.edit_about_me.description",
  },
  {
    id: "trigger_image_generation",
    label: "Image generation",
    description: "Allow image prompt output to trigger the configured image generator.",
  },
  {
    id: "access_vectors",
    label: "Vectors/embeddings",
    description: "Mark this agent as allowed to use configured vector or embedding context.",
  },
  {
    id: "edit_main_prompt",
    label: "Main prompt edits",
    description: "Allow prompt patch output to edit the prompt sent to the main generation model.",
  },
  {
    id: "manage_chat_characters",
    label: "settings.agentImports.capabilities.manage_chat_characters.label",
    description: "settings.agentImports.capabilities.manage_chat_characters.description",
  },
];

const CUSTOM_AGENT_CONTEXT_SOURCE_META: Array<{
  id: Exclude<
    CustomAgentContextSource,
    "charactersPublicFace" | "personaPublicFace" | "activatedLorebookEntriesAfterChat"
  >;
  label: string;
  description: string;
  requiredCapability?: CustomAgentCapability;
}> = [
  {
    id: "previousOutput",
    label: "agents.context.previousOutput.label",
    description: "agents.context.previousOutput.description",
  },
  {
    id: "chatHistory",
    label: "ui.agents.agenteditor.contextSource.chatHistory.label",
    description: "ui.agents.agenteditor.contextSource.chatHistory.description",
  },
  {
    id: "characters",
    label: "ui.agents.agenteditor.contextSource.characters.label",
    description: "ui.agents.agenteditor.contextSource.characters.description",
  },
  {
    id: "persona",
    label: "ui.agents.agenteditor.contextSource.persona.label",
    description: "ui.agents.agenteditor.contextSource.persona.description",
  },
  {
    id: "activatedLorebookEntries",
    label: "ui.agents.agenteditor.contextSource.activatedLorebookEntries.label",
    description: "ui.agents.agenteditor.contextSource.activatedLorebookEntries.description",
  },
  {
    id: "chatSummary",
    label: "ui.agents.agenteditor.contextSource.chatSummary.label",
    description: "ui.agents.agenteditor.contextSource.chatSummary.description",
  },
  {
    id: "authorNotes",
    label: "ui.agents.agenteditor.contextSource.authorNotes.label",
    description: "ui.agents.agenteditor.contextSource.authorNotes.description",
  },
  {
    id: "trackerData",
    label: "ui.agents.agenteditor.contextSource.trackerData.label",
    description: "ui.agents.agenteditor.contextSource.trackerData.description",
  },
  {
    id: "recalledMemories",
    label: "ui.agents.agenteditor.contextSource.recalledMemories.label",
    description: "ui.agents.agenteditor.contextSource.recalledMemories.description",
    requiredCapability: "access_vectors",
  },
];

if (import.meta.env.DEV) {
  const sourceIds = CUSTOM_AGENT_CONTEXT_SOURCE_META.map((source) => source.id);
  const uniqueSourceIds = new Set(sourceIds);
  // The Public Face and After chat keys belong to the Characters, Persona and lorebook rows' three-way choices.
  const hasEverySource = CUSTOM_AGENT_CONTEXT_SOURCE_IDS.filter(
    (source) =>
      source !== "charactersPublicFace" &&
      source !== "personaPublicFace" &&
      source !== "activatedLorebookEntriesAfterChat",
  ).every((source) => uniqueSourceIds.has(source as (typeof sourceIds)[number]));
  if (!hasEverySource || uniqueSourceIds.size !== sourceIds.length) {
    throw new Error("Custom agent context source metadata must contain every source exactly once.");
  }
}

const CUSTOM_AGENT_RESULT_TYPE_OPTIONS: Array<{
  id: CustomAgentResultType;
  label: string;
  description: string;
  requiredCapability?: CustomAgentCapability;
  requiredAnyCapability?: CustomAgentCapability[];
}> = [
  {
    id: "context_injection",
    label: "Context Injection",
    description: "Adds text context before generation, or records informational text after generation.",
  },
  {
    id: "character_card_create",
    label: "settings.agentImports.results.character_card_create.label",
    description: "settings.agentImports.results.character_card_create.description",
    requiredCapability: "create_characters",
  },
  {
    id: "text_rewrite",
    label: "Text Rewrite",
    description: 'Runs after the reply and expects JSON with "editedText" plus "changes" to replace the message.',
    requiredCapability: "edit_messages",
  },
  {
    id: "lorebook_update",
    label: "Lorebook Update",
    description: 'Expects JSON with an "updates" array to create or update lorebook entries.',
    requiredAnyCapability: ["edit_lorebooks", "create_lorebooks"],
  },
  {
    id: "character_tracker_update",
    label: "Character Tracker",
    description: 'Expects JSON with "presentCharacters" to update the character tracker.',
    requiredCapability: "edit_trackers",
  },
  {
    id: "persona_stats_update",
    label: "Persona Stats",
    description: 'Expects JSON with "stats", "status", and "inventory" for persona tracker state.',
    requiredCapability: "edit_trackers",
  },
  {
    id: "custom_tracker_update",
    label: "Custom Tracker",
    description: 'Expects JSON with "fields" to replace custom tracker fields.',
    requiredCapability: "edit_trackers",
  },
  {
    id: "inventory_tracker_update",
    label: "ui.agents.agenteditor.inventoryTrackerResult",
    description: "ui.agents.agenteditor.inventoryTrackerResultDescription",
    requiredCapability: "edit_trackers",
  },
  {
    id: "game_state_update",
    label: "Game State",
    description: "Expects structured game-state JSON for world-state style tracker updates.",
    requiredCapability: "edit_trackers",
  },
  {
    id: "image_prompt",
    label: "Image Prompt",
    description: 'Expects JSON with "shouldGenerate", "prompt", optional style, and characters.',
    requiredCapability: "trigger_image_generation",
  },
  {
    id: "prompt_patch",
    label: "Prompt Patch",
    description: 'Expects JSON with "operations" to append, prepend, or replace prompt sections.',
    requiredCapability: "edit_main_prompt",
  },
  {
    id: "character_activity_update",
    label: "settings.agentImports.results.character_activity_update.label",
    description: "settings.agentImports.results.character_activity_update.description",
    requiredCapability: "manage_chat_characters",
  },
  {
    id: "frontend_theme_update",
    label: "Frontend Style",
    description: 'Expects JSON with "css" for a temporary frontend styling effect.',
    requiredCapability: "change_frontend_styling",
  },
  {
    id: "background_change",
    label: "settings.agentImports.results.background_change.label",
    description: "settings.agentImports.results.background_change.description",
    requiredCapability: "change_backgrounds",
  },
  {
    id: "sprite_change",
    label: "settings.agentImports.results.sprite_change.label",
    description: "settings.agentImports.results.sprite_change.description",
    requiredCapability: "change_sprites",
  },
  {
    id: "spotify_control",
    label: "settings.agentImports.results.spotify_control.label",
    description: "settings.agentImports.results.spotify_control.description",
    requiredCapability: "control_media",
  },
  {
    id: "youtube_control",
    label: "settings.agentImports.results.youtube_control.label",
    description: "settings.agentImports.results.youtube_control.description",
    requiredCapability: "control_media",
  },
  {
    id: "local_music_control",
    label: "settings.agentImports.results.local_music_control.label",
    description: "settings.agentImports.results.local_music_control.description",
    requiredCapability: "control_media",
  },
  {
    id: "haptic_command",
    label: "settings.agentImports.results.haptic_command.label",
    description: "settings.agentImports.results.haptic_command.description",
    requiredCapability: "control_haptics",
  },
  {
    id: "about_me_update",
    label: "settings.agentImports.results.about_me_update.label",
    description: "settings.agentImports.results.about_me_update.description",
    requiredCapability: "edit_about_me",
  },
  {
    id: "cyoa_choices",
    label: "settings.agentImports.results.cyoa_choices.label",
    description: "settings.agentImports.results.cyoa_choices.description",
    requiredCapability: "edit_messages",
  },
];

function normalizeCustomResultType(value: unknown): CustomAgentResultType {
  return CUSTOM_AGENT_RESULT_TYPE_OPTIONS.some((option) => option.id === value)
    ? (value as CustomAgentResultType)
    : "context_injection";
}

function resolveCustomAgentPhase(
  phase: AgentPhase,
  resultType: CustomAgentResultType,
  isCustomAgent: boolean,
): AgentPhase {
  if (!isCustomAgent) return phase;
  if (resultType === "text_rewrite") return "post_processing";
  if (resultType === "character_activity_update") return "pre_generation";
  return phase;
}

function customCapabilityMapFromLocal(capabilities: CustomAgentCapabilityMap): CustomAgentCapabilityMap {
  const enabled: CustomAgentCapabilityMap = {};
  for (const capability of CUSTOM_AGENT_CAPABILITY_IDS) {
    if (capabilities[capability] === true) enabled[capability] = true;
  }
  return enabled;
}

function resultTypeAllowedByCapabilities(
  resultType: CustomAgentResultType,
  capabilities: CustomAgentCapabilityMap,
): boolean {
  const option = CUSTOM_AGENT_RESULT_TYPE_OPTIONS.find((entry) => entry.id === resultType);
  if (!option) return false;
  if (option.requiredCapability) return capabilities[option.requiredCapability] === true;
  if (option.requiredAnyCapability) return option.requiredAnyCapability.some((capability) => capabilities[capability]);
  return true;
}

function customLorebookReadBehindEnabled(
  phase: AgentPhase,
  lorebookWriterEnabled: boolean,
  resultType: CustomAgentResultType,
  capabilities: CustomAgentCapabilityMap,
): boolean {
  return (
    phase === "post_processing" &&
    (lorebookWriterEnabled ||
      (resultType === "lorebook_update" &&
        (capabilities.edit_lorebooks === true || capabilities.create_lorebooks === true)))
  );
}

function createPromptOptionId(name: string, existingIds: Set<string>): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/(^-|-$)/g, "") || "prompt";
  let candidate = base;
  let attempt = 2;
  while (existingIds.has(candidate) || candidate === "default") {
    candidate = `${base}-${attempt}`;
    attempt++;
  }
  return candidate;
}

function createBlankPromptOption(existingOptions: AgentPromptTemplateOption[]): AgentPromptTemplateOption {
  const existingIds = new Set(existingOptions.map((option) => option.id));
  const name = `Prompt ${existingOptions.length + 1}`;
  return {
    id: createPromptOptionId(name, existingIds),
    name,
    promptTemplate: "",
  };
}

/** A built-in's description comes from its package: a held Mari edit to it waits for her chat's Accept, not here. */
const BUILT_IN_READ_ONLY_MARI_FIELDS: ReadonlySet<string> = new Set(["description"]);

function normalizeAuthor(value: unknown, fallback: string): string {
  const author = typeof value === "string" ? value.trim() : "";
  return author || fallback;
}

function normalizeOptionalNumber(value: unknown): number | "" {
  return typeof value === "number" && Number.isFinite(value) ? value : "";
}

function normalizePositiveInteger(value: unknown, fallback: number, max: number): number {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(1, Math.min(max, Math.trunc(numeric)));
}

function normalizeStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
}

function storyboardSettingsForStorage(settings: StoryboardAgentSettings): Record<string, unknown> {
  return {
    illustrationPlannerTemplateIds: settings.illustrationPlannerTemplateIds,
    animationPlannerTemplateIds: settings.animationPlannerTemplateIds,
    illustrationTemplates: settings.illustrationTemplates,
    videoTemplates: settings.videoTemplates,
    animationRefinementTemplates: settings.animationRefinementTemplates,
    roleplayEpisodeTemplates: settings.roleplayEpisodeTemplates,
    roleplayStyleTemplates: settings.roleplayStyleTemplates,
    roleplayAnimationTemplates: settings.roleplayAnimationTemplates,
    roleplayOutputTemplates: settings.roleplayOutputTemplates,
    illustrationPlannerTemplateId: settings.illustrationPlannerTemplateId,
    animationPlannerTemplateId: settings.animationPlannerTemplateId,
    illustrationTemplateId: settings.illustrationTemplateId,
    videoTemplateId: settings.videoTemplateId,
    animationRefinementTemplateId: settings.animationRefinementTemplateId,
    roleplayEpisodeTemplateId: settings.roleplayEpisodeTemplateId,
    roleplayStyleTemplateId: settings.roleplayStyleTemplateId,
    roleplayAnimationTemplateId: settings.roleplayAnimationTemplateId,
    roleplayOutputTemplateId: settings.roleplayOutputTemplateId,
    imageConnectionId: settings.imageConnectionId,
    videoConnectionId: settings.videoConnectionId,
    autoGenerateMode: settings.autoGenerateMode,
    keyframeCount: settings.keyframeCount,
    animationDurationSeconds: settings.animationDurationSeconds,
    viewerDisplayMode: settings.viewerDisplayMode,
    includeCharacterAppearance: settings.includeCharacterAppearance,
    useAvatarReferences: settings.useAvatarReferences,
    useNovelAiCharacterPrompts: settings.useNovelAiCharacterPrompts,
    usePromptTemplate: settings.usePromptTemplate,
    imageAwareShotPlanningEnabled: settings.imageAwareShotPlanningEnabled,
    runInterval: settings.runInterval,
  };
}

// Main Editor
/** A Secret Plot prompt worth saving: not blank and not an unedited copy of the built-in one. */
function isCustomSecretPlotPrompt(value: string): boolean {
  const trimmed = value.trim();
  return !!trimmed && trimmed !== NARRATIVE_DIRECTOR_SECRET_PLOT_PROMPT.trim();
}

const AGENT_SECTION_GROUPS = {
  who: "Who it is",
  when: "When it runs",
  reads: "What it reads",
  does: "What it does",
  cost: "Model and cost",
  only: "Only this agent",
} as const;

// Listed in page order: the rail's scroll-spy follows the sections in the DOM, so they render in this order.
const AGENT_SECTIONS = [
  {
    id: "basics",
    label: "Basics",
    labelKey: "editor.tabs.basics",
    icon: Info,
    group: AGENT_SECTION_GROUPS.who,
    keywordsKey: "editor.keywords.agentBasics",
  },
  {
    id: "avatars",
    label: "Avatars",
    labelKey: "editor.tabs.agentAvatars",
    icon: UserRound,
    group: AGENT_SECTION_GROUPS.who,
    keywordsKey: "editor.keywords.agentAvatars",
  },
  {
    id: "timing",
    label: "Timing",
    labelKey: "editor.tabs.agentTiming",
    icon: Clock,
    group: AGENT_SECTION_GROUPS.when,
    keywordsKey: "editor.keywords.agentTiming",
  },
  {
    id: "keywords",
    label: "Keywords",
    labelKey: "editor.tabs.agentKeywords",
    icon: Search,
    group: AGENT_SECTION_GROUPS.when,
    keywordsKey: "editor.keywords.agentKeywords",
  },
  {
    id: "context",
    label: "Context sources",
    labelKey: "editor.tabs.agentContext",
    icon: Layers,
    group: AGENT_SECTION_GROUPS.reads,
    keywordsKey: "editor.keywords.agentContext",
  },
  {
    id: "turn-data",
    label: "Turn data access",
    labelKey: "editor.tabs.agentTurnData",
    icon: Activity,
    group: AGENT_SECTION_GROUPS.reads,
    keywordsKey: "editor.keywords.agentTurnData",
  },
  {
    id: "fields",
    label: "Character and Persona fields",
    labelKey: "editor.tabs.agentFields",
    icon: ListChecks,
    group: AGENT_SECTION_GROUPS.reads,
    keywordsKey: "editor.keywords.agentFields",
  },
  {
    id: "knowledge",
    label: "Knowledge",
    labelKey: "editor.tabs.agentKnowledge",
    icon: BookOpen,
    group: AGENT_SECTION_GROUPS.reads,
    keywordsKey: "editor.keywords.agentKnowledge",
  },
  {
    id: "result",
    label: "Abilities and result",
    labelKey: "editor.tabs.agentResult",
    icon: Sparkles,
    group: AGENT_SECTION_GROUPS.does,
    keywordsKey: "editor.keywords.agentResult",
  },
  {
    id: "lorebook-writer",
    label: "Lorebook writer",
    labelKey: "editor.tabs.agentLorebookWriter",
    icon: PenLine,
    group: AGENT_SECTION_GROUPS.does,
    keywordsKey: "editor.keywords.agentLorebookWriter",
  },
  {
    id: "prompt-section",
    label: "Add as prompt section",
    labelKey: "editor.tabs.agentPromptSection",
    icon: Plus,
    group: AGENT_SECTION_GROUPS.does,
    keywordsKey: "editor.keywords.agentPromptSection",
  },
  {
    id: "prompt",
    label: "Prompt template",
    labelKey: "editor.tabs.agentPrompt",
    icon: FileText,
    group: AGENT_SECTION_GROUPS.does,
    keywordsKey: "editor.keywords.agentPrompt",
  },
  {
    id: "tools",
    label: "Tools",
    labelKey: "editor.tabs.agentTools",
    icon: Wrench,
    group: AGENT_SECTION_GROUPS.does,
    keywordsKey: "editor.keywords.agentTools",
  },
  {
    id: "secret-plot",
    label: "Secret plot",
    labelKey: "editor.tabs.agentSecretPlot",
    icon: Shield,
    group: AGENT_SECTION_GROUPS.does,
    keywordsKey: "editor.keywords.agentSecretPlot",
  },
  {
    id: "connection",
    label: "Model override",
    labelKey: "editor.tabs.agentConnection",
    icon: Link2,
    group: AGENT_SECTION_GROUPS.cost,
    keywordsKey: "editor.keywords.agentConnection",
  },
  {
    id: "image-connection",
    label: "Image generation connection",
    labelKey: "editor.tabs.agentImageConnection",
    icon: ImageIcon,
    group: AGENT_SECTION_GROUPS.cost,
    keywordsKey: "editor.keywords.agentImageConnection",
  },
  {
    id: "budget",
    label: "Budget",
    labelKey: "editor.tabs.agentBudget",
    icon: Coins,
    group: AGENT_SECTION_GROUPS.cost,
    keywordsKey: "editor.keywords.agentBudget",
  },
  {
    id: "package",
    label: "Agent settings",
    labelKey: "editor.tabs.agentPackage",
    icon: Package,
    group: AGENT_SECTION_GROUPS.only,
    keywordsKey: "editor.keywords.agentPackage",
  },
  {
    id: "widgets",
    label: "Home widgets",
    labelKey: "editor.tabs.agentWidgets",
    icon: LayoutGrid,
    group: AGENT_SECTION_GROUPS.only,
    keywordsKey: "editor.keywords.agentWidgets",
  },
] as const;
type AgentSectionId = (typeof AGENT_SECTIONS)[number]["id"];

export function AgentEditor() {
  const { t: localizeUi } = useUiTranslation();
  const musicProviderLabel = useCallback(
    (provider: MusicProvider): string => {
      if (provider === "spotify") return localizeUi("ui.agents.agenteditor.spotify");
      if (provider === "youtube") return localizeUi("ui.chat.youtubeplayer.youtube");
      if (provider === "custom") return localizeUi("settings.notifications.customSound.status.custom");
      return getPackageMusicSource(provider)?.label ?? provider.replace(/^package:/, "");
    },
    [localizeUi],
  );
  // A package registration re-renders the provider grid; the registry owns what is listed.
  useSyncExternalStore(subscribeMusicSources, musicSourcesVersion, musicSourcesVersion);
  const musicProviderChoices: MusicProvider[] = [
    "spotify",
    "youtube",
    "custom",
    ...listMusicSources().map((entry) => entry.playerSource),
  ];
  const agentDetailId = useUIStore((s) => s.agentDetailId);
  const closeAgentDetail = useUIStore((s) => s.closeAgentDetail);
  const openModal = useUIStore((s) => s.openModal);

  const { data: agentConfigs, refetch: refetchAgentConfigs } = useAgentConfigs();
  const { data: connections } = useConnections();
  const { data: customToolsRaw } = useCustomTools();
  const { data: customToolCapabilities } = useCustomToolCapabilities();
  const updateAgent = useUpdateAgent();
  const createAgent = useCreateAgent();
  const openGameAssetsFolder = useOpenGameAssetsFolder();
  const qc = useQueryClient();
  const deleteAgent = useDeleteAgent();
  const connectionIndexRef = useRef<{
    loaded: boolean;
    llmIds: Set<string>;
    imageIds: Set<string>;
  }>({ loaded: false, llmIds: new Set(), imageIds: new Set() });

  useEffect(() => {
    const rows =
      (connections as
        | Array<{
            id: string;
            provider: string;
          }>
        | undefined) ?? [];
    connectionIndexRef.current = {
      loaded: Array.isArray(connections),
      llmIds: new Set(
        rows.filter((connection) => isChatProvider(connection.provider)).map((connection) => connection.id),
      ),
      imageIds: new Set(
        rows.filter((connection) => connection.provider === "image_generation").map((connection) => connection.id),
      ),
    };
  }, [connections]);

  const normalizeTextConnectionOverride = useCallback((connectionId: unknown): string => {
    if (typeof connectionId !== "string" || !connectionId.trim()) return "";
    if (connectionId === LOCAL_SIDECAR_CONNECTION_ID || connectionId === UTILITY_SIDECAR_CONNECTION_ID) {
      return import.meta.env.VITE_MARINARA_LITE === "true" ? "" : connectionId;
    }
    const index = connectionIndexRef.current;
    if (!index.loaded) return connectionId;
    return index.llmIds.has(connectionId) ? connectionId : "";
  }, []);

  const normalizeImageConnectionOverride = useCallback((connectionId: unknown): string => {
    if (typeof connectionId !== "string" || !connectionId.trim()) return "";
    const index = connectionIndexRef.current;
    if (!index.loaded) return connectionId;
    return index.imageIds.has(connectionId) ? connectionId : "";
  }, []);

  // Find DB config — for built-ins, match by type; for custom agents, match by id
  const dbConfig = useMemo(() => {
    if (!agentDetailId || !agentConfigs) return null;
    return (agentConfigs as AgentConfigRow[]).find((c) => c.type === agentDetailId || c.id === agentDetailId) ?? null;
  }, [agentDetailId, agentConfigs]);

  const { data: capabilityAgents } = useCapabilityAgentRegistry();
  const capabilityAgentsLoaded = capabilityAgents !== undefined;
  // Find built-in meta (null for custom agents). Mari opens a saved config by its id, so match its type too.
  // It changes only when the registry first loads: a later refresh must not rerun the populate effect and
  // drop unsaved edits (#10500).
  const dbConfigType = dbConfig?.type;
  const builtIn = useMemo(
    () => BUILT_IN_AGENTS.find((a) => a.id === (dbConfigType ?? agentDetailId)) ?? null,
    // capabilityAgentsLoaded: the registry is mutable module state, filled by that query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [agentDetailId, dbConfigType, capabilityAgentsLoaded],
  );
  // The read-only description and author follow the live registry, so a package update shows at once.
  const liveBuiltIn = builtIn ? (BUILT_IN_AGENTS.find((a) => a.id === builtIn.id) ?? builtIn) : null;

  // Custom agent = DB entry with no matching built-in
  const isCustomAgent = !builtIn && !!dbConfig;
  const isNewCustomAgent = agentDetailId === "__new__";
  // Built-ins the Engine gates itself (host workflows, Illustrator, Knowledge Router) keep their own activation.
  const activationGateAvailable =
    isCustomAgent || isNewCustomAgent || (!!builtIn && agentSupportsActivationGate(builtIn.id));
  // Downloaded agents show their store logo and banner, like their Organizer page.
  const capabilityCatalog = useCapabilityCatalog();
  const packageId = useMemo(() => {
    if (isCustomAgent || isNewCustomAgent) return undefined;
    const type = dbConfig?.type ?? builtIn?.id ?? agentDetailId;
    return capabilityAgents?.find((agent) => agent.id === type)?.packageId;
  }, [agentDetailId, builtIn, capabilityAgents, dbConfig, isCustomAgent, isNewCustomAgent]);
  const storeEntry = useMemo(
    () => (packageId ? capabilityCatalog.data?.packages.find((entry) => entry.manifest.id === packageId) : undefined),
    [capabilityCatalog.data, packageId],
  );
  const hasBanner = Boolean(storeEntry?.store?.bannerSmallUrl ?? storeEntry?.store?.bannerUrl);
  const customRunIntervalMeta =
    isCustomAgent || isNewCustomAgent
      ? getAgentRunIntervalMeta(isNewCustomAgent ? "__new__" : (dbConfig?.type ?? agentDetailId ?? ""), false)
      : null;

  // Local editable state
  const [localName, setLocalName] = useState("");
  const [localDescription, setLocalDescription] = useState("");
  const [localPhase, setLocalPhase] = useState<AgentPhase>("post_processing");
  const [localConnectionId, setLocalConnectionId] = useState("");
  const [localImageConnectionId, setLocalImageConnectionId] = useState("");
  const [localContextSize, setLocalContextSize] = useState<number | "">("");
  const [localMaxTokens, setLocalMaxTokens] = useState<number | "">("");
  const [localRunInterval, setLocalRunInterval] = useState<number | "">("");
  const [localVideoRunInterval, setLocalVideoRunInterval] = useState<number | "">("");
  const [localEchoMessageDelaySeconds, setLocalEchoMessageDelaySeconds] = useState(
    DEFAULT_ECHO_CHAMBER_MESSAGE_DELAY_SECONDS,
  );
  /** Whether any decision model is chosen, which is what enables the question fields. */
  const hasDecisionModel = useHasDecisionModel();
  const decisionReadsPictures = useDecisionReadsPictures();
  /**
   * The selected model's operating point. A saved question keeps whatever its author
   * chose; this only supplies the starting value, because 0.5 is meaningful for a
   * model that answers around 0.5 and meaningless for one that answers around 0.2.
   */
  const decisionCalibration = useDecisionCalibration();
  /**
   * Read through a ref inside the reset effect.
   *
   * The calibration is a seed taken at reset time, not a trigger: listing it as a
   * dependency would re-run the whole form reset whenever the options query refetches
   * and throw away whatever the user had typed.
   */
  const decisionCalibrationRef = useRef(decisionCalibration);
  decisionCalibrationRef.current = decisionCalibration;
  const [localActivationQuestion, setLocalActivationQuestion] = useState("");
  const [localActivationThreshold, setLocalActivationThreshold] = useState(0.5);
  const [localActivationMaxSkip, setLocalActivationMaxSkip] = useState<number | "">("");
  const [localActivationPictures, setLocalActivationPictures] = useState(0);
  const [localActivationClips, setLocalActivationClips] = useState(0);
  const [localActivationMediaWithin, setLocalActivationMediaWithin] = useState<number | "">("");
  const [localActivationKeywordsText, setLocalActivationKeywordsText] = useState("");
  const [localActivationScanDepth, setLocalActivationScanDepth] = useState<number | "">(
    DEFAULT_CUSTOM_AGENT_ACTIVATION_SCAN_DEPTH,
  );
  const [customCadenceInputFocused, setCustomCadenceInputFocused] = useState(false);
  const [localPrompt, setLocalPrompt] = useState("");
  const [localAuthor, setLocalAuthor] = useState("");
  const [localPromptTemplates, setLocalPromptTemplates] = useState<AgentPromptTemplateOption[]>([]);
  const [localResultType, setLocalResultType] = useState<CustomAgentResultType>("context_injection");
  const [localOutputOptions, setLocalOutputOptions] = useState({ jsonContextOutput: false, hideOutput: false });
  const [localCustomCapabilities, setLocalCustomCapabilities] = useState<CustomAgentCapabilityMap>({});
  const [localContextSources, setLocalContextSources] = useState<CustomAgentContextSources>(() => ({
    ...DEFAULT_CUSTOM_AGENT_CONTEXT_SOURCES,
  }));
  // Picked Tracker Data sections (#9745); null means All sections.
  const [localTrackerDataSections, setLocalTrackerDataSections] = useState<AgentTrackerDataSection[] | null>(null);
  const [localInjectAsSection, setLocalInjectAsSection] = useState(false);
  const [localIncludePreGenInjections, setLocalIncludePreGenInjections] = useState(false);
  const [localIncludeParallelResults, setLocalIncludeParallelResults] = useState(false);
  const [localEnabledTools, setLocalEnabledTools] = useState<string[]>([]);
  const [toolsSectionOpen, setToolsSectionOpen] = useState(false);
  const [avatarSetupOpen, setAvatarSetupOpen] = useState(true);
  const [localLorebookWriteEnabled, setLocalLorebookWriteEnabled] = useState(false);
  const [localWritableLorebookId, setLocalWritableLorebookId] = useState("");
  const [localLorebookReadBehindMessages, setLocalLorebookReadBehindMessages] = useState(0);
  const [localLorebookOrderMode, setLocalLorebookOrderMode] = useState<"fixed" | "growing" | "legacy">("fixed");
  const [localFixedLorebookOrder, setLocalFixedLorebookOrder] = useState(String(DEFAULT_LOREBOOK_WRITER_ORDER));
  const newLorebookEntryOrder = parseLorebookWriterOrder(
    localLorebookOrderMode === "fixed" && localFixedLorebookOrder !== ""
      ? Number(localFixedLorebookOrder)
      : localLorebookOrderMode,
  );
  const [localLorebookBackfillEnabled, setLocalLorebookBackfillEnabled] = useState(false);
  const [localLorebookBackfillChunkSize, setLocalLorebookBackfillChunkSize] = useState(
    DEFAULT_LOREBOOK_BACKFILL_CHUNK_SIZE,
  );
  const [localMusicProvider, setLocalMusicProvider] = useState<MusicProvider>("spotify");
  const [localCustomMusicSource, setLocalCustomMusicSource] = useState<CustomMusicSource>("game-assets");
  const [localCustomMusicFolder, setLocalCustomMusicFolder] = useState("music");
  const [localCustomMusicExternalFolder, setLocalCustomMusicExternalFolder] = useState("");
  const [localSpotifyClientId, setLocalSpotifyClientId] = useState("");
  const [localSourceLorebookIds, setLocalSourceLorebookIds] = useState<string[]>([]);
  const [localUseChatActiveLorebooks, setLocalUseChatActiveLorebooks] = useState(false);
  const [localTriggerLorebooksForAgentCalls, setLocalTriggerLorebooksForAgentCalls] = useState(false);
  const [localBatchWithOtherAgents, setLocalBatchWithOtherAgents] = useState(true);
  const [localSourceFileIds, setLocalSourceFileIds] = useState<string[]>([]);
  /** The selection as of the last render, for a slow file delete to read when it finishes. */
  const localSourceFileIdsRef = useRef(localSourceFileIds);
  localSourceFileIdsRef.current = localSourceFileIds;
  const [localSearchFilesByPage, setLocalSearchFilesByPage] = useState(false);
  const [localAutoGenerateAvatars, setLocalAutoGenerateAvatars] = useState(false);
  const [localIncludeOutfitInAvatars, setLocalIncludeOutfitInAvatars] = useState(true);
  const [localUseCardReferenceInPortraits, setLocalUseCardReferenceInPortraits] = useState(false);
  const [localRewritePortraitPrompts, setLocalRewritePortraitPrompts] = useState(false);
  const [localPortraitRewritePrompt, setLocalPortraitRewritePrompt] = useState("");
  const [editingPortraitRewritePrompt, setEditingPortraitRewritePrompt] = useState(false);
  const [localChangeOutfitsFromStory, setLocalChangeOutfitsFromStory] = useState(false);
  const [localWardrobeInstruction, setLocalWardrobeInstruction] = useState("");
  const [localCharacterFieldsOff, setLocalCharacterFieldsOff] = useState<CharacterTrackerField[]>([]);
  const [localDefaultCustomFields, setLocalDefaultCustomFields] = useState("");
  const [localPersonaFieldsOn, setLocalPersonaFieldsOn] = useState<PersonaStatsField[]>([
    ...DEFAULT_PERSONA_STATS_FIELDS_ON,
  ]);
  const [localPersonaCustomFields, setLocalPersonaCustomFields] = useState("");
  const activeAgentDetailIdRef = useRef(agentDetailId);
  activeAgentDetailIdRef.current = agentDetailId;
  const portraitRewritePromptRevRef = useRef(0);
  const editRevisionRef = useRef(0);
  const setPortraitRewritePromptDraft = useCallback((value: string) => {
    portraitRewritePromptRevRef.current += 1;
    setLocalPortraitRewritePrompt(value);
  }, []);
  const [localUseAvatarReferences, setLocalUseAvatarReferences] = useState(false);
  const [localIncludeCharacterAppearance, setLocalIncludeCharacterAppearance] = useState(false);
  const [localReferencePictureTarget, setLocalReferencePictureTarget] = useState<ReferencePictureTarget>("auto");
  const [localWriterReferenceInstruction, setLocalWriterReferenceInstruction] = useState("");
  const [localImagePositivePrompt, setLocalImagePositivePrompt] = useState("");
  const [localImageNegativePrompt, setLocalImageNegativePrompt] = useState("");
  const [localStoryboardSettings, setLocalStoryboardSettings] = useState<StoryboardAgentSettings>(() =>
    normalizeStoryboardAgentSettings({}),
  );
  const [localHomeWidgets, setLocalHomeWidgets] = useState<HomeAgentWidgetDefinition[]>([]);
  const [localProseGuardianBanned, setLocalProseGuardianBanned] = useState(DEFAULT_PROSE_GUARDIAN_BANNED_WORDS);
  const [localProseGuardianAvoid, setLocalProseGuardianAvoid] = useState(DEFAULT_PROSE_GUARDIAN_AVOID);
  const [localProseGuardianPrefer, setLocalProseGuardianPrefer] = useState("");
  const [localProseGuardianHoldForRewrite, setLocalProseGuardianHoldForRewrite] = useState(true);
  const [localSecretPlotEnabled, setLocalSecretPlotEnabled] = useState(false);
  const [localSecretPlotRunInterval, setLocalSecretPlotRunInterval] = useState(8);
  const [localSecretPlotPrompt, setLocalSecretPlotPrompt] = useState("");
  const [spotifyStatus, setSpotifyStatus] = useState<{
    connected: boolean;
    expired: boolean;
    redirectUri: string | null;
  } | null>(null);
  const [spotifyConnecting, setSpotifyConnecting] = useState(false);
  const [spotifyConnectError, setSpotifyConnectError] = useState<string | null>(null);
  const [spotifyPasteOpen, setSpotifyPasteOpen] = useState(false);
  const [spotifyPasteValue, setSpotifyPasteValue] = useState("");
  const [spotifyPasteError, setSpotifyPasteError] = useState<string | null>(null);
  const [spotifyPasteSubmitting, setSpotifyPasteSubmitting] = useState(false);
  const spotifyPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const spotifyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [localYoutubeApiKey, setLocalYoutubeApiKey] = useState("");
  const [youtubeConfigured, setYoutubeConfigured] = useState(false);
  const [youtubeSaving, setYoutubeSaving] = useState(false);
  const [youtubeError, setYoutubeError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(dirty);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);
  // Every edit moves the revision, so a save that finishes after it never marks the newer draft clean.
  const markDirty = useCallback(() => {
    editRevisionRef.current += 1;
    setDirty(true);
  }, []);
  // Prof. Mari's fields as the form last loaded them: a refetch while the form is dirty takes her
  // newer text only for fields the user left alone, and Save does not send them back unchanged.
  const loadedMariFieldsRef = useRef<{ id: string; name: string; description: string; promptTemplate: string } | null>(
    null,
  );
  /**
   * Re-seed the threshold once the decision model's calibration arrives.
   *
   * The reset effect reads the calibration through a ref, so an editor opened before
   * `/api/decision/options` resolves seeds from the fallback 0.5 and keeps it. That
   * is the wrong number for a model answering around 0.2.
   *
   * Fires on the calibration changing, not on the question emptying. Watching the
   * question would reset a threshold somebody had chosen the moment they cleared the
   * text to rewrite it, and `dirty` is no better: it is set by any edit anywhere in
   * the form, so renaming the agent first would strand the fallback 0.5.
   */
  const seededCalibrationRef = useRef<number | null>(null);
  /** Whether the agent on screen brought a threshold of its own. */
  const storedThresholdRef = useRef(false);
  useEffect(() => {
    const seed = decisionCalibration.defaultThreshold;
    if (seededCalibrationRef.current === seed) return;
    seededCalibrationRef.current = seed;
    // An agent that stored its own threshold owns it. One that has a question but
    // never stored one was seeded from whatever fallback was loaded at the time, so
    // it still wants the real value.
    if (storedThresholdRef.current) return;
    setLocalActivationThreshold(seed);
  }, [decisionCalibration.defaultThreshold]);
  const setEditorDirty = useUIStore((s) => s.setEditorDirty);
  const musicPlayerSource = useUIStore((s) => s.musicPlayerSource);
  const setMusicPlayerSource = useUIStore((s) => s.setMusicPlayerSource);
  useEffect(() => {
    setEditorDirty(dirty);
  }, [dirty, setEditorDirty]);
  // Report the last focused field to the omnibar so "make this shorter" knows the target. The ids
  // are the `agent.update` field names Mari writes.
  const setActiveEditorField = useUIStore((s) => s.setActiveEditorField);
  useEffect(() => () => setActiveEditorField(null), [agentDetailId, setActiveEditorField]);
  const reportField = (id: string, label: string) => () => setActiveEditorField({ id, label });
  const [showUnsavedWarning, setShowUnsavedWarning] = useState(false);
  // The leave warning is about unsaved edits: once a save or Revert leaves none, it goes.
  if (showUnsavedWarning && !dirty) setShowUnsavedWarning(false);
  const [headerCompact, setHeaderCompact] = useState(false);
  const compact = hasBanner && headerCompact;
  const headerRef = useRef<HTMLDivElement>(null);
  const [showCustomAgentNotice, setShowCustomAgentNotice] = useState(true);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Revert asks the populate effect below to load the latest record again, as if the agent had just opened.
  const [reloadTick, setReloadTick] = useState(0);
  // Counts Reverts, so a taken-over restore still waiting on its refetch never brings back text the user reverted.
  const revertCountRef = useRef(0);
  // The visible music player is a global switch that follows the provider buttons at once. This holds what it was
  // (source and on/off) before the first change since the last save, so Revert can put it back. It belongs to the
  // agent open at the time and goes when another opens.
  const musicPlayerBeforeEditRef = useRef<{ source: MusicProvider; enabled: boolean } | null>(null);
  // Counts provider changes, so a save can tell whether one came in while it ran.
  const musicChangeRef = useRef(0);
  useEffect(() => {
    musicPlayerBeforeEditRef.current = null;
  }, [agentDetailId]);
  // Field text Mari's change replaced, queued to come back once her refetch lands (see restoreTakenOver).
  const pendingTakenRef = useRef<Record<string, string> | null>(null);
  const revertForm = useCallback(() => {
    revertCountRef.current += 1;
    pendingTakenRef.current = null;
    dirtyRef.current = false;
    const before = musicPlayerBeforeEditRef.current;
    musicPlayerBeforeEditRef.current = null;
    // Not setMusicPlayerSource: it also turns the player on.
    if (before) useUIStore.setState({ musicPlayerSource: before.source, musicPlayerEnabled: before.enabled });
    setReloadTick((tick) => tick + 1);
  }, []);
  /** Snapshots the open draft for a slow result: the check fails once another agent opened or Revert ran. */
  const snapshotDraft = useCallback(() => {
    const agentId = activeAgentDetailIdRef.current;
    const reverts = revertCountRef.current;
    return () => activeAgentDetailIdRef.current === agentId && revertCountRef.current === reverts;
  }, []);

  /** The record the last populate pass saw; a dirty refetch compares against it, not the load-time record. */
  const lastSeenConfigRef = useRef<typeof dbConfig>(undefined);
  // Populate from DB config or built-in defaults
  useEffect(() => {
    if (!agentDetailId) return;
    const loaded = loadedMariFieldsRef.current;
    if (dbConfig && dirtyRef.current && loaded?.id === dbConfig.id) {
      const fresh = {
        id: dbConfig.id,
        name: builtIn ? builtIn.name : dbConfig.name,
        description: builtIn ? builtIn.description : dbConfig.description,
        promptTemplate: dbConfig.promptTemplate || "",
      };
      setLocalName((current) => (current === loaded.name ? fresh.name : current));
      setLocalDescription((current) => (current === loaded.description ? fresh.description : current));
      setLocalPrompt((current) => (current === loaded.promptTemplate ? fresh.promptTemplate : current));
      loadedMariFieldsRef.current = fresh;
      const before = lastSeenConfigRef.current ?? loadedSaveRef.current?.config;
      lastSeenConfigRef.current = dbConfig;
      if (before?.id === dbConfig.id) {
        const phase = (config: typeof before) => normalizeAgentPhaseForType(dbConfig.type, config.phase);
        const connection = (config: typeof before) => normalizeTextConnectionOverride(config.connectionId);
        setLocalPhase((current) => (current === phase(before) ? phase(dbConfig) : current));
        setLocalConnectionId((current) => (current === connection(before) ? connection(dbConfig) : current));
      }
      return;
    }
    loadedMariFieldsRef.current = dbConfig
      ? {
          id: dbConfig.id,
          name: builtIn ? builtIn.name : dbConfig.name,
          description: builtIn ? builtIn.description : dbConfig.description,
          promptTemplate: dbConfig.promptTemplate || "",
        }
      : null;
    lastSeenConfigRef.current = dbConfig;
    setLoadTick((tick) => tick + 1);
    const agentType = dbConfig?.type ?? builtIn?.id ?? agentDetailId;
    const defaultSettings = getDefaultBuiltInAgentSettings(agentType);
    if (dbConfig) {
      setLocalName(builtIn ? builtIn.name : dbConfig.name);
      setLocalDescription(builtIn ? builtIn.description : dbConfig.description);
      setLocalPhase(normalizeAgentPhaseForType(agentType, dbConfig.phase));
      setLocalConnectionId(normalizeTextConnectionOverride(dbConfig.connectionId));
      const settings = mergeBuiltInAgentSettings(agentType, dbConfig.settings);
      const homeWidgets = homeAgentWidgetsSchema.safeParse(settings.homeWidgets ?? []);
      setLocalHomeWidgets(!builtIn && homeWidgets.success ? homeWidgets.data : []);
      setLocalStoryboardSettings(normalizeStoryboardAgentSettings(settings));
      const promptTemplateSource = settings.promptTemplates ?? defaultSettings.promptTemplates;
      setLocalAuthor(
        builtIn
          ? (builtIn.author ?? DEFAULT_AGENT_AUTHOR)
          : normalizeAuthor(settings.author, isCustomAgent ? "Unknown" : DEFAULT_AGENT_AUTHOR),
      );
      setLocalPromptTemplates(normalizeAgentPromptTemplateOptions(promptTemplateSource));
      setLocalContextSize(normalizeOptionalNumber(settings.contextSize));
      setLocalMaxTokens(normalizeOptionalNumber(settings.maxTokens) || (defaultSettings.maxTokens as number) || "");
      setLocalImageConnectionId(
        agentType === "background" ? "" : normalizeImageConnectionOverride(settings.imageConnectionId),
      );
      setLocalRunInterval(
        (settings.runInterval as number | undefined) ?? (defaultSettings.runInterval as number) ?? "",
      );
      setLocalVideoRunInterval(
        normalizeIllustratorRunInterval(settings.videoRunInterval ?? defaultSettings.videoRunInterval) ?? "",
      );
      setLocalEchoMessageDelaySeconds(normalizeEchoChamberMessageDelaySeconds(settings.messageDelaySeconds));
      setLocalActivationKeywordsText(
        Array.isArray(settings.activationKeywords)
          ? settings.activationKeywords.filter((keyword: unknown) => typeof keyword === "string").join("\n")
          : "",
      );
      setLocalActivationQuestion(String(settings.activationQuestion ?? ""));
      storedThresholdRef.current = typeof settings.activationThreshold === "number";
      setLocalActivationThreshold(
        Number(settings.activationThreshold ?? decisionCalibrationRef.current.defaultThreshold),
      );
      setLocalActivationMaxSkip(typeof settings.activationMaxSkip === "number" ? settings.activationMaxSkip : "");
      setLocalActivationPictures(typeof settings.activationPictures === "number" ? settings.activationPictures : 0);
      setLocalActivationClips(typeof settings.activationClips === "number" ? settings.activationClips : 0);
      setLocalActivationMediaWithin(
        typeof settings.activationMediaWithin === "number" ? settings.activationMediaWithin : "",
      );
      setLocalActivationScanDepth(
        (settings.activationScanDepth as number | undefined) ?? DEFAULT_CUSTOM_AGENT_ACTIVATION_SCAN_DEPTH,
      );
      setLocalInjectAsSection(
        (settings.injectAsSection as boolean | undefined) ?? defaultSettings.injectAsSection === true,
      );
      const enabledTools = Array.isArray(settings.enabledTools)
        ? settings.enabledTools.filter((tool: unknown): tool is string => typeof tool === "string")
        : (DEFAULT_AGENT_TOOLS[dbConfig.type] ?? []);
      const writableLorebookId =
        typeof settings.writableLorebookId === "string"
          ? settings.writableLorebookId
          : typeof settings.targetLorebookId === "string"
            ? settings.targetLorebookId
            : Array.isArray(settings.writableLorebookIds) && typeof settings.writableLorebookIds[0] === "string"
              ? settings.writableLorebookIds[0]
              : "";
      setLocalEnabledTools(enabledTools);
      setLocalLorebookWriteEnabled(
        settings.lorebookWriteEnabled === true || enabledTools.includes(LOREBOOK_WRITE_TOOL_NAME),
      );
      setLocalWritableLorebookId(writableLorebookId);
      setLocalLorebookReadBehindMessages(normalizeLorebookReadBehindMessages(settings.lorebookReadBehindMessages));
      const writerOrder = parseLorebookWriterOrder(settings.newLorebookEntryOrder);
      setLocalLorebookOrderMode(writerOrder === "growing" ? "growing" : writerOrder === undefined ? "legacy" : "fixed");
      setLocalFixedLorebookOrder(String(typeof writerOrder === "number" ? writerOrder : DEFAULT_LOREBOOK_WRITER_ORDER));
      setLocalLorebookBackfillEnabled(settings.lorebookBackfillEnabled === true);
      setLocalLorebookBackfillChunkSize(normalizeLorebookBackfillChunkSize(settings.lorebookBackfillChunkSize));
      setLocalMusicProvider(normalizeMusicProvider(settings));
      setLocalCustomMusicSource(normalizeCustomMusicSource(settings));
      setLocalCustomMusicFolder(
        normalizeCustomMusicFolderInput(
          typeof settings.customMusicFolder === "string"
            ? settings.customMusicFolder
            : typeof settings.localMusicFolder === "string"
              ? settings.localMusicFolder
              : "music",
        ),
      );
      setLocalCustomMusicExternalFolder(
        normalizeExternalMusicFolderInput(settings.customMusicExternalFolder ?? settings.localMusicExternalFolder),
      );
      setLocalSpotifyClientId(typeof settings.spotifyClientId === "string" ? settings.spotifyClientId : "");
      setLocalSourceLorebookIds(normalizeStringArray(settings.sourceLorebookIds));
      setLocalUseChatActiveLorebooks(
        (settings.useChatActiveLorebooks as boolean | undefined) ?? defaultSettings.useChatActiveLorebooks === true,
      );
      setLocalTriggerLorebooksForAgentCalls(settings.triggerLorebooksForAgentCalls === true);
      setLocalBatchWithOtherAgents(settings.batchWithOtherAgents !== false);
      setLocalSourceFileIds(normalizeStringArray(settings.sourceFileIds));
      setLocalSearchFilesByPage(settings.searchFilesByPage === true);
      setLocalAutoGenerateAvatars(settings.autoGenerateAvatars === true);
      setLocalIncludeOutfitInAvatars(settings.includeOutfitInAvatars !== false);
      setLocalUseCardReferenceInPortraits(settings.useCardReferenceInPortraits === true);
      setLocalRewritePortraitPrompts(settings.rewritePortraitPrompts === true);
      setLocalChangeOutfitsFromStory(settings.changeOutfitsFromStory === true);
      setLocalWardrobeInstruction(typeof settings.wardrobeInstruction === "string" ? settings.wardrobeInstruction : "");
      const trackerFields = resolveCharacterTrackerFieldSettings(settings);
      setLocalCharacterFieldsOff(trackerFields.fieldsOff);
      setLocalDefaultCustomFields(trackerFields.defaultCustomFields.join("\n"));
      const personaFields = resolvePersonaStatsFieldSettings(settings);
      setLocalPersonaFieldsOn(personaFields.fieldsOn);
      setLocalPersonaCustomFields(personaFields.customFields.join("\n"));
      const savedPortraitRewritePrompt =
        typeof settings.portraitRewritePrompt === "string" ? settings.portraitRewritePrompt : "";
      setPortraitRewritePromptDraft(savedPortraitRewritePrompt);
      setEditingPortraitRewritePrompt(Boolean(savedPortraitRewritePrompt.trim()));
      setLocalUseAvatarReferences(
        (settings.useAvatarReferences as boolean | undefined) ?? defaultSettings.useAvatarReferences === true,
      );
      setLocalReferencePictureTarget(readWriterReferenceSettings(settings).target);
      setLocalWriterReferenceInstruction(
        typeof settings.writerReferenceInstruction === "string" ? settings.writerReferenceInstruction : "",
      );
      setLocalIncludeCharacterAppearance(
        (settings.includeCharacterAppearance as boolean | undefined) ??
          defaultSettings.includeCharacterAppearance === true,
      );
      setLocalImagePositivePrompt((settings.imagePositivePrompt as string) ?? "");
      setLocalImageNegativePrompt((settings.imageNegativePrompt as string) ?? "");
      setLocalProseGuardianBanned(
        typeof settings.banned === "string"
          ? settings.banned
          : typeof defaultSettings.banned === "string"
            ? defaultSettings.banned
            : DEFAULT_PROSE_GUARDIAN_BANNED_WORDS,
      );
      setLocalProseGuardianAvoid(
        typeof settings.avoid === "string"
          ? settings.avoid
          : typeof defaultSettings.avoid === "string"
            ? defaultSettings.avoid
            : DEFAULT_PROSE_GUARDIAN_AVOID,
      );
      setLocalProseGuardianPrefer(
        typeof settings.prefer === "string"
          ? settings.prefer
          : typeof defaultSettings.prefer === "string"
            ? defaultSettings.prefer
            : "",
      );
      setLocalProseGuardianHoldForRewrite(
        (settings.holdForRewrite as boolean | undefined) ?? defaultSettings.holdForRewrite !== false,
      );
      setLocalSecretPlotEnabled(
        (settings.secretPlotEnabled as boolean | undefined) ?? defaultSettings.secretPlotEnabled === true,
      );
      setLocalSecretPlotRunInterval(
        normalizePositiveInteger(settings.secretPlotRunInterval ?? defaultSettings.secretPlotRunInterval, 8, 100),
      );
      setLocalSecretPlotPrompt(
        typeof settings.secretPlotPromptTemplate === "string" ? settings.secretPlotPromptTemplate : "",
      );
      setLocalCustomCapabilities(normalizeCustomAgentCapabilities(settings));
      setLocalContextSources(getAgentContextSources({ isCustomAgent: !builtIn, settings }));
      setLocalTrackerDataSections(getAgentTrackerDataSections(settings));
      setLocalResultType(normalizeCustomResultType(settings.resultType));
      setLocalOutputOptions({
        jsonContextOutput: settings.jsonContextOutput === true,
        hideOutput: settings.hideOutput === true,
      });
      setLocalIncludePreGenInjections(settings.includePreGenInjections === true);
      setLocalIncludeParallelResults(settings.includeParallelResults === true);
      setLocalPrompt(dbConfig.promptTemplate || "");
    } else if (builtIn) {
      setLocalName(builtIn.name);
      setLocalDescription(builtIn.description);
      setLocalAuthor(builtIn.author ?? DEFAULT_AGENT_AUTHOR);
      setLocalPromptTemplates(normalizeAgentPromptTemplateOptions(defaultSettings.promptTemplates));
      setLocalStoryboardSettings(normalizeStoryboardAgentSettings(defaultSettings));
      setLocalPhase(normalizeAgentPhaseForType(builtIn.id, builtIn.phase));
      setLocalConnectionId("");
      setLocalImageConnectionId("");
      setLocalContextSize("");
      setLocalMaxTokens((defaultSettings.maxTokens as number) ?? "");
      setLocalRunInterval((defaultSettings.runInterval as number) ?? "");
      setLocalVideoRunInterval(normalizeIllustratorRunInterval(defaultSettings.videoRunInterval) ?? "");
      setLocalEchoMessageDelaySeconds(DEFAULT_ECHO_CHAMBER_MESSAGE_DELAY_SECONDS);
      setLocalActivationKeywordsText("");
      setLocalActivationQuestion("");
      storedThresholdRef.current = false;
      setLocalActivationThreshold(decisionCalibrationRef.current.defaultThreshold);
      setLocalActivationMaxSkip("");
      setLocalActivationPictures(0);
      setLocalActivationClips(0);
      setLocalActivationMediaWithin("");
      setLocalActivationScanDepth(DEFAULT_CUSTOM_AGENT_ACTIVATION_SCAN_DEPTH);
      setLocalInjectAsSection(defaultSettings.injectAsSection === true);
      setLocalEnabledTools(DEFAULT_AGENT_TOOLS[builtIn.id] ?? []);
      setLocalSpotifyClientId("");
      setLocalSourceLorebookIds([]);
      setLocalUseChatActiveLorebooks(defaultSettings.useChatActiveLorebooks === true);
      setLocalTriggerLorebooksForAgentCalls(false);
      setLocalBatchWithOtherAgents(defaultSettings.batchWithOtherAgents !== false);
      setLocalSourceFileIds([]);
      setLocalSearchFilesByPage(false);
      setLocalAutoGenerateAvatars(false);
      setLocalIncludeOutfitInAvatars(true);
      setLocalUseCardReferenceInPortraits(false);
      setLocalRewritePortraitPrompts(false);
      setLocalChangeOutfitsFromStory(false);
      setLocalWardrobeInstruction("");
      setLocalCharacterFieldsOff([]);
      setLocalDefaultCustomFields("");
      setLocalPersonaFieldsOn([...DEFAULT_PERSONA_STATS_FIELDS_ON]);
      setLocalPersonaCustomFields("");
      setPortraitRewritePromptDraft("");
      setEditingPortraitRewritePrompt(false);
      setLocalUseAvatarReferences(defaultSettings.useAvatarReferences === true);
      setLocalReferencePictureTarget("auto");
      setLocalWriterReferenceInstruction("");
      setLocalIncludeCharacterAppearance(defaultSettings.includeCharacterAppearance === true);
      setLocalImagePositivePrompt("");
      setLocalImageNegativePrompt("");
      setLocalProseGuardianBanned(
        typeof defaultSettings.banned === "string" ? defaultSettings.banned : DEFAULT_PROSE_GUARDIAN_BANNED_WORDS,
      );
      setLocalProseGuardianAvoid(
        typeof defaultSettings.avoid === "string" ? defaultSettings.avoid : DEFAULT_PROSE_GUARDIAN_AVOID,
      );
      setLocalProseGuardianPrefer(typeof defaultSettings.prefer === "string" ? defaultSettings.prefer : "");
      setLocalProseGuardianHoldForRewrite(defaultSettings.holdForRewrite !== false);
      setLocalSecretPlotEnabled(defaultSettings.secretPlotEnabled === true);
      setLocalSecretPlotRunInterval(normalizePositiveInteger(defaultSettings.secretPlotRunInterval, 8, 100));
      setLocalSecretPlotPrompt("");
      setLocalCustomCapabilities({});
      setLocalContextSources(getAgentContextSources({ settings: defaultSettings }));
      setLocalTrackerDataSections(getAgentTrackerDataSections(defaultSettings));
      setLocalResultType("context_injection");
      setLocalOutputOptions({ jsonContextOutput: false, hideOutput: false });
      setLocalIncludePreGenInjections(false);
      setLocalIncludeParallelResults(false);
      setLocalLorebookWriteEnabled(false);
      setLocalWritableLorebookId("");
      setLocalLorebookReadBehindMessages(0);
      setLocalLorebookOrderMode("fixed");
      setLocalFixedLorebookOrder(String(DEFAULT_LOREBOOK_WRITER_ORDER));
      setLocalLorebookBackfillEnabled(false);
      setLocalLorebookBackfillChunkSize(DEFAULT_LOREBOOK_BACKFILL_CHUNK_SIZE);
      setLocalMusicProvider(normalizeMusicProvider(defaultSettings));
      setLocalCustomMusicSource(normalizeCustomMusicSource(defaultSettings));
      setLocalCustomMusicFolder(
        normalizeCustomMusicFolderInput(
          typeof defaultSettings.customMusicFolder === "string" ? defaultSettings.customMusicFolder : "music",
        ),
      );
      setLocalCustomMusicExternalFolder(
        normalizeExternalMusicFolderInput(
          defaultSettings.customMusicExternalFolder ?? defaultSettings.localMusicExternalFolder,
        ),
      );
      setLocalPrompt("");
    } else {
      // Brand new custom agent — start empty
      setShowCustomAgentNotice(true);
      setLocalName("New Agent");
      setLocalHomeWidgets([]);
      setLocalDescription("");
      setLocalAuthor("");
      setLocalPromptTemplates([]);
      setLocalStoryboardSettings(normalizeStoryboardAgentSettings({}));
      setLocalPhase("post_processing");
      setLocalConnectionId("");
      setLocalImageConnectionId("");
      setLocalContextSize("");
      setLocalMaxTokens(DEFAULT_AGENT_MAX_TOKENS);
      setLocalRunInterval(customRunIntervalMeta?.defaultValue ?? "");
      setLocalVideoRunInterval("");
      setLocalEchoMessageDelaySeconds(DEFAULT_ECHO_CHAMBER_MESSAGE_DELAY_SECONDS);
      setLocalActivationKeywordsText("");
      setLocalActivationQuestion("");
      storedThresholdRef.current = false;
      setLocalActivationThreshold(decisionCalibrationRef.current.defaultThreshold);
      setLocalActivationMaxSkip("");
      setLocalActivationPictures(0);
      setLocalActivationClips(0);
      setLocalActivationMediaWithin("");
      setLocalActivationScanDepth(DEFAULT_CUSTOM_AGENT_ACTIVATION_SCAN_DEPTH);
      setLocalInjectAsSection(false);
      setLocalEnabledTools([]);
      setLocalSpotifyClientId("");
      setLocalSourceLorebookIds([]);
      setLocalUseChatActiveLorebooks(false);
      setLocalTriggerLorebooksForAgentCalls(false);
      setLocalBatchWithOtherAgents(true);
      setLocalSourceFileIds([]);
      setLocalSearchFilesByPage(false);
      setLocalAutoGenerateAvatars(false);
      setLocalIncludeOutfitInAvatars(true);
      setLocalUseCardReferenceInPortraits(false);
      setLocalRewritePortraitPrompts(false);
      setLocalChangeOutfitsFromStory(false);
      setLocalWardrobeInstruction("");
      setLocalCharacterFieldsOff([]);
      setLocalDefaultCustomFields("");
      setLocalPersonaFieldsOn([...DEFAULT_PERSONA_STATS_FIELDS_ON]);
      setLocalPersonaCustomFields("");
      setPortraitRewritePromptDraft("");
      setEditingPortraitRewritePrompt(false);
      setLocalUseAvatarReferences(false);
      setLocalIncludeCharacterAppearance(false);
      setLocalReferencePictureTarget("auto");
      setLocalWriterReferenceInstruction("");
      setLocalImagePositivePrompt("");
      setLocalImageNegativePrompt("");
      setLocalProseGuardianBanned(DEFAULT_PROSE_GUARDIAN_BANNED_WORDS);
      setLocalProseGuardianAvoid(DEFAULT_PROSE_GUARDIAN_AVOID);
      setLocalProseGuardianPrefer("");
      setLocalProseGuardianHoldForRewrite(true);
      setLocalSecretPlotEnabled(false);
      setLocalSecretPlotRunInterval(8);
      setLocalSecretPlotPrompt("");
      setLocalCustomCapabilities({});
      setLocalContextSources({ ...DEFAULT_CUSTOM_AGENT_CONTEXT_SOURCES });
      setLocalTrackerDataSections(null);
      setLocalResultType("context_injection");
      setLocalOutputOptions({ jsonContextOutput: false, hideOutput: false });
      setLocalIncludePreGenInjections(false);
      setLocalIncludeParallelResults(false);
      setLocalLorebookWriteEnabled(false);
      setLocalWritableLorebookId("");
      setLocalLorebookReadBehindMessages(0);
      setLocalLorebookOrderMode("fixed");
      setLocalFixedLorebookOrder(String(DEFAULT_LOREBOOK_WRITER_ORDER));
      setLocalLorebookBackfillEnabled(false);
      setLocalLorebookBackfillChunkSize(DEFAULT_LOREBOOK_BACKFILL_CHUNK_SIZE);
      setLocalMusicProvider("spotify");
      setLocalCustomMusicSource("game-assets");
      setLocalCustomMusicFolder("music");
      setLocalCustomMusicExternalFolder("");
      setLocalPrompt("");
    }
    setDirty(false);
    setSaveError(null);
  }, [
    agentDetailId,
    dbConfig,
    builtIn,
    customRunIntervalMeta?.defaultValue,
    isCustomAgent,
    normalizeTextConnectionOverride,
    normalizeImageConnectionOverride,
    setPortraitRewritePromptDraft,
    reloadTick,
  ]);

  // Fetch music connection status when viewing Music DJ.
  const isSpotifyAgent = agentDetailId === "spotify" || dbConfig?.type === "spotify";
  const isMusicAgent = isSpotifyAgent;

  const showsYoutubeSettings = isMusicAgent;

  // In YouTube mode Music DJ runs tool-free and returns its pick as a search-query
  // JSON, so the editor reflects the YouTube-specific built-in prompt and skips the
  // (Spotify-only) tool toggles.
  const musicDjYoutubeMode = isMusicAgent && localMusicProvider === "youtube";
  const musicDjCustomMode = isMusicAgent && localMusicProvider === "custom";

  // Default prompt for this agent type. Music DJ has a separate built-in prompt per
  // provider, so show the service-specific prompt when that provider is selected.
  // Mari opens a saved config by its id: look the prompt up by the built-in's type, not that id.
  const defaultPromptType = builtIn?.id ?? agentDetailId;
  const defaultPrompt = useMemo(
    () =>
      defaultPromptType
        ? getDefaultAgentPrompt(musicDjCustomMode ? "local-music" : musicDjYoutubeMode ? "youtube" : defaultPromptType)
        : "",
    [defaultPromptType, musicDjCustomMode, musicDjYoutubeMode],
  );

  // Lorebook Keeper agent — run interval setting
  const isLorebookKeeperAgent = agentDetailId === "lorebook-keeper" || dbConfig?.type === "lorebook-keeper";
  // Card Evolution Auditor agent — run interval setting
  const isCardEvolutionAuditorAgent =
    agentDetailId === "card-evolution-auditor" || dbConfig?.type === "card-evolution-auditor";

  // Narrative Director agent — one-shot story push setting
  const isDirectorAgent = agentDetailId === "director" || dbConfig?.type === "director";
  const isEchoChamberAgent = agentDetailId === "echo-chamber" || dbConfig?.type === "echo-chamber";

  // Illustrator agent — run interval setting
  const isIllustratorAgent = agentDetailId === "illustrator" || dbConfig?.type === "illustrator";
  const isCustomImagePromptAgent = (isCustomAgent || isNewCustomAgent) && localResultType === "image_prompt";
  const supportsImagePromptSettings = isIllustratorAgent || isCustomImagePromptAgent;
  // Persona Stats changes the persona's outfit (#10465), the Character Tracker the chat characters' (#10134).
  const isWardrobePersonaAgent =
    agentDetailId === "persona-stats" ||
    dbConfig?.type === "persona-stats" ||
    ((isCustomAgent || isNewCustomAgent) &&
      localResultType === "persona_stats_update" &&
      localCustomCapabilities.edit_trackers === true);
  const isWardrobeAgent =
    isWardrobePersonaAgent ||
    agentDetailId === "character-tracker" ||
    dbConfig?.type === "character-tracker" ||
    ((isCustomAgent || isNewCustomAgent) &&
      localResultType === "character_tracker_update" &&
      localCustomCapabilities.edit_trackers === true);
  const defaultWardrobeInstruction = defaultWardrobeInstructionFor(
    isWardrobePersonaAgent ? "persona_stats_update" : "character_tracker_update",
  );
  const isStoryboardAgent = agentDetailId === "storyboard" || dbConfig?.type === "storyboard";

  // Knowledge Retrieval agent — lorebook source selector
  const isKnowledgeRetrievalAgent = agentDetailId === "knowledge-retrieval" || dbConfig?.type === "knowledge-retrieval";
  // Knowledge Router agent — also uses the lorebook source selector (file picker stays Retrieval-only)
  const isKnowledgeRouterAgent = agentDetailId === "knowledge-router" || dbConfig?.type === "knowledge-router";
  // Prose Guardian agent — exposes macro defaults used by its rewrite prompt.
  const isProseGuardianAgent = agentDetailId === "prose-guardian" || dbConfig?.type === "prose-guardian";
  // Continuity Checker agent — shares the rewrite reveal timing control.
  const isContinuityAgent = agentDetailId === "continuity" || dbConfig?.type === "continuity";
  // Immersive HTML agent — shares the rewrite reveal timing control.
  const isHtmlAgent = agentDetailId === "html" || dbConfig?.type === "html";
  // The fixed rules of the server's shouldRunAgentIndividually: these agents never share a request.
  // Built-in rewrite agents still join the combined editor request, so their switch always works.
  const alwaysRunsAlone =
    musicDjYoutubeMode ||
    musicDjCustomMode ||
    isIllustratorAgent ||
    isLorebookKeeperAgent ||
    agentDetailId === "beholder" ||
    dbConfig?.type === "beholder" ||
    (localContextSources.previousOutput && !isProseGuardianAgent && !isContinuityAgent && !isHtmlAgent) ||
    ((isCustomAgent || isNewCustomAgent) &&
      (localResultType === "text_rewrite" ||
        localOutputOptions.jsonContextOutput ||
        localTriggerLorebooksForAgentCalls ||
        localCustomCapabilities.trigger_image_generation === true ||
        localCustomCapabilities.access_vectors === true));

  // Detect when both knowledge agents are configured. Actual activation is
  // chat-scoped, but saving both with overlapping sources can still bloat the
  // prompt when a chat enables them together.
  const bothKnowledgeAgentsConfigured = useMemo(() => {
    if (!agentConfigs) return false;
    if (!isKnowledgeRouterAgent && !isKnowledgeRetrievalAgent) return false;
    const rows = agentConfigs as AgentConfigRow[];
    const configuredTypes = new Set(rows.filter((c) => !isAgentConfigDeleted(c.settings)).map((c) => c.type));
    return configuredTypes.has("knowledge-router") && configuredTypes.has("knowledge-retrieval");
  }, [agentConfigs, isKnowledgeRetrievalAgent, isKnowledgeRouterAgent]);

  const { data: allLorebooks } = useLorebooks();

  // For the router only: compute description coverage across the selected source
  // lorebooks. Used to render the coverage badge that tells users whether their
  // selected lorebooks are well-described enough for routing precision.
  const {
    entries: routerSourceEntries,
    isLoading: routerEntriesLoading,
    isError: routerEntriesError,
  } = useEntriesAcrossLorebooks(isKnowledgeRouterAgent ? localSourceLorebookIds : []);
  // `descriptionCoverage` is non-null whenever there's something to display —
  // including the zero-entry case (renders as "No entries yet"). Returns null
  // when there's no selection, when entries are still loading/erroring (so the
  // hook hasn't given us a complete set yet), or when the agent isn't the router.
  const descriptionCoverage = useMemo(() => {
    if (localSourceLorebookIds.length === 0) return null;
    if (!routerSourceEntries) return null; // hook returned undefined → still loading or errored
    const total = routerSourceEntries.length;
    const withDescription = routerSourceEntries.filter((e) => e.description?.trim().length > 0).length;
    const ratio = total > 0 ? withDescription / total : 0;
    return { withDescription, total, ratio };
  }, [localSourceLorebookIds.length, routerSourceEntries]);
  const { data: allKnowledgeSources } = useKnowledgeSources();
  const uploadSource = useUploadKnowledgeSource();
  const deleteSource = useDeleteKnowledgeSource();
  const fileInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!isMusicAgent || !dbConfig?.id) {
      setSpotifyStatus(null);
      return;
    }
    let cancelled = false;
    fetch(`/api/spotify/status?agentId=${encodeURIComponent(dbConfig.id)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled)
          setSpotifyStatus({ connected: data.connected, expired: data.expired, redirectUri: data.redirectUri ?? null });
      })
      .catch(() => {
        if (!cancelled) setSpotifyStatus(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isMusicAgent, dbConfig?.id]);

  // Fetch YouTube key-configured status when viewing Music DJ (Spotify); the legacy YouTube-agent path is unreachable.
  useEffect(() => {
    if (!showsYoutubeSettings || !dbConfig?.id) {
      setYoutubeConfigured(false);
      return;
    }
    let cancelled = false;
    fetch(`/api/youtube/status?agentId=${encodeURIComponent(dbConfig.id)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setYoutubeConfigured(data.configured === true);
      })
      .catch(() => {
        if (!cancelled) setYoutubeConfigured(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showsYoutubeSettings, dbConfig?.id]);

  // Clean up Spotify polling timers on unmount
  useEffect(() => {
    return () => {
      if (spotifyPollRef.current) clearInterval(spotifyPollRef.current);
      if (spotifyTimeoutRef.current) clearTimeout(spotifyTimeoutRef.current);
    };
  }, []);

  // Whether the prompt textarea shows the default or a custom override
  const isUsingDefaultPrompt = !localPrompt.trim();

  const allConnections =
    (connections as
      Array<{ id: string; name: string; provider: string; defaultForAgents?: boolean | string }> | undefined) ?? [];

  /**
   * Whether the engine's utility model slot holds a model for this agent.
   *
   * Offered as a connection only when it exists: a picker entry that cannot answer is
   * worse than no entry, and this slot is optional — most engines will not have one.
   */
  const utilityAgentType = dbConfig?.type ?? builtIn?.id ?? agentDetailId;
  const [utilitySlotServesThisAgent, setUtilitySlotServesThisAgent] = useState(false);
  useEffect(() => {
    let cancelled = false;
    if (!utilityAgentType || import.meta.env.VITE_MARINARA_LITE === "true") {
      setUtilitySlotServesThisAgent(false);
      return;
    }
    void (async () => {
      try {
        const res = await fetch("/api/utility-sidecar/status", {
          credentials: "same-origin",
          headers: { Accept: "application/json" },
        });
        if (!res.ok) throw new Error(String(res.status));
        const status = (await res.json()) as { models?: Record<string, unknown> };
        if (!cancelled) setUtilitySlotServesThisAgent(!!status?.models?.[utilityAgentType]);
      } catch {
        // An engine without the utility slot simply does not offer the option.
        if (!cancelled) setUtilitySlotServesThisAgent(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [utilityAgentType]);

  const imageConnections = allConnections.filter((conn) => conn.provider === "image_generation");

  const defaultAgentConn = allConnections.find(
    (c) => isChatProvider(c.provider) && (c.defaultForAgents === true || c.defaultForAgents === "true"),
  );
  // The sidecar can be the agents default without owning a connection row
  // (#5539); while available it takes precedence over a row default, matching
  // the server's resolveAgentsDefaultConnectionId.
  const sidecarIsAgentsDefault = useSidecarStore((state) => state.config.useAsAgentsDefault && state.modelDownloaded);

  const defaultAgentImageConn = imageConnections.find(
    (c) => c.defaultForAgents === true || c.defaultForAgents === "true",
  );

  const handleClose = useCallback(() => {
    if (dirty) {
      setShowUnsavedWarning(true);
      return;
    }
    closeAgentDetail();
  }, [dirty, closeAgentDetail]);

  const openAgentDetail = useUIStore((s) => s.openAgentDetail);

  // The record the form saves now, or the reason it cannot save.
  const buildSavePayload = useCallback(() => {
    if (!agentDetailId) return "";
    const isEditingCustomAgent = isCustomAgent || isNewCustomAgent;
    if (isEditingCustomAgent && !homeAgentWidgetsSchema.safeParse(localHomeWidgets).success) {
      return localizeUi("ui.agents.agenteditor.invalidHomeWidgets");
    }
    const agentType = dbConfig?.type ?? builtIn?.id ?? agentDetailId;
    const selectedPhase = resolveCustomAgentPhase(localPhase, localResultType, isEditingCustomAgent);
    const savedPhase = normalizeAgentPhaseForType(agentType, selectedPhase);
    const mayIncludeTurnData = isEditingCustomAgent && savedPhase === "post_processing";
    const activationGateAvailable = isEditingCustomAgent || (!!builtIn && agentSupportsActivationGate(builtIn.id));
    const activationKeywords = activationGateAvailable ? parseActivationKeywordsText(localActivationKeywordsText) : [];
    const activationScanDepth =
      localActivationScanDepth === ""
        ? DEFAULT_CUSTOM_AGENT_ACTIVATION_SCAN_DEPTH
        : Math.max(
            1,
            Math.min(MAX_CUSTOM_AGENT_ACTIVATION_SCAN_DEPTH, Math.floor(Number(localActivationScanDepth) || 1)),
          );
    const customCapabilities = customCapabilityMapFromLocal(localCustomCapabilities);
    if (isEditingCustomAgent && !resultTypeAllowedByCapabilities(localResultType, customCapabilities)) {
      return "Enable the matching custom-agent ability before saving this result type.";
    }
    const writableLorebookId = localWritableLorebookId.trim();
    const lorebookWriterEnabled =
      isEditingCustomAgent && localLorebookWriteEnabled && customCapabilities.edit_lorebooks === true;
    const lorebookReadBehindEnabled =
      isEditingCustomAgent &&
      customLorebookReadBehindEnabled(savedPhase, lorebookWriterEnabled, localResultType, customCapabilities);
    const lorebookTargetEnabled =
      (lorebookWriterEnabled || (lorebookReadBehindEnabled && customCapabilities.edit_lorebooks === true)) &&
      writableLorebookId.length > 0;
    if (lorebookWriterEnabled && !writableLorebookId) {
      return "Select a target lorebook before enabling lorebook writing for this agent.";
    }
    if (
      (lorebookWriterEnabled || lorebookReadBehindEnabled) &&
      localLorebookOrderMode === "fixed" &&
      newLorebookEntryOrder === undefined
    ) {
      return localizeUi("ui.agents.agenteditor.invalidFixedLorebookOrder");
    }
    const effectiveEnabledTools = Array.from(
      new Set(
        lorebookWriterEnabled
          ? [...localEnabledTools, LOREBOOK_WRITE_TOOL_NAME]
          : localEnabledTools.filter((tool) => tool !== LOREBOOK_WRITE_TOOL_NAME),
      ),
    ).filter((tool) => customCapabilities.edit_messages === true || tool !== MESSAGE_EDIT_TOOL_NAME);
    const savedAuthor = liveBuiltIn ? (liveBuiltIn.author ?? DEFAULT_AGENT_AUTHOR) : localAuthor.trim() || "Unknown";
    const savedPromptTemplates = normalizeAgentPromptTemplateOptions(localPromptTemplates);

    // Preserve OAuth fields the form doesn't expose. The server replaces
    // `settings` wholesale, so anything we omit here would be wiped — and the
    // Spotify tokens live in settings rather than their own column.
    const currentSettings: Record<string, unknown> = parseAgentSettingsRecord(dbConfig?.settings);
    const preservedSpotifyFields: Record<string, unknown> = {};
    for (const key of [
      "spotifyAccessToken",
      "spotifyRefreshToken",
      "spotifyExpiresAt",
      "spotifyScope",
      // YouTube key is encrypted server-side and not exposed by the form — preserve it
      // so a normal agent Save doesn't wipe the stored key.
      "youtubeApiKey",
      // Folders linked to characters are set from Chat Settings, not this form (#8901).
      "customMusicCharacterFolders",
      "customAgentRepositorySource",
      CUSTOM_AGENT_IMPORT_SOURCE_SETTING,
      CUSTOM_AGENT_PERMISSIONS_EXPLICIT_SETTING,
    ]) {
      if (currentSettings[key] !== undefined) preservedSpotifyFields[key] = currentSettings[key];
    }
    const savedConnectionId = normalizeTextConnectionOverride(localConnectionId);
    const savedImageConnectionId =
      agentType === "background" ? "" : normalizeImageConnectionOverride(localImageConnectionId);

    // A built-in's description and author come from its package manifest (#10500); the server enforces both.
    const payload = {
      name: localName,
      description: liveBuiltIn ? liveBuiltIn.description : localDescription,
      phase: savedPhase,
      enabled: true,
      connectionId: savedConnectionId || null,
      promptTemplate: localPrompt,
      settings: {
        ...preservedSpotifyFields,
        author: savedAuthor,
        promptTemplates: savedPromptTemplates,
        ...(isEditingCustomAgent ? { customCapabilities } : {}),
        ...(isEditingCustomAgent ? { homeWidgets: localHomeWidgets } : {}),
        contextSources: localContextSources,
        ...(localContextSources.trackerData && localTrackerDataSections
          ? { [AGENT_TRACKER_DATA_SECTIONS_SETTING]: localTrackerDataSections }
          : {}),
        batchWithOtherAgents: localBatchWithOtherAgents,
        ...(isEditingCustomAgent ? { resultType: localResultType } : {}),
        ...(isEditingCustomAgent ? localOutputOptions : {}),
        ...(isEditingCustomAgent ? { triggerLorebooksForAgentCalls: localTriggerLorebooksForAgentCalls } : {}),
        ...(activationKeywords.length > 0
          ? {
              activationKeywords,
              activationScanDepth,
            }
          : {}),
        ...(activationGateAvailable && localActivationQuestion.trim()
          ? {
              activationQuestion: localActivationQuestion.trim(),
              activationThreshold: localActivationThreshold,
              activationScanDepth,
              ...(localActivationMaxSkip !== "" ? { activationMaxSkip: localActivationMaxSkip } : {}),
              ...(localActivationPictures > 0 ? { activationPictures: localActivationPictures } : {}),
              ...(localActivationClips > 0 ? { activationClips: localActivationClips } : {}),
              ...((localActivationPictures > 0 || localActivationClips > 0) && localActivationMediaWithin !== ""
                ? { activationMediaWithin: localActivationMediaWithin }
                : {}),
            }
          : {}),
        ...(mayIncludeTurnData && localIncludePreGenInjections ? { includePreGenInjections: true } : {}),
        ...(mayIncludeTurnData && localIncludeParallelResults ? { includeParallelResults: true } : {}),
        ...(!isStoryboardAgent && localContextSize !== "" ? { contextSize: Number(localContextSize) } : {}),
        ...(!isStoryboardAgent && localMaxTokens !== "" ? { maxTokens: clampAgentMaxTokens(localMaxTokens) } : {}),
        ...(!isDirectorAgent && !isStoryboardAgent && localRunInterval !== ""
          ? { runInterval: Number(localRunInterval) }
          : {}),
        ...(isIllustratorAgent && localVideoRunInterval !== "" ? { videoRunInterval: localVideoRunInterval } : {}),
        ...(isEchoChamberAgent ? { messageDelaySeconds: localEchoMessageDelaySeconds } : {}),
        ...(localInjectAsSection ? { injectAsSection: true } : {}),
        ...(isMusicAgent
          ? {
              musicProvider: musicProviderForPlayerSource(localMusicProvider),
              customMusicSource: localCustomMusicSource,
              customMusicFolder: normalizeCustomMusicFolderInput(localCustomMusicFolder),
              ...(localCustomMusicExternalFolder.trim()
                ? { customMusicExternalFolder: localCustomMusicExternalFolder.trim() }
                : {}),
            }
          : {}),
        enabledTools: isMusicAgent && localMusicProvider !== "spotify" ? [] : effectiveEnabledTools,
        ...(lorebookTargetEnabled
          ? {
              ...(lorebookWriterEnabled ? { lorebookWriteEnabled: true } : {}),
              writableLorebookId,
              writableLorebookIds: [writableLorebookId],
            }
          : {}),
        ...(lorebookWriterEnabled || lorebookReadBehindEnabled ? { newLorebookEntryOrder } : {}),
        ...(lorebookReadBehindEnabled ? { lorebookReadBehindMessages: localLorebookReadBehindMessages } : {}),
        ...(lorebookReadBehindEnabled
          ? {
              lorebookBackfillEnabled: localLorebookBackfillEnabled,
              lorebookBackfillChunkSize: localLorebookBackfillChunkSize,
            }
          : {}),
        ...(localSpotifyClientId ? { spotifyClientId: localSpotifyClientId } : {}),
        ...(isKnowledgeRetrievalAgent ||
        isKnowledgeRouterAgent ||
        (isEditingCustomAgent && localTriggerLorebooksForAgentCalls)
          ? { useChatActiveLorebooks: localUseChatActiveLorebooks }
          : {}),
        ...((isKnowledgeRetrievalAgent ||
          isKnowledgeRouterAgent ||
          (isEditingCustomAgent && localTriggerLorebooksForAgentCalls)) &&
        localSourceLorebookIds.length > 0
          ? { sourceLorebookIds: localSourceLorebookIds }
          : {}),
        // Only persist sourceFileIds for the Knowledge Retrieval agent — the Router
        // doesn't read this setting. Without this guard, switching an agent from
        // Retrieval to Router would leave behind stale file IDs the user can no
        // longer see or remove via the UI.
        ...(isKnowledgeRetrievalAgent && localSourceFileIds.length > 0 ? { sourceFileIds: localSourceFileIds } : {}),
        ...(isKnowledgeRetrievalAgent && localSearchFilesByPage ? { searchFilesByPage: true } : {}),
        ...(savedImageConnectionId ? { imageConnectionId: savedImageConnectionId } : {}),
        ...(localAutoGenerateAvatars ? { autoGenerateAvatars: true } : {}),
        ...(localIncludeOutfitInAvatars ? {} : { includeOutfitInAvatars: false }),
        ...(localUseCardReferenceInPortraits ? { useCardReferenceInPortraits: true } : {}),
        ...serializeTrackerPortraitRewriteSettings({
          enabled: localRewritePortraitPrompts,
          prompt: localPortraitRewritePrompt,
        }),
        ...serializeTrackerWardrobeSettings({
          enabled: localChangeOutfitsFromStory,
          instruction: localWardrobeInstruction,
          defaultInstruction: defaultWardrobeInstruction,
        }),
        ...serializeCharacterTrackerFieldSettings({
          fieldsOff: localCharacterFieldsOff,
          defaultCustomFields: localDefaultCustomFields,
        }),
        ...serializePersonaStatsFieldSettings({
          fieldsOn: localPersonaFieldsOn,
          customFields: localPersonaCustomFields,
        }),
        ...(supportsImagePromptSettings
          ? {
              useAvatarReferences: localUseAvatarReferences,
              includeCharacterAppearance: localIncludeCharacterAppearance,
              ...(isIllustratorAgent
                ? {
                    referencePictureTarget: localReferencePictureTarget,
                    writerReferenceInstruction: localWriterReferenceInstruction.trim(),
                  }
                : {}),
            }
          : {}),
        ...(isStoryboardAgent ? storyboardSettingsForStorage(localStoryboardSettings) : {}),
        ...(isProseGuardianAgent
          ? {
              banned: localProseGuardianBanned.trim() || DEFAULT_PROSE_GUARDIAN_BANNED_WORDS,
              avoid: localProseGuardianAvoid.trim() || DEFAULT_PROSE_GUARDIAN_AVOID,
              prefer: localProseGuardianPrefer.trim(),
              holdForRewrite: localProseGuardianHoldForRewrite,
            }
          : {}),
        ...(isContinuityAgent || isHtmlAgent ? { holdForRewrite: localProseGuardianHoldForRewrite } : {}),
        ...(isDirectorAgent
          ? {
              secretPlotEnabled: localSecretPlotEnabled,
              secretPlotRunInterval: localSecretPlotRunInterval,
              ...(isCustomSecretPlotPrompt(localSecretPlotPrompt)
                ? { secretPlotPromptTemplate: localSecretPlotPrompt }
                : {}),
            }
          : {}),
        ...(localImagePositivePrompt.trim() ? { imagePositivePrompt: localImagePositivePrompt.trim() } : {}),
        ...(localImageNegativePrompt.trim() ? { imageNegativePrompt: localImageNegativePrompt.trim() } : {}),
      },
    };
    return payload;
  }, [
    agentDetailId,
    localName,
    localDescription,
    localPhase,
    localResultType,
    localOutputOptions,
    localCustomCapabilities,
    localContextSources,
    localTrackerDataSections,
    localConnectionId,
    localImageConnectionId,
    localIncludePreGenInjections,
    localIncludeParallelResults,
    localPrompt,
    localAuthor,
    localPromptTemplates,
    localHomeWidgets,
    localizeUi,
    localContextSize,
    localMaxTokens,
    localRunInterval,
    localVideoRunInterval,
    isIllustratorAgent,
    localEchoMessageDelaySeconds,
    localActivationQuestion,
    localActivationThreshold,
    localActivationMaxSkip,
    localActivationPictures,
    localActivationClips,
    localActivationMediaWithin,
    localActivationKeywordsText,
    localActivationScanDepth,
    localInjectAsSection,
    localEnabledTools,
    localLorebookWriteEnabled,
    localWritableLorebookId,
    localLorebookReadBehindMessages,
    localLorebookOrderMode,
    newLorebookEntryOrder,
    localLorebookBackfillEnabled,
    localLorebookBackfillChunkSize,
    localMusicProvider,
    localCustomMusicSource,
    localCustomMusicFolder,
    localCustomMusicExternalFolder,
    localSpotifyClientId,
    localUseChatActiveLorebooks,
    localTriggerLorebooksForAgentCalls,
    localBatchWithOtherAgents,
    localSourceLorebookIds,
    localSourceFileIds,
    localSearchFilesByPage,
    localAutoGenerateAvatars,
    localIncludeOutfitInAvatars,
    localUseCardReferenceInPortraits,
    localRewritePortraitPrompts,
    localPortraitRewritePrompt,
    localChangeOutfitsFromStory,
    localWardrobeInstruction,
    defaultWardrobeInstruction,
    localCharacterFieldsOff,
    localDefaultCustomFields,
    localPersonaFieldsOn,
    localPersonaCustomFields,
    localUseAvatarReferences,
    localIncludeCharacterAppearance,
    localReferencePictureTarget,
    localWriterReferenceInstruction,
    localProseGuardianBanned,
    localProseGuardianAvoid,
    localProseGuardianPrefer,
    localProseGuardianHoldForRewrite,
    localSecretPlotEnabled,
    localSecretPlotRunInterval,
    localSecretPlotPrompt,
    localImagePositivePrompt,
    localImageNegativePrompt,
    localStoryboardSettings,
    dbConfig,
    builtIn,
    isCustomAgent,
    isNewCustomAgent,
    supportsImagePromptSettings,
    isStoryboardAgent,
    isProseGuardianAgent,
    isContinuityAgent,
    isHtmlAgent,
    isDirectorAgent,
    isEchoChamberAgent,
    isMusicAgent,
    isKnowledgeRetrievalAgent,
    isKnowledgeRouterAgent,
    normalizeTextConnectionOverride,
    normalizeImageConnectionOverride,
  ]);
  // The record and the save payload as the form last loaded them: Save sends only what the user changed.
  const loadedSaveRef = useRef<{
    config: NonNullable<typeof dbConfig>;
    payload: Exclude<ReturnType<typeof buildSavePayload>, string>;
  } | null>(null);
  const [loadTick, setLoadTick] = useState(0);
  useEffect(() => {
    const payload = buildSavePayload();
    loadedSaveRef.current = dbConfig && typeof payload !== "string" ? { config: dbConfig, payload } : null;
    // Only a load moves this snapshot; the form state it reads is the one the load set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadTick]);

  const saveFailedRef = useRef(false);
  const handleSave = useCallback(async () => {
    if (!agentDetailId) return;
    setSaveError(null);
    saveFailedRef.current = false;
    const payload = buildSavePayload();
    if (typeof payload === "string") {
      setSaveError(payload);
      saveFailedRef.current = true;
      return false;
    }

    const saveAgentDetailId = agentDetailId;
    const savePortraitRewritePrompt = localPortraitRewritePrompt;
    const savePortraitRewritePromptRev = portraitRewritePromptRevRef.current;
    const saveEditRevision = editRevisionRef.current;
    const saveMusicChange = musicChangeRef.current;
    const { musicPlayerSource: saveMusicSource, musicPlayerEnabled: saveMusicEnabled } = useUIStore.getState();

    try {
      if (dbConfig) {
        const loaded = loadedMariFieldsRef.current;
        const patch: Record<string, unknown> = { ...payload };
        for (const key of ["name", "description", "promptTemplate"] as const) {
          if (loaded?.id === dbConfig.id && payload[key] === loaded[key]) delete patch[key];
        }
        const loadedSave = loadedSaveRef.current;
        if (loadedSave?.config.id === dbConfig.id) {
          if (
            payload.phase === loadedSave.payload.phase &&
            payload.phase === normalizeAgentPhaseForType(dbConfig.type, dbConfig.phase)
          )
            delete patch.phase;
          // A stored id the form cannot show (deleted or sidecar) is stale: Save clears it.
          const storedConnection = normalizeTextConnectionOverride(dbConfig.connectionId) || null;
          const staleConnection = !!dbConfig.connectionId && !storedConnection;
          if (
            !staleConnection &&
            payload.connectionId === loadedSave.payload.connectionId &&
            payload.connectionId === storedConnection
          )
            delete patch.connectionId;
          // The Tracker Data mode (Off / All / Pick) spans two keys and rebases as one unit.
          patch.settings = rebaseAgentSettings(
            payload.settings,
            loadedSave.payload.settings,
            parseAgentSettingsRecord(loadedSave.config.settings),
            parseAgentSettingsRecord(dbConfig.settings),
          );
        }
        const updated = await updateAgent.mutateAsync({ id: dbConfig.id, ...patch });
        // The PATCH answers null when the agent is gone (deleted in another tab): nothing was saved.
        if (!updated) throw new Error(localizeUi("ui.agents.agenteditor.agentNotFound"));
        if (loaded?.id === dbConfig.id)
          loadedMariFieldsRef.current = {
            id: dbConfig.id,
            name: payload.name,
            description: payload.description,
            promptTemplate: payload.promptTemplate,
          };
        // The next save rebases over this one, not over the load: what it sent counts as loaded and stored, so a
        // setting changed back during the save stays the user's, and one left alone still takes the server's value.
        if (loadedSave?.config.id === dbConfig.id && loadedSaveRef.current === loadedSave)
          loadedSaveRef.current = {
            config: { ...loadedSave.config, settings: JSON.stringify(payload.settings) },
            payload: { ...loadedSave.payload, settings: payload.settings },
          };
      } else {
        // Built-ins are keyed by type. Custom agents need unique types so creating
        // another "New Agent" does not overwrite the existing custom agent.
        const typeId = builtIn ? agentDetailId : createCustomAgentType(localName);
        const created = (await createAgent.mutateAsync({
          ...payload,
          type: typeId,
        })) as { id?: string } | undefined;
        const editedSince = editRevisionRef.current !== saveEditRevision;
        // Edits made while the row was created stay unsaved: its first load treats the saved text as loaded and keeps
        // the draft. A built-in keeps its id, so this is all it needs.
        if (created?.id && editedSince && activeAgentDetailIdRef.current === saveAgentDetailId)
          loadedMariFieldsRef.current = {
            id: created.id,
            name: payload.name,
            description: payload.description,
            promptTemplate: payload.promptTemplate,
          };
        // After creating a new custom agent, switch agentDetailId to its DB id
        if (!builtIn && created?.id) {
          // Only the draft that started the save moves to the new row: Back or another agent meanwhile stays put.
          if (useUIStore.getState().agentDetailId === saveAgentDetailId) openAgentDetail(created.id);
          // The new id tells the save state which agent was saved: the form is already on it, so no longer this one.
          // With later edits the draft is not saved yet, which is not a failure either: report nothing so it stays dirty.
          return editedSince ? undefined : created.id;
        }
      }
      // A provider picked during the save is still unsaved: the player it replaced is now the saved one.
      if (musicChangeRef.current === saveMusicChange) musicPlayerBeforeEditRef.current = null;
      else if (activeAgentDetailIdRef.current === saveAgentDetailId)
        musicPlayerBeforeEditRef.current = { source: saveMusicSource, enabled: saveMusicEnabled };
      const saveSnapshotCurrent =
        activeAgentDetailIdRef.current === saveAgentDetailId &&
        portraitRewritePromptRevRef.current === savePortraitRewritePromptRev &&
        editRevisionRef.current === saveEditRevision;
      if (
        shouldClearTrackerPortraitRewriteDraftAfterSave({
          savedPrompt: savePortraitRewritePrompt,
          startedAgentId: saveAgentDetailId,
          currentAgentId: activeAgentDetailIdRef.current,
          startedRevision: savePortraitRewritePromptRev,
          currentRevision: portraitRewritePromptRevRef.current,
        })
      ) {
        setPortraitRewritePromptDraft("");
        setEditingPortraitRewritePrompt(false);
      }
      if (saveSnapshotCurrent) {
        setDirty(false);
      }
      return saveSnapshotCurrent;
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save agent config");
      saveFailedRef.current = true;
      return false;
    }
  }, [
    agentDetailId,
    buildSavePayload,
    dbConfig,
    normalizeTextConnectionOverride,
    builtIn,
    localName,
    updateAgent,
    createAgent,
    openAgentDetail,
    localPortraitRewritePrompt,
    setPortraitRewritePromptDraft,
    localizeUi,
  ]);

  // The hook counts a `false` result as a failed save. `handleSave` also resolves `false` when the user kept typing
  // during a successful save, or another agent opened, which is not a failure: only a real failure stays `false`.
  const saveForState = useCallback(async () => {
    const saved = await handleSave();
    return saved === false && !saveFailedRef.current ? undefined : saved;
  }, [handleSave]);
  const saveState = useEditorSaveState({
    itemId: agentDetailId,
    dirty,
    saving: updateAgent.isPending || createAgent.isPending,
    save: saveForState,
    revert: revertForm,
    // A new agent, or a built-in with no saved row yet, can be created with its defaults; they are not unsaved edits.
    saveWhenClean: isNewCustomAgent || (!!builtIn && !dbConfig && agentConfigs !== undefined),
  });

  const handleExportAgent = () => {
    if (!agentDetailId) return;
    const isEditingCustomAgent = isCustomAgent || isNewCustomAgent;
    const agentType = dbConfig?.type ?? builtIn?.id ?? createCustomAgentType(localName);
    const selectedPhase = resolveCustomAgentPhase(localPhase, localResultType, isEditingCustomAgent);
    const savedPhase = normalizeAgentPhaseForType(agentType, selectedPhase);
    const mayIncludeTurnData = isEditingCustomAgent && savedPhase === "post_processing";
    const activationGateAvailable = isEditingCustomAgent || (!!builtIn && agentSupportsActivationGate(builtIn.id));
    const activationKeywords = activationGateAvailable ? parseActivationKeywordsText(localActivationKeywordsText) : [];
    const activationScanDepth =
      localActivationScanDepth === ""
        ? DEFAULT_CUSTOM_AGENT_ACTIVATION_SCAN_DEPTH
        : Math.max(
            1,
            Math.min(MAX_CUSTOM_AGENT_ACTIVATION_SCAN_DEPTH, Math.floor(Number(localActivationScanDepth) || 1)),
          );
    const customCapabilities = customCapabilityMapFromLocal(localCustomCapabilities);
    if (isEditingCustomAgent && !resultTypeAllowedByCapabilities(localResultType, customCapabilities)) {
      toast.error(localizeUi("ui.agents.agenteditor.enableTheMatchingCustomAgentAbilityBeforeExportingThis"));
      return;
    }
    if (isEditingCustomAgent && !homeAgentWidgetsSchema.safeParse(localHomeWidgets).success) {
      toast.error(localizeUi("ui.agents.agenteditor.fixHomeWidgetDefinitionsBeforeSaving"));
      return;
    }
    const writableLorebookId = localWritableLorebookId.trim();
    const lorebookWriterEnabled =
      isEditingCustomAgent && localLorebookWriteEnabled && customCapabilities.edit_lorebooks === true;
    const lorebookReadBehindEnabled =
      isEditingCustomAgent &&
      customLorebookReadBehindEnabled(savedPhase, lorebookWriterEnabled, localResultType, customCapabilities);
    const lorebookTargetEnabled =
      (lorebookWriterEnabled || (lorebookReadBehindEnabled && customCapabilities.edit_lorebooks === true)) &&
      writableLorebookId.length > 0;
    const effectiveEnabledTools = Array.from(
      new Set(
        lorebookWriterEnabled
          ? [...localEnabledTools, LOREBOOK_WRITE_TOOL_NAME]
          : localEnabledTools.filter((tool) => tool !== LOREBOOK_WRITE_TOOL_NAME),
      ),
    ).filter((tool) => customCapabilities.edit_messages === true || tool !== MESSAGE_EDIT_TOOL_NAME);
    const savedAuthor = liveBuiltIn ? (liveBuiltIn.author ?? DEFAULT_AGENT_AUTHOR) : localAuthor.trim() || "Unknown";
    const savedPromptTemplates = normalizeAgentPromptTemplateOptions(localPromptTemplates);
    const exportingMusicAgent = agentType === "spotify";
    if (
      (lorebookWriterEnabled || lorebookReadBehindEnabled) &&
      localLorebookOrderMode === "fixed" &&
      newLorebookEntryOrder === undefined
    ) {
      toast.error(localizeUi("ui.agents.agenteditor.invalidFixedLorebookOrder"));
      return;
    }
    const settings = sanitizeAgentSettingsForTransfer({
      author: savedAuthor,
      promptTemplates: savedPromptTemplates,
      ...(isEditingCustomAgent ? { customCapabilities } : {}),
      ...(isEditingCustomAgent ? { homeWidgets: localHomeWidgets } : {}),
      contextSources: localContextSources,
      ...(localContextSources.trackerData && localTrackerDataSections
        ? { [AGENT_TRACKER_DATA_SECTIONS_SETTING]: localTrackerDataSections }
        : {}),
      batchWithOtherAgents: localBatchWithOtherAgents,
      ...(isEditingCustomAgent ? { resultType: localResultType } : {}),
      ...(isEditingCustomAgent ? localOutputOptions : {}),
      ...(isEditingCustomAgent ? { triggerLorebooksForAgentCalls: localTriggerLorebooksForAgentCalls } : {}),
      ...(activationKeywords.length > 0 ? { activationKeywords, activationScanDepth } : {}),
      ...(activationGateAvailable && localActivationQuestion.trim()
        ? {
            activationQuestion: localActivationQuestion.trim(),
            activationThreshold: localActivationThreshold,
            activationScanDepth,
            ...(localActivationMaxSkip !== "" ? { activationMaxSkip: localActivationMaxSkip } : {}),
            ...(localActivationPictures > 0 ? { activationPictures: localActivationPictures } : {}),
            ...(localActivationClips > 0 ? { activationClips: localActivationClips } : {}),
            ...((localActivationPictures > 0 || localActivationClips > 0) && localActivationMediaWithin !== ""
              ? { activationMediaWithin: localActivationMediaWithin }
              : {}),
          }
        : {}),
      ...(mayIncludeTurnData && localIncludePreGenInjections ? { includePreGenInjections: true } : {}),
      ...(mayIncludeTurnData && localIncludeParallelResults ? { includeParallelResults: true } : {}),
      ...(!isStoryboardAgent && localContextSize !== "" ? { contextSize: Number(localContextSize) } : {}),
      ...(!isStoryboardAgent && localMaxTokens !== "" ? { maxTokens: clampAgentMaxTokens(localMaxTokens) } : {}),
      ...(!isDirectorAgent && !isStoryboardAgent && localRunInterval !== ""
        ? { runInterval: Number(localRunInterval) }
        : {}),
      ...(isIllustratorAgent && localVideoRunInterval !== "" ? { videoRunInterval: localVideoRunInterval } : {}),
      ...(isEchoChamberAgent ? { messageDelaySeconds: localEchoMessageDelaySeconds } : {}),
      ...(localInjectAsSection ? { injectAsSection: true } : {}),
      ...(exportingMusicAgent
        ? {
            musicProvider: musicProviderForPlayerSource(localMusicProvider),
            customMusicSource: localCustomMusicSource,
            customMusicFolder: normalizeCustomMusicFolderInput(localCustomMusicFolder),
          }
        : {}),
      enabledTools: exportingMusicAgent && localMusicProvider !== "spotify" ? [] : effectiveEnabledTools,
      ...(lorebookTargetEnabled
        ? {
            ...(lorebookWriterEnabled ? { lorebookWriteEnabled: true } : {}),
            writableLorebookId,
            writableLorebookIds: [writableLorebookId],
          }
        : {}),
      ...(lorebookWriterEnabled || lorebookReadBehindEnabled ? { newLorebookEntryOrder } : {}),
      ...(lorebookReadBehindEnabled ? { lorebookReadBehindMessages: localLorebookReadBehindMessages } : {}),
      ...(lorebookReadBehindEnabled
        ? {
            lorebookBackfillEnabled: localLorebookBackfillEnabled,
            lorebookBackfillChunkSize: localLorebookBackfillChunkSize,
          }
        : {}),
      ...(localSpotifyClientId ? { spotifyClientId: localSpotifyClientId } : {}),
      ...(isKnowledgeRetrievalAgent ||
      isKnowledgeRouterAgent ||
      (isEditingCustomAgent && localTriggerLorebooksForAgentCalls)
        ? { useChatActiveLorebooks: localUseChatActiveLorebooks }
        : {}),
      ...((isKnowledgeRetrievalAgent ||
        isKnowledgeRouterAgent ||
        (isEditingCustomAgent && localTriggerLorebooksForAgentCalls)) &&
      localSourceLorebookIds.length > 0
        ? { sourceLorebookIds: localSourceLorebookIds }
        : {}),
      ...(isKnowledgeRetrievalAgent && localSourceFileIds.length > 0 ? { sourceFileIds: localSourceFileIds } : {}),
      ...(isKnowledgeRetrievalAgent && localSearchFilesByPage ? { searchFilesByPage: true } : {}),
      ...(agentType !== "background" && localImageConnectionId ? { imageConnectionId: localImageConnectionId } : {}),
      ...(localAutoGenerateAvatars ? { autoGenerateAvatars: true } : {}),
      ...(localIncludeOutfitInAvatars ? {} : { includeOutfitInAvatars: false }),
      ...(localUseCardReferenceInPortraits ? { useCardReferenceInPortraits: true } : {}),
      ...serializeTrackerPortraitRewriteSettings({
        enabled: localRewritePortraitPrompts,
        prompt: localPortraitRewritePrompt,
      }),
      ...serializeTrackerWardrobeSettings({
        enabled: localChangeOutfitsFromStory,
        instruction: localWardrobeInstruction,
        defaultInstruction: defaultWardrobeInstruction,
      }),
      ...serializeCharacterTrackerFieldSettings({
        fieldsOff: localCharacterFieldsOff,
        defaultCustomFields: localDefaultCustomFields,
      }),
      ...serializePersonaStatsFieldSettings({
        fieldsOn: localPersonaFieldsOn,
        customFields: localPersonaCustomFields,
      }),
      ...(supportsImagePromptSettings
        ? {
            useAvatarReferences: localUseAvatarReferences,
            includeCharacterAppearance: localIncludeCharacterAppearance,
            ...(isIllustratorAgent
              ? {
                  referencePictureTarget: localReferencePictureTarget,
                  writerReferenceInstruction: localWriterReferenceInstruction.trim(),
                }
              : {}),
          }
        : {}),
      ...(isStoryboardAgent ? storyboardSettingsForStorage(localStoryboardSettings) : {}),
      ...(isProseGuardianAgent
        ? {
            banned: localProseGuardianBanned.trim() || DEFAULT_PROSE_GUARDIAN_BANNED_WORDS,
            avoid: localProseGuardianAvoid.trim() || DEFAULT_PROSE_GUARDIAN_AVOID,
            prefer: localProseGuardianPrefer.trim(),
            holdForRewrite: localProseGuardianHoldForRewrite,
          }
        : {}),
      ...(isContinuityAgent || isHtmlAgent ? { holdForRewrite: localProseGuardianHoldForRewrite } : {}),
      ...(isDirectorAgent
        ? {
            secretPlotEnabled: localSecretPlotEnabled,
            secretPlotRunInterval: localSecretPlotRunInterval,
            ...(isCustomSecretPlotPrompt(localSecretPlotPrompt)
              ? { secretPlotPromptTemplate: localSecretPlotPrompt }
              : {}),
          }
        : {}),
      ...(localImagePositivePrompt.trim() ? { imagePositivePrompt: localImagePositivePrompt.trim() } : {}),
      ...(localImageNegativePrompt.trim() ? { imageNegativePrompt: localImageNegativePrompt.trim() } : {}),
    });
    downloadZipFile(
      createAgentFolderPackageFiles([
        {
          type: agentType,
          name: localName,
          description: liveBuiltIn ? liveBuiltIn.description : localDescription,
          phase: savedPhase,
          enabled: true,
          connectionId: null,
          imagePath: null,
          promptTemplate: localPrompt,
          settings,
          ...(isEditingCustomAgent ? { resultType: localResultType } : {}),
        },
      ]),
      createAgentFolderPackageFilename(localName || agentType, "agent"),
    );
    toast.success(
      localizeUi("ui.agents.agenteditor.exportedValue1", {
        value1: localName || localizeUi("ui.agents.agentcatalogview.agent"),
      }),
    );
  };

  const handleResetPrompt = useCallback(() => {
    setLocalPrompt("");
    markDirty();
  }, [markDirty]);

  const handleLoadDefault = useCallback(() => {
    setLocalPrompt(defaultPrompt);
    markDirty();
  }, [defaultPrompt, markDirty]);

  const [activeSection, setActiveSection] = useState<AgentSectionId>("basics");
  const agentFound = !!agentDetailId && (!!builtIn || !!dbConfig || agentDetailId === "__new__");
  const { contentRef, scrollToSection, scrollToElement } = useEditorSections(
    agentDetailId,
    agentFound,
    "basics",
    activeSection,
    setActiveSection,
  );
  // The header shrinks to the plain editor header once the page scrolls, and the banner comes back at the top.
  useEffect(() => {
    const root = contentRef.current;
    if (!root || !agentFound) return;
    const onScroll = () => {
      // Two thresholds so the header height change cannot toggle it back at once.
      // Collapse only if the body still overflows past the expand threshold once the header shrinks to 72px.
      const shrink = Math.max(0, (headerRef.current?.offsetHeight ?? 72) - 72);
      if (root.scrollTop > 48 && root.scrollHeight - root.clientHeight - shrink > 8) setHeaderCompact(true);
      else if (root.scrollTop < 4) setHeaderCompact(false);
    };
    root.addEventListener("scroll", onScroll, { passive: true });
    return () => root.removeEventListener("scroll", onScroll);
  }, [contentRef, agentFound]);
  const descriptionLabelId = useId();
  const growingOrderDescriptionId = useId();
  const agentRecordId = dbConfig?.id ?? null;
  // Prof. Mari and the agent's own fields (`agent.update`), as in the Preset editor. A built-in agent
  // without a saved config has no record for her to change.
  useMariEditorFields(contentRef, agentRecordId, !!dbConfig, scrollToElement);
  useMariCompanionEditor(contentRef, !!dbConfig);
  const mariFieldText = (fieldId: string): string =>
    ({ name: localName, description: localDescription, promptTemplate: localPrompt })[fieldId] ?? "";
  const editMariField = (fieldId: string, text: string) => {
    const set = { name: setLocalName, description: setLocalDescription, promptTemplate: setLocalPrompt }[fieldId];
    if (!set || (builtIn && fieldId === "description")) return;
    set(text);
    markDirty();
  };
  // Fields the user took over with Edit get the user's text back after her change lands, unsaved.
  const takenOverRef = useRef<{ agentId: string; reverts: number; values: Record<string, string> } | null>(null);
  const [restoreTick, setRestoreTick] = useState(0);
  useEffect(() => {
    takenOverRef.current = null;
    pendingTakenRef.current = null;
  }, [agentRecordId]);
  const mariReview = useMariFieldReview({
    entityId: agentRecordId,
    readOnlyFields: builtIn ? BUILT_IN_READ_ONLY_MARI_FIELDS : undefined,
    current: mariFieldText,
    touched: (fieldId) => {
      if (!dirty || !dbConfig) return false;
      const saved: Record<string, unknown> = {
        name: dbConfig.name,
        description: builtIn ? builtIn.description : dbConfig.description,
        promptTemplate: dbConfig.promptTemplate || "",
      };
      return mariFieldText(fieldId) !== saved[fieldId];
    },
    edit: editMariField,
    beforeKeep: async (takenOver) => {
      takenOverRef.current =
        agentRecordId && takenOver && takenOver.length > 0
          ? {
              agentId: agentRecordId,
              // A Revert from here on drops the captured text, even one made before Mari's reply arrives.
              reverts: revertCountRef.current,
              values: Object.fromEntries(takenOver.map((id) => [id, mariFieldText(id)])),
            }
          : null;
      if (!dirtyRef.current) return "clean";
      // The same save as the header's, so a failure shows its banner. `undefined` means one already ran or nothing
      // was dirty: it is safe to go on only when nothing is left unsaved.
      const saved = await saveState.requestSave();
      if (saved ?? !dirtyRef.current) return "saved";
      takenOverRef.current = null;
      return "failed";
    },
    keepDropped: () => {
      takenOverRef.current = null;
    },
  });
  const handledKeptRef = useRef(mariReview.review?.mode === "kept" ? mariReview.review.key : null);
  const reviewModeRef = useRef(mariReview.review?.mode);
  const restoreTakenOver = useEffectEvent(async () => {
    const taken = takenOverRef.current;
    takenOverRef.current = null;
    if (!taken || taken.agentId !== agentRecordId || revertCountRef.current !== taken.reverts) return;
    const type = dbConfig?.type;
    await refetchAgentConfigs();
    // The user may have closed the editor, opened another agent or reverted meanwhile.
    const openId = useUIStore.getState().agentDetailId;
    if (!openId || (openId !== taken.agentId && openId !== type) || revertCountRef.current !== taken.reverts) return;
    // A changed record re-runs the load effect, which resets the form: the effect below puts the
    // user's text back after it, in the render that holds the fresh record.
    pendingTakenRef.current = taken.values;
    setRestoreTick((tick) => tick + 1);
  });
  const applyPendingTaken = useEffectEvent(() => {
    const values = pendingTakenRef.current;
    pendingTakenRef.current = null;
    for (const [fieldId, text] of Object.entries(values ?? {})) editMariField(fieldId, text);
  });
  // Declared after the load effect, so for the same record change it runs after the form reset.
  useEffect(() => {
    applyPendingTaken();
  }, [dbConfig, restoreTick]);
  useEffect(() => {
    const review = mariReview.review;
    const wasBusy = reviewModeRef.current === "busy";
    reviewModeRef.current = review?.mode;
    const mine = (field: { entityId: string }) => field.entityId === agentRecordId;
    // Her apply failed and the change waits again: the text captured for that Keep is stale.
    if (wasBusy && review?.mode === "waiting" && review.fields.some(mine)) takenOverRef.current = null;
    if (review?.mode !== "kept" || handledKeptRef.current === review.key) return;
    handledKeptRef.current = review.key;
    if (review.fields.some(mine)) void restoreTakenOver();
  }, [mariReview.review, agentRecordId]);

  const handleMusicProviderChange = useCallback(
    (provider: MusicProvider) => {
      setLocalMusicProvider(provider);
      musicChangeRef.current += 1;
      const { musicPlayerSource: source, musicPlayerEnabled: enabled } = useUIStore.getState();
      musicPlayerBeforeEditRef.current ??= { source, enabled };
      setMusicPlayerSource(provider);
      if (provider === "spotify" && localEnabledTools.length === 0) {
        setLocalEnabledTools(DEFAULT_AGENT_TOOLS.spotify ?? []);
      } else if (provider !== "spotify" && localEnabledTools.length > 0) {
        setLocalEnabledTools([]);
      }
      markDirty();
    },
    [localEnabledTools.length, setMusicPlayerSource, markDirty],
  );

  const handleOpenCustomMusicFolder = async () => {
    const subfolder = normalizeCustomMusicFolderInput(localCustomMusicFolder);
    try {
      await openGameAssetsFolder.mutateAsync(subfolder);
      toast.success(localizeUi("ui.agents.agenteditor.openedGameAssetsValue1", { value1: subfolder }));
    } catch (error) {
      if (error instanceof HostDeviceFileManagerError) return;
      toast.error(
        getPrivilegedActionErrorMessage(error, localizeUi("ui.agents.agenteditor.couldNotOpenTheCustomMusicFolder")),
      );
    }
  };

  const handleSelectCustomMusicFolder = useCallback(async () => {
    const sameDraft = snapshotDraft();
    try {
      const data = await api.post<{ success: boolean; path: string }>("/game-assets/pick-local-music-folder");
      if (data.success !== true || !data.path) throw new Error("No folder selected.");
      if (!sameDraft()) return;
      setLocalCustomMusicExternalFolder(data.path);
      setLocalCustomMusicSource("folder");
      markDirty();
      toast.success(localizeUi("ui.agents.agenteditor.selectedCustomMusicFolder"));
    } catch (error) {
      toastError(error, localizeUi("ui.agents.agenteditor.couldNotSelectACustomMusicFolder"));
    }
  }, [localizeUi, markDirty, snapshotDraft]);

  const toggleCustomCapability = useCallback(
    (capability: CustomAgentCapability) => {
      setLocalCustomCapabilities((current) => {
        const next = { ...current, [capability]: current[capability] !== true };
        if (next[capability] !== true) {
          const currentResultAllowed = resultTypeAllowedByCapabilities(localResultType, next);
          if (!currentResultAllowed) {
            setLocalResultType("context_injection");
          }
          if (capability === "edit_lorebooks") {
            setLocalLorebookWriteEnabled(false);
          }
          if (capability === "access_vectors") {
            setLocalContextSources((sources) => ({ ...sources, recalledMemories: false }));
          }
        }
        return customCapabilityMapFromLocal(next);
      });
      markDirty();
    },
    [localResultType, markDirty],
  );

  const handleAddPromptTemplate = useCallback(() => {
    const option = createBlankPromptOption(localPromptTemplates);
    setLocalPromptTemplates((options) => [...options, option]);
    if (isStoryboardAgent) {
      setLocalStoryboardSettings((settings) => ({
        ...settings,
        illustrationPlannerTemplateIds: [...settings.illustrationPlannerTemplateIds, option.id],
      }));
    }
    markDirty();
  }, [isStoryboardAgent, localPromptTemplates, markDirty]);

  const handleUpdatePromptTemplate = useCallback(
    (id: string, patch: Partial<Pick<AgentPromptTemplateOption, "name" | "promptTemplate" | "description">>) => {
      setLocalPromptTemplates((options) =>
        options.map((option) => (option.id === id ? { ...option, ...patch } : option)),
      );
      markDirty();
    },
    [markDirty],
  );

  const handleRemovePromptTemplate = useCallback(
    (id: string) => {
      setLocalPromptTemplates((options) => options.filter((option) => option.id !== id));
      if (isStoryboardAgent) {
        setLocalStoryboardSettings((settings) => ({
          ...settings,
          illustrationPlannerTemplateIds: settings.illustrationPlannerTemplateIds.filter((entry) => entry !== id),
          animationPlannerTemplateIds: settings.animationPlannerTemplateIds.filter((entry) => entry !== id),
          illustrationPlannerTemplateId:
            settings.illustrationPlannerTemplateId === id ? null : settings.illustrationPlannerTemplateId,
          animationPlannerTemplateId:
            settings.animationPlannerTemplateId === id ? null : settings.animationPlannerTemplateId,
        }));
      }
      markDirty();
    },
    [isStoryboardAgent, markDirty],
  );

  const currentAgentType = dbConfig?.type ?? builtIn?.id ?? agentDetailId ?? "";
  // The Engine draws the avatar agents and the agent pipeline never runs them, so the pipeline's
  // settings (phase, context, budget, prompt, tools, prompt section, batching) do nothing for them.
  const isAvatarAgent = isAvatarAgentId(currentAgentType);
  const storyboardDefaultSettings = normalizeStoryboardAgentSettings(getDefaultBuiltInAgentSettings("storyboard"));
  const defaultPromptTemplateById = useMemo(() => {
    const defaultSettings = getDefaultBuiltInAgentSettings(currentAgentType);
    return new Map(
      normalizeAgentPromptTemplateOptions(defaultSettings.promptTemplates).map((option) => [option.id, option]),
    );
  }, [currentAgentType]);
  const handleResetPromptTemplate = useCallback(
    (id: string) => {
      const defaultOption = defaultPromptTemplateById.get(id);
      if (!defaultOption) return;
      setLocalPromptTemplates((options) =>
        options.map((option) =>
          option.id === id ? { ...option, promptTemplate: defaultOption.promptTemplate } : option,
        ),
      );
      markDirty();
    },
    [defaultPromptTemplateById, markDirty],
  );
  const normalizedLocalPhase = normalizeAgentPhaseForType(currentAgentType, localPhase);
  const phaseMeta = PHASE_META[normalizedLocalPhase];
  const effectivePhase = resolveCustomAgentPhase(
    normalizedLocalPhase,
    localResultType,
    isCustomAgent || isNewCustomAgent,
  );
  const showTurnDataAccess = (isCustomAgent || isNewCustomAgent) && effectivePhase === "post_processing";
  const canConfigureLorebookReadBehind = customLorebookReadBehindEnabled(
    effectivePhase,
    localLorebookWriteEnabled && localCustomCapabilities.edit_lorebooks === true,
    localResultType,
    localCustomCapabilities,
  );
  const canConfigureLorebookTarget =
    localCustomCapabilities.edit_lorebooks === true && (localLorebookWriteEnabled || canConfigureLorebookReadBehind);
  const visibleBuiltInTools = useMemo(
    () =>
      BUILT_IN_TOOLS.filter(
        (tool) =>
          tool.name !== LOREBOOK_WRITE_TOOL_NAME &&
          (tool.name !== MESSAGE_EDIT_TOOL_NAME || localCustomCapabilities.edit_messages === true),
      ),
    [localCustomCapabilities.edit_messages],
  );
  const selectableCustomTools = useMemo(
    () =>
      (customToolsRaw as CustomToolRow[] | undefined)?.filter((tool) =>
        isCustomToolSelectable(tool, customToolCapabilities),
      ) ?? [],
    [customToolsRaw, customToolCapabilities],
  );
  const visibleToolNames = useMemo(
    () => new Set([...visibleBuiltInTools.map((tool) => tool.name), ...selectableCustomTools.map((tool) => tool.name)]),
    [selectableCustomTools, visibleBuiltInTools],
  );
  const selectedVisibleToolCount = localEnabledTools.filter((toolName) => visibleToolNames.has(toolName)).length;
  const availableVisibleToolCount = visibleToolNames.size;
  const customResultExample =
    localResultType === "context_injection" && localOutputOptions.jsonContextOutput
      ? {
          format: "json" as const,
          value: JSON.stringify(
            { text: "Content for the main prompt", "agent-context": "Private context for my next run" },
            null,
            2,
          ),
        }
      : CUSTOM_AGENT_RESULT_EXAMPLES[localResultType];
  const customPromptPlaceholder = `${localizeUi(
    customResultExample.format === "json"
      ? "ui.agents.agenteditor.writePromptForJsonResultExample"
      : "ui.agents.agenteditor.writePromptForTextResultExample",
  )}\n\n${customResultExample.value}`;
  const hasCustomPortraitRewritePrompt = isCustomTrackerPortraitRewritePrompt(localPortraitRewritePrompt);
  const isEditingPortraitRewritePrompt = editingPortraitRewritePrompt || hasCustomPortraitRewritePrompt;
  const showPortraitRewritePromptEditor = shouldShowTrackerPortraitRewriteEditor({
    enabled: localRewritePortraitPrompts,
    editing: editingPortraitRewritePrompt,
    prompt: localPortraitRewritePrompt,
  });

  // Loading / not found
  if (!agentDetailId || (!builtIn && !dbConfig && agentDetailId !== "__new__")) {
    return (
      <div className="mari-editor-shell flex flex-1 items-center justify-center">
        <p className="mari-editor-empty px-4 py-3 text-sm">{localizeUi("ui.agents.agenteditor.agentNotFound")}</p>
      </div>
    );
  }

  const handleDelete = async () => {
    if (!dbConfig) return;
    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.agents.agenteditor.deleteAgent_09b378f"),
        message: localizeUi("dialog.delete.namedPermanent", {
          name: dbConfig.name,
        }),
        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
        tone: "destructive",
      }))
    ) {
      return;
    }
    await deleteAgent.mutateAsync(dbConfig.id);
    closeAgentDetail();
  };

  const promptTemplateHelp = (
    <p className="min-w-0 flex-1 text-[0.625rem] text-[var(--muted-foreground)]">
      {builtIn
        ? localizeUi("ui.agents.agenteditor.leaveEmptyToUseTheBuiltInDefaultPrompt")
        : localResultType === "text_rewrite"
          ? localizeUi("ui.agents.agenteditor.writeTheFullSystemPromptForThisCustomEditor")
          : localizeUi("ui.agents.agenteditor.writeTheFullSystemPromptForThisCustomAgent")}
    </p>
  );

  // A section shows when the agent shows at least one of its fields; the rail lists the same ones.
  const isCharacterTrackerAgent = agentDetailId === "character-tracker" || dbConfig?.type === "character-tracker";
  const isCustomOrNewAgent = isCustomAgent || isNewCustomAgent;
  const shown: Record<AgentSectionId, boolean> = {
    basics: true,
    avatars: isAvatarAgent,
    timing:
      !isAvatarAgent ||
      (isCustomOrNewAgent && !!customRunIntervalMeta) ||
      isEchoChamberAgent ||
      isLorebookKeeperAgent ||
      isCardEvolutionAuditorAgent ||
      isIllustratorAgent,
    keywords: activationGateAvailable,
    context: !isAvatarAgent,
    "turn-data": showTurnDataAccess,
    fields: isCharacterTrackerAgent || isWardrobePersonaAgent,
    knowledge:
      isKnowledgeRetrievalAgent || isKnowledgeRouterAgent || (isCustomOrNewAgent && localTriggerLorebooksForAgentCalls),
    result: isCustomOrNewAgent,
    "lorebook-writer": isCustomOrNewAgent,
    "prompt-section": !isAvatarAgent,
    prompt: !isStoryboardAgent && !isAvatarAgent,
    tools: !isAvatarAgent,
    "secret-plot": isDirectorAgent,
    connection: currentAgentType !== AVATAR_3D_AGENT_ID,
    "image-connection": supportsImagePromptSettings,
    budget: !isStoryboardAgent && !isAvatarAgent,
    package:
      isProseGuardianAgent ||
      isContinuityAgent ||
      isHtmlAgent ||
      isMusicAgent ||
      showsYoutubeSettings ||
      isStoryboardAgent ||
      isWardrobeAgent ||
      isCharacterTrackerAgent,
    widgets: isCustomOrNewAgent,
  };
  const visibleSections = AGENT_SECTIONS.filter((section) => shown[section.id]);

  return (
    <div className="mari-editor-shell mari-editor-legacy-bridge flex flex-1 flex-col overflow-hidden">
      <EditorShell
        sections={visibleSections}
        activeSection={activeSection}
        onSectionChange={scrollToSection}
        contentRef={contentRef}
        contentInnerClassName="mari-editor-content-inner--wide w-full min-w-0 max-w-full space-y-6 overflow-x-hidden"
        banner={
          <>
            <EditorSaveFailedBanner state={saveState} message={saveError} />

            {/* Unsaved warning */}
            {showUnsavedWarning && (
              <div className="flex items-center justify-between bg-amber-500/10 px-4 py-2 text-xs text-amber-400">
                <span>{localizeUi("ui.agents.agenteditor.youHaveUnsavedChanges")}</span>
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowUnsavedWarning(false)}
                    className="rounded-lg px-3 py-1 hover:bg-[var(--accent)]"
                  >
                    {localizeUi("ui.agents.agenteditor.keepEditing")}
                  </button>
                  <button
                    onClick={() => closeAgentDetail()}
                    className="rounded-lg px-3 py-1 text-[var(--destructive)] hover:bg-[var(--destructive)]/15"
                  >
                    {localizeUi("ui.agents.agenteditor.discard")}
                  </button>
                  <button
                    onClick={async () => {
                      if ((await saveState.requestSave()) === true) closeAgentDetail();
                    }}
                    className="rounded-lg bg-[var(--marinara-app-accent-static)]/20 px-3 py-1 text-[var(--marinara-app-accent-static)] hover:bg-[var(--marinara-app-accent-static)]/30"
                  >
                    {localizeUi("ui.agents.agenteditor.saveClose")}
                  </button>
                </div>
              </div>
            )}

            {/* Both-knowledge-agents-configured warning. Both can run in parallel
                without crashing, but they do overlapping work and bloat the prompt
                with two injection blocks. The warning surfaces this so users either
                choose one or knowingly accept the cost. */}
            {bothKnowledgeAgentsConfigured && (
              <div className="flex items-center gap-2 bg-amber-500/10 px-4 py-2 text-xs text-amber-400">
                <AlertCircle size="0.8125rem" />
                <span className="flex-1">
                  {isKnowledgeRouterAgent
                    ? localizeUi("ui.agents.agenteditor.knowledgeRetrieval")
                    : localizeUi("ui.agents.agenteditor.knowledgeRouter")}{" "}
                  {localizeUi("ui.agents.agenteditor.isAlsoConfiguredBothAgentsCanRunInParallel")}
                </span>
              </div>
            )}
          </>
        }
        header={
          /* Downloaded agents: the store banner is the header, with Back and actions on top and logo and name below. */
          <AgentDetailHeader
            headerRef={headerRef}
            storeEntry={storeEntry}
            compact={compact}
            onBack={handleClose}
            title={
              <input
                data-mari-field="name"
                value={localName}
                onChange={(e) => {
                  setLocalName(e.target.value);
                  markDirty();
                }}
                onFocus={reportField("name", localizeUi("ui.agents.agenteditor.nameField"))}
                className="mari-editor-title-input min-w-0 placeholder:text-[var(--marinara-editor-muted)]"
                placeholder={localizeUi("ui.agents.agenteditor.agentName")}
              />
            }
            actions={
              <>
                <EditorSaveStatus status={saveState.status} />
                {/* On a phone the scrolled-down row has no room for Revert beside the name; it stays at the top. */}
                <span className={compact ? "contents @max-3xl:hidden" : "contents"}>
                  <EditorRevertButton state={saveState} />
                </span>
                <EditorSaveButton
                  label={localizeUi("ui.noodle.noodlehome.save")}
                  onClick={() => void saveState.requestSave()}
                  disabled={!saveState.canSave}
                />
                {packageId && (
                  <button
                    type="button"
                    onClick={() =>
                      openModal("docs-viewer", {
                        packageId,
                        packageName: storeEntry?.manifest.name ?? builtIn?.name ?? (localName.trim() || packageId),
                      })
                    }
                    className="mari-editor-action inline-flex"
                    title={localizeUi("ui.agents.agentcatalogview.readHowThisAgentWorks")}
                    aria-label={localizeUi("ui.agents.agentcatalogview.readHowThisAgentWorks")}
                  >
                    <BookOpen size="0.9375rem" aria-hidden="true" />
                  </button>
                )}
                <button
                  onClick={handleExportAgent}
                  className="mari-editor-action inline-flex"
                  title={localizeUi("ui.agents.agenteditor.exportAgent")}
                  aria-label={localizeUi("ui.agents.agenteditor.exportAgent")}
                >
                  <Upload size="0.9375rem" />
                </button>
                {isCustomAgent && dbConfig && (
                  <button
                    onClick={handleDelete}
                    className="mari-editor-action inline-flex"
                    title={localizeUi("ui.agents.agenteditor.deleteAgent")}
                    aria-label={localizeUi("ui.agents.agenteditor.deleteAgent")}
                  >
                    <Trash2 size="0.9375rem" />
                  </button>
                )}
              </>
            }
          />
        }
      >
        {shown["basics"] && (
          <EditorSection id="basics">
            {isNewCustomAgent && showCustomAgentNotice && (
              <div
                role="note"
                className="flex items-start gap-2 rounded-xl bg-[var(--marinara-app-accent-static)]/10 p-3 text-xs leading-relaxed text-[color-mix(in_oklab,var(--marinara-app-accent-static)_65%,var(--foreground))] ring-1 ring-[var(--marinara-app-accent-static)]/30"
              >
                <Info size="1rem" className="mt-0.5 shrink-0" aria-hidden="true" />
                <p className="min-w-0 flex-1">{localizeUi("ui.agents.agenteditor.customAgentLimitations")}</p>
                <button
                  type="button"
                  onClick={() => setShowCustomAgentNotice(false)}
                  className="mari-editor-action shrink-0"
                  aria-label={localizeUi("ui.agents.agenteditor.dismissCustomAgentInformation")}
                >
                  <X size="0.875rem" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Description */}
            <FieldGroup
              label={localizeUi("chat.settings.inlineEditor.fields.description")}
              icon={<Info size="0.875rem" className="text-[var(--primary)]" />}
              help={localizeUi("ui.agents.agenteditor.aShortSummaryOfWhatThisAgentDoesPlus")}
            >
              <div className="grid gap-3 @min-[40rem]:grid-cols-[1fr_14rem]">
                {builtIn ? (
                  <>
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <span className="text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
                        {localizeUi("chat.settings.inlineEditor.fields.description")}
                      </span>
                      <p className="rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm text-[var(--muted-foreground)] ring-1 ring-[var(--border)] leading-relaxed">
                        {liveBuiltIn?.description}
                      </p>
                    </div>
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <span className="text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
                        {localizeUi("ui.agents.agenteditor.author")}
                      </span>
                      <p className="rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                        {liveBuiltIn?.author ?? DEFAULT_AGENT_AUTHOR}
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex min-w-0 flex-col gap-1.5" data-mari-field="description">
                      <span
                        id={descriptionLabelId}
                        className="text-[0.6875rem] font-medium text-[var(--muted-foreground)]"
                      >
                        {localizeUi("chat.settings.inlineEditor.fields.description")}
                      </span>
                      <MariFieldReviewProvider value={mariReview.value}>
                        <MariFieldReview field="description">
                          <input
                            value={localDescription}
                            aria-labelledby={descriptionLabelId}
                            onChange={(e) => {
                              setLocalDescription(e.target.value);
                              markDirty();
                            }}
                            onFocus={reportField(
                              "description",
                              localizeUi("chat.settings.inlineEditor.fields.description"),
                            )}
                            className="w-full rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                            placeholder={localizeUi("ui.agents.agenteditor.whatDoesThisAgentDo")}
                          />
                        </MariFieldReview>
                      </MariFieldReviewProvider>
                    </div>
                    <label className="flex min-w-0 flex-col gap-1.5">
                      <span className="text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
                        {localizeUi("ui.agents.agenteditor.author")}
                      </span>
                      <input
                        value={localAuthor}
                        onChange={(e) => {
                          setLocalAuthor(e.target.value);
                          markDirty();
                        }}
                        className="w-full rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                        placeholder={localizeUi("ui.agents.agenteditor.yourName")}
                      />
                    </label>
                  </>
                )}
              </div>
            </FieldGroup>
          </EditorSection>
        )}

        {shown["avatars"] && (
          <EditorSection id="avatars">
            {/* 2D and 3D Avatars: the avatar setup */}
            {isAvatarAgent && (
              <FieldGroup
                label={localizeUi("avatars.setup.title")}
                icon={<UserRound size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("avatars.setup.help")}
                collapsible
                expanded={avatarSetupOpen}
                onExpandedChange={setAvatarSetupOpen}
              >
                <Suspense fallback={<Spinner size="md" className="text-[var(--muted-foreground)]" />}>
                  <AvatarAgentSetup agentId={currentAgentType} />
                </Suspense>
              </FieldGroup>
            )}
          </EditorSection>
        )}

        {shown["timing"] && (
          <EditorSection id="timing">
            {/* Agent Pipeline Phase */}
            {!isAvatarAgent && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.pipelinePhase")}
                icon={<Zap size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.whenThisAgentRunsDuringGenerationPreGenerationRuns")}
              >
                <div className="grid grid-cols-1 gap-2 @min-[40rem]:grid-cols-3">
                  {(Object.entries(PHASE_META) as [AgentPhase, typeof phaseMeta][]).map(([phase, meta]) => {
                    const isActive = normalizedLocalPhase === phase;
                    const Icon = meta.icon;
                    return (
                      <button
                        key={phase}
                        onClick={() => {
                          setLocalPhase(normalizeAgentPhaseForType(currentAgentType, phase));
                          markDirty();
                        }}
                        className={cn(
                          "flex flex-col items-center gap-1.5 rounded-xl p-3 text-xs ring-1 transition-all",
                          isActive
                            ? "bg-[var(--primary)]/10 ring-[var(--primary)] " + meta.color
                            : "ring-[var(--border)] text-[var(--muted-foreground)] hover:bg-[var(--accent)]",
                        )}
                      >
                        <Icon size="1rem" />
                        <span className="font-medium">{meta.label}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[0.625rem] text-[var(--muted-foreground)]">{phaseMeta.description}</p>
              </FieldGroup>
            )}

            {/* Triggers After (Chat Summary agent) */}
            {(isCustomAgent || isNewCustomAgent) && customRunIntervalMeta && (
              <FieldGroup
                label={customRunIntervalMeta.label}
                icon={<Clock size="0.875rem" className="text-[var(--primary)]" />}
                help={customRunIntervalMeta.help}
              >
                <div className="flex items-center gap-3">
                  <div className="relative w-28">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={
                        customCadenceInputFocused ? String(localRunInterval) : getCadenceInputValue(localRunInterval)
                      }
                      onFocus={(e) => {
                        setCustomCadenceInputFocused(true);
                        e.target.select();
                      }}
                      onBlur={() => setCustomCadenceInputFocused(false)}
                      onKeyDown={(e) => {
                        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                        e.preventDefault();
                        const delta = e.key === "ArrowUp" ? 1 : -1;
                        setLocalRunInterval(
                          stepCadenceValue(
                            localRunInterval,
                            delta,
                            customRunIntervalMeta.max,
                            customRunIntervalMeta.min,
                          ),
                        );
                        markDirty();
                      }}
                      onChange={(e) => {
                        setLocalRunInterval(
                          parseOptionalCadenceInputValue(
                            e.target.value,
                            customRunIntervalMeta.max,
                            customRunIntervalMeta.min,
                          ),
                        );
                        markDirty();
                      }}
                      className="w-full rounded-xl bg-[var(--secondary)] px-3 py-2.5 pr-8 text-sm tabular-nums ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                    />
                    <div className="absolute right-1 top-1/2 flex -translate-y-1/2 flex-col overflow-hidden rounded-md">
                      <button
                        type="button"
                        aria-label={localizeUi("ui.agents.agenteditor.increaseTriggerCadence")}
                        onClick={() => {
                          setLocalRunInterval(
                            stepCadenceValue(localRunInterval, 1, customRunIntervalMeta.max, customRunIntervalMeta.min),
                          );
                          markDirty();
                        }}
                        className="flex h-4 w-5 items-center justify-center text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                      >
                        <ChevronUp size="0.6875rem" />
                      </button>
                      <button
                        type="button"
                        aria-label={localizeUi("ui.agents.agenteditor.decreaseTriggerCadence")}
                        onClick={() => {
                          setLocalRunInterval(
                            stepCadenceValue(
                              localRunInterval,
                              -1,
                              customRunIntervalMeta.max,
                              customRunIntervalMeta.min,
                            ),
                          );
                          markDirty();
                        }}
                        className="flex h-4 w-5 items-center justify-center text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                      >
                        <ChevronDown size="0.6875rem" />
                      </button>
                    </div>
                  </div>
                  <span className="text-[0.6875rem] text-[var(--muted-foreground)]">{customRunIntervalMeta.unit}</span>
                </div>
              </FieldGroup>
            )}

            {isEchoChamberAgent && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.messageDelay")}
                icon={<Clock size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.howLongEchoChamberWaitsBetweenMessages")}
              >
                <div className="flex items-center gap-3">
                  <DraftNumberInput
                    ariaLabel={localizeUi("ui.agents.agenteditor.messageDelay")}
                    min={MIN_ECHO_CHAMBER_MESSAGE_DELAY_SECONDS}
                    max={MAX_ECHO_CHAMBER_MESSAGE_DELAY_SECONDS}
                    value={localEchoMessageDelaySeconds}
                    allowEmpty
                    commitOnValidChange
                    onCommit={(next) => {
                      setLocalEchoMessageDelaySeconds(next ?? DEFAULT_ECHO_CHAMBER_MESSAGE_DELAY_SECONDS);
                      markDirty();
                    }}
                    className="w-28 rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm tabular-nums ring-1 ring-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                  />
                  <span className="text-[0.6875rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.agents.agenteditor.seconds")}
                  </span>
                </div>
                <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.agents.agenteditor.echoChamberMessagesAppearOneAtATime")}
                </p>
              </FieldGroup>
            )}

            {/* Run Interval (Lorebook Keeper) */}
            {isLorebookKeeperAgent && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.runInterval")}
                icon={<Clock size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.howManyAssistantMessagesBetweenEachLorebookKeeperRun")}
              >
                <div className="flex items-center gap-3">
                  <DraftNumberInput
                    min={1}
                    max={100}
                    value={localRunInterval === "" ? null : localRunInterval}
                    allowEmpty
                    commitOnValidChange
                    onCommit={(next) => {
                      setLocalRunInterval(next === null ? "" : next);
                      markDirty();
                    }}
                    placeholder="8"
                    className="w-28 rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm tabular-nums ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                  />
                  <span className="text-[0.6875rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.agents.agenteditor.messages")}
                  </span>
                </div>
                <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.agents.agenteditor.theChatRoleplayKeeperRunsOnceEveryNAssistant")}
                </p>
              </FieldGroup>
            )}

            {/* Run Interval (Card Evolution Auditor) */}
            {isCardEvolutionAuditorAgent && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.runInterval")}
                icon={<FileText size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.howManyAssistantMessagesBetweenCardEvolutionAuditorChecks")}
              >
                <div className="flex items-center gap-3">
                  <DraftNumberInput
                    min={1}
                    max={100}
                    value={localRunInterval === "" ? null : localRunInterval}
                    allowEmpty
                    commitOnValidChange
                    onCommit={(next) => {
                      setLocalRunInterval(next === null ? "" : next);
                      markDirty();
                    }}
                    placeholder="8"
                    className="w-28 rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm tabular-nums ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                  />
                  <span className="text-[0.6875rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.agents.agenteditor.messages")}
                  </span>
                </div>
                <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.agents.agenteditor.theAuditorProposesCharacterCardChangesForManualApproval")}
                </p>
              </FieldGroup>
            )}

            {/* Run Interval (Illustrator) */}
            {isIllustratorAgent && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.imageRunInterval")}
                icon={<Clock size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi(
                  "ui.agents.agenteditor.howManyAssistantMessagesBetweenAllowedIllustratorImageGenerations",
                )}
              >
                <div className="flex items-center gap-3">
                  <DraftNumberInput
                    min={0}
                    max={100}
                    value={localRunInterval === "" ? null : localRunInterval}
                    ariaLabel={localizeUi("ui.agents.agenteditor.imageRunInterval")}
                    allowEmpty
                    commitOnValidChange
                    onCommit={(next) => {
                      setLocalRunInterval(next === null ? "" : next);
                      markDirty();
                    }}
                    placeholder="5"
                    className="w-28 rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm tabular-nums ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                  />
                  <span className="text-[0.6875rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.agents.agenteditor.messages")}
                  </span>
                </div>
                <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("agents.illustrator.runIntervalChatDefaultHelp")}
                </p>
                <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.agents.agenteditor.theIllustratorCanOnlyCreateANewImageOnce")}
                </p>
                <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("agents.illustrator.manualOnlyIntervalHelp")}
                </p>
              </FieldGroup>
            )}

            {isIllustratorAgent && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.videoRunInterval")}
                icon={<Clock size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("agents.illustrator.videoRunIntervalHelp")}
              >
                <div className="flex items-center gap-3">
                  <DraftNumberInput
                    min={0}
                    max={MAX_ILLUSTRATOR_RUN_INTERVAL}
                    value={localVideoRunInterval === "" ? null : localVideoRunInterval}
                    ariaLabel={localizeUi("ui.agents.agenteditor.videoRunInterval")}
                    allowEmpty
                    commitOnValidChange
                    onCommit={(next) => {
                      setLocalVideoRunInterval(next === null ? "" : next);
                      markDirty();
                    }}
                    placeholder="5"
                    className="w-28 rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm tabular-nums ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                  />
                  <span className="text-[0.6875rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.agents.agenteditor.messages")}
                  </span>
                </div>
              </FieldGroup>
            )}
          </EditorSection>
        )}

        {shown["keywords"] && (
          <EditorSection id="keywords">
            {activationGateAvailable && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.activationKeywords")}
                icon={<Activity size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.whenKeywordsAreSetThisCustomAgentIsSkipped")}
              >
                <div className="grid gap-3 @min-[40rem]:grid-cols-[1fr_auto]">
                  <div>
                    <label className="mb-1 block text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
                      {localizeUi("ui.agents.agenteditor.keywords")}
                    </label>
                    <textarea
                      value={localActivationKeywordsText}
                      onChange={(e) => {
                        setLocalActivationKeywordsText(e.target.value);
                        markDirty();
                      }}
                      placeholder={localizeUi("ui.agents.agenteditor.tavernSecretDoorMoonlitRitual")}
                      rows={4}
                      className="w-full resize-y rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
                      {localizeUi("ui.agents.agenteditor.scanDepth")}
                    </label>
                    <div className="flex items-center gap-3">
                      <DraftNumberInput
                        min={1}
                        max={MAX_CUSTOM_AGENT_ACTIVATION_SCAN_DEPTH}
                        value={localActivationScanDepth === "" ? null : localActivationScanDepth}
                        allowEmpty
                        commitOnValidChange
                        onCommit={(next) => {
                          setLocalActivationScanDepth(next === null ? "" : next);
                          markDirty();
                        }}
                        placeholder={String(DEFAULT_CUSTOM_AGENT_ACTIVATION_SCAN_DEPTH)}
                        className="w-28 rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm tabular-nums ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                      />
                      <span className="text-[0.6875rem] text-[var(--muted-foreground)]">
                        {localizeUi("ui.agents.agenteditor.messages")}
                      </span>
                    </div>
                  </div>
                </div>
                <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.agents.agenteditor.leaveKeywordsEmptyToRunThisCustomAgentOn")}
                </p>
                <ActivationQuestionFields
                  question={localActivationQuestion}
                  threshold={localActivationThreshold}
                  recommendedThreshold={decisionCalibration.defaultThreshold}
                  maxSkip={localActivationMaxSkip}
                  pictures={localActivationPictures}
                  clips={localActivationClips}
                  mediaWithin={localActivationMediaWithin}
                  readsPictures={decisionReadsPictures}
                  // A local model slot is a decision model too, and it owns no
                  // connection row, so this asks the server which entry is selected
                  // rather than scanning the connections list for a flag.
                  enabled={hasDecisionModel}
                  onChange={(values) => {
                    if (values.question !== undefined) setLocalActivationQuestion(values.question);
                    if (values.threshold !== undefined) setLocalActivationThreshold(values.threshold);
                    if (values.maxSkip !== undefined) setLocalActivationMaxSkip(values.maxSkip);
                    if (values.pictures !== undefined) setLocalActivationPictures(values.pictures);
                    if (values.clips !== undefined) setLocalActivationClips(values.clips);
                    if (values.mediaWithin !== undefined) setLocalActivationMediaWithin(values.mediaWithin);
                    markDirty();
                  }}
                />
              </FieldGroup>
            )}
          </EditorSection>
        )}

        {shown["context"] && (
          <EditorSection id="context">
            {!isAvatarAgent && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.contextSources")}
                icon={<Layers size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.contextSourcesHelp")}
              >
                <div className="grid grid-cols-1 gap-2 @min-[40rem]:grid-cols-2">
                  {CUSTOM_AGENT_CONTEXT_SOURCE_META.map((source) => {
                    const allowed =
                      !source.requiredCapability || localCustomCapabilities[source.requiredCapability] === true;
                    // Built-in trackers keep their fixed section; Knowledge Retrieval and Music DJ build their prompts
                    // without the agent's sources, so a section pick would do nothing there.
                    if (
                      source.id === "trackerData" &&
                      !TRACKER_DATA_PICK_EXCLUDED_AGENT_TYPES.includes(builtIn?.id ?? "")
                    ) {
                      return (
                        <TrackerDataSourceRow
                          key={source.id}
                          label={localizeUi(source.label)}
                          description={localizeUi("ui.agents.agenteditor.contextSource.trackerData.pickDescription")}
                          enabled={localContextSources.trackerData}
                          sections={localTrackerDataSections}
                          onChange={(enabled, sections) => {
                            setLocalContextSources((current) => ({ ...current, trackerData: enabled }));
                            setLocalTrackerDataSections(sections);
                            markDirty();
                          }}
                        />
                      );
                    }
                    if (source.id === "characters" || source.id === "persona") {
                      const cardSource: AgentCardContextSource = source.id;
                      return (
                        <AgentSourceChoiceRow<AgentCardContextMode>
                          key={source.id}
                          label={localizeUi(source.label)}
                          description={localizeUi(source.description)}
                          value={getAgentCardContextMode(localContextSources, cardSource)}
                          options={[
                            { value: "off", label: localizeUi("ui.agents.agenteditor.cardSourceMode.off") },
                            { value: "full", label: localizeUi("ui.agents.agenteditor.cardSourceMode.full") },
                            {
                              value: "publicFace",
                              label: localizeUi("ui.agents.agenteditor.cardSourceMode.publicFace"),
                            },
                          ]}
                          onChange={(mode) => {
                            setLocalContextSources((current) => setAgentCardContextMode(current, cardSource, mode));
                            markDirty();
                          }}
                        />
                      );
                    }
                    if (source.id === "activatedLorebookEntries") {
                      return (
                        <AgentSourceChoiceRow<AgentLorebookContextMode>
                          key={source.id}
                          label={localizeUi(source.label)}
                          description={localizeUi(source.description)}
                          value={getAgentLorebookContextMode(localContextSources)}
                          options={[
                            { value: "off", label: localizeUi("ui.agents.agenteditor.lorebookSourceMode.off") },
                            {
                              value: "beforeChat",
                              label: localizeUi("ui.agents.agenteditor.lorebookSourceMode.beforeChat"),
                            },
                            {
                              value: "afterChat",
                              label: localizeUi("ui.agents.agenteditor.lorebookSourceMode.afterChat"),
                            },
                          ]}
                          onChange={(mode) => {
                            setLocalContextSources((current) => setAgentLorebookContextMode(current, mode));
                            markDirty();
                          }}
                        />
                      );
                    }
                    return (
                      <EditorSwitchRow
                        key={source.id}
                        label={localizeUi(source.label)}
                        description={localizeUi(source.description)}
                        checked={allowed && localContextSources[source.id]}
                        disabled={!allowed}
                        onChange={(checked) => {
                          setLocalContextSources((current) => ({ ...current, [source.id]: checked }));
                          markDirty();
                        }}
                      />
                    );
                  })}
                </div>
              </FieldGroup>
            )}
          </EditorSection>
        )}

        {shown["turn-data"] && (
          <EditorSection id="turn-data">
            {showTurnDataAccess && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.turnDataAccess")}
                icon={<Layers size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.optionalCurrentTurnDataForCustomPostProcessingAgents")}
              >
                <div className="grid grid-cols-1 gap-2 @min-[40rem]:grid-cols-2">
                  <EditorSwitchRow
                    label={localizeUi("ui.agents.agenteditor.preGenerationInjections")}
                    checked={localIncludePreGenInjections}
                    onChange={() => {
                      setLocalIncludePreGenInjections((value) => !value);
                      markDirty();
                    }}
                    description={localizeUi("ui.agents.agenteditor.currentTurnContextInjectedBeforeTheReply")}
                  />
                  <EditorSwitchRow
                    label={localizeUi("ui.agents.agenteditor.parallelAgentResults")}
                    checked={localIncludeParallelResults}
                    onChange={() => {
                      setLocalIncludeParallelResults((value) => !value);
                      markDirty();
                    }}
                    description={localizeUi("ui.agents.agenteditor.resultsFromAgentsThatRanAlongsideTheReply")}
                  />
                </div>
              </FieldGroup>
            )}
          </EditorSection>
        )}

        {shown["fields"] && (
          <EditorSection id="fields">
            {/* Character fields (Character Tracker only, #10266) */}
            {(agentDetailId === "character-tracker" || dbConfig?.type === "character-tracker") && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.characterFields")}
                icon={<ListChecks size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.characterFieldsHelp")}
              >
                <div className="grid gap-2 @min-[40rem]:grid-cols-2">
                  {CHARACTER_TRACKER_FIELDS.map((field) => (
                    <EditorSwitchRow
                      key={field}
                      label={localizeUi(`ui.agents.agenteditor.characterField.${field}`)}
                      description={
                        {
                          emoji: localizeUi("ui.agents.agenteditor.characterField.emojiDescription"),
                          mood: localizeUi("ui.agents.agenteditor.characterField.moodDescription"),
                          appearance: localizeUi("ui.agents.agenteditor.characterField.appearanceDescription"),
                          outfit: localizeUi("ui.agents.agenteditor.characterField.outfitDescription"),
                          thoughts: localizeUi("ui.agents.agenteditor.characterField.thoughtsDescription"),
                          stats: localizeUi("ui.agents.agenteditor.characterField.statsDescription"),
                        }[field]
                      }
                      checked={!localCharacterFieldsOff.includes(field)}
                      onChange={(checked) => {
                        setLocalCharacterFieldsOff((fieldsOff) =>
                          checked ? fieldsOff.filter((entry) => entry !== field) : [...fieldsOff, field],
                        );
                        markDirty();
                      }}
                    />
                  ))}
                </div>
                <label className="grid gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2.5">
                  <span className="text-xs font-medium text-[var(--foreground)]">
                    {localizeUi("ui.agents.agenteditor.defaultCustomFields")}
                  </span>
                  <span className="text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">
                    {localizeUi("ui.agents.agenteditor.defaultCustomFieldsDescription")}
                  </span>
                  <textarea
                    value={localDefaultCustomFields}
                    onChange={(event) => {
                      setLocalDefaultCustomFields(event.target.value);
                      markDirty();
                    }}
                    placeholder={localizeUi("ui.agents.agenteditor.defaultCustomFieldsPlaceholder")}
                    rows={3}
                    className="min-h-[4.5rem] resize-y rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-2 text-xs text-[var(--foreground)] outline-none transition-colors placeholder:text-[var(--muted-foreground)]/45 focus:border-[var(--primary)]/50"
                  />
                </label>
              </FieldGroup>
            )}

            {/* Persona fields (#10479): the Character fields group for the persona. Every agent whose prompt the
              field cut applies to gets the switches, custom agents with the Persona Stats result included. */}
            {isWardrobePersonaAgent && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.personaFields")}
                icon={<ListChecks size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.personaFieldsHelp")}
              >
                <div className="grid gap-2 @min-[40rem]:grid-cols-2">
                  {PERSONA_STATS_FIELDS.map((field) => (
                    <EditorSwitchRow
                      key={field}
                      label={localizeUi(`ui.agents.agenteditor.personaField.${field}`)}
                      description={
                        {
                          status: localizeUi("ui.agents.agenteditor.personaField.statusDescription"),
                          stats: localizeUi("ui.agents.agenteditor.personaField.statsDescription"),
                          pools: localizeUi("ui.agents.agenteditor.personaField.poolsDescription"),
                          outfit: localizeUi("ui.agents.agenteditor.personaField.outfitDescription"),
                          customFields: localizeUi("ui.agents.agenteditor.personaField.customFieldsDescription"),
                        }[field]
                      }
                      checked={localPersonaFieldsOn.includes(field)}
                      onChange={(checked) => {
                        setLocalPersonaFieldsOn((fieldsOn) =>
                          checked ? [...fieldsOn, field] : fieldsOn.filter((entry) => entry !== field),
                        );
                        markDirty();
                      }}
                    />
                  ))}
                </div>
                <label className="grid gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2.5">
                  <span className="text-xs font-medium text-[var(--foreground)]">
                    {localizeUi("ui.agents.agenteditor.personaCustomFields")}
                  </span>
                  <span className="text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">
                    {localizeUi("ui.agents.agenteditor.personaCustomFieldsDescription")}
                  </span>
                  <textarea
                    value={localPersonaCustomFields}
                    onChange={(event) => {
                      setLocalPersonaCustomFields(event.target.value);
                      markDirty();
                    }}
                    placeholder={localizeUi("ui.agents.agenteditor.personaCustomFieldsPlaceholder")}
                    rows={3}
                    className="min-h-[4.5rem] resize-y rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-2 text-xs text-[var(--foreground)] outline-none transition-colors placeholder:text-[var(--muted-foreground)]/45 focus:border-[var(--primary)]/50"
                  />
                </label>
              </FieldGroup>
            )}
          </EditorSection>
        )}

        {shown["knowledge"] && (
          <EditorSection id="knowledge">
            {/* Knowledge Source Lorebooks (Knowledge Retrieval + Knowledge Router) */}
            {(isKnowledgeRetrievalAgent ||
              isKnowledgeRouterAgent ||
              ((isCustomAgent || isNewCustomAgent) && localTriggerLorebooksForAgentCalls)) && (
              <FieldGroup
                label={
                  isKnowledgeRetrievalAgent || isKnowledgeRouterAgent
                    ? localizeUi("ui.agents.agenteditor.knowledgeSources")
                    : localizeUi("ui.agents.agenteditor.lorebookContextSources")
                }
                icon={<BookOpen size="0.875rem" className="text-amber-400" />}
                help={
                  isKnowledgeRouterAgent
                    ? localizeUi("ui.agents.agenteditor.useChatActiveLorebooksByDefaultOrSelectFixed")
                    : isKnowledgeRetrievalAgent
                      ? localizeUi("ui.agents.agenteditor.useChatActiveLorebooksByDefaultSelectFixedLorebooks")
                      : localizeUi("ui.agents.agenteditor.selectWhichLorebooksCanTriggerFromThisAgentSContext")
                }
              >
                <div className="space-y-4">
                  <EditorSwitchRow
                    label={localizeUi("ui.agents.agenteditor.useThisChatSActiveLorebooks")}
                    checked={localUseChatActiveLorebooks}
                    onChange={() => {
                      setLocalUseChatActiveLorebooks((value) => !value);
                      markDirty();
                    }}
                    description={localizeUi("ui.agents.agenteditor.whenNoFixedSourceIsSelectedBelowThisAgent")}
                  />
                  {/* Lorebooks */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <p className="text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
                        {localizeUi("ui.agents.agenteditor.fixedSourceOverride")}
                      </p>
                      {/* Description coverage badge — Knowledge Router only.
                        Tells the user how many entries in their selected source lorebooks
                        have descriptions filled in. Routing precision drops sharply when
                        coverage is low because the router falls back to content snippets.
                        Hidden during loading and on fetch errors (showing partial data
                        from succeeded queries would silently mislead the user about
                        coverage). Distinguishes the zero-entries case from loading by
                        rendering an explicit "No entries yet" pill. */}
                      {isKnowledgeRouterAgent &&
                        descriptionCoverage &&
                        !routerEntriesLoading &&
                        !routerEntriesError &&
                        (descriptionCoverage.total === 0 ? (
                          <div className="flex items-center gap-1.5 text-[0.625rem]">
                            <div className="h-1.5 w-1.5 rounded-full bg-[var(--muted-foreground)] opacity-50" />
                            <span className="text-[var(--muted-foreground)]">
                              {localizeUi("ui.agents.agenteditor.noEntriesYet")}
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-[0.625rem]">
                            <div
                              className={cn(
                                "h-1.5 w-1.5 rounded-full",
                                descriptionCoverage.ratio >= 0.75
                                  ? "bg-emerald-400"
                                  : descriptionCoverage.ratio >= 0.25
                                    ? "bg-amber-400"
                                    : "bg-red-400",
                              )}
                            />
                            <span className="text-[var(--muted-foreground)]">
                              {Math.round(descriptionCoverage.ratio * 100)}
                              {localizeUi("ui.agents.agenteditor.described")}
                              <span className="opacity-70">
                                {" "}
                                ({descriptionCoverage.withDescription}/{descriptionCoverage.total})
                              </span>
                            </span>
                          </div>
                        ))}
                    </div>
                    {allLorebooks && allLorebooks.length > 0 ? (
                      <LorebookListField
                        lorebooks={allLorebooks}
                        selectedIds={localSourceLorebookIds}
                        onToggle={(id) => {
                          setLocalSourceLorebookIds((prev) =>
                            prev.includes(id) ? prev.filter((other) => other !== id) : [...prev, id],
                          );
                          markDirty();
                        }}
                        onAdd={(ids) => {
                          setLocalSourceLorebookIds((prev) => [...prev, ...ids.filter((id) => !prev.includes(id))]);
                          markDirty();
                        }}
                        onApplySet={(ids) => {
                          setLocalSourceLorebookIds(ids);
                          markDirty();
                        }}
                        ariaLabel={localizeUi("ui.agents.agenteditor.fixedSourceOverride")}
                        triggerClassName="w-full rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm ring-1 ring-[var(--border)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                      />
                    ) : (
                      <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                        {localizeUi("ui.agents.agenteditor.noLorebooksAvailable")}
                      </p>
                    )}
                    {localSourceLorebookIds.length > 0 && (
                      <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                        {localizeUi("ui.agents.agenteditor.fixedSelectionsOverrideChatActiveLorebooksForEveryChat")}
                      </p>
                    )}
                    {/* Router-only tip explaining the description fallback behavior.
                      Without this, users have no way to know that filling in entry
                      descriptions improves routing precision — the fallback to a
                      content snippet works invisibly. */}
                    {isKnowledgeRouterAgent && (localSourceLorebookIds.length > 0 || localUseChatActiveLorebooks) && (
                      <p className="text-[0.625rem] italic text-[var(--muted-foreground)]">
                        {localizeUi(
                          "ui.agents.agenteditor.tipEntryDescriptionsHelpKnowledgeRouterChooseEntriesDescriptions",
                        )}
                      </p>
                    )}
                  </div>

                  {/* Uploaded Files (Knowledge Retrieval only) */}
                  {isKnowledgeRetrievalAgent && (
                    <div className="space-y-1.5">
                      <p className="text-[0.6875rem] font-medium text-white/60">
                        {localizeUi("ui.agents.agenteditor.files")}
                      </p>
                      {/* File list */}
                      {allKnowledgeSources && allKnowledgeSources.length > 0 && (
                        <div className="max-h-48 overflow-y-auto space-y-1 rounded-lg border border-white/10 bg-white/[0.02] p-2">
                          {allKnowledgeSources.map((src) => {
                            const selected = localSourceFileIds.includes(src.id);
                            return (
                              <div
                                key={src.id}
                                className={cn(
                                  "flex items-center gap-2 rounded-lg px-3 py-2 text-xs transition-all",
                                  selected
                                    ? "bg-amber-500/10 border border-amber-500/20 text-amber-300"
                                    : "bg-white/[0.02] border border-transparent text-white/60",
                                )}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setLocalSourceFileIds((prev) =>
                                      selected ? prev.filter((id) => id !== src.id) : [...prev, src.id],
                                    );
                                    markDirty();
                                  }}
                                  className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                                >
                                  <div
                                    className={cn(
                                      "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-all",
                                      selected ? "border-amber-500/50 bg-amber-500/20" : "border-white/20 bg-white/5",
                                    )}
                                  >
                                    {selected && <Check size="0.625rem" />}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate font-medium">{src.originalName}</p>
                                    <p className="text-[0.625rem] text-white/40">
                                      {(src.size / 1024).toFixed(1)} {localizeUi("ui.agents.agenteditor.kb")}
                                    </p>
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    // Revert keeps the deleted id in the draft, so only another agent opening skips this.
                                    const agentId = activeAgentDetailIdRef.current;
                                    deleteSource.mutate(src.id, {
                                      onSuccess: () => {
                                        // The file may have been selected or saved while the delete ran: check it now.
                                        if (activeAgentDetailIdRef.current !== agentId) return;
                                        if (!localSourceFileIdsRef.current.includes(src.id)) return;
                                        setLocalSourceFileIds((prev) => prev.filter((id) => id !== src.id));
                                        // The server keeps the id in the agent's saved settings: dropping it is an edit.
                                        markDirty();
                                      },
                                    });
                                  }}
                                  className="shrink-0 rounded p-1 text-white/20 transition-colors hover:bg-white/10 hover:text-white/70"
                                  title={localizeUi("ui.agents.agenteditor.deleteFile")}
                                >
                                  <Trash2 size="0.75rem" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Upload button */}
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".txt,.md,.csv,.json,.xml,.html,.htm,.log,.yaml,.yml,.tsv,.pdf"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const sameDraft = snapshotDraft();
                          try {
                            const uploaded = await uploadSource.mutateAsync(file);
                            // The file stays in the library either way; only the draft it was added from selects it.
                            if (sameDraft()) {
                              setLocalSourceFileIds((prev) => [...prev, uploaded.id]);
                              markDirty();
                            }
                          } catch {
                            /* error handled by mutation */
                          }
                          // Reset so same file can be re-uploaded if needed
                          e.target.value = "";
                        }}
                      />
                      <button
                        type="button"
                        disabled={uploadSource.isPending}
                        onClick={() => fileInputRef.current?.click()}
                        className={cn(
                          "flex items-center gap-2 rounded-lg border border-dashed px-3 py-2.5 text-xs font-medium transition-all w-full justify-center",
                          uploadSource.isPending
                            ? "border-white/10 text-white/30 cursor-wait"
                            : "border-white/15 text-white/50 hover:border-amber-500/30 hover:text-amber-400 hover:bg-amber-500/5",
                        )}
                      >
                        {uploadSource.isPending ? (
                          <>
                            <Spinner size="sm" />
                            {localizeUi("ui.noodle.noodleprofilesurface.uploading")}
                          </>
                        ) : (
                          <>
                            <Upload size="0.875rem" />
                            {localizeUi("ui.agents.agenteditor.uploadFile")}
                          </>
                        )}
                      </button>
                      <EditorSwitchRow
                        label={localizeUi("ui.chat.knowledgeagentsettingscard.searchFilesByPage")}
                        checked={localSearchFilesByPage}
                        onChange={() => {
                          setLocalSearchFilesByPage((value) => !value);
                          markDirty();
                        }}
                        description={localizeUi("ui.chat.knowledgeagentsettingscard.searchFilesByPageHint")}
                      />
                    </div>
                  )}

                  {/* Summary */}
                  {(localSourceLorebookIds.length > 0 || localSourceFileIds.length > 0) && (
                    <p className="text-[0.625rem] text-white/40">
                      {[
                        localSourceLorebookIds.length > 0
                          ? `${localSourceLorebookIds.length} lorebook${localSourceLorebookIds.length !== 1 ? "s" : ""}`
                          : null,
                        localSourceFileIds.length > 0
                          ? `${localSourceFileIds.length} file${localSourceFileIds.length !== 1 ? "s" : ""}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(", ")}{" "}
                      {localizeUi("ui.agents.agenteditor.selected")}
                    </p>
                  )}
                </div>
              </FieldGroup>
            )}
          </EditorSection>
        )}

        {shown["result"] && (
          <EditorSection id="result">
            {(isCustomAgent || isNewCustomAgent) && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.customAgentAbilities")}
                icon={<Sparkles size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.optInPowersForCustomAgentsResultFormatsAnd")}
              >
                <div className="grid grid-cols-1 gap-2 @min-[40rem]:grid-cols-2">
                  {CUSTOM_AGENT_CAPABILITY_META.map((capability) => {
                    const enabled = localCustomCapabilities[capability.id] === true;
                    return (
                      <EditorSwitchRow
                        key={capability.id}
                        label={localizeUi(capability.label)}
                        description={localizeUi(capability.description)}
                        checked={enabled}
                        onChange={() => toggleCustomCapability(capability.id)}
                      />
                    );
                  })}
                </div>
                <div className="mt-3 border-t border-[var(--border)] pt-3">
                  <EditorSwitchRow
                    label={localizeUi("ui.agents.agenteditor.triggerLorebooksForAgentCalls")}
                    description={localizeUi("ui.agents.agenteditor.triggerLorebooksForAgentCallsDescription")}
                    checked={localTriggerLorebooksForAgentCalls}
                    onChange={() => {
                      setLocalTriggerLorebooksForAgentCalls((enabled) => {
                        if (!enabled && localSourceLorebookIds.length === 0) setLocalUseChatActiveLorebooks(true);
                        return !enabled;
                      });
                      markDirty();
                    }}
                  />
                </div>
              </FieldGroup>
            )}

            {(isCustomAgent || isNewCustomAgent) && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.resultType")}
                icon={<FileText size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.controlsHowMarinaraInterpretsThisCustomAgentSOutput")}
              >
                <div className="grid grid-cols-1 gap-2 @min-[40rem]:grid-cols-2 @5xl:grid-cols-3">
                  {CUSTOM_AGENT_RESULT_TYPE_OPTIONS.map((option) => {
                    const isActive = localResultType === option.id;
                    const isAllowed = resultTypeAllowedByCapabilities(option.id, localCustomCapabilities);
                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={!isAllowed}
                        onClick={() => {
                          if (!isAllowed) return;
                          setLocalResultType(option.id);
                          if (option.id === "text_rewrite") setLocalPhase("post_processing");
                          if (option.id === "prompt_patch" || option.id === "character_activity_update") {
                            setLocalPhase("pre_generation");
                          }
                          markDirty();
                        }}
                        className={cn(
                          "flex flex-col items-start gap-1 rounded-xl p-3 text-left text-xs ring-1 transition-all",
                          isActive
                            ? "bg-[var(--primary)]/10 ring-[var(--primary)] text-[var(--foreground)]"
                            : isAllowed
                              ? "ring-[var(--border)] text-[var(--muted-foreground)] hover:bg-[var(--accent)]"
                              : "cursor-not-allowed ring-[var(--border)] text-[var(--muted-foreground)] opacity-45",
                        )}
                      >
                        <span className="font-semibold">{localizeUi(option.label)}</span>
                        <span className="text-[0.625rem] leading-tight">{localizeUi(option.description)}</span>
                      </button>
                    );
                  })}
                </div>
                {localResultType === "context_injection" && (
                  <EditorSwitchRow
                    label={localizeUi("agents.output.jsonContext.label")}
                    description={localizeUi("agents.output.jsonContext.description")}
                    checked={localOutputOptions.jsonContextOutput}
                    onChange={(checked) => {
                      setLocalOutputOptions((value) => ({ ...value, jsonContextOutput: checked }));
                      markDirty();
                    }}
                  />
                )}
                <EditorSwitchRow
                  label={localizeUi("agents.output.hide.label")}
                  description={localizeUi("agents.output.hide.description")}
                  checked={localOutputOptions.hideOutput}
                  onChange={(checked) => {
                    setLocalOutputOptions((value) => ({ ...value, hideOutput: checked }));
                    markDirty();
                  }}
                />
                {localResultType === "text_rewrite" && (
                  <p className="mt-2 rounded-lg border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-[0.625rem] leading-relaxed text-amber-200">
                    {localizeUi("ui.agents.agenteditor.textRewriteAgentsAlwaysSaveAsPostProcessingTheir")}{" "}
                    <code className="rounded bg-black/20 px-1 py-0.5">
                      {'{"editedText":"...","changes":[{"description":"..."}]}'}
                    </code>
                    .
                  </p>
                )}
                {localResultType === "character_activity_update" && (
                  <p className="mt-2 rounded-lg bg-[var(--secondary)] px-3 py-2 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                    {localizeUi("ui.agents.agenteditor.characterActivityAgentsAlwaysRunBeforeGenerationReturn")}{" "}
                    <code className="rounded bg-[var(--background)] px-1 py-0.5">
                      {'{"activeCharacterIds":["character-id"]}'}
                    </code>
                    .
                  </p>
                )}
              </FieldGroup>
            )}
          </EditorSection>
        )}

        {shown["lorebook-writer"] && (
          <EditorSection id="lorebook-writer">
            {(isCustomAgent || isNewCustomAgent) && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.lorebookWriter")}
                icon={<BookOpen size="0.875rem" className="text-amber-400" />}
                help={localizeUi("ui.agents.agenteditor.letsThisCustomAgentCallAFunctionThatCreates")}
              >
                <div className="space-y-3">
                  <EditorSwitchRow
                    label={localizeUi("ui.agents.agenteditor.allowLorebookEntryWrites")}
                    checked={localLorebookWriteEnabled}
                    disabled={localCustomCapabilities.edit_lorebooks !== true}
                    onChange={() => {
                      if (localCustomCapabilities.edit_lorebooks !== true) return;
                      setLocalLorebookWriteEnabled((value) => !value);
                      markDirty();
                    }}
                    description={
                      localCustomCapabilities.edit_lorebooks === true
                        ? localizeUi("ui.agents.agenteditor.theAgentCanOnlyWriteToTheLorebookSelected")
                        : localizeUi("ui.agents.agenteditor.enableEditLorebooksAboveBeforeSelectingATarget")
                    }
                  />

                  <div className="space-y-1.5">
                    <p className="text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
                      {localizeUi("ui.agents.agenteditor.targetLorebook")}
                    </p>
                    {allLorebooks && allLorebooks.length > 0 ? (
                      <LorebookPickerField
                        value={localWritableLorebookId}
                        lorebooks={allLorebooks}
                        ariaLabel={localizeUi("ui.agents.agenteditor.targetLorebook")}
                        noneLabel={localizeUi("ui.agents.agenteditor.selectALorebook")}
                        disabled={!canConfigureLorebookTarget}
                        onChange={(id) => {
                          setLocalWritableLorebookId(id);
                          markDirty();
                        }}
                        triggerClassName="w-full rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm ring-1 ring-[var(--border)] disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                      />
                    ) : (
                      <p className="rounded-lg border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-[0.625rem] text-amber-200">
                        {localizeUi("ui.agents.agenteditor.createALorebookBeforeEnablingWritesForThisAgent")}
                      </p>
                    )}
                  </div>

                  {(canConfigureLorebookTarget || canConfigureLorebookReadBehind) && (
                    <>
                      <div className="flex min-w-0 flex-col gap-1.5 text-[0.6875rem] text-[var(--muted-foreground)]">
                        <label
                          htmlFor={`${growingOrderDescriptionId}-field`}
                          className="font-medium text-[var(--foreground)]"
                        >
                          {localizeUi("ui.agents.agenteditor.newLorebookEntryOrder")}
                        </label>
                        <Select
                          id={`${growingOrderDescriptionId}-field`}
                          label={localizeUi("ui.agents.agenteditor.newLorebookEntryOrder")}
                          value={localLorebookOrderMode}
                          aria-describedby={
                            localLorebookOrderMode === "growing" ? growingOrderDescriptionId : undefined
                          }
                          onChange={(mode) => {
                            if (mode !== "fixed" && mode !== "growing" && mode !== "legacy") return;
                            setLocalLorebookOrderMode(mode);
                            markDirty();
                          }}
                          className="min-h-11 w-full rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm text-[var(--foreground)] ring-1 ring-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                          options={[
                            { value: "fixed", label: localizeUi("ui.agents.agenteditor.lorebookOrderFixed") },
                            { value: "growing", label: localizeUi("ui.agents.agenteditor.lorebookOrderGrowing") },
                            {
                              value: "legacy",
                              label:
                                localResultType === "lorebook_update"
                                  ? localizeUi("ui.agents.agenteditor.lorebookOrderAgentSupplied")
                                  : localizeUi("ui.agents.agenteditor.lorebookOrderDefault"),
                            },
                          ]}
                        />
                      </div>
                      {localLorebookOrderMode === "growing" && (
                        <p
                          id={growingOrderDescriptionId}
                          className="text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]"
                        >
                          {localizeUi("ui.agents.agenteditor.lorebookOrderGrowingDescription")}
                        </p>
                      )}
                      {localLorebookOrderMode === "fixed" && (
                        <label className="flex min-w-0 flex-col gap-1.5 text-[0.6875rem] text-[var(--muted-foreground)]">
                          <span className="font-medium text-[var(--foreground)]">
                            {localizeUi("ui.agents.agenteditor.fixedLorebookOrder")}
                          </span>
                          <input
                            type="number"
                            step={1}
                            value={localFixedLorebookOrder}
                            onChange={(event) => {
                              setLocalFixedLorebookOrder(event.target.value);
                              setLocalLorebookOrderMode("fixed");
                              markDirty();
                            }}
                            className="min-h-11 w-full rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm text-[var(--foreground)] ring-1 ring-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                          />
                        </label>
                      )}
                    </>
                  )}

                  <label className="flex min-w-0 flex-col gap-1.5 text-[0.6875rem] text-[var(--muted-foreground)]">
                    <span className="font-medium text-[var(--foreground)]">
                      {localizeUi("ui.chat.agentaddsetupfields.readBehind")}
                    </span>
                    <DraftNumberInput
                      min={0}
                      max={MAX_LOREBOOK_READ_BEHIND_MESSAGES}
                      value={localLorebookReadBehindMessages}
                      allowEmpty
                      commitOnValidChange
                      disabled={!canConfigureLorebookReadBehind}
                      onCommit={(next) => {
                        setLocalLorebookReadBehindMessages(next ?? 0);
                        markDirty();
                      }}
                      className="w-full rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm text-[var(--foreground)] ring-1 ring-[var(--border)] disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                    />
                    <span className="text-[0.625rem] leading-relaxed">
                      {localizeUi("ui.agents.agenteditor.customLorebookReadBehindDescription")}
                    </span>
                  </label>

                  <EditorSwitchRow
                    label={localizeUi("ui.agents.agenteditor.enableChunkedBackfill")}
                    checked={localLorebookBackfillEnabled}
                    disabled={!canConfigureLorebookReadBehind}
                    onChange={() => {
                      if (!canConfigureLorebookReadBehind) return;
                      setLocalLorebookBackfillEnabled((value) => !value);
                      markDirty();
                    }}
                    description={localizeUi("ui.agents.agenteditor.enableChunkedBackfillDescription")}
                  />

                  <label className="flex min-w-0 flex-col gap-1.5 text-[0.6875rem] text-[var(--muted-foreground)]">
                    <span className="font-medium text-[var(--foreground)]">
                      {localizeUi("ui.agents.agenteditor.backfillChunkSize")}
                    </span>
                    <DraftNumberInput
                      min={1}
                      max={MAX_LOREBOOK_BACKFILL_CHUNK_SIZE}
                      value={localLorebookBackfillChunkSize}
                      allowEmpty
                      commitOnValidChange
                      disabled={!canConfigureLorebookReadBehind || !localLorebookBackfillEnabled}
                      onCommit={(next) => {
                        setLocalLorebookBackfillChunkSize(normalizeLorebookBackfillChunkSize(next ?? ""));
                        markDirty();
                      }}
                      className="w-full rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm text-[var(--foreground)] ring-1 ring-[var(--border)] disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                    />
                    <span className="text-[0.625rem] leading-relaxed">
                      {localizeUi("ui.agents.agenteditor.backfillChunkSizeDescription")}
                    </span>
                  </label>
                </div>
              </FieldGroup>
            )}
          </EditorSection>
        )}

        {shown["prompt-section"] && (
          <EditorSection id="prompt-section">
            {/* Inject as Prompt Section */}
            {!isAvatarAgent && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.addAsPromptSection")}
                icon={<Layers size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.whenEnabledThisAgentSOutputBecomesAvailableAs")}
              >
                <EditorSwitchRow
                  label={
                    localInjectAsSection
                      ? localizeUi("ui.noodle.noodlehome.enabled")
                      : localizeUi("ui.agents.agenteditor.disabled")
                  }
                  checked={localInjectAsSection}
                  onChange={() => {
                    setLocalInjectAsSection(!localInjectAsSection);
                    markDirty();
                  }}
                  description={
                    localInjectAsSection
                      ? localizeUi("ui.agents.agenteditor.value1AppearsAsASectionOptionInPromptPresets", {
                          value1: localName,
                        })
                      : localizeUi("ui.agents.agenteditor.agentOutputWonTBeAvailableAsAMarker")
                  }
                  labelClassName="text-sm"
                />
              </FieldGroup>
            )}
          </EditorSection>
        )}

        {shown["prompt"] && (
          <EditorSection id="prompt">
            {/* Prompt Template */}
            {!isStoryboardAgent && !isAvatarAgent ? (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.promptTemplate")}
                icon={<FileText size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.theSystemInstructionsThisAgentReceivesBuiltInAgents")}
              >
                {/* Toolbar — only show default/override status for built-in agents */}
                {builtIn && (
                  <div className="flex items-center gap-2 mb-2">
                    {isUsingDefaultPrompt ? (
                      <span className="flex items-center gap-1 rounded-lg bg-emerald-400/10 px-2.5 py-1 text-[0.625rem] font-medium text-emerald-400">
                        <Check size="0.625rem" /> {localizeUi("ui.agents.agenteditor.usingBuiltInDefault")}
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 rounded-lg bg-amber-400/10 px-2.5 py-1 text-[0.625rem] font-medium text-amber-400">
                        <FileText size="0.625rem" /> {localizeUi("ui.agents.agenteditor.customOverride")}
                      </span>
                    )}
                    <div className="flex-1" />
                    {!isUsingDefaultPrompt && (
                      <button
                        onClick={handleResetPrompt}
                        className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                      >
                        <RotateCcw size="0.625rem" /> {localizeUi("ui.agents.agenteditor.resetToDefault")}
                      </button>
                    )}
                    {isUsingDefaultPrompt && defaultPrompt && (
                      <button
                        onClick={handleLoadDefault}
                        className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                      >
                        <FileText size="0.625rem" /> {localizeUi("ui.agents.agenteditor.copyDefaultToEdit")}
                      </button>
                    )}
                  </div>
                )}

                {/* Her held change to an empty prompt needs the field to show in. */}
                {builtIn &&
                isUsingDefaultPrompt &&
                !mariReview.value?.waiting.some(({ fieldId }) => fieldId === "promptTemplate") &&
                !mariReview.value?.kept?.fieldIds.includes("promptTemplate") ? (
                  <div className="relative">
                    <pre className="w-full max-h-[50vh] overflow-y-auto resize-y rounded-xl bg-[var(--secondary)] px-4 py-3 font-mono text-xs leading-relaxed ring-1 ring-[var(--border)] text-[var(--muted-foreground)] whitespace-pre-wrap">
                      {defaultPrompt || "No default prompt."}
                    </pre>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                      {promptTemplateHelp}
                      <p className="ml-auto shrink-0 text-right text-[0.625rem] text-[var(--muted-foreground)]">
                        {formatEstimatedTokens(estimateTextTokens(defaultPrompt || ""), localizeUi)}
                      </p>
                    </div>
                    <span className="absolute right-3 top-2 rounded-md bg-[var(--card)] px-1.5 py-0.5 text-[0.5625rem] font-medium text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                      {localizeUi("ui.agents.agenteditor.defaultClickCopyDefaultToEditToCustomize")}
                    </span>
                  </div>
                ) : (
                  <div data-mari-field="promptTemplate">
                    <MariFieldReviewProvider value={mariReview.value}>
                      <MariFieldReview field="promptTemplate">
                        <MacroTextarea
                          showTokenCount
                          value={localPrompt}
                          tokenCountFooter={promptTemplateHelp}
                          onChange={(value) => {
                            setLocalPrompt(value);
                            markDirty();
                          }}
                          onFocus={reportField("promptTemplate", localizeUi("ui.agents.agenteditor.promptTemplate"))}
                          rows={16}
                          title={localizeUi("ui.agents.agenteditor.promptTemplate")}
                          placeholder={
                            isCustomAgent || isNewCustomAgent
                              ? customPromptPlaceholder
                              : localizeUi("ui.agents.agenteditor.writeTheSystemPromptForThisAgent")
                          }
                          className="w-full resize-y rounded-xl bg-[var(--secondary)] px-4 py-3 font-mono text-xs leading-relaxed ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)]/50 focus:outline-none focus:ring-2 focus:ring-[var(--ring)] max-h-[60vh] overflow-y-auto"
                        />
                      </MariFieldReview>
                    </MariFieldReviewProvider>
                  </div>
                )}

                <div className="mt-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[var(--foreground)]">
                        {localizeUi("ui.agents.agenteditor.namedPromptOptions")}
                      </p>
                      <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                        {localizeUi("ui.agents.agenteditor.chatsCanPickOneOfTheseWithoutChangingThe")}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddPromptTemplate}
                      className="flex items-center gap-1.5 rounded-lg bg-[var(--secondary)] px-2.5 py-1.5 text-[0.6875rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)]"
                    >
                      <Plus size="0.6875rem" />
                      {localizeUi("ui.agents.agenteditor.addOption")}
                    </button>
                  </div>

                  {localPromptTemplates.length === 0 ? (
                    <p className="rounded-xl bg-[var(--secondary)]/60 px-3 py-2 text-[0.6875rem] text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                      {localizeUi("ui.agents.agenteditor.noNamedOptionsYetTheChatMenuWillShow")}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {localPromptTemplates.map((option, index) => {
                        const defaultPromptTemplate = defaultPromptTemplateById.get(option.id);
                        const matchesDefaultPrompt =
                          !!defaultPromptTemplate && option.promptTemplate === defaultPromptTemplate.promptTemplate;
                        return (
                          <div
                            key={option.id}
                            className="rounded-xl bg-[var(--secondary)]/70 p-3 ring-1 ring-[var(--border)]"
                          >
                            <div className="mb-2 flex items-center gap-2">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--background)] text-[0.6875rem] font-semibold text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                                {index + 1}
                              </span>
                              <input
                                value={option.name}
                                onChange={(e) => handleUpdatePromptTemplate(option.id, { name: e.target.value })}
                                className="min-w-0 flex-1 rounded-lg bg-[var(--background)] px-2.5 py-1.5 text-sm ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                                placeholder={localizeUi("ui.agents.agenteditor.optionName")}
                              />
                              {defaultPromptTemplate && (
                                <button
                                  type="button"
                                  onClick={() => handleResetPromptTemplate(option.id)}
                                  disabled={matchesDefaultPrompt}
                                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-[var(--muted-foreground)]"
                                  title={
                                    matchesDefaultPrompt
                                      ? localizeUi("ui.agents.agenteditor.promptAlreadyMatchesTheDefault")
                                      : localizeUi("ui.agents.agenteditor.restoreDefaultPrompt")
                                  }
                                >
                                  <RotateCcw size="0.75rem" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRemovePromptTemplate(option.id)}
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                                title={localizeUi("ui.agents.agenteditor.removePromptOption")}
                              >
                                <Trash2 size="0.75rem" />
                              </button>
                            </div>
                            <input
                              value={option.description ?? ""}
                              onChange={(e) => handleUpdatePromptTemplate(option.id, { description: e.target.value })}
                              className="mb-2 w-full rounded-lg bg-[var(--background)] px-2.5 py-1.5 text-xs ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                              placeholder={localizeUi("ui.agents.agenteditor.shortDescriptionShownInChatSettings")}
                            />
                            <MacroTextarea
                              showTokenCount
                              value={option.promptTemplate}
                              onChange={(value) => handleUpdatePromptTemplate(option.id, { promptTemplate: value })}
                              rows={7}
                              title={
                                option.name
                                  ? localizeUi("ui.agents.agenteditor.value1Prompt", { value1: option.name })
                                  : localizeUi("ui.agents.agenteditor.promptOptionValue1", { value1: index + 1 })
                              }
                              className="w-full resize-y rounded-lg bg-[var(--background)] px-3 py-2 font-mono text-xs leading-relaxed ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)]/50 focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                              placeholder={localizeUi("ui.agents.agenteditor.writeThePromptTemplateForThisOption")}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Default prompt preview removed — now shown inline above */}
              </FieldGroup>
            ) : null}
          </EditorSection>
        )}

        {shown["tools"] && (
          <EditorSection id="tools">
            {/* Available Tools (Function Calling) */}
            {!isAvatarAgent && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.toolsFunctionCalling")}
                icon={<Wrench size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.selectWhichToolsThisAgentCanUseDuringGeneration")}
                collapsible
                expanded={toolsSectionOpen}
                onExpandedChange={setToolsSectionOpen}
                summary={
                  musicDjYoutubeMode
                    ? "Not used in YouTube mode"
                    : `${selectedVisibleToolCount}/${availableVisibleToolCount} enabled`
                }
              >
                {musicDjYoutubeMode ? (
                  <p className="rounded-xl bg-[var(--secondary)]/60 px-3 py-2 text-[0.6875rem] text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                    {localizeUi("ui.agents.agenteditor.inYoutubeModeMusicDjDoesnTUseFunction")}
                  </p>
                ) : (
                  <>
                    <p className="text-[0.625rem] text-[var(--muted-foreground)] mb-3">
                      {localizeUi("ui.agents.agenteditor.toggleToolsOnOrOffForThisAgentWhen")}
                    </p>
                    <div className="space-y-2">
                      {visibleBuiltInTools.map((tool: ToolDefinition) => (
                        <ToolCard
                          key={tool.name}
                          tool={tool}
                          enabled={localEnabledTools.includes(tool.name)}
                          onToggle={(name) => {
                            setLocalEnabledTools((prev) =>
                              prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name],
                            );
                            markDirty();
                          }}
                        />
                      ))}
                      {selectableCustomTools.map((tool) => (
                        <ToolCard
                          key={tool.name}
                          tool={{
                            name: tool.name,
                            description: tool.description,
                            parameters: JSON.parse(tool.parametersSchema || "{}"),
                          }}
                          enabled={localEnabledTools.includes(tool.name)}
                          onToggle={(name) => {
                            setLocalEnabledTools((prev) =>
                              prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name],
                            );
                            markDirty();
                          }}
                          isCustom
                        />
                      ))}
                    </div>
                    <p className="mt-2 text-[0.625rem] text-[var(--muted-foreground)]">
                      {localizeUi("ui.agents.agenteditor.toolUseMustAlsoBeEnabledPerChatVia")}
                    </p>
                  </>
                )}
              </FieldGroup>
            )}
          </EditorSection>
        )}

        {shown["secret-plot"] && (
          <EditorSection id="secret-plot">
            {isDirectorAgent && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.secretPlot")}
                icon={<Sparkles size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.defaultHiddenArcMaintenanceForRoleplayChatsThatUse")}
              >
                <EditorSwitchRow
                  label={localizeUi("ui.agents.agenteditor.maintainHiddenArc")}
                  checked={localSecretPlotEnabled}
                  onChange={() => {
                    setLocalSecretPlotEnabled((value) => !value);
                    markDirty();
                  }}
                  description={localizeUi("ui.agents.agenteditor.storeAndInjectASpoileredLongTermArcFor")}
                />
                {localSecretPlotEnabled && (
                  <div className="mt-3">
                    <label className="mb-1 block text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
                      {localizeUi("ui.agents.agenteditor.runInterval")}
                    </label>
                    <div className="flex items-center gap-3">
                      <DraftNumberInput
                        min={1}
                        max={100}
                        value={localSecretPlotRunInterval}
                        commitOnValidChange
                        onCommit={(next) => {
                          setLocalSecretPlotRunInterval(next);
                          markDirty();
                        }}
                        className="w-28 rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm tabular-nums ring-1 ring-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                      />
                      <span className="text-[0.6875rem] text-[var(--muted-foreground)]">
                        {localizeUi("ui.agents.agenteditor.assistantMessages")}
                      </span>
                    </div>
                  </div>
                )}
                <div className="mt-4">
                  <div className="mb-1 flex items-center gap-2">
                    <label className="block text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
                      {localizeUi("ui.agents.agenteditor.secretPlotPrompt")}
                    </label>
                    <div className="flex-1" />
                    <button
                      type="button"
                      onClick={() => {
                        setLocalSecretPlotPrompt(
                          localSecretPlotPrompt.trim() ? "" : NARRATIVE_DIRECTOR_SECRET_PLOT_PROMPT,
                        );
                        markDirty();
                      }}
                      className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                    >
                      {localSecretPlotPrompt.trim() ? (
                        <>
                          <RotateCcw size="0.625rem" /> {localizeUi("ui.agents.agenteditor.resetToDefault")}
                        </>
                      ) : (
                        <>
                          <FileText size="0.625rem" /> {localizeUi("ui.agents.agenteditor.copyDefaultToEdit")}
                        </>
                      )}
                    </button>
                  </div>
                  {localSecretPlotPrompt.trim() ? (
                    <MacroTextarea
                      showTokenCount
                      value={localSecretPlotPrompt}
                      onChange={(value) => {
                        setLocalSecretPlotPrompt(value);
                        markDirty();
                      }}
                      rows={12}
                      title={localizeUi("ui.agents.agenteditor.secretPlotPrompt")}
                      ariaLabel={localizeUi("ui.agents.agenteditor.secretPlotPrompt")}
                      className="w-full resize-y rounded-xl bg-[var(--secondary)] px-4 py-3 font-mono text-xs leading-relaxed ring-1 ring-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)] max-h-[50vh] overflow-y-auto"
                    />
                  ) : (
                    <pre className="w-full max-h-[30vh] overflow-y-auto rounded-xl bg-[var(--secondary)] px-4 py-3 font-mono text-xs leading-relaxed ring-1 ring-[var(--border)] text-[var(--muted-foreground)] whitespace-pre-wrap">
                      {NARRATIVE_DIRECTOR_SECRET_PLOT_PROMPT}
                    </pre>
                  )}
                  <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.agents.agenteditor.secretPlotPromptHelp")}
                  </p>
                </div>
              </FieldGroup>
            )}
          </EditorSection>
        )}

        {shown["connection"] && (
          <EditorSection id="connection">
            {/* Connection Override (2D Avatars keeps it: the Mesh Avatar Layout reads it) */}
            {currentAgentType !== AVATAR_3D_AGENT_ID && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.connectionOverride")}
                icon={<Link2 size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.useADifferentAiConnectionForThisAgentFor")}
              >
                <ConnectionSelect
                  job={localizeUi("connections.picker.job.agent")}
                  value={localConnectionId || null}
                  onChange={(value) => {
                    setLocalConnectionId(value ?? "");
                    markDirty();
                  }}
                  aria-label={localizeUi("ui.agents.agenteditor.connectionOverride")}
                  scope="agent"
                  defaultLabel={
                    sidecarIsAgentsDefault
                      ? localizeUi("ui.agents.agenteditor.agentDefaultValue1", {
                          value1: localizeUi("ui.agents.agenteditor.localModelSidecar"),
                        })
                      : defaultAgentConn
                        ? localizeUi("ui.agents.agenteditor.agentDefaultValue1", { value1: defaultAgentConn.name })
                        : localizeUi("ui.agents.agenteditor.useChatConnection")
                  }
                  includeLocalSidecar={import.meta.env.VITE_MARINARA_LITE !== "true"}
                  extraOptions={
                    import.meta.env.VITE_MARINARA_LITE !== "true" &&
                    (utilitySlotServesThisAgent || localConnectionId === UTILITY_SIDECAR_CONNECTION_ID)
                      ? [
                          {
                            value: UTILITY_SIDECAR_CONNECTION_ID,
                            label: utilitySlotServesThisAgent
                              ? localizeUi("ui.agents.agenteditor.utilityModelSidecar")
                              : localizeUi("ui.agents.agenteditor.utilityModelSidecarUnavailable"),
                          },
                        ]
                      : []
                  }
                />
                <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                  {localConnectionId === LOCAL_SIDECAR_CONNECTION_ID
                    ? localizeUi("ui.agents.agenteditor.usesTheBuiltInLocalModelFromTheConnections")
                    : localizeUi("ui.agents.agenteditor.whenEmptyUsesTheAgentDefaultConnectionIfOne")}
                </p>
                {/* ponytail: alwaysRunsAlone copies the server's fixed rules and misses agents that run alone only
                  because of the chat's tools or music source. Upgrade: move the rules into shared for both sides. */}
                {!isAvatarAgent && (
                  <EditorSwitchRow
                    className="mt-3"
                    label={localizeUi("agents.batching.label")}
                    description={
                      alwaysRunsAlone
                        ? localizeUi("agents.batching.alwaysAlone")
                        : localizeUi("agents.batching.description")
                    }
                    checked={localBatchWithOtherAgents && !alwaysRunsAlone}
                    disabled={alwaysRunsAlone}
                    onChange={(checked) => {
                      setLocalBatchWithOtherAgents(checked);
                      markDirty();
                    }}
                  />
                )}
              </FieldGroup>
            )}
          </EditorSection>
        )}

        {shown["image-connection"] && (
          <EditorSection id="image-connection">
            {/* Image Generation Connection */}
            {supportsImagePromptSettings && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.imageGenerationConnectionOverride")}
                icon={<ImageIcon size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.theConnectionUsedToGenerateImagesThisShouldPoint")}
              >
                <ConnectionSelect
                  job={localizeUi("connections.picker.job.agentImages")}
                  kind="image"
                  value={localImageConnectionId || null}
                  onChange={(id) => {
                    setLocalImageConnectionId(id ?? "");
                    markDirty();
                  }}
                  defaultLabel={
                    defaultAgentImageConn
                      ? localizeUi(
                          isIllustratorAgent
                            ? "ui.agents.agenteditor.illustratorAgentDefaultValue1"
                            : "ui.agents.agenteditor.imageAgentDefaultValue1",
                          { value1: defaultAgentImageConn.name },
                        )
                      : localizeUi("ui.agents.agenteditor.noneNoImageGeneration")
                  }
                  className="rounded-xl px-3 py-2.5 text-sm"
                />
                <NeedsModelChip kind="image" own={localImageConnectionId} className="mt-1.5" />
                <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi(
                    isIllustratorAgent
                      ? "ui.agents.agenteditor.theIllustratorUsesTwoConnectionsTheLlmAboveAnalyzes"
                      : "ui.agents.agenteditor.customImageAgentsUseTheLlmConnectionAboveToWrite",
                  )}
                </p>
                <div className="mt-3 grid gap-3 @3xl:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
                      {localizeUi("ui.agents.agenteditor.positivePromptTags")}
                    </span>
                    <MacroTextarea
                      value={localImagePositivePrompt}
                      onChange={(value) => {
                        setLocalImagePositivePrompt(value);
                        markDirty();
                      }}
                      placeholder={localizeUi("ui.agents.agenteditor.masterpieceBestQualityDetailedLighting")}
                      rows={3}
                      title={localizeUi("ui.agents.agenteditor.positivePromptTags")}
                      className="min-h-[5rem] resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--foreground)] outline-none transition-colors placeholder:text-[var(--muted-foreground)]/45 focus:border-[var(--primary)]/50"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
                      {localizeUi("ui.agents.agenteditor.negativePrompt")}
                    </span>
                    <MacroTextarea
                      value={localImageNegativePrompt}
                      onChange={(value) => {
                        setLocalImageNegativePrompt(value);
                        markDirty();
                      }}
                      placeholder={localizeUi("ui.agents.agenteditor.lowresBadAnatomyTextArtifacts")}
                      rows={3}
                      title={localizeUi("ui.agents.agenteditor.negativePrompt")}
                      className="min-h-[5rem] resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--foreground)] outline-none transition-colors placeholder:text-[var(--muted-foreground)]/45 focus:border-[var(--primary)]/50"
                    />
                  </div>
                </div>
                <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi(
                    isIllustratorAgent
                      ? "ui.agents.agenteditor.savedOnTheIllustratorAgentPositiveTagsAreAppended"
                      : "ui.agents.agenteditor.savedOnThisImageAgentPositiveTagsAreAppended",
                  )}
                </p>
                <div className="mt-3 grid gap-2">
                  <EditorSwitchRow
                    label={localizeUi("ui.agents.agenteditor.sendMatchingCharacterAndPersonaAvatarsAsReferenceImages")}
                    checked={localUseAvatarReferences}
                    onChange={(checked) => {
                      setLocalUseAvatarReferences(checked);
                      markDirty();
                    }}
                    description={localizeUi(
                      "ui.agents.agenteditor.sendsReferencesOnlyForCharactersOrPersonaNamesMatched",
                    )}
                  />
                  {isIllustratorAgent && localUseAvatarReferences && (
                    <div className="grid gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2.5">
                      <span className="text-xs font-medium text-[var(--foreground)]">
                        {localizeUi("ui.agents.agenteditor.referencePictureTarget")}
                      </span>
                      <span className="text-[0.625rem] leading-snug text-[var(--muted-foreground)]">
                        {localizeUi(`ui.agents.agenteditor.referencePictureTargetHelp.${localReferencePictureTarget}`)}
                      </span>
                      <Select<ReferencePictureTarget>
                        label={localizeUi("ui.agents.agenteditor.referencePictureTarget")}
                        value={localReferencePictureTarget}
                        onChange={(target) => {
                          setLocalReferencePictureTarget(target);
                          markDirty();
                        }}
                        options={REFERENCE_PICTURE_TARGETS.map((target) => ({
                          value: target,
                          label: localizeUi(`ui.agents.agenteditor.referencePictureTargetOption.${target}`),
                        }))}
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-xs text-[var(--foreground)] outline-none transition-colors focus:border-[var(--primary)]/50"
                      />
                      {localReferencePictureTarget !== "image" && (
                        <div className="mt-1.5 grid gap-1.5 border-t border-[var(--border)] pt-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[0.6875rem] font-medium text-[var(--foreground)]">
                              {localizeUi("ui.agents.agenteditor.writerReferenceInstruction")}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setLocalWriterReferenceInstruction(
                                  localWriterReferenceInstruction.trim() ? "" : DEFAULT_WRITER_REFERENCE_INSTRUCTION,
                                );
                                markDirty();
                              }}
                              className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                            >
                              {localWriterReferenceInstruction.trim() ? (
                                <>
                                  <RotateCcw size="0.625rem" /> {localizeUi("ui.agents.agenteditor.resetToDefault")}
                                </>
                              ) : (
                                <>
                                  <FileText size="0.625rem" /> {localizeUi("ui.agents.agenteditor.copyDefaultToEdit")}
                                </>
                              )}
                            </button>
                          </div>
                          <textarea
                            aria-label={localizeUi("ui.agents.agenteditor.writerReferenceInstruction")}
                            value={localWriterReferenceInstruction}
                            onChange={(event) => {
                              setLocalWriterReferenceInstruction(event.target.value);
                              markDirty();
                            }}
                            placeholder={DEFAULT_WRITER_REFERENCE_INSTRUCTION}
                            rows={4}
                            className="min-h-[5rem] resize-y rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-2 text-xs text-[var(--foreground)] outline-none transition-colors placeholder:text-[var(--muted-foreground)]/45 focus:border-[var(--primary)]/50"
                          />
                        </div>
                      )}
                    </div>
                  )}
                  <EditorSwitchRow
                    label={localizeUi(
                      "ui.agents.agenteditor.attachMatchingCharacterAppearanceDescriptionsToImagePrompts",
                    )}
                    checked={localIncludeCharacterAppearance}
                    onChange={(checked) => {
                      setLocalIncludeCharacterAppearance(checked);
                      markDirty();
                    }}
                    description={localizeUi("ui.agents.agenteditor.addsOnlyMatchedVisibleNamesAsLinesLikeName")}
                  />
                </div>
              </FieldGroup>
            )}
          </EditorSection>
        )}

        {shown["budget"] && (
          <EditorSection id="budget">
            {!isStoryboardAgent && !isAvatarAgent && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.agentBudget")}
                icon={<Clock size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.controlsHowMuchRecentChatContextTheAgentReads")}
              >
                <div className="grid gap-3 @min-[40rem]:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
                      {localizeUi("ui.agents.agenteditor.contextSize")}
                    </label>
                    <div className="flex items-center gap-3">
                      <DraftNumberInput
                        min={1}
                        value={localContextSize === "" ? null : localContextSize}
                        allowEmpty
                        commitOnValidChange
                        onCommit={(next) => {
                          setLocalContextSize(next === null ? "" : next);
                          markDirty();
                        }}
                        placeholder={String(DEFAULT_AGENT_CONTEXT_SIZE)}
                        className="w-28 rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm tabular-nums ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                      />
                      <span className="text-[0.6875rem] text-[var(--muted-foreground)]">
                        {localizeUi("ui.agents.agenteditor.messages")}
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
                      {localizeUi("ui.agents.agenteditor.maxOutputTokens")}
                    </label>
                    <div className="flex items-center gap-3">
                      <DraftNumberInput
                        min={MIN_AGENT_MAX_TOKENS}
                        value={localMaxTokens === "" ? null : clampAgentMaxTokens(localMaxTokens)}
                        allowEmpty
                        commitOnValidChange
                        onCommit={(next) => {
                          setLocalMaxTokens(next === null ? "" : next);
                          markDirty();
                        }}
                        placeholder={String(DEFAULT_AGENT_MAX_TOKENS)}
                        className="w-32 rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm tabular-nums ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                      />
                      <span className="text-[0.6875rem] text-[var(--muted-foreground)]">
                        {localizeUi("ui.agents.agenteditor.tokens")}
                      </span>
                    </div>
                  </div>
                </div>
                <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.agents.agenteditor.eachAgentOnlySeesItsOwnContextSizeWhen")}
                </p>
                <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.agents.agenteditor.for8kLocalModelsTry")} {DEFAULT_AGENT_MAX_TOKENS.toLocaleString()}{" "}
                  {localizeUi("ui.agents.agenteditor.orLowerSoTheAgentPromptKeepsEnoughRoom")}
                </p>
              </FieldGroup>
            )}
          </EditorSection>
        )}

        {shown["package"] && (
          <EditorSection id="package">
            {isProseGuardianAgent && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.proseGuardianDefaults")}
                icon={<Shield size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.theseValuesFillTheProseGuardianPromptMacrosChat")}
              >
                <div className="grid gap-3 @3xl:grid-cols-2">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
                      {localizeUi("ui.agents.agenteditor.bannedWords")} {localizeUi("ui.agents.agenteditor.banned")}
                    </span>
                    <textarea
                      value={localProseGuardianBanned}
                      onChange={(e) => {
                        setLocalProseGuardianBanned(e.target.value);
                        markDirty();
                      }}
                      placeholder={DEFAULT_PROSE_GUARDIAN_BANNED_WORDS}
                      rows={3}
                      className="min-h-[5.5rem] resize-y rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
                      {localizeUi("ui.agents.agenteditor.preferInWriting")} {localizeUi("ui.agents.agenteditor.prefer")}
                    </span>
                    <textarea
                      value={localProseGuardianPrefer}
                      onChange={(e) => {
                        setLocalProseGuardianPrefer(e.target.value);
                        markDirty();
                      }}
                      placeholder={localizeUi("ui.agents.agenteditor.optionalStyleNotesPhrasesOrAuthorialPreferences")}
                      rows={3}
                      className="min-h-[5.5rem] resize-y rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                    />
                  </label>
                </div>
                <label className="mt-3 flex flex-col gap-1.5">
                  <span className="text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
                    {localizeUi("ui.agents.agenteditor.removeFromWriting")} {localizeUi("ui.agents.agenteditor.avoid")}
                  </span>
                  <textarea
                    value={localProseGuardianAvoid}
                    onChange={(e) => {
                      setLocalProseGuardianAvoid(e.target.value);
                      markDirty();
                    }}
                    placeholder={DEFAULT_PROSE_GUARDIAN_AVOID}
                    rows={4}
                    className="min-h-[6.5rem] resize-y rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                  />
                </label>
                <EditorSwitchRow
                  label={localizeUi("ui.agents.agenteditor.holdMessageUntilRewrite")}
                  checked={localProseGuardianHoldForRewrite}
                  onChange={() => {
                    setLocalProseGuardianHoldForRewrite((value) => !value);
                    markDirty();
                  }}
                  description={
                    localProseGuardianHoldForRewrite
                      ? localizeUi("ui.agents.agenteditor.showTheWorkingStateThenRevealTheRewrittenMessage")
                      : localizeUi("ui.agents.agenteditor.showTheOriginalResponseFirstThenReplaceItIf")
                  }
                  className="mt-3"
                />
              </FieldGroup>
            )}

            {isContinuityAgent && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.continuityCheckerDefaults")}
                icon={<ShieldCheck size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.chooseWhetherContinuityCheckerShouldHoldTheRawResponse")}
              >
                <EditorSwitchRow
                  label={localizeUi("ui.agents.agenteditor.holdMessageUntilRewrite")}
                  checked={localProseGuardianHoldForRewrite}
                  onChange={() => {
                    setLocalProseGuardianHoldForRewrite((value) => !value);
                    markDirty();
                  }}
                  description={
                    localProseGuardianHoldForRewrite
                      ? localizeUi("ui.agents.agenteditor.showTheWorkingStateThenRevealTheContinuityChecked")
                      : localizeUi("ui.agents.agenteditor.showTheOriginalResponseFirstThenReplaceItIf_24ec6c7")
                  }
                />
              </FieldGroup>
            )}

            {isHtmlAgent && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.immersiveHtmlDefaults")}
                icon={<FileText size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.chooseWhetherImmersiveHtmlShouldHoldTheRawResponse")}
              >
                <EditorSwitchRow
                  label={localizeUi("ui.agents.agenteditor.holdMessageUntilRewrite")}
                  checked={localProseGuardianHoldForRewrite}
                  onChange={() => {
                    setLocalProseGuardianHoldForRewrite((value) => !value);
                    markDirty();
                  }}
                  description={
                    localProseGuardianHoldForRewrite
                      ? localizeUi("ui.agents.agenteditor.showTheWorkingStateThenRevealTheHtmlEnhanced")
                      : localizeUi("ui.agents.agenteditor.showTheOriginalResponseFirstThenReplaceItIf_999fd64")
                  }
                />
              </FieldGroup>
            )}

            {isMusicAgent && (
              <FieldGroup
                label={localizeUi("settings.controls.musicPlayer.label")}
                icon={<Music size="0.875rem" className="text-[var(--muted-foreground)]" />}
                help={localizeUi("ui.agents.agenteditor.chooseWhichServiceMusicDjShouldUseForFuture")}
              >
                <div className="flex flex-col gap-2">
                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-1">
                    {musicProviderChoices.map((provider) => {
                      const active = localMusicProvider === provider;
                      const label = musicProviderLabel(provider);
                      return (
                        <button
                          key={provider}
                          type="button"
                          onClick={() => handleMusicProviderChange(provider)}
                          aria-pressed={active}
                          className={cn(
                            "rounded-md px-3 py-2 text-xs font-medium transition-all",
                            active
                              ? "bg-white/12 text-white shadow-sm"
                              : "text-white/45 hover:bg-white/8 hover:text-white/75",
                          )}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[0.625rem] text-white/40">
                    {localizeUi("ui.agents.agenteditor.visiblePlayer")} {musicProviderLabel(musicPlayerSource)}
                    {localizeUi("ui.agents.agenteditor.savedProvider")} {musicProviderLabel(localMusicProvider)}.
                  </p>
                </div>
              </FieldGroup>
            )}

            {/* Spotify Settings (only shown for Spotify agent) */}
            {isMusicAgent && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.spotifyConnection")}
                icon={<Music size="0.875rem" className="text-green-400" />}
                help={localizeUi("ui.agents.agenteditor.connectYourSpotifyAccountToLetThisAgentControl")}
              >
                <div className="space-y-3">
                  {/* Client ID input */}
                  <div>
                    <label className="block text-[0.6875rem] font-medium text-white/60 mb-1">
                      {localizeUi("ui.agents.agenteditor.spotifyClientId")}
                    </label>
                    <input
                      type="text"
                      value={localSpotifyClientId}
                      onChange={(e) => {
                        setLocalSpotifyClientId(e.target.value);
                        markDirty();
                      }}
                      placeholder={localizeUi("ui.agents.agenteditor.pasteYourSpotifyAppClientId")}
                      className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-white placeholder-white/30 outline-none focus:border-green-500/50 focus:ring-1 focus:ring-green-500/20 font-mono"
                    />
                  </div>

                  {/* Connection status & buttons */}
                  {spotifyStatus?.connected ? (
                    <div className="flex items-center gap-3">
                      <span className="flex items-center gap-1.5 rounded-lg bg-green-500/10 px-3 py-2 text-xs font-medium text-green-400">
                        <Check size="0.75rem" />
                        {spotifyStatus.expired
                          ? localizeUi("ui.agents.agenteditor.connectedTokenExpiredWillAutoRefresh")
                          : localizeUi("ui.agents.agenteditor.connectedToSpotify")}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!dbConfig?.id) return;
                          await fetch("/api/spotify/disconnect", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ agentId: dbConfig.id }),
                          });
                          setSpotifyStatus({
                            connected: false,
                            expired: false,
                            redirectUri: spotifyStatus?.redirectUri ?? null,
                          });
                          // Strip tokens from the cached agent row synchronously
                          // so a Save click racing with the pending refetch can't
                          // resurrect them via handleSave's preservation path.
                          qc.setQueryData<AgentConfigRow[] | undefined>(agentKeys.all, (rows) =>
                            rows?.map((row) => {
                              if (row.id !== dbConfig.id) return row;
                              const parsed: Record<string, unknown> =
                                typeof row.settings === "string"
                                  ? JSON.parse(row.settings)
                                  : ((row.settings as unknown as Record<string, unknown>) ?? {});
                              const {
                                spotifyAccessToken: _a,
                                spotifyRefreshToken: _b,
                                spotifyExpiresAt: _c,
                                spotifyScope: _d,
                                ...rest
                              } = parsed;
                              return { ...row, settings: JSON.stringify(rest) };
                            }),
                          );
                          await qc.invalidateQueries({ queryKey: agentKeys.all });
                        }}
                        className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/50 transition-colors hover:bg-[var(--marinara-app-accent-static)]/10 hover:text-[var(--marinara-app-accent-static)] hover:border-[var(--marinara-app-accent-static)]/20"
                      >
                        {localizeUi("ui.agents.agenteditor.disconnect")}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!localSpotifyClientId.trim() || !dbConfig?.id || spotifyConnecting}
                      onClick={async () => {
                        if (!localSpotifyClientId.trim() || !dbConfig?.id) return;
                        setSpotifyConnecting(true);
                        setSpotifyConnectError(null);
                        try {
                          // Save clientId first if dirty
                          if (dirty) {
                            await updateAgent.mutateAsync({
                              id: dbConfig.id,
                              settings: {
                                ...(dbConfig.settings
                                  ? typeof dbConfig.settings === "string"
                                    ? JSON.parse(dbConfig.settings as string)
                                    : dbConfig.settings
                                  : {}),
                                spotifyClientId: localSpotifyClientId,
                              },
                            });
                          }
                          const res = await fetch(
                            `/api/spotify/authorize?${new URLSearchParams({
                              clientId: localSpotifyClientId,
                              agentId: dbConfig.id,
                            })}`,
                          );
                          const data = await res.json().catch(() => ({}));
                          if (!res.ok || !data.authUrl) {
                            throw new Error(data.error ?? `Authorize request failed (${res.status})`);
                          }
                          window.open(data.authUrl, "_blank", "width=500,height=700");
                          // Clear any existing poll before starting a new one
                          if (spotifyPollRef.current) clearInterval(spotifyPollRef.current);
                          if (spotifyTimeoutRef.current) clearTimeout(spotifyTimeoutRef.current);
                          // Poll for connection status
                          spotifyPollRef.current = setInterval(async () => {
                            try {
                              const statusRes = await fetch(
                                `/api/spotify/status?agentId=${encodeURIComponent(dbConfig.id)}`,
                              );
                              const status = await statusRes.json();
                              if (status.connected) {
                                clearInterval(spotifyPollRef.current!);
                                spotifyPollRef.current = null;
                                if (spotifyTimeoutRef.current) {
                                  clearTimeout(spotifyTimeoutRef.current);
                                  spotifyTimeoutRef.current = null;
                                }
                                setSpotifyStatus({
                                  connected: true,
                                  expired: false,
                                  redirectUri: status.redirectUri ?? null,
                                });
                                setSpotifyConnecting(false);
                                setSpotifyPasteOpen(false);
                                setSpotifyPasteValue("");
                                setSpotifyPasteError(null);
                                // Refetch so the cached settings include the new
                                // tokens before any subsequent handleSave runs.
                                await qc.invalidateQueries({ queryKey: agentKeys.all });
                              }
                            } catch {
                              // keep polling
                            }
                          }, 2000);
                          // Stop polling after the server-side pendingAuth TTL
                          spotifyTimeoutRef.current = setTimeout(() => {
                            if (spotifyPollRef.current) {
                              clearInterval(spotifyPollRef.current);
                              spotifyPollRef.current = null;
                            }
                            spotifyTimeoutRef.current = null;
                            setSpotifyConnecting(false);
                          }, 10 * 60_000);
                        } catch (err) {
                          setSpotifyConnectError(err instanceof Error ? err.message : "Failed to start Spotify auth");
                          setSpotifyConnecting(false);
                        }
                      }}
                      className={cn(
                        "flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-medium transition-all",
                        localSpotifyClientId.trim() && dbConfig?.id
                          ? "bg-[#1DB954] text-white hover:bg-[#1ed760] active:scale-95"
                          : "bg-white/5 text-white/30 cursor-not-allowed",
                      )}
                    >
                      <Music size="0.875rem" />
                      {spotifyConnecting
                        ? localizeUi("ui.agents.agenteditor.waitingForAuthorization")
                        : localizeUi("ui.agents.agenteditor.connectSpotifyAccount")}
                    </button>
                  )}

                  {spotifyConnectError && !spotifyStatus?.connected && (
                    <p className="text-[0.6875rem] text-red-400/80">{spotifyConnectError}</p>
                  )}

                  {/* Paste-back fallback for installs where the browser can't reach the loopback callback. */}
                  {spotifyConnecting && !spotifyStatus?.connected && dbConfig?.id && (
                    <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3 text-[0.6875rem] text-white/50 space-y-2">
                      <button
                        type="button"
                        onClick={() => setSpotifyPasteOpen((v) => !v)}
                        className="text-white/60 hover:text-white/80 transition-colors text-left w-full"
                      >
                        {spotifyPasteOpen ? "▾" : "▸"}{" "}
                        {localizeUi("ui.agents.agenteditor.browserCouldnTReachTheCallback")}
                      </button>
                      {spotifyPasteOpen && (
                        <div className="space-y-2 pt-1">
                          <p className="text-white/40 leading-relaxed">
                            {localizeUi("ui.agents.agenteditor.ifYouReRunningMarinaraOnADifferentMachine")}{" "}
                            <code className="text-white/50">127.0.0.1</code>{" "}
                            {localizeUi("ui.agents.agenteditor.orHttpsCallbacksCopyTheFullUrlFromThe")}
                          </p>
                          <textarea
                            value={spotifyPasteValue}
                            onChange={(e) => {
                              setSpotifyPasteValue(e.target.value);
                              setSpotifyPasteError(null);
                            }}
                            rows={3}
                            placeholder={localizeUi("ui.agents.agenteditor.http1270017860ApiSpotifyCallback")}
                            className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[0.6875rem] text-white placeholder-white/20 outline-none focus:border-green-500/50 focus:ring-1 focus:ring-green-500/20 font-mono"
                          />
                          {spotifyPasteError && <p className="text-red-400/80 text-[0.625rem]">{spotifyPasteError}</p>}
                          <button
                            type="button"
                            disabled={!spotifyPasteValue.trim() || spotifyPasteSubmitting}
                            onClick={async () => {
                              if (!dbConfig?.id || !spotifyPasteValue.trim()) return;
                              setSpotifyPasteSubmitting(true);
                              setSpotifyPasteError(null);
                              try {
                                const res = await fetch("/api/spotify/exchange", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ callbackUrl: spotifyPasteValue.trim() }),
                                });
                                const data = await res.json().catch(() => ({}));
                                if (!res.ok || !data.success) {
                                  setSpotifyPasteError(data.error ?? `Request failed (${res.status})`);
                                } else {
                                  if (spotifyPollRef.current) {
                                    clearInterval(spotifyPollRef.current);
                                    spotifyPollRef.current = null;
                                  }
                                  if (spotifyTimeoutRef.current) {
                                    clearTimeout(spotifyTimeoutRef.current);
                                    spotifyTimeoutRef.current = null;
                                  }
                                  const statusRes = await fetch(
                                    `/api/spotify/status?agentId=${encodeURIComponent(dbConfig.id)}`,
                                  );
                                  const status = await statusRes.json().catch(() => null);
                                  setSpotifyStatus({
                                    connected: status?.connected ?? true,
                                    expired: status?.expired ?? false,
                                    redirectUri: status?.redirectUri ?? null,
                                  });
                                  setSpotifyConnecting(false);
                                  setSpotifyPasteOpen(false);
                                  setSpotifyPasteValue("");
                                  // Refetch so the cached settings include the
                                  // new tokens before any subsequent handleSave.
                                  await qc.invalidateQueries({ queryKey: agentKeys.all });
                                }
                              } catch (err) {
                                setSpotifyPasteError(err instanceof Error ? err.message : "Submission failed");
                              } finally {
                                setSpotifyPasteSubmitting(false);
                              }
                            }}
                            className={cn(
                              "rounded-lg px-3 py-1.5 text-[0.6875rem] font-medium transition-all",
                              spotifyPasteValue.trim() && !spotifyPasteSubmitting
                                ? "bg-[#1DB954] text-white hover:bg-[#1ed760] active:scale-95"
                                : "bg-white/5 text-white/30 cursor-not-allowed",
                            )}
                          >
                            {spotifyPasteSubmitting
                              ? localizeUi("ui.agents.agenteditor.submitting")
                              : localizeUi("ui.agents.agenteditor.completeConnection")}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Setup instructions */}
                  <div className="rounded-lg border border-green-500/10 bg-green-500/5 p-3 text-[0.6875rem] text-white/50 space-y-2">
                    <p className="font-medium text-green-400/80">{localizeUi("ui.agents.agenteditor.setup")}</p>
                    <ol className="list-decimal list-inside space-y-1 text-white/40">
                      <li>
                        {localizeUi("ui.agents.agenteditor.goToThe")}{" "}
                        <a
                          href="https://developer.spotify.com/dashboard"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-green-400 hover:underline inline-flex items-center gap-0.5"
                        >
                          {localizeUi("ui.agents.agenteditor.spotifyDeveloperDashboard")}{" "}
                          <ExternalLink size="0.5625rem" />
                        </a>
                      </li>
                      <li>{localizeUi("ui.agents.agenteditor.createANewAppSelectWebApi")}</li>
                      <li>
                        {localizeUi("ui.agents.agenteditor.inRedirectUrisAdd")}{" "}
                        <code className="text-white/50 select-all">
                          {spotifyStatus?.redirectUri ?? getDisplayedSpotifyRedirectUri()}
                        </code>
                      </li>
                      <li>
                        {localizeUi("ui.agents.agenteditor.copyThe")}{" "}
                        <strong>{localizeUi("ui.agents.agenteditor.clientId")}</strong>{" "}
                        {localizeUi("ui.agents.agenteditor.andPasteItAbove")}
                      </li>
                      <li>
                        {localizeUi("ui.agents.agenteditor.saveTheAgentThenClick")}{" "}
                        <strong>{localizeUi("ui.agents.agenteditor.connectSpotifyAccount")}</strong>
                      </li>
                    </ol>
                    <p className="text-[0.625rem] text-white/30 mt-1">
                      {localizeUi("ui.agents.agenteditor.requiresSpotifyPremiumTokensRefreshAutomaticallyNoNeedTo")}
                    </p>
                    <p className="text-[0.625rem] text-white/30 leading-relaxed">
                      {localizeUi("ui.agents.agenteditor.spotifyOnlyAccepts")}{" "}
                      <code className="text-white/40">{"https://"}</code>{" "}
                      {localizeUi("ui.agents.agenteditor.redirectUrisOrLoopback")}
                      <code className="text-white/40">{"http://127.0.0.1"}</code>
                      {localizeUi("ui.agents.agenteditor.ifYouReRunningMarinaraOnAnotherMachineOver")}{" "}
                      <code className="text-white/40">{"SPOTIFY_REDIRECT_URI"}</code>{" "}
                      {localizeUi("ui.agents.agenteditor.toYourHttpsUrl")}
                    </p>
                  </div>
                </div>
              </FieldGroup>
            )}

            {/* YouTube Settings (shown for Music DJ and legacy YouTube agent) */}
            {showsYoutubeSettings && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.youtubeConnection")}
                icon={<Music size="0.875rem" className="text-red-400" />}
                help={localizeUi("ui.agents.agenteditor.playsMoodMatchedMusicFromYoutubeInAnEmbedded")}
              >
                <div className="space-y-3">
                  <div>
                    <label className="block text-[0.6875rem] font-medium text-white/60 mb-1">
                      {localizeUi("ui.agents.agenteditor.youtubeDataApiKey")}
                    </label>
                    <input
                      type="password"
                      value={localYoutubeApiKey}
                      onChange={(e) => {
                        setLocalYoutubeApiKey(e.target.value);
                        setYoutubeError(null);
                      }}
                      placeholder={
                        youtubeConfigured
                          ? localizeUi("ui.agents.agenteditor.keyConfiguredPasteANewOneToReplace")
                          : localizeUi("ui.agents.agenteditor.pasteYourYoutubeDataApiKeyAiza")
                      }
                      className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-white placeholder-white/30 outline-none focus:border-red-500/50 focus:ring-1 focus:ring-red-500/20 font-mono"
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={youtubeSaving || !localYoutubeApiKey.trim()}
                      onClick={async () => {
                        setYoutubeSaving(true);
                        setYoutubeError(null);
                        try {
                          // agentId is optional — the server creates the built-in Music DJ
                          // config if it doesn't exist yet, so the user never has to hit the
                          // top-right Save first.
                          const res = await fetch("/api/youtube/save-key", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ agentId: dbConfig?.id, apiKey: localYoutubeApiKey.trim() }),
                          });
                          if (!res.ok) {
                            const data = await res.json().catch(() => ({}));
                            throw new Error(data.error ?? `Save failed (${res.status})`);
                          }
                          setYoutubeConfigured(true);
                          setLocalYoutubeApiKey("");
                          // Refresh the agent list so dbConfig (the new/updated config row) populates.
                          qc.invalidateQueries({ queryKey: agentKeys.all });
                        } catch (err) {
                          setYoutubeError(err instanceof Error ? err.message : "Save failed");
                        } finally {
                          setYoutubeSaving(false);
                        }
                      }}
                      className="rounded-lg bg-red-500/15 px-3 py-2 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {youtubeSaving
                        ? localizeUi("chat.settings.inlineEditor.saving")
                        : youtubeConfigured
                          ? localizeUi("ui.agents.agenteditor.updateKey")
                          : localizeUi("ui.agents.agenteditor.saveKey")}
                    </button>

                    {youtubeConfigured && (
                      <>
                        <span className="flex items-center gap-1.5 rounded-lg bg-green-500/10 px-3 py-2 text-xs font-medium text-green-400">
                          <Check size="0.75rem" />
                          {localizeUi("ui.agents.agenteditor.apiKeyConfigured")}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!dbConfig?.id) return;
                            await fetch("/api/youtube/disconnect", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ agentId: dbConfig.id }),
                            });
                            setYoutubeConfigured(false);
                          }}
                          className="text-xs text-white/50 hover:text-[var(--marinara-app-accent-static)]"
                        >
                          {localizeUi("settings.notifications.customSound.actions.remove")}
                        </button>
                      </>
                    )}
                  </div>

                  {youtubeError && <p className="text-[0.6875rem] text-red-400">{youtubeError}</p>}

                  <div className="rounded-lg bg-white/5 p-3 text-[0.6875rem] text-white/50 leading-relaxed">
                    <p className="mb-1 font-medium text-white/60">
                      {localizeUi("ui.agents.agenteditor.howToGetAFreeKey")}
                    </p>
                    <ol className="ml-4 list-decimal space-y-1">
                      <li>
                        {localizeUi("ui.agents.agenteditor.openThe")}{" "}
                        <a
                          href="https://console.cloud.google.com/apis/library/youtube.googleapis.com"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-red-400 hover:underline inline-flex items-center gap-0.5"
                        >
                          {localizeUi("ui.agents.agenteditor.googleCloudConsole")} <ExternalLink size="0.5625rem" />
                        </a>{" "}
                        {localizeUi("ui.agents.agenteditor.andCreateOrPickAProject")}
                      </li>
                      <li>
                        {localizeUi("ui.agents.agenteditor.enableThe")}{" "}
                        <strong>{localizeUi("ui.agents.agenteditor.youtubeDataApiV3")}</strong>.
                      </li>
                      <li>
                        {localizeUi("ui.agents.agenteditor.goTo")}{" "}
                        <strong>{localizeUi("ui.agents.agenteditor.credentialsCreateCredentialsApiKey")}</strong>
                        {localizeUi("ui.agents.agenteditor.thenPasteItAbove")}
                      </li>
                      <li>
                        {localizeUi("ui.agents.agenteditor.leaveTheKey")}{" "}
                        <strong>{localizeUi("ui.agents.agenteditor.unrestricted")}</strong>
                        {localizeUi("ui.agents.agenteditor.orRestrictItOnlyBy")}{" "}
                        <em>{localizeUi("ui.agents.agenteditor.api")}</em>{" "}
                        {localizeUi("ui.agents.agenteditor.youtubeDataApiV3NotByHttpReferrerSearch")}
                      </li>
                    </ol>
                    <p className="mt-1 text-[0.625rem] text-white/30">
                      {localizeUi("ui.agents.agenteditor.theFreeQuota100SearchesDayIsPlentyFor")}
                    </p>
                  </div>
                </div>
              </FieldGroup>
            )}

            {isMusicAgent && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.customMusicLibrary")}
                icon={<FolderOpen size="0.875rem" className="text-[var(--muted-foreground)]" />}
                help={localizeUi("ui.agents.agenteditor.chooseWhereTheCustomMusicDjLooksForLocal")}
              >
                <div className="space-y-3">
                  <EditorSwitchRow
                    label={localizeUi("ui.agents.agenteditor.useGameAssetsMusicFolder")}
                    checked={localCustomMusicSource === "game-assets"}
                    onChange={(checked) => {
                      setLocalCustomMusicSource(checked ? "game-assets" : "folder");
                      markDirty();
                    }}
                    description={
                      localCustomMusicSource === "game-assets"
                        ? localizeUi("ui.agents.agenteditor.customModeWillSearchAudioUploadedToGameAssets")
                        : localizeUi("ui.agents.agenteditor.customModeWillSearchTheFolderSelectedFromThis")
                    }
                  />

                  {localCustomMusicSource === "game-assets" ? (
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                      <label className="mb-1 block text-[0.6875rem] font-medium text-white/60">
                        {localizeUi("ui.agents.agenteditor.gameAssetsMusicFolder")}
                      </label>
                      <div className="flex flex-col gap-2 @min-[40rem]:flex-row">
                        <input
                          type="text"
                          value={localCustomMusicFolder}
                          onChange={(event) => {
                            setLocalCustomMusicFolder(event.target.value);
                            markDirty();
                          }}
                          onBlur={() =>
                            setLocalCustomMusicFolder((current) => normalizeCustomMusicFolderInput(current))
                          }
                          placeholder={localizeUi("ui.agents.agenteditor.music")}
                          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2 font-mono text-xs text-white outline-none placeholder-white/30 focus:border-[var(--primary)]/50 focus:ring-1 focus:ring-[var(--primary)]/20"
                        />
                        <button
                          type="button"
                          onClick={handleOpenCustomMusicFolder}
                          className="mari-editor-action mari-editor-action--secondary inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold"
                        >
                          <ExternalLink size="0.8rem" />
                          {localizeUi("ui.agents.agenteditor.openFolder")}
                        </button>
                      </div>
                      <p className="mt-2 text-[0.625rem] leading-relaxed text-white/40">
                        <Trans
                          i18nKey="ui.agents.agenteditor.gameAssetsMusicFolderGuidance"
                          components={{
                            folder: <code />,
                            subfolder: <code />,
                          }}
                        />
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                      <label className="mb-1 block text-[0.6875rem] font-medium text-white/60">
                        {localizeUi("ui.agents.agenteditor.defaultMusicFolderOnThisDevice")}
                      </label>
                      <div className="flex flex-col gap-2 @min-[40rem]:flex-row">
                        <input
                          type="text"
                          value={localCustomMusicExternalFolder}
                          onChange={(event) => {
                            setLocalCustomMusicExternalFolder(event.target.value);
                            markDirty();
                          }}
                          onBlur={() =>
                            setLocalCustomMusicExternalFolder((current) => normalizeExternalMusicFolderInput(current))
                          }
                          placeholder={localizeUi("ui.agents.agenteditor.noFolderSelected")}
                          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2 font-mono text-xs text-white outline-none placeholder-white/30"
                        />
                        <button
                          type="button"
                          onClick={handleSelectCustomMusicFolder}
                          className="mari-editor-action mari-editor-action--secondary inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold"
                        >
                          <FolderOpen size="0.8rem" />
                          {localizeUi("ui.agents.agenteditor.selectFolder")}
                        </button>
                      </div>
                      <p className="mt-2 text-[0.625rem] leading-relaxed text-white/40">
                        {localizeUi("ui.agents.agenteditor.theFolderPickerOpensOnTheDeviceRunningMarinara")}
                      </p>
                    </div>
                  )}
                </div>
              </FieldGroup>
            )}

            {isStoryboardAgent && (
              <FieldGroup
                label={localizeUi("ui.agents.storyboard.settings")}
                icon={<ImageIcon size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.storyboard.settingsDescription")}
              >
                <StoryboardAgentSettingsPanel
                  settings={localStoryboardSettings}
                  defaults={storyboardDefaultSettings}
                  plannerPrompt={localPrompt}
                  defaultPlannerPrompt={defaultPrompt ?? ""}
                  plannerTemplates={localPromptTemplates}
                  onChange={setLocalStoryboardSettings}
                  onPlannerPromptChange={setLocalPrompt}
                  onPlannerTemplatesChange={setLocalPromptTemplates}
                  onDirty={markDirty}
                />
              </FieldGroup>
            )}

            {/* Wardrobe: trackers that change the chat's outfits (#10134), Persona Stats the persona's (#10465) */}
            {isWardrobeAgent && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.wardrobe")}
                icon={<Shirt size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi(
                  isWardrobePersonaAgent
                    ? "ui.agents.agenteditor.wardrobeHelpPersona"
                    : "ui.agents.agenteditor.wardrobeHelp",
                )}
              >
                <EditorSwitchRow
                  label={localizeUi("ui.agents.agenteditor.changeOutfitsFromStory")}
                  description={localizeUi(
                    isWardrobePersonaAgent
                      ? "ui.agents.agenteditor.changeOutfitsFromStoryPersonaDescription"
                      : "ui.agents.agenteditor.changeOutfitsFromStoryDescription",
                  )}
                  checked={localChangeOutfitsFromStory}
                  onChange={(checked) => {
                    setLocalChangeOutfitsFromStory(checked);
                    markDirty();
                  }}
                />
                {(localChangeOutfitsFromStory || localWardrobeInstruction.trim()) && (
                  <div className="grid gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-[var(--foreground)]">
                        {localizeUi("ui.agents.agenteditor.wardrobeInstruction")}
                      </span>
                      {isCustomTrackerWardrobeInstruction(localWardrobeInstruction, defaultWardrobeInstruction) ? (
                        <span className="flex items-center gap-1 rounded-lg bg-[var(--primary)]/10 px-2 py-0.5 text-[0.625rem] font-medium text-[var(--primary)]">
                          <FileText size="0.625rem" /> {localizeUi("ui.agents.agenteditor.customOverride")}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 rounded-lg bg-[var(--background)] px-2 py-0.5 text-[0.625rem] font-medium text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                          <Check size="0.625rem" /> {localizeUi("ui.agents.agenteditor.usingBuiltInDefault")}
                        </span>
                      )}
                      <div className="flex-1" />
                      <button
                        type="button"
                        onClick={() => {
                          setLocalWardrobeInstruction(
                            localWardrobeInstruction.trim() ? "" : defaultWardrobeInstruction,
                          );
                          markDirty();
                        }}
                        className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                      >
                        {localWardrobeInstruction.trim() ? (
                          <>
                            <RotateCcw size="0.625rem" /> {localizeUi("ui.agents.agenteditor.resetToDefault")}
                          </>
                        ) : (
                          <>
                            <FileText size="0.625rem" /> {localizeUi("ui.agents.agenteditor.copyDefaultToEdit")}
                          </>
                        )}
                      </button>
                    </div>
                    <textarea
                      aria-label={localizeUi("ui.agents.agenteditor.wardrobeInstruction")}
                      value={localWardrobeInstruction}
                      onChange={(event) => {
                        setLocalWardrobeInstruction(event.target.value);
                        markDirty();
                      }}
                      placeholder={defaultWardrobeInstruction}
                      rows={5}
                      className="min-h-[6rem] resize-y rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-2 font-mono text-xs text-[var(--foreground)] outline-none transition-colors placeholder:text-[var(--muted-foreground)]/45 focus:border-[var(--primary)]/50"
                    />
                  </div>
                )}
              </FieldGroup>
            )}

            {/* ── NPC Avatar Generation (Character Tracker only) ── */}
            {(agentDetailId === "character-tracker" || dbConfig?.type === "character-tracker") && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.autoGenerateNpcAvatars")}
                icon={<Sparkles size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi(
                  "ui.agents.agenteditor.whenEnabledTheCharacterTrackerWillAutomaticallyGeneratePortrait",
                )}
              >
                <EditorSwitchRow
                  label={localizeUi("ui.agents.agenteditor.generateAvatarPortraitsForNewNpcs")}
                  checked={localAutoGenerateAvatars}
                  onChange={(checked) => {
                    setLocalAutoGenerateAvatars(checked);
                    markDirty();
                  }}
                />
                {localAutoGenerateAvatars && (
                  <EditorSwitchRow
                    label={localizeUi("ui.agents.agenteditor.includeOutfitInNpcPortraits")}
                    description={localizeUi("ui.agents.agenteditor.includeOutfitInNpcPortraitsDescription")}
                    checked={localIncludeOutfitInAvatars}
                    onChange={(checked) => {
                      setLocalIncludeOutfitInAvatars(checked);
                      markDirty();
                    }}
                  />
                )}
                {localAutoGenerateAvatars && (
                  <EditorSwitchRow
                    label={localizeUi("ui.agents.agenteditor.useCardReferenceInPortraits")}
                    description={localizeUi("ui.agents.agenteditor.useCardReferenceInPortraitsDescription")}
                    checked={localUseCardReferenceInPortraits}
                    onChange={(checked) => {
                      setLocalUseCardReferenceInPortraits(checked);
                      markDirty();
                    }}
                  />
                )}
                <div className="grid gap-2">
                  <EditorSwitchRow
                    label={localizeUi("ui.agents.agenteditor.rewritePortraitPrompts")}
                    description={localizeUi("ui.agents.agenteditor.rewritePortraitPromptsDescription")}
                    checked={localRewritePortraitPrompts}
                    onChange={(checked) => {
                      setLocalRewritePortraitPrompts(checked);
                      markDirty();
                    }}
                  />
                  {showPortraitRewritePromptEditor && (
                    <div className="grid gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-medium text-[var(--foreground)]">
                          {localizeUi("ui.agents.agenteditor.portraitRewritePrompt")}
                        </span>
                        {hasCustomPortraitRewritePrompt ? (
                          <span className="flex items-center gap-1 rounded-lg bg-[var(--primary)]/10 px-2 py-0.5 text-[0.625rem] font-medium text-[var(--primary)]">
                            <FileText size="0.625rem" /> {localizeUi("ui.agents.agenteditor.customOverride")}
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 rounded-lg bg-[var(--background)] px-2 py-0.5 text-[0.625rem] font-medium text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                            <Check size="0.625rem" /> {localizeUi("ui.agents.agenteditor.usingBuiltInDefault")}
                          </span>
                        )}
                        <div className="flex-1" />
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditingPortraitRewritePrompt) {
                              setPortraitRewritePromptDraft("");
                              setEditingPortraitRewritePrompt(false);
                            } else {
                              setPortraitRewritePromptDraft(DEFAULT_TRACKER_PORTRAIT_REWRITE_PROMPT);
                              setEditingPortraitRewritePrompt(true);
                            }
                            markDirty();
                          }}
                          className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                        >
                          {isEditingPortraitRewritePrompt ? (
                            <>
                              <RotateCcw size="0.625rem" /> {localizeUi("ui.agents.agenteditor.resetToDefault")}
                            </>
                          ) : (
                            <>
                              <FileText size="0.625rem" /> {localizeUi("ui.agents.agenteditor.copyDefaultToEdit")}
                            </>
                          )}
                        </button>
                      </div>
                      {isEditingPortraitRewritePrompt ? (
                        <textarea
                          aria-label={localizeUi("ui.agents.agenteditor.portraitRewritePrompt")}
                          value={localPortraitRewritePrompt}
                          onChange={(event) => {
                            setPortraitRewritePromptDraft(event.target.value);
                            markDirty();
                          }}
                          placeholder={DEFAULT_TRACKER_PORTRAIT_REWRITE_PROMPT}
                          rows={7}
                          className="min-h-[7rem] w-full resize-y rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-2 font-mono text-xs leading-relaxed text-[var(--foreground)] outline-none transition-colors placeholder:text-[var(--muted-foreground)]/45 focus:border-[var(--primary)]/50"
                        />
                      ) : (
                        <pre className="w-full max-h-48 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-2 font-mono text-xs leading-relaxed text-[var(--muted-foreground)] whitespace-pre-wrap">
                          {DEFAULT_TRACKER_PORTRAIT_REWRITE_PROMPT}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
                {localAutoGenerateAvatars && (
                  <div className="mt-2">
                    <label className="block text-xs text-[var(--muted-foreground)] mb-1">
                      {localizeUi("ui.agents.agenteditor.imageGenerationConnection")}
                    </label>
                    <ConnectionSelect
                      job={localizeUi("connections.picker.job.agentImages")}
                      kind="image"
                      value={localImageConnectionId || null}
                      onChange={(id) => {
                        setLocalImageConnectionId(id ?? "");
                        markDirty();
                      }}
                      defaultLabel={localizeUi("ui.agents.agenteditor.noneSelectAConnection")}
                      inherits="main"
                      className="rounded-xl px-3 py-2.5 text-sm"
                    />
                  </div>
                )}
              </FieldGroup>
            )}
          </EditorSection>
        )}

        {shown["widgets"] && (
          <EditorSection id="widgets">
            {(isCustomAgent || isNewCustomAgent) && (
              <FieldGroup
                label={localizeUi("ui.agents.agenteditor.homeWidgets")}
                icon={<Layers size="0.875rem" className="text-[var(--primary)]" />}
                help={localizeUi("ui.agents.agenteditor.homeWidgetsHelp")}
              >
                <div className="space-y-3">
                  {localHomeWidgets.map((widget, index) => (
                    <div key={widget.id} className="space-y-2 rounded-xl border border-[var(--border)] p-3">
                      <div className="flex gap-2">
                        <input
                          className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 py-1"
                          aria-label={localizeUi("ui.agents.agenteditor.homeWidgetTitle")}
                          value={widget.title}
                          maxLength={80}
                          onChange={(event) => {
                            setLocalHomeWidgets((widgets) =>
                              widgets.map((item) =>
                                item.id === widget.id ? { ...item, title: event.target.value } : item,
                              ),
                            );
                            markDirty();
                          }}
                        />
                        <button
                          type="button"
                          aria-label={localizeUi("ui.agents.agenteditor.removeHomeWidget", { title: widget.title })}
                          onClick={() => {
                            setLocalHomeWidgets((widgets) => widgets.filter((item) => item.id !== widget.id));
                            markDirty();
                          }}
                        >
                          <Trash2 size="1rem" />
                        </button>
                      </div>
                      <input
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 py-1"
                        aria-label={localizeUi("ui.agents.agenteditor.homeWidgetDescription")}
                        value={widget.description}
                        maxLength={240}
                        onChange={(event) => {
                          setLocalHomeWidgets((widgets) =>
                            widgets.map((item) =>
                              item.id === widget.id ? { ...item, description: event.target.value } : item,
                            ),
                          );
                          markDirty();
                        }}
                      />
                      <div className="flex items-center gap-2 text-xs">
                        <label htmlFor={`home-widget-size-${widget.id}`}>
                          {localizeUi("ui.agents.agenteditor.homeWidgetSize")}
                        </label>
                        <Select
                          id={`home-widget-size-${widget.id}`}
                          label={localizeUi("ui.agents.agenteditor.homeWidgetSize")}
                          value={widget.size}
                          onChange={(next) => {
                            setLocalHomeWidgets((widgets) =>
                              widgets.map((item) => (item.id === widget.id ? { ...item, size: next } : item)),
                            );
                            markDirty();
                          }}
                          className="min-h-11 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 py-1"
                          options={[
                            { value: "compact", label: localizeUi("ui.agents.agenteditor.homeWidgetCompact") },
                            { value: "large", label: localizeUi("ui.agents.agenteditor.homeWidgetLarge") },
                          ]}
                        />
                      </div>
                      <span className="sr-only">{index + 1}</span>
                    </div>
                  ))}
                  {localHomeWidgets.length < 3 && (
                    <button
                      type="button"
                      className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs"
                      onClick={() => {
                        setLocalHomeWidgets((widgets) => [
                          ...widgets,
                          {
                            id: createCustomAgentType("widget"),
                            title: localizeUi("ui.agents.agenteditor.newHomeWidget"),
                            description: "",
                            size: "compact",
                          },
                        ]);
                        markDirty();
                      }}
                    >
                      <Plus size="0.875rem" className="mr-1 inline" />
                      {localizeUi("ui.agents.agenteditor.addHomeWidget")}
                    </button>
                  )}
                </div>
              </FieldGroup>
            )}
          </EditorSection>
        )}
      </EditorShell>
    </div>
  );
}

// Shared Components

function EditorSwitchRow({
  label,
  description,
  checked,
  onChange,
  disabled = false,
  className,
  labelClassName,
}: {
  label: React.ReactNode;
  description?: React.ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  labelClassName?: string;
}) {
  return (
    <SettingsSwitch
      label={label}
      description={description}
      checked={checked}
      onChange={onChange}
      disabled={disabled}
      labelPosition="start"
      className={cn(
        "w-full items-start justify-between rounded-xl p-3 text-left text-xs ring-1",
        checked
          ? "bg-[var(--primary)]/10 text-[var(--foreground)] ring-[var(--primary)]/40"
          : "bg-[var(--secondary)]/55 text-[var(--muted-foreground)] ring-[var(--border)]",
        !disabled && !checked && "hover:bg-[var(--accent)]",
        disabled && "opacity-45",
        className,
      )}
      labelClassName={cn("text-xs [&>span:first-child]:font-semibold", labelClassName)}
    />
  );
}

/**
 * A context source with a three-way choice whose first option is off: Characters and Persona (Off, Full card,
 * Public Face, #9426) and Activated lorebook entries (Off, Before chat, After chat, #10162).
 */
function AgentSourceChoiceRow<T extends string>({
  label,
  description,
  value,
  options,
  onChange,
}: {
  label: string;
  description: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (mode: T) => void;
}) {
  return (
    <div
      className={cn(
        "flex w-full flex-col gap-2 rounded-xl p-3 text-left text-xs ring-1",
        value === options[0]?.value
          ? "bg-[var(--secondary)]/55 text-[var(--muted-foreground)] ring-[var(--border)]"
          : "bg-[var(--primary)]/10 text-[var(--foreground)] ring-[var(--primary)]/40",
      )}
    >
      {/* Same label and description styles as the switch rows beside it (SettingsSwitch). */}
      <div className="flex flex-col">
        <span className="font-semibold">{label}</span>
        <span className="mt-0.5 block text-[0.625rem] leading-relaxed text-[var(--marinara-chat-chrome-panel-muted)]">
          {description}
        </span>
      </div>
      <CommandCenterSegmentedChoice<T> value={value} label={label} onValueChange={onChange} options={options} />
    </div>
  );
}

const TRACKER_DATA_PICK_EXCLUDED_AGENT_TYPES: readonly string[] = [
  ...BUILT_IN_TRACKER_AGENT_TYPES,
  "knowledge-retrieval",
  "spotify",
];

type TrackerDataMode = "off" | "all" | "pick";

/**
 * Tracker Data as a three-way choice like the Characters and Persona rows (#9426): Off, All
 * sections, or Pick sections with a toggle per section (#9745).
 */
function TrackerDataSourceRow({
  label,
  description,
  enabled,
  sections,
  onChange,
}: {
  label: string;
  description: string;
  enabled: boolean;
  sections: AgentTrackerDataSection[] | null;
  onChange: (enabled: boolean, sections: AgentTrackerDataSection[] | null) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const mode: TrackerDataMode = !enabled ? "off" : sections ? "pick" : "all";
  const toggleSection = (section: AgentTrackerDataSection) => {
    const current = sections ?? [];
    const next = current.includes(section) ? current.filter((entry) => entry !== section) : [...current, section];
    // At least one section stays picked; clearing the last one would read as All sections.
    if (next.length === 0) return;
    onChange(
      true,
      AGENT_TRACKER_DATA_SECTIONS.filter((entry) => next.includes(entry)),
    );
  };
  return (
    <div
      className={cn(
        "flex w-full flex-col gap-2 rounded-xl p-3 text-left text-xs ring-1",
        mode === "off"
          ? "bg-[var(--secondary)]/55 text-[var(--muted-foreground)] ring-[var(--border)]"
          : "bg-[var(--primary)]/10 text-[var(--foreground)] ring-[var(--primary)]/40",
      )}
    >
      {/* Same label and description styles as the Characters and Persona rows . */}
      <div className="flex flex-col">
        <span className="font-semibold">{label}</span>
        <span className="mt-0.5 block text-[0.625rem] leading-relaxed text-[var(--marinara-chat-chrome-panel-muted)]">
          {description}
        </span>
      </div>
      <CommandCenterSegmentedChoice<TrackerDataMode>
        value={mode}
        label={label}
        onValueChange={(next) => {
          if (next === "off") onChange(false, sections);
          else if (next === "all") onChange(true, null);
          else onChange(true, sections ?? ["scene"]);
        }}
        options={[
          { value: "off", label: localizeUi("ui.agents.agenteditor.trackerDataMode.off") },
          { value: "all", label: localizeUi("ui.agents.agenteditor.trackerDataMode.all") },
          { value: "pick", label: localizeUi("ui.agents.agenteditor.trackerDataMode.pick") },
        ]}
      />
      {mode === "pick" && <TrackerDataSectionsField sections={sections ?? []} onToggle={toggleSection} />}
    </div>
  );
}

const TRACKER_DATA_SECTION_LABELS: Record<AgentTrackerDataSection, string> = {
  scene: "ui.agents.agenteditor.trackerDataSection.scene",
  world: "ui.agents.agenteditor.trackerDataSection.world",
  characters: "ui.agents.agenteditor.trackerDataSection.characters",
  persona: "ui.agents.agenteditor.trackerDataSection.persona",
  quests: "ui.agents.agenteditor.trackerDataSection.quests",
  customFields: "ui.agents.agenteditor.trackerDataSection.customFields",
  inventory: "ui.agents.agenteditor.trackerDataSection.inventory",
};

const TRACKER_DATA_SECTION_HINTS: Record<AgentTrackerDataSection, string> = {
  scene: "ui.agents.agenteditor.trackerDataSectionHint.scene",
  world: "ui.agents.agenteditor.trackerDataSectionHint.world",
  characters: "ui.agents.agenteditor.trackerDataSectionHint.characters",
  persona: "ui.agents.agenteditor.trackerDataSectionHint.persona",
  quests: "ui.agents.agenteditor.trackerDataSectionHint.quests",
  customFields: "ui.agents.agenteditor.trackerDataSectionHint.customFields",
  inventory: "ui.agents.agenteditor.trackerDataSectionHint.inventory",
};

/**
 * The picked sections as a field that opens the shared picker window (a popover on desktop, a
 * sheet on a phone), like Select; rows toggle and the window stays open while picking.
 */
function TrackerDataSectionsField({
  sections,
  onToggle,
}: {
  sections: readonly AgentTrackerDataSection[];
  onToggle: (section: AgentTrackerDataSection) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { open, triggerRef, close, toggle } = useFieldWindow(false);
  const label = localizeUi("ui.agents.agenteditor.trackerDataSections");
  const summary = AGENT_TRACKER_DATA_SECTIONS.filter((section) => sections.includes(section))
    .map((section) => localizeUi(TRACKER_DATA_SECTION_LABELS[section]))
    .join(", ");
  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={toggle}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 py-1 text-left text-xs text-[var(--foreground)]"
      >
        <span className="min-w-0 flex-1 truncate">{summary}</span>
        <PickerChevron open={open} />
      </button>
      {open && (
        <PickerWindow title={label} anchorRef={triggerRef} onClose={close} hug>
          <PickerFolderList
            items={AGENT_TRACKER_DATA_SECTIONS.map((section) => ({
              id: section,
              label: localizeUi(TRACKER_DATA_SECTION_LABELS[section]),
              subtitle: localizeUi(TRACKER_DATA_SECTION_HINTS[section]),
            }))}
            folders={[]}
            selectedIds={sections}
            multiple
            onToggle={(id) => onToggle(id as AgentTrackerDataSection)}
            searchable={false}
            listLabel={label}
            searchLabel={localizeUi("ui.select.search")}
            emptyLabel={localizeUi("ui.select.empty")}
            noMatchesLabel={localizeUi("ui.select.noMatches")}
          />
        </PickerWindow>
      )}
    </>
  );
}

function ToolCard({
  tool,
  enabled,
  onToggle,
  isCustom,
}: {
  tool: ToolDefinition;
  enabled: boolean;
  onToggle: (name: string) => void;
  isCustom?: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  const [expanded, setExpanded] = useState(false);
  const params = tool.parameters.properties ?? {};
  const required = tool.parameters.required ?? [];

  return (
    <div
      className={cn(
        "rounded-xl ring-1 overflow-hidden transition-all",
        enabled ? "ring-[var(--primary)]/50 bg-[var(--primary)]/5" : "ring-[var(--border)] bg-[var(--card)]",
      )}
    >
      <div className="flex w-full items-center gap-2.5 px-3 py-2.5">
        <SettingsSwitch
          ariaLabel={`${enabled ? "Disable" : "Enable"} ${tool.name}`}
          checked={enabled}
          onChange={() => onToggle(tool.name)}
          className="shrink-0 p-0 hover:bg-transparent"
        />
        <button
          onClick={() => setExpanded(!expanded)}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left hover:opacity-80 transition-opacity"
        >
          <div
            className={cn(
              "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg",
              isCustom
                ? "bg-[var(--primary)]/15 text-[var(--primary)]"
                : "bg-[var(--muted)]/15 text-[var(--muted-foreground)]",
            )}
          >
            <Wrench size="0.75rem" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold font-mono text-[var(--foreground)]">
              {tool.name}
              {isCustom && (
                <span className="ml-1.5 text-[0.5625rem] font-normal text-[var(--primary)]">
                  {localizeUi("ui.agents.toolcard.custom")}
                </span>
              )}
            </p>
            <p className="text-[0.625rem] text-[var(--muted-foreground)] truncate">{tool.description}</p>
          </div>
          <span className="text-[0.625rem] text-[var(--muted-foreground)]">{expanded ? "▲" : "▼"}</span>
        </button>
      </div>
      {expanded && (
        <div className="border-t border-[var(--border)] px-3 py-2.5 space-y-1.5">
          <p className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
            {localizeUi("ui.agents.toolcard.parameters")}
          </p>
          {Object.entries(params).map(([name, prop]) => {
            const p = prop as { type?: string; description?: string; enum?: string[] };
            const isRequired = required.includes(name);
            return (
              <div key={name} className="flex items-start gap-2 text-[0.6875rem]">
                <code className="shrink-0 rounded bg-[var(--secondary)] px-1.5 py-0.5 font-mono text-[0.625rem] text-[var(--foreground)]">
                  {name}
                  {isRequired && <span className="text-red-400">*</span>}
                </code>
                <span className="text-[var(--muted-foreground)]">
                  <span className="text-[var(--primary)]">{p.type}</span>
                  {p.description && ` — ${p.description}`}
                  {p.enum && <span className="ml-1 text-[0.625rem]">[{p.enum.join(", ")}]</span>}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
