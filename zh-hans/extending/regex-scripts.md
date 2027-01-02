# 正则脚本

正则脚本是一条查找替换规则，会自动改写聊天里的文字。用它可以清理 AI 的回复、重塑你自己的消息，或者改动模型收到的文字。不会写代码也能用。

Regex 是“regular expression”（正则表达式）的缩写，指一种按规则找出相符文字的搜索模式。模式只需设置一次，之后每条命中的消息都会自动套用。

示例：有些模型会用星号把动作包起来。

```text
*She smiles* Hello there.
```

原样复制这个模式：`\*([^*]+)\*`。把替换内容设为 `$1`，星号就会去掉，中间的文字保留下来：

```text
She smiles Hello there.
```

`$1` 表示“第一对圆括号捕获到的文字”。其他常见用途包括删掉圆括号里的出戏说明、屏蔽某个词，以及修正某个角色的排版怪癖。

## 新建正则脚本

你的全局脚本放在 **Presets**(预设) 面板的 **Regexes**(正则) 选项卡里。

<a id="creating-a-regex-script"></a>

1. 从顶栏打开 **Presets → Regexes**(预设 → 正则)。
2. 点击 **Add**(添加)。完整的编辑器会打开。
3. 在顶部填一个名称。新脚本的名称是“New regex script”。
4. 在 **Find pattern (regex)**(查找模式) 中输入 `\*([^*]+)\*`(见[编辑器字段](#editor-fields))。
5. 在 **Replace with**(替换为) 中输入 `$1`。
6. 在 **Apply to**(应用于) 中保持选中 **AI output**(AI 输出)。默认的 **Only display**(仅显示) 应用模式是稳妥的选择（见[选择脚本在哪里生效](#choose-where-a-script-runs)）。
7. 把 `*She smiles* Hello there.` 粘贴到 **Live test**(实时测试) 中。**Result:** 处应显示 `She smiles Hello there.`
8. 点击 **Save**(保存)。绿色的 **Saved** 提示会短暂出现。
9. 在聊天中检查：AI 回复里有星号包住的文字时，星号不再显示。

如果没有成功：

- **Find pattern (regex)** 下方的红色报错会阻止保存。它会说明模式哪里有问题，例如少了右括号。
- 带有 **Took too long**(耗时过长) 标签的脚本已被停止。见[安全与性能](#safety-and-performance)。

<a id="manage-your-scripts"></a>
### 管理你的脚本

每一行显示脚本名称、一个 **AI** 或 **User** 标签，以及写成 `/pattern/flags` 形式的模式。点击名称或 **Edit regex**(编辑正则) 打开编辑器。用脚本旁边的开关控制它是否运行，或用 **Delete regex**(删除正则) 删除它。没有脚本或文件夹时，选项卡显示“No regexes yet”。绑定到单个角色的脚本存放在角色里。见[把脚本限定给一个角色](#limit-a-script-to-one-character)。

使用 **Search regexes**(搜索正则) 按脚本名称和模式搜索。包含匹配脚本的文件夹会自动打开。搜索时无法拖动脚本调整顺序。

<a id="organize-scripts-in-folders"></a>
### 用文件夹整理脚本

1. 用 **New folder**(新建文件夹) 创建文件夹并命名。
2. 点击脚本所在行的文件夹图标，打开 **Move to folder**(移到文件夹)。
3. 选择文件夹。要移回顶层，选择 **No folder (top level)**(无文件夹，顶层)。

点击文件夹名称可以展开或折叠。关闭文件夹的开关后，里面的脚本会在所有聊天中暂停，文件夹标题会显示 **Paused**(已暂停)。各脚本保留自己的开关设置。已启用的脚本如果位于暂停的文件夹中，开关会变灰，并显示 **Paused by folder**(因文件夹暂停)。暂停的文件夹中的子文件夹也会暂停。删除文件夹会将脚本移到上一级文件夹或顶层，脚本继续按各自的开关设置运行。文件夹里还可以再放文件夹，见[嵌套文件夹](../characters/library-organization.md#folders-inside-folders)。

文件夹不会改变脚本执行顺序。点击 **Execution order**(执行顺序) 按实际执行顺序查看整个列表。拖动脚本的把手可以改变顺序。没有文件夹时，列表已经按执行顺序排列。

### 同时修改多条脚本

1. 打开搜索框旁边的 **More actions**(更多操作，**…**)，选择 **Select regex scripts**。
2. 勾选你要修改的脚本。
3. 点击 **Enable**(启用)、**Disable**(禁用) 或 **Move**(移动)。你也可以导出或删除所选脚本。

**Enable** 只改变各脚本的开关。要让暂停文件夹中已启用的脚本再次运行，请先恢复文件夹。

<a id="editor-fields"></a>
## 编辑器字段

### Find pattern (regex)

搜索模式。只写模式本身，开头和结尾都不要加斜杠。占位文字给出了一个示例：`\*([^*]+)\*`。

### Replace with

用来替换每一处命中的文字。留空就会删掉命中的内容。用 `$1`、`$2` 等复用捕获到的文字。`$0`、`$&` 和 `{{match}}` 会放回整段匹配内容，与 SillyTavern 一样。在捕获记号前面可以使用以下大小写转换：

| 写法 | 结果 |
| --- | --- |
| `\u$1` | 把捕获内容的首字母变成大写 |
| `\U$1\E` | 把整段捕获内容变成大写 |
| `\l$1` | 把捕获内容的首字母变成小写 |
| `\L$1\E` | 把整段捕获内容变成小写 |

字面意义上的反斜杠文本，比如 `C:\Users` 这样的 Windows 路径，会按原样保留。

### Regex flags

一组开关按钮，用来改变模式的匹配方式。新脚本开始时开启 `g` 和 `i`。

| 标志 | 含义 |
| --- | --- |
| `g` | 全局：替换每一处命中，而不只是第一处 |
| `i` | 不区分大小写 |
| `m` | 多行：`^` 和 `$` 在换行处匹配 |
| `s` | dotAll：`.` 也匹配换行符 |
| `u`, `y`, `d` | Unicode、粘连和匹配位置，用于特殊情况 |

### Trim strings

一份可选的待删除纯文本列表。点击 **Add trim string**(添加裁剪字符串) 增加一行，点击 **X** 按钮删除一行。有些固定的文字直接打出来比用模式匹配更省事，这时就用它。

脚本添加了裁剪字符串后，**Trim from**(移除范围) 决定从哪里删除它们：

- **Whole result**(整个结果)：替换后从整条消息中删除，包括模式没有匹配到的部分。新脚本默认使用这一项。
- **Matched text (like SillyTavern)**(匹配的文本（与 SillyTavern 相同）)：只从 `$0`、`{{match}}` 或 `$1` 放回的匹配文本中删除。你在 **Replace with** 中输入的文字和消息的其余部分都保持原样，模式没有匹配到的地方也不会变化。

从 SillyTavern 导入的脚本使用 **Matched text**(匹配的文本)。如果较早导入的脚本删掉的内容太多，见[旧脚本和旧消息](#older-scripts-and-messages)。

### Live test

粘贴示例文本，结果会显示在 **Result:** 下方。**Live test** 只检查查找、替换和裁剪的逻辑。要检查生效环节、文件夹暂停状态、脚本开关、角色范围或深度，请在聊天中试用脚本。模式、替换内容和裁剪字符串里都可以使用 `{{user}}` 和 `{{char}}` 这类宏。在 **Live test** 中它们使用示例值。见[宏](../prompts/macros.md)。

<a id="choose-where-a-script-runs"></a>
## 选择脚本在哪里生效

### Apply to

**Apply to** 决定脚本在聊天的哪一侧运行。至少要保留一个选项。两个都可以选。

- **AI output**：对 AI 回复生效。
- **User input**(用户输入)：对你自己的消息生效。

### Apply mode

**Apply mode**(应用模式) 位于 **Advanced options**(高级选项) 中。它决定改写改变的是什么。新脚本开始时是 **Only display**。

- **Only display**：改变你在聊天里看到的内容。保存的消息和模型之后的上下文保持不变。整理回复的外观时最稳妥。
- **Only prompt**(仅提示词)：改变模型收到的内容，提示词预览里显示的也是这一份。显示内容和保存的消息保持不变。用它去掉模型老是照抄的某样东西。
- **Both**(两者)：显示内容和提示词文字都会改变。

**User input** 脚本的工作方式与处理 AI 回复时相同，也与 SillyTavern 一致。**Only display** 脚本只改变消息在聊天中的显示，消息仍按输入时的原文保存。**Both** 还会改变模型收到的内容，**Only prompt** 则只改变模型收到的内容。从 SillyTavern 导入的消息按输入时的原文保存，因此脚本会对它们生效。

### Execution order 和 Depth range

两者都在 **Advanced options** 中。

- **Execution order**(执行顺序) 是一个数字。数字小的先运行，当多条脚本可能命中同一段文字时，这一点很重要。新脚本开始时为 0，保存时应用会分配下一个空闲编号。要从面板更改顺序，见[用文件夹整理脚本](#organize-scripts-in-folders)。
- **Depth range**(深度范围) 用 **Min**(最小) 和 **Max**(最大) 限定脚本往前作用多远。最新的消息是深度 0，它之前的一条是深度 1，依此类推。两者都留空就在任意深度运行。**Min** 大于 **Max** 时无法保存。

### 群聊

这适用于在 **Individual**(单独回复) 群聊模式的 **Roleplay**(角色扮演) 聊天中选择 **Only prompt** 和 **Both** 的情况。

- 生效环节以接收提示词的角色为准。
- 你的消息和其他角色的消息算作 **User input**。
- 正在回复的角色自己的回复算作 **AI output**，包括同一轮群聊中较早的回复。
- 角色限制仍然决定谁会收到改写后的提示词。被排除在隐藏想法脚本之外的旁白，会保留原本的想法。

## 在消息中显示 HTML

脚本可以把消息的一部分变成 HTML，例如带选项卡的状态面板。Roleplay 消息会显示这些 HTML。新脚本只改变回复，如果要对你自己的消息也生效，请在 **Apply to** 中同时选中 **User input**。让 **Apply mode** 保持为 **Only display**，这样模型就不会读到 HTML。

下面这段 **Replace with** 内容会把捕获到的文字放进一个方框，框里还有一个用来切换颜色的下拉菜单：

```html
<style>
.scene:has(option[value="night"]:checked) { background: #1b2340; color: #dfe6ff; }
</style>
<div class="scene"><select><option value="day">白天</option><option value="night">夜晚</option></select> $1</div>
```

| 消息中的部分 | 要写的 HTML |
| --- | --- |
| 文字、列表、表格、图片 | 常用的 HTML 标签，例如 `<div>`、`<ul>`、`<table>` 和 `<img>` |
| 点击后展开的文字 | `<details>`，里面带一个 `<summary>` |
| 复选框和选项卡 | `<input type="checkbox">` 或 `<input type="radio">`，每个都配一个 `<label>` |
| 下拉菜单 | `<select>`，里面写若干行 `<option>` |
| 弹窗，以及打开弹窗的按钮 | 带有 `popover` 和 `id` 的元素，以及 `<button popovertarget="the-id">` |
| 颜色和布局 | `<style>` 块或 `style` 属性 |

复选框、选项卡或下拉菜单会改变什么，由 CSS 决定。像示例那样使用 `:checked` 和 `:has()` 即可。角色卡 CSS 不能使用 `:has()`，但消息里可以用。

以下内容会从消息中移除：

- JavaScript，以及其他任何会运行代码的内容，例如 `onclick`。
- 表单、文本框、滑块，以及其他所有类型的 `<input>`。
- `!important`、`position: fixed`，以及其他可能遮住应用的 CSS。

每条消息各自独立。文字标签或按钮只对它所在的消息起作用，即使多条消息用了相同的名称也是如此。弹窗只有在你点击它的按钮时才会打开。点击弹窗外部或按 <kbd>Esc</kbd> 即可关闭。

你勾选或选择的内容不会保存。重新加载页面或切换到另一条备选回复后，消息会按原本写好的样子显示。

<a id="limit-a-script-to-one-character"></a>
## 把脚本限定给一个角色

脚本可以属于特定角色，而不是到处都运行。有两种做法。

- 在编辑器中，开启 **Apply to** 卡片里的 **Specific characters**(指定角色)，并选择一个或多个角色。开关关闭时，脚本显示“Applies to all characters”。开关开启时，至少要选一个角色。
- 在角色上：打开角色，进入 **Prompts & scripts**(提示词与脚本) 区域，找到 **Regex scripts**(正则脚本)。这里只列出该角色的脚本，并有自己的 **Create regex**、导入和导出按钮。先保存角色，否则这里会提示还不能添加脚本。

从这张卡片打开完整编辑器会离开 Character editor(角色编辑器)。如果角色有未保存的改动，应用会先提醒你。

<a id="the-per-chat-scoped-regex-scripts-setting"></a>
### 按聊天生效的 Scoped regex scripts 设置

角色限定脚本不会自动在每个聊天里运行。由一项按聊天的设置来控制它们。打开 **Chat settings**(聊天设置)。只有当聊天中至少有一个角色带限定脚本时，**Scoped regex scripts**(限定正则脚本) 区块才会出现。

| 模式 | 效果 |
| --- | --- |
| **Disabled**(禁用)（默认） | 限定脚本关闭，只运行全局脚本。 |
| **Exclusive**(独占) | 每条限定脚本只改变它所属角色的消息。 |
| **Chat**(全聊天) | 每条限定脚本改变聊天中的每一条消息。 |

**Use preset default**(使用预设默认值) 沿用提示词预设的 **Scoped regex default**(限定正则默认模式)。选择一个模式，就会在这个聊天里覆盖它。要让新聊天一开始就使用某个模式，用以下任一方法：

- 把它设为预设的默认值。
- 把它保存进你的[默认设置方案](../chats/settings-profiles.md#choosing-the-default-profile)。
- 选好它，然后点击 **Reset view**(重置视图) 旁边的收藏布局星标（见[为新聊天选择布局](../chats/windows-and-layouts.md#choose-a-layout-for-new-chats)）。

模式下方，面板会列出每个角色的限定脚本，每条都有一个开关。这个开关属于脚本本身，所以会在所有聊天里改变这条脚本。模式控制的是显示侧的脚本。提示词脚本始终跟随正在生成回复的那个角色。

<a id="limit-a-script-to-prompt-presets"></a>
## 把脚本限定给提示词预设

脚本也可以只在使用某些提示词预设时运行。有两种做法。

- 在编辑器中，开启 **Apply to** 卡片里的 **Specific prompt presets**(指定提示词预设)，再用 **Add prompt preset…**(添加提示词预设…) 选择一个或多个预设。之后，只有其中一个预设启用时，脚本才会运行。关闭开关时，脚本会显示“应用于所有提示词预设”。开启时，至少要选择一个预设。
- 在预设上：打开预设，进入 **Regex**(正则) 区域。其中的 **Regex scripts** 卡片列出关联到该预设的脚本。点击 **Create regex** 可创建一条从一开始就关联到该预设的脚本，点击 **Import**(导入) 可关联一个正则文件中的所有脚本，也可以用 **Add existing script**(添加现有脚本) 关联已有脚本。导入的脚本会放进 **Presets → Regexes** 中以预设名称命名的文件夹。

把全局脚本关联到某个预设后，它就不会再随其他预设运行。同一区域还有该预设的 **Scoped regex default**，见[预设](../prompts/presets.md)。

<a id="import-and-replace-scripts"></a>
## 导入和替换脚本

<a id="import-from-sillytavern"></a>
### 从 SillyTavern 导入

Marinara 能读取打包在 SillyTavern 角色卡里的正则脚本。导入角色卡时，**Imported regex scripts**(已导入的正则脚本) 区块会提供两个选择：

- **Character only**(仅该角色)（默认）：脚本保持限定给该角色。
- **Global**(全局)：脚本会加入 **Presets → Regexes**，可在不同聊天中运行。

单个角色的导入对话框和批量的 **Import from SillyTavern folder**(从 SillyTavern 文件夹导入) 流程都会出现这个选择。Marinara 会跳过模式为空或有误的脚本，以及只作用于斜杠命令、World Info 或推理的脚本。要导入纯 JSON 格式的脚本文件，在 **Regexes** 中点击 **Import / Export**(导入 / 导出)，再点击 **Import**(导入)。见[从 SillyTavern 导入](../data/importing-from-sillytavern.md)。

SillyTavern 预设也可能自带正则脚本。[导入预设](../data/importing-from-sillytavern.md)时，它的脚本会关联到该预设，因此只在你使用该预设时运行。每条脚本的开关状态与文件中一致。这些脚本会放进 **Presets → Regexes** 中以预设名称命名的文件夹。用文件夹的开关可以一起暂停或恢复它们。

**More actions**（**…**）中的 **Export regexes to JSON** 会把所有全局脚本保存到一个文件中。要只保存一部分，点击 **Import / Export**，再点击 **Export**(导出)，或在选择脚本时使用 **Export**。正则 JSON 导出会保留各脚本的设置。要同时保留脚本所在的文件夹和暂停设置，请用 **Export profile** 并选择 **Marinara native**。见[导出档案](../data/backup-and-restore.md#export-a-profile)。在 **Regexes** 中导入的脚本会出现在顶层，导入后可移入文件夹。

### 替换正则脚本包

1. 在 **Presets → Regexes**(预设 → 正则) 中，打开 **More actions**（**…**），选择 **Select regex scripts**(选择正则脚本)。
2. 勾选旧脚本包的条目。**Select all**(全选) 会选择整个库，包括折叠文件夹里的脚本。
3. 点击操作栏中的 **Delete**(删除)。Marinara 会要求确认。要先留一份副本，请在删除之前点击 **Export**(导出)。
4. 导入更新后的脚本包。
5. 如果脚本包有自己的文件夹，请把新脚本移入其中。

删除失败的脚本会保持选中，方便重试。未选中的脚本保留不动。要让新脚本只随某些提示词预设运行，见[把脚本限定给提示词预设](#limit-a-script-to-prompt-presets)。

<a id="safety-and-performance"></a>
## 安全与性能

有些模式处理大多数文字都很快，遇到个别文字却可能要搜索好几分钟。Marinara 能从写法上认出其中常见的，并在运行时设置时间上限，以免它们卡住应用。没有认出的慢模式在聊天中没有上限。编辑有时间上限的模式时，**Find pattern (regex)** 下方会显示这行文字：

```text
This regex can take long on some texts. Marinara then stops it and shows the text without it.
```

这只是提示，不是报错。你可以保存脚本，它也会运行。

### 正则耗时过长时

- **在聊天中**：大约一秒后，Marinara 会停止这条正则，并显示未经它处理的消息。你的其他脚本仍会改动这条消息。第一次发生时，会有一条简短的通知指出脚本名称。如果反复出现，这条脚本会一直停用，直到你重新加载页面，或修改它的模式或标志。
- **在模型收到的文字中**：只在这条消息上跳过该脚本。如果带有上述提示的模式在同一份提示词中反复耗时过长，更早的消息也不再用它处理。

在聊天中被停止的脚本会带有灰色的 **Took too long** 标签。在 **Presets → Regexes** 中、角色或预设的脚本列表中，以及编辑器里模式的下方，都能看到它。重新加载页面，或修改模式或标志后，标签就会消失。

### 让正则运行得更快

打开脚本，把处理起来很慢的那条消息粘贴到 **Live test** 中。不断修改模式，直到 **Result:** 正确，并且 **Took too long** 不再出现。问题大多出在以下写法上。这里的通配写法指 `.*`、`\s*` 或 `\w+` 这类部分。

| 写法 | 示例 | 解决办法 |
| --- | --- | --- |
| 一个可重复的分组套在另一个可重复的分组里 | `(a+)+` | 只重复一次：`(a+)`。如果替换内容用到 `$1`，请保留括号 |
| 两个通配写法连在一起 | `\s*\w*` | 去掉其中一个 |
| 三个或更多通配写法，即使中间夹着别的文字 | `<b>.*<i>.*<u>.*` | 用 `[^<]*` 代替 `.*`，让每一部分都在下一个 `<` 处停下 |
| 超过 1000 个字符 | | 拆分成多条脚本 |

<a id="older-scripts-and-messages"></a>
## 旧脚本和旧消息

- 曾被 Marinara 判定为不安全的脚本：旧版本会保留部分导入的脚本，但从不运行它们。现在它们会运行，并受上述时间上限限制。关闭你不需要的脚本即可。
- 较早导入的脚本中的 **Trim from**：在 **Trim from** 出现之前导入的脚本使用 **Whole result**。如果其中某条脚本删掉的内容太多，重新导入它，或切换为 **Matched text**。
- 以前发送的消息：部分旧消息保存的文本里已经写入了 **Only display** 和 **Both** 脚本的处理结果。这些消息按保存时的样子显示，不会重复应用脚本。

## 相关指南

- [宏](../prompts/macros.md)
- [创建和编辑角色](../characters/creating-and-editing-characters.md)
- [从 SillyTavern 导入](../data/importing-from-sillytavern.md)
