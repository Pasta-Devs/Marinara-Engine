# Illustrator Agent

The **Illustrator** is a downloadable agent that draws pictures of your scenes while you chat. This guide shows how to turn it on, pick an art style and image model, and make clips. An agent is a small AI helper that runs automatically for one chat.

## What the Illustrator does

The Illustrator is a post-processing agent, so it runs after the AI finishes each reply. It reads the latest reply and decides whether the moment is worth a picture. If it is, it writes an image prompt (the text that tells an image model what to draw) and sends it to your image service. Every image it makes is saved to the chat **Gallery**.

It does not draw every message. After it makes an image, it waits for 5 accepted user and assistant messages by default before it can make another. Each Roleplay chat can change that number. Swiping or regenerating a reply does not advance the count. If it decides a moment is not worth a picture, it skips it.

It works in Roleplay and Game mode chats. Installing it also adds Conversation selfies and [video messages](../conversation/selfies.md#video-messages). The setup in this guide is for Roleplay. Game mode has its own switch and options (see [Game mode](#game-mode-the-game-illustrator-toggle)).

## Before you start

The Illustrator writes the prompt, but a separate image model draws the picture. You need one. See [Image Generation Providers and Setup](image-providers.md).

Give it an image model one of these ways.

1. Set the **Images** job on the **Jobs** tab (**Library → Connections**, then **Jobs ›** under **Main model**).
2. Or give the Illustrator its own image model on its **Open setup** screen.
3. Or choose one for this chat in the **Image model** list on the Illustrator card in **Chat settings**.

If no image model can be found, the picture fails and the app asks you to choose one.

## Turn on the Illustrator

Before you start: install **Illustrator** from **Library → Agents**. See [Agents overview](../agents/agents-overview.md).

1. Open the Roleplay chat you want to illustrate.
2. Open **Chat settings** and find **Agents**.
3. Turn on **Enable agents**.
4. In the **Pictures & sound** group, find **Illustrator** and add it with the plus button.

An **Illustrator** card with its own options appears. Agents use extra tokens and can add model calls per turn. The token estimates cover only agent instructions.

### Game mode: the Game Illustrator toggle

Game mode has no **Prompt mode** or **Prompt model** options. Open the game's **Chat settings**, open **Agents**, and on the **Illustrator** card turn on **Game Illustrator** ("Auto-generate scene illustrations, NPC portraits, and location backgrounds during gameplay").

The switch is there even if you have not downloaded any agents. Then pick an **Image model** on the same card. Until both are set, **Generate background** in the game's **Game assets** window stays greyed out and says what is missing; its **Open Illustrator settings** link takes you to the card.

## See what the next picture uses

The top of the **Illustrator** card in a Roleplay chat has a summary, **Next image in this chat**. It answers "which model draws this?" before you spend anything:

- **Image model** draws the picture. **If it fails** is the model that takes over.
- **Prompt writer** is the model that writes the prompt.
- **Style** is the style profile.
- **References** says whether the characters' pictures go to the image model, to the prompt writer, to both or to neither. For a ComfyUI workflow it also says how many picture slots the workflow has.

Next to each value is where it comes from, such as **This chat**, **Illustrator setup** or **Images default**. Click it to open that setting. Conversation chats with selfies on show the same summary as **Next selfie in this chat**.

## Pick an art style

The **Prompt mode** picker (labeled **Prompt** on the card) sets the art style for every prompt the Illustrator writes. A new Illustrator starts on **Illustration**.

| Style | What it draws |
| --- | --- |
| **Illustration** | A single polished scene picture. The general style. |
| **Comic page** | A comic page with panels, speech bubbles, captions and sound effects. |
| **Colored manga** | A colored manga scene with stylized bubbles and sound effects. |
| **B&W manga** | A black and white manga page with inked lines and screentone shading. |
| **Background** | A location or establishing shot with no characters. |
| **Selfie** | An in-character selfie or casual portrait. |

The final look also depends on your style profile. See [Image Style Profiles](style-profiles.md).

To draw one picture in another style without changing the chat's choice, type `/illustrate template=` and the style's name, such as `/illustrate template="Comic Page"`. See [Slash Commands](../chats/slash-commands.md#illustrate-and-make-artifacts).

## Choose the prompt model

The **Prompt model** is the text model that writes the image prompt. It does not draw. Pick it in the **Prompt model** list on the card. The default is **Agent default**: the Illustrator's own model if you gave it one, otherwise your Agents model, otherwise the chat's model. Game scene images use the scene model, then the chat's model, then your Agents model. The field names the model it will use, and selfies, videos and composer pictures use the same one. Choose another text model if you want a different one to write prompts.

The image model that draws the picture is the one you set under **Before you start**.

## Keep characters consistent

Two settings on the card help characters look the same across pictures. **Attach card appearance** starts on for images, because it adds only text and costs nothing extra. **Send avatar references** starts off. Marinara turned it on once on Illustrators set up before this default, because an untouched Off could not be told apart from one you chose. If you want it off, turn it off again on the agent or in a chat, and it stays off.

**Attach card appearance** adds each visible character's saved appearance text to the image prompt. In a Roleplay chat it is a list with four choices.

- **Off**
- **Images only**, the usual behavior.
- **Videos only**: a clip gets the appearance text of the characters it shows. This matters most for a **Prompt only** clip, which has no picture.
- **Images and videos**: both.

When it is on, a card or persona with **Image tags** in use sends those tags instead of its **Appearance** prose. Use them when the prose is written for the narrator but reads badly to an image model. Keep the full description on the **Prose** tab of **Appearance** and put a shorter, tag-style version on its **Image tags** tab, with **Use for image prompts** ticked. With the tags unticked or empty, image prompts use the prose. The narrator always sees the prose. An Appearance alternative active in the chat uses its own tags or prose.

A card's or persona's **Negative tags** reach the prompt writer the same way. It copies them into that character's own negative on NovelAI, or into the picture's negative prompt when the character is alone in it, unless a tag directly conflicts with the scene. With several characters on another image model they stay out of the negative prompt, which would hit everyone. Marinara adds nothing on top, so they are never sent twice, even with **Prompt grammar** set to **Off** (see [Style profiles](style-profiles.md#prompt-grammar-modes)).

**Send avatar references** sends character and persona avatars, or their sprites, to the image service as reference images, so the model can copy a face or outfit. Not every service accepts them. In a Roleplay chat it is a list like **Attach card appearance**. With videos included, a clip whose **First frame** is **Prompt only** starts from the character's avatar or sprite, and the choice reads **Prompt only (avatar from Send avatar references)**.

A character or persona with **Use as reference for illustrations** on, under its [Character sheet](../characters/sprites.md#character-sheet), sends that sheet in place of the avatar. The sheet goes to illustrations even when **Send avatar references** is off. Then only sheets are sent, no avatars or sprites. Such a card needs no **Appearance** text when its sheet is sent to an image service that copies a character from a picture, such as NovelAI V4.5 and V5, GPT Image or Gemini: the prompt writer leaves the looks to the sheet.

**Reference pictures go to** sets who receives the reference pictures, sheets included:

- **Automatic** (default): the image model when its connection takes reference pictures or hands them to one that does, otherwise the prompt writer.
- **Image model**: only the image model. If the connection can't accept reference pictures, none are sent.
- **Prompt writer**: only the Illustrator's prompt writer, which looks at them and describes what it sees in the image prompt.
- **Both**: the image model and the prompt writer.

Use the prompt writer option for image connections that can't take reference pictures, such as Pollinations or NovelAI models before V4.5. It needs a writer model that reads images. If the writer refuses them, its request is sent again without the pictures, and that writer gets none until the server restarts. A writer whose connection is marked as not reading images gets none. Sending pictures to the writer costs tokens on every run. Up to four pictures go: the cards named in `[illustrate: characters="…"]`, or else the chat's active characters and persona, then the pictures of their worn [wardrobe](../characters/wardrobe.md#reference-pictures) items, then the pictures of active lorebook entries. In **What to carry over from the pictures**, you say what the writer should copy, such as only the character's appearance and not the art style. A Roleplay chat can set its own **Reference pictures go to** under **Send avatar references**.

You can also keep an image model that takes no reference pictures and let a second one draw the pictures that have them. See [Use another model for pictures with references](image-providers.md#use-another-model-for-pictures-with-references).

In a Roleplay chat, the pictures in a lorebook entry's **Reference images** go to the image model too, when the entry is active for the reply. Use them for a costume, a prop or a room the picture should match. No setting turns them on. For a picture that the image service should not copy, such as a map, turn off **Image reference** under it. The model that writes replies still gets the picture. Only an image service that accepts reference pictures gets them. Arli AI, SD Web UI and Draw Things get none, because they would start the picture from the entry's picture. With **Send avatar references** on, they follow **Reference pictures go to** like the avatars: **Prompt writer** sends them to the writer instead, after the cast's pictures. They come after the [World Maps](../agents/hierarchical-maps.md) **Location reference image** and the avatars, with no more than six pictures in all. An entry with **Position** set to **Outlet** sends its pictures only when its Outlet is used, and never from the Gallery's **Illustrate** button.

## Control how often it draws

The Illustrator card has an **Open setup** button for the full setup screen. There you set the default run interval and give it its own image model.

Each Roleplay chat has its own **Image run interval** on the card in **Chat settings** ("Messages between automatic images in this chat. 0 means only when you ask."). A chat with none set uses the value from the setup screen, **5** by default. The card shows **Using agent default** or **Chat override**. Press **Use agent default** to go back. When you add the Illustrator to a chat, the add window shows the same field and saves it to that chat only.

Set **Image run interval** to **0** for manual-only mode. It stops automatic runs, including automatic scene backgrounds, but keeps the agent available for Gallery actions. Set a positive number to resume.

To make a picture now, open **Chat settings**, expand **Gallery** and click **Illustrate**. The Illustrator runs once at once, and the button shows **Generating...**.

## Make clips

In a Roleplay chat, **Chat settings → Agents → Illustrator** has an **Illustrator makes** setting.

- **Pictures** (default): pictures only.
- **Pictures and clips**: Illustrator may also turn a new picture into a short clip when motion is the point, such as action, a chase or something breaking. This includes pictures the storyteller asks for with `[illustrate]`. Illustrator writes the description of the motion, following the video model's **Video prompting instructions**. The picture shows first, and Marinara adds the clip to the same message when the clip is ready.
- **Clips only**: wherever Illustrator would show a picture, it shows a short clip. The picture it draws becomes the clip's starting frame and goes to the Gallery, not the reply. If the clip fails, the picture is shown.

Clips use the video model under **Scene videos**, and each clip is a video request. With no working video model, Illustrator makes pictures even with **Clips only**. Custom agents that make images follow the same setting. See [Scene Video Generation](scene-video.md).

**Video run interval** appears once Illustrator makes clips. It is how many user and assistant messages must pass after a clip before the next, and it is separate from **Image run interval**.

- With **Clips only**, every run is a clip, the **Video run interval** sets how often Illustrator runs, and **Image run interval** is hidden.
- A chat with no value uses the **Video run interval** on the **Open setup** screen, or 5.
- **0**: Illustrator makes no clips automatically. This includes `[illustrate]` requests, which get a picture instead.
- A reply gets at most **Videos per reply** clips (**Settings → Media → Video generation**).
- You can still animate a picture from the Gallery. With **Clips only**, a message's **Illustrate** button makes a clip.
- A swipe of a reply that got a clip counts as a new reply and can get its own clip. The earlier swipe keeps its clip.

**First frame**, in the same section, sets what every Roleplay clip starts from: Illustrator's clips, `/video` and the Gallery's **Video** button. The choices are a new Illustrator picture, the named character's avatar or sprite, the picture with the avatar as fallback, or no picture. Conversation video messages use the same setting.

- **Clips only** with the avatar or no picture: no picture is drawn. The clip comes from Illustrator's scene and motion.
- **Pictures and clips**: the picture still shows. Only the clip starts from the avatar, or from no picture.
- No first frame chosen: a clip never draws a picture just for itself. **Pictures and clips** animates the picture Illustrator just made. **Clips only**, `/video` and **Video** make the clip from the scene alone.

A clip with no picture of its own describes everyone it names, including your persona. The avatar first frame starts from whoever is named first.

Re-running Illustrator from a message's **Illustrate** button follows **Illustrator makes** and **First frame** too.

## Backgrounds and weather

Illustrator also paints backgrounds. On the Illustrator card in **Chat settings → Agents**:

- **Generate scene backgrounds** paints a background when the story reaches a new place, unless you already have a picture for it.
- **Weather versions of backgrounds** repaints the current background in the story's weather, with the moving rain or snow drawn only on the room's windows.
- **Time of day versions of backgrounds** repaints the current background at dawn, day, sunset or night when the story's time of day changes.
- **Decision model checks** has a decision model check every reply for a new place, new weather or a new time of day, so backgrounds don't wait for the run interval.

All three are off by default. See [Backgrounds Made by Illustrator](scene-backgrounds.md).

## Check pictures with a decision model

With a built-in [decision model that reads pictures](../connections/decision-models.md#features-that-look-at-pictures) (Liquid d1, Valen or Winnow), the Illustrator card offers three more settings. All are off by default, and greyed out with an ⓘ without such a model.

- **Picture check** looks at each new picture, weather version and selfie, and checks that it shows what was asked. A selfie is also compared with the character's avatar. **Make another if it doesn't match** draws the picture once more if it does not pass the check. **Always make two, keep the better** draws two and keeps the better one. Each extra picture is another image generation.
- **Also check** (under **Picture check**) adds your own checks, one per line, up to 6, such as `Kaelen has short red hair`. Start a line with `not:` for something the picture must not show, such as `not: The picture has writing or a watermark`.
- **Skip a picture the newest one already shows** compares the newest picture in the chat with what is about to be drawn, and does not draw the new picture if it would repeat the newest one. Pictures you ask for are always made.
- **Reuse a library background that looks like the place** shows a library background that matches a new place instead of painting one. When your **Embeddings** model reads pictures, such as the built-in Nemotron-3.5-Embed-1B, the 2 backgrounds that look most like the place go first, even when they share no word with it. See [Reusing pictures you already have](scene-backgrounds.md#reusing-pictures-you-already-have).

In a Conversation chat, **Picture check** is on the Illustrator card for selfies.

A check that cannot run counts as a pass, so the picture is kept.

## Multiple characters on NovelAI

When the Illustrator's image model is NovelAI on a V4, V4.5 or V5 model, the prompt writer adds one caption per visible character, even when only one is visible. Each caption has that character's appearance, outfit, expression and pose. A caption gets a rough position in the frame only when the scene has a clear layout; otherwise NovelAI places the characters itself. Marinara checks the captions against the scene's character list, drops any it cannot match, and sends the rest to NovelAI as native character prompts next to the main prompt. This keeps hair, clothes and other traits from mixing between characters. Images from **Illustrate** and from a character's `[illustrate]` command get the same captions.

V5 accepts up to 22 characters. V4 and V4.5 accept up to 6. With more visible characters, the most important are kept and the rest become unnamed background.

Fixed traits come from the **Appearance** field. If it is already Danbooru tags, they are copied as they are. If it is prose, the writer turns it into tags. Clothing comes from the character tracker's current outfit when the tracker runs, also turned into tags.

With **Attach card appearance** on, the writer also gets the full Appearance text of every card and persona in the chat, so the text of long cards and ensemble cards (cards that describe several characters) is not cut off. Ensemble cards that describe several characters as `[NAME] tags | [NAME] tags` are listed per character. The writer copies fixed traits into the matching caption, treats the card's clothing tags as a default that the tracker or scene overrides, and ignores characters who are not in the scene. When captions come back, Marinara adds an appearance line to the main prompt only for a visible character the writer left without a caption. When the writer skips captions altogether, Marinara adds the line only for the characters it listed as visible, and leaves out one whose tags are already in the main prompt.

No setting is needed. Captions appear only for NovelAI on its own host, so a proxy or another service is unaffected. With **Review prompts before sending** on, the review window lists the captions under the main prompt, read-only. Edit the main prompt as usual.

## Gallery saving and prompt inspection

In **Library → Chat setups → Image settings → Defaults**, **Automatically save generated images to character galleries** is on by default. Turn it off to stop adding chat illustrations and selfies to the depicted characters' and personas' galleries. Images still appear in the conversation and chat Gallery, and explicit gallery saves still work. Existing entries are unchanged. Galleries share image files, so this setting controls which galleries list an image. It does not delete any files.

For new NovelAI illustrations, the image inspector shows the scene and style prompt followed by the positive character captions, separated by ` | `. The saved gallery prompt is the same.

To draw an illustration again with a changed prompt, without regenerating the reply, open it and use **Regenerate image**. See [Regenerating an image](../chats/chat-gallery.md#regenerating-an-image).

To illustrate an earlier Roleplay message or range, use `/illustrate range=12` or `/illustrate range=12-18`. See [Slash Commands](../chats/slash-commands.md).

## Related guides

- [Image Generation Providers and Setup](image-providers.md)
- [Image Style Profiles](style-profiles.md)
- [Backgrounds Made by Illustrator](scene-backgrounds.md)
- [The Chat Gallery](../chats/chat-gallery.md)
- [Agents: AI Helpers for Your Chats](../agents/agents-overview.md)
- [Connecting to an AI Provider](../connections/connecting-to-a-provider.md)
