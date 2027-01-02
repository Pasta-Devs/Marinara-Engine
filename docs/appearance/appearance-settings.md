# Appearance Settings

The **Appearance** tab changes how Marinara looks: colors, text size, chat layout and message styling for each chat mode.

Looking for something else?

- A different font: [Custom Fonts and Google Fonts](fonts.md).
- A chat background image: [Chat Backgrounds](chat-backgrounds.md).
- A custom theme (**Settings → Appearance → Theme library**): [Custom CSS Themes](custom-css-themes.md).
- A character's own look in chat: [Card CSS Theming Guide](card-css-theming.md).

## Opening the Appearance settings

1. Open **Settings**.
2. Select the **Appearance** tab.
3. Choose a topic, or select **All settings**.

The topics are **App style**, **Theme library**, **Text & scale**, **Tracker panel**, **Conversation presentation**, **Roleplay presentation**, **Game presentation**, **Atmosphere** and **Backgrounds**.

To start over, click **Reset appearance** at the top of **App style**. It resets the whole tab to Marinara defaults, clears the current chat's background, and turns off any active theme from the Theme library.

## App appearance

### Color scheme and Visual style

In **App style**, the **Color scheme** dropdown has **Dark** (the default) and **Light**. The app changes at once. Colors with separate dark and light defaults follow it until you set your own.

**Visual style** has two cards. **Default (Marinara)** is a retro Y2K look with glow effects. **SillyTavern** is a clean, minimal look. It changes the look only and has nothing to do with importing from SillyTavern.

### App background and Accent color

**Accent color** accepts a plain color or a gradient, a smooth blend of two or more colors. Clear it with **Reset to default** to return to the default.

| Setting          | What it colors                                                                                   | Default                                              |
| ---------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| **Accent color** | Buttons, active icons, focus rings, highlights, panel outlines and the controls around the chat. | **Marinara gradient**, a pink, orange and cyan blend |

To change the background of the main app shell, use **UI editor** in **App style**:

1. Open the dropdown that shows **Choose what to change…** and select **Whole app**.
2. Click **Background** and pick a color or a gradient.
3. Click **Save**.

Without a saved background, the app uses `#121114` in Dark and `#faf8ff` in Light. To return to it, open **Whole app** again and click **Reset to default**.

A value such as `#121114` is a hex color code, a short way to write a color.

Two switches change how the accent behaves. Only one can be on at a time.

- **Pulse accent colors** animates your accent. Solid colors brighten and darken, and gradients cycle through their colors. It is off by default.
- **RGB mode** cycles the accent through a rainbow. Your saved **Accent color** stays unchanged. It is off by default.

If your device asks for reduced motion, both animations are skipped.

**Tint menus with the accent color** (off by default) adds a see-through tint of your accent color to every menu, list and pop-up, on phones too. The tint is stronger at the top left and fades toward the bottom right. It changes color along with **Pulse accent colors** and **RGB mode**. If neither is on and your accent is a gradient, the tint uses the gradient's main color. Very bright accents are toned down in Dark, and very dark ones in Light, so the text stays readable. The floating windows keep their own color.

### Other App style controls

- **Marinara mouse pointer** (on by default) uses Marinara's accent-colored cursor. Turn it off for your system cursor, or to let a custom theme control it.
- **Reduce motion and effects** stops decorative animation, ambient particles, rotating previews and gradual text reveal. Marinara also does this when your device asks for reduced motion. The desktop app turns the setting on when you turn off **Hardware acceleration** in [the menu of its tray icon](../installation/desktop-app.md#use-the-tray-icon). You can turn it off again.
- **Show dice rolls as text** (off by default) shows each dice roll as a short line of text with the dice, their results and the total, instead of animated dice. Rolls still happen, and the model and the game still get their results. It applies in every chat mode, including the dice inside skill checks.
- **Desktop sidebar width** sets the width of the sidebar on a computer, from 280 to 480 px. **Chats** and the panels, such as **Characters** and **Settings**, all open in this one sidebar. **Reset width** sets it back to 320 px. You can also drag the sidebar's inner edge. Phones and tablets keep their full-screen panels.
- **Sidebar side** docks the sidebar on the **Right** (the default) or the **Left** of the window. With **Left**, the top bar mirrors: **Chats** and the panel buttons move to the left, and **Home** moves to the right. Phones and tablets mirror the top bar too: on an upright phone, the **More** button moves to the left and its menu opens from there. Their panels still open full screen.
- **Compact app header** puts the top bar and the **Home** tabs on one row. Pinned apps come first when space is tight.
- **Full-width top bar** places the desktop sidebar and docked windows below the top bar, so its buttons stay in place.
- **Seasonal themes** (on by default) puts up decorations and switches Mari on holidays. Holiday Maris unlock on the same days even when it is off.
- **Chat settings in the top bar** (off by default) moves the **Chat settings** button into the top bar on a phone or narrow window (under 768 pixels wide), next to the **More** button, instead of floating over the chat. It works in every chat mode. Wider windows keep the floating button.

### App icon

The desktop app and the phone apps can show a different icon. Browsers do not have this setting, and neither does the Termux APK.

1. Open **Settings → Appearance → App style**.
2. Under **App icon**, pick one of the seven icons.

To return to the usual icon, pick **Default**.

| App             | What shows your icon                                                                 |
| --------------- | ------------------------------------------------------------------------------------ |
| Android         | The home screen and the app list, a few seconds after you leave the app.             |
| iPhone and iPad | The Home Screen, at once. The system shows a message about it.                       |
| Windows         | The window, the taskbar and the notification area. Shortcuts keep the default icon.  |
| macOS           | The Dock, while the app is open.                                                     |
| Linux           | The window and the system tray. The dock and the app menu may keep the default icon. |

The app keeps this choice on the device you made it on. It is not in your backups or profile, and your other devices keep their own icon. An update of the app does not change it.

### Chat widget style

**Chat widget style** restyles movable chat buttons, windows and sections. It needs no CSS.

1. Open **Settings → Appearance → App style**.
2. At the bottom of **App style**, find **Chat widget style**.
3. Pick a style.

| Style          | Look                                                                                                                              |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Default**    | The original look.                                                                                                                |
| **Dottore**    | Icy blue instrument frames, pale metal edges and cut corners.                                                                     |
| **Prof. Mari** | Gold-trimmed storybook frames, gemstone blues and Primogems on window titles. Its buttons use the same background as its windows. |

When the phone app runs Marinara on the phone itself, it has no **Dottore** style.

Each style has its own font, works in light and dark mode, and styles buttons, windows and expandable sections together. Choosing a style resets **Font**, **Shape** and all three colors. Your window positions stay.

You can change these separately:

- **Font** and **Shape** follow the style (**Preset font**, **Preset shape**) until you pick another. The **Font** list includes fonts you installed in Marinara.
- **Border and button color** changes outlines and button icons. Icons use the first color of a gradient.
- **Background color** fills buttons, windows, expandable sections and editable fields.
- **Text color** changes widget text. Gradients appear on headings and labels, and editable fields use the first color.

Each color has a color picker for a solid color and a gradient option. **Reset color** beside a control follows the style's light or dark colors again. Decorative crests keep their original colors.

**Button size (px)** resizes movable chat buttons and their icons without changing **Display size**. Enter 32 to 96, or leave it empty for the default.

These choices sync to every browser that uses the same Marinara server. On a phone, the **Chat tools** menu follows the widget style too.

#### Use the widget style in the chat

Three switches below the color pickers apply the style to the chat. Each starts off and works on its own. Turning one off restores the usual chat styling for that part, and choosing another style keeps your switch choices.

| Switch                        | What it applies                                                                                                                                                                                                                                                                                                      |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Use widget font in chat**   | The widget font, for messages, input boxes and chat controls.                                                                                                                                                                                                                                                        |
| **Use widget shape in chat**  | The frame shape, for Roleplay messages (classic and visual novel), the Game dialogue box, input boxes and controls. Conversation messages keep their own shape.                                                                                                                                                      |
| **Use widget colors in chat** | The border, background and text colors for those areas, including Conversation messages. Your custom colors and gradients apply too. Quoted dialogue keeps each character's or persona's own dialogue highlight color. A message made of HTML, such as an agent's styled card, keeps the text colors it sets itself. |

The history buttons (**Load more**, **Show newer**) follow the switches like other chat controls. In Game mode they also cover side remarks, HUD widgets, the map panel, character sheets, logs, the Inventory, combat panels and dialogs. Professor Mari can create custom themes for these areas too.

A custom theme can override these styles. See [Ready-made chat window styles](custom-css-themes.md#ready-made-chat-window-styles).

### Display size and Chat font size

In **Text & scale**:

- **Display size** sets the base text size for the whole app on this device. The change applies at once. Choose one of these:

| Choice                | Size  |
| --------------------- | ----- |
| **Tiny**              | 12 px |
| **Small**             | 14 px |
| **Medium**            | 16 px |
| **Default**           | 17 px |
| **Large**             | 19 px |
| **Huge**              | 22 px |
| **Extra large**       | 26 px |
| **Extra extra large** | 30 px |
| **Maximum**           | 34 px |

- **Chat font size** is a slider for chat message text, from 12 px to 72 px. The default is 16 px.
- **Chat picture size** sets how large pictures appear in Conversation and Roleplay messages: **Small**, **Medium**, **Large** (the default) or **Full**, which has no height limit. At **Full**, pictures in message text also fill the message width. A chat or a picture that you size on its own keeps that size. See [Change the size of pictures in one chat](#change-the-size-of-pictures-in-one-chat).
- **Bold dialogue in quotes** (on by default) bolds quoted dialogue in chat messages, such as the words inside the quotation marks in `"I missed you," she said.` Dialogue highlight colors still apply. Turn it off to keep the dialogue color without the bold.
- **Quote style** chooses how straight and curly quotation marks are unified in the message box and in AI replies. **Straight** (the default) keeps plain marks. **Typographic** rewrites them as curved quotation marks and apostrophes. Unlike the two display switches, it changes the text you type and save.
- **Convert LaTeX symbols** (on by default) shows LaTeX commands that models write as normal symbols: `\rightarrow`, `\neq`, `\times` and `\alpha` show as `→`, `≠`, `×` and `α`. Code stays as it is, and saved messages keep their original text.
- **Use solid colors for inline names** uses the brightest color of each name gradient. It needs inline name colors turned on in **Chat settings → Card theming**.

The **Font** dropdown is in the same section. See [Custom Fonts and Google Fonts](fonts.md).

#### Change the size of pictures in one chat

1. Right-click a picture in a message. On a phone or tablet, press and hold the picture.
2. To size only this picture, select **Only this picture**. Clear it later to give the picture the chat's size again.
3. Drag the **Picture size** slider. At the end of the slider, the size is **Full width**.

The same menu opens from the **Picture options** button. Point at a picture to see the button, or tap the message on a phone. The menu also opens and downloads the picture. On a phone or tablet it can share the picture, if the browser supports sharing. On a computer it can copy the picture too, if you open Marinara Engine on the same computer or over HTTPS.

To take an attached picture out of the message, select **Remove from message** in the menu. Marinara Engine asks you to confirm. A picture that Marinara Engine generated stays in the Gallery. A picture that you attached yourself is saved only in the message, so you can't get it back.

A picture that a card styles itself keeps the card's size. To get the browser's own picture menu back, turn off **Chat messages & avatars** in **Settings → General → Input & editing → Right-click context menus**. On a computer, you can also hold `Shift` while you right-click.

### Chat text colors and outline

Also in **Text & scale**:

- **Chat text color** is the main message text color. The default is `#d4d4d4` in Dark and `#1a1025` in Light.
- **Default dialogue color** colors quoted dialogue when a character or persona has no dialogue highlight color of its own. The character's or persona's color takes priority. While **Use widget colors in chat** is on, dialogue uses the chat style's text color.
- **Chat interface text color** sets the text of the controls around the chat: tracker widgets, folder labels and settings descriptions. It has the same defaults as **Chat text color**.
- **Text outline / stroke** adds an outline so text stays readable over busy backgrounds. Set the color and a **Width** from 0 to 5 px. The default is 0.5 px, and 0 turns it off.

Clearing a color field returns it to the scheme default.

### Atmosphere

**Weather effects** is on by default. It shows weather particles based on the story's weather and time of day. With the **World State** agent on for the chat, the agent reads the weather from the story and the effect changes by itself. See [Agents: AI Helpers for Your Chats](../agents/agents-overview.md). In Roleplay you can also pick the effect yourself under **Weather effect** in **Chat settings → Background**. The World State agent replaces your pick when the story's weather changes.

### Backgrounds

Use **Backgrounds** to pick an image and set **Background blur**. **Chat list backgrounds** shows each chat’s image as a muted banner behind its row. Choose **Active & hovered**, **Every row** or **Off**. See [Chat Backgrounds](chat-backgrounds.md).

## Conversation appearance

- **Chat layout** (in **Conversation presentation**) changes how Conversation messages look, with a live preview. **Linear** (the default) shows chat-style rows. **Bubbles** shows messenger-style bubbles.
- **Custom bubble width** (off by default) sets how wide bubbles can grow in the **Bubbles** layout on wide screens. Off, a bubble stops at a reading width of roughly 65 to 75 characters a line. Turn it on to show a **Bubble width** slider from 40% to 100% of the chat area, starting at 75%; at 100% bubbles fill the row beside the avatar. It covers your bubbles, the characters' bubbles and replies where several characters speak. **Linear** rows already use the full width and don't change.
- **Custom message box width** (off by default) narrows the message box at the bottom of the chat and centers it. Turn it on to show a **Message box width** slider from 40% to 100% of the chat area, starting at 75%.
- Phones and windows under 768 pixels wide keep the default widths for both settings.
- **Avatar shape** is **Circular** or **Square**. Avatar size stays the same.
- **Always show swipe controls** shows swipe arrows and the counter from the first response. Turn it off to show them only after regeneration.
- **Conversation gradient** sets a two-color background for all Conversation chats, with separate colors for **Dark** and **Light**. **Conversation background image opacity** sets how strongly the image shows through that tint.

## Roleplay appearance

**Tracker panel** styles the Roleplay tracker side panel. See [Roleplay HUD and Trackers](../roleplay/hud-and-trackers.md).

**World State in the top bar** (off by default, in the **Tracker panel** card) moves the **World State** button into the top bar on a phone or narrow window (under 768 pixels wide), centred where there is room, instead of over the chat. Tap it to open World State and tap it again to close it. Wider windows are unchanged.

**Roleplay presentation** styles Roleplay messages.

| Setting                                  | What it does                                                                                                                                                                                                       | Default           |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------- |
| **Chat position**                        | Where messages and the input box sit on wide screens: **Left**, **Center** or **Right**. An open sidebar or a tracker panel on the same side pushes them aside (see **Sidebar side**). Phones keep the full width. | **Center**        |
| **Visual novel display**                 | Shows one finished paragraph at a time with a dialogue portrait and your sprites. It changes the current Roleplay and the default for chats with no saved style.                                                   | Off               |
| **Roleplay messages background opacity** | A 0% to 100% slider. Lower it to let the background show through message bubbles.                                                                                                                                  | 90%               |
| **Roleplay avatars**                     | The avatar style beside each message: **None**, **Small circles**, **Small rectangles** or **Glued side panel**. Saved on this device only.                                                                        | **Small circles** |
| **Keep avatars in view**                 | Keeps avatars visible while you scroll a long message.                                                                                                                                                             | Off               |
| **Message avatar scale**                 | A 75% to 250% slider. Saved on this device only.                                                                                                                                                                   | 100%              |
| **Default sprite scale**                 | A 50% to 175% slider. A chat's own sprite size still takes priority.                                                                                                                                               | 100%              |

This section also has **Custom chat width**, **Always show swipe controls**, **Simplify Roleplay effects** (removes transparency and shadows that slow drawing, to keep navigation smooth), **Show reasoning in messages**, **Keep reasoning expanded**, **Cycle narrator avatars** and **Color narrator avatar borders** (uses each character's name color, or the first color of a gradient). **Auto-play paragraphs** with a **Paragraph delay**, **Dialogue portrait scale** and **Full-body sprite scale** work only with **Visual novel display** on.

## Game appearance

In **Game presentation**, **Portraits and sprites** has two sliders: **Dialogue portrait scale** (75% to 175%, default 100%) and **Full-body sprite scale** (75% to 275%, default 135%).

**Dialogue display** chooses how the dialogue box behaves.

- **Classic dialogue box** (the default) shows one active segment. Older lines are in the **Logs** button.
- **History above dialogue box** shows earlier segments above the box, and the whole session stays scrollable there.

**Game text effects** (on by default) animates dramatic words, ALL CAPS emphasis, parenthetical asides and text-effect tags. Turn it off for plain text.

## Settings that stay on this device

Most Appearance settings sync to your other devices. **Display size**, **Chat font size**, **Roleplay avatars**, **Message avatar scale**, **Pulse accent colors**, **RGB mode**, **Tint menus with the accent color**, **Marinara mouse pointer** and **Simplify Roleplay effects** do not. They save in the browser you use. See [Settings Overview](../settings/settings-overview.md) for what syncs.

## Related guides

- [Custom Fonts and Google Fonts](fonts.md)
- [Chat Backgrounds](chat-backgrounds.md)
- [Custom CSS Themes (Theme Library)](custom-css-themes.md)
- [Card CSS Theming Guide](card-css-theming.md)
- [Settings Overview](../settings/settings-overview.md)
