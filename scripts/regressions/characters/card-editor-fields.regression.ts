// The card editor's field rules, for both libraries (#10015). One card-shaped draft; a field is a top-level
// `data` key, a top-level extension or the comment, read from the cards themselves. The editor sends only the
// changed fields, and the card route must store the same card as a whole-card save did. A refetch merges into the
// fields the user hasn't touched; tracker paint and stat icons are separate fields.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CharacterData } from "@marinara-engine/shared";
import {
  AVATAR_CROP_FIELD,
  CARD_COMMENT_FIELD,
  TRACKER_PAINT_FIELD,
  TRACKER_STAT_ICONS_FIELD,
  cardFieldValue,
  cardSavePatch,
  changedCardFields,
  cropAfterFailedUpload,
  extensionsOf,
  mergeServerCard,
  savedFieldMerge,
  takeBackCardWrite,
  touchedCardFields,
  withCardFieldValue,
  type CardDraft,
} from "../../../packages/client/src/components/cards/card-editor-fields.js";
import { cardDraftOfRow } from "../../../packages/client/src/hooks/use-card-editor-session.js";

const card = (data: Partial<CharacterData> & { extensions?: Record<string, unknown> }, comment = ""): CardDraft => ({
  data: { name: "Ava", description: "", ...data, extensions: { ...(data.extensions ?? {}) } } as CharacterData,
  comment,
});
const edit = (draft: CardDraft, update: (data: CharacterData) => CharacterData): CardDraft => ({
  ...draft,
  data: update(structuredClone(draft.data)),
});

// ── Dirty is a value comparison: undoing an edit is clean again; key order, "" and [] don't count ──
{
  const base = card({ description: "Old.", tags: ["a"], extensions: { depth_prompt: { prompt: "x", depth: 4 } } });
  assert.deepEqual(changedCardFields(base, base), []);
  const typed = edit(base, (data) => ({ ...data, description: "New." }));
  assert.deepEqual(changedCardFields(typed, base), ["data.description"]);
  assert.deepEqual(
    changedCardFields(
      edit(typed, (data) => ({ ...data, description: "Old." })),
      base,
    ),
    [],
  );
  const reordered = edit(base, (data) => ({
    ...data,
    extensions: { ...data.extensions, depth_prompt: { depth: 4, prompt: "x" } },
  }));
  assert.deepEqual(changedCardFields(reordered, base), [], "key order is no edit");
  const blank = edit(base, (data) => ({ ...data, extensions: { ...data.extensions, aboutMe: "", nameAliases: [] } }));
  assert.deepEqual(changedCardFields(blank, base), [], "a blank text or an empty list where nothing was is no edit");
  assert.deepEqual(changedCardFields({ ...base, comment: "Note." }, base), [CARD_COMMENT_FIELD]);
}

// ── Undo of a wand: its text goes back, every other edit stays, and a text changed since is never overwritten ──
{
  const before = card({
    personality: "Calm.",
    first_mes: "Hello.",
    alternate_greetings: ["Morning.", "", "Night."],
    extensions: {
      wardrobe: {
        items: [
          { id: "coat", name: "Coat", mode: "outfit", prose: "A coat." },
          { id: "wolf", name: "Wolf", mode: "transformation", prose: "Grey fur." },
        ],
      },
      cardFieldAlternatives: [
        { id: "one", field: "personality", value: "Older.", chatIds: ["a"] },
        { id: "two", field: "personality", value: "", chatIds: [] },
      ],
    },
  }).data;
  const change = (data: CharacterData, update: (next: any) => void) => {
    const next = structuredClone(data);
    update(next);
    return next;
  };
  const undo = (write: (next: any) => void, later: (next: any) => void = () => {}) => {
    const after = change(before, write);
    return takeBackCardWrite(change(after, later), before, after);
  };

  // Each kind of text a wand writes, an emptied field and an extension the card did not have included.
  const writes: Array<(next: any) => void> = [
    (next) => (next.personality = "Calm, but quick."),
    (next) => (next.first_mes = "Hello there."),
    (next) => (next.alternate_greetings[1] = "Noon."),
    (next) => (next.extensions.appearance = "Tall."),
    (next) => Object.assign(next.extensions, { imageAppearance: "1girl, tall", imageAppearanceEnabled: true }),
    (next) => Object.assign(next.extensions.wardrobe.items[0], { name: "Rain coat", prose: "A yellow coat." }),
    (next) => (next.extensions.cardFieldAlternatives[1].value = "Younger."),
    (next) => (next.extensions.convoBehavior = { instruction: "Be brief.", insertionStrategy: "constant_after" }),
  ];
  for (const write of writes) {
    assert.deepEqual(undo(write), before);
    // An edit of another field since stays.
    assert.deepEqual(
      undo(write, (next) => (next.scenario = "A harbour.")),
      change(before, (next) => (next.scenario = "A harbour.")),
    );
  }
  // The written text was edited: nothing goes back, the item's other texts included.
  assert.equal(
    undo(writes[0]!, (next) => (next.personality += " Mine.")),
    null,
  );
  assert.equal(
    undo(writes[2]!, (next) => (next.alternate_greetings[1] += " Mine.")),
    null,
  );
  assert.equal(
    undo(writes[5]!, (next) => (next.extensions.wardrobe.items[0].prose += " Mine.")),
    null,
  );
  // Greetings and items that moved or got neighbours since are still found; a removed one is not brought back.
  assert.deepEqual(undo(writes[2]!, (next) => next.alternate_greetings.reverse())?.alternate_greetings, [
    "Night.",
    "",
    "Morning.",
  ]);
  assert.equal(
    undo(writes[2]!, (next) => next.alternate_greetings.splice(1, 1)),
    null,
  );
  // The wand wrote the same text as another greeting: only the one it wrote goes back, and once either was edited,
  // which one that was is unclear, so nothing does.
  const twin = (next: any) => (next.alternate_greetings[2] = "Morning.");
  assert.deepEqual(undo(twin)?.alternate_greetings, ["Morning.", "", "Night."]);
  assert.equal(
    undo(twin, (next) => (next.alternate_greetings[2] = "My newer words.")),
    null,
  );
  const moved = undo(writes[5]!, (next) => {
    next.extensions.wardrobe.items.reverse();
    next.extensions.wardrobe.items[0].prose = "Black fur.";
  });
  assert.deepEqual(extensionsOf(moved).wardrobe, {
    items: [
      { id: "wolf", name: "Wolf", mode: "transformation", prose: "Black fur." },
      { id: "coat", name: "Coat", mode: "outfit", prose: "A coat." },
    ],
  });
  assert.equal(
    undo(writes[5]!, (next) => next.extensions.wardrobe.items.shift()),
    null,
  );
  // The tick the image tags turned on is a switch, not a text: the author's later choice stays.
  const unticked = undo(writes[4]!, (next) => (next.extensions.imageAppearanceEnabled = false));
  assert.equal(extensionsOf(unticked).imageAppearance, undefined);
  assert.equal(extensionsOf(unticked).imageAppearanceEnabled, false);
}

// ── Tracker colours: paint and stat icons are separate fields, compared decoded, written in the draft's encoding ──
{
  const text = JSON.stringify({ mode: "custom", nameColor: "#111111", statIcons: { hp: "heart" } });
  const base = card({ extensions: { trackerCardColors: text } });
  assert.deepEqual(cardFieldValue(base, TRACKER_PAINT_FIELD), { mode: "custom", nameColor: "#111111" });
  assert.deepEqual(cardFieldValue(base, TRACKER_STAT_ICONS_FIELD), { hp: "heart" });
  const icons = withCardFieldValue(base, TRACKER_STAT_ICONS_FIELD, { hp: "shield" });
  assert.equal(typeof icons.data.extensions.trackerCardColors, "string", "a character's colours stay JSON text");
  assert.deepEqual(changedCardFields(icons, base), [TRACKER_STAT_ICONS_FIELD]);
  // Tracker card settings saved new paint meanwhile: the refetch brings it in under the stat-icon edit.
  const server = card({
    extensions: { trackerCardColors: { mode: "custom", nameColor: "#222222", statIcons: { hp: "heart" } } },
  });
  const merged = mergeServerCard(icons, base, server);
  assert.deepEqual(merged.conflicts, []);
  assert.deepEqual(cardFieldValue(merged.draft, TRACKER_PAINT_FIELD), { mode: "custom", nameColor: "#222222" });
  assert.deepEqual(cardFieldValue(merged.draft, TRACKER_STAT_ICONS_FIELD), { hp: "shield" });
}

// ── A refetch merges into untouched fields; an edited field keeps the user's text and is named as a conflict ──
{
  const base = card({ description: "Old.", personality: "Calm." });
  const draft = edit(base, (data) => ({ ...data, description: "Mine." }));
  const server = card({ description: "Theirs.", personality: "Loud." });
  const { draft: next, conflicts } = mergeServerCard(draft, base, server);
  assert.equal(next.data.description, "Mine.");
  assert.equal(next.data.personality, "Loud.");
  assert.deepEqual(conflicts, ["data.description"]);
  // (ported from the removed character-form-rebase cases) Nothing unsaved: the refetch wins as a whole. Both sides
  // made the same edit: no conflict.
  assert.deepEqual(mergeServerCard(base, base, server), { draft: server, conflicts: [] });
  const same = edit(base, (data) => ({ ...data, description: "Theirs." }));
  assert.deepEqual(mergeServerCard(same, base, server).conflicts, [], "the same edit on both sides is no conflict");
  assert.equal(mergeServerCard(same, base, server).draft.data.personality, "Loud.");
  // After a save, a sent field not edited again takes the server's canonical value; one edited again keeps the draft.
  const sent = edit(base, (data) => ({ ...data, summary: "  padded  ", description: "Sent." }));
  const typedOn = edit(sent, (data) => ({ ...data, description: "Sent, then more." }));
  const answer = card({ description: "Sent.", personality: "Calm.", summary: "padded" });
  const adopted = mergeServerCard(typedOn, base, answer, {
    adopt: new Set(["data.summary"]),
    preserve: new Set(["data.description"]),
  });
  assert.equal(adopted.draft.data.summary, "padded");
  assert.equal(adopted.draft.data.description, "Sent, then more.");
  assert.deepEqual(adopted.conflicts, []);
}

// ── During a save: the answer is adopted, a refetch never replaces the sent edit, a re-edit always wins ──
{
  const base = card({ description: "Old.", summary: "" });
  const sent = edit(base, (data) => ({ ...data, description: "New.", summary: "  padded  " }));
  const submitted = new Map([
    ["data.description", 1],
    ["data.summary", 1],
  ]);
  const versions = new Map(submitted);
  // A read that started before the write: still the old card.
  const stale = savedFieldMerge(submitted, versions, false);
  assert.deepEqual([...stale.adopt], []);
  const kept = mergeServerCard(sent, base, base, stale).draft;
  assert.equal(kept.data.description, "New.", "an older refetch keeps the edit being saved");
  // A refetch holding someone else's value (or this write's) waits for the answer: if the save fails, the edit stays.
  const elsewhere = card({ description: "Other.", summary: "padded" });
  const during = savedFieldMerge(submitted, versions, false);
  assert.deepEqual([...during.adopt], []);
  const held = mergeServerCard(sent, base, elsewhere, during);
  assert.equal(held.draft.data.description, "New.", "a refetch during the save keeps the edit being saved");
  assert.deepEqual(held.conflicts, [], "the save's own fields are no conflict");
  const after = card({ description: "New.", summary: "padded" });
  // The save's own answer is adopted, even where it lands on the old value (normalised back).
  assert.ok(savedFieldMerge(submitted, versions, true).adopt.has("data.description"));
  assert.equal(
    mergeServerCard(sent, base, after, savedFieldMerge(submitted, versions, true)).draft.data.summary,
    "padded",
    "the answer brings the canonical value",
  );
  // Edited again during the save: the draft wins, answer or not.
  const typedOn = savedFieldMerge(submitted, new Map([...versions, ["data.description", 2]]), true);
  assert.ok(typedOn.preserve.has("data.description"));
  assert.ok(typedOn.adopt.has("data.summary"));
}

// ── Typed back to the old value during a save (A → B saved, back to A): the answer B doesn't replace it ──
// (ported from the removed persona-editor-transitions case)
{
  const base = card({ description: "A" });
  const sent = edit(base, (data) => ({ ...data, description: "B" }));
  const submitted = new Map([["data.description", 1]]);
  const typedBack = edit(sent, (data) => ({ ...data, description: "A" }));
  const versions = new Map([["data.description", 2]]);
  const answer = card({ description: "B" });
  const merged = mergeServerCard(typedBack, base, answer, savedFieldMerge(submitted, versions, true));
  assert.equal(merged.draft.data.description, "A", "the later edit stays");
  assert.deepEqual(changedCardFields(merged.draft, answer), ["data.description"], "and is unsaved against B");
}

// ── Edit versions: a draft update touches only the fields it changed ──
{
  const base = card({ description: "Old.", extensions: { backstory: "Long." } });
  assert.deepEqual(
    touchedCardFields(
      base,
      edit(base, (data) => ({ ...data, extensions: { ...data.extensions, backstory: "Longer." } })),
    ),
    ["ext.backstory"],
  );
  // The avatar-upload rollback keeps a crop edited during the upload by these counts: every crop change is an edit,
  // also one back to the stored crop (A → C → A), so the count moves even where the value ends where it started.
  const cropA = { x: 0, y: 0, width: 1, height: 1 };
  const cropC = { x: 0.1, y: 0.1, width: 0.8, height: 0.8 };
  const stored = card({ extensions: { avatarCrop: cropA } });
  const adjusted = edit(stored, (data) => ({ ...data, extensions: { ...data.extensions, avatarCrop: cropC } }));
  const reset = edit(adjusted, (data) => ({ ...data, extensions: { ...data.extensions, avatarCrop: cropA } }));
  assert.deepEqual(touchedCardFields(stored, adjusted), [AVATAR_CROP_FIELD]);
  assert.deepEqual(touchedCardFields(adjusted, reset), [AVATAR_CROP_FIELD], "a reset to the stored crop is an edit");
  assert.deepEqual(touchedCardFields(reset, structuredClone(reset)), [], "the same crop again is no edit");

  // The rollback itself. Stored crop A, unsaved crop B before the upload; the upload cleared the crop at count 3.
  const cropB = { x: 0.2, y: 0.2, width: 0.5, height: 0.5 };
  const failed = (now: unknown, versionNow: number) =>
    cropAfterFailedUpload({ stored: cropA, before: cropB, now, versionAtClear: 3, versionNow });
  // A refetch put A back into draft and base, no edit: B comes back as the unsaved edit.
  assert.deepEqual(failed(cropA, 3), { crop: cropB, unsaved: true });
  // Nothing happened during the upload (the draft still has no crop): B again.
  assert.deepEqual(failed(undefined, 3), { crop: cropB, unsaved: true });
  // Framed C during the upload: C stays unsaved.
  assert.deepEqual(failed(cropC, 4), { crop: cropC, unsaved: true });
  // Adjusted, then set back to the stored A (A -> C -> A, two edits): A wins, and it is no unsaved edit.
  assert.deepEqual(failed(cropA, 5), { crop: cropA, unsaved: false });
  // No crop edit before the upload either: the stored crop alone, nothing unsaved.
  assert.deepEqual(
    cropAfterFailedUpload({ stored: cropA, before: cropA, now: undefined, versionAtClear: 0, versionNow: 0 }),
    { crop: cropA, unsaved: false },
  );
}

// ── The patch: only changed paths; removals clear where the route can ──
{
  const base = card({ description: "Old.", extensions: { avatarCrop: { srcX: 0 }, aboutMe: "Hi." } });
  const draft = edit(base, (data) => {
    const extensions = { ...data.extensions } as Record<string, unknown>;
    delete extensions.avatarCrop;
    delete extensions.aboutMe;
    return { ...data, description: "New.", extensions: extensions as CharacterData["extensions"] };
  });
  const keys = changedCardFields(draft, base);
  assert.deepEqual(cardSavePatch(draft, base, keys), {
    data: { description: "New.", extensions: { avatarCrop: null, aboutMe: "" } },
  });
  assert.deepEqual(cardSavePatch({ ...base, comment: "Note." }, base, [CARD_COMMENT_FIELD]), {
    data: {},
    comment: "Note.",
  });
}

// ── Server-backed: a sparse save stores the same card as a whole-card save, in both libraries ──
const dataDir = mkdtempSync(join(tmpdir(), "marinara-card-editor-fields-"));
const envKeys = ["DATA_DIR", "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR", "NODE_ENV", "MARINARA_LITE"] as const;
const previousEnv = envKeys.map((key) => [key, process.env[key]] as const);
let app: { close(): Promise<void>; ready(): Promise<unknown>; inject(options: object): Promise<any> } | null = null;
try {
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = join(dataDir, "file-storage");
  process.env.MARINARA_FILE_STORAGE_DIR = process.env.FILE_STORAGE_DIR;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";
  const { buildApp } = await import("../../../packages/server/src/app.js");
  app = await buildApp();
  await app.ready();
  const ok = async (method: string, url: string, payload?: unknown) => {
    const res = await app!.inject({
      method,
      url: `/api/characters${url}`,
      ...(payload === undefined ? {} : { payload }),
    });
    assert.ok(res.statusCode >= 200 && res.statusCode < 300, `${method} ${url} → ${res.statusCode} ${res.body}`);
    return res.json();
  };
  const load = async (id: string): Promise<CardDraft> => {
    const row = await ok("GET", `/${id}`);
    return { data: JSON.parse(row.data), comment: row.comment ?? "" };
  };
  // A whole-card save of a new persona also sends its stored `avatarCrop: null`, which clears the key; the sparse
  // save leaves it as stored. Both read as no crop.
  const withoutVersion = ({ data }: CardDraft) => {
    const { character_version: _version, ...rest } = data;
    const extensions = { ...rest.extensions } as Record<string, unknown>;
    if (extensions.avatarCrop === null) delete extensions.avatarCrop;
    return { ...rest, extensions };
  };

  type Edit = { label: string; apply: (data: CharacterData) => CharacterData };
  const extEdit = (label: string, key: string, value: unknown): Edit => ({
    label,
    apply: (data) => ({ ...data, extensions: { ...data.extensions, [key]: value } }),
  });
  const EDITS: Edit[] = [
    { label: "description", apply: (data) => ({ ...data, description: "New." }) },
    { label: "tags", apply: (data) => ({ ...data, tags: ["x", "y"] }) },
    { label: "greetings", apply: (data) => ({ ...data, alternate_greetings: ["Hello.", "Hi."] }) },
    extEdit("backstory", "backstory", "Long ago."),
    extEdit("depth prompt", "depth_prompt", { prompt: "Stay calm.", depth: 2, role: "system" }),
    extEdit("aliases", "nameAliases", ["Bo", "Bee"]),
    extEdit("crop", "avatarCrop", { srcX: 0.1, srcY: 0.1, srcWidth: 0.5, srcHeight: 0.5 }),
    extEdit("convo behaviour", "convoBehavior", { instruction: "Brief.", insertionStrategy: "constant_after" }),
    extEdit("wardrobe", "wardrobe", { items: [{ id: "w1", name: "Coat", prompt: "red coat" }] }),
  ];
  const fresh = async (library: "character" | "persona") =>
    library === "persona"
      ? ((await ok("POST", "/personas", { name: "Twin", description: "Before." })).id as string)
      : ((await ok("POST", "/", { data: { name: "Twin", description: "Before." } })).id as string);

  for (const library of ["character", "persona"] as const) {
    for (const { label, apply } of EDITS) {
      const wholeId = await fresh(library);
      const sparseId = await fresh(library);
      const loaded = await load(sparseId);
      const draft = { ...loaded, data: apply(structuredClone(loaded.data)) };
      const whole = await load(wholeId);
      await ok("PATCH", `/${wholeId}`, { data: apply(structuredClone(whole.data)) });
      const patch = cardSavePatch(draft, loaded, changedCardFields(draft, loaded));
      assert.ok(Object.keys(patch.data).length > 0, `${library} ${label}: the patch carries the edit`);
      await ok("PATCH", `/${sparseId}`, patch);
      assert.deepEqual(
        withoutVersion(await load(sparseId)),
        withoutVersion(await load(wholeId)),
        `${library} ${label}: a sparse save stores what a whole-card save stores`,
      );
    }
  }
  // A comment-only save sends no data and leaves the card as it was; removals clear in both clear modes.
  for (const library of ["character", "persona"] as const) {
    const id = await fresh(library);
    const loaded = await load(id);
    const noted = { ...loaded, comment: "Note." };
    const commentPatch = cardSavePatch(noted, loaded, changedCardFields(noted, loaded));
    assert.deepEqual(commentPatch, { data: {}, comment: "Note." }, `${library}: a comment edit sends only the comment`);
    await ok("PATCH", `/${id}`, commentPatch);
    const afterComment = await load(id);
    assert.equal(afterComment.comment, "Note.", `${library}: the comment is stored`);
    assert.deepEqual(withoutVersion(afterComment), withoutVersion(loaded), `${library}: the card data is untouched`);

    await ok("PATCH", `/${id}`, {
      data: {
        extensions: {
          backstory: "Long ago.",
          convoBehavior: { instruction: "Brief.", insertionStrategy: "constant_after" },
        },
      },
    });
    const filled = await load(id);
    const cleared = edit(filled, (data) => {
      const extensions = { ...data.extensions } as Record<string, unknown>;
      delete extensions.backstory;
      delete extensions.convoBehavior;
      return { ...data, extensions: extensions as CharacterData["extensions"] };
    });
    const clearPatch = cardSavePatch(cleared, filled, changedCardFields(cleared, filled));
    assert.deepEqual(clearPatch.data, { extensions: { backstory: "", convoBehavior: null } });
    await ok("PATCH", `/${id}`, clearPatch);
    const stored = (await load(id)).data.extensions as Record<string, unknown>;
    assert.ok(!stored.backstory, `${library}: a cleared text is gone (sent as "")`);
    assert.equal(stored.convoBehavior ?? null, null, `${library}: a cleared object is gone (sent as null)`);
  }
  // Tracker paint saved in Tracker card settings while the editor is open, then a stat-icon edit saved from the
  // editor: the stored card keeps the new paint and takes the new icon (paint and stat icons are separate fields).
  for (const library of ["character", "persona"] as const) {
    const id = await fresh(library);
    const tracker = library === "persona" ? `/personas/${id}/tracker-card-colors` : `/${id}/tracker-card-colors`;
    await ok("PATCH", tracker, { paint: { mode: "custom", nameColor: "#111111" } });
    const loaded = await load(id);
    // The editor's stat-icon edit, typed before the paint change reaches it.
    const iconEdit = withCardFieldValue(loaded, TRACKER_STAT_ICONS_FIELD, [
      { name: "HP", occurrence: 0, icon: "battery" },
    ]);
    await ok("PATCH", tracker, { paint: { mode: "custom", nameColor: "#222222" } });
    // The refetch after the settings write merges into the draft; the paint is untouched there, so it comes in.
    const refetched = await load(id);
    const merged = mergeServerCard(iconEdit, loaded, refetched);
    assert.deepEqual(merged.conflicts, [], `${library}: no conflict`);
    const keys = changedCardFields(merged.draft, refetched);
    assert.deepEqual(keys, [TRACKER_STAT_ICONS_FIELD], `${library}: only the stat icons are unsaved`);
    await ok("PATCH", `/${id}`, cardSavePatch(merged.draft, refetched, keys));
    const stored = await load(id);
    assert.equal(
      (cardFieldValue(stored, TRACKER_PAINT_FIELD) as Record<string, unknown>).nameColor,
      "#222222",
      `${library}: the paint saved in Tracker card settings survives the editor's save`,
    );
    assert.deepEqual(
      cardFieldValue(stored, TRACKER_STAT_ICONS_FIELD),
      [{ name: "HP", occurrence: 0, icon: "battery" }],
      `${library}: the icon is saved`,
    );
  }
  // An older card may carry no `extensions`: the shared sections read it as empty instead of throwing.
  assert.deepEqual(extensionsOf({ name: "Old" } as CharacterData), {});
  assert.deepEqual(extensionsOf({ name: "Old", extensions: null } as unknown as CharacterData), {});
  // The editor reads such a card's row with an empty extensions record: it opens clean and a save sends nothing.
  for (const data of [{ name: "Old" }, JSON.stringify({ name: "Old", extensions: null })]) {
    const loaded = cardDraftOfRow({ id: "old", data });
    assert.ok(loaded, "a card without extensions still loads");
    assert.deepEqual(loaded.data.extensions, {});
    const again = cardDraftOfRow({ id: "old", data })!;
    assert.deepEqual(changedCardFields(again, loaded), [], "the loaded card is clean");
    assert.deepEqual(
      cardSavePatch(again, loaded, changedCardFields(again, loaded)).data,
      {},
      "a clean save sends no data",
    );
  }
  const kept = { name: "Ava", extensions: { fav: true } };
  assert.equal(cardDraftOfRow({ id: "ava", data: kept })!.data, kept, "a card with extensions is read as it is");
  console.log("card-editor-fields: ok");
} finally {
  await app?.close();
  for (const [key, value] of previousEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(dataDir, { recursive: true, force: true });
}
