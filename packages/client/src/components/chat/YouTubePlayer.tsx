import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { ChevronDown, ChevronUp, Pause, Play, Volume2, VolumeX, X } from "lucide-react";
import { useAgentStore } from "@/stores/agent.store";
import { useUIStore } from "@/stores/ui.store";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { MusicSourceButton, MusicSourceGlyph } from "@/components/music/MusicSourceButton";
import {
  MobileMusicWidget,
  MUSIC_PLAYER_ACTION_BG_CLASS,
  MUSIC_PLAYER_ACTION_TEXT_CLASS,
  MUSIC_PLAYER_BORDER_CLASS,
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
} from "@/components/music/MobileMusicWidget";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "@/components/ui/Spinner";
import { Slider } from "@/components/ui/Slider";
import { MD_UP_QUERY, PHONE_LAYOUT_QUERY, useMatchMedia } from "../../hooks/use-match-media";

// The YouTube IFrame API attaches itself to window; it has no bundled types.
type YTPlayer = {
  loadVideoById: (id: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  setVolume: (v: number) => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  destroy: () => void;
};

interface SearchResult {
  videoId: string;
  title: string;
  channel: string;
  thumbnail: string | null;
}

let ytApiPromise: Promise<void> | null = null;

const YOUTUBE_PROGRESS_FILL_CLASS = "bg-[#FF0000]";
const YOUTUBE_LOGO_CLASS = "text-[#FF0000]";

/** Load the YouTube IFrame Player API script exactly once. */
function loadYouTubeApi(): Promise<void> {
  const w = window as any;
  if (w.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise<void>((resolve) => {
    const prev = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(tag);
  });
  return ytApiPromise;
}

/**
 * Embedded player for Music DJ's YouTube mode. Listens for the agent's "play"
 * intent in the agent store, resolves the search query to a video server-side,
 * and plays it in an in-app IFrame player. No OAuth, no external device.
 */
export function YouTubePlayer({ mobile = false }: { mobile?: boolean } = {}) {
  const { t: localizeUi } = useUiTranslation();
  const youtubePlay = useAgentStore((s) => s.youtubePlay);
  const youtubeVolume = useAgentStore((s) => s.youtubeVolume);
  const clearYoutube = useAgentStore((s) => s.clearYoutube);
  const playerVolume = useUIStore((s) => s.youtubePlayerVolume);
  const setPlayerVolume = useUIStore((s) => s.setYoutubePlayerVolume);
  const musicPlayerActive = useUIStore((s) => s.musicPlayerEnabled && s.musicPlayerSource === "youtube");
  const desktopViewport = useMatchMedia(MD_UP_QUERY);

  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const lastNonceRef = useRef(0);
  const lastQueryRef = useRef("");
  const volumeRef = useRef<number | null>(null);
  const prevVolumeRef = useRef(70);

  const [nowPlaying, setNowPlaying] = useState<{
    title: string;
    mood: string;
    channel: string;
    thumbnail: string | null;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [showVideo, setShowVideo] = useState(false);

  volumeRef.current = playerVolume;
  const active = musicPlayerActive && (mobile || desktopViewport);

  /** Create the IFrame player on first use (idempotent). */
  const ensurePlayer = useCallback(async () => {
    if (playerRef.current) return playerRef.current;
    await loadYouTubeApi();
    const w = window as any;
    const inner = document.createElement("div"); // YT replaces this node; React never tracks it
    hostRef.current?.appendChild(inner);
    return await new Promise<YTPlayer>((resolve) => {
      const player: YTPlayer = new w.YT.Player(inner, {
        width: "246",
        height: "138",
        playerVars: { autoplay: 1, playsinline: 1, modestbranding: 1, rel: 0 },
        events: {
          onReady: () => {
            if (volumeRef.current != null) player.setVolume(volumeRef.current);
            playerRef.current = player;
            resolve(player);
          },
          onStateChange: (e: { data: number }) => {
            // 1 = playing, 2 = paused, 0 = ended
            if (e.data === 1) setPaused(false);
            if (e.data === 2) setPaused(true);
            // Loop the current track until the DJ picks a new one.
            if (e.data === 0) {
              player.seekTo(0, true);
              player.playVideo();
            }
          },
        },
      });
    });
  }, []);

  // React to a new "play" intent.
  useEffect(() => {
    if (!active) return; // player disabled or handled by the other viewport instance
    if (!youtubePlay) return;
    if (youtubePlay.nonce === lastNonceRef.current) return;
    lastNonceRef.current = youtubePlay.nonce;
    const query = youtubePlay.searchQuery;
    // Skip if the DJ asked for the same track again — don't restart playback.
    if (query === lastQueryRef.current && playerRef.current) return;

    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.get<{ results: SearchResult[] }>(`/youtube/search?q=${encodeURIComponent(query)}`);
        const top = res.results?.[0];
        if (!top) {
          if (!cancelled) setError(`No YouTube results for "${query}"`);
          return;
        }
        const player = await ensurePlayer();
        if (cancelled) return;
        lastQueryRef.current = query;
        player.loadVideoById(top.videoId);
        if (volumeRef.current != null) player.setVolume(volumeRef.current);
        setNowPlaying({
          title: top.title,
          mood: youtubePlay.mood,
          channel: top.channel,
          thumbnail: top.thumbnail,
        });
        setPaused(false);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "YouTube playback failed");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [youtubePlay, ensurePlayer, active]);

  // Stop playback immediately if the user disables the player mid-track.
  useEffect(() => {
    if (active) return;
    try {
      playerRef.current?.stopVideo();
    } catch {
      // The embed may not be ready yet; then there is nothing to stop.
    }
    lastQueryRef.current = "";
    setNowPlaying(null);
  }, [active]);

  // When the DJ picks a volume, fold it into the user-facing player volume so the
  // slider stays the single source of truth (the effect below applies it to the player).
  useEffect(() => {
    if (youtubeVolume != null) setPlayerVolume(youtubeVolume);
  }, [youtubeVolume, setPlayerVolume]);

  // Apply the user-facing volume to the player without changing the track.
  useEffect(() => {
    playerRef.current?.setVolume(playerVolume);
  }, [playerVolume]);

  // Remember the last audible volume so unmute can restore it, whether the user
  // muted via the button or dragged the slider all the way to zero.
  useEffect(() => {
    if (playerVolume > 0) prevVolumeRef.current = playerVolume;
  }, [playerVolume]);

  // Clean up the player on unmount.
  useEffect(() => {
    return () => {
      try {
        playerRef.current?.destroy();
      } catch {
        // The embed may already be torn down.
      }
      playerRef.current = null;
    };
  }, []);

  const togglePlay = () => {
    const player = playerRef.current;
    if (!player) return;
    if (paused) player.playVideo();
    else player.pauseVideo();
  };

  const close = () => {
    try {
      playerRef.current?.stopVideo();
    } catch {
      // The embed may not be ready yet; then there is nothing to stop.
    }
    lastQueryRef.current = "";
    setNowPlaying(null);
    setError(null);
    clearYoutube();
  };

  const toggleMute = useCallback(() => {
    if (playerVolume > 0) {
      prevVolumeRef.current = playerVolume;
      setPlayerVolume(0);
    } else {
      setPlayerVolume(prevVolumeRef.current > 0 ? prevVolumeRef.current : 70);
    }
  }, [playerVolume, setPlayerVolume]);

  const hasPlayerContent = !!nowPlaying || loading || !!error;
  // Phones: the floating disc shows only while there is music (loading, playing or an error) or while it is open,
  // not as an empty disc over Home and every chat (QC panel 2, #18).
  const widgetCollapsed = useUIStore((state) => state.spotifyMobileWidgetCollapsed);
  const showPlayer = active && (!mobile || hasPlayerContent || !widgetCollapsed);
  const displayTitle = loading ? "Finding a track..." : error ? error : (nowPlaying?.title ?? "YouTube");
  const displaySubtitle = loading
    ? "Searching YouTube"
    : error
      ? "Playback needs attention"
      : (nowPlaying?.channel ?? nowPlaying?.mood ?? "Ready for Music DJ");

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
        className="mari-youtube-volume-slider w-full"
        title={localizeUi("game.toolbar.volume")}
        aria-label={localizeUi("ui.chat.youtubeplayer.youtubeVolume")}
        style={{ "--range-progress": `${playerVolume}%` } as CSSProperties}
      />
    </div>
  );

  const compactBody = (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <MusicSourceButton source="youtube" className={cn(MUSIC_PLAYER_BORDER_CLASS, MUSIC_PLAYER_BUTTON_BG_CLASS)} />
        <div
          className={cn(
            "flex h-7 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[0.375rem] ring-1",
            MUSIC_PLAYER_TILE_BG_CLASS,
            MUSIC_PLAYER_TILE_RING_CLASS,
          )}
        >
          {loading ? (
            <Spinner size="sm" className={MUSIC_PLAYER_MUTED_CLASS} />
          ) : nowPlaying?.thumbnail ? (
            <img src={nowPlaying.thumbnail} alt="" className="h-full w-full object-cover" />
          ) : (
            <Play size="0.875rem" className={cn("translate-x-px", MUSIC_PLAYER_MUTED_CLASS)} />
          )}
        </div>
        <div className="min-w-0">
          <p
            className={cn("truncate text-[0.6875rem] font-semibold leading-tight", MUSIC_PLAYER_TEXT_CLASS)}
            title={displayTitle}
          >
            {displayTitle}
          </p>
          <p className={cn("truncate text-[0.5625rem] leading-tight", MUSIC_PLAYER_MUTED_CLASS)}>{displaySubtitle}</p>
        </div>
      </div>
      {nowPlaying && (
        <button
          type="button"
          onClick={togglePlay}
          className={cn(
            "inline-flex h-7 w-7 items-center justify-center rounded-full shadow-[0_1px_8px_rgba(255,255,255,0.18)] transition-transform hover:scale-105 active:scale-95",
            MUSIC_PLAYER_ACTION_BG_CLASS,
            MUSIC_PLAYER_ACTION_TEXT_CLASS,
          )}
          aria-label={
            paused ? localizeUi("ui.chat.localmusicplayer.play") : localizeUi("ui.chat.localmusicplayer.pause")
          }
        >
          {paused ? <Play size="0.8125rem" className="translate-x-px" /> : <Pause size="0.8125rem" />}
        </button>
      )}
      {hasPlayerContent && (
        <button
          type="button"
          onClick={() => setShowVideo((v) => !v)}
          className={cn(
            "inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors active:scale-90",
            MUSIC_PLAYER_ICON_CLASS,
            MUSIC_PLAYER_ICON_HOVER_CLASS,
          )}
          aria-label={
            showVideo ? localizeUi("ui.chat.youtubeplayer.hideVideo") : localizeUi("ui.chat.youtubeplayer.showVideo")
          }
        >
          {showVideo ? <ChevronUp size="0.8125rem" /> : <ChevronDown size="0.8125rem" />}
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

  const videoPanel = (
    <div
      data-component="YouTubeVideoPanel"
      data-video-shown={active && hasPlayerContent && showVideo ? "true" : undefined}
      className={cn(
        "fixed top-14 z-40 w-[calc(100vw-1rem)] max-w-80 overflow-hidden rounded-xl border shadow-[0_18px_50px_rgba(0,0,0,0.35)] transition-opacity",
        MUSIC_PLAYER_SHELL_BORDER_CLASS,
        MUSIC_PLAYER_SHELL_BG_CLASS,
        active && hasPlayerContent && showVideo
          ? "left-[max(0.5rem,var(--mari-safe-area-inset-left))] opacity-100"
          : "pointer-events-none -left-[9999px] opacity-0",
      )}
    >
      {/* The IFrame player lives here; YT injects the iframe into this host. */}
      <div ref={hostRef} className="aspect-video w-full bg-black [&_iframe]:size-full" />
      {(nowPlaying || error) && (
        <div className="px-3 py-2">
          {error ? (
            <div className="text-xs text-[var(--destructive)]">{error}</div>
          ) : (
            <div className="min-w-0">
              <div className={cn("truncate text-xs font-medium", MUSIC_PLAYER_TEXT_CLASS)} title={nowPlaying?.title}>
                {nowPlaying?.title}
              </div>
              {nowPlaying?.mood && (
                <div className={cn("truncate text-[11px]", MUSIC_PLAYER_MUTED_CLASS)}>{nowPlaying.mood}</div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (mobile) {
    return (
      <>
        {showPlayer && (
          <MobileMusicWidget
            className="md:hidden"
            collapsedLabel={[localizeUi("ui.chat.youtubeplayer.youtube"), nowPlaying?.title].filter(Boolean).join(": ")}
            collapsedIcon={<MusicSourceGlyph source="youtube" className={cn("h-5 w-5", YOUTUBE_LOGO_CLASS)} />}
            label={localizeUi("ui.chat.youtubeplayer.youtube")}
            collapseTitle={localizeUi("ui.chat.localmusicplayer.closePlayer")}
            volumeControls={volumeControls}
          >
            {compactBody}
          </MobileMusicWidget>
        )}
        {videoPanel}
      </>
    );
  }

  return (
    <>
      {/* Compact mini-player pill — lives in the top bar (upper-left), like Spotify's. */}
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
                "h-full rounded-full",
                YOUTUBE_PROGRESS_FILL_CLASS,
                hasPlayerContent && !paused ? "w-full opacity-80" : "w-8 opacity-50",
              )}
            />
          </div>
        </div>
      )}

      {videoPanel}
    </>
  );
}

export function YouTubeMobileWidget() {
  const enabled = useUIStore((s) => s.musicPlayerEnabled && s.musicPlayerSource === "youtube");
  const isMobileViewport = useMatchMedia(PHONE_LAYOUT_QUERY);

  if (!enabled || !isMobileViewport) return null;

  return <YouTubePlayer mobile />;
}
