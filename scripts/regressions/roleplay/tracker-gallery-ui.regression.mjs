import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function readSource(relativePath) {
  return readFileSync(new URL(`../../../${relativePath}`, import.meta.url), "utf8");
}

const trackerSidebar = readSource("packages/client/src/features/tracker-panel/components/TrackerDataSidebar.tsx");
const inventoryTracker = readSource(
  "packages/client/src/features/tracker-panel/components/sections/InventoryTrackerPanel.tsx",
);
const trackerSectionControls = readSource(
  "packages/client/src/features/tracker-panel/components/controls/SectionControls.tsx",
);
const trackerSectionList = readSource("packages/client/src/features/tracker-panel/components/TrackerSectionList.tsx");
const roleplayHud = readSource("packages/client/src/components/chat/RoleplayHUD.tsx");
const trackerWindow = readSource("packages/client/src/components/chat/RoleplayTrackerWindow.tsx");
const chatToolbarControls = readSource("packages/client/src/components/chat/ChatToolbarControls.tsx");
const roleplayPanels = readSource("packages/client/src/components/chat/RoleplayHUDPanels.tsx");
const appShell = readSource("packages/client/src/components/layout/AppShell.tsx");
const trackerHeader = readSource("packages/client/src/features/tracker-panel/components/TrackerSidebarHeader.tsx");
const uiStore = readSource("packages/client/src/stores/ui.store.ts");
const chatGallery = readSource("packages/client/src/components/chat/ChatGallery.tsx");
const chatSettingsDrawer = readSource("packages/client/src/features/chat-settings/ChatSettingsDrawer.tsx");
const roleplayAgentsSection = readSource("packages/client/src/features/chat-settings/agents/RoleplayAgentsSection.tsx");
const agentSettingsRenderers = readSource(
  "packages/client/src/features/chat-settings/agents/agent-settings-renderers.tsx",
);
const roleplayAgentMenuIcon = readSource(
  "packages/client/src/features/chat-settings/agents/roleplay-agent-menu-icon.tsx",
);
const groupChatSection = readSource("packages/client/src/features/chat-settings/sections/GroupChatSection.tsx");
const connectedChatsSections = readSource(
  "packages/client/src/features/chat-settings/sections/ConnectedChatsSection.tsx",
);
const chatSidebar = readSource("packages/client/src/components/layout/ChatSidebar.tsx");
const homeBrowserHub = readSource("packages/client/src/components/chat/HomeBrowserHub.tsx");
const storyboardChatSettings = readSource(
  "packages/client/src/features/chat-settings/agents/StoryboardChatSettingsPanel.tsx",
);
const conversationView = readSource("packages/client/src/components/chat/ConversationView.tsx");
const agentSettingsControls = readSource("packages/client/src/components/chat/AgentSettingsControls.tsx");
const translationSection = readSource("packages/client/src/features/chat-settings/sections/TranslationSection.tsx");
const discordMirrorSection = readSource("packages/client/src/features/chat-settings/sections/DiscordMirrorSection.tsx");
const gameExtraPromptSection = readSource(
  "packages/client/src/features/chat-settings/sections/GameExtraPromptSection.tsx",
);
const gameWidgetEditor = readSource("packages/client/src/components/game/GameWidgetSetupEditor.tsx");
const gameVolumeMixer = readSource("packages/client/src/components/game/GameVolumeMixer.tsx");
const advancedParameters = readSource(
  "packages/client/src/features/chat-settings/sections/AdvancedParametersSection.tsx",
);
const globalStyles = readSource("packages/client/src/styles/globals.css");

assert.doesNotMatch(
  trackerSidebar,
  /className="block \[--tracker-profile-icon:var\(--marinara-chat-chrome-accent\)\]"/u,
  "downloadable Tracker Panel sections must inherit the shared neutral header icon color",
);
assert.match(
  trackerSidebar,
  /className="block"/u,
  "downloadable Tracker Panel sections must retain block display styling",
);
assert.match(
  trackerSidebar,
  /\[\.\.\.otherCapabilityTrackerPackages, \.\.\.beholderTrackerPackages\]/u,
  "Beholder must remain the final downloadable section in Tracker Panel",
);
assert.match(
  uiStore,
  /if \(inventoryIndex >= 0 && customIndex >= 0 && inventoryIndex > customIndex\)[\s\S]*order\.splice\(customIndex, 0, "inventory"\)/u,
  "persisted Tracker Panel orders must keep Inventory above Custom",
);
assert.match(
  appShell,
  /mari-tracker-panel[^"\n]*ring-\[var\(--marinara-app-accent-solid\)\]/u,
  "Tracker Panel frames must follow the live app accent",
);
// #7034: on a phone the Tracker Panel launches from a bubble like every other chat control's.
assert.match(
  readSource("packages/client/src/components/chat/TrackerPanelBubble.tsx"),
  /<WindowBubble[\s\S]*?icon=\{<TrackerPanelIcon/u,
  "the phone Tracker Panel launcher must reuse the shared bubble control",
);
assert.match(
  roleplayHud,
  /const HUD_ICON_BUTTON = getChatToolbarButtonClass\(\{ compact: true \}\)/u,
  "tracker widget controls must inherit the shared chat toolbar treatment",
);
assert.match(
  chatToolbarControls,
  /text-\[var\(--marinara-chat-chrome-button-text\)\]/u,
  "shared chat toolbar icons must inherit the configured chat chrome color",
);
assert.match(
  trackerHeader,
  /mari-accent-animated[^\n]*marinara-app-accent-solid/u,
  "the Tracker Panel header dice must follow the animated app accent",
);
assert.doesNotMatch(
  inventoryTracker,
  /className="\[--tracker-profile-icon:var\(--marinara-chat-chrome-accent\)\]"/u,
  "Inventory must inherit the same header icon color as other Tracker Panel sections",
);
assert.match(
  inventoryTracker,
  /"@container relative z-10 overflow-hidden", !plain && TRACKER_SECTION_SHELL_CLASS/u,
  "Inventory must retain the shared Tracker Panel section wrapper",
);
assert.match(trackerSectionControls, /TRACKER_SECTION_SHELL_CLASS =[\s\S]*border-b border-\[var\(--border\)\]/u);
assert.match(
  inventoryTracker,
  /mari-chrome-tag grid h-4 w-4[^\n]*place-items-center[^\n]*text-current/u,
  "Inventory delete controls must stay centered and inherit the item text color",
);
assert.match(
  trackerSectionList,
  /case "inventory":[\s\S]*?<InventoryTrackerPanel[\s\S]*?\n\s+deleteMode\n/u,
  "Inventory items must expose delete controls directly in Tracker Panel",
);
assert.match(
  roleplayHud,
  /className: compact \? CHAT_TOOLBAR_MOBILE_OVERFLOW_HEIGHT_CLASS : undefined/u,
  "downloadable tracker controls must receive the built-in mobile toolbar height",
);
assert.match(
  roleplayHud,
  /const hasWorldState =[\s\S]*?getChatToolbarButtonClass\([\s\S]*?hasWorldState \? "w-auto min-w-8 gap-1 px-2" : "group flex-col gap-0 overflow-hidden"[\s\S]*?!hasWorldState && !full \? \([\s\S]*?<MapPin/u,
  "World State must use the shared toolbar treatment and stay compact until it has generated content",
);
// Only the top bar dock (#10505) passes `full`; the floating button keeps the compact pin.
assert.match(
  roleplayHud,
  /export function WorldStateMiniature\(\{ display, full = false \}/u,
  "World State's miniature must default to the compact pin outside the top bar dock",
);
assert.match(
  roleplayHud,
  /function InventoryTrackerMiniature[\s\S]*?total > 0 \?[\s\S]*?<Backpack/u,
  "the Inventory miniature must only show its backpack while empty",
);
assert.match(
  trackerWindow,
  /<span className=\{TRACKER_MINIATURE_TILE\}>\s*<InventoryTrackerMiniature/u,
  "the Inventory miniature must sit in the shared toolbar tile in the Tracker window",
);
assert.match(
  roleplayPanels,
  /export function PersonaStatsPanel[\s\S]*NEUTRAL_PANEL_HEADER[\s\S]*PersonaStatusField/u,
  "Persona Stats must place Current Status below its panel header",
);
assert.match(
  roleplayPanels,
  /\{showPersona && \([\s\S]*personastatswidget\.personaStats[\s\S]*<PersonaStatusField/u,
  "the combined mobile panel must place Persona Stats above Current Status",
);
assert.doesNotMatch(
  roleplayPanels,
  /\{(?:characters|quests)\.length\}\)/u,
  "combined mobile Character and Quests headings must not append counts",
);
assert.doesNotMatch(
  roleplayPanels,
  /combinedplayerpanel\.customValue1/u,
  "the combined mobile Custom heading must not append a count",
);
assert.match(
  roleplayPanels,
  /capabilityProps=\{\{[\s\S]*?chatId,[\s\S]*?chatMode: "roleplay",[\s\S]*?mobileCompact: true,/u,
  "the combined mobile panel must request Memory Nag's fixed-open compact presentation",
);
assert.match(
  roleplayPanels,
  /<InventoryTrackerGridPanel[\s\S]*\n\s+plain\n/u,
  "the mobile Inventory section must use the same plain surface treatment as neighboring trackers",
);
assert.doesNotMatch(
  roleplayPanels,
  /ui\.chat\.customtrackerpanel\.customTrackerValue1/u,
  "the Custom HUD popover must not append a count to its title",
);
assert.match(chatGallery, /<SearchInput\b/u, "the shared Gallery search must reuse the standard chat field");
assert.match(
  roleplayAgentMenuIcon,
  /case "director":\s*return <Clapperboard/u,
  "Narrative Director must use a distinct clapperboard icon instead of the generic agent star",
);
assert.match(
  roleplayAgentMenuIcon,
  /case "expression":\s*return <VenetianMask/u,
  "Expression Engine must use a distinct theatre-mask icon in Chat settings",
);
assert.match(
  agentSettingsControls,
  /<div className="flex h-full flex-col gap-1">[\s\S]*?"flex-1 justify-between rounded-md/u,
  "paired agent setting toggles must stretch to the same height",
);
const agentMenuDescription = readSource("packages/client/src/features/chat-settings/agents/agent-menu-description.ts");
assert.match(
  agentMenuDescription,
  /function getActiveAgentMenuDescription/u,
  "active agent menus must strip package installation instructions from their descriptions",
);
assert.match(agentMenuDescription, /"Add the Agent in Chat settings"/u);
assert.match(agentMenuDescription, /"Enable it per chat from Chat settings"/u);
const lorebookKeeperSettings = readSource(
  "packages/client/src/features/chat-settings/agents/LorebookKeeperSettings.tsx",
);
assert.equal(
  (lorebookKeeperSettings.match(/!h-8 !min-h-8 w-full whitespace-nowrap !py-0/gu) ?? []).length,
  2,
  "Lorebook Keeper actions must share one explicit height",
);
assert.match(
  translationSection,
  /className="mari-chrome-field mt-0\.5 w-full !rounded-md px-3 py-2 text-xs"/u,
  "the shared Translation language field must use the canonical Chat settings input style",
);
assert.match(
  groupChatSection,
  /<SettingsSwitch\s+label=\{localizeUi\("ui\.chat\.chatsettingsdrawer\.addTurnToPrompt"\)\}/u,
  "Add turn to prompt must use the shared Settings toggle",
);
const memoryRecallSection = readSource("packages/client/src/features/chat-settings/sections/MemoryRecallSection.tsx");
const memoryRecallAccessButton =
  memoryRecallSection.match(/<button\b(?:(?!<button\b)[\s\S])*?accessMemoriesForThisChat[\s\S]*?<\/button>/u)?.[0] ??
  "";
assert.match(
  memoryRecallAccessButton,
  // ov-hit-y (the overhaul's taller touch target) may come first; SETTINGS_BUTTON_CLASS is the shared secondary
  // chrome control (QC panel 3, p9-07: one secondary look in Chat settings).
  /className=(?:"(?:ov-hit-y )?mari-chrome-control\b|\{cn\(SETTINGS_BUTTON_CLASS\b)/u,
  "Memory Recall access must retain the shared Chat settings control styling",
);
assert.match(memoryRecallAccessButton, /onClick=\{[\s\S]*?setMemoryView/u, "Memory Recall access must open its view");
assert.match(
  memoryRecallAccessButton,
  /aria-expanded=\{advancedMemoryEnabled \? memoryView === "advanced" : undefined\}/u,
  "Memory Recall access must expose its inline Advanced Memory disclosure state",
);
const noodleTimelineSwitch = connectedChatsSections.match(
  /<SettingsSwitch\b(?:(?!\/>)[\s\S])*?checked=\{noodleTimelineContextEnabled\}(?:(?!\/>)[\s\S])*?\/>/u,
)?.[0];
assert.ok(noodleTimelineSwitch, "the Noodle timeline setting must retain its shared switch");
assert.doesNotMatch(
  noodleTimelineSwitch,
  /disabled=\{updateMeta\.isPending\}/u,
  "unrelated metadata writes must not visually disable the Noodle timeline switch",
);
assert.equal(
  (storyboardChatSettings.match(/className="flex h-full flex-col gap-1"/gu) ?? []).length,
  2,
  "Storyboard slider and number cards must share equal-height wrappers",
);
assert.equal(
  (homeBrowserHub.match(/\? "min-w-\[6\.5rem\] flex-1 gap-1 px-2" : "w-9 flex-none gap-0 px-0"/gu) ?? []).length,
  3,
  "mobile Home tabs must expand only the active tab and collapse inactive tabs to icons",
);
assert.equal(
  (homeBrowserHub.match(/\|\| !mobileShell \? "block" : "hidden"/gu) ?? []).length,
  3,
  "inactive phone-shell Home tabs must hide their labels in both orientations while retaining desktop labels",
);
assert.equal(
  (advancedParameters.match(/<AgentSettingsActionButton/gu) ?? []).length,
  3,
  "Advanced Parameters retry, save, and reset actions must reuse the shared action button",
);
assert.doesNotMatch(
  chatSettingsDrawer,
  /mari-chat-option-switch[^\n]*groupTurnPromptEnabled/u,
  "Add turn to prompt must not restore the legacy custom toggle styling",
);
assert.match(
  chatSidebar,
  /mari-chrome-muted-badge flex shrink-0 items-center gap-0\.5/u,
  "chat-list branch counts must use the shared compact tag treatment",
);
assert.match(
  globalStyles,
  /\.mari-chrome-tag\s*\{\s*border-radius: 0\.625rem;/u,
  "the shared compact tag class must own the same softly rounded geometry as library tags",
);
assert.match(
  conversationView,
  /data-conversation-header-identity[\s\S]*?<ConversationPresenceCard[\s\S]*?data-chat-help="call"[\s\S]*?<\/div>/u,
  // #7034: the right action cluster is gone (Chat Settings is in the topbar, the rest are bubbles); Calls stays.
  "the Conversation call launcher must sit beside the character or group identity in the header",
);
for (const source of [chatSettingsDrawer, roleplayAgentsSection, agentSettingsRenderers]) {
  assert.doesNotMatch(
    source,
    /SettingsSwitchTrack/u,
    "Chat settings must use the shared SettingsSwitch instead of rebuilding toggle tracks",
  );
}
assert.match(
  discordMirrorSection,
  /discordMirror[\s\S]*mari-chrome-field/u,
  "Discord Mirror must label and reuse the canonical shared input field",
);
assert.match(
  gameExtraPromptSection,
  /extraInstructions[\s\S]*<MacroTextarea/u,
  "Game Extra Instructions must use the shared expandable macro field",
);
assert.match(
  roleplayAgentsSection,
  /campaignArtStyle[\s\S]*<MacroTextarea[\s\S]*sceneImageInstructions[\s\S]*<MacroTextarea/u,
  "Game Illustrator prompt fields must use shared expandable macro fields",
);
assert.match(
  gameWidgetEditor,
  /<AgentSettingsActionButton[\s\S]*addWidget/u,
  "Game widget creation must use the shared agent action button",
);
assert.doesNotMatch(
  gameVolumeMixer,
  /(?:red|destructive)/u,
  "the muted Game volume control must not use a hard-coded warning color",
);

process.stdout.write("Tracker and Gallery UI regression passed\n");
