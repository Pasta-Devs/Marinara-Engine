# 场景：分支出一段角色扮演

场景是从另一个聊天（通常是 Conversation(对话模式) 聊天）里分支出来的一段短小的角色扮演。想插一段闪回、一次约会或一场打斗，又不想丢掉主线时，就用它。

每个场景都是一段独立的 Roleplay 聊天，有自己的背景、角色和开场消息。场景开着的时候，原来的 Conversation 聊天里会出现一张卡片，写着 **A scene is in progress**，上面有一个 **Go to Scene**(前往场景) 按钮。

场景进行期间，场景里的角色不会在 Conversation 聊天里回复，聊天里会有提示说明它们正在一个进行中的场景里。如果仍想让它们在那里回答你，就在卡片上开启 **Allow replies here**(允许在这里回复)。这个开关默认关闭。开启后，你给场景角色发消息时它们会回复，但它们仍不会主动在那里发消息。

## 开始一个场景

开始之前：打开一段已经有一些消息的 Conversation 聊天。见 [Conversation 模式：入门](../conversation/getting-started.md)。

1. 在消息框里输入 `/scene` 和一句简短描述。`/rp` 的效果一样。例如：`/scene we sneak into the old library at midnight`
2. 按 <kbd>Enter</kbd>。**Scene prompt setup**(场景提示词设置) 会打开。
3. 如果看到 **Scene persona**(场景用户角色)，选择由谁来扮演你。**Use the Conversation persona**(使用 Conversation 聊天的用户角色) 会沿用这段 Conversation 的用户角色。
4. 如果看到 **Scene characters**(场景角色)，保持 **Let the scene planner choose characters**(让场景规划器选择角色) 开启，就由 Marinara 来挑。也可以关掉它，自己选择至少一个角色。
5. 选择一个 **Prompt preset**(提示词预设)。保留 **None**(无)，就使用默认 Roleplay [设置方案](../chats/settings-profiles.md#choosing-the-default-profile)的预设。Marinara 会记住你的选择，供下一个场景使用。
6. 在 **POV**(视角) 下选择 **First Person**、**Second Person** 或 **Third Person**。
7. 在 **Tense**(时态) 下选择 **Past**、**Present** 或 **Future**。
8. 可选：在 **Extra instructions**(额外说明) 里写点提示，引导场景走向。
9. 点击 **Plan scene**(规划场景)。

场景会作为一段新的 Roleplay 聊天出现在你的聊天列表里，开场消息交代好当前情境。在设置窗口里点击 **Cancel**(取消)，就会停下来，不创建场景。

只要聊天积累了足够多的历史，单独输入 `/scene` 也行。如果聊天里还一条消息都没有，Marinara 会请你先补一句描述，或者先聊几句。

角色也可以提议开始一个场景。它的回复旁会出现一个 **Set up scene**(设置场景) 邀请。点击它打开 **Scene prompt setup**，然后从第 3 步接着做。**Cancel** 会关闭设置，邀请仍然可用，刷新页面后也一样。

场景的开场方式：

- 和任何新建的 Roleplay 聊天一样，它以你的默认 Roleplay 设置方案为基础。[设置方案](../chats/settings-profiles.md)是一组保存下来的聊天设置。
- Marinara 会先发出最多两条旁白消息：第一条简短说明这个场景怎么演，第二条描述场景。场景规划里没有说明或描述时，就跳过对应的消息。
- 只有一个角色时，开场以这个角色的口吻写成，说出口的话放在双引号里，除非你的写作指令规定了别的风格。
- 群组场景的开场遵循方案里的群聊模式。默认是 **Merged (Narrator)**(合并叙述)：一条回复演完所有角色。在 **Individual**(各自独立) 模式下，由负责开场的角色来写。见[群聊](../chats/group-chats.md#choose-who-speaks)。

## 使用场景操作条

在场景里，消息框上方操作条里的按钮用于控制场景。显示哪些按钮，取决于场景是否从 Conversation 聊天开始。

| 按钮 | 作用 |
| --- | --- |
| **Back to conversation**(返回聊天) | 回到开启这个场景的 Conversation 聊天。场景仍然开着。只有从 Conversation 聊天开始的场景才显示。 |
| **End Scene**(结束场景) | 保存一份摘要并结束场景。会先打开 **End Scene** 窗口。 |
| **Discard**(丢弃) | 删除场景，什么都不保存。在 **Discard scene?** 处点击 **Yes**。 |
| **Convert**(转换) | 把场景变成一段独立的 Roleplay。见下文。 |

要结束场景，就在 **End Scene** 窗口里点击 **End Scene**。Marinara 把一份简短摘要作为记忆写进来源聊天时，按钮会显示 **Saving...**，然后把你带回那里。**Cancel** 会让场景保持打开。**Discard** 什么都不留。结束和丢弃都会把场景从你的聊天里移除。

## 更改场景摘要的写法

摘要遵循 **Scene Summary Prompt**(场景摘要提示词)，也就是在场景消息之后发给模型的指令。默认情况下，它要求写一份生动而简洁、最多 200 个词的摘要。这些设置适用于每个场景，与 Roleplay 的 **Chat Summary**(聊天摘要) 提示词相互独立。见[记忆功能](../agents/memory.md#chat-summary-roleplay)。

1. 点击场景操作条上的 **End Scene**。
2. 点击 **Save as template**(另存为模板)，输入一个名字，然后在弹出的对话框里点击 **Save as template**。内置默认值无法修改，所以你编辑的是自己的副本。
3. 编辑 **Scene Summary Prompt** 下面的文字。在字段以外的地方点击一下，改动就会保存。
4. 在 **Maximum words**(最大词数) 里输入一个数字。指令里的 `{{maxWords}}` 会替换成这个数字。
5. 点击 **End Scene** 立即写出摘要，或者点击 **Cancel**。无论选哪个，你的设置都会保留。

要切换提示词，就在 **Scene Summary Prompt** 旁边的列表里选一个已保存的模板，或者选 **Built-in default**(内置默认值)。**Delete template**(删除模板) 会删除选中的模板。**Restore defaults**(恢复默认值) 会改回内置默认值和 200 个词，同时保留你的模板。

## 从某条消息复刻场景

想把场景复制到某条消息为止、另外接着演，同时让原场景保持打开：

1. 把鼠标悬停在想分支的那条消息上。
2. 点击它的 **Clone from here**(从这里克隆) 操作。

Marinara 会新建一段独立的 Roleplay，包含到这条消息为止（含这条）的所有消息，显示一条确认提示，然后打开它。

## 把场景转换成 Roleplay

场景已经演成了一个你想当作普通 Roleplay 留下来的故事时，就用 **Convert**。

1. 点击场景操作条上的 **Convert**。
2. 阅读 **Convert this scene into a standalone roleplay?** 下面的说明：它会基于场景新建一段 Roleplay 聊天，并把原场景从它所属的聊天里剥离。不会有场景摘要或角色记忆写回去。
3. 点击 **Convert**；点击 **Cancel** 则什么都不改。

Clone 会保留原场景，Convert 不会。

## 场景的内容分级

Marinara 规划场景时，会根据场景内容将其分为 **SFW** 或 **NSFW**，场景的内容规则也遵循这个分级。从 Game Mode(游戏模式) 聊天发起的场景则沿用游戏的内容分级、分级指南、暴力程度、故事风格和内容边界。见[故事风格、暴力程度和内容边界](../game/story-settings.md#story-style-violence-and-content-boundaries)。

## 场景与已连接聊天

场景是自成一体的。即便父级聊天连接了 Conversation，场景也不会从那边取上下文，而且它会忽略已连接的聊天可以发给关联 Roleplay 的简短引导提示。想在聊天和角色扮演之间保持持续的双向联动，就用已连接聊天。见[把 Conversation 聊天连接到 Roleplay 或 Game](../chats/connected-chats.md)。

## 相关指南

- [Roleplay 模式：入门](getting-started.md)
- [聊天分支](../chats/branches.md)
- [把 Conversation 聊天连接到 Roleplay 或 Game](../chats/connected-chats.md)
