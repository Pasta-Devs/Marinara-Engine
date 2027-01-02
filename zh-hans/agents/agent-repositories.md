# 智能体仓库与外部扩展

Marinara 从受信任的目录安装官方智能体。本指南介绍其他来源：他人提供的智能体文件、存放智能体和 Game mode(游戏模式) 规则集的 GitHub 仓库，以及第三方扩展。这些来源运行的提示词或代码未经检查，因此默认关闭，只有在你允许后才会开启。

<a id="how-installed-agent-packages-are-kept"></a>

## 已安装的智能体包如何保存

在应用的 **Agents → Agent organizer**(智能体 → 智能体管理器) 中安装可选的第一方智能体。Marinara 会选择与自身主版本匹配的 [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents) 目录。

- **更新：**下载已安装包的新版本前，Marinara 会先询问。选择 **Not now**(暂不更新) 会保留当前版本，之后仍可在 Agent organizer 中点击 **Update**(更新)。全新安装不带任何包。
- **包的位置：**`DATA_DIR/capability-packages`。Docker 卷、自定义数据文件夹、备份和正常升级都会保留这些包。桌面、Docker 和 Termux 都是如此。其他设备上的浏览器（例如 iPhone 上的 Safari）使用它所打开的 Marinara 的包。[iPhone 和 iPad 应用](../installation/iphone-app.md)自己运行 Marinara 时，只运行在该设备上从官方目录下载的包。
- **磁盘占用：**Marinara 保留每个包的当前版本和上一版本，删除更早的版本，以及 `DATA_DIR/capability-runtime-snapshots` 中的临时副本。包的数据绝不会删除。
- **离线：**无法访问 GitHub、拒绝更新或验证失败时，已安装的包仍按当前版本运行。

安装智能体前，请在 **Content packs**(内容包)中查看必需的内容包，在 **Size**(大小)中查看下载总大小。之后要添加可选内容包，请在智能体页面点击 **Download pack**(下载内容包)。下载中断后可以重试，Marinara 会复用已验证的文件。点击 **Remove pack**(移除内容包) 会为使用此引擎的所有人移除该内容包，你的存档会保留。

<a id="allow-custom-agent-imports"></a>

## 允许导入自定义智能体

外部智能体文件、文件夹和仓库默认锁定。要允许使用，在 **Settings → Advanced → Danger zone**(设置 → 高级 → 危险区域) 中开启 **Allow custom agent imports**(允许导入自定义智能体)。无需设置环境变量。开启之前，导入控件会保持灰色。

每次导入都会先显示智能体申请的能力，每项权限都需要你批准。关闭这个开关会停止导入的智能体。在 Marinara 中创建的智能体和官方包不受影响。导入步骤，以及 Marinara 会从导入智能体中移除哪些内容，见[导入和导出智能体](custom-agents.md#import-and-export-agents)。

<a id="add-a-custom-agent-repository"></a>

## 添加自定义智能体仓库

仓库默认关闭，因为其中的提示词和工具未经审核。

1. 在运行 Marinara 的电脑上，在 `.env` 中设置 `ENABLE_CUSTOM_AGENT_REPOS=true`。见[编辑 .env 文件](../CONFIGURATION.md#edit-the-env-file)。
2. 在 **Settings → Advanced → Danger zone** 中开启 **Allow custom agent imports**。
3. 打开 **Agents → Agent organizer → Custom sources**(智能体 → 智能体管理器 → 自定义来源)，输入公开 GitHub 仓库的地址。只接受指向仓库根目录的 GitHub URL。
4. 检查预览，确认添加来源。

同步需要手动执行。Marinara 绝不会在后台克隆或轮询仓库。之后应用来源中的改动也需要你确认。

### 仓库可以包含什么

仓库可以包含智能体、Game mode 规则集，或同时包含两者。在根目录中：

- `agents.json` 是一个数组，采用可下载智能体的格式：

  ```json
  [
    {
      "id": "continuity-helper",
      "name": "Continuity Helper",
      "description": "Checks recent turns for contradictions.",
      "phase": "post_processing",
      "enabledByDefault": false,
      "category": "writer",
      "defaultPromptTemplate": "Check {{messages}} for continuity errors."
    }
  ]
  ```

- `rulesets` 中每个 `.json` 文件存放一个规则集，最多 32 个文件，每个 512 KB。只读取直接放在该目录下的文件。预览会列出每个规则集的名称、版本和覆盖范围。每个使用该规则集的游戏都会把其中的游戏主持人（GM）文本发给模型，因此只安装可信作者提供的规则集。

导入的规则集以仓库所有者命名，例如 `alice/my-5e`，因此不会占用官方名称。所有版本都会保留，游戏始终使用开始时的确切版本。如果相同版本号的内容变了，Marinara 会保留已安装的版本，并提示你让作者提高版本号。无法读取的文件会列出原因并跳过。

### 同步会改变什么

同步时，远程的提示词、设置和工具值会替换预览中由仓库管理的值。你的账号和配图选择保留在本地。智能体从仓库中移除后，本地副本会作为普通本地智能体保留，只移除与仓库的关联。移除来源时，它的智能体也按同样方式处理，规则集则保持安装。

## 让智能体读取自己的上一次输出

自定义智能体可以在 **Context sources**(上下文来源) 下开启 **Previous output**(上一次输出)，读取自己上一次成功的输出，包括私有的 JSON 上下文字段。见[其他设置](custom-agents.md#other-settings)。

<a id="allow-external-extensions"></a>

## 允许外部扩展

导入第三方扩展需要两处许可：在 `.env` 中设置 `ENABLE_EXTERNAL_EXTENSIONS=true`（服务器运营者的许可），以及在 **Settings → Advanced → Danger zone** 下开启 **Allow third-party extension imports**(允许导入第三方扩展)（你的同意）。之后，**Settings → Addons**(设置 → 插件) 下会出现 **External extensions**(外部扩展) 分区。操作步骤、文件格式和 **Full page access**(整页访问) 的风险，见[允许第三方导入](../extending/personal-extensions.md#allow-third-party-imports)。

## 相关指南

- [智能体：聊天中的 AI 帮手](agents-overview.md)
- [创建自定义智能体](custom-agents.md)
- [个人扩展](../extending/personal-extensions.md)
- [服务器配置参考](../CONFIGURATION.md#privileged-apis-admin_secret)
