# 服务器配置参考

本指南列出可以用环境变量修改的服务器设置。环境变量就是服务器从一个名为 `.env` 的纯文本文件里读取的设置项。Marinara 不做任何配置也能用。大多数人只在这几种情况下才需要配置：让其他设备连上来、保护共用的服务器、搬动数据文件夹、调高日志级别，或者给慢任务留出更多时间。

AI 账号、角色和聊天选项都在应用里设置。要添加 AI 账号，见[连接 AI 服务商](connections/connecting-to-a-provider.md)。

<a id="edit-the-env-file"></a>

## 编辑 .env 文件

Marinara 首次启动时会建好一个空的 `.env`。每行写成 `KEY=value`。以 `#` 开头的行是注释。

| 安装方式 | `.env` 所在位置 |
| --- | --- |
| 桌面应用 | 应用的[数据文件夹](installation/desktop-app.md#find-your-data-and-settings) |
| 从源码安装、用 Windows 安装程序安装，或在 Termux 中安装 | 项目根文件夹 |
| 官方 Docker 或 Podman 镜像 | `/app/data/.env`，和数据在同一个存储卷里 |
| Android 应用 | 没有。手机上没有这样的文件可以编辑。 |

1. 打开项目根文件夹里的 `.env.example`。它列出了每一项设置及其默认值。使用桌面应用或容器时，请阅读 [GitHub 上的 `.env.example`](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/.env.example)。
2. 把你要改的那行复制到 `.env`。
3. 修改 `=` 后面的值，然后保存文件。

```text
PORT=8080
BASIC_AUTH_USER=alice
BASIC_AUTH_PASS=correct-horse-battery-staple
```

`.env` 是数据文件，不是 shell 脚本。Marinara 不会执行值里的 `$`、`$(...)` 或其他 shell 语法。服务器启动时，如果启动脚本或桌面应用的环境里已经设置了某个值，它优先于 `.env` 里的同名条目。在服务器运行期间保存 `.env` 时，文件里的每个条目都会生效，也会盖过这样的值。[只在启动时读取](#restart-or-hot-reload)的设置则保留环境里的值。

无论用什么方式启动，服务器都会读取 `.env`。启动脚本（`start.bat`、`start.sh`、`start-termux.sh`）还会设置 `HOST=0.0.0.0`，让其他设备能连上来，并在服务器就绪后打开浏览器。`AUTO_OPEN_BROWSER=false` 可以关掉自动打开浏览器。如果只用 `pnpm start`，或者使用桌面应用，除非你设置了 `HOST`，服务器只监听这台电脑。

桌面应用会自己设定数据文件夹和 `.env` 文件，并忽略这个 `.env` 里的 `DATA_DIR` 和 `MARINARA_ENV_FILE`。要移动数据，见[移动数据文件夹](installation/desktop-app.md#move-the-data-folder)。应用的 `.env` 里的相对路径，以 `.env` 所在的文件夹为起点。

<a id="restart-or-hot-reload"></a>

## 重启还是热重载

Marinara 运行期间会监视 `.env`。大部分设置几乎立即生效，无需重启。每次变更，日志里都会出现一行 `[env-watcher]`。如果监视无法启动，服务器会改为每 30 秒检查一次文件，并在日志里说明。

如果修改没有被读到，比如从另一台机器编辑，或者编辑的是容器的绑定挂载，就设置 `MARINARA_ENV_WATCH=poll`。要关闭监视，设置 `MARINARA_ENV_WATCH=0`。这两项都是高级选项。

下面这些设置只在启动时读取。改动其中任何一项都需要重启，日志也会提醒你：

- `PORT`、`HOST`、`SSL_CERT`、`SSL_KEY`
- `DATA_DIR`、`FILE_STORAGE_DIR`、`ENCRYPTION_KEY`、`MARINARA_EAGER_STORAGE`
- `MARINARA_ENV_FILE`、`MARINARA_ENV_WATCH`、`TZ`
- `AUTO_OPEN_BROWSER`、`AUTO_CREATE_DEFAULT_CONNECTION`
- `LOG_DISABLE_REQUEST_LOGGING`、`LOG_FORMAT`
- `STORAGE_CACHE_WINDOWS_BOOT_ID`、`SHUTDOWN_WINDOWS_CONSOLE_SIGNALS`、`SHUTDOWN_FORCE_EXIT_ON_REPEAT`
- 图像、视频、立绘和 ComfyUI 的超时与轮询设置：`IMAGE_GEN_TIMEOUT_MS`、`IMAGE_GEN_MAX_RESPONSE_BYTES`、`VIDEO_GEN_TIMEOUT_MS`、`VIDEO_GEN_MAX_RESPONSE_BYTES`、`SPRITE_GENERATION_TIMEOUT_MS`、`SPRITE_ANIMATED_FFMPEG_TIMEOUT_MS`、`COMFYUI_GEN_TIMEOUT`，以及四个 `*_VIDEO_POLL_INTERVAL_MS` 设置

启动脚本会在服务器启动前读取 `AUTO_UPDATE_ENABLED`，所以改动从下次启动起生效，日志不会对此发出提醒。

访问控制设置和机密（`BASIC_AUTH_USER`、`BASIC_AUTH_PASS`、`IP_ALLOWLIST`、`ADMIN_SECRET`、`CSRF_TRUSTED_ORIGINS`）不需要重启。

<a id="access-control"></a>

## 访问控制

访问控制决定谁可以访问正在运行的服务器。分步说明和示例见[远程访问：登录与 IP 允许列表](REMOTE_ACCESS.md)。

也可以不用 `.env` 来设置登录：在已经登录的浏览器里打开 **Settings → Advanced → Access**(设置 → 高级 → 访问)，或者使用服务器日志里的一次性设置码。只有在没有设置登录、且服务器监听范围超出环回地址时，服务器才会打印这个设置码。登录保存在 `DATA_DIR/.remote-login.json` 里。在 Marinara 文件夹里运行 `node scripts/reset-login.mjs` 会删除它，并让每个浏览器退出登录。`.env` 里的登录优先。修改或移除登录需要输入当前密码。登录代理见[登录代理（转发认证）](REMOTE_ACCESS.md#login-proxies-forward-auth)。

下面会用到几个术语：

- **环回**（loopback）：运行服务器的那台电脑，地址是 `127.0.0.1` 或 `localhost`。
- **CIDR 段**：一种简写整块 IP 地址的写法，比如 `192.168.1.0/24`。
- **Basic Auth**：随每次请求发送的用户名和密码。脚本和 API 客户端使用它，浏览器则使用 `/login` 页面。它只做编码、不做加密，所以公网服务器上要配合 HTTPS 使用。

没有设置登录时，服务器只接受可信来源：环回地址、`IP_ALLOWLIST` 里的地址、Tailscale，以及同主机的 Docker 网桥流量。其他所有来访者，包括你家里的局域网，都会收到 `403 Forbidden`。要让其他设备能连上来，服务器首先必须绑定到一个可达的地址：设置 `HOST=0.0.0.0`。

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `BASIC_AUTH_USER` | 空 | 登录用户名。与 `BASIC_AUTH_PASS` 一起设置。 |
| `BASIC_AUTH_PASS` | 空 | 登录密码。任一项留空即关闭登录。 |
| `BASIC_AUTH_REALM` | `Marinara Engine` | Basic Auth 质询里的 realm 名称。 |
| `IP_ALLOWLIST` | 空 | 始终放行的 IP 或 CIDR 段，用逗号分隔。直连的环回地址始终放行。同一台机器上的反向代理则不会。 |
| `IP_ALLOWLIST_ENABLED` | `true` | 设为 `false` 可保留列表但不再执行。 |
| `ALLOW_UNAUTHENTICATED_PRIVATE_NETWORK` | `false` | 在没有设置登录时，允许私有网络免密访问。不包括 `100.64.0.0/10`，这一段由互联网服务商在不同用户之间共用。只有在你信任它时，才把它加入 `TRUSTED_PRIVATE_NETWORKS`。 |
| `ALLOW_UNAUTHENTICATED_REMOTE` | `false` | 允许任意地址免密访问，包括公网。不推荐。 |
| `TRUSTED_PRIVATE_NETWORKS` | 内置范围 | 替换默认的私有网络段。仍想保留的默认段要自己写进去。 |
| `BYPASS_AUTH_TAILSCALE` | 自动 | 留空：只有设备直连这台电脑的 Tailscale 地址时，才跳过登录。经 Tailscale Serve、Funnel 或其他代理的连接仍然需要登录。`true`：旧版行为，放行整个 `100.64.0.0/10`。`false`：执行正常访问控制。 |
| `BYPASS_AUTH_DOCKER` | 自动 | 留空：只信任检测到的容器接口及其网关，而且只在没有设置登录、`IP_ALLOWLIST` 或 `TRUSTED_AUTH_PROXY` 时才信任。`true`：用于旧版或自定义网络。`false`：执行正常访问控制。 |
| `REQUIRE_AUTH_FOR_DOCKER_PROXY` | `true` | 对代理转发的 Docker 流量要求登录或允许列表。只有在代理本身让每位访客登录时，才设为 `false`。 |
| `REQUIRE_AUTH_FOR_LOOPBACK_PROXY` | `true` | 把同一台机器上的代理或隧道转发过来的请求当作远程请求处理。代理必须添加转发请求头，例如 `X-Forwarded-For`；见[添加转发请求头](REMOTE_ACCESS.md#add-a-forwarding-header)。只有在代理本身让每位访客登录时，才设为 `false`。 |
| `TRUSTED_AUTH_PROXY` | 空 | 让每位访客登录的转发认证代理（tinyauth、Authelia、Authentik、oauth2-proxy）的 IP 或 CIDR 段。来自它的请求会跳过登录和 `IP_ALLOWLIST`。它必须保护每一条路径，而且 Marinara 不能被绕过它访问到。 |
| `TRUSTED_HOSTS` | 空 | Marinara 额外响应的公网或代理主机名，例如 `chat.example.com`。直连 IP、`localhost`、`.local`、`.home.arpa` 和单段局域网名称不用写进来也能用。`CSRF_TRUSTED_ORIGINS` 或 `CORS_ORIGINS` 里的名称同样会被接受。在 `IP_ALLOWLIST` 里、通过 Tailscale 连接，或者由 `ALLOW_UNAUTHENTICATED_PRIVATE_NETWORK` 或 `ALLOW_UNAUTHENTICATED_REMOTE` 放行的设备，如果使用的 `.local`、`.home.arpa` 或单段名称不是这台电脑自己的名称，就需要登录，除非这个名称列在这里。在 Docker 里，请列出你使用的局域网名称。 |
| `SSL_CERT` | 空 | TLS 证书的路径。与 `SSL_KEY` 一起设置，即可直接提供 HTTPS 服务。 |
| `SSL_KEY` | 空 | TLS 私钥的路径。 |
| `CSRF_TRUSTED_ORIGINS` | 空 | 额外允许保存修改的浏览器源，用于公网域名或非常规端口。字面值 `null` 会被忽略，对 Android APK 也是如此。 |

> **警告：** 在 `IP_ALLOWLIST` 里写 `0.0.0.0/0` 这样的大范围公网地址段，可能让公网客户端不用登录就进来。只列出你信任的地址。

<a id="storage"></a>

## 存储

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `DATA_DIR` | `packages/server/data` | 所有用户数据的根文件夹。Docker 镜像设为 `/app/data`。桌面应用有[自己的文件夹](data/where-data-is-stored.md#find-the-data-folder)，会忽略 `.env` 里的这一行。 |
| `FILE_STORAGE_DIR` | `DATA_DIR` 里的 `storage` | 覆盖文件存储文件夹。 |
| `ENCRYPTION_KEY` | 空 | 用来加密已保存 API 密钥的密钥。 |
| `MARINARA_MAX_RESIDENT_CHATS` | `32`；SteamOS 和 Termux 上为 `8` | 同时保留在内存里的聊天数量上限。超过上限后，最久未使用、且没有未保存的改动的那个聊天会在片刻后从内存中移出（不会从磁盘删除）。备份或搜索所有聊天后，会在空闲五分钟后释放整个聊天库占用的内存。无效文本会退回平台默认值。小于 `2` 的正数会变成 `2`。设为 `0` 则不再移出聊天，所有聊天都会保持载入状态，直到重启。 |
| `MARINARA_NODE_HEAP_MB` | 内存的一半，最多 `4096`；仅在 Node 自身的默认堆上限低于此值时采用，否则保留 Node 默认值 | 服务器的内存上限，单位为 MiB，由启动脚本从环境变量或 `.env` 里读取。若在 `NODE_OPTIONS` 里显式设置了 `--max-old-space-size`，则优先采用该设置。如果服务器仍然耗尽内存，启动脚本会用通俗的文字说明情况，并重新启动服务器；但如果内存在启动后一分钟内就耗尽了，或者这一小时内已经重启过三次，就需要自行重新启动。 |
| `MARINARA_EAGER_STORAGE` | 关闭 | 设为 `1` 会在启动时载入每一个聊天，和 2.4.5 之前一样。在体量大的档案上会占用多得多的内存。需要重启。 |

生成一个加密密钥，并把它粘贴到 `ENCRYPTION_KEY`：

```bash
openssl rand -hex 32
```

Marinara 把数据保存为普通的 JSON 文件，所以备份可以直接复制和查看。每个文件夹装了什么，见[数据保存在哪里](data/where-data-is-stored.md)。

要把数据放在网络共享上，就把 `DATA_DIR` 指向共享里的某个文件夹，并确保 Marinara 启动前共享已经连接好。见[无法访问网络文件夹或外部文件夹](TROUBLESHOOTING.md#cannot-access-a-network-or-external-folder)。

<a id="logging-levels"></a>

## 日志级别

`LOG_LEVEL` 决定服务器打印多少内容。低于所选级别的内容一律不显示。

| 级别 | 显示内容 |
| --- | --- |
| `error` | 只显示严重故障。 |
| `warn` | 错误和警告。这是默认值。 |
| `info` | 另外加上启动日志和每个请求的日志。 |
| `debug` | 全部内容，包括完整提示词和模型回复。输出量很大。 |

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `LOG_LEVEL` | `warn` | 上面所说的级别。 |
| `LOG_PRESET` | `default` | `prompt-connections` 显示的提示词和模型细节与 `debug` 相同，但会隐藏 `GET /api/chats` 这类常规请求行。 |
| `LOG_DISABLE_REQUEST_LOGGING` | `false` | `true` 会隐藏常规请求行，同时保留你设的级别。需要重启。 |
| `LOG_INLINE_MEDIA` | `short` | `short` 在调试输出中将图像等 base64 文件显示为带有类型和大小的简短标记。`full` 会完整输出，每个提示词可能占用数 MB。 |
| `LOG_FORMAT` | 自动 | `pretty` 在任何地方都打印便于阅读的行，例如要在 `docker logs` 里读 **Debug mode**(调试模式) 的提示词时。`json` 每行打印一个 JSON 对象。需要重启。 |

在终端里，服务器打印便于阅读的行。在其他地方，比如 Docker 日志里，生产环境的服务器打印 JSON 行。Termux 启动脚本会要求打印便于阅读的行。浏览器端的日志是独立的，不受 `LOG_LEVEL` 控制。

<a id="timeouts"></a>

## 超时

超时是服务器等待一个慢任务的最长时间。打开 **Settings → Advanced → Request timeouts**(设置 → 高级 → 请求超时)，即可按秒修改文本、智能体、Game 图像提示词、图像、视频、ComfyUI 和嵌入的时限。提高时限对较慢的本地后端有帮助，但不能突破服务本身设定的限制。保存需要服务器管理权限。

这些设置对所有档案生效，保存在当前 `.env` 旁边，文件名是 `.env.timeouts.json`(或 `<custom-env-path>.timeouts.json`)。它们会覆盖对应的环境变量，而不用改动 `.env`。文本、智能体、Game 图像提示词和嵌入的修改对新请求生效。媒体相关的修改和已安装的智能体包需要重启。要改回用环境变量，删除这个文件并重启。

除非变量名另有说明，取值单位都是毫秒。经过校验的聊天、智能体和 Game 图像提示词超时如果填了无效值、零、负数或超出范围的值，会记录一条警告并使用默认值。想了解视频任务，见[场景视频](media/scene-video.md)。

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `CHAT_GENERATION_TIMEOUT_MS` | `300000`(5 分钟) | Conversation(对话模式)、Roleplay(角色扮演) 和 Game 回复的首个 Token 等待时间以及分块间隔。也是那些自身没有超时设置的后台任务（Professor Mari、Noodle 刷新、Slurp 回复）的时间额度。范围 `10000`-`3600000`。不影响智能体、媒体、嵌入或工具的超时。 |
| `FALLBACK_FIRST_OUTPUT_TIMEOUT_MS` | `90000`(90 秒) | 只用于设置了 **If it fails**(失败时) 模型的模型：在输出最初几个字之前，它最多可以沉默多久。超过这个时间，就改由 **If it fails** 模型回答。模型流式输出的推理内容也算作文字。只有流式回复受这个时限约束；非流式回复仍使用普通的超时。范围 `10000`-`3600000`。没有设置 **If it fails** 模型的模型仍使用 `CHAT_GENERATION_TIMEOUT_MS`。 |
| `AGENT_CALL_TIMEOUT_MS` | `300000`(5 分钟) | 单次智能体模型调用开始前或进行中允许的最长无数据时间，也适用于可下载的智能体。收到数据会重新计时。范围 `10000`-`3600000`。Illustrator 至少保留其内置的 30 分钟无数据时限。 |
| `GAME_DYNAMIC_IMAGE_PROMPT_TIMEOUT_MS` | `45000`(45 秒) | 把 Game 场景转换成图像提示词的那次模型调用的总时长上限。范围 `10000`-`3600000`。 |
| `EMBEDDING_TIMEOUT_MS` | `300000`(5 分钟) | 单次嵌入请求允许的时间。 |
| `IMAGE_GEN_TIMEOUT_MS` | `1800000`(30 分钟) | 单次图像生成请求允许的时间。 |
| `IMAGE_GEN_MAX_RESPONSE_BYTES` | `31457280`(30 MiB) | 可接受的最大图像响应。本地 ComfyUI 嵌入大量元数据时调高它。 |
| `VIDEO_GEN_TIMEOUT_MS` | `1800000`(30 分钟) | 单次场景视频请求允许的时间，包括 ComfyUI 视频工作流。 |
| `VIDEO_GEN_MAX_RESPONSE_BYTES` | `167772160`(160 MiB) | 可接受的最大场景视频下载。 |
| `COMFYUI_GEN_TIMEOUT` | `2400`(40 分钟，单位为秒) | 单个 ComfyUI 图像工作流排队之后允许的时间。 |
| `SPRITE_GENERATION_TIMEOUT_MS` | `IMAGE_GEN_TIMEOUT_MS` | 单个 AI 立绘任务允许的时间。 |
| `CUSTOM_TOOL_TIMEOUT_MS` | `60000`(1 分钟) | 单次自定义工具调用允许的时间。 |
| `MAX_TOOL_ROUNDS` | `100` | 模型必须作答之前最多允许的工具调用轮数。Game 的一个回合最多 4 轮，智能体最多 16 轮，世界书回填最多 64 轮；此值更低时以此值为准。 |

## 高权限 API(ADMIN_SECRET)

备份、清空数据、应用更新和安装主题这类具有破坏性或风险较高的操作，在常规访问检查之外还需要一个额外的密钥。可以在服务器所在的电脑上，到 **Settings → Advanced → Admin Access**(设置 → 高级 → 管理员访问) 里生成一个（见 [Admin Access](REMOTE_ACCESS.md#admin-access-and-privileged-actions)），也可以在服务器上设一个长且随机的值：

```text
ADMIN_SECRET=replace-this-with-a-long-random-secret
```

在服务器所在的电脑上，这些操作通常不用密钥也能完成。这台电脑上的代理或隧道转发过来的请求算作远程请求，除非设置了 `REQUIRE_AUTH_FOR_LOOPBACK_PROXY=false`。从其他设备直接发出的请求需要密钥。把同一个值粘贴到 **Settings → Advanced → Admin Access**，应用就会替你带上它。`.env` 里的 `ADMIN_SECRET` 优先于在应用里生成的密钥。如果没有管理员密钥，那么除服务器本机外，任何设备执行高权限操作都会失败，错误提示会让你设置一个。已安装的智能体在任何用登录信息登录过的设备上都能使用；安装、更新和移除智能体则需要密钥。

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `ADMIN_SECRET` | 空 | 远程设备执行高权限操作时使用的密钥。 |
| `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK` | `false` | 设为 `true` 时，服务器本机也要求提供密钥。这台电脑上的反向代理或隧道公开 Marinara 时，请设为 `true`。 |
| `UPDATES_APPLY_ENABLED` | `false` | 允许在浏览器里应用同一发布通道内的更新（**Apply Update**(应用更新)）。在服务器本机的浏览器里切换发布通道不需要它。仅适用于基于 Git 的安装。 |
| `UPDATES_APPLY_DISABLED` | 未设置 | 拒绝所有服务端的更新应用，包括切换发布通道。优先级高于 `UPDATES_APPLY_ENABLED`。dev 和 e2e 启动脚本会设上它。 |
| `UPDATES_ALLOW_REMOTE_APPLY` | `false` | 允许远程设备在提供有效密钥的前提下应用更新。 |
| `HAPTICS_ALLOW_REMOTE` | `false` | 允许远程设备在提供有效密钥的前提下执行触感设备操作。 |
| `CUSTOM_TOOL_SCRIPT_ENABLED` | `false` | 启用自定义脚本工具。工具来源不可信或是导入来的，就保持关闭。如果手机应用直接在手机上运行 Marinara，请改用 **Settings → Advanced → Custom Script Tools**(设置 → 高级 → 自定义脚本工具) 中的 **Run custom script tools**(运行自定义脚本工具)。 |
| `MARI_DB_ALLOW_UNSAFE_TRANSFORMS` | `false` | 允许 Professor Mari 的数据库转换脚本在没有操作系统沙箱的主机上运行（沙箱指 macOS Seatbelt 或 Linux Bubblewrap，存在时会自动使用）。除非你审查过脚本，否则保持关闭。 |
| `ENABLE_CUSTOM_AGENT_REPOS` | `false` | 在 Agent Organizer(智能体管理器) 里启用手动的 GitHub 智能体仓库预览与同步。见[自定义智能体仓库](#custom-agent-repositories)。 |
| `ENABLE_EXTERNAL_EXTENSIONS` | `false` | 第三方扩展导入两道关中的第一道。见[外部扩展](#external-extensions)。 |
| `IMPORT_ALLOWED_ROOTS` | 空 | 批量导入无需文件选择器授权即可读取的文件夹。 |
| `PROFILE_EXPORT_JSON_LIMIT_BYTES` | `268435456`(256 MiB) | 服务器构建单个 JSON 档案导出文件的大小上限。 |

## 本地地址放行开关

默认情况下，发往 AI 服务、图像服务和 webhook 的出站请求会拒绝私有或本地地址。这样可以挡住 SSRF(服务端请求伪造)，也就是诱骗请求访问内部地址。环回地址上的模型服务器仍然可用。只打开你需要的那一个开关，用于私有网络里另一台机器上的自建服务。

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `PROVIDER_LOCAL_URLS_ENABLED` | `false` | 允许 AI 服务的 URL 访问私有或局域网地址。Android 上默认开启。 |
| `IMAGE_LOCAL_URLS_ENABLED` | `false` | 允许图像服务的 URL 访问私有或局域网地址。私有的结果 URL 仍然必须与该服务的源完全一致。 |
| `TTS_LOCAL_URLS_ENABLED` | `false` | 允许语音合成 URL 访问私有或局域网地址。PocketTTS 和 OpenAI 兼容的语音地址不开这个开关也能用。 |
| `STT_LOCAL_URLS_ENABLED` | `false` | 允许 Speech to text(语音识别) 服务器 URL 访问私有或局域网地址。同一台机器上的服务器不开这个开关也能用。 |
| `DEEPLX_LOCAL_URLS_ENABLED` | `false` | 允许 DeepLX 翻译 URL 访问私有或局域网地址。 |
| `WEBHOOK_LOCAL_URLS_ENABLED` | `false` | 允许自定义工具的 webhook 访问私有或局域网地址。 |

要连接本地或自建模型，见[连接本地或自托管模型](connections/local-self-hosted.md)。

<a id="feature-switches"></a>

## 功能开关

重试失败的服务商调用、固定世界书组选择等可选的服务器行为，位于 **Settings → Advanced → Features**(设置 → 高级 → 功能)。它们默认全部关闭。少数开关有对应的环境变量，设置了变量时，变量优先于开关。见[功能开关](configuration/features.md)。

<a id="marinara-notices"></a>

## Marinara 通知

通知是维护者发出的简短警告，例如安全问题，或你的版本需要手动完成的步骤。它们以横幅形式显示。

- 启动时以及之后每小时，服务器会从 Marinara Engine 仓库的 `notices` 分支下载一个小文件 `notices.json`。它只保留指明你的版本的通知。你的浏览器会在页面加载时向你自己的服务器请求一次通知，之后每小时请求一次。
- 如果下载失败，服务器会保留已有的通知，启动也不会被延迟。
- 这个请求不会发送任何关于你、你的聊天或你的设置的数据。只有维护者能修改 `notices` 分支，每次修改都要经过审查。
- 通知只是纯文本，并有大小限制。只有指向 `https://github.com/Pasta-Devs/` 的链接才会保留。通知不能安装、运行或更改任何东西。
- 只有你能看到通知：在服务器所在的电脑上、从 `IP_ALLOWLIST` 中的地址访问，或登录之后。其他访问者得到的是空列表。

要关闭通知，设置 `MARINARA_NOTICES_ENABLED=false`。如果手机应用直接在手机上运行 Marinara，请改为在 **Settings → Advanced → Background Requests**(设置 → 高级 → 后台请求) 中关闭 **Marinara notices**(Marinara 通知)。

> **警告：** 关闭通知后，Marinara 就无法告诉你安全修复或必需的步骤。请自己关注 [GitHub 发布页](https://github.com/Pasta-Devs/Marinara-Engine/releases)。

Fork 可以让 `MARINARA_NOTICES_URL` 指向自己的文件。

为了找到通知服务器，以及开启[出站代理](#outbound-http-proxy)时的那个代理，Marinara 会读取 hosts 文件，并直接向 DNS 服务器查询。只有你的本地网络才能识别的名称都不能用，例如 `.local` 名称，以及除 `localhost` 外不带域名的单段名称。在 Termux 上，DNS 服务器就是 `$PREFIX/etc/resolv.conf` 里列出的那些：除非你修改这个文件，否则就是 Google 的 `8.8.8.8` 和 `8.8.4.4`。

<a id="background-model-list-refresh"></a>

## 在后台刷新模型列表

服务器启动约 1 分钟后开始刷新 Marinara 为在线服务保存的模型列表，之后每天刷新一次。服务器会跳过等待审核的连接和已停用账号下的连接。服务器也会跳过标记为本地的端点，以及根据地址识别出的本地端点，例如使用 `localhost` 或私有 IP 地址的端点。

服务器会跳过过去 12 小时内获取的列表。多个模型共用同一份列表时，只刷新一次。如果刷新失败，服务器会等 1 天再重试该列表。如果连续失败，等待时间每次翻倍，最长为 1 周。

要关闭后台刷新，请设置 `MODEL_CATALOG_REFRESH=false` 并重启服务器。值必须与 `false` 完全一致。如果手机应用直接在手机上运行 Marinara，请改为在 **Settings → Advanced → Background Requests** 中关闭 **Background model list refresh**(后台刷新模型列表)，然后关闭应用并重新打开。关闭后台刷新后，你仍然可以在 **Connections**(连接) 中点击 **Refresh model list**(刷新模型列表) 手动刷新列表。

<a id="optional-multiplayer"></a>

## 可选多人模式

和朋友一起开始新的 Conversation、Roleplay 或 Game Mode 会话。每个人都运行自己的 Marinara，只有房主需要用 AI 账号生成回复。你可以沿用已有聊天的设置，其中的消息、笔记和记忆仍然保密。

> **警告：** 只和你信任的人一起玩。房主能看到你的网络地址，也能保留你分享的内容，并将其发送给自己使用的 AI 服务。不要分享登录信息、API 密钥或个人信息，也不要安装房主提供的文件、扩展或客户端。

### 开启多人模式

1. 在每位玩家的 Marinara `.env` 文件中设置 `MULTIPLAYER_ENABLED=true`。值必须写成 `true`。
2. 每位玩家都要重启 Marinara。
3. 打开 **Settings → Advanced → Multiplayer**(设置 → 高级 → 多人模式)。阅读警告，然后选择 **Enable multiplayer**(启用多人模式)。

多人模式默认关闭。完成以上步骤后，你就能使用多人模式的控件。只有在你创建或加入房间时才会建立连接。

<a id="prepare-the-hosts-https-address"></a>

### 准备房主的 HTTPS 地址

选择访客的 Engine 能访问的主机名，另选一个端口供房间使用，例如 `7861`。在防火墙中允许玩家访问该端口。不要公开 Marinara 的常规端口。Marinara 不会替你转发端口。

房主需要为这个主机名申请证书，签发机构必须受访客的 Engine 信任。如果现有的 `SSL_CERT` 和 `SSL_KEY` 已满足这两个条件，请跳到[创建房间](#host-a-room)。

以 Tailscale 为例，把所有运行 Marinara 的电脑连到同一个 Tailscale 专用网络。在 [Tailscale 的 DNS 设置](https://tailscale.com/docs/how-to/set-up-https-certificates)中启用 MagicDNS 和 HTTPS。签发证书时，房主设备的完整名称会出现在公开日志中。

1. 在房主电脑上的私密文件夹中打开终端。把 `host.example.ts.net` 换成房主设备的完整 Tailscale 名称，然后运行[签发证书的命令](https://tailscale.com/docs/reference/tailscale-cli#cert)。

   ```bash
   tailscale cert --cert-file=room.crt --key-file=room.key host.example.ts.net
   ```

2. 在房主的 `.env` 文件中设置这两个路径。把示例换成实际文件的完整路径。私钥只保存在房主的电脑上。

   ```text
   MULTIPLAYER_SSL_CERT=/path/to/room.crt
   MULTIPLAYER_SSL_KEY=/path/to/room.key
   ```

3. 重启房主的 Marinara。房间地址要使用同一个完整名称，例如 `https://host.example.ts.net:7861`。

这两项设置只对房间生效。请在证书到期前续期。证书变更后，重启 Marinara 并发送新邀请。

<a id="host-a-room"></a>

### 创建房间

1. 选择 **Create shared session**(创建共享会话) 或 **Play together**(一起玩)。检查设置、你的显示名称和准备分享的用户角色文本。
2. 在 **Your multiplayer HTTPS address**(你的多人模式 HTTPS 地址) 中填写地址，另设一个房间密码。密码至少要有 12 个字符，开头和结尾的空格不计入长度。
3. 选择 **Start hosting**(开始主持)。这会打开房间端口。
4. 打开 **Players**(玩家)，选择 **Copy invite code**(复制邀请码)。把邀请码发给访客，密码另发。
5. 在 **Players** 中逐一查看申请。检查玩家的角色，选择 **Approve**(批准) 后，对方就能看到房间的聊天记录。

邀请在 30 分钟后过期。选择 **Replace invitation**(替换邀请) 或 **Revoke invitation**(撤销邀请) 后，新访客就无法使用旧码加入了。要断开已获准加入的访客的连接，请选择 **Remove player**(移除玩家)。访客会话最长持续 12 小时。

### 加入房间

1. 在你自己的 Marinara 中打开 **Join session**(加入会话)。把邀请码粘贴到 **Invite code**(邀请码) 中，选择 **Review invitation**(查看邀请)。
2. 核对房间名称。通过可信渠道与房主核对 **Host fingerprint**(主持人指纹)。Marinara 会在发送密码前检查证书链、主机名和指纹。
3. 输入房间密码，检查准备分享的显示名称和用户角色文本。
4. 选择 **Request to join**(请求加入)。房主批准后，你就能进入房间。

如果邀请无法使用，请检查[房间地址和证书](TROUBLESHOOTING.md#multiplayer-connection-or-turn-problems)。Android 原生应用无法以访客身份加入。

### 组队玩 Game Mode

1. 如果你是房主，请在 **Players** 中查看队伍，然后选择 **Start game**(开始游戏)。可以不添加 AI 同伴。
2. 如果你是访客，请打开 **Game status**(游戏状态) 查看自己的角色、背包、队伍任务和已发现的地点。选择物品、能力、目的地或建议的行动，即可将其加入草稿。在空白草稿中选择 **Roll dice**(掷骰)，可以插入一次可编辑的掷骰。
3. 提交前，打开 **Character**(角色) 编辑 **Character sheet**(人物卡) 或管理 **Your bag**(你的背包)。详见[管理你的角色](#manage-your-character)。
4. 选择 **Submit action**(提交行动) 或 **Pass**(跳过)。房主也可以在 **Game screen**(游戏界面) 中操作。队伍还在做决定时，可以用 **Edit action**(编辑行动) 修改自己的行动。

所有人就绪后，游戏主持人（GM）会结算这一轮。新玩家和用户角色的变更从下一轮生效。有人断线时，房主可以等待，替该玩家选择 **Record pass**(记录跳过)，或选择 **Remove player**。

房主控制自动回复，也可以选择 **Pause session**(暂停会话) 和 **Resume session**(恢复会话)。每次开房默认最多生成 100 个回合的回复。群组的一个回合或一次游戏设置可能会多次调用模型。

访客选择 **Leave**(离开) 即可断开连接。房主选择 **Stop hosting**(停止主持) 会为所有人关闭房间。关闭多人模式或重启自己的 Engine 都会断开当前连接。重启后 Marinara 不会自动重连。

Conversation 的日程由房主运行。部分命令和工具只能在本地使用。完整列表见[多人模式兼容性](development/multiplayer.md#command-and-feature-compatibility)。

<a id="manage-your-character"></a>

#### 管理你的角色

作为访客，你可以在回合之间、队伍决定下一步行动时进行修改。提交或跳过后，请等到下一轮。战斗中请使用战斗控件。

- 在 **Character sheet** 中修改描述、职业、能力、长处或弱点，然后选择 **Save sheet**(保存人物卡)。修改只影响本局游戏中的角色。
- 在 **Character progression**(角色成长) 中选择字段和对应的值，然后选择 **Apply change**(应用更改)。可选项取决于规则集和角色等级。
- 在 **Your bag** 中选择物品。你可以重命名物品或拆分一叠物品。要赠送普通物品，请设置 **Quantity**(数量)，选择玩家，再选择 **Give**(赠送)。要赠送装备，请先卸下并解除绑定，然后选择玩家和 **Offer**(提出赠送)。
- 有人提出赠送装备时，请选择 **Accept gear**(接受装备) 或 **Decline**(拒绝)。即使物品看起来无害，接过时也可能受到伤害。只要有一方提交或跳过，赠送提议就会失效。
- 游戏规则决定你可以装备、绑定或启用哪些物品。这些操作不会结束你的回合。
- **Use and submit turn**(使用并提交回合) 会立即消耗物品或一次使用次数，并把结果告诉 GM。此后你无法编辑这次行动。如果想先描述行动，请在 **Game status** 中选择物品。

#### 一起移动和战斗

- 在 **Game status** 中打开 **Party map**(队伍地图)，选择一个已发现的地点。草稿中会加入前往该地的提议。这一轮结束时，GM 决定队伍去哪里。
- 战斗中，请等到自己角色的回合再行动。选择行动，按提示选择目标或格子。如果你断线了，房主可以接手。重新加入后，请先确认轮到谁再行动。
- 打开 **Party minigames**(队伍小游戏)，玩 **Match the runes**(符文配对) 或 **Pick the lock**(开锁)。同一轮中每个人面对的挑战都一样。遇到 **Quick-time event**(限时事件) 时，准备好后再启动计时器。选择 **Submit result as my action**(将结果作为我的行动提交) 把结果发给 GM。这会用掉你的回合。

<a id="share-a-scene"></a>

### 分享场景

1. 在房间里打开 **Shared scene**(共享场景)。如果要允许玩家分享预览，房主需选择 **Allow guests to replace the shared scene**(允许访客替换共享场景)。
2. 选择不超过 24 MB 的图片或音频文件。房主也可以选视频。分享前请检查预览。音频最长 5 秒，视频只循环播放前 3 秒，且不带声音。
3. 选择 **Share with everyone**(与所有人分享)。房间里的所有人，包括后来加入的玩家，都能打开预览。选择 **Play**(播放) 收听音频或开始循环播放。
4. 发送者或房主选择 **Clear for everyone**(为所有人清除) 即可移除预览。

原文件留在你的设备上。房主的 Engine 只保留一份预览，直到有人替换或清除它，或房主停止主持。Marinara 不会把预览写入聊天记录或发给 AI。

## 智能体与扩展

可选的官方智能体在应用里安装：**Agents → Agent Organizer**(智能体 → 智能体管理器)。Marinara 会挑选 [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents) 中与其大版本对应的目录。

- **更新：** Marinara 下载已安装包的新版本之前会先询问。**Not now**(暂不更新) 会保留当前版本，Agent Organizer 里的 **Update**(更新) 也会一直留着。全新安装没有任何包。
- **包存放位置：** `DATA_DIR/capability-packages`。Docker 卷、自定义数据文件夹、备份和常规升级都会保留它们。桌面端、Docker 和 Termux 都是如此。iOS 和其他浏览器使用其宿主服务器上的包。
- **磁盘占用：** Marinara 为每个包保留当前版本和上一个版本，并删除更旧的版本以及 `DATA_DIR/capability-runtime-snapshots` 里的临时副本。包数据永远不会被删除。
- **离线：** 连不上 GitHub、拒绝了某次更新或校验失败时，已安装的包会继续以当前版本工作。

### 导入自定义智能体

外部智能体文件、文件夹和仓库是锁住的。要放开，在 **Settings → Advanced → Danger Zone**(设置 → 高级 → 危险区域) 里打开 **Allow custom Agent imports**(允许导入自定义智能体)。这不需要环境变量。打开之前，导入控件一直是灰的。

每次导入都会先展示该智能体请求的能力。权限需要明确批准。打包的函数和工具选择不会导入，生成的 CSS 会经过净化，执行结果的动作也会和已批准的能力逐一核对。关掉这道开关，导入的智能体就会停止运行。在 Marinara 里创建的智能体和官方包不受影响。

<a id="custom-agent-repositories"></a>

### 自定义智能体仓库

仓库默认关闭，因为其中的提示词和工具未经审核。设置 `ENABLE_CUSTOM_AGENT_REPOS=true`，打开 **Allow custom Agent imports**，然后打开 **Agents → Agent Organizer → Custom Sources**(智能体 → 智能体管理器 → 自定义来源) 预览一个公开的 GitHub 仓库。添加来源和之后应用变更都需要确认。同步是手动的，Marinara 绝不会在后台克隆或轮询仓库。只接受 GitHub 仓库根地址。

仓库可以发布智能体、Game Mode(游戏模式) 规则集，或两者都发布。在仓库根目录下：

- `agents.json` 是一个数组，格式与可下载智能体相同：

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

- `rulesets` 文件夹里每个 `.json` 文件放一个规则集，最多 32 个文件，每个不超过 512 KB。只读取直接放在里面的文件。预览会列出每个规则集的名称、版本和覆盖范围。规则集的 Game Master 文本会在每个使用它的游戏中发送给模型，所以只安装你信任的人发布的规则集。

导入的规则集以仓库所有者命名，例如 `alice/my-5e`，因此永远不会占用官方名称。每个版本都会保留，游戏始终使用开始时的那个确切版本。如果同一版本再次传来但内容不同，Marinara 会保留已安装的那份，并提示你请作者提高版本号。Marinara 读不了的文件会列出原因并跳过。

同步时，远程的提示词、设置和工具值会替换预览中显示的那些由仓库管理的值。你的账号和图片选择保留在本地。如果某个智能体在上游消失，它会作为普通的本地智能体保留下来，只失去仓库关联。删除来源也是一样，它提供的规则集仍保持安装。

自定义智能体还可以在 Context Sources(上下文来源) 下打开 **Previous output**(上次输出)，读取自己最近一次成功的输出。使用 **JSON context output**(JSON 上下文输出) 时，返回 `{"text":"main prompt content","agent-context":"private continuation context"}`。只有 `text` 会进入主提示词。**Hide output as spoilers**(将输出折叠为剧透) 会让已保存的输出保持折叠。重新生成会排除被替换的轮次，已删除的消息和未选中的备选回复都不能提供上下文。

<a id="external-extensions"></a>

### 外部扩展

导入第三方扩展需要两道授权。环境变量代表服务器管理者的许可。Danger Zone 里的开关代表用户的同意。

1. 在 `.env` 里设置 `ENABLE_EXTERNAL_EXTENSIONS=true`。
2. 打开 **Settings → Advanced → Danger Zone**，滚动到数据删除控件下方，读完警告，打开 **Allow third-party extension imports**(允许导入第三方扩展)。

之后，**External Extensions**(外部扩展) 一节会出现在 **Settings → Addons**(设置 → 插件) 下。任何一道关上，外部记录都会停用，其代码也会停止运行。手动存入的、遗留的、随档案导入的以及来源不明的记录一律算作外部记录，所以把文件丢进某个文件夹绕不过这两道关。Professor Mari 起草的扩展两道关都不需要。它们创建出来就是禁用状态，并且需要批准其确切的代码哈希。

沙箱化的浏览器扩展是默认形态。有些较老的包会显示 **Full page access**(整页访问)，因为它们需要 Marinara 的页面。这种模式会把批准过的代码运行在 Marinara 页面内部，能够访问页面内容、浏览器存储、网络 API 和你的会话。它只适用于两道关都打开的 External Extensions，而且还要单独确认一次警告。禁用它之后请刷新页面。

## 环境变量完整参考

前面的表格已经覆盖了访问控制、存储、日志、超时、高权限操作和本地地址放行开关。其余设置都在这里。

### 服务器与启动

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `PORT` | `7860` | 服务器监听的端口。Android、Docker 和 Termux 上保持同一个值。 |
| `HOST` | `127.0.0.1`(启动脚本和 Docker 镜像里是 `0.0.0.0`) | 要绑定的网络接口。局域网访问用 `0.0.0.0`。默认的 Compose 文件只把 Docker 端口发布到 `127.0.0.1`。 |
| `MARINARA_ANDROID_SECRET` | 空 | APK 管理的 Termux 安装使用的内部密钥。Termux APK 会生成它，Termux 启动脚本会导出它。绝不要让用户去设置。必须正好是 64 个十六进制字符。非空值无效时，设备本地请求会以 HTTP 503 失败。 |
| `MARINARA_ANDROID_SECRET_FILE` | `~/.marinara-engine/android-secret` | Termux 启动脚本和本地 `mari` 命令使用的密钥文件。由 APK 和启动脚本管理。 |
| `AUTO_OPEN_BROWSER` | `true` | 启动脚本是否打开应用 URL。设为 `false` 即可关闭。APK 管理的安装会关闭它。 |
| `AUTO_UPDATE_ENABLED` | `true` | 基于 Git 的启动脚本是否在启动前拉取并应用更新。设为 `false` 从下次启动起不再自动更新。启动脚本仍会只读地检查有没有更新的正式版本，并打印一条提醒。`--skip-update` 让本次启动跳过这两项检查。 |
| `MARINARA_NOTICES_ENABLED` | `true` | 服务器是否获取维护者通知。见 [Marinara 通知](#marinara-notices)。 |
| `MARINARA_NOTICES_URL` | `notices` 分支上的 `notices.json` | 覆盖通知文件，用于 fork 和镜像。该文件的验证方式相同，指向 `https://github.com/Pasta-Devs/` 之外的链接会被丢弃。该 URL 的主机必须能在 hosts 文件或 DNS 中找到。见 [Marinara 通知](#marinara-notices)。 |
| `MODEL_CATALOG_REFRESH` | `true` | 服务器是否在后台刷新已保存的模型列表。见 [在后台刷新模型列表](#background-model-list-refresh)。 |
| `MARINARA_ENV_FILE` | 项目根目录的 `.env` | 覆盖 `.env` 文件的路径。要在启动前设置。 |
| `MARINARA_MEDIA_GENERATION_CONCURRENCY` | `4` | 整个服务器同时进行的图像或视频请求上限。本地 ComfyUI 或 SwarmUI 显存不足时，降到 1-2。`0` 取消这个上限。无效值会被忽略，并记录一条警告。批量任务永远不会占用最后一个名额。这个上限叠加在 **Queue media generation requests**(媒体生成请求排队) 之上（位于 **Settings → Generations → Overall Generations**(设置 → 生成 → 总体生成)，默认开启），后者会按账号排队图像和视频任务。 |
| `MARINARA_MEDIA_GENERATION_WAIT_TIMEOUT_MS` | `600000`(10 分钟) | 请求在失败之前等待空闲名额的最长时间。`0` 表示一直等待。 |
| `MARINARA_SHARED_GPU_HOSTS` | 空 | 以逗号分隔的 `host:port` 列表，用于本地模型与本地图像或视频后端共享同一块 GPU 的情况，例如 llama-swap。发往列表中主机的文本和媒体请求会轮流执行，这样图片不会一直排在聊天回复后面。图片或片段最多等待 `MARINARA_MEDIA_GENERATION_WAIT_TIMEOUT_MS`。嵌入请求不会被阻塞。无需重启，对新请求生效。 |
| `MARINARA_ENV_WATCH` | `1` | `.env` 的监视方式。默认：使用变更事件（约 250 ms 防抖），并以 30 秒检查作为后备。`poll`：始终使用 30 秒检查。`0`：关闭。见[重启还是热重载](#restart-or-hot-reload)。 |
| `TZ` | 系统默认 | 服务器任务使用的宿主机后备时区，例如 `Europe/Warsaw`。不设或留空即使用宿主机时区。对日程而言，已保存的 Conversation **Schedule timezone**(日程时区) 优先。 |
| `CORS_ORIGINS` | 空 | 允许发起跨源请求的、其他地址上的浏览器源。Marinara 自己的页面和 Vite 开发服务器不需要列出。在由 APK 管理的 Android 安装上，手机本身提供的页面永远不会被允许。 |
| `AUTO_CREATE_DEFAULT_CONNECTION` | `true` | 遗留开关。当前版本不再内置任何入门密钥，所以它什么也不会创建。请在应用里自行添加账号。 |

**Schedule timezone** 默认使用你设备的时区。你可以在 Conversation 的设置流程中、Conversation 的 Chat Settings(聊天设置) 里，或者角色日程编辑器里修改它。它是一项全局设置，所有 Conversation 聊天共用，并会同步到同一服务器上的其他客户端。

### 媒体与立绘工具

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `FFMPEG_PATH` | 空 | `ffmpeg` 的路径，用于生成动态表情 GIF。未设置时回退到 PATH 里的 `ffmpeg`。 |
| `SPRITE_ANIMATED_FFMPEG_TIMEOUT_MS` | `180000`(3 分钟) | 转换单个动态表情片段允许的时间。 |
| `SPRITE_BACKGROUND_REMOVAL_ENGINE` | `auto` | `auto` 先尝试内置清理，再用可选的 AI 工具。`builtin` 只用内置清理。`backgroundremover` 强制使用 AI 工具。 |
| `BACKGROUNDREMOVER_AUTO_INSTALL` | `false` | 设为 `true` 时，启动时安装可选的 AI 背景移除工具。 |
| `BACKGROUNDREMOVER_COMMAND` | 空 | 系统里 `backgroundremover` 程序的路径。 |
| `BACKGROUNDREMOVER_PYTHON` | 空 | 安装了 `backgroundremover` 的 Python 的路径。 |
| `BACKGROUNDREMOVER_TIMEOUT_MS` | `600000`(10 分钟) | 单次 AI 背景移除调用允许的时间。 |

### 场景视频服务商

视频账号在应用里设置。下面这些设置只用来微调任务。取值单位都是毫秒。

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `GOOGLE_VEO_VIDEO_POLL_INTERVAL_MS` | `10000` | 服务器多久查询一次 Google Veo 任务。 |
| `XAI_VIDEO_POLL_INTERVAL_MS` | `5000` | 多久查询一次 xAI Imagine 任务。 |
| `OPENROUTER_VIDEO_POLL_INTERVAL_MS` | `10000` | 多久查询一次 OpenRouter 视频任务。 |
| `SEEDANCE_VIDEO_POLL_INTERVAL_MS` | `10000` | 多久查询一次 Seedance 任务。 |
| `VIDEO_REFERENCE_PUBLIC_BASE_URL` | 空 | 本服务器的公网 HTTPS 地址，供必须按 URL 拉取参考图的服务使用。 |

<a id="lorebooks"></a>

### 世界书

这里的设置默认全部关闭。`LOREBOOK_STABLE_GROUP_WINNERS` 和 `LOREBOOK_COMPACT_STORED_SCANS` 在 `.env` 变更后的下一次生成时生效，`LOREBOOK_NEW_BOOK_VECTORS` 则从下一本新建世界书开始生效。设置了 `LOREBOOK_STABLE_GROUP_WINNERS` 或 `LOREBOOK_NEW_BOOK_VECTORS` 时，它优先于 **Settings → Advanced → Features** 中对应的开关（**Stable lorebook picks**(稳定的世界书抽选) 或 **Vectors on for new lorebooks**(新世界书默认开启向量)）。否则由开关决定。见[功能开关](configuration/features.md)。

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `LOREBOOK_STABLE_GROUP_WINNERS` | `false` | 只要候选不变，就在每个聊天中保留同一个包含组胜出条目，而不是每次生成重新抽选。这能让提示词开头保持稳定，便于服务商缓存提示词。 |
| `LOREBOOK_NEW_BOOK_VECTORS` | `false` | 新世界书默认开启 **Vectors**(向量)，让条目可以立即向量化并按含义查找。适用于在应用里创建的世界书、导入时没有自带设置的世界书，以及 Game Mode 和 Lorebook Keeper 创建的世界书。Professor Mari 创建的世界书本来就默认开启 **Vectors**。已有世界书保留各自的设置。 |
| `LOREBOOK_COMPACT_STORED_SCANS` | `false` | 只在最新的助手或旁白消息上保存激活条目的完整文本。旧消息保留条目 ID、关键词和评分。这能让带大型世界书的聊天小得多。如果删除了较新的消息，Active Context 和智能体重试会为再次成为最新的那条消息显示条目当前的文本。 |

`scripts/compact-lorebook-scans.mjs` 会把同样的规则应用到较早的聊天。先停止服务器。不传入 `--apply` 时它只是试运行，写入前会备份两个消息表。

<a id="robustness"></a>

### 稳健性

这里的设置默认关闭，保持原有行为，只有 `STORAGE_YIELDING_SERIALIZE` 默认开启。`STORAGE_CACHE_WINDOWS_BOOT_ID`、`SHUTDOWN_WINDOWS_CONSOLE_SIGNALS` 和 `SHUTDOWN_FORCE_EXIT_ON_REPEAT` 需要重启。其余各项在 `.env` 变更后生效。设置了 `PROVIDER_RETRY_TRANSIENT_ERRORS` 时，它优先于 **Settings → Advanced → Features** 中的 **Retry failed provider calls**(重试失败的服务商调用) 开关。否则由开关决定。

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `PROVIDER_RETRY_TRANSIENT_ERRORS` | `false` | 连接被拒绝或不可达，或者遇到 502 或 503 时，最多重试两次，每次最多等 5 秒，而且只在任何文本到达你之前重试。504 和中断的连接绝不重试。账号设有后备时不使用此机制，而是立即尝试后备。缓慢失败的主机可能让错误晚约 20 秒才显示。 |
| `STORAGE_SKIP_UNCHANGED_WRITES` | `false` | 如果聊天文件或 `manifest.json` 的内容与本服务器上次写入的相同，且磁盘上的文件未变，保存时就跳过重写。刚从 `.bak` 恢复的文件始终会重写。 |
| `STORAGE_YIELDING_SERIALIZE` | `true` | 分成短时间片准备和写入大型聊天文件，保存很长的聊天时不会让其他请求停顿。写入的字节相同。设为 `false` 时，每个文件会像 2026-12 之前一样一次写完。 |
| `STORAGE_CACHE_WINDOWS_BOOT_ID` | `false` | 仅限 Windows。把存储锁每次启动都要执行的系统启动时间检查（约 1.5 到 2 秒的 PowerShell）记在 `DATA_DIR` 里的 `.writer-boot-id.json` 中，直到下次重启系统。 |
| `SHUTDOWN_WINDOWS_CONSOLE_SIGNALS` | `false` | 仅限 Windows。<kbd>Ctrl</kbd>+<kbd>Break</kbd> 和关闭控制台也会正常停止服务器，并写入待保存的内容。关闭控制台时期限更短，以适应 Windows 允许的约 5 秒。 |
| `SHUTDOWN_FORCE_EXIT_ON_REPEAT` | `false` | 第一次按下后超过 1.5 秒再按 <kbd>Ctrl</kbd>+<kbd>C</kbd> 或 <kbd>Ctrl</kbd>+<kbd>Break</kbd>，会立即终止服务器。尚未写入的保存可能丢失。不开启时，重复按键会被忽略，适用 8 秒的关闭期限。 |
| `SHUTDOWN_EARLY_FLUSH` | `false` | 收到停止信号时就开始写入待保存的内容，此时连接可能仍在关闭。Advanced Settings 里的重启不使用它。 |
| `SHUTDOWN_RUNTIME_STOP_BUDGET_MS` | `0` | 停止信号在关闭存储之前等待后台运行时（包、扩展、内置模型）的时长。`0` 会等待全部结束。最大 `2500`，确保存储在 8 秒期限内关闭。Advanced Settings 里的重启仍会等待全部结束。 |

<a id="integrations-and-extras"></a>

### 集成与其他

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `CLAUDE_SUBSCRIPTION_DOWNLOAD_CLI` | `true` | 是否允许 Marinara 为 **Claude (Subscription)** 账号下载自己的 Claude Code。只有在 Marinara 没有自带版本（例如桌面应用），而这台电脑上也没有足够新的 Claude Code 时才会下载。下载在你第一次测试这个账号或用它发送消息时开始。设为 `false` 则从不下载，需要你自己安装 Claude Code。 |
| `CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI` | `true` | **Claude (Subscription)** 账号是否使用这台电脑上的 Claude Code，前提是它的版本不低于自带的那份。Android 上没有自带的版本，需要保持开启。设为 `false` 则始终使用自带的版本，在桌面应用中则使用 Marinara 下载的那份。5 分钟内生效。 |
| `DOCS_I18N_BASE_URL` | 官方 `docs-i18n` 分支 | 文档和界面语言包的下载来源。界面语言包使用其中的 `ui/` 子树。必须是公开的 `https://` 主机。 |
| `GIPHY_API_KEY` | 空 | 用于 Conversation 模式里 GIF 搜索的 Giphy 密钥。设置它并重启之前，搜索一直关闭。 |
| `INTIFACE_URL` | `ws://127.0.0.1:12345` | Intiface 触感应用的默认地址。 |
| `SPOTIFY_REDIRECT_URI` | 由请求推导 | 覆盖 Spotify 登录回调。TLS 在上游终止时需要设置。 |
| `MARI_WIKI_CONTENT_MAX_BYTES` | `50000` | Professor Mari 读取 wiki 页面内容时截断前的大小上限。 |
| `MARI_WIKI_REQUEST_TIMEOUT_MS` | `30000` | Professor Mari 单次 wiki 请求允许的时间。 |
| `MARI_WIKI_CACHE_TTL_MS` | `300000` | Professor Mari 缓存一次 wiki 读取的时长。 |
| `SIDECAR_RUNTIME_INSTALL_ENABLED` | `false`(Windows 启动脚本会设为 `true`) | 允许 **Built-in model**(内置模型) 运行时在环回访问下不带管理员请求头安装。 |

**Built-in model** 的用法见[内置模型设置](connections/local-model.md)。

<a id="outbound-http-proxy"></a>

### 出站 HTTP 代理

有些网络只能通过 HTTP 代理访问互联网，例如未开启 TUN 模式的 v2rayN。Marinara 可以通过这个代理发送对 AI 服务、图像服务、嵌入服务器和智能体目录的请求。在启动 Marinara 的环境里或 `.env` 中设置下面这些变量，然后重启。

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `NODE_USE_ENV_PROXY` | 未设置 | 设为 `1` 开启代理。不设置时，Marinara 会像 Node.js 一样忽略代理设置。 |
| `HTTP_PROXY` | 空 | 代理地址，例如 `http://127.0.0.1:10809`。没有设置 `HTTPS_PROXY` 时，所有请求都走这个代理。 |
| `HTTPS_PROXY` | 空 | 用于 `https://` 地址的代理，在它与 `HTTP_PROXY` 不同时设置。 |
| `NO_PROXY` | 空 | 不走代理的主机，用逗号分隔。局域网里的模型服务器加在这里。`localhost`、`127.0.0.1` 和 `::1` 始终不走代理。 |

## 相关指南

- [功能开关](configuration/features.md)
- [远程访问：登录与 IP 允许列表](REMOTE_ACCESS.md)
- [数据保存在哪里](data/where-data-is-stored.md)
- [连接 AI 服务商](connections/connecting-to-a-provider.md)
- [场景视频](media/scene-video.md)
- [Marinara Engine 故障排查](TROUBLESHOOTING.md)
