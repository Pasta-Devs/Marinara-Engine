# Character Sprites (Expressions and Full-body)

A sprite is a picture of your character for one mood, such as happy or sad. Marinara shows it over the chat scene. Upload your own, generate them with AI, clean up their backgrounds and control how they appear.

Before you start: name each file after the mood, such as `happy.png`, so Marinara can pick it. In a Roleplay chat, sprites also need the **Expression Engine** agent (a helper that picks the sprite) turned on. See [How sprites show up in your chat](#how-sprites-show-up-in-your-chat).

There are two kinds of sprite:

- **Facial Expressions** are portrait images for moods such as happy, sad or angry.
- **Full-body** images are whole-body images for poses such as idle, walk or battle stance.

Sprites appear on screen in Roleplay Mode and Game Mode, not in Conversation chats. You can upload them in any mode, because a character's sprites are available in every chat. A persona has the same **Sprites** section.

## Find the sprites

1. Open a character (or a persona) in its editor.
2. Click the **Images** tab, then **Sprites** at the top of it.
3. At the top, pick a category: **Facial Expressions**, **Full-body** or **Clips**.

The sections below cover **Facial Expressions** and **Full-body**. **Clips** is part of the call feature and appears once that is installed. See [Conversation Audio and Video Calls](../conversation/calls.md).

## Upload your own sprites

You can upload PNG, JPEG, GIF, WebP, AVIF and SVG images. Transparent PNG files look best, because the empty area around the character stays transparent. An invalid replacement image is rejected and the saved sprite stays.

### Upload one or more sprites

1. Open **Images → Sprites** and pick **Facial Expressions** or **Full-body**.
2. Click **Add sprites**.
3. Click **Upload images**, browse into your folder and select its images. You can select several together.
4. In **Import images**, click **Import**. **Cancel** adds nothing.

Each file name becomes the sprite's name (its label). A character's name in front of it is left out, so `wren-happy.png` or `Wren_happy.png` on Wren becomes `happy`, as sprite packs are often named. **Import images** lists each file with the name it gets, so you can cancel before a wrong name goes in. Open a sprite to rename it later. The new sprites appear in the grid, outside any folder. Subfolders are not scanned. Use **New folder** to organize the imported sprites.

In the persona editor, use the **Add sprite** name field and **Upload** button for a single sprite.

### Upload a whole folder

Whole-folder upload is available in the persona editor. For characters, use **Upload images** above and select the images inside your folder.

1. Open the persona's **Images** tab and click **Sprites**.
2. In the **Add sprite** box, click **Upload folder**.
3. Choose the folder that holds your images.

Each file name without its suffix, and without the persona's name in front, becomes the sprite name. A progress line reads "Uploading X/Y sprites". Subfolders become optional sprite folders. A `catalog.json` from an export also restores folders and edited labels. A bad folder entry is reported while usable images still import.

If it did not work: a failed or partial import reports the failure instead of a success for zero images. Check the file types above.

### Name variants

| File name                         | What it means                                                                                 |
| --------------------------------- | --------------------------------------------------------------------------------------------- |
| `happy_01.png`, `happy_blush.png` | Two happy pictures. Start both names with `happy_`.                                           |
| `happy_pajamas.png`               | Happy, in pajamas. Put the mood first, then the outfit.                                       |
| `angry_formalwear_soaked_01.png`  | Angry, formal wear, soaked. A trailing number only marks another version of the same picture. |

The Expression Engine sees both the expression (`happy`) and the full name (`happy_pajamas`). If no sprite matches every word, the last word is dropped first, so a missing `happy_pajamas_wounded` falls back to `happy_pajamas`, then to any happy sprite.

## How sprites show up in your chat

You choose when and how sprites appear in the chat's settings. The character editor's **Sprites** page has a shortcut: once a character has sprites, its **Show in chats** box lists that character's recent Roleplay chats. A chat that already shows the sprites says **Showing**. **Show in this chat** opens that chat with its **Add Expression Engine** setup, where every character in the chat who has sprites is already ticked as a sprite owner. Nothing changes until you press Add there. If Expression Engine is not installed yet, the box offers **Get Expression Engine** instead.

### Roleplay Mode

The Expression Engine agent drives sprites in Roleplay. An agent is a helper that runs alongside replies. See [Agents: AI Helpers for Your Chats](../agents/agents-overview.md). It reads the mood of each message and picks a matching expression sprite. Add it to the chat, and install it from **Library → Agents** if you do not have it. See [Downloadable Agents Reference](../agents/built-in-agents.md#expression-engine).

For sprites to appear, all of these must be true:

- The Expression Engine agent is on for the chat.
- At least one character, or the persona, is chosen as a sprite owner.
- At least one sprite source is on.

The first time you add the Expression Engine to a chat in the Classic display style, the card asks **Show sprites on a stage?** Click **Use the stage** to switch the chat to Visual Novel, where sprites stand above a text box that shows the reply a paragraph at a time. **Keep them behind** changes nothing. You can switch later with the display style on the same card.

Searching Chat settings for a sprite setting, such as Expression avatars, in a chat without the Engine says so and offers **Add Expression Engine** (or **Get Expression Engine** when it is not installed).

Open **Chat settings → Agents** and find the **Expression Engine** card:

- **Sprite source** is **Expressions**, **Full-body** or both. Both are on by default, and at least one must stay on.
- **Expression avatars** replaces the small message avatar with the matching expression sprite. It is off by default and works in Roleplay only.
- **Only show active sprites** shows only the characters in the latest finished result and keeps the current sprites visible while the next result is made.

### Game Mode

In Game Mode a full-body sprite shows automatically for whoever is speaking or fighting. You do not need the Expression Engine, only full-body sprites for that character. See [Game Mode: Getting Started](../game/getting-started.md).

### Where sprites stand

In a Roleplay chat (outside Visual Novel), sprites stand in a column of their own on their side of the chat, between the top bar and the box you type in. The messages leave that column free, so a sprite is never drawn over or behind message text. On a desktop the column is wide; on a tablet or phone it is narrower and the sprites are smaller. When characters are set to different sides, each side gets a column. In Visual Novel the sprites stand on the whole scene as before.
An NPC named exactly like one of your character cards shows that card's sprites too, without joining your party. This works only when one card has that name. An NPC in your party as the game's own character shows none. See [Recruit and remove party members](../game/party-and-npcs.md#recruit-and-remove-party-members).

### Move and resize sprites

Once a sprite owner is on, the **Expression Engine** card shows **Sprite layout**.

1. Click **Arrange**, then drag each sprite where you want it. Outside Visual Novel a sprite moves within its column.
2. Click **Done**.

**Reset** clears your positions and goes back to the automatic layout. **Default side** is **Left** or **Right** and starts on Left. Changing it flips your current layout. **Apply to** lets you set the layout for all characters or for one.

Four sliders set size and see-through level. **Expression size** and **Full-body size** run from 5% to 200%. **Expression opacity** and **Full-body opacity** run from 0% to 100%. Sizes and opacities start at 100%.

## Generate sprites with AI

Before you start: add an image-generation connection. For animated sprites you also need a video connection. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

1. Open **Add sprites** and click **Generate sprite**. In the persona editor, the button is in **Add sprite**. The **Generate Sprites** window opens.
2. Choose a source at the top: **Expressions (Portrait)** or **Full-body**.
3. Pick an **Image Generation Connection**.
4. Optionally add **Reference images**, or tick a box to use the current avatar or the [character sheet](#character-sheet) as a reference. Up to four pictures are sent, and each ticked box counts as one. When the character already has sprites, **Use a saved sprite as a reference image** is on: its resting face (neutral when there is one) is sent with the request, so the new sprites look like the ones you have.
5. Check the **Appearance description**. It starts with the same look the avatar generator uses: the image appearance when it is turned on, otherwise the card's appearance or description. It is required, unless **Use the character sheet as a reference** is ticked.
6. Optionally turn on **Transparent sprite background**. Marinara makes the background see-through. A model that draws see-through pictures is asked for one, and its edges are kept exactly as drawn. Any other model draws a plain green, magenta or cyan background that differs from your **Appearance description** colors, and Marinara removes it. The line under the box says which applies. Which models draw see-through pictures is set on the connection: see [Transparent backgrounds](../media/image-providers.md#transparent-backgrounds).
7. Set **Expression count** (or **Pose count** for full-body) and pick which expressions or poses to make.
8. Optional, for expressions: tick **Flag faces that don't match their expression**. A [decision model that reads pictures](../connections/decision-models.md#features-that-look-at-pictures) looks at each face after it is drawn and marks any that may not show its expression with **Check**, so you can untick or redraw it. Each face takes a moment. Without such a model, the box is greyed out.
9. Click **Generate**.

When the images arrive, turn each one on or off, rename it and crop it. Then save the selected images into the character's sprites. If exactly one saved sprite in that category has the generated label, saving replaces its image and keeps its folder and handle. A sprite that you renamed to a different label is not replaced. With duplicate labels in different folders, replace the sprite you mean by hand.

On the **Full-body** source, if the character already has portrait expressions, tick **Match existing expression sprites** to make full-body poses that match each expression name.

Generation can take a few minutes, longer on slow services. Wait rather than starting over. On some devices, such as certain Android installs, AI sprite generation and background cleanup are not available. The button is disabled and Marinara shows the reason.

### Animated portraits

On the **Expressions (Portrait)** source, **Generate animated portraits** makes short moving clips and turns each into a looping GIF sprite. A GIF is an image file that plays a short animation. It uses a video connection instead of an image connection. See [Animated Expressions](../media/animated-expressions.md).

## Clean up sprite backgrounds

A sprite looks best when only the character is visible. Generated sprites use native transparency when the model supports it. Otherwise Marinara removes a flat adaptive background color with a soft edge and cleans that color out of hair, fabric and other partly see-through pixels. Older white-background sprites still work.

A picture that already has a see-through background is never cleaned again: removing the background again would only blur edges that are already clean. When a model that draws see-through pictures sends one back with a solid background anyway, Marinara leaves it as drawn and says so in the review step. Click **Apply Cleanup** to remove that background, or keep the pictures as they are.

### Clean one sprite by hand

Open the character sprite preview and use its wand cleanup action, or click a persona sprite's picture. The cleanup editor lets you erase the background, paint areas back, and check the result on dark, light and checkerboard backdrops. You can undo, reset to the original and apply when done.

### Clean many sprites at once

1. In the character editor, click **Select** and choose sprites. In the persona editor, the cleanup button applies to the selected sprites, or to the visible category when none are selected.
2. Click **Clean backgrounds**.
3. Set the **Cleanup strength** slider, from **Soft** to **Aggressive**, 0 to 100. It starts at 35. A higher value removes more background but can cut into the character.
4. Confirm.

Marinara keeps a safety copy. A line reads "Last cleanup has a restore point" with **Undo cleanup**. Click it to put every affected sprite back.

Cleanup works on PNG, JPG, JPEG, WEBP and AVIF. It does not work on GIF or SVG.

Automatic cleanup looks at the image first. The fast built-in cleanup handles flat color and old white backgrounds. If the border is not uniform, Marinara can fall back to the optional AI background remover when it is installed. For a busy scene, or a subject whose colors match the background, the manual editor is the safest choice.

## Manage sprites

Open a character sprite to preview it and see its actions. Persona sprites keep their actions on the tile.

- **Frame** crops the image so the character sits where you want.
- **Download** saves the sprite file.
- **Replace** uploads a new image over the same name.
- **Rename** (character preview) changes its label, up to 160 characters, and keeps its file handle and URL, so existing image references keep working.
- **Folder** (character preview) or **Move sprite** (persona tile) picks a folder, or **No folder**, without dragging.
- **Delete** removes that sprite after you confirm. In the persona editor, **Delete all** with the category name removes the whole category, even while a search is active.

### Folders and selection

Click **New folder** to create a collapsed folder named **unnamed**. Double-click or double-tap its name to rename it, and use the chevron to expand it. Expressions and full-body sprites have separate folders. Folders sit above loose sprites and you can drag them to reorder them.

Drag sprites into a folder, or drag a filed sprite to the loose area to remove it from its folder. On a phone, hold a tile to start dragging. A normal swipe still scrolls. Folders are only for organizing. They do not choose which sprites are active and do not hide images from chats or agents. If you delete a folder, its sprites are kept outside any folder.

Click **Select** to show checkboxes and **Select all sprites**, then drag the selected sprites together or use cleanup and delete. **Cancel** leaves selection mode. Search filters the visible sprites. A search with no matches does not mean the library is empty.

### Character Sheet

The **Character sheet** sits at the top of the **Images** tab, above the sprites. It is a picture that shows image models how the character looks, often from several sides. Click **Manage** to create, upload or pick one.

**Use as reference for illustrations**, a switch that shows after you click **Manage**, sends the sheet in place of the avatar in pictures from the [Illustrator](../media/illustrator-agent.md), [selfies](../conversation/selfies.md) and clips. The Illustrator and selfies send it even when **Send avatar references** is off. Clips follow that setting. The image service must accept reference pictures, and some charge for each one: NovelAI charges Anlas.

When you generate an avatar, an outfit picture, stickers, emoji or sprites, you can draw them from the sheet: click it under **Reference images**, or tick **Use the character sheet as a reference** in the sprite generator. You can then leave the description empty. With **Use as reference for illustrations** on, the sheet is picked from the start, in place of the avatar. You can use both.

If the connection can't take reference pictures, pick another connection or write a description.


## Export sprites

1. Open **Images → Sprites**.
2. Click **Export** above the character grid, or in the persona's **Add sprite** box.
3. Choose **Expressions only** or **Full-body only** to export the current category, or **All sprites** for everything.

You get a zip with the sprite files and a `catalog.json` for labels and folders. Native character and persona exports and profile backups keep that data too.

## Related guides

- [Creating and Editing Characters](creating-and-editing-characters.md)
- [Personas](personas.md)
- [Roleplay Mode: Getting Started](../roleplay/getting-started.md)
- [Game Mode: Getting Started](../game/getting-started.md)
- [Conversation Audio and Video Calls](../conversation/calls.md)
- [Animated Expressions](../media/animated-expressions.md)
- [Downloadable Agents Reference](../agents/built-in-agents.md)

## Reference for developers: sprite API and links

`GET /api/sprites/:ownerId` returns every sprite, filed or loose. `GET /api/sprites/:ownerId/catalog` adds folders and membership, for tools that import one folder at a time. Each sprite has a stable `expression` handle, an editable `label`, a `folderId` and a URL. Use folder IDs for membership. The `folders` array is stored order, which the editor shows in reverse so new folders appear first. Folder order does not set agent priority or availability.

The search box of the chat's **Gallery** shows edited labels but inserts concrete `card://sprites/<ownerId>/<filename>` links, which keep working after a rename. Chat-scoped links such as `card://sprites/facial/joy.png` can also resolve the edited label. An existing matching filename wins.

Missing or unreadable optional metadata does not hide usable images. Edits refuse damaged metadata instead of replacing it. Read-only lists skip inaccessible libraries, and export and write paths refuse linked owner directories.
