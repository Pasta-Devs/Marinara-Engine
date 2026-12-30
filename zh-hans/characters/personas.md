# 用户角色

用户角色就是在聊天里代表你的那张角色卡，包括你的名字、你的描述和其他可选的细节。Marinara 会把这些内容写进每一次提示词，让 AI 知道自己在跟谁说话。你可以保存很多个用户角色，每个聊天选一个来用。要使用用户角色，见[在聊天里选择用户角色](choosing-your-persona.md)。

## 创建用户角色

1. 点击顶部导航栏里的 **Personas**(用户角色)。如果没看到它，先打开 **More**(更多)。
2. 点击 **Add**(添加)，打开 **Create persona**(创建用户角色) 窗口。
3. 在 **Name**(名称) 里输入名字。这是唯一必填的字段。
4. 点击 **Create**(创建)。

新建出来的用户角色描述是空的，并会在 Persona editor(用户角色编辑器) 中打开。

5. 打开 **Personality & story**(性格与故事) 分区，写好你的 **Description**(描述)：你的名字、长相和行为方式。
6. 点击顶部标题栏里的 **Save**(保存)。

然后在想使用它的聊天里选择它，见[在聊天里选择用户角色](choosing-your-persona.md)。

## 用户角色的作用

Marinara 会在每一次提示词里把你的用户角色发给 AI。在聊天里选择 **None**(无) 就不发送用户角色。不发送时，AI 会称呼你为“User”。

`{{user}}` 宏是一个占位符。Marinara 在发送提示词之前，会把它换成用户角色的名字。如果你的用户角色叫 Alex，`{{user}}` 就会变成 Alex。见[宏](../prompts/macros.md)。

## Personas 面板

**Personas** 面板就是你的用户角色库。在 **List view** 中点击某一行，就能在 Persona editor 里打开这个用户角色。在 **Grid view** 中点击图片放大查看，再点击 **Edit persona**(编辑用户角色)打开编辑器。

| 控件 | 作用 |
| --- | --- |
| **Download**(下载) | 打开 [Card browser](bot-browser.md)，在那里也能找到 PlotLight 上的用户角色。 |
| **List view**(列表视图) / **Grid view**(网格视图) | 位于 **Personas** 标题末尾。**Grid view** 显示图片。点击图片可以放大查看用户角色。按钮旁的 **Picture size**(图片大小)滑块可以缩小或放大图片。面板标题栏里的 **Full screen**(全屏)按钮会让网格占满整个窗口。手机上没有这个按钮。 |
| **Add** | 创建用户角色。 |
| **Import / Export**(导入 / 导出) | 打开 **Import / Export personas** 窗口。 |
| **More actions**(更多操作，**⋯**) | **Select personas**(选择用户角色) 开启选择模式，可以一次移动、导出或删除多个。 |
| 搜索框 | 占位文字是 **Search personas/tags**(搜索用户角色/标签)。它会匹配名称、描述、备注和标签。按标签搜索的方法见[搜索](library-organization.md#search)。 |
| 排序下拉菜单 | **Manual order**(手动排序)、**A-Z**、**Z-A**、**Newest**、**Oldest** 或 **Most tokens**(Token 数从多到少) 或 **Fewest tokens**(Token 数从少到多，各行也显示估算大小)。 |
| **New folder**(新建文件夹) | 新建一个文件夹。文件夹里还可以再放文件夹，见[嵌套文件夹](library-organization.md#folders-inside-folders)。 |
| **Tags**(标签) | 打开用于筛选的标签列表。见[标签](library-organization.md#tags)。 |

在 **Manual order** 下，拖动某一行，或者在获得焦点的行上按 <kbd>Alt</kbd>+<kbd>Up</kbd> 或 <kbd>Alt</kbd>+<kbd>Down</kbd>。在触屏上，长按某一行即可把它拿起来。鼠标悬停在某一行上会出现 **Duplicate**(复制) 和 **Delete**(删除)。用户角色多到一页放不下时，会出现 **Load more**(加载更多) 按钮。一个用户角色都没有时，面板会显示 **No personas yet**。

### 让 Personas 面板浮动（电脑）

点击面板标题栏里的 **Float Personas**(让 Personas 浮动)（画中画按钮），或者用力拖动标题栏，就能让面板在工作区域旁边的独立窗口里打开。拉宽后，列表会把行分成两列显示，窗口特别宽时分成三列。移动、停靠和关闭的方式和 Settings 一样：见[让面板浮在你的工作旁边](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer)。

## Persona editor

打开一个用户角色后，聊天区域会换成整页的 Persona editor。顶部标题栏里有：

- **Back**(返回) 箭头。
- 头像图块。点击可以上传图片。如果已经配好图像生成用的连接，还会有一个魔杖按钮，也能生成头像。
- 名称输入框和一个备注输入框，备注用来写 `Modern AU version` 这类简短标签。
- **Save**，在你做出改动之前它是禁用的。
- **…**（**More actions**）菜单，包含 **Ask Professor Mari**(问问 Mari 教授)、**Export persona**(导出用户角色)、**Move to Characters**(移至角色)、**Add persona as character**(把用户角色添加为角色)、**Duplicate persona**(复制用户角色) 和 **Delete persona**(删除用户角色)。

离开编辑器时，会先保存你的改动。如果保存失败，编辑器会保持打开，草稿也会保留。

用户角色编辑器的用法和[角色编辑器](creating-and-editing-characters.md#the-character-editor-at-a-glance)一样：侧面板按组列出各个分区，所有分区都在同一个可以滚动的页面上。下面只说明不同之处。

| 分区 | 用户角色的特别说明 |
| --- | --- |
| **Basics**(基本信息) | 头像、**Name**、**Creator**(作者)、**Title / comment**(标题/备注)、**Phonetic name**(名称读音)（只在语音合成朗读你的名字时使用）、**Other names**(其他名称) 和 **Tags**。在 Roleplay 聊天中，其他名字也可以显示为名字颜色。见[为消息中的用户角色名字着色](choosing-your-persona.md#color-your-name-in-messages)。 |
| **Personality & story** | 见下文的[性格与故事](#personality--story)。 |
| **Appearance**(外观) | 你的长相，包含 **Image tags**(图片标签) 和 **Wardrobe**(衣橱)，与角色相同。 |
| **Colors** | 名字、对话和消息框的颜色。见[角色颜色与角色扮演属性](colors-and-stats.md)。 |
| **Images**(图像) | **Character sheet**(人物卡)、**Sprites**(立绘) 和 **Gallery**(图库)，与角色相同。见[角色立绘](sprites.md)和[角色与用户角色图库](galleries.md)。 |
| **Dialogue**(对白) | **Example dialogue**(对话示例)：示例对话。用 `<START>` 分隔各段，用 `{{user}}` 表示你的用户角色，用 `{{char}}` 表示对方角色。用户角色没有开场白。 |
| **Conversation**(对话模式) | 只在 Conversation 模式下使用的字段，见 [Conversation mode 个人资料](../conversation/profiles.md)。 |
| **Lorebook**(世界书) | 挂上这个用户角色在聊天里时会激活的世界书。见[将世界书关联到角色和用户角色](../lorebooks/linking-to-characters.md)。 |
| **Game stats**(游戏属性) | 状态条和角色扮演属性。见[用户角色属性](colors-and-stats.md#persona-stats)。 |
| **Card details**(卡片详情) | **Persona ID**(用户角色 ID)，带 **Copy**(复制)；**Version**(版本)，默认 `1.0`，带 **Automatic versioning**(自动版本号) 开关；**Summary**(摘要)，一两句话，用于角色卡预览和 **Personas** 里的搜索，不会在聊天里发给 AI；**Creator notes**(创作者备注)，永远不会发给 AI；以及 **Version history**(版本历史)。 |

用户角色没有 **Greetings & dialogue**(开场白与对白)、**Player setup**(玩家设置)、**Voice**(声音) 或 **Prompts & scripts**(提示词与脚本) 分区。

<a id="card-tab"></a>

<a id="personality--story"></a>

### 性格与故事

**Personality & story** 分区放的是向 AI 描述你的那些字段。

| 字段 | 写什么 | 是否发给 AI |
| --- | --- | --- |
| **Description** | 你的总体身份和定位。 | 每一次提示词 |
| **Personality**(性格) | 性情、行为方式、说话习惯。 | 是 |
| **Backstory**(背景故事) | 经历、出身、人际关系。 | 是 |
| **Scenario**(场景设定) | 你在角色扮演中的默认处境。 | 是 |
| **Public face**(公开形象) | 不含私密内容的角色卡。 | 仅通过 `{{personaPublicFace}}`，或在智能体的 **Persona** 来源设为 **Public face**、Roleplay 聊天开启 **Send public face** 时 |

**Public face**，以及 **Appearance** 的 **Image tags** 标签页及其 **Negative tags**(负向标签)，都与角色上的用法一样。见[性格与故事](creating-and-editing-characters.md#personality--story)和[外观](creating-and-editing-characters.md#appearance)。Roleplay 聊天也可以只发送你的 **Public face**，代替你角色卡的其他内容。见[只发送你的公开形象](choosing-your-persona.md#send-only-your-public-face)。这些文本框支持宏。

下面这些功能和角色上的一样，只是对象换成了用户角色：

- 每个字段上方的魔杖按钮可以替你写这个字段，见[用魔杖生成角色卡字段](creating-and-editing-characters.md#write-a-card-field-with-the-wand)。
- **Appearance** 下的 **Wardrobe** 保存服装和变身形态，聊天里可以在 **Chat settings → Wardrobe**(聊天设置 → 衣橱) 中选择。见[衣橱：服装与变身形态](wardrobe.md)。
- 每个字段下方的 **Add alternative field**(添加替代字段) 可以让选定的聊天使用另一个版本。**Active in**(在……中启用) 列表只显示使用这个用户角色的聊天；聊天改选其他用户角色后，分配会暂停。每个替代版本都可以命名，也可以在 **Chat settings → Card field alternatives**(聊天设置 → 卡片字段替代版本) 里切换。见[在选定聊天中使用替代字段](creating-and-editing-characters.md#use-an-alternative-field-in-selected-chats)。
- **Version history** 在 **Card details** 分区里。第一次编辑之前，它显示的是 `Previous persona states will appear here after the next edit.`。**Reset**(重置) 会删除所有快照，并把版本设为 1.0。见[版本历史](creating-and-editing-characters.md#version-history)。

<a id="stats-tab"></a>

### 游戏属性

**Game stats** 分区有两个独立的区块：**Enable Persona Stats**(启用用户角色状态)（饥饿、心情这类需求的状态条，由 **Persona Stats**(用户角色属性) 智能体随着剧情推进调整）和 **Enable Roleplay stats**(启用角色扮演属性)（HP 这类资源池和力量这类属性）。其中还有 **Tracker custom fields**（见[追踪器自定义字段](colors-and-stats.md#tracker-custom-fields)）和 **Game mode icon**(游戏模式图标)，安装 Game mode 规则集后还会有 **Ruleset sheets**(规则集人物卡)。这里设置的数值是新聊天的起始默认值。见[用户角色属性](colors-and-stats.md#persona-stats)和[智能体如何更新属性](colors-and-stats.md#how-agents-update-your-stats)。

## 导入和导出用户角色

用户角色与角色使用相同的导入窗口和导出格式。要导入，在 **Personas** 面板里点击 **Import / Export**，再点击 **Import**(导入)。**Import persona**(导入用户角色) 窗口接受与 **Import character**(导入角色) 相同的文件，也可以一次导入多个。要导出，在编辑器里点击 **…**，再点击 **Export persona**。要导出多个，点击 **Import / Export**，再点击 **Export**(导出)，勾选用户角色，然后点击 **Export (N)**。**Export persona**(导出用户角色) 窗口提供 **Marinara native**(Marinara 原生格式)、**Compatible JSON**(兼容 JSON) 和 **Compatible PNG card**(兼容 PNG 角色卡)。见[导入和导出用户角色](import-export.md#import-and-export-personas)。

## 复制或删除用户角色

要复制，点击某一行上的 **Duplicate**，或者编辑器 **…** 菜单里的 **Duplicate persona**。副本名为“{original name} (copy)”，保留全部卡片字段、颜色、属性和 Convo 字段。任何聊天所用的用户角色都不会改变。

要删除，点击某一行上的 **Delete**，或者编辑器 **…** 菜单里的 **Delete persona**，然后确认。删除无法撤销。要一次删除多个，点击 **More actions**(**⋯**)，再点击 **Select personas**，勾选要删的用户角色，然后用选择栏里的 **Delete**。如果有删除失败的，这些用户角色会保持勾选，方便你重试。

<a id="move-a-card-between-characters-and-personas"></a>

## 在 Characters 和 Personas 之间移动卡片

Persona editor 的 **…** 菜单里的 **Move to Characters**，以及 Character editor 的菜单里的 **Move to Personas**(移至人设)，会把同一张卡移到另一个库。不复制任何内容：卡片保留聊天、图库、版本、世界书和声音，编辑器也会继续开着这张卡。

- 先保存未保存的改动。如果保存失败，卡片留在原处。
- 文件夹属于各自的库，所以卡片会离开原来的文件夹。
- 提示消息会提供 **Undo**(撤销)，持续几秒。它会把卡片移回去，放回原来的文件夹。
- Professor Mari 始终是角色。
- 如果在某个聊天里扮演这张卡，移动后仍会继续扮演它。它在该聊天里的世界书、服装和消息历史都仍然保留。
- 已有游戏在移动后保留原来的玩家。新游戏只能从用户角色库选择玩家。

想保留原卡，并在另一个库创建独立副本，则使用 **Add persona as character** 或 **Import character as persona**(导入为用户角色)。

## 把用户角色添加为角色

编辑器标题栏 **…** 菜单中的 **Add persona as character** 会在你的角色里新建一张角色卡。它会复制卡片的字段和头像，但不包括图库和角色设定图。请在新卡片上重新设置三项：头像的裁剪、从图库选取的 **Game mode icon**，以及使用替代字段的聊天。用户角色本身保持不变。要编辑新卡片，见[创建和编辑角色](creating-and-editing-characters.md)。

## 相关指南

- [在聊天里选择用户角色](choosing-your-persona.md)
- [角色颜色与角色扮演属性](colors-and-stats.md)
- [衣橱：服装与变身形态](wardrobe.md)
- [创建和编辑角色](creating-and-editing-characters.md)
- [Conversation mode 个人资料](../conversation/profiles.md)
- [宏](../prompts/macros.md)
