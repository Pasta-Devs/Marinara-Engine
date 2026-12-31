import { Music2, Pause, Play, Volume2, VolumeX, X, type LucideIcon } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { encodeAssetPath } from "../game-assets/encode-asset-path";
import { MusicSourceButton, MusicSourceGlyph } from "../music/MusicSourceButton";
import { Slider } from "../ui/Slider";
import {
  MobileMusicWidget,
  MUSIC_PLAYER_ACTION_BG_CLASS,
  MUSIC_PLAYER_ACTION_TEXT_CLASS,
  MUSIC_PLAYER_BUTTON_BG_CLASS,
  MUSIC_PLAYER_ICON_CLASS,
  MUSIC_PLAYER_ICON_HOVER_CLASS,
  MUSIC_PLAYER_MUTED_CLASS,
  MUSIC_PLAYER_PROGRESS_BG_CLASS,
  MUSIC_PLAYER_SHELL_BG_CLASS,
  MUSIC_PLAYER_SHELL_BORDER_CLASS,
  MUSIC_PLAYER_TEXT_CLASS,
  MUSIC_PLAYER_TILE_BG_CLASS,
  MUSIC_PLAYER_TILE_RING_CLASS,
} from "../music/MobileMusicWidget";
import { createPortal } from "react-dom";
import { useDismiss } from "../../hooks/use-dismiss";
import { api } from "../../lib/api-client";
import { cn } from "../../lib/utils";
import { playbackErrorMessage } from "../../lib/local-music-playback";
import { useAgentStore } from "../../stores/agent.store";
import { useUIStore } from "../../stores/ui.store";
import { useTranslation as useUiTranslation } from "react-i18next";
import { MD_UP_QUERY, PHONE_LAYOUT_QUERY, useMatchMedia } from "../../hooks/use-match-media";
import { translate } from "../../localization/i18n";

async function loadTrackSource(path: string): Promise<{ url: string; objectUrl: boolean }> {
  if (!path.startsWith("local-music:")) {
    return { url: `/api/game-assets/file/${encodeAssetPath(path)}`, objectUrl: false };
  }

  const encodedPath = encodeURIComponent(path.slice("local-music:".length));
  const response = await api.raw(`/game-assets/local-music-file?path=${encodedPath}`);
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: unknown; message?: unknown } | null;
    const detail =
      typeof payload?.message === "string"
        ? payload.message
        : typeof payload?.error === "string"
          ? payload.error
          : response.statusText;
    throw new Error(detail || translate("ui.chat.localmusicplayer.couldNotLoad", { status: response.status }));
  }

  return { url: URL.createObjectURL(await response.blob()), objectUrl: true };
}

function LocalPlayerIcon({ icon: Icon }: { icon: LucideIcon }) {
  return <Icon size="0.875rem" className="text-[var(--primary)]" />;
}

export function LocalMusicPlayer({ mobile = false }: { mobile?: boolean } = {}) {
  const { t: localizeUi } = useUiTranslation();
  const localMusicPlay = useAgentStore((s) => s.localMusicPlay);
  const localMusicVolume = useAgentStore((s) => s.localMusicVolume);
  const clearLocalMusic = useAgentStore((s) => s.clearLocalMusic);
  const playerVolume = useUIStore((s) => s.localMusicPlayerVolume);
  const setPlayerVolume = useUIStore((s) => s.setLocalMusicPlayerVolume);
  const musicPlayerActive = useUIStore((s) => s.musicPlayerEnabled && s.musicPlayerSource === "custom");
  const desktopViewport = useMatchMedia(MD_UP_QUERY);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const sourceLoadIdRef = useRef(0);
  const lastNonceRef = useRef(0);
  const prevVolumeRef = useRef(70);

  const [nowPlaying, setNowPlaying] = useState<{ path: string; title: string; mood: string } | null>(null);
  const [paused, setPaused] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const active = musicPlayerActive && (mobile || desktopViewport);

  const releaseObjectUrl = useCallback(() => {
    if (!objectUrlRef.current) return;
    URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = null;
  }, []);

  useEffect(() => {
    if (!active) return;
    if (!localMusicPlay) return;
    if (localMusicPlay.nonce === lastNonceRef.current) return;
    lastNonceRef.current = localMusicPlay.nonce;

    const audio = audioRef.current;
    if (!audio) return;

    const sourceLoadId = ++sourceLoadIdRef.current;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    releaseObjectUrl();
    setError(null);
    setNowPlaying({ path: localMusicPlay.path, title: localMusicPlay.title, mood: localMusicPlay.mood });
    setPaused(true);

    void loadTrackSource(localMusicPlay.path)
      .then(async (source) => {
        if (sourceLoadId !== sourceLoadIdRef.current) {
          if (source.objectUrl) URL.revokeObjectURL(source.url);
          return;
        }

        releaseObjectUrl();
        if (source.objectUrl) objectUrlRef.current = source.url;
        audio.src = source.url;
        audio.loop = true;
        audio.volume = Math.max(0, Math.min(1, playerVolume / 100));
        await audio.play();
        if (sourceLoadId === sourceLoadIdRef.current) setPaused(false);
      })
      .catch((err) => {
        if (sourceLoadId !== sourceLoadIdRef.current) return;
        setPaused(true);
        const message = playbackErrorMessage(err, sourceLoadId, sourceLoadIdRef.current);
        if (message) setError(message);
      });
  }, [active, localMusicPlay, playerVolume, releaseObjectUrl]);

  useEffect(() => {
    if (localMusicVolume != null) setPlayerVolume(localMusicVolume);
  }, [localMusicVolume, setPlayerVolume]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = Math.max(0, Math.min(1, playerVolume / 100));
  }, [playerVolume]);

  useEffect(() => {
    if (playerVolume > 0) prevVolumeRef.current = playerVolume;
  }, [playerVolume]);

  useEffect(() => {
    if (active) return;
    sourceLoadIdRef.current += 1;
    audioRef.current?.pause();
    releaseObjectUrl();
    setNowPlaying(null);
    setPaused(true);
  }, [active, releaseObjectUrl]);

  useEffect(
    () => () => {
      sourceLoadIdRef.current += 1;
      releaseObjectUrl();
    },
    [releaseObjectUrl],
  );

  // The element playing means the current track plays, so no earlier failure is current any more (#8618).
  const clearPlaybackError = useCallback(() => setError(null), []);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !nowPlaying) return;
    if (paused) {
      // A new track can arrive before this resume settles; its pause() and load() then reject this play, which is not
      // a failure, and a newer track's state is never overwritten by this one's outcome.
      const attempt = sourceLoadIdRef.current;
      audio
        .play()
        .then(() => {
          if (attempt === sourceLoadIdRef.current) setPaused(false);
        })
        .catch((err) => {
          const message = playbackErrorMessage(err, attempt, sourceLoadIdRef.current);
          if (message) setError(message);
        });
    } else {
      audio.pause();
      setPaused(true);
    }
  };

  const close = () => {
    sourceLoadIdRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute("src");
      audioRef.current.load();
    }
    releaseObjectUrl();
    setNowPlaying(null);
    setPaused(true);
    setError(null);
    clearLocalMusic();
  };

  const toggleMute = useCallback(() => {
    if (playerVolume > 0) {
      prevVolumeRef.current = playerVolume;
      setPlayerVolume(0);
    } else {
      setPlayerVolume(prevVolumeRef.current > 0 ? prevVolumeRef.current : 70);
    }
  }, [playerVolume, setPlayerVolume]);

  const hasPlayerContent = !!nowPlaying || !!error;
  // Phones: the floating disc shows only while there is music (or an error) or while it is open (QC panel 2, #18).
  const widgetCollapsed = useUIStore((state) => state.spotifyMobileWidgetCollapsed);
  const showPlayer = active && (!mobile || hasPlayerContent || !widgetCollapsed);
  const displayTitle = error ? error : (nowPlaying?.title ?? localizeUi("ui.chat.localmusicplayer.customMusic"));
  const displaySubtitle = error
    ? localizeUi("ui.chat.localmusicplayer.playbackNeedsAttention")
    : (nowPlaying?.mood ?? localizeUi("ui.chat.localmusicplayer.readyForMusicDj"));
  const volumeMuted = playerVolume <= 0;
  const VolumeIcon = volumeMuted ? VolumeX : Volume2;
  const stopPointer = (event: ReactPointerEvent<HTMLElement>) => event.stopPropagation();

  const volumeControls = (
    <div
      className="flex w-full shrink-0 items-center gap-1"
      onPointerDown={stopPointer}
      onPointerMove={stopPointer}
      onPointerUp={stopPointer}
      onPointerCancel={stopPointer}
    >
      <button
        type="button"
        onClick={toggleMute}
        className={cn(
          "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors",
          MUSIC_PLAYER_ICON_CLASS,
          MUSIC_PLAYER_ICON_HOVER_CLASS,
        )}
        title={volumeMuted ? localizeUi("ui.game.gamevolumemixer.unmute") : localizeUi("ui.game.gamevolumemixer.mute")}
        aria-label={
          volumeMuted ? localizeUi("ui.game.gamevolumemixer.unmute") : localizeUi("ui.game.gamevolumemixer.mute")
        }
      >
        <VolumeIcon size="0.75rem" />
      </button>
      <Slider
        accent={false}
        min={0}
        max={100}
        step={1}
        value={playerVolume}
        onChange={(volume) => setPlayerVolume(volume)}
        className="mari-local-music-volume-slider w-full"
        title={localizeUi("game.toolbar.volume")}
        aria-label={localizeUi("ui.chat.localmusicplayer.customMusicVolume")}
        style={{ "--range-progress": `${playerVolume}%` } as CSSProperties}
      />
    </div>
  );

  const compactBody = (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <MusicSourceButton source="custom" className={MUSIC_PLAYER_BUTTON_BG_CLASS} />
        <div
          className={cn(
            "flex h-7 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[0.375rem] ring-1",
            MUSIC_PLAYER_TILE_BG_CLASS,
            MUSIC_PLAYER_TILE_RING_CLASS,
          )}
        >
          <LocalPlayerIcon icon={Music2} />
        </div>
        <div className="min-w-0">
          <p
            className={cn("truncate text-[0.6875rem] font-semibold leading-tight", MUSIC_PLAYER_TEXT_CLASS)}
            title={displayTitle}
          >
            {displayTitle}
          </p>
          {!error && nowPlaying?.mood ? (
            // #8590: the scene-mood line stays one line; its full text opens as a small panel on hover, focus or a tap,
            // and stays reachable by keyboard, since the compact player clips it. A playback failure is not a mood: it
            // stays a plain line below, so it is never announced as "Scene mood: Playback needs attention".
            <MoodDisclosure text={nowPlaying.mood} />
          ) : (
            <p className={cn("truncate text-[0.5625rem] leading-tight", MUSIC_PLAYER_MUTED_CLASS)}>{displaySubtitle}</p>
          )}
        </div>
      </div>
      {nowPlaying && (
        <button
          type="button"
          onClick={togglePlay}
          className={cn(
            "inline-flex h-7 w-7 items-center justify-center rounded-full shadow-[0_1px_8px_color-mix(in_srgb,var(--primary)_45%,transparent)] transition-transform hover:scale-105 active:scale-95",
            MUSIC_PLAYER_ACTION_BG_CLASS,
            MUSIC_PLAYER_ACTION_TEXT_CLASS,
          )}
          aria-label={
            paused ? localizeUi("ui.chat.localmusicplayer.play") : localizeUi("ui.chat.localmusicplayer.pause")
          }
        >
          {paused ? <Play size="0.8125rem" className="translate-x-px fill-current" /> : <Pause size="0.8125rem" />}
        </button>
      )}
      {hasPlayerContent && (
        <button
          type="button"
          onClick={close}
          className={cn(
            "inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors active:scale-90",
            MUSIC_PLAYER_ICON_CLASS,
            MUSIC_PLAYER_ICON_HOVER_CLASS,
          )}
          aria-label={localizeUi("ui.chat.summarypopover.stop")}
        >
          <X size="0.8125rem" />
        </button>
      )}
    </>
  );

  if (mobile) {
    return (
      <>
        <audio ref={audioRef} className="hidden" onPlaying={clearPlaybackError} />
        {showPlayer && (
          <MobileMusicWidget
            className="md:hidden"
            collapsedLabel={[localizeUi("ui.chat.localmusicplayer.customMusic"), nowPlaying?.title]
              .filter(Boolean)
              .join(": ")}
            collapsedIcon={<MusicSourceGlyph source="custom" className="h-5 w-5 text-[var(--primary)]" />}
            label={localizeUi("settings.notifications.customSound.status.custom")}
            collapseTitle={localizeUi("ui.chat.localmusicplayer.closePlayer")}
            volumeControls={volumeControls}
          >
            {compactBody}
          </MobileMusicWidget>
        )}
      </>
    );
  }

  return (
    <>
      <audio ref={audioRef} className="hidden" onPlaying={clearPlaybackError} />
      {showPlayer && (
        <div
          className={cn(
            "relative hidden h-10 min-w-0 max-w-[31rem] flex-1 items-center gap-2 overflow-hidden rounded-full border px-2.5 md:flex",
            MUSIC_PLAYER_SHELL_BORDER_CLASS,
            MUSIC_PLAYER_SHELL_BG_CLASS,
          )}
        >
          {compactBody}
          <div className="hidden w-24 shrink-0 lg:flex">{volumeControls}</div>
          <div
            className={cn(
              "pointer-events-none absolute bottom-0 left-3 right-3 h-px overflow-hidden rounded-full",
              MUSIC_PLAYER_PROGRESS_BG_CLASS,
            )}
          >
            <div
              className={cn(
                "h-full rounded-full bg-[var(--primary)]",
                hasPlayerContent && !paused ? "w-full opacity-80" : "w-8 opacity-50",
              )}
            />
          </div>
        </div>
      )}
    </>
  );
}

/**
 * The scene-mood line of the compact player (#8590). One line, clipped like the title, until it is asked for: hovering
 * shows it, focusing it opens a pinned panel above the player, and a tap toggles that panel for touch screens. Nothing
 * here changes playback or the agent's choice: it only shows what the track was picked for.
 */
function MoodDisclosure({ text }: { text: string }) {
  const { t: localizeUi } = useUiTranslation();
  const wrapRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; ready: boolean }>({ top: 0, left: 0, ready: false });
  const close = () => {
    setOpen(false);
    setPinned(false);
  };
  // Placed before paint so the panel never flickers, clamped to the viewport like HelpTooltip's. The panel exists as
  // soon as it is open (hidden until measured): it cannot measure itself into existence.
  useLayoutEffect(() => {
    if (!open || !wrapRef.current || !tipRef.current) {
      setPos({ top: 0, left: 0, ready: false });
      return;
    }
    const rect = wrapRef.current.getBoundingClientRect();
    const tip = tipRef.current.getBoundingClientRect();
    const pad = 8;
    const top = Math.max(pad, rect.top - 6 - tip.height);
    const left = Math.max(pad, Math.min(rect.left, window.innerWidth - pad - tip.width));
    setPos({ top, left, ready: true });
  }, [open, text]);
  // Escape is the shared one. A press counts as outside only when it misses both the line and the panel, which
  // `useDismiss` (one element) can't tell, so that part stays here.
  useDismiss(tipRef, open, close, { outsideClick: false, back: false });
  useEffect(() => {
    if (!open) return;
    const doc = wrapRef.current?.ownerDocument ?? document;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!wrapRef.current?.contains(target) && !tipRef.current?.contains(target)) close();
    };
    doc.addEventListener("pointerdown", onPointerDown);
    return () => doc.removeEventListener("pointerdown", onPointerDown);
  }, [open]);
  return (
    <span ref={wrapRef} className="relative block min-w-0">
      <button
        type="button"
        className={cn("block max-w-full truncate text-left text-[0.5625rem] leading-tight", MUSIC_PLAYER_MUTED_CLASS)}
        aria-expanded={open}
        aria-label={localizeUi("ui.chat.localmusicplayer.mood", { mood: text })}
        title={text}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => {
          if (!pinned) close();
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          if (!pinned) close();
        }}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (pinned) close();
          else {
            setOpen(true);
            setPinned(true);
          }
        }}
      >
        {text}
      </button>
      {open
        ? createPortal(
            <div
              ref={tipRef}
              role="status"
              aria-hidden={!pos.ready}
              className={cn(
                "fixed z-[60] max-w-[min(22rem,calc(100vw-1rem))] rounded-lg border px-2 py-1.5 text-[0.6875rem] leading-snug shadow-xl backdrop-blur-xl",
                MUSIC_PLAYER_SHELL_BORDER_CLASS,
                MUSIC_PLAYER_SHELL_BG_CLASS,
                MUSIC_PLAYER_TEXT_CLASS,
              )}
              // Measured on the frame it mounts, then placed; `visibility` keeps the one unmeasured frame unseen rather
              // than gating the mount on a measurement of the element that has not mounted yet.
              style={{ top: pos.top, left: pos.left, visibility: pos.ready ? "visible" : "hidden" }}
              // The panel lives in the body, outside the mobile widget that drags: pressing it must not move the
              // widget out from under it, as the trigger button already stops it.
              onPointerDown={(event) => event.stopPropagation()}
            >
              {text}
            </div>,
            wrapRef.current?.ownerDocument.body ?? document.body,
          )
        : null}
    </span>
  );
}

export function LocalMusicMobileWidget() {
  const enabled = useUIStore((s) => s.musicPlayerEnabled && s.musicPlayerSource === "custom");
  const isMobileViewport = useMatchMedia(PHONE_LAYOUT_QUERY);

  if (!enabled || !isMobileViewport) return null;

  return <LocalMusicPlayer mobile />;
}
