# Tabs, Split View and Unsaved Changes

In the new layout, every chat, character, persona, lorebook, preset and app you open gets a tab, so you can hop between them. This guide covers moving tabs around, tab groups, seeing two pages side by side, and what happens to changes you have not saved yet.

## Find your tabs

- **Computer and tablet held sideways:** the tabs sit in the top bar. Click one to go back to it.
- **Phone and tablet held upright:** tap the number button at the top right. **All tabs** shows every tab as a card. Tap a card to open it, or tap **Done** to go back. Along the bottom are **New tab** (opens Search; whatever you pick opens in a tab) and **AIO**, then a field that searches your tabs.
- **Library sections** such as Characters, Presets or Settings don't get a tab by themselves, since they are one click away in the Library. While one is on screen, the top bar shows it as a preview tab with its name in italics, after your other tabs; the next page or tab you open takes its place. Point at the preview tab for a reminder. To keep it in the top bar, double-click that preview tab, or drag the section from the Library list onto the tabs on a computer and drop it where you want it. It then stays until you close it, like any other tab.
- **The Chat settings button** shows only its name. Point at it to see the open chat's mode and model.
- **When tabs don't fit** in the top bar, the tabs get narrower, down to their symbol and the first letters of the name. The rest wait in the **More tabs** button (the arrow with a number) at the end of the tabs. Opening one of those shows it in the last spot while you're on it, without changing the order of your tabs.
- **Swipe the top bar** left or right on a phone to go to the next or previous tab.
- **Chat tabs** start with the chat's mode: its symbol in the mode's color and a short code, **CO** for Conversation, **RP** for Roleplay and **GM** for Game, then the chat's name. Two open chats with the same name and mode are numbered, such as "Luna · 2". When the top bar is full, chat tabs drop the short code and keep the symbol, so more tabs fit.
- **Other tabs** show their symbol (a character, a lorebook, a persona and so on) and the name. A chat and a character that share a name both keep the plain name, since the symbol tells them apart. Two open tabs of the same kind with the same name are numbered the same way.

## Tabs keep your place

Going back to a tab puts you where you left it:

- **Editors** open on the same page, section or entry: the preset page and Prompt order section you were editing, the lorebook entry with its search and sort, the gallery or sprite tab of a character or persona, and sections you added to a card.
- **Scrolling** comes back too, in editors, lists and chats. A chat you had scrolled up in opens at that spot instead of the newest message.
- Opening something at a given spot on purpose, such as Professor Mari showing you a field, still goes to that spot.

Places are kept until you close the tab or reload the page.

## Move, group and close tabs

Right-click a tab on a computer, or press and hold it on a touch screen, to open its menu:

- **Move left** and **Move right** move the tab one place. On a computer you can also drag it.
- **Add to new group** puts the tab in a group. On a computer you can also drag a tab onto another tab and rest it there for a moment: when the other tab lights up, drop it and the two become a group (drop it on a group to add it). A quick drop only moves the tab. Holding Shift while you drop groups straight away. While you are on a grouped tab, the group's tabs get a whole row of their own under the top bar, like Vivaldi's tab stacks. The row starts with the group's name and how many tabs it holds: click it to rename the group, ungroup its tabs or close it. On a phone or an upright tablet, **All tabs** shows each group's tabs together under the group's name.
- **Close tab** closes it, and **Close other tabs** closes the rest.
- **Reopen closed tab** brings back the tab you closed last, in the place it had in the strip and in its group.

On a phone or an upright tablet, close a tab with the **X** on its card in **All tabs**. A **Tab closed** message with **Undo** shows for a few seconds: **Undo** puts the tab back where it was.

## Split view: two pages at once

On a computer, you can show two pages side by side, such as a chat and the character you are editing.

1. Drag a tab to the far left or right edge of the page. You can also drag the logo (for Home), a Library section (Settings too), a chat from the Chats list, or the **Docs** button.
2. Drop it. The page splits: what you dragged on that side, and the page you were on beside it.

Or right-click a tab (press and hold on a touch screen) and choose **Open in split view**.

Each side works on its own: a reply can stream on one side while you edit on the other. Saves on either side show on the other at once.

- **The second side's bar** shows what it holds, a **Chat settings** button for a chat, then **Swap sides**, **Show only this page** and **Close split view**.
- **Tabs:** the top bar's tabs, the Chats list and the Library open things on the main side. The tab shown on the second side is marked; click it to trade the two sides. Closing either tab ends the split.
- **Size:** drag the divider between the sides. Double-click it to make them even. With the divider focused, the arrow keys move it too.
- **Narrow sides:** each side picks its layout from its own width. Below about 900 pixels a side switches to the tablet layout, and below about 560 to the phone layout. This goes for the main side too: the top bar, the Chats list and the Library pane stay where they are and keep opening things there, and the side gets a slim bar of its own with **Swap sides** and **Close split view**. A side with unsaved changes or a reply still being written keeps its layout until you save or the reply is done.
- **Settings** work on either side. A setting changed on one side shows on the other at once, and each side keeps its own open category.

Split view needs room for two pages. Phones never split. A tablet held sideways splits once its side panels are closed. When the window gets too narrow, the second page is put away, and the split comes back when there is room again.

## Unsaved changes

When you edit a character, persona, lorebook, preset, agent, connection or regex script and leave it without saving (another tab, a chat, Home or a Library section), your changes wait in that tab. Nothing asks you first:

- The tab shows a small pencil next to its name, in the top bar and in **All tabs**, even after a reload.
- Go back to the tab and your changes are there again, still unsaved. Press **Save** to keep them.
- **Regex scripts, Connections and Agents** open their items inside the section's page, so the section's tab (such as **Regex scripts**) holds the changes. The tab stays in the top bar with the pencil while changes wait in it, and the script or model shows the pencil in the list too. Click the tab to go back to the item with its changes. Moving from one script to another in the list works the same way.
- **Custom tools**, **Chat setups** and new items you have not saved yet (a new character, script or agent) ask before you leave them, since they have no saved copy to keep the changes on.
- Your changes are also kept in this browser about a second after you stop typing (at most five seconds apart while you type), so a reload, a crash or a closed tab loses at most a moment of typing. After a reload, the editor shows a bar with **Restore** and **Discard**.

If the same card was saved on another device after you started your changes, **Restore** puts back only the fields you changed and keeps the rest of the newer version.

### Closing a tab with unsaved changes

Closing the editor you are in asks **Save**, **Don't save** or **Keep editing**. Closing a tab whose changes are waiting asks:

- **Open to save** goes to the tab so you can press **Save**.
- **Don't save** throws the changes away and closes the tab.
- **Keep tab** leaves everything as it was.

**Close other tabs** and **Close group** never close a tab with waiting changes. They tell you how many they kept.

Deleting a character, persona, lorebook, preset, agent or regex script closes its tab and drops any changes waiting for it.

### Editing a message

A message you are editing is kept too. If you go to another chat or tab before you press **Save** or **Cancel**, the editor is open again with your text when you come back.
