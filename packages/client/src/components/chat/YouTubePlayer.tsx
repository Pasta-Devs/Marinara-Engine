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
import { usePageActivity } from "../../hooks/use-page-activity";
import { useUncovered } from "../../hooks/use-uncovered";
import { APP_SHOWS_YOUTUBE, AppYouTubePlayer, useAppYouTubePlace, type YTPlayer } from "../../lib/app-youtube-player";
import { RUNS_ON_PHONE } from "../../lib/build-flags";
import { translate } from "../../localization/i18n";

interface SearchResult {
  videoId: string;
  title: string;
  channel: string;
  thumbnail: string | null;
}

let ytApiPromise: Promise<void> | null = null;

const YOUTUBE_PROGRESS_FILL_CLASS = "bg-[#FF0000]";
const YOUTUBE_LOGO_CLASS = "text-[#FF0000]";

// YouTube's rules for an app that shows its player: at least 200 by 200 pixels, 480 by 270 where there is room, on
// screen and uncovered for as long as it plays. When the app itself runs the Engine, it keeps them: the panel below
// opens with the first track, and the player starts, pauses and goes on with what is seen of it.
/**
 * The panel lies over the chat's floating buttons (PHONE_BUBBLE_Z_INDEX), since one on the player would keep it paused,
 * and leaves their row under the top bar free where the screen is high enough. A low screen, as with the keyboard open
 * or on the phone's side, gets the smallest player.
 */
const PHONE_PANEL_CLASS = cn(
  "top-[calc(env(safe-area-inset-top)+var(--mari-topbar-height,3rem)+0.5rem)] z-[45] max-w-[480px]",
  "max-md:[@media(min-height:481px)]:top-[calc(env(safe-area-inset-top)+var(--mari-topbar-height,3rem)+3.25rem)]",
  "[@media(max-height:480px)]:max-w-[356px]",
);
/** Too low for the panel, as a phone on its side with the keyboard open. */
const NO_ROOM_QUERY = "(max-height: 319px)";
/**
 * YouTube asks an app to name itself by an address made from its id. The Android app answers this one itself, with a
 * page that holds YouTube's player and passes its messages on (mobile/android, res/raw/youtube_player.html), so YouTube
 * hears of the app and not of the address its server has on the phone.
 */
const ANDROID_APP = "https://net.marinaraengine.app";

/**
 * YouTube's player, for YouTube's script to take over. The Engine's pages tell no other site their address, and YouTube
 * plays for nobody who keeps it back (error 153), so this one frame tells it. The frame YouTube's script would make asks
 * for the same, but it gets its address only once it is on the page, and WebKit then goes by the page's policy.
 */
function youTubeFrame() {
  const frame = document.createElement("iframe");
  const params = { enablejsapi: "1", autoplay: "1", playsinline: "1", modestbranding: "1", rel: "0" };
  const origin = RUNS_ON_PHONE ? ANDROID_APP : window.location.origin;
  frame.title = "YouTube";
  frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
  frame.allowFullscreen = true;
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frame.src = `${RUNS_ON_PHONE ? ANDROID_APP : "https://www.youtube.com"}/embed/?${new URLSearchParams({ ...params, origin })}`;
  return frame;
}

const DID_NOT_LOAD = "youtube-did-not-load";

/** Load the YouTube IFrame Player API script once. After a failure the next call tries again. */
function loadYouTubeApi(): Promise<void> {
  const w = window as any;
  if (w.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise<void>((resolve, reject) => {
    const prev = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    tag.onerror = () => {
      tag.remove();
      ytApiPromise = null;
      reject(new Error(DID_NOT_LOAD));
    };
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
  /** The one player, from when it is asked for: a second call before it is ready must not make another. */
  const madePlayerRef = useRef<Promise<YTPlayer> | null>(null);
  const appPlayerRef = useRef<AppYouTubePlayer | null>(null);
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
  const [failure, setError] = useState<string | null>(null);
  // On a phone it says what the player does, so a track that waits to be seen counts as paused.
  const [paused, setPaused] = useState(RUNS_ON_PHONE);
  const [showVideo, setShowVideo] = useState(RUNS_ON_PHONE);
  /**
   * On a phone: what to play once the player is seen. A new object each time somebody asks for it. `gone` is one that
   * the iPhone app lost its player for, and waits for Play.
   */
  const [wanted, setWanted] = useState<{ videoId: string; gone?: boolean } | null>(null);
  const didNotLoad = failure === DID_NOT_LOAD || (!failure && wanted?.gone);
  const error = didNotLoad ? localizeUi("ui.chat.youtubeplayer.didNotLoad") : failure;
  const loadedVideoRef = useRef<string | null>(null);
  const pausedByPersonRef = useRef(false);
  /** YouTube has yet to tell of a pause that came from here, not from the person. */
  const pausedUnseenRef = useRef(false);
  /** The iPhone app keeps the player from sight (AppYouTubePlayer). A ref too: the pause it brings comes right after. */
  const [appCovers, setAppCovers] = useState(false);
  const appCoversRef = useRef(false);
  const noRoom = useMatchMedia(NO_ROOM_QUERY) && RUNS_ON_PHONE;
  const pageVisible = usePageActivity();

  volumeRef.current = playerVolume;
  const active = musicPlayerActive && (mobile || desktopViewport);
  const videoShown =
    active && showVideo && (RUNS_ON_PHONE ? !!nowPlaying && !noRoom : !!nowPlaying || loading || !!error);
  const uncovered = useUncovered(hostRef, RUNS_ON_PHONE && videoShown, APP_SHOWS_YOUTUBE);
  useAppYouTubePlace(hostRef, videoShown && uncovered);
  const mayPlay = !RUNS_ON_PHONE || (videoShown && uncovered && pageVisible && !appCovers);
  const mayPlayRef = useRef(mayPlay);
  mayPlayRef.current = mayPlay;

  const pauseUnseen = useCallback((player: YTPlayer | null) => {
    pausedUnseenRef.current = true;
    player?.pauseVideo();
  }, []);

  /** Lets the player go. The next track, or Play, asks for a new one. */
  const dropPlayer = useCallback(() => {
    appPlayerRef.current?.destroy();
    appPlayerRef.current = null;
    // YouTube's own that is still being made goes as soon as it is there.
    void madePlayerRef.current
      ?.then((player) => player.destroy())
      .catch(() => {
        // The embed may already be torn down.
      });
    madePlayerRef.current = null;
    playerRef.current = null;
    loadedVideoRef.current = null;
    // The app says nothing of a new player that nothing covers.
    appCoversRef.current = false;
    setAppCovers(false);
  }, []);

  const createPlayer = useCallback(async () => {
    if (!APP_SHOWS_YOUTUBE) await loadYouTubeApi();
    const w = window as any;
    const Player = APP_SHOWS_YOUTUBE ? AppYouTubePlayer : w.YT.Player;
    const frame = APP_SHOWS_YOUTUBE ? null : youTubeFrame(); // React never tracks it
    if (frame) hostRef.current?.appendChild(frame);
    return await new Promise<YTPlayer>((resolve) => {
      const player: YTPlayer = new Player(frame, {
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
            const pausedUnseen = e.data === 2 && pausedUnseenRef.current;
            if (e.data === 1 || e.data === 2) pausedUnseenRef.current = false;
            if (!mayPlayRef.current || appCoversRef.current) {
              // Nobody sees it: neither a tap elsewhere nor the end of the track starts it.
              if (e.data === 1) pauseUnseen(player);
              return;
            }
            if ((e.data === 1 || e.data === 2) && !pausedUnseen) pausedByPersonRef.current = e.data === 2;
            // Loop the current track until the DJ picks a new one.
            if (e.data === 0) {
              player.seekTo(0, true);
              player.playVideo();
            }
          },
          // The app's own, which YouTube's player never calls.
          onCovered: (covered: boolean) => {
            appCoversRef.current = covered;
            setAppCovers(covered);
          },
          onGone: () => {
            dropPlayer();
            setWanted((track) => track && { ...track, gone: true });
            setPaused(true);
          },
        },
      });
      if (player instanceof AppYouTubePlayer) appPlayerRef.current = player;
    });
  }, [pauseUnseen, dropPlayer]);

  /** The IFrame player, created on first use. */
  const ensurePlayer = useCallback(
    () =>
      (madePlayerRef.current ??= createPlayer().catch((failure) => {
        madePlayerRef.current = null;
        throw failure;
      })),
    [createPlayer],
  );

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
          if (!cancelled) setError(translate("ui.chat.youtubeplayer.noResults", { query }));
          return;
        }
        const player = RUNS_ON_PHONE ? null : await ensurePlayer();
        if (cancelled) return;
        lastQueryRef.current = query;
        player?.loadVideoById(top.videoId);
        if (volumeRef.current != null) player?.setVolume(volumeRef.current);
        if (RUNS_ON_PHONE) {
          pausedByPersonRef.current = false;
          setWanted({ videoId: top.videoId });
        }
        setNowPlaying({
          title: top.title,
          mood: youtubePlay.mood,
          channel: top.channel,
          thumbnail: top.thumbnail,
        });
        if (!RUNS_ON_PHONE) setPaused(false);
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : translate("ui.chat.youtubeplayer.youtubePlaybackFailed"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [youtubePlay, ensurePlayer, active]);

  // On a phone the player starts, pauses and goes on with what is seen of it.
  useEffect(() => {
    if (!RUNS_ON_PHONE || !wanted || wanted.gone) return;
    if (!mayPlay) {
      pauseUnseen(playerRef.current);
      return;
    }
    let cancelled = false;
    ensurePlayer()
      .then((player) => {
        if (cancelled || pausedByPersonRef.current) return;
        if (loadedVideoRef.current === wanted.videoId) return player.playVideo();
        loadedVideoRef.current = wanted.videoId;
        player.loadVideoById(wanted.videoId);
      })
      .catch(() => {
        if (!cancelled) setWanted({ ...wanted, gone: true });
      });
    return () => {
      cancelled = true;
    };
  }, [wanted, mayPlay, ensurePlayer, pauseUnseen]);

  const stop = useCallback(() => {
    try {
      playerRef.current?.stopVideo();
    } catch {
      // The embed may not be ready yet; then there is nothing to stop.
    }
    lastQueryRef.current = "";
    loadedVideoRef.current = null;
    // A search that still runs is cancelled and says nothing more.
    setLoading(false);
    setWanted(null);
    setNowPlaying(null);
    if (RUNS_ON_PHONE) setPaused(true);
    // With it goes what YouTube stored in the app.
    if (APP_SHOWS_YOUTUBE) dropPlayer();
  }, [dropPlayer]);

  // Stop playback immediately if the user disables the player mid-track.
  useEffect(() => {
    if (active) return;
    stop();
    // A phone that turns goes from one layout's player to the other's, and back to this one with the same song.
    if (RUNS_ON_PHONE) lastNonceRef.current = 0;
  }, [active, stop]);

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
  useEffect(() => dropPlayer, [dropPlayer]);

  const togglePlay = () => {
    const player = playerRef.current;
    if (RUNS_ON_PHONE) {
      // Noted here and not only when YouTube tells of it, which can be after the player is covered.
      pausedByPersonRef.current = videoShown && !paused;
      if (pausedByPersonRef.current) return player?.pauseVideo();
      setShowVideo(true);
      // It starts where every track does, once it is seen.
      setWanted((track) => track && { videoId: track.videoId });
      return;
    }
    if (!player) return;
    if (paused) player.playVideo();
    else player.pauseVideo();
  };

  const close = () => {
    stop();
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
  // On a phone the music runs only with its video on the screen.
  const showsPlay = paused || (RUNS_ON_PHONE && !videoShown);
  const displayTitle = loading
    ? localizeUi("ui.chat.youtubeplayer.findingATrack")
    : error
      ? error
      : (nowPlaying?.title ?? "YouTube");
  const displaySubtitle = loading
    ? localizeUi("ui.chat.youtubeplayer.searchingYoutube")
    : error
      ? localizeUi("ui.chat.localmusicplayer.playbackNeedsAttention")
      : (nowPlaying?.channel ?? nowPlaying?.mood ?? localizeUi("ui.chat.localmusicplayer.readyForMusicDj"));

  const volumeMuted = playerVolume <= 0;
  const VolumeIcon = volumeMuted ? VolumeX : Volume2;
  const stopPointer = (event: ReactPointerEvent<HTMLElement>) => event.stopPropagation();
  // iOS lets no page set the volume.
  const volumeControls = APP_SHOWS_YOUTUBE ? null : (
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
      {/* On a screen too low for the player there is nothing to play or show. It goes on once there is room. */}
      {nowPlaying && !noRoom && (
        <button
          type="button"
          onClick={togglePlay}
          className={cn(
            "inline-flex h-7 w-7 items-center justify-center rounded-full shadow-[0_1px_8px_rgba(255,255,255,0.18)] transition-transform hover:scale-105 active:scale-95",
            MUSIC_PLAYER_ACTION_BG_CLASS,
            MUSIC_PLAYER_ACTION_TEXT_CLASS,
          )}
          aria-label={
            showsPlay ? localizeUi("ui.chat.localmusicplayer.play") : localizeUi("ui.chat.localmusicplayer.pause")
          }
        >
          {showsPlay ? <Play size="0.8125rem" className="translate-x-px" /> : <Pause size="0.8125rem" />}
        </button>
      )}
      {(RUNS_ON_PHONE ? nowPlaying && !noRoom : hasPlayerContent) && (
        <button
          type="button"
          onClick={() => setShowVideo((v) => !v)}
          className={cn(
            "inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors active:scale-90",
            MUSIC_PLAYER_ICON_CLASS,
            MUSIC_PLAYER_ICON_HOVER_CLASS,
          )}
          aria-label={
            !showVideo
              ? localizeUi("ui.chat.youtubeplayer.showVideo")
              : RUNS_ON_PHONE
                ? localizeUi("ui.chat.youtubeplayer.pauseAndHideVideo")
                : localizeUi("ui.chat.youtubeplayer.hideVideo")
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
      data-video-shown={videoShown ? "true" : undefined}
      data-phone-toast-below={RUNS_ON_PHONE && videoShown ? "" : undefined}
      className={cn(
        "fixed w-[calc(100vw-1rem)] overflow-hidden rounded-xl border shadow-[0_18px_50px_rgba(0,0,0,0.35)] transition-opacity",
        RUNS_ON_PHONE ? PHONE_PANEL_CLASS : "top-14 z-40 max-w-80",
        MUSIC_PLAYER_SHELL_BORDER_CLASS,
        MUSIC_PLAYER_SHELL_BG_CLASS,
        videoShown
          ? "left-[max(0.5rem,var(--mari-safe-area-inset-left))] opacity-100"
          : "pointer-events-none -left-[9999px] opacity-0",
      )}
    >
      {/* The IFrame player lives here (youTubeFrame). */}
      <div
        ref={hostRef}
        className={cn("aspect-video w-full bg-black [&_iframe]:size-full", RUNS_ON_PHONE && "min-h-[200px]")}
      />
      {mobile && RUNS_ON_PHONE && videoShown ? (
        <div className="p-2">
          <div className="flex items-center gap-2">{compactBody}</div>
          {volumeControls && <div className="mt-1 [@media(max-height:480px)]:hidden">{volumeControls}</div>}
        </div>
      ) : null}
      {(nowPlaying || error) && !(mobile && RUNS_ON_PHONE) && (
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
        {showPlayer && !(RUNS_ON_PHONE && videoShown) && (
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
          {volumeControls && <div className="hidden w-24 shrink-0 lg:flex">{volumeControls}</div>}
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
