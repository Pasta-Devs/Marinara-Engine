// The image style one picture generator (avatar, Create with AI, sprites) uses: the style picked in the
// dialog for this picture, else the open chat's (or its chat setup's) style, else the generator's Model's
// own style, else the Style Profiles default, the same order the server compiles the prompt in.
import {
  findImageStyleProfile,
  IMAGE_DEFAULTS_STORAGE_KEY,
  type ImageStyleProfileSettings,
} from "@marinara-engine/shared";

function readId(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function readRecord(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      return readRecord(JSON.parse(value));
    } catch {
      return {};
    }
  }
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** The style a chat picked for its pictures: its own, else its game setup's. */
export function chatImageStyleId(chatMetadata: Record<string, unknown> | null | undefined): string | null {
  if (!chatMetadata) return null;
  return (
    readId(chatMetadata.imageStyleProfileId) ?? readId(readRecord(chatMetadata.gameSetupConfig).imageStyleProfileId)
  );
}

/** The style saved on a Model's image settings. */
export function connectionImageStyleId(defaultParameters: unknown): string | null {
  return readId(readRecord(readRecord(defaultParameters)[IMAGE_DEFAULTS_STORAGE_KEY]).styleProfileId);
}

export type GenerationStyle = {
  /** The style the picture gets. */
  id: string;
  name: string;
  /** What "Use default" gives, without a pick in the dialog. */
  inheritedId: string;
  inheritedName: string;
  /** Sent with the request: the dialog's pick or the chat's style; null leaves the server's own order. */
  sentId: string | null;
};

export function resolveGenerationStyle(args: {
  picked: string | null;
  chatMetadata?: Record<string, unknown> | null;
  connectionDefaultParameters?: unknown;
  profiles: ImageStyleProfileSettings;
}): GenerationStyle {
  const known = (id: string | null) => (id && args.profiles.profiles.some((profile) => profile.id === id) ? id : null);
  const chatStyle = known(chatImageStyleId(args.chatMetadata));
  const inherited = findImageStyleProfile(
    args.profiles,
    chatStyle ?? known(connectionImageStyleId(args.connectionDefaultParameters)),
  );
  const picked = known(args.picked);
  const style = picked ? findImageStyleProfile(args.profiles, picked) : inherited;
  return {
    id: style.id,
    name: style.name,
    inheritedId: inherited.id,
    inheritedName: inherited.name,
    sentId: picked ?? chatStyle,
  };
}
