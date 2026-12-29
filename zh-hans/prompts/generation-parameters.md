# 生成参数

生成参数是控制模型怎么写每条回复的设置，比如 **Temperature**(温度) 和 **Max output tokens**(最大输出 Token 数)。预设和模型提供默认值，**Chat settings**(聊天设置) 里的 **Advanced parameters**(高级参数) 一节可以为单个聊天覆盖这些值。默认值在日常聊天和角色扮演里都够用，所以只有想解决某个具体问题时才去改。

## 在哪里找到它们

| 内容 | 位置 |
| --- | --- |
| 预设的起始值 | **Presets**(预设)，打开一个预设，**Parameters**(参数) 选项卡 |
| 模型上保存的值 | **Connections**(连接)，打开该模型，**Default chat parameters**(默认聊天参数) 一节 |
| 单个聊天的覆盖值 | **Chat settings**，**Advanced parameters** 一节 |

预设不设置上下文或输出 Token 上限。上下文窗口在 **Connections** 里设置，输出上限在 **Connections** 或 **Advanced parameters** 里设置。旧版预设文件仍可加载，但其中保存的 Token 上限会被忽略。内置的 **Marinara's Universal Preset**(Marinara 通用预设) 不提供任何生成参数。

为单个聊天覆盖参数：

1. 打开聊天。
2. 打开 **Chat settings**。
3. 找到 **Advanced parameters**，点击展开。
4. 找到要改的参数，比如 **Temperature**，输入新值。
5. 看看参数名旁边的小开关。如果它是关闭的，就把它打开。开关关闭的参数不会发送，你的修改也就不起作用。**Temperature** 的开关初始是关闭的（见 [Send 开关](#the-send-switch)）。

你会看到一条说明：“Change generation settings for this chat only. Leave these alone unless you know what they do.”**Advanced parameters** 在 Conversation(对话模式)、Roleplay(角色扮演) 和 Game(游戏模式) 聊天里都有。

## 每个参数的大白话解释

每个数值参数都有一个输入框，除 **Min P** 外，还有一个 Send 开关（见下文）。

| 参数 | 作用 | 范围 |
| --- | --- | --- |
| **Temperature** | 随机性。数值越低，回复越集中、越好预测；越高越有创意。1 附近是常见的折中值。 | 0 到 2 |
| **Max output tokens** | 模型一轮最多能写多长的回复。Token 是文本的小片段。回复被截断时就调大。 | 没有固定上限 |
| **Top P** | 模型只从累计概率达到这个值的那批最可能的词里挑选。设为 1 表示考虑所有词。 | 0 到 1 |
| **Top K** | 限制模型每一步只在概率最高的若干个词里选。设为 0 就是关闭。很多服务会忽略它。 | 0 到 500 |
| **Min P** | 以概率最高的词为基准，排除概率低于其指定比例的词。设为 0 就是关闭。只发送给内置模型和兼容 OpenAI 的自定义服务器，例如 llama.cpp 和 KoboldCpp。 | 0 到 1 |
| **Frequency** | 一个词已经出现得越多，惩罚越重。正值能减少用词重复。 | -2 到 2 |
| **Presence** | 只要一个词出现过就施加惩罚。正值会推着模型转向新话题。 | -2 到 2 |

**Frequency** 和 **Presence** 就是重复惩罚。

**Reasoning effort**(推理强度) 告诉具备思考能力的模型（也就是会先在隐藏步骤里把问题想一遍的模型）回答之前要推理到什么程度。可选项有 **Off**(关闭)、**Low**、**Medium**、**High**、**Extra high** 和 **Maximum**。Gemini Helium 还有 **Minimal**。如果模型不接受你选的级别，Marinara 会发送它能接受的最接近的级别。选定模型之后，按钮会以该模型实际得到的级别命名，所以 **Maximum** 可能显示为 **Max**、**Extra high** 或 **High**。OpenRouter、NanoGPT 和 Mistral 会在模型列表里注明每个模型支持的级别，按钮以该列表为准。

- Send 开关开启时，如果已知模型支持，**Off** 会要求服务关闭思考。有些模型关不掉思考，仍然可能返回推理内容。确实不能有思考过程时，就换一个不带推理的模型。
- Send 开关关闭时，不会发送任何推理偏好，服务使用它自己的默认值。

有些模型始终会思考，例如 Mistral 5、Kimi K3 和 MiniMax M4。它们没有 **Off** 按钮；如果之前保存的是 **Off**，Marinara 会发送 **Low**。它们的 **Temperature** 和 **Top P** 是固定的，所以面板里不显示这两项。MiniMax M4 没有收到级别时，会按 **Max** 思考。

**Verbosity**(详细度) 设定回复应该多长、多详细：**None**、**Low**、**Medium** 或 **High**。只有部分模型会用到它。

## 调参技巧

一次只改一项，这样才看得出是哪一项起了作用。这些只是经验法则，不同模型的反应也不同。

| 问题 | 试试 |
| --- | --- |
| 回复读着生硬或者翻来覆去 | 把 **Temperature** 稍微调高，调到 1.1 到 1.3 之间。 |
| 回复读着混乱或者跑题 | 把 **Temperature** 调低，调到 0.7 到 0.9 之间。 |
| 回复被截断 | 调大 **Max output tokens**。 |
| 角色反复用同一套措辞 | 把 **Frequency** 或 **Presence** 稍微调高，调到 0.3 到 0.6 之间。 |

想知道某条消息发送了哪些参数，用 **Peek prompt**(查看提示词)。它会显示组装好的提示词，还有模型、temperature、最大 Token 数、推理强度等信息。

<a id="the-send-switch"></a>

## Send 开关

除 **Min P** 外的每个数值参数，加上 **Reasoning effort** 和 **Verbosity**，名字旁边都有一个小开关。它没有文字标签。把鼠标停在上面，会显示“This parameter is sent to the model”或者“This parameter is not sent to the model.”

- 开启：Marinara 会把这个参数放进请求里。
- 关闭：Marinara 不发送这个参数，服务使用它自己的默认值。这和把值设成 0 或 1 不同，设成某个值仍然是在告诉服务该用什么。**Min P** 没有开关：设为 0 就不发送，大于 0 的值会发送给支持它的服务（见上表）。

服务说两项设置不能同时使用时（关闭其中一个），或者报错说某个参数不被接受（关闭它）或必须提供（开启它）时，就用这个开关。

在聊天的 **Advanced parameters** 里，默认只发送 **Max output tokens** 和 **Reasoning effort**。

## 默认值

下面是编辑器显示的值，不一定就是发送的值。没有预设时，生成从 4096 个输出 Token 开始，再应用模型和聊天的覆盖值。**Effective**(有效值) 一行显示最终解析出的值。

| 参数 | 起始值 | 默认发送 |
| --- | --- | --- |
| Temperature | 1 | 否 |
| Max output tokens | Conversation 中为 4096，Roleplay 中为 8192；Game 不覆盖 | 是 |
| Top P | 1 | 否 |
| Top K | 0(关闭) | 否 |
| Min P | 0(关闭) | 否；大于 0 的值会在支持 Min P 时发送 |
| Frequency | 0 | 否 |
| Presence | 0 | 否 |
| Reasoning effort | Maximum | 是 |
| Verbosity | High | 否 |

Send 开关关闭时，输入框里照样显示这个值。打开开关之前，它不会被发送。

## 预填与思考标签

**Assistant prefill**(助手预填) 是一段可选的文字，加在 AI 回复的最开头。除非模型支持，否则留空。

- 它是最后发送的内容，排在你的消息以及其后的所有指令之后。
- 如果聊天以一条 AI 回复结尾，并且 **Post-processing messages**(消息后处理) 设为 **Apply**(应用)，预填会加到那条回复的末尾。
- 有些模型会拒绝以 AI 自己的话结尾的提示词，**Claude (Subscription)** 不管用哪个模型都是如此。对这些模型，Marinara 会改为把预填加到 AI 上一条回复的开头，所以新回复不会以它开头。
- 在还没有 AI 回复的聊天里，预填会作为你的消息放在最后发送。

**Assistant reasoning prefill**(助手推理预填) 是一段可选的隐藏文字，加在 AI 推理的最开头，位于可见回复之前。只在支持单独推理预填的模型上使用它，比如 Kimi K3。它可以和 **Assistant prefill** 一起使用。

**Thinking tags**(思考标签) 告诉 Marinara 某个模型在纯文本里怎样标记隐藏的推理，这样它就能把推理藏到 **View model thoughts**(查看模型思考过程) 后面。每行写一组包裹标记，中间留一个位置放隐藏文字。think、thinking、thought、pipe、channel 以及成对括号这些常见写法已经内置识别。只有遇到少见的包裹方式才需要填这一项。

## Custom parameters

**Custom parameters**(自定义参数) 用来添加 Marinara 没有单独提供字段的原始设置。输入一个 JSON 对象，Marinara 会把它合并进请求。

- 作为模型默认值保存时，凡是使用这个模型的文本生成都会发送它们，包括 Conversation、Roleplay、Game、Noodle、摘要、智能体和已安装的智能体资源包。跑在你自己电脑上的自定义端点也包括在内。
- 按聊天设置的 Custom parameters 只加到那个聊天里，并且会覆盖模型上保存的同名键。
- 键写错可能让服务拒绝请求。要用小写的 `true`、`false` 和 `null`。除非某个服务的指南让你加某个键，否则留空。

## Service tier

**Service tier**(服务档位) 只在聊天所用的账号是 OpenRouter 或 NanoGPT 时才出现。它决定服务怎样路由你的请求。**Default**(默认) 不发送任何档位。**Flex** 可能更便宜、更慢。**Priority** 可能更快、更贵。

## Save as connection default

在 **Advanced parameters** 底部，**Save as connection default** 会把你当前的值保存到模型上。之后使用这个模型的新聊天都从这些值开始。它只对已保存的普通模型显示，随机连接池和内置模型下会隐藏。

**Reset to defaults**(恢复默认值) 会清掉这个聊天的所有改动，让聊天回到继承的设置。继承的 Send 开关跟随所选模型。你自己改过的 Send 开关会一直作为聊天覆盖设置保留，直到你重置为止。

## 默认值如何分层覆盖

Marinara 按下面的顺序确定每个参数。后面的项会覆盖前面的项。

1. 预设的 **Parameters**，不使用预设时则用内置默认值。输出从 4096 Token 开始，因为预设无法设置输出上限。在 Roleplay 中，模型的 **Prompt preset override**(提示词预设覆盖) 优先于聊天选择的预设。
2. 模型的 **Default chat parameters**。
3. 当前聊天的 **Advanced parameters**。
4. 输出上限。Game 会应用模型已知的输出上限，模型上保存的 **Max output tokens override**(最大输出 Token 数覆盖) 在所有模式下限制请求。可用上下文还可能进一步缩减预算。

参数旁边的 **Effective** 一行显示实际使用的值，以及它来自哪一层，例如 **Effective: 16384 · this chat**；模型上保存的上限生效时则显示 **Effective: 4096 · output token cap**。关闭的 Send 开关会显示 **not sent**。服务仍然可能强制要求某些参数，或者调整不支持的值。Custom parameters 和上下文适配也可能改变最终请求。重置聊天参数只会移除这个聊天的覆盖值（第 3 项）。之后如果模型设置了 **Default chat parameters**，值就来自它，否则来自预设。输出上限（第 4 项）之后仍然适用。

没有哪个模式会在此之上再加自己的值。[场景](../roleplay/scenes.md)和任何 Roleplay 聊天一样遵循这些层级。Game 使用模型和聊天保存的参数，不强制设置采样、推理或最小输出长度。

## 有些模型会忽略部分参数

不是每个模型都接受每个参数。Marinara 知道某个模型会忽略或拒绝某项设置时，就把这项从请求里去掉，并隐藏对应控件。这在推理模型上很常见，它们会拒绝 temperature 之类的采样设置。例如，Gemini 3 和 Gemini 4 模型都不接受 **Temperature**、**Top P**、**Top K**、**Frequency** 或 **Presence**。

有些服务也会屏蔽某项设置，即使模型本身接受它。OpenRouter 会列出每个模型接受的设置，Marinara 会隐藏其余设置。其他服务则只在拒绝请求时才告知这一点。如果拒绝原因中提到了这些设置中的某一项，Marinara 会去掉它并重新发送消息，让回复仍能正常到达，此后也不再向这个服务的这个模型发送该设置。它的控件会和其他不受支持的控件一样隐藏。Marinara 会记住这一点，持续 30 天。你在 Custom parameters 中自行添加的设置始终会按原样发送。

如果用的是每次都可能换模型作答的自动路由模型，参数表现可能一轮一轮地变。固定用一个模型，行为才稳定。

<a id="parameters-for-agents"></a>

## 智能体参数

智能体调用使用其运行模型上保存的 **Default chat parameters**：先用智能体自己的模型，其次是承担 **Agents**(智能体) 这项工作的模型，最后是聊天的模型。Send 开关和模型限制的规则与聊天回复相同。下面的规则说明智能体何时使用聊天的 **Advanced parameters**。

在 Roleplay 中，聊天的 **Reasoning effort** 和对应的 Send 开关也适用于 Illustrator 的 **Prompt model**。设置后，自动插图、叙述者命令和手动插图都会使用这个聊天设置。备用模型有自己保存的档位时，会使用自己的档位。

- **发送给智能体的设置**：Temperature、Top P、Top K、Frequency、Presence、Reasoning effort、Verbosity、Service tier、Custom parameters、自定义请求头，以及依次打开 **Settings**(设置)、**Advanced**(高级)、**Parameters** 后添加的额外参数（例如 Top A 或种子）。Send 开关关闭的参数不会发送。
- **不发送给智能体的设置**：Max output tokens、停止序列、预填、Thinking tags 和其他提示词格式设置。每个智能体保留自己的 **Max output tokens**。
- **Temperature**：智能体使用模型上保存的温度，没有保存值时使用 0.7。Beholder 始终使用 0，Illustrator 的提示词编写器使用自己的值。生成聊天回复期间，使用聊天模型的智能体会沿用聊天最终确定的温度和 Send 开关。重试时使用模型保存的值。
- **Reasoning effort**：你选的级别或 **Off**，会应用到使用该模型的所有智能体，前提是模型支持它。**Use custom defaults for this model**(为此模型使用自定义默认值) 在大多数服务上让 Reasoning effort 从 **Maximum** 起步（Codex 上是 **Default**），所以智能体会以最高级别思考，速度更慢，费用也更高。想让它们少思考一些，就选一个较低的级别，或者关闭它的 Send 开关。没有保存级别时，以 JSON 作答的智能体会请求关闭思考，其他智能体则保留模型的默认行为。Gemini 4 Argon 和 Carbon 无法关闭思考，所以在 Google AI Studio 和 Vertex 上，它们的智能体会改为发送 **Medium**，Gemini 4 Hydrogen、Gemini 4 Neon 和 Gemini Helium 的智能体则发送 **High**。
- **额外的思考空间**：模型保存了 Reasoning effort，或者模型是 Gemini 4 Argon、Carbon、Hydrogen、Neon 或 Gemini Helium 时，Marinara 会在智能体的 **Max output tokens** 之上增加思考余量，但不超出模型上保存的输出上限、模型自身的限制和剩余的上下文。自定义端点即使不发送这个级别，也会获得这部分余量。

已安装的智能体资源包遵循同样的已保存值。模型保存并发送的值会替代资源包请求的值，没设置的项则保留资源包自己的设置。模型上关闭了开关的 **Reasoning effort** 或 **Max output tokens** 不会发送，即使资源包请求也一样。Temperature 和 Verbosity 初始是关闭的，所以会保留资源包自己的值。

规划场景，以及 **结束场景** 写出的摘要，也以同样的方式遵循模型保存的值。除非模型保存了更大的值，规划会保留自己 16384 个输出 Token 的上限，所以即使保存的 **Max output tokens** 较小，规划也不会被截断。

## 聊天历史限制

这些 **Advanced parameters** 设置决定每次提示词带上多少聊天历史。它们不会作为参数发送给模型。

### 上下文消息数限制

**Limit context messages**(限制上下文消息数)（也标作 **Context message limit**(上下文消息上限)）只发送最近 N 条消息，而不是整段聊天。它默认关闭。开启后，计数从 50 起步，可以设为 1 到 9999。开启时还会启用 **分批移除旧消息**，数量设为 10；如果已经设置过批量大小，就沿用原值。这是因为每条回复都移除一条消息的限制方式，会让提示词缓存无法复用历史记录。数字越小，费用越低、速度越快，AI 记住的内容也越少。

在开启了 **Advanced memory recall**(高级记忆功能) 的 Roleplay 聊天里，这个限制不起作用。Advanced memory recall 用 **Maximum allowed context before compression (tokens)**(压缩前允许的最大上下文 Token 数) 决定发送多少历史。想少发一些，就到 **Chat settings → Memory recall**(聊天设置 → 记忆功能) 里调低那项设置。参见 [Advanced memory recall](../agents/advanced-memory.md)。

<a id="drop-old-messages-in-steps"></a>

### 分批移除旧消息

**分批移除旧消息** 默认关闭。开启后，旧消息会按指定数量成批移出提示词，而不是每条回复移除一条。数量从 10 起步，可以设为 2 到 100。

不开启时，长聊天一旦达到上限，每次回复都会移除最早的一条消息。历史记录的开头每回合都变，提示词缓存就无法复用。批量大小设为 10 时，历史记录会在新增约十条消息期间保持相同的开头，然后一次移除十条。大多数回复都能复用缓存的历史记录，大约每十次回复才有一次需要重新写入缓存。提示词的其他部分见[为提示词缓存安排分区顺序](presets.md#order-sections-for-prompt-caching)。

所有裁剪旧消息的地方都会用到它：

- **限制上下文消息数**。
- 连接的上下文大小限制，也就是提示词太长、放不下时。
- 预设中 Chat history 的 **最大消息数**。
- 开启 **隐藏已摘要消息** 时的已摘要消息。这里以摘要本身作为批次：只有保存新摘要的那个回合，这些已摘要的消息才会从 Chat history 中移除；那个回合 Past Events 本来也会变化。两次摘要之间，历史记录的开头保持不变。

代价是：刚移除一批消息后，AI 能看到的旧消息会比原本放得下的少，最多相差一个批次的数量。批量大小如果超过 **限制上下文消息数** 的一半，就按上限的一半计算，避免移除后只剩几条消息。高级记忆回忆则按场景决定历史记录的大小，因此开启它时，这项设置会隐藏。

使用自动摘要来隐藏已摘要消息时，**限制上下文消息数** 至少应为以下各项之和：**近期消息尾部**、摘要的 **每** 所设数量、**回读消息** 中每条回复对应的两条消息、正在回复的那一条消息，以及批量大小。尾部为 10、每 5 条生成摘要、回读消息为 1、批量大小为 10 时，总和就是 28。上限更低就会在两次摘要之间移除消息，每次移除又会导致缓存重写。上限低于这个总和时，高级参数会显示所需数量。

开启 **记忆召回** 时，消息一旦移出上限范围，就会保存下来供回忆使用。开启分批移除后，保存会提前一个批次开始，所以提前被移除的消息仍然可以被回忆起来。

### Exclude past reasoning

**Exclude past reasoning**(排除历史推理) 默认开启。它会把此前几轮保存下来的推理挡在新提示词之外。除非有明确理由要把旧推理重新喂给模型，否则保持开启。

关闭它后会显示 **Past reasoning blocks**(历史推理块数)。默认值是 1，保留最近一个可用的推理块。设为 0 则包含所有可用的推理块。这不会删除已保存的思考内容，而且只有当前模型支持的推理才能再次发送。

## Image captioning

**Image captioning**(图像描述) 让 Marinara 用另一个模型把每张附件图片描述成文字，而不是把图片本身发出去。看不了图的模型就用它。它默认关闭。

1. 在 **Advanced parameters** 里开启 **Image captioning**。
2. 在 **Captioning model**(描述用模型) 下拉菜单里选一个模型。
3. 可选：编辑 **Captioning prompt**(图像描述提示词)，也就是随每张图片一起发送的指令。点重置按钮或清空输入框，就会回到 Engine 全局的 Image reading 提示词。这段提示词只保存在当前聊天里，**Save as connection default**(保存为连接默认值) 也不会复制它。

即使开关已关闭，只要在 **Connections**(连接) 面板的 **Jobs**(分工) 选项卡上设置了 **Image reading**(图片识别) 模型，也会显示这个输入框：当聊天自身的模型无法看图时，该模型会为这个聊天的图片生成描述。

<a id="what-the-reading-model-is-asked"></a>

### 向读图模型提出什么要求

在 **Connections** 面板中，打开 **Jobs**(分工) 选项卡，再点击 **Image reading** 旁边的滑块图标（或在 **Model for Image reading**(图片识别模型) 的模型列表下方选择 **Image reading settings**(读取图片设置)）。这些设置适用于所有聊天：

- **Instructions**(指令)：随每张图片一起发送的系统提示词。聊天自己的 **Captioning prompt** 会替代它。
- **Request**(请求)：随每张图片一起发送的消息。`{{filename}}` 会替换为图片文件名。
- **Answer length (tokens)**(回答长度（Token）)：默认为 700。思考模型会把一部分额度用于思考，因此描述为空或被截断时，要多给它一些空间（或关闭思考）。模型上设置的 **Max output tokens**(最大输出 Token 数) 限制仍然生效。
- **Temperature**：默认为 0.2。

**Instructions** 和 **Request** 都有重置按钮，可以恢复内置文本。清空 **Answer length**(回答长度) 或 **Temperature**，即可重新使用内置值。如果直接询问本地模型时它能很好地描述图片，通过 Marinara 却不行，就把直接询问时使用的系统提示词和问题复制到 **Instructions** 和 **Request**。模型的内联思考内容（`<think>…</think>`）会从描述中移除。

如果没有成功：图像描述失败时（比如描述用的模型坏了、被删除了或者什么都没返回），回复会中止，并报 **Image captioning failed** 错误。Marinara 不会改为发送图片本身。修复或更换描述用模型，或者关闭 **Image captioning**。

## 相关指南

- [预设编辑器与提示词管理器](presets.md)
- [Peek prompt：查看 AI 收到的内容](../chats/peek-prompt.md)
- [连接 AI 服务商](../connections/connecting-to-a-provider.md)
