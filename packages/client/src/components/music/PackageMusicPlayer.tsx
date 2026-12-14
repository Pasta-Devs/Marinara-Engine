// ──────────────────────────────────────────────
// The mini player for a package's registered music source (Capability API 1.857).
//
// The package keeps the audio. This player shows which source plays, hands it the chosen chat, volume and mute, and
// lets the user switch away through MusicSourceButton. Music DJ intents and Game Mode scenes arrive through
// lib/music-sources; nothing here synthesizes sound.
// ──────────────────────────────────────────────
import { Music2, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore, type CSSProperties } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { MD_UP_QUERY, PHONE_LAYOUT_QUERY, useMatchMedia } from "../../hooks/use-match-media";
import {
  getPackageMusicSource,
  musicSourcesVersion,
  subscribeMusicSources,
  syncActivePackageMusic,
  type PackageMusicSourceEntry,
} from "../../lib/music-sources";
import { cn } from "../../lib/utils";
import { Slider } from "../ui/Slider";
import { useChatStore } from "../../stores/chat.store";
import { useUIStore } from "../../stores/ui.store";
import {
  MobileMusicWidget,
  MUSIC_PLAYER_ACTION_BG_CLASS,
  MUSIC_PLAYER_ACTION_TEXT_CLASS,
  MUSIC_PLAYER_BUTTON_BG_CLASS,
  MUSIC_PLAYER_ICON_CLASS,
  MUSIC_PLAYER_ICON_HOVER_CLASS,
  MUSIC_PLAYER_MUTED_CLASS,
  MUSIC_PLAYER_SHELL_BG_CLASS,
  MUSIC_PLAYER_SHELL_BORDER_CLASS,
  MUSIC_PLAYER_TEXT_CLASS,
  MUSIC_PLAYER_TILE_BG_CLASS,
  MUSIC_PLAYER_TILE_RING_CLASS,
} from "./MobileMusicWidget";
import { MusicSourceButton, MusicSourceGlyph } from "./MusicSourceButton";

/** The active package source, following registrations so a late package client still appears. */
function useActivePackageMusicSource(): PackageMusicSourceEntry | null {
  const source = useUIStore((s) => s.musicPlayerSource);
  useSyncExternalStore(subscribeMusicSources, musicSourcesVersion, musicSourcesVersion);
  return getPackageMusicSource(source);
}

/**
 * The active source's lifecycle, mounted once by AppShell: it hands the source its chat and volume, and stops the one
 * that played when the player turns off or another source takes over. The players below only draw controls, so a
 * layout change (the phone widget unmounting as the window widens) never switches the source off.
 */
export function usePackageMusicLifecycle() {
  const entry = useActivePackageMusicSource();
  const enabled = useUIStore((s) => s.musicPlayerEnabled);
  const chatId = useChatStore((s) => s.activeChatId);
  const volume = useUIStore((s) => s.packageMusicPlayerVolume);
  useEffect(() => {
    syncActivePackageMusic(enabled ? entry : null, chatId, volume);
  }, [enabled, entry, chatId, volume]);
  // AppShell unmounts behind the recovery screen while the page stays open: stop the source there too.
  useEffect(() => () => syncActivePackageMusic(null, null, 0), []);
}

export function PackageMusicPlayer({ mobile = false }: { mobile?: boolean } = {}) {
  const { t: localizeUi } = useUiTranslation();
  const entry = useActivePackageMusicSource();
  const source = useUIStore((s) => s.musicPlayerSource);
  const enabled = useUIStore((s) => s.musicPlayerEnabled);
  const playerVolume = useUIStore((s) => s.packageMusicPlayerVolume);
  const setPlayerVolume = useUIStore((s) => s.setPackageMusicPlayerVolume);
  const desktopViewport = useMatchMedia(MD_UP_QUERY);
  const prevVolumeRef = useRef(70);
  const active = enabled && !!entry;

  // Unmute returns to the last level heard. The source itself hears the volume through usePackageMusicLifecycle.
  useEffect(() => {
    if (playerVolume > 0) prevVolumeRef.current = playerVolume;
  }, [playerVolume]);

  if (!active || !entry) return null;
  if (!mobile && !desktopViewport) return null;

  const volumeMuted = playerVolume <= 0;
  const VolumeIcon = volumeMuted ? VolumeX : Volume2;
  const toggleMute = () => {
    if (playerVolume > 0) {
      prevVolumeRef.current = playerVolume;
      setPlayerVolume(0);
    } else {
      setPlayerVolume(prevVolumeRef.current > 0 ? prevVolumeRef.current : 70);
    }
  };

  const volumeControls = (
    <div
      className="flex w-full shrink-0 items-center gap-1"
      onPointerDown={(event) => event.stopPropagation()}
      onPointerMove={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onPointerCancel={(event) => event.stopPropagation()}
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
        min={0}
        max={100}
        step={1}
        value={playerVolume}
        onChange={setPlayerVolume}
        className="mari-local-music-volume-slider w-full"
        title={localizeUi("ui.music.packagemusicplayer.volume")}
        aria-label={localizeUi("ui.music.packagemusicplayer.volume")}
        style={{ "--range-progress": `${playerVolume}%` } as CSSProperties}
      />
    </div>
  );

  const compactBody = (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <MusicSourceButton source={source} className={MUSIC_PLAYER_BUTTON_BG_CLASS} />
        <div
          className={cn(
            "flex h-7 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[0.375rem] ring-1",
            MUSIC_PLAYER_TILE_BG_CLASS,
            MUSIC_PLAYER_TILE_RING_CLASS,
          )}
        >
          <Music2 size="0.875rem" className="text-[var(--primary)]" />
        </div>
        <div className="min-w-0">
          <p
            className={cn("truncate text-[0.6875rem] font-semibold leading-tight", MUSIC_PLAYER_TEXT_CLASS)}
            title={entry.label}
          >
            {entry.label}
          </p>
          <p className={cn("truncate text-[0.5625rem] leading-tight", MUSIC_PLAYER_MUTED_CLASS)}>
            {localizeUi("ui.music.packagemusicplayer.ready")}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={toggleMute}
        className={cn(
          "inline-flex h-7 w-7 items-center justify-center rounded-full shadow-[0_1px_8px_color-mix(in_srgb,var(--primary)_45%,transparent)] transition-transform hover:scale-105 active:scale-95",
          MUSIC_PLAYER_ACTION_BG_CLASS,
          MUSIC_PLAYER_ACTION_TEXT_CLASS,
        )}
        aria-label={
          volumeMuted
            ? localizeUi("ui.music.packagemusicplayer.unmute")
            : localizeUi("ui.music.packagemusicplayer.mute")
        }
      >
        <VolumeIcon size="0.8125rem" />
      </button>
      <button
        type="button"
        onClick={() => entry.stop()}
        className={cn(
          "inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors active:scale-90",
          MUSIC_PLAYER_ICON_CLASS,
          MUSIC_PLAYER_ICON_HOVER_CLASS,
        )}
        aria-label={localizeUi("ui.music.packagemusicplayer.stop")}
      >
        <X size="0.8125rem" />
      </button>
    </>
  );

  if (mobile) {
    return (
      <MobileMusicWidget
        className="md:hidden"
        collapsedIcon={<MusicSourceGlyph source={source} className="h-5 w-5 text-[var(--primary)]" />}
        label={entry.label}
        collapseTitle={localizeUi("ui.chat.localmusicplayer.closePlayer")}
        volumeControls={volumeControls}
      >
        {compactBody}
      </MobileMusicWidget>
    );
  }

  return (
    <div
      className={cn(
        "relative hidden h-10 min-w-0 max-w-[31rem] flex-1 items-center gap-2 overflow-hidden rounded-full border px-2.5 md:flex",
        MUSIC_PLAYER_SHELL_BORDER_CLASS,
        MUSIC_PLAYER_SHELL_BG_CLASS,
      )}
    >
      {compactBody}
      <div className="hidden w-24 shrink-0 lg:flex">{volumeControls}</div>
    </div>
  );
}

export function PackageMusicMobileWidget() {
  const entry = useActivePackageMusicSource();
  const enabled = useUIStore((s) => s.musicPlayerEnabled);
  const isMobileViewport = useMatchMedia(PHONE_LAYOUT_QUERY);

  if (!enabled || !entry || !isMobileViewport) return null;

  return <PackageMusicPlayer mobile />;
}
