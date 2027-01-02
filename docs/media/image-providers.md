# Image Generation Providers and Setup

Image generation powers scene illustrations, selfies, scene backgrounds, and generated avatars, portraits and sprites. This guide shows how to add an image service and what each service needs. Once one image model works, every image feature in the app can use it.

## Add an image service

An API key is a secret code a service gives you so Marinara can use your account. Marinara fills in each service's web address for you, so you rarely type an address.

1. Open **Library → Connections** and click **New connection**. The list of services opens.
2. Open the **Image** tab and find the service. **Search services** helps you find one.
3. Paste your key into the **API key** field. Free and local services need none. For a server you run yourself, fill in the address field.
4. Click **Connect**. Marinara tests the connection.
5. Under **Found in … — use it for:**, tick **Images**. If the service has no model list, type the model ID in the row. Click **Done**.
6. Open the image model and click **Test image**. Marinara makes one 1024 by 1024 test picture, which uses credit like any other picture.
7. Ticking **Images** in step 5 also sets the **Images** job. To change it later, click **Jobs ›** under **Main model** on the **Connections** page, then click **Images**.

To add another image model to a connection, click **⋯** on the connection's row and choose **Add model**. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md) for the full window.

If it did not work: **Test image** fails when the key or address is wrong. Check both first. **Test** in the account's **⋯** menu only checks that Marinara can reach the service. **Test image** makes a real picture and can use credit.

## Get a picture in a chat

Once an image model is set as the **Images** job, ask for a picture in a chat.

1. Install the Illustrator agent: open **Library → Agents**, find **Illustrator** on the **All** tab and click **Get**. See [Illustrator Agent](illustrator-agent.md).
2. Open a Roleplay chat, open **Chat settings**, expand **Gallery** and click **Illustrate**. You don't need to add Illustrator to the chat for this.
3. Wait for **Generating...** to finish. The picture appears in the Gallery.

Until Illustrator is installed, **Illustrate** and **Background** in the Gallery are greyed out with "Illustrate and Background need the Illustrator agent." Click **Get Illustrator** there to open it in **Agents**.

In a Roleplay chat you can also use the `/illustrate` command. See [Slash Commands](../chats/slash-commands.md).

## Choosing a service

Marinara fills in each service's address for you. Cloud services need an account, and most need an API key. Free services need no key. Local services run image software on your own computer.

**Easiest start:** choose **Pollinations**. It is free and needs no account or key. Pick a stronger service later if you want better pictures.

| Service                           | API key                | Where it runs |
| --------------------------------- | ---------------------- | ------------- |
| OpenAI                            | Yes                    | Cloud         |
| OpenAI (ChatGPT)                  | No, uses `codex login` | Cloud         |
| Arli AI                           | Yes                    | Cloud         |
| NovelAI                           | Yes                    | Cloud         |
| OpenRouter                        | Yes                    | Cloud         |
| xAI / Grok                        | Yes                    | Cloud         |
| Venice.ai                         | Yes                    | Cloud         |
| Z.AI                              | Yes                    | Cloud         |
| Atlas Cloud                       | Yes                    | Cloud         |
| fal.ai                            | Yes                    | Cloud         |
| SpicyAPI                          | Yes                    | Cloud         |
| NanoGPT                           | Yes                    | Cloud         |
| LinkAPI                           | Yes                    | Cloud         |
| Block Entropy                     | Yes                    | Cloud         |
| RunPod Serverless (ComfyUI)       | Yes                    | Cloud         |
| Pollinations                      | No                     | Free cloud    |
| Stable Horde                      | Optional               | Free cloud    |
| SD Web UI (AUTOMATIC1111 / Forge) | No                     | Local         |
| ComfyUI                           | No                     | Local         |
| SwarmUI                           | Optional               | Local         |
| Draw Things                       | No                     | Local         |

**Stability AI** ended its image service on December 10, 2026, and **Together AI** ends its image service on January 4, 2027. **Add account** no longer offers either one for images. An account you already have shows the date in its editor and in **Test**. After that date it can't make pictures, so choose another service. A server of your own that works like one of these services keeps working.

Notes for the simple services:

- **OpenAI**: offers the GPT Image models. Only GPT Image 2.6 makes looping GIFs. See [GPT Image 2.6](#gpt-image-26).
- **OpenRouter**: many image models on one account. Marinara reads OpenRouter's own list of what each model takes and sends the size, the shape and as many reference images as the model accepts. A model with **Custom parameters** keeps the request format it had before, so your parameters still fit. Only a picture with a transparent background uses the new format.
- **xAI / Grok**: uses Grok Imagine.
- **NanoGPT**: an aggregator, so use its model list. Marinara sends each model the sizes NanoGPT lists for it, for example `1.5k` with an aspect ratio instead of `1344x768`, and only as many reference images as the model takes. If a model refuses a negative prompt, Marinara draws the picture without one and logs a warning on the server.
- **LinkAPI**: a gateway with its own key, set up from the **Image** tab like the others. Use a model ID from LinkAPI's list.
- **Pollinations**: the fastest way to try image generation. No account needed.
- **Stable Horde**: a crowdsourced network. A free API key gives your requests higher priority in the queue.
- **SD Web UI** and **Draw Things**: start the software with its application interface turned on. Marinara treats Draw Things like an AUTOMATIC1111 server (the app runs on macOS or iOS).
- **Block Entropy**: Marinara has no dedicated handler, so it sends OpenAI-compatible requests. Compatibility is not confirmed. Test with **Test image** before you rely on it.

If you fill in the address of an **OpenAI**, **xAI / Grok** or **OpenAI-compatible** account yourself, type the one that the service's documentation gives. Marinara adds `/images/generations` to the end, or `/images/edits` when it sends reference images, and keeps a query such as `?api-version=…`. An address with no path, such as `https://example.com`, gets `/v1/images/generations`. An address that already ends in `/images/generations` or `/images/edits` is used as it is, with the last part switched between the two as needed. Two exceptions: a NanoGPT address such as `https://nano-gpt.com/api/v1` goes to NanoGPT's `/v1/images/generations`, and a Gemini image model on an **OpenAI-compatible** account goes to `/chat/completions` on the address instead.

## Services with special setup

### GPT Image 2.6

GPT Image 2.6 runs on an **OpenAI** connection. **GPT Image 2.6 Flare** is the faster model. **GPT Image 2.6 Sunburst** gives higher quality and more consistent results across edits. Both take the same sizes and transparent backgrounds as GPT Image 2.5, and **Image quality** goes up to **Max**.

The model plans each picture before it draws. To make it plan less, add `{"complexity": "low"}` or `{"complexity": "medium"}` to the image model's **Custom parameters**. The default is `high`. Higher complexity can take longer and can change more than you asked for in an edit.

GPT Image 2.6 can also make a short looping GIF. Marinara asks for one only where a feature or a downloaded agent offers GIFs:

| Limit                  | Value                                            |
| ---------------------- | ------------------------------------------------ |
| Connection                | **OpenAI** with an API key                       |
| Models                 | GPT Image 2.6 Flare or Sunburst                  |
| Frames                 | 2 to 12, 9 by default                            |
| Frame length           | 20 to 2000 ms, 200 ms by default                 |
| Frame size             | About 0.66 MP: 816x816 square, 608x1088 portrait |
| Pictures sent          | None. A GIF is drawn from the prompt alone       |
| Transparent background | No                                               |

OpenAI allows more frames but does not publish how many pixels one GIF may have, so Marinara keeps to 12 small frames. **OpenAI (ChatGPT)**, **OpenRouter Images**, **NanoGPT** and other services can't make GIFs. Marinara refuses those requests before it sends anything, so you pay nothing. Marinara sends GIF requests to an **OpenAI-compatible** connection the same way it sends them to OpenAI.

A failed GIF is never replaced by a still picture. If the service answers with a still, the request fails. The **Images** job's **If it fails** model is tried only when it can make GIFs.

> **Warning:** OpenAI does not publish the price of a GIF. Expect one GIF to cost several pictures, and you are also charged when the service returns a still picture instead.

### OpenAI (ChatGPT)

This service uses your ChatGPT plan instead of an API key, so images need no OpenAI API credit.

1. On the computer that runs Marinara, install the Codex CLI and run `codex login` once. It is the same sign-in the ChatGPT chat connection uses. See [Claude, ChatGPT, and Grok Subscription Connections](../connections/subscription-clis.md#openai-chatgpt).
2. In **New connection**, open the **Image** tab and choose **OpenAI (ChatGPT)**. There is no key or address to fill in. Under **Found in … — use it for:**, the **Images** row is filled in with the model `gpt-image-2`, the one Codex uses for images.

**Test** in the account's **⋯** menu only checks that Marinara can read your Codex login. **Test image** makes a real image and counts against your ChatGPT image limits. This service can't make GIFs, even with a GPT Image 2.6 model ID. With reference images, Marinara sends an edit request with up to 16 of them. ChatGPT may return a different pixel size, so Marinara also states the wanted aspect ratio in the prompt. This service uses the ChatGPT image endpoint that Codex uses, not the public OpenAI API, so OpenAI can change it without notice.

### Arli AI

It runs hosted Stable Diffusion models. A model is required, so type the name of the Arli AI image model you want. It uses the same **Local image defaults** fields as SD Web UI (see [Local Image Defaults](#local-image-defaults-per-connection)). The first reference image is used as a starting picture. This service is for images only. For Arli AI chat models, see [Supported AI Providers](../connections/providers-reference.md#arli-ai).

### NovelAI

NovelAI focuses on anime-style art. On V4, V4.5 and V5 models, Marinara sends native per-character prompts for storyboards, Illustrator scenes and Professor Mari's images, one for each visible character, even when only one character is visible. A character prompt includes a position only when the scene has a clear layout; otherwise NovelAI places the characters itself. Precise reference images work on V4.5 and V5 models.

`nai-diffusion-5-full-medium` is V5 Full with NovelAI's Medium effort. NovelAI sets the steps, sampler, noise schedule and guidance rescale for it and takes no undesired content of yours, so Marinara leaves out your values for those and your negative prompt.

### Venice.ai

Marinara uses Venice's native image endpoint, turns off Venice's optional safe-mode blur and maps requested sizes to each model's size format. Venice's own policy or model limits can still reject a request.

### Z.AI

Use a general Z.AI API key. GLM Coding Plan keys and the `/api/coding/paas/v4` address do not work for images. Choose **GLM-Image** or **CogView 4**. Marinara maps the aspect ratio to a size the model supports and downloads the temporary result into local storage. It is text-to-image only and sends no reference images.

### Atlas Cloud

Marinara loads Atlas Cloud's current text-to-image and image-to-image catalog. If it cannot, it shows a starter list (Nano Banana, Gemini Flash Image, FLUX 1.1 Pro). You can always type an exact model ID. Jobs run asynchronously, so Marinara starts the job and polls until the image is ready. Before each request, Marinara reads the model's published input list and sends the shape, the resolution and the reference images the way the model takes them. Reference images go to edit, image-to-image, reference-to-image and Kontext models. To use them with Nano Banana 3 or FLUX 3.1, pick the model ID that ends in `/edit`.

### fal.ai

Create an API key at [fal.ai](https://fal.ai/dashboard/keys). The starter list has FLUX.1, FLUX 3.1, Nano Banana 3 and Muse Image 2. You can type another text-to-image endpoint ID with a compatible input and output. **Test** in the account's **⋯** menu checks the setup only. **Test image** sends a real request and uses fal.ai credit.

Marinara sends the prompt and sizes and downloads the first returned image. Negative prompts are added as text. Use **Custom parameters** for model options such as `seed`, `num_inference_steps` or `image_size`. It uses synchronous text-to-image requests, sends no reference images and does not resume interrupted jobs. See the model's [API reference](https://fal.ai/models/fal-ai/flux/schnell/api).

### SpicyAPI

Create a key in the [SpicyAPI console](https://spicyapi.ai/console/keys) and choose **SpicyAPI**. Marinara fills in the model `alibaba/z-image-spicy-pro/text-to-image`. You can type another ID, such as `bytedance/seedream-5.0-pro/text-to-image`. **Test** in the account's **⋯** menu reads the model list, so it costs nothing. **Test image** makes a real image and uses your balance.

Choose the **SpicyAPI** service. Do not use **OpenAI** or an OpenAI-compatible connection with a SpicyAPI address. SpicyAPI's OpenAI-style address handles text only.

Each model takes its own settings. Marinara asks SpicyAPI which ones the model accepts and sends only those, using the closest shape it offers (aspect ratio, width and height, or a fixed size). A model with no negative prompt field gets the negative prompt added to the end of the prompt. Use **Custom parameters** for other options such as `seed`, `resolution` or `loras`.

Each image is a task. Marinara waits, checks back after about a minute, then downloads the result. If the connection drops, Marinara resumes the same task instead of paying for a new one. Edit models (IDs ending in `/edit`) receive your reference images. SpicyAPI takes up to 1 MB per image and 2 MB per request, so Marinara shrinks larger images and leaves out extras that do not fit.

### SwarmUI

SwarmUI can distribute ComfyUI jobs across its own queue. A local server without accounts needs no key. If your server requires an account, paste a Swarm auth token into **API key**. The model list shows models on your SwarmUI server.

The **ComfyUI workflow (optional)** field can stay empty. Leave it empty to use SwarmUI's own image settings, or paste a workflow (see below). Turn on **Save images in SwarmUI** in **Local image defaults** to also keep each image in SwarmUI's output folder. Marinara keeps its own copy either way.

### Local services on your network

`localhost` means the computer that runs Marinara. Local image servers on that computer work with no extra setup. If the server runs on another computer on your network, use that computer's address. For an **OpenAI-compatible** image server there, also allow local network addresses in the server configuration. See the [Server Configuration Reference](../CONFIGURATION.md).

When a service returns a URL instead of image data, Marinara downloads public CDN URLs through its normal outbound-request checks. A private or loopback result URL is accepted only when its scheme, hostname and port exactly match the configured image service. Redirects from that origin cannot jump to another local service. If a local proxy stores results on a different private origin, make it serve those files through the same origin as its image API.

## Edit an existing picture

Open a picture in a gallery and choose **Regenerate image**. For an avatar, click **Edit** in the **Basics** section of a character or persona editor. Select an image model, then choose **Edit image**. The controls depend on the selected service:

| Service                           | Whole-image edits | Painted-mask edits |
| --------------------------------- | ----------------- | ------------------ |
| Native NovelAI                    | Yes               | Yes                |
| SD Web UI (AUTOMATIC1111 / Forge) | Yes               | Yes                |
| Draw Things                       | Yes               | No                 |

Change the prompt and **Strength**, then choose **Apply edit**. Where mask tools are available, paint the area to redraw and choose **Inpaint image**. **Noise** and **Reuse original seed** are available only for native NovelAI. Other services still support ordinary regeneration with a changed prompt.

Edits use the displayed picture as their source canvas. Changing to a service without mask support clears the painted mask. An avatar edit stays a preview until you choose **Use as avatar**.

## ComfyUI workflow JSON and RunPod

For **ComfyUI**, **SwarmUI** and **RunPod Serverless (ComfyUI)** a **ComfyUI workflow (optional)** or **(required)** field appears. Paste a workflow JSON you exported from ComfyUI with **Save (API Format)**, **Export (API)** or **Export to API**, depending on your ComfyUI version. It is optional for ComfyUI and SwarmUI and required for RunPod, which needs your RunPod API token as the API key, a **RunPod endpoint ID** and the workflow.

Put these text markers in the workflow where Marinara should fill in a value:

- `%prompt%` and `%negative_prompt%` for the prompts.
- `%width%`, `%height%` and `%seed%` for size and seed.
- `%model%`, `%steps%`, `%cfg%`, `%sampler%`, `%scheduler%` and `%denoise%` for generation settings.
- `%reference_image%` and `%reference_image_01%` to `%reference_image_04%` for reference image data.
- `%reference_image_name%` and `%reference_image_name_01%` to `%reference_image_name_04%` to upload reference images and fill in their filenames for a ComfyUI LoadImage node.

`%prompt%` matters most. The editor warns you when it is missing. For ComfyUI, an empty field uses a built-in default workflow. For SwarmUI it uses SwarmUI's own settings. RunPod has no default, so the workflow is required. All three accept up to 4 raw base64 reference images. Filename-upload placeholders work for ComfyUI and RunPod, not for SwarmUI.

See [ComfyUI Workflow Setup](comfyui.md) for the full export steps, examples, quoting rules, reference images, character-specific workflows, network access and troubleshooting.

## Local Image Defaults per connection

A **Local image defaults** panel appears on an image model for **SD Web UI (AUTOMATIC1111 / Forge)**, **ComfyUI**, **NovelAI**, **Draw Things**, **Arli AI**, **SwarmUI** and **RunPod Serverless (ComfyUI)**. Draw Things and Arli AI show the SD Web UI fields. SwarmUI and RunPod show the ComfyUI fields. These apply only when this model makes an image. **Reset** restores the built-in values.

Every service has a **Seed** field. A value of -1 gives each image a random seed. Any other number is used as the seed every time. The other fields depend on the service.

| Service               | Field           | Default           |
| --------------------- | --------------- | ----------------- |
| AUTOMATIC1111 / Forge | Steps           | 20                |
| AUTOMATIC1111 / Forge | CFG scale       | 7                 |
| AUTOMATIC1111 / Forge | Sampler         | Euler a           |
| AUTOMATIC1111 / Forge | Img2img denoise | 0.6               |
| ComfyUI               | Steps           | 20                |
| ComfyUI               | CFG scale       | 7                 |
| ComfyUI               | Sampler         | euler_ancestral   |
| ComfyUI               | Scheduler       | normal            |
| ComfyUI               | Denoise         | 1                 |
| NovelAI               | Steps           | Automatic         |
| NovelAI               | Prompt guidance | Automatic         |
| NovelAI               | Sampler         | k_euler_ancestral |
| NovelAI               | Noise schedule  | karras            |

Each service also has **Prompt prefix** and **Negative prefix** fields. Text there is added to the front of every prompt on this model. AUTOMATIC1111 / Forge and ComfyUI have a **Clip skip** field. AUTOMATIC1111 / Forge adds a **Restore faces** toggle. ComfyUI adds a toggle to upload a tiny placeholder when no reference image is given, which matters only for custom workflows with reference placeholders. NovelAI adds **Guidance rescale** and **UC preset**.

NovelAI's **Steps** and **Prompt guidance** are empty by default, which means **Automatic**: Marinara sends NovelAI's own default for the model, shown in the empty field. That is 23 steps with guidance 7 on V5, guidance 5 on V4.5 and 5.5 on V4. Type a number to use your own. Clear the field to go back to automatic.

NovelAI also has **Background dataset for backgrounds**, off by default. When it is on, background pictures (Character and persona gallery backgrounds, chat and Illustrator scene backgrounds, chat gallery location pictures and game backgrounds) start with NovelAI's `background dataset` tag on V4.5 and V5 models. NovelAI's background dataset leans photographic, so leave it off if your backgrounds should match an anime-style chat.

## Transparent backgrounds

Sprites and sticker or emoji sheets look best with a see-through background. Each image model has a **Transparent backgrounds** setting that says whether it can draw one:

- **Automatic** (the default) uses what Marinara knows about the model. It shows **Automatic (supported)** for GPT Image 1, 1.5, 2.5 and 2.6 on OpenAI, OpenRouter or OpenAI (ChatGPT), for NovelAI V5 (Full or Curated) on NovelAI's own service, and for Nano Banana 3, Riverflow Pro 2.5 and later, MAI Image 2.7 and Seedream 5.0 and 5.5 on OpenRouter. It shows **Automatic (not supported)** for everything else, including GPT Image 2.
- **Supported**: the model or workflow returns pictures with a real see-through background, for example a ComfyUI workflow that removes the background before it saves.
- **Not supported**: always use the flat color Marinara removes, even on a model that could do better.

When the model draws see-through pictures, sprites and sheets ask it for one and keep the result exactly as drawn. Otherwise the model is asked for a flat green, magenta or cyan background, and Marinara removes it. Whatever the setting, a picture that comes back see-through is never cleaned again. A picture a supported model sends back with a solid background is left as drawn and marked in the sprite review step, where **Apply cleanup** removes it.

NovelAI is asked with its own tags, `transparent background, alpha transparency`, and without the flat-color fallback, which a tag model would read as something to paint.

An OpenAI-compatible server that needs its own option for transparency can get it from **Custom parameters**, for example `"background": "transparent"`.

## Reference image support varies by service

A reference image is an existing picture you send with your prompt, so the new image keeps a character's face or an art style.

| Service                                         | Reference images                                                      |
| ----------------------------------------------- | --------------------------------------------------------------------- |
| OpenAI                                          | Up to 16, GPT Image models only. None for a GIF                       |
| OpenAI (ChatGPT)                                | Up to 16                                                              |
| NovelAI                                         | Up to 16, V4.5 and V5 models only                                     |
| xAI / Grok                                      | Up to 3                                                               |
| NanoGPT                                         | Up to 3, within the model's limit. None for text-to-image models      |
| ComfyUI, RunPod Serverless (ComfyUI), SwarmUI   | Up to 4, through workflow placeholders                                |
| Arli AI, SD Web UI, Draw Things                 | First image only, as image to image                                   |
| Atlas Cloud                                     | Models that edit pictures only, up to the model's limit               |
| SpicyAPI                                        | Edit models only, up to the model's limit, shrunk to fit              |
| OpenRouter                                      | Up to the limit OpenRouter lists for the model                        |
| Venice.ai, Z.AI                                 | Not supported for text-to-image                                       |
| Pollinations, Stable Horde, fal.ai              | Not supported                                                         |

NovelAI precise reference works on V4.5 and V5 models, such as `nai-diffusion-4-5-full` or `nai-diffusion-5-full`. On an older model, Marinara renders without the references and logs a warning on the server. V5 has no style fidelity, so it ignores **Style fidelity (V4.5 only)**. NovelAI charges 5 Anlas for each reference picture, on every image you generate.

To cap that cost, set **Reference pictures per image** in the connection's NovelAI settings. Leave the field empty for no limit. The style reference counts toward the limit. When a chat picture (Illustrator, selfies, Regenerate) has more references than the limit, Marinara drops lorebook pictures first, then the Maps location, then outfit pictures, and keeps the characters' own pictures longest. For other features that use that connection, such as Game mode and agent packages, Marinara keeps the first pictures in the list and drops the rest. A limit of 0 sends no references at all.

**Reference strength**, in the same settings, says how closely a picture follows its references. On V5 it goes up to 5, and NovelAI says a fairly high strength often works best, so it is 2 by default. Raise it when your characters don't look like themselves. Lower it when pictures copy the pose or expression of a reference, which happens at very high values. V4.5 goes up to 1, so a higher number counts as 1 there. It covers every reference picture except the style reference, which has its own **Style strength**.

On V5, chat pictures (Illustrator, selfies, Regenerate) tell NovelAI what each reference is for. An avatar, character sheet or transformation picture shows who the character is, so Marinara sends it with **Prefer same outfit** off, and the clothes in the prompt are used. Marinara sends a worn outfit's picture with **Prefer same outfit** on, so the character keeps that outfit. Marinara sends a picture marked **Only the outfit** in the wardrobe as NovelAI's Outfit reference, which copies the clothes and not the face. This works best when the prompt names the clothes, even in a word or two: with no clothing in the prompt, NovelAI still copies the outfit from the references. Location and lorebook pictures keep their usual settings.

**Character references without their art style** sends those pictures as NovelAI's Character reference instead of Character & Style, so NovelAI takes the character's identity and clothing from the pictures, and your prompt's style tags set the art style. It also covers the avatar pictures sent when you generate an outfit in a character's wardrobe, and the characters that agent packages such as Otome Hearth draw. It is off by default and applies to V5 only.

## Use another model for pictures with references

Some image models draw well from text alone. Others copy a face or an outfit from reference images. You can use both: one model draws your ordinary pictures and hands every picture with references to the other.

Before you start, add both models. See [Add an image service](#add-an-image-service).

1. In **Connections**, open the image model that draws your ordinary pictures.
2. Under **Connection for pictures with references**, choose the other image model.
3. Click **Save**.

The other model now draws every picture that is sent with a reference image: an avatar or a character sheet, an outfit, a picture from a lorebook entry or a location, or an existing picture you ask Professor Mari to change. It uses its own settings, **Image prompting instructions** and style profile. A style profile chosen for the chat still wins. The Gallery saves the name of the model that drew the picture. A picture without reference images stays on the first model.

If it did not work: a line under the field tells you when the other model takes no reference images. The first model then draws every picture, as it does with **This connection** chosen or after you delete the other model.

These cases do not follow the setting:

- **Regenerate image** keeps the model that drew the picture, or uses the one you pick there.
- **Edit image** and **Inpaint image** use the model you select there.
- With **Send avatar references** off, the prompt is written with the first model's **Image prompting instructions**, even when a character sheet goes along and the other model draws.
- Some downloaded agents ask for their pictures directly, so the first model draws them all.
- The other model's own **Connection for pictures with references** is ignored.

<a id="queue-media-generation-requests"></a>
## Queue media generation requests

The **Queue media generation requests** toggle is in **Settings → Media → Generation defaults**. It is on by default.

When on, Marinara sends image jobs to each image connection one at a time, and video jobs to each video connection one at a time, in separate queues. An image and a video for the same connection can run together. The queues apply to every feature that requests images or videos: the Illustrator, trackers, commands, the Gallery, Game assets and downloaded agents such as Slurp. Two models with the same address and API key share a queue. Different connections still run at the same time. NovelAI also gets a short pause between jobs, and when it answers that it is busy, Marinara waits and tries twice more.

Keep it on for services that reject two requests at once. Turn it off only if your service handles many requests at once and you want speed.

## Related guides

- [ComfyUI Workflow Setup](comfyui.md)
- [Illustrator Agent](illustrator-agent.md)
- [Image Style Profiles](style-profiles.md)
- [Backgrounds Made by Illustrator](scene-backgrounds.md)
- [Selfies](../conversation/selfies.md)
- [Supported AI Providers](../connections/providers-reference.md)
