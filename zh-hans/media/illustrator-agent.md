# Illustrator 智能体

**Illustrator**(插画师) 是一个可下载的智能体，能在聊天过程中把场景画出来。本指南介绍怎么开启它、怎么选画风和图像模型，以及怎么制作短片。智能体是一个小型 AI 帮手，只在一个聊天里自动运行。

## Illustrator 做什么

Illustrator 是一个后处理智能体，所以它在 AI 写完每条回复之后运行。它会读最新的回复，判断这一刻值不值得配一张图。值得的话，它会写一段图像提示词（告诉图像模型该画什么的文字），发给你的图像服务。它画出的每张图都会保存到聊天的 **Gallery**(图库)。

它不会每条消息都画。默认情况下，画完一张图之后，要再经过 5 条被采纳的用户消息和 AI 回复，它才能画下一张。每个 Roleplay 聊天都可以改这个数字。切换备选回复或重新生成回复，都不会推进这个计数。如果它判断某一刻不值得配图，就直接跳过。

它可以用在 Roleplay(角色扮演) 和 Game mode(游戏模式) 聊天里。装上它还会一并加入 Conversation(对话模式) 的自拍和[视频消息](../conversation/selfies.md#video-messages)。本指南的设置针对 Roleplay。Game mode 有自己的开关和选项（见 [Game mode](#game-mode-the-game-illustrator-toggle)）。

## 开始之前

Illustrator 负责写提示词，但画图的是另一个图像模型。你需要一个图像模型。见[图像生成服务商与设置](image-providers.md)。

可以用下面的方式给它指定图像模型。

1. 在 **Connections**(连接) 面板的 **Jobs**(分工) 选项卡上设置 **Images**(图像) 这项工作。
2. 或者在 Illustrator 的 **Open setup**(打开设置) 界面里给它单独指定一个图像模型。
3. 或者，在 **Chat settings** 的 Illustrator 卡片上，用 **Image model**(图像模型) 只为这个聊天选一个模型。

找不到任何图像模型时，出图会失败，应用会让你选一个。

## 开启 Illustrator

开始之前：从 **Agent organizer**(智能体管理器) 安装 **Illustrator**。见[智能体概览](../agents/agents-overview.md)。

1. 打开想配图的 Roleplay 聊天。
2. 打开 **Chat settings**(聊天设置)，找到 **Agents**(智能体)。
3. 开启 **Enable agents**(启用智能体)。
4. 在 **Misc agents**(其他智能体) 分组里找到 **Illustrator**，点加号按钮添加。

这时会出现一张 **Illustrator** 卡片，上面是它自己的选项。智能体会额外消耗 Token，也可能让每轮多出几次模型调用。Token 估算只包含智能体指令。

<a id="game-mode-the-game-illustrator-toggle"></a>

### Game mode：Game Illustrator 开关

Game mode 没有 **Prompt mode**(提示词模式) 列表。打开游戏的 **Chat settings**，在 **Agents**(智能体) 下找到 **Illustrator**，开启 **Game Illustrator**(游戏插图生成)。游戏过程中，它会生成场景插图、角色肖像和地点背景。开启后，下方会出现其余选项，例如 **Automatic visuals**(自动视觉内容) 和 **Prompt model**(提示词模型)。

## 选择画风

**Prompt mode** 选择器（卡片上的标签是 **Prompt**）决定 Illustrator 写每段提示词时采用的画风。新的 Illustrator 默认用 **Illustration**(插图)。

| 画风 | 画什么 |
|---|---|
| **Illustration**(插图) | 一张精修完整的场景图，属于通用画风。 |
| **Comic page**(漫画页) | 带分格、对话气泡、旁白框和音效字的漫画页。 |
| **Colored manga**(彩色漫画) | 彩色日式漫画场景，气泡和音效字都经过风格化处理。 |
| **B&W manga**(黑白漫画) | 黑白日式漫画页，勾线加网点阴影。 |
| **Background** | 场景图或定场镜头，画面里没有角色。 |
| **Selfie**(自拍) | 符合角色设定的自拍，或随意一些的人像。 |

成图的最终观感还取决于你的风格方案。见[图像风格方案](style-profiles.md)。

要用另一种画风画一张图，而不改变聊天的选择，就输入 `/illustrate template=` 和画风名称，例如 `/illustrate template="Comic Page"`。见[斜杠命令](../chats/slash-commands.md#illustrate-and-make-artifacts)。

## 选择提示词模型

**Prompt model** 是负责写图像提示词的文本模型，它不画图。在卡片上的 **Prompt model** 列表里选。默认是 **Agent default**(智能体默认值)：如果给 Illustrator 单独指定了模型，就用它；否则用 Agents 模型；再否则用聊天的模型。游戏场景图依次使用场景模型、聊天的模型、Agents 模型。该字段会显示实际将使用的模型，自拍、视频和输入框里生成的图片也使用同一个模型。想让另一个模型来写提示词，就另选一个文本模型。

真正画图的图像模型，就是你在**开始之前**一节里设置的那个。

## 保持角色形象一致

卡片上有两项设置，能让角色在不同图片里看起来一样。两项一开始都是关闭的。

**Attach card appearance**(附带角色卡外貌) 会把每个可见角色保存好的外貌描述加进图像提示词。在 Roleplay 聊天里，它是一个有四个选项的列表。

- **Off**(关闭)
- **Images only**(仅图片)，即通常的行为。
- **Videos only**(仅视频)：短片会加上其中出场角色的外貌描述。这对 **Prompt only**(仅提示词) 短片最重要，因为它没有图片。
- **Images and videos**(图片和视频)：两者都加。

开启后，正在使用 **Image tags**(图片标签) 的角色卡或用户角色会发送这些标签，而不是 **Appearance** 的文字描述。文字描述是给旁白看的、图像模型却读不好时，就可以使用标签。把完整描述留在 **Appearance** 的 **Prose**(文字描述) 标签页，在 **Image tags** 标签页填写更短的标签式版本，并勾选 **Use for image prompts**(用于图片提示词)。标签未勾选或为空时，图像提示词使用文字描述。旁白始终看到文字描述。聊天里生效的 Appearance 替代版本会使用自己的标签或文字描述。

角色卡或用户角色的 **Negative tags**(负向标签) 也以同样的方式交给写提示词的模型。除非某个标签与场景直接冲突，它会把这些标签复制到 NovelAI 上该角色自己的负向提示词里；角色独自出现在画面里时，则复制到这张图的负向提示词里。在其他图像模型上有多个角色时，它们不会进入负向提示词，因为那会影响所有人。Marinara 不会再额外追加任何内容，所以即使 **Prompt grammar**(提示词语法) 设为 **Off**，它们也不会被发送两次（见 [图像风格方案](style-profiles.md#prompt-grammar-modes)）。

**Send avatar references**(发送头像参考图) 会把角色和用户角色的头像或立绘作为参考图发给图像服务，让模型照着画出同一张脸或同一身衣服。不是每个服务都接受参考图。在 Roleplay 聊天里，它和 **Attach card appearance** 一样是一个列表。包含视频时，**First frame**(首帧) 为 **Prompt only** 的短片会从角色的头像或立绘开始，这个选项也会显示为 **Prompt only (avatar from Send avatar references)**。

角色或用户角色如果打开了[角色设定图](../characters/sprites.md#character-sheet)下方的 **Use as reference for illustrations**(用作插图参考)，就会发送这张设定图，代替头像。即使 **Send avatar references** 关闭，设定图也会发送给插图。这时只发送设定图，不发送头像和立绘。如果设定图会发送给能照着图片画出同一个角色的图像服务，例如 NovelAI V4.5 和 V5、GPT Image 或 Gemini，这样的角色卡就不需要填写 **Appearance** 文字：写提示词的模型会把外貌交给设定图。

**Reference pictures go to**(参考图发送给) 决定把参考图交给谁，设定图也包括在内：

- **Automatic**(自动)（默认）：图像模型的连接接受参考图，或者会把参考图转交给接受参考图的连接时，发给图像模型，否则发给写提示词的模型。
- **Image model**(图像模型)：只发给图像模型。连接不接受参考图时，就不发送。
- **Prompt writer**(提示词编写模型)：只发给 Illustrator 写提示词的模型，由它查看图片并在图像提示词里描述看到的内容。
- **Both**(两者)：同时发给图像模型和写提示词的模型。

遇到不能接收参考图的图像连接时，例如 Pollinations 或 V4.5 之前的 NovelAI 模型，可以让写提示词的模型来处理参考图。这需要编写模型能读取图片。如果它拒绝接收图片，请求会去掉图片后重发，直到服务器重启前都不会再向这个编写模型发送图片。连接被标为不支持读图的编写模型也不会收到图片。向编写模型发送图片每次都会消耗 Token。最多发送四张图片：优先使用 `[illustrate: characters="…"]` 点名的角色卡，否则使用聊天里启用的角色和用户角色，然后是它们穿着的[衣橱](../characters/wardrobe.md#reference-pictures)项目的图片，最后是激活的世界书条目的图片。在 **What to carry over from the pictures**(从图片中保留什么) 里，你可以说明编写模型应该照搬什么，例如只要角色外观，不要画风。Roleplay 聊天可以在 **Send avatar references** 下单独设置 **Reference pictures go to**。

你也可以继续使用不接受参考图的图像模型，只把带参考图的图片交给另一个模型来画。见[带参考图时改用另一个模型](image-providers.md#use-another-model-for-pictures-with-references)。

在 Roleplay 聊天里，世界书条目 **Reference images**(参考图) 中的图片也会发给图像模型，前提是这个条目在这次回复中处于激活状态。可以用它们指定图片要照着画的服装、道具或房间。这不需要开启任何设置。只有接受参考图的图像服务才会收到它们。Arli AI、SD Web UI 和 Draw Things 收不到，因为它们会从条目的图片开始画这张图。开启 **Send avatar references** 时，它们和头像一样遵循 **Reference pictures go to**：**Prompt writer** 会改把它们发给编写模型，放在出场角色的图片之后。它们排在 [World Maps](../agents/hierarchical-maps.md) 的 **Location reference image**(地点参考图) 和头像之后，总数不超过六张。**Position**(位置) 设为 **Outlet** 的条目，只有在用到它的 Outlet 时才发送图片，而且从不通过 Gallery 的 **Illustrate**(生成插图) 按钮发送。

<a id="control-how-often-it-draws"></a>

## 控制出图频率

Illustrator 卡片上有一个 **Open setup** 按钮，点开就是完整的设置界面。你可以在那里设置默认的运行间隔，并给它单独指定图像模型。

每个 Roleplay 聊天在 **Chat settings** 的卡片上都有自己的 **Image run interval**(图像运行间隔)（“Messages between automatic images in this chat. 0 means only when you ask.”）。没有单独设置的聊天会使用设置界面里的值，默认是 **5**。卡片会显示 **Using agent default** 或 **Chat override**。按 **Use agent default**(改用智能体默认值) 就能回到默认值。把 Illustrator 加进聊天时，添加窗口里也有同一个字段，只保存到那个聊天。

把 **Image run interval** 设为 **0** 就是仅手动模式。它会停止自动运行，包括自动场景背景，但智能体仍可用于 Gallery 操作。设为正数即可恢复。

要立刻出一张图，打开 **Chat settings**，展开 **Gallery**，点击 **Illustrate**。Illustrator 会立即运行一次，按钮上会显示 **Generating...**。

## 制作短片

在 Roleplay 聊天里，**Chat settings → Agents → Illustrator**(聊天设置 → 智能体 → Illustrator) 中有一个 **Illustrator makes**(Illustrator 生成内容) 设置。

- **Pictures**(图片)（默认）：只生成图片。
- **Pictures and clips**(图片和短片)：当动作是重点时，例如打斗、追逐或物体破碎，Illustrator 还可以把一张新图片做成一段短片。这也包括负责讲故事的模型用 `[illustrate]` 请求的图片。动作描述由 Illustrator 按照视频模型的 **Video prompting instructions**(视频提示词指令) 编写。图片先显示，短片准备好后，Marinara 会把它加到同一条消息里。
- **Clips only**(仅短片)：凡是 Illustrator 原本要显示图片的地方，都改为显示一段短片。它画出的图片会成为短片的起始帧，存进 Gallery，而不出现在回复里。短片失败时，会显示这张图片。

短片使用 **Scene videos**(场景视频) 下的视频模型，每段短片都是一次视频请求。没有可用的视频模型时，即使选了 **Clips only**，Illustrator 也会生成图片。生成图像的自定义智能体也遵循同一个设置。见[场景视频生成](scene-video.md)。

让 Illustrator 生成短片后，会出现 **Video run interval**(视频运行间隔)。它表示一段短片之后，必须经过多少条用户消息和 AI 回复才能生成下一段，并且与 **Image run interval** 分开。

- 选 **Clips only** 时，每次运行都是短片，**Video run interval** 决定 Illustrator 多久运行一次，**Image run interval** 则隐藏。
- 没有设置值的聊天会使用 **Open setup** 界面里的 **Video run interval**，或者 5。
- **0**：Illustrator 不会自动生成短片。`[illustrate]` 请求也一样，只会得到图片。
- 一条回复最多生成 **Max videos per reply**(每次回复的视频数) 段短片（**Settings → Images & video → Video generation**(设置 → 图像与视频 → 视频生成)）。
- 你仍然可以从 Gallery 把图片做成动画。选 **Clips only** 时，消息上的 **Illustrate** 按钮会生成短片。
- 为一条已有短片的回复生成的备选回复算作一条新回复，可以有自己的短片。原来那条备选回复保留它的短片。

**First frame** 在同一区域，决定每段 Roleplay 短片从什么开始：Illustrator 的短片、`/video` 和 Gallery 的 **Video**(视频) 按钮都受它影响。选项有：一张新的 Illustrator 图片、被点名角色的头像或立绘、优先用图片并以头像作为后备，或者不用图片。Conversation 的视频消息使用同一个设置。

- **Clips only** 搭配头像或不用图片：不画图片。短片根据 Illustrator 描述的场景和动作生成。
- **Pictures and clips**：图片仍然显示，只有短片从头像开始或不用图片。
- 没有选择首帧：短片从不专门为自己画一张图片。**Pictures and clips** 会把 Illustrator 刚画的图片做成动画。**Clips only**、`/video` 和 **Video** 只根据场景生成短片。

没有自身图片的短片会描述它点名的每个人，包括你的用户角色。头像首帧从最先被点名的人开始。

从消息的 **Illustrate** 按钮重新运行 Illustrator，同样遵循 **Illustrator makes** 和 **First frame**。

<a id="backgrounds-and-weather"></a>

## 背景和天气

Illustrator 也会绘制背景。在 **Chat settings → Agents**(聊天设置 → 智能体) 里的 Illustrator 卡片上：

- **生成场景背景** 会在故事进入新地点时绘制背景，除非你已经有了该地点的图片。
- **背景的天气变体**(背景的天气版本) 会按故事里的天气重绘当前背景，动态雨雪只出现在房间的窗户上。
- **背景时段版本** 会在故事时段变化时，把当前背景重绘为黎明、白天、日落或夜晚。
- **决策模型检查** 让 Decision 模型在每条回复后检查新地点、新天气或新时段，使背景不必等到运行间隔到了才更新。

这些设置默认全部关闭。见[背景的天气版本](../roleplay/backgrounds.md#weather-versions-of-backgrounds)。

<a id="check-pictures-with-a-decision-model"></a>

## 用判定模型检查图片

使用内置的[能读取图片的判定模型](../connections/decision-models.md#features-that-look-at-pictures)（Liquid d1、Valen 或 Winnow）时，Illustrator 卡片会多出三项设置。它们默认全部关闭，没有这类模型时会显示为灰色，旁边有一个 ⓘ。

- **图片检查** 会查看每张新图片、天气版本和自拍，检查是否画出了要求的内容。自拍还会与角色头像比较。**不符合要求时再生成一张** 会在图片没通过检查时再画一次。**始终生成两张，保留较好的一张** 会画两张并保留更好的一张。每多画一张，就多一次图像生成。
- **Also check**(额外检查)（在 **Picture check** 下）可以添加自己的检查项，每行一条，最多 6 条，例如 `Kaelen has short red hair`。图片中不应出现的内容，以 `not:` 开头，例如 `not: The picture has writing or a watermark`。
- **Skip a picture the newest one already shows**(最新图片已展示的内容不再绘制) 会把聊天里最新的图片和准备绘制的内容比较，如果会与最新图片重复，就不画新图。主动要求的图片始终会生成。
- **Reuse a library background that looks like the place**(复用图库中看起来符合该地点的背景) 辅助 **Generate scene backgrounds**(生成场景背景)：如果图库里没有以新地点命名的背景，判定模型会查看最多 4 张名称中含有相同词语的图库背景，显示其中符合地点的一张，不再画新背景。如果**嵌入**模型能读取图片，比如内置的 Nemotron-3.5-Embed-1B，判定模型会先查看画面最符合地点的 2 张背景，即使它们的名称与地点没有相同词语（见[内置嵌入模型](../connections/providers-reference.md#built-in-embedding-model)）。

在 Conversation 聊天里，Illustrator 卡片上的 **Picture check** 用于自拍。

无法执行的检查算作通过，因此图片会保留。

## NovelAI 上的多角色场景

当 Illustrator 的图像模型是 NovelAI 的 V4、V4.5 或 V5 模型时，写提示词的模型会为每个可见角色加一段角色描述。只有一个可见角色时也一样。每段描述包含该角色的外观、服装、表情和姿势。只有场景布局清晰时，描述才会带上在画面中的大致位置；否则由 NovelAI 自己安排角色。Marinara 会把这些描述与场景的角色列表核对，丢掉无法匹配的，再把其余描述作为 NovelAI 原生角色提示词，和主提示词一起发送。这样可以避免不同角色的发型、服装和其他特征混在一起。通过 **Illustrate** 生成的图片，以及角色用 `[illustrate]` 命令生成的图片，也会得到同样的描述。

V5 最多接受 22 个角色，V4 和 V4.5 最多接受 6 个。可见角色更多时，保留最重要的角色，其余的变成没有名字的背景人物。

固定特征来自 **Appearance** 字段。如果它已经是 Danbooru 标签，就原样复制；如果是普通文字，写提示词的模型会把它转成标签。服装来自角色追踪器运行时记录的当前穿着，同样转成标签。

开启 **Attach card appearance** 后，写提示词的模型还会收到聊天里每张角色卡和每个用户角色的完整 Appearance 文本，所以较长的角色卡和多人角色卡（描述多个角色的卡）的文本不会被截断。以 `[NAME] tags | [NAME] tags` 格式描述多个角色的多人卡会按角色分别列出。模型会把固定特征复制到对应的描述里，把卡片里的服装标签当作可被追踪器或场景覆盖的默认值，并忽略不在场景里的角色。描述返回后，Marinara 只会为写提示词的模型没有写描述的可见角色，在主提示词里追加一行外观描述。如果写提示词的模型完全没有写描述，Marinara 只会为它列为可见的角色追加这一行，并跳过标签已经在主提示词里的角色。

不需要任何设置。只有直接连 NovelAI 自有服务器时才会生成角色描述，代理或其他服务不受影响。开启 **Review image and video prompts**(发送前显示媒体提示词) 后，检查窗口会在主提示词下方列出这些描述，只读。主提示词照常编辑。

## 图库保存与提示词查看

在 **Settings → Images & video → Overall generations**(设置 → 图像与视频 → 通用生成设置) 中，**Save generated images to character galleries**(将生成的图片保存到角色图库) 默认开启。关闭后，聊天插图和自拍就不会再加入图中角色和用户角色的图库。图片仍会显示在聊天记录和聊天 Gallery 里，手动保存到图库也照常可用。已有条目不变。各图库共享图片文件，所以这个设置控制的是哪些图库列出某张图片，不会删除任何文件。

对于新的 NovelAI 插图，图片检查器会先显示场景和风格提示词，再显示各角色的正向描述，用 ` | ` 分隔。保存到图库的提示词也一样。

要用修改过的提示词重画一张插图，而不重新生成回复，打开它并使用 **Regenerate image**(重新生成图片)。见[重新生成图片](scene-backgrounds.md#regenerating-an-image)。

要为较早的 Roleplay 消息或消息范围生成插图，使用 `/illustrate range=12` 或 `/illustrate range=12-18`。见[斜杠命令](../chats/slash-commands.md)。

## 相关指南

- [图像生成服务商与设置](image-providers.md)
- [图像风格方案](style-profiles.md)
- [场景背景与 Gallery 面板](scene-backgrounds.md)
- [智能体：聊天里的 AI 帮手](../agents/agents-overview.md)
- [连接 AI 服务商](../connections/connecting-to-a-provider.md)
