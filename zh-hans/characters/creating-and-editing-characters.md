# 创建和编辑角色

角色卡就是定义一个 AI 角色的文件：这个角色是谁、说话什么样、长什么样，以及和它的聊天怎么开始。角色卡在 Character editor(角色编辑器) 里撰写。AI 每次回复都会读取角色卡的各个字段，所以写得越清楚、越具体，角色的表现就越稳定。

## 创建角色

1. 点击顶部导航栏里的 **Characters**(角色)。如果看不到它，先打开 **More**(更多)。
2. 点击 **Add**(添加)。**Create character**(创建角色) 窗口会打开。
3. 在 **Name \*** 里输入名字。名字是必填项。
4. 点击圆形头像区域添加一张图片。这一步可以跳过。
5. 点击 **Create character**。

角色卡会以空白字段的状态保存下来，随后 Character editor 会打开。

6. 打开 **Personality & story**(性格与故事) 分区，写好 **Description**(描述)：这个角色是谁。然后打开 **Greetings & dialogue**(开场白与对白)，添加一条 **First message**(首条消息)，Roleplay(角色扮演) 聊天就从它开场。
7. 点击标题栏里的 **Save**(保存)。

如果手上已经有角色卡文件，就改点 **Import / Export**(导入 / 导出)。参见[导入和导出角色卡](import-export.md)。

### 和你的角色开始聊天

开始聊天时选中这个角色即可。参见 [Roleplay 模式：入门](../roleplay/getting-started.md)或 [Conversation 模式：入门](../conversation/getting-started.md)。

<a id="the-character-editor-at-a-glance"></a>

## Character editor 总览

Character editor 会把聊天区域换成一整页的工作区。侧边面板把分区列为五组。所有分区都在同一个可以滚动的页面上，点击列表中的分区就会跳到那里。列表中的每个分区都有简短的状态提示，例如 **Needs a name**(需要名称) 或 **3 of 4**(4 项中的 3 项)。在列表顶部的 **Find a setting**(查找设置) 中输入文字，就能找到字段所在的分区。屏幕较窄时，列表会收进抽屉，点击表单上方的分区名称即可打开。

| 分组 | 分区 |
| --- | --- |
| **Who they are**(角色是谁) | **Basics**(基本信息)、**Personality & story** |
| **How they look**(角色的外貌) | **Appearance**(外貌)、**Colors**(颜色)、**Images**(图片) |
| **How they talk**(角色如何说话) | **Greetings & dialogue**、**Player setup**(玩家设置)、**Conversation**(对话)、**Voice**(声音) |
| **Their world**(角色的世界) | **Lorebook**(世界书)、**Game stats**(游戏属性) |
| **Behind the scenes**(幕后设置) | **Prompts & scripts**(提示词与脚本)、**Card details**(角色卡详情) |

标题栏里有最常用的控件：

- **Back**(返回) 箭头、头像方块、名字输入框，以及标题或备注输入框，用来写一个简短的标记，比如 `Modern AU version`。下面一行显示作者和版本。
- **Save**。改动之前这个按钮不可用。保存过程中，它会显示 **Uploading…**(正在上传头像)、**Embedding…**(正在把世界书加入角色卡) 或 **Saving…**。
- **Favorite**(收藏) 星标。
- **…**（**More actions**(更多操作)）菜单包含以下操作：
  - **Ask Professor Mari**(问问 Mari 教授)。向 Professor Mari 询问这张卡片的相关问题。
  - **Export character**(导出角色)。参见[导入和导出角色卡](import-export.md)。
  - **Update from card file…**(从角色卡文件更新…)；来自 Card browser 的角色卡还有 **Check for update**(检查更新)。见[更新已有角色](import-export.md#update-a-character-you-already-have)。
  - **Move to Personas**(移至用户角色)，把这张卡移到用户角色库。见[在 Characters 和 Personas 之间移动卡片](personas.md#move-a-card-between-characters-and-personas)。
  - **Import character as persona**(导入为用户角色)，把这张角色卡复制成一个新的用户角色。参见[用户角色](personas.md)。
  - **Duplicate character**(复制角色)。
  - **Delete character**(删除角色)。

离开编辑器时会先保存改动。如果保存失败，编辑器会保持打开并保留草稿，方便你重试。

有专门指南的分区：

| 分区 | 指南 |
| --- | --- |
| **Appearance**（其中的 **Wardrobe**(衣橱) 部分） | [衣橱：服装与变身形态](wardrobe.md) |
| **Colors** 和 **Game stats** | [角色颜色与角色扮演属性](colors-and-stats.md) |
| **Images** | [角色立绘](sprites.md)和[角色与用户角色图库](galleries.md)。见下方的 [Images](#images)。 |
| **Player setup** | [Player setup](interactive-onboarding.md) |
| **Conversation** | [Conversation mode 个人资料](../conversation/profiles.md) |
| **Lorebook** | [把世界书关联到角色](../lorebooks/linking-to-characters.md) |

下面介绍其余分区，以及头像和版本历史。

<a id="metadata-tab"></a>

## Basics

**Basics** 分区包含头像，以及用于命名和整理角色卡的信息。大部分不会发给 AI。

- 头像及其裁剪工具。见[添加头像](#add-an-avatar)。
- **Name**(名字)。显示用的名字。在提示词里它是 `{{char}}`，这是一个占位符，Marinara 会把它替换成角色的名字。
- **Creator**(作者)。角色卡的作者，分享时用来署名。
- **Title / comment**(标题/备注)。显示在名字下方的简短标记，例如 `Modern AU version`。
- **Other names**(其他名字)。角色还会用到的昵称、全名或头衔，例如 `Clark Kent, Kal-El, Mr. Kent`。输入多个名字时用逗号分隔，然后按 <kbd>Enter</kbd> 或点击 **Add**。在 Roleplay 聊天中，这些名字也可以显示为名字颜色。Character Tracker 也会把按其中一个名字追踪的角色关联到这张卡。见[角色颜色](colors-and-stats.md#the-three-colors)。
- **Tags**(标签)。在添加标签的输入框里输入标签，按 <kbd>Enter</kbd> 或点击 **Add**。多个标签用逗号分隔。输入框会推荐角色库里已经在用的标签，用得最多的排在最前。点标签上的 X 删除单个标签，点 **Remove all**(全部清空) 删掉全部标签。
- **Talkativeness**(发言频率)。0 到 100% 的滑块，决定这个角色在群聊里发言的频繁程度。默认是 50%。

<a id="card-tab"></a>

## Personality & story

**Personality & story** 分区中的字段决定模型如何理解和扮演角色。每个字段都会显示以 Token 估算的大小（Token 是模型读取的小段文本）。

| 字段 | 写什么 | 是否发给 AI |
| --- | --- | --- |
| **Description** | 角色的整体身份和定位。 | 每条提示词都会带上 |
| **Personality**(性格) | 性情、说话习惯、行为模式。 | 是 |
| **Backstory**(背景故事) | 经历、出身、重要的人际关系。 | 是 |
| **Scenario**(场景设定) | 和这个角色开新聊天时的默认设定。 | 是 |
| **Public face**(公开形象) | 不含私密内容的角色卡。 | 仅在宏或设置要求时 |

**Public face** 写的是其他角色能够看到或知道的信息，例如外貌、举止、身份、声誉和公开的关系。请省略秘密、内心想法、私密经历以及如何扮演角色的指令。这个字段永远不会作为角色卡的一部分发送。提示词只会在你放置 `{{publicFace}}` 宏的位置读取它；用户角色用 `{{personaPublicFace}}`。见[提示词宏](../prompts/macros.md#identity-character-and-persona-macros)。在 Individual 模式的 Roleplay 群聊里，**Others' public faces** 会在其他角色的回合发送这段文字。见[Individual 的其他设置](../chats/group-chats.md#more-individual-settings)。智能体的 **Characters** 或 **Persona** 来源设为 **Public face** 时，会读取这个字段来代替角色卡。见[其他设置](../agents/custom-agents.md#other-settings)。开启 **Send public faces** 后，Roleplay 中的 Impersonate 也会读取这个字段来代替角色卡。见[Impersonate 设置](../chats/guided-and-impersonate.md#the-impersonate-settings)。对于用户角色，Roleplay 聊天的 **Send public face** 会发送这个字段，代替用户角色卡的其他内容。见[只发送你的公开形象](choosing-your-persona.md#send-only-your-public-face)。

## Appearance

**Appearance** 分区包含 **Appearance** 字段（外貌、衣着、视觉细节）和[衣橱](#dress-a-character-with-the-wardrobe)。该字段会发给 AI，也会用来填写 AI 头像提示词。

**Appearance** 有 **Prose**(文字描述) 和 **Image tags**(图片标签) 两个标签页。**Prose** 就是外貌描述本身。**Image tags** 存放用于图像提示词的简短标签，例如 LoRA 触发词（一个能开启自定义图像风格的关键词）。输入标签后会勾选 **Use for image prompts**(用于图片提示词)，标签页上的圆点表示正在使用这些标签。勾选且输入框里有标签时，图像提示词会原样使用这些标签，文字描述则仅作为背景信息加入。取消勾选可以保留标签但不使用它们，图像提示词会改用 **Prose**。AI 头像提示词也会根据这些标签填写。旁白始终能看到 **Prose** 的文字。**Images** 分区中的 **Go to Appearance**(前往外貌) 可以跳到这里。**Image tags** 标签页有自己的魔杖按钮。见[用魔杖生成图片标签](#image-tags-from-the-wand)。

标签下方的 **Negative tags**(负向标签，要避开的词) 列出这个角色绝对不能被画成的样子，比如长发角色总被加上刘海时，就写 `bangs`。它们和标签共用 **Use for image prompts**：输入负向标签同样会勾选它。上面的标签留空时，图像提示词仍然使用 **Prose**，再加上负向标签。它们会用在哪里，取决于画面：

- **使用逐角色提示词的 NovelAI**：写进这个角色自己的负向提示词，所以其他角色仍保留刘海。
- **画面里只有这个角色**（插画、自拍、头像、追踪器肖像）：写进这张图的负向提示词。
- **其他图像模型上有多个角色**：不写进共用的负向提示词，因为它会影响所有人。Illustrator 仍会让这些特征不出现在画面里。

对 Illustrator 来说，它们遵循 **Attach card appearance**(附带角色卡外貌)。见 [Illustrator 智能体](../media/illustrator-agent.md)。

<a id="images-tab"></a>

## Images

**Images** 分区集中管理角色在图片中的外观。点击顶部的按钮可跳到对应的区域。

- **Character sheet**(角色设定图)：用作角色外观的参考图。点击 **Manage**(管理) 创建、上传或选择设定图。打开设定图下方的 **Use as reference for illustrations**(用作插图参考)，插图、自拍和短片就会发送设定图，代替头像。见[角色设定图](sprites.md#character-sheet)。
- **Selfie instructions**(自拍指令)：可为这个角色的 Conversation 自拍添加指令，例如镜头风格或表情。在 Noodle 和 Slurp 的设置中开启后，它们也可以使用这些指令。见[自拍](../conversation/selfies.md)。
- **Sprites**(立绘)：包含表情、全身立绘和通话片段。见[角色立绘](sprites.md)。
- **Gallery**(图库)：保存附属于角色的图片和视频。见[角色与用户角色图库](galleries.md)。

用户角色的 **Images** 分区也有这些区域，只有 **Selfie instructions** 除外。

## Greetings & dialogue

**Greetings & dialogue** 分区决定聊天怎么开场、角色说话是什么调子：

- **First message**。新的 Roleplay 聊天的开场消息。Conversation(对话模式) 和 Game(游戏模式) 聊天开始时没有开场白。
- **Alternate greetings**(备选开场白)。额外的开场消息。开新的 Roleplay 聊天时，可以挑用哪一条。用上下控件调整顺序，用 X 删除一条。
- **Example dialogue**(对话示例)。示范角色语气的对话样例。用 `<START>` 分隔每段对话，用 `{{user}}` 和 `{{char}}` 作为占位符。

```text
<START>
{{user}}: Hello!
{{char}}: *waves excitedly* Hey there!
```

开场白和示例消息可以显示角色 Gallery 里的图片。参见[在消息和开场白中复用图库图片](galleries.md#reuse-a-gallery-image-in-messages-and-greetings)。开场白里显示的是其他网站的图片时，**Save images locally**(保存图片到本地) 会在 Gallery 里存一份副本。参见[保存开场白中的网络图片](galleries.md#save-web-images-from-greetings)。

<a id="write-a-card-field-with-the-wand"></a>

## 用魔杖撰写角色卡字段

**Summary**、**Description**、**Personality**、**Backstory**、**Appearance**(两个标签页都有)、**Scenario**、**Public face**、**Example dialogue**、**First message** 和每个 **Alternate greeting** 的上方都有一个只显示魔杖图标的按钮。它的悬停提示会写明它生成哪个字段。

开始之前：先配置好一个可用的文本连接。参见[连接 AI 服务商](../connections/connecting-to-a-provider.md)。

1. 在字段里写下想保留的想法，例如 `smart, scientist, handsome`，也可以留空。
2. 填好希望 AI 参考的其他角色卡字段。不必先保存。
3. 点击该字段的魔杖。Marinara 会以你的文字为起点撰写这个字段。长度取决于你的文字和角色卡里写了多少内容。如果字段采用了某种格式，例如项目符号或带标签的行，或者文字里要求了某种格式，魔杖会保持这种格式。
4. 编辑结果，然后点击 **Save**。想恢复之前的文字，就在魔杖写完时出现的提示消息里点击 **Undo**(撤销)。

有些字段的魔杖写的是别的内容：

| 字段 | 魔杖写什么 |
| --- | --- |
| **Summary** | 根据角色卡的名字、**Description**、**Personality**、**Backstory** 和 **Scenario** 写一两句话，替换字段里原有的文字。 |
| **Example dialogue** | 两三段简短的示例对话。 |
| **First message** 和 **Alternate greeting** | 一条一到三段的开场消息，不替你决定怎么回应。**Alternate greeting** 为空时，会从与其他开场白不同的情境写起。 |
| **Public face** | 角色卡的其余内容，去掉私密部分。 |
| **Appearance** 里的 **Image tags** | 一行图片标签。见[用魔杖生成图片标签](#image-tags-from-the-wand)。 |

魔杖使用在 **Connections**(连接) 里负责 **Agents**(智能体) 这项工作的模型；没有的话，就用 **Main**(主模型) 模型。如果那个模型失败，就由 **If it fails**(失败时) 里设置的模型接替。

魔杖只替换未保存草稿里选定的那个字段。生成失败时，原有文字会保留。如果等待期间你修改了这个字段，或者切换到了其他角色卡，迟到的结果不会覆盖你的内容。魔杖写完后你又改过的字段，点击 **Undo** 也不会动它。不需要 Professor Mari 也能使用魔杖。

<a id="image-tags-from-the-wand"></a>

### 用魔杖生成图片标签

**Appearance** 的 **Image tags** 标签页里的魔杖会根据角色卡中的外貌文字生成标签，主要参考 **Appearance** 本身。它会勾选 **Use for image prompts**。

- 输入框里已有、但外貌文字没有说明的标签，例如 LoRA 触发词，会原样保留在这一行的开头。
- 后面是新标签：先是 `1girl`、`1boy` 或 `1other`，再是持久的特征，包括体型、头发、眼睛、皮肤、脸部和印记。没有保留的标签时，这一行就以 `1girl`、`1boy` 或 `1other` 开头。
- 新标签使用小写英文，以逗号分隔，采用图像模型熟悉的 Danbooru 风格（Danbooru 是一个动漫图片网站，许多模型学习过它的标签）。
- 新标签只使用角色卡明确写出的特征。不包括衣着、表情、姿势和地点，因为这些会随场景变化。

这些标签由模型生成，不是从真实的 Danbooru 标签列表中选取的，所以措辞可能不被你的图像模型识别。保存前先检查并编辑这一行。

<a id="add-an-avatar"></a>

## 添加头像

头像是角色在聊天里和角色库里显示的那张图片。

### 上传图片

1. 点击编辑器标题栏里的头像方块。
2. 选一个图片文件。新图片会立刻显示出来。

也可以在 **Basics** 分区里上传、生成、编辑或移除头像。要裁剪头像，点击那里的图片，拖动方框或它的四角，然后点击 **Done**(完成)。

### 用 AI 生成头像

开始之前：添加一个图像生成连接。只有配置了图像生成连接，AI 头像按钮才会出现。参见[连接 AI 服务商](../connections/connecting-to-a-provider.md)。

1. 把鼠标移到头像方块上，点击魔杖按钮。**Generate character avatar**(生成角色头像) 窗口会打开。
2. 选择一个 **Image generation connection**(图像生成连接)。
3. 检查或修改 **Avatar prompt**(头像提示词)。勾选 **Use for image prompts** 且 **Appearance** 的 **Image tags** 非空时，就以这些标签为起点。否则依次使用 **Appearance**、**Description**、**Personality**，取第一个有内容的字段。
4. 如果角色卡已经有头像，可以勾选 **Use current avatar as a reference**(用当前头像作参考)。如果有[角色设定图](sprites.md#character-sheet)，可以勾选 **Use the character sheet as a reference**(使用角色设定图作参考)，并把提示词留空。
5. 点击 **Generate**(生成)。想再试一次就点 **Regenerate**(重新生成)。
6. 对结果满意后，点击 **Use avatar**(使用头像)。

图片尺寸取自图像生成设置里的 **Portraits**(肖像) 图片尺寸，默认是 1024 × 1024。如果开启了 **Review image and video prompts**(发送前显示媒体提示词)，每次请求前都会多出一步提示词审阅。

<a id="voice-tab"></a>

## Voice

**Voice** 分区决定 Text to speech(语音合成) 朗读角色消息时用什么声音。

- **Voice**。这个角色用的声音。改动会立刻保存，不需要点 **Save**。这个设置与 **Connections** 中 **Voice** 工作设置里的该角色条目同步。留空则使用默认声音。如果另一张名字匹配的角色卡设置了声音（例如，这张卡是它的平行宇宙（AU）副本），这个字段留空时会显示那个声音的名称，因为这张卡也会用它。
- **Preview**(试听)。用这个声音播放一句简短的台词。台词会说出角色的名字，设置了 **Phonetic name**(读音名) 的话就改用它。
- **Phonetic name**。可选的拼写，只用来纠正发音。它属于角色卡本身，所以要点击 **Save** 才能保留。

如果 Text to speech 没有开启，或者所有角色共用一个声音，**Voice** 字段的位置会换成一段简短的说明。所有角色共用一个声音时，说明里会提供 **Use a voice per character**(为每个角色单独配声)。**Open Text to speech settings**(打开语音合成设置) 会打开 **Connections** 中 **Voice** 工作的设置。参见 [Text to speech (TTS) 设置](../media/tts-setup.md)。

<a id="advanced-tab"></a>

## Prompts & scripts

**Prompts & scripts** 分区放的是提示词控制项。普通角色可以全部留空。它们在 Conversation、Roleplay 和 Game 三种模式下都会生效。Conversation 或 Game 预设会改变外围的提示词，但不会让角色的 Post-history instructions 或 Depth prompt 失效。

- **System prompt**(系统提示词)。针对这个角色的指令，会通过当前预设的角色块、Conversation 的角色上下文或 Game 的角色卡加进去。它不会替换聊天本身的主系统提示词。
- **Post-history instructions**(历史之后的指令)。放在聊天历史之后、紧挨 AI 开始写之前的文字，比如“Stay in character”。
- **Depth prompt**(深度提示词)。注入到聊天历史里的文字。**Depth**(深度) 是往回数多少条消息：0 是紧跟在最新一条消息之后。默认是 4。**Role**(消息角色) 可选 **System**、**User** 或 **Assistant**。默认是 System。

**Regex scripts**(正则脚本) 一节放的是只对这一个角色生效的查找替换脚本。参见[正则脚本](../extending/regex-scripts.md)。

<a id="use-an-alternative-field-in-selected-chats"></a>

## 在选定聊天中使用替代字段

替代字段能让同一个角色在选定的聊天里使用不同的描述、外观、背景故事或其他细节，其他聊天则继续使用原样。**Description**、**Personality**、**Backstory**、**Scenario**、**Public face**、**Appearance** 和 **Example dialogue** 下方各有 **Add alternative field**(添加替代字段)。

1. 在想调整的字段下方点击 **Add alternative field**。Marinara 会把这个字段的文字复制到新建的替代字段里。
2. 可选：点击它的标题，例如 **Backstory alternative 1**(背景故事的第 1 个替代版本)，输入一个名字，例如 `Young`。名字最多 60 个字符。名字留空则保留带编号的标题。
3. 编辑替代字段。它有自己的魔杖，会以替代字段的文字和名字为起点，不会改动原始字段。文字和名字都没有时，它会写出与原始字段和其他替代字段都不同的内容。
4. 打开 **Active in 0 chats**(在 0 个聊天中启用)，勾选要使用它的聊天。列表只显示包含这个角色的聊天。
5. 点击 **Save**。

也可以直接在聊天里选择。打开 **Chat settings**(聊天设置)，展开 **Card field alternatives**(卡片字段替代版本)。这里会列出这个聊天的用户角色，以及聊天里每个带替代版本的角色，每个字段对应一个菜单。选择 **Original**(原始)，或者按名字选择一个替代版本。卡片会立即保存，这个选择从下一条回复开始生效。聊天里没有任何替代版本时，这个区域不会显示。

规则：

- 每个聊天的同一个字段只能用一个替代版本。在另一个替代版本里勾选某个聊天，或者在 Chat settings 里选择另一个替代版本，都会把它移到那边。
- 一个聊天都不勾选时，替代字段会保持停用，留待以后使用。
- 留空的替代字段会清空它所在聊天里的对应字段。
- **Appearance** 的替代版本有自己的 **Prose** 和 **Image tags** 标签页，也有自己的 **Negative tags**。在使用该替代版本的聊天里，它的标签和负向标签会替换角色卡的标签和负向标签。标签为空或未勾选时，图像提示词使用替代版本的文字描述，绝不会使用角色卡的标签。新建替代版本时也会复制角色卡的标签。它的 **Image tags** 标签页有自己的魔杖，会读取替代版本的文字描述和标签。
- 聊天专属的场景和图像外貌覆盖设置仍然优先。
- **Summary** 没有替代字段。你在旧版 Marinara 里创建的替代字段会留在角色卡和导出文件里，但不会再被使用。
- 角色离开某个聊天时，它的分配会暂停；重新添加这个角色后会恢复。
- 角色卡导出、导入、复制，以及角色与用户角色之间的转换，会保留替代文字，但清除聊天勾选。整份档案的备份会保留这些勾选。

要删除替代字段，点击它的垃圾桶按钮，确认 **Delete**(删除)，然后点 **Save**。它的聊天会重新使用原始字段。删除替代字段绝不会删除原始字段。

<a id="dress-a-character-with-the-wardrobe"></a>

## 用衣橱给角色换装

**Wardrobe** 位于 **Appearance** 分区的 **Appearance** 字段下方，保存服装和变身形态。服装补充 Appearance，变身形态则替换它，让聊天可以改变角色外貌，不必复制整张卡。在 **Chat settings → Wardrobe**(聊天设置 → 衣橱) 中选择角色穿什么。见[衣橱：服装与变身形态](wardrobe.md)。

## Card details

**Card details** 分区包含追踪和分享角色卡所需的信息。这些内容都不会在聊天里发给 AI。

- **Character ID**。只读，角色卡保存之后才会显示。点击 **Copy**(复制) 可以复制它。
- **Version**(版本)。自己设定的版本号，比如 `1.0`。旁边的 **Automatic versioning**(自动版本管理) 开关会在角色卡改动时保留之前的版本，并调高这个数字。只有这个开关开着时，普通保存操作才会在版本历史里添加快照。
- **Split description into fields**(将描述拆分到各字段)。这个按钮会把带标签的文字（性格、外观、背景故事、场景、规则、对话示例）从 **Description** 移到各自的字段里。你会先看到一份简短的摘要，应用之后，角色卡会保存为一个新版本。**Description** 为空时这个按钮不可用。
- **Summary**(摘要)。用一两句话概括角色，供你自己看。它会显示在主页、角色卡预览和搜索结果里。它的魔杖会根据角色卡写出这段文字。见[用魔杖撰写角色卡字段](#write-a-card-field-with-the-wand)。
- **Creator notes**(作者备注)。关于角色卡的备注，例如使用提示。永远不会发给 AI。
- **Version history**(版本历史) 面板。参见[版本历史](#version-history)。

<a id="version-history"></a>

## 版本历史

**Automatic versioning** 开着时，每次保存都可能往 **Card details** 分区上的 **Version history** 里加一份快照。在那之前，面板上写着 `Previous card states will appear here after the next edit.` 旁边有个计数，显示已经保存了多少份快照。用新版角色卡更新角色时，即使这个开关关闭，也总会先保存快照。见[更新已有角色](import-export.md#update-a-character-you-already-have)。

把某个已保存的版本和当前角色卡对比：

1. 打开 **Card details** 分区。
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

在 Roleplay 聊天里，一个可选的智能体可以根据场景，对角色卡字段提出小幅修改建议。这时会打开 **Review character card updates**(审阅角色卡更新) 窗口，由你决定保留哪些。对每一条修改建议：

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
- [衣橱：服装与变身形态](wardrobe.md)
- [导入和导出角色卡](import-export.md)
- [整理角色库](library-organization.md)
