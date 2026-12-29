# 场景背景与 Gallery 面板

AI 生成的场景背景，是 Marinara Engine 在 **Gallery**(图库) 里为当前场景生成的背景图。聊天到了新地点却没有对应图片时，就可以生成一张。Gallery 也能重画或检查聊天中的任何图像。手动挑选的上传图库见[聊天背景](../appearance/chat-backgrounds.md)。每回合自动挑背景的智能体见 [Roleplay 背景](../roleplay/backgrounds.md)。

## 场景背景在哪些模式下可用

场景背景在 Roleplay(角色扮演) 和 Game(游戏) 模式下可用，Conversation(对话模式) 下没有这个功能，所以它的 Gallery 里没有 **Background** 按钮。

开始之前：需要一个图像模型。还没配好的话先去配一个，见[图像生成服务商与设置](image-providers.md)。

<a id="generating-and-applying-a-background-from-the-gallery"></a>

## 在 Gallery 里生成并应用背景

**Gallery** 保存聊天的图像和视频，是 **Chat Settings**(聊天设置) 里的一个区域。在电脑上可以把它弹出为独立窗口，见[将区域弹出为独立窗口](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window)。它的 **Background**(背景) 按钮用于生成当前场景的背景图。

在 Roleplay 里，只要安装了 **Illustrator** 智能体，**Background** 按钮就会显示。不需要把这个智能体添加到聊天里，也不需要启用智能体。和 **Illustrate**(生成插图) 一样，**Background** 按钮只会运行一次 Illustrator，不会因此开始自动运行。

生成背景的步骤：

1. 打开 **Chat Settings** 里的 **Gallery** 区域。
2. 点击 **Background** 按钮。
3. 出图期间按钮文字会变成 **Generating...**。
4. 状态消息显示：“Illustrator is generating a background image for this scene.”
5. 生成完成后，新图会加入背景库，并立刻应用到当前场景。

背景是根据当前场景生成的。在游戏里，这包括题材、设定、地点、天气和时间。生成的背景使用 **Backgrounds** 画布尺寸，默认为 1280 × 720 像素。这个尺寸可以在 **Settings**(设置) → **Images & Video**(图像与视频) → **Canvases**(画布) 下修改。

如果没有成功：如果 Marinara 找不到可用的图像模型，在 Roleplay 中这一步会失败，并给出这条消息：

```
No image model is set for Illustrator or as the Images default in the Connections sidebar.
```

Marinara 会先使用聊天自己的 **Image model**(图像模型)，再使用 **Illustrator** 智能体的模型，最后使用 **Images**(图像) 工作。解决办法：在 **Connections**(连接) 面板的 **Jobs**(分工) 选项卡上设置 **Images** 工作，或者给 **Illustrator** 智能体单独指定一个图像模型。游戏在这里不使用 **Images** 工作：要在游戏的 **Chat Settings** 里开启 **Game Illustrator**，并选择它的 **Image model**。

<a id="the-gallery-section"></a>

## Gallery 区域

**Gallery** 有 **Images** 和 **Videos**(视频) 两个选项卡，每个选项卡都会显示自己包含多少项。在 Roleplay 和 Game 聊天里，**Videos** 选项卡存放场景视频；在 Conversation 聊天里，它存放视频消息。

这个聊天 Gallery 不同于角色卡或用户角色卡上的 Gallery，后者会随卡片长期保存图片。见[角色与用户角色图库](../characters/galleries.md)。

区域顶部的操作按钮只在对应功能适用于当前聊天时才显示：

- **Illustrate**：运行 Illustrator 智能体，单独出一张场景图。见 [Illustrator 智能体](illustrator-agent.md)。
- **Selfie**(自拍)：在 Conversation 模式下生成一张角色自拍。
- **Background**：生成场景背景并应用，也就是上面讲的流程。
- **Video**(视频)：用最近一张插图做一段场景视频。在 Conversation 模式下，它会改为让某个角色发送一条视频消息；见[视频消息](../conversation/selfies.md#video-messages)。
- **Create storyboard**(创建分镜)：在 Storyboard 启用时，为最近一个 Game Mode 回合或已完成的 Roleplay 剧集生成关键帧。
- **View storyboard**(查看分镜)：打开最近一份 Game Mode 分镜。

按钮下方有一个搜索框，用来查找聊天、角色、用户角色和立绘的图像。点击一个结果，就能把它加进你的消息。**Images**(图像) 选项卡上有 **Upload Images**(上传图像) 拖放区。把图像拖上去，就能把自己的图片加进这个聊天的 Gallery。

### 单张图像的操作

在 **Images** 选项卡里把指针移到一张图像上，手机端则点一下，就会看到它的操作项：

- 以完整尺寸打开图像（**Open gallery image**）。
- **Pin to chat**(固定到聊天)：把图像以浮动图片的形式固定在聊天里。拖动它可以移动位置，拖动它的角上手柄可以调整大小。在这个浏览器里重新加载页面时，固定的图片会保持原来的位置和大小。关闭按钮旁边的锁定按钮可以禁止移动图片或调整其大小，直到你解锁。
- **Download image**(下载图像)：把图像保存到设备。
- **Animate illustration**(让插图动起来)：把这张图变成一段场景视频。
- **Copy prompt**(复制提示词)：复制随图保存的提示词。图像没有保存提示词时，这里显示 **No prompt saved** 并且不可点击。
- **Delete gallery image**(删除图库图像)：确认后删除图像。

<a id="regenerating-an-image"></a>

### 重新生成图片

你可以重新生成一张图片，而不必重新生成它所属的回复。这适用于聊天 Gallery 里保存了提示词的图片，例如插图、自拍和分镜画面。

1. 从 Gallery 或图片所在的消息里，以原尺寸打开这张图片。
2. 点击 **Regenerate image**(重新生成图片)（图片右上角的圆形箭头按钮）。
3. 在图片下方的输入框里修改你想改的内容：**Prompt**(提示词)、**Negative prompt**(负面提示词)、图片带有角色提示词时 **Character prompts**(角色提示词) 下每个角色各一个输入框，以及图像模型。
4. 点击 **Generate image**(生成图片)，或者点击 **Cancel**(取消) 保持图片不变。

新图片会成为消息里选中的版本。之前的结果会归在 Gallery 的同一张卡片里，并显示版本数量。每个版本都会保留已保存的提示词、负面提示词和其他生成详情。参考图会根据角色当前的头像重新发送，之后是这张图片最初生成时用到的世界书条目图片。Stability AI、Arli AI、SD Web UI 和 Draw Things 不会收到条目图片。有些较早的图片没有保存负面提示词和角色提示词；遇到这种情况，编辑器会说明。

### 图片版本

打开一组叠放的图片，就能选择版本。在 Gallery 里，点击左右箭头、按左右方向键或横向滑动，可以在卡片之间切换。从聊天消息打开的图片只在它自己那组图片里切换。使用上下控件、按上下方向键或在图片上纵向滑动，可以在当前这组图片的版本之间切换。切换前先缩小图片。滚动提示词不会切换版本。

点击图片、提示词标题栏或收起按钮后，上下方向键就用于切换版本。点击提示词正文或复制按钮后，上下方向键则改为滚动内容。重新生成或编辑时，版本控件也会保持可见。切换版本之前，先应用或清除画好的蒙版；生成期间，控件会暂停使用。

选中的版本会保存下来并显示在聊天里，重新加载后也会保留。重新生成或编辑旧版本时，新结果会加入同一组图片，后面的版本也会保留。分支聊天会单独保存自己的版本选择。

开启 **Save generated images to character galleries**(将生成的图片保存到角色图库) 后，重新生成和编辑得到的图片会沿用原图保存到的角色和用户角色图库。这些图库同样会把版本归成一组。每个图库各自保存自己选中的版本，所以在图库里浏览不会改变聊天里选中的图片。图库条目共用已保存的图片文件，不会额外复制。打开图库时，如果较早的聊天图片组的原始图库条目仍然链接到来源聊天，缺失的版本也会恢复。从已经归组的图库里删除的版本会保持删除状态。

在聊天的 Gallery 里，点击卡片上的 **Delete gallery image**，或查看器里的删除按钮，选择要删除的内容：

- **Delete this version**(删除此版本) 会删除当前显示的版本。如果它是选中的版本，就会显示剩余版本中最新的一个。
- **Delete other versions**(删除其他版本) 会保留当前显示的版本，删除其余版本。
- **Delete entire stack**(删除整组图片) 会删除所有版本，并从聊天里删除对应的图片附件。

这些选项会永久删除已保存的版本。点击 **Cancel** 会保留全部版本。

## 在提示词发出前先检查一遍

Marinara 把背景请求发给图像服务之前，可以先检查并修改提示词。

1. 打开 **Settings** → **Images & Video** → **Overall Generations**(通用生成设置)。
2. 开启 **Review image and video prompts**(检查图片和视频提示词)。

开启之后，每次请求发出前都会弹出 **Review Image Prompt**(检查图像提示词) 窗口，它的说明文字是：“Edit the prompt below before Marinara sends the image request to your provider.”

在这个窗口里可以：

- 修改提示词正文和负面提示词。
- 查看图像类型和尺寸，以及实时的字符计数。
- 点击 **Cancel** 中止，或点击 **Generate**(生成) 发送。

只要有一个提示词框是空的，**Generate** 就不可点击，并显示这条提示：“Every image request needs a prompt.”输入什么就原样发送什么。

## 管理保存下来的背景

每张生成的场景背景都会存进背景库，自己的图像也可以加进同一个库。上传的背景支持 JPG、PNG、GIF、WebP 和 AVIF 文件，单张最大 20 MB。

自己添加的背景可以打标签、改名和删除。标签一律小写，可以包含字母、数字、空格、连字符和下划线，每个最长 40 个字符。内置的游戏素材背景会和自己的背景显示在一起，但不能改名、打标签或删除。

这个库的管理，以及给单个聊天或全局设置默认背景，都在外观设置里完成。完整的图库、选择器和 **Background Blur**(背景模糊) 请看[聊天背景](../appearance/chat-backgrounds.md)。

## 相关指南

- [聊天背景](../appearance/chat-backgrounds.md)：手动挑选的上传图库。
- [Roleplay 背景](../roleplay/backgrounds.md)：每回合自动挑背景的智能体。
- [Illustrator 智能体](illustrator-agent.md)：Roleplay 模式和 Game Mode 的场景插图。
- [图像生成服务商与设置](image-providers.md)：配置图像模型。
- [场景视频生成](scene-video.md)：把 Gallery 里的图像变成视频。
