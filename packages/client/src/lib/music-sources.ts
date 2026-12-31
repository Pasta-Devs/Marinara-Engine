// ──────────────────────────────────────────────
// Package music sources (Capability API 1.857)
//
// A package registers a client music source through `__MARINARA_HOST__.services.audio.registerMusicSource` and keeps
// its own audio (the Procedural package's Web Audio synthesizer, for example). The Engine owns the source choice, the
// mini player and the delivery of Music DJ intents and Game Mode scenes; it never synthesizes sound itself.
//
// A source's id is also its Music DJ prompt template id: while the source is the active player, the Music DJ agent
// reads `promptTemplates` for the option with that id, so the package ships its prompt beside its source.
// ──────────────────────────────────────────────
import { useSyncExternalStore } from "react";
import {
  BUILT_IN_MUSIC_PLAYER_SOURCES,
  MUSIC_PACKAGE_SOURCE_ID_PATTERN,
  isBuiltInMusicPlayerSource,
  isPackageMusicPlayerSource,
  musicPackageSourceId,
  type MusicPlayerSource,
} from "@marinara-engine/shared";
import { translate } from "../localization/i18n";

/** What Music DJ returned (its JSON `data`), or Game Mode's own scene. Sources read the fields they know. */
export interface PackageMusicIntent {
  [key: string]: unknown;
}

/** Game Mode's stock cue: the scene-analysis state, with the encounter tier while a fight is up. */
export interface PackageMusicScene {
  /** The game's scene-analysis state: "combat", "exploration", "dialogue" and so on. */
  state?: string | null;
  /** While combat is up, the encounter tier the Engine scored the fight at. */
  tier?: string | null;
}

/** A music source an installed package provides. The package keeps the audio; the Engine only calls it. */
export interface PackageMusicSource {
  /** Lowercase letters, digits, `_` or `-`, 1 to 40 characters. Also the Music DJ prompt template id. */
  id: string;
  /** Shown in the Music Player choice and the mini player. */
  label: string;
  /** Apply Music DJ's intent to the running music, moving to the next state rather than cutting. */
  play(intent: PackageMusicIntent): void;
  /** Stop the music (a fade is the source's choice). */
  stop(): void;
  /** 0 to 1. */
  setVolume?(volume: number): void;
  setMuted?(muted: boolean): void;
  /** The chat the music belongs to, or null when the player is off: a source seeds new music per chat. */
  setActive?(active: boolean, chatId: string | null): void;
  /** Game Mode's own scene, so the source follows a fight or a quiet place without Music DJ. */
  setScene?(scene: PackageMusicScene): void;
}

export interface PackageMusicSourceEntry extends PackageMusicSource {
  packageId: string;
  /** The stored player source: `package:<id>`. */
  playerSource: MusicPlayerSource;
}

type Listener = () => void;

const registry = new Map<string, PackageMusicSourceEntry>();
const listeners = new Set<Listener>();
let version = 0;

function notify() {
  version++;
  for (const listener of [...listeners]) listener();
}

/** Bumps on every registration change; `useSyncExternalStore` reads it. */
export function musicSourcesVersion(): number {
  return version;
}

/**
 * Register a package's music source. Returns an unregister function. Registering the same id again from the same
 * package replaces it (a package client reload); another package registering it is refused.
 */
export function registerMusicSource(packageId: string, source: PackageMusicSource): () => void {
  if (!packageId.trim()) throw new Error("A music source needs the package id that registered it.");
  if (!MUSIC_PACKAGE_SOURCE_ID_PATTERN.test(source.id)) {
    throw new Error(`Music source id "${source.id}" must be 1 to 40 lowercase letters, digits, _ or -.`);
  }
  if (isBuiltInMusicPlayerSource(source.id)) {
    throw new Error(`Music source id "${source.id}" is one of the Engine's own players.`);
  }
  const playerSource: MusicPlayerSource = `package:${source.id}`;
  const existing = registry.get(playerSource);
  if (existing && existing.packageId !== packageId) {
    throw new Error(`Music source "${source.id}" is already registered by package ${existing.packageId}.`);
  }
  // Keep the package's own object: a class instance's methods live on its prototype, which a spread would drop, and
  // each call runs with that object as `this`, so its state and private fields stay its own. A call that throws is
  // logged, so a package's error cannot end the generation stream or the render that called it.
  const guarded =
    <A extends unknown[]>(name: string, call: (...args: A) => void) =>
    (...args: A) => {
      try {
        call(...args);
      } catch (error) {
        console.warn(`[music] Music source "${playerSource}" failed in ${name}().`, error);
      }
    };
  const entry: PackageMusicSourceEntry = {
    id: source.id,
    label: source.label,
    packageId,
    playerSource,
    play: guarded("play", (intent: PackageMusicIntent) => source.play(intent)),
    stop: guarded("stop", () => source.stop()),
    setVolume: guarded("setVolume", (volume: number) => source.setVolume?.(volume)),
    setMuted: guarded("setMuted", (muted: boolean) => source.setMuted?.(muted)),
    setActive: guarded("setActive", (active: boolean, chatId: string | null) => source.setActive?.(active, chatId)),
    setScene: guarded("setScene", (scene: PackageMusicScene) => source.setScene?.(scene)),
  };
  registry.set(playerSource, entry);
  notify();
  return () => {
    // Only this registration's own entry: an older handle must not remove the registration that replaced it.
    if (registry.get(playerSource) !== entry) return;
    registry.delete(playerSource);
    notify();
  };
}

/** The source an installed package registered under a stored player source, or null. */
export function getPackageMusicSource(value: string | null | undefined): PackageMusicSourceEntry | null {
  if (typeof value !== "string") return null;
  return registry.get(value) ?? null;
}

/** Every registered source, by label. */
export function listMusicSources(): PackageMusicSourceEntry[] {
  return [...registry.values()].sort((left, right) => left.label.localeCompare(right.label));
}

/**
 * The players that can show, in the picker's order. TopBar and AppShell mount the Engine's own players only while Music
 * DJ is installed, so without it the registered package sources are the only choice.
 */
export function availableMusicSources(musicDjInstalled: boolean): MusicPlayerSource[] {
  return [
    ...(musicDjInstalled ? BUILT_IN_MUSIC_PLAYER_SOURCES : []),
    ...listMusicSources().map((entry) => entry.playerSource),
  ];
}

export function subscribeMusicSources(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Send Music DJ's intent to the active source. Returns false when the source is not registered. */
export function playPackageMusic(value: string | null | undefined, intent: unknown): boolean {
  const source = getPackageMusicSource(value);
  if (!source) return false;
  source.play(intent && typeof intent === "object" && !Array.isArray(intent) ? (intent as PackageMusicIntent) : {});
  return true;
}

let ownedSource: { entry: PackageMusicSourceEntry; chatId: string | null; volume: number } | null = null;

/**
 * The package source the player holds under a stored player source, or null while the player is off, plays something
 * else, or is not mounted because the recovery screen replaced the app. Music DJ results and Game Mode scenes reach a
 * package only through this, since its `play` and `setScene` make sound at once.
 */
export function getActivePackageMusicSource(value: string | null | undefined): PackageMusicSourceEntry | null {
  const entry = getPackageMusicSource(value);
  return entry && ownedSource?.entry === entry ? entry : null;
}

/**
 * Deliver Music DJ's `local_music_control` result. The server chose its provider and prompt from `submittedSource`, the
 * player the request went out with, so a result that arrives after the user switched players is dropped instead of
 * reaching the new one. A package source gets it only while the player holds it (getActivePackageMusicSource); the
 * Custom player gets it through `playLocal`, which only records the pick.
 */
export function deliverMusicDjControl(
  submittedSource: string,
  currentSource: string,
  intent: unknown,
  playLocal: () => void,
): void {
  if (currentSource !== submittedSource) return;
  if (!isPackageMusicPlayerSource(submittedSource)) playLocal();
  else if (getActivePackageMusicSource(submittedSource)) playPackageMusic(submittedSource, intent);
}

/**
 * Hand the active package source its chat and volume (0 to 100; 0 is mute). AppShell alone calls this, so the desktop
 * and phone players only draw controls and a layout change never switches the source off. `entry` is null while the
 * player is off or plays something else: the source that played is then told so and stopped, which also silences a
 * source without setActive.
 */
export function syncActivePackageMusic(
  entry: PackageMusicSourceEntry | null,
  chatId: string | null,
  volume: number,
): void {
  const previous = ownedSource?.entry === entry ? ownedSource : null;
  const changed = (ownedSource?.entry ?? null) !== entry || (entry !== null && previous?.chatId !== chatId);
  if (ownedSource && !previous) {
    ownedSource.entry.setActive?.(false, null);
    ownedSource.entry.stop();
  }
  ownedSource = entry ? { entry, chatId, volume } : null;
  if (entry) {
    const muted = volume <= 0;
    const wasMuted = previous ? previous.volume <= 0 : null;
    if (!previous || previous.chatId !== chatId) entry.setActive?.(true, chatId);
    if (!previous || previous.volume !== volume) entry.setVolume?.(Math.max(0, Math.min(100, volume)) / 100);
    if (wasMuted !== muted) entry.setMuted?.(muted);
  }
  // Game Mode re-sends its scene once the player holds a new source or has handed it a new chat.
  if (changed) notify();
}

export function stopPackageMusic(value: string | null | undefined): void {
  getPackageMusicSource(value)?.stop();
}

/** Whether a stored player source names a package's source. */
export function isRegisteredPackageMusic(value: string | null | undefined): boolean {
  return getPackageMusicSource(value) !== null;
}

/** The package id behind a player source, or null for the Engine's own players. */
export function packageMusicSourceId(value: string | null | undefined): string | null {
  return musicPackageSourceId(value);
}

/** A music player's name in the Music DJ pickers: the Engine's three players, else the package source's label. */
export function getMusicProviderLabel(provider: MusicPlayerSource): string {
  if (provider === "spotify") return "Spotify";
  if (provider === "youtube") return "YouTube";
  if (provider === "custom") return translate("ui.chat.musicdjsetupfields.customPlayer");
  return getPackageMusicSource(provider)?.label ?? provider.replace(/^package:/, "");
}

/** The Engine's three players, then the sources installed packages registered. */
export function useMusicProviderChoices(): MusicPlayerSource[] {
  useSyncExternalStore(subscribeMusicSources, musicSourcesVersion, musicSourcesVersion);
  return ["spotify", "youtube", "custom", ...listMusicSources().map((entry) => entry.playerSource)];
}
