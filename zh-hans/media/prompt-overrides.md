# 图像与视频的提示词覆盖

Marinara 制作图片或视频片段时，会按模板为图像模型或视频模型编写提示词。Prompt overrides(提示词覆盖) 让你编辑这些模板，改变向模型描述肖像、自拍、立绘、场景美术、分镜或视频片段的方式。

这些模板只影响图像和视频，两个 **Noodle timeline** 模板除外：它们改变 Noodle 帖子的写法。要改变发给聊天模型的内容，编辑预设：见[预设编辑器与提示词管理器](../prompts/presets.md)。

立绘是一张角色美术图，比如一个表情或一个姿势。分镜是一组插画帧，来自 Game mode(游戏模式) 的一个回合，或一集已完成的 Roleplay(角色扮演)。

开始之前：Prompt overrides 只对会生成图像或视频的功能起作用，而这些功能需要先有一个图像或视频生成账号。没有账号，模板就永远用不上。见[图像生成服务商与设置](image-providers.md)和[场景视频生成](scene-video.md)。

## 找到编辑器

打开 **Settings → Images & video → Prompt overrides**(设置 → 图像与视频 → 提示词覆盖)。点击编辑器标题即可展开。

| 编辑器 | 涵盖的模板 |
| --- | --- |
| **Video prompt templates**(视频提示词模板) | Game 和 Gallery(图库) 的场景视频、Conversation(对话模式) 的视频消息、Conversation Call 的角色片段、会动的 Expression(表情) 肖像。 |
| **Image prompt templates**(图像提示词模板) | Conversation 自拍、Game 的 NPC 肖像、场景美术、分镜提示词、**Noodle post image** 模板、各编辑器里 **Generate with AI**(用 AI 生成) 生成的图像，以及其他图像构建器。 |

## 编辑模板

1. 打开一个编辑器。
2. 从 **Prompt to customize**(要自定义的提示词) 里选一个模板。列表内容取决于编辑器。
3. 看一下旁边的状态标记，再读一读下拉菜单下方的简短说明。
4. 在 **Available variables**(可用变量) 下面，点击变量按钮即可插入。变量写成 `${charName}` 这样的形式。
5. 在 **Template**(模板) 框里编辑文本。
6. 查看 **Preview with example values**(使用示例值预览)，了解 Marinara 如何填充模板。
7. 修正所有 **Unknown variables**(未知变量) 警告。**Available variables** 列表里没有的名字不会被填充。
8. 点击 **Save**(保存)。

你会看到“Prompt override saved”，状态标记随即变成 **Custom active**。

| 状态标记 | 含义 |
| --- | --- |
| **Default** | 没有保存自定义模板。 |
| **Custom active** | 正在使用你保存的模板。 |
| **Custom paused** | 模板已保存，但被关闭了。 |

## 保留模板但不使用

关闭预览下方的 **Use custom template**(使用自定义模板)，再点击 **Save**。Marinara 会使用内置模板，保留你的修改，并显示 **Custom paused**。

## 恢复内置模板

点击 **Reset to default**(恢复默认)。如果已经保存过覆盖，Marinara 会让你确认。状态标记随后回到 **Default**。

## 各编辑器 Generate with AI 按钮用的模板

角色、用户角色、衣橱、立绘和世界书编辑器里的 **Generate with AI** 按钮，各自使用 **Image prompt templates** 中的一个模板：

| 按钮 | 模板 |
| --- | --- |
| 头像 → **Generate with AI** | **Character avatar portrait** |
| **Wardrobe**(衣橱) → 某件物品的 **Images**(图像) → **Generate with AI** | **Wardrobe outfit picture** |
| **Character sheet**(角色设定图) → **Generate with AI**，或 **Gallery**(图库) → **Generate with AI** → **Character sheet**(角色设定图) | **Character reference sheet** |
| **Gallery** → **Generate with AI** → **Background**(背景) | **Character gallery Background** |
| **Gallery** → **Generate with AI** → **Sticker sheet**(贴纸合集图) | **Character sticker sheet** |
| **Gallery** → **Generate with AI** → **Emoji sheet**(Emoji 合集图) | **Character emoji sheet** |
| 世界书编辑器 → 封面 → **Generate with AI** | **Lorebook cover** |
| **Sprites**(立绘) → **Full-body**(全身) → **Generate sprites**(生成立绘) | **Full-body sprite framing**，加在全身立绘模板之后 |

**Character avatar portrait** 和 **Wardrobe outfit picture** 就是风格方案的标签所追加到的那条图像提示词。`${appearance}` 是你在 **Generate with AI** 窗口中填写的外貌。对衣橱物品来说，它是穿着该物品的角色。只有模板里含有 `${appearance}` 时，Marinara 才会发送外貌描述。内置文本取决于图像风格方案的 **Prompt grammar**(提示词语法)。使用 **Natural language**(自然语言) 或 **Hybrid**(混合) 时，以及使用 **Off**(关闭) 风格方案时，它是一句话。使用 **Tags**(标签) 或 **Danbooru tags**(Danbooru 标签) 时，它是标签。如果方案已经带有自己的头像标签，使用标签语法时，内置头像模板就只有 `${appearance}`。你保存的模板，无论语法是什么，都会按你写的原样发送。风格方案已经追加的标签，比如 `upper body`，不会重复发送。见[图像风格方案](style-profiles.md)。

**Full-body sprite framing** 可以保存为空。取景留空时，Marinara 不会在立绘提示词之后追加取景文本。`cropped legs` 这类全身负向标签仍会保留。

## 相关指南

- [图像生成服务商与设置](image-providers.md)
- [场景视频生成](scene-video.md)
- [图像风格方案](style-profiles.md)
- [Noodle 设置与聊天延续](../agents/noodle-settings.md)
- [预设编辑器与提示词管理器](../prompts/presets.md)
- [生成参数](../prompts/generation-parameters.md)
