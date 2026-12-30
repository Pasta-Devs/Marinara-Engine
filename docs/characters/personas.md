# Personas

A persona is the character card that stands for you in a chat: your name, your description and other optional details. Marinara sends them in every prompt so the AI knows who it is talking to. You can keep many personas and pick one per chat. To use one, see [Choosing Your Persona in a Chat](choosing-your-persona.md).

## Create a persona

1. Click **Personas** in the top navigation bar. If you do not see it, open **More** first.
2. Click **Add**. The **Create persona** window opens.
3. Type a name in **Name**. It is the only required field.
4. Click **Create**.

The persona is created with an empty description and opens in the persona editor.

5. Open the **Personality & story** section and write your **Description**: your name, looks and how you act.
6. Click **Save** in the header.

Then pick it in the chat where you want to use it. See [Choosing Your Persona in a Chat](choosing-your-persona.md).

## What a persona does

Marinara sends your persona to the AI in every prompt. Choose **None** in a chat to send no persona. With none, the AI calls you "User".

The `{{user}}` macro is a placeholder. Marinara replaces it with the persona's name before it sends the prompt. If your persona is named Alex, `{{user}}` becomes Alex. See [Macros](../prompts/macros.md).

## The Personas panel

The **Personas** panel is your persona library. In **List view**, click a row to open that persona in the persona editor. In **Grid view**, click a picture to see the persona larger, then click **Edit persona** to open the editor.

| Control | What it does |
| --- | --- |
| **Download** | Opens the [Card browser](bot-browser.md), where you can also find personas on PlotLight. |
| **List view** / **Grid view** | At the end of the **Personas** heading. **Grid view** shows pictures. Click one to see the persona larger. The **Picture size** slider beside them makes the pictures smaller or larger. On a computer or tablet, the **Full screen** button in the panel's header opens the grid over the whole window. |
| **Add** | Creates a persona. |
| **Import / Export** | Opens the **Import / Export personas** window. |
| **More actions** (**⋯**) | **Select personas** turns on selection mode, to move, export or delete several at once. |
| Search box | Placeholder **Search personas/tags**. It matches name, description, comment and tags. For tag searches, see [Search](library-organization.md#search). |
| Sort dropdown | **Manual order**, **A-Z**, **Z-A**, **Newest**, **Oldest**, **Most tokens** or **Fewest tokens** (estimated size, also shown on each row). |
| **New folder** | Creates a folder. Folders can hold folders: see [Folders inside folders](library-organization.md#folders-inside-folders). |
| **Tags** | Opens the tag list for filtering. See [Tags](library-organization.md#tags). |

In **Manual order**, drag a row, or press <kbd>Alt</kbd>+<kbd>Up</kbd> or <kbd>Alt</kbd>+<kbd>Down</kbd> on a focused row. On a touch screen, press and hold a row to pick it up. Hover a row to see **Duplicate** and **Delete**. A **Load more** button appears when there are more personas than one page shows. With none, the panel says **No personas yet**.

### Float the Personas panel (computer)

Click **Float Personas** in the panel's header (the picture-in-picture button), or drag the header firmly, to open the panel in its own window beside your work. Stretched wide, the list shows its rows in two columns, and three in a very wide window. Moving, docking and closing work as for Settings: see [Float a panel beside your work](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## The persona editor

Opening a persona replaces the chat area with the full-page persona editor. The header has:

- A **Back** arrow.
- The avatar tile. Click it to upload a picture. With an image-generation connection set up, a wand button generates one too.
- The name field and a comment field, for a short label such as `Modern AU version`.
- **Save**, which is off until you change something.
- The **…** (**More actions**) menu, with **Ask Professor Mari**, **Export persona**, **Move to Characters**, **Add persona as character**, **Duplicate persona** and **Delete persona**.

Leaving the editor saves your changes first. If saving fails, the editor stays open with your draft.

The persona editor works like the [Character editor](creating-and-editing-characters.md#the-character-editor-at-a-glance): a side panel lists its sections in groups, and all sections are on one page that you scroll. The notes below cover what is different.

| Section | Persona-specific notes |
| --- | --- |
| **Basics** | The avatar, **Name**, **Creator**, **Title / comment**, **Phonetic name** (used only when text to speech reads your name), **Other names** and **Tags**. Roleplay chats can show your other names in the name color. See [Color your name in messages](choosing-your-persona.md#color-your-name-in-messages). |
| **Personality & story** | See [Personality & story](#personality--story) below. |
| **Appearance** | Your looks, with **Image tags** and the **Wardrobe**, as for characters. |
| **Colors** | Name, dialogue and message box colors. See [Character Colors and Roleplay Stats](colors-and-stats.md). |
| **Images** | **Character sheet**, **Sprites** and **Gallery**, the same as for characters. See [Character sprites](sprites.md) and [Character and Persona Galleries](galleries.md). |
| **Dialogue** | **Example dialogue**: sample exchanges. Separate them with `<START>`. Use `{{user}}` for your persona and `{{char}}` for the other character. A persona has no greetings. |
| **Conversation** | Fields used in Conversation mode only. See [Conversation Mode Profiles](../conversation/profiles.md). |
| **Lorebook** | Attach lorebooks that activate when this persona is in the chat. See [Linking Lorebooks to Characters and Personas](../lorebooks/linking-to-characters.md). |
| **Game stats** | Status bars and RPG attributes. See [Persona stats](colors-and-stats.md#persona-stats). |
| **Card details** | **Persona ID** with **Copy**, **Version** (default `1.0`) with an **Automatic versioning** switch, **Summary** (a sentence or two for the card's preview and the search in **Personas**, not sent to the AI in chats), **Creator notes** (never sent to the AI) and **Version history**. |

A persona has no **Greetings & dialogue**, **Player setup**, **Voice** or **Prompts & scripts** section.

<a id="card-tab"></a>

### Personality & story

The **Personality & story** section holds the fields that describe you to the AI.

| Field | What to write | Sent to the AI |
| --- | --- | --- |
| **Description** | Your general identity and role. | Every prompt |
| **Personality** | Temperament, behavior, speech habits. | Yes |
| **Backstory** | History, origin, relationships. | Yes |
| **Scenario** | Your default situation in roleplays. | Yes |
| **Public face** | The card minus its private parts. | Only through `{{personaPublicFace}}`, an agent's **Persona** source set to **Public face**, or a Roleplay chat's **Send public face** |

**Public face**, and the **Image tags** tab of **Appearance** with its **Negative tags**, work as they do for characters. See [Personality & story](creating-and-editing-characters.md#personality--story) and [Appearance](creating-and-editing-characters.md#appearance). A Roleplay chat can also send your **Public face** in place of the rest of your card. See [Send only your public face](choosing-your-persona.md#send-only-your-public-face). The text boxes support macros.

These features work the same as on characters, with the persona as the subject:

- The wand button above each field writes it for you. See [Write a card field with the wand](creating-and-editing-characters.md#write-a-card-field-with-the-wand).
- The **Wardrobe** under **Appearance** holds outfits and transformations a chat can pick in **Chat settings → Wardrobe**. See [Wardrobe: Outfits and Transformations](wardrobe.md).
- **Add alternative field** under each field gives selected chats a different version. The **Active in** list shows only chats that use this persona, and assignments pause when a chat selects another persona. You can name each alternative, and switch between them from **Chat settings → Card field alternatives**. See [Use an alternative field in selected chats](creating-and-editing-characters.md#use-an-alternative-field-in-selected-chats).
- **Version history** is in the **Card details** section. Before your first edit it reads `Previous persona states will appear here after the next edit.` **Reset** deletes every snapshot and sets the version to 1.0. See [Version history](creating-and-editing-characters.md#version-history).

<a id="stats-tab"></a>

### Game stats

The **Game stats** section has two separate blocks, **Enable Persona Stats** (status bars for needs such as hunger and mood, which the **Persona Stats** agent adjusts as the story goes) and **Enable Roleplay stats** (pools such as HP and attributes such as strength). It also has **Tracker custom fields** (see [Tracker custom fields](colors-and-stats.md#tracker-custom-fields)), the **Game mode icon** and, when a Game mode ruleset is installed, **Ruleset sheets**. The values you set are the starting defaults for new chats. See [Persona stats](colors-and-stats.md#persona-stats) and [How agents update your stats](colors-and-stats.md#how-agents-update-your-stats).

## Import and export personas

Personas use the same import window and export formats as characters. To import, click **Import / Export** in the **Personas** panel, then **Import**. The **Import persona** window takes the same files as **Import character**, several at once. To export, click **…** then **Export persona** in the editor. To export several, click **Import / Export**, then **Export**, tick the personas and click **Export (N)**. The **Export persona** window offers **Marinara native**, **Compatible JSON** and **Compatible PNG card**. See [Import and export personas](import-export.md#import-and-export-personas).

## Duplicate or delete a persona

To duplicate, click **Duplicate** on a row or **Duplicate persona** in the editor's **…** menu. The copy is named "{original name} (copy)" and keeps all card fields, colors, stats and convo fields. No chat changes its persona.

To delete, click **Delete** on a row or **Delete persona** in the editor, then confirm. You cannot undo it. To delete many, click **More actions** (**⋯**), then **Select personas**, tick the personas, and use **Delete** in the selection bar. If a deletion fails, those personas stay selected so you can try again.

## Move a card between Characters and Personas

**Move to Characters** in the persona editor's **…** menu, and **Move to Personas** in the character editor's, move the same card to the other library. Nothing is copied. The card keeps its chats, gallery, versions, lorebooks and voice, and the editor stays open on it.

- Unsaved changes are saved first. If saving fails, the card stays where it is.
- Each library has its own folders, so the card is removed from its folders.
- A message offers **Undo** for a few seconds. It moves the card back, into the folders it was in before.
- Professor Mari stays a character.
- If you are playing as the card in a chat, you keep playing as it after the move. Its lorebooks, outfit and message history in that chat are kept.
- An existing game keeps its player after a move. For a new game, you can only choose a player from your personas.

To keep the card and make an independent copy in the other library instead, use **Add persona as character** or **Import character as persona**.

## Add a persona as a character

**Add persona as character** in the editor header's **…** menu creates a new card in your characters. It copies the card's fields and the avatar, but not the gallery or the character sheet. Set three things again on the new card: the avatar's crop, a **Game mode icon** taken from the gallery, and the chats that use an alternative field. The persona stays as it was. To edit the new card, see [Creating and Editing Characters](creating-and-editing-characters.md).

## Related guides

- [Choosing Your Persona in a Chat](choosing-your-persona.md)
- [Character Colors and Roleplay Stats](colors-and-stats.md)
- [Wardrobe: Outfits and Transformations](wardrobe.md)
- [Creating and Editing Characters](creating-and-editing-characters.md)
- [Conversation Mode Profiles](../conversation/profiles.md)
- [Macros](../prompts/macros.md)
