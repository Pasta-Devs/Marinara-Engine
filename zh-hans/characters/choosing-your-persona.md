# 在聊天里选择用户角色

每个聊天都有自己的用户角色，也就是代表你的那张角色卡。你可以在 Chat Settings(聊天设置) 里选择，也可以在新建聊天时选，或者用输入框附近的快捷切换器来选。

开始之前：先创建一个用户角色。见[用户角色](personas.md)。

这个选择只对该聊天生效，所以不同的聊天可以使用不同的用户角色。选择 **None**(无) 即可不使用用户角色。这时 AI 会称呼你为“User”，也不会收到任何用户角色详情。这适用于 Conversation(对话模式)、Roleplay(角色扮演) 和 Game Mode(游戏模式)。

## 在打开的聊天里快速切换

这是最快的方法。在电脑上，**Quick Persona Switcher**(快速切换用户角色) 就是输入框附近那个圆形的小头像按钮。它的悬停提示会显示用户角色的名字；没有设用户角色时，显示的是 **Quick Persona Switcher**。菜单打开后，**None** 那一行显示的是 **No persona selected**。

1. 点击头像按钮。一个标题为 **Personas** 的菜单随即弹出。
2. 点一个用户角色即可立刻切换，点 **None** 则不使用用户角色。

用户角色按文件夹分组显示，没有文件夹的归在 **Ungrouped**(未分组) 下面。

在手机上，用户角色切换和连接切换共用一个菜单。点输入框附近的 **Quick Switcher**(快速切换器) 箭头，再打开 **Personas** 选项卡。**Connections**(连接) 选项卡也在同一个菜单里。

聊天中途换用户角色不会改写之前的消息。已经发出去的每条消息，都保留发送时所用的用户角色。

## 在 Chat Settings 里设置

1. 打开 **Chat Settings**。除非移动过，否则它的按钮在聊天的右上角。
2. 找到 **Persona**(用户角色) 区域，它的说明文字开头是“Your persona defines who you are in this chat.”
3. 点击 **Choose Persona**(选择用户角色)。设好用户角色之后，这个按钮会变成 **Change Persona**(更换用户角色)。在那之前，这个区域显示“No persona selected.”
4. 在选择器里搜索（占位文字是 **Search personas**），然后点中一个用户角色。

想清掉用户角色，点它旁边的 X，或者在选择器里选 **None**。

如果没有成功：只能选已经创建好的用户角色。先创建一个，或者使用选择器里的 **Create your persona**(创建你的用户角色)（见 [Player Setup](interactive-onboarding.md)）。

在 Game Mode 里，这一区域会用游戏里队伍的说法来表述，但标签仍然是 **Persona**。

<a id="color-your-name-in-messages"></a>

### 为消息中的用户角色名字着色

在 Roleplay 聊天中，**Persona** 区域有 **Color Persona Name in Text**(为正文中的用户角色名称着色) 开关。它会用用户角色的名字颜色显示消息中的用户角色名字、Conversation 显示名称和 **Other names**(其他名字)。在你改动这项设置前，它会跟随 **Characters** 区域的 **Color Character Names in Text**(为正文中的角色名称着色) 设置。聊天中如果有同名角色，该角色仍用自己的颜色。要显示颜色，先在 Persona Editor(用户角色编辑器) 的 **Colors**(颜色) 区域中设置用户角色的名字颜色。

<a id="send-only-your-public-face"></a>

### 只发送你的公开形象

在 Roleplay 聊天中，**Persona** 区域还有 **Send Public Face**(发送公开形象) 开关。想对角色们隐藏用户角色的秘密，就开启它：之后每条回复收到的是用户角色的名字和 **Public Face**(公开形象)，代替它的 **Description**、**Personality**、**Backstory**、**Appearance**、**Scenario** 和 **Example Dialogue**。你的 RPG 属性仍会发送。它默认关闭，按聊天分别设置。

- **Public Face** 为空的用户角色会完整发送。
- Impersonate 仍会读取完整的用户角色，因为在那里模型是以你的身份写作。
- 智能体按各自的 **Persona** 来源设置读取。见[其他设置](../agents/custom-agents.md#other-settings)。
- 预设里的 `{{persona}}`、`{{personaBackstory}}` 等宏仍会发送各自指定的内容。这个开关改变的是预设中的 **Persona** 标记。见[预设](../prompts/presets.md)。

**Public Face** 该写什么，见[性格与故事](personas.md#personality--story)。

## 新建聊天时

New Chat 设置向导里有一个 **Your Persona**(你的用户角色) 字段，用的是同一个可搜索的选择器，也带 **None** 选项。在 New Game Setup 向导里，这个字段叫 **Player's Persona**(玩家的用户角色)，聊天会保留这个选择。

在 Roleplay 或 Conversation 聊天里，选择器还可能提供 **Create your persona**，它会提出角色卡的问题，并据此建立一个用户角色。见 [Player Setup](interactive-onboarding.md)。

## 扮演一个角色

想把一张角色卡当作自己的身份，就在 **Settings → Advanced → Message Tools**(设置 → 高级 → 消息工具) 里打开 **Show characters in Persona pickers**(在用户角色选择器中显示角色)。之后选择器里会出现一个 **Play as a character**(扮演角色) 分组，列出你的角色。

## 相关指南

- [用户角色](personas.md)
- [Player Setup](interactive-onboarding.md)
- [聊天设置总览](../chats/chat-settings.md)
