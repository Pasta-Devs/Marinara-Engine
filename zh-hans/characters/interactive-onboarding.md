# Player Setup

这项功能只在你给别人做角色卡时才用得上。Player Setup(玩家设置) 让角色卡在玩家开始 Roleplay(角色扮演) 或 Conversation(对话模式) 聊天时向玩家提问，再根据回答建立一个用户角色。作者在 Character Editor(角色编辑器) 里设置，玩家在新建聊天的设置向导里作答。

## Player Setup 的作用

用户角色就是在聊天里代表你的那张角色卡，见[用户角色](personas.md)。通常你会在开始游玩之前自己写一个。有了 Player Setup，角色卡会改为附带一份用户角色模板：五个用户角色字段（**Description**(描述)、**Personality**(性格)、**Backstory**(背景故事)、**Appearance**(外观) 和 **Scenario**(场景设定)），其中留有给玩家的空位，另外还附带用来填这些空位的问题。

玩家用这张角色卡开始 Roleplay 或 Conversation 聊天时，可以选择 **Create your persona**(创建你的用户角色)，回答问题，然后得到一个新的普通用户角色。Marinara 会把答案一次性写进用户角色的文本。玩家可以像对待其他用户角色一样编辑、保留或删除它。角色卡本身不会改变。

角色卡还可以提出角色问题，这些问题的回答保存在当前这个聊天里，而不是用户角色里，见[角色问题](#character-questions)。Player Setup 使用现有的宏语法，不会运行任何脚本。

## 作者如何设置

1. 在 Character Editor 里打开这个角色，见[创建和编辑角色](creating-and-editing-characters.md)。
2. 打开 **How they talk**(说话方式) 分组中的 **Player Setup** 区域。
3. 开启 **Ask players these questions**(向玩家提出这些问题)。开关下方会出现一份简短的 **How Player Setup works**(Player Setup 的用法) 说明。

关闭这个开关会隐藏 Player Setup 的字段，但已经写好的内容会保留。

### 让 Professor Mari 来写

去问 [Professor Mari](../home/professor-mari.md)，例如：“给 Queen Ayrene 写一份有趣的 Player Setup，附带一个模板用户角色。”她会写好问题和用户角色字段，并开启 Player Setup。保存之前，应用会先检查她写的内容。拼错的名称、没有对应问题的 `{{name}}`，或者缺了 `#` 的条件，都会退回给 Professor Mari 修改。如果是角色问题，她还会把它的 `{{name}}` 写进角色卡自己的某个字段。她的改动会显示在一张改动卡片上，你可以审查或撤销。

### 添加用户角色问题

在 **Persona Questions**(用户角色问题) 下点击 **Add Question**(添加问题)。每个问题的用法都和预设变量一样，也就是一个有名字、等着答案来填的空位，见[预设](../prompts/presets.md)。一张角色卡最多可以有 100 个问题。

| 字段 | 作用 |
| --- | --- |
| **Variable Name**(变量名) | 你在字段里使用的名字，比如 `faction`。只能用字母、数字和下划线，并且要以字母或下划线开头。名字区分大小写：`Gender` 和 `gender` 是不同的名字。 |
| **Question (shown to user)**(向用户展示的提问) | 玩家读到的问题。它可以引用前面的答案，比如 `What does {{player}} look like?`。`{{char}}` 是角色卡的名字，`{{user}}` 是玩家的名字。 |
| **Options**(选项) | 把问题变成选择题。默认选中第一个选项。没有选项时，玩家自己输入自由文本答案。 |
| **Value**(值) | 写进用户角色的内容。大小写按你输入的原样保留，其中的宏会被填入。留空就使用该选项的标签。如果答案要放在句子中间，就用小写的值，比如 `ranger`。 |
| **Help text for players**(给玩家的说明文字) | 显示在选项下方的可选文字。 |
| **Allow own answer**(允许自己作答) | 在你的选项旁边加上一个 **Write your own**(自己填写) 选项。 |
| **Multi-Select**(多选) | 允许玩家选择多个选项，选中的各项用分隔符连起来。 |

名为 `player` 的问题用来设置用户角色的名字。没有这个问题时，会先询问玩家的名字。名字为空、无效、重复，或者已被内置宏占用，以及某个问题没有被任何字段用到时，编辑器都会发出警告。

### 编写用户角色字段

像写自己的用户角色一样写这五个字段，在需要填入答案的地方写上 `{{name}}`。点进某个字段，就能看到它的 **Available variables**(可用变量)；点击其中一个，就会把它插入到光标所在的位置。

```text
Name: {{player}}
Class: {{class}}
Role: {{player}} is a {{class}} sworn to {{faction}}.
```

用 `{{#if}}` 让某些文字只在特定答案下显示：

```text
{{#if knowsHer == yes}}Grew up next door to {{char}}. {{relationToAna}}{{/if}}
```

只出现在 `{{#if}}` 里的问题，只有条件成立时才会被问到。在这个例子中，`relationToAna` 是一个追问，玩家回答 **yes** 之后才会出现。比较时不区分大小写。

`{{user}}` 和 `{{char}}` 在创建出的用户角色里仍然保留为宏。其他宏（由 Marinara 填入内容的占位符，比如代表随机数的 `{{random}}`，或代表时间的 `{{time}}`）会在创建用户角色时填入一次；如果那时没有值，就留空。

底部的 **Rendered preview**(渲染预览) 会显示用示例答案生成的用户角色，并按顺序列出会问到的问题。

<a id="character-questions"></a>

### 角色问题

同一个区域里还有第二个列表，**Character Questions**(角色问题)。它们的用法和用户角色问题一样，但回答保存在聊天里，而不是用户角色里。把名称写进角色卡自己的某个字段（**Description**、**Personality**、**Backstory**、**Appearance** 或 **Scenario**），因为模型读取的正是这些字段。在 Conversation 聊天里，模型还会读取角色卡在 **Conversation**(对话) 区域里的 **About Me** 和 **Convo Behavior**，所以名称写在那里也可以，该区域提供同样的 **Available variables**。

```text
{{char}} treats {{relationshipToUser}} with open warmth.
```

开场白可以使用角色问题的 `{{name}}`，并显示玩家的回答。开场白也可以使用用户角色问题的 `{{name}}`，例如 `Ah, so you are a {{class}}`，但只有玩家在新建聊天的设置向导里创建那个用户角色时才会填入，并且只出现在第一条消息及其备选开场白里。如果用的是已有的用户角色或 **Use a Profile**(使用配置)，标签会按原样显示，Character Editor 也会向你发出警告。点进某条开场白，它的 **Available variables** 会列出这两类问题，并带有标注。

回答以聊天变量的形式保存，因此每个聊天可以给角色卡不同的值，你永远不需要修改角色卡。只要角色卡在聊天里，它的角色问题就会被问到，不管玩家是否创建用户角色。只有在创建用户角色时，窗口里才会出现 **About you**(关于你)。

需要知道三件事：

- **一直没有填写的回答会保留为原样的标签。** 自由文本问题没有默认值，所以不经过向导开始的聊天会把 `{{name}}` 原样显示出来。选择题以第一个选项作为默认值，大多数角色卡这样就够了。
- **同一个聊天里的两张角色卡声明了同一个名称，就会共用一个值。** 两张卡都使用最后保存的那个回答。窗口会向你发出警告。
- **角色卡离开聊天时，会带走它的回答。** 移除一个角色时，由它的角色问题创建的聊天变量会被删除，除非聊天里还有别的角色声明了同一个名称。

## 以玩家身份回答问题

1. 新建一个 Roleplay 或 Conversation 聊天。在 **Persona & Characters**(用户角色与角色) 这一步，角色列表里带 Player Setup 的角色卡会显示一个小小的人形加号图标。
2. 添加这个角色。想得到一个新的用户角色，就选中 **Your Persona**(你的用户角色) 顶部的 **Create your persona**。它会写明自己属于哪张角色卡。选其他任何选项，包括 **None**(无)，都会跳过用户角色。
3. 点击 **Next**(下一步)。只要聊天里有任何一张角色卡带角色问题，不管你是否创建用户角色，问题窗口都会打开。
4. 回答问题。角色问题排在最前面，每张角色卡一节；如果正在创建用户角色，后面还有 **About you**。你的回答让某个追问变得相关时，它就会出现。在电脑上，窗口打开时就有足够的宽度放下两列问题。拖动边缘或角落可以调整大小，下次打开时会保持这个大小。
5. 点击 **Review persona**(预览用户角色)，查看你的回答会生成的名字和各个字段。你的回答填入的部分会高亮显示。预览不会保存任何内容。
6. 点击 **Create persona**(创建用户角色)；如果没有创建用户角色，就点击 **Save answers**(保存回答)。角色的回答会保存在聊天里，然后向导继续往下走。

如果没有成功：如果用户角色已经创建但没有被选中，就在 **Your Persona** 下选择它。如果回答没能保存，聊天会改用每张角色卡的默认值。

这些问题在新建 Roleplay 和 Conversation 聊天的设置向导里提问。Roleplay 设置向导里的 **Use a Profile** 不会提问。这样开始的聊天会填入每个选择题的第一个选项，所以 `{{relationshipToUser}}` 会被解析成值，而不是显示成标签；自由文本问题则仍保留为原样的标签。在向导里回答会替换这个默认值，只对该聊天生效。

设置完成后，也可以在 **Chat Settings**(聊天设置) 里回答：

- Roleplay 或 Conversation 聊天里的 **Persona**(用户角色) 选择器会为聊天里每张提供创建用户角色的角色卡列出 **Create your persona**。跳过了向导，或者之后想要一个新的用户角色时，就用它。见[在聊天里选择用户角色](choosing-your-persona.md)。
- **Characters**(角色) 里角色旁边的 Player Setup 标记会单独重新打开那张角色卡的角色问题。窗口打开时显示的是聊天里已经保存的回答，所以只改一处并保存，其他回答会保持原样。保存还会恢复你从 **Chat Variables**(聊天变量) 里删掉的回答。其他角色卡的回答不受影响，只有两张角色卡共用的名称例外：它只有一个值，所以两张卡都会读到新的回答。

把带有角色问题的角色卡加入一个正在进行的 Roleplay 或 Conversation 聊天时，无论是从 **Chat Settings** 加入，还是把它拖到聊天上，都会先问它的问题。在 Roleplay 聊天里，随后 Marinara 会提供这张卡的开场白，其中填入并高亮显示你的回答。Conversation 聊天没有开场白，所以问完问题就结束了。

## 分享带 Player Setup 的角色卡

Player Setup 和角色卡保存在一起。**Marinara Native** 和 **Compatible PNG Card** 导出会保留它，所以导入这张卡的玩家也能拿到这些问题。**Compatible JSON** 不包含它。导入的角色卡如果有超过 100 个问题，只保留前 100 个。见[导入和导出角色卡](import-export.md)。

## 相关指南

- [创建和编辑角色](creating-and-editing-characters.md)
- [用户角色](personas.md)
- [在聊天里选择用户角色](choosing-your-persona.md)
- [宏](../prompts/macros.md)
- [导入和导出角色卡](import-export.md)
