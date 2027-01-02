// TTS Service — Server-proxied audio playback
import {
  LOCAL_TTS_PLAYBACK_DEFAULTS,
  TTS_DIALOGUE_PAUSE_MAX_SECONDS,
  type TTSConfigResponse,
} from "@marinara-engine/shared";
import {
  deleteCachedTTSAudioKeys,
  getCachedTTSAudioBlob,
  getOrCreateCachedTTSAudioBlob,
  ttsRequestCacheKey,
} from "./tts-audio-cache";
import { cleanTTSInputText, localSpeechSettings, normalizeTTSCharacterName } from "./tts-dialogue";
import { queryClient } from "./query-client";
import { SILENT_AUDIO_DATA_URI } from "./silent-audio";
import { translate } from "../localization/i18n";
import { ttsKeys } from "./query-keys";

export type TTSState = "idle" | "loading" | "playing" | "paused" | "blocked" | "error";

type StateListener = (state: TTSState, activeId: string | null) => void;

export interface TTSSpeakOptions {
  speaker?: string;
  /** The character whose voice reads this text, so their avatar's mouth can follow it. */
  characterId?: string;
  /** The chat this reading belongs to. Only that chat's avatars follow the voice. */
  chatId?: string;
  tone?: string;
  voice?: string;
  /** Explicit audio connection to synthesize with. Empty string forces the legacy TTS settings blob. */
  audioConnectionId?: string;
  /** For campaign narration, the source the chosen voice belongs to. Never a routing override. */
  campaignNarratorSource?: string;
  /** Read by the separate narrator voice, so the server speaks it with the narrator's own source when one is set. */
  narrator?: boolean;
  signal?: AbortSignal;
  throwOnError?: boolean;
  cacheKey?: string;
  cacheAliases?: string[];
  abortCacheGenerationOnAbort?: boolean;
  volume?: number;
  muted?: boolean;
}

export interface TTSSpeakRequest {
  text: string;
  paragraphIndex?: number;
  speaker?: string;
  /** The character whose voice reads this line, so their avatar's mouth can follow it. */
  characterId?: string;
  tone?: string;
  voice?: string;
  /** Read by the separate narrator voice (TTSSpeakOptions.narrator). */
  narrator?: boolean;
  pauseAfterMs?: number;
  cacheKey?: string;
  cacheAliases?: string[];
  activeId?: string | null;
}

export interface TTSSpeakSequenceOptions extends Pick<
  TTSSpeakOptions,
  "signal" | "throwOnError" | "volume" | "muted" | "chatId" | "audioConnectionId"
> {
  /** An active call may start a line while its tab is hidden. Browser policy still applies. */
  allowBackgroundPlayback?: boolean;
  progressive?: boolean;
  /** Cancel any dependent preparation if this sequence is stopped or replaced. */
  onInterrupted?: () => void;
  /** Called once a chunk's audio blob has been synthesized or read from cache (with its index in `requests`). */
  onChunkReady?: (request: TTSSpeakRequest, index: number) => void;
  onChunkStart?: (request: TTSSpeakRequest, index: number) => void;
  onChunkEnd?: (request: TTSSpeakRequest, index: number) => void;
  /** The sounds to play between these lines, asked for once the lines are known (Roleplay sound cues, #10011). */
  soundCues?: (requests: readonly TTSSpeakRequest[]) => readonly TTSSoundCue[];
}

/** A sound played between two lines of a reading. */
export interface TTSSoundCue {
  /** It plays before the line at this index of the requests; at or past their end, after the last line. */
  index: number;
  /** Settles with what starts the sound, or with null when there is none to play (it failed or never came). */
  ready: Promise<(() => void) | null>;
}

/** The longest a reading waits at a sound cue for its sound before going on without it. */
export const TTS_SOUND_CUE_WAIT_MS = 20_000;

/** A sound cue's player once it is ready, or null when it is not by the deadline or the reading stops. */
function waitForSoundCue(cue: TTSSoundCue, signal: AbortSignal): Promise<(() => void) | null> {
  if (signal.aborted) return Promise.resolve(null);
  return new Promise((resolve) => {
    const settle = (play: (() => void) | null) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      resolve(play);
    };
    const onAbort = () => settle(null);
    const timer = setTimeout(() => settle(null), TTS_SOUND_CUE_WAIT_MS);
    signal.addEventListener("abort", onAbort, { once: true });
    cue.ready.then(settle, () => settle(null));
  });
}

function speechCacheIdentity(
  options: Pick<TTSSpeakOptions, "audioConnectionId" | "voice" | "speaker" | "tone" | "narrator">,
): string {
  // Caller keys describe the line; the synthesis request also owns its source and voice.
  return JSON.stringify([
    options.audioConnectionId ?? null,
    options.voice || null,
    options.speaker || null,
    options.tone || null,
    // Only narration sent to the narrator's source differs, so every other line keeps its cached clip.
    ...(options.narrator ? ["narrator"] : []),
  ]);
}

/** The clip on the playback element now. Avatar lip sync (features/avatars/audio) reads it to follow the voice
 *  without touching the element, so playback and the autoplay handling below stay as they are. */
export interface TTSPlayback {
  readonly element: HTMLAudioElement;
  readonly blob: Blob;
  /** The chat the reading was requested in (TTSSpeakOptions.chatId), not the chat open when the clip plays. */
  readonly chatId: string | null;
  readonly characterId: string | null;
  /** The text this clip reads, so an avatar's moods can follow the voice sentence by sentence. */
  readonly text: string;
}

function clampPlaybackVolume(volume: number | undefined): number {
  if (typeof volume !== "number" || !Number.isFinite(volume)) return 1;
  return Math.max(0, Math.min(1, volume));
}

function waitForBlobWithAbort(promise: Promise<Blob>, signal?: AbortSignal): Promise<Blob> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new DOMException("TTS request aborted", "AbortError"));

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      signal.removeEventListener("abort", onAbort);
      reject(new DOMException("TTS request aborted", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (blob) => {
        signal.removeEventListener("abort", onAbort);
        resolve(blob);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

function playbackAbortError(): DOMException {
  return new DOMException("TTS playback aborted", "AbortError");
}

export function normalizeTTSPlaybackDelayMs(delayMs: number | undefined): number {
  const maximumDelayMs = TTS_DIALOGUE_PAUSE_MAX_SECONDS * 1000;
  return typeof delayMs === "number" && Number.isFinite(delayMs) ? Math.max(0, Math.min(maximumDelayMs, delayMs)) : 0;
}

/** Local lookahead can remove every bit of silence between two different speakers. */
export function localSpeechPauseMs(
  current: TTSSpeakRequest,
  next?: TTSSpeakRequest,
  minimum = LOCAL_TTS_PLAYBACK_DEFAULTS.speakerPauseMs,
): number {
  const pause = normalizeTTSPlaybackDelayMs(current.pauseAfterMs);
  if (!next || pause >= minimum) return pause;
  const changed =
    current.characterId && next.characterId
      ? current.characterId !== next.characterId
      : current.speaker && next.speaker
        ? normalizeTTSCharacterName(current.speaker) !== normalizeTTSCharacterName(next.speaker)
        : current.voice !== next.voice;
  return changed || Boolean(current.narrator) !== Boolean(next.narrator) ? minimum : pause;
}

function waitForPlaybackDelay(delayMs: number | undefined, signal: AbortSignal): Promise<void> {
  const ms = normalizeTTSPlaybackDelayMs(delayMs);

  if (ms <= 0) return Promise.resolve();
  if (signal.aborted) return Promise.reject(playbackAbortError());

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      signal.removeEventListener("abort", onAbort);
    };
    const onAbort = () => {
      clearTimeout(timer);
      cleanup();
      reject(playbackAbortError());
    };

    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

// #5889: Safari rejects play() with NotAllowedError when there is no live user activation -
// autoplay firing after generation, and even manual play once the awaited synthesis fetch has left
// the click's synchronous window. No retry can succeed without a NEW gesture, and retrying without
// backoff freezes the tab, so a blocked visible tab waits for one: the retried play() then lands
// inside that gesture's transient activation and is allowed.
const MAX_PLAY_ATTEMPTS = 20;
const PLAY_RETRY_FLOOR_MS = 250;

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(playbackAbortError());
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(playbackAbortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

const USER_GESTURE_EVENTS = ["pointerdown", "pointerup", "keydown", "touchend"] as const;

function waitForUserGesture(signal?: AbortSignal): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (signal?.aborted) return Promise.reject(playbackAbortError());
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      for (const name of USER_GESTURE_EVENTS) window.removeEventListener(name, onGesture, true);
      signal?.removeEventListener("abort", onAbort);
    };
    const onGesture = (event: Event) => {
      if (!event.isTrusted) return;
      if (event.type === "pointerdown" && (event as PointerEvent).pointerType !== "mouse") return;
      if (event.type === "pointerup" && (event as PointerEvent).pointerType === "mouse") return;
      if (event.type === "keydown") {
        const key = event as KeyboardEvent;
        if (key.key === "Escape" || key.ctrlKey || key.metaKey || key.altKey) return;
      }
      cleanup();
      resolve();
    };
    const onAbort = () => {
      cleanup();
      reject(playbackAbortError());
    };
    for (const name of USER_GESTURE_EVENTS) window.addEventListener(name, onGesture, true);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function waitForPlaybackReturn(signal?: AbortSignal): Promise<void> {
  if (typeof document === "undefined" || typeof window === "undefined") return Promise.resolve();
  if (document.visibilityState === "visible" && document.hasFocus()) return Promise.resolve();
  if (signal?.aborted) return Promise.reject(playbackAbortError());

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("pageshow", onReturn);
      signal?.removeEventListener("abort", onAbort);
    };
    const finish = () => {
      cleanup();
      resolve();
    };
    const onReturn = () => {
      if (document.visibilityState === "visible") finish();
    };
    const onAbort = () => {
      cleanup();
      reject(playbackAbortError());
    };

    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    window.addEventListener("pageshow", onReturn);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Exported for the regression lane, which drives it with stubbed globals. */
export async function playWhenAvailable(
  audio: Pick<HTMLAudioElement, "play">,
  signal?: AbortSignal,
  onBlocked?: () => void,
  allowBackgroundPlayback = false,
): Promise<void> {
  let attempts = 0;
  let waitBeforeRetry =
    !allowBackgroundPlayback && typeof document !== "undefined" && document.visibilityState === "hidden";

  while (true) {
    if (signal?.aborted) throw playbackAbortError();
    if (waitBeforeRetry) {
      await waitForPlaybackReturn(signal);
      waitBeforeRetry = false;
      // The return gate resolves instantly for a visible, focused tab, so a
      // floor between attempts keeps any residual misclassification from
      // ever spinning hot again.
      await sleepWithAbort(PLAY_RETRY_FLOOR_MS, signal);
    }

    try {
      await audio.play();
      return;
    } catch (err) {
      attempts += 1;
      if (attempts >= MAX_PLAY_ATTEMPTS) {
        throw err instanceof Error ? err : new Error(translate("tts.errors.blocked"));
      }
      // Only the autoplay-policy rejection is retryable - a decode or
      // not-supported failure does not heal by waiting or foregrounding.
      if (!(err instanceof Error) || err.name !== "NotAllowedError") throw err;
      const hiddenNow = typeof document !== "undefined" && document.visibilityState === "hidden";
      if (!hiddenNow) {
        // Autoplay policy, not visibility: only a fresh user gesture can
        // unblock playback, and retrying inside its transient activation is
        // exactly what makes the retry succeed.
        onBlocked?.();
        await waitForUserGesture(signal);
        continue;
      }
      waitBeforeRetry = true;
      continue;
    }
  }
}

class TTSService {
  private audio: HTMLAudioElement | null = null;
  private playbackElement: HTMLAudioElement | null = null;
  private currentObjectUrl: string | null = null;
  private abortController: AbortController | null = null;
  private state: TTSState = "idle";
  private lastError: string | null = null;
  private sequence = 0;
  /** ID of the entity (e.g. message id) currently being spoken */
  private activeId: string | null = null;
  private listeners = new Set<StateListener>();
  private blobListeners = new Set<(blob: Blob) => void>();
  private livePlaybackVolume: number | null = null;
  private livePlaybackMuted: boolean | null = null;
  private playback: TTSPlayback | null = null;

  // Listeners

  subscribe(fn: StateListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Consumers may prepare a clip before playback, without changing how or when it plays. */
  subscribeBlobReady(listener: (blob: Blob) => void): () => void {
    this.blobListeners.add(listener);
    return () => this.blobListeners.delete(listener);
  }

  private blobReady(blob: Blob): Blob {
    for (const listener of this.blobListeners) {
      try {
        listener(blob);
      } catch (error) {
        console.warn("[TTS] Audio preparation listener failed:", error);
      }
    }
    return blob;
  }

  getState(): TTSState {
    return this.state;
  }

  getActiveId(): string | null {
    return this.activeId;
  }

  getLastError(): string | null {
    return this.lastError;
  }

  getPlayback(): TTSPlayback | null {
    return this.playback;
  }

  private setState(s: TTSState, id: string | null = this.activeId) {
    this.state = s;
    this.activeId = s === "idle" || s === "error" ? null : id;
    this.listeners.forEach((fn) => fn(this.state, this.activeId));
  }

  private async readError(res: Response): Promise<string> {
    const fallback = translate("tts.errors.requestFailedStatus", { status: res.status });
    const raw = await res.text().catch(() => "");
    if (!raw.trim()) return fallback;

    try {
      const data = JSON.parse(raw) as Record<string, unknown>;
      // A timeout says where its limit is set: these settings, or the audio connection that was used.
      if (data.code === "tts_timeout" && typeof data.timeoutSeconds === "number") {
        const seconds = data.timeoutSeconds;
        return typeof data.connectionName === "string" && data.connectionName
          ? translate("tts.errors.timeoutConnection", { seconds, name: data.connectionName })
          : translate("tts.errors.timeout", { seconds });
      }
      if (data.code === "tts_voice_not_found" && typeof data.voice === "string") {
        return translate("tts.errors.voiceNotFound", { voice: data.voice });
      }
      if (data.code === "tts_openai_model_ended") return translate("tts.openAiModelEnds");
      const error = typeof data.error === "string" ? data.error : "";
      const detail = typeof data.detail === "string" ? data.detail : "";
      const message = typeof data.message === "string" ? data.message : "";
      return [error || message || fallback, detail].filter(Boolean).join(": ");
    } catch {
      return `${fallback}: ${raw.slice(0, 500)}`;
    }
  }

  private isCurrentSequence(sequence: number): boolean {
    return this.sequence === sequence;
  }

  // Playback

  private getPlaybackElement(): HTMLAudioElement {
    return (this.playbackElement ??= new Audio());
  }

  /** Prime the same element that will play the voice, before an async request loses the tap. */
  preparePlayback(): void {
    if (this.audio || typeof Audio === "undefined") return;
    const audio = this.getPlaybackElement();
    const sequence = this.sequence;
    audio.src = SILENT_AUDIO_DATA_URI;
    audio.muted = false;
    audio.volume = 1;
    void audio
      .play()
      .then(() => {
        // A fast/cached voice can replace the silent source before play() settles.
        if (this.sequence === sequence && !this.audio && audio.src === SILENT_AUDIO_DATA_URI) audio.pause();
      })
      .catch(() => {
        // Autoplay without a gesture still uses the bounded, abortable recovery below.
      });
  }

  private beginPlaybackOptions(options: Pick<TTSSpeakOptions, "volume" | "muted">): void {
    this.livePlaybackVolume = typeof options.volume === "number" ? clampPlaybackVolume(options.volume) : null;
    this.livePlaybackMuted = typeof options.muted === "boolean" ? options.muted : null;
  }

  private clearPlaybackOptions(): void {
    this.livePlaybackVolume = null;
    this.livePlaybackMuted = null;
  }

  private applyPlaybackOptions(audio: HTMLAudioElement, options: Pick<TTSSpeakOptions, "volume" | "muted">): void {
    const volume = this.livePlaybackVolume ?? clampPlaybackVolume(options.volume);
    audio.volume = volume;
    audio.muted = (this.livePlaybackMuted ?? options.muted) === true || volume <= 0;
  }

  setCurrentPlaybackVolume(volume: number, muted = false): void {
    this.livePlaybackVolume = clampPlaybackVolume(volume);
    this.livePlaybackMuted = muted;
    if (!this.audio) return;
    this.applyPlaybackOptions(this.audio, { volume, muted });
  }

  async generateAudio(text: string, options: TTSSpeakOptions = {}): Promise<Blob> {
    // A server from before campaign voices would ignore a source check on the ordinary speech route.
    const path = options.campaignNarratorSource !== undefined ? "/api/tts/campaign/speak" : "/api/tts/speak";
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        ...(options.speaker ? { speaker: options.speaker } : {}),
        ...(options.tone ? { tone: options.tone } : {}),
        ...(options.voice ? { voice: options.voice } : {}),
        ...(options.narrator ? { narrator: true } : {}),
        campaignNarratorSource: options.campaignNarratorSource,
        // "" is meaningful (legacy-blob sentinel), so gate on undefined.
        ...(options.audioConnectionId !== undefined ? { audioConnectionId: options.audioConnectionId } : {}),
      }),
      signal: options.signal,
    });

    if (!res.ok) {
      throw new Error(await this.readError(res));
    }

    return this.blobReady(await res.blob());
  }

  private async getAudioBlob(text: string, options: TTSSpeakOptions = {}): Promise<Blob> {
    if (!options.cacheKey) return this.generateAudio(text, options);
    const sharedPromise = getOrCreateCachedTTSAudioBlob(
      options.cacheKey,
      () =>
        this.generateAudio(text, {
          ...options,
          signal: options.abortCacheGenerationOnAbort ? options.signal : undefined,
        }),
      options.cacheAliases,
      speechCacheIdentity(options),
    );
    return this.blobReady(await waitForBlobWithAbort(sharedPromise, options.signal));
  }

  /**
   * Capability API 1.835: makes a line's clip into the shared audio cache without playing it, so a later speak or
   * speakSequence with the same text, cacheKey, voice, speaker, tone and audioConnectionId starts at once. A clip
   * already cached or being made is not made again, and playback is never touched. A line with no text or no cacheKey
   * is skipped, since nothing could find its clip. `signal` stops only the wait unless abortCacheGenerationOnAbort.
   */
  async prepareAudio(text: string, options: TTSSpeakOptions = {}): Promise<void> {
    if (!text.trim() || !options.cacheKey) return;
    await this.getAudioBlob(text, options);
  }

  /**
   * Capability API 1.858: the text a line speaks after the user's saved TTS settings clean it, the same cleanup Speak
   * and auto-play give theirs (cleanTTSInputText), or "" when nothing is left to say. It reads the settings Speak
   * already loaded (useTTSConfig's query) and never asks the server; until they load, the default cleanup applies.
   */
  cleanSpeechText(text: string): string {
    return cleanTTSInputText(text, queryClient.getQueryData<TTSConfigResponse>(ttsKeys.config));
  }

  /** Check whether a clip for this request is currently stored in the audio cache. */
  async hasCachedAudio(
    request: Pick<TTSSpeakRequest, "cacheKey" | "voice" | "speaker" | "tone" | "narrator">,
    audioConnectionId?: string,
  ): Promise<boolean> {
    if (!request.cacheKey) return false;
    const key = ttsRequestCacheKey(request.cacheKey, speechCacheIdentity({ ...request, audioConnectionId }));
    return (await getCachedTTSAudioBlob(key)) !== null;
  }

  /**
   * Drop every cached clip belonging to these requests (primary keys and
   * aliases) so the next speak regenerates them instead of replaying audio
   * that was synthesized by an older provider or configuration.
   */
  async clearCachedAudio(requests: Array<Pick<TTSSpeakRequest, "cacheKey" | "cacheAliases">>): Promise<void> {
    const keys = new Set<string>();
    for (const request of requests) {
      if (request.cacheKey) keys.add(request.cacheKey);
      for (const alias of request.cacheAliases ?? []) {
        if (alias) keys.add(alias);
      }
    }
    if (keys.size === 0) return;
    await deleteCachedTTSAudioKeys([...keys]);
  }

  /** Speak the given text. `id` is an optional caller-supplied key (e.g. message id) so callers can track which item is active. */
  async speak(text: string, id?: string, options: TTSSpeakOptions = {}): Promise<void> {
    this.stop();
    this.beginPlaybackOptions(options);
    const sequence = ++this.sequence;
    this.preparePlayback();
    this.lastError = null;

    this.setState("loading", id ?? null);
    const abortController = new AbortController();
    this.abortController = abortController;

    let blob: Blob;
    try {
      blob = await this.getAudioBlob(text, { ...options, signal: abortController.signal });
    } catch (err) {
      if (!this.isCurrentSequence(sequence)) return;
      this.cleanup();
      if (err instanceof Error && err.name === "AbortError") {
        this.setState("idle");
        return;
      }
      const error = err instanceof Error ? err : new Error(translate("tts.errors.requestFailed"));
      this.lastError = error.message;
      this.setState("error");
      if (options.throwOnError) throw error;
      return;
    }

    if (!this.isCurrentSequence(sequence)) return;

    const objectUrl = URL.createObjectURL(blob);
    if (!this.isCurrentSequence(sequence)) {
      URL.revokeObjectURL(objectUrl);
      return;
    }
    this.currentObjectUrl = objectUrl;

    const audio = this.getPlaybackElement();
    audio.src = objectUrl;
    this.applyPlaybackOptions(audio, options);
    this.audio = audio;
    this.playback = {
      element: audio,
      blob,
      chatId: options.chatId ?? null,
      characterId: options.characterId ?? null,
      text,
    };

    audio.onended = () => {
      if (!this.isCurrentSequence(sequence) || this.audio !== audio || this.currentObjectUrl !== objectUrl) return;
      if (this.abortController === abortController) {
        this.abortController = null;
      }
      this.cleanup();
      this.setState("idle");
    };
    audio.onerror = () => {
      if (!this.isCurrentSequence(sequence) || this.audio !== audio || this.currentObjectUrl !== objectUrl) return;
      if (this.abortController === abortController) {
        this.abortController = null;
      }
      // Record the REAL failure and detach the element first: the abort below
      // rejects a parked playWhenAvailable with AbortError, and the outer
      // catch must find this.audio already cleared so it cannot overwrite the
      // decode error with the abort message.
      this.audio = null;
      this.cleanup();
      this.lastError = translate("tts.errors.playbackFailed");
      this.setState("error");
      // A decode error can land while playWhenAvailable is parked waiting for
      // a user gesture; aborting (not merely dropping) the controller is what
      // releases those window listeners, so no future keystroke retries a
      // dead element on a revoked URL.
      abortController.abort();
    };

    try {
      await playWhenAvailable(audio, abortController.signal, () => {
        if (this.isCurrentSequence(sequence) && this.audio === audio && this.currentObjectUrl === objectUrl)
          this.setState("blocked", id ?? null);
      });
      if (!this.isCurrentSequence(sequence) || this.audio !== audio || this.currentObjectUrl !== objectUrl) return;
      this.setState("playing", id ?? null);
    } catch (err) {
      if (!this.isCurrentSequence(sequence) || this.audio !== audio || this.currentObjectUrl !== objectUrl) return;
      if (this.abortController === abortController) {
        this.abortController = null;
      }
      this.cleanup();
      const error = err instanceof Error ? err : new Error(translate("tts.errors.blocked"));
      this.lastError = error.message;
      this.setState("error");
      if (options.throwOnError) throw error;
    }
  }

  /**
   * Play in order. Progressive readings start with the first clip, others wait for the full queue.
   */
  async speakSequence(
    requests: TTSSpeakRequest[] | Promise<TTSSpeakRequest[]>,
    id?: string,
    options: TTSSpeakSequenceOptions = {},
  ): Promise<void> {
    if (!Array.isArray(requests)) {
      // Lines still being prepared (by the Roleplay speaker extractor) already count as this reading loading:
      // a second tap stops it and the other Speak buttons wait. The tap primes playback before it is lost.
      this.stop();
      const sequence = ++this.sequence;
      this.preparePlayback();
      this.setState("loading", id ?? null);
      const ready = await requests.catch(() => []);
      if (!this.isCurrentSequence(sequence)) return;
      if (!ready.some((request) => request.text.trim())) return this.setState("idle");
      return this.speakSequence(ready, id, options);
    }
    const playableIndexes = requests.flatMap((request, index) => (request.text.trim() ? [index] : []));
    const playableRequests = playableIndexes.map((index) => requests[index]!);
    if (playableRequests.length === 0) return;

    this.stop();
    this.beginPlaybackOptions(options);
    const sequence = ++this.sequence;
    this.preparePlayback();
    this.lastError = null;

    this.setState("loading", id ?? null);
    const abortController = new AbortController();
    this.abortController = abortController;

    const { onInterrupted } = options;
    // A clip that fails to play aborts too, after it set the error state. What is queued behind it still gets its turn.
    if (onInterrupted)
      abortController.signal.addEventListener("abort", () => this.state !== "error" && onInterrupted(), { once: true });
    const abortFromCaller = () => abortController.abort();
    const detachAbortSignal = () => options.signal?.removeEventListener("abort", abortFromCaller);
    if (options.signal?.aborted) {
      abortController.abort();
    } else {
      options.signal?.addEventListener("abort", abortFromCaller, { once: true });
    }

    type ChunkResult =
      | { ok: true; blob: Blob; request: TTSSpeakRequest; index: number }
      | { ok: false; error: Error; request: TTSSpeakRequest; index: number };
    const toError = (err: unknown, fallback: string) => (err instanceof Error ? err : new Error(fallback));
    const isAbortError = (error: Error) => error.name === "AbortError";
    const fetchChunk = async (request: TTSSpeakRequest, index: number): Promise<ChunkResult> => {
      try {
        const blob = await this.getAudioBlob(request.text, {
          speaker: request.speaker,
          tone: request.tone,
          voice: request.voice,
          narrator: request.narrator,
          audioConnectionId: options.audioConnectionId,
          signal: abortController.signal,
          cacheKey: request.cacheKey,
          cacheAliases: request.cacheAliases,
          abortCacheGenerationOnAbort: true,
        });
        return { ok: true, blob, request, index };
      } catch (err) {
        return { ok: false, error: toError(err, translate("tts.errors.requestFailed")), request, index };
      }
    };

    const playBlob = async (blob: Blob, request: TTSSpeakRequest, index: number): Promise<void> => {
      if (!this.isCurrentSequence(sequence)) return;
      if (abortController.signal.aborted) throw playbackAbortError();
      this.cleanup();

      const objectUrl = URL.createObjectURL(blob);
      if (!this.isCurrentSequence(sequence)) {
        URL.revokeObjectURL(objectUrl);
        return;
      }
      this.currentObjectUrl = objectUrl;

      const audio = this.getPlaybackElement();
      audio.src = objectUrl;
      this.applyPlaybackOptions(audio, options);
      this.audio = audio;
      this.playback = {
        element: audio,
        blob,
        chatId: options.chatId ?? null,
        characterId: request.characterId ?? null,
        text: request.text,
      };
      const runChunkStart = () => {
        try {
          options.onChunkStart?.(request, index);
        } catch (err) {
          console.warn("[TTS] Chunk start callback failed:", err);
        }
      };
      const runChunkEnd = () => {
        try {
          options.onChunkEnd?.(request, index);
        } catch (err) {
          console.warn("[TTS] Chunk end callback failed:", err);
        }
      };

      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const finish = (callback: () => void) => {
          if (settled) return;
          settled = true;
          abortController.signal.removeEventListener("abort", onAbort);
          callback();
        };
        const onAbort = () => {
          try {
            audio.pause();
          } catch {
            /* ignore interrupted playback cleanup */
          }
          if (this.isCurrentSequence(sequence)) this.cleanup();
          finish(resolve);
        };
        const fail = (error: Error) => {
          if (!this.isCurrentSequence(sequence) || this.audio !== audio || this.currentObjectUrl !== objectUrl) return;
          finish(() => {
            this.cleanup();
            this.lastError = error.message;
            this.setState("error");
            reject(error);
          });
        };

        abortController.signal.addEventListener("abort", onAbort, { once: true });
        audio.onended = () => {
          if (!this.isCurrentSequence(sequence) || this.audio !== audio || this.currentObjectUrl !== objectUrl) return;
          finish(() => {
            try {
              runChunkEnd();
            } finally {
              this.cleanup();
              resolve();
            }
          });
        };
        audio.onerror = () => {
          try {
            runChunkEnd();
          } finally {
            // Settle the chunk with the REAL failure before aborting: the
            // abort synchronously rejects the parked playWhenAvailable, and a
            // fail() after that would hit an already-settled promise, letting
            // the sequence continue as if the decode error never happened.
            fail(new Error(translate("tts.errors.playbackFailed")));
            // Then release the parked gesture listeners.
            abortController.abort();
          }
        };

        void playWhenAvailable(
          audio,
          abortController.signal,
          () => {
            if (this.isCurrentSequence(sequence) && this.audio === audio && this.currentObjectUrl === objectUrl) {
              this.setState("blocked", request.activeId ?? id ?? null);
            }
          },
          options.allowBackgroundPlayback,
        )
          .then(() => {
            if (!this.isCurrentSequence(sequence) || this.audio !== audio || this.currentObjectUrl !== objectUrl)
              return;
            runChunkStart();
            this.setState("playing", request.activeId ?? id ?? null);
          })
          .catch((err) => fail(toError(err, translate("tts.errors.blocked"))));
      });
    };

    let soundCues: TTSSoundCue[] = [];
    try {
      soundCues = [...(options.soundCues?.(requests) ?? [])].sort((a, b) => a.index - b.index);
    } catch (err) {
      console.warn("[TTS] Sound cues could not be placed; reading without them:", err);
    }
    let nextSoundCue = 0;
    /** Plays, in order, the sounds placed before the request at `index`, each once it is ready. */
    const playSoundCues = async (index: number) => {
      while (nextSoundCue < soundCues.length && soundCues[nextSoundCue]!.index <= index) {
        const play = await waitForSoundCue(soundCues[nextSoundCue++]!, abortController.signal);
        if (abortController.signal.aborted || !this.isCurrentSequence(sequence)) return;
        try {
          play?.();
        } catch (err) {
          console.warn("[TTS] Sound cue failed to play:", err);
        }
      }
    };

    const handleFetchFailure = (error: Error) => {
      this.cleanup();
      this.lastError = error.message;
      console.warn("[TTS] Audio chunk generation failed; stopping the sequence:", error);
      this.setState("error");
    };

    try {
      if (options.progressive) {
        // The config describes the selected server, not explicit connection overrides.
        // Leave hosted, built-in and separately routed narration at one request ahead.
        const config = queryClient.getQueryData<TTSConfigResponse>(ttsKeys.config);
        const local = options.audioConnectionId === undefined ? localSpeechSettings(config) : undefined;
        const upcoming = [fetchChunk(playableRequests[0]!, 0)];

        for (let index = 0; index < playableRequests.length; index += 1) {
          // A sound placed before this line plays as soon as the line before it ends.
          await playSoundCues(playableIndexes[index]!);
          const result = await upcoming.shift()!;
          if (!this.isCurrentSequence(sequence)) return;

          if (!result.ok) {
            if (isAbortError(result.error)) {
              detachAbortSignal();
              if (this.abortController === abortController) {
                this.abortController = null;
              }
              this.setState("idle");
              return;
            }
            detachAbortSignal();
            if (this.abortController === abortController) {
              this.abortController = null;
            }
            handleFetchFailure(result.error);
            if (options.throwOnError) throw result.error;
            return;
          }
          try {
            options.onChunkReady?.(result.request, playableIndexes[index]!);
          } catch (err) {
            console.warn("[TTS] Chunk ready callback failed:", err);
          }
          if (!this.isCurrentSequence(sequence)) return;

          // Chain requests so long clips can cover more than one short line without
          // competing for the GPU. Never schedule past an error or a stopped reading.
          const ahead = local?.linesAhead ?? 1;
          while (
            !abortController.signal.aborted &&
            upcoming.length < ahead &&
            index + 1 + upcoming.length < playableRequests.length
          ) {
            const next = index + 1 + upcoming.length;
            const request = playableRequests[next]!;
            const separateNarrator = request.narrator && config?.narratorSourceIdentity;
            if (separateNarrator && upcoming.length) break;
            const previous = upcoming.at(-1);
            upcoming.push(
              previous
                ? previous.then((prior) => {
                    if (!prior.ok) return prior;
                    if (abortController.signal.aborted || !this.isCurrentSequence(sequence))
                      return { ok: false as const, error: playbackAbortError(), request, index: next };
                    return fetchChunk(request, next);
                  })
                : fetchChunk(request, next),
            );
            if (separateNarrator) break;
          }

          try {
            await playBlob(result.blob, result.request, result.index);
            // The next fetch is already running, so generation time counts toward the gap.
            const pause = local
              ? localSpeechPauseMs(result.request, playableRequests[index + 1], local.speakerPauseMs)
              : result.request.pauseAfterMs;
            await waitForPlaybackDelay(pause, abortController.signal);
            if (upcoming.length && this.isCurrentSequence(sequence)) {
              this.setState("loading", id ?? null);
            }
          } catch (err) {
            abortController.abort();
            detachAbortSignal();
            if (this.abortController === abortController) {
              this.abortController = null;
            }
            if (err instanceof Error && err.name === "AbortError") {
              // A newer reading may have stopped this one. The state is that one's by now.
              if (this.isCurrentSequence(sequence)) this.setState("idle");
              return;
            }
            if (options.throwOnError) throw err;
            return;
          }
        }

        await playSoundCues(Number.POSITIVE_INFINITY);
        detachAbortSignal();
        if (!this.isCurrentSequence(sequence)) return;
        if (this.abortController === abortController) {
          this.abortController = null;
        }
        this.setState("idle");
        return;
      }

      const playableChunks: Array<Extract<ChunkResult, { ok: true }>> = [];
      for (let index = 0; index < playableRequests.length; index += 1) {
        const result = await fetchChunk(playableRequests[index]!, index);
        if (!this.isCurrentSequence(sequence)) return;
        if (!result.ok) {
          detachAbortSignal();
          if (this.abortController === abortController) {
            this.abortController = null;
          }
          if (isAbortError(result.error)) {
            this.setState("idle");
            return;
          }
          handleFetchFailure(result.error);
          if (options.throwOnError) throw result.error;
          return;
        }
        try {
          options.onChunkReady?.(result.request, playableIndexes[index]!);
        } catch (err) {
          console.warn("[TTS] Chunk ready callback failed:", err);
        }
        if (!this.isCurrentSequence(sequence)) return;
        playableChunks.push(result);
      }

      for (const chunk of playableChunks) {
        try {
          await playSoundCues(playableIndexes[chunk.index]!);
          await playBlob(chunk.blob, chunk.request, chunk.index);
          await waitForPlaybackDelay(chunk.request.pauseAfterMs, abortController.signal);
        } catch (err) {
          detachAbortSignal();
          if (this.abortController === abortController) {
            this.abortController = null;
          }
          if (err instanceof Error && err.name === "AbortError") {
            this.setState("idle");
            return;
          }
          if (options.throwOnError) throw err;
          return;
        }
        if (!this.isCurrentSequence(sequence)) return;
      }
      await playSoundCues(Number.POSITIVE_INFINITY);
      if (!this.isCurrentSequence(sequence)) return;
      detachAbortSignal();
      if (this.abortController === abortController) {
        this.abortController = null;
      }
      this.setState("idle");
    } finally {
      detachAbortSignal();
      if (this.isCurrentSequence(sequence)) this.cleanup();
    }
  }

  /** Stop any in-progress fetch or playback. */
  stop(): void {
    this.sequence += 1;
    this.abortController?.abort();
    this.abortController = null;
    this.clearPlaybackOptions();

    this.cleanup();
    this.lastError = null;
    this.setState("idle");
  }

  /** Pause the current generated audio without clearing it. */
  pause(): void {
    if (this.state !== "playing" || !this.audio) return;
    this.audio.pause();
    this.setState("paused");
  }

  /** Resume paused generated audio. */
  resume(): void {
    if (this.state !== "paused" || !this.audio) return;
    const audio = this.audio;
    const objectUrl = this.currentObjectUrl;
    void playWhenAvailable(audio, this.abortController?.signal, () => {
      if (this.audio === audio && this.currentObjectUrl === objectUrl) this.setState("blocked");
    })
      .then(() => {
        if (this.audio !== audio || this.currentObjectUrl !== objectUrl) return;
        this.setState("playing");
      })
      .catch((err) => {
        if (this.audio !== audio || this.currentObjectUrl !== objectUrl) return;
        this.cleanup();
        const error = err instanceof Error ? err : new Error(translate("tts.errors.blocked"));
        this.lastError = error.message;
        this.setState("error");
      });
  }

  /** Restart the current generated audio from the beginning. */
  restart(): void {
    if (!this.audio || (this.state !== "playing" && this.state !== "paused")) return;
    const audio = this.audio;
    const objectUrl = this.currentObjectUrl;
    audio.currentTime = 0;
    void playWhenAvailable(audio, this.abortController?.signal, () => {
      if (this.audio === audio && this.currentObjectUrl === objectUrl) this.setState("blocked");
    })
      .then(() => {
        if (this.audio !== audio || this.currentObjectUrl !== objectUrl) return;
        this.setState("playing");
      })
      .catch((err) => {
        if (this.audio !== audio || this.currentObjectUrl !== objectUrl) return;
        this.cleanup();
        const error = err instanceof Error ? err : new Error(translate("tts.errors.blocked"));
        this.lastError = error.message;
        this.setState("error");
      });
  }

  private cleanup(): void {
    if (this.playbackElement) {
      this.playbackElement.pause();
      this.playbackElement.onended = null;
      this.playbackElement.onerror = null;
      this.playbackElement.removeAttribute("src");
      this.playbackElement.load();
    }
    this.audio = null;
    this.playback = null;
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }
  }
}

export const ttsService = new TTSService();
