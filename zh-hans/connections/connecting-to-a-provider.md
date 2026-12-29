# 连接 AI 服务商

要聊天，Marinara Engine 需要一个 AI 模型。你可以为某个 AI 服务添加账号，粘贴它的 API 密钥，再选一个模型。API 密钥是服务给的一串秘密代码，Marinara 靠它使用你在那个服务上的账号。要像保管密码一样保管它。也可以用[内置模型](local-model.md)，这是一个跑在你电脑上的小模型，不需要密钥。

## 添加账号

开始之前，先从想用的服务那里拿到一个 API 密钥。**Add account**(添加账号) 窗口为每个服务都提供了 **Where do I find my key?**(我的密钥在哪里找？) 链接。常见服务打开的是下面这些页面。

- OpenRouter(有免费模型)：`openrouter.ai/keys`
- NanoGPT：`nano-gpt.com/api`
- OpenAI：`platform.openai.com/api-keys`
- Anthropic：`console.anthropic.com/settings/keys`
- Google Gemini：`aistudio.google.com/apikey`

大多数服务要求先注册，有些还要求先充值，密钥才能用。其他服务见[支持的 AI 服务商](providers-reference.md)。想在自己的电脑上用模型、不要密钥，见[内置模型设置](local-model.md)。

1. 点击顶栏里的 **Connections**(连接)。面板会在右侧打开。如果你还没有账号，它会问 **Where do your models come from?**，并列出几个服务。点击一个服务（不要点 **Built-in model**(内置模型)）。**Add account** 窗口会直接打开到填密钥的那一步。跳到第 4 步。
2. 点击 **Add**(添加)。**Add account** 窗口会打开，显示一个统一的服务列表。
3. 点击你要用的服务。你可以在 **Search providers**(搜索服务商) 中输入名称，也可以点选 **Text**(文本)、**Image**(图像)、**Video**(视频)、**Voice**(声音)、**Decision**(判定) 或 **Music**(音乐) 按类型筛选。每张卡片会列出服务提供的类型。
4. 点击 **API key**(API 密钥)，粘贴密钥。点击眼睛按钮，确认密钥粘贴完整。
5. 点击 **Connect**(连接)。Marinara 会测试这个密钥。测试通过时，会显示 **Connected** 和找到的模型数量。
6. 在 **Found in … — use it for:** 下，每行是一项工作，例如 **Main** 或 **Images**。勾选要使用 Marinara 找到的模型的工作。服务没有模型列表时，在该行输入模型 ID。点击 **Done**(完成)；如果只想保留账号、暂不分配工作，则点击 **Skip**(跳过)。
7. 窗口会关闭，并弹出一条消息，说明这个账号现在负责哪些工作；如果点的是 **Skip**，则说明它有多少个模型。想添加更多模型，点击账号上的 **⋯**，选择 **Add model**(添加模型)。

从下面这些地方打开 Add 时，第 6 步会有所不同：

- **新聊天：** 窗口会列出这个服务的模型。**Recommended**(推荐) 模型排在最上面。点击一个模型即可添加，也可以在 **Search or enter model ID…**(搜索或输入模型 ID…) 里输入名称。不知道选哪个，就选一个 **Recommended** 的，之后随时可以改。让 **Make … my Main model**(把……设为我的主模型) 保持勾选：Main 是写聊天回复的那项工作。如果已经有 Main 模型，就会改为显示 **Set … as Main**(把……设为主模型) 按钮。然后点击 **Start chatting**(开始聊天)。
- **工作的选择器：** 窗口会显示同一个列表。添加一个模型，再点击 **Done**。从此这项工作就使用它。对于 **Decision** 和 **Voice**，先点击 **Test decision**(测试判定) 或 **Test voice**(测试声音)。测试通过后才会出现 **Done**。

面板里会出现你的账号。第 5 步显示 **Connected**，就已经说明密钥可用。如果新模型就是你的 Main 模型，开一个聊天发条消息：收到回复就说明一切正常。如果你原本就有 Main 模型，而且在第 6 步没有勾选 **Main**，新聊天仍然用原来那个。要用新账号，先给它添加一个模型（**⋯** → **Add model**），再把这个模型选给某个聊天或某项工作（见[为每项工作选择模型](#choosing-the-model-for-each-job)）。

如果没有成功：

- **The key was not accepted. Check that you copied all of it.** 重新粘贴密钥，点击 **Try again**(再试一次)。密钥必须来自你选的那个服务。
- **The service is busy, or your credit is used up.** 到这个服务的网站上充值，或者等一会儿再试。
- **Marinara could not reach** 这个服务。检查网络连接，然后点击 **Try again**。

### 可选的账号字段

填密钥的那一步还有下面这些字段，大多在 **More options**(更多选项) 下面。用不上就留空。

- **Name (optional)**(名称，可选)：面板里显示的名称。留空就用服务的名字。同一个服务的第二个账号，名字后面会带上密钥的最后 4 个字符，比如 `OpenAI · …a1b2`。
- **Address**(地址)：Marinara 发送请求的地址。留空时，Marinara 用服务自己的地址。只有使用代理、网关或你自己运行的服务器时才需要填写。在你电脑上登录的服务不显示这一项。对于使用 OpenAI 聊天格式的服务，填写以 `/chat/completions` 结尾的完整地址也可以。Marinara 会用它前面的部分发送每个请求。
- **Requests per minute**(每分钟请求数)：限制 Marinara 每分钟向这个账号发送的请求数量。留空表示不限。允许的值是 1 到 600。
- **Parallel jobs**(并行任务数)：同时运行多少个请求。留空表示不限，但连接到自己电脑或家庭网络的 Custom 账号（或标记为自托管的账号）除外，这些账号留空时表示同时运行两个请求。允许的值是 1 到 16。在 **Edit account**(编辑账号) 里，同一项设置叫 **Parallel requests**(并行请求数)。请求等待空位时，回复会排在后台工作之前。见[请求按任务顺序处理](local-self-hosted.md#requests-go-in-task-order)。

有些服务用你电脑上的登录代替密钥。它们带有 **Sign in**(登录) 标签，没有密钥输入框。见 [Claude、ChatGPT 和 Grok 订阅连接](subscription-clis.md)。服务器在你自己的电脑上时，见[连接本地或自托管模型](local-self-hosted.md)。测试失败后会出现 **Continue anyway**(仍然继续)，它会在测试没通过的情况下保存账号。

<a id="adding-a-music--sound-effects-account"></a>

### 添加音乐与音效账号

**Music & sound effects**(音乐与音效) 账号为 Game mode(游戏模式)、Roleplay(角色扮演) 的 **Sound cues**(音效提示) 以及 Gacha Forge 这类智能体创作音乐和音效。它和朗读消息的语音账号是分开的。

1. 在 **Add account** 里点击 **Music**。列表会显示 **ElevenLabs**、**SunoAPI** 和 **Own music server**(自有音乐服务器)。
2. 点击你的服务。
3. 粘贴它的 API 密钥。如果是 **Own music server**，先填写 **Server address**(服务器地址)。它的密钥可以不填。
4. 点击 **Connect**。Marinara 会保存账号，但不测试密钥。音效已开启。**ElevenLabs** 和 **Own music server** 的音乐也已开启。SunoAPI 的音乐保持关闭，要等你在下一步填好它的回调 URL。选 **ElevenLabs** 时，窗口会关闭，账号就可以用了。
5. 选 **SunoAPI** 或 **Own music server** 时，会打开这个账号的模型编辑器。SunoAPI 要填写 **SunoAPI music callback URL**(SunoAPI 音乐回调 URL)，并开启 **Music generation**(音乐生成)。你自己的服务器要选择 **Generation API format**(生成 API 格式)，并填写端点路径。然后保存。

你的第一个 Music & sound effects 账号会成为默认账号，Game 设置里的 **Use the default music & sound effects account**(使用默认的音乐与音效账号) 用的就是它。要检查密钥，用 **Edit model**(编辑模型) 打开这个账号的模型，点击 **Generate test music**(生成测试音乐)。每条测试曲目都可能在服务商那里产生费用。各个服务的详细信息见[音乐与音效](providers-reference.md#music--sound-effects)。

### 没有账号时开始聊天

如果还没有模型就去开始聊天，Marinara 会先打开 **Add account** 窗口。点击 **Connect** 之后，点一个模型，再点击 **Start chatting**。

## Connections 面板

账号在 **Connections** 面板里管理。面板顶部有三个选项卡：

| 选项卡 | 显示内容 |
| --- | --- |
| **Accounts**(账号) | 各个账号，每个账号下面是它保存的模型。见[整理连接](organizing-connections.md)。 |
| **Jobs**(分工) | 每项工作使用哪个模型。见[为每项工作选择模型](#choosing-the-model-for-each-job)。某项工作需要处理时，选项卡上会出现标记。 |
| **Built-in**(内置) | Marinara 在这台设备上运行的模型，列在 **On this device**(在此设备上) 下方，以及在电脑上找到的模型服务器。见[内置模型设置](local-model.md)。在手机上，只有存在可显示的内容时才会出现这个选项卡。 |

**Accounts** 选项卡顶部有这些控件：

- **Add**：打开 **Add account**；**Import / Export**(导入 / 导出)：打开 **Import / Export connections**(导入 / 导出连接)。见[导出和导入](organizing-connections.md#export-and-import)。
- **Search N models**(搜索 N 个模型) 搜索框，边输入边筛选列表。
- 搜索框旁边的 **Sort accounts**(账号排序)，以及 **More actions**(更多操作)（三个点），其中有 **Select models**(选择模型)、**Export all accounts**(导出全部账号)、折叠、分组和徽章设置。
- **New folder**(新建文件夹)。见[文件夹](organizing-connections.md#folders)。

**account**(账号) 是为某个服务保存的一个密钥、一次登录或一个地址。同一个服务用了两个密钥，就是两个账号。**model**(模型) 是从某个账号里保存下来的一个 AI 模型。每个保存的模型都有自己的设置。

<a id="choosing-the-model-for-each-job"></a>

## 为每项工作选择模型

工作就是模型替你做的某件事。**Main**(主模型) 在聊天里写回复，**Agents**(智能体) 运行辅助智能体，其他工作则负责生成图像、朗读，或者替智能体回答是或否的问题。

要查看所有工作，点击 **Connections** 面板中的 **Jobs** 选项卡。跟随 Main 的工作会使用 Main 模型。有问题的工作（例如模型所属的账号已关闭）会单独列出自己的模型和修复按钮。**Jobs** 选项卡按以下顺序列出工作：

| 部分 | 列出的内容 |
| --- | --- |
| **Main** | Main 模型；设置了 **If it fails**(失败时) 模型时，也会列出它。 |
| **Own model**(自有模型) | 有自己模型的工作，以及有问题需要修复的工作。 |
| **Follow Main**(跟随主模型)、**Follow Agents**(跟随智能体) | 使用 Main 或 Agents 模型的工作，显示为小按钮。 |
| **Off**(关闭) | 还没有模型的工作，显示为小按钮。**Pick**(选择) 表示你的账号里有适合它的模型。**Add** 表示没有，**Set up**(设置) 表示这项工作需要先安装某些东西。 |

除了 Main、Agents 和媒体工作，页面上还有 **Image reading**(读图) 和 **Schedules**(日程)。**Schedules** 是编写角色日程的模型（见[日程](../conversation/schedules.md)）；没选模型时，它先跟随聊天的模型，再跟随 Main。每项工作在页面上只出现一次。点击 **Accounts** 选项卡可以回到列表。

要更改某项工作的模型，点击它那一行或它的按钮。除了三行以外，都会打开这项工作的 **Model for**(用于……的模型) 窗口。**Decision**(判定) 和 **Embeddings**(嵌入) 会打开它们自己的控件（见 [Decision 模型](decision-models.md)和[支持的 AI 服务商](providers-reference.md#embeddings)）。**Dictation**(语音识别) 打开语音设置。**Main**、**Agents**、**Decision**、**Voice**、**Dictation** 和 **Image reading**(读图) 的行也各有一个滑块图标，可打开各自的设置窗口；**Image reading** 的设置窗口包含 Marinara 发给模型的指令（见[图像描述](../prompts/generation-parameters.md#what-the-reading-model-is-asked)）。选择 **Voice** 模型后就会启用语音合成。

在 **Model for** 窗口里：

1. 看一下列表。
2. 点击一个模型。列表会把它显示在 **Now**(当前) 下面，接着是你的 **Starred**(星标) 模型，再往下是按账号分组的已保存模型。点击一个账号即可查看它的模型。在 **Search all models or paste a model ID**(搜索全部模型或粘贴模型 ID) 里输入文字，可以一次搜索所有账号。模型不必事先保存。

窗口顶部的 **If it fails**(失败时) 用来选第二个模型，第一个模型失败时由它来回答。底部的 **More actions** 里有 **Add account**，点击即可打开添加窗口。

### 功能需要模型时

缺了某类模型就没法工作的功能，会显示 **Needs an image model**(需要图像模型) 标签（也可能是视频、音频、判定或聊天模型）。这个标签会出现在 **Agents** 面板里的智能体卡片上、**Chat settings**(聊天设置) 里、智能体编辑器里，以及图像和视频窗口里。点击旁边的 **Set up**(设置)，然后选一个模型，或者打开底部的 **More actions**，点击 **Add account**。这项工作有了模型，标签就会消失。

## 测试账号

**Connect** 已经测试过密钥。之后想再测一次，打开面板里这个账号的 **⋯** 菜单，点击 **Test**(测试)。账号编辑器（**Edit account**）里有 **Test account**(测试账号)，它在保存之前，按当前填写的内容检查密钥和地址。

<a id="choosing-a-model-for-one-chat"></a>

## 为单个聊天选择模型

新聊天使用你的 **Main** 模型。要给某一个聊天换个模型，点击聊天输入框里的模型按钮（链接图标，上面标着当前模型），或者用 **Chat settings → Connection**(聊天设置 → 连接) 里的 **Model**(模型) 字段。两者都会打开 **Model for this chat**(此聊天的模型)：

- **Now** 显示聊天正在使用的模型。完整名称旁列出它负责的工作（如 **Main**），下方显示所属账号。打开某个账号或 **Starred** 时，**Now** 依然可见。在手机上，如果屏幕较矮、文字较大或键盘已打开，从 **Chat settings** 打开的选择器会隐藏 **Now**，以便显示更多模型。列表中仍会标出当前模型。
- **Starred** 列出加了星标的模型，**Recent**(最近) 列出你在这台设备上最近选过的模型。用 **Edit order**(编辑顺序) 调整 **Starred** 的顺序，见[星标模型](organizing-connections.md#starred-models)。
- **Search models or paste an ID…**(搜索模型或粘贴 ID…) 会搜索所有账号。打开某个账号后，只在该账号里搜索。点击 **Search all accounts**(搜索所有账号) 可搜索其他账号。
- 点击一个账号即可查看它的模型：最前面是 **Starred**，然后是 **Saved**(已保存，即你保存过、各有自己设置的模型)，最后是其余模型。列表较长时会先折叠起来，收在 **Browse all N models**(浏览全部 N 个模型) 后面。点击它即可显示所有模型。
- 账号列表沿用 **Group by account**(按账号分组) 或 **Group by folder**(按文件夹分组) 的设置。按文件夹分组时，每个账号列在所属文件夹下。
- 选择器会回到你上次在这台设备上离开时的位置：**Starred**、某个账号或某个文件夹。
- 列表较长时，**Claude**、**GPT** 和 **DeepSeek** 这类按钮每次只显示一个模型系列。**All**(全部) 会重新显示所有模型。搜索框不受这些按钮影响。
- 底部一行有 **Follow Main**、**Shuffle**(随机轮换) 和 **More actions**。**Follow Main** 会清除聊天自己的选择。聊天跟随 Main 时，该按钮显示为按下状态。**Shuffle** 从候选池中随机选一个模型。**More actions** 提供 **Add account**，以及 Connections 面板 **⋯** 菜单里的视图选项：**Show cost badges**(显示费用徽章)、**Prices, plan badges and balances**(价格、套餐徽章和余额)，以及在账号列表可见时提供 **Group by account** 和 **Group by folder**。在这里更改也会影响面板。

选中的模型只改变这个聊天。选完之后的提示消息里有 **Make it my Main model**(设为我的主模型) 和 **Undo**(撤销)。想关闭这条提示，请打开 **Connections → Jobs**，点击 **Main** 的设置按钮，关掉 **Show model switch notice**(显示模型切换提示)。在 Game mode 里，这个字段的标签是 **Game Master model**(游戏主持人模型)。

## 常见错误

测试或消息发送失败时，先检查这几项：

- 密钥填错了或者已经过期。点击账号上的 **⋯**，选择 **Replace key**(更换密钥)，重新粘贴密钥。没有密钥的账号会显示 **Needs key**。
- 账号处于关闭状态。它会显示 **Off**。在它的 **⋯** 菜单里点击 **Turn on**(开启)。
- 用了别的服务的密钥。每个服务都要用自己的密钥。
- **Address** 被拦截。留空就会用服务自己的地址。

更多解决办法，见 [Marinara Engine 故障排查](../TROUBLESHOOTING.md)。

## 相关指南

- [整理连接](organizing-connections.md)
- [支持的 AI 服务商](providers-reference.md)
- [Claude、ChatGPT 和 Grok 订阅连接](subscription-clis.md)
- [连接本地或自托管模型](local-self-hosted.md)
