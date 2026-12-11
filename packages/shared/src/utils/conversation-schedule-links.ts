// ──────────────────────────────────────────────
// Conversation schedule links
// ──────────────────────────────────────────────
// Characters who share time (roommates, a squad, a couple) can link their
// Conversation schedules. A link is stored only on the card where it was made
// (`extensions.conversationScheduleLinks`); the other character sees it through
// `resolveScheduleLinks`. Schedule AI plans one character's week around the
// characters it is linked with, and bulk generation drafts leaders first.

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
