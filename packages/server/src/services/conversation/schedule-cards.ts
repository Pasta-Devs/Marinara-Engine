// Schedules as character cards keep them, and the links between cards: the partners a schedule is planned around,
// the shared plans of a linked group, and re-stamping a run's schedules against each other.
import {
  findScheduleLinkGroups,
  getScheduleLinksToPlanAround,
  hashScheduleDays,
  normalizeLinkStamps,
  normalizeScheduleLinks,
  resolveScheduleLinks,
  type CharacterData,
  type ConversationSharedPlan,
  type ScheduleLinkCard,
} from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import { withCharacterUpdateQueue, type createCharactersStorage } from "../storage/characters.storage.js";
import type {
  CharacterSchedules,
  LinkedSchedulePartner,
  ScheduleGroupMember,
  ScheduleGroupOutsider,
  SharedPlanForPrompt,
  WeekSchedule,
} from "./schedule.service.js";

type CharactersStorage = ReturnType<typeof createCharactersStorage>;

export function hasSchedules(value: unknown): value is CharacterSchedules {
  return !!value && typeof value === "object" && Object.keys(value as Record<string, unknown>).length > 0;
}

/** The character card owns the schedule; chats only cache a resolved copy. */
export function readCharacterSchedule(charData: CharacterData): WeekSchedule | undefined {
  const schedule = charData.extensions?.conversationSchedule;
  return schedule && typeof schedule === "object" ? (schedule as WeekSchedule) : undefined;
}

/**
 * Cards that store schedule links: the main library plus `ids` from either library. A link is stored on one card
 * only, so the other side has to look at every card; rows without the key skip the JSON parse.
 */
export async function loadScheduleLinkCards(
  chars: CharactersStorage,
  ids: readonly string[],
): Promise<ScheduleLinkCard[]> {
  const cards: ScheduleLinkCard[] = [];
  // A link owner can sit in either library (a cast member moved to personas keeps its links).
  const rows = [...(await chars.listIncluding(ids)), ...(await chars.list({ library: "persona" }))];
  const seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    if (typeof row.data !== "string" || !row.data.includes("conversationScheduleLinks")) continue;
    try {
      const data = JSON.parse(row.data) as CharacterData;
      const links = normalizeScheduleLinks(data.extensions?.conversationScheduleLinks, row.id);
      if (links.length > 0) cards.push({ id: row.id, links });
    } catch {
      // A card that does not parse has no links to offer.
    }
  }
  return cards;
}

/** What a linked character's days look like when it has no routine summary: the card summary, else the description. */
function describeCharacterForPlan(data: CharacterData): string {
  const text = data.summary?.trim() || data.description?.trim() || "";
  return text.length > 400 ? `${text.slice(0, 400).trimEnd()}…` : text;
}

/** For each partner with blocks, the hash of the days this schedule was planned around. */
export function stampPartners(partners: readonly LinkedSchedulePartner[]): Record<string, string> {
  const stamps: Record<string, string> = {};
  for (const partner of partners) {
    const hash = partner.id ? hashScheduleDays(partner.schedule) : "";
    if (partner.id && hash) stamps[partner.id] = hash;
  }
  return stamps;
}

/** The shared plans `characterId` takes part in, with every member named, for the prompts. */
export function sharedPlansForPrompt(
  characterId: string,
  plans: readonly ConversationSharedPlan[] | undefined,
  nameOf: (id: string) => string | undefined,
): SharedPlanForPrompt[] {
  return (plans ?? [])
    .filter((plan) => plan.memberIds.includes(characterId))
    .map((plan) => ({
      days: plan.days,
      time: plan.time,
      activity: plan.activity,
      memberNames: plan.memberIds.map((id) => nameOf(id)).filter((name): name is string => !!name),
    }));
}

/** The linked characters a schedule is planned around; `scheduleFor` wins over the schedule on their card. */
export async function loadLinkedSchedulePartners(
  chars: CharactersStorage,
  characterId: string,
  cards: readonly ScheduleLinkCard[],
  scheduleFor: (id: string) => WeekSchedule | undefined = () => undefined,
): Promise<LinkedSchedulePartner[]> {
  const partners: LinkedSchedulePartner[] = [];
  for (const link of getScheduleLinksToPlanAround(resolveScheduleLinks(characterId, cards))) {
    const row = await chars.getById(link.characterId);
    if (!row) continue;
    const data = JSON.parse(row.data as string) as CharacterData;
    // A stored schedule without a days map counts as none, so it can't break the follower's draft.
    const usable = (value: WeekSchedule | undefined) =>
      value && value.days && typeof value.days === "object" ? value : undefined;
    const schedule = usable(scheduleFor(link.characterId)) ?? usable(readCharacterSchedule(data));
    partners.push({
      id: link.characterId,
      name: data.name,
      relation: link.relation === "follows" ? "follows" : "together",
      notes: link.notes,
      routineSummary: schedule?.routineSummary,
      about: describeCharacterForPlan(data),
      schedule,
    });
  }
  return partners;
}

/**
 * Settle the shared plans of every linked group within `runIds`. A group whose plan request fails, or whose
 * reply doesn't parse, gets none: its members are then drafted one by one as before.
 */
export async function planScheduleGroups(
  chars: CharactersStorage,
  runIds: readonly string[],
  cards: readonly ScheduleLinkCard[],
  plan: (members: ScheduleGroupMember[], outsiders: ScheduleGroupOutsider[]) => Promise<ConversationSharedPlan[]>,
  signal: AbortSignal,
): Promise<{ plans: ConversationSharedPlan[]; plannedIds: string[] }> {
  const all: ConversationSharedPlan[] = [];
  // Members of the groups whose plan request succeeded; a failed group keeps its saved plans.
  const plannedIds: string[] = [];
  for (const group of findScheduleLinkGroups(runIds, cards)) {
    if (signal.aborted) return { plans: all, plannedIds };
    try {
      const inGroup = new Set(group);
      const dataById = new Map<string, CharacterData>();
      const load = async (id: string) => {
        if (!dataById.has(id)) {
          const row = await chars.getById(id);
          if (row) dataById.set(id, JSON.parse(row.data as string) as CharacterData);
        }
        return dataById.get(id);
      };
      const members: ScheduleGroupMember[] = [];
      const outsiderIds = new Set<string>();
      for (const id of group) {
        const data = await load(id);
        if (!data) continue;
        const links: ScheduleGroupMember["links"] = [];
        for (const link of resolveScheduleLinks(id, cards)) {
          if (!inGroup.has(link.characterId)) {
            if (link.relation !== "leads") outsiderIds.add(link.characterId);
            continue;
          }
          const partner = await load(link.characterId);
          if (partner)
            links.push({ id: link.characterId, name: partner.name, relation: link.relation, notes: link.notes });
        }
        const schedule = readCharacterSchedule(data);
        members.push({
          id,
          name: data.name,
          summary: schedule?.routineSummary?.trim() || describeCharacterForPlan(data),
          links,
        });
      }
      const outsiders: ScheduleGroupOutsider[] = [];
      // A handful at most: they are context, and every one adds a week to the prompt.
      for (const id of [...outsiderIds].slice(0, 6)) {
        const data = await load(id);
        if (data) outsiders.push({ name: data.name, schedule: readCharacterSchedule(data) });
      }
      if (members.length < 2) continue;
      all.push(...(await plan(members, outsiders)));
      plannedIds.push(...members.map((member) => member.id));
    } catch (error) {
      if (signal.aborted) return { plans: all, plannedIds };
      logger.warn(
        error instanceof Error ? error : undefined,
        "[schedule] Group plan failed for %s; drafting them one by one",
        group.join(", "),
      );
    }
  }
  return { plans: all, plannedIds };
}

/**
 * Stamp every schedule of a run against the run's final schedules of the partners it plans around, and save the
 * ones that changed. Returns the saved schedules. A failed save keeps the old stamp: that member shows Out of date.
 */
export async function restampRunSchedules(
  chars: CharactersStorage,
  run: Map<string, WeekSchedule>,
  cards: readonly ScheduleLinkCard[],
  signal: AbortSignal,
): Promise<Map<string, WeekSchedule>> {
  const saved = new Map<string, WeekSchedule>();
  for (const [charId, schedule] of run) {
    if (signal.aborted) break;
    const stamps = normalizeLinkStamps(schedule.linkStamps);
    // Only this run's changes: the rest is read again inside the queue, where newer stamps may already stand.
    const changedStamps: Record<string, string> = {};
    let changed = false;
    for (const { characterId: partnerId } of getScheduleLinksToPlanAround(resolveScheduleLinks(charId, cards))) {
      const partner = run.get(partnerId);
      const hash = partner ? hashScheduleDays(partner) : "";
      if (hash && hash !== stamps[partnerId]) {
        stamps[partnerId] = hash;
        changedStamps[partnerId] = hash;
        changed = true;
      }
    }
    if (!changed) continue;
    try {
      // Re-read inside the queue: a schedule saved since this run read it is newer, and is left alone.
      const restamped = await withCharacterUpdateQueue(charId, async () => {
        signal.throwIfAborted();
        const row = await chars.getById(charId);
        const current = row ? readCharacterSchedule(JSON.parse(row.data as string) as CharacterData) : undefined;
        if (
          !current ||
          current.weekStart !== schedule.weekStart ||
          hashScheduleDays(current) !== hashScheduleDays(schedule)
        ) {
          return null;
        }
        const next: WeekSchedule = {
          ...current,
          linkStamps: { ...normalizeLinkStamps(current.linkStamps), ...changedStamps },
        };
        await chars.update(
          charId,
          { extensions: { conversationSchedule: next } } as Partial<CharacterData>,
          undefined,
          {
            skipVersionSnapshot: true,
          },
        );
        return next;
      });
      if (!restamped) continue;
      saved.set(charId, restamped);
    } catch (error) {
      if (signal.aborted) break;
      logger.warn(error instanceof Error ? error : undefined, "[schedule] Re-stamping %s failed", charId);
    }
  }
  return saved;
}
