# Scene Video Generation

A scene video is a short MP4 clip of the scene. It can animate a Gallery picture, with the picture as the first frame and the AI adding motion. In Roleplay it can also be made from the story alone. This guide shows how to set up a video service, make clips from the Gallery and Game mode, and change the video settings.

Scene videos work in Roleplay and Game mode chats. Conversation chats send video messages instead. See [Video messages](../conversation/selfies.md#video-messages).

Game mode and **Animate illustration** always start from a picture, so generate or upload one first. In Roleplay, `/video` and the Gallery's **Video** button follow Illustrator's **First frame** setting. With no First frame chosen, they need no picture.

Scene videos need a video model, not an image model. Finished clips are saved with the chat and shown in the Gallery, where you can pin, download or view them.

## Set up a video service

1. Click **Connections** in the top bar, then **Add**. The **Add account** window opens.
2. Click **Video** in the type chips and choose a service. The services are listed below.
3. Paste the API key for a cloud service. Local ComfyUI needs none. SwarmUI needs a Swarm auth token only if your server requires an account.
4. Click **Connect**. Under **Found in … — use it for:**, tick **Video**. If the row has an empty field, type the model ID. Click **Done**. NanoGPT has no default model, so pick one from its list. For ComfyUI and SwarmUI, the field can stay empty. Type a model there only when your workflow uses `%model%`.
5. Open the video model and click **Test video** to check it.

Each service fills in a default address and, where it applies, a default model. NanoGPT has no default model, so pick one.

| Video service | Default model | Notes |
| --- | --- | --- |
| **Google Gemini** | `gemini-omni-1.2-flash` | Runs Gemini Omni through the Gemini API. |
| **xAI / Grok** | `grok-imagine-video-1.5` | Grok Imagine video through the xAI Videos API. |
| **OpenRouter** | `google/veo-3.1` | Lists the video models OpenRouter offers today. |
| **NanoGPT** | none, pick one | Video models through NanoGPT. |
| **Atlas Cloud** | `google/veo3.1/text-to-video` | Hosted text-to-video and image-to-video models. |
| **Seedance 2.0** | `seedance-2-0` | Text, first-frame, and first and last frame modes. |
| **Kling** | `kling-4.5-preview` | Kling's own models, with an API key from Kling. |
| **ComfyUI** | set by the workflow | Local WAN and other video workflows in API format. |
| **SwarmUI** | set by the workflow | ComfyUI video workflows through your SwarmUI server. |

On October 22, 2026 Google switched off its Veo models and `gemini-omni-flash-preview`. If your Google video model still has one of those names, open it and choose `gemini-omni-1.2-flash`.

For **ComfyUI**, use `http://127.0.0.1:8188` and paste an API-format video workflow into **ComfyUI workflow (required)**. See [ComfyUI Workflow Setup](comfyui.md#comfyui-video-workflows) for placeholders and output nodes.

For **SwarmUI**, Marinara fills in `http://127.0.0.1:7801`. Paste an API-format video workflow into **ComfyUI workflow (required)**. SwarmUI cannot use the `%reference_image_name%` placeholders, so use `%reference_image%`. If your server requires an account, paste a Swarm auth token into **API key**.

### Make it the default video model

To use a video model when a chat has none of its own, set the **Video** job on the **Jobs** tab of the **Connections** panel. Chat settings and the Game setup show it as **Default video provider**. Without a chat model and without a default, video actions warn you to pick one.

### Video prompting instructions

Each video model has a **Video prompting instructions** box. Use it to tell the AI that writes your video prompts what your video model expects, such as camera moves, prompt length or sound. These instructions guide Roleplay gallery animations, Conversation video messages and Storyboard's **Image-aware shot planning**. If the AI copies a whole sentence of it into the prompt, Marinara removes that sentence. Game mode scene videos, call clips and animated expressions write their prompts separately and ignore it.

### Video defaults per model

A video model has a **Video defaults** panel for default clip length, aspect ratio and resolution. These defaults override the app-wide fallback length.

Default length, range, aspect ratio and resolution for each service:

- Gemini Omni: 10s, 3 to 15s, 16:9, 720p.
- xAI / Grok: 10s, 1 to 15s, 16:9, 720p.
- OpenRouter: 10s, 16:9, 720p. The panel offers the lengths and resolutions that OpenRouter lists for the model. For a model OpenRouter does not list, it offers 1 to 60s.
- Atlas Cloud: 8s, 1 to 60s, 16:9, 720p.
- Seedance 2.0: 5s, 4 to 15s, 16:9, 720p.
- Kling: 10s, 16:9, 1080p. The panel offers the lengths and resolutions of the chosen model. See [Kling models](#kling-models).
- ComfyUI and SwarmUI: 5s, 1 to 60s, 16:9, 720p.

### Seedance reference frames

Seedance must fetch your reference image over a public web link. A local Marinara server has none, so plain local setups need one extra step.

1. Open the Seedance model.
2. Turn on **Upload Seedance reference frames temporarily**. The frame goes to a temporary public link.
3. Optional: set **Temporary link lifetime**. The default is 12 hours.

If your Marinara server already has a public address, you can set an environment variable instead. See the [Server Configuration Reference](../CONFIGURATION.md).

## Make a video from the Gallery

Roleplay and Game mode chats can make scene videos from the Gallery. Open **Chat settings** and expand **Gallery**. The Gallery has an **Images** tab and a **Videos** tab, each with a count. This is the chat's Gallery, not the Gallery on a character card (see [Character and Persona Galleries](../characters/galleries.md)).

### In Roleplay

**Video** in the action row at the top of the Gallery makes a clip of the latest reply, the same as `/video`. Add a description after `/video` to say what the clip should show.

- **First frame**: follows Illustrator's **First frame** setting. That is a new Illustrator picture of the latest reply (drawn first, then animated), the character's avatar or sprite, or no picture. With none chosen, the clip is made from the story alone.
- **Avatar**: the clip starts from whoever your description names first, including your persona. You can use one part of a name if no one else shares it, written with a capital letter ("Lena" for "Dr. Lena Kowalski"). If your description names no one, the clip starts from the chat's character.
- **Review**: with **Review image and video prompts** on, you can review and edit the clip's prompt first.
- **Context**: the AI reads as many recent messages as Illustrator does for a picture (Illustrator's **Context size**, under **Agent budget** on its setup screen).
- **No picture**: when the clip starts from no picture or an avatar, the AI describes the scene itself. Its instructions are **Roleplay clip director**, under **Settings → Images & video → Prompt overrides → Video prompt templates**.

The finished clip plays inline under the latest reply, even when the picture came from an earlier one. Clips do not open in a floating window on their own. To float one, use **Pin video to chat** under **Videos**. Remove a clip from a message with its **X** button. The clip stays in the Gallery.

### In Game mode

Before you start: turn on **Enable scene videos** under **Chat settings → Agents → Illustrator**. It is off in a new game, and the Gallery has no video buttons while it is off.

1. Make sure the game has a scene illustration. Use **Illustrate** to make one. The clip starts from the latest one.
2. Click **Video** in the action row at the top of the Gallery.
3. If **Review image and video prompts** is on (**Settings → Images & video → Overall generations**), review or edit the prompt and click **Generate**. Canceling does not start a request.
4. The button shows **Generating...** and a banner says video generation is running.
5. When it finishes, the clip appears under **Videos**.

If there is no illustration, Marinara says "Generate a scene illustration before generating a scene video." Make one and try again. To animate a picture you uploaded, see [Animate one picture](#animate-one-picture).

### Animate one picture

1. Open the **Images** tab.
2. Hover over the picture.
3. Click **Animate illustration** (the film icon).

With prompt review on, a window shows the exact compiled prompt, duration, aspect ratio and resolution for that picture. Your edit applies only to that clip. In Roleplay, the AI planning the motion reads as many recent messages as Illustrator does, ending at the reply the picture belongs to. Its reusable instructions are **Roleplay gallery animation director** under **Settings → Images & video → Prompt overrides → Video prompt templates**.

Each clip under **Videos** plays inline with its length and model name. Use **Pin video to chat** or **Download scene video**. With no clips, the tab reads **No videos yet**.

## Choose a service

All nine services make short clips from your image.

- **Google Gemini**: Gemini Omni, 3 to 15 seconds in 720p or 1080p.
- **xAI / Grok**: 1 to 15 seconds, with a shorter prompt limit than most others.
- **OpenRouter**: many video models on one account. Marinara reads OpenRouter's own list of what each model takes and changes your length to the nearest listed one. If the model does not offer your resolution, Marinara takes the next higher one. It sends your picture as a first frame or as a reference picture, whichever the model takes.
- **NanoGPT**: 1 to 60 seconds, no default model.
- **Atlas Cloud**: loads Atlas Cloud's current video catalog, image-to-video models first, each with its starting price per second of output. If it cannot, Marinara shows Veo 3.1 and Seedance 2.0 starter models. You can type an exact model ID. Model limits still apply.
- **Seedance 2.0**: 4 to 15 seconds, with first-frame and first-and-last-frame modes. It needs a public link to your reference image.
- **Kling**: 3 to 45 seconds, depending on the model. See [Kling models](#kling-models).
- **ComfyUI**: local, through your API-format workflow. Marinara uploads the reference image directly when the workflow uses `%reference_image_name%`.
- **SwarmUI**: local, through your workflow and SwarmUI server. The reference image goes in through `%reference_image%`.

Video jobs are slow. The service starts the job, and Marinara waits and checks until the clip is ready. A clip can take several minutes. Large local WAN models may need more than the 30-minute default. Raise **Video generation** in **Settings → Advanced → Request timeouts** and restart Marinara.

### Atlas Cloud model differences

Atlas Cloud models do not all accept the same settings. Before each request, Marinara reads the model's published input schema from `static.atlascloud.ai` and adjusts your defaults to match it.

- Marinara puts the source picture in the image field that the model uses.
- Marinara changes the clip length to the nearest length the model offers. For a model limited to 5 or 10 seconds, an 8-second default becomes 10.
- If the model does not offer your resolution, Marinara takes the next higher one, or the highest one when there is none above it. Models that take a pixel size get the closest `width*height` for your aspect ratio and resolution.
- Marinara leaves out a setting the model does not support, so the model's default applies.

The server log lists every changed value on a line starting `[video-gen/atlas-cloud] fitted request`. If the schema cannot be read, Marinara sends the same general request as before.

Pick an image-to-video model for scene videos. A text-to-video model has no image field. It ignores your picture and makes an unrelated clip from the prompt, and the server log says so. **Test video** sends a plain gradient as the first frame when the model needs an image, so image-to-video models can pass the test.

Many Atlas Cloud models have inputs of their own, such as `negative_prompt`, `seed`, `generate_audio`, `shot_type`, `enable_prompt_expansion` or LoRA lists.

1. Open the Atlas Cloud model and pick or type a model.
2. Expand **Video defaults**, then **Atlas Cloud setup**.
3. Find **Model options** under the length, aspect ratio and resolution controls.

The top of **Model options** lists the lengths, resolutions, frame sizes and aspect ratios the model accepts. A text-to-video model also shows a warning. Each option uses Atlas Cloud's own name and description, and starts on **Model default**, with the default in brackets. An option left on **Model default** is not sent. Change one to send your value with every video from this model, including **Test video**. List and object inputs, such as LoRAs, take JSON.

Choices are saved per model. **Reset model options** clears them for the current model. Click **Save** to keep your changes. If a saved option no longer fits the model, Marinara leaves it out and names it in the log line.

### Kling models

**Kling** makes clips through Kling's own API, with your own API key. Create the key at [kling.ai/dev/api-key](https://kling.ai/dev/api-key). An older pair of an access key and a secret key does not work.

Kling's API is paid with units that you buy in advance, on [Kling's pricing page](https://kling.ai/dev/pricing). A subscription to the Kling app does not include them.

| Model | Length | Resolution | Pictures |
| --- | --- | --- | --- |
| `kling-4.5-preview` | 3 to 45s | 480p, 1080p | First and last frame |
| `kling-4.0` | 3 to 30s | 720p, 1080p | First and last frame |
| `kling-4.0-flash` | 3 to 20s | 720p | First frame |
| `kling-3.0-turbo` | 3 to 15s | 720p, 1080p | First frame |

- If the model does not offer your length or resolution, Marinara takes the nearest one it offers.
- A clip that starts from a picture keeps the shape of that picture. The aspect ratio setting is for clips without a picture.
- `kling-3.0-turbo` reads prompts of up to 2,500 characters. Marinara shortens a longer one.
- **Connect**, and **Test** in the account's **⋯** menu, check your API key and cost nothing. **Test video** makes a clip and uses units.

## Make a video in Game assets

Game mode has a second place to make a scene video, **Game assets**. Click its folder button, near the top right of the chat. It opens as a window on a computer and a full-width panel on a phone. If you moved it into Chat settings, open the **Game assets** section there.

1. Open **Game assets**.
2. Click **Generate video** ("Generate a scene video from the latest illustration").
3. The newest clip plays there when ready.

**Generate video** shows when **Enable scene videos** is on. It stays inactive until there is a scene illustration and a video model, either the game's own or the default **Video** model. In the Gallery you may see "Choose a video generation connection in Game settings first." (pick a video model for the game or set a default) or "Generate a scene illustration before generating a scene video." If a clip fails, the panel shows "Scene video generation failed." Try again, and check your key if it keeps failing.

## Choose a video model for a chat

Each chat picks its own video model on the **Illustrator** card, under **Chat settings → Agents → Illustrator → Scene videos**.

- **Roleplay**: **Scene videos** ("Generate manual MP4 scene videos from gallery images") has one control, the video model list.
- **Game mode**: turn on **Enable scene videos** first. It is off in a new game. **Scene videos** ("Generate MP4 scene videos from game illustrations") then appears below it with more controls. The video model list picks the model. **Game video prompt** is the template that decides how the picture animates. The built-in default is **Cinematic scene video**. To change its text, edit **Game video** under **Settings → Images & video → Prompt overrides → Video prompt templates**.

**Game video prompt** controls manual Gallery and Game assets videos in Game mode. Roleplay gallery animations use **Roleplay gallery animation director** instead. The Storyboard agent has its own default **Storyboard video prompt**. Each chat can override it under **Chat settings → Agents → Storyboards**. Resetting returns to the Storyboard agent default.

When you create a Game mode chat, the setup wizard has a video model picker on the **Features** step, after you turn on **Illustrator**.

## Video generation settings

Some video defaults are app-wide. Open **Settings → Images & video** and find **Video generation** ("Set default clip lengths for Game, Gallery, and Calls").

- **Default scene video length**: used only when the selected video model has no length of its own. The default is 10 seconds. The range is 1 to 60.
- **Video prompt templates**, in the **Prompt overrides** section of the same tab: edit the reusable video prompts. **Roleplay gallery animation director** sets the instructions sent to the prompt model before a Roleplay gallery clip. Its `${durationSeconds}` variable becomes the clip length.
- **Max videos per reply**: how many video messages Conversation characters can send in one reply, and how many clips Illustrator adds to one Roleplay reply. The default is 3. The range is 1 to 10. Each Conversation character sends at most one. This limit matters in group chats and when you ask for several videos at once. Raise it to let more characters send a clip. Lower it to save requests. Clips past the limit are skipped. `/video` and the Gallery's **Video** button do not count.
- **Animated expression length** belongs to animated portrait sprites. See [Animated Expressions](animated-expressions.md).

## Storyboards

The downloadable Storyboard agent turns a scene into ordered keyframe pictures and can animate them with your video model. See the [Storyboard Agent Guide](../game/storyboard.md). For an LTX 2.3 workflow in ComfyUI, see [LTX 2.3 Storyboards in Game Mode](ltx-2-3-storyboards.md).

## Troubleshooting

### "Choose a video generation connection"

Your chat has no video model and there is no default. Open **Chat settings → Agents → Illustrator → Scene videos** and pick one, or [set a default](#make-it-the-default-video-model). In Game mode, turn on **Enable scene videos** there first. If the list is empty, add one under **Connections**.

### "Generate a scene illustration before generating a scene video"

In Game mode, the **Video** button needs a scene illustration. Use **Illustrate** to make one, or click **Animate illustration** on a picture you have. Roleplay can make a clip from the story alone when no first frame is chosen.

### The video takes a long time

This is normal. Google, xAI, OpenRouter, NanoGPT, Atlas Cloud, Seedance and Kling all start a job and Marinara waits for it. A clip can take several minutes.

### Seedance fails to read the reference image

Seedance needs a public link to your picture. On a local server, turn on **Upload Seedance reference frames temporarily** on the Seedance model. See [Seedance reference frames](#seedance-reference-frames).

### Kling refuses a clip

The message usually starts with the reason in plain words, followed by Kling's own message. If your units are used up or expired, buy more on [Kling's pricing page](https://kling.ai/dev/pricing). If Kling refuses the picture, use one with at least 300 pixels on each side.

### A video request keeps failing

Check that the account has a valid API key and video access. Open the account in **Connections** and confirm the key and model. For server timeouts see the [Server Configuration Reference](../CONFIGURATION.md).

## Related guides

- [Animated Expressions](animated-expressions.md)
- [Storyboard Agent Guide](../game/storyboard.md)
- [LTX 2.3 Storyboards in Game Mode](ltx-2-3-storyboards.md)
- [Supported AI Providers](../connections/providers-reference.md)
- [Server Configuration Reference](../CONFIGURATION.md)
