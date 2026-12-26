# 设置方案

设置方案就是一组起了名字、可以反复套用的聊天设置：连接、提示词预设、智能体、工具、翻译、记忆功能、高级参数等等。想在另一个聊天里用同一套配置，直接套用方案就行，不必从头再设一遍。

方案位于 **Chat Settings**(聊天设置) 的最上方，适用于 Conversation(对话模式) 和 Roleplay(角色扮演)。Game(游戏模式) 聊天不显示方案控件。

**提示词预设**则不同。它控制系统提示词的结构和生成参数，在 Presets(预设) 面板里编辑。见[预设编辑器与提示词管理器](../prompts/presets.md)。设置方案是范围更大的一整套配置，提示词预设可以作为其中一项包含进来。

## 套用方案

1. 打开要修改的聊天，再打开 **Chat Settings**。见[聊天设置](chat-settings.md)。
2. 打开 **Profile**(设置方案) 下拉菜单（提示文字为 **Apply a settings profile to this chat**）。
3. 按名称选择一个方案。

聊天会立即更新。如果方案打开或关闭了 **Hide summarised messages**(隐藏已摘要消息)，聊天里已摘要的消息也会在同一时刻对模型隐藏，或重新显示。

要给多个聊天一次性套用方案，或用 **Default** 重置它们，请在聊天列表里选中它们。见[给多个聊天套用方案](managing-chats.md#applying-a-profile-to-several-chats)。

如果没有成功：聊天的设置和任何已保存的方案都对不上时，下拉菜单会显示 **Custom settings profile**。如果套用过的方案已被删除，则显示 **Missing profile - choose a profile**。选择另一个方案即可。

## 创建或编辑方案

1. 点击下拉菜单旁的 **New**(新建)（“New profile from this chat's settings”）。方案构建器会打开，槽位里已经放入这个聊天的设置。要修改已保存的方案，先选中它，再点击 **Edit**(编辑)。Default 方案不能编辑。
2. 输入 **Profile name**(方案名称)。
3. 填好各个槽位（见下面的列表）。
4. 点击 **Save and choose chats…**(保存并选择聊天)。
5. 要让新聊天使用这个方案，勾选 **Make this the default**(设为默认)。列表的第一项是 **New conversation chats**(新的 Conversation 聊天) 或 **New roleplay chats**(新的 Roleplay 聊天)。
6. 勾选现在就要套用这个方案的已有聊天。
7. 点击 **Apply to N chats**(套用到 N 个聊天)；如果一个都没勾，则点击 **Save**(保存)。

构建器按以下方式分组槽位：

| 分组 | 槽位 |
| --- | --- |
| **Chat**(聊天) | **Connection**(连接)、**Prompt preset**(提示词预设)、**Agents**(智能体)、**Tools**(工具) |
| **Story**(故事) | **Persona**(用户角色)、**Background**(背景)、**Lorebooks**(世界书) |
| **Pictures**(图片) | **Image style**(图像风格) |
| **Behind the scenes**(幕后) | **Parameters**(参数)、**Memory & summary**(记忆与摘要)、**Translation**(翻译) |

填写槽位的方法：

- 点击槽位的字段，会打开和预设及世界书选择器一样的窗口，里面有搜索框和你的库文件夹。只能放一项的槽位可以用 **None**(无) 清空。
- **Agents** 和 **Lorebooks** 可以选多项。在窗口中勾选，或用文件夹上的 **Add all**(全部添加)。各项会连同移除按钮显示在字段下方，**Clear selection**(清除选择) 会清空槽位。**Tools** 是复选框列表，勾选各工具即可启用。
- 在电脑上，可以在编辑器保持打开的同时打开资料库侧边栏，然后把项目拖到对应的字段上。
- **Parameters**、**Memory & summary** 和 **Translation** 只显示方案是否包含这些设置。先在 Chat Settings 中修改，再保存到方案里。

在新建聊天向导的 **Use a Profile**(使用方案) 步骤中，方案字段旁有 **New**，已保存的方案旁有 **Edit**。保存后，向导会选中该方案。

<a id="the-profiles-tab"></a>
## Profiles 选项卡

要在聊天之外管理方案，打开 **Presets**(预设) 面板并选择 **Profiles**(方案) 选项卡。这里会列出所有 Conversation 和 Roleplay 方案，各模式的 **Default**(默认) 方案排在前面。列表上方的 **All**(全部)、**Conversation** 和 **Roleplay** 按模式筛选，**Search profiles**(搜索方案) 按名称筛选。星标表示每种模式下新聊天使用的默认方案。

- 点击方案会在屏幕中央打开方案编辑器。**Back**(返回) 保存更改，**Cancel**(取消) 放弃更改。**Default** 方案无法编辑，因此不会打开。
- **Create settings profile**(创建设置方案) 会打开一个空白方案。用 **Conversation** 和 **Roleplay** 按钮选择模式。保存后，方案的模式会保留。
- 将鼠标悬停在一行上，可以加星设为默认、复制、导出或删除。手机上这些按钮始终显示在行的右侧。
- **Select profiles**(选择方案) 可一次导出或删除多个方案。**Select all profiles**(选择所有方案) 会跳过无法删除的 Default 方案。每个方案会单独导出为一个文件。
- **Import settings profile (.json)**(导入设置方案) 会加载 `.marinara-settings-profile.json` 文件。

Chat Settings 中的 **Edit** 仍会在聊天上方弹出方案编辑窗口。

## 把聊天设置保存到方案

要从聊天更新方案，先套用方案，修改聊天，再使用下拉菜单下方那排图标。

| 按钮 | 提示文字 | 效果 |
|---|---|---|
| Save | **Save current chat settings into this profile** | 替换方案里保存的值。 |
| Rename | **Rename profile** | 修改名称。 |
| Import | **Import settings profile (.json)** | 载入一个方案文件。 |
| Export | **Export settings profile (.json)** | 下载这个方案。 |
| Delete | **Delete profile** | 永久删除这个方案。 |

### 更新使用该方案的其他聊天

每个聊天都保存着自己的一份方案设置，所以保存方案本身不会改变其他聊天。如果同一模式下还有其他聊天在使用这个方案，**Other chats use this profile**(其他聊天正在使用此方案) 弹窗会询问：

- **Save to this profile only**(仅保存到此方案) 只保存方案，其他聊天保持原样。
- **Save and update N other chats**(保存并更新其他 N 个聊天) 还会把方案的 Chat Settings 复制到那些聊天里。那些聊天自己对这些设置做过的改动会被替换；在你执行保存的聊天里保持默认值的设置，在那些聊天里也会恢复为默认值。

如果没有其他聊天使用这个方案，**Save** 会直接保存，不会询问。多人模式房间永远不会通过这种方式更新。

<a id="choosing-the-default-profile"></a>

## 指定默认方案

下拉菜单旁边的星标用来标记该模式下新建聊天自动使用的方案。每种模式只能有一个默认方案。它的提示文字有 **Mark this profile as default for new chats in this mode**、**This profile is the default for new chats in this mode** 和 **Select a profile to mark it as default**。也可以在构建器里勾选 **Make this the default**。

## 导入和导出方案

**Export settings profile (.json)** 会下载一个 `.marinara-settings-profile.json` 文件，可以留作备份，也可以分享给别人。**Import settings profile (.json)** 会用兼容的文件新建一个方案，绝不会覆盖已有方案。旧版本导出的文件同样可以导入。导入失败时会显示 **Import failed**。

方案里存的是设置，不包含服务商的机密信息。导出或导入的方案也不会带上 Discord 镜像的 webhook、DeepLX 地址、DeepL 密钥、Intiface 地址和 Music DJ 文件夹。在这个安装上保存的方案会保留它们。导出的文件不包含用户角色、世界书和预设变量的选择，因为它们属于这个安装。

## Default 方案

Conversation 和 Roleplay 各自内置了一个 **Default**(默认) 方案。套用它会把受方案控制的设置恢复成 Marinara 在该模式下的默认值。它不能改名、覆盖或删除。相应的控件处于禁用状态，提示文字分别是 **Cannot save into the Default profile**、**Cannot rename the Default profile** 和 **Cannot delete the Default profile**。

<a id="favorite-window-layouts"></a>

## 收藏窗口布局

保存了布局的方案优先于收藏布局（**Reset View**(重置视图) 旁的星标，不是 **Profile** 下拉菜单旁的星标）；没有保存布局的方案会保留聊天原本的排列。见[为新聊天选择布局](windows-and-layouts.md#choose-a-layout-for-new-chats)。

## 方案包含哪些内容

方案保存的是这个聊天与模型对接的方式：

- 连接。
- 提示词预设（在 Conversation 中叫提示词来源），以及为它的[预设变量](../prompts/preset-variables.md)所做的选择。套用方案会把这些选择带入聊天。如果方案是在尚不支持保存这些选择时保存的，聊天会保留自己的选择。
- 智能体和工具。
- 翻译、Memory Recall(记忆功能) 和 Advanced Parameters(高级参数)。
- 窗口和按钮布局：位置、大小、固定、锁定、哪些工具在 Chat Settings 里或已弹出、打开的控制窗口，以及电脑和手机上的按钮位置。没有保存布局的方案（比如 **Default**）会保留聊天当前的布局。
- 是否隐藏布局提示。套用 **Default** 或没有这个选项的旧方案，会重新显示提示。
- 其他可复用的聊天选项。

方案还可以保存**初始选择**：一个用户角色、要启用的世界书，以及背景。

- 套用方案时，这些选择会复制到聊天里。如果方案某一项留空，聊天会保留自己的。
- 方案中的其他设置仍会替换聊天的设置。
- 这些选择不会保持关联。之后在聊天中做的改动只留在那个聊天里。
- **Save current chat settings into this profile** 会把方案里的世界书替换成通过 **Add Lorebook**(添加世界书) 或套用方案添加到聊天里的世界书。Lorebook Keeper 为这个聊天创建的世界书不会保存到方案里。如果没有添加过世界书，保存后方案里就没有世界书。方案会保留自己的用户角色和背景。如果方案没有背景，保存时会采用聊天的背景。
- 更新其他聊天绝不会改变它们的用户角色、世界书或背景。

方案不会替换属于聊天本身的内容：角色、立绘、摘要、标签、场景提示词和 **Author's Notes**(作者注释)。方案里也不包含聊天记录，以及宏变量、你关闭的角色或多人模式房间这类运行状态。早期版本保存的方案可能仍包含 **Author's Notes**，但套用时会保留聊天自己的注释。

### Save and update 会复制什么

**Save and update** 会把这些复制到其他聊天里：

- 生成和上下文选项。
- 群聊选项。
- 功能和命令开关。
- 智能体及其选项。
- 记忆和摘要设置。
- 翻译。
- 窗口布局。
- 预设变量的选择，仅限使用与方案相同提示词预设的聊天。

其余一切都保持各个聊天原有的样子：

- 它的连接、提示词预设和自定义提示词。
- 它的故事和角色。
- 它的世界书和背景。
- 它的 **Author's Notes** 和进度。
- 哪些 Roleplay 命令只能由它的旁白使用。
- Noodle 能否使用它的消息。

Advanced Parameters 和图像描述（是否开启，以及由哪个连接描述图像）只在使用方案所用连接的聊天里改变，因为它们是针对那个连接设置的。角色日程只有在你执行保存的聊天里被开启或关闭过，才会改变。Knowledge Retrieval、Knowledge Router、Lorebook Keeper 和 Expression Engine 的开关状态及其提示词模板，都保持各个聊天原有的设置。它们的来源、世界书或立绘由每个聊天自己选择。

## 相关指南

- [聊天设置总览](chat-settings.md)：方案保存的设置。
- [Preset Editor 与 Prompt Manager](../prompts/presets.md)：方案可以包含的提示词预设。
- [窗口、面板与布局](windows-and-layouts.md)：方案可以保存的窗口布局。
- [管理聊天列表](managing-chats.md#applying-a-profile-to-several-chats)：给多个聊天套用方案。
