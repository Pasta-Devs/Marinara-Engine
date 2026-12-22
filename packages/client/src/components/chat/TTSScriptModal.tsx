import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { TTSRoleplaySpeakerSegment } from "@marinara-engine/shared";
import {
  ChevronLeft,
  ChevronRight,
  Eraser,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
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
import { generateClientId } from "../../lib/utils";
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
  removeLineTake,
  rollbackLineTake,
  selectLineTake,
  subscribeTTSTakes,
} from "../../lib/tts-audio-takes";
import {
  extractRoleplayTTSSpeakers,
  mapTTSRequestOriginIndices,
  readCachedRoleplayTTSSegments,
  saveCachedRoleplayTTSSegments,
  type ExtractRoleplayTTSSpeakersInput,
  type TTSVoiceRequestSegmentOrigin,
} from "../../lib/tts-roleplay-speaker-extractor";

interface EditableSegment {
  id: string;
  /** Index in `savedSegments` this row originated from (absent for newly added rows). */
  originIndex?: number;
  kind: "dialogue" | "narration";
  speaker: string;
  text: string;
  tone?: string;
}

export interface TTSScriptModalProps {
  open: boolean;
  onClose: () => void;
  messageId: string;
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
  } | null;
  /** Suggested speaker names for the speaker input datalist (chat characters + persona + Narrator). */
  speakerSuggestions: readonly string[];
  /** Plays the full message (optionally with explicit take-applied requests). */
  onPlayMessage: (
    overrideRequests?: CachedTTSVoiceRequest[],
    options?: { throwOnError?: boolean; onChunkReady?: (request: CachedTTSVoiceRequest, index: number) => void },
  ) => Promise<void>;
}

function toEditableSegments(segments: readonly TTSRoleplaySpeakerSegment[]): EditableSegment[] {
  return segments.map((segment, index) =>
    segment.kind === "narration"
      ? {
          id: generateClientId(),
          originIndex: index,
          kind: "narration",
          speaker: "",
          text: segment.text,
        }
      : {
          id: generateClientId(),
          originIndex: index,
          kind: "dialogue",
          speaker: segment.speaker,
          text: segment.text,
          ...(segment.tone ? { tone: segment.tone } : {}),
        },
  );
}

function areSegmentsEqual(
  saved: readonly TTSRoleplaySpeakerSegment[] | null,
  draft: readonly EditableSegment[],
): boolean {
  if (!saved) return false;
  if (saved.length !== draft.length) return false;
  for (let index = 0; index < saved.length; index += 1) {
    const left = saved[index]!;
    const right = draft[index]!;
    if (left.kind !== right.kind) return false;
    if (left.text !== right.text) return false;
    if (left.kind === "dialogue") {
      if (left.speaker !== right.speaker) return false;
      if ((left.tone ?? "") !== (right.tone ?? "")) return false;
    }
  }
  return true;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export function TTSScriptModal({
  open,
  onClose,
  messageId,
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
  const [draftSegments, setDraftSegments] = useState<EditableSegment[]>([]);

  const speakersCacheKey = usesSpeakerExtractor ? (extractorInfo?.speakersCacheKey ?? null) : null;
  const activeSpeakersCacheKeyRef = useRef<string | null>(open ? speakersCacheKey : null);
  const draftRevisionRef = useRef(0);
  const saveOpIdRef = useRef(0);
  const extractOpIdRef = useRef(0);

  useEffect(() => {
    activeSpeakersCacheKeyRef.current = open ? speakersCacheKey : null;
  }, [open, speakersCacheKey]);

  useEffect(() => {
    if (!open || !speakersCacheKey) {
      setLoadingScript(false);
      if (!speakersCacheKey) {
        setScriptResolvedKey(null);
        setSavedSegments(null);
        setDraftSegments([]);
      }
      return;
    }
    let cancelled = false;
    setLoadingScript(true);
    setScriptResolvedKey(null);
    void readCachedRoleplayTTSSegments(speakersCacheKey)
      .then((segments) => {
        if (cancelled || activeSpeakersCacheKeyRef.current !== speakersCacheKey) return;
        draftRevisionRef.current += 1;
        setSavedSegments(segments);
        setDraftSegments(segments ? toEditableSegments(segments) : []);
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

  const isDirty = useMemo(
    () => Boolean(usesSpeakerExtractor && savedSegments !== null && !areSegmentsEqual(savedSegments, draftSegments)),
    [draftSegments, savedSegments, usesSpeakerExtractor],
  );

  const activeBaseRequests = useMemo(() => {
    if (usesSpeakerExtractor) {
      return savedSegments !== null ? buildBaseRequestsWithOrigins(savedSegments).requests : [];
    }
    return baseVoiceRequests;
  }, [baseVoiceRequests, buildBaseRequestsWithOrigins, savedSegments, usesSpeakerExtractor]);

  const ttsBusy = ttsState === "loading" || ttsState === "playing" || ttsState === "paused" || ttsState === "blocked";
  const lineActivePrefix = `${messageId}:line:`;
  const isMessagePlaying = ttsActiveId === messageId && ttsBusy;
  const isAnyMessagePlaybackActive =
    ttsBusy && (ttsActiveId === messageId || Boolean(ttsActiveId?.startsWith(lineActivePrefix)));
  const draftLocked =
    scriptLoading || extracting || savingScript || clearingTakes || regeneratingAll || regeneratingLineIndex !== null;
  const globalActionDisabled = scriptLoading || extracting || savingScript || clearingTakes || regeneratingAll;

  const validateAndSaveDraft = useCallback(
    async (showSuccessToast: boolean): Promise<TTSRoleplaySpeakerSegment[] | null> => {
      if (!speakersCacheKey || draftLocked) return null;
      const targetKey = speakersCacheKey;
      const submittedRevision = draftRevisionRef.current;
      const previousBuilt = savedSegments ? buildBaseRequestsWithOrigins(savedSegments) : { requests: [], origins: [] };
      const nextSegments: TTSRoleplaySpeakerSegment[] = [];
      for (let index = 0; index < draftSegments.length; index += 1) {
        const segment = draftSegments[index]!;
        const text = segment.text.trim();
        if (!text) {
          toast.error(localizeUi("ui.chat.ttsscriptmodal.validationEmptyText", { number: index + 1 }));
          return null;
        }
        if (segment.kind === "narration") {
          nextSegments.push({ kind: "narration", text });
        } else {
          const speaker = segment.speaker.trim();
          if (!speaker) {
            toast.error(localizeUi("ui.chat.ttsscriptmodal.validationEmptySpeaker", { number: index + 1 }));
            return null;
          }
          nextSegments.push({
            kind: "dialogue",
            speaker,
            text,
            ...(segment.tone?.trim() ? { tone: segment.tone.trim() } : {}),
          });
        }
      }

      const opId = (saveOpIdRef.current += 1);
      const submittedOrigins = draftSegments.map((segment) => segment.originIndex);
      setSavingScript(true);
      try {
        const saved = await saveCachedRoleplayTTSSegments(targetKey, nextSegments, { userEdited: true });
        if (activeSpeakersCacheKeyRef.current === targetKey) {
          setSavedSegments(saved);
          setScriptResolvedKey(targetKey);
          if (draftRevisionRef.current === submittedRevision) {
            draftRevisionRef.current += 1;
            setDraftSegments(toEditableSegments(saved));
          }
          if (showSuccessToast) {
            toast.success(localizeUi("ui.chat.ttsscriptmodal.saveSuccess"));
          }
        }
        if (previousBuilt.requests.length > 0) {
          const nextBuilt = buildBaseRequestsWithOrigins(saved);
          const originIndices = mapTTSRequestOriginIndices(previousBuilt.origins, nextBuilt.origins, submittedOrigins);
          try {
            await migrateLineTakesForRequests(previousBuilt.requests, nextBuilt.requests, {
              originIndices,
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
    [buildBaseRequestsWithOrigins, draftLocked, draftSegments, localizeUi, savedSegments, speakersCacheKey],
  );

  const handleExtractScript = useCallback(async (): Promise<TTSRoleplaySpeakerSegment[] | null> => {
    if (!extractorInfo || draftLocked) return null;
    const targetKey = extractorInfo.speakersCacheKey;
    const submittedRevision = draftRevisionRef.current;
    const previousBaseRequests = savedSegments ? buildBaseRequestsWithOrigins(savedSegments).requests : [];
    const opId = (extractOpIdRef.current += 1);
    setExtracting(true);
    try {
      const response = await extractRoleplayTTSSpeakers(extractorInfo.extractorInput);
      // Discard extraction if another save/edit changed the draft while waiting on the LLM.
      if (draftRevisionRef.current !== submittedRevision) return null;
      const saved = await saveCachedRoleplayTTSSegments(targetKey, response.segments, { userEdited: false });
      if (activeSpeakersCacheKeyRef.current === targetKey) {
        draftRevisionRef.current += 1;
        setSavedSegments(saved);
        setDraftSegments(toEditableSegments(saved));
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
  }, [buildBaseRequestsWithOrigins, draftLocked, extractorInfo, localizeUi, savedSegments]);

  const handleResetEdits = useCallback(() => {
    if (!savedSegments || draftLocked) return;
    draftRevisionRef.current += 1;
    setDraftSegments(toEditableSegments(savedSegments));
  }, [draftLocked, savedSegments]);

  const handleAddSegment = useCallback(() => {
    if (draftLocked) return;
    draftRevisionRef.current += 1;
    setDraftSegments((prev) => {
      const lastDialogue = [...prev].reverse().find((seg) => seg.kind === "dialogue" && seg.speaker.trim());
      const defaultSpeaker =
        lastDialogue?.speaker ||
        speakerSuggestions.find((name) => name.toLowerCase() !== "narrator") ||
        speakerSuggestions[0] ||
        "";
      return [
        ...prev,
        {
          id: generateClientId(),
          kind: "dialogue",
          speaker: defaultSpeaker,
          text: "",
        },
      ];
    });
  }, [draftLocked, speakerSuggestions]);

  const handleUpdateSegment = useCallback(
    (id: string, patch: Partial<Omit<EditableSegment, "id">>) => {
      if (draftLocked) return;
      draftRevisionRef.current += 1;
      setDraftSegments((prev) => prev.map((segment) => (segment.id === id ? { ...segment, ...patch } : segment)));
    },
    [draftLocked],
  );

  const handleRemoveSegment = useCallback(
    (id: string) => {
      if (draftLocked) return;
      draftRevisionRef.current += 1;
      setDraftSegments((prev) => prev.filter((segment) => segment.id !== id));
    },
    [draftLocked],
  );

  const ensureSavedBaseRequests = useCallback(async (): Promise<readonly CachedTTSVoiceRequest[] | null> => {
    if (isDirty) {
      const saved = await validateAndSaveDraft(false);
      if (!saved) return null;
      return buildBaseRequestsWithOrigins(saved).requests;
    }
    return activeBaseRequests;
  }, [activeBaseRequests, buildBaseRequestsWithOrigins, isDirty, validateAndSaveDraft]);

  const handlePlayLine = useCallback(
    async (baseReq: CachedTTSVoiceRequest, index: number) => {
      const activeId = `${lineActivePrefix}${index}`;
      if (ttsService.getActiveId() === activeId && ttsBusy) {
        ttsService.stop();
        return;
      }
      const activeTake = getLineTakeState(baseReq.cacheKey).activeTake;
      const activeReq = applyTakeToTTSVoiceRequest(baseReq, activeTake);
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
      const { nextTake, previousActiveTake } = allocateNextLineTake(baseReq.cacheKey);
      const nextReq = applyTakeToTTSVoiceRequest(baseReq, nextTake);
      setRegeneratingLineIndex(index);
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
          rollbackLineTake(baseReq.cacheKey, nextTake, previousActiveTake);
        }
        setRegeneratingLineIndex((current) => (current === index ? null : current));
      }
    },
    [chatId, lineActivePrefix, localizeUi, volume],
  );

  const handleDeleteLineTake = useCallback(
    async (baseReq: CachedTTSVoiceRequest, take: number, lineActiveId: string) => {
      if (ttsService.getActiveId() === lineActiveId || ttsService.getActiveId() === messageId) {
        ttsService.stop();
      }
      try {
        await removeLineTake(baseReq.cacheKey, take, baseReq.cacheAliases);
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
    const baseLines = await ensureSavedBaseRequests();
    if (!baseLines) return;
    if (usesSpeakerExtractor && savedSegments === null) {
      await onPlayMessage(undefined);
      return;
    }
    if (baseLines.length === 0) return;
    await onPlayMessage(applyActiveTTSTakes(baseLines));
  }, [ensureSavedBaseRequests, isMessagePlaying, onPlayMessage, savedSegments, usesSpeakerExtractor]);

  const handleNewTakeAllLines = useCallback(async () => {
    if (globalActionDisabled) return;
    let baseLines: readonly CachedTTSVoiceRequest[] | null;
    if (usesSpeakerExtractor && extractorInfo && savedSegments === null) {
      const extracted = await handleExtractScript();
      if (!extracted) return;
      baseLines = buildBaseRequestsWithOrigins(extracted).requests;
    } else {
      baseLines = await ensureSavedBaseRequests();
    }
    if (!baseLines || baseLines.length === 0) return;

    const batchAllocations = allocateNextLineTakes(baseLines.map((baseReq) => baseReq.cacheKey));
    const allocated = baseLines.map((baseReq, index) => ({
      baseReq,
      nextTake: batchAllocations[index]!.nextTake,
      previousActiveTake: batchAllocations[index]!.previousActiveTake,
    }));
    const nextRequests = allocated.map(({ baseReq, nextTake }) => applyTakeToTTSVoiceRequest(baseReq, nextTake));

    setRegeneratingAll(true);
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
        const { baseReq, nextTake, previousActiveTake } = allocated[index]!;
        const nextReq = applyTakeToTTSVoiceRequest(baseReq, nextTake);
        const cached = await ttsService.hasCachedAudio(nextReq);
        if (!cached) {
          rollbackLineTake(baseReq.cacheKey, nextTake, previousActiveTake);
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
  }, [activeBaseRequests, baseVoiceRequests, globalActionDisabled, isAnyMessagePlaybackActive, localizeUi]);

  const canPlayMessage =
    isMessagePlaying ||
    (!globalActionDisabled &&
      !(ttsBusy && !isMessagePlaying) &&
      (activeBaseRequests.length > 0 || (usesSpeakerExtractor && savedSegments === null)));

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
        disabled={
          globalActionDisabled ||
          ttsBusy ||
          (activeBaseRequests.length === 0 && !(usesSpeakerExtractor && savedSegments === null))
        }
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
  const lineRows = useMemo(
    () =>
      activeBaseRequests.map((baseReq, index) => ({
        baseReq,
        index,
        takeState: getLineTakeState(baseReq.cacheKey),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeBaseRequests, takesVersion],
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={localizeUi("ui.chat.ttsscriptmodal.title")}
      width="max-w-2xl"
      mobileFullscreen
      footer={footer}
      dataComponent="TTSScriptModal"
    >
      <div className="space-y-6">
        {usesSpeakerExtractor && extractorInfo && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[0.8125rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                {localizeUi("ui.chat.ttsscriptmodal.extractedScriptHeading")}
              </h3>
              {savedSegments !== null && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleExtractScript()}
                    disabled={draftLocked}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-[var(--secondary)] px-2.5 py-1 text-[0.75rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {extracting ? <Spinner size="sm" /> : <Sparkles size="0.75rem" className="shrink-0" />}
                    {extracting
                      ? localizeUi("ui.chat.ttsscriptmodal.extracting")
                      : localizeUi("ui.chat.ttsscriptmodal.reExtract")}
                  </button>
                  <button
                    type="button"
                    onClick={handleResetEdits}
                    disabled={!isDirty || draftLocked}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-[var(--secondary)] px-2.5 py-1 text-[0.75rem] font-medium text-[var(--muted-foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <RotateCcw size="0.75rem" className="shrink-0" />
                    {localizeUi("ui.chat.ttsscriptmodal.resetEdits")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void validateAndSaveDraft(true)}
                    disabled={!isDirty || draftLocked}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-[var(--primary)] px-2.5 py-1 text-[0.75rem] font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {savingScript ? <Spinner size="sm" /> : <Save size="0.75rem" className="shrink-0" />}
                    {localizeUi("ui.chat.ttsscriptmodal.saveScript")}
                  </button>
                </div>
              )}
            </div>

            <p className="text-[0.8125rem] leading-relaxed text-[var(--muted-foreground)]">
              {localizeUi("ui.chat.ttsscriptmodal.extractedScriptHint")}
            </p>

            {scriptLoading ? (
              <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--muted)]/25 px-4 py-4 text-[0.8125rem] text-[var(--muted-foreground)]">
                <Spinner size="sm" />
                <span>{localizeUi("ui.chat.ttsscriptmodal.loadingScript")}</span>
              </div>
            ) : savedSegments === null ? (
              <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-[var(--border)] bg-[var(--muted)]/20 p-4">
                <p className="text-[0.8125rem] leading-relaxed text-[var(--muted-foreground)]">
                  {localizeUi("ui.chat.ttsscriptmodal.emptyScriptHint")}
                </p>
                <button
                  type="button"
                  onClick={() => void handleExtractScript()}
                  disabled={draftLocked}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3.5 py-2 text-[0.8125rem] font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {extracting ? <Spinner size="sm" /> : <Sparkles size="0.8125rem" className="shrink-0" />}
                  {extracting
                    ? localizeUi("ui.chat.ttsscriptmodal.extracting")
                    : localizeUi("ui.chat.ttsscriptmodal.extractScript")}
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <datalist id={speakerDatalistId}>
                  {speakerSuggestions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>

                {draftSegments.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--muted)]/20 px-4 py-3 text-[0.8125rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.chat.ttsscriptmodal.noScriptLines")}
                  </p>
                ) : (
                  draftSegments.map((segment, index) => (
                    <div
                      key={segment.id}
                      className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--muted)]/20 p-3"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="shrink-0 font-mono text-[0.75rem] font-medium text-[var(--muted-foreground)]">
                          {localizeUi("ui.chat.ttsscriptmodal.lineNumber", { number: index + 1 })}
                        </span>
                        <Select
                          label={localizeUi("ui.chat.ttsscriptmodal.lineKindLabel", { number: index + 1 })}
                          value={segment.kind}
                          disabled={draftLocked}
                          fitLongestOption
                          options={[
                            { value: "dialogue", label: localizeUi("ui.chat.ttsscriptmodal.dialogueKind") },
                            { value: "narration", label: localizeUi("ui.chat.ttsscriptmodal.narrationKind") },
                          ]}
                          onChange={(kind) => {
                            handleUpdateSegment(segment.id, {
                              kind,
                              speaker:
                                kind === "dialogue"
                                  ? segment.speaker ||
                                    speakerSuggestions.find((name) => name.toLowerCase() !== "narrator") ||
                                    ""
                                  : "",
                            });
                          }}
                          className="h-8 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 text-[0.8125rem] text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-50"
                        />
                        {segment.kind === "dialogue" ? (
                          <input
                            type="text"
                            list={speakerDatalistId}
                            value={segment.speaker}
                            disabled={draftLocked}
                            onChange={(event) => handleUpdateSegment(segment.id, { speaker: event.target.value })}
                            placeholder={localizeUi("ui.chat.ttsscriptmodal.speakerPlaceholder")}
                            aria-label={localizeUi("ui.chat.ttsscriptmodal.speakerLabel", { number: index + 1 })}
                            className="h-8 min-w-[9rem] flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 text-[0.8125rem] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-50"
                          />
                        ) : (
                          <span className="flex-1 text-[0.8125rem] font-medium text-[var(--muted-foreground)]">
                            {localizeUi("ui.chat.chatmessage.narrator")}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveSegment(segment.id)}
                          disabled={draftLocked}
                          title={localizeUi("ui.chat.ttsscriptmodal.removeLine")}
                          aria-label={localizeUi("ui.chat.ttsscriptmodal.removeLine")}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--destructive)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <Trash2 size="0.875rem" />
                        </button>
                      </div>
                      {npcChatId &&
                        segment.kind === "dialogue" &&
                        segment.speaker.trim() &&
                        canPickNpcVoice?.(segment.speaker) && (
                          <RpNpcVoicePicker chatId={npcChatId} target={segment.speaker} />
                        )}
                      <textarea
                        rows={2}
                        value={segment.text}
                        disabled={draftLocked}
                        onChange={(event) => handleUpdateSegment(segment.id, { text: event.target.value })}
                        placeholder={localizeUi("ui.chat.ttsscriptmodal.lineTextPlaceholder")}
                        aria-label={localizeUi("ui.chat.ttsscriptmodal.lineTextLabel", { number: index + 1 })}
                        className="w-full resize-y rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-2 text-[0.8125rem] leading-relaxed text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-50"
                      />
                    </div>
                  ))
                )}

                <button
                  type="button"
                  onClick={handleAddSegment}
                  disabled={draftLocked}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-[var(--secondary)] px-3 py-1.5 text-[0.75rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Plus size="0.8125rem" className="shrink-0" />
                  {localizeUi("ui.chat.ttsscriptmodal.addLine")}
                </button>
              </div>
            )}
          </section>
        )}

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[0.8125rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              {localizeUi("ui.chat.ttsscriptmodal.audioTakesHeading")}
            </h3>
            <span className="rounded-full bg-[var(--secondary)] px-2 py-0.5 text-[0.75rem] font-medium text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
              {localizeUi("ui.chat.ttsscriptmodal.lineCount", { count: lineRows.length })}
            </span>
          </div>

          {isDirty && (
            <p className="rounded-lg border border-[var(--border)] bg-[var(--muted)]/30 px-3 py-2 text-[0.75rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.chat.ttsscriptmodal.unsavedNotice")}
            </p>
          )}

          {lineRows.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--muted)]/20 px-4 py-4 text-[0.8125rem] text-[var(--muted-foreground)]">
              {usesSpeakerExtractor && scriptLoading
                ? localizeUi("ui.chat.ttsscriptmodal.loadingScript")
                : usesSpeakerExtractor && savedSegments === null
                  ? localizeUi("ui.chat.ttsscriptmodal.emptyScriptHint")
                  : localizeUi("ui.chat.ttsscriptmodal.noLinesAvailable")}
            </p>
          ) : (
            <div className="space-y-2.5">
              {lineRows.map(({ baseReq, index, takeState }) => {
                const activeId = `${lineActivePrefix}${index}`;
                const isLineActive = ttsActiveId === activeId && ttsBusy;
                const isLineLoading = isLineActive && ttsState === "loading";
                const isLineRegenerating = regeneratingLineIndex === index;
                const activeTake = takeState.activeTake;
                const activePos = Math.max(0, takeState.takes.indexOf(activeTake));
                const totalTakes = takeState.takes.length;
                const lineControlsBusy =
                  globalActionDisabled ||
                  (ttsBusy && !isLineActive) ||
                  (regeneratingLineIndex !== null && regeneratingLineIndex !== index);

                return (
                  <div
                    key={`${baseReq.cacheKey}:${index}`}
                    className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--muted)]/20 p-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[0.75rem] font-medium text-[var(--muted-foreground)]">
                        {localizeUi("ui.chat.ttsscriptmodal.lineNumber", { number: index + 1 })}
                      </span>
                      <span className="inline-flex items-center rounded-md bg-[var(--secondary)] px-2 py-0.5 text-[0.75rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)]">
                        {baseReq.speaker || localizeUi("ui.chat.chatmessage.narrator")}
                      </span>
                    </div>

                    {!usesSpeakerExtractor &&
                      npcChatId &&
                      baseReq.speaker &&
                      !baseReq.characterId &&
                      canPickNpcVoice?.(baseReq.speaker) && (
                        <RpNpcVoicePicker chatId={npcChatId} target={baseReq.speaker} />
                      )}
                    <p className="whitespace-pre-wrap break-words text-[0.8125rem] leading-relaxed text-[var(--foreground)]">
                      {baseReq.text}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => void handlePlayLine(baseReq, index)}
                        disabled={!isLineActive && lineControlsBusy}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-[var(--secondary)] px-2.5 py-1 text-[0.75rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {isLineLoading ? (
                          <Spinner size="sm" />
                        ) : isLineActive ? (
                          <Square size="0.75rem" className="shrink-0" />
                        ) : (
                          <Play size="0.75rem" className="shrink-0" />
                        )}
                        {isLineActive
                          ? localizeUi("ui.chat.ttsscriptmodal.stop")
                          : localizeUi("ui.chat.ttsscriptmodal.playLine")}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleNewLineTake(baseReq, index)}
                        disabled={globalActionDisabled || ttsBusy || regeneratingLineIndex !== null}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-[var(--secondary)] px-2.5 py-1 text-[0.75rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {isLineRegenerating ? <Spinner size="sm" /> : <RefreshCw size="0.75rem" className="shrink-0" />}
                        {localizeUi("ui.chat.ttsscriptmodal.newTake")}
                      </button>

                      {totalTakes > 1 && (
                        <>
                          <div className="inline-flex min-h-8 items-center rounded-lg bg-[var(--background)] ring-1 ring-[var(--border)]">
                            <button
                              type="button"
                              onClick={() => {
                                const prevTake = takeState.takes[activePos - 1];
                                if (prevTake !== undefined) selectLineTake(baseReq.cacheKey, prevTake);
                              }}
                              disabled={activePos <= 0 || globalActionDisabled || ttsBusy}
                              title={localizeUi("ui.chat.ttsscriptmodal.previousTake")}
                              aria-label={localizeUi("ui.chat.ttsscriptmodal.previousTake")}
                              className="inline-flex h-8 w-7 items-center justify-center rounded-l-lg text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-35"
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
                              onClick={() => {
                                const nextTake = takeState.takes[activePos + 1];
                                if (nextTake !== undefined) selectLineTake(baseReq.cacheKey, nextTake);
                              }}
                              disabled={activePos >= totalTakes - 1 || globalActionDisabled || ttsBusy}
                              title={localizeUi("ui.chat.ttsscriptmodal.nextTake")}
                              aria-label={localizeUi("ui.chat.ttsscriptmodal.nextTake")}
                              className="inline-flex h-8 w-7 items-center justify-center rounded-r-lg text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-35"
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
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--secondary)] text-[var(--destructive)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <Trash2 size="0.75rem" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </Modal>
  );
}
