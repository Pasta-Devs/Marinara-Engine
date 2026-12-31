# Roleplay HUD and Trackers

The HUD (heads-up display) shows live story details in a Roleplay chat: the time, the weather, who is present, your stats, your items and your quests. You can fix any value by hand, lock a value so the AI stops changing it, and re-run a tracker on demand.

The values come from tracker agents. An agent is a helper that runs alongside replies. A tracker agent watches the story and updates one part of the HUD after each message. A widget appears when you turn on its agent or a [custom agent](../agents/custom-agents.md) that updates the same tracker for this chat.

## Turn on the HUD

Tracker agents are downloadable, so a new install has none yet.

The quickest way is **Add a basic HUD**. It is in the empty Tracker panel and in **Chat settings → Agents**, under **Enable agents**. It turns on **World State** and **Character Tracker** for the chat: the place, time, weather and who is there. If they are not installed yet, Marinara asks before it downloads them. The HUD fills in after the next reply.

To pick the agents yourself:

1. Get the agents once: open **Library → Agents**, find **World State** (and any of **Persona Stats**, **Character Tracker** or **Quest Tracker** you want) and install it. In Chat settings, the **Browse agents** button under **Agents** opens the same place.
2. Open **Chat settings** (top right).
3. Go to **Agents** and turn on **Enable agents**. In the **Quick** view, the **Agents** switch does the same.
4. Add the agents from the lists below the switch. For a basic HUD, add **World State** first.
5. Send a message.

After the reply, the tracker appears: in the **Tracker panel** or the **Trackers** window (see below). The widget table lists which agent feeds which widget.

To find the switches later, type "tracker" in **Find a setting** at the top of Chat settings, or press **Ctrl+K** (**⌘K** on a Mac) anywhere.

If it did not work: with no tracker agents on, the Tracker panel says "No trackers in this chat yet." Its **Set up trackers** button opens **Chat settings** at **Agents**. Check that **Enable agents** is on and that at least one tracker agent is added.

## Where the HUD appears

The **Tracker panel** switch decides where the trackers show. It is in three places in **Chat settings**, and all three are the same switch:

- the die button in the Chat settings title bar (docked or floating),
- the **Tracker panel** switch in the **Quick** view, next to **Agents** and **Translate**,
- the **tracker panel** row at the top of **Agents → Trackers control**.

On a phone or an upright tablet, a thin scene strip under the top bar shows where and when the scene is and who is there, whether the Tracker panel is on or off. Tap it to open the Tracker sheet. The sheet covers the chat like a dialog: drag its handle up for the whole screen, and tap outside it, press **Esc** or tap **X** to close it.

On a computer (and an iPad held sideways):

- With the Tracker panel on, it is a side panel beside your messages. See [The tracker panel](#the-tracker-panel).
- With the Tracker panel off, the trackers sit in the movable **Trackers** window. See [The Trackers window](#the-trackers-window).

In the classic layout on a phone, the trackers are the movable **World State** and **Player & tracker** buttons instead. Tap one to open its panel, and **X** to close it. Once World State has details, its button shows a small banner with the location, day, time, weather and temperature. Drag the buttons anywhere. Your chat remembers where you put them. They follow your **Chat widget style** in **Settings → Appearance → Chat buttons & windows**.

A value no tracker has filled in yet reads **Not set yet**. Click it to type one yourself.

## The HUD widgets

| Widget | Needs this agent | Shows |
| --- | --- | --- |
| **World State** | World State | Location, date, time, weather, temperature and your custom world fields |
| **Persona Stats** | Persona Stats | Your persona's status bars and a status line, plus RPG pools, an outfit and custom fields when switched on |
| **Present characters** | Character Tracker | Who is in the scene, with mood, look and custom fields |
| **Inventory** | Persona Stats | Items you carry, with quantities |
| **Inventory Tracker** | Inventory Tracker | Separate lists for currencies, equipped gear and carried items |
| **Active quests** | Quest Tracker | Your current objective |
| **Custom Tracker** | Custom Tracker | Your own named fields, such as counters or currency |

The **Inventory** widget sorts entries into three groups, **Currencies**, **Equipped** and **Inventory**, and never lists equipped gear twice.

Each entry appears as a small rounded tag. A quantity, such as `×4`, shows only when it is more than one. To change the quantity of an entry that has only one, turn on add mode or lock mode: both show the quantity control on every entry. Add mode is **Add** under **Edit trackers** behind the sliders icon in the tracker panel header, or **Edit trackers** (the pencil) on the Inventory in the Trackers window. [Lock mode](#lock-mode) is explained below.

A [custom agent](../agents/custom-agents.md#what-a-tracker-agent-may-return) can turn on a widget without the agent in the table. Its **Result type** decides which one. **Game state** turns on **World State**. **Persona Stats**, **Character Tracker**, **Inventory Tracker** and **Custom Tracker** turn on the widget of the agent with that name.

A section you collapse in the Trackers window shows a small preview: **Inventory** shows the number of entries, and **Custom** shows its fields one at a time.

## Edit a tracker value

Every field is editable, so you can correct a value the AI got wrong. Your edit saves at once. The next reply starts from your corrected value, also when you regenerate or swipe the reply you corrected.

1. Open the tracker: tap its button on a phone, or open its section in the tracker panel or Trackers window on a computer.
2. Click the value and type the new one. On a phone, tap the value twice in **Player & tracker**.
3. For a long text, click **Expand editor** (the two arrows above the field) to write in a large editor. It fills the screen on a phone. Close it to save.

**Expand editor** appears while you edit a text such as **Look**, **Outfit**, **Thinks**, a world value, a custom field or a quest. Where the field has only one line, a text with line breaks opens in the large editor at once. If a reply changes the field while the editor is open, closing it keeps the text you typed, or the reply's text if you typed nothing. When a reply rewords or removes the quest objective you are editing, the editor closes without saving. A tracker popped out into its own browser window has no **Expand editor**.

- **World State**: **Location**, **Date**, **Time**, **Weather**, **Temperature** and custom world fields. To pick the date from a calendar, click the calendar icon beside it, choose a day and click **Set date**. Marinara saves it in English with its weekday, such as "Wednesday, October 14, 2026".
- **Persona Stats**: a **Status** line, and named bars with a current and a max value. Add or remove bars. A bar with [ranges on the persona's card](../characters/colors-and-stats.md#say-what-a-status-bar-means) also shows the name of its current range. A bar with its own minimum shows both ends, and its value stays between them. With the matching **Persona fields** switched on in the agent, it also shows an **Outfit** line, your custom fields, and your RPG pools such as HP and MP under the bars. Edit and lock them like the bars; pools and custom field names come from the persona and the agent's settings.
- **Present characters**: add or remove characters. Edit each one's emoji, name, **Mood**, **Look**, **Outfit**, **Thinks** (private thoughts) and custom fields. You can upload an avatar for each one. In the tracker panel and the Trackers window, the sparkles button turns automatic avatars on or off.
- **Inventory**: add or remove entries under **Currencies**, **Equipped** and **Inventory**. Edit names and quantities. To move an item to another group, remove it and add it there.
- **Active quests**: add or remove quests. Each quest has objectives with checkboxes.
- **Custom**: add, remove or edit name and value fields.

To fix many values at once, use the [State editor](#the-state-editor).

## Lock mode

Tracker agents overwrite HUD values after each turn. Lock mode lets you protect a value. The next automatic run does not change a locked field. Use lock mode when the AI keeps changing a value to something wrong.

1. Open the tracker.
2. Click the lock toggle near the top of the tracker (tooltip **Enter lock mode**). In the tracker panel, it is behind the sliders icon in the header. A small lock button appears next to each editable value.
3. Click the lock button beside the value (tooltip **Lock field**). Locked fields are marked.

To unlock, click the same button again (**Unlock field**). To leave lock mode, click the top toggle again (**Exit lock mode**). Lock mode is shared across the whole HUD, so turning it on in one tracker shows the lock buttons everywhere.

On a phone or an upright tablet there is no lock toggle on the tracker. Tap the scene strip to open the Tracker sheet, tap **Edit trackers** (the pencil), then tap **Lock** in the tool bar (**Hide**, **Lock**, **Add**, **Delete**). Tap a value's lock to lock it, and tap **Done** when you finish. The Tracker panel on a computer has the same **Edit trackers** → **Lock** path.

Locks also apply to [custom agents](../agents/custom-agents.md#what-a-tracker-agent-may-return) that edit trackers.

The tracker may already list someone as a side character. If you then add a character card for them to the chat, the next tracker run links their entry to that card and keeps the entry's locks and hidden fields. The card keeps its own portrait. A shorter name links to the card when the card lists it under **Other names**, and the tracker keeps showing the name the story uses.

## Re-run a tracker

To update a tracker now instead of waiting for the next message, click the circular-arrow button inside it. It re-runs only that tracker for the latest turn. The tooltip names the tracker, for example **Re-run world state tracker only**. A tracker that only a custom agent updates has no such button.

To make a tracker run only when you ask, open **Chat settings → Agents → Trackers control** and turn the tracker on under **Individual tracker schedule**. A manual tracker does not run after every reply.

While at least one tracker is manual, a refresh button appears: at the top of the chat on a phone, and next to the Trackers window title on a computer. Click it to run the manual trackers for the current turn.

**Agent activity** is the place to re-run all trackers, retry failed agents and use **Clear trackers**. See [Agent activity](getting-started.md#agent-activity).

> **Warning:** **Clear trackers** wipes all tracked world state for the chat and cannot be undone.

## Fill in trackers from earlier messages

Trackers read only the latest messages. After you turn one on in a long chat, or add a bar or a custom field, use **Backfill trackers** to have it read the messages it missed.

Before you start: turn the trackers on for this chat. A backfill sends many requests to the model, so check the number the window shows first.

1. Open [Agent activity](getting-started.md#agent-activity) and click **Backfill trackers**, under **Re-run trackers**.
2. Under **Trackers**, clear the box of any tracker that should not run.
3. Under **Messages**, choose **Whole chat**, or **Last messages** and a number. The whole chat starts at the message you marked with **Mark as new start**, if there is one. Messages hidden from the AI are left out.
4. Set **Messages per step**. The trackers read this many messages at a time, from old to new.
5. Check the line at the bottom, for example "12 steps, about 12 requests.", and click **Start backfill**.

The window shows which messages the trackers read. You can close it and keep reading the chat, but you cannot send a message until the backfill ends. To see it again, click **Show backfill progress** in Agent activity. When it is done, a message says so and the trackers show the new values, saved on the latest reply.

- **Keep values that are already filled in** (on by default): fills only what is empty or still at its starting value. Turn it off to replace the values you have now. [Locked fields](#lock-mode) keep their value either way.
- **Messages per step**: 5 to 100, 20 by default. Fewer messages per step catch more detail and fit models with a small context window. More messages per step make fewer requests.

Nothing is saved before the end. If you click **Stop**, close Marinara, or a step fails twice, the trackers stay as they were.

If it did not work: the error names the messages the trackers could not read. Start again with fewer **Messages per step**, or use a model with a larger context window for the tracker agents.

## The Trackers window

On a computer, the trackers use the **Trackers** window when the tracker panel is off. When your messages still keep at least 560 pixels beside it, it opens docked in a column at the left of your messages, so it covers nothing (an iPad held sideways too). See [Docking windows beside the chat](../chats/chat-settings.md#docking-windows-beside-the-chat). With less room, such as with the sidebar and Chat settings both open on a small screen, it floats: on the left if it fits beside your messages, otherwise as a small **Trackers** button at the top left of the chat. Click the button to open it. Once you make it a window again (**Make it a window again**, or drag its tab away), it opens floating from then on, until you dock it again. A chat with a saved layout keeps your arrangement.

Move the window by its title bar and resize it from its edges. Its title bar holds **⋯** and **Close**. **⋯** opens a menu with:

- **Pin window**: keeps it open when you click elsewhere. It starts pinned.
- **Lock window**: stops it from moving or resizing, and fixes its button in place. The button still opens the window.
- **Dock on the left** and **Dock on the right**: see [Docking windows beside the chat](../chats/chat-settings.md#docking-windows-beside-the-chat).

**Close** shrinks it to the movable **Trackers** button.

**Reset view** in Chat settings clears the saved arrangement. Marinara then shows the window or the button, depending on the space available.

Each tracker has a collapsible section. Click its header to collapse it to a small preview, and again to open it. Marinara remembers which ones you collapsed. The section header carries the tracker's name and that tracker's own buttons: re-run, lock and, for **Present characters** and the **Inventory Tracker**, **Edit trackers** (the pencil). In a tracker's own window on a computer or an iPad held sideways, they are rows in its **⋯** menu, each with its name. **Edit trackers** shows the add and remove buttons, and in the Inventory each entry's **Description** and **Location** fields; click **Done** to hide them again.

To give one tracker its own window, click the pop-out button beside its arrow, or drag its title out of the Trackers window. The new window starts unpinned. Pin the window to keep it open. Its **⋯** menu holds the tracker's buttons ([Lock mode](#lock-mode) included), **Open in State editor**, **Put back in Trackers**, the dock choices, **Pin window** and **Lock window**. **X** shrinks it to a small button with the tracker's icon. **World State** shrinks to a banner instead, with the same location, date, time, weather and temperature as on a phone, so you can drag it anywhere, such as the top middle of the chat. Hover an icon on the banner to see its value. To return it, click **⋯**, then **Put back in Trackers**, or drag it onto the Trackers window. A tracker's own window is as tall as the tracker and grows or shrinks with it, until you resize the window yourself. The wider a tracker's window or docked column, the larger its text and icons. Each chat remembers which trackers you popped out and where you put them. When every tracker is out, the Trackers window says so.

## The tracker panel

The **Tracker panel** is a larger side panel with the same data. It also shows character portraits and thoughts.

1. Open **Chat settings**.
2. Click the **Tracker panel** button (the die) in its title bar, or turn on the **Tracker panel** switch in the **Quick** view. The die stays highlighted while the panel is on.
3. Click it again to hide the panel. On a computer, the trackers then show in the Trackers window.

On a computer, the panel docks on the left or right of the chat and fits beside your messages, up to the width set by **Desktop size**. Its header has **Edit trackers** (the pencil), **Display options** (the sliders) and **Close tracker panel** (**X**). A closed panel folds into a **Tracker panel** tab on the same edge; click the tab to open it again. When the window is too narrow for both, such as with the sidebar open, your messages and message box narrow a little. On a very wide window (about 2400 pixels and up, such as an ultrawide monitor), the panel is a full-height column right beside your messages instead of at the far edge of the screen, and your messages move over to make room for it, so the two sit together in the middle. On an iPad held sideways there is no room beside the messages, so the panel opens over the edge of the chat at its readable width instead. There the scene strip under the top bar opens and closes it in place of the edge tab, as on an upright tablet, and **X** closes it too. In a chat that shows the Trackers window, the first tap on the strip moves that chat to the panel. On a computer, if the panel gets very narrow, it becomes a slim column of tiles: the scene's place, time and weather, a portrait of each character with their mood, and agent activity. Click a tile to widen the panel over the chat at that tracker; click outside it or press **Esc** to make it slim again. **Edit trackers** also widens it until you click **Done**. While you edit, a grip appears on the panel's moving edge: drag it to make the panel wider or narrower, and it snaps to **Compact**, **Standard** or **Expanded** (the same **Desktop size** as in Display options) when you let go. With the grip focused, the left and right arrow keys step between the sizes. Outside Edit mode the edge has no grip, so it can't be resized by accident. On a phone or upright tablet, every Roleplay chat with trackers shows them the same way, whatever the computer uses: a scene strip under the top bar with the place, time, weather and the faces of who is present. Tap it to open the Tracker sheet, and tap again to close it. The Tracker panel setting and the chat's panel or window choice only change the computer's view. While the panel or another screen covers the chat, the chat's movable buttons are hidden and come back in the same places.

### Display options

**Display options** (the sliders in the panel header) has:

- **Dock on**: **Left** or **Right** of the chat.
- **Size**: **Compact**, **Standard** or **Expanded**.
- **Stats show as**: **Bars** or **Gauges**.
- **Open in its own window** moves the panel into a browser window you can place anywhere. In that window the same row reads **Dock back in Marinara**.
- **Edit raw tracker data** opens the chat's trackers in the State editor.
- **Tracker panel settings** opens the panel's settings in **Settings**.
- **How the tracker panel works** shows a short explanation.

### Customize tracker fields

Click **Edit trackers** (the pencil) in the panel header. The header turns into an editing bar with four tools and a line that explains the one you picked. Click **Done** when you are finished.

- **Add**: the World section gains **Add world field**, and each present-character card gains **Add custom field**. Field names stay visible in normal mode.
- **Delete**: remove custom world or character fields. Removing a field also removes its locks.
- **Lock**: custom fields follow the same lock behavior as built-in ones.
- **Hide**: choose **Mood**, **Look**, **Outfit** or **Thoughts** on a character card. A hidden field disappears from the tracker panel and the HUD, is cleared, and stays locked so agents do not refill it. Pick **Hide** again to show it as an empty field. To stop the tracker writing a field for every character in every chat, turn it off under **Character fields** in the [Character Tracker](../agents/built-in-agents.md#character-tracker) settings.

Agents update the values of your custom fields. An agent can also delete a world field or a **Custom Tracker** field by naming it under `removed` in its answer. To keep a field, [lock it](#lock-mode).

### Bring card changes into a chat

A chat keeps its own bars and custom fields. When you add one to a card, or change a bar's maximum or color, a chat you already started stays as it was. **Sync from card** updates it, and sends nothing to a model.

1. Open **Display options** (the sliders) in the tracker panel header, or in the Tracker sheet on a phone.
2. Click **Sync from card**. A message names what was added or updated.

The [State editor](#the-state-editor) has the same button. It shows only when the chat has the **Persona Stats** or **Character Tracker** agent on.

- **Persona bars**: adds the bars the chat does not have, and takes the maximum and color of the others from the card. A value above the new maximum drops to it, and one below the new minimum rises to it. A locked value or maximum stays as it is.
- **Persona custom fields**: adds the missing ones from the card and from the **Persona Stats** agent's settings.
- **Characters in the scene**: adds the custom fields their card has and they do not.

Current values stay, and so do bars and fields that only the chat has.

### Make a new portrait

A character's large card can make a new portrait once the Character Tracker has an image connection. On a compact card, click **Feature character card** to open the large one. The Trackers window always shows large cards. Every picture button sits behind the **⋯** in the portrait's top-right corner (hover the portrait to see it; on touch screens it always shows). Pick **Make a new portrait from the look**, or **Make a new portrait from the look and outfit** for the **Look** and **Outfit**; that one shows only when the character has an outfit. **Change tracker art** lets you pick a picture instead (see [Choose a picture yourself](#choose-a-picture-yourself)). For character cards, this saves a portrait for the current scene only and does not replace the card's own avatar, and **Revert to card portrait** in the same menu switches back to the card portrait. The same menu zooms the portrait in or out and resets its view; drag the picture itself to move its focus. The old portrait stays until the new one is ready (the ⋯ spins meanwhile); if making one fails, you keep the old one. Characters currently shown with an expression sprite hide these options until **Use expression sprites for tracker portraits** is turned off or no matching sprite exists.

Turn on **Rewrite portrait prompts with AI** in the Character Tracker agent settings to have the Illustrator's model combine **Look**, **Mood**, and upper-body **Outfit** into one portrait prompt, with an editable prompt field if you want to adjust its instructions.

### Choose a picture yourself

Use this when you already have a picture of the character, such as one on their lorebook entry.

1. Click the character's round picture on a compact card, or open the **⋯** on a large card's portrait and pick **Change tracker art**.
2. Choose where the picture comes from:
   - **Lorebook** shows the pictures on entries in the lorebooks this chat uses. Entries named after the character come first.
   - **Gallery** shows the chat's own pictures, and the galleries and sprites of its characters and persona.
   - **Upload from this device** opens your files.
3. Click a picture. It replaces the character's picture in the tracker.

Marinara saves a copy, so you can delete the original later. For character cards, the picture applies to the current scene only, and **Revert to card portrait** restores the card's own portrait.

While a character is shown with an expression sprite, the large card has no **Change tracker art** and does not show the picture you chose. Turn off **Use expression sprites for tracker portraits** to see it there.

### Tracker panel settings

Open **Settings → Roleplay** and find the **Tracker panel** section.

| Setting | What it does |
| --- | --- |
| **Tracker panel** | Turns the panel on or off, like the die button. On by default. When on, the label reads "Shown in the Roleplay HUD". |
| **Dock tracker panel to edge** | Places the panel against the screen edge and keeps nearby chat controls clear of it. |
| **Use expression sprites for tracker portraits** | Uses a character's current expression sprite instead of the plain avatar, when one exists. See [Character sprites](../characters/sprites.md). |
| **Panel background** | A color or gradient for the panel. |
| **Desktop size** | Panel width: **Compact**, **Standard** or **Expanded**. |
| **Thought display mode** | **Docked** opens thoughts inside the character card. **Floating** opens them as a bubble beside the portrait. |
| **Always show docked thoughts** | With **Docked**, keeps every featured character's thought visible instead of behind a button. |
| **Stat display mode** | Shows stats as bars or as circular gauges. |
| **Temperature unit** | **°C** (default) or **°F**. This changes only the display, not the saved value. |

## The State editor

The **State editor** shows all the tracker values for the current turn in one window, so you can find a value and fix it without opening each tracker. It also works on a phone.

Open it from any of these:

- **Display options** (the sliders) in the tracker panel header, then **Edit raw tracker data**.
- The **{ }** button in the title bar of the **Trackers** window, or of a tracker you popped out.
- On a phone, **Display options** in the Tracker sheet, or in the classic layout the **{ }** button in the **World State** and **Player & tracker** panels.
- The **Open in State editor** link under **Tracker data** in **Agent suite**.

It opens on the section of the tracker you came from. World State opens on **Scene**, for example.

- **Turn line**: the line under the search box. It names the message and swipe you are editing, for example "Editing message #12 · swipe 2 of 3". **Latest** marks the newest turn. Each swipe has its own state, so swipe first to edit another one.
- **Sections**: **Scene**, **Present characters**, **Persona Stats**, **Inventory Tracker**, **Custom Tracker fields** and **Active quests**. On a phone they are chips above the editor. A dot marks a changed section. **Persona Stats** also shows fields that are switched off in the agent's settings.
- **Sync from card**: brings new bars and custom fields from the cards into this turn. See [Bring card changes into a chat](#bring-card-changes-into-a-chat).
- **Search**: type a key or value, such as `mood`. Click a result to jump to it.
- **Fields**: each section opens as **Fields**, with boxes for text, numbers and on/off values.
- **No value**: an empty field shows a choice of **Text**, **Number** or **On/off**.
- **Add item**: adds an entry, copying the one above it.
- **Add**: adds a named field to a section, an empty card or a character's custom fields.
- **×**: removes an entry, or clears a value.
- **JSON**: edit the raw data. **Format** tidies it. A section with broken JSON cannot be saved until you fix it.
- **Revert**: undoes your changes to one section.

You cannot add new character or quest cards here, because the story creates them. You can edit lists inside them, such as a character's stats.

To save:

1. Click **Review changes** to see each change, line by line.
2. Click **Save changes**. This writes all sections at once to the turn you were editing.

Until you save, your changes stay in the window. If you close the window, Marinara asks before it discards them.

If it did not work: if the story moved on while you edited, the editor does not overwrite the new values. After a new reply or swipe, or a tracker update to a section you changed, the save is refused and a **Reload** button appears. **Reload** shows the newest state and discards your drafts.

## Related guides

- [Downloadable Agents Reference](../agents/built-in-agents.md)
- [Agents: AI Helpers for Your Chats](../agents/agents-overview.md)
- [Character Colors and Roleplay Stats](../characters/colors-and-stats.md): the **Stats** tab sets the bars and attributes a persona or character starts with.
- [Roleplay Mode: Getting Started](getting-started.md)
- [Game Mode: HUD Widgets](../game/hud-widgets.md)
