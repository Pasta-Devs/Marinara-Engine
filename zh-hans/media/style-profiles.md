# 图像风格方案

风格方案就是一套可以反复使用的“统一画风”，Marinara 在把图像提示词发给图像服务之前，会先用它给每一段提示词定调。头像、肖像、自拍、背景、插图和立绘都能靠它保持同一种观感。本指南介绍如何选择、编辑和测试风格方案。

## 什么是风格方案

每一张生成的图像最初都是一段文字提示词：头像、肖像、Conversation(对话模式) 里的自拍、场景背景、插图和立绘都是如此。风格方案是一组保存好的规则，Marinara 会把它加进那段提示词里。它可以加正向词（想要的效果）、负向词（想避开的效果），还能指定偏好的提示词写法。你选一个方案作为全应用默认，也可以给单个聊天或单个图像模型另行指定。

打开 **Settings → Images & video → Style profiles**(设置 → 图像与视频 → 风格方案) 就能找到编辑器。在侧边栏里，用下拉菜单选择方案。如果设置窗口够宽，编辑器旁边会列出所有方案，还会显示搜索框。

## 内置方案

Marinara 内置了 10 套风格方案，默认使用 **Auto**。每一套都可以编辑，内置方案也能随时恢复成原始值。

下文用到的名词：

- SDXL 指 Stable Diffusion XL，一个流行的开源图像模型，可以跑在自己的电脑上，也可以通过云服务使用。
- checkpoint 指一个训练好的图像模型文件。这里提到的例子有 Illustrious、Pony 和 NovelAI。
- Danbooru 是一个大型动漫图像网站。它那种用逗号分隔的短标签，比如“1girl, long hair, smile”，后来成了给动漫图像模型写提示词的常见方式。

内置方案如下：

- **Off**(关闭)：不添加任何统一画风，语法也默认为 **Off**，保留拼接后的提示词文本，不做清理。如果保存过这个方案，在 **Prompt grammar** 下选择 **Off**，或用 **Reset** 恢复新的默认值。
- **Auto**(自动)：根据角色、游戏、场景和所选图像模型推断出一致的观感。这是默认方案。
- **Anime**(动漫)：通用的动漫风格标签，画面干净。
- **Danbooru / Illustrious**：Danbooru 风格的标签，面向 Illustrious、Pony、NovelAI 这类 SDXL 动漫 checkpoint。
- **Realistic SDXL**(SDXL 写实)：面向 SDXL 模型的自然语言写实描述。
- **Photorealistic**(照片写实)：照片式提示词，皮肤、光照和材质都力求可信。
- **Cinematic**(电影感)：戏剧化的光影和有张力的构图，适合主视觉。
- **Digital Painting**(数字绘画)：概念设计式的笔触和经过设计的光照。
- **Painterly Fantasy**(奇幻厚涂)：柔和的厚涂奇幻插图。
- **Z-Image Turbo Narrative**：紧凑的散文式描述，适合擅长读普通句子的 Z-Image Turbo 系列模型。

## 修改全局风格

除非聊天或图像模型另行指定，默认方案会作用于每一张图像。

1. 打开 **Settings → Images & video → Style profiles**。
2. 选择一个方案。
3. 点击 **Use as default**(设为默认)。按钮上的文字会变成 **Default style**(默认风格)。

选择会立即保存，之后的新图像都会使用它。

## 复制并自定义方案

内置方案可以直接改，也可以用 **Clone**(克隆) 保留原版，另外做一份自己的。

1. 选一个最接近目标效果的方案。选中方案只会打开它供你编辑，不会改变默认风格。
2. 点击 **Clone**(克隆)。Marinara 会创建一个副本并打开它供你编辑。默认风格不变。
3. 在 **General**(常规) 选项卡的 **Name**(名称) 里，改用一个你认得出的名字。
4. 选择 **Prompt grammar**(提示词语法)，下一节会讲。
5. 在 **Style text**(风格文本) 里用大白话写出想要的观感。由 AI 撰写图像提示词时（Illustrator、自拍和 Noodle 都是这样），AI 会参照你的 Style text 来写，而不是照抄。对于其他图像（比如头像），Marinara 可能会把 Style text 原样加进提示词。
6. 在 **Base tags**(基础标签) 下，把想包含的词加到 **Positive**(正面) 选项卡，把想避开的词加到 **Negative**(负面) 选项卡。已有标签的选项卡上会显示一个圆点。
7. 打开 **Per-image tags**(单图标签) 选项卡，给每种图像（头像、肖像、自拍、背景、插图、立绘）补充各自的标签。
8. 要把副本设为整个应用的默认风格，点击 **Use as default**。单独指定过风格方案的聊天或图像模型会继续使用自己的方案。

有两个按钮用来管理方案：

- **Reset**(重置) 只对内置方案有效，作用是把该内置方案恢复成原始值。
- **Delete**(删除) 只对自己新建的方案有效，而且方案总数多于一个时才能用。

<a id="prompt-grammar-modes"></a>

## 提示词语法模式

**Prompt grammar** 告诉 Marinara 图像模型习惯用哪种方式读提示词。选一个和自己模型相符的模式。

- **Hybrid**(混合)：句子和标签混用，通用场合的稳妥选择。
- **Danbooru tags**(Danbooru 标签)：逗号分隔的 Danbooru 风格短标签。最适合 Illustrious、Pony、NovelAI 这类动漫 SDXL checkpoint。
- **Tags**(标签)：逗号分隔的短关键词，不遵循 Danbooru 那套约定。
- **Natural language**(自然语言)：普通句子。最适合读散文的模型，比如 GPT Image 和 Z-Image Turbo 系列。
- **Off**：按原顺序保留拼接后的提示词文本，包括重复标签。图像模型需要精确的标签顺序时，选择这一项。

### 提示词语法：Off

选择 **Off**，可以为任意风格方案关闭语法处理和提示词清理。Marinara 不会拆分或改写输入的文本、去重、协调性别标签，也不会把 `no watermark` 之类的短语移到负向提示词。每个来源内部的空格、换行和标点都按原样保留。

例如，下面这串标签会让每个参与者标记都紧挨着对应的描述：

```text
2boys, 3girls, 1boy, black hair, 1boy, brown hair, 1girl, long hair, 1girl, short hair, 1girl, red hair
```

Marinara 仍会拼接已配置的来源，比如连接前缀、方案标签、生成的文本和外貌覆盖内容。来源之间会加一个逗号和一个空格。**Off** 也会关闭对图像提示词撰写模型照抄的风格指导的清理。它不控制撰写提示词的模型生成什么。

使用 **Off** 时，即使 Illustrator 的提示词模板提到分格或漫画布局，它也会保留你配置的 **Illustration**(插图) 标签。拼接后的负向提示词也会原样保留，不去掉重复的负向词，也不添加默认的禁止文字要求。

会添加风格标签的方案也可以选择 **Off** 语法。内置的 **Off** 方案还会把风格字段留空。已保存的方案会保留现有语法，直到你修改它。

## 预览提示词

在风格方案编辑器的 **Preview prompt**(预览提示词) 选项卡里，你可以查看 Marinara 将要发送的完整内容，不会真的生成图像。

1. 选择 **Image kind**(图像类型)，比如肖像或背景。
2. 在 **Sample input**(示例输入) 里随手写一段提示词。
3. 查看 **Final positive prompt**(最终正向提示词) 和 **Final negative prompt**(最终负向提示词) 两个框。

这个选项卡还会简要说明清理结果。如果没有改动，会显示“No cleanup needed for this sample.”这条提示。如果改动了提示词，会告诉你清理了多少个重复或位置不对的片段。

## Marinara 如何清理提示词

任何图像请求发出之前，Marinara 都会用当前生效的方案编译提示词。使用 **Off** 语法时，只拼接来源，不做清理。使用其他语法模式时，编译器会：

- 去掉近似重复的标签，比如重复出现的质量标签；
- 把“avoid text”或“no watermark”这类简单的否定短语挪进负向提示词；
- 保留你原本的措辞，头像图像除外：头像只留下 Marinara 能识别的简短视觉标签，除非语法是 **Natural language**(自然语言)；
- 按当前生成的图像类型，补上方案里对应的分图像类型标签。

## 处理前后的例子

假设选中 **Danbooru / Illustrious** 方案，把 **Image kind** 设为肖像，并在 **Sample input** 里输入：

```
masterpiece, masterpiece, red-haired knight, no watermark
```

这个选项卡里的 **Final positive prompt** 会显示以下内容：

```
masterpiece, best quality, absurdres, anime screencap, detailed eyes, solo, portrait, upper body, looking at viewer, red-haired knight
```

这里发生了三件事：

- “no watermark”从正向提示词挪进了 **Final negative prompt**，清理说明会把这次改动计入。
- 方案先补上了自己的质量标签和风格标签，再补上肖像标签。结果里的“masterpiece”来自方案自带的标签。你输入的两个因为重复被去掉了。
- 你自己写的“red-haired knight”按原样保留。

如果头像把主体描述弄丢了，可以试试语法为 **Natural language** 的方案，它会保留你原本的措辞。

## 优先级：聊天、连接、全局

Marinara 会从三个地方挑选风格方案，越具体的选择优先级越高。

1. 为当前聊天或游戏选择的方案。
2. 图像模型上设置的风格方案，位于它编辑器里的 **Local image defaults**(本地图像默认值) 下面。
3. **Settings** 里的全局 **Default style**。

**Local image defaults** 部分只对 SD Web UI（AUTOMATIC1111 / Forge）、Draw Things、Arli AI、ComfyUI、SwarmUI、RunPod 和 NovelAI 出现。其他所有服务的图像模型会优先使用聊天的风格方案；聊天没有设置方案时，则使用全局 **Default style**。要给单个模型指定风格方案，打开该图像模型，展开 **Local image defaults**，在风格方案列表里选一个方案。保持 **Use global default** 就是跟随全局选择。当 Marinara 能从模型名猜出合适的方案时，会显示一个“Use ...”按钮，点一下即可套用。

## Professor Mari 生成的图片

Professor Mari 自己编写图片提示词，因此她的 `mari images` 命令会原样发给图像模型。风格方案、单张图片的标签和连接的提示词前缀都不会附加。请她使用你的风格时，她会加上 `--style`，应用图像模型自己的方案；模型没有设置方案时，则使用全局 **Default style**。她也可以加上 `--style <name>` 来指定某个方案。她可以先列出你的方案，读完其中一个的完整内容再选择。

她生成的每张图片都会记录原始提示词、用过的方案（如果有）以及实际发送的提示词，因此她可以告诉你风格改动了什么。

使用 NovelAI V4 或更新的模型时，她会按照与 Illustrator 相同的规则，为图片里的每个角色分别编写提示词，避免混淆角色的外貌。即使模型开启了 **Choose resolution from character count**(根据角色数量选择分辨率) 设置，也会保留她要求的尺寸；只有她没有指定尺寸时，这项设置才会选择尺寸。

## 相关指南

- [图像生成服务商与设置](image-providers.md)
- [Illustrator 智能体](illustrator-agent.md)
- [自拍](../conversation/selfies.md)
