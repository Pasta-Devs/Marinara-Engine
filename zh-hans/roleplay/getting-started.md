# Roleplay 模式：入门

Roleplay(角色扮演) 是用来讲故事的聊天模式。它会在消息背后加上一块舞台（背景和角色立绘），还有一个显示故事细节的抬头显示（HUD）。智能体是跟着回复一起运行的帮手，比如追踪天气的智能体，或者挑选立绘的智能体。

想演一场故事，就选 Roleplay。想普通地发消息，选 [Conversation 模式](../conversation/getting-started.md)；想要带队伍、战斗和骰子的结构化游戏，选 [Game Mode](../game/getting-started.md)。不开图像生成时，Roleplay 就是纯文字聊天：立绘位留空，背景显示为纯色，HUD 照样追踪故事。

## 开始一段角色扮演

开始之前：在 **Connections**(连接) 面板里添加一个账号。见[连接 AI 服务商](../connections/connecting-to-a-provider.md)。

1. 点击顶栏的 **Chats**(聊天)，再点击 **RP** 选项卡。
2. 点击聊天列表顶部附近的 **Add**(添加)（**+** 按钮），它的提示文字是 **New Roleplay**(新建 Roleplay 聊天)。

聊天打开后，会同时打开 **Chat Settings**(聊天设置) 和一个五步的设置向导。只有账号是必填的，其余一切之后都能改。

1. **Name & Connection**(名称与连接)。给这段角色扮演起个名字（可选），并选择由哪个连接来回复。
2. **Pick a Preset**(选择预设)。预设决定提示词的结构和生成参数。默认预设适合大多数聊天。
3. **Persona & Characters**(用户角色与角色)。选择你的用户角色和场景里的角色。在这一步里，一个名为 **Create your persona**(创建你的用户角色) 的按钮可以通过几个问题替你创建用户角色。见 [Player Setup](../characters/interactive-onboarding.md)。
4. **Attach Lorebooks**(附加世界书)。世界书是一组世界设定，相关关键词出现时 AI 就会读到。可选。
5. **Enable Agents**(启用智能体)。选择这个聊天里要运行哪些智能体。之后可以在 **Chat Settings → Agents**(聊天设置 → 智能体) 里修改。
   全新安装不附带智能体。先从 **Agents → Agent Organizer**(智能体 → 智能体管理器) 安装想用的智能体，例如 **Background**(背景)、**Expression Engine**(表情引擎)、**World State**(世界状态) 或 **Combat**(战斗)。见[智能体：聊天里的 AI 帮手](../agents/agents-overview.md)。

完成后，你会看到带消息框的聊天。输入第一条消息并发送。

## 舞台：背景、立绘和 HUD

- **Background**(背景)：铺在消息后面的整屏图像，切换时会淡入淡出。**Background** 智能体可以每回合挑一张，你也可以给每个聊天固定一张。见 [Roleplay 背景](backgrounds.md)。
- **Sprites**(立绘)：舞台上的角色图片。每个开启了立绘的角色都可以出现。需要把立绘上传到角色卡上。没有立绘时，这个角色的立绘位就是空的。见[角色立绘](../characters/sprites.md)。
- **HUD**：你的追踪器（日期、时间、天气、位置、在场角色、物品、任务、属性）。在 **Chat Settings → Agents** 里开启。见 [Roleplay 的 HUD 与追踪器](hud-and-trackers.md)。

### 立绘显示控制

点聊天里的滑块按钮打开 **Chat Settings**，进入 **Agents**，找到 **Expression Engine** 卡片。这个智能体负责挑选立绘表情。至少有一个角色开启立绘之后，这些控件才会出现。

| 控件 | 作用 |
| --- | --- |
| **Sprite Source**(立绘来源) | 选择 **Expressions**、**Full-body**，或两者都选。至少要留一个开着。 |
| **Expression Size**、**Full-body Size** | 设置每种立绘的大小。 |
| **Expression Opacity**、**Full-body Opacity** | 设置每种立绘的透明程度。 |
| **Default Side**(默认站位) | **Left** 或 **Right**：新立绘一开始站在哪一边。 |
| **Expression Avatars**(表情头像) | 开启后，消息头像会使用角色当前的表情立绘。 |

立绘的大小、透明度、左右侧和位置只保存在当前浏览器里，不会同步到其他设备。

手动挪动立绘：

1. 点击 **Expression Engine** 卡片里的 **Arrange**(排列)，按钮会变成 **Done**(完成)。
2. 把立绘拖到想要的位置。松手时，每个立绘的位置都会保存。
3. 点 **Done**，或点立绘上方的小对勾结束。**Reset**(重置) 会清空所有自定义摆放。

想用输入的方式指定表情，发送 `/emote happy` 给整个场景设定表情，或发送 `/emote "Aria" angry` 只给一个角色设定。只发送 `/emote`，会列出每个角色可用的表情。

如果没有成功：角色需要上传过立绘库。没有立绘库，表情智能体照样在跑，只是没东西可显示。

## 聊天工具

聊天工具是 **Chat Settings** 里的各个区域：搜索、分支、摘要、活动上下文、Agent activity、Author's Notes 和 Gallery(图库)。用聊天里的滑块按钮打开它。每个区域的作用见[聊天设置](../chats/chat-settings.md)，弹出方法见[把区域弹出为独立窗口](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window)。

### Author's Notes

**Author's Notes**(作者注释) 是 AI 每次回复都会读到的一段笔记。它适合放长期有效的提醒，比如语气规则或者某个隐藏设定。

1. 打开 **Chat Settings**，展开 **Agents** 下方的 **Author's Notes**。
2. 写下笔记，例如：“把语气写得阴郁又悬疑。”
3. 拿不准的话，**Injection Depth**(注入深度) 保持原样就行。它决定笔记插在聊天里的哪个位置：0 表示放在最新一条消息之后，4 表示放在距末尾四条消息的位置。

笔记较长时，在电脑上拖动输入框的底角把它拉大。Author's Notes 在 Game Mode 和 Conversation 模式里的用法完全一样。

<a id="agent-activity"></a>

## 智能体活动

**Agent activity**(智能体活动) 显示聊天里的智能体做了什么。聊天用上智能体或 Advanced Memory 后，它就会出现。它在 **Chat Settings** 里是紧挨着 **Agents** 下方的独立区域，也出现在 Tracker Panel 底部，以及电脑上的 Trackers 窗口底部。

- **Activity**(动态) 选项卡：智能体保存下来的输出，也就是思维气泡。可以逐条关闭，或用 **Clear all**(全部清除) 一次清空。自定义智能体的输出也在这里。
- 智能体工作时，它的图标会变成转圈的加载动画。某个智能体失败时，图标上会出现一个圆点，直到你打开它为止。
- 失败的智能体会列出来，并附带重试按钮。这里还能停止正在运行的智能体、重跑追踪器，以及使用 **Clear Trackers**(清空追踪器)。
- **Injections**(注入) 选项卡：只有开启 **Debug mode**(调试模式) 时才显示（**Settings → Advanced**(设置 → 高级)）。它列出智能体加进上一条回复提示词的文本，例如 **Knowledge Retrieval**、**Knowledge Router** 或自定义智能体。片段可以查看和编辑；除了这两个 Knowledge 智能体的片段，其他片段还可以重跑。编辑只影响重新生成同一条回复时用到的内容，这样重新生成才可复现。它不会改动屏幕上已有的回复。

全部智能体见[智能体：聊天里的 AI 帮手](../agents/agents-overview.md)。推动剧情的智能体见 [Narrative Director 与 Secret Plot](narrative-director.md)。

## 战斗与场景

- Roleplay 带一层轻量的战斗。安装并添加 Combat 智能体，然后点输入框上方的 **Encounter**(遭遇战)。见[战斗遭遇战（Roleplay）](combat-encounters.md)。
- 场景是一条侧分支，用来插一段闪回或去一个支线地点。见[场景：分支出一段角色扮演](scenes.md)。
- 想引导剧情，见 [Narrative Director 与 Secret Plot](narrative-director.md)。
- 想按桌面规则游玩、带掷骰检定和人物卡，见[Roleplay：按规则集游玩](rulesets.md)。

## 挑选模型

聊天连接负责写角色的文字。更强的模型能在长场景里稳住角色的口吻。智能体连接跑的是读状态、挑表情这类结构化小任务，小模型容易做错。很多人把聊天放在强模型上，把智能体放在又快又便宜的模型上。如果 HUD 的数值或者立绘老是出错，就把智能体换到更强的模型上。采样参数见[生成参数](../prompts/generation-parameters.md)。

## 命令

<a id="turn-on-a-command"></a>
<a id="illustrations"></a>
<a id="sound-cues"></a>
<a id="artifacts-on-demand"></a>
<a id="whispers-and-secrets"></a>
<a id="notes-in-a-merged-group"></a>
<a id="your-private-notes"></a>
<a id="video-clips"></a>
<a id="character-interruptions"></a>

命令是角色可以自行执行的可选操作，写在回复中的简短方括号文本里，例如 `[illustrate: ...]`。角色可以展示[插图](commands.md#illustrations)和[视频片段](commands.md#video-clips)、播放[音效](commands.md#sound-cues)、制作[故事内的物件](commands.md#artifacts-on-demand)、[悄悄透露秘密](commands.md#whispers-and-secrets)、保存[私人笔记](commands.md#your-private-notes)、掷骰、发起战斗和[打断你](commands.md#character-interruptions)。在 **Chat Settings → Agents → Commands**(聊天设置 → 智能体 → 命令) 中[开启](commands.md#turn-on-a-command)。各个命令及其要求见 [Roleplay 命令](commands.md)。

## Echo Chamber

**Echo Chamber** 是一个可选智能体，会模拟一批实时观众，对你的场景做出反应。它像直播弹幕一样，定时发布新反应。在 **Chat Settings → Agents** 的 **Echo Chamber** 卡片上开启它。

- 电脑上，拖动标题栏可以移动它，拖动边缘可以调整大小。固定后它会保持打开。**X** 会把它收起为可以移动的按钮。
- 手机上，它最初以小窗口显示在消息上方。拖动标题栏可以移动它，拖动边缘或角落可以调整大小。**Pin**(固定) 让窗口在点击别处时也保持打开；**Lock**(锁定) 可以避免误移动。
- 它会使用 **Settings → Appearance → App Style**(设置 → 外观 → 应用样式) 中的 **Chat widget style**(聊天组件样式)。每个聊天都会记住自己的布局。

## CYOA 选项

CYOA 是 Choose Your Own Adventure(自选冒险) 的缩写。CYOA Choices 智能体默认关闭，而且只在 Roleplay 里有效。开启后，它会在回复之后加上可点击的选项按钮，点一个选项，它就作为你的下一条消息发出去。点击 **Re-roll**(重掷) 换一批新选项，或者点击 **Guided**(引导) 输入新的一批选项要做什么。想合并几个选项，或者先改一改再发，就在 **Settings → General → Input & Editing**(设置 → 常规 → 输入与编辑) 中开启 **Add CYOA choices to draft**(将 CYOA 选项添加到草稿)。之后点击选项只会把它的文字加进消息框。

## 故障排查

| 症状 | 解决办法 |
| --- | --- |
| HUD 里的某个值不对。 | 手动改掉它，再锁定，下一次运行就不会动它。见 [Roleplay 的 HUD 与追踪器](hud-and-trackers.md)。如果数值总是跑偏，换一个更强的智能体模型。 |
| 立绘不变。 | 检查这个角色有没有立绘库。也可以用 `/emote`。 |
| 背景一直不换。 | **Background** 智能体是从你的背景库里挑的，所以多加几张背景。见 [Roleplay 背景](backgrounds.md)。 |
| 重新生成的回复还是走错方向。 | 开启 **Debug mode**，打开 **Agent activity → Injections**，在重新生成之前编辑或重跑保存下来的片段。 |

更多帮助见 [Marinara Engine 故障排查](../TROUBLESHOOTING.md)。

## 相关指南

- [Roleplay 命令](commands.md)
- [Roleplay 背景](backgrounds.md)
- [Roleplay 的 HUD 与追踪器](hud-and-trackers.md)
- [战斗遭遇战（Roleplay）](combat-encounters.md)
- [Narrative Director 与 Secret Plot](narrative-director.md)
- [Roleplay：按规则集游玩](rulesets.md)
- [场景：分支出一段角色扮演](scenes.md)
- [角色立绘](../characters/sprites.md)
- [把 Conversation 聊天连接到 Roleplay 或 Game](../chats/connected-chats.md)
- [宏](../prompts/macros.md)
