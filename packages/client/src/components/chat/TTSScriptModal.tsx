import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { TTSRoleplaySpeakerSegment } from "@marinara-engine/shared";
import {
  ChevronLeft,
  ChevronRight,
  Eraser,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { toast } from "sonner";
import { RpNpcVoicePicker } from "./RpNpcVoicePicker";
import { toastError } from "../../lib/error-text";
import { Modal } from "../ui/Modal";
import { Select } from "../ui/Select";
import { Spinner } from "../ui/Spinner";
import { Input, Textarea } from "../ui/Input";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { cn, generateClientId } from "../../lib/utils";
import type { CachedTTSVoiceRequest } from "../../lib/tts-dialogue";
import { ttsService } from "../../lib/tts-service";
import {
  allocateNextLineTake,
  allocateNextLineTakes,
  applyActiveTTSTakes,
  applyTakeToTTSVoiceRequest,
  clearLineTakes,
  clearLineTakesForMessage,
  collectAllTakeCacheRequests,
  getLineTakeState,
  getTTSTakesSnapshotVersion,
  migrateLineTakesForRequests,
  removeEarlierLineTake,
  removeLineTake,
  rollbackLineTake,
  selectEarlierLineTake,
  selectLineTake,
  settleLineTakeMigrations,
  subscribeTTSTakes,
  type TTSEarlierTake,
  type TTSLineTakeState,
} from "../../lib/tts-audio-takes";
import {
  extractRoleplayTTSSpeakers,
  mapTTSRequestOrigins,
  readCachedRoleplayTTSSegments,
  saveCachedRoleplayTTSSegments,
  type AddTTSWhisperSegments,
  type ExtractRoleplayTTSSpeakersInput,
  type TTSVoiceRequestSegmentOrigin,
} from "../../lib/tts-roleplay-speaker-extractor";

interface LineDraft {
  kind: "dialogue" | "narration";
  speaker: string;
  text: string;
  tone?: string;
  whisper?: Extract<TTSRoleplaySpeakerSegment, { kind: "dialogue" }>["whisper"];
}

interface ScriptLine {
  id: string;
  /** Index in `savedSegments`. A line that was added but not saved yet has none. */
  originIndex?: number;
}

interface LineClip {
  baseReq: CachedTTSVoiceRequest;
  /** Position among all clips of the message. */
  index: number;
  takeState: TTSLineTakeState;
}

const SMALL_BUTTON =
  "inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[var(--secondary)] px-2.5 py-1 text-[0.75rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-8";

export interface TTSScriptModalProps {
  open: boolean;
  onClose: () => void;
  messageId: string;
  swipeIndex: number;
  npcChatId?: string;
  canPickNpcVoice?: (name: string) => boolean;
  chatId: string;
  volume: number;
  usesSpeakerExtractor: boolean;
  /** Standard (non-extractor) base keyed voice requests before active takes are applied. */
  baseVoiceRequests: readonly CachedTTSVoiceRequest[];
  /** Builds base keyed voice requests and their segment/chunk origins from an extracted/edited segment list. */
  buildBaseRequestsWithOrigins: (segments: readonly TTSRoleplaySpeakerSegment[]) => {
    requests: CachedTTSVoiceRequest[];
    origins: TTSVoiceRequestSegmentOrigin[];
  };
  /** Deterministic cache key + prompt input when the Roleplay speaker extractor is active. */
  extractorInfo: {
    extractorInput: ExtractRoleplayTTSSpeakersInput;
    speakersCacheKey: string;
    /** Adds the reply's whispers to your persona, which the extractor never sees. */
    addWhispers: AddTTSWhisperSegments;
  } | null;
  /** Suggested speaker names for the speaker input datalist (chat characters + persona + Narrator). */
  speakerSuggestions: readonly string[];
  /** Plays the full message (optionally with explicit take-applied requests). */
  onPlayMessage: (
    overrideRequests?: CachedTTSVoiceRequest[],
    options?: { throwOnError?: boolean; onChunkReady?: (request: CachedTTSVoiceRequest, index: number) => void },
  ) => Promise<void>;
}

function toScriptLines(segments: readonly TTSRoleplaySpeakerSegment[] | null): ScriptLine[] {
  return (segments ?? []).map((_segment, originIndex) => ({ id: generateClientId(), originIndex }));
}

function toDraft(segment: TTSRoleplaySpeakerSegment): LineDraft {
  return segment.kind === "narration"
    ? { kind: "narration", speaker: "", text: segment.text }
    : { kind: "dialogue", speaker: segment.speaker, text: segment.text, tone: segment.tone, whisper: segment.whisper };
}

function isDraftChanged(draft: LineDraft, segment: TTSRoleplaySpeakerSegment | undefined): boolean {
  if (!segment) return Boolean(draft.text.trim());
  const saved = toDraft(segment);
  return draft.kind !== saved.kind || draft.text !== saved.text || draft.speaker !== saved.speaker;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export function TTSScriptModal({
  open,
  onClose,
  messageId,
  swipeIndex,
  npcChatId,
  canPickNpcVoice,
  chatId,
  volume,
  usesSpeakerExtractor,
  baseVoiceRequests,
  buildBaseRequestsWithOrigins,
  extractorInfo,
  speakerSuggestions,
  onPlayMessage,
}: TTSScriptModalProps) {
  const { t: localizeUi } = useUiTranslation();
  const speakerDatalistId = useId();

  // Re-render whenever per-line take selections/lists change.
  const takesVersion = useSyncExternalStore(subscribeTTSTakes, getTTSTakesSnapshotVersion, getTTSTakesSnapshotVersion);

  const [ttsState, setTTSState] = useState(ttsService.getState());
  const [ttsActiveId, setTTSActiveId] = useState<string | null>(ttsService.getActiveId());
  useEffect(
    () =>
      ttsService.subscribe((state, id) => {
        setTTSState(state);
        setTTSActiveId(id);
      }),
    [],
  );

  const [loadingScript, setLoadingScript] = useState(false);
  const [scriptResolvedKey, setScriptResolvedKey] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [savingScript, setSavingScript] = useState(false);
  const [clearingTakes, setClearingTakes] = useState(false);
  const [regeneratingAll, setRegeneratingAll] = useState(false);
  const [regeneratingLineIndex, setRegeneratingLineIndex] = useState<number | null>(null);
  const [savedSegments, setSavedSegments] = useState<TTSRoleplaySpeakerSegment[] | null>(null);
  const [lines, setLines] = useState<ScriptLine[]>([]);
  /** The lines open for editing, by line id. */
  const [drafts, setDrafts] = useState<Record<string, LineDraft>>({});

  const speakersCacheKey = usesSpeakerExtractor ? (extractorInfo?.speakersCacheKey ?? null) : null;
  const activeSpeakersCacheKeyRef = useRef<string | null>(open ? speakersCacheKey : null);
  const addWhispersRef = useRef(extractorInfo?.addWhispers);
  const saveOpIdRef = useRef(0);
  const extractOpIdRef = useRef(0);

  useEffect(() => {
    activeSpeakersCacheKeyRef.current = open ? speakersCacheKey : null;
    addWhispersRef.current = extractorInfo?.addWhispers;
  }, [extractorInfo, open, speakersCacheKey]);

  useEffect(() => {
    if (!open || !speakersCacheKey) {
      setLoadingScript(false);
      if (!speakersCacheKey) {
        setScriptResolvedKey(null);
        setSavedSegments(null);
        setLines([]);
        setDrafts({});
      }
      return;
    }
    let cancelled = false;
    setLoadingScript(true);
    setScriptResolvedKey(null);
    void readCachedRoleplayTTSSegments(speakersCacheKey, addWhispersRef.current)
      .then((segments) => {
        if (cancelled || activeSpeakersCacheKeyRef.current !== speakersCacheKey) return;
        setSavedSegments(segments);
        setLines(toScriptLines(segments));
        setDrafts({});
        setScriptResolvedKey(speakersCacheKey);
      })
      .finally(() => {
        if (!cancelled) setLoadingScript(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, speakersCacheKey]);

  const scriptLoading = Boolean(
    usesSpeakerExtractor && speakersCacheKey && (loadingScript || scriptResolvedKey !== speakersCacheKey),
  );

  const changedDraftIds = useMemo(
    () =>
      lines
        .filter(({ id, originIndex }) => {
          const draft = drafts[id];
          return draft && isDraftChanged(draft, originIndex === undefined ? undefined : savedSegments?.[originIndex]);
        })
        .map(({ id }) => id),
    [drafts, lines, savedSegments],
  );

  const activeBase = useMemo(() => {
    if (usesSpeakerExtractor && savedSegments !== null) return buildBaseRequestsWithOrigins(savedSegments);
    // Without a script the message is read as its plain lines, so those are the ones to show.
    return { requests: usesSpeakerExtractor && scriptLoading ? [] : [...baseVoiceRequests], origins: [] };
  }, [baseVoiceRequests, buildBaseRequestsWithOrigins, savedSegments, scriptLoading, usesSpeakerExtractor]);
  const activeBaseRequests = activeBase.requests;

  // Another voice makes every line it reads a new clip. The takes recorded so far stay with their lines.
  // A saved edit changes `savedSegments` too and carries its takes over itself.
  const shownRef = useRef<{ segments: typeof savedSegments; requests: readonly CachedTTSVoiceRequest[] } | null>(null);
  useEffect(() => {
    if (!open || scriptLoading) {
      shownRef.current = null;
      return;
    }
    const shown = shownRef.current;
    shownRef.current = { segments: savedSegments, requests: activeBaseRequests };
    if (
      shown?.segments !== savedSegments ||
      shown.requests.length !== activeBaseRequests.length ||
      shown.requests.some((request, index) => request.text !== activeBaseRequests[index]!.text) ||
      shown.requests.every((request, index) => request.cacheKey === activeBaseRequests[index]!.cacheKey)
    )
      return;
    void migrateLineTakesForRequests(shown.requests, activeBaseRequests, {
      originIndices: activeBaseRequests.map((_request, index) => index),
    }).catch((err) => console.warn("[TTS] Keeping takes after a voice change failed:", err));
  }, [activeBaseRequests, open, savedSegments, scriptLoading]);

  const ttsBusy = ttsState === "loading" || ttsState === "playing" || ttsState === "paused" || ttsState === "blocked";
  const lineActivePrefix = `${messageId}:line:`;
  const isMessagePlaying = ttsActiveId === messageId && ttsBusy;
  const isAnyMessagePlaybackActive =
    ttsBusy && (ttsActiveId === messageId || Boolean(ttsActiveId?.startsWith(lineActivePrefix)));
  const draftLocked =
    scriptLoading || extracting || savingScript || clearingTakes || regeneratingAll || regeneratingLineIndex !== null;
  const missingScript = usesSpeakerExtractor && !scriptLoading && savedSegments === null;

  /** Playback started and left no script behind, so the plain lines are what you hear. */
  const [playingWithoutScript, setPlayingWithoutScript] = useState(false);

  // Reading the message can extract its script, also when it is then stopped, blocked or fails. Pick that one up;
  // this never asks the extractor itself.
  useEffect(() => {
    if (!open || !missingScript || ttsState === "loading" || !speakersCacheKey) return;
    let cancelled = false;
    void readCachedRoleplayTTSSegments(speakersCacheKey, addWhispersRef.current).then((segments) => {
      if (cancelled) return;
      if (!segments) {
        setPlayingWithoutScript(true);
        return;
      }
      setSavedSegments(segments);
      setLines(toScriptLines(segments));
      setDrafts({});
    });
    return () => {
      cancelled = true;
      setPlayingWithoutScript(false);
    };
  }, [missingScript, open, speakersCacheKey, ttsState]);

  const globalActionDisabled = scriptLoading || extracting || savingScript || clearingTakes || regeneratingAll;

  // A line being played is known by its position, which a changed script moves.
  const stopLinePlayback = useCallback(() => {
    if (ttsService.getActiveId()?.startsWith(lineActivePrefix)) ttsService.stop();
  }, [lineActivePrefix]);

  /** Save the script as `nextLines`, taking the text of `draftIds` from their open edits. */
  const saveLines = useCallback(
    async (
      nextLines: readonly ScriptLine[],
      draftIds: readonly string[],
      showSuccessToast: boolean,
    ): Promise<TTSRoleplaySpeakerSegment[] | null> => {
      if (!speakersCacheKey || !savedSegments || draftLocked) return null;
      const targetKey = speakersCacheKey;
      const previousBuilt = buildBaseRequestsWithOrigins(savedSegments);
      const nextSegments: TTSRoleplaySpeakerSegment[] = [];
      const savedLines: ScriptLine[] = [];
      for (const [index, line] of nextLines.entries()) {
        const draft = draftIds.includes(line.id) ? drafts[line.id] : undefined;
        if (!draft) {
          const segment = line.originIndex === undefined ? undefined : savedSegments[line.originIndex];
          // A new line that is not being saved now stays open and out of the script.
          if (!segment) continue;
          nextSegments.push(segment);
          savedLines.push(line);
          continue;
        }
        const text = draft.text.trim();
        const speaker = draft.speaker.trim();
        const number = index + 1;
        if (!text) {
          toast.error(localizeUi("ui.chat.ttsscriptmodal.validationEmptyText", { number }));
          return null;
        }
        if (draft.kind === "dialogue" && !speaker) {
          toast.error(localizeUi("ui.chat.ttsscriptmodal.validationEmptySpeaker", { number }));
          return null;
        }
        const tone = draft.tone?.trim();
        nextSegments.push(
          draft.kind === "narration"
            ? { kind: "narration", text }
            : {
                kind: "dialogue",
                speaker,
                text,
                ...(tone ? { tone } : {}),
                ...(draft.whisper ? { whisper: draft.whisper } : {}),
              },
        );
        savedLines.push(line);
      }

      stopLinePlayback();
      const opId = (saveOpIdRef.current += 1);
      setSavingScript(true);
      try {
        const saved = await saveCachedRoleplayTTSSegments(targetKey, nextSegments, { userEdited: true });
        if (activeSpeakersCacheKeyRef.current === targetKey) {
          const savedPositions = new Map(savedLines.map((line, index) => [line.id, index]));
          setSavedSegments(saved);
          setScriptResolvedKey(targetKey);
          setLines(nextLines.map(({ id }) => ({ id, originIndex: savedPositions.get(id) })));
          setDrafts((current) =>
            Object.fromEntries(
              Object.entries(current).filter(
                ([id]) => !draftIds.includes(id) && nextLines.some((line) => line.id === id),
              ),
            ),
          );
          if (showSuccessToast) {
            toast.success(localizeUi("ui.chat.ttsscriptmodal.saveSuccess"));
          }
        }
        if (previousBuilt.requests.length > 0) {
          const nextBuilt = buildBaseRequestsWithOrigins(saved);
          const origins = mapTTSRequestOrigins(
            previousBuilt,
            nextBuilt,
            savedLines.map((line) => line.originIndex),
          );
          try {
            await migrateLineTakesForRequests(previousBuilt.requests, nextBuilt.requests, {
              ...origins,
              purgeObsolete: true,
            });
          } catch (migrationErr) {
            console.warn("[TTS] Migrating line takes after script save failed:", migrationErr);
          }
        }
        return saved;
      } catch (err) {
        console.warn("[TTS] Saving edited script failed:", err);
        if (activeSpeakersCacheKeyRef.current === targetKey) {
          toast.error(localizeUi("ui.chat.ttsscriptmodal.saveFailed"));
        }
        return null;
      } finally {
        if (saveOpIdRef.current === opId) {
          setSavingScript(false);
        }
      }
    },
    [buildBaseRequestsWithOrigins, draftLocked, drafts, localizeUi, savedSegments, speakersCacheKey, stopLinePlayback],
  );

  const confirmDiscard = useCallback(
    async () =>
      changedDraftIds.length === 0 ||
      (await showConfirmDialog({
        title: localizeUi("editor.saveState.revertConfirm.title"),
        message: localizeUi("editor.saveState.revertConfirm.message"),
        confirmLabel: localizeUi("editor.saveState.revertConfirm.confirm"),
        tone: "destructive",
      })),
    [changedDraftIds, localizeUi],
  );

  const handleClose = useCallback(async () => {
    if (!(await confirmDiscard())) return;
    setLines((current) => current.filter((line) => line.originIndex !== undefined));
    setDrafts({});
    onClose();
  }, [confirmDiscard, onClose]);

  const handleExtractScript = useCallback(async (): Promise<TTSRoleplaySpeakerSegment[] | null> => {
    if (!extractorInfo || draftLocked) return null;
    const targetKey = extractorInfo.speakersCacheKey;
    const previousBaseRequests = savedSegments ? buildBaseRequestsWithOrigins(savedSegments).requests : [];
    stopLinePlayback();
    const opId = (extractOpIdRef.current += 1);
    setExtracting(true);
    try {
      const response = await extractRoleplayTTSSpeakers(extractorInfo.extractorInput);
      const saved = extractorInfo.addWhispers(
        await saveCachedRoleplayTTSSegments(targetKey, response.segments, { userEdited: false }),
      );
      if (activeSpeakersCacheKeyRef.current === targetKey) {
        setSavedSegments(saved);
        setLines(toScriptLines(saved));
        setDrafts({});
        setScriptResolvedKey(targetKey);
        toast.success(localizeUi("ui.chat.ttsscriptmodal.extractSuccess"));
      }
      if (previousBaseRequests.length > 0) {
        try {
          await migrateLineTakesForRequests(previousBaseRequests, buildBaseRequestsWithOrigins(saved).requests, {
            purgeObsolete: true,
          });
        } catch (migrationErr) {
          console.warn("[TTS] Migrating line takes after script extraction failed:", migrationErr);
        }
      }
      return saved;
    } catch (err) {
      console.warn("[TTS] Extracting speaker script failed:", err);
      if (activeSpeakersCacheKeyRef.current === targetKey) {
        toastError(err, localizeUi("ui.chat.ttsscriptmodal.extractFailed"));
      }
      return null;
    } finally {
      if (extractOpIdRef.current === opId) {
        setExtracting(false);
      }
    }
  }, [buildBaseRequestsWithOrigins, draftLocked, extractorInfo, localizeUi, savedSegments, stopLinePlayback]);

  const handleReExtract = useCallback(async () => {
    if (await confirmDiscard()) await handleExtractScript();
  }, [confirmDiscard, handleExtractScript]);

  const defaultSpeaker = speakerSuggestions.find((name) => name.toLowerCase() !== "narrator") ?? "";

  const handleAddLine = useCallback(() => {
    if (draftLocked) return;
    const lastDialogue = [...(savedSegments ?? [])].reverse().find((segment) => segment.kind === "dialogue");
    const id = generateClientId();
    setLines((current) => [...current, { id }]);
    setDrafts((current) => ({
      ...current,
      [id]: {
        kind: "dialogue",
        speaker: lastDialogue?.kind === "dialogue" ? lastDialogue.speaker : defaultSpeaker,
        text: "",
      },
    }));
  }, [defaultSpeaker, draftLocked, savedSegments]);

  const updateDraft = useCallback((id: string, patch: Partial<LineDraft>) => {
    setDrafts((current) => (current[id] ? { ...current, [id]: { ...current[id], ...patch } } : current));
  }, []);

  const editButtonId = (id: string) => `${speakerDatalistId}-edit-${id}`;
  // Closing an edit removes the focused field; the line's Edit button is where it was opened from.
  const focusEditButton = (id: string) =>
    requestAnimationFrame(() => document.getElementById(editButtonId(id))?.focus({ preventScroll: true }));

  const handleCancelEdit = useCallback((line: ScriptLine) => {
    setDrafts(({ [line.id]: _closed, ...rest }) => rest);
    if (line.originIndex === undefined) setLines((current) => current.filter(({ id }) => id !== line.id));
  }, []);

  const handleRemoveLine = useCallback(
    (line: ScriptLine) => {
      if (line.originIndex === undefined) handleCancelEdit(line);
      else
        void saveLines(
          lines.filter(({ id }) => id !== line.id),
          [],
          true,
        );
    },
    [handleCancelEdit, lines, saveLines],
  );

  const ensureSavedBaseRequests = useCallback(async (): Promise<readonly CachedTTSVoiceRequest[] | null> => {
    if (changedDraftIds.length === 0) return activeBaseRequests;
    const saved = await saveLines(lines, changedDraftIds, false);
    return saved && buildBaseRequestsWithOrigins(saved).requests;
  }, [activeBaseRequests, buildBaseRequestsWithOrigins, changedDraftIds, lines, saveLines]);

  const handlePlayLine = useCallback(
    async (baseReq: CachedTTSVoiceRequest, index: number) => {
      const activeId = `${lineActivePrefix}${index}`;
      if (ttsService.getActiveId() === activeId && ttsBusy) {
        ttsService.stop();
        return;
      }
      const activeReq = applyActiveTTSTakes([baseReq])[0]!;
      try {
        await ttsService.speakSequence([activeReq], activeId, {
          chatId,
          volume,
          throwOnError: true,
        });
      } catch (err) {
        if (!isAbortError(err)) {
          console.warn("[TTS] Line audition failed:", err);
          toastError(err, localizeUi("ui.chat.ttsscriptmodal.playLineFailed"));
        }
      }
    },
    [chatId, lineActivePrefix, localizeUi, ttsBusy, volume],
  );

  const handleNewLineTake = useCallback(
    async (baseReq: CachedTTSVoiceRequest, index: number) => {
      const activeId = `${lineActivePrefix}${index}`;
      const targetKey = activeSpeakersCacheKeyRef.current;
      const finish = () => setRegeneratingLineIndex((current) => (current === index ? null : current));
      setRegeneratingLineIndex(index);
      // A voice change can still be moving this line's takes, and would drop a take made before it is done.
      await settleLineTakeMigrations();
      if (activeSpeakersCacheKeyRef.current !== targetKey) return finish();
      const { nextTake, previousActiveTake, previousActiveEarlier } = allocateNextLineTake(baseReq.cacheKey);
      const nextReq = applyTakeToTTSVoiceRequest(baseReq, nextTake);
      try {
        await ttsService.speakSequence([nextReq], activeId, {
          chatId,
          volume,
          throwOnError: true,
        });
      } catch (err) {
        if (!isAbortError(err)) {
          console.warn("[TTS] Generating new line take failed:", err);
          toastError(err, localizeUi("ui.chat.ttsscriptmodal.newTakeFailed"));
        }
      } finally {
        const cached = await ttsService.hasCachedAudio(nextReq);
        if (!cached) {
          rollbackLineTake(baseReq.cacheKey, nextTake, previousActiveTake, previousActiveEarlier);
        }
        finish();
      }
    },
    [chatId, lineActivePrefix, localizeUi, volume],
  );

  const handleDeleteLineTake = useCallback(
    async (baseReq: CachedTTSVoiceRequest, take: number | TTSEarlierTake, lineActiveId: string) => {
      if (ttsService.getActiveId() === lineActiveId || ttsService.getActiveId() === messageId) {
        ttsService.stop();
      }
      try {
        if (typeof take === "number") await removeLineTake(baseReq.cacheKey, take, baseReq.cacheAliases);
        else await removeEarlierLineTake(baseReq.cacheKey, take.cacheKey);
      } catch (err) {
        console.warn("[TTS] Deleting take failed:", err);
        toast.error(localizeUi("ui.chat.ttsscriptmodal.deleteTakeFailed"));
      }
    },
    [localizeUi, messageId],
  );

  const handlePlayMessage = useCallback(async () => {
    if (isMessagePlaying) {
      ttsService.stop();
      return;
    }
    const targetKey = activeSpeakersCacheKeyRef.current;
    const baseLines = await ensureSavedBaseRequests();
    if (!baseLines || activeSpeakersCacheKeyRef.current !== targetKey) return;
    if (usesSpeakerExtractor && savedSegments === null) {
      await onPlayMessage(undefined);
      return;
    }
    if (baseLines.length === 0) return;
    await onPlayMessage(applyActiveTTSTakes(baseLines));
  }, [ensureSavedBaseRequests, isMessagePlaying, onPlayMessage, savedSegments, usesSpeakerExtractor]);

  const handleNewTakeAllLines = useCallback(async () => {
    if (globalActionDisabled) return;
    const targetKey = activeSpeakersCacheKeyRef.current;
    let baseLines: readonly CachedTTSVoiceRequest[] | null;
    if (usesSpeakerExtractor && extractorInfo && savedSegments === null) {
      const extracted = await handleExtractScript();
      if (!extracted) return;
      baseLines = buildBaseRequestsWithOrigins(extracted).requests;
    } else {
      baseLines = await ensureSavedBaseRequests();
    }
    // Closing the window while the script was extracted or saved: nothing starts to speak afterwards.
    if (!baseLines || baseLines.length === 0 || activeSpeakersCacheKeyRef.current !== targetKey) return;

    setRegeneratingAll(true);
    await settleLineTakeMigrations();
    if (activeSpeakersCacheKeyRef.current !== targetKey) {
      setRegeneratingAll(false);
      return;
    }
    const batchAllocations = allocateNextLineTakes(baseLines.map((baseReq) => baseReq.cacheKey));
    const allocated = baseLines.map((baseReq, index) => ({
      baseReq,
      ...batchAllocations[index]!,
    }));
    const nextRequests = allocated.map(({ baseReq, nextTake }) => applyTakeToTTSVoiceRequest(baseReq, nextTake));

    const generatedIndexes = new Set<number>();
    try {
      await onPlayMessage(nextRequests, {
        throwOnError: true,
        onChunkReady: (_request, index) => {
          generatedIndexes.add(index);
        },
      });
    } catch (err) {
      if (!isAbortError(err)) {
        console.warn("[TTS] Generating new takes for all lines failed:", err);
        toastError(err, localizeUi("ui.chat.ttsscriptmodal.newTakeFailed"));
      }
    } finally {
      let evictedCount = 0;
      for (let index = 0; index < allocated.length; index += 1) {
        const { baseReq, nextTake, previousActiveTake, previousActiveEarlier } = allocated[index]!;
        const nextReq = applyTakeToTTSVoiceRequest(baseReq, nextTake);
        const cached = await ttsService.hasCachedAudio(nextReq);
        if (!cached) {
          rollbackLineTake(baseReq.cacheKey, nextTake, previousActiveTake, previousActiveEarlier);
          // Only report eviction when synthesis actually completed for this line before its clip left cache.
          if (generatedIndexes.has(index)) evictedCount += 1;
        }
      }
      if (evictedCount > 0) {
        toast.info(localizeUi("ui.chat.ttsscriptmodal.batchEvictedNotice", { count: evictedCount }));
      }
      setRegeneratingAll(false);
    }
  }, [
    buildBaseRequestsWithOrigins,
    ensureSavedBaseRequests,
    extractorInfo,
    globalActionDisabled,
    handleExtractScript,
    localizeUi,
    onPlayMessage,
    savedSegments,
    usesSpeakerExtractor,
  ]);

  const handleClearAllTakes = useCallback(async () => {
    if (globalActionDisabled) return;
    if (isAnyMessagePlaybackActive) {
      ttsService.stop();
    }
    setClearingTakes(true);
    try {
      await settleLineTakeMigrations();
      const allBase = [...baseVoiceRequests, ...activeBaseRequests];
      await ttsService.clearCachedAudio(collectAllTakeCacheRequests(allBase));
      clearLineTakes(allBase.map((request) => request.cacheKey));
      await clearLineTakesForMessage(messageId);
      toast.success(localizeUi("ui.chat.ttsscriptmodal.clearAllTakesSuccess"));
    } catch (err) {
      console.warn("[TTS] Clearing all takes failed:", err);
      toast.error(localizeUi("ui.chat.ttsscriptmodal.clearAllTakesFailed"));
    } finally {
      setClearingTakes(false);
    }
  }, [activeBaseRequests, baseVoiceRequests, globalActionDisabled, isAnyMessagePlaybackActive, localizeUi, messageId]);

  // An unsaved line counts: both actions save open edits first.
  const hasPlayableLines = activeBaseRequests.length > 0 || missingScript || changedDraftIds.length > 0;
  const canPlayMessage =
    isMessagePlaying || (!globalActionDisabled && !(ttsBusy && !isMessagePlaying) && hasPlayableLines);

  const footer = (
    <>
      <button
        type="button"
        onClick={() => void handlePlayMessage()}
        disabled={!canPlayMessage}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3.5 py-2 text-[0.8125rem] font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
      >
        {isMessagePlaying && ttsState === "loading" ? (
          <Spinner size="sm" />
        ) : isMessagePlaying ? (
          <Square size="0.8125rem" className="shrink-0" />
        ) : (
          <Play size="0.8125rem" className="shrink-0" />
        )}
        {isMessagePlaying
          ? localizeUi("ui.chat.ttsscriptmodal.stop")
          : localizeUi("ui.chat.ttsscriptmodal.playMessage")}
      </button>
      <button
        type="button"
        onClick={() => void handleNewTakeAllLines()}
        disabled={globalActionDisabled || ttsBusy || !hasPlayableLines}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--secondary)] px-3 py-2 text-[0.8125rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-45"
      >
        {regeneratingAll ? <Spinner size="sm" /> : <RefreshCw size="0.8125rem" className="shrink-0" />}
        {localizeUi("ui.chat.ttsscriptmodal.newTakeAllLines")}
      </button>
      <button
        type="button"
        onClick={() => void handleClearAllTakes()}
        disabled={globalActionDisabled || (ttsBusy && !isAnyMessagePlaybackActive) || activeBaseRequests.length === 0}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--secondary)] px-3 py-2 text-[0.8125rem] font-medium text-[var(--destructive)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-45 sm:mr-auto"
      >
        {clearingTakes ? <Spinner size="sm" /> : <Eraser size="0.8125rem" className="shrink-0" />}
        {localizeUi("ui.chat.ttsscriptmodal.clearAllTakes")}
      </button>
    </>
  );

  // Reference takesVersion so React keeps the take-store subscription live in strict renders.
  const clips = useMemo<LineClip[]>(
    () =>
      activeBaseRequests.map((baseReq, index) => ({
        baseReq,
        index,
        takeState: getLineTakeState(baseReq.cacheKey),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeBaseRequests, takesVersion],
  );

  // Clips are placed under their line by origin: one line can own several, or none.
  const clipsByLine = new Map<number, LineClip[]>();
  clips.forEach((clip) => {
    const line = activeBase.origins[clip.index]?.segmentIndex;
    if (line !== undefined) clipsByLine.set(line, [...(clipsByLine.get(line) ?? []), clip]);
  });

  const renderHeader = (number: number, speaker: string, action?: ReactNode) => (
    <div className="flex items-center gap-2">
      <span className="shrink-0 font-mono text-[0.75rem] font-medium text-[var(--muted-foreground)]">
        {localizeUi("ui.chat.ttsscriptmodal.lineNumber", { number })}
      </span>
      <span className="inline-flex min-w-0 items-center rounded-md bg-[var(--secondary)] px-2 py-0.5 text-[0.75rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)]">
        <span className="truncate">{speaker || localizeUi("ui.chat.chatmessage.narrator")}</span>
      </span>
      {action && <div className="ml-auto shrink-0">{action}</div>}
    </div>
  );

  const renderVoicePicker = (speaker: string) =>
    npcChatId && speaker.trim() && canPickNpcVoice?.(speaker) ? (
      <RpNpcVoicePicker chatId={npcChatId} target={speaker} reply={{ messageId, swipeIndex }} />
    ) : null;

  const renderText = (text: string) => (
    <p className="whitespace-pre-wrap break-words text-[0.8125rem] leading-relaxed text-[var(--foreground)]">{text}</p>
  );

  /** What an earlier take has that the line no longer does. */
  const describeEarlierTake = (take: TTSEarlierTake, current: CachedTTSVoiceRequest) =>
    [
      take.voice && take.voice !== current.voice
        ? localizeUi("ui.chat.ttsscriptmodal.earlierVoice", { voice: take.voice })
        : "",
      take.text !== current.text ? localizeUi("ui.chat.ttsscriptmodal.earlierText", { text: take.text }) : "",
    ]
      .filter(Boolean)
      .join(" · ") || localizeUi("ui.chat.ttsscriptmodal.earlierSettings");

  const renderClipControls = ({ baseReq, index, takeState }: LineClip) => {
    const activeId = `${lineActivePrefix}${index}`;
    const isLineActive = ttsActiveId === activeId && ttsBusy;
    const isLineLoading = isLineActive && ttsState === "loading";
    const isLineRegenerating = regeneratingLineIndex === index;
    const takes: Array<number | TTSEarlierTake> = [...(takeState.earlier ?? []), ...takeState.takes];
    const activePos = Math.max(
      0,
      takes.findIndex((take) =>
        typeof take === "number"
          ? !takeState.activeEarlier && take === takeState.activeTake
          : take.cacheKey === takeState.activeEarlier,
      ),
    );
    const activeTake = takes[activePos]!;
    const totalTakes = takes.length;
    const earlierTake = typeof activeTake === "number" ? null : activeTake;
    const selectTake = (take: number | TTSEarlierTake | undefined) => {
      if (typeof take === "number") selectLineTake(baseReq.cacheKey, take);
      else if (take) selectEarlierLineTake(baseReq.cacheKey, take.cacheKey);
    };
    const lineControlsBusy =
      globalActionDisabled ||
      (ttsBusy && !isLineActive) ||
      (regeneratingLineIndex !== null && regeneratingLineIndex !== index);

    return (
      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => void handlePlayLine(baseReq, index)}
          disabled={!isLineActive && lineControlsBusy}
          className={SMALL_BUTTON}
        >
          {isLineLoading ? (
            <Spinner size="sm" />
          ) : isLineActive ? (
            <Square size="0.75rem" className="shrink-0" />
          ) : (
            <Play size="0.75rem" className="shrink-0" />
          )}
          {isLineActive ? localizeUi("ui.chat.ttsscriptmodal.stop") : localizeUi("ui.chat.ttsscriptmodal.playLine")}
        </button>

        <button
          type="button"
          onClick={() => void handleNewLineTake(baseReq, index)}
          disabled={globalActionDisabled || ttsBusy || regeneratingLineIndex !== null}
          className={SMALL_BUTTON}
        >
          {isLineRegenerating ? <Spinner size="sm" /> : <RefreshCw size="0.75rem" className="shrink-0" />}
          {localizeUi("ui.chat.ttsscriptmodal.newTake")}
        </button>

        {totalTakes > 1 && (
          <>
            <div className="inline-flex min-h-11 items-center rounded-lg bg-[var(--background)] sm:min-h-8 ring-1 ring-[var(--border)]">
              <button
                type="button"
                onClick={() => selectTake(takes[activePos - 1])}
                disabled={activePos <= 0 || globalActionDisabled || ttsBusy}
                title={localizeUi("ui.chat.ttsscriptmodal.previousTake")}
                aria-label={localizeUi("ui.chat.ttsscriptmodal.previousTake")}
                className="inline-flex h-11 w-11 sm:h-8 sm:w-7 items-center justify-center rounded-l-lg text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ChevronLeft size="0.875rem" />
              </button>
              <span className="px-2 text-[0.75rem] font-medium tabular-nums text-[var(--foreground)]">
                {localizeUi("ui.chat.ttsscriptmodal.takeCounter", {
                  current: activePos + 1,
                  total: totalTakes,
                })}
              </span>
              <button
                type="button"
                onClick={() => selectTake(takes[activePos + 1])}
                disabled={activePos >= totalTakes - 1 || globalActionDisabled || ttsBusy}
                title={localizeUi("ui.chat.ttsscriptmodal.nextTake")}
                aria-label={localizeUi("ui.chat.ttsscriptmodal.nextTake")}
                className="inline-flex h-11 w-11 sm:h-8 sm:w-7 items-center justify-center rounded-r-lg text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ChevronRight size="0.875rem" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleDeleteLineTake(baseReq, activeTake, activeId)}
              disabled={globalActionDisabled || regeneratingLineIndex !== null}
              title={localizeUi("ui.chat.ttsscriptmodal.deleteTake")}
              aria-label={localizeUi("ui.chat.ttsscriptmodal.deleteTake")}
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-[var(--secondary)] sm:h-8 sm:w-8 text-[var(--destructive)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Trash2 size="0.75rem" />
            </button>
          </>
        )}
        {earlierTake && (
          <p className="w-full break-words text-[0.75rem] text-[var(--muted-foreground)]">
            {describeEarlierTake(earlierTake, baseReq)}
          </p>
        )}
      </div>
    );
  };

  const cardClass = "space-y-2 rounded-xl border border-[var(--border)] bg-[var(--muted)]/20 p-3";

  const renderEditor = (line: ScriptLine, draft: LineDraft, number: number) => (
    <form
      key={line.id}
      className={cn(cardClass, "border-[var(--primary)]/60")}
      onSubmit={(event) => {
        event.preventDefault();
        void saveLines(lines, [line.id], true).then((saved) => saved && focusEditButton(line.id));
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="shrink-0 font-mono text-[0.75rem] font-medium text-[var(--muted-foreground)]">
          {localizeUi("ui.chat.ttsscriptmodal.lineNumber", { number })}
        </span>
        <Select
          label={localizeUi("ui.chat.ttsscriptmodal.lineKindLabel", { number })}
          value={draft.kind}
          disabled={draftLocked}
          fitLongestOption
          options={[
            { value: "dialogue", label: localizeUi("ui.chat.ttsscriptmodal.dialogueKind") },
            { value: "narration", label: localizeUi("ui.chat.ttsscriptmodal.narrationKind") },
          ]}
          onChange={(kind) =>
            updateDraft(line.id, { kind, speaker: kind === "dialogue" ? draft.speaker || defaultSpeaker : "" })
          }
          className="mari-chrome-field"
        />
        {draft.kind === "dialogue" ? (
          <Input
            type="text"
            list={speakerDatalistId}
            value={draft.speaker}
            disabled={draftLocked}
            onChange={(event) => updateDraft(line.id, { speaker: event.target.value })}
            placeholder={localizeUi("ui.chat.ttsscriptmodal.speakerPlaceholder")}
            aria-label={localizeUi("ui.chat.ttsscriptmodal.speakerLabel", { number })}
            className="min-w-[8rem] flex-1"
          />
        ) : (
          <span className="flex-1 text-[0.8125rem] font-medium text-[var(--muted-foreground)]">
            {localizeUi("ui.chat.chatmessage.narrator")}
          </span>
        )}
        <button
          type="button"
          onClick={() => handleRemoveLine(line)}
          disabled={draftLocked}
          title={localizeUi("ui.chat.ttsscriptmodal.removeLine")}
          aria-label={localizeUi("ui.chat.ttsscriptmodal.removeLine")}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--destructive)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-45 sm:h-8 sm:w-8"
        >
          <Trash2 size="0.875rem" />
        </button>
      </div>
      <Textarea
        autoFocus
        rows={Math.min(8, Math.max(2, Math.ceil(draft.text.length / 80)))}
        value={draft.text}
        disabled={draftLocked}
        onChange={(event) => updateDraft(line.id, { text: event.target.value })}
        placeholder={localizeUi("ui.chat.ttsscriptmodal.lineTextPlaceholder")}
        aria-label={localizeUi("ui.chat.ttsscriptmodal.lineTextLabel", { number })}
        className="w-full resize-y"
      />
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            handleCancelEdit(line);
            focusEditButton(line.id);
          }}
          disabled={draftLocked}
          className={SMALL_BUTTON}
        >
          {localizeUi("ui.chat.ttsscriptmodal.cancelEdit")}
        </button>
        <button
          type="submit"
          disabled={draftLocked}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 py-1 text-[0.75rem] font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-8"
        >
          {localizeUi("ui.chat.ttsscriptmodal.saveLine")}
        </button>
      </div>
    </form>
  );

  const renderScriptLine = (line: ScriptLine, position: number) => {
    const draft = drafts[line.id];
    if (draft) return renderEditor(line, draft, position + 1);
    const segment = line.originIndex === undefined ? undefined : savedSegments?.[line.originIndex];
    if (!segment) return null;
    const lineClips = clipsByLine.get(line.originIndex!) ?? [];
    const speaker = segment.kind === "dialogue" ? segment.speaker : "";
    return (
      <div
        key={line.id}
        role="group"
        aria-label={localizeUi("ui.chat.ttsscriptmodal.lineNumber", { number: position + 1 })}
        className={cardClass}
      >
        {renderHeader(
          position + 1,
          speaker,
          <button
            type="button"
            id={editButtonId(line.id)}
            onClick={() => setDrafts((current) => ({ ...current, [line.id]: toDraft(segment) }))}
            disabled={draftLocked}
            aria-label={localizeUi("ui.chat.ttsscriptmodal.editLineLabel", { number: position + 1 })}
            className={SMALL_BUTTON}
          >
            <Pencil size="0.75rem" className="shrink-0" />
            {localizeUi("ui.chat.ttsscriptmodal.editLine")}
          </button>,
        )}
        {renderVoicePicker(speaker)}
        {lineClips.length > 1 ? (
          <div className="divide-y divide-[var(--border)]">
            {lineClips.map((clip) => (
              <div key={clip.index} className="space-y-2 py-2.5 first:pt-0 last:pb-0">
                {renderText(clip.baseReq.text)}
                {renderClipControls(clip)}
              </div>
            ))}
          </div>
        ) : (
          <>
            {renderText(segment.text)}
            {lineClips[0] ? (
              renderClipControls(lineClips[0])
            ) : (
              <p className="text-[0.75rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.chat.ttsscriptmodal.lineNotRead")}
              </p>
            )}
          </>
        )}
      </div>
    );
  };

  const hasScript = usesSpeakerExtractor && savedSegments !== null;
  const lineCount = hasScript ? lines.length : clips.length;

  return (
    <Modal
      open={open}
      onClose={() => void handleClose()}
      closeDisabled={savingScript}
      title={localizeUi("ui.chat.ttsscriptmodal.title")}
      width="max-w-2xl"
      mobileFullscreen
      footer={footer}
      dataComponent="TTSScriptModal"
    >
      <section className="space-y-3">
        {scriptLoading ? (
          <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--muted)]/25 px-4 py-4 text-[0.8125rem] text-[var(--muted-foreground)]">
            <Spinner size="sm" />
            <span>{localizeUi("ui.chat.ttsscriptmodal.loadingScript")}</span>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-[var(--secondary)] px-2 py-0.5 text-[0.75rem] font-medium text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                {localizeUi("ui.chat.ttsscriptmodal.lineCount", { count: lineCount })}
              </span>
              {hasScript && extractorInfo && (
                <button
                  type="button"
                  onClick={() => void handleReExtract()}
                  disabled={draftLocked}
                  className={SMALL_BUTTON}
                >
                  {extracting ? <Spinner size="sm" /> : <Sparkles size="0.75rem" className="shrink-0" />}
                  {extracting
                    ? localizeUi("ui.chat.ttsscriptmodal.extracting")
                    : localizeUi("ui.chat.ttsscriptmodal.reExtract")}
                </button>
              )}
            </div>

            {missingScript && extractorInfo && (
              <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-[var(--border)] bg-[var(--muted)]/20 p-4">
                <p role="status" className="text-[0.8125rem] leading-relaxed text-[var(--muted-foreground)]">
                  {!isMessagePlaying
                    ? localizeUi("ui.chat.ttsscriptmodal.emptyScriptHint")
                    : playingWithoutScript
                      ? localizeUi("ui.chat.ttsscriptmodal.readingWithoutScript")
                      : localizeUi("ui.chat.ttsscriptmodal.preparingMessage")}
                </p>
                <button
                  type="button"
                  onClick={() => void handleExtractScript()}
                  disabled={draftLocked || isMessagePlaying}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3.5 py-2 text-[0.8125rem] font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-9"
                >
                  {extracting ? <Spinner size="sm" /> : <Sparkles size="0.8125rem" className="shrink-0" />}
                  {extracting
                    ? localizeUi("ui.chat.ttsscriptmodal.extracting")
                    : localizeUi("ui.chat.ttsscriptmodal.extractScript")}
                </button>
              </div>
            )}

            {lineCount === 0 && (
              <p className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--muted)]/20 px-4 py-4 text-[0.8125rem] text-[var(--muted-foreground)]">
                {localizeUi(
                  hasScript ? "ui.chat.ttsscriptmodal.noScriptLines" : "ui.chat.ttsscriptmodal.noLinesAvailable",
                )}
              </p>
            )}

            {hasScript ? (
              <>
                <datalist id={speakerDatalistId}>
                  {speakerSuggestions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
                {lines.map(renderScriptLine)}
                <button type="button" onClick={handleAddLine} disabled={draftLocked} className={SMALL_BUTTON}>
                  <Plus size="0.8125rem" className="shrink-0" />
                  {localizeUi("ui.chat.ttsscriptmodal.addLine")}
                </button>
              </>
            ) : (
              clips.map((clip) => (
                <div
                  key={clip.index}
                  role="group"
                  aria-label={localizeUi("ui.chat.ttsscriptmodal.lineNumber", { number: clip.index + 1 })}
                  className={cardClass}
                >
                  {renderHeader(clip.index + 1, clip.baseReq.speaker ?? "")}
                  {!clip.baseReq.characterId && renderVoicePicker(clip.baseReq.speaker ?? "")}
                  {renderText(clip.baseReq.text)}
                  {renderClipControls(clip)}
                </div>
              ))
            )}
          </>
        )}
      </section>
    </Modal>
  );
}
