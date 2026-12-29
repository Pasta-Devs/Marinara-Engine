# Roleplay HUD and Trackers

The HUD (heads-up display) shows live story details in a Roleplay chat: the time, the weather, who is present, your stats, your items and your quests. You can fix any value by hand, lock a value so the AI stops changing it, and re-run a tracker on demand.

The values come from tracker agents. An agent is a helper that runs alongside replies. A tracker agent watches the story and updates one part of the HUD after each message. A widget appears when you turn on its agent or a [custom agent](../agents/custom-agents.md) that updates the same tracker for this chat.

## Turn on the HUD

Before you start: install the tracker agents you want, such as **World State**, from **Agents → Agent organizer**.

1. Open **Chat settings** with the sliders button in the chat.
2. Go to **Agents** and turn on **Enable agents**.
3. Add the agents from the lists below the switch. For a basic HUD, add **World State** first. Add **Persona Stats**, **Character Tracker** or **Quest Tracker** for more.
4. Send a message.

After the reply, the tracker appears. On a phone you see the **World State** button. On a computer you see the **Tracker panel** or the **Trackers** window (see below). The widget table lists which agent feeds which widget.

If it did not work: with no tracker agents on, the HUD shows no widgets. Check that **Enable agents** is on.

## Where the HUD appears

On a phone, the trackers are the movable **World State** and **Player & tracker** buttons. Tap one to open its panel, and **X** to close it. Once World State has details, its button shows a small banner with the location, day, time, weather and temperature. You can drag either button anywhere, and your chat remembers where you put it. The buttons follow your **Chat widget style** in **Settings → Appearance → App style**. If you don't want the World State button floating over the chat, turn on **World State in the top bar** under **Settings → Appearance → Tracker panel**: its button then sits in the top bar and can't be dragged.

On a computer, the same trackers appear in one of two places:

- The **Tracker panel**: a side panel beside your messages. It is on by default. The die button in the **Chat settings** title bar turns it on and off.
- The **Trackers** window: a movable window that holds the trackers when the tracker panel is off.

You use only one of the two at a time. See [The tracker panel](#the-tracker-panel) and [The Trackers window](#the-trackers-window).

## The HUD widgets

| Widget                 | Needs this agent  | Shows                                                                                                      |
| ---------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------- |
| **World State**        | World State       | Location, date, time, weather, temperature and your custom world fields                                    |
| **Persona Stats**      | Persona Stats     | Your persona's status bars and a status line, plus RPG pools, an outfit and custom fields when switched on |
| **Present characters** | Character Tracker | Who is in the scene, with mood, look and custom fields                                                     |
| **Inventory**          | Inventory Tracker | Separate lists for currencies, equipped gear and carried items                                             |
| **Active quests**      | Quest Tracker     | Your current objective                                                                                     |
| **Custom**             | Custom Tracker    | Your own named fields, such as counters or currency                                                        |

The **Inventory** widget sorts entries into three groups, **Currencies**, **Equipped** and **Inventory**, and never lists equipped gear twice.

Each entry appears as a small rounded tag. A quantity, such as `×4`, shows only when it is more than one. To change the quantity of an entry that has only one, turn on add mode or lock mode: both show the quantity control on every entry. Add mode is the **+** button behind the sliders icon in the tracker panel header. [Lock mode](#lock-mode) is explained below.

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

On a computer, the trackers appear in the **Trackers** window when the tracker panel is off. If there is room beside your messages, the window opens on the left. Otherwise it starts as a small **Trackers** button at the top left of the chat. Click the button to open it. A chat with a saved layout keeps your arrangement.

Move the window by its title bar and resize it from its edges. Its top-right buttons are:

- **Pin**: keeps the window open when you click elsewhere. The window starts pinned.
- **Lock**: stops the window from moving or resizing, and stops its button from being dragged. The button still opens the window.
- **Close**: shrinks the window to the movable **Trackers** button.

**Reset view** in Chat settings clears the saved arrangement. Marinara then shows the window or the button, depending on the space available.

Each tracker has a collapsible section. Click its header to collapse it to a small preview, and again to open it. Marinara remembers which ones you collapsed.

To give one tracker its own window, click the pop-out button beside its arrow, or drag its title out of the Trackers window. The new window starts unpinned. Pin the window to keep it open. **X** shrinks it to a small button with the tracker's icon. **World State** shrinks to a banner instead, with the same location, date, time, weather and temperature as on a phone, so you can drag it anywhere, such as the top middle of the chat. Hover an icon on the banner to see its value. To return it, click **Put back in Trackers** (the curved arrow left of **X**) or drag it onto the Trackers window. Each chat remembers which trackers you popped out and where you put them.

## The tracker panel

The **Tracker panel** is a larger side panel with the same data. It also shows character portraits and thoughts.

1. Open **Chat settings**.
2. Click the **Tracker panel** button (the die) in its title bar, next to pin and lock. It stays highlighted while the panel is on.
3. Click it again to hide the panel. On a computer, the trackers then show in the Trackers window.

On a computer, the panel fits beside your messages, up to the width set by **Desktop size**. When the window is too narrow for both, such as with the sidebar open, your messages and message box narrow a little. On a phone or tablet, turning it on adds a draggable tracker panel button. Tap it to open the panel, and tap again to close it. While the panel or another screen covers the chat, the chat's movable buttons are hidden and come back in the same places.

### Customize tracker fields

Click the sliders icon (**Open tracker settings**) in the panel header. Its buttons change the tracker's structure:

- **+** enters add mode. The World section gains **Add world field**, and each present-character card gains **Add custom field**. Field names stay visible in normal mode.
- The trash icon enters delete mode, where you remove custom world or character fields. Removing a field also removes its locks.
- The lock icon enters lock mode. Custom fields follow the same lock behavior as built-in ones.
- The crossed-out eye icon enters hide mode. Choose **Mood**, **Look**, **Outfit** or **Thoughts** on a character card. A hidden field disappears from the tracker panel and the HUD, is cleared, and stays locked so agents do not refill it. Enter hide mode again to show it as an empty field. To stop the tracker writing a field for every character in every chat, turn it off under **Character fields** in the [Character Tracker](../agents/built-in-agents.md#character-tracker) settings.

Agents update the values of your custom fields. An agent can also delete a world field or a **Custom Tracker** field by naming it under `removed` in its answer. To keep a field, [lock it](#lock-mode).

### Bring card changes into a chat

A chat keeps its own bars and custom fields. When you add one to a card, or change a bar's maximum or color, a chat you already started stays as it was. **Sync from card** updates it, and sends nothing to a model.

1. Click the sliders icon (**Open tracker settings**) in the tracker panel header.
2. Click the card button (**Sync from card**). A message names what was added or updated.

The [State editor](#the-state-editor) has the same button. It shows only when the chat has the **Persona Stats** or **Character Tracker** agent on.

- **Persona bars**: adds the bars the chat does not have, and takes the maximum and color of the others from the card. A value above the new maximum drops to it, and one below the new minimum rises to it. A locked value or maximum stays as it is.
- **Persona custom fields**: adds the missing ones from the card and from the **Persona Stats** agent's settings.
- **Characters in the scene**: adds the custom fields their card has and they do not.

Current values stay, and so do bars and fields that only the chat has.

### Make a new portrait

A character's large card can make a new portrait once the Character Tracker has an image connection. On a compact card, click **Feature character card** to open the large one. The Trackers window always shows large cards. Hover the portrait and click the eye button to make one from the **Look**, or the shirt button for the **Look** and **Outfit**. The shirt button shows only when the character has an outfit. For character cards, this saves a portrait for the current scene only and does not replace the card's own avatar, and you can click **Revert to card portrait** in the top-right corner to switch back to the card portrait. The old portrait stays until the new one is ready; if making one fails, you keep the old one. Characters currently shown with an expression sprite hide these buttons until **Use expression sprites for tracker portraits** is turned off or no matching sprite exists.

Turn on **Rewrite portrait prompts with AI** in the Character Tracker agent settings to have the Illustrator's model combine **Look**, **Mood**, and upper-body **Outfit** into one portrait prompt, with an editable prompt field if you want to adjust its instructions.

### Choose a picture yourself

Use this when you already have a picture of the character, such as one on their lorebook entry.

1. Click the character's round picture on a compact card, or the upload button in the bottom-right corner of a large card's portrait.
2. Choose where the picture comes from:
   - **Lorebook** shows the pictures on entries in the lorebooks this chat uses. Entries named after the character come first.
   - **Gallery** shows the chat's own pictures, and the galleries and sprites of its characters and persona.
   - **Upload from this device** opens your files.
3. Click a picture. It replaces the character's picture in the tracker.

Marinara saves a copy, so you can delete the original later. For character cards, the picture applies to the current scene only, and **Revert to card portrait** restores the card's own portrait.

While a character is shown with an expression sprite, the large card has no upload button and does not show the picture you chose. Turn off **Use expression sprites for tracker portraits** to see it there.

### Tracker panel settings

Open **Settings → Appearance → Tracker panel**.

| Setting                                          | What it does                                                                                                                                  |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tracker panel**                                | Turns the panel on or off, like the die button. On by default. When on, the label reads "Shown in the Roleplay HUD".                           |
| **Dock tracker panel to edge**                   | Places the panel against the screen edge and keeps nearby chat controls clear of it.                                                          |
| **Use expression sprites for tracker portraits** | Uses a character's current expression sprite instead of the plain avatar, when one exists. See [Character sprites](../characters/sprites.md). |
| **Panel background**                             | A color or gradient for the panel.                                                                                                            |
| **Desktop size**                                 | Panel width: **Compact**, **Standard** or **Expanded**.                                                                                       |
| **Thought display mode**                         | **Docked** opens thoughts inside the character card. **Floating** opens them as a bubble beside the portrait.                                 |
| **Always show docked thoughts**                  | With **Docked**, keeps every featured character's thought visible instead of behind a button.                                                 |
| **Stat display mode**                            | Shows stats as bars or as circular gauges.                                                                                                    |
| **Temperature unit**                             | **°C** (default) or **°F**. This changes only the display, not the saved value.                                                               |

## The State editor

The **State editor** shows all the tracker values for the current turn in one window, so you can find a value and fix it without opening each tracker. It also works on a phone.

Open it from any of these:

- The sliders icon (**Open tracker settings**) in the tracker panel header, then the **{ }** button (**Open in State editor**).
- The **{ }** button in the title bar of the **Trackers** window, or of a tracker you popped out.
- On a phone, the **{ }** button in the **World State** and **Player & tracker** panels.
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
- [Character Colors and Roleplay Stats](../characters/colors-and-stats.md): the **Game stats** section sets the bars and attributes a persona or character starts with.
- [Roleplay Mode: Getting Started](getting-started.md)
- [Game Mode: HUD Widgets](../game/hud-widgets.md)
