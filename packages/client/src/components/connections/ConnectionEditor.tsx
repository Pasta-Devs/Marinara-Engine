import { scrollBehavior } from "../../lib/reduced-motion";
import { revealConnectionField, takeConnectionFieldFocus } from "../../lib/connection-field-focus";
import { seedConnectionDefaults } from "../../lib/generation-parameter-overrides";
import {
  DEFAULT_CONNECTION_MAX_CONTEXT,
  connectionMaxContextOrigin,
  isLocalServerAddress,
  DECISION_CONNECTION_TIMEOUT_BOUNDS_MS,
  DECISION_TIMEOUT_MS,
  defaultDecisionStateTokens,
  defaultDecisionTimeoutMs,
  resolveDecisionConnectionTimeoutMs,
  resolveTtsRequestTimeoutMs,
  TTS_REQUEST_TIMEOUT_MS,
  type DecisionSource,
  isChatProvider,
  isModelAddressPath,
  resolveModelAddress,
} from "@marinara-engine/shared";
import { isConnectionFlagFalse, isLanguageGenerationConnection } from "../../lib/connection-filters";
import { voiceForEditedModel } from "../../lib/media-source";
import { useConnectionAccounts } from "../../hooks/use-connection-accounts";
import { ConnectionSelect } from "./ConnectionSelect";
import { useEffectiveGenerationParameters } from "../../hooks/use-effective-generation-parameters";
// Full-Page Connection Editor
// Click a connection → opens this editor (like presets/characters)
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useMutation } from "@tanstack/react-query";
import { suggestModelAddressPath } from "../../lib/model-address-suggest";
import { useUIStore } from "../../stores/ui.store";
import { useOverhaulLook } from "../../stores/overhaul.store";
import {
  useConnection,
  useConnections,
  useUpdateConnection,
  useDeleteConnection,
  useTestConnection,
  useTestMessage,
  useTestImageGeneration,
  useTestVideoGeneration,
  useTestEmbedding,
  useDiagnoseClaudeSubscription,
  useClaudeCodeStatus,
  useModelParameterCapabilities,
  useSaveConnectionDefaults,
  useConnectionModels,
  type ClaudeSubscriptionDiagnosis,
  type RemoteConnectionModel,
} from "../../hooks/use-connections";
import { usePresets } from "../../hooks/use-presets";
import {
  Trash2,
  Upload,
  Wifi,
  MessageSquare,
  Check,
  X,
  AlertCircle,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  ImageIcon,
  Film,
  Music,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { api, ApiError } from "../../lib/api-client";
import { gameAssetFileUrl } from "../../lib/game-asset-urls";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { downloadJsonFile, sanitizeExportFilenamePart } from "../../lib/download-json";
import { prepareImageAttachment } from "../../lib/chat-attachment-images";
import { createConnectionExportEnvelope, type ConnectionTransferRow } from "../../lib/connection-transfer";
import { mergeConnectionModelOptions, normalizeGrokCliEditorModel } from "../../lib/connection-model-selection";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import { decisionConnectionTestMessage } from "../../lib/decision-test-message";
import { ErrorCauseText } from "./ErrorCauseText";
import { describeReplyOutput } from "../../lib/reply-end";
import { AtlasCloudModelOptions } from "./AtlasCloudModelOptions";
import { ServiceRow } from "./ServiceRow";
import { ComfyWorkflowCheck } from "./ComfyWorkflowCheck";
import { confirmModelDelete, useUseFor, type ConnectionRowData } from "./ConnectionRow";
import { menuAt, type MenuAt } from "./ModelRow";
import { Modal } from "../ui/Modal";
import { ContextMenu } from "../ui/ContextMenu";
import { useModelStar } from "../../hooks/use-model-star";
import { ConnectionModelPicker } from "./ConnectionModelPicker";
import { groupModelsByAccount } from "../../lib/connection-groups";
import { BrandMark, ProviderIcon } from "./ProviderIcon";
import { useBuiltinEmbeddingOption } from "./BuiltinEmbeddingDetail";
import { SubscriptionUsageWidget } from "./SubscriptionUsageWidget";
import { ImageServiceEndLine } from "./AccessCheck";
import { ClaudeCodeNotice } from "./ClaudeCodeNotice";
import { usePriceBadge } from "./CostBadge";
import { ProviderPermissionLines } from "./ProviderPermission";
import { HelpTooltip } from "../ui/HelpTooltip";
import { OvEditorHead } from "../overhaul/EditorChrome";
import { useEditorLeaveSave } from "../../hooks/use-editor-leave-save";
import { PickerChevron, useFieldWindow } from "../ui/PickerField";
import { PickerFolderList } from "../ui/PickerFolderList";
import { PickerWindow } from "../ui/PickerWindow";
import { SELECT_SEARCH_MIN, describedSelectOptions } from "../../lib/select-options";
import { SettingsCheckbox, SettingsSwitch } from "../panels/settings/SettingControls";
import {
  CONNECTION_PARAMETER_DEFAULTS,
  CustomParametersInput,
  GenerationParametersFields,
  STRICT_CONNECTION_PARAMETER_SEND_DEFAULTS,
  getEditableGenerationParameters,
  parseEditableGenerationParameters,
  type EditableGenerationParameters,
} from "../ui/GenerationParametersEditor";
import {
  PROVIDERS,
  createConnectionSchema,
  BUILTIN_EMBEDDING_CONNECTION_ID,
  LOCAL_SIDECAR_CONNECTION_ID,
  MODEL_LISTS,
  IMAGE_GENERATION_SOURCES,
  CODEX_IMAGE_MODEL,
  ZAI_IMAGE_MODELS,
  SPICYAPI_IMAGE_MODELS,
  VIDEO_GENERATION_SOURCES,
  KLING_VIDEO_MODELS,
  DEFAULT_KLING_VIDEO_MODEL,
  getKlingVideoModelLimits,
  resolveKlingVideoModelDefaults,
  imageServiceEnd,
  inferImageSource,
  imageConnectionMakesTransparentPicture,
  isOpenAIGptImageModel,
  isOpenAIGptImage25Model,
  resolveOpenAIImageQuality,
  inferVideoSource,
  isLocalAuthProvider as isLocalAuthConnectionProvider,
  hasPlanUsageWindows,
  supportsSubscriptionUsageWidget,
  IMAGE_DEFAULTS_STORAGE_KEY,
  novelAiRecommendedSettings,
  VIDEO_DEFAULTS_STORAGE_KEY,
  COMFYUI_SAMPLER_OPTIONS,
  COMFYUI_SCHEDULER_OPTIONS,
  COMFYUI_LORA_STRENGTH_MIN,
  COMFYUI_LORA_STRENGTH_MAX,
  NOVELAI_NOISE_SCHEDULE_OPTIONS,
  NOVELAI_SAMPLER_OPTIONS,
  SD_WEBUI_SAMPLER_OPTIONS,
  SD_WEBUI_SCHEDULER_OPTIONS,
  createDefaultImageGenerationProfile,
  createDefaultVideoGenerationProfile,
  DEFAULT_GOOGLE_VIDEO_MODEL,
  fitVideoDuration,
  fitResolution,
  getOpenRouterVideoModelLimits,
  resolveOpenRouterVideoModelDefaults,
  imageSourceToDefaultsService,
  AUDIO_SOURCE_OPTIONS,
  currentElevenLabsAudioModel,
  isEndingOpenAiTtsModel,
  normalizeImageGenerationProfile,
  normalizeVideoGenerationProfile,
  sanitizeImageGenerationProfile,
  sanitizeVideoGenerationProfile,
  suggestImageStyleProfileIdForModel,
  MAX_IMAGE_PROMPT_INSTRUCTIONS_LENGTH,
  normalizeImagePromptInstructions,
  normalizeVideoPromptInstructions,
  VIDEO_RESOLUTIONS,
  parseConnectionImageCaptioningDefaults,
  type APIProvider,
  type GenerativeAudioSource,
  GENERATIVE_AUDIO_DEFAULTS,
  GENERATIVE_AUDIO_SOURCES,
  type ComfyUiLoraSetting,
  type ImageDefaultsService,
  type ImageGenerationDefaultsProfile,
  type ImageGenerationQuality,
  type ImageStyleProfileSettings,
  type VideoDefaultsService,
  type VideoGenerationDefaultsProfile,
  type VideoModelLimits,
  type VideoReferenceUploadExpiry,
  type VideoResolution,
} from "@marinara-engine/shared";
import { Spinner } from "../ui/Spinner";
import { Select } from "../ui/Select";
import { Checkbox } from "../ui/Checkbox";
import { formatCompactTokenCount } from "../../lib/professor-mari-context-budget";
import { HAS_LOCAL_MODELS, RUNS_ON_PHONE } from "../../lib/build-flags";
import { Button } from "../ui/Button";
import { Input, Textarea } from "../ui/Input";
import { pickFiles } from "../../lib/pick-files";
import { videoPreview } from "../../lib/video-preview";
import { translate } from "../../localization/i18n";

/** Links where users can obtain API keys for each provider */
const DEFAULT_CACHING_AT_DEPTH = 5;
const MAX_CACHING_AT_DEPTH = 100;
const DEFAULT_MAX_PARALLEL_JOBS = 1;
const MAX_PARALLEL_JOBS = 16;
const GROK_CLI_DEFAULT_CONTEXT_TOKENS = 32_000;
const DEFAULT_VIDEO_MODELS: Record<VideoDefaultsService, string> = {
  gemini_omni: DEFAULT_GOOGLE_VIDEO_MODEL,
  google_veo: DEFAULT_GOOGLE_VIDEO_MODEL,
  xai: "grok-imagine-video-1.5",
  openrouter: "google/veo-3.1",
  atlas: "google/veo3.1/text-to-video",
  seedance: "seedance-2-0",
  kling: DEFAULT_KLING_VIDEO_MODEL,
  comfyui: "",
};
const VIDEO_REFERENCE_UPLOAD_EXPIRY_OPTIONS: Array<{ value: VideoReferenceUploadExpiry; label: string }> = [
  { value: "1h", label: "1 hour" },
  { value: "12h", label: "12 hours" },
  { value: "24h", label: "24 hours" },
  { value: "72h", label: "72 hours" },
];

function videoSourceToDefaultsService(value: string | null | undefined): VideoDefaultsService {
  if (value === "swarmui") return "comfyui";
  if (value === "nanogpt") return "openrouter";
  return value === "xai" ||
    value === "openrouter" ||
    value === "atlas" ||
    value === "seedance" ||
    value === "kling" ||
    value === "google_veo" ||
    value === "comfyui"
    ? value
    : "gemini_omni";
}

function videoSelectionToDefaultsService(
  value: string | null | undefined,
  model = "",
  baseUrl = "",
): VideoDefaultsService {
  const normalized = value?.trim();
  if (normalized === "google_ai_studio") {
    return videoSourceToDefaultsService(inferVideoSource(model, baseUrl));
  }
  return videoSourceToDefaultsService(normalized || inferVideoSource(model, baseUrl));
}

function videoSourceToProviderOption(value: string | null | undefined): string {
  if (value?.trim() === "swarmui") return "swarmui";
  if (value?.trim() === "nanogpt") return "nanogpt";
  const service = videoSourceToDefaultsService(value);
  return service === "gemini_omni" || service === "google_veo" ? "google_ai_studio" : service;
}

function videoProviderServiceForModel(
  provider: string | null | undefined,
  model = "",
  baseUrl = "",
): VideoDefaultsService {
  const normalized = provider?.trim();
  if (normalized === "google_ai_studio") {
    return videoSourceToDefaultsService(inferVideoSource(model, baseUrl));
  }
  return videoSourceToDefaultsService(normalized);
}

function defaultVideoModelForService(value: string | null | undefined): string {
  if (value === "nanogpt") return "";
  return DEFAULT_VIDEO_MODELS[videoSourceToDefaultsService(value)];
}

// Static form feedback only; the server still checks DNS and the complete outbound policy.
function isPublicHttpsAudioCallback(value: string): boolean {
  try {
    const url = new URL(value);
    let host = url.hostname.toLowerCase().replace(/^\[|\]$|\.$/g, "");
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      ["localhost", "localhost.localdomain", "ip6-localhost", "ip6-loopback"].includes(host) ||
      [".localhost", ".local", ".internal"].some((suffix) => host.endsWith(suffix))
    )
      return false;
    // URL normalizes alternate IPv4 spellings and mapped IPv6 into these literal forms.
    const mapped = host.match(/^::ffff:([\da-f]{1,4}):([\da-f]{1,4})$/);
    if (mapped) {
      const high = parseInt(mapped[1]!, 16);
      const low = parseInt(mapped[2]!, 16);
      host = [high >> 8, high & 255, low >> 8, low & 255].join(".");
    }
    if (host.includes(":")) return !/^(?:::([\da-f]{1,4}(:[\da-f]{1,4})?)?$|f[cd]|fe[89ab]|ff|2001:db8:)/.test(host);
    if (!/^(\d+\.){3}\d+$/.test(host)) return true;
    const [a = 0, b = 0, c = 0] = host.split(".").map(Number);
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)))) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113) ||
      a >= 224
    );
  } catch {
    return false;
  }
}

function normalizeEndpointUrlInput(raw: string, label: string): { value: string; error: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) return { value: "", error: null };

  const value = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  try {
    new URL(value);
  } catch {
    return { value: trimmed, error: translate("ui.connections.connectioneditor.urlInvalid", { label }) };
  }
  return { value, error: null };
}

/** The service a media, voice or decision Model was added for. It stays fixed: another service is another Add. */
function LockedService({ id, name, description }: { id: string; name: string; description?: ReactNode }) {
  return (
    <div className="col-span-full flex flex-col gap-0.5 rounded-lg bg-[var(--mari-connection-tint)] px-2.5 py-2 text-[0.6875rem] text-[var(--mari-connection-ink)] shadow-[inset_0_0_0_1px_var(--mari-connection-ring)]">
      <div className="flex items-center gap-1.5">
        <BrandMark of={id} className="h-3 w-3" />
        <span className="font-medium">{name}</span>
      </div>
      {description && <span className="text-[0.5625rem] opacity-70">{description}</span>}
    </div>
  );
}

function canProviderTreatAsLocalEndpoint(provider: APIProvider): boolean {
  return isChatProvider(provider) && !isLocalAuthConnectionProvider(provider);
}

function providerSupportsDirectEmbeddingConfig(provider: APIProvider): boolean {
  return isChatProvider(provider) && provider !== "anthropic" && !isLocalAuthConnectionProvider(provider);
}

function normalizeConnectionMaxContext(provider: APIProvider, value: unknown): number {
  const numericValue = typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : 0;
  if (provider === "grok_subscription") return numericValue > 0 ? numericValue : GROK_CLI_DEFAULT_CONTEXT_TOKENS;
  return numericValue || DEFAULT_CONNECTION_MAX_CONTEXT;
}

function normalizeCachingAtDepth(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return DEFAULT_CACHING_AT_DEPTH;
  return Math.min(MAX_CACHING_AT_DEPTH, Math.floor(value));
}

function normalizeMaxParallelJobs(value: unknown): number {
  const numeric = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(numeric) || numeric < 1) return DEFAULT_MAX_PARALLEL_JOBS;
  return Math.min(MAX_PARALLEL_JOBS, Math.floor(numeric));
}

// Main Editor

/** A card of the Model editor; `advanced` starts collapsed. It hides itself when no field applies. */
/** The new layout's Model page: its cards are Library tables (themes paint them like Lorebooks). */
const SheetContext = createContext(false);

function EditorSection({ title, advanced, children }: { title: string; advanced?: boolean; children: ReactNode }) {
  const sheet = useContext(SheetContext);
  if (sheet)
    return advanced ? (
      <details className="ov-table-wrap ov-field-card group has-[>.ov-field-card__rows:empty]:hidden">
        <summary className="ov-field-card__summary">
          {title}
          <ChevronDown size="0.875rem" className="shrink-0 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="ov-field-card__rows">{children}</div>
      </details>
    ) : (
      <section className="ov-table-wrap ov-field-card has-[>.ov-field-card__rows:empty]:hidden">
        <table className="ov-table ov-field-card__table">
          <thead>
            <tr>
              <th scope="col" className="ov-table__name">
                {title}
              </th>
            </tr>
          </thead>
        </table>
        <div className="ov-field-card__rows">{children}</div>
      </section>
    );
  const card = "rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 has-[>div:empty]:hidden";
  if (advanced)
    return (
      <details className={cn("group", card)}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold">
          {title}
          <ChevronDown
            size="1rem"
            className="shrink-0 text-[var(--muted-foreground)] transition-transform group-open:rotate-180"
            aria-hidden
          />
        </summary>
        <div className="mt-4 space-y-6">{children}</div>
      </details>
    );
  return (
    <section className={cn("space-y-4", card)}>
      <h3 className="text-sm font-semibold">{title}</h3>
      <div className="space-y-6">{children}</div>
    </section>
  );
}

interface ConnectionEditorProps {
  /** Use a specific Model without changing the app-shell editor selection. */
  connectionId?: string;
  onSaved?: () => void;
  onBusyChange?: (busy: boolean) => void;
  closeRequestToken?: number;
  /** Only the fields one job owns, for that job's settings window. */
  part?: "decision" | "voice" | "captioning" | "embeddings" | "imageDefaults";
}

// Several part editors can be open in one job window; the store flags stay true while any one of them is.
const dirtyEditors = new Set<string>();
const savingEditors = new Set<string>();
function markEditor(editors: Set<string>, key: string, on: boolean, publish: (any: boolean) => void) {
  if (editors.has(key) === on) return;
  if (on) editors.add(key);
  else editors.delete(key);
  publish(editors.size > 0);
}

export function ConnectionEditor({
  connectionId,
  onSaved,
  onBusyChange,
  closeRequestToken = 0,
  part,
}: ConnectionEditorProps = {}) {
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  const storedConnectionDetailId = useUIStore((s) => s.connectionDetailId);
  const connectionDetailId = connectionId ?? storedConnectionDetailId;
  const closeConnectionDetail = useUIStore((s) => s.closeConnectionDetail);
  const closeEditor = closeConnectionDetail;
  // The new layout on any screen size: the model is a Library editor page there, a window in the classic layout.
  const ovLook = useOverhaulLook();
  const [modelListOpen, setModelListOpen] = useState(false);
  useEffect(() => setModelListOpen(false), [connectionDetailId]);

  const { data: conn, isLoading } = useConnection(connectionDetailId);
  const [useForMenu, setUseForMenu] = useState<MenuAt | null>(null);
  const modelStar = useModelStar();
  const contentRef = useRef<HTMLDivElement>(null);
  // A button elsewhere (Professor Mari's cut-off note) can open this editor at one field.
  useEffect(() => {
    if (!conn || part) return;
    const field = takeConnectionFieldFocus(connectionDetailId);
    if (field) revealConnectionField(field, contentRef.current);
  }, [conn, connectionDetailId, part]);
  const openModal = useUIStore((s) => s.openModal);
  const { data: connectionAccounts } = useConnectionAccounts();
  const accountId = (conn as { accountId?: string | null } | undefined)?.accountId ?? null;
  const linkedAccount = accountId ? (connectionAccounts ?? []).find((account) => account.id === accountId) : undefined;
  const useFor = useUseFor((conn ?? { id: "", provider: "" }) as ConnectionRowData);
  const parameterPreview = useEffectiveGenerationParameters(
    connectionDetailId,
    !!conn && isLanguageGenerationConnection(conn),
    false,
    "connection",
  );
  // It lends a key, so the choice is a Connection; the saved link stays one of its Model ids.
  const credentialSources = (source: DecisionSource) => {
    const provider = source === "openrouter" ? "openrouter" : "custom";
    const { groups, standalone } = groupModelsByAccount(
      (allConnections ?? []) as ConnectionRowData[],
      connectionAccounts ?? [],
    );
    return [
      ...groups.map((group) => ({
        name: group.account.name,
        row:
          group.rows.find((row) => row.provider === provider && row.id === localCredentialsFrom) ??
          group.rows.find((row) => row.provider === provider),
      })),
      ...standalone.map((row) => ({ name: row.name, row })),
    ].flatMap(({ name, row }) => (row?.provider === provider ? [{ id: row.id, name }] : []));
  };
  const updateConnection = useUpdateConnection();
  const deleteConnection = useDeleteConnection();
  const testConnection = useTestConnection();
  const testMessage = useTestMessage();
  const testImageGeneration = useTestImageGeneration();
  const testVideoGeneration = useTestVideoGeneration();
  const testEmbedding = useTestEmbedding();
  const diagnoseClaudeSubscription = useDiagnoseClaudeSubscription();
  const saveConnectionDefaults = useSaveConnectionDefaults();
  const voiceForModel = useMutation({ mutationFn: voiceForEditedModel });
  const { data: allConnections } = useConnections();
  const { data: allPresets } = usePresets();

  const [dirty, setDirty] = useState(false);
  const setEditorDirty = useUIStore((s) => s.setEditorDirty);
  const imageStyleProfiles = useUIStore((s) => s.imageStyleProfiles);
  const editorKey = useId();
  useEffect(() => markEditor(dirtyEditors, editorKey, dirty, setEditorDirty), [dirty, editorKey, setEditorDirty]);
  useEffect(() => () => markEditor(dirtyEditors, editorKey, false, setEditorDirty), [editorKey, setEditorDirty]);
  const [showUnsavedWarning, setShowUnsavedWarning] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);
  // The window's own body is what scrolls, so the keyboard check reaches it, not just the content inside it.
  // The unsaved and save-error banners sit at the top of the scrolling body; bring them into view when they appear.
  useEffect(() => {
    if (showUnsavedWarning || saveError)
      contentRef.current?.scrollIntoView({ block: "start", behavior: scrollBehavior() });
  }, [showUnsavedWarning, saveError]);

  const editorBusy =
    isLoading ||
    voiceForModel.isPending ||
    updateConnection.isPending ||
    saveConnectionDefaults.isPending ||
    testConnection.isPending ||
    testMessage.isPending ||
    testImageGeneration.isPending ||
    testVideoGeneration.isPending ||
    diagnoseClaudeSubscription.isPending;
  useEffect(() => {
    onBusyChange?.(editorBusy);
  }, [editorBusy, onBusyChange]);
  const setConnectionSaving = useUIStore((s) => s.setConnectionSaving);
  const saving = voiceForModel.isPending || updateConnection.isPending || saveConnectionDefaults.isPending;
  useEffect(
    () => markEditor(savingEditors, editorKey, saving, setConnectionSaving),
    [saving, editorKey, setConnectionSaving],
  );
  useEffect(
    () => () => markEditor(savingEditors, editorKey, false, setConnectionSaving),
    [editorKey, setConnectionSaving],
  );
  useEffect(() => () => onBusyChange?.(false), [onBusyChange]);

  // Local editable state
  const [localName, setLocalName] = useState("");
  // Cached connections hydrate on mount; provider effects must preserve their saved media defaults.
  const [localProvider, setLocalProvider] = useState<APIProvider>(() => (conn?.provider as APIProvider) ?? "openai");
  const [localBaseUrl, setLocalBaseUrl] = useState("");
  const [localApiKey, setLocalApiKey] = useState("");
  const [clearStoredApiKeyOnSave, setClearStoredApiKeyOnSave] = useState(false);
  /** NanoGPT: usage-only management token (`usage:read`) and the widget toggle. */
  const [localManagementToken, setLocalManagementToken] = useState("");
  const [clearStoredManagementTokenOnSave, setClearStoredManagementTokenOnSave] = useState(false);
  const [localShowUsageWidget, setLocalShowUsageWidget] = useState(false);
  const [localShowUsageFiveHour, setLocalShowUsageFiveHour] = useState(true);
  const [localShowUsageWeekly, setLocalShowUsageWeekly] = useState(true);
  const [localModel, setLocalModel] = useState("");
  const [localMaxContext, setLocalMaxContext] = useState(DEFAULT_CONNECTION_MAX_CONTEXT);
  // Where the size came from ("user", "server", "catalog" or "" when not recorded); typing it makes it the user's.
  const [localMaxContextSource, setLocalMaxContextSource] = useState("");
  const [localMaxParallelJobs, setLocalMaxParallelJobs] = useState(DEFAULT_MAX_PARALLEL_JOBS);
  const [localMaxRequestsPerMinute, setLocalMaxRequestsPerMinute] = useState<number | null>(null);
  const [localEnableCaching, setLocalEnableCaching] = useState(false);
  const [localAnthropicExtendedCacheTtl, setLocalAnthropicExtendedCacheTtl] = useState(false);
  const [localCachingAtDepth, setLocalCachingAtDepth] = useState(DEFAULT_CACHING_AT_DEPTH);
  const [localDefaultForAgents, setLocalDefaultForAgents] = useState(false);
  const [localEmbeddingModel, setLocalEmbeddingModel] = useState("");
  const [localEmbeddingBaseUrl, setLocalEmbeddingBaseUrl] = useState("");
  // This Model's own address on its Connection's server ("" = the Connection's address).
  const [localModelBaseUrl, setLocalModelBaseUrl] = useState("");
  const [ownAddressOpen, setOwnAddressOpen] = useState(false);
  const [localEmbeddingConnectionId, setLocalEmbeddingConnectionId] = useState("");
  const [localPromptPresetId, setLocalPromptPresetId] = useState("");
  const [localOpenrouterProvider, setLocalOpenrouterProvider] = useState("");
  const [localImageGenerationSource, setLocalImageGenerationSource] = useState("");
  const [localComfyuiWorkflow, setLocalComfyuiWorkflow] = useState("");
  const [localImageService, setLocalImageService] = useState<string | null>(null);
  const [localImageEndpointId, setLocalImageEndpointId] = useState("");
  const [localImagePromptInstructions, setLocalImagePromptInstructions] = useState("");
  const [localImageReferenceConnectionId, setLocalImageReferenceConnectionId] = useState("");
  const [localImageGenerationQuality, setLocalImageGenerationQuality] = useState<ImageGenerationQuality>("auto");
  const [localVideoGenerationSource, setLocalVideoGenerationSource] = useState("");
  const [localVideoService, setLocalVideoService] = useState<string | null>(null);
  const [localVideoPromptInstructions, setLocalVideoPromptInstructions] = useState("");
  const [localDecisionSource, setLocalDecisionSource] = useState<DecisionSource>("typesafe");
  const [localCredentialsFrom, setLocalCredentialsFrom] = useState("");
  const [localMaxStateTokens, setLocalMaxStateTokens] = useState(30000);
  const [localDecisionTimeoutMs, setLocalDecisionTimeoutMs] = useState<number>(DECISION_TIMEOUT_MS.systemOne);
  const [localAudioSource, setLocalAudioSource] = useState("elevenlabs");
  const [localAudioGenerationSource, setLocalAudioGenerationSource] = useState<GenerativeAudioSource>("elevenlabs");
  const [localAudioGenerationCallbackUrl, setLocalAudioGenerationCallbackUrl] = useState("");
  const [localAudioSoundEffectsModel, setLocalAudioSoundEffectsModel] = useState("");
  const [localAudioVoice, setLocalAudioVoice] = useState("");
  const [localAudioTimeoutMs, setLocalAudioTimeoutMs] = useState<number>(TTS_REQUEST_TIMEOUT_MS.default);
  const [localAudioSoundEffects, setLocalAudioSoundEffects] = useState(false);
  const [localAudioMusic, setLocalAudioMusic] = useState(false);
  const [localAudioMusicEndpoint, setLocalAudioMusicEndpoint] = useState("");
  const [localAudioSoundEffectsEndpoint, setLocalAudioSoundEffectsEndpoint] = useState("");
  const [localAudioGenerationFormat, setLocalAudioGenerationFormat] = useState<"binary" | "chat_completions">("binary");
  const [localMaxTokensOverride, setLocalMaxTokensOverride] = useState<number | null>(null);
  /** "" = Automatic (the catalog decides), else "reads" or "text". */
  const [localImageInput, setLocalImageInput] = useState<"" | "reads" | "text">("");
  const [localImageTransparency, setLocalImageTransparency] = useState<"" | "supported" | "unsupported">("");
  const [localClaudeFastMode, setLocalClaudeFastMode] = useState(false);
  const [localTreatAsLocalEndpoint, setLocalTreatAsLocalEndpoint] = useState(false);
  const [localDefaultParametersEnabled, setLocalDefaultParametersEnabled] = useState(false);
  const [localDefaultParameters, setLocalDefaultParameters] =
    useState<EditableGenerationParameters>(CONNECTION_PARAMETER_DEFAULTS);
  const [localImageCaptioningEnabled, setLocalImageCaptioningEnabled] = useState(false);
  const [localImageCaptioningConnectionId, setLocalImageCaptioningConnectionId] = useState("");
  const [localImageDefaults, setLocalImageDefaults] = useState<ImageGenerationDefaultsProfile | null>(null);
  const localImageDefaultsRef = useRef<ImageGenerationDefaultsProfile | null>(null);
  const [localVideoDefaults, setLocalVideoDefaults] = useState<VideoGenerationDefaultsProfile | null>(null);
  const [imageDefaultsExpanded, setImageDefaultsExpanded] = useState(part === "imageDefaults");
  const [videoDefaultsExpanded, setVideoDefaultsExpanded] = useState(false);

  // Test results
  const testScopeRef = useRef(0);
  const audioTestControllerRef = useRef<AbortController | null>(null);
  const [audioTestPending, setAudioTestPending] = useState(false);
  const [audioTestUrl, setAudioTestUrl] = useState<string | null>(null);
  const [audioTestError, setAudioTestError] = useState<string | null>(null);
  const clearAudioTest = useCallback(() => {
    audioTestControllerRef.current?.abort();
    audioTestControllerRef.current = null;
    setAudioTestPending(false);
    setAudioTestUrl(null);
    setAudioTestError(null);
  }, []);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string; latencyMs: number } | null>(null);
  const [embeddingTestResult, setEmbeddingTestResult] = useState<{
    success: boolean;
    message: string;
    latencyMs: number;
    dimensions?: number;
  } | null>(null);
  const [msgResult, setMsgResult] = useState<{
    success: boolean;
    response: string;
    latencyMs: number;
    error?: string;
    outputTokens?: number | null;
    finishReason?: string | null;
  } | null>(null);
  // Send test message shows how long it has waited, and the button cancels it meanwhile (QC panel 8 V-06).
  const testMessageControllerRef = useRef<AbortController | null>(null);
  const [testMessageStartedAt, setTestMessageStartedAt] = useState<number | null>(null);
  const [testMessageElapsed, setTestMessageElapsed] = useState(0);
  useEffect(() => {
    if (testMessageStartedAt === null) return;
    setTestMessageElapsed(0);
    const timer = window.setInterval(
      () => setTestMessageElapsed(Math.floor((Date.now() - testMessageStartedAt) / 1000)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [testMessageStartedAt]);
  useEffect(() => () => testMessageControllerRef.current?.abort(), []);
  const msgReplyOutput = msgResult?.success
    ? describeReplyOutput({ tokensCompletion: msgResult.outputTokens, finishReason: msgResult.finishReason })
    : null;
  const [imgTestResult, setImgTestResult] = useState<{
    success: boolean;
    base64: string | null;
    mimeType: string | null;
    latencyMs: number;
    prompt: string;
    error?: string;
  } | null>(null);
  const [vidTestResult, setVidTestResult] = useState<{
    success: boolean;
    base64: string | null;
    mimeType: string | null;
    latencyMs: number;
    prompt: string;
    error?: string;
  } | null>(null);
  const [claudeDiagResult, setClaudeDiagResult] = useState<ClaudeSubscriptionDiagnosis | null>(null);

  const comfyWorkflowTextareaRef = useRef<HTMLTextAreaElement>(null);

  // The picker reads the same cached list; LoRAs and the context facts come from it too.
  const modelList = useConnectionModels(connectionDetailId);
  const remoteModels = useMemo(() => modelList.data?.models ?? [], [modelList.data]);
  const remoteLoras = useMemo(() => modelList.data?.loras ?? [], [modelList.data]);
  const baseUrlValidation = useMemo(
    () =>
      isLocalAuthConnectionProvider(localProvider)
        ? { value: "", error: null }
        : normalizeEndpointUrlInput(localBaseUrl, "Base URL"),
    [localBaseUrl, localProvider],
  );
  const embeddingBaseUrlValidation = useMemo(
    () => normalizeEndpointUrlInput(localEmbeddingBaseUrl, "Embedding endpoint URL"),
    [localEmbeddingBaseUrl],
  );
  // A chat Model of a Connection with a typed address may use another path on that server (a proxy with one
  // path per vendor). Its key is the Connection's, so the address must stay on the same server.
  const accountAddress = linkedAccount?.baseUrl?.trim() ?? "";
  const canOwnAddress =
    !!accountId && !!accountAddress && isChatProvider(localProvider) && localProvider === linkedAccount?.provider;
  // The path this Model's family probably uses on a per-vendor proxy ("/proxy/openai" for a GPT model).
  const suggestedAddress = useMemo(
    () =>
      canOwnAddress
        ? suggestModelAddressPath(
            localModel,
            accountAddress,
            (
              (allConnections ?? []) as Array<{
                id: string;
                accountId?: string | null;
                model?: string | null;
                modelBaseUrl?: string | null;
              }>
            ).filter((row) => row.accountId === accountId && row.id !== connectionDetailId),
          )
        : null,
    [canOwnAddress, localModel, accountAddress, allConnections, accountId, connectionDetailId],
  );
  const applySuggestedAddress = () => {
    if (!suggestedAddress) return;
    setOwnAddressOpen(true);
    setLocalModelBaseUrl(suggestedAddress);
    markDirty();
  };
  const modelBaseUrlValidation = useMemo((): { value: string; error?: string | null; resolved?: string } => {
    // Only a path ("/proxy/zai" or "proxy/zai"): read against the Connection's server, and kept as typed so it
    // moves with that server when its address changes.
    if (isModelAddressPath(localModelBaseUrl)) {
      const value = localModelBaseUrl.trim();
      const resolved = resolveModelAddress(value, accountAddress);
      return resolved ? { value, resolved } : { value, error: t("connections.ownAddress.badPath") };
    }
    const checked = normalizeEndpointUrlInput(localModelBaseUrl, t("connections.ownAddress.label"));
    if (checked.error || !checked.value) return checked;
    const origin = (url: string) => {
      try {
        return new URL(url).origin;
      } catch {
        return "";
      }
    };
    return origin(checked.value) === origin(accountAddress)
      ? checked
      : { value: checked.value, error: t("connections.ownAddress.otherServer", { origin: origin(accountAddress) }) };
  }, [localModelBaseUrl, accountAddress, t]);
  // A changed, valid Own address lists its own models (debounced while typing); the saved one already does.
  const savedOwnAddress = ((conn as { modelBaseUrl?: string | null } | undefined)?.modelBaseUrl ?? "").trim();
  const typedOwnAddress = canOwnAddress && !modelBaseUrlValidation.error ? modelBaseUrlValidation.value.trim() : "";
  const [ownListAddress, setOwnListAddress] = useState<string | undefined>(undefined);
  useEffect(() => {
    const next = typedOwnAddress && typedOwnAddress !== savedOwnAddress ? typedOwnAddress : undefined;
    const timer = window.setTimeout(() => setOwnListAddress(next), next ? 500 : 0);
    return () => window.clearTimeout(timer);
  }, [typedOwnAddress, savedOwnAddress]);

  // Populate from server
  useEffect(() => {
    if (!conn) return;
    const c = conn as Record<string, unknown>;
    const model = typeof c.model === "string" ? c.model : "";
    setLocalName((c.name as string) ?? "");
    const provider = (c.provider as APIProvider) ?? "openai";
    setLocalProvider(provider);
    setLocalBaseUrl((c.baseUrl as string) ?? "");
    setLocalApiKey(""); // never pre-fill (it's masked)
    setClearStoredApiKeyOnSave(false);
    setLocalManagementToken(""); // never pre-fill (it's masked)
    setClearStoredManagementTokenOnSave(false);
    setLocalShowUsageWidget(c.showUsageWidget === "true" || c.showUsageWidget === true);
    setLocalShowUsageFiveHour(!isConnectionFlagFalse(c.showUsageFiveHour));
    setLocalShowUsageWeekly(!isConnectionFlagFalse(c.showUsageWeekly));
    setLocalModel(normalizeGrokCliEditorModel(provider, model));
    setLocalMaxContext(normalizeConnectionMaxContext(provider, c.maxContext));
    setLocalMaxContextSource(typeof c.maxContextSource === "string" ? c.maxContextSource : "");
    setLocalMaxParallelJobs(normalizeMaxParallelJobs(c.maxParallelJobs));
    setLocalMaxRequestsPerMinute(
      typeof c.maxRequestsPerMinute === "number" && c.maxRequestsPerMinute > 0 ? c.maxRequestsPerMinute : null,
    );
    setLocalEnableCaching(c.enableCaching === "true" || c.enableCaching === true);
    setLocalAnthropicExtendedCacheTtl(c.anthropicExtendedCacheTtl === "true" || c.anthropicExtendedCacheTtl === true);
    setLocalCachingAtDepth(normalizeCachingAtDepth(c.cachingAtDepth));
    setLocalDefaultForAgents(c.defaultForAgents === "true" || c.defaultForAgents === true);
    setLocalEmbeddingModel((c.embeddingModel as string) ?? "");
    setLocalEmbeddingBaseUrl((c.embeddingBaseUrl as string) ?? "");
    setLocalModelBaseUrl((c.modelBaseUrl as string | null | undefined) ?? "");
    setOwnAddressOpen(!!(c.modelBaseUrl as string | null | undefined)?.trim());
    setLocalEmbeddingConnectionId((c.embeddingConnectionId as string) ?? "");
    setLocalPromptPresetId((c.promptPresetId as string) ?? "");
    setLocalOpenrouterProvider((c.openrouterProvider as string) ?? "");
    const imageGenerationSource =
      (c.provider as APIProvider) === "image_generation"
        ? ((c.imageGenerationSource as string) ??
          (c.imageService as string) ??
          inferImageSource(model, (c.baseUrl as string) ?? ""))
        : "";
    const imageService = ((c.imageService as string | null) ?? (c.imageGenerationSource as string | null)) || null;
    const defaultsService = imageSourceToDefaultsService(imageService || imageGenerationSource);
    const storedImageDefaults = defaultsService
      ? getStoredImageGenerationDefaults(c.defaultParameters, defaultsService)
      : null;
    const explicitVideoService = ((c.videoService as string | null) ?? null) || null;
    const videoGenerationSource =
      (c.provider as APIProvider) === "video_generation"
        ? ((c.videoGenerationSource as string) ??
          explicitVideoService ??
          inferVideoSource(model, (c.baseUrl as string) ?? ""))
        : "";
    const storedVideoDefaults =
      (c.provider as APIProvider) === "video_generation" ? getStoredVideoGenerationDefaults(c.defaultParameters) : null;
    const videoDefaultsService = videoSelectionToDefaultsService(
      explicitVideoService || storedVideoDefaults?.service || videoGenerationSource,
      model,
      (c.baseUrl as string) ?? "",
    );
    const videoProviderSource = videoSourceToProviderOption(
      videoGenerationSource || explicitVideoService || videoDefaultsService,
    );
    setLocalImageGenerationSource(imageGenerationSource);
    setLocalComfyuiWorkflow((c.comfyuiWorkflow as string) ?? "");
    setLocalImageService(imageService);
    setLocalImageEndpointId((c.imageEndpointId as string) ?? "");
    setLocalImagePromptInstructions((c.imagePromptInstructions as string) ?? "");
    setLocalImageReferenceConnectionId((c.imageReferenceConnectionId as string) ?? "");
    setLocalImageGenerationQuality(resolveOpenAIImageQuality(c.imageGenerationQuality, model));
    setLocalVideoGenerationSource(videoProviderSource);
    setLocalVideoService(videoDefaultsService);
    setLocalVideoPromptInstructions((c.videoPromptInstructions as string) ?? "");
    setLocalDecisionSource((c.decisionSource as DecisionSource) ?? "typesafe");
    setLocalCredentialsFrom((c.credentialsFromConnectionId as string) ?? "");
    setLocalMaxStateTokens(Number(c.maxStateTokens ?? defaultDecisionStateTokens(c.decisionSource as string)));
    setLocalDecisionTimeoutMs(resolveDecisionConnectionTimeoutMs(c.decisionTimeoutMs, c.decisionSource as string));
    setLocalAudioSource((c.audioSource as string) || "elevenlabs");
    setLocalAudioGenerationSource(
      GENERATIVE_AUDIO_SOURCES.includes(c.audioGenerationSource as GenerativeAudioSource)
        ? (c.audioGenerationSource as GenerativeAudioSource)
        : "elevenlabs",
    );
    setLocalAudioGenerationCallbackUrl(
      typeof c.audioGenerationCallbackUrl === "string" ? c.audioGenerationCallbackUrl : "",
    );
    setLocalAudioSoundEffectsModel(typeof c.audioSoundEffectsModel === "string" ? c.audioSoundEffectsModel : "");
    setLocalAudioVoice((c.audioVoice as string) ?? "");
    setLocalAudioTimeoutMs(resolveTtsRequestTimeoutMs(c.audioTimeoutMs));
    setLocalAudioSoundEffects(c.audioSoundEffects === "true" || c.audioSoundEffects === true);
    setLocalAudioMusic(c.audioMusic === "true" || c.audioMusic === true);
    setLocalAudioMusicEndpoint(typeof c.audioMusicEndpoint === "string" ? c.audioMusicEndpoint : "");
    setLocalAudioSoundEffectsEndpoint(
      typeof c.audioSoundEffectsEndpoint === "string" ? c.audioSoundEffectsEndpoint : "",
    );
    setLocalAudioGenerationFormat(c.audioGenerationFormat === "chat_completions" ? "chat_completions" : "binary");
    setLocalMaxTokensOverride(typeof c.maxTokensOverride === "number" ? (c.maxTokensOverride as number) : null);
    setLocalImageInput(c.imageInput === "reads" || c.imageInput === "text" ? c.imageInput : "");
    setLocalImageTransparency(
      c.imageTransparency === "supported" || c.imageTransparency === "unsupported" ? c.imageTransparency : "",
    );
    setLocalClaudeFastMode(c.claudeFastMode === "true" || c.claudeFastMode === true);
    setLocalTreatAsLocalEndpoint(c.treatAsLocalEndpoint === "true" || c.treatAsLocalEndpoint === true);
    const imageCaptioningDefaults = parseConnectionImageCaptioningDefaults(c.defaultParameters);
    setLocalDefaultParametersEnabled(
      // Captioning is read on its own below; it alone must not turn the defaults switch on.
      !!parseEditableGenerationParameters(c.defaultParameters),
    );
    setLocalDefaultParameters(
      getEditableGenerationParameters(CONNECTION_PARAMETER_DEFAULTS, c.defaultParameters, c.provider as string),
    );
    setLocalImageCaptioningEnabled(imageCaptioningDefaults.imageCaptioningEnabled === true);
    setLocalImageCaptioningConnectionId(imageCaptioningDefaults.imageCaptioningConnectionId ?? "");
    const nextImageDefaults = defaultsService
      ? (storedImageDefaults ?? createDefaultImageGenerationProfile(defaultsService))
      : null;
    localImageDefaultsRef.current = nextImageDefaults;
    setLocalImageDefaults(nextImageDefaults);
    setLocalVideoDefaults(
      (c.provider as APIProvider) === "video_generation"
        ? storedVideoDefaults
          ? sanitizeVideoGenerationProfile({ ...storedVideoDefaults, service: videoDefaultsService })
          : createDefaultVideoGenerationProfile(videoDefaultsService)
        : null,
    );
    setImageDefaultsExpanded(!!storedImageDefaults);
    setVideoDefaultsExpanded(!!storedVideoDefaults);
    setDirty(false);
    setSaveError(null);
  }, [conn]);

  // Saving before a test refetches `conn`; that hydration can finish after the test.
  // Clear results when changing the selected connection, not on its save/refetch.
  useEffect(() => {
    testScopeRef.current++;
    clearAudioTest();
    setTestResult(null);
    setEmbeddingTestResult(null);
    setMsgResult(null);
    setImgTestResult(null);
    setVidTestResult(null);
    setClaudeDiagResult(null);
    // A test still running belongs to the connection it was sent for: its Cancel and timer do not carry over.
    testMessageControllerRef.current?.abort();
    testMessageControllerRef.current = null;
    setTestMessageStartedAt(null);
    return () => audioTestControllerRef.current?.abort();
  }, [connectionDetailId, clearAudioTest]);

  const comfyWorkflowValidation = useMemo(() => {
    const wf = localComfyuiWorkflow;
    if (!wf.trim()) return null;
    try {
      JSON.parse(wf);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // Extract character offset. "at position 123", "at line 5 column 12"
      let charPos: number | null = null;
      const byPos = msg.match(/at position (\d+)/);
      if (byPos) {
        charPos = parseInt(byPos[1]!, 10);
      } else {
        const byLineCol = msg.match(/at line (\d+) column[^\d]*(\d+)/i);
        if (byLineCol) {
          const targetLine = parseInt(byLineCol[1]!, 10) - 1;
          const targetCol = parseInt(byLineCol[2]!, 10) - 1;
          const lines = wf.split("\n");
          let offset = 0;
          for (let i = 0; i < Math.min(targetLine, lines.length); i++) offset += lines[i]!.length + 1;
          charPos = offset + targetCol;
        }
      }
      const lineNum = charPos !== null ? wf.slice(0, charPos).split("\n").length : null;
      const labelMsg =
        lineNum !== null
          ? t("ui.connections.connectioneditor.invalidJsonOnLine", { lineNum })
          : t("ui.stateEditor.sections.invalid");
      const label = labelMsg + ": " + msg.split("\n")[0];
      return { parseError: true as const, label, charPos };
    }
    const isSwarmUiVideoWorkflow =
      (localVideoGenerationSource || localVideoService || inferVideoSource(localModel, localBaseUrl)) === "swarmui";
    const KNOWN_SUBS =
      localProvider === "video_generation"
        ? [
            { token: "%prompt%", label: "%prompt%", critical: true },
            { token: "%width%", label: "%width%", critical: false },
            { token: "%height%", label: "%height%", critical: false },
            { token: "%seed%", label: "%seed%", critical: false },
            { token: "%length%", label: "%length%", critical: false },
            { token: "%length_s%", label: "%length_s%", critical: false },
            { token: "%fps%", label: "%fps%", critical: false },
            { token: "%duration_seconds%", label: "%duration_seconds%", critical: false },
            { token: "%reference_image%", label: "%reference_image%", critical: false },
            ...(!isSwarmUiVideoWorkflow
              ? [{ token: "%reference_image_name%", label: "%reference_image_name%", critical: false }]
              : []),
          ]
        : [
            { token: "%prompt%", label: "%prompt%", critical: true },
            { token: "%negative_prompt%", label: "%negative_prompt%", critical: false },
            { token: "%width%", label: "%width%", critical: false },
            { token: "%height%", label: "%height%", critical: false },
            { token: "%seed%", label: "%seed%", critical: false },
            { token: "%model%", label: "%model%", critical: false },
            { token: "%reference_image%", label: "%reference_image%", critical: false },
            { token: "%reference_image_name%", label: "%reference_image_name%", critical: false },
          ];
    const hasReferenceImage = /%reference_image(?:_0[1-4])?%/.test(wf);
    const hasReferenceImageName = /%reference_image_name(?:_0[1-4])?%/.test(wf);
    const missing = KNOWN_SUBS.filter(({ token }) => {
      if (
        (token === "%reference_image%" || token === "%reference_image_name%") &&
        (hasReferenceImage || hasReferenceImageName)
      ) {
        return false;
      }
      return !wf.includes(token);
    });
    return { parseError: false as const, missing };
  }, [localBaseUrl, localComfyuiWorkflow, localModel, localProvider, localVideoGenerationSource, localVideoService, t]);

  const effectiveImageGenerationSource = useMemo(() => {
    if (localProvider !== "image_generation") return "";
    return localImageGenerationSource || localImageService || inferImageSource(localModel, localBaseUrl);
  }, [localProvider, localImageGenerationSource, localImageService, localModel, localBaseUrl]);

  const effectiveVideoGenerationSource = useMemo(() => {
    if (localProvider !== "video_generation") return "";
    return videoSourceToProviderOption(
      localVideoGenerationSource || localVideoService || inferVideoSource(localModel, localBaseUrl),
    );
  }, [localProvider, localVideoGenerationSource, localVideoService, localModel, localBaseUrl]);

  const selectedImageService =
    localProvider === "image_generation"
      ? localImageGenerationSource || localImageService || effectiveImageGenerationSource
      : "";
  const selectedImageDefaultsService = imageSourceToDefaultsService(selectedImageService);
  // Signs in with the local codex login, so there is no API key or Base URL to edit.
  const isCodexImageService = selectedImageService === "codex_chatgpt";
  const supportsGptImageQuality =
    localProvider === "image_generation" && selectedImageService === "openai" && isOpenAIGptImageModel(localModel);
  const effectiveImageGenerationQuality = resolveOpenAIImageQuality(localImageGenerationQuality, localModel);
  /** What Automatic means for this Model: whether it is one known to draw see-through pictures. */
  const imageTransparencyAutomatic =
    localProvider === "image_generation" &&
    imageConnectionMakesTransparentPicture({
      source: selectedImageService || localModel,
      baseUrl: localBaseUrl,
      serviceHint: selectedImageService || localModel,
      model: localModel,
    });
  const selectedVideoService =
    localProvider === "video_generation"
      ? localVideoGenerationSource || localVideoService || effectiveVideoGenerationSource
      : "";
  const selectedVideoProvider = videoSourceToProviderOption(selectedVideoService);
  // A row saved with its service keeps it: another service is another Add. An older row without one still picks.
  const savedRow = conn as Record<string, unknown> | undefined;
  const imageLocked = !!(savedRow?.imageGenerationSource || savedRow?.imageService);
  const videoLocked = !!(savedRow?.videoGenerationSource || savedRow?.videoService);
  // A phone has no program to sign a plan in with, so those providers are offered only where one is already saved.
  // The same goes for a service that ended or is about to.
  const imageSources = IMAGE_GENERATION_SOURCES.filter(
    (src) =>
      src.id === selectedImageService ||
      (!imageLocked && !imageServiceEnd(src.id, "") && !(RUNS_ON_PHONE && src.id === "codex_chatgpt")),
  );
  const providerChoices = (Object.keys(PROVIDERS) as APIProvider[]).filter(
    (key) => key === localProvider || !(RUNS_ON_PHONE && isLocalAuthConnectionProvider(key)),
  );
  const videoSources = VIDEO_GENERATION_SOURCES.filter((src) => !videoLocked || src.id === selectedVideoProvider);
  const selectedVideoDefaultsService = videoSelectionToDefaultsService(selectedVideoService, localModel, localBaseUrl);
  const swarmUiWorkflowError =
    (selectedImageService === "swarmui" || selectedVideoProvider === "swarmui") &&
    /%reference_image_name(?:_0[1-4])?%/.test(localComfyuiWorkflow)
      ? localizeUi("ui.connections.connectioneditor.swarmuiDoesNotSupportReferenceImageName")
      : null;
  const usesComfyUiWorkflow =
    (localProvider === "image_generation" &&
      (selectedImageService === "comfyui" ||
        selectedImageService === "swarmui" ||
        selectedImageService === "runpod_comfyui")) ||
    (localProvider === "video_generation" &&
      (selectedVideoProvider === "comfyui" || selectedVideoProvider === "swarmui"));
  const keyLink = (service: APIProvider) => {
    const url = PROVIDERS[service]?.keyUrl;
    return url ? { label: t("connections.add.getKey", { service: PROVIDERS[service].name }), url } : undefined;
  };
  const baseApiKeyLink =
    localProvider === "image_generation" && selectedImageService === "arli"
      ? { label: t("connections.mediaSources.arli.apiKeyLink"), url: "https://www.arliai.com/docs/api?lang=en" }
      : localProvider === "image_generation" && selectedImageService === "venice"
        ? { label: t("ui.connections.connectioneditor.veniceApiKeyLink"), url: "https://venice.ai/settings/api" }
        : localProvider === "image_generation" && selectedImageService === "zai"
          ? { label: t("connections.mediaSources.zai.apiKeyLink"), url: "https://z.ai/manage-apikey/apikey-list" }
          : localProvider === "image_generation" && selectedImageService === "fal"
            ? { label: t("connections.mediaSources.fal.apiKeyLink"), url: "https://fal.ai/dashboard/keys" }
            : (localProvider === "image_generation" && selectedImageService === "atlas") ||
                (localProvider === "video_generation" && selectedVideoDefaultsService === "atlas")
              ? {
                  label: t("connections.mediaSources.atlas.apiKeyLink"),
                  url: "https://www.atlascloud.ai/user/api-keys",
                }
              : localProvider === "video_generation" && selectedVideoDefaultsService === "xai"
                ? keyLink("xai")
                : localProvider === "video_generation" && selectedVideoDefaultsService === "openrouter"
                  ? keyLink(selectedVideoProvider === "nanogpt" ? "nanogpt" : "openrouter")
                  : localProvider === "video_generation" && selectedVideoDefaultsService === "seedance"
                    ? {
                        label: t("ui.connections.connectioneditor.seedanceApiKeyLink"),
                        url: "https://seedance2.ai/api-docs",
                      }
                    : localProvider === "video_generation" && selectedVideoDefaultsService === "kling"
                      ? {
                          label: t("connections.add.getKey", { service: "Kling" }),
                          url: "https://kling.ai/dev/api-key",
                        }
                      : localProvider === "video_generation" &&
                          (selectedVideoProvider === "comfyui" || selectedVideoProvider === "swarmui")
                        ? undefined
                        : localProvider === "image_generation" && selectedImageService === "spicyapi"
                          ? {
                              label: t("connections.mediaSources.spicyapi.apiKeyLink"),
                              url: "https://spicyapi.ai/console/keys",
                            }
                          : // Gemini and Veo clips use a Google AI Studio key.
                            keyLink(localProvider === "video_generation" ? "google" : localProvider);

  const apiKeyLink =
    localProvider === "audio_generation" && localAudioGenerationSource === "sunoapi"
      ? { label: t("connections.audioGeneration.sunoKeyLink"), url: "https://sunoapi.org/" }
      : baseApiKeyLink;

  useEffect(() => {
    if (localProvider !== "image_generation") {
      localImageDefaultsRef.current = null;
      setLocalImageDefaults(null);
      return;
    }
    // A cached connection mounts with its provider but not yet its image source, so the service is unknown for one
    // render while the populate effect loads the saved defaults; clearing them here would reset them. Saving and the
    // panel both skip defaults without a service.
    if (!selectedImageDefaultsService) return;
    setLocalImageDefaults((current) => {
      const next =
        current?.service === selectedImageDefaultsService
          ? sanitizeImageGenerationProfile(current, selectedImageDefaultsService)
          : createDefaultImageGenerationProfile(selectedImageDefaultsService);
      localImageDefaultsRef.current = next;
      return next;
    });
  }, [localProvider, selectedImageDefaultsService]);

  useEffect(() => {
    if (localProvider !== "video_generation") {
      setLocalVideoDefaults(null);
      return;
    }
    setLocalVideoDefaults((current) => {
      return current
        ? sanitizeVideoGenerationProfile({ ...current, service: selectedVideoDefaultsService })
        : createDefaultVideoGenerationProfile(selectedVideoDefaultsService);
    });
  }, [localProvider, selectedVideoDefaultsService]);

  const providerModels = useMemo(() => {
    if (localProvider === "audio_generation")
      return localAudioGenerationSource === "elevenlabs"
        ? [{ id: "music_v2_5", name: t("connections.audioGeneration.elevenMusicV25"), context: 0, maxOutput: 0 }]
        : [];
    if (localProvider === "audio")
      return MODEL_LISTS.audio.filter((model) => !isEndingOpenAiTtsModel(localBaseUrl, model.id));
    // Their own lists are read live; OpenRouter's falls back to the built-in one on the server.
    if (localProvider === "video_generation" && ["nanogpt", "openrouter"].includes(selectedVideoProvider)) return [];
    if (localProvider === "video_generation" && selectedVideoProvider === "kling") return KLING_VIDEO_MODELS;
    if (localProvider === "image_generation" && selectedImageService === "novelai")
      return (MODEL_LISTS[localProvider] ?? []).filter((m) => m.id.startsWith("nai-"));
    return MODEL_LISTS[localProvider] ?? [];
  }, [localProvider, localAudioGenerationSource, localBaseUrl, selectedVideoProvider, selectedImageService, t]);

  // Merge known models with remote models (remote first, deduped)
  const allModels = useMemo(
    () => mergeConnectionModelOptions(remoteModels, providerModels),
    [providerModels, remoteModels],
  );

  const selectedModelInfo = useMemo(() => {
    return allModels.find((m) => m.id === localModel) ?? null;
  }, [allModels, localModel]);
  // A pay-per-use model's full prices (cache prices, source and age) under its context facts.
  const selectedPrice = usePriceBadge(selectedModelInfo?.cost === "paid" ? selectedModelInfo.pricing : undefined);
  const catalogModelCapabilities = useModelParameterCapabilities(
    connectionDetailId ? { id: connectionDetailId, provider: localProvider, model: localModel } : null,
  );
  const embeddedModelCapabilities =
    selectedModelInfo && "capabilities" in selectedModelInfo ? selectedModelInfo.capabilities : undefined;
  const selectedModelCapabilities = embeddedModelCapabilities ?? catalogModelCapabilities;

  const handleClose = useCallback(() => {
    if (dirty) {
      setShowUnsavedWarning(true);
      return;
    }
    closeEditor();
  }, [dirty, closeEditor]);

  const lastCloseRequest = useRef(closeRequestToken);
  useEffect(() => {
    if (closeRequestToken === lastCloseRequest.current) return;
    lastCloseRequest.current = closeRequestToken;
    handleClose();
  }, [closeRequestToken, handleClose]);

  const handleSave = useCallback(async () => {
    if (!connectionDetailId) return;
    setSaveError(null);
    if (swarmUiWorkflowError) {
      setSaveError(swarmUiWorkflowError);
      throw new Error(swarmUiWorkflowError);
    }
    if (baseUrlValidation.error) {
      setSaveError(baseUrlValidation.error);
      throw new Error(baseUrlValidation.error);
    }
    if (
      localProvider === "audio_generation" &&
      localAudioGenerationSource === "custom" &&
      (!createConnectionSchema.shape.audioMusicEndpoint.safeParse(localAudioMusicEndpoint).success ||
        !createConnectionSchema.shape.audioSoundEffectsEndpoint.safeParse(localAudioSoundEffectsEndpoint).success)
    ) {
      const message = t("connections.gameAudio.invalidEndpoint");
      setSaveError(message);
      throw new Error(message);
    }
    if (
      localProvider === "audio_generation" &&
      localAudioGenerationSource === "sunoapi" &&
      (localAudioMusic || localAudioGenerationCallbackUrl.trim() !== "") &&
      (!isPublicHttpsAudioCallback(localAudioGenerationCallbackUrl.trim()) ||
        !createConnectionSchema.shape.audioGenerationCallbackUrl.safeParse(localAudioGenerationCallbackUrl).success)
    ) {
      const message = t("connections.audioGeneration.invalidCallback");
      setSaveError(message);
      throw new Error(message);
    }
    const supportsDirectEmbeddings = providerSupportsDirectEmbeddingConfig(localProvider);
    if (supportsDirectEmbeddings && embeddingBaseUrlValidation.error) {
      setSaveError(embeddingBaseUrlValidation.error);
      throw new Error(embeddingBaseUrlValidation.error);
    }
    if (canOwnAddress && modelBaseUrlValidation.error) {
      setSaveError(modelBaseUrlValidation.error);
      throw new Error(modelBaseUrlValidation.error);
    }
    const isImageProvider = localProvider === "image_generation";
    const isVideoProvider = localProvider === "video_generation";
    const isAudioProvider = localProvider === "audio";
    const isGenerativeAudioProvider = localProvider === "audio_generation";
    const isMediaProvider =
      isImageProvider ||
      isVideoProvider ||
      isAudioProvider ||
      isGenerativeAudioProvider ||
      localProvider === "decision";
    const isLocalAuthProvider = isLocalAuthConnectionProvider(localProvider);
    const canTreatAsLocalEndpoint = canProviderTreatAsLocalEndpoint(localProvider);
    const existingEmbeddingModel = (conn as { embeddingModel?: string | null } | undefined)?.embeddingModel ?? "";
    const existingEmbeddingBaseUrl = (conn as { embeddingBaseUrl?: string | null } | undefined)?.embeddingBaseUrl ?? "";
    const normalizedModel = normalizeGrokCliEditorModel(localProvider, localModel);
    const payload: Record<string, unknown> = {
      id: connectionDetailId,
      name: localName,
      provider: localProvider,
      baseUrl: isLocalAuthProvider ? "" : baseUrlValidation.value,
      model: normalizedModel,
      maxContext: localMaxContext,
      maxContextSource: localMaxContextSource,
      maxParallelJobs: localMaxParallelJobs,
      maxRequestsPerMinute: localMaxRequestsPerMinute,
      enableCaching: localEnableCaching,
      anthropicExtendedCacheTtl:
        ((localProvider === "anthropic" || localProvider === "openrouter") && localEnableCaching) ||
        localProvider === "claude_subscription"
          ? localAnthropicExtendedCacheTtl
          : false,
      cachingAtDepth: localCachingAtDepth,
      defaultForAgents: localDefaultForAgents,
      embeddingModel: supportsDirectEmbeddings ? localEmbeddingModel : existingEmbeddingModel,
      embeddingBaseUrl: supportsDirectEmbeddings ? embeddingBaseUrlValidation.value : existingEmbeddingBaseUrl,
      ...(canOwnAddress ? { modelBaseUrl: modelBaseUrlValidation.value } : {}),
      embeddingConnectionId: localEmbeddingConnectionId || null,
      promptPresetId: !isMediaProvider ? localPromptPresetId || null : null,
      openrouterProvider: localOpenrouterProvider || null,
      imageGenerationSource: isImageProvider ? localImageGenerationSource || localImageService || null : null,
      comfyuiWorkflow:
        isImageProvider ||
        (isVideoProvider && (selectedVideoProvider === "comfyui" || selectedVideoProvider === "swarmui"))
          ? localComfyuiWorkflow || null
          : null,
      imageService: isImageProvider ? localImageGenerationSource || localImageService || null : null,
      imageEndpointId:
        isImageProvider && selectedImageService === "runpod_comfyui" ? localImageEndpointId || null : null,
      imagePromptInstructions: isImageProvider ? normalizeImagePromptInstructions(localImagePromptInstructions) : null,
      imageReferenceConnectionId: isImageProvider ? localImageReferenceConnectionId || null : null,
      videoPromptInstructions: isVideoProvider ? normalizeVideoPromptInstructions(localVideoPromptInstructions) : null,
      imageGenerationQuality: isImageProvider ? effectiveImageGenerationQuality : "auto",
      imageTransparency: isImageProvider ? localImageTransparency || null : null,
      videoGenerationSource: isVideoProvider ? selectedVideoProvider || null : null,
      videoService: isVideoProvider
        ? selectedVideoProvider === "swarmui"
          ? "swarmui"
          : selectedVideoDefaultsService
        : null,
      maxTokensOverride: localMaxTokensOverride ?? null,
      imageInput: isChatProvider(localProvider) ? localImageInput || null : null,
      claudeFastMode: localClaudeFastMode,
      treatAsLocalEndpoint: canTreatAsLocalEndpoint ? localTreatAsLocalEndpoint : false,
      decisionSource: localProvider === "decision" ? localDecisionSource : null,
      credentialsFromConnectionId: localProvider === "decision" ? localCredentialsFrom || null : null,
      maxStateTokens: localProvider === "decision" ? localMaxStateTokens : null,
      // The default is stored as null, so a connection that never chose a limit follows it.
      decisionTimeoutMs:
        localProvider === "decision" && localDecisionTimeoutMs !== defaultDecisionTimeoutMs(localDecisionSource)
          ? localDecisionTimeoutMs
          : null,
      audioSource: isAudioProvider ? localAudioSource || null : null,
      audioGenerationSource: isGenerativeAudioProvider ? localAudioGenerationSource : null,
      audioGenerationCallbackUrl:
        isGenerativeAudioProvider && localAudioGenerationSource === "sunoapi"
          ? localAudioGenerationCallbackUrl.trim() || null
          : null,
      audioSoundEffectsModel: isGenerativeAudioProvider ? localAudioSoundEffectsModel.trim() || null : null,
      audioVoice: isAudioProvider ? localAudioVoice || null : null,
      // The default is stored as null, like the Decision time limit.
      audioTimeoutMs:
        isAudioProvider && localAudioTimeoutMs !== TTS_REQUEST_TIMEOUT_MS.default ? localAudioTimeoutMs : null,
      audioSoundEffects:
        isGenerativeAudioProvider || (isAudioProvider && ["elevenlabs", "openai"].includes(localAudioSource))
          ? localAudioSoundEffects
          : false,
      audioMusic:
        isGenerativeAudioProvider || (isAudioProvider && ["elevenlabs", "openai"].includes(localAudioSource))
          ? localAudioMusic
          : false,
      audioMusicEndpoint:
        (isGenerativeAudioProvider && localAudioGenerationSource === "custom") ||
        (isAudioProvider && localAudioSource === "openai")
          ? localAudioMusicEndpoint.trim() || null
          : null,
      audioSoundEffectsEndpoint:
        (isGenerativeAudioProvider && localAudioGenerationSource === "custom") ||
        (isAudioProvider && localAudioSource === "openai")
          ? localAudioSoundEffectsEndpoint.trim() || null
          : null,
      audioGenerationFormat:
        (isGenerativeAudioProvider && localAudioGenerationSource === "custom") ||
        (isAudioProvider && localAudioSource === "openai")
          ? localAudioGenerationFormat
          : "binary",
    };
    // Only send API key if user typed a new one
    if (isLocalAuthProvider) {
      payload.apiKey = "";
    } else if (localApiKey.trim()) {
      payload.apiKey = localApiKey;
    } else if (clearStoredApiKeyOnSave) {
      payload.apiKey = "";
    }
    // NanoGPT management token: scoped to nanogpt, and only sent when retyped.
    payload.showUsageWidget = supportsSubscriptionUsageWidget(localProvider) && localShowUsageWidget;
    payload.showUsageFiveHour = localShowUsageFiveHour;
    payload.showUsageWeekly = localShowUsageWeekly;
    if (localProvider !== "nanogpt") {
      payload.managementToken = "";
    } else if (localManagementToken.trim()) {
      payload.managementToken = localManagementToken;
    } else if (clearStoredManagementTokenOnSave) {
      payload.managementToken = "";
    }
    if (accountId) {
      // The Connection owns the credentials; this Model only keeps its own endpoint (image/video/audio/decision).
      for (const key of [
        "provider",
        "apiKey",
        "managementToken",
        "showUsageWidget",
        "showUsageFiveHour",
        "showUsageWeekly",
        "treatAsLocalEndpoint",
      ]) {
        delete payload[key];
      }
      if (!isMediaProvider) delete payload.baseUrl;
    }
    try {
      // Looked up before anything is saved, so a voice list that does not load leaves the saved Model as it was.
      if (isAudioProvider && conn) {
        payload.audioVoice = await voiceForModel.mutateAsync({
          saved: conn as ConnectionRowData,
          edited: {
            model: normalizedModel,
            baseUrl: baseUrlValidation.value,
            audioSource: localAudioSource,
            audioVoice: localAudioVoice,
          },
        });
      }
      // Persist media/default parameters first. The main connection save runs
      // last so its query refresh cannot race in an older defaults snapshot.
      if (!isMediaProvider) {
        await saveConnectionDefaults.mutateAsync({
          id: connectionDetailId,
          params: languageDefaultsToSave(
            localDefaultParametersEnabled,
            localDefaultParameters,
            localImageCaptioningEnabled,
            localImageCaptioningConnectionId,
          ),
        });
      } else if (isImageProvider) {
        const nextImageDefaults =
          selectedImageDefaultsService && localImageDefaultsRef.current
            ? sanitizeImageGenerationProfile(localImageDefaultsRef.current, selectedImageDefaultsService)
            : null;
        await saveConnectionDefaults.mutateAsync({
          id: connectionDetailId,
          params: buildImageDefaultParameters(
            (conn as Record<string, unknown> | null)?.defaultParameters,
            nextImageDefaults,
            localDefaultParameters.customParameters,
          ),
        });
      } else if (localProvider === "decision") {
        await saveConnectionDefaults.mutateAsync({
          id: connectionDetailId,
          params: decisionDefaultsToSave(localDefaultParameters.customHeaders),
        });
      } else if (isVideoProvider) {
        const nextVideoDefaults = localVideoDefaults
          ? sanitizeVideoGenerationProfile({ ...localVideoDefaults, service: selectedVideoDefaultsService })
          : null;
        await saveConnectionDefaults.mutateAsync({
          id: connectionDetailId,
          params: buildVideoDefaultParameters(
            (conn as Record<string, unknown> | null)?.defaultParameters,
            nextVideoDefaults,
          ),
        });
      }
      await updateConnection.mutateAsync(payload as { id: string } & Record<string, unknown>);
      if (isLocalAuthProvider && localBaseUrl) {
        setLocalBaseUrl("");
      } else if (baseUrlValidation.value !== localBaseUrl.trim()) {
        setLocalBaseUrl(baseUrlValidation.value);
      }
      if (normalizedModel !== localModel) {
        setLocalModel(normalizedModel);
      }
      if (supportsDirectEmbeddings && embeddingBaseUrlValidation.value !== localEmbeddingBaseUrl.trim()) {
        setLocalEmbeddingBaseUrl(embeddingBaseUrlValidation.value);
      }
      if (canOwnAddress && modelBaseUrlValidation.value !== localModelBaseUrl.trim()) {
        setLocalModelBaseUrl(modelBaseUrlValidation.value);
      }
      setDirty(false);
      onSaved?.();
      setClearStoredApiKeyOnSave(false);
      // The token is only sent when retyped, so clear it after a successful
      // save; otherwise it would ride along on every later save.
      setLocalManagementToken("");
      setClearStoredManagementTokenOnSave(false);
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1500);
    } catch (err) {
      const message = err instanceof Error ? err.message : t("ui.connections.connectioneditor.failedToSaveConnection");
      setSaveError(message);
      throw err instanceof Error ? err : new Error(message);
    }
  }, [
    accountId,
    onSaved,
    t,
    connectionId,
    connectionDetailId,
    localName,
    localProvider,
    localBaseUrl,
    baseUrlValidation,
    localApiKey,
    clearStoredApiKeyOnSave,
    localManagementToken,
    clearStoredManagementTokenOnSave,
    localShowUsageWidget,
    localShowUsageFiveHour,
    localShowUsageWeekly,
    localModel,
    localMaxContext,
    localMaxContextSource,
    localMaxParallelJobs,
    localMaxRequestsPerMinute,
    localEnableCaching,
    localAnthropicExtendedCacheTtl,
    localCachingAtDepth,
    localDefaultForAgents,
    localEmbeddingModel,
    localEmbeddingBaseUrl,
    embeddingBaseUrlValidation,
    canOwnAddress,
    localModelBaseUrl,
    modelBaseUrlValidation,
    localEmbeddingConnectionId,
    localPromptPresetId,
    localOpenrouterProvider,
    localImageGenerationSource,
    localComfyuiWorkflow,
    localImageService,
    localImageEndpointId,
    localImagePromptInstructions,
    localImageReferenceConnectionId,
    localVideoPromptInstructions,
    effectiveImageGenerationQuality,
    localMaxTokensOverride,
    localImageInput,
    localImageTransparency,
    localClaudeFastMode,
    localTreatAsLocalEndpoint,
    localDefaultParametersEnabled,
    localDefaultParameters,
    localImageCaptioningEnabled,
    localImageCaptioningConnectionId,
    localDecisionSource,
    localCredentialsFrom,
    localMaxStateTokens,
    localDecisionTimeoutMs,
    localAudioSource,
    localAudioGenerationSource,
    localAudioGenerationCallbackUrl,
    localAudioSoundEffectsModel,
    localAudioVoice,
    localAudioTimeoutMs,
    localAudioSoundEffects,
    localAudioMusic,
    localAudioMusicEndpoint,
    localAudioSoundEffectsEndpoint,
    localAudioGenerationFormat,
    selectedImageService,
    swarmUiWorkflowError,
    selectedImageDefaultsService,
    selectedVideoProvider,
    selectedVideoDefaultsService,
    localVideoDefaults,
    voiceForModel,
    updateConnection,
    saveConnectionDefaults,
    conn,
  ]);

  // Unsaved edits survive a reload, as in the Character editor (user panel 3, PV6). Keys and tokens are
  // never written to browser storage: those are typed again.
  useEditorLeaveSave(
    connectionId ? "" : `connectionDetailId:${connectionDetailId}`,
    dirty,
    handleSave,
    updateConnection.isPending || saveConnectionDefaults.isPending,
    {
      ready: Boolean(conn) && !isLoading,
      name: localName || (conn?.name as string | undefined),
      get: () => ({
        localName,
        localProvider,
        localBaseUrl,
        localShowUsageWidget,
        localShowUsageFiveHour,
        localShowUsageWeekly,
        localModel,
        localMaxContext,
        localMaxContextSource,
        localMaxParallelJobs,
        localMaxRequestsPerMinute,
        localEnableCaching,
        localAnthropicExtendedCacheTtl,
        localCachingAtDepth,
        localDefaultForAgents,
        localEmbeddingModel,
        localEmbeddingBaseUrl,
        localModelBaseUrl,
        localEmbeddingConnectionId,
        localPromptPresetId,
        localOpenrouterProvider,
        localImageGenerationSource,
        localComfyuiWorkflow,
        localImageService,
        localImageEndpointId,
        localImagePromptInstructions,
        localImageGenerationQuality,
        localVideoGenerationSource,
        localVideoService,
        localVideoPromptInstructions,
        localDecisionSource,
        localCredentialsFrom,
        localMaxStateTokens,
        localDecisionTimeoutMs,
        localAudioSource,
        localAudioGenerationSource,
        localAudioGenerationCallbackUrl,
        localAudioSoundEffectsModel,
        localAudioVoice,
        localAudioTimeoutMs,
        localAudioSoundEffects,
        localAudioMusic,
        localAudioMusicEndpoint,
        localAudioSoundEffectsEndpoint,
        localAudioGenerationFormat,
        localMaxTokensOverride,
        localImageInput,
        localImageTransparency,
        localClaudeFastMode,
        localTreatAsLocalEndpoint,
        localDefaultParametersEnabled,
        localImageCaptioningEnabled,
        localImageCaptioningConnectionId,
        localImageDefaults,
        localVideoDefaults,
      }),
      restore: (value) => {
        if (!value || typeof value !== "object") return;
        const kept = value as Record<string, unknown>;
        if ("localName" in kept) setLocalName(kept.localName as typeof localName);
        if ("localProvider" in kept) setLocalProvider(kept.localProvider as typeof localProvider);
        if ("localBaseUrl" in kept) setLocalBaseUrl(kept.localBaseUrl as typeof localBaseUrl);
        if ("localShowUsageWidget" in kept)
          setLocalShowUsageWidget(kept.localShowUsageWidget as typeof localShowUsageWidget);
        if ("localShowUsageFiveHour" in kept)
          setLocalShowUsageFiveHour(kept.localShowUsageFiveHour as typeof localShowUsageFiveHour);
        if ("localShowUsageWeekly" in kept)
          setLocalShowUsageWeekly(kept.localShowUsageWeekly as typeof localShowUsageWeekly);
        if ("localModel" in kept) setLocalModel(kept.localModel as typeof localModel);
        if ("localMaxContext" in kept) setLocalMaxContext(kept.localMaxContext as typeof localMaxContext);
        if ("localMaxContextSource" in kept)
          setLocalMaxContextSource(kept.localMaxContextSource as typeof localMaxContextSource);
        if ("localMaxParallelJobs" in kept)
          setLocalMaxParallelJobs(kept.localMaxParallelJobs as typeof localMaxParallelJobs);
        if ("localMaxRequestsPerMinute" in kept)
          setLocalMaxRequestsPerMinute(kept.localMaxRequestsPerMinute as typeof localMaxRequestsPerMinute);
        if ("localEnableCaching" in kept) setLocalEnableCaching(kept.localEnableCaching as typeof localEnableCaching);
        if ("localAnthropicExtendedCacheTtl" in kept)
          setLocalAnthropicExtendedCacheTtl(
            kept.localAnthropicExtendedCacheTtl as typeof localAnthropicExtendedCacheTtl,
          );
        if ("localCachingAtDepth" in kept)
          setLocalCachingAtDepth(kept.localCachingAtDepth as typeof localCachingAtDepth);
        if ("localDefaultForAgents" in kept)
          setLocalDefaultForAgents(kept.localDefaultForAgents as typeof localDefaultForAgents);
        if ("localEmbeddingModel" in kept)
          setLocalEmbeddingModel(kept.localEmbeddingModel as typeof localEmbeddingModel);
        if ("localEmbeddingBaseUrl" in kept)
          setLocalEmbeddingBaseUrl(kept.localEmbeddingBaseUrl as typeof localEmbeddingBaseUrl);
        if ("localModelBaseUrl" in kept) {
          setLocalModelBaseUrl(kept.localModelBaseUrl as typeof localModelBaseUrl);
          if ((kept.localModelBaseUrl as string)?.trim()) setOwnAddressOpen(true);
        }
        if ("localEmbeddingConnectionId" in kept)
          setLocalEmbeddingConnectionId(kept.localEmbeddingConnectionId as typeof localEmbeddingConnectionId);
        if ("localPromptPresetId" in kept)
          setLocalPromptPresetId(kept.localPromptPresetId as typeof localPromptPresetId);
        if ("localOpenrouterProvider" in kept)
          setLocalOpenrouterProvider(kept.localOpenrouterProvider as typeof localOpenrouterProvider);
        if ("localImageGenerationSource" in kept)
          setLocalImageGenerationSource(kept.localImageGenerationSource as typeof localImageGenerationSource);
        if ("localComfyuiWorkflow" in kept)
          setLocalComfyuiWorkflow(kept.localComfyuiWorkflow as typeof localComfyuiWorkflow);
        if ("localImageService" in kept) setLocalImageService(kept.localImageService as typeof localImageService);
        if ("localImageEndpointId" in kept)
          setLocalImageEndpointId(kept.localImageEndpointId as typeof localImageEndpointId);
        if ("localImagePromptInstructions" in kept)
          setLocalImagePromptInstructions(kept.localImagePromptInstructions as typeof localImagePromptInstructions);
        if ("localImageGenerationQuality" in kept)
          setLocalImageGenerationQuality(kept.localImageGenerationQuality as typeof localImageGenerationQuality);
        if ("localVideoGenerationSource" in kept)
          setLocalVideoGenerationSource(kept.localVideoGenerationSource as typeof localVideoGenerationSource);
        if ("localVideoService" in kept) setLocalVideoService(kept.localVideoService as typeof localVideoService);
        if ("localVideoPromptInstructions" in kept)
          setLocalVideoPromptInstructions(kept.localVideoPromptInstructions as typeof localVideoPromptInstructions);
        if ("localDecisionSource" in kept)
          setLocalDecisionSource(kept.localDecisionSource as typeof localDecisionSource);
        if ("localCredentialsFrom" in kept)
          setLocalCredentialsFrom(kept.localCredentialsFrom as typeof localCredentialsFrom);
        if ("localMaxStateTokens" in kept)
          setLocalMaxStateTokens(kept.localMaxStateTokens as typeof localMaxStateTokens);
        if ("localDecisionTimeoutMs" in kept)
          setLocalDecisionTimeoutMs(kept.localDecisionTimeoutMs as typeof localDecisionTimeoutMs);
        if ("localAudioSource" in kept) setLocalAudioSource(kept.localAudioSource as typeof localAudioSource);
        if ("localAudioGenerationSource" in kept)
          setLocalAudioGenerationSource(kept.localAudioGenerationSource as typeof localAudioGenerationSource);
        if ("localAudioGenerationCallbackUrl" in kept)
          setLocalAudioGenerationCallbackUrl(
            kept.localAudioGenerationCallbackUrl as typeof localAudioGenerationCallbackUrl,
          );
        if ("localAudioSoundEffectsModel" in kept)
          setLocalAudioSoundEffectsModel(kept.localAudioSoundEffectsModel as typeof localAudioSoundEffectsModel);
        if ("localAudioVoice" in kept) setLocalAudioVoice(kept.localAudioVoice as typeof localAudioVoice);
        if ("localAudioTimeoutMs" in kept)
          setLocalAudioTimeoutMs(kept.localAudioTimeoutMs as typeof localAudioTimeoutMs);
        if ("localAudioSoundEffects" in kept)
          setLocalAudioSoundEffects(kept.localAudioSoundEffects as typeof localAudioSoundEffects);
        if ("localAudioMusic" in kept) setLocalAudioMusic(kept.localAudioMusic as typeof localAudioMusic);
        if ("localAudioMusicEndpoint" in kept)
          setLocalAudioMusicEndpoint(kept.localAudioMusicEndpoint as typeof localAudioMusicEndpoint);
        if ("localAudioSoundEffectsEndpoint" in kept)
          setLocalAudioSoundEffectsEndpoint(
            kept.localAudioSoundEffectsEndpoint as typeof localAudioSoundEffectsEndpoint,
          );
        if ("localAudioGenerationFormat" in kept)
          setLocalAudioGenerationFormat(kept.localAudioGenerationFormat as typeof localAudioGenerationFormat);
        if ("localMaxTokensOverride" in kept)
          setLocalMaxTokensOverride(kept.localMaxTokensOverride as typeof localMaxTokensOverride);
        if ("localImageInput" in kept) setLocalImageInput(kept.localImageInput as typeof localImageInput);
        if ("localImageTransparency" in kept)
          setLocalImageTransparency(kept.localImageTransparency as typeof localImageTransparency);
        if ("localClaudeFastMode" in kept)
          setLocalClaudeFastMode(kept.localClaudeFastMode as typeof localClaudeFastMode);
        if ("localTreatAsLocalEndpoint" in kept)
          setLocalTreatAsLocalEndpoint(kept.localTreatAsLocalEndpoint as typeof localTreatAsLocalEndpoint);
        if ("localDefaultParametersEnabled" in kept)
          setLocalDefaultParametersEnabled(kept.localDefaultParametersEnabled as typeof localDefaultParametersEnabled);
        if ("localImageCaptioningEnabled" in kept)
          setLocalImageCaptioningEnabled(kept.localImageCaptioningEnabled as typeof localImageCaptioningEnabled);
        if ("localImageCaptioningConnectionId" in kept)
          setLocalImageCaptioningConnectionId(
            kept.localImageCaptioningConnectionId as typeof localImageCaptioningConnectionId,
          );
        if ("localImageDefaults" in kept) setLocalImageDefaults(kept.localImageDefaults as typeof localImageDefaults);
        if ("localVideoDefaults" in kept) setLocalVideoDefaults(kept.localVideoDefaults as typeof localVideoDefaults);
        setDirty(true);
      },
    },
  );

  const handleDelete = useCallback(async () => {
    if (!connectionDetailId) return;
    if (
      !(await confirmModelDelete(
        connectionDetailId,
        String(conn?.name || localizeUi("ui.connections.connectioneditor.connection")),
        localizeUi,
      ))
    ) {
      return;
    }
    deleteConnection.mutate(connectionDetailId, { onSuccess: () => closeConnectionDetail() });
  }, [closeConnectionDetail, conn?.name, connectionDetailId, deleteConnection, localizeUi]);

  const handleExportConnection = useCallback(async () => {
    if (!conn) return;
    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.connections.connectioneditor.exportConnectionData"),
      message: localizeUi("connections.export.warning"),
      confirmLabel: localizeUi("ui.characters.spritestab.export"),
      cancelLabel: localizeUi("common.close"),
    });
    if (!confirmed) return;

    const currentConnection = conn as Record<string, unknown>;
    const isImageProvider = localProvider === "image_generation";
    const isVideoProvider = localProvider === "video_generation";
    const isAudioProvider = localProvider === "audio";
    const isGenerativeAudioProvider = localProvider === "audio_generation";
    const isMediaProvider =
      isImageProvider ||
      isVideoProvider ||
      isAudioProvider ||
      isGenerativeAudioProvider ||
      localProvider === "decision";
    const isLocalAuthProvider = isLocalAuthConnectionProvider(localProvider);
    const defaultParameters = isImageProvider
      ? buildImageDefaultParameters(
          currentConnection.defaultParameters,
          selectedImageDefaultsService && localImageDefaultsRef.current
            ? sanitizeImageGenerationProfile(localImageDefaultsRef.current, selectedImageDefaultsService)
            : null,
          localDefaultParameters.customParameters,
        )
      : isVideoProvider
        ? buildVideoDefaultParameters(
            currentConnection.defaultParameters,
            localVideoDefaults
              ? sanitizeVideoGenerationProfile({ ...localVideoDefaults, service: selectedVideoDefaultsService })
              : null,
          )
        : isAudioProvider || isGenerativeAudioProvider
          ? null
          : localProvider === "decision"
            ? decisionDefaultsToSave(localDefaultParameters.customHeaders)
            : languageDefaultsToSave(
                localDefaultParametersEnabled,
                localDefaultParameters,
                localImageCaptioningEnabled,
                localImageCaptioningConnectionId,
              );
    const imageService = isImageProvider ? localImageGenerationSource || localImageService || null : null;
    const videoProvider = isVideoProvider ? selectedVideoProvider || null : null;
    const videoService = isVideoProvider
      ? videoProvider === "swarmui"
        ? "swarmui"
        : selectedVideoDefaultsService
      : null;
    const canTreatAsLocalEndpoint = canProviderTreatAsLocalEndpoint(localProvider);
    const supportsDirectEmbeddings = providerSupportsDirectEmbeddingConfig(localProvider);
    const existingEmbeddingModel = (conn as { embeddingModel?: string | null } | undefined)?.embeddingModel ?? "";
    const existingEmbeddingBaseUrl = (conn as { embeddingBaseUrl?: string | null } | undefined)?.embeddingBaseUrl ?? "";
    const exportRow: ConnectionTransferRow = {
      ...currentConnection,
      name: localName,
      provider: localProvider,
      baseUrl: isLocalAuthProvider ? "" : localBaseUrl,
      model: normalizeGrokCliEditorModel(localProvider, localModel),
      maxContext: localMaxContext,
      maxContextSource: localMaxContextSource,
      maxTokensOverride: localMaxTokensOverride ?? null,
      maxParallelJobs: localMaxParallelJobs,
      maxRequestsPerMinute: localMaxRequestsPerMinute,
      treatAsLocalEndpoint: canTreatAsLocalEndpoint ? localTreatAsLocalEndpoint : false,
      promptPresetId: !isMediaProvider ? localPromptPresetId || null : null,
      defaultParameters,
      enableCaching: localEnableCaching,
      anthropicExtendedCacheTtl:
        ((localProvider === "anthropic" || localProvider === "openrouter") && localEnableCaching) ||
        localProvider === "claude_subscription"
          ? localAnthropicExtendedCacheTtl
          : false,
      cachingAtDepth: localCachingAtDepth,
      defaultForAgents: localDefaultForAgents,
      // The Decision fields as edited, so exporting before saving writes what is on screen.
      decisionSource: localProvider === "decision" ? localDecisionSource : null,
      maxStateTokens: localProvider === "decision" ? localMaxStateTokens : null,
      decisionTimeoutMs:
        localProvider === "decision" && localDecisionTimeoutMs !== defaultDecisionTimeoutMs(localDecisionSource)
          ? localDecisionTimeoutMs
          : null,
      embeddingModel: supportsDirectEmbeddings ? localEmbeddingModel : existingEmbeddingModel,
      embeddingBaseUrl: supportsDirectEmbeddings ? embeddingBaseUrlValidation.value : existingEmbeddingBaseUrl,
      embeddingConnectionId: localEmbeddingConnectionId || null,
      openrouterProvider: localOpenrouterProvider || null,
      imageGenerationSource: imageService,
      imageService,
      videoGenerationSource: videoProvider,
      videoService,
      audioSource: isAudioProvider ? localAudioSource || null : null,
      audioGenerationSource: isGenerativeAudioProvider ? localAudioGenerationSource : null,
      audioGenerationCallbackUrl:
        isGenerativeAudioProvider && localAudioGenerationSource === "sunoapi"
          ? localAudioGenerationCallbackUrl.trim() || null
          : null,
      audioSoundEffectsModel: isGenerativeAudioProvider ? localAudioSoundEffectsModel.trim() || null : null,
      audioVoice: isAudioProvider ? localAudioVoice || null : null,
      audioTimeoutMs:
        isAudioProvider && localAudioTimeoutMs !== TTS_REQUEST_TIMEOUT_MS.default ? localAudioTimeoutMs : null,
      audioSoundEffects:
        isGenerativeAudioProvider || (isAudioProvider && ["elevenlabs", "openai"].includes(localAudioSource))
          ? localAudioSoundEffects
          : false,
      audioMusic:
        isGenerativeAudioProvider || (isAudioProvider && ["elevenlabs", "openai"].includes(localAudioSource))
          ? localAudioMusic
          : false,
      audioMusicEndpoint:
        (isGenerativeAudioProvider && localAudioGenerationSource === "custom") ||
        (isAudioProvider && localAudioSource === "openai")
          ? localAudioMusicEndpoint.trim() || null
          : null,
      audioSoundEffectsEndpoint:
        (isGenerativeAudioProvider && localAudioGenerationSource === "custom") ||
        (isAudioProvider && localAudioSource === "openai")
          ? localAudioSoundEffectsEndpoint.trim() || null
          : null,
      audioGenerationFormat:
        (isGenerativeAudioProvider && localAudioGenerationSource === "custom") ||
        (isAudioProvider && localAudioSource === "openai")
          ? localAudioGenerationFormat
          : "binary",
      imageEndpointId:
        isImageProvider && selectedImageService === "runpod_comfyui" ? localImageEndpointId || null : null,
      imagePromptInstructions: isImageProvider ? normalizeImagePromptInstructions(localImagePromptInstructions) : null,
      imageReferenceConnectionId: isImageProvider ? localImageReferenceConnectionId || null : null,
      videoPromptInstructions: isVideoProvider ? normalizeVideoPromptInstructions(localVideoPromptInstructions) : null,
      imageGenerationQuality: isImageProvider ? effectiveImageGenerationQuality : "auto",
      imageTransparency: isImageProvider ? localImageTransparency || null : null,
      comfyuiWorkflow:
        isImageProvider || (isVideoProvider && (videoProvider === "comfyui" || videoProvider === "swarmui"))
          ? localComfyuiWorkflow || null
          : null,
      claudeFastMode: localClaudeFastMode,
    };

    void downloadJsonFile(
      createConnectionExportEnvelope([exportRow]),
      `${sanitizeExportFilenamePart(localName || String(currentConnection.name ?? ""), "connection")}.connection.json`,
    ).then((saveStatus) => {
      if (saveStatus === "saved")
        toast.success(
          localizeUi("ui.connections.connectioneditor.exportedValue1", {
            value1: localName || localizeUi("ui.connections.connectioneditor.connection"),
          }),
        );
    });
  }, [
    conn,
    localProvider,
    localDecisionSource,
    localMaxStateTokens,
    localDecisionTimeoutMs,
    localName,
    localBaseUrl,
    localModel,
    localMaxContext,
    localMaxContextSource,
    localMaxTokensOverride,
    localMaxParallelJobs,
    localMaxRequestsPerMinute,
    localTreatAsLocalEndpoint,
    localPromptPresetId,
    localDefaultParametersEnabled,
    localDefaultParameters,
    localImageCaptioningEnabled,
    localImageCaptioningConnectionId,
    localEnableCaching,
    localAnthropicExtendedCacheTtl,
    localCachingAtDepth,
    localDefaultForAgents,
    localEmbeddingModel,
    embeddingBaseUrlValidation.value,
    localEmbeddingConnectionId,
    localOpenrouterProvider,
    localImageGenerationSource,
    localImageService,
    selectedVideoProvider,
    selectedImageService,
    localImageEndpointId,
    localImagePromptInstructions,
    localImageReferenceConnectionId,
    localVideoPromptInstructions,
    effectiveImageGenerationQuality,
    localImageTransparency,
    localComfyuiWorkflow,
    localClaudeFastMode,
    selectedImageDefaultsService,
    selectedVideoDefaultsService,
    localVideoDefaults,
    localizeUi,
    localAudioSource,
    localAudioGenerationSource,
    localAudioGenerationCallbackUrl,
    localAudioSoundEffectsModel,
    localAudioVoice,
    localAudioTimeoutMs,
    localAudioSoundEffects,
    localAudioMusic,
    localAudioMusicEndpoint,
    localAudioSoundEffectsEndpoint,
    localAudioGenerationFormat,
  ]);

  const handleTestConnection = useCallback(async () => {
    if (!connectionDetailId) return;
    const requestScope = testScopeRef.current;
    // Save first if dirty, and wait for it to complete
    if (dirty) {
      try {
        await handleSave();
      } catch {
        return;
      }
    }
    if (testScopeRef.current !== requestScope) return;
    setTestResult(null);
    testConnection.mutate(connectionDetailId, {
      onSuccess: (data) => {
        if (testScopeRef.current !== requestScope) return;
        if (localProvider === "decision") {
          const decision = decisionConnectionTestMessage(t, data);
          setTestResult({ ...data, success: decision.ok, message: decision.message });
          return;
        }
        setTestResult({
          ...data,
          message:
            selectedImageService === "fal" && data.success
              ? t("connections.mediaSources.fal.configured")
              : data.message,
        });
      },
      onError: (err) => {
        if (testScopeRef.current !== requestScope) return;
        setTestResult({
          success: false,
          message: err instanceof Error ? err.message : t("ui.connections.connectioneditor.testFailed"),
          latencyMs: 0,
        });
      },
    });
  }, [connectionDetailId, dirty, handleSave, testConnection, selectedImageService, localProvider, t]);

  const handleTestEmbedding = useCallback(async () => {
    if (!connectionDetailId) return;
    const requestScope = testScopeRef.current;
    if (dirty) {
      try {
        await handleSave();
      } catch {
        return;
      }
    }
    if (testScopeRef.current !== requestScope) return;
    setEmbeddingTestResult(null);
    testEmbedding.mutate(connectionDetailId, {
      onSuccess: (data) => {
        if (testScopeRef.current !== requestScope) return;
        setEmbeddingTestResult(data);
      },
      onError: (err) => {
        if (testScopeRef.current !== requestScope) return;
        setEmbeddingTestResult({
          success: false,
          message: err instanceof Error ? err.message : t("ui.connections.connectioneditor.testFailed"),
          latencyMs: 0,
        });
      },
    });
  }, [connectionDetailId, dirty, handleSave, testEmbedding, t]);

  const handleTestMessage = useCallback(async () => {
    if (!connectionDetailId) return;
    const requestScope = testScopeRef.current;
    if (dirty) {
      try {
        await handleSave();
      } catch {
        return;
      }
    }
    if (testScopeRef.current !== requestScope) return;
    setMsgResult(null);
    const controller = new AbortController();
    testMessageControllerRef.current?.abort();
    testMessageControllerRef.current = controller;
    setTestMessageStartedAt(Date.now());
    const settle = () => {
      if (testMessageControllerRef.current !== controller) return;
      testMessageControllerRef.current = null;
      setTestMessageStartedAt(null);
    };
    testMessage.mutate(
      { id: connectionDetailId, signal: controller.signal },
      {
        onSuccess: (data) => {
          settle();
          if (testScopeRef.current !== requestScope) return;
          // A test that ran out of time reads as the timeout cause, with the server's words under Details.
          setMsgResult(data);
        },
        onError: (err) => {
          settle();
          // Cancel is the user's own choice: nothing failed, so nothing is shown.
          if (controller.signal.aborted || testScopeRef.current !== requestScope) return;
          setMsgResult({
            success: false,
            response: "",
            latencyMs: 0,
            error: err instanceof Error ? err.message : t("ui.connections.connectioneditor.testFailed"),
          });
        },
      },
    );
  }, [connectionDetailId, dirty, handleSave, testMessage, t]);
  const cancelTestMessage = useCallback(() => {
    testMessageControllerRef.current?.abort();
    testMessageControllerRef.current = null;
    setTestMessageStartedAt(null);
  }, []);

  const handleDiagnoseClaudeSubscription = useCallback(async () => {
    if (!connectionDetailId) return;
    const requestScope = testScopeRef.current;
    if (dirty) {
      try {
        await handleSave();
      } catch {
        return;
      }
    }
    if (testScopeRef.current !== requestScope) return;
    setClaudeDiagResult(null);
    diagnoseClaudeSubscription.mutate(connectionDetailId, {
      onSuccess: (data) => {
        if (testScopeRef.current !== requestScope) return;
        setClaudeDiagResult(data);
      },
      onError: (err) => {
        if (testScopeRef.current !== requestScope) return;
        setClaudeDiagResult({
          success: false,
          requestedModel: localModel,
          modelsBilled: [],
          modelUsageDetail: [],
          billedDifferent: false,
          fastModeState: null,
          response: "",
          errors: [err instanceof Error ? err.message : t("ui.connections.connectioneditor.testFailed")],
          latencyMs: 0,
        });
      },
    });
  }, [connectionDetailId, dirty, handleSave, diagnoseClaudeSubscription, localModel, t]);

  const handleTestImage = useCallback(async () => {
    if (!connectionDetailId) return;
    const requestScope = testScopeRef.current;
    if (dirty) {
      try {
        await handleSave();
      } catch {
        return;
      }
    }
    if (testScopeRef.current !== requestScope) return;
    setImgTestResult(null);
    testImageGeneration.mutate(connectionDetailId, {
      onSuccess: (data) => {
        if (testScopeRef.current !== requestScope) return;
        setImgTestResult(
          data as {
            success: boolean;
            base64: string | null;
            mimeType: string | null;
            latencyMs: number;
            prompt: string;
            error?: string;
          },
        );
      },
      onError: (err) => {
        if (testScopeRef.current !== requestScope) return;
        setImgTestResult({
          success: false,
          base64: null,
          mimeType: null,
          latencyMs: 0,
          prompt: "",
          error: err instanceof Error ? err.message : t("ui.connections.connectioneditor.testFailed"),
        });
      },
    });
  }, [connectionDetailId, dirty, handleSave, testImageGeneration, t]);

  const handleTestVideo = useCallback(async () => {
    if (!connectionDetailId) return;
    const requestScope = testScopeRef.current;
    if (dirty) {
      try {
        await handleSave();
      } catch {
        return;
      }
    }
    if (testScopeRef.current !== requestScope) return;
    setVidTestResult(null);
    testVideoGeneration.mutate(connectionDetailId, {
      onSuccess: (data) => {
        if (testScopeRef.current !== requestScope) return;
        setVidTestResult(
          data as {
            success: boolean;
            base64: string | null;
            mimeType: string | null;
            latencyMs: number;
            prompt: string;
            error?: string;
          },
        );
      },
      onError: (err) => {
        if (testScopeRef.current !== requestScope) return;
        setVidTestResult({
          success: false,
          base64: null,
          mimeType: null,
          latencyMs: 0,
          prompt: "",
          error: err instanceof Error ? err.message : t("ui.connections.connectioneditor.testFailed"),
        });
      },
    });
  }, [connectionDetailId, dirty, handleSave, testVideoGeneration, t]);

  const handleTestMusic = useCallback(async () => {
    if (!connectionDetailId || !localAudioMusic || audioTestControllerRef.current) return;
    const controller = new AbortController();
    audioTestControllerRef.current = controller;
    const scope = testScopeRef.current;
    setAudioTestPending(true);
    setAudioTestUrl(null);
    setAudioTestError(null);
    try {
      if (dirty) await handleSave();
      if (controller.signal.aborted || testScopeRef.current !== scope) return;
      const result = await api.post<{ path: string }>(
        "/audio/generate",
        {
          kind: "music",
          prompt: "A short calm instrumental with gentle piano and warm strings, no vocals.",
          audioConnectionId: connectionDetailId,
          context: {
            scope: "connection-test",
            key: "sample",
            lengthMs: 10_000,
          },
        },
        { signal: controller.signal },
      );
      if (controller.signal.aborted || testScopeRef.current !== scope) return;
      if (
        typeof result.path !== "string" ||
        !/^music\/contexts\/connection-test\/[a-z0-9-]+\/[a-z0-9-]+\.mp3$/.test(result.path)
      )
        throw new Error(t("connections.audioGeneration.testMusicInvalidAudio"));
      setAudioTestUrl(gameAssetFileUrl(result.path));
    } catch (error) {
      if (controller.signal.aborted || testScopeRef.current !== scope) return;
      const payload = error instanceof ApiError ? (error.payload as Record<string, unknown> | undefined) : undefined;
      const status = payload?.providerStatus;
      const failureMessage =
        payload?.failureCode === "invalid_audio"
          ? t("connections.audioGeneration.testMusicInvalidAudio")
          : payload?.failureCode === "invalid_callback"
            ? t("connections.audioGeneration.testMusicCallbackError")
            : payload?.failureCode === "invalid_input"
              ? t("connections.audioGeneration.testMusicInputError")
              : payload?.failureCode === "task_failed"
                ? t("connections.audioGeneration.testMusicTaskError")
                : undefined;
      const message =
        failureMessage ??
        (typeof status === "number" && Number.isInteger(status) && status >= 100 && status <= 599
          ? typeof payload?.reason === "string" && payload.reason
            ? t("connections.audioGeneration.testMusicProviderError", { status, reason: payload.reason.slice(0, 300) })
            : payload?.providerCode === "invalid_api_key" || payload?.providerCode === "unauthorized"
              ? t("connections.audioGeneration.testMusicAuthError")
              : t("connections.audioGeneration.testMusicHttpError", { status })
          : error instanceof Error
            ? error.message.slice(0, 300)
            : t("connections.audioGeneration.testMusicFailed"));
      setAudioTestError(message);
    } finally {
      if (audioTestControllerRef.current === controller) {
        audioTestControllerRef.current = null;
        setAudioTestPending(false);
      }
    }
  }, [connectionDetailId, localAudioMusic, dirty, handleSave, t]);

  const selectModel = useCallback(
    // The picker already ran connectionFieldsForModelPick on the row.
    (fields: { model?: string; maxContext?: number; maxTokensOverride?: number }) => {
      const model = fields.model ?? "";
      setLocalModel(model);
      if (localProvider === "video_generation") {
        const provider = videoSourceToProviderOption(
          localVideoGenerationSource || localVideoService || inferVideoSource(model, localBaseUrl),
        );
        setLocalVideoGenerationSource(provider);
        setLocalVideoService(videoProviderServiceForModel(provider, model, localBaseUrl));
      }
      if (fields.maxContext) {
        setLocalMaxContext(fields.maxContext);
        setLocalMaxContextSource("catalog");
      }
      if (fields.maxTokensOverride) setLocalMaxTokensOverride(fields.maxTokensOverride);
      testScopeRef.current++;
      clearAudioTest();
      setDirty(true);
    },
    [localBaseUrl, localProvider, localVideoGenerationSource, localVideoService, clearAudioTest],
  );

  const markDirty = useCallback(() => {
    // A manual configuration edit invalidates in-flight tests; save hydration does not.
    testScopeRef.current++;
    clearAudioTest();
    // An embedding result describes the key, address and model it ran with, so any edit drops it.
    setEmbeddingTestResult(null);
    setDirty(true);
  }, [clearAudioTest]);

  const handleJumpToJsonError = useCallback(() => {
    const ta = comfyWorkflowTextareaRef.current;
    if (!ta || !comfyWorkflowValidation || !comfyWorkflowValidation.parseError) return;
    const pos = comfyWorkflowValidation.charPos ?? 0;
    ta.focus();
    ta.setSelectionRange(pos, pos);
  }, [comfyWorkflowValidation]);

  const providerDef = PROVIDERS[localProvider];
  const isImageGenerationProvider = localProvider === "image_generation";
  const isVideoGenerationProvider = localProvider === "video_generation";
  const isAudioProvider = localProvider === "audio";
  const isGenerativeAudioProvider = localProvider === "audio_generation";
  const isDecisionProvider = localProvider === "decision";
  const isMediaGenerationProvider =
    isImageGenerationProvider ||
    isVideoGenerationProvider ||
    isAudioProvider ||
    isGenerativeAudioProvider ||
    isDecisionProvider;
  const isClaudeSubscriptionProvider = localProvider === "claude_subscription";
  const isOpenAIChatGPTProvider = localProvider === "openai_chatgpt";
  const isGrokSubscriptionProvider = localProvider === "grok_subscription";
  const isNanoGptProvider = localProvider === "nanogpt";
  // A Model of a Connection gets key, token, usage and local flag from it. Image/video/audio/decision Models
  // keep their own endpoint, so only that field stays here.
  const accountLinked = !!accountId;
  // Every saved chat Model has a star; media Models have none.
  // The Default model (no model id) has no star; Delete removes it.
  const canUnstar = accountLinked && isChatProvider(localProvider) && !!localModel.trim();
  // The server keeps a Model's own address only when its kind differs from the account's (an image
  // Model on a chat account) or for a TypeSafe Decision (#7084); otherwise it drops an edit made here.
  const hasOwnEndpoint =
    accountLinked &&
    (localProvider !== linkedAccount?.provider ||
      (localProvider === "decision" && localDecisionSource === "typesafe")) &&
    ["image_generation", "video_generation", "audio", "audio_generation", "decision"].includes(localProvider);
  const isLocalAuthProvider = isLocalAuthConnectionProvider(localProvider);
  const maxContextOrigin = connectionMaxContextOrigin(localMaxContext, localMaxContextSource);
  const supportsDirectEmbeddingConfig = providerSupportsDirectEmbeddingConfig(localProvider);
  // The server embeds with the Embedding Connection's own model when it has one, else with the one typed here.
  const builtinEmbeddingOption = useBuiltinEmbeddingOption(localEmbeddingConnectionId);
  // In the desktop app the Claude Code notice offers a Sign in button, so the steps below point at it.
  const claudeSignInOffered = !!useClaudeCodeStatus(isClaudeSubscriptionProvider).data?.signIn;
  // A key of the connection's own bills the API, so the connection needs no login.
  const connectionHasKey = accountLinked ? !!linkedAccount?.hasApiKey : !!conn?.apiKeyEncrypted;
  const canTestEmbedding =
    !!localEmbeddingModel.trim() ||
    localEmbeddingConnectionId === LOCAL_SIDECAR_CONNECTION_ID ||
    localEmbeddingConnectionId === BUILTIN_EMBEDDING_CONNECTION_ID ||
    !!((allConnections ?? []) as Array<{ id: string; embeddingModel?: string | null }>)
      .find((row) => row.id === localEmbeddingConnectionId)
      ?.embeddingModel?.trim();
  // The server says whether an image connection sends reference pictures to its model; the picked one may not.
  const imageReferenceRow = (
    (allConnections ?? []) as Array<{ id: string; name: string; takesReferencePicturesItself?: boolean }>
  ).find((row) => row.id === localImageReferenceConnectionId);
  // The usage switch, the plan window switches and the meter, shared by the
  // NanoGPT, Claude (Subscription) and OpenAI (ChatGPT) blocks below.
  const showsPlanUsageWindows = hasPlanUsageWindows(localProvider);
  const usageWidgetControls = (
    <>
      <div className="rounded-xl border border-[var(--border)] px-3 py-2.5">
        <label className="flex cursor-pointer items-start gap-2.5">
          <Checkbox
            checked={localShowUsageWidget}
            onChange={(e) => {
              setLocalShowUsageWidget(e.target.checked);
              markDirty();
            }}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--primary)]"
          />
          <span className="min-w-0">
            <span className="block text-sm font-medium">
              {localizeUi("ui.connections.connectioneditor.showSubscriptionUsage")}
            </span>
          </span>
        </label>
        {showsPlanUsageWindows && localShowUsageWidget && (
          <div className="mt-2 ml-[1.625rem] flex flex-wrap gap-x-5 gap-y-1.5">
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <Checkbox
                checked={localShowUsageFiveHour}
                onChange={(e) => {
                  setLocalShowUsageFiveHour(e.target.checked);
                  markDirty();
                }}
                className="h-3.5 w-3.5 shrink-0 accent-[var(--primary)]"
              />
              {localizeUi("ui.connections.connectioneditor.planFiveHourWindow")}
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <Checkbox
                checked={localShowUsageWeekly}
                onChange={(e) => {
                  setLocalShowUsageWeekly(e.target.checked);
                  markDirty();
                }}
                className="h-3.5 w-3.5 shrink-0 accent-[var(--primary)]"
              />
              {localizeUi("ui.connections.connectioneditor.planWeeklyWindow")}
            </label>
          </div>
        )}
      </div>

      {localShowUsageWidget && connectionDetailId && !dirty && (
        <SubscriptionUsageWidget connectionId={connectionDetailId} />
      )}
      {localShowUsageWidget && dirty && (
        <p className="text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.connections.connectioneditor.saveToLoadSubscriptionUsage")}
        </p>
      )}
    </>
  );
  const canTreatAsLocalEndpoint = canProviderTreatAsLocalEndpoint(localProvider);
  const hasMoreFields = (canTreatAsLocalEndpoint && !accountLinked) || localProvider === "openrouter";
  // The Default model sends no model id; its server answers with the model it has loaded.
  const usesLoadedModel = !!linkedAccount?.loadedModel && isChatProvider(localProvider) && !localModel.trim();
  const canSendTestMessage = isGrokSubscriptionProvider || usesLoadedModel || Boolean(localModel.trim());

  if (!connectionDetailId) return null;

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="shimmer h-8 w-48 rounded-xl" />
          <div className="shimmer h-4 w-32 rounded-xl" />
        </div>
      </div>
    );
  }

  if (!conn) {
    return (
      <div className="mari-editor-shell flex flex-1 items-center justify-center">
        <p className="mari-editor-empty px-4 py-3 text-sm">
          {localizeUi("ui.connections.connectioneditor.connectionNotFound")}
        </p>
      </div>
    );
  }

  // Test Section (last in the Model tab; last on the page for media Models)
  const musicTestSection = (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
      <h3 className="text-sm font-semibold">{localizeUi("ui.connections.connectioneditor.connectionTests")}</h3>
      <button
        type="button"
        onClick={handleTestMusic}
        disabled={audioTestPending || !connectionDetailId || !localAudioMusic}
        className="flex items-center gap-1.5 rounded-xl bg-[var(--marinara-app-accent-static)]/10 px-4 py-2.5 text-xs font-medium text-[var(--marinara-app-accent-static)] ring-1 ring-[var(--marinara-app-accent-static)]/20 transition-all hover:bg-[var(--marinara-app-accent-static)]/20 active:scale-[0.98] disabled:opacity-50"
      >
        {audioTestPending ? <Spinner size="sm" /> : <Music size="0.8125rem" />}
        {t(
          audioTestPending
            ? "connections.audioGeneration.testMusicGenerating"
            : "connections.audioGeneration.testMusic",
        )}
      </button>
      {!localAudioMusic && (
        <p className="text-xs text-[var(--muted-foreground)]">{t("connections.audioGeneration.testMusicEnable")}</p>
      )}
      {audioTestError && (
        <p role="alert" className="break-words text-xs text-[var(--marinara-app-accent-static)]">
          {audioTestError}
        </p>
      )}
      {audioTestUrl && (
        <audio
          controls
          preload="metadata"
          src={audioTestUrl}
          aria-label={t("connections.audioGeneration.testMusicPlayer")}
          className="w-full"
          onError={() => setAudioTestError(t("connections.audioGeneration.testMusicInvalidAudio"))}
        />
      )}
    </section>
  );
  const standardTestSection = (
    <div className="space-y-3 border-t border-[var(--border)] pt-4">
      <h3 className="text-sm font-semibold">{localizeUi("ui.connections.connectioneditor.connectionTests")}</h3>
      {isClaudeSubscriptionProvider && (
        <ClaudeCodeNotice
          active={testConnection.isPending || testMessageStartedAt !== null || diagnoseClaudeSubscription.isPending}
          connectionHasKey={connectionHasKey}
        />
      )}
      <div className="flex flex-wrap gap-2">
        {/* A chat Model of a Connection is tested on its card; only a Model with its own endpoint tests here. A
            Decision Model always does: only this Test reports an answer slower than its time limit. */}
        {(!accountLinked || hasOwnEndpoint || isDecisionProvider) && (
          <Button onClick={handleTestConnection} disabled={testConnection.isPending} className="px-3">
            {testConnection.isPending ? <Spinner size="sm" /> : <Wifi size="0.8125rem" />}
            {localizeUi("ui.connections.connectioneditor.testConnection")}
          </Button>
        )}
        {!isMediaGenerationProvider && (
          <Button
            onClick={testMessageStartedAt !== null ? cancelTestMessage : handleTestMessage}
            disabled={testMessageStartedAt === null && (testMessage.isPending || !canSendTestMessage)}
            className="px-3"
          >
            {testMessageStartedAt !== null ? <Spinner size="sm" /> : <MessageSquare size="0.8125rem" />}
            {testMessageStartedAt !== null
              ? localizeUi("ui.connections.connectioneditor.cancelTestMessage", { seconds: testMessageElapsed })
              : localizeUi("ui.connections.connectioneditor.sendTestMessage")}
          </Button>
        )}
        {localProvider === "image_generation" && (
          <Button
            onClick={handleTestImage}
            disabled={testImageGeneration.isPending}
            className="px-3"
            title={dirty ? localizeUi("ui.connections.connectioneditor.saveFirstToTestImageGeneration") : undefined}
          >
            {testImageGeneration.isPending ? <Spinner size="sm" /> : <ImageIcon size="0.8125rem" />}
            {localizeUi("ui.connections.connectioneditor.testImage")}
          </Button>
        )}
        {localProvider === "video_generation" && (
          <Button
            onClick={handleTestVideo}
            disabled={testVideoGeneration.isPending}
            className="px-3"
            title={dirty ? localizeUi("ui.connections.connectioneditor.saveFirstToTestVideoGeneration") : undefined}
          >
            {testVideoGeneration.isPending ? <Spinner size="sm" /> : <Film size="0.8125rem" />}
            {localizeUi("ui.connections.connectioneditor.testVideo")}
          </Button>
        )}
        {isClaudeSubscriptionProvider && (
          <Button
            onClick={handleDiagnoseClaudeSubscription}
            disabled={diagnoseClaudeSubscription.isPending || !localModel}
            className="px-3"
            title={localizeUi("ui.connections.connectioneditor.verifyWhichModelTheSdkActuallyBillsAgainstCatches")}
          >
            {diagnoseClaudeSubscription.isPending ? <Spinner size="sm" /> : <AlertCircle size="0.8125rem" />}
            {localizeUi("ui.connections.connectioneditor.diagnoseModelRouting")}
          </Button>
        )}
      </div>

      {testResult && (
        <TestResultCard
          label={localizeUi("ui.connections.connectioneditor.connectionTest")}
          success={testResult.success}
          latencyMs={testResult.latencyMs}
        >
          {testResult.success ? testResult.message : <ErrorCauseText raw={testResult.message} />}
        </TestResultCard>
      )}

      {msgResult && (
        <TestResultCard
          label={localizeUi("ui.connections.connectioneditor.testMessage")}
          success={msgResult.success}
          latencyMs={msgResult.latencyMs}
        >
          {msgResult.success ? (
            <>
              <div className="mt-1.5 rounded-lg border border-[var(--border)] p-2.5 text-xs leading-relaxed text-[var(--foreground)]">
                {msgResult.response}
              </div>
              {msgReplyOutput && <p className="mt-1 text-xs text-[var(--muted-foreground)]">{msgReplyOutput}</p>}
            </>
          ) : (
            <span className="text-[var(--marinara-editor-accent)]">
              {msgResult.error ? (
                <ErrorCauseText raw={msgResult.error} />
              ) : (
                localizeUi("ui.connections.connectioneditor.noResponseReceived")
              )}
            </span>
          )}
        </TestResultCard>
      )}

      {imgTestResult && (
        <TestResultCard
          label={localizeUi("ui.connections.connectioneditor.testImage")}
          success={imgTestResult.success}
          latencyMs={imgTestResult.latencyMs}
        >
          {imgTestResult.success && imgTestResult.base64 && imgTestResult.mimeType ? (
            <img
              src={`data:${imgTestResult.mimeType};base64,${imgTestResult.base64}`}
              title={imgTestResult.prompt}
              alt={imgTestResult.prompt}
              className="mt-2 max-w-full rounded-lg"
              style={{ maxHeight: 300 }}
            />
          ) : (
            <span className="text-[var(--destructive)]">
              {imgTestResult.error || localizeUi("ui.connections.connectioneditor.noImageReturned")}
            </span>
          )}
        </TestResultCard>
      )}

      {vidTestResult && (
        <TestResultCard
          label={localizeUi("ui.connections.connectioneditor.testVideo")}
          success={vidTestResult.success}
          latencyMs={vidTestResult.latencyMs}
        >
          {vidTestResult.success && vidTestResult.base64 && vidTestResult.mimeType ? (
            <video
              {...videoPreview(`data:${vidTestResult.mimeType};base64,${vidTestResult.base64}`)}
              title={vidTestResult.prompt}
              controls
              muted
              playsInline
              preload="metadata"
              className="mt-2 aspect-video max-h-[300px] w-full max-w-xl rounded-lg bg-black object-contain"
            />
          ) : (
            <span className="text-[var(--destructive)]">
              {vidTestResult.error || localizeUi("ui.connections.connectioneditor.noVideoReturned")}
            </span>
          )}
        </TestResultCard>
      )}

      {/* Claude (Subscription) diagnosis result */}
      {claudeDiagResult && (
        <TestResultCard
          label={localizeUi("ui.connections.connectioneditor.modelRoutingDiagnosis")}
          success={claudeDiagResult.success && !claudeDiagResult.billedDifferent}
          latencyMs={claudeDiagResult.latencyMs}
        >
          <div className="mt-1.5 space-y-2">
            <div className="grid grid-cols-[max-content,1fr] gap-x-3 gap-y-1 text-[0.6875rem]">
              <span className="text-[var(--muted-foreground)]">
                {localizeUi("ui.connections.connectioneditor.requestedModel")}
              </span>
              <span className="font-mono">{claudeDiagResult.requestedModel}</span>
              <span className="text-[var(--muted-foreground)]">
                {localizeUi("ui.connections.connectioneditor.sdkBilledAgainst")}
              </span>
              <span
                className={cn(
                  "font-mono",
                  claudeDiagResult.billedDifferent && "font-semibold text-[var(--destructive)]",
                )}
              >
                {(() => {
                  const detail = claudeDiagResult.modelUsageDetail;
                  if (detail.length === 0) {
                    return claudeDiagResult.modelsBilled.length
                      ? claudeDiagResult.modelsBilled.join(", ")
                      : localizeUi("ui.connections.connectioneditor.noneReported");
                  }
                  const primary = detail.filter((u) => u.model === claudeDiagResult.requestedModel);
                  const secondary = detail.filter((u) => u.model !== claudeDiagResult.requestedModel);
                  return (
                    <span className="flex flex-col gap-1.5">
                      {primary.length > 0 && (
                        <span className="flex flex-col gap-0.5">
                          <span className="text-[0.625rem] font-medium text-emerald-500">
                            {localizeUi("ui.connections.connectioneditor.roleplayGeneration")}
                          </span>
                          {primary.map((u) => (
                            <span key={u.model}>
                              {u.model}{" "}
                              <span className="text-[var(--muted-foreground)]">
                                {localizeUi("ui.connections.connectioneditor.tokensInAndOut", {
                                  input: u.inputTokens,
                                  output: u.outputTokens,
                                })}
                              </span>
                            </span>
                          ))}
                        </span>
                      )}
                      {secondary.length > 0 && (
                        <span className="flex flex-col gap-0.5">
                          <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                            {localizeUi("ui.connections.connectioneditor.sdkSessionBookkeeping")}
                          </span>
                          {secondary.map((u) => (
                            <span key={u.model} className="text-[var(--muted-foreground)]">
                              {u.model}{" "}
                              {localizeUi("ui.connections.connectioneditor.tokensInAndOut", {
                                input: u.inputTokens,
                                output: u.outputTokens,
                              })}
                            </span>
                          ))}
                        </span>
                      )}
                    </span>
                  );
                })()}
              </span>
              <span className="text-[var(--muted-foreground)]">
                {localizeUi("ui.connections.connectioneditor.fastModeState")}
              </span>
              <span
                className={cn(
                  "font-mono",
                  claudeDiagResult.fastModeState && claudeDiagResult.fastModeState !== "off"
                    ? "text-amber-400"
                    : undefined,
                )}
              >
                {claudeDiagResult.fastModeState ?? localizeUi("ui.connections.connectioneditor.unknownState")}
              </span>
            </div>
            {claudeDiagResult.billedDifferent && (
              <div className="rounded-lg border border-[var(--destructive)]/40 bg-[var(--destructive)]/5 p-2.5 text-[0.6875rem] text-[var(--destructive)]">
                {localizeUi("ui.connections.connectioneditor.silentDowngradeDetectedYouAskedFor")}{" "}
                <strong>{claudeDiagResult.requestedModel}</strong>{" "}
                {localizeUi("ui.connections.connectioneditor.butTheSdkBilled")}{" "}
                <strong>{claudeDiagResult.modelsBilled.join(", ")}</strong>
                {localizeUi("ui.connections.connectioneditor.thisIsUsuallyCausedByClaudeCodeBeingIn")}{" "}
                <code>{"cooldown"}</code>{" "}
                {localizeUi("ui.connections.connectioneditor.afterHittingOpusRateLimitsOrFastModeBeing")}{" "}
                <code>{"claude /model"}</code> {localizeUi("ui.connections.connectioneditor.inYourTerminalToCheck")}
              </div>
            )}
            {claudeDiagResult.modelUsageDetail.some((u) => u.model !== claudeDiagResult.requestedModel) && (
              <div className="rounded-lg border border-[var(--border)] p-2.5 text-[0.6875rem] text-[var(--muted-foreground)]">
                <strong className="text-[var(--foreground)]">
                  {localizeUi("ui.connections.connectioneditor.whyIsHaikuInTheList")}
                </strong>{" "}
                {localizeUi("ui.connections.connectioneditor.theClaudeAgentSdkRunsA")} <code>{"UserPromptSubmit"}</code>{" "}
                {localizeUi("ui.connections.connectioneditor.hookOnEveryCallThatUsesItsSmallFast")}{" "}
                <em>{localizeUi("ui.connections.connectioneditor.roleplayGeneration")}</em>{" "}
                {localizeUi("ui.connections.connectioneditor.aboveTheHaikuTagalongAddsOnlyAFewOutput")}
              </div>
            )}
            {claudeDiagResult.response && (
              <div className="rounded-lg border border-[var(--border)] p-2.5">
                <div className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                  {localizeUi("ui.connections.connectioneditor.modelSelfIdentifiesAs")}
                </div>
                <div className="mt-0.5 text-sm font-semibold text-[var(--foreground)]">{claudeDiagResult.response}</div>
              </div>
            )}
            {claudeDiagResult.errors.length > 0 && (
              <div className="text-[0.6875rem] text-[var(--destructive)]">{claudeDiagResult.errors.join("; ")}</div>
            )}
          </div>
        </TestResultCard>
      )}
    </div>
  );
  const decisionFields = (
    <>
      {isDecisionProvider && (
        <section className="space-y-3">
          <p className="block text-xs font-medium">{t("connections.decision.source")}</p>
          <LockedService id={localDecisionSource} name={t(`connections.decision.sources.${localDecisionSource}`)} />
          {localDecisionSource !== "typesafe" && (
            <>
              <label className="block text-xs" htmlFor="decision-credentials">
                {t("connections.decision.credentials")}
              </label>
              <Select
                id="decision-credentials"
                label={t("connections.decision.credentials")}
                value={localCredentialsFrom}
                className="mari-chrome-field w-full pointer-coarse:min-h-11"
                onChange={(next) => {
                  setLocalCredentialsFrom(next);
                  setLocalApiKey("");
                  setClearStoredApiKeyOnSave(true);
                  markDirty();
                }}
                options={[
                  { value: "", label: t("connections.decision.separateKey") },
                  ...(localCredentialsFrom &&
                  !credentialSources(localDecisionSource).some((row) => row.id === localCredentialsFrom)
                    ? [
                        {
                          value: localCredentialsFrom,
                          label: t("connections.decision.errors.needs_relinking"),
                          disabledReason: t("connections.decision.errors.needs_relinking"),
                        },
                      ]
                    : []),
                  ...credentialSources(localDecisionSource).map((row) => ({
                    value: row.id,
                    label: t("connections.decision.useKeyFrom", { name: row.name }),
                  })),
                ]}
              />
              {localCredentialsFrom && (
                <p className="text-xs text-[var(--muted-foreground)]">
                  {t(
                    localDecisionSource === "openrouter"
                      ? "connections.decision.billing"
                      : "connections.decision.sameHost",
                  )}
                </p>
              )}
            </>
          )}
          <label className="block text-xs" htmlFor="decision-state-tokens">
            {t("connections.decision.stateTokens")}
          </label>
          <DraftNumberInput
            id="decision-state-tokens"
            min={1}
            max={30000}
            value={localMaxStateTokens}
            allowEmpty
            commitOnValidChange
            onCommit={(next) => {
              setLocalMaxStateTokens(next ?? 1);
              markDirty();
            }}
            className="mari-chrome-field w-32 pointer-coarse:min-h-11"
          />
          <label className="block text-xs" htmlFor="decision-time-limit">
            {t("connections.decision.timeLimit")}
          </label>
          <DraftNumberInput
            // Counts as unsaved while typing, not only after leaving the field (QC Dec 6, p4-14).
            commitOnValidChange
            id="decision-time-limit"
            integer={false}
            min={DECISION_CONNECTION_TIMEOUT_BOUNDS_MS.min / 1000}
            max={DECISION_CONNECTION_TIMEOUT_BOUNDS_MS.max / 1000}
            value={localDecisionTimeoutMs / 1000}
            ariaDescribedBy="decision-time-limit-help"
            onCommit={(seconds) => {
              setLocalDecisionTimeoutMs(resolveDecisionConnectionTimeoutMs(seconds * 1000));
              markDirty();
            }}
            className="mari-chrome-field w-32 pointer-coarse:min-h-11"
          />
          <p id="decision-time-limit-help" className="text-xs text-[var(--muted-foreground)]">
            {t("connections.decision.timeLimitHelp", {
              min: DECISION_CONNECTION_TIMEOUT_BOUNDS_MS.min / 1000,
              max: DECISION_CONNECTION_TIMEOUT_BOUNDS_MS.max / 1000,
              default: defaultDecisionTimeoutMs(localDecisionSource) / 1000,
            })}
          </p>
          {/* Sent with each decision request, such as NanoGPT's x-billing-mode: paygo (#9310). */}
          <CustomParametersInput
            headers
            value={localDefaultParameters.customHeaders ?? {}}
            onChange={(next) => {
              const headers = next as Record<string, string>;
              setLocalDefaultParameters((current) => ({
                ...current,
                customHeaders: Object.keys(headers).length > 0 ? headers : undefined,
              }));
              markDirty();
            }}
          />
        </section>
      )}
    </>
  );
  const voiceFields = (
    <>
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-[var(--muted-foreground)]">
          {localizeUi("ui.connections.connectioneditor.defaultVoice")}
        </span>
        <Input
          value={localAudioVoice}
          onChange={(event) => {
            setLocalAudioVoice(event.target.value);
            markDirty();
          }}
          className="w-full pointer-coarse:min-h-11"
          placeholder={
            AUDIO_SOURCE_OPTIONS.find((candidate) => candidate.id === localAudioSource)?.defaultVoice ||
            localizeUi("ui.connections.connectioneditor.eGAVoiceIdFromYourProvider")
          }
        />
        <p className="text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
          {localizeUi("ui.connections.connectioneditor.voiceIdOrNameUsedWhenNothingMoreSpecific")}
        </p>
      </label>
      <label className="block space-y-1.5">
        <span className="block text-xs font-medium text-[var(--muted-foreground)]">{t("tts.requestTimeout")}</span>
        <DraftNumberInput
          commitOnValidChange
          ariaLabel={t("tts.requestTimeout")}
          min={TTS_REQUEST_TIMEOUT_MS.min / 1000}
          max={TTS_REQUEST_TIMEOUT_MS.max / 1000}
          value={localAudioTimeoutMs / 1000}
          onCommit={(seconds) => {
            setLocalAudioTimeoutMs(seconds * 1000);
            markDirty();
          }}
          className="mari-chrome-field w-32 pointer-coarse:min-h-11"
        />
      </label>
      {localAudioSource === "elevenlabs" ? (
        <div className="space-y-2">
          <SettingsSwitch
            label={localizeUi("ui.connections.connectioneditor.gameSoundEffects")}
            description={localizeUi(
              "ui.connections.connectioneditor.letGameModeGenerateSoundEffectsWithThisConnection",
            )}
            checked={localAudioSoundEffects}
            onChange={(checked) => {
              setLocalAudioSoundEffects(checked);
              markDirty();
            }}
          />
          <SettingsSwitch
            label={localizeUi("ui.connections.connectioneditor.gameMusic")}
            description={localizeUi("ui.connections.connectioneditor.letGameModeGenerateMusicWithThisConnection")}
            checked={localAudioMusic}
            onChange={(checked) => {
              setLocalAudioMusic(checked);
              markDirty();
            }}
          />
        </div>
      ) : (
        <p className="rounded-xl border border-[var(--border)] px-3 py-2 text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.connections.connectioneditor.soundEffectAndMusicGenerationCurrentlyRequiresTheElevenlabs")}
        </p>
      )}
    </>
  );
  const captioningFields = (
    <>
      <div className="mt-4 space-y-3 border-t border-[var(--border)] pt-4">
        <SettingsSwitch
          label={localizeUi("ui.connections.connectioneditor.imageCaptioning")}
          description={localizeUi(
            "ui.connections.connectioneditor.describeImageAttachmentsBeforeSendingThemToTextOnlyModels",
          )}
          checked={localImageCaptioningEnabled}
          onChange={(checked) => {
            setLocalImageCaptioningEnabled(checked);
            markDirty();
          }}
        />
        {localImageCaptioningEnabled && (
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--muted-foreground)]">
              {localizeUi("ui.connections.connectioneditor.captioningConnection")}
            </span>
            <ConnectionSelect
              job={t("connections.picker.job.captioning")}
              kind="chat"
              value={localImageCaptioningConnectionId || null}
              onChange={(value) => {
                setLocalImageCaptioningConnectionId(value ?? "");
                markDirty();
              }}
              defaultLabel={localizeUi("ui.connections.connectioneditor.useThisConnection")}
              extraOptions={[{ value: "", label: localizeUi("ui.connections.connectioneditor.useThisConnection") }]}
              rowFilter={(row) => row.id !== connectionDetailId && isChatProvider(row.provider)}
            />
            <p className="text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
              {localizeUi(
                "ui.connections.connectioneditor.chooseADifferentVisionCapableConnectionWhenThisModelCannotSeeImages",
              )}
            </p>
          </label>
        )}
      </div>
    </>
  );
  const embeddingFields = (
    <>
      {/* Embedding Model (for lorebook vectorization) */}
      {!isMediaGenerationProvider && (
        <FieldGroup label={localizeUi("ui.connections.connectioneditor.semanticSearchEmbeddings")}>
          {supportsDirectEmbeddingConfig ? (
            <>
              <Input
                value={localEmbeddingModel}
                onChange={(e) => {
                  setLocalEmbeddingModel(e.target.value);
                  markDirty();
                }}
                className="w-full pointer-coarse:min-h-11"
                placeholder={localizeUi("ui.connections.connectioneditor.eGTextEmbedding3Small")}
              />

              {/* Embedding Base URL Override */}
              <div className="mt-3 pt-3 border-t border-[var(--border)]">
                <label className="block text-xs font-medium text-[var(--muted-foreground)] mb-1.5">
                  {localizeUi("ui.connections.connectioneditor.embeddingEndpointUrl")}
                </label>
                <Input
                  value={localEmbeddingBaseUrl}
                  onChange={(e) => {
                    setLocalEmbeddingBaseUrl(e.target.value);
                    markDirty();
                  }}
                  aria-invalid={!!embeddingBaseUrlValidation.error}
                  className="w-full pointer-coarse:min-h-11"
                  placeholder={localizeUi("ui.connections.connectioneditor.eGHttpLocalhost5002V1")}
                />
                {embeddingBaseUrlValidation.error && (
                  <p className="mt-1 text-[0.625rem] text-[var(--destructive)]">{embeddingBaseUrlValidation.error}</p>
                )}
                {!embeddingBaseUrlValidation.error &&
                  embeddingBaseUrlValidation.value !== localEmbeddingBaseUrl.trim() && (
                    <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                      {localizeUi("ui.connections.connectioneditor.willSaveAs")} {embeddingBaseUrlValidation.value}
                    </p>
                  )}
              </div>
            </>
          ) : null}

          {/* Embedding Connection Override: the line only separates it from the embedding model fields above. */}
          <div className="mt-3 pt-3 border-t border-[var(--border)] first:mt-0 first:border-t-0 first:pt-0">
            <label className="block text-xs font-medium text-[var(--muted-foreground)] mb-1.5">
              {localizeUi("ui.connections.connectioneditor.embeddingConnection")}
            </label>
            <select
              value={localEmbeddingConnectionId}
              onChange={(e) => {
                setLocalEmbeddingConnectionId(e.target.value);
                markDirty();
              }}
              className="mari-chrome-field h-11 w-full px-3 text-xs md:h-9"
            >
              <option value="">{localizeUi("ui.connections.connectioneditor.sameAsThisConnection")}</option>
              {HAS_LOCAL_MODELS && (
                <option value={LOCAL_SIDECAR_CONNECTION_ID}>
                  {localizeUi("ui.connections.connectioneditor.localModelSidecar")}
                </option>
              )}
              {builtinEmbeddingOption && (
                <option value={BUILTIN_EMBEDDING_CONNECTION_ID}>
                  {builtinEmbeddingOption.label} ({builtinEmbeddingOption.subtitle})
                </option>
              )}
              {((allConnections ?? []) as Record<string, unknown>[])
                .filter((c) => c.id !== connectionDetailId && isChatProvider(c.provider))
                .map((c) => (
                  <option key={c.id as string} value={c.id as string}>
                    {c.name as string}
                    {c.embeddingModel
                      ? localizeUi("ui.connections.connectioneditor.value1", { value1: c.embeddingModel })
                      : ""}
                  </option>
                ))}
            </select>
          </div>

          <div className="mt-3 space-y-3">
            <Button
              onClick={handleTestEmbedding}
              disabled={testEmbedding.isPending || !canTestEmbedding}
              className="px-3"
            >
              {testEmbedding.isPending ? <Spinner size="sm" /> : <Search size="0.8125rem" />}
              {t("connections.embeddingTest.button")}
            </Button>
            {embeddingTestResult && (
              <TestResultCard
                label={t("connections.embeddingTest.button")}
                success={embeddingTestResult.success}
                latencyMs={embeddingTestResult.latencyMs}
              >
                {embeddingTestResult.success && embeddingTestResult.dimensions
                  ? t("connections.embeddingTest.dimensions", {
                      count: embeddingTestResult.dimensions,
                      dimensions: embeddingTestResult.dimensions,
                    })
                  : embeddingTestResult.message}
              </TestResultCard>
            )}
          </div>
        </FieldGroup>
      )}
    </>
  );
  // The image model's own defaults (style, prompt prefixes, sampler); also the Image settings window's part.
  const imageDefaultsFields = localProvider === "image_generation" &&
    selectedImageDefaultsService &&
    localImageDefaults && (
      <ImageGenerationDefaultsPanel
        service={selectedImageDefaultsService}
        model={localModel}
        source={selectedImageService}
        value={localImageDefaults}
        styleProfiles={imageStyleProfiles}
        remoteLoras={remoteLoras}
        expanded={imageDefaultsExpanded}
        onExpandedChange={setImageDefaultsExpanded}
        onChange={(next) => {
          const current = localImageDefaultsRef.current;
          if (!current) return;
          const resolved = typeof next === "function" ? next(current) : next;
          const sanitized = sanitizeImageGenerationProfile(resolved, selectedImageDefaultsService);
          localImageDefaultsRef.current = sanitized;
          setLocalImageDefaults(sanitized);
          markDirty();
        }}
        onReset={() => {
          const defaults = createDefaultImageGenerationProfile(selectedImageDefaultsService);
          localImageDefaultsRef.current = defaults;
          setLocalImageDefaults(defaults);
          markDirty();
        }}
      />
    );
  const testSection = isGenerativeAudioProvider ? musicTestSection : standardTestSection;

  if (part)
    return (
      <div className="space-y-4" data-connection-part={part}>
        {part === "decision" && decisionFields}
        {part === "voice" && voiceFields}
        {part === "captioning" && captioningFields}
        {part === "embeddings" && embeddingFields}
        {part === "imageDefaults" && imageDefaultsFields}
        {saveError && <p className="text-xs text-[var(--destructive)]">{saveError}</p>}
        {dirty && (
          <Button
            onClick={() =>
              void handleSave().catch(() => {
                // handleSave already put the error in saveError, shown under the fields.
              })
            }
            disabled={editorBusy}
            variant="primary"
            className="text-xs disabled:opacity-50"
          >
            {localizeUi("ui.noodle.noodlehome.save")}
          </Button>
        )}
      </div>
    );

  const usedFor = useFor.filter((item) => item.checked);
  const save = async () => {
    try {
      await handleSave();
      return true;
    } catch {
      // The error banner explains what must be fixed; keep the window open.
      return false;
    }
  };
  const done = async () => {
    if (!dirty || (await save())) closeEditor();
  };
  // The new layout's Model page is a Library table of settings; the model list opens only from "Change…".
  const sheet = ovLook && !connectionId;
  const modelSummary: string | true | null =
    sheet && localModel && !modelListOpen
      ? [
          selectedModelInfo?.context
            ? t("connections.editor.modelFacts.context", { value: formatContext(selectedModelInfo.context) })
            : "",
          selectedModelInfo?.maxOutput
            ? t("connections.editor.modelFacts.output", { value: formatContext(selectedModelInfo.maxOutput) })
            : "",
          selectedPrice?.short ?? "",
        ]
          .filter(Boolean)
          .join(" · ") || true
      : null;
  /** On the Model page, a block that is not a setting of its own (the account) still gets a named row. */
  const rowIf = (label: string, node: ReactNode) => (sheet ? <FieldGroup label={label}>{node}</FieldGroup> : node);
  const fieldsBody = (
    <SheetContext.Provider value={sheet}>
      <div ref={contentRef} className={cn("mari-connection-scope flex flex-col gap-6", sheet && "ov-model-sheet")}>
        {/* Unsaved warning */}
        {showUnsavedWarning && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-500/10 px-4 py-2 text-xs text-amber-400">
            <span>{localizeUi("ui.connections.connectioneditor.youHaveUnsavedChanges")}</span>
            <div className="flex gap-2">
              <button
                onClick={() => setShowUnsavedWarning(false)}
                disabled={editorBusy}
                className="mari-editor-action mari-editor-action--compact inline-flex rounded-lg px-3 py-1 disabled:opacity-50"
              >
                {localizeUi("ui.connections.connectioneditor.keepEditing")}
              </button>
              <button
                onClick={closeEditor}
                disabled={editorBusy}
                className="mari-editor-action mari-editor-action--accent mari-editor-action--compact inline-flex rounded-lg px-3 py-1 disabled:opacity-50"
              >
                {localizeUi("ui.connections.connectioneditor.discard")}
              </button>
              <button
                onClick={async () => {
                  try {
                    await handleSave();
                    closeEditor();
                  } catch {
                    // Keep the editor open so the user can fix the failed save.
                  }
                }}
                disabled={editorBusy}
                className="mari-editor-action mari-editor-action--primary mari-editor-action--compact inline-flex rounded-lg px-3 py-1 disabled:opacity-50"
              >
                {localizeUi("ui.connections.connectioneditor.saveClose")}
              </button>
            </div>
          </div>
        )}
        {saveError && (
          <div className="flex items-center gap-2 bg-[var(--destructive)]/10 px-4 py-2 text-xs text-[var(--destructive)]">
            <AlertCircle size="0.8125rem" />
            <span className="flex-1">{saveError}</span>
            <button
              onClick={() => setSaveError(null)}
              aria-label={localizeUi("editor.save.dismissError")}
              className="rounded-lg px-2 py-0.5 text-[var(--marinara-app-accent-static)] hover:bg-[var(--marinara-app-accent-static)]/20"
            >
              <X size="0.75rem" />
            </button>
          </div>
        )}
        <EditorSection title={t("connections.permission.heading")}>
          {connectionDetailId && <ProviderPermissionLines owner={{ connectionId: connectionDetailId }} plain />}
        </EditorSection>
        <EditorSection title={t("connections.editor.section.model")}>
          <FieldGroup label={t("connections.editor.section.usedFor")}>
            <div className="flex flex-wrap items-center gap-1.5">
              {usedFor.map((item) => (
                <span
                  key={item.label}
                  className={cn(
                    "rounded-full bg-[var(--secondary)] px-2.5 py-1 text-[0.6875rem] font-medium",
                    sheet && "ov-conn__chip",
                  )}
                >
                  {item.label}
                </span>
              ))}
              {useFor.length > 0 && (
                <button
                  type="button"
                  onClick={(event) => setUseForMenu(menuAt(event))}
                  className="mari-chrome-control mari-chrome-control--small text-[0.6875rem]"
                >
                  {t("connections.row.useFor")}
                </button>
              )}
            </div>
            {useForMenu && (
              <ContextMenu
                x={useForMenu.x}
                y={useForMenu.y}
                // Save pending edits first: the job change reloads the row, which would reset them.
                items={useFor.map((item) => ({
                  ...item,
                  onSelect: () => void (dirty ? save() : Promise.resolve(true)).then((ok) => ok && item.onSelect()),
                }))}
                autoFocus={useForMenu.keyboard}
                onClose={() => setUseForMenu(null)}
              />
            )}
          </FieldGroup>
          {/* ── Model Name ── */}

          <FieldGroup label={localizeUi("connections.editor.name")}>
            <Input
              value={localName}
              onChange={(e) => {
                setLocalName(e.target.value);
                markDirty();
              }}
              className="w-full pointer-coarse:min-h-11"
              placeholder={localizeUi("connections.editor.modelName")}
            />
          </FieldGroup>

          {/* Provider (or the Connection that owns the credentials) */}
          {accountLinked ? (
            rowIf(
              t("connections.editor.accountRow"),
              <button
                type="button"
                onClick={() => openModal("connection-account", { accountId })}
                aria-label={t("connections.editor.editConnection")}
                className="mari-connection-group block w-full text-left text-sm transition-colors hover:bg-[var(--accent)]/40"
              >
                <ServiceRow
                  account={linkedAccount ?? { name: "…", provider: localProvider, baseUrl: localBaseUrl }}
                  rows={[
                    {
                      provider: localProvider,
                      model: localModel,
                      imageGenerationSource: localImageGenerationSource,
                      imageService: localImageService,
                      videoGenerationSource: localVideoGenerationSource,
                      videoService: localVideoService,
                      audioSource: localAudioSource,
                    },
                  ]}
                  density="sm"
                  trailing={
                    <ChevronRight size="1rem" className="shrink-0 text-[var(--muted-foreground)]" aria-hidden />
                  }
                />
              </button>,
            )
          ) : (
            <FieldGroup label={localizeUi("ui.connections.connectioneditor.provider")}>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                {providerChoices.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      if (key === localProvider) return;
                      const defaultModel = MODEL_LISTS[key]?.[0];
                      setLocalProvider(key);
                      setLocalBaseUrl(PROVIDERS[key].defaultBaseUrl);
                      // The base URL and model are reset, so the old image service must be picked again;
                      // otherwise a hidden-field service like OpenAI (ChatGPT) keeps a stale URL.
                      setLocalImageGenerationSource("");
                      setLocalImageService(null);
                      // Leave Grok CLI blank so the local CLI can use its
                      // account/default model until the user fetches
                      // `grok models`. Other providers keep their usual seeded
                      // default model when we know one.
                      setLocalModel(
                        key === "grok_subscription" ? "" : (defaultModel?.id ?? (key === "xai" ? "grok-4.5" : "")),
                      );
                      setLocalMaxContext(
                        key === "grok_subscription"
                          ? GROK_CLI_DEFAULT_CONTEXT_TOKENS
                          : Number(defaultModel?.context) || DEFAULT_CONNECTION_MAX_CONTEXT,
                      );
                      setLocalMaxContextSource(defaultModel?.context ? "catalog" : "");
                      setLocalMaxTokensOverride(null);
                      setLocalDefaultParametersEnabled(false);
                      setLocalDefaultParameters(
                        getEditableGenerationParameters(CONNECTION_PARAMETER_DEFAULTS, null, key),
                      );
                      if (key === "decision") {
                        setLocalDecisionSource("typesafe");
                        setLocalCredentialsFrom("");
                        setLocalMaxStateTokens(30000);
                        setLocalDecisionTimeoutMs(DECISION_TIMEOUT_MS.systemOne);
                        setLocalModel("jev-latest");
                      }
                      if (key === "audio") {
                        // The provider tile seeds ElevenLabs base URL/model, so
                        // the audio source must reset to match — otherwise a
                        // pockettts/openai/xai source survives the switch under
                        // ElevenLabs endpoints and saves a self-inconsistent row.
                        setLocalAudioSource("elevenlabs");
                        setLocalAudioVoice("");
                        setLocalAudioSoundEffects(false);
                        setLocalAudioMusic(false);
                      }
                      // Provider switches must not keep an encrypted key from
                      // the previous provider under the new provider identity.
                      setLocalApiKey("");
                      setClearStoredApiKeyOnSave(true);
                      markDirty();
                    }}
                    aria-pressed={localProvider === key}
                    className={cn(
                      "truncate rounded-md px-3 py-2.5 text-xs font-medium transition-all",
                      localProvider === key
                        ? "bg-[var(--mari-connection-tint)] text-[var(--mari-connection-ink)] shadow-[inset_0_0_0_1px_var(--mari-connection-ring)]"
                        : "text-[var(--muted-foreground)] shadow-[inset_0_0_0_1px_var(--border)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]",
                    )}
                  >
                    {key === "decision" ? t("connections.decision.label") : PROVIDERS[key].name}
                  </button>
                ))}
              </div>
            </FieldGroup>
          )}

          {localProvider === "image_generation" && (
            <ImageServiceEndLine source={selectedImageService} baseUrl={localBaseUrl} />
          )}

          {/* Claude (Subscription) — prerequisites notice */}
          {isClaudeSubscriptionProvider && (
            <div className="rounded-xl border border-[var(--border)] px-3 py-2.5">
              <p className="flex items-start gap-1.5 text-[0.6875rem] text-[var(--foreground)]">
                <AlertCircle size="0.75rem" className="mt-px shrink-0" />
                <span>
                  {localizeUi("ui.connections.connectioneditor.routesChatThroughYourLocal")}{" "}
                  <strong>{localizeUi("ui.connections.connectioneditor.claudeCode")}</strong>{" "}
                  {localizeUi("ui.connections.connectioneditor.installSoItBillsAgainstYourAnthropic")}{" "}
                  <strong>{localizeUi("ui.connections.connectioneditor.proMax")}</strong>{" "}
                  {localizeUi("ui.connections.connectioneditor.subscriptionInsteadOfAnApiKeyPrerequisitesOnThe")}
                </span>
              </p>
              <ol className="mt-1.5 ml-4 list-decimal space-y-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
                <li>
                  {localizeUi("ui.connections.connectioneditor.installClaudeCode")}{" "}
                  <code className="rounded bg-[var(--secondary)] px-1">{"npm i -g @anthropic-ai/claude-code"}</code>
                </li>
                <li>
                  {claudeSignInOffered ? (
                    t("connections.claudeCode.signIn.editorHint")
                  ) : (
                    <>
                      {localizeUi("ui.connections.connectioneditor.signInOnce")}{" "}
                      <code className="rounded bg-[var(--secondary)] px-1">{"claude login"}</code>
                    </>
                  )}
                </li>
                <li>{localizeUi("ui.connections.connectioneditor.apiKeyAndBaseUrlAreNotRequiredFor")}</li>
              </ol>
              <p className="mt-1.5 text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.connections.connectioneditor.subscriptionAuthIsTheSameMechanismVisualStudioCode")}
              </p>
            </div>
          )}

          {/* Claude (Subscription) — plan usage */}
          {isClaudeSubscriptionProvider && !accountLinked && <div className="space-y-3">{usageWidgetControls}</div>}

          {/* OpenAI (ChatGPT) — prerequisites notice */}
          {isOpenAIChatGPTProvider && (
            <div className="rounded-xl border border-[var(--border)] px-3 py-2.5">
              <p className="flex items-start gap-1.5 text-[0.6875rem] text-[var(--foreground)]">
                <AlertCircle size="0.75rem" className="mt-px shrink-0" />
                <span>
                  {localizeUi("ui.connections.connectioneditor.routesChatThroughYourLocal")}{" "}
                  <strong>{localizeUi("ui.connections.connectioneditor.codexChatgpt")}</strong>{" "}
                  {localizeUi("ui.connections.connectioneditor.loginSoItUsesYourChatgptAccountInsteadOf")}
                </span>
              </p>
              <ol className="mt-1.5 ml-4 list-decimal space-y-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
                <li>
                  {localizeUi("ui.connections.connectioneditor.installCodexCli")}{" "}
                  <code className="rounded bg-[var(--secondary)] px-1">{"npm i -g @openai/codex"}</code>
                </li>
                <li>
                  {localizeUi("ui.connections.connectioneditor.signInOnce")}{" "}
                  <code className="rounded bg-[var(--secondary)] px-1">{"codex login"}</code>
                </li>
                <li>{localizeUi("ui.connections.connectioneditor.apiKeyAndBaseUrlAreNotRequiredFor")}</li>
              </ol>
              <p className="mt-1.5 text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.connections.connectioneditor.marinaraReadsTheLocalCodexAuthFileAndRefreshes")}
              </p>
            </div>
          )}

          {/* OpenAI (ChatGPT) — plan usage */}
          {isOpenAIChatGPTProvider && !accountLinked && <div className="space-y-3">{usageWidgetControls}</div>}

          {/* Grok CLI (Subscription) — prerequisites notice */}
          {isGrokSubscriptionProvider && (
            <div className="rounded-xl border border-[var(--border)] px-3 py-2.5">
              <p className="flex items-start gap-1.5 text-[0.6875rem] text-[var(--foreground)]">
                <AlertCircle size="0.75rem" className="mt-px shrink-0" />
                <span>
                  {localizeUi("ui.connections.connectioneditor.routesChatThroughYourLocal")}{" "}
                  <strong>{localizeUi("ui.connections.connectioneditor.grokCli")}</strong>{" "}
                  {localizeUi("ui.connections.connectioneditor.installSoItUsesYourSignedIn")}{" "}
                  <strong>{localizeUi("ui.connections.connectioneditor.supergrokXPremium")}</strong>{" "}
                  {localizeUi("ui.connections.connectioneditor.accountInsteadOfAnXaiApiKeyPrerequisitesOn")}
                </span>
              </p>
              <ol className="mt-1.5 ml-4 list-decimal space-y-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
                <li>
                  {localizeUi("ui.connections.connectioneditor.installGrokCli")}{" "}
                  <code className="rounded bg-[var(--secondary)] px-1">
                    {"curl -fsSL https://x.ai/cli/install.sh | bash"}
                  </code>
                </li>
                <li>
                  {localizeUi("ui.connections.connectioneditor.signInOnce")}{" "}
                  <code className="rounded bg-[var(--secondary)] px-1">{"grok login"}</code>
                </li>
                <li>{localizeUi("ui.connections.connectioneditor.apiKeyAndBaseUrlAreNotRequiredFor")}</li>
              </ol>
              <p className="mt-1.5 text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.connections.connectioneditor.marinaraRuns")}{" "}
                <code className="rounded bg-[var(--secondary)] px-1">{"grok"}</code>{" "}
                {localizeUi("ui.connections.connectioneditor.headlesslyWithGrokSideToolsMemoryWebSearchPlans")}{" "}
                <code className="rounded bg-[var(--secondary)] px-1">{"grok-composer-2.5-fast"}</code>
                {localizeUi("ui.connections.connectioneditor.leaveTheModelBlankToUseTheCliDefault")}
              </p>
            </div>
          )}

          {localProvider === "google_vertex" && (
            <div className="rounded-xl border border-[var(--border)] px-3 py-2.5">
              <p className="flex items-start gap-1.5 text-[0.6875rem] text-[var(--foreground)]">
                <AlertCircle size="0.75rem" className="mt-px shrink-0" />
                <span>{localizeUi("ui.connections.connectioneditor.usesVertexAiSGeminiEndpointSetBaseUrl")}</span>
              </p>
              <p className="mt-1.5 text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.connections.connectioneditor.exampleBaseUrl")}{" "}
                <code className="rounded bg-[var(--secondary)] px-1">
                  {"https://us-central1-aiplatform.googleapis.com/v1/projects/my-project/locations/us-central1"}
                </code>
              </p>
            </div>
          )}

          {!isLocalAuthProvider && !isCodexImageService && (
            <>
              {!accountLinked && (
                <FieldGroup label={localizeUi("ui.connections.connectioneditor.apiKey")}>
                  <Input
                    disabled={isDecisionProvider && !!localCredentialsFrom}
                    value={localApiKey}
                    onChange={(e) => {
                      setLocalApiKey(e.target.value);
                      markDirty();
                    }}
                    type="password"
                    className="w-full pointer-coarse:min-h-11"
                    placeholder={localizeUi("ui.connections.connectioneditor.leaveEmptyToKeepExistingKey")}
                  />
                  {apiKeyLink && (
                    <a
                      href={apiKeyLink.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 text-[0.6875rem] font-medium text-[var(--foreground)] underline decoration-[var(--muted-foreground)] underline-offset-2 hover:decoration-[var(--foreground)]"
                    >
                      <ExternalLink size="0.625rem" />
                      {apiKeyLink.label}
                    </a>
                  )}
                  {localProvider === "custom" && (
                    <p className="mt-1.5 text-[0.625rem] text-[var(--muted-foreground)]">
                      {localizeUi("ui.connections.connectioneditor.forLocalModelsOllamaLmStudioKoboldcppEtcYou")}
                    </p>
                  )}
                </FieldGroup>
              )}

              {/* NanoGPT management token + subscription usage */}
              {isNanoGptProvider && !accountLinked && (
                // A fragment's children are not direct children of the parent's
                // space-y-6, so this block carries its own vertical rhythm.
                <div className="space-y-6">
                  <FieldGroup label={localizeUi("ui.connections.connectioneditor.managementToken")}>
                    <Input
                      value={localManagementToken}
                      onChange={(e) => {
                        setLocalManagementToken(e.target.value);
                        markDirty();
                      }}
                      type="password"
                      className="w-full pointer-coarse:min-h-11"
                      placeholder={localizeUi("ui.connections.connectioneditor.leaveEmptyToKeepExistingKey")}
                    />
                    <label className="mt-1.5 flex w-fit cursor-pointer items-center gap-1.5 text-[0.625rem] text-[var(--muted-foreground)]">
                      <Checkbox
                        checked={clearStoredManagementTokenOnSave}
                        onChange={(e) => {
                          setClearStoredManagementTokenOnSave(e.target.checked);
                          if (e.target.checked) setLocalManagementToken("");
                          markDirty();
                        }}
                        className="h-3 w-3 shrink-0 accent-[var(--destructive)]"
                      />
                      {localizeUi("ui.connections.connectioneditor.clearStoredManagementToken")}
                    </label>
                    <a
                      href="https://nano-gpt.com/settings#management-api-tokens"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 text-[0.6875rem] font-medium text-[var(--foreground)] underline decoration-[var(--muted-foreground)] underline-offset-2 hover:decoration-[var(--foreground)]"
                    >
                      <ExternalLink size="0.625rem" />
                      {localizeUi("ui.connections.connectioneditor.createAManagementToken")}
                    </a>
                  </FieldGroup>

                  {usageWidgetControls}
                </div>
              )}

              {(!accountLinked || hasOwnEndpoint) && (
                <FieldGroup label={localizeUi("ui.connections.connectioneditor.baseUrl")}>
                  <Input
                    disabled={isDecisionProvider && localDecisionSource === "openrouter"}
                    value={localBaseUrl}
                    onChange={(e) => {
                      setLocalBaseUrl(e.target.value);
                      markDirty();
                    }}
                    aria-invalid={!!baseUrlValidation.error}
                    className="w-full pointer-coarse:min-h-11"
                    placeholder={providerDef?.defaultBaseUrl || "https://api.example.com/v1"}
                  />
                  {providerDef?.defaultBaseUrl && !localBaseUrl && (
                    <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                      {localizeUi("ui.connections.connectioneditor.default")} {providerDef.defaultBaseUrl}
                    </p>
                  )}
                  {baseUrlValidation.error && (
                    <p className="mt-1 text-[0.625rem] text-[var(--destructive)]">{baseUrlValidation.error}</p>
                  )}
                  {!baseUrlValidation.error && baseUrlValidation.value !== localBaseUrl.trim() && (
                    <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                      {localizeUi("ui.connections.connectioneditor.willSaveAs")} {baseUrlValidation.value}
                    </p>
                  )}
                  {localProvider === "custom" && (
                    <p className="mt-1.5 text-[0.625rem] text-[var(--muted-foreground)]">
                      {localizeUi("ui.connections.connectioneditor.localModelExamplesOllama")}{" "}
                      <code className="rounded bg-[var(--secondary)] px-1">{"http://localhost:11434/v1"}</code>{" "}
                      {localizeUi("ui.connections.connectioneditor.lmStudio")}{" "}
                      <code className="rounded bg-[var(--secondary)] px-1">{"http://localhost:1234/v1"}</code>{" "}
                      {localizeUi("ui.connections.connectioneditor.koboldcpp")}{" "}
                      <code className="rounded bg-[var(--secondary)] px-1">{"http://localhost:5001/v1"}</code>
                    </p>
                  )}
                  <p className="mt-1.5 flex items-start gap-1 text-[0.625rem] text-amber-400/80">
                    <AlertCircle size="0.625rem" className="mt-px shrink-0" />
                    <span>
                      {localizeUi("ui.connections.connectioneditor.onlyUseUrlsFromProvidersYouTrustAMalicious")}
                    </span>
                  </p>
                  {localProvider === "custom" && (
                    <p className="mt-1.5 flex items-start gap-1 text-[0.625rem] text-[var(--muted-foreground)]">
                      <AlertCircle size="0.625rem" className="mt-px shrink-0" />
                      <span>
                        <strong>{localizeUi("ui.connections.connectioneditor.windowsUsers")}</strong>{" "}
                        {localizeUi("ui.connections.connectioneditor.ifYourProxyOrLocalServerIsnTDetected")}{" "}
                        <em>
                          {localizeUi(
                            "ui.connections.connectioneditor.windowsSecurityFirewallNetworkProtectionAllowAnAppThrough",
                          )}
                        </em>{" "}
                        {localizeUi("ui.connections.connectioneditor.andAddNodeJsOrYourProxyApplication")}
                      </span>
                    </p>
                  )}
                </FieldGroup>
              )}
            </>
          )}

          {/* Own address: another path on the Connection's server, for this Model only */}
          {canOwnAddress &&
            (ownAddressOpen ? (
              <FieldGroup label={t("connections.ownAddress.label")} help={t("connections.ownAddress.help")}>
                <Input
                  data-own-address
                  value={localModelBaseUrl}
                  // Tab in the empty field takes the suggested path, the way a search box completes its hint.
                  onKeyDown={(event) => {
                    if (event.key === "Tab" && !event.shiftKey && !localModelBaseUrl.trim() && suggestedAddress) {
                      event.preventDefault();
                      applySuggestedAddress();
                    }
                  }}
                  onChange={(e) => {
                    setLocalModelBaseUrl(e.target.value);
                    markDirty();
                  }}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  inputMode="url"
                  aria-invalid={!!modelBaseUrlValidation.error}
                  className="w-full pointer-coarse:min-h-11"
                  placeholder={suggestedAddress ?? t("connections.ownAddress.placeholder")}
                />
                {suggestedAddress && localModelBaseUrl.trim() !== suggestedAddress && (
                  <button
                    type="button"
                    className="ov-own-address-suggest"
                    data-own-address-suggest
                    onClick={applySuggestedAddress}
                  >
                    {t("connections.ownAddress.suggest", { path: suggestedAddress })}
                  </button>
                )}
                {modelBaseUrlValidation.error ? (
                  <p className="mt-1 text-[0.625rem] text-[var(--destructive)]">{modelBaseUrlValidation.error}</p>
                ) : modelBaseUrlValidation.resolved ? (
                  <p
                    className="mt-1 text-[0.625rem] text-[var(--muted-foreground)] [overflow-wrap:anywhere]"
                    data-own-address-resolved
                  >
                    {t("connections.ownAddress.resolved", { address: modelBaseUrlValidation.resolved })}
                  </p>
                ) : modelBaseUrlValidation.value && modelBaseUrlValidation.value !== localModelBaseUrl.trim() ? (
                  <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.connections.connectioneditor.willSaveAs")} {modelBaseUrlValidation.value}
                  </p>
                ) : null}
                <p className="mt-1 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)] [overflow-wrap:anywhere]">
                  {t("connections.ownAddress.hint", { address: accountAddress })}
                </p>
              </FieldGroup>
            ) : (
              <div className="flex flex-wrap items-center gap-x-3">
                <button
                  type="button"
                  data-own-address-add
                  onClick={() => setOwnAddressOpen(true)}
                  className="flex min-h-11 items-center gap-1.5 rounded-lg text-xs font-semibold text-[var(--marinara-chat-chrome-accent,var(--foreground))] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)] md:min-h-8"
                >
                  <Plus size="0.875rem" aria-hidden />
                  {t("connections.ownAddress.add")}
                </button>
                {suggestedAddress && (
                  <button
                    type="button"
                    className="ov-own-address-suggest"
                    data-own-address-suggest
                    onClick={applySuggestedAddress}
                  >
                    {t("connections.ownAddress.suggestHint", { path: suggestedAddress })}
                  </button>
                )}
              </div>
            ))}

          {!accountLinked && localProvider === "image_generation" && (
            <FieldGroup label={localizeUi("ui.connections.connectioneditor.service")}>
              <div className="grid grid-cols-2 gap-1.5">
                {imageSources.map((src) => {
                  const isActive = selectedImageService === src.id;
                  const sourceName =
                    src.id === "atlas"
                      ? t("connections.mediaSources.atlas.name")
                      : src.id === "swarmui"
                        ? t("connections.mediaSources.swarmui.name")
                        : src.id === "zai"
                          ? t("connections.mediaSources.zai.name")
                          : src.id === "arli"
                            ? t("connections.mediaSources.arli.name")
                            : src.id === "codex_chatgpt"
                              ? t("connections.mediaSources.codexChatgpt.name")
                              : src.name;
                  const sourceDescription =
                    src.id === "fal"
                      ? t("connections.mediaSources.fal.imageDescription")
                      : src.id === "atlas"
                        ? t("connections.mediaSources.atlas.imageDescription")
                        : src.id === "swarmui"
                          ? t("connections.mediaSources.swarmui.imageDescription")
                          : src.id === "zai"
                            ? t("connections.mediaSources.zai.imageDescription")
                            : src.id === "arli"
                              ? t("connections.mediaSources.arli.imageDescription")
                              : src.id === "codex_chatgpt"
                                ? t("connections.mediaSources.codexChatgpt.imageDescription")
                                : src.id === "spicyapi"
                                  ? t("connections.mediaSources.spicyapi.imageDescription")
                                  : src.description;
                  if (imageLocked)
                    return <LockedService key={src.id} id={src.id} name={sourceName} description={sourceDescription} />;
                  return (
                    <button
                      key={src.id}
                      onClick={() => {
                        const previousSource = IMAGE_GENERATION_SOURCES.find(
                          (candidate) => candidate.id === selectedImageService,
                        );
                        const shouldSeedBaseUrl = !localBaseUrl || localBaseUrl === previousSource?.defaultBaseUrl;
                        setLocalImageGenerationSource(src.id);
                        setLocalImageService(src.id);
                        if (shouldSeedBaseUrl) {
                          setLocalBaseUrl(src.defaultBaseUrl);
                        }
                        if (src.id === "zai" && !ZAI_IMAGE_MODELS.some((model) => model.id === localModel.trim())) {
                          setLocalModel("glm-image");
                        }
                        if (src.id === "fal" && selectedImageService !== "fal") {
                          setLocalModel("fal-ai/flux/schnell");
                        }
                        if (src.id === "spicyapi" && selectedImageService !== "spicyapi") {
                          setLocalModel(SPICYAPI_IMAGE_MODELS[0]!.id);
                        }
                        if (src.id === "codex_chatgpt" && selectedImageService !== "codex_chatgpt") {
                          // The hidden Base URL and API key fields must not keep another service's values.
                          setLocalBaseUrl(src.defaultBaseUrl);
                          setLocalApiKey("");
                          setClearStoredApiKeyOnSave(true);
                          setLocalModel(CODEX_IMAGE_MODEL);
                        }
                        markDirty();
                      }}
                      className={cn(
                        "flex flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left text-[0.6875rem] transition-all",
                        isActive
                          ? "bg-[var(--mari-connection-tint)] text-[var(--mari-connection-ink)] shadow-[inset_0_0_0_1px_var(--mari-connection-ring)]"
                          : "text-[var(--muted-foreground)] shadow-[inset_0_0_0_1px_var(--border)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]",
                      )}
                    >
                      <div className="flex items-center gap-1.5">
                        <BrandMark of={src.id} className="h-3 w-3" />
                        <span className="font-medium">{sourceName}</span>
                        {isActive && <Check size="0.625rem" />}
                      </div>
                      <span className="text-[0.5625rem] opacity-70">{sourceDescription}</span>
                    </button>
                  );
                })}
              </div>
              {selectedImageService === "runpod_comfyui" && (
                <div className="mt-2 rounded-lg border border-amber-400/20 bg-amber-400/5 px-3 py-2 text-[0.625rem] text-amber-300/80">
                  <strong>{localizeUi("ui.connections.connectioneditor.runpodConfiguration")}</strong>{" "}
                  {localizeUi("ui.connections.connectioneditor.yourEndpointIdGoesInThe")}{" "}
                  <strong>{localizeUi("ui.connections.connectioneditor.endpointId")}</strong>{" "}
                  {localizeUi("ui.connections.connectioneditor.fieldBelowTheApiKeyIsYourRunpodApi")}{" "}
                  <strong>{localizeUi("ui.connections.connectioneditor.required")}</strong>{" "}
                  {localizeUi("ui.connections.connectioneditor.theEndpointExecutesTheWorkflowYouSupplyUse")}{" "}
                  <code>{"%prompt%"}</code>{" "}
                  {localizeUi("ui.connections.connectioneditor.placeholdersInTheCliptextencodeNode")}
                </div>
              )}
            </FieldGroup>
          )}

          {!accountLinked && localProvider === "video_generation" && (
            <FieldGroup label={localizeUi("ui.connections.connectioneditor.videoService")}>
              <div className="grid grid-cols-2 gap-1.5">
                {videoSources.map((src) => {
                  const isActive = selectedVideoProvider === src.id;
                  const sourceName =
                    src.id === "atlas"
                      ? t("connections.mediaSources.atlas.name")
                      : src.id === "swarmui"
                        ? t("connections.mediaSources.swarmui.name")
                        : src.name;
                  const sourceDescription =
                    src.id === "atlas"
                      ? t("connections.mediaSources.atlas.videoDescription")
                      : src.id === "swarmui"
                        ? t("connections.mediaSources.swarmui.videoDescription")
                        : src.id === "kling"
                          ? t("connections.mediaSources.kling.videoDescription")
                          : src.description;
                  if (videoLocked)
                    return <LockedService key={src.id} id={src.id} name={sourceName} description={sourceDescription} />;
                  return (
                    <button
                      key={src.id}
                      onClick={() => {
                        const previousSource = VIDEO_GENERATION_SOURCES.find(
                          (candidate) => candidate.id === selectedVideoProvider,
                        );
                        const shouldSeedBaseUrl = !localBaseUrl || localBaseUrl === previousSource?.defaultBaseUrl;
                        const previousDefaultModel = defaultVideoModelForService(selectedVideoDefaultsService);
                        const nextDefaultModel = defaultVideoModelForService(src.id);
                        const shouldSeedModel = !localModel || localModel === previousDefaultModel;
                        const nextDefaultsService = videoProviderServiceForModel(
                          src.id,
                          nextDefaultModel,
                          src.defaultBaseUrl,
                        );
                        setLocalVideoGenerationSource(src.id);
                        setLocalVideoService(nextDefaultsService);
                        setLocalVideoDefaults(createDefaultVideoGenerationProfile(nextDefaultsService));
                        if (shouldSeedBaseUrl) {
                          setLocalBaseUrl(src.defaultBaseUrl);
                        }
                        if (shouldSeedModel) {
                          setLocalModel(nextDefaultModel);
                        }
                        markDirty();
                      }}
                      className={cn(
                        "flex flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left text-[0.6875rem] transition-all",
                        isActive
                          ? "bg-[var(--mari-connection-tint)] text-[var(--mari-connection-ink)] shadow-[inset_0_0_0_1px_var(--mari-connection-ring)]"
                          : "text-[var(--muted-foreground)] shadow-[inset_0_0_0_1px_var(--border)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]",
                      )}
                    >
                      <div className="flex items-center gap-1.5">
                        <BrandMark of={src.id} className="h-3 w-3" />
                        <span className="font-medium">{sourceName}</span>
                        {isActive && <Check size="0.625rem" />}
                      </div>
                      <span className="text-[0.5625rem] opacity-70">{sourceDescription}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.connections.connectioneditor.sceneVideosAreGeneratedFromTheCurrentGameIllustration")}
              </p>
            </FieldGroup>
          )}

          {isAudioProvider && (
            <FieldGroup label={localizeUi("ui.connections.connectioneditor.audioSource")}>
              <div className="grid grid-cols-2 gap-1.5">
                {AUDIO_SOURCE_OPTIONS.filter((src) => src.id === localAudioSource).map((src) => (
                  <LockedService
                    key={src.id}
                    id={src.id}
                    name={src.name}
                    description={
                      src.id === "elevenlabs"
                        ? localizeUi("ui.connections.connectioneditor.speechSoundEffectsAndMusicGeneration")
                        : src.id === "openai"
                          ? localizeUi("ui.connections.connectioneditor.openaiOrAnyCompatibleAudioSpeechEndpoint")
                          : src.id === "pockettts"
                            ? localizeUi("ui.connections.connectioneditor.localPocketttsServerFreePrivateOffline")
                            : localizeUi("ui.connections.connectioneditor.xaiGrokVoiceSynthesis")
                    }
                  />
                ))}
              </div>
            </FieldGroup>
          )}

          {isGenerativeAudioProvider && (
            <FieldGroup label={t("connections.audioGeneration.source")}>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {GENERATIVE_AUDIO_SOURCES.map((source) => (
                  <button
                    key={source}
                    type="button"
                    aria-pressed={localAudioGenerationSource === source}
                    onClick={() => {
                      if (source === localAudioGenerationSource) return;
                      const before = GENERATIVE_AUDIO_DEFAULTS[localAudioGenerationSource];
                      const next = GENERATIVE_AUDIO_DEFAULTS[source];
                      if (!before.baseUrl || !localBaseUrl || localBaseUrl === before.baseUrl)
                        setLocalBaseUrl(next.baseUrl);
                      if (!before.model || !localModel || currentElevenLabsAudioModel(localModel) === before.model)
                        setLocalModel(next.model);
                      if (
                        !before.soundEffectsModel ||
                        !localAudioSoundEffectsModel ||
                        currentElevenLabsAudioModel(localAudioSoundEffectsModel) === before.soundEffectsModel
                      )
                        setLocalAudioSoundEffectsModel(next.soundEffectsModel);
                      setLocalAudioGenerationSource(source);
                      // Credentials cannot silently move to a different service.
                      setLocalApiKey("");
                      setClearStoredApiKeyOnSave(
                        conn?.provider !== "audio_generation" ||
                          source !== (conn.audioGenerationSource ?? "elevenlabs"),
                      );
                      markDirty();
                    }}
                    className={cn(
                      "flex min-w-0 flex-col gap-1 rounded-lg px-2.5 py-2 text-left text-xs ring-1 transition-colors",
                      localAudioGenerationSource === source
                        ? "bg-[var(--primary)]/10 text-[var(--foreground)] ring-[var(--primary)]/40"
                        : "bg-[var(--secondary)] text-[var(--muted-foreground)] ring-[var(--border)] hover:bg-[var(--accent)]",
                    )}
                  >
                    <span className="flex items-center gap-1.5 font-medium">
                      {t(`connections.audioGeneration.sources.${source}`)}
                      {localAudioGenerationSource === source && <Check size="0.625rem" />}
                    </span>
                    <span className="text-[0.625rem] leading-relaxed">
                      {t(`connections.audioGeneration.sourceDescriptions.${source}`)}
                    </span>
                  </button>
                ))}
              </div>
              {localAudioGenerationSource === "sunoapi" && (
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium">{t("connections.audioGeneration.callbackUrl")}</span>
                  <Input
                    value={localAudioGenerationCallbackUrl}
                    type="url"
                    onChange={(event) => {
                      setLocalAudioGenerationCallbackUrl(event.target.value);
                      markDirty();
                    }}
                    className="w-full pointer-coarse:min-h-11"
                  />
                </label>
              )}
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">{t("connections.audioGeneration.sfxModel")}</span>
                <Input
                  value={localAudioSoundEffectsModel}
                  onChange={(event) => {
                    setLocalAudioSoundEffectsModel(event.target.value);
                    markDirty();
                  }}
                  placeholder={
                    GENERATIVE_AUDIO_DEFAULTS[localAudioGenerationSource].soundEffectsModel ||
                    t("connections.audioGeneration.sameModel")
                  }
                  className="w-full pointer-coarse:min-h-11"
                />
              </label>
              {localAudioGenerationSource === "custom" && (
                <div className="space-y-3">
                  <div className="block space-y-1.5">
                    <span className="text-xs">{t("connections.gameAudio.format")}</span>
                    <Select
                      label={t("connections.gameAudio.format")}
                      value={localAudioGenerationFormat}
                      onChange={(next) => {
                        setLocalAudioGenerationFormat(next as "binary" | "chat_completions");
                        markDirty();
                      }}
                      className="mari-chrome-field w-full pointer-coarse:min-h-11"
                      options={[
                        { value: "binary", label: t("connections.gameAudio.binary") },
                        { value: "chat_completions", label: t("connections.gameAudio.chatCompletions") },
                      ]}
                    />
                  </div>
                  {(
                    [
                      ["music", localAudioMusicEndpoint, setLocalAudioMusicEndpoint],
                      ["sfx", localAudioSoundEffectsEndpoint, setLocalAudioSoundEffectsEndpoint],
                    ] as const
                  ).map(([kind, value, setValue]) => (
                    <label key={kind} className="block space-y-1.5">
                      <span className="text-xs">
                        {t(
                          kind === "music"
                            ? "connections.gameAudio.musicEndpoint"
                            : "connections.gameAudio.sfxEndpoint",
                        )}
                      </span>
                      <Input
                        value={value}
                        onChange={(event) => {
                          setValue(event.target.value);
                          markDirty();
                        }}
                        placeholder={t("connections.gameAudio.endpointExample", {
                          path:
                            localAudioGenerationFormat === "chat_completions"
                              ? "chat/completions"
                              : "audio/generations",
                        })}
                        className="w-full pointer-coarse:min-h-11"
                      />
                    </label>
                  ))}
                </div>
              )}
              <SettingsSwitch
                label={t("connections.audioGeneration.soundEffects")}
                checked={localAudioSoundEffects}
                onChange={(value) => {
                  setLocalAudioSoundEffects(value);
                  markDirty();
                }}
              />
              <SettingsSwitch
                label={t("connections.audioGeneration.music")}
                checked={localAudioMusic}
                onChange={(value) => {
                  setLocalAudioMusic(value);
                  markDirty();
                }}
              />
            </FieldGroup>
          )}

          {/* Model Selection */}
          <FieldGroup
            label={
              isGenerativeAudioProvider
                ? t("connections.audioGeneration.musicModel")
                : localizeUi("ui.connections.connectioneditor.model")
            }
          >
            {isGrokSubscriptionProvider && (
              // An empty model id lets the Grok CLI pick its own default.
              <Button aria-pressed={!localModel} onClick={() => selectModel({ model: "" })} className="mb-2">
                {!localModel && <Check aria-hidden="true" />}
                {localizeUi("ui.connections.connectioneditor.useGrokCliDefault")}
              </Button>
            )}
            {modelSummary ? (
              <div className="ov-field-model" data-model-summary>
                <b>{localModel}</b>
                {modelSummary !== true && <span className="ov-field-model__facts">{modelSummary}</span>}
                <button type="button" className="ov-conn__link" onClick={() => setModelListOpen(true)}>
                  {t("connections.editor.changeModel")}
                </button>
              </div>
            ) : (
              <ConnectionModelPicker
                className="h-80 overflow-hidden rounded-xl border border-[var(--border)]"
                connection={{
                  id: connectionDetailId,
                  name: localName,
                  provider: localProvider,
                  model: localModel,
                  pinnedModels: (conn as { pinnedModels?: unknown }).pinnedModels,
                  accountId,
                }}
                accountName={linkedAccount?.name}
                builtInModels={providerModels}
                onChoose={async (choice) => {
                  await selectModel(choice);
                  setModelListOpen(false);
                }}
                // The Grok CLI keeps its own "Use the Grok CLI default" button above.
                offerDefault={!isGrokSubscriptionProvider}
                onPickDefault={() => selectModel({ model: "" })}
                // The models at the Own address being typed, not the Connection's own path.
                listAddress={ownListAddress}
                fallbackAddress={(ownListAddress ?? savedOwnAddress) && accountAddress ? accountAddress : undefined}
              />
            )}
            {!modelSummary && !!selectedModelInfo?.context && (
              <p className="mt-2 flex flex-wrap gap-x-4 text-[0.6875rem] text-[var(--muted-foreground)]">
                <span>
                  {localizeUi("ui.connections.connectioneditor.context")}{" "}
                  <strong className="font-medium text-[var(--foreground)]">
                    {formatContext(selectedModelInfo.context)}
                  </strong>
                </span>
                {selectedModelInfo.maxOutput > 0 && (
                  <span>
                    {localizeUi("ui.connections.connectioneditor.maxOutput")}{" "}
                    <strong className="font-medium text-[var(--foreground)]">
                      {formatContext(selectedModelInfo.maxOutput)}
                    </strong>
                  </span>
                )}
              </p>
            )}
            {selectedPrice && (
              <p
                data-model-price
                className="mt-2 whitespace-pre-line px-3 text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]"
              >
                {selectedPrice.full}
              </p>
            )}
          </FieldGroup>

          {isChatProvider(localProvider) && (
            <FieldGroup label={t("connections.editor.imageInput.label")}>
              <Select
                value={localImageInput}
                label={t("connections.editor.imageInput.label")}
                onChange={(next) => {
                  setLocalImageInput(next as "" | "reads" | "text");
                  markDirty();
                }}
                className="mari-chrome-field w-full pointer-coarse:min-h-11"
                options={[
                  { value: "", label: t("connections.editor.imageInput.auto") },
                  { value: "reads", label: t("connections.editor.imageInput.reads") },
                  { value: "text", label: t("connections.editor.imageInput.text") },
                ]}
              />
            </FieldGroup>
          )}

          {/* RunPod Endpoint ID */}
          {localProvider === "image_generation" && selectedImageService === "runpod_comfyui" && (
            <FieldGroup label={localizeUi("ui.connections.connectioneditor.runpodEndpointId")}>
              <Input
                type="text"
                value={localImageEndpointId}
                onChange={(e) => {
                  setLocalImageEndpointId(e.target.value);
                  markDirty();
                }}
                placeholder={localizeUi("ui.connections.connectioneditor.abc123def456")}
                className="w-full pointer-coarse:min-h-11"
              />
            </FieldGroup>
          )}

          {usesComfyUiWorkflow && (
            <FieldGroup
              label={localizeUi("ui.connections.connectioneditor.comfyuiWorkflowValue1", {
                value1:
                  localProvider === "video_generation" || selectedImageService === "runpod_comfyui"
                    ? localizeUi("ui.agents.tooleditor.required")
                    : localizeUi("ui.connections.connectioneditor.optional"),
              })}
            >
              <Textarea
                ref={comfyWorkflowTextareaRef}
                value={localComfyuiWorkflow}
                onChange={(e) => {
                  setLocalComfyuiWorkflow(e.target.value);
                  markDirty();
                }}
                placeholder={localizeUi(
                  "ui.connections.connectioneditor.pasteWorkflowJsonHereExportedFromComfyuiViaSave",
                )}
                aria-invalid={!!comfyWorkflowValidation?.parseError || !!swarmUiWorkflowError}
                className="max-h-[300px] min-h-[120px] w-full font-mono"
              />
              {swarmUiWorkflowError && (
                <p className="mt-1 flex items-start gap-1 text-[0.625rem] text-[var(--destructive)]">
                  <AlertCircle size="0.625rem" className="mt-px shrink-0" />
                  {swarmUiWorkflowError}
                </p>
              )}
              {comfyWorkflowValidation?.parseError && (
                <p className="mt-1 flex items-start gap-1 text-[0.625rem] text-[var(--destructive)]">
                  <AlertCircle size="0.625rem" className="mt-px shrink-0" />
                  {comfyWorkflowValidation.charPos !== null ? (
                    <button
                      onClick={handleJumpToJsonError}
                      className="underline decoration-dotted cursor-pointer text-left text-[var(--marinara-app-accent-static)] hover:text-[var(--marinara-app-accent-static)]/80"
                    >
                      {comfyWorkflowValidation.label}
                    </button>
                  ) : (
                    comfyWorkflowValidation.label
                  )}
                </p>
              )}
              {comfyWorkflowValidation &&
                !comfyWorkflowValidation.parseError &&
                comfyWorkflowValidation.missing.length > 0 && (
                  <p className="mt-1 flex items-start gap-1 text-[0.625rem] text-amber-400">
                    <AlertCircle size="0.625rem" className="mt-px shrink-0" />
                    <span>
                      {comfyWorkflowValidation.missing.some((m) => m.critical) && (
                        <>
                          <strong>{localizeUi("ui.connections.connectioneditor.prompt")}</strong>{" "}
                          {localizeUi("ui.connections.connectioneditor.placeholderNotFoundPromptsWonTBeInjected")}{" "}
                        </>
                      )}
                      {comfyWorkflowValidation.missing.some((m) => !m.critical) && (
                        <>
                          {localizeUi("ui.connections.connectioneditor.unused")}{" "}
                          {comfyWorkflowValidation.missing
                            .filter((m) => !m.critical)
                            .map((m) => m.label)
                            .join(", ")}
                          .
                        </>
                      )}
                    </span>
                  </p>
                )}
              {localProvider === "image_generation" &&
                localComfyuiWorkflow.trim() &&
                !comfyWorkflowValidation?.parseError && (
                  <ComfyWorkflowCheck
                    workflow={localComfyuiWorkflow}
                    blanksFilled={localImageDefaults?.comfyui?.uploadPlaceholderOnMissingReference === true}
                    imagePlaceholdersOnly={selectedImageService === "swarmui"}
                  />
                )}
              <p className="text-[0.55rem] text-[var(--muted-foreground)] mt-1">
                {localizeUi("ui.connections.connectioneditor.exportYourWorkflowFromComfyuiUsing")}{" "}
                <strong>{localizeUi("ui.connections.connectioneditor.saveApiFormat")}</strong>{" "}
                {localizeUi("ui.connections.connectioneditor.inTheMenu")}{" "}
                {localProvider === "video_generation" ? (
                  <>
                    {localizeUi("ui.connections.connectioneditor.useAVideoOutputNodeSuchAs")}{" "}
                    <strong>{localizeUi("ui.connections.connectioneditor.savevideo")}</strong>
                    {localizeUi("ui.connections.connectioneditor.marinaraDownloadsTheMp4ReportedInTheWorkflowS")}{" "}
                    <code>{"gifs"}</code> {localizeUi("ui.noodle.noodlehome.or")} <code>{"images"}</code>{" "}
                    {localizeUi("ui.connections.connectioneditor.output")}
                  </>
                ) : (
                  <>
                    {localizeUi("ui.connections.connectioneditor.placeholdersLike")} <code>{"%prompt%"}</code>,{" "}
                    <code>{"%steps%"}</code>, <code>{"%sampler%"}</code>
                    {localizeUi(
                      "ui.connections.connectioneditor.andReferenceImagePlaceholdersWillBeReplacedAtGeneration",
                    )}
                  </>
                )}
              </p>
            </FieldGroup>
          )}

          {localProvider === "image_generation" && (
            <FieldGroup label={localizeUi("ui.connections.connectioneditor.imagePromptingInstructions")}>
              <Textarea
                value={localImagePromptInstructions}
                maxLength={MAX_IMAGE_PROMPT_INSTRUCTIONS_LENGTH}
                onChange={(event) => {
                  setLocalImagePromptInstructions(event.target.value);
                  markDirty();
                }}
                placeholder={localizeUi("ui.connections.connectioneditor.imagePromptingInstructionsPlaceholder")}
                rows={4}
                className="mari-chrome-field min-h-[96px] w-full"
              />
            </FieldGroup>
          )}

          {localProvider === "image_generation" && (
            <FieldGroup
              label={t("connections.editor.imageReferences.label")}
              help={t("connections.editor.imageReferences.help")}
            >
              <ConnectionSelect
                job={t("connections.picker.job.referencePictures")}
                kind="image"
                aria-label={t("connections.editor.imageReferences.label")}
                value={localImageReferenceConnectionId || null}
                onChange={(next) => {
                  setLocalImageReferenceConnectionId(next ?? "");
                  markDirty();
                }}
                defaultLabel={t("connections.editor.imageReferences.this")}
                rowFilter={(row) => row.id !== connectionDetailId}
              />
              {imageReferenceRow?.takesReferencePicturesItself === false && (
                <p role="status" className="mt-1.5 text-xs leading-relaxed text-[var(--muted-foreground)]">
                  {t("connections.editor.imageReferences.unsupported", { name: imageReferenceRow.name })}
                </p>
              )}
            </FieldGroup>
          )}

          {isVideoGenerationProvider && (
            <FieldGroup label={localizeUi("ui.connections.connectioneditor.videoPromptingInstructions")}>
              <Textarea
                value={localVideoPromptInstructions}
                maxLength={MAX_IMAGE_PROMPT_INSTRUCTIONS_LENGTH}
                onChange={(event) => {
                  setLocalVideoPromptInstructions(event.target.value);
                  markDirty();
                }}
                placeholder={localizeUi("ui.connections.connectioneditor.videoPromptingInstructionsPlaceholder")}
                rows={4}
                className="mari-chrome-field min-h-[96px] w-full"
              />
            </FieldGroup>
          )}

          {supportsGptImageQuality && (
            <FieldGroup label={localizeUi("ui.connections.connectioneditor.gptImageQuality")}>
              <Select
                label={localizeUi("ui.connections.connectioneditor.gptImageQuality")}
                value={effectiveImageGenerationQuality}
                onChange={(next) => {
                  setLocalImageGenerationQuality(next as ImageGenerationQuality);
                  markDirty();
                }}
                className="mari-chrome-field w-full pointer-coarse:min-h-11"
                options={[
                  { value: "auto", label: localizeUi("ui.connections.connectioneditor.imageQualityAuto") },
                  { value: "low", label: localizeUi("ui.connections.connectioneditor.imageQualityLow") },
                  { value: "medium", label: localizeUi("ui.connections.connectioneditor.imageQualityMedium") },
                  { value: "high", label: localizeUi("ui.connections.connectioneditor.imageQualityHigh") },
                  ...(isOpenAIGptImage25Model(localModel)
                    ? [
                        { value: "xhigh", label: localizeUi("ui.connections.connectioneditor.imageQualityExtraHigh") },
                        { value: "max", label: localizeUi("ui.connections.connectioneditor.imageQualityMax") },
                      ]
                    : []),
                ]}
              />
            </FieldGroup>
          )}

          {/* Transparent backgrounds */}
          {localProvider === "image_generation" && (
            <FieldGroup
              label={t("connections.editor.imageTransparency.label")}
              help={t("connections.editor.imageTransparency.help")}
            >
              <Select
                label={t("connections.editor.imageTransparency.label")}
                value={localImageTransparency}
                onChange={(next) => {
                  setLocalImageTransparency(next as "" | "supported" | "unsupported");
                  markDirty();
                }}
                className="mari-chrome-field w-full pointer-coarse:min-h-11"
                options={[
                  {
                    value: "",
                    label: t(
                      imageTransparencyAutomatic
                        ? "connections.editor.imageTransparency.autoSupported"
                        : "connections.editor.imageTransparency.autoUnsupported",
                    ),
                  },
                  { value: "supported", label: t("connections.editor.imageTransparency.supported") },
                  { value: "unsupported", label: t("connections.editor.imageTransparency.unsupported") },
                ]}
              />
            </FieldGroup>
          )}

          {localProvider === "image_generation" &&
            !["comfyui", "swarmui", "runpod_comfyui", "automatic1111", "drawthings", "pollinations"].includes(
              selectedImageService,
            ) && (
              <CustomParametersInput
                value={localDefaultParameters.customParameters}
                onChange={(customParameters) => {
                  setLocalDefaultParameters((current) => ({ ...current, customParameters }));
                  markDirty();
                }}
                placeholder={localizeUi("settings.connection.imageCustomParameters.example")}
              />
            )}

          {imageDefaultsFields}

          {localProvider === "video_generation" && localVideoDefaults && (
            <VideoGenerationDefaultsPanel
              value={localVideoDefaults}
              source={selectedVideoProvider}
              model={localModel}
              listedLimits={
                remoteModels.find((entry) => entry.id === (localModel.trim() || DEFAULT_VIDEO_MODELS.openrouter))
                  ?.videoLimits
              }
              remoteLoras={remoteLoras}
              expanded={videoDefaultsExpanded}
              onExpandedChange={setVideoDefaultsExpanded}
              onChange={(next) => {
                setLocalVideoDefaults(sanitizeVideoGenerationProfile(next));
                markDirty();
              }}
              onReset={() => {
                setLocalVideoDefaults(createDefaultVideoGenerationProfile(selectedVideoDefaultsService));
                markDirty();
              }}
            />
          )}

          {!isMediaGenerationProvider && (
            <FieldGroup label={localizeUi("ui.connections.connectioneditor.maxContextWindow")}>
              <div className="flex items-center gap-3">
                <DraftNumberInput
                  commitOnValidChange
                  ariaLabel={localizeUi("ui.connections.connectioneditor.maxContextWindow")}
                  value={localMaxContext}
                  min={1}
                  selectOnFocus
                  onCommit={(nextValue, typed) => {
                    setLocalMaxContext(nextValue);
                    // A blur without typing must not claim a server- or catalog-sourced size as the user's.
                    if (typed) setLocalMaxContextSource("user");
                    markDirty();
                  }}
                  className="mari-chrome-field w-40 pointer-coarse:min-h-11"
                />
                <span className="text-xs text-[var(--muted-foreground)]">
                  {localizeUi("ui.connections.connectioneditor.contextTokens", {
                    count: localMaxContext,
                    tokens: formatContext(localMaxContext),
                  })}
                </span>
              </div>
              {/* A server of your own that reported no context size keeps the 32K default (128K before), which it
                  may not have. */}
              {maxContextOrigin === "assumed" &&
                (localProvider === "custom" || localProvider === "openai") &&
                (localTreatAsLocalEndpoint || isLocalServerAddress(localBaseUrl)) && (
                  <p className="mt-1 text-[0.6875rem] text-[var(--muted-foreground)]" data-local-context-hint="">
                    {t("connections.editor.localContextHint", { value: formatContext(localMaxContext) })}
                  </p>
                )}
              {/* Where the size came from, so a reload that keeps it (or a server that reports it) is visible. */}
              {(maxContextOrigin === "user" || maxContextOrigin === "server" || maxContextOrigin === "catalog") && (
                <p
                  className="mt-1 text-[0.6875rem] text-[var(--muted-foreground)]"
                  data-max-context-origin={maxContextOrigin}
                >
                  {t(`connections.editor.maxContextOrigin.${maxContextOrigin}`)}
                </p>
              )}
            </FieldGroup>
          )}
          {/* ── Max output tokens: the connection's output ceiling; Professor Mari's cut-off note opens it here ── */}
          {!isMediaGenerationProvider && !isLocalAuthProvider && (
            <div data-connection-field="maxOutputTokens" className="-m-2 rounded-lg p-2">
              <FieldGroup
                label={t("connections.editor.maxOutputTokens")}
                help={t("connections.editor.maxOutputTokensHelp")}
              >
                <div className="flex items-center gap-3">
                  <DraftNumberInput
                    commitOnValidChange
                    allowEmpty
                    value={localMaxTokensOverride}
                    min={0}
                    selectOnFocus
                    placeholder={t("connections.editor.maxOutputAutomatic")}
                    onCommit={(nextValue) => {
                      setLocalMaxTokensOverride(nextValue && nextValue > 0 ? nextValue : null);
                      markDirty();
                    }}
                    ariaLabel={t("connections.editor.maxOutputTokens")}
                    className="mari-chrome-field w-40 pointer-coarse:min-h-11"
                  />
                  <span className="text-xs text-[var(--muted-foreground)]">
                    {localMaxTokensOverride
                      ? localizeUi("ui.connections.connectioneditor.tokensMax", {
                          count: localMaxTokensOverride,
                          tokens: localMaxTokensOverride.toLocaleString(),
                        })
                      : selectedModelInfo?.maxOutput && selectedModelInfo.maxOutput > 0
                        ? t("connections.editor.maxOutputAutomaticModel", {
                            value: formatContext(selectedModelInfo.maxOutput),
                          })
                        : t("connections.editor.maxOutputAutomaticUnknown")}
                  </span>
                </div>
                <MaxOutputContextWarning maxOutput={localMaxTokensOverride} maxContext={localMaxContext} />
              </FieldGroup>
            </div>
          )}
        </EditorSection>

        <EditorSection
          title={t(
            isMediaGenerationProvider
              ? "connections.editor.section.generationDefaults"
              : "connections.editor.section.chatDefaults",
          )}
        >
          {!isMediaGenerationProvider && (
            <FieldGroup label={localizeUi("ui.connections.connectioneditor.promptPresetOverride")}>
              <Select
                label={localizeUi("ui.connections.connectioneditor.promptPresetOverride")}
                value={localPromptPresetId}
                onChange={(next) => {
                  setLocalPromptPresetId(next);
                  markDirty();
                }}
                className="mari-chrome-field w-full pointer-coarse:min-h-11"
                options={[
                  { value: "", label: localizeUi("ui.connections.connectioneditor.useChatSPromptPreset") },
                  ...describedSelectOptions(allPresets ?? []),
                ]}
              />
            </FieldGroup>
          )}

          {!isMediaGenerationProvider && (
            <FieldGroup label={localizeUi("ui.connections.connectioneditor.defaultChatParameters")}>
              <SettingsSwitch
                label={localizeUi("ui.connections.connectioneditor.useCustomDefaultsForThisConnection")}
                checked={localDefaultParametersEnabled}
                onChange={(checked) => {
                  setLocalDefaultParametersEnabled(checked);
                  // A model with no saved defaults starts with each setting as it is sent now (its switch on at its
                  // current value, or off), so turning this on changes nothing that is sent (QC panel 4, #4).
                  if (checked && !parseEditableGenerationParameters(conn?.defaultParameters)) {
                    setLocalDefaultParameters((current) =>
                      seedConnectionDefaults(current, parameterPreview.data?.parameters),
                    );
                  }
                  markDirty();
                }}
              />

              {localDefaultParametersEnabled ? (
                <div className="rounded-xl border border-[var(--border)] p-3">
                  <p className="mb-3 text-[0.625rem] text-[var(--muted-foreground)]">
                    {localizeUi(
                      parameterPreview.isError
                        ? "generationParameters.effective.unavailable"
                        : "generationParameters.effective.connectionBaseline",
                    )}
                  </p>
                  <MaxOutputContextWarning
                    maxOutput={localDefaultParameters.maxTokens}
                    maxContext={localMaxContext}
                    className="mb-3"
                  />
                  <GenerationParametersFields
                    effectiveParameters={parameterPreview.data?.parameters}
                    provider={localProvider}
                    model={localModel}
                    baseUrl={localBaseUrl}
                    treatAsLocalEndpoint={localTreatAsLocalEndpoint}
                    modelCapabilities={selectedModelCapabilities}
                    value={localDefaultParameters}
                    showServiceTier={localProvider === "openrouter" || localProvider === "nanogpt"}
                    showCustomHeaders={
                      !["openai_chatgpt", "claude_subscription", "grok_subscription"].includes(localProvider)
                    }
                    enabledParametersFallback={STRICT_CONNECTION_PARAMETER_SEND_DEFAULTS}
                    onChange={(next) => {
                      setLocalDefaultParameters(next);
                      markDirty();
                    }}
                  />
                </div>
              ) : null}
            </FieldGroup>
          )}

          {/* Prompt Caching (Anthropic, and Claude, Gemini and Qwen on OpenRouter) */}
          {(localProvider === "anthropic" || localProvider === "openrouter") && (
            <FieldGroup label={localizeUi("ui.connections.connectioneditor.promptCaching")}>
              <SettingsSwitch
                label={localizeUi("ui.connections.connectioneditor.enablePromptCaching")}
                checked={localEnableCaching}
                onChange={(checked) => {
                  setLocalEnableCaching(checked);
                  if (!checked) setLocalAnthropicExtendedCacheTtl(false);
                  markDirty();
                }}
              />
              <p className="text-[0.625rem] text-[var(--muted-foreground)] px-2">
                {localProvider === "anthropic"
                  ? localizeUi("ui.connections.connectioneditor.cachesTheSystemPromptExplicitlyAndUsesAutomaticCaching")
                  : localizeUi(
                      "ui.connections.connectioneditor.onOpenrouterAddsCacheControlForModelsThatSupportExplicitCaching",
                    )}
              </p>
              {localEnableCaching && (
                <div className="mt-2 space-y-2">
                  <SettingsSwitch
                    label={localizeUi("ui.connections.connectioneditor.extendedTokenCaching1Hour")}
                    checked={localAnthropicExtendedCacheTtl}
                    onChange={(checked) => {
                      setLocalAnthropicExtendedCacheTtl(checked);
                      markDirty();
                    }}
                  />
                  <p className="px-2 text-[0.625rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.connections.connectioneditor.keepsAnthropicCacheEntriesAliveForOneHourInstead")}
                  </p>
                  <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] px-3 py-2">
                    <div className="min-w-0">
                      <span className="block text-sm font-medium">
                        {localizeUi("ui.connections.connectioneditor.cacheDepth")}
                      </span>
                      <span className="block text-[0.625rem] text-[var(--muted-foreground)]">
                        {localizeUi("ui.connections.connectioneditor.messagesBackFromTheNewestTurn")}
                      </span>
                    </div>
                    <DraftNumberInput
                      commitOnValidChange
                      value={localCachingAtDepth}
                      min={0}
                      max={MAX_CACHING_AT_DEPTH}
                      onCommit={(value) => {
                        setLocalCachingAtDepth(normalizeCachingAtDepth(value));
                        markDirty();
                      }}
                      className="mari-chrome-field w-20 shrink-0 text-right pointer-coarse:min-h-11"
                      selectOnFocus
                    />
                  </label>
                </div>
              )}
            </FieldGroup>
          )}

          {isVideoGenerationProvider && selectedVideoDefaultsService === "seedance" && localVideoDefaults && (
            <FieldGroup label={localizeUi("ui.connections.connectioneditor.seedanceReferences")}>
              <div className="mx-2 mt-2 space-y-2 rounded-lg border border-[var(--border)] p-2">
                <SettingsSwitch
                  label={localizeUi("ui.connections.connectioneditor.uploadSeedanceReferenceFramesTemporarily")}
                  checked={localVideoDefaults.seedance.temporaryPublicReferenceUploadEnabled}
                  onChange={(checked) => {
                    setLocalVideoDefaults(
                      sanitizeVideoGenerationProfile({
                        ...localVideoDefaults,
                        service: "seedance",
                        seedance: {
                          ...localVideoDefaults.seedance,
                          temporaryPublicReferenceUploadEnabled: checked,
                        },
                      }),
                    );
                    markDirty();
                  }}
                  description={localizeUi(
                    "ui.connections.connectioneditor.usesTemporaryPublicLinksWhenSeedanceNeedsFirstLast",
                  )}
                  className="p-1"
                />
                {localVideoDefaults.seedance.temporaryPublicReferenceUploadEnabled && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border)] px-2 py-1.5">
                    <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                      {localizeUi("ui.connections.connectioneditor.temporaryLinkLifetime")}
                    </span>
                    <Select
                      label={localizeUi("ui.connections.connectioneditor.temporaryLinkLifetime")}
                      value={localVideoDefaults.seedance.temporaryPublicReferenceUploadExpiry}
                      onChange={(next) => {
                        const expiry = next as VideoReferenceUploadExpiry;
                        setLocalVideoDefaults(
                          sanitizeVideoGenerationProfile({
                            ...localVideoDefaults,
                            service: "seedance",
                            seedance: {
                              ...localVideoDefaults.seedance,
                              temporaryPublicReferenceUploadExpiry: expiry,
                            },
                          }),
                        );
                        markDirty();
                      }}
                      className="mari-chrome-field pointer-coarse:min-h-11"
                      options={VIDEO_REFERENCE_UPLOAD_EXPIRY_OPTIONS}
                    />
                  </div>
                )}
                <p className="px-1 text-[0.55rem] leading-relaxed text-[var(--muted-foreground)]">
                  {localizeUi("ui.connections.connectioneditor.keepThisOffIfYouDoNotWantLocal")}
                </p>
              </div>
            </FieldGroup>
          )}

          {isClaudeSubscriptionProvider && (
            <FieldGroup label={localizeUi("ui.connections.connectioneditor.promptCaching")}>
              <SettingsSwitch
                label={localizeUi("ui.connections.connectioneditor.extendedTokenCaching1Hour")}
                description={localizeUi("ui.connections.connectioneditor.subscriptionExtendedCacheDescription")}
                checked={localAnthropicExtendedCacheTtl}
                onChange={(checked) => {
                  setLocalAnthropicExtendedCacheTtl(checked);
                  markDirty();
                }}
              />
            </FieldGroup>
          )}

          {/* Claude (Subscription) — Fast Mode toggle */}
          {isClaudeSubscriptionProvider && (
            <FieldGroup label={localizeUi("ui.connections.connectioneditor.fastMode")}>
              <SettingsSwitch
                label={
                  <span className="font-medium text-[var(--foreground)]">
                    {localizeUi("ui.connections.connectioneditor.useClaudeCodeFastModeRouting")}
                  </span>
                }
                description={
                  <span className="mt-0.5 block text-[var(--muted-foreground)]">
                    <strong className="text-amber-400">
                      {localizeUi("ui.connections.connectioneditor.mostUsersShouldLeaveThisOff")}
                    </strong>{" "}
                    {localizeUi("ui.connections.connectioneditor.fastModeHelp")}
                  </span>
                }
                checked={localClaudeFastMode}
                onChange={async (next) => {
                  if (next) {
                    const confirmed = await showConfirmDialog({
                      title: localizeUi("ui.connections.connectioneditor.youDonTWantThisSettingOn"),
                      message: localizeUi("ui.connections.connectioneditor.fastModeConfirm"),
                      confirmLabel: localizeUi("ui.connections.connectioneditor.enableAnyway"),
                      cancelLabel: localizeUi("ui.connections.connectioneditor.keepItOff"),
                      tone: "destructive",
                    });
                    if (!confirmed) return;
                  }
                  setLocalClaudeFastMode(next);
                  markDirty();
                }}
                labelPosition="start"
                className="items-start justify-between rounded-xl border border-[var(--border)] px-3 py-2.5"
                labelClassName="min-w-0 flex-1 text-[0.6875rem] leading-relaxed"
              />
            </FieldGroup>
          )}
        </EditorSection>

        {/* A row's own job fields; the job settings window shows the same part for the job's current model. */}
        {decisionFields}
        {isAudioProvider && voiceFields}

        {/* Every field here is for text Models; image, video, voice and decision Models have none, so no card. */}
        {!isMediaGenerationProvider && (
          <EditorSection title={t("connections.editor.section.advanced")} advanced>
            <div className="grid gap-6 empty:hidden sm:grid-cols-2">
              {!isMediaGenerationProvider && (
                <FieldGroup label={localizeUi("ui.connections.connectioneditor.maxParallelAgentJobs")}>
                  <div className="flex items-center gap-3">
                    <DraftNumberInput
                      commitOnValidChange
                      value={localMaxParallelJobs}
                      min={1}
                      max={MAX_PARALLEL_JOBS}
                      selectOnFocus
                      onCommit={(nextValue) => {
                        setLocalMaxParallelJobs(normalizeMaxParallelJobs(nextValue));
                        markDirty();
                      }}
                      className="mari-chrome-field w-24 pointer-coarse:min-h-11"
                    />
                    <span className="text-xs text-[var(--muted-foreground)]">
                      {localizeUi("ui.connections.connectioneditor.parallelAgentJobs", { count: localMaxParallelJobs })}
                    </span>
                  </div>
                </FieldGroup>
              )}

              {/* Rate Limit (requests per minute) */}
              {!isMediaGenerationProvider && (
                <FieldGroup label={localizeUi("ui.connections.connectioneditor.maxRequestsPerMinute")}>
                  <div className="flex items-center gap-3">
                    <DraftNumberInput
                      commitOnValidChange
                      allowEmpty
                      value={localMaxRequestsPerMinute}
                      ariaLabel={localizeUi("ui.connections.connectioneditor.maxRequestsPerMinute")}
                      min={0}
                      max={600}
                      selectOnFocus
                      placeholder={localizeUi("ui.connections.connectioneditor.requestsPerMinuteUnlimited")}
                      onCommit={(nextValue) => {
                        setLocalMaxRequestsPerMinute(nextValue && nextValue > 0 ? Math.floor(nextValue) : null);
                        markDirty();
                      }}
                      className="mari-chrome-field w-32 pointer-coarse:min-h-11"
                    />
                    {localMaxRequestsPerMinute !== null && (
                      <span className="text-xs text-[var(--muted-foreground)]">
                        {localizeUi("ui.connections.connectioneditor.requestsPerMinute", {
                          count: localMaxRequestsPerMinute,
                        })}
                      </span>
                    )}
                  </div>
                </FieldGroup>
              )}
            </div>
            {/* The card is already the collapsed "More"; its fields show straight away when opened. */}
            {hasMoreFields && (
              <div className="space-y-6">
                {canTreatAsLocalEndpoint && !accountLinked && (
                  <FieldGroup label={localizeUi("ui.connections.connectioneditor.localCustomEndpoint")}>
                    <SettingsSwitch
                      label={localizeUi("ui.connections.connectioneditor.treatAsLocalCustomEndpoint")}
                      checked={localTreatAsLocalEndpoint}
                      onChange={(checked) => {
                        setLocalTreatAsLocalEndpoint(checked);
                        markDirty();
                      }}
                    />
                  </FieldGroup>
                )}

                {/* ── OpenRouter Provider Preference ── */}
                {localProvider === "openrouter" && (
                  <FieldGroup label={localizeUi("ui.connections.connectioneditor.preferredProvider")}>
                    <input
                      value={localOpenrouterProvider}
                      onChange={(e) => {
                        setLocalOpenrouterProvider(e.target.value);
                        markDirty();
                      }}
                      className="mari-chrome-field h-11 w-full px-3 text-xs md:h-9"
                      placeholder={localizeUi("ui.connections.connectioneditor.eGAnthropicGoogleAmazonBedrock")}
                    />
                  </FieldGroup>
                )}
              </div>
            )}
            {isChatProvider(localProvider) && captioningFields}
            {embeddingFields}
          </EditorSection>
        )}

        {testSection}
      </div>
    </SheetContext.Provider>
  );
  // New layout: the model opens as a Library editor page with the shared header and Save (overhaul rule).
  if (ovLook && !connectionId)
    return (
      <div className={cn("mari-editor-shell mari-connection-scope flex flex-1 flex-col overflow-hidden")}>
        <OvEditorHead
          section="connections"
          sectionLabel="Connections"
          onBack={closeEditor}
          lead={
            <ProviderIcon
              provider={localProvider}
              baseUrl={localBaseUrl}
              model={localModel}
              service={
                localProvider === "image_generation"
                  ? selectedImageService
                  : localProvider === "video_generation"
                    ? selectedVideoProvider
                    : localProvider === "audio"
                      ? localAudioSource
                      : null
              }
              name={localName}
              size="sm"
            />
          }
          title={localName}
          onTitleChange={(value) => {
            setLocalName(value);
            markDirty();
          }}
          titlePlaceholder={localizeUi("connections.editor.modelName")}
          // The address, the model and the jobs it does, so the title never shares its line with them (V-84).
          meta={
            [linkedAccount?.name, localModel.trim(), ...useFor.filter((item) => item.checked).map((item) => item.label)]
              .filter(Boolean)
              .join(" · ") || undefined
          }
          save={{
            dirty,
            saving: updateConnection.isPending || saveConnectionDefaults.isPending,
            error: !!saveError,
            disabled: !!swarmUiWorkflowError,
            onSave: handleSave,
          }}
          menu={[
            {
              label: localizeUi("ui.connections.connectioneditor.exportConnection"),
              icon: <Upload size={13} aria-hidden="true" />,
              onSelect: () => void handleExportConnection(),
            },
            {
              label: localizeUi("ui.connections.connectioneditor.deleteConnection"),
              icon: <Trash2 size={13} aria-hidden="true" />,
              danger: true,
              onSelect: () => void handleDelete(),
            },
          ]}
        />
        <div className="mari-editor-content max-md:p-4">
          <div className="mari-editor-content-inner mari-editor-content-inner--fill">{fieldsBody}</div>
        </div>
      </div>
    );
  return (
    <Modal
      open
      onClose={handleClose}
      title={localName || localModel}
      width="max-w-lg"
      panelClassName="mari-editor-shell"
      closeDisabled={editorBusy}
      titleSlot={
        <div className="flex min-w-0 items-center gap-2.5">
          <ProviderIcon
            provider={localProvider}
            baseUrl={localBaseUrl}
            model={localModel}
            service={
              localProvider === "image_generation"
                ? selectedImageService
                : localProvider === "video_generation"
                  ? selectedVideoProvider
                  : localProvider === "audio"
                    ? localAudioSource
                    : null
            }
            name={localName}
            size="sm"
          />
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold">{localName || localModel}</h2>
            <p className="truncate text-[0.6875rem] text-[var(--muted-foreground)]">
              {[usesLoadedModel ? t("connections.loadedModel.subtitle") : localModel, linkedAccount?.name]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </div>
      }
      footer={
        <div className="mari-connection-scope flex w-full flex-wrap items-center gap-2">
          {canUnstar && (
            <button
              type="button"
              disabled={editorBusy}
              onClick={() => {
                if (dirty) return setShowUnsavedWarning(true);
                void modelStar
                  .toggle(
                    { accountId: accountId!, anchorId: connectionDetailId, model: localModel, name: localName },
                    true,
                  )
                  .then(
                    (removed) => removed === true && closeEditor(),
                    () => {},
                  );
              }}
              className="mari-chrome-control px-3 text-xs disabled:opacity-50"
            >
              {t("connections.editor.unstar")}
            </button>
          )}
          <button
            type="button"
            onClick={handleExportConnection}
            className="mari-editor-action inline-flex"
            title={localizeUi("ui.connections.connectioneditor.exportConnection")}
            aria-label={localizeUi("ui.connections.connectioneditor.exportConnection")}
          >
            <Upload size="0.9375rem" />
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="mari-editor-action inline-flex"
            title={localizeUi("ui.connections.connectioneditor.deleteConnection")}
            aria-label={localizeUi("ui.connections.connectioneditor.deleteConnection")}
          >
            <Trash2 size="0.9375rem" />
          </button>
          <div className="ml-auto flex items-center gap-2">
            {savedFlash && !dirty && (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                <Check size="0.75rem" aria-hidden="true" />
                {localizeUi("chat.settings.inlineEditor.saved")}
              </span>
            )}
            {dirty && !saveError && (
              <span className="text-xs text-amber-400">{localizeUi("ui.connections.connectioneditor.unsaved")}</span>
            )}
            <button
              type="button"
              onClick={() => void save()}
              disabled={editorBusy || !!swarmUiWorkflowError}
              className="mari-chrome-control px-3 text-xs disabled:opacity-50"
            >
              {localizeUi("ui.noodle.noodlehome.save")}
            </button>
            <button
              type="button"
              onClick={() => void done()}
              disabled={editorBusy || !!swarmUiWorkflowError}
              className="mari-chrome-control mari-chrome-control--primary text-xs disabled:opacity-50"
            >
              {t("connections.editor.done")}
            </button>
          </div>
        </div>
      }
    >
      {fieldsBody}
    </Modal>
  );
}

// Helpers

/** One setting. On the new layout's Model page it is a row of a Library table: the name left, the value right. */
function FieldGroup({ label, help, children }: { label: string; help?: string; children: React.ReactNode }) {
  return (
    <div className="ov-field-row">
      <div className="ov-field-row__label mb-1 flex items-center gap-1.5">
        <h3 className="text-xs font-semibold text-[var(--foreground)]">{label}</h3>
        {help && <HelpTooltip text={help} />}
      </div>
      <div className="ov-field-row__value">{children}</div>
    </div>
  );
}

function TestResultCard({
  label,
  success,
  latencyMs,
  children,
}: {
  label: string;
  success: boolean;
  latencyMs: number;
  children: React.ReactNode;
}) {
  const { t: localizeUi } = useUiTranslation();
  // Same card as the Add window's test result.
  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-3 rounded-xl border p-3",
        success ? "border-emerald-500/30 bg-emerald-500/5" : "border-[var(--destructive)]/40 bg-[var(--destructive)]/5",
      )}
    >
      <span
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
          success ? "bg-emerald-500/15 text-emerald-500" : "bg-[var(--destructive)]/15 text-[var(--destructive)]",
        )}
      >
        {success ? <Check size="1rem" aria-hidden /> : <AlertCircle size="1rem" aria-hidden />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2 text-sm font-medium">
          <span className="min-w-0 flex-1">{label}</span>
          {latencyMs > 0 && (
            <span className="shrink-0 text-[0.625rem] font-normal text-[var(--muted-foreground)]">
              {localizeUi("ui.connections.testresultcard.latency", { ms: latencyMs })}
            </span>
          )}
        </p>
        <p className="text-xs text-[var(--muted-foreground)]">
          {localizeUi(success ? "ui.connections.testresultcard.success" : "ui.connections.testresultcard.failed")}
        </p>
        <div className="mt-1 whitespace-pre-wrap break-words text-xs text-[var(--foreground)]">{children}</div>
      </div>
    </div>
  );
}

function ImageGenerationDefaultsPanel({
  service,
  model,
  source,
  value,
  styleProfiles,
  remoteLoras,
  expanded,
  onExpandedChange,
  onChange,
  onReset,
}: {
  service: ImageDefaultsService;
  model: string;
  source?: string | null;
  value: ImageGenerationDefaultsProfile;
  styleProfiles: ImageStyleProfileSettings;
  remoteLoras: RemoteConnectionModel[];
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onChange: (
    next:
      ImageGenerationDefaultsProfile | ((current: ImageGenerationDefaultsProfile) => ImageGenerationDefaultsProfile),
  ) => void;
  onReset: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const activeServiceRef = useRef(service);
  activeServiceRef.current = service;
  const updateSeed = (seed: number) => {
    onChange({ ...value, seed });
  };

  const updateStyleProfile = (styleProfileId: string) => {
    onChange({ ...value, styleProfileId: styleProfileId || null });
  };

  const automatic1111 = value.automatic1111 ?? createDefaultImageGenerationProfile("automatic1111").automatic1111!;
  const comfyui = value.comfyui ?? createDefaultImageGenerationProfile("comfyui").comfyui!;
  const novelai = value.novelai ?? createDefaultImageGenerationProfile("novelai").novelai!;
  const suggestedStyleProfileId = suggestImageStyleProfileIdForModel(model, source, service);
  const suggestedStyleProfile = suggestedStyleProfileId
    ? styleProfiles.profiles.find((profile) => profile.id === suggestedStyleProfileId)
    : null;

  const updateAutomatic1111 = (patch: Partial<typeof automatic1111>) => {
    onChange({
      ...value,
      service: "automatic1111",
      automatic1111: { ...automatic1111, ...patch },
    });
  };

  const updateComfyUi = (patch: Partial<typeof comfyui>) => {
    onChange({
      ...value,
      service: "comfyui",
      comfyui: { ...comfyui, ...patch },
    });
  };

  const updateCustomHeaders = (next: Record<string, unknown>) => {
    const headers = next as Record<string, string>;
    onChange({ ...value, customHeaders: Object.keys(headers).length > 0 ? headers : undefined });
  };

  /** Extra headers only reach the server for backends the user runs themselves. */
  const showCustomHeaders =
    (service === "comfyui" && source !== "runpod_comfyui") || (service === "automatic1111" && source !== "arli");

  const updateNovelAi = (patch: Partial<typeof novelai>) => {
    onChange({
      ...value,
      service: "novelai",
      novelai: { ...novelai, ...patch },
    });
  };

  const handleNovelAiStylePlateUpload = async (files: FileList) => {
    const file = files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error(localizeUi("ui.connections.imagegenerationdefaultspanel.chooseAnImageFileForTheNovelaiStylePlate"));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error(localizeUi("ui.connections.imagegenerationdefaultspanel.theNovelaiStylePlateMustBe10MbOr"));
      return;
    }

    try {
      const prepared = await prepareImageAttachment(file, file.name);
      if (activeServiceRef.current !== "novelai") return;
      onChange((current) => {
        const currentNovelAi = current.novelai ?? createDefaultImageGenerationProfile("novelai").novelai!;
        return {
          ...current,
          service: "novelai",
          novelai: { ...currentNovelAi, styleReferenceImage: prepared.data },
        };
      });
    } catch (error) {
      console.error("[ConnectionEditor] Failed to prepare NovelAI style plate", error);
      toast.error(localizeUi("ui.connections.imagegenerationdefaultspanel.theNovelaiStylePlateCouldNotBeRead"));
    }
  };

  return (
    <FieldGroup label={localizeUi("ui.connections.imagegenerationdefaultspanel.localImageDefaults")}>
      <div className="mari-gendefaults rounded-xl border border-[var(--border)]">
        <button
          type="button"
          onClick={() => onExpandedChange(!expanded)}
          className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-[var(--accent)]"
        >
          <div className="min-w-0">
            <div className="text-xs font-medium text-[var(--foreground)]">
              {service === "comfyui"
                ? localizeUi("ui.connections.imagegenerationdefaultspanel.comfyuiGenerationSetup")
                : service === "novelai"
                  ? localizeUi("ui.connections.imagegenerationdefaultspanel.novelaiGenerationSetup")
                  : localizeUi("ui.connections.imagegenerationdefaultspanel.automatic1111ForgeSetup")}
            </div>
            <p className="mt-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
              {localizeUi(
                "ui.connections.imagegenerationdefaultspanel.promptPrefixesSamplerSchedulerStepsGuidanceSeedClipSkip",
              )}
            </p>
          </div>
          <ChevronDown
            size="0.875rem"
            className={cn("shrink-0 text-[var(--muted-foreground)] transition-transform", expanded && "rotate-180")}
          />
        </button>

        {expanded && (
          <div className="space-y-4 border-t border-[var(--border)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.connections.imagegenerationdefaultspanel.seed1KeepsGenerationRandomAnyNonNegativeSeed")}
              </p>
              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
              >
                <RotateCcw size="0.6875rem" />
                {localizeUi("ui.connections.imagegenerationdefaultspanel.reset")}
              </button>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <NumberSetting
                label={localizeUi("ui.connections.imagegenerationdefaultspanel.seed")}
                value={value.seed}
                min={-1}
                max={4_294_967_295}
                onCommit={updateSeed}
              />
              <div className="mari-gendefaults__box flex flex-col gap-1 rounded-lg border border-[var(--border)] px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                    {localizeUi("ui.connections.imagegenerationdefaultspanel.styleProfile")}
                  </span>
                  {suggestedStyleProfile && suggestedStyleProfile.id !== value.styleProfileId && (
                    <button
                      type="button"
                      onClick={() => updateStyleProfile(suggestedStyleProfile.id)}
                      className="rounded-md border border-[var(--border)] px-1.5 py-0.5 text-[0.625rem] text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                    >
                      {localizeUi("ui.connections.imagegenerationdefaultspanel.use")} {suggestedStyleProfile.name}
                    </button>
                  )}
                </div>
                <Select
                  label={localizeUi("ui.connections.imagegenerationdefaultspanel.styleProfile")}
                  value={value.styleProfileId ?? ""}
                  onChange={updateStyleProfile}
                  className="mari-chrome-field w-full pointer-coarse:min-h-11"
                  options={[
                    { value: "", label: localizeUi("ui.connections.imagegenerationdefaultspanel.useGlobalDefault") },
                    ...styleProfiles.profiles.map((profile) => ({ value: profile.id, label: profile.name })),
                  ]}
                />
                {suggestedStyleProfile && (
                  <span className="text-[0.55rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.connections.imagegenerationdefaultspanel.suggestedFromModelSource")}{" "}
                    {suggestedStyleProfile.name}
                  </span>
                )}
              </div>
              {service === "automatic1111" ? (
                <>
                  <NumberSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.steps")}
                    value={automatic1111.steps}
                    min={1}
                    max={150}
                    onCommit={(steps) => updateAutomatic1111({ steps })}
                  />
                  <NumberSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.cfgScale")}
                    value={automatic1111.cfgScale}
                    min={0}
                    max={30}
                    integer={false}
                    onCommit={(cfgScale) => updateAutomatic1111({ cfgScale })}
                  />
                  <NumberSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.clipSkip")}
                    value={automatic1111.clipSkip ?? 0}
                    min={0}
                    max={12}
                    onCommit={(clipSkip) => updateAutomatic1111({ clipSkip: clipSkip > 0 ? clipSkip : null })}
                  />
                  <NumberSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.img2imgDenoise")}
                    value={automatic1111.denoisingStrength}
                    min={0}
                    max={1}
                    integer={false}
                    onCommit={(denoisingStrength) => updateAutomatic1111({ denoisingStrength })}
                  />
                </>
              ) : service === "comfyui" ? (
                <>
                  <NumberSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.steps")}
                    value={comfyui.steps}
                    min={1}
                    max={150}
                    onCommit={(steps) => updateComfyUi({ steps })}
                  />
                  <NumberSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.cfgScale")}
                    value={comfyui.cfgScale}
                    min={0}
                    max={30}
                    integer={false}
                    onCommit={(cfgScale) => updateComfyUi({ cfgScale })}
                  />
                  <NumberSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.denoise")}
                    value={comfyui.denoisingStrength}
                    min={0}
                    max={1}
                    integer={false}
                    onCommit={(denoisingStrength) => updateComfyUi({ denoisingStrength })}
                  />
                  <NumberSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.clipSkip")}
                    value={comfyui.clipSkip ?? 0}
                    min={0}
                    max={12}
                    onCommit={(clipSkip) => updateComfyUi({ clipSkip: clipSkip > 0 ? clipSkip : null })}
                  />
                </>
              ) : (
                <>
                  {/* Left empty, each sends NovelAI's own default for the connection's model. */}
                  <NumberSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.steps")}
                    value={novelai.steps}
                    min={1}
                    max={150}
                    placeholder={localizeUi("ui.connections.imagegenerationdefaultspanel.novelaiAutomaticValue", {
                      value: novelAiRecommendedSettings(model).steps,
                    })}
                    onClear={() => updateNovelAi({ steps: null })}
                    onCommit={(steps) => updateNovelAi({ steps })}
                  />
                  <NumberSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.promptGuidance")}
                    value={novelai.promptGuidance}
                    min={0}
                    max={30}
                    integer={false}
                    placeholder={localizeUi("ui.connections.imagegenerationdefaultspanel.novelaiAutomaticValue", {
                      value: novelAiRecommendedSettings(model).promptGuidance,
                    })}
                    onClear={() => updateNovelAi({ promptGuidance: null })}
                    onCommit={(promptGuidance) => updateNovelAi({ promptGuidance })}
                  />
                  <NumberSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.guidanceRescale")}
                    value={novelai.promptGuidanceRescale}
                    min={0}
                    max={1}
                    integer={false}
                    onCommit={(promptGuidanceRescale) => updateNovelAi({ promptGuidanceRescale })}
                  />
                  <NumberSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.ucPreset")}
                    value={novelai.undesiredContentPreset}
                    min={0}
                    max={4}
                    onCommit={(undesiredContentPreset) => updateNovelAi({ undesiredContentPreset })}
                  />
                </>
              )}
            </div>

            {service === "automatic1111" ? (
              <>
                <TextSetting
                  label={localizeUi("ui.connections.imagegenerationdefaultspanel.promptPrefix")}
                  value={automatic1111.promptPrefix}
                  onChange={(promptPrefix) => updateAutomatic1111({ promptPrefix })}
                  placeholder={localizeUi("ui.connections.imagegenerationdefaultspanel.eGMasterpieceHighQuality")}
                />
                <TextSetting
                  label={localizeUi("ui.connections.imagegenerationdefaultspanel.negativePrefix")}
                  value={automatic1111.negativePromptPrefix}
                  onChange={(negativePromptPrefix) => updateAutomatic1111({ negativePromptPrefix })}
                  placeholder={localizeUi("ui.connections.imagegenerationdefaultspanel.eGLowQualityBlurry")}
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <ChoiceSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.sampler")}
                    value={automatic1111.sampler}
                    options={SD_WEBUI_SAMPLER_OPTIONS}
                    onChange={(sampler) => updateAutomatic1111({ sampler })}
                  />
                  <ChoiceSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.scheduler")}
                    value={automatic1111.scheduler}
                    options={SD_WEBUI_SCHEDULER_OPTIONS}
                    onChange={(scheduler) => updateAutomatic1111({ scheduler })}
                  />
                </div>
                <DefaultsToggle
                  label={localizeUi("ui.connections.imagegenerationdefaultspanel.restoreFaces")}
                  checked={automatic1111.restoreFaces}
                  onChange={(checked) => updateAutomatic1111({ restoreFaces: checked })}
                />
                {showCustomHeaders && (
                  <CustomParametersInput headers value={value.customHeaders ?? {}} onChange={updateCustomHeaders} />
                )}
              </>
            ) : service === "comfyui" ? (
              <>
                <TextSetting
                  label={localizeUi("ui.connections.imagegenerationdefaultspanel.promptPrefix")}
                  value={comfyui.promptPrefix}
                  onChange={(promptPrefix) => updateComfyUi({ promptPrefix })}
                  placeholder={localizeUi("ui.connections.imagegenerationdefaultspanel.eGMasterpieceHighQuality")}
                />
                <TextSetting
                  label={localizeUi("ui.connections.imagegenerationdefaultspanel.negativePrefix")}
                  value={comfyui.negativePromptPrefix}
                  onChange={(negativePromptPrefix) => updateComfyUi({ negativePromptPrefix })}
                  placeholder={localizeUi("ui.connections.imagegenerationdefaultspanel.eGLowQualityBlurry")}
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <ChoiceSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.sampler")}
                    value={comfyui.sampler}
                    options={COMFYUI_SAMPLER_OPTIONS}
                    onChange={(sampler) => updateComfyUi({ sampler })}
                  />
                  <ChoiceSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.scheduler")}
                    value={comfyui.scheduler}
                    options={COMFYUI_SCHEDULER_OPTIONS}
                    onChange={(scheduler) => updateComfyUi({ scheduler })}
                  />
                </div>
                <DefaultsToggle
                  label={localizeUi(
                    "ui.connections.imagegenerationdefaultspanel.uploadA1x1PlaceholderWhenNoReferenceImageIs",
                  )}
                  description={localizeUi(
                    "ui.connections.imagegenerationdefaultspanel.customWorkflowsUsingReferenceImageOrReferenceImageName",
                  )}
                  checked={comfyui.uploadPlaceholderOnMissingReference}
                  onChange={(checked) => updateComfyUi({ uploadPlaceholderOnMissingReference: checked })}
                />
                {source === "swarmui" && (
                  <DefaultsToggle
                    label={localizeUi("connections.mediaSources.swarmui.saveToBackend")}
                    checked={comfyui.saveToBackend === true}
                    onChange={(checked) => updateComfyUi({ saveToBackend: checked })}
                  />
                )}
                <ComfyUiLoraSettings
                  value={comfyui.loras}
                  availableLoras={remoteLoras}
                  onChange={(loras) => updateComfyUi({ loras })}
                />
                {showCustomHeaders && (
                  <CustomParametersInput headers value={value.customHeaders ?? {}} onChange={updateCustomHeaders} />
                )}
                <p className="text-[0.55rem] text-[var(--muted-foreground)]">
                  {localizeUi(
                    "ui.connections.imagegenerationdefaultspanel.customComfyuiWorkflowsCanUseStepsCfgSamplerScheduler",
                  )}
                </p>
              </>
            ) : (
              <>
                <TextSetting
                  label={localizeUi("ui.connections.imagegenerationdefaultspanel.promptPrefix")}
                  value={novelai.promptPrefix}
                  onChange={(promptPrefix) => updateNovelAi({ promptPrefix })}
                  placeholder={localizeUi("ui.connections.imagegenerationdefaultspanel.eGMasterpieceBestQuality")}
                />
                <TextSetting
                  label={localizeUi("ui.connections.imagegenerationdefaultspanel.negativePrefix")}
                  value={novelai.negativePromptPrefix}
                  onChange={(negativePromptPrefix) => updateNovelAi({ negativePromptPrefix })}
                  placeholder={localizeUi("ui.connections.imagegenerationdefaultspanel.eGLowQualityBlurry")}
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <ChoiceSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.sampler")}
                    value={novelai.sampler}
                    options={NOVELAI_SAMPLER_OPTIONS}
                    onChange={(sampler) => updateNovelAi({ sampler })}
                  />
                  <ChoiceSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.noiseSchedule")}
                    value={novelai.noiseSchedule}
                    options={NOVELAI_NOISE_SCHEDULE_OPTIONS}
                    onChange={(noiseSchedule) => updateNovelAi({ noiseSchedule })}
                  />
                </div>
                <DefaultsToggle
                  label={localizeUi("ui.connections.imagegenerationdefaultspanel.chooseResolutionFromCharacterCount")}
                  description={localizeUi(
                    "ui.connections.imagegenerationdefaultspanel.usesPortraitForOneSubjectSquareForTwoAnd",
                  )}
                  checked={novelai.dynamicResolutionBySubjectCount}
                  onChange={(checked) => updateNovelAi({ dynamicResolutionBySubjectCount: checked })}
                />
                <DefaultsToggle
                  label={localizeUi("ui.connections.imagegenerationdefaultspanel.novelaiBackgroundDataset")}
                  description={localizeUi("ui.connections.imagegenerationdefaultspanel.novelaiBackgroundDatasetHelp")}
                  checked={novelai.backgroundDataset}
                  onChange={(checked) => updateNovelAi({ backgroundDataset: checked })}
                />
                <SettingsCheckbox
                  label={localizeUi(
                    "ui.connections.imagegenerationdefaultspanel.novelaiCharacterReferenceWithoutStyle",
                  )}
                  description={localizeUi(
                    "ui.connections.imagegenerationdefaultspanel.novelaiCharacterReferenceWithoutStyleHelp",
                  )}
                  checked={novelai.referenceType === "character"}
                  onChange={(checked) => updateNovelAi({ referenceType: checked ? "character" : "character&style" })}
                  className="border border-[var(--border)] px-3 py-2"
                  labelClassName="text-[var(--foreground)]"
                />
                <div className="mari-gendefaults__box space-y-2 rounded-lg border border-[var(--border)] px-3 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[0.625rem] font-medium text-[var(--foreground)]">
                        {localizeUi("ui.connections.imagegenerationdefaultspanel.novelaiV45StylePlate")}
                      </p>
                      <p className="text-[0.55rem] text-[var(--muted-foreground)]">
                        {localizeUi(
                          "ui.connections.imagegenerationdefaultspanel.aPersistentStyleOnlyReferenceAppliedFirstToEvery",
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          pickFiles({
                            accept: "image/png,image/jpeg,image/webp",
                            onSelect: (files) => void handleNovelAiStylePlateUpload(files),
                          })
                        }
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-[0.625rem] font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)]"
                      >
                        <Upload size="0.6875rem" />
                        {novelai.styleReferenceImage
                          ? localizeUi("settings.notifications.customSound.actions.replace")
                          : localizeUi("ui.connections.imagegenerationdefaultspanel.chooseImage")}
                      </button>
                      {novelai.styleReferenceImage && (
                        <button
                          type="button"
                          onClick={() => updateNovelAi({ styleReferenceImage: null })}
                          className="rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-[0.625rem] text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                        >
                          {localizeUi("settings.notifications.customSound.actions.remove")}
                        </button>
                      )}
                    </div>
                  </div>
                  {novelai.styleReferenceImage && (
                    <img
                      src={novelai.styleReferenceImage}
                      alt={localizeUi("ui.connections.imagegenerationdefaultspanel.novelaiStylePlatePreview")}
                      className="h-24 w-full rounded-md object-cover ring-1 ring-[var(--border)]"
                    />
                  )}
                  <div className="grid gap-2 sm:grid-cols-2">
                    <NumberSetting
                      label={localizeUi("ui.connections.imagegenerationdefaultspanel.styleStrength")}
                      value={novelai.styleReferenceStrength}
                      min={0}
                      max={1}
                      integer={false}
                      onCommit={(styleReferenceStrength) => updateNovelAi({ styleReferenceStrength })}
                    />
                    <NumberSetting
                      label={localizeUi("ui.connections.imagegenerationdefaultspanel.styleFidelity")}
                      value={novelai.styleReferenceFidelity}
                      min={0}
                      max={1}
                      integer={false}
                      onCommit={(styleReferenceFidelity) => updateNovelAi({ styleReferenceFidelity })}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <NumberSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.novelaiReferenceStrength")}
                    value={novelai.referenceStrength}
                    min={0}
                    max={5}
                    integer={false}
                    onCommit={(referenceStrength) => updateNovelAi({ referenceStrength })}
                  />
                  <p className="text-[0.55rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.connections.imagegenerationdefaultspanel.novelaiReferenceStrengthHelp")}
                  </p>
                </div>
                {/* #10227: each Precise Reference costs Anlas, so a connection can cap them; empty sends them all. */}
                <div className="space-y-1">
                  <NumberSetting
                    label={localizeUi("ui.connections.imagegenerationdefaultspanel.novelaiReferenceBudget")}
                    value={novelai.referenceBudget}
                    min={0}
                    max={16}
                    placeholder={localizeUi(
                      "ui.connections.imagegenerationdefaultspanel.novelaiReferenceBudgetNoLimit",
                    )}
                    onClear={() => updateNovelAi({ referenceBudget: null })}
                    onCommit={(referenceBudget) => updateNovelAi({ referenceBudget })}
                  />
                  <p className="text-[0.55rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.connections.imagegenerationdefaultspanel.novelaiReferenceBudgetHelp")}
                  </p>
                </div>
                <p className="text-[0.55rem] text-[var(--muted-foreground)]">
                  {localizeUi(
                    "ui.connections.imagegenerationdefaultspanel.theseValuesAreSentWithNativeNovelaiRequestsAnd",
                  )}
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </FieldGroup>
  );
}

/** A yes/no option in a model's generation defaults: a switch row with its explanation behind a ? in the new layout,
 *  the boxed checkbox with the explanation underneath in the old one. */
function DefaultsToggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const overhaulLook = useOverhaulLook();
  if (overhaulLook) {
    return (
      <SettingsSwitch
        label={label}
        help={description}
        checked={checked}
        onChange={onChange}
        labelPosition="start"
        className="mari-gendefaults__toggle justify-between gap-3"
        labelClassName="text-[0.8125rem]"
      />
    );
  }
  return (
    <SettingsCheckbox
      label={label}
      description={description}
      checked={checked}
      onChange={onChange}
      className="border border-[var(--border)] px-3 py-2"
      labelClassName="text-[var(--foreground)]"
    />
  );
}

function TextSetting({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="mari-gendefaults__field block">
      <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">{label}</span>
      <Textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={2}
        placeholder={placeholder}
        className="mt-1 w-full"
      />
    </label>
  );
}

function VideoGenerationDefaultsPanel({
  value: saved,
  source,
  model,
  listedLimits,
  remoteLoras,
  expanded,
  onExpandedChange,
  onChange,
  onReset,
}: {
  value: VideoGenerationDefaultsProfile;
  source: string;
  /** The connection's model field; Atlas Cloud options are stored per model. */
  model: string;
  /** What OpenRouter's own list says the model takes. */
  listedLimits: VideoModelLimits | undefined;
  remoteLoras: RemoteConnectionModel[];
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onChange: (next: VideoGenerationDefaultsProfile) => void;
  onReset: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  const isNanoGpt = source === "nanogpt";
  const service =
    saved.service === "xai" ||
    saved.service === "openrouter" ||
    saved.service === "atlas" ||
    saved.service === "seedance" ||
    saved.service === "kling" ||
    saved.service === "comfyui" ||
    saved.service === "google_veo"
      ? saved.service
      : "gemini_omni";
  const openRouterLimits =
    service === "openrouter" && !isNanoGpt ? (listedLimits ?? getOpenRouterVideoModelLimits(model)) : null;
  const klingLimits = service === "kling" ? getKlingVideoModelLimits(model) : null;
  const modelLimits = openRouterLimits ?? klingLimits;
  // Shows what the model makes of the saved values, as the server does. They stay as they are until one is changed.
  const value =
    service === "openrouter"
      ? { ...saved, openrouter: resolveOpenRouterVideoModelDefaults(model, saved.openrouter, openRouterLimits) }
      : service === "kling"
        ? { ...saved, kling: resolveKlingVideoModelDefaults(model, saved.kling) }
        : saved;
  const resolutionOptions = VIDEO_RESOLUTIONS.filter(
    (name) =>
      (service !== "google_veo" || name !== "480p") &&
      (service !== "comfyui" || name !== "1080p") &&
      (modelLimits ? modelLimits.resolutions.includes(name) : name !== "768p"),
  ).map((name) => ({ value: name as string, label: name as string }));
  // A model that only makes another size, such as 2K, shows that one.
  if (openRouterLimits && resolutionOptions.length === 0) {
    const chosen = value.openrouter.resolution;
    resolutionOptions.push({
      value: chosen,
      label: fitResolution(chosen, openRouterLimits.resolutions) ?? chosen,
    });
  }
  const summary =
    service === "xai"
      ? `${value.xai.durationSeconds}s, ${value.xai.aspectRatio}, ${value.xai.resolution}`
      : service === "google_veo"
        ? `${value.googleVeo.durationSeconds}s, ${value.googleVeo.aspectRatio}, ${value.googleVeo.resolution}`
        : service === "openrouter"
          ? `${value.openrouter.durationSeconds}s, ${value.openrouter.aspectRatio}, ${value.openrouter.resolution}`
          : service === "atlas"
            ? `${value.atlas.durationSeconds}s, ${value.atlas.aspectRatio}, ${value.atlas.resolution}`
            : service === "seedance"
              ? `${value.seedance.durationSeconds}s, ${value.seedance.aspectRatio}, ${value.seedance.resolution}`
              : service === "kling"
                ? `${value.kling.durationSeconds}s, ${value.kling.aspectRatio}, ${value.kling.resolution}`
                : service === "comfyui"
                  ? t("ui.connections.connectioneditor.videoComfyuiSummary", {
                      durationSeconds: value.comfyui.durationSeconds,
                      fps: value.comfyui.fps,
                      aspectRatio: value.comfyui.aspectRatio,
                      resolution: value.comfyui.resolution,
                    })
                  : `${value.geminiOmni.durationSeconds}s, ${value.geminiOmni.aspectRatio}, ${value.geminiOmni.resolution}`;
  const serviceLabel =
    service === "xai"
      ? "xAI Imagine"
      : service === "google_veo"
        ? "Google AI Studio Veo"
        : service === "openrouter"
          ? isNanoGpt
            ? "NanoGPT"
            : "OpenRouter Video"
          : service === "atlas"
            ? t("connections.mediaSources.atlas.name")
            : service === "seedance"
              ? "Seedance 2.0"
              : service === "kling"
                ? "Kling"
                : service === "comfyui"
                  ? "ComfyUI"
                  : "Google AI Studio Gemini Omni";

  const updateGeminiOmni = (patch: Partial<VideoGenerationDefaultsProfile["geminiOmni"]>) => {
    onChange({
      ...value,
      service: "gemini_omni",
      geminiOmni: { ...value.geminiOmni, ...patch },
    });
  };
  const updateXai = (patch: Partial<VideoGenerationDefaultsProfile["xai"]>) => {
    onChange({
      ...value,
      service: "xai",
      xai: { ...value.xai, ...patch },
    });
  };
  const updateGoogleVeo = (patch: Partial<VideoGenerationDefaultsProfile["googleVeo"]>) => {
    onChange({
      ...value,
      service: "google_veo",
      googleVeo: { ...value.googleVeo, ...patch },
    });
  };
  const updateOpenRouter = (patch: Partial<VideoGenerationDefaultsProfile["openrouter"]>) => {
    onChange({
      ...value,
      service: "openrouter",
      openrouter: { ...value.openrouter, ...patch },
    });
  };
  // An empty model field means the server falls back to the Atlas Cloud default model.
  const atlasModel = model.trim() || DEFAULT_VIDEO_MODELS.atlas;
  const updateAtlas = (patch: Partial<VideoGenerationDefaultsProfile["atlas"]>) => {
    onChange({
      ...value,
      service: "atlas",
      atlas: { ...value.atlas, ...patch },
    });
  };
  const updateSeedance = (patch: Partial<VideoGenerationDefaultsProfile["seedance"]>) => {
    onChange({
      ...value,
      service: "seedance",
      seedance: { ...value.seedance, ...patch },
    });
  };
  const updateKling = (patch: Partial<VideoGenerationDefaultsProfile["kling"]>) => {
    onChange({
      ...value,
      service: "kling",
      kling: { ...value.kling, ...patch },
    });
  };
  const updateComfyUi = (patch: Partial<VideoGenerationDefaultsProfile["comfyui"]>) => {
    onChange({
      ...value,
      service: "comfyui",
      comfyui: { ...value.comfyui, ...patch },
    });
  };

  const updateCustomHeaders = (next: Record<string, unknown>) => {
    const headers = next as Record<string, string>;
    onChange({ ...value, customHeaders: Object.keys(headers).length > 0 ? headers : undefined });
  };

  return (
    <FieldGroup label={localizeUi("ui.connections.videogenerationdefaultspanel.videoDefaults")}>
      <div className="mari-gendefaults rounded-xl border border-[var(--border)]">
        <button
          type="button"
          onClick={() => onExpandedChange(!expanded)}
          className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-[var(--accent)]"
        >
          <div className="min-w-0">
            <div className="text-xs font-medium text-[var(--foreground)]">
              {service === "atlas"
                ? t("connections.mediaSources.atlas.videoSetupLabel")
                : localizeUi("ui.connections.videogenerationdefaultspanel.value1Setup", { value1: serviceLabel })}
            </div>
            <div className="text-[0.625rem] text-[var(--muted-foreground)]">{summary}</div>
          </div>
          <ChevronDown
            size="0.875rem"
            className={cn("shrink-0 text-[var(--muted-foreground)] transition-transform", expanded && "rotate-180")}
          />
        </button>

        {expanded && (
          <div className="space-y-3 border-t border-[var(--border)] px-3 py-3">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onReset}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-[0.625rem] text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
              >
                <RotateCcw size="0.6875rem" />
                {localizeUi("ui.connections.imagegenerationdefaultspanel.reset")}
              </button>
            </div>

            {service === "xai" ||
            service === "google_veo" ||
            service === "openrouter" ||
            service === "atlas" ||
            service === "seedance" ||
            service === "kling" ||
            service === "comfyui" ? (
              <>
                <div className={cn("grid gap-2", service === "comfyui" ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
                  <NumberSetting
                    label={localizeUi("ui.connections.videogenerationdefaultspanel.durationSeconds")}
                    value={
                      service === "xai"
                        ? value.xai.durationSeconds
                        : service === "google_veo"
                          ? value.googleVeo.durationSeconds
                          : service === "atlas"
                            ? value.atlas.durationSeconds
                            : service === "seedance"
                              ? value.seedance.durationSeconds
                              : service === "kling"
                                ? value.kling.durationSeconds
                                : service === "comfyui"
                                  ? value.comfyui.durationSeconds
                                  : value.openrouter.durationSeconds
                    }
                    min={service === "google_veo" || service === "seedance" ? 4 : service === "kling" ? 3 : 1}
                    max={service === "xai" || service === "seedance" ? 15 : service === "google_veo" ? 8 : 60}
                    allowed={modelLimits?.durations}
                    onCommit={(durationSeconds) => {
                      if (service === "xai") updateXai({ durationSeconds });
                      else if (service === "google_veo") {
                        updateGoogleVeo({ durationSeconds: durationSeconds <= 5 ? 4 : durationSeconds <= 7 ? 6 : 8 });
                      } else if (service === "seedance") {
                        updateSeedance({ durationSeconds });
                      } else if (service === "kling") {
                        updateKling({ durationSeconds });
                      } else if (service === "atlas") {
                        updateAtlas({ durationSeconds });
                      } else if (service === "comfyui") {
                        updateComfyUi({ durationSeconds });
                      } else updateOpenRouter({ durationSeconds });
                    }}
                  />
                  {service === "comfyui" && (
                    <NumberSetting
                      label={localizeUi("ui.connections.videogenerationdefaultspanel.framesPerSecondFps")}
                      value={value.comfyui.fps}
                      min={1}
                      max={120}
                      onCommit={(fps) => updateComfyUi({ fps })}
                    />
                  )}
                  <div className="block">
                    <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                      {localizeUi("ui.connections.videogenerationdefaultspanel.aspectRatio")}
                    </span>
                    <Select
                      label={localizeUi("ui.connections.videogenerationdefaultspanel.aspectRatio")}
                      value={
                        service === "xai"
                          ? value.xai.aspectRatio
                          : service === "google_veo"
                            ? value.googleVeo.aspectRatio
                            : service === "atlas"
                              ? value.atlas.aspectRatio
                              : service === "seedance"
                                ? value.seedance.aspectRatio
                                : service === "kling"
                                  ? value.kling.aspectRatio
                                  : service === "comfyui"
                                    ? value.comfyui.aspectRatio
                                    : value.openrouter.aspectRatio
                      }
                      onChange={(next) => {
                        const aspectRatio = next === "9:16" ? "9:16" : "16:9";
                        if (service === "xai") updateXai({ aspectRatio });
                        else if (service === "google_veo") updateGoogleVeo({ aspectRatio });
                        else if (service === "atlas") updateAtlas({ aspectRatio });
                        else if (service === "seedance") updateSeedance({ aspectRatio });
                        else if (service === "kling") updateKling({ aspectRatio });
                        else if (service === "comfyui") updateComfyUi({ aspectRatio });
                        else updateOpenRouter({ aspectRatio });
                      }}
                      className="mari-chrome-field mt-1 w-full pointer-coarse:min-h-11"
                      options={[
                        { value: "16:9", label: "16:9" },
                        { value: "9:16", label: "9:16" },
                      ]}
                    />
                  </div>
                  <div className="block">
                    <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                      {localizeUi("ui.connections.videogenerationdefaultspanel.resolution")}
                    </span>
                    <Select
                      label={localizeUi("ui.connections.videogenerationdefaultspanel.resolution")}
                      value={
                        service === "xai"
                          ? value.xai.resolution
                          : service === "google_veo"
                            ? value.googleVeo.resolution
                            : service === "atlas"
                              ? value.atlas.resolution
                              : service === "seedance"
                                ? value.seedance.resolution
                                : service === "kling"
                                  ? value.kling.resolution
                                  : service === "comfyui"
                                    ? value.comfyui.resolution
                                    : value.openrouter.resolution
                      }
                      onChange={(next) => {
                        const resolution = next as VideoResolution;
                        if (service === "xai") updateXai({ resolution });
                        else if (service === "google_veo") updateGoogleVeo({ resolution });
                        else if (service === "atlas") updateAtlas({ resolution });
                        else if (service === "seedance") updateSeedance({ resolution });
                        else if (service === "kling") updateKling({ resolution });
                        else if (service === "comfyui") updateComfyUi({ resolution });
                        else updateOpenRouter({ resolution });
                      }}
                      className="mari-chrome-field mt-1 w-full pointer-coarse:min-h-11"
                      options={resolutionOptions}
                    />
                  </div>
                </div>
                {service === "atlas" && (
                  <AtlasCloudModelOptions
                    model={atlasModel}
                    value={value.atlas.modelOptions[atlasModel] ?? {}}
                    onChange={(options) => {
                      const { [atlasModel]: _previous, ...otherModels } = value.atlas.modelOptions;
                      updateAtlas({
                        modelOptions:
                          Object.keys(options).length > 0 ? { ...otherModels, [atlasModel]: options } : otherModels,
                      });
                    }}
                  />
                )}
                {service === "comfyui" && (
                  <ComfyUiLoraSettings
                    value={value.comfyui.loras}
                    availableLoras={remoteLoras}
                    onChange={(loras) => updateComfyUi({ loras })}
                  />
                )}
                {service === "comfyui" && (
                  <CustomParametersInput headers value={value.customHeaders ?? {}} onChange={updateCustomHeaders} />
                )}
                <p className="text-[0.55rem] text-[var(--muted-foreground)]">
                  {service === "xai"
                    ? localizeUi("ui.connections.videogenerationdefaultspanel.theseValuesAreSentToTheXaiVideosApi")
                    : service === "google_veo"
                      ? localizeUi("ui.connections.videogenerationdefaultspanel.veoAccepts46Or8SecondsCharacterLoop")
                      : service === "atlas"
                        ? t("connections.mediaSources.atlas.videoDefaultsNote")
                        : service === "seedance"
                          ? localizeUi(
                              "ui.connections.videogenerationdefaultspanel.seedanceAccepts415SecondsReferenceImageJobsSend",
                            )
                          : service === "kling"
                            ? t("connections.mediaSources.kling.videoDefaultsNote")
                            : service === "comfyui"
                              ? localizeUi(
                                  "ui.connections.videogenerationdefaultspanel.comfyuiReceivesDimensionsDurationFpsAndFrameCount",
                                )
                              : localizeUi(
                                  isNanoGpt
                                    ? "ui.connections.videogenerationdefaultspanel.theseValuesAreSentToNanogptSAsynchronousVideoApi"
                                    : "ui.connections.videogenerationdefaultspanel.theseValuesAreSentToOpenrouterSAsynchronousVideos",
                                )}
                </p>
              </>
            ) : (
              <div className="grid gap-2 sm:grid-cols-3">
                <NumberSetting
                  label={localizeUi("ui.connections.videogenerationdefaultspanel.targetDurationSeconds")}
                  value={value.geminiOmni.durationSeconds}
                  min={3}
                  max={15}
                  onCommit={(durationSeconds) => updateGeminiOmni({ durationSeconds })}
                />
                <div className="block">
                  <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                    {localizeUi("ui.connections.videogenerationdefaultspanel.aspectRatio")}
                  </span>
                  <Select
                    label={localizeUi("ui.connections.videogenerationdefaultspanel.aspectRatio")}
                    value={value.geminiOmni.aspectRatio}
                    onChange={(next) => updateGeminiOmni({ aspectRatio: next === "9:16" ? "9:16" : "16:9" })}
                    className="mari-chrome-field mt-1 w-full pointer-coarse:min-h-11"
                    options={[
                      { value: "16:9", label: "16:9" },
                      { value: "9:16", label: "9:16" },
                    ]}
                  />
                </div>
                <div className="block">
                  <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                    {localizeUi("ui.connections.videogenerationdefaultspanel.resolution")}
                  </span>
                  <Select
                    label={localizeUi("ui.connections.videogenerationdefaultspanel.resolution")}
                    value={value.geminiOmni.resolution}
                    onChange={(next) => updateGeminiOmni({ resolution: next === "1080p" ? "1080p" : "720p" })}
                    className="mari-chrome-field mt-1 w-full pointer-coarse:min-h-11"
                    options={[
                      { value: "720p", label: "720p" },
                      { value: "1080p", label: "1080p" },
                    ]}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </FieldGroup>
  );
}

function ComfyUiLoraSettings({
  value,
  availableLoras,
  onChange,
}: {
  value: ComfyUiLoraSetting[];
  availableLoras: RemoteConnectionModel[];
  onChange: (value: ComfyUiLoraSetting[]) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const loraOptions = availableLoras.map((lora) => ({ value: lora.id, label: lora.name }));
  const slots = Array.from({ length: 5 }, (_, index) => value[index] ?? { model: "", strength: 1 });
  const updateSlot = (index: number, patch: Partial<ComfyUiLoraSetting>) => {
    const next = slots.map((slot, slotIndex) => (slotIndex === index ? { ...slot, ...patch } : slot));
    while (next.length > 0 && !next[next.length - 1]!.model.trim()) next.pop();
    onChange(next);
  };

  return (
    <div className="space-y-2 rounded-lg border border-[var(--border)] px-3 py-2">
      <div>
        <p className="text-[0.625rem] font-medium text-[var(--foreground)]">
          {localizeUi("ui.connections.comfyuilorasettings.loras")}
        </p>
        <p className="text-[0.55rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.connections.comfyuilorasettings.chooseUpToFiveLoras")}
        </p>
      </div>
      {slots.map((slot, index) => (
        <div key={index} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_8rem]">
          <ChoiceSetting
            label={localizeUi("ui.connections.comfyuilorasettings.loraNumber", { value1: index + 1 })}
            value={slot.model}
            options={loraOptions}
            placeholder={localizeUi("ui.connections.comfyuilorasettings.selectOrEnterLora")}
            onChange={(model) => updateSlot(index, { model })}
          />
          <NumberSetting
            label={localizeUi("ui.connections.comfyuilorasettings.strength")}
            value={slot.strength}
            min={COMFYUI_LORA_STRENGTH_MIN}
            max={COMFYUI_LORA_STRENGTH_MAX}
            integer={false}
            onCommit={(strength) => updateSlot(index, { strength })}
          />
        </div>
      ))}
      <p className="text-[0.55rem] text-[var(--muted-foreground)]">
        {localizeUi("ui.connections.comfyuilorasettings.workflowPlaceholders")}
      </p>
    </div>
  );
}

/**
 * A text field with suggestions, for values a backend may name its own way (a sampler, a LoRA file). Typing filters
 * the suggestions (a datalist); the chevron opens every option whatever the field holds, since a datalist only offers
 * the options matching the field's text, so a filled-in field offered nothing else until it was cleared (#10082).
 */
function ChoiceSetting({
  label,
  value,
  options,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  /** Defaults to "Backend default". */
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const inputId = useId();
  const listId = useId();
  const fieldRef = useRef<HTMLDivElement>(null);
  const { open, triggerRef, close, toggle } = useFieldWindow(false);
  const withSearch = options.length >= SELECT_SEARCH_MIN;
  const showAll = localizeUi("ui.connections.choicesetting.showAllOptions", { label });
  return (
    <div className="mari-gendefaults__field">
      <label htmlFor={inputId} className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
        {label}
      </label>
      <div ref={fieldRef} className="relative mt-1">
        <Input
          id={inputId}
          list={listId}
          value={value}
          autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
          // A click in the text closes the full list, so the field isn't typed into behind it.
          onPointerDown={open ? close : undefined}
          // The browser's own list arrow is hidden: it opens the datalist, which shows only the matching options.
          className={cn(
            "w-full pointer-coarse:min-h-11 [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-list-button]:hidden",
            options.length > 0 && "pr-11 md:pr-9",
          )}
          placeholder={placeholder ?? localizeUi("ui.connections.choicesetting.backendDefault")}
        />
        {options.length > 0 && (
          <button
            ref={triggerRef}
            type="button"
            aria-label={showAll}
            title={showAll}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={toggle}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-[0.625rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)] md:w-9"
          >
            <PickerChevron open={open} />
          </button>
        )}
      </div>
      <datalist id={listId}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </datalist>
      {open && (
        <PickerWindow title={label} anchorRef={fieldRef} onClose={close} hug={!withSearch}>
          <PickerFolderList
            items={options.map((option) => ({
              id: option.value,
              label: option.label,
              // The field holds the value, so a row names it when the label differs ("dpmpp_2m" under "DPM++ 2M").
              subtitle: option.value && option.value !== option.label ? option.value : undefined,
              searchText: option.value,
            }))}
            folders={[]}
            selectedIds={[value]}
            onToggle={(next) => {
              if (next !== value) onChange(next);
              close();
            }}
            searchable={withSearch}
            listLabel={label}
            searchLabel={localizeUi("ui.select.search")}
            emptyLabel={localizeUi("ui.select.empty")}
            noMatchesLabel={localizeUi("ui.select.noMatches")}
          />
        </PickerWindow>
      )}
    </div>
  );
}

function NumberSetting({
  label,
  value,
  min: lowest,
  max: highest,
  allowed = [],
  integer = true,
  placeholder,
  onClear,
  onCommit,
}: {
  label: string;
  /** Null shows the field empty, with `placeholder`. */
  value: number | null;
  min: number;
  max: number;
  /** The only values there are, smallest first, instead of all from `min` to `max`. */
  allowed?: readonly number[];
  integer?: boolean;
  placeholder?: string;
  /** Given, an emptied field is committed as unset rather than reset. */
  onClear?: () => void;
  onCommit: (value: number) => void;
}) {
  const shown = value === null ? "" : String(value);
  const min = allowed[0] ?? lowest;
  const max = allowed[allowed.length - 1] ?? highest;
  const [draft, setDraft] = useState(shown);

  useEffect(() => {
    setDraft(shown);
  }, [shown]);

  const commit = () => {
    if (onClear && !draft.trim()) {
      onClear();
      return;
    }
    const parsed = Number(draft);
    if (!Number.isFinite(parsed)) {
      setDraft(shown);
      return;
    }
    const clamped = fitVideoDuration(Math.min(max, Math.max(min, integer ? Math.trunc(parsed) : parsed)), allowed);
    setDraft(String(clamped));
    onCommit(clamped);
  };

  return (
    <label className="mari-gendefaults__field block">
      <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">{label}</span>
      <Input
        value={draft}
        type="number"
        min={min}
        max={max}
        step={integer ? 1 : 0.05}
        placeholder={placeholder}
        onChange={(event) => {
          const next = event.target.value;
          setDraft(next);
          // A whole number in range counts as unsaved at once (QC Dec 6, p4-14); a half-typed "0." waits for blur.
          const parsed = Number(next);
          if (next.trim() && String(parsed) === next.trim() && parsed >= min && parsed <= max) {
            if (!integer || Number.isInteger(parsed)) onCommit(parsed);
          }
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.currentTarget.blur();
          }
        }}
        className="mt-1 w-full pointer-coarse:min-h-11"
      />
    </label>
  );
}

/**
 * A max output at half the context window or more leaves little room for the chat itself. The send cuts it down
 * anyway ("Reply limit cut to ..."), but the page that sets it said nothing (QC panel 2, p4-05).
 */
function MaxOutputContextWarning({
  maxOutput,
  maxContext,
  className,
}: {
  maxOutput: number | null | undefined;
  maxContext: number | null | undefined;
  className?: string;
}) {
  const { t } = useTranslation();
  if (!maxOutput || !maxContext || maxOutput < maxContext / 2) return null;
  return (
    <p
      role="status"
      data-max-output-warning=""
      className={cn("mt-1 text-[0.6875rem] text-[var(--warning)]", className)}
    >
      {t("connections.editor.maxOutputLargeForContext", {
        output: maxOutput.toLocaleString(),
        context: formatCompactTokenCount(maxContext),
        suggested: Math.floor(maxContext / 4).toLocaleString(),
      })}
    </p>
  );
}

function formatContext(tokens: number): string {
  return formatCompactTokenCount(tokens);
}

function getStoredImageGenerationDefaults(
  raw: unknown,
  service: ImageDefaultsService,
): ImageGenerationDefaultsProfile | null {
  const root = parseDefaultParametersRoot(raw);
  if (!root[IMAGE_DEFAULTS_STORAGE_KEY]) return null;
  return normalizeImageGenerationProfile(root[IMAGE_DEFAULTS_STORAGE_KEY], service).profile;
}

function buildLanguageDefaultParameters(
  parameters: EditableGenerationParameters,
  imageCaptioningEnabled: boolean,
  imageCaptioningConnectionId: string,
): Record<string, unknown> {
  return {
    ...(parameters as unknown as Record<string, unknown>),
    imageCaptioningEnabled,
    imageCaptioningConnectionId: imageCaptioningConnectionId || null,
  };
}

function buildImageDefaultParameters(
  raw: unknown,
  imageDefaults: ImageGenerationDefaultsProfile | null,
  customParameters: Record<string, unknown>,
): Record<string, unknown> | null {
  const root = parseDefaultParametersRoot(raw);
  if (Object.keys(customParameters).length) root.customParameters = customParameters;
  else delete root.customParameters;
  if (imageDefaults) {
    root[IMAGE_DEFAULTS_STORAGE_KEY] = imageDefaults;
  } else {
    delete root[IMAGE_DEFAULTS_STORAGE_KEY];
  }
  return Object.keys(root).length > 0 ? root : null;
}

function getStoredVideoGenerationDefaults(raw: unknown): VideoGenerationDefaultsProfile | null {
  const root = parseDefaultParametersRoot(raw);
  if (!root[VIDEO_DEFAULTS_STORAGE_KEY]) return null;
  return normalizeVideoGenerationProfile(root[VIDEO_DEFAULTS_STORAGE_KEY]).profile;
}

function buildVideoDefaultParameters(
  raw: unknown,
  videoDefaults: VideoGenerationDefaultsProfile | null,
): Record<string, unknown> | null {
  const root = parseDefaultParametersRoot(raw);
  if (videoDefaults) {
    root[VIDEO_DEFAULTS_STORAGE_KEY] = videoDefaults;
  } else {
    delete root[VIDEO_DEFAULTS_STORAGE_KEY];
  }
  return Object.keys(root).length > 0 ? root : null;
}

function parseDefaultParametersRoot(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  let parsed: unknown = raw;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed) as unknown;
    } catch {
      return {};
    }
  }
  return parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? { ...(parsed as Record<string, unknown>) }
    : {};
}

// Captioning is stored in the default parameters, so a captioning choice is saved even with the defaults switch off.
/** A decision Model's saved settings: only its Custom Request Headers, or nothing. */
function decisionDefaultsToSave(headers: Record<string, string> | undefined): Record<string, unknown> | null {
  return headers && Object.keys(headers).length > 0 ? { customHeaders: headers } : null;
}

function languageDefaultsToSave(
  enabled: boolean,
  params: Parameters<typeof buildLanguageDefaultParameters>[0],
  captioning: boolean,
  captioningConnectionId: string,
) {
  if (enabled) return buildLanguageDefaultParameters(params, captioning, captioningConnectionId);
  return captioning || captioningConnectionId
    ? { imageCaptioningEnabled: captioning, imageCaptioningConnectionId: captioningConnectionId || null }
    : null;
}
