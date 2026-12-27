# 管理聊天列表

**Chats**(聊天) 面板放着你所有的聊天。在这里可以新建、查找、排序、整理和删除聊天。点击顶栏的 **Chats** 即可打开；如果看不到它，先打开 **More**(更多)。

在电脑上，**Chats** 与 **Characters**(角色) 等面板共用同一个侧边栏。一次只显示一个面板：打开面板会替换 **Chats**，点击 **Chats** 则切回聊天列表。侧边栏默认在右侧，除非你把 **Sidebar side**(侧边栏位置) 设为 **Left**(左侧)（见[外观设置](../appearance/appearance-settings.md#other-app-style-controls)）。在手机或平板上，它会作为全屏面板打开。

在电脑上，**Chats** 也可以浮成聊天旁边的独立窗口，这样面板占用侧边栏时它仍会开着：点击标题栏里的 **Float Chats**(让 Chats 浮动)，或把标题栏拖出来。在窗口里选中的聊天会在它后面打开，窗口继续开着。见[让面板浮在你的工作旁边](windows-and-layouts.md#float-a-panel-beside-your-work-computer)。

## 聊天列表与模式选项卡

面板顶部有三个模式选项卡。每个选项卡只列出对应模式的聊天。

| 选项卡 | 模式 |
| --- | --- |
| **CONVO** | Conversation(对话模式)：即时通讯式的聊天。 |
| **RP** | Roleplay(角色扮演)：带角色和世界状态追踪的场景。 |
| **GM** | Game：由 AI 主持的单人 RPG。 |

每一行显示聊天名称和其中角色的头像。在 Conversation 聊天里，头像上的彩色小点表示那个角色的状态。红色角标是未读消息的数量。带一个小分支图标和数字的行，表示这个聊天有好几个分支，它们归在同一行里。见[聊天分支](branches.md)。

## 新建聊天

开始之前：在 **Connections**(连接) 里至少添加一个账号。见[连接 AI 服务商](../connections/connecting-to-a-provider.md)。

1. 点击你想要的模式选项卡。
2. 点一下面板顶部的 **Add**(添加)（**+** 按钮）。

Marinara 会创建并打开这个聊天，旁边同时打开 **Chat Settings**(聊天设置) 和一个设置向导。聊天的初始名称是 **New Conversation**、**New Roleplay** 或 **New Game**。如果你为 Conversation 或 Roleplay 保存过一个加了星标的默认设置方案，Marinara 会把它套用到新聊天上。见[设置方案](settings-profiles.md)。

如果没有成功：还没有保存任何账号时，打开的不是聊天，而是 **Add account**(添加账号) 窗口。选一个服务，点击 **Connect**(连接)，然后选择一个模型。完整步骤见[连接 AI 服务商](../connections/connecting-to-a-provider.md)。

## 导入聊天

面板顶部的 **Import / Export**(导入 / 导出) 会打开 **Import / Export Chats**(导入 / 导出聊天) 窗口。它可以导入 SillyTavern 或 Marinara 的 `.jsonl` 聊天，或包含这些文件的 `.zip`，也可以把聊天导出成一个 `.zip`。见[把聊天导入成新聊天](export-import.md#import-a-chat-as-a-new-chat)和[一次导出多个聊天](export-import.md#export-several-chats-at-once)。

## 给聊天改名

聊天名称只给你自己看，不会发给模型。

1. 打开聊天，再打开 **Chat Settings**。
2. 在 **Chat Name**(聊天名称) 中点击当前名称。
3. 输入新名称，然后按 <kbd>Enter</kbd> 或点击对勾。

怎么打开这个面板，见[聊天设置总览](chat-settings.md)。

<a id="delete-a-chat"></a>

## 删除聊天

1. 点一下聊天那一行上的垃圾桶按钮。在电脑上，把鼠标指向那一行时它才会显示。
2. 在 **Delete chat**(删除聊天) 对话框里点击 **Delete**(删除)。

删除是永久的。它也会中止这个聊天里仍在生成的回复。

如果这个聊天有好几个分支，对话框会说明有几个，并提供 **Delete This Branch Only**(只删除这个分支) 或 **Delete All N branches**(删除全部 N 个分支)。想在不删除聊天的前提下管理分支，见[删除分支](branches.md#delete-a-branch)。

这些对话框由全应用范围的设置 **Confirm before deleting**(删除前确认) 控制。它默认开启，在 **Settings → General**(设置 → 常规) 里。

## 聊天文件夹

文件夹用来在一个模式选项卡内给聊天分组。

1. 打开一个至少有一个聊天的选项卡。只有这时，选项卡下方才会出现 **New Folder**(新建文件夹)。
2. 点击 **New Folder**。文件夹会命名为 **unnamed**(之后依次是 **unnamed 2**、**unnamed 3**)。

| 想做什么 | 怎么做 |
| --- | --- |
| 给文件夹改名 | 双击它或在触屏上点两下，或者聚焦它再按 <kbd>F2</kbd>。空名称会被忽略。 |
| 删除文件夹 | 点击文件夹那一行上的垃圾桶按钮。文件夹里有聊天或文件夹时，会出现 **Delete folder**(删除文件夹) 对话框。聊天会移到上一级文件夹或顶层，不会被删除。 |
| 在文件夹里新建文件夹 | 点击文件夹那一行上的 **New subfolder**(新建子文件夹)。文件夹最多可以嵌套六层，见[嵌套文件夹](../characters/library-organization.md#folders-inside-folders)。 |
| 把文件夹移进另一个文件夹 | 把它拖到另一个文件夹的名称上，或者点击它那一行上的 **Move folder**(移动文件夹)。 |
| 调整文件夹顺序 | 把文件夹上下拖动。排序菜单会切换为 **Custom**(自定义)。 |
| 把聊天放进文件夹 | 把聊天那一行拖到文件夹上。在触摸屏上，要先长按聊天大约半秒。 |
| 把聊天移出文件夹 | 把它拖到文件夹下方的空白区域。 |

选中了多个聊天时，拖动其中一个会带着整批一起移动。不在文件夹里的聊天排在文件夹下方。

## 搜索、排序和筛选

### 按名称查找聊天

每个选项卡都有一个搜索框，占位文字是 **Search conversations**、**Search roleplays** 或 **Search games**。输入一个词即可。它匹配聊天名称、标签和角色名称，不匹配消息正文。

### 在所有聊天中查找消息

1. 点一下排序菜单旁边的 **Search all chats**(搜索所有聊天) 按钮。
2. 输入要找的词。

它会搜索所有聊天，并可以按模式、角色、发送者和日期筛选。

排序菜单（**Sort chats**(聊天排序)）有这些选项：

| 选项 | 顺序 |
| --- | --- |
| **Custom** | 你的文件夹顺序。 |
| **Manual order**(手动排序) | 按你拖动排好的顺序排列聊天。用键盘时，聚焦一个聊天后按 <kbd>Alt</kbd>+<kbd>Up</kbd> 或 <kbd>Alt</kbd>+<kbd>Down</kbd>。 |
| **Recent**(最近) | 最近活跃的排在最前。这是默认值。 |
| **Newest**(最新) | 最近创建的排在最前。 |
| **Oldest**(最早) | 最早创建的排在最前。 |
| **A-Z** 和 **Z-A** | 按名称排序。 |

只要这个选项卡里有聊天带标签，就会出现一个 **Tags (N)**(标签) 按钮。点击它打开标签列表：

- 点击某个标签，就只显示带这个标签的聊天。再点一次则隐藏带这个标签的聊天（标签显示为 **− tag**）。第三次点击会把它从筛选条件里移除。
- 选了多个标签时，选择 **Any (OR)**(任意，或) 会显示带任一标签的聊天，选择 **All (AND)**(全部，且) 则显示带所有标签的聊天。
- 点击 **Clear**(清除) 移除所有标签筛选条件。

这个面板不能给聊天添加标签。

<a id="selecting-multiple-chats"></a>

## 选中多个聊天

1. 点击 **More actions**(更多操作)（排序菜单旁的 **⋯** 按钮），再点击 **Select chats**(选择聊天)。
2. 逐个点击你想要的聊天。这时点击不会打开聊天，各行会显示一个复选框。
3. 使用底部的操作栏，它会显示选中了多少个聊天。

**Export**(导出) 会把选中的聊天下载成一个 `.zip` 文件，里面是一个个 `.jsonl` 文件（见[一次导出多个聊天](export-import.md#export-several-chats-at-once)）。**Delete** 会先弹出 **Delete Chats**(删除聊天) 对话框请你确认，然后删除它们。**Move**(移动) 会把它们放进你选的文件夹。要退出选择模式，点击操作栏里的 **Done**(完成)，或选择 **More actions → Cancel selection**(更多操作 → 取消选择)。切换选项卡也会清空选择。

<a id="applying-a-profile-to-several-chats"></a>

### 给多个聊天套用方案

在 Conversation 和 Roleplay 选项卡上，**Profile**(配置) 会给每个选中的聊天套用一个[设置方案](settings-profiles.md)。选 **Default**(默认) 可以把它们恢复成默认设置，这会关闭自主消息。跨聊天感知默认是开启的，所以套用 **Default** 会让它保持开启。想一次性在多个聊天里把两者都关掉，就保存一个两者都关闭的方案，再套用那个方案。

1. 选中聊天，然后点击 **Profile**。
2. 从列表里选一个方案。
3. 在对话框里确认。

聊天会采用该方案的设置，此后一直使用这个方案。聊天里的消息、角色、模型、提示词预设和用户角色保持不变。如果还想把模型、提示词预设和用户角色也换成该方案里的，确认之前请勾选 **Also switch their Model, prompt preset and persona to the profile's**。该方案的世界书会添加到每个聊天里。

如果某个聊天无法修改，它会保持选中，并且会有一条消息告诉你有多少个聊天已被修改，方便你再试一次。

## 主页上的最近聊天

主页上有一个 **Recent Chats**(最近聊天) 小组件，列出你最近的聊天。每个聊天显示名称、模式角标和最后一条消息。点击某个聊天即可打开它。还没有任何聊天时，它会显示 **Your chats will show here**。见[主页小组件](../home/welcome.md#home-widgets)。

## 相关指南

- [导出与导入聊天](export-import.md)：文件格式、导入和批量导出。
- [聊天分支](branches.md)：分支组和删除分支。
- [设置方案](settings-profiles.md)：可以给多个聊天套用的方案。
- [窗口、面板和布局](windows-and-layouts.md#float-a-panel-beside-your-work-computer)：让 **Chats** 浮成独立窗口。
