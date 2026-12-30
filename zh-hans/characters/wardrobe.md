# 衣橱：服装与变身形态

衣橱保存可在聊天中给角色或用户角色换上的外观，无需复制整段 **Appearance**(外观)：日常服装、泳装、狼人形态或伪装都可以。在你在聊天中选用某个项目之前，一切都不会改变。唯一的例外是[默认服装](#set-a-default-outfit)。

项目分为两种：

- **服装**补充 Appearance。在穿着它的聊天中，AI 会先读 Appearance，再读 `Outfit (name): …`。
- **变身形态**替代 Appearance，例如狼人形态、强化形态或伪装。AI 会读取 `Form (name): …` 而不是 Appearance，默认服装也会随之脱下。聊天中选用的服装仍可叠加穿着。

没有正文的项目仍然有效。AI 会改读它的描述；没有描述就读勾选的图片标签，例如 `Outfit (Pyjamas): striped flannel pyjamas`；这些都没有时则读 `Current outfit: name`。没有正文的变身形态不会替代 Appearance：角色卡的 Appearance 和默认服装会保留，后面再加上变身形态的那一行。只有名字和立绘文件夹的项目也照常可用。

## 添加服装或变身形态

**Wardrobe**(衣橱) 位于 Character editor(角色编辑器) 或 Persona editor(用户角色编辑器) 的 **Appearance** 板块中，在 **Appearance** 字段下方。见[创建与编辑角色](creating-and-editing-characters.md)。

1. 点击 **Add outfit**(添加服装) 或 **Add transformation**(添加变身形态)。
2. 可选：点击标题，例如 **Outfit 1**(服装 1)，输入 `Pyjamas` 这样的名字。名字最多 60 个字符。
3. 可选：填写一行 **Description**(描述)，例如 `white terry bathrobe`，最多 120 个字符。它会显示在 **Chat settings → Wardrobe**(聊天设置 → 衣橱) 中该项目的菜单下方，Character Tracker 会读取它来选择项目。穿着该项目时，或[关键词标签](#bring-up-an-item-with-keyword-tags)提起它时，旁白会在简短的 `<current_wardrobe>` 提醒中看到这段描述。
4. 在 **Prose**(文字描述) 选项卡写出外观，也可以先写几个词，再让魔杖补全。见[用魔杖补全项目](#finish-an-item-with-the-wand)。随时可以在 **Outfit**(服装) 与 **Transformation**(变身形态) 之间切换；开关旁的 **?** 会解释两者的区别。
5. 可选：打开 **Image tags**(图片标签)，像 Appearance 一样添加图片提示词所用的标签和 **Negative tags**(负向标签)。
6. 可选：在 **Sprites**(立绘) 下选择立绘文件夹，例如 `Pyjamas` 文件夹。菜单会列出表情和全身立绘文件夹；同名的表情文件夹和全身立绘文件夹会合为一个选项，只有其中一种的文件夹会注明，例如 `Beach (full-body only)`。在 **Images**(图片) 板块的 **Sprites** 下创建文件夹。见[角色立绘](sprites.md#folders-and-selection)。
7. 可选：打开 **Images**，点击 **Add image**(添加图片)，最多添加四张外观图片，每张都可加说明；也可以用 **Generate with AI**(使用 AI 生成) 绘制一张。见[生成项目图片](#generate-a-picture-of-an-item)。
8. 可选：在 **Tags**(标签) 下输入 `date, sportswear` 这样的标签，按 <kbd>Enter</kbd> 或点击 **Add**(添加)。字段下方的列表会建议使用角色卡其他项目已有的标签。点击标签可将其设为关键词：它会发光并显示钥匙图标。见[用关键词标签提起项目](#bring-up-an-item-with-keyword-tags)。
9. 可选，仅服装：点击删除按钮旁的星标，将其设为角色卡的默认服装。只能有一套默认服装；给另一套加星标，那一套就成为默认服装。
10. 点击 **Save**(保存)。

衣橱最多可容纳 100 个项目。

要移除项目，点击它的垃圾桶按钮，确认 **Delete**(删除)，再点击 **Save**。选用了它的聊天会停止穿着它，另一项衣橱选择保持不变。

<a id="wear-an-item-in-a-chat"></a>

## 在聊天中穿着项目

1. 打开 **Chat settings**(聊天设置)，展开 **Wardrobe**。
2. 找到角色或用户角色。每张有衣橱项目的卡片都会显示 **Outfit** 菜单，有变身形态的卡片还会显示 **Form**(形态) 菜单。
3. 选择项目。选择 **None**(无) 脱下服装，或选择 **Original**(原始) 取消变身形态。

角色卡有默认服装时，菜单里会有 **Default (name)**(默认（名称）)，聊天在你另作选择前就穿着它。菜单还会按它自己的名字列出同一套服装，选它就[作为完整服装穿着](#set-a-default-outfit)。选用了有正文的变身形态时，菜单显示 **None** 而不是默认服装，因为变身形态会移除默认服装。每个菜单只清除自己这一项选择，所以两项都清除才能回到角色卡原本的外观。选择保存在聊天中，不会改动角色卡，并从下一条回复起生效。

<a id="let-the-character-tracker-change-outfits"></a>

### 让 Character Tracker 更换服装

Character Tracker(角色追踪器) 可以替你更换服装和形态。在它的 **Wardrobe** 设置中开启 **Change outfits and forms from the story**(根据剧情更换服装和形态)。回复中有角色换衣或变身时，追踪器会从该角色的衣橱中选择匹配的服装或形态，并用一条简短提示告知变化。

- 追踪器也可以移除服装，例如角色穿着没有任何服装项目能描述的衣物时（比如洗澡后的浴袍）。这时角色穿追踪器在 **Outfit** 字段中写的衣服，默认服装也会移除。
- 如果追踪器选中默认服装，它会重新作为[默认服装](#set-a-default-outfit)穿着。如果有正文的变身形态正在生效，这套服装则作为明确选择穿上。变身结束后，角色恢复原本的形态。
- Character Tracker 从不改动用户角色。要改动用户角色，在 **Persona Stats**(用户角色属性) 中开启同一设置，就会以同样方式更换用户角色的服装和形态。如果用户角色同时也是聊天中的角色之一，则交由 Character Tracker 处理。
- 如果追踪器指定的项目不存在，当前选择保持不变。
- 在追踪器中锁定角色的 **Outfit** 字段可保留服装，锁定 **Appearance** 字段可保留形态。

旁白从下一条回复起看到新服装。切换备选回复或重新生成回复不会撤销变化；想恢复原来的服装，就在 **Wardrobe** 中重新选择。见[可下载智能体参考](../agents/built-in-agents.md)。

<a id="set-a-default-outfit"></a>

## 设置默认服装

默认服装是聊天没有选择服装时角色所穿的衣服，例如日常服装。点击一套服装上的星标即可设置。

默认服装和选用的服装一样起作用：AI 会在 Appearance 后读取它，它的图片标签、立绘文件夹和参考图也会生效。区别只有一点：选用的服装还会在聊天历史之后再次告知 AI，让旁白不会忘记；默认服装不会重复告知，所以角色可以在剧情中自由换衣。

- 在聊天中选择另一套服装会替代它；再次选择 **Default (name)** 就会恢复。
- **None** 会完全脱下服装，包括默认服装，聊天会读取角色卡原本的 Appearance。
- 穿着有正文的变身形态也会脱下默认服装，因为变身形态描述的是整个外观，可能有衣服，也可能没有。
- 菜单也会按默认服装自己的名字列出它：从那里选择，会将它作为完整的服装选择穿上，包括提醒，而且在任何变身形态下都会保留。

<a id="finish-an-item-with-the-wand"></a>

## 用魔杖补全项目

展开项目后，**Prose** 和 **Image tags** 一行末尾的魔杖会重写该项目，不会创建新项目。先创建一个项目，简单写些内容，例如名字 `outfit a for beach` 和一行正文，然后点击魔杖。

- 在 **Prose** 上，它会根据项目现有的内容编写名字、**Description** 和正文，并参考角色卡。它还会读取其他项目的名字和描述，避免写出重复的项目。服装只写穿着和携带的东西；变身形态则写完整的变化后外观。像 `Beach bikini set` 这样看起来已定稿的名字会保留，草稿名字则会替换。
- 在 **Image tags** 上，它会编写项目的标签：服装只写衣着标签，因为角色卡自身的标签已经描述身体；变身形态则写完整外观，其标签会替代角色卡的标签。不是来自项目文字的已有标签（例如 LoRA 触发词）会保留在最前面，**Negative tags** 保持不变。

它使用与角色卡魔杖相同的连接（见[用魔杖编写角色卡字段](creating-and-editing-characters.md#write-a-card-field-with-the-wand)），只改动尚未保存的草稿。想恢复项目之前的内容，就在写完时出现的提示消息里点击 **Undo**(撤销)。如果运行期间编辑了这些字段，或切换了角色卡，迟到的结果不会覆盖你的改动。

<a id="generate-a-picture-of-an-item"></a>

## 生成项目图片

在项目的 **Images** 中点击 **Generate with AI**。头像生成器会打开，取景从头到脚，以便展示完整服装。提示词会按聊天只穿着该项目时的方式填入：**Appearance** 后接服装，或只用变身形态；角色卡使用图片标签时，就用标签和对应的负向标签。角色卡的头像和[角色设定图](sprites.md#character-sheet)会作为相貌参考提供。点击 **Add to pictures**(添加到图片) 可将结果加入项目图片，随后可以添加说明，或勾选 **Avatar while worn**(穿着时用作头像)。

## 穿着时用图片作为头像

1. 打开服装或变身形态的 **Images**。也可以点击项目所在行的圆形图片来打开。
2. 在一张图片下勾选 **Avatar while worn**。
3. 可选：点击 **Adjust crop**(调整裁剪)，按头像的方式取景。

在穿着该项目的聊天中，这张图片会替代角色或用户角色的头像。它会显示在消息旁（包括旧消息）、聊天标题栏和追踪器的肖像中。角色卡保留自己的头像：库中仍显示原头像，其他聊天各自遵循自己的衣橱选择。

- 穿着的变身形态优先于服装。聊天显示变身形态标记的图片；没有标记图片时显示原头像，即使服装有标记图片也一样。
- 在用表情立绘替代头像的地方（**Expression avatars**(表情头像)、**Use expression sprites for tracker portraits**(使用表情立绘作为追踪器肖像)），表情立绘仍优先。追踪器中设置的场景肖像也优先。
- 聊天列表和通知保留原头像。

每张图片还有默认开启的 **Reference for image generation**(用作图像生成参考)。只想用作头像的图片可以取消勾选，这样它就绝不会发送给图像生成。两项设置互相独立，因此可以用干净的肖像当头像，用多视角角色设定图作参考。变身形态的第一张参考图会在图像生成时替代头像或 Character sheet(角色设定图)。

<a id="bring-up-an-item-with-keyword-tags"></a>

## 用关键词标签提起项目

当剧情让它们变得相关时，关键词标签可以提起角色拥有但尚未穿着的服装和变身形态。最近两条消息中有一条提到关键词时（按完整单词匹配，不区分大小写），`<current_wardrobe>` 提示就会列出该项目和描述，例如 `Saved outfits Miyu owns that fit the scene, to use only if the story calls for a change` 或 `Forms Miyu can take that fit the scene, to use only if the story calls for one`。

每回合每个角色最多列出三个项目；匹配更多时，例如有多套 `casual` 服装，Marinara 会轮换列出它们。已经穿着的项目不会列出，标签本身也不会传给 AI。

不是关键词的标签只供你和智能体给项目分类，不会改变顺序，也不会发送给 AI 或图片提示词。项目折叠时，标签显示在名字下方。每个项目最多 20 个标签，每个标签最多 40 个字符；只与已有标签大小写不同的标签不会被添加。智能体包可以列出项目及其标签，按标签选用项目，例如带有 `date` 标签的服装，也可以只改项目标签，不碰角色卡的其他部分。**Professor Mari** 也能读写这些标签。

## 导入或导出衣橱

在 **Wardrobe** 中点击 **Import / Export**(导入 / 导出)，打开 **Import / Export wardrobe**(导入 / 导出衣橱)。

- **Export JSON**(导出 JSON) 将角色卡的服装和变身形态下载为一个 JSON 文件。勾选 **Include N pictures**(包含 N 张图片)（N 是图片数量）可把参考图和头像图片放进文件，文件也会更大。
- **Import JSON**(导入 JSON) 可从 Marinara 衣橱导出文件、Slurp 衣橱、角色卡 JSON 或服装列表加载项目。把文件拖到框中，或粘贴 JSON，然后点击 **Preview items**(预览项目)。勾选需要的项目，再点击 **Import N items**(导入 N 个项目)。开启 **Replace current wardrobe**(替换当前衣橱) 会替换现有项目，而不是追加到后面。

超过 100 个项目上限的部分会被忽略。点击 **Save** 保留导入的项目。

## 衣橱如何生效

本节说明 Marinara 的各个部分如何使用正在穿着的项目，供查阅。

### 旁白

聊天中有穿着项目时，提示词会在聊天历史之后以一段简短的 `<current_wardrobe>` 提示结束。它为角色和用户角色当前穿着的每个变身形态和服装各写一行，内容是它的描述，没有描述时用正文开头（例如 `Raven has taken the "Possessed" form: white hair, red glowing eyes, horns, dark aura.`），并说明形态会改变角色外观，服装会替代外观中的衣着。完整描述仍在 Appearance 中。关键词标签提起的项目会跟在后面。没有穿着任何项目、也没有匹配关键词的聊天不会收到这段提示。

要在 Roleplay(角色扮演) 中把提示放到别处，可在[预设](../prompts/presets.md)中添加 **Current wardrobe**(当前衣橱) 标记，再拖到想要的位置；隐藏标记可省略提示。预设也可以用 `{{outfit}}` 和 `{{personaOutfit}}` 单独放置服装。没有穿着任何项目时，它们为空。Appearance 已经包含服装，所以大多数预设都不需要这两个宏。

### 图片提示词

- 角色卡使用 **Image tags** 时，服装中勾选的标签会跟在后面。没有勾选标签时，则添加正文。服装的 **Negative tags** 会追加到角色卡的负向标签中。
- 变身形态勾选的标签和负向标签会替代角色卡的标签。没有这些标签时，图片提示词使用变身形态的正文，不使用角色卡标签。既没有正文也没有勾选标签的变身形态会保留角色卡标签。
- 场景中的描述仍然优先于衣橱，包括 Character Tracker 的服装描述行。

### 立绘

穿着带有立绘文件夹的项目时，聊天会显示该文件夹的立绘，以及同名的另一类文件夹（表情或全身立绘）中的立绘。**Expression Engine**(表情引擎) 也会从中选择。

- 对于服装，文件夹缺少的表情会从未归入文件夹的立绘中获取，没有再从其他文件夹获取。
- 变身形态只显示自己文件夹中的立绘；只有完全没有表情立绘或全身立绘时，才会从其他地方获取对应类型。
- 同时穿着变身形态和服装时，变身形态的文件夹优先。已删除的文件夹视为没有文件夹。
- 用立绘搭建的 2D 虚拟形象遵循同一个文件夹；已保存的 PNGTuber 配置会在文件夹有对应表情时，显示其中的版本。

项目未穿着时，Expression Engine 不会用它的文件夹来匹配普通表情名称：普通的 `neutral` 会显示未归入文件夹的 `neutral`，而不是服装的 `neutral_white`。引擎仍能看到这些立绘，并按完整名字选择；只有该文件夹才有的表情仍会使用。没有任何项目关联的文件夹照常工作。

在 **Images → Sprites**(图片 → 立绘) 中，已关联的文件夹会显示 **Outfit · White Raven**(服装 · White Raven) 这样的徽标；点击可在衣橱中打开对应项目。回到项目后，点击文件夹选择器下方的 **Show White Raven in Sprites**(在立绘中显示 White Raven) 可打开该文件夹。

<a id="reference-pictures"></a>

### 参考图

开启 **Send avatar references**(发送头像参考图) 后，Illustrator、自拍和短片（从头像开始的短片除外）会在头像或 Character sheet 之后发送所穿服装的参考图；对于所穿的变身形态，则发送它的第一张参考图，代替头像或 Character sheet。关闭 **Reference for image generation** 的图片绝不会发送。

- 对于 Illustrator，这些图片遵循 **Reference pictures go to**(参考图发送给) 设置，因此编写提示词的模型也能看到它们。见 [Illustrator](../media/illustrator-agent.md)。自拍始终像发送头像一样，将它们发送给图像模型。
- 每个角色自己的图片先发送，服装图片使用剩余的参考图名额。
- 从第一张参考图开始绘制的图像服务（例如 Arli AI），只会收到变身形态的第一张参考图。
- 以头像作为首帧的短片不会发送衣橱图片：它从头像开始，没有头像就从立绘开始。
- 重新生成图片时，只要重新生成所用的连接接受，就会再次发送相同图片：从第一张参考图开始绘制的连接只会收到变身形态图片。
- 导出的角色卡会携带这些图片。
- 使用 NovelAI V5 时，如果服装图片中是另一个人在穿这套衣服，就在图片下勾选 **Only the outfit**(仅服装)：NovelAI 只会参考衣服，不会参考那个人的脸。见[图像服务商](../media/image-providers.md)。

关闭 **Send avatar references** 后，不会发送衣橱里的任何图片。打开了 **Use as reference for illustrations**(用作插图参考) 的 Character sheet 仍会发送给插图和自拍，但穿着带有参考图的变身形态时除外，因为设定图上的样子不对。

## 相关指南

- [创建与编辑角色](creating-and-editing-characters.md)
- [用户角色](personas.md)
- [角色立绘](sprites.md)
- [聊天设置](../chats/chat-settings.md)
- [Illustrator](../media/illustrator-agent.md)
