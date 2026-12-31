# 支持的 AI 服务商

本页是一份参考资料，列出 Marinara Engine 能连接的主要服务：每个服务去哪里拿 API 密钥、默认地址是什么，以及有哪些特殊之处。想一步步添加账号，请先读[连接 AI 服务商](connecting-to-a-provider.md)。

服务是在 **Add account**(添加账号) 窗口里选的。所有服务都在同一个列表中：在 **Search providers**(搜索服务商) 里输入，或点击类型按钮（**Text**(文本)、**Image**(图像)、**Video**(视频)、**Voice**(声音)、**Decision**(判定) 或 **Music**(音乐)），只显示能生成该类型内容的服务。按钮上的名称与下文一致。地址是 Marinara 发送请求的网址。它在账号编辑器里叫 **Address**(地址)，在模型编辑器里叫 **Base URL**(基础 URL)。已知服务的地址由 Marinara 自动填好。只有使用代理或自己运行的服务器时才需要改。

模型变动频繁，所以本页不列出它们。连接之后，模型列表会在选择器里载入。在选择器里点击 **Refresh model list**(刷新模型列表) 可以重新载入。

## 聊天服务

这些服务都用 API 密钥，只有三家订阅服务例外，它们用的是你电脑上的登录。

| 服务 | 密钥获取地址 |
| --- | --- |
| LinkAPI | `linkapi.ai` |
| OpenAI | `platform.openai.com/api-keys` |
| Anthropic | `console.anthropic.com/settings/keys` |
| Google Gemini | `aistudio.google.com/apikey` |
| Google Vertex AI | `cloud.google.com/vertex-ai/docs/authentication`(凭据指南) |
| Mistral | `console.mistral.ai/api-keys` |
| Cohere | `dashboard.cohere.com/api-keys` |
| OpenRouter | `openrouter.ai/keys` |
| NanoGPT | `nano-gpt.com/api` |
| xAI / Grok | `console.x.ai` |
| Arli AI | `www.arliai.com/account` |
| Z.AI | `z.ai/manage-apikey/apikey-list` |
| DeepSeek | `platform.deepseek.com/api_keys` |
| AI Horde | `aihorde.net/register`(可选，见 [AI Horde](#ai-horde)) |
| BeaverNet | `net.beaverai.org/account` |
| OpenAI-compatible、Claude (Subscription)、OpenAI (ChatGPT)、Grok CLI (Subscription) | 没有密钥页面。见下面的说明。 |

默认地址如下，Marinara 会自动替你填好：

- LinkAPI：`https://linkapi.ai/v1`(一个使用自有密钥的 OpenAI 兼容网关)
- OpenAI：`https://api.openai.com/v1`
- Anthropic：`https://api.anthropic.com/v1`
- Google Gemini：`https://generativelanguage.googleapis.com/v1beta`
- Google Vertex AI：`https://us-central1-aiplatform.googleapis.com/v1/projects/YOUR_PROJECT_ID/locations/us-central1`
- Mistral：`https://api.mistral.ai/v1`
- Cohere：`https://api.cohere.ai/compatibility/v1`
- OpenRouter：`https://openrouter.ai/api/v1`
- NanoGPT：`https://nano-gpt.com/api/v1`
- xAI / Grok：`https://api.x.ai/v1`
- Arli AI：`https://api.arliai.com/v1`
- Z.AI：`https://api.z.ai/api/paas/v4`
- DeepSeek：`https://api.deepseek.com/v1`
- AI Horde：`https://oai.aihorde.net/v1`
- BeaverNet：`https://net.beaverai.org/v1`
- OpenAI-compatible 和订阅服务：没有。由你填写地址，或者不需要地址。

所有密钥页面的网址都以 `https://` 开头。

三家订阅服务会隐藏 **API key**(API 密钥) 和地址输入框。它们不提供嵌入。安装和登录步骤见 [Claude、ChatGPT 和 Grok 订阅连接](subscription-clis.md)，那里也介绍了套餐用量。

聚合服务是指一个密钥就能用上多家公司模型的服务。OpenRouter 和 NanoGPT 都是聚合服务。网关是同样的思路，只不过是你自己运行或租用的代理。

## 服务说明

### OpenAI

**OpenAI** 提供 GPT 系列模型。要生成 GPT Image 图像，添加 **OpenAI**，在同一个账号上选择 **Image**(图像) 模型。其他用同一个密钥生成图像的服务也是这样。

### Anthropic

**Anthropic** 提供 Claude 系列模型。提示词缓存让服务能复用提示词的开头部分，可以降低长聊天的花费。在模型编辑器里用 **Enable prompt caching**(启用提示词缓存) 开启它。**Anthropic** 不提供嵌入（见[嵌入](#embeddings)）。

### Google Gemini 和 Google Vertex AI

**Google Gemini** 通过 Google AI Studio 提供 Gemini 系列模型。它是两个 Google 选项里更简单的那个。在两个 Google 选项上，Marinara 都会关闭 Google 可调整的安全过滤器，你自己在 **Custom parameters**(自定义参数) 里设置的类别除外。Google 的核心保护措施，例如儿童安全，仍然有效。

**Google Vertex AI** 通过一个 Google Cloud 项目运行 Gemini，需要更多配置。编辑地址，把 `YOUR_PROJECT_ID` 换成你的项目 ID。如果地区不是 `us-central1`，也要改掉。**API key** 输入框接受下面任意一种，Marinara 会识别你粘贴的是哪一种：

1. 服务账号 JSON 密钥（Google Cloud 给你的、指明某个服务账号的文件）。
2. OAuth 访问 Token，例如 `gcloud auth print-access-token` 的输出。
3. Vertex API 密钥。Google 不会为这类密钥列出它的模型，所以模型选择器显示的是 Marinara 自己的列表。

根据 Marinara 代码里一条依照 Google 文档写的注释，**Gemini 4 Argon**、**Gemini 4 Carbon** 和 **Gemini 4 Neon** 只在 `global`、`us` 和 `eu` 这几个位置运行，不在 `us-central1` 这样的单个地区运行。要使用其中任何一个，把地址设为 `https://aiplatform.googleapis.com/v1/projects/YOUR_PROJECT_ID/locations/global`。用其他位置时，Google 会返回错误，Marinara 会把它显示出来。

### Cohere

**Cohere** 使用它的 OpenAI 兼容端点。如果粘贴的是旧的 Cohere v2 地址，Marinara 会自动替你换成兼容端点。

### OpenRouter

**OpenRouter** 是聚合服务，在模型编辑器里多出两个选项：

- **Preferred provider**(优先服务商) 强制把请求路由到指定的一个后端。名称必须与 OpenRouter 模型页上的一致。留空则自动路由。
- **Enable prompt caching**(启用提示词缓存) 会标记提示词中模型可以在下一条消息时复用的部分，让长聊天更省钱。添加到 OpenRouter 账号的每个模型都默认开启它。具体标记哪些部分取决于模型：

| 模型 | 缓存内容 | 保留时间 |
| --- | --- | --- |
| Claude | 系统提示词、到 **Cache depth**(缓存深度) 为止的聊天历史，以及最新一条消息 | 5 分钟；开启 **Extended token caching (1 hour)**(延长 token 缓存（1 小时）) 后为 1 小时 |
| Qwen | 系统提示词和到 **Cache depth** 为止的聊天历史 | 5 分钟 |
| Gemini | 系统提示词 | 5 分钟 |
| GPT-5.6 及更新版本 | 系统提示词、到固定点为止的聊天历史（固定点每 10 条消息一个，且至少往前 **Cache depth** 条），以及最新一条消息 | 30 分钟 |
| 旧版 GPT、DeepSeek、Grok、Kimi 等 | 无论开关是否开启，服务商都会自行缓存 | 由服务商决定 |

Marinara 还会要求 OpenRouter 让每个聊天始终使用同一个后端，这样上一条消息的缓存仍然可用。即使关闭开关，这也会生效。如果设置了 **Preferred provider**，则会固定到指定后端。

OpenAI 自己运行 GPT-5.6 及更新版本时，聊天历史会一直留在缓存中。由 Google Vertex 运行时，新消息只从缓存读取系统提示词，只有原样重发的提示词才会从缓存完整读取。OpenRouter 把 GPT 转给的其他服务商（例如 Azure 和 Amazon Bedrock）尚未测试。要让 OpenRouter 先尝试 OpenAI，请把模型的 **Preferred provider** 设为 `openai`。OpenAI 无法接收请求时，OpenRouter 仍可能把它转给其他服务商，这条消息就会不经缓存重新读取聊天历史。

消息之间提示词的开头保持不变时，缓存最省钱。见[为提示词缓存安排分区顺序](../prompts/presets.md#order-sections-for-prompt-caching)。

> **注意：** 写入缓存比普通输入更贵，例如 Claude 的 5 分钟缓存写入费用为 1.25 倍，1 小时缓存为 2 倍。读取缓存则便宜得多。见 OpenRouter 的[提示词缓存指南](https://openrouter.ai/docs/guides/best-practices/prompt-caching)。

### NanoGPT

**NanoGPT** 是没有内置模型清单的聚合服务。连接之后，选择器会载入你账号可用的模型。它会读取 NanoGPT 的详细模型目录，并标出哪些模型包含在你的订阅里：

| 标记 | 含义 |
| --- | --- |
| **Plan**(套餐) | 包含在订阅里，按正常速率消耗。 |
| 更高的速率，例如 **Plan ×2** | 包含在订阅里，但每个 Token 会按相应倍数消耗额度。 |
| **Paid**(付费)，或者一个价格 | 不包含在订阅里。用量从付费余额里扣除。 |
| 没有标记 | NanoGPT 没有它的订阅数据。 |

#### 订阅用量

有 NanoGPT 订阅时，账号可以显示你的实时额度。

1. 点击账号行上的 **⋯**，选择 **Edit account**(编辑账号)，打开 **Usage and balance**(用量与余额)。
2. 如果外部读取是关闭的，点击 **Turn on**(开启)。要添加管理密钥，点击 **Add a usage-only key**(添加仅限用量的密钥)，粘贴进去，再点击 **Show usage**(显示用量)。
3. 开启 **Show the usage meter on the card**(在卡片上显示用量条) 并保存。

用量条显示每周和每日的输入 Token 额度，以及剩余多少、各自何时重置，例如 `42M remaining · resets in 4d`。NanoGPT 无法报告的额度会显示为未知，而不是未使用。未激活的订阅会明确标出，不会画成满额。刷新按钮会重新读取一次。

有两种凭据可以读取用量：

- **Management key**(管理密钥，推荐)。在 `https://nano-gpt.com/settings#management-api-tokens` 创建一个只用于读取用量的密钥。它能读取额度，但不能运行模型，也不能花你的余额。Marinara 会加密保存它，并且只把它发给 NanoGPT 的管理端点。
- **你的 API 密钥**，在没有保存管理密钥时使用。这样也能用，但读取额度时用的是一个能花你余额的密钥。

同一个用量条也会显示在聊天连接选择器的上下文条下方，以及聊天的 **Connection**(连接) 设置里。只有聊天的模型是开启了用量条的 NanoGPT 模型时才会显示；**Shuffle**(随机轮换) 不显示。

### xAI / Grok

**xAI / Grok** 提供 Grok 系列模型。Grok 4.6 和 4.7 有 500,000 Token 的上下文窗口，推理最高到 **Extra high**(超高)。它们支持聊天工具，包括 **Web Search**(网络搜索)，所以搜索结果能用于最终的回复。

### Arli AI

**Arli AI** 是一项托管聊天服务，没有内置模型清单。连接之后，选择器会载入它的模型。要用 Arli AI 生成图像，添加 **Arli AI**，在同一个账号上选择 **Image** 模型。

### Z.AI

**Z.AI** 通过自有 API 提供 GLM 模型（GLM 5.4、GLM 5.3、GLM 5.3 Flash 及更早的模型）。GLM 5.2、5.3 和 5.4 模型接受 **Max**(最大) 推理级别。默认地址是按用量付费的端点。Z.AI 的 Coding Plan 使用另一个端点，所以 Coding Plan 的密钥在这里可能用不了。

要使用 GLM Coding Plan 的密钥，把账号的 **Address** 设为 `https://api.z.ai/api/coding/paas/v4`。

GLM 5.3 和 GLM 5.4 始终会思考，所以 Marinara 发送给它们的 **Reasoning effort**(推理强度) 会是 **Low**、**High** 或 **Max**，绝不会是 **Off**(关闭)。

### DeepSeek

**DeepSeek** 提供 `deepseek-flash` 和 `deepseek-v4-pro`。DeepSeek 默认会思考。它的 **Reasoning effort** 使用 DeepSeek 自己的级别，**Off** 会为该次请求关闭思考。DeepSeek 会把 **Medium**(中) 请求按 **High** 处理。思考内容会以平常的思考显示方式出现在回复里。

有些参数不适用，所以面板不显示它们：**Verbosity**(详细度)、**Top K** 和各项惩罚都已弃用，发送了也会被忽略。只有关闭思考时才会看到 **Temperature**(温度)。**Top P** 在 `deepseek-v4-pro` 上是关闭思考时显示，在 `deepseek-flash` 上是开启思考时显示。

请用 DeepSeek 自己的按钮连接 DeepSeek，不要把 **OpenAI** 指向 DeepSeek 的地址。OpenAI 服务只认 OpenAI 自家的模型，所以配上 DeepSeek 模型时会隐藏生成参数控件，你的设置也几乎都不会发送出去。

DeepSeek 在高峰时段以外按半价收费。想查看现在适用哪种价格、什么时候变化，点击账号行上的 **⋯**，选择 **Edit account**，然后看 **Usage and balance** 部分。当 Marinara 在 DeepSeek 模型旁边显示价格时，那就是现在适用的价格。

### AI Horde

**AI Horde** 是一个免费网络，由志愿者在自己的电脑上运行模型。它的按钮会建立一个使用 AI Horde 地址的 **OpenAI-compatible**(OpenAI 兼容) 账号。

**API key** 输入框一开始填的是匿名密钥 `0000000000`，不需要账号就能用。匿名请求在队列里等得最久。用 `aihorde.net/register` 申请的免费密钥等得短一些；把你自己的电脑分享给这个网络时，还能赚取 kudos(Horde 积分，能让你的请求在队列里往前排)。

没有 kudos 时，AI Horde 还会限制回复和提示词（Marinara 随你的消息一起发送的全部内容）的长度。网络繁忙时，上限会变得更小。这时 Marinara 会自动重新请求：要一条更短的回复；如果提示词太长，就去掉最早的消息。

模型列表显示的是志愿者此刻正在运行的模型，所以变化很频繁。一条回复要多久由队列决定：可能几秒，也可能好几分钟。如果回复超时，换一个模型试试，或者调高服务器的时限（见[超时](#timeouts)）。

### BeaverNet

**BeaverNet** 是一个免费的社区网络：有闲置显卡的人运行模型，其他人使用这些模型。它的按钮会建立一个使用 BeaverNet 地址的 **OpenAI-compatible** 账号。在 `net.beaverai.org/account` 创建一个免费密钥。

### OpenAI-compatible

**OpenAI-compatible** 用来连接接受 OpenAI 请求格式的服务器或代理，例如 Ollama、LM Studio 或 KoboldCpp。在 **Add account** 窗口里，它显示为 **OpenAI-compatible address**(OpenAI 兼容地址)。大多数本地服务器的密钥可以留空。地址由你自己填写：可以是服务器的 `/v1` 地址，也可以是以 `/chat/completions` 结尾的完整聊天地址。见[连接本地或自托管模型](local-self-hosted.md)。Marinara 自己运行的那个小模型，见[内置模型设置](local-model.md)。

## 图像与视频

在 **Add account** 中点击 **Image** 或 **Video**，即可列出这些按钮。每个按钮都有自己的地址，以及自己那套是否需要密钥的规则。这些按钮包括 NovelAI、Venice.ai、Atlas Cloud、fal.ai、SpicyAPI、Pollinations、Stable Horde、Seedance 2.0、Kling、Block Entropy，以及自己运行的服务器：ComfyUI、SD Web UI (AUTOMATIC1111 / Forge)、SwarmUI、RunPod Serverless (ComfyUI) 和 Draw Things。Draw Things、ComfyUI、SwarmUI、SD Web UI 和 RunPod 带有 **Self-hosted**(自托管) 标签。

OpenAI、OpenRouter、xAI、NanoGPT、Arli AI、Z.AI 和 Google 的图像和视频模型，来自你在该服务上的聊天账号。先添加聊天账号，再在上面选择 **Image** 或 **Video**(视频) 模型。

**Kling** 需要来自 [kling.ai/dev/api-key](https://kling.ai/dev/api-key) 的 API 密钥，以及预付点数。Kling 应用的订阅不包含这些点数。见 [Kling 模型](../media/scene-video.md#kling-models)。

见[图像生成服务商与设置](../media/image-providers.md)和[场景视频生成](../media/scene-video.md)。

## Decision

**Add account** 中的 **Decision** 类型按钮会列出 **TypeSafe**(默认地址 `https://api.typesafe.ai`)、**Own decision server**(自有判定服务器)，以及有自己判定模型的 **NanoGPT**、**OpenRouter** 和 **Google Gemini**（见[通过 NanoGPT](decision-models.md#through-nanogpt)和[通过 OpenRouter 或 Google Gemini](decision-models.md#through-openrouter-or-google-gemini)）。其他使用 OpenAI 聊天格式的聊天服务也能做判定，但只限返回对数概率（每个可能答案的分数）的模型。Decision 模型回答关于你聊天的是或否问题。见 [Decision 模型](decision-models.md)。

<a id="audio"></a>

## 音频

音频服务负责说出角色的声音和旁白。在 **Add account** 中点击 **Voice**，即可列出这些服务。**Edit model**(编辑模型) 里的 **Audio source**(音频来源) 显示你添加的是哪一个：

| 来源 | 说明 |
| --- | --- |
| ElevenLabs | 角色声音和旁白。 |
| OpenAI-compatible | 任何照搬 OpenAI 语音格式的服务器，以及 OpenRouter、Mistral 和 NanoGPT。它的地址可以是以 `/audio/speech` 结尾的完整语音 URL。 |
| PocketTTS | 一个在你自己电脑上运行的免费语音服务器。 |
| xAI Voice | xAI 的语音服务。 |

**Add** 中的 **Voice** 类型按钮会列出 **ElevenLabs**、**PocketTTS**、**Own speech server**(自有语音服务器)，你的电脑能运行时还会列出 **Built-in model (TTS)**(内置模型)，此外还有密钥同时可用于语音的聊天服务：OpenRouter、Mistral、xAI 和 NanoGPT。OpenAI 不在其中，因为它将于 2027 年 1 月 6 日[停用自己的语音模型](../media/tts-setup.md#set-the-address-key-and-model)。**Own speech server** 是你自己运行的 OpenAI 兼容语音服务器，例如 Kokoro 或 AllTalk，需要填写 **Server address**(服务器地址)，密钥可选。见[你自己的语音服务器](../media/tts-setup.md#your-own-speech-server)。

每个来源都会填好默认的地址和模型。**Default voice**(默认声音) 是在没有设置更具体的声音（比如单个角色的声音）时使用的声音。**Request timeout (seconds)**(请求超时，单位为秒) 是 Marinara 等待一句语音的时长。语音服务器较慢时调高它。

要选择 Marinara 默认使用的语音账号，在 **Jobs**(分工) 选项卡上点击 **Voice**(声音)。要用某个语音账号朗读消息，就为 **Voice** 选择它的模型。见[Text to speech (TTS) 设置](../media/tts-setup.md)和[使用账号中的语音模型](../media/tts-setup.md#use-a-voice-model-from-an-account)。

<a id="music--sound-effects"></a>

## 音乐与音效

这类账号用于生成纯器乐音乐和音效，与语音分开。要添加一个，在 **Add account** 里点击 **Music**(音乐)，再点击 **ElevenLabs**、**SunoAPI** 或 **Own music server**(自有音乐服务器)。见[添加音乐与音效账号](connecting-to-a-provider.md#adding-a-music--sound-effects-account)。升级（见下文）或导入也能创建这类账号。用 **Edit model** 编辑它，在里面选择服务，并开启 **Music generation**(音乐生成)、**Sound-effect generation**(音效生成)，或同时开启两项。Game 设置会在 **Music & sound effects account**(音乐与音效账号) 里要求选一个，默认选项是 **Use the default music & sound effects account**(使用默认的音乐与音效账号)。

可用的服务：

- **ElevenLabs**：默认地址 `https://api.elevenlabs.io`。需要 ElevenLabs 密钥。音乐和音效有各自的模型字段。ElevenLabs 将于 2027 年 1 月 31 日移除 `music_v1`，于 2027 年 3 月 1 日移除 `eleven_text_to_sound_v2`。如果你的账号里填的仍是其中之一，Marinara 会改为请求 `music_v2_5` 或 `eleven_text_to_sound_v3`，你已有的曲目会保留。
- **SunoAPI**：默认地址 `https://apibox.erweima.ai`。需要 [sunoapi.org](https://sunoapi.org/) 的密钥；开启音乐时，还需要一个公开的 HTTPS **SunoAPI music callback URL**(SunoAPI 音乐回调 URL)。这是 SunoAPI 自己的服务，不是用 Suno 订阅账号登录。
- **Custom compatible server**(自定义兼容服务器)（在 **Add account** 里叫 **Own music server**）：你服务器的地址。需要明确的音乐或音效端点路径，以及受支持的请求格式。见[兼容音频协议](../media/music.md#game-music-and-sound-effects-on-a-compatible-audio-server)。

注意：

- 尽管 Marinara 会自己检查曲目是否完成，SunoAPI 仍然需要回调地址。这个地址由你提供，Marinara 不会创建。
- 音乐风格提示词最多 1,000 个字符，音效提示词最多 500 个字符。
- 每次请求都可能在服务商那里产生费用。见[音乐 API](https://docs.sunoapi.org/suno-api/generate-music) 和[音效 API](https://docs.sunoapi.org/suno-api/generate-sounds)。SunoAPI 音效尚未用付费账号验证过。

从还没有这种账号类型的版本升级时，可能会根据 Audio 账号创建 Music & sound effects 账号。见[数据与可选下载](../UPGRADING.md#your-data-and-optional-downloads)。

按游戏单独开启生成音频，或者在 Roleplay 的命令设置里开启 **Sound cues**(音效提示)，就能使用 `[sound: description="..."]`。Gacha Forge 有自己的生成音频设置。关闭生成时，Game 自带的音频仍然可用。

<a id="embeddings"></a>

## 嵌入

嵌入把文本转成一串串数字，让 Marinara 能找出相关的文本。世界书的语义搜索和 Memory recall(记忆功能) 都靠它驱动。大多数聊天服务都允许你在模型的 **Edit model** 窗口中打开 **More** → **Semantic search (embeddings)**(语义搜索与嵌入)后设置嵌入模型，以及可选的 **Embedding endpoint URL**(嵌入端点 URL)。

**Anthropic**、**Claude (Subscription)**、**OpenAI (ChatGPT)** 和 **Grok CLI (Subscription)** 无法生成嵌入。遇到这几家，就用 **Embedding provider**(嵌入服务商) 下拉菜单借用另一个账号，比如某个 OpenAI 兼容账号、**Google Gemini** 或 **Built-in model**(内置模型)。

想让所有没有自己嵌入设置的账号都使用同一个嵌入来源，在 **Jobs** 选项卡上点击 **Embeddings**(嵌入)。**Marinara's own search**(Marinara 自带的搜索) 会保留内置的嵌入模型。账号自己的嵌入模型或 **Embedding provider** 仍然优先。更改之后，请重新向量化你的世界书和记忆。见[世界书的语义搜索](../lorebooks/semantic-search.md)。

<a id="built-in-embedding-model"></a>

### 内置嵌入模型

Marinara 也能在自己的电脑上运行嵌入模型，不需要账号：它就是 **Built-in**(内置) 选项卡上的 **Built-in model (embeddings)**(内置模型，嵌入)。可选模型和下载方法见[使用内置嵌入模型](local-model.md#use-the-built-in-embedding-model)。

<a id="timeouts"></a>

## 超时

较慢的模型可能会碰到服务器对聊天回复和智能体调用设定的时限。想延长时限，打开 **Settings → Advanced → Request timeouts**(设置 → 高级 → 请求超时)。见[服务器配置参考](../CONFIGURATION.md#timeouts)。

## 相关指南

- [连接 AI 服务商](connecting-to-a-provider.md)
- [Claude、ChatGPT 和 Grok 订阅连接](subscription-clis.md)
- [连接本地或自托管模型](local-self-hosted.md)
- [图像生成服务商与设置](../media/image-providers.md)
- [场景视频生成](../media/scene-video.md)
- [Decision 模型](decision-models.md)
- [Text to speech (TTS) 设置](../media/tts-setup.md)
