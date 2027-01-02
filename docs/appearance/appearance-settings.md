# Appearance Settings

The **Appearance** tab changes how Marinara looks: colors, text size, spacing, backgrounds and the chat's buttons and windows. The **Conversation**, **Roleplay** and **Game** tabs next to it style each chat mode.

Four pickers change the look. The line under **Theme** says which does what: **Visual style** is the base look, a **CSS theme** restyles the whole app on top of it, **Chat widget style** (**Chat buttons & windows**) changes only the chat's buttons and windows, and a chat's own **Theme** in **Chat settings** wins for that chat. On a phone, tap **?** next to **Appearance** to read it.

Looking for something else?

- A ready-made look or your own theme: [Custom CSS Themes](custom-css-themes.md).
- A different font: [Custom Fonts and Google Fonts](fonts.md).
- A chat background image: [Background Library](chat-backgrounds.md).
- A character's own look in chat: [Card CSS Theming Guide](card-css-theming.md).

## Opening the Appearance settings

1. Open **Library → Settings**.
2. Click the **Appearance** tab.
3. Click a section name in the row under the tabs to jump to it, or scroll.

On a phone, **Settings → Appearance** is a list of the sections. Tap one to open it. **Layout** shows on a phone or tablet only in the Android app.

| Tab              | Sections                                                                                                                                                   |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Appearance**   | **Theme**, **CSS themes**, **Fonts & text size**, **Accessibility**, **Text colors**, **Layout**, **Effects**, **Backgrounds**, **Chat buttons & windows** |
| **Conversation** | **Conversation layout**, **Schedules & time zone**, **Conversation background**                                                                            |
| **Roleplay**     | **Tracker panel**, **Roleplay messages**, **Avatars**, **Visual novel**                                                                                    |
| **Game**         | **Game text**, **Game art**, **Game assets**                                                                                                               |

To start over, click **Reset appearance** at the bottom of **Theme**. It resets the look to Marinara defaults, clears the current chat's background, and turns off any custom theme.

In the classic layout, these sections sit in the **Appearance** tab behind four buttons: **App**, **Conversation**, **Roleplay** and **Game**.

## Theme

| Setting                              | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Visual style**                     | A dropdown, with the picked style's description under it. **Default (Marinara)** is plum and pink, with a starry backdrop. **SillyTavern** is clean and minimal, like the original SillyTavern. It changes the look only and has nothing to do with importing from SillyTavern. **Stage** uses the plum, brass and crimson of the new layout. A style changes the accent, surfaces and effects; the chat-mode colors (cyan Conversation, orange Roleplay, pink Game) stay the same in every style, and so do the Home widgets and badges that follow them. |
| **New layout**                       | On by default. Turn it off to go back to the classic layout. These guides describe the new layout first.                                                                                                                                                                                                                                                                                                                                                           |
| **Look on this device**              | **Same as my other devices** (the default) shares your visual style, colors, font and custom theme with every device. **Only this device** gives this device its own look, for example light on your phone and dark on your computer.                                                                                                                                                                                                                              |
| **Color scheme**                     | **Dark** (the default), **Light**, **Follow system**, or **Follow time of day**, which switches by this device's clock at the times you pick.                                                                                                                                                                                                                                                                                                                      |
| **Custom mouse pointer**             | On by default. Uses Marinara's accent-colored cursor. Turn it off for your system cursor, or to let a custom theme set it.                                                                                                                                                                                                                                                                                                                                         |
| **Accent color**                     | Buttons, active icons, focus rings, highlights and outlines. Default **Marinara gradient**, a pink, orange and cyan blend.                                                                                                                                                                                                                                                                                                                                         |
| **Accent pulse**                     | Makes the accent gently brighten and darken, or cycle through a gradient's colors. On by default on desktop, off on phones.                                                                                                                                                                                                                                                                                                                                        |
| **RGB mode**                         | Cycles the accent through a rainbow. Your saved **Accent color** stays as it is. Off by default.                                                                                                                                                                                                                                                                                                                                                                   |
| **Tint menus with the accent color** | Off by default. Lays a see-through wash of your accent over every menu, list and pop-up, on phones too. It follows **Accent pulse** and **RGB mode**; with neither on and a gradient accent, it uses the gradient's main color. |

**Accent color** accepts a plain color or a gradient, a smooth blend of two or more colors. Click **Reset to default** to go back to the default. The app background follows Dark or Light mode, and a custom theme can set its own. Only one of **Accent pulse** and **RGB mode** can be on at a time.

### App icon

The desktop app and the phone apps can show a different icon. Browsers do not have this setting, and neither does the Termux APK.

1. Open **Settings → Appearance → Theme**.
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

## Fonts & text size

- **Font** picks the app font. See [Custom Fonts and Google Fonts](fonts.md).
- **Display size** sets the base text size for the whole app on this device. It applies at once.

| Choice                | Size  |
| --------------------- | ----- |
| **Tiny**              | 12 px |
| **Small**             | 14 px |
| **Medium**            | 16 px |
| **Default**           | 17 px |
| **Large**             | 19 px |
| **Larger**            | 22 px |
| **Extra large**       | 26 px |
| **Extra extra large** | 30 px |
| **Maximum**           | 34 px |

On a phone at the larger sizes, the screens make room for the bigger text. The top bar's buttons stop growing, and the chat's title shows the mode's symbol without its short code (**CO**, **RP** or **GM**). Home's **Conversation**, **Roleplay** and **Game** buttons wrap onto more rows instead of cutting their names short. **Recent chats** shows each chat's mode as its symbol, which leaves room for the chat's name on up to two lines.

- **Chat font size** is a slider for chat message text, from 12 px to 72 px. The default is 16 px. The size shown is the size at the Default display size; a larger or smaller **Display size** scales chat text with the rest of the app.
- **Chat picture size** sets how large pictures appear in Conversation and Roleplay messages: **Small**, **Medium**, **Large** (the default) or **Full**, which has no height limit. At **Full**, pictures in message text also fill the message width. A chat or a picture that you size on its own keeps that size. See [Change the size of pictures in one chat](#change-the-size-of-pictures-in-one-chat).

## Accessibility

| Setting                       | What it does                                                                                                                                             |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Line spacing**              | Space between lines in messages and longer text: **Default**, **Relaxed (1.6)**, **Loose (1.8)** or **Double (2.0)**. Menus and buttons keep their size. |
| **Letter spacing**            | Space between letters everywhere: **Default**, **A little wider**, **Wider** or **Widest**.                                                              |
| **High contrast**             | Stronger text, borders and focus colors. **Follow system** turns it on when your device asks for more contrast.                                          |
| **Strong focus rings**        | A thick outline on whatever the keyboard is on. <kbd>Tab</kbd> also offers **Skip to content** links.                                                    |
| **Reduce motion**             | Stops animations, transitions, **Accent pulse** and theme effects. It turns on by itself when your device asks for less motion.                          |
| **Theme art strength**        | How strongly a custom theme's background picture and overlay (rain, leaves, scanlines) show. Lower it when a theme's art makes text hard to read.        |
| **Color-blind-safe colors**   | Blue and orange instead of green and red for status dots, gauges and Delete buttons.                                                                     |

### Change the size of pictures in one chat

1. Right-click a picture in a message. On a phone or tablet, press and hold the picture.
2. To size only this picture, select **Only this picture**. Clear it later to give the picture the chat's size again.
3. Drag the **Picture size** slider. At the end of the slider, the size is **Full width**.

The same menu opens from the **Picture options** button. Point at a picture to see the button, or tap the message on a phone. The menu also opens and downloads the picture. On a phone or tablet it can share the picture, if the browser supports sharing. On a computer it can copy the picture too, if you open Marinara Engine on the same computer or over HTTPS.

To take an attached picture out of the message, select **Remove from message** in the menu. Marinara Engine asks you to confirm. A picture that Marinara Engine generated stays in the Gallery. A picture that you attached yourself is saved only in the message, so you can't get it back.

A picture that a card styles itself keeps the card's size. To get the browser's own picture menu back, turn off **Chat messages & avatars** in **Settings → General → Input & editing → Right-click context menus**. On a computer, you can also hold `Shift` while you right-click.

## Text colors

Each color has its own value for Dark and Light, and its name ends in **(Dark)** or **(Light)** for the scheme you are using.

- **Chat text color** is the main message text color. The default is `#d4d4d4` in Dark and `#1a1025` in Light.
- **Default dialogue color** colors quoted dialogue when a character or persona has no dialogue highlight color of its own. Card colors win. While **Apply preset colors** is on in **Chat buttons & windows**, dialogue uses that style's text color.
- **Chat interface text color** sets the text of the controls around the chat: tracker widgets, folder labels, settings descriptions and windows opened from chat buttons. It has the same defaults as **Chat text color**.
- **Text outline / stroke** adds an outline so text stays readable over busy backgrounds. Set the color and a **Width** from 0 to 5 px. The default is 0.5 px, and 0 turns it off. In **Light**, the default black outline is not drawn (it made dark text look bold); pick a Light outline color to use one.

## Layout

- **Desktop sidebar width** sets the width of both sidebars on a computer. You can also drag the inner edge of a sidebar, or focus that edge and press the arrow keys. Double-click the edge, or press **Reset width**, for the default width. This setting is for this device only. Phones keep their layout.
- **Library side** docks the sidebar with **Chats** and **Library** on the **Right** (the default) or the **Left** of the window. On the left, the **Library** button moves to the left of the top bar, next to the logo, and the sidebar's edge and its resize grip move with it. On a phone or upright tablet, the **Library** button sits next to the logo and the sidebar slides in from the left. **Chat settings** stays on the right.
- **Show when chats were last used** shows the time at the end of each row in the chat list. It is on by default.
- **Show message counts** shows how many messages each chat has at the end of its row in the chat list. It is on by default.
- **Show Android status bar** shows the phone's status bar in the Android app.

## Effects

- **Dynamic weather effects (rain, snow, fog, etc.)** is on by default. It shows weather based on the story's weather and time of day, which the **World State** agent keeps. In a Roleplay chat you can also pick the weather yourself, with no agent: see [Set the weather yourself](../roleplay/backgrounds.md#set-the-weather-yourself).
- **Reduce ambient effects** stops decorative animation, particles, rotating previews and gradual text reveal. The desktop app turns it on when you turn off **Hardware acceleration** in [the menu of its tray icon](../installation/desktop-app.md#use-the-tray-icon). You can turn it off again.
- **Show dice rolls as text** (off by default) shows each dice roll as a short line of text with the dice, their results and the total, instead of animated dice. Rolls still happen, and the model and the game still get their results. It applies in every chat mode, including the dice inside skill checks.
- **Reduced paint effects** flattens costly see-through panels and shadows, so slower devices stay smooth.

## Backgrounds

The section starts with the name **Open chat's background**; its picker comes last. The settings in between apply to every chat:

- **Background blur**: softens the background behind the chat, from **Off** to 24 px.
- **Theme overlays**: how much of a theme's tint, grid and edge shading lies over the background picture: **Full**, **Soft** or **Off**.
- **Conversation background image opacity**: how strongly the chat background shows in Conversation mode.
- **Chat background behind side panels**: spreads the open chat's background, softened, behind the sidebars and top bar.
- **Chat list backgrounds**: shows each chat's background as a muted banner behind its row in the chat list. Choose **Active & hovered**, **Every row** or **Off**.

The picker at the end of the section shows the open chat's background (or **Default background**) and up to three **Recent** picks. Click a picture to use it in this chat, or click **Browse library** to choose another. In a chat, **Chat settings → Background** does the same.

See [Background Library](chat-backgrounds.md).

## Chat buttons & windows

**Chat widget style** sets the look of the chat's movable buttons, windows and sections. Pick **Default**, **Dottore** (icy blue, pale metal and cut corners) or **Professor Mari** (gold-trimmed storybook frames and gemstone blues). Picking one resets the controls below it.

| Control                                                                | What it does                                                                                     |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **Font**                                                               | **Preset font**, **App font**, **Sans serif**, **Storybook serif** or **Technical monospace**.   |
| **Shape**                                                              | **Preset shape**, **Rounded**, **Square**, **Cut corners** or **Arched**.                        |
| **Button size (px)**                                                   | Resizes movable chat buttons and their icons. Enter 32 to 96, or leave it empty for the default. |
| **Border & buttons color**, **Background color**, **Text color**       | The three main colors. Reset one to follow the preset and Dark or Light.                         |
| **Apply preset font**, **Apply preset shape**, **Apply preset colors** | Carry the style into messages, input boxes and chat controls too. Off by default.                |

Professor Mari can make a custom chat style for you. Ask her in chat.

## CSS themes

Ready-made themes, and themes you make or import. See [Custom CSS Themes](custom-css-themes.md).

## Conversation tab

- **Chat layout** (in **Conversation layout**) changes how Conversation messages look, with a live preview. **Linear** (the default) shows chat-style rows. **Bubbles** shows messenger-style bubbles.
- **Custom bubble width** (off by default) sets how wide bubbles can grow in the **Bubbles** layout on wide screens. Off, a bubble stops at a reading width of roughly 65 to 75 characters a line. Turn it on to show a **Bubble width** slider from 40% to 100% of the chat area, starting at 75%; at 100% bubbles fill the row beside the avatar. **Linear** rows already use the full width and don't change.
- **Custom message box width** (off by default) narrows the message box at the bottom of the chat and centers it. Turn it on to show a **Message box width** slider from 40% to 100% of the chat area, starting at 75%.
- Phones and windows under 768 pixels wide keep the default widths for both settings.
- **Avatar shape** is **Circular** or **Square**. Avatar size stays the same.
- **Profile pictures on phones** sets the pictures beside messages on a phone, in every chat mode. **Mini** (the default) puts a small picture by each name, before a character's name and after yours, so messages keep the full width. **Full** keeps the picture column, and **Off** shows no pictures. Tablets and computers always show the full picture.
- **Conversation theme** (in **Conversation background**) sets a two-color gradient behind every Conversation chat. The **Dark** and **Light** tabs each keep their own gradient. It is a default for all Conversation chats, not a per-chat setting.

The swipe menu switches are in **Settings → Chatting → Editing & swipes**.

## Roleplay tab

**Tracker panel** styles the panel of stats, outfit and location beside Roleplay chats. See [Roleplay HUD and Trackers](../roleplay/hud-and-trackers.md).

**Roleplay messages**

| Setting                                  | What it does                                                                                                         | Default    |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------- |
| **Chat position**                        | Where messages and the input box sit on wide screens: **Left**, **Center** or **Right**. Phones keep the full width. | **Center** |
| **Custom chat width**                    | Sets your own width for the message column.                                                                          | Off        |
| **Roleplay messages background opacity** | Lower it to let the background show through message bubbles. It overrides see-through colors from cards and presets. | 90%        |
| **Stretch messages**                     | Every message fills the full row, so short messages line up with long ones.                                          | Off        |
| **Line under names**                     | Shows the thin line under names. On by default.                                                                                   | Off        |

**Avatars**

| Setting                                                       | What it does                                                                                                                                                                                                                                      | Default           |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| Avatar style                                                  | **None**, **Small circles**, **Small rectangles**, **Glued side panel** or **Faded side panel**, a wide portrait that fades into the message. This device only.                                                                                   | **Small circles** |
| **Scrollable avatars**                                        | Keeps avatars visible while you scroll a long message.                                                                                                                                                                                            | Off               |
| **Narrator's cycling avatars**, **Narrator's avatar borders** | How the Narrator's avatar looks when one narrator speaks for a group: the members' pictures take turns (cycling on) or sit side by side (cycling off). On a phone or an upright tablet the Narrator's name carries a small **N** picture instead. |                   |
| **Message avatar scale**                                      | 75% to 250%. This device only.                                                                                                                                                                                                                    | 100%              |
| **Default sprite scale**                                      | 50% to 175%. A chat's own sprite size still wins.                                                                                                                                                                                                 | 100%              |

**Visual novel**

**Visual novel display** shows one finished paragraph at a time with a dialogue portrait and your sprites. It sets the display for new Roleplays and ones without their own choice. **Auto-play VN paragraphs** with a **Paragraph delay**, **Dialogue portrait scale** and **Full-body sprite scale** set how it plays.

**Show thinking in messages** and **Keep thinking expanded** are in **Settings → Chatting → Thinking**.

## Game tab

**Game text**

- **Instantly reveal game text** skips the typing effect.
- **Mouse-wheel + click navigation** moves through the story with the mouse.
- **Game narration speed** and **Game auto-play segment delay** set how fast text plays and moves on.
- **Game dialogue display**: **Classic dialogue box** (the default) shows one segment, with older lines in **Logs**. **History above dialogue box** shows earlier segments above the box.
- **Game text effects** (on by default) animates dramatic words, ALL CAPS, asides and text-effect tags. Turn it off for plain text.

**Game art** has two sliders: **dialogue portrait scale** (75% to 175%, default 100%) and **Full-body sprite scale** (75% to 275%, default 135%).

**Game assets** is covered in [Game Assets](../game/game-assets.md).

## Settings that stay on this device

Most Appearance settings sync to your other devices. The ones marked **This device only** do not. They save in the browser you use: **New layout**, **Accent pulse**, **RGB mode**, **Display size**, **Chat font size**, **Desktop sidebar width**, **Reduced paint effects**, the avatar style and **Message avatar scale**. To give one device a whole different look, use **Look on this device** in **Theme**. See [Settings Overview](../settings/settings-overview.md) for what syncs.

## Related guides

- [Custom CSS Themes](custom-css-themes.md)
- [Custom Fonts and Google Fonts](fonts.md)
- [Background Library](chat-backgrounds.md)
- [Card CSS Theming Guide](card-css-theming.md)
- [Settings Overview](../settings/settings-overview.md)
