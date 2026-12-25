# Marinara Engine 安装

Marinara 运行在你自己的设备上。在下面选择对应设备的指南。

## 选择平台

| 你的设备 | 指南 |
| --- | --- |
| Windows、macOS 或 Linux | [桌面应用](installation/desktop-app.md) |
| Android 手机或平板 | [Android 应用](installation/android-app.md) |
| Docker 或 Podman | [通过容器运行（Docker / Podman）](installation/containers.md) |
| iPhone 或 iPad | [iOS / iPadOS](installation/ios-pwa.md) |

## 该选哪一种？

- **Windows、macOS 或 Linux：** 用桌面应用。只需下载一个文件，Marinara 就会在自己的窗口里打开。如果你已经在这台电脑上使用 Marinara，应用会提出帮你复制数据。
- **Android：** 用 Android 应用。它可以独立在手机上运行 Marinara，也可以打开另一台设备上的 Marinara。
- **家用服务器或其他没有屏幕的电脑：** 用 Docker 或 Podman。容器不需要 Node.js，也不用构建任何东西，但要先安装 Docker。
- **iPhone 或 iPad：** Marinara 无法在这些设备上运行服务器。把它跑在电脑、家用服务器或 Android 设备上，再用 Safari 打开。iOS 指南会说明具体做法。
- **想修改代码：** 从源码运行。也就是下载代码，在自己的电脑上构建应用。见[在 Windows 上不用启动脚本](installation/windows.md#manual-setup-without-the-launcher)或[在 macOS 和 Linux 上不用启动脚本](installation/macos-linux.md#manual-setup-without-the-launcher)。

### 以前的安装方式

这些方式在这个版本里仍然可用，以后的某个版本会移除它们。全新安装时，请使用上面的某个应用。要把数据迁移到应用里，见[把现有安装迁移到应用](UPGRADING.md#move-an-existing-install-into-an-app)。

| 以前的方式 | 指南 |
| --- | --- |
| Windows 安装程序或 `start.bat` | [Windows 安装指南](installation/windows.md) |
| macOS 或 Linux 上的 `start.sh` | [macOS / Linux 安装指南](installation/macos-linux.md) |
| Android 上的 Termux | [用 Termux 在 Android 上安装](installation/android-termux.md) |

## 需要准备什么

- 使用桌面应用：不需要其他东西。
- 使用 Android 应用：需要 Android 8 或更新版本。要在手机上直接运行 Marinara，还需要较新的 **Android System WebView**。见[准备工作](installation/android-app.md#before-you-start)。
- 从源码运行：需要 **Node.js** 24、25 或 26，以及 **Git**。Node.js 负责运行应用，Git 负责下载和更新代码。各平台指南里都给出了这两者的下载链接。
- 用 Docker 或 Podman：不需要 Node.js。推荐的 Compose 方案会用一次 Git 来下载项目文件。

## 打开 Marinara

桌面应用和 Android 应用会在自己的窗口里显示 Marinara。使用其他安装方式时，在 Marinara 运行期间，用同一台设备的浏览器打开这个地址。不要在其他设备上使用这个地址。

```text
http://127.0.0.1:7860
```

`127.0.0.1` 指的就是这台设备。`7860` 是默认端口，也就是应用监听的那个数字。启动脚本（用来启动 Marinara 的脚本）也会让同一网络里的其他设备连到它，但在你设置登录之前，这些设备都会被挡在外面。在你[让其他设备连接](installation/desktop-app.md#let-other-devices-connect)之前，桌面应用只响应这台电脑的访问。在你修改端口那一行之前，Docker 或 Podman 安装只响应这台设备的访问；参见[容器指南](installation/containers.md#open-marinara-from-another-device)。

## 在手机上打开 Marinara

在 Android 手机上，[Android 应用](installation/android-app.md)不需要其他设备就能运行 Marinara。要打开在别处运行的 Marinara：

1. 在电脑或家用服务器上安装并启动 Marinara。
   用桌面应用时，先按照[让其他设备连接](installation/desktop-app.md#let-other-devices-connect)操作。用 Docker 或 Podman 时，先按照[从其他设备打开 Marinara](installation/containers.md#open-marinara-from-another-device) 操作。
2. 在那台设备上设置登录。参见[远程访问](REMOTE_ACCESS.md#option-1-login-recommended)。
3. 在那台设备的 Marinara 里，打开 **Settings → Advanced → Access**(设置 → 高级 → 访问)。在 **Open on a phone or tablet**(在手机或平板上打开) 下面，可以看到地址和它的二维码。如果有多个地址，选手机所在网络的那一个。如果那里没有地址，就按照[从手机或平板访问](REMOTE_ACCESS.md#access-from-a-phone-or-tablet)操作。
4. 在手机上用相机扫描二维码，或者在浏览器里打开这个地址。在 Android 应用里，则按照[连接到其他设备上的 Marinara](installation/android-app.md#connect-to-marinara-on-another-device)操作。

iPhone 的做法见 [iOS / iPadOS](installation/ios-pwa.md)。

## 装好之后

读一读 [Marinara Engine 入门](home/welcome.md)，添加连接，创建或导入角色，然后开始聊天。以后要更新，参见[升级 Marinara Engine](UPGRADING.md)。

## 相关指南

- [桌面应用安装指南](installation/desktop-app.md)
- [Android 应用安装指南](installation/android-app.md)
- [通过容器运行（Docker / Podman）](installation/containers.md)
- [Windows 安装指南](installation/windows.md)
- [macOS / Linux 安装指南](installation/macos-linux.md)
- [Android (Termux) 安装指南](installation/android-termux.md)
- [iOS / iPadOS](installation/ios-pwa.md)
- [升级 Marinara Engine](UPGRADING.md)
- [Marinara Engine 入门](home/welcome.md)
