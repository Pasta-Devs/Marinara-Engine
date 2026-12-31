# Personas

A persona is the character card that stands for you in a chat: your name, your description and other optional details. Marinara sends them in every prompt so the AI knows who it is talking to. You can keep many personas and pick one per chat. To use one, see [Choosing Your Persona in a Chat](choosing-your-persona.md).

## Create a persona

1. Open **Library**, then **Personas**.
2. Click **New persona** at the top. A new, unsaved persona opens as a page. (The **New persona** tile in the grid also offers a template.)
3. Optionally click **Choose avatar** to add a picture, as when you create a character.
4. Type a **Name**. It is the only required field.
5. Write your **Description**: your name, looks and how you act.
6. Click **Save** at the top. Nothing is saved before this.

The persona is saved and opens in the persona editor, where you can fill in the rest. In the classic layout, **New persona** opens the **Create persona** window instead.

Then pick it in the chat where you want to use it. See [Choosing Your Persona in a Chat](choosing-your-persona.md).

## What a persona does

Marinara sends your persona to the AI in every prompt. Choose **None** in a chat to send no persona. With none, the AI calls you "User".

The `{{user}}` macro is a placeholder. Marinara replaces it with the persona's name before it sends the prompt. If your persona is named Alex, `{{user}}` becomes Alex. See [Macros](../prompts/macros.md).

## The Personas page

Open **Library → Personas**. It works like the [Characters page](library-organization.md#the-characters-page): portrait cards, **Import**, **New persona** (blank or from a template), a search box, the sort menu (**A to Z**, **Z to A**, **Recent**, **Newest**, **Oldest**, **Most tokens**, **Fewest tokens**, **My order**) and the card sizes. Unlike the Characters page, it has no **Tags** button. In **List view**, click a card to open the persona in the persona editor. In **Grid view**, click a picture to see the persona larger, then click **Edit persona** to open the editor.

The same tools as on the Characters page work here: **⋯** on a card (**Duplicate**, **Move to folder**, **Export**, **Select**, **Delete**), dragging cards into **My order**, **New folder** (folders can hold folders: see [Folders inside folders](library-organization.md#folders-inside-folders)), and **Select** to export or delete many personas at once as `marinara-personas.zip`. See [A card's actions](library-organization.md#a-cards-actions).

## In the classic layout: the Personas panel

The classic **Personas** panel shows the same folders and order as a list. Click a row to open that persona in the persona editor.

| Control          | What it does                                                                                                                                          |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Download**     | Opens the [Card browser](bot-browser.md), where you can also find personas on PlotLight.                                                              |
| **Open Library** | Opens the full-page persona library, with the same grid and preview as the Character Library.                                                         |
| **New**          | Creates a persona.                                                                                                                                    |
| **Import**       | Opens the **Import persona** window.                                                                                                                  |
| **Select**       | Turns on selection mode for bulk delete and export.                                                                                                   |
| Search box       | Placeholder **Search personas/tags**. It matches name, description, comment and tags. For tag searches, see [Search](library-organization.md#search). |
| Sort dropdown    | **Manual order**, **A-Z**, **Z-A**, **Newest**, **Oldest**, **Most tokens** or **Fewest tokens** (estimated size, also shown on each row).            |
| **New folder**   | Creates a folder.                                                                                                                                     |
| **Tags**         | Expands the tag list for filtering.                                                                                                                   |

In **Manual order**, drag a row, or press <kbd>Alt</kbd>+<kbd>Up</kbd> or <kbd>Alt</kbd>+<kbd>Down</kbd> on a focused row. On a touch screen, press and hold a row to pick it up. Hover a row to see **Duplicate** and **Delete**. A **Load more** button appears when there are more personas than one page shows. With none, the panel says **No personas yet**.

## The persona editor

The persona editor opens as a page in its own tab. The path at the top reads **Library › Personas ›** and the persona's name; click **Personas** to go back to the list. The top of the page has:

- **Save**. It reads **Saved** when there is nothing to save, and **Unsaved changes** with a **Save** button after you change something. <kbd>Ctrl</kbd>+<kbd>S</kbd> (<kbd>Cmd</kbd>+<kbd>S</kbd> on a Mac) saves too. **Save** keeps the persona's version number.
- **Save version**. The arrow beside **Save** opens **Save** and **Save version**, which raises the version number one step (1.0 → 1.1), as in the [Character Editor](creating-and-editing-characters.md). <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> (<kbd>Shift</kbd>+<kbd>Cmd</kbd>+<kbd>S</kbd> on a Mac) does the same.
- The **⋯** (**More actions**) menu, with **Ask Professor Mari**, **Export persona**, **Move to Characters**, **Add persona as character**, **Duplicate persona** and **Delete persona**.

On the left are the avatar (**Add a picture** and **Upload**; with an image-generation connection set up, a wand button generates one too), a title or comment field for a short label such as `Modern AU version`, tags, **Ask Professor Mari** and **Help me fill this**.

Nothing saves on its own. If you leave the editor with unsaved changes, Marinara asks first: **Save**, **Don't save** or **Keep editing**.

**On this persona** lists the parts of the persona: **Card** (with **Description**), **Persona lorebook** and **Details**. Click one to jump to it. The other parts have a **+**: **Images**, **Colors**, **Conversation profile**, **Roleplay stats** and **Game mode**. Click one to add it to the page.

On a very wide window the persona editor has the same **Inspector** beside the fields as the Character editor (see [The Inspector on a very wide window](creating-and-editing-characters.md#the-inspector-on-a-very-wide-window)). Its **Preview** shows the persona's **Description**, **Personality**, **Appearance** and **Backstory**, with `{{user}}` as the persona's name, and **Chats with this persona**.

The persona editor works like the [Character Editor](creating-and-editing-characters.md). The notes below cover what is different.

| Part                                 | Persona-specific notes                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Details**                          | Identity and library details. See the list below this table.                                                                                                                                                                                                                                                                                             |
| **Card**                             | See [Card](#card) below.                                                                                                                                                                                                                                                                                                                                 |
| **Conversation profile**             | Fields used in Conversation mode only. See [Conversation Mode Profiles](../conversation/profiles.md).                                                                                                                                                                                                                                                    |
| **Lorebook**                         | Attach lorebook entries that activate when this persona is in the chat. See [Lorebooks Overview](../lorebooks/overview.md).                                                                                                                                                                                                                              |
| **Images**                           | **Character sheet**, **Sprites** (standing art for Game and Roleplay, with **Facial expressions**, **Full-body**, **Clips** and **Upload folder**) and **Gallery** (reference images and videos, with **Upload persona images** and **Upload persona videos**). See [Character sprites](sprites.md) and [Character and Persona Galleries](galleries.md). |
| **Colors**                           | Name, dialogue and message box colors. See [Character Colors and Roleplay Stats](colors-and-stats.md).                                                                                                                                                                                                                                                   |
| **Roleplay stats** and **Game mode** | Status bars, RPG attributes and Game mode blocks. See [Roleplay stats and Game Mode](#roleplay-stats-and-game-mode) below.                                                                                                                                                                                                                               |

**Details** shows:

- **Persona ID**, with **Copy**.
- The avatar crop.
- **Name** and **Creator**.
- **Other names**, nicknames, full names or titles the persona also goes by. Roleplay chats can paint them in the name color, see [Color your name in messages](choosing-your-persona.md#color-your-name-in-messages).
- **Phonetic name**, used only when text-to-speech reads your name.
- **Title / comment**, a short label.
- **Version**, default `1.0`, with a **Version history** switch.
- **Tags**.
- **Creator notes**, never sent to the AI.

### Card

**Card** holds the fields that describe you to the AI. **Description** is always shown; the other fields start as **+** buttons under it. Each field shows an estimated token count.

| Field                | What to write                                                                                                           | Sent to the AI                                                                                   |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **Summary**          | An overview for the library and previews.                                                                               | No                                                                                               |
| **Description**      | Your general identity and role.                                                                                         | Every prompt                                                                                     |
| **Personality**      | Temperament, behavior, speech habits.                                                                                   | Yes                                                                                              |
| **Backstory**        | History, origin, relationships.                                                                                         | Yes                                                                                              |
| **Appearance**       | Looks, clothing, visual details.                                                                                        | Yes                                                                                              |
| **Scenario**         | Your default situation in roleplays.                                                                                    | Yes                                                                                              |
| **Public summary**   | The card minus its private parts.                                                                                       | Only through `{{personaPublicFace}}`, or an agent's **Persona** source set to **Public summary** |
| **Example dialogue** | Sample exchanges. Separate them with `<START>`. Use `{{user}}` for your persona and `{{char}}` for the other character. | Yes                                                                                              |

The **Image tags** tab of **Appearance**, with its **Negative tags**, and **Public summary** work as they do for characters. See [Card](creating-and-editing-characters.md#card). A Roleplay chat can also send your **Public summary** in place of the rest of your card. See [Send only your Public summary](choosing-your-persona.md#send-only-your-public-summary). The text boxes support macros.

These features work the same as on characters, with the persona as the subject:

- The wand button above each field writes it for you. See [Write a card field with the wand](creating-and-editing-characters.md#write-a-card-field-with-the-wand).
- The **Wardrobe** under **Appearance** holds outfits and transformations a chat can pick in **Chat settings → Wardrobe**. See [Dress a character with the wardrobe](creating-and-editing-characters.md#dress-a-character-with-the-wardrobe).
- **Add alternate field** under each field gives selected chats a different version. The **Active in** list shows only chats that use this persona, and assignments pause when a chat selects another persona. You can name each alternate, and switch between them from **Chat settings → Card field alternates**. See [Use an alternate field in selected chats](creating-and-editing-characters.md#use-an-alternate-field-in-selected-chats).
- **Version history** is under **Details**. Before your first edit it reads `Previous persona states will appear here after the next edit.` **Reset** deletes every snapshot and sets the version to 1.0. See [Version history](creating-and-editing-characters.md#version-history).

### Roleplay stats and Game mode

**Roleplay stats** has two separate blocks. Both feed the HUD, the stat panel shown on screen during a chat.

- **Enable Persona stats** turns on status bars, meters for needs such as hunger and mood. A fresh one starts with Satiety, Energy, Hygiene and Mood, each at 100 of 100. The **Persona Stats** agent adjusts them as the story goes.
- **Enable Roleplay stats** turns on Pools (bars such as HP and MP) and Attributes (numbers such as strength). Both are explained in [Character Colors and Roleplay Stats](colors-and-stats.md). A fresh one starts with HP and MP at 100 of 100 and STR, DEX, CON, INT, WIS and CHA at 10. They are sent with the persona for combat and Game mode, and for optional rolls. Agents do not update them.

**Tracker custom fields** are text fields the trackers keep up to date, such as injuries. See [Tracker custom fields](colors-and-stats.md#tracker-custom-fields).

Under **Game mode**, a **Game mode icon** block sets your token picture in a Game mode fight. See [Game Mode Icon](colors-and-stats.md#game-mode-icon). When a Game mode ruleset (a rule set for tabletop-style games) is installed, a **Ruleset sheets** block holds your starting build for it. See [Ruleset sheets](colors-and-stats.md#ruleset-sheets). The values you set are the starting defaults for new chats.

## Import and export personas

To import, click **Import** on the **Personas** page. The **Import persona** window takes `.marinara` and `.json` files, and several at once. A Marinara file restores full details, sprites and gallery structure. A generic JSON file from another tool is mapped field by field into a new persona. A name is required. Each file shows a success or failure mark.

To export, click **⋯** then **Export persona** in the editor, or use **Export** in selection mode. The **Export persona** window offers two formats:

| Format              | What you get                                                                                                      |
| ------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Marinara native** | All Marinara persona details, sprites and attached lorebooks. Use it to move a persona between Marinara installs. |
| **Compatible JSON** | Plain persona fields only, for other tools.                                                                       |

A bulk export downloads one zip with one file per persona.

## Duplicate or delete a persona

To duplicate, click **Duplicate** on a row or **Duplicate persona** in the editor's **⋯** menu. The copy is named "{original name} (copy)" and keeps all card fields, colors, stats and convo fields. No chat changes its persona.

To delete, click **Delete** on a row or in the editor's **⋯** menu, then confirm. The persona moves to **Recently deleted**, and the message that confirms it has **Undo**. You can restore it from [Recently deleted](../chats/managing-chats.md#recently-deleted) for 30 days. To open it, click **Recently deleted** (the bin with a restore arrow) at the top of the Chats list, or go to **Settings → Data → Recently deleted**, then pick **Personas** in its **Show** menu. To delete many, click **More actions** (**⋯**), then **Select personas**, tick the personas, and use **Delete** in the selection bar. If a deletion fails, those personas stay selected so you can try again.

## Move a card between Characters and Personas

**Move to Characters** in the persona editor's **…** menu, and **Move to Personas** in the character editor's, move the same card to the other library. Nothing is copied. The card keeps its chats, gallery, versions, lorebooks and voice, and the editor stays open on it.

- Unsaved changes are saved first. If saving fails, the card stays where it is.
- Each library has its own folders, so the card is removed from its folders.
- A message offers **Undo** for a few seconds. It moves the card back, into the folders it was in before.
- Professor Mari stays a character.
- If you are playing as the card in a chat, you keep playing as it after the move. Its lorebooks, outfit
  and message history in that chat are kept.
- An existing game keeps its player after a move. For a new game, you can only choose a player from your personas.

To keep the card and make an independent copy in the other library instead, use **Add persona as character** or **Import character as persona**.

## Add a persona as a character

**Add persona as character** in the editor's **⋯** menu creates a new card in your characters. It copies the card's fields and the avatar, but not the gallery or the character sheet. Set three things again on the new card: the avatar's crop, a **Game mode icon** taken from the gallery, and the chats that use an alternative field. The persona stays as it was. To edit the new card, see [Creating and Editing Characters](creating-and-editing-characters.md).

## Related guides

- [Choosing Your Persona in a Chat](choosing-your-persona.md)
- [Character Colors and Roleplay Stats](colors-and-stats.md)
- [Creating and Editing Characters](creating-and-editing-characters.md)
- [Conversation Mode Profiles](../conversation/profiles.md)
- [Macros](../prompts/macros.md)
