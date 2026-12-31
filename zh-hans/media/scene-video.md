# 场景视频生成

场景视频是表现当前场景的一小段 MP4 短片。它可以让 Gallery(图库) 里的图片动起来：以图片为首帧，由 AI 添加动作。在 Roleplay(角色扮演) 中，也可以只根据故事生成。本指南介绍如何设置视频服务、从 Gallery 和 Game mode(游戏模式) 生成短片，以及修改视频设置。

场景视频可以在 Roleplay 和 Game mode 聊天里使用。Conversation(对话模式) 聊天则改为发送视频消息，见[视频消息](../conversation/selfies.md#video-messages)。

Game mode 和 **Animate illustration**(让插图动起来) 始终从图片开始，所以要先生成或上传一张。在 Roleplay 中，`/video` 和 Gallery 的 **Video**(视频) 按钮遵循 Illustrator 的 **First frame**(首帧) 设置。未选择 First frame 时，它们不需要图片。

场景视频需要的是视频模型，而不是图像模型。生成好的短片会随聊天一起保存，并显示在 Gallery 里，可以在那里固定、下载或观看。

## 设置视频服务

1. 点击顶栏里的 **Connections**(连接)，再点击 **Add**(添加)。**Add account**(添加账号) 窗口随即打开。
2. 在类型按钮中点击 **Video**(视频)，再选择一个服务。可用的服务列在下面。
3. 云端服务需要粘贴 API 密钥。本地 ComfyUI 不需要。SwarmUI 只有在你的服务器要求账号时才需要 Swarm Auth token。
4. 点击 **Connect**(连接)。在 **Found in … — use it for:**(找到的模型用于) 下勾选 **Video**。如果那一行有空的输入框，就填入模型 ID。点击 **Done**(完成)。NanoGPT 没有默认值，所以要从它的列表里选一个。对 ComfyUI 和 SwarmUI，这个输入框可以留空。只有工作流用到 `%model%` 时，才需要在那里填模型。
5. 打开视频模型，点击 **Test video**(测试视频) 检查它。

每个服务都会填入默认地址，适用时还会填入默认模型。NanoGPT 没有默认模型，所以要自己选一个。

| 视频服务 | 默认模型 | 说明 |
| --- | --- | --- |
| **Google Gemini** | `gemini-omni-1.2-flash` | 通过 Gemini API 运行 Gemini Omni。 |
| **xAI / Grok** | `grok-imagine-video-1.5` | 通过 xAI Videos API 调用 Grok Imagine 视频。 |
| **OpenRouter** | `google/veo-3.1` | 列出 OpenRouter 目前提供的视频模型。 |
| **NanoGPT** | 无，需自行选择 | 通过 NanoGPT 调用视频模型。 |
| **Atlas Cloud** | `google/veo3.1/text-to-video` | 托管的文生视频和图生视频模型。 |
| **Seedance 2.0** | `seedance-2-0` | 支持纯文本、首帧以及首尾帧模式。 |
| **Kling** | `kling-4.5-preview` | Kling 自家的模型，使用来自 Kling 的 API 密钥。 |
| **ComfyUI** | 由工作流决定 | 本地 WAN 及其他 API 格式的视频工作流。 |
| **SwarmUI** | 由工作流决定 | 通过你的 SwarmUI 服务器运行的 ComfyUI 视频工作流。 |

Google 已于 2026 年 10 月 22 日停用 Veo 模型和 `gemini-omni-flash-preview`。如果你的 Google 视频模型用的仍是其中某个名称，请打开该模型，改选 `gemini-omni-1.2-flash`。

使用 **ComfyUI** 时，填 `http://127.0.0.1:8188`，并把 API 格式的视频工作流粘贴到 **ComfyUI workflow (required)**(ComfyUI 工作流，必填) 里。占位符和输出节点见 [ComfyUI 工作流设置](comfyui.md#comfyui-video-workflows)。

使用 **SwarmUI** 时，Marinara 会填入 `http://127.0.0.1:7801`。把 API 格式的视频工作流粘贴到 **ComfyUI workflow (required)** 里。SwarmUI 用不了 `%reference_image_name%` 占位符，所以要改用 `%reference_image%`。如果你的服务器要求账号，就把 Swarm Auth token 粘贴到 **API key**(API 密钥)。

<a id="make-it-the-default-video-model"></a>

### 设为默认视频模型

想让没有自己视频模型的聊天也能用某个视频模型，就在 **Connections** 面板的 **Jobs**(分工) 选项卡上设置 **Video** 工作。在 Chat settings(聊天设置) 和游戏的设置向导里，它显示为 **Default video provider**(默认视频服务商)。既没有聊天模型也没有默认模型时，视频操作会提示你先选一个。

### 视频提示词指令

每个视频模型都有一个 **Video prompting instructions**(视频提示词说明) 输入框。用它告诉撰写视频提示词的 AI，你的视频模型需要什么，比如运镜、提示词长度或声音。这些指令会指导 Roleplay 的 Gallery 动画、Conversation 的视频消息，以及 Storyboard 的 **Image-aware shot planning**(图像感知镜头规划)。如果 AI 把其中完整的一句话照抄进提示词，Marinara 会删掉那句话。Game mode 的场景视频、通话片段和动态表情会另行撰写提示词，不受它影响。

### 每个模型的视频默认值

视频模型有一个 **Video defaults**(视频默认值) 面板，用来设置默认的短片时长、宽高比和分辨率。它们的优先级高于应用全局的备用时长。

各服务的默认时长、时长范围、宽高比和分辨率：

- Gemini Omni：10s，3 到 15s，16:9，720p。
- xAI / Grok：10s，1 到 15s，16:9，720p。
- OpenRouter：10s，16:9，720p。面板提供 OpenRouter 为该模型列出的时长和分辨率。如果 OpenRouter 没有列出该模型，则可选 1 到 60s。
- Atlas Cloud：8s，1 到 60s，16:9，720p。
- Seedance 2.0：5s，4 到 15s，16:9，720p。
- Kling：10s，16:9，1080p。面板提供所选模型的时长和分辨率。见 [Kling 模型](#kling-models)。
- ComfyUI 和 SwarmUI：5s，1 到 60s，16:9，720p。

<a id="seedance-reference-frames"></a>

### Seedance 参考帧

Seedance 必须通过公网链接获取你的参考图。本地的 Marinara 服务器没有公网链接，所以纯本地环境要多做一步。

1. 打开 Seedance 模型。
2. 开启 **Upload Seedance reference frames temporarily**(临时上传 Seedance 参考帧)。参考帧会上传到一个临时公网链接。
3. 可选：设置 **Temporary link lifetime**(临时链接有效期)。默认 12 小时。

如果你的 Marinara 服务器本来就有公网地址，可以改为设置一个环境变量。见[服务器配置参考](../CONFIGURATION.md)。

## 从 Gallery 生成视频

Roleplay 和 Game mode 聊天都能从 Gallery 生成场景视频。打开 **Chat settings**，展开 **Gallery**。Gallery 有 **Images**(图片) 和 **Videos**(视频) 两个选项卡，各自带数量。这是聊天的 Gallery，不是角色卡上的 Gallery（见[角色与用户角色图库](../characters/galleries.md)）。

### 在 Roleplay 中

Gallery 顶部操作行里的 **Video** 会为最新回复生成一段短片，等同于 `/video`。在 `/video` 后面加上描述，可以指定短片要展示什么。

- **First frame**：遵循 Illustrator 的 **First frame** 设置。可以是为最新回复新画的一张 Illustrator 图片（先画图，再做动画）、角色的头像或立绘，或者不用图片。没有选择时，短片只根据故事生成。
- **头像**：短片从你的描述中最先点名的人开始，也包括你的用户角色。只要写出其他人不共用的一部分名字，并以大写字母开头即可（例如用“Lena”指代“Dr. Lena Kowalski”）。没有点名任何人时，从聊天的角色开始。
- **检查**：开启 **Review image and video prompts**(发送前显示媒体提示词) 后，可以先检查和修改短片的提示词。
- **上下文**：AI 读取的近期消息数量与 Illustrator 生成图片时相同（Illustrator 的 **Context size**(上下文大小)，在它设置界面的 **Agent budget**(智能体预算) 下）。
- **无图片时**：短片从头像开始或不使用图片时，AI 会自己描述场景。它的指令是 **Settings → Images & video → Prompt overrides → Video prompt templates**(设置 → 图像与视频 → 提示词覆盖 → 视频提示词模板) 下的 **Roleplay clip director**(Roleplay 短片导演)。

生成好的短片会直接在最新回复下方播放，即使图片来自更早的回复也是如此。短片不会自己在悬浮窗口里打开。想让短片悬浮显示，就在 **Videos** 下使用 **Pin video to chat**(把视频固定到聊天)。点短片的 **X** 按钮可以把它从消息里移除，它仍会留在 Gallery 里。

### 在 Game mode 中

开始之前：在 **Chat settings → Agents → Illustrator**(聊天设置 → 智能体 → 插画师) 下打开 **Enable scene videos**。新游戏里它是关闭的，关闭时 Gallery 不显示视频按钮。

1. 确认游戏有一张场景插图。可以用 **Illustrate**(生成插图) 生成。短片从最新的一张开始。
2. 点击 Gallery 顶部操作行里的 **Video**。
3. 如果在 **Settings → Images & video → Overall generations**(设置 → 图像与视频 → 总体生成) 下开启了 **Review image and video prompts**，先查看或修改提示词，再点击 **Generate**(生成)。取消不会发出请求。
4. 按钮会显示 **Generating...**，同时有一条横幅提示视频正在生成。
5. 完成后，短片会出现在 **Videos** 下。

如果没有插图，Marinara 会提示：“Generate a scene illustration before generating a scene video.”先生成一张，再试一次。要让上传的图片动起来，见[让一张图片动起来](#animate-one-picture)。

<a id="animate-one-picture"></a>

### 让一张图片动起来

1. 打开 **Images** 选项卡。
2. 把鼠标移到图片上。
3. 点击 **Animate illustration** 按钮，也就是胶片图标。

开启提示词检查后，会弹出一个窗口，显示为这张图片编译出的确切提示词、时长、宽高比和分辨率。你的修改只对这一段短片生效。在 Roleplay 中，规划动作的 AI 读取的近期消息数量与 Illustrator 相同，截止到图片所属的那条回复。它的可复用指令是 **Settings → Images & video → Prompt overrides → Video prompt templates** 下的 **Roleplay gallery animation director**(Roleplay 图库动画导演)。

**Videos** 下的每段短片都能就地播放，并显示时长和模型名。可以使用 **Pin video to chat** 或 **Download scene video**(下载场景视频)。还没有短片时，选项卡显示 **No videos yet**。

## 选择服务

九种服务都能根据你的图片生成短片。

- **Google Gemini**：使用 Gemini Omni，3 到 15 秒，分辨率为 720p 或 1080p。
- **xAI / Grok**：1 到 15 秒，提示词长度上限比大多数其他服务短。
- **OpenRouter**：一个账号就能使用许多视频模型。Marinara 会读取 OpenRouter 自己的列表，了解每个模型接受哪些内容，并把你设置的时长改为列表中最接近的时长。如果模型不提供你设置的分辨率，Marinara 会采用再高一档的分辨率。你的图片会作为首帧或参考图发送，取决于模型接受哪一种。
- **NanoGPT**：1 到 60 秒，没有默认模型。
- **Atlas Cloud**：加载 Atlas Cloud 当前的视频模型目录，图生视频模型排在前面，每个模型都标出按输出视频每秒计算的起始价格。加载失败时，Marinara 会显示 Veo 3.1 和 Seedance 2.0 的初始模型。你可以输入准确的模型 ID。模型自身的限制仍然适用。
- **Seedance 2.0**：4 到 15 秒，支持首帧和首尾帧两种模式。需要参考图的公网链接。
- **Kling**：3 到 45 秒，取决于模型。见 [Kling 模型](#kling-models)。
- **ComfyUI**：通过你的 API 格式工作流在本地生成。工作流用到 `%reference_image_name%` 时，Marinara 会直接上传参考图。
- **SwarmUI**：通过你的工作流和 SwarmUI 服务器在本地生成。参考图通过 `%reference_image%` 传入。

视频任务很慢。服务启动任务后，Marinara 会一直等待并检查，直到短片生成完毕。一段短片可能要几分钟。本地的大型 WAN 模型可能需要超过默认的 30 分钟。在 **Settings → Advanced → Request timeouts**(设置 → 高级 → 请求超时) 里调高 **Video generation**(视频生成)，然后重启 Marinara。

### Atlas Cloud 模型之间的差异

Atlas Cloud 的模型接受的设置并不完全相同。每次请求前，Marinara 都会从 `static.atlascloud.ai` 读取该模型公布的输入结构，并据此调整你的默认设置。

- Marinara 会把原图放进该模型使用的图像字段。
- Marinara 会把短片时长调整为模型提供的最接近值。只支持 5 秒或 10 秒的模型会把默认的 8 秒变成 10 秒。
- 如果模型不提供你设置的分辨率，Marinara 会采用再高一档的分辨率；没有更高的档位时，采用最高的一档。接受像素尺寸的模型，会根据你的宽高比和分辨率得到最接近的 `width*height`。
- Marinara 会省略模型不支持的设置，让模型的默认值生效。

服务器日志会在以 `[video-gen/atlas-cloud] fitted request` 开头的一行里列出每个改动过的值。如果读不到输入结构，Marinara 会发送与以前相同的通用请求。

场景视频请选用图生视频模型。文生视频模型没有图像字段。它会忽略你的图片，只根据提示词生成一段无关的短片，服务器日志也会说明这一点。模型需要图像时，**Test video** 会发送一张简单的渐变图作为首帧，这样图生视频模型也能通过测试。

许多 Atlas Cloud 模型有自己的输入，例如 `negative_prompt`、`seed`、`generate_audio`、`shot_type`、`enable_prompt_expansion` 或 LoRA 列表。

1. 打开 Atlas Cloud 模型，选择或输入一个模型。
2. 展开 **Video defaults**，再展开 **Atlas Cloud setup**(Atlas Cloud 设置)。
3. 在时长、宽高比和分辨率控件下面找到 **Model options**(模型选项)。

**Model options** 顶部列出模型接受的时长、分辨率、帧尺寸和宽高比。文生视频模型还会显示一条警告。每个选项都使用 Atlas Cloud 自己的名称和说明，初始为 **Model default**(模型默认值)，括号里显示默认值。保持 **Model default** 的选项不会发送。改动某个选项后，这个模型生成的每个视频都会带上你设置的值，包括 **Test video**。列表和对象输入（例如 LoRA）使用 JSON。

选择按模型分别保存。**Reset model options**(重置模型选项) 会清除当前模型的选择。点击 **Save**(保存) 保留改动。如果某个已保存的选项不再适合该模型，Marinara 会省略它，并在那行日志里写出它的名称。

<a id="kling-models"></a>

### Kling 模型

**Kling** 使用你自己的 API 密钥，通过 Kling 自家的 API 生成短片。在 [kling.ai/dev/api-key](https://kling.ai/dev/api-key) 创建密钥。由 Access Key 和 Secret Key 组成的旧式密钥对不能用。

Kling 的 API 用点数付费，点数要在 [Kling 的定价页面](https://kling.ai/dev/pricing)提前购买。Kling 应用的订阅不包含这些点数。

| 模型 | 时长 | 分辨率 | 图片 |
| --- | --- | --- | --- |
| `kling-4.5-preview` | 3 到 45s | 480p、1080p | 首帧和尾帧 |
| `kling-4.0` | 3 到 30s | 720p、1080p | 首帧和尾帧 |
| `kling-4.0-flash` | 3 到 20s | 720p | 首帧 |
| `kling-3.0-turbo` | 3 到 15s | 720p、1080p | 首帧 |

- 如果模型不提供你设置的时长或分辨率，Marinara 会采用它提供的最接近的值。
- 从图片开始的短片会保持那张图片的宽高比。宽高比设置只用于不使用图片的短片。
- `kling-3.0-turbo` 最多读取 2,500 个字符的提示词。更长的提示词会由 Marinara 缩短。
- **Connect** 和账号 **⋯** 菜单里的 **Test**(测试) 会检查你的 API 密钥，不花钱。**Test video** 会生成一段短片并消耗点数。

## 在 Game assets 里生成视频

Game mode 还有第二个生成场景视频的地方：**Game assets**(游戏素材)。点击聊天右上角附近的文件夹按钮。在电脑上它以窗口形式打开，在手机上是全宽面板。如果你把它移到了 Chat settings 里，就打开那里的 **Game assets** 区域。

1. 打开 **Game assets**。
2. 点击 **Generate video**(生成视频)（“Generate a scene video from the latest illustration”）。
3. 准备好后，最新的短片会在那里播放。

打开 **Enable scene videos** 后，**Generate video** 才会显示。有了场景插图和视频模型（这局游戏自己的，或默认的 **Video** 模型）后，它才可用。在 Gallery 里，你可能会看到“Choose a video generation connection in Game settings first.”（给这局游戏选一个视频模型，或设置默认模型），或“Generate a scene illustration before generating a scene video.”短片生成失败时，面板会显示“Scene video generation failed.”再试一次；如果一直失败，检查你的密钥。

## 为聊天选择视频模型

每个聊天在 **Illustrator** 卡片上选择自己的视频模型，位置是 **Chat settings → Agents → Illustrator → Scene videos**(聊天设置 → 智能体 → Illustrator → 场景视频)。

- **Roleplay**：**Scene videos**（“Generate manual MP4 scene videos from gallery images”）只有一个控件，即视频模型列表。
- **Game mode**：先开启 **Enable scene videos**(启用场景视频)，它在新游戏里是关闭的。开启后，下方会出现控件更多的 **Scene videos**（“Generate MP4 scene videos from game illustrations”）。视频模型列表用来选模型。**Game video prompt**(游戏视频提示词) 是决定图片如何动起来的模板。内置默认值是 **Cinematic scene video**。要修改它的文字，就在 **Settings → Images & video → Prompt overrides → Video prompt templates** 里编辑 **Game video**。

在 Game mode 中，**Game video prompt** 控制 Gallery 和 Game assets 里手动生成的视频。Roleplay 的 Gallery 动画则改用 **Roleplay gallery animation director**。Storyboard 智能体有自己的默认 **Storyboard video prompt**(分镜视频提示词)。每个聊天都可以在 **Chat settings → Agents → Storyboards**(聊天设置 → 智能体 → 分镜) 下覆盖它。重置后会回到 Storyboard 智能体的默认值。

新建 Game mode 聊天时，设置向导的 **Features**(功能) 步骤里有视频模型选择器，开启 **Illustrator** 之后才会出现。

## 视频生成设置

有些视频默认值是应用全局的。打开 **Settings → Images & video**(设置 → 图像与视频)，找到 **Video generation** 一节，它的说明是“Set default clip lengths for Game, Gallery, and Calls”。

- **Default scene video length**(场景视频默认时长)：只在所选视频模型没有自己的时长时使用。默认 10 秒，范围是 1 到 60。
- 同一选项卡 **Prompt overrides**(提示词覆盖) 分区中的 **Video prompt templates**(视频提示词模板)：编辑可复用的视频提示词。**Roleplay gallery animation director** 设置在生成 Roleplay gallery 短片之前发给 Prompt model 的指令。其中的 `${durationSeconds}` 变量会变成短片时长。
- **Max videos per reply**(每条回复的最大视频数)：Conversation 角色在一条回复中能发送多少条视频消息，以及 Illustrator 为一条 Roleplay 回复添加多少段短片。默认 3，范围是 1 到 10。每个 Conversation 角色最多发送一段。这项限制会影响群聊和一次请求多个视频的情况。调高它可以让更多角色发送短片。调低它可以节省请求。超出上限的短片会被跳过。`/video` 和 Gallery 的 **Video** 按钮不计入。
- **Animated expression length**(动态表情时长) 属于会动的角色立绘。见[动态表情](animated-expressions.md)。

## 分镜

可下载的 Storyboard 智能体会把场景变成有序的关键帧图片，还能用视频模型把它们做成动画。见 [Storyboard 智能体指南](../game/storyboard.md)。ComfyUI 中的 LTX 2.3 工作流见 [Game mode 中的 LTX 2.3 分镜](ltx-2-3-storyboards.md)。

## 故障排查

### "Choose a video generation connection"

聊天还没有视频模型，也没有默认模型。打开 **Chat settings → Agents → Illustrator → Scene videos**，选一个，或[设置默认模型](#make-it-the-default-video-model)。在 Game mode 里，要先在那里开启 **Enable scene videos**。如果列表是空的，就到 **Connections** 下添加一个。

### "Generate a scene illustration before generating a scene video"

Game mode 的 **Video** 按钮需要一张场景插图。用 **Illustrate** 生成一张，或者对已有图片点击 **Animate illustration**。未选择首帧时，Roleplay 可以只根据故事生成短片。

### 视频生成很慢

这是正常的。Google、xAI、OpenRouter、NanoGPT、Atlas Cloud、Seedance 和 Kling 都是先启动任务，再由 Marinara 等待它完成。一段短片可能要几分钟。

### Seedance 读不到参考图

Seedance 需要你的图片的公网链接。在本地服务器上，打开 Seedance 模型的 **Upload Seedance reference frames temporarily**。见 [Seedance 参考帧](#seedance-reference-frames)。

### Kling 拒绝生成短片

消息开头通常用通俗的语言说明原因，后面是 Kling 自己的消息。如果点数已用完或已过期，就在 [Kling 的定价页面](https://kling.ai/dev/pricing)再买一些。如果 Kling 拒绝的是图片，请换一张宽和高都至少为 300 像素的图片。

### 视频请求一直失败

确认账号的 API 密钥有效，并且有视频权限。在 **Connections** 里打开这个账号，核对密钥和模型。服务器超时设置见[服务器配置参考](../CONFIGURATION.md)。

## 相关指南

- [动态表情](animated-expressions.md)
- [Storyboard 智能体指南](../game/storyboard.md)
- [Game mode 中的 LTX 2.3 分镜](ltx-2-3-storyboards.md)
- [支持的 AI 服务商](../connections/providers-reference.md)
- [服务器配置参考](../CONFIGURATION.md)
