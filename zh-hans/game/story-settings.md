# Game mode：故事设置

四项设置决定游戏故事可以包含什么，以及情节有多激烈：内容分级、故事风格、暴力程度和内容边界。创建游戏时设置它们；开始游戏后，除了内容分级，其余都可以修改。

<a id="story-style-violence-and-content-boundaries"></a>

## 故事风格、暴力程度和内容边界

这些设置在设置向导的 **World**(世界) 步骤里，集中放在 **Content rating (sexual content)**(内容分级（性内容）) 下方。开始游戏后，除了内容分级，其余都可以修改。见[在游戏中修改](#change-them-during-a-game)。

| 设置 | 默认值 | 决定什么 |
| --- | --- | --- |
| **Content rating (sexual content)** | SFW | **SFW**：可以有恋爱和亲昵，性爱场景淡出处理。**NSFW**：可以明确描写性爱场景。这项设置只影响性内容。 |
| **Story style**(故事风格) | 标准 | **Standard**(标准)：失误和坏运气会带来切实的后果。**Gentle**(温和)：有实际的挑战，但挫折不会升级为惩罚或创伤。 |
| **Violence**(暴力程度) | 严重（SFW）或血腥（NSFW） | **Mild**(轻微)、**Serious**(严重) 或 **Graphic**(血腥)：决定如何表现暴力。SFW 初始为 **Serious**，NSFW 初始为 **Graphic**，与这两种分级一贯的含义相同。 |
| **Content boundaries**(内容边界) | 无 | 不希望故事里出现的主题，每行一项，例如 `harm to animals`。 |

<a id="the-gentle-story-style"></a>

## Gentle 故事风格

如果想享受故事和角色，不想让游戏主持人（GM，主持游戏的 AI）惩罚每一次小失误，就选 **Gentle**。使用 **Gentle** 时：

- 挫折会让角色损失时间、面子或资源，或者绕路。GM 不会以受伤、羞辱、失去在乎的人，或你没有主动引向的创伤来惩罚你。
- 只有角色自身的技能或选择起作用时，GM 才会要求技能检定。它不会针对角色无法控制的事掷骰，例如残障、身体状况、身体本身或出身。见[Gentle 游戏中的技能检定](dice-and-skill-checks.md#skill-checks-in-a-gentle-game)。
- 世界的规划带着温暖：故事线既源于创伤，也源于希望和关系；转折会带来惊喜，而不是背叛感。

**Gentle** 只替换内置的 GM 指令。如果写了自己的 **GM prompt**(GM 提示词)，GM 会保留你的文字。两种风格下，战斗、伤害和难度设置的运作方式相同。

<a id="content-boundaries"></a>

## 内容边界

每行写一个主题，最多 40 项，总共 2,000 个字符。超出任一上限的内容都会被略去。GM 把每一项都当作硬性限制，优先于分级、基调、任何角色的性格和剧情。它不会提起这些主题，不会把它们用作威胁、转折或背景故事，也不会暗示。如果你主动提起，GM 会简短带过，继续故事。两种故事风格和两种分级都遵守边界，自定义的分级指南也不能取消这些限制。

> **注意：** 故事由 AI 模型撰写，所以 Marinara 无法保证列出的主题绝不出现。如果出现了，可以切换备选回复或编辑回复。

<a id="edit-the-rating-guidelines"></a>

## 编辑分级指南

在分级按钮下方，展开 **Edit rating guidelines**(编辑分级指南)，就能看到 GM 收到的文字，它对应所选的分级、暴力程度和故事风格。编辑它可以为这个游戏设置自己的内容规则，点击 **Reset to default**(重置为默认值) 则回到内置文字。只要没有修改过，它就会跟随所选的分级、暴力程度和风格变化。

<a id="change-them-during-a-game"></a>

## 在游戏中修改

打开 **Chat settings → Prompt preset**(聊天设置 → 提示词预设)。在游戏里，这个区域还有 **Story style**、**Violence**、**Content boundaries** 和 **Rating guidelines**(分级指南)。改动从下一轮开始生效。内容分级本身在游戏创建后就固定了。

提示词预设也可以携带故事风格、暴力程度和边界，方便在每个游戏里复用。见[游戏故事设置](../prompts/presets.md#game-story-settings)。

## 相关指南

- [Game mode：入门](getting-started.md)
- [Game mode：骰子与技能检定](dice-and-skill-checks.md)
- [Preset editor 与 Prompt Manager](../prompts/presets.md)
