# Chat Settings Overview

**Chat settings** is the panel of options for the chat you have open: its model, characters, agents, search, summaries, branches and gallery. Most settings belong to that chat only.

## Opening Chat settings

Open a chat, then click **Chat settings** at the top right. On a phone, or a tablet held upright, tap the sliders icon at the top right. How the sections open depends on the screen:

- **Computer, or a tablet turned sideways**: Chat settings opens as a panel on the right of the chat, next to the sidebar. On a smaller window where that would leave your messages under 560 pixels (such as 1280 pixels with the sidebar at its usual width), the sidebar steps aside while Chat settings is open. It comes back when you close Chat settings, make it a window, or widen the window. Press **Library** to bring it back sooner. Click a section's title to open it, and click it again to fold it away. **Edit** at the top lets you reorder, hide or pop out sections, and pick a chat setup. Click **Done** when you finish. **X** closes the panel.
- **Phone, or a tablet held upright**: a sheet opens (from the bottom on a phone; on a tablet, a full-height sheet on the right that keeps its size as you move between pages) with the most used rows (**Connection**, **Prompt preset**, **Persona**, **Lorebooks**), switches for **Agents**, **Tracker panel** and **Translate**, and **All settings**. **All settings** lists every section in groups: **Model**, **People**, **Memory**, **Agents and tools**, **Appearance**, **Writing** and **This chat**. Tap a row to open that section as its own page, and tap the back arrow to return.

Chat settings does not open by itself when you create a chat. After the first reply in your first chat, once you have stopped typing and tapping for a few seconds, a small tip points at **Chat settings**; click **Got it**. If you open Chat settings first, the tip never shows. Each chat mode has a help overlay that numbers the parts of the chat and explains the icons under messages. Open it from Chat settings: on a computer, click **⋯**, then **What's on this screen?**; on a phone or tablet, tap **All settings**, then **What's on this screen?** at the end of the list. Click or tap anywhere to close it. **Remove from Chat settings**, at the bottom of the overlay, takes **What's on this screen?** out of Chat settings. See [Help for each chat mode](../home/tutorial.md#help-for-each-chat-mode).

In the classic layout, Chat settings opens from a sliders button inside the chat. You can drag that button to a better spot, and each chat remembers its position. A small dot on it means agents are working. In a Roleplay chat with Advanced memory recall, a steady dot in the other corner means some scene memories need attention. See [Fixing memory problems](../agents/memory.md#fixing-memory-problems).

## Finding a setting

Type in **Find a setting** at the top of Chat settings. The section list makes way for the results: sections first, then the settings inside them. Each result says where it lives and, on a computer, its current value (On, Off, the chosen model).

- Use the arrow keys and <kbd>Enter</kbd>, or click a result. Chat settings opens that section, scrolls to the setting and outlines it.
- A setting that only shows when another switch is on says **Hidden**. Picking it outlines that switch, with a note naming the setting it reveals.
- A section you hid in **Edit** is still found. It says **Hidden in Edit**, and picking it shows the section until you close Chat settings.
- <kbd>Esc</kbd> clears the search and brings the sections back where you left them. On a computer, <kbd>/</kbd> moves to the field while Chat settings has the keyboard.
- Searching never changes a setting.

While a chat is open, [Search](../home/search.md) (<kbd>Ctrl</kbd>+<kbd>K</kbd>) lists matches under **This chat's settings**. Pick one to open Chat settings on it.

On a phone or tablet, the field is at the top of the Quick page and **All settings**. A result opens that section's page.

## Quick: your pinned sections

Pin the sections you use most so they are one tap away.

- **Pin a section:** On a computer, point at a section's title and click the pin beside it. On a phone or tablet, open the section's page and tap the pin in its header, beside the close button. In **Edit**, each row has a pin beside the eye.
- **Phone and tablet:** the Quick page shows your pinned sections, then the **Agents**, **Tracker panel** and **Translate** switches and **All settings**. It starts with Connection, Prompt preset, Persona and Lorebooks.
- **Computer:** switch between **Quick** and **All** beside the search field. Quick shows only your pinned sections, then the same **Agents**, **Tracker panel** and **Translate** switches as on a phone, with **All settings** at the end. All is the default.
- **Order:** drag sections in **Edit**. Quick follows the same order.

Pins are kept per chat mode, like Edit's order and hidden sections. **Reset view** puts the starting pins back too.

## The sections at a glance

Which sections you see depends on the chat mode. The **Impersonate** section is in [Guided Generation and Impersonate](guided-and-impersonate.md).

- Chat setup: Applies or saves a bundle of chat settings. On a computer it is under **Edit**. See [Chat Setups](settings-profiles.md). (Conversation, Roleplay.)
- **Search messages**: Finds messages by words, or by `#` and a message number. Its **Bookmarks** and **Trash** tabs list bookmarked and deleted messages. (Not Game.)
- **Chat name**: The name in your chat list. Click it to rename. The name is never sent to the model.
- **Chat branches**: Switch, rename, export and import branches. See [Chat Branches](branches.md).
- **Connection**: Which model answers in this chat. See below.
- **Card field alternatives**: Picks an alternative version of a card field for this chat. See [Use an alternate field in selected chats](../characters/creating-and-editing-characters.md#use-an-alternate-field-in-selected-chats).
- **Prompt preset**: The saved prompt structure for this chat. In a game, it also holds the story style, violence, content boundaries and rating guidelines. See [Change them during a game](../game/story-settings.md#change-them-during-a-game).
- **Preset variables**: The choices for the prompt preset's variables in this chat. See [Preset Variables](../prompts/preset-variables.md). (Roleplay, when the preset has variables.)
- **Advanced parameters**: Overrides generation settings such as temperature for this chat. See [Generation Parameters](../prompts/generation-parameters.md).
- **Persona**: Who you play. See [Choosing Your Persona in a Chat](../characters/choosing-your-persona.md). (Conversation, Roleplay.)
- **Characters**: The characters in the chat. (Conversation, Roleplay.)
- **Wardrobe**: The outfit and Form each character and your persona wear in this chat. Each item's menu shows its description. If you pick no outfit, the character wears the card's default outfit and the menu reads **Default (name)**. Pick **None** to remove it. A Form with its own text also removes the default outfit. The default outfit is also listed by its name. If you pick it by name, it is applied as a full outfit, with its reminder after the chat history, on top of any Form. The expand button next to a worn item shows it in full, and **Edit in card** opens the card at that item. See [Wardrobe: Outfits and Transformations](../characters/wardrobe.md#wear-an-item-in-a-chat). (Shown only when a card in the chat has a wardrobe.)
- **Ruleset**: Plays the chat by a tabletop ruleset, with dice checks and character sheets. See [Roleplay: Playing by a Ruleset](../roleplay/rulesets.md). (Roleplay.)
- **Party**: Replaces **Persona** and **Characters** in one place. (Game.)
- **Group chat**: Who speaks in a group. See [Group chats](group-chats.md). (Chats with more than one character.)
- **Chat scenario override**: Gives this chat its own scenario in place of the character's. See [Chat scenario override](group-chats.md#chat-scenario-override-roleplay). (Roleplay with one character. In a group, the box is in **Group chat**.)
- **Scoped regex scripts**: Per-chat control for regex scripts that belong to a character. See [Regex Scripts](../extending/regex-scripts.md#the-per-chat-scoped-regex-scripts-setting). (Shown only when a chat character has scoped scripts.)
- **Chat variables**: Named text you reuse with `{{name}}`. See below.
- **Connected chats**: Links a chat to another. See [Connected chats](connected-chats.md).
- **Lorebooks**: Attaches world facts. See [Lorebooks Overview](../lorebooks/overview.md).
- **Summaries**: Reviews and creates summaries. See [Memory Recall and Chat Summaries](../agents/memory.md#summaries-in-roleplay). (Where summaries apply.)
- **Active context**: Shows the lorebooks, chat summary entries and other context active in this chat. See [Token Budgets and Recursion](../lorebooks/token-budgets.md#seeing-skipped-entries-in-active-context) and [See which summaries a reply used](../agents/memory.md#see-which-summaries-a-reply-used).
- **Agents**: Turns on helpers. See [Agents: AI Helpers for Your Chats](../agents/agents-overview.md).
- **Agent activity**: Shows what agents did. Re-run trackers, retry or stop agents, clear trackers. See [Agent activity](../roleplay/getting-started.md#agent-activity). (Roleplay, with agents or advanced memory on.)
- **Author's notes**: A note the model reads every turn. See [Author's notes](../roleplay/getting-started.md#authors-notes). (Roleplay.)
- **Background**: The chat's background picture. In Roleplay it also has **Weather effect**, which starts rain, snow and other weather by hand. (Roleplay, Game.)
- **Gallery**: The chat's images and videos. See [The Chat Gallery](chat-gallery.md).
- **Widgets**: Which HUD widgets show in the game. (Game.)
- **Combat style** and **Icon packs**: How fights play out, and the artwork used for this game's icons. (Game.)
- **Scene instructions**: The instructions of a scene chat. See [Scenes: Branching a Roleplay](../roleplay/scenes.md). (Scene chats.)
- **Impersonate**: Settings for the `/impersonate` command. (Roleplay.)
- **Memory recall**: Remembers earlier parts of the chat. See [Memory Recall and Chat Summaries](../agents/memory.md). (Not in the Lite version.)
- **Function calling**: Lets the model use tools (functions) in this chat.
- **Translation**: Automatic message translation. See [Message Translation](../integrations/message-translation.md).
- **Usage**: The tokens this chat used, and the cost where the service reports one. See [See what a chat used](#see-what-a-chat-used).

Conversation chats also have autonomous messaging (characters message you first), Commands (actions characters take on their own) and **Automatic summarization**. They are covered in [Conversation Mode: Getting Started](../conversation/getting-started.md).

## Choose the model for a chat

The **Connection** section picks the model that answers in this chat. A pick changes only this chat.

1. Open **Chat settings** and the **Connection** section.
2. Tap the **Model** field. It shows the current model.
3. Check whether it says the chat follows **Main**. Main is the default model you set in **Connections**.
4. Pick a model. The chooser is the same as the model button in the chat input. The current model stays at the top, with recent and starred models below, grouped by connection. Search across models and connections, or use **Browse** to open one connection's catalog.

**Same as Main** clears the chat's own choice, so the chat changes when you change Main. **Shuffle** picks a different model from your pool for each reply. See [Shuffle](../connections/organizing-connections.md#shuffle). If a connection needs a key or is off, its model leads to the repair action. To add a connection, see [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

## See what a chat used

The **Usage** section, at the end of Chat settings, adds up the tokens this chat used. A token is a small piece of text, about three quarters of a word, and it is what most services bill by. Search for "tokens", "cost" or "usage" to jump to it.

| Line | What it counts |
| --- | --- |
| **New input** | Prompt tokens the service read fresh, including tokens it wrote to its prompt cache. |
| **Cached input** | Prompt tokens read from the service's prompt cache. These are usually billed for less. |
| **Output** | The replies' tokens, including hidden reasoning. |
| **Agents** | Tokens that agents and the Game tool planner used for this chat. |
| **Total** | All of the above, with the number of replies counted. |
| **Cost** | Shows only when a service reported what a call cost, such as OpenRouter. |

- Every saved reply counts, including swipes you regenerated, because each one was a paid request.
- The counts come from what the service reported for each reply. A reply that reported no token counts, and a message you deleted, are not counted.
- Marinara never estimates a price. When some calls reported a cost and others did not (agents never do), the note under **Cost** says the cost covers only the calls that reported one.

## Use chat variables

A chat variable is a name for a piece of text. For example, add `char1` with the value `Mary`, then write `{{char1}} walks in.` in a message. The model reads "Mary walks in."

1. Open **Chat settings** and the **Chat variables** section.
2. Tap **Add variable**, then fill in the row's **name** and **value**.
3. Press <kbd>Enter</kbd> or click outside the field to save. The trash button removes a variable.

Your message still shows the tag you typed. Only the model sees the value. For the naming rules and how variables work with `{{setvar}}`, see [Chat variables](../prompts/macros.md#chat-variables).

With many variables, click **Search and edit all in the State editor**. It lists every variable so you can search, edit, paste many as JSON and review changes before saving. See [The State editor](../roleplay/hud-and-trackers.md#the-state-editor).

## Chat setups

A chat setup is a saved bundle of chat settings you can apply to other chats. On a computer, the chat setup bar is under **Edit** at the top of the panel. It is not shown in Game. Saving, applying, importing, exporting and choosing a default are in [Chat Setups](settings-profiles.md).

## Help, trackers and Reset view

These buttons are in the title bar.

- **What's on this screen?** (in the **⋯** menu; on a phone or tablet, at the end of **All settings**) shows labels that explain the chat's controls. On a phone or tablet it closes Chat settings first. To remove it, turn off **Settings → General → Confirmations & help → Show chat help in Chat settings**. In the classic layout it is the **?** button in the title bar.
- **Reset view** (the circular arrow) asks you to confirm, then restores this chat's starting layout. See [Each chat keeps its own layout](windows-and-layouts.md#each-chat-keeps-its-own-layout).
- **Favorite layout** (the pin) saves this arrangement for new chats. See [Choose a layout for new chats](windows-and-layouts.md#choose-a-layout-for-new-chats).
- **Tracker panel** (the die) turns the panel on or off in a Roleplay chat that uses agents or advanced memory. It is in the title bar whether Chat settings is docked or floating. The **Tracker panel** switch in the **Quick** view (next to **Agents** and **Translate**) and the **Tracker panel** row in **Agents → Trackers control** are the same switch, and "tracker" in **Find a setting** or **Ctrl+K** finds it. On a computer the panel opens beside the chat (over the chat's edge on an iPad held sideways). On a phone, or a tablet either way up, the scene strip under the top bar opens it. It also changes the tracker panel preference in **Settings → Roleplay → Tracker panel**.

When the tracker panel is not shown, desktop trackers use the [Trackers window](../roleplay/hud-and-trackers.md#the-trackers-window). With little room beside your messages, it starts as a small **Trackers** button. Use the die to show the tracker panel again.

## Windows and layouts

<a id="popping-a-section-out-into-its-own-window"></a>
<a id="control-windows-and-their-buttons"></a>
<a id="choosing-a-layout-for-new-chats"></a>
<a id="moving-pinning-and-locking-the-window"></a>
<a id="each-chat-keeps-its-own-window-layout"></a>
<a id="the-phones-chat-tools-menu"></a>
<a id="changing-how-chat-windows-look"></a>

On a computer, Chat settings is a window you can [move, resize, pin and lock](windows-and-layouts.md#move-pin-and-lock-a-chat-window), and you can [pop any section out](windows-and-layouts.md#pop-a-section-out-into-its-own-window) into its own window. [Each chat remembers its layout](windows-and-layouts.md#each-chat-keeps-its-own-layout), and the star beside **Reset view** saves a [favorite layout for new chats](windows-and-layouts.md#choose-a-layout-for-new-chats). See [Windows, Panels and Layouts](windows-and-layouts.md), including [The phone's Chat tools menu](windows-and-layouts.md#the-phones-chat-tools-menu) and [Change how chat windows look](windows-and-layouts.md#change-how-chat-windows-look).

## Related guides

In the classic layout on a phone, popping out closes Chat settings and adds the section to the **Chat tools** three-dot menu. Tap the dots, then the section's round icon. Tap **Put back in Chat settings** to return it.

## Docking windows beside the chat

On a computer or an iPad held sideways, a window can dock in a column beside the chat instead of floating over it. The chat gets narrower to make room, and the Chats | Library sidebar stays where it is. Windows that dock include popped-out sections, the Trackers window and single trackers, and control windows.

- Dock a window: Click **⋯** in its title bar, then **Dock on the left** or **Dock on the right**. Or drag the window by its title bar to the left or right edge of the chat, or over the sidebar. A highlighted area shows where it will land.
- Stack or group windows: Drag a window over a docked one. Drop it on the top or bottom part of the docked window to stack it above or below, or on the middle to add it as a tab. Its **⋯** menu also lists **Stack below** and **Add as a tab beside** for each docked window.
- Switch tabs: Click a tab. Each tab has its window's icon and name. When a row runs out of room, the tabs behind the open one show only their icon (point at one to see its name). When even the icons don't fit, the row keeps the open tab and a number button: click it for a list of every tab in that window.
- Resize: Drag the edge of a column toward the chat to make it wider, or the line between two stacked windows to share the height. Or focus the edge and use the arrow keys.
- Undock: Double-click a tab, drag it away from the dock, or choose **Make it a window again** from its **⋯** menu.
- Undo: Press <kbd>Ctrl</kbd>+<kbd>Z</kbd> (<kbd>⌘</kbd>+<kbd>Z</kbd> on a Mac) while you are not typing, or click **Undo** on the message that appears. <kbd>Esc</kbd> while dragging leaves the window where it was.

Each side holds up to three columns. The chat always keeps at least 480 pixels on screens 1280 pixels wide or wider (352 pixels on smaller ones). When a new column doesn't fit, the window stacks below the nearest docked window, and the message tells you so. When the window gets narrower, columns fold into their neighbours. They come back when there is room again.

On a touch screen, hold a tab for a moment before dragging it, so a quick swipe still scrolls the tabs. Hold it a little longer to open its menu. On very wide screens (about 2560 pixels and up, measured on the page itself), the chat keeps the usual page width of about 1300 pixels, the columns sit right beside it, and the group is centred, for example Trackers, your messages and Chat settings side by side.

Docked Chat settings gets its own column on the right, beside the sidebar, when there is room for it next to the chat. If the column would leave your messages under 560 pixels, the sidebar steps aside while Chat settings is docked (see above). With no room for a column at all, Chat settings takes the sidebar's place at the right edge instead. The dock layout is saved on this device. Docked windows keep your chat widget style, such as Dottore or Professor Mari: the tabs sit inside the window's own frame, in its colours and font. A docked window's buttons stay in the **⋯** at the end of its tab row. Phones and upright tablets don't dock; their windows open as full-width panels.
- [Chat Setups](settings-profiles.md): save chat settings and apply them to other chats.
- [Chat Branches](branches.md): the **Chat branches** section.
- [Group Chats and Group Conversations](group-chats.md): the **Group chat** section.
- [Connecting a Conversation to a Roleplay or Game](connected-chats.md): the **Connected chats** section.
