// The chat gallery's image search (GET /gallery/assets/:chatId): one asset, and how the search matches it. The server
// pages the matches and the app names each kind, so both read this file.

export type ChatAssetKind = "chat-gallery" | "character-gallery" | "persona-gallery" | "sprite" | "avatar";

export interface ChatAssetBrowserItem {
  id: string;
  kind: ChatAssetKind;
  ownerType: "chat" | "character" | "persona";
  ownerId: string;
  ownerName: string;
  name: string;
  prompt: string;
  width: number | null;
  height: number | null;
  createdAt: string | null;
  url: string;
  cardUrl: string;
}

/** The gallery's name for each kind of asset. The search matches these words too. */
export function chatAssetKindLabel(kind: ChatAssetKind): string {
  if (kind === "chat-gallery") return "Chat gallery";
  if (kind === "character-gallery") return "Character gallery";
  if (kind === "persona-gallery") return "Persona gallery";
  if (kind === "avatar") return "Avatar";
  return "Sprite";
}

/** Whether an asset matches the search: its file name, owner, prompt or kind contains the text, in any case. */
export function chatAssetMatchesSearch(asset: ChatAssetBrowserItem, search: string): boolean {
  const query = search.trim().toLowerCase();
  return [asset.name, asset.ownerName, asset.prompt, chatAssetKindLabel(asset.kind)].some((value) =>
    value.toLowerCase().includes(query),
  );
}

/** The gallery row id of a picture in this chat's own gallery; null for any other asset. */
export function chatGalleryImageId(asset: ChatAssetBrowserItem, chatId: string): string | null {
  if (asset.kind !== "chat-gallery" || asset.ownerId !== chatId) return null;
  return asset.id.startsWith("chat-gallery:") ? asset.id.slice("chat-gallery:".length) : asset.id;
}
