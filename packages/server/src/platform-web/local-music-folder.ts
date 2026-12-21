// platform/local-music-folder.ts for the phone build (#11270). The Music DJ cannot read a music folder outside the
// app, so it finds no tracks there and cannot pick or open one.
import type * as Platform from "../platform/local-music-folder.js";
import { resolve } from "./host-path.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./local-music-folder.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "A music folder outside the app";

/** The setting's folder, as on a computer: services/agents/agent-executor.ts then finds no tracks in it. */
export const normalizeExternalMusicFolder: typeof Platform.normalizeExternalMusicFolder = (value) => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? resolve(trimmed) : null;
};
/** No tracks, as on a computer when the folder is not there. */
export const collectExternalLocalMusicTracks: typeof Platform.collectExternalLocalMusicTracks = () => [];
export const pickMusicFolder: typeof Platform.pickMusicFolder = async () => refuse(FEATURE);
/** Null, as on a computer when the file cannot be opened: the music route answers "Music file not found". */
export const openUnchangedMusicFile: typeof Platform.openUnchangedMusicFile = async () => null;
