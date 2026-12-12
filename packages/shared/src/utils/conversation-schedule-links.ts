// ──────────────────────────────────────────────
// Conversation schedule links
// ──────────────────────────────────────────────
// Characters who share time (roommates, a squad, a couple) can link their
// Conversation schedules. A link is stored only on the card where it was made
// (`extensions.conversationScheduleLinks`); the other character sees it through
// `resolveScheduleLinks`. Schedule AI plans one character's week around the
// characters it is linked with, and bulk generation drafts leaders first.

import { CONVERSATION_SCHEDULE_DAYS, type ConversationSharedPlan, type WeekSchedule } from "./conversation-presence.js";

export const CONVERSATION_SCHEDULE_LINK_KINDS = ["together", "follows", "leads"] as const;

/**
 * Seen from the card that stores the link:
 * - `together`: both characters plan around each other.
 * - `follows`: this card's character plans around `characterId`, whose schedule never bends to it.
 * - `leads`: `characterId` plans around this card's character.
 */
export type ConversationScheduleLinkKind = (typeof CONVERSATION_SCHEDULE_LINK_KINDS)[number];

/** One link as stored on a card, from that card's character to `characterId`. */
export interface ConversationScheduleLink {
  characterId: string;
  kind: ConversationScheduleLinkKind;
  /** What the two share, in the user's words ("roommates, breakfast at 7"). */
  note?: string;
}

export const MAX_SCHEDULE_LINK_NOTE_LENGTH = 200;

function isLinkKind(value: unknown): value is ConversationScheduleLinkKind {
  return CONVERSATION_SCHEDULE_LINK_KINDS.includes(value as ConversationScheduleLinkKind);
}

/** Valid links only: one per character, never to the owner itself, notes trimmed and capped. */
export function normalizeScheduleLinks(value: unknown, ownerId?: string): ConversationScheduleLink[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const links: ConversationScheduleLink[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const characterId = typeof record.characterId === "string" ? record.characterId.trim() : "";
    if (!characterId || characterId === ownerId || seen.has(characterId)) continue;
    seen.add(characterId);
    const kind = isLinkKind(record.kind) ? record.kind : "together";
    const note = typeof record.note === "string" ? record.note.trim().slice(0, MAX_SCHEDULE_LINK_NOTE_LENGTH) : "";
    links.push(note ? { characterId, kind, note } : { characterId, kind });
  }
  return links;
}

/** A card and the links stored on it. */
export interface ScheduleLinkCard {
  id: string;
  links: readonly ConversationScheduleLink[];
}

/** One linked character, seen from the character the links were resolved for. */
export interface ResolvedScheduleLink {
  characterId: string;
  /** `follows`: plan around them. `leads`: they plan around this character. `together`: both. */
  relation: ConversationScheduleLinkKind;
  /** Notes from either card, without repeats. */
  notes: string[];
  /** Ids of the cards that store this link: the viewpoint's own, the other's, or both. */
  setOn: string[];
  /** Follows links run in a circle through this pair, so it counts as Together. */
  circular: boolean;
}

type FollowEdge = { follower: string; leader: string };

function collectEdges(cards: readonly ScheduleLinkCard[]) {
  const together: Array<{ a: string; b: string; owner: string; note?: string }> = [];
  const follows: Array<FollowEdge & { owner: string; note?: string }> = [];
  for (const card of cards) {
    for (const link of card.links) {
      if (!link.characterId || link.characterId === card.id) continue;
      const note = link.note?.trim() || undefined;
      if (link.kind === "follows") follows.push({ follower: card.id, leader: link.characterId, owner: card.id, note });
      else if (link.kind === "leads")
        follows.push({ follower: link.characterId, leader: card.id, owner: card.id, note });
      else together.push({ a: card.id, b: link.characterId, owner: card.id, note });
    }
  }
  const leadersOf = new Map<string, Set<string>>();
  for (const { follower, leader } of follows) {
    const leaders = leadersOf.get(follower) ?? new Set<string>();
    leaders.add(leader);
    leadersOf.set(follower, leaders);
  }
  /** True when `to` can be reached from `from` by following leaders. */
  const reaches = (from: string, to: string): boolean => {
    const queue = [from];
    const visited = new Set(queue);
    while (queue.length > 0) {
      for (const leader of leadersOf.get(queue.shift()!) ?? []) {
        if (leader === to) return true;
        if (!visited.has(leader)) {
          visited.add(leader);
          queue.push(leader);
        }
      }
    }
    return false;
  };
  // A follower whose leader (directly or through others) follows it back is in a circle.
  const isCircular = ({ follower, leader }: FollowEdge) => reaches(leader, follower);
  return { together, follows, isCircular };
}

/** Every character linked with `characterId`, from links stored on either side. */
export function resolveScheduleLinks(characterId: string, cards: readonly ScheduleLinkCard[]): ResolvedScheduleLink[] {
  const { together, follows, isCircular } = collectEdges(cards);
  const byPartner = new Map<
    string,
    { together: boolean; follows: boolean; leads: boolean; circular: boolean; notes: Set<string>; setOn: Set<string> }
  >();
  const entry = (partnerId: string) => {
    let value = byPartner.get(partnerId);
    if (!value) {
      value = { together: false, follows: false, leads: false, circular: false, notes: new Set(), setOn: new Set() };
      byPartner.set(partnerId, value);
    }
    return value;
  };
  for (const edge of together) {
    const partnerId = edge.a === characterId ? edge.b : edge.b === characterId ? edge.a : null;
    if (!partnerId) continue;
    const value = entry(partnerId);
    value.together = true;
    value.setOn.add(edge.owner);
    if (edge.note) value.notes.add(edge.note);
  }
  for (const edge of follows) {
    const partnerId = edge.follower === characterId ? edge.leader : edge.leader === characterId ? edge.follower : null;
    if (!partnerId) continue;
    const value = entry(partnerId);
    if (isCircular(edge)) value.circular = true;
    else if (edge.follower === characterId) value.follows = true;
    else value.leads = true;
    value.setOn.add(edge.owner);
    if (edge.note) value.notes.add(edge.note);
  }
  return [...byPartner.entries()].map(([partnerId, value]) => ({
    characterId: partnerId,
    relation:
      value.together || value.circular || (value.follows && value.leads)
        ? "together"
        : value.follows
          ? "follows"
          : "leads",
    notes: [...value.notes],
    setOn: [...value.setOn],
    circular: value.circular,
  }));
}

const INVERSE_KIND: Record<ConversationScheduleLinkKind, ConversationScheduleLinkKind> = {
  together: "together",
  follows: "leads",
  leads: "follows",
};

/** The same link stored on the other card: Follows there is Leads here, and the other way round. */
export function invertScheduleLinkKind(kind: ConversationScheduleLinkKind): ConversationScheduleLinkKind {
  return INVERSE_KIND[kind];
}

/**
 * Every link of `characterId`, one per partner and seen from it: the links on its own card, then links stored on
 * partners' cards, turned around. A pair stored on both cards shows the own card's link, the one a save keeps.
 */
export function scheduleLinksSeenFrom(
  characterId: string,
  cards: readonly ScheduleLinkCard[],
): ConversationScheduleLink[] {
  const own = cards.find((card) => card.id === characterId)?.links ?? [];
  const seen = new Set(own.map((link) => link.characterId));
  const links = [...own];
  for (const card of cards) {
    if (card.id === characterId || seen.has(card.id)) continue;
    const stored = card.links.find((link) => link.characterId === characterId);
    if (!stored) continue;
    seen.add(card.id);
    const kind = invertScheduleLinkKind(stored.kind);
    links.push(stored.note ? { characterId: card.id, kind, note: stored.note } : { characterId: card.id, kind });
  }
  return links;
}

const sameLinks = (a: readonly ConversationScheduleLink[], b: readonly ConversationScheduleLink[]) =>
  JSON.stringify(normalizeScheduleLinks(a)) === JSON.stringify(normalizeScheduleLinks(b));

/**
 * The card link lists after `characterId`'s links were edited (`edited`: one per partner, seen from it, as
 * `scheduleLinksSeenFrom` gives them). A link stays on the card that stores it, so editing a link stored on the
 * partner's card rewrites it there, turned around; a new link goes on `characterId`'s card. A pair stored on both
 * cards keeps `characterId`'s link only. Returns only the cards whose list changes.
 */
export function planScheduleLinkWrites(
  characterId: string,
  cards: readonly ScheduleLinkCard[],
  edited: readonly ConversationScheduleLink[],
): Map<string, ConversationScheduleLink[]> {
  const writes = new Map<string, ConversationScheduleLink[]>();
  const editedLinks = normalizeScheduleLinks(edited, characterId);
  const editedById = new Map(editedLinks.map((link) => [link.characterId, link]));
  const own = cards.find((card) => card.id === characterId)?.links ?? [];
  const ownIds = new Set(own.map((link) => link.characterId));
  const storedOnPartner = new Set(
    cards
      .filter((card) => card.id !== characterId && card.links.some((link) => link.characterId === characterId))
      .map((card) => card.id),
  );
  const nextOwn = editedLinks.filter((link) => ownIds.has(link.characterId) || !storedOnPartner.has(link.characterId));
  if (!sameLinks(own, nextOwn)) writes.set(characterId, nextOwn);
  for (const card of cards) {
    if (!storedOnPartner.has(card.id)) continue;
    const edit = editedById.get(card.id);
    const next = card.links.flatMap((link): ConversationScheduleLink[] => {
      if (link.characterId !== characterId) return [link];
      // Removed in the editor, or the pair is also stored on characterId's card, which wins.
      if (!edit || ownIds.has(card.id)) return [];
      const kind = invertScheduleLinkKind(edit.kind);
      return [edit.note ? { characterId, kind, note: edit.note } : { characterId, kind }];
    });
    if (!sameLinks(card.links, next)) writes.set(card.id, next);
  }
  return writes;
}

/** `cards` as they will be once `planScheduleLinkWrites` is saved, so a draft can use links not saved yet. */
export function applyScheduleLinkEdits(
  characterId: string,
  cards: readonly ScheduleLinkCard[],
  edited: readonly ConversationScheduleLink[],
): ScheduleLinkCard[] {
  const writes = planScheduleLinkWrites(characterId, cards, edited);
  const next = cards.map((card) => (writes.has(card.id) ? { id: card.id, links: writes.get(card.id)! } : card));
  if (writes.has(characterId) && !cards.some((card) => card.id === characterId)) {
    next.push({ id: characterId, links: writes.get(characterId)! });
  }
  return next;
}

/** The linked characters a schedule should be planned around: Together partners and leaders. */
export function getScheduleLinksToPlanAround(links: readonly ResolvedScheduleLink[]): ResolvedScheduleLink[] {
  return links.filter((link) => link.relation !== "leads");
}

/**
 * The order to draft `characterIds` in, so each leader is drafted before its followers. Together
 * links and links in a circle add no order; otherwise the given order is kept.
 */
export function orderScheduleGeneration(characterIds: readonly string[], cards: readonly ScheduleLinkCard[]): string[] {
  const ids = [...new Set(characterIds)];
  const inRun = new Set(ids);
  const { follows, isCircular } = collectEdges(cards);
  const leadersInRun = new Map<string, Set<string>>();
  for (const edge of follows) {
    if (!inRun.has(edge.follower) || !inRun.has(edge.leader) || isCircular(edge)) continue;
    const leaders = leadersInRun.get(edge.follower) ?? new Set<string>();
    leaders.add(edge.leader);
    leadersInRun.set(edge.follower, leaders);
  }
  const done = new Set<string>();
  const order: string[] = [];
  while (order.length < ids.length) {
    const next = ids.find((id) => !done.has(id) && [...(leadersInRun.get(id) ?? [])].every((l) => done.has(l)));
    // Circles were dropped above, so a next id always exists; keep the rest in order just in case.
    if (!next) return [...order, ...ids.filter((id) => !done.has(id))];
    done.add(next);
    order.push(next);
  }
  return order;
}

// ── Group plans and out-of-date stamps ──

/**
 * Linked groups within one run: characters connected by Together or Follows links where both ends are
 * in `characterIds` (links through characters outside the run don't join groups). Only groups of two
 * or more; members keep the run's order.
 */
export function findScheduleLinkGroups(
  characterIds: readonly string[],
  cards: readonly ScheduleLinkCard[],
): string[][] {
  const ids = [...new Set(characterIds)];
  const inRun = new Set(ids);
  const neighbours = new Map<string, Set<string>>(ids.map((id) => [id, new Set<string>()]));
  const join = (a: string, b: string) => {
    if (a === b || !inRun.has(a) || !inRun.has(b)) return;
    neighbours.get(a)!.add(b);
    neighbours.get(b)!.add(a);
  };
  const { together, follows } = collectEdges(cards);
  for (const edge of together) join(edge.a, edge.b);
  for (const edge of follows) join(edge.follower, edge.leader);
  const seen = new Set<string>();
  const groups: string[][] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    const members = new Set([id]);
    const queue = [id];
    seen.add(id);
    while (queue.length > 0) {
      for (const next of neighbours.get(queue.shift()!) ?? []) {
        if (seen.has(next)) continue;
        seen.add(next);
        members.add(next);
        queue.push(next);
      }
    }
    if (members.size > 1) groups.push(ids.filter((member) => members.has(member)));
  }
  return groups;
}

const SCHEDULE_TIME_RANGE = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/;
export const MAX_SHARED_PLANS = 24;
const MAX_SHARED_PLAN_ACTIVITY_LENGTH = 200;

/** "H:MM-H:MM" as zero-padded "HH:MM-HH:MM" (overnight ranges stay), or "" when an endpoint is not a real time. */
function normalizeSharedPlanTime(value: unknown): string {
  if (typeof value !== "string") return "";
  const match = SCHEDULE_TIME_RANGE.exec(value.trim());
  if (!match) return "";
  const [, startHour, startMinute, endHour, endMinute] = match;
  const valid = [
    [startHour, 23],
    [startMinute, 59],
    [endHour, 23],
    [endMinute, 59],
  ].every(([part, max]) => Number(part) <= (max as number));
  if (!valid) return "";
  return `${startHour!.padStart(2, "0")}:${startMinute}-${endHour!.padStart(2, "0")}:${endMinute}`;
}

/**
 * Valid shared plans only: known day names in week order, an "HH:MM-HH:MM" time, an activity, and at
 * least two distinct members. With `allowedMemberIds`, members outside it are dropped first.
 */
export function normalizeSharedPlans(value: unknown, allowedMemberIds?: ReadonlySet<string>): ConversationSharedPlan[] {
  if (!Array.isArray(value)) return [];
  const plans: ConversationSharedPlan[] = [];
  for (const entry of value) {
    if (plans.length >= MAX_SHARED_PLANS) break;
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const rawDays = Array.isArray(record.days) ? record.days : [];
    const days = CONVERSATION_SCHEDULE_DAYS.filter((day) =>
      rawDays.some((raw) => typeof raw === "string" && raw.trim().toLowerCase() === day.toLowerCase()),
    );
    const time = normalizeSharedPlanTime(record.time);
    const activity =
      typeof record.activity === "string" ? record.activity.trim().slice(0, MAX_SHARED_PLAN_ACTIVITY_LENGTH) : "";
    const rawMembers = Array.isArray(record.memberIds) ? record.memberIds : [];
    const memberIds = [
      ...new Set(
        rawMembers
          .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
          .map((id) => id.trim())
          .filter((id) => !allowedMemberIds || allowedMemberIds.has(id)),
      ),
    ];
    if (days.length === 0 || !time || !activity || memberIds.length < 2) continue;
    plans.push({ days, time, activity, memberIds });
  }
  return plans;
}

/** Valid stamps only: non-empty character ids mapped to non-empty hashes. */
export function normalizeLinkStamps(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const stamps: Record<string, string> = {};
  for (const [id, hash] of Object.entries(value as Record<string, unknown>)) {
    if (id.trim() && typeof hash === "string" && hash.trim()) stamps[id.trim()] = hash.trim();
  }
  return stamps;
}

/** FNV-1a, 32 bit: short and the same in the browser and on the server. */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/**
 * A short hash of a schedule's days only (time, activity and status of every block, in week order),
 * so changes to the summary, timing settings or stamps don't make partners out of date. A schedule
 * with no blocks hashes to "".
 */
export function hashScheduleDays(schedule: Pick<WeekSchedule, "days"> | null | undefined): string {
  const days = CONVERSATION_SCHEDULE_DAYS.map((day) =>
    (schedule?.days?.[day] ?? []).map((block) => [
      String(block.time ?? "")
        .trim()
        .replace(/\s*-\s*/, "-"),
      String(block.activity ?? "").trim(),
      block.status ?? "online",
    ]),
  );
  if (days.every((blocks) => blocks.length === 0)) return "";
  return fnv1a(JSON.stringify(days));
}

/**
 * The linked characters whose schedule changed since `schedule` was planned around them: a stamp
 * exists, the partner has a schedule now, and its hash differs. Partners without a stamp (linked after
 * drafting) or without blocks are never out of date.
 */
export function getOutOfDatePartners(
  schedule: Pick<WeekSchedule, "linkStamps"> | null | undefined,
  partners: ReadonlyArray<{ id: string; schedule: Pick<WeekSchedule, "days"> | null | undefined }>,
): string[] {
  const stamps = normalizeLinkStamps(schedule?.linkStamps);
  return partners
    .filter(({ id, schedule: partnerSchedule }) => {
      const stamp = stamps[id];
      if (!stamp) return false;
      const now = hashScheduleDays(partnerSchedule);
      return now !== "" && now !== stamp;
    })
    .map(({ id }) => id);
}

/**
 * A schedule without its run state (`sharedPlans`, `linkStamps`): those name this install's
 * character ids, so exports, imports and duplicates leave them out.
 */
export function withoutScheduleRunState<T extends Partial<WeekSchedule>>(
  schedule: T,
): Omit<T, "sharedPlans" | "linkStamps"> {
  const { sharedPlans: _sharedPlans, linkStamps: _linkStamps, ...rest } = schedule;
  return rest;
}
