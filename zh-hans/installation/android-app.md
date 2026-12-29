# Android 应用安装指南

Marinara Engine 的 Android 应用可以独立在你的手机或平板上运行 Marinara，不需要电脑，也不需要 Termux。它还可以打开在其他设备（例如你的电脑）上运行的 Marinara。

<a id="before-you-start"></a>

## 准备工作

- 你需要 Android 8 或更新版本。
- 要在手机上直接运行 Marinara，还需要 124 或更新版本的 **Android System WebView**，它是 Android 中负责在应用里显示网页的组件。它通过 Google Play 更新。在有些手机上，这项工作由 Chrome 完成；应用会告诉你该更新哪一个。

如果版本较旧，应用仍然可以打开另一台设备上的 Marinara。

<a id="install-the-app"></a>

## 安装应用

1. 在手机上点击[下载 Android 应用](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk)。下载的文件是 `marinara-engine-android-app.apk`。APK 就是 Android 的应用安装文件。
2. 打开下载的文件，让 Android 安装这个应用。
3. 打开 **Marinara Engine**。
4. 在 **Are you 18 or older?**(你已满 18 岁吗？) 下面点击 **Yes**(是)。点击 **No**(否) 会关闭应用。
5. 阅读使用条款的要点，然后点击 **Accept**(接受)。

应用只问一次年龄。如果条款以后有改动，它可能会再显示一次。

> **注意：** 名称里没有 `-app` 的 `marinara-engine-android.apk` 是 Termux APK。那是以前在 Android 上运行 Marinara 的方式，也是另一个独立的应用。见 [Termux 指南](android-termux.md)。

## 在手机上启动 Marinara

1. 点击 **Start Marinara Engine**(启动 Marinara Engine)。
2. 等主页打开。
3. 添加一个 AI 服务的账号。见[连接 AI 服务商](../connections/connecting-to-a-provider.md)。

以后再打开应用时，它会自动启动 Marinara。

你的聊天和角色都保存在手机上。只有这个应用能打开这里的 Marinara，浏览器或其他设备都不能。

如果没有成功：

- **没有 Start Marinara Engine 按钮。** Android System WebView 或 Chrome 版本太旧。在 Google Play 里更新屏幕上提到的那个应用，然后重新打开 Marinara Engine。
- **This is taking longer than usual.** 启动比平时慢。继续等待，或者点击 **Try again**(重试)。

其他消息见 [Android 应用相关问题](../TROUBLESHOOTING.md#android-app-problems)。

<a id="connect-to-marinara-on-another-device"></a>

## 连接到其他设备上的 Marinara

开始之前，先确认另一台设备允许你的手机连接，并且已经设置了登录。见[远程访问](../REMOTE_ACCESS.md#option-1-login-recommended)。除非使用 [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale)，否则两台设备必须在同一个网络上。

1. 在启动界面点击 **Click here to connect to it**(点击这里连接到它)。随后会打开标题为 **Connect to your Engine**(连接到你的 Engine) 的输入框。
2. 输入另一台设备的地址，例如 `192.168.1.50:7860`。
   也可以点击 **Scan**(扫描)，把手机对准另一台设备上 **Settings → Advanced → Access**(设置 → 高级 → 访问) 里的二维码。应用随后会自动连接。
3. 点击 **Connect**(连接)。
4. Marinara 要求登录时，登录即可。

Marinara 前面的[登录代理](../REMOTE_ACCESS.md#login-proxies-forward-auth)可以在应用里显示自己的登录页面，但 Google 的登录页面无法在应用里打开。

点击 **Scan** 时，应用会请求使用相机。在 Android 17 及更新版本上，Android 第一次还会询问 **Nearby devices**(附近的设备) 权限。请允许它，否则应用无法访问你的网络。

<a id="switch-between-your-phone-and-another-device"></a>

### 在手机和其他设备之间切换

应用会打开你上次使用的 Marinara。要切换，打开 **Settings → Advanced → Engine in this app**(设置 → 高级 → 此应用中的 Engine)。如果 Marinara 在手机上运行，点击 **Connect to another device**(连接到其他设备)；如果它在其他设备上运行，点击 **Switch Engine**(切换 Engine)。也可以长按应用图标，然后点击 **Change server**(更换服务器)。

## 在手机上有哪些不同

Marinara 直接在手机上运行时，有些功能不可用。

| 手机上不可用 | 可以怎么做 |
| --- | --- |
| 内置模型、本地语音转文字和内置语音 | 使用在线服务的账号。 |
| Claude、ChatGPT 和 Grok 订阅 | 使用 API 密钥。这些订阅需要电脑上的程序。 |
| 没有手机版的智能体，例如 Calls、Noodle 和 Slurp | 在 **Agent organizer**(智能体管理器) 里查看。它们会标有 **No phone version yet**(暂无手机版)。 |
| 在 Marinara 里下载角色卡和世界书 | 在浏览器里下载文件，然后[导入它](../characters/import-export.md#importing-a-character)。 |
| 制作立绘、去除背景和编辑图片 | 在电脑上做。 |
| 导入整个 SillyTavern 文件夹 | 逐个导入角色、聊天、预设和世界书。 |
| Professor Mari 对程序文件的操作 | 没有替代办法。她仍然可以创建和编辑角色、用户角色、世界书和预设。 |
| 别人写的扩展 | 使用电脑上的 Marinara。Professor Mari 在手机上为你写的扩展可以运行。 |
| 多人模式、GIF 搜索、独立窗口和保存服务器设置的 `.env` 文件 | 使用电脑上的 Marinara。 |

运行脚本的自定义工具可以在手机上使用，但一开始是关闭的。在 **Settings → Advanced → Custom script tools**(设置 → 高级 → 自定义脚本工具) 中开启 **Run custom script tools**(运行自定义脚本工具)。

应用显示的是另一台设备上的 Marinara 时，实际工作由那台设备完成。这时只有独立窗口不可用。

Marinara 直接在手机上运行时，你可以在 **Settings → Advanced → Background requests**(设置 → 高级 → 后台请求) 中关闭两项后台下载。**Marinara notices**(Marinara 通知) 每小时下载一次[维护者发出的警告](../CONFIGURATION.md#marinara-notices)，例如有关安全问题的警告。**Background model list refresh**(后台刷新模型列表) 每天下载一次[你的在线服务的模型列表](../CONFIGURATION.md#background-model-list-refresh)。打开或关闭第二项后，请关闭应用并重新打开。

Marinara 直接在手机上运行时，在你的聊天发往某个 AI 服务之前，会就这个服务询问一次。例如，问题会是 **Send your chats to …?**(把你的聊天发送给…?)，其中带有服务的名称。同意就点击 **Allow**(允许)。如果点击 **Not now**(暂不)，就不会向那里发送任何内容。要更改你的回答，请打开 **Connections**(连接)，点击账号上的 **⋯**，选择 **Edit account**(编辑账号)，然后查看 **What this phone sends**(这部手机发送的内容)。对于你手机上或家庭网络里的模型，不会询问。第一次用 Google Translate 或 DeepL 翻译消息时，也会出现同样的问题。这个回答可以在 **Chat settings**(聊天设置) 的 **Translation**(翻译) 中更改。你自己设置的其他服务，例如 [Discord 镜像](../integrations/discord-mirror.md)或自定义工具的 webhook，不会有这个询问。

### 更换应用图标

打开 **Settings → Appearance → App style**，在 **App icon**(应用图标) 下选一个。离开应用几秒之后，主屏幕就会显示它。更换图标会关闭应用，所以下次打开时应用会重新启动。见 [App icon](../appearance/appearance-settings.md#app-icon)。

<a id="leave-the-app-during-a-reply"></a>

### 在生成回复时离开应用

Marinara 写回复时，你可以使用其他应用，也可以锁定手机。回复会在后台完成。在此期间，Android 可能会显示 **Finishing your reply**(正在完成你的回复) 通知。

要在回复写好时收到通知：

1. 打开 **Settings → General → Notifications**。
2. 在 **System notifications**(系统通知) 下，开启 **Generation completions**(生成完成)。Android 会询问是否允许应用向你发送通知。
3. 点击 **Allow**(允许)。

通知会显示是谁写的，以及“Open Marinara to read it.”（打开 Marinara 查看）这句话。点击通知即可打开应用。如果当时没有允许通知，之后仍可在 Android 的设置里为 Marinara Engine 开启通知。

如果应用显示的是另一台设备上的 Marinara，只有在你离开应用后几秒内写好的回复才会发出这条通知。更长的回复请使用[推送通知](../settings/settings-overview.md#get-notifications-on-your-phone-while-marinara-is-closed)。

不要在最近任务列表里划掉这个应用，也不要在 Android 正在运行的应用列表里点击 **Stop**(停止)。否则，没写完的回复会丢失。如果在 Android 的设置里把这个应用的电池用量设为 **Restricted**(受限)，回复也可能会中断。

<a id="update-the-app"></a>

## 更新应用

应用不会自己检查有没有新版本。要查看你现在的版本，打开 **Settings → Advanced → App version**(设置 → 高级 → 应用版本)。

如果应用是从 Google Play 安装的，Google Play 会更新它。如果你安装的是 GitHub 上的文件：

1. 再次点击[下载 Android 应用](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk)。这个链接下载的始终是最新版本。
2. 打开下载的文件，让 Android 把它覆盖安装到现有的应用上。

你的聊天和设置都会保留。

> **警告：** 不要为了更新而卸载应用。Android 会把你的聊天和角色连同应用一起删除。

如果应用显示的是另一台设备上的 Marinara，也要更新那台设备上的 Marinara。见[升级 Marinara Engine](../UPGRADING.md)。

<a id="switch-to-a-pre-release-channel"></a>

## 切换到预发布通道

发布通道就是应用运行的 Marinara 版本。**Latest Stable** 随应用附带。其他通道，比如 **Staging/UAT**，是仍在测试中的版本：它们最先获得新功能，也可能有 bug。

发布通道只在 GitHub 版应用中提供。从 Google Play 安装的应用通过 Google Play 获取版本，没有 **Release Channel**。

1. 打开 **Settings → Advanced → App Version**(设置 → 高级 → 服务器与更新)，找到 **Release Channel**(发布通道)。
2. 选择一个通道。下面那一行会说明这是什么通道。
3. 点按 **Switch channel**(切换通道)。应用会下载该通道并显示进度。
4. 点按 **Restart now**(立即重启)。Marinara 会在新通道上重新启动。

下载需要网络连接和一些可用存储空间。应用在使用每次下载的内容之前都会先检查。如果某个通道在启动时停止了两次，应用会回到 **Latest Stable**，并在 **Release Channel** 下说明原因。如果你的数据已经是 **Latest Stable** 无法打开的格式，应用会留在该通道上。

当某个通道以比你现有数据更新的存储格式保存数据时，应用会先把你的数据备份到它的私有存储中。应用里的 **Latest Stable** 可能无法打开更新格式的数据。如果想要一份在任何地方都能恢复的副本，请在切换前[下载备份](#keep-a-copy-of-your-data)。

<a id="update-a-pre-release-channel"></a>

### 更新预发布通道

当通道有更新的版本时，Marinara 会在启动时询问。点按 **Download update**(下载更新)，准备好后再点按 **Restart now**。选择 **Later**(稍后)，Marinara 下次会再问。

某些通道版本需要更新版本的应用本身。这时 **Release Channel** 会提示你先更新应用：请参阅[更新应用](#update-the-app)。

<a id="go-back-to-latest-stable"></a>

### 回到 Latest Stable

在 **Release Channel** 下选择 **Latest Stable**，点按 **Switch channel**，再点按 **Restart now**。如果你的数据所用的存储格式比应用自带的 **Latest Stable** 能打开的更新，应用会拒绝切换回去。请留在该通道上，直到应用更新带来能打开它的 **Latest Stable**，或者恢复切换前的备份。

<a id="keep-a-copy-of-your-data"></a>

## 给数据留一份副本

你的数据在应用的私有存储空间里，其他应用都读不到。卸载应用或使用 **Clear storage**(清除存储空间) 时，Android 会删除这些数据。自动备份也在同一个存储空间里，所以会一起被删除。

1. 打开 **Settings → Data → Backup & restore**(设置 → 数据 → 备份与恢复)。
2. 点击 **Download backup**(下载备份)。应用会把一个 ZIP 文件保存到“下载”文件夹。
3. 把这个文件复制到另一台设备上。

> **警告：** 备份里有你保存的 API 密钥，以及能解锁这些密钥的文件。千万不要分享它。

### 换新手机

从 Android 12 开始，Android 自带的手机到手机传输会带上你的数据，上限是 2 GB。超过这个大小，它什么都不会传输，也不会告诉你。Google 的云备份从不包含你的数据。请先做一份备份，并留着旧手机，直到你在新手机上看到自己的聊天。

另一台设备上 Marinara 的地址和登录信息不会一起转移。在新手机上重新连接即可。

<a id="move-your-data-over-from-termux"></a>

## 从 Termux 迁移数据

Termux 里的数据以备份文件的形式导入应用。两个应用可以同时装在手机上，所以即使需要重来，也不会丢失任何东西。

开始之前，先[安装应用](#install-the-app)。再腾出一些空间：除了备份文件本身，导入还需要大约两倍于备份文件大小的空间。

1. 在 Termux 里启动 Marinara，并在同一部手机的 Chrome 里打开 `http://127.0.0.1:7860`。如果你改过 `PORT` 或 `HOST`，或者设置了证书（`SSL_CERT`），就改为打开 Termux 在 `Local browser URL` 后面显示的地址。如果没有这一行，就打开 `Starting Marinara Engine on` 后面的那个地址。
   如果你用的是 Termux APK，在它的启动界面点击 **Open in browser**(在浏览器中打开)，然后点击 **Retry connection**(重试连接)。不要使用这个 APK 自己的窗口，因为它无法保存备份。
2. 等 Marinara 完成正在进行的回复和图片。然后打开 **Settings → Data → Backup & restore**，点击 **Download backup**。Chrome 会在“下载”文件夹里保存一个文件，文件名是 `marinara-backup-` 加上日期。
3. 打开 Android 应用，点击 **Start Marinara Engine**。进入 **Settings → Data → Backup & restore**，点击 **Import profile (JSON/ZIP)**(导入资料（JSON/ZIP）)，然后选择这个文件。应用会列出它找到的内容。点击 **Import**(导入)，等待 **Profile import complete with warnings**(资料导入完成，但有警告) 出现。警告会列出哪些内容导入后处于关闭状态。
4. 重新填写 API 密钥，开启你想用的内容，并重新安装智能体。
5. 移除 Termux 之前，先确认所有内容都已导入，因为它的数据会随它一起删除。看看你的聊天和图片。然后在文件管理应用里打开备份文件，阅读里面的 `RESTORE.txt`。如果有 Marinara 读不了的文件或文件夹，这份说明的末尾会有一条警告列出它，而那部分内容没有导入。确认没有缺少任何内容后，把备份文件从“下载”文件夹里删除，或者移到安全的地方。它包含你的所有聊天和已保存的 API 密钥。

如果没有成功：

- **应用提示 ZIP 里缺少某个素材文件。** 点击 **Cancel**(取消)，重新做一份备份。如果应用再次提到同一个文件，说明 Termux 里的 Marinara 读不了这个文件。照样导入即可，其余内容都会导入。
- **`Import failed: ENOSPC: no space left on device`。** 手机存储空间满了。应用里的数据和之前一样。腾出一些空间，然后重新导入。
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
- 扩展。Marinara 在手机上运行时，你无法开启它们，即使是 Professor Mari 为你写的也不行。Marinara 会把每个导入的扩展都当作别人写的扩展。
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
4. 点按 **Check before sending**(发送前检查)。应用会显示报告包含的全部内容。想修改或删掉什么，就点按 **Go back**(返回)。
5. 点按 **Send**(发送)。

如果没有成功，应用会说明原因，并保留你写的内容。点按 **Try again**(再试一次)。

报告会发给 Discord 上的 Marinara 团队，90 天后删除。报告里没有联系方式，所以没有人能回复你。如果希望得到回复，请写信到 marinara_spaghetti@proton.me。

和打开任何网站一样，这个请求也会显示你的网络地址。如果应用显示的是另一台设备上的 Marinara，还会显示那个 Marinara 的地址。

## 相关指南

- [Marinara Engine 安装](../INSTALLATION.md)
- [升级 Marinara Engine](../UPGRADING.md)
- [备份与恢复 Marinara](../data/backup-and-restore.md)
- [远程访问：登录与 IP 允许列表](../REMOTE_ACCESS.md)
