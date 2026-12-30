# Marinara Engine 安装

Marinara 运行在你自己的设备上。在下面选择对应设备的指南。

## 选择平台

| 你的设备 | 指南 |
| --- | --- |
| Windows、macOS 或 Linux | [桌面应用](installation/desktop-app.md) |
| Android 手机或平板 | [Android 应用](installation/android-app.md) |
| Docker 或 Podman | [通过容器运行（Docker / Podman）](installation/containers.md) |
| iPhone 或 iPad | [iPhone 和 iPad 应用](installation/iphone-app.md)，或者 [Safari](installation/ios-pwa.md) |

## 该选哪一种？

- **Windows、macOS 或 Linux：** 用桌面应用。只需下载一个文件，Marinara 就会在自己的窗口里打开。如果你已经在这台电脑上使用 Marinara，应用会提出帮你复制数据。
- **Android：** 用 Android 应用。它可以独立在手机上运行 Marinara，也可以打开另一台设备上的 Marinara。
- **家用服务器或其他没有屏幕的电脑：** 用 Docker 或 Podman。容器不需要 Node.js，也不用构建任何东西，但要先安装 Docker。
- **iPhone 或 iPad：** 应用可以独立在 iPhone 或 iPad 上运行 Marinara，也可以打开另一台设备上的 Marinara。应用正在测试中，Apple 批准后就会在 App Store 上架。在那之前，请在电脑或家用服务器上运行 Marinara，再[用 Safari 打开它](installation/ios-pwa.md)。
- **想修改代码：** 从源码运行。也就是下载代码，在自己的电脑上构建应用。见[在 Windows 上不用启动脚本](installation/windows.md#manual-setup-without-the-launcher)或[在 macOS 和 Linux 上不用启动脚本](installation/macos-linux.md#manual-setup-without-the-launcher)。

### 以前的安装方式

全新安装时，请使用上面的某个应用。这些方式会在以后的某个版本中移除；见[把现有安装迁移到应用](UPGRADING.md#move-an-existing-install-into-an-app)。今后仍支持用 Docker 或 Podman 以无头方式（没有窗口）运行 Marinara，例如在服务器上。

| 以前的方式 | 指南 |
| --- | --- |
| Windows 安装程序或 `start.bat` | [Windows 安装指南](installation/windows.md) |
| macOS 或 Linux 上的 `start.sh` | [macOS / Linux 安装指南](installation/macos-linux.md) |
| Android 上的 Termux | [用 Termux 在 Android 上安装](installation/android-termux.md) |

## 需要准备什么

- 使用桌面应用：不需要其他东西。
- 使用 Android 应用：需要 Android 8 或更新版本。要在手机上直接运行 Marinara，还需要较新的 **Android System WebView**。见[准备工作](installation/android-app.md#before-you-start)。
- iPhone 和 iPad 应用：需要 iOS 16 或 iPadOS 16 及更新版本。要在设备本机上运行 Marinara，需要 17.4 或更新版本。
- 从源码运行：需要 **Node.js** 24、25 或 26，以及 **Git**。Node.js 负责运行应用，Git 负责下载和更新代码。各平台指南里都给出了这两者的下载链接。
- 用 Docker 或 Podman：不需要 Node.js。推荐的 Compose 方案会用一次 Git 来下载项目文件。

## 打开 Marinara

桌面应用和手机应用会在自己的窗口里显示 Marinara。使用其他安装方式时，在 Marinara 运行期间，用同一台设备的浏览器打开这个地址。不要在其他设备上使用这个地址。

```text
http://127.0.0.1:7860
```

`127.0.0.1` 表示这台设备。`7860` 是默认端口，也就是应用监听的端口号。

## 在手机上打开 Marinara

[Android 应用](installation/android-app.md)和 [iPhone 和 iPad 应用](installation/iphone-app.md)不需要其他设备就能运行 Marinara。要从手机打开运行在电脑或家用服务器上的 Marinara，见[从手机或平板访问](REMOTE_ACCESS.md#access-from-a-phone-or-tablet)。要在 iPhone 或 iPad 的 Safari 里打开它，见 [iOS 与 iPadOS](installation/ios-pwa.md)。

## 装好之后

读一读 [Marinara Engine 入门](home/welcome.md)，添加连接，创建或导入角色，然后开始聊天。以后要更新，参见[升级 Marinara Engine](UPGRADING.md)。想试用 **Staging/UAT** 或 **ui/kolacheee** 这样的预发布版本，参见[发布通道](installation/release-channels.md)。

## 相关指南

- [升级 Marinara Engine](UPGRADING.md)
- [远程访问：登录与 IP 允许列表](REMOTE_ACCESS.md)
- [服务器配置参考](CONFIGURATION.md)
- [Marinara Engine 入门](home/welcome.md)
