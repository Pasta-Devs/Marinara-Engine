# Marinara 的数据保存在哪里

找到 Marinara Engine 保存数据的文件夹，并了解搬移或复制数据时需要保留哪些部分。

Marinara 运行在你自己的电脑上，角色、聊天和设置都保存在那里。生成回复时，Marinara 仍会把聊天内容发送给你连接的 AI 服务商。

<a id="find-the-data-folder"></a>

## 查找数据文件夹

你创建的所有内容都保存在运行服务器的那台电脑上的同一个文件夹里。这就是数据文件夹。它由 `DATA_DIR` 设置，这是一个在服务器启动前提供的值（环境变量）。它不在 **Settings**(设置) 里。

- 在桌面应用中，除非你移动过它，否则在 Windows 上是 `%APPDATA%\Marinara Engine\data`，在 macOS 上是 `~/Library/Application Support/Marinara Engine/data`，在 Linux 上是 `~/.config/Marinara Engine/data`。
- 在 Android 应用中，它位于应用的私有存储空间里，你无法打开。参见[从 Android 复制数据](#copy-your-data-from-android)。
- 在 iPhone 和 iPad 应用中，它位于应用自己的存储空间里。“文件”应用不会显示它。设备自带的备份，无论是在 iCloud 里还是在电脑上，都包含这个文件夹。参见[给数据留一份副本](../installation/iphone-app.md#keep-a-copy-of-your-data)。
- 在其他安装方式中，默认是服务器文件旁边一个名为 `data` 的文件夹。如果设置了 `DATA_DIR`，就是 `DATA_DIR` 指定的文件夹。
- 在官方 Docker 容器中，它是 `/app/data`。
- 要查看确切路径，请查看你启动 Marinara 时所用的窗口（终端或控制台）。Marinara 启动时会打印一行以 `[storage] DATA_DIR=` 开头、后面跟着路径的内容。如果找不到那个窗口，请在 Marinara 文件夹里查找名为 `data` 的文件夹。

要搬移桌面应用的数据文件夹，参见[移动数据文件夹](../installation/desktop-app.md#move-the-data-folder)。在其他安装方式中，请设置 `DATA_DIR` 并重启 Marinara。参见[服务器配置参考](../CONFIGURATION.md)。

桌面应用还会把两样东西放在数据文件夹里，而其他安装方式把它们放在别处：保存服务器设置的 `.env` 文件，以及 `logs` 里的日志。

## 文件夹里有什么

你的文本数据保存在 `storage` 文件夹中：角色、聊天、消息、世界书、预设和连接。Marinara 把它们保存为许多小文件。从旧版结构升级之后，`storage/tables/` 里可能会出现名称以 `.pre-shard` 结尾的旧副本。Marinara 从不删除它们。确认一切正常之后，你可以自行删除它们以释放空间。

图片、音频和其他文件保存在各自的文件夹中，与 `storage` 并排。文件夹名称如下：

| 文件夹 | 存放内容 |
| --- | --- |
| `avatars` | 角色和用户角色的头像 |
| `sprites` | 角色立绘 |
| `avatar-models` | **2D Avatars**(2D 虚拟形象) 和 **3D Avatars**(3D 虚拟形象) 智能体所用的文件，例如 PNGTuber 图片和 3D 模型 |
| `backgrounds` | 你上传的聊天背景 |
| `gallery` | 图库图片 |
| `fonts` | 你添加的自定义字体 |
| `knowledge-sources` | 你为知识智能体上传的文件 |
| `game-assets` | Game Mode 素材 |
| `game-scene-videos` | Game Mode 场景视频 |
| `package-data` | 已安装智能体的文件，每个智能体一个文件夹，例如通话片段和音效、长期记忆 |
| `custom-emojis` | 自定义 emoji 图片 |
| `custom-stickers` | 自定义贴纸图片 |
| `notification-sounds` | 你自定义的通知音 |
| `conversation-call-character-videos`, `long-term-memory` | 这些智能体的旧版本留下的通话片段和长期记忆 |
| `lorebooks/images`、`prompts/images`、`agents/images`、`connections/images` | 附加在世界书、预设、智能体和账号上的图片 |

数据文件夹里还有 `backups/`（你的[自动备份](backup-and-restore.md#automatic-backups)）、加密密钥文件，以及存放从 **Agent Organizer** 安装的智能体的 `capability-packages/`（见[智能体仓库与外部扩展](../agents/agent-repositories.md#how-installed-agent-packages-are-kept)）。登录信息和已登录的浏览器分别保存在 `.remote-login.json` 和 `.remote-sessions.json` 里，管理员密钥的指纹保存在 `.admin-secret.json` 里。**Download Backup** 会包含表格中的所有文件夹、`storage` 文件夹以及密钥文件。开发者可以阅读[文件原生存储](../development/file-storage.md)。

<a id="keep-the-encryption-key-file"></a>

## 保管加密密钥文件

Marinara 会加密你保存的 API 密钥。用于加密的密钥是数据文件夹中的 `.encryption-key` 文件。

如果把数据复制到新电脑时没有带上这个文件，Marinara 就无法读取已保存的 API 密钥，你必须重新填写。请把它和数据文件夹的其余内容一起复制。

有些部署通过 `ENCRYPTION_KEY` 环境变量提供密钥。这种情况下没有文件需要复制，请单独妥善保管该值。参见[服务器配置参考](../CONFIGURATION.md)。

在 iPhone 和 iPad 应用中，密钥保存在设备的钥匙串里，也就是 iOS 存放密码的地方，没有密钥文件。如果你把数据转移到另一部 iPhone，而密钥没有一起转移，会有一条横幅列出需要重新填写 API 密钥的账号。请在 **Connections**(连接) 中逐个填写。

<a id="copy-your-data-from-android"></a>

## 从 Android 复制数据

在 Android 上，数据文件夹位于应用存储空间中，没有 root 权限就无法访问，因此无法直接复制。Android 应用和 Termux 都是如此。请使用 **Settings → Data → Backup & Restore → Download Backup**(设置 → 数据 → 备份与恢复 → 下载备份)。`.zip` 中会包含 `.encryption-key` 文件（如果存在）。参见[备份与恢复 Marinara](backup-and-restore.md)。

自动备份也保存在同一个应用存储空间中。卸载或重置应用时，它们可能会和实时数据一起被删除，因此请在别处另存一份。

要把 Termux 里的数据带到 Android 应用中，参见[从 Termux 迁移数据](../installation/android-app.md#move-your-data-over-from-termux)。

## 相关指南

- [备份与恢复 Marinara](backup-and-restore.md)
- [清除或重置数据](clearing-data.md)
- [服务器配置参考](../CONFIGURATION.md)
- [文件原生存储](../development/file-storage.md)
