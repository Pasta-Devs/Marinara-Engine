# 整理连接

本指南介绍如何在 **Connections**(连接) 面板里把账号和模型整理干净：折叠、加星标、移动、移除、文件夹、Shuffle(随机轮换) 和导出。添加账号见[连接 AI 服务商](connecting-to-a-provider.md)。

在电脑上，**Connections** 面板可以浮成独立窗口。它打开时会留出足够宽度，把 **Jobs**(分工) 页面、设备或另一个模型列表放在账号列表旁边。见[让面板浮在你的工作旁边](../settings/settings-overview.md#float-a-panel-beside-your-work-computer)。

## 账号列表

面板在 **Jobs** 摘要下方列出你的账号。每个账号显示它的图片、名称、模型数量和地址。有需要你处理的情况时，账号会在名称旁边注明：**Off**(关闭)、**Needs key**、**Low balance**(余额不足，按账号所用的货币计剩余不到 1) 或 **No credit left**(余额已用完)。Marinara 能读取账号的余额或套餐用量时，会在 **Edit account**(编辑账号) 的 **Usage and balance**(用量与余额) 下显示出来。模型行显示模型的图片、名称和徽章，比如它负责的工作（**Main**(主模型)、**Agents**(智能体)、**Images**(图像)）、**Custom settings**(自定义设置)、价格，或者订阅里包含的模型会显示 **Plan**(套餐)。**Built-in model**(内置模型) 卡片位于 **Jobs** 摘要下方。见[内置模型设置](local-model.md)。

点击账号行可以把它的模型折叠起来，再点一次重新显示。Marinara 会记住哪些账号折叠了。面板顶部的 **More actions**(更多操作，三个点) 里有这些项：

| 项 | 作用 |
| --- | --- |
| **Fold all accounts**(折叠全部账号)、**Open all accounts**(展开全部账号) | 折叠或展开所有账号。 |
| **Sort: Custom**(排序：自定义)、**Sort: A–Z**、**Sort: Z–A**、**Sort: Newest**(排序：最新)、**Sort: Oldest**(排序：最早) | 给账号排序。 |
| **Show only Off or Needs key**(只显示 Off 或 Needs key 的账号) | 只列出需要处理的账号。有账号需要处理时才会显示这一项。 |
| **Show cost badges**(显示费用徽章) | 显示每个模型的价格。 |
| **Group by folder**(按文件夹分组)、**Group by account**(按账号分组) | 切换模型的分组方式。见[文件夹](#folders)。 |
| **Import account**(导入账号)、**Export all accounts**(导出全部账号) | 见[导出与导入](#export-and-import)。 |

**Search models and accounts**(搜索模型和账号) 会随输入筛选列表。你有 8 个或更多模型时它才会显示。

有些账号能用到多家开发商的模型，比如 NanoGPT 或代理。它们的模型会分在 **via NanoGPT** 这样的标题下面。

### 账号操作

点击账号行上的 **⋯**：

| 操作 | 作用 |
| --- | --- |
| **Edit account**(编辑账号) | 打开它的设置，包括 **Name**(名称)、**Address**(地址)、**API key**(API 密钥) 和 **Use this account**(使用此账号)。 |
| **Replace key**(更换密钥) | 粘贴新密钥。如果其他账号上也有旧密钥，Marinara 会问要不要一并更新。 |
| **Test**(测试) | 检查密钥并显示结果。 |
| **Add model**(添加模型) | 打开这个账号的模型列表。 |
| **Select models**(选择模型) | 可以一次移动或删除多个模型。 |
| **Duplicate**(复制) | 添加这个账号的副本，连同它所有模型的副本。 |
| **Turn off**(关闭) / **Turn on**(开启) | 让 Marinara 停止或恢复使用这个账号。 |
| **Delete account**(删除账号) | 见下文。 |

要删除账号，点击 **Delete account**。Marinara 会请你确认，并在 **Used by**(使用者) 下面列出用到它的模型的东西：聊天、智能体、模型和工作。点击 **Delete with its N models**(连同它的 N 个模型一起删除)，就会删除这个账号和它的模型。之后那些聊天和工作需要另选模型。如果某个模型删不掉，编辑器会把它列在 **This account still has models. Remove these first:** 下面。逐个打开它们并移除。

在 **Edit account** 里，**Test account**(测试账号) 检查密钥，**Usage and balance**(用量与余额) 显示套餐用量，**More options**(更多选项) 里有 **Requests per minute**(每分钟请求数) 和 **Parallel requests**(并行请求数)。

### 服务商图标

每个账号显示它所属服务的图标。这些图标随 Marinara 一起提供，从不从网上加载。自定义地址如果在地址或名称里包含某个已知服务器或网关，比如 Ollama、LM Studio、KoboldCpp、Bifrost 或 LiteLLM，就显示它的图标；否则显示名称的首字母。想自己选，点击账号的图片，然后选一个服务的标志、上传一张图片，或者用文字。

<a id="starred-models"></a>

## 星标模型

星标用来标记想快速找到的模型。加了星标的模型会列在每个模型选择器靠上的 **Starred**(星标) 下：**Jobs** 页面的 **Model for**(用于……的模型) 窗口、**Model for this chat**(此聊天的模型)，以及 **Chat Settings**(聊天设置) 和智能体编辑器里的模型字段。

要给模型加星标，在账号的 **Add model** 列表里点它的星标，或者在模型的 **⋯** 菜单里选 **Star**(加星标)。把某项工作交给模型，也会把它保存下来。

要取消星标，再点一次它的星标。Marinara 会移除这个模型，并显示 **Undo**(撤销)，持续几秒。如果有聊天在用这个模型、它在 **Jobs** 里承担工作、有自己的设置，或者是所属账号的最后一个模型，它会留下来，只是去掉星标。提示消息会说明原因。

想调整顺序，在模型选择器里点击 **Starred** 旁的 **Edit order**(编辑顺序)，然后按住模型的拖动手柄拖动。各个账号的模型可以混合排列。用键盘时，将焦点移到手柄上，再按 **Alt + Up** 或 **Alt + Down**。排好后点击 **Done**(完成)。调整顺序期间，点击模型不会选中它。顺序会和其他设置一起保存，因此各设备上的顺序相同。单个账号自己的 **Starred** 列表也采用这个顺序。后来加上星标的模型会放到末尾。

## 模型操作

点击模型行上的 **⋯**：

| 操作 | 作用 |
| --- | --- |
| **Use for…** | 打开工作列表。点击其中一项即可分配给模型，和在 **Jobs** 页面上选择一样。已分配的工作会带勾。 |
| **Edit model**(编辑模型) | 打开它的设置。点击模型行效果相同。 |
| **Move to account…**(移到账号…) | 把模型移到另一个账号。之后它使用那个账号的密钥。 |
| **Folder**(文件夹) | 把模型放进文件夹。 |
| **Duplicate** | 完整复制一份，设置相同。 |
| **Add to Shuffle**(加入随机轮换) / **Remove from Shuffle**(移出随机轮换) | 见 [Shuffle](#shuffle)。 |
| **Change picture**(更换图片) | 打开图片选项。 |
| **Remove**(移除) | 在你确认后删除这个模型。确认窗口会列出用到它的东西。 |

移动模型时，它的名称、图片、工作和聊天都会跟着一起移过去，服务相关的选项会重置。

在电脑上，可以把模型行拖到某个聊天上，让这个聊天使用该模型。

### 模型的设置窗口（电脑）

在电脑上，模型设置会在浮动窗口里打开，不会盖在变暗的屏幕上。窗口打开期间，Marinara 的其他部分仍然可以使用。

- 拖动标题栏来移动窗口，拖动边缘来调整大小。把它放到屏幕左边缘或右边缘可以停靠，放到顶部边缘则会占满屏幕。无论打开哪个模型，它都会出现在你上次留下的位置。
- 从浮动的 **Connections** 窗口里打开模型，设置打开期间，那个窗口会移进侧边栏。列表留在那里，方便切换模型。
- 点击列表里的另一个模型，就会改为显示它的设置。如果有未保存的改动，Marinara 会先询问：**Keep editing**(继续编辑)、**Discard**(放弃) 或 **Save & close**(保存并关闭)。
- 窗口较宽时，设置会分成两列，减少滚动。
- 和之前一样，**Escape** 或 **×** 可以关闭它。如果 **Connections** 窗口之前移进了侧边栏，它会飞回原来位置的窗口并保持打开，侧边栏恢复之前的内容。在手机上，模型设置仍会在底部面板里打开。

<a id="folders"></a>

## 文件夹

文件夹用来给模型分组，比如 **RP** 和 **Work**。在 **More actions** 里选 **Group by folder** 就能显示文件夹。一个模型只放在一个文件夹里。

1. 点击模型上的 **⋯**，选择 **Folder**。
2. 选一个文件夹，或者点击 **New folder…**(新建文件夹…)，输入名称，再点击 **Create**(创建)。

文件夹可以设置图标和颜色。要重命名或删除文件夹，打开它的 **⋯** 菜单。同一个菜单里还有 **New subfolder**(新建子文件夹) 和 **Move folder**(移动文件夹)。文件夹里还可以再放文件夹，见[嵌套文件夹](../characters/library-organization.md#folders-inside-folders)。删除文件夹会保留其中的模型，它们会移到上一级文件夹，或者归到 **Not in a folder**(不在文件夹中) 下面。

## Shuffle

Shuffle 让聊天每写一条回复就换一个模型。用它可以把请求分摊到多个服务或多个模型上。

1. 点击每个想放进池子的模型上的 **⋯**，选择 **Add to Shuffle**。
2. 在聊天里，从聊天输入框打开 **Model for this chat**，或者打开 **Chat Settings → Connection → Model**(聊天设置 → 连接 → 模型)，然后选 **Shuffle**。

之后每条回复都会从你的 Shuffle 池里随机挑一个模型。

<a id="pick-some-models-more-often"></a>

### 让部分模型更常被选中

不给模型设置权重时，池里每个模型的机会都相同。想让一个模型写大部分回复、其他模型增添变化时，就用权重。

1. 打开 **Settings → Advanced → Features**(设置 → 高级 → 功能)，开启 **Weighted Shuffle**(加权随机轮换)。
2. 在聊天里打开 **Model for this chat**，选 **Shuffle**。
3. 在池里每个模型旁边的输入框里填写权重，然后按 <kbd>Enter</kbd> 或点击输入框外面。

一个模型被选中的概率等于它的权重除以所有权重之和。权重为 1、4 和 2 时，三个模型平均每 7 条回复中分别写 1、4 和 2 条。每个输入框旁边的百分比显示的就是这个份额。等待审查的模型，或者账号已关闭或需要密钥的模型，不会被 Shuffle 选中，所以会显示 **Skipped** 而不是百分比。把鼠标指向 **Skipped**，就能看到原因。

新模型的权重从 1 开始。权重可以是 0.001 到 1000 之间的任意数字。超出这个范围的数字会改成最接近的边界值，所以 0 会变成 0.001。低于 0.1% 的份额显示为 `<0.1%`。要把模型移出池子，取消勾选即可。关闭 **Weighted Shuffle** 后，权重会保留但不再使用，所有模型的机会又变得相同。

如果某条回复挑中的模型失败了，而 **Main** 设置了 **If it fails**(失败时) 模型，就会改由那个模型写这条回复。一条通知会说明失败的是哪个模型以及简短原因，例如“key rejected”、“rate limited”或“not found”；服务返回了错误码时，也会一并显示。这条回复会保留一个小小的 **Fallback**(后备) 标签。点按它或把鼠标指向它，就能再次看到同一行说明。

在 **Model for this chat** 里选的模型只改变这个聊天。要更改新聊天用的模型，在 **Jobs** 摘要里设置 **Main**。

<a id="export-and-import"></a>

## 导出与导入

账号可以导出成文件，用来备份，或者搬到另一个安装环境，之后再导入回来。

> **警告：** 导出文件里绝不包含 API 密钥。导入之后，要逐个打开账号，重新填写密钥。永远不要把密钥分享给任何人。

- **导出单个模型：** 用 **Edit model** 打开它，点击 **Export model**(导出模型)。
- **导出全部：** 打开 **More actions**，选择 **Export all accounts**。Marinara 会提醒你文件里不含密钥。点击 **Export**(导出)。
- **导入：** 打开 **More actions**，选择 **Import account**。把一个或多个文件（`.json`、`.jsonl` 或 `.zip`）拖进窗口，或者点击窗口浏览选择。你导出的 `marinara-connections.zip` 也可以导入。每个导入的账号在你补上密钥之前，密钥都是空的。

单个模型下载下来是一个 `.connection.json` 文件。多个则一起打包成 `marinara-connections.zip`。星标会一并导出。服务的模型目录不会，所以第一次打开该账号的模型时会重新加载。

## 相关指南

- [连接 AI 服务商](connecting-to-a-provider.md)
- [聊天设置总览](../chats/chat-settings.md)
