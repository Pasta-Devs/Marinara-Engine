# 发送消息与流式输出

输入一条消息，发出去，然后看着回复出现。可以附加文件、中断回复、重试，或在出错时查看错误提示。

## 发送消息

开始之前：你的聊天需要一个模型。见[连接 AI 服务商](../connections/connecting-to-a-provider.md)。

1. 在聊天底部的输入栏里打字。
2. 点击 **Send**(发送)；如果这个聊天模式开启了 **Send on Enter**(按 Enter 发送)，也可以按 <kbd>Enter</kbd>。

你的消息会先出现，接着回复以流式输出的方式逐步显示。同一个聊天同时只能生成一条回复。回复流式输出期间，**Send** 会变成停止按钮。

如果没有成功：聊天没有设置模型时，回复会立刻失败，并提示没有配置连接。在[聊天设置](chat-settings.md)里选一个。

### Send on Enter

它在 **Settings → General → Input & Editing**(设置 → 常规 → 输入与编辑) 里。每种聊天模式各有一个开关。设置保存在你修改它的设备上，所以手机和电脑可以不同。

| 聊天模式 | 默认 | 关闭时 |
| --- | --- | --- |
| Roleplay | 关闭 | 按 <kbd>Ctrl</kbd>+<kbd>Enter</kbd>(Mac 上是 <kbd>Cmd</kbd>+<kbd>Enter</kbd>) 发送。 |
| Conversations | 开启 | 按 <kbd>Ctrl</kbd>+<kbd>Enter</kbd>(Mac 上是 <kbd>Cmd</kbd>+<kbd>Enter</kbd>) 发送。 |
| Game | 开启 | 按 <kbd>Ctrl</kbd>+<kbd>Enter</kbd>(Mac 上是 <kbd>Cmd</kbd>+<kbd>Enter</kbd>) 发送。 |

Roleplay(角色扮演) 默认关闭，因为角色扮演的消息往往很长，需要换行。Professor Mari 有她自己的开关 **Enter sends to Professor Mari**(按 Enter 发送给 Professor Mari)，在 **Settings → General → Search and Professor Mari settings**(设置 → 常规 → Search 与 Professor Mari 设置) 里。

## 添加图片和文件附件

1. 点输入栏里的加号按钮。电脑上的菜单会在按钮上方打开，手机上则会从屏幕底部滑出面板。
2. 选择 **Attach files or photos**(附加文件或照片)，然后选一个文件。文件会以一个小标签显示在输入框上方。
3. 照常发送即可。

也可以直接把图片或文件粘贴或拖放到消息框里，无需打开菜单。

Marinara 接受图片、PDF 文件和纯文本文件（`.txt`、`.md`、`.markdown`、`.json`、`.jsonl`、`.csv`、`.log`、`.xml`、`.yaml`、`.yml`）。每个文件不能超过 20 MB。文件过大或类型不受支持时，Marinara 会拒绝它并给出提示。

想生成一张图片再发出去，见[生成图片](#generate-a-picture)。

只有支持视觉能力的模型才能看到图片。如果模型只能处理文本，就在 **Chat Settings → Advanced Parameters**(聊天设置 → 高级参数) 里开启 **Image captioning**(图像描述)。它默认关闭。开启后，Marinara 会用你选的模型把每张图片描述成文字，再用这段描述代替图片发出去。

<a id="generate-a-picture"></a>

## 生成图片

加号菜单 **Attach**(附加) 区域里的 **Generate a picture**(生成图片) 会用你的图像连接做一张图，并把它附到下一条消息中。输入 `/photo` 也能打开这个功能，命令后输入的文字用作描述。

1. 在 **What it shows**(画面内容) 中描述图片。描述会原样发给图像模型，同时带上聊天的风格方案和绘画风格。
2. 可选：在 **Who's in the picture**(画面中的角色) 下勾选画面中的角色。想画自己的用户角色就勾选 **Me**(我)。这些人的外观会加入描述。
3. 可选：开启 **Write the prompt for me**(帮我写提示词)。聊天的 Prompt Model 会根据描述和选中人物的外观编写图像提示词，不再原样发送你写的文字。它只读取描述和外观，不读取聊天。该开关的状态会在所有聊天中保留。如果聊天没有 Prompt Model 或模型失败，表单会说明原因，并且不会生成图片。
4. 选择 **Shape**(形状)：**Square**(方形)、**Wide**(横向) 或 **Tall**(竖向)。各形状分别使用 **Settings → Images & Video → Canvases**(设置 → 图像与视频 → 画布) 里的 **Portraits**、**Backgrounds** 和 **Illustrations** 尺寸，并维持选定的形状。
5. 选择 **Generate**(生成)。生成可能要花一分钟。在 **Settings → Images & Video → Overall Generations**(设置 → 图像与视频 → 通用生成设置) 里开启 **Review image and video prompts**(发送前显示媒体提示词) 后，会先显示提示词，供你查看和编辑。
6. 在 **How it's sent**(发送方式) 中选择模型会如何看待这张图。选择 **Sent in the chat**(在聊天中发送)，模型会知道你在聊天中发了这张图。选择 **Reference for the narrator**(给叙述者的参考图)，模型会把它当作你提供的参考图，不会视为故事的一部分。每次打开表单，Conversation 都默认选择 **Sent in the chat**，Roleplay 则默认选择 **Reference for the narrator**。模型通过你填写的描述了解这张图。
7. 选择 **Attach**。图片会像文件附件一样以小标签显示在输入框上方，并随下一条消息发出。

附加前，点 **Edit** 会在完整的图片查看器里打开图片，可以改提示词再生成一次。如果连接支持，也可以涂抹某个区域来编辑。**Attach** 使用关闭查看器时所显示的图片。点 **Change description**(修改描述) 可回到第一步。

关闭表单时，所有未附加的图片都会删除。切换聊天或刷新页面也会关闭表单并清理图片，以免尝试过的图片堆满聊天图库。已附加的图片会留在图库里。

使用 NovelAI 图像模型时，每个选中且有图片标签的人物都会有各自的角色描述，写入图像提示词。开启 **Write the prompt for me** 时，这些描述也由 Prompt Model 编写。确认提示词的界面会显示这些描述，确认后随提示词一起发送。

人物头像是否作为参考图发给图像模型，取决于聊天自己的设置：Conversation 用自拍设置，Roleplay 用 Illustrator 设置，Game 则用 Game 自己的设置。打开了 **Use as reference for illustrations**(用作插图参考) 的[角色设定图](../characters/sprites.md#character-sheet)，即使这项设置关闭也会发送。头像或设定图作为参考图发送过时，图片下方会有一行提示。

附加的图片会保留与图库的关联。点击已发送消息中的图片可打开查看器，查看提示词或用 **Regenerate**(重新生成)。新版本会替换消息里的图片；在图库中删除图片，消息中的图片也会移除。

Conversation 使用聊天的图像连接，和自拍一样。Roleplay 使用 Illustrator 智能体的图像连接。没有配置连接时，Marinara 会使用默认图像连接。

<a id="the-plus-menu"></a>

## 加号菜单

除了 **Attach files or photos** 和 **Generate a picture**，加号菜单还逐行列出最常用的[斜杠命令](slash-commands.md)，不用记命令名称。

| 区域 | Conversation | Roleplay |
| --- | --- | --- |
| **Attach** | **Attach files or photos**、**Generate a picture** | **Attach files or photos**、**Generate a picture** |
| **Fun**(娱乐) | **Selfie**、**Video message**、**Games**、**Roll dice** | **Illustrate**、**Video clip**、**Roll dice**、**Random event**、**HTML panel** |
| **Reference**(引用) | **Link with @** | 无 |
| **Chat**(聊天) | **Status**、**Remind me**、**New scene**、**Messages**、**Peek prompt**、**Help** | **Guide the reply**、**Impersonate**、**Speak as**、**Text a character**、**New scene**、**Messages**、**Peek prompt**、**Help** |

- **Games**、**Random event**、**Peek prompt** 和 **Help** 会立即执行，分别相当于输入 `/games`、`/random`、`/prompt` 或 `/help`。输入框里的文字原样保留。**Peek prompt** 会打开[提示词预览](peek-prompt.md)。
- 点击其他命令行会打开表单：电脑上是窗口，手机上则是从屏幕底部滑出的底部面板。表单会询问细节，并在 **Same as typing**(相当于输入) 下显示即将执行的命令。点主按钮执行命令，效果就像直接输入命令。输入框里原有的文字会保留。
  - **Video message**(视频消息) 会询问由谁发送视频。**Selfie** 会询问谁要入镜。你可以从聊天角色和代表你的用户角色的 **Me** 中任选若干人。第一个选中的人物发送自拍，其余的人一同入镜。表单还会询问你希望照片展示什么。
  - **Guide the reply**(引导回复) 会询问谁来回复，也可以选 **Anyone**(任何人)，还会询问剧情走向。
  - **Status** 会询问状态，聊天里有多个角色时还会询问要设置哪个角色。
  - **Roll dice**(掷骰) 初始值为 `1d20`，按钮范围从 d4 到 d100。可以输入任意骰子组合，例如 `2d6+3`。
  - **Remind me**(提醒我) 会询问等待时间（可用小时和分钟填写，也可以按 **15 min** 之类的按钮），以及提醒内容。
  - **Impersonate**(代写)（Roleplay）是个[子菜单](#submenus-and-more)。**Write it as a draft**(写成草稿) 会把回复放进消息框，方便你先修改。**Post**(发布) 则会写完后立即发送。两者都可以补充代写方向，也可以留空。**Impersonate prompt**(代写提示词) 显示当前聊天用于代写的指令。你可以修改它，也可以用 **Reset to default** 恢复默认指令。见[引导生成和 Impersonate](guided-and-impersonate.md)。
  - **Speak as**(以角色身份发消息)（Roleplay）会询问谁来发言以及要发什么消息。输入框里附加的文件会和该角色的消息一起发出，和 `/as` 一样。消息留空且没有附加任何文件，就由该角色自己写回复。
  - **Text a character**(Roleplay) 会问你发给谁、发什么，连接了 Conversation 时还会问发到所连聊天还是私聊。见[在故事里给角色发文字消息](connected-chats.md#text-a-character-from-the-story)。
  - **New scene**(新场景) 会询问场景中发生什么，留空则延续之前的对话。它和 `/scene` 一样，从聊天分出一个 Roleplay 场景。
  - **HTML panel**(HTML 面板)（Roleplay）会询问面板要展示什么。可以从 **Map**(地图)、**Letter**(信件)、**Notice board**(公告栏) 和 **Character sheet**(角色表) 开始。面板会渲染为不运行脚本的静态图片，因此无法交互。
  - **Messages**(消息) 是个子菜单，包含 **Hide messages**(隐藏消息)、**Unhide messages**(取消隐藏消息) 和 **Go to message**(跳转到消息)。前两项可以输入单条消息的编号，也可以输入范围的首尾编号，从聊天的第一条消息开始数。在 Roleplay 中，这两项都可以只对某个角色生效。**Go to message** 会询问一个编号，并滚动到那条消息。
  - **Illustrate**(绘制插图) 可以指定用于作画的消息范围（例如第 4 到 9 条）、入镜人物和要画的内容。你可以从聊天角色和 **Me** 中任选若干人，也可以一个都不选，由场景决定。范围留空就使用最近的消息。
  - 如果缺少内容，例如没有写提醒文字，表单会在该字段旁说明，并且不会执行命令。
  - 关闭表单时，输入的内容会保留在当前聊天中，直到执行命令。
  - 回复仍在生成时，表单的按钮不可用，直到回复结束。
  - 如果两个角色同名，命令无法区分，因此这两个角色都不能选。命令会把角色名误认成其他人的情况也一样，例如 **Selfie** 中名为 Me 的角色。**Illustrate** 会把人物写成列表，因此无法选择名字含逗号或引号的角色。如果有角色和你的用户角色同名，也不能选 **Me**。在 **Selfie** 中，名字含逗号或引号的角色可以发送自拍，却不能加入其他入镜人物的列表。表单会说明这一点，并请你先选这个角色。**Illustrate** 也不接受超过 100 个字符的名字。
- **Link with @**(用 @ 引用) 会输入 `@`，打开聊天中的角色列表，和直接输入 `@` 一样。

<a id="submenus-and-more"></a>

### 子菜单和 More

**Impersonate** 或 **Messages** 等带箭头的行会在菜单内显示选项。菜单保持打开，顶部的返回行会显示当前子菜单的名称。按 <kbd>Right arrow</kbd> 打开子菜单，按 <kbd>Left arrow</kbd> 或 <kbd>Escape</kbd> 返回。在顶层按 <kbd>Escape</kbd> 会关闭菜单。

点最后一行 **More**(更多)，可以看到所有命令行，每一行都有图钉。每一行初始都处于固定状态，因此显示在顶层。点行上的图钉（**Move … to More**）可将它移出顶层。它仍留在 **More** 中，可以用 **Keep … in the menu** 再次固定。要调整已固定命令的顺序，拖动该行的手柄，或将焦点移到手柄上，按 <kbd>Alt</kbd> + <kbd>Up</kbd> 或 <kbd>Down</kbd>。

Roleplay 和 Conversation 分别保留自己的固定设置。它们会随设置保存，因此你使用的每台设备上都显示相同菜单。

每行只会在聊天可以使用相应命令时显示。**Generate a picture**、**Selfie**、**Video message**、**Illustrate** 和 **Video clip** 需要 Illustrator 智能体。

用方向键在菜单里移动，按 <kbd>Enter</kbd> 选择，按 <kbd>Escape</kbd> 关闭。手机上，向下拉面板或点击面板外部即可关闭。

## 在消息中显示图库图片

附件是给模型看的，图库链接则是在消息文字里把图片显示给你看。消息支持 Markdown 图片语法，Marinara 会把 `card://` 链接解析到图库文件：

```text
![a caption](card://characters/<character-id>/gallery/<filename>.png)
```

在 Conversation 和 Roleplay 中，聊天的 **Gallery**(图库) 可以帮你插入链接：在它的搜索框中输入内容，再点击结果里的图片。你也可以把链接粘贴到消息、开场白和示例对话里。

引用角色自己图库里的图片时，使用可移植的 `card://self/gallery/<filename>` 形式。角色经过导出和导入后，它仍能正常工作。图库的 **Copy image reference**(复制图片引用) 按钮会生成这种链接。见[角色图库](../characters/galleries.md#reuse-a-gallery-image-in-messages-and-greetings)。

## 回复的流式输出

流式输出会把回复逐词显示出来，而不是一次性全部出现。这些设置在 **Settings → General → Responses**(设置 → 常规 → 回复) 里。

| 设置 | 默认 | 作用 |
| --- | --- | --- |
| **Enable streaming**(启用流式输出) | 开启 | 回复一边写一边显示。关闭后，模型写完时整段回复才会出现。 |
| **Streaming speed**(流式速度) | 50 | 1 到 100 的滑块。数值越低，打字机效果越慢。它不会改变模型写作的速度。 |
| **Trim incomplete sentences from the response**(裁掉回复中不完整的句子) | 关闭 | 保存回复前删掉结尾没写完的那句话。完整的回复和命令式结尾保持原样。 |

## 输入中和进度提示

在第一个字出现之前，你会看到角色名字后面跟着三个跳动的点。在群聊里，每个正在回复的角色名字都会显示。服务器准备提示词期间，会有一行进度提示轮换显示下面这些文案。有些步骤只在聊天用到对应功能时才执行，所以不一定每条都能看到。

- **Preparing context...**(准备上下文)
- **Building prompt...**(拼装提示词)
- **Scanning lorebooks...**(扫描世界书)
- **Recalling memories...**(唤起记忆)
- **Running agents...**(运行智能体)
- **Retrieving knowledge...**(检索知识)
- **Generating...**(生成中)

如果某个角色的状态是忙碌或离开，显示的就不是那三个点，而是等待提示。角色恢复可用后，回复才会开始。

短时间内发送的请求太多时，服务可能会拒绝请求。这时 Marinara 会先等待再重试，最多 6 次。等待期间，三个点旁边会有一行文字倒数秒数，并写明下一次是第几次尝试，例如 **Rate limited. Retrying in 12s (3/6)…**(请求过于频繁，12 秒后重试)。如果你的账号设了 **Requests per minute**(每分钟请求数) 上限，这一行也可能显示 **Pacing requests. Continuing in 4s…**(正在控制请求频率，4 秒后继续)。等待期间也可以中断回复。

## 查看模型的思考过程

有些模型会返回一段隐藏的推理过程，叫作“thinking”。回复带有这段内容时，消息上会出现一个大脑图标（**View model thoughts**(查看模型思考过程)）。点击它就能读到推理内容。

要让它生效，模型必须返回推理内容。有些模型会用纯文本标签把推理包起来。遇到这类模型，就在生成设置里设置 **Thinking Tags**(思考标签)，让 Marinara 能把推理和回复分开。见[生成参数](../prompts/generation-parameters.md)。

## 中断回复

点击停止按钮，也就是回复流式输出期间的 **Send** 按钮。已经输出的文字通常会保留。主动中断永远不会显示错误。

<a id="retry-without-retyping"></a>

## 不用重打就能重试

如果最后一条消息是你发的，而 AI 一直没有回复，就让输入框保持为空，点击 **Send**(或按 <kbd>Enter</kbd>)。Marinara 会开始生成一条新回复，不会多出一条重复的消息。在 Conversation(对话模式) 中，按钮在这种状态下会显示一个环形箭头。如果输入框里有草稿，**Send** 就会把草稿发出去。

在 Roleplay 中，即使 AI 已经回答过，空输入时点 **Send** 也会开始一条全新的回复。它不会接着上一条回复往下写。要延长上一条回复，用 `/continue`。见[消息操作](messages.md)。

## 生成出错时

回复失败时，屏幕顶部会弹出一条通知（一条简短的弹出消息），停留大约 15 秒。通知里的文字可以复制。对于某些错误，Marinara 会把它改写成下一步该怎么做：

| 原因 | 通知告诉你的内容 |
| --- | --- |
| 模型拒绝了一个它不支持的参数 | 打开 **Chat Settings → Advanced Parameters**，把该参数的 **Send** 关掉。 |
| 模型要求一个已关闭的参数 | 在同一个位置把 **Send** 重新打开。 |
| 回复返回的内容为空 | 再发一次你的消息。 |
| 已经有一条回复在生成 | 等它结束，或者用停止按钮中断。 |
| 没有配置连接 | 为这个聊天设置一个。 |

如果错误反复出现，见[故障排查](../TROUBLESHOOTING.md)。

## 网络慢和手机上的选项卡

长回复可能要花一些时间，你随时都可以中断它。在手机上，切到别处后浏览器可能会暂停聊天选项卡。如果当时回复正在流式输出，Marinara 会显示 **Finishing in background...**(正在后台完成)，然后检查服务器上的回复是否已经写完。如果回复还没出现，稍等片刻再刷新聊天。如果回复在你离开期间失败了，错误信息会告诉你原因。

## 相关指南

- [消息操作：编辑、删除、备选回复、重新生成](messages.md)：消息发出后可以做的操作。
- [斜杠命令参考](slash-commands.md)：加号菜单运行的所有命令，以及更多命令。
- [角色与用户角色图库](../characters/galleries.md)：可以在消息里展示的图片。
- [Marinara Engine 故障排查](../TROUBLESHOOTING.md)：反复出现的错误的解决方法。
