# Windows, Panels and Layouts

Marinara lets you arrange your screen: float panels such as Settings or Characters beside the chat, float an editor over the chat, and move, pin and pop out the windows inside a chat. Each chat remembers its own arrangement, and you can save a favorite layout for new chats.

## Float a panel beside your work (computer)

Settings, **Chats**, **Characters**, **Personas**, **Lorebooks**, **Presets**, **Connections** and **Agents** can each float in their own window. They all work the same way. Settings is the example here.

Floating needs an app window at least 1024 pixels wide, outside the phone layout. In a narrower window, or in the phone layout, the panels open in the sidebar. They float again once the window is wide enough.

1. Open Settings. It opens in the sidebar.
2. Click **Float Settings** in its header (the picture-in-picture button).

Settings opens in its own window, near the middle of the screen the first time, then where you last moved it. For a few seconds, its header says **Drag and drop it**.

The gear icon and every link into Settings then open the floating window, where you left it. The top-bar buttons of the other panels do the same. Floating and docking keep your place: the search, the open folders and the scroll position stay as they were.

### Pull a panel out by dragging

- From the sidebar: drag the panel's header firmly. The panel resists at first, then detaches into a window under your pointer. If you let go before it detaches, it snaps back.
- From its top-bar button: press the button and drag firmly away from it. The button stretches toward your pointer, then the panel opens from it as a window, at the position it had before. A quick swipe must travel further to open the window, so brushing across the top bar does not pull a panel out. A click on the button still opens and closes the panel.

If you detach a panel by mistake, then while you still hold it, bring it back to where you started and let go, or drop it on the sidebar's edge, and it returns to the sidebar. If you drag the window to that edge later, it docks next to the sidebar instead.

### Move, resize and dock a panel

- Drag its header to move it. Drag an edge or a corner to resize it. A floating window can move over docked panels, such as the sidebar.
- Drop it at the left or right edge of the screen to dock it there. The app resizes the rest of the screen to make room. Drag its inner edge to change how wide it is. An outline shows where the window will dock. The edges are the screen's edges, also when other panels are docked there.
- Drop it at the top edge to fill the screen below the top bar, up to the sidebar while the sidebar is open. To make it bigger, drag its edge over the sidebar.
- Each screen edge holds one panel. If you drop a panel on an occupied edge, or open a panel that was docked there, the other panel undocks into its own floating window.
- [Professor Mari](../home/professor-mari.md#float-her-beside-your-work-computer) stays at her screen edge, and a panel docks next to her. While docked, she also stays above floating windows.
- Docked windows always leave room for every top-bar button. A docked window can't be widened past that point. An edge with no room left shows no outline, so the window stays where you let go. If the docked windows later stop fitting even at their narrowest (because the app window shrinks or the sidebar opens), the panel you docked last undocks into its own floating window.
- Several panels can float at once. Click a window to bring it to the front. Docked panels stay below the floating windows.

### What a wide window shows

- Settings shows its six tabs in one row. Choose **All settings** to see the sections in two columns.
- Characters, Personas, Lorebooks and Presets show their rows in two columns, and three in a very wide window. Agents shows its cards in columns too.
- Connections opens wide enough to show what you open (the **Jobs** tab, a device or another model list) next to its list.
- Chats keeps one column. While it floats, the **Chats** button opens and closes its window, and a chat you pick in the window opens behind it while the window stays open.

### Edit from a floating panel

Open a character, persona, lorebook, preset, model or agent from its floating window (or a regex or function in **Presets**, or **Browse agents** in **Agents**), or create a character, persona or preset there. While you edit, the window moves into the sidebar so it doesn't cover the editor, and you can still switch items from the list.

When you close the editor, the list returns to its window in the same position, and the sidebar shows what it showed before. If you opened something else in the sidebar while editing, that stays, and the window stays closed until you click its button. A docked window, or a panel in the sidebar, stays where it is.

### Put a panel away or close it

- Drop it on its own top-bar button. While you drag, that button glows. Near it, the button glows brighter and wiggles (with reduced motion on, it only glows brighter). Let go there to close the panel. The sidebar does not change. If you start dragging right beside the button, move away from it first.
- Click **X**, or press <kbd>Esc</kbd> inside the window. In a text field that has text, <kbd>Esc</kbd> applies to the field, not the window: click **X**, or leave the field first. The window shrinks into its top-bar button, so you can see where to reopen it. A panel in the sidebar does the same when you close it. With reduced motion on, both close at once.
- Click **Dock Settings back into the sidebar** (the same button as **Float Settings**) to return it to the sidebar. **Reset Appearance** in **Settings → Appearance** does this for every panel.

After a panel is put away on its button, clicking the button opens it in the sidebar again.

### Clear the screen with Home

Click **Home** (the logo) to close every floating window and any editor that is floating or open as a full page. The sidebar, windows docked at an edge or filling the screen, and editors docked that way stay open. A library that moved into the sidebar while you were editing returns to its window.

When a character, persona, lorebook or preset editor closes this way, your changes are saved. A function, regex script or agent with unsaved changes asks first, and **Cancel** leaves everything as it was.

## Float an editor over the chat (computer)

The character, persona, lorebook, preset, function, regex and agent editors open as a full page, and so does an agent's settings page from its package. To keep reading the chat while you edit, float the editor:

1. Click **Float** in the editor's header (the picture-in-picture button). It is named after the editor: **Float Character**, **Float Agent** and so on. Or drag the header down firmly.
2. The editor tears off into a window over the chat. The chat keeps working underneath, and your unsaved input is kept.

How the floating editor behaves:

- It moves, resizes and docks at the screen edges like a floating panel, and overlaps with the panel windows: click one to bring it to the front.
- A narrow window shows the narrow layout. In the section editors, pick a section from the list at the top. The agent editor stacks its settings in one column.
- Its header names the editor (**Character**, **Persona** and so on) and has **Back to a full page** (the picture-in-picture button) and **Close the editor**.
- All these editors share one window: open a lorebook from a character, and it opens in the same window. The next editor you open also floats, in the same position.
- Pick another chat while the editor floats, and the editor stays open over it. Docked at an edge or filling the screen, it also stays open when you click **Home**.
- <kbd>Esc</kbd> inside the window goes back one step, like the editor's **Back** button. **Close the editor**, or <kbd>Esc</kbd> on its last step, shrinks the window into its panel's top-bar button.
- Drop the window on its panel's top-bar button to close it: **Characters**, **Personas**, **Lorebooks**, **Presets** (for presets, functions and regex scripts) or **Agents**. The next editor opens as a full page again. A function, regex script or agent with unsaved changes cannot be dropped there: save it first, or use **Close the editor**.
- A package page that has its own header has no **Float** button. It floats only when the last editor you opened floated.
- Professor Mari does not dock beside a floating editor. She keeps her own window.

In the phone layout, editors open as a sheet.

## Move, pin and lock a chat window

On a computer, **Chat Settings** floats over the chat, and its contents rearrange to fit its size. A window opens below its button the first time, and at its saved position after that. Popped-out sections and control windows work the same way.

- Move it: drag its title bar. Or focus the title bar and use the arrow keys, with <kbd>Shift</kbd> for larger steps.
- Resize it: drag an edge or corner. Or focus the bottom-right handle and use the arrow keys.
- Pin it: click **Pin**. A pinned window stays open when you click elsewhere and reopens after a refresh. An unpinned window closes when you click outside it or press <kbd>Esc</kbd>, unless you are typing or using an open menu.
- Lock it: click **Lock**. The window cannot move or resize, and its button cannot be moved. You can still open it.
- Close it: click **X**.

Windows stay inside the chat area. A window or button can sit beside the message box but never covers it. On a phone, Chat Settings opens as a full-width panel that fits above the keyboard.

To move the sliders button that opens Chat Settings, see [Opening Chat Settings](chat-settings.md#opening-chat-settings).

## Pop a section out into its own window

Pop out a section of Chat Settings to give it its own window.

1. Click the **Pop out** button on the section (the box with an arrow, beside its **?**). On a computer you can also drag the section's title out of Chat Settings.
2. Move, resize, pin or lock the new window like Chat Settings. It starts unpinned, so clicking elsewhere collapses it to a button.
3. To put it back, click **Put back in Chat Settings** (the curved arrow beside **X**), or drag the window onto Chat Settings.

**X** collapses the section to a small button with its icon. Drag the button where you want it and click it to reopen the window. Trackers pop out of the Trackers window the same way, and their return button is **Put back in Trackers**.

On a phone, popping out closes Chat Settings and adds the section to the **Chat tools** menu. Tap the three dots, then the section's round icon. Tap **Put back in Chat Settings** to return it.

### The phone's Chat tools menu

The movable three-dot button contains the tools you took out of Chat Settings. Tap it to show round icon buttons, then tap a tool. Tap the dots again to hide them. Tracker buttons, the Game Map button and Character Profiles are not part of this menu.

Drag the three-dot button to move the menu. Open it and use the lock at the top to fix it in place. While unlocked, drag a tool up or down to reorder it, or focus it and use the arrow keys. Locking stops both moving and reordering. The menu uses your chat widget style.

## Control windows and their buttons

Some tools open their own small windows: a Game's **Game controls**, **Session**, **Volume** and **Game Assets**, **Connected chat**, and controls from installed packages.

On a computer, these buttons start near the top right of the chat. Click one to open its window. Closing the window brings the button back. On a phone, they are in the **Chat tools** menu and open as full-width panels.

To keep one inside Chat Settings, open its window and choose **Put back in Chat Settings**. Use the section's pop-out button to separate it again. **Reset View** restores the starting arrangement.

Drag a button to move it. Nearby buttons line up as you drag. Hold <kbd>Alt</kbd> to place it freely, or use the arrow keys while it is focused. Conversation **Calls** stays a regular button. In Game, **Character Profiles** and the phone's **Map** button are movable, and their lock keeps each game's positions. For the Game's HUD panels, see [Move and lock panels](../game/hud-widgets.md#move-and-lock-panels).

## Each chat keeps its own layout

Each chat remembers window sizes and positions, pins and locks, popped-out sections and button positions. Phone positions and the Chat tools order and lock are saved apart from desktop positions.

To start over in one chat, click **Reset View** (the circular arrow) in the Chat Settings title bar and confirm. Popped-out sections return to Chat Settings, and window sizes, positions, pins and locks reset to the chat's starting layout.

## Choose a layout for new chats

The star beside **Reset View** (**Favorite layout**) makes your current arrangement the starting layout for new chats in the same mode. Conversation, Roleplay and Game each have their own favorite.

1. Arrange the windows and buttons. Put tools inside Chat Settings or pop them out.
2. Hide the layout tips if new chats should hide them too.
3. Click the star. The star is filled when the current layout, tips and Scoped Regex Scripts mode match your saved favorite.

The favorite saves positions, sizes, pins, locks, popped-out or docked tools, the layout tips choice and the chat's [Scoped Regex Scripts](../extending/regex-scripts.md#the-per-chat-scoped-regex-scripts-setting) mode. A chat on **Use preset default** saves no mode, so new chats follow their prompt preset. The favorite does not include characters, the model, AI settings or messages.

To replace the favorite, change the arrangement and click the star again. To stop using it, click the filled star. This only affects chats you create afterward. A fresh installation has no favorite: the sections are inside Chat Settings, and the control windows start as buttons near the top right of the chat.

A [settings profile](settings-profiles.md) with its own saved layout takes priority over the favorite when applied. A profile without one leaves the arrangement in place. Profiles still apply their own layout tips setting and Scoped Regex Scripts mode.

## Change how chat windows look

**Settings → Appearance → App Style → Chat widget style** changes the look of movable chat buttons, windows and sections in all three chat modes: **Default**, **Dottore** or **Prof. Mari**, with your own font, shape and colors. **Button size (px)** sets the size of movable chat buttons. These choices never move your windows. See [Chat widget style](../appearance/appearance-settings.md#chat-widget-style) for every control.

## Related guides

- [Chat Settings Overview](chat-settings.md): the sections inside Chat Settings.
- [Settings Profiles](settings-profiles.md): save a layout with other chat settings.
- [Settings Overview](../settings/settings-overview.md): the Settings panel and its tabs.
- [Appearance Settings](../appearance/appearance-settings.md): sidebar side, **Reset Appearance** and other app-wide looks.
- [Game Mode: HUD Widgets](../game/hud-widgets.md): move and lock a game's panels.
