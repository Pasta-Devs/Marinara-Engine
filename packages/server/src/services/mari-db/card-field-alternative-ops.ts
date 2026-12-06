/**
 * Professor Mari reads and edits a card's Card Field Alternatives (`data.extensions.cardFieldAlternatives`) one at a
 * time through `character.alternatives.get|update`, the way `character.wardrobe.update` edits outfits.
 * The app reads the list all or nothing: one malformed alternative hides every one, so every write is checked whole.
 */
import {
  CARD_FIELD_KEYS,
  cardFieldAlternativeSchema,
  cardFieldAlternativesSchema,
  type CardFieldAlternative,
} from "@marinara-engine/shared";
import { newId } from "../../utils/id-generator.js";

type Row = Record<string, unknown>;
type Chat = { id: string; name: string };

const isRecord = (value: unknown): value is Row => typeof value === "object" && value !== null && !Array.isArray(value);

const ALTERNATIVE_KEYS = Object.keys(cardFieldAlternativeSchema.shape);
const OP_KEYS = ["add", "update", "remove"];
// Optional keys an update can clear with null.
const CLEARABLE_KEYS = ["label", "imageAppearance", "imageNegativeTags", "imageAppearanceEnabled"];

function storedValue(data: Row): unknown {
  const value = isRecord(data.extensions) ? data.extensions.cardFieldAlternatives : undefined;
  if (typeof value !== "string") return value ?? [];
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function firstIssue(error: { issues: { path: PropertyKey[]; message: string }[] }): string {
  const issue = error.issues[0];
  return `${issue?.path.map(String).join(".") || "list"}: ${issue?.message ?? "invalid"}`;
}

/**
 * Checks a whole list the way the app reads it. Throws when the app would read none of it, since the write would
 * otherwise report success while every alternative on the card disappears.
 */
export function parseCardFieldAlternatives(value: unknown, what: string): CardFieldAlternative[] {
  const parsed = cardFieldAlternativesSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  throw new Error(
    `${what} not saved: the app would show no alternatives at all, because the list is invalid (${firstIssue(parsed.error)}). Each alternative needs an id, a field (${CARD_FIELD_KEYS.join(", ")}), a value and a chatIds list, and a field can have only one alternative per chat. To change single alternatives, use character.alternatives.update.`,
  );
}

const display = (alternative: CardFieldAlternative) =>
  `${alternative.label ? `"${alternative.label}"` : `${alternative.field} alternative`} (${alternative.id})`;

/** Notice for alternatives a replacing list leaves out; the list replaces the stored one. */
export function removedAlternativesNotice(sent: CardFieldAlternative[], data: Row): string | null {
  const parsed = cardFieldAlternativesSchema.safeParse(storedValue(data));
  if (!parsed.success) return null;
  const kept = new Set(sent.map((alternative) => alternative.id));
  const removed = parsed.data.filter((alternative) => !kept.has(alternative.id));
  if (removed.length === 0) return null;
  return `The cardFieldAlternatives list replaces the stored one, so this removes ${removed.map(display).join(", ")}. To keep one, send the whole list including it, or change single alternatives with character.alternatives.update.`;
}

/**
 * A new card starts with no chat picks, as the app's own create, duplicate and import do: picks copied from another
 * card would switch its alternatives on in that card's chats. Returns a notice when picks were dropped.
 */
export function dropChatPicks(extensions: Row): string | null {
  const list = extensions.cardFieldAlternatives;
  if (
    !Array.isArray(list) ||
    !list.some((item) => isRecord(item) && Array.isArray(item.chatIds) && item.chatIds.length)
  )
    return null;
  extensions.cardFieldAlternatives = list.map((item) => (isRecord(item) ? { ...item, chatIds: [] } : item));
  return "A new card's alternatives start with no chats, so their chatIds were cleared. Assign chats with character.alternatives.update once the card is in them.";
}

/** Where a broken stored list gets repaired: the whole-list write of the card's own kind. */
const repairRoute = (persona: boolean) =>
  `send the corrected whole list in ${persona ? "persona.update" : "character.update"} patch.extensions.cardFieldAlternatives (character.alternatives.get shows the stored list under "stored")`;

/** `character.alternatives.get` output: the alternatives as the app reads them, and the chats they can be used in. */
export function describeCardFieldAlternatives(data: Row, chats: Chat[], options: { persona: boolean }) {
  const stored = storedValue(data);
  const parsed = cardFieldAlternativesSchema.safeParse(stored);
  return {
    alternatives: parsed.success ? parsed.data : [],
    count: parsed.success ? parsed.data.length : 0,
    fields: CARD_FIELD_KEYS,
    chats,
    ...(parsed.success
      ? {}
      : {
          problem: `The stored list is invalid (${firstIssue(parsed.error)}), so the app shows no alternatives. To fix it, ${repairRoute(options.persona)}.`,
          stored,
        }),
  };
}

function assertKeys(value: unknown, what: string): asserts value is Row {
  if (!isRecord(value)) throw new Error(`Alternatives not saved: ${what} must be an object.`);
  const unknown = Object.keys(value).filter((key) => !ALTERNATIVE_KEYS.includes(key));
  if (unknown.length > 0) {
    throw new Error(
      `Alternatives not saved: unknown key(s) ${unknown.join(", ")} in ${what}. Keys: ${ALTERNATIVE_KEYS.join(", ")}.`,
    );
  }
}

/**
 * `character.alternatives.update`: applies `alternativeOps` ({ add, update, remove }) to the stored list.
 * Alternatives it doesn't name stay exactly as stored. A sent `chatIds` replaces that alternative's chats; a chat
 * taken from another alternative of the same field leaves it, as ticking it in the editor does. Throws with a
 * message she can fix and retry; nothing is saved then.
 */
export function buildCardFieldAlternativesUpdate(
  data: Row,
  alternativeOps: unknown,
  chats: Chat[],
  options: { persona: boolean },
): {
  alternatives: unknown[];
  counts: { added: number; updated: number; removed: number };
  notices: string[];
} {
  if (!isRecord(alternativeOps)) {
    throw new Error(
      'character.alternatives.update needs alternativeOps: {"add":[alternatives],"update":[partial alternatives with id or label],"remove":[ids or labels]}.',
    );
  }
  const unknownOps = Object.keys(alternativeOps).filter((key) => !OP_KEYS.includes(key));
  if (unknownOps.length > 0)
    throw new Error(`alternativeOps accepts add, update and remove (got ${unknownOps.join(", ")}).`);
  for (const key of OP_KEYS) {
    if (alternativeOps[key] !== undefined && !Array.isArray(alternativeOps[key]))
      throw new Error(`alternativeOps.${key} must be an array.`);
  }
  const adds = (alternativeOps.add ?? []) as unknown[];
  const updates = (alternativeOps.update ?? []) as unknown[];
  const removes = (alternativeOps.remove ?? []) as unknown[];
  if (adds.length + updates.length + removes.length === 0) {
    throw new Error("alternativeOps has nothing to do: send at least one add, update or remove.");
  }

  const stored = storedValue(data);
  const parsedStored = cardFieldAlternativesSchema.safeParse(stored);
  // An edit on top of a list the app can't read would drop the alternatives it hides; repair the list first.
  if (!parsedStored.success) {
    throw new Error(
      `Alternatives not saved: the card's stored list is already invalid (${firstIssue(parsedStored.error)}), so the app shows none of them. Repair it first: ${repairRoute(options.persona)}.`,
    );
  }
  const list = [...parsedStored.data];
  // Keys this version doesn't know (a newer Engine's) survive the edit; untouched alternatives stay as stored. Keyed by
  // the id the schema reads (trimmed), so a stored " alt-a " still matches.
  const storedById = new Map(
    (Array.isArray(stored) ? stored : [])
      .filter(isRecord)
      .map((raw) => [typeof raw.id === "string" ? raw.id.trim() : "", raw] as const),
  );
  const touched = new Set<string>();
  const added = new Set<string>();
  const counts = { added: 0, updated: 0, removed: 0 };
  const notices: string[] = [];
  const eligible = new Set(chats.map((chat) => chat.id));
  const chatName = (id: string) => chats.find((chat) => chat.id === id)?.name ?? id;

  const find = (selector: unknown): number => {
    if (typeof selector !== "string" || !selector.trim()) {
      throw new Error("An alternative selector must be a nonempty id or label.");
    }
    const wanted = selector.trim();
    const byId = list.filter((alternative) => alternative.id === wanted);
    const matches = byId.length
      ? byId
      : list.filter((alternative) => alternative.label?.toLocaleLowerCase() === wanted.toLocaleLowerCase());
    if (matches.length !== 1) {
      throw new Error(
        `Alternatives not saved: ${matches.length ? "more than one" : "no"} alternative matches "${wanted}". Alternatives: ${
          list.map(display).join(", ") || "none"
        }.${matches.length ? " Use the id." : ""}`,
      );
    }
    return list.indexOf(matches[0]!);
  };

  // The sent chats become this alternative's; the same field's other alternatives give them up.
  const claimChats = (index: number, sent: unknown) => {
    if (sent === undefined) return;
    const alternative = list[index]!;
    if (!Array.isArray(sent) || sent.some((id) => typeof id !== "string")) {
      throw new Error(`Alternatives not saved: chatIds of ${display(alternative)} must be a list of chat ids.`);
    }
    const chatIds = [...new Set(sent.map((id: string) => id.trim()))];
    // Only new picks are checked: a chat it already had stays valid after the chat is deleted or the card leaves it,
    // since nothing removes those ids and the read returns them.
    const outside = chatIds.filter((id) => !eligible.has(id) && !alternative.chatIds.includes(id));
    if (outside.length > 0) {
      throw new Error(
        `Alternatives not saved: this card isn't in chat(s) ${outside.join(", ")}. It can be used in: ${
          chats.map((chat) => `"${chat.name}" (${chat.id})`).join(", ") || "no chats yet"
        }.`,
      );
    }
    list[index] = { ...alternative, chatIds };
    list.forEach((other, otherIndex) => {
      if (otherIndex === index || other.field !== alternative.field) return;
      const taken = other.chatIds.filter((id) => chatIds.includes(id));
      if (taken.length === 0) return;
      list[otherIndex] = { ...other, chatIds: other.chatIds.filter((id) => !chatIds.includes(id)) };
      touched.add(other.id);
      notices.push(
        `${display(other)} is no longer used in ${taken.map((id) => `"${chatName(id)}"`).join(", ")}; ${display(alternative)} is.`,
      );
    });
  };

  const parse = (candidate: Row, what: string): CardFieldAlternative => {
    const parsed = cardFieldAlternativeSchema.safeParse(candidate);
    if (!parsed.success) throw new Error(`Alternatives not saved: ${what} is invalid (${firstIssue(parsed.error)}).`);
    return parsed.data;
  };

  for (const update of updates) {
    assertKeys(update, "an update");
    if (update.id === undefined && update.label === undefined) {
      throw new Error("Alternatives not saved: each update names its alternative with id (or label).");
    }
    const index = find(update.id ?? update.label);
    const current = list[index]!;
    if (update.field !== undefined && update.field !== current.field) {
      throw new Error(
        `Alternatives not saved: ${display(current)} belongs to ${current.field}, and an alternative can't move to another field. Add a new one instead.`,
      );
    }
    const fields: Row = { ...update };
    delete fields.id;
    delete fields.chatIds;
    // Without an id, the label was the selector.
    if (update.id === undefined) delete fields.label;
    const merged: Row = { ...current, ...fields };
    for (const key of CLEARABLE_KEYS) if (fields[key] === null) delete merged[key];
    list[index] = parse(merged, `the update to ${display(current)}`);
    touched.add(current.id);
    claimChats(index, update.chatIds);
    counts.updated++;
  }

  for (const selector of removes) {
    list.splice(find(selector), 1);
    counts.removed++;
  }

  for (const add of adds) {
    assertKeys(add, "an added alternative");
    const id = typeof add.id === "string" && add.id.trim() ? add.id.trim() : newId();
    if (list.some((alternative) => alternative.id === id)) {
      throw new Error(`Alternatives not saved: an alternative with id "${id}" already exists. Change it with update.`);
    }
    list.push(parse({ ...add, id, chatIds: [] }, "an added alternative"));
    touched.add(id);
    added.add(id);
    claimChats(list.length - 1, add.chatIds);
    counts.added++;
  }

  parseCardFieldAlternatives(list, "Alternatives");
  const alternatives = list.map((alternative) => {
    // An add that reuses a removed alternative's id is new: it takes nothing from the stored one.
    const raw = added.has(alternative.id) ? undefined : storedById.get(alternative.id);
    if (!raw) return alternative;
    if (!touched.has(alternative.id)) return raw;
    const unknownKeys = Object.entries(raw).filter(([key]) => !ALTERNATIVE_KEYS.includes(key));
    return { ...Object.fromEntries(unknownKeys), ...alternative };
  });
  return { alternatives, counts, notices };
}
