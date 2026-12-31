import { scrollBehavior } from "../../lib/reduced-motion";
import { useReducedAmbientEffects } from "../../hooks/use-reduced-ambient-effects";
import { useBackDismiss } from "../../hooks/use-back-dismiss";
import { MariStorySprite } from "./MariStorySprite";
import {
  type ReactNode,
  type RefObject,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { replaceEqualDeep, useQueryClient } from "@tanstack/react-query";
import {
  followProfessorMariWorkspaceStatus,
  onProfessorMariStatusAnswer,
  professorMariWorkspaceStatusKeys,
} from "../../hooks/use-professor-mari-workspace-status";
import { useDismiss } from "../../hooks/use-dismiss";
import { useMariPresence, useMarkMariRunSeen } from "../../hooks/use-mari-presence";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import {
  LOCAL_SIDECAR_CONNECTION_ID,
  MARI_AUTHORIZATION_ACCEPT_CHIP,
  MARI_AUTHORIZATION_DECLINE_CHIP,
  isMariHeldChangeApprovalChip,
  withHeldChangeDeclineChip,
  mariReceiptReviewIds,
  sanitizeMariQuestions,
  sanitizeMariSuggestionChips,
  type APIConnection,
  type Chat,
  type MariDbPendingApproval,
  type MariSuggestionAction,
  type MariSuggestionChip,
  type MariWorkspaceSkillDetail,
  type MariWorkspaceActionResult,
  type MariWorkspaceSkillsResponse,
  type MariInstructionDetail,
  type MariInstructionsResponse,
  type MariComposerReference,
  type MariPendingMessage,
  type MariPendingMessageSummary,
  MARI_STARTER_CHIPS,
  type MariWorkspaceStatus,
  type Message,
  type ProfessorMariAskContext,
  type ProfessorMariContextResource,
  type ProfessorMariHandoff,
} from "@marinara-engine/shared";
import { connectionListQuery, useConnections } from "../../hooks/use-connections";
import { featureModelsQuery, useFeatureModels } from "../../hooks/use-connection-accounts";
import { useTrackAchievement } from "../../hooks/use-achievements";
import { chatKeys, useChats } from "../../hooks/use-chats";
import { characterKeys, useCharacterListRows, usePersonas } from "../../hooks/use-characters";
import { getCharacterDisplayIdentity } from "../../lib/character-display";
import { buildCharacterPreviewModel, type CharacterPreviewModel } from "../../lib/character-preview";
import { buildLorebookPreviewModel } from "../../lib/lorebook-preview";
import { completeInlineAt } from "../../lib/inline-completion";
import { resolveMariRestStory, type MariStoryState } from "../../lib/mari-work-animations";
import { lorebookKeys, useLorebooks } from "../../hooks/use-lorebooks";
import { useMariComposerReferences } from "../../hooks/use-mari-composer-references";
import { useMariDocs } from "../../hooks/use-mari-docs";
import { agentKeys, useAgentConfigs } from "../../hooks/use-agents";
import { useCapabilityAgentRegistry } from "../../hooks/use-capability-packages";
import type { MariCommandId } from "../../lib/mari-commands";
import { presetKeys, usePresets } from "../../hooks/use-presets";
import { themeKeys, useTryThemeSwitchedByMari } from "../../hooks/use-themes";
import type { Theme } from "@marinara-engine/shared";
import { useMariWorkspaceContext } from "../../hooks/use-mari-workspace-context";
import { useDialogFocusScope } from "../../hooks/use-dialog-focus-scope";
import { useInDialogFocusScope } from "../../hooks/use-in-dialog-focus-scope";
import { useChatKeyboardOpen } from "../../hooks/use-visual-viewport-chat-bottom";
import { MariChatHistoryPicker } from "./MariChatHistoryPicker";
import { MariContextViewer } from "./MariContextViewer";
import { filterLanguageGenerationConnections } from "../../lib/connection-filters";
import { deepActiveElement, isTypingTarget } from "../../lib/keyboard-shortcuts";
import { api, ApiError, requestTimeoutSignal } from "../../lib/api-client";
import { describeProfessorMariError } from "../../lib/professor-mari-errors";
import {
  acceptedMariCard,
  assignReviewsToTurns,
  countBlockingReviews,
  isMariReviewWaiting,
  newestReview,
  isPersistentProfessorMariContext,
  professorMariContextFacets,
  resolveProfessorMariPresentationState,
  reviewRecordKeys,
  shouldAppendMariArrival,
  shouldOfferProfessorMariStarterSuggestions,
  shouldShowProfessorMariConnectionHint,
  withValidSuggestionAction,
  withoutProfessorMariContextFacet,
  type ProfessorMariContextFacet,
} from "../../lib/professor-mari-presentation";
import {
  resolveProfessorMariWorkspaceBackAction,
  type ProfessorMariWorkspaceDestination,
} from "../../lib/professor-mari-workspace-navigation";
import { useMariApprovals } from "../../hooks/use-mari-approvals";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { enqueueMariPermissionsModeWrite } from "../../lib/mari-permissions-write-chain";
import {
  DEFAULT_MARI_PERMISSIONS_MODE,
  MARI_PERMISSIONS_MODE_LABELS,
  type MariPermissionsMode,
  type MariWorkspacePendingApproval,
} from "@marinara-engine/shared";
import { useChatStore } from "../../stores/chat.store";
import { useAgentStore } from "../../stores/agent.store";
import { useSidecarStore } from "../../stores/sidecar.store";
import { useUIStore } from "../../stores/ui.store";
import { useDocumentVisible } from "../../hooks/use-document-visible";
import {
  DeleteReviewCard,
  MariHeldChangeCard,
  RawDetails,
  ResolvedPromptLine,
  WorkspaceApprovalCard,
} from "./MariApprovalCards";
import { mariFailureKey, supersededMariFailures, type MariReceiptControls } from "./MariChangeReceipt";
import { compareMariPanelItems, type MemoryDraftState, type SkillDraftState } from "./MariPanelControls";

// The Skills and Memories panels are a management surface most sessions never
// open. Keeping them out of the eager chunk leaves room under the hard bundle
// budget for the work surface itself.
const ProfessorMariSkillsMenu = lazy(() =>
  import("./MariSkillsMenu").then((module) => ({ default: module.ProfessorMariSkillsMenu })),
);
const ProfessorMariMemoriesMenu = lazy(() =>
  import("./MariMemoriesMenu").then((module) => ({ default: module.ProfessorMariMemoriesMenu })),
);
import type { MariPromptRenderSide } from "./MariPromptPreviewModal";
import { showLocalMessageNotification, showNativeMessageNotification } from "../../lib/local-notifications";
import {
  followTranscriptGrowth,
  isNewestContentBelowFold,
  isProfessorMariTranscriptNearBottom,
  landProfessorMariTranscript,
  scrollProfessorMariTranscriptToBottom,
  transcriptScrollAction,
} from "../../lib/professor-mari-transcript-scroll";
import { resolveProfessorMariContextBudget } from "../../lib/professor-mari-context-budget";
import {
  appliesWithoutReview,
  findMariField,
  declinedForHeldChange,
  heldCallsAreEditorText,
  heldEditorFields,
  isMariEditorKind,
  keptAfterPresave,
  keptEditorFields,
  mariFieldDraft,
  mariFieldText,
} from "../../lib/mari-editor-fields";
import { rafThrottle } from "../../lib/raf-throttle";
import { createMariDraftPersist, onlyInsertedInto, PROFESSOR_MARI_TAB_DRAFT_KEY } from "../../lib/mari-composer-draft";
import { useStableCallback } from "../../hooks/use-stable-callback";
import {
  cachedMariThread,
  keepUnchangedMessages,
  rememberMariThread,
  rememberMariThreads,
} from "../../lib/mari-thread-cache";
import { prepareImageAttachment } from "../../lib/chat-attachment-images";
import { readBlobAsDataUrl } from "../../lib/read-file";
import { cn, generateClientId } from "../../lib/utils";
import { executeStateNavigation } from "../../lib/state-navigation";
import {
  chooseMariThread,
  readMariThread,
  type MariArrival,
  type MariArrivalAction,
  type MariThreadContext,
  mariSubjectPlacements,
} from "../../lib/mari-arrival";
import { mariReferenceTarget, type MariReferencedResource } from "../../lib/mari-referenced-resources";
import { getOmnibarSettingsDestinations } from "../../lib/omnibar-settings";
import { MariNextStepCards } from "./MariSuggestionChips";
import { requestChatPeekPrompt } from "../../lib/chat-floating-ui-events";
import { MariList } from "./mari-primitives";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import {
  consumeProfessorMariOpenRequest,
  PROFESSOR_MARI_OPEN_EVENT,
  type ProfessorMariOpenDetail,
} from "../../lib/professor-mari-open";
import { MariTurnReviews, MariReferencedResources, CompactMariMessage } from "./mari/CompactMariMessage";
import { MariResourceSubject } from "./mari/MariWorkTimeline";
import {
  PROFESSOR_MARI_DRAFT_KEY,
  ProfessorMariAttachment,
  resolveContextCharacter,
  resolveContextLorebook,
  ProfessorMariChatSummary,
  ProfessorMariRecovery,
  PROFESSOR_MARI_PANE_TRANSITION,
  ProfessorMariConnectionOption,
  toMessageExtra,
  getProfessorMariMessageContext,
  persistentResourceContext,
  retargetEditorContext,
  withEditorField,
  continuedThereByContext,
  classifyProfessorMariFailure,
  PROFESSOR_MARI_ATTACHMENT_ACCEPT,
  PROFESSOR_MARI_ATTACHMENT_MAX_BYTES,
  isSupportedProfessorMariAttachment,
  inferProfessorMariAttachmentType,
  PROFESSOR_MARI_ERROR_TOAST_DURATION_MS,
  isProfessorMariAbortError,
  createLocalUserMessage,
  PROFESSOR_MARI_DEFAULT_CHAT_NAME,
  buildProfessorMariAutoTitle,
  getMessageThinking,
  ProfessorMariMobilePortal,
  MARI_PANEL_SLOT_CLASS,
  retryOf,
  isSavedUserMessage,
  mariAwaitingApproval,
  mariHasDeferredMutations,
} from "./mari/mari-chat-helpers";
import {
  WorkspaceTimelineItem,
  appendTextTimeline,
  findSavedUserMessage,
  getMessageRunError,
  getMessageRunTime,
  getMessageWorkspaceActionResults,
  getMessageWorkspaceTrace,
  newestReplyTimeline,
  timelineItemsFromTrace,
  chooseMariTodos,
} from "./mari/mari-tool-presentation";
import { ProfessorMariPixelScene } from "./mari/MariChatStates";
import { isHardStepFailure } from "./mari/mari-tool-presentation";
import { MariSeesPanel } from "./mari/MariSeesPanel";
import type { MariReplacedMessage } from "./mari/MariImageLightbox";
import { MariChatsPanel } from "./mari/MariChatsPanel";
import { MariChangesPanel } from "./mari/MariChangesPanel";
import { MariComposer } from "./mari/MariComposer";
import { MariQuestionCard } from "./mari/MariQuestionCard";
import { MariTodoList } from "./mari/MariTodoList";
import { MariTranscript, type MariTurnReviewEntry } from "./mari/MariTranscript";
import { MariWindowHeader } from "./mari/MariWindowHeader";
import { useMariSkillMemoryActions } from "./mari/use-mari-skill-memory-actions";
import { useMariChatHistoryActions } from "./mari/use-mari-chat-history-actions";
import { useMariMessageActions } from "./mari/use-mari-message-actions";
import { invalidateMariRefreshScope, mariRefreshScopeForTables } from "./mari/mari-refresh-scope";
import { useMariWorkspaceRun } from "./mari/use-mari-workspace-run";
import { useMariComposerFileReads, useMariComposerFiles } from "./mari/use-mari-composer-files";
import { MariOmnibarHeaderChrome } from "./mari/MariOmnibarHeaderChrome";
import { MariOpenOutputLimitContext } from "./mari/MariOutputLimitNote";
import { requestConnectionFieldFocus } from "../../lib/connection-field-focus";
import { COARSE_POINTER_QUERY, NARROW_PHONE_QUERY } from "../../hooks/use-match-media";
import { matchesMediaQuery } from "../../hooks/use-match-media";
import { pickFiles } from "../../lib/pick-files";
import { shownMariAppearancePack } from "../../stores/ui.store";
import { translate } from "../../localization/i18n";

// #10090: her pane's mount asks for her status from two effects in one effect flush, and each answer re-rendered her
// whole window mid-reveal. Identical reads started in the same task share one request (their updates then land in one
// batch). Only the same task: a later read, like the refetch after a mode write lands, must ask afresh rather than join
// a poll that started before the write. `writes` carries her write counters, so a read never spans a write either.
let sharedWorkspaceStatusRead: { key: string; request: Promise<MariWorkspaceStatus> } | null = null;
function readWorkspaceStatusShared(query: string, writes: string): Promise<MariWorkspaceStatus> {
  const key = `${query}|${writes}`;
  if (sharedWorkspaceStatusRead?.key === key) return sharedWorkspaceStatusRead.request;
  const request = api.get<MariWorkspaceStatus>(`/professor-mari/workspace/status${query ? `?${query}` : ""}`);
  const entry = { key, request };
  sharedWorkspaceStatusRead = entry;
  queueMicrotask(() => {
    if (sharedWorkspaceStatusRead === entry) sharedWorkspaceStatusRead = null;
  });
  return request;
}

/** How long the jump to a review looks for its card, and so how long opening one by hand counts as asking for it. */
const REVIEW_JUMP_MS = 3000;

type HomeProfessorMariChatProps = {
  pageActive?: boolean;
  attachedFooter?: boolean;
  chatWindowOpen?: boolean;
  embeddedTab?: boolean;
  omnibarMode?: boolean;
  launchHidden?: boolean;
  initialAskContext?: ProfessorMariAskContext | null;
  /** Increments on every omnibar handoff that should send its query at once. */
  submitDraftRequest?: number;
  /** A past Mari conversation to open, handed in from the omnibar. */
  openChatId?: string | null;
  pendingReviewRequest?: number;
  /** The specific review `pendingReviewRequest` should jump to, or null for the first one. */
  pendingReviewId?: string | null;
  omnibarHeaderSlot?: HTMLElement | null;
  /** Her status line under "Professor Mari" in the omnibar header's first row. */
  omnibarStatusSlot?: HTMLElement | null;
  /** The first header row's spot for the destinations menu while a phone keyboard is open. */
  omnibarMenuSlot?: HTMLElement | null;
  /** What the empty pane says about the screen she was opened from; null keeps the generic welcome. */
  arrival?: MariArrival | null;
  /**
   * Increments on every arrival-door open (⌘J, the pull, the drag, Home's "Ask Professor
   * Mari"). When her chat already has messages, this appends the same arrival content at the
   * bottom of the transcript instead of only showing it on an empty chat.
   */
  arrivalAppendRequest?: number;
  /**
   * The context of the screen an arrival door opened her from. With it, each arrival continues
   * the newest thread for that context, starts one, or asks when another thread was just in use.
   */
  arrivalThread?: MariThreadContext | null;
  /**
   * The arrival request that asks about this screen's own card ("Help me fill this"): it lands in that card's
   * thread, or a new one, never in the thread another card's request is in (QC panel 3 #5, p3-08).
   */
  arrivalOwnThreadRequest?: number;
  /** Runs the arrival cards only the omnibar can (back to its settings search, K5's Undo). */
  onArrivalAction?: (action: MariArrivalAction) => void;
  /** The handoff an arrival Fix card sends with; the only arrival path that carries the error text. */
  arrivalFixContext?: ProfessorMariAskContext | null;
  /** The open editor beside her (omnibar); her pending context follows it when it changes. */
  editorResource?: ProfessorMariContextResource | null;
  /** She sits beside the editor (companion panel or sheet): her field follows editor focus and is marked. */
  editorCompanion?: boolean;
  onChatWindowOpenChange?: (open: boolean) => void;
  onChatWindowExitComplete?: () => void;
};

/** The workspace tools note from the last time her window was open (see workspaceToolsIssue). */
let lastWorkspaceToolsIssue: string | null = null;

/** A turn with nothing to review shares this value, so its memoized row skips the window's re-renders. */
const NO_TURN_REVIEWS: MariTurnReviews = { changed: [], needsOk: [], records: new Set() };
const NO_CHIPS: MariSuggestionChip[] = [];

/** The newest page of her thread. The first load starts it beside the arrival routing, not after it. */
function fetchMariThreadMessages(id: string, signal?: AbortSignal) {
  return api.get<Message[]>(`/chats/${id}/messages?limit=80`, { signal });
}

/** Points her context at an editor field, with the field's current text as its draft. */
function withCapturedEditorField(
  current: ProfessorMariAskContext | null,
  editor: ProfessorMariContextResource | null,
  field: { id: string; label: string },
) {
  const ui = useUIStore.getState();
  const root = ui.mariCompanionRoot?.closest<HTMLElement>(".mari-editor-shell") ?? ui.mariCompanionRoot;
  const value = root ? mariFieldText(root, field.id) : null;
  const captured = value === null ? null : mariFieldDraft(field.id, value, null, null);
  return withEditorField(current, editor, { ...field, ...(captured ? { draft: { value: captured.value } } : {}) });
}

/** Mari workspace changes whose theme switch already got its "Keep this theme?" try (see the history effect). */
const mariThemeTriesHandled = new Set<string>();

/** How many past messages her transcript draws at first, and how many more each Show older adds. */
const MARI_HEAD_WINDOW = 24;

export function HomeProfessorMariChat({
  pageActive = true,
  attachedFooter = false,
  chatWindowOpen: controlledChatWindowOpen,
  embeddedTab = false,
  omnibarMode = false,
  launchHidden = false,
  initialAskContext = null,
  submitDraftRequest = 0,
  openChatId = null,
  pendingReviewRequest = 0,
  pendingReviewId = null,
  omnibarHeaderSlot = null,
  omnibarStatusSlot = null,
  omnibarMenuSlot = null,
  arrival = null,
  arrivalAppendRequest = 0,
  arrivalThread = null,
  arrivalOwnThreadRequest = 0,
  onArrivalAction,
  arrivalFixContext = null,
  editorResource = null,
  editorCompanion = false,
  onChatWindowOpenChange,
  onChatWindowExitComplete,
}: HomeProfessorMariChatProps) {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: connectionsRaw, isLoading: connectionsLoading } = useConnections();
  const sidecarModelDownloaded = useSidecarStore((state) => state.modelDownloaded);
  const sidecarModelDisplayName = useSidecarStore((state) => state.modelDisplayName);
  const sidecarNativeToolCalls = useSidecarStore((state) => state.config.enableNativeToolCalls);
  const sidecarAsAgentsDefault = useSidecarStore((state) => state.config.useAsAgentsDefault);
  const fetchSidecarStatus = useSidecarStore((state) => state.fetchStatus);
  const trackAchievement = useTrackAchievement();
  // A reopen draws the thread she showed last in its first frame (when the arrival routing would land there
  // too); the first load below only refreshes it, or moves to the thread it picks.
  const [cachedThread] = useState(() =>
    cachedMariThread(
      omnibarMode && arrivalThread && arrivalAppendRequest > 0
        ? {
            context: arrivalThread,
            continuedThereId: continuedThereByContext.get(arrivalThread.key),
            ownThread: arrivalOwnThreadRequest === arrivalAppendRequest,
          }
        : null,
    ),
  );
  const [chatId, setChatId] = useState<string | null>(cachedThread?.chatId ?? null);
  const { data: attachedContext } = useMariWorkspaceContext(chatId);
  const [messages, setMessages] = useState<Message[]>(cachedThread?.messages ?? []);
  // The Mari tab keeps its own unsent question: it never turns up pre-filled in the sheet you open from an
  // editor, which asks about something else (keyboard QC round 2, PN19).
  const draftKey = embeddedTab ? PROFESSOR_MARI_TAB_DRAFT_KEY : PROFESSOR_MARI_DRAFT_KEY;
  // #9340: the draft is this component's state while you type and reaches the shared store in a pause
  // (mari-composer-draft); the omnibar's handoff still writes the store, and that write replaces it here.
  const draftPersist = useMemo(
    () =>
      createMariDraftPersist(useChatStore.getState().inputDrafts.get(draftKey) ?? "", (value) =>
        useChatStore.getState().setInputDraft(draftKey, value),
      ),
    [draftKey],
  );
  const [draft, setDraftState] = useState(() => draftPersist.current());
  const enterToSend = useUIStore((state) => state.enterToSendProfessorMari);
  const setDraft = useCallback(
    (next: string | ((current: string) => string)) => {
      const value = typeof next === "function" ? next(draftPersist.current()) : next;
      draftPersist.set(value);
      setDraftState(value);
    },
    [draftPersist],
  );
  useEffect(() => {
    const adopt = () => {
      const outside = draftPersist.stored(useChatStore.getState().inputDrafts.get(draftKey) ?? "");
      if (outside !== null) setDraftState(outside);
    };
    // A different draft key (the Mari tab vs the sheet) starts from that key's own draft.
    setDraftState(draftPersist.current());
    // Also a write made between the first render and this subscription.
    adopt();
    const unsubscribe = useChatStore.subscribe(adopt);
    window.addEventListener("pagehide", draftPersist.flush);
    return () => {
      unsubscribe();
      window.removeEventListener("pagehide", draftPersist.flush);
      draftPersist.flush();
    };
  }, [draftKey, draftPersist]);
  // Ghost-text completion for the composer: the user's own names first, because
  // "tell me about cel|" almost always means one of their characters.
  const completionCharacters = useCharacterListRows();
  const completionPersonas = usePersonas();
  const completionLorebooks = useLorebooks();
  const completionPresets = usePresets();
  const referenceChats = useChats();
  const referenceAgents = useAgentConfigs();
  const capabilityAgents = useCapabilityAgentRegistry();
  const referenceDocs = useMariDocs();
  const completionCandidates = useMemo(
    () => [
      // A character's display name lives inside its card data, not on the row.
      ...(completionCharacters.data ?? []).map((item) => {
        const record = item as Record<string, unknown>;
        return getCharacterDisplayIdentity({ data: record.data, comment: record.comment as string | null | undefined });
      }),
      ...[completionPersonas.data, completionLorebooks.data, completionPresets.data].flatMap((list) =>
        (list ?? []).map((item) => (item as { name?: string }).name ?? ""),
      ),
    ],
    [completionCharacters.data, completionLorebooks.data, completionPersonas.data, completionPresets.data],
  );
  const characterPreviewById = useMemo(() => {
    const previews = new Map<string, CharacterPreviewModel>();
    for (const item of completionCharacters.data ?? []) {
      const preview = buildCharacterPreviewModel(item);
      if (preview) previews.set(preview.id, preview);
    }
    return previews;
  }, [completionCharacters.data]);
  const lorebookPreviewById = useMemo(
    () =>
      new Map(
        (completionLorebooks.data ?? []).map((item) => {
          const preview = buildLorebookPreviewModel(item);
          return [preview.id, preview] as const;
        }),
      ),
    [completionLorebooks.data],
  );
  const draftCompletion = useMemo(() => completeInlineAt(draft, completionCandidates), [completionCandidates, draft]);
  // #10545: kept outside her window, like her draft text, so closing it doesn't drop the files you attached.
  const [attachments, setAttachments] = useMariComposerFiles();
  const [composerScroll, setComposerScroll] = useState({ left: 0, top: 0 });
  const [handoffContext, setHandoffContext] = useState<ProfessorMariAskContext | null>(() => initialAskContext ?? null);
  const characterFallbackName = t("omnibar.categories.character", "Character");
  const focusedCharacter = resolveContextCharacter(handoffContext, characterPreviewById, characterFallbackName);
  const lorebookFallbackName = t("omnibar.categories.lorebook", "Lorebook");
  const focusedLorebook = resolveContextLorebook(handoffContext, lorebookPreviewById, lorebookFallbackName);
  const [isReadingAttachments, startAttachmentRead] = useMariComposerFileReads();
  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null);
  const { data: featureModels, isLoading: featureModelsLoading } = useFeatureModels();
  const [workspaceStatus, setWorkspaceStatus] = useState<MariWorkspaceStatus | null>(null);
  /** When this client's newest run started and ended; the live timer and "Worked for" read it. */
  const [workspaceRunClock, setWorkspaceRunClock] = useState<{ startedAt: number; endedAt: number | null } | null>(
    null,
  );
  const [workspaceActive, setWorkspaceActive] = useState(false);
  // The newest run, from the server: its clock survives a reload, and showing it marks it seen (the top-bar pill clears).
  const mariPresence = useMariPresence();
  const serverRun = mariPresence.latestRun;
  // A run that started before a reload (or in another tab) is still live here: show its timeline and clock.
  const serverRunningHere = serverRun?.outcome === "running" && serverRun.chatId === chatId;
  useMarkMariRunSeen(chatId, serverRun, mariPresence.working);
  useEffect(() => {
    if (!serverRun || serverRun.chatId !== chatId) return;
    setWorkspaceRunClock({ startedAt: serverRun.startedAt, endedAt: serverRun.finishedAt });
  }, [chatId, serverRun?.id, serverRun?.chatId, serverRun?.startedAt, serverRun?.finishedAt]);
  const [workspaceTimeline, setWorkspaceTimeline] = useState<WorkspaceTimelineItem[]>([]);
  const [workspaceReviewActionId, setWorkspaceReviewActionId] = useState<string | null>(null);
  const [workspaceDestination, setWorkspaceDestination] = useState<ProfessorMariWorkspaceDestination>("chat");
  const [chatRowMenuId, setChatRowMenuId] = useState<string | null>(null);
  const chatRowMenuRef = useRef<HTMLDivElement>(null);
  const chatRowPopoverRef = useRef<HTMLDivElement>(null);
  // While a phone keyboard is open the header is one line and the destinations sit in a menu. An open
  // menu keeps it compact (moving focus into the menu closes the keyboard); closing the menu restores it.
  const keyboardOpen = useChatKeyboardOpen();
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  // Back (swipe, hardware back) closes the ☰ menu and stays with Professor Mari.
  useBackDismiss(headerMenuOpen, () => setHeaderMenuOpen(false));
  const headerMenuRef = useRef<HTMLDivElement>(null);
  const headerMenuWrapperRef = useMemo(
    () => ({
      get current() {
        return headerMenuRef.current?.parentElement ?? null;
      },
    }),
    [],
  );
  const headerCompact = keyboardOpen || headerMenuOpen;
  const chatHistoryOpen = workspaceDestination === "chats";
  // The slot is empty by default. A user who never opens a panel sees a
  // stream and a composer, and nothing else exists for them.
  const [chatHistory, setChatHistory] = useState<ProfessorMariChatSummary[]>([]);
  const [chatHistoryQuery, setChatHistoryQuery] = useState("");
  const [chatHistoryLoading, setChatHistoryLoading] = useState(false);
  const [chatHistorySelectionMode, setChatHistorySelectionMode] = useState(false);
  const [selectedChatHistoryIds, setSelectedChatHistoryIds] = useState<Set<string>>(new Set());
  const [renamingChatId, setRenamingChatId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const skillsMenuOpen = workspaceDestination === "skills";
  const [skills, setSkills] = useState<MariWorkspaceSkillDetail[]>([]);
  const [skillsDiagnostics, setSkillsDiagnostics] = useState<string[]>([]);
  const [skillsLoading, setSkillsLoading] = useState(false);
  const [skillsSaving, setSkillsSaving] = useState(false);
  const [skillsQuery, setSkillsQuery] = useState("");
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [skillDraft, setSkillDraft] = useState<SkillDraftState>({ name: "", description: "", content: "" });
  const memoriesMenuOpen = workspaceDestination === "memories";
  const [memories, setMemories] = useState<MariInstructionDetail[]>([]);
  const [memoriesLoading, setMemoriesLoading] = useState(false);
  const [memoriesSaving, setMemoriesSaving] = useState(false);
  const [memoriesQuery, setMemoriesQuery] = useState("");
  const [selectedMemoryId, setSelectedMemoryId] = useState<string | null>(null);
  const [memoryDraft, setMemoryDraft] = useState<MemoryDraftState>({ name: "", description: "", content: "" });
  // True from the first frame behind a cached thread, so nothing routes an arrival before the first load does.
  const [loadingHistory, setLoadingHistory] = useState(cachedThread !== null);
  const [loadedMessagesChatId, setLoadedMessagesChatId] = useState<string | null>(cachedThread?.chatId ?? null);
  const [sending, setSending] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [cancelledChatId, setCancelledChatId] = useState<string | null>(null);
  const [recovery, setRecoveryState] = useState<ProfessorMariRecovery | null>(null);
  // The top-bar edge reads this too, so a client-side failure (404/network before the server
  // ever saw the run) turns it red the same as a server-recorded one.
  const setRecovery = useCallback((value: ProfessorMariRecovery | null) => {
    setRecoveryState(value);
    useChatStore.getState().setMariClientRunFailed(value !== null);
  }, []);
  // Direction A: an answered prompt or review folds to one row ("✓ Kept") until the next send.
  const [resolvedPrompts, setResolvedPrompts] = useState<
    Array<{
      chatId: string | null;
      approval: MariWorkspacePendingApproval;
      outcome: "applied" | "discarded";
    }>
  >([]);
  const [connectionMenuOpen, setConnectionMenuOpen] = useState(false);
  const [permissionsMenuOpen, setPermissionsMenuOpen] = useState(false);
  // #5740: keyed by messageId so expansion never carries over when a new
  // round's record replaces the old one under a different reply.
  const [expandedUnderstoodRequestMessageId, setExpandedUnderstoodRequestMessageId] = useState<string | null>(null);
  const permissionsModeWriteSeqRef = useRef(0);
  // Chat id of pending mode writes (null = none): polls hold mode fields only
  // for the chat the write targets, and count tracks overlapping writes.
  const permissionsModeWritePendingChatRef = useRef<string | null>(null);
  const permissionsModeWritePendingCountRef = useRef(0);

  const permissionsButtonRef = useRef<HTMLButtonElement | null>(null);
  const permissionsMenuRef = useRef<HTMLDivElement | null>(null);
  const [historyPickerOpen, setHistoryPickerOpen] = useState(false);
  const [contextViewerOpen, setContextViewerOpen] = useState(false);
  const [selectedContextId, setSelectedContextId] = useState<string | null>(null);
  const [internalChatWindowOpen, setInternalChatWindowOpen] = useState(false);
  const [mobileFocusMode, setMobileFocusMode] = useState(false);
  const hasLoadedRef = useRef(false);
  /** Her conversation while the first load waits for it, so an early question waits for the same answer. */
  const firstChatRef = useRef<Promise<Chat> | null>(null);
  /** That answer has come, and said which connection is saved in her conversation. */
  const [savedConnectionRead, setSavedConnectionRead] = useState(false);
  const notifiedApprovalIdsRef = useRef<Set<string>>(new Set());
  const seenReviewIdsRef = useRef<Set<string>>(new Set());
  const reviewsPrimedRef = useRef(false);
  const activeChatIdRef = useRef<string | null>(cachedThread?.chatId ?? null);
  // The chat the status on screen was polled for (refreshWorkspaceStatus); a switch clears it.
  const statusPolledForChatRef = useRef<string | null | undefined>(undefined);
  const messagesRef = useRef<Message[]>(messages);
  // #12035: the question of the send under way, while only this window has it. `after` is the newest question the
  // server held before it, so an older one with the same words is not taken for its saved copy.
  const unsavedQuestionRef = useRef<{ message: Message; after: string | undefined } | null>(null);
  const messageLoadAbortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  /** The side panel beside her chat (Chats, Skills, Memories…), closed when a review is brought into view. */
  const sidePanelRef = useRef<HTMLDivElement>(null);
  const landingCleanupRef = useRef<(() => void) | null>(null);
  const suggestionFocusFrameRef = useRef<number | null>(null);
  const transcriptFollowOutputRef = useRef(true);
  // Right after reserving the turn's height, "top of the question" and "bottom of the page" can be
  // only a few px apart (the reservation IS the viewport height), so the native "scroll" event OUR OWN
  // placement scroll fires would otherwise read as the reader already being near the bottom and re-arm
  // following before a single token has streamed. Swallow exactly that one event.
  const suppressNextScrollEventRef = useRef(false);
  const connectionButtonRef = useRef<HTMLButtonElement>(null);
  const connectionMenuRef = useRef<HTMLDivElement>(null);
  const lastSyncedMemoryIdRef = useRef<string | null>(null);
  const lastSyncedSkillIdRef = useRef<string | null>(null);
  const hasLoadedSkillsRef = useRef(false);
  const memoriesLoadSeqRef = useRef(0);
  const embeddedTextareaRef = useRef<HTMLTextAreaElement>(null);
  const floatingTextareaRef = useRef<HTMLTextAreaElement>(null);
  const mobileDialogRef = useRef<HTMLDivElement>(null);
  const workspaceAbortRef = useRef<AbortController | null>(null);
  const stopRequestRef = useRef<Promise<{ returned?: MariPendingMessage[] }> | null>(null);
  const workspaceRunIdRef = useRef(0);
  const pendingWorkspaceTextRef = useRef("");
  const handledWorkspaceRefreshIdsRef = useRef<Set<string> | null>(null);
  const latestConnectionSelectionRef = useRef<string | null>(selectedConnectionId);
  const pendingConnectionPersistRef = useRef<string | null>(null);
  const connectionPersistInFlightRef = useRef(false);
  const attachmentRemovalInFlightRef = useRef<Set<string>>(new Set());
  const regenerationInFlightRef = useRef(false);
  const messageMutationBusyRef = useRef(false);

  const appendPendingWorkspaceText = useCallback(() => {
    const pendingText = pendingWorkspaceTextRef.current;
    pendingWorkspaceTextRef.current = "";
    if (pendingText) setWorkspaceTimeline((current) => appendTextTimeline(current, pendingText));
  }, []);
  const workspaceTextThrottle = useMemo(
    () => rafThrottle<void>(appendPendingWorkspaceText),
    [appendPendingWorkspaceText],
  );

  useEffect(() => () => workspaceTextThrottle.cancel(), [workspaceTextThrottle]);

  useEffect(
    () => () => {
      messageLoadAbortRef.current?.abort();
      messageLoadAbortRef.current = null;
      landingCleanupRef.current?.();
      landingCleanupRef.current = null;
      if (suggestionFocusFrameRef.current !== null) {
        window.cancelAnimationFrame(suggestionFocusFrameRef.current);
        suggestionFocusFrameRef.current = null;
      }
    },
    [],
  );

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // The thread on screen outlives her pane (it unmounts with the omnibar), so the next open draws it at once.
  useEffect(() => {
    if (chatId && loadedMessagesChatId === chatId) rememberMariThread(chatId, messages);
  }, [chatId, loadedMessagesChatId, messages]);

  const setActiveChatId = useCallback((id: string) => {
    activeChatIdRef.current = id;
    statusPolledForChatRef.current = undefined;
    setChatId(id);
  }, []);

  // This ref callback is recreated (and so re-invoked by React on the SAME node) whenever any of its
  // deps change, not only when a chat is freshly opened - e.g. once more when the initial load of a
  // brand-new chat catches up to a chatId that handleSubmit's own send already moved past. Landing on
  // the bottom must happen once per chat, not every time those deps happen to realign. A new node does
  // land again: a cached thread is on screen from the first render, and the node it landed in can be
  // replaced right after mount.
  const landedTranscriptRef = useRef<{ node: HTMLDivElement; chatId: string } | null>(null);
  // While she is followed to the bottom, a transcript that gets shorter from below (the keyboard
  // opening, the composer growing) keeps her newest line in view.
  const transcriptShrinkObserverRef = useRef<{ node: HTMLDivElement; observer: ResizeObserver } | null>(null);
  const setTranscriptScrollNode = useCallback(
    (node: HTMLDivElement | null) => {
      scrollRef.current = node;
      if (transcriptShrinkObserverRef.current?.node !== node) {
        transcriptShrinkObserverRef.current?.observer.disconnect();
        transcriptShrinkObserverRef.current = null;
        if (node && typeof ResizeObserver !== "undefined") {
          let height = node.clientHeight;
          const observer = new ResizeObserver(() => {
            const shrank = height > 0 && node.clientHeight > 0 && node.clientHeight < height;
            height = node.clientHeight;
            if (shrank && transcriptFollowOutputRef.current) scrollProfessorMariTranscriptToBottom(node);
          });
          observer.observe(node);
          transcriptShrinkObserverRef.current = { node, observer };
        }
      }
      const cancelLanding = () => {
        if (!landingCleanupRef.current) return;
        landingCleanupRef.current();
        landingCleanupRef.current = null;
      };
      if (!node) {
        // A landing cut off before it finished (a detach, StrictMode's double attach) lands again.
        if (landingCleanupRef.current) landedTranscriptRef.current = null;
        return cancelLanding();
      }
      if (!chatId || loadedMessagesChatId !== chatId) return;
      if (landedTranscriptRef.current?.node === node && landedTranscriptRef.current.chatId === chatId) return;
      cancelLanding();
      landedTranscriptRef.current = { node, chatId };
      // Older turns off screen have only an estimated height (content-visibility, mari.css), and the ones
      // the bottom brings into view measure frames later (#9115), so the pin keeps its budget; see
      // landProfessorMariTranscript. It is cancelled when this node, the chat or her window changes.
      transcriptFollowOutputRef.current = true;
      const stopLanding = landProfessorMariTranscript(
        node,
        (frame) => window.requestAnimationFrame(frame),
        (handle) => window.cancelAnimationFrame(handle),
        () => {
          transcriptFollowOutputRef.current = true;
        },
      );
      landingCleanupRef.current = stopLanding;
    },
    [chatId, loadedMessagesChatId],
  );

  // The composer floats over the transcript; the transcript's bottom padding and fade both
  // need the dock's live height, kept on the shared pane as a CSS var so both can read it in CSS.
  // A ref callback, not a mount effect: leaving her pane for Search unmounts the dock while this
  // component stays mounted, and the new dock on return must be measured again, or the transcript
  // loses its bottom padding and her empty state slides under the composer.
  const composerDockRef = useRef<HTMLFormElement | null>(null);
  const attachComposerDock = useCallback((dock: HTMLFormElement | null) => {
    composerDockRef.current = dock;
    const pane = dock?.parentElement;
    if (!dock || !pane) return;
    const sync = () => pane.style.setProperty("--mari-dock-h", `${dock.offsetHeight}px`);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(dock);
    return () => {
      observer.disconnect();
      composerDockRef.current = null;
    };
  }, []);

  // The newest turn (the local user message plus everything that follows it) reserves the
  // transcript's visible height so her reply grows into empty space instead of changing the
  // scrollable height, and the question is placed under the header exactly once, on send.
  const activeTurnRef = useRef<HTMLDivElement>(null);
  const [turnStartMessageId, setTurnStartMessageId] = useState<string | null>(null);

  // Grow without a jump. Measure at `auto`, put the old height back and set the new one, so the CSS
  // height transition runs; the cap is the field's max-height (8 lines, 6 on touch, in globals.css).
  // Returns whether the text is taller than the cap.
  const resizeComposer = useCallback((textarea: HTMLTextAreaElement) => {
    const from = textarea.offsetHeight;
    const scrollTop = textarea.scrollTop;
    textarea.style.height = "auto";
    const cap = Number.parseFloat(getComputedStyle(textarea).maxHeight);
    const to = Number.isFinite(cap) ? Math.min(textarea.scrollHeight, cap) : textarea.scrollHeight;
    const capped = textarea.scrollHeight > to;
    textarea.style.height = `${from}px`;
    void textarea.offsetHeight;
    textarea.style.height = `${to}px`;
    textarea.scrollTop = scrollTop;
    textarea.toggleAttribute("data-scrolled", textarea.scrollTop >= 1);
    return capped;
  }, []);

  const focusComposer = useCallback(() => {
    if (suggestionFocusFrameRef.current !== null) {
      window.cancelAnimationFrame(suggestionFocusFrameRef.current);
    }
    suggestionFocusFrameRef.current = window.requestAnimationFrame(() => {
      suggestionFocusFrameRef.current = null;
      const textarea = floatingTextareaRef.current ?? embeddedTextareaRef.current;
      textarea?.focus();
    });
  }, []);

  // An action that removes its own button (a handoff, Accept, Undo, Keep) would drop focus to the
  // page, where Escape and Tab no longer reach her window. Not on touch: focusing the field raises the keyboard.
  const keepKeyboardInWindow = useCallback(() => {
    if (!matchesMediaQuery(COARSE_POINTER_QUERY)) focusComposer();
  }, [focusComposer]);

  // Opening her window puts the caret in her box, except on touch: there it would raise the keyboard
  // over her latest answer before you've read it. A tap on the box brings it up.
  useEffect(() => {
    if (controlledChatWindowOpen && !window.matchMedia("(pointer: coarse)").matches) focusComposer();
  }, [controlledChatWindowOpen, focusComposer]);

  // #9340: at most one resize a frame. Typed or pasted text measures (style writes, three layouts) only once it
  // overflows the field, and not at all at the cap, where the field only scrolls; any other edit may need fewer lines.
  const composerSizedRef = useRef<{ field: HTMLTextAreaElement; value: string; capped: boolean } | null>(null);
  const composerResizeFrameRef = useRef(0);
  useLayoutEffect(() => {
    if (composerResizeFrameRef.current) return;
    composerResizeFrameRef.current = window.requestAnimationFrame(() => {
      composerResizeFrameRef.current = 0;
      const textarea = floatingTextareaRef.current;
      if (!textarea) return;
      const sized = composerSizedRef.current;
      if (
        sized?.field === textarea &&
        onlyInsertedInto(sized.value, textarea.value) &&
        (sized.capped || textarea.scrollHeight <= textarea.clientHeight + 1)
      ) {
        sized.value = textarea.value;
        return;
      }
      composerSizedRef.current = { field: textarea, value: textarea.value, capped: resizeComposer(textarea) };
    });
  }, [draft, resizeComposer]);
  useEffect(
    () => () => {
      window.cancelAnimationFrame(composerResizeFrameRef.current);
      composerResizeFrameRef.current = 0;
    },
    [],
  );

  const hasActiveGeneration = useChatStore((state) => (chatId ? state.abortControllers.has(chatId) : false));
  const reduceMotion = useReducedMotion();
  const reduceAmbientEffects = useReducedAmbientEffects();
  // The omnibar already has a fixed shell. Destination animation makes its
  // contents appear to reload and moves the composer while switching tabs.
  const paneTransition = omnibarMode
    ? { duration: 0 }
    : reduceMotion
      ? { duration: 0 }
      : PROFESSOR_MARI_PANE_TRANSITION;
  const mariPhase = useChatStore((state) => (chatId ? (state.mariPhaseByChatId.get(chatId) ?? null) : null));
  const mariChips = useAgentStore((state) => state.mariChips);
  const mariChipsChatId = useAgentStore((state) => state.mariChipsChatId);
  const setMariChips = useAgentStore((state) => state.setMariChips);
  const mariTodos = useAgentStore((state) => state.mariTodos);
  const mariTodosChatId = useAgentStore((state) => state.mariTodosChatId);
  const clearMariChips = useAgentStore((state) => state.clearMariChips);
  const professorMariSuggestionsEnabled = useUIStore((state) => state.professorMariSuggestionsEnabled);
  const showContextUsage = useUIStore((state) => state.showContextUsage);

  const languageConnections = useMemo<ProfessorMariConnectionOption[]>(
    () => filterLanguageGenerationConnections((connectionsRaw ?? []) as APIConnection[]),
    [connectionsRaw],
  );
  const connectionOptions = useMemo<ProfessorMariConnectionOption[]>(() => {
    if (!sidecarModelDownloaded) return languageConnections;
    return [
      ...languageConnections,
      {
        id: LOCAL_SIDECAR_CONNECTION_ID,
        name: sidecarModelDisplayName
          ? t("ui.chat.homeprofessormarichat.builtInModelNamed", { model: sidecarModelDisplayName })
          : t("connections.add.device.builtIn"),
        model: sidecarModelDisplayName ?? "local-sidecar",
        provider: "local_sidecar",
        isDefault: languageConnections.length === 0,
      },
    ];
  }, [languageConnections, sidecarModelDisplayName, sidecarModelDownloaded, t]);
  const selectedConnection = useMemo(
    () => connectionOptions.find((connection) => connection.id === selectedConnectionId) ?? null,
    [connectionOptions, selectedConnectionId],
  );
  // With no model picked for her (in her chat or under Jobs), she runs on the Professor Mari job's default, as the
  // server picks it: the Agents job's model, else Main. She kept the model stored on her chat instead (QC panel 8
  // V-67).
  const effectiveConnection =
    selectedConnection ??
    (sidecarAsAgentsDefault
      ? connectionOptions.find((connection) => connection.id === LOCAL_SIDECAR_CONNECTION_ID)
      : undefined) ??
    connectionOptions.find((connection) => String(connection.defaultForAgents) === "true") ??
    // `/connections` sends isDefault as "true"/"false"; a bare truthy check took "false" too.
    connectionOptions.find((connection) => String(connection.isDefault) === "true") ??
    connectionOptions[0] ??
    null;
  const connectionSource: "picked" | "agents" | "main" = selectedConnection
    ? "picked"
    : (effectiveConnection?.id === LOCAL_SIDECAR_CONNECTION_ID && sidecarAsAgentsDefault) ||
        String(effectiveConnection?.defaultForAgents) === "true"
      ? "agents"
      : "main";
  const effectiveConnectionId = effectiveConnection?.id ?? null;
  const noConnection = !connectionsLoading && !effectiveConnection;
  const oneShotContext = handoffContext && !isPersistentProfessorMariContext(handoffContext) ? handoffContext : null;
  const oneShotContextFacets = useMemo(() => professorMariContextFacets(oneShotContext), [oneShotContext]);
  // The composer's context row shows everything she is using - the one-shot facets and her lasting
  // focus (a character or lorebook) - so it stays after the first send instead of vanishing.
  const composerContextFacets = useMemo(() => professorMariContextFacets(handoffContext), [handoffContext]);
  const removeOneShotFacet = useCallback(
    (facet: ProfessorMariContextFacet) =>
      setHandoffContext((current) => withoutProfessorMariContextFacet(current, facet.kind)),
    [],
  );
  const contextBudget = useMemo(
    () => resolveProfessorMariContextBudget(messages, workspaceStatus?.connection?.maxContext),
    [messages, workspaceStatus?.connection?.maxContext],
  );
  const isBusy = sending || stopping || hasActiveGeneration || workspaceActive;
  // A run ended while focus waited on the composer shell: hand it to the field (not on touch, see above).
  useEffect(() => {
    if (isBusy || !document.activeElement?.classList.contains("mari-workspace-composer")) return;
    if (!matchesMediaQuery(COARSE_POINTER_QUERY)) focusComposer();
  }, [focusComposer, isBusy]);
  useEffect(() => {
    messageMutationBusyRef.current = isBusy;
  }, [isBusy]);
  const canSubmitMessage = !stopping && (draft.trim().length > 0 || attachments.length > 0) && !isReadingAttachments;
  const starterSuggestionsAvailable = shouldOfferProfessorMariStarterSuggestions({
    chatId,
    loadedMessagesChatId,
    messageCount: messages.length,
    busy: isBusy,
  });
  // #5748: re-derive the Accept chip from the persisted deferral flag, because the
  // shared chips slot is ephemeral and a reload or unrelated run clears it.
  const lastLoadedMessage = messages.length > 0 ? messages[messages.length - 1] : undefined;
  const lastLoadedMessageExtra =
    lastLoadedMessage && typeof lastLoadedMessage.extra === "object" ? lastLoadedMessage.extra : null;
  const pendingDeferredMutations = mariHasDeferredMutations({
    chatId,
    loadedMessagesChatId,
    isBusy,
    lastMessage: lastLoadedMessage,
  });
  // Slice 70: the chips her last answer offered are saved on it, so a reload keeps them.
  const savedChips = useMemo(
    () =>
      chatId !== null && loadedMessagesChatId === chatId && !isBusy && lastLoadedMessage?.role === "assistant"
        ? sanitizeMariSuggestionChips(lastLoadedMessageExtra?.mariSuggestions, { maxChips: 6 })
        : [],
    [chatId, isBusy, lastLoadedMessage?.role, lastLoadedMessageExtra, loadedMessagesChatId],
  );
  // The card her last answer ended on. Any later message of yours moves the last row on, which answers it.
  const pendingQuestions = useMemo(
    () =>
      chatId !== null && loadedMessagesChatId === chatId && lastLoadedMessage?.role === "assistant"
        ? sanitizeMariQuestions(lastLoadedMessageExtra?.mariQuestions)
        : [],
    [chatId, lastLoadedMessage?.role, lastLoadedMessageExtra, loadedMessagesChatId],
  );
  // Her to-do list: this run's live one, else the run status's (a reloaded page, a late window), else the newest saved row.
  const serverTodos = serverRunningHere ? serverRun?.todos : undefined;
  const shownTodos = useMemo(
    () =>
      chooseMariTodos(
        mariTodosChatId === chatId ? mariTodos : null,
        serverTodos,
        chatId !== null && loadedMessagesChatId === chatId ? messages : [],
      ),
    [chatId, loadedMessagesChatId, mariTodos, mariTodosChatId, messages, serverTodos],
  );
  const visibleSuggestionChips = useMemo(() => {
    const targets = {
      chats: referenceChats.data,
      characters: completionCharacters.data,
      personas: completionPersonas.data,
      lorebooks: completionLorebooks.data,
      presets: completionPresets.data,
      agents: referenceAgents.data,
      capabilityAgents: capabilityAgents.data,
    };
    const storeChipsForChat = (mariChipsChatId === chatId && mariChips.length > 0 ? mariChips : savedChips).map(
      (chip) => withValidSuggestionAction(chip, targets),
    );
    return pendingDeferredMutations && !storeChipsForChat.some((chip) => chip.id === MARI_AUTHORIZATION_ACCEPT_CHIP.id)
      ? withHeldChangeDeclineChip([
          MARI_AUTHORIZATION_ACCEPT_CHIP,
          ...(professorMariSuggestionsEnabled ? storeChipsForChat : []),
        ])
      : storeChipsForChat.some((chip) => chip.id === "authorization-accept")
        ? withHeldChangeDeclineChip(
            storeChipsForChat.filter((chip) => professorMariSuggestionsEnabled || chip.id === "authorization-accept"),
          )
        : professorMariSuggestionsEnabled && storeChipsForChat.length > 0
          ? storeChipsForChat
          : professorMariSuggestionsEnabled && starterSuggestionsAvailable
            ? MARI_STARTER_CHIPS
            : [];
  }, [
    capabilityAgents.data,
    chatId,
    completionCharacters.data,
    completionLorebooks.data,
    completionPersonas.data,
    completionPresets.data,
    mariChips,
    mariChipsChatId,
    pendingDeferredMutations,
    professorMariSuggestionsEnabled,
    referenceAgents.data,
    referenceChats.data,
    savedChips,
    starterSuggestionsAvailable,
  ]);
  const selectedSkill = useMemo(
    () => skills.find((skill) => skill.id === selectedSkillId) ?? null,
    [selectedSkillId, skills],
  );
  // Shipped skills are always on, so counting them would leave a badge that never changes.
  const activeSkillCount = skills.filter((skill) => skill.enabled && skill.origin !== "builtin").length;
  const selectedMemory = useMemo(
    () => memories.find((memory) => memory.id === selectedMemoryId) ?? null,
    [selectedMemoryId, memories],
  );
  const activeMemoryCount = memories.filter((memory) => memory.enabled).length;
  const chatHistorySortMode = useUIStore((state) => state.mariPanelSortMode);
  const setChatHistorySortMode = useUIStore((state) => state.setMariPanelSortMode);
  const displayedChatHistory = useMemo(() => {
    const normalizedQuery = chatHistoryQuery.trim().toLowerCase();
    const filtered = normalizedQuery
      ? chatHistory.filter((item) =>
          // A thread is also found by what it is about.
          `${item.name ?? ""} ${readMariThread(item).contextLabel ?? ""}`.toLowerCase().includes(normalizedQuery),
        )
      : chatHistory;
    return [...filtered].sort((left, right) =>
      compareMariPanelItems(
        { name: left.name ?? "", createdAt: left.createdAt },
        { name: right.name ?? "", createdAt: right.createdAt },
        chatHistorySortMode,
      ),
    );
  }, [chatHistory, chatHistoryQuery, chatHistorySortMode]);
  const desktopChatWindowOpen = controlledChatWindowOpen ?? internalChatWindowOpen;
  const chatWindowOpen = desktopChatWindowOpen || mobileFocusMode;
  // Her page (or tab) on screen, with the window in front, counts as reading her (QC panel 2, D3). The omnibar pane
  // reports its own visibility.
  const showsFullSize = !omnibarMode && pageActive && (embeddedTab || chatWindowOpen);
  const documentVisible = useDocumentVisible();
  useEffect(() => {
    if (!showsFullSize || !documentVisible) return;
    const { setMariPageVisible } = useUIStore.getState();
    setMariPageVisible(true);
    return () => setMariPageVisible(false);
  }, [documentVisible, showsFullSize]);
  // One identity: the omnibar hands down a new onChatWindowOpenChange on each of its renders, and the close and
  // open-a-result handlers built on this reach every row of her transcript, so every omnibar render re-rendered
  // all of her rows (#10139).
  const setChatWindowOpen = useStableCallback((open: boolean) => {
    setInternalChatWindowOpen(open);
    onChatWindowOpenChange?.(open);
  });

  const applyHandoff = useCallback(
    (handoff: ProfessorMariHandoff) => {
      if (handoff.draft !== undefined) setDraft(handoff.draft);
      setHandoffContext(handoff.context ?? null);
      if (handoff.completion?.kind === "return-to-source") {
        setRecovery(null);
      }
      setChatWindowOpen(true);
      if (!window.matchMedia("(pointer: coarse)").matches) focusComposer();
    },
    [focusComposer, setChatWindowOpen, setDraft, setRecovery],
  );

  useEffect(() => {
    const destination = omnibarMode ? "omnibar" : "home";
    const pending = consumeProfessorMariOpenRequest(destination);
    if (pending) applyHandoff(pending);
    const handleOpen = (event: Event) => {
      const handoff = (event as CustomEvent<ProfessorMariOpenDetail>).detail;
      if ((handoff.destination ?? "home") !== destination) return;
      applyHandoff(consumeProfessorMariOpenRequest(destination) ?? handoff);
    };
    window.addEventListener(PROFESSOR_MARI_OPEN_EVENT, handleOpen);
    return () => window.removeEventListener(PROFESSOR_MARI_OPEN_EVENT, handleOpen);
  }, [applyHandoff, omnibarMode]);

  // Direct prop channel (e.g. the omnibar Mari pane) — avoids the global open
  // event so a co-mounted Home instance never steals the handoff context.
  // Read when the history load lands, not when it starts: the arrival context can come in a commit
  // after this pane mounted, and the load must not then restore an older focus over it.
  const initialAskContextRef = useRef(initialAskContext);
  // Companion mode keeps her open while the user switches or closes the editor beside her, so the
  // context the next send carries must follow the editor, not stay on the one she was opened over.
  const lastEditorResourceRef = useRef(editorResource);
  const activeEditorField = useUIStore((state) => state.activeEditorField);
  // Last anchored field id seen; a refocus of the same field (or an unanchored control in between) changes nothing.
  const lastEditorFieldIdRef = useRef(activeEditorField?.id);
  useEffect(() => {
    const previous = lastEditorResourceRef.current;
    if (
      previous?.kind === editorResource?.kind &&
      previous?.id === editorResource?.id &&
      previous?.label === editorResource?.label
    )
      return;
    // Another record: its first focused field is new, even with the same id.
    if (previous?.kind !== editorResource?.kind || previous?.id !== editorResource?.id)
      lastEditorFieldIdRef.current = undefined;
    lastEditorResourceRef.current = editorResource;
    setHandoffContext((current) => retargetEditorContext(current, previous, editorResource));
  }, [editorResource]);
  // Companion mode: her field chip follows the anchored editor field the user focuses next.
  useEffect(() => {
    if (!activeEditorField || activeEditorField.id === lastEditorFieldIdRef.current) return;
    // The store value can outlive a record switch for one render; only a field that really has focus counts.
    const focused = document.activeElement?.closest<HTMLElement>("[data-mari-field]");
    if (focused?.dataset.mariField !== activeEditorField.id) return;
    lastEditorFieldIdRef.current = activeEditorField.id;
    if (!editorCompanion || !editorResource) return;
    setHandoffContext((current) =>
      current?.fieldId === activeEditorField.id
        ? current
        : withCapturedEditorField(current, editorResource, activeEditorField),
    );
  }, [activeEditorField, editorCompanion, editorResource]);
  // ...and that field carries a faint mark in the editor (styles/mari.css).
  const companionRoot = useUIStore((state) => state.mariCompanionRoot);
  const markedFieldId =
    editorCompanion &&
    editorResource &&
    handoffContext?.resource?.kind === editorResource.kind &&
    handoffContext.resource.id === editorResource.id
      ? handoffContext.fieldId
      : undefined;
  const markedElementRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!markedFieldId) return;
    // Two anchors can share an id (the header name and the Metadata name): prefer the focused one, then the last one.
    const focused = document.activeElement?.closest<HTMLElement>("[data-mari-field]");
    const last = markedElementRef.current;
    const root = companionRoot?.closest<HTMLElement>(".mari-editor-shell") ?? companionRoot;
    const field =
      focused?.dataset.mariField === markedFieldId
        ? focused
        : last?.isConnected && last.dataset.mariField === markedFieldId
          ? last
          : root && findMariField(root, markedFieldId);
    if (!field) return;
    markedElementRef.current = field;
    field.dataset.mariFocus = "";
    return () => {
      delete field.dataset.mariFocus;
    };
  }, [companionRoot, markedFieldId, activeEditorField]);
  useEffect(() => {
    initialAskContextRef.current = initialAskContext;
    if (initialAskContext) setHandoffContext(initialAskContext);
  }, [initialAskContext]);

  const loadMessages = useCallback(
    async (
      id: string,
      options: {
        restoreFocus?: boolean | (() => boolean);
        shouldApply?: (items: Message[]) => boolean;
        timeoutMs?: number;
        /** The same request, already started (the first load's, beside the arrival routing). */
        prefetched?: Promise<Message[]>;
      } = {},
    ) => {
      messageLoadAbortRef.current?.abort();
      const controller = new AbortController();
      messageLoadAbortRef.current = controller;
      try {
        const items = await (options.prefetched ??
          fetchMariThreadMessages(
            id,
            options.timeoutMs ? requestTimeoutSignal(options.timeoutMs, controller.signal) : controller.signal,
          ));
        if (
          controller.signal.aborted ||
          messageLoadAbortRef.current !== controller ||
          activeChatIdRef.current !== id ||
          options.shouldApply?.(items) === false
        ) {
          return;
        }
        const rows = items.map((message) => ({ ...message, extra: toMessageExtra(message) }));
        // An answer from before the server saved your question lacks it: the question stays on screen, last.
        const question = unsavedQuestionRef.current;
        if (question?.message.chatId === id) {
          // Not only the newest row: a message you sent her meanwhile can already follow the saved copy.
          const later = rows.slice(rows.findIndex((row) => row.id === question.after) + 1);
          if (!later.some((row) => isSavedUserMessage(row) && row.content === question.message.content))
            rows.push(question.message);
        }
        // Unchanged messages keep their objects, so a reload (or the refresh behind a cached thread) only
        // renders the rows that changed.
        const normalizedMessages = keepUnchangedMessages(messagesRef.current, rows);
        setMessages(normalizedMessages);
        messagesRef.current = normalizedMessages;
        let restoredContext: ProfessorMariAskContext | null = null;
        for (let index = normalizedMessages.length - 1; index >= 0; index -= 1) {
          const messageContext = getProfessorMariMessageContext(normalizedMessages[index]!);
          if (messageContext === undefined) continue;
          restoredContext = messageContext;
          break;
        }
        const restoreFocus =
          typeof options.restoreFocus === "function" ? options.restoreFocus() : options.restoreFocus !== false;
        // The Mari tab starts a visit without an old editor's focus: a card you edited on another device (or
        // yesterday) must not ride along on an unrelated question (keyboard QC round 2, PN20). Within the
        // visit, asking about it keeps it attached as before.
        if (restoreFocus) setHandoffContext(embeddedTab ? null : persistentResourceContext(restoredContext));
        setLoadedMessagesChatId(id);
        return normalizedMessages;
      } catch (error) {
        if (controller.signal.aborted) return;
        throw error;
      } finally {
        if (messageLoadAbortRef.current === controller) messageLoadAbortRef.current = null;
      }
    },
    [embeddedTab],
  );

  const loadChatHistory = useCallback(async () => {
    setChatHistoryLoading(true);
    try {
      const items = await api.get<ProfessorMariChatSummary[]>("/chats/internal/professor-mari/chats");
      rememberMariThreads(items);
      setChatHistory(items);
      setSelectedChatHistoryIds((current) => {
        const availableIds = new Set(items.map((item) => item.id));
        return new Set([...current].filter((id) => availableIds.has(id)));
      });
    } finally {
      setChatHistoryLoading(false);
    }
  }, []);

  const loadSkills = useCallback(async () => {
    setSkillsLoading(true);
    try {
      const response = await api.get<MariWorkspaceSkillsResponse>("/professor-mari/workspace/skills");
      setSkills(response.skills);
      setSkillsDiagnostics(response.diagnostics);
      const isInitialSkillsLoad = !hasLoadedSkillsRef.current;
      hasLoadedSkillsRef.current = true;
      setSelectedSkillId((current) => {
        if (current && response.skills.some((skill) => skill.id === current)) return current;
        // Only auto-expand the first row on the very first load. On later refreshes, keep the user's
        // choice: a null (collapsed) selection stays collapsed, and a removed selection falls back to
        // null instead of reopening the first row.
        return isInitialSkillsLoad ? (response.skills[0]?.id ?? null) : null;
      });
    } finally {
      setSkillsLoading(false);
    }
  }, []);

  const loadMemories = useCallback(async () => {
    const seq = ++memoriesLoadSeqRef.current;
    setMemoriesLoading(true);
    try {
      const response = await api.get<MariInstructionsResponse>("/professor-mari/workspace/instructions");
      // Ignore a stale response that resolved after a newer load (mount load vs post-write refresh),
      // so an older list can't overwrite the newer one or reset the selection.
      if (seq !== memoriesLoadSeqRef.current) return;
      setMemories(response.instructions);
      // Memories open collapsed; only a row the user opened stays open across refreshes.
      setSelectedMemoryId((current) =>
        current && response.instructions.some((memory) => memory.id === current) ? current : null,
      );
    } finally {
      if (seq === memoriesLoadSeqRef.current) setMemoriesLoading(false);
    }
  }, []);

  const ensureProfessorMariChat = useCallback(
    async (connectionId: string | null) => {
      const params = new URLSearchParams();
      if (connectionId) params.set("connectionId", connectionId);
      const query = params.toString();
      const chat = await api.get<Chat>(`/chats/internal/professor-mari${query ? `?${query}` : ""}`);
      setActiveChatId(chat.id);
      // The ensure/restart/activate writes in this file are deliberately
      // unguarded (#5641): each loads or switches to a Mari chat whose id is
      // unknown before the request, with no concurrent local metadata edits
      // to protect.
      qc.setQueryData(chatKeys.detail(chat.id), chat);
      return chat;
    },
    [qc, setActiveChatId],
  );

  /** A fresh thread about `context` ("+", or an arrival with no thread for its screen yet). The open one is kept. */
  const startMariThread = useCallback(
    async (context: MariThreadContext | null, options: { connectionId?: string; signal?: AbortSignal } = {}) => {
      const params = new URLSearchParams();
      // The ref, not the render's effectiveConnectionId: the first-load arrival starts a thread right
      // after restoring her connection, before a re-render, and the stale fallback (the default
      // connection, often a chat's small one) would move her thread onto it.
      const latest = latestConnectionSelectionRef.current;
      const connectionId =
        options.connectionId ??
        (latest && connectionOptions.some((connection) => connection.id === latest) ? latest : effectiveConnectionId);
      if (connectionId) params.set("connectionId", connectionId);
      if (context) params.set("contextKey", context.key);
      if (context?.label) params.set("contextLabel", context.label);
      const chat = await api.post<Chat>(`/chats/internal/professor-mari/restart?${params.toString()}`, undefined, {
        signal: options.signal,
      });
      setActiveChatId(chat.id);
      qc.setQueryData(chatKeys.detail(chat.id), chat);
      return chat;
    },
    [connectionOptions, effectiveConnectionId, qc, setActiveChatId],
  );

  // Route an arrival to its context's thread before that thread's messages load, so the old one never flashes.
  const arrivalThreadRef = useRef(arrivalThread);
  arrivalThreadRef.current = arrivalThread;
  const arrivalAppendRequestRef = useRef(arrivalAppendRequest);
  arrivalAppendRequestRef.current = arrivalAppendRequest;
  const arrivalOwnThreadRequestRef = useRef(arrivalOwnThreadRequest);
  arrivalOwnThreadRequestRef.current = arrivalOwnThreadRequest;
  const handledArrivalRouteRef = useRef(0);
  const [routedArrivalRequest, setRoutedArrivalRequest] = useState(0);
  /** The thread an arrival offered "Continue here / New about ..." in, while that choice is open. */
  const [arrivalChoiceChatId, setArrivalChoiceChatId] = useState<string | null>(null);
  const pickArrivalThread = useCallback(
    async (currentId: string, context: MariThreadContext, connectionId?: string): Promise<string> => {
      const request = arrivalAppendRequestRef.current;
      handledArrivalRouteRef.current = request;
      // A question can be waiting for this, so a server that never answers counts as a failure below.
      const settled = new AbortController();
      const signal = requestTimeoutSignal(15_000, settled.signal);
      try {
        const threads = await api.get<ProfessorMariChatSummary[]>("/chats/internal/professor-mari/chats", { signal });
        rememberMariThreads(threads);
        const choice = chooseMariThread({
          threads: threads.map(readMariThread),
          contextKey: context.key,
          continuedThereId: continuedThereByContext.get(context.key),
          ownThread: request === arrivalOwnThreadRequestRef.current,
        });
        if (choice.kind === "new") return (await startMariThread(context, { connectionId, signal })).id;
        const targetId = choice.kind === "continue" ? choice.chatId : choice.recentChatId;
        setArrivalChoiceChatId(choice.kind === "ask" ? targetId : null);
        if (targetId !== currentId) {
          const chat = await api.post<Chat>(`/chats/internal/professor-mari/chats/${targetId}/activate`, undefined, {
            signal,
          });
          setActiveChatId(chat.id);
          qc.setQueryData(chatKeys.detail(chat.id), chat);
        }
        return targetId;
      } catch (error) {
        // The open thread is still a fine place to land.
        console.error("[Professor Mari] Failed to pick the thread for this screen", error);
        return currentId;
      } finally {
        // Ends the deadline too, which would otherwise run on after every arrival.
        settled.abort();
        setRoutedArrivalRequest(request);
      }
    },
    [qc, setActiveChatId, startMariThread],
  );
  /** Where the newest arrival belongs. Her window and a send can both ask; the first one picks for both (#12043). */
  const arrivalTargetRef = useRef<Promise<string> | null>(null);
  const routeArrivalThread = useCallback(
    async (currentId: string, connectionId?: string): Promise<string> => {
      const context = arrivalThreadRef.current;
      if (context && arrivalAppendRequestRef.current > handledArrivalRouteRef.current)
        arrivalTargetRef.current = pickArrivalThread(currentId, context, connectionId);
      return (await arrivalTargetRef.current) ?? currentId;
    },
    [pickArrivalThread],
  );

  // #5073: attaching chat history needs a Mari workspace chat to attach TO; create one if the user
  // hasn't sent a message yet, then open the picker (the picker itself is gated on a live chatId).
  const handleOpenHistoryPicker = useCallback(async () => {
    if (!activeChatIdRef.current) {
      try {
        await ensureProfessorMariChat(effectiveConnectionId);
      } catch {
        toast.error(localizeUi("ui.chat.homeprofessormarichat.attachChatHistoryNeedsChat"));
        return;
      }
    }
    setHistoryPickerOpen(true);
  }, [ensureProfessorMariChat, effectiveConnectionId, localizeUi]);

  // The Context Viewer is gated on a live chatId too (attachModals), so ensure one before opening —
  // otherwise the menu item would be a silent no-op when the user hasn't sent a message yet.
  const handleOpenContextViewer = useCallback(async () => {
    if (!activeChatIdRef.current) {
      try {
        await ensureProfessorMariChat(effectiveConnectionId);
      } catch {
        toast.error(localizeUi("ui.chat.homeprofessormarichat.attachChatHistoryNeedsChat"));
        return;
      }
    }
    setContextViewerOpen(true);
  }, [ensureProfessorMariChat, effectiveConnectionId, localizeUi]);

  // The list the composer shows comes with the status poll; a queue action's answer is just a fresher copy of it.
  const pendingWriteSeqRef = useRef(0);
  const queuedSinceSendRef = useRef<string[]>([]);
  // The newest message id when a send saved the editor first ("" for none); null when the last send did not.
  const presavedAfterRef = useRef<{ chatId: string; after: string } | null>(null);
  useEffect(() => {
    if (presavedAfterRef.current?.chatId !== chatId) presavedAfterRef.current = null;
  }, [chatId]);
  const showPendingMessages = useCallback((forChatId: string, pendingMessages: MariPendingMessageSummary[]) => {
    pendingWriteSeqRef.current += 1;
    setWorkspaceStatus((current) => current && { ...current, pendingMessages, pendingMessagesChatId: forChatId });
  }, []);
  const refreshWorkspaceStatus = useCallback(
    async (shouldApply?: () => boolean) => {
      // #5725: the server resolves the EFFECTIVE mode (chat override ?? global
      // default) for the chat we name here - so a response is only valid for
      // the chat that was active when the request STARTED.
      const chatIdAtStart = activeChatIdRef.current;
      const params = new URLSearchParams();
      if (effectiveConnectionId) params.set("connectionId", effectiveConnectionId);
      if (chatIdAtStart) params.set("chatId", chatIdAtStart);
      const query = params.toString();
      const writeSeqAtStart = permissionsModeWriteSeqRef.current;
      const pendingSeqAtStart = pendingWriteSeqRef.current;
      const status = await readWorkspaceStatusShared(query, `${writeSeqAtStart}|${pendingSeqAtStart}`);
      if (shouldApply?.() === false || activeChatIdRef.current !== chatIdAtStart) return status;
      const samePolledChat = statusPolledForChatRef.current === chatIdAtStart;
      statusPolledForChatRef.current = chatIdAtStart;
      // A mode write that landed while this poll was in flight is newer than
      // the polled value - keep the current mode fields, apply the rest.
      setWorkspaceStatus((current) => {
        const next =
          current &&
          (permissionsModeWriteSeqRef.current !== writeSeqAtStart ||
            (permissionsModeWritePendingCountRef.current > 0 &&
              permissionsModeWritePendingChatRef.current === chatIdAtStart))
            ? {
                ...status,
                permissionsMode: current.permissionsMode,
                permissionsModeDefault: current.permissionsModeDefault,
                permissionsModeSource: current.permissionsModeSource,
              }
            : status;
        // The same for the queue: a change made while this poll was in flight is newer than what it read.
        const applied =
          current && pendingWriteSeqRef.current !== pendingSeqAtStart
            ? {
                ...next,
                pendingMessages: current.pendingMessages,
                pendingMessagesChatId: current.pendingMessagesChatId,
              }
            : next;
        // An idle poll of the same chat keeps the object it has and every part that did not change, so a poll that
        // read nothing new does not re-render every row of her transcript (#10139). While a run is active
        // every poll is a new object: the detached-run recovery below counts them. The first poll after a chat
        // switch is new throughout, even when it equals the chat before: the review priming below waits for a
        // review list with a new identity.
        return applied.active || !samePolledChat ? applied : replaceEqualDeep(current, applied);
      });
      return status;
    },
    [effectiveConnectionId],
  );

  const refreshApprovalSurfaces = useCallback(async () => {
    await refreshWorkspaceStatus().catch(() => undefined);
    // Refresh the Memories panel after a keep or restore: a kept memory has to show
    // up, and reverting a memory insert deletes the row, so the panel would keep
    // rendering a stale client-side entry.
    await loadMemories().catch(() => undefined);
  }, [loadMemories, refreshWorkspaceStatus]);

  // #5725: the status payload is CHAT-SCOPED (effective mode for the active
  // chat), so a chat switch must refetch it immediately - waiting for news of
  // her status leaves the shield showing the PREVIOUS chat's mode in exactly the
  // window where the user reads it and decides to send. The guard drops the
  // response if the user switched again while it was in flight.
  useEffect(() => {
    if (!chatId) return;
    const id = chatId;
    void refreshWorkspaceStatus(() => activeChatIdRef.current === id).catch(() => undefined);
  }, [chatId, refreshWorkspaceStatus]);

  const tryThemeSwitchedByMari = useTryThemeSwitchedByMari();
  const invalidateWorkspaceData = useCallback(async () => {
    // Invalidation marks every query stale either way; the default 'active'
    // refetch pulls only what is mounted now, and everything else refreshes on
    // its next mount. refetchType:'all' here made every cached chat re-drain
    // its full message page history on each Mari workspace change (#4703).
    await qc.invalidateQueries();
  }, [qc]);

  const invalidateActionResult = useCallback(
    async (result: MariWorkspaceActionResult) => {
      if (result.resource.kind === "character") {
        await Promise.all([
          qc.invalidateQueries({ queryKey: characterKeys.all }),
          qc.invalidateQueries({ queryKey: characterKeys.detail(result.resource.id) }),
        ]);
      } else if (result.resource.kind === "persona") {
        await Promise.all([
          qc.invalidateQueries({ queryKey: characterKeys.personas }),
          qc.invalidateQueries({ queryKey: characterKeys.personaDetail(result.resource.id) }),
          qc.invalidateQueries({ queryKey: characterKeys.detail(result.resource.id) }),
        ]);
      } else if (result.resource.kind === "lorebook") {
        await qc.invalidateQueries({ queryKey: lorebookKeys.all });
      } else if (result.resource.kind === "preset") {
        await qc.invalidateQueries({ queryKey: presetKeys.all });
      } else if (result.resource.kind === "agent") {
        await qc.invalidateQueries({ queryKey: agentKeys.all });
      }
    },
    [qc],
  );

  useEffect(() => {
    void fetchSidecarStatus();
  }, [fetchSidecarStatus]);

  useEffect(() => {
    if (!workspaceStatus) return;
    const workspaceHistory = workspaceStatus.history ?? [];
    // Changes approved before the panel opened were refreshed when they were approved. Treating them
    // as new on every open re-fetched every app query (~35 requests) in front of the thread's messages.
    if (!handledWorkspaceRefreshIdsRef.current) {
      handledWorkspaceRefreshIdsRef.current = new Set(
        workspaceHistory.filter((entry) => entry.status === "approved").map((entry) => entry.id),
      );
      return;
    }
    const handled = handledWorkspaceRefreshIdsRef.current;
    const visibleHistoryIds = new Set(workspaceHistory.map((entry) => entry.id));
    for (const id of handled) {
      if (!visibleHistoryIds.has(id)) handled.delete(id);
    }

    const appliedChanges = workspaceHistory.filter((entry) => {
      if (entry.status !== "approved") return false;
      return !handled.has(entry.id);
    });
    if (appliedChanges.length === 0) return;
    for (const entry of appliedChanges) {
      handled.add(entry.id);
    }
    // A theme switch from Mari gets "Keep this theme?" in this tab, like one picked in the Theme Library.
    // Module-level, because the Mari page and the Ctrl+K pane can both be mounted and see the same change.
    const themeChanges = appliedChanges.filter(
      (entry) => (entry.affectedTables?.custom_themes ?? 0) > 0 && !mariThemeTriesHandled.has(entry.id),
    );
    themeChanges.forEach((entry) => mariThemeTriesHandled.add(entry.id));
    const themesBefore = themeChanges.length ? qc.getQueryData<Theme[]>(themeKeys.list()) : undefined;
    const activeBefore = themesBefore ? (themesBefore.find((theme) => theme.isActive)?.id ?? null) : undefined;
    if (activeBefore !== undefined) {
      void tryThemeSwitchedByMari(activeBefore).catch((error) => {
        console.error("[Professor Mari] Failed to start Keep this theme? after her theme change", error);
      });
    }
    // Only the lists those changes touched (a new lorebook refetches lorebooks, not every query in the app).
    const changedTables = appliedChanges.flatMap((entry) => Object.keys(entry.affectedTables ?? {}));
    void invalidateMariRefreshScope(qc, mariRefreshScopeForTables(changedTables), invalidateWorkspaceData).catch(
      (error) => {
        console.error("[Professor Mari] Failed to refresh app data after workspace change", error);
        toast.error(localizeUi("ui.chat.homeprofessormarichat.professorMariAppliedAWorkspaceChangeButAppData"), {
          description: describeProfessorMariError(error),
          duration: 12_000,
        });
      },
    );
  }, [invalidateWorkspaceData, workspaceStatus, localizeUi, qc, tryThemeSwitchedByMari]);

  useEffect(() => {
    latestConnectionSelectionRef.current = selectedConnectionId;
  }, [selectedConnectionId]);

  const reportLoadFailure = useCallback(
    (error: unknown) => {
      console.error("[Professor Mari] Failed to load home assistant", error);
      // A question can be waiting for the same answer: one toast for both.
      toast.error(localizeUi("ui.chat.homeprofessormarichat.professorMariCouldNotLoad"), {
        id: "professor-mari-load",
        description: describeProfessorMariError(error),
        duration: 12_000,
      });
    },
    [localizeUi],
  );

  useEffect(() => {
    if (hasLoadedRef.current || connectionsLoading || featureModelsLoading) return;
    hasLoadedRef.current = true;
    setLoadingHistory(true);
    const prefetchMessages = (id: string) => {
      const items = fetchMariThreadMessages(id);
      items.catch(() => undefined);
      return { id, items, runId: workspaceRunIdRef.current };
    };
    let prefetched = cachedThread ? prefetchMessages(cachedThread.chatId) : null;
    // Her own pick is the Professor Mari job's model (her chat's picker and Jobs both set it). The model stored on
    // her chat is only where the last one was written down: restoring it kept an old model after Main moved on.
    const storedConnectionId = selectedConnectionId ?? featureModels?.mariConnectionId ?? null;
    const storedConnectionExists =
      !!storedConnectionId && connectionOptions.some((connection) => connection.id === storedConnectionId);
    if (storedConnectionExists && !selectedConnectionId) {
      setSelectedConnectionId(storedConnectionId);
      latestConnectionSelectionRef.current = storedConnectionId;
    }
    const firstChat = ensureProfessorMariChat(storedConnectionExists ? storedConnectionId : null).finally(() => {
      firstChatRef.current = null;
    });
    firstChatRef.current = firstChat;
    firstChat
      .then(async (chat) => {
        // Her messages load beside the routing; it usually keeps the thread she is already in.
        if (prefetched?.id !== chat.id) prefetched = prefetchMessages(chat.id);
        setSavedConnectionRead(true);
        const targetId = await routeArrivalThread(chat.id);
        // An early send can have moved her on before this load's own answer came.
        if (targetId !== chat.id) setActiveChatId(targetId);
        return loadMessages(targetId, {
          restoreFocus: () => !initialAskContextRef.current,
          // Asked for again when you sent something during the routing: this answer has neither question nor reply.
          prefetched:
            prefetched.id === targetId && prefetched.runId === workspaceRunIdRef.current ? prefetched.items : undefined,
        });
      })
      .catch(reportLoadFailure)
      .finally(() => setLoadingHistory(false));
  }, [
    connectionOptions,
    connectionsLoading,
    featureModels,
    featureModelsLoading,
    ensureProfessorMariChat,
    loadMessages,
    reportLoadFailure,
    routeArrivalThread,
    selectedConnectionId,
    setActiveChatId,
    cachedThread,
  ]);

  // Missing workspace tools (often just no admin secret) are a calm note in the transcript, not a toast
  // that covers her header every time she opens. Status, skills and memories all report here once.
  // A reopen shows the note she saw last from its first frame, instead of popping it in once the status
  // request is back (a flicker on phones, Nov 14); a status that loads fine this time takes it away.
  const [workspaceToolsIssue, setWorkspaceToolsIssueState] = useState<string | null>(lastWorkspaceToolsIssue);
  const workspaceToolsIssueFromCacheRef = useRef(lastWorkspaceToolsIssue !== null);
  const setWorkspaceToolsIssue = useCallback((update: (current: string | null) => string | null) => {
    workspaceToolsIssueFromCacheRef.current = false;
    setWorkspaceToolsIssueState((current) => {
      const next = update(current);
      lastWorkspaceToolsIssue = next;
      return next;
    });
  }, []);
  const reportWorkspaceToolsIssue = useCallback(
    (error: unknown, fallback?: string) =>
      setWorkspaceToolsIssue(
        (current) =>
          (workspaceToolsIssueFromCacheRef.current ? null : current) ??
          (error instanceof ApiError && (error.status === 401 || error.status === 403)
            ? localizeUi("ui.chat.homeprofessormarichat.professorMariWorkspaceToolsNeedAdminAccess")
            : (fallback ?? describeProfessorMariError(error))),
      ),
    [localizeUi, setWorkspaceToolsIssue],
  );
  // Her tab stays mounted while hidden: coming back within the poll interval reuses the last status
  // instead of asking the server again (each visit waited on it, 1.8-2.2 s on an iPad, Nov 15).
  const workspaceStatusCheckedAtRef = useRef(0);
  useEffect(() => {
    if (!pageActive) return;
    const status = followProfessorMariWorkspaceStatus(qc, refreshWorkspaceStatus);
    const fresh = Date.now() - workspaceStatusCheckedAtRef.current < 15_000;
    void (fresh ? Promise.resolve() : status.read())
      .then(() => {
        if (!fresh) workspaceStatusCheckedAtRef.current = Date.now();
        if (workspaceToolsIssueFromCacheRef.current) setWorkspaceToolsIssue(() => null);
      })
      .catch((error) => {
        setWorkspaceStatus(
          (current) =>
            current && { ...current, error: translate("ui.chat.homeprofessormarichat.workspaceStatusUnavailable") },
        );
        reportWorkspaceToolsIssue(
          error,
          localizeUi("ui.chat.homeprofessormarichat.workspaceImportsAndChangesMayNotShowLiveProgress"),
        );
      });
    const refreshVisibleWorkspaceStatus = () => {
      if (document.hidden) return;
      void status
        .read()
        .then(() => {
          workspaceStatusCheckedAtRef.current = Date.now();
        })
        .catch(() => undefined);
    };
    document.addEventListener("visibilitychange", refreshVisibleWorkspaceStatus);
    return () => {
      status.stop();
      document.removeEventListener("visibilitychange", refreshVisibleWorkspaceStatus);
    };
  }, [pageActive, qc, refreshWorkspaceStatus, localizeUi, reportWorkspaceToolsIssue, setWorkspaceToolsIssue]);

  // Recovery for runs this client is no longer attached to (#5719): if the status poll sees a
  // server-side run finish while no local send closure drives it (the stream died, or Mini-Mari was
  // closed and reopened), reload the persisted reply so it does not stay invisible until a manual
  // chat switch. Arming takes TWO status writes that see the run active with no local closure: one
  // alone is often the STALE active:true a local run's finally leaves for one render, and firing on
  // it would repeat the reload after every long local run. The fire and the reload's shouldApply
  // are pinned to the armed run id, so a new local send cancels the recovery. Deps use the status
  // OBJECT: each poll writes a fresh one, and the count must advance on same-value readings.
  const detachedRunArmingRef = useRef<{ observations: number; runId: number } | null>(null);
  useEffect(() => {
    const remoteActive = workspaceStatus?.active === true;
    if (remoteActive && !workspaceActive) {
      const runId = workspaceRunIdRef.current;
      const current = detachedRunArmingRef.current;
      detachedRunArmingRef.current =
        current && current.runId === runId
          ? { observations: current.observations + 1, runId }
          : { observations: 1, runId };
      return;
    }
    const armed = detachedRunArmingRef.current;
    detachedRunArmingRef.current = null;
    if (
      !remoteActive &&
      !workspaceActive &&
      armed &&
      armed.observations >= 2 &&
      armed.runId === workspaceRunIdRef.current
    ) {
      const chatIdToReload = activeChatIdRef.current;
      const armedRunId = armed.runId;
      if (chatIdToReload) {
        void loadMessages(chatIdToReload, {
          shouldApply: () => activeChatIdRef.current === chatIdToReload && workspaceRunIdRef.current === armedRunId,
        }).catch((error) => {
          console.error("[Professor Mari] Failed to reload messages after a detached workspace run", error);
        });
        void invalidateWorkspaceData();
      }
    }
  }, [workspaceStatus, workspaceActive, loadMessages, invalidateWorkspaceData]);

  useEffect(() => {
    void loadSkills().catch((error) => {
      console.error("[Professor Mari] Failed to load skills", error);
      setSkillsDiagnostics([translate("ui.chat.homeprofessormarichat.professorMariSkillsUnavailable")]);
      reportWorkspaceToolsIssue(error);
    });
  }, [loadSkills, reportWorkspaceToolsIssue]);

  useEffect(() => {
    if (!chatHistoryOpen) return;
    void loadChatHistory().catch((error) => {
      console.error("[Professor Mari] Failed to load chats", error);
      toast.error(localizeUi("ui.chat.homeprofessormarichat.professorMariCouldNotLoadHerPreviousChats"), {
        description: describeProfessorMariError(error),
        duration: 12_000,
      });
    });
  }, [chatHistoryOpen, loadChatHistory, localizeUi]);

  useEffect(() => {
    if (chatHistoryOpen) return;
    setChatHistorySelectionMode(false);
    setSelectedChatHistoryIds(new Set());
  }, [chatHistoryOpen]);

  useEffect(() => {
    const id = selectedSkill?.id ?? null;
    // Only reload the draft when the SELECTED skill changes, not when the same skill's row ref
    // changes because the enabled toggle refetched it, which would silently clobber unsaved
    // name/description/content edits (the toggle sits on the row, above the open editor).
    if (id === lastSyncedSkillIdRef.current) return;
    lastSyncedSkillIdRef.current = id;
    if (!selectedSkill) {
      setSkillDraft({ name: "", description: "", content: "" });
      return;
    }
    setSkillDraft({
      name: selectedSkill.name,
      description: selectedSkill.description,
      content: selectedSkill.content,
    });
  }, [selectedSkill]);

  useEffect(() => {
    void loadMemories().catch((error) => {
      console.error("[Professor Mari] Failed to load memories", error);
      reportWorkspaceToolsIssue(error);
    });
  }, [loadMemories, reportWorkspaceToolsIssue]);

  useEffect(() => {
    const id = selectedMemory?.id ?? null;
    // Only reload the draft when the SELECTED memory changes, not when the same memory's row
    // ref changes because a flag toggle (enable/Persistent) refetched it, which would silently
    // clobber unsaved name/description/content edits, since the Persistent toggle sits in the pane.
    if (id === lastSyncedMemoryIdRef.current) return;
    lastSyncedMemoryIdRef.current = id;
    if (!selectedMemory) {
      setMemoryDraft({ name: "", description: "", content: "" });
      return;
    }
    setMemoryDraft({
      name: selectedMemory.name,
      description: selectedMemory.description,
      content: selectedMemory.content,
    });
  }, [selectedMemory]);

  const pendingChangeReviews = useMemo(
    () => workspaceStatus?.pendingApprovals ?? [],
    [workspaceStatus?.pendingApprovals],
  );

  // Alert the user when Professor Mari finished her work and is now blocked
  // waiting on an approval. The notification helpers no-op while the app is
  // focused, so a present user just sees the in-app review card. Reviews are
  // re-fetched from the workspace service on re-entry, so the card is already waiting too.
  useEffect(() => {
    const fresh = pendingChangeReviews.filter((approval) => !notifiedApprovalIdsRef.current.has(approval.id));
    const liveIds = new Set(pendingChangeReviews.map((approval) => approval.id));
    for (const id of notifiedApprovalIdsRef.current) if (!liveIds.has(id)) notifiedApprovalIdsRef.current.delete(id);
    if (fresh.length === 0) return;
    for (const approval of fresh) notifiedApprovalIdsRef.current.add(approval.id);
    const uiState = useUIStore.getState();
    const notification = {
      allowWhenFocused: uiState.notificationsWhenFocused,
      characterName: "Professor Mari",
      title: translate("ui.chat.homeprofessormarichat.professorMariNeedsYourApproval"),
      tag: "marinara-mari-approval",
    };
    void showLocalMessageNotification({ ...notification, enabled: uiState.generationBrowserNotifications });
    showNativeMessageNotification({ ...notification, enabled: uiState.generationMobileNotifications });
  }, [pendingChangeReviews]);

  const workspaceTimelineActive = workspaceActive || hasActiveGeneration || serverRunningHere;
  // When a run ends, the composer halo flashes once and lets go instead of vanishing mid-turn. Set while
  // rendering (not in an effect), so the arrival routing below never sees the end of a run without it.
  const [composerHaloEnding, setComposerHaloEnding] = useState(false);
  const [haloSeenActive, setHaloSeenActive] = useState(workspaceTimelineActive);
  if (haloSeenActive !== workspaceTimelineActive) {
    setHaloSeenActive(workspaceTimelineActive);
    setComposerHaloEnding(!workspaceTimelineActive);
  }
  useEffect(() => {
    if (!composerHaloEnding) return;
    // Long enough for the faint green glow to sink out of view (mari-glow-settle) and her success story
    // to finish on the "Worked for" line before she rests.
    const timer = window.setTimeout(() => setComposerHaloEnding(false), 5_000);
    return () => window.clearTimeout(timer);
  }, [composerHaloEnding]);
  // A run that was still going when the window (re)opened (a reload, another device) ends with its
  // answer saved on the server only. Reload the thread once it ends, or the answer waits for a reopen.
  const timelineRunActiveRef = useRef(workspaceTimelineActive);
  useEffect(() => {
    const ended = timelineRunActiveRef.current && !workspaceTimelineActive;
    timelineRunActiveRef.current = workspaceTimelineActive;
    const runId = workspaceRunIdRef.current;
    // A send in flight reloads the thread itself (and its failure recovery needs that reload to land).
    if (!ended || !chatId || sending) return;
    void loadMessages(chatId, { restoreFocus: false, shouldApply: () => activeChatIdRef.current === chatId }).then(
      (rows) => {
        // The timeline can still hold the reply before this one, and it would stand in for the new one.
        if (rows?.at(-1)?.role === "assistant" && workspaceRunIdRef.current === runId)
          setWorkspaceTimeline(newestReplyTimeline(rows));
      },
      () => undefined,
    );
  }, [workspaceTimelineActive, chatId, loadMessages, sending]);
  // The page gave up on a request when its connection broke, but she went on without it (#12184). Once the server says
  // that this request is over, what it saved replaces the failure.
  const lostRequestId = recovery?.lostRequestId;
  useEffect(() => {
    if (!lostRequestId || !chatId || sending) return;
    let current = true;
    let loading = false;
    // The ref changes before `chatId` does when you open another thread, whose rows this must not stop.
    const shouldApply = () => current && activeChatIdRef.current === chatId;
    const takeSavedTurn = async () => {
      if (loading) return;
      loading = true;
      try {
        // Another reload of this thread stops this one, so it asks again until its rows are here.
        while (shouldApply()) {
          if (!(await loadMessages(chatId, { restoreFocus: false, shouldApply, timeoutMs: 30_000 }))) continue;
          setRecovery(null);
          setWorkspaceTimeline([]);
          return;
        }
      } catch {
        // The failure stays, and the server's next answer tries again.
      } finally {
        loading = false;
      }
    };
    const stop = onProfessorMariStatusAnswer(qc, (status) => {
      if (status.requests?.some((request) => request.id === lostRequestId && request.over)) void takeSavedTurn();
    });
    // Asked anew, because the last answer can be from before the server restarted.
    void qc.invalidateQueries({ queryKey: professorMariWorkspaceStatusKeys.all });
    return () => {
      current = false;
      stop();
    };
  }, [lostRequestId, chatId, sending, loadMessages, qc, setRecovery]);
  // A window that joined the run late gets no checkpoint event, so a Send now row leaving the list is its cue.
  const waitingSteerIds =
    workspaceStatus?.pendingMessagesChatId === chatId
      ? (workspaceStatus?.pendingMessages ?? [])
          .filter((message) => message.steer)
          .map((message) => message.id)
          .join(",")
      : "";
  const waitingSteerIdsRef = useRef(waitingSteerIds);
  useEffect(() => {
    const before = waitingSteerIdsRef.current ? waitingSteerIdsRef.current.split(",") : [];
    waitingSteerIdsRef.current = waitingSteerIds;
    const left = before.some((id) => !waitingSteerIds.split(",").includes(id));
    // A send in flight has the live stream and its own reload.
    if (!left || !chatId || sending || !workspaceTimelineActive) return;
    void loadMessages(chatId, { restoreFocus: false, shouldApply: () => activeChatIdRef.current === chatId }).catch(
      () => undefined,
    );
  }, [waitingSteerIds, chatId, loadMessages, sending, workspaceTimelineActive]);
  const emptyStateReady =
    omnibarMode && messages.length === 0 && !isBusy && chatId !== null && loadedMessagesChatId === chatId;
  // An arrival door (⌘J, the pull, the drag, Home's "Ask Professor Mari") opened into a chat that
  // already has history. Append the same arrival content (`buildMariArrival`'s output, unchanged) at
  // the bottom of the transcript instead of only showing it on an empty chat, so the door's "ask Mari
  // about this" promise still holds on a return visit. Local UI only: never persisted, no model call.
  const appendedArrivalReady = shouldAppendMariArrival({
    omnibarMode,
    messageCount: messages.length,
    chatId,
    loadedMessagesChatId,
  });
  const [appendedArrival, setAppendedArrival] = useState<MariArrival | null>(null);
  const handledArrivalAppendRequestRef = useRef(0);
  // An arrival after the first load (the pane was already open) routes here.
  useEffect(() => {
    if (!arrivalThread || arrivalAppendRequest <= handledArrivalRouteRef.current) return;
    // One choice at a time: two at once could end on the slower one's thread instead of the newest one's.
    if (routedArrivalRequest < handledArrivalRouteRef.current) return;
    // An arrival during a run waits until the finished run (its done marks, "Worked for") has been on
    // screen for the halo's settle time; rerouting the moment isBusy cleared wiped it unseen. The timeline
    // can stay live after isBusy clears (the server status still says running until it refreshes), and
    // the halo only starts when the timeline ends, so wait for that too.
    if (
      loadingHistory ||
      isBusy ||
      workspaceTimelineActive ||
      composerHaloEnding ||
      !chatId ||
      loadedMessagesChatId !== chatId
    )
      return;
    void routeArrivalThread(chatId).then((targetId) => {
      if (targetId === chatId) return;
      setWorkspaceTimeline([]);
      setWorkspaceRunClock(null);
      return loadMessages(targetId);
    });
  }, [
    arrivalAppendRequest,
    arrivalThread,
    chatId,
    composerHaloEnding,
    isBusy,
    loadMessages,
    loadedMessagesChatId,
    loadingHistory,
    routeArrivalThread,
    routedArrivalRequest,
    workspaceTimelineActive,
  ]);
  useEffect(() => {
    if (arrivalAppendRequest <= handledArrivalAppendRequestRef.current) return;
    // Wait for the arrival's thread, so it is not appended to the one being left.
    if (arrivalThread && routedArrivalRequest < arrivalAppendRequest) return;
    if (!appendedArrivalReady || !arrival || workspaceTimelineActive) return;
    handledArrivalAppendRequestRef.current = arrivalAppendRequest;
    setAppendedArrival(arrival);
  }, [
    arrivalAppendRequest,
    appendedArrivalReady,
    arrival,
    arrivalThread,
    routedArrivalRequest,
    workspaceTimelineActive,
  ]);
  // "New about <context>" from the arrival's choice: a fresh thread for this screen, the open one kept.
  const handleNewAboutContext = useCallback(async () => {
    const context = arrivalThreadRef.current;
    if (!context || isBusy) return;
    try {
      const chat = await startMariThread(context);
      setArrivalChoiceChatId(null);
      setAppendedArrival(null);
      setMessages([]);
      setLoadedMessagesChatId(chat.id);
      setWorkspaceTimeline([]);
      setWorkspaceRunClock(null);
      if (chatHistoryOpen) await loadChatHistory();
    } catch (error) {
      console.error("[Professor Mari] Failed to start a thread for this screen", error);
      toast.error(localizeUi("ui.chat.homeprofessormarichat.professorMariCouldNotOpenThatChat"), {
        description: describeProfessorMariError(error),
      });
    }
  }, [chatHistoryOpen, isBusy, loadChatHistory, localizeUi, startMariThread]);
  const appendedArrivalNodeRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (appendedArrival) appendedArrivalNodeRef.current?.scrollIntoView({ block: "nearest" });
  }, [appendedArrival]);
  // The timeline stays mounted through completion and displays the saved trace once it loads.
  const workspaceTimelineVisible = workspaceTimelineActive || workspaceTimeline.length > 0;
  const visiblePendingChangeReviews = useMemo(
    () => (!sending && !workspaceTimelineActive ? pendingChangeReviews : []),
    [pendingChangeReviews, sending, workspaceTimelineActive],
  );
  const visiblePendingChangeReviewKey = visiblePendingChangeReviews.map((approval) => approval.id).join("|");
  const latestMessage = messages[messages.length - 1];
  const lastUserMessage = messages.findLast((message) => message.role === "user");
  // p3-12: the "About" line already opens your message above, so her live work does not repeat it under it.
  const lastSentSubject = lastUserMessage ? getProfessorMariMessageContext(lastUserMessage)?.resource : null;
  const timelineRepeatsSubject = Boolean(
    lastSentSubject &&
    ((focusedCharacter && lastSentSubject.kind === "character" && lastSentSubject.id === focusedCharacter.id) ||
      (focusedLorebook && lastSentSubject.kind === "lorebook" && lastSentSubject.id === focusedLorebook.id)),
  );
  // R14: the one unresolved failure - this session's, or the one saved on the newest turn (after a reload,
  // or when the stream died before it could say so). She stays red until Retry, another model, a new
  // message or Dismiss; there is no timer.
  // A replacement can fail before emitting anything. Its preserved answer then follows the failed user row.
  const failureRow =
    lastUserMessage && toMessageExtra(lastUserMessage)?.mariFailedReplacement ? lastUserMessage : latestMessage;
  const savedRunError = failureRow ? getMessageRunError(failureRow) : null;
  const savedRunErrorMessage = savedRunError?.message;
  const activeRunError = useMemo(
    () =>
      isBusy
        ? null
        : recovery
          ? { kind: recovery.kind, detail: recovery.detail }
          : savedRunErrorMessage !== undefined
            ? { kind: classifyProfessorMariFailure(new Error(savedRunErrorMessage)), detail: savedRunErrorMessage }
            : null,
    [isBusy, recovery, savedRunErrorMessage],
  );
  const latestActionResults = useMemo(
    () => (latestMessage ? getMessageWorkspaceActionResults(latestMessage) : []),
    [latestMessage],
  );
  const mariPresentationState = resolveProfessorMariPresentationState({
    hasRecovery: Boolean(activeRunError),
    hasWorkspaceError: Boolean(workspaceStatus?.error),
    pendingReviewCount: countBlockingReviews(visiblePendingChangeReviews),
    working: workspaceTimelineActive,
    hasDraft: Boolean(draft.trim()),
    attachmentCount: attachments.length,
    hasActionResult: latestActionResults.length > 0,
    messageCount: messages.length,
  });
  // Outcomes come from runtime state, never from words in the assistant's reply.
  // A read she worked around is not a failure (no retry pose for a missing record she skipped).
  const latestTrace = latestMessage ? getMessageWorkspaceTrace(latestMessage) : null;
  const latestFailedSteps =
    latestMessage && latestTrace
      ? timelineItemsFromTrace(latestTrace, latestMessage)
          .flatMap((item) => (item.type === "tool" ? [item.tool] : []))
          .filter((tool, index, tools) => isHardStepFailure(tool, tools.slice(index + 1)))
      : [];
  // Her answer is there, so a failed step is not a failed attempt: the step has its own warning. Only when this
  // device lacks what every failed step needed does her line say so.
  const latestNeedsAnotherDevice = latestFailedSteps.length > 0 && latestFailedSteps.every((tool) => tool.notOnDevice);
  // A reply with a stored run shows Mari on its own timeline line; one without needs her line below it.
  const latestTurnHasTrace = Boolean(latestMessage && getMessageWorkspaceTrace(latestMessage));
  const restingStory = resolveMariRestStory({
    working: workspaceTimelineActive,
    failed: Boolean(activeRunError || workspaceStatus?.error) || latestNeedsAnotherDevice,
    cancelled: Boolean(chatId && cancelledChatId === chatId),
    needsApproval: visiblePendingChangeReviews.length > 0 || Boolean(pendingDeferredMutations),
    hasAppliedChanges: latestActionResults.length > 0,
  });
  // On the newest finished turn Mari stands on the "Worked for" line: her story (success just after
  // the run, then idle), or the retry / stopped / approval story while that is her state.
  const latestTurnRestStory: MariStoryState | null = workspaceTimelineActive
    ? null
    : restingStory && restingStory !== "success"
      ? restingStory
      : composerHaloEnding && latestFailedSteps.length === 0
        ? "success"
        : "idle";
  // The glow behind the composer takes her state's color: cyan while she thinks, pink while she writes,
  // her full logo while a tool runs, gold when she waits for you, red when something broke.
  const lastWorkItemType = workspaceTimeline.at(-1)?.type;
  const composerGlowTone =
    mariPresentationState !== "working"
      ? mariPresentationState
      : lastWorkItemType === "text"
        ? "writing"
        : lastWorkItemType === "tool"
          ? "working"
          : "thinking";
  const composerWorkingState = workspaceTimelineActive
    ? "true"
    : composerHaloEnding && composerGlowTone !== "broken"
      ? "ending"
      : undefined;

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    const decision = transcriptScrollAction({
      event: "grow",
      nearBottom: isProfessorMariTranscriptNearBottom(node),
      following: transcriptFollowOutputRef.current,
    });
    if (decision.scrollTo === "bottom") scrollProfessorMariTranscriptToBottom(node);
  }, [messages, workspaceTimeline, visiblePendingChangeReviewKey, workspaceStatus?.error, activeRunError?.detail]);

  // Scrolled up to read: a small round arrow above the composer brings you back to the newest line.
  // Same-value state updates bail out, so this re-renders only when the pill appears or leaves.
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const transcriptFollowRef = useRef<ReturnType<typeof followTranscriptGrowth> | null>(null);
  const transcriptStackRef = useRef<HTMLDivElement | null>(null);
  const setTranscriptStackNode = useCallback((node: HTMLDivElement | null) => {
    transcriptFollowRef.current?.stop();
    transcriptStackRef.current = node;
    transcriptFollowRef.current = node?.parentElement
      ? followTranscriptGrowth(
          node.parentElement,
          node,
          () => transcriptFollowOutputRef.current,
          // Only while her newest line is really out of view (QC panel 3 #5), and gone again once it is not.
          (newerBelow) => setShowJumpToLatest(newerBelow),
        )
      : null;
  }, []);

  const lastTranscriptScrollTopRef = useRef(0);
  const handleTranscriptScroll = useCallback(() => {
    const node = scrollRef.current;
    if (!node) return;
    const movedDown = node.scrollTop > lastTranscriptScrollTopRef.current;
    lastTranscriptScrollTopRef.current = node.scrollTop;
    if (suppressNextScrollEventRef.current) {
      suppressNextScrollEventRef.current = false;
      return;
    }
    // A hidden window resets its scroll to the top. That is not the reader scrolling away.
    if (node.clientHeight === 0) return;
    const decision = transcriptScrollAction({
      event: "user-scroll",
      nearBottom: isProfessorMariTranscriptNearBottom(node),
      following: transcriptFollowOutputRef.current,
      movedDown,
    });
    transcriptFollowOutputRef.current = decision.following;
    // Scrolled up, or into the room a send reserved under her reply: the arrow shows only with newer lines below.
    const stack = transcriptStackRef.current;
    setShowJumpToLatest(!transcriptFollowOutputRef.current && (stack ? isNewestContentBelowFold(node, stack) : true));
  }, []);
  const jumpToLatest = useCallback(() => {
    const node = scrollRef.current;
    if (!node) return;
    transcriptFollowOutputRef.current = true;
    node.scrollTo({ top: node.scrollHeight, behavior: reduceMotion ? "auto" : scrollBehavior() });
    setShowJumpToLatest(false);
  }, [reduceMotion]);

  // The instant the local user message commits, put its top under the header once and reserve the
  // turn's height so her reply grows into empty space - following starts false, the opposite of "stay
  // pinned to the bottom", until the reader scrolls there themselves.
  useLayoutEffect(() => {
    if (!turnStartMessageId) return;
    const node = scrollRef.current;
    const turn = activeTurnRef.current;
    if (!node || !turn) return;
    const dockHeight = composerDockRef.current?.offsetHeight ?? 0;
    if (node.clientHeight - dockHeight < 320) {
      // A short transcript (a phone with the keyboard up, a docked sheet) has no room to park the question
      // at the top and grow her answer below it out of view: follow her answer as it arrives instead
      // (keyboard QC round 2, TP5/PN18).
      turn.style.removeProperty("min-height");
      transcriptFollowOutputRef.current = true;
      setShowJumpToLatest(false);
      node.scrollTo({ top: node.scrollHeight, behavior: "auto" });
      return;
    }
    turn.style.minHeight = `${Math.max(0, node.clientHeight - dockHeight)}px`;
    const decision = transcriptScrollAction({
      event: "send",
      nearBottom: isProfessorMariTranscriptNearBottom(node),
      following: transcriptFollowOutputRef.current,
    });
    transcriptFollowOutputRef.current = decision.following;
    // A pin from just before the send (the question replacing her welcome) must not turn following back on.
    transcriptFollowRef.current?.unpin();
    setShowJumpToLatest(false);
    if (decision.scrollTo === "top") {
      // Instant, not smooth: a multi-frame animation would fire more than the one "scroll" event the
      // suppress guard below swallows. The guard self-clears next frame too, in case the target position
      // equals the current one and the browser never fires a "scroll" event to consume it.
      suppressNextScrollEventRef.current = true;
      node.scrollTo({ top: turn.offsetTop - 16, behavior: "auto" });
      window.requestAnimationFrame(() => {
        suppressNextScrollEventRef.current = false;
      });
    }
  }, [turnStartMessageId]);

  // Opening a different chat is not a send: drop the reservation and land on its history.
  useLayoutEffect(() => {
    setTurnStartMessageId(null);
    activeTurnRef.current?.style.removeProperty("min-height");
  }, [chatId]);

  const displayMessages = messages;
  const lastUserMessageId = messages.findLast((message) => message.role === "user")?.id;
  // Everything from the newest user message onward is "the active turn" - it reserves height and
  // never re-mounts mid-run (unlike the rest of the history, which renders plainly above it).
  const activeTurnStartIndex = lastUserMessageId
    ? displayMessages.findIndex((message) => message.id === lastUserMessageId)
    : displayMessages.length;
  const transcriptHeadMessages = useMemo(
    () => displayMessages.slice(0, activeTurnStartIndex),
    [activeTurnStartIndex, displayMessages],
  );
  // Her history draws its latest turns first, with Show older for the rest: every visit to her tab built
  // the whole history, about 1.1 s in Safari on the tablet layout with 80 messages (Nov 15).
  const [headWindow, setHeadWindow] = useState(MARI_HEAD_WINDOW);
  const olderAnchorRef = useRef<number | null>(null);
  useLayoutEffect(() => {
    setHeadWindow(MARI_HEAD_WINDOW);
  }, [chatId]);
  const showOlderHead = () => {
    const node = scrollRef.current;
    olderAnchorRef.current = node ? node.scrollHeight - node.scrollTop : null;
    setHeadWindow((count) => count + MARI_HEAD_WINDOW);
  };
  // Older turns arrive above: keep the turn you were reading where it was (Safari has no scroll anchoring).
  useLayoutEffect(() => {
    const keep = olderAnchorRef.current;
    const node = scrollRef.current;
    olderAnchorRef.current = null;
    if (keep !== null && node) node.scrollTop = node.scrollHeight - keep;
  }, [headWindow]);
  const activeTurnMessages = useMemo(
    () => displayMessages.slice(activeTurnStartIndex),
    [activeTurnStartIndex, displayMessages],
  );
  const showConnectionFirstHint = shouldShowProfessorMariConnectionHint({
    chatId,
    loadedMessagesChatId,
    sending,
    effectiveConnectionId,
  });

  useEffect(() => {
    if (!mobileFocusMode) return;
    const mediaQuery = window.matchMedia(NARROW_PHONE_QUERY);
    const previousOverflow = document.body.style.overflow;
    const syncScrollLock = () => {
      if (!mediaQuery.matches) {
        setMobileFocusMode(false);
        document.body.style.overflow = previousOverflow;
        return;
      }
      document.body.style.overflow = "hidden";
    };
    syncScrollLock();
    mediaQuery.addEventListener("change", syncScrollLock);
    return () => {
      mediaQuery.removeEventListener("change", syncScrollLock);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileFocusMode]);

  useDismiss(connectionMenuRef, connectionMenuOpen, () => setConnectionMenuOpen(false), {
    openerRef: connectionButtonRef,
  });

  useDismiss(permissionsMenuRef, permissionsMenuOpen, () => setPermissionsMenuOpen(false), {
    openerRef: permissionsButtonRef,
  });

  // The composer's mode and connection menus sit inside the omnibar dialog:
  // Escape closes the menu first, and only a second Escape reaches the dialog.
  const onPermissionsMenuKeyDown = useInDialogFocusScope(
    permissionsMenuRef,
    () => setPermissionsMenuOpen(false),
    permissionsMenuOpen,
  );
  const onConnectionMenuKeyDown = useInDialogFocusScope(
    connectionMenuRef,
    () => setConnectionMenuOpen(false),
    connectionMenuOpen,
  );
  // A Chats row's Rename/Delete live in its own ⋮ menu.
  const onChatRowMenuKeyDown = useInDialogFocusScope(
    chatRowPopoverRef,
    () => setChatRowMenuId(null),
    chatRowMenuId !== null,
  );
  const onHeaderMenuKeyDown = useInDialogFocusScope(headerMenuRef, () => setHeaderMenuOpen(false), headerMenuOpen);
  // The trigger sits next to the popover in one wrapper; a press on it closes the menu rather than toggling it again.
  useDismiss(headerMenuRef, headerMenuOpen, () => setHeaderMenuOpen(false), { openerRef: headerMenuWrapperRef });
  useDismiss(chatRowMenuRef, chatRowMenuId !== null, () => setChatRowMenuId(null));

  // #5725: the server-authoritative Permissions Mode. Display rides the status
  // payload; writes go through the dedicated validated PUT. The change applies
  // to Mari's NEXT run - an in-flight turn is never aborted by a mode switch.
  const permissionsMode: MariPermissionsMode = workspaceStatus?.permissionsMode ?? DEFAULT_MARI_PERMISSIONS_MODE;
  const permissionsModeDefault: MariPermissionsMode =
    workspaceStatus?.permissionsModeDefault ?? DEFAULT_MARI_PERMISSIONS_MODE;
  const permissionsModeOverridden = workspaceStatus?.permissionsModeSource === "chat";
  // #5725 per-chat: the header picker writes THIS chat's override; null clears
  // it back to the global default (which Settings -> Application sets).
  const changePermissionsMode = useCallback(
    async (mode: MariPermissionsMode | null) => {
      setPermissionsMenuOpen(false);
      const chatIdForMode = activeChatIdRef.current;
      if (!chatIdForMode) return;
      const writeSeq = ++permissionsModeWriteSeqRef.current;
      // No same-value short-circuits: the check state can be stale for up to
      // one poll after a chat switch, and silently dropping the user's click
      // (especially a "Use default" de-escalation) is worse than sending an
      // idempotent write that converges via the refetch below.
      setWorkspaceStatus((current) =>
        current
          ? {
              ...current,
              permissionsMode: mode ?? current.permissionsModeDefault,
              permissionsModeSource: mode === null ? "default" : "chat",
            }
          : current,
      );
      permissionsModeWritePendingChatRef.current = chatIdForMode;
      permissionsModeWritePendingCountRef.current += 1;
      // Chained on the SHARED coordinator, not concurrent: rapid A-then-B
      // selections must persist in click order, and the chain also covers the
      // Settings panel's global-default writes.
      const write = enqueueMariPermissionsModeWrite(async () => {
        try {
          await api.put("/professor-mari/workspace/permissions-mode", { mode, chatId: chatIdForMode });
          // A status poll that was in flight during the PUT resolves with the
          // OLD mode and would clobber the optimistic patch - refetch so the
          // panel converges on the server value. Guarded: a chat switch or a
          // newer mode write while the refetch is in flight drops it.
          void refreshWorkspaceStatus(
            () => activeChatIdRef.current === chatIdForMode && permissionsModeWriteSeqRef.current === writeSeq,
          ).catch(() => undefined);
        } catch (error) {
          // Only the LATEST write may surface - a stale failure must not
          // clobber a newer selection that already succeeded. Refetch the
          // authoritative state rather than restoring a rendered snapshot
          // (which can itself be an optimistic value or another chat's).
          if (permissionsModeWriteSeqRef.current !== writeSeq) return;
          console.error("[Professor Mari] Failed to change permissions mode", error);
          toast.error(localizeUi("ui.chat.homeprofessormarichat.couldNotChangeThePermissionsMode"));
          void refreshWorkspaceStatus(
            () => activeChatIdRef.current === chatIdForMode && permissionsModeWriteSeqRef.current === writeSeq,
          ).catch(() => undefined);
        } finally {
          permissionsModeWritePendingCountRef.current -= 1;
          if (permissionsModeWritePendingCountRef.current <= 0) {
            permissionsModeWritePendingCountRef.current = 0;
            permissionsModeWritePendingChatRef.current = null;
          }
        }
      });
      await write;
    },
    [localizeUi, refreshWorkspaceStatus],
  );

  const persistLatestConnectionSelection = useCallback(() => {
    if (connectionPersistInFlightRef.current) return;
    connectionPersistInFlightRef.current = true;

    void (async () => {
      try {
        while (pendingConnectionPersistRef.current) {
          const id = pendingConnectionPersistRef.current;
          pendingConnectionPersistRef.current = null;
          try {
            await ensureProfessorMariChat(id);
          } catch (error) {
            if (!pendingConnectionPersistRef.current && latestConnectionSelectionRef.current === id) {
              console.error("[Professor Mari] Failed to save selected connection", error);
              toast.error(localizeUi("ui.chat.homeprofessormarichat.professorMariCouldNotRememberThatConnection"), {
                description: describeProfessorMariError(error),
                duration: 12_000,
              });
            }
          }
        }
      } finally {
        connectionPersistInFlightRef.current = false;
      }
    })();
  }, [ensureProfessorMariChat, localizeUi]);

  // A change under Jobs reaches her open chat too: a pick there, or back to the job's default.
  const jobConnectionId = featureModels?.mariConnectionId ?? null;
  const jobConnectionSeenRef = useRef(jobConnectionId);
  useEffect(() => {
    if (jobConnectionSeenRef.current === jobConnectionId) return;
    jobConnectionSeenRef.current = jobConnectionId;
    if (!hasLoadedRef.current) return;
    setSelectedConnectionId(jobConnectionId);
    latestConnectionSelectionRef.current = jobConnectionId;
  }, [jobConnectionId]);

  const followJobDefault = () => {
    setSelectedConnectionId(null);
    latestConnectionSelectionRef.current = null;
  };

  const handleConnectionChange = (id: string) => {
    setSelectedConnectionId(id);
    latestConnectionSelectionRef.current = id;
    pendingConnectionPersistRef.current = id;
    persistLatestConnectionSelection();
  };

  const closeChatWindow = useCallback(() => {
    setConnectionMenuOpen(false);
    setPermissionsMenuOpen(false);
    setWorkspaceDestination("chat");
    setMobileFocusMode(false);
    setChatWindowOpen(false);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }, [setChatWindowOpen]);

  useDialogFocusScope(chatWindowOpen && mobileFocusMode && !embeddedTab, mobileDialogRef, floatingTextareaRef);

  const openChatWindow = useCallback(() => {
    setWorkspaceDestination("chat");
    setConnectionMenuOpen(false);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (matchesMediaQuery(NARROW_PHONE_QUERY)) {
      setMobileFocusMode(true);
      return;
    }
    setChatWindowOpen(true);
  }, [setChatWindowOpen]);

  const toggleSkillsMenu = useCallback(() => {
    const next = !skillsMenuOpen;
    if (next) {
      setConnectionMenuOpen(false);
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    }
    setWorkspaceDestination(next ? "skills" : "chat");
  }, [skillsMenuOpen]);

  const toggleMemoriesMenu = useCallback(() => {
    const next = !memoriesMenuOpen;
    if (next) {
      setConnectionMenuOpen(false);
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    }
    setWorkspaceDestination(next ? "memories" : "chat");
  }, [memoriesMenuOpen]);

  const toggleChatHistory = useCallback(() => {
    if (!chatHistoryOpen && isBusy) {
      toast.info(localizeUi("ui.chat.homeprofessormarichat.waitForProfessorMariToFinishBeforeSwitchingChats"));
      return;
    }
    const next = !chatHistoryOpen;
    if (next) {
      setConnectionMenuOpen(false);
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    }
    setWorkspaceDestination(next ? "chats" : "chat");
  }, [chatHistoryOpen, isBusy, localizeUi]);

  useEffect(() => {
    window.addEventListener("marinara:home-professor-mari-close", closeChatWindow);
    return () => window.removeEventListener("marinara:home-professor-mari-close", closeChatWindow);
  }, [closeChatWindow]);

  // The omnibar can hand us a past conversation to open. The effect lives after
  // handleSelectProfessorChat so it can call it directly.
  const requestedChatIdRef = useRef<string | null>(null);

  // "+" always starts fresh, about the screen she was opened from.
  const handleRestart = useCallback(async () => {
    const chat = await startMariThread(arrivalThreadRef.current ?? null);
    await api.post("/professor-mari/workspace/reset", { clearHistory: true });
    setArrivalChoiceChatId(null);
    setAppendedArrival(null);
    setMessages([]);
    setLoadedMessagesChatId(chat.id);
    setDraft("");
    setAttachments([]);
    clearMariChips();
    setWorkspaceActive(false);
    useChatStore.getState().clearStreamBuffer(chat.id);
    useChatStore.getState().clearThinkingBuffer(chat.id);
    useChatStore.getState().setAbortController(chat.id, null);
    useChatStore.getState().setMariPhase(chat.id, "idle");
    setWorkspaceTimeline([]);
    setWorkspaceRunClock(null);
    if (chatHistoryOpen) await loadChatHistory();
    await qc.invalidateQueries({ queryKey: chatKeys.messages(chat.id) });
    toast.success(localizeUi("ui.chat.homeprofessormarichat.professorMariSPreviousChatWasSaved"));
  }, [chatHistoryOpen, clearMariChips, loadChatHistory, qc, setAttachments, setDraft, startMariThread, localizeUi]);

  // A question card replaces chips: tapping one would send past the question.
  const chipRowChips = pendingQuestions.length > 0 ? NO_CHIPS : visibleSuggestionChips;
  // #5820: the Accept action for held edits is NOT a suggestion. Captioning
  // the row "Suggestions only" told users the one control that applies Mari's
  // pending changes was optional flavour text, so they concluded she had
  // silently done nothing - the visible half of the defer-and-approve
  // mechanism read as a failure of it.
  const chipRowAwaitsApproval = chipRowChips.some(isMariHeldChangeApprovalChip);
  // A held change is a "Needs you" card under her answer that says what Accept does and
  // carries Accept / Don't apply itself, so its chip row, hint line and status words go.
  const heldChangeCard = chipRowAwaitsApproval;
  const suggestionQuestion =
    chipRowChips.length > 0
      ? messages.length === 0
        ? localizeUi("ui.chat.homeprofessormarichat.suggestions.start")
        : latestActionResults.length > 0
          ? localizeUi("ui.chat.homeprofessormarichat.suggestions.afterChange")
          : localizeUi("ui.chat.homeprofessormarichat.suggestions.next")
      : null;
  const suggestionsSuppressed = !["empty", "history", "completed"].includes(mariPresentationState);
  const showSuggestionPrompt =
    !heldChangeCard && !suggestionsSuppressed && Boolean(suggestionQuestion) && chipRowChips.length > 0;
  // Plain next steps are cards under the turn; a held change keeps its answer chips by the composer.
  const showNextStepCards = showSuggestionPrompt && messages.length > 0 && !chipRowAwaitsApproval;

  const runRestart = useCallback(async () => {
    if (isBusy) return;
    setSending(true);
    try {
      await handleRestart();
    } catch (error) {
      console.error("[Professor Mari] Failed to restart", error);
      toast.error(localizeUi("ui.chat.homeprofessormarichat.professorMariCouldNotRestartHerNotes"));
    } finally {
      setSending(false);
    }
  }, [handleRestart, isBusy, localizeUi]);

  // Keep and restore live in a shared hook so the omnibar's approval rows do the
  // same thing, with the same toasts, as this pane.
  const {
    keepApproval: keepWorkspaceChange,
    restoreApproval: restoreWorkspaceChange,
    pendingId: sharedApprovalPendingId,
  } = useMariApprovals({ onRefresh: refreshApprovalSurfaces });
  // Single-row reject still runs from this component, so the busy state is the
  // union of both in-flight ids.
  const approvalBusyId = sharedApprovalPendingId ?? workspaceReviewActionId;

  // #4931: reject a single reviewed row (revert just that lorebook entry). Mirrors
  // restoreWorkspaceChange but posts the row's diffPreview index + identity tuple; the server reverts
  // only that row and either shrinks the pending card or resolves it.
  const rejectWorkspaceRows = useCallback(
    async (id: string, rows: Array<{ index: number; table: string; id: string; action: string }>): Promise<boolean> => {
      if (approvalBusyId) return false;
      setWorkspaceReviewActionId(id);
      try {
        const result = await api.post<{
          ok?: boolean;
          outcome?: string;
          error?: string | null;
          rejected?: number;
          remaining?: number;
          completed?: boolean;
        }>(`/professor-mari/workspace/approvals/${id}/reject-rows`, { rows });
        await refreshWorkspaceStatus().catch(() => undefined);
        // A rejected entry is deleted, so refresh any panel that mirrors app data.
        await loadMemories().catch(() => undefined);
        if (result.ok) {
          await invalidateWorkspaceData();
          toast.success(localizeUi("ui.chat.homeprofessormarichat.revertedTheSelectedEntry"));
          return true;
        }
        if (result.outcome === "state_changed") {
          toast.error(
            localizeUi("ui.chat.homeprofessormarichat.theWorkspaceChangedAfterProfessorMariStagedThisProposal"),
            { description: result.error ?? undefined, duration: 12_000 },
          );
        } else {
          toast.error(localizeUi("ui.chat.homeprofessormarichat.professorMariCouldNotRejectThatEntry"), {
            description: result.error ?? undefined,
            duration: 12_000,
          });
        }
        return false;
      } catch (error) {
        console.error("[Professor Mari] Failed to reject workspace rows", error);
        toast.error(localizeUi("ui.chat.homeprofessormarichat.professorMariCouldNotRejectThatEntry"), {
          description: describeProfessorMariError(error),
          duration: 12_000,
        });
        return false;
      } finally {
        setWorkspaceReviewActionId((current) => (current === id ? null : current));
      }
    },
    [approvalBusyId, invalidateWorkspaceData, loadMemories, refreshWorkspaceStatus, localizeUi],
  );

  // #4931: fetch the synthetic Peek-Prompt render of one reviewed character/preset row. Read-only,
  // so it needs no review-action lock and can run while other reviews are in flight.
  const renderWorkspacePrompt = useCallback(
    async (id: string, row: { index: number; table: string; id: string; action: string }) => {
      try {
        const result = await api.post<{
          ok?: boolean;
          before?: MariPromptRenderSide;
          after?: MariPromptRenderSide;
        }>(`/professor-mari/workspace/approvals/${id}/render-prompt`, row);
        if (!result.ok) return null;
        return { before: result.before ?? null, after: result.after ?? null };
      } catch (error) {
        console.error("[Professor Mari] Failed to render workspace prompt", error);
        return null;
      }
    },
    [],
  );

  // Stop hands back what was still queued, ahead of anything typed since. A ref, because the references hook
  // comes later in this component.
  const restoreQueuedLinksRef = useRef<(references: readonly MariComposerReference[]) => void>(() => undefined);
  const stopWorkspace = useCallback(async () => {
    if (stopRequestRef.current) return;
    setStopping(true);
    setCancelledChatId(chatId);
    const stopRequest = api.post<{ returned?: MariPendingMessage[] }>(
      "/professor-mari/workspace/abort",
      chatId ? { chatId } : {},
      { signal: requestTimeoutSignal(10_000) },
    );
    stopRequestRef.current = stopRequest;
    workspaceAbortRef.current?.abort();
    clearMariChips();
    try {
      const { returned = [] } = await stopRequest;
      if (returned.length > 0) {
        setDraft((current) =>
          [...returned.map((message) => message.text), current].filter((part) => part.trim()).join("\n\n"),
        );
        setAttachments((current) => [
          ...returned.flatMap((message) => (message.attachments ?? []) as ProfessorMariAttachment[]),
          ...current,
        ]);
        restoreQueuedLinksRef.current(returned.flatMap((message) => message.references ?? []));
      }
      if (chatId) showPendingMessages(chatId, []);
    } catch (error) {
      setCancelledChatId(null);
      console.error("[Professor Mari] Failed to stop workspace task", error);
      toast.error(localizeUi("ui.chat.homeprofessormarichat.professorMariCouldNotStopTheWorkspaceTask"), {
        description: describeProfessorMariError(error),
        duration: 12_000,
      });
    } finally {
      stopRequestRef.current = null;
      setStopping(false);
    }
  }, [chatId, clearMariChips, localizeUi, setAttachments, setDraft, showPendingMessages]);

  const {
    handleNewSkill,
    handleSkillUploadClick,
    handleSaveSkill,
    handleToggleSkill,
    handleDeleteSkill,
    handleNewMemory,
    handleMemoryUploadClick,
    handleSaveMemory,
    handleToggleMemoryEnabled,
    handleToggleMemoryPersistent,
    handleDeleteMemory,
  } = useMariSkillMemoryActions({
    loadMemories,
    loadSkills,
    memories,
    memoryDraft,
    refreshWorkspaceStatus,
    selectedMemory,
    selectedSkill,
    setMemoriesSaving,
    setSelectedMemoryId,
    setSelectedSkillId,
    setSkillsSaving,
    setWorkspaceDestination,
    skillDraft,
    skills,
  });

  const {
    handleSelectProfessorChat,
    handleRenameProfessorChat,
    handleTitleCommand,
    handleDeleteProfessorChat,
    toggleProfessorChatSelection,
    handleBulkDeleteProfessorChats,
  } = useMariChatHistoryActions({
    chatHistory,
    chatId,
    effectiveConnectionId,
    ensureProfessorMariChat,
    isBusy,
    loadChatHistory,
    loadMessages,
    openChatId,
    openRequest: pendingReviewRequest,
    renameDraft,
    requestedChatIdRef,
    selectedChatHistoryIds,
    setActiveChatId,
    setChatHistorySelectionMode,
    setDraft,
    setRenameDraft,
    setRenamingChatId,
    setSelectedChatHistoryIds,
    setWorkspaceDestination,
    setWorkspaceRunClock,
    setWorkspaceTimeline,
  });
  const handleAttachmentUpload = useCallback(
    async (files: FileList | readonly File[] | null) => {
      const acceptedFiles = Array.from(files ?? []).filter((file) => {
        if (file.size > PROFESSOR_MARI_ATTACHMENT_MAX_BYTES) {
          toast.error(localizeUi("ui.chat.homeprofessormarichat.value1IsTooLargeMax20Mb", { value1: file.name }));
          return false;
        }
        if (!isSupportedProfessorMariAttachment(file)) {
          toast.error(
            localizeUi("ui.chat.homeprofessormarichat.value1IsNotSupportedHereAttachImagesPdfsOr", {
              value1: file.name || localizeUi("ui.chat.chatinput.thatFile"),
            }),
          );
          return false;
        }
        return true;
      });
      if (acceptedFiles.length === 0) return;

      const finishRead = startAttachmentRead();
      const prepared: ProfessorMariAttachment[] = [];
      try {
        for (const file of acceptedFiles) {
          const displayName = file.name || "attached-file";
          if (file.type.startsWith("image/")) {
            prepared.push(await prepareImageAttachment(file, displayName));
            continue;
          }
          prepared.push({
            type: inferProfessorMariAttachmentType(file),
            data: await readBlobAsDataUrl(file),
            name: displayName,
          });
        }
      } catch (error) {
        console.error("[Professor Mari] Failed to prepare attachment", error);
        toast.error(localizeUi("ui.chat.homeprofessormarichat.professorMariCouldNotAttachThatFile"), {
          description:
            error instanceof Error ? error.message : localizeUi("ui.chat.homeprofessormarichat.theFileCouldNotBeRead"),
          duration: PROFESSOR_MARI_ERROR_TOAST_DURATION_MS,
        });
      } finally {
        if (prepared.length > 0) {
          setAttachments((current) => [...current, ...prepared]);
        }
        const resizedCount = prepared.filter((attachment) => attachment.resized).length;
        if (resizedCount > 0) {
          toast.info(localizeUi("ui.chat.homeprofessormarichat.imagesResizedForVision", { count: resizedCount }));
        }
        // Two quick pastes read at once, and a read can outlast her window: Send stays off until the last one is done.
        finishRead();
      }
    },
    [localizeUi, setAttachments, startAttachmentRead],
  );
  const openAttachmentPicker = () =>
    pickFiles({
      accept: PROFESSOR_MARI_ATTACHMENT_ACCEPT,
      multiple: true,
      onSelect: (files) => void handleAttachmentUpload(files),
    });

  // Every way a run can fail (an HTTP error from the provider, a timeout, no answer, a dropped
  // stream, a failed regenerate or edited resend) ends here, so each one turns her red with the same
  // card, Retry and "Retry with another model". Your own Stop is not a failure.
  const { failRun, sendWorkspaceMessage, refreshAfterWorkspaceRun } = useMariWorkspaceRun({
    activeChatIdRef,
    chatId,
    effectiveConnectionId,
    handoffContext,
    invalidateActionResult,
    invalidateWorkspaceData,
    loadMessages,
    pendingWorkspaceTextRef,
    refreshWorkspaceStatus,
    setCancelledChatId,
    setMariChips,
    setRecovery,
    setWorkspaceActive,
    setWorkspaceRunClock,
    setWorkspaceTimeline,
    workspaceAbortRef,
    workspaceRunIdRef,
    workspaceTextThrottle,
  });
  const {
    handleDeleteMessage,
    handleEditMessage,
    handleRegenerateMessage,
    handleEditAndResend,
    handleRemoveAttachment,
  } = useMariMessageActions({
    activeChatIdRef,
    setRecovery,
    attachmentRemovalInFlightRef,
    chatId,
    effectiveConnectionId,
    failRun,
    isBusy,
    loadMessages,
    messageLoadAbortRef,
    messageMutationBusyRef,
    messagesRef,
    refreshAfterWorkspaceRun,
    regenerationInFlightRef,
    sendWorkspaceMessage,
    setConnectionMenuOpen,
    setMessages,
    setSending,
    setWorkspaceTimeline,
    workspaceRunIdRef,
  });
  // #9387: the server already swapped the picture in her saved reply; show it here without reloading the thread,
  // which would drop a turn that is still streaming.
  // A reply with steps renders its words from the work timeline in its extra, so swap there too, as the server did.
  const handleImageReplaced = useCallback((replaced: MariReplacedMessage) => {
    // A load that started before the swap would bring the old picture back.
    messageLoadAbortRef.current?.abort();
    // The server's swap result as it stored it: the content, and the extra keys it rewrote (merged, as it merges them).
    setMessages((current) =>
      current.map((item) =>
        item.id === replaced.id
          ? {
              ...item,
              content: replaced.content,
              extra: { ...toMessageExtra(item), ...replaced.extra } as Message["extra"],
            }
          : item,
      ),
    );
    const latest = messagesRef.current.at(-1);
    if (latest?.id === replaced.id) {
      const updatedLatest: Message = {
        ...latest,
        content: replaced.content,
        extra: { ...toMessageExtra(latest), ...replaced.extra } as Message["extra"],
      };
      const trace = getMessageWorkspaceTrace(updatedLatest);
      if (trace) setWorkspaceTimeline(timelineItemsFromTrace(trace, updatedLatest));
    }
  }, []);
  // The connection her first load will select, for a send that beats it. Read from the server, not from this
  // component: her window can close before it has the answer.
  const findSavedConnectionId = async () => {
    // When Settings cannot be read, her first load still takes the connection saved in her chat.
    const settings = await qc.ensureQueryData(featureModelsQuery()).catch(() => null);
    const id =
      settings?.mariConnectionId ?? (await (firstChatRef.current ?? ensureProfessorMariChat(null))).connectionId;
    if (!id) return null;
    if (id === LOCAL_SIDECAR_CONNECTION_ID) {
      // Usable only once downloaded, as in `connectionOptions`. Asked again: the store may have no answer yet.
      await fetchSidecarStatus();
      return useSidecarStore.getState().modelDownloaded ? id : null;
    }
    const connections = (await qc.ensureQueryData(connectionListQuery)) as APIConnection[];
    return filterLanguageGenerationConnections(connections).some((connection) => connection.id === id) ? id : null;
  };
  /** The same, for a question that waits for it: a server that never answers counts as a failure (#12043). */
  const readSavedConnectionId = async () => {
    const settled = new AbortController();
    const signal = requestTimeoutSignal(15_000, settled.signal);
    const noAnswer = new Promise<never>((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
    return Promise.race([findSavedConnectionId(), noAnswer]).finally(() => settled.abort());
  };
  /**
   * The thread a send goes to while an arrival still has to choose hers (#12043): the one the arrival picks, or
   * `ownThreadId` for what belongs to the thread it was shown in.
   */
  const openThreadForSend = async (connectionId: string, ownThreadId: string | null) => {
    await arrivalTargetRef.current;
    const chat = await ensureProfessorMariChat(connectionId);
    const targetId = ownThreadId ?? (await routeArrivalThread(chat.id, connectionId));
    if (targetId === chat.id) return chat;
    // The server can have another one open: the arrival moved on from `ownThreadId`, or its move only looked failed.
    if (activeChatIdRef.current !== targetId)
      await api.post(`/chats/internal/professor-mari/chats/${targetId}/activate`);
    const target = await ensureProfessorMariChat(connectionId);
    setWorkspaceTimeline([]);
    await loadMessages(target.id, { restoreFocus: false }).catch(() => undefined);
    return target;
  };
  const handleSubmit = async (
    overrideText?: string,
    overrideRecovery?: Pick<
      ProfessorMariRecovery,
      | "acceptedMessageId"
      | "attachments"
      | "context"
      | "localMessageId"
      | "references"
      | "pendingMessageId"
      | "replacement"
      | "savedUserMessageId"
    > & {
      /** A retry: reuse your message when the server already saved it, instead of sending it twice. */
      reuseSavedMessage?: boolean;
    },
    overrideContext?: ProfessorMariAskContext | null,
    /** Ctrl+Enter or the send menu: wait until she finishes instead of going in at her next step. */
    queueLater = false,
    retryPreset?: string,
  ) => {
    if (stopRequestRef.current) return;
    const choosingThread = arrivalThread !== null && routedArrivalRequest < arrivalAppendRequest;
    const submittedPreset = retryPreset ?? shownMariAppearancePack(useUIStore.getState()).id;
    const text = (overrideText ?? draft).trim();
    const submittedAttachments = overrideRecovery?.attachments ?? attachments;
    // A chip or retry sends its own text; the composer's links belong to the composer's draft.
    const submittedReferences = overrideRecovery
      ? (overrideRecovery.references ?? [])
      : overrideText !== undefined
        ? []
        : composerReferences.references;
    const baseContext = overrideRecovery
      ? overrideRecovery.context
      : overrideContext !== undefined
        ? overrideContext
        : // The field may have been typed in since she took it: send its text as it is now.
          handoffContext?.fieldId &&
            editorResource &&
            useUIStore.getState().mariCompanionRoot &&
            handoffContext.resource?.kind === editorResource.kind &&
            handoffContext.resource.id === editorResource.id
          ? withCapturedEditorField(handoffContext, editorResource, {
              id: handoffContext.fieldId,
              label: handoffContext.field ?? handoffContext.fieldId,
            })
          : handoffContext;
    // Any Accept (field, card, chip) leaves out the fields declined with Not this one.
    const declinedFields =
      text === MARI_AUTHORIZATION_ACCEPT_CHIP.prompt
        ? declinedForHeldChange(useUIStore.getState().mariFieldReview, useUIStore.getState().mariFieldDeclined)
        : [];
    const submittedContext =
      declinedFields.length > 0
        ? { source: "home" as const, capability: "edit" as const, ...baseContext, declinedFields }
        : baseContext;
    // Accept answers the card on screen, so the server is told whose it is (#11453). Read before any wait below.
    const acceptedMessageId = acceptedMariCard(
      text,
      overrideRecovery ?? (overrideText === undefined ? recovery : null),
      !overrideRecovery && pendingDeferredMutations ? lastLoadedMessage?.id : undefined,
    );
    const messageText = text || (submittedAttachments.length > 0 ? "Please inspect the attached file." : "");
    if (!messageText || regenerationInFlightRef.current || isReadingAttachments) return;
    // A send that never went out comes back ahead of anything typed since, instead of being lost.
    const returnToComposer = () => {
      setDraft((current) => [text, current].filter((part) => part.trim()).join("\n\n"));
      setAttachments((current) => [...submittedAttachments, ...current]);
      composerReferences.restoreReferences(submittedReferences);
    };
    if (isBusy || workspaceTimelineActive) {
      // Only the composer's own send queues. A chip or retry waits, and a command means now, so it keeps its draft.
      if (overrideText !== undefined || overrideRecovery || overrideContext !== undefined || !chatId) return;
      if (/^\/(restart|title)(\s|$)/iu.test(messageText)) return;
      // The send before this one still waits for its thread, so there is no queue to join yet: this one stays yours.
      if (sending && choosingThread && !workspaceTimelineActive) return;
      // Cleared first, like a normal send, so what you type next is never swept away with this one.
      setDraft("");
      setAttachments([]);
      setHandoffContext(persistentResourceContext(submittedContext));
      // Taken before the wait: a late answer belongs to the send this was queued during, not whichever started since.
      const sendIds = queuedSinceSendRef.current;
      try {
        const { addedId, pending } = await api.post<{ addedId: string; pending: MariPendingMessageSummary[] }>(
          "/professor-mari/workspace/pending",
          {
            chatId,
            message: messageText,
            mariPresetId: submittedPreset,
            attachments: submittedAttachments,
            references: submittedReferences.length > 0 ? submittedReferences : undefined,
            context: submittedContext ?? undefined,
            steer: queueLater ? undefined : true,
          },
        );
        sendIds.push(addedId);
        // The server decides whether it can go now: only it knows what the run started with.
        if (!queueLater && pending.some((message) => message.id === addedId && !message.steer))
          toast(t("mari.queue.textOnly"));
        showPendingMessages(chatId, pending);
      } catch (error) {
        returnToComposer();
        setHandoffContext(submittedContext);
        toast.error(t("mari.queue.failed"), { description: describeProfessorMariError(error) });
      }
      return;
    }

    if (messageText === "/restart") {
      await runRestart();
      return;
    }

    if (await handleTitleCommand(messageText)) return;

    // Opens at once only when her conversation has said that none is saved. Until then, or while the saved one is
    // not on the list, none here can also mean not loaded yet (#11683, #12058): the server decides below.
    const savedConnectionId = selectedConnectionId ?? featureModels?.mariConnectionId ?? null;
    if (!effectiveConnectionId && !savedConnectionId && savedConnectionRead) {
      setConnectionMenuOpen(true);
      return;
    }

    // Her writes skip review in these modes: save the open editor's unsaved text before she starts.
    // A failed save keeps the message in the composer and says why (some editor paths fail without a toast).
    // ponytail: queued sends (sent while she is busy) skip this pre-save; run it when the queue drains if needed.
    setSending(true);
    // Cleared before the save wait: a second Enter during it would send this text again.
    const clearedDraft = overrideText === undefined;
    const clearedAttachments = clearedDraft && !overrideRecovery;
    if (clearedDraft) setDraft("");
    if (clearedAttachments) setAttachments([]);
    const connectionId =
      effectiveConnectionId ??
      (await readSavedConnectionId().catch((error: unknown) => {
        // The next send asks again instead of waiting for a request that never got an answer.
        firstChatRef.current = null;
        reportLoadFailure(error);
        return undefined;
      }));
    if (!connectionId) {
      if (clearedDraft) returnToComposer();
      // Null: she has no model. Undefined: the server did not say, so your question only goes back to its field.
      if (connectionId === null) setConnectionMenuOpen(true);
      return setSending(false);
    }
    const presave = appliesWithoutReview(permissionsMode) ? await useUIStore.getState().mariEditorSave?.() : undefined;
    if (presave === "failed") {
      if (clearedDraft) setDraft((current) => [text, current].filter((part) => part.trim()).join("\n\n"));
      if (clearedAttachments) setAttachments((current) => [...submittedAttachments, ...current]);
      if (clearedDraft) composerReferences.restoreReferences(submittedReferences);
      toast.error(t("mari.presave.failed"));
      void refreshWorkspaceStatus().catch(() => undefined);
      return setSending(false);
    }
    const presavedAfter = presave === "saved" ? (lastLoadedMessage?.id ?? "") : null;
    presavedAfterRef.current = null;
    // A new message or a retry answers the failure at once: no red while she starts again.
    setRecovery(null);
    // The appended arrival is local UI only — it never lingers once the user is really sending.
    setAppendedArrival(null);
    // In a brand-new thread the arrival shows as the empty-state block, so the append effect never
    // ran yet and the request stayed unhandled. Mark it handled here too, or the effect appends it again
    // under her answer once the thread has a message.
    handledArrivalAppendRequestRef.current = arrivalAppendRequestRef.current;
    let runChatId: string | null = null;
    // Your newest question the server holds now: a different one after the failure means it saved this one
    // (an id, not a count, because the thread loads only its newest page).
    let lastSavedUserId: string | undefined;
    // A queued message's files live on the server, so a failure on one has its own way back (see the catch).
    let queuedMessageId = overrideRecovery?.pendingMessageId;
    let runningReplacement = overrideRecovery?.replacement;
    let savedUserMessageId = overrideRecovery?.savedUserMessageId;
    let runningText = messageText;
    let runningContext = submittedContext;
    let runningAttachments = submittedAttachments;
    let runningReferences = submittedReferences;
    const requestId = generateClientId();
    let runningRequestId = requestId;
    // Counted from now: a message you queue while this send starts up still goes when she finishes. The server holds
    // the rest, including one this tab never saw, so it needs no copy of the list here.
    queuedSinceSendRef.current = [];
    // Cleared before the first wait: the box stays open during a send, so a second Enter here would queue this text
    // again, and clearing it later would wipe what you typed since. A retry or a chip sends its own text.
    try {
      // What you type goes where her window goes; a card, an answer or a Retry stays in the thread it was shown in.
      const staysInThread = overrideText !== undefined || retryPreset !== undefined;
      const chat = choosingThread
        ? await openThreadForSend(connectionId, staysInThread ? chatId : null)
        : await ensureProfessorMariChat(connectionId);
      runChatId = chat.id;
      if (presavedAfter !== null) presavedAfterRef.current = { chatId: chat.id, after: presavedAfter };
      // After a move, the rows on screen can still be the thread's she was in before.
      const ownRows = messagesRef.current.filter((message) => message.chatId === chat.id);
      lastSavedUserId = ownRows.findLast(isSavedUserMessage)?.id;
      // The thread was still loading when you sent: ask the server, or a failed send cannot tell it was never saved.
      if (lastSavedUserId === undefined && loadedMessagesChatId !== chat.id) {
        lastSavedUserId = (await fetchMariThreadMessages(chat.id).catch(() => [] as Message[])).findLast(
          isSavedUserMessage,
        )?.id;
      }
      setMariChips(chat.id, []);
      setResolvedPrompts([]);
      if (!overrideRecovery && overrideText !== undefined) setAttachments([]);
      setHandoffContext(persistentResourceContext(submittedContext));
      let existingUserMessageId = overrideRecovery?.replacement?.userMessageId ?? savedUserMessageId;
      if (!existingUserMessageId && overrideRecovery?.reuseSavedMessage && !queuedMessageId) {
        const loaded = await loadMessages(chat.id, { restoreFocus: false }).catch(() => undefined);
        existingUserMessageId = findSavedUserMessage(loaded, messageText)?.id;
      }
      if (existingUserMessageId) {
        setTurnStartMessageId(existingUserMessageId);
      } else {
        const localMessage = createLocalUserMessage(
          chat.id,
          messageText,
          submittedAttachments,
          submittedContext,
          submittedReferences,
        );
        unsavedQuestionRef.current = { message: localMessage, after: lastSavedUserId };
        setMessages((current) => [
          ...current.filter((message) => message.id !== overrideRecovery?.localMessageId),
          localMessage,
        ]);
        // Place the question at the top once, in the same commit the message lands in.
        setTurnStartMessageId(localMessage.id);
      }
      if (ownRows.length === 0 && (chat.name ?? "") === PROFESSOR_MARI_DEFAULT_CHAT_NAME) {
        const autoTitle = buildProfessorMariAutoTitle(messageText);
        if (autoTitle) {
          // Best effort: a failed rename must never block the message.
          void api
            .patch(`/chats/internal/professor-mari/chats/${chat.id}`, { name: autoTitle })
            .then(() => loadChatHistory())
            .catch((error) => console.error("[Professor Mari] Failed to auto-title chat", error));
        }
      }
      trackAchievement.mutate("prof_mari_message_sent");
      const { received, runId, hiddenDuringStream } = await sendWorkspaceMessage(
        requestId,
        chat,
        messageText,
        submittedPreset,
        submittedAttachments,
        existingUserMessageId,
        submittedContext,
        submittedReferences,
        {
          connectionId,
          retrySavedMessage: overrideRecovery?.reuseSavedMessage,
          acceptedMessageId,
          replacement: overrideRecovery?.replacement,
          pendingMessageId: overrideRecovery?.pendingMessageId,
          queuedSinceSendIds: queuedSinceSendRef.current,
          // She finished and took the next one on the same reply: her answer comes in, your next message follows.
          onQueueNext: async (next) => {
            runningRequestId = next.id;
            runningReplacement = undefined;
            presavedAfterRef.current = null;
            savedUserMessageId = next.userMessageId;
            queuedMessageId = next.userMessageId ? undefined : next.id;
            runningText = next.text;
            runningContext = null;
            runningAttachments = [];
            runningReferences = [];
            unsavedQuestionRef.current = null;
            const known = new Set(messagesRef.current.map((message) => message.id));
            const loaded = await loadMessages(chat.id, { restoreFocus: false }).catch(() => undefined);
            const lastRow = loaded?.at(-1);
            if (lastRow && isSavedUserMessage(lastRow) && lastRow.content === next.text && !known.has(lastRow.id)) {
              setTurnStartMessageId(lastRow.id);
            } else {
              lastSavedUserId = loaded?.findLast(isSavedUserMessage)?.id ?? lastSavedUserId;
              const localMessage = createLocalUserMessage(chat.id, next.text, [], null, []);
              unsavedQuestionRef.current = { message: localMessage, after: lastSavedUserId };
              setMessages((current) => [...current, localMessage]);
              setTurnStartMessageId(localMessage.id);
            }
            pendingWriteSeqRef.current += 1;
            setWorkspaceStatus(
              (current) =>
                current && {
                  ...current,
                  pendingMessages: current.pendingMessages?.filter((message) => message.id !== next.id),
                },
            );
          },
          // Her reply so far and your message are saved rows now, so a failure from here on has nothing to give back.
          onCheckpoint: async ({ ids, userMessageId, text }) => {
            runningReplacement = undefined;
            savedUserMessageId = userMessageId;
            queuedMessageId = undefined;
            // The same run, so the same subject: a failure from here on must not lose it from the composer or Retry.
            runningContext = persistentResourceContext(runningContext);
            runningAttachments = [];
            runningReferences = [];
            unsavedQuestionRef.current = null;
            lastSavedUserId = userMessageId;
            const loaded = await loadMessages(chat.id, { restoreFocus: false }).catch(() => undefined);
            runningText = loaded?.find((message) => message.id === userMessageId)?.content ?? text ?? "";
            setTurnStartMessageId(userMessageId);
            pendingWriteSeqRef.current += 1;
            setWorkspaceStatus(
              (current) =>
                current && {
                  ...current,
                  pendingMessages: current.pendingMessages?.filter((message) => !ids.includes(message.id)),
                },
            );
          },
        },
      );
      // No answer at all is a failure like any other: the same red state and card, not a toast that leaves.
      if (!received && !hiddenDuringStream)
        throw new Error(localizeUi("ui.chat.homeprofessormarichat.professorMariDidNotReceiveAReplyFromThe"));
      void refreshAfterWorkspaceRun(chat.id, runId);
    } catch (error) {
      // Like Claude: your message stays where you sent it and one error card with Retry sits under the turn.
      // No toast over her header, and the text is not pushed back into the composer as a duplicate.
      if (isProfessorMariAbortError(error)) {
        await Promise.resolve(stopRequestRef.current).catch(() => undefined);
        if (runChatId && activeChatIdRef.current === runChatId) {
          await loadMessages(runChatId, { restoreFocus: false, timeoutMs: 10_000 }).catch(() => undefined);
        }
        return;
      }
      // From here the thread decides: a question the server never saved leaves the screen with the reload below.
      const localMessageId = unsavedQuestionRef.current?.message.id;
      unsavedQuestionRef.current = null;
      setHandoffContext(runningContext);
      await failRun(
        error,
        {
          text: runningText,
          attachments: runningAttachments,
          context: runningContext,
          references: [...runningReferences],
          mariPresetId: submittedPreset,
          replacement: runningReplacement,
          acceptedMessageId,
          savedUserMessageId,
          localMessageId,
          lostRequestId: runningRequestId,
        },
        runChatId ?? undefined,
      )?.then((loaded) => {
        if (queuedMessageId) {
          // Saved: the saved failure's own Retry brings its files. Not saved: the server put it back in the
          // queue, so Retry takes it from there and it never lands in the composer as a duplicate. A failed reload
          // proves neither, and counts as not saved: the server refuses a message that is gone.
          const saved = loaded !== undefined && loaded.findLast(isSavedUserMessage)?.id !== lastSavedUserId;
          const pendingMessageId = queuedMessageId;
          setRecoveryState((current) => (current && !saved ? { ...current, pendingMessageId } : null));
          return;
        }
        if (
          savedUserMessageId ||
          !localMessageId ||
          !loaded ||
          loaded.findLast(isSavedUserMessage)?.id !== lastSavedUserId
        )
          return;
        // The server refused before it saved your message (no admin secret, a 401/403, a dead connection),
        // so the reload took your bubble away. Give it back in the composer.
        returnToComposer();
        setRecoveryState((current) => current && { ...current, inComposer: true });
      });
      // The chat never opened, so nothing went out: the text you sent goes back, as above.
      if (!runChatId && overrideText === undefined) {
        returnToComposer();
        setRecoveryState((current) => current && { ...current, inComposer: true });
      }
    } finally {
      unsavedQuestionRef.current = null;
      setSending(false);
      void refreshWorkspaceStatus().catch(() => undefined);
    }
  };
  // #9340: stable, for the memoized transcript's cards; it runs the newest handleSubmit.
  const handleSubmitEvent = useStableCallback(handleSubmit);

  const pendingMessages = workspaceStatus?.pendingMessagesChatId === chatId ? workspaceStatus?.pendingMessages : null;
  const removePendingMessage = async (id: string) => {
    if (!chatId) return;
    try {
      const { pending } = await api.delete<{ pending: MariPendingMessageSummary[] }>(
        `/professor-mari/workspace/pending/${chatId}/${id}`,
      );
      showPendingMessages(chatId, pending);
    } catch (error) {
      toast.error(t("mari.queue.removeFailed"), { description: describeProfessorMariError(error) });
    }
  };
  const sendPendingNow = async (id: string) => {
    if (!chatId) return;
    try {
      const { pending } = await api.post<{ pending: MariPendingMessageSummary[] }>(
        `/professor-mari/workspace/pending/${chatId}/${id}/steer`,
        {},
      );
      showPendingMessages(chatId, pending);
    } catch (error) {
      toast.error(t("mari.queue.sendNowFailed"), { description: describeProfessorMariError(error) });
    }
  };
  const sendHeldMessage = (message: MariPendingMessageSummary) => {
    if (!chatId || isBusy || workspaceTimelineActive || regenerationInFlightRef.current || isReadingAttachments) return;
    if (!effectiveConnectionId) {
      setConnectionMenuOpen(true);
      return;
    }
    pendingWriteSeqRef.current += 1;
    setWorkspaceStatus(
      (current) =>
        current && {
          ...current,
          pendingMessages: current.pendingMessages?.filter((item) => item.id !== message.id),
        },
    );
    void handleSubmit(message.text, {
      attachments: [],
      context: message.context ?? null,
      references: message.references,
      pendingMessageId: message.id,
    });
  };

  // Each handoff is one request id, sent once. The effect also depends on `draft`,
  // so a flag that stayed true would re-fire on every keystroke and send whatever
  // the user had typed so far; a flag that was already true would deliver no change
  // at all on the next handoff, and that query would silently never send.
  const handledSubmitRequestRef = useRef(0);
  // #10545: what her box held when the request's text arrived. While the send waits, her box can change: a door that
  // only fills it (Ctrl+J with a question in the search field) or your own typing. Then the box is yours again and the
  // waiting send is dropped, so text nobody asked to send never goes out on its own.
  const pendingSubmitRef = useRef<{ request: number; text: string } | null>(null);
  // An effect event, so the effect runs when the request or draft changes, not on
  // every render because handleSubmit is a new function each time. The context comes
  // in as a parameter rather than read from `handoffContext` state: the effect that
  // seeds `handoffContext` from `initialAskContext` can run in the same commit as
  // this one, and a state update scheduled by that effect is not visible here yet.
  // #10545: it sends the door's text alone. Files in her composer (kept from before, or attached before you went back
  // to Search) stay for your own next message: nobody attached them to this one, and it goes before you could look.
  const submitHandoffDraft = useEffectEvent(
    (context: ProfessorMariAskContext | null) =>
      void handleSubmit(undefined, { attachments: [], context, references: composerReferences.references }, context),
  );
  useEffect(() => {
    if (!omnibarMode || !submitDraftRequest || handledSubmitRequestRef.current === submitDraftRequest) return;
    // Not marked handled yet: an empty, still-busy, or still-loading-connections
    // moment must retry, not drop it — connections load asynchronously, so
    // `effectiveConnectionId` can still be null here even once `draft` is set.
    // #10545: so must a file still reading in her composer (also one from before she closed), which holds every send.
    // Trimmed: the omnibar writes the handoff text trimmed a render later, which is the same text. Checked before the
    // empty wait below, so clearing her box ends the wait too.
    if (pendingSubmitRef.current?.request === submitDraftRequest && draft.trim() !== pendingSubmitRef.current.text) {
      handledSubmitRequestRef.current = submitDraftRequest;
      return;
    }
    if (!draft.trim()) return;
    if (pendingSubmitRef.current?.request !== submitDraftRequest)
      pendingSubmitRef.current = { request: submitDraftRequest, text: draft.trim() };
    if (isBusy || workspaceTimelineActive || connectionsLoading || isReadingAttachments) return;
    handledSubmitRequestRef.current = submitDraftRequest;
    submitHandoffDraft(initialAskContext);
    keepKeyboardInWindow();
  }, [
    connectionsLoading,
    draft,
    initialAskContext,
    isBusy,
    isReadingAttachments,
    keepKeyboardInWindow,
    omnibarMode,
    workspaceTimelineActive,
    submitDraftRequest,
  ]);

  // An action card runs the same deterministic navigation as the omnibar rows, with no Mari round-trip.
  const runSuggestionAction = (action: MariSuggestionAction) => {
    if (action.kind === "start-chat") {
      useUIStore.getState().openModal("start-character-chat", {
        characterId: action.characterId,
        characterName: characterPreviewById.get(action.characterId)?.name ?? "",
      });
      useUIStore.getState().setOmnibarOpen(false);
    } else if (action.kind === "peek-prompt") {
      executeStateNavigation({ kind: "chat", chatId: action.chatId });
      // ponytail: two frames for the chat view to take the new active chat before it hears the request;
      // a chat that mounts slower misses the peek and only opens. Add a pending-request store if that shows up.
      requestAnimationFrame(() => requestAnimationFrame(() => requestChatPeekPrompt(action.chatId)));
    } else {
      executeStateNavigation(action);
    }
    if (omnibarMode) closeChatWindow();
  };

  /**
   * A Mari card sends at once; `draft` (Shift, or a long press on touch) puts it in the composer
   * instead. `context` replaces the handoff for that one card (an arrival Fix card's error).
   */
  const handleSuggestionSelect = useStableCallback(
    (chip: MariSuggestionChip, draft = false, context?: ProfessorMariAskContext) => {
      if (chip.id === MARI_AUTHORIZATION_ACCEPT_CHIP.id || chip.id === MARI_AUTHORIZATION_DECLINE_CHIP.id) {
        void handleSubmit(chip.prompt);
        keepKeyboardInWindow();
        return;
      }
      if (chip.action) {
        runSuggestionAction(chip.action);
        return;
      }
      if (!draft) {
        void handleSubmit(chip.prompt, undefined, context);
        return;
      }
      if (context) setHandoffContext(context);
      setDraft((current) => (current.trim() ? `${current.trimEnd()} ${chip.prompt}` : chip.prompt));
      focusComposer();
    },
  );

  // Retry sends the failed turn's message again - from this session, or from the saved turn after a
  // reload - reusing your message when the server already saved it.
  const retryRun = useStableCallback(() => {
    const target =
      recovery?.savedUserMessageId && recovery.savedUserMessageId === lastUserMessage?.id
        ? { ...recovery, ...retryOf(lastUserMessage) }
        : (recovery ?? (savedRunError ? retryOf(lastUserMessage) : null));
    if (!target?.text) return;
    setHandoffContext(target.context);
    // Your message went back to the composer: send it from there, edits included.
    if (recovery?.inComposer && (draft.trim() || attachments.length > 0)) {
      void handleSubmit(undefined, undefined, target.context, false, recovery.mariPresetId);
      return;
    }
    const saved = savedRunError && failureRow && toMessageExtra(failureRow)?.mariFailedReplacement;
    const local = recovery?.replacement;
    // A partial reply adds its own ID to the stored confirmation. Never adopt a different tab's edit.
    const replacement =
      saved &&
      lastUserMessage &&
      (!recovery || (local?.userMessageId === lastUserMessage.id && local.editRevision === saved.editRevision))
        ? { ...saved, userMessageId: lastUserMessage.id }
        : local;
    void handleSubmit(
      target.text,
      { ...target, replacement, reuseSavedMessage: true },
      undefined,
      false,
      recovery?.mariPresetId,
    );
  });
  const retryRunEvent = useEffectEvent(retryRun);
  // "Retry with another model" opens the composer's own connection menu. The retry waits for the menu to close,
  // so choosing a connection leaves room to pick its model; it runs only if the connection or model changed.
  const [retryAfterPickFrom, setRetryAfterPickFrom] = useState<string | null>(null);
  const effectiveModelKey = effectiveConnection
    ? `${effectiveConnection.id}\u0000${effectiveConnection.model ?? ""}`
    : "";
  const retryWithAnotherModel = useStableCallback(() => {
    setRetryAfterPickFrom(effectiveModelKey);
    setPermissionsMenuOpen(false);
    setConnectionMenuOpen(true);
  });
  useEffect(() => {
    if (retryAfterPickFrom === null || connectionMenuOpen) return;
    setRetryAfterPickFrom(null);
    if (effectiveModelKey && effectiveModelKey !== retryAfterPickFrom) retryRunEvent();
  }, [connectionMenuOpen, effectiveModelKey, retryAfterPickFrom]);
  // Dismiss answers the failure without a retry: the card folds to its quiet line and the red goes.
  const dismissRunError = useStableCallback(async () => {
    // The steps from before the break would stay in front of the answer she still saves.
    if (recovery?.lostRequestId) setWorkspaceTimeline([]);
    setRecovery(null);
    const id = chatId;
    if (!id) return;
    try {
      const loaded = await loadMessages(id, { restoreFocus: false });
      const saved = loaded?.find((row) => row.id === failureRow?.id) ?? loaded?.at(-1);
      const error = saved ? getMessageRunError(saved) : null;
      if (saved && error) {
        await api.patch(`/chats/${id}/messages/${saved.id}/extra`, { mariRunError: { ...error, dismissed: true } });
        await loadMessages(id, { restoreFocus: false });
      }
      // The server keeps the failure for the top-bar line until a run or a reset clears it.
      // keepRun so Dismiss never aborts a run that may genuinely be in flight.
      if (workspaceStatus?.error) {
        await api.post("/professor-mari/workspace/reset", { keepRun: true });
        setWorkspaceStatus((current) => current && { ...current, error: null });
      }
    } catch (error) {
      console.error("[Professor Mari] Failed to dismiss the error", error);
    } finally {
      void qc.invalidateQueries({ queryKey: professorMariWorkspaceStatusKeys.all });
    }
  });

  const [requestedReviewId, setRequestedReviewId] = useState<string | null>(null);
  // The waiting change someone last opened themselves, until its card is reached. That card takes the focus; one that
  // arrived by itself leaves it in a field (#11482). No id: opened from Search before its card was listed here, so the
  // first to come is the one they asked for.
  const reviewOpenedRef = useRef<{ id: string | null; at: number } | null>(null);
  // Not once they type: a card that comes up after that would take the focus out of their text.
  useEffect(() => {
    const forget = () => {
      reviewOpenedRef.current = null;
    };
    document.addEventListener("input", forget, true);
    return () => document.removeEventListener("input", forget, true);
  }, []);
  // A specific target (the per-approval omnibar row) wins; otherwise fall back to the
  // first visible review, as every other door into this pane already did.
  const openPendingApprovals = useCallback(
    (reviewId?: string | null) => {
      // Without a review named, the newest one that waits on you (never the oldest open Undo, far up the chat).
      const id =
        reviewId ??
        newestReview(visiblePendingChangeReviews.filter(isMariReviewWaiting))?.id ??
        newestReview(visiblePendingChangeReviews)?.id ??
        null;
      setRequestedReviewId(id);
      reviewOpenedRef.current = { id, at: Date.now() };
      setWorkspaceDestination("chat");
      void refreshWorkspaceStatus();
    },
    [refreshWorkspaceStatus, visiblePendingChangeReviews],
  );

  // `@` links and `/` commands: the picker's picks, their marks in the draft, and what a send carries.
  // Declared here because the commands run handlers defined above.
  const availableCommands = useMemo<MariCommandId[]>(
    () => [
      "new",
      "history",
      "skills",
      "memories",
      "context",
      "attach",
      "model",
      "permissions",
      ...(visiblePendingChangeReviews.length > 0 ? (["approvals"] as const) : []),
    ],
    [visiblePendingChangeReviews.length],
  );
  const runComposerCommand = (id: MariCommandId) => {
    if (id === "new") void runRestart();
    else if (id === "history") toggleChatHistory();
    else if (id === "skills") toggleSkillsMenu();
    else if (id === "memories") toggleMemoriesMenu();
    else if (id === "context") void handleOpenContextViewer();
    else if (id === "attach") openAttachmentPicker();
    else if (id === "model") {
      setPermissionsMenuOpen(false);
      setConnectionMenuOpen(true);
    } else if (id === "permissions") {
      setConnectionMenuOpen(false);
      setPermissionsMenuOpen(true);
    } else setWorkspaceDestination("approvals");
  };
  // An `@` field pick: she takes that field (its text as it is now) and the editor shows it.
  const focusEditorField = (field: { id: string; label: string }) => {
    lastEditorFieldIdRef.current = field.id;
    setHandoffContext((current) => withCapturedEditorField(current, editorResource, field));
    if (editorResource && isMariEditorKind(editorResource.kind))
      useUIStore.getState().revealMariField(editorResource.id, field.id);
  };
  useEffect(() => {
    restoreQueuedLinksRef.current = (references) => composerReferences.restoreReferences(references);
  });
  const composerReferences = useMariComposerReferences({
    draft,
    setDraft,
    editorResource,
    companionDocked: useUIStore((state) => state.mariCompanionDocked),
    sources: {
      characters: completionCharacters.data,
      personas: completionPersonas.data,
      lorebooks: completionLorebooks.data,
      presets: completionPresets.data,
      skills,
      memories,
      chats: referenceChats.data,
      agents: referenceAgents.data,
      docs: referenceDocs.data,
    },
    onCommand: runComposerCommand,
    onField: focusEditorField,
    availableCommands,
  });

  const handledPendingReviewRequestRef = useRef(0);
  useEffect(() => {
    if (!chatWindowOpen || pendingReviewRequest <= handledPendingReviewRequestRef.current) return;
    handledPendingReviewRequestRef.current = pendingReviewRequest;
    openPendingApprovals(pendingReviewId);
  }, [chatWindowOpen, openPendingApprovals, pendingReviewId, pendingReviewRequest]);

  // "Turn on" for a memory switches only the memory. The applied review stays open, so Undo still works.
  const turnOnMemory = useStableCallback(async (memoryId: string) => {
    try {
      await api.put(`/professor-mari/workspace/instructions/${memoryId}`, { enabled: true });
      return true;
    } catch (error) {
      console.error("[Professor Mari] Failed to turn on memory", error);
      toast.error(localizeUi("ui.chat.homeprofessormarichat.professorMariCouldNotUpdateThatMemory"));
      return false;
    }
  });

  const answerApproval = useStableCallback(async (approval: MariWorkspacePendingApproval, keep: boolean) => {
    // The answered row stays where it was. It is listed before the call and shows as soon as the
    // review leaves the pending list (the same render), so the row never blinks out; a failure drops it.
    const entry = { chatId, approval, outcome: keep ? ("applied" as const) : ("discarded" as const) };
    setResolvedPrompts((current) => [...current, entry]);
    keepKeyboardInWindow();
    const result = await (keep ? keepWorkspaceChange(approval.id) : restoreWorkspaceChange(approval.id));
    const done = keep
      ? result?.outcome === "applied" || result?.history?.status === "kept"
      : result?.outcome === "discarded" || result?.history?.status === "restored";
    if (!done) setResolvedPrompts((current) => current.filter((item) => item !== entry));
  });
  // #9340: what the transcript renders from here down is memoized on what it reads, and its handlers are stable,
  // so a keystroke in the composer (the draft) does not re-render the transcript or any of its rows.
  // A review renders inside the turn that asked for it, not after the whole transcript, and
  // an answered install / file prompt folds to its line in the same place.
  const reviewsByTurn = useMemo(
    () =>
      assignReviewsToTurns(
        displayMessages,
        [
          ...visiblePendingChangeReviews.map((approval) => ({
            requestedAt: approval.requestedAt,
            approval,
            outcome: null,
          })),
          ...(sending || workspaceTimelineActive ? [] : resolvedPrompts)
            .filter(
              (prompt) =>
                prompt.chatId === chatId && !visiblePendingChangeReviews.some(({ id }) => id === prompt.approval.id),
            )
            .map(({ approval, outcome }) => ({ requestedAt: approval.requestedAt, approval, outcome })),
        ].sort((a, b) => Date.parse(a.requestedAt) - Date.parse(b.requestedAt)),
      ),
    [chatId, displayMessages, resolvedPrompts, sending, visiblePendingChangeReviews, workspaceTimelineActive],
  );
  // A brief highlight on a review the jump below reached (declared here: the review cards read it).
  const [highlightedReviewId, setHighlightedReviewId] = useState<string | null>(null);
  const renderTurnPrompt = useCallback(
    ({ approval, outcome }: MariTurnReviewEntry) =>
      outcome ? (
        <ResolvedPromptLine key={`resolved:${approval.id}`} approval={approval} outcome={outcome} />
      ) : (
        <WorkspaceApprovalCard
          key={approval.id}
          approval={approval}
          busy={approvalBusyId === approval.id}
          disabled={approvalBusyId !== null}
          highlighted={highlightedReviewId === approval.id}
          onKeep={() => void answerApproval(approval, true)}
          onTurnOn={turnOnMemory}
          onRestore={() => void answerApproval(approval, false)}
          onRejectRows={(id, rows) => rejectWorkspaceRows(id, rows)}
          onRenderPrompt={renderWorkspacePrompt}
        />
      ),
    [answerApproval, approvalBusyId, highlightedReviewId, rejectWorkspaceRows, renderWorkspacePrompt, turnOnMemory],
  );
  const lastAssistantId = displayMessages.findLast((message) => message.role === "assistant")?.id ?? null;
  // The user's own Save answered the held change (`settle`): the card stays, saying so, with no Accept.
  const heldSettled =
    lastLoadedMessage?.role === "assistant" &&
    lastLoadedMessageExtra?.mariDeferredMutations === false &&
    Boolean(lastLoadedMessageExtra?.mariHeldChanges?.length);
  const heldCardNode = useMemo(
    () =>
      heldChangeCard || heldSettled ? (
        <MariHeldChangeCard
          key="held-change"
          settled={!heldChangeCard}
          held={lastLoadedMessage?.role === "assistant" ? lastLoadedMessageExtra?.mariHeldChanges : null}
          nameOf={(id) => characterPreviewById.get(id)?.name ?? lorebookPreviewById.get(id)?.name}
          disabled={isBusy}
          onAccept={() => handleSuggestionSelect(MARI_AUTHORIZATION_ACCEPT_CHIP)}
          onDecline={() => handleSuggestionSelect(MARI_AUTHORIZATION_DECLINE_CHIP)}
        />
      ) : null,
    [
      characterPreviewById,
      handleSuggestionSelect,
      heldChangeCard,
      heldSettled,
      isBusy,
      lastLoadedMessage?.role,
      lastLoadedMessageExtra?.mariHeldChanges,
      lorebookPreviewById,
    ],
  );
  const todoListNode = useMemo(
    () =>
      shownTodos ? (
        <MariTodoList
          todos={shownTodos.todos}
          stale={shownTodos.stale}
          running={workspaceTimelineActive}
          awaitingApproval={mariAwaitingApproval(pendingChangeReviews, pendingDeferredMutations)}
        />
      ) : null,
    [pendingChangeReviews, pendingDeferredMutations, shownTodos, workspaceTimelineActive],
  );
  const questionCardNode = useMemo(
    () =>
      pendingQuestions.length > 0 ? (
        <MariQuestionCard
          key={`question:${lastLoadedMessage?.id}`}
          questions={pendingQuestions}
          disabled={isBusy || isReadingAttachments}
          // The composer's draft and files are a message of their own, so they stay in the composer.
          onSubmit={(answer) => void handleSubmitEvent(answer, { attachments: [], context: handoffContext })}
        />
      ) : null,
    [handleSubmitEvent, handoffContext, isBusy, isReadingAttachments, lastLoadedMessage?.id, pendingQuestions],
  );
  const answerAll = useStableCallback(
    async (entries: ReadonlyArray<{ approval: MariWorkspacePendingApproval }>, keep: boolean) => {
      for (const { approval } of entries) await answerApproval(approval, keep);
    },
  );

  // Her change to a character also shows in the editor's fields. The field's Keep and
  // Not this one send the same replies as her card; Undo answers the same reviews as her receipt.
  const fieldReviewActions = useRef<{
    keep: () => boolean;
    reject: () => boolean;
    undo: (ids: readonly string[]) => void;
    settle: (key: string) => Promise<boolean>;
  } | null>(null);
  // handleSubmit's own guards: when one holds, nothing is sent (it may open the connection menu).
  const canSend = () =>
    !isBusy &&
    !workspaceTimelineActive &&
    !regenerationInFlightRef.current &&
    !isReadingAttachments &&
    !!effectiveConnectionId;
  fieldReviewActions.current = {
    keep: () => {
      const sent = canSend();
      handleSuggestionSelect(MARI_AUTHORIZATION_ACCEPT_CHIP);
      return sent;
    },
    reject: () => {
      const sent = canSend();
      handleSuggestionSelect(MARI_AUTHORIZATION_DECLINE_CHIP);
      return sent;
    },
    undo: (ids) =>
      void answerAll(
        pendingChangeReviews.flatMap((approval) => (ids.includes(approval.id) ? [{ approval }] : [])),
        false,
      ),
    settle: async (key) => {
      const id = chatId;
      if (!id || lastLoadedMessage?.id !== key) return false;
      try {
        await api.patch(`/chats/${id}/messages/${key}/extra`, { mariDeferredMutations: false });
      } catch (error) {
        console.error("[Professor Mari] Failed to settle the held change", error);
        return false;
      }
      void loadMessages(id, { restoreFocus: false });
      return true;
    },
  };
  useEffect(() => {
    const publish = useUIStore.getState().setMariFieldReview;
    const message = lastLoadedMessage;
    if (isBusy) return publish({ mode: "busy" });
    if (!message || message.role !== "assistant") return publish(null);
    const actions = () => fieldReviewActions.current!;
    if (pendingDeferredMutations) {
      const fields = heldEditorFields(lastLoadedMessageExtra?.mariHeldCalls);
      const total =
        lastLoadedMessageExtra?.mariHeldChanges?.reduce((sum, change) => sum + (change.fields?.length ?? 0), 0) ||
        fields.length;
      if (fields.length > 0) {
        return publish({
          mode: "waiting",
          key: message.id,
          fields,
          total,
          others: (lastLoadedMessageExtra?.mariHeldChanges ?? []).filter(
            (change) => change.command !== undefined || !fields.some((field) => field.entityId === change.id),
          ).length,
          keep: () => actions().keep(),
          reject: () => actions().reject(),
          editorTextOnly: heldCallsAreEditorText(lastLoadedMessageExtra?.mariHeldCalls),
          settle: (key) => actions().settle(key),
        });
      }
    }
    const kept = keptEditorFields(latestActionResults, pendingChangeReviews);
    if (kept.fields.length === 0) return publish(null);
    publish({
      mode: "kept",
      key: kept.reviewIds.join(","),
      fields: kept.fields,
      undoUntil: kept.undoUntil,
      undo: () => actions().undo(kept.reviewIds),
      savedUnsaved:
        presavedAfterRef.current !== null &&
        presavedAfterRef.current.chatId === chatId &&
        keptAfterPresave(presavedAfterRef.current.after, message.id),
    });
  }, [
    isBusy,
    chatId,
    lastLoadedMessage,
    lastLoadedMessageExtra,
    pendingDeferredMutations,
    latestActionResults,
    pendingChangeReviews,
  ]);
  useEffect(() => () => useUIStore.getState().setMariFieldReview(null), []);
  // Applied changes and answered prompts are "what changed"; everything still waiting
  // - a delete too, whose rows stay hidden until you choose - needs you. The deletes of one turn are one card.
  // Slice 74: a change her message has a receipt for shows as that receipt, which answers its reviews.
  // A failed change a later message saved after all (Retry with another model) no longer offers Try again.
  const supersededFailures = useMemo(
    () => supersededMariFailures(displayMessages.map((message) => getMessageWorkspaceActionResults(message))),
    [displayMessages],
  );
  const receiptControls = useMemo<MariReceiptControls>(
    () => ({
      // All of them, also while a run is busy: a receipt must not read "Undo closed" mid-run.
      pending: new Map(pendingChangeReviews.map((approval) => [approval.id, approval])),
      answered: new Map(
        resolvedPrompts
          .filter((prompt) => prompt.chatId === chatId)
          .map(({ approval, outcome }) => [approval.id, outcome === "applied" ? "kept" : "undone"]),
      ),
      busy: approvalBusyId !== null,
      isHighlighted: (id) => highlightedReviewId === id,
      onAnswer: (approvals, keep) =>
        void answerAll(
          approvals.map((approval) => ({ approval })),
          keep,
        ),
      // Only a database review has a raw view; an install approval has none.
      onRetry: () => void handleSubmitEvent("try again"),
      isSuperseded: (result) => supersededFailures.has(mariFailureKey(result)),
      renderRaw: (approval) =>
        "diffPreview" in approval ? <RawDetails approval={approval} open onToggle={() => undefined} /> : null,
    }),
    [
      answerAll,
      approvalBusyId,
      chatId,
      handleSubmitEvent,
      highlightedReviewId,
      pendingChangeReviews,
      resolvedPrompts,
      supersededFailures,
    ],
  );
  // A turn whose changes have only their receipt (most of them) shares this value, so its memoized row stays put.
  const receiptOnlyReviews = useMemo<MariTurnReviews>(
    () => ({ changed: [], needsOk: [], records: new Set(), receipt: receiptControls }),
    [receiptControls],
  );
  const renderTurnReviews = useCallback(
    (messageId: string): MariTurnReviews => {
      const message = displayMessages.find((item) => item.id === messageId);
      const actionResults = message ? getMessageWorkspaceActionResults(message) : [];
      const covered = new Set(actionResults.flatMap(mariReceiptReviewIds));
      const entries = (reviewsByTurn.byMessageId.get(messageId) ?? []).filter(
        ({ approval }) =>
          !(approval.kind === "applied_review" && covered.has(approval.id) && !isMariReviewWaiting(approval)),
      );
      const turnCards = messageId === lastAssistantId ? [heldCardNode, questionCardNode].filter(Boolean) : [];
      if (entries.length === 0 && turnCards.length === 0) {
        return actionResults.length === 0 ? NO_TURN_REVIEWS : receiptOnlyReviews;
      }
      const waiting = entries.filter(({ approval, outcome }) => !outcome && isMariReviewWaiting(approval));
      const deletes = waiting.filter(
        (entry): entry is typeof entry & { approval: MariDbPendingApproval } =>
          entry.approval.kind === "applied_review",
      );
      const first = deletes[0]?.approval;
      const deleteGroup =
        first && deletes.length > 1 ? (
          <div
            key={`delete-group:${first.id}`}
            id={`mari-workspace-review-${first.id}`}
            data-review-id={first.id}
            data-review-ids={deletes.map(({ approval }) => approval.id).join(" ")}
            className={cn(
              "mari-inline-review",
              deletes.some(({ approval }) => approval.id === highlightedReviewId) && "mari-inline-review--jump",
            )}
          >
            <DeleteReviewCard
              approvals={deletes.map(({ approval }) => approval)}
              busy={deletes.some(({ approval }) => approvalBusyId === approval.id)}
              disabled={approvalBusyId !== null}
              onDelete={() => void answerAll(deletes, true)}
              onPutBack={() => void answerAll(deletes, false)}
            />
          </div>
        ) : null;
      return {
        changed: entries.filter((entry) => !waiting.includes(entry)).map(renderTurnPrompt),
        needsOk: [
          ...turnCards,
          ...(deleteGroup ? [deleteGroup] : []),
          ...waiting.filter((entry) => !deleteGroup || !deletes.includes(entry as never)).map(renderTurnPrompt),
        ],
        records: reviewRecordKeys(entries.map(({ approval }) => approval)),
        receipt: receiptControls,
      };
    },
    [
      answerAll,
      approvalBusyId,
      displayMessages,
      heldCardNode,
      highlightedReviewId,
      lastAssistantId,
      questionCardNode,
      receiptControls,
      receiptOnlyReviews,
      renderTurnPrompt,
      reviewsByTurn,
    ],
  );
  const openActionResult = useCallback(
    async (result: MariWorkspaceActionResult) => {
      await invalidateActionResult(result).catch((error) => {
        console.error("[Professor Mari] Failed to refresh action result before opening", error);
        toast.error(localizeUi("ui.chat.homeprofessormarichat.professorMariAppliedAWorkspaceChangeButAppData"), {
          description: describeProfessorMariError(error),
          duration: 12_000,
        });
      });
      executeStateNavigation({
        kind: "resource",
        resource: result.resource.kind,
        id: result.resource.id,
      });
      if (omnibarMode) closeChatWindow();
    },
    [closeChatWindow, invalidateActionResult, localizeUi, omnibarMode],
  );

  // Her "kept hitting the output limit" note opens the connection she is using at its Max output tokens field.
  const openOutputLimit = useMemo(() => {
    if (!effectiveConnectionId || effectiveConnectionId === LOCAL_SIDECAR_CONNECTION_ID) return null;
    return () => {
      requestConnectionFieldFocus(effectiveConnectionId, "maxOutputTokens");
      useUIStore.getState().openConnectionDetail(effectiveConnectionId);
      if (omnibarMode) closeChatWindow();
    };
  }, [closeChatWindow, effectiveConnectionId, omnibarMode]);

  const openReferencedResource = useCallback(
    (resource: MariReferencedResource) => {
      const target = mariReferenceTarget(resource, getOmnibarSettingsDestinations());
      if (!target) return;
      executeStateNavigation(target);
      if (omnibarMode) closeChatWindow();
    },
    [closeChatWindow, omnibarMode],
  );

  // She arrives knowing the screen she was opened from: her sprite and one line with its facts,
  // then ONE group - the things on that screen, then what to do. Nothing is sent until a row is picked
  // or you type; the composer's chips say what would go.
  const renderArrival = useCallback(
    (data: MariArrival, component: string, ref?: RefObject<HTMLDivElement | null>, choice?: ReactNode) => {
      const strongAt = data.strong ? data.line.indexOf(data.strong) : -1;
      return (
        <div ref={ref} className="mari-arrival" data-component={component}>
          <MariStorySprite state="idle" />
          <div className="mari-arrival__copy mari-arrival-content">
            <p className="mari-arrival__line">
              {data.strong && strongAt >= 0 ? (
                <>
                  {data.line.slice(0, strongAt)}
                  <b>{data.strong}</b>
                  {data.line.slice(strongAt + data.strong.length)}
                </>
              ) : (
                data.line
              )}
            </p>
            {data.meta.length > 0 ? <p className="mari-arrival__meta">{data.meta.join(" · ")}</p> : null}
            {choice}
          </div>
          <MariList className="mari-arrival__group mari-arrival-content" data-cards="arrival">
            <MariReferencedResources
              bare
              resources={data.refs}
              characterPreviews={characterPreviewById}
              lorebookPreviews={lorebookPreviewById}
              onOpen={openReferencedResource}
              skipName={data.strong}
            />
            <MariNextStepCards
              bare
              chips={data.cards}
              onSelect={(card, draft) =>
                card.action?.kind === "find-setting" ||
                card.action?.kind === "undo-setting" ||
                card.action?.kind === "add-connection"
                  ? onArrivalAction?.(card.action)
                  : handleSuggestionSelect(
                      card as MariSuggestionChip,
                      draft,
                      (card.fix && arrivalFixContext) || undefined,
                    )
              }
              disabled={isBusy}
            />
          </MariList>
        </div>
      );
    },
    [
      arrivalFixContext,
      characterPreviewById,
      handleSuggestionSelect,
      isBusy,
      lorebookPreviewById,
      onArrivalAction,
      openReferencedResource,
    ],
  );

  // The review list on screen when the chat changes still belongs to the chat before; only a list fetched
  // after the switch can say what this chat already had.
  const staleReviewListRef = useRef<MariWorkspacePendingApproval[] | undefined>(undefined);
  const workspaceStatusRef = useRef(workspaceStatus);
  workspaceStatusRef.current = workspaceStatus;
  useLayoutEffect(() => {
    seenReviewIdsRef.current = new Set();
    reviewsPrimedRef.current = false;
    staleReviewListRef.current = workspaceStatusRef.current?.pendingApprovals;
  }, [chatId]);
  // A new review that waits on you (a held change, a delete, an install) is brought into view once. An
  // applied change is not: its card is already in her reply at the bottom, and jumping to the first open
  // review took the reader to the oldest of a chat's open Undo copies, far up the conversation.
  useEffect(() => {
    const seen = seenReviewIdsRef.current;
    // The first list a chat loads is history, not news. It is read whole, even while a run hides the
    // cards, so a review that was already there never counts as new when the run ends.
    if (!reviewsPrimedRef.current) {
      const loaded = workspaceStatus?.pendingApprovals;
      if (!loaded || loaded === staleReviewListRef.current) return;
      for (const approval of loaded) seen.add(approval.id);
      reviewsPrimedRef.current = true;
      // #11530: opened from Search as her window started, so before any list came to name it: the newest that waits is
      // the one they asked for. Not in a list read before her chat is known (it has every chat's), and not once the
      // jump would no longer count it as opened by hand: a chat they switch to later has only history.
      const opened = reviewOpenedRef.current;
      if (chatId && opened && !opened.id && Date.now() - opened.at < REVIEW_JUMP_MS) {
        opened.id = newestReview(loaded.filter(isMariReviewWaiting))?.id ?? null;
        setRequestedReviewId(opened.id);
      }
      return;
    }
    const fresh = visiblePendingChangeReviews.filter((approval) => !seen.has(approval.id));
    for (const approval of visiblePendingChangeReviews) seen.add(approval.id);
    const waiting = newestReview(fresh.filter(isMariReviewWaiting));
    if (!waiting) return;
    // One opened by hand whose card is only now coming up (hidden while she worked) goes first, while it is still open.
    const openedId = reviewOpenedRef.current?.id;
    setRequestedReviewId(visiblePendingChangeReviews.find(({ id }) => id === openedId)?.id ?? waiting.id);
    // Back to the chat closes the side panel. Not under a field someone types in there (a memory, a search):
    // the review comes into view once they are back in the chat.
    const field = deepActiveElement();
    if (!(isTypingTarget(field) && sidePanelRef.current?.contains(field))) setWorkspaceDestination("chat");
  }, [chatId, visiblePendingChangeReviews, workspaceStatus?.pendingApprovals]);

  // The newest unresolved failure is one card at the end of the turn: what broke, Retry, Retry with
  // another model, and Dismiss. Older failures are one quiet "Failed · reason" line (runFailedLine).
  const renderRunErrorCard = useCallback(
    (error: { kind?: ProfessorMariRecovery["kind"]; detail?: string }, retry: boolean) => (
      <div className="mari-run-error" role="alert" data-component="HomeProfessorMariChat.RunError">
        <p className="mari-run-error__text">
          <AlertTriangle size="0.8rem" aria-hidden="true" />
          <span>
            {error.kind ? (
              <span className="mari-run-error__label">
                {localizeUi(`ui.chat.homeprofessormarichat.recovery.${error.kind}`)}
              </span>
            ) : null}
            {error.detail && error.kind !== "toolCalls" ? (
              <span className="mari-note__detail"> {error.detail}</span>
            ) : null}
          </span>
        </p>
        {/* A cause with its own plain sentence keeps the provider's words under Details (QC panel 8 V-69); the
            general ones still show them, since there they are the cause. */}
        {error.detail && error.kind === "toolCalls" ? (
          <details className="mari-note__detail mari-run-error__details">
            <summary>{localizeUi("connections.error.details")}</summary>
            {error.detail}
          </details>
        ) : null}
        <div className="mari-run-error__actions">
          {retry ? (
            <>
              <button type="button" onClick={retryRun} className="mari-btn">
                {localizeUi("ui.chat.homeprofessormarichat.retry")}
              </button>
              <button type="button" onClick={retryWithAnotherModel} className="mari-btn">
                {localizeUi("ui.chat.homeprofessormarichat.retryWithAnotherModel")}
              </button>
            </>
          ) : null}
          <button type="button" onClick={() => void dismissRunError()} className="mari-btn mari-run-error__dismiss">
            {localizeUi("ui.chat.homeprofessormarichat.dismissError")}
          </button>
        </div>
      </div>
    ),
    [dismissRunError, localizeUi, retryRun, retryWithAnotherModel],
  );
  const runFailedLine = useCallback(
    (message: Message) => {
      const error = getMessageRunError(message, { includeDismissed: true });
      // The newest turn's failure is the card while it is unresolved, and nothing while she retries it.
      if (!error || (message.id === latestMessage?.id && (activeRunError || isBusy))) return null;
      return (
        <p className="mari-run-failed-line" title={error.message}>
          <AlertTriangle size="0.75rem" aria-hidden="true" />
          <span className="min-w-0 truncate">
            {localizeUi("ui.chat.homeprofessormarichat.runFailedLine", { reason: error.message })}
          </span>
        </p>
      );
    },
    [activeRunError, isBusy, latestMessage?.id, localizeUi],
  );

  // A brief highlight (highlightedReviewId, declared with the review cards) so a review that was already
  // on screen (not just-mounted, which already gets the mari-review-rise entrance) still visibly answers the
  // click. Driven by state rather than a direct DOM class mutation, so a React re-render (the refresh below
  // triggers one) cannot silently wipe it before the user sees it.
  useEffect(() => {
    // Her window polls behind Search too. A card that comes then waits for the window: its field takes the focus as it
    // opens, and a jump already under way ran before that, or had given up (#11417).
    if (!chatWindowOpen || workspaceDestination !== "chat" || !requestedReviewId) return;
    const targetId = requestedReviewId;
    // A cold open (the omnibar jumping here before this pane's own transcript has ever
    // rendered) can still be mounting the review's card a few frames after `chatWindowOpen`
    // and `workspaceDestination` already settled; retry on a wall-clock budget instead of a
    // single frame, same pattern as the chat's own /goto message jump (ChatArea.tsx).
    let cancelled = false;
    let rafId = 0;
    const deadline = Date.now() + REVIEW_JUMP_MS;
    const tryFocus = () => {
      if (cancelled) return;
      // A delete grouped with others is shown by the group's one card.
      const review =
        document.getElementById(`mari-workspace-review-${targetId}`) ??
        document.querySelector<HTMLElement>(`[data-review-ids~="${CSS.escape(targetId)}"]`);
      if (!review) {
        if (Date.now() < deadline) rafId = window.requestAnimationFrame(tryFocus);
        return;
      }
      setRequestedReviewId(null);
      // #11482: a card that arrived by itself leaves the focus in the field someone types in, wherever that is. Its
      // first button is the one that says no, so a Space or Enter meant for the text answered it unread. One they
      // opened takes it from the field, where her window puts the focus as it opens; after three seconds they put it
      // there themselves, and it stays.
      const opened = reviewOpenedRef.current;
      reviewOpenedRef.current = null;
      const openedByHand =
        opened !== null && Date.now() - opened.at < REVIEW_JUMP_MS && (opened.id ?? targetId) === targetId;
      const field = openedByHand ? null : deepActiveElement();
      const typing = isTypingTarget(field);
      // Scroll the transcript only. scrollIntoView also scrolls clipped (overflow: hidden) wrappers
      // around it, which lifted the composer dock off the window's bottom.
      const transcript = scrollRef.current;
      // Not at all while they type in it (an edited message, an answer to her question): that text would scroll away.
      if (!(typing && transcript?.contains(field))) {
        if (transcript?.contains(review))
          transcript.scrollTop += review.getBoundingClientRect().top - transcript.getBoundingClientRect().top;
        else review.scrollIntoView({ block: "start" });
      }
      if (!typing) review.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
      if (!reduceMotion) {
        setHighlightedReviewId(targetId);
        window.setTimeout(() => setHighlightedReviewId((current) => (current === targetId ? null : current)), 1200);
      }
    };
    rafId = window.requestAnimationFrame(tryFocus);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [chatWindowOpen, reduceMotion, requestedReviewId, visiblePendingChangeReviewKey, workspaceDestination]);

  // #5740: on the turn the latest mutating round produced, its first line is the goal Mari
  // reported acting on - user-visible by default so people can self-correct ("that wasn't a request!")
  // before filing reports. One record only (latest round), read from status, never a model call. The
  // server also reads the record back to Mari as context, so asking her "why did you treat that as
  // permission?" gets an answer grounded in this same record - never a gate either way.
  const latestUnderstoodRequest = workspaceStatus?.latestUnderstoodRequest;
  const renderGoal = useCallback(
    (message: Message) => {
      const understoodRequest =
        message.role === "assistant" && latestUnderstoodRequest?.messageId === message.id
          ? latestUnderstoodRequest
          : null;
      // A goal line without her words ("No request phrase reported") told you nothing; no line then.
      if (!understoodRequest?.text?.trim()) return null;
      // A goal that only repeats the Accept / Don't apply card action says nothing new.
      const goalText = understoodRequest.text.trim();
      if (goalText === MARI_AUTHORIZATION_ACCEPT_CHIP.prompt || goalText === MARI_AUTHORIZATION_DECLINE_CHIP.prompt)
        return null;
      const expanded = expandedUnderstoodRequestMessageId === message.id;
      const outcomeLabel = localizeUi(
        understoodRequest.outcome === "held"
          ? "ui.chat.homeprofessormarichat.heldForYourApproval"
          : understoodRequest.outcome === "applied"
            ? "ui.chat.homeprofessormarichat.actingOnOutcomeApplied"
            : understoodRequest.outcome === "failed"
              ? "ui.chat.homeprofessormarichat.actingOnOutcomeFailed"
              : "ui.chat.homeprofessormarichat.actingOnOutcomeInterrupted",
      );
      return (
        <button
          type="button"
          onClick={() =>
            setExpandedUnderstoodRequestMessageId((current) => (current === message.id ? null : message.id))
          }
          aria-expanded={expanded}
          title={localizeUi(
            expanded
              ? "ui.chat.homeprofessormarichat.actingOnCollapse"
              : "ui.chat.homeprofessormarichat.actingOnExpand",
          )}
          className="mari-goal"
        >
          <span className="mari-goal__kicker">{localizeUi("ui.chat.homeprofessormarichat.goal")}</span>
          {/* break-words: the phrase is model-authored and routinely carries unbreakable tokens (paths, URLs)
            that would otherwise force a horizontal scrollbar onto the whole transcript. */}
          <span className={expanded ? "min-w-0 whitespace-pre-wrap break-words" : "min-w-0 truncate"}>
            {localizeUi("ui.chat.homeprofessormarichat.goalQuote", { text: understoodRequest.text })}
            {expanded && (
              <span className="mt-0.5 block text-[0.625rem] opacity-80">
                {understoodRequest.commands.join(", ")}
                <span className="block">
                  {localizeUi("ui.chat.homeprofessormarichat.actingOnModeOutcomeValue1Value2", {
                    value1: localize(MARI_PERMISSIONS_MODE_LABELS[understoodRequest.permissionsMode].label),
                    value2: outcomeLabel,
                  })}
                </span>
              </span>
            )}
          </span>
        </button>
      );
    },
    [expandedUnderstoodRequestMessageId, latestUnderstoodRequest, localize, localizeUi],
  );

  // A reply's run counts from your message before it.
  const sentAtBefore = useCallback(
    (message: Message) => {
      const index = messages.findIndex((item) => item.id === message.id);
      const sent = messages.slice(0, Math.max(0, index)).findLast((item) => item.role === "user");
      return sent ? getMessageRunTime(sent, "mariRunStartedAt") || Date.parse(sent.createdAt) || null : null;
    },
    [messages],
  );

  const subjectPlacements = useMemo(
    () =>
      mariSubjectPlacements(
        messages.map((message) => ({
          id: message.id,
          role: message.role,
          subject: getProfessorMariMessageContext(message)?.resource,
        })),
      ),
    [messages],
  );
  const renderDisplayMessage = useCallback(
    (message: Message) => {
      const canManageMessage = message.role !== "user" || isSavedUserMessage(message);
      const messageContext = getProfessorMariMessageContext(message);
      const messageCharacter = resolveContextCharacter(messageContext, characterPreviewById, characterFallbackName);
      const messageLorebook = resolveContextLorebook(messageContext, lorebookPreviewById, lorebookFallbackName);
      const placement = subjectPlacements.get(message.id);
      return (
        <div key={message.id}>
          {placement === "before" ? (
            <MariResourceSubject character={messageCharacter} lorebook={messageLorebook} className="mb-2" />
          ) : null}
          <CompactMariMessage
            message={message}
            thinking={message.role === "assistant" ? getMessageThinking(message) : null}
            onDelete={canManageMessage && !isBusy ? handleDeleteMessage : undefined}
            onEdit={canManageMessage && !isBusy ? handleEditMessage : undefined}
            onEditAndResend={
              canManageMessage && !isBusy && message.id === lastUserMessageId ? handleEditAndResend : undefined
            }
            onRegenerate={canManageMessage ? handleRegenerateMessage : undefined}
            canRegenerate={canManageMessage && !isBusy && message.id === messages[messages.length - 1]?.id}
            onRemoveAttachment={canManageMessage && !isBusy ? handleRemoveAttachment : undefined}
            onImageReplaced={handleImageReplaced}
            onOpenActionResult={openActionResult}
            onOpenResource={openReferencedResource}
            characterSubject={placement === "on" ? messageCharacter : null}
            lorebookSubject={placement === "on" ? messageLorebook : null}
            characterPreviews={characterPreviewById}
            lorebookPreviews={lorebookPreviewById}
            messageContext={messageContext}
            restStory={message.id === latestMessage?.id ? latestTurnRestStory : null}
            pullTarget={!appendedArrival}
            reviews={renderTurnReviews(message.id)}
            goal={renderGoal(message)}
            runStartedAtMs={sentAtBefore(message)}
          />
          {runFailedLine(message)}
        </div>
      );
    },
    [
      appendedArrival,
      characterFallbackName,
      characterPreviewById,
      handleDeleteMessage,
      handleEditAndResend,
      handleEditMessage,
      handleImageReplaced,
      handleRegenerateMessage,
      handleRemoveAttachment,
      isBusy,
      lastUserMessageId,
      latestMessage?.id,
      latestTurnRestStory,
      lorebookFallbackName,
      lorebookPreviewById,
      messages,
      openActionResult,
      openReferencedResource,
      renderGoal,
      renderTurnReviews,
      runFailedLine,
      sentAtBefore,
      subjectPlacements,
    ],
  );

  // #5073: the chat-history picker + Context Viewer. createPortal to document.body, so they render
  // correctly from whichever composer (floating or docked) is active. Gated on a live chatId.
  const attachModals = chatId ? (
    <>
      <MariChatHistoryPicker
        open={historyPickerOpen}
        workspaceChatId={chatId}
        onClose={() => setHistoryPickerOpen(false)}
      />
      <MariContextViewer
        open={contextViewerOpen}
        workspaceChatId={chatId}
        onClose={() => setContextViewerOpen(false)}
      />
    </>
  ) : null;

  return (
    <>
      {attachModals}
      <MariOmnibarHeaderChrome
        activeMemoryCount={activeMemoryCount}
        activeSkillCount={activeSkillCount}
        attachedContext={attachedContext}
        composerContextFacets={composerContextFacets}
        headerCompact={headerCompact}
        headerMenuOpen={headerMenuOpen}
        headerMenuRef={headerMenuRef}
        heldChangeCard={heldChangeCard}
        questionCardWaiting={pendingQuestions.length > 0}
        isBusy={isBusy}
        noConnection={noConnection}
        mariPresentationState={mariPresentationState}
        omnibarHeaderSlot={omnibarHeaderSlot}
        omnibarMenuSlot={omnibarMenuSlot}
        omnibarMode={omnibarMode}
        omnibarStatusSlot={omnibarStatusSlot}
        onHeaderMenuKeyDown={onHeaderMenuKeyDown}
        oneShotContext={oneShotContext}
        reviewsByTurn={reviewsByTurn}
        runRestart={runRestart}
        openChangeCount={visiblePendingChangeReviews.length}
        setHeaderMenuOpen={setHeaderMenuOpen}
        setWorkspaceDestination={setWorkspaceDestination}
        workspaceDestination={workspaceDestination}
      />
      {!launchHidden && (
        <div
          className={cn(
            "home-professor-mari-chat mt-4 w-full",
            attachedFooter && "rounded-t-xl",
            desktopChatWindowOpen && "hidden",
            mobileFocusMode && "hidden",
          )}
          data-paused={pageActive ? "false" : "true"}
        >
          <section
            className="mari-chrome-accent-frame mari-chrome-accent-panel mari-accent-animated relative flex min-w-0 flex-col items-center gap-2 overflow-visible rounded-2xl border p-3 text-center sm:p-4"
            data-component="HomeProfessorMariChat.MariPanel"
          >
            <span
              className="mari-accent-soft-fill mari-accent-animated pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full blur-2xl"
              aria-hidden="true"
            />
            <div className="flex w-full flex-col items-center gap-2">
              <div
                className="relative z-[1] mt-3 w-full max-w-[10.5rem] [--mari-professor-sprite-bottom:5%] sm:max-w-[11.5rem] lg:mt-0 lg:max-w-[10.5rem] xl:max-w-[11.5rem]"
                data-component="HomeProfessorMariChat.Scene"
              >
                <ProfessorMariPixelScene active={isBusy || mariPhase !== null} />
              </div>
              <div className="w-full min-w-0">
                <div className="truncate text-sm font-semibold text-[var(--foreground)]">
                  {localizeUi("ui.chat.homefaq.professorMari")}
                </div>
                <div className="truncate text-[0.6875rem] text-[var(--muted-foreground)]">
                  {isBusy
                    ? localizeUi("ui.chat.homeprofessormarichat.workingOnIt")
                    : localizeUi(
                        noConnection
                          ? "ui.chat.homeprofessormarichat.needsConnection"
                          : "ui.chat.homeprofessormarichat.readyToHelp",
                      )}
                </div>
              </div>
            </div>
            <div
              className="flex min-h-0 w-full max-w-2xl flex-col justify-center gap-1 px-1 text-center text-[0.6875rem] leading-[1.35] text-[var(--muted-foreground)]"
              data-component="HomeProfessorMariChat.Welcome"
            >
              <p className="font-semibold text-[var(--foreground)]">
                {t("ui.chat.homeprofessormarichat.welcomeTitle")}
              </p>
              <p>{t("ui.chat.homeprofessormarichat.welcomeIntro")}</p>
            </div>
            <button
              type="button"
              onClick={openChatWindow}
              className="mari-chrome-control mari-chrome-control--primary w-full justify-center gap-2 text-xs"
            >
              <MessageCircle size="0.9rem" />
              {t("home.professorMari.ask")}
            </button>
          </section>
        </div>
      )}

      {/* presenceAffectsLayout off: by default each render of her window handed its presence a new context value,
          and that re-rendered every step of every turn's timeline below (#10139), on each keystroke. Nothing
          under it animates its layout. */}
      <AnimatePresence onExitComplete={onChatWindowExitComplete} presenceAffectsLayout={false}>
        {chatWindowOpen && (
          <ProfessorMariMobilePortal disabled={embeddedTab}>
            <motion.div
              ref={mobileDialogRef}
              key="professor-mari-window"
              data-component="HomeProfessorMariChat.Window"
              // A Mari tab shows at once: the fade-in left a frame or two of an empty page on phones (Nov 14).
              initial={embeddedTab ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={paneTransition}
              role={mobileFocusMode && !embeddedTab ? "dialog" : undefined}
              aria-modal={mobileFocusMode && !embeddedTab ? true : undefined}
              aria-label={mobileFocusMode && !embeddedTab ? localizeUi("ui.chat.homefaq.professorMari") : undefined}
              tabIndex={mobileFocusMode && !embeddedTab ? -1 : undefined}
              className={cn(
                "flex min-h-0 items-stretch justify-center",
                embeddedTab
                  ? "relative z-auto h-full w-full bg-transparent p-0"
                  : "fixed inset-x-0 bottom-0 top-[calc(env(safe-area-inset-top)_+_3rem)] z-[80] bg-[var(--background)] pb-(--mari-bottom-clearance) sm:static sm:z-auto sm:h-full sm:max-h-none sm:w-full sm:flex-1 sm:bg-transparent sm:p-0",
              )}
            >
              <div
                className={cn(
                  "flex h-full min-h-0 w-full flex-col",
                  embeddedTab ? "max-w-none" : "max-w-none sm:max-w-5xl",
                )}
                onKeyDown={(event) => {
                  // An IME cancels its composition with Escape: that key must not leave the open item (and drop its edits).
                  if (event.key !== "Escape" || event.nativeEvent.isComposing || event.keyCode === 229) return;
                  const hasDetail =
                    (workspaceDestination === "context" && Boolean(selectedContextId)) ||
                    (workspaceDestination === "skills" && Boolean(selectedSkillId)) ||
                    (workspaceDestination === "memories" && Boolean(selectedMemoryId));
                  const action = resolveProfessorMariWorkspaceBackAction(workspaceDestination, hasDetail);
                  if (action === "workspace") {
                    if (mobileFocusMode && !embeddedTab) {
                      event.stopPropagation();
                      closeChatWindow();
                    }
                    return;
                  }
                  event.stopPropagation();
                  if (action === "detail" && workspaceDestination === "context") {
                    setSelectedContextId(null);
                    return;
                  }
                  if (action === "detail" && workspaceDestination === "skills") {
                    setSelectedSkillId(null);
                    return;
                  }
                  if (action === "detail" && workspaceDestination === "memories") {
                    setSelectedMemoryId(null);
                    return;
                  }
                  setWorkspaceDestination("chat");
                }}
              >
                <div
                  data-mari-panel="open"
                  data-mari-state={mariPresentationState}
                  className="@container relative flex min-h-0 flex-1 flex-col sm:flex-row"
                >
                  <motion.div
                    key="professor-mari-chat"
                    transition={paneTransition}
                    className="h-full min-h-0 min-w-0 flex-1"
                  >
                    <div
                      className={cn(
                        "flex h-full min-h-0 min-w-0 flex-col overflow-hidden border bg-[var(--background)]",
                        omnibarMode
                          ? "rounded-none border-0 bg-transparent shadow-none"
                          : embeddedTab
                            ? // The Mari tab sits in the page sheet, which is already the frame and takes the
                              // theme's corners. A second rounded frame here left square backdrop corners outside it.
                              "rounded-none border-0 shadow-none"
                            : "rounded-none border-0 sm:rounded-xl sm:border sm:border-[var(--border)]/70 sm:shadow-2xl",
                      )}
                    >
                      <MariWindowHeader
                        activeMemoryCount={activeMemoryCount}
                        activeSkillCount={activeSkillCount}
                        attachedContext={attachedContext}
                        chatHistoryOpen={chatHistoryOpen}
                        closeChatWindow={closeChatWindow}
                        embeddedTab={embeddedTab}
                        focusedCharacter={focusedCharacter}
                        focusedLorebook={focusedLorebook}
                        handleOpenContextViewer={handleOpenContextViewer}
                        handoffContext={handoffContext}
                        isBusy={isBusy}
                        noConnection={noConnection}
                        memories={memories}
                        memoriesMenuOpen={memoriesMenuOpen}
                        omnibarMode={omnibarMode}
                        openPendingApprovals={openPendingApprovals}
                        changesOpen={workspaceDestination === "approvals"}
                        toggleChangesPage={() =>
                          setWorkspaceDestination((current) => (current === "approvals" ? "chat" : "approvals"))
                        }
                        runRestart={runRestart}
                        setConnectionMenuOpen={setConnectionMenuOpen}
                        setHandoffContext={setHandoffContext}
                        skillsMenuOpen={skillsMenuOpen}
                        toggleChatHistory={toggleChatHistory}
                        toggleMemoriesMenu={toggleMemoriesMenu}
                        toggleSkillsMenu={toggleSkillsMenu}
                        visiblePendingChangeReviews={visiblePendingChangeReviews}
                        workspaceTimelineActive={workspaceTimelineActive}
                      />

                      <div className="relative flex min-h-0 flex-1 flex-col">
                        {omnibarMode && !reduceAmbientEffects ? (
                          <div
                            aria-hidden="true"
                            className="mari-workspace-glow-band"
                            data-working={composerWorkingState}
                            data-glow={composerGlowTone}
                          />
                        ) : null}
                        <MariOpenOutputLimitContext.Provider value={openOutputLimit}>
                          <MariTranscript
                            activeRunError={activeRunError}
                            activeTurnMessages={activeTurnMessages}
                            activeTurnRef={activeTurnRef}
                            appendedArrival={appendedArrival}
                            appendedArrivalNodeRef={appendedArrivalNodeRef}
                            arrival={arrival}
                            arrivalChoiceChatId={arrivalChoiceChatId}
                            arrivalThread={arrivalThread}
                            characterPreviewById={characterPreviewById}
                            chatId={chatId}
                            chipRowChips={chipRowChips}
                            emptyStateReady={emptyStateReady}
                            focusedCharacter={timelineRepeatsSubject ? null : focusedCharacter}
                            focusedLorebook={timelineRepeatsSubject ? null : focusedLorebook}
                            handleDeleteMessage={handleDeleteMessage}
                            onImageReplaced={handleImageReplaced}
                            handleNewAboutContext={handleNewAboutContext}
                            handleRegenerateMessage={handleRegenerateMessage}
                            handleSuggestionSelect={handleSuggestionSelect}
                            handleTranscriptScroll={handleTranscriptScroll}
                            heldCardNode={heldCardNode}
                            todoListNode={todoListNode}
                            isBusy={isBusy}
                            lastAssistantId={lastAssistantId}
                            lastUserMessage={lastUserMessage}
                            latestActionResults={latestActionResults}
                            latestMessage={latestMessage}
                            latestTurnHasTrace={latestTurnHasTrace}
                            latestTurnRestStory={latestTurnRestStory}
                            // Also while her chat is not known yet (connections still loading), so the skeleton, not a blank.
                            // A cached thread (mari-thread-cache) stays on screen while the first load refreshes it.
                            loadingHistory={
                              loadedMessagesChatId !== chatId || (loadingHistory && loadedMessagesChatId === null)
                            }
                            lorebookPreviewById={lorebookPreviewById}
                            mariPresentationState={mariPresentationState}
                            messages={messages}
                            omnibarMode={omnibarMode}
                            openActionResult={openActionResult}
                            openReferencedResource={openReferencedResource}
                            renderArrival={renderArrival}
                            renderDisplayMessage={renderDisplayMessage}
                            renderGoal={renderGoal}
                            renderRunErrorCard={renderRunErrorCard}
                            renderTurnPrompt={renderTurnPrompt}
                            renderTurnReviews={renderTurnReviews}
                            restingStory={restingStory}
                            reviewsByTurn={reviewsByTurn}
                            setArrivalChoiceChatId={setArrivalChoiceChatId}
                            setTranscriptScrollNode={setTranscriptScrollNode}
                            setTranscriptStackNode={setTranscriptStackNode}
                            showConnectionFirstHint={showConnectionFirstHint}
                            showJumpToLatest={showJumpToLatest}
                            showNextStepCards={showNextStepCards}
                            // A review being opened can sit in an older turn: then the whole history shows.
                            transcriptHeadMessages={
                              requestedReviewId ? transcriptHeadMessages : transcriptHeadMessages.slice(-headWindow)
                            }
                            hiddenHeadCount={
                              requestedReviewId ? 0 : Math.max(0, transcriptHeadMessages.length - headWindow)
                            }
                            onShowOlderHead={showOlderHead}
                            workspaceRunClock={workspaceRunClock}
                            workspaceStatus={workspaceStatus}
                            workspaceTimeline={workspaceTimeline}
                            workspaceTimelineActive={workspaceTimelineActive}
                            workspaceTimelineVisible={workspaceTimelineVisible}
                            workspaceToolsIssue={workspaceToolsIssue}
                          />
                        </MariOpenOutputLimitContext.Provider>

                        <MariComposer
                          pendingMessages={pendingMessages ?? []}
                          onRemovePendingMessage={(id) => void removePendingMessage(id)}
                          onSendHeldMessage={sendHeldMessage}
                          onSendPendingNow={(id) => void sendPendingNow(id)}
                          workspaceStatus={workspaceStatus}
                          refreshWorkspaceStatus={refreshWorkspaceStatus}
                          attachComposerDock={attachComposerDock}
                          attachedContext={attachedContext}
                          openAttachmentPicker={openAttachmentPicker}
                          attachments={attachments}
                          canSubmitMessage={canSubmitMessage}
                          chipRowChips={chipRowChips}
                          composerContextFacets={composerContextFacets}
                          composerScroll={composerScroll}
                          connectionButtonRef={connectionButtonRef}
                          connectionMenuOpen={connectionMenuOpen}
                          connectionMenuRef={connectionMenuRef}
                          connectionOptions={connectionOptions}
                          draft={draft}
                          draftSuffix={draftCompletion?.suffix ?? ""}
                          draftSuffixStart={draftCompletion?.start ?? -1}
                          pickerOpen={composerReferences.pickerOpen}
                          onPickerAction={composerReferences.onPickerAction}
                          onActiveTokenChange={composerReferences.onActiveTokenChange}
                          referenceMarks={composerReferences.referenceMarks}
                          availableCommands={availableCommands}
                          onCommand={runComposerCommand}
                          commandCounts={{
                            skills: activeSkillCount,
                            memories: activeMemoryCount,
                            approvals: visiblePendingChangeReviews.length,
                          }}
                          referenceUi={{
                            ...composerReferences.referenceUi,
                          }}
                          effectiveConnection={effectiveConnection}
                          effectiveConnectionId={effectiveConnectionId}
                          enterToSend={enterToSend}
                          floatingTextareaRef={floatingTextareaRef}
                          handleAttachmentUpload={handleAttachmentUpload}
                          handleConnectionChange={handleConnectionChange}
                          connectionSource={connectionSource}
                          followJobDefault={followJobDefault}
                          handleOpenContextViewer={handleOpenContextViewer}
                          handleOpenHistoryPicker={handleOpenHistoryPicker}
                          handleSubmit={handleSubmit}
                          handleSuggestionSelect={handleSuggestionSelect}
                          isBusy={isBusy}
                          isReadingAttachments={isReadingAttachments}
                          jumpToLatest={jumpToLatest}
                          messages={messages}
                          mobileFocusMode={mobileFocusMode}
                          omnibarMode={omnibarMode}
                          onConnectionMenuKeyDown={onConnectionMenuKeyDown}
                          onPermissionsMenuKeyDown={onPermissionsMenuKeyDown}
                          oneShotContext={oneShotContext}
                          permissionsButtonRef={permissionsButtonRef}
                          permissionsMenuOpen={permissionsMenuOpen}
                          permissionsMenuRef={permissionsMenuRef}
                          permissionsMode={permissionsMode}
                          permissionsModeDefault={permissionsModeDefault}
                          permissionsModeOverridden={permissionsModeOverridden}
                          changePermissionsMode={changePermissionsMode}
                          reduceMotion={reduceMotion}
                          removeOneShotFacet={removeOneShotFacet}
                          setAttachments={setAttachments}
                          setComposerScroll={setComposerScroll}
                          setConnectionMenuOpen={setConnectionMenuOpen}
                          setDraft={setDraft}
                          setHandoffContext={setHandoffContext}
                          setPermissionsMenuOpen={setPermissionsMenuOpen}
                          showJumpToLatest={showJumpToLatest}
                          showNextStepCards={showNextStepCards}
                          showSuggestionPrompt={showSuggestionPrompt}
                          sidecarNativeToolCalls={sidecarNativeToolCalls}
                          stopWorkspace={stopWorkspace}
                          suggestionQuestion={suggestionQuestion}
                          workspaceTimelineActive={workspaceTimelineActive}
                        />
                      </div>
                    </div>
                  </motion.div>
                  {/* The destination's panel: the one tab-panel for the selected tab (omnibar header). */}
                  <div
                    ref={sidePanelRef}
                    className="contents"
                    role={omnibarMode && workspaceDestination !== "chat" ? "tabpanel" : undefined}
                    aria-labelledby={
                      omnibarMode && workspaceDestination !== "chat" ? `mari-tab-${workspaceDestination}` : undefined
                    }
                  >
                    <AnimatePresence initial={false}>
                      {chatHistoryOpen ? (
                        <motion.div
                          key="professor-mari-chats"
                          initial={{ opacity: 0, x: 8 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 8 }}
                          transition={paneTransition}
                          className={MARI_PANEL_SLOT_CLASS}
                        >
                          <MariChatsPanel
                            chatHistory={chatHistory}
                            chatHistoryLoading={chatHistoryLoading}
                            chatHistoryQuery={chatHistoryQuery}
                            chatHistorySelectionMode={chatHistorySelectionMode}
                            chatHistorySortMode={chatHistorySortMode}
                            chatId={chatId}
                            chatRowMenuId={chatRowMenuId}
                            chatRowMenuRef={chatRowMenuRef}
                            chatRowPopoverRef={chatRowPopoverRef}
                            displayedChatHistory={displayedChatHistory}
                            handleBulkDeleteProfessorChats={handleBulkDeleteProfessorChats}
                            handleDeleteProfessorChat={handleDeleteProfessorChat}
                            handleRenameProfessorChat={handleRenameProfessorChat}
                            handleSelectProfessorChat={handleSelectProfessorChat}
                            isBusy={isBusy}
                            onChatRowMenuKeyDown={onChatRowMenuKeyDown}
                            renameDraft={renameDraft}
                            renamingChatId={renamingChatId}
                            runRestart={runRestart}
                            selectedChatHistoryIds={selectedChatHistoryIds}
                            setChatHistoryQuery={setChatHistoryQuery}
                            setChatHistorySelectionMode={setChatHistorySelectionMode}
                            setChatHistorySortMode={setChatHistorySortMode}
                            setChatRowMenuId={setChatRowMenuId}
                            setRenameDraft={setRenameDraft}
                            setRenamingChatId={setRenamingChatId}
                            setSelectedChatHistoryIds={setSelectedChatHistoryIds}
                            setWorkspaceDestination={setWorkspaceDestination}
                            toggleProfessorChatSelection={toggleProfessorChatSelection}
                          />
                        </motion.div>
                      ) : memoriesMenuOpen ? (
                        <motion.div
                          key="professor-mari-memories"
                          initial={{ opacity: 0, x: 8 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 8 }}
                          transition={paneTransition}
                          className={MARI_PANEL_SLOT_CLASS}
                        >
                          <Suspense fallback={null}>
                            <ProfessorMariMemoriesMenu
                              memories={memories}
                              query={memoriesQuery}
                              selectedMemory={selectedMemory}
                              draft={memoryDraft}
                              loading={memoriesLoading}
                              saving={memoriesSaving}
                              onClose={() => setWorkspaceDestination("chat")}
                              onNew={handleNewMemory}
                              onUploadClick={handleMemoryUploadClick}
                              onSelect={setSelectedMemoryId}
                              onDraftChange={setMemoryDraft}
                              onSave={() => void handleSaveMemory()}
                              onDelete={(id) => void handleDeleteMemory(id)}
                              onToggleEnabled={handleToggleMemoryEnabled}
                              onTogglePersistent={handleToggleMemoryPersistent}
                              onQueryChange={setMemoriesQuery}
                            />
                          </Suspense>
                        </motion.div>
                      ) : skillsMenuOpen ? (
                        <motion.div
                          key="professor-mari-skills"
                          initial={{ opacity: 0, x: 8 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 8 }}
                          transition={paneTransition}
                          className={MARI_PANEL_SLOT_CLASS}
                        >
                          <Suspense fallback={null}>
                            <ProfessorMariSkillsMenu
                              skills={skills}
                              query={skillsQuery}
                              selectedSkill={selectedSkill}
                              draft={skillDraft}
                              loading={skillsLoading}
                              saving={skillsSaving}
                              diagnostics={skillsDiagnostics}
                              onClose={() => setWorkspaceDestination("chat")}
                              onNew={handleNewSkill}
                              onUploadClick={handleSkillUploadClick}
                              onSelect={setSelectedSkillId}
                              onDraftChange={setSkillDraft}
                              onSave={() => void handleSaveSkill()}
                              onDelete={(id) => void handleDeleteSkill(id)}
                              onToggle={(skill) => void handleToggleSkill(skill)}
                              onQueryChange={setSkillsQuery}
                            />
                          </Suspense>
                        </motion.div>
                      ) : workspaceDestination === "approvals" ? (
                        <motion.div
                          key="professor-mari-changes"
                          initial={{ opacity: 0, x: 8 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 8 }}
                          transition={paneTransition}
                          className={MARI_PANEL_SLOT_CLASS}
                        >
                          <MariChangesPanel
                            reviews={pendingChangeReviews}
                            busy={approvalBusyId !== null}
                            onClose={() => setWorkspaceDestination("chat")}
                            onShow={(reviewId) => openPendingApprovals(reviewId)}
                            onAnswer={(approvals, keep) =>
                              void answerAll(
                                approvals.map((approval) => ({ approval })),
                                keep,
                              )
                            }
                          />
                        </motion.div>
                      ) : workspaceDestination === "context" ? (
                        <motion.section
                          key="professor-mari-context"
                          initial={{ opacity: 0, y: -10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 10 }}
                          transition={paneTransition}
                          className={MARI_PANEL_SLOT_CLASS}
                        >
                          <MariSeesPanel
                            attachedContext={attachedContext}
                            contextBudget={contextBudget}
                            effectiveConnection={effectiveConnection}
                            handleOpenHistoryPicker={handleOpenHistoryPicker}
                            handoffContext={handoffContext}
                            oneShotContext={oneShotContext}
                            oneShotContextFacets={oneShotContextFacets}
                            removeOneShotFacet={removeOneShotFacet}
                            selectedContextId={selectedContextId}
                            setConnectionMenuOpen={setConnectionMenuOpen}
                            setHandoffContext={setHandoffContext}
                            setSelectedContextId={setSelectedContextId}
                            setWorkspaceDestination={setWorkspaceDestination}
                            showContextUsage={showContextUsage}
                            workspaceStatus={workspaceStatus}
                          />
                        </motion.section>
                      ) : null}
                    </AnimatePresence>
                  </div>
                </div>
              </div>
            </motion.div>
          </ProfessorMariMobilePortal>
        )}
      </AnimatePresence>
    </>
  );
}
