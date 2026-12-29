# 桌面应用安装指南

Marinara Engine 桌面应用在你的电脑上运行 Marinara，并用自己的窗口显示它。它支持 Windows、macOS 和 Linux。在这些系统上全新安装时，首选桌面应用。你不需要浏览器、Node.js 或 Git。

## 下载应用

1. 打开[最新版本](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest)的发布页面。
2. 下载适合你电脑的文件。表格里的 `<version>` 代表版本号。

| 你的电脑 | 文件 |
| --- | --- |
| Windows，64 位 Intel 或 AMD 处理器 | `Marinara-Engine-<version>-windows-x64.exe` |
| 使用 Apple 芯片的 Mac | `Marinara-Engine-<version>-macos-arm64.dmg` |
| 使用 Intel 处理器的 Mac | `Marinara-Engine-<version>-macos-x64.dmg` |
| Ubuntu、Debian 和其他使用 `.deb` 文件的 Linux 系统，64 位 Intel 或 AMD 处理器 | `Marinara-Engine-<version>-linux-x64.deb` |
| 其他 Linux 系统，64 位 Intel 或 AMD 处理器 | `Marinara-Engine-<version>-linux-x64.AppImage` |

`Marinara-Engine-Installer-<version>.exe` 是另一个文件，也就是旧的 [Windows 安装程序](windows.md)。

如果这个版本没有适合你电脑的文件，请按照 [Windows 指南](windows.md)、[macOS 和 Linux 指南](macos-linux.md)或[容器](containers.md)指南来安装 Marinara。除了 Mac，其他系统都没有适用于 ARM 处理器的文件。

## 安装应用

### Windows

1. 打开下载的 `.exe` 文件。它会为你的 Windows 账号安装应用，过程中不会问任何问题，也不需要管理员权限。
2. 从开始菜单或桌面快捷方式打开 **Marinara Engine**。

桌面快捷方式的名称，和旧的 [Windows 安装程序](windows.md)建的那个一样。装好应用后，桌面上的 **Marinara Engine** 快捷方式打开的是这个应用；旧的安装仍然可以用它自己文件夹里的 `start.bat` 启动。如果卸载旧的安装，桌面上的这个快捷方式也会一起消失。应用在开始菜单里的条目会保留，你可以用它重新建一个快捷方式。

### macOS

1. 打开下载的 `.dmg` 文件。窗口里会显示这个应用和“应用程序”文件夹。
2. 把应用拖到“应用程序”文件夹上。
3. 从“应用程序”文件夹打开 **Marinara Engine**。

### 在 Linux 上使用 .deb 文件

1. 在下载文件所在的文件夹里打开终端，也就是输入命令的窗口。
2. 安装这个文件。

   ```bash
   sudo apt-get install ./Marinara-Engine-*-linux-x64.deb
   ```

3. 从应用菜单打开 **Marinara Engine**，或者运行 `marinara-engine`。

### 在 Linux 上使用 AppImage

AppImage 是一个装着整个应用的文件，不需要安装。

1. 把文件移到一个可以长期存放它的文件夹。只有放在应用能写入的文件夹里，应用才能更新自己；更新后文件名不变。
2. 在那个文件夹里打开终端。
3. 给文件加上可执行权限，然后启动它。

   ```bash
   chmod +x Marinara-Engine-*-linux-x64.AppImage
   ./Marinara-Engine-*-linux-x64.AppImage
   ```

> **警告：** 在 Ubuntu 24.04 上请使用 `.deb` 文件。AppImage 在那里启动时没有沙箱。沙箱是一层保护，把应用窗口里的页面和电脑的其他部分隔开。

## 第一次启动应用

第一次启动时，应用会问一个问题：**Do you already use Marinara Engine on this computer?**(你已经在这台电脑上使用 Marinara Engine 了吗？)

- **Start fresh**(重新开始) 会打开一个全新的空白 Marinara。
- **Bring my data**(带入我的数据) 会从你已有的安装复制角色、聊天、连接和设置。步骤见下文。

只有在应用里还没有数据时，它才会这样问。如果以后才想带入数据，或者想从另一台电脑带入，就在原来的 Marinara 里使用 **Download backup**(下载备份)，再在这里使用 **Import profile**(导入档案)。见[备份与恢复 Marinara](../data/backup-and-restore.md)。

<a id="bring-your-data-from-an-earlier-install"></a>

### 从旧的安装带入数据

应用只复制你的数据。它从不更改、移动或删除旧安装里的任何东西。

开始之前，先关闭旧的 Marinara。如果在它保存数据时复制，得到的副本可能会损坏。

1. 点击 **Bring my data**。
2. 选择你安装 Marinara 的文件夹，也就是里面有 `start.bat` 或 `start.sh` 的那个。也可以选择它的数据文件夹。在 Windows 上，如果有 Windows 安装程序建的文件夹，选择窗口一开始就会显示它。
3. 核对文件夹和大小，然后点击 **Copy**(复制)。会打开一个进度窗口，点击 **Cancel**(取消) 可以停止复制。
4. 等到出现 **Your data is in the app**(你的数据已在应用中) 这条消息。
5. 看看你的聊天和角色。确认全都在之后，就可以删除旧的安装。

还需要知道：

- 存放应用数据的磁盘要能装下这份副本，另外还要多出一部分空间：副本大小的十分之一或 512 MiB，以较大者为准。
- 只要旧的安装里有加密密钥，已保存的 API 密钥就能继续使用。如果应用提示没有找到密钥，请重新填写你的 API 密钥。
- 旧安装的 `.env` 文件里的设置也会一起带过来，所以 Marinara 使用的端口和以前一样。新旧两个 Marinara 同一时间只能运行一个。
- 如果 **Your data is in the app** 这条消息列出了仍在使用旧安装里文件的设置，就保留那些文件。

如果没有成功，消息会说明该怎么做，比如关闭旧的 Marinara，或者腾出空间。复制被取消或失败时，不会留下任何东西，应用会重新问一遍那个问题。

## 关闭窗口或退出

- **在 Windows 和 macOS 上**，关闭窗口后 Marinara 会继续运行。第一次关闭时，应用会告诉你这一点。
- **在 Linux 上**，关闭窗口就会退出应用，因为有些 Linux 桌面不显示托盘图标。

想改变这一点，就使用托盘图标菜单里的 **Keep running when the window is closed**(关闭窗口后继续运行)。要停止 Marinara，在同一个菜单里选择 **Quit Marinara Engine**(退出 Marinara Engine)。

<a id="use-the-tray-icon"></a>

## 使用托盘图标

应用运行期间，它的图标会出现在 Windows 任务栏的通知区域、macOS 的菜单栏，或 Linux 的系统托盘里。Windows 可能会把它收进箭头里面。

- **Windows：** 点击图标打开窗口，右键点击图标打开菜单。
- **macOS：** 点击图标打开菜单。程序坞里的图标会打开窗口。
- **Linux：** 点击图标会打开菜单或窗口，取决于你的桌面环境。

| 菜单项 | 作用 |
| --- | --- |
| **Open Marinara Engine**(打开 Marinara Engine) | 显示窗口。 |
| **Open in browser**(在浏览器中打开) | 在浏览器里打开 Marinara。 |
| **Update to Marinara Engine**(更新到 Marinara Engine) 加版本号 | 安装新版本。只有在有新版本时才显示。 |
| **Check for updates now**(立即检查更新) | 马上检查有没有新版本。 |
| **Check for updates automatically**(自动检查更新) | 开启或关闭自动检查。 |
| **Keep running when the window is closed** | 让 Marinara 在后台继续运行。在 Windows 和 macOS 上默认开启。 |
| **Hardware acceleration**(硬件加速) | 用显卡绘制窗口。默认开启。更改后需要重启，应用会提示你重启。 |
| **Move data folder…**(移动数据文件夹…) | 把你的数据移到另一个文件夹或驱动器。 |
| **Quit Marinara Engine** | 停止 Marinara。 |

如果你在这台电脑上运行模型，就关闭 **Hardware acceleration**，让模型能使用显存。这时窗口由处理器绘制，所以应用还会开启 [**Reduce motion and effects**](../appearance/appearance-settings.md#other-app-style-controls)(减少环境动画和特效)。打开这个 Marinara 的其他设备也共用这项设置。

想保留特效，就在 **Settings → Appearance → App style**(设置 → 外观 → 应用样式) 里关闭 **Reduce motion and effects**。只有你下次再关闭 **Hardware acceleration** 时，应用才会重新开启它。重新开启 **Hardware acceleration** 后，特效也会恢复，除非你自己改过这项设置。

如果你的 Linux 桌面不显示图标，再启动一次应用，窗口就会重新出现。要退出，按 <kbd>Ctrl</kbd>+<kbd>Q</kbd>。

想给应用换个图标，就使用 **Settings → Appearance → App style** 里的 [**App icon**](../appearance/appearance-settings.md#app-icon)(应用图标)。macOS 菜单栏里的图标不会变。

这个菜单和应用自己的消息，使用你在 **Settings → General → App behavior → Language**(设置 → 常规 → 应用行为 → 语言) 里选择的语言。

<a id="update-the-app"></a>

## 更新应用

应用会在启动时检查有没有新版本。如果你一直开着它，用托盘图标菜单里的 **Check for updates now** 可以马上检查。在你同意之前，应用不会下载任何东西；更新也不会动你的数据文件夹。

1. 应用提示有新版本时，点击 **Install and restart**(安装并重启)。如果点击 **Later**(稍后)，新版本会留在托盘图标的菜单里。
2. 等应用把它下载完。下载期间 Marinara 会继续运行。随后它会停止，正在写的回复会因此中断，然后以新版本重新启动。

要停止自动检查，关闭托盘图标菜单里的 **Check for updates automatically**。之后，只有在你选择 **Check for updates now** 时，应用才会检查。

用 `.deb` 安装的应用无法替换自己；AppImage 如果放在应用不能写入的文件夹里，也是一样。这时应用会提供 **Open the download page**(打开下载页面)。下载新版本，退出 Marinara，然后用它覆盖你现有的版本。

<a id="switch-to-a-pre-release-channel"></a>

## 切换到预发布通道

应用自带 **Latest stable**，也就是最新的正式发布版本。你可以把它切换到 **Staging/UAT** 这样的预发布分支，在新功能发布前先试用。预发布版本可能还没做完。

1. 打开 **Settings → Advanced → Server & updates**(设置 → 高级 → 服务器与更新)，找到 **Release channel**(发布通道)。
2. 选一个通道。下面那行会说明这个通道是什么。
3. 点击 **Switch channel**(切换通道)，然后在应用的询问里点击 **Accept**(接受)。
4. 点击 **Restart now**(立即重启)；如果想在下次启动应用时再切换，点击 **Later**(稍后)。

在新通道上第一次启动需要十分钟或更久。应用会从 GitHub 下载这个分支，检查每个文件，然后在一个显示进度的窗口里安装并构建它。之后 Marinara 会在这个通道上启动，托盘图标的菜单里会显示 **Channel:**(通道) 和它的名字。

如果某个通道用比你现有数据更新的存储格式保存数据，应用会先把你的数据复制到数据文件夹里的 `storage-backups` 文件夹，并告诉你位置。旧版本打不开新格式的数据，所以在确定要留在这个通道之前，请保留这份副本。

<a id="update-a-pre-release-channel"></a>

### 更新预发布通道

应用每次启动时都会检查通道的分支有没有更新的版本，更新前会先问你。只有应用本身已是最新版本时，才会检查通道。点击 **Update**(更新)，应用会在 Marinara 继续运行的同时构建新版本。构建完成后 Marinara 会重启。选 **Later** 的话，应用会在下一个更新的版本出现时再问，或者在你从托盘图标的菜单里选 **Check for updates now** 时再问。

<a id="go-back-to-latest-stable"></a>

### 回到 Latest stable

在 **Release channel** 里选 **Latest stable**，点击 **Switch channel**，然后重启应用。下次启动时，应用会删除这个通道的文件。

如果这个通道已经用更新的存储格式保存了你的数据，应用会拒绝切换回去，因为 Latest stable 打不开这些数据。请留在这个通道上，等 Latest stable 跟上，或者恢复 `storage-backups` 里的副本。

如果某个通道构建失败或无法启动，Marinara 这一次会运行 Latest stable，告诉你原因，并在下次启动时再试。通道和[源码模式](#let-professor-mari-change-marinaras-own-code)不能同时开启：切换到通道会关闭源码模式。

<a id="find-your-data-and-settings"></a>

## 找到你的数据和设置

你的角色、聊天和文件都在同一个文件夹里，也就是数据文件夹。

| 系统 | 数据文件夹（没有移动过时） |
| --- | --- |
| Windows | `%APPDATA%\Marinara Engine\data` |
| macOS | `~/Library/Application Support/Marinara Engine/data` |
| Linux | `~/.config/Marinara Engine/data` |

里面还有两样东西：

- `.env`，保存服务器设置的文本文件。见[服务器配置参考](../CONFIGURATION.md)。
- `logs/server.log`，也就是报错信息里提到的日志。

如果移动过这个文件夹，又忘了移到哪里，就打开 `desktop-settings.json`。它始终留在你系统的 `Marinara Engine` 文件夹里，例如 Windows 上的 `%APPDATA%\Marinara Engine`。其中 `dataDir` 那一行写着它的位置。

其他文件夹里存放了什么，见 [Marinara 的数据保存在哪里](../data/where-data-is-stored.md)。

<a id="move-the-data-folder"></a>

### 移动数据文件夹

你可以移动数据，例如移到第二个驱动器上。

1. 在托盘图标的菜单里选择 **Move data folder…**。
2. 选择一个空文件夹，也可以选择一个驱动器，或者一个里面已有其他文件的文件夹。后两种情况下，应用会提出在那里新建一个名为 `Marinara Engine Data` 的文件夹。点击 **Make the folder**(创建文件夹)。
3. 核对两个文件夹，然后点击 **Move**(移动)。Marinara 会停止，正在写的回复会因此中断。应用会复制你的数据，检查副本，然后用新文件夹重新启动。
4. 应用会问 **Do you want to remove the old folder?**(要移除旧文件夹吗？) 点击 **Keep old folder**(保留旧文件夹) 可以保留它，以后你可以自己删除。

> **警告：** **Remove old folder**(移除旧文件夹) 会删除该文件夹和里面的所有内容。

如果移动失败，或者你取消了移动，应用会继续使用旧文件夹。

如果你的 `.env` 里的 `FILE_STORAGE_DIR` 把聊天、角色和设置放在数据文件夹之外的某个文件夹里，那个文件夹会留在原处。移动之前，应用会说明这一点。

在 Windows 上，第二个驱动器上的新文件夹会沿用它所在位置的权限。这台电脑上的其他账号可能可以读取它。

<a id="let-other-devices-connect"></a>

## 让其他设备连接

除非 `.env` 文件里的 `HOST` 那一行另有设置，否则桌面应用只响应它所在的这台电脑。旧安装方式的启动脚本不需要这一行，就会把 Marinara 开放给你的网络。所以，即使你的手机以前能连上，现在也可能需要下面的步骤。如果你带入了数据，而那份 `.env` 里有 `HOST` 这一行，应用就会使用它。

1. 用文本编辑器打开数据文件夹里的 `.env` 文件。
2. 加上下面这一行；如果已经有 `HOST` 这一行，就改成这样。然后保存文件。

   ```env
   HOST=0.0.0.0
   ```

3. 在 Marinara 里，点击 **Settings → Advanced → Server & updates**(设置 → 高级 → 服务器与更新) 里的 **Restart server**(重启服务器)。
4. 设置登录。见[远程访问](../REMOTE_ACCESS.md#option-1-login-recommended)。

之后，**Settings → Advanced → Access**(设置 → 高级 → 访问) 里会显示供手机使用的地址和它的二维码。后续步骤见[从手机或平板访问](../REMOTE_ACCESS.md#access-from-a-phone-or-tablet)。

<a id="let-professor-mari-change-marinaras-own-code"></a>

## 让 Professor Mari 修改 Marinara 的代码

源码模式适合想让 [Professor Mari](../home/professor-mari.md) 改变 Marinara 本身工作方式的人。开启后，应用会从一份源码副本运行 Marinara，源码就是用来构建这个程序的文件，而她可以编辑这份副本。除此之外你都用不到它。在你开启之前，它一直是关闭的。

开始之前，请检查 `desktop-settings.json` 所在的磁盘是否有 4 GB 可用空间（见[找到你的数据和设置](#find-your-data-and-settings)）。其中约 2.5 GB 会一直占用。

<a id="turn-on-source-mode"></a>

### 开启源码模式

1. 在应用自己的窗口里，打开 **Settings → Advanced → Source mode**(设置 → 高级 → 源码模式)。这个部分不会在浏览器里显示。
2. 打开 **Run Marinara Engine from its source**(从源码运行 Marinara Engine)。应用会问 **Turn on source mode?**(开启源码模式？)，并说明要下载什么。
3. 点击 **Accept**(接受)。在这之前，应用什么都不会下载。点击 **Decline**(拒绝) 则什么都不会改变。
4. 等待。应用从 GitHub 下载源码，从 npm 注册表（一个公开的程序库仓库）下载它需要的库，总共约 650 MB，然后构建这份副本。这可能需要十分钟或更久。在此期间 Marinara 会继续运行，点击进度窗口里的 **Cancel** 可以停止。
5. 完成后 Marinara 会重启，正在写的回复会因此中断。之后这个部分会显示 **On. Marinara Engine runs from the copy of its source.**(已开启。Marinara Engine 正从源码副本运行。)

你的角色、聊天和设置保持不变。两个版本使用同一个数据文件夹。

如果没有成功，应用会说明原因，Marinara 则继续使用内置版本。再次打开这个开关，就能从中断的地方继续。

### 通过 Professor Mari 开启

请 Professor Mari 修改 Marinara 本身的代码，比如给某个按钮换一种颜色。应用会在它所在的电脑上显示同样的问题，并在上方显示她的理由。点击 **Accept** 或 **Decline**。

重启之后，她不会自己接着做。Marinara 恢复运行后，请再给她发一条消息。点击 **Decline** 之后的十分钟内，她的请求不会再弹出新的问题。**Settings** 里的开关则可以立即使用。

### 修改后构建副本

副本里的改动要等应用重新构建之后才会生效。Professor Mari 改了东西后，会自己开始构建。你自己做了改动后，请在 **Settings → Advanced → Source mode** 里点击 **Build again**(重新构建)。

**Settings → Advanced → Source mode** 会显示副本的位置。它在 `source` 文件夹里，就在 `desktop-settings.json` 旁边（见[找到你的数据和设置](#find-your-data-and-settings)）。它不属于你的数据文件夹，所以备份里不包含它。

<a id="if-a-build-fails"></a>

### 构建失败时

应用会说明哪里失败了，并运行内置版本。源码模式保持开启，副本里的内容也不会被删除。改动后的副本刚启动就停止时，情况也一样。

- 请 Professor Mari 修复这个改动。她能读到哪里失败了，也仍然能访问这份副本。
- 或者撤销副本里的改动，然后点击 **Build again**。

如果一个改动会让你的数据以内置版本无法读取的方式保存，应用会拒绝它。这时 Marinara 会像之前一样继续运行。

### 应用更新时

应用照常更新，你的副本里的改动也会一起带到新版本。如果源码模式已开启，更新后会按下面的步骤处理：

1. Marinara 先用内置版本启动，让你可以马上继续使用。
2. 应用下载新版本的源码，再把改动加上去。进度窗口会显示处理到哪一步。点击 **Cancel** 可以暂时停止。
3. 新副本构建完成后，Marinara 会重启，正在写的回复会因此中断。之后它会从新副本运行，应用会删除旧副本。

这会下载约 150 MB 的内容，以及这个版本新增的库。需要 2 GB 可用空间。如果没有联网或点击了 **Cancel**，应用会保留旧副本，并在下次启动时重试。

如果源码模式已关闭，应用更新后不会下载任何东西。再次开启源码模式时，改动才会一起带到新版本。

### 改动与新版本冲突时

你或 Professor Mari 修改过的行，在新版本里可能已经有了其他内容。这时应用会列出这些文件，最多显示十个，并且不应用任何改动。数据文件夹里的 `logs/server.log` 会列出全部文件。Marinara 会运行内置版本，源码模式会关闭，旧副本保持原样。

1. 在这条消息里点击 **Accept**，就会继续处理，但不带入对这些文件的改动。其他改动都会一起带到新版本。想以后再处理，就再次开启源码模式。应用会在你接受之前再次列出同样的文件。
2. Marinara 从新副本运行后，请 Professor Mari 重新做一遍缺失的改动。她可以在新副本的 `left-out-changes` 文件夹里找到这些改动，旁边还有改动前的文件。**Settings → Advanced → Source mode** 会显示这个文件夹的位置。
3. 不再需要 `left-out-changes` 文件夹时，就把它删除。

应用还会保留带有全部改动的旧副本，放在 `desktop-settings.json` 旁边的 `source` 文件夹里。文件夹名称里有旧版本号。可以把它和名称相同但以 `.tools` 结尾的文件夹一起删除。

有些改动虽然应用时没有冲突，却无法在新版本中正常工作，导致新副本一开始无法构建或启动。这时应用也会保留旧副本。见[构建失败时](#if-a-build-fails)。

### 关闭源码模式

1. 在 **Settings → Advanced → Source mode** 里关闭 **Run Marinara Engine from its source**。
2. 点击 **Accept**。Marinara 会重启并运行内置版本。

副本连同其中的改动会留在磁盘上，你再次开启源码模式时，应用会继续使用它。想释放空间，就先关闭源码模式，再删除 `source` 文件夹。

## 与从源码运行有什么不同

- **Professor Mari** 不能读取或更改程序文件、运行 shell 命令或安装库。在你开启[源码模式](#let-professor-mari-change-marinaras-own-code)之前，应用里没有可以让她更改的程序文件。她仍然可以创建和编辑角色、用户角色、世界书和预设。
- **Claude (Subscription)** 背后的程序是 Claude Code。Claude Code 还没有登录时，会显示一个 **Sign in**(登录) 按钮。这个按钮只出现在应用自己的窗口里，浏览器里没有。
- **Claude Code** 不包含在应用里。如果你电脑上的 Claude Code 版本足够新，Marinara 就使用它。否则，在你第一次测试或使用这个账号时，Marinara 会下载自己的那份。见 [Marinara 何时下载 Claude Code](../connections/subscription-clis.md#when-marinara-downloads-claude-code)。
- **在使用 Intel 处理器的 Mac 上**，用于 Memory recall(记忆功能)、语音转文字、语音合成和虚拟形象情绪识别的小型本地模型无法运行。前三项可以改用在线服务的账号。
- **Speech-to-text**(语音转文字)，也就是聊天输入框里的麦克风按钮，在应用的窗口里不能用。在托盘图标的菜单里选择 **Open in browser**，然后在支持它的浏览器里听写，例如 Chrome 或 Safari。在 Mac 上，应用完全无法使用麦克风。
- **拼写检查**在 Windows 和 Linux 上跟随你的系统语言，在英语、法语、德语、印地语、韩语、波兰语、葡萄牙语、俄语和西班牙语中无需联网即可使用。对于其他语言，Linux 上没有拼写检查，而 Windows 如果安装了该语言，就会使用自带的拼写检查。macOS 使用自带的拼写检查。
- **右键点击**带下划线的单词，可以选择一个建议，或选择 **Add to dictionary**(添加到词典)。在 macOS 和 Windows 上，**Add to dictionary** 还会把单词加入系统词典，其他程序也使用这个词典。在任何文本框中点击右键，都会出现 **Cut**(剪切)、**Copy** 和 **Paste**(粘贴)。
- **更新**由应用自己提供。**Settings** 里有 **Release channel**(发布通道)，但没有 **Apply update**(应用更新)。参见[切换到预发布通道](#switch-to-a-pre-release-channel)。

## 卸载应用

- **Windows：** 在 **Installed apps**(已安装的应用) 里卸载 **Marinara Engine**。
- **macOS：** 退出应用，然后把它从“应用程序”文件夹里删除。
- **Linux，`.deb` 文件：** 运行 `sudo apt-get remove marinara-engine-desktop`。
- **Linux，AppImage：** 退出应用，然后删除这个文件。

你的数据会留在电脑上，以后重新安装时还能找到。想把数据也删掉，就删除数据文件夹所在的 `Marinara Engine` 文件夹（见[找到你的数据和设置](#find-your-data-and-settings)）。如果移动过数据文件夹，那个文件夹也要删除。删除之前，先在数据文件夹的 `.env` 文件里找找有没有 `FILE_STORAGE_DIR`；如果你曾在电脑的环境变量里设置过它，也要查看那里。环境变量里的值[优先](../CONFIGURATION.md#edit-the-env-file)。如果它指向别处的文件夹，你的角色和聊天就在那个文件夹里，所以也要把它删除。

> **警告：** 删除这些文件夹会删除你的角色和聊天。请先[下载备份](../data/backup-and-restore.md#download-backup)。

在 Mac 上，`~/Library/Caches/marinara-engine-desktop-updater` 文件夹也会留下。里面是最近一次下载的更新，可以删除。

## 出问题了怎么办

见[桌面应用相关问题](../TROUBLESHOOTING.md#desktop-app-problems)。

## 相关指南

- [Marinara Engine 安装](../INSTALLATION.md)
- [升级 Marinara Engine](../UPGRADING.md)
- [远程访问：登录与 IP 允许列表](../REMOTE_ACCESS.md)
- [Marinara 的数据保存在哪里](../data/where-data-is-stored.md)
