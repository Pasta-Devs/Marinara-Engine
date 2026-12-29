# Background Library

The Background Library holds every picture that can sit behind a chat: the ones you upload, the ones Illustrator paints for you, and the art that comes with Marinara. This guide covers picking a picture for a chat, importing, tagging, folders, the default Roleplay background and **Background blur**.

For backgrounds that change with the story (the Background agent, pinned places and pictures that follow a character), see [Backgrounds That Follow the Story](../roleplay/backgrounds.md). For pictures Illustrator paints, including rain and snow versions, see [Backgrounds Made by Illustrator](../media/scene-backgrounds.md).

A chat background shows in all chat modes. In Conversation chats, the gradient from **Conversation background** stays over the picture, and **Conversation background image opacity** sets how strongly it shows. See [Appearance Settings](appearance-settings.md).

## Where to find it

In a Roleplay or Game chat, open **Chat settings → Background**. Its picker sets that chat's background, on a phone too.

You can also open **Settings → Appearance** and find the **Backgrounds** section. It starts with **Open chat's background** and ends with that picker. In between are **Background blur**, **Theme overlays**, **Conversation background image opacity**, **Chat background behind side panels** and **Chat list backgrounds**.

The picker shows a preview of the open chat's background, or **Default background** when none is chosen. Under it, up to three **Recent** backgrounds are one tap away. **Browse library** opens the **Background Library** window. Its button shows how many backgrounds you have. On a phone there is no separate button: tap the picture, which reads **Browse library** and the count, to open the library.

## Pick a background for a chat

Before you start: open the chat you want to change. The picture you pick applies to that chat only.

1. Open **Chat settings → Background**, or click **Browse library** in **Settings → Appearance → Backgrounds**.
2. Click a picture. A check mark appears, it becomes this chat's background, and the window closes.
3. To go back to the default, click the selected picture again, or click the X (**Clear selection**) on the preview.

To use your own picture, import it first (see [Import a background](#import-a-background)).

## The background library

The library mixes pictures you uploaded or Illustrator painted with art bundled with Marinara. Each picture has a label.

| Label | Meaning |
| --- | --- |
| **My upload** | An image you uploaded or Illustrator painted. You can rename, tag and delete it. |
| **Built-in** | One of the pictures Marinara puts in your library on first start (Black, ancient_library, city_night and the rest). You can rename, tag and delete it like your own. |
| **Game asset** | Art from the game asset packs. It is read-only: no rename, tags or delete. |

The **Filter by source** choices, **All sources**, **My uploads**, **Built-in pictures** and **Game assets**, show how many images each holds.

In the chat's picker, tapping or clicking a picture uses it in this chat; there is no separate button for that.

### Import a background

1. In the **Background Library** window, find **Import Backgrounds** next to the search box.
2. Tap or click it and pick image files. You can pick several at once. On a computer you can also drop files on it.
3. Wait. It shows **Importing…** while it works.

The new images appear in the grid with the **My upload** label.

Each file must be JPG, PNG, GIF, WebP or AVIF, up to 20 MB. Marinara checks what is inside the file, not its name. A non-image renamed to `.png` is rejected.

### Search and filter

- **Search backgrounds** filters by name, tag or source. A count line shows how many match, for example "3 of 20 backgrounds". Click the X in the box to clear it.
- **Sort backgrounds** offers **Manual order**, **A-Z**, **Z-A**, **Newest** and **Oldest**. With **Manual order**, drag to reorder, or press <kbd>Alt</kbd>+<kbd>Up</kbd> or <kbd>Alt</kbd>+<kbd>Down</kbd> on a focused image.
- The folder chips **All folders**, **Favorites** and **Unfiled**, plus one chip per folder, filter by folder.
- Under tags, **All** clears tag filters. Expand **Tags** and pick one or more tags. With **All (AND)**, the default, an image must have every picked tag. With **Any (OR)**, one is enough.

- **Versions** (the layers button) shows once the library holds weather or time of day versions of a picture. Off, those versions sit under their plain picture. On, each one is a picture of its own in the grid, with its own **⋯** menu. See [Backgrounds Made by Illustrator](../media/scene-backgrounds.md).

Click the star on an image to add it to your favorites. It does not change the default background.

### Find pictures by what they show

When your **Embeddings** model reads pictures, such as the built-in Nemotron-3.5-Embed-1B (see [Built-in embedding model](../connections/providers-reference.md#built-in-embedding-model)), **Library → Assets → Backgrounds** finds pictures by what they show, not only by name and tags.

- Type a few words, such as `rainy rooftop`. After the pictures whose name or tags match, a line **Pictures that look like "rainy rooftop"** lists the ones that show it, even when they are called `IMG_2041.png`. Your source, folder, tag and favorites filters still apply.
- To find copies and look-alikes of a picture, open its **⋯** menu and choose **Find similar**. The picture comes first, then the ones that look most like it. A picture that is most likely the same image is marked **Same picture?**. Click **Backgrounds** at the top to go back.

Marinara reads each picture once, in the background, starting when you open the page. That takes about 10 to 15 seconds a picture on a processor, so a big library takes a while the first time. With an Embeddings model that does not read pictures, none of this shows.

The **Find by picture** line under the toolbar shows how many pictures are read and lets you choose when reading happens:

- **Read new pictures automatically** (the default) reads every picture not read yet once something needs them. **Read pictures only when I ask** reads nothing on its own.
- **Read all now** reads every picture not read yet. To read some of them, open a folder's **⋯** menu and choose **Read pictures in this folder**, or a picture's **⋯** menu and choose **Read this picture now**.
- **Pause** stops after the picture being read: the line reads "pausing after this picture" until it is done, then "paused". **Resume** goes on with the rest. Reading a folder or a picture from its **⋯** menu also goes on.

While pictures are read, the top bar shows **Working**. Click it to see what is running and with which model. The same list shows other work the Engine does on its own; see [Finding your way around](../home/welcome.md#finding-your-way-around). It goes away when nothing runs.

### Organize backgrounds into folders

Folders organize the library without moving or hiding the image files.

1. Click **New Folder**, type a name and click **Add**.
2. Tap an image's **Move to folder** button and pick the folder. Or drag the image onto a folder chip. On a phone or tablet, press and hold the image, then drag.
3. To bring an image back, drag it onto **Unfiled**.
4. Select a folder chip to show the pencil (**Rename folder**) and trash (**Delete folder**) buttons.

Deleting a folder returns its images to **Unfiled** and does not delete them. Folders are saved on the server and included in backups. The **Background** agent still sees every background, including those in folders.

### Rename a background

Only **My upload** images can be renamed.

1. Click the pencil (**Rename background**) on the image.
2. Type the new name. You do not need the file suffix.
3. Click **Save**.

### Tag a background

Only **My upload** images can be tagged.

1. Click the tag icon (**Edit tags**) on the image.
2. Type a tag in **Add tag…**. Marinara suggests tags you used before.
3. Press <kbd>Enter</kbd> or click **Add**.

To remove a tag, click it while editing tags.

Tags are lowercase and can hold letters, numbers, spaces, hyphens and underscores, up to 40 characters each.

Tag pictures with the places they show, such as `guest bedroom` or `harbor tavern`. The **Background** agent reads tags when it picks, and Illustrator reuses a picture whose tag of two or more words names the story's place instead of painting a new one (one-word tags don't count for this). See [Reusing pictures you already have](../media/scene-backgrounds.md#reusing-pictures-you-already-have).

### Download a background

Click the download icon (**Download background**) on any image, including built-in ones. In **Library → Assets**, it is **Export** in the picture's **⋯** menu. On an iPhone or iPad, the share sheet opens. If it does not, tap **Save file** in the message that appears.

### Delete a background

Only **My upload** images can be deleted.

1. Click the trash icon (**Delete background**) on the image.
2. Confirm.

If it was the current chat background or the default Roleplay background, Marinara switches back to the built-in default.

## Set a default Roleplay background

The default Roleplay background is the image every new Roleplay chat starts with.

1. In the **Background Library** window, find the image.
2. Click its pin icon (**Set as default for new Roleplay chats**).

The thumbnail shows a **Default** label. To undo it, click the pin on that image again, or click **Reset Roleplay default** above the grid. That button appears only when your default differs from the built-in one.

## Background Blur

**Background blur** softens the background behind the chat so text is easier to read. It applies to backgrounds in all chat modes.

1. In the **Backgrounds** section, find the **Background blur** slider.
2. Drag it from 0 to 24. Higher means more blur.

At 0 it reads **Off**, and backgrounds stay sharp. The default is 0.

## Where your background choices are saved

| Setting | Saved |
| --- | --- |
| A chat's background | With that chat on the server. You see it on any device where you open the chat. |
| Folders and their assignments | On the server, with the library. |
| The default Roleplay background and **Background blur** | Per device. They do not sync between browsers or devices. |

For the full sync model, see [Appearance Settings](appearance-settings.md).

## Related guides

- [Backgrounds That Follow the Story](../roleplay/backgrounds.md): the Background agent, pinned places and gallery backgrounds.
- [Backgrounds Made by Illustrator](../media/scene-backgrounds.md): painted backgrounds and weather versions. They land in this library too.
- [Appearance Settings](appearance-settings.md): the full Appearance tab.
