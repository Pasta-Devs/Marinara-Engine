# Chat Settings Overview

**Chat settings** is the panel of options for the chat you have open: its model, characters, agents, search, summaries, branches and gallery. Most settings belong to that chat only.

## Opening Chat settings

Open a chat, then click **Chat settings** at the top right. On a phone, or a tablet held upright, tap the sliders icon at the top right. How the sections open depends on the screen:

- **Computer, or a tablet turned sideways**: Chat settings opens as a panel on the right of the chat, next to the sidebar. On a smaller window where that would leave your messages under 560 pixels (such as 1280 pixels with the sidebar at its usual width), the sidebar steps aside while Chat settings is open. It comes back when you close Chat settings, make it a window, or widen the window. Press **Library** to bring it back sooner. Click a section's title to open it, and click it again to fold it away. **Edit** at the top lets you reorder, hide or pop out sections, and pick a chat setup. Click **Done** when you finish. **X** closes the panel.
- **Phone, or a tablet held upright**: a sheet opens (from the bottom on a phone; on a tablet, a full-height sheet on the right that keeps its size as you move between pages) with the most used rows (**Connection**, **Prompt preset**, **Persona**, **Lorebooks**), switches for **Agents**, **Tracker panel** and **Translate**, and **All settings**. **All settings** lists every section in groups: **Model**, **People**, **Memory**, **Agents and tools**, **Appearance**, **Writing** and **This chat**. Tap a row to open that section as its own page, and tap the back arrow to return.

Chat settings does not open by itself when you create a chat. After the first reply in your first chat, once you have stopped typing and tapping for a few seconds, a small tip points at **Chat settings**; click **Got it**. If you open Chat settings first, the tip never shows. Each chat mode has a help overlay that numbers the parts of the chat and explains the icons under messages. Open it from Chat settings: on a computer, click **⋯**, then **What's on this screen?**; on a phone or tablet, tap **All settings**, then **What's on this screen?** at the end of the list. Click or tap anywhere to close it. **Remove from Chat settings**, at the bottom of the overlay, takes **What's on this screen?** out of Chat settings. See [Help for each chat mode](../home/tutorial.md#help-for-each-chat-mode).

In the classic layout, Chat settings opens from a sliders button inside the chat. You can drag that button to a better spot, and each chat remembers its position. A small dot on it means agents are working. In a Roleplay chat with Advanced Memory Recall, a steady dot in the other corner means some scene memories need attention. See [Fixing memory problems](../agents/memory.md#fixing-memory-problems).

## Finding a setting

Type in **Find a setting** at the top of Chat settings. The section list makes way for the results: sections first, then the settings inside them. Each result says where it lives and, on a computer, its current value (On, Off, the chosen model).

- Use the arrow keys and <kbd>Enter</kbd>, or click a result. Chat settings opens that section, scrolls to the setting and outlines it.
- A setting that only shows when another switch is on says **Hidden**. Picking it outlines that switch, with a note naming the setting it reveals.
- A section you hid in **Edit** is still found. It says **Hidden in Edit**, and picking it shows the section until you close Chat settings.
- <kbd>Esc</kbd> clears the search and brings the sections back where you left them. On a computer, <kbd>/</kbd> moves to the field while Chat settings has the keyboard.
- Searching never changes a setting.

While a chat is open, <kbd>Ctrl</kbd>+<kbd>K</kbd> lists matches under **This chat's settings**. Pick one to open Chat settings on it.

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
- **Chat name**: The name in your chat list. Click it to rename. It is never sent to the model.
- **Chat branches**: Switch, rename, export and import branches. See [Chat Branches](branches.md).
- **Connection**: Which model answers in this chat. See below.
- **Prompt preset**: The saved prompt structure for this chat. In a game, it also holds the story style, violence, content boundaries and rating guidelines. See [Change them during a game](../game/getting-started.md#change-them-during-a-game).
- **Advanced parameters**: Overrides generation settings such as temperature for this chat. See [Generation Parameters](../prompts/generation-parameters.md).
- **Persona**: Who you play. See [Choosing Your Persona in a Chat](../characters/choosing-your-persona.md). (Conversation, Roleplay.)
- **Characters**: The characters in the chat. (Conversation, Roleplay.)
- **Wardrobe**: The outfit and Form each character and your persona wear in this chat. Each item's menu shows its description. With no outfit picked, a card's default outfit is worn and the menu reads **Default (name)**; **None** takes it off. A Form with its own text takes the default off too. The default is also listed by its name: picking it there wears it as a full outfit, with its reminder after the chat history, over any Form. The expand button next to a worn item shows it in full, and **Edit in card** opens the card at that item. See [Dress a character with the wardrobe](../characters/creating-and-editing-characters.md#dress-a-character-with-the-wardrobe). (Shown only when a card in the chat has a wardrobe.)
- **Ruleset**: Plays the chat by a tabletop ruleset, with dice checks and character sheets. See [Roleplay: Playing by a Ruleset](../roleplay/rulesets.md). (Roleplay.)
- **Party**: Replaces **Persona** and **Characters** in one place. (Game.)
- **Group chat**: Who speaks in a group. See [Group Chats](group-chats.md). (Chats with more than one character.)
- **Scoped regex scripts**: Per-chat control for regex scripts that belong to a character. See [Regex Scripts](../extending/regex-scripts.md#the-per-chat-scoped-regex-scripts-setting). (Shown only when a chat character has scoped scripts.)
- **Chat variables**: Named text you reuse with `{{name}}`. See below.
- **Connected chats**: Links a chat to another. See [Connected Chats](connected-chats.md).
- **Lorebooks**: Attaches world facts. See [Lorebooks Overview](../lorebooks/overview.md).
- **Summaries**: Reviews and creates summaries. See [Memory Recall and Chat Summaries](../agents/memory.md#summaries-in-roleplay). (Where summaries apply.)
- **Active context**: Shows the lorebooks, Chat Summary entries and other context active in this chat. See [Token Budgets and Recursion](../lorebooks/token-budgets.md#seeing-skipped-entries-in-active-context) and [See which summaries a reply used](../agents/memory.md#see-which-summaries-a-reply-used).
- **Agents**: Turns on helpers. See [Agents: AI Helpers for Your Chats](../agents/agents-overview.md).
- **Agent activity**: Shows what agents did. Re-run trackers, retry or stop agents, clear trackers. See [Agent activity](../roleplay/getting-started.md#agent-activity). (Roleplay, with agents or Advanced Memory on.)
- **Author's Notes**: A note the model reads every turn. See [Author's Notes](../roleplay/getting-started.md#authors-notes). (Roleplay.)
- **Background**: The chat's background picture. (Roleplay, Game.)
- **Gallery**: The chat's images and videos. See [The Chat Gallery](chat-gallery.md).
- **Widgets**: Which HUD widgets show in the game. (Game.)
- **Impersonate**: Settings for the `/impersonate` command. (Roleplay.)
- **Memory Recall**: Remembers earlier parts of the chat. See [Memory Recall and Chat Summaries](../agents/memory.md). (Not in the Lite version.)
- **Function calling**: Lets the model use tools (functions) in this chat.
- **Translation**: Automatic message translation. See [Message Translation](../integrations/message-translation.md).
- **Usage**: The tokens this chat used, and the cost where the service reports one. See [See what a chat used](#see-what-a-chat-used).

Conversation chats also have Autonomous messaging (characters message you first), Commands (actions characters take on their own) and notes sections. They are covered in [Conversation Mode: Getting Started](../conversation/getting-started.md).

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

Names use letters, numbers and underscores, start with a letter or underscore, and are at most 64 characters. A name with exactly 21 characters is reserved for character references. A name that belongs to a built-in macro, such as `char` or `user`, is refused.

- Your message keeps showing the tag you typed. Only the model sees the value. Changing a value later changes every earlier turn that used the tag.
- Variables belong to this chat only, and they survive a restart.
- This is the storage `{{setvar}}` uses. A prompt section or lorebook entry that sets the same name overwrites your value.

With many variables, click **Search and edit all in the State Editor**. It lists every variable so you can search, edit, paste many as JSON and review changes before saving. See [The State Editor](../roleplay/hud-and-trackers.md#the-state-editor). For other double-brace macros, see [Prompt Macros](../prompts/macros.md).

## Chat setups

A chat setup is a saved bundle of chat settings you can apply to other chats. On a computer, the chat setup bar is under **Edit** at the top of the panel. It is not shown in Game. Saving, applying, importing, exporting and choosing a default are in [Chat Setups](settings-profiles.md).

## Moving, pinning and locking the window

On a computer, Chat settings starts **Docked** on the right. To make it a window that floats over the chat, click **⋯** in its title bar, then **Make it a window again**. **Dock on the left** or **Dock on the right** in the same menu docks it again. In split view that menu has no dock items, so click **Edit** and choose **Floating** or **Docked** instead. A docked panel gets wider or narrower when you drag the grip on its left edge, like the Library's. It shares the Library's width. Double-click the grip, or click **Default width** under **Edit**, to reset it. A floating window's contents rearrange to fit its size, and it opens at its saved position.

- Move it: Drag its title bar. Or focus the title bar and use the arrow keys, with <kbd>Shift</kbd> for larger steps.
- Resize it: Drag an edge or corner. Or focus the bottom-right handle and use the arrow keys.
- Pin it: Click **⋯** in its title bar, then **Pin window**. A pinned window stays open when you click elsewhere or press <kbd>Esc</kbd>, and reopens after a refresh. An unpinned window closes when you click outside it or press <kbd>Esc</kbd>, unless you are typing or using an open menu.
- Lock it: Click **⋯**, then **Lock window**. The window cannot move or resize, and its button stays in place. You can still open it.
- Close it: Click **X**. Docked, it also closes when you press <kbd>Esc</kbd> inside it (not while typing in a field or using an open menu); a click elsewhere leaves it open.

The window's title bar only holds **⋯** and **X**. Its other buttons, such as **Reset view**, are rows in the **⋯** menu, next to the dock choices, **Pin window** and **Lock window**.

Windows stay inside the chat area. A window or button can sit beside the message box but never covers it. On a phone, Chat settings opens as a full-width panel that fits above the keyboard.

## Help, trackers and Reset view

These buttons are in the title bar.

- **What's on this screen?** (in the **⋯** menu; on a phone or tablet, at the end of **All settings**) shows labels that explain the chat's controls. On a phone or tablet it closes Chat settings first. To remove it, turn off **Settings → General → Confirmations & help → Show chat help in Chat settings**. In the classic layout it is the **?** button in the title bar.
- **Reset view** (the circular arrow) asks you to confirm, then restores this chat's starting layout: popped-out sections go back, and window sizes, positions, pins and locks reset.
- **Favorite layout** (the pin) saves this arrangement for new chats. See [Choosing a layout for new chats](#choosing-a-layout-for-new-chats).
- **Tracker panel** (the die) turns the panel on or off in a Roleplay chat that uses agents or Advanced Memory. It is in the title bar whether Chat settings is docked or floating. The **Tracker panel** switch in the **Quick** view (next to **Agents** and **Translate**) and the **Tracker panel** row in **Agents → Trackers control** are the same switch, and "tracker" in **Find a setting** or **Ctrl+K** finds it. On a computer the panel opens beside the chat (over the chat's edge on an iPad held sideways). On a phone, or a tablet either way up, the scene strip under the top bar opens it. It also changes the Tracker panel preference in **Settings → Roleplay → Tracker panel**.

When the Tracker panel is not shown, desktop trackers use the [Trackers window](../roleplay/hud-and-trackers.md#the-trackers-window). With little room beside your messages, it starts as a small **Trackers** button. Use the die to show the Tracker panel again.

## Popping a section out into its own window

Pop out a section to give it its own window.

1. Click the **Pop out** button on the section (the box with an arrow, beside its **?**). On a computer you can also drag the section's title out of Chat settings.
2. Move, resize, pin or lock the new window like Chat settings. It starts unpinned, so clicking elsewhere shrinks it to a button.
3. To put it back, click **Put back in Chat settings** (the curved arrow beside **X**), or drag the window onto Chat settings.

**X** shrinks the section to a small button with its icon. Drag the button where you want it and click it to reopen the window. Trackers pop out of the Trackers window the same way, and their return button is **Put back in Trackers**.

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

## The phone's Chat tools menu

This menu is part of the classic layout. The movable three-dot button holds the tools you took out of Chat settings. Tap it to roll out round icon buttons, then tap a tool. Tap the dots again to fold them away. Tracker buttons, the Game Map button and Character Profiles stay separate.

Drag the three-dot button to move the menu. Open it and use the lock at the top to fix it in place. While unlocked, drag a tool up or down to reorder it, or focus it and use the arrow keys. Locking stops both moving and reordering. The menu follows your chat widget style.

## Control windows and their buttons

Some tools open their own small windows: **Connected chat** and controls from installed packages. In a Game, the new layout keeps its tools in the **Session**, **Volume** and **Game tools** sections of Chat settings (see [The Game's controls](../game/getting-started.md#the-games-controls)). In the classic layout, a Game's **Game controls**, **Session**, **Volume** and **Game Assets** are control windows too.

On a computer, these buttons start near the top right of the chat. Click one to open its window. Closing the window brings the button back. In the classic layout on a phone, they are in the **Chat tools** menu and open as full-width panels.

To keep one inside Chat settings, open its window and choose **Put back in Chat settings**. Use the section's pop-out button to separate it again. **Reset view** restores the starting arrangement.

Drag a button to move it. Nearby buttons line up as you drag. Hold <kbd>Alt</kbd> to place it freely, or use the arrow keys while it is focused. Conversation **Calls** stays a regular button. In Game, **Character Profiles** and the phone's **Map** button are movable, and their lock keeps each game's positions.

## Each chat keeps its own window layout

Each chat remembers window sizes and positions, pins and locks, popped-out sections and button positions. Phone positions and the Chat tools order and lock are saved apart from desktop positions. A [chat setup](settings-profiles.md) can save a layout for other chats.

## Choosing a layout for new chats

The pin beside **Reset view** makes your current arrangement the starting layout for new chats in the same mode. Conversation, Roleplay and Game each have their own favorite.

1. Arrange the windows and buttons. Put tools inside Chat settings or pop them out.
2. Hide the layout tips if new chats should hide them too.
3. Click the pin. It fills in when the current layout, tips and Scoped regex scripts mode match your saved favorite.

The favorite saves positions, sizes, pins, locks, popped-out or docked tools, the layout tips choice and the chat's [Scoped regex scripts](../extending/regex-scripts.md#the-per-chat-scoped-regex-scripts-setting) mode. A chat on **Use preset default** saves no mode, so new chats follow their prompt preset. Characters, model, AI settings and messages stay with the chat.

To replace the favorite, change the arrangement and click the pin again. To stop using it, click the filled pin. This only affects chats you create afterward.

A chat setup with its own saved layout takes priority over the favorite when applied. A chat setup without one leaves the favorite arrangement in place. Chat setups still apply their own layout tips setting and Scoped regex scripts mode. See [Chat Setups](settings-profiles.md#favorite-window-layouts).

After an upgrade from an older version, your old arrangement of tool buttons is already the favorite for all three modes, until you replace or clear it. A fresh installation has the tools inside Chat settings and no favorite.

## Changing how chat windows look

Open **Settings → Appearance → Chat buttons & windows** and find **Chat widget style**. **Default** keeps the Marinara look. **Dottore** uses icy blues, pale metal and cut corners. **Prof. Mari** uses gemstone blues, warm gold and arched frames. Both follow light and dark mode and style the movable buttons, windows and sections in all three chat modes.

- **Font**, **Shape** and three color pickers below the presets mix the look. Fonts installed in Marinara appear in the font list. Choosing a preset again resets the font, shape and custom colors.
- **Button size (px)** sets the size of movable chat buttons, from 32 to 96. An empty field keeps the default.
- **Use widget font in chat**, **Use widget shape in chat** and **Use widget colors in chat** extend the style to messages, input boxes and chat controls. Each works on its own, and all start off. Conversation messages use the font and colors but keep their own shape. With **Use widget colors in chat** on, quoted dialogue keeps each character's or persona's own Dialogue Highlight Color.

These choices do not move your windows. They are saved with your app preferences and sync to browsers connected to the same server. See [Custom CSS Themes](../appearance/custom-css-themes.md#ready-made-chat-window-styles).
