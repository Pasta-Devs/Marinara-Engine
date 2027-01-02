// Which asset paths a profile import may restore, and the check each file must pass first. Staging, promoting and
// rolling back the files lives in platform/profile-import-staging.ts.
import type { ChatBackgroundIndexPath } from "../game/chat-background-indexes.js";

export class ProfileImportAssetValidationError extends Error {}

export function safeRelativeAssetParts(path: string): string[] {
  const parts = path.replace(/\\/g, "/").split("/").filter(Boolean);
  if (parts.length < 2 || parts.some((part) => part === "." || part === ".." || part.includes(":"))) {
    throw new ProfileImportAssetValidationError(`Profile asset path is invalid: ${path}`);
  }
  return parts;
}

function profileAssetImagePolicy(path: string): { allowSvg?: boolean } | null {
  const normalized = path.replace(/\\/g, "/");
  if (
    normalized.startsWith("avatars/") ||
    normalized.startsWith("custom-emojis/") ||
    normalized.startsWith("custom-stickers/") ||
    normalized.startsWith("lorebooks/images/") ||
    normalized.startsWith("prompts/images/") ||
    normalized.startsWith("agents/images/") ||
    normalized.startsWith("connections/images/")
  ) {
    return {};
  }
  if (normalized.startsWith("gallery/")) return {};
  if (normalized.startsWith("backgrounds/")) {
    return normalized === "backgrounds/meta.json" || normalized === "backgrounds/organization.json" ? null : {};
  }
  if (normalized.startsWith("sprites/") || normalized.startsWith("game-assets/sprites/")) {
    return { allowSvg: true };
  }
  if (normalized.startsWith("game-assets/backgrounds/")) return {};
  // Avatar model folders: PNGTuber layers are served as images, so they restore only as images.
  if (/^avatar-models\/[^/]+\/[^/]+\/pngtuber\//u.test(normalized)) return {};
  return null;
}

function isProfileVideoAssetPath(path: string): boolean {
  return (
    path.startsWith("gallery/character-videos/") ||
    path.startsWith("gallery/persona-videos/") ||
    path.startsWith("game-scene-videos/") ||
    path.startsWith("conversation-call-character-videos/")
  );
}

/** What a staged asset must pass before it may stay: "none" keeps it as it is, "refused-image" always skips it. */
export type ProfileImportAssetCheck =
  | { kind: "sprite-catalog" }
  | { kind: "mari-picture-list" }
  | { kind: "background-index"; index: ChatBackgroundIndexPath }
  | { kind: "empty-marker" }
  | { kind: "video" }
  | { kind: "image"; policy: { allowSvg?: boolean } }
  | { kind: "refused-image" }
  | { kind: "none" };

export function profileImportAssetCheck(path: string): ProfileImportAssetCheck {
  const normalized = path.replace(/\\/g, "/");
  if (/^sprites\/[^/]+\/catalog\.json$/u.test(normalized)) return { kind: "sprite-catalog" };
  // The list of Professor Mari's pictures (mari-preview-list.ts): the Engine shows one only while this names it.
  if (normalized === "gallery/mari-images/manifest.json") return { kind: "mari-picture-list" };
  // What the Engine records about the background library's pictures (chat-background-indexes.ts).
  if (
    normalized === "backgrounds/scenes.json" ||
    normalized === "backgrounds/gallery-links.json" ||
    normalized === "backgrounds/weather-masks/masks.json"
  ) {
    return { kind: "background-index", index: normalized };
  }
  // The game-asset seeder drops an empty `.native` marker into every bundled
  // asset directory and profile exports archive those directories verbatim.
  // Tolerate exactly that marker — empty, dot-prefixed, never served as
  // media — so a stock profile backup restores instead of failing image
  // validation on the seeder's own file.
  if (normalized.startsWith("game-assets/") && (normalized.split("/").pop() ?? "") === ".native") {
    return { kind: "empty-marker" };
  }
  if (isProfileVideoAssetPath(normalized)) {
    if (/\.json$/iu.test(normalized)) return { kind: "none" };
    return { kind: "video" };
  }

  const imagePolicy = profileAssetImagePolicy(normalized);
  if (!imagePolicy) {
    const leafName = normalized.split("/").pop() ?? "";
    const looksLikeServedImage =
      /\.(?:avif|gif|jpe?g|png|svg|webp)$/iu.test(leafName) &&
      (normalized.startsWith("game-assets/") || normalized.startsWith("sprites/"));
    if (looksLikeServedImage) return { kind: "refused-image" };
    return { kind: "none" };
  }
  return { kind: "image", policy: imagePolicy };
}
