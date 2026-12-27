# Image style Profiles

A style profile is a reusable "house style" that shapes every image prompt before Marinara sends it to your image service. Use it to make avatars, portraits, selfies, backgrounds, illustrations and sprites look consistent. This guide shows how to pick, edit and test one.

## What a style profile is

Every generated image starts as a text prompt: avatars, portraits, Conversation selfies, scene backgrounds, illustrations and sprites. A style profile is a saved set of rules Marinara adds to that prompt. It can add positive words (what you want), negative words (what you want to avoid) and a preferred prompt style. You pick one profile as the app-wide default. You can override it for one chat or one image model.

To find the editor, open **Library → Chat setups → Image settings** and choose the **Styles** tab. (**Settings → Media → Image generation** has an **Open Image settings** button that goes there too.)

## The built-in profiles

Marinara has 10 built-in style profiles. **Auto** is the default. You can edit any of them and reset a built-in profile to its original values at any time.

Terms used below:

- SDXL is Stable Diffusion XL, a popular open image model you can run on your computer or through a cloud service.
- A checkpoint is one trained image model file. Illustrious, Pony and NovelAI are examples named here.
- Danbooru is a large anime image website. Its short comma-separated tags, like "1girl, long hair, smile", became a common way to prompt anime image models.

The built-in profiles are:

- **Off**: adds no house style and defaults to **Off** grammar, which preserves assembled prompt text without cleanup. If you have a saved version of this profile, select **Off** under **Prompt grammar** or use **Reset** to get the new default.
- **Auto**: infers a consistent look from the character, game, scene, and selected image model. This is the default profile.
- **Anime**: general anime-style tags for clean character art.
- **Danbooru / Illustrious**: Danbooru-style tags aimed at SDXL anime checkpoints such as Illustrious, Pony, and NovelAI.
- **Realistic SDXL**: natural-language realism for SDXL models.
- **Photorealistic**: photo-style prompting with believable skin, lighting, and materials.
- **Cinematic**: dramatic lighting and strong composition for key art.
- **Digital Painting**: concept-art brushwork and designed lighting.
- **Painterly Fantasy**: soft painterly fantasy illustration.
- **Z-Image Turbo Narrative**: compact prose for Z-Image Turbo models that read plain sentences well.

Each built-in profile's **Style text** describes a look, such as "Polished anime illustration with clean lineart, vibrant colors, detailed eyes, and soft cel shading." It can end up in the image prompt, so it never describes the profile itself. Older versions shipped a few that did, such as "Danbooru-tagged anime generation for SDXL, Illustrious, Pony, NovelAI, and similar checkpoints." A profile or copy that still has one of those old texts, word for word, now uses the new one. Style text you changed stays as you wrote it.

## Changing the global style

The default profile applies to every image unless a chat or image model overrides it.

1. Open **Library → Chat setups → Image settings → Styles**.
2. Pick a profile in the **Profiles** list. On a phone, pick it in the **Profiles** dropdown.
3. Click **Make default**. The profile shows **Default** in the list, and the button reads **The default style**.

Your choice saves at once, and new images use it.

## Cloning and customizing a profile

You can edit a built-in profile in place, or use **Clone** to keep the original and build your own.

1. Pick the profile closest to what you want in the **Profiles** list. Picking a profile only opens it for editing; your default stays the same.
2. Click **Clone**. Marinara makes a copy named after the original with "Custom" added and selects it for editing. Your default style stays the same.
3. Change the **Name** field to something you will recognize.
4. Pick a **Prompt grammar** (explained in the next section).
5. Fill in **Style text** with a plain description of the look you want. When an AI writes the image prompt, as the Illustrator, selfies and Noodle do, it follows your Style text instead of copying it. For other images, such as avatars, Marinara may add your Style text to the prompt exactly as you wrote it.
6. Add **Positive tags** (words to include) and **Negative tags** (words to avoid).
7. Open the **Per-image tags** tab to add extra tags for each image kind (avatar, portrait, selfie, background, illustration, sprite).
8. To make your clone the app-wide default, click **Make default**. A chat or image model with its own style profile keeps using that one.

Two buttons help you manage profiles:

- **Reset** works only on built-in profiles. It restores that built-in profile to its original values.
- **Delete** works only on profiles you created, and only while more than one profile exists.

## Prompt grammar modes

**Prompt grammar** tells Marinara how the image model prefers to read a prompt. Pick the mode that matches your model.

- **Hybrid**: a mix of sentences and tags. A safe general choice.
- **Danbooru tags**: short comma-separated Danbooru-style tags. Best for anime SDXL checkpoints like Illustrious, Pony, and NovelAI.
- **Tags**: short comma-separated keywords, without the Danbooru convention.
- **Natural language**: plain sentences. Best for models that read prose, such as DALL-E and Z-Image Turbo models.
- **Off**: keeps assembled prompt text in its original order, including repeated tags. Choose this when your image model needs exact tag sequences.

### Prompt grammar: Off

Choose **Off** to disable grammar processing and prompt cleanup for any style profile. Marinara does not split or rewrite the supplied text, remove duplicates, reconcile gender tags, or move phrases such as `no watermark` into the negative prompt. Marinara does not change the spaces, line breaks or punctuation inside each piece of source text.

For example, this sequence keeps every participant marker next to its description:

```text
2boys, 3girls, 1boy, black hair, 1boy, brown hair, 1girl, long hair, 1girl, short hair, 1girl, red hair
```

Marinara still assembles configured sources, such as connection prefixes, profile tags, generated text and your appearance overrides. It adds a comma and space between sources. **Off** also disables removal of copied style guidance from image prompt writers. It does not control what the prompt-writing model generates.

With **Off**, Illustrator keeps your configured **Illustration** tags even when its prompt template mentions panels or comic layouts. It also leaves the assembled negative prompt unchanged instead of removing repeated negatives or adding default text bans.

You can select **Off** grammar on a profile that adds style tags. The built-in **Off** profile also leaves its style fields empty. Your saved profiles keep their existing grammar until you change it.

## The Test bench

The **Test bench**, inside the Style Profiles editor, previews exactly what Marinara would send, with no real image made.

1. Pick an **Image kind** (for example, portrait or background).
2. Type a rough prompt into **Sample input**.
3. Read the **Final positive prompt** and **Final negative prompt** boxes.

The Test bench also shows a short note about cleanup. If cleanup changes nothing, the note says "No cleanup needed for this sample." If cleanup edits your prompt, the note says how many duplicate or misplaced fragments were cleaned.

## How Marinara cleans the prompt

Before any image request leaves Marinara, it compiles your prompt with the active profile. With **Off** grammar, it assembles sources without cleanup. With the other grammar modes, the compiler:

- removes near-duplicate tags, such as a repeated quality tag;
- moves simple negative phrases like "avoid text" or "no watermark" into the negative prompt;
- keeps your own wording for background, illustration and selfie images, but distills your words to short visual tags it recognizes for portrait, avatar and sprite images; and
- adds the profile's per-image tags for the kind of image being made.

## Before and after example

Say you pick the **Danbooru / Illustrious** profile, set **Image kind** to portrait, and type this into **Sample input**:

```
masterpiece, masterpiece, red-haired knight, no watermark
```

The Test bench then shows this **Final positive prompt**:

```
detailed eyes, solo, upper body, portrait, looking at viewer, anime screencap, masterpiece, best quality, absurdres
```

Three things happened:

- "no watermark" moved out of the positive prompt and into the **Final negative prompt**. The cleanup note counts this change.
- The profile added its own style tags, its portrait per-image tags, and its quality tags. The "masterpiece" in the result comes from the profile's own tags, not from your typed words.
- Your typed words were distilled. For portrait images, the compiler keeps only fragments it recognizes as clear visual cues. "red-haired knight" is not one of them, so it was dropped.

If your subject words disappear for a portrait, avatar, or sprite, try the **illustration** image kind instead. That kind keeps your own wording.

## Setting precedence: chat, connection, then global

Marinara can pick a style profile from three places. The most specific choice wins.

1. A profile chosen for the current chat or game.
2. The style profile set on the image model, under **Local image defaults** in its editor.
3. The default style, the one marked **Default** in **Image settings → Styles**.

The **Local image defaults** section appears only for the services listed in [Image Generation Providers and Setup](image-providers.md#local-image-defaults-per-connection): **SD Web UI (AUTOMATIC1111 / Forge)**, **ComfyUI**, **NovelAI**, **Draw Things**, **Arli AI**, **SwarmUI** and **RunPod Serverless (ComfyUI)**. For every other service the choice falls through to the default style. To set a per-model profile, open the image model, expand **Local image defaults** and pick a profile in the style profile list. Leave it on **Use global default** to follow the global choice. When Marinara can guess a good profile from the model's name, it shows a "Use ..." button that applies it in one click.

## Style for one picture

The picture makers you open yourself show one line under the image model, **Style: <name> · Change**. They are the avatar maker in the character and persona editors, **Create with AI** (character sheets, backgrounds, stickers, emoji and lorebook covers) and the sprite maker. The line starts on the style of the chat you have open, or the style its chat setup or game setup chose. With no chat open, or a chat without a style, it shows the image model's own style, then the default style, in the order above.

Select **Change** to pick another profile from the same list as the chat's **Image style**. The pick applies to the pictures you make while that window stays open. It does not change the chat, the image model or the global default. **Use default** goes back to the starting style. Animated expressions are videos, so the sprite maker hides the line for them.

## Images Professor Mari makes

Professor Mari writes her image prompts herself, so her `mari images` command sends them to your image model exactly as she wrote them. No style profile, per-image tags or connection prompt prefix is added. If you ask her to use your style, she adds `--style`, which applies the image model's own profile, or the global **Default style** if the model has none. She can also use `--style <name>` to apply a particular profile. She can list your profiles and read one in full before she picks.

Every image she makes records her original prompt, the profile used (if any) and the exact prompt sent, so she can show you what a style changed.

On a NovelAI V4 or newer model she gives each character in the picture their own prompt, following the same rules as the Illustrator, so their looks don't mix. Marinara keeps the size she asks for even when the model's **Choose resolution from character count** setting is on. That setting picks a size only when she does not ask for one.

## Related guides

- [Image Generation Providers and Setup](image-providers.md)
- [Illustrator Agent](illustrator-agent.md)
- [Selfies](../conversation/selfies.md)
