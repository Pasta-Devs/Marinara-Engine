// The page seeds the translation store each time its loaded messages change, several times for one reply (#11698).
// Every mounted message reads the store's records, so seeding with nothing new must keep them, or all messages render
// again. New, changed and hidden translations still arrive.
import assert from "node:assert/strict";
import { useTranslationStore } from "../../../packages/client/src/stores/translation.store.js";

const store = useTranslationStore;
const seed = (...messages: Parameters<ReturnType<typeof store.getState>["seedFromMessages"]>[0]) =>
  store.getState().seedFromMessages(messages);

let changes = 0;
store.subscribe(() => (changes += 1));

seed({ id: "a", content: "Hello" }, { id: "b", content: "Hi", extra: null });
assert.equal(changes, 0, "messages without a translation change nothing");

const translated = { id: "a", content: "Hello", extra: { translation: "Cześć" } };
seed(translated);
assert.equal(changes, 1);
assert.deepEqual(store.getState().translations, { a: "Cześć" });
assert.deepEqual(store.getState().translationSources, { a: "Hello" });

seed(translated, { id: "b", content: "Hi" });
assert.equal(changes, 1, "a translation the store already has changes nothing");

seed({ ...translated, extra: JSON.stringify({ translation: "Witaj" }) });
assert.equal(store.getState().translations.a, "Witaj", "a changed translation arrives");
seed({ ...translated, content: "Hello there", extra: { translation: "Witaj" } });
assert.equal(store.getState().translationSources.a, "Hello there", "so does a changed original");
assert.equal(changes, 3);

store.getState().removeTranslation("a");
changes = 0;
seed(translated);
assert.equal(changes, 0, "a hidden translation stays hidden");
assert.deepEqual(store.getState().translations, {});
