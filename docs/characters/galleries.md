# Character and Persona Galleries

The **Gallery**, part of the **Images** section in the character and persona editors, stores images and videos with a character or persona, so they are not deleted when you delete chats. Use it for reference sheets, outfit variants and imported image packs. You can also create new images with AI, and tag a gallery image as a custom emoji or sticker.

## Find the Gallery

Every character and persona has its own gallery. Open the character in the Character Editor or the persona in the Persona Editor, open the **Images** section, then click **Gallery** at the top of it. A character's gallery is titled **Character Gallery**, and a persona's is **Persona Gallery**. They work the same way.

The Gallery has two sub-tabs:

- **Images** contains pictures you upload or make with AI.
- **Videos** contains videos you upload, plus scene videos and video-call clips tied to this character.

A chat's own **Gallery** in **Chat Settings** is a different feature. It contains scene illustrations and generated attachments for that one chat. Keep temporary scene art there, and art you want to keep long-term here. See [The Gallery section](../media/scene-backgrounds.md#the-gallery-section).

### Add images

1. Open **Images → Gallery** and select **Images**.
2. Drag image files onto **Upload Character Images**, or click it to pick files. In a persona the box reads **Upload Persona Images**.
3. Wait for the upload to finish. The new images appear in the grid.

Click an image to see it larger. Each tile has a download control and a delete control.

### Add videos

1. Open **Images → Gallery** and select **Videos**.
2. Drag video files onto **Upload Character Videos**, or click it to pick files. In a persona the box reads **Upload Persona Videos**.
3. Wait for the upload to finish.

Supported types are MP4, WebM and MOV. Newest videos are listed first. To see which scene videos and clips appear for which character, see [Which videos are listed](#which-videos-are-listed).

## Create images with AI

**Generate with AI** in the Gallery makes new pictures for this character or persona with your image generation connection. Pick what to make in **Type**:

| Type                | What you get                                                                                                               |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **Character sheet** | A reference sheet, saved the same way as from the **Character Sheet** section.                                             |
| **Background**      | A wide picture of a place, started from the card's scenario. It is saved to the Gallery and labelled as a chat background. |
| **Sticker sheet**   | One picture with several stickers, cut into one sticker per picture.                                                       |
| **Emoji sheet**     | The same, as small face emoji.                                                                                             |

Before you start: add an image generation connection.

1. Open **Images → Gallery** and click **Generate with AI**.
2. Pick a **Type**, and edit the prompt if you want a different look or place.
3. For a sticker or emoji sheet, list the names in **Stickers to draw** or **Emoji to draw**, separated by commas. Up to 16 fit on one sheet.
4. Stickers and emoji can be drawn from the avatar or the [Character Sheet](sprites.md#character-sheet): tick the box for the one you want.
5. Click **Generate**.
6. Click **Save as Background**, **Save Stickers** or **Save Emoji**, or **Save as Character Sheet**.

### Fix how a sheet was cut

After a sticker or emoji sheet is generated, each sticker is found by its outline, its green background is removed, and it appears as its own tile with its name. On a model that draws see-through pictures (see [Transparent backgrounds](../media/image-providers.md#transparent-backgrounds)), the sheet is asked for a see-through background instead, with green only as the fallback, and a sheet that comes back see-through keeps its edges as drawn. Saved stickers are at most 512 by 512 pixels and emoji at most 256 by 256, and each is tagged with its name.

- Click a tile to keep or skip it. Skipped tiles are not saved.
- Edit the name under a tile to rename it.
- Click **Recut with a box** on a tile to place a box on the whole sheet. Drag the box, pull its corners, or draw a new box around the sticker, then click **Use this box**.
- Click **Add a sticker** or **Add an emoji** to cut out one that was missed.
- Click **Cut again** to start the cutting over and undo your boxes.

### Write the whole prompt yourself

The prompt sent to the image model is built from the fields in the dialog. To change all of it, for example to ask for stickers of things the character likes and not only of the character, click **Edit full prompt**. It is sent exactly as you write it. Changes to the other fields are added only when you click **Rebuild**, which also replaces your edits. Click the close button next to **Rebuild** to go back to the built prompt.

## Tag a gallery image as a custom emoji or sticker

<a id="manage-a-tagged-image"></a>

Any gallery image can become a custom emoji (a small inline image written as `:name:`) or a sticker (a larger block image written as `sticker:name:`) for Conversation Mode chats. Click the small tag button in the image's top-left corner (tooltip **Tag as emoji or sticker**), then **Make emoji** or **Make sticker**. For the full steps, names and size limits, see [Tag a gallery image as an emoji or sticker](../conversation/emoji-stickers-gifs.md#tag-a-gallery-image-as-an-emoji-or-sticker).

A gallery-tagged emoji or sticker works only for that one character or persona, in Conversation Mode chats that include them.

## Describe pictures

Any gallery picture can have a short description of what it shows. Conversation chats use the descriptions of tagged emojis and stickers to choose which ones to offer (see [Describe emojis and stickers](../conversation/emoji-stickers-gifs.md#describe-emojis-and-stickers)). A description is saved with the picture and is included in a **Marinara Native** export.

- To write one, click the tag button in the image's top-left corner and choose **Add description**, or **Edit description** to change it.
- To have AI write them, click **Select images**, pick the pictures, then click **Describe with AI**. The **Image reading** model looks at each one and writes a short description. If some already have one, choose to describe only the ones without or all of them again.

Before you start: AI descriptions need a model that can read images. Marinara uses the **Image reading** model if you set one on the **Jobs** tab in **Connections**, and otherwise your agents' model. Up to 8 pictures are sent at a time, so a large selection takes a moment.

A chat's own gallery has the same **Describe with AI** in its select mode.

## Reuse a gallery image in messages and greetings

Any image in a character's Gallery can show inside chat text: a greeting, an example message or a message the character sends. Hover a gallery image and click **Copy image reference** (the link icon). It copies a piece of Markdown to paste wherever the character speaks:

```text
![sunset selfie](card://self/gallery/k3m2xq7.png)
```

`self` means the character who is speaking that message. When the message shows, Marinara replaces `self` with that character and loads the image from their gallery.

It works in:

- **First Message**, **Alternate Greetings** and **Example Dialogue** on the character card. The field's Markdown preview shows the image while you edit.
- Any message a character sends, in Roleplay and Conversation mode.
- Group chats. In a multi-speaker reply, `self` resolves for each speaker. If the speaker's gallery lacks the file, Marinara checks the other characters in the chat, in chat order. If two characters have the same filename, the speaker's own image wins.

It does not work in:

- **Your own messages**. They have no speaking character, so a `self` reference shows as a broken image. To post a character's image yourself, type in the search box of the chat's **Gallery** and click the picture. This writes the full `card://characters/<id>/...` form.
- **System messages**. They do not show Markdown images, so the reference shows as text.
- **Persona galleries**. Your messages have no speaker, so use the persona form `card://personas/<id>/gallery/<file>`.

A full link contains the character's internal id, and ids are regenerated when a character is imported, so full links break for anyone you share the character with. The `self` form does not contain an id. It still works after a **Marinara Native** export and import, because the export includes the gallery images with their filenames. **Compatible PNG Card** and **Compatible JSON** exports do not include the gallery, so no gallery reference can work after sharing that way. Those two exports also replace greeting images you saved locally with their original web links. Use **Marinara Native** when a character uses gallery images.

### Save web images from greetings

Many cards show images from other websites in their greetings, and those links can break. When **First Message** or **Alternate Greetings** show web images, the **Greetings & dialogue** section has a **Save images locally** button.

1. Open the **Greetings & dialogue** section.
2. Click **Save images locally**. Marinara downloads the images into the Gallery and swaps each link for a `card://self/gallery/...` reference.
3. Click **Save** to keep the new links.

Nothing downloads until you click the button. Only PNG, JPEG, GIF and WebP images up to 10 MB and 40 megapixels are saved. Links to your own computer or home network are refused. An image that cannot be saved keeps its web link, and a notice says why.

**Restore web links** puts the original links back in the greetings. The saved copies stay in the Gallery until you delete them. Lorebook images are not covered.

## Which videos are listed

The **Videos** sub-tab lists scene videos generated in chats with this character, and video-call clips. Which galleries list a video depends on where the video came from:

- A Conversation video message is listed for the characters it shows: the character who sent it and anyone it names. A first name is enough if it is capitalized and no one else in the chat has the same first name. Everyone in the chat is included when the text asks for a group photo or selfie. Names inside quotation marks do not count.
- Your persona's gallery lists a clip only when it names your persona.
- Older videos, and videos from Roleplay and Game Mode chats, are listed for every character and the persona of their chat.

## Related guides

- [Creating and Editing Characters](creating-and-editing-characters.md)
- [Personas](personas.md)
- [Custom Emojis, Stickers, and GIFs](../conversation/emoji-stickers-gifs.md)
- [Scene Backgrounds and the Gallery](../media/scene-backgrounds.md)
