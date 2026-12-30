# Organizing Your Character Library

The **Characters** panel is the sidebar list of every character you have created or imported. Use it to search, sort, group characters into folders, mark favorites, filter by tags, and export or delete many at once.

## The Characters panel

From the top of the panel you can:

- Click **Download** to open the [Card browser](bot-browser.md) and find characters on public sites.
- Click **Add** to open the **Create character** window.
- Click **Import / Export** to import character files or export several characters. See [Importing and Exporting Character Cards](import-export.md).
- Click **More actions** (the **⋯** button beside the sort menu) and choose **Select characters** to turn on selection mode for bulk actions.

Each row shows the avatar, name, an optional title line, the creator and version, up to 3 tags, and a rough token estimate. A small star badge marks a favorite. Hover a row to see **Duplicate** and **Delete**. If you have many characters, click **Load more** at the bottom to load the next page.

### Grid view

The **List view** and **Grid view** buttons sit at the end of the **Characters** heading, above the list. Marinara remembers your choice for each panel.

The grid shows a picture for each character, with more columns as the panel gets wider. Drag the **Picture size** slider beside the **List view** and **Grid view** buttons to make the pictures smaller or larger, from 10% to 300%. On a computer or tablet, the **Full screen** button in the panel's header opens the grid over the whole window. Press **Escape** or click the close button to go back. Opening an editor closes it too. Click a picture to see the card larger. From there, **Edit character** opens the editor and **Chat now** starts a chat.

### Float the Characters panel (computer)

Click **Float Characters** in the panel's header (the picture-in-picture button), or drag the header firmly, to open the panel in its own window beside your work. Stretched wide, the list shows its rows in two columns, and three in a very wide window. Moving, docking and closing work as for Settings: see [Float a panel beside your work](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## Search

Type in the search box at the top. The placeholder reads **Search characters/tags**. Plain text matches a character's name, title, description and tags, ignoring case. Typing `knight` shows every character with "knight" in any of those.

| Search | What it finds |
| --- | --- |
| `male genshin` or `male,genshin` | Cards that have both exact tags. |
| `male "Modern AU"` | Quote a tag that has spaces or commas. |
| `-tag:"slow burn"` | Hides every card with that tag, even if the rest of your search matches. |
| `-vampire` | The same, for a one-word tag. You can drop the quotes. |
| `mage -tag:"villain"` | Cards matching "mage", without the ones tagged "villain". |

Ordinary phrase searches still work. The same search works for personas.

## Sort

Pick an order in the sort dropdown next to the search box.

| Option | What it does |
| --- | --- |
| **Manual order** | The order you set yourself. |
| **A-Z** | Names from A to Z. |
| **Z-A** | Names from Z to A. |
| **Newest** | Most recently created first. |
| **Oldest** | Oldest created first. |
| **Favorites** | Favorites first, then the rest. |
| **Most tokens** | Largest cards first, by the estimated size shown on each row. Folders sort by their cards' total. |
| **Fewest tokens** | Smallest cards first. |

The size sorts help you find cards to shorten or expand. The count is an estimate based on the card's own text, not a tokenizer count for your model. Personas, lorebooks and prompt presets offer the same two sorts.

To set a manual order, drag a row up or down, or press <kbd>Alt</kbd>+<kbd>Up</kbd> or <kbd>Alt</kbd>+<kbd>Down</kbd> on a focused row. Either switches the sort to **Manual order**.

## Folders

Folders group related characters, for example by story or series, so a long list is easier to scan. They are optional.

1. Click **New folder**, type a name and click **Create**.
2. To rename it later, double-click or double-tap it, or select it and press <kbd>F2</kbd>. Type the new name and press <kbd>Enter</kbd>.
3. Drag a character row onto the folder to put it inside. Once you have a folder, a helper line reads **Drag and drop characters to folders, double-click or double-tap to rename**.

To take a character out, hover its row inside the folder and click the remove-from-folder button, or drag it out. Click a folder to expand or collapse it. The number next to its name shows how many characters are in it.

On a touch screen, press and hold a row to pick it up, then drag. A normal swipe still scrolls.

To move several at once, hold one row and tap other rows with a second finger to add them to a stack. Then drag the stack onto a folder.

To delete a folder, hover it and click its trash button. A folder with characters asks you to confirm: **Delete "name"? Its N characters will stay in the library and move out of the folder.** An empty folder is removed at once. Deleting a folder never deletes the characters in it.

### Folders inside folders

A folder can contain other folders, up to six levels deep. For example, a **Fantasy** folder can contain one folder for each series. Folders nest the same way in the Characters, Personas, Lorebooks, Agents and Presets panels, in **Connections** and in the chat list.

- To make a folder inside another, hover the folder, click **New subfolder** and type a name. In **Connections**, **New subfolder** and **Move folder** are in the folder's **⋯** menu.
- To put a folder inside another, drag it onto that folder's name. Drop it above or below a folder instead to place it next to that folder, at the same level.
- Or hover the folder, click **Move folder** and pick where it goes. **Top level** takes it out of every folder. You can move regex, tool and profile folders only with **Move folder**.

Closing a folder hides the folders inside it. The number next to a folder counts the items in it and in its subfolders. A search opens every folder that leads to a match. Pickers, such as the preset and lorebook pickers in a chat's settings, show subfolders under their folder too.

If you delete a folder that is inside another folder, its contents, including subfolders, move to the parent folder. Deleting a top-level folder moves its subfolders to the top level.

A folder cannot go inside itself or one of its own subfolders, or deeper than six levels. Marinara tells you why when you try.

### Use a folder as a group chat roster

Each folder is also a saved roster for group chats. When you set up a chat with more than one character, **Add all** on a folder in the character picker adds every character in it in one step. See [Group Chats and Group Conversations](../chats/group-chats.md).

## Favorites and tags

### Favorites

Open a character and click its **Favorite** star to turn it on or off. You cannot set it from the panel list. Favorites show a small star badge. Under the search box, three buttons filter the list:

- **All** shows every character.
- **Favs** shows only favorites.
- **Non-favs** shows only characters that are not favorites.

You can also pick **Favorites** in the sort dropdown to put favorites at the top.

### Tags

Tags are labels such as `fantasy` or `slow burn`. You add them in the character editor. See [Basics](creating-and-editing-characters.md#basics). In the panel, click a tag chip on any row to filter the list to characters that share that tag.

When your characters have tags, a **Tags** button with a count appears, such as **Tags (12)**. Click it to open the full list:

- Click a tag to include it as a filter. Click it again to exclude it, and a third time to clear it.
- With several tags included, **All (AND)** (the default) shows characters that have every one of them. **Any (OR)** shows characters that have at least one.
- Click the trash button on a tag to delete that tag from every character that has it. You are asked to confirm: **Remove tag "name" from all characters?**
- **Clear** appears once a tag filter is active. Click it to clear the tag filters.

You can also exclude a tag with `-tag:` in the search box, as shown in [Search](#search).

## Export or delete many characters

1. Click **More actions** (the **⋯** button beside the sort menu), then **Select characters**. A checkbox appears on each row.
2. Click the characters you want. The panel header shows how many are selected.
3. Use the action bar at the bottom.

The action bar has these buttons:

- **Move** puts the selected characters into a folder.
- **Tags** adds, removes or renames tags on all of them.
- **Export** opens the **Export character** window, where you pick a format. Marinara downloads one zip with one file per character, or just that character's file when only one is selected. See [Export many characters at once](import-export.md#export-many-characters-at-once).
- **Delete** removes the selected characters. You are asked first: **Delete N characters?**

In selection mode you can also drag the selected characters into a folder together. For file formats, see [Importing and Exporting Character Cards](import-export.md).

## Related guides

- [Importing and Exporting Character Cards](import-export.md)
- [Creating and Editing Characters](creating-and-editing-characters.md)
- [Group Chats and Group Conversations](../chats/group-chats.md)
