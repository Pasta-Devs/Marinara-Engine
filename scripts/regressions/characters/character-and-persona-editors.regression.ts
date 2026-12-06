// The character and persona editors: personas hide the character-only Convo Behavior control, a gallery delete
// reports failure, a second sprite pick waits for the running upload, and the galleries share one layout. Also
// avatar crops, sprite downloads, the phone layout of the sprite controls, the versioning switch and the header
// avatar's click area. Reads component source until a test can drive these; most need browser tests.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// One screen, two libraries (#10015 D4d-2b): each editor is the shared spine plus its library's card actions hook.
const readEditor = (names: string[]) =>
  names
    .map((name) => readFileSync(new URL(`../../../packages/client/src/components/${name}`, import.meta.url), "utf8"))
    .join("\n");
const characterEditorSource = readEditor(["cards/CardEditorScreen.tsx", "characters/use-character-card-actions.tsx"]);
const personaEditorSource = readEditor(["cards/CardEditorScreen.tsx", "personas/use-persona-card-actions.tsx"]);
const convoProfileFieldsSource = readFileSync(
  new URL("../../../packages/client/src/components/characters/ConvoProfileFields.tsx", import.meta.url),
  "utf8",
);
// Both editors render the one shared gallery (cards/CardGalleryTab.tsx), so its layout is shared by construction.
const cardGallerySource = readFileSync(
  new URL("../../../packages/client/src/components/cards/CardGalleryTab.tsx", import.meta.url),
  "utf8",
);
// Both editors render the one shared sprites tab (cards/CardSpritesTab.tsx) too.
const cardSpritesSource = readFileSync(
  new URL("../../../packages/client/src/components/cards/CardSpritesTab.tsx", import.meta.url),
  "utf8",
);
for (const editorSource of [characterEditorSource, personaEditorSource]) {
  assert.match(editorSource, /<CardEditor\b/u);
  // The story section renders the Colors section (CardColorsSection) for both.
  assert.match(editorSource, /<CardStorySection\b/u);
  assert.match(editorSource, /<CardConvoSection\b/u);
  assert.match(editorSource, /<CardGalleryTab\b/u);
  assert.match(editorSource, /<CardSpritesTab\b/u);
  // The Basics section renders the tags field (CardTagsField) for both.
  assert.match(editorSource, /<CardMetadataSection\b/u);
}
// The shared sections render the shared parts, so both editors get them.
const cardSectionSource = (name: string) =>
  readFileSync(new URL(`../../../packages/client/src/components/cards/${name}.tsx`, import.meta.url), "utf8");
assert.match(cardSectionSource("CardStorySection"), /<CardColorsSection\b/u);
assert.match(cardSectionSource("CardColorsSection"), /<CardColors\b/u);
assert.match(cardSectionSource("CardMetadataSection"), /<CardTagsField\b/u);
assert.match(cardGallerySource, /grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 md:grid-cols-4/u);
assert.match(cardGallerySource, /onDelete=\{\(image\) => void handleDelete\(image\)\}/u);
assert.match(cardGallerySource, /loading="lazy"\s+decoding="async"/u);
assert.match(cardGallerySource, /group-\[&:focus-within\]:opacity-100/u);
assert.match(cardGallerySource, /await remove\.mutateAsync\(image\.id\)/u);
assert.match(
  convoProfileFieldsSource,
  /\{kind === "character" && \(\s*<div className="mari-editor-panel space-y-3 p-3">[\s\S]*?convoBehavior/u,
  "Persona editors must not render the character-only Convo Behavior control",
);
assert.match(cardSpritesSource, /if \(uploading \|\| !expression\) return;/u);

const cardEditorSource = readFileSync(
  new URL("../../../packages/client/src/components/cards/CardEditor.tsx", import.meta.url),
  "utf8",
);
assert.match(cardGallerySource, /ui\.characters\.charactergallerytab\.failedToDeleteCharacterImage/u);
assert.match(
  cardGallerySource,
  /toast\.error\(error instanceof Error \? error\.message : localizeUi\(copy\.deleteImageFailed\)\)/u,
);
assert.match(characterEditorSource, /getAvatarCropStyle/u);
assert.match(cardSpritesSource, /downloadSpriteFile/u);
assert.match(
  cardSpritesSource,
  /className="grid grid-cols-2 items-stretch gap-2 md:flex md:flex-wrap md:items-center"/u,
);
// Both editors render the one details section (cards/CardDetailsSection.tsx), so versioning shares its switch.
const cardDetailsSource = readFileSync(
  new URL("../../../packages/client/src/components/cards/CardDetailsSection.tsx", import.meta.url),
  "utf8",
);
for (const editorSource of [characterEditorSource, personaEditorSource]) {
  assert.match(editorSource, /<CardDetailsSection\b/u);
}
// Both libraries store versioning on the card's extensions; unset means on, as on characters before the merge.
assert.match(
  cardDetailsSource,
  /const versioningEnabled = extensionsOf\(data\)\.versioningEnabled !== false;/u,
  "Versioning reads the card's own setting and defaults to on for both libraries",
);
assert.match(
  cardDetailsSource,
  /<SettingsSwitch\s+checked=\{versioningEnabled\}/u,
  "Versioning must use the shared aligned settings switch",
);
assert.equal(
  cardEditorSource.match(/className="pointer-events-none h-full w-full object-cover"/gu)?.length,
  1,
  "The shared header avatar inside its upload target must not intercept page clicks",
);

// Colors (both editors) and Voice (characters) are tabs of their own, not subsections of Appearance and Conversation
// (#10288). Each tab renders through its own editor.tabs.* key: "Appearance", "Conversation" and "Voice" are also
// other keys' English text, and the lookup by English text would pick one of those.
const enMessages = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
// The tab ids, groups and sections are proved in the browser (e2e/shared-card-editor.e2e.ts); this pins the catalog.
for (const label of ["Appearance", "Colors", "Conversation", "Voice"]) {
  assert.equal(enMessages[`editor.tabs.${label.toLowerCase()}`], label, `editor.tabs.${label.toLowerCase()} label`);
}
assert.doesNotMatch(enMessages["editor.keywords.cardConversation"]!, /voice|tts/u);
assert.doesNotMatch(enMessages["editor.keywords.cardAppearance"]!, /color/u);
for (const [key, text] of Object.entries(enMessages)) {
  if (typeof text !== "string") continue;
  assert.doesNotMatch(text, /Appearance & colors|Conversation & voice/u, `${key} names a tab that no longer exists`);
}
