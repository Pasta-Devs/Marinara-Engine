import {
  applyScheduleLinkEdits,
  getOutOfDatePartners,
  getScheduleLinksToPlanAround,
  normalizeAvatarCrop,
  normalizeScheduleLinks,
  resolveScheduleLinks,
  type AvatarCrop,
  type ConversationScheduleLink,
  type ResolvedScheduleLink,
  type ScheduleLinkCard,
  type WeekSchedule,
} from "@marinara-engine/shared";

/** A character as Shared time shows it: name, avatar and the schedule links stored on its card. */
export type ScheduleLinkRosterEntry = {
  id: string;
  name: string;
  avatarPath: string | null;
  avatarCrop: AvatarCrop | null;
  links: ConversationScheduleLink[];
  /** The saved weekly schedule, when the card has one. */
  schedule?: WeekSchedule;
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
      schedule:
        extensions.conversationSchedule && typeof extensions.conversationSchedule === "object"
          ? (extensions.conversationSchedule as WeekSchedule)
          : undefined,
    });
  }
  return roster;
}

/** The roster's cards that store links. */
export function rosterScheduleLinkCards(roster: ReadonlyMap<string, ScheduleLinkRosterEntry>): ScheduleLinkCard[] {
  return [...roster.values()].filter((entry) => entry.links.length > 0).map(({ id, links }) => ({ id, links }));
}

/** Everyone `characterId` is linked with; `edited` (every pair, seen from it) stands in for unsaved edits. */
export function resolveRosterScheduleLinks(
  roster: ReadonlyMap<string, ScheduleLinkRosterEntry>,
  characterId: string,
  edited?: readonly ConversationScheduleLink[],
): ResolvedScheduleLink[] {
  const cards = rosterScheduleLinkCards(roster);
  const withEdits = edited ? applyScheduleLinkEdits(characterId, cards, edited) : cards;
  // A link to a character that no longer exists is not shown.
  return resolveScheduleLinks(characterId, withEdits).filter((link) => roster.has(link.characterId));
}

/**
 * The partners `characterId` plans around (Together and Leads-to-it links) whose schedules changed since
 * `schedule` was planned around them. `schedule` defaults to the roster's saved one; `edited` stands in for
 * unsaved link edits, like resolveRosterScheduleLinks.
 */
export function getOutOfDateLinkPartners(
  roster: ReadonlyMap<string, ScheduleLinkRosterEntry>,
  characterId: string,
  schedule: Pick<WeekSchedule, "linkStamps"> | null | undefined = roster.get(characterId)?.schedule,
  edited?: readonly ConversationScheduleLink[],
): Array<{ id: string; name: string }> {
  if (!schedule?.linkStamps) return [];
  const partners = getScheduleLinksToPlanAround(resolveRosterScheduleLinks(roster, characterId, edited)).map(
    (link) => ({
      id: link.characterId,
      schedule: roster.get(link.characterId)?.schedule,
    }),
  );
  return getOutOfDatePartners(schedule, partners).map((id) => ({ id, name: roster.get(id)?.name ?? id }));
}

/** Names of everyone `characterId` is linked with, for the "Shared time with ..." lines. */
export function getLinkedCharacterNames(roster: ReadonlyMap<string, ScheduleLinkRosterEntry>, characterId: string) {
  return resolveRosterScheduleLinks(roster, characterId).map((link) => roster.get(link.characterId)?.name ?? "");
}
