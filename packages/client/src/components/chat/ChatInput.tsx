// ──────────────────────────────────────────────
// Chat: Input — mode-aware styling
// ──────────────────────────────────────────────
import { WindowTitle } from "../../lib/theme-slots";
import { useState, useRef, useCallback, useEffect, useMemo, memo, type FormEvent } from "react";
import {
  Send,
  StopCircle,
  Smile,
  UserCheck,
  PencilLine,
  Languages,
  FileText,
  Sparkles,
  WandSparkles,
  Swords,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "../../lib/api-client";
import { toastError } from "../../lib/error-text";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { updateCurrentInputSnapshot, useChatStore } from "../../stores/chat.store";
import { hasActiveTextSelection } from "../../lib/text-selection";
import { useAgentStore } from "../../stores/agent.store";
import {
  forgetImpersonateDraft,
  getImpersonateDraft,
  restoreImpersonateDraft,
  redoImpersonateDraft,
  startImpersonateDraft,
  stopImpersonateDraft,
  undoImpersonateDraft,
  useImpersonateDraftStore,
} from "../../stores/impersonate-draft.store";
import { ImpersonateDraftStrip } from "./ImpersonateDraftStrip";
import { useUIStore } from "../../stores/ui.store";
import { useOverhaulActive } from "../../stores/overhaul.store";
import { isApplePlatform } from "../../lib/command-center";
import { composerPlaceholder } from "../../lib/composer-placeholder";
import { quickImpersonateAvailability, quickImpersonatePostCommand } from "../../lib/quick-impersonate";
import { useHasKeyboard } from "../../lib/hardware-keyboard";
import { RpEnterTip } from "../overhaul/RpEnterTip";
import { useSidecarStore } from "../../stores/sidecar.store";
import { useGenerate } from "../../hooks/use-generate";
import { useThemedPlaceholder } from "../../hooks/use-themed-placeholder";
import { useCommitSpatialOwnerTurn } from "../../hooks/use-spatial-context";
import { useApplyRegex } from "../../hooks/use-apply-regex";
import { useInstalledCapabilityPackages } from "../../hooks/use-capability-packages";
import { useChat, useCreateMessage, useDeleteMessage, useUpdateMessageExtra, chatKeys } from "../../hooks/use-chats";
import { linkedRoleplayChoice } from "../../lib/linked-roleplay";
import { invalidateChatMessages, invalidateChatRecords } from "../../lib/chat-keys";
import { useDismiss } from "../../hooks/use-dismiss";
import { isConnectionFlagTrue } from "../../lib/connection-filters";
import { useConnections } from "../../hooks/use-connections";
import { characterKeys, ensureCharacterAndPersonaLists } from "../../hooks/use-characters";
import { translationHeldBack } from "../../hooks/use-provider-permissions";
import {
  buildGuidedGenerationInstructionMessage,
  formatTextQuotes,
  PROFESSOR_MARI_ID,
  MARI_STARTER_CHIPS,
  type MariSuggestionChip,
  type Message,
  type Persona,
} from "@marinara-engine/shared";
import {
  matchSlashCommand,
  shouldExecuteQuickPostAsCommand,
  getSlashCompletions,
  getSlashCommandDescription,
  getSlashCommandUsage,
  withComposerReplyAndAttachments,
  type SlashCommand,
  type SlashCommandContext,
} from "../../lib/slash-commands";
import { isPromptPreviewMacro, prepareUserInputMessage } from "../../lib/chat-macros";
import { parseChatMetadata } from "../../lib/chat-display";
import type { AvatarCrop } from "@marinara-engine/shared";
import { cn } from "../../lib/utils";
import { applyTextareaQuoteFormat } from "../../lib/textarea-quotes";
import { translateDraftText } from "../../lib/draft-translation";
import { CARD_ASSET_INSERT_EVENT, type CardAssetInsertDetail } from "../../lib/card-asset-links";
import {
  isGenerationSendBlocked,
  isGenerationStartBlocked,
  isIosWebKitBrowser,
} from "../../lib/generation-stream-policy";
import { requestChatScrollToBottom } from "../../lib/chat-scroll-events";
import { EmojiPicker } from "../ui/EmojiPicker";
import { SpeechToTextButton } from "../ui/SpeechToTextButton";
import { TryingModelNote } from "./TryingModelNote";
import { QuickConnectionSwitcher } from "./QuickConnectionSwitcher";
import { ComposerMenu } from "./composer/ComposerMenu";
import { ComposerCommandForm } from "./composer/ComposerCommandForm";
import { ComposerPictureForm } from "./composer/ComposerPictureForm";
import { buildComposerMenuSections } from "./composer/composer-menu-commands";
import { resizeChatInputTextarea } from "./composer/composer-textarea";
import type { GalleryLink } from "./composer/composer-attachments";
import { createUserMessageWithRollback, toPersistedAttachments } from "./composer/composer-send";
import { ComposerAttachmentChips } from "./composer/ComposerAttachmentChips";
import { QuickPersonaSwitcher } from "./QuickPersonaSwitcher";
import { QuickSwitcherMobile } from "./QuickSwitcherMobile";
import { SlashCommandFeedback } from "./SlashCommandFeedback";
import { createSubmittedDraftHold, runHeldSlashCommand } from "./slash-draft-hold";
import { MessageReplyPreview } from "./MessageReplyPreview";
import { TriggerResponseButton, TriggerResponseMenu } from "./TriggerResponsePicker";
import { QuickReplyMenu, type QuickReplyAction } from "./QuickReplyMenu";
import { getChatInputShellClass } from "./chat-input-styles";
import { MariSuggestionChips } from "./MariSuggestionChips";
import { resolveChatContextBudget } from "../../lib/professor-mari-context-budget";
import { CapabilityElement } from "../capabilities/CapabilityElement";
import type { PendingSpatialTransitionDraft } from "../../stores/chat.store";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "../ui/Spinner";
import { useComposerPlaceholderFit, useComposerStack } from "../../hooks/use-composer-stack";
import { SlashCommandPopover } from "./composer/SlashCommandPopover";
import { useComposerAttachments } from "./composer/use-composer-attachments";
import { PHONE_LAYOUT_QUERY, useMatchMedia, matchesMediaQuery } from "../../hooks/use-match-media";

const EMPTY_RESPONSE_QUEUE: string[] = [];

type NarrativeDirectorMode = "natural" | "random";

const ROLEPLAY_AGENT_ACTION_BUTTON_CLASS =
  "flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs transition-all disabled:cursor-not-allowed disabled:opacity-50";

const ROLEPLAY_INPUT_RESIZE_IDLE_MS = 150;
const ROLEPLAY_INPUT_DELETE_RESIZE_IDLE_MS = 450;

/**
 * The impersonate draft text each chat's message box last took, so reopening a chat (or this box remounting)
 * does not write a finished draft over the user's edits.
 */
const appliedImpersonateDrafts = new Map<string, string>();

const submittedDrafts = createSubmittedDraftHold({
  get: (chatId) => useChatStore.getState().inputDrafts.get(chatId),
  set: (chatId, text, options) => useChatStore.getState().setInputDraft(chatId, text, options),
  clear: (chatId, options) => useChatStore.getState().clearInputDraft(chatId, options),
});

interface ChatInputProps {
  mode?: "conversation" | "roleplay";
  /** The persona's name, for the picture form's "Me" row; null when the chat has none. */
  personaName?: string | null;
  characterNames?: string[];
  groupResponseOrder?: string;
  chatCharacters?: Array<{
    id: string;
    name: string;
    avatarUrl: string | null;
    avatarCrop?: AvatarCrop | null;
  }>;
  onExpressionChange?: (
    characterId: string,
    expression: string,
    options?: { immediate?: boolean },
  ) => void | Promise<void>;
  onPeekPrompt?: () => void;
  onIllustrate?: (
    prompt?: string,
    messageRange?: [string, string],
    promptTemplateId?: string,
    characterNames?: string[],
  ) => void | Promise<void>;
  onHtml?: (prompt?: string) => void | Promise<void>;
  onRoleplayVideo?: (description?: string) => void | Promise<void>;
  combatAgentEnabled?: boolean;
  onStartEncounter?: () => void;
  interactionsLocked?: boolean;
}

export const ChatInput = memo(function ChatInput({
  mode = "conversation",
  characterNames = [],
  groupResponseOrder,
  chatCharacters,
  onExpressionChange,
  onPeekPrompt,
  onIllustrate,
  onHtml,
  onRoleplayVideo,
  combatAgentEnabled,
  onStartEncounter,
  interactionsLocked = false,
  personaName = null,
}: ChatInputProps) {
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  const [hasInput, setHasInput] = useState(false);
  const [completions, setCompletions] = useState<SlashCommand[]>([]);
  const [selectedCompletion, setSelectedCompletion] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isTranslatingDraft, setIsTranslatingDraft] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const isMobileComposerViewport = useMatchMedia(PHONE_LAYOUT_QUERY);
  // Push Story arms for the next response with an explicit mode picked from
  // the selector that opens on click; null means disarmed.
  const [pushStoryMode, setPushStoryMode] = useState<NarrativeDirectorMode | null>(null);
  const [pushStoryMenuOpen, setPushStoryMenuOpen] = useState(false);
  const pushStoryMenuRef = useRef<HTMLDivElement>(null);
  const [charPickerOpen, setCharPickerOpen] = useState(false);
  const charPickerBtnRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastSendTapAtRef = useRef(0);
  const emojiButtonRef = useRef<HTMLButtonElement>(null);
  const inputBarRef = useRef<HTMLDivElement>(null);
  useComposerStack(inputBarRef, textareaRef);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resizeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resizeFrameRef = useRef(0);
  const heldDeleteKeyRef = useRef(false);
  const heldDeleteDraftRef = useRef<{ chatId: string; text: string } | null>(null);
  const heldDeleteResizeRef = useRef<HTMLTextAreaElement | null>(null);
  const hasInputRef = useRef(false);
  const activeChatId = useChatStore((s) => s.activeChatId);
  const notifyTooLarge = useCallback(
    (fileName: string) => toast.error(localizeUi("ui.chat.chatinput.value1IsTooLargeMax20Mb", { value1: fileName })),
    [localizeUi],
  );
  const {
    attachments,
    isReadingAttachments,
    replaceAttachments,
    removeAttachment,
    restoreAttachmentsAfterFailedSend,
    addFiles,
    fileInputRef,
    handlePaste,
    isDragging,
    handleDrop,
    handleDragOver,
    handleDragLeave,
  } = useComposerAttachments({ activeChatId, localizeUi, notifyTooLarge });
  const pendingSpatialTransition = useChatStore((s) =>
    activeChatId ? (s.pendingSpatialTransitions.get(activeChatId) ?? null) : null,
  );
  const canSubmitSpatialMove = mode === "roleplay" && pendingSpatialTransition?.status === "ready";
  const mariChips = useAgentStore((s) => s.mariChips);
  const mariChipsChatId = useAgentStore((s) => s.mariChipsChatId);
  const professorMariSuggestionsEnabled = useUIStore((s) => s.professorMariSuggestionsEnabled);
  const streamingChatId = useChatStore((s) => s.streamingChatId);
  const isStreamingGlobal = useChatStore((s) => s.isStreaming);
  const isBackgroundIllustration = useChatStore((s) =>
    activeChatId ? s.backgroundIllustrationChatIds.has(activeChatId) : false,
  );
  const hasActiveStream = isStreamingGlobal && streamingChatId === activeChatId;
  const isStreaming = hasActiveStream && !isBackgroundIllustration;
  // Impersonate writing a draft into this chat's message box (not a chat reply).
  const impersonateDraft =
    useImpersonateDraftStore((s) => (activeChatId && mode === "roleplay" ? s.drafts[activeChatId] : undefined)) ?? null;
  const impersonateDraftWriting = impersonateDraft?.status === "writing";
  const showStopButton = isStreaming || impersonateDraftWriting;
  /** The typed text of the slash command now running, which an impersonate draft's Undo gives back. */
  const slashSubmittedTextRef = useRef("");
  const isInputBusy =
    isGenerationSendBlocked({
      streamActive: hasActiveStream,
      agentsProcessing: mode === "roleplay" ? false : interactionsLocked,
      backgroundIllustration: isBackgroundIllustration,
    }) || impersonateDraftWriting;
  const responseQueue = useChatStore((s) =>
    activeChatId ? (s.responseQueues.get(activeChatId) ?? EMPTY_RESPONSE_QUEUE) : EMPTY_RESPONSE_QUEUE,
  );
  const replyDraft = useChatStore((s) =>
    mode === "conversation" && activeChatId ? s.replyDrafts.get(activeChatId) : undefined,
  );
  const setReplyDraft = useChatStore((s) => s.setReplyDraft);
  const setInputDraft = useChatStore((s) => s.setInputDraft);
  const clearInputDraft = useChatStore((s) => s.clearInputDraft);
  const setCurrentInputPresence = useChatStore((s) => s.setCurrentInputPresence);
  const removeFromResponseQueue = useChatStore((s) => s.removeFromResponseQueue);
  const clearResponseQueue = useChatStore((s) => s.clearResponseQueue);
  const activeChat = useChatStore((s) => s.activeChat);
  const { data: linkedConversation } = useChat(mode === "roleplay" ? (activeChat?.connectedChatId ?? null) : null);
  const { data: contextConnections = [] } = useConnections();
  const sidecarMaxContext = useSidecarStore((state) => state.config.contextSize);
  const sidecarUseAsMainDefault = useSidecarStore((state) => state.config.useAsMainDefault && state.modelDownloaded);
  const showContextUsage = useUIStore((s) => s.showContextUsage);
  const chatMetadata = useMemo(() => parseChatMetadata(activeChat?.metadata), [activeChat?.metadata]);
  const { data: installedCapabilities = [] } = useInstalledCapabilityPackages();
  const availableCapabilityIds = useMemo(
    () => new Set(installedCapabilities.filter((item) => item.status === "active").map((item) => item.id)),
    [installedCapabilities],
  );
  // The picture form opens where `/photo` can run (the Illustrator capability installed).
  const canGeneratePicture = matchSlashCommand("/photo", { mode, availableCapabilityIds }) !== null;
  // Generate a picture (the menu's Attach row and /photo): its own form, which attaches the picture it makes.
  const [pictureForm, setPictureForm] = useState<{ chatId: string; description: string } | null>(null);
  if (pictureForm && pictureForm.chatId !== activeChatId) setPictureForm(null);
  const openPictureForm = useCallback(
    (description = "") => {
      if (activeChatId) setPictureForm({ chatId: activeChatId, description });
    },
    [activeChatId],
  );
  const closePictureForm = useCallback(() => setPictureForm(null), []);
  const attachPicture = useCallback(
    async (file: File, gallery: GalleryLink) => (await addFiles([file], gallery)) > 0,
    [addFiles],
  );
  const inactiveCharacterIds = useMemo(
    () =>
      new Set(
        Array.isArray(chatMetadata.inactiveCharacterIds)
          ? chatMetadata.inactiveCharacterIds.filter((id): id is string => typeof id === "string")
          : [],
      ),
    [chatMetadata.inactiveCharacterIds],
  );
  const activeChatCharacters = useMemo(
    () => chatCharacters?.filter((character) => !inactiveCharacterIds.has(character.id)),
    [chatCharacters, inactiveCharacterIds],
  );
  const activeCharacterNames = useMemo(
    () => (activeChatCharacters ? activeChatCharacters.map((character) => character.name) : characterNames),
    [activeChatCharacters, characterNames],
  );
  const overhaulComposer = useOverhaulActive();
  const enterToSendRP = useUIStore((s) => s.enterToSendRP);
  // The send-key hint follows the input, not the width: a keyboard to press Ctrl+Enter on (a computer at any zoom, or
  // a tablet with a keyboard or trackpad) gets it; a touch screen without one keeps its Send button (QC panel 5, X14).
  const hasKeyboard = useHasKeyboard();
  const rpSendHintShown = overhaulComposer && hasKeyboard && !enterToSendRP;
  // The one-time "Enter starts a new line" tip (RpEnterTip): asked for by Enter, closed by a send.
  const [enterTipRequested, setEnterTipRequested] = useState(false);
  const closeEnterTip = useCallback(() => setEnterTipRequested(false), []);
  // A narrow composer (a split view's side, a narrow window) cut the hint mid-word ("Ctrl+Enter to se"): "/ for
  // commands" is left out there (QC panel 3, p6-01), and the send keys too where even they don't fit (p11-17).
  const placeholderFit = useComposerPlaceholderFit(textareaRef);
  const inputPlaceholder = useMemo(() => {
    if (!activeChatId) return t("chat.input.selectChat");
    // One wording per mode on every device (QC panel 5, X14): only "/ for commands" drops out where it doesn't fit.
    const names = activeCharacterNames.length > 0 ? `@${activeCharacterNames.join(", @")}` : "";
    return composerPlaceholder(t, {
      mode: mode === "roleplay" ? "roleplay" : "conversation",
      names,
      sendHint: mode === "roleplay" && rpSendHintShown,
      mod: isApplePlatform() ? "⌘" : "Ctrl",
      narrow: placeholderFit !== "wide" || isMobileComposerViewport,
      tight: placeholderFit === "tight",
    });
  }, [activeCharacterNames, activeChatId, isMobileComposerViewport, mode, placeholderFit, rpSendHintShown, t]);
  // A theme can set its own text with --mari-composer-placeholder (hooks/use-themed-placeholder.ts).
  const themedPlaceholder = useThemedPlaceholder("roleplay", inputPlaceholder);
  const { generate } = useGenerate();
  const { applyToUserInput } = useApplyRegex();
  const enterToSend = useUIStore((s) => s.enterToSendRP);
  const guideGenerations = useUIStore((s) => s.guideGenerations);
  const showQuickRepliesMenu = useUIStore((s) => s.showQuickRepliesMenu);
  const showQuickReplyPostOnly = useUIStore((s) => s.showQuickReplyPostOnly);
  const showQuickReplyGuide = useUIStore((s) => s.showQuickReplyGuide);
  const showQuickReplyImpersonate = useUIStore((s) => s.showQuickReplyImpersonate);
  const impersonateResult = useUIStore((s) => s.impersonateResult);
  const customQuickReplies = useUIStore((s) => s.customQuickReplies);
  const speechToTextEnabled = useUIStore((s) => s.speechToTextEnabled);
  const quoteFormat = useUIStore((s) => s.quoteFormat);
  const createMessage = useCreateMessage(activeChatId);
  const commitSpatialOwnerTurn = useCommitSpatialOwnerTurn();
  const deleteMessage = useDeleteMessage(activeChatId);
  const updateMessageExtra = useUpdateMessageExtra(activeChatId);
  const qc = useQueryClient();
  const activeAgentIds = useMemo(
    () =>
      Array.isArray(chatMetadata.activeAgentIds)
        ? chatMetadata.activeAgentIds.filter((id): id is string => typeof id === "string")
        : [],
    [chatMetadata.activeAgentIds],
  );
  const narrativeDirectorActive =
    mode === "roleplay" && chatMetadata.enableAgents === true && activeAgentIds.includes("director");
  const hierarchicalMapsActive =
    mode === "roleplay" && chatMetadata.enableAgents === true && activeAgentIds.includes("hierarchical-maps");
  const combatActionActive =
    mode === "roleplay" && combatAgentEnabled === true && typeof onStartEncounter === "function";
  const showRoleplayAgentActions = narrativeDirectorActive || combatActionActive;
  const consumeNarrativeDirectorMode = useCallback((): NarrativeDirectorMode | undefined => {
    if (!pushStoryMode || !narrativeDirectorActive) return undefined;
    setPushStoryMode(null);
    return pushStoryMode;
  }, [narrativeDirectorActive, pushStoryMode]);
  const generateWithNarrativeDirector = useCallback(
    (params: Parameters<typeof generate>[0]) => {
      const directorMode = consumeNarrativeDirectorMode();
      if (!directorMode) return generate(params);
      // Re-arm the chosen mode if the push never reaches a response, so a
      // failed generation does not silently swallow the user's selection.
      return generate({ ...params, narrativeDirectorMode: directorMode }).catch((error) => {
        setPushStoryMode((current) => current ?? directorMode);
        throw error;
      });
    },
    [consumeNarrativeDirectorMode, generate],
  );

  const syncInputState = useCallback(
    (value: string) => {
      // Any change to the box (typing, sending, an insert) dismisses a command's feedback. A menu row runs its command
      // without touching the box, so its feedback shows beside your draft.
      setFeedback((current) => (current === null ? current : null));
      const nextHasInput = /\S/u.test(value);
      updateCurrentInputSnapshot(value);
      if (hasInputRef.current === nextHasInput) return;
      hasInputRef.current = nextHasInput;
      setHasInput(nextHasInput);
      setCurrentInputPresence(nextHasInput);
    },
    [setCurrentInputPresence],
  );

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || !isMobileComposerViewport || mode !== "roleplay") return;
    // iOS can chain a textarea's boundary drag into the keyboard's root
    // scroll area even when html/body disallow overscroll. Keep inner text
    // scrolling, selection, and multi-touch gestures native.
    let previousY = 0;
    const start = (event: TouchEvent) => {
      previousY = event.touches[0]?.clientY ?? 0;
    };
    const move = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const y = event.touches[0]!.clientY;
      const delta = y - previousY;
      previousY = y;
      if (textarea.selectionStart !== textarea.selectionEnd) return;
      const atTop = textarea.scrollTop <= 0;
      const atBottom = textarea.scrollTop + textarea.clientHeight >= textarea.scrollHeight - 1;
      if ((delta > 0 && atTop) || (delta < 0 && atBottom)) event.preventDefault();
    };
    textarea.addEventListener("touchstart", start, { passive: true });
    textarea.addEventListener("touchmove", move, { passive: false });
    return () => {
      textarea.removeEventListener("touchstart", start);
      textarea.removeEventListener("touchmove", move);
    };
  }, [isMobileComposerViewport, mode]);

  const insertTextAtCursor = useCallback(
    (text: string) => {
      const el = textareaRef.current;
      if (!el || !activeChatId) return;
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? start;
      const nextValue = `${el.value.slice(0, start)}${text}${el.value.slice(end)}`;
      const cursor = start + text.length;
      el.value = nextValue;
      el.selectionStart = el.selectionEnd = cursor;
      resizeChatInputTextarea(el);
      syncInputState(nextValue);
      // A save the last keystroke queued would land after this one and put the old text back.
      if (draftTimerRef.current) {
        clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
      }
      setInputDraft(activeChatId, nextValue);
      el.focus();
    },
    [activeChatId, setInputDraft, syncInputState],
  );

  useEffect(() => {
    const handleCardAssetInsert = (event: Event) => {
      const detail = (event as CustomEvent<CardAssetInsertDetail>).detail;
      if (!detail?.markdown) return;
      if (detail.chatId && detail.chatId !== activeChatId) return;
      insertTextAtCursor(detail.markdown);
    };

    window.addEventListener(CARD_ASSET_INSERT_EVENT, handleCardAssetInsert);
    return () => window.removeEventListener(CARD_ASSET_INSERT_EVENT, handleCardAssetInsert);
  }, [activeChatId, insertTextAtCursor]);

  // Restore draft when mounting or switching chats
  const prevChatIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (prevChatIdRef.current !== activeChatId) {
      heldDeleteKeyRef.current = false;
      heldDeleteDraftRef.current = null;
      heldDeleteResizeRef.current = null;
      // Save draft from the previous chat before switching
      if (prevChatIdRef.current && textareaRef.current) {
        const prevText = textareaRef.current.value;
        if (prevText.trim()) {
          setInputDraft(prevChatIdRef.current, prevText);
        } else {
          submittedDrafts.storeEmpty(prevChatIdRef.current);
        }
      }
      prevChatIdRef.current = activeChatId;
    }
    // Restore draft for the new active chat
    if (activeChatId && textareaRef.current) {
      const storedDraft = useChatStore.getState().inputDrafts.get(activeChatId) ?? "";
      const draft = submittedDrafts.shownDraft(activeChatId, storedDraft);
      textareaRef.current.value = draft;
      syncInputState(draft);
      resizeChatInputTextarea(textareaRef.current);
    }
  }, [activeChatId, setInputDraft, clearInputDraft, syncInputState]);

  // An impersonate draft writes into the box as it streams, and lands there when done. A finished draft is put in
  // once; after that the box is the user's to edit.
  const impersonateDraftText = impersonateDraft?.text ?? null;
  const impersonateDraftStatus = impersonateDraft?.status ?? null;
  useEffect(() => {
    if (!activeChatId) return;
    if (!impersonateDraftStatus || impersonateDraftText === null) {
      const wasWriting = appliedImpersonateDrafts.get(activeChatId)?.startsWith("writing\u0000") ?? false;
      appliedImpersonateDrafts.delete(activeChatId);
      // It ended with nothing written (a failure before the first word): the box gets back what it had.
      const el = textareaRef.current;
      if (wasWriting && el) {
        const restored = useChatStore.getState().inputDrafts.get(activeChatId) ?? "";
        if (el.value !== restored) {
          el.value = restored;
          resizeChatInputTextarea(el);
          syncInputState(restored);
        }
      }
      return;
    }
    const key = `${impersonateDraftStatus}\u0000${impersonateDraftText}`;
    if (appliedImpersonateDrafts.get(activeChatId) === key) return;
    appliedImpersonateDrafts.set(activeChatId, key);
    const el = textareaRef.current;
    if (!el) return;
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    if (el.value !== impersonateDraftText) {
      el.value = impersonateDraftText;
      resizeChatInputTextarea(el);
      syncInputState(impersonateDraftText);
    }
    // Follow the text as it is written.
    if (impersonateDraftStatus === "writing") el.scrollTop = el.scrollHeight;
  }, [activeChatId, impersonateDraftStatus, impersonateDraftText, syncInputState]);

  // Save draft when component unmounts (e.g. navigating to editor)
  useEffect(() => {
    const textarea = textareaRef.current;
    const chatId = useChatStore.getState().activeChatId;
    return () => {
      // Cancel pending debounce timers; the flush below saves the typing they held.
      const edited = draftTimerRef.current !== null;
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
      if (resizeTimerRef.current) clearTimeout(resizeTimerRef.current);
      if (resizeFrameRef.current) cancelAnimationFrame(resizeFrameRef.current);
      heldDeleteKeyRef.current = false;
      heldDeleteDraftRef.current = null;
      heldDeleteResizeRef.current = null;
      // Flush draft synchronously
      if (chatId && textarea) {
        const text = textarea.value;
        if (text.trim()) {
          useChatStore.getState().setInputDraft(chatId, text, { edited });
        } else {
          submittedDrafts.storeEmpty(chatId, { edited });
        }
      }
    };
  }, []);

  // Flush immediately when the page is being closed or discarded.
  useEffect(() => {
    const flushDraft = () => {
      const edited = draftTimerRef.current !== null;
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
      const chatId = useChatStore.getState().activeChatId;
      const text = textareaRef.current?.value ?? "";
      if (!chatId) return;
      if (text.trim()) {
        useChatStore.getState().setInputDraft(chatId, text, { edited });
      } else {
        submittedDrafts.storeEmpty(chatId, { edited });
      }
    };
    window.addEventListener("pagehide", flushDraft);
    return () => window.removeEventListener("pagehide", flushDraft);
  }, []);

  // Reactively derive the last message's role from the query cache.
  // Read directly from the cache to avoid creating a useQuery observer that
  // conflicts with the useInfiniteQuery observer in useChatMessages (mixing
  // useQuery and useInfiniteQuery on the same query key corrupts query state).
  // Subscribe to cache updates for the active chat so the send button enables
  // as soon as messages land (e.g. right after branching) without needing the
  // user to type to trigger a re-render.
  const [, bumpMessagesTick] = useState(0);
  useEffect(() => {
    if (!activeChatId) return;
    const targetKey = JSON.stringify(chatKeys.messages(activeChatId));
    return qc.getQueryCache().subscribe((event) => {
      if (event.type === "updated" && JSON.stringify(event.query.queryKey) === targetKey) {
        bumpMessagesTick((n) => n + 1);
      }
    });
  }, [activeChatId, qc]);
  const messagesData = qc.getQueryData<InfiniteData<Message[]>>(chatKeys.messages(activeChatId ?? ""));
  const contextMessages = useMemo(() => [...(messagesData?.pages ?? [])].reverse().flat(), [messagesData]);
  const contextBudget = useMemo(
    () => resolveChatContextBudget(contextMessages, activeChat?.connectionId, contextConnections, sidecarMaxContext),
    [activeChat?.connectionId, contextConnections, contextMessages, sidecarMaxContext],
  );
  const isProfessorMariChat = activeChatCharacters?.some((character) => character.id === PROFESSOR_MARI_ID) ?? false;
  const hasMessages = (messagesData?.pages ?? []).some((page) => page.length > 0);
  const visibleMariChips =
    isProfessorMariChat && professorMariSuggestionsEnabled
      ? mariChipsChatId === activeChatId && mariChips.length > 0
        ? mariChips
        : !hasMessages
          ? MARI_STARTER_CHIPS
          : []
      : [];

  const mariPlan = useAgentStore((s) => s.mariPlan);
  const mariPlanChatId = useAgentStore((s) => s.mariPlanChatId);
  const mariPlanCursor = useAgentStore((s) => s.mariPlanCursor);
  const recordMariPlanAnswer = useAgentStore((s) => s.recordMariPlanAnswer);
  const clearMariPlan = useAgentStore((s) => s.clearMariPlan);
  const activeGuidedPlan = professorMariSuggestionsEnabled && mariPlanChatId === activeChatId ? mariPlan : null;
  const guidedPlanStep = activeGuidedPlan ? (activeGuidedPlan[mariPlanCursor] ?? null) : null;
  const chipRowChips = guidedPlanStep ? guidedPlanStep.chips : visibleMariChips;
  const chipRowHint = guidedPlanStep
    ? t("ui.chat.chatinput.planStepHint", { question: guidedPlanStep.question })
    : chipRowChips.length > 0
      ? t("ui.chat.chatinput.suggestionsHint")
      : null;

  const handleMariChipSelect = useCallback(
    (chip: MariSuggestionChip) => {
      if (guidedPlanStep) {
        const result = recordMariPlanAnswer(guidedPlanStep.fieldKey, chip.prompt);
        if (result === "complete") {
          const answers = useAgentStore.getState().mariPlanAnswers;
          const summary = Object.entries(answers)
            .map(([key, value]) => `${key}: ${value}`)
            .join("; ");
          clearMariPlan();
          const el = textareaRef.current;
          if (el && activeChatId) {
            const text = `Create it - ${summary}`;
            el.value = text;
            resizeChatInputTextarea(el);
            syncInputState(text);
            setInputDraft(activeChatId, text);
            el.focus();
          }
        }
        return;
      }
      const el = textareaRef.current;
      if (!el || !activeChatId) return;
      const current = el.value;
      const next = current.trim() ? `${current.trimEnd()} ${chip.prompt}` : chip.prompt;
      el.value = next;
      resizeChatInputTextarea(el);
      syncInputState(next);
      setInputDraft(activeChatId, next);
      el.focus();
    },
    [activeChatId, setInputDraft, syncInputState, guidedPlanStep, recordMariPlanAnswer, clearMariPlan],
  );
  const lastMessage = useMemo(() => {
    const firstPage = messagesData?.pages?.[0];
    return firstPage?.[firstPage.length - 1] ?? null;
  }, [messagesData]);
  const latestAssistantMessage = useMemo(() => {
    for (const page of messagesData?.pages ?? []) {
      for (let i = page.length - 1; i >= 0; i--) {
        const message = page[i];
        if (message?.role === "assistant") return message;
      }
    }
    return null;
  }, [messagesData]);
  const lastMessageRole = lastMessage?.role ?? null;

  const canRetry = !isInputBusy && lastMessageRole === "user";
  const canContinue =
    !isInputBusy && mode === "roleplay" && groupResponseOrder !== "manual" && lastMessageRole === "assistant";
  const hasPendingAttachments = isReadingAttachments || attachments.length > 0;
  const requiresManualGuideTarget = groupResponseOrder === "manual" && activeCharacterNames.length > 1;
  const inputBusyReason = isInputBusy
    ? isStreaming || impersonateDraftWriting
      ? t("ui.chat.chatinput.waitForTheCurrentStreamToFinish")
      : t("ui.chat.chatinput.waitForAgentsToFinish")
    : null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length || !activeChatId) return;

    void addFiles(files);
    e.target.value = "";
  };

  // Get the current textarea value (always from the DOM directly)
  const getValue = () => textareaRef.current?.value ?? "";

  const prepareUserMessage = useCallback(
    async (text: string, onTranslationError: () => void) => {
      const chat = useChatStore.getState().activeChat;
      // Only typed macros wait for the lists, so a plain message never waits on a slow first load.
      // ponytail: a macro that a regex script or translation adds still falls back to "User" on that
      // first load; also check the chat's regex replacements here if that case ever matters.
      if (text.includes("{{")) await ensureCharacterAndPersonaLists(qc);
      return prepareUserInputMessage(text, {
        chat,
        characters: qc.getQueryData<Array<{ id: string; data: unknown }>>(characterKeys.list()),
        personas: qc.getQueryData<Persona[]>(characterKeys.personas),
        applyToUserInput,
        onTranslationError: async (error) => {
          if (!(await translationHeldBack(error, { automatic: true }))) onTranslationError();
        },
      });
    },
    [applyToUserInput, qc],
  );

  const buildContext = useCallback((): SlashCommandContext | null => {
    if (!activeChatId) return null;
    return {
      chatId: activeChatId,
      mode,
      generate: (params) =>
        generateWithNarrativeDirector({
          ...params,
          ...(params.impersonate && canSubmitSpatialMove && pendingSpatialTransition
            ? { pendingSpatialTransition: pendingSpatialTransition.transition }
            : {}),
        }),
      ...(mode === "roleplay"
        ? {
            sendPersonaDm: async (input: { characterId?: string; message: string; private: boolean }) => {
              const sent = await api.post<{
                chatId: string;
                created: boolean;
                replyFor: string | null;
                outOfCharacter: boolean;
              }>(`/chats/${activeChatId}/persona-dm`, input);
              for (const chatId of [activeChatId, sent.chatId]) {
                void qc.invalidateQueries({ queryKey: chatKeys.messages(chatId) });
                void qc.invalidateQueries({ queryKey: chatKeys.messageCount(chatId) });
              }
              if (sent.created) void qc.invalidateQueries({ queryKey: chatKeys.list() });
              // The reply comes in the background, as a DM does; the Roleplay itself does not reply (#10937). A chat
              // still answering an earlier text would refuse this one, and its prompt was built before this text, so
              // wait until it is free (as generate itself judges it), then ask once. Texts sent in a row queue up
              // this way, and a reply you Stop stays stopped.
              const busy = () => {
                const state = useChatStore.getState();
                return isGenerationStartBlocked({
                  activeController: state.abortControllers.has(sent.chatId),
                  backgroundIllustration: state.backgroundIllustrationChatIds.has(sent.chatId),
                });
              };
              const reply = async () => {
                while (busy()) {
                  await new Promise<void>((resolve) => {
                    const unsubscribe = useChatStore.subscribe(() => {
                      if (busy()) return;
                      unsubscribe();
                      resolve();
                    });
                  });
                }
                await generate({
                  chatId: sent.chatId,
                  connectionId: null,
                  // A text from the story is answered on the story's time, not the real-time schedule (#10980). Talk
                  // in an out-of-character chat is answered like any message there.
                  ...(sent.outOfCharacter ? {} : { skipPresenceDelay: true, presenceBypass: "story" as const }),
                  ...(sent.replyFor ? { forCharacterId: sent.replyFor } : {}),
                });
              };
              void reply().catch(() => undefined);
              return sent;
            },
            impersonateDraft: (direction: string) => {
              // A refused start (busy chat) writes no draft, so the typed command comes back like a failed run.
              const previous = getImpersonateDraft(activeChatId);
              void startImpersonateDraft({ chatId: activeChatId, direction, before: slashSubmittedTextRef.current });
              const started = getImpersonateDraft(activeChatId);
              return started !== null && started !== previous;
            },
          }
        : {}),
      createMessage: async (data) => {
        await createMessage.mutateAsync(data);
        requestChatScrollToBottom({ chatId: activeChatId, behavior: "auto" });
      },
      prepareUserMessage: (text) =>
        prepareUserMessage(text, () =>
          toast.error(localizeUi("ui.chat.chatinput.failedToTranslateMessagePostingOriginal")),
        ),
      invalidate: (linkedChatIds = []) => {
        invalidateChatRecords(qc, [activeChatId]);
        for (const chatId of [activeChatId, ...linkedChatIds]) invalidateChatMessages(qc, chatId);
      },
      invalidateCharacter: (characterId) => qc.invalidateQueries({ queryKey: characterKeys.detail(characterId) }),
      dismissFeedback: (text) => setFeedback((current) => (current === text ? null : current)),
      characterNames: activeCharacterNames,
      characters: activeChatCharacters,
      requiresManualGuideTarget,
      removeQueuedResponse: (characterId) => removeFromResponseQueue(activeChatId, characterId),
      latestAssistantMessageId: latestAssistantMessage?.id ?? null,
      lastMessageRole,
      setSpriteExpression: onExpressionChange
        ? (characterId, expression) => onExpressionChange(characterId, expression, { immediate: true })
        : undefined,
      illustrate: onIllustrate,
      persona: personaName ? { name: personaName } : null,
      html: onHtml,
      picture: openPictureForm,
      roleplayVideo: onRoleplayVideo,
      peekPrompt: onPeekPrompt,
      availableCapabilityIds,
    };
  }, [
    activeChatId,
    generate,
    openPictureForm,
    mode,
    generateWithNarrativeDirector,
    createMessage,
    prepareUserMessage,
    localizeUi,
    activeCharacterNames,
    activeChatCharacters,
    canSubmitSpatialMove,
    requiresManualGuideTarget,
    removeFromResponseQueue,
    latestAssistantMessage,
    lastMessageRole,
    onExpressionChange,
    onIllustrate,
    personaName,
    onHtml,
    onRoleplayVideo,
    onPeekPrompt,
    availableCapabilityIds,
    pendingSpatialTransition,
    qc,
  ]);

  const handlePushStoryClick = useCallback(() => {
    if (!narrativeDirectorActive || isInputBusy) return;
    if (pushStoryMode) {
      setPushStoryMode(null);
      setPushStoryMenuOpen(false);
      toast.info(localizeUi("ui.chat.chatinput.pushStoryDisarmed"));
      return;
    }
    setPushStoryMenuOpen((open) => !open);
  }, [isInputBusy, narrativeDirectorActive, pushStoryMode, localizeUi]);

  const handleArmPushStory = useCallback(
    (mode: NarrativeDirectorMode) => {
      setPushStoryMode(mode);
      setPushStoryMenuOpen(false);
      toast.success(
        localizeUi("ui.chat.chatinput.theNextTimeACharacterRespondsTheyWillPush", {
          value1:
            mode === "random"
              ? localizeUi("ui.chat.chatinput.randomly_4f73f1a")
              : localizeUi("ui.chat.chatinput.naturally_be60af6"),
        }),
      );
    },
    [localizeUi],
  );

  // Dismiss the Push Story mode selector on outside click or Escape.
  useDismiss(pushStoryMenuRef, pushStoryMenuOpen, () => setPushStoryMenuOpen(false));

  const handleSend = useCallback(async () => {
    const raw = getValue();
    if (!activeChatId || isInputBusy) return;
    setEnterTipRequested(false);
    if (isReadingAttachments) {
      toast.info(localizeUi("ui.chat.chatinput.stillReadingAttachedFilesSendWillBeReadyIn"));
      return;
    }
    // Cancel pending draft debounce so clearInputDraft isn't overwritten
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = null;

    const hasText = raw.trim().length > 0;
    const hasFiles = attachments.length > 0;

    // If input is empty, check if we should retry or continue
    if (!hasText && !hasFiles && !canSubmitSpatialMove) {
      // Manual mode: no auto-retry/continue — use the character picker instead
      if (groupResponseOrder === "manual") return;
      const queuedCharacterId = groupResponseOrder === "smart" ? responseQueue[0] : null;
      if (queuedCharacterId) {
        removeFromResponseQueue(activeChatId, queuedCharacterId);
        try {
          await generateWithNarrativeDirector({
            chatId: activeChatId,
            connectionId: null,
            forCharacterId: queuedCharacterId,
          });
        } catch (error) {
          const msg = error instanceof Error ? error.message : t("ui.game.gamenarration.generationFailed");
          toast.error(msg);
        }
        return;
      }
      const cached = qc.getQueryData<InfiniteData<Message[]>>(chatKeys.messages(activeChatId));
      const firstPage = cached?.pages?.[0];
      const lastMsg = firstPage?.[firstPage.length - 1];
      if (lastMsg?.role === "user" || (mode === "roleplay" && lastMsg?.role === "assistant")) {
        // User-tail retries and assistant-tail empty sends both create a new reply.
        // Appending onto the previous assistant message remains explicit via /continue.
        try {
          await generateWithNarrativeDirector({
            chatId: activeChatId,
            connectionId: null,
          });
        } catch (error) {
          const msg = error instanceof Error ? error.message : t("ui.game.gamenarration.generationFailed");
          toast.error(msg);
        }
      }
      return;
    }

    const normalized = formatTextQuotes(raw.trim(), quoteFormat);

    if (isPromptPreviewMacro(normalized)) {
      if (textareaRef.current) {
        textareaRef.current.value = "";
        textareaRef.current.style.height = "auto";
      }
      syncInputState("");
      setCompletions([]);
      replaceAttachments([]);
      clearInputDraft(activeChatId);
      onPeekPrompt?.();
      return;
    }

    const match = matchSlashCommand(normalized, { mode, availableCapabilityIds });
    if (match) {
      const ctx = buildContext();
      if (!ctx) return;
      // A command typed over a draft replaces it.
      forgetImpersonateDraft(activeChatId);

      const submittedDraft = textareaRef.current?.value ?? "";
      slashSubmittedTextRef.current = submittedDraft;
      const submittedHeight = textareaRef.current?.style.height ?? "auto";
      // A command that keeps attachments leaves them in place, so a failure has none to put back.
      const keepsAttachments = match.command.keepsAttachments === true;
      const submittedAttachments = keepsAttachments ? [] : attachments;
      const submittedCompletions = completions;
      if (textareaRef.current) {
        textareaRef.current.value = "";
        textareaRef.current.style.height = "auto";
      }
      syncInputState("");
      setCompletions([]);
      if (!keepsAttachments) replaceAttachments([]);

      const restoreSubmittedDraft = () => {
        const activeChatIdAfterFailure = useChatStore.getState().activeChatId;
        const currentValue = textareaRef.current?.value ?? "";
        const canRestoreVisibleDraft = activeChatIdAfterFailure === activeChatId && currentValue.length === 0;
        if (canRestoreVisibleDraft && textareaRef.current) {
          textareaRef.current.value = submittedDraft;
          textareaRef.current.style.height = submittedHeight;
          syncInputState(submittedDraft);
          setCompletions(submittedCompletions);
        }
        restoreAttachmentsAfterFailedSend(activeChatId, submittedAttachments);
        if (submittedDraft && (canRestoreVisibleDraft || activeChatIdAfterFailure !== activeChatId)) {
          setInputDraft(activeChatId, submittedDraft);
        }
      };

      try {
        const result = await runHeldSlashCommand({
          drafts: submittedDrafts,
          chatId: activeChatId,
          text: submittedDraft,
          ctx,
          execute: (trackedCtx) =>
            match.command.execute(
              match.args,
              withComposerReplyAndAttachments(trackedCtx, { replyTo: replyDraft, attachments: submittedAttachments }),
            ),
          restore: restoreSubmittedDraft,
        });
        if (result.feedback) {
          setFeedback(result.feedback);
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : t("ui.chat.chatinput.commandFailed");
        toast.error(msg);
      }
      return;
    }

    // A chat without its own connection follows Main; only block when there is no Main either.
    const chat = useChatStore.getState().activeChat;
    if (
      chat &&
      !chat.connectionId &&
      !sidecarUseAsMainDefault &&
      !(contextConnections as Array<{ isDefault?: unknown }>).some((connection) =>
        isConnectionFlagTrue(connection.isDefault),
      )
    ) {
      toast.error(localizeUi("ui.chat.chatinput.itLooksLikeYouHavenTConnectedAnyModel"));
      return;
    }
    // A sent impersonate draft is the user's own message now; a Send that fails gives Redo and Undo back.
    const sentImpersonateDraft = getImpersonateDraft(activeChatId);
    forgetImpersonateDraft(activeChatId);

    const submittingChatId = activeChatId;
    const submittedDraft = textareaRef.current?.value ?? "";
    const submittedHeight = textareaRef.current?.style.height ?? "auto";
    const submittedAttachments = attachments;
    const submittedCompletions = completions;

    const message = await prepareUserMessage(normalized, () =>
      toast.error(localizeUi("ui.chat.chatinput.failedToTranslateMessageSendingOriginal")),
    );
    // A draft started while the message was being prepared owns the box now; it is left in place.
    const composerTakenByNewerDraft = getImpersonateDraft(submittingChatId) !== null;
    const restoreSubmittedDraft = () => {
      if (replyDraft && !useChatStore.getState().replyDrafts.has(submittingChatId))
        setReplyDraft(submittingChatId, replyDraft);
      const activeChatIdAfterFailure = useChatStore.getState().activeChatId;
      const currentValue = textareaRef.current?.value ?? "";
      // A newer impersonate draft started while this was sending owns the box; it is not overwritten.
      const replacedByNewerDraft = getImpersonateDraft(submittingChatId) !== null;
      const canRestoreVisibleDraft =
        activeChatIdAfterFailure === submittingChatId && currentValue.length === 0 && !replacedByNewerDraft;
      if (canRestoreVisibleDraft && textareaRef.current) {
        textareaRef.current.value = submittedDraft;
        textareaRef.current.style.height = submittedHeight;
        syncInputState(submittedDraft);
        setCompletions(submittedCompletions);
      }
      // The files come back whenever this chat is still open, even when newer text owns the box.
      restoreAttachmentsAfterFailedSend(submittingChatId, submittedAttachments);
      if (
        submittedDraft &&
        !replacedByNewerDraft &&
        (canRestoreVisibleDraft || activeChatIdAfterFailure !== submittingChatId)
      ) {
        setInputDraft(submittingChatId, submittedDraft);
        // The box holds what was sent, edits included, so that is the draft's text now.
        if (sentImpersonateDraft?.status === "ready")
          restoreImpersonateDraft(submittingChatId, { ...sentImpersonateDraft, text: submittedDraft });
      }
    };

    if (!composerTakenByNewerDraft) {
      if (textareaRef.current) {
        textareaRef.current.value = "";
        textareaRef.current.style.height = "auto";
      }
      syncInputState("");
      setCompletions([]);
    }
    const pendingAttachments = toPersistedAttachments(attachments);
    replaceAttachments([]);
    if (!composerTakenByNewerDraft) clearInputDraft(activeChatId);
    clearResponseQueue(activeChatId);
    setReplyDraft(activeChatId, null);

    // Manual mode: only create the user message, no auto-generation
    if (groupResponseOrder === "manual") {
      try {
        if (canSubmitSpatialMove && pendingSpatialTransition) {
          const committed = await commitSpatialOwnerTurn.mutateAsync({
            chatId: activeChatId,
            content: message,
            transition: pendingSpatialTransition.transition,
            ...(pendingAttachments.length ? { attachments: pendingAttachments } : {}),
          });
          if (replyDraft)
            await updateMessageExtra.mutateAsync({ messageId: committed.message.id, extra: { replyTo: replyDraft } });
          requestChatScrollToBottom({ chatId: activeChatId, behavior: "auto" });
          return;
        }
      } catch (error) {
        // A spatial turn is not rolled back: deleting its message would not undo the move.
        restoreSubmittedDraft();
        const msg = error instanceof Error ? error.message : t("chat.reply.sendFailed");
        toast.error(msg);
        return;
      }
      const posted = await createUserMessageWithRollback({
        create: () =>
          createMessage.mutateAsync({
            role: "user",
            content: message,
            characterId: null,
            ...(replyDraft ? { extra: { replyTo: replyDraft } } : {}),
          }),
        attachments: pendingAttachments,
        saveAttachments: (messageId, attachments) =>
          updateMessageExtra.mutateAsync({ messageId, extra: { attachments } }),
        remove: (messageId) => deleteMessage.mutateAsync({ messageId, skipTrash: true }),
      });
      if (posted.ok) {
        requestChatScrollToBottom({ chatId: activeChatId, behavior: "auto" });
        return;
      }
      restoreSubmittedDraft();
      const msg = posted.error instanceof Error ? posted.error.message : t("chat.reply.sendFailed");
      toast.error(
        posted.rollbackFailed
          ? localizeUi("ui.chat.chatinput.value1ThePartialMessageMayNeedToBeRemoved", { value1: msg })
          : msg,
      );
      return;
    }

    try {
      const succeeded = await generateWithNarrativeDirector({
        chatId: activeChatId,
        connectionId: null,
        userMessage: message,
        ...(replyDraft ? { replyTo: replyDraft } : {}),
        ...(pendingAttachments.length ? { attachments: pendingAttachments } : {}),
        ...(canSubmitSpatialMove && pendingSpatialTransition
          ? { pendingSpatialTransition: pendingSpatialTransition.transition }
          : {}),
      });
      if (succeeded === false) {
        restoreSubmittedDraft();
      }
    } catch (error) {
      restoreSubmittedDraft();
      const msg = error instanceof Error ? error.message : t("ui.game.gamenarration.generationFailed");
      toast.error(msg);
      console.error("[chat-input] Send failed:", error);
    }
  }, [
    contextConnections,
    sidecarUseAsMainDefault,
    activeChatId,
    mode,
    isInputBusy,
    generateWithNarrativeDirector,
    prepareUserMessage,
    buildContext,
    qc,
    clearInputDraft,
    attachments,
    isReadingAttachments,
    groupResponseOrder,
    responseQueue,
    removeFromResponseQueue,
    clearResponseQueue,
    createMessage,
    commitSpatialOwnerTurn,
    updateMessageExtra,
    syncInputState,
    replaceAttachments,
    deleteMessage,
    restoreAttachmentsAfterFailedSend,
    setInputDraft,
    completions,
    onPeekPrompt,
    quoteFormat,
    replyDraft,
    setReplyDraft,
    canSubmitSpatialMove,
    pendingSpatialTransition,
    availableCapabilityIds,
    localizeUi,
    t,
  ]);

  const runQuickSlashCommand = useCallback(
    async (commandLine: string, fallbackError: string, options?: { keepDraft?: boolean }) => {
      if (!activeChatId) return;
      const submittingChatId = activeChatId;
      const match = matchSlashCommand(commandLine, { mode, availableCapabilityIds });
      const ctx = buildContext();
      if (!match || !ctx) return;
      // A menu row runs a command of its own: what you typed stays in the box.
      if (options?.keepDraft) {
        // An impersonate draft lands in the box over what is typed there, and Undo gives that text back.
        slashSubmittedTextRef.current = textareaRef.current?.value ?? "";
        // Speak as takes the files in the box with it, as typed /as does; a failure puts them back.
        const takenFiles = match.command.takesComposerFiles ? attachments : null;
        if (takenFiles?.length) replaceAttachments([]);
        try {
          const result = await match.command.execute(
            match.args,
            takenFiles ? withComposerReplyAndAttachments(ctx, { replyTo: replyDraft, attachments: takenFiles }) : ctx,
          );
          if (result.feedback) setFeedback(result.feedback);
        } catch (error) {
          if (takenFiles?.length) restoreAttachmentsAfterFailedSend(activeChatId, takenFiles);
          toastError(error, fallbackError);
          return false;
        }
        return true;
      }

      const previousDraft = textareaRef.current?.value ?? "";
      slashSubmittedTextRef.current = previousDraft;
      const previousHeight = textareaRef.current?.style.height ?? "auto";
      const previousCompletions = completions;
      const restoreSubmittedDraft = () => {
        const currentValue = textareaRef.current?.value ?? "";
        const canRestoreVisibleDraft =
          useChatStore.getState().activeChatId === submittingChatId && currentValue.length === 0;
        if (canRestoreVisibleDraft && textareaRef.current) {
          textareaRef.current.value = previousDraft;
          textareaRef.current.style.height = previousHeight;
          syncInputState(previousDraft);
          setCompletions(previousCompletions);
        }
        if (previousDraft && (canRestoreVisibleDraft || useChatStore.getState().activeChatId !== submittingChatId)) {
          setInputDraft(submittingChatId, previousDraft);
        }
      };
      if (draftTimerRef.current) {
        clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
      }
      if (textareaRef.current) {
        textareaRef.current.value = "";
        textareaRef.current.style.height = "auto";
      }
      syncInputState("");
      setCompletions([]);

      try {
        const result = await runHeldSlashCommand({
          drafts: submittedDrafts,
          chatId: submittingChatId,
          text: previousDraft,
          ctx,
          execute: (trackedCtx) => match.command.execute(match.args, trackedCtx),
          restore: restoreSubmittedDraft,
        });
        if (result.feedback) {
          setFeedback(result.feedback);
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : fallbackError;
        toast.error(msg);
      }
    },
    [
      activeChatId,
      attachments,
      availableCapabilityIds,
      buildContext,
      completions,
      mode,
      replaceAttachments,
      replyDraft,
      restoreAttachmentsAfterFailedSend,
      setInputDraft,
      syncInputState,
    ],
  );

  // A menu row that needs details opens its form, which runs the line it builds as a typed command would, with what
  // you typed left in the box. A chat switch closes it: the form belongs to the chat it was opened in.
  const [commandForm, setCommandForm] = useState<{ chatId: string; command: string } | null>(null);
  if (commandForm && commandForm.chatId !== activeChatId) setCommandForm(null);
  const openCommandForm = useCallback(
    (command: string) => {
      if (activeChatId) setCommandForm({ chatId: activeChatId, command });
    },
    [activeChatId],
  );
  const closeCommandForm = useCallback(() => setCommandForm(null), []);
  const runCommandFormLine = useCallback(
    (commandLine: string) => runQuickSlashCommand(commandLine, t("chat.input.menu.commandFailed"), { keepDraft: true }),
    [runQuickSlashCommand, t],
  );

  const composerMenuSections = useMemo(
    () =>
      buildComposerMenuSections({
        mode,
        canRun: (command) => matchSlashCommand(`/${command}`, { mode, availableCapabilityIds }) !== null,
        t,
        run: (commandLine) =>
          void runQuickSlashCommand(commandLine, t("chat.input.menu.commandFailed"), { keepDraft: true }),
        openForm: openCommandForm,
      }),
    [availableCapabilityIds, mode, openCommandForm, runQuickSlashCommand, t],
  );

  const handleImpersonateQuickButton = useCallback(
    async (result: "post" | "draft") => {
      if (!activeChatId || isInputBusy) return;
      if (hasPendingAttachments) {
        toast.info(localizeUi("ui.chat.chatinput.clearOrSendAttachmentsBeforeUsingQuickImpersonate"));
        return;
      }
      const typed = textareaRef.current?.value ?? "";
      const text = typed.trim();
      if (result === "draft") {
        // The typed text is the direction; an empty box lets the model choose.
        if (draftTimerRef.current) {
          clearTimeout(draftTimerRef.current);
          draftTimerRef.current = null;
        }
        setCompletions([]);
        await startImpersonateDraft({ chatId: activeChatId, direction: text, before: typed });
        return;
      }
      // The direction is optional, as with /impersonate: an empty box lets the model choose.
      await runQuickSlashCommand(quickImpersonatePostCommand(typed), localizeUi("ui.chat.impersonateDraft.failed"));
    },
    [activeChatId, isInputBusy, hasPendingAttachments, runQuickSlashCommand, localizeUi],
  );

  const handlePostOnlyButton = useCallback(async () => {
    if (!activeChatId || isInputBusy) return;
    const submittingChatId = activeChatId;
    if (isReadingAttachments) {
      toast.info(localizeUi("ui.chat.chatinput.stillReadingAttachedFilesPostWillBeReadyIn"));
      return;
    }
    const raw = textareaRef.current?.value ?? "";
    const hasText = raw.trim().length > 0;
    const hasFiles = attachments.length > 0;
    if (!hasText && !hasFiles) return;

    const normalized = formatTextQuotes(raw.trim(), quoteFormat);
    if (shouldExecuteQuickPostAsCommand(normalized, { mode, availableCapabilityIds })) {
      await handleSend();
      return;
    }

    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }

    // Only the draft being posted is forgotten when the post succeeds; a newer one keeps its Redo and Undo.
    const postedImpersonateDraft = getImpersonateDraft(submittingChatId);
    const message = await prepareUserMessage(normalized, () =>
      toast.error(localizeUi("ui.chat.chatinput.failedToTranslateMessagePostingOriginal")),
    );
    const draftAfterPrepare = getImpersonateDraft(submittingChatId);
    const composerTakenByNewerDraft = draftAfterPrepare !== null && draftAfterPrepare !== postedImpersonateDraft;
    const submittedDraft = raw;
    const submittedHeight = textareaRef.current?.style.height ?? "auto";
    const submittedAttachments = attachments;
    const submittedCompletions = completions;
    const pendingAttachments = toPersistedAttachments(submittedAttachments);

    if (!composerTakenByNewerDraft) {
      if (textareaRef.current) {
        textareaRef.current.value = "";
        textareaRef.current.style.height = "auto";
      }
      syncInputState("");
      setCompletions([]);
    }
    replaceAttachments([]);
    if (!composerTakenByNewerDraft) clearInputDraft(submittingChatId);
    clearResponseQueue(submittingChatId);
    setReplyDraft(submittingChatId, null);

    const posted = await createUserMessageWithRollback({
      create: () =>
        createMessage.mutateAsync({
          role: "user",
          content: message,
          characterId: null,
          ...(replyDraft ? { extra: { replyTo: replyDraft } } : {}),
        }),
      attachments: pendingAttachments,
      saveAttachments: (messageId, attachments) =>
        updateMessageExtra.mutateAsync({ messageId, extra: { attachments } }),
      remove: (messageId) => deleteMessage.mutateAsync({ messageId, skipTrash: true }),
    });
    if (posted.ok) {
      // A posted impersonate draft is done; a failed post keeps its Redo and Undo.
      if (getImpersonateDraft(submittingChatId) === postedImpersonateDraft) forgetImpersonateDraft(submittingChatId);
    } else {
      if (replyDraft && !useChatStore.getState().replyDrafts.has(submittingChatId))
        setReplyDraft(submittingChatId, replyDraft);
      const activeChatIdAfterFailure = useChatStore.getState().activeChatId;
      const currentValue = textareaRef.current?.value ?? "";
      // A newer draft written while this was posting owns the box and its saved text; it is not overwritten.
      const draftAfterFailure = getImpersonateDraft(submittingChatId);
      const replacedByNewerDraft = draftAfterFailure !== null && draftAfterFailure !== postedImpersonateDraft;
      const canRestoreVisibleDraft =
        activeChatIdAfterFailure === submittingChatId && currentValue.length === 0 && !replacedByNewerDraft;
      if (canRestoreVisibleDraft && textareaRef.current) {
        textareaRef.current.value = submittedDraft;
        textareaRef.current.style.height = submittedHeight;
        syncInputState(submittedDraft);
        setCompletions(submittedCompletions);
      }
      restoreAttachmentsAfterFailedSend(submittingChatId, submittedAttachments);
      if (
        submittedDraft &&
        !replacedByNewerDraft &&
        (canRestoreVisibleDraft || activeChatIdAfterFailure !== submittingChatId)
      ) {
        setInputDraft(submittingChatId, submittedDraft);
      }
      const msg = posted.error instanceof Error ? posted.error.message : t("ui.chat.chatinput.failedToPostMessage");
      toast.error(
        posted.rollbackFailed
          ? localizeUi("ui.chat.chatinput.value1ThePartialMessageMayNeedToBeRemoved", { value1: msg })
          : msg,
      );
    }
  }, [
    activeChatId,
    isInputBusy,
    isReadingAttachments,
    attachments,
    completions,
    prepareUserMessage,
    syncInputState,
    clearInputDraft,
    setInputDraft,
    replaceAttachments,
    restoreAttachmentsAfterFailedSend,
    createMessage,
    deleteMessage,
    updateMessageExtra,
    clearResponseQueue,
    handleSend,
    quoteFormat,
    replyDraft,
    setReplyDraft,
    mode,
    availableCapabilityIds,
    localizeUi,
    t,
  ]);

  const handleGuidedGenerationButton = useCallback(async () => {
    if (!activeChatId || isInputBusy) return;
    if (requiresManualGuideTarget) {
      toast.info(localizeUi("ui.chat.chatinput.chooseACharacterFromTheReplyPickerToGuide"));
      return;
    }
    if (hasPendingAttachments) {
      toast.info(localizeUi("ui.chat.chatinput.clearOrSendAttachmentsBeforeUsingGuidedGeneration"));
      return;
    }
    const text = textareaRef.current?.value?.trim() ?? "";
    if (!text) return;
    await runQuickSlashCommand(`/guided ${text}`, t("ui.chat.chatinput.guidedGenerationFailed"));
  }, [
    activeChatId,
    isInputBusy,
    requiresManualGuideTarget,
    hasPendingAttachments,
    runQuickSlashCommand,
    localizeUi,
    t,
  ]);

  const sendCustomQuickReply = useCallback(
    async (content: string) => {
      const el = textareaRef.current;
      if (!el || !activeChatId || isInputBusy || isReadingAttachments) return;
      el.value = content;
      resizeChatInputTextarea(el);
      syncInputState(content);
      setInputDraft(activeChatId, content);
      await handleSend();
    },
    [activeChatId, isInputBusy, isReadingAttachments, syncInputState, setInputDraft, handleSend],
  );

  const quickReplyActions = useMemo<QuickReplyAction[]>(() => {
    const actions: QuickReplyAction[] = [];
    const getPostOnlyDisabledReason = () => {
      if (!activeChatId) return t("ui.chat.impersonateDraft.noChat");
      if (inputBusyReason) return inputBusyReason;
      if (isReadingAttachments) return t("ui.chat.chatinput.stillReadingAttachedFiles");
      if (!hasInput && attachments.length === 0) return t("ui.chat.chatinput.typeADraftFirst");
      return undefined;
    };
    const getGuideDisabledReason = () => {
      if (!activeChatId) return t("ui.chat.impersonateDraft.noChat");
      if (inputBusyReason) return inputBusyReason;
      if (requiresManualGuideTarget) return t("ui.chat.chatinput.chooseACharacterFromTheReplyPicker");
      if (hasPendingAttachments) return t("ui.chat.impersonateDraft.clearAttachments");
      if (!hasInput) return t("ui.chat.chatinput.typeADirectionFirst");
      return undefined;
    };
    if (showQuickReplyPostOnly) {
      actions.push({
        id: "post-only",
        label: t("settings.quickReplies.postOnly.label"),
        description: t("ui.chat.chatinput.addYourMessageWithoutAReply"),
        icon: <FileText size="0.875rem" />,
        disabled: !activeChatId || isInputBusy || isReadingAttachments || (!hasInput && attachments.length === 0),
        disabledReason: getPostOnlyDisabledReason(),
        onSelect: handlePostOnlyButton,
      });
    }
    if (showQuickReplyGuide) {
      actions.push({
        id: "guide-reply",
        label: t("settings.quickReplies.guide.label"),
        description: t("ui.chat.chatinput.sendAsGuidedDirection"),
        icon: <WandSparkles size="0.875rem" />,
        disabled: !activeChatId || isInputBusy || requiresManualGuideTarget || !hasInput || hasPendingAttachments,
        disabledReason: getGuideDisabledReason(),
        onSelect: handleGuidedGenerationButton,
      });
    }
    if (showQuickReplyImpersonate) {
      // Impersonate follows Chat Settings > Impersonate > Result goes to; the second action is the other result,
      // for one time.
      const defaultResult = impersonateResult === "draft" ? "draft" : "post";
      const otherResult = defaultResult === "draft" ? "post" : "draft";
      const impersonateAction = (result: "post" | "draft", primary: boolean) => {
        // The direction is optional for both results, as with /impersonate: the typed text guides the model.
        const { disabled, disabledReason } = quickImpersonateAvailability(
          { hasChat: !!activeChatId, isInputBusy, inputBusyReason, hasPendingAttachments },
          {
            noChat: localizeUi("ui.chat.impersonateDraft.noChat"),
            clearAttachments: localizeUi("ui.chat.impersonateDraft.clearAttachments"),
          },
        );
        return {
          id: primary ? "impersonate" : `impersonate-${result}`,
          label: primary
            ? localizeUi("ui.chat.impersonateDraft.quickImpersonate")
            : result === "draft"
              ? localizeUi("ui.chat.impersonateDraft.quickDraft")
              : localizeUi("ui.chat.impersonateDraft.quickPost"),
          description: primary
            ? result === "draft"
              ? localizeUi("ui.chat.impersonateDraft.quickDraftDescription")
              : localizeUi("ui.chat.impersonateDraft.quickImpersonateDescription")
            : result === "draft"
              ? localizeUi("ui.chat.impersonateDraft.quickDraftDescription")
              : localizeUi("ui.chat.impersonateDraft.quickPostDescription"),
          // The draft action reads as writing, so the two Impersonate buttons tell apart at a glance.
          icon: result === "draft" ? <PencilLine size="0.875rem" /> : <UserCheck size="0.875rem" />,
          disabled,
          disabledReason,
          onSelect: () => handleImpersonateQuickButton(result),
        };
      };
      actions.push(impersonateAction(defaultResult, true));
      if (mode === "roleplay") actions.push(impersonateAction(otherResult, false));
    }
    for (const entry of customQuickReplies) {
      const label = entry.label.trim() || entry.content.trim().slice(0, 24) || t("ui.chat.chatinput.quickReply");
      if (!entry.content.trim()) continue;
      actions.push({
        id: `custom-${entry.id}`,
        label,
        description: t("ui.chat.chatinput.sendASavedCustomQuickReply"),
        icon: (
          <span className="text-sm leading-none" aria-hidden="true">
            {entry.icon?.trim() || "✨"}
          </span>
        ),
        disabled: !activeChatId || isInputBusy || isReadingAttachments,
        disabledReason: !activeChatId
          ? t("ui.chat.impersonateDraft.noChat")
          : isInputBusy
            ? (inputBusyReason ?? undefined)
            : isReadingAttachments
              ? t("ui.chat.chatinput.stillReadingAttachedFiles")
              : undefined,
        onSelect: () => sendCustomQuickReply(entry.content),
      });
    }
    return actions;
  }, [
    activeChatId,
    isInputBusy,
    inputBusyReason,
    isReadingAttachments,
    hasInput,
    attachments.length,
    hasPendingAttachments,
    requiresManualGuideTarget,
    showQuickReplyPostOnly,
    showQuickReplyGuide,
    showQuickReplyImpersonate,
    impersonateResult,
    mode,
    localizeUi,
    customQuickReplies,
    sendCustomQuickReply,
    handlePostOnlyButton,
    handleGuidedGenerationButton,
    handleImpersonateQuickButton,
    t,
  ]);

  const scheduleDraftPersistence = useCallback(
    (chatId: string, text: string) => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
      draftTimerRef.current = setTimeout(() => {
        draftTimerRef.current = null;
        if (text.trim()) {
          setInputDraft(chatId, text, { edited: true });
        } else {
          submittedDrafts.storeEmpty(chatId, { edited: true });
        }
      }, 300);
    },
    [setInputDraft],
  );

  const scheduleTextareaResize = useCallback((el: HTMLTextAreaElement, delay: number) => {
    if (resizeTimerRef.current) clearTimeout(resizeTimerRef.current);
    resizeTimerRef.current = setTimeout(() => {
      resizeTimerRef.current = null;
      if (textareaRef.current !== el) return;
      resizeChatInputTextarea(el);
    }, delay);
  }, []);

  const scheduleTextareaFrameResize = useCallback((el: HTMLTextAreaElement) => {
    if (resizeFrameRef.current) return;
    resizeFrameRef.current = requestAnimationFrame(() => {
      resizeFrameRef.current = 0;
      if (textareaRef.current !== el) return;
      resizeChatInputTextarea(el);
    });
  }, []);

  const releaseHeldDeleteWork = useCallback(() => {
    if (!heldDeleteKeyRef.current) return;
    heldDeleteKeyRef.current = false;

    const pendingDraft = heldDeleteDraftRef.current;
    heldDeleteDraftRef.current = null;
    if (pendingDraft) {
      scheduleDraftPersistence(pendingDraft.chatId, pendingDraft.text);
    }

    const pendingResize = heldDeleteResizeRef.current;
    heldDeleteResizeRef.current = null;
    if (pendingResize) {
      scheduleTextareaResize(pendingResize, ROLEPLAY_INPUT_RESIZE_IDLE_MS);
    }
  }, [scheduleDraftPersistence, scheduleTextareaResize]);

  useEffect(() => {
    window.addEventListener("blur", releaseHeldDeleteWork);
    return () => window.removeEventListener("blur", releaseHeldDeleteWork);
  }, [releaseHeldDeleteWork]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (mode === "roleplay" && (e.key === "Backspace" || e.key === "Delete") && !heldDeleteKeyRef.current) {
      heldDeleteKeyRef.current = true;
      heldDeleteDraftRef.current = null;
      heldDeleteResizeRef.current = null;
      if (draftTimerRef.current) {
        clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
      }
      if (resizeTimerRef.current) {
        clearTimeout(resizeTimerRef.current);
        resizeTimerRef.current = null;
      }
    }

    // Autocomplete navigation
    if (completions.length > 0) {
      if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey)) {
        e.preventDefault();
        const cmd = completions[selectedCompletion];
        if (cmd && textareaRef.current) {
          textareaRef.current.value = `/${cmd.name} `;
          handleInput();
        }
        setCompletions([]);
        setSelectedCompletion(0);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedCompletion((prev) => (prev > 0 ? prev - 1 : completions.length - 1));
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedCompletion((prev) => (prev < completions.length - 1 ? prev + 1 : 0));
        return;
      }
      if (e.key === "Escape") {
        setCompletions([]);
        setSelectedCompletion(0);
        return;
      }
    }

    // Escape stops the reply while it streams (QC panel 5 p6-17), the keyboard's Stop button.
    if (e.key === "Escape" && isStreaming && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      e.stopPropagation();
      useChatStore.getState().stopGeneration(activeChatId ?? undefined);
      return;
    }

    if (e.key === "Enter") {
      const composing = e.nativeEvent.isComposing || e.keyCode === 229;
      if (enterToSend && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      } else if (!enterToSend && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && !composing) {
        // Send on Enter off: Ctrl/⌘+Enter sends, like Conversation, Game and Professor Mari (QC panel 2, D2: Roleplay
        // had no keyboard send at all).
        e.preventDefault();
        handleSend();
      } else {
        if (rpSendHintShown && mode === "roleplay" && !composing && !e.shiftKey && getValue().trim()) {
          setEnterTipRequested(true);
        }
        const el = textareaRef.current;
        requestAnimationFrame(() => {
          if (el && textareaRef.current === el) resizeChatInputTextarea(el);
        });
      }
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent) => {
    if (e.key === "Backspace" || e.key === "Delete") {
      releaseHeldDeleteWork();
    }
  };

  const handleInput = (event?: FormEvent<HTMLTextAreaElement>) => {
    const el = textareaRef.current;
    if (!el) return;
    const inputEvent = event?.nativeEvent as InputEvent | undefined;
    const isDeleting = inputEvent?.inputType?.startsWith("delete") === true;
    const shouldDeferDeleteWork = mode === "roleplay" && isDeleting && heldDeleteKeyRef.current;
    const fixed = applyTextareaQuoteFormat(el, quoteFormat, inputEvent);
    syncInputState(fixed);
    // Emptying the box ends a finished impersonate draft.
    if (activeChatId && !/\S/u.test(fixed)) forgetImpersonateDraft(activeChatId);
    if (!isDeleting) {
      // Resize once before Firefox's next paint so newly wrapped text remains
      // visible without competing with a second, delayed height measurement.
      scheduleTextareaFrameResize(el);
    }

    // Keep draft in sync so it survives remounts (debounced to avoid store churn)
    if (activeChatId) {
      const chatId = activeChatId;
      const text = fixed;
      if (shouldDeferDeleteWork) {
        heldDeleteDraftRef.current = { chatId, text };
      } else {
        scheduleDraftPersistence(chatId, text);
      }
    }

    // Insertions already received their single frame resize above. Keep
    // deletion shrinking off the held-key path so Backspace stays smooth.
    if (shouldDeferDeleteWork) {
      heldDeleteResizeRef.current = el;
    } else if (!isDeleting) {
      if (resizeTimerRef.current) {
        clearTimeout(resizeTimerRef.current);
        resizeTimerRef.current = null;
      }
    } else {
      scheduleTextareaResize(el, ROLEPLAY_INPUT_DELETE_RESIZE_IDLE_MS);
    }

    // Slash command autocomplete
    if (completions.length > 0 || /^\s*\//u.test(fixed)) {
      const trimmed = fixed.trim();
      if (trimmed.startsWith("/") && !trimmed.includes(" ")) {
        const matches = getSlashCompletions(trimmed, { mode, availableCapabilityIds });
        setCompletions(matches);
        setSelectedCompletion(0);
      } else if (completions.length > 0) {
        setCompletions([]);
      }
    }
  };

  const handleEmojiSelect = useCallback(
    (emoji: string) => {
      if (!textareaRef.current) return;
      const el = textareaRef.current;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const value = el.value;
      el.value = value.slice(0, start) + emoji + value.slice(end);
      el.selectionStart = el.selectionEnd = start + emoji.length;
      syncInputState(el.value);
      el.focus();
    },
    [syncInputState],
  );

  // An omitted target asks the existing Smart selector for this response only.
  const handleCharacterResponse = useCallback(
    async (characterId?: string) => {
      if (!activeChatId || isInputBusy) return;
      setCharPickerOpen(false);
      if (characterId && responseQueue.includes(characterId)) {
        removeFromResponseQueue(activeChatId, characterId);
      }
      const guideText = getValue();
      const responder = characterId ? { forCharacterId: characterId } : { smartResponse: true };
      try {
        await generateWithNarrativeDirector(
          guideGenerations && hasInput
            ? {
                chatId: activeChatId,
                connectionId: null,
                ...responder,
                generationGuide: buildGuidedGenerationInstructionMessage(guideText),
                generationGuideSource: "guide",
              }
            : { chatId: activeChatId, connectionId: null, ...responder },
        );
      } catch (error) {
        const msg = error instanceof Error ? error.message : t("ui.game.gamenarration.generationFailed");
        toast.error(msg);
      }
    },
    [
      activeChatId,
      isInputBusy,
      generateWithNarrativeDirector,
      hasInput,
      guideGenerations,
      responseQueue,
      removeFromResponseQueue,
      t,
    ],
  );

  const showCharPicker =
    !!chatCharacters && chatCharacters.length > 1 && !!activeChatCharacters?.length && !!groupResponseOrder;
  const showDraftTranslateButton = chatMetadata.showInputTranslateButton === true;

  const handleTranslateDraft = useCallback(async () => {
    if (!activeChatId || isTranslatingDraft) return;
    const raw = getValue();
    if (!raw.trim()) return;

    setIsTranslatingDraft(true);
    try {
      const translated = await translateDraftText(raw);
      if (!translated || !textareaRef.current) return;
      const formatted = formatTextQuotes(translated, quoteFormat);
      textareaRef.current.value = formatted;
      resizeChatInputTextarea(textareaRef.current);
      syncInputState(formatted);
      setInputDraft(activeChatId, formatted);
      textareaRef.current.focus();
    } finally {
      setIsTranslatingDraft(false);
    }
  }, [activeChatId, isTranslatingDraft, quoteFormat, setInputDraft, syncInputState]);

  const handleSpeechTranscript = useCallback(
    (transcript: string) => {
      const el = textareaRef.current;
      if (!el) return;
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? start;
      const before = el.value.slice(0, start);
      const after = el.value.slice(end);
      const prefix = before && !/\s$/.test(before) ? " " : "";
      const suffix = after && !/^\s/.test(after) ? " " : "";
      const nextValue = formatTextQuotes(`${before}${prefix}${transcript}${suffix}${after}`, quoteFormat);
      const nextCursor = before.length + prefix.length + transcript.length;

      el.value = nextValue;
      el.setSelectionRange(nextCursor, nextCursor);
      resizeChatInputTextarea(el);
      syncInputState(nextValue);
      if (activeChatId) setInputDraft(activeChatId, nextValue);
      el.focus();
    },
    [activeChatId, quoteFormat, setInputDraft, syncInputState],
  );

  const ensureInputVisible = useCallback(() => {
    if (!matchesMediaQuery(PHONE_LAYOUT_QUERY)) return;
    if (isIosWebKitBrowser(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)) return;
    const scroll = () => {
      const inputBar = inputBarRef.current;
      const viewport = window.visualViewport;
      if (!inputBar || !viewport) return;
      const rect = inputBar.getBoundingClientRect();
      const viewportTop = viewport.offsetTop;
      const viewportBottom = viewportTop + viewport.height;
      if (rect.top >= viewportTop + 8 && rect.bottom <= viewportBottom - 8) return;
      inputBar.scrollIntoView({ block: "nearest", inline: "nearest" });
    };
    requestAnimationFrame(scroll);
  }, []);

  return (
    <div className="mari-chat-input chat-input-container px-3 pb-3" data-mari-part="composer" data-composer="roleplay">
      <WindowTitle where="composer" />
      {/* Slash command autocomplete popup */}
      {completions.length > 0 && (
        <SlashCommandPopover
          items={completions.map((cmd) => ({
            key: cmd.name,
            usage: getSlashCommandUsage(cmd, localizeUi),
            description: getSlashCommandDescription(cmd, localizeUi),
          }))}
          selectedIndex={selectedCompletion}
          onPick={(i) => {
            const cmd = completions[i];
            if (!cmd) return;
            if (textareaRef.current) {
              textareaRef.current.value = `/${cmd.name} `;
              handleInput();
              textareaRef.current.focus();
            }
            setCompletions([]);
          }}
        />
      )}

      {feedback && <SlashCommandFeedback feedback={feedback} onDismiss={() => setFeedback(null)} className="mb-2" />}

      {impersonateDraft && activeChatId ? (
        <ImpersonateDraftStrip
          draft={impersonateDraft}
          className="mb-2"
          onStop={() => stopImpersonateDraft(activeChatId)}
          onRedo={() => redoImpersonateDraft(activeChatId)}
          onUndo={() => {
            // An edit still waiting to be saved would put the thrown-away draft back.
            if (draftTimerRef.current) {
              clearTimeout(draftTimerRef.current);
              draftTimerRef.current = null;
            }
            heldDeleteDraftRef.current = null;
            const before = undoImpersonateDraft(activeChatId);
            const el = textareaRef.current;
            if (!el) return;
            el.value = before;
            resizeChatInputTextarea(el);
            syncInputState(before);
            el.focus();
          }}
        />
      ) : null}

      {hierarchicalMapsActive && activeChatId ? (
        <CapabilityElement
          packageId="hierarchical-maps"
          view="runtime"
          capabilityProps={{
            chatId: activeChatId,
            chatMode: mode,
            disabled: isInputBusy,
            pendingTransition: pendingSpatialTransition,
            onPendingTransitionChange: (pending: unknown) => {
              if (pending && typeof pending === "object") {
                useChatStore
                  .getState()
                  .setPendingSpatialTransition(activeChatId, pending as PendingSpatialTransitionDraft);
              } else {
                useChatStore.getState().clearPendingSpatialTransition(activeChatId);
              }
            },
          }}
        />
      ) : null}

      {showRoleplayAgentActions && (
        <div className="flex flex-wrap justify-center gap-2 py-1">
          {narrativeDirectorActive && (
            <div ref={pushStoryMenuRef} className="relative">
              <button
                type="button"
                onClick={handlePushStoryClick}
                disabled={isInputBusy}
                aria-pressed={pushStoryMode !== null}
                aria-expanded={pushStoryMenuOpen}
                aria-haspopup="menu"
                className={cn(
                  ROLEPLAY_AGENT_ACTION_BUTTON_CLASS,
                  pushStoryMode
                    ? "bg-foreground/10 text-foreground ring-1 ring-foreground/25"
                    : "text-foreground/50 hover:bg-foreground/10 hover:text-foreground/80",
                )}
                title={
                  pushStoryMode
                    ? localizeUi("ui.chat.chatinput.disarmTheNarrativeDirectorPush")
                    : localizeUi("ui.chat.chatinput.chooseHowTheNarrativeDirectorPushesTheStoryIn")
                }
              >
                <WandSparkles size="0.875rem" />
                <span>
                  {pushStoryMode
                    ? localizeUi("ui.chat.chatinput.pushStoryValue1", {
                        value1:
                          pushStoryMode === "random"
                            ? localizeUi("ui.chat.chatinput.randomly")
                            : localizeUi("ui.chat.chatinput.naturally"),
                      })
                    : localizeUi("ui.agents.contextinjectionpanel.pushStory")}
                </span>
              </button>
              {pushStoryMenuOpen && (
                <div
                  role="menu"
                  data-chat-input-popup="story"
                  className="mari-menu mari-chat-style-surface mari-chat-input-popup absolute bottom-full left-1/2 z-50 mb-2 w-64 -translate-x-1/2 p-1"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleArmPushStory("natural")}
                    className="flex w-full flex-col items-start gap-0.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-foreground/10"
                  >
                    <span className="text-sm font-medium text-foreground">
                      {localizeUi("ui.chat.chatinput.naturally")}
                    </span>
                    <span className="text-xs text-foreground/60">
                      {localizeUi("ui.chat.chatinput.pushTheExistingPlotForward")}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleArmPushStory("random")}
                    className="flex w-full flex-col items-start gap-0.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-foreground/10"
                  >
                    <span className="text-sm font-medium text-foreground">
                      {localizeUi("ui.chat.chatinput.randomly")}
                    </span>
                    <span className="text-xs text-foreground/60">
                      {localizeUi("ui.chat.chatinput.addAPlausibleSurpriseToTheScene")}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
          {combatActionActive && (
            <button
              type="button"
              onClick={() => onStartEncounter?.()}
              disabled={isInputBusy}
              className={cn(
                ROLEPLAY_AGENT_ACTION_BUTTON_CLASS,
                "text-foreground/50 hover:bg-foreground/10 hover:text-foreground/80 disabled:hover:bg-transparent disabled:hover:text-foreground/50",
              )}
              title={localizeUi("ui.chat.chatinput.startCombatEncounter")}
            >
              <Swords size="0.875rem" />
              <span>{localizeUi("ui.chat.chatinput.encounter")}</span>
            </button>
          )}
        </div>
      )}

      <ComposerAttachmentChips
        attachments={attachments}
        isReadingAttachments={isReadingAttachments}
        onRemove={removeAttachment}
      />

      {chipRowHint && (
        <p className="mb-1 flex items-center gap-1.5 px-0.5 text-xs text-[var(--muted-foreground)]">
          <Sparkles size="0.75rem" className="shrink-0 text-[var(--primary)]" />
          <span>{chipRowHint}</span>
        </p>
      )}
      <MariSuggestionChips chips={chipRowChips} onSelect={handleMariChipSelect} disabled={isInputBusy} />

      {replyDraft && (
        <MessageReplyPreview reply={replyDraft} onCancel={() => activeChatId && setReplyDraft(activeChatId, null)} />
      )}

      <TryingModelNote chatId={activeChatId} />

      {/* Main input container */}
      <div
        ref={inputBarRef}
        data-chat-resource-drop-exclude
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onPointerDown={(event) => {
          if (hasActiveTextSelection()) return;
          const target = event.target as HTMLElement;
          // React passes events up from portals: a press inside the phone Quick Switcher sheet (or any
          // other window opened from this bar) is not a press on the bar, and focusing the message box
          // from there opened the keyboard under the sheet (Nov 24).
          if (!event.currentTarget.contains(target)) return;
          if (target.closest("button, input, textarea, select, a, [role='button']")) return;
          event.preventDefault();
          const textarea = textareaRef.current;
          if (!textarea || textarea.disabled) return;
          textarea.focus({ preventScroll: true });
          const caret = textarea.value.length;
          textarea.setSelectionRange(caret, caret);
        }}
        className={getChatInputShellClass({
          dragging: isDragging,
          hasContent: hasInput || attachments.length > 0,
          layout: "roleplay",
          className: isProfessorMariChat ? "mari-professor-composer" : undefined,
        })}
      >
        {/* Attachment button */}
        {/* Composer menu + quick switchers share one tight group. The plus glyph is
            narrow, so on desktop its button is narrower and tucked in: the empty
            space after it then matches link-to-persona and emoji-to-send. */}
        <div className="flex shrink-0 items-center gap-1">
          <ComposerMenu
            fileInputRef={fileInputRef}
            mode={mode}
            hasAttachments={attachments.length > 0}
            onFileChange={handleFileUpload}
            disabled={!activeChatId || isInputBusy}
            className="disabled:cursor-not-allowed disabled:text-foreground/25 disabled:opacity-50"
            sections={composerMenuSections}
            onGeneratePicture={canGeneratePicture ? () => openPictureForm() : undefined}
          />

          {/* Quick Switchers — desktop: inline, mobile: chevron. The wrapper hides them on phones,
              where the chevron's Quick Switcher already has the model and persona pickers; a class on
              the persona button itself loses to the touch-target rule that sets its display. */}
          <div className="hidden shrink-0 items-center gap-1 sm:flex">
            <QuickConnectionSwitcher contextBudget={showContextUsage ? contextBudget : null} />
            <QuickPersonaSwitcher />
          </div>
          <div className="sm:hidden">
            <QuickSwitcherMobile contextBudget={showContextUsage ? contextBudget : null} />
          </div>
        </div>

        <textarea
          ref={textareaRef}
          data-chat-composer="true"
          aria-label={t("chat.help.targets.composer.title")}
          data-chat-id={activeChatId}
          onInput={handleInput}
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
          onPaste={handlePaste}
          onFocus={() => {
            ensureInputVisible();
          }}
          onBlur={releaseHeldDeleteWork}
          placeholder={themedPlaceholder}
          disabled={!activeChatId}
          readOnly={impersonateDraftWriting}
          aria-busy={impersonateDraftWriting || undefined}
          rows={1}
          spellCheck
          autoCorrect="on"
          className="mari-chat-input-textarea max-h-[12.5rem] min-w-0 flex-1 resize-none bg-transparent py-0 text-sm leading-normal text-foreground/90 placeholder:text-foreground/50 outline-none disabled:cursor-not-allowed disabled:opacity-40"
        />

        {mode === "roleplay" && rpSendHintShown ? (
          <RpEnterTip requested={enterTipRequested} composer={textareaRef.current} onClosed={closeEnterTip} />
        ) : null}

        {/* Emoji, then Quick replies, then Send: the same order as the Conversation composer (QC panel 6, p1-12). */}
        <div className="relative hidden shrink-0 sm:block">
          <button
            ref={emojiButtonRef}
            onClick={() => setEmojiOpen((v) => !v)}
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-xl transition-colors active:scale-90",
              emojiOpen
                ? "bg-foreground/10 text-foreground/75 ring-1 ring-foreground/20"
                : "text-foreground/40 hover:bg-foreground/10 hover:text-foreground/70",
            )}
            title={t("chat.input.emoji")}
            aria-label={t("chat.input.emoji")}
          >
            <Smile size="1rem" />
          </button>
          <EmojiPicker
            popupClassName="mari-chat-style-surface mari-chat-input-popup"
            open={emojiOpen}
            onClose={() => setEmojiOpen(false)}
            onSelect={handleEmojiSelect}
            anchorRef={emojiButtonRef}
            containerRef={inputBarRef}
          />
        </div>

        {showQuickRepliesMenu && quickReplyActions.length > 0 && (
          <QuickReplyMenu actions={quickReplyActions} disabled={!activeChatId || isInputBusy || isReadingAttachments} />
        )}

        {/* Character picker — shown in group chats for manual response triggering */}
        {showCharPicker && (
          <TriggerResponseButton
            ref={charPickerBtnRef}
            open={charPickerOpen}
            guided={guideGenerations && hasInput}
            onToggle={() => setCharPickerOpen((v) => !v)}
          />
        )}

        {showDraftTranslateButton && (
          <button
            type="button"
            onClick={() => void handleTranslateDraft()}
            disabled={!activeChatId || !hasInput || isInputBusy || isTranslatingDraft}
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-all duration-200",
              hasInput && !isInputBusy && !isTranslatingDraft
                ? "text-foreground/40 hover:bg-foreground/10 hover:text-foreground/70 active:scale-90"
                : "text-foreground/25",
            )}
            title={t("chat.input.translateDraft")}
          >
            {isTranslatingDraft ? <Spinner size="md" /> : <Languages size="1rem" />}
          </button>
        )}

        {speechToTextEnabled && (
          <SpeechToTextButton
            disabled={!activeChatId || isInputBusy}
            onTranscript={handleSpeechTranscript}
            className="rounded-full"
            iconSize={16}
          />
        )}

        {/* Send / Stop button */}

        <button
          type="button"
          // Keep the keyboard up: a tap on Send must not take focus from the message box.
          onPointerDown={(event) => {
            if (event.pointerType !== "mouse") event.preventDefault();
          }}
          onMouseDown={(event) => event.preventDefault()}
          onClick={
            impersonateDraftWriting && !isStreaming
              ? () => {
                  if (activeChatId) stopImpersonateDraft(activeChatId);
                }
              : isStreaming
                ? () => {
                    // A Stop right after a send is a second tap on Send, not a decision to stop.
                    if (Date.now() - lastSendTapAtRef.current < 1200) return;
                    useChatStore.getState().stopGeneration(activeChatId ?? undefined);
                  }
                : () => {
                    lastSendTapAtRef.current = Date.now();
                    void handleSend();
                  }
          }
          disabled={
            (!showStopButton && (isInputBusy || isReadingAttachments)) ||
            (!hasInput &&
              !attachments.length &&
              !canSubmitSpatialMove &&
              !showStopButton &&
              !canRetry &&
              !canContinue) ||
            !activeChatId
          }
          aria-label={
            showStopButton
              ? t("chat.input.stopGenerating")
              : isInputBusy
                ? t("chat.input.waitForAgents")
                : t("chat.input.send")
          }
          title={
            showStopButton
              ? t("chat.input.stopGenerating")
              : isInputBusy
                ? t("chat.input.waitForAgents")
                : t("chat.input.send")
          }
          className={cn(
            "mari-chat-send-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-all duration-200",
            isInputBusy || showStopButton
              ? "text-foreground/75 hover:bg-foreground/10 hover:text-foreground/90"
              : (hasInput || attachments.length || canSubmitSpatialMove || canRetry || canContinue) &&
                  activeChatId &&
                  !isInputBusy &&
                  !isReadingAttachments
                ? "text-foreground/75 hover:bg-foreground/10 hover:text-foreground/90 active:scale-90"
                : "text-foreground/20",
          )}
        >
          {showStopButton ? (
            <StopCircle size="1rem" />
          ) : isInputBusy ? (
            <Spinner size="md" />
          ) : (
            <Send size="1rem" className={cn(hasInput && "translate-x-[1px]")} />
          )}
        </button>
      </div>
      {/* Outside the input bar: its pointer and drop handlers would catch the form's events through the portal. */}
      <ComposerCommandForm
        command={commandForm?.command ?? null}
        mode={mode}
        chatId={activeChatId}
        characters={activeChatCharacters}
        persona={personaName ? { name: personaName } : null}
        requiresGuideTarget={requiresManualGuideTarget}
        hasLinkedChat={mode === "roleplay" && typeof activeChat?.connectedChatId === "string"}
        linkedChatOutOfCharacter={linkedRoleplayChoice(activeChat, linkedConversation) === "outOfCharacter"}
        impersonatePrompt={
          typeof chatMetadata.impersonatePrompt === "string" ? chatMetadata.impersonatePrompt : undefined
        }
        busy={isInputBusy}
        readingFiles={
          isReadingAttachments &&
          commandForm !== null &&
          matchSlashCommand(`/${commandForm.command}`, { mode: mode, availableCapabilityIds })?.command
            .takesComposerFiles === true
        }
        onRun={runCommandFormLine}
        onClose={closeCommandForm}
        restoreFocusRef={textareaRef}
      />
      <ComposerPictureForm
        open={pictureForm !== null}
        description={pictureForm?.description}
        mode={mode}
        chatId={activeChatId}
        characters={activeChatCharacters}
        persona={personaName ? { name: personaName } : null}
        onAttach={attachPicture}
        onClose={closePictureForm}
        restoreFocusRef={textareaRef}
      />

      {/* Character picker dropdown (portal) */}
      {showCharPicker && (
        <TriggerResponseMenu
          chatId={activeChatId}
          open={charPickerOpen}
          onClose={() => setCharPickerOpen(false)}
          anchorRef={charPickerBtnRef}
          characters={activeChatCharacters!}
          showSmart={mode === "roleplay" && (groupResponseOrder === "smart" || groupResponseOrder === "manual")}
          onTrigger={(characterId) => void handleCharacterResponse(characterId)}
        />
      )}
    </div>
  );
});
