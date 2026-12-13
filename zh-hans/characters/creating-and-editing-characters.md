# 创建和编辑角色

角色卡就是定义一个 AI 角色的文件：这个角色是谁、说话什么样、长什么样，以及和它的聊天怎么开始。角色卡在 Character Editor(角色编辑器) 里撰写。AI 每次回复都会读取角色卡的各个字段，所以写得越清楚、越具体，角色的表现就越稳定。

## 创建角色

1. 点击顶部导航栏里的 **Characters**(角色)。如果看不到它，先打开 **More**(更多)。
2. 点击 **New**(新建，加号图标)。**Create Character**(创建角色) 窗口会打开。
3. 在 **Name \*** 里输入名字。名字是必填项。
4. 点击圆形头像区域添加一张图片。这一步可以跳过。
5. 点击 **Create**(创建)。

角色卡会以空白字段的状态保存下来，随后 Character Editor 会打开。

6. 打开 **Card**(卡片) 选项卡，写好 **Description**(描述)：这个角色是谁。在 **Dialogue & Greetings**(对白与开场白) 下添加一条 **First Message**(首条消息)，Roleplay(角色扮演) 聊天就从它开场。
7. 点击标题栏里的 **Save**(保存)。

如果手上已经有角色卡文件，就改点 **Import**(导入)。参见[导入和导出角色卡](import-export.md)。

### 和你的角色开始聊天

开始聊天时选中这个角色即可。参见 [Roleplay 模式：入门](../roleplay/getting-started.md)或 [Conversation 模式：入门](../conversation/getting-started.md)。

## Character Editor 总览

Character Editor 会把聊天区域换成一整页的工作区。屏幕较宽时，选项卡以一排按钮横放在标题栏里。在某些中等屏幕宽度下，按钮只显示图标。将鼠标指针移到按钮上即可看到名称。屏幕较窄时，它们会收进名字下方的菜单。选项卡依次是 **Metadata**(元数据)、**Card**、**Player Setup**、**Convo**(对话)、**Lorebook**(世界书)、**Images**(图像)、**Colors**(颜色)、**Voice**(声音)、**Stats**(属性) 和 **Advanced**(高级)。每个选项卡都会跳到同一张长表单里对应的部分，所以也可以直接滚动浏览。

标题栏里放着最常用的部分：

- **Back**(返回) 箭头、头像方块、名字输入框，以及标题或备注输入框，用来写一个简短的标记，比如 `Modern AU version`。下面一行显示作者和版本。
- **Save**。改动之前这个按钮不可用。保存过程中，它会显示 **Uploading…**(正在上传头像)、**Embedding…**(正在把世界书加入角色卡) 或 **Saving…**。
- **Favorite**(收藏) 星标。
- **…**（**More actions**(更多操作)）菜单包含以下操作：
  - **Ask Professor Mari**(问问 Mari 教授)。向 Professor Mari 询问这张卡片的相关问题。
  - **Export character**(导出角色)。参见[导入和导出角色卡](import-export.md)。
  - **Move to Personas**(移至用户角色)，把同一张卡归入用户角色库。见[在 Characters 和 Personas 之间移动卡片](personas.md#move-a-card-between-characters-and-personas)。

  - **Import character as persona**(导入为用户角色)，把这张角色卡复制成一个新的用户角色。参见[用户角色](personas.md)。
  - **Duplicate character**(复制角色)。
  - **Delete character**(删除角色)。

离开编辑器时会先保存改动。如果保存失败，编辑器会保持打开并保留草稿，方便你重试。

有专门指南的选项卡：

| 选项卡 | 指南 |
| --- | --- |
| **Player Setup** | [Player Setup](interactive-onboarding.md) |
| **Convo** | [Conversation Mode 个人资料](../conversation/profiles.md) |
| **Lorebook** | [把世界书关联到角色](../lorebooks/linking-to-characters.md) |
| **Images** | [角色立绘](sprites.md)和[角色与用户角色图库](galleries.md)。见下方的 [Images 选项卡](#images-tab)。 |
| **Colors** 和 **Stats** | [角色颜色与角色扮演属性](colors-and-stats.md) |

下面几节讲 **Metadata**、**Card**、**Images**、**Voice** 和 **Advanced**，以及头像和版本历史。


<a id="images-tab"></a>

## Images 选项卡

**Images** 选项卡集中管理角色在图片中的外观。点击顶部的按钮可跳到对应的区域。

- **Character Sheet**(角色设定图)：用作角色外观的参考图。点击 **Manage**(管理) 创建、上传或选择设定图。打开 **Use as reference image**(用作参考图)，生成图片时会优先使用设定图，其次才使用头像。见[角色设定图](sprites.md#character-sheet)。
- **Selfie instructions**(自拍指令)：可为这个角色的 Conversation 自拍添加指令，例如镜头风格或表情。在 Noodle 和 Slurp 的设置中开启后，它们也可以使用这些指令。见[自拍](../conversation/selfies.md)。
- **Sprites**(立绘)：包含表情、全身立绘和通话片段。见[角色立绘](sprites.md)。
- **Gallery**(图库)：保存附属于角色的图片和视频。见[角色与用户角色图库](galleries.md)。

用户角色的 **Images** 选项卡也有这些区域，只有 **Selfie instructions** 除外。

<a id="metadata-tab"></a>

## Metadata 选项卡

**Metadata** 选项卡放的是身份和整理用的信息。它们方便排序、分享和追踪一张角色卡，大部分不会发给 AI。

- **Character ID**。只读，角色卡保存之后才会显示。点击 **Copy**(复制) 可以复制它。
- **Name**(名字)。显示用的名字。在提示词里它是 `{{char}}`，这是一个占位符，Marinara 会把它替换成角色的名字。
- **Other names**(其他名字)。角色还会用到的昵称、全名或头衔，例如 `Clark Kent, Kal-El, Mr. Kent`。输入多个名字时用逗号分隔，然后按 <kbd>Enter</kbd> 或点击 **Add**(添加)。在 Roleplay 聊天中，这些名字也可以显示为名字颜色。Character Tracker 也会把按其中一个名字追踪的角色关联到这张卡。见[角色颜色](colors-and-stats.md#the-three-colors)。
- **Creator**(作者)。角色卡的作者，分享时用来署名。
- **Version**(版本)。自己设定的版本号，比如 `1.0`。旁边的 **Automatic versioning**(自动版本管理) 开关会在角色卡改动时保留之前的版本，并调高这个数字。只有这个开关开着时，版本历史才会保存快照。
- **Talkativeness**(发言频率)。0 到 100% 的滑块，决定这个角色在群聊里发言的频繁程度。默认是 50%。
- **Tags**(标签)。在添加标签的输入框里输入标签，按 <kbd>Enter</kbd> 或点击 **Add**(添加)。多个标签用逗号分隔。输入框会推荐角色库里已经在用的标签，用得最多的排在最前。点标签上的 X 删除单个标签，点 **Remove All**(全部清空) 删掉全部标签。
- **Creator Notes**(创作者备注)。私人备注，永远不会发给 AI。

**Split description into fields**(把描述拆分到各字段) 是 **Version** 下方的一个按钮。它会把带标签的文字（性格、外观、背景故事、场景、规则、对话示例）从 **Description** 移到各自的字段里。你会先看到一份简短的摘要，应用之后，角色卡会保存为一个新版本。**Description** 为空时这个按钮不可用。

**Version history**(版本历史) 面板也在这个选项卡上。参见[版本历史](#version-history)。

<a id="card-tab"></a>

## Card 选项卡

**Card** 选项卡是主要的写作区域。顶部的跳转链接可以直达各个分区，每个字段都有实时字符计数。

| 字段 | 写什么 | 是否发给 AI |
| --- | --- | --- |
| **Summary**(摘要) | 用于角色库和角色卡预览的简短概述。 | 否 |
| **Description** | 角色的整体身份和定位。 | 每条提示词都会带上 |
| **Personality**(性格) | 性情、说话习惯、行为模式。 | 是 |
| **Backstory**(背景故事) | 经历、出身、重要的人际关系。 | 是 |
| **Appearance**(外观) | 外貌、衣着、视觉细节。也会作为 AI 头像提示词的起点。 | 是 |
| **Scenario**(场景设定) | 和这个角色开新聊天时的默认设定。 | 是 |
| **Public Face**(公开形象) | 不含私密内容的角色卡。 | 仅在宏或设置要求时 |

**Public Face** 写的是其他角色能够看到或知道的信息，例如外貌、举止、身份、声誉和公开的关系。请省略秘密、内心想法、私密经历以及如何扮演角色的指令。这个字段永远不会作为角色卡的一部分发送。提示词只会在你放置 `{{publicFace}}` 宏的位置读取它；用户角色用 `{{personaPublicFace}}`。见[提示词宏](../prompts/macros.md#identity-character-and-persona-macros)。在 Individual 模式的 Roleplay 群聊里，**Others' Public Faces** 会在其他角色的回合发送这段文字。见[Individual 的其他设置](../chats/group-chats.md#more-individual-settings)。智能体的 **Characters** 或 **Persona** 来源设为 **Public Face** 时，会读取这个字段来代替角色卡。见[其他设置](../agents/custom-agents.md#other-settings)。开启 **Send Public Faces** 后，Roleplay 中的 Impersonate 也会读取这个字段来代替角色卡。见[Impersonate 设置](../chats/guided-and-impersonate.md#the-impersonate-settings)。对于用户角色，Roleplay 聊天的 **Send Public Face** 会发送这个字段，代替用户角色卡的其他内容。见[只发送你的公开形象](choosing-your-persona.md#send-only-your-public-face)。

**Appearance** 有 **Prose**(文字描述) 和 **Image tags**(图片标签) 两个标签页。**Prose** 就是外貌描述本身。**Image tags** 存放用于图像提示词的简短标签，例如 LoRA 触发词（一个能开启自定义图像风格的关键词）。输入标签后会勾选 **Use for image prompts**(用于图片提示词)，标签页上的圆点表示正在使用这些标签。勾选且标签非空时，图像提示词会原样使用这些标签，文字描述则作为背景信息保留。取消勾选可以保留标签但不使用它们，图像提示词会改用 **Prose**。AI 头像提示词也会以这些标签为起点。旁白始终能看到 **Prose** 的文字。**Images** 标签页中的 **Go to Appearance**(前往外貌) 可以跳到这里。这个标签页有自己的魔杖按钮。见[用魔杖生成图片标签](#image-tags-from-the-wand)。

标签下方的 **Negative tags**(负向标签，要避开的词) 列出这个角色绝对不能被画成的样子，比如长发角色总被加上刘海时，就写 `bangs`。它们和标签共用 **Use for image prompts**：输入负向标签同样会勾选它。上面的标签留空时，图像提示词仍然使用 **Prose**，再加上负向标签。它们会用在哪里，取决于画面：

- **使用逐角色提示词的 NovelAI**：写进这个角色自己的负向提示词，所以其他角色仍保留刘海。
- **画面里只有这个角色**（插画、自拍、头像、追踪器肖像）：写进这张图的负向提示词。
- **其他图像模型上有多个角色**：不写进共用的负向提示词，因为它会影响所有人。Illustrator 仍会让这些特征不出现在画面里。

对 Illustrator 来说，它们遵循 **Attach Card Appearance**(附带角色卡外貌)。见 [Illustrator 智能体](../media/illustrator-agent.md)。

**Dialogue & Greetings** 一节决定聊天怎么开场、角色说话是什么调子：

- **First Message**。新的 Roleplay 聊天的开场消息。Conversation(对话模式) 和 Game(游戏模式) 聊天开始时没有开场白。
- **Alternate Greetings**(备选开场白)。额外的开场消息。开新的 Roleplay 聊天时，可以挑用哪一条。用上下控件调整顺序，用 X 删除一条。
- **Example Dialogue**(对话示例)。示范角色语气的对话样例。用 `<START>` 分隔每段对话，用 `{{user}}` 和 `{{char}}` 作为占位符。

```text
<START>
{{user}}: Hello!
{{char}}: *waves excitedly* Hey there!
```

开场白和示例消息可以显示角色 Gallery 里的图片。参见[在消息和开场白中复用图库图片](galleries.md#reuse-a-gallery-image-in-messages-and-greetings)。开场白里显示的是其他网站的图片时，**Save images locally**(保存图片到本地) 会在 Gallery 里存一份副本。参见[保存开场白中的网络图片](galleries.md#save-web-images-from-greetings)。

<a id="write-a-card-field-with-the-wand"></a>

### 用魔杖撰写角色卡字段

**Summary**、**Description**、**Personality**、**Backstory**、**Appearance**(两个标签页都有)、**Scenario**、**Public Face**、**Example Dialogue**、**First Message** 和每个 **Alternate Greeting** 的上方都有一个只显示魔杖图标的按钮。它的悬停提示会写明它生成哪个字段。

开始之前：先配置好一个可用的文本连接。参见[连接 AI 服务商](../connections/connecting-to-a-provider.md)。

1. 在字段里写下想保留的想法，例如 `smart, scientist, handsome`，也可以留空。
2. 填好希望 AI 参考的其他角色卡字段。不必先保存。
3. 点击该字段的魔杖。Marinara 会以你的文字为起点，为这个字段请求 100–300 个单词的内容。Example Dialogue 请求的是示例对话。**First Message** 和每个 **Alternate Greeting** 请求的是一条开场消息，不替你决定怎么回应。**Public Face** 没有字数范围：魔杖会改写卡片的其他字段，去掉私密内容，所以长度取决于角色卡。在 **Appearance** 的 **Image tags** 标签页里，魔杖则会把角色卡的外貌转换为一行图片标签。见[用魔杖生成图片标签](#image-tags-from-the-wand)。
4. 编辑结果，然后点击 **Save**。

魔杖使用你的默认智能体文本连接；没有的话，就用默认文本连接。配置好的智能体备用连接仍然适用。

魔杖只替换未保存草稿里选定的那个字段。生成失败时，原有文字会保留。如果等待期间你修改了这个字段，或者切换到了其他角色卡，迟到的结果不会覆盖你的内容。不需要 Professor Mari 也能使用魔杖。

<a id="image-tags-from-the-wand"></a>

#### 用魔杖生成图片标签

**Appearance** 的 **Image tags** 标签页里的魔杖会根据角色卡中的外貌文字生成标签，主要参考 **Appearance** 本身。它会勾选 **Use for image prompts**。

- 输入框里已有、但外貌文字没有说明的标签，例如 LoRA 触发词，会原样保留在这一行的开头。
- 后面是新标签：先是 `1girl`、`1boy` 或 `1other`，再是持久的特征，包括体型、头发、眼睛、皮肤、脸部和印记。没有保留的标签时，这一行就以 `1girl`、`1boy` 或 `1other` 开头。
- 新标签使用小写英文，以逗号分隔，采用图像模型熟悉的 Danbooru 风格（Danbooru 是一个动漫图片网站，许多模型学习过它的标签）。
- 新标签只使用角色卡明确写出的特征。不包括衣着、表情、姿势和地点，因为这些会随场景变化。

这些标签由模型生成，不是从真实的 Danbooru 标签列表中选取的，所以措辞可能不被你的图像模型识别。保存前先检查并编辑这一行。

## 添加头像

头像是角色在聊天里和角色库里显示的那张图片。

### 上传图片

1. 点击编辑器标题栏里的头像方块。
2. 选一个图片文件。新图片会立刻显示出来。

角色有了头像之后，**Metadata** 选项卡上会出现头像裁剪工具。用它可以在圆形框里移动或缩放图片，也可以移除头像。

### 用 AI 生成头像

开始之前：添加一个图像生成连接。只有配置了图像生成连接，AI 头像按钮才会出现。参见[连接 AI 服务商](../connections/connecting-to-a-provider.md)。

1. 把鼠标移到头像方块上，点击魔杖按钮。**Generate Character Avatar**(生成角色头像) 窗口会打开。
2. 选择一个 **Image Generation Connection**(图像生成连接)。
3. 检查或修改 **Avatar Prompt**(头像提示词)。勾选 **Use for image prompts** 且 **Appearance** 的 **Image tags** 非空时，就以这些标签为起点。否则依次使用 **Appearance**、**Description**、**Personality**，取第一个有内容的字段。
4. 如果角色卡已经有头像，可以勾选 **Use current avatar as a reference**(用当前头像作参考)。
5. 点击 **Generate**(生成)。想再试一次就点 **Regenerate**(重新生成)。
6. 对结果满意后，点击 **Use Avatar**(使用头像)。

图片尺寸取自图像生成设置里的 **Portraits**(肖像) 图片尺寸，默认是 1024 × 1024。如果开启了 **Expose media prompts before sending**(发送前显示媒体提示词)，每次请求前都会多出一步提示词审阅。

## Voice 选项卡

**Voice** 选项卡设置 Text to Speech(语音合成) 朗读这个角色时的声音。

- **Voice**。这个角色用的声音。改动会立刻保存，不需要点 **Save**。这个设置与 **Connections** 中 **Voice** 工作设置里的该角色条目同步。留空则使用默认声音。如果某张名字匹配的角色卡设置了声音（比如某个 AU 副本对应的原版卡），这个字段留空时会显示那个声音，因为这张卡也会用它。
- **Preview**(试听)。用这个声音播放一句简短的台词。台词会说出角色的名字，设置了 **Phonetic name**(读音名) 的话就改用它。
- **Phonetic name**。可选的拼写，只用来纠正发音。它属于角色卡本身，所以要点击 **Save** 才能保留。

如果 Text to Speech 没有开启，或者所有角色共用一个声音，**Voice** 字段的位置会换成一段简短的说明。所有角色共用一个声音时，说明里会提供 **Use a voice per character**(为每个角色单独配声)。**Open Text to Speech settings**(打开语音合成设置) 会打开 **Connections** 中 **Voice** 工作的设置。参见 [Text to Speech (TTS) 设置](../media/tts-setup.md)。

## Advanced 选项卡

**Advanced** 选项卡放的是提示词控制项。普通角色可以全部留空。它们在 Conversation、Roleplay 和 Game 三种模式下都会生效。Conversation 或 Game 预设会改变外围的提示词，但不会让角色的 Post-History Instructions 或 Depth Prompt 失效。

- **System Prompt**(系统提示词)。针对这个角色的指令，会通过当前预设的角色块、Conversation 的角色上下文或 Game 的角色卡加进去。它不会替换聊天本身的主系统提示词。
- **Post-History Instructions**(历史之后的指令)。放在聊天历史之后、紧挨 AI 开始写之前的文字，比如“Stay in character”。
- **Depth Prompt**(深度提示词)。注入到聊天历史里的文字。**Depth**(深度) 是往回数多少条消息：0 是紧跟在最新一条消息之后。默认是 4。**Role**(消息角色) 可选 **System**、**User** 或 **Assistant**。默认是 System。

**Regex Scripts**(正则脚本) 一节放的是只对这一个角色生效的查找替换脚本。参见[正则脚本](../extending/regex-scripts.md)。

<a id="use-an-alternative-field-in-selected-chats"></a>

## 在选定聊天中使用替代字段

替代字段能让同一个角色在选定的聊天里使用不同的描述、外观、背景故事或其他细节，其他聊天则继续使用原样。七个角色卡字段下方各有 **Add Alternative Field**(添加替代字段)。

1. 在想调整的字段下方点击 **Add Alternative Field**。Marinara 会把这个字段的文字复制到新建的替代字段里。
2. 可选：点击它的标题，例如 **Backstory alternative 1**(背景故事的第 1 个替代版本)，输入一个名字，例如 `Young`。名字最多 60 个字符。名字留空则保留带编号的标题。
3. 编辑替代字段。它有自己的魔杖，会以替代字段的文字为起点，不会改动原始字段。
4. 打开 **Active in 0 chats**(在 0 个聊天中启用)，勾选要使用它的聊天。列表只显示包含这个角色的聊天。
5. 点击 **Save**。

也可以直接在聊天里选择。打开 **Chat Settings**(聊天设置)，展开 **Card Field Alternatives**(卡片字段替代版本)。这里会列出这个聊天的用户角色，以及聊天里每个带替代版本的角色，每个字段对应一个菜单。选择 **Original**(原始)，或者按名字选择一个替代版本。卡片会立即保存，这个选择从下一条回复开始生效。聊天里没有任何替代版本时，这个区域不会显示。

规则：

- 每个聊天的同一个字段只能用一个替代版本。在另一个替代版本里勾选某个聊天，或者在 Chat Settings 里选择另一个替代版本，都会把它移到那边。
- 一个聊天都不勾选时，替代字段会保持停用，留待以后使用。
- 留空的替代字段会清空它所在聊天里的对应字段。
- **Appearance** 的替代版本有自己的 **Prose** 和 **Image tags** 标签页，也有自己的 **Negative tags**。在使用该替代版本的聊天里，它的标签和负向标签会替换角色卡的标签和负向标签。标签为空或未勾选时，图像提示词使用替代版本的文字描述，绝不会使用角色卡的标签。新建替代版本时也会复制角色卡的标签。它的 **Image tags** 标签页有自己的魔杖，会读取替代版本的文字描述和标签。
- 聊天专属的场景和图像外貌覆盖设置仍然优先。
- **Summary** 的替代版本仍是元数据，不会发给 AI。
- 角色离开某个聊天时，它的分配会暂停；重新添加这个角色后会恢复。
- 角色卡导出、导入、复制，以及角色与用户角色之间的转换，会保留替代文字，但清除聊天勾选。整份档案的备份会保留这些勾选。

要删除替代字段，点击它的垃圾桶按钮，确认 **Delete**(删除)，然后点 **Save**。它的聊天会重新使用原始字段。删除替代字段绝不会删除原始字段。

<a id="dress-a-character-with-the-wardrobe"></a>

## 用衣橱给角色换装

**Wardrobe**(衣橱) 就在 **Card** 选项卡的 **Appearance** 下方。它保存聊天可以选用的造型，不必复制整段 Appearance：

- **outfit**(服装) 补充 Appearance。在穿着它的聊天里，AI 先读取 Appearance，再读取 `Outfit (name): …`。
- **transformation**(变身形态) 替换 Appearance，例如狼人形态、强化形态或伪装。AI 会读取 `Form (name): …` 来代替 Appearance，默认服装也会随之脱下。在聊天里选择的服装仍然可以穿在它外面。

没有正文的项目也有效。AI 会改读它的描述；没有描述时，读取勾选的图片标签，例如 `Outfit (Pyjamas): striped flannel pyjamas`；这些都没有时，则读取 `Current outfit: name`。没有正文的变身形态不会替换 Appearance：角色卡的 Appearance 和默认服装都会保留，后面再加上变身形态的那一行。只有名字和立绘文件夹的造型也不会丢失。

聊天选用造型之前，一切都不会改变，所以平常的玩法照旧。唯一例外是下文的**默认服装**。

1. 点击 **Add outfit**(添加服装) 或 **Add transformation**(添加变身形态)。
2. 可选：点击它的标题，例如 **Outfit 1**(服装 1)，输入 `Pyjamas` 之类的名称。名称最多 60 个字符。
3. 可选：填写一行 **Description**，例如 `white terry bathrobe`，最多 120 个字符。它会显示在 **Chat Settings › Wardrobe**(聊天设置 › 衣橱) 中该项目的菜单下方，Character Tracker 会读取它来选择项目。穿着该项目时，或关键词标签提到它时（见下方的 **Keyword tags**(关键词标签)），故事会在简短的 `<current_wardrobe>` 提醒里看到这段描述。
4. 在 **Prose** 标签页写下外观，也可以先写几个词，让魔杖补全（见下方的**用魔杖补全项目**）。随时都可以在 **Outfit**(服装) 和 **Transformation**(变身形态) 之间切换。开关旁的 **?** 会解释两种选项。
5. 可选：打开 **Image tags**，像 Appearance 一样添加图片提示词的标签和 **Negative tags**。
6. 可选：在 **Sprites** 下选择一个立绘文件夹，例如 `Pyjamas` 文件夹。菜单会列出表情和全身立绘文件夹；同名的面部和全身文件夹合为一个选项。只有一种立绘的文件夹会注明，例如 `Beach (full-body only)`。在 **Images** 选项卡的 **Sprites** 下创建文件夹。
7. 可选：打开 **Images**，点击 **Add image**(添加图片) 可添加最多四张造型图片，每张都可以写说明；也可以点击 **Generate with AI**(用 AI 生成) 来绘制一张（见下方的**生成项目图片**）。
8. 可选：在 **Tags** 下输入 `date, sportswear` 之类的标签，按 Enter 或点击 **Add**。字段下方的列表会推荐这张卡其他项目的标签。点击某个标签，把它设为**关键词**：它会发光并显示钥匙图标。见下方的 **Keyword tags**。
9. 可选，仅限服装：点击删除按钮旁边的星标，把它设为角色卡的**默认服装**。只能有一套默认服装；给另一套加星标会转移默认标记。
10. 点击 **Save**。

**用魔杖补全项目**：当前打开的项目中，**Prose** 和 **Image tags** 那一行末尾的魔杖只改写这个项目，不会创建新项目。先创建一个项目，随手写几条信息，例如名称 `outfit a for beach` 和一行正文，再点击魔杖。在 **Prose** 中，它根据项目现有内容写出名称、**Description** 和正文，并参考角色卡的 **Description** 和 **Appearance**。服装只写角色穿在身上或随身带着的东西。变身形态则描述变身后的完整外观。已经像正式名称的名字（例如 `Beach bikini set`）会保留，临时起的名字会被替换。在 **Image tags** 中，魔杖会写出项目的标签：服装只需衣着标签，因为角色卡的标签已经描述身体；变身形态则需要完整外观的标签，用于替换角色卡的标签。项目正文没解释的旧标签（例如 LoRA 触发词）仍排在前面，**Negative tags** 不变。它使用角色卡魔杖的同一个连接（见[用魔杖填写卡片字段](#write-a-card-field-with-the-wand)），只改动未保存的草稿。如果运行期间编辑了这些字段或切换了卡片，迟到的结果不会覆盖你的改动。

**生成项目图片**：在项目的 **Images** 中点击 **Generate with AI**。头像生成器会打开，构图从头到脚，以便显示整套服装。提示词按聊天只穿戴这一个项目时的发送方式填写：**Appearance** 后加上服装，或者只用变身形态。角色卡使用图片标签时，就用相应的标签和负向标签。可以用卡片头像作为相貌参考。点击 **Add to Pictures**(添加到图片) 可把结果加入项目图片，再给它写说明或勾选 **Avatar while worn**。

**默认服装**是聊天没有选择服装时角色穿的衣服，例如平常的衣着。它和选中的服装一样：AI 在 Appearance 之后读取它，它的图片标签、立绘文件夹和参考图也会生效。不过它不会反复提醒：选中的服装还会在聊天历史之后重复给 AI，免得旁白忘记，默认服装则不会，所以故事可以自由换装。在聊天里选择另一套服装会替换它；再次选择 **Default (name)**(默认（名称）) 就能恢复。**None**(无) 会完全脱下服装，包括默认服装，让聊天按角色卡原样读取 Appearance。穿着有正文的变身形态也会脱下默认服装，因为它自带外观，可能有衣服，也可能没有。菜单还会按默认服装自己的名称列出它：从那里选择，会把它作为完整选择穿上，包含提醒，并且在任何变身形态下都保留。

**Keyword tags** 会在故事情境适合时，提起角色拥有但没有穿着的服装和变身形态。最近两条消息中只要有一条提到某个关键词（完整单词，不区分大小写），`<current_wardrobe>` 提醒就会列出该项目及其描述，例如 `Saved outfits Miyu owns that fit the scene, to use only if the story calls for a change` 或 `Forms Miyu can take that fit the scene, to use only if the story calls for one`。每回合每个角色最多列出三个项目；匹配更多时，例如多套带 `casual` 标签的服装，会轮流出现。已经穿着的项目绝不会列出，标签本身也绝不会发送给 AI。

想在聊天里选择角色的穿着，打开 **Chat Settings**，展开 **Wardrobe**。每个拥有衣橱项目的角色和用户角色都会有一个 **Outfit** 菜单；角色卡有变身形态时，还会有一个 **Form**(形态) 菜单。选 **None** 脱下服装，选 **Original** 移除变身形态。角色卡有默认服装时，菜单还有 **Default (name)**，聊天未另选服装前就穿这套；同一套服装也会按自己的名称列出，供完整选用。选中了有正文的变身形态时，菜单改为从 **None** 开始，因为变身形态会脱下不带提醒的默认服装。每个菜单只清除自己的选择，两项都清除后，角色卡就恢复原样。选择保存在聊天中，不保存在角色卡上，从下一条回复开始生效。

Character Tracker 可以替你更换服装和形态。在它的 **Wardrobe** 设置中开启 **Change outfits and forms from the story**(根据剧情更换服装和形态)。回复里有角色换衣或变身时，追踪器会从该角色的衣橱里选择匹配的服装或形态，并用一条简短提示说明改动。它也可以脱下服装，用于没有任何服装项目能够描述的衣着（例如洗澡后穿浴袍）：角色就会穿追踪器在 **Outfit** 字段里写的衣服，默认服装也不再穿着。点名默认服装，会不带提醒地恢复它；如果当前是有正文的变身形态，则把它作为显式选择穿在形态外面。结束变身会恢复原本的形态。它不会更改用户角色。想用同样的方式为用户角色更换服装或形态，请在 **Persona Stats** 中开启同一个设置。如果用户角色也是聊天中的角色之一，仍由 Character Tracker 处理。名称不匹配任何项目时，保留原来的选择。在追踪器里锁定角色的 **Outfit** 字段可以保留服装，锁定 **Appearance** 字段则保留形态。旁白从下一条回复起才能看到新服装。切换备选回复或重新生成回复都不会撤销改动；想换回去，就在 **Wardrobe** 里重新选择服装。

图像提示词如何使用它：

- 角色卡使用 **Image tags** 时，服装勾选的标签会跟在后面。没有勾选的标签时，改为添加它的正文。它的 **Negative tags** 会加到角色卡的负向标签里。
- 变身形态勾选的标签和负向标签会替换角色卡的标签。没有这些标签时，图像提示词使用变身形态的正文，绝不使用角色卡的标签。变身形态既没有正文，也没有勾选的标签时，则保留角色卡的标签。
- 场景里的描述仍然优先于衣橱，包括 Character Tracker 的服装描述行。

立绘如何使用它：聊天穿着某个关联了立绘文件夹的项目时，会立即显示那个文件夹里的立绘，以及同名的另一类文件夹（表情或全身立绘）的立绘。**Expression Engine**(表情引擎) 也会从中选择。服装文件夹缺少某个表情时，会从未归类的立绘里取，再没有则从其他文件夹取。变身形态只显示自己文件夹里的立绘；只有它没有面部立绘或没有全身立绘时，才会从其余立绘里取对应的一类。变身形态和服装同时穿着时，变身形态的文件夹优先。已删除的文件夹视为没有文件夹。用立绘制作的 2D 虚拟形象也采用同一个文件夹；保存好的 PNGTuber 设置会在文件夹有对应面部立绘时，显示那个版本。

旁白如何使用它：聊天里有穿着项目时，提示词会在聊天历史之后，以简短的 `<current_wardrobe>` 提醒结尾。它为角色和用户角色穿着的每个变身形态和服装各写一行，使用描述，没有描述则使用正文开头（例如 `Raven has taken the "Possessed" form: white hair, red glowing eyes, horns, dark aura.`），并说明形态会改变角色的外观，服装会替换其中的衣着。完整造型仍留在 Appearance 里。**Keyword tags** 提起的项目跟在后面。没有穿着任何项目、也没有匹配关键词的聊天，不会得到这段提醒。在 Roleplay 里想把提醒放到别处，可以在[预设](../prompts/presets.md)里添加 **Current Wardrobe**(当前衣橱) 标记并拖到所需位置；隐藏标记即可省略提醒。

项目没有穿着时，它的文件夹不会进入 Expression Engine 按普通名称选取的范围：普通的 `neutral` 会显示未归类的 `neutral`，不会显示服装的 `neutral_white`。引擎仍能看到这些立绘，并按完整名称选择它们；只有那个文件夹拥有的表情也仍会使用。没有项目关联的文件夹照常工作。在 **Images › Sprites**(图像 › 立绘) 中，关联的文件夹会显示 **Outfit · White Raven**(服装 · White Raven) 之类的徽章；点击它即可在 Wardrobe 里打开该项目。回到项目里，文件夹选择器下方的 **Show White Raven in Sprites**(在立绘中显示 White Raven) 会打开该文件夹。

参考图如何使用它：开启 **Send Avatar References**(发送头像参考图) 时，Illustrator、自拍和短片（从头像开始的短片除外）会在头像或 Character Sheet 之后发送穿着服装的参考图；穿着变身形态时，则用它的第一张参考图替换头像或 Character Sheet。关闭了 **Reference for image generation**(用作图像生成参考) 的图片绝不会发送（见下文）。对于 Illustrator，它们遵循 **Reference pictures go to**(参考图发送给)，因此它的提示词编写模型也能看到（见 [Illustrator](../media/illustrator-agent.md)）；自拍始终和头像一样，把它们发送给图像模型。每个角色自己的图片排在最前，服装图片填满剩余位置。Stability AI 这类从第一张参考图开始生成的图像服务，只会收到变身形态的第一张参考图。以头像为首帧的短片不发送任何衣橱图片：它从头像开始，没有头像则从立绘开始。重新生成图片时，会再次发送相同的图片，但仍受这次所用连接接受范围的限制：从第一张参考图开始生成的连接，只会收到变身形态图片。导出的角色卡会携带这些图片。在 NovelAI V5 上，服装图片里是别人穿着这套衣服时，勾选图片下方的 **Only the outfit**(仅服装)：NovelAI 就会只参考衣服，不参考那个人的脸（见[图像服务商](../media/image-providers.md)）。

**用图片作头像**：打开服装或变身形态的 **Images**。也可以点击项目那一行的圆形图片来打开。在某张图片下方勾选 **Avatar while worn**(穿着时用作头像)。想像头像那样调整取景，点击 **Adjust crop**(调整裁剪)。聊天穿着该项目时，这张图片会替换角色或用户角色的头像。它会显示在消息旁边（旧消息也一样）、聊天标题栏和追踪器肖像里。角色卡保留自己的头像：资料库显示普通头像，其他聊天各自采用自己的衣橱选择。穿着变身形态时，由变身形态决定：它显示自己标记的图片，没有则显示普通头像，即使里面穿的服装有标记图片也一样。有些内容仍然优先。表情立绘在替换头像的位置优先（**Expression Avatars**(表情头像)、**Use expression sprites for tracker portraits**(追踪器肖像使用表情立绘)），追踪器里设置的场景肖像也优先。聊天列表和通知仍使用普通头像。

**每张图片分别设置头像和参考用途**：每张图片还有 **Reference for image generation**，默认开启。某张图片只应当用作头像时，取消勾选：它就绝不会发给图像生成。这两项互相独立，因此可以用干净的肖像当头像，多视角的角色设定图当参考。变身形态中，第一张用作参考的图片会在图像生成中替换头像或 Character Sheet。

标签如何使用：标签用于给你和智能体归类项目（不会改变顺序），绝不会发送给 AI 或图像提示词。收起的项目会在名称下方显示标签。每个项目最多 20 个标签，每个标签最多 40 个字符；与现有标签只差大小写的标签会被丢弃。智能体包可以列出项目及其标签，按标签选择项目，例如带 `date` 标签的服装，也可以只更改项目的标签，不动角色卡其余内容。**Professor Mari** 也可以读写这些标签。

预设可以用 `{{outfit}}` 和 `{{personaOutfit}}` 单独放置服装内容。没有穿着项目时，它们为空。Appearance 已经包含服装，所以大多数预设都不需要它们。

要移除项目，点击它的垃圾桶按钮，确认 **Delete**，再点击 **Save**。选用了它的聊天会停止穿着它，另一项选择则会保留。

<a id="version-history"></a>

## 版本历史

**Automatic versioning** 开着时，每次保存都可能往 **Metadata** 选项卡上的 **Version history** 里加一份快照。在那之前，面板上写着 `Previous card states will appear here after the next edit.` 旁边有个计数，显示已经保存了多少份快照。用新版角色卡更新角色时，即使这个开关关闭，也总会先保存快照。见[更新已有角色](import-export.md#update-a-character-you-already-have)。

把某个已保存的版本和当前角色卡对比：

1. 打开 **Metadata** 选项卡。
2. 在 **Version history** 里点击一个已保存的版本。对比窗口会把角色卡字段左右并排列出，并标出每一处有变化的字段。

回到旧版本：

1. 打开那个版本的对比窗口，或者点列表里它的恢复图标。
2. 点击 **Restore this version**(恢复这个版本)，然后确认。

Marinara 会先把当前角色卡存进版本历史（除非它已经和那个版本一致），方便你以后再切换回来。

面板里的其他控件：

- 铅笔图标可以修改某份快照的角色卡版本号，而不恢复它。
- 垃圾桶图标会删除一份快照。当前角色卡不受影响。
- **Reset**(重置) 会删除所有已保存的快照，并把角色卡版本设为 1.0。Marinara 会请你确认，而且无法撤销。有未保存的编辑时，**Reset** 不可用。

## 审阅智能体提出的角色卡改动

在 Roleplay 聊天里，一个可选的智能体可以根据场景，对角色卡字段提出小幅修改建议。这时会打开 **Review Character Card Updates**(审阅角色卡更新) 窗口，由你决定保留哪些。对每一条修改建议：

- **Approve**(批准) 会应用它，调高版本号，并添加一条版本历史记录。
- **Regenerate** 让智能体重新试一次。
- **Reject**(拒绝) 会丢弃它。

如果提出建议之后对应的文字又有了变化，应用会先警告你，再允许你强行应用这处修改。想开启或关闭这类智能体，参见[智能体：聊天里的 AI 帮手](../agents/agents-overview.md)。

## 如果没有成功

- **魔杖没反应或者失败了。** 检查是否有可用的文本连接。生成失败时，你的草稿绝不会被覆盖。
- **没有 AI 头像按钮。** 先添加一个图像生成连接。
- **Professor Mari 无法删除。** 她是内置角色，Marinara 每次启动都会重置她。参见 [Professor Mari，你的应用内助手](../home/professor-mari.md)。

## 相关指南

- [用户角色](personas.md)
- [导入和导出角色卡](import-export.md)
- [整理角色库](library-organization.md)
