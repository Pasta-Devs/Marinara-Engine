import {
  normalizeAvatarCrop,
  normalizeScheduleLinks,
  resolveScheduleLinks,
  type AvatarCrop,
  type ConversationScheduleLink,
  type ResolvedScheduleLink,
  type ScheduleLinkCard,
} from "@marinara-engine/shared";

/** A character as Shared time shows it: name, avatar and the schedule links stored on its card. */
export type ScheduleLinkRosterEntry = {
  id: string;
  name: string;
  avatarPath: string | null;
  avatarCrop: AvatarCrop | null;
  links: ConversationScheduleLink[];
};

/** Reads the character list (`useCharacters`) into a roster by id. Rows that don't parse are skipped. */
export function readScheduleLinkRoster(rows: unknown): Map<string, ScheduleLinkRosterEntry> {
  const roster = new Map<string, ScheduleLinkRosterEntry>();
  if (!Array.isArray(rows)) return roster;
  for (const row of rows as Array<Record<string, unknown>>) {
    const id = typeof row?.id === "string" ? row.id : "";
    if (!id) continue;
    let data: Record<string, unknown> = row;
    if (typeof row.data === "string") {
      try {
        const parsed: unknown = JSON.parse(row.data);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) continue;
        data = parsed as Record<string, unknown>;
      } catch {
        continue;
      }
    }
    const extensions =
      data.extensions && typeof data.extensions === "object" ? (data.extensions as Record<string, unknown>) : {};
    roster.set(id, {
      id,
      name: typeof data.name === "string" && data.name.trim() ? data.name : id,
      avatarPath: typeof row.avatarPath === "string" ? row.avatarPath : null,
      avatarCrop: normalizeAvatarCrop(extensions.avatarCrop),
      links: normalizeScheduleLinks(extensions.conversationScheduleLinks, id),
    });
  }
  return roster;
}

/** Everyone `characterId` is linked with; `ownLinks` stands in for the links saved on its own card. */
export function resolveRosterScheduleLinks(
  roster: ReadonlyMap<string, ScheduleLinkRosterEntry>,
  characterId: string,
  ownLinks?: readonly ConversationScheduleLink[],
): ResolvedScheduleLink[] {
  const cards: ScheduleLinkCard[] = [];
  for (const entry of roster.values()) {
    if (entry.id !== characterId && entry.links.length > 0) cards.push({ id: entry.id, links: entry.links });
  }
  cards.push({ id: characterId, links: ownLinks ?? roster.get(characterId)?.links ?? [] });
  // A link to a character that no longer exists is not shown.
  return resolveScheduleLinks(characterId, cards).filter((link) => roster.has(link.characterId));
}
