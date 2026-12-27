# Selfies

A selfie is an image a character generates of themselves and sends in a Conversation chat, like a photo shared in a messaging app. You can also ask for one by hand, of a character or of your persona. This guide covers turning selfies on, choosing how they look, asking for one by hand, and video messages.

Selfies come from the optional **Illustrator** package and use image generation. Each selfie is one image request to the service you pick, so they stay off until you set them up. They are different from the scene pictures in Roleplay and Game Mode.

## Turn selfies on

Before you start: install **Illustrator** from **Agents → Agent Organizer**, and add an image account, which is an account for a service that makes pictures (see [Image Generation Providers and Setup](../media/image-providers.md)).

1. Open a Conversation chat, then open **Chat Settings**.
2. Find the **Agents** section and open **Illustrator Settings**.
3. Turn on **Generated Selfies**. The selfie settings appear below it.
4. In **Selfie model**, pick an image account, or leave it empty to use your default Images model (**Connections → Jobs**).

Turning on **Generated Selfies** also turns on the master **Commands** switch for the chat.

Characters send selfies only once there is an image model: **Selfie model**, or your default Images model. With neither, the settings show "Choose a Selfie Provider to let characters generate selfie images."

If it did not work: **Illustrator Settings** shows only when Illustrator is installed. A selfie also needs the **Selfies** command on (see [Choose which Commands a character can use](getting-started.md#choose-which-commands-a-character-can-use)).

## Selfie settings

All of these live in **Illustrator Settings** and apply to the current chat only.

- **Selfie model**: the image account that draws the picture. The default is **Default Images model**: your default Images model from **Connections → Jobs**. The field names the model it will use. With no default Images model it reads **None (no default Images model)**.
- **Prompt Model**: the text model that writes the picture description. The default is **Agent default**: the Illustrator's own model, otherwise your Agents model, otherwise the chat's model. The field names the model it will use.
- **Image Style**: a saved set of art-style words, such as "anime". The default is the default style from Style Profiles in Advanced settings. See [Image Style Profiles](../media/style-profiles.md).
- **Images Per Generation**: how many variants to make for each illustration or selfie.
- **Resolution**: the image size. It shows once selfies have an image model. The default is 896x1152.
- **Send Avatar References**: sends the avatar or sprite of whoever is in the selfie as a reference picture, your persona's too. Off by default. It works only if the image service accepts reference pictures.
- **Attach Card Appearance**: adds the **Appearance** text of each character or persona in the selfie to the prompt. Off by default.

**Resolution** options: 512x512, 512x768, 768x768, 768x1024, 896x1152 and 1024x1024. 896x1152 is a tall portrait that suits most selfies.

**Send Avatar References** and **Attach Card Appearance** each offer **Off**, **Images only**, **Videos only** and **Images and videos**.

If the card or persona has **Image tags** in use (the **Image tags** tab of **Appearance** in the editor, with **Use for image prompts** ticked), Marinara sends those instead of the **Appearance** prose. An Appearance alternative active in the chat uses its own tags or prose. Use it when **Appearance** is written for the story, not for pictures. With **Attach Card Appearance** on and only one character or persona in the selfie, their **Negative tags** join the negative prompt. A group selfie leaves them out.

A selfie that a character sends in a reply also carries the pictures in the **Reference images** of the lorebook entries active for that reply, when the image service accepts reference pictures. No setting turns them on. Stability AI, Arli AI, SD Web UI and Draw Things get none, because they would use the entry's picture as the starting image for the selfie. A selfie you ask for by hand sends none.

## Ask for a selfie by hand

Type `/selfie` in the message box, or click **Selfie** in the chat's **Gallery**. Each selfie uses **Selfie model** and costs one image request.

1. Type `/selfie`, then who is in it, then what the picture should show:
   - `/selfie at the beach`: the first character in the chat, at the beach.
   - `/selfie Emma at the beach`: the character Emma. A first name works when only one character has it. Otherwise, type the full name.
   - `/selfie me in the rain`: your persona. `myself` and your persona's name work too.
   - `/selfie Emma with="James, me" at the beach`: a group selfie. Emma takes it, and James and you are in it. `with=` comes after the name and accepts up to 6 people. Write each one as a full name, a first name only one character has, or `me`.
2. Click **Send**, or press <kbd>Enter</kbd> if **Send on Enter** is on for your chat mode.
3. If **Review image and video prompts** is on (**Settings → Images & Video → Overall Generations**), review or edit the prompt and click **Generate**. If you cancel, no image request is sent.

The selfie arrives as a new message from whoever is in it, and it is saved in the Gallery. Your own selfie is posted as your message and does not ask for a reply. Send a message when you want the characters to answer. Later replies receive a short note describing the picture, as they do for a selfie a character sends.

The model that writes the picture's prompt also adds one plain sentence about what the picture shows. Click the picture to read it above the prompt. Later replies read that sentence instead of the prompt. If **Image captioning** is on, they read the captioning model's description instead. A model that skips the sentence leaves the picture without one, and later replies read the start of the prompt.

The model that writes the picture description reads the latest messages of the chat, as many as Illustrator reads for a picture (its **Agent Budget**). What you type after the name comes last, so it guides the picture. Ask for a group selfie, such as `/selfie me group selfie with everyone`, to have every character in it. Yours includes you.

The **Selfie** row in the plus menu opens a form for the same thing. Under **Who's in the picture**, pick any number of characters and **Me**. The first one you pick sends the selfie, and the others appear in it. The form shows the line it runs as `/selfie "Emma" with="James, me"`. A character whose name has a comma or a quote mark in it can send the selfie when picked first, but can't be one of the others, because the `with="..."` list can't include that name; the form says so. Naming the sender again in `with=` has no effect.

A group selfie is posted by the one who took it. The model that writes the picture is told who else is in it, and each of them is drawn from their own appearance and reference picture, as the **Send Avatar References** and **Attach Card Appearance** settings say. Their **Negative tags** are left out. Later replies see a note such as `[Emma sent a selfie with James and Fel: …]`.

A name never matches by part of a word. In `/selfie a cozy morning`, the whole text describes the picture. To make sure a name is read as a name, put it in quotes: `/selfie "Emma Frost" waving`.

To use the Gallery instead:

1. Open **Chat Settings** and expand the **Gallery** section.
2. Click **Selfie**. With more than one character, pick who takes it from the list beside the button.
3. Wait while the button reads **Generating...**.

You see "Selfie generated." and the picture appears in the chat.

If it did not work: if the picture is made but cannot be posted, it stays in the Gallery and you see "The selfie was saved to the Gallery." `/selfie me` needs a persona chosen for the chat.

## How characters send selfies

A character decides on its own when to send a selfie. You do not type anything. Marinara generates the picture and posts it, and later replies receive a short note describing it.

If the chat has [custom agents](../agents/custom-agents.md) that run before the reply and add text to it (**Pre-Generation** with **Context Injection**), the model that writes the picture description reads what they wrote for that reply. So an agent that keeps track of where the character is and what they are wearing or holding also affects the picture. If the two disagree, the selfie's own description takes priority. A selfie you ask for by hand does not read these notes.

In a group chat with **Character Exchanges** on (**Chat Settings → Autonomous Messaging**), a character can also take a selfie together with other characters of the chat. They are named in the tag, and the picture shows all of them. If **Character Exchanges** is off, or a name does not match a character in this chat, the selfie shows only the character who sent it. With **Character Exchanges** off, this also applies when a character asks for a "group selfie with everyone" in its own reply. When you ask by hand, that phrase still includes the whole chat.

If it did not work: when you see the literal text `[selfie...]` in a message, check that the chat is in Conversation Mode, **Commands** and **Selfies** are on, **Generated Selfies** is on, and **Selfie model** or your default Images model is set. If generation starts but fails, read the error about the image account.

## Make a selfie again

1. Click a selfie in the chat to open it.
2. Click **Regenerate image** (the circular arrow beside the pin button).
3. Edit the prompts if you want, including **Character prompts**. Pick an **Image model**, or keep **Chat's image provider**.
4. Click **Generate image**.

The new picture replaces the old one in the message. The old one stays in the Gallery. If you leave the prompt unchanged, the new picture keeps the sentence about what it shows. After you edit the prompt or the **Character prompts**, or use **Inpaint image**, it has none. Each try is one image request.

## Video messages

A character can send a short video clip. Install Illustrator first. Selfies can stay off.

To ask for one yourself, type `/video`, or `/video Aster` to pick a character. Or click **Video** in the chat's **Gallery**, which uses the character picked there. The clip arrives as a new message and plays in the chat. It shows the latest moment of the conversation: the model that writes it reads as many recent messages as Illustrator does for a picture (its **Agent Budget**). You can also animate a picture from the Gallery. The clip continues that picture and joins the newest reply.

If a clip cannot be added to the chat, it is still saved under the Gallery's **Videos** tab. A character's own gallery lists a video only when the clip shows that character (see [Character and Persona Galleries](../characters/galleries.md)).

### Video settings

Open **Chat Settings → Agents → Illustrator Settings**, **Video messages**.

- **Generated Videos**: lets characters send video messages on their own. Off by default in new chats, because each clip is a video request. It also shows as **Videos** in the **Commands** list.
- **Video Run Interval**: shown once **Generated Videos** is on. How many messages must pass between clips. Set it to **0** to stop automatic clips.
- **Video model**: the video account. **Default video provider** uses your default.
- **First frame**: the picture the clip starts from (below).

`/video` and the Gallery **Video** button work either way and ignore the interval. Swiping a reply that sent a clip lets the new swipe send its own. In a group chat each character can send one clip per reply, up to **Max videos per reply** (3 by default) under **Settings → Images & Video → Video Generation**.

**First frame** options:

- **New selfie, or the avatar if no selfie provider** (default): a new selfie when selfies are on and have an image model, otherwise the avatar.
- **New selfie, then animate it**: always a new selfie, also saved to the Gallery. It needs selfies on and an image model.
- **Avatar or sprite**: the avatar, or a full-body sprite if there is no avatar.
- **Prompt only (no picture)**: no picture. Some ComfyUI workflows fail without one. If **Send Avatar References** includes videos, this reads **Prompt only (avatar from Send Avatar References)** and starts from the avatar.

With **Review image and video prompts** on, you review the selfie prompt together with the clip prompt.

Pictures in other formats, such as WebP, are converted for the video service. One video message is one video request, plus one image request when it starts from a new selfie. Your **Prompt Model** writes the video prompt, and its instructions are in **Settings → Images & Video → Prompt Overrides**, under **Video prompt templates** (see [Prompt Overrides for Image and Video](../media/prompt-overrides.md)).

## When a character mentions a photo but sends none

Models sometimes write "here is a picture" and leave out the tag. Marinara recognizes common English and German announcements and takes the selfie anyway. Promised, conditional and refused photos send nothing.

For other wordings and languages, turn on **Decision model check** in the chat's **Illustrator Settings**. The [Decision model](../connections/decision-models.md) then reads a reply that mentions a photo but carries no tag, and decides whether a selfie is sent. It is off by default and needs a Decision model.

## Reference: the selfie tag

Characters ask for a selfie with a tag in their reply. You never type it. It looks like `[selfie]`, optionally with context:

```text
[selfie: context="standing beside the river at sunset"]
```

`[selfie: "standing beside the river"]` and `[selfie: standing beside the river]` also work, in any letter case. Marinara removes the tag and posts the picture.

With **Character Exchanges** on, a tag can name the others in it, with `context` before or after:

```text
[selfie: with="Starfire, Raven" context="the three of us on the rooftop"]
```

## Related guides

- [Conversation Mode: Getting Started](getting-started.md)
- [Image Generation Providers and Setup](../media/image-providers.md)
- [Image Style Profiles](../media/style-profiles.md)
