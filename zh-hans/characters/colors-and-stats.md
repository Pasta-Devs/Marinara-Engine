# 角色颜色与角色扮演属性

**Colors**(颜色) 和 **Game stats**(游戏属性) 分区在 Character Editor(角色编辑器) 和 Persona Editor(用户角色编辑器) 里都有。Colors 决定角色或用户角色在聊天里的外观，Stats 用来设置可以追踪的数值，例如生命值或饥饿度。

<a id="the-colors-tab"></a>

## 设置角色的颜色

**Colors** 分区设置三种颜色：名字颜色、对话颜色和消息框颜色。哪个输入框留空，对应部分就使用应用主题的颜色。

1. 在编辑器里打开一个角色或用户角色。
2. 打开 **Colors** 分区。
3. 实时的 **Preview**(预览) 卡片会显示一个示例名字和一个消息气泡，下面是颜色输入框。改动每种颜色时，预览都会立即更新，保存之前就能看到效果。

### Extract Colors from Avatar

**Extract Colors from Avatar**(从头像提取颜色) 会根据头像图片挑出全部三种颜色。还没有头像时，这个按钮是禁用的，显示为 **Upload an avatar first**。提取之后，任何颜色仍然可以手动修改。

<a id="the-three-colors"></a>

### 三种颜色

用颜色输入框选取，或者直接输入数值：

| 字段 | 作用于 | 示例值 |
| --- | --- | --- |
| **Name Display Color**(名字显示颜色) | 名字。它也支持渐变，见下文。 | `#f59e0b` |
| **Dialogue Highlight Color**(对话高亮颜色) | 对话引号内的文字。 | `#ffd700` |
| **Message Box Color**(消息框颜色) | Roleplay(角色扮演) 消息气泡的背景。 | `#123456` |

**Name Display Color** 还支持 CSS 渐变，也就是几种颜色之间的平滑过渡：

```text
linear-gradient(90deg, #f59e0b, #ef4444)
```

**Other names**(其他名字) 位于 **Basics**(基本信息) 分区的 **Name**(名字) 下方，可以填写昵称、全名或头衔，例如 `Clark Kent, Kal-El, Mr. Kent`。在 Roleplay 聊天消息中，它们会和主要名字使用相同的颜色。你可以按聊天开启这项功能：在 **Chat Settings → Characters**(聊天设置 → 角色) 里打开 **Color Character Names in Text**(为正文中的角色名称着色)，在 **Chat Settings → Persona**(聊天设置 → 用户角色) 里打开 **Color Persona Name in Text**(为正文中的用户角色名称着色)。

要调整透明度，使用 **Settings → Appearance → Roleplay Presentation → Roleplay Messages Background Opacity**(设置 → 外观 → Roleplay 呈现方式 → Roleplay 消息背景不透明度)。

这个滑块会按比例缩放角色和用户角色消息框颜色中保存的透明度。如果颜色自带 alpha(透明度) 值，例如 `rgba(255, 255, 255, 0.25)` 或 `#FFFFFF40`，它的显示透明度就是该 alpha 乘以滑块的值。你保存的颜色值本身保持不变。名字颜色和对话颜色不受影响。

开启 **Use widget colors in chat**(在聊天中使用组件颜色) 时，为聊天组件选择的背景色会用作气泡颜色，其透明度则完全由滑块决定。

自定义主题的背景设置和角色卡 CSS 仍然可以覆盖应用自带的气泡样式。

<a id="where-your-colors-show"></a>

### 这些颜色用在哪里

- 名字颜色用于聊天消息里的显示名。角色的名字颜色还会用在侧边栏选项卡里的名字上。用户角色的名字颜色还会用在用户角色选择器里的名字上。
- 对话颜色用于对话引号内的文字，直引号和其他样式的引号都算。你还可以在 **Settings**(设置) 里把这段文字设为加粗。Conversation(对话模式) 聊天不使用它。
- 消息框颜色决定该角色或用户角色在 Roleplay 聊天里的消息气泡背景。Conversation 和 Game Mode(游戏模式) 聊天不使用它。

<a id="the-stats-tab"></a>

## 设置属性

**Game stats** 分区设置 HP(生命值)、STR(力量) 或饥饿度条这类数值。开启属性后，Marinara 会把这些数值写进提示词，让 AI 知道当前状态。这里设置的数值是新聊天的起始默认值。开始游玩后，智能体可以修改其中一部分（见[智能体如何更新属性](#how-agents-update-your-stats)）。

角色和用户角色的 **Game stats** 分区布局不同。

### 角色属性

角色只有一个开关：**Enable Roleplay Stats**(启用角色扮演属性)。关闭时，下面的内容既不显示也不发送。开启后会出现两个区块：

- **Pools**(资源条) 是带名字的条，包含当前值、最大值和颜色。新角色默认带 HP 和 MP，数值都是 100，满值 100。
- **Attributes**(属性值) 是带名字的数值。新角色默认带 STR、DEX、CON、INT、WIS 和 CHA，全部为 10。

点击 **Add**(添加) 新增一条资源条或一项属性值，点击某一行的 X 删除它。

<a id="persona-stats"></a>

### 用户角色属性

用户角色的 **Game stats** 分区有两个独立区块，各有各的开关。

- **Persona Status Bars**(用户角色状态条) 用 **Enable Persona Stats**(启用用户角色属性) 开启，用来追踪生理和心理需求。初始的状态条是 Satiety、Energy、Hygiene 和 Mood，数值都是 100，满值 100。在 **Status Bars**(状态条) 下，每条都有颜色、图标、名字和最大值。点击 **Add** 新增一条，点击 X 删除一条。
- **Enable Roleplay Stats**(启用角色扮演属性) 的机制和角色卡一样，给你的用户角色提供 **Pools**(初始为 HP 和 MP，数值都是 100，满值 100) 和 **Attributes**(初始为 STR、DEX、CON、INT、WIS 和 CHA，全部为 10)。

<a id="say-what-a-status-bar-means"></a>

#### 说明状态条的含义

点击每条状态条下面的 **More options**(更多选项)，可以设置它的工作方式。每个选项都可以不填。没有改动的状态条从 0 到它的最大值，数值低表示状态差。

| 选项 | 作用 |
| --- | --- |
| **Minimum**(最小值) | 状态条的最低值，可以小于 0。留空表示 0。 |
| **Bad end**(差的一端) | **Low is bad**(低表示差) 适合精力这类状态条。**High is bad**(高表示差) 适合疲劳这类状态条。**Neither**(都不是) 适合中间值才好的状态条，例如体温。它决定圆形仪表什么时候显示警告颜色，**Persona Stats** 智能体也会读取它。 |
| **Tracking note**(追踪备注) | 告诉 **Persona Stats** 智能体状态条两端的含义，以及变化有多快。最多 2,000 个字符。只有这个智能体会读取，写故事的模型不会读取。 |
| **Ranges**(区间) | 给状态条的各个部分起名字，例如精神饱满、疲惫和筋疲力尽。每条最多 20 个。 |

添加区间：

1. 在 **Ranges** 下点击 **Add range**(添加区间)。
2. 设置 **From**(从) 和 **To**(到)。两个值都属于这个区间。
3. 输入 **Label**(标签)。数值在这个区间里时，标签会显示在状态条旁边。
4. 可选：在 **Effect in the story (macros work)**(对故事的影响) 中写下这种状态对用户角色的影响，例如 `Sluggish; yawns and tires more easily.`
5. 可选：点击 **Add a color**(添加颜色)。数值在这个区间里时，状态条会显示这种颜色。
6. 保存用户角色。

当前区间的标签和影响会写进故事的提示词，放在状态条数值旁边。没有写影响的区间，以及数值不在其中的区间，不会给提示词增加任何内容。影响里的[宏](../prompts/macros.md)会在每次回复时重新填入，所以 `{{random::stumbles::yawns}}` 每次都可能选到不同的词。

- 两个区间重叠时，以列表中靠前的那个为准。
- 数值落在两个区间之间时，例如 0-49 和 50-79 之间的 49.5，以较低的区间为准。

这些选项保存在用户角色的卡片上。改动会立即在使用这个用户角色的所有聊天中生效。

如果没有显示区间的标签，请检查聊天里的状态条和卡片上的状态条名字是否相同。

#### 用 JSON 复制或粘贴状态条

JSON 是一种纯文本数据格式。用它可以把一整套状态条复制到另一个用户角色，或者把指南里的一套状态条粘贴进来。

1. 在用户角色的 **Game stats** 分区里，打开 **Enable Persona Stats**。
2. 点击 **Status Bars** 旁边的 **JSON**。状态条会显示成一个列表，每条都有 `name`、`value`、`max` 和 `color`。`value` 是这条状态条在新聊天里的起始值。
   设置了[更多选项](#say-what-a-status-bar-means)的状态条还会有 `min`、`direction`（`low_bad`、`high_bad` 或 `neutral`）、`trackingNote` 或 `ranges`。每个区间都有 `min`、`max` 和 `label`，还可以有 `color` 和 `effect`。
3. 复制这段文本，或者换成你想要的列表。
4. 点击标题栏里的 **Save**(保存)。

如果文本不是合法的 JSON，或者某条状态条缺了 `name`、`value`、`max` 或 `color`，或者它的其他值无法使用，文本框上方的错误会说明要改什么。在你改正之前，状态条保持原样。想重新按行查看状态条，点击 **Fields**(字段)。

<a id="tracker-custom-fields"></a>

### 追踪器自定义字段

**Tracker Custom Fields**(追踪器自定义字段) 是由追踪器保持更新的文本字段，例如伤势或名声。每个字段都有名称和初始值。角色和用户角色都有这些字段，属性开关关闭时也能使用。

- 角色的字段会复制到每个有该角色的新 Roleplay 聊天里，由 **Character Tracker** 智能体更新。
- 用户角色的字段需要在 **Persona Stats** 智能体的 **Persona fields**(用户角色字段) 下开启 **Custom fields**(自定义字段)。还没有用户角色字段的聊天，会从智能体设置里的名称和用户角色上的字段开始。两边有同名字段时，使用用户角色上的初始值。

给用户角色添加字段：

1. 在用户角色的 **Game stats** 分区里，找到 **Tracker Custom Fields**，点击 **Add**。
2. 填写 **Field name**(字段名称) 和 **Initial value**(初始值)。
3. 可选：在下方的文本框里写明智能体该怎样追踪这个字段，例如什么时候修改它。只有 Persona Stats 智能体会读取这条备注。
4. 点击顶部的 **Save**。

已经有用户角色字段的聊天，在你修改卡片或切换到其他用户角色时，会保留自己的列表。要把新字段加进去，请使用 [Sync from card](../roleplay/hud-and-trackers.md#bring-card-changes-into-a-chat)。

<a id="mrpg-picks-on-a-card"></a>

### 卡片上的 MRPG 选择

两个 **Game stats** 分区都有一个 **Game Mode**(游戏模式) 区块，其中的 **MRPG** 区块用于采用 MRPG 职业的游戏（也就是所有新游戏）。每局游戏都会为每个角色重新掷出 MRPG 属性，因此卡片不保存数值，只保存三项选择。引导式构建器会逐步询问这些选择：

1. **Tree**(树)：角色从哪棵树开始。**Auto**(自动) 会从卡片的描述和性格中判断，并显示由此选出的树。
2. **Strong in**(强项)：最多两项对这个角色来说成长更快的属性。构建器会显示每项属性的作用。
3. **Weak in**(弱项)：一项成长较慢的属性，也可以不选。
4. **Review**(审查)：角色在新游戏中从 1 级开始时的职业，包括战斗中的排位、每项属性、MP 和 Stamina。

每项选择都会在做出时保存，可以用 **Back**(返回)、**Next**(下一步) 和步骤名称在各步骤之间移动。在最后一步点击 **Finish**(完成)。随后，区块会显示审查结果：起始职业及其属性，并标出强项和弱项。点击 **Edit**(编辑) 可以重新运行构建器。照常保存卡片即可保留改动。

**Strong in** 和 **Weak in** 的选择会让某些属性在每局游戏中更容易或更不容易成长。姐妹树由角色在游戏中的性格决定，而不是来自卡片。见 [Game Mode：MRPG 职业](../game/mrpg-classes.md#choose-a-characters-trees)。

这个区块下方的 **Roleplay Stats**(角色扮演属性) 就是上文介绍的资源池和属性。Roleplay 聊天和 Legacy 游戏会使用它们。MRPG 游戏则使用 MRPG 区块，绝不会根据它们生成人物卡。

<a id="game-mode-icon"></a>

### Game Mode 图标

两个 **Game stats** 分区都有 **Game Mode Icon**(游戏模式图标) 区块，用来设置 Game Mode 战斗中，这个角色或用户角色在棋盘上的圆形棋子所用的图片。选项旁边的小棋子可以预览它在棋盘上的样子。

- **Avatar**(头像) 是默认选项。它使用头像；没有头像时显示姓名首字母。
- **Custom image**(自定义图片) 使用角色卡自身图库里的图片。可以选一张图库中显示的图片，也可以上传新图片，新图片会加入图库。使用此选项前，要先保存一次角色卡。
- **Initials**(姓名首字母) 始终显示姓名首字母，即使有头像也一样。

在其他战斗风格中，这个角色也会显示同一张图片。如果从图库里删除了选中的图片，区块会提示这一点。选另一张，或切回 **Avatar**。

<a id="ruleset-sheets"></a>

### 规则集人物卡

安装了 Game Mode 规则集（例如 5e (SRD 5.1)）后，两个 **Game stats** 分区都会在上面几个区块下方多出一个 **Ruleset sheets**(规则集人物卡) 区块。每个已安装的规则集对应一个可折叠条目。如果角色卡里还存着你已经没有的规则集的人物卡，这个区块也会出现。

人物卡是这个角色在该规则集下的初始配置。使用该规则集的新游戏会复制一份。在游戏里做的修改只留在那局游戏中，永远不会写回角色卡。

1. 展开条目，点击 **Add a sheet**(添加人物卡)。你会得到一张空白人物卡，每个值都是规则集的默认值。
2. 填写人物卡。布局来自规则集本身：属性值及其调整值、按分区归组的字段、攻击和法术之类的列表，以及各带一个训练等级和一项额外加值的技能与豁免。熟练加值、被动察觉之类的计算值会随输入实时更新，不能直接编辑。
3. 照常保存角色或用户角色。

也可以让 Professor Mari 填写或修改人物卡，例如“把 Rook 的 Brawn 设为 2，再往 Rook 的装备里加一根撬棍”。她只写入那个规则集的人物卡，所有数值都遵守规则集的限制，并在改动卡片上展示修改。

有些规则集自带现成的法术、攻击和特性。由它们填充的列表有一个 **Add from catalog**(从目录添加) 按钮，会打开可搜索的选择器。添加进来的行都是副本，可以像其他行一样编辑。

- 有些单元格由规则集填写，例如根据某项属性值计算的使用次数，或随等级增长的职业资源。这些单元格可以查看，但不能输入。它们带有“Set by the ruleset”说明，每次编辑人物卡时都会重新计算。
- 如果规则集里某一行的原文在你选用之后改过了，列表下方会有一行提示，说明有多少行有更新的文本，并附带一个 **Review**(审查) 按钮。审查时，每一行都会把你的文本和规则集的文本并排显示，每行一个勾选框。**Update selected**(更新所选) 只写入勾选的行。比较的只有文本：数字、开关，以及你在其他列里输入的任何内容都保持原样。

未安装的规则集的人物卡会保留下来。它显示为一行，带一个 **Remove**(移除) 按钮，永远不会发送给 AI，安装那个规则集之后就能再次编辑，导出角色卡时也会一起带走。已安装规则集的人物卡如果当前版本读不了，例如由更新的版本保存的，也会原样保留。它的条目只提供 **Remove this sheet**(移除这张人物卡)，所以新人物卡绝不会意外覆盖它。每张人物卡上限为 64 KB。

规则集人物卡与 **Enable Roleplay Stats**(启用角色扮演属性) 互不相干。使用 Marinara 自身规则的游戏会忽略人物卡；使用规则集的游戏则用人物卡代替上面的 Attributes 进行检定。

<a id="how-agents-update-your-stats"></a>

## 智能体如何更新属性

**Game stats** 分区设置的是聊天的初始状态。智能体只会更新由追踪器管理的数值。

| 数值 | 由谁修改 |
| --- | --- |
| 角色的 **Pools**，例如 HP | **Character Tracker** 智能体，根据战斗、治疗和剧情事件修改。它不追踪玩家的用户角色。 |
| **Persona Status Bars** | **Persona Stats** 智能体，在每条消息之后修改。 |
| 用户角色的 **Pools**，例如 HP | **Persona Stats** 智能体，在其 **Persona fields**(用户角色字段) 下开启 **RPG pools**(RPG 资源) 时修改。每个聊天从这里的数值开始。 |
| **Tracker Custom Fields** | 角色的字段由 **Character Tracker** 智能体修改。用户角色的字段由 **Persona Stats** 智能体修改，前提是在其 **Persona fields** 下开启 **Custom fields**。 |
| **Roleplay Stats**(角色扮演属性)，例如 STR 和 DEX | 没有智能体修改。它们会随卡片一起发送，用于战斗和 Game Mode，以及 Roleplay 或 Game Mode 中的可选掷骰。 |

如果不开启对应的智能体，由追踪器管理的数值就一直停在你设定的默认值上。单靠 **Game stats** 分区，游玩时不会更新任何东西。要开启这些智能体，见[可下载智能体参考](../agents/built-in-agents.md)。

## 属性在 HUD 里怎么显示

开启的属性会在聊天过程中显示在 HUD 里。HUD 就是显示你实时数值的那个小面板。各种条以按颜色区分的渐变显示。状态条还会显示当前[区间](#say-what-a-status-bar-means)的标签；最小值不是 0 时，也会显示两端的值。移动或隐藏 HUD 的方法见 [HUD 与追踪器](../roleplay/hud-and-trackers.md)。

## 相关指南

- [创建和编辑角色](creating-and-editing-characters.md)
- [用户角色](personas.md)
- [HUD 与追踪器](../roleplay/hud-and-trackers.md)
- [可下载智能体参考](../agents/built-in-agents.md)
