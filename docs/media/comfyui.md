# ComfyUI Workflow Setup

Marinara Engine can send image and video requests to a local ComfyUI server, and image requests to a RunPod Serverless endpoint that runs ComfyUI. A local image model can use Marinara's built-in basic workflow. Video and advanced image setups use your own API-format workflow, which is a workflow exported from ComfyUI as JSON.

The JSON you paste into Marinara is a snapshot. The saved JSON does not stay in sync with the workflow that is open in ComfyUI. When you change the workflow in ComfyUI, test it, export it again and replace the JSON saved in Marinara.

## Before you begin

Install ComfyUI, add the checkpoints and custom nodes your workflow needs, and start its server. The usual local address is `http://127.0.0.1:8188`.

If ComfyUI runs on a different computer on your home network, its server must listen on an address that Marinara can reach. Check the other computer's firewall if the connection fails.

A local language model and an image model may not fit in GPU memory at the same time, especially on an 8 GB card. Marinara's image queue stops image jobs from running together, but it cannot make two loaded models fit into the same VRAM. If you run out of memory, use a cloud language model, run ComfyUI on another device, or unload one model before using the other.

## Create the Marinara connection

1. Click **Connections**, then **Add**. In the **Add account** window, choose **ComfyUI** for a local server or **RunPod Serverless (ComfyUI)** for a RunPod endpoint.
2. For local ComfyUI, enter its address (`http://127.0.0.1:8188`). No API key is needed, unless a proxy in front of ComfyUI asks for one (see [Use an authenticated proxy](#use-an-authenticated-proxy)). With an empty **ComfyUI workflow (optional)** field, Marinara uses a built-in basic text-to-image workflow.
3. For RunPod, enter your API key and **RunPod endpoint ID**. A custom workflow is required.
4. Set **Local image defaults** on the image model. These values replace the matching placeholders in your workflow.
5. Paste the workflow, save, and click **Test image**.

If it did not work, see [Troubleshooting](#troubleshooting).

## Use an authenticated proxy

ComfyUI itself has no login. When a proxy in front of it asks for a token or extra headers, Marinara sends them with every ComfyUI request: queue, history, image download, reference upload and model listing. The token is saved on the account, and the headers are saved on the image or video model.

1. If the proxy checks a token, open **Connections**, edit the ComfyUI account and enter the token under **API key**. Marinara sends it as an `Authorization: Bearer` header. A value that already carries a scheme, such as `Basic ...`, is sent as-is.
2. Save the account.
3. If the proxy needs extra non-secret headers, open the image or video model and expand **Local image defaults** or **Video defaults**. Enter a JSON object under **Custom request headers**.
4. Save the model and choose **Test image** or **Test video**. A 401 or 403 means the proxy rejected the credentials.

> **Warning:** Never paste secrets into **Custom request headers**. Use **API key** for secrets. Account exports leave the key out.

## Build and export a workflow

1. Create a separate workflow in ComfyUI for Marinara.
2. Configure and connect your checkpoint, LoRAs, VAE, prompt encoders, latent-image or image-input nodes, sampler, and output nodes as usual.
3. Queue the workflow in ComfyUI and confirm that it produces the expected image.
4. Include an output node. **SaveImage** is the safest choice because Marinara reads completed images or animations from ComfyUI's workflow history.
5. Save the editable workflow under a recognizable name, such as `Marinara_Workflow`.
6. Export the workflow in API format. Depending on the ComfyUI frontend version, this action may be named **Save (API Format)**, **Export (API)**, or **Export to API**. If it is hidden, enable ComfyUI's developer or dev-mode options.
7. Open the exported `.json` file in a text editor.

An API-format workflow is different from the normal visual-editor workflow. Its top-level keys are node IDs, and each node normally contains `class_type` and `inputs`. Export the API version; do not paste the regular workflow file containing the editor's visual layout.

## ComfyUI video workflows

Add a **ComfyUI** account and open its video model. Paste an API-format workflow into the **ComfyUI workflow (required)** field. WAN 2.2 and other local video graphs are supported as long as the same workflow runs in ComfyUI and saves an MP4 through an output such as the core **SaveVideo** node.

Video workflows can use these placeholders, kept inside quotes:

| Placeholder              | Value supplied by Marinara                                          |
| ------------------------ | ------------------------------------------------------------------- |
| `%prompt%`               | The compiled scene or animation prompt.                             |
| `%width%`, `%height%`    | `832×480` for 480p or `1280×720` for 720p, swapped for 9:16.        |
| `%seed%`                 | A new random 32-bit seed.                                           |
| `%length%`               | Clip length as a frame count at the connection's **Frames per second (FPS)** (16 by default). |
| `%fps%`                  | The connection's frames per second, 1 to 120.                       |
| `%length_s%`, `%duration_seconds%` | Clip length in seconds.                                   |
| `%model%`                | The connection's Model value, when one is set.                      |
| `%reference_image_name%` | The uploaded first-frame filename for a ComfyUI **LoadImage** node. |
| `%reference_image%`      | The first frame as base64 data, for workflows that take it that way (SwarmUI needs this one). |
| `%last_frame_image_name%` | The uploaded filename of the picture the clip ends on.             |
| `%last_frame_image%`     | The same picture as base64 data (SwarmUI needs this one).           |
| `%character_image_name_01%` to `%character_image_name_04%` | The uploaded filenames of pictures of people in the clip. |
| `%character_image_01%` to `%character_image_04%` | The same pictures as base64 data (SwarmUI needs these). |

Use the last-frame and character placeholders in a workflow that ends a clip on a picture or takes pictures of people beside the first frame. Today only agents from **Agents → Agent organizer** can send these pictures. A placeholder without a picture of its own still gets one, so the same workflow works for every image-to-video action:

- A last-frame placeholder gets the first frame.
- A character placeholder gets the last character picture that was sent, or the first frame if there is none.

LTX 2.3 storyboard workflows can also use `%global_prompt%`, `%local_prompts%` and `%segment_lengths%`. See [LTX 2.3 Storyboards](ltx-2-3-storyboards.md#placeholders).

Marinara queues the workflow, waits until it is done, and downloads the MP4 named in a `gifs` or `images` output. Image-to-video actions provide `%reference_image_name%`; text-only connection tests do not, so keep that input optional when the same workflow must support both.

Local WAN renders can exceed 30 minutes on mid-range GPUs. ComfyUI video jobs use `VIDEO_GEN_TIMEOUT_MS`, not the image-only `COMFYUI_GEN_TIMEOUT`. If a valid workflow is cut off early, raise **Video generation** in **Settings → Advanced → Request timeouts** and restart Marinara.

## Add Marinara placeholders

Replace the values that Marinara should control with the placeholders below.

For a **local ComfyUI** connection, keep every placeholder inside JSON quotes. Marinara parses the workflow first, then converts an exact numeric placeholder such as `"%width%"` to a real number. It therefore remains valid for nodes that require numeric input.

For a **RunPod Serverless (ComfyUI)** connection, keep text placeholders such as `"%prompt%"`, `"%model%"`, and `"%sampler%"` quoted, but leave numeric placeholders such as `%width%`, `%height%`, `%seed%`, `%steps%`, `%cfg%`, `%denoise%`, and `%clip_skip%` unquoted. RunPod substitution happens before Marinara parses the workflow, so the inserted number makes the submitted JSON valid. The connection editor may temporarily mark this template as invalid JSON because the unquoted token is not replaced until generation time; this warning does not prevent it from being saved.

The relevant parts of a basic **local** API workflow may look like this:

```json
{
  "3": {
    "class_type": "KSampler",
    "inputs": {
      "seed": "%seed%",
      "steps": "%steps%",
      "cfg": "%cfg%",
      "sampler_name": "%sampler%",
      "scheduler": "%scheduler%",
      "denoise": "%denoise%"
    }
  },
  "5": {
    "class_type": "EmptyLatentImage",
    "inputs": {
      "width": "%width%",
      "height": "%height%",
      "batch_size": 1
    }
  },
  "6": {
    "class_type": "CLIPTextEncode",
    "inputs": {
      "text": "portrait, %prompt%, masterpiece"
    }
  },
  "7": {
    "class_type": "CLIPTextEncode",
    "inputs": {
      "text": "watermark, %negative_prompt%"
    }
  }
}
```

This is only a fragment: keep the node links and other inputs from your exported workflow. You may embed prompt placeholders inside a longer string to prepend or append fixed tags. A numeric placeholder should normally be the entire value. In a RunPod copy of the workflow, remove the quotes around those numeric tokens. You can also leave any setting hard-coded when you do not want Marinara's connection defaults to change it.

| Placeholder           | Value supplied by Marinara                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------- |
| `%prompt%`            | Positive image prompt. The connection editor warns if this is missing.                      |
| `%negative_prompt%`   | Negative image prompt.                                                                      |
| `%width%`, `%height%` | Requested image dimensions.                                                                 |
| `%seed%`              | Seed from the connection; `-1` produces a new random seed.                                  |
| `%model%`             | Model saved on the connection. Use the exact checkpoint value expected by your loader node. |
| `%steps%`             | Sampling steps.                                                                             |
| `%cfg%`               | CFG scale. `%cfg_scale%` and `%scale%` are also accepted.                                   |
| `%sampler%`           | Sampler name.                                                                               |
| `%scheduler%`         | Scheduler name.                                                                             |
| `%denoise%`           | Denoising strength. `%denoising_strength%` is also accepted.                                |
| `%clip_skip%`         | Clip Skip value for a compatible node.                                                      |

After editing, save the JSON, copy the whole file, paste it into **ComfyUI workflow (optional)** on the image model, save, and click **Test image**.

## Use reference images

Marinara can provide up to four reference images when the feature starting the generation has images to send. A custom workflow must contain compatible input nodes and placeholders; adding a placeholder does not create or connect those nodes automatically.

### Local ComfyUI: upload filenames for LoadImage

For a standard ComfyUI **LoadImage** node, use a filename placeholder:

```json
{
  "12": {
    "class_type": "LoadImage",
    "inputs": {
      "image": "%reference_image_name%",
      "upload": "image"
    }
  }
}
```

Marinara uploads the reference to ComfyUI's input directory and replaces the placeholder with the filename returned by ComfyUI. `%reference_image_name%` means the first image. Workflows with several reference inputs can use `%reference_image_name_01%` through `%reference_image_name_04%`.

If the workflow always requires an image input, turn on **Upload a tiny placeholder when no reference image is provided** in **Local image defaults**. Marinara then sends a tiny image when the request has no real reference.

You can also keep two workflows, one for text alone and one with reference images. Save each as its own image model, then choose the reference workflow's model under **Connection for pictures with references** on the other one. See [Use another model for pictures with references](image-providers.md#use-another-model-for-pictures-with-references).

### Raw base64 image data

Use `%reference_image%` for the first raw base64 image, or `%reference_image_01%` through `%reference_image_04%` for numbered inputs. These values contain base64 data without a `data:image/...` prefix and only work with custom nodes that accept that format directly.

RunPod workflows support both kinds of placeholder. For a filename placeholder, Marinara sends the image along with the job. SwarmUI workflows support only the raw base64 placeholders.

## Keep character-specific workflows

You can create a separate exported workflow and Marinara image connection for each character that needs a particular checkpoint, LoRA stack, ControlNet setup, or reference-image layout. Select the matching image model wherever that character or image feature lets you choose one.

This can give more consistent results than one generic workflow, but each image model stores its own copy of the JSON. After changing a character's workflow in ComfyUI, repeat the export, edit, copy, and paste steps for that connection.

## Troubleshooting

| Problem                                          | What to check                                                                                                                                                                                                                 |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Marinara reports invalid workflow JSON           | For local ComfyUI, check quotes, commas, and brackets after adding placeholders. For RunPod, only numeric placeholders should be unquoted; all text placeholders and the rest of the template still need correct JSON syntax. |
| The literal prompt or placeholder reaches a node | Confirm that the token is spelled exactly as listed and that the pasted workflow is the newly exported API version.                                                                                                           |
| The image ignores the requested dimensions       | Put `%width%` and `%height%` in the latent-image or equivalent size node that actually feeds the sampler.                                                                                                                     |
| ComfyUI cannot find the model                    | Use the exact checkpoint name expected by the loader, or keep the checkpoint hard-coded in the workflow instead of using `%model%`.                                                                                           |
| ComfyUI reports a missing node or input          | Install the same custom-node packages used when the workflow was built and confirm their input names have not changed.                                                                                                        |
| The job completes but Marinara receives no image | Add a connected **SaveImage** output and test the workflow directly in ComfyUI again.                                                                                                                                         |
| A reference-image node fails                     | For a normal local **LoadImage** node, use a `%reference_image_name...%` placeholder. Use raw base64 only with a node designed for it, and confirm that the Marinara feature actually supplied a reference.                   |
| A remote/LAN ComfyUI URL is not reachable        | Make ComfyUI listen on the network interface and check the host firewall. Do not expose an unauthenticated ComfyUI server to the public internet.                                                                             |
| ComfyUI answers 401 or 403                       | The proxy in front of ComfyUI rejected the request. Enter its credential in **API key** and any extra headers under **Custom request headers**, then run **Test image** again. See [Use an authenticated proxy](#use-an-authenticated-proxy). |
| Error: `Outbound response exceeded N bytes`      | The response exceeded the in-memory limit (30 MiB by default). Embedded workflow or reference-image metadata can cause this. Turn off metadata in ComfyUI, or raise `IMAGE_GEN_MAX_RESPONSE_BYTES` in Marinara's `.env` and restart Marinara.                 |
| A long image generation times out                | Raise **ComfyUI workflows** in **Settings → Advanced → Request timeouts** and restart Marinara. The value is measured in seconds and defaults to 2400.                                                                        |
| A long video generation times out                | Raise **Video generation** in **Settings → Advanced → Request timeouts** and restart Marinara. The value is measured in seconds and defaults to 1800 (30 minutes).                                                            |
| Generation runs out of GPU memory                | Reduce image dimensions or model size, unload the local language model, use a remote language model, or move ComfyUI to another device.                                                                                       |

## Related guides

- [Image Generation Providers and Setup](image-providers.md) covers all supported image services and shared image settings.
- [Scene Video Generation](scene-video.md) covers video connections and every scene-video surface.
- [LTX 2.3 Storyboards in Game Mode](ltx-2-3-storyboards.md) covers an LTX Director API workflow, placeholders, and the recommended Game settings.
- [Image Style Profiles](style-profiles.md) explains Marinara's reusable prompt styles.
- [Illustrator Agent](illustrator-agent.md) covers automatic scene illustration.
- [Server Configuration Reference](../CONFIGURATION.md) documents the timeouts and the size limit for ComfyUI images.
- [ComfyUI workflow concepts](https://docs.comfy.org/development/core-concepts/workflow) explains workflows in the official ComfyUI documentation.
