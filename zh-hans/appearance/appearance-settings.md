# 外观设置

**Appearance**(外观) 选项卡决定 Marinara 的外观：颜色、文字大小、聊天布局，以及每种聊天模式的消息样式。

想找别的内容？

- 换一种字体：[自定义字体与 Google Fonts](fonts.md)。
- 聊天背景图：[聊天背景](chat-backgrounds.md)。
- 自定义主题（**Settings → Appearance → Theme library**(设置 → 外观 → 主题库)）：[自定义 CSS 主题](custom-css-themes.md)。
- 角色在聊天里的专属外观：[角色卡 CSS 主题指南](card-css-theming.md)。

## 打开外观设置

1. 打开 **Settings**(设置)。
2. 选择 **Appearance** 选项卡。
3. 选择一个主题，或选择 **All settings**(所有设置)。

主题包括 **App style**(应用样式)、**Theme library**(主题库)、**Text & scale**(文字与缩放)、**Tracker panel**(追踪器面板)、**Conversation presentation**(Conversation 显示)、**Roleplay presentation**(Roleplay 呈现)、**Game presentation**(游戏呈现)、**Atmosphere**(氛围) 和 **Backgrounds**(背景)。

想从头再来，就点击 **App style** 顶部的 **Reset appearance**(重置外观)。它会把整个选项卡恢复成 Marinara 的默认设置，清除当前聊天的背景，并关闭主题库里正在生效的主题。

## 应用外观

### 配色方案和视觉风格

在 **App style** 里，**Color scheme**(配色方案) 下拉菜单有 **Dark**(默认) 和 **Light** 两个选项。应用会立即切换。分别有深色和浅色默认值的颜色会跟随它，直到你设置了自己的颜色。

**Visual style**(视觉风格) 有两张卡片。**Default (Marinara)**(默认) 是带辉光效果的复古 Y2K 风格。**SillyTavern** 是干净极简的风格。它只改变外观，和从 SillyTavern 导入没有任何关系。

### 应用背景和 Accent color

**Accent color** 可以填纯色，也可以填渐变，也就是两种或多种颜色之间的平滑过渡。用 **Reset to default**(恢复默认) 清空输入框，就会回到默认值。

| 设置 | 着色对象 | 默认值 |
| --- | --- | --- |
| **Accent color**(强调色) | 按钮、激活状态的图标、聚焦边框、高亮、面板描边，以及聊天周围的控件。 | **Marinara gradient**(Marinara 渐变)，一种粉、橙、青三色混合的渐变 |

要更改应用主体外壳的背景，请使用 **App style** 中的 **UI editor**(界面编辑器)：

1. 打开显示 **Choose what to change…**(选择要更改的内容) 的下拉菜单，选择 **Whole app**(整个应用)。
2. 点击 **Background**(背景)，选一种颜色或渐变。
3. 点击 **Save**(保存)。

没有已保存的背景时，应用在 Dark 下使用 `#121114`，在 Light 下使用 `#faf8ff`。要恢复，请再次打开 **Whole app**，然后点击 **Reset to default**。

`#121114` 这样的值是十六进制颜色码，一种简写颜色的方式。

有两个开关会改变强调色的表现，同一时间只能开一个。

- **Pulse accent colors**(强调色脉动) 会让强调色动起来。纯色会明暗交替，渐变会在自身的几种颜色之间循环。它默认关闭。
- **RGB mode**(RGB 模式) 会让强调色在彩虹色里循环。你保存的 **Accent color** 保持不变。它默认关闭。

如果设备要求减少动态效果，这两种动画都不会播放。

**Tint menus with the accent color**(用强调色给菜单着色) 默认关闭，开启后会在每个菜单、列表和弹出窗口上盖一层薄薄的半透明强调色，手机上也一样。这层颜色在左上角更浓，向右下角逐渐淡去。它会跟随 **Pulse accent colors** 和 **RGB mode** 一起变色。如果两者都没开，而你的强调色是渐变，就使用渐变的主色。特别亮的强调色在 Dark 下会被调暗一些，特别暗的强调色在 Light 下会被调亮一些，以保证文字清晰可读。浮动窗口保持自己的颜色。

<a id="other-app-style-controls"></a>
### 其他 App style 控件

- **Marinara mouse pointer**(自定义鼠标指针，默认开启) 使用 Marinara 的强调色光标。关闭它就改用系统光标，也可以把光标交给自定义主题控制。
- **Reduce motion and effects**(减少环境动画和特效) 会停止装饰性动画、环境粒子、轮换预览和文字逐渐显现的效果。设备要求减少动态效果时，Marinara 也会这样做。在桌面应用的[托盘图标菜单](../installation/desktop-app.md#use-the-tray-icon)里关闭 **Hardware acceleration**(硬件加速) 时，应用会开启这项设置。你可以再把它关掉。
- **Show dice rolls as text**(以文字显示掷骰，默认关闭) 把每次掷骰显示成一行简短的文字，列出骰子、各自的结果和总数，而不是播放骰子动画。掷骰仍然照常进行，模型和游戏也照样会拿到结果。它在所有聊天模式下都生效，包括技能检定里的掷骰。
- **Desktop sidebar width**(桌面端侧边栏宽度) 设置电脑上侧边栏的宽度，范围为 280 到 480 px。**Chats**(聊天) 以及 **Characters**(角色)、**Settings**(设置) 等面板都在这一个侧边栏里打开。**Reset width**(重置宽度) 会把宽度恢复为 320 px。也可以拖动侧边栏的内侧边缘调整。手机和平板保持全屏面板。
- **Sidebar side**(侧边栏位置) 把侧边栏固定在窗口的 **Right**(右侧，默认) 或 **Left**(左侧)。选择 **Left** 时，顶栏也会镜像排列：**Chats** 和面板按钮移到左侧，**Home**(主页) 移到右侧。手机和平板上的顶栏同样会镜像排列：在竖屏手机上，**More**(更多) 按钮移到左侧，它的菜单也从左侧打开。面板仍以全屏方式打开。
- **Compact app header**(紧凑应用顶栏) 把顶栏和 **Home** 选项卡放在同一行。空间不足时，固定的应用优先显示。
- **Full-width top bar**(全宽顶栏) 把桌面端侧边栏和停靠窗口放在顶栏下方，让顶栏按钮保持原位。
- **Seasonal themes**(节日主题，默认开启) 会在节日期间挂上装饰并切换 Mari。关闭后，节日 Mari 仍会在同样的日子解锁。
- **Chat settings in the top bar**(将聊天设置放到顶栏，默认关闭) 在手机或不足 768 像素宽的窗口上，把 **Chat settings** 按钮从聊天上方移到顶栏，放在 **More** 旁边。所有聊天模式都适用。窗口较宽时，按钮仍然浮在聊天上方。

<a id="chat-widget-style"></a>
### App icon

桌面应用和手机应用可以换成别的图标。浏览器里没有这项设置，Termux APK 里也没有。

1. 打开 **Settings → Appearance → App style**(设置 → 外观 → 应用样式)。
2. 在 **App icon**(应用图标) 下，从七个图标里选一个。

想换回平时的图标，就选 **Default**(默认)。

| 应用 | 在哪里显示你选的图标 |
| --- | --- |
| Android | 主屏幕和应用列表，在你离开应用几秒之后。 |
| iPhone 和 iPad | 主屏幕，立即生效。系统会显示一条提示。 |
| Windows | 窗口、任务栏和通知区域。快捷方式仍显示默认图标。 |
| macOS | 程序坞，仅在应用打开期间。 |
| Linux | 窗口和系统托盘。程序坞和应用菜单可能仍显示默认图标。 |

应用只把这个选择保存在你做选择的设备上。它不在你的备份或个人资料里，你的其他设备也保留各自的图标。更新应用不会改变它。

### 聊天组件样式

**Chat widget style**(聊天小组件样式) 可以改变可移动聊天按钮、窗口和区域的样式，无需 CSS。

1. 打开 **Settings → Appearance → App style**(设置 → 外观 → 应用样式)。
2. 在 **App style** 底部找到 **Chat widget style**。
3. 选择一种样式。

| 样式 | 外观 |
| --- | --- |
| **Default**(默认) | 原本的外观。 |
| **Dottore** | 冰蓝色的仪器边框、浅色金属边缘和切角。 |
| **Prof. Mari** | 金边故事书边框、宝石蓝，以及窗口标题上的原石。按钮与窗口使用相同背景。 |

如果手机应用直接在手机上运行 Marinara，就没有 **Dottore** 样式。

每种样式都有自己的字体，支持浅色和深色模式，并统一设置按钮、窗口和可展开区域的样式。选择样式会重置 **Font**(字体)、**Shape**(形状) 和全部三种颜色。窗口位置保持不变。

以下项目可以单独更改：

- **Font** 和 **Shape** 默认跟随样式（**Preset font**(预设字体)、**Preset shape**(预设形状)），直到你另作选择。**Font** 列表中包含在 Marinara 中安装的字体。
- **Border and button color**(边框和按钮颜色) 改变描边和按钮图标。图标使用渐变的第一种颜色。
- **Background color**(背景颜色) 填充按钮、窗口、可展开区域和可编辑字段。
- **Text color**(文字颜色) 改变小组件文字。标题和标签可以显示渐变，可编辑字段则使用第一种颜色。

每种颜色都有纯色选择器和渐变选项。控件旁的 **Reset color**(重置颜色) 会恢复跟随样式的浅色或深色配色。装饰徽章保留原色。

**Button size (px)**(按钮大小（px）) 可以调整可移动聊天按钮及其图标的大小，而不改变 **Display size**(显示尺寸)。输入 32 到 96 之间的值，或者留空使用默认值。

这些选择会同步到使用同一个 Marinara 服务器的所有浏览器。手机上的 **Chat tools**(聊天工具) 菜单也会跟随小组件样式。

<a id="use-the-widget-style-in-the-chat"></a>
<a id="carry-the-style-into-the-chat"></a>
#### 在聊天中使用小组件样式

颜色选择器下方有三个开关，可将小组件样式应用到聊天。它们初始都关闭，各自独立生效。关闭某个开关会恢复对应部分原本的聊天样式，切换样式则会保留开关的选择。

| 开关 | 应用内容 |
| --- | --- |
| **Use widget font in chat**(应用预设字体) | 为消息、输入框和聊天控件使用小组件字体。 |
| **Use widget shape in chat**(应用预设形状) | 为 Roleplay 消息（经典和视觉小说）、Game 对白框、输入框和控件使用边框形状。Conversation 消息保留自己的形状。 |
| **Use widget colors in chat**(应用预设颜色) | 为这些区域（包括 Conversation 消息）使用边框、背景和文字颜色，自定义颜色和渐变也会生效。引号中的对白保留各角色或用户角色自己的 Dialogue highlight color。由 HTML 构成的消息（例如智能体生成的带样式卡片）保留自身设置的文字颜色。 |

历史记录按钮（**Load more**(加载更多)、**Show newer**(显示更新内容)）和其他聊天控件一样遵循这些开关。在 Game mode 中，它们还覆盖插话、HUD 小组件、地图面板、人物卡、日志、物品栏、战斗面板和对话框。Professor Mari 也能为这些区域创建自定义主题。

自定义主题可以覆盖这些样式。见[现成的聊天窗口样式](custom-css-themes.md#ready-made-chat-window-styles)。

<a id="display-size-and-chat-font-size"></a>
### Display size 和 Chat font size

在 **Text & scale** 里：

- **Display size** 决定这台设备上整个应用的基准字号，改动会立即生效。从以下几档中选一个：

| 选项 | 大小 |
| --- | --- |
| **Tiny**(极小) | 12 px |
| **Small**(小) | 14 px |
| **Medium**(中等) | 16 px |
| **Default** | 17 px |
| **Large**(大) | 19 px |
| **Huge**(特大) | 22 px |
| **Extra large**(超大) | 26 px |
| **Extra extra large**(超超大) | 30 px |
| **Maximum**(最大) | 34 px |

- **Chat font size**(聊天字号) 是一个滑块，控制聊天消息正文的大小，范围从 12 px 到 72 px，默认 16 px。
- **Chat picture size**(聊天图片大小) 决定 Conversation 和 Roleplay 消息中图片的显示大小：**Small**、**Medium**、**Large**（默认）或 **Full**，**Full** 会占满消息宽度，且不限高度。单独调整过大小的聊天或图片会保留自己的大小。请参阅[更改单个聊天的图片大小](#change-the-size-of-pictures-in-one-chat)。在 **Full** 下，只有消息正文中的图片会撑满宽度，附件图片不会放大。
- **Bold dialogue in quotes**(加粗引号内的对话) 默认开启，会加粗聊天消息中引号内的对白，例如 `"I missed you," she said.` 中引号内的文字。对白高亮色仍然生效。关闭它可保留对白颜色，但不加粗。
- **Quote style**(引号样式) 选择如何统一消息框和 AI 回复中的直引号与弯引号。**Straight**(直引号) 是默认选项，保留普通引号。**Typographic**(排版引号) 会改为弯引号和弯撇号。与两个显示开关不同，它会改变输入和保存的文字。
- **Convert LaTeX symbols**(转换 LaTeX 符号) 默认开启，将模型写出的 LaTeX 命令显示为普通符号：`\rightarrow`、`\neq`、`\times` 和 `\alpha` 分别显示为 `→`、`≠`、`×` 和 `α`。代码保持原样，已保存的消息保留原始文本。
- **Use solid colors for inline names**(行内名称强制使用纯色) 使用每个名字渐变中最亮的颜色。需要先在 **Chat settings → Card theming**(聊天设置 → 卡片主题) 中开启行内名字颜色。

**Font**(字体) 下拉菜单也在这个板块。见[自定义字体与 Google Fonts](fonts.md)。

<a id="change-the-size-of-pictures-in-one-chat"></a>

#### 更改单个聊天的图片大小

1. 右键点击消息中的图片。在手机或平板上，请长按图片。
2. 如果只想调整这张图片，请选择 **Only this picture**(仅此图片)。之后取消勾选，图片就会恢复为聊天的大小。
3. 拖动 **Picture size**(图片大小) 滑块。拖到末端时，大小为 **Full width**(占满宽度)。

**Picture options**(图片选项) 按钮也会打开同一个菜单。把指针移到图片上，或在手机上点按消息，就能看到这个按钮。你还可以用这个菜单打开和下载图片。在手机或平板上，如果浏览器支持分享，也可以分享图片。在电脑上，如果你在同一台电脑上或通过 HTTPS 打开 Marinara Engine，还可以复制图片。

要把附件图片从消息中移除，请在菜单中选择 **Remove from message**(从消息中移除)。Marinara Engine 会请你确认。由 Marinara Engine 生成的图片会保留在图库中。你自己添加的图片只保存在消息里，移除后无法恢复。

由角色卡自行设定样式的图片保持卡片设定的大小。如果想恢复浏览器自带的图片菜单，请在 **Settings → General → Input & editing → Right-click context menus** 中关闭 **Chat messages & avatars**。在电脑上，也可以按住 `Shift` 再点击右键。

### 聊天文字的颜色和描边

同样在 **Text & scale** 里：

- **Chat text color**(聊天文字颜色) 是消息正文的主色。默认值在 Dark 下是 `#d4d4d4`，在 Light 下是 `#1a1025`。
- **Default dialogue color**(默认对白颜色) 决定引号内对白的颜色，前提是角色或用户角色没有自己的 Dialogue highlight color。角色或用户角色自己的颜色优先。开启 **Use widget colors in chat**(在聊天中使用组件颜色) 时，对白使用聊天组件样式的文字颜色。
- **Chat interface text color**(聊天界面文字颜色) 决定聊天周围各控件的文字：追踪器小组件、文件夹标签和设置项说明。它的默认值与 **Chat text color** 相同。
- **Text outline / stroke**(文字描边) 会加一圈描边，背景再花也能看清文字。可以设置颜色和 **Width**(宽度)，范围 0 到 5 px。默认 0.5 px，设为 0 就是关闭描边。

清空某个颜色输入框，它就会回到配色方案的默认值。

### 氛围

**Weather effects**(天气效果) 默认开启。它会根据故事里的天气和时段显示天气粒子。这个聊天开启了 **World State**(世界状态) 智能体时，智能体会从故事里读取天气，效果也会随之自动变化。见[智能体：聊天里的 AI 帮手](../agents/agents-overview.md)。在 Roleplay 中，你也可以在 **Chat settings → Background**(聊天设置 → 背景) 的 **Weather effect**(天气效果) 里自己选择效果。故事里的天气发生变化时，World State 智能体会替换你选的效果。

<a id="backgrounds"></a>
### 背景

在 **Backgrounds** 中选择图片并设置 **Background blur**(背景模糊)。**Chat list backgrounds**(聊天列表背景) 会在聊天列表里，把每个聊天的背景作为一条淡化的横幅显示在该行后面。可选 **Active & hovered**(当前和悬停的行)、**Every row**(每一行) 或 **Off**(关闭)。见[聊天背景](chat-backgrounds.md)。

## Conversation 外观

- **Chat layout**(聊天布局)（在 **Conversation presentation** 里）改变 Conversation 消息的样子，并带实时预览。**Linear**(默认) 显示聊天记录式的逐行排列。**Bubbles** 显示即时通讯式的气泡。
- **Custom bubble width**(自定义气泡宽度，默认关闭) 设置宽屏上 **Bubbles** 布局中的气泡最大宽度。关闭时，气泡宽度以每行约 65 至 75 个字符为限，便于阅读。开启后显示 **Bubble width**(气泡宽度) 滑块，可在聊天区域宽度的 40% 到 100% 之间调整，初始值为 75%。设为 100% 时，气泡铺满头像旁边的整行。它适用于你的气泡、角色的气泡和多名角色发言的回复。**Linear** 的消息行本来就占满宽度，保持原样。
- **Custom message box width**(自定义消息框宽度，默认关闭) 会让聊天底部的消息框变窄并居中。开启后显示 **Message box width**(消息框宽度) 滑块，可在聊天区域宽度的 40% 到 100% 之间调整，初始值为 75%。
- 手机和宽度不足 768 像素的窗口在这两项设置中都沿用默认宽度。
- **Avatar shape**(头像形状) 可选 **Circular**(圆形) 或 **Square**(方形)。头像大小不变。
- **Always show swipe controls**(始终显示备选回复控件) 从第一条回复起就显示备选回复的切换箭头和计数。关闭它，就只在重新生成之后才显示。
- **Conversation gradient**(Conversation 渐变) 为所有 Conversation 聊天设置双色背景，**Dark** 和 **Light** 各自保留自己的颜色。**Conversation background image opacity**(Conversation 背景图片不透明度) 决定图片透过这层颜色显示得有多明显。

## Roleplay 外观

**Tracker panel** 负责 Roleplay 追踪器侧边面板的样式。见 [Roleplay 的 HUD 与追踪器](../roleplay/hud-and-trackers.md)。

**World State in the top bar**(将世界状态放到顶栏) 位于 **Tracker panel** 卡片中，默认关闭。开启后，在手机或不足 768 像素宽的窗口上，**World State** 按钮会移到顶栏，在可用空间内居中。点一下打开 World State，再点一下关闭。较宽窗口保持原样。

**Roleplay presentation** 负责 Roleplay 消息的样式。

| 设置 | 作用 | 默认值 |
| --- | --- | --- |
| **Chat position**(聊天位置) | 宽屏时消息和输入框的位置：**Left**、**Center**(居中) 或 **Right**。同一侧打开了侧边栏或 Tracker panel 时，它们会随之移开（见 **Sidebar side**）。手机上聊天始终占满整个宽度。 | **Center** |
| **Visual novel display**(视觉小说显示) | 每次显示一个写完的段落，配上对白半身像和你的立绘。它会改变当前的 Roleplay 聊天，也会改变尚未保存样式的聊天所用的默认值。 | 关闭 |
| **Roleplay messages background opacity**(Roleplay 消息背景不透明度) | 0% 到 100% 的滑块。调低它，背景就会透过消息气泡显出来。 | 90% |
| **Roleplay avatars**(Roleplay 头像) | 每条消息旁边的头像样式：**None**(无)、**Small circles**(小圆形)、**Small rectangles**(小矩形) 或 **Glued side panel**(贴边侧面板)。仅保存在本设备上。 | **Small circles** |
| **Keep avatars in view**(保持头像可见) | 滚动阅读长消息时，让头像一直留在视野内。 | 关闭 |
| **Message avatar scale**(消息头像缩放) | 75% 到 250% 的滑块。仅保存在本设备上。 | 100% |
| **Default sprite scale**(默认立绘缩放) | 50% 到 175% 的滑块。聊天自己设置的立绘尺寸依然优先。 | 100% |

这个板块还有 **Custom chat width**(自定义聊天宽度)、**Always show swipe controls**、**Simplify Roleplay effects**(降低绘制特效：移除会拖慢绘制的透明和阴影效果，让导航保持流畅)、**Show reasoning in messages**(在消息中显示推理)、**Keep reasoning expanded**(保持推理展开)、**Cycle narrator avatars**(旁白头像轮换) 和 **Color narrator avatar borders**(旁白头像边框)（使用各角色的名字颜色，渐变则使用第一种颜色）。**Auto-play paragraphs**(自动播放段落) 及其 **Paragraph delay**(段落间隔)、**Dialogue portrait scale**(对白半身像缩放) 和 **Full-body sprite scale**(全身立绘缩放) 只在开启 **Visual novel display** 时起作用。

## Game 外观

在 **Game presentation** 里，**Portraits and sprites**(肖像与立绘) 有两个滑块：**Dialogue portrait scale**(75% 到 175%，默认 100%) 和 **Full-body sprite scale**(75% 到 275%，默认 135%)。

**Dialogue display**(对白显示) 决定对白框的行为方式。

- **Classic dialogue box**(经典对白框，默认) 只显示当前这一段。更早的内容在 **Logs**(日志) 按钮里。
- **History above dialogue box**(对白框上方显示历史) 会把之前的段落显示在对白框上方，整场会话都可以在那里滚动查看。

**Game text effects**(游戏文本特效，默认开启) 会给富有戏剧性的词语、全大写字母的强调、括号里的插入语和文字特效标签加上动画。关闭它就显示纯文本。

## 只保存在本设备的设置

大多数外观设置会同步到你的其他设备，**Display size**、**Chat font size**、**Roleplay avatars**、**Message avatar scale**、**Pulse accent colors**、**RGB mode**、**Tint menus with the accent color**、**Marinara mouse pointer** 和 **Simplify Roleplay effects** 不会。它们保存在你使用的浏览器里。哪些设置会同步，见[设置总览](../settings/settings-overview.md)。

## 相关指南

- [自定义字体与 Google Fonts](fonts.md)
- [聊天背景](chat-backgrounds.md)
- [自定义 CSS 主题（Theme library）](custom-css-themes.md)
- [角色卡 CSS 主题指南](card-css-theming.md)
- [设置总览](../settings/settings-overview.md)
