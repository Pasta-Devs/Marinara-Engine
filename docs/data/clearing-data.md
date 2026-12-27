# Clearing or Resetting Your Data

Permanently delete some or all of your data with **Delete data**, at **Settings → Data → Delete data**. There is no undo.

To delete one chat or one character, use its own delete button instead. See [Managing Chats](../chats/managing-chats.md) and [Creating and Editing Characters](../characters/creating-and-editing-characters.md).

**Before you start:** keep a backup. **Delete data** does not use [Recently deleted](../chats/managing-chats.md#recently-deleted): what it removes is gone for good. Recently deleted only keeps items you delete one at a time, for 30 days. The warning step has a **Save a backup first** box that copies everything to the `backups` folder before deleting. The confirm step can save one for you, or you can download one first. See [Backing Up and Restoring Marinara](backup-and-restore.md). If you use Marinara from another device, you also need the admin secret. See [Remote Access](../REMOTE_ACCESS.md).

## Clear some categories

1. Open **Settings → Data** and go to **Delete data**.
2. Check each category you want to delete. **Select all** checks every box. When all are checked, the same button reads **Clear selection** and unchecks them.
3. Click **Clear selected data**. It stays disabled until you check a category.
4. Read the warning. It shows how many categories you picked.
5. Optional: tick **Save a backup first**. It takes longer and needs free space about the size of your data. If the backup fails, nothing is deleted.
6. Click **Confirm delete**, or **Cancel** to stop. Nothing is deleted until you confirm.

Clearing keeps going if you close Settings. Big libraries can take a few minutes. When it works, a message says the selected data was cleared. If the request fails, an error message appears ("Failed to clear selected data."). Some data may already be cleared, so check what is left. Check that you have admin access.

## Clear everything

1. In **Delete data**, click **Clear all data**. You do not need to check any box.
2. The warning asks: "Delete all supported data except Professor Mari? This cannot be undone."
3. Optional: tick **Save a backup first**.
4. Click **Confirm delete**, or **Cancel** to stop.

This does the same as checking all eight boxes.

## If clearing stopped partway

Everything deleted so far stays deleted. **Delete data** says that a clear did not finish and names the categories. Click **Finish clearing**, then **Confirm delete**, to delete the rest. The message "Clearing stopped partway" means the same: run it again to finish.

## The eight data categories

Each category deletes only what its row lists, except for the gallery folder noted below the table.

| Category | What it deletes |
| --- | --- |
| **Chats & messages** | All chats and their contents, and the whole `gallery` folder and game scene videos. |
| **Characters** | All characters and groups, except Professor Mari, with their avatars. |
| **Personas** | All personas and groups, with their avatars. |
| **Lorebooks** | All lorebooks, entries and folders. |
| **Presets** | All prompt presets and preset folders, except **Marinara's Universal Preset**, which is reset to its built-in version. |
| **Connections** | All saved connections, and the model choices and voice settings tied to them. |
| **Automation & add-ons** | All agent settings, custom tools, regex scripts and their folders, and synced themes. Not Personal Extensions or External Extensions. |
| **Media & assets** | Backgrounds, avatars, sprites, gallery, scene videos, fonts and knowledge-source files. |

More detail:

- **Chats & messages** also deletes swipes (several answers kept on one message), memories, agent results, game state and chat images.
- **Characters** and **Personas** also delete 2D and 3D avatar models.
- **Presets** also deletes their groups, sections and variables. **Marinara's Universal Preset** stays and becomes the default if another preset was. Your edits to it are replaced by its built-in version.
- **Connections** also clears text-to-speech and speech-to-text settings, the models you chose for features, and a Tripo API key saved on the **3D Avatars** page.
- **Automation & add-ons** also deletes agent results, agent memory, agent folders and agent Home widgets.
- **Media & assets** also deletes the asset list and chat images.
- Knowledge-source files are files you uploaded for knowledge agents. Synced themes are your custom themes saved in Marinara, including starter themes you downloaded. You can download starter themes again from the theme gallery.

Some categories delete files that their names do not suggest. **Chats & messages** deletes the whole `gallery` folder, including character and persona gallery images, even if you did not check **Characters** or **Personas**.

Clearing does not touch your other settings, the `backups/` folder or the `.encryption-key` file. It also leaves Personal Extensions, Game Mode assets, custom emoji and stickers, your notification sound, lorebook, preset, agent and connection images, and long-term memory files. See [Where Marinara Stores Your Data](where-data-is-stored.md).

## Professor Mari stays

Professor Mari is the built-in assistant on the Home screen. **Delete data** never deletes her, not even with **Clear all data**.

## Related guides

- [Backing Up and Restoring Marinara](backup-and-restore.md)
- [Where Marinara Stores Your Data](where-data-is-stored.md)
- [Remote Access](../REMOTE_ACCESS.md)
