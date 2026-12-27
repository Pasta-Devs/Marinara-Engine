import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import type { Persona } from "@marinara-engine/shared";

// #10015 D4d-2a: one cache for both libraries. A persona write refreshes the card read (what the card editors read),
// and a card write of a persona refreshes the persona caches (what ~20 readers and Agents packages read).
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
});
const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const clientRequire = createRequire(join(repoRoot, "packages/client/package.json"));
const { QueryClient } = clientRequire("@tanstack/react-query");
const { characterKeys, reconcileUpdatedCard } = await import("../../../packages/client/src/hooks/use-characters.js");
const { cardDetailKey, personaCacheKeys, syncCachedPersona } =
  await import("../../../packages/client/src/lib/persona-cache.js");

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const invalidated = (qc: InstanceType<typeof QueryClient>, key: readonly unknown[]) =>
  qc.getQueryState(key)?.isInvalidated === true;

function card(id: string, library: "character" | "persona", name: string) {
  return {
    id,
    library,
    data: JSON.stringify({ name, description: `${name} described`, extensions: {} }),
    avatarPath: null,
    comment: "",
    createdAt: "2026-12-05T00:00:00.000Z",
    updatedAt: "2026-12-05T00:00:00.000Z",
  };
}

// One key: the hooks' card read is the key persona writes refresh.
assert.deepEqual(characterKeys.detail("a"), cardDetailKey("a"));

// A persona write (avatar, tracker, gallery → avatar, the persona PATCH) marks the open card read stale.
{
  const qc = newClient();
  qc.setQueryData(cardDetailKey("p1"), card("p1", "persona", "Old"));
  qc.setQueryData(cardDetailKey("other"), card("other", "persona", "Other"));
  await syncCachedPersona(qc, { id: "p1", name: "New" } as Persona);
  assert.equal(invalidated(qc, cardDetailKey("p1")), true, "the card read of the written persona refetches");
  assert.equal(invalidated(qc, cardDetailKey("other")), false, "other cards stay");
  qc.clear();
}

// A persona write refreshes the persona card rows that Shared time reads link owners and names from.
{
  const qc = newClient();
  qc.setQueryData(personaCacheKeys.cardRows, [card("p1", "persona", "Old")]);
  await syncCachedPersona(qc, { id: "p1", name: "New" } as Persona);
  assert.equal(invalidated(qc, personaCacheKeys.cardRows), true, "the persona card rows refetch");
  qc.clear();
}

// A card write of a persona reaches the persona list, detail and the chat's read, as the persona route's answer did.
{
  const qc = newClient();
  const stale = { id: "p1", name: "Old" } as Persona;
  const otherPersona = { id: "p2", name: "Other" } as Persona;
  const characterRow = card("c1", "character", "Cara");
  qc.setQueryData(personaCacheKeys.list, [stale, otherPersona]);
  qc.setQueryData(personaCacheKeys.detail("p1"), stale);
  qc.setQueryData(personaCacheKeys.inChat("p1"), stale);
  qc.setQueryData([...characterKeys.personaPages(), "", ""], { pages: [], pageParams: [] });
  qc.setQueryData(characterKeys.personaVersions("p1"), []);
  qc.setQueryData(characterKeys.list(), [characterRow]);

  await reconcileUpdatedCard(qc, card("p1", "persona", "Pia"), "p1");

  const listed = qc.getQueryData(personaCacheKeys.list) as Persona[];
  assert.deepEqual(
    listed.map((row) => [row.id, row.name]),
    [
      ["p1", "Pia"],
      ["p2", "Other"],
    ],
  );
  assert.equal((qc.getQueryData(personaCacheKeys.detail("p1")) as Persona).name, "Pia");
  assert.equal((qc.getQueryData(personaCacheKeys.detail("p1")) as Persona).description, "Pia described");
  assert.equal((qc.getQueryData(personaCacheKeys.inChat("p1")) as Persona).name, "Pia", "the chat's read follows");
  assert.equal(invalidated(qc, [...characterKeys.personaPages(), "", ""]), true, "persona pages refetch");
  assert.equal(invalidated(qc, characterKeys.personaVersions("p1")), true, "persona versions refetch");
  assert.deepEqual(qc.getQueryData(characterKeys.list()), [characterRow], "the character list is not touched");
  assert.equal(invalidated(qc, characterKeys.list()), false);
  assert.equal(
    (qc.getQueryData(characterKeys.detail("p1")) as { id: string }).id,
    "p1",
    "the card read holds the answer",
  );
  qc.clear();
}

// A character write keeps today's behaviour: the character list adopts it, persona caches stay.
{
  const qc = newClient();
  const persona = { id: "p1", name: "Pia" } as Persona;
  qc.setQueryData(personaCacheKeys.list, [persona]);
  qc.setQueryData(characterKeys.list(), [card("c1", "character", "Old")]);
  await reconcileUpdatedCard(qc, card("c1", "character", "Cara"), "c1");
  const [row] = qc.getQueryData(characterKeys.list()) as Array<{ data: string }>;
  assert.equal(JSON.parse(row!.data).name, "Cara");
  assert.equal(invalidated(qc, characterKeys.list()), true);
  assert.deepEqual(qc.getQueryData(personaCacheKeys.list), [persona]);
  assert.equal(invalidated(qc, personaCacheKeys.list), false);
  qc.clear();
}

// Reopening the editor before the next list read must show the saved week, including a cleared link.
for (const library of ["character", "persona"] as const) {
  const qc = newClient();
  const key = library === "persona" ? personaCacheKeys.cardRows : characterKeys.schedules();
  const old = [{ id: "c1", name: "Old", extensions: { conversationScheduleLinks: [{ characterId: "c2" }] } }];
  qc.setQueryData(key, old);
  let finishRead!: () => void;
  const stale = qc
    .fetchQuery({
      queryKey: key,
      queryFn: () =>
        new Promise<typeof old>((resolve) => {
          finishRead = () => resolve(old);
        }),
    })
    .catch(() => undefined);
  const schedule = { weekStart: "2026-12-28" };
  const saved = card("c1", library, "Cara");
  saved.data = JSON.stringify({
    name: "Cara",
    description: "Private card text",
    extensions: { conversationSchedule: schedule, conversationScheduleAutoRenew: true, wardrobe: ["a coat"] },
  });
  await reconcileUpdatedCard(qc, saved, saved.id);
  finishRead();
  await stale;
  const [row] = qc.getQueryData(key) as typeof old;
  assert.equal(row!.name, "Cara");
  assert.deepEqual(JSON.parse(JSON.stringify(row!.extensions)), {
    avatarCrop: null,
    conversationSchedule: schedule,
    conversationScheduleAutoRenew: true,
  });
  assert.equal("data" in row!, false);
  assert.equal(invalidated(qc, key), true);
  qc.clear();
}

console.log("card-cache-both-ways: ok");
