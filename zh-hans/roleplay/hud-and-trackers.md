# Roleplay 的 HUD 与追踪器

在 Roleplay(角色扮演) 聊天里，HUD(抬头显示) 实时显示故事的细节：时间、天气、谁在场、你的属性、物品和任务。任何值都可以手动修正，也可以锁定某个值，让 AI 不再改动它，还可以随时重跑某个追踪器。

这些值来自追踪器智能体。智能体是跟着回复一起运行的帮手。追踪器智能体盯着故事，在每条消息之后更新 HUD 的一部分。只有对应的智能体，或更新同一追踪器的[自定义智能体](../agents/custom-agents.md)在这个聊天里开启，小组件才会显示。

## 开启 HUD

开始之前：从 **Agents → Agent Organizer**(智能体 → 智能体管理器) 安装需要的追踪器智能体，例如 **World State**。

1. 用聊天里的滑块按钮打开 **Chat Settings**(聊天设置)。
2. 进入 **Agents**(智能体)，开启 **Enable Agents**(启用智能体)。
3. 从开关下方的列表里添加智能体。想要一个基础的 HUD，先添加 **World State**。想要更多，再添加 **Persona Stats**、**Character Tracker** 或 **Quest Tracker**。
4. 发送一条消息。

回复之后，追踪器就会出现。手机上会看到 **World State** 按钮。电脑上会看到 **Tracker Panel**(追踪器面板) 或 **Trackers** 窗口（见下文）。小组件表格列出了每个小组件由哪个智能体提供。

如果没有成功：一个追踪器智能体都没开的话，HUD 不会显示任何小组件。检查 **Enable Agents** 是否开启。

## HUD 出现在哪里

手机上，追踪器是可以移动的 **World State** 和 **Player & Tracker** 按钮。点一个按钮打开它的面板，点 **X** 关闭。World State 有了内容后，它的按钮会显示一条小横幅，上面有地点、日期、时间、天气和气温。浮动按钮可以拖到任意位置，聊天会记住你放的位置。它们会使用 **Settings → Appearance → App Style**(设置 → 外观 → 应用样式) 中的 **Chat widget style**(聊天组件样式)。如果不想让 World State 按钮浮在聊天上方，可在 **Settings → Appearance → Tracker Panel**(设置 → 外观 → 追踪器面板) 下开启 **World State in the top bar**(将世界状态放到顶栏)。按钮随后会固定在顶栏，无法拖动。

电脑上，同样的追踪器会出现在下面两个位置之一：

- **Tracker Panel**：消息旁边的侧边面板，默认开启。**Chat Settings** 标题栏里的骰子按钮用来开关它。
- **Trackers** 窗口：一个可以移动的窗口，Tracker Panel 关闭时由它来放追踪器。

两者同一时间只会用一个。见 [Tracker Panel](#the-tracker-panel) 和 [Trackers 窗口](#the-trackers-window)。

<a id="the-hud-widgets"></a>

## HUD 小组件

| 小组件 | 需要的智能体 | 显示内容 |
| --- | --- | --- |
| **World State** | World State | 地点、日期、时间、天气、气温，以及自定义的世界字段 |
| **Persona Stats** | Persona Stats | 用户角色的状态条和一行状态文字，开启相应选项后还会显示 RPG 资源、服装及自定义字段 |
| **Present Characters** | Character Tracker | 场景里有谁，附带心情、外貌和自定义字段 |
| **Inventory** | Persona Stats | 身上携带的物品及数量 |
| **Inventory Tracker** | Inventory Tracker | 货币、已装备的装具和随身携带物品的独立清单 |
| **Active Quests** | Quest Tracker | 当前的目标 |
| **Custom Tracker** | Custom Tracker | 自己命名的字段，比如计数器或货币 |

**Inventory**(物品栏) 小组件来自 **Persona Stats** 智能体，所以开启它就能同时得到这两个。**Inventory Tracker** 是独立的。它把条目分成 **Currencies**、**Equipped** 和 **Inventory** 三组，已装备的装具绝不会列两次。

每个条目显示为一个圆角小标签。`×4` 这样的数量只有大于 1 时才显示。要修改只有 1 个的条目的数量，打开添加模式或锁定模式：两者都会在每个条目上显示数量控件。添加模式就是 Tracker Panel 顶栏里的 **+** 按钮。[锁定模式](#lock-mode)见下文。

没有表中的智能体，[自定义智能体](../agents/custom-agents.md#what-a-tracker-agent-may-return)也能让小组件显示出来。显示哪一个由它的 **Result Type**(结果类型) 决定。**Game State** 对应 **World State**。**Persona Stats**、**Character Tracker**、**Inventory Tracker** 和 **Custom Tracker** 对应同名智能体的小组件。

**Present Characters** 最多显示 3 个角色 emoji，外加一个“+N”计数。**Inventory** 和 **Custom Tracker** 会把各自的条目逐条轮播。

## 编辑追踪器数值

每个字段都能编辑，所以 AI 写错的值可以直接改正。改动会立即保存。下一条回复会从你修正后的值开始；重新生成你修正过的那条回复，或为它生成新的备选回复时，也是如此。

1. 打开追踪器：手机上点它的按钮；电脑上在 Tracker Panel 或 Trackers 窗口里打开它的区域。
2. 点击值，输入新值。在手机上的 **Player & Tracker** 中，要点两次这个值。
3. 文字较长时，点击 **Expand editor**(展开编辑器，字段上方的两个箭头)，在大编辑器里书写。手机上它会占满屏幕。关闭它就会保存。

编辑 **Look**、**Outfit**、**Thinks**、世界数值、自定义字段或任务这类文字时，会出现 **Expand editor**。如果字段只有一行，带换行的文字会直接在大编辑器里打开。如果编辑器打开期间有回复改动了这个字段，关闭时会保留你输入的文字；如果你什么都没输入，则保留回复里的文字。如果回复改写或删除了你正在编辑的任务目标，编辑器会直接关闭，不保存。弹出到独立浏览器窗口的追踪器没有 **Expand editor**。

- **World State**：**Location**、**Date**、**Time**、**Weather**、**Temperature** 和自定义的世界字段。
- **Persona Stats**：一行 **Status**，以及若干带名字的状态条，每条有当前值和最大值。状态条可以增删。[用户角色卡片上设置了区间](../characters/colors-and-stats.md#say-what-a-status-bar-means)的状态条还会显示当前区间的名字。设置了最小值的状态条会显示两端的值，数值始终在两端之间。在智能体的 **Persona fields**(用户角色字段) 中开启相应选项后，状态条下面还会显示一行 **Outfit**(服装)、自定义字段，以及 HP 和 MP 等 RPG 资源。编辑和锁定方式与状态条相同。资源来自用户角色，自定义字段名称来自智能体的设置。
- **Present Characters**：增删角色。修改每个角色的 emoji、名字、**Mood**、**Look**、**Outfit**、**Thinks**(内心想法) 和自定义字段。每个角色都可以上传头像。**Auto** 按钮用来开关“Auto-generate avatars”。
- **Inventory**：增删物品，修改名称和数量。
- **Inventory Tracker**：在 **Currencies**、**Equipped** 和 **Inventory** 下增删条目。要把物品挪到另一组，先删掉它，再在那一组里添加。
- **Active Quests**：增删任务。每个任务都有带复选框的目标。
- **Custom Tracker**：增删字段，或修改字段的名称和值。

想一次修正很多值，用 [State Editor](#the-state-editor)。

<a id="lock-mode"></a>

## 锁定模式

每个回合之后，追踪器智能体都会覆盖 HUD 里的值。锁定模式让你可以保护某个值。下一次自动运行不会改动锁定的字段。当 AI 总是把某个值改错时，就用锁定模式。

1. 打开追踪器。
2. 点击追踪器顶部附近的锁定开关（提示文字是 **Enter lock mode**）。每个可编辑的值旁边都会出现一个小锁按钮。
3. 点击那个值旁边的锁按钮（提示文字是 **Lock field**）。锁定的字段带有标记。

再点一次同一个按钮即可解锁（**Unlock field**）。再点一次顶部的开关就退出锁定模式（**Exit lock mode**）。锁定模式对整个 HUD 生效，在一个追踪器里打开它，所有地方都会显示锁按钮。

锁定对编辑追踪器的[自定义智能体](../agents/custom-agents.md#what-a-tracker-agent-may-return)同样有效。

追踪器可能已经把某人列为配角。如果你随后在聊天里为他们添加了角色卡，追踪器下次运行时会把该条目关联到这张卡，并保留条目的锁定状态和隐藏字段。角色卡保留自己的头像。如果卡片的 **Other names** 列有较短的名字，这个名字就会关联到角色卡，追踪器继续显示故事里用的名字。

## 重跑某个追踪器

想让追踪器现在就更新，而不是等下一条消息，点击它里面的圆形箭头按钮。它只针对最新的回合重跑这一个追踪器。提示文字会写明是哪个追踪器，比如 **Re-run world state tracker only**。只由自定义智能体更新的追踪器没有这个按钮。

想让某个追踪器只在你要求时运行，打开 **Chat Settings → Agents → Trackers Control**(聊天设置 → 智能体 → 追踪器控制)，在 **Individual tracker schedule**(单独的追踪器运行计划) 下开启这个追踪器。手动追踪器不会在每次回复之后运行。

只要至少有一个手动追踪器，就会出现一个刷新按钮：手机上在 HUD 行里，电脑上在 Trackers 窗口标题旁。点它可以为当前回合运行这些手动追踪器。

重跑全部追踪器、重试失败的智能体和使用 **Clear Trackers**(清空追踪器)，都在 **Agent activity** 里。见[智能体活动](getting-started.md#agent-activity)。

> **警告：** **Clear Trackers** 会清除这个聊天的全部世界追踪状态，而且无法撤销。

<a id="fill-in-trackers-from-earlier-messages"></a>

## 用以前的消息补全追踪器

追踪器只读取最新的消息。在很长的聊天里开启追踪器，或者添加了状态条或自定义字段之后，用 **Backfill Trackers**(补全追踪器) 让它把错过的消息读一遍。

开始之前：先为这个聊天开启追踪器。补全会向模型发送很多请求，所以先看看窗口里显示的次数。

1. 打开[智能体活动](getting-started.md#agent-activity)，点击 **Re-run Trackers**(重跑追踪器) 下面的 **Backfill Trackers**。
2. 在 **Trackers**(追踪器) 下，取消勾选不需要运行的追踪器。
3. 在 **Messages**(消息) 下，选择 **Whole chat**(整个聊天)，或者选择 **Last messages**(最近的消息) 并填一个数字。如果你用 **Mark as new start**(标记为新起点) 标记过某条消息，整个聊天就从那条消息算起。对 AI 隐藏的消息不会读取。
4. 设置 **Messages per step**(每步消息数)。追踪器每次读取这么多条消息，从旧到新。
5. 查看最下面一行，比如 “12 steps, about 12 requests.”（12 步，约 12 次请求），然后点击 **Start Backfill**(开始补全)。

窗口会显示追踪器正在读取哪些消息。你可以关掉它继续看聊天，但在补全结束之前不能发送消息。想再看到它，在 Agent activity 里点击 **Show Backfill Progress**(显示补全进度)。完成后会有一条提示，追踪器会显示新的值，这些值保存在最新的回复上。

- **Keep values that are already filled in**(保留已经填好的值，默认开启)：只填写空着的，或仍是初始值的内容。想替换现有的值就关掉它。无论开关，[锁定的字段](#lock-mode)都保持原来的值。
- **Messages per step**：5 到 100，默认 20。每步消息少一些，能捕捉更多细节，也适合上下文窗口（模型一次能读的文字量）较小的模型。每步消息多一些，请求次数更少。

结束之前不会保存任何内容。如果你点击 **Stop**(停止)、关闭 Marinara，或者某一步连续失败两次，追踪器会保持原样。

如果没有成功：错误信息会写明追踪器没能读取的是哪些消息。减少 **Messages per step** 再试一次，或者给追踪器智能体换一个上下文窗口更大的模型。

<a id="the-trackers-window"></a>

## Trackers 窗口

电脑上，Tracker Panel 关闭时，追踪器改用 **Trackers** 窗口。消息旁有足够空间，它就在左边打开；否则最初显示为聊天左上角的一个小型 **Trackers** 按钮，点击按钮即可打开。已保存布局的聊天会保持你之前的排列。

拖动标题栏可以移动窗口，拖动边缘可以调整大小。右上角的按钮有：

- **Pin**：点击别处时让窗口保持打开。初始状态就是固定的。
- **Lock**：阻止移动或调整大小，并让它的按钮无法拖动。按钮仍可打开窗口。
- **Close**：把窗口缩成可以移动的 **Trackers** 按钮。

Chat Settings 里的 **Reset View**(重置视图) 会清除保存的排列，之后 Marinara 会根据可用空间显示窗口或按钮。

每个追踪器都有一个可折叠的区域。点击标题会收起，只留下一个小预览；再点一次就展开。Marinara 会记住你收起了哪些。

想让某个追踪器拥有独立窗口，点击它箭头旁的弹出按钮，或把它的标题拖出 Trackers 窗口。新窗口默认不固定，固定后它会保持打开。**X** 会把它缩成带追踪器图标的小按钮。**World State** 则会缩成一条横幅，和手机上一样显示地点、日期、时间、天气和气温，所以你可以把它拖到任意位置，比如聊天区域的顶部中间。把鼠标悬停在横幅的图标上，就能看到它的数值。要放回去，点击 **Put back in Trackers**(**X** 左侧的弯箭头)，或把它拖回 Trackers 窗口。每个聊天都会记住弹出了哪些追踪器，以及你把它们放在哪里。

<a id="the-tracker-panel"></a>

## Tracker Panel

**Tracker Panel** 是一块更大的侧边面板，显示的数据相同。它还会显示角色肖像和想法。

1. 打开 **Chat Settings**。
2. 点击标题栏里固定和锁定按钮旁的 **Tracker Panel** 按钮（骰子）。面板开启期间，按钮保持高亮。
3. 再点一次即可隐藏面板。电脑上，追踪器随后显示在 Trackers 窗口里。

电脑上，面板会放进消息旁边的空间，最宽不超过 **Desktop size**(桌面尺寸) 设定的宽度。窗口宽度不足以同时容纳两者时（比如打开了聊天侧边栏），消息和消息框会稍微变窄。手机或平板上，开启后会添加一个可以拖动的 Tracker Panel 按钮。点它打开面板，再点一次关闭。面板或其他界面盖住聊天时，聊天上的可移动按钮会隐藏，之后在原来的位置重新出现。

### 自定义追踪器字段

面板顶栏的按钮可以改变追踪器的结构：

- **+** 进入添加模式。World 部分会多出 **Add world field**，每张在场角色卡会多出 **Add custom field**。字段名在普通模式下也一直可见。
- 垃圾桶图标进入删除模式，可以删掉自定义的世界字段或角色字段。删除字段时，它的锁定也会一并删除。
- 锁图标进入锁定模式。自定义字段和内置字段遵循同样的锁定行为。
- 带斜杠的眼睛图标进入隐藏模式。在角色卡上选择 **Mood**、**Look**、**Outfit** 或 **Thoughts**。被隐藏的字段会从 Tracker Panel 和 HUD 中消失、内容被清空，并保持锁定，所以智能体不会再往里填内容。再次进入隐藏模式，可以把它以空字段的形式显示回来。如果想让追踪器在所有聊天中都不再为任何角色写入某个字段，请在 [Character Tracker](../agents/built-in-agents.md#character-tracker) 设置的 **Character fields**(角色字段) 中关闭它。

智能体会更新你自定义字段的值。智能体在回答的 `removed` 里写出名称，也可以删除世界字段或 **Custom Tracker** 字段。想保留某个字段，请[锁定它](#lock-mode)。

<a id="bring-card-changes-into-a-chat"></a>

### 把卡片的改动带进聊天

每个聊天都有自己的状态条和自定义字段。在卡片上新增状态条或字段，或者修改状态条的上限或颜色，已经开始的聊天不会跟着变。**Sync from card**(从卡片同步) 会更新聊天，而且不向模型发送任何内容。

1. 点击 Tracker Panel 顶栏里的齿轮（**Open tracker settings**）。
2. 点击卡片按钮（**Sync from card**）。提示会列出新增或更新了哪些内容。

[State Editor](#the-state-editor) 里也有这个按钮。只有聊天开启了 **Persona Stats** 或 **Character Tracker** 智能体时，它才会出现。

- **用户角色的状态条**：添加聊天里没有的状态条，其余状态条的上限和颜色改为与卡片一致。超过新上限的数值会降到上限，低于新下限的数值会升到下限。锁定的数值或上限保持不变。
- **用户角色的自定义字段**：从卡片和 **Persona Stats** 智能体的设置里补上缺少的字段。
- **场景中的角色**：补上其卡片有而角色没有的自定义字段。

当前的数值会保留，只存在于聊天里的状态条和字段也会保留。

### 生成新肖像

Character Tracker 有了图像连接后，角色的大卡片就能生成新肖像。在紧凑卡片上，点击 **Feature character card**(设为重点角色卡片) 打开大卡片。Trackers 窗口始终显示大卡片。把鼠标悬停在肖像上，点眼睛按钮按 **Look** 生成一张，或点衬衫按钮按 **Look** 和 **Outfit** 生成。只有角色有服装时，才会出现衬衫按钮。对于角色卡，这会保存一张当前场景专用的肖像，不会替换角色卡自己的头像；点击肖像右上角的 **Revert to card portrait**(恢复为角色卡肖像) 就能换回角色卡肖像。新肖像生成好之前，旧肖像会一直保留；生成失败时，旧肖像也会保留。当前用表情立绘显示的角色会隐藏这些按钮，直到关闭 **Use expression sprites for tracker portraits**(追踪器肖像使用表情立绘)，或者没有匹配的立绘为止。

在 Character Tracker 智能体设置里开启 **Rewrite portrait prompts with AI**(用 AI 改写肖像提示词)，Illustrator 的模型就会把 **Look**、**Mood** 和上半身的 **Outfit** 合成一条肖像提示词；如果想调整它的指令，还可以编辑一个提示词字段。

### 自己选择图片

如果你已经有角色的图片，例如世界书条目上的图片，可以这样使用它。

1. 在紧凑卡片上点击角色的圆形图片，或在大卡片上点击肖像右下角的上传按钮。
2. 选择图片的来源：
   - **Lorebook**(世界书) 显示这个聊天所用世界书的条目上的图片。以角色命名的条目排在最前面。
   - **Gallery**(图库) 显示聊天自己的图片，以及聊天中角色和用户角色的图库和立绘。
   - **Upload from this device**(从此设备上传) 会打开你的文件。
3. 点击一张图片。它会替换追踪器里这个角色的图片。

Marinara 会保存一份副本，所以之后可以删除原图。对于角色卡，这张图片同样只用于当前场景，点击 **Revert to card portrait** 就能换回角色卡自己的肖像。

角色用表情立绘显示时，大卡片上没有上传按钮，也不会显示你选择的图片。要在大卡片上看到它，请关闭 **Use expression sprites for tracker portraits**。

### Tracker Panel 设置

打开 **Settings → Appearance**(设置 → 外观)，展开 **Roleplay** 分组，找到 **Tracker Panel** 部分。

| 设置 | 作用 |
| --- | --- |
| **Tracker Panel** | 打开或关闭面板，和骰子按钮一样。默认开启。开启时标签显示“Shown in the Roleplay HUD”。 |
| **Dock Tracker Panel to edge**(把追踪器面板停靠到边缘) | 把面板贴着屏幕边缘放，并让附近的聊天控件避开它。 |
| **Use expression sprites for tracker portraits**(追踪器肖像使用表情立绘) | 角色有当前的表情立绘时，用它代替普通头像。见[角色立绘](../characters/sprites.md)。 |
| **Panel background**(面板背景) | 面板的颜色或渐变。 |
| **Desktop size** | 面板宽度：**Compact**、**Standard** 或 **Expanded**。 |
| **Thought display mode**(想法显示方式) | **Docked** 把想法展开在角色卡内部。**Floating** 把想法显示为肖像旁边的气泡。 |
| **Always show Docked thoughts**(始终显示 Docked 想法) | 选择 **Docked** 时，让每个重点角色的想法一直显示，而不是收在按钮后面。 |
| **Stat display mode**(属性显示方式) | 把属性显示为状态条或圆形仪表。 |
| **Temperature unit**(气温单位) | **°C**(默认) 或 **°F**。这只改变显示方式，不改变保存的值。 |

<a id="the-state-editor"></a>

## State Editor

**State Editor**(状态编辑器) 把当前回合的所有追踪器数值放进同一个窗口，让你不用逐个打开追踪器，就能找到并修正某个值。它在手机上同样可用。

从下面任一位置打开它：

- Tracker Panel 顶栏里的齿轮（**Tracker panel settings**），然后点 **{ }** 按钮（**Open in State Editor**）。
- **Trackers** 窗口或你弹出的某个追踪器，其标题栏里的 **{ }** 按钮。
- 手机上，**World State** 和 **Player & Tracker** 面板里的 **{ }** 按钮。
- **Agent Suite** 中 **Tracker Data** 下的 **Open in State Editor** 链接。

它会直接打开你所来自的那个追踪器的分区。比如 World State 会打开 **Scene**。

- **回合行**：在搜索框下方。它写明你正在编辑的是哪条消息的哪条备选回复，例如“Editing message #12 · swipe 2 of 3”。**Latest**(最新) 标出最新的回合。每条备选回复都有自己的状态，所以想编辑另一条，先切换备选回复。
- **分区**：**Scene**、**Present Characters**、**Persona Stats**、**Inventory Tracker**、**Custom Tracker Fields** 和 **Active Quests**。手机上，它们是编辑器上方的一排小标签。带圆点的分区表示改过。**Persona Stats** 还会显示在智能体设置中关闭的字段。
- **Sync from card**：把卡片上新的状态条和自定义字段带进这个回合。见[把卡片的改动带进聊天](#bring-card-changes-into-a-chat)。
- **搜索**：输入一个键或值，例如 `mood`。点击结果就能跳过去。
- **Fields**(字段)：每个分区都以 **Fields** 打开，文字、数字和开关值都显示为输入框。
- **No value**(无值)：空字段会提供 **Text**(文本)、**Number**(数字) 或 **On/off**(开关) 可选。
- **Add item**(添加条目)：添加一个条目，并复制它上方的那一个。
- **Add**(添加)：给分区、空卡片或角色的自定义字段添加一个带名称的字段。
- **×**：删除一个条目，或清空一个值。
- **JSON**：编辑原始数据。**Format**(格式化) 会整理它。JSON 有错误的分区，修好之前无法保存。
- **Revert**(还原)：撤销你对某个分区的改动。

不能在这里添加新的角色卡片或任务卡片，因为它们由剧情创建。不过可以编辑它们内部的列表，比如角色的属性。

保存：

1. 点击 **Review changes**(查看改动)，逐行查看每处改动。
2. 点击 **Save changes**(保存改动)。这会把所有分区一次性写入你正在编辑的回合。

在你保存之前，改动都留在窗口里。如果关闭窗口，Marinara 会先询问再丢弃这些改动。

如果没有成功：如果你编辑期间故事继续推进，编辑器不会覆盖新的值。新的回复或备选回复，或者追踪器更新了你改过的分区，都会让保存被拒绝，并出现 **Reload**(重新加载) 按钮。**Reload** 会显示最新状态，并丢弃你的草稿。

## 相关指南

- [可下载智能体参考](../agents/built-in-agents.md)
- [智能体：聊天里的 AI 帮手](../agents/agents-overview.md)
- [角色颜色与角色扮演属性](../characters/colors-and-stats.md)：**Game stats**(游戏属性) 板块设定用户角色或角色一开始有哪些状态条和属性。
- [Roleplay 模式：入门](getting-started.md)
- [Game Mode：HUD 小组件](../game/hud-widgets.md)
