// Slow taps on phones and tablets (panel 4 #12) came from code that loaded on the tap: Chat settings' code waited in
// the second preload tier, the setup sheet and the Game surface were never preloaded, the Game surface pulled its
// character sheet, party sheet (with the ruleset sheet editor), inventory and weather as it opened, and the character
// editor mounted sprites, gallery and sheet at once. These checks keep each of those off the tap.
//
// regression-layout: source-path code splitting is the behaviour under test: which modules a tap pulls in statically
// and which load in the background or when they show is decided by the import statements themselves.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../../../packages/client/src/${path}`, import.meta.url), "utf8");

const overlays = read("components/chat/ChatCommonOverlays.tsx");
const settingsPreload = overlays.slice(overlays.indexOf("export function preloadChatSettingsDrawerWhenIdle"));
assert.match(
  settingsPreload.slice(0, settingsPreload.indexOf("\n}\n")),
  /scheduleBackgroundPreload\(\s*"chat-settings",[\s\S]*?,\s*0,?\s*\)/u,
  "Chat settings' code loads in tier 0 once a chat is on screen, not after the next tap",
);

const shell = read("components/layout/AppShell.tsx");
assert.match(
  shell,
  /scheduleBackgroundPreload\("chat-setup", \(\) => import\("\.\.\/chat\/ChatSetupWizard"\)\)/u,
  "the setup sheet's code loads in the background",
);

const sidebar = read("components/layout/ChatSidebar.tsx");
assert.match(
  sidebar,
  /if \(hasGameChat\) scheduleBackgroundPreload\("chat-surface:game"/u,
  "the Game surface loads in the background once the chat list holds a Game chat",
);
assert.match(
  sidebar,
  /if \(tab === "game"\)\s*scheduleBackgroundPreload\("chat-surface:game", \(\) => preloadChatSurface\("game"\), 0\)/u,
  "picking the Game tab moves the Game surface up to tier 0",
);
assert.match(
  sidebar,
  /onPointerDown=\{\(\) => \{\s*\/\/[^\n]*\n\s*void preloadChatSurface\(chat\.mode\);/u,
  "a tap on a chat row starts its surface's code (touch has no hover)",
);

const surface = read("components/game/GameSurface.tsx");
for (const name of ["GameCharacterSheet", "GameRulesetPartySheet", "GameInventory", "WeatherEffects"]) {
  assert.match(
    surface,
    new RegExp(`const ${name} = lazy\\(`, "u"),
    `${name} loads when it shows, not with the surface`,
  );
  assert.doesNotMatch(
    surface,
    new RegExp(`^import \\{[^}]*\\b${name}\\b[^}]*\\} from`, "mu"),
    `GameSurface does not import ${name} statically`,
  );
}
assert.doesNotMatch(surface, /from "\.\/GameRulesetSheet"/u, "GameSurface does not pull the ruleset sheet in");
assert.match(
  surface,
  /from "\.\.\/\.\.\/lib\/game-sheet-refusals"/u,
  "refused sheet commands come from their own module",
);

const { describeRefusedSheetCommands } = await import("../../../packages/client/src/lib/game-sheet-refusals.js");
const t = ((key: string, options?: Record<string, string>) =>
  options ? `${key}(${Object.values(options).join("|")})` : key) as never;
assert.equal(describeRefusedSheetCommands("No tags here.", t), null, "a turn with no refused command says nothing");

const editor = read("components/characters/CharacterEditor.tsx");
assert.match(
  editor,
  /<LazyEditorSection key=\{`images:\$\{characterId\}`\} id="images" holds=\{CARD_IMAGES_SUBSECTION_IDS\}>/u,
  "the character editor's Images section loads as it nears the view",
);
const sections = read("hooks/use-editor-sections.ts");
assert.match(sections, /\[data-editor-holds~=/u, "a jump to Sprites or Gallery still finds them while Images waits");

const drawer = read("features/chat-settings/ChatSettingsDrawer.tsx");
for (const name of [
  "ChatBranchesPanel",
  "AgentActivitySection",
  "RoleplayRulesetSettings",
  "ActiveChatBackgroundPicker",
  "LocationBackgroundPins",
  "MakeBackgroundVersion",
  "CharacterOnboardingModal",
  "SummariesEditorModal",
  "MemoryRecallMemoriesModal",
  "MultiplayerPlayersSection",
]) {
  assert.match(drawer, new RegExp(`const ${name} = lazy\\(`, "u"), `Chat settings loads ${name} when it shows`);
  assert.doesNotMatch(
    drawer,
    new RegExp(`^import \\{[^}]*\\b${name}\\b[^}]*\\} from`, "mu"),
    `Chat settings does not import ${name} statically`,
  );
}
const memory = read("features/chat-settings/sections/MemoryRecallSection.tsx");
assert.match(
  memory,
  /const AdvancedMemorySettings = lazy\(/u,
  "Advanced Memory's settings load with Memory Recall's body",
);
const profiles = read("features/chat-settings/sections/SettingsProfilesSection.tsx");
assert.match(profiles, /const ChatProfileBuilder = lazy\(/u, "the profile builder loads when it first opens");

console.log("Chat settings, setup and Game code load before the tap, and on-demand panels load when they show.");
