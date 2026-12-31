// ──────────────────────────────────────────────
// Game: Input Bar (send message, roll dice, attach files, emoji)
// ──────────────────────────────────────────────
import { WindowTitle } from "../../lib/theme-slots";
import { useThemedPlaceholder } from "../../hooks/use-themed-placeholder";
import { useState, useRef, useEffect, useCallback, useMemo, type KeyboardEvent } from "react";
import {
  Send,
  Dices,
  Paperclip,
  Smile,
  Users,
  MessageCircle,
  MessageSquare,
  Languages,
  Play,
  Feather,
  Crown,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { EmojiPicker } from "../ui/EmojiPicker";
import { SpeechToTextButton } from "../ui/SpeechToTextButton";
import { useUIStore } from "../../stores/ui.store";
import { useOverhaulActive } from "../../stores/overhaul.store";
import { useHasKeyboard } from "../../lib/hardware-keyboard";
import { isApplePlatform } from "../../lib/command-center";
import { useChatStore } from "../../stores/chat.store";
import { translateDraftText } from "../../lib/draft-translation";
import { readBlobAsDataUrl } from "../../lib/read-file";
import { pickFiles } from "../../lib/pick-files";
import { readStoredText, removeStoredValue, writeStoredText } from "../../lib/stored-settings";
import {
  formatTextQuotes,
  skillCheckSymbolText,
  findGameDmAsides,
  splitGameDmAsides,
  writeGameDmTurn,
  type DiceRollResult,
  type PendingSpatialTransition,
} from "@marinara-engine/shared";
import { getChatInputShellClass } from "../chat/chat-input-styles";
import { resizeChatInputTextarea } from "../chat/composer/composer-textarea";
import { CapabilityElement } from "../capabilities/CapabilityElement";
import type { PendingSpatialTransitionDraft } from "../../stores/chat.store";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "../ui/Spinner";
import { useComposerStack } from "../../hooks/use-composer-stack";
import { useMatchMedia } from "../../hooks/use-match-media";
import { GAME_OPEN_DICE_EVENT } from "./game-actions";
import { GameDmTools, type GameDmAssist } from "./GameDmTools";

interface Attachment {
  type: string;
  data: string;
  name: string;
}

/** `dmNarrate` and `dmDirect` exist only in a game a human DM runs: the DM's scene, and a secret direction to the GM. */
type AddressMode = "scene" | "party" | "gm" | "dmNarrate" | "dmDirect";

/** The text box's cap on a computer; on a phone it grows to the shared composer cap. */
const DESKTOP_INPUT_MAX_HEIGHT = 120;

interface GameInputProps {
  onSend: (
    message: string,
    attachments?: Array<{ type: string; data: string }>,
    options?: { commitPendingMove?: boolean; pendingSpatialTransition?: PendingSpatialTransition },
  ) => Promise<boolean | void> | boolean | void;
  onRollDice: (notation: string) => Promise<DiceRollResult | null>;
  /** Room turns only accept text. */
  hostedRoom?: boolean;
  roomRoundId?: string;
  /** When true, allow "Talk to Party" in the address selector. */
  hasPartyMembers?: boolean;
  /** Pending staged destination from the map UI. */
  pendingMoveLabel?: string | null;
  /** Clear the staged destination without sending it. */
  onClearPendingMove?: () => void;
  /** Blocks turn submission and turn-mutating controls while generation is active. */
  disabled: boolean;
  /** Blocks drafting only when the current game view itself is not interactive. */
  draftDisabled: boolean;
  isStreaming: boolean;
  /** When true, renders without the bottom-bar chrome (for embedding inside narration box) */
  inline?: boolean;
  /** Key for persisting the input draft to localStorage (e.g. chatId) */
  draftKey?: string;
  /** Increment to request focus on the textarea (used by the Interrupt button to jump the player into typing). */
  focusToken?: number;
  /** Increment to send what the input holds, as Send would (Retry after a turn that failed before it was saved). */
  sendToken?: number;
  /** Called when a `sendToken` finds nothing the input can send (it was cleared, or the input is disabled). */
  onSendTokenUnsent?: () => void;
  /** Trigger the same scene illustration action exposed in the Game Gallery. Resolves false when it made none. */
  onIllustrate?: () => Promise<boolean | void>;
  spatialCapabilityEnabled?: boolean;
  /**
   * When set, the input renders in interrupt-commit mode. `risky` paints the bar red,
   * highlights the dice button with a glow, and shows a "using dice recommended" hint.
   * `force` keeps the normal styling — the GM won't be told this is an interrupt.
   */
  interruptMode?: "risky" | "force" | null;
  /**
   * The chat's session has been concluded, so drafting is locked until a new session
   * starts. Swaps the placeholder for an explanation and, with `onStartNewSession`,
   * renders the New Session action right in the composer (#6045).
   */
  sessionConcluded?: boolean;
  onStartNewSession?: () => void;
  startNewSessionPending?: boolean;
  /** A human runs this game (constants/game-dm-mode.ts): "co" adds DM directions, "player" makes the input the
   *  DM's scene. Absent is the AI Game Master alone. */
  dmMode?: "co" | "player";
  /** The DM's AI tools (draft, polish, ideas). */
  onDmAssist?: GameDmAssist;
  /** The party members a DM move can name. */
  dmPartyNames?: string[];
  /** Add text to the DM's private notes. */
  onDmNote?: (text: string) => void | Promise<boolean>;
  /** Keep a fight the Fight tool designed for later, on the DM screen. */
  onKeepDmFight?: (text: string) => void | Promise<boolean>;
  /** Open the DM screen. */
  onOpenDmScreen?: () => void;
}

const QUICK_DICE = ["d20", "d6", "2d6", "d10", "d100", "d4", "d8", "d12"];

function readGameInputDraft(storageKey: string | null): string {
  if (!storageKey) return "";
  const stored = readStoredText(storageKey);
  if (stored !== null) return stored;
  try {
    const legacy = sessionStorage.getItem(storageKey);
    if (legacy !== null) {
      writeStoredText(storageKey, legacy);
      sessionStorage.removeItem(storageKey);
      return legacy;
    }
  } catch {
    // Blocked storage: start with an empty draft.
  }
  return "";
}

function removeLegacyGameInputDraft(storageKey: string): void {
  try {
    sessionStorage.removeItem(storageKey);
  } catch {
    // Blocked storage: there is nothing to remove.
  }
}

function writeGameInputDraft(storageKey: string | null, value: string): void {
  if (!storageKey) return;
  writeStoredText(storageKey, value);
  removeLegacyGameInputDraft(storageKey);
}

function clearGameInputDraft(storageKey: string | null): void {
  if (!storageKey) return;
  removeStoredValue(storageKey);
  removeLegacyGameInputDraft(storageKey);
}

/**
 * A failed /illustrate gives its text and files back to the input that is open by then: looking back at the log
 * rebuilds it. They wait here until an input for that draft opens. `text` is empty when something newer was typed.
 */
const returnedDrafts = new Map<string, { text: string; files: Attachment[] }>();
const openInputs = new Map<string, () => void>();

function formatDiceResultTag(result: DiceRollResult): string {
  // A ruleset's symbol dice tell the GM their net symbols and the verdict, not a sum of face numbers.
  if (result.symbols) {
    const symbolText = skillCheckSymbolText(result) || "no net symbols";
    return `[dice: ${result.notation} = ${symbolText}; ${result.success ? "success" : "failure"}]`;
  }
  const rollDetail =
    result.rolls.length > 1 || result.modifier !== 0
      ? ` (${result.rolls.join(", ")}${result.modifier ? ` ${result.modifier > 0 ? "+" : ""}${result.modifier}` : ""})`
      : "";
  return `[dice: ${result.notation} = ${result.total}${rollDetail}]`;
}

function isIllustrateSlashCommand(value: string): boolean {
  return /^\/(?:illustrate|ill)\s*$/i.test(value);
}

export function GameInput({
  onSend,
  onRollDice,
  hostedRoom = false,
  roomRoundId,
  hasPartyMembers,
  pendingMoveLabel,
  onClearPendingMove,
  disabled,
  draftDisabled,
  isStreaming,
  inline,
  draftKey,
  focusToken,
  sendToken,
  onSendTokenUnsent,
  onIllustrate,
  spatialCapabilityEnabled = false,
  interruptMode,
  sessionConcluded = false,
  onStartNewSession,
  startNewSessionPending = false,
  dmMode,
  onDmAssist,
  dmPartyNames,
  onDmNote,
  onKeepDmFight,
  onOpenDmScreen,
}: GameInputProps) {
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  // A theme can set its own text with --mari-composer-placeholder (hooks/use-themed-placeholder.ts).
  const themedDefaultPlaceholder = useThemedPlaceholder("game", t("game.input.default"));
  const enterToSend = useUIStore((s) => s.enterToSendGame);
  // Like the other message boxes: with a keyboard and Enter starting a new line, the words name the send keys
  // (lib/composer-placeholder.ts, QC panel 7 p7-12).
  const hasKeyboard = useHasKeyboard();
  const overhaulComposer = useOverhaulActive();
  const withSendKey = (base: string) =>
    overhaulComposer && hasKeyboard && !enterToSend
      ? t("chat.input.placeholder.withSendKey", { base, mod: isApplePlatform() ? "⌘" : "Ctrl" })
      : base;
  const speechToTextEnabled = useUIStore((s) => s.speechToTextEnabled);
  const quoteFormat = useUIStore((s) => s.quoteFormat);
  const storageKey = draftKey ? `game-input-draft:${draftKey}` : null;
  const [text, setText] = useState(() => readGameInputDraft(storageKey));
  const [showDice, setShowDice] = useState(false);
  const dicePickerRef = useRef<HTMLDivElement | null>(null);
  const focusDicePickerRef = useRef(false);
  // A phone's Actions sheet has a Roll dice row: it opens this picker, as the dice button beside the box does.
  useEffect(() => {
    const open = () => {
      focusDicePickerRef.current = true;
      setShowDice(true);
    };
    window.addEventListener(GAME_OPEN_DICE_EVENT, open);
    return () => window.removeEventListener(GAME_OPEN_DICE_EVENT, open);
  }, []);
  useEffect(() => {
    if (!showDice || !focusDicePickerRef.current) return;
    focusDicePickerRef.current = false;
    // After the sheet has handed focus back to its button: the first die gets it, so the picker is where you are.
    const frame = requestAnimationFrame(() => {
      dicePickerRef.current?.scrollIntoView({ block: "nearest" });
      dicePickerRef.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [showDice]);
  const [customDice, setCustomDice] = useState("");
  const [queuedDice, setQueuedDice] = useState<{ notation: string; tag?: string } | null>(null);
  const draftRevision = useRef(0);
  const [failedTurn, setFailedTurn] = useState<{ body: string; roundId: string; move?: string } | null>(null);
  const [rollingQueuedDice, setRollingQueuedDice] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isTranslatingDraft, setIsTranslatingDraft] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  // A Dungeon Master's input is their scene unless they pick something else.
  const homeMode: AddressMode = dmMode === "player" ? "dmNarrate" : "scene";
  const [addressMode, setAddressMode] = useState<AddressMode>(homeMode);
  // When who runs the game changes, the box goes back to that mode's home: a Co-DM's action must never go out as
  // the DM's scene left over from "You are the DM".
  const lastDmMode = useRef(dmMode);
  const lastDmStorageKey = useRef(storageKey);
  useEffect(() => {
    const sameGame = lastDmStorageKey.current === storageKey;
    lastDmStorageKey.current = storageKey;
    if (lastDmMode.current === dmMode) return;
    const wasDm = !!lastDmMode.current;
    lastDmMode.current = dmMode;
    setAddressMode(dmMode === "player" ? "dmNarrate" : "scene");
    // With the AI back in charge, ((notes)) are no longer secret: the DM's leftover notes leave the draft
    // instead of going out as plain words everyone reads.
    // Only within one game: on a switch to another game the box still holds the old game's words for a moment.
    if (wasDm && !dmMode && sameGame) {
      setText((current) => {
        if (!findGameDmAsides(current).length) return current;
        const kept = splitGameDmAsides(current).text;
        writeGameInputDraft(storageKey, kept);
        return kept;
      });
    }
  }, [dmMode, storageKey]);
  const [addressMenuOpen, setAddressMenuOpen] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const emojiButtonRef = useRef<HTMLButtonElement>(null);
  const inputBarRef = useRef<HTMLDivElement>(null);
  // A phone always gives the box its own row above the buttons: between four 40 px buttons it was 108 px wide and cut
  // "What do you do?" (QC panel 4 fix round, Low 9). Elsewhere it moves up when the buttons leave it too little room,
  // as in the narration box beside an open game pane on a tablet (QC panel 6, p8-01).
  const phoneComposer = useMatchMedia("(max-width: 639px)");
  useComposerStack(inputBarRef, inputRef, phoneComposer);
  const addressButtonRef = useRef<HTMLButtonElement>(null);
  const addressMenuRef = useRef<HTMLDivElement>(null);
  const activeChat = useChatStore((s) => s.activeChat);
  // The game on screen now, for results that come back after a switch.
  const activeChatIdRef = useRef(activeChat?.id ?? null);
  activeChatIdRef.current = activeChat?.id ?? null;
  const toolsChatId = activeChat?.id ?? null;
  const pendingSpatialTransition = useChatStore((s) =>
    !hostedRoom && draftKey ? (s.pendingSpatialTransitions.get(draftKey) ?? null) : null,
  );
  const canSubmitSpatialMove =
    pendingSpatialTransition?.status === "ready" && (addressMode === "scene" || addressMode === "dmNarrate");
  const chatMetadata = useMemo(() => {
    if (!activeChat?.metadata) return {};
    if (typeof activeChat.metadata !== "string") return activeChat.metadata as Record<string, unknown>;
    try {
      return JSON.parse(activeChat.metadata) as Record<string, unknown>;
    } catch {
      return {};
    }
  }, [activeChat?.metadata]);
  const showDraftTranslateButton = chatMetadata.showInputTranslateButton === true;

  useEffect(() => {
    draftRevision.current++;
    setFailedTurn(null);
  }, [roomRoundId, storageKey]);

  useEffect(() => {
    const draft = readGameInputDraft(storageKey);
    setText(draft);
    setQueuedDice(null);
    requestAnimationFrame(() => {
      if (!inputRef.current) return;
      resizeChatInputTextarea(inputRef.current, DESKTOP_INPUT_MAX_HEIGHT);
    });
  }, [storageKey]);

  useEffect(() => {
    if (addressMode !== "party" || hasPartyMembers) return;
    setAddressMode(homeMode);
  }, [addressMode, hasPartyMembers, homeMode]);

  // A reviewed/history game state can still disable drafting entirely.
  const lastFocusedTokenRef = useRef(0);
  useEffect(() => {
    if (!focusToken) return;
    if (lastFocusedTokenRef.current === focusToken) return;
    if (draftDisabled) return;
    inputRef.current?.focus();
    lastFocusedTokenRef.current = focusToken;
  }, [focusToken, draftDisabled]);

  useEffect(() => {
    if (!addressMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (addressButtonRef.current?.contains(target) || addressMenuRef.current?.contains(target)) return;
      setAddressMenuOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [addressMenuOpen]);

  const updateText = useCallback(
    (value: string) => {
      draftRevision.current++;
      const formatted = formatTextQuotes(value, quoteFormat);
      setText(formatted);
      writeGameInputDraft(storageKey, formatted);
    },
    [quoteFormat, storageKey],
  );

  useEffect(() => {
    if (!storageKey) return;
    const takeBack = () => {
      const returned = returnedDrafts.get(storageKey);
      if (!returned) return;
      returnedDrafts.delete(storageKey);
      setAttachments((added) => [...returned.files, ...added]);
      setText((current) => current || returned.text);
    };
    openInputs.set(storageKey, takeBack);
    takeBack();
    return () => {
      if (openInputs.get(storageKey) === takeBack) openInputs.delete(storageKey);
    };
  }, [storageKey]);

  const clearDraft = useCallback(() => {
    clearGameInputDraft(storageKey);
  }, [storageKey]);

  const handleAddressModeSelect = useCallback(
    (nextMode: AddressMode) => {
      draftRevision.current++;
      setAddressMode((current) => (current === nextMode ? homeMode : nextMode));
      setAddressMenuOpen(false);
      inputRef.current?.focus();
    },
    [homeMode],
  );

  const addressTitle =
    addressMode === "party"
      ? localizeUi("ui.game.gameinput.chooseWhoToAddressCurrentlyParty")
      : addressMode === "gm"
        ? localizeUi("ui.game.gameinput.chooseWhoToAddressCurrentlyGm")
        : localizeUi("ui.game.gameinput.chooseWhoToAddress");

  const handleSend = async () => {
    const trimmed = formatTextQuotes(text.trim(), quoteFormat);
    // A DM's scene is their turn, so a map move goes with it as it does with a player's.
    const commitPendingMove = !!pendingMoveLabel && (addressMode === "scene" || addressMode === "dmNarrate");
    const hasTurnContent =
      trimmed.length > 0 || attachments.length > 0 || commitPendingMove || canSubmitSpatialMove || !!queuedDice;
    if (!hasTurnContent || disabled || rollingQueuedDice) return false;

    const revision = draftRevision.current;
    if (isIllustrateSlashCommand(trimmed) && onIllustrate) {
      setText("");
      clearDraft();
      setAttachments([]);
      if (inputRef.current) inputRef.current.style.height = "auto";
      inputRef.current?.focus();
      if ((await onIllustrate()) === false && storageKey) {
        // Refused or failed: the files come back, and the text too unless something was typed since.
        const typedSince = revision !== draftRevision.current || !!readGameInputDraft(storageKey);
        if (!typedSince) writeGameInputDraft(storageKey, text);
        returnedDrafts.set(storageKey, { text: typedSince ? "" : text, files: attachments });
        openInputs.get(storageKey)?.();
      }
      return;
    }

    let body = trimmed;
    if (commitPendingMove && pendingMoveLabel) {
      body = body ? `*moves to ${pendingMoveLabel}*\n${body}` : `*moves to ${pendingMoveLabel}*`;
    }

    const pendingAttachments =
      attachments.length > 0 ? attachments.map((a) => ({ type: a.type, data: a.data })) : undefined;

    let diceTag = queuedDice?.tag;
    if (queuedDice) {
      if (!diceTag) {
        setRollingQueuedDice(true);
        try {
          const result = await onRollDice(queuedDice.notation);
          if (!result) return;
          diceTag = formatDiceResultTag(result);
        } finally {
          setRollingQueuedDice(false);
        }
      }
      body = body ? `${body}\n${diceTag}` : diceTag;
    }

    if ((addressMode === "party" || addressMode === "gm") && dmMode) {
      // The DM's ((notes)) stay secret whoever the words are for.
      const { text: rest, asides } = splitGameDmAsides(body);
      const label = addressMode === "party" ? "[To the party]" : "[To the GM]";
      body = writeGameDmTurn({ action: rest ? `${label} ${rest}` : label, directions: asides });
    } else if (addressMode === "party") {
      body = body ? `[To the party] ${body}` : "[To the party]";
    } else if (addressMode === "gm") {
      body = body ? `[To the GM] ${body}` : "[To the GM]";
    } else if (dmMode) {
      // Notes in ((double parentheses)) are the DM's secret directions, whatever the DM is writing.
      const { text: rest, asides } = splitGameDmAsides(body);
      body =
        addressMode === "dmNarrate"
          ? writeGameDmTurn({ narration: rest, directions: asides })
          : addressMode === "dmDirect"
            ? writeGameDmTurn({ directions: [rest, ...asides] })
            : writeGameDmTurn({ action: rest, directions: asides });
    }

    const submittedText = text;
    const submittedAttachments = attachments;
    if (queuedDice) setQueuedDice((current) => (current === queuedDice ? null : current));
    if (!hostedRoom || revision === draftRevision.current) {
      setText("");
      clearDraft();
      setAttachments([]);
      if (inputRef.current) inputRef.current.style.height = "auto";
      inputRef.current?.focus();
    }
    const succeeded = await onSend(body, pendingAttachments, {
      commitPendingMove,
      ...(canSubmitSpatialMove && pendingSpatialTransition
        ? { pendingSpatialTransition: pendingSpatialTransition.transition }
        : {}),
    });
    if (hostedRoom && succeeded !== false) setFailedTurn(null);
    if (succeeded === false) {
      // The next draft belongs to the player. Keep the exact rejected roll separately.
      if (roomRoundId && revision !== draftRevision.current) {
        setFailedTurn({
          body,
          roundId: roomRoundId,
          move: commitPendingMove ? (pendingMoveLabel ?? undefined) : undefined,
        });
        return;
      }
      setText(submittedText);
      writeGameInputDraft(storageKey, submittedText);
      setAttachments(submittedAttachments);
      // A lost acknowledgement must retry the exact roll and room operation.
      if (hostedRoom && queuedDice && diceTag) setQueuedDice({ notation: queuedDice.notation, tag: diceTag });
      requestAnimationFrame(() => {
        if (!inputRef.current) return;
        resizeChatInputTextarea(inputRef.current, DESKTOP_INPUT_MAX_HEIGHT);
      });
    }
  };

  const handleSendRef = useRef(handleSend);
  handleSendRef.current = handleSend;
  const onSendTokenUnsentRef = useRef(onSendTokenUnsent);
  onSendTokenUnsentRef.current = onSendTokenUnsent;
  const lastSendTokenRef = useRef(sendToken ?? 0);
  // A resend already under way has emptied the input, so a second press must not read that as nothing to send.
  const tokenSendInFlightRef = useRef(false);
  useEffect(() => {
    if (!sendToken || lastSendTokenRef.current === sendToken) return;
    lastSendTokenRef.current = sendToken;
    if (tokenSendInFlightRef.current) return;
    tokenSendInFlightRef.current = true;
    void handleSendRef
      .current()
      .then((sent) => {
        if (sent === false) onSendTokenUnsentRef.current?.();
      })
      .finally(() => {
        tokenSendInFlightRef.current = false;
      });
  }, [sendToken]);

  const handleKeyDown = (e: KeyboardEvent) => {
    const shouldSend = enterToSend ? e.key === "Enter" && !e.shiftKey : e.key === "Enter" && (e.metaKey || e.ctrlKey);
    if (shouldSend) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleDiceRoll = (notation: string) => {
    draftRevision.current++;
    setQueuedDice({ notation });
    setShowDice(false);
  };

  const handleFileUpload = useCallback((files: FileList) => {
    for (const file of Array.from(files)) {
      if (file.size > 20 * 1024 * 1024) continue;
      // A file that can't be read adds no attachment.
      void readBlobAsDataUrl(file).then(
        (data) => setAttachments((prev) => [...prev, { type: file.type, data, name: file.name }]),
        () => undefined,
      );
    }
  }, []);

  const handleEmojiSelect = useCallback(
    (emoji: string) => {
      if (!inputRef.current) return;
      const el = inputRef.current;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const value = el.value;
      const newValue = value.slice(0, start) + emoji + value.slice(end);
      updateText(newValue);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + emoji.length;
        el.focus();
      });
    },
    [updateText],
  );

  const handleTranslateDraft = useCallback(async () => {
    if (disabled || isTranslatingDraft || !text.trim()) return;
    setIsTranslatingDraft(true);
    try {
      const translated = await translateDraftText(text);
      if (!translated) return;
      updateText(translated);
      requestAnimationFrame(() => {
        if (!inputRef.current) return;
        resizeChatInputTextarea(inputRef.current, DESKTOP_INPUT_MAX_HEIGHT);
        inputRef.current.focus();
      });
    } finally {
      setIsTranslatingDraft(false);
    }
  }, [disabled, isTranslatingDraft, text, updateText]);

  const handleSpeechTranscript = useCallback(
    (transcript: string) => {
      const el = inputRef.current;
      if (!el) return;
      const currentText = el.value;
      const start = el.selectionStart ?? currentText.length;
      const end = el.selectionEnd ?? start;
      const before = currentText.slice(0, start);
      const after = currentText.slice(end);
      const prefix = before && !/\s$/.test(before) ? " " : "";
      const suffix = after && !/^\s/.test(after) ? " " : "";
      const nextValue = `${before}${prefix}${transcript}${suffix}${after}`;
      const nextCursor = before.length + prefix.length + transcript.length;

      updateText(nextValue);
      requestAnimationFrame(() => {
        if (!inputRef.current) return;
        inputRef.current.selectionStart = inputRef.current.selectionEnd = nextCursor;
        resizeChatInputTextarea(inputRef.current, DESKTOP_INPUT_MAX_HEIGHT);
        inputRef.current.focus();
      });
    },
    [updateText],
  );

  const riskyInterrupt = interruptMode === "risky";
  const diceTitle =
    riskyInterrupt && !queuedDice
      ? localizeUi("ui.game.gameinput.rollDiceRecommendedForAnInterruptAttempt")
      : localizeUi("ui.game.gameinput.rollDice");
  const forceInterrupt = interruptMode === "force";
  const forceInterruptStyle = forceInterrupt
    ? {
        boxShadow: "0 0 18px -6px rgba(32, 194, 14, 0.6)",
        backgroundColor: "var(--mari-chat-surface-paint, rgba(32, 194, 14, 0.04))",
        ["--mari-chat-existing-bg" as never]: "rgba(32, 194, 14, 0.04)",
        ["--tw-ring-color" as never]: "rgba(32, 194, 14, 0.45)",
      }
    : undefined;

  return (
    <div
      data-chat-resource-drop-exclude
      data-chat-input-container
      data-mari-part="composer"
      data-composer="game"
      className={cn(inline ? "" : "px-3 pt-2 pb-3")}
      style={inline ? undefined : { minHeight: 61 }}
    >
      <WindowTitle where="composer" />
      {!hostedRoom && spatialCapabilityEnabled && draftKey ? (
        <CapabilityElement
          packageId="hierarchical-maps"
          view="runtime"
          capabilityProps={{
            chatId: draftKey,
            chatMode: "game",
            disabled,
            pendingTransition: pendingSpatialTransition,
            onPendingTransitionChange: (pending: unknown) => {
              if (pending && typeof pending === "object") {
                useChatStore.getState().setPendingSpatialTransition(draftKey, pending as PendingSpatialTransitionDraft);
                onClearPendingMove?.();
              } else {
                useChatStore.getState().clearPendingSpatialTransition(draftKey);
              }
            },
          }}
        />
      ) : null}

      {showDice && (
        <div
          ref={dicePickerRef}
          data-chat-input-popup="dice"
          className={cn(
            "mari-chat-style-surface flex flex-wrap items-center gap-1.5 touch:gap-2 border-b border-foreground/10 py-2 [--mari-chat-existing-bg:transparent]",
            inline ? "px-0" : "px-4",
          )}
        >
          {QUICK_DICE.map((d) => (
            <button
              type="button"
              key={d}
              onClick={() => handleDiceRoll(d)}
              className="mari-chat-style-control mari-chat-dice-control ov-hit-y rounded bg-foreground/10 px-2 py-1 text-xs font-mono text-foreground/70 transition-colors hover:bg-foreground/15 touch:min-h-11 touch:px-3"
            >
              🎲 {d}
            </button>
          ))}
          <div className="flex items-center gap-1 touch:gap-2">
            {/* Native inputs cannot paint the cut-corner control pseudo-element. */}
            <span
              data-chat-dice-input
              className="mari-chat-style-control mari-chat-dice-control inline-flex h-[26px] w-16 rounded touch:h-11 touch:w-20 bg-foreground/10 text-xs font-mono text-foreground/70 ring-1 ring-foreground/10 focus-within:ring-foreground/20 [--mari-chat-input-bg:transparent]"
            >
              <input
                type="text"
                value={customDice}
                onChange={(e) => setCustomDice(e.target.value)}
                placeholder={localizeUi("ui.game.gameinput.text3d82")}
                aria-label={t("game.input.customRollLabel")}
                className="h-full w-full min-w-0 rounded-[inherit] bg-transparent px-1.5 outline-none placeholder:text-foreground/35"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && customDice.trim()) {
                    handleDiceRoll(customDice.trim());
                    setCustomDice("");
                  }
                }}
              />
            </span>
            <button
              type="button"
              onClick={() => {
                if (customDice.trim()) {
                  handleDiceRoll(customDice.trim());
                  setCustomDice("");
                }
              }}
              aria-label={t("game.input.rollCustom")}
              title={t("game.input.rollCustom")}
              className="mari-chat-style-control mari-chat-dice-control flex h-[26px] items-center justify-center rounded bg-foreground/10 px-1.5 text-foreground/70 hover:bg-foreground/15 touch:h-11 touch:min-w-11"
            >
              <Send size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-b border-foreground/10 px-4 py-2">
          {attachments.map((att, i) => (
            <div
              key={i}
              className="flex items-center gap-1 rounded-lg bg-foreground/10 px-2 py-1 text-[0.625rem] ring-1 ring-foreground/10"
            >
              {att.type.startsWith("image/") && (
                <img src={att.data} alt={att.name} className="h-5 w-5 rounded object-cover" />
              )}
              <span className="max-w-[80px] truncate">{att.name}</span>
              <button
                onClick={() => setAttachments((prev) => prev.filter((_, idx) => idx !== i))}
                className="text-foreground/45 hover:text-[var(--destructive)]"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {/* The queued roll sits above the message box, like the map position, instead of in the row beside it where
          it squeezed the box to "What do y" on a phone (phone panel p8-11). */}
      {queuedDice && (
        <div className={cn("flex items-center", inline ? "px-0 pb-1" : "border-b border-foreground/10 px-4 py-2")}>
          <div className="flex min-w-0 items-center gap-1.5 rounded-lg border border-foreground/10 bg-foreground/10 px-2.5 py-1 text-[0.6875rem] text-foreground/80">
            <span className="shrink-0" aria-hidden="true">
              🎲
            </span>
            <span className="min-w-0 truncate">{t("game.input.queuedRoll", { dice: queuedDice.notation })}</span>
            <button
              type="button"
              onClick={() => {
                draftRevision.current++;
                setQueuedDice(null);
              }}
              className="inline-flex shrink-0 items-center justify-center text-foreground/45 transition-colors hover:text-foreground/80 ov-hit-y touch:-mr-2.5 touch:min-w-11"
              title={t("game.input.clearQueuedRoll")}
              aria-label={t("game.input.clearQueuedRoll")}
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {failedTurn && failedTurn.roundId === roomRoundId && (
        <div className="flex items-center gap-2 px-2 py-1 text-xs">
          <span className="min-w-0 flex-1 truncate text-foreground/75" title={failedTurn.body}>
            {failedTurn.body}
          </span>
          <button
            type="button"
            className="shrink-0 rounded-lg bg-foreground/10 px-2 py-1.5 disabled:opacity-50"
            disabled={disabled || rollingQueuedDice}
            onClick={async () => {
              const accepted = await onSend(failedTurn.body, undefined, {
                commitPendingMove: !!failedTurn.move && failedTurn.move === pendingMoveLabel,
              });
              if (accepted !== false) setFailedTurn(null);
            }}
          >
            {t("game.toolbar.retryTurn")}
          </button>
          <button type="button" className="p-1.5" onClick={() => setFailedTurn(null)} aria-label={t("common.close")}>
            ✕
          </button>
        </div>
      )}
      {pendingMoveLabel && (
        <div className={cn("flex items-center", inline ? "px-0 pb-1" : "border-b border-foreground/10 px-4 py-2")}>
          <div className="flex min-w-0 items-center gap-1.5 rounded-lg border border-foreground/10 bg-foreground/10 px-2.5 py-1 text-[0.6875rem] text-foreground/80">
            <span className="shrink-0">📍</span>
            <span className="min-w-0 truncate">
              {localizeUi("ui.game.gameinput.mapPosition")} {pendingMoveLabel}
            </span>
            {onClearPendingMove && (
              <button
                type="button"
                onClick={onClearPendingMove}
                className="inline-flex shrink-0 items-center justify-center text-foreground/45 transition-colors hover:text-foreground/80 ov-hit-y touch:-mr-2.5 touch:min-w-11"
                title={localizeUi("ui.game.gameinput.clearDestination")}
                aria-label={localizeUi("ui.game.gameinput.clearDestination")}
              >
                ✕
              </button>
            )}
          </div>
        </div>
      )}

      {/* Kept mounted while the DM talks to the party or the GM, so the DM screen still reaches the composer. */}
      {dmMode && onDmAssist && (
        <GameDmTools
          // One set of tools per game: an answer or a half-made move never carries over to another game.
          key={activeChat?.id ?? "none"}
          dmMode={dmMode}
          chatId={activeChat?.id ?? null}
          hidden={dmMode === "player" && addressMode !== "dmNarrate" && addressMode !== "dmDirect"}
          inline={inline}
          text={text}
          partyNames={dmPartyNames}
          onNote={onDmNote}
          onKeepFight={onKeepDmFight}
          onOpenScreen={onOpenDmScreen}
          disabled={draftDisabled}
          onAssist={onDmAssist}
          onText={(next) => {
            // A Draft or Polish that finishes after the DM moved to another game is dropped, never written there.
            if (activeChatIdRef.current !== toolsChatId) return;
            updateText(next);
            requestAnimationFrame(() => {
              if (inputRef.current) resizeChatInputTextarea(inputRef.current, DESKTOP_INPUT_MAX_HEIGHT);
              inputRef.current?.focus();
            });
          }}
        />
      )}

      <div
        ref={inputBarRef}
        className={getChatInputShellClass({
          className: cn(
            riskyInterrupt &&
              "[--mari-chat-owner-bg:color-mix(in_oklab,var(--color-red-500)_5%,transparent)] ring-1 ring-red-500/40 bg-red-500/5 shadow-[0_0_18px_-6px_rgba(248,113,113,0.55)]",
            forceInterrupt && "ring-1",
          ),
          hasContent:
            text.trim().length > 0 ||
            attachments.length > 0 ||
            !!queuedDice ||
            !!pendingMoveLabel ||
            canSubmitSpatialMove,
          crowded: speechToTextEnabled,
          inline,
          layout: "game",
        })}
        style={forceInterruptStyle}
      >
        {/* Left: Attach files + address selector */}
        {!hostedRoom && (
          <button
            onClick={() =>
              pickFiles({
                accept: "image/*,video/*,audio/*,.pdf,.txt,.md,.json,.csv",
                multiple: true,
                onSelect: handleFileUpload,
              })
            }
            aria-label={localizeUi("chat.input.attachFiles")}
            className={cn(
              // 40 px on touch screens, with a 44 px tall hit area (phone panel p8-06).
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-all active:scale-90 ov-hit-y touch:h-10 touch:w-10",
              attachments.length
                ? "bg-foreground/10 text-foreground/75 ring-1 ring-foreground/20 hover:bg-foreground/15"
                : "text-foreground/40 hover:bg-foreground/10 hover:text-foreground/70",
            )}
            title={localizeUi("chat.input.attachFiles")}
          >
            <Paperclip size={18} />
          </button>
        )}

        <div className="relative shrink-0">
          {addressMenuOpen && (
            <div
              ref={addressMenuRef}
              data-chat-input-popup="address"
              className="mari-menu mari-chat-style-surface mari-chat-input-popup absolute bottom-full left-0 z-20 mb-2 flex min-w-[11rem] flex-col gap-1 p-1.5"
            >
              {dmMode === "player" && (
                <button
                  onClick={() => handleAddressModeSelect("dmNarrate")}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                    addressMode === "dmNarrate"
                      ? "bg-foreground/10 text-foreground/85 ring-1 ring-foreground/15"
                      : "text-foreground/65 hover:bg-foreground/10 hover:text-foreground/85",
                  )}
                >
                  <Feather size={14} className="shrink-0" />
                  <span className="flex-1">{t("game.dm.input.modeNarrate")}</span>
                  {addressMode === "dmNarrate" && (
                    <span className="text-[0.625rem] uppercase tracking-wide">
                      {localizeUi("ui.game.gameinput.on")}
                    </span>
                  )}
                </button>
              )}
              {dmMode && (
                <button
                  onClick={() => handleAddressModeSelect("dmDirect")}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                    addressMode === "dmDirect"
                      ? "bg-foreground/10 text-foreground/85 ring-1 ring-foreground/15"
                      : "text-foreground/65 hover:bg-foreground/10 hover:text-foreground/85",
                  )}
                >
                  <Crown size={14} className="shrink-0" />
                  <span className="flex-1">{t("game.dm.input.modeDirect")}</span>
                  {addressMode === "dmDirect" && (
                    <span className="text-[0.625rem] uppercase tracking-wide">
                      {localizeUi("ui.game.gameinput.on")}
                    </span>
                  )}
                </button>
              )}
              {hasPartyMembers && (
                <button
                  onClick={() => handleAddressModeSelect("party")}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                    addressMode === "party"
                      ? "bg-foreground/10 text-foreground/85 ring-1 ring-foreground/15"
                      : "text-foreground/65 hover:bg-foreground/10 hover:text-foreground/85",
                  )}
                >
                  <Users size={14} className="shrink-0" />
                  <span className="flex-1">{localizeUi("ui.game.gameinput.talkToParty")}</span>
                  {addressMode === "party" && (
                    <span className="text-[0.625rem] uppercase tracking-wide">
                      {localizeUi("ui.game.gameinput.on")}
                    </span>
                  )}
                </button>
              )}
              <button
                onClick={() => handleAddressModeSelect("gm")}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                  addressMode === "gm"
                    ? "bg-foreground/10 text-foreground/85 ring-1 ring-foreground/15"
                    : "text-foreground/65 hover:bg-foreground/10 hover:text-foreground/85",
                )}
              >
                <MessageCircle size={14} className="shrink-0" />
                <span className="flex-1">{localizeUi("ui.game.gameinput.talkToGm")}</span>
                {addressMode === "gm" && (
                  <span className="text-[0.625rem] uppercase tracking-wide">{localizeUi("ui.game.gameinput.on")}</span>
                )}
              </button>
            </div>
          )}
          <button
            ref={addressButtonRef}
            onClick={() => setAddressMenuOpen((open) => !open)}
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-all active:scale-90 ov-hit-y touch:h-10 touch:w-10",
              addressMode === "party" || addressMode === "gm" || addressMode === "dmDirect"
                ? "bg-foreground/10 text-foreground/75 ring-1 ring-foreground/20 hover:bg-foreground/15"
                : "text-foreground/40 hover:bg-foreground/10 hover:text-foreground/70",
            )}
            title={addressTitle}
            aria-label={addressTitle}
            aria-haspopup="menu"
            aria-expanded={addressMenuOpen}
          >
            {addressMode === "dmNarrate" ? (
              <Feather size={18} />
            ) : addressMode === "dmDirect" ? (
              <Crown size={18} />
            ) : (
              <MessageSquare size={18} />
            )}
          </button>
        </div>

        <textarea
          data-chat-composer
          ref={inputRef}
          value={text}
          onChange={(e) => {
            const cursor = e.target.selectionStart;
            updateText(e.target.value);
            requestAnimationFrame(() => {
              inputRef.current?.setSelectionRange(cursor, cursor);
            });
            resizeChatInputTextarea(e.target, DESKTOP_INPUT_MAX_HEIGHT);
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            sessionConcluded
              ? t("game.input.sessionConcluded")
              : isStreaming
                ? t("game.input.prepareNextMove")
                : withSendKey(
                    addressMode === "party"
                      ? t("game.input.sayToParty")
                      : addressMode === "gm"
                        ? t("game.input.sayToGm")
                        : addressMode === "dmNarrate"
                          ? t("game.dm.input.narratePlaceholder")
                          : addressMode === "dmDirect"
                            ? t("game.dm.input.directPlaceholder")
                            : dmMode && !pendingMoveLabel
                              ? t("game.dm.input.actionPlaceholder")
                              : pendingMoveLabel
                                ? t("game.input.onArrival")
                                : themedDefaultPlaceholder,
                  )
          }
          disabled={draftDisabled}
          rows={1}
          className="min-w-0 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm leading-normal text-foreground outline-none placeholder:text-foreground/50 disabled:opacity-50"
          style={{ minHeight: 36, maxHeight: 120 }}
        />

        {sessionConcluded && onStartNewSession && (
          <button
            type="button"
            onClick={onStartNewSession}
            disabled={startNewSessionPending}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-xl bg-foreground/10 px-2 text-xs font-medium text-foreground/75 ring-1 ring-foreground/20 transition-colors hover:bg-foreground/15 disabled:cursor-not-allowed disabled:opacity-50 sm:px-3"
            title={t("game.input.startNewSession")}
            aria-label={t("game.input.startNewSession")}
          >
            {startNewSessionPending ? <Spinner size="sm" /> : <Play size={14} />}
            <span className="hidden sm:inline">{t("game.input.startNewSession")}</span>
          </button>
        )}

        {/* Right: Dice, Emoji (desktop), Send */}
        {riskyInterrupt && !queuedDice && (
          <span className="hidden text-[0.625rem] font-medium uppercase tracking-wide text-red-300/80 sm:inline">
            {localizeUi("ui.game.gameinput.usingDiceRecommended")}
          </span>
        )}
        {forceInterrupt && (
          <span
            className="hidden text-[0.625rem] font-medium uppercase tracking-wide sm:inline"
            style={{ color: "#20C20E", opacity: 0.9 }}
          >
            {localizeUi("ui.game.gameinput.forceInterrupting")}
          </span>
        )}
        <button
          type="button"
          onClick={() => setShowDice(!showDice)}
          aria-label={diceTitle}
          aria-expanded={showDice}
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-all active:scale-90 ov-hit-y touch:h-10 touch:w-10",
            showDice
              ? "bg-foreground/10 text-foreground/75 ring-1 ring-foreground/20 hover:bg-foreground/15"
              : "text-foreground/40 hover:bg-foreground/10 hover:text-foreground/70",
            riskyInterrupt &&
              !queuedDice &&
              "animate-pulse at-rest:animate-none text-red-300 ring-1 ring-red-400/60 shadow-[0_0_12px_-2px_rgba(248,113,113,0.85)] hover:text-red-200",
          )}
          title={diceTitle}
        >
          <Dices size={18} aria-hidden="true" />
        </button>

        <div className="relative hidden sm:block">
          <button
            type="button"
            ref={emojiButtonRef}
            onClick={() => setEmojiOpen((v) => !v)}
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-full transition-colors ov-hit-y touch:h-10 touch:w-10",
              emojiOpen
                ? "bg-foreground/10 text-foreground/75 ring-1 ring-foreground/20"
                : "text-foreground/40 hover:bg-foreground/10 hover:text-foreground/70",
            )}
            title={t("chat.input.emoji")}
            aria-label={t("chat.input.emoji")}
          >
            <Smile size={18} />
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

        {showDraftTranslateButton && (
          <button
            type="button"
            onClick={() => void handleTranslateDraft()}
            disabled={disabled || !text.trim() || isTranslatingDraft}
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-all duration-200 active:scale-90 ov-hit-y touch:h-10 touch:w-10",
              !disabled && text.trim() && !isTranslatingDraft
                ? "text-foreground/40 hover:bg-foreground/10 hover:text-foreground/70"
                : "text-foreground/25",
            )}
            title={t("chat.input.translateDraft")}
            aria-label={t("chat.input.translateDraft")}
          >
            {isTranslatingDraft ? <Spinner size="lg" /> : <Languages size={18} />}
          </button>
        )}

        {speechToTextEnabled && (
          <SpeechToTextButton disabled={disabled} onTranscript={handleSpeechTranscript} iconSize={18} />
        )}

        <button
          type="button"
          onClick={() => void handleSend()}
          disabled={
            disabled ||
            rollingQueuedDice ||
            (!text.trim() &&
              attachments.length === 0 &&
              !(pendingMoveLabel && (addressMode === "scene" || addressMode === "dmNarrate")) &&
              !canSubmitSpatialMove &&
              !queuedDice)
          }
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-all duration-200 active:scale-90 ov-hit-y touch:h-10 touch:w-10",
            (text.trim() ||
              attachments.length > 0 ||
              (pendingMoveLabel && (addressMode === "scene" || addressMode === "dmNarrate")) ||
              canSubmitSpatialMove ||
              queuedDice) &&
              !disabled &&
              !rollingQueuedDice
              ? "text-foreground/70 hover:bg-foreground/10 hover:text-foreground/90"
              : "text-foreground/25",
          )}
          aria-label={t("game.input.sendTurn")}
        >
          <Send size={18} />
        </button>
      </div>
    </div>
  );
}
