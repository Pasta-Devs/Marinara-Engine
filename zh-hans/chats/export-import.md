# 导出与导入聊天

把聊天保存成文件，分享成可读的故事，或者把来自 Marinara 或 SillyTavern(另一款角色扮演聊天应用) 的聊天文件重新加载进来。可以导出单个聊天、聊天的一部分，也可以一次导出多个聊天。

<a id="file-formats-you-will-see"></a>

## 会遇到的文件格式

| 格式 | 说明 | 能重新导入吗？ |
| --- | --- | --- |
| **JSONL** | JSON Lines 的缩写，一种纯文本文件，每行保存一条消息。这是默认格式。 | 能 |
| **Text** | 可读的 `.txt` 记录。 | 不能 |
| **Markdown** | 可读的 `.md` 文件。开头是聊天名称和它涵盖的日期，之后每条消息都列在发言者的名字下面。 | 不能 |
| **Story** | 带样式的 `.html` 网页，显示每位发言者的名字和头像。用浏览器打开就能阅读、分享或打印。 | 不能 |

**Markdown** 和 **Story** 文件不包含系统消息，也不包含对你隐藏的消息。聊天导入接受单独的 **JSONL** 文件，也接受打包在 `.zip` 里的文件，所以以后还想导入这个聊天的话，请导出成 **JSONL**。

**JSONL** 文件不会带上聊天里保存的几个地址：Discord 镜像的 webhook、DeepLX 地址、DeepL 密钥、Intiface 地址和 Music DJ 文件夹。导入时也绝不会把它们带进来。如果你用到了这些，请在导入后的聊天的 **Chat Settings**(聊天设置) 里重新填写。

导出整个聊天的 **JSONL** 文件还会保留聊天的记忆：任何聊天的 Memory Recall 记忆，以及 Roleplay 聊天里 Advanced Memory 的场景摘要、角色回想和设置。导入后的聊天无论在这个安装上还是另一个安装上，都会保留它们。它的角色先按 ID 匹配，再按名字匹配。文件里没有搜索向量，所以导入后你的嵌入来源会在后台重新生成它们。Advanced Memory 从第一条回复起就能回想起它的场景，Memory Recall 记忆则在向量生成后就能被召回。按范围导出不会带上记忆。

## 导出单个聊天

1. 打开这个聊天。
2. 打开 **Chat Settings**，展开 **Chat Name** 下方的 **Chat Branches**(聊天分支)。即使聊天只有一个分支，导出按钮也在这个区域里。
3. 点击 **JSONL**、**Text**、**Markdown** 或 **Story**。

浏览器随即下载文件。文件里是你正在查看的分支及其消息。

<a id="export-part-of-a-chat"></a>

## 导出聊天的一部分

想只保存部分消息，就用 **Export a range**(导出指定范围)。Game(游戏模式) 聊天里没有这个功能。

1. 在 **Chat Branches** 里点击 **Export a range**。
2. 先点击第一条消息，再点击最后一条消息。提示文字是“Select the first and last message to export.”
3. 点击 **Export selected**(导出所选)。
4. 在 **Export messages**(导出消息) 窗口里核对消息数量以及第一条和最后一条消息，然后选择 **Text**、**Markdown**、**JSONL** 或 **Story**。

Marinara 会导出从你选的第一条到最后一条之间的所有消息。点击 **Cancel**(取消) 可以中止，不导出任何内容。

<a id="export-several-chats-at-once"></a>

## 一次导出多个聊天

可以在 **Import / Export**(导入 / 导出) 窗口里选择聊天，也可以在列表里选择。

从 **Import / Export** 窗口操作：

1. 在 **Chats**(聊天) 中点击要用的模式选项卡：**CONVO**、**RP** 或 **GM**。窗口只列出这个选项卡里的聊天。
2. 点击面板顶部的 **Import / Export**。**Import / Export Chats**(导入 / 导出聊天) 窗口会打开。
3. 点击 **Export**(导出)。
4. 勾选要导出的聊天。**Select all**(全选) 会勾选显示的所有聊天，文件夹上的 **Add all**(全部添加) 会添加该文件夹及其子文件夹里的聊天。可以搜索来缩小列表范围。
5. 点击 **Export (N)**(导出 N 个)。

从列表操作：

1. 点击 **More actions**(更多操作)（排序菜单旁的 **⋯** 按钮），再点击 **Select chats**(选择聊天)。
2. 逐个点击要导出的聊天。底部会出现一个条，显示已选数量，比如“3 selected”。
3. 点击这个条上的 **Export**。

无论哪种方式，浏览器都会下载一个 `.zip` 文件，里面每个聊天一份 **JSONL** 文件。批量导出固定使用 **JSONL**。选择栏还可以删除、移动聊天，以及给聊天套用方案：见[选中多个聊天](managing-chats.md#selecting-multiple-chats)。

<a id="import-a-chat-as-a-new-chat"></a>

## 把聊天导入成新聊天

这种方式用 Marinara 保存的或从 SillyTavern 导出的 `.jsonl` 文件新建聊天，也支持包含这些文件的 `.zip`，例如批量导出的文件。

1. 在 **Chats** 中点击面板顶部的 **Import / Export**。**Import / Export Chats** 窗口会打开。
2. 点击 **Import**(导入)。
3. 把一个或多个文件拖到窗口上，或者点击窗口浏览文件。每个文件可以是一个 `.jsonl` 聊天，也可以是包含多个 `.jsonl` 聊天的 `.zip`。

窗口会自动关闭，并有一条消息说明导入了什么。Marinara 随后会切换到导入聊天的模式选项卡并打开它。导入多个文件时，会打开最后一个。如果有文件导入失败，或某个聊天需要检查（例如它的用户角色不在你的库里），窗口会保持打开并显示列表。

Marinara 导出的文件保留原来的模式。SillyTavern 文件会成为 Roleplay 聊天。文件里写有角色名称的聊天，会关联到资料库中同名的角色。想深入了解 SillyTavern 文件，见[从 SillyTavern 导入](../data/importing-from-sillytavern.md)。

如果没有成功：窗口会在文件旁显示原因。如果 `.zip` 里没有 `.jsonl` 文件，会显示“No importable files were found inside that ZIP archive.”

<a id="import-a-chat-as-a-new-branch"></a>

## 把聊天导入成新分支

这种方式把 `.jsonl` 文件加载进已有的聊天，成为一条新分支。见[聊天分支](branches.md)。

1. 打开要添加分支的那个聊天。
2. 打开 **Chat Settings**，展开 **Chat Branches**，点击 **Import**。
3. 选择一个从 SillyTavern 或 Marinara 导出的 `.jsonl` 文件。

屏幕上会出现“Imported N messages as a new branch”，Marinara 随即切换到新分支。它会加入聊天的分支组，并沿用当前聊天的角色、用户角色、连接和提示词预设。

如果没有成功：会出现一条 **Import failed** 消息，并写明原因。

## 让导出文件包含推理内容和私人笔记

有两个设置决定隐藏的文字要不要写进导出文件。两者都是 **Settings → Advanced → Message Tools**(设置 → 高级 → 消息工具) 里的开关，默认都是关闭的。单个聊天的导出和 `.zip` 导出都受它们影响。

| 设置 | 开启时 |
| --- | --- |
| **Include reasoning in exports**(导出时包含推理内容) | 把模型保存的思考内容加入每一种格式。在 **Markdown** 和 **Story** 文件里，它位于消息下方一个可折叠的 **Thinking** 部分中。 |
| **Include private notes in exports**(导出时包含私人笔记) | 把你给消息写的私人笔记加入 **JSONL** 和 **Text** 导出。 |

> **警告：** 分享聊天记录之前，让这两个设置都保持关闭。隐藏的推理和私人笔记里可能有你本不打算发出去的内容。

## 相关指南

- [聊天分支](branches.md)：**Chat Branches** 区域及其导出按钮。
- [管理聊天列表](managing-chats.md)：选择、移动和删除多个聊天。
- [从 SillyTavern 导入](../data/importing-from-sillytavern.md)：从 SillyTavern 迁移聊天、角色等内容。
- [备份与恢复 Marinara](../data/backup-and-restore.md)：一次保存全部数据。
