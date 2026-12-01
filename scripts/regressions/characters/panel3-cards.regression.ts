// QC panel 3 (Dec 1), cards: sprites reach a chat in one confirmed step, Chat settings search offers to add the agent
// a setting belongs to, exports say what they leave out, a favourite is a library mark, new folders ask for a name
// and show they are empty, favourites carry a star, personas get an avatar on create, and the editor's ⋯ menu is not
// hidden under Professor Mari's sheet. Reads component source until a browser test can drive these.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../../../packages/client/src/${path}`, import.meta.url), "utf8");
const en = JSON.parse(read("localization/locales/en.json")) as Record<string, string>;

// p3-01: the sprite page lists Roleplay chats and opens the chat's own Add Expression Engine setup (nothing saved
// until it is confirmed there); the setup ticks every sprite owner when the chat names none.
const spritesInChats = read("components/characters/SpritesInChats.tsx");
assert.match(spritesInChats, /requestChatAgentSetup\(chatId, \[EXPRESSION_AGENT_ID\]\)/u);
assert.match(spritesInChats, /openAgentDetail\(EXPRESSION_AGENT_ID\)/u, "not installed: its install page");
assert.doesNotMatch(spritesInChats, /useUpdateChatMetadata|updateMeta/u, "the sprite page saves no chat itself");
assert.match(read("components/characters/CharacterEditor.tsx"), /<SpritesInChats characterId=/u);
const setupFields = read("components/chat/AgentAddSetupFields.tsx");
assert.match(setupFields, /ownersPreset = useRef\(value\.spriteCharacterIds\.length > 0\)/u);
assert.match(read("components/chat/ChatArea.tsx"), /hasPendingChatAgentSetup\(activeChatId\)/u);

// p3-01: a setting of an agent the chat has not added says so and offers Add (or Get) instead of a dead end.
const find = read("features/chat-settings/ChatSettingsFind.tsx");
assert.match(find, /function findMissingAgent\(sectionId: string, card: string\)/u);
assert.match(find, /requestChatAgentSetup\(chatId, \[missingAgent\.id\]\)/u);
for (const key of ["addAgent", "getAgent", "agentNotAdded", "agentNotInstalled"]) {
  assert.ok(en[`chat.settings.find.${key}`], key);
}

// p3-02 / p3-03: the export window warns about unsaved edits (a new crop) with Save changes, and a world lorebook
// is never told to Embed into card: it gets its own Export button instead.
const characterEditor = read("components/characters/CharacterEditor.tsx");
assert.match(characterEditor, /id: "unsaved",\s+text: localizeUi\("ui\.characters\.charactereditor\.exportUnsavedNotice"\)/u);
assert.match(characterEditor, /lorebook\.category === "character"\)\.length/u);
assert.match(characterEditor, /\/lorebooks\/\$\{lorebook\.id\}\/export\?format=compatible/u);
assert.doesNotMatch(en["ui.characters.charactereditor.nativeKeepsMarinaraMetadataSpritesGalleryImagesAndAttached"]!, /attached lorebooks/u);

// p3-04: the editor's favourite is saved at once, outside the unsaved edits and the version history.
assert.match(characterEditor, /data: \{ extensions: \{ fav: next \} \}, skipVersionSnapshot: true/u);
assert.doesNotMatch(characterEditor, /updateExtension\("fav"/u);

// p3-07: an editor's ⋯ menu is not hidden under the docked Professor Mari sheet on phones.
assert.match(
  read("styles/overhaul-mobile.css"),
  /:has\(:is\(\.ov-edhead \.ov-menu-wrap > \.ov-menu, \.ov-rail__more\)\)\s+\[data-component="GlobalOmnibar"\]\[data-mari-companion="sheet"\] \{\s+visibility: hidden;/u,
);

// p3-17 / p5-07: new card folders ask for a name; an open empty folder says so; favourites carry a star.
const kit = read("components/overhaul/LibraryKit.tsx");
assert.match(kit, /create: \(\) => void basics\.askNewName\(\)/u);
assert.doesNotMatch(kit, /getNextUnnamedLibraryFolderName/u);
const gallery = read("components/overhaul/CardGallery.tsx");
assert.match(gallery, /\{card\.favorite \? favoriteMark : null\}/u);
assert.match(gallery, /data-folder-empty=""/u);
const sidebar = read("components/layout/ChatSidebar.tsx");
assert.match(sidebar, /ui\.layout\.folderrow\.empty/u);
assert.match(sidebar, /ui\.layout\.folderrow\.rename/u);

// p3-18: Create persona takes an avatar like Create character.
assert.match(read("components/modals/CreatePersonaModal.tsx"), /useUploadPersonaAvatar/u);

// p3-16: the Lorebook header keeps its row when changes appear, and counts unsaved entry text.
const lorebookEditor = read("components/lorebooks/LorebookEditor.tsx");
assert.match(lorebookEditor, /steady: true/u);
assert.match(lorebookEditor, /entryDraftsRef\.current\.get\(e\.id\)\?\.content \?\? e\.content/u);

console.log("panel3-cards: source checks passed");
