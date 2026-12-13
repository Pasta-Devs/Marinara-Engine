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
import {
  MUSIC_PACKAGE_SOURCE_ID_PATTERN,
  isBuiltInMusicPlayerSource,
  musicPackageSourceId,
  type MusicPlayerSource,
} from "@marinara-engine/shared";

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
  registry.set(playerSource, { ...source, packageId, playerSource });
  notify();
  return () => {
    const current = registry.get(playerSource);
    if (current?.packageId !== packageId) return;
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
