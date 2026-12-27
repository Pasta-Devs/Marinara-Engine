# Managing Your Chat List

Your chats live in the sidebar on the right, under **Chats**. Click **Library** at the top right to show the sidebar, then pick **Chats** in the switch at its top (the other side is **Library**). While the sidebar shows the Library, the **Library** button is lit; click it again to hide the sidebar. While it shows **Chats**, the button switches it to the Library instead. On a phone or tablet, tap the stack button at the top right; the sidebar slides over the page with the same switch. Use the Chats list to start, find, sort, organize and delete chats.

## The chat list and mode tabs

At the top are **Import**, **New folder**, **Select chats**, **Archived chats**, **Recently deleted** and **New**. On a phone, all but **New** are in the **⋯** menu beside it. Under them are three mode tabs, each with how many chats it holds. Each tab lists only the chats of that mode. With no chat open, the list starts on the mode of your most recent chat; an open chat shows its own mode's tab. In a very narrow sidebar the tabs drop their icons and counts first, and only then shorten **Conversation** to **Convo**.

| Tab              | Mode                                                  |
| ---------------- | ----------------------------------------------------- |
| **Conversation** | Conversation: a messaging-style chat.                 |
| **Roleplay**     | Roleplay: a scene with characters and world tracking. |
| **Game**         | Game: a single-player RPG run by the AI.              |

Each row shows the chat name and the avatars of its characters. In Conversation chats, a colored dot on an avatar shows that character's status. A red badge is the count of unread messages. A row with a small branch icon and a number is a chat with several branches, grouped into one row. See [Chat Branches](branches.md). At its end, a row shows when the chat was last used and how many messages it has. Turn either off in **Settings → Appearance → Layout**. On a phone with a large text size, they are left out so the name has room. Last on the row is **More actions** (⋯). It opens the same menu as right-clicking the row: **Rename**, **Tags**, **Move to folder**, **Pin**, **Export**, **Archive** and **Delete**, in the same order as a Library row's menu. **Move to folder** shows only once the tab has at least one folder. On a touch screen it opens that menu as a sheet, the same one you get by pressing and holding the row. Branch rows and folder rows have a ⋯ menu too. In a narrow sidebar, the ⋯ shows when you point at the row. On a computer, pointing at a row also shows a peek of the chat.

Pinned chats lead the list. To pin one, click its ⋯ or right-click it (or swipe it left on a touch screen) and choose **Pin**.

## Archive a chat

Archive a chat to put it away without deleting it. It keeps all its messages and settings.

1. Click the chat row's ⋯, or right-click the row, and choose **Archive**. On a touch screen, you can also press and hold the row and tap **Archive**.

The chat leaves the Chats list and **Recent chats** on Home, together with all its branches. An **Archived "…"** message with **Undo** shows for a few seconds. An archived chat sends no messages on its own. Search (<kbd>Ctrl</kbd>+<kbd>K</kbd>) still finds it, below the chats that are not archived, and marks it **Archived**.

To see your archived chats, click **Archived chats** (the box) at the top of the Chats list. On a phone it is in the **⋯** menu beside **New**. The list then shows only archived chats, with **Showing archived chats** above them. Click **Back to all chats** to leave. If every chat in a tab is archived, the empty tab offers **Show archived chats** too.

To bring a chat back, open **Archived chats**, click the row's ⋯ and choose **Unarchive**.

## Start a chat

Before you start: add at least one connection in **Connections**. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

1. Click the tab for the mode you want.
2. Click **New** at the top of the list. Its tooltip is **New Conversation**, **New Roleplay** or **New Game**, to match the tab. You can also start one from **Conversation**, **Roleplay** or **Game** on Home.

Marinara creates the chat and opens its setup page in a new tab: one page with the main choices and **More options** for the rest. See [Conversation Mode: Getting Started](../conversation/getting-started.md), [Roleplay Mode: Getting Started](../roleplay/getting-started.md) and [Game Mode: Getting Started](../game/getting-started.md). Until you finish the setup, the chat stays out of the list. If you leave the setup and choose to keep it, it shows up as **Setup not finished**, so you can come back to it. The chat starts with the name **New Conversation**, **New Roleplay** or **New Game**. Once you pick its characters, it takes their names, such as **Luna** or **Luna, Sam**, whether you started it from Home, the Chats list or a character's page. If another chat already has that name, the new one is numbered: **Luna (2)**, **Luna (3)**. The mode isn't part of the name, because every list shows it beside the name. If you pinned a default chat setup for Conversation or Roleplay, Marinara applies it to the new chat. See [Chat Setups](settings-profiles.md).

If it did not work: with no connection saved, the **New connection** window opens instead of a chat. Pick a service, click **Connect**, then choose a model. The full steps are in [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

## Import a chat

You can import a `.jsonl` chat log from SillyTavern or Marinara.

1. Click the tab for the mode the chat should land in.
2. Click the **Import** button (the download arrow) at the top of the list. Its label is **Import SillyTavern or Marinara chat JSONL**.
3. Choose your `.jsonl` file.

Marinara creates the chat, opens it, and shows **Imported N messages**. For export formats and bulk export, see [Exporting and Importing Chats](export-import.md).

If it did not work: a small message at the bottom of the screen reads **Import failed** with the reason. Only `.jsonl` files are accepted.

## Rename a chat

The chat name is for you only. It is not sent to the model.

1. Open the chat, then open **Chat settings**.
2. In **Chat name**, click the current name.
3. Type the new name, then press <kbd>Enter</kbd> or click the checkmark.

See [Chat settings](chat-settings.md) for how to open the panel.

## Delete a chat

1. Click the chat row's ⋯, or right-click the row, and choose **Delete**. On a touch screen, you can also swipe the row to the left, or press and hold it, and tap **Delete**.
2. The chat goes to Recently deleted at once. If you turned on **Confirm deletes you can undo**, a **Delete "chat name"?** dialog asks first: click **Delete**.

The chat leaves the list at once, and a **Moved … to Recently deleted** message with **Undo** shows for a few seconds. **Undo** puts the chat back as it was (and opens it again if it was open). Once the message closes, you can still get the chat back for 30 days: see [Recently deleted](#recently-deleted). The delete also stops any reply still being written for that chat. To delete many at once, see [Selecting multiple chats](#selecting-multiple-chats); a delete of several chats has one **Undo** for all of them.

If the chat has several branches, a dialog says how many and gives two choices:

- **Delete This Branch Only** removes the branch you clicked.
- **Delete All N branches** removes every branch in the group.

To manage branches without deleting the chat, see [Chat Branches](branches.md).

The app-wide setting **Confirm deletes you can undo** decides whether Marinara asks before a chat, character, persona, lorebook or preset goes to Recently deleted. It is off by default, because **Undo** and **Recently deleted** bring the item back. Find it in **Settings → General → Confirmations & help**. Deleting for good (**Delete now** or **Empty trash** in Recently deleted) always asks.

### Recently deleted

Deleted chats, characters, personas, lorebooks and presets wait in **Recently deleted** for 30 days, then they are removed for good. To open it, click **Recently deleted** (the bin with a restore arrow) at the top of the Chats list. On a phone it is in the **⋯** menu beside **New**. Search (<kbd>Ctrl</kbd>+<kbd>K</kbd>) finds it too. You can also open it from **Settings → Data → Recently deleted → Open Recently deleted**.

The **Show** menu picks what the list holds: **Everything**, **Chats**, **Characters**, **Personas**, **Lorebooks** or **Presets**. The **Type** column says what each row is.

- **Restore** on a row puts that item back where it was. A restored character, persona, lorebook or preset keeps everything it was linked to: the chats that used it, lorebook links, avatar, sprites and gallery.
- **Delete now** removes that one item for good, with its pictures.
- **Empty trash** removes everything the list shows for good. This can't be undone.

## Chat folders

Folders group chats inside one mode tab.

1. Open a tab that has at least one chat.
2. Click **New folder** (the folder button at the top of the list). The new folder opens with its name box, filled with **unnamed** (then **unnamed 2**, **unnamed 3**). Type a name and press <kbd>Enter</kbd>.

| To do this                    | Do this                                                                                                                                                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Rename a folder               | Choose **Rename** in the folder row's ⋯ menu (or right-click the folder row), double-click or double-tap it, or focus it and press <kbd>F2</kbd>. An empty name is ignored.                                                          |
| Delete a folder               | Choose **Delete folder** in the folder row's ⋯ menu, or right-click the folder row. A **Delete Folder** dialog appears when the folder holds chats. The chats move to the folder above it, or to the top level, and are not deleted. |
| Make a folder inside a folder | Choose **New subfolder** in the folder row's ⋯ menu. Folders nest up to six levels: see [Folders inside folders](../characters/library-organization.md#folders-inside-folders).                                                      |
| Move a folder into another    | Choose **Move folder** in the folder row's ⋯ menu and pick where it goes, or drag it onto the other folder's name.                                                                                                                   |
| Reorder folders               | Drag a folder up or down. The sort menu switches to **Custom**.                                                                                                                                                                      |
| Move a chat into a folder     | Click the chat row's ⋯ (or right-click the row) and choose **Move to folder**, then the folder. Or drag the row onto the folder. On a touch screen, press and hold the chat, tap **Move to folder** and pick the folder.             |
| Take a chat out of a folder   | **Move to folder → No folder**, or drag it onto the empty area below the folders.                                                                                                                                                    |

With several chats selected, dragging one moves the whole selection. Chats outside folders are listed below the folders. An open folder with no chats says **Empty. Drag chats here.**, so the chats listed after it are not mistaken for its own.

## Search, sort and filter

### Find a chat by name

Each tab has a search box. Its placeholder is **Search conversations**, **Search roleplays** or **Search games**. Type a word. It matches chat names, tags and character names, not message text. When nothing matches, the list offers **Search all chats for "…"**, which looks for your words inside the messages of every chat.

### Filter by tag

Click **Tags** (the tag button beside the search box). Pick one or more tags, or **Untagged**. The button shows how many you picked. A chat and its branches count once. Add tags to a chat with **Tags** in its ⋯, right-click or swipe menu.

### Find a message in all chats

Press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> (<kbd>⌘</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> on a Mac), or search for it with the **+** button (Search) in the top bar. It searches every chat and can filter by mode, character, sender and date.

### Sort

The sort menu (**Sort chats**) has these options:

| Option                                    | Order                                                                                                                                     |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Custom**                                | Your folder order.                                                                                                                        |
| **Manual order**                          | Chats in the order you drag them. With a keyboard, focus a chat and press <kbd>Alt</kbd>+<kbd>Up</kbd> or <kbd>Alt</kbd>+<kbd>Down</kbd>. |
| **Recent**                                | Most recently active first. This is the default.                                                                                          |
| **Newest**                                | Most recently created first.                                                                                                              |
| **Oldest**                                | Oldest first.                                                                                                                             |
| **A to Z** and **Z to A**                 | By name.                                                                                                                                  |
| **Most messages** and **Fewest messages** | By the number of messages in the chat, branches included.                                                                                 |

Each row shows its number of messages after its age. A chat with branches counts the messages it shares with its branches once, and a collapsed row shows the total for the chat and all its branches. The sort you pick follows you to your other devices.

The list shows 40 chats at first and adds the next 40 as you scroll near the end.

## When the list updates

To keep the app fast, the Chats list doesn't reload itself all the time:

- It updates at once when you make, change or delete a chat on this device.
- Changes from another device (a chat you started on your phone, say) show up when you come back to the app from another app or browser tab: the list refreshes once at that moment, and so do the open chat (its messages and settings, such as its background) and your settings and theme.
- Switching to a chat's tab checks that chat's settings again, so a background changed elsewhere shows.
- A chat that is open on screen checks every 15 seconds, and whenever you come back to it, whether another device added a turn, a swipe or an edit to its newest message. If so, the new turns appear on their own, and the Chats list refreshes too. It waits while this device is writing a reply or saving a change.
- The server can't push other changes to your device. If two devices are open side by side, switch away from the app and back to see the other one's changes to settings, older messages or other chats.

## Selecting multiple chats

1. Click the checkmark button (**Select chats**) at the top of the list.
2. Click each chat you want. Rows show a checkbox instead of opening.
3. Use the bar at the bottom, which shows how many chats are selected.

**Export** downloads the selected chats as one `.zip` file of `.jsonl` files. **Delete** removes them (if **Confirm deletes you can undo** is on, a **Delete N chats?** dialog asks first), and a **Moved N chats to Recently deleted** message with **Undo** shows for a few seconds. **Undo** puts every one of them back; after that, restore them from [Recently deleted](#recently-deleted) within 30 days. Click the checkmark button again to leave selection mode. Switching tabs also clears the selection.

### Applying a chat setup to several chats

On the Conversation and Roleplay tabs, **Chat setup** applies a [chat setup](settings-profiles.md) to every selected chat. Pick **Default** to put them back on the default settings, which turns autonomous messages off. Cross-chat awareness is on by default, so applying **Default** leaves it on. To turn both off in many chats at once, save a chat setup with both off and apply that one.

1. Select the chats, then click **Chat setup**.
2. Pick a chat setup from the list.
3. Confirm in the dialog.

The chats take the chat setup's settings and follow it from then on. Their messages, characters, Model, prompt preset and persona stay as they are. To switch the Model, prompt preset and persona to the chat setup's as well, tick **Also switch their Model, prompt preset and persona to the chat setup's** before you confirm. The chat setup's lorebooks are added to each chat.

If a chat can't be changed, it stays selected and a message says how many chats were changed, so you can try again.

## Recent chats on the Home screen

The Home screen has a **Recent chats** widget with your latest chats. Each shows its name, a mode badge, when it was last played and the start of its last message. Chats are in the same order as the sidebar's **Recent** sort: newest message first. A regenerated or continued reply counts as new. Click a chat to open it. With no chats, it reads **Your chats will show here**. See [Home widgets](../home/welcome.md#home-widgets).
