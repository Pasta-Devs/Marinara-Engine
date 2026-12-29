# 聊天设置总览

**Chat Settings**(聊天设置) 是当前打开的聊天的选项面板：模型、角色、智能体、搜索、摘要、分支和图库都在这里。大多数设置只属于这个聊天。

<a id="opening-chat-settings"></a>

## 打开 Chat Settings

1. 打开一个聊天。
2. 点击 **Chat Settings** 按钮（滑块图标），面板随即打开。手机上，**Help**(帮助，即 **?**) 会显示图标说明。
3. 点击某个区域的标题即可展开，再点一次标题就会收起。

新建聊天时，Chat Settings 会自动打开。要关闭它，点击它的 **X**，或者再点一次滑块按钮。

手机上，按钮浮在聊天上方，可以拖到任意位置。想把它放到顶栏的 **More**(更多) 按钮旁边，可在 **Settings → Appearance → App Style**(设置 → 外观 → 应用样式) 中开启 **Chat Settings in the top bar**(将聊天设置放到顶栏)。

电脑上，滑块按钮最初位于聊天右上角。如果右侧显示着 Tracker Panel(追踪器面板)，它最初会改在那个面板的左边。Tracker Panel 是 Roleplay(角色扮演) 里的侧边面板，显示智能体（随回复一起运行的帮手）追踪的内容，比如场景中的角色。

滑块按钮可以拖到更顺手的位置，拖动时它会自动吸附，与附近的聊天按钮对齐。电脑上按住 <kbd>Alt</kbd> 可以自由放置。每个聊天都会记住按钮位置。按钮上的小圆点表示智能体正在工作。在启用了 Advanced Memory Recall 的 Roleplay 聊天里，按钮另一角的常亮圆点表示有些场景记忆需要处理，见[修复记忆问题](../agents/advanced-memory.md#fixing-memory-problems)。

第一次打开聊天时，会播放一段短视频，介绍如何排列按钮和窗口。点击 **Got it**(知道了)。之后在其他聊天里或刷新页面后，这段视频都不会再出现。要在某个聊天里一直隐藏布局提示，点击提示旁的 **X**，也就是 **Hide these tips for this chat**(在此聊天中隐藏这些提示)。

## 查找设置

Chat Settings 顶部的搜索框可以查找区域和区域里的设置，收起的区域也能搜到。

1. 在 **Search settings…**(搜索设置) 里输入几个词，比如 `recollections`。
2. 选一个结果。每个结果下面都会显示它所在的区域。

你会看到：对应的区域展开，Chat Settings 滚动到这个设置，并用一圈轮廓短暂标出它。如果某个开关处于关闭状态，导致这个设置被隐藏，轮廓会标出那个开关，并有一条提示告诉你要打开哪个开关。搜索永远不会改动任何设置。

用键盘时，按 <kbd>↓</kbd> 进入结果，按 <kbd>Enter</kbd> 选中一个。按 <kbd>Esc</kbd> 清空搜索。

## 把区域放在 Quick Access 里

1. 点击区域名称旁边的图钉，比如 **Pin Translation to Quick Access**(把 Translation 固定到快速访问)。
2. 这个区域会以按钮的形式出现在搜索框下方。点击它就能打开那个区域。

要调整顺序或移除某个区域，点击按钮旁边的 **Edit**(编辑)，然后使用箭头或 **X**。完成后点击 **Done**(完成)。Quick Access 和你的其他设置一起保存，所以刷新后依然保留。每个聊天只显示已固定区域中它自己拥有的那些。

## 各区域一览

能看到哪些区域取决于聊天模式。**Impersonate**(代写) 区域的说明见[引导生成与 Impersonate](guided-and-impersonate.md)。

- 设置方案栏：套用或保存一组聊天设置。见[设置方案](settings-profiles.md)。（Conversation(对话模式) 和 Roleplay）
- **Search messages**(搜索消息)：按文字查找消息，或用 `#` 加消息编号查找。它的 **Bookmarks**(书签) 和 **Trash**(回收站) 选项卡分别列出加了书签和已删除的消息。（Game(游戏模式) 中没有）
- **Chat Name**(聊天名称)：聊天列表里显示的名字。点击即可改名。这个名字永远不会发给模型。
- **Chat Branches**(聊天分支)：切换、改名、导出和导入分支。见[聊天分支](branches.md)。
- **Connection**(连接)：这个聊天由哪个模型回复。见下文。
- **Card Field Alternatives**(卡片字段替代版本)：为此聊天选择卡片字段的替代版本。见[在指定聊天中使用替代字段](../characters/creating-and-editing-characters.md#use-an-alternative-field-in-selected-chats)。
- **Prompt Preset**(提示词预设)：这个聊天保存的提示词结构。在游戏中，这里还提供故事风格、暴力程度、内容边界和分级指南。见[在游戏中修改这些设置](../game/story-settings.md#change-them-during-a-game)。
- **Preset Variables**(预设变量)：此聊天中提示词预设变量的选项。见[预设变量](../prompts/preset-variables.md)。（Roleplay，预设包含变量时。）
- **Advanced Parameters**(高级参数)：为这个聊天覆盖温度之类的生成设置。见[生成参数](../prompts/generation-parameters.md)。
- **Persona**(用户角色)：你扮演谁。见[在聊天里选择用户角色](../characters/choosing-your-persona.md)。（Conversation 和 Roleplay）
- **Characters**(角色)：聊天里的角色。（Conversation 和 Roleplay）
- **Wardrobe**(衣橱)：每个角色和用户角色在此聊天中穿着的服装和 Form(形态)。每个项目的菜单会显示它的描述。没有选择服装时，角色会穿角色卡的默认服装，菜单显示 **Default (name)**(默认（名称）)。选择 **None**(无) 可以脱下它。有自己文字描述的 Form 也会脱下默认服装。默认服装还会按自己的名称列出。按名称选择它时，会把它作为完整服装应用在任何 Form 之上，并在聊天历史之后加入这套服装的提醒。穿着项目旁边的展开按钮会显示完整内容，**Edit in card**(在角色卡中编辑) 会打开角色卡里的该项目。见[衣橱：服装与变身](../characters/wardrobe.md#wear-an-item-in-a-chat)。（仅在聊天里的角色卡有衣橱时显示）
- **Ruleset**(规则集)：按桌面规则集游玩聊天，带掷骰检定和人物卡。见[Roleplay：按规则集游玩](../roleplay/rulesets.md)。（Roleplay）
- **Party**(队伍)：取代 **Persona** 和 **Characters**，把两者合并在一处。（Game）
- **Group Chat**(群聊)：群聊里谁来发言。见[群聊](group-chats.md)。（有多个角色的聊天）
- **Chat scenario override**(聊天场景覆盖设置)：让这个聊天使用自己的场景，取代角色原有的场景。见[Chat scenario override](group-chats.md#chat-scenario-override-roleplay)。（只有一个角色的 Roleplay。在群聊里，这个输入框在 **Group Chat** 中。）
- **Scoped Regex Scripts**(限定正则脚本)：按聊天控制属于某个角色的正则脚本。见[正则脚本](../extending/regex-scripts.md#the-per-chat-scoped-regex-scripts-setting)。（只有聊天中的角色带有限定脚本时才显示）
- **Chat Variables**(聊天变量)：用 `{{name}}` 重复使用的命名文本。见下文。
- **Connected Chats**(关联聊天)：把一个聊天和另一个聊天关联起来。见[关联聊天](connected-chats.md)。
- **Lorebooks**(世界书)：挂上世界设定。见[世界书总览](../lorebooks/overview.md)。
- **Chat Summary**(聊天摘要)：查看和生成摘要。见[记忆功能与聊天摘要](../agents/memory.md#chat-summary-roleplay)。（适用摘要的聊天）
- **Active Context**(活动上下文)：显示这个聊天里启用的世界书、Chat Summary 条目和其他上下文。见 [Token 预算与递归](../lorebooks/token-budgets.md#seeing-skipped-entries-in-active-context)和[查看回复用了哪些摘要](../agents/memory.md#see-which-summaries-a-reply-used)。
- **Agents**(智能体)：开启帮手。见[智能体：聊天里的 AI 帮手](../agents/agents-overview.md)。
- **Agent activity**(智能体活动)：显示智能体做了什么。可以重新运行追踪器、重试或停止智能体，以及清空追踪器。见[智能体活动](../roleplay/getting-started.md#agent-activity)。（Roleplay，开启了智能体或 Advanced Memory 时）
- **Author's Notes**(作者注释)：模型每轮都会读取的一段笔记。见 [Author's Notes](../roleplay/getting-started.md#authors-notes)。（Roleplay）
- **Background**(背景)：聊天的背景图片。（Roleplay 和 Game）
- **Gallery**(图库)：聊天的图片和视频。见[场景背景与图库](../media/scene-backgrounds.md)。
- **Widgets**(小组件)：游戏中显示哪些 HUD 小组件。（Game）
- **Combat Style**(战斗风格) 和 **Icon packs**(图标包)：战斗的进行方式，以及本局游戏图标使用的图像。（Game。）
- **Scene Instructions**(场景指令)：场景聊天的指令。见[场景：为 Roleplay 开分支](../roleplay/scenes.md)。（场景聊天。）
- **Impersonate**：`/impersonate` 命令的设置。（Roleplay）
- **Memory Recall**(记忆功能)：记住聊天中较早的内容。见[记忆功能与聊天摘要](../agents/memory.md)。（Lite 版没有）
- **Function Calling**(函数调用)：让模型在这个聊天里使用工具（函数）。
- **Translation**(翻译)：消息自动翻译。见[消息翻译](../integrations/message-translation.md)。

Conversation 聊天还有 Autonomous Messaging(自主消息，角色会先给你发消息)、Commands(命令，角色自己采取的行动) 和 **Automatic Summarization**(自动摘要) 几个区域，见 [Conversation 模式：入门](../conversation/getting-started.md)。

## 为聊天选择模型

**Connection** 区域决定这个聊天由哪个模型回复。所选模型只改变这个聊天。

1. 打开 **Chat Settings** 和其中的 **Connection** 区域。
2. 点击 **Model**(模型) 字段，它显示当前模型。
3. 看看它是否显示这个聊天跟随 **Main**(主模型)。Main 是你在 **Connections**(连接) 里设置的默认模型。
4. 选择一个模型。这个选择器和聊天输入框里的模型按钮相同。屏幕空间足够时，当前模型显示在最上方，下面是加了星标的模型和最近用过的模型。可以跨模型和账号搜索，也可以点击某个账号查看它的模型。列表较长时会先折叠起来，收在 **Browse all N models**(浏览全部 N 个模型) 后面。

**Follow Main**(跟随主模型) 会清除这个聊天自己的选择，这样你更换 Main 时，这个聊天也会跟着变。**Shuffle**(随机轮换) 每条回复都从你的池子里换一个模型，见 [Shuffle](../connections/organizing-connections.md#shuffle)。如果某个账号缺密钥或已关闭，选择它的模型会带你到可以修复问题的地方。要添加账号，见[连接 AI 服务商](../connections/connecting-to-a-provider.md)。

## 使用聊天变量

聊天变量就是给一段文本起的名字。例如，添加名为 `char1`、值为 `Mary` 的变量，然后在消息里写 `{{char1}} walks in.`，模型读到的就是“Mary walks in.”

1. 打开 **Chat Settings** 和其中的 **Chat Variables** 区域。
2. 点击 **Add variable**(添加变量)，然后填写这一行的 **name**(名称) 和 **value**(值)。
3. 按 <kbd>Enter</kbd> 或点击输入框外部即可保存。垃圾桶按钮会删除变量。

消息里仍然显示输入的标签，只有模型看到的是值。命名规则及变量如何与 `{{setvar}}` 配合使用，见[聊天变量](../prompts/macros.md#chat-variables)。

变量很多时，点击 **Search and edit all in the State Editor**(在 State Editor 中搜索并编辑全部)。它会列出所有变量，你可以搜索、编辑、以 JSON 一次粘贴许多变量，并在保存前查看改动。见 [State Editor](../roleplay/hud-and-trackers.md#the-state-editor)。

## 设置方案

设置方案就是一组保存下来的聊天设置，可以套用到别的聊天上。方案栏位于面板最上方，Game 中不显示。保存、套用、导入、导出和指定默认方案，见[设置方案](settings-profiles.md)。

## 帮助、追踪器和 Reset View

这些按钮在标题栏里。

- **Help**(即 **?**) 显示解释聊天控件的标签。手机上会先关闭 Chat Settings。要隐藏它，关闭 **Settings → General → App Behavior → Chat Help button**(设置 → 常规 → 应用行为 → 聊天帮助按钮)。
- **Reset View**(重置视图)（环形箭头）会先让你确认，再恢复此聊天的初始布局。见[每个聊天保留自己的布局](windows-and-layouts.md#each-chat-keeps-its-own-layout)。
- **Favorite layout**(收藏布局，星标) 把这套排列保存给新聊天使用。见[为新聊天选择布局](windows-and-layouts.md#choose-a-layout-for-new-chats)。
- **Tracker Panel**(骰子) 在使用智能体或 Advanced Memory 的 Roleplay 聊天中开关这个面板。电脑上它显示在聊天旁边；手机或平板上，由一个可移动按钮打开。它也会改变 **Settings → Appearance**(设置 → 外观) 里的 Tracker Panel 偏好。

Tracker Panel 没有显示时，电脑上的追踪器改用 [Trackers 窗口](../roleplay/hud-and-trackers.md#the-trackers-window)。消息旁空间不足时，它最初会显示为一个小小的 **Trackers**(追踪器) 按钮。用骰子按钮可以重新显示 Tracker Panel。

## 窗口与布局

<a id="popping-a-section-out-into-its-own-window"></a>
<a id="control-windows-and-their-buttons"></a>
<a id="choosing-a-layout-for-new-chats"></a>
<a id="moving-pinning-and-locking-the-window"></a>
<a id="each-chat-keeps-its-own-window-layout"></a>
<a id="the-phones-chat-tools-menu"></a>
<a id="changing-how-chat-windows-look"></a>

在电脑上，Chat Settings 是一个可以[移动、调整大小、固定和锁定](windows-and-layouts.md#move-pin-and-lock-a-chat-window)的窗口，也可以把[任意分区弹出](windows-and-layouts.md#pop-a-section-out-into-its-own-window)为独立窗口。[每个聊天会记住自己的布局](windows-and-layouts.md#each-chat-keeps-its-own-layout)，**Reset View** 旁的星标可以保存[收藏布局，供新聊天使用](windows-and-layouts.md#choose-a-layout-for-new-chats)。见[窗口、面板与布局](windows-and-layouts.md)，其中也介绍了[手机上的聊天工具菜单](windows-and-layouts.md#the-phones-chat-tools-menu)和[更改聊天窗口的外观](windows-and-layouts.md#change-how-chat-windows-look)。

## 相关指南

- [窗口、面板与布局](windows-and-layouts.md)：移动、固定和弹出聊天窗口，以及保存布局。
- [设置方案](settings-profiles.md)：保存聊天设置并应用到其他聊天。
- [聊天分支](branches.md)：**Chat Branches** 分区。
- [群聊与群组对话](group-chats.md)：**Group Chat** 分区。
- [将 Conversation 连接到 Roleplay 或 Game](connected-chats.md)：**Connected Chats** 分区。
