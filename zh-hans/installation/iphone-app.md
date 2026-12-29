# iPhone 和 iPad 应用安装指南

Marinara Engine 的 iPhone 和 iPad 应用可以独立在设备上运行 Marinara，不需要电脑。它还可以打开在其他设备（例如你的电脑）上运行的 Marinara。

这个应用正在测试中，Apple 批准后就会在 App Store 上架。在那之前可以怎样使用 Marinara，见 [Marinara Engine 安装](../INSTALLATION.md)。

本指南里说的 iPhone 也包括 iPad。应用本身在这两种设备上都写作“phone”（手机）。

## 准备工作

- 要安装应用，需要 iOS 16 或 iPadOS 16 及更新版本。
- 要在 iPhone 本机上运行 Marinara，需要 iOS 17.4 或 iPadOS 17.4 及更新版本。

如果版本较旧，应用仍然可以打开另一台设备上的 Marinara。

## 第一次打开应用

1. 打开 **Marinara Engine**。
2. 在 **Are you 18 or older?**(你已满 18 岁吗？) 下面点击 **Yes**(是)。如果点击 **No**(否)，应用就不会继续。下次打开时，它会再问一次。
3. 阅读使用条款的要点，然后点击 **Accept**(接受)。

应用只问一次年龄。如果条款以后有改动，它可能会再显示一次。

在某些地区，会改由 iOS 询问你是否把年龄范围分享给应用。应用只会记住你是成年人，不会记住具体范围。如果你不分享，应用会自己来问。

## 在 iPhone 上启动 Marinara

1. 点击 **Start Marinara Engine**(启动 Marinara Engine)。
2. 等主页打开。
3. 添加一个 AI 服务的账号。见[连接 AI 服务商](../connections/connecting-to-a-provider.md)。

以后再打开应用时，它会自动启动 Marinara。

你的聊天和角色都保存在 iPhone 上。只有这个应用能打开这里的 Marinara，Safari、其他应用或其他设备都不能。

如果没有成功：

- **没有 Start Marinara Engine 按钮。** 你的 iOS 版本太旧。在 iPhone 设置的 **General → Software Update**(通用 → 软件更新) 里更新它，然后重新打开 Marinara Engine。
- **This is taking longer than usual.** 启动比平时慢。继续等待，或者点击 **Try again**(重试)。

其他消息见 [iPhone 和 iPad 应用相关问题](../TROUBLESHOOTING.md#iphone-and-ipad-app-problems)。

<a id="connect-to-marinara-on-another-device"></a>

## 连接到其他设备上的 Marinara

开始之前，先确认另一台设备允许你的 iPhone 连接，并且已经设置了登录。见[远程访问](../REMOTE_ACCESS.md#option-1-login-recommended)。除非使用 [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale)，否则两台设备必须在同一个网络上。

1. 在启动界面点击 **Click here to connect to it**(点击这里连接到它)。随后会打开标题为 **Connect to your Engine**(连接到你的 Engine) 的输入框。
2. 输入另一台设备的地址，例如 `192.168.1.50:7860`。
   也可以点击 **Scan**(扫描)，把 iPhone 对准另一台设备上 **Settings → Advanced → Access**(设置 → 高级 → 访问) 里的二维码。应用随后会自动连接。
3. 点击 **Connect**(连接)。
4. 第一次连接时，iOS 会询问是否允许应用访问你本地网络上的设备。请允许。
5. 应用要求登录时，登录即可。

以 `http://` 开头的地址必须是 IP 地址、不带点的名称，或者以 `.local` 结尾的名称。其他地址都需要 `https://`。

Marinara 前面的[登录代理](../REMOTE_ACCESS.md#login-proxies-forward-auth)可以在应用里显示自己的登录页面，但 Google 的登录页面无法在应用里打开。

如果没有成功：

- **This phone does not let the app reach your network.** 这表示应用没有访问你网络的权限。在 iPhone 的设置里打开 **Privacy & Security → Local Network**(隐私与安全性 → 本地网络)，开启 Marinara Engine。然后在应用里点击 **Try again**(重试)。在 iPhone 本机上运行的 Marinara 要使用家庭网络里的模型，也需要这个权限。
- **This phone keeps the app off the camera.** 这表示应用没有使用相机的权限。点击 **Open the app's settings**(打开应用设置) 并开启相机，或者直接输入地址。只有在你点击 **Scan** 时，应用才会请求使用相机。

<a id="switch-between-your-iphone-and-another-device"></a>

### 在 iPhone 和其他设备之间切换

应用会打开你上次使用的 Marinara。要切换，打开 **Settings → Advanced → Engine in this app**(设置 → 高级 → 此应用中的 Engine)。如果 Marinara 在 iPhone 上运行，点击 **Connect to another device**(连接到其他设备)；如果它在其他设备上运行，点击 **Switch Engine**(切换 Engine)。也可以长按应用图标，然后点击 **Change server**(更换服务器)。

使用其他设备时，iPhone 上的聊天仍然留在 iPhone 上。两边的聊天互不共享。

## 在 iPhone 上有哪些不同

Marinara 直接在 iPhone 上运行时，有些功能不可用。

| iPhone 上不可用 | 可以怎么做 |
| --- | --- |
| 内置模型、本地语音转文字和内置语音 | 使用在线服务的账号。 |
| Claude、ChatGPT 和 Grok 订阅 | 使用 API 密钥。这些订阅需要电脑上的程序。 |
| 没有手机版的智能体，例如 Calls、Noodle 和 Slurp | 在 **Agent organizer**(智能体管理器) 里查看。它们会标有 **No phone version yet**(暂无手机版)。 |
| 在 Marinara 里下载角色卡和世界书 | 在 Safari 里下载文件，然后[导入它](../characters/import-export.md#importing-a-character)。 |
| 制作立绘、去除背景和编辑图片 | 在电脑上做。 |
| 导入整个 SillyTavern 文件夹 | 逐个导入角色、聊天、预设和世界书。 |
| Professor Mari 对程序文件的操作 | 没有替代办法。她仍然可以创建和编辑角色、用户角色、世界书和预设。 |
| 别人写的扩展 | 使用电脑上的 Marinara。Professor Mari 在 iPhone 上为你写的扩展可以运行。 |
| 多人模式、GIF 搜索、独立窗口和保存服务器设置的 `.env` 文件 | 使用电脑上的 Marinara。 |

运行脚本的自定义工具可以在 iPhone 上使用，但一开始是关闭的。在 **Settings → Advanced → Custom script tools**(设置 → 高级 → 自定义脚本工具) 中开启 **Run custom script tools**(运行自定义脚本工具)。

应用显示的是另一台设备上的 Marinara 时，实际工作由那台设备完成。这时只有独立窗口不可用。

Marinara 直接在 iPhone 上运行时，你可以在 **Settings → Advanced → Background requests**(设置 → 高级 → 后台请求) 中关闭两项后台下载。**Marinara notices**(Marinara 通知) 每小时下载一次[维护者发出的警告](../CONFIGURATION.md#marinara-notices)，例如有关安全问题的警告。**Background model list refresh**(后台刷新模型列表) 每天下载一次[你的在线服务的模型列表](../CONFIGURATION.md#background-model-list-refresh)。打开或关闭第二项后，请关闭应用并重新打开。

Marinara 直接在 iPhone 上运行时，在你的聊天发往某个 AI 服务之前，会就这个服务询问一次。例如，问题会是 **Send your chats to …?**(把你的聊天发送给…?)，其中带有服务的名称。同意就点击 **Allow**(允许)。如果点击 **Not now**(暂不)，就不会向那里发送任何内容。要更改你的回答，请打开 **Connections**(连接)，点击账号上的 **⋯**，选择 **Edit account**(编辑账号)，然后查看 **What this phone sends**(这部手机发送的内容)。对于家庭网络里的模型，不会询问。第一次用 Google Translate 或 DeepL 翻译消息时，也会出现同样的问题。这个回答可以在 **Chat settings**(聊天设置) 的 **Translation**(翻译) 中更改。你自己设置的其他服务，例如 [Discord 镜像](../integrations/discord-mirror.md)或自定义工具的 webhook，不会有这个询问。

### 播放 YouTube 音乐

Marinara 直接在 iPhone 上运行时，只有在你看得到播放器时 YouTube 才会播放。播放器会随第一首歌在顶部栏下方打开。播放器被遮住、你离开应用，或点击 **Pause and hide video**(暂停并隐藏视频) 时，播放会暂停；再次看到播放器时会继续播放。播放器没有音量控件，请使用 iPhone 的音量键。

YouTube 的 Cookie 不会保存在 iPhone 上。停止音乐、选择其他音乐来源或关闭应用时，它们就会消失。使用 YouTube 需要一个免费的 API 密钥。见[设置 YouTube](../media/music.md#set-up-youtube)。

### 更换应用图标

此设置需要 iOS 16.4 或 iPadOS 16.4 或更高版本。打开 **Settings → Appearance → App style**，在 **App icon**(应用图标) 下选一个。主屏幕会立即显示它，iOS 会弹出一条消息告诉你图标已更换。见 [App icon](../appearance/appearance-settings.md#app-icon)。

<a id="leave-the-app-during-a-reply"></a>

### 在生成回复时离开应用

Marinara 写回复时，你可以使用其他应用，也可以锁定 iPhone。它还能继续多久取决于 iOS：

- **iOS 26 及更新版本：** 只要 iOS 允许，Marinara 就会继续。在此期间，iOS 会显示标题为“Finishing what you started”（正在完成你开始的内容）的实时活动，你也可以在那里停止它。如果 iPhone 设置里的 **Background App Refresh**(后台 App 刷新) 是关闭的，则只有大约半分钟。
- **更早的版本：** 大约半分钟。

如果 iOS 或你自己停止了它，回复也会停止。已经保存的部分会保留。你回来后，剩下的部分可能还会送达；如果没有，Marinara 会提示回复中断，并提供 **Retry**(重试)。

要在回复写好时收到通知：

1. 打开 **Settings → General → Notifications**。
2. 在 **System notifications**(系统通知) 下，在 **This app**(此应用) 一列开启 **Generation completions**(生成完成)。iOS 会询问是否允许应用向你发送通知。
3. 点击 **Allow**(允许)。

通知会显示是谁写的，以及“Open Marinara to read it.”（打开 Marinara 查看）这句话。点击通知即可打开应用。如果当时没有允许通知，之后仍可在 iPhone 设置的 **Notifications**(通知) 里为 Marinara Engine 开启通知。

如果应用显示的是另一台设备上的 Marinara，无论 iPhone 在做什么，那台设备都会写完回复。只有在你离开应用后几秒内写好的回复才会发出这条通知。更长的回复请使用[推送通知](../settings/settings-overview.md#get-notifications-on-your-phone-while-marinara-is-closed)。

<a id="update-the-app"></a>

## 更新应用

应用不会自己检查有没有新版本。在 App Store 上架后，更新会来自 App Store。要查看你现在的版本，打开 **Settings → Advanced → App version**(设置 → 高级 → 应用版本)。

> **警告：** 不要为了更新而删除应用。iOS 会把你的聊天和角色连同应用一起删除。

如果应用显示的是另一台设备上的 Marinara，也要更新那台设备上的 Marinara。见[升级 Marinara Engine](../UPGRADING.md)。

<a id="try-a-pre-release-version"></a>

## 试用预发布版本

发布通道就是应用运行的 Marinara 版本。App Store 中的应用在 Apple 批准后会跟随 **Latest Stable**。在 iPhone 上，其他通道以 TestFlight 构建的形式提供，因为 App Store 应用不能下载自己的新版本。TestFlight 是 Apple 用来在应用上架 App Store 之前进行测试的应用。

| 通道 | 说明 | 加入 |
| --- | --- | --- |
| **Staging/UAT** | 正在测试的下一个版本 | [TestFlight 上的 Staging/UAT](https://testflight.apple.com/join/j5NWcw7e) |
| **ui/kolacheee** | 布局和设计不同的版本。它每天获取 **Staging/UAT** 的更改，另外还有自己的更改。 | [TestFlight 上的 ui/kolacheee](https://testflight.apple.com/join/dQFpkG5g) |

1. 从 App Store 安装 **TestFlight**。
2. 在 iPhone 上打开你想要的通道的链接，然后点按 **Accept**(接受)。
3. 在 TestFlight 中点按 **Install**(安装)。TestFlight 构建会替换你现有的应用，你的数据会保留。

只加入一个通道。如果加入两个，TestFlight 会安装较新的那个构建。要查看你在使用哪个通道，请打开 **Settings → Advanced → App Version**(设置 → 高级 → 服务器与更新)，找到 **Release Channel**(发布通道)。要回到 **Latest Stable**，请在 Marinara Engine 上架 App Store 后从那里安装。

> **警告：** 通道可能会以 App Store 版本无法打开的更新存储格式保存你的数据。加入之前，请[给数据留一份副本](#keep-a-copy-of-your-data)。

<a id="keep-a-copy-of-your-data"></a>

## 给数据留一份副本

你的数据在应用自己的存储空间里。“文件”应用不会显示这些数据；删除应用时，iOS 也会删除它们。自动备份也在同一个存储空间里，所以会一起被删除。

iPhone 自带的备份，无论是在 iCloud 里还是在电脑上，都包含你的数据。要保留一份可以自己打开和移动的副本：

1. 打开 **Settings → Data → Backup & restore**(设置 → 数据 → 备份与恢复)。
2. 点击 **Download backup**(下载备份)。ZIP 文件准备好后，iOS 会询问保存到哪里。
3. 在“文件”里选择一个文件夹，例如 iCloud Drive 里的文件夹，然后保存文件。如果取消，就不会保存任何内容。

> **警告：** 备份里有你的每一个聊天和所有角色。千万不要分享它。

备份里也有你的 API 密钥，但它们是加密的，而且备份里没有能解锁它们的密钥。导入之后，请重新填写你的 API 密钥。

### 换新 iPhone

iPhone 到 iPhone 的传输和整个 iPhone 的备份也会带上你的数据。请先用 **Download backup** 做一份备份，并留着旧 iPhone，直到你在新 iPhone 上看到自己的聊天。在新 iPhone 上，有两样东西可能需要你处理：

- **API 密钥。** iPhone 到 iPhone 的传输和电脑上的加密备份会带上它们。iCloud 备份只会在制作它的那部 iPhone 上恢复它们。在另一部 iPhone 上，Marinara 会显示 **Some API keys are needed again**(有些 API 密钥需要重新填写)，并列出账号名称。
- **智能体。** **Agent organizer**(智能体管理器) 会显示“Not downloaded on this device. Get it again to use it.”（未下载到此设备）。请重新下载它们。它们的数据还在。

<a id="move-your-data-over-from-another-marinara"></a>

## 从其他 Marinara 迁移数据

数据以备份文件的形式导入应用。原来的 Marinara 会保留它的数据，所以即使需要重来，也不会丢失任何东西。

如果你想继续使用电脑或家用服务器上的 Marinara，就不需要迁移任何东西。[把应用连接到它](#connect-to-marinara-on-another-device)，两边就能看到同样的聊天。如果你到目前为止一直在 Safari 里或通过主屏幕图标使用 Marinara，也是一样：你的聊天在运行 Marinara 的那台设备上。

开始之前，先在 iPhone 上腾出一些空间。导入需要的空间比备份文件本身更大。

1. 在运行 Marinara 的设备上，等它完成正在进行的回复和图片。然后打开 **Settings → Data → Backup & restore**，点击 **Download backup**。你会得到一个文件，文件名是 `marinara-backup-` 加上日期。在其他任何设备上，Marinara 会先要求输入管理员密钥。见[备份与恢复 Marinara](../data/backup-and-restore.md)。
2. 把文件放到 iPhone 的“文件”应用能看到的地方，例如 iCloud Drive。
3. 打开应用，点击 **Start Marinara Engine**。进入 **Settings → Data → Backup & restore**，点击 **Import profile (JSON/ZIP)**(导入资料（JSON/ZIP）)，然后选择这个文件。应用会列出它找到的内容。点击 **Import**(导入)，等待 **Profile import complete with warnings**(资料导入完成，但有警告) 出现。警告会列出哪些内容导入后处于关闭状态。
4. 重新填写 API 密钥，开启你想用的内容，并重新安装智能体。
5. 删除原来的 Marinara 之前，先确认所有内容都已导入。看看你的聊天和图片。然后在电脑上打开备份文件，阅读里面的 `RESTORE.txt`。如果有 Marinara 读不了的文件或文件夹，这份说明的末尾会有一条警告列出它，而那部分内容没有导入。确认没有缺少任何内容后，把备份文件删除，或者移到安全的地方。它可能包含你保存的 API 密钥，以及能解锁这些密钥的文件。

如果没有成功：

- **应用提示 ZIP 里缺少某个素材文件。** 点击 **Cancel**(取消)，重新做一份备份。如果应用再次提到同一个文件，说明原来的 Marinara 读不了这个文件。照样导入即可，其余内容都会导入。
- **`Import failed: ENOSPC: no space left on device`。** iPhone 存储空间满了。腾出一些空间，然后重新导入。
- **JSON 文件太大。** 你选的是 **Export profile**(导出档案) 生成的文件。请改用 **Download backup**。

### 会导入的内容

- 角色、用户角色和分组。
- 每个聊天及其消息、备选回复和分支，还有摘要和记忆。
- 世界书、预设、设置方案、正则脚本、智能体和游戏。
- 图库、背景、立绘、头像、字体、表情、贴纸、声音和知识源。
- 你的设置，但少数只属于某一个安装的设置除外，例如推送通知和你的语音服务器地址。见[完整列表](../data/backup-and-restore.md#enter-your-keys-again)。

### 导入后处于关闭状态的内容

文件可能来自别人，所以每次导入都会关闭下面这些内容。请检查一遍，然后开启你想用的。

- **Connections**(连接) 里的账号。每个账号都要等你打开、检查并保存之后才能使用，而且都不会是默认账号。
- 运行脚本或调用 webhook 的自定义工具。运行脚本的工具还需要在 **Settings → Advanced → Custom script tools** 中开启 **Run custom script tools**。参见 [Script](../extending/custom-tools.md#script)。
- Professor Mari 的指令。
- 扩展。Marinara 在 iPhone 上运行时，你无法开启它们，即使是 Professor Mari 为你写的也不行。Marinara 会把每个导入的扩展都当作别人写的扩展。
- 你之前使用的主题。

### 不会导入的内容

- API 密钥、账号自定义请求头的值、webhook 地址和智能体的密钥。
- 分支与它来源聊天之间的关联。分支本身都在，名称也在。
- 已安装的智能体。它们的大部分数据会导入，重新安装智能体后就能再次看到这些数据。Slurp 的数据不会导入。
- 你下载的模型、较旧的备份和日志。

<a id="report-a-problem"></a>

## 报告问题

应用里有一个用来报告 bug 的表单。不需要 GitHub 或 Discord 账号。

1. 打开 **Settings**(设置)，点按最下面的 **Report a problem**(报告问题)。在主页的书签里也能找到它，就在 **FAQ** 旁边。
2. 选择问题的类型，写下发生了什么。不要填写密码、密钥或个人信息。图片无法发送，请用文字描述图片里的内容。
3. 选择 **Offensive AI reply**(令人反感的 AI 回复) 时，还可以粘贴那条回复。应用会填好 AI 服务和当前聊天的模型。
4. 在 **Phone system**(手机系统) 里，应用会填入 iOS，但不带版本号。如果你知道版本号，请补上。
5. 点按 **Check before sending**(发送前检查)。应用会显示报告包含的全部内容。想修改或删掉什么，就点按 **Go back**(返回)。
6. 点按 **Send**(发送)。

如果没有成功，应用会说明原因，并保留你写的内容。点按 **Try again**(再试一次)。

报告会发给 Discord 上的 Marinara 团队，90 天后删除。报告里没有联系方式，所以没有人能回复你。如果希望得到回复，请写信到 marinara_spaghetti@proton.me。

和打开任何网站一样，这个请求也会显示你的网络地址。如果应用显示的是另一台设备上的 Marinara，还会显示那个 Marinara 的地址。

## 相关指南

- [Marinara Engine 安装](../INSTALLATION.md)
- [升级 Marinara Engine](../UPGRADING.md)
- [备份与恢复 Marinara](../data/backup-and-restore.md)
- [远程访问：登录与 IP 允许列表](../REMOTE_ACCESS.md)
