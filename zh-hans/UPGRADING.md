# 升级 Marinara Engine

把 Marinara Engine 更新到新版本，在应用内检查更新，出了问题时退回旧版本。升级时，聊天和设置都会保留。

## 我该用哪种更新方式？

| 安装方式 | 更新方法 |
| --- | --- |
| 桌面应用 | 应用询问时，点击 **Install and restart**(安装并重启)。见[桌面应用](#desktop-app)。 |
| Android 应用 | 从你获取应用的地方更新它。见 [Android 应用](#android-app)。 |
| Docker 或 Podman | 拉取新镜像并重启。见 [Docker 或 Podman](#docker-or-podman)。 |
| Windows 安装程序或 `start.bat` | 关闭 Marinara 再重新打开。见 [Windows](#windows)。 |
| macOS 或 Linux 上的 `start.sh` | 再运行一次 `./start.sh`。见 [macOS 和 Linux](#macos-and-linux)。 |
| Android 上的 Termux | 运行启动脚本，或者使用 Termux APK。见 [Android (Termux)](#android-termux)。 |
| iPhone 或 iPad 应用 | 在 App Store 上架后，更新会来自 App Store。见 [iPhone 和 iPad](#iphone-and-ipad)。 |
| 在 Safari 里使用的 iPhone 或 iPad | 更新运行 Marinara 的设备。见 [iPhone 和 iPad](#iphone-and-ipad)。 |

表中的 Windows、`start.sh` 和 Termux 是以前运行 Marinara 的方式，3.0 是它们的最后一个版本。要改用应用，见[把现有安装迁移到应用](#move-an-existing-install-into-an-app)。

<a id="back-up-first"></a>

## 先做备份

跨版本大幅升级之前先做一次备份；只要之后可能退回旧版本，就一定要先备份。

1. 打开 **Settings**(设置)。
2. 切换到 **Data**(数据) 选项卡。
3. 找到 **Backup & restore**(备份与恢复) 一节。
4. 点击 **Download backup**(下载备份)。
5. 把 `.zip` 文件保存到安全的位置。

处理过程中按钮会显示 **Creating backup…**。完成后，浏览器会保存一个包含数据的 `.zip` 压缩包。恢复方法见[备份与恢复 Marinara](data/backup-and-restore.md)。

## 按平台升级

找到与安装方式对应的小节。下文说的“git 副本”指用 Git 工具安装的副本，Windows 安装程序装出来的副本和任何 `git clone` 都属于这一类。

<a id="desktop-app"></a>

### 桌面应用

应用会在启动时检查有没有新版本。

1. 应用提示有新版本时，点击 **Install and restart**。
2. 等它下载新版本、停止 Marinara，然后重新启动。

Linux 上用 `.deb` 安装的应用无法替换自己。它会提供 **Open the download page**(打开下载页面)。这种情况怎么做、怎样马上检查，以及怎样关闭自动检查，见[更新应用](installation/desktop-app.md#update-the-app)。

<a id="android-app"></a>

### Android 应用

应用不会自己检查有没有新版本。请从你获取应用的地方取得新版本：

- 如果应用是从 Google Play 安装的，Google Play 会更新它。
- 如果你安装的是 GitHub 上的文件，请在手机上[下载最新的 Android 应用](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk)。打开下载的文件，让 Android 把它覆盖安装到现有的应用上。

> **警告：** 不要先卸载应用。Android 会把你的聊天和角色连同应用一起删除。

### Windows

启动 Marinara 时，启动脚本会顺便更新它。

> **注意：** 3.0 是 Windows 安装程序和 `start.bat` 的最后一个版本。要使用以后的版本，见[把现有安装迁移到应用](#move-an-existing-install-into-an-app)。

1. 关闭 Marinara Engine。
2. 从桌面或开始菜单的快捷方式重新打开，或者运行 `start.bat`。

启动脚本会拉取最新代码，重新安装有变动的部分，重新构建，然后启动新版本。如果你自己改过代码，它会把这些改动暂存起来，更新完再放回去；做不到时，它会保留当前版本并打印一条说明。更新之前它会先复制一份数据；如果某次更新要安装的版本太旧，无法读取你的数据，它会跳过这次更新（见[降级到旧版本](#downgrading-to-an-older-version)）。这份副本不包含你的自动备份（数据文件夹里 `backups/` 文件夹中的 `marinara-automatic-backup` zip 压缩包）。该文件夹里的其他备份仍会照常复制。

只想跳过这一次更新，运行 `start.bat --skip-update`。想让已安装的版本在之后每次启动时都保持不变，在项目的 `.env` 里设置 `AUTO_UPDATE_ENABLED=false`。这只关闭自动更新，手动命令和 **Settings → Advanced → Server & updates → Check for updates**(设置 → 高级 → 服务器与更新 → 检查更新) 仍然可用。

如果启动脚本提示 Node.js 版本太旧，先安装 Node.js 24 LTS(Long Term Support，即推荐使用的长期支持稳定版)，再重新启动 Marinara。也可以从 GitHub Releases 页面下载最新的安装程序来运行。

<a id="macos-and-linux"></a>

### macOS 和 Linux

> **注意：** 3.0 是 `start.sh` 的最后一个版本。要使用以后的版本，见[把现有安装迁移到应用](#move-an-existing-install-into-an-app)。

1. 关闭 Marinara Engine。
2. 在 Marinara 文件夹里运行启动脚本。

```bash
./start.sh
```

启动脚本会拉取最新代码，重新安装有变动的依赖，重新构建并启动新版本。只跳过这一次用 `./start.sh --skip-update`；想关闭自动更新，在 `.env` 里设置 `AUTO_UPDATE_ENABLED=false`。如果 Node.js 版本太旧，先安装 Node.js 24 LTS，再重新运行启动脚本。

<a id="docker-or-podman"></a>

### Docker 或 Podman

容器靠拉取新镜像更新，不走启动脚本。先做一次备份，然后在存放 Compose 文件的文件夹里运行下面的命令。

```bash
docker compose pull && docker compose up -d
```

用 Podman 时改用 `podman compose`。发布镜像是 `ghcr.io/pasta-devs/marinara-engine:X.Y.Z` 和 `:latest`，另外还有对应的 `-lite` 标签。拉取镜像不会动 `marinara-data` 卷里的数据。见[容器安装](installation/containers.md)。

### Android (Termux)

Termux 是一款 Android 应用，它为 Marinara 运行一个小型 Linux 系统。它的启动脚本每运行一次就更新一次 Marinara。

> **注意：** 3.0 是 Termux 和 Termux APK 的最后一个版本。要使用以后的版本，见[把现有安装迁移到应用](#move-an-existing-install-into-an-app)。

1. 打开 Termux。
2. 运行启动脚本。

```bash
cd Marinara-Engine
./start-termux.sh
```

启动脚本会更新代码，必要时升级 Node.js，然后重新构建并启动服务器。如果某次更新出了问题，想留在当前副本上，就加上 `--skip-update`。想关闭自动更新，在项目的 `.env` 里设置 `AUTO_UPDATE_ENABLED=false`。

如果用的是 Termux APK，请[下载最新版](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android.apk)，也就是 `marinara-engine-android.apk`，并打开它，让 Android 更新应用。然后打开 Marinara Engine，点击 **Install / Start Marinara**(安装 / 启动 Marinara) 来更新并启动 Termux 副本。更新绝不会要求你提供签名凭据或任何密钥。

<a id="iphone-and-ipad"></a>

### iPhone 和 iPad

**iPhone 和 iPad 应用：** 应用在设备本机上运行 Marinara。应用正在测试中，Apple 批准后就会在 App Store 上架。之后，更新会来自 App Store。见[更新应用](installation/iphone-app.md#update-the-app)。如果应用显示的是另一台设备上的 Marinara，也请更新那台设备上的 Marinara。

> **警告：** 不要为了更新而删除应用。iOS 会把你的聊天和角色连同应用一起删除。

**Safari 或主屏幕图标：** Marinara 在另一台设备上运行。图标是 PWA，也就是保存到主屏幕、能像应用一样打开的网站。

1. 更新运行 Marinara 服务器的电脑、容器主机或 Android 设备，参照上面对应的小节。
2. 重新加载主屏幕应用或 Safari 选项卡。

如果 Safari 一直显示旧版本，就重装 PWA。见[清除并重装 PWA](installation/ios-pwa.md#clearing-and-reinstalling-the-pwa)。

<a id="manual-update-git-copy-no-launcher"></a>

### 手动更新（git 副本，不用启动脚本）

如果你的 git 副本是用 `pnpm start` 而不是启动脚本来运行的，就用这种方式。下面的命令都在 Marinara 文件夹里运行。

1. 拉取最新的稳定版代码。

```bash
git fetch origin +refs/heads/main:refs/remotes/origin/main
```

2. 切换到这个版本。

```bash
git merge --ff-only origin/main || git checkout --detach origin/main
```

3. 重新安装依赖，重新构建并启动。

```bash
pnpm install --force --frozen-lockfile
pnpm build
pnpm start
```

想用 staging(测试版)，就用下面这两条命令代替第 1 步和第 2 步：

```bash
git fetch origin +refs/heads/staging:refs/remotes/origin/staging
git checkout -B staging origin/staging
```

> **警告：** Staging 构建是预发布的测试版构建。用之前先备份数据。

<a id="move-an-existing-install-into-an-app"></a>

## 把现有安装迁移到应用

3.0 是 Windows 安装程序、`start.bat` 和 `start.sh` 启动脚本以及 Termux 的最后一个版本。以后的版本以桌面应用、Android 应用、iPhone 应用和 Docker 的形式提供。今后仍支持用 Docker 或 Podman 以无头方式（没有窗口）运行 Marinara，例如在服务器或 NAS 上。[从源码手动安装](installation/macos-linux.md#manual-setup-without-the-launcher)的方式会保留。

应用会复制你的数据。现有的安装保持原样，所以在你删除它之前，随时可以回去使用。

### 如果继续使用 3.0 版本

3.0 版本的安装可以继续使用，但不会再收到以后的版本。

- 启动脚本每次启动时都会在终端里显示一条通知，说明在哪里获取应用，并附上指向本节的链接。
- 在 Marinara 里，服务器所有者会看到 **Marinara Engine is an app now**(Marinara Engine 现在是应用了) 横幅，可以把它关掉。**Settings → Advanced → Server & updates** 会一直保留指向应用和本节的链接。
- 如果新版本里不再有你的启动脚本，它就不会更新，而是启动你现有的版本。**Check for updates** 仍然会显示新版本，但原来 **Apply update** 的位置会显示“No further updates for this way of installing”（这种安装方式不再有更新）。

### 从 Windows 安装程序或启动脚本迁移到桌面应用

1. 关闭 Marinara。
2. 安装桌面应用。见[桌面应用安装指南](installation/desktop-app.md)。
3. 启动它。它问 **Do you already use Marinara Engine on this computer?**(你已经在这台电脑上使用 Marinara Engine 了吗？) 时，点击 **Bring my data**(带入我的数据)，然后选择现有安装的文件夹。

应用会复制什么、需要检查什么，见[从旧的安装带入数据](installation/desktop-app.md#bring-your-data-from-an-earlier-install)。如果你用手机打开这台电脑上的 Marinara，还要按照[让其他设备连接](installation/desktop-app.md#let-other-devices-connect)操作。

### 从启动脚本迁移到 Docker 或 Podman

如果你以无头方式运行 Marinara，例如在服务器上，就用这种方式。如果没有适合你电脑的桌面应用（例如使用 ARM 处理器的 Linux），或者你更喜欢用容器，也用这种方式。

1. 在现有的安装里做一份备份。见[先做备份](#back-up-first)。
2. 关闭 Marinara。
3. 安装容器。见[容器安装](installation/containers.md)。
4. 在新的 Marinara 里导入备份。见[迁移到新电脑](data/backup-and-restore.md#move-to-a-new-computer)。

### 从 Termux 迁移到 Android 应用

先在 Termux 里做一份备份，再把它导入 Android 应用。见[从 Termux 迁移数据](installation/android-app.md#move-your-data-over-from-termux)。

### 换到 iPhone 和 iPad 应用

使用 Safari 或主屏幕图标时，你的聊天在运行 Marinara 的电脑或服务器上。你有两种选择：

- **让它们留在那里。** 把应用连接到那个 Marinara。你不需要迁移任何东西。见[连接到其他设备上的 Marinara](installation/iphone-app.md#connect-to-marinara-on-another-device)。
- **把它们迁移到 iPhone 或 iPad。** 之后就不再需要另一台设备了。在运行 Marinara 的设备上做一份备份，再把它导入应用。见[从其他 Marinara 迁移数据](installation/iphone-app.md#move-your-data-over-from-another-marinara)。

## 在应用内更新

Marinara 可以向 GitHub 检查有没有新版本。部分安装方式还能直接在浏览器里应用更新。桌面应用会自己更新，手机应用没有更新检查，所以这一节不适用于它们。

1. 打开 **Settings**。
2. 切换到 **Advanced** 选项卡。
3. 找到 **Server & updates**(服务器与更新) 一节。

### 选择发布通道

**Release channel**(发布通道) 决定你跟踪哪一类构建。

- **Latest stable**：打了 `vX.Y.Z` 标签的正式发布版本，一般选这个。
- **Staging/UAT**：预发布的测试版构建，可能还没做完。选中它会出现警告“Staging builds are pre-release tester builds. Back up your app data before applying them.”
- Marinara 团队把其他预发布分支加入列表后，它们也会出现在这里，每个都有自己的警告。这个列表就是仓库里的 `release-channels.json`。容器安装只显示 Latest stable 和 Staging/UAT，因为只有这两个有镜像。

桌面应用有自己的 **Release channel** 选择。参见[切换到预发布通道](installation/desktop-app.md#switch-to-a-pre-release-channel)。包括手机应用和 Git 命令在内的所有安装方式，参见[发布通道](installation/release-channels.md)。

在服务器所在电脑的浏览器里选中另一个通道时，更新按钮会变成 **Switch to** 加通道名。即使普通的应用内更新已经关闭，它照样能用，运行期间显示 **Switching…**。远程设备只有满足下面 **Apply update**(应用更新) 的条件，才能这样切换。

### Check for updates

点击 **Check for updates**(检查更新)。检查期间按钮显示 **Checking…**。按钮下方会显示你的 **Release** 版本号、**Build** 提交码，已知时还会显示 **Branch**。

- 已经是最新版时，会出现一行绿色提示，写着“You're up to date on”、发布通道和当前版本号。
- 有新版本时，会出现一张卡片，写着“vX.Y.Z available”，并带一个 **Release notes** 链接。
- git 副本落后时，卡片会显示“N commits behind”。一个提交就是代码里的一次保存改动，所以这个数字可能包含尚未发布的工作。

发布版本检查的结果缓存约 15 分钟，提交数缓存约 5 分钟，所以紧接着再点一次，看到的可能还是同样的数字。

如果检查失败，会看到“Could not check for updates. Try again later.”这通常是网络或 GitHub 出了问题。

### Apply update

**Apply update** 在浏览器里更新 git 副本。只有以下条件全部满足时，它才会出现：

- 这是一个 git 副本。容器和其他安装方式没法这样应用更新。
- 分支是 `main`、`master`、`staging` 或列表中某个发布通道的分支，或者是处于分离（detached）状态的仓库。其他任何分支上的副本都算作开发用的仓库，Marinara 会拒绝更新。
- 服务器所有者在服务器的 `.env` 文件里设置了 `UPDATES_APPLY_ENABLED=true`。
- 没有设置 `UPDATES_APPLY_DISABLED`。它会阻止所有应用更新的操作，包括通道切换；开发者用的启动脚本会设置它。

在运行服务器的那台电脑上应用更新，不需要管理员密钥。用 `http://127.0.0.1:7860` 或 `http://localhost:7860` 打开 Marinara 就行。

有两项设置会改变这一点：

- 由反向代理或隧道提供的地址算作另一台设备。`REQUIRE_AUTH_FOR_LOOPBACK_PROXY=false` 会把这些访客当作本地访客，包括本地免管理员密钥的放行。公开的代理或隧道请保持开启。
- `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true` 会让本地请求也需要密钥。

从另一台设备应用更新默认是关闭的，需要同时满足以下三点：

- 服务器的 `.env` 里设置了 `UPDATES_ALLOW_REMOTE_APPLY=true`。
- 服务器的 `.env` 里设置了 `ADMIN_SECRET`。这是用于高风险操作的第二个密码。
- 在你的设备上，把同一个密钥保存到 **Settings → Advanced → Server & updates → Admin access**(设置 → 高级 → 服务器与更新 → 管理员访问)。

点击 **Apply update**。服务器拉取代码、重新安装、重新构建并关闭期间，按钮显示 **Updating…**。接着会看到“Update applied successfully. Please relaunch the app to use the new version.”再次启动 Marinara 就完成了。

如果没有成功：**Apply update** 不出现时，Marinara 会说明原因。

- 容器安装会显示镜像标签，以及要在主机上运行的 `docker compose pull && docker compose up -d` 命令。
- 关闭了应用更新的 git 副本会显示一条可以复制的手动命令。
- 新版本里不再有其启动脚本的安装会显示“No further updates for this way of installing”。见[把现有安装迁移到应用](#move-an-existing-install-into-an-app)。
- 其他安装方式会显示一个指向 GitHub 发布页的 **Download**(下载) 链接。

<a id="refresh-the-app-in-your-browser"></a>

## 在浏览器里刷新应用

**Refresh app**(刷新应用) 也在同一个 **Server & updates** 一节。它不会更新服务器。它会移除 service worker(浏览器用来显示通知的一个小脚本) 以及旧版本 Marinara 为应用保存的内容，然后加载当前版本的页面。聊天和设置都不受影响。

服务器已经更新，应用却看起来还是旧的或一片空白时，就用它。运行期间按钮显示 **Refreshing…**。

<a id="your-data-and-optional-downloads"></a>

## 数据与可选下载

升级替换的是应用代码，不会动数据文件夹或 `marinara-data` 卷。聊天、角色、用户角色、世界书、预设、连接和设置都原样保留。想知道数据存放在哪里，读[备份与恢复 Marinara](data/backup-and-restore.md)。

- **年龄与使用条款。** 还没有询问过的安装，会在更新之后问一次你是否已满 18 岁，并显示使用条款。见[确认年龄并接受条款](home/welcome.md#confirm-your-age-and-accept-the-terms)。在你回答之前，只有应用的页面在等待。服务器照常运行，自动更新和多人模式访客的连接都不受影响。
- **可选包。** 从内置了第一方智能体、地图、通话或 Conversation(对话模式) 小游戏的版本升级时，第一次启动会下载对应的可选包。你的选择、设置和历史记录都会保留。第一次启动时请保持服务器联网。如果下载源连不上，Marinara 会在下次启动时重试，不会删除任何东西。
- **指南语言。** 如果使用了下载的文档语言（**Settings → General → Documentation language**(设置 → 常规 → 文档语言)），更新后第一次启动会刷新它。如果连不上下载源，Marinara 会保留已安装的语言包，缺失的指南显示英文，并在下次启动时再试一次。
- **Music & sound effects 账号。** 从还没有这种账号类型的版本升级时，每个开启了生成的 Audio 账号都会多出一个独立的 Music & sound effects 账号。旧版独立的 ElevenLabs Game 设置也可能创建自己的账号，所以可能会出现多个。语音账号和声音分配保持不变，已保存的 Game 账号 ID 也不变。只有迁移后对应的账号可用，且开启了音乐或音效选项时，生成才会生效。否则请选择其他合适的账号。删除迁移生成的账号后，重启不会重新创建它。从档案恢复的端点会保持不可用，直到在本地审查并保存。
- **关联聊天。** 在加入 **Out of character**(戏外) / **Part of the story**(剧情的一部分) 选项之前建立的关联仍然有效。如果之前开启了 **Time together**(共处时间) 或 **Allow character DMs**(允许角色私聊)，就算作剧情的一部分；否则算作戏外。见[关联聊天](chats/connected-chats.md)。
- **界面语言。** 界面语言包需要单独手动下载。首次从内置翻译的版本升级时，界面会恢复为英文。请在 **Settings → General → Language**(设置 → 常规 → 语言) 里重新选择你的语言。后续更新会保留已下载的语言包。使用 **Refresh language pack**(刷新语言包) 获取新翻译。缺失的翻译显示英文。

<a id="updating-from-250"></a>

## 更新后的共享服务器

供其他设备或其他人使用的服务器，更新步骤相同。从 2.5.0 或更早版本更新后，检查以下几点：

- **同一台电脑上的反向代理或隧道。** nginx、Caddy、Cloudflare Tunnel、Tailscale Serve 或 ngrok 转发给 Marinara 的访客算作远程访客。没有登录时，他们看到的是设置页面，备份和其他受保护的操作也需要管理员密钥。见[同一台电脑上的反向代理和隧道](REMOTE_ACCESS.md#reverse-proxies-and-tunnels-on-the-same-computer)。
- **Tailscale 登录放行。** 直接连到这台电脑 Tailscale 地址的连接仍然跳过登录。来自 `100.64.0.0/10` 的其他连接不再跳过，通过 Tailscale Serve 和 Funnel 的访客需要登录。见 [Tailscale 与 Docker 放行](REMOTE_ACCESS.md#tailscale-and-docker-bypass)。
- **设置了密码或允许列表的 Docker。** 设置了登录（应用登录或 Basic Auth）后，主机上的浏览器也会被要求登录。设置了 `TRUSTED_AUTH_PROXY` 时也一样，除非连接过来的正是那个代理。如果只设置了 `IP_ALLOWLIST`，主机浏览器会被拒绝，除非你把容器的网关列进去，所以请改用登录。见 [Tailscale 与 Docker 放行](REMOTE_ACCESS.md#tailscale-and-docker-bypass)。
- **迁移到另一个安装的聊天和档案。** 聊天记录、设置方案或完整档案不会再把它的 **Discord mirror**(Discord 镜像)、**DeepLX URL**(DeepLX 地址)、**DeepL API key**(DeepL API 密钥) 或 **Intiface URL**(Intiface 地址) 带到另一个安装里，需要在那边重新填写。你自己的设置方案，以及在同一个安装上恢复的完整档案，会保留这些值。
- **更新后被锁在外面？** 见[更新后被锁在外面](REMOTE_ACCESS.md#locked-out-after-updating)。

<a id="downgrading-to-an-older-version"></a>

## 降级到旧版本

旧构建无法打开以更新存储格式保存的数据。存储格式是一个编号，表示 Marinara 在磁盘上组织数据的方式。它独立于版本号，只有数据布局改变时才会变化。版本 2.5.4 使用存储格式 13，2.5.3 无法打开它。

启动器会跳过会安装不兼容版本的自动更新，应用内更新器也会拒绝应用这样的更新。要回到旧构建：

1. 停止 Marinara。
2. 恢复升级之前做的完整备份。见[备份与恢复 Marinara](data/backup-and-restore.md)。
3. 启动旧构建。

不要手动修改格式编号。数据升级到格式 12 时，Marinara 已把旧用户角色文件保留在 `storage/tables/personas.pre-v12/` 中，包括更早的 `.pre-v11` 副本。

如果你的数据早于存储格式 8，一条转换命令就能把聊天文件恢复为旧布局。见[切换到旧版本后聊天不显示消息](TROUBLESHOOTING.md#chats-show-no-messages-after-switching-to-an-older-version)。

<a id="going-back-to-250"></a>

### 回到 2.5.0

2.5.0 无法打开已升级到存储格式 8 或更新格式的数据，请使用升级之前做的备份。

对于 2.5.0 能打开的较旧数据，它也不认识新功能添加的内容：一些连接设置、重新生成聊天图像所用的细节，以及游戏检查点、规则集时钟和场景视频的部分内容。2.5.0 保存聊天或连接时，例如你发送消息、玩一个游戏回合、生成图像或修改连接时，它会把这些较新的数据从整个聊天或连接中丢弃。再次更新也找不回来。

想原样回到之前的状态，就在更新前先做一次备份。见[先做备份](#back-up-first)。

## 升级失败怎么办

升级出问题，多半是 Node.js 版本太旧、下载不完整，或者浏览器缓存过期。

- 启动脚本提示 Node.js 版本太旧时，安装 Node.js 24 LTS 后重新启动。
- 服务器更新后应用看起来不正常时，点击 **Refresh app**。
- git 副本没法干净地更新时，用[手动更新](#manual-update-git-copy-no-launcher)的命令。

具体报错信息和解决办法，见 [Marinara Engine 故障排查](TROUBLESHOOTING.md)。

## 相关指南

- [备份与恢复 Marinara](data/backup-and-restore.md)
- [Marinara Engine 故障排查](TROUBLESHOOTING.md)
- [桌面应用安装指南](installation/desktop-app.md)
- [Android 应用安装指南](installation/android-app.md)
- [iPhone 和 iPad 应用安装指南](installation/iphone-app.md)
- [Windows 安装指南](installation/windows.md)
- [macOS / Linux 安装指南](installation/macos-linux.md)
- [通过容器运行（Docker / Podman）](installation/containers.md)
- [Android (Termux) 安装指南](installation/android-termux.md)
- [iOS / iPadOS PWA 指南](installation/ios-pwa.md)
