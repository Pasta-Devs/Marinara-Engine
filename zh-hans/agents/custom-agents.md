# 创建自定义智能体

自定义智能体是你自己编写的帮手：它的指令、什么时候运行、允许改动什么，都由你决定。没有哪个[可下载智能体](built-in-agents.md)能满足需求时，就自己做一个。如果某个已安装的智能体已经很接近，在 **Agents**(智能体) 面板里把鼠标移到它的卡片上，点击 **Copy agent**(复制智能体)，就能得到一份可编辑的副本。

开始之前：先读[智能体：聊天里的 AI 帮手](agents-overview.md)。做好一个智能体并不会让它运行，之后还要把它加进聊天。自定义智能体在所有聊天模式下都能用。

## 新建一个自定义智能体

1. 打开 **Agents** 面板。
2. 点击顶部附近的 **Add**(添加)（加号图标）。整页的智能体编辑器会打开。
3. 在标题输入框里填写名称，例如 `Weather Reporter`。
4. 填好 **Description**(描述) 和 **Author**(作者)。
5. 选择一个 **Pipeline phase**(流程阶段)（见 [Pipeline phase](#pipeline-phase)）。
6. 在 **Custom agent abilities**(自定义智能体能力) 下开启它需要的能力。
7. 挑一个与智能体产出相符的 **Result type**(结果类型)。拿不准的话，选 **Context injection**(上下文注入)。它不需要任何能力，也没有严格的输出格式。
8. 在 **Prompt template**(提示词模板) 下写它的指令。
9. 点击顶栏的 **Save**(保存)。会出现一个绿色的 **Saved** 角标。

智能体现在会出现在 **Agents** 面板的 **Custom agents**(自定义智能体) 区域。要使用它，打开一个聊天，进入 **Chat settings**(聊天设置)，开启 **Enable agents**(启用智能体)，再从 **Custom agents** 里添加这个智能体。

## Pipeline phase

**Pipeline phase** 决定智能体在什么时候运行。

- **Pre-generation**(生成前)：在回复之前运行，可以补充上下文或修改提示词。
- **Parallel**(并行)：与回复同时运行，看不到写完的回复。
- **Post-processing**(生成后)：在回复之后运行，可以读取回复，部分结果类型还能修改回复。

有些结果类型会强制指定阶段。**Text rewrite**(文本改写) 会切到 **Post-processing**。**Prompt patch**(提示词补丁) 和 **Character activity**(角色活动) 会切到 **Pre-generation**。

Post-processing 智能体还会多出一个 **Turn data access**(回合数据访问) 区域，里面有两个开关：**Pre-generation injections**(生成前注入) 和 **Parallel agent results**(并行智能体结果)。打开它们，智能体就能读到同一回合内其他智能体的产出。

## Custom agent abilities

能力需要你主动开启。每项能力在你打开它的开关之前都用不了。

- **Create lorebooks**(创建世界书)：世界书类输出没有指定目标时，新建一本由智能体生成的世界书。
- **Edit lorebooks**(编辑世界书)：写入世界书条目，或返回世界书更新结果。
- **Edit chat messages**(编辑聊天消息)：替换生成的消息文本，或给消息添加续写选项。
- **Edit trackers**(编辑追踪器)：更新游戏、角色、用户角色或自定义追踪器的状态。
- **Change frontend styling**(更改前端样式)：在生成过程中应用临时的视觉样式。
- **Change chat backgrounds**(更改聊天背景)：更改并保存某个聊天的背景。
- **Change character sprites**(更改角色立绘)：更改聊天中显示的角色和用户角色表情。
- **Control media playback**(控制媒体播放)：控制 Spotify、YouTube 或本地音乐。
- **Control haptic devices**(控制触觉设备)：向已连接的触觉设备发送受限指令。
- **Edit about me details**(编辑“关于我”信息)：修改聊天专属的 About me 文本。改动公开卡片仍需你批准。
- **Trigger image generation**(触发图像生成)：把一段图像提示词发给图像生成器。
- **Access vectors and embeddings**(访问向量和嵌入)：使用向量上下文。向量能让 Marinara 按含义搜索文本。
- **Edit the main prompt**(编辑主提示词)：修改发给主模型的提示词。
- **Create character cards**(创建角色卡)：提议一张新的角色卡。只有在你审阅并接受之后，它才会被保存。
- **Choose active chat characters**(选择聊天中活跃的角色)：为当前的 Conversation(对话模式) 或 Roleplay(角色扮演) 回复，选择启用聊天里已加入的哪些角色。

如果开启了 **Edit lorebooks**，会出现 **Lorebook writer**(世界书写入) 区域。打开 **Allow lorebook entry writes**(允许写入世界书条目)，再在 **Target lorebook**(目标世界书) 里选一本世界书。智能体只能写入这一本。

## Result type

**Result type** 告诉 Marinara 该怎么读取智能体的回答。多数类型要求 JSON，这是一种用花括号和引号书写的文本格式。在你开启某个类型所需的能力之前，它会一直显示为灰色。

不需要能力的类型：

- **Context injection**：在生成前添加文本，或在生成后记录一条备注。最容易上手。

需要 **Edit chat messages** 的类型：

- **Text rewrite**：在回复之后替换消息文本。
- **Interactive choices**(互动选项)：给消息添加续写选项。

需要 **Edit trackers** 的类型（确切格式见[追踪器智能体可以返回什么](#what-a-tracker-agent-may-return)）：

- **Character Tracker**(角色追踪器)：更新在场角色。
- **Persona Stats**(用户角色属性)：更新用户角色的状态条和状态文字。
- **Custom Tracker**(自定义追踪器)：更新自定义追踪器的字段，可以只给出改动，也可以给出全新的完整列表。
- **Inventory Tracker**(物品追踪器)：更新货币、已装备的装具和随身携带的物品。
- **Game state**(游戏状态)：更新世界状态类的游戏数据。

其他类型各自需要一项对应的能力：

- **Lorebook update**(世界书更新)：创建或更新世界书条目（Edit lorebooks 或 Create lorebooks）。
- **Image prompt**(图像提示词)：让图像生成器画出一个场景（Trigger image generation）。
- **Prompt patch**：添加、前置或替换提示词段落（Edit the main prompt）。
- **Frontend style**(前端样式)：应用临时的样式效果（Change frontend styling）。
- **Background change**(更换背景)：选定并保存一张可用的背景（Change chat backgrounds）。
- **Sprite change**(更换立绘)：更改聊天中显示的表情（Change character sprites）。
- **Spotify control**(Spotify 控制)、**YouTube control**(YouTube 控制)、**Local music control**(本地音乐控制)：控制播放（Control media playback）。
- **Haptic command**(触觉指令)：向触觉设备发送受限指令（Control haptic devices）。
- **About me update**(About me 更新)：更新聊天专属的 About me 文本，并提出公开资料的修改建议（Edit about me details）。
- **Character card creation**(角色卡创建)：提议一张可编辑的角色卡，等你批准（Create character cards）。
- **Character activity**：选择当前回复使用的角色卡（Choose active chat characters）。它在回复之前运行，并且必须至少选中一个已加入聊天的角色。

<a id="what-a-tracker-agent-may-return"></a>

### 追踪器智能体可以返回什么

编辑追踪器的智能体可以只返回改动的部分，也可以返回全新的完整列表。只返回改动更短，而且智能体不会因为漏写而删掉字段。下面的例子针对 **Custom Tracker**，一开始有三个字段：`Coins` 是 12，`Torches` 是 3，`Reputation` 是中立。

要返回改动，把修改过的和新增的字段放进 `updates`，把要删除的名称放进 `removed`。两者可以只用一个。下面这个回答会修改 `Coins`，添加 `Rations`，删除 `Torches`，并让 `Reputation` 保持原样：

```json
{
  "fields": {
    "updates": [
      { "name": "Coins", "value": "10" },
      { "name": "Rations", "value": "4" }
    ],
    "removed": ["Torches"]
  }
}
```

简写形式省去 `fields`，效果相同：

```json
{
  "updates": [
    { "name": "Coins", "value": "10" },
    { "name": "Rations", "value": "4" }
  ],
  "removed": ["Torches"]
}
```

要替换所有字段，就返回一个列表。下面这个回答之后，只剩下 `Coins` 和 `Rations`。空列表会删除所有字段：

```json
{
  "fields": [
    { "name": "Coins", "value": "10" },
    { "name": "Rations", "value": "4" }
  ]
}
```

没有任何变化时，智能体可以返回 `{}`。

- **名称**：Marinara 按名称查找字段，大小写和多余的空格都不影响。没有名称的字段会被忽略。完整列表会按智能体写的样子保存每个名称（带锁定的字段除外），所以要让它使用准确的名称。
- **值**：文本要写在引号里。数字加不加引号都可以：Marinara 会把 `10` 保存为文本 `"10"`。
- **锁定**：[锁定](../roleplay/hud-and-trackers.md#lock-mode)的值保持不变。`removed` 不会删除它，不含该字段的列表也不会。所有追踪器结果类型都是如此。
- **阶段**：选择 **Parallel** 或 **Post-processing**。Marinara 不会保存 **Pre-generation** 智能体的追踪器结果。两者同时选用时，编辑器会显示一条说明。
- **显示位置**：在 Roleplay 里，智能体保存的内容会显示在 [HUD](../roleplay/hud-and-trackers.md#the-hud-widgets) 上，也会进入主提示词。不需要对应的可下载追踪器。你可以在 HUD 上编辑和锁定这些值。对于 **Persona Stats**，只要可下载的 **Persona Stats** 处于关闭状态，显示哪些内容就由智能体自己的 **Persona fields** 开关决定。

其他类型的用法相同，区别如下：

- **Character Tracker**：键是 `presentCharacters`。Marinara 按 `characterId` 查找角色；智能体没有给出 ID 时，按 `name` 查找。`updates` 里没写的信息会保留。完整列表会移除其中没有的角色。对其余角色，只保留列表写出的信息，以及自定义字段和属性。空列表不会改变任何内容。
- **Persona Stats**：键是 `stats`（状态条）和 `status`（状态文字）。智能体只能修改用户角色已有状态条的值。列表的作用和 `updates` 相同，所以没写的状态条会保留。新的状态条和 `removed` 会被忽略。超过状态条最大值的值会降到最大值，低于最小值（用户角色卡片没有另外设置时为 0）的值会升到最小值。在 **Persona fields**(用户角色字段) 里开启相应开关后，`pools`、`outfit` 和 `customFields` 才有效。
- **Inventory Tracker**：键是 `currencies`、`equipped` 和 `inventory`。每个键都可以接受改动或完整列表，没写的键会保留原有物品。添加到 `equipped` 的物品会从 `inventory` 中移除。简写形式只适用于追踪器里已有的物品。只要有一件物品没有名称，或 `qty` 小于 1，Marinara 就会拒绝整个回答。
- **Game state**：键是 `date`、`time`、`location`、`weather`、`temperature` 和 `worldCustomFields`。没写的键或值为 `null` 的键保持原样。在 `worldCustomFields` 里，列表会保留没有写出的字段，所以只有 `removed` 能删除字段。简写形式在这里不起作用。

### 让追踪器智能体读取当前的值

新建的自定义智能体看不到追踪器。在 **Context sources**(上下文来源) 下，把 **Tracker data**(追踪器数据) 设为 **All**(全部)，或者设为 **Pick**(选择) 并选中 **Custom fields**(自定义字段) 等部分。之后，智能体会以 JSON 形式在 `<current_game_state>` 里收到回复之前的值。选中 **Custom fields** 时，内容如下：

```json
{
  "playerStats": {
    "customTrackerFields": [
      { "name": "Coins", "value": "12" },
      { "name": "Torches", "value": "3" }
    ]
  },
  "fieldLocks": { "player.custom.name:Torches.value": true }
}
```

`fieldLocks` 列出锁定的值。你可以在 **Prompt template** 里使用这些名称，例如“更新 `customTrackerFields` 中有变化的字段。使用它们的准确名称。”

### 图像智能体在聊天中的控制项

拥有 **Trigger image generation** 能力的智能体会在 **Chat settings → Agents → Custom agents**(聊天设置 → 智能体 → 自定义智能体) 里多出两个控制项。

- **Image model**(图像模型)：只在这个聊天里为这个智能体覆盖图像连接。保持 **Agent default**(智能体默认值) 就会沿用智能体自己的设置。聊天的 **Image style**(图像风格) 也会作用于自定义智能体生成的图像。
- **Camera button**(相机按钮)：立即生成一张图像，不等激活关键词。如果智能体的模板决定不写提示词，你会看到一条错误通知，而不是图像。

## Activation keywords

默认情况下，智能体按它正常的节奏（也就是多久运行一次）运行。**Activation keywords**(激活关键词) 会在场景不相关时跳过智能体，省下 Token。

1. 在 **Activation keywords** 里每行填一个关键词或短语，例如 `tavern` 或 `secret door`。
2. 把 **Scan depth**(扫描深度) 设为要搜索的最近消息条数。默认是 5，最大是 200。

之后只有当这些消息里出现某个关键词时，智能体才会运行。框留空就关闭这个筛选。频率和激活问题仍然适用。

可下载的智能体也有同样的区域。见[激活关键词和问题](built-in-agents.md#activation-keywords-and-questions)。

## 挂载工具

智能体可以调用工具：工具是 AI 能执行的函数，用来获取或改动某样东西，再把结果读回来。这也叫函数调用。

1. 在智能体编辑器里打开 **Tools / Function calling**(工具/函数调用)，逐个开启想用的工具。列表里既有内置工具，也有你自己的工具。要自己做一个，见[自定义工具](../extending/custom-tools.md)。
2. 在 **Chat settings** 里打开 **Function calling**(函数调用)，开启 **Enable tool use**(启用工具调用)。少了这一项，智能体的工具一直不生效。

导入的智能体永远不会获得工具权限。先检查导入的智能体，再自己为它选好工具。

智能体每次运行最多进行 16 轮工具调用（服务器的 `MAX_TOOL_ROUNDS` 更低时则更少），之后就用手头已有的结果作答。一次只调用一个工具的模型，每次调用都要用掉一轮，所以要保存很多条目的智能体，应该在一次回复里发起多个调用。世界书回填每次运行最多可用 64 轮。

## 命名提示词选项

一个智能体可以带好几套提示词变体，这样每个聊天都能挑一套，而不必改动智能体。

1. 在 **Prompt template** 下找到 **Named prompt options**(命名提示词选项)。
2. 点击 **Add option**(添加选项)。
3. 给它起个名字，写一句简短说明，再写完整的提示词。

有人把这个智能体加进聊天时，会看到一个 **Prompt mode**(提示词模式) 下拉菜单，列出你的选项。如果你没有添加任何选项，就只有默认提示词可用。

<a id="other-settings"></a>

## 其他设置

- **Model override**(模型覆盖)：给这个智能体换一个模型，比如更便宜的模型。留空就使用 **Agents** 工作所用的模型，没有时使用聊天的模型。智能体会发送该连接上保存的生成参数。见[智能体参数](../prompts/generation-parameters.md#parameters-for-agents)。
- **Agent budget**(智能体预算)：**Context size**(上下文大小) 是智能体读取的最近消息条数（默认 5）。智能体会完整读取每条消息。如果模型的上下文放不下全部消息，会先略去最早的消息。**Max output tokens**(最大输出 Token 数) 是为智能体的回答预留的 Token 数（默认 4096，范围 128 到 32768）。
- **Add as prompt section**(作为提示词段落加入)：让智能体的最新输出可以作为一个段落放进提示词预设。
- **Context sources**(上下文来源)：智能体除了指令之外还会读取什么。**Characters**(角色) 和 **Persona**(用户角色) 各有三个选项：**Off**(关闭)、**Full card**(完整角色卡) 或 **Public face**(公开形象)。**Public face** 只发送名字和卡片的 **Public face** 字段。字段为空时，只发送名字。填写方法见[性格与故事](../characters/creating-and-editing-characters.md#personality--story)。多个智能体共用一个请求时，每项来源都会采用其中范围最广的选项：依次为 **Full card**、**Public face**、**Off**。
- **Previous output**(上一次输出)（位于 **Context sources** 下）：智能体会读取自己上一次成功的输出。开启 **JSON context output**(JSON 上下文输出) 时，返回 `{"text":"main prompt content","agent-context":"private continuation context"}`。只有 `text` 会进入主提示词。**Hide output as spoilers**(将输出作为剧透隐藏) 会让保存的输出保持折叠。重新生成时不会读取被替换的回合，已删除的消息和未选中的备选回复也不能提供上下文。

`{{user}}`、`{{char}}` 这类宏在 **Prompt template** 里同样有效。见[宏](../prompts/macros.md)。

## 完整实例

这个智能体会把每条回复改写成英式英语。

1. 命名为 `British English Editor`。
2. 在 **Custom agent abilities** 下开启 **Edit chat messages**。
3. 在 **Result type** 下选 **Text rewrite**。阶段会切换到 **Post-processing**。
4. 把下面这段粘贴进 **Prompt template**：

   ```text
   You are a copy editor. Rewrite the latest reply into British English.
   Change spelling and vocabulary only. Do not change the meaning, tone, or events.
   Return JSON with an "editedText" field holding the full rewritten reply,
   and a "changes" array of short notes describing what you changed.
   ```

5. 点击 **Save**。
6. 打开一个 Roleplay 聊天，在 **Chat settings** 里开启 **Enable agents**，再从 **Custom agents** 添加这个智能体。

每条回复之后，智能体会返回这样的 JSON：

```json
{"editedText":"The colour of the harbour caught her eye.","changes":[{"description":"color to colour, harbor to harbour"}]}
```

Marinara 用 `editedText` 替换回复。`changes` 里的说明会显示为一小段摘要。

<a id="import-and-export-agents"></a>

## 导入和导出智能体

要导出一个智能体，点击编辑器顶栏的 **Export agent**(导出智能体)（上传图标）。文件里包含智能体的提示词和设置，但永远不包含自定义工具的定义。要导出多个，在 **Agents** 面板的 **⋯** 菜单里用 **Select agents**(选择智能体)，选好后导出。

外部导入默认是锁住的。

1. 打开 **Settings → Advanced → Danger zone**(设置 → 高级 → 危险区域)，开启 **Allow custom agent imports**(允许导入自定义智能体)。不需要改 `.env`。
2. 在 **Agents** 面板里点击 **Import / Export**(导入 / 导出)，再点击 **Import**(导入)，选择智能体文件或文件夹。要改为从仓库同步智能体，见[添加自定义智能体仓库](agent-repositories.md#add-a-custom-agent-repository)。
3. 检查 Marinara 列出的权限清单。只批准这个智能体确实需要的权限。没勾选的能力保持禁用。

这个锁只影响来自文件、文件夹或自定义仓库的智能体。你自己创建的智能体，以及从 **Agent organizer**(智能体管理器) 安装的官方智能体，照常可用。每个导入的文件都会得到一个新的自定义身份，所以它无法顶替官方智能体。

出于安全考虑，Marinara 会忽略附带的函数，清空工具选择，清理临时 CSS，并在导入的智能体改动消息、追踪器、世界书、背景、立绘、媒体、触觉设备、About me 数据、提示词或图像之前，先核对已批准的能力。可信的函数要单独导入，检查之后再自己挂载到智能体上。把 **Danger zone** 开关关掉，导入的智能体就会停止运行。

<a id="activation-questions"></a>

## 激活问题

激活问题会询问最近的场景是否需要你的智能体。它能识别关键词漏掉的改述。它需要一个 **Decision model**(判定模型)，也就是回答是非问题的小模型。在 Connections(连接) 面板里选一个，见 [Decision 模型](../connections/decision-models.md)。**Decision model** 设为默认的 **None**(无) 时，问题字段保持禁用，带问题的智能体会像没有问题一样运行。

1. 打开这个自定义智能体。
2. 输入最多 500 个字符的 **Question**(问题)。其中可以使用 `{{user}}` 和 `{{char}}` 宏。
3. 把 **Run when probability is at least**(运行所需的最低概率) 设为这个智能体的阈值。“是”的概率达到这个值时智能体才运行，所以值越高，跳过的次数越多。编辑器会为你的模型给出推荐值：本地聊天模型和 Decision 账号为 0.5，大多数内置判定模型为 0.3 或 0.5，内置 Open-Jev 模型为 0.1。切换模型之后，用自己的聊天核对一下。见[阈值](../connections/decision-models.md#thresholds)。
4. 可选：在 **Show the decision model**(向决策模型展示) 下，选择要让问题查看的 **Pictures**(图片)（最新的 1 到 3 张）或 **Clips**(视频片段)，并用 **Ask only when a picture or clip is in**(仅在以下消息中有图片或视频片段时询问) 指定最近几条消息的范围。这需要能读取相应内容的内置判定模型（Liquid d1、Valen 或 Winnow，视频片段则需要 Valen 完整版）；否则选项会显示为灰色。设置范围后，如果该范围内没有图片或视频片段，这个回合就会跳过智能体。每张图片或每个视频片段都会让问题的回答变慢。见[图片和视频片段](../connections/decision-models.md#pictures-and-clips)。
5. 可选：设置 **Bypass the question after this many messages without a successful run**(连续指定消息数未成功运行后跳过问题)。经过这么多条消息后，问题就会被跳过，这样一个一直回答“否”的模型就无法让智能体从此再也不运行。关键词和频率仍然适用。

把问题写成关于最新消息的陈述，例如 `The latest message moves the scene to a new place.`，小模型回答它比回答 `Did the scene change?` 更可靠。见[编写陈述](../prompts/conditional-prompts.md#writing-statements)。

运行方式：

- 先检查关键词和频率，所以被跳过的智能体不会产生判定请求。扫描深度相同的问题会按阶段批量处理。
- **Scan depth** 同时决定关键词和问题使用哪些消息。
- 生成前和并行智能体使用回复之前的聊天。生成后智能体还能看到写完的回复。
- 超时、模型不可用或答案无效时，智能体正常运行。时限取决于模型类型，以及模型是否需要先推理。见[时限](../connections/decision-models.md#time-limits)。
- 带有激活问题或判定陈述的导入智能体会显示一条通知，链接到 Decision 模型指南。没有 Decision 模型时，只要关键词和 **Trigger cadence**(触发频率) 允许，智能体就会运行，提示词里的判定陈述按“否”处理。

激活问题对可下载的智能体也同样适用，但[激活关键词和问题](built-in-agents.md#activation-keywords-and-questions)中列出的例外除外。

<a id="decision-statements-in-the-agents-prompt"></a>

## 智能体提示词中的判定陈述

激活问题决定智能体是否运行。**Prompt template** 里的判定陈述控制运行中的智能体收到哪些指示。语法见[条件提示词](../prompts/conditional-prompts.md#asking-the-decision-model)：

```text
{{#if decision:"In the latest message, the characters move to a different location"}}
Update the location field.
{{else}}
Leave the location as it is.
{{/if}}
```

用它们可以在平静的回合发送更小的提示词。追踪器可以只在地点改变时更新地点。图像智能体可以只在场景改变时描述新图片。音乐智能体可以只在氛围转变时换曲。要从几组指示里挑一组，使用 `{{#if decision_choice:"The kind of scene in the latest message" == "combat"}}`，然后是 `{{else if decision_choice:"The kind of scene in the latest message" == "dialogue"}}`，依此类推。见[条件提示词](../prompts/conditional-prompts.md#asking-the-decision-model)。

- 生成前和并行智能体读取回复之前的聊天，并与主提示词共享答案。生成后智能体读取写完的回复，它们的陈述会带上这条回复重新询问。
- 重新运行智能体时，会复用同一回合、同一模型、同一组陈述下仍在缓存中的成功答案。见[答案复用](../prompts/conditional-prompts.md#answer-reuse)。
- 在智能体提示词里，`{{char}}` 会被替换为聊天中所有角色的名字，所以群聊里的 `{{char}} is angry` 会变成“Kaelen, Alyssa is angry”。请直接写出角色名，或者写“a character”。
- 没有答案时，陈述按否处理。要让 `{{else}}` 分支也说得通，因为很多用户没有 Decision 模型。

从 Marinara-Agents 安装的智能体也以同样的方式渲染提示词。

## 相关指南

- [智能体：聊天里的 AI 帮手](agents-overview.md)
- [智能体仓库与外部扩展](agent-repositories.md)
- [Decision 模型](../connections/decision-models.md)
- [可下载智能体参考](built-in-agents.md)
- [自定义工具](../extending/custom-tools.md)
- [宏](../prompts/macros.md)
