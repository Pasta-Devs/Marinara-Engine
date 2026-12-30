# 世界书总览

世界书是一组世界设定，聊天里出现对应的关键词时，AI 就会读到它们。地点、势力、背景故事和规则都可以放进去，省得每条消息都重复一遍。

每本世界书都包含若干条目。一个条目由触发关键词和一段文本组成。最近的聊天里出现某个关键词时，Marinara 会把这个条目的文本加进提示词，也就是为一次回复发给模型的文本。在其他工具里，世界书也叫 World Info。

举个例子，一个关键词是 `Eldoria`、正文如下的条目，能让 AI 在任何人提到这座城市时都知道它。

```text
Eldoria is a rainy port city ruled by a council of nine merchants.
```

关键词匹配对任何模型都有效，不需要额外配置。想按含义而不是字面词匹配，见[世界书的语义搜索](semantic-search.md)。

## 创建世界书并添加条目

1. 从顶栏打开 **Lorebooks**(世界书) 面板。
2. 点击 **Add**(添加，加号图标)。**Create lorebook**(创建世界书) 窗口随即打开。
3. 填写 **Name**(名称)。这一项必填。
4. 想写的话，加上 **Description**(描述)。
5. 选一个 **Category**(分类)，默认是 **Other**(其他)。如果要把这本世界书关联到角色，就选 **Character**(角色)，因为角色的选择器只列出这个分类。
6. 可选：开启 **Vectors**(向量)，让条目在向量化后也能按含义匹配。初始状态由 **Settings → Advanced → Features → Vectors on for new lorebooks**(设置 → 高级 → 功能 → 新世界书默认启用向量) 决定，不改的话默认关闭。见[世界书的语义搜索](semantic-search.md)。
7. 点击 **Create lorebook**。新世界书会出现在列表里。
8. 点击这本世界书所在的行，整页编辑器随即打开。
9. 点击 **Entries**(条目) 选项卡。
10. 点击 **Add entry**(添加条目)。一个新的空白条目行会出现。
11. 在这一行里输入名称，比如 `Eldoria`，然后点击这一行把它展开。
12. 在 **Primary keys**(主关键词) 里输入 `Eldoria`，按 <kbd>Enter</kbd>。
13. 在 **Content**(内容) 里写下给 AI 的文本。

停止输入后过一小会儿，条目会自动保存，你会看到 **Saved automatically**。从现在起，只要关键词匹配，这个条目就会加入提示词。关键词、位置和时机见[世界书条目：关键词、位置与时机](entries.md)。

如果没有成功：检查这本世界书是否在聊天中生效（见下文）、它的 **Enabled**(启用) 开关是否打开，以及关键词是否出现在最近几条消息里。Marinara 只扫描 **Scan depth**(扫描深度) 设置规定的那么多条消息。

## 让世界书在聊天中生效

只有当世界书在当前打开的聊天中生效时，AI 才会收到它的条目。有三种方式。

| 方式 | 在哪里设置 | 在哪些聊天中生效 |
| --- | --- | --- |
| 全局 | 世界书 **Overview**(总览) 选项卡上的 **Global**(全局) 开关 | 所有聊天 |
| 关联 | 世界书的 **Overview** 选项卡，或者角色编辑器、用户角色编辑器 | 包含该角色或使用该用户角色的聊天 |
| 添加到单个聊天 | **Chat settings → Lorebooks**(聊天设置 → 世界书)，或 **Lorebooks** 面板中某一行的聊天按钮 | 仅这个聊天 |

一本世界书不能既是全局的又是关联的。打开 **Global** 后保存，它的角色和用户角色关联就会被清除。

要让另一本世界书使用相同的关联，在 **Overview** 选项卡里点击 **Copy links**(复制关联)，打开另一本世界书，点击 **Paste links**(粘贴关联) 并保存。粘贴会在该世界书已有的关联基础上添加。

生效的世界书仍然需要打开自己的 **Enabled** 开关。关联的方法见[把世界书关联到角色和用户角色](linking-to-characters.md)。

## Overview 选项卡的设置

打开一本世界书，点击 **Overview**，就能设置整本世界书的行为。

| 设置 | 作用 | 默认值 |
| --- | --- | --- |
| **Scan depth** | Marinara 检查最近多少条消息里的关键词。0 表示扫描整段聊天。 | 2 |
| **Token budget**(Token 预算) | 这本世界书在一次回复中最多能加入多少 Token。0 表示不限。 | 2048 |
| **Entry limit**(条目上限) | 这本世界书在一次回复中最多能加入多少条目。取值范围 1 到 1000。 | 100 |
| **Max depth**(最大深度) | 递归时额外扫描的轮数。只在 **Recursive**(递归) 开启时显示。取值范围 1 到 10。 | 3 |

Token 是模型用来计数的文本小片段，在英文中大约相当于四分之三个单词。每项上限的作用以及递归的含义，见[世界书的 Token 预算与递归扫描](token-budgets.md)。

这个选项卡还有下面这些开关。

- **Enabled** 打开或关闭整本世界书，默认开启。
- **Global** 让这本世界书在所有聊天中生效。
- **Recursive** 让已触发条目的文本再去触发更多条目，默认关闭。
- **Vectors** 让条目也能按含义匹配。新世界书的初始状态取决于 **Settings → Advanced → Features**(设置 → 高级 → 功能) 中的 **Vectors on for new lorebooks**(新世界书默认启用向量)（默认关闭），或在 **Create lorebook** 窗口里的选择。无论开关如何，关键词仍然有效。

开关下方的 **Semantic search (embeddings)**(语义搜索与嵌入) 面板在[世界书的语义搜索](semantic-search.md)里介绍。

## 为世界书设置图片

图片会显示在 **Lorebooks** 面板和世界书选择器中。

1. 打开世界书，留在 **Overview** 选项卡。第一个区域是 **Image**(图片)。
2. 点击 **Upload image**(上传图片) 并选择文件，或点击 **Generate with AI**(用 AI 生成)，通过图片生成连接制作封面。设好连接之前，**Generate with AI** 会显示为灰色。
3. 拖动图片上的方框，选出要显示的部分；拖动方框的角可调整大小。圆形预览会显示裁剪效果。
4. 点击 **Save**。

新图片默认没有裁剪。要去掉图片，点击 **Remove**(移除)。

## Lorebooks 面板

面板顶部的 **Download**(下载) 会打开 Card browser 并显示可下载的世界书，见[导入和导出世界书](import-export.md#download-a-lorebook-from-chub)。

下方有两个按钮。

- **Add** 打开 **Create lorebook** 窗口。
- **Import / Export**(导入 / 导出) 用来导入世界书文件或导出世界书。见[导入与导出世界书](import-export.md)。
- **More actions**(更多操作，三个点) 里有 **Select lorebooks**(选择世界书)，它会开启多选，可以一次对多本世界书执行 **Enable**(启用)、**Disable**(禁用)、**Move**(移动)、**Export**(导出) 或 **Delete**(删除)。

按钮下方：

- **Search lorebooks**(搜索世界书) 按名称、描述、关联的角色或用户角色名称以及标签筛选。
- **Sort order**(排序方式) 提供 **Manual order**(手动排序)、**A-Z**、**Z-A**、**Newest**、**Oldest**、**Most tokens**(Token 数从多到少) 和 **Fewest tokens**(Token 数从少到多)。按大小排序时使用世界书全部条目的估算大小，包括已停用的条目。每行也会显示这一估算值。选 **Manual order** 时，把世界书拖到想要的位置，或者用 <kbd>Alt</kbd>+<kbd>Up</kbd> 和 <kbd>Alt</kbd>+<kbd>Down</kbd>。
- **New folder**(新建文件夹) 会建立一个库文件夹。把世界书拖到上面即可。在手机上，按住世界书，再拖动。这些文件夹和世界书内部的条目文件夹是两回事。文件夹里还可以再放文件夹，见[嵌套文件夹](../characters/library-organization.md#folders-inside-folders)。

每一行都有把世界书添加到当前打开的聊天的按钮，以及 **Copy**(复制，复制出这本世界书的副本) 和 **Delete**(删除) 按钮。鼠标悬停在该行时它们才出现，在手机上则一直可见。已关闭的世界书会显示 **OFF** 标记。点击图片可以上传或替换图片。

### 网格视图

**List view**(列表视图)和 **Grid view**(网格视图)按钮位于列表上方 **Lorebooks** 标题的末尾。网格为每本世界书显示一张图片，面板越宽，列数越多。拖动按钮旁的 **Picture size**(图片大小)滑块，可以把图片缩小或放大，范围是 10% 到 300%。面板标题栏里的 **Full screen**(全屏)按钮会让网格占满整个窗口。手机上没有这个按钮。按 **Escape** 或点击关闭按钮即可返回。打开编辑器时也会关闭。

点击图片可以放大查看世界书。**Edit lorebook**(编辑世界书)打开编辑器。**Active**(启用)和 **Enabled** 开关一样，可以在所有聊天中启用或停用这本世界书。

### 让 Lorebooks 面板浮动（电脑）

点击面板标题栏里的 **Float Lorebooks**(让 Lorebooks 浮动)（画中画按钮），或者用力拖动标题栏，就能让面板在你工作旁边的独立窗口里打开。拉宽后，列表会把行分成两列显示，窗口特别宽时分成三列。移动、停靠和关闭的方式和 Settings 一样：见[让面板浮在你的工作旁边](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer)。

### 分类

分类是给你的库用的标签，不影响世界书何时生效。选项卡有 **All**(全部)、**Active**(生效中，即与当前打开的聊天相关的世界书)、**World**(世界)、**Character**、**NPC**、**Spellbook**(法术书) 和 **Other**。你可以在世界书的 **Overview** 选项卡上更改分类，在那里 **Other** 叫作 **Uncategorized**(未分类)。

## 保存世界书组合

世界书组合是一组起了名字、搭配使用的世界书，比如某个设定用到的那几本世界书。选择时可以一次选中整组，不必一本本地选。组合只是引用你的世界书，不会复制它们。

1. 在 **Lorebooks** 面板里点击 **New set**(新建组合)。新组合会在 **Lorebook sets**(世界书组合) 下打开。
2. 在 **Set name**(组合名称) 里输入名称。
3. 点击 **Choose lorebooks**(选择世界书)，勾选要加入组合的世界书。每次改动都会自动保存。

以后要编辑组合，在 **Lorebook sets** 下点击它。它的 **Delete set**(删除组合) 按钮会删除这个组合，其中的世界书仍留在你的库里。删除一本世界书时，它会从所有组合中移除。

在 **Choose lorebooks** 上方的 **Use a saved set**(使用已保存的组合) 里选择一个组合。你有了组合之后，这个字段才会出现，位置如下：

- 新建 Roleplay(角色扮演) 时的 **Attach lorebooks**(附加世界书) 步骤。
- 智能体的固定来源世界书，比如 Knowledge Router 的。见[知识源：Knowledge Retrieval 与 Knowledge Router 智能体](../agents/knowledge-sources.md#choose-the-sources)。

选择组合会替换那里已选的世界书。之后你可以为那个聊天或智能体再添加或移除世界书，已保存的组合不会改变。

## 相关指南

- [世界书条目：关键词、位置与时机](entries.md)
- [世界书的 Token 预算与递归扫描](token-budgets.md)
- [世界书的语义搜索](semantic-search.md)
- [把世界书关联到角色和用户角色](linking-to-characters.md)
- [导入与导出世界书](import-export.md)
- [知识源：Knowledge Retrieval 与 Knowledge Router 智能体](../agents/knowledge-sources.md)
