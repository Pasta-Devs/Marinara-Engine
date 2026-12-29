# Text to speech (TTS) 设置

语音合成（Text to speech，TTS）会把聊天消息和游戏旁白朗读出来。本指南介绍如何开启它、选择语音服务和声音、设置自动朗读，以及使用每条消息上的控件。

## 快速上手

1. 点击顶栏的 **Connections**(连接)，再点击 **Add**(添加)。
2. 点击类型筛选项 **Voice**(声音)，选择服务，将密钥粘贴到 **API key**(API 密钥)。点击 **Connect**。
3. 在 **Found in … — use it for:** 下勾选 **Voice**，然后点击 **Done**。给 Voice 选择模型即开启语音合成。
4. 点击 **Jobs**(分工) 选项卡上 **Voice** 旁边的滑块图标，再点击 **Preview**(试听) 听一段示例。在聊天中点击消息下方的 **More actions**(更多操作)，再点击 **Speak**(朗读)。

## 开启语音合成

为 **Voice** 工作选择模型就会开启语音合成。开启后，Marinara 不会自行朗读任何内容。每条消息的 **More actions** 菜单里会出现 **Speak**，**Auto-play**(自动朗读) 选项也会出现。朗读什么、何时朗读仍由你决定。

1. 点击顶栏的 **Connections**，再打开 **Jobs**(分工) 选项卡。找到 **Voice**。
2. 点击这一行，选择语音模型或语音服务。该行会显示所选内容。
3. 点击行中的滑块图标即可打开声音设置。没有语音账号时，请点行中的 **Add**，或按快速上手的步骤添加。
4. 要关闭语音合成，点击该行并选择 **Turn voice off**(关闭声音)。该行显示 **Off**，应用不再朗读。

语音服务负责生成音频。Marinara 支持以下服务：

- **OpenAI-compatible**：任何沿用 OpenAI TTS 格式的服务器；在 2027 年 1 月 6 日之前，也可以是 OpenAI 本身。
- **OpenRouter**、**Mistral** 和 **NanoGPT**：你已经用于聊天的账号也可以用来朗读。有哪些声音取决于服务和模型。
- **ElevenLabs**：ElevenLabs 语音服务。
- **PocketTTS**：在你自己电脑上运行的免费语音服务器。
- **xAI Voice**：xAI 的语音服务。
- **Built-in model (TTS)**(内置模型)：免费的语音模型。只要电脑带得动，Marinara 会自己下载并运行它。

Marinara 按账号分开保存声音、语速和其他语音设置。不需要账号的 **Local PocketTTS**(本地 PocketTTS) 和 **Built-in model (TTS)** 也各自保存一份。切换回去时会恢复先前的设置。还没设置过的服务使用默认值。

请求经由 Marinara 自己的服务器发出。你的 API 密钥加密保存在服务器上。保存之后，输入框只显示最后四个字符，完整的密钥不会回传到你的浏览器。

<a id="use-an-audio-connection"></a><a id="use-a-voice-model-from-an-account"></a>

### 使用账号中的语音模型

如果你已经添加带语音模型的账号（见[支持的 AI 服务商](../connections/providers-reference.md#audio)），就不用重新填写账号信息。该账号的语音模型会出现在 **Voice** 选择器中。

1. 在 **Jobs** 选项卡上点击 **Voice** 并选择模型。
2. 点击该行的滑块图标，选择声音及其他设置。

Marinara 使用该账号的地址、密钥、模型和 **Request timeout (seconds)**(请求超时，单位为秒)，声音设置中不会显示这些字段。密钥留在账号内，既不会复制到声音设置里，也不会发送到浏览器。账号变更立即生效，例如更换密钥。

声音、语速和其他语音设置按账号保存。同类型的两个账号不会共用设置。

如果所选账号被删除或无法使用，该行显示 **The voice account is missing**(缺少语音账号)。在你选择另一个语音模型前不会朗读。Marinara 不会自行切换。

<a id="set-the-address-key-and-model"></a>

## 设置地址、密钥和模型

**Add account** 窗口只要求填写密钥或地址。之后要修改，请点击 **Connections** 中账号行上的 **⋯**，再点击 **Edit account**。

1. 检查 **Address**(地址)。对地址固定的服务，它在 **More options**(更多选项) 里。每项服务都会填入默认地址，见下表。仅在使用代理或自建服务器时修改。**OpenAI-compatible** 的地址可以是服务器的 `/v1` 地址，也可以是以 `/audio/speech` 结尾的完整语音 URL。
2. 检查 **API key**。已保存的密钥会显示最后四个字符。要更换，点击 **Replace**(替换)，粘贴新的密钥。
3. 选择模型，或输入服务支持的其他模型 ID。

| 语音服务 | 默认 Address | 默认模型 | 默认声音 |
| --- | --- | --- | --- |
| OpenAI-compatible | `https://api.openai.com/v1` | `tts-1` | `alloy` |
| ElevenLabs | `https://api.elevenlabs.io` | `eleven_multilingual_v2` | 无，必须自己选一个 |
| PocketTTS | `http://localhost:8000` | `pocket-tts` | `alba` |
| xAI Voice | `https://api.x.ai/v1` | `grok-tts` | `eve` |

> **注意：** OpenAI 将于 2027 年 1 月 6 日停用 `tts-1`、`tts-1-hd` 和 `gpt-4o-mini-tts`，并且没有为这种格式提供其他模型。如果你直接用 OpenAI 朗读，请在此之前换一个语音服务。你自己的服务器不受影响，可以继续使用 `tts-1` 这个名称。参见 [OpenAI 的停用日期](https://developers.openai.com/api/docs/deprecations)。

选择 **ElevenLabs** 时，**Model** 列表会加载你的账号可用的语音合成模型。选一个普通的语音合成模型。ID 里带 `ttv` 的是声音设计模型，无法朗读文字。选了这种模型，播放会失败，并报错提示改用语音合成模型。

### PocketTTS

PocketTTS 并非 Marinara 内置。单独安装[官方 PocketTTS 服务器](https://github.com/kyutai-labs/pocket-tts)，再用 `uvx pocket-tts serve` 启动。Marinara 不会代为下载或管理它。官方服务器使用 `http://localhost:8000`。除非你改了主机或端口，否则 **Address** 保持这个值。Marinara 会检测官方的 multipart `/tts` API。[OpenAI 兼容 PocketTTS 包装服务器](https://github.com/teddybear082/pocket-tts-openai_streaming_server)的自定义 URL 仍然可用。

<a id="your-own-speech-server"></a>

### 你自己的语音服务器

如果你自己运行一个接受 OpenAI 语音格式的语音服务器，例如 Kokoro 或 AllTalk，就用 **Own speech server**(自有语音服务器)。Marinara 不会安装或启动它。

1. 点击顶栏的 **Connections**，再点击 **Add**。
2. 点击类型筛选项 **Voice**，再点击 **Own speech server**。它带有 **Self-hosted**(自托管) 标签。
3. 在 **Server address**(服务器地址) 里填写地址。可以是服务器的 `/v1` 地址，例如 `http://localhost:8880/v1`，也可以是以 `/audio/speech` 结尾的完整语音 URL。
4. 如果服务器需要密钥，就把它粘贴到 **API key (optional)**(API 密钥，可选)。点击 **Connect**。
5. 在 **Found in … — use it for:** 下勾选 **Voice**，然后点击 **Done**。

以 `/audio/speech` 结尾的地址会按你填写的原样用于语音。其他地址会在路径后面加上 `/audio/speech`。查询字符串，例如 `?api-version=2`，会保留在每个请求上。声音列表和模型列表都来自同一个服务器。

如果没有成功：提示“TTS provider unreachable”的错误，说明 Marinara 连不上服务器。检查服务器是否在运行，以及 **Server address** 里的主机和端口是否正确。

<a id="request-timeout"></a>

### 请求超时

在 **Voice settings**(声音设置) 的 **More**(更多) 下调高 **Request timeout (seconds)**。点击 **Jobs** 选项卡上 **Voice** 旁边的滑块图标即可打开该窗口。Marinara 默认最多等待每句朗读 60 秒。本地服务器可能需要更长时间，尤其是在笔记本电脑上。可设置为 10 至 3,600 秒。

Audio 账号在 **Edit model** 和 **Voice settings** 窗口中均有自己的 **Request timeout (seconds)**，位于 **Default voice** 下方。通过该账号朗读的聊天会使用这个时限，包括为 **Voice** 工作选用此账号的聊天。**Voice settings** 中的时限适用于该窗口发出的朗读，包括 **Preview**。若朗读超时，错误消息会列出等待时长和要调整的设置。

## 选择声音

所有发言者均使用 **Shared voice**，为角色或用户角色指定声音后才会改用各自的声音。这两项都在 **Voice settings** 的 **Who speaks**(谁在说话) 部分。

<a id="one-voice-for-all"></a>

### 所有角色共用一个声音

在 **Shared voice**(共用声音) 中选择声音。要加载语音服务的声音列表，点击 **Refresh voices from provider**(从服务商刷新声音列表)，即圆形箭头图标。连接之前，会显示一份简短的内置列表，让输入框不至于是空的。ElevenLabs 没有内置列表。如果 ElevenLabs、NanoGPT、OpenRouter 或 Mistral 返回错误，Marinara 会显示该错误。

有些 OpenRouter 模型（例如 Fish S3 Pro）没有声音列表。这时 Marinara 不会指定声音，模型会用自己的声音朗读。

官方 PocketTTS 服务器没有声音列表端点，因此 Marinara 显示它的内置声音，并在列表旁保留一个文本框，可以填写其他内置名称或受支持的声音 URL。兼容的包装服务器可以返回自己的列表，并接受自定义 ID 或路径。

选择 **ElevenLabs** 时必须选一个声音。Marinara 会加载账号的整个声音库：个人声音、工作区声音、收藏声音和默认声音。选择器带搜索框，并显示已加载的声音数量。它初始显示“Select an ElevenLabs voice”，在你选中一个真正的声音之前无法播放。

如果没有加载到任何 ElevenLabs 声音，每个选择声音的地方都会改为显示一个语音 ID 输入框。缺少 API 密钥、请求失败或账号里没有声音时会出现这种情况。语音 ID 是 ElevenLabs 给每个声音分配的代码。要查找它，在 ElevenLabs 网站上打开 **My Voices**(我的声音)，点击某个声音的三点图标，再点击 **Copy voice ID**(复制语音 ID)。

> **注意：** ElevenLabs 的默认声音（Default voices） 将于 2026 年 12 月 31 日停用。如果你保存了其中一个，请在此之前换一个声音。Marinara 不会更改已保存的声音。ElevenLabs 在 [What are Default voices?](https://elevenlabs.io/docs/help-center/product/voices/my-voices/what-are-default-voices) 中列出了默认声音和建议的替代声音。

### 按角色或用户角色单独选择

1. 在 **Character and persona voices**(角色与用户角色声音) 里点击 **Add voice**(添加声音)。
2. 在左边的列表里选一个角色或用户角色，在右边的列表里选一个声音。
3. 每个角色或用户角色重复一次。

也可以在 **Character editor** 的 **Voice** 区域中设置角色声音。这项设置与 **Voice settings** 修改的是同一个条目。角色共用声音时，该区域会显示 **All characters share one voice right now.**。点击 **Use a voice per character** 后选择声音。点击 **Open Text to speech settings** 可打开 **Voice settings**。**Character and persona voices** 中的 **Refresh** 会重新加载声音列表。请先创建角色或用户角色。一个都没有时，按钮显示 **Create character**(创建角色)。

没有单独配声的角色会使用名字匹配的角色卡的声音，比如 AU 副本对应的原版卡。否则就使用共用声音。参见[创建和编辑角色](../characters/creating-and-editing-characters.md)。

以聊天中某个角色或你的用户角色的名字加冒号开头的一行，例如 `Lilya: I was hoping you'd stop by!`，会用该角色的声音朗读，名字和冒号不会读出来。角色的 **Convo display name**(对话显示名称) 也是如此。

### 旁白声音

旁白是不属于任何单个角色的文字，比如场景描写或游戏主持人的台词。

1. 在 **Narrator voice**(旁白声音) 里开启 **Use separate narrator voice**(使用单独的旁白声音)。
2. 将 **Narrator source**(旁白来源) 保持为 **Same as character voices**(与角色声音相同)，或为旁白选择另一个语音模型。
3. 选一个声音。

在 Roleplay(角色扮演) 和 Conversation(对话模式) 消息中，某一行的说话人是 Narrator、GM、Game Master 或 System 时，就会使用这个声音；**Roleplay speaker extractor**(Roleplay 说话人提取器) 从对白中分离出的旁白，以及 Game mode(游戏模式) 里没有指明说话人的旁白，也会使用它。使用 ElevenLabs 时，请在这里选一个旁白声音。留空的话，只有设置了全局声音，旁白才会退回使用全局声音。

**Narrator source** 列出你的 Audio 账号中的语音模型和 **Voice** 选择器中标有 **This device**(本设备) 的语音服务，例如 **Local PocketTTS**(本地 PocketTTS)，以及下载内置语音模型后出现的 **Built-in model (TTS)**(内置模型)。之后旁白会通过这个来源和在它下方选择的声音朗读，而角色和用户角色仍使用主语音模型。例如，可以让内置模型免费朗读旁白，同时由 ElevenLabs 朗读对白。声音留空时，旁白使用该来源的默认声音。ElevenLabs 没有自己的默认声音，因此使用 ElevenLabs 时，请在这里选一个声音，或在它的模型上设置 **Default voice**。如果都没有，旁白会退回使用角色声音的模型。

如果该账号被删除，或该来源不再提供（例如删除内置模型之后），旁白会退回使用角色声音的模型和旁白声音。在你选择另一个来源之前，**Voice settings** 会在 **Narrator source** 下方提示这一情况。

<a id="random-npc-voices"></a>

### 随机 NPC 声音

这项设置会从你勾选的声音中，为 Game mode 追踪的次要游戏角色分配声音。在 Conversation 里没有效果。在 Roleplay 里，只有开启 **Roleplay speaker extractor** 时才起作用，而且只用于没有指定声音的说话人。

1. 在 **Random NPC voices**(随机 NPC 声音) 里开启 **Choose voices for random NPCs**(为随机 NPC 选择语音)。Marinara 会勾选已知为男声或女声的声音。
2. 在 **Voices for male NPCs**(男性 NPC 语音) 和 **Voices for female NPCs**(女性 NPC 语音) 里，勾选所有可供 NPC(玩家之外的角色) 使用的声音。如果没有加载到 ElevenLabs 声音，在那里输入语音 ID，然后点击 **Add voice ID**(添加语音 ID)。

每个列表最前面是已知属于相应性别的声音。性别未知的声音排在后面，一开始没有勾选。你自己克隆或设计的声音往往就在其中。这样的声音可以在两个列表里都勾选。如果没有任何声音已知属于某个性别，对应的列表就会显示所有声音，而且一开始全部勾选。

被追踪的 NPC 如果没有单独配声，会从对应的列表里得到一个固定的选择，并在整个会话中保持不变。已指定声音的 NPC 保留那个声音。性别不明确的 NPC 从两个列表里挑选。

想自己为某一个 NPC 选声音，就在冒险日志里使用这个 NPC 所在的那一行。参见 [NPC 声音](../game/party-and-npcs.md#npc-voices)。

## 音频格式和语速

**Audio format**(音频格式) 可以选 **MP3**(默认)、**WAV** 或 **PCM (converted to WAV for playback)**(播放时转换为 WAV)。本地服务器生成不了 MP3 时，就用 WAV 或 PCM。选择 ElevenLabs 时这个控件会隐藏，它始终使用 MP3。选择 xAI Voice 时控件会显示，但不起作用，因为 xAI 始终返回 MP3。如果 OpenRouter 或 Mistral 的模型生成不了你选的格式，Marinara 会改为请求它能生成的格式。

**Speed**(语速) 滑块的范围随 Source 而定：

| Source | 范围 |
| --- | --- |
| OpenAI-compatible | 0.25 到 4.0 倍 |
| PocketTTS | 兼容包装服务器上为 0.25 到 4.0。官方服务器自行控制语速。 |
| ElevenLabs | 0.7 到 1.2 倍。Eleven v3 和 v4 模型没有语速设置，因此滑块不可用。 |
| xAI Voice | 0.7 到 1.5 倍 |
| OpenRouter | 取决于模型。对于没有语速设置的模型，滑块不起作用。 |
| Mistral | Mistral 没有语速设置，因此滑块不起作用。 |

已保存的语速超出范围时，会被收到最接近的允许值。ElevenLabs 还多出两个控件：**Language**(语言)（强制指定一种语言，或保持 **Auto detect**(自动检测)）和 **Stability**(稳定性)（从更有表现力到更稳定一致）。

## 自动朗读

每个 **Auto-play** 开关控制一种新消息是否在生成后立即朗读。所有开关都要求为 **Voice** 工作选好模型，默认关闭。

- **Roleplay messages**(Roleplay 消息)：新的 Roleplay 回复。
- **Conversation messages**(Conversation 消息)：新的 Conversation 回复。
- **Game narration**(Game 旁白)：新的 Game mode 旁白和战斗台词。
- **Progressive playback**(渐进播放)：一条回复有多行时，第一行出来就开始播放，不必等整条回复。
- **Only read dialogues**(只朗读对白)：只朗读带引号或带标记的对白，跳过纯叙述。

自动朗读只在最新一条回复生成完毕时触发一次。重新打开聊天或滚动聊天时，不会重读旧消息。

在 Roleplay 中，主回复一保存就开始准备语音。如果开启的智能体会改写回复，例如 Prose Guardian，Marinara 会等待最终文本。

### Roleplay 的音效提示

自动朗读或 **Speak** 朗读 Roleplay 回复时，**Sound cues**(音效提示) 里的每段音效都会在角色写下它的位置播放，也就是两句台词之间。中间夹着音效的一行会分成两段朗读，音效在两段之间播放。下一行不会等音效播完。

- 如果某段音效还在生成，朗读会等它，最多等 20 秒。如果生成失败，朗读会跳过它继续。
- 开启 **Only read dialogues** 时，不被朗读的叙述里的音效，会在下一句台词之前播放。
- 较早的回复没有保存音效的位置，所以 **Speak** 朗读它们时不带音效。

没有朗读这条回复时，每段音效一准备好就会播放。

<a id="whispers-to-your-persona"></a>

### 发给用户角色的悄悄话

自动朗读或 **Speak** 朗读 Roleplay 回复时，发给你用户角色的[悄悄话](../roleplay/commands.md#whispers-and-secrets)会在角色写下它的位置朗读，用的是发送这条回复的角色的声音。如果一条回复里只有发给你用户角色的悄悄话，也会朗读。

- 声音会收到低声耳语的提示。实际效果取决于语音模型，有些模型会忽略这个提示。
- 开启 **Only read dialogues** 时，没有引号的悄悄话会整段朗读。
- **Roleplay speaker extractor** 不会收到悄悄话。不过，悄悄话在 **Voice script & takes**(朗读台词与录音) 里仍有自己的一行，可以在那里编辑。
- 发给角色的悄悄话绝不会被朗读，即使你选择了 **Reveal a secret**(揭示秘密) 也一样。

### 文本过滤和情绪提示

这些过滤选项同时适用于手动朗读和自动朗读，包括 Game 旁白和 Roleplay 说话人提取。默认跳过代码块、emoji 和贴纸，另外两项默认关闭。

- **Skip text inside HTML and custom tags**(跳过 HTML 及自定义标签内的文字)：移除被标签包围的文字，例如隐藏的 `<simulation>...</simulation>` 块。用于选择声音的说话人标签会保留。
- **Skip fenced code blocks**(跳过围栏代码块)。
- **Skip text inside square brackets**(跳过方括号内的文字)。
- **Skip emojis and stickers**(跳过 emoji 和贴纸)：去掉 emoji、`:wave:` 这样的 emoji 短代码和贴纸。只有 emoji 或贴纸的消息不会被朗读。

开启 **Roleplay speaker extractor** 后，会显示 **Enable emotion indicators**(启用情绪提示)。它会添加朗读提示，不改动对白的字词。启用情绪提示后，即使开启了 **Skip text inside square brackets**，方括号里的文字也会发送给语音服务，其中可能包含备注。要让方括号里的备注不被朗读，就关闭情绪提示，并保持跳过选项开启。较长的一行被拆开时，`[Low, steady voice, restrained urgency]` 这样的朗读提示会保持完整。已知的说话人和场景标签仍会移除。每条提示怎么用，由语音模型决定。如果 **Voice** 工作选有模型，且 **Game narration** 和情绪提示都开启时，Game 的场景、队伍和战斗对白也可以带有朗读提示。

## 朗读单条消息

为 **Voice** 工作选好模型后，每条角色消息或旁白的 **More actions** 菜单里都会显示 **Speak**(喇叭图标)。

- 点击 **Speak** 朗读这条消息。获取音频期间，按钮会显示加载状态。
- 开启 **Roleplay speaker extractor** 时，在 Roleplay 回复上点击 **Speak**，会先让提取器判断每一行由谁说出，除非自动朗读已经判断过。这会多发一次请求，等待期间按钮会显示加载状态。
- 播放时再点一次即可停止。提示文字是 **Stop speaking**。
- 没有可朗读文字的消息（比如只有一张图片，或者开启 **Skip emojis and stickers** 时只有 emoji 和贴纸）会显示 **No dialogue to speak**，并保持禁用。开启 **Roleplay speaker extractor** 时，只有 emoji 或贴纸的 Roleplay 回复上的 **Speak** 仍然可用，但不会朗读任何内容。

在 Roleplay 中，**More actions** 菜单里的 **Voice controls**(语音控件，耳机图标) 有更多按钮。消息朗读时，会出现 **Pause speaking**(暂停朗读)、**Resume speaking**(继续朗读) 和 **Restart speaking**(重新朗读)。那里还有 **Line volume**(单条音量) 滑块，范围是 0% 到 100%，默认 50。它与 Game mode 的混音器和 Conversation 的通话音量相互独立。

如果没有成功，见[故障排查](#troubleshooting)。

## 缓存的音频片段

Marinara 会把生成的音频保存在你的浏览器里，同一句话不会生成两次。**Voice settings** 中的 **Cached clips**(缓存片段) 部分实时显示数量和总大小。点击 **Export cached TTS clips**(导出缓存的 TTS 片段)（下载图标），可以把每个缓存片段保存为独立的音频文件。缓存会自动清理最旧的片段。在 Roleplay 中，消息 **Voice controls** 里的 **Clear cached voice**(清除缓存的语音) 会删除那条消息的片段。没有清空整个缓存的按钮。要清空整个缓存，就清除浏览器数据。

## TTS 在各个聊天模式里

- **Roleplay** 使用 **Roleplay messages** 开关和 **Speak** 控件。参见 [Roleplay 模式：入门](../roleplay/getting-started.md)。
- **Conversation** 使用 **Conversation messages** 开关和 **Speak**，没有 **Voice controls**。音频通话见 [Conversation 音频和视频通话](../conversation/calls.md)。
- **Game mode** 使用 **Game narration** 开关。它的混音器在 **Master**、**Music**、**Sound effects** 和 **Ambient** 旁边有一个 **TTS** 通道。这个通道设置游戏语音的音量，初始值是 100%。参见[游戏的控件](../game/getting-started.md#the-games-controls)。

### Phonetic name(通话中的读音)

如果声音念错了角色或用户角色的名字，就添加一个 **Phonetic name**(读音名)，填上它应该怎么念。在 **Character editor** 里，它在 **Voice** 区域上。在 **Persona editor**(用户角色编辑器) 里，它和基本信息字段放在一起。读音名只在 Conversation 的音频和视频通话，以及 **Voice** 区域的 **Preview** 中使用。**Speak**、自动朗读和 Game mode 旁白都会忽略它。

<a id="troubleshooting"></a>

## 故障排查

- **没有朗读**：确认 **Jobs** 选项卡上的 **Voice** 没有列在 **Off** 下；如果在，先给它选择模型。然后检查对应的 **Auto-play** 开关，或点击消息下方的 **Speak**。
- 如果该行显示 **The voice account is missing**，请选择其他语音模型。参见[使用账号中的语音模型](#use-a-voice-model-from-an-account)。
- 确认 **Voice** 行选有模型且密钥有效，然后点击 **Refresh voices from provider**。官方 PocketTTS 服务器使用 Marinara 的内置列表。如果使用兼容的 PocketTTS 包装服务器，确认 `<Address>/v1/voices` 有响应。使用 ElevenLabs 时，可以改为输入语音 ID。见[所有角色共用一个声音](#one-voice-for-all)。
- **ElevenLabs 不出声**：选一个真正的声音，而不是“Select an ElevenLabs voice”占位项。确认 **Model** 是语音合成模型，而不是 ID 里带 `ttv` 的声音设计模型。
- **报错说 ElevenLabs 声音已不可用或 ID 有误**：ElevenLabs 没有这个声音。换一个声音，或检查你输入的 ID。
- **某一句中断并提示“No audio after 60 s”**：语音服务器需要更多时间。在错误消息指明的位置调高 **Request timeout (seconds)**。见[请求超时](#request-timeout)。
- **本地地址上的自建服务器被拦截**：在 `.env` 里开启 `TTS_LOCAL_URLS_ENABLED`。它允许 Marinara 访问 ElevenLabs 风格服务器的本地地址或内网地址。PocketTTS 和 OpenAI 兼容服务器（例如 **Own speech server**）不需要它。参见[服务器配置参考](../CONFIGURATION.md)。
- **快速测试**：点击 **Voice settings** 中的 **Preview**，试听当前设置下的短样本。

<a id="reference-music-sound-effects-and-gacha-forge"></a>
<a id="game-music-and-sound-effects-on-a-compatible-audio-server"></a>

## 音乐和音效

音乐和音效生成使用单独的 **Music & sound effects**(音乐与音效) 账号，不使用 **Voice** 工作。设置方法（包括自有兼容音频服务器）见[生成音乐和音效](music.md#generate-music-and-sound-effects)。

<a id="gacha-forge-dialogue-and-audio"></a>

### Gacha Forge 对白与音频

Gacha Forge 使用 **Voice** 工作选中的账号和其中为角色分配的声音。

- 开启 **Read character dialogue**(朗读角色对白)，就会朗读已分配声音的导入角色的对白。这个开关在新世界设置的 **Lore**(世界设定) 步骤里；已有世界则在 Gacha Forge 自己的世界设置里。没有 Engine 角色 ID 的生成单位、NPC 和没有声音的角色都保持静音，除非你在世界设置里把旁边的 **Voice other characters**(朗读其他角色，默认关闭) 也开启。那时会使用[随机 NPC 声音](#random-npc-voices)里的声音。旁白和想法从不朗读。Gacha Forge 绝不会仅因为名字相同，就给某个单位使用另一个角色的声音。
- 只要 **Voice** 工作的设置不是 **Off**，即可使用所选的 Audio 账号。
- Game 自带的音乐和音效不需要生成账号。要创作新曲目，在 Gacha Forge 里开启 **Generate music and sound effects**(生成音乐和音效)，并在 **Audio connection**(音频连接) 下选择一个 Music & sound effects 账号。该字段在开启生成后才会出现。主页、战斗、首领战、故事场景和角色故事的曲目在首次需要时生成，之后重复使用。这些请求使用你的服务账号。见[生成音乐和音效](music.md#generate-music-and-sound-effects)。
- 右上角的静音按钮会同时静音音乐、对白和音效。Gacha Forge 的视觉设置里有这三者各自的音量控制（可以调到零），以及自动播放的暂停时长（默认 **3 秒**，在文字显示完毕且语音对白结束之后开始）。选项仍然等待玩家选择。离开场景时，语音对白会被取消。离开世界会停止它的音频。

## 相关指南

- [Conversation 音频和视频通话](../conversation/calls.md)
- 适用于 2D 和 3D 虚拟形象的[配合语音合成的口型同步](../agents/avatars.md#lip-sync-with-text-to-speech)
- [Roleplay 模式：入门](../roleplay/getting-started.md)
- [Game mode：入门](../game/getting-started.md)
- [支持的 AI 服务商](../connections/providers-reference.md)
- [创建和编辑角色](../characters/creating-and-editing-characters.md)
- [服务器配置参考](../CONFIGURATION.md)
