# 预设编辑器与提示词管理器

预设是一份保存下来的提示词蓝图。提示词就是 Marinara 每次回复时发给模型的那段文字。预设决定里面放哪些内容、按什么顺序放：你的指令、角色卡、用户角色、聊天记录、世界书条目等等。用 **Preset editor**(预设编辑器) 做一个预设，然后把它指派给聊天。

预设负责组装 **Roleplay**(角色扮演) 聊天的提示词。**Conversation**(对话模式) 和 **Game**(游戏模式) 聊天则改用单独一个提示词输入框（见 [Conversation 和 Game 聊天](#conversation-and-game-chats)）。预设本身不需要 API 密钥，但要把提示词发出去，仍然需要一个能用的账号。见[连接 AI 服务商](../connections/connecting-to-a-provider.md)。

## 把预设指派给聊天

预设只有被聊天使用才会起作用。在 **Roleplay** 聊天里，可以在下面两个位置之一指定预设。要自己做一个，见[新建预设](#create-a-preset)。

从 **Presets**(预设) 面板：

1. 打开聊天。
2. 在 **Presets** 面板里找到一行预设。在电脑上，鼠标指向这一行才会显示它的按钮。
3. 点击带加号的聊天按钮（**Add … to the active chat**(添加到当前聊天)）。对勾表示这个预设正在使用。点击对勾就取消指派。

从 **Chat settings**(聊天设置)：

1. 打开聊天，再打开 **Chat settings**。
2. 找到 **Prompt preset**(提示词预设)，从下拉菜单里选一个预设。

如果预设带变量，会弹出 **Configure preset variables**(配置预设变量) 窗口。见[预设变量](preset-variables.md)。换成另一个预设，之前的变量选择会被清空。

<a id="create-a-preset"></a>

## 新建预设

1. 从顶栏打开 **Presets** 面板。
2. 点击 **Add**(添加)（加号图标），**Create preset**(创建预设) 窗口打开。
3. 填写 **Name**(名称)。这一项必填。想的话再填一个 **Description**(描述)。
4. 点击 **Create**(创建)。预设会在 **Preset editor** 里打开。
5. 在 **Sections**(小节) 选项卡里搭建提示词。
6. 如果在其他选项卡里改了什么，点击右上角的 **Save**(保存)。

**Sections**(分段) 选项卡会自动保存：编辑分段、分组和变量时随改随存。在其他选项卡里，改动后要点 **Save**。**Revert**(还原) 会回到上次保存的状态。如果带着未保存的改动离开编辑器，Marinara 会替你保存。

要导出预设，点击顶栏的 **More**(更多，三个点)，再点击 **Export preset**(导出预设)。如果有未保存的改动，Marinara 会先让你保存。要删除预设，点击 **More**，再点击 **Delete preset**(删除预设)。

## Presets 面板

面板有四个选项卡：**Prompts**(提示词)、**Regexes**(正则)、**Tools**(工具) 和 **Profiles**(方案)。每个选项卡顶部都有相同的一排按钮和搜索框。在 **Prompts** 选项卡中，用 **Add** 新建预设，或用 **Import / Export**(导入 / 导出) 加载 `.json` 或 `.zip` 文件，或把预设保存为文件。要一次移动、导出或删除多个预设，点击 **More actions**(更多操作，搜索框旁边的三个点)，再点击 **Select presets**(选择预设)。**Select all**(全选) 会勾选搜索结果中的每个预设。**Regexes** 选项卡存放[正则脚本](../extending/regex-scripts.md#manage-your-scripts)，**Tools** 选项卡存放[自定义工具](../extending/custom-tools.md)，**Profiles** 选项卡存放[聊天设置方案](../chats/settings-profiles.md#the-profiles-tab)。

- **Search presets**(搜索预设) 用来筛选列表。
- 排序菜单的选项有 **Manual order**(手动排序)、**A-Z**、**Z-A**、**Newest** 和 **Oldest**、**Most tokens**(Token 数从多到少) 和 **Fewest tokens**(Token 数从少到多)。大小按启用的小节本身的文本估算，也就是预设每次都会发送的指令。角色、世界书、聊天历史等标记小节按聊天填充，因此不计入大小。每行都会显示估算值。选 **Manual order** 时，可以拖动一行，或者在获得焦点的行上按 <kbd>Alt</kbd>+<kbd>Up</kbd> 或 <kbd>Alt</kbd>+<kbd>Down</kbd>。在触屏上，长按一行就能把它拿起来。
- **New folder**(新建文件夹) 用来给预设分组。把预设拖到文件夹上就能移进去，双击文件夹或在触屏上连点两下可以给它改名。文件夹里还可以再放文件夹，见[嵌套文件夹](../characters/library-organization.md#folders-inside-folders)。

每一行显示名称、包装格式、小节数量和作者。加了星标的默认预设会带一个 **DEFAULT** 标记。点击一行就能打开它。

### 让 Presets 面板浮动（电脑）

点击面板标题栏里的 **Float Presets**(让 Presets 浮动)（画中画按钮），或者用力拖动标题栏，就能让面板在你工作旁边的独立窗口里打开。拉宽后，每个选项卡的列表会把行分成两列显示，窗口特别宽时分成三列。移动、停靠和关闭的方式和 Settings 一样：见[让面板浮在你的工作旁边](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer)。

## Preset editor 的选项卡

| 选项卡 | 内容 |
| --- | --- |
| **Overview**(总览) | 名称、作者、描述、图片和包装格式。 |
| **Parameters**(参数) | 初始生成设置。见[生成参数](generation-parameters.md)。 |
| **Sections** | 提示词的结构，由块和标记搭成。 |
| **Prompts** | Conversation 和 Game 聊天用的模式提示词。 |
| **Regex**(正则) | 关联到这个预设的正则脚本，以及 **Scoped regex default**(限定正则默认模式)。见[正则脚本](../extending/regex-scripts.md)。 |

### Overview 选项卡

- **Name** 是显示在 **Presets** 面板里的标题。
- **Description** 是简短的说明。
- **Wrap format**(包装格式) 决定各个小节怎么格式化（见[包装格式](#wrap-formats)）。
- **Author**(作者) 是可选的创作者名字，分享预设时很有用。

两张只读卡片显示 **Sections** 和 **Groups**(分组) 的数量。

### Prompts 选项卡

- **Conversation mode**(对话模式) 是一个文本框，用来写这个预设的 Conversation 提示词。留空就用内置提示词。
- **Roleplay mode**(角色扮演模式) 在这里不能编辑。Roleplay 用的是你的 **Sections** 组装出来的提示词。
- **Game mode**(游戏模式) 是一个文本框，用来写这个预设的 Game 提示词。留空就用内置提示词。

<a id="game-story-settings"></a>

#### 游戏故事设置

预设可以把故事风格、暴力程度和内容边界带入 Game mode，不必每局游戏都重新设置。见[故事风格、暴力程度和内容边界](../game/story-settings.md#story-style-violence-and-content-boundaries)。

1. 在 **Prompts** 选项卡的 **Game story settings**(游戏故事设置) 下，开启 **Bring story settings to games that use this preset**(将故事设置带入使用此预设的游戏)。
2. 选择 **Story style**(故事风格) 和 **Violence**(暴力程度)。**Follow rating**(跟随分级) 会让每局游戏的暴力程度保持为其分级的默认值。
3. 可选：填写 **Content boundaries**(内容边界)，每行一项。
4. 点击 **Save**。

在设置向导或 **Chat settings → Prompt preset**(聊天设置 → 提示词预设) 中为游戏选择预设后，游戏就会采用该预设的故事风格和暴力程度。预设的内容边界会添加到游戏已有的边界中，不会移除游戏自身的任何边界。之后再编辑预设，不会改变已经选用它的游戏。复制、导出或导入预设时，这项设置会一并保留。

<a id="edit-marinaras-universal-preset"></a>

## 编辑 Marinara's Universal Preset

**Marinara's Universal Preset**(Marinara 通用预设) 是内置预设，在 **Presets** 面板里标记为 **Built-in**(内置)。像其他预设一样打开它、编辑它就行。更新 Marinara 后，你的改动仍会保留。

要撤销改动，就把内置版本恢复回来：

1. 打开这个预设，点击顶栏的 **More**(三个点)。一旦它和内置版本不同，菜单里就会有 **Restore defaults**(恢复默认值)。
2. 点击 **Restore defaults**，再点击一次 **Restore defaults** 确认。你对这个预设已保存和未保存的改动都会被替换。

在 **Presets** 面板里删除这个预设，也只会恢复它的默认值，而不会把它移除，所以使用它的聊天仍会保留它。

如果某次更新带来了这个预设的新版本，只有在你没有编辑过这个预设时，Marinara 才会应用新版本。如果编辑过，你的改动会保留，用 **Restore defaults** 就能换上新版本。

这个预设只提供提示词文字，不提供生成参数，所以它的 **Parameters** 选项卡里没有任何设置。它旧版保存的采样、推理、格式和 Token 设置会被忽略，改用你的模型设置、聊天覆盖值和应用默认值。

<a id="sections-and-markers"></a>

## 小节与标记

**Sections** 选项卡就是搭建提示词的地方。小节自上而下依次拼接。

1. 点击 **Add section**(添加小节)。
2. 选 **Prompt block**(提示词块)、某个标记或某个智能体小节。列表按小节插入的内容分组，搜索框可以按名称或描述查找小节。**In preset**(预设内) 会显示预设里已有的小节。

**Prompt block** 是你自己写的文字：系统指令、语气规则，或者任何希望每次提示词里都带上的内容。标记本身没有文字。Marinara 发送提示词时会用聊天里的实时内容把它填上。

| 标记 | 插入的内容 |
| --- | --- |
| **Character info** | 当前角色卡的详细信息。 |
| **Persona** | 你当前用户角色的详细信息。 |
| **Chat history** | 聊天消息。 |
| **Recent history**(近期历史) | 从 **Chat history** 中取出的最新聊天消息。见[用 Recent history 拆分历史](#split-the-history-with-recent-history)。 |
| **Chat summary** | 编好的聊天摘要。 |
| **Older summaries**(较早摘要) | **Semantic retrieval** 为一条回复回忆出的较早摘要，从 **Chat summary** 中取出。见[用 Older summaries 移动回忆出的摘要](#move-recalled-summaries-with-older-summaries)。 |
| **Dialogue examples** | 角色的对话示例。 |
| **Lorebook marker (all)** | 全部生效的世界书条目。 |
| **Lorebook marker (before)** | 设为放在前面的世界书条目。 |
| **Lorebook marker (after)** | 设为放在后面的世界书条目。 |
| **Memory recall**(记忆召回) | [Memory recall](../agents/memory.md) 为每条回复找到的记忆。没有这个标记时，记忆放在聊天历史之前。 |

标记所在的行会显示 **MARKER** 标记。大部分标记都不能输入内容。除非想把世界书条目拆成前后两部分，否则用 **Lorebook marker (all)** 就行。

五个较少用到的标记：

- **Current scene summary**(当前场景摘要) 和 **Recalled scenes**(召回的场景) 用来放置 Advanced memory recall(高级记忆功能) 生成的摘要。没有 **Recalled scenes** 标记时，它们会出现在聊天记录之前。见[Advanced memory recall](../agents/advanced-memory.md#preset-placement)。
- **Others' public faces**(其他角色的公开形象) 用来放置 Individual 模式的 Roleplay 群聊中其他角色的公开形象，前提是开启了 **Others' public faces**。把它放在 **Character info** 或 **Persona** 旁边，可以让角色信息集中在一起。没有这个标记或标记被隐藏时，它们会紧跟在第一条系统消息之后。见[群聊](../chats/group-chats.md)。
- **Current wardrobe**(当前衣橱) 用来放置说明此聊天中每个角色穿着什么的备注。没有这个标记时，它会紧跟在聊天历史之后。隐藏标记即可省略备注。见[创建和编辑角色](../characters/creating-and-editing-characters.md)。
- **ID macro cards**(ID 宏卡片) 用来放置你在双大括号里写上角色卡 ID、引入提示词的那些角色卡。没有这个标记时，它们会放在默认位置。见[提示词宏](macros.md)。

如果没有启用的 **Dialogue examples** 标记，非空的对话示例会以预设的包装格式，接在 **Character info** 里场景设定的后面。想自己决定放在哪里，就加上这个标记。Marinara 永远不会把它放两遍。

如果聊天里有生效的世界书，预设却没有世界书标记，就会出现一条警告：“Add a lorebook marker when this preset should receive active lorebook entries.”加一个世界书标记，条目才能送到模型那里。见[世界书总览](../lorebooks/overview.md)。

如果有自定义智能体开启了“inject as section”，添加菜单里会出现 **Agent sections**(智能体小节)。每个智能体小节都会插入该智能体最近一次的输出，你还可以在它周围加上自己的指令。

### 编辑小节

1. 点击小节的名字或箭头，展开它。
2. 修改它的 **Name** 或角色（**System**、**User** 或 **Assistant**）。
3. 如果是 **Prompt block**，编辑文字。它支持[宏](macros.md)。

每次改动都会自动保存。

行上的控件：

- **Duplicate**(复制) 复制这个小节。
- 眼睛图标用来启用或禁用它。
- **Delete**(删除) 把它移除。
- 要调整顺序，可以拖动抓手、点上下箭头，或者在触屏上长按。

### 分组

分组把若干小节装进同一个容器。

1. 在 **Sections** 选项卡里点击 **Groups**，再点 **New group**(新建分组)。
2. 点击分组名字可以改名。
3. 展开某个小节，在它的 **Group**(分组) 下拉菜单里选中这个分组。

用 **XML** 时，一个分组会变成一层父标签。用 **Markdown** 时，它会变成一个标题。同一分组里不相邻的小节会各自获得独立的标签或标题。删除分组不会删除里面的小节，它们只是不再属于这个分组。

### 位置与深度

每个小节的编辑区里都有一项 **Position**(位置)。

- **Ordered (in sequence)**(按顺序) 让小节待在列表里它所处的位置。一般都选这个。
- **Depth (from end of chat)**(从聊天末尾算起的深度) 按 **Depth**(深度) 数值，把小节放在从聊天末尾往前数指定条消息的位置。深度为 0 表示放在最后一条消息之后。希望模型在最新消息附近看到的提醒，就用它。

<a id="wrap-formats"></a>

## 包装格式

**Overview** 选项卡上的 **Wrap format** 决定每个小节怎么包装。

| 格式 | 结果 |
| --- | --- |
| **XML** | 每个小节都用标签包住。分组会变成父标签。这是默认选项。 |
| **Markdown** | 每个小节加一个标题。分组会变成层级更高的标题。 |
| **None** | 不加任何包装，内容按原样发出。 |

XML 适合大多数模型。只有某个模型在没有标签时回答得更好，才去试另外两种。

想让某个 **Prompt block** 不带标签或标题发出，就展开它，开启 **Send without wrapper**(不加包装发送)。分组的标签仍可能包在它外面，所以想让它完全不带包装，就把它移出分组。标记始终保留自己的包装，格式为 **None** 时这个开关也会隐藏。

<a id="conversation-and-game-chats"></a>

## Conversation 和 Game 聊天

这些聊天不从 Sections 组装提示词，而是用一条模式提示词。在 **Chat settings** 里，**Prompt preset** 一节有一个 **Prompt source**(提示词来源) 下拉菜单，列出你的预设。它初始显示 **Default conversation prompt**(默认对话提示词) 或 **Default game prompt**(默认游戏提示词)；一个预设都没有时，显示 **No presets available**。打开 Conversation 聊天时，**Presets** 面板里没有把预设添加到聊天的按钮。

下拉菜单下方有一个标记，显示提示词来自哪里。

| 标记 | 含义 |
| --- | --- |
| **Default**(默认) | 内置提示词。 |
| **Preset**(预设) | 所选预设的提示词。 |
| **Style**(风格) | 所选游戏主持人（GM）提示词风格的提示词。仅限 Game 聊天。 |
| **Custom**(自定义) | 只属于这个聊天的本地修改。它优先于其他所有来源。 |

文本框里显示正在使用的提示词。编辑它，就会生成一份只属于这个聊天的副本。如果你写的内容和预设或默认值完全一样，Marinara 就当作没有自定义。存在自定义修改时，会出现一个重置图标（提示文字是 **Reset to default prompt**(重置为默认提示词)）。

Game 聊天还提供更多控件。**Story style**、**Violence**、**Content boundaries** 和 **Rating guidelines**(分级指南) 决定游戏故事可以包含什么内容。见[在游戏中修改这些设置](../game/story-settings.md#change-them-during-a-game)。另外两个控件用于调整提示词。**GM prompt style**(GM 提示词风格) 只替换 Game 提示词，而聊天本地的修改仍然优先。**Extra instructions**(额外指令) 会把文字追加到 Game 提示词里，上限 2000 个字符，比如“Write in the style of Terry Pratchett.”

<a id="order-sections-for-prompt-caching"></a>

## 为提示词缓存安排小节顺序

提示词缓存让服务商复用已经读过的提示词开头，从而降低长聊天的费用并加快回复。服务商只能复用到相较于上一条消息首次出现变化的文字之前。因此，把不变的文字放在靠前的位置，经常变化的文字放在提示词靠后的位置。计费方式和最短缓存长度取决于服务商和模型。

以下文字经常随消息变化：

- **召回的记忆。** 默认放在聊天历史之前，因此当记忆变化时，服务就无法复用缓存的历史。要自行安排记忆的位置，在预设中添加 **Memory recall** 标记。把它拖到 **Chat history** 下方，或把 **Position** 设为 **Depth (from end of chat)**，将它放进历史中。模型先读记忆再读故事时，回复会更贴近记忆，这就是默认把记忆放在历史之前的原因。
- **回忆出的摘要。** **Semantic retrieval** 回忆出的摘要也会这样变化。**Older summaries** 标记可以把它们移到历史下方。见[用 Older summaries 移动回忆出的摘要](#move-recalled-summaries-with-older-summaries)。
- **故事过程中会变化的细节**，比如世界书条目或智能体小节。把它们放在 **Chat history** 和 **Recent history** 之间。见[用 Recent history 拆分历史](#split-the-history-with-recent-history)。
- **判定块和预设变量。** 判定分支发生变化，或判定改变了变量值，都会让服务商无法复用从该位置开始的提示词。前面没有变化的部分仍然可以复用。见[判定块与提示词缓存](#decision-blocks-and-prompt-caching)。
- **裁剪后的聊天历史。** 如果 **Limit context messages**(限制上下文消息数) 每轮都丢掉最早的一条消息，历史的开头就会每轮变化。见[分批丢弃旧消息](generation-parameters.md#drop-old-messages-in-steps)。

在直连 Anthropic 的账号上开启 **Enable prompt caching**(启用提示词缓存) 时，Marinara 会在系统提示词末尾，以及从最新消息往前数 **Cache depth**(缓存深度) 条消息的位置（默认为 5 条）标记缓存点。历史之前的改动可能让系统提示词缓存点和后面的历史失效。改动在历史缓存点之后，则可能保留已缓存的部分。见服务商当前的 [Anthropic 提示词缓存指南](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)或 [OpenAI 提示词缓存指南](https://developers.openai.com/api/docs/guides/prompt-caching)。

<a id="decision-blocks-and-prompt-caching"></a>

### 判定块与提示词缓存

小节里可以放判定块 `{{#if decision:"..."}}`，这样那部分只在关于聊天的某条陈述为真时才发送。见[询问 Decision 模型](conditional-prompts.md#asking-the-decision-model)。

经常变化的判定块要放在提示词靠后的位置，比如聊天记录之后的指令或深度较浅的作者注释里。只有答案很少变化时，才把判定放在靠前的位置。预设变量选项也是如此，因为它们的文字会出现在 `{{name}}` 所在的位置。Marinara 自己的答案缓存会在重新生成时复用判定答案，它与服务商的提示词缓存是两回事。见[复用答案](conditional-prompts.md#answer-reuse)。

禁用的小节和分组里的陈述永远不会询问，也不计入 **Decision statements per turn**(每回合判定陈述数)。

## 确认 AI 实际收到了什么

**Peek prompt** 会显示某条消息完整组装后的提示词。排查奇怪的回复时，这是最快的办法。见 [Peek prompt：查看 AI 收到的内容](../chats/peek-prompt.md)。

<a id="split-the-history-with-recent-history"></a>

## 用 Recent history 拆分历史

**Recent history** 在列表中它所在的位置插入最新的聊天消息，**Chat history** 则插入较早的消息。放在两个标记之间的小节会出现在较早和较新的消息之间。故事过程中会变化的细节，比如场景发生在哪里、谁在场，都可以放在这里。始终不变的细节仍放在 **Chat history** 上方。

1. 在 **Sections** 选项卡里点击 **Add section**，再点 **Recent history**。它会紧接着放在 **Chat history** 后面。
2. 展开它，设置 **Recent messages**(近期消息数)。默认值为 4。
3. 把会变化的小节，比如 **Lorebook marker**(世界书标记) 或智能体小节，拖到 **Chat history** 和 **Recent history** 之间。

这样有两个好处。模型在最新消息附近读到变化的细节，更容易记住它们。较早的消息在相邻两次发送时保持不变，因此支持提示词缓存的服务商可以复用它们。使用 Claude 并开启缓存时，历史的缓存点会放在较早消息的末尾。

- **Chat history** 的 **Max messages**(最大消息数) 计算的是两部分的消息总数。留空就发送所有消息。
- 消息总数少于 **Recent messages** 时，所有消息都会放进 **Recent history**。
- 设为 **Depth (from end of chat)** 的小节只按聊天消息计数。深度大于 **Recent messages** 时，小节会落在较早的消息之间，使缓存无法复用这些消息。
- 没有 **Chat history** 时，**Recent history** 会发送全部历史。放在 **Chat history** 上方的 **Recent history**，或第二个 **Recent history**，都不会发送任何内容。这几种情况下，所在行都会显示警告。
- 使用 **XML** 时，较早的消息用 `<chat_history>` 包住，较新的消息用 `<recent_history>` 包住，最新的一条消息用 `<last_message>` 包住。
- 旧版 Marinara 不认识 **Recent history**，导入时可能会拒绝包含它的预设。

<a id="move-recalled-summaries-with-older-summaries"></a>

## 用 Older summaries 移动回忆出的摘要

在开启 **Semantic retrieval** 的长 Roleplay 聊天里，一条回复会拿到最新的摘要，加上与当前情况相符的较早摘要。没有这个标记时，**Chat summary** 同时包含两者。有了它，**Chat summary** 保留近期摘要，**Older summaries** 则在它所在的位置插入回忆出的摘要。见 [Semantic retrieval](../agents/memory.md#semantic-retrieval)。

可以采用下面的顺序：

1. **Chat summary**：近期摘要，放在这些摘要之后发生的消息前面。
2. **Chat history**：较早的消息。
3. **Older summaries**：与当前情况相符的较早摘要。
4. 世界书标记和其他会变化的小节。
5. **Recent history**：最新的消息。

回忆出的摘要可能随每条消息变化。放在 **Chat history** 下方时，它们不再让历史无法使用提示词缓存。

添加时，点击 **Add section**，再点 **Older summaries**。它会紧挨着放在 **Recent history** 前面。没有 **Recent history** 时，它会紧接着放在 **Chat summary** 之后，你也可以把它往下拖。

- 近期摘要和回忆摘要的数量，来自聊天 **Chat summary** 面板里 **Semantic retrieval** 下的滑块。
- **Semantic retrieval** 关闭，或没有嵌入来源时，所有摘要都留在 **Chat summary** 里，标记不发送任何内容。
- 隐藏标记后，回忆出的摘要会回到 **Chat summary** 里。
- 开启 Advanced memory 时，标记不发送任何内容，因为 Advanced memory 会自己安排摘要的位置。
- 预设里只有第一个 **Older summaries** 会起作用。
- **Peek prompt**(查看提示词) 会在 **Exact text model request** 角标下显示每条摘要放到了哪里。它的 **Live preview** 不回忆任何摘要，所以那里所有摘要都在 **Chat summary** 里。
- 旧版 Marinara 不认识 **Older summaries**，导入时可能会拒绝包含它的预设。

## 相关指南

- [预设变量](preset-variables.md)
- [提示词宏](macros.md)
- [生成参数](generation-parameters.md)
- [设置方案](../chats/settings-profiles.md)
- [聊天设置总览](../chats/chat-settings.md)
- [Peek prompt：查看 AI 收到的内容](../chats/peek-prompt.md)
