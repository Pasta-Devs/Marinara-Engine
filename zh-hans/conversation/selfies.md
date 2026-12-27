# 自拍

自拍是角色为自己生成的一张图片，并在 Conversation(对话模式) 聊天中发出，就像在聊天软件里分享照片一样。本指南介绍如何开启自拍、选择它的外观、手动请求一张，以及视频消息。

自拍来自可选的 **Illustrator** 包，并使用图像生成。每张自拍都是一次发送给你所选服务的图像请求，因此在你完成设置之前，自拍功能一直关闭。它们不同于 Roleplay(角色扮演) 和 Game Mode(游戏模式) 中的场景图片。

## 开启自拍

**开始之前：** 从 **Agents → Agent Organizer**(智能体管理器) 安装 **Illustrator**，并添加一个图像账号，即用于生成图片的服务的账号（参见[图像生成服务商与设置](../media/image-providers.md)）。

1. 打开一个 Conversation 聊天，然后打开 **Chat Settings**(聊天设置)。
2. 找到 **Agents**(智能体) 部分，然后打开 **Illustrator Settings**(Illustrator 设置)。
3. 开启 **Generated Selfies**(生成自拍)。自拍设置会出现在它下方。
4. 在 **Selfie model**(自拍模型) 中选择一个图像账号，或者留空，改用你的默认 Images 模型，它在 **Connections → Jobs**(连接 → 分工) 中设置。

开启 **Generated Selfies** 也会打开本聊天的总开关 **Commands**(命令)。

只有存在图像模型时，角色才会发送自拍：要么设置了 **Selfie model**，要么有你的默认 Images 模型。两者都没有时，设置中会显示 “Choose a Selfie Provider to let characters generate selfie images.”

如果没有成功：只有安装了 Illustrator，**Illustrator Settings** 才会显示。自拍还需要开启 **Selfies**(自拍) 命令（参见[选择角色可以使用的命令](getting-started.md#choose-which-commands-a-character-can-use)）。

## 自拍设置

以下设置都位于 **Illustrator Settings** 中，且只对当前聊天生效。

- **Selfie model**：负责绘制图片的图像账号。默认值为 **Default Images model**，即 **Connections → Jobs** 中的默认 Images 模型。该字段会显示实际将使用的模型。没有默认 Images 模型时，显示 **None (no default Images model)**。
- **Prompt Model**：撰写图片描述的文本模型。默认值为 **Agent default**(智能体默认值)：优先用 Illustrator 自己的模型，否则用 Agents 模型，再否则用聊天的模型。该字段会显示实际将使用的模型。
- **Image Style**：一组保存好的画风词，例如 “anime”。默认值为高级设置中风格方案的默认风格。参见[图像风格方案](../media/style-profiles.md)。
- **Images Per Generation**：每次生成时，为每张插图或自拍制作多少个变体。
- **Resolution**：图片尺寸。自拍有图像模型时才会显示。默认值为 896x1152。
- **Send Avatar References**：把角色的头像或立绘作为参考图发送。默认关闭。只有图像服务接受参考图时才有效。
- **Attach Card Appearance**：把每个被点名角色卡片上的 **Appearance**(外观) 文字加入提示词。默认关闭。

**Resolution** 可选：512x512、512x768、768x768、768x1024、896x1152 和 1024x1024。896x1152 是一种高的竖构图，适合大多数自拍。

**Send Avatar References** 和 **Attach Card Appearance** 都提供 **Off**(关闭)、**Images only**(仅图片)、**Videos only**(仅视频) 和 **Images and videos**(图片和视频) 选项。

如果角色卡或用户角色正在使用 **Image tags**(图片标签)（编辑器里 **Appearance** 的 **Image tags** 标签页，勾选 **Use for image prompts**(用于图片提示词)），Marinara 会发送这些标签，而不是 **Appearance** 的文字描述。聊天里生效的 Appearance 替代版本会使用自己的标签或文字描述。如果 **Appearance** 是为故事写的，不适合生成图片，就可以用它。开启 **Attach Card Appearance** 且自拍里只有一个角色时，这个角色的 **Negative tags**(负向标签) 会加入负向提示词。群组自拍不会加入。

角色在回复里发送的自拍，也会带上这次回复中激活的世界书条目 **Reference images**(参考图) 里的图片，前提是图像服务接受参考图。这不需要开启任何设置。Stability AI、Arli AI、SD Web UI 和 Draw Things 收不到这些图片，因为它们会把条目的图片作为生成自拍的初始图像。手动请求自拍时，不会发送这些图片。

<a id="ask-for-a-selfie-by-hand"></a>

## 手动请求自拍

在消息框中输入 `/selfie`，或点击聊天 **Gallery**(图库) 中的 **Selfie**。每张自拍都使用 **Selfie model**，并消耗一次图像请求。

1. 输入 `/selfie`，再指定谁要入镜，以及照片要展示什么：
   - `/selfie at the beach`：聊天中的第一位角色在海滩自拍。
   - `/selfie Emma at the beach`：角色 Emma 自拍。如果只有一个角色叫这个名，只写名就行。否则请写全名。
   - `/selfie me in the rain`：你的用户角色在雨中自拍。也可以写 `myself` 或用户角色的名字。
   - `/selfie Emma with="James, me" at the beach`：集体自拍。Emma 拍照，James 和你一起入镜。`with=` 放在拍照人的名字后面，最多可添加 6 人。可以写全名、仅一位角色使用的名，或 `me`。
2. 点击 **Send**。如果当前聊天模式开启了 **Send on Enter**，也可以按 <kbd>Enter</kbd>。如果命令菜单还开着，再按一次<kbd>Enter</kbd>即可发送。
3. 如果开启了 **Review image and video prompts**（**Settings → Images & Video → Overall Generations**），请检查或编辑提示词，然后点击 **Generate**(生成)。取消则不会发送图像请求。

自拍会以入镜人物的一条新消息发出，同时存入图库。你自己的自拍会作为你的消息发出，不会请求回复。如果希望角色回答，请再发送一条消息。之后的回复会像处理角色发来的自拍一样，读到简短的照片内容备注。

编写图像提示词的模型还会附上一句简单的话，说明照片展示了什么。点击图片，可以在提示词上方阅读这句话。之后的回复会读这句话。如果开启了 **Image captioning**，就会改读图片描述模型生成的文字。如果模型没有写这句话，之后的回复会读取提示词的开头。

写照片描述的模型会读取最近的聊天消息，条数与 Illustrator 绘图时相同，由它的 **Agent Budget** 决定。名字后输入的文字最后交给模型，用来引导它绘图。输入 `/selfie me group selfie with everyone` 之类的请求，可以让所有角色入镜。你拍的自拍也会包括你自己。

加号菜单中的 **Selfie**(自拍) 一项会打开执行同一功能的表单。在 **Who's in the picture**(画面中的角色) 下，可以选择任意数量的角色，也可以选择 **Me**。第一个选中的人物发送自拍，其余人物一起入镜。表单会显示要执行的命令，例如 `/selfie "Emma" with="James, me"`。名字含逗号或引号的角色可以作为第一个选中的人物发送自拍，但不能作为其他人物入镜，因为 `with="..."` 列表无法表示这种名字。表单会提示这一点。在 `with=` 中再次写发送者的名字不会有任何效果。

集体自拍由拍照的人发布。画图的模型会知道还有谁入镜。它会按照 **Send Avatar References** 和 **Attach Card Appearance** 设置，根据其他入镜人物各自的外貌和参考图来绘制。他们的 **Negative tags** 不会传给模型。之后的回复会读到 `[Emma sent a selfie with James and Fel: …]` 之类的备注。

命令不会用单词的一部分匹配名字。输入 `/selfie a cozy morning` 时，整段文字都用来描述照片。要确保名字被识别，可以用引号括起来，例如 `/selfie "Emma Frost" waving`。

也可以从图库操作：

1. 打开 **Chat Settings**，展开 **Gallery** 部分。
2. 点击 **Selfie**。如果有多个角色，请在按钮旁边的列表中选择由谁拍摄。
3. 按钮显示 **Generating...** 时请等待。

你会看到 “Selfie generated.”，图片随即出现在聊天中。

如果没有成功：图片已经生成但无法发布时，它会留在图库，你会看到 “The selfie was saved to the Gallery.”。使用 `/selfie me` 前，请先为聊天选择一个用户角色。

## 角色如何发送自拍

角色会自行决定何时发送自拍。你无需输入任何内容。Marinara 生成图片并发布，之后的回复会看到一段简短的备注，说明图片展示了什么。

如果聊天中有在回复之前运行并添加文本的[自定义智能体](../agents/custom-agents.md)（即采用 **Pre-Generation**(生成前) 和 **Context Injection**(上下文注入) 的智能体），撰写图片描述的模型也会读取它们为这次回复写下的内容。因此，负责记录角色身在何处、穿着什么或拿着什么的智能体，也会影响图片。两者不一致时，以自拍自身的描述为准。你手动请求自拍时，不会读取这些备注。

在群聊中开启 **Character Exchanges**（**Chat Settings → Autonomous Messaging**）后，角色也可以与同一聊天中的其他角色一起自拍。在标记里写上这些人的名字，他们都会出现在照片里。如果关闭了 **Character Exchanges**，或者写的名字不属于当前聊天中的角色，照片只会展示发送自拍的角色。关闭 **Character Exchanges** 时，即使角色在自己的回复里请求“group selfie with everyone”，也只有发送角色入镜。你自己输入同样的请求时，它仍表示让整个聊天中的人物一起入镜。

如果没有成功：如果消息中直接显示 `[selfie...]` 文字，请检查聊天是否处于 Conversation 模式，**Commands** 和 **Selfies** 是否已开启，**Generated Selfies** 是否已开启，以及 **Selfie model** 或默认 Images 模型是否已设置。如果生成已开始但失败，请阅读有关图像账号的错误信息。

## 重新生成自拍

1. 点击聊天中的自拍，将其打开。
2. 点击 **Regenerate image**(重新生成图片)（固定按钮旁边的圆形箭头）。
3. 如需要，可编辑提示词，包括 **Character prompts**(角色提示词)。选择一个 **Image model**(图像模型)，或保留 **Chat's image provider**(聊天的图像服务商)。
4. 点击 **Generate image**(生成图片)。

新图片会替换消息中的旧图片，旧图片仍保留在 Gallery 中。每次尝试都会消耗一次图像请求。

<a id="video-messages"></a>
## 视频消息

角色也可以发送一段短视频。请先安装 Illustrator。自拍功能可以保持关闭。

如果想自己请求一段视频，请输入 `/video`，或输入 `/video Aster` 来选择角色。也可以点击聊天 **Gallery** 中的 **Video**(视频)，它会使用在那里选中的角色。短片会作为一条新消息到达，并在聊天中播放。它展示的是对话的最新时刻：撰写短片的模型读取的最近消息数，与 Illustrator 为图片读取的一样（即它的 **Agent Budget**(智能体预算)）。你也可以让 Gallery 中的图片动起来。短片会接续该图片，并归入最新的一条回复。

如果短片无法添加到聊天中，它仍会保存在 Gallery 的 **Videos**(视频) 选项卡下。只有当短片展示了某个角色时，该角色自己的图库才会列出这段视频（参见[角色与用户角色图库](../characters/galleries.md)）。

### 视频设置

打开 **Chat Settings → Agents → Illustrator Settings**，找到 **Video messages**(视频消息)。

- **Generated Videos**：让角色自行发送视频消息。新聊天默认关闭，因为每段短片都是一次视频请求。它也会以 **Videos** 的名称显示在 **Commands** 列表中。
- **Video Run Interval**：在 **Generated Videos** 开启后显示。两段短片之间必须经过的消息数。设为 **0** 会停止自动生成短片。
- **Video model**：视频账号。选择 **Default video provider**(默认视频服务商) 即使用你的默认设置。
- **First frame**：短片开始所用的图片（见下文）。

无论上述设置如何，`/video` 和 Gallery 中的 **Video** 按钮都能使用，并且会忽略间隔。对发送过短片的回复进行滑动切换时，新的备选回复也可以发送它自己的短片。在群聊中，每个角色每条回复可以发送一段短片，直至 **Settings → Images & Video → Video Generation** 下的 **Max videos per reply**(默认为 3)。

**First frame** 的选项：

- **New selfie, or the avatar if no selfie provider**(默认)：自拍已开启且有图像模型时拍一张新自拍，否则使用头像。
- **New selfie, then animate it**：总是先拍一张新自拍，并同时保存到 Gallery。需要开启自拍并有图像模型。
- **Avatar or sprite**：使用头像；没有头像时使用全身立绘。
- **Prompt only (no picture)**：不使用图片。有些 ComfyUI 工作流没有图片就会失败。如果 **Send Avatar References** 包含视频，此选项会显示为 **Prompt only (avatar from Send Avatar References)**，并从头像开始。

开启 **Review image and video prompts** 后，你可以同时检查自拍提示词和短片提示词。

WebP 等其他格式的图片，会先为视频服务转换格式。一条视频消息是一次视频请求；如果从新自拍开始，还会再加一次图像请求。视频提示词由你的 **Prompt Model** 撰写，其指令位于 **Settings → Images & Video → Prompt Overrides**(设置 → 图像与视频 → 提示词覆盖) 下的 **Video prompt templates**(视频提示词模板) 中（见[图像与视频的提示词覆盖](../media/prompt-overrides.md)）。

## 角色提到照片却没有发送时

模型有时会写“给你看张照片”，却漏掉标记。Marinara 能识别英语和德语中常见的预告说法，照样生成自拍。只是答应以后发、附带条件或明确拒绝的照片，不会发送任何内容。

要支持其他说法和语言，请在该聊天的 **Illustrator Settings** 中开启 **Decision model check**(判定模型检查)。之后，凡是提到照片但没有标记的回复，都会由 [Decision model](../connections/decision-models.md)(判定模型)阅读，并判断是否发送自拍。该选项默认关闭，并且需要设置 Decision model。

## 参考：自拍标记

角色在回复中用一个标记来请求自拍。你从不需要输入它。它的形式是 `[selfie]`，可以附带上下文：

```text
[selfie: context="standing beside the river at sunset"]
```

`[selfie: "standing beside the river"]` 和 `[selfie: standing beside the river]` 也可以使用，字母大小写不限。Marinara 会移除该标记，并发布图片。

开启 **Character Exchanges** 后，标记还可以指定其他入镜人物，`context` 可以放在名单的前面或后面：

```text
[selfie: with="Starfire, Raven" context="the three of us on the rooftop"]
```

## 相关指南

- [Conversation 模式：入门](getting-started.md)
- [图像生成服务商与设置](../media/image-providers.md)
- [图像风格方案](../media/style-profiles.md)
