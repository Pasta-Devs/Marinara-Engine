# Scene Backgrounds and the Gallery

AI-generated scene backgrounds are backdrop images Marinara Engine makes from the **Gallery** for the scene you are in. Make one when the chat has no picture for a new place. The Gallery also lets you redraw or review any chat image. For the hand-picked upload library, see [Chat Backgrounds](../appearance/chat-backgrounds.md). For the agent that picks a backdrop each turn, see [Roleplay Backgrounds](../roleplay/backgrounds.md).

## Where scene backgrounds work

Scene backgrounds work in Roleplay and Game modes. They are not available in Conversation mode, so its Gallery has no **Background** button.

Before you start: you need an image model. Set one up first if you have not already. See [Image Generation Providers and Setup](image-providers.md).

## Generating and applying a background from the Gallery

The **Gallery** holds a chat's images and videos. It is a section of **Chat settings**. On a computer you can pop it out into its own window (see [Pop a section out into its own window](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window)). Its **Background** button makes background art for the current scene.

In Roleplay, the **Background** button shows as soon as the **Illustrator** agent is installed. You do not need to add it to the chat or turn on agents. Like **Illustrate**, the **Background** button runs the Illustrator once and does not start automatic runs.

To generate a background:

1. Open the **Gallery** section in **Chat settings**.
2. Click the **Background** button.
3. The button label changes to **Generating...** while the image is made.
4. A status message reads "Illustrator is generating a background image for this scene."
5. When it finishes, the new image is added to your background library and applied to the current scene at once.

The background is built from your current scene. In a game, this includes the genre, setting, location, weather, and time of day. Generated backgrounds use the **Backgrounds** canvas size, which is 1280 by 720 pixels by default. You can change that size under **Settings**, then **Images & video**, then **Canvases**.

If it did not work: if Marinara finds no image model to use, the step fails with this message in Roleplay:

```
No image model is set for Illustrator or as the Images default in the Connections sidebar.
```

Marinara uses the chat's own **Image model** first, then the **Illustrator** agent's, then the **Images** job. To fix it, set the **Images** job on the **Jobs** tab in the **Connections** panel, or give the **Illustrator** agent its own image model. A game does not use the **Images** job here: turn on **Game Illustrator** and pick its **Image model** in the game's **Chat settings**.

## The Gallery section

The **Gallery** has two tabs, **Images** and **Videos**. Each tab shows a count of how many items it holds. The **Videos** tab holds scene videos in Roleplay and Game chats, and video messages in Conversation chats.

This chat Gallery is different from the Gallery on a character or persona card, which keeps lasting art with the card. See [Character and Persona Galleries](../characters/galleries.md).

At the top of the section, action buttons appear only when the matching feature applies to the chat:

- **Illustrate**: runs the Illustrator agent for a one-off scene image. See [Illustrator Agent](illustrator-agent.md).
- **Selfie**: generates a character selfie in Conversation mode.
- **Background**: generates and applies a scene background, as described above.
- **Video**: makes a scene video from the latest illustration. In Conversation mode, it sends a video message from a character instead; see [Video messages](../conversation/selfies.md#video-messages).
- **Create storyboard**: generates keyframes for the latest Game mode turn or completed Roleplay episode when Storyboard is active.
- **View storyboard**: opens the latest Game mode storyboard.

Below the buttons is a search box for chat, character, persona and sprite images. Click a result to add it to your message. The **Images** tab has the **Upload images** dropzone. Drag images onto it to add your own pictures to this chat's Gallery.

### Per-image actions

Move your pointer over an image in the **Images** tab, or tap it on mobile, to see its actions:

- Open the image full size (**Open gallery image**).
- **Pin to chat**: pins the image to the chat as a floating picture. Drag it to move it and use its corner handle to resize it. The pinned picture keeps its position and size when you reload the page in this browser. The lock button next to the dismiss button stops the picture from being moved or resized until you unlock it.
- **Download image**: saves the image to your device.
- **Animate illustration**: turns that image into a scene video.
- **Copy prompt**: copies the saved image prompt. If the image has no saved prompt, this shows **No prompt saved** and is disabled.
- **Delete gallery image**: removes the image after you confirm.

### Regenerating an image

You can make a generated image again without regenerating the reply it belongs to. This works for images in the chat's Gallery that have a saved prompt, such as illustrations, selfies and storyboard frames.

1. Open the image full size, from the Gallery or from the message it is in.
2. Click **Regenerate image** (the circular-arrow button at the top right of the picture).
3. Change what you want in the boxes under the picture: **Prompt**, **Negative prompt**, a box for each character under **Character prompts** when the image had them, and the image model.
4. Click **Generate image**, or **Cancel** to leave the image as it is.

The new image becomes the selected version in the message. Earlier results stay together in one Gallery tile with a version count. Each version keeps its saved prompt, negative prompt and other saved generation details. Reference pictures are sent again from the characters' current avatars, followed by the lorebook entry pictures the image was first drawn with. Stability AI, Arli AI, SD Web UI and Draw Things get no entry pictures. Some older images did not save their negative prompt and character prompts; the editor says so when that is the case.

### Image versions

Open a stacked image to choose a version. In a Gallery, left/right arrows, arrow keys and horizontal swipes move between tiles. Opening an image from a chat message stays within that image's stack. Up/down controls, arrow keys and vertical swipes on the picture move between versions in the current stack. Zoom out before navigating. Scrolling the prompt does not change versions.

Click the picture, prompt header or collapse button to use Up/Down for versions. Click prompt text or a copy button to use Up/Down for scrolling instead. Version controls also stay visible while regenerating or editing. Apply or clear a painted mask before switching versions; controls pause while generation runs.

The version you choose is saved and shown in the chat, including after a reload. Regenerating or editing an older version adds a new result to the same stack and keeps the later versions too. A branched chat has its own selection.

With **Save generated images to character galleries** enabled, regenerations and edits keep the original image's character and persona gallery destinations. Those galleries group the versions too. Each gallery saves its own selected version, so browsing there does not change the picture selected in chat. Gallery entries share the saved image files; they do not make extra copies. Opening a gallery also restores missing versions from older chat stacks when their original gallery entry still links to the source chat. Versions deleted from an already grouped gallery stay deleted.

In the chat Gallery, use **Delete gallery image** on the tile, or the delete button in the viewer, to choose what to remove:

- **Delete this version** removes the displayed version. If it was selected, the newest remaining version is shown.
- **Delete other versions** keeps the displayed version and removes the rest.
- **Delete entire stack** removes every version and its image attachments from the chat.

These choices permanently delete the saved versions. **Cancel** keeps them all.

## Reviewing a prompt before it is sent

You can check and edit the prompt before Marinara sends a background request to your image service.

1. Open **Settings**, then **Images & video**, then **Overall generations**.
2. Turn on **Review image and video prompts**.

With this setting on, a **Review image prompt** window opens before each request is sent. Its help text reads: "Edit the prompt below before Marinara sends the image request to your provider."

In the window, you can:

- Edit the prompt text and the negative prompt.
- See the image kind and size, plus a live character count.
- Click **Cancel** to stop, or **Generate** to send.

If any prompt box is empty, **Generate** is disabled and you see this note: "Every image request needs a prompt." The text you type is sent exactly as written.

## Managing your saved backgrounds

Every scene background you generate is saved to your background library. You can also add your own images to that same library. Uploaded backgrounds accept JPG, PNG, GIF, WebP, and AVIF files, up to 20 MB each.

You can tag, rename, and delete backgrounds you added. Tags are lowercase and can hold letters, numbers, spaces, hyphens, and underscores, up to 40 characters each. Built-in game-asset backgrounds appear alongside your own, but you cannot rename, tag, or delete them.

You manage this library and set a per-chat or default backdrop from the appearance settings. For the full library, the picker, and **Background blur**, see [Chat Backgrounds](../appearance/chat-backgrounds.md).

## Related guides

- [Chat Backgrounds](../appearance/chat-backgrounds.md): the upload library you pick from by hand.
- [Roleplay Backgrounds](../roleplay/backgrounds.md): the agent that auto-picks a backdrop each turn.
- [Illustrator Agent](illustrator-agent.md): scene illustrations for Roleplay and Game modes.
- [Image Generation Providers and Setup](image-providers.md): set up an image model.
- [Scene Video Generation](scene-video.md): turn a Gallery image into a video.
