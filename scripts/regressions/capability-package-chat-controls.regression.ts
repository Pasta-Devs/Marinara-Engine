// Package integration controls live with their package: a chat or character control for Noodle or
// Slurp only shows while that package is installed and active, and package prompt context receives
// the preset's wrap format so its block matches the prompt around it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

const drawer = read("packages/client/src/features/chat-settings/ChatSettingsDrawer.tsx");
const roleplayAgents = read("packages/client/src/features/chat-settings/agents/RoleplayAgentsSection.tsx");
const agentRenderers = read("packages/client/src/features/chat-settings/agents/agent-settings-renderers.tsx");
const connectedChats = read("packages/client/src/features/chat-settings/sections/ConnectedChatsSection.tsx");
const convoFields = read("packages/client/src/components/characters/ConvoProfileFields.tsx");
const characterEditor = read("packages/client/src/components/characters/CharacterEditor.tsx");
const homeBrowserHub = read("packages/client/src/components/chat/HomeBrowserHub.tsx");
const promptContext = read("packages/server/src/services/capability-packages/capability-prompt-context.service.ts");
const chatsRoutes = read("packages/server/src/routes/chats.routes.ts");
const english = JSON.parse(read("packages/client/src/localization/locales/en.json")) as Record<string, string>;

// Chat settings: each package's toggle is gated on that package. The drawer passes the install checks to the
// Connected chats section, which every chat mode shares and which renders the toggles.
assert.match(drawer, /noodleInstalled=\{isCapabilityPackageAvailable\(installedCapabilities, "noodle"\)\}/u);
assert.match(drawer, /slurp2Installed=\{isCapabilityPackageAvailable\(installedCapabilities, "slurp2"\)\}/u);
assert.match(connectedChats, /\{noodleInstalled && \(\s*<SettingsSwitch[\s\S]*?noodleTimelineContextEnabled: checked/u);
assert.match(connectedChats, /\{slurp2Installed && \(\s*<SettingsSwitch[\s\S]*?slurp2ActivityContextEnabled: checked/u);
for (const source of [drawer, roleplayAgents, agentRenderers, connectedChats]) {
  assert.doesNotMatch(source, /renderNoodleTimelineContextToggle/u, "no render site may bypass the install gate");
}
for (const gate of [/\{noodleInstalled && \(/gu, /\{slurp2Installed && \(/gu]) {
  assert.equal(connectedChats.match(gate)?.length, 1, "one gated toggle each, shared by every chat mode");
}
// Slurp activity is opt-in per chat.
assert.match(connectedChats, /const slurp2ActivityContextEnabled = metadata\.slurp2ActivityContextEnabled === true;/u);
assert.ok(english["ui.chat.chatsettingsdrawer.allowSlurpActivity"]);
assert.ok(english["ui.chat.chatsettingsdrawer.allowSlurpActivityDescription"]);
assert.match(chatsRoutes, /typeof incoming\.slurp2ActivityContextEnabled !== "boolean"/u);

// Character editor: the image instructions stay, as Selfie instructions in the Images tab (#9191, no longer on
// Convo); the Noodle checkbox moved into Noodle's own profile editor.
assert.match(
  characterEditor,
  /instructions=\{\s*<SelfieInstructionsField[\s\S]*?updateExtension\("conversationImageInstructions", value\)/u,
);
assert.doesNotMatch(convoFields, /ImageInstructions/u);
assert.doesNotMatch(convoFields, /onApplyImageInstructionsToNoodleChange/u);
assert.doesNotMatch(characterEditor, /applyConversationImageInstructionsToNoodle/u);
// Capability API 1.67: the browser view can open a character in the editor, on a tab.
assert.match(
  homeBrowserHub,
  /openCharacter: \(characterId: string, options\?: \{ tab\?: string \}\) => \{[\s\S]*?openCharacterDetail\(characterId, \{\s*initialTab:/u,
);
// Capability API 1.386: it can open a connection in the editor. The desktop shell unmounts Home while an
// editor is open, so the store remembers the Home tab and Home remounts on it when the editor closes.
assert.match(
  homeBrowserHub,
  /openConnection: \(connectionId: string\) => \{\s*if \(typeof connectionId !== "string" \|\| !connectionId\) return;[\s\S]*?\.openConnectionDetail\(connectionId\);/u,
);
// The overhaul shows each app as a top-bar tab kept in its own store; the old Home strip keeps the UI store's tab.
// Both live outside Home, so either survives Home unmounting under an editor.
assert.match(homeBrowserHub, /const localActiveTab = useUIStore\(\(state\) => state\.homeTab\);/u);
assert.match(homeBrowserHub, /const overhaulApp = useOverhaulStore\(\(state\) => state\.activeApp\);/u);
assert.match(homeBrowserHub, /const activeTab = overhaulActive \? \(overhaulApp \?\? "home"\) : localActiveTab;/u);
// Back (browser or hardware) closes through closeTopMainSurface, which leaves every editor on the surface it came from.
assert.match(
  read("packages/client/src/lib/back-layers.ts"),
  // On a phone, closing the last thing opened from the Library list also slides that list back (closeThenLibraryList).
  /function requestCloseDetails\(\) \{\s*return requestSurfaceClose\(\(\) =>\s*(?:closeThenLibraryList\(\(\) =>\s*)?useUIStore\.getState\(\)\.closeTopMainSurface\(\)\)?\);/u,
);
const storage = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  },
});
const { useUIStore, pickPersistedUIState } = await import("../../packages/client/src/stores/ui.store.js");
const ui = () => useUIStore.getState();
// Opening and closing editors from a package tab never moves the remembered Home tab.
ui().setHomeTab("story-writer");
ui().openConnectionDetail("connection-1");
assert.equal(ui().connectionDetailId, "connection-1");
assert.equal(ui().homeRequest, null, "nothing is queued while the editor is open");
ui().closeConnectionDetail();
assert.equal(ui().homeTab, "story-writer", "closing the connection editor leaves the tab");
assert.equal(ui().homeRequest, null);
const persisted = pickPersistedUIState(ui());
assert.ok(!("homeRequest" in persisted), "a Home request is never saved");
assert.ok(!("homeTab" in persisted), "nor is the Home tab");

// Package prompt context carries the wrap format.
assert.match(promptContext, /wrapFormat\?: "xml" \| "markdown" \| "none";/u);
// The actual contributor inputs are exercised through generation and preview in
// capability-prompt-preview.regression.ts, independent of the collector's file or call shape.

console.log("capability package chat controls regression passed");
