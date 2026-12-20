import type { DB } from "../../db/connection.js";
import { type RoleplaySoundSource } from "@marinara-engine/shared";
import { generateAudioAsset } from "./generative-audio.service.js";
import { findLibraryAsset } from "../game/asset-meaning-match.service.js";

/** Compatibility entry point for the existing Roleplay sound command. */
export async function generateRoleplaySoundEffect(
  db: DB,
  prompt: string,
  connectionId: string | null,
  debugMode: boolean,
  signal?: AbortSignal,
) {
  return generateAudioAsset(db, { kind: "sfx", prompt, audioConnectionId: connectionId, debugMode, signal });
}

/**
 * The clip for a Roleplay [sound] cue: a Game Assets sound effect found as Game Mode finds one (bundled, uploaded or
 * generated earlier), else a generated clip when the chat allows generation. Null when the library has none and the
 * chat uses the library only.
 */
export async function resolveRoleplaySoundCue(
  db: DB,
  description: string,
  options: {
    source: RoleplaySoundSource;
    connectionId: string | null;
    debugMode: boolean;
    signal?: AbortSignal;
  },
): Promise<{ path: string; library: boolean } | null> {
  const library = await findLibraryAsset(db, description, "sfx", { signal: options.signal });
  options.signal?.throwIfAborted();
  if (library) return { path: library.path, library: true };
  if (options.source === "library") return null;
  const generated = await generateRoleplaySoundEffect(
    db,
    description,
    options.connectionId,
    options.debugMode,
    options.signal,
  );
  return { path: generated.path, library: false };
}
