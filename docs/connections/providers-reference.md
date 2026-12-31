# Supported AI Providers

This page is a reference for the main services Marinara Engine can connect to: where to get its API key, its default address, and its quirks. To add a connection step by step, read [Connecting to an AI Provider](connecting-to-a-provider.md) first.

You choose a service after **New connection**, on the tab for what it makes: **Text**, **Image**, **Video**, **Voice**, or **Decision**. Typing in the search box looks through every tab. The list uses the name shown below. The address is the web address Marinara sends requests to. It belongs to the connection: click **Key, address, balance** on the connection card to open **Edit connection**, where it is called **Address**. Marinara fills it in for known services. Change it only for a proxy or a server you run. A model uses its connection's address; for a proxy with one path per provider, click **+ Own address** in the model editor to give one model another path on the same server.

Models change often, so this page does not list them. After you connect, the model list loads in the picker. Click **Refresh model list** in the picker to reload it.

## Chat services

These services use an API key, except the three subscription services, which use a sign-in on your computer.

| Service | Where to get a key |
| --- | --- |
| LinkAPI | `linkapi.ai` |
| OpenAI | `platform.openai.com/api-keys` |
| Anthropic | `console.anthropic.com/settings/keys` |
| Google Gemini | `aistudio.google.com/apikey` |
| Google Vertex AI | `cloud.google.com/vertex-ai/docs/authentication` (credential guide) |
| Mistral | `console.mistral.ai/api-keys` |
| Cohere | `dashboard.cohere.com/api-keys` |
| OpenRouter | `openrouter.ai/keys` |
| NanoGPT | `nano-gpt.com/api` |
| xAI / Grok | `console.x.ai` |
| Arli AI | `www.arliai.com/connection` |
| Z.AI | `z.ai/manage-apikey/apikey-list` |
| DeepSeek | `platform.deepseek.com/api_keys` |
| AI Horde | `aihorde.net/register` (optional, see [AI Horde](#ai-horde)) |
| BeaverNet | `net.beaverai.org/connection` |
| OpenAI-compatible, Claude (Subscription), OpenAI (ChatGPT), Grok CLI (Subscription) | No key page. See the notes below. |

Default addresses, which Marinara fills in for you:

- LinkAPI: `https://linkapi.ai/v1` (an OpenAI-compatible gateway with its own key)
- OpenAI: `https://api.openai.com/v1`
- Anthropic: `https://api.anthropic.com/v1`
- Google Gemini: `https://generativelanguage.googleapis.com/v1beta`
- Google Vertex AI: `https://us-central1-aiplatform.googleapis.com/v1/projects/YOUR_PROJECT_ID/locations/us-central1`
- Mistral: `https://api.mistral.ai/v1`
- Cohere: `https://api.cohere.ai/compatibility/v1`
- OpenRouter: `https://openrouter.ai/api/v1`
- NanoGPT: `https://nano-gpt.com/api/v1`
- xAI / Grok: `https://api.x.ai/v1`
- Arli AI: `https://api.arliai.com/v1`
- Z.AI: `https://api.z.ai/api/paas/v4`
- DeepSeek: `https://api.deepseek.com/v1`
- AI Horde: `https://oai.aihorde.net/v1`
- BeaverNet: `https://net.beaverai.org/v1`
- OpenAI-compatible and the subscription services: none. You enter an address, or none is needed.

All key pages start with `https://`.

The three subscription services hide the **API key** and address fields. They do not offer embeddings. Install and sign-in steps are in [Claude, ChatGPT, and Grok Subscription Connections](subscription-clis.md), which also covers plan usage.

An aggregator is a service where one key reaches models from many companies. OpenRouter and NanoGPT are aggregators. A gateway is a proxy you run or rent that works the same way.

## Service notes

### OpenAI

**OpenAI** runs the GPT models. For GPT Image pictures, add **OpenAI** and pick **Image** models on the same connection. This applies to the other services that make images with the same key.

### Anthropic

**Anthropic** runs the Claude models. Prompt caching lets the service reuse the start of your prompt, which can lower the cost of long chats. Turn it on with **Enable prompt caching** in the model editor. **Anthropic** does not offer embeddings (see [Embeddings](#embeddings)).

### Google Gemini and Google Vertex AI

**Google Gemini** runs the Gemini models through Google AI Studio. It is the simpler Google option. On both Google options, Marinara turns off Google's adjustable safety filters, except for any category you set yourself in **Custom parameters**. Google's core protections, such as child safety, still apply.

**Google Vertex AI** runs Gemini through a Google Cloud project and needs more setup. Edit the address and replace `YOUR_PROJECT_ID` with your project ID. Change the region if it is not `us-central1`. The **API key** field accepts any one of these, and Marinara detects which you pasted:

1. A service-account JSON key (a file Google Cloud gives you that names a service account).
2. An OAuth access token, for example from `gcloud auth print-access-token`.
3. A Vertex API key. Google does not list its models for these keys, so the model picker shows Marinara's own list.

**Gemini 4 Argon**, **Gemini 4 Carbon**, and **Gemini 4 Neon** run only in the `global`, `us`, and `eu` locations, not in one region such as `us-central1`, according to a note in Marinara's code that follows Google's documentation. To use any of them, set the address to `https://aiplatform.googleapis.com/v1/projects/YOUR_PROJECT_ID/locations/global`. With another location, Google returns an error and Marinara shows it.

### Cohere

**Cohere** uses its OpenAI-compatible endpoint. If you paste an older Cohere v2 address, Marinara switches it to the compatibility endpoint for you.

### OpenRouter

**OpenRouter** is an aggregator with two extra options in the model editor:

- **Preferred provider** forces routing to one named backend. The name must match the one on the OpenRouter models page. Leave it empty for automatic routing.
- **Enable prompt caching** marks the parts of the prompt that the model can reuse for your next message, so long chats cost less. It starts on for each model you add to an OpenRouter connection. What it marks depends on the model:

| Model | What is cached | How long |
| --- | --- | --- |
| Claude | The system prompt (in two parts when the chat has a summary, so a new summary keeps the part before **Past Events** cached), the chat history up to **Cache depth**, and the newest message | 5 minutes, or 1 hour with **Extended token caching (1 hour)** |
| Qwen | The system prompt and the chat history up to **Cache depth** | 5 minutes |
| Gemini | The system prompt | 5 minutes |
| GPT-5.6 and later | The system prompt, the chat history up to fixed points every 10 messages at least **Cache depth** back, and the newest message | 30 minutes |
| Older GPT, DeepSeek, Grok, Kimi and others | The service caches on its own, with or without the switch | Set by the service |

Marinara also asks OpenRouter to keep each chat on one backend, so the cache from your last message is still there. This works with the switch off too. A **Preferred provider** pins the backend instead.

When OpenAI itself runs GPT-5.6 or later, the chat history stays cached. When Google Vertex runs it, a new message reads only the system prompt from the cache. The full prompt is read from the cache only when you send the same prompt again unchanged. Other services that OpenRouter sends GPT to, such as Azure and Amazon Bedrock, haven't been tested. To have OpenRouter try OpenAI first, set the model's **Preferred provider** to `openai`. When OpenAI can't take a request, OpenRouter may still send it to another service, and that message rereads the chat history without the cache.

Caching saves the most when the start of the prompt stays the same between messages. See [Prompt caching](../prompts/conditional-prompts.md#prompt-caching).

> **Note:** Writing to the cache costs more than regular input, for example 1.25 times for Claude's 5-minute cache and 2 times for its 1-hour cache. Reading from it costs much less. See OpenRouter's [prompt caching guide](https://openrouter.ai/docs/guides/best-practices/prompt-caching).

### NanoGPT

**NanoGPT** is an aggregator with no built-in model list. After you connect, the picker loads the models your account can use. It reads NanoGPT's detailed catalog and marks which models your subscription covers:

| Pill | Meaning |
| --- | --- |
| **Plan** | Included in your subscription, at the normal rate. |
| A higher rate such as **Plan ×2** | Included, but each token uses that many times the quota. |
| **Paid**, or a price | Not included. Usage bills to your paid balance. |
| No pill | NanoGPT had no subscription data for it. |

#### Subscription usage

With a NanoGPT subscription, the connection can show your live quota.

1. Click **⋯** on the connection's row, choose **Edit connection**, and open **Usage and balance**.
2. If outside reads are off, click **Turn on**. To add a management key, click **Add a usage-only key**, paste it, and click **Show usage**.
3. Turn on **Show the usage meter on the card** and save.

The meter shows your weekly and daily input-token quotas, with what is left and when each resets, for example `42M remaining · resets in 4d`. A quota NanoGPT cannot report shows as unknown, not as unused. An inactive subscription is called out instead of drawn as full. The refresh button reads it again.

Two credentials can read the usage:

- **Management key** (recommended). Create one at `https://nano-gpt.com/settings#management-api-tokens` for usage reads only. It reads quotas but cannot run models or spend your balance. Marinara stores it encrypted and sends it only to NanoGPT's management endpoint.
- **Your API key**, used when no management key is saved. It works, but the quota read then uses a key that can spend your balance.

The same meter shows under the context bar in a chat's connection picker and in the chat's **Connection** settings. It shows only when the chat's model is a NanoGPT one with the meter turned on, and not for **Shuffle**.

### xAI / Grok

**xAI / Grok** runs the Grok models. Grok 4.6 and 4.7 have a 500,000-token context window and reasoning up to **Extra high**. They support the chat tools, including **Web Search**, so search results can feed the finished reply.

### Arli AI

**Arli AI** is a hosted chat service with no built-in model list. After you connect, the picker loads its models. For Arli AI images, add **Arli AI** and pick **Image** models on the same connection.

### Z.AI

**Z.AI** serves the GLM models (GLM 5.4, GLM 5.3, GLM 5.3 Flash, and earlier) on its own API. GLM 5.2, 5.3, and 5.4 models accept the **Max** reasoning level. The default address is the pay-as-you-go endpoint. Z.AI's Coding Plan uses a different endpoint, so a Coding Plan key may not work here.

To use a GLM Coding Plan key, set the connection's **Address** to `https://api.z.ai/api/coding/paas/v4`. GLM 5.4 always thinks, so its **Reasoning effort** offers **Low**, **High**, and **Max**, with no **Off**.

### DeepSeek

**DeepSeek** serves `deepseek-flash` and `deepseek-v4-pro`. DeepSeek thinks by default. Its **Reasoning effort** uses DeepSeek's own levels, and **Off** turns thinking off for that request. DeepSeek treats a **Medium** request as **High**. The model's thinking appears in the reply in the usual thought display.

Some parameters do not apply, so the panel leaves them out: **Verbosity**, **Top K**, and the penalties are retired and ignored. You see **Temperature** only when thinking is off. You see **Top P** for `deepseek-v4-pro` when thinking is off, and for `deepseek-flash` when it is on.

Connect DeepSeek with its own tile, not by pointing **OpenAI** at DeepSeek's address. The OpenAI service expects OpenAI's models, so it hides the generation controls for a DeepSeek model and sends almost none of your settings.

DeepSeek charges half price outside its peak hours. To see which price applies now and when it changes, click **⋯** on the account's row, choose **Edit account**, and look under **Usage and balance**. When Marinara shows a price next to a DeepSeek model, it is the one that applies now.

### AI Horde

**AI Horde** is a free network where volunteers run models on their own computers. Its tile sets up an **OpenAI-compatible** connection with AI Horde's address.

The **API key** field starts with the anonymous key `0000000000`, which works without an account. Anonymous requests wait longest in the queue. A free key from `aihorde.net/register` waits less, and you earn kudos (Horde points that move your requests up the queue) when you share your own computer with the network.

Without kudos, AI Horde also limits how long a reply and a prompt (everything Marinara sends with your message) can be. The limits get smaller when the network is busy. Marinara then asks again by itself: for a shorter reply, and without the oldest messages if the prompt is too long.

The model list shows the models that volunteers run at the moment, so it changes often. The queue decides how long a reply takes: a few seconds, or several minutes. If a reply times out, try another model, or raise the server's time limits (see [Timeouts](#timeouts)).

### BeaverNet

**BeaverNet** is a free community network: people with spare graphics cards run models, and everyone else uses them. Its tile sets up an **OpenAI-compatible** connection with BeaverNet's address. Create a free key at `net.beaverai.org/connection`.

### OpenAI-compatible

**OpenAI-compatible** connects a server or proxy that accepts the OpenAI request format, such as Ollama, LM Studio, or KoboldCpp. In the **New connection** list it appears as **OpenAI-compatible address**. The key can stay empty for most local servers. You enter the address: the server's `/v1` address, or its full chat address ending in `/chat/completions`. It takes chat completions only; the server applies its own chat template. See [Connecting a Local or Self-Hosted Model](local-self-hosted.md). For the small model Marinara runs by itself, see [Sidecar Setup](local-model.md).

## Images and video

NovelAI is an image service only for now: it has no chat tile.

Under **Images & video**, each tile has its own address and its own rule about whether a key is needed. The tiles are NovelAI, Venice.ai, Atlas Cloud, fal.ai, SpicyAPI, Pollinations, Stable Horde, Seedance 2.0, Kling, and local servers: ComfyUI, SD Web UI (AUTOMATIC1111 / Forge), SwarmUI, RunPod Serverless (ComfyUI), Draw Things, and Block Entropy. Draw Things, ComfyUI, SwarmUI, SD Web UI, and RunPod are tagged **Self-hosted**.

Image and video models from OpenAI, OpenRouter, xAI, NanoGPT, Arli AI, Z.AI, and Google come from your chat connection for that service. Add the chat connection, then pick **Image** or **Video** models on it.

**Kling** needs an API key from [kling.ai/dev/api-key](https://kling.ai/dev/api-key) and prepaid units. A subscription to the Kling app does not include them. See [Kling models](../media/scene-video.md#kling-models).

See [Image Generation Providers and Setup](../media/image-providers.md) and [Scene Video Generation](../media/scene-video.md).

## Decision

On the **Decision** tab, the tiles are **TypeSafe** (default address `https://api.typesafe.ai`), **Own decision server**, and **Built-in model (decisions)**. The tab also lists **NanoGPT**, **OpenRouter**, and **Google Gemini**, which have decision models of their own (see [Through NanoGPT](decision-models.md#through-nanogpt) and [Through OpenRouter or Google Gemini](decision-models.md#through-openrouter-or-google-gemini)). Other chat services that use the OpenAI chat format can also do decisions, but only with a model that returns log-probabilities (scores for each possible answer). A decision model answers yes-or-no questions about your chat. See [Decision Models](decision-models.md).

## Audio

Under **Voice**, an audio service speaks character voices and narration. Pick an **Audio source**:

| Source | What it is |
| --- | --- |
| ElevenLabs | Character voices and narration. |
| OpenAI-compatible | Any server that copies OpenAI's speech format, and OpenRouter, Mistral and NanoGPT. Its address can be the full speech URL ending in `/audio/speech`. |
| PocketTTS | A free voice server you run on your own computer. |
| xAI Voice | xAI's voice service. |

The **Voice** type chip in **Add** lists **ElevenLabs**, **PocketTTS**, **Own speech server**, **Built-in model (TTS)** when your computer can run it, and the chat services whose key also buys speech: OpenRouter, Mistral, xAI and NanoGPT. OpenAI is not among them, because it [switches its voice models off](../media/tts-setup.md#set-the-address-key-and-model) on January 6, 2027. **Own speech server** is an OpenAI-compatible speech server you run, such as Kokoro or AllTalk, with a **Server address** and an optional key. See [Your own speech server](../media/tts-setup.md#your-own-speech-server).

Each source fills in a default address and model. **Default voice** is the voice used when nothing more specific, such as a per-character voice, is set. **Request timeout (seconds)** is how long Marinara waits for one spoken line. Raise it for a slow voice server.

To choose the speech connection Marinara uses by default, click **Jobs ›** under the Main model on the Connections page, then **Voice (Text to Speech)**. To read messages aloud with one, pick it as the **Source** in the **Text to speech** card. See [Text to Speech (TTS) Setup](../media/tts-setup.md) and [Use an Audio connection](../media/tts-setup.md#use-a-voice-model-from-a-connection).

## Music & sound effects

This connection type makes instrumental music and sound effects, separately from speech. To add one, click **Music** in **Library → Connections → New connection**, then **ElevenLabs**, **SunoAPI** or **Own music server**. See [Adding a Music & Sound Effects connection](connecting-to-a-provider.md#adding-a-music--sound-effects-connection). An upgrade (see below) or an import can also create one. You edit one with **Edit model**, where you pick its service and turn on **Music generation**, **Sound-effect generation**, or both. Game setup asks for one in **Music & sound effects connection**, and its default choice is **Use the default music & sound effects connection**.

The services:

- **ElevenLabs**: default address `https://api.elevenlabs.io`. Needs an ElevenLabs key. Music and sound effects have separate model fields. ElevenLabs removes `music_v1` on January 31, 2027 and `eleven_text_to_sound_v2` on March 1, 2027. If your account still names one of them, Marinara asks for `music_v2_5` or `eleven_text_to_sound_v3` instead and keeps the tracks you already have.
- **SunoAPI**: default address `https://apibox.erweima.ai`. Needs a key from [sunoapi.org](https://sunoapi.org/) and a public HTTPS **SunoAPI music callback URL** when music is on. This is SunoAPI's own service, not a Suno subscription sign-in.
- **Custom compatible server** (**Own music server** in **New connection**): your server's address. Needs an explicit music or sound-effect endpoint path and a supported request format. See [compatible audio contracts](../media/tts-setup.md#game-music-and-sound-effects-on-a-compatible-audio-server).

Notes:

- SunoAPI needs the callback address even though Marinara checks for the finished track itself. You provide the address. Marinara does not create one.
- Music style prompts can have up to 1,000 characters. Sound-effect prompts can have up to 500.
- Each request can cost money with your provider. See the [music API](https://docs.sunoapi.org/suno-api/generate-music) and [sound-effects API](https://docs.sunoapi.org/suno-api/generate-sounds). SunoAPI sound effects have not been verified with a paid account.

On upgrade, each Audio connection with generation turned on gains a separate music & sound effects connection. Older standalone ElevenLabs Game settings can create their own, so you may see more than one. Speech connections and voice assignments stay unchanged, and saved Game account IDs do not change. Generation works only when the matching migrated connection is available and has the music or sound-effect option on. Otherwise pick another suitable connection. Removing a migrated connection does not recreate it on restart. Endpoints restored from a profile stay unavailable until you review and save them locally.

Turn on generated audio per Game, or turn on **Sound cues** in Roleplay's command settings to use `[sound: description="..."]`. Gacha Forge has its own generative-audio setting. Stock Game audio stays available when generation is off.

## Embeddings

Embeddings turn text into lists of numbers so Marinara can find related text. They power lorebook semantic search and memory recall. Most chat services let you set an embedding model and an optional **Embedding endpoint URL** under **More** → **Semantic search (embeddings)** in the model's **Edit model** window.

**Anthropic**, **Claude (Subscription)**, **OpenAI (ChatGPT)**, and **Grok CLI (Subscription)** cannot make embeddings. For those, use the **Embedding provider** dropdown to borrow another connection, such as an OpenAI-compatible one, **Google Gemini**, or the **Built-in model**.

To use one embedding source for every connection that has no embedding settings of its own, click **Jobs ›** under the Main model on the Connections page, then **Embeddings**. **Marinara's own search** keeps the built-in embedding model. An account's own embedding model or **Embedding provider** still wins. Vectorize your lorebooks and memories again after you change it. See [Semantic Search for Lorebooks](../lorebooks/semantic-search.md).

### Built-in embedding model

Marinara can run an embedding model on your own computer, with no account. Open **Library → Connections**, then **On this device → Embeddings**, pick a model in **Model** and download it. **Use for Embeddings** makes it the **Embeddings** job.

| Model | Download | Good for |
| --- | --- | --- |
| Qwen3-Embedding-0.6B (**Recommended**) | 0.64 GB | Best text results, long texts |
| EmbeddingGemma-300M | 0.33 GB | Smaller computers, shorter texts |
| Nemotron-3.5-Embed-1B | 2.06 GB | Text and pictures |

Nemotron-3.5-Embed-1B also reads pictures. With it as your **Embeddings** model, [Knowledge Retrieval](../agents/knowledge-sources.md#search-files-by-page) finds PDF pages by what they show, [Match assets by meaning](../game/game-assets.md#match-assets-by-meaning) looks at background pictures, [background reuse](../media/scene-backgrounds.md) looks at your library pictures, the [Background agent](../roleplay/backgrounds.md) can pick library pictures with unreadable names, the Library's [Backgrounds page](../appearance/chat-backgrounds.md#find-pictures-by-what-they-show) finds pictures by what they show, and [emojis and stickers](../conversation/emoji-stickers-gifs.md) are offered by their pictures. It needs more memory (about 3.6 GB while it works) and reads a picture in about 10 to 15 seconds on a processor, faster on a graphics card. Its download also brings the newer llama.cpp program the decision models use, when your computer does not have it yet. It does not cover Polish.

Switching models is safe: Marinara never mixes vectors from two models. Vectorize your lorebooks and memories again after you switch. File pages, asset matching and background pictures are made again on their own.

### Built-in embedding model

Marinara can run an embedding model on your own computer, with no account. Open **Connections**, go to the **Built-in** tab and open **Built-in model**. Scroll to **Built-in model (embeddings)**, pick a model in **Model** and download it. **Use for Embeddings** makes it the **Embeddings** job.

| Model                                  | Download | Good for                         |
| -------------------------------------- | -------- | -------------------------------- |
| Qwen3-Embedding-0.6B (**Recommended**) | 0.64 GB  | Best text results, long texts    |
| EmbeddingGemma-300M                    | 0.33 GB  | Smaller computers, shorter texts |
| Nemotron-3.5-Embed-1B                  | 2.06 GB  | Text and pictures                |

Nemotron-3.5-Embed-1B also reads pictures. With it as your **Embeddings** model, [Knowledge Retrieval](../agents/knowledge-sources.md#search-files-by-page) finds PDF pages by what they show, [Match assets by meaning](../game/game-assets.md#match-assets-by-meaning) looks at background pictures, [background reuse](../media/illustrator-agent.md#check-pictures-with-a-decision-model) looks at your library pictures, the [Background agent](../roleplay/backgrounds.md) can pick library pictures with unreadable names, the Library's [Backgrounds page](../appearance/chat-backgrounds.md#find-pictures-by-what-they-show) finds pictures by what they show, and [emojis and stickers](../conversation/emoji-stickers-gifs.md) are offered by their pictures. It needs more memory (about 3.6 GB while it works) and reads a picture in about 10 to 15 seconds on a processor, faster on a graphics card. Its download also brings the newer llama.cpp program the decision models use, when your computer does not have it yet. It does not cover Polish.

Switching models is safe: Marinara never mixes vectors from two models. Vectorize your lorebooks and memories again after you switch. File pages, asset matching and background pictures are made again on their own.

## Timeouts

Slow models can hit the server's time limits for chat replies and agent calls. To raise them, open **Settings → Advanced → Request timeouts**. See [Configuration](../CONFIGURATION.md#timeouts).

## Related guides

- [Connecting to an AI Provider](connecting-to-a-provider.md)
- [Claude, ChatGPT, and Grok Subscription Connections](subscription-clis.md)
- [Connecting a Local or Self-Hosted Model](local-self-hosted.md)
- [Image Generation Providers and Setup](../media/image-providers.md)
- [Scene Video Generation](../media/scene-video.md)
- [Decision Models](decision-models.md)
- [Text to Speech (TTS) Setup](../media/tts-setup.md)
