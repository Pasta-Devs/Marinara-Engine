# 远程访问：登录与 IP 允许列表

本指南介绍怎样从另一台设备访问 Marinara Engine，比如手机或笔记本电脑，以及怎样阻止陌生人访问。主要办法是登录。此外还会讲到 IP 允许列表、登录代理、HTTPS、Admin Access 以及“保存被拦截”的 CSRF 提示。这里大多数设置都写在服务器的 `.env` 文件里。登录也可以在应用中设置。

先明确几个贯穿全文的说法：

- `.env` 文件：服务器读取的纯文本设置文件。位置取决于 Marinara 的安装方式，见 [.env 文件在哪里](#where-the-env-file-lives)。
- 环回（Loopback）：真正运行服务器的那台机器，地址是 `127.0.0.1` 或 `localhost`。
- 远程访问：在运行服务器的那台机器以外的任何设备上打开 Marinara。

<a id="access-from-a-phone-or-tablet"></a>

## 从手机或平板访问

按以下步骤，即可从同一网络中的手机、平板或另一台电脑打开 Marinara。设备不在同一网络时，改用 [Tailscale](#connect-from-anywhere-with-tailscale)。

开始之前，先让其他设备能够连接服务器：

- **启动脚本**（`start.bat`、`start.sh`、`start-termux.sh`、Windows 安装程序）：无需操作。它们会监听所有网络接口。
- **桌面应用：**按[让其他设备连接](installation/desktop-app.md#let-other-devices-connect)操作。
- **Docker 或 Podman：**按[从其他设备打开 Marinara](installation/containers.md#open-marinara-from-another-device)操作。
- **`pnpm start`：**在 `.env` 中设置 `HOST=0.0.0.0`，然后重启。
- **Android 应用、iPhone 和 iPad 应用：**在应用中运行的 Marinara 只响应该应用，其他设备无法打开它。

1. 设置登录（见[选项 1](#option-1-login-recommended)）。在其他设备上，可以用服务器日志里的一次性设置码，在阻止访问的页面上完成设置。
2. 在运行 Marinara 的电脑上，打开 **Settings → Advanced → Access**(设置 → 高级 → 访问)。**Open on a phone or tablet**(在手机或平板上打开) 下会显示地址及其二维码，例如 `http://192.168.1.50:7860`。如果有多个地址，选择其他设备所用网络对应的地址。
3. 在其他设备上，用相机扫描二维码，或在浏览器中打开地址。如果使用 [Android 应用](installation/android-app.md#connect-to-marinara-on-another-device)或 [iPhone 和 iPad 应用](installation/iphone-app.md#connect-to-marinara-on-another-device)，则改为让应用连接到它。
4. 用用户名和密码登录。要添加更多设备而不用输入密码，可以使用 **Settings → Advanced → Access** 中的 **Add a device**(添加设备)。

不要在其他设备上使用 `127.0.0.1` 或 `localhost`，这些地址指的是设备自身。在 iPhone 或 iPad 的 Safari 里，之后还可以把 Marinara 保存到主屏幕：见[添加到主屏幕](installation/ios-pwa.md#add-to-home-screen)。

<a id="find-the-address-yourself"></a>

### 自己查找地址

Docker 中的 **Access**(访问) 不会显示地址，因为 Marinara 无法看到电脑本身的地址。如果显示 **Marinara answers only this computer**，先按上文设置 `HOST`。查找地址的方法：

- Windows（命令提示符）：运行 `ipconfig`，查看 **IPv4 Address**(IPv4 地址)。
- Linux：运行 `hostname -I`。
- macOS：运行 `ipconfig getifaddr en0`。
- Termux：启动脚本会在 `LAN access:` 后输出完整地址。

在其他设备上打开 `http://<address>:7860`；如果改过 `PORT`，使用自己的端口。Docker 要使用发布的端口。

如果页面完全无法加载，可能是连不上服务器。检查 `HOST` 设置、`PORT` 值和防火墙。如果返回 403，则说明设备可以连接，但尚未获准访问。重新检查登录或允许列表。更多原因见[手机或其他设备上无法加载应用](TROUBLESHOOTING.md#app-not-loading-on-mobile--another-device)。

<a id="connect-from-anywhere-with-tailscale"></a>

## 用 Tailscale 从任何地方连接

[Tailscale](https://tailscale.com) 是一个供你自己的设备使用的私有网络。用它就能在手机或笔记本电脑上打开 Marinara，在家在外都行，不用在路由器上开放端口，也不用把 Marinara 放到公网上。Marinara 信任直接通过 Tailscale 连接的设备，所以不需要设置登录。

1. 在运行 Marinara 的电脑和你的另一台设备上都安装 Tailscale。从 [tailscale.com/download](https://tailscale.com/download) 下载。
2. 两台设备都用同一个账号登录 Tailscale。
3. 用 `start.sh`、`start.bat`、`start-termux.sh` 或 Windows 安装程序启动 Marinara。这几种方式允许其他设备连接。如果改用 `pnpm start`，先在 `.env` 文件里加上 `HOST=0.0.0.0`（见[.env 文件在哪里](#where-the-env-file-lives)）。桌面应用则按[让其他设备连接](installation/desktop-app.md#let-other-devices-connect)操作。
4. 找到运行 Marinara 的那台电脑的 Tailscale 地址。在那台电脑上打开 Tailscale 应用，或者运行 `tailscale ip -4`。地址以 `100.` 开头，例如 `100.101.102.103`。
5. 在另一台设备上开启 Tailscale，然后在浏览器里打开 `http://100.101.102.103:7860`。地址换成你自己的；改过 `PORT` 的话，端口也换成你的。Marinara 会直接打开，不会出现登录页面。

如果页面打不开，检查两台设备是否都开着 Tailscale，以及服务器是否在 `HOST=0.0.0.0` 上监听。

> **注意：** Docker 安装不适用这个办法。Tailscale 流量要经过 Docker 网关才能到达容器，所以 Marinara 看不出它来自 Tailscale。先设置登录（[方案 1](#option-1-login-recommended)），再把端口发布到 `127.0.0.1` 之外。

从远程设备执行备份、导入、更新和其他有风险的操作时，仍然需要管理员密钥。见 [Admin Access 与高权限操作](#admin-access-and-privileged-actions)。

## Marinara 默认会拦截什么

为了保护数据，全新安装的 Marinara 在你设置访问控制之前会拒绝其他设备的连接。默认只信任三类客户端：

1. 环回地址（`127.0.0.1` 或 `::1`），也就是运行服务器的这台机器本身。同一台机器上的反向代理或隧道转发过来的访客不算在内，见[同一台电脑上的反向代理和隧道](#reverse-proxies-and-tunnels-on-the-same-computer)。
2. 你 tailnet 里的 Tailscale 设备。Tailscale 是一款私有网络工具，地址落在 `100.64.0.0/10` 段。
3. 同一台主机上的 Docker 客户端。Marinara 认得容器自身的网络，以及容器里检测到的具体默认网关，因此 Docker Desktop 和自定义地址池也都能覆盖，但仅在尚未设置登录、`IP_ALLOWLIST` 或 `TRUSTED_AUTH_PROXY` 时才会这样处理。设置 `BYPASS_AUTH_DOCKER=true` 后，它还会信任整个 `172.16.0.0/12` 桥接网段，即使已设置登录也一样；见[访问控制](CONFIGURATION.md#access-control)。

其余一律拦截，包括连着同一个 Wi-Fi 的手机和公网客户端，直到你设置登录为止。被拦截的设备在浏览器里打开 Marinara 会看到一个设置页面，标题写着 **This Marinara Engine install needs a login before remote devices can connect.**，页面上有一个填写服务器日志里一次性设置码的表单，这样你就能在那台设备上设置登录。

如果什么都不做、也从不设密码，Marinara 就一直只对上面三类来源开放。这是最安全的默认状态。

<a id="where-the-env-file-lives"></a>

## .env 文件在哪里

`.env` 的位置取决于 Marinara 的安装方式：桌面应用放在数据文件夹中，Docker 放在 `/app/data/.env`，其他安装方式放在项目文件夹中。Marinara 首次启动时会创建一个空文件。位置表和添加一行设置的方法，见[编辑 .env 文件](CONFIGURATION.md#edit-the-env-file)。

用任意文本编辑器打开 `.env`。多数访问设置几秒内就会生效，不用重启，包括 Basic Auth、IP 允许列表、管理员密钥和 CSRF 来源。少数底层设置仍然需要重启，比如 `PORT`、`HOST` 和 HTTPS 证书路径。

有时其他设备根本连不上服务器，表现为超时而不是 403。这种情况多半是服务器只在本机监听。让服务器在所有网络接口上监听：

```env
HOST=0.0.0.0
```

启动脚本（`start.bat`、`start.sh`、`start-termux.sh`）会自动设置 `HOST=0.0.0.0`，直接运行 `pnpm start` 或桌面应用则不会。

不同启动方式下的默认绑定地址：

| 启动方式 | `HOST` 默认值 |
| ------------------------------------------------------------- | -------------------------------------- |
| `pnpm start`、`start-local.bat` | `127.0.0.1` |
| 桌面应用 | `127.0.0.1`，除非在它的 `.env` 中设置了 `HOST` |
| `start.sh`、`start.bat`、Windows 安装程序、`start-termux.sh` | `0.0.0.0` |
| Docker 镜像 | 容器内为 `0.0.0.0` |
| `docker-compose.yml` | 只在 `127.0.0.1` 上发布端口 |

## 该选哪个方案

按顺序往下读，读到第一条符合自己情况的就停下。

1. 只通过 Tailscale 直接连接，或者只从同一台主机上的 Docker 容器连接。用 `pnpm start` 时，直连的 Tailscale 客户端会跳过登录；请设置 `HOST=0.0.0.0`，它们才能连上服务器。默认的 Compose 文件只发布到 `127.0.0.1`。如果你把端口发布到环回地址之外，好让 Tailscale 设备能连上，请先设置登录。这样 Docker 会向每台设备索要登录，包括 Tailscale 设备，因为 Docker 在网关地址上看到它们。参见 [Tailscale 与 Docker 放行](#tailscale-and-docker-bypass)。
2. 想在家里 Wi-Fi 下用手机、平板或笔记本电脑访问 Marinara。设置登录（下面的方案 1）。
3. 要把 Marinara 暴露到公网。设置登录，并使用 HTTPS。
4. 你的网络上有登录代理，比如 tinyauth、Authelia 或 Authentik，它已经要求每位访客先登录。读[登录代理（转发认证）](#login-proxies-forward-auth)。

登录是最灵活的选择：任何 IP 都能用，每台设备都不用单独配置，浏览器也会一直保持登录。

<a id="option-1-login-recommended"></a>

## 方案 1：登录（推荐）

登录就是每台远程设备都要输入的一个用户名和密码。有三种设置方式：

- **在 Settings 里设置。**在已经登录的浏览器里，或者在运行 Marinara 的那台电脑上（打开 `http://localhost:7860`），到 **Settings → Advanced → Access**(设置 → 高级 → 访问)。在 **Remote login** 下设置用户名和密码。还没有登录时，Marinara 拦下的设备，比如 Docker 主机上的浏览器，可以在同一个地方输入服务器日志里的设置码。
- **用设置码，在任意设备上。**在没有设置登录、且服务器监听范围超出环回地址时，服务器会在日志里打印一个一次性设置码。日志行以 `[login] One-time setup code:` 开头。在运行 Marinara 的终端里找它。在 Docker 里，运行 `docker logs <container> 2>&1 | grep "setup code"`。只要还没有设置登录，日志里的拒绝警告就会重复这个设置码。然后在任意设备上打开 Marinara。拦下该设备的页面有一个表单，填设置码、用户名和密码。设置码形如 `XXXX-XXXX-XXXX-XXXX`，大小写、空格和短横线都不影响。每个设置码只能用一次；重启或重置后会打印一个新的。在 Docker 里，这个页面还会显示怎样在数据文件夹（`/app/data/.env`）里的 `.env` 文件中，或 compose 文件的 `environment:` 列表中设置登录（然后运行 `docker compose up -d`）。主机上没有浏览器的 Docker 和 NAS 安装适合这样用。Marinara 拒绝某台设备时，运行 Marinara 的电脑和已登录的浏览器里，应用顶部会显示横幅 **A device tried to connect**(有设备尝试连接)。
- **在 `.env` 里设置。**加两行：

```env
BASIC_AUTH_USER=alice
BASIC_AUTH_PASS=correct-horse-battery-staple
```

`.env` 里的登录优先于应用里设置的登录，要修改它只能改 `.env`。保存 `.env`。改动几秒内生效，不用重启。

密码要够强、也别和别处重复。应用要求至少 10 个字符。可以生成一个随机密码：

```bash
openssl rand -base64 24
```

然后在远程设备上按下面几步操作。

1. 在浏览器里用服务器的地址打开 Marinara，例如 `http://192.168.1.50:7860`。
2. 在登录页输入你的用户名和密码。
3. 应用应该正常加载。浏览器最多会保持登录一年，直到你退出登录。脚本和 API 客户端每次请求都要带上用户名和密码（Basic Auth）。

不输密码也能在另一台设备上登录，用配对码。在已登录的设备上，打开 **Settings → Advanced → Access**，选择 **Add a device**。然后在新设备的登录页输入这个码。每个码只能用一次，有效几分钟。如果配对码已过期，页面会显示提示。重新生成一个就行。在 **Signed-in devices** 下，可以看到每台设备的登录方式和首次登录的日期。可以让任何设备退出登录，包括你正在用的这台。也可以修改或移除密码。这时 Marinara 会要求输入当前密码，除非你在运行 Marinara 的那台电脑上操作，或者使用保存了[管理员访问](#admin-access-and-privileged-actions)的浏览器。

如果忘了密码，在运行 Marinara 的电脑上，到 Marinara 文件夹里运行 `node scripts/reset-login.mjs`。在 Docker 里，运行 `docker exec <container> node scripts/reset-login.mjs`。它会删除应用里设置的登录，并让每个浏览器退出登录。如果服务器监听范围超出环回地址，它随后会打印一个新的设置码。只有这条命令用不了时，才改为从数据文件夹里删除 `.remote-login.json` 和 `.remote-sessions.json`。用默认的 `/app/data` 时，运行 `docker exec <container> rm -f /app/data/.remote-login.json /app/data/.remote-sessions.json`；如果你改过 `DATA_DIR`，就用那个文件夹。你在 `.env` 里设置的登录要在 `.env` 里修改。

**没有浏览器的无头服务器？**用 `pnpm start` 启动的服务器只在环回地址上监听，也不会打印设置码，除非你设置了 `HOST`。在你自己的电脑上，运行 `ssh -L 7860:127.0.0.1:7860 user@server`。然后在那里打开 `http://localhost:7860` 并使用 **Settings**。

如果 15 分钟内输错了 10 个不同的密码或设置码，Marinara 会以 **429 Too Many Requests** 拒绝来自该地址的登录，直到这 15 分钟过去。在此之前输对一次密码就会清零计数。在主机上的反向代理或隧道后面，每个浏览器各自计数，所有访客加起来输错 50 次后会一起被拒绝。登录成功不会清零这个共用计数。重启服务器同样会清零。仍处于登录状态的浏览器可以继续使用，所以别人输错密码不会把你挡在自己常用的设备之外。登录页会告诉你还要等几分钟。如果忘了密码，登录页有 **Forgot the password?** 提示。

浏览器在 `/login` 页面登录。`BASIC_AUTH_REALM` 改的是面向脚本和 API 客户端的 Basic Auth 质询里的 realm，不会改登录页面。

即使开着 Basic Auth，仍有几类客户端不需要输密码：

- 环回地址（`127.0.0.1`、`::1`），所以在服务器本机上永远不用输密码。这台机器上的反向代理或隧道转发过来的访客仍然需要密码。
- `IP_ALLOWLIST` 里的任何地址。注意：一旦设了允许列表，没列进去的地址就全被拦住了（见方案 2）。
- 直连的 Tailscale 流量（`100.64.0.0/10`），除非把它的放行开关关掉。
- Docker 网桥/网关流量，但仅限没有设置登录、允许列表或 `TRUSTED_AUTH_PROXY` 时（见 [Tailscale 与 Docker 放行](#tailscale-and-docker-bypass)）。
- `/api/health` 地址，这样运行状态监控能继续工作。打不开应用的访问者只会收到 `{"status": "ok"}`；版本、系统和模型详情只留给这台电脑、受信任的网络和已登录的浏览器。

重要提醒：Basic Auth 只是把密码编码，并没有加密。任何人只要能监听未加密的连接就能读到它。如果要把 Marinara 暴露到公网，一定要给 Basic Auth 配上 HTTPS(见下文)。

<a id="option-2-ip-allowlist"></a>

## 方案 2：IP 允许列表

IP 允许列表让指定地址免密码进入，适合设备 IP 地址固定的情况。用逗号分隔写出地址或地址段：

```env
IP_ALLOWLIST=192.168.1.0/24,203.0.113.42
```

例子里的 `/24` 是 CIDR 写法。CIDR 是用一条记录表示一整段地址的简写方式，比如 `192.168.1.0/24` 覆盖从 `192.168.1.0` 到 `192.168.1.255` 的全部地址。不带斜杠的单个地址，比如 `203.0.113.42`，只匹配那一台设备。

`0.0.0.0/0` 这样的大范围公网地址，可能让公网客户端不用登录就进来。只列出你信任的地址。

IP 允许列表的行为如下：

- 不在列表里的地址一律以 **403 Forbidden** 拒绝。受信任的 Tailscale 和 Docker 对端以及 `TRUSTED_AUTH_PROXY` 仍然放行，和环回地址一样。
- 列表里的设备只有在通过 IP 地址、`localhost`、这台电脑自己的名称（例如 `mypc` 或 `mypc.local`）或 `TRUSTED_HOSTS` 里的名称打开 Marinara 时，才能免密码进入。其他 `.local`、`.home.arpa` 名称和单段名称，网络上的任何设备都能冒名应答，所以用这类名称打开时，设备需要登录。在 Docker 里，容器的名称不是你电脑的名称，所以要把你使用的局域网名称加到 `TRUSTED_HOSTS` 里。
- 环回地址始终放行，所以不会因为配错而把自己关在本机之外。同一台机器上的反向代理或隧道转发过来的访客不算环回，所以会被允许列表拦下。在代理后面请使用 Basic Auth。
- 在 Docker Desktop、OrbStack 和 rootless Docker 上，每台设备都从同一个网关地址访问容器，允许列表无法区分它们。这种情况下请使用 Basic Auth。
- 直连的 Tailscale 流量也会跳过这个列表，除非把它的放行开关关掉。Docker 网桥/网关流量只有在没有设置登录、允许列表或有效的 `TRUSTED_AUTH_PROXY` 时才会跳过（见 [Tailscale 与 Docker 放行](#tailscale-and-docker-bypass)）。
- 无效条目会被忽略并记进日志，不会让服务器崩溃。
- 就算开着 Basic Auth，允许列表一样严格：列表内的地址跳过密码提示，其余地址依旧以 **403 Forbidden** 拦下，连登录框都不会出现。

允许列表做不到“列表内免密码、其他人输密码登录”这种混合模式。想让其他设备用密码登录，就别设 `IP_ALLOWLIST`，只用 Basic Auth。

不删列表也可以临时停用它，从新 IP 排查问题时很方便。把启用开关设成 false：

```env
IP_ALLOWLIST_ENABLED=false
```

<a id="private-network-bypass-reference"></a>

## 私有网络放行（参考）

有几个开关可以为可信的私有网络解除这些访问限制。它们适用于特殊场景。登录是更好的选择。和 IP 允许列表一样，它们要求地址栏里是 IP 地址、`localhost`、这台电脑自己的名称或 `TRUSTED_HOSTS` 里的名称（见[方案 2](#option-2-ip-allowlist)）。这些开关及其风险见[访问控制](CONFIGURATION.md#access-control)。

<a id="tailscale-and-docker-bypass"></a>

## Tailscale 与 Docker 放行

默认情况下，Marinara 信任直连这台电脑的 Tailscale 网络的设备。它也信任 Docker 容器自己的主机。和 IP 允许列表一样，这种信任也要求地址栏里是 IP 地址、`localhost`、这台电脑自己的名称或 `TRUSTED_HOSTS` 里的名称（见[方案 2](#option-2-ip-allowlist)）。登录、IP 允许列表或 `TRUSTED_AUTH_PROXY` 会让自动的 Docker 信任失效，这样每台设备都需要自己的登录或在允许列表里的位置。想了解改变这一点的开关，见[访问控制](CONFIGURATION.md#access-control)。

Docker Desktop、OrbStack 和 rootless Docker 会让每台使用已发布端口的设备都显示为 Docker 网关地址。如果你把端口发布在所有接口上（`-p 7860:7860`）又没有设置登录，你网络里的任何人都能进来。请让端口只监听 `127.0.0.1`，或者先设置登录。服务器日志在启动时会就此给出警告。

<a id="reverse-proxies-and-tunnels-on-the-same-computer"></a>

## 同一台电脑上的反向代理和隧道

运行 Marinara 的那台机器上的反向代理或隧道，例如 nginx、Caddy、Traefik、HAProxy、Cloudflare Tunnel、Tailscale Serve 或 Funnel、ngrok，是从环回地址连接 Marinara 的。Marinara 靠代理添加的转发请求头把代理的访客和你区分开：`Forwarded`、`X-Forwarded-For`、`X-Real-IP`、`X-Forwarded-Host`、`X-Forwarded-Proto`、`CF-Connecting-IP`、`True-Client-IP`、Tailscale 的身份请求头，或者 `Via`。之后它会把每个请求当作真正的远程访客对待：

- 登录生效（见[方案 1](#option-1-login-recommended)）。没有登录时，访客看到的是设置页面。在这台电脑上的 **Settings** 里，或者在 `.env` 里设置登录。
- `IP_ALLOWLIST` 会拦下转发过来的访客，因为代理隐藏了他们的真实地址。
- 高权限操作需要管理员密钥，只限环回使用的功能仍然不可用。

你自己在这台机器上用 `http://127.0.0.1:7860` 或 `http://localhost:7860` 打开的浏览器，仍然不需要密码。

<a id="add-a-forwarding-header"></a>

### 添加转发请求头

代理必须添加转发请求头。Caddy、Traefik、Cloudflare Tunnel、Tailscale 和 ngrok 默认会添加，nginx 和 HAProxy 不会。

对于 nginx，在 `location` 块里加上这一行：

```nginx
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
```

对于 HAProxy，在 `defaults` 或 `backend` 段里加上这一行：

```text
option forwardfor
```

没有转发请求头时，Marinara 只能靠这几点把访客和你区分开：指向另一台计算机（域名或局域网地址）的 Host、来自其他地址的浏览器页面，或者 1.29.7 之前的 nginx 默认使用的 HTTP/1.0。其他请求都算作来自这台电脑，会跳过登录。nginx 1.29.7 及更高版本使用 HTTP/1.1，并发送 `Host: 127.0.0.1:7860`，所以调用代理的脚本看起来就像你自己的浏览器。如果代理把访客的 Host 原样传过来，访客就可以发送 `Host: localhost`。当 Marinara 发现代理在没有转发请求头的情况下转来的访客时，服务器日志会发出警告，**Settings → Advanced → Access** 也会在 **These can open Marinara without a password:**(以下对象可以免密码打开 Marinara：) 下列出代理的访客。

转发原始连接的工具，例如 `socat` 或 `ssh -R`，无法添加请求头，所以它们的流量看起来就像本地流量。不要用它们来公开 Marinara。

如果其他人能访问到这个代理，还要在 `.env` 里保留这两项设置：

```env
REQUIRE_AUTH_FOR_LOOPBACK_PROXY=true
MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true
```

`REQUIRE_AUTH_FOR_LOOPBACK_PROXY=true` 是默认值：代理的访客需要登录。`MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true` 让高风险操作在这台电脑上也要求管理员密钥，这样即使有请求没带请求头溜了进来，也用不了这些操作。请先在 `.env` 里设置管理员密钥（见[在 .env 里设置管理员密钥](#set-the-admin-secret-in-env)）。

如果你的代理在转发之前已经要求每位访客登录，见[登录代理（转发认证）](#login-proxies-forward-auth)。

<a id="login-proxies-forward-auth"></a>

## 登录代理（转发认证）

转发认证代理，例如 [tinyauth](https://tinyauth.app)、[Authelia](https://www.authelia.com)、[Authentik](https://goauthentik.io) 或 oauth2-proxy，会在转发请求之前要求每位访客登录。如果这样的代理是访问 Marinara 的唯一途径，你可以跳过第二道 Marinara 登录。没有这样的代理时不要设置它。

把代理的地址写进 `.env`：

```env
TRUSTED_AUTH_PROXY=192.168.1.5
```

这样，Marinara 会让每个连接来自该地址的请求直接进入。Marinara 不会再要求它自己的登录，也不会打印设置码。Marinara 只检查连接本身的地址。做这个判断时，它会忽略 `X-Forwarded-For` 之类的转发请求头。来自代理的请求也会跳过 `IP_ALLOWLIST`，因为由代理决定谁能进来。它们不算本地，所以高权限操作仍然需要管理员密钥。**Settings → Advanced → Access** 在设置生效期间会显示 **Trusted login proxy: Set**。

设置之前：

- **代理必须在每条路径上都要求登录。**这包括 `/api/`、WebSocket 连接和静态文件。代理不经登录就放行的路径，对所有人开放。
- **Marinara 不能被绕过代理访问到。**把 Marinara 绑定到只有代理能访问的地址，或者用防火墙拦住它的端口。在 Docker 里，把代理和 Marinara 放在同一个 Docker 网络上，给代理一个固定地址，并且不要发布 Marinara 的端口。如果代理运行在 Docker 主机上，只在环回地址上发布端口（`127.0.0.1:7860:7860`）：Docker Desktop 和 OrbStack 会让已发布端口的每个局域网客户端都显示为 Docker 网关地址，也就是和代理相同的地址。如果另一台设备能直接连上 Marinara，它就会跳过代理的登录。
- **只列出代理自己的地址。**范围必须限定在私有地址空间内；Marinara 会忽略其他范围。它会为每个范围记一条警告，因为范围内的每台设备都会跳过登录。
- **像对待其他代理一样加上公网名称。**把主机名放进 `TRUSTED_HOSTS`，把来源放进 `CSRF_TRUSTED_ORIGINS`（见[保存为什么被拦截（CSRF）](#why-is-my-save-blocked-csrf)）。

设置了 `TRUSTED_AUTH_PROXY` 时，Marinara 也会让自动的 Docker 信任失效。不是代理的直连访客需要 Marinara 登录或 IP 允许列表。

如果代理和 Marinara 运行在同一台电脑上，请使用 `TRUSTED_AUTH_PROXY=127.0.0.1`，并让代理指向 `127.0.0.1:7860`，而不是 `localhost:7860`。拨号 `localhost` 的代理可能从 `::1` 连接，它和 `127.0.0.1` 不匹配。这样，这台电脑上的其他每个代理或隧道也都被信任，所以只有当登录代理是唯一的代理时才用它。这不会让被代理的访客获得本机的访问权限。

Caddy 示例，Marinara 在 `192.168.1.20:7860`：

```caddy
marinara.example.com {
  forward_auth tinyauth:3000 {
    uri /api/auth/caddy
  }
  reverse_proxy 192.168.1.20:7860
}
```

对于 Authelia，用 `forward_auth authelia:9091`，加上 `uri /api/authz/forward-auth`。Authentik 还会通过代理提供它自己的登录页面。把这些放进 `route` 块里，这样 Caddy 会保持它们的顺序，而且 outpost 路径不会再经过转发认证：

```caddy
marinara.example.com {
  route {
    reverse_proxy /outpost.goauthentik.io/* authentik-server:9000
    forward_auth authentik-server:9000 {
      uri /outpost.goauthentik.io/auth/caddy
    }
    reverse_proxy 192.168.1.20:7860
  }
}
```

对于 Traefik，请遵循你的代理的转发认证指南。Marinara 需要的不只是代理的地址。

<a id="serving-over-https"></a>

## 通过 HTTPS 提供服务

HTTPS 用 TLS 加密连接。TLS 就是把普通 `http` 地址变成安全的 `https` 地址的那层加密。如果这套安装在完全可信的私有网络之外也能访问到，就一定要用 HTTPS，配合 Basic Auth 时尤其如此。

有两种加上 HTTPS 的办法。

1. 内置 TLS。给服务器指定证书文件和私钥文件：

```env
SSL_CERT=/path/to/cert.pem
SSL_KEY=/path/to/key.pem
```

2. 反向代理。把 Marinara 放在 nginx、Caddy、Traefik 或 Cloudflare Tunnel 后面，由代理负责 HTTPS，再在同一台机器上用普通 HTTP 转发给 Marinara。请先阅读[同一台电脑上的反向代理和隧道](#reverse-proxies-and-tunnels-on-the-same-computer)。

设置 `SSL_CERT` 和 `SSL_KEY` 之前得先有证书和私钥。本地使用可以用 `mkcert` 之类的工具生成，公网域名则可以用 `certbot`。文件缺失或者读不到时，服务器会在启动时停下，并把尝试过的确切路径打印出来。

<a id="admin-access-and-privileged-actions"></a>

## Admin Access 与高权限操作

有些操作格外敏感：清除数据、创建或下载备份、导入和导出档案、安装主题和智能体、安装 **Built-in model**(内置模型) 运行时。除了上面选定的访问方案之外，这些操作还需要一个单独的共享密钥，叫管理员密钥。

在环回机器上，这些操作通常不用管理员密钥也能完成。从远程设备操作时就得先把密钥配好。可以在应用里生成，也可以在 `.env` 里设置。

已安装的智能体，比如主页上的那些，不需要管理员密钥。用登录信息登录过的设备就能使用它们。安装、更新和移除智能体仍然需要它。

### 在应用里生成管理员密钥

1. 在运行 Marinara 的那台电脑上，打开 **Settings**(设置)，切到 **Advanced**(高级) 选项卡，进入 **Server & Updates**(服务器与更新) 主题，找到 **Admin Access**(管理员访问) 一节。
2. 点击 **Make admin secret**(生成管理员密钥)。Marinara 会把新密钥显示一次，并在这个浏览器里记住管理员访问。
3. 在每台远程设备上，打开 **Settings** → **Advanced** → **Server & Updates** → **Admin Access**，把密钥输进输入框，然后点击 **Save**(保存)。大小写、空格和短横线都不影响。

保存了管理员访问的浏览器也可以生成密钥。只用登录信息登录的浏览器不行。要在某一个浏览器里清除管理员访问，清空密钥输入框，再点击 **Save**。

用 Docker 时，浏览器是通过 Docker 网络访问 Marinara 的，所以 Marinara 不会把它当成同一台电脑。改为在 `.env` 里设置第一个密钥（见下文）。

要更换密钥，点击 **Replace admin secret**(更换管理员密钥)。旧密钥会在所有设备上失效。要关闭它，点击 **Remove admin secret**(移除管理员密钥)。Marinara 只保存密钥的指纹，放在数据文件夹里的 `.admin-secret.json` 中。删除这个文件也会移除密钥。

<a id="set-the-admin-secret-in-env"></a>

### 在 .env 里设置管理员密钥

1. 在 `.env` 里设一个足够强的随机值并保存。几秒内生效，不用重启。

```env
ADMIN_SECRET=some-long-random-string
```

2. 在远程设备上打开 **Settings** → **Advanced** → **Server & Updates** → **Admin Access**。
3. 把同一个值粘进输入框（占位文字是 **ADMIN_SECRET**），然后点击 **Save**。
4. 应该会看到提示 **Admin access saved for this browser**。

`.env` 里的 `ADMIN_SECRET` 优先于在应用里生成的密钥。设置了它时，**Admin Access** 会注明这一点，这时只能在 `.env` 里更改密钥。

### 需要知道的事

- 每个浏览器都有自己的管理员访问，不会在设备之间同步。
- 输入框留空时点击 **Save** 会清除它，并显示 **Admin access cleared for this browser**。
- 服务器管理者如果设了 `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true`，那么在环回机器上也要输密钥。这时在应用里生成、更换或移除密钥都需要当前的密钥，所以第一个密钥要在 `.env` 里设置。
- 如果 15 分钟内输错了 10 个不同的管理员密钥，Marinara 会以 **429 Too Many Requests** 拒绝来自该地址的管理员访问，直到这 15 分钟过去，即使输对密钥也一样。重启服务器同样会解除限制。
- 它和 Basic Auth 是两回事，两者可以同时用。Basic Auth 保护整个应用，管理员密钥保护这些危险操作。

远程设备上高权限操作失败时，Marinara 会给出一条错误提示，里面写着两种解决办法：一是改从 localhost 打开应用，二是按上面说的方法设置管理员密钥。

<a id="why-is-my-save-blocked-csrf"></a>

## 保存为什么被拦截（CSRF）

CSRF 指跨站请求伪造，是一种防护机制，用来阻止你同时开着的其他网站在你不知情的情况下悄悄改动 Marinara。它自动运行，没有开启它的设置项。

有时 CSRF 会把你自己的保存操作也拦下来。多半是因为访问 Marinara 用的是公网域名，或者是服务器还不信任的非常规端口。有两处地方会提示这种情况。

- 应用顶部会出现红色横幅，警告说因为当前来源不受信任，**Saves will silently fail**。横幅里会写出该加进 `.env` 的那一行，还带一个 **Copy**(复制) 按钮。
- 保存真的被拒绝时，会弹出一条小提示，标题是 **Save blocked: missing CSRF header**、**Save blocked: cross-site request rejected** 或 **Save blocked: origin not trusted**。

解决办法是把地址加进 `.env` 的受信任列表：

```env
CSRF_TRUSTED_ORIGINS=https://chat.example.com,http://203.0.113.10:7831
```

用公网域名或反向代理域名时，还要把主机名也放行：

```env
TRUSTED_HOSTS=chat.example.com
```

直连的局域网、Tailscale、IPv4 和 IPv6 地址不需要 `TRUSTED_HOSTS`。本地的 `.local`/`.home.arpa` 名称和单段机器名会自动放行。已经写在 `CSRF_TRUSTED_ORIGINS` 里的完整主机名同样有效。因为地址或[私有网络放行](#private-network-bypass-reference)开关而免密码的设备，如果使用的本地名称不是这台电脑自己的名称，就需要把这个名称加到 `TRUSTED_HOSTS` 里（见[方案 2](#option-2-ip-allowlist)）。

环回地址、普通局域网地址、Tailscale(`100.64.0.0/10`) 和 Docker 网桥（`172.16.0.0/12`）来源都自动受信任，只需要把公网 IP 地址和域名列出来。改动几秒内生效，不用重启。

## 关于本地服务商被拦截

假设把 Marinara 连到本地的 AI 服务商，比如跑在你网络里另一台电脑上的那种。请求可能被拒绝，提示里提到“private, loopback, metadata, or reserved IP range”。这是另一套安全检查，叫 SSRF 防护。SSRF 指服务器端请求伪造，作用是阻止服务器在未获许可的情况下访问私有地址。错误提示会写明该设置哪个 `.env` 变量，比如 `PROVIDER_LOCAL_URLS_ENABLED`。完整清单见[服务器配置参考](CONFIGURATION.md)。

<a id="locked-out-after-updating"></a>

## 更新后被锁在外面

通过反向代理、隧道、Tailscale Serve 或 Tailscale Funnel 访问时，Marinara 会要求登录。2.5.0 及更早版本允许这些访问免密码进入，所以更新后可能会看到登录页、设置页或 **403**。

如果从没设置过密码，那么你的其他设备就被锁在外面了。同一台电脑上的代理通常是连接一个只在环回地址上监听的服务器，所以服务器不会打印设置码。请改在运行 Marinara 的那台电脑上设置登录。

重新进入的方法：

1. 在运行 Marinara 的那台电脑上，打开 `http://localhost:7860`（或你自己的 `PORT`）。本机使用不需要密码。在无头服务器上，先在你自己的电脑上运行 `ssh -L 7860:127.0.0.1:7860 user@server`，然后在那里打开 `http://localhost:7860`。在 Docker 中，只有在没有设置登录也没有设置 `IP_ALLOWLIST` 时才是这样。否则，在拦下你的页面上或 **Settings → Advanced → Access** 里输入服务器日志里的设置码（`docker logs <container> 2>&1 | grep "setup code"`），或者使用仍处于登录状态的浏览器。
2. 到 **Settings → Advanced → Access**，在 **Remote login** 下设置用户名和密码。或者在那台电脑上打开 `.env` 文件，设置 `BASIC_AUTH_USER` 和 `BASIC_AUTH_PASS`。如果设置了 `IP_ALLOWLIST`，请把你另一台设备的地址加进去，或者删掉该设置，因为不在列表里的设备即使登录也会收到 **403**。
3. 在你的另一台设备上用该用户名和密码登录。

## 搜索引擎

Marinara 会请求搜索引擎不要索引其页面（`X-Robots-Tag: noindex, nofollow`）。这不能保护你的安装，也不会移除已经被索引的页面。请使用上面的访问控制来保持你的安装私密。

## 相关指南

- [服务器配置参考](CONFIGURATION.md)：`.env` 设置的完整清单和各种边界情况。
- [Marinara Engine 故障排查](TROUBLESHOOTING.md)：连接报错、移动端访问等问题。
- [常见问题](FAQ.md)，提供常见问题的简短回答。
