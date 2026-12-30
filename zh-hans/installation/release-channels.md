# 发布通道

发布通道就是你运行的 Marinara 版本。大多数人一直用 **Latest stable**。想在新功能发布前先试用，就切换到别的通道，随时都能切回来。

| 通道 | 分支 | 说明 |
| --- | --- | --- |
| **Latest stable** | `main` | 最新的正式发布版本。一般选这个。 |
| **Staging/UAT** | `staging` | 正在测试的下一个版本。新功能最先到这里，也可能有 bug。 |
| **ui/kolacheee** | `ui/kolacheee` | kolacheee 的版本，布局和设计都不一样。它每天同步 **Staging/UAT** 的改动，还有自己的改动。 |

分支是 GitHub 上 Marinara 代码里的一条开发线。通道列表可能会变化，不需要更新应用。

> **警告：** 预发布通道可能用更新的存储格式保存你的数据，而 **Latest stable** 打不开这种格式。切换前先用 **Download backup**(下载备份)做一份备份。参见[退回到旧版本](../UPGRADING.md#downgrading-to-an-older-version)。

<a id="which-way-works-on-your-device"></a>

## 你的设备用哪种方式

| 你的安装方式 | 怎么切换 |
| --- | --- |
| Windows、macOS 或 Linux 上的桌面应用 | 在应用的 **Settings**(设置)里切换。参见[桌面应用](#desktop-app)。 |
| 从 GitHub 安装的 Android 应用 | 在应用的 **Settings**(设置)里切换。参见 [Android 应用](#android-app)。 |
| 从 Google Play 安装的 Android 应用 | 不能切换。从 Google Play 安装的应用没有 **Release channel**(发布通道)。想试用通道，请用 GitHub 上的应用。 |
| iPhone 或 iPad 应用 | 用每个通道的 TestFlight 链接。参见 [iPhone 和 iPad 应用](#iphone-and-ipad-app)。 |
| `start.bat`、`start.sh` 或 Termux | 在 **Settings**(设置)里切换，或者用两条命令。参见[用启动脚本或从源码安装](#launcher-and-source-installs)。 |
| Docker 或 Podman | 只有 **Latest stable** 和 **Staging/UAT**。参见 [Docker 或 Podman](#docker-or-podman)。 |

<a id="desktop-app"></a>

## 桌面应用

桌面应用自带 **Latest stable**。通道在应用里切换。如果是新安装，先安装应用，参见[桌面应用](desktop-app.md)，然后再切换。

### 切换到 ui/kolacheee 或 Staging/UAT

1. 打开 **Settings → Advanced → Server & updates**(设置 → 高级 → 服务器与更新)，找到 **Release channel**(发布通道)。
2. 选 **ui/kolacheee** 或 **Staging/UAT**。下面那行会说明这个通道是什么。
3. 点击 **Switch channel**(切换通道)，然后在应用的询问里点击 **Accept**(接受)。
4. 点击 **Restart now**(立即重启)；如果想在下次启动应用时再切换，点击 **Later**(稍后)。

在一个通道上第一次启动需要十分钟或更久，因为应用要从 GitHub 下载分支并构建它。之后托盘图标的菜单里会显示 **Channel:**(通道) 和通道名称。

### 切回 Latest stable

在 **Release channel**(发布通道)里选 **Latest stable**，点击 **Switch channel**(切换通道)，然后重启应用。想在 **ui/kolacheee** 和 **Staging/UAT** 之间切换，也用同样的方法选另一个。

关于更新、备份以及构建失败时会发生什么，参见[切换到预发布通道](desktop-app.md#switch-to-a-pre-release-channel)。

<a id="android-app"></a>

## Android 应用

只有从 GitHub 安装的 Android 应用才有发布通道。从 Google Play 安装的应用通过 Google Play 获取新版本。从 GitHub 安装应用的方法，参见 [Android 应用](android-app.md)。

### 切换到 ui/kolacheee 或 Staging/UAT

1. 打开 **Settings → Advanced → App version**(设置 → 高级 → 应用版本)，找到 **Release channel**(发布通道)。
2. 选 **ui/kolacheee** 或 **Staging/UAT**。
3. 点按 **Switch channel**(切换通道)。应用会下载这个通道，并显示进度。
4. 点按 **Restart now**(立即重启)。Marinara 会在新通道上重新启动。

下载需要网络连接和一些可用的存储空间。

### 切回 Latest stable

在 **Release channel**(发布通道)里选 **Latest stable**，点按 **Switch channel**(切换通道)，然后点按 **Restart now**(立即重启)。

关于更新以及通道无法启动时会发生什么，参见[切换到预发布通道](android-app.md#switch-to-a-pre-release-channel)。

<a id="iphone-and-ipad-app"></a>

## iPhone 和 iPad 应用

iPhone 应用不能自己下载新版本。所以每个预发布通道都以单独的 TestFlight 构建发布。TestFlight 是 Apple 的应用，用来在应用上架 App Store 之前测试它们。

### 切换到 ui/kolacheee 或 Staging/UAT

1. 从 App Store 安装 **TestFlight**。
2. 在你的 iPhone 或 iPad 上打开想要的通道的链接：[TestFlight 上的 ui/kolacheee](https://testflight.apple.com/join/dQFpkG5g) 或 [TestFlight 上的 Staging/UAT](https://testflight.apple.com/join/j5NWcw7e)。
3. 点按 **Accept**(接受)，然后在 TestFlight 里点按 **Install**(安装)。TestFlight 构建会替换你现有的应用，数据会保留。

只加入一个通道。加入两个时，TestFlight 会安装较新的那个构建。要从一个通道换到另一个，先在 TestFlight 里打开你要离开的通道，点按 **Stop Testing**(停止测试)，再打开另一个通道的链接。

想看自己用的是哪个通道，打开 **Settings → Advanced → App version**(设置 → 高级 → 应用版本)，查看 **Release channel**(发布通道)。

### 切回 Latest stable

等 Apple 批准后，从 App Store 安装 Marinara Engine。在那之前，TestFlight 通道是使用这个应用的唯一方式。参见[试用预发布版本](iphone-app.md#try-a-pre-release-version)。

<a id="launcher-and-source-installs"></a>

## 用启动脚本或从源码安装

这一节适用于用 `start.bat`、`start.sh` 或 Termux 安装的 Marinara，或者从代码手动搭建的 Marinara。这类安装是某一个分支的 Git 副本。每次启动时，启动脚本都会从你当前所在的分支更新，前提是这个分支是列表里的通道。

### 在设置里切换

1. 在运行 Marinara 的电脑上打开 `http://127.0.0.1:7860`。
2. 打开 **Settings → Advanced → Server & updates**(设置 → 高级 → 服务器与更新)，找到 **Release channel**(发布通道)。
3. 选 **ui/kolacheee**、**Staging/UAT** 或 **Latest stable**。
4. 点击写着 **Switch to**(切换到)加通道名称的按钮。进行中按钮会显示 **Switching…**(正在切换…)。
5. 等待提示“Update applied successfully. Please relaunch the app to use the new version.”(更新已应用，请重启应用以使用新版本)。之后 Marinara 会停止。用你的启动脚本再次启动它。

2.5.4 及更早的版本只列出 **Latest stable** 和 **Staging/UAT**。在这些版本上，先切换到 **Staging/UAT**。之后列表里会出现 **ui/kolacheee**，你可以再切换一次。

这个按钮只能在运行 Marinara 的电脑上使用。在别的设备上使用，需要 [Apply update](../UPGRADING.md#apply-update) 里的设置。

### 用命令切换

先停止 Marinara，然后在 Marinara 文件夹里打开终端：Windows 上用命令提示符，Android 上用 Termux。所有系统上的命令都一样。

切换到 **ui/kolacheee**：

```bash
git fetch origin +refs/heads/ui/kolacheee:refs/remotes/origin/ui/kolacheee
git checkout -B ui/kolacheee origin/ui/kolacheee
```

切换到 **Staging/UAT**：

```bash
git fetch origin +refs/heads/staging:refs/remotes/origin/staging
git checkout -B staging origin/staging
```

切回 **Latest stable**：

```bash
git fetch origin +refs/heads/main:refs/remotes/origin/main
git checkout -B main origin/main
```

然后像平时一样用启动脚本启动 Marinara(`start.bat`、`./start.sh` 或 `./start-termux.sh`)。它会安装并构建新分支，之后每次启动都跟随这个分支。

如果 `git checkout` 提示你的本地改动会被覆盖，说明 Marinara 文件夹里的文件被改过。先保存一份这些文件的副本，运行 `git stash`，再重新运行这些命令。

### 从一开始就安装 ui/kolacheee

要在 **ui/kolacheee** 上搭建一份新副本，在下载代码时加上分支名：

```bash
git clone --branch ui/kolacheee https://github.com/Pasta-Devs/Marinara-Engine.git
```

然后按照 [Windows 安装](windows.md#install-from-source)或 [macOS 和 Linux 安装](macos-linux.md)的其余步骤操作。

<a id="docker-or-podman"></a>

## Docker 或 Podman

容器镜像只有 **Latest stable** 和 **Staging/UAT** 两种，所以容器不能运行 **ui/kolacheee**。要在这两者之间切换，改镜像标签即可，参见[容器安装](containers.md)。给 **Staging/UAT** 单独一个卷，这样它就改不了你的稳定版数据。

想在服务器上试用 **ui/kolacheee**，请改用[启动脚本或源码安装](#launcher-and-source-installs)。
