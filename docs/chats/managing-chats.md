# Managing Your Chat List

The **Chats** panel holds every chat you have. Use it to start, find, sort, organize and delete chats. To open it, click **Chats** in the top bar. If you do not see it, open **More** first.

On a computer, **Chats** opens in the sidebar, the same place as **Characters** and the other panels. Only one panel shows at a time: opening a panel replaces **Chats**, and clicking **Chats** brings it back. The sidebar is on the right unless you set **Sidebar side** to **Left** (see [Appearance Settings](../appearance/appearance-settings.md#other-app-style-controls)). On a phone or tablet, it opens as a full-screen sheet.

On a computer, **Chats** can also float in its own window beside the chat, so it stays open while a panel uses the sidebar: click **Float Chats** in its header, or drag the header out. A chat you pick in the window opens behind it, and the window stays open. See [Float a panel beside your work](windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## The chat list and mode tabs

At the top of the panel are three mode tabs. Each tab lists only the chats of that mode.

| Tab       | Mode                                                  |
| --------- | ----------------------------------------------------- |
| **CONVO** | Conversation: a messaging-style chat.                 |
| **RP**    | Roleplay: a scene with characters and world tracking. |
| **GM**    | Game: a single-player RPG run by the AI.              |

Each row shows the chat name and the avatars of its characters. In Conversation chats, a colored dot on an avatar shows that character's status. A red badge is the count of unread messages. A row with a small branch icon and a number is a chat with several branches, grouped into one row. See [Chat Branches](branches.md).

## Start a chat

Before you start: add at least one account in **Connections**. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

1. Click the tab for the mode you want.
2. Tap **Add** (the **+** button) at the top of the panel.

Marinara creates and opens the chat. **Chat Settings** and a setup wizard open beside it. The chat starts with the name **New Conversation**, **New Roleplay** or **New Game**. If you saved a starred default settings profile for Conversation or Roleplay, Marinara applies it to the new chat. See [Settings Profiles](settings-profiles.md).

If it did not work: with no account saved, the **Add account** window opens instead of a chat. Pick a service, click **Connect**, then choose a model. The full steps are in [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

## Import a chat

**Import / Export** at the top of the panel opens the **Import / Export Chats** window. It imports `.jsonl` chats from SillyTavern or Marinara, or a `.zip` of them, and exports chats as one `.zip`. See [Import a chat as a new chat](export-import.md#import-a-chat-as-a-new-chat) and [Export several chats at once](export-import.md#export-several-chats-at-once).

## Rename a chat

The chat name is for you only. It is not sent to the model.

1. Open the chat, then open **Chat Settings**.
2. In **Chat Name**, click the current name.
3. Type the new name, then press <kbd>Enter</kbd> or click the checkmark.

See [Chat Settings](chat-settings.md) for how to open the panel.

## Delete a chat

1. Tap the trash button on the chat row. On a computer, it shows when you point at the row.
2. In the **Delete chat** dialog, click **Delete**.

Deleting is permanent. It also stops any reply still being written for that chat.

If the chat has several branches, the dialog says how many and offers **Delete This Branch Only** or **Delete All N branches**. To manage branches without deleting the chat, see [Delete a branch](branches.md#delete-a-branch).

The app-wide setting **Confirm before deleting** controls these dialogs. It is on by default. Find it in **Settings → General**.

## Chat folders

Folders group chats inside one mode tab.

1. Open a tab that has at least one chat. **New Folder** appears under the tabs only then.
2. Click **New Folder**. The folder is named **unnamed** (then **unnamed 2**, **unnamed 3**).

| To do this                    | Do this                                                                                                                                                                                               |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rename a folder               | Double-click or double-tap it, or focus it and press <kbd>F2</kbd>. An empty name is ignored.                                                                                                         |
| Delete a folder               | Click the trash button on the folder row. A **Delete folder** dialog appears when the folder holds chats or folders. The chats move to the folder above it, or to the top level, and are not deleted. |
| Make a folder inside a folder | Click **New subfolder** on the folder row. Folders nest up to six levels: see [Folders inside folders](../characters/library-organization.md#folders-inside-folders).                                 |
| Move a folder into another    | Drag it onto the other folder's name, or click **Move folder** on its row.                                                                                                                            |
| Reorder folders               | Drag a folder up or down. The sort menu switches to **Custom**.                                                                                                                                       |
| Move a chat into a folder     | Drag the chat row onto the folder. On a touch screen, press and hold the chat for about half a second first.                                                                                          |
| Take a chat out of a folder   | Drag it onto the empty area below the folders.                                                                                                                                                        |

With several chats selected, dragging one moves the whole selection. Chats outside folders are listed below the folders.

## Search, sort and filter

### Find a chat by name

Each tab has a search box. Its placeholder is **Search conversations**, **Search roleplays** or **Search games**. Type a word. It matches chat names, tags and character names, not message text.

### Find a message in all chats

1. Tap **Search all chats**, the button beside the sort menu.
2. Type your words.

It searches every chat and can filter by mode, character, sender and date.

The sort menu (**Sort chats**) has these options:

| Option              | Order                                                                                                                                     |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Custom**          | Your folder order.                                                                                                                        |
| **Manual order**    | Chats in the order you drag them. With a keyboard, focus a chat and press <kbd>Alt</kbd>+<kbd>Up</kbd> or <kbd>Alt</kbd>+<kbd>Down</kbd>. |
| **Recent**          | Most recently active first. This is the default.                                                                                          |
| **Newest**          | Most recently created first.                                                                                                              |
| **Oldest**          | Oldest first.                                                                                                                             |
| **A-Z** and **Z-A** | By name.                                                                                                                                  |

When any chat in the tab has a tag, a **Tags (N)** button appears. Click it to open the tag list:

- Click a tag to show only chats with it. Click it again to hide chats with it instead (the tag shows as **− tag**). A third click removes it from the filter.
- With several tags, choose **Any (OR)** to show chats with any of them, or **All (AND)** for chats with all of them.
- Click **Clear** to remove every tag filter.

This panel cannot add tags to a chat.

## Selecting multiple chats

1. Click **More actions** (the **⋯** button beside the sort menu), then **Select chats**.
2. Click each chat you want. Rows show a checkbox instead of opening.
3. Use the bar at the bottom, which shows how many chats are selected.

**Export** downloads the selected chats as one `.zip` file of `.jsonl` files (see [Export several chats at once](export-import.md#export-several-chats-at-once)). **Delete** asks you to confirm in a **Delete Chats** dialog, then removes them. **Move** puts them in a folder you pick. To leave selection mode, click **Done** in the bar, or choose **More actions → Cancel selection**. Switching tabs also clears the selection.

### Applying a profile to several chats

On the Conversation and Roleplay tabs, **Profile** applies a [settings profile](settings-profiles.md) to every selected chat. Pick **Default** to put them back on the default settings, which turns autonomous messages off. Cross-chat awareness is on by default, so applying **Default** leaves it on. To turn both off in many chats at once, save a profile with both off and apply that one.

1. Select the chats, then click **Profile**.
2. Pick a profile from the list.
3. Confirm in the dialog.

The chats take the profile's settings and use that profile from then on. Their messages, characters, Model, prompt preset and persona stay as they are. To switch the Model, prompt preset and persona to the profile's as well, tick **Also switch their Model, prompt preset and persona to the profile's** before you confirm. The profile's lorebooks are added to each chat.

If a chat can't be changed, it stays selected and a message says how many chats were changed, so you can try again.

## Recent chats on the Home screen

The Home screen has a **Recent Chats** widget with your latest chats. Each shows its name, a mode badge and its last message. Click a chat to open it. With no chats, it reads **Your chats will show here**. See [Home widgets](../home/welcome.md#home-widgets).

## Related guides

- [Exporting and Importing Chats](export-import.md): file formats, import and bulk export.
- [Chat Branches](branches.md): branch groups and deleting branches.
- [Settings Profiles](settings-profiles.md): the profiles you can apply to many chats.
- [Windows, Panels and Layouts](windows-and-layouts.md#float-a-panel-beside-your-work-computer): float **Chats** in its own window.
