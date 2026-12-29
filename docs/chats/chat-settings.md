# Chat Settings Overview

**Chat Settings** is the panel of options for the chat you have open: its model, characters, agents, search, summaries, branches and gallery. Most settings belong to that chat only.

## Opening Chat Settings

1. Open a chat.
2. Tap the **Chat Settings** button (the sliders icon). A panel opens. On a phone, **Help** (the **?**) shows a guide to the icons.
3. Tap a section's title to open it. Tap the title again to fold it away.

Chat Settings opens by itself when you create a chat. To close it, tap its **X** or the sliders button again.

On a phone, the button floats over the chat and you can drag it anywhere. To put it in the top bar instead, next to the **More** button, turn on **Chat Settings in the top bar** in **Settings → Appearance → App Style**.

On a computer, the sliders button starts at the top right of the chat. With the Tracker Panel shown on the right, it starts left of that panel. The Tracker Panel is a side panel in Roleplay that shows what agents (helpers that run alongside replies) track, such as characters in the scene.

You can drag the sliders button to a better spot. It snaps into line with nearby chat buttons as you drag. On a computer, hold <kbd>Alt</kbd> to place it freely. Each chat remembers the position. A small dot on the button means agents are working. In a Roleplay chat with Advanced Memory Recall, a steady dot in the other corner means some scene memories need attention. See [Fixing memory problems](../agents/advanced-memory.md#fixing-memory-problems).

The first time you open a chat, a short video shows how to arrange buttons and windows. Click **Got it**. The video stays dismissed in your other chats and after a refresh. To keep the layout tips hidden in one chat, click the **X** beside them (**Hide these tips for this chat**).

## Find a setting

The search field at the top of Chat Settings finds sections and the settings inside them, even in sections that are closed.

1. Type a few words in **Search settings…**, such as `recollections`.
2. Pick a result. Under each one you see the section it is in.

What you see: the section opens, Chat Settings scrolls to the setting, and an outline marks it for a moment. If the setting is hidden because a switch is off, the outline marks that switch, and a note says which switch to turn on. Searching never changes a setting.

With a keyboard, press <kbd>↓</kbd> to reach the results and <kbd>Enter</kbd> to pick one. <kbd>Esc</kbd> clears the search.

## Keep sections in Quick Access

1. Click the pin beside a section's name, such as **Pin Translation to Quick Access**.
2. The section shows as a button under the search field. Click it to open that section.

To change the order or take a section off, click **Edit** beside the buttons, then use the arrows or the **X**. Click **Done** when you finish. Quick Access is saved with your other settings, so it stays after a refresh. Each chat shows only the pinned sections it has.

## The sections at a glance

Which sections you see depends on the chat mode. The **Impersonate** section is in [Guided Generation and Impersonate](guided-and-impersonate.md).

- Settings profile bar: Applies or saves a bundle of chat settings. See [Settings Profiles](settings-profiles.md). (Conversation, Roleplay.)
- **Search messages**: Finds messages by words, or by `#` and a message number. Its **Bookmarks** and **Trash** tabs list bookmarked and deleted messages. (Not Game.)
- **Chat Name**: The name in your chat list. Click it to rename. The name is never sent to the model.
- **Chat Branches**: Switch, rename, export and import branches. See [Chat Branches](branches.md).
- **Connection**: Which model answers in this chat. See below.
- **Card Field Alternatives**: Picks an alternative version of a card field for this chat. See [Use an alternative field in selected chats](../characters/creating-and-editing-characters.md#use-an-alternative-field-in-selected-chats).
- **Prompt Preset**: The saved prompt structure for this chat. In a game, it also holds the story style, violence, content boundaries and rating guidelines. See [Change them during a game](../game/story-settings.md#change-them-during-a-game).
- **Preset Variables**: The choices for the prompt preset's variables in this chat. See [Preset Variables](../prompts/preset-variables.md). (Roleplay, when the preset has variables.)
- **Advanced Parameters**: Overrides generation settings such as temperature for this chat. See [Generation Parameters](../prompts/generation-parameters.md).
- **Persona**: Who you play. See [Choosing Your Persona in a Chat](../characters/choosing-your-persona.md). (Conversation, Roleplay.)
- **Characters**: The characters in the chat. (Conversation, Roleplay.)
- **Wardrobe**: The outfit and Form each character and your persona wear in this chat. Each item's menu shows its description. If you pick no outfit, the character wears the card's default outfit and the menu reads **Default (name)**. Pick **None** to remove it. A Form with its own text also removes the default outfit. The default outfit is also listed by its name. If you pick it by name, it is applied as a full outfit, with its reminder after the chat history, on top of any Form. The expand button next to a worn item shows it in full, and **Edit in card** opens the card at that item. See [Wardrobe: Outfits and Transformations](../characters/wardrobe.md#wear-an-item-in-a-chat). (Shown only when a card in the chat has a wardrobe.)
- **Ruleset**: Plays the chat by a tabletop ruleset, with dice checks and character sheets. See [Roleplay: Playing by a Ruleset](../roleplay/rulesets.md). (Roleplay.)
- **Party**: Replaces **Persona** and **Characters** in one place. (Game.)
- **Group Chat**: Who speaks in a group. See [Group Chats](group-chats.md). (Chats with more than one character.)
- **Chat scenario override**: Gives this chat its own scenario in place of the character's. See [Chat scenario override](group-chats.md#chat-scenario-override-roleplay). (Roleplay with one character. In a group, the box is in **Group Chat**.)
- **Scoped Regex Scripts**: Per-chat control for regex scripts that belong to a character. See [Regex Scripts](../extending/regex-scripts.md#the-per-chat-scoped-regex-scripts-setting). (Shown only when a chat character has scoped scripts.)
- **Chat Variables**: Named text you reuse with `{{name}}`. See below.
- **Connected Chats**: Links a chat to another. See [Connected Chats](connected-chats.md).
- **Lorebooks**: Attaches world facts. See [Lorebooks Overview](../lorebooks/overview.md).
- **Chat Summary**: Reviews and creates summaries. See [Memory Recall and Chat Summaries](../agents/memory.md#chat-summary-roleplay). (Where summaries apply.)
- **Active Context**: Shows the lorebooks, Chat Summary entries and other context active in this chat. See [Token Budgets and Recursion](../lorebooks/token-budgets.md#seeing-skipped-entries-in-active-context) and [See which summaries a reply used](../agents/memory.md#see-which-summaries-a-reply-used).
- **Agents**: Turns on helpers. See [Agents: AI Helpers for Your Chats](../agents/agents-overview.md).
- **Agent activity**: Shows what agents did. Re-run trackers, retry or stop agents, clear trackers. See [Agent activity](../roleplay/getting-started.md#agent-activity). (Roleplay, with agents or Advanced Memory on.)
- **Author's Notes**: A note the model reads every turn. See [Author's Notes](../roleplay/getting-started.md#authors-notes). (Roleplay.)
- **Background**: The chat's background picture. (Roleplay, Game.)
- **Gallery**: The chat's images and videos. See [Scene Backgrounds and the Gallery](../media/scene-backgrounds.md).
- **Widgets**: Which HUD widgets show in the game. (Game.)
- **Combat Style** and **Icon packs**: How fights play out, and the artwork used for this game's icons. (Game.)
- **Scene Instructions**: The instructions of a scene chat. See [Scenes: Branching a Roleplay](../roleplay/scenes.md). (Scene chats.)
- **Impersonate**: Settings for the `/impersonate` command. (Roleplay.)
- **Memory Recall**: Remembers earlier parts of the chat. See [Memory Recall and Chat Summaries](../agents/memory.md). (Not in the Lite version.)
- **Function Calling**: Lets the model use tools (functions) in this chat.
- **Translation**: Automatic message translation. See [Message Translation](../integrations/message-translation.md).

Conversation chats also have Autonomous Messaging (characters message you first), Commands (actions characters take on their own) and **Automatic Summarization**. They are covered in [Conversation Mode: Getting Started](../conversation/getting-started.md).

## Choose the model for a chat

The **Connection** section picks the model that answers in this chat. A pick changes only this chat.

1. Open **Chat Settings** and the **Connection** section.
2. Tap the **Model** field. It shows the current model.
3. Check whether it says the chat follows **Main**. Main is the default model you set in **Connections**.
4. Pick a model. The chooser is the same as the model button in the chat input. The current model is at the top when the screen has room for it, with starred and recent models below. Search across models and accounts, or click an account to see its models. A long list starts folded behind **Browse all N models**.

**Follow Main** clears the chat's own choice, so the chat changes when you change Main. **Shuffle** picks a different model from your pool for each reply. See [Shuffle](../connections/organizing-connections.md#shuffle). If an account needs a key or is turned off, picking its model takes you to where you can fix it. To add an account, see [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

## Use chat variables

A chat variable is a name for a piece of text. For example, add `char1` with the value `Mary`, then write `{{char1}} walks in.` in a message. The model reads "Mary walks in."

1. Open **Chat Settings** and the **Chat Variables** section.
2. Tap **Add variable**, then fill in the row's **name** and **value**.
3. Press <kbd>Enter</kbd> or click outside the field to save. The trash button removes a variable.

Your message still shows the tag you typed. Only the model sees the value. For the naming rules and how variables work with `{{setvar}}`, see [Chat variables](../prompts/macros.md#chat-variables).

With many variables, click **Search and edit all in the State Editor**. It lists every variable so you can search, edit, paste many as JSON and review changes before saving. See [The State Editor](../roleplay/hud-and-trackers.md#the-state-editor).

## Settings profiles

A settings profile is a saved bundle of chat settings you can apply to other chats. The profile bar sits at the top of the panel and is not shown in Game. Saving, applying, importing, exporting and choosing a default are in [Settings Profiles](settings-profiles.md).

## Help, trackers and Reset View

These buttons are in the title bar.

- **Help** (the **?**) shows labels that explain the chat's controls. On a phone it closes Chat Settings first. To hide it, turn off **Settings → General → App Behavior → Chat Help button**.
- **Reset View** (the circular arrow) asks you to confirm, then restores this chat's starting layout. See [Each chat keeps its own layout](windows-and-layouts.md#each-chat-keeps-its-own-layout).
- **Favorite layout** (the star) saves this arrangement for new chats. See [Choose a layout for new chats](windows-and-layouts.md#choose-a-layout-for-new-chats).
- **Tracker Panel** (the die) turns the panel on or off in a Roleplay chat that uses agents or Advanced Memory. On a computer it opens beside the chat. On a phone or tablet, a movable button opens it. It also changes the Tracker Panel preference in **Settings → Appearance**.

When the Tracker Panel is not shown, desktop trackers use the [Trackers window](../roleplay/hud-and-trackers.md#the-trackers-window). With little room beside your messages, it starts as a small **Trackers** button. Use the die to show the Tracker Panel again.

## Windows and layouts

<a id="popping-a-section-out-into-its-own-window"></a>
<a id="control-windows-and-their-buttons"></a>
<a id="choosing-a-layout-for-new-chats"></a>
<a id="moving-pinning-and-locking-the-window"></a>
<a id="each-chat-keeps-its-own-window-layout"></a>
<a id="the-phones-chat-tools-menu"></a>
<a id="changing-how-chat-windows-look"></a>

On a computer, Chat Settings is a window you can [move, resize, pin and lock](windows-and-layouts.md#move-pin-and-lock-a-chat-window), and you can [pop any section out](windows-and-layouts.md#pop-a-section-out-into-its-own-window) into its own window. [Each chat remembers its layout](windows-and-layouts.md#each-chat-keeps-its-own-layout), and the star beside **Reset View** saves a [favorite layout for new chats](windows-and-layouts.md#choose-a-layout-for-new-chats). See [Windows, Panels and Layouts](windows-and-layouts.md), including [The phone's Chat tools menu](windows-and-layouts.md#the-phones-chat-tools-menu) and [Change how chat windows look](windows-and-layouts.md#change-how-chat-windows-look).

## Related guides

- [Windows, Panels and Layouts](windows-and-layouts.md): move, pin and pop out chat windows, and save a layout.
- [Settings Profiles](settings-profiles.md): save chat settings and apply them to other chats.
- [Chat Branches](branches.md): the **Chat Branches** section.
- [Group Chats and Group Conversations](group-chats.md): the **Group Chat** section.
- [Connecting a Conversation to a Roleplay or Game](connected-chats.md): the **Connected Chats** section.
