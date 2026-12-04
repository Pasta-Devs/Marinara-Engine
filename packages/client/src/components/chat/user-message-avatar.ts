import { normalizeAvatarCrop, type AvatarCrop, type MessageExtra } from "@marinara-engine/shared";
import type { PersonaInfo } from "./chat-area.types";

/**
 * The avatar a user message shows: the persona frozen in its snapshot, so a later avatar edit doesn't restyle past
 * messages. A worn wardrobe picture of the chat's current persona (#10274) shows the current look, on old messages too.
 */
export function userMessageAvatar(
  snapshot: MessageExtra["personaSnapshot"],
  personaInfo: PersonaInfo | undefined,
): { url: string | null; crop: AvatarCrop | null } {
  const wearsNow = personaInfo?.wardrobeAvatar === true && (!snapshot || snapshot.personaId === personaInfo.id);
  if (!snapshot || wearsNow) return { url: personaInfo?.avatarUrl ?? null, crop: personaInfo?.avatarCrop ?? null };
  return { url: snapshot.avatarUrl ?? null, crop: normalizeAvatarCrop(snapshot.avatarCrop) ?? null };
}
