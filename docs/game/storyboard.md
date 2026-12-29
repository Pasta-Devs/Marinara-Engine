# Storyboard Agent Guide

The downloadable **Storyboard** agent turns completed story text into ordered keyframe images and, optionally, short image-to-video clips. It works in Game mode and Roleplay. Conversation chats do not use it.

The Storyboard package supplies the planning prompts, defaults and per-chat controls. Marinara generates the media, saves results to the Gallery and shows them in the chat or Game viewer. This guide covers Game mode first. The Roleplay workflow follows in [Roleplay storyboards](#roleplay-storyboards). For the rest of Roleplay, see [Roleplay Mode: Getting Started](../roleplay/getting-started.md).

- **Game mode** uses one completed GM narration turn. It has separate **Automatic storyboard illustrations** and **Automatic storyboard animations** switches, and **Gallery → Create storyboard** for the latest GM turn. The storyboard appears in a floating viewer or as the Game background, synced to the narration, and uses separate still and animation planners.
- **Roleplay** uses completed messages since the last successful episode. Its automatic choices are **Manual only**, **Still images** or **Animations**, and **Gallery → Create storyboard** works on the latest completed assistant response. The storyboard appears inline below the response that ends the episode. Roleplay uses an episode contract, visual style, optional animation addon and output contract.

Both modes save keyframe images to the Gallery's **Images** tab and clips to its **Videos** tab.

## Install the agent

1. Open **Library → Agents** and click **All**.
2. Find **Storyboard** and click **Get**.
3. Open a Game or Roleplay chat, then open **Chat settings → Agents**.
4. Turn on **Enable agents**, then turn on **Enable storyboards** in the Storyboard card.

Installing makes the agent available but does not turn it on in every chat. No Marinara restart is needed.

If it did not work, and Storyboard is missing from Chat settings, check that the package is installed, the chat is Game or Roleplay, and the package version works with your Marinara version.

## Game mode storyboards

Game mode storyboard uses exactly one completed GM narration turn as its story source. It removes hidden GM command tags, plans the frames in order and links each frame to a range of sections in the turn. The viewer changes frames as the reader moves through those sections.

### Make a Game storyboard

**Before you start:** the game needs an image connection (the Game's own, or one from the global Storyboard setup). See [Image generation Providers](../media/image-providers.md).

1. Install Storyboard and open a Game mode chat.
2. Open **Chat settings → Agents**, turn on **Enable agents**, then **Enable storyboards**.
3. Finish a GM narration turn.
4. Open **Chat settings → Gallery** and select **Create storyboard**.

Select **View storyboard** in the Gallery to reopen a dismissed viewer. Manual generation follows the current animation setting: when **Automatic storyboard animations** is on, a manual storyboard also requests clips.

If it did not work, see [Troubleshooting](#troubleshooting).

### Automatic Game storyboards

The Storyboard card has two switches:

- **Automatic storyboard illustrations** creates still keyframes after a completed GM turn.
- **Automatic storyboard animations** also creates a clip for every keyframe. Turning animations on turns illustrations on, and turning illustrations off turns animations off.

Automatic generation runs only while the agent is active for that game, and does not recreate a storyboard for a turn that already has one. Use the manual Gallery action when you want another for the latest turn.

If **Review prompts before sending** is on in **Settings → Media → Generation defaults**, a manual Game storyboard can show its compiled image prompts for review. Automatic storyboards skip the review so gameplay does not pause.

### Game settings

Open **Chat settings → Agents → Storyboards**.

| Setting | Agent default | What it controls |
| --- | --- | --- |
| **Enable storyboards** | Off per chat | Turns the installed agent on for this game. |
| **Automatic storyboard illustrations** | From Automatic generation | Still keyframes after each GM turn. |
| **Automatic storyboard animations** | From Automatic generation | MP4 clips for every keyframe. |
| **Keyframes per turn** | 3 (1 to 200) | Target number of frames. Short turns may produce fewer. |
| **Animation clip duration** | 5 seconds (1 to 15) | Requested length of each clip. A service may clamp it. |
| **Viewer display** | **Floating viewer** | **Floating viewer** (draggable) or **Game background**. |
| **Still planner** | Still keyframes | Plans completed still illustrations. |
| **Animation planner** | Comic page animation | Plans animation-ready first frames and motion directions. |
| **Use storyboard template** | On | Applies the selected final illustration formatter. |
| **Storyboard illustration prompt** | Game scene illustration | Formats the planned frame for the image service. |
| **Storyboard video prompt** | Cinematic scene video | Formats the first frame and motion plan for the video service. |

The package also supplies NovelAI, comic, manga, anime and LTX-oriented planners. Choosing an animation planner does not turn video on by itself. **Automatic storyboard animations** and a video connection are still required.

Each chat can override the agent defaults. Chat settings marks inherited values as **Using agent default** and offers a reset control once you override one.

### How a Game storyboard is built

Game mode keeps separate planners for stills and animations.

```text
completed GM narration
  -> still or animation planner
  -> Storyboard illustration prompt
  -> image connection
  -> optional storyboard video prompt
  -> video connection
```

The planner chooses and orders the story beats. The illustration prompt is a formatter for the service, not another planner. With animations on, the animation planner produces an exact first-frame description and a motion direction, and the video prompt turns the motion direction into the final request.

### Game viewer

- **Floating viewer** is a draggable, resizable panel above the game. It follows the reader's position in the narration and shows the matching frame. A video plays when ready and otherwise shows the frame image. Closing it hides it for the current turn. Use **Gallery → View storyboard** to reopen it.
- **Game background** puts the active frame behind the rest of the screen. It replaces the generated scene background while on, so **Generate background** is unavailable. Background clips play once and stay on their final frame.

The floating viewer has its own buttons for replay, play/pause and mute. For background clips, open the **Session** section of **Chat settings**. In the classic layout, open **Game controls** (the game controller button, near the top right of the chat). It opens as a window on a computer or a panel on a phone. If you moved it into Chat settings, open the **Game controls** section there.

### Storyboard optimized is not the agent switch

The setup page's **Storyboard optimized** presentation changes the GM narration prompt so turns contain stronger filmable visual anchors. It does not install or turn on Storyboard, turn on automatic media or choose image and video connections. You can use the agent with either **Standard** or **Storyboard optimized**. Install and turn on the agent separately.

### Game mode recipes

Each recipe pairs a storyboard chain with the other Game and service settings. Apply the named chain if your package offers it, or choose the listed options by hand.

#### Google comic storyboards

Chain: **Still planner** Still keyframes, **Animation planner** Comic page animation, **Storyboard illustration prompt** Game scene illustration, **Storyboard video prompt** Comic page video, **Use storyboard template** On.

Game checklist:

- **Illustrator**: On (setup page, **More options → Features**)
- Image connection: Google/Nano Banana, **Image style**: Default, and keep the setup-generated art style
- **Automatic storyboard illustrations**: On
- **Automatic storyboard animations**: Off
- **Keyframes per turn**: 3
- Video connection: None

This makes ordinary still storyboards. The saved Comic page animation chain applies only if you later pick a video connection and turn on **Automatic storyboard animations**.

#### NovelAI Direct Tags

Chain: **Still planner** NovelAI keyframes. For **Storyboard illustration prompt**, create a custom option whose prompt contains only the text below. Set **Use storyboard template** to On. Leave the animation planner and video prompt unchanged.

```text
${scenePrompt}
```

Game checklist:

- **Image style**: Danbooru. Its **Style text** is a sentence that describes the look; clear it if you want only tags in the prompt
- **Use campaign art style**: Off
- **Attach card appearance**: Off
- **Send avatar references**: Off
- **Use NovelAI character prompts**: Off
- **Queue image and video requests**: On
- Tune the positive, negative and illustration tags as needed

The pass-through template sends the planner's compact NovelAI tags without wrapping them in the normal prose formatter.

#### Local Krea 2 + LTX 2.3

Chain: **Still planner** Still keyframes as the still-only fallback, **Animation planner** LTX simple image-to-video, **Storyboard illustration prompt** Storyboard first frame, **Storyboard video prompt** Narration passthrough, **Use storyboard template** On.

On an 8 GB VRAM GPU, start with one keyframe at 480p. After it works, move toward three keyframes and higher sizes. For the ComfyUI connection, placeholders and full test, see [LTX 2.3 Storyboards in Game Mode](../media/ltx-2-3-storyboards.md).

## Roleplay storyboards

Roleplay storyboards group completed exchanges into a visual episode shown below the assistant response that finishes it.

### Make a Roleplay storyboard

1. Install Storyboard and turn it on for the Roleplay chat.
2. In **Chat settings → Agents → Storyboards**, pick a **Prompt connection** and **Image model**, or leave them on **Use global default** when the global setup is complete.
3. Choose an **Automatic mode**:
   - **Manual only**: no automatic episode. **Create storyboard** makes a still episode on demand.
   - **Still images**: automatically makes an illustrated episode.
   - **Animations**: automatically makes keyframe images and a clip for each frame. A video connection is required.
4. Set **Messages per episode** and **Keyframes per episode**.
5. Finish a new assistant response, or open **Chat settings → Gallery** and select **Create storyboard**.

Use the arrows on a multi-keyframe storyboard to move between frames. An animated frame shows its clip inline and falls back to its image while the clip is pending or unavailable.

### How the episode interval works

The interval is how many new user and assistant messages must accumulate between successful automatic storyboards. Both roles count, and the episode includes the new messages in order. The default is 1, so the next completed assistant response can make an episode at once. A larger value lets more dialogue and action build up. The source is limited to the latest 20 messages and 12,000 characters, so a long chat cannot create a very large planning request.

The counter advances only after a complete or partial storyboard is saved, so after a failed episode the same messages are used again next time. Opening an existing chat does not create storyboards for old responses. Automatic generation waits for a newly completed assistant response.

### Roleplay prompt library

Roleplay builds one planner request from four selected prompts:

| Setting | Default | Purpose |
| --- | --- | --- |
| **Episode contract** | Completed Roleplay episode | Picks source-supported beats and keeps them in message order. |
| **Visual style** | Normal / Anime | The look of every keyframe. Others: NovelAI, Comic, Colored manga, B&W manga. |
| **Animation addon** | Simple storyboard motion | Used only for clips. Adds one achievable action, camera behavior, source dialogue and sound, ambience and an ending hold. |
| **Output contract** | Roleplay keyframe JSON | The structured keyframe fields the planner returns. |

The **Storyboard illustration prompt** then formats each first frame for the image service, and with clips on, the **Storyboard video prompt** formats the motion plan. Open the collapsed **Prompt library** in Stage 1 to edit these. Use **Add option** for a custom prompt, then rename it, add a short description and edit the body. You can restore built-in options to their defaults. Editing a Roleplay visual style does not change Game mode's planners.

### Storyboard and Illustrator together

Storyboard is separate from Illustrator, and manual Illustrator actions stay available. When Roleplay Storyboard is on **Still images** or **Animations**, Marinara skips the ordinary automatic Illustrator image for that response so you do not get two sets of images for the same response. **Manual only** leaves the Illustrator path unchanged.

## Storyboard agent settings

Open **Library → Agents**, click **Storyboard** and open its setup. These values are the defaults for chats without their own overrides.

| Setting | Default | Purpose |
| --- | --- | --- |
| Agent connection | Your selected agent connection | Plans the storyboard with a model. |
| **Image model** | **Use the chat image connection** | Makes every keyframe. An image connection is needed somewhere in the fallback chain. |
| **Video connection** | **Use the chat video connection** | Makes clips when animations are on. |
| **Automatic generation** | Still images | The starting automatic behavior for newly activated chats. |
| **Keyframes per turn** | 3 (1 to 200) | Target number of ordered frames. |
| **Clip seconds** | 5 (1 to 15) | Requested length of each clip. |
| **Viewer display** | Floating viewer | The Game viewer default. Roleplay always shows storyboards inline. |
| **Default Roleplay episode interval** | 1 (1 to 100) | New Roleplay material needed between automatic episodes. |
| **Attach card appearance** | On | Adds matched character appearance to image prompts. A card or persona with **Image tags** in use supplies those instead of its **Appearance** prose. |
| **Send avatar references** | On | Sends matched character and persona avatars when the image service accepts references. |
| **Use the final image template** | On | Formats a planned frame before it goes to the image service. In a Game chat, this is **Use storyboard template**. |
| **Use NovelAI character prompts** | On | Native per-character prompting on supported official NovelAI V4, V4.5 and V5 models only. Other services use the shared prompt path. |

For Game mode, the library has two planner settings, and Marinara picks one based on whether the game makes stills or clips: **Still planner** (default Still keyframes) and **Animation planner** (default Comic page animation). Planner text is editable in the global agent setup, and each Game chat chooses among the options in its own settings.

After planning, shared formatters create the final requests: **Default image prompt** (Game scene illustration) and **Default video prompt** (Cinematic scene video). Each numbered stage has its own collapsed **Prompt library**: Stage 2 for image formatters, Stage 3 for image-aware motion planners and Stage 4 for video passthrough formatters. Image choices also include **Storyboard illustration** and **Storyboard first frame**. Video choices include **Anime Game video**, **Comic page video** and **Narration passthrough**. Game and Roleplay chats can pick different formatters.

Stage 3's **Image-aware shot planning** also follows the video connection's **Video prompting instructions**. Use that field in the connection editor to say what your video model expects, such as camera wording, prompt length or sound cues.

Connections are picked slightly differently by mode. Roleplay has per-chat prompt, image and video selectors, and **Use global default** inherits the Storyboard setup. Game mode uses its own planning, image and video connections when set, then falls back to the agent defaults. Stills need an image connection. Animations need a successful keyframe image and a video connection.

## Image prompting and character consistency

The planner decides which moments to show and writes each frame's visual content. The final image template adds the service-facing structure, matched character appearance, reference handling, location context, campaign art direction and image instructions.

When a planner already returns the exact syntax the image service should receive, use a pass-through template such as `${scenePrompt}`. Turn off **Use the final image template** only if you want to skip the formatter. Required image instructions still apply.

To keep characters looking consistent:

- Keep character-card Appearance fields specific and current.
- Keep **Attach card appearance** on unless the planner already repeats the needed details.
- Keep **Send avatar references** on when the service accepts references and the avatars match the look you want.
- Prefer a small, clearly visible cast per frame. Storyboard includes only matched visible characters and personas, not everyone in the chat.

## Cost and performance

Every keyframe is a separate image job. Animated storyboards add one video job per successful keyframe, so a three-frame animated storyboard can make three image requests and three video requests. When you test a new service or local setup, start with still images and one keyframe. Raise the frame count, clip length and automatic interval only after the basic path works.

## Troubleshooting

### Create storyboard is available but generation fails

- Turn on **Enable agents** and **Enable storyboards** for the chat.
- Pick a valid image-generation connection in the Roleplay Storyboard card, Game settings or global Storyboard setup.
- Wait for the assistant or GM response to finish, then try again.

### Roleplay did not create an automatic episode

- Choose **Still images** or **Animations**, not **Manual only**.
- Wait for a newly completed assistant response. Opening a chat does not create storyboards for old messages.
- Check **Messages per episode**. Enough new user and assistant messages must accumulate.
- A failed run does not advance the counter, so check the server log for the original service or parsing error.

### Images appear but videos do not

- In Roleplay, choose **Animations**. In Game mode, turn on **Automatic storyboard animations**.
- Pick a video generation connection that supports image-to-video input.
- Check the Gallery's **Videos** tab. A clip may finish after its keyframe image.
- If planning fell back after a model failure, Marinara can keep fallback images and skip videos for that run.

### A storyboard is partial or stuck

A service job may have failed, timed out or hit a rate or content limit. If the service is healthy but slow, raise `IMAGE_GEN_TIMEOUT_MS` or `VIDEO_GEN_TIMEOUT_MS` in `.env`, then restart Marinara, because these are read at startup. See [Configuration](../CONFIGURATION.md).

Turn on Debug mode and search the server log for `storyboard` to see the planner, compiled image prompt, reference selection and video prompt. Debug logs can contain private chat text, so sanitize them before sharing.

<a id="games-from-the-older-storyboard-system"></a>

### An older game ignores the agent defaults

Existing Game chats may hold settings from the older built-in Storyboard UI. Marinara keeps them as per-chat overrides when the package is installed, so an older game can behave differently from the current agent defaults. Open **Chat settings → Agents → Storyboards** and use each reset control to make a field follow the agent default again. These settings only carry over your old choices. Generation still needs the package installed and on for the game.

## Related guides

- [Agents Overview](../agents/agents-overview.md)
- [Downloadable Agents Reference](../agents/built-in-agents.md)
- [Game Mode: Getting Started](getting-started.md)
- [Roleplay Mode: Getting Started](../roleplay/getting-started.md)
- [Image generation Providers](../media/image-providers.md)
- [Scene Video Generation](../media/scene-video.md)
- [LTX 2.3 Storyboards in Game Mode](../media/ltx-2-3-storyboards.md)
