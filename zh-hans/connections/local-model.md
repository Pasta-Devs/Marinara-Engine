# 内置模型设置

**Built-in model**(内置模型) 是一个由 Marinara 下载、在你自己的电脑上运行的小型 AI 模型。它不需要 API 密钥，也不需要在线账号，任何数据都不会离开你的电脑。

它很小，所以适合后台辅助工作：追踪器智能体（负责记录故事细节的辅助功能）、Game Mode(游戏模式) 场景效果、世界书嵌入和判定检查。它太弱，做不好角色扮演，也做不好 Professor Mari 的编辑。这些工作请改用更强的账号。见[连接 AI 服务商](connecting-to-a-provider.md)。

在 **Connections**(连接) 面板的 **Built-in**(内置) 选项卡中，可以在 **On this device**(本设备上) 下方找到它，那里还列有 Marinara 能在此设备上运行的其他模型：**Built-in decision model**(内置决策模型)、**Built-in model (embeddings)**(内置模型（嵌入）)、内置语音和听写模型。如果那里没有 **Built-in model**，说明你装的是“Lite”版，这是去掉了本地运行时的精简构建。

## 下载内置模型

开始之前，确认有足够的空闲磁盘空间和内存（RAM）来放这个模型。具体大小见下表。

1. 点击顶栏里的 **Connections**，再点击 **Built-in** 选项卡。
2. 点击 **Built-in model**。它显示 **Not downloaded**(未下载)。模型页面随即打开。
3. 点击 **Runtime settings**(运行时设置)。一个标题为 **Built-in model** 的窗口会打开。
4. 在 **Which model?**(用哪个模型？) 下面选一个模型。**Gemma 4 E2B — Q8 (Best Quality)** 带有 **Recommended**(推荐) 标记。电脑内存不多的话，选 **Q4_K_M**。它大约需要 3.4 GB 内存，而不是 5.4 GB。
5. 点击底部的 **Download** 按钮。按钮上会显示模型大小，例如 **Download 5.0 GB**。
6. 等待完成。窗口会显示三个步骤：**Install runtime**(安装运行时)、**Download model**(下载模型) 和 **Start and test**(启动并测试)。运行时是负责运行模型的那个程序。缺少运行时时，Marinara 会先安装它。
7. 窗口显示模型名称、旁边有个绿点时，点击 **Test**(测试)。一个标题为 **Local test message**(本地测试消息) 的框会显示 **Succeeded**，以及回复用了多长时间。
8. 点击 **Done**(完成)。

**Built-in model** 这一行现在会显示状态，例如 **Running**(运行中)，以及它负责的工作。收到提示时，先彻底重启 Marinara，再使用模型。

要跳过窗口直接下载，点击 **Built-in model** 这一行的 **Download**，或模型页面上的 **Download now**(立即下载)。Marinara 会下载较小的预设（Q4_K_M，Apple Silicon 上则为 4-bit MLX）。

如果没有成功：

- **Sidecar runtime install is disabled**(错误消息)。安装运行时属于受保护操作。见[允许安装运行时](#allow-runtime-installs)。
- **Local runtime failed to start.** 见[故障排查](#troubleshooting)。
- **Download failed.** 窗口会显示错误。检查网络连接和空闲磁盘空间，然后再点一次下载按钮。

还没有账号时，空白的 **Connections** 面板会问 **Where do your models come from?**(模型来自哪里？)。其中的 **Built-in model** 按钮会打开同一个页面。

### 精选预设

窗口提供 Gemma 4 E2B 的两个现成预设，这是 Google 的一个小模型。Apple Silicon 电脑拿到的是 MLX 版本，而不是 GGUF 文件。GGUF 和 MLX 是本地模型的两种文件格式。下面的大小就是窗口里显示的数字（单位是 GB，1 GB 为 1024 × 1024 × 1024 字节）。

| 预设 | 下载体积 | 运行时内存占用 |
| --- | --- | --- |
| Q8 (Best Quality) | 5.0 GB | 5.4 GB |
| Q4_K_M (Smaller, Faster) | 3.0 GB | 3.4 GB |

Apple Silicon 上改为显示两个 MLX 预设：

| 预设 | 下载体积 | 运行时内存占用 |
| --- | --- | --- |
| 8-bit MLX (Best Quality) | 5.5 GB | 7.0 GB |
| 4-bit MLX (Smaller, Faster) | 3.4 GB | 4.5 GB |

磁盘上同一时间只保留一个内置模型。选另一个模型会替换掉原来那个。以后想换，打开模型页面，点击 **Runtime settings**，再在 **Built-in model** 窗口里点击 **Change model**(更换模型)。在模型页面上，**Model**(模型) 旁边的按钮（**Q8** 和 **Q4**，附带大小）可以在预设之间切换，切换前会先请你确认下载大小。

### 使用自己的模型

在 **Your own model**(你自己的模型) 下面，可以使用来自 Hugging Face(一个公开的模型分享站) 的 GGUF 模型，或者运行 Marinara 的那台电脑上的文件。

1. 点击 **Your own model**，然后选一个选项卡：**Hugging Face** 或 **File on the server**(服务器上的文件)。
2. 在 **Hugging Face** 选项卡里，按 `owner/repo` 格式输入仓库名，然后点击 **Find files**(查找文件)。从列表里选一个文件。
3. 在 **File on the server** 选项卡里，输入 `.gguf` 文件的完整路径。Marinara 直接在原位置使用这个文件，不会复制它。
4. 点击底部的按钮：**Download**；如果是服务器上的文件，就点 **Use this file**(使用此文件)。

在 Apple Silicon 上，**Find files** 显示为 **Validate repo**(验证仓库)，而且仓库必须是原生 MLX 格式。服务器上的 GGUF 文件在那里照样能用，走的是 llama.cpp 而不是 MLX。

## 把内置模型用于辅助工作

下载完成后，点击 **Built-in** 选项卡上的 **Built-in model**。它的页面会显示状态、内存占用和 **Used by**(使用者)，还有这些控件：

| 控件 | 作用 |
| --- | --- |
| **Use for tracker agents (roleplay)**(用于追踪器智能体，角色扮演) | 为追踪器智能体运行模型。默认关闭。 |
| **Use for game scene analysis**(用于游戏场景分析) | 为 Game Mode 的场景效果运行它，比如背景、音乐和天气。默认开启。 |
| **Use the built-in model for all tracker agents**(所有追踪器智能体都使用内置模型) | 把所有内置追踪器智能体都指向这个模型。它不会把智能体开启。 |

两个开关都关时，模型不会自己启动。开启其中一个，或者有聊天或工作用到它时，它才会启动。如果 15 分钟没有任何功能用到它，Marinara 会把它卸载，直到再次需要时才加载。这个时间可以用页面上的 **When unused**(闲置时) 更改。启用智能体的方法见[记忆功能与聊天摘要](../agents/memory.md)。

在 Game Mode 的设置里，**Scene effects model**(场景效果模型) 可以使用内置模型。见 [Game Mode：入门](../game/getting-started.md)。

### 世界书嵌入

嵌入是一组数字，让世界书或记忆功能能按意思搜索。使用独立的 **Built-in model (embeddings)** 来生成嵌入。见[使用内置嵌入模型](#use-the-built-in-embedding-model)。

内置模型本身也能生成嵌入。在世界书的 **Semantic search (embeddings)**(语义搜索（嵌入）) 面板中，将来源选为 **Built-in model**。在运行时设置中把 **Embedding endpoint**(嵌入端点) 设为 **Mean**(均值)，并先开启 **Use for tracker agents (roleplay)** 或 **Use for game scene analysis**，否则请求会失败。这条路径需要 GGUF 运行时，所以在 Apple Silicon 的 MLX 上不可用。见[世界书的语义搜索](../lorebooks/semantic-search.md)。

### Decision 模型

也可以把内置模型选为你的 Decision 模型。见[使用内置模型](decision-models.md#use-the-built-in-model)。要使用与它并行运行的专用决策模型，见[安装内置决策模型](#install-the-built-in-decision-model)。

### 聊天模型

要用内置模型聊天：

1. 打开一个 Conversation 或 Roleplay 聊天，点击聊天输入框里的模型按钮（链接图标）。
2. 在 **Model for this chat**(此聊天的模型) 里选 **Built-in model**。它在列表最下面。如果模型还没有下载，选中它会打开设置界面。
3. 发一条消息。这个模型很小，回复可能又慢又短、质量偏低。

<a id="use-the-built-in-embedding-model"></a>

## 使用内置嵌入模型

**Built-in model (embeddings)** 是一个独立的嵌入模型，由 Marinara 在你自己的电脑上运行，无需账号。它用于世界书语义搜索和记忆功能。它通过内置模型安装的 llama.cpp 程序运行，因此要先下载内置模型。

1. 点击顶栏里的 **Connections**，再点击 **Built-in** 选项卡。
2. 点击 **Built-in model**，再向下滚动到 **Built-in model (embeddings)**。
3. 在 **Model** 中选择一个模型。
4. 点击带有模型名称和大小的 **Download**，然后确认。窗口会列出下载大小、内存占用和许可证。
5. 点击 **Use for Embeddings**(用于嵌入)，将它设为 **Embeddings**(嵌入) 工作使用的模型。

| 模型 | 下载体积 | 适合 |
| --- | --- | --- |
| Qwen3-Embedding-0.6B（**Recommended**） | 0.64 GB | 最佳文本效果，长文本 |
| EmbeddingGemma-300M | 0.33 GB | 配置较低的电脑，较短文本 |
| Nemotron-3.5-Embed-1B | 2.06 GB | 文本和图片 |

Nemotron-3.5-Embed-1B 还能读取图片。将它用作 **Embeddings** 模型时，[知识检索](../agents/knowledge-sources.md#search-files-by-page)可按画面内容查找 PDF 页面，[按含义匹配资源](../game/game-assets.md#match-assets-by-meaning)会查看背景图片，[背景复用](../media/illustrator-agent.md#check-pictures-with-a-decision-model)会查看图库图片。它需要更多内存（工作时约 3.6 GB），在处理器上读取一张图片大约需要 10 到 15 秒，在显卡上更快。如果电脑还没有决策模型使用的新版 llama.cpp 程序，下载时也会一并获取。它不支持波兰语。

**Runs on**(运行设备) 可选 **Graphics card**(显卡)（默认值，无法使用时退回处理器）或 **Processor only**(仅处理器)。**Remove files**(移除文件) 会停止模型并删除其文件。

可以安全地切换模型：Marinara 从不混用两个模型的向量。切换后，重新向量化世界书和记忆。文件页面、资源匹配和背景图片所需的向量会自动重新生成。账号上的嵌入设置见[嵌入](providers-reference.md#embeddings)。

<a id="install-the-built-in-decision-model"></a>

## 安装内置决策模型

**Built-in decision model** 是一个专用决策模型，由 Marinara 下载到电脑上，与内置模型并行运行。任何数据都不会离开电脑。除了聊天模型占用的内存，决策模型还需要额外的内存。选择安装哪个模型，见[选择内置决策模型](decision-models.md#which-built-in-decision-model)。

1. 点击顶栏里的 **Connections**，再点击 **Built-in** 选项卡。
2. 点击 **Built-in model**，再向下滚动到 **Built-in model (decisions)**(内置模型（决策）)。在 Lite 安装中，这个页面只显示决策模型。
3. 在 **Model** 列表中选择一个模型。下方会显示说明，然后是 **Answers**(回答类型) 和 **Reads**(读取内容)（见[模型页面列出了什么](decision-models.md#what-a-model-page-lists)）、支持的语言和许可证。
4. 点击带有模型名称和大小的 **Download**。确认大小、硬件检查结果和许可证。在确认之前不会下载任何内容。
5. 点击 **Use for Decision**(用于判定)，或点击 **Jobs**(分工) 选项卡上的 **Decision**(判定)，再选择 **Built-in model (decisions)**。

开始下载之前，Marinara 会检查电脑能否运行模型：系统、处理器支持的功能、显卡及其库，以及可用内存。无法运行的模型仍然留在列表里，标为 **(cannot run here)**(无法在此设备运行)，并说明原因。

模型运行过后，页面还会显示 **On this computer**(在这台电脑上)，列出它在这里处理几轮聊天所需的时间；支持图片或视频片段的模型还会显示处理一张图片、一个片段所需的时间。这些时间来自你自己的电脑，能帮你了解让判定语句查看图片会慢多少。

要切换模型，在列表中选另一个即可。之前下载过的模型标为 **(downloaded)**(已下载)，点击 **Use this model**(使用此模型) 就能切换，无需重新下载。

页面上的其他控件：

- **Turn off**(关闭) 会停止模型并保留文件。**Turn on**(开启) 会重新启动它。
- **Runs on** 用于在有多张 NVIDIA 显卡的电脑上选择显卡。更改后模型会停止，并在新显卡上重新启动。
- **Starts**(启动时机) 默认为 **When an agent first needs it**(在代理首次需要时)，也可选择 **With Marinara**(随 Marinara 启动)。
- **Install from a repository**(从仓库安装) 接受 Hugging Face 上以 `owner/model-name` 表示的决策模型：Open-Jev 检查点、声明自己是决策模型的 GGUF，或 Valen GGUF 资源包。在名称后加上 `:Q8_0` 可以选择 GGUF 的一种大小。点击 **Check**(检查)。Marinara 会读取文件自身的描述，并显示大小和许可证。如果 Marinara 无法验证某个仓库，就会拒绝它并说明原因。然后点击 **Download and install this one**(下载并安装这一个)。
- **Remove files** 会删除模型及其运行时。
- 已安装模型因文件或运行时缺失、过时而无法启动时，会出现 **Reinstall**(重新安装)，这种情况通常发生在更新之后。模型会标为 **Needs reinstall**(需要重新安装)。重新安装会保留已经下载且完整的文件，所以通常只需重新下载运行时。

模型启动后的第一次回答较慢，因此 Marinara 会在加载时先问一个问题预热。预热失败也不会阻止模型启动，只是第一次正式提问时要多等一会儿。如果模型刚启动就停止，页面会说明原因，例如处理器缺少模型需要的某项功能。

## 运行时设置

要打开它们，在模型页面上点击 **Runtime settings**(运行时设置)，或者在 **Built-in model** 窗口里点击 **Settings**(设置)。设置分成四组。下拉菜单和开关改动后立即保存。数字字段要点击 **Apply settings**(应用设置) 才会保存。**Physical batch size**(物理批大小) 和 **Custom GPU layers**(自定义 GPU 层数) 各有自己的 **Apply**(应用) 按钮。

**Speed**(速度)

| 设置项 | 默认值 | 作用 |
| --- | --- | --- |
| **Runtime target**(运行时目标) | Auto detect | Marinara 按哪个显卡系列安装运行时。 |
| **GPU offload**(GPU 卸载) | Auto offload | 有多少计算交给显卡。可选 **Auto offload**(自动卸载)、**CPU only**(仅 CPU) 或 **Custom GPU layers**(1 到 1024)。 |

**Memory**(内存)

| 设置项 | 默认值 | 作用 |
| --- | --- | --- |
| **Context window**(上下文窗口) | 8192 | 模型一次读入多少文本，单位是 Token。至少 512。 |
| **KV cache type**(KV 缓存类型) | f16 | 模型怎样存储它已经读过的内容。可选 f16、q8_0 或 q4_0。后两种占用内存更少，需要支持 Flash Attention。 |

**Replies**(回复)

| 设置项 | 默认值 | 作用 |
| --- | --- | --- |
| **Max response tokens**(最大回复 Token 数) | 4096 | 模型能写的最长回复。至少 64。 |
| **Temperature**(温度) | 0.3 | 回复的随机程度。0 到 2。 |
| **Top P** | 0.95 | 选词时的一种限制。大于 0，最大为 1。 |
| **Top K** | 64 | 选词时的一种限制。0 到 500。 |

**Expert**(专家)

| 设置项 | 默认值 | 作用 |
| --- | --- | --- |
| **Native tool calls**(原生工具调用) | On | 允许模型使用工具。Professor Mari 和自定义智能体需要开启它。 |
| **At once**(并发请求数) | Auto | 模型同时处理多少个请求。每个请求都会在内存中保留自己的上下文副本。内存足够容纳两份时，**Auto**(自动) 选择 2，否则选择 1，并显示选择结果，例如 **Auto (2 now)**(自动（当前为 2）)。也可以选择 1、2、3、4、6 或 8。 |
| **Embedding endpoint** | None | 模型怎样把文本转成数字，供世界书搜索使用。做世界书嵌入时选 **Mean**。 |
| **Physical batch size** | 512 | 每批世界书嵌入处理的文本量。128 到 32768。长条目失败时调大。Gemma 通常用 1024 就行。 |

有些设置因系统而异：

- 在 Windows 和 Linux(x64) 上，**Runtime target** 提供 Auto detect、NVIDIA GPU、AMD GPU、Intel GPU、Vulkan GPU、CPU only 和 System llama-server。其他系统的选项更少。
- 在 Apple Silicon 上，MLX 会自动帮你选加速器。**Runtime target** 和 **GPU offload** 只显示一条说明，**KV cache type**、**Native tool calls**、**Embedding endpoint** 和 **Physical batch size** 都不显示。
- **Max response tokens** 不限制 Game Mode 的场景分析，后者有自己的上限。
- **Expert** 里的 **Diagnostics**(诊断信息) 会显示运行时构建版本、检测到的显卡和上一次的启动命令。

<a id="allow-runtime-installs"></a>

### 允许安装运行时

安装或重装运行时属于受保护操作。Windows 一键安装版会自动为你放行。在 macOS、Linux 和 Docker 上，做下面其中一项，然后重试：

- 在 **Settings → Advanced → Server & Updates → Admin Access**(设置 → 高级 → 服务器与更新 → 管理员访问) 里输入管理员密钥。管理员密钥是用于高风险操作的第二个密码。可以在服务器所在电脑的 **Admin Access** 里生成它，也可以在服务器的 `.env` 文件里把它设为 `ADMIN_SECRET`。见 [Admin Access](../REMOTE_ACCESS.md#admin-access-and-privileged-actions)。
- 在服务器的 `.env` 文件里加上 `SIDECAR_RUNTIME_INSTALL_ENABLED=true`，然后重启 Marinara。`.env` 文件是 Marinara 文件夹里的一个文本文件。见[编辑 .env 文件](../CONFIGURATION.md#edit-the-env-file)。

Marinara 只下载为你当前版本批准的 llama.cpp、MLX 和 uv 版本，并在运行任何内容之前校验每个文件的大小和 SHA-256 校验和。

## 本地语音模型

**Local speech model**(本地语音模型)（在 **Built-in** 选项卡中叫 **Built-in model (dictation)**(内置模型（听写）)）在你自己的电脑上把声音转成文字，用于 Conversation 通话。它是 Whisper 模型，也就是语音转文字模型。它需要 **Calls**(通话) 智能体资源包，可在 **Agents → Agent Organizer**(智能体 → 智能体管理器) 中安装。

1. 点击顶栏里的 **Connections**，再点击 **Built-in** 选项卡。
2. 点击 **Built-in model (dictation)**。
3. 在 **Model** 中选择一个模型。
4. 点击带有模型名称和大小的 **Download**。
5. 等待下载完成。使用 Calls 之前，彻底重启 Marinara。

| 模型 | 下载体积 | 运行时内存占用 |
| --- | --- | --- |
| Whisper Tiny (Multilingual) | 约 180 MB | 约 350 MB |
| Whisper Base (Multilingual) | 约 320 MB | 约 650 MB |

Tiny 最适合手机和旧电脑作为首选。Base 对不清晰的语音识别更准，但启动更慢。在模型页面点击 **Remove files**(删除文件)，即可移除下载的模型。**Jobs** 选项卡中 **Dictation**(听写) 工作的设置里，**Local speech model** 下方也有相同的选项。卸载 Calls 也会移除它。

你的音频不会离开你的电脑，只有文字会发给你的聊天模型。要在通话中使用它，把通话的音频输入设为 Local Whisper。见 [Conversation 音频和视频通话](../conversation/calls.md)。如果改为在 **Dictation** 工作的设置里填写你自己的语音识别服务器，通话就会把你的语音发到那里。见[使用你自己的语音识别服务器](../conversation/calls.md#use-your-own-speech-to-text-server)。

<a id="troubleshooting"></a>

## 故障排查

| 症状 | 解决办法 |
| --- | --- |
| **Sidecar runtime install is disabled**(错误消息)。 | 见[允许安装运行时](#allow-runtime-installs)。 |
| **Local runtime failed to start.** 窗口会显示错误和日志文件路径。模型页面会显示 **Local runtime unavailable**。 | 点击 **Retry startup**(重试启动)。还是不行就点击 **Reinstall runtime**(重新安装运行时)，或者换一个 **Runtime target**。**Continue without local AI**(不使用本地 AI，继续) 会关闭辅助开关，让 Marinara 在没有这个模型的情况下继续工作。 |
| 运行时下载报告文件大小或 SHA-256 不匹配。 | Marinara 已经丢弃了这个文件。更新 Marinara 后再试。如果仍然失败，不要自己打开这个文件，把运行时目标和错误信息报告出来。 |
| 世界书搜索提示本地模型未启用。 | 开启 **Use for tracker agents (roleplay)** 或 **Use for game scene analysis**，然后重新向量化。 |
| Game Mode 横幅显示 **Local scene helper failed to start**。 | 点击横幅里的 **Open Local AI Model**(打开本地 AI 模型)，可以重试、换模型，或者关闭本地场景分析。 |

需要更多帮助，见 [Marinara Engine 故障排查](../TROUBLESHOOTING.md)。

## 相关指南

- [连接 AI 服务商](connecting-to-a-provider.md)
- [Decision 模型](decision-models.md)
- [连接本地或自托管模型](local-self-hosted.md)
- [记忆功能与聊天摘要](../agents/memory.md)
- [Conversation 音频和视频通话](../conversation/calls.md)
- [Game Mode：入门](../game/getting-started.md)
- [世界书的语义搜索](../lorebooks/semantic-search.md)
