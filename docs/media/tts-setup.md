# Text to Speech (TTS) Setup

Text to speech (TTS) reads chat messages and game narration out loud. This guide shows how to turn it on, pick a voice service and voices, set up auto-play, and use the per-message controls.

## Quick start

1. Click **Connections** in the top bar, then click **Add**.
2. Click **Voice** in the type chips, pick a service, and paste your key into **API key**. Click **Connect**.
3. Under **Found in … — use it for:**, tick **Voice**, then click **Done**. Picking a Voice model turns text to speech on.
4. Click the sliders icon beside **Voice** on the **Jobs** tab, then click **Preview** to hear a sample. In a chat, click **More actions** under a message, then **Speak**.

## Turn on text to speech

Picking a model for the **Voice** job turns text to speech on. Turning it on does not make Marinara read anything aloud by itself. It adds **Speak** to each message's **More actions** and shows the **Auto-play** options. You still choose what is read and when.

1. Click **Connections** in the top bar, then open the **Jobs** tab. Find **Voice**.
2. Click the row and pick a voice model or a voice service. The row shows your pick.
3. Click the sliders icon of the row to open the voice settings. If you have no voice account yet, click **Add** in the row, or add one as in the quick start.
4. To turn text to speech off, click the row and choose **Turn voice off**. The row shows **Off**, and nothing is read aloud.

A voice service is the service that makes the audio. Marinara supports these:

- **OpenAI-compatible**: any server that copies OpenAI's TTS format, or OpenAI itself until January 6, 2027.
- **OpenRouter**, **Mistral** and **NanoGPT**: an account you already use for chat can speak too. The voices depend on the service and the model.
- **ElevenLabs**: the ElevenLabs voice service.
- **PocketTTS**: a free voice server you run on your own computer.
- **xAI Voice**: xAI's voice service.
- **Built-in model (TTS)**: a free voice model that Marinara downloads and runs itself, on a computer that can run it.

Marinara saves voices, speed and other speech settings separately for each account, and for **Local PocketTTS** and **Built-in model (TTS)**, which need no account. Switching back restores the earlier setup. A service you have not set up starts with defaults.

Requests go through Marinara's own server. Your API key is stored encrypted on the server. After you save it, the field shows only its last four characters and the full key never returns to your browser.

### Use a Voice model from an account

If you already added an account with voice models (see [Supported AI Providers](../connections/providers-reference.md#audio)), you do not need to enter its details again. Its voice models appear in the **Voice** picker.

1. Click **Voice** on the **Jobs** tab and pick the model.
2. Click the sliders icon of the row. Choose your voices and the other settings.

Marinara then uses that account's address, key, model and **Request timeout (seconds)**, so the voice settings do not show those fields. The key stays in the account and is never copied into the voice settings or sent to your browser. Changes to the account, such as a new key, apply at once.

Voices, speed and other speech settings are saved per account. Two accounts of the same type never share them.

If the chosen account is deleted or unusable, the row shows **The voice account is missing** and nothing is spoken until you pick another voice model. Marinara never switches on its own.

## Set the address, key and model

The **Add account** window asks for the key or address only. To change them later, click **⋯** on the account in **Connections**, then **Edit account**.

1. Check **Address**. For services with a fixed address, it is under **More options**. Each service fills in a default (table below). Change it only for a proxy or a server you run. For **OpenAI-compatible**, the address can be the server's `/v1` address or its full speech URL ending in `/audio/speech`.
2. Check **API key**. A saved key shows its last four characters. To change it, click **Replace** and paste the new key.
3. Pick the model, or type another model ID your service supports.

| Voice service     | Default address             | Default model            | Default voice           |
| ----------------- | --------------------------- | ------------------------ | ----------------------- |
| OpenAI-compatible | `https://api.openai.com/v1` | `tts-1`                  | `alloy`                 |
| ElevenLabs        | `https://api.elevenlabs.io` | `eleven_multilingual_v2` | none, you must pick one |
| PocketTTS         | `http://localhost:8000`     | `pocket-tts`             | `alba`                  |
| xAI Voice         | `https://api.x.ai/v1`       | `grok-tts`               | `eve`                   |

> **Note:** OpenAI switches `tts-1`, `tts-1-hd` and `gpt-4o-mini-tts` off on January 6, 2027, and offers no other model for this format. If you speak through OpenAI itself, choose another voice service before then. Your own server is not affected and can keep the name `tts-1`. See [OpenAI's end dates](https://developers.openai.com/api/docs/deprecations).

For **ElevenLabs**, the model list loads the speech models your account can use. Pick a normal speech model. Model IDs that contain `ttv` are voice-design models that cannot read text. If you pick one, playback fails with an error telling you to use a speech model.

### PocketTTS

PocketTTS is not built into Marinara. Install [the official PocketTTS server](https://github.com/kyutai-labs/pocket-tts) separately and start it with `uvx pocket-tts serve`. Marinara does not download or manage it. The official server uses `http://localhost:8000`. Leave **Address** on that unless you changed the host or port. Marinara detects the official multipart `/tts` API. Custom URLs for the [OpenAI-compatible PocketTTS wrapper](https://github.com/teddybear082/pocket-tts-openai_streaming_server) still work.

### Your own speech server

Use **Own speech server** for a speech server you run that accepts OpenAI's speech format, such as Kokoro or AllTalk. Marinara does not install or start it.

1. Click **Connections** in the top bar, then click **Add**.
2. Click **Voice** in the type chips, then click **Own speech server**. It has the tag **Self-hosted**.
3. Type the address in **Server address**. It can be the server's `/v1` address, such as `http://localhost:8880/v1`, or its full speech URL ending in `/audio/speech`.
4. If the server needs a key, paste it into **API key (optional)**. Click **Connect**.
5. Under **Found in … — use it for:**, tick **Voice**, then click **Done**.

An address that ends in `/audio/speech` is used for speech as you typed it. Any other address gets `/audio/speech` added to its path. A query string, such as `?api-version=2`, stays on every request. The voice list and the model list come from the same server.

If it did not work: an error that says "TTS provider unreachable" means Marinara could not reach the server. Check that the server is running and that **Server address** has the right host and port.

### Request timeout

Marinara waits up to 60 seconds for each spoken line. A voice server on your own computer, especially a laptop, can need longer for a long line. Raise **Request timeout (seconds)** under **More** in **Voice settings** (the sliders icon beside **Voice** on the **Jobs** tab). The range is 10 to 3,600 seconds.

An audio account has its own **Request timeout (seconds)**, below **Default voice** in its model's **Edit model** window and in **Voice settings**. Chats that speak through an audio account, including one picked for the **Voice** job, use that limit. The limit in **Voice settings** covers speech from those settings, including **Preview**. If a line takes too long, the error says how many seconds Marinara waited and which setting to raise.

## Choose voices

Every speaker uses **Shared voice** until you give a character or persona its own voice. The **Who speaks** section of **Voice settings** holds both options.

### One voice for all

Pick the voice in **Shared voice**. To load your service's real voice list, click **Refresh voices from provider** (the circular-arrow icon). Before you connect, a short built-in list shows so the field is not empty. ElevenLabs has no built-in list.

With an OpenAI-compatible server you can also use a voice that is not in the list, such as a Kokoro mix. Open the voice list, type the voice, for example `af_bella(0.5)+af_sarah(0.5)`, and click **Use “…”**.

If ElevenLabs, NanoGPT, OpenRouter or Mistral returns an error, Marinara shows it.

Some OpenRouter models, such as Fish S3 Pro, list no voices. Marinara then sends none, and the model speaks in its own voice.

The official PocketTTS server has no voice-list endpoint, so Marinara shows its built-in voices and keeps a text field beside the list for another built-in name or supported voice URL. Compatible wrapper servers can return their own list and accept custom IDs or paths.

For **ElevenLabs** you must pick a voice. Marinara loads the whole account library: personal, workspace, saved and default voices. The picker has a search box and a count of loaded voices. It starts on "Select an ElevenLabs voice", and playback is blocked until you choose a real one.

If no ElevenLabs voices load, every voice picker shows a field for a voice ID instead. This happens when the API key is missing, the request fails or the account has no voices. A voice ID is the code ElevenLabs gives each voice. To find one, open **My Voices** on the ElevenLabs website, click the three dots of a voice, then **Copy voice ID**.

> **Note:** ElevenLabs' Default voices stop working on December 31, 2026. If you saved one, choose another voice before then. Marinara does not change saved voices. ElevenLabs lists the Default voices and suggested replacements in [What are Default voices?](https://elevenlabs.io/docs/help-center/product/voices/my-voices/what-are-default-voices)

### Selected per character or persona

1. In **Character and persona voices**, click **Add voice**.
2. Pick a character or persona in the left list and a voice in the right list.
3. Repeat for each one.

You can also set a character's voice in the **Voice** section of the **Character editor**. This setting changes the same entry as **Voice settings**. While the characters share one voice, the section says **All characters share one voice right now.** Click **Use a voice per character** to switch, then pick a voice. Click **Open Text to speech settings** to reach **Voice settings**. **Refresh** in **Character and persona voices** reloads the voice list. Create your characters first. With none, the button reads **Create character**.

A character without a personal voice uses the voice of a card with a matching name, such as the original of an AU copy. Otherwise it uses the shared voice. See [Creating and Editing Characters](../characters/creating-and-editing-characters.md).

A line that starts with the name of a character in the chat or your persona and a colon, such as `Lilya: I was hoping you'd stop by!`, is read in that character's voice, and the name and colon are not read. A character's **Convo display name** works the same way, and so do the other names saved on the card. If a name fits more than one character in the chat, Marinara does not guess: the line keeps the voice of the character who wrote the message, and the name is read too.

### Narrator voice

Narration is text no single character speaks, such as scene description or a game master's lines.

1. In **Narrator voice**, turn on **Use separate narrator voice**.
2. Leave **Narrator source** on **Same as character voices**, or pick another voice model for narration.
3. Pick a voice.

Marinara uses the narrator voice when a line's speaker is Narrator, GM, Game Master or System, in Roleplay and Conversation messages, for the narration that **Roleplay speaker extractor** separates from dialogue, and for Game mode narration with no named speaker. With ElevenLabs, pick a narrator voice here. If you leave it empty, narration can use another voice only when a global voice is set.

**Narrator source** lists the voice models of your audio accounts and the voice services that the **Voice** picker marks **This device**, such as **Local PocketTTS** and, once a built-in voice model is downloaded, **Built-in model (TTS)**. Narration then speaks through that source and the voice you pick below it, while characters and personas keep the main voice model. For example, the built-in model can read narration for free while ElevenLabs reads the dialogue. If you leave the voice empty, narration uses that source's default voice. ElevenLabs has none of its own, so for ElevenLabs pick a voice here or set **Default voice** on its model. Without one, narration goes back to the character voices' model.

If that account is deleted or that source is no longer offered, for example after the built-in model is removed, narration goes back to the character voices' model and narrator voice. **Voice settings** says so under **Narrator source** until you choose another source.

### Random NPC voices

This setting gives minor game characters that Game mode tracks a voice from the ones you tick. It has no effect in Conversation. In Roleplay, it works only with **Roleplay speaker extractor** on, for speakers without a voice.

1. In **Random NPC voices**, turn on **Choose voices for random NPCs**. Marinara ticks the voices it knows to be male or female.
2. In **Voices for male NPCs** and **Voices for female NPCs**, tick each of your voices that NPCs may use. If no ElevenLabs voices load, enter a voice ID there and click **Add voice ID**.

Each list starts with the voices known to be of that gender. Voices whose gender is not known come after them and start unticked. Your own cloned and designed voices are often among these. You can tick such a voice in both lists. If no voice is known to be of a list's gender, that list shows every voice, and all of them start ticked.

A tracked NPC without a personal voice gets a stable pick from the matching list and keeps it for the session. An NPC with an assigned voice keeps that voice. NPCs with unclear gender pick from both lists.

To pick the voice of one NPC in Game mode yourself, use that NPC's row in the Adventure journal. See [NPC voices](../game/party-and-npcs.md#npc-voices).

### Voices for Roleplay NPCs

An NPC is a character without a card. You can give an NPC in a Roleplay chat its own voice. Marinara saves the choice in that chat only.

1. In the tracker, find the NPC under **Present characters**.
2. Click the speaker icon in the NPC's name row and pick a voice. To go back, click **Use automatic voice**.

The same choice is in [Voice script & takes](#edit-a-script-and-record-takes), on each line the NPC speaks. The speaker icon shows only while text to speech is on. If two NPCs share a name and Marinara cannot tell them apart, no voice can be picked.

## Audio format and speed

**Audio format** is **MP3** (default), **WAV** or **PCM (converted to WAV for playback)**. Use WAV or PCM for local servers that cannot make MP3. The control is hidden for ElevenLabs, which always uses MP3. The control appears for xAI Voice but has no effect, because xAI always returns MP3. If an OpenRouter or Mistral model cannot make the format you chose, Marinara asks for one it can make.

The **Speed** slider range depends on the voice service:

| Voice service     | Range                                                                          |
| ----------------- | ------------------------------------------------------------------------------ |
| OpenAI-compatible | 0.25 to 4.0 times                                                              |
| PocketTTS         | 0.25 to 4.0 on compatible wrappers. The official server controls speed itself. |
| ElevenLabs        | 0.7 to 1.2 times. Eleven v3 and v4 models have no speed, so the slider is off. |
| xAI Voice         | 0.7 to 1.5 times                                                               |
| OpenRouter        | Depends on the model. For a model without a speed, the slider has no effect.   |
| Mistral           | Mistral has no speed, so the slider has no effect.                             |

A saved speed outside the range is clamped to the nearest allowed value. For ElevenLabs there are two more controls: **Language** (force a language, or leave it on **Auto detect**) and **Stability** (more expressive to more consistent).

## Auto-play

Each **Auto-play** toggle reads one kind of new message as soon as it finishes generating. They need a model on the **Voice** job. All start off, except **My messages**.

- **Roleplay messages**: new Roleplay replies.
- **Conversation messages**: new Conversation replies.
- **Game narration**: new Game mode narration and combat lines.
- **My messages**: also reads your own messages when your persona has a voice. Turn it off to hear only the replies. **Speak** on your own message works either way.
- **Progressive playback**: starts the first line of a multi-line reply at once instead of waiting for the whole reply.
- **Only read dialogues**: reads only quoted or tagged spoken lines and skips plain narration.

Auto-play fires once, on the newest reply, when it finishes. It does not re-read old messages when you reopen or scroll a chat.

In Roleplay, voice preparation starts as soon as the main reply is saved. If an enabled agent rewrites the reply, such as Prose Guardian, Marinara waits for the final text.

### Settings for a speech server on your own computer

A local server can need a while for each line. With **Progressive playback** on and an OpenAI-compatible server on your own computer or network, three more settings appear:

| Setting | What it does | Range | Default |
| --- | --- | --- | --- |
| **Generate ahead (clips)** | Prepares this many of the next clips while one plays. More clips leave fewer gaps, but are wasted if you stop. | 1 to 12 | 6 |
| **Narration length (characters)** | Splits long narration at paragraphs and sentences. Shorter clips start sooner, but can change how the voice sounds. | 150 to 900 | 320 |
| **Minimum speaker pause (ms)** | Leaves a short pause when the speaker changes. A longer dialogue pause still applies. | 0 to 500 | 180 |

In Roleplay, Marinara also prepares the reply while it still reads your own message.

### Roleplay sound cues

When Auto-play or **Speak** reads a Roleplay reply, each sound from **Sound cues** plays where the character wrote it, between two spoken lines. A line with a sound in the middle is read in two parts, with the sound between them. The next line does not wait for the sound to end.

- If a sound is still being generated, the reading waits up to 20 seconds for it. If the sound fails to generate, the reading continues without it.
- With **Only read dialogues** on, a sound in narration that is not read plays before the next spoken line.
- Older replies did not save where their sounds belong, so **Speak** reads those replies without sounds.

When nothing reads the reply, each sound plays as soon as it is ready.

### Whispers to your persona

When Auto-play or **Speak** reads a Roleplay reply, a [whisper](../roleplay/commands.md#whispers-and-secrets) to your persona is read where the character wrote it, in the voice of the character who sent the reply. A reply that is only a whisper to your persona is read too.

- The voice is asked to whisper. How that sounds depends on the voice model, and some models ignore it.
- With **Only read dialogues** on, a whisper without quotation marks is read whole.
- **Roleplay speaker extractor** does not get the whisper. The whisper still has its own line in **Voice script & takes**, where you can edit it.
- A whisper to a character is never read aloud, even after you choose **Reveal a secret**.

### Text filters and emotion directions

These filters apply to manual playback and auto-play, including Game narration and Roleplay speaker extraction. Code blocks, emojis and stickers are skipped by default. The other two start off.

- **Skip text inside HTML and custom tags**: removes the enclosed text, such as a hidden `<simulation>...</simulation>` block. Speaker tags used to pick voices stay.
- **Skip fenced code blocks**.
- **Skip text inside square brackets**.
- **Skip emojis and stickers**: leaves out emojis, emoji codes such as `:wave:` and stickers. A message with only emojis or stickers is not read.

Turn on **Roleplay speaker extractor** to see **Enable emotion indicators**. It adds voice directions without changing the dialogue words. With emotion indicators on, text in square brackets goes to the speech service even when **Skip text inside square brackets** is on. This can include notes. To keep bracketed notes out of speech, turn emotion indicators off and leave the skip on. Directions such as `[Low, steady voice, restrained urgency]` stay whole when a long line is split. Known speaker and scene labels are still removed. The speech model decides how to use each direction. With a model on the **Voice** job, **Game narration** and emotion indicators on, Game scene, party and combat dialogue can include directions too.

### Send emotion

With an OpenAI-compatible server or NanoGPT, **Send emotion** tells the server how a line should sound, such as angry or shy. Until you change it, it is on for models whose name starts with `gpt-4o` and off for others. Turn it on if your server accepts OpenAI's `instructions` field. If the server then returns an error, turn it off again.

OpenRouter and Mistral do not take these directions, so the switch is not shown for them.

## Speak one message

Once a model is on the **Voice** job, a **Speak** button (a speaker icon) appears under **More actions** on each character or narrator message.

- Click **Speak** to read it. The button shows a loading state while it fetches audio.
- With **Roleplay speaker extractor** on, **Speak** on a Roleplay reply first asks the extractor who says each line, unless Auto-play already did. That is one extra request, and the loading state covers the wait.
- Click it again while it plays to stop. The tooltip reads **Stop speaking**.
- A message with no readable text, such as only an image, or only emojis and stickers while **Skip emojis and stickers** is on, shows **No dialogue to speak** and stays disabled. With **Roleplay speaker extractor** on, **Speak** stays enabled on a Roleplay reply with only emojis or stickers, but reads nothing.

In Roleplay, **Voice controls** (the headphones icon) under **More actions** has more buttons. While a message speaks, it shows **Pause speaking**, **Resume speaking** and **Restart speaking**. It also holds the **Line volume** slider, from 0 to 100 percent (default 50), which is separate from the Game mode mixer and the Conversation call volume.

If it did not work, see [Troubleshooting](#troubleshooting).

### Edit a script and record takes

The voice script lists every line of a Roleplay message in the order it is read, with its speaker and its recordings. Use it to fix a wrong speaker, change how a line is read or try a line again. A take is one recording of a line.

1. Under the message, click **More actions**, then **Voice controls**, then **Voice script & takes**.
2. To hear one line, click **Play**. To record it again, click **New take**. The arrows switch between takes, and the chosen take is the one you hear when the message is read.
3. To change a line, click **Edit**. You can change its type, speaker and text. Click **Save**.

Long narration is made of several clips. They are listed under the same line, each with its own **Play** and **New take**.

- **Extract script** shows when **Roleplay speaker extractor** is on and the message has no script yet. It asks the extractor's model once. Opening the window asks no model. Until then, the window shows the lines as they are read without a script. Only a script can be edited.
- When you change a line's text, or its voice in this window, its earlier takes stay. They say which text or voice they used.
- **Re-extract** and **Remove line** delete the takes of lines that are gone. **Clear all takes** deletes every take of the message.

## Cached clips

Marinara saves generated audio in your browser so it does not generate the same line twice. The **Cached clips** section of **Voice settings** shows a live count and total size. Click **Export cached TTS clips** (the download icon) to save every cached clip as separate audio files. The cache trims its oldest clips on its own. In Roleplay, **Clear cached voice** in a message's **Voice controls** deletes the clips of that message. No button clears the whole cache. To empty it, clear your browser data.

## TTS in each chat mode

- **Roleplay** uses the **Roleplay messages** toggle and the **Speak** controls. See [Roleplay Mode: Getting Started](../roleplay/getting-started.md).
- **Conversation** uses the **Conversation messages** toggle and **Speak**, without **Voice controls**. Audio calls are covered in [Conversation Audio and Video Calls](../conversation/calls.md).
- **Game mode** uses the **Game narration** toggle. Its mixer has a **TTS** channel next to **Master**, **Music**, **Sound effects** and **Ambient**. It sets the volume of spoken game audio and starts at 100 percent. See [The Game's controls](../game/getting-started.md#the-games-controls).

### Phonetic name (pronunciation in calls)

If the voice mispronounces a character or persona name, add a **Phonetic name** and type how it should sound. In the **Character editor** it is in the **Voice** section. In the **Persona editor** it is with the basic info fields. The phonetic name is spoken only in Conversation audio and video calls, and in the **Preview** of the **Voice** section. **Speak**, auto-play and Game mode narration ignore it.

## Troubleshooting

- **Nothing speaks**: check that **Voice** on the **Jobs** tab is not under **Off**. Then check the right **Auto-play** toggle, or use **Speak** on a message.
- **The Voice row shows The voice account is missing**: the account behind the voice model was deleted or cannot be used. Pick another voice model. See [Use a Voice model from an account](#use-a-voice-model-from-an-account).
- **No voices in the list**: check that the **Voice** row has a model and a valid key, then click **Refresh voices from provider**. The official PocketTTS server uses Marinara's built-in list. For a compatible PocketTTS wrapper, check that `<Address>/v1/voices` responds. For ElevenLabs you can enter a voice ID instead. See [One voice for all](#one-voice-for-all).
- **ElevenLabs will not speak**: pick a real voice, not the "Select an ElevenLabs voice" placeholder. Check that the voice model is a speech model, not a voice-design model whose ID contains `ttv`.
- **An error says that the ElevenLabs voice is no longer available, or its ID is wrong**: ElevenLabs does not have that voice. Choose another voice, or check the ID you entered.
- **A line stops with "No audio after 60 s"**: the voice server needs more time. Raise **Request timeout (seconds)** in the place the error message names. See [Request timeout](#request-timeout).
- **A self-hosted server on a local address is blocked**: turn on `TTS_LOCAL_URLS_ENABLED` in `.env`. It lets Marinara reach a local or private address for ElevenLabs-style servers. PocketTTS and OpenAI-compatible servers, such as an **Own speech server**, do not need it. See [Server Configuration Reference](../CONFIGURATION.md).
- **Test fast**: click **Preview** in **Voice settings** to hear a short sample with your current settings.

<a id="reference-music-sound-effects-and-gacha-forge"></a>
<a id="game-music-and-sound-effects-on-a-compatible-audio-server"></a>

## Music and sound effects

Music and sound-effect generation uses a separate **Music & sound effects** account, not the **Voice** job. To set one up, including your own compatible audio server, see [Generate music and sound effects](music.md#generate-music-and-sound-effects).

### Gacha Forge dialogue and audio

Gacha Forge uses the **Voice** job's selected account and its per-character voice assignments.

- Turn on **Read character dialogue** to read dialogue from imported characters that have an assigned voice. The toggle is in a new world's **Lore** setup step, or in Gacha Forge's own world settings for an existing world. Generated units without an Engine character ID, NPCs and characters without a voice stay silent unless you also turn on **Voice other characters** (off by default), next to that toggle in the world settings. It uses the voices of [Random NPC voices](#random-npc-voices). Narration and thoughts always stay silent. Gacha Forge never gives a unit another character's voice only because their names match.
- A selected audio account can be used when the **Voice** job is not **Off**.
- Stock Game music and sound effects need no generation account. To compose new tracks, turn on **Generate music and sound effects** in Gacha Forge and choose a music & sound effects account under **Audio connection**. That field appears when generation is on. Home, combat, boss, story-scene and character-story tracks are generated when first needed, then reused. These requests use your service account. See [Generate music and sound effects](music.md#generate-music-and-sound-effects).
- The top-right mute button silences music, dialogue and sound effects together. Gacha Forge's visual settings have separate volume controls for the three, including zero, plus the autoplay pause (default **3 seconds**, after the text reveal and any spoken dialogue). Choices still wait for the player. Spoken dialogue is canceled when you leave a scene. Leaving the world stops its audio.

## Related guides

- [Conversation Audio and Video Calls](../conversation/calls.md)
- [Lip sync with text-to-speech](../agents/avatars.md#lip-sync-with-text-to-speech) for 2D and 3D avatars
- [Roleplay Mode: Getting Started](../roleplay/getting-started.md)
- [Game Mode: Getting Started](../game/getting-started.md)
- [Supported AI Providers](../connections/providers-reference.md)
- [Creating and Editing Characters](../characters/creating-and-editing-characters.md)
- [Server Configuration Reference](../CONFIGURATION.md)
