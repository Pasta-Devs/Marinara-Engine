import { getChatCharacterIds } from "../../lib/chat-macros";
import { withChatPersona, mergeCardsById } from "../../lib/chat-cards";
import { useCardsByIds } from "../../hooks/use-chat-cards";
import { useState, useMemo, useCallback, useEffect, useId, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import {
  ChevronRight,
  Loader2,
  Plug,
  Check,
  Plus,
  Search,
  MessageCircle,
  X,
  Users,
  Bot,
  UserRound,
  Sparkles,
  Feather,
  RotateCcw,
  Dices,
  UserPlus,
} from "lucide-react";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { LorebookListField, PresetPickerField, type LibraryLorebook, type LibraryPreset } from "../ui/LibraryPickers";
import { ProfilePickerField } from "./ProfilePickerField";
import { Select } from "../ui/Select";
import { advanceChatSetupDraft } from "../../lib/chat-setup-draft";
import { newChatName } from "../../lib/chat-naming";
import { useDiscardNewChatSetup } from "../../hooks/use-discard-new-chat-setup";
import {
  askLeaveSetup,
  discardUnfinishedSetup,
  isSetupKeptForLater,
  isUnfinishedSetup,
  keepSetupForLater,
  registerSetupInputProbe,
} from "../../hooks/use-setup-drafts";
import { useConnections, useModelParameterCapabilities } from "../../hooks/use-connections";
import { usePresets, usePresetFull, useDefaultPreset } from "../../hooks/use-presets";
import { useCharacters, usePersona, usePersonas } from "../../hooks/use-characters";
import { useLorebooks } from "../../hooks/use-lorebooks";
import {
  useUpdateChat,
  useUpdateChatMetadata,
  useCreateMessage,
  chatKeys,
  conversationStatusKeys,
} from "../../hooks/use-chats";
import { useChatPresets, useApplyChatPreset, useIsApplyingChatPreset } from "../../hooks/use-chat-presets";
import { nextWizardApplyHold, type WizardApplyHold } from "../../lib/chat-preset-apply";
import { useAgentConfigs, useCreateAgent, useUpdateAgent, type AgentConfigRow } from "../../hooks/use-agents";
import {
  useCapabilityAgentRegistry,
  useCapabilityCatalog,
  usePackageTurnGameCommands,
} from "../../hooks/use-capability-packages";
import { ORGANIZER_SECTIONS, sectionLabelKey, sectionOf } from "../agents/organizer/organizer-model";
import { getActiveAgentMenuDescription } from "../../features/chat-settings/agents/agent-menu-description";
import {
  buildConversationCommandToggleOptions,
  readConversationCommandToggles,
  type ConversationCommandToggleOption,
} from "../../features/chat-settings/lib/conversation-command-toggles";
import { useUIStore } from "../../stores/ui.store";
import { openAddConnection } from "../../lib/add-connection";
import { ConnectionSelect } from "../connections/ConnectionSelect";
import { useChatStore } from "../../stores/chat.store";
import { useDialogStore } from "../../stores/dialog.store";
import { useSidecarStore } from "../../stores/sidecar.store";
import { api } from "../../lib/api-client";
import {
  appendLocalSidecarConnectionOption,
  isConnectionFlagTrue,
  isLanguageGenerationConnection,
} from "../../lib/connection-filters";
import { resolveConversationSelfieSetup } from "../../lib/conversation-selfie-setup";
import {
  captureChatWizardDefaults,
  readChatMetadata,
  reusableChatWizardDefaults,
  wizardDefaultsMetadataPatch,
  type ChatWizardDefaults,
} from "../../lib/chat-wizard-defaults";
import { getAgentRunIntervalMeta } from "../../lib/agent-cadence";
import { getCharacterTitle, parseCharacterDisplayData } from "../../lib/character-display";
import { addSilentGreetingSwipes } from "../../lib/message-swipes";
import {
  ChoiceSelectionModal,
  InlineStoryChoices,
  setupStoryChoicesPicked,
  type InlineStoryChoicesHandle,
} from "../presets/ChoiceSelectionModal";
import { SetupBlock, SetupMoreOptions, SetupPage, SetupSection, SetupTitleField } from "./ChatSetupPage";
import { OvRow } from "../overhaul/EditorChrome";
import { openLibrarySection } from "../overhaul/library-navigation";
import { useOverhaulLook } from "../../stores/overhaul.store";
import { type OnboardingPersonaTemplate } from "../characters/CharacterOnboardingModal";
import { useWizardOnboarding } from "./use-wizard-onboarding";
import { ActiveChatBackgroundPicker } from "../panels/settings/BackgroundPicker";
import {
  resolveOnboardingGreeting,
  shouldFillGreetingFromPersona,
  CHAT_FOLLOWS_MAIN_KEY,
  CHAT_MODEL_DELETED_KEY,
  DEFAULT_CONVERSATION_PROMPT,
  DEFAULT_AGENT_CONTEXT_SIZE,
  DEFAULT_AGENT_MAX_TOKENS,
  DEFAULT_AGENT_TOOLS,
  MIN_AGENT_MAX_TOKENS,
  getAgentPromptTemplateOptions,
  getDefaultAgentPrompt,
  resolveDefaultAgentPromptTemplateId,
  isAgentManifestAvailableInChatMode,
  isAgentConfigDeleted,
  isBuiltInAgentRuntimeDisabled,
  isRetiredBuiltInAgentId,
  mergeBuiltInAgentSettings,
  normalizeAgentPhaseForType,
  normalizeIllustratorRunInterval,
  type AgentPhase,
  type Chat,
  type ChatMode,
  type ChatPreset,
  type ConversationCommandKey,
  type ConversationCommandToggles,
  type AvatarCrop,
  type Lorebook,
  type Message,
  type Persona,
  isConversationCommandToggleOn,
  findChatPlayerCard,
  chatPlayerCardId,
} from "@marinara-engine/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CHAT_PARAMETER_DEFAULTS,
  GenerationParametersFields,
  getEditableGenerationParameters,
  parseEditableGenerationParameters,
  ROLEPLAY_PARAMETER_DEFAULTS,
  type EditableGenerationParameters,
} from "../ui/GenerationParametersEditor";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import {
  NEUTRAL_PANEL_HEADER,
  NEUTRAL_PANEL_SCROLL_AREA,
  NEUTRAL_PANEL_SHELL,
  NEUTRAL_PANEL_SUBTITLE,
  NEUTRAL_PANEL_TITLE,
} from "../ui/neutral-surface-styles";
import {
  AgentAddSetupFields,
  applyAgentAddSetupToAgentSettings,
  buildAgentAddMetadataPatch,
  buildInitialAgentAddSetupState,
  type AgentAddSetupState,
  type AgentAddSpriteSubject,
} from "./AgentAddSetupFields";
import { ConversationTimeZoneSelect } from "./ConversationTimeZoneSelect";
import { AdvancedMemorySettings } from "./AdvancedMemorySettings";
import { MemoryModeChoice } from "./MemoryModeChoice";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { MultiplayerPrepareButton } from "../../features/multiplayer/MultiplayerPrepareButton";
import { ChatProfileBuilder } from "./ChatProfileBuilder";
import { FeatureTip } from "../ui/FeatureTip";
import { bumpFeatureTipCount, featureTipCount } from "../../lib/feature-tips";
import { CharacterSelect, changedId } from "../characters/CharacterSelect";
import { Spinner } from "../ui/Spinner";
import { Switch } from "../ui/Switch";

/** Feature tip counters: setups finished step by step, and profiles applied in the setup. */
const ROLEPLAY_FULL_SETUPS = "roleplay-full-setups";
const ROLEPLAY_PROFILE_USES = "roleplay-profile-uses";
const CONVERSATION_FULL_SETUPS = "conversation-full-setups";

// ─── Step definitions ─────────────────────────

interface WizardStep {
  key: string;
  title: string;
  body: string;
}

const ROLEPLAY_STEPS: WizardStep[] = [
  {
    key: "connection",
    title: "Name & Connection",
    body: "Name the roleplay and choose which AI connection should answer.",
  },
  {
    key: "preset",
    title: "Pick a Preset",
    body: "Presets control the system prompt structure and generation parameters. The default preset works great for most chats!",
  },
  {
    key: "participants",
    title: "Persona & Characters",
    body: "Choose who you are and who joins the scene.",
  },
  {
    key: "lorebooks",
    title: "Attach Lorebooks",
    body: "Lorebooks inject world info and lore into the AI's context when relevant keywords appear. Optional but great for rich worlds!",
  },
  {
    key: "agents",
    title: "Enable agents",
    body: "Optional agents can track details, polish prose, retrieve knowledge, or add special systems to this roleplay. You can add or remove them later as well!",
  },
];

const CONVERSATION_STEPS: WizardStep[] = [
  {
    key: "connection",
    title: "Name & Connection",
    body: "Name the conversation and choose the connection characters should use.",
  },
  {
    key: "prompt",
    title: "Prompt Preset",
    body: "Choose which preset supplies the Conversation mode prompt.",
  },
  {
    key: "participants",
    title: "Persona & Characters",
    body: "Choose your persona and the characters in this private DM or group chat.",
  },
  {
    key: "automation",
    title: "Automation",
    body: "Decide whether characters can message first, use schedules, and send hidden commands.",
  },
];

const CONVERSATION_COMMAND_TOGGLE_OPTIONS: Array<ConversationCommandToggleOption & { id: ConversationCommandKey }> = [
  { id: "schedule_update", label: "Schedule Updates", description: "Let characters change their current status." },
  { id: "cross_post", label: "Cross-Post", description: "Let characters redirect a message into another chat." },
  { id: "selfie", label: "Selfies", description: "Let characters request generated selfies." },
  {
    id: "video",
    label: "Videos",
    description: "Let characters send short video messages.",
    labelKey: "ui.chat.conversationcommands.videos",
    descriptionKey: "ui.chat.conversationcommands.videosDescription",
  },
  { id: "memory", label: "Memories", description: "Let characters create memories for other characters." },
  { id: "scene", label: "Scenes", description: "Let characters start an immersive scene." },
  { id: "music", label: "Music", description: "Let characters play songs through the active Music Player." },
  { id: "haptic", label: "Haptics", description: "Let characters control connected haptic devices." },
  { id: "influence", label: "Influence", description: "Let characters influence a connected chat." },
  { id: "note", label: "Notes", description: "Let characters save durable notes for a connected chat." },
  { id: "call", label: "Calls", description: "Let characters ring you for a Conversation call." },
  { id: "react", label: "Reactions", description: "Let characters react to messages with emoji badges." },
  { id: "uno", label: "UNO", description: "Let characters start a game of UNO at the table when you agree to play." },
  { id: "chess", label: "Chess", description: "Let characters accept a one-on-one chess challenge at the table." },
  {
    id: "poker",
    label: "Poker",
    description: "Let characters sit down for a game of Texas Hold'em poker at the table.",
  },
  { id: "eightball", label: "8-Ball Pool", description: "Let characters rack up a game of 8-ball pool at the table." },
  {
    id: "tic_tac_toe",
    label: "Tic-Tac-Toe",
    description: "Let characters accept a one-on-one tic-tac-toe challenge at the table.",
  },
  {
    id: "rock_paper_scissors",
    label: "Rock-Paper-Scissors",
    description: "Let characters accept a one-on-one rock-paper-scissors match at the table.",
  },
];

// Main component

interface ChatSetupWizardProps {
  chat: Chat;
  onFinish: (discarded?: boolean) => void;
}

interface WizardWithDefaultsProps extends ChatSetupWizardProps {
  onDismiss?: () => void;
  defaultsApplied: boolean;
  defaultsAction: (metadata: Record<string, unknown>) => React.ReactNode;
}

type ConnectionSetupOption = {
  id: string;
  name: string;
  provider?: string;
  defaultParameters?: unknown;
  defaultForAgents?: boolean | string;
};

/** A Model write also sets the chat's follows-Main flag and clears its "Model was deleted" note. */
const MODEL_WRITE_METADATA_KEYS = [CHAT_FOLLOWS_MAIN_KEY, CHAT_MODEL_DELETED_KEY];

/**
 * Writes the page makes by itself (the stock prompt preset, the only Model there is) are not choices: they move
 * the draft's untouched baseline along, so leaving an untouched setup still leaves nothing behind (QC panel 3, S1).
 */
function useAutomaticSetupWrite(chatId: string) {
  const updateChat = useUpdateChat();
  const { mutateAsync } = updateChat;
  return useCallback(
    async (patch: { connectionId?: string | null; promptPresetId?: string | null }) => {
      const response = await mutateAsync({ id: chatId, ...patch });
      const store = useChatStore.getState();
      const pending = store.pendingNewChatSetups[chatId];
      if (response && pending?.id === chatId) {
        const fields = Object.keys(patch) as Array<"connectionId" | "promptPresetId">;
        // Changing the Model also writes the chat's follows-Main flag.
        store.setPendingNewChatSetup(
          advanceChatSetupDraft(pending, response, fields, "connectionId" in patch ? MODEL_WRITE_METADATA_KEYS : []),
        );
      }
      return response;
    },
    [chatId, mutateAsync],
  );
}

/**
 * The setup page picks the only model there is, as Game setup does: a new draft with no Main, the built-in model
 * not standing in as Main, and exactly one language connection gets it as its Model (QC panel 3, S4). It is an
 * automatic write, so it isn't a choice.
 */
function useOnlyModelPrePick(
  chat: Chat,
  enabled: boolean,
  connections: ReadonlyArray<{ id: string; provider?: string | null; isDefault?: unknown }> | undefined,
  sidecarUseAsMainDefault: boolean,
  write: ReturnType<typeof useAutomaticSetupWrite>,
  onPicked?: (connectionId: string) => void,
) {
  const doneRef = useRef(false);
  useEffect(() => {
    if (doneRef.current || !enabled || !connections) return;
    doneRef.current = true;
    if (chat.connectionId || sidecarUseAsMainDefault || chat.metadata?.setupPending !== true) return;
    if (connections.some((option) => isConnectionFlagTrue(option.isDefault))) return;
    const language = connections.filter((option) => isLanguageGenerationConnection({ provider: option.provider }));
    if (language.length !== 1) return;
    const connectionId = language[0]!.id;
    onPicked?.(connectionId);
    void write({ connectionId }).catch(() => undefined);
  }, [chat.connectionId, chat.metadata?.setupPending, connections, enabled, onPicked, sidecarUseAsMainDefault, write]);
}

/** The empty Connection choice: the chat follows Main, so name the Model that currently is Main. */
function followMainLabel(
  options: Array<{ name: string; isDefault?: unknown }>,
  t: (key: string, values?: Record<string, unknown>) => string,
  builtInMain = false,
) {
  const main = options.find((option) => isConnectionFlagTrue(option.isDefault));
  return main
    ? t("connections.switcher.followMainWith", { model: main.name })
    : builtInMain
      ? t("connections.switcher.followMainWith", { model: t("connections.select.localModel") })
      : t("ui.game.gamesurfacecomponent.none");
}

type AvailableAgent = {
  id: string;
  name: string;
  description: string;
  category: string;
  phase: AgentPhase;
  builtIn: boolean;
  runtimeDisabled?: boolean;
  execution?: "pipeline" | "feature" | "host";
  /** The downloaded package that owns it: the wizard lists it under that package's Library section. */
  packageId?: string;
};

type AgentAddPreview = {
  agent: AvailableAgent;
  config: AgentConfigRow | null;
  contextSize: number;
  maxTokens: number;
  runInterval: number | null;
  setup: AgentAddSetupState;
};

const WIZARD_PANEL_CLASS = cn(
  NEUTRAL_PANEL_SHELL,
  "mari-chat-setup-wizard pointer-events-auto flex max-h-full w-full max-w-lg flex-col overflow-hidden sm:max-h-[min(100%,44rem)]",
);

const WIZARD_FIELD_LABEL = "text-[0.6875rem] font-medium uppercase tracking-wider text-[var(--muted-foreground)]";
const WIZARD_INPUT_CLASS =
  "w-full min-w-0 truncate rounded-lg bg-[var(--secondary)] px-3 py-2 pr-8 text-xs text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] transition-shadow placeholder:text-[var(--muted-foreground)] focus:ring-[var(--primary)]/40";
const WIZARD_NUMBER_INPUT_CLASS =
  "w-full rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--foreground)] outline-none ring-1 ring-transparent transition-shadow placeholder:text-[var(--muted-foreground)] focus:ring-[var(--primary)]/40";
const WIZARD_GHOST_BUTTON_CLASS =
  "ov-hit-y rounded-lg px-3 py-1.5 text-xs text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]";
const WIZARD_PRIMARY_BUTTON_CLASS =
  "flex items-center justify-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 py-1.5 text-xs font-medium text-[var(--primary-foreground)] shadow-sm transition-all hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50";
const WIZARD_SECONDARY_BUTTON_CLASS =
  "flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] transition-all hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50";

function readChatActiveAgentIds(chat: Chat): string[] {
  const metadata = readChatMetadata(chat);
  const activeIds = metadata.activeAgentIds;
  return Array.isArray(activeIds) ? activeIds.filter((id): id is string => typeof id === "string") : [];
}

function normalizePositiveInteger(value: unknown, fallback: number, max: number, min = 1): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(value)));
}

function normalizeAgentMaxTokens(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_AGENT_MAX_TOKENS;
  return Math.max(MIN_AGENT_MAX_TOKENS, Math.trunc(value));
}

function normalizeAgentMaxTokensInputValue(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return MIN_AGENT_MAX_TOKENS;
  return Math.max(MIN_AGENT_MAX_TOKENS, Math.trunc(value));
}

// Only the loading screen closes on a click outside; a stray click must not drop a multi-step setup (the X closes it).
function WizardBackdrop({ onClose }: { onClose?: () => void }) {
  return <div className="absolute inset-0 z-40 bg-black/45 backdrop-blur-[2px]" onClick={onClose} />;
}

function SetupWizardShell({
  title,
  steps,
  step,
  currentStep,
  animationKey,
  children,
  onClose,
  onBack,
  onSkip,
  onPrimary,
  primaryLabel,
  primaryIcon,
  primaryDisabled,
  secondaryAction,
  busyContent,
  validationContent,
  tip,
}: {
  title: string;
  steps: WizardStep[];
  step: number;
  currentStep: WizardStep;
  animationKey: string | number;
  children: React.ReactNode;
  onClose: () => void;
  onBack?: () => void;
  onSkip?: () => void;
  onPrimary: () => void;
  primaryLabel: string;
  primaryIcon?: React.ReactNode;
  primaryDisabled?: boolean;
  secondaryAction?: React.ReactNode;
  busyContent?: React.ReactNode;
  validationContent?: React.ReactNode;
  /** A feature tip (components/ui/FeatureTip) above the buttons. */
  tip?: React.ReactNode;
}) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center p-3 pointer-events-none max-md:pt-[max(0.75rem,env(safe-area-inset-top))] max-md:pb-[max(0.75rem,var(--mari-safe-area-inset-bottom,env(safe-area-inset-bottom)))] sm:p-4">
      <AnimatePresence mode="wait">
        <motion.div
          key={animationKey}
          data-component="ChatSetupWizard"
          initial={{ opacity: 0, y: 12, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.97 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className={WIZARD_PANEL_CLASS}
        >
          <div className={cn(NEUTRAL_PANEL_HEADER, "flex shrink-0 items-center justify-between")}>
            <h3 className={NEUTRAL_PANEL_TITLE}>{title}</h3>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
              aria-label={localizeUi("ui.chat.setupwizardshell.closeSetup")}
            >
              <X size="0.875rem" />
            </button>
          </div>

          <div className={cn(NEUTRAL_PANEL_SCROLL_AREA, "min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4")}>
            <h4 className="text-sm font-semibold text-[var(--foreground)]">{currentStep.title}</h4>
            <p className={cn(NEUTRAL_PANEL_SUBTITLE, "mb-4")}>{currentStep.body}</p>
            {children}
          </div>

          <div className="shrink-0 border-t border-[var(--border)]/70 px-5 py-3">
            <div className="mb-3 flex items-center justify-center gap-1.5">
              {steps.map((item, i) => (
                <button
                  key={item.key}
                  type="button"
                  aria-label={localizeUi("ui.chat.setupwizardshell.goToValue1", { value1: item.title })}
                  disabled={i >= step}
                  onClick={() => {
                    if (i < step) {
                      for (let index = step; index > i; index -= 1) onBack?.();
                    }
                  }}
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-300 disabled:cursor-default",
                    i === step
                      ? "w-5 bg-[var(--primary)]"
                      : i < step
                        ? "w-3 bg-[var(--primary)]/45 hover:bg-[var(--primary)]/70"
                        : "w-1.5 bg-[var(--muted-foreground)]/25",
                  )}
                />
              ))}
            </div>

            {busyContent ? (
              busyContent
            ) : (
              <>
                {tip}
                {validationContent}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    {onBack && (
                      <button type="button" onClick={onBack} className={WIZARD_GHOST_BUTTON_CLASS}>
                        {localizeUi("ui.noodle.noodlerframe.back")}
                      </button>
                    )}
                    {onSkip && (
                      <button type="button" onClick={onSkip} className={WIZARD_GHOST_BUTTON_CLASS}>
                        {localizeUi("onboarding.actions.skip")}
                      </button>
                    )}
                  </div>
                  <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
                    {secondaryAction}
                    <button
                      type="button"
                      onClick={onPrimary}
                      disabled={primaryDisabled}
                      className={WIZARD_PRIMARY_BUTTON_CLASS}
                    >
                      {primaryLabel}
                      {primaryIcon}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function CroppedAvatarImage({
  src,
  alt,
  className,
  crop,
}: {
  src: string;
  alt: string;
  className: string;
  crop: AvatarCrop | null;
}) {
  return (
    <span className={cn("relative block shrink-0 overflow-hidden", className)}>
      <img src={src} alt={alt} loading="lazy" className="h-full w-full object-cover" style={getAvatarCropStyle(crop)} />
    </span>
  );
}

function PersonaAvatar({ persona }: { persona: Persona | null }) {
  if (persona?.avatarPath) {
    return (
      <CroppedAvatarImage
        src={persona.avatarPath}
        alt={persona.name}
        className="h-7 w-7 rounded-full"
        crop={persona.avatarCrop ?? null}
      />
    );
  }

  return (
    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent)] text-[0.625rem] font-bold text-[var(--muted-foreground)]">
      {persona?.name ? persona.name[0] : <UserRound size="0.875rem" />}
    </div>
  );
}

function PersonaPicker({
  value,
  characterValue = null,
  onChange,
  onCharacterChange,
  templates = [],
  templateValue = null,
  onTemplateChange,
  onCreate,
}: {
  /** Characters whose onboarding builds a new persona; picking one asks its questions on Next. */
  templates?: Array<{ id: string; data: string | Record<string, unknown>; avatarPath?: string | null }>;
  templateValue?: string | null;
  onTemplateChange?: (characterId: string) => void;
  value: string | null;
  characterValue?: string | null;
  onChange: (personaId: string | null) => void;
  onCharacterChange?: (characterId: string | null) => void;
  /** New persona in the picker, as in the composer's: an empty library was a dead end here (QC Dec 6, p1-06). */
  onCreate?: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <div className="space-y-1.5">
      {templates.length > 0 && (
        <div className="overflow-hidden rounded-lg bg-[var(--secondary)]/50 ring-1 ring-[var(--border)]">
          {templates.map((character) => {
            const isSelected = templateValue === character.id;
            const characterData = parseCharacterDisplayData(character);
            return (
              <button
                key={`template-${character.id}`}
                type="button"
                onClick={() => onTemplateChange?.(character.id)}
                aria-pressed={isSelected}
                className={cn(
                  "flex w-full items-center gap-2.5 border-b border-[var(--border)] px-3 py-2 text-left transition-all hover:bg-[var(--accent)]",
                  isSelected && "bg-[var(--primary)]/10 ring-1 ring-inset ring-[var(--primary)]/25",
                )}
              >
                {character.avatarPath ? (
                  <CroppedAvatarImage
                    src={character.avatarPath}
                    alt=""
                    className="h-7 w-7 rounded-full"
                    crop={characterData.avatarCrop ?? null}
                  />
                ) : (
                  <PersonaAvatar persona={null} />
                )}
                <div className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 truncate text-xs font-medium">
                    <UserPlus size="0.75rem" className="shrink-0 text-[var(--primary)]" />
                    {localizeUi("ui.characters.onboarding.modalTitle")}
                  </span>
                  <span className="block truncate text-[0.625rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.characters.onboarding.templateSource", { value1: characterData.name })}
                  </span>
                </div>
                {isSelected && <Check size="0.75rem" className="shrink-0 text-[var(--primary)]" />}
              </button>
            );
          })}
        </div>
      )}
      <CharacterSelect
        kind="persona"
        allowNone
        nonePicked={templateValue ? false : undefined}
        withCharacters={onCharacterChange ? undefined : false}
        placeholder={localizeUi(
          templateValue ? "ui.characters.onboarding.modalTitle" : "ui.game.gamesurfacecomponent.none",
        )}
        value={value ? { persona: value } : characterValue ? { character: characterValue } : null}
        onChange={(next) => {
          if (next && "character" in next) onCharacterChange?.(next.character);
          else onChange(next ? next.persona : null);
        }}
        onCreate={onCreate}
      />
    </div>
  );
}

function SetupGenerationParametersPanel({
  enabled,
  value,
  connection,
  onEnabledChange,
  onChange,
}: {
  enabled: boolean;
  value: EditableGenerationParameters;
  /** The selected connection; its provider and model decide which settings are offered. */
  connection: {
    id?: string | null;
    provider?: string | null;
    model?: string | null;
    baseUrl?: unknown;
    treatAsLocalEndpoint?: unknown;
  } | null;
  onEnabledChange: (enabled: boolean) => void;
  onChange: (next: EditableGenerationParameters) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const modelCapabilities = useModelParameterCapabilities(enabled ? connection : null);
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3">
      <button
        type="button"
        onClick={() => onEnabledChange(!enabled)}
        className="flex min-w-0 w-full items-center justify-between gap-3 text-left"
      >
        <div className="min-w-0 flex-1">
          <span className="block text-xs font-medium text-[var(--foreground)]">
            {localizeUi("ui.chat.setupgenerationparameterspanel.customizeParameters")}
          </span>
          <span className="block text-[0.575rem] text-[var(--muted-foreground)]">
            {localizeUi("ui.chat.setupgenerationparameterspanel.leaveThisOffToUseTheSelectedConnectionS")}
          </span>
        </div>
        <div
          className={cn(
            "h-5 w-9 shrink-0 rounded-full p-0.5 transition-colors",
            enabled ? "bg-[var(--primary)]" : "bg-[var(--muted-foreground)]/50",
          )}
        >
          <div className={cn("h-4 w-4 rounded-full bg-white transition-transform", enabled && "translate-x-3.5")} />
        </div>
      </button>
      {enabled && (
        <div className="mt-3 border-t border-[var(--border)] pt-3">
          <GenerationParametersFields
            value={value}
            provider={connection?.provider ?? null}
            model={connection?.model ?? null}
            baseUrl={typeof connection?.baseUrl === "string" ? connection.baseUrl : null}
            treatAsLocalEndpoint={connection?.treatAsLocalEndpoint}
            modelCapabilities={modelCapabilities}
            onChange={onChange}
          />
        </div>
      )}
    </div>
  );
}

export function ChatSetupWizard({ chat, onFinish }: ChatSetupWizardProps) {
  const { t } = useUiTranslation();
  const discard = useDiscardNewChatSetup();
  const queryClient = useQueryClient();
  const [closing, setClosing] = useState(false);
  const dismiss = async () => {
    if (closing) return;
    setClosing(true);
    try {
      let discarded = await discard(chat.id);
      // Anything left is a draft with choices in it, or one this page can't compare after a reload: ask the
      // same three-way question as Game. Dismissing it means "Keep setting up" (user panel 3, PN1/PN5).
      if (!discarded && (isUnfinishedSetup(chat) || isSetupKeptForLater(chat))) {
        const choice = await askLeaveSetup("chat");
        if (choice === "continue") return;
        if (choice === "discard") {
          discarded = await discardUnfinishedSetup(queryClient, chat.id, { explicit: true });
        } else {
          // Kept for later: close setup without finishing it; it opens again next time.
          if (!(await keepSetupForLater(queryClient, chat.id))) {
            toast.error(t("setupDraft.keepFailed"));
            return;
          }
          toast.info(
            t("chat.wizard.keptForLater", {
              defaultValue: 'Chat setup kept for later. It\'s in your chats as "Setup not finished".',
            }),
          );
          if (useChatStore.getState().activeChatId === chat.id) onFinish(true);
          return;
        }
      }
      const activeId = useChatStore.getState().activeChatId;
      if (activeId === chat.id || (discarded && activeId === null)) onFinish(discarded);
    } catch {
      toast.error(t("chat.wizard.cancelFailed"));
    } finally {
      setClosing(false);
    }
  };
  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;
  // Leaving by another route (Home, a tab, Ctrl+K) keeps a draft the player typed or picked in.
  const isGameChat = (chat as unknown as { mode?: string }).mode === "game";
  // What the chat looked like when its setup opened (the launcher's own copy when there is one), so leaving
  // can tell a draft the player typed or picked in from an untouched one.
  const startRef = useRef<{
    name: string;
    connectionId: string | null;
    promptPresetId: string | null;
    cast: string;
  } | null>(null);
  if (!startRef.current) {
    const baseline = useChatStore.getState().pendingNewChatSetups[chat.id];
    startRef.current = {
      name: baseline?.name ?? chat.name,
      connectionId: baseline ? baseline.connectionId : (chat.connectionId ?? null),
      promptPresetId: baseline ? baseline.promptPresetId : (chat.promptPresetId ?? null),
      cast: JSON.stringify((chat as { characterIds?: unknown }).characterIds ?? []),
    };
  }
  // Whether the chat itself (name, model, prompt, cast, persona, lorebooks) differs from how its setup opened.
  const chatChangedRef = useRef<() => boolean>(() => false);
  chatChangedRef.current = () => {
    const current = queryClient.getQueryData<Chat>(chatKeys.detail(chat.id));
    // The live baseline: saved defaults and the page's own pre-picks move it along, so only what the person
    // changed counts. After a reload there is none, and the first render's copy is all there is.
    const baseline = useChatStore.getState().pendingNewChatSetups[chat.id];
    const start = baseline
      ? {
          name: baseline.name,
          connectionId: baseline.connectionId ?? null,
          promptPresetId: baseline.promptPresetId ?? null,
          cast: JSON.stringify((baseline as { characterIds?: unknown }).characterIds ?? []),
        }
      : startRef.current;
    if (!current || !start) return false;
    const meta = (value: Chat | undefined, key: string) => JSON.stringify(value?.metadata?.[key] ?? null);
    return (
      (!!baseline &&
        ((current.personaId ?? null) !== (baseline.personaId ?? null) ||
          (current.personaCharacterId ?? null) !== (baseline.personaCharacterId ?? null) ||
          ["activeLorebookIds", "groupChatMode"].some((key) => meta(current, key) !== meta(baseline, key)))) ||
      current.name !== start.name ||
      (current.connectionId ?? null) !== start.connectionId ||
      (current.promptPresetId ?? null) !== start.promptPresetId ||
      JSON.stringify((current as { characterIds?: unknown }).characterIds ?? []) !== start.cast
    );
  };
  useEffect(() => {
    if (isGameChat) return;
    return registerSetupInputProbe(chat.id, () => {
      // A name still being saved counts: leaving blurs the field just as the janitor asks.
      const saving = queryClient
        .getMutationCache()
        .getAll()
        .some((mutation) => {
          const variables = mutation.state.variables as { id?: string; chatId?: string } | undefined;
          return mutation.state.status === "pending" && (variables?.id === chat.id || variables?.chatId === chat.id);
        });
      if (saving) return true;
      // Story choices (Content and the rest) stay on the page until Start.
      if (setupStoryChoicesPicked(chat.id)) return true;
      return chatChangedRef.current();
    });
  }, [chat.id, isGameChat, queryClient]);
  // Choices saved on the chat are marked on it too, so a window that closed (or another device) never clears this
  // draft as untouched: nobody else can compare it with how its setup opened.
  const markedInputRef = useRef(false);
  useEffect(() => {
    if (isGameChat || markedInputRef.current) return;
    const current = queryClient.getQueryData<Chat>(chatKeys.detail(chat.id)) ?? (chat as Chat);
    if (current.metadata?.setupHasInput === true) {
      markedInputRef.current = true;
      return;
    }
    if (!isUnfinishedSetup(current) || !chatChangedRef.current()) return;
    // Checked again once things settle, so the page's own pre-picks (which move the baseline a moment later)
    // never mark an untouched draft.
    const timer = window.setTimeout(() => {
      if (markedInputRef.current || !chatChangedRef.current()) return;
      const latest = queryClient.getQueryData<Chat>(chatKeys.detail(chat.id));
      if (!latest || !isUnfinishedSetup(latest)) return;
      markedInputRef.current = true;
      void api.patch(`/chats/${chat.id}/metadata`, { setupHasInput: true }).catch(() => {
        markedInputRef.current = false;
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [chat, isGameChat, queryClient]);
  // Esc closes setup the way × does, as it does in Game setup (user panel 3, PN5).
  useEffect(() => {
    if (isGameChat) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (useDialogStore.getState().dialog) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"], [role="menu"], [role="listbox"]')) return;
      const target = event.target as Element | null;
      const inWizard = target?.closest?.('[data-component="ChatSetupWizard"]');
      if (!inWizard && target !== document.body && target !== document.documentElement) return;
      event.preventDefault();
      void dismissRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isGameChat]);
  const applyingProfile = useIsApplyingChatPreset(chat.id);
  const [applyHold, setApplyHold] = useState<WizardApplyHold | null>(null);
  const hold = nextWizardApplyHold(applyHold, chat.id, applyingProfile);
  if (hold !== applyHold) setApplyHold(hold);
  const chatMode = (chat as unknown as { mode?: string }).mode ?? "roleplay";
  // Game mode has its own wizard in GameSurface — skip the roleplay wizard
  if (chatMode === "game") return null;
  // A new chat's starred profile is still being applied: start from its settings, not the blank chat's,
  // or finishing setup would write the blank chat's commands back over the profile's. A profile picked inside the
  // wizard later doesn't hold it, so the open wizard is never unmounted.
  // Finishing can just open Agents/Connections; navigation still compares the draft and protects real setup writes.
  return (
    <>
      <div className="contents" inert={closing}>
        {hold.waiting ? (
          <WizardLoading onClose={dismiss} />
        ) : (
          <SavedChatSetupWizard key={chat.id} chat={chat} onFinish={onFinish} onDismiss={dismiss} />
        )}
      </div>
      {closing && (
        <div className="pointer-events-none absolute inset-0 z-[60] flex items-center justify-center p-3">
          <div
            role="status"
            className={cn(NEUTRAL_PANEL_SHELL, "flex items-center gap-2 p-4 text-sm text-[var(--foreground)]")}
          >
            <Spinner size="md" aria-hidden="true" />
            {t("chat.wizard.closing")}
          </div>
        </div>
      )}
    </>
  );
}

function WizardLoading({ onClose }: { onClose: () => void }) {
  const { t } = useUiTranslation();
  return (
    <>
      <WizardBackdrop onClose={onClose} />
      <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center p-3">
        <div
          role="status"
          className={cn(NEUTRAL_PANEL_SHELL, "flex items-center gap-2 p-4 text-sm text-[var(--foreground)]")}
        >
          <Spinner size="md" aria-hidden="true" />
          {t("navigation.common.loading")}
        </div>
      </div>
    </>
  );
}

// Pre-defaults snapshot per chat whose saved defaults were auto-applied. A remounted wizard (back from an editor)
// reuses it, so it neither re-applies defaults over newer picks nor resets to the already-defaulted chat.
// ponytail: session-only and never pruned; one small entry per new chat.
const autoDefaultsBaselines = new Map<string, ChatWizardDefaults>();

function SavedChatSetupWizard({
  chat,
  onFinish,
  onDismiss = onFinish,
}: ChatSetupWizardProps & { onDismiss?: () => void }) {
  const { t } = useUiTranslation();
  const mode = chat.mode === "conversation" ? "conversation" : "roleplay";
  const queryClient = useQueryClient();
  // The cached chat already holds a just-applied profile even when this render's prop does not yet.
  const [initial] = useState(
    () =>
      autoDefaultsBaselines.get(chat.id) ??
      captureChatWizardDefaults(queryClient.getQueryData<Chat>(chatKeys.detail(chat.id)) ?? chat),
  );
  const saved = useUIStore((state) => state.chatWizardDefaults[mode]);
  const settingsSyncReady = useUIStore((state) => state.settingsSyncReady);
  const [defaultsApplied, setDefaultsApplied] = useState(false);
  const [ready, setReady] = useState(false);
  const [revision, setRevision] = useState(0);
  const pendingApply = useRef<Promise<unknown> | null>(null);
  const initialApplyDone = useRef(false);
  const updateChat = useUpdateChat();
  const updateMeta = useUpdateChatMetadata();
  const apply = useCallback(
    async (defaults: ChatWizardDefaults, reset = false, automatic = false) => {
      const { metadata, connectionId, promptPresetId, personaId, personaCharacterId, characterIds } = reset
        ? defaults
        : reusableChatWizardDefaults(defaults);
      const advance = (response: Chat, fields: Parameters<typeof advanceChatSetupDraft>[2], keys: string[] = []) => {
        const store = useChatStore.getState();
        const pending = store.pendingNewChatSetups[chat.id];
        if (automatic && pending?.id === chat.id) {
          store.setPendingNewChatSetup(advanceChatSetupDraft(pending, response, fields, keys));
        }
      };
      // Older saved templates still contain a name. Apply only reusable setup fields.
      const configured = await updateChat.mutateAsync({
        id: chat.id,
        connectionId,
        promptPresetId,
        personaId,
        personaCharacterId,
        characterIds,
      });
      // Changing the Model also writes the chat's follows-Main flag, so the untouched baseline adopts it too.
      advance(
        configured,
        ["connectionId", "promptPresetId", "personaId", "personaCharacterId", "characterIds"],
        MODEL_WRITE_METADATA_KEYS,
      );
      const latest = queryClient.getQueryData<Chat>(chatKeys.detail(chat.id)) ?? chat;
      const configuredMetadata = await updateMeta.mutateAsync({
        id: chat.id,
        ...(reset ? wizardDefaultsMetadataPatch(captureChatWizardDefaults(latest), defaults) : metadata),
      });
      advance(configuredMetadata, [], Object.keys(metadata));
    },
    [chat, queryClient, updateChat, updateMeta],
  );

  const { mutateAsync: applyAutomaticDefaults } = useMutation({
    mutationKey: ["chat-setup", "automatic-defaults"],
    mutationFn: ({ defaults }: { chatId: string; defaults: ChatWizardDefaults }) => apply(defaults, false, true),
  });

  useEffect(() => {
    if (!settingsSyncReady || initialApplyDone.current) return;
    if (!saved || autoDefaultsBaselines.has(chat.id)) {
      initialApplyDone.current = true;
      setDefaultsApplied(Boolean(saved));
      setReady(true);
      return;
    }
    let active = true;
    pendingApply.current ??= applyAutomaticDefaults({
      chatId: chat.id,
      defaults: {
        ...saved,
        // A card launch is an explicit participant choice, ahead of saved defaults.
        characterIds: initial.characterIds.length ? initial.characterIds : saved.characterIds,
      },
    });
    void pendingApply.current
      .then(() => {
        autoDefaultsBaselines.set(chat.id, initial);
        if (!active) return;
        initialApplyDone.current = true;
        setDefaultsApplied(true);
        setReady(true);
      })
      .catch(() => {
        if (!active) return;
        initialApplyDone.current = true;
        toast.error(t("chat.wizard.defaults.failed"));
        setDefaultsApplied(false);
        setReady(true);
      });
    return () => {
      active = false;
    };
  }, [applyAutomaticDefaults, chat.id, initial, saved, settingsSyncReady, t]);

  const defaultsAction = (metadata: Record<string, unknown>) => (
    <button
      type="button"
      className={WIZARD_GHOST_BUTTON_CLASS}
      onClick={async () => {
        if (defaultsApplied) {
          setReady(false);
          try {
            await apply(initial, true);
            useUIStore.getState().setChatWizardDefaults(mode, null);
            setDefaultsApplied(false);
            setRevision((value) => value + 1);
          } catch {
            toast.error(t("chat.wizard.defaults.failed"));
          } finally {
            setReady(true);
          }
        } else {
          const latest = queryClient.getQueryData<Chat>(chatKeys.detail(chat.id)) ?? chat;
          useUIStore
            .getState()
            .setChatWizardDefaults(mode, reusableChatWizardDefaults(captureChatWizardDefaults(latest, metadata)));
          setDefaultsApplied(true);
          toast.success(t("chat.wizard.defaults.saved"));
        }
      }}
    >
      {t(defaultsApplied ? "chat.wizard.defaults.reset" : "chat.wizard.defaults.save")}
    </button>
  );

  if (!ready) return <WizardLoading onClose={onDismiss} />;
  const currentChat = queryClient.getQueryData<Chat>(chatKeys.detail(chat.id)) ?? chat;
  const props = { chat: currentChat, onFinish, onDismiss, defaultsApplied, defaultsAction };
  return mode === "conversation" ? (
    <ConversationQuickSetup key={revision} {...props} />
  ) : (
    <RoleplaySetupWizard key={revision} {...props} />
  );
}

// Conversation Quick Setup — Discord-style "New DM" picker

function ConversationQuickSetup({
  chat,
  onFinish,
  onDismiss = onFinish,
  defaultsApplied,
  defaultsAction,
}: WizardWithDefaultsProps) {
  const { t: localizeUi } = useUiTranslation();
  const finishTimerRef = useRef<number | null>(null);
  // False once this page closes, so a schedule that finishes generating afterwards never starts the finish.
  const activeRef = useRef(true);
  // Set while Start runs (and after it succeeds), so a second click can't start it twice.
  const startingRef = useRef(false);
  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
      if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
    };
  }, []);
  const pageMode = useOverhaulLook();
  const [step, setStep] = useState(0);
  const currentStep = CONVERSATION_STEPS[step]!;
  const isLast = step === CONVERSATION_STEPS.length - 1;
  // Feature tip: the third conversation set up step by step points at Save as default.
  const [defaultsTipDue] = useState(() => !defaultsApplied && featureTipCount(CONVERSATION_FULL_SETUPS) >= 2);
  const { data: connections } = useConnections();
  const sidecarModelDownloaded = useSidecarStore((state) => state.modelDownloaded);
  const sidecarModelDisplayName = useSidecarStore((state) => state.modelDisplayName);
  const sidecarUseAsMainDefault = useSidecarStore((state) => state.config.useAsMainDefault && state.modelDownloaded);
  const { data: presets } = usePresets();
  const { data: defaultPreset } = useDefaultPreset();
  const [selectedPromptPresetId, setSelectedPromptPresetId] = useState<string | null>(chat.promptPresetId ?? null);
  const { data: libraryCharacters } = useCharacters();
  const chatCards = useCardsByIds([
    ...getChatCharacterIds(chat),
    ...(chat.personaCharacterId ? [chat.personaCharacterId] : []),
  ]);
  const allCharacters = useMemo(
    () =>
      mergeCardsById(
        libraryCharacters as
          Array<{ id: string; data: unknown; comment?: string | null; avatarPath: string | null }> | undefined,
        chatCards,
      ),
    [libraryCharacters, chatCards],
  );
  const { data: installedAgentManifests = [], isLoading: installedAgentsLoading } = useCapabilityAgentRegistry();
  const updateChat = useUpdateChat();
  const writeAutomatically = useAutomaticSetupWrite(chat.id);
  const updateMeta = useUpdateChatMetadata();
  const queryClient = useQueryClient();
  const openRightPanel = useUIStore((s) => s.openRightPanel);
  const openAgentCatalog = useUIStore((s) => s.openAgentCatalog);
  const [scheduleState, setScheduleState] = useState<"idle" | "generating" | "done">("idle");
  const [autonomousEnabled, setAutonomousEnabled] = useState(() => readChatMetadata(chat).autonomousMessages !== false);
  const [generateSchedule, setGenerateSchedule] = useState(
    () => readChatMetadata(chat).conversationSchedulesEnabled === true,
  );
  const [promptPresetTouched, setPromptPresetTouched] = useState(defaultsApplied);
  const [customConversationPromptEnabled, setCustomConversationPromptEnabled] = useState(
    () => !!readChatMetadata(chat).customSystemPrompt,
  );
  const [conversationSystemPromptDraft, setConversationSystemPromptDraft] = useState(() =>
    typeof readChatMetadata(chat).customSystemPrompt === "string"
      ? (readChatMetadata(chat).customSystemPrompt as string)
      : DEFAULT_CONVERSATION_PROMPT,
  );
  const defaultPromptPresetAppliedRef = useRef<string | null>(null);
  const selectedConnectionChatIdRef = useRef(chat.id);
  const latestChatConnectionIdRef = useRef(chat.connectionId);
  const [selectedConnectionId, setSelectedConnectionId] = useState(chat.connectionId ?? "");
  const onOnlyModelPicked = useCallback((connectionId: string) => {
    latestChatConnectionIdRef.current = connectionId;
    setSelectedConnectionId(connectionId);
  }, []);
  useOnlyModelPrePick(
    chat,
    pageMode,
    connections as Array<{ id: string; provider?: string | null; isDefault?: unknown }> | undefined,
    sidecarUseAsMainDefault,
    writeAutomatically,
    onOnlyModelPicked,
  );
  const installedAgentIds = useMemo(
    () => new Set(installedAgentManifests.map((agent) => agent.id)),
    [installedAgentManifests],
  );
  const packageTurnGameCommands = usePackageTurnGameCommands(chat.mode === "conversation").data;
  const availableConversationCommandOptions = useMemo(
    () =>
      buildConversationCommandToggleOptions(
        installedAgentIds,
        packageTurnGameCommands ?? [],
        CONVERSATION_COMMAND_TOGGLE_OPTIONS,
      ),
    [installedAgentIds, packageTurnGameCommands],
  );
  const availableConversationCommandIds = useMemo(
    () => new Set(availableConversationCommandOptions.map((command) => command.id)),
    [availableConversationCommandOptions],
  );
  const hasConversationCommands = availableConversationCommandOptions.length > 0;
  const hasInstalledAgents = installedAgentIds.size > 0;
  const openDownloadAgents = useCallback(() => {
    // The setup page keeps the draft in its tab: leaving for the catalog must not start the chat without its
    // choices (QC panel 2, D4).
    if (!pageMode) onFinish();
    openRightPanel("agents");
    openAgentCatalog();
  }, [onFinish, openAgentCatalog, openRightPanel, pageMode]);

  useEffect(() => {
    setSelectedPromptPresetId(chat.promptPresetId ?? null);
  }, [chat.id, chat.promptPresetId]);

  useEffect(() => {
    latestChatConnectionIdRef.current = chat.connectionId;
  }, [chat.connectionId]);

  useEffect(() => {
    if (selectedConnectionChatIdRef.current === chat.id) return;
    selectedConnectionChatIdRef.current = chat.id;
    setSelectedConnectionId(latestChatConnectionIdRef.current ?? "");
  }, [chat.id]);

  // Track whether the user has manually edited the chat name.
  // If not, auto-rename to match the selected character name(s).
  const [userEditedName, setUserEditedName] = useState(defaultsApplied);

  const characters = useMemo(
    () =>
      (allCharacters ?? []) as Array<{ id: string; data: string; comment?: string | null; avatarPath: string | null }>,
    [allCharacters],
  );
  const promptPresetOptions = useMemo(
    () =>
      (presets ?? []) as Array<{
        id: string;
        name: string;
        isDefault?: boolean | string;
        conversationPrompt?: string;
      }>,
    [presets],
  );
  const selectedPromptPreset = useMemo(
    () => promptPresetOptions.find((preset) => preset.id === selectedPromptPresetId) ?? null,
    [promptPresetOptions, selectedPromptPresetId],
  );
  const selectedPromptPresetName = selectedPromptPreset?.name ?? null;
  const baseConversationPrompt = useMemo(() => {
    const presetPrompt = selectedPromptPreset?.conversationPrompt?.trim();
    const defaultPresetPrompt =
      defaultPreset?.id === selectedPromptPresetId ? (defaultPreset.conversationPrompt?.trim() ?? "") : "";
    return presetPrompt || defaultPresetPrompt || DEFAULT_CONVERSATION_PROMPT;
  }, [
    defaultPreset?.conversationPrompt,
    defaultPreset?.id,
    selectedPromptPreset?.conversationPrompt,
    selectedPromptPresetId,
  ]);
  const resolveConversationPromptForPresetId = useCallback(
    (presetId: string | null) => {
      const listedPresetPrompt = promptPresetOptions
        .find((preset) => preset.id === presetId)
        ?.conversationPrompt?.trim();
      const defaultPresetPrompt =
        defaultPreset?.id === presetId ? (defaultPreset.conversationPrompt?.trim() ?? "") : "";
      const presetPrompt = listedPresetPrompt || defaultPresetPrompt;
      return presetPrompt || DEFAULT_CONVERSATION_PROMPT;
    },
    [defaultPreset?.conversationPrompt, defaultPreset?.id, promptPresetOptions],
  );

  useEffect(() => {
    if (customConversationPromptEnabled) return;
    setConversationSystemPromptDraft(baseConversationPrompt);
  }, [baseConversationPrompt, customConversationPromptEnabled]);

  const metadata = useMemo(() => {
    return readChatMetadata(chat);
  }, [chat]);
  const [commandsEnabled, setCommandsEnabled] = useState(
    () =>
      (defaultsApplied ||
        metadata.conversationSetupComplete === true ||
        typeof metadata.appliedChatPresetId === "string") &&
      metadata.characterCommands !== false,
  );
  const [conversationCommandToggles, setConversationCommandToggles] = useState<ConversationCommandToggles>(() =>
    readConversationCommandToggles(metadata.conversationCommandToggles),
  );
  const connectionOptions = useMemo(
    () =>
      appendLocalSidecarConnectionOption(
        (connections ?? []) as ConnectionSetupOption[],
        sidecarModelDownloaded,
        sidecarModelDisplayName,
      ),
    [connections, sidecarModelDisplayName, sidecarModelDownloaded],
  );
  const selectedConnection = useMemo(
    () => connectionOptions.find((connection) => connection.id === selectedConnectionId) ?? null,
    [connectionOptions, selectedConnectionId],
  );
  const parameterDefaults = useMemo(
    () =>
      getEditableGenerationParameters(
        CHAT_PARAMETER_DEFAULTS,
        selectedConnection?.defaultParameters,
        selectedConnection?.provider,
      ),
    [selectedConnection?.defaultParameters, selectedConnection?.provider],
  );
  const [customizeParameters, setCustomizeParameters] = useState(
    () => !!parseEditableGenerationParameters(metadata.chatParameters),
  );
  const [generationParameters, setGenerationParameters] = useState<EditableGenerationParameters>(() =>
    getEditableGenerationParameters(parameterDefaults, metadata.chatParameters),
  );

  useEffect(() => {
    setGenerationParameters(getEditableGenerationParameters(parameterDefaults, metadata.chatParameters));
  }, [parameterDefaults, metadata.chatParameters]);

  useEffect(() => {
    setCustomizeParameters(!!parseEditableGenerationParameters(metadata.chatParameters));
  }, [metadata.chatParameters]);

  const persistedChatCharIds: string[] = useMemo(() => {
    return typeof chat.characterIds === "string" ? JSON.parse(chat.characterIds) : (chat.characterIds ?? []);
  }, [chat.characterIds]);
  const [chatCharIds, setChatCharIds] = useState<string[]>(persistedChatCharIds);

  useEffect(() => {
    setChatCharIds(persistedChatCharIds);
  }, [persistedChatCharIds]);

  // Card questions, asked when leaving the Persona & Characters step, as in Roleplay (on the setup page: on Start).
  // There is no greeting to fill: a DM starts empty.
  const [pageOnboardingAnswered, setPageOnboardingAnswered] = useState(false);
  const startChattingRef = useRef<(() => Promise<void>) | null>(null);
  const { data: allPersonas } = usePersonas();
  // The player card from either library, as the library it lives in now (#10015). Only a player in Personas
  // reads as this chat's persona, so a card moved to Characters isn't added back to that list.
  const chatPlayerId = chatPlayerCardId(chat);
  const { data: chatPersona } = usePersona(
    chatPlayerId && allPersonas?.some((persona) => persona.id === chatPlayerId) ? chatPlayerId : null,
    { inChat: true },
  );
  const personas = useMemo(() => withChatPersona(allPersonas, chatPersona), [allPersonas, chatPersona]);
  const listedPlayer = findChatPlayerCard(chat, allCharacters, personas);
  const playerPersonaValue = listedPlayer?.library === "persona" ? listedPlayer.card.id : null;
  const playerCharacterValue = listedPlayer?.library === "character" ? listedPlayer.card.id : null;
  const {
    onboardingCharacter,
    setOnboardingCharacterId,
    personaTemplateCharacters,
    windowShown: onboardingWindowShown,
    askOnNext: askOnboardingOnNext,
    forgetCharacter: forgetOnboardingCharacter,
    onboardingMarker,
    modal: onboardingModal,
  } = useWizardOnboarding({
    chat,
    characters,
    chatCharIds,
    personas,
    // The setup page has no steps: answering the questions starts the chat, as Start would have.
    onAdvance: useCallback(() => {
      if (pageMode) {
        setPageOnboardingAnswered(true);
        void startChattingRef.current?.();
        return;
      }
      setStep((value) => Math.min(CONVERSATION_STEPS.length - 1, value + 1));
    }, [pageMode]),
  });

  const charInfoMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof parseCharacterDisplayData>>();
    for (const character of characters) {
      map.set(character.id, parseCharacterDisplayData(character));
    }
    return map;
  }, [characters]);

  const getCharacterInfo = useCallback(
    (c: { id?: string; data: string; comment?: string | null }) => {
      if (c.id && charInfoMap.has(c.id)) return charInfoMap.get(c.id)!;
      return parseCharacterDisplayData(c);
    },
    [charInfoMap],
  );

  const charName = useCallback(
    (c: { id?: string; data: string; comment?: string | null }) => getCharacterInfo(c).name,
    [getCharacterInfo],
  );

  // Build an auto-generated chat name from character IDs
  // One rule wherever the chat started (QC panel 3 #12): its characters' names, numbered when another chat has it.
  const buildAutoName = useCallback(
    (charIds: string[]) => {
      const names = charIds.map((id) => {
        const c = characters.find((ch) => ch.id === id);
        return c ? charName(c) : null;
      });
      return newChatName(names, "New Conversation", queryClient.getQueryData<Chat[]>(chatKeys.list()), chat);
    },
    [characters, charName, chat, queryClient],
  );

  const toggleCharacter = useCallback(
    (charId: string) => {
      const current = [...chatCharIds];
      const idx = current.indexOf(charId);
      if (idx >= 0) {
        current.splice(idx, 1);
        // Re-adding the card later must not silently restore "Create your persona".
        forgetOnboardingCharacter(charId);
      } else current.push(charId);
      setChatCharIds(current);

      // Auto-rename the chat if the user hasn't manually edited the name
      if (!userEditedName) {
        const autoName = buildAutoName(current);
        updateChat.mutate({ id: chat.id, characterIds: current, name: autoName });
      } else {
        updateChat.mutate({ id: chat.id, characterIds: current });
      }
    },
    [buildAutoName, chat.id, chatCharIds, forgetOnboardingCharacter, updateChat, userEditedName],
  );

  // Adds a folder's characters (from the picker's "Add all"), skipping ones already in the chat.
  const addCharacterIds = useCallback(
    (ids: string[]) => {
      const newIds = ids.filter((id, index) => !chatCharIds.includes(id) && ids.indexOf(id) === index);
      if (newIds.length === 0) return;
      const nextCharacterIds = [...chatCharIds, ...newIds];
      setChatCharIds(nextCharacterIds);
      if (!userEditedName) {
        updateChat.mutate({ id: chat.id, characterIds: nextCharacterIds, name: buildAutoName(nextCharacterIds) });
      } else {
        updateChat.mutate({ id: chat.id, characterIds: nextCharacterIds });
      }
    },
    [buildAutoName, chat.id, chatCharIds, updateChat, userEditedName],
  );

  const addRandomCharacter = useCallback(() => {
    const selected = new Set(chatCharIds);
    const pool = characters.filter((character) => {
      if (selected.has(character.id)) return false;
      // A chat's card filed under Personas is only here to be resolved, never offered as a pick.
      return (character as { library?: unknown }).library !== "persona";
    });
    const character = pool[Math.floor(Math.random() * pool.length)];
    if (character) toggleCharacter(character.id);
  }, [characters, chatCharIds, toggleCharacter]);

  const setConnection = useCallback(
    (connectionId: string | null) => {
      setSelectedConnectionId(connectionId ?? "");
      updateChat.mutate(
        { id: chat.id, connectionId },
        {
          onSuccess: () => {
            latestChatConnectionIdRef.current = connectionId;
          },
          onError: () => setSelectedConnectionId(latestChatConnectionIdRef.current ?? ""),
        },
      );
    },
    [chat.id, updateChat],
  );

  const setPreset = useCallback(
    (presetId: string | null) => {
      setPromptPresetTouched(true);
      setSelectedPromptPresetId(presetId);
      if (customConversationPromptEnabled) {
        setConversationSystemPromptDraft(resolveConversationPromptForPresetId(presetId));
      }
      updateChat.mutate({ id: chat.id, promptPresetId: presetId });
    },
    [chat.id, customConversationPromptEnabled, resolveConversationPromptForPresetId, updateChat],
  );

  useEffect(() => {
    const defaultId = defaultPreset?.id ?? null;
    if (promptPresetTouched || chat.promptPresetId || !defaultId) return;

    const applyKey = `${chat.id}:${defaultId}`;
    if (defaultPromptPresetAppliedRef.current === applyKey) return;

    defaultPromptPresetAppliedRef.current = applyKey;
    setSelectedPromptPresetId(defaultId);
    if (customConversationPromptEnabled) {
      setConversationSystemPromptDraft(resolveConversationPromptForPresetId(defaultId));
    }
    void writeAutomatically({ promptPresetId: defaultId }).catch(() => undefined);
  }, [
    chat.id,
    chat.promptPresetId,
    customConversationPromptEnabled,
    defaultPreset?.id,
    promptPresetTouched,
    resolveConversationPromptForPresetId,
    writeAutomatically,
  ]);

  const setPersona = useCallback(
    (personaId: string | null) => {
      updateChat.mutate({ id: chat.id, playerCardId: personaId });
    },
    [chat.id, updateChat],
  );
  const setPersonaCharacter = useCallback(
    (characterId: string | null) => {
      updateChat.mutate({ id: chat.id, playerCardId: characterId });
    },
    [chat.id, updateChat],
  );

  // The same pool Random draws from: a chat's card filed under Personas is never offered.
  const available = useMemo(
    () => characters.filter((c) => !chatCharIds.includes(c.id) && (c as { library?: unknown }).library !== "persona"),
    [characters, chatCharIds],
  );

  // A chat without its own Model follows Main, so it can start whenever a Main exists.
  const hasConnection =
    !!chat.connectionId ||
    sidecarUseAsMainDefault ||
    connectionOptions.some((option) => isConnectionFlagTrue((option as { isDefault?: unknown }).isDefault));
  const hasCharacters = chatCharIds.length > 0;
  const missingSetup = useMemo(
    () => ({ connection: !hasConnection, characters: !hasCharacters }),
    [hasCharacters, hasConnection],
  );
  const goBack = useCallback(() => {
    setStep((value) => Math.max(0, value - 1));
  }, []);
  const goNext = useCallback(() => {
    if (currentStep.key === "participants" && askOnboardingOnNext()) return;
    setStep((value) => Math.min(CONVERSATION_STEPS.length - 1, value + 1));
  }, [askOnboardingOnNext, currentStep.key]);

  const handleStartChatting = useCallback(async () => {
    if (metadata.multiplayerSetup !== true && (!hasConnection || !hasCharacters)) return;
    if (startingRef.current) return;
    startingRef.current = true;
    bumpFeatureTipCount(CONVERSATION_FULL_SETUPS);
    const trimmedConversationSystemPrompt = conversationSystemPromptDraft.trim();
    const baseConversationPromptText = baseConversationPrompt.trim();
    const customSystemPrompt =
      customConversationPromptEnabled &&
      trimmedConversationSystemPrompt &&
      trimmedConversationSystemPrompt !== baseConversationPromptText
        ? trimmedConversationSystemPrompt
        : null;
    const selfieCommandEnabled =
      commandsEnabled &&
      availableConversationCommandIds.has("selfie") &&
      isConversationCommandToggleOn(conversationCommandToggles, "selfie");
    const selfieSetup = resolveConversationSelfieSetup({
      commandToggles: conversationCommandToggles,
      selfieCommandAvailable: availableConversationCommandIds.has("selfie"),
      currentConnectionId: metadata.imageGenConnectionId,
      selfieCommandEnabled,
    });
    try {
      await updateMeta.mutateAsync({
        id: chat.id,
        autonomousMessages: autonomousEnabled,
        conversationSchedulesEnabled: generateSchedule,
        characterCommands: hasConversationCommands && commandsEnabled,
        conversationCommandToggles: selfieSetup.conversationCommandToggles,
        conversationSetupComplete: true,
        // Set up from here on, in the same write: leaving during the schedule step below must never let the draft
        // cleanup remove this chat (it has no messages yet).
        setupPending: null,
        setupUnfinished: null,
        setupHasInput: null,
        chatParameters: customizeParameters ? generationParameters : null,
        customSystemPrompt,
        ...(selfieSetup.imageGenConnectionId ? { imageGenConnectionId: selfieSetup.imageGenConnectionId } : {}),
      });
    } catch (error) {
      // Not saved: Start can be tried again.
      startingRef.current = false;
      throw error;
    }
    useChatStore.getState().clearPendingNewChatSetup(chat.id);
    if (autonomousEnabled && generateSchedule && metadata.multiplayerSetup !== true) {
      setScheduleState("generating");
      try {
        const scheduleGenerationPreferences = useUIStore.getState().scheduleGenerationPreferences;
        const conversationTimeZone = useUIStore.getState().conversationTimeZone;
        await api.post("/conversation/schedule/generate", {
          chatId: chat.id,
          characterIds: chatCharIds,
          scheduleGenerationPreferences,
          timeZone: conversationTimeZone,
        });
        await queryClient.invalidateQueries({ queryKey: chatKeys.detail(chat.id) });
        await queryClient.invalidateQueries({ queryKey: conversationStatusKeys.detail(chat.id) });
      } catch {
        // Schedule generation is non-critical: the chat starts anyway, but says the schedules were not made, so the
        // switch does not look like it did nothing (QC Dec 6, p2-08). The Schedule manager can make them later.
        toast.error(localizeUi("ui.characters.schedulemanager.generationFailed"));
      }
      if (!activeRef.current) return;
      setScheduleState("done");
      // Cancelled if this page closes first (another chat, Home), so it never finishes the wrong chat's setup.
      finishTimerRef.current = window.setTimeout(() => {
        finishTimerRef.current = null;
        onFinish();
      }, 2000);
    } else {
      onFinish();
    }
  }, [
    hasConnection,
    hasCharacters,
    chat.id,
    chatCharIds,
    onFinish,
    autonomousEnabled,
    generateSchedule,
    updateMeta,
    customizeParameters,
    generationParameters,
    hasConversationCommands,
    commandsEnabled,
    conversationCommandToggles,
    queryClient,
    customConversationPromptEnabled,
    conversationSystemPromptDraft,
    baseConversationPrompt,
    availableConversationCommandIds,
    metadata.imageGenConnectionId,
    metadata.multiplayerSetup,
    localizeUi,
  ]);
  useEffect(() => {
    startChattingRef.current = handleStartChatting;
  }, [handleStartChatting]);

  const validationContent =
    isLast && metadata.multiplayerSetup !== true && (missingSetup.connection || missingSetup.characters) ? (
      <div className="mb-3 space-y-2 rounded-lg border border-[var(--border)] bg-[var(--secondary)]/55 px-3 py-2.5">
        <p className="text-xs font-medium text-[var(--foreground)]">
          {localizeUi("ui.chat.conversationquicksetup.completeRequiredSetup")}
        </p>
        <div className="flex flex-wrap gap-2">
          {missingSetup.connection && (
            <button type="button" onClick={() => setStep(0)} className={WIZARD_SECONDARY_BUTTON_CLASS}>
              {localizeUi("ui.chat.conversationquicksetup.setUpConnection")}
            </button>
          )}
          {missingSetup.characters && (
            <button type="button" onClick={() => setStep(2)} className={WIZARD_SECONDARY_BUTTON_CLASS}>
              {localizeUi("ui.chat.conversationquicksetup.addCharacter")}
            </button>
          )}
        </div>
      </div>
    ) : undefined;

  const renderConversationConnectionSelect = () => (
    <ConnectionSelect
      job={localizeUi("connections.picker.job.thisChat")}
      value={selectedConnectionId || null}
      aria-label={localizeUi("ui.chat.conversationquicksetup.connection")}
      onChange={setConnection}
      defaultLabel={followMainLabel(connectionOptions, localizeUi, sidecarUseAsMainDefault)}
      extraOptions={[{ value: "random", label: localizeUi("ui.game.gamesurfacecomponent.random") }]}
    />
  );

  const renderConversationConnectionSetup = () => (
    <>
      {connectionOptions.length === 0 && (
        <button
          onClick={() => {
            openAddConnection({ job: "main" });
            onFinish();
          }}
          className={WIZARD_SECONDARY_BUTTON_CLASS}
        >
          <Plug size="0.75rem" />
          {localizeUi("ui.chat.conversationquicksetup.setUpAConnection")}
        </button>
      )}
    </>
  );

  const renderConversationParameters = () => (
    <SetupGenerationParametersPanel
      enabled={customizeParameters}
      value={generationParameters}
      connection={selectedConnection}
      onEnabledChange={setCustomizeParameters}
      onChange={setGenerationParameters}
    />
  );

  const renderConnectionStep = () => (
    <div className="space-y-4">
      <MultiplayerPrepareButton chatId={chat.id} prepared={metadata.multiplayerSetup === true} />
      <div className="space-y-1.5">
        <label className={WIZARD_FIELD_LABEL}>{localizeUi("ui.characters.metadatatab.name")}</label>
        <input
          type="text"
          // Not a person's name. Safari ignores autocomplete="off" for its contact AutoFill bar; a field
          // whose name says "search" is one it leaves alone (Nov 15: "AutoFill Contact" over the keyboard).
          name="chat-title-search"
          autoComplete="off"
          data-form-type="other"
          key={userEditedName ? "user" : chat.name}
          defaultValue={chat.name}
          onBlur={(event) => {
            const value = event.target.value.trim();
            if (value && value !== chat.name) {
              setUserEditedName(true);
              updateChat.mutate({ id: chat.id, name: value });
            }
          }}
          placeholder={localizeUi("ui.chat.conversationquicksetup.conversationName")}
          className={WIZARD_INPUT_CLASS}
        />
      </div>

      <div className="space-y-1.5">
        <label className={WIZARD_FIELD_LABEL}>{localizeUi("ui.chat.conversationquicksetup.connection")}</label>
        {renderConversationConnectionSelect()}
        {renderConversationConnectionSetup()}
        {renderConversationParameters()}
      </div>
    </div>
  );

  // The same field as Model above it: the wizard's filled input style made Prompt a 33px grey box under a 46px
  // white one on a phone (mobile QC m3 L6).
  const renderConversationPresetPicker = () => (
    <PresetPickerField
      triggerClassName="mari-chrome-field h-9 w-full min-w-0 px-2 py-0 text-[0.6875rem] max-sm:text-[13px] max-md:min-h-11 touch:min-h-11"
      value={selectedPromptPresetId ?? ""}
      ariaLabel={localizeUi("ui.chatSettings.conversationpromptsection.promptPreset")}
      presets={promptPresetOptions}
      onChange={(nextValue) => setPreset(nextValue || null)}
    />
  );

  const renderConversationCustomPrompt = () => (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3">
      <button
        type="button"
        onClick={() => setCustomConversationPromptEnabled((enabled) => !enabled)}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <div className="flex min-w-0 items-center gap-2">
          <Feather
            size={14}
            className={customConversationPromptEnabled ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"}
          />
          <div className="min-w-0">
            <p className="text-xs font-medium text-[var(--foreground)]">
              {localizeUi("ui.chat.conversationquicksetup.conversationPrompt")}
            </p>
            <p className="truncate text-[0.55rem] text-[var(--muted-foreground)]">
              {customConversationPromptEnabled
                ? localizeUi("ui.chat.conversationquicksetup.customPromptWillOverrideTheSelectedPreset")
                : selectedPromptPresetName
                  ? localizeUi("ui.chat.conversationquicksetup.usingValue1", { value1: selectedPromptPresetName })
                  : localizeUi("ui.chat.conversationquicksetup.usingDefaultConversationPrompt")}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="rounded-full bg-[var(--background)] px-2 py-0.5 text-[0.5625rem] font-medium text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
            {customConversationPromptEnabled
              ? localizeUi("settings.notifications.customSound.status.custom")
              : selectedPromptPresetName
                ? localizeUi("chat.toolbar.preset")
                : localizeUi("ui.noodle.noodlehome.default")}
          </span>
          <div
            className={cn(
              "flex h-5 w-8 items-center rounded-full px-0.5 transition-colors",
              customConversationPromptEnabled ? "bg-[var(--primary)]" : "bg-[var(--secondary)]",
            )}
          >
            <div
              className={cn(
                "h-4 w-4 rounded-full bg-white transition-transform",
                customConversationPromptEnabled && "translate-x-3.5",
              )}
            />
          </div>
        </div>
      </button>

      {customConversationPromptEnabled && (
        <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-3">
          <textarea
            value={conversationSystemPromptDraft}
            onChange={(event) => setConversationSystemPromptDraft(event.target.value)}
            rows={10}
            maxLength={16000}
            className="max-h-72 min-h-48 w-full resize-y rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs leading-relaxed text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] transition-all placeholder:text-[var(--muted-foreground)]/50 focus:ring-[var(--primary)]/40"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[0.5625rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.chat.conversationquicksetup.leavingThisUnchangedKeepsTheSelectedPresetOrBuilt")}
            </p>
            <button
              type="button"
              onClick={() => setConversationSystemPromptDraft(baseConversationPrompt)}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
            >
              <RotateCcw size={11} />
              {localizeUi("ui.characters.charactercliptrimmodal.reset")}
            </button>
          </div>
        </div>
      )}
    </div>
  );

  const renderPromptStep = () => (
    <div className="space-y-3">
      <div className="space-y-2">
        <label className={WIZARD_FIELD_LABEL}>{localizeUi("ui.chat.conversationquicksetup.conversationPrompt")}</label>
        {renderConversationPresetPicker()}
        <p className="text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
          {localizeUi("ui.chat.conversationquicksetup.thisSelectsTheConversationModePromptStoredInThe")}
        </p>
      </div>

      {renderConversationCustomPrompt()}
    </div>
  );

  const renderConversationPersona = () => (
    <PersonaPicker
      value={onboardingCharacter ? null : playerPersonaValue}
      characterValue={onboardingCharacter ? null : playerCharacterValue}
      onChange={(personaId) => {
        setOnboardingCharacterId(null);
        setPersona(personaId);
      }}
      onCharacterChange={(characterId) => {
        setOnboardingCharacterId(null);
        setPersonaCharacter(characterId);
      }}
      onCreate={() => {
        // The new persona is picked for this chat when it is made (CreatePersonaModal's forChatId).
        setOnboardingCharacterId(null);
        useUIStore.getState().openModal("create-persona", { forChatId: chat.id });
      }}
      templates={personaTemplateCharacters}
      templateValue={onboardingCharacter?.character.id ?? null}
      onTemplateChange={(characterId) => {
        setOnboardingCharacterId(characterId);
        // The chat's saved persona matches the picker, so skipping the questions
        // doesn't start the chat as the persona picked before.
        if (chat.personaId || chat.personaCharacterId) setPersona(null);
      }}
    />
  );

  const renderConversationCharacters = () => (
    <>
      <CharacterSelect
        kind="character"
        multiple
        value={chatCharIds}
        onChange={(ids) => {
          const id = changedId(chatCharIds, ids);
          if (id) toggleCharacter(id);
        }}
        badge={onboardingMarker}
        onPickGroup={addCharacterIds}
        getCharactersFor={`${chat.id}:characters`}
      />
      {available.length > 0 && (
        <div className="mt-1.5 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--secondary)]/50">
          {available.length > 0 && (
            <button
              type="button"
              onClick={addRandomCharacter}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition-all hover:bg-[var(--accent)]"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--primary)]/10 text-[var(--primary)] ring-1 ring-[var(--primary)]/25">
                <Dices size="0.875rem" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="block truncate text-xs">
                  {localizeUi("ui.chat.conversationquicksetup.addRandomCharacter")}
                </span>
                <span className="block truncate text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.chat.conversationquicksetup.randomCharacterHint")}
                </span>
              </div>
              <Plus size="0.75rem" className="text-[var(--muted-foreground)]" />
            </button>
          )}
        </div>
      )}
    </>
  );

  const renderParticipantsStep = () => (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label className={WIZARD_FIELD_LABEL}>{localizeUi("ui.chat.conversationquicksetup.yourPersona")}</label>
        {renderConversationPersona()}
      </div>

      <div className="space-y-1.5">
        <label className={WIZARD_FIELD_LABEL}>
          {chatCharIds.length > 1 ? (
            <span className="flex items-center gap-1.5">
              <Users size="0.6875rem" />
              {localizeUi("ui.chat.conversationquicksetup.groupChat")} {chatCharIds.length}{" "}
              {localizeUi("ui.chat.conversationquicksetup.members")}
            </span>
          ) : (
            localizeUi("ui.chat.conversationquicksetup.whoDoYouWantToMessage")
          )}
        </label>

        {renderConversationCharacters()}
      </div>
    </div>
  );

  const renderAutomationStep = () => (
    <div className="space-y-2">
      <label
        className={cn(
          "mari-chat-option-field flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition-all",
          autonomousEnabled && "mari-chat-option-field--active",
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Bot
            size="0.875rem"
            className={autonomousEnabled ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"}
          />
          <div>
            <span className="text-xs font-medium">{localizeUi("ui.chat.chatsettingsdrawer.autonomousMessages")}</span>
            <p className="text-[0.625rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.chat.conversationquicksetup.charactersCanMessageYouFirstWhenYouAreInactive")}
            </p>
          </div>
        </div>
        <Switch checked={autonomousEnabled} onCheckedChange={setAutonomousEnabled} />
      </label>

      {autonomousEnabled && (
        <label
          className={cn(
            "mari-chat-option-field flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition-all",
            generateSchedule && "mari-chat-option-field--active",
          )}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Loader2
              size="0.875rem"
              aria-hidden="true"
              className={generateSchedule ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"}
            />
            <div>
              <span className="text-xs font-medium">{localizeUi("ui.chat.chatsettingsdrawer.schedules")}</span>
              <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.chat.conversationquicksetup.optionalRoutinesForAvailabilityAndDelayedReplies")}
              </p>
            </div>
          </div>
          <Switch checked={generateSchedule} onCheckedChange={setGenerateSchedule} />
        </label>
      )}

      {autonomousEnabled && generateSchedule && (
        <div className="rounded-lg bg-[var(--secondary)]/55 px-3 py-2.5 ring-1 ring-[var(--border)]/80">
          <ConversationTimeZoneSelect compact />
        </div>
      )}

      {hasConversationCommands && (
        <label
          className={cn(
            "mari-chat-option-field flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition-all",
            commandsEnabled && "mari-chat-option-field--active",
          )}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Sparkles
              size="0.875rem"
              className={commandsEnabled ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"}
            />
            <div>
              <span className="text-xs font-medium">{localizeUi("ui.chat.chatsettingsdrawer.commands")}</span>
              <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.chat.conversationquicksetup.chooseWhichBuiltInAndInstalledAgentActionsCharacters")}
              </p>
            </div>
          </div>
          <Switch checked={commandsEnabled} onCheckedChange={setCommandsEnabled} />
        </label>
      )}

      {hasConversationCommands && commandsEnabled && (
        <div className="grid gap-1.5 pt-1 sm:grid-cols-2">
          {availableConversationCommandOptions.map((command) => {
            const enabled = isConversationCommandToggleOn(conversationCommandToggles, command.id);
            return (
              <button
                key={command.id}
                type="button"
                onClick={() =>
                  setConversationCommandToggles((current) => ({
                    ...current,
                    [command.id]: !enabled,
                  }))
                }
                aria-pressed={enabled}
                className={cn(
                  "mari-chat-option-field flex min-h-[4rem] items-start justify-between gap-2 rounded-lg px-3 py-2 text-left transition-all",
                  enabled && "mari-chat-option-field--active",
                )}
              >
                <div className="min-w-0 flex-1">
                  <span className="block text-[0.6875rem] font-medium text-[var(--foreground)]">
                    {command.labelKey ? localizeUi(command.labelKey) : command.label}
                  </span>
                  <p className="mt-0.5 text-[0.59375rem] leading-snug text-[var(--muted-foreground)]">
                    {command.descriptionKey
                      ? localizeUi(command.descriptionKey, command.descriptionValues)
                      : command.description}
                  </p>
                </div>
                <div
                  className={cn(
                    "mari-chat-option-switch mt-0.5 h-4 w-7 shrink-0 rounded-full p-0.5 transition-colors",
                    enabled && "mari-chat-option-switch--active",
                  )}
                >
                  <div
                    className={cn(
                      "h-3 w-3 rounded-full bg-white shadow-sm transition-transform",
                      enabled && "translate-x-3",
                    )}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {!installedAgentsLoading && !hasInstalledAgents && (
        <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--secondary)]/35 px-4 py-4 text-center">
          <p className="text-xs font-medium text-[var(--foreground)]">
            {localizeUi("ui.chat.chatsettingsdrawer.noAgentsDownloadedYet")}
          </p>
          <p className="mx-auto mt-1 max-w-sm text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
            {localizeUi("ui.chat.conversationquicksetup.downloadAgentsToAddSelfiesCallsMusicHapticsAnd")}
          </p>
          <button
            type="button"
            onClick={openDownloadAgents}
            className={cn(WIZARD_PRIMARY_BUTTON_CLASS, "mx-auto mt-3 gap-2")}
          >
            <Sparkles size="0.8125rem" />
            {localizeUi("ui.agents.agentcatalogview.downloadAgents")}
          </button>
        </div>
      )}
    </div>
  );

  const content =
    currentStep.key === "connection"
      ? renderConnectionStep()
      : currentStep.key === "prompt"
        ? renderPromptStep()
        : currentStep.key === "participants"
          ? renderParticipantsStep()
          : renderAutomationStep();
  const busyContent =
    scheduleState === "generating" ? (
      <div className="flex items-center justify-center gap-2 py-1">
        <Spinner size="sm" className="text-[var(--primary)]" />
        <span className="text-xs text-[var(--muted-foreground)]">
          {localizeUi("ui.chat.conversationquicksetup.generatingSchedule")}
          {chatCharIds.length > 1 ? localizeUi("ui.noodle.stageprofileview.s") : ""}...
        </span>
      </div>
    ) : scheduleState === "done" ? (
      <div className="flex items-center justify-center gap-2 py-1">
        <Check size="0.875rem" className="text-emerald-400" />
        <span className="text-xs text-emerald-400">
          {localizeUi("ui.chat.conversationquicksetup.readySayHiToStartTheConversation")}
        </span>
      </div>
    ) : null;

  if (pageMode) {
    const needsSetup = metadata.multiplayerSetup !== true && (!hasConnection || !hasCharacters);
    const status =
      scheduleState === "generating"
        ? `${localizeUi("ui.chat.conversationquicksetup.generatingSchedule")}...`
        : scheduleState === "done"
          ? localizeUi("ui.chat.conversationquicksetup.readySayHiToStartTheConversation")
          : needsSetup
            ? localizeUi(missingSetup.connection ? "chat.setupPage.needsModel" : "chat.setupPage.needsCharacter")
            : null;
    return (
      <SetupPage
        kind="conversation"
        eyebrow={localizeUi("navigation.chatSidebar.new.conversation")}
        title={
          <SetupTitleField
            name={chat.name}
            placeholder={localizeUi("ui.chat.conversationquicksetup.conversationName")}
            onRename={(value) => {
              setUserEditedName(true);
              updateChat.mutate({ id: chat.id, name: value });
            }}
          />
        }
        subtitle={localizeUi("chat.setupPage.conversationIntro")}
        onClose={onDismiss}
        inert={scheduleState !== "idle"}
        bar={
          <>
            <span className="ov-setup__status" role="status">
              {scheduleState === "generating" ? <Spinner size="sm" className="text-[var(--primary)]" /> : null}
              {status}
            </span>
            <span className="ov-setup__defaults">
              {defaultsAction({
                autonomousMessages: autonomousEnabled,
                conversationSchedulesEnabled: generateSchedule,
                characterCommands: commandsEnabled,
                conversationCommandToggles,
                chatParameters: customizeParameters ? generationParameters : null,
                customSystemPrompt: customConversationPromptEnabled ? conversationSystemPromptDraft : null,
              })}
            </span>
            <button
              type="button"
              onClick={() => {
                // The page asks a card's questions on Start, where the wizard asked them on Next.
                if (!needsSetup && !pageOnboardingAnswered && askOnboardingOnNext()) return;
                void handleStartChatting();
              }}
              disabled={needsSetup || scheduleState !== "idle"}
              className="ov-setup__btn is-primary"
            >
              {/* One label on every width and in every mode (QC panel 5, X14). */}
              {localizeUi("chat.setupPage.start")}
            </button>
          </>
        }
      >
        <SetupSection title={localizeUi("chat.setupPage.who")}>
          <OvRow
            label={
              chatCharIds.length > 1
                ? localizeUi("ui.chat.conversationquicksetup.groupChatCount", { count: chatCharIds.length })
                : localizeUi("chat.setupPage.messaging")
            }
            top
          >
            <div className="ov-grow ov-setup__field">{renderConversationCharacters()}</div>
          </OvRow>
          <OvRow label={localizeUi("chat.setupPage.yourPersona")} top>
            <div className="ov-grow ov-setup__field">{renderConversationPersona()}</div>
          </OvRow>
        </SetupSection>
        <SetupSection title={localizeUi("chat.setupPage.howTheyTalk")}>
          <OvRow label={localizeUi("chat.settings.connectionModel.label")}>
            <div className="ov-grow ov-setup__field">
              {renderConversationConnectionSelect()}
              {renderConversationConnectionSetup()}
            </div>
          </OvRow>
          <OvRow label={localizeUi("chat.toolbar.preset")} hint={localizeUi("chat.setupPage.presetHint")}>
            <div className="ov-grow ov-setup__field">{renderConversationPresetPicker()}</div>
          </OvRow>
        </SetupSection>
        <SetupMoreOptions summary={localizeUi("chat.setupPage.conversationMore")}>
          <MultiplayerPrepareButton chatId={chat.id} prepared={metadata.multiplayerSetup === true} />
          <SetupBlock title={localizeUi("chat.setupPage.messagesAndCommands")}>{renderAutomationStep()}</SetupBlock>
          <SetupBlock title={localizeUi("chat.setupPage.customPrompt")}>{renderConversationCustomPrompt()}</SetupBlock>
          <SetupBlock title={localizeUi("chat.setupPage.parameters")}>{renderConversationParameters()}</SetupBlock>
        </SetupMoreOptions>
        {onboardingModal}
      </SetupPage>
    );
  }

  return (
    <>
      <WizardBackdrop />
      {onboardingModal}
      {/* Hidden only while the questions window is actually shown: if its card
          drops out (deleted or turned off elsewhere), the wizard comes back. */}
      {!onboardingWindowShown && (
        <SetupWizardShell
          title={localizeUi("navigation.chatSidebar.new.conversation")}
          steps={CONVERSATION_STEPS}
          step={step}
          currentStep={currentStep}
          animationKey={`conversation-${currentStep.key}`}
          onClose={onDismiss}
          onBack={step > 0 ? goBack : undefined}
          onSkip={onDismiss}
          onPrimary={isLast ? handleStartChatting : goNext}
          primaryLabel={isLast ? "Start Chatting" : "Next"}
          primaryIcon={isLast ? <MessageCircle size="0.75rem" /> : <ChevronRight size="0.75rem" />}
          primaryDisabled={metadata.multiplayerSetup !== true && isLast && (!hasConnection || !hasCharacters)}
          secondaryAction={
            isLast
              ? defaultsAction({
                  autonomousMessages: autonomousEnabled,
                  conversationSchedulesEnabled: generateSchedule,
                  characterCommands: commandsEnabled,
                  conversationCommandToggles,
                  chatParameters: customizeParameters ? generationParameters : null,
                  customSystemPrompt: customConversationPromptEnabled ? conversationSystemPromptDraft : null,
                })
              : undefined
          }
          validationContent={validationContent}
          busyContent={busyContent}
          tip={
            <FeatureTip id="chatDefaultsConversation" when={defaultsTipDue && isLast} className="mb-3">
              {localizeUi("featureTips.chatDefaultsConversation")}
            </FeatureTip>
          }
        >
          {content}
        </SetupWizardShell>
      )}
    </>
  );
}

// Roleplay Setup Wizard — step-by-step guided setup

function RoleplaySetupWizard({
  chat,
  onFinish,
  onDismiss = onFinish,
  defaultsApplied,
  defaultsAction,
}: WizardWithDefaultsProps) {
  const { t: localizeUi } = useUiTranslation();
  const localizeText = useLocalizedUiText();
  const defaultDisplayStyle = useUIStore((state) => state.roleplayDisplayStyle);
  const STEPS = ROLEPLAY_STEPS;
  const roleplayConnectionSelectId = useId();
  // New layout: the setup is the page in the chat's own tab instead of a step-by-step window.
  const pageMode = useOverhaulLook();
  const storyChoicesRef = useRef<InlineStoryChoicesHandle>(null);
  const [unansweredChoices, setUnansweredChoices] = useState(0);
  const [pageStarting, setPageStarting] = useState(false);
  // The page asks the cards' questions once, when Start is pressed.
  const [onboardingAnswered, setOnboardingAnswered] = useState(false);

  const [step, setStep] = useState(0);
  const currentStep = STEPS[step]!;
  const isLast = step === STEPS.length - 1;
  const [showChoiceModal, setShowChoiceModal] = useState(false);
  // Open in shortcut mode if the chat store flag was set (e.g. via right-click "Quick Start").
  const [shortcutMode, setShortcutMode] = useState(() => {
    const flag = useChatStore.getState().shouldOpenWizardInShortcutMode;
    if (flag) useChatStore.getState().setShouldOpenWizardInShortcutMode(false);
    return flag;
  });
  const [shortcutPresetId, setShortcutPresetId] = useState<string>("");
  // Feature tip: the third roleplay set up step by step, by someone who never used a profile.
  const [profileTipDue] = useState(
    () =>
      !defaultsApplied && featureTipCount(ROLEPLAY_FULL_SETUPS) >= 2 && featureTipCount(ROLEPLAY_PROFILE_USES) === 0,
  );
  // The quick-setup picker only shows the profile's starting persona; nothing is written until
  // the user picks one here (their pick then wins) or Apply & Start applies the profile.
  const [shortcutPersonaPicked, setShortcutPersonaPicked] = useState(false);
  const [profileBuilder, setProfileBuilder] = useState<ChatPreset | "new" | null>(null);
  useEffect(() => {
    setProfileBuilder(null);
  }, [chat.id]);

  const updateChat = useUpdateChat();
  const writeAutomatically = useAutomaticSetupWrite(chat.id);
  const updateMeta = useUpdateChatMetadata();
  const updateAgentConfig = useUpdateAgent();
  const createAgent = useCreateAgent();
  const createMessage = useCreateMessage(chat.id);
  const queryClient = useQueryClient();
  const openRightPanel = useUIStore((s) => s.openRightPanel);
  const roleplaySpriteScale = useUIStore((s) => s.roleplaySpriteScale);
  const musicPlayerSource = useUIStore((s) => s.musicPlayerSource);

  // Fetch full preset data to check for choice blocks (variables)
  const { data: presetFull, isLoading: presetFullLoading } = usePresetFull(chat.promptPresetId ?? null);

  const { data: connections } = useConnections();
  const sidecarModelDownloaded = useSidecarStore((state) => state.modelDownloaded);
  const sidecarModelDisplayName = useSidecarStore((state) => state.modelDisplayName);
  const { data: presets } = usePresets();
  const sidecarUseAsMainDefault = useSidecarStore((state) => state.config.useAsMainDefault && state.modelDownloaded);
  useOnlyModelPrePick(
    chat,
    pageMode,
    connections as Array<{ id: string; provider?: string | null; isDefault?: unknown }> | undefined,
    sidecarUseAsMainDefault,
    writeAutomatically,
  );
  // A chat without its own Model follows Main; with no Main either, the page can't start a chat that replies.
  const pageHasModel =
    !!chat.connectionId ||
    sidecarUseAsMainDefault ||
    !connections ||
    (connections as Array<{ isDefault?: unknown }>).some((option) => isConnectionFlagTrue(option.isDefault));
  const { data: defaultPreset } = useDefaultPreset();
  const { data: allPersonas } = usePersonas();
  const { data: libraryCharacters } = useCharacters();
  const chatCards = useCardsByIds([
    ...getChatCharacterIds(chat),
    ...(chat.personaCharacterId ? [chat.personaCharacterId] : []),
  ]);
  const allCharacters = useMemo(
    () =>
      mergeCardsById(
        libraryCharacters as
          Array<{ id: string; data: unknown; comment?: string | null; avatarPath: string | null }> | undefined,
        chatCards,
      ),
    [libraryCharacters, chatCards],
  );
  const { data: lorebooks } = useLorebooks();
  const { data: agentConfigs, isLoading: agentConfigsLoading } = useAgentConfigs();
  const { data: installedAgentManifests = [], isLoading: installedAgentsLoading } = useCapabilityAgentRegistry();
  // Downloaded agents are listed under their Library section (Pictures & sound, Trackers…), as on the Agents page
  // (QC panel 7 p11-10); the user's own agents keep the Writer/Tracker/Misc/Custom groups.
  const { data: agentCatalog } = useCapabilityCatalog();
  const librarySectionByPackage = useMemo(
    () => new Map((agentCatalog?.packages ?? []).map((entry) => [entry.manifest.id, sectionOf(entry)])),
    [agentCatalog],
  );

  // Chat settings profiles for the shortcut view (legacy hooks/types still use "chat preset").
  const supportsNarrativeDirectorSecretPlot = (chat as unknown as { mode?: string }).mode === "roleplay";
  const chatPresetMode: ChatMode = "roleplay";
  const activeChatMode = ((chat as unknown as { mode?: ChatMode }).mode ?? "roleplay") as ChatMode;
  const { data: chatPresetsData } = useChatPresets(chatPresetMode);
  const chatPresetList = useMemo(() => (chatPresetsData ?? []) as ChatPreset[], [chatPresetsData]);
  const shortcutPreset = chatPresetList.find((preset) => preset.id === shortcutPresetId) ?? null;
  const applyChatPreset = useApplyChatPreset();

  // The player card from either library, as the library it lives in now (#10015). Only a player in Personas
  // reads as this chat's persona, so a card moved to Characters isn't added back to that list.
  const chatPlayerId = chatPlayerCardId(chat);
  const { data: chatPersona } = usePersona(
    chatPlayerId && allPersonas?.some((persona) => persona.id === chatPlayerId) ? chatPlayerId : null,
    { inChat: true },
  );
  const personas = useMemo(() => withChatPersona(allPersonas, chatPersona), [allPersonas, chatPersona]);
  const listedPlayer = findChatPlayerCard(chat, allCharacters, personas);
  const playerPersonaValue = listedPlayer?.library === "persona" ? listedPlayer.card.id : null;
  const playerCharacterValue = listedPlayer?.library === "character" ? listedPlayer.card.id : null;
  // The profile's player card from either library (a profile saved while playing a character names it too).
  const shortcutProfilePlayer = useMemo(() => {
    if (shortcutPersonaPicked) return null;
    const personaId = chatPresetList.find((preset) => preset.id === shortcutPresetId)?.settings.personaId;
    return personaId ? findChatPlayerCard({ personaId }, allCharacters, personas) : null;
  }, [shortcutPersonaPicked, chatPresetList, shortcutPresetId, allCharacters, personas]);
  const characters = useMemo(
    () =>
      (allCharacters ?? []) as Array<{ id: string; data: string; comment?: string | null; avatarPath: string | null }>,
    [allCharacters],
  );
  const connectionOptions = useMemo(
    () =>
      appendLocalSidecarConnectionOption(
        (connections ?? []) as ConnectionSetupOption[],
        sidecarModelDownloaded,
        sidecarModelDisplayName,
      ),
    [connections, sidecarModelDisplayName, sidecarModelDownloaded],
  );
  const selectedConnection = useMemo(
    () => connectionOptions.find((connection) => connection.id === chat.connectionId) ?? null,
    [connectionOptions, chat.connectionId],
  );
  const parameterDefaults = useMemo(
    () =>
      getEditableGenerationParameters(
        ROLEPLAY_PARAMETER_DEFAULTS,
        selectedConnection?.defaultParameters,
        selectedConnection?.provider,
      ),
    [selectedConnection?.defaultParameters, selectedConnection?.provider],
  );

  const metadata = useMemo(() => {
    return readChatMetadata(chat);
  }, [chat]);
  // What the greeting fill reads when the wizard finishes. Refs, not closure
  // values: the greetings are written after awaits, and the persona or variables
  // may have changed while those ran.
  const chatPersonaIdRef = useRef(chat.personaId);
  const chatVariablesRef = useRef<unknown>(metadata.macroVariables);
  useEffect(() => {
    chatPersonaIdRef.current = chat.personaId;
    chatVariablesRef.current = metadata.macroVariables;
  }, [chat.personaId, metadata.macroVariables]);
  // The persona the player created from a card's template, and the character
  // answers saved with it. Set by the questions window, never persisted: it lives
  // only as long as this wizard.
  const createdPersonaRef = useRef<{
    template: OnboardingPersonaTemplate;
    personaId: string;
    characterAnswers: Record<string, string>;
  } | null>(null);
  const [customizeParameters, setCustomizeParameters] = useState(
    () => !!parseEditableGenerationParameters(metadata.chatParameters),
  );
  const [generationParameters, setGenerationParameters] = useState<EditableGenerationParameters>(() =>
    getEditableGenerationParameters(parameterDefaults, metadata.chatParameters),
  );

  useEffect(() => {
    setGenerationParameters(getEditableGenerationParameters(parameterDefaults, metadata.chatParameters));
  }, [parameterDefaults, metadata.chatParameters]);

  useEffect(() => {
    setCustomizeParameters(!!parseEditableGenerationParameters(metadata.chatParameters));
  }, [metadata.chatParameters]);

  const persistedChatCharIds: string[] = useMemo(() => {
    return typeof chat.characterIds === "string" ? JSON.parse(chat.characterIds) : (chat.characterIds ?? []);
  }, [chat.characterIds]);
  const [chatCharIds, setChatCharIds] = useState<string[]>(persistedChatCharIds);

  useEffect(() => {
    setChatCharIds(persistedChatCharIds);
  }, [persistedChatCharIds]);

  // Search state for the agent picker
  const [agentSearch, setAgentSearch] = useState("");
  const [agentAddPreview, setAgentAddPreview] = useState<AgentAddPreview | null>(null);
  // An agent's settings opened here and left for another agent wait for it: picking another agent dropped the open
  // one's edits without a word (QC panel 8 V-52). Opening it again shows them; adding or removing it clears them.
  const agentAddDraftsRef = useRef(new Map<string, AgentAddPreview>());

  // Card questions, asked when leaving the Persona & Characters step (on the setup page: on Start).
  const finishWizardRef = useRef<(() => Promise<void>) | null>(null);
  const {
    onboardingCharacter,
    setOnboardingCharacterId,
    personaTemplateCharacters,
    windowShown: onboardingWindowShown,
    askOnNext: askOnboardingOnNext,
    forgetCharacter: forgetOnboardingCharacter,
    onboardingMarker,
    modal: onboardingModal,
  } = useWizardOnboarding({
    chat,
    characters,
    chatCharIds,
    personas,
    // The setup page has no steps: answering the questions starts the chat, as Start would have.
    onAdvance: useCallback(() => {
      if (pageMode) {
        setOnboardingAnswered(true);
        void finishWizardRef.current?.();
        return;
      }
      setStep((s) => s + 1);
      setAgentSearch("");
      setAgentAddPreview(null);
    }, [pageMode]),
    // Kept for the greetings written at the end. Replaced on every Create, so a
    // second persona never fills greetings with the first one's answers. Back and
    // Next reopens the window for the card questions alone, which creates nothing:
    // the persona made earlier still stands, only the character answers changed.
    onFinished: useCallback(
      (personaId: string | null, cardVariables: Record<string, string>, template: OnboardingPersonaTemplate | null) => {
        const created = createdPersonaRef.current;
        createdPersonaRef.current = personaId
          ? template
            ? { template, personaId, characterAnswers: cardVariables }
            : null
          : created && { ...created, characterAnswers: cardVariables };
      },
      [],
    ),
  });

  const activeLorebookIds: string[] = useMemo(
    () =>
      (Array.isArray(metadata.activeLorebookIds) ? metadata.activeLorebookIds : []).filter(
        (id: unknown): id is string => typeof id === "string",
      ),
    [metadata.activeLorebookIds],
  );
  const activeAgentIds: string[] = useMemo(
    () =>
      (Array.isArray(metadata.activeAgentIds) ? metadata.activeAgentIds : []).filter(
        (id: unknown): id is string => typeof id === "string",
      ),
    [metadata.activeAgentIds],
  );
  const readLatestActiveAgentIds = useCallback(() => {
    const latestChat = queryClient.getQueryData<Chat>(chatKeys.detail(chat.id));
    return latestChat ? readChatActiveAgentIds(latestChat) : [...activeAgentIds];
  }, [activeAgentIds, chat.id, queryClient]);
  const agentsEnabled = metadata.enableAgents === true;
  const agentConfigsByType = useMemo(() => {
    const map = new Map<string, AgentConfigRow>();
    for (const config of (agentConfigs ?? []) as AgentConfigRow[]) {
      map.set(config.type, config);
    }
    return map;
  }, [agentConfigs]);
  const installedAgentIds = useMemo(
    () => new Set(installedAgentManifests.map((agent) => agent.id)),
    [installedAgentManifests],
  );
  const availableAgents = useMemo(() => {
    const agents: AvailableAgent[] = [];
    for (const agent of installedAgentManifests) {
      if (agent.libraryHidden) continue;
      if (!isAgentManifestAvailableInChatMode(activeChatMode, agent)) continue;
      const existing = agentConfigsByType.get(agent.id);
      if (existing && isAgentConfigDeleted(existing.settings)) continue;
      agents.push({
        id: agent.id,
        name: agent.name,
        description: existing?.description ?? agent.description,
        category: agent.category,
        phase: normalizeAgentPhaseForType(agent.id, existing?.phase ?? agent.phase),
        builtIn: true,
        runtimeDisabled: isBuiltInAgentRuntimeDisabled(agent.id),
        execution: agent.execution,
        packageId: agent.packageId,
      });
    }
    for (const config of (agentConfigs ?? []) as AgentConfigRow[]) {
      if (isAgentConfigDeleted(config.settings)) continue;
      if (isRetiredBuiltInAgentId(config.type)) continue;
      if (installedAgentIds.has(config.type)) continue;
      agents.push({
        id: config.type,
        name: config.name,
        description: config.description,
        category: "custom",
        phase: normalizeAgentPhaseForType(config.type, config.phase),
        builtIn: false,
        runtimeDisabled: false,
        execution: "pipeline",
      });
    }
    return agents;
  }, [activeChatMode, agentConfigs, agentConfigsByType, installedAgentIds, installedAgentManifests]);

  const getPromptOptionsForAgent = useCallback(
    (agentId: string) => {
      const config = agentConfigsByType.get(agentId);
      const settings = mergeBuiltInAgentSettings(agentId, config?.settings);
      return getAgentPromptTemplateOptions({
        promptTemplate: config?.promptTemplate || "",
        fallbackPromptTemplate: getDefaultAgentPrompt(agentId),
        settings,
      });
    },
    [agentConfigsByType],
  );

  // Character name helper
  const charInfoMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof parseCharacterDisplayData>>();
    for (const c of characters) {
      map.set(c.id, parseCharacterDisplayData(c));
    }
    return map;
  }, [characters]);

  const getCharacterInfo = useCallback(
    (c: { id?: string; data: string; comment?: string | null }) => {
      if (c.id && charInfoMap.has(c.id)) return charInfoMap.get(c.id)!;
      return parseCharacterDisplayData(c);
    },
    [charInfoMap],
  );

  const charName = useCallback(
    (c: { id?: string; data: string; comment?: string | null }) => getCharacterInfo(c).name,
    [getCharacterInfo],
  );

  const charTitle = useCallback(
    (c: { id?: string; data: string; comment?: string | null }) => getCharacterTitle(getCharacterInfo(c)),
    [getCharacterInfo],
  );

  const agentAddSpriteSubjects = useMemo<AgentAddSpriteSubject[]>(() => {
    const selectedCharacters = chatCharIds
      .map((characterId) => characters.find((character) => character.id === characterId))
      .filter(
        (character): character is { id: string; data: string; comment?: string | null; avatarPath: string | null } =>
          Boolean(character),
      );
    const player = findChatPlayerCard(chat, characters, personas);
    const selectedPersona = player?.library === "persona" ? player.card : null;
    const identityCharacter =
      player?.library === "character" && !chatCharIds.includes(player.card.id) ? player.card : null;
    return [
      ...(identityCharacter
        ? [
            {
              id: identityCharacter.id,
              name: charName(identityCharacter),
              subtitle: charTitle(identityCharacter),
              avatarPath: identityCharacter.avatarPath ?? null,
            },
          ]
        : []),
      ...selectedCharacters.map((character) => ({
        id: character.id,
        name: charName(character),
        subtitle: charTitle(character),
        avatarPath: character.avatarPath ?? null,
      })),
      ...(selectedPersona
        ? [
            {
              id: selectedPersona.id,
              name: selectedPersona.name,
              subtitle: selectedPersona.comment || "Persona",
              avatarPath: selectedPersona.avatarPath ?? null,
            },
          ]
        : []),
    ];
  }, [chat, chatCharIds, charName, charTitle, characters, personas]);

  // Track whether the user has manually edited the chat name.
  // The Connection step's Name input flips this to true onBlur when the
  // user changes it, which suppresses auto-rename on character selection.
  const [userEditedName, setUserEditedName] = useState(defaultsApplied);

  // Build an auto-generated chat name from character IDs
  // One rule wherever the chat started (QC panel 3 #12): its characters' names, numbered when another chat has it.
  const buildAutoName = useCallback(
    (charIds: string[]) => {
      return newChatName(
        charIds.map((id) => charInfoMap.get(id)?.name),
        "New Roleplay",
        queryClient.getQueryData<Chat[]>(chatKeys.list()),
        chat,
      );
    },
    [charInfoMap, chat, queryClient],
  );

  // Mutations
  const setConnection = useCallback(
    (connectionId: string | null) => {
      updateChat.mutate({ id: chat.id, connectionId });
    },
    [chat.id, updateChat],
  );

  const setPreset = useCallback(
    (presetId: string | null) => {
      updateChat.mutate({ id: chat.id, promptPresetId: presetId });
    },
    [chat.id, updateChat],
  );

  // Auto-select the default preset for new chats
  useEffect(() => {
    if (!defaultsApplied && !chat.promptPresetId && defaultPreset?.id) {
      void writeAutomatically({ promptPresetId: defaultPreset.id }).catch(() => undefined);
    }
  }, [defaultPreset?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const setPersona = useCallback(
    (personaId: string | null) => {
      updateChat.mutate({ id: chat.id, playerCardId: personaId });
    },
    [chat.id, updateChat],
  );
  const setPersonaCharacter = useCallback(
    (characterId: string | null) => {
      updateChat.mutate({ id: chat.id, playerCardId: characterId });
    },
    [chat.id, updateChat],
  );

  const createInitialGreetingForCharacter = useCallback(
    async (charId: string) => {
      const char = characters.find((c) => c.id === charId);
      if (!char) return;
      try {
        const parsed = typeof char.data === "string" ? JSON.parse(char.data) : char.data;
        let firstMes = (parsed as { first_mes?: string }).first_mes;
        let altGreetings = (parsed as { alternate_greetings?: string[] }).alternate_greetings ?? [];
        // Only the card whose template made the player's persona, and only while
        // the chat still uses that persona: otherwise the greeting is written as is.
        const created = createdPersonaRef.current;
        if (
          created &&
          shouldFillGreetingFromPersona(
            { cardId: created.template.cardId, personaId: created.personaId },
            charId,
            chatPersonaIdRef.current,
          )
        ) {
          const stored = chatVariablesRef.current;
          const chatVariables = Object.fromEntries(
            Object.entries(stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {}).filter(
              (entry): entry is [string, string] => typeof entry[1] === "string",
            ),
          );
          const characterAnswers = { ...chatVariables, ...created.characterAnswers };
          const fill = (text: string) =>
            resolveOnboardingGreeting(
              created.template.onboarding,
              created.template.personaAnswers,
              text,
              characterAnswers,
            );
          if (firstMes) firstMes = fill(firstMes);
          altGreetings = altGreetings.map((greeting) => (typeof greeting === "string" ? fill(greeting) : greeting));
        }
        if (firstMes) {
          const msg = await createMessage.mutateAsync({ role: "assistant", content: firstMes, characterId: charId });
          if (msg?.id && altGreetings.length > 0) {
            await addSilentGreetingSwipes(chat.id, msg.id, altGreetings);
            queryClient.invalidateQueries({ queryKey: chatKeys.messages(chat.id) });
          }
        }
      } catch {
        /* ignore */
      }
    },
    [characters, chat.id, createMessage, queryClient],
  );

  const toggleCharacter = useCallback(
    (charId: string) => {
      const current = [...chatCharIds];
      const idx = current.indexOf(charId);
      if (idx >= 0) {
        current.splice(idx, 1);
        setChatCharIds(current);
        // Re-adding the card later must not silently restore "Create your persona".
        forgetOnboardingCharacter(charId);
        // Auto-rename the chat if the user hasn't manually edited the name
        const updateData: { id: string; characterIds: string[]; name?: string } = {
          id: chat.id,
          characterIds: current,
        };
        if (!userEditedName) updateData.name = buildAutoName(current);
        updateChat.mutate(updateData);
      } else {
        current.push(charId);
        setChatCharIds(current);
        const updateData: { id: string; characterIds: string[]; name?: string } = {
          id: chat.id,
          characterIds: current,
        };
        if (!userEditedName) updateData.name = buildAutoName(current);
        updateChat.mutate(updateData);
      }
    },
    [buildAutoName, chat.id, chatCharIds, forgetOnboardingCharacter, updateChat, userEditedName],
  );

  // Adds a folder's characters (from the picker's "Add all"), skipping ones already in the chat.
  const addCharacterIds = useCallback(
    (ids: string[]) => {
      const newIds = ids.filter((id, index) => !chatCharIds.includes(id) && ids.indexOf(id) === index);
      if (newIds.length === 0) return;
      const nextCharacterIds = [...chatCharIds, ...newIds];
      setChatCharIds(nextCharacterIds);
      const updateData: { id: string; characterIds: string[]; name?: string } = {
        id: chat.id,
        characterIds: nextCharacterIds,
      };
      if (!userEditedName) updateData.name = buildAutoName(nextCharacterIds);
      updateChat.mutate(updateData);
    },
    [buildAutoName, chat.id, chatCharIds, updateChat, userEditedName],
  );

  const toggleLorebook = useCallback(
    (lbId: string) => {
      const current = [...activeLorebookIds];
      const idx = current.indexOf(lbId);
      if (idx >= 0) current.splice(idx, 1);
      else current.push(lbId);
      updateMeta.mutate({ id: chat.id, activeLorebookIds: current });
    },
    [chat.id, activeLorebookIds, updateMeta],
  );
  const addLorebooks = useCallback(
    (ids: string[]) => {
      const next = [...activeLorebookIds, ...ids.filter((id) => !activeLorebookIds.includes(id))];
      updateMeta.mutate({ id: chat.id, activeLorebookIds: next });
    },
    [chat.id, activeLorebookIds, updateMeta],
  );

  // Default the shortcut dropdown once profiles load. Prefer (in order):
  //  1) the profile already applied to this chat,
  //  2) the user's starred / active profile for the mode,
  //  3) the built-in Default profile.
  useEffect(() => {
    if (shortcutPresetId) return;
    if (chatPresetList.length === 0) return;
    const appliedId = (metadata.appliedChatPresetId as string | undefined) ?? null;
    const applied = appliedId ? chatPresetList.find((p) => p.id === appliedId) : null;
    const starred = chatPresetList.find((p) => p.isActive);
    const fallback = chatPresetList.find((p) => p.isDefault);
    const pick = applied ?? starred ?? fallback;
    if (pick) setShortcutPresetId(pick.id);
  }, [chatPresetList, shortcutPresetId, metadata.appliedChatPresetId]);

  const [shortcutApplying, setShortcutApplying] = useState(false);

  const finishWizard = useCallback(async () => {
    await updateMeta.mutateAsync({
      id: chat.id,
      chatParameters: customizeParameters ? generationParameters : null,
    });
    if (metadata.multiplayerSetup !== true) {
      for (const charId of chatCharIds) await createInitialGreetingForCharacter(charId);
    }
    useChatStore.getState().clearPendingNewChatSetup(chat.id);
    bumpFeatureTipCount(ROLEPLAY_FULL_SETUPS);
    onFinish();
  }, [
    chat.id,
    chatCharIds,
    createInitialGreetingForCharacter,
    customizeParameters,
    generationParameters,
    onFinish,
    updateMeta,
    metadata.multiplayerSetup,
  ]);
  useEffect(() => {
    finishWizardRef.current = finishWizard;
  }, [finishWizard]);

  const seedInitialGreetingsIfEmpty = useCallback(async () => {
    if (metadata.multiplayerSetup === true) return;
    if (chatCharIds.length === 0) return;
    try {
      const messages = await api.get<Array<Pick<Message, "role">>>(`/chats/${chat.id}/messages`);
      const hasNonSystemMessage = messages.some((message) => message.role !== "system");
      if (hasNonSystemMessage) return;
    } catch {
      return;
    }
    for (const charId of chatCharIds) {
      await createInitialGreetingForCharacter(charId);
    }
  }, [chat.id, chatCharIds, createInitialGreetingForCharacter, metadata.multiplayerSetup]);

  const handleShortcutApply = useCallback(async () => {
    if (!shortcutPresetId) {
      await seedInitialGreetingsIfEmpty();
      onFinish();
      return;
    }
    let profileApplied = false;
    try {
      setShortcutApplying(true);
      // The persona picked in this step wins over the profile's starting persona: the apply leaves it in place,
      // so the chat is not told it switched to the profile's persona and back.
      await applyChatPreset.mutateAsync({
        presetId: shortcutPresetId,
        chatId: chat.id,
        keepPersona: shortcutPersonaPicked,
      });
      profileApplied = true;
      bumpFeatureTipCount(ROLEPLAY_PROFILE_USES);
    } catch {
      /* fall through — still close the wizard */
    } finally {
      await seedInitialGreetingsIfEmpty();
      if (profileApplied) useChatStore.getState().clearPendingNewChatSetup(chat.id);
      setShortcutApplying(false);
      onFinish();
    }
  }, [shortcutPresetId, shortcutPersonaPicked, chat.id, applyChatPreset, onFinish, seedInitialGreetingsIfEmpty]);

  const [addingAgentToChat, setAddingAgentToChat] = useState(false);

  // Wait for the selected preset to save and load before deciding whether it has choices.
  const isPresetStep = currentStep.key === "preset";
  const nextDisabled = isPresetStep && (updateChat.isPending || (!!chat.promptPresetId && presetFullLoading));

  const next = useCallback(() => {
    if (isLast) {
      void finishWizard();
    } else {
      // When leaving the preset step (index 1), show the choice modal if the preset has variables
      if (currentStep.key === "preset" && chat.promptPresetId && presetFull?.choiceBlocks?.length) {
        setShowChoiceModal(true);
        return;
      }
      // Leaving the participants step: ask every chosen card's own questions,
      // and the persona's when one is being created. Either reason opens it.
      if (currentStep.key === "participants" && askOnboardingOnNext()) return;
      setStep((s) => s + 1);
      setAgentSearch("");
      setAgentAddPreview(null);
    }
  }, [
    isLast,
    finishWizard,
    currentStep.key,
    chat.promptPresetId,
    presetFull?.choiceBlocks?.length,
    askOnboardingOnNext,
  ]);

  const previous = useCallback(() => {
    setStep((s) => Math.max(0, s - 1));
    setAgentSearch("");
    setAgentAddPreview(null);
  }, []);

  const openAgentAddPreview = useCallback(
    (agent: AvailableAgent) => {
      if (agentAddPreview && agentAddPreview.agent.id !== agent.id)
        agentAddDraftsRef.current.set(agentAddPreview.agent.id, agentAddPreview);
      const draft = agentAddDraftsRef.current.get(agent.id);
      if (draft) {
        setAgentAddPreview(draft);
        return;
      }
      const config = agentConfigsByType.get(agent.id) ?? null;
      const mergedSettings = mergeBuiltInAgentSettings(agent.id, config?.settings);
      const intervalMeta = getAgentRunIntervalMeta(agent.id, agent.builtIn);
      setAgentAddPreview({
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
          allowSecretPlot: supportsNarrativeDirectorSecretPlot,
          chatCharacters: chatCharIds.map((id) => ({ id, name: charInfoMap.get(id)?.name ?? id })),
        }),
      });
    },
    [
      agentAddPreview,
      agentConfigsByType,
      charInfoMap,
      chatCharIds,
      metadata,
      musicPlayerSource,
      roleplaySpriteScale,
      supportsNarrativeDirectorSecretPlot,
    ],
  );

  const removeAgentFromChat = useCallback(
    (agentId: string) => {
      const latestActiveAgentIds = readLatestActiveAgentIds();
      updateMeta.mutate({
        id: chat.id,
        activeAgentIds: latestActiveAgentIds.filter((id) => id !== agentId),
      });
      agentAddDraftsRef.current.delete(agentId);
      if (agentAddPreview?.agent.id === agentId) setAgentAddPreview(null);
    },
    [agentAddPreview?.agent.id, chat.id, readLatestActiveAgentIds, updateMeta],
  );

  const confirmAddAgent = useCallback(async () => {
    if (!agentAddPreview) return;
    const { agent, config, contextSize, maxTokens, runInterval, setup } = agentAddPreview;
    const builtInMeta = installedAgentManifests.find((entry) => entry.id === agent.id) ?? null;
    let nextSettings: Record<string, unknown> = {
      ...mergeBuiltInAgentSettings(agent.id, config?.settings),
      contextSize,
      maxTokens: normalizeAgentMaxTokens(maxTokens),
    };
    const intervalMeta = getAgentRunIntervalMeta(agent.id, !!builtInMeta);
    // Illustrator saves its Run Interval to this chat, so the agent's value stays the default for other chats.
    if (intervalMeta && runInterval != null && agent.id !== "illustrator") nextSettings.runInterval = runInterval;
    nextSettings = applyAgentAddSetupToAgentSettings(agent.id, setup, nextSettings, {
      allowSecretPlot: supportsNarrativeDirectorSecretPlot,
    });
    const nextEnabledTools = nextSettings.enabledTools;
    if (
      builtInMeta &&
      (!Array.isArray(nextEnabledTools) ||
        (agent.id === "spotify" && nextSettings.musicProvider === "spotify" && nextEnabledTools.length === 0))
    ) {
      nextSettings.enabledTools = DEFAULT_AGENT_TOOLS[agent.id] ?? [];
    }

    setAddingAgentToChat(true);
    try {
      if (builtInMeta?.execution === "feature") {
        // Feature packages own their settings and runtime; chat activation is enough.
      } else if (config) {
        await updateAgentConfig.mutateAsync({ id: config.id, settings: nextSettings });
      } else if (builtInMeta) {
        await createAgent.mutateAsync({
          type: builtInMeta.id,
          name: agent.name,
          description: agent.description,
          phase: normalizeAgentPhaseForType(agent.id, agent.phase),
          connectionId: null,
          promptTemplate: "",
          settings: nextSettings,
        });
      }

      await updateMeta.mutateAsync({
        id: chat.id,
        enableAgents: true,
        activeAgentIds: Array.from(new Set([...readLatestActiveAgentIds(), agent.id])),
        ...buildAgentAddMetadataPatch(agent.id, setup, metadata, {
          allowSecretPlot: supportsNarrativeDirectorSecretPlot,
          defaultPromptTemplateId: resolveDefaultAgentPromptTemplateId(nextSettings),
          runInterval,
          illustratorDefaults: {
            includeCharacterAppearance: nextSettings.includeCharacterAppearance === true,
            useAvatarReferences: nextSettings.useAvatarReferences === true,
            runInterval: intervalMeta
              ? (normalizeIllustratorRunInterval(nextSettings.runInterval) ?? intervalMeta.defaultValue)
              : undefined,
          },
        }),
      });
      toast.success(
        localizeUi("ui.chat.chatsettingsdrawer.addedValue1YouCanAccessItsSettingsInAgents", { value1: agent.name }),
      );
      agentAddDraftsRef.current.delete(agent.id);
      setAgentAddPreview(null);
    } catch (error) {
      toastError(error, localizeUi("ui.chat.roleplaysetupwizard.couldNotAddThisAgentToTheChat"));
    } finally {
      setAddingAgentToChat(false);
    }
  }, [
    agentAddPreview,
    chat.id,
    createAgent,
    installedAgentManifests,
    metadata,
    readLatestActiveAgentIds,
    supportsNarrativeDirectorSecretPlot,
    updateAgentConfig,
    updateMeta,
    localizeUi,
  ]);

  // Step content renderers

  function renderDisplayStyle(withLegend = true) {
    return (
      <fieldset className="space-y-2" aria-label={withLegend ? undefined : localizeUi("chat.roleplayVn.displayStyle")}>
        {withLegend && <legend className={WIZARD_FIELD_LABEL}>{localizeUi("chat.roleplayVn.displayStyle")}</legend>}
        <div className="grid grid-cols-2 gap-2">
          {(["classic", "visual-novel"] as const).map((style) => (
            <label
              key={style}
              className={cn(
                "flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--primary)]",
                (metadata.roleplayDisplayStyle ?? defaultDisplayStyle) === style
                  ? "border-[var(--primary)] bg-[var(--primary)]/10"
                  : "border-[var(--border)]",
              )}
            >
              <input
                type="radio"
                name={`roleplay-display-${chat.id}`}
                value={style}
                checked={(metadata.roleplayDisplayStyle ?? defaultDisplayStyle) === style}
                onChange={() => updateMeta.mutate({ id: chat.id, roleplayDisplayStyle: style })}
                className="accent-[var(--primary)]"
              />
              {localizeUi(style === "classic" ? "chat.roleplayVn.classic" : "chat.roleplayVn.visualNovel")}
            </label>
          ))}
        </div>
        <p className="text-xs text-[var(--muted-foreground)]">{localizeUi("chat.roleplayVn.changeAnytime")}</p>
      </fieldset>
    );
  }

  function renderConnectionSelect() {
    return (
      <ConnectionSelect
        job={localizeUi("connections.picker.job.thisChat")}
        id={roleplayConnectionSelectId}
        value={chat.connectionId || null}
        aria-label={localizeUi("ui.chat.conversationquicksetup.connection")}
        onChange={setConnection}
        defaultLabel={followMainLabel(connectionOptions, localizeUi, sidecarUseAsMainDefault)}
        extraOptions={[{ value: "random", label: localizeUi("ui.game.gamesurfacecomponent.random") }]}
      />
    );
  }

  function renderConnectionSetupButton() {
    return (
      <>
        {connectionOptions.length === 0 && (
          <button
            onClick={() => {
              openAddConnection({ job: "main" });
              onFinish();
            }}
            className={WIZARD_SECONDARY_BUTTON_CLASS}
          >
            <Plug size="0.8125rem" />
            {localizeUi("ui.chat.conversationquicksetup.setUpAConnection")}
          </button>
        )}
      </>
    );
  }

  function renderParameters() {
    return (
      <SetupGenerationParametersPanel
        enabled={customizeParameters}
        value={generationParameters}
        connection={selectedConnection}
        onEnabledChange={setCustomizeParameters}
        onChange={setGenerationParameters}
      />
    );
  }

  function renderConnection() {
    return (
      <div className="space-y-4">
        <MultiplayerPrepareButton chatId={chat.id} prepared={metadata.multiplayerSetup === true} />
        {renderDisplayStyle()}
        <div className="space-y-1.5">
          <label className={WIZARD_FIELD_LABEL}>{localizeUi("ui.characters.metadatatab.name")}</label>
          <input
            type="text"
            name="chat-title-search"
            autoComplete="off"
            data-form-type="other"
            key={userEditedName ? "user" : chat.name}
            defaultValue={chat.name}
            onBlur={(event) => {
              const value = event.target.value.trim();
              if (value && value !== chat.name) {
                setUserEditedName(true);
                updateChat.mutate({ id: chat.id, name: value });
              }
            }}
            placeholder={localizeUi("ui.chat.roleplaysetupwizard.roleplayName")}
            className={WIZARD_INPUT_CLASS}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={roleplayConnectionSelectId} className={WIZARD_FIELD_LABEL}>
            {localizeUi("ui.chat.conversationquicksetup.connection")}
          </label>
          {renderConnectionSelect()}
        </div>
        {renderConnectionSetupButton()}
        {renderParameters()}
      </div>
    );
  }

  function renderPreset() {
    return (
      <div className="space-y-4">
        <PresetPickerField
          triggerClassName={WIZARD_INPUT_CLASS}
          value={chat.promptPresetId ?? ""}
          ariaLabel={localizeUi("chat.toolbar.preset")}
          presets={(presets ?? []) as LibraryPreset[]}
          onChange={(nextValue) => setPreset(nextValue || null)}
        />
        <section className="space-y-2 border-t border-[var(--border)] pt-4">
          <h4 className="text-sm font-semibold">{localizeUi("chat.setup.pickBackground")}</h4>
          <ActiveChatBackgroundPicker />
        </section>
      </div>
    );
  }

  function renderPersona() {
    return (
      <PersonaPicker
        value={onboardingCharacter ? null : playerPersonaValue}
        characterValue={onboardingCharacter ? null : playerCharacterValue}
        onChange={(personaId) => {
          setOnboardingCharacterId(null);
          setPersona(personaId);
        }}
        onCharacterChange={(characterId) => {
          setOnboardingCharacterId(null);
          setPersonaCharacter(characterId);
        }}
        onCreate={() => {
          setOnboardingCharacterId(null);
          useUIStore.getState().openModal("create-persona", { forChatId: chat.id });
        }}
        templates={personaTemplateCharacters}
        templateValue={onboardingCharacter?.character.id ?? null}
        onTemplateChange={(characterId) => {
          setOnboardingCharacterId(characterId);
          // The chat's saved persona matches the picker, so skipping the wizard
          // doesn't start the chat as the persona picked before.
          if (chat.personaId || chat.personaCharacterId) setPersona(null);
        }}
      />
    );
  }

  function renderCharacters() {
    const available = characters.filter(
      (c) => !chatCharIds.includes(c.id) && (c as { library?: unknown }).library !== "persona",
    );
    const addRandomCharacter = () => {
      const selected = new Set(chatCharIds);
      const pool = characters.filter((character) => {
        if (selected.has(character.id)) return false;
        return (character as { library?: unknown }).library !== "persona";
      });
      const character = pool[Math.floor(Math.random() * pool.length)];
      if (character) toggleCharacter(character.id);
    };

    return (
      <div className="space-y-2">
        <CharacterSelect
          kind="character"
          multiple
          value={chatCharIds}
          onChange={(ids) => {
            const id = changedId(chatCharIds, ids);
            if (id) toggleCharacter(id);
          }}
          badge={onboardingMarker}
          onPickGroup={addCharacterIds}
          getCharactersFor={`${chat.id}:characters`}
        />
        {chatCharIds.length === 0 ? (
          // A roleplay may start with no one picked; the AI then narrates (QC panel 6, p1-06).
          <p className="text-xs text-[var(--muted-foreground)]">{localizeUi("chat.setupPage.noCharactersNarrates")}</p>
        ) : null}
        {available.length > 0 && (
          <div className="mt-1.5 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--secondary)]/50">
            {available.length > 0 && (
              <button
                type="button"
                onClick={addRandomCharacter}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-all hover:bg-[var(--accent)]"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--primary)]/10 text-[var(--primary)] ring-1 ring-[var(--primary)]/25">
                  <Dices size="0.8125rem" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block truncate text-xs">
                    {localizeUi("ui.chat.conversationquicksetup.addRandomCharacter")}
                  </span>
                  <span className="block truncate text-[0.625rem] italic text-[var(--muted-foreground)]">
                    {localizeUi("ui.chat.conversationquicksetup.randomCharacterHint")}
                  </span>
                </div>
                <Plus size="0.75rem" className="text-[var(--muted-foreground)]" />
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  function renderParticipants() {
    return (
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label className={WIZARD_FIELD_LABEL}>{localizeUi("ui.chat.conversationquicksetup.yourPersona")}</label>
          {renderPersona()}
        </div>
        <div className="space-y-1.5">
          <label className={WIZARD_FIELD_LABEL}>
            {chatCharIds.length > 1 ? (
              <span className="flex items-center gap-1.5">
                <Users size="0.6875rem" />
                {localizeUi("ui.chat.roleplaysetupwizard.characters")} {chatCharIds.length}
              </span>
            ) : (
              localizeUi("navigation.topbar.characters")
            )}
          </label>
          {renderCharacters()}
        </div>
      </div>
    );
  }

  function renderLorebooks() {
    return (
      <LorebookListField
        lorebooks={(lorebooks ?? []) as LibraryLorebook[]}
        disabled={lorebooks === undefined}
        selectedIds={activeLorebookIds}
        onToggle={toggleLorebook}
        onAdd={addLorebooks}
        // A saved set fills this chat's lorebooks; changing them here afterwards leaves the set alone.
        onApplySet={(ids) => updateMeta.mutate({ id: chat.id, activeLorebookIds: ids })}
        triggerClassName={WIZARD_INPUT_CLASS}
      />
    );
  }

  function renderAgents() {
    const agentCategorySections = [
      { category: "writer", title: "Writer Agents" },
      { category: "tracker", title: "Tracker Agents" },
      { category: "misc", title: "Misc Agents" },
      { category: "custom", title: "Custom agents" },
    ] as const;
    const filteredAgents = availableAgents.filter((agent) => {
      const query = agentSearch.toLowerCase();
      return (
        agent.name.toLowerCase().includes(query) ||
        agent.description.toLowerCase().includes(query) ||
        agent.category.toLowerCase().includes(query)
      );
    });
    const knownAgentCategories = new Set<string>(agentCategorySections.map((section) => section.category));
    const unknownAgentCategories = Array.from(
      new Set(filteredAgents.map((agent) => agent.category).filter((category) => !knownAgentCategories.has(category))),
    );
    const librarySectionOf = (agent: AvailableAgent) =>
      agent.packageId ? librarySectionByPackage.get(agent.packageId) : undefined;
    const ungroupedAgents = filteredAgents.filter((agent) => !librarySectionOf(agent));
    const filteredAgentSections = [
      ...ORGANIZER_SECTIONS.map((id) => ({
        category: `library:${id}`,
        title: localizeUi(sectionLabelKey(id)),
        agents: filteredAgents.filter((agent) => librarySectionOf(agent) === id),
      })),
      ...agentCategorySections.map((section) => ({
        ...section,
        agents: ungroupedAgents.filter((agent) => agent.category === section.category),
      })),
      ...unknownAgentCategories.map((category) => ({
        category,
        title: category.trim()
          ? `${category.replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase())} Agents`
          : "Other Agents",
        agents: ungroupedAgents.filter((agent) => agent.category === category),
      })),
    ].filter((section) => section.agents.length > 0);
    const agentAddIntervalMeta = agentAddPreview
      ? getAgentRunIntervalMeta(agentAddPreview.agent.id, agentAddPreview.agent.builtIn)
      : null;
    const agentsLoading = agentConfigsLoading || installedAgentsLoading;

    const renderAgentPicker = () => (
      <>
        {agentAddPreview && (
          <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/70 p-3">
            <div className="flex items-start gap-2">
              <Sparkles size="0.875rem" className="mt-0.5 shrink-0 text-[var(--muted-foreground)]" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-[var(--foreground)]">{agentAddPreview.agent.name}</p>
                  <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-[0.5625rem] uppercase tracking-wide text-[var(--muted-foreground)]">
                    {agentAddPreview.agent.builtIn
                      ? agentAddPreview.agent.category
                      : localizeUi("ui.agents.toolcard.custom")}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-5 text-[var(--muted-foreground)]">
                  {getActiveAgentMenuDescription(agentAddPreview.agent.description) || "No description available."}
                </p>
              </div>
            </div>

            {agentAddPreview.agent.execution === "feature" ? (
              <p className="rounded-lg bg-[var(--accent)] px-3 py-2 text-[0.6875rem] text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                {localizeUi("ui.chat.roleplaysetupwizard.thisLetsCharactersInitiateTheDownloadedFeatureInThis")}
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="block text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                    {localizeUi("ui.agents.agenteditor.contextSize")}
                  </span>
                  <DraftNumberInput
                    min={1}
                    value={agentAddPreview.contextSize}
                    onCommit={(value) => {
                      setAgentAddPreview((current) =>
                        current
                          ? {
                              ...current,
                              contextSize: Math.max(1, value),
                            }
                          : current,
                      );
                    }}
                    disabled={addingAgentToChat}
                    selectOnFocus
                    className={WIZARD_NUMBER_INPUT_CLASS}
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                    {localizeUi("ui.agents.agenteditor.maxOutputTokens")}
                  </span>
                  <DraftNumberInput
                    min={MIN_AGENT_MAX_TOKENS}
                    value={agentAddPreview.maxTokens}
                    onCommit={(value) => {
                      setAgentAddPreview((current) =>
                        current
                          ? {
                              ...current,
                              maxTokens: normalizeAgentMaxTokensInputValue(value),
                            }
                          : current,
                      );
                    }}
                    disabled={addingAgentToChat}
                    selectOnFocus
                    className={WIZARD_NUMBER_INPUT_CLASS}
                  />
                </label>
              </div>
            )}

            {agentAddIntervalMeta && agentAddPreview.runInterval != null && (
              <label className="space-y-1">
                <span className="block text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                  {localizeText(agentAddIntervalMeta.label)}
                </span>
                <DraftNumberInput
                  min={agentAddIntervalMeta.min ?? 1}
                  max={agentAddIntervalMeta.max}
                  value={agentAddPreview.runInterval}
                  onCommit={(value) => {
                    setAgentAddPreview((current) =>
                      current
                        ? {
                            ...current,
                            runInterval: Math.max(
                              agentAddIntervalMeta.min ?? 1,
                              Math.min(agentAddIntervalMeta.max, value),
                            ),
                          }
                        : current,
                    );
                  }}
                  disabled={addingAgentToChat}
                  selectOnFocus
                  className={WIZARD_NUMBER_INPUT_CLASS}
                />
                <span className="block text-[0.5625rem] text-[var(--muted-foreground)]">
                  {agentAddPreview.agent.id === "illustrator"
                    ? localizeUi("agents.illustrator.chatRunIntervalHelp")
                    : agentAddIntervalMeta.help}
                </span>
              </label>
            )}

            <AgentAddSetupFields
              agentId={agentAddPreview.agent.id}
              value={agentAddPreview.setup}
              disabled={addingAgentToChat}
              lorebooks={(lorebooks ?? []) as Lorebook[]}
              promptOptions={getPromptOptionsForAgent(agentAddPreview.agent.id)}
              spriteSubjects={agentAddSpriteSubjects}
              allowSecretPlotControls={supportsNarrativeDirectorSecretPlot}
              onChange={(patch) =>
                setAgentAddPreview((current) =>
                  current ? { ...current, setup: { ...current.setup, ...patch } } : current,
                )
              }
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  // Cancel drops this agent's edits; leaving it for another agent keeps them.
                  agentAddDraftsRef.current.delete(agentAddPreview.agent.id);
                  setAgentAddPreview(null);
                }}
                disabled={addingAgentToChat}
                className={WIZARD_GHOST_BUTTON_CLASS}
              >
                {localizeUi("chat.delete.dialog.cancel")}
              </button>
              <button
                type="button"
                onClick={() => void confirmAddAgent()}
                disabled={addingAgentToChat}
                className={WIZARD_PRIMARY_BUTTON_CLASS}
              >
                {addingAgentToChat
                  ? localizeUi("ui.chat.chatsettingsdrawer.adding")
                  : localizeUi("ui.chat.chatsettingsdrawer.addAgent")}
              </button>
            </div>
          </div>
        )}

        <div className="overflow-hidden rounded-lg bg-[var(--secondary)]/50 ring-1 ring-[var(--border)]">
          <div className="flex items-center gap-2 px-3 py-2">
            <Search size="0.75rem" className="text-[var(--muted-foreground)]" />
            <input
              value={agentSearch}
              onChange={(event) => setAgentSearch(event.target.value)}
              placeholder={localizeUi("ui.agents.agentcatalogview.searchAgents")}
              className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-[var(--muted-foreground)]"
            />
          </div>
          <div className="max-h-56 overflow-y-auto border-t border-[var(--border)]">
            {filteredAgentSections.map((section) => {
              const activeCount = section.agents.filter((agent) => activeAgentIds.includes(agent.id)).length;
              return (
                <div key={section.category} className="border-b border-[var(--border)]/70 last:border-b-0">
                  <div className="flex items-center justify-between bg-[var(--secondary)] px-3 py-1.5">
                    <span className="text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                      {section.title}
                    </span>
                    <span className="rounded-full bg-[var(--background)]/70 px-1.5 py-0.5 text-[0.5625rem] text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                      {activeCount > 0
                        ? localizeUi("ui.chat.roleplaysetupwizard.value1Value2", {
                            value1: activeCount,
                            value2: section.agents.length,
                          })
                        : section.agents.length}
                    </span>
                  </div>
                  {section.agents.map((agent) => {
                    const active = activeAgentIds.includes(agent.id);
                    return (
                      <button
                        key={agent.id}
                        type="button"
                        onClick={() => (active ? removeAgentFromChat(agent.id) : openAgentAddPreview(agent))}
                        className={cn(
                          "flex w-full items-start gap-2.5 px-3 py-2 text-left transition-all hover:bg-[var(--accent)]",
                          active && "bg-[var(--primary)]/10",
                        )}
                      >
                        <Sparkles size="0.8125rem" className="mt-0.5 shrink-0 text-[var(--muted-foreground)]" />
                        <div className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium">{agent.name}</span>
                          <span className="mt-0.5 line-clamp-2 block text-[0.625rem] leading-tight text-[var(--muted-foreground)]">
                            {/* Without the package's "Add the Agent in Chat settings…" line: the Add is right here. */}
                            {getActiveAgentMenuDescription(agent.description)}
                          </span>
                        </div>
                        <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                          {active
                            ? localizeUi("ui.chat.roleplaysetupwizard.added")
                            : localizeUi("ui.characters.metadatatab.add")}
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
            {filteredAgentSections.length === 0 && (
              <p className="px-3 py-3 text-center text-[0.6875rem] text-[var(--muted-foreground)]">
                {availableAgents.length === 0
                  ? localizeUi("ui.chat.roleplaysetupwizard.noAgentsAvailable")
                  : localizeUi("ui.chat.roleplaysetupwizard.noMatchingAgents")}
              </p>
            )}
          </div>
        </div>
      </>
    );
    const toggleAgents = () =>
      updateMeta.mutate({
        id: chat.id,
        enableAgents: !agentsEnabled,
        activeAgentIds: !agentsEnabled ? readLatestActiveAgentIds() : [],
      });
    // The setup page (QC panel 2, D4): no switch for helpers nobody has, and no padded cards. With none installed,
    // one line points to Library > Agents; it keeps this draft in its tab instead of starting the chat.
    if (pageMode) {
      return (
        <div className="space-y-3">
          {agentsLoading ? (
            <p className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
              <Spinner size="sm" />
              {localizeUi("ui.chat.roleplaysetupwizard.loadingAgents")}
            </p>
          ) : availableAgents.length === 0 ? (
            <p data-component="ChatSetupWizard.AgentsNone" className="text-xs text-[var(--muted-foreground)]">
              {localizeUi("chat.setupPage.agentsNone", { link: "\u0000" })
                .split("\u0000")
                .map((part, index) =>
                  index === 0 ? (
                    part
                  ) : (
                    <span key={index}>
                      <button type="button" className="ov-setup__link" onClick={() => openLibrarySection("agents")}>
                        {localizeUi("chat.setupPage.agentsNoneLink")}
                      </button>
                      {part}
                    </span>
                  ),
                )}
            </p>
          ) : (
            <OvRow
              label={localizeUi("ui.chat.chatsettingsdrawer.enableAgents")}
              hint={localizeUi("ui.chat.roleplaysetupwizard.addOptionalHelpersToThisRoleplayYouCanEdit")}
            >
              <Switch
                checked={agentsEnabled}
                onCheckedChange={toggleAgents}
                aria-label={localizeUi("ui.chat.chatsettingsdrawer.enableAgents")}
              />
            </OvRow>
          )}
          {import.meta.env.VITE_MARINARA_LITE !== "true" && (
            <>
              <MemoryModeChoice
                variant="page"
                chatId={chat.id}
                metadata={metadata}
                advancedAvailable
                simpleByDefault={metadata.sceneStatus === "active"}
              />
              <AdvancedMemorySettings
                variant="page"
                chatId={chat.id}
                metadataSettings={metadata.advancedMemory}
                individual={metadata.groupChatMode === "individual"}
                characters={chatCharIds.map((id) => ({ id, name: charInfoMap.get(id)?.name ?? id }))}
                hasHistory={!!chat.lastMessageAt}
              />
            </>
          )}
          {!agentsLoading && availableAgents.length > 0 && agentsEnabled ? renderAgentPicker() : null}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        <label
          className={cn(
            "mari-chat-option-field flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition-all",
            agentsEnabled && "mari-chat-option-field--active",
          )}
        >
          <div className="min-w-0 flex-1">
            <span className="text-xs font-medium">{localizeUi("ui.chat.chatsettingsdrawer.enableAgents")}</span>
            <p className="text-[0.625rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.chat.roleplaysetupwizard.addOptionalHelpersToThisRoleplayYouCanEdit")}
            </p>
          </div>
          <Switch checked={agentsEnabled} onCheckedChange={toggleAgents} />
        </label>

        {import.meta.env.VITE_MARINARA_LITE !== "true" && (
          <>
            <MemoryModeChoice
              variant="wizard"
              chatId={chat.id}
              metadata={metadata}
              advancedAvailable
              simpleByDefault={metadata.sceneStatus === "active"}
            />
            <AdvancedMemorySettings
              variant="wizard"
              chatId={chat.id}
              metadataSettings={metadata.advancedMemory}
              individual={metadata.groupChatMode === "individual"}
              characters={chatCharIds.map((id) => ({ id, name: charInfoMap.get(id)?.name ?? id }))}
              hasHistory={!!chat.lastMessageAt}
            />
          </>
        )}

        {agentsLoading && (
          <div className="flex min-h-40 items-center justify-center gap-2 text-xs text-[var(--muted-foreground)]">
            <Spinner size="sm" />
            {localizeUi("ui.chat.roleplaysetupwizard.loadingAgents")}
          </div>
        )}
        {!agentsLoading && availableAgents.length === 0 && (
          <div
            data-component="ChatSetupWizard.AgentEmptyState"
            className="flex min-h-52 flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-[var(--border)] bg-[var(--secondary)]/35 px-5 py-8 text-center"
          >
            <p className="max-w-sm text-sm font-medium leading-6 text-[var(--muted-foreground)]">
              {localizeUi("ui.chat.roleplaysetupwizard.noAgentsDownloadedYetHeadToAgentsTabAnd")}
            </p>
            <button
              type="button"
              onClick={() => {
                onFinish();
                openRightPanel("agents");
              }}
              className={cn(WIZARD_PRIMARY_BUTTON_CLASS, "gap-2")}
            >
              <Sparkles size="0.8125rem" />
              {localizeUi("ui.chat.roleplaysetupwizard.openAgentsTab")}
            </button>
          </div>
        )}
        {!agentsLoading && availableAgents.length > 0 && agentsEnabled && renderAgentPicker()}
      </div>
    );
  }

  const stepRenderers: Record<string, () => React.ReactNode> = {
    connection: renderConnection,
    preset: renderPreset,
    participants: renderParticipants,
    lorebooks: renderLorebooks,
    agents: renderAgents,
  };

  const shortcutStep: WizardStep = {
    key: "shortcut",
    title: localizeUi("chat.settingsProfile.wizard.title"),
    body: localizeUi("chat.settingsProfile.wizard.description"),
  };
  const shortcutContent = (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label className={WIZARD_FIELD_LABEL}>{localizeUi("chat.settingsProfile.label")}</label>
        <div className="flex items-center gap-2">
          <ProfilePickerField
            profiles={chatPresetList}
            value={shortcutPresetId}
            onChange={setShortcutPresetId}
            missingLabel={localizeUi(
              chatPresetList.length === 0
                ? "ui.characters.characterlibraryview.loading"
                : "chat.settingsProfile.option.missing",
            )}
            triggerClassName={WIZARD_INPUT_CLASS}
          />
          {shortcutPreset && !shortcutPreset.isDefault && (
            <button
              type="button"
              onClick={() => setProfileBuilder(shortcutPreset)}
              title={localizeUi("chat.settingsProfile.builder.editHint")}
              className="min-h-9 shrink-0 rounded-lg px-3 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
            >
              {localizeUi("chat.settingsProfile.builder.edit")}
            </button>
          )}
          {/* Chat Settings' "+ New" beside its profile field: a new profile is an action, not a pick. */}
          {chatPresetList.length > 0 && (
            <button
              type="button"
              onClick={() => setProfileBuilder("new")}
              title={localizeUi("chat.settingsProfile.builder.newTitle")}
              className="flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-3 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
            >
              <Plus size="0.75rem" aria-hidden />
              {localizeUi("chat.settingsProfile.builder.new")}
            </button>
          )}
        </div>
        <ChatProfileBuilder
          open={profileBuilder !== null}
          onClose={() => setProfileBuilder(null)}
          mode={chatPresetMode}
          profile={profileBuilder === "new" ? null : profileBuilder}
          saveOnly
          onSaved={(saved) => setShortcutPresetId(saved.id)}
        />
      </div>

      <div className="space-y-1.5">
        <label className={WIZARD_FIELD_LABEL}>{localizeUi("ui.characters.cardlibrarydetailcard.persona")}</label>
        <PersonaPicker
          value={
            shortcutProfilePlayer
              ? shortcutProfilePlayer.library === "persona"
                ? shortcutProfilePlayer.card.id
                : null
              : playerPersonaValue
          }
          characterValue={
            shortcutProfilePlayer
              ? shortcutProfilePlayer.library === "character"
                ? shortcutProfilePlayer.card.id
                : null
              : playerCharacterValue
          }
          // A persona picked here replaces "Create your persona", as in the step picker.
          onChange={(personaId) => {
            setOnboardingCharacterId(null);
            setShortcutPersonaPicked(true);
            setPersona(personaId);
          }}
          onCharacterChange={(characterId) => {
            setOnboardingCharacterId(null);
            setShortcutPersonaPicked(true);
            setPersonaCharacter(characterId);
          }}
        />
      </div>

      <div className="space-y-1.5">
        <label className={WIZARD_FIELD_LABEL}>
          {chatCharIds.length > 1 ? (
            <span className="flex items-center gap-1.5">
              <Users size="0.6875rem" />
              {localizeUi("ui.chat.roleplaysetupwizard.characters")} {chatCharIds.length}
            </span>
          ) : (
            localizeUi("navigation.topbar.characters")
          )}
        </label>
        {renderCharacters()}
      </div>
    </div>
  );

  const startFromPage = async () => {
    if (pageStarting) return;
    if (!pageHasModel && metadata.multiplayerSetup !== true) {
      document.getElementById(roleplayConnectionSelectId)?.focus();
      return;
    }
    if (unansweredChoices > 0) {
      storyChoicesRef.current?.showFirstUnanswered();
      return;
    }
    setPageStarting(true);
    try {
      const committed = (await storyChoicesRef.current?.commit()) ?? true;
      if (!committed) {
        storyChoicesRef.current?.showFirstUnanswered();
        return;
      }
      // Leaving the participants step asked these; the page asks them on Start.
      if (!onboardingAnswered && askOnboardingOnNext()) return;
      await finishWizard();
    } catch {
      toast.error(localizeUi("chat.setupPage.startFailed"));
    } finally {
      setPageStarting(false);
    }
  };

  if (pageMode) {
    const characterLabel =
      chatCharIds.length > 1
        ? `${localizeUi("ui.chat.roleplaysetupwizard.characters")} ${chatCharIds.length}`
        : localizeUi("chat.presence.characters");
    if (shortcutMode) {
      return (
        <SetupPage
          kind="roleplay"
          eyebrow={localizeUi("navigation.chatSidebar.new.roleplay")}
          title={<h2 className="ov-setup__heading">{localizeUi("chat.settingsProfile.wizard.title")}</h2>}
          subtitle={localizeUi("chat.settingsProfile.wizard.description")}
          onClose={onDismiss}
          inert={shortcutApplying}
          bar={
            <>
              <button type="button" onClick={() => setShortcutMode(false)} className="ov-setup__btn">
                {localizeUi("ui.noodle.noodlerframe.back")}
              </button>
              <span className="ov-setup__status" />
              <button
                type="button"
                onClick={handleShortcutApply}
                disabled={shortcutApplying || !shortcutPresetId}
                className="ov-setup__btn is-primary"
              >
                {shortcutApplying ? <Spinner size="sm" /> : null}
                {localizeUi("chat.setupPage.applyAndStart")}
              </button>
            </>
          }
        >
          <div className="ov-setup__plain">{shortcutContent}</div>
        </SetupPage>
      );
    }
    const startDisabled = pageStarting || updateChat.isPending || (!!chat.promptPresetId && presetFullLoading);
    return (
      <>
        <SetupPage
          kind="roleplay"
          eyebrow={localizeUi("navigation.chatSidebar.new.roleplay")}
          title={
            <SetupTitleField
              name={chat.name}
              placeholder={localizeUi("ui.chat.roleplaysetupwizard.roleplayName")}
              onRename={(value) => {
                setUserEditedName(true);
                updateChat.mutate({ id: chat.id, name: value });
              }}
            />
          }
          subtitle={localizeUi("chat.setupPage.roleplayIntro")}
          onClose={onDismiss}
          inert={pageStarting && !onboardingWindowShown}
          bar={
            <>
              <button
                type="button"
                onClick={() => setShortcutMode(true)}
                title={localizeUi("chat.settingsProfile.wizard.applyDescription")}
                className="ov-setup__btn"
              >
                <span className="ov-setup__wide">{localizeUi("chat.settingsProfile.wizard.action")}</span>
                <span className="ov-setup__narrow">{localizeUi("chat.settingsProfile.label")}</span>
              </button>
              <span className="ov-setup__status" role="status">
                {!pageHasModel && metadata.multiplayerSetup !== true ? (
                  <button
                    type="button"
                    className="ov-setup__link"
                    onClick={() => document.getElementById(roleplayConnectionSelectId)?.focus()}
                  >
                    {localizeUi("chat.setupPage.needsModel")}
                  </button>
                ) : unansweredChoices > 0 ? (
                  // Jumps to the first choice still waiting (QC panel 2, D4).
                  <button
                    type="button"
                    className="ov-setup__link"
                    onClick={() => storyChoicesRef.current?.showFirstUnanswered()}
                  >
                    {localizeUi("chat.setupPage.choicesLeft", { count: unansweredChoices })}
                  </button>
                ) : null}
              </span>
              <span className="ov-setup__defaults">
                {defaultsAction({ chatParameters: customizeParameters ? generationParameters : null })}
              </span>
              <button
                type="button"
                onClick={() => void startFromPage()}
                disabled={startDisabled}
                aria-disabled={unansweredChoices > 0 || !pageHasModel || undefined}
                className={cn("ov-setup__btn is-primary", (unansweredChoices > 0 || !pageHasModel) && "is-waiting")}
              >
                {pageStarting ? <Spinner size="sm" /> : null}
                {/* One label on every width and in every mode (QC panel 5, X14). */}
                {localizeUi("chat.setupPage.start")}
              </button>
            </>
          }
        >
          <SetupSection title={localizeUi("chat.setupPage.who")}>
            <OvRow label={characterLabel} top>
              <div className="ov-grow ov-setup__field">{renderCharacters()}</div>
            </OvRow>
            {chatCharIds.length > 1 ? (
              // Groups: one narrator voice (fewer tokens, the default) or each character on its own (QC panel 2, D4).
              <OvRow label={<label htmlFor={`setup-replies-${chat.id}`}>{localizeUi("chat.setupPage.replies")}</label>}>
                <div className="ov-grow ov-setup__field">
                  {/* The app's dropdown, like every other field of this form (QC panel 7, p9-06). */}
                  <Select
                    id={`setup-replies-${chat.id}`}
                    label={localizeUi("chat.setupPage.replies")}
                    value={metadata.groupChatMode === "individual" ? "individual" : "merged"}
                    onChange={(next) => updateMeta.mutate({ id: chat.id, groupChatMode: next })}
                    options={[
                      { value: "merged", label: localizeUi("chat.setupPage.replies.merged") },
                      { value: "individual", label: localizeUi("chat.setupPage.replies.individual") },
                    ]}
                    className={WIZARD_INPUT_CLASS}
                  />
                </div>
              </OvRow>
            ) : null}
            <OvRow label={localizeUi("chat.setupPage.yourPersona")} top>
              <div className="ov-grow ov-setup__field">{renderPersona()}</div>
            </OvRow>
          </SetupSection>
          <SetupSection title={localizeUi("chat.setupPage.howItsTold")}>
            <OvRow
              label={
                <label htmlFor={roleplayConnectionSelectId}>{localizeUi("chat.settings.connectionModel.label")}</label>
              }
            >
              <div className="ov-grow ov-setup__field">
                {renderConnectionSelect()}
                {renderConnectionSetupButton()}
              </div>
            </OvRow>
            <OvRow
              label={localizeUi("chat.toolbar.preset")}
              // Always says what a preset is (QC panel 4 #25), and where its story choices are when it has some.
              hint={[
                localizeUi("chat.setupPage.presetHint"),
                presetFull?.choiceBlocks?.length ? localizeUi("chat.setupPage.presetChoicesBelow") : null,
              ]
                .filter(Boolean)
                .join(". ")}
            >
              <div className="ov-grow ov-setup__field">
                <PresetPickerField
                  triggerClassName={WIZARD_INPUT_CLASS}
                  value={chat.promptPresetId ?? ""}
                  ariaLabel={localizeUi("chat.toolbar.preset")}
                  presets={(presets ?? []) as LibraryPreset[]}
                  onChange={(nextValue) => setPreset(nextValue || null)}
                />
              </div>
            </OvRow>
            <InlineStoryChoices
              key={chat.promptPresetId ?? "none"}
              ref={storyChoicesRef}
              presetId={chat.promptPresetId ?? null}
              chatId={chat.id}
              existingChoices={metadata.presetChoices as Record<string, string | string[]> | undefined}
              onUnansweredChange={setUnansweredChoices}
              characterCount={chatCharIds.length}
            />
            <OvRow label={localizeUi("chat.settings.background")} top>
              <div className="ov-grow ov-setup__field">
                <ActiveChatBackgroundPicker />
              </div>
            </OvRow>
          </SetupSection>
          <SetupMoreOptions summary={localizeUi("chat.setupPage.roleplayMore")}>
            <MultiplayerPrepareButton chatId={chat.id} prepared={metadata.multiplayerSetup === true} />
            <OvRow label={localizeUi("chat.setupPage.lorebooks")} top>
              <div className="ov-grow ov-setup__field">{renderLorebooks()}</div>
            </OvRow>
            <SetupBlock title={localizeUi("chat.setupPage.agents")}>{renderAgents()}</SetupBlock>
            <SetupBlock title={localizeUi("chat.setupPage.parameters")}>{renderParameters()}</SetupBlock>
            <OvRow
              label={<label htmlFor={`setup-display-${chat.id}`}>{localizeUi("chat.roleplayVn.displayStyle")}</label>}
              hint={localizeUi("chat.roleplayVn.changeAnytime")}
            >
              <div className="ov-grow ov-setup__field">
                <Select
                  id={`setup-display-${chat.id}`}
                  label={localizeUi("chat.roleplayVn.displayStyle")}
                  value={
                    (metadata.roleplayDisplayStyle ?? defaultDisplayStyle) === "visual-novel"
                      ? "visual-novel"
                      : "classic"
                  }
                  onChange={(next) => updateMeta.mutate({ id: chat.id, roleplayDisplayStyle: next })}
                  options={[
                    { value: "classic", label: localizeUi("chat.roleplayVn.classic") },
                    { value: "visual-novel", label: localizeUi("chat.roleplayVn.visualNovel") },
                  ]}
                  className={WIZARD_INPUT_CLASS}
                />
              </div>
            </OvRow>
          </SetupMoreOptions>
        </SetupPage>
        {onboardingModal}
      </>
    );
  }

  return (
    <>
      <WizardBackdrop />

      <ChoiceSelectionModal
        open={showChoiceModal}
        onClose={() => {
          setShowChoiceModal(false);
          setStep((s) => s + 1);
          setAgentSearch("");
          setAgentAddPreview(null);
        }}
        presetId={chat.promptPresetId ?? null}
        chatId={chat.id}
        // Start from the chat's choices, such as the ones the starred profile just gave it.
        existingChoices={(metadata.presetChoices as Record<string, string | string[]> | undefined) ?? {}}
      />

      {onboardingModal}

      {/* Hidden only while the questions window is actually shown: if its card
          drops out (deleted or turned off elsewhere), the wizard comes back. */}
      {!showChoiceModal &&
        !onboardingWindowShown &&
        (shortcutMode ? (
          <SetupWizardShell
            title={localizeUi("ui.chat.roleplaysetupwizard.quickSetup")}
            steps={[shortcutStep]}
            step={0}
            currentStep={shortcutStep}
            animationKey="roleplay-shortcut"
            onClose={onDismiss}
            onBack={() => setShortcutMode(false)}
            onSkip={onDismiss}
            onPrimary={handleShortcutApply}
            primaryLabel={shortcutApplying ? "Applying..." : "Apply & Start"}
            primaryIcon={shortcutApplying ? <Spinner size="sm" /> : undefined}
            primaryDisabled={shortcutApplying || !shortcutPresetId}
          >
            {shortcutContent}
          </SetupWizardShell>
        ) : (
          <SetupWizardShell
            title={localizeUi("navigation.chatSidebar.new.roleplay")}
            steps={STEPS}
            step={step}
            currentStep={currentStep}
            animationKey={`roleplay-${currentStep.key}`}
            onClose={onDismiss}
            onBack={step > 0 ? previous : undefined}
            onSkip={onDismiss}
            onPrimary={next}
            primaryLabel={isLast ? "Start" : "Next"}
            primaryIcon={isLast ? <Check size="0.75rem" /> : <ChevronRight size="0.75rem" />}
            primaryDisabled={nextDisabled}
            tip={
              <FeatureTip id="settingsProfilesRoleplay" when={profileTipDue && step === 0} className="mb-3">
                {/* No action button: Use a Profile sits right under the tip. */}
                {localizeUi("featureTips.settingsProfilesRoleplay")}
              </FeatureTip>
            }
            secondaryAction={
              <>
                {isLast && defaultsAction({ chatParameters: customizeParameters ? generationParameters : null })}
                <button
                  type="button"
                  onClick={() => setShortcutMode(true)}
                  title={localizeUi("chat.settingsProfile.wizard.applyDescription")}
                  className={WIZARD_SECONDARY_BUTTON_CLASS}
                >
                  <span className="hidden xs:inline sm:inline">{localizeUi("chat.settingsProfile.wizard.action")}</span>
                  <span className="inline xs:hidden sm:hidden">{localizeUi("chat.settingsProfile.label")}</span>
                </button>
              </>
            }
          >
            {stepRenderers[currentStep.key]?.()}
          </SetupWizardShell>
        ))}
    </>
  );
}
