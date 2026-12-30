# Marinara Engine 入门

Marinara Engine 是一个用来和 AI 角色聊天、玩角色扮演的应用。它跑在你自己的电脑上。本指南介绍主页，以及开始第一次聊天的步骤。

## 开始第一次聊天

开始之前：你需要一个 AI 服务发的 API 密钥（一串秘密字符，作用类似密码），或者使用下文介绍的 **Built-in model**(内置模型)。

1. 安装 Marinara Engine，然后在浏览器里打开它。到 [Marinara Engine 安装](../INSTALLATION.md)里选择你的平台。
2. 添加一个账号。一个账号就是某个 AI 服务的一个 API 密钥。见[连接 AI 服务商](../connections/connecting-to-a-provider.md)。
3. 挑选这个账号要用的模型。同一篇指南里有操作方法。
4. 创建或导入一个角色。打开 **Characters**(角色) 面板，点击 **Add**(添加) 打开 **Create character**(创建角色) 窗口，或者点击 **Import / Export**(导入 / 导出) 从文件导入一张角色卡。见[创建和编辑角色](../characters/creating-and-editing-characters.md)。
5. 点击顶栏的 **Chats**(聊天)，打开聊天列表。它的选项卡写着 **CONVO**、**RP** 和 **GM**。选一个，然后点击 **Add**(添加)。它的提示文字会随选项卡显示为 **New conversation**、**New roleplay** 或 **New game**。
6. 按照打开的设置窗口操作。最后一个按钮随模式而定，是 **Start chatting**(开始聊天)、**Start**(开始) 或 **Create world**(创建世界)。

你会看到：新聊天打开，你可以写第一条消息了。

如果你还没有账号，会先打开添加账号的窗口，最后一步是 **Start chatting**(开始聊天)。如果 **Set up**(设置) 窗口要你选择账号，就从列表里选一个，然后点击 **Create chat**。

Marinara 不自带在线 AI。多数人会连到在线服务。你也可以下载 **Built-in model**，这是一个在你电脑上运行、不需要 API 密钥的小模型。它适合做轻量的辅助工作，不适合当主力聊天模型。见[内置模型设置](../connections/local-model.md)。

第一次打开 Marinara 时，它会先问你的年龄和要用的语言，然后开始一段简短的引导。见[首次使用的引导教程](tutorial.md)。引导结束后，Professor Mari 会提议一步一步陪你做出第一个角色和第一个聊天。你也可以以后再开始：见[AI 角色扮演入门](tutorial.md#play-the-introduction-to-ai-roleplay)。哪一步卡住了？问问内置助手 Professor Mari：[Professor Mari，你的应用内助手](professor-mari.md)。

<a id="confirm-your-age-and-accept-the-terms"></a>

### 确认年龄并接受条款

Marinara Engine 仅供成年人使用。它会最先问你是否已满 18 岁，并显示使用条款。在这个界面推出之前安装的版本，会在更新之后询问。

1. 在 **Are you 18 or older?**(你已满 18 岁吗？) 下面点击 **Yes**(是)。Marinara 只问这一次，在这个安装里不会再问。
2. 阅读要点。链接会打开完整的使用条款 (**Terms of use**) 和隐私政策 (**Privacy policy**)。
3. 点击 **Accept**(接受)。如果条款以后有改动，Marinara 可能会再显示一次。

两个回答都保存在服务器上，所以无论在哪台设备上，你的其他浏览器都不会再问。每部手机上的应用会自己问一次。如果一台服务器有多人使用，一个人的回答对所有人都有效。

**No**(否) 会关闭桌面应用和 Android 应用。浏览器和 iPhone 则会显示 **Marinara Engine is for adults only**(Marinara Engine 仅供成年人使用)，由你自己关闭页面或应用。如果不小心点了 **No**，关掉浏览器标签页或应用，再打开 Marinara 就行。

<a id="choose-your-language"></a>

### 选择你的语言

接着，新安装的 Marinara 会列出各种语言，每种语言都用它自己的名称显示。如果列表里有你设备的语言，它已经选好了。

1. 选一种语言。
2. 点击 **Continue**(继续)。除英语外，每种语言都要下载一次，所以这一步需要联网。

如果下载失败，点击 **Try again**(重试)，或者点击 **Continue in English**(用英语继续)。以后可以在 **Settings → General → App behavior → Language** 里更改语言。

## 主页一览

没有打开任何聊天时，显示的就是主页。它看起来像一个网页浏览器：顶部是标签页和书签，下面是小组件。

- **标签页。**点击 **Professor**(教授) 会打开 Professor Mari。有些已安装的智能体会添加自己的标签页。想从任意标签页回到主页面，点击顶栏左上角的 **Home**(主页)。在 **Settings → Appearance → App style**(设置 → 外观 → 应用样式) 中把 **Sidebar side**(侧边栏位置) 设为 **Left**(左侧) 时，**Home** 在右上角。
- **搜索栏。**Marinara 的搜索功能叫作万能搜索栏（omnibar）。在电脑上，点击标签页下方的搜索栏，或者按 <kbd>Ctrl</kbd>+<kbd>K</kbd>(Mac 上是 <kbd>⌘</kbd>+<kbd>K</kbd>)，即可查找聊天、角色、世界书、设置、消息等内容。窄窗口上不显示这个搜索栏，但快捷键仍然可用。手机和平板上也不显示，要搜索的话，从应用顶栏的左半边往下拉。从右半边往下拉会打开 Professor Mari。
- **书签。**通往 **Discord**、**Support**(支持)、**Credits**(致谢)、**Documentation**(文档)、**Tutorial**(教程)、**Introduction to AI roleplay**(AI 角色扮演入门)、**FAQ**(常见问题)、**Achievements**(成就) 和 **Widgets**(小组件) 的快捷链接。**Achievements** 只有开启了成就设置才会显示。手机应用还有 **Report a problem**(报告问题)。手机应用在手机本机上运行 Marinara 时，没有 **Support** 链接。书签只在主页面上显示。在手机、平板或窄窗口上，点击标签页左侧的书签按钮（**Open bookmarks**(打开书签)），就能以列表形式查看它们。

中间是应用图标、**Marinara Engine** 字样和版本号。下面的 **Conversation**(对话模式)、**Roleplay**(角色扮演) 和 **Game**(游戏模式) 按钮，分别以对应模式新建一个聊天。

<a id="choose-a-chat-mode"></a>

## 选择聊天模式

新建聊天时选择一种模式。

- **Conversation**：普通的 AI 聊天，界面像即时通讯软件。见 [Conversation 模式：入门](../conversation/getting-started.md)。
- **Roleplay**：和一个或多个角色一起展开的故事。应用会追踪场景，比如地点和时间。见 [Roleplay 模式：入门](../roleplay/getting-started.md)。
- **Game**：单人游戏。AI 担任叙述故事的游戏主持人（Game Master）。你会有一队同伴（队伍）、掷骰、地图和任务。见 [Game mode：入门](../game/getting-started.md)。

<a id="home-widgets"></a>

## 主页小组件

小组件是可以显示、隐藏和移动的小卡片。

1. 点击书签里的 **Widgets**。**Home widgets**(主页小组件) 窗口随即打开。它把小组件分别列在 **Built-in**(内置)、**Agents**(智能体) 和 **Personal**(个人) 下。
2. 点击小组件旁边的眼睛按钮即可显示或隐藏它。重新显示的小组件会放到主页上第一个空位。
3. 要移动小组件，拖动它右上角的手柄。在电脑上，指针移到小组件上时手柄才会出现。

你的布局保存在这个浏览器里。个人小组件还有编辑和删除按钮。窗口底部的 **Browser chrome**(浏览器外框) 有一个开关：**Show URL bar**(显示地址栏) 用来在电脑上显示或隐藏搜索栏。

你可以请 Professor Mari 为你做一个个人小组件。已安装的智能体也能添加小组件。

## 参考：内置小组件

| 小组件 | 作用 | 初始是否显示 |
| --- | --- | --- |
| **Professor Mari** | **Ask Professor Mari**(问问 Professor Mari) 会打开她的聊天。 | 是 |
| **Recent chats**(最近聊天) | 你最近的聊天。点击某个聊天即可重新打开。为空时显示 **Your chats will show here**(你的聊天会显示在这里)。 | 是 |
| **Learn the Engine**(了解引擎) | 链接到 **Documentation**、**Replay tutorial**(重看教程)、**Introduction to AI roleplay**(AI 角色扮演入门) 和 **Read FAQ**(查看常见问题)。 | 是 |
| **What's new**(新功能) | **See what's new**(查看新功能) 和 **Read release notes**(查看发行说明)。 | 是 |
| **Community**(社区) | 链接到 **Discord**、**Support** 和 **Credits**。 | 是 |
| **Character library**(角色库) | 每天从你的角色里挑选一批新的展示。 | 否 |
| **Discovery desk**(发现台) | 你还没安装的智能体。**Browse agents**(浏览智能体) 会打开目录。 | 否 |
| **Character of the day**(今日角色) | 从你的角色库里选出的一个角色，带有 **Start a chat**(开始聊天) 和 **View character**(查看角色)。 | 否 |
| **Clock & calendar**(时钟与日历) | 今天的日期和时间。 | 否 |
| **Achievements** | 你最近获得的成就和最接近完成的成就。需要开启成就设置。 | 否 |

## 到哪里求助

- 在主页上问 Professor Mari。
- 打开 **FAQ** 书签，查看速查答案。
- 打开 **Documentation** 书签，阅读应用内指南。
- 点击 **Discord** 进入社区，或者点击 **Support** 支持这个项目。

如果哪里坏了，见 [Marinara Engine 故障排查](../TROUBLESHOOTING.md)。

## 相关指南

- [Marinara Engine 安装](../INSTALLATION.md)
- [连接 AI 服务商](../connections/connecting-to-a-provider.md)
- [创建和编辑角色](../characters/creating-and-editing-characters.md)
- [首次使用的引导教程](tutorial.md)
- [Professor Mari，你的应用内助手](professor-mari.md)
