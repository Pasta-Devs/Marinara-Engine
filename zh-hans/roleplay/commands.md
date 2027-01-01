# Roleplay 命令

命令是角色在 Roleplay(角色扮演) 聊天中可以自行执行的操作。角色会以 `[illustrate: ...]` 这样的简短方括号文本，把命令写在回复里。Marinara 读取括号内容，执行操作，并把括号从消息中隐藏。想让角色主动展示图片、播放声音、保守秘密、隐瞒某人的身份或发起战斗时，就可以使用命令。所有命令都可按需启用，初始均为关闭。

<a id="turn-on-a-command"></a>

## 开启命令

1. 打开 **Chat settings → Agents**(聊天设置 → 智能体)，展开 **Commands**(命令)。
2. 开启顶部的 **Commands** 开关。里面的每条命令初始都处于关闭状态。
3. 开启需要的命令。变灰的命令会显示还缺少什么条件。

- **Illustrations**(插图)、**Video clips**(视频短片)：把 Illustrator 智能体添加到此聊天。
- **Combat**(战斗)：把 Combat 智能体添加到此聊天。
- **Soundtrack**(配乐)：添加 Music DJ 智能体，并开启智能体。
- **Whisper**(悄悄话)：使用单人聊天，或采用 **Individual**(单独) 生成方式的群聊。
- **Sound cues**(音效提示)：播放 Game assets(游戏资源) 中的声音无需额外配置。要生成新声音，选择一个已开启音效的 Music & sound effects(音乐与音效) 账号。
- **Gallery pictures**(图库图片)：各角色的 Gallery(图库) 中带有描述的图片。最多提供最新的 20 张，不含表情符号和贴纸。见[描述图片](../characters/galleries.md#describe-pictures)。
- **Documents**(文档)、**HTML artifacts**(HTML 制品)、**Masks**(面具)、**Personal notes**(个人笔记)、**Reminders**(提醒)、**Rolls**(掷骰)、**Direct messages**(私信)、**Interruptions**(打断)：无需额外配置。

**Rolls**、**Combat**、**Documents**、**Whisper** 和 **Masks** 还需要选择谁可以使用：**All**(全部) 角色，或仅限 **Narrator**(旁白)。旁白是你在 **Narrator character**(旁白角色) 下选择的角色。旁白可以使用仅限旁白的命令，并读取所有人的笔记、提醒、悄悄话和面具。

如果没有成功：命令变灰说明缺少所需智能体，或聊天类型不符合要求。查看开关下面的说明。

<a id="illustrations"></a>

## 插图

开始之前：把 Illustrator 智能体添加到聊天，并开启 **Illustrations**。

角色可以用 `[illustrate: subject="..." characters="..."]` 请求图片。图片使用此聊天的 Illustrator 设置，显示在消息下方。

开启 **Render in-line**(内嵌显示)，就能在消息中角色写下命令的位置显示图片。选择图片可查看提示词。要移除图片，请右键点击图片，或在手机上长按图片，然后选择 **Remove from message**(从消息中移除)。此设置只对新图片生效，不会改变 Illustrator 智能体自行生成的图片，也不会改变 Visual novel(视觉小说) 布局。

也可以自己用 `/illustrate` 生成插图。在 Roleplay 中，这需要 Illustrator 智能体。

<a id="sound-cues"></a>

## 音效提示

开启 **Sound cues**，角色就能用 `[sound: description="..."]` 播放一段短音效。Marinara 会先在[游戏资源](../game/game-assets.md)中查找匹配的音效，包括初始音效、上传的音效和之前生成的音效。查找方式与 Game mode(游戏模式) 相同，按文件夹和文件名中的词匹配；开启[按含义匹配资源](../game/game-assets.md#match-assets-by-meaning)后，还会按含义匹配。

**Sound source**(音效来源) 决定没有匹配音效时怎么处理：

| 选项 | 没有匹配音效时 |
| --- | --- |
| **Library, then generate**(先查资源库，再生成)（默认） | Marinara 使用 **Sound effects account**(音效账号) 生成新音效并保存到 Game assets，后续音效提示就能找到它。 |
| **Library only**(仅使用资源库) | 不播放声音。Marinara 不生成任何内容，所以无需账号。 |

如果没有成功：使用 **Library only** 时，上传一个文件名能说明内容的音效，或开启 **Match assets by meaning**(按含义匹配资源)。

<a id="artifacts-on-demand"></a>

## 按需生成物件

开启 **HTML artifacts**，旁白就能制作一个故事世界中的物件，例如法术书的一页、招牌、信上的素描或终端输出。命令是 `[html: prompt="..."]`，无需智能体。也可以自己用 `/html <what you want>` 请求生成。

回复完成后，物件会出现在旁白放置命令的位置。在 Visual novel 布局中，只会看到一个标记。一条回复最多生成 3 件物件，每件都是一次独立的模型请求。请求优先使用 **Immersive HTML**(沉浸式 HTML) 智能体的连接，没有就用默认智能体连接，再没有就用聊天的连接。该连接的 **Parallel requests**(并行请求数) 设置（在账号编辑器中）决定同时运行多少个请求。若只需要一个带样式的简单页面，内置的 **Documents** 类型免费且即时完成。

旁白看不到物件的 HTML。之后的回合里，旁白看到的是简短的纯文本版本：物件中可读的文字，以及一句外观描述。打开消息下方的“used html command”标记，可以阅读或编辑这段文字，也可以删除物件；删除后，旁白也不会再记得它。生成物件失败时，标记会说明原因。

<a id="let-characters-start-a-fight"></a>

## 让角色发起战斗

开始之前：从 **Agents → Agent organizer**(智能体 → 智能体管理器) 安装 **Combat**，把 **Combat** 智能体添加到此聊天，并开启 **Combat** 命令。

场景进入战斗时，角色就可以用 `[combat]` 发起战斗。Combat 智能体会根据当前场景开始追踪遭遇战。开启此命令后，Combat 智能体不会在每次回复时都运行。它只会在收到 `[combat]` 命令后，或已有遭遇战进行时运行。

在 **Who can start combat**(谁可以发起战斗) 中选择 **All** 角色或仅限 **Narrator**。仍可自己用 **Encounter**(遭遇战) 发起战斗。见[战斗遭遇（Roleplay）](combat-encounters.md)。

<a id="whispers-and-secrets"></a>

## 悄悄话与秘密

开启 **Whisper**，就能在回复中加入私下的话、秘密和幻象。命令是 `[whisper: character="name" text="the secret"]`。指定聊天中的一个角色，或自己的用户角色。只有这个角色、旁白和发送者的提示词会收到这段文字。发送者是说悄悄话的角色；使用 Impersonate(代写) 时，则是你的用户角色。如果名字未知或有歧义，Marinara 会忽略这条悄悄话，秘密不会因此泄露。

- **Reveal a secret**(揭示秘密) 会在屏幕上显示悄悄话。它只改变你能看到的内容，不改变角色知道什么。发给用户角色的悄悄话会立即显示。
- 语音朗读回复时，发给你用户角色的悄悄话会用耳语的方式念出来。发给角色的悄悄话绝不会被朗读。见[发给用户角色的悄悄话](../media/tts-setup.md#whispers-to-your-persona)。
- **Edit whisper**(编辑悄悄话) 可修改文字，然后点击 **Save**(保存)。要移除悄悄话，清空文字后点击 **Save**。**Cancel**(取消) 会保持原样。
- 可以在自己的消息里写悄悄话，私下告诉某个角色。编辑角色或旁白的消息时，同样的方括号命令也有效。文字可以跨行，也可以保留引号，例如 `text=""I love you.""`。
- 只包含悄悄话的消息，会对接收者以外的角色隐藏。
- 如果对某些角色使用消息上的 **Hide from AI**(对 AI 隐藏)，悄悄话的接收者仍会收到悄悄话，但不会收到消息的其他部分。

智能体也能读取悄悄话：

- 以下智能体会读取：Echo Chamber、追踪器、Lorebook Keeper 和 Long-Term Memory。群聊中的 **Smart**(智能) 回复顺序也会读取，所以悄悄话可以让那个角色接下来回复。
- 每条悄悄话都标为私密，并注明接收者。智能体可能把悄悄话用于撰写世界书条目或追踪器备注等内容，而其他角色可能看到这些文字。
- 在托管的多人房间中，智能体和 **Smart** 回复顺序都不会收到悄悄话。
- Relationship Tracker 和 Memory Nag 自行读取聊天，看不到悄悄话。

<a id="hide-a-truth-behind-a-phrase"></a>
## 用一个说法隐藏真相

开启 **Masks**(面具)，角色或旁白就能向你隐瞒某件事，例如陌生人是谁、盒子里有什么，同时提前定好真相。命令是 `[mask: show="a man in a green sweater" truth="Joe Smith"]`。你只会在句子里读到表面的说法。之后的回复会同时收到说法和真相，所以故事能保持前后一致。面具适用于单人聊天和两种群聊。

谁的提示词会收到真相：

- 单人聊天，或采用 **Merged (narrator)**(合并（旁白）) 生成方式：负责回复的角色或旁白。
- 采用 **Individual**(单独) 生成方式：写下面具的角色、旁白，以及面具用 `known="name, name"` 点名的角色。如果名字未知或对应两个角色，Marinara 会忽略它。其他角色只会收到说法。
- 使用 **Impersonate**(代写) 时，你的用户角色只会收到说法。

开关下方的 **Masked phrases**(面具说法) 决定你看到什么：

| 选项 | 你看到的内容 |
| --- | --- |
| **Hidden**(隐藏，默认) | 说法没有任何标记，也没有通知告诉你角色用了面具。 |
| **Spoiler**(剧透) | 说法带有点状下划线。选中它可以查看真相，或选择 **Edit**(编辑)。 |

要查看、修改或移除面具(选择 **Hidden** 时也可以)：

1. 在消息下方打开 **More actions**(更多操作)，选择 **Masks**。命令开启期间，每条消息都有这个选项，所以它不会暴露哪条消息有面具。
2. 修改 **Truth**(真相) 下方的文字，然后选择 **Save**(保存)。采用 **Individual** 生成方式时，还可以在 **Who else knows the truth**(还有谁知道真相) 下开启角色。
3. 要揭下面具，选择 **Remove**(移除)。说法会留在消息中。之后的回复不再收到真相。

你可以在自己的消息里写面具，也可以在编辑任意消息时写。编辑带有面具的消息时，请在文字中保留它的说法。如果删除或改写说法，面具也会消失。

> **注意：** 你仍可能通过其他途径得知真相。角色可能在回复中说漏嘴。会读取悄悄话的智能体(例如追踪器和 Lorebook Keeper)也会读取面具，它们写下的内容可能透露真相。[Peek prompt](../chats/peek-prompt.md) 会显示完整的提示词，其中包含所有真相。

聊天摘要和 [Advanced memory recall](../agents/advanced-memory.md) 只读取说法。在托管的多人房间中，访客和智能体也只会收到说法。

## Merged 群聊中的笔记

采用 **Merged (narrator)**(合并（旁白）) 生成方式时，一条回复会替所有角色发言，因此旁白负责保存所有笔记和提醒：

- 没有指明角色的笔记属于旁白自己，用来记住想要延续的故事线。如果选择了 **Narrator character**，笔记就属于那个角色。
- 旁白也可以替某个角色保存笔记，例如秘密或计划。提示词中的笔记会标明只有那个角色知道这些内容。
- 把群聊切换到 **Individual** 生成方式后，每条笔记又会归各自的角色所有。角色会重新只收到自己的笔记，旁白角色仍可读取全部笔记。

<a id="your-private-notes"></a>

## 你的私人笔记

开启 **Personal notes**，然后在自己的消息中写入 `[notes: content="your private note"]`。只有旁白会收到这些笔记，其他角色和共享智能体都收不到。可在消息的命令详情中编辑或删除笔记。如果某个角色被禁用或移出群聊，旁白就不再收到那个角色的笔记。重新启用角色后，笔记也会恢复。

也可以给单条消息留备注：

1. 选择消息下方的 **Bookmark, pin or note**(书签、固定或备注)。
2. 写一条 **Private note**(私人备注)。默认保持私密，不会发送给模型。
3. 要分享给模型，开启 **Show the note to the narrator character**(向旁白角色显示这条备注) 并选择一个角色。只有那个角色会收到备注，位置在对应消息旁边。分享需要单人聊天，或采用 **Individual** 生成方式的群聊。

**Remove note**(移除备注) 也会停止分享。

<a id="video-clips"></a>

## 视频短片

开始之前：把 Illustrator 智能体添加到聊天，并在 Illustrator 的 **Scene videos**(场景视频) 下选择视频连接。

开启 **Video clips**，角色就能用 `[video: subject="the moment" motion="what moves and how the camera moves" characters="names"]` 请求关键时刻的短片。模型会被告知：当重点是动作时，优先用它而不是 `[illustrate]`。短片以 Illustrator 的 **First frame**(首帧) 所指定的图片开头（新生成的 Illustrator 图片、角色头像或立绘，也可以不指定）。短片准备好后会在回复中播放。只有 **Video run interval**(视频运行间隔) 允许时，角色才能请求短片，每段短片都会计入 **Max videos per reply**(每次回复的视频数)（**Settings → Images & video → Video generation**(设置 → 图像与视频 → 视频生成)）。

<a id="character-interruptions"></a>

## 角色打断

开启 **Interruptions**，角色就可以在适合打断的时候截断最新消息。命令是 `[interrupt: part="a verbatim phrase of at least three words"]`。Marinara 会在回复之前的那条消息里找到该短语，在该短语之后截断消息，并加上破折号。截断的对白会保留结尾的引号。如果找不到该短语，或它出现了两次，消息就保持原样。

要恢复原文，打开回复的命令信息，选择 **Restore original message**(恢复原始消息)。重新生成前会先恢复完整原文，让新回复重新决定。选择已有的备选回复时，会应用那条备选回复的打断，除非你已恢复原文。之后手动做的编辑会保留。

## 相关指南

- [Roleplay 模式：入门](getting-started.md)
- [战斗遭遇（Roleplay）](combat-encounters.md)
- [Illustrator 智能体](../media/illustrator-agent.md)
- [斜杠命令参考](../chats/slash-commands.md)
- [选择角色可以使用哪些命令](../conversation/getting-started.md#choose-which-commands-a-character-can-use)（Conversation(对话模式)）
