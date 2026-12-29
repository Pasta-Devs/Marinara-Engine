# Prompt Overrides for Image and Video

When Marinara makes a picture or a video clip, it writes a prompt for the image or video model from a template. Prompt Overrides let you edit those templates, to change how portraits, selfies, sprites, scene art, storyboards or video clips are described to the model.

These templates affect only images and video, except the two **Noodle Timeline** templates, which change how Noodle posts are written. To change what your chat model is sent, edit a preset instead: see [Preset Editor and Prompt Manager](../prompts/presets.md).

A sprite is a piece of character art, such as an expression or a pose. A storyboard is a set of illustrated frames from a Game Mode turn or a finished Roleplay episode.

Before you start: Prompt Overrides only matter for features that generate images or video, and those need an image or video generation connection first. Without one, the template is never used. See [Image Generation Providers and Setup](image-providers.md) and [Scene Video Generation](scene-video.md).

## Find the editors

Image and video templates are in two places:

| Where | Templates it covers |
| --- | --- |
| **Library → Chat setups → Image settings → Prompts** | Conversation selfies, Game NPC portraits, scene art, storyboard prompts, Maps location artwork, the **Noodle Post Image** template, the editors' **Generate with AI** pictures, and other image builders. |
| **Settings → Media → Prompt overrides** (**Video generation prompt overrides**) | Game and Gallery scene videos, Conversation video messages, Conversation Call character clips, animated Expression portraits. Until the Illustrator agent is installed, the **Media** tab only offers to download it. |

## Editing a template

1. Open an editor.
2. Pick a template from **Registered prompt**. The list depends on the editor.
3. Check the status pill beside it, and read the short description under the dropdown.
4. Under **Available variables**, click a variable chip to insert it. Variables look like `${charName}`.
5. Edit the text in the **Template** box.
6. Check **Rendered preview**. It fills your template with example values.
7. Fix any **Unknown variables** warning. A name that is not on the **Available variables** list is not filled in.
8. Click **Save**.

You see "Prompt override saved", and the pill changes to **Custom active**.

| Status pill | Meaning |
| --- | --- |
| **Default** | No custom template is saved. |
| **Custom active** | Your saved template is in use. |
| **Custom paused** | Your template is saved but turned off. |

## Keep a template without using it

Turn off **Apply this override**, below the preview. Its help says "Turn this off to keep the template saved without using it." Marinara keeps using the built-in template, and the pill reads **Custom paused**.

## Go back to the built-in template

Click **Reset to default**. If an override is saved, Marinara asks you to confirm. The pill returns to **Default**.

## Templates for the editors' Generate with AI buttons

The **Generate with AI** buttons in the character, Persona, wardrobe, sprite and lorebook editors each use a template in **Image prompt templates**:

| Button | Template |
| --- | --- |
| Avatar → **Generate with AI** | **Character Avatar Portrait** |
| **Wardrobe** → an item's **Images** → **Generate with AI** | **Wardrobe Outfit Picture** |
| **Character Sheet** → **Generate with AI**, or **Gallery** → **Generate with AI** → **Character sheet** | **Character Reference Sheet** |
| **Gallery** → **Generate with AI** → **Background** | **Character Gallery Background** |
| **Gallery** → **Generate with AI** → **Sticker sheet** | **Character Sticker Sheet** |
| **Gallery** → **Generate with AI** → **Emoji sheet** | **Character Emoji Sheet** |
| Lorebook editor → cover → **Generate with AI** | **Lorebook Cover** |
| **Sprites** → **Full-body** → **Generate Sprites** | **Full-Body Sprite Framing**, added after the full-body sprite template |

**Character Avatar Portrait** and **Wardrobe Outfit Picture** are the picture prompt that your style profile's tags are added to. `${appearance}` is the appearance in the **Generate with AI** dialog. For a wardrobe item, that is the character wearing the item. Marinara sends the appearance only if your template contains `${appearance}`. The built-in text depends on the **Prompt grammar** of your image style profile. With **Natural language** or **Hybrid**, and with the **Off** style profile, it is a sentence. With **Tags** or **Danbooru tags**, it is tags. When the profile already has its own avatar tags, the built-in avatar template for a tag grammar contains only `${appearance}`. A template you save is sent as you wrote it, whatever the grammar. Tags that your style profile already adds, such as `upper body`, are not sent twice. See [Image Style Profiles](style-profiles.md).

**Full-Body Sprite Framing** can be saved blank. If the framing is blank, Marinara adds no framing text after the sprite prompt. The full-body negative tags, such as `cropped legs`, stay.

## Related guides

- [Image Generation Providers and Setup](image-providers.md)
- [Scene Video Generation](scene-video.md)
- [Image style Profiles](style-profiles.md)
- [Noodle Settings and Chat Carryover](../agents/noodle-settings.md)
- [Preset Editor and Prompt Manager](../prompts/presets.md)
- [Generation Parameters](../prompts/generation-parameters.md)
