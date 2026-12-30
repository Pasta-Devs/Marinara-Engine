# スラッシュコマンド一覧

スラッシュコマンドとは、メッセージ入力欄に`/`から始まる文字列を入力して、操作をすばやく実行するショートカットです。画面をその場で変えるコマンドもあれば、モデルに文章を書かせるコマンドもあります。

## スラッシュコマンドの使い方

1. チャット下部のメッセージ入力欄にコマンドを入力します。
2. **Send**(送信)をクリックします。そのチャットモードで**Send on Enter**(Enterで送信)がオンなら、<kbd>Enter</kbd>を押しても送信できます。[メッセージの送信とストリーミング](sending-and-streaming.md#send-on-enter)を参照してください。

名前のつづりが違うなどの理由でコマンドを実行できないときは、Marinaraが理由を表示し、入力した内容を添付ファイルごと入力欄に戻します。直してからもう一度送信してください。

`/`を入力するとすぐに、一致するコマンドのメニューが入力欄の上に表示されます。各行には書式と短い説明があります。行をクリックするとコマンドが入力欄に入ります。必要な文字を足して送信します。コマンド名の後にスペースを入れても行が表示されるので、書式を確認できます。そのとき最初の<kbd>Enter</kbd>はメニューを閉じるだけです。入力欄のヒントにも案内があります。Roleplayでは**Write your response, / for commands**、Conversationでは「Message @Alice, / for commands」と表示されます。入力欄の横にあるプラスメニューにはよく使うコマンドが並び、ほとんどの行でコマンドを入力するフォームを開けます。[プラスメニュー](sending-and-streaming.md#the-plus-menu)を参照してください。 どちらのモードでも`/hide`、`/unhide`、`/goto`、`/scene`、`/prompt`を使えます。Roleplayでは`/as`、`/dm`、`/html`、`/impersonate`の各コマンドもあります。

表では、各コマンドの書式をその行に記載しています。`[name]`や`[range]`など、角括弧で囲まれたラベルは実際の値に置き換えてください。角括弧自体は入力しません。`(optional)`と記された入力は省略できます。`|`は選択肢の区切りです。多くのコマンドには、`/continue`に対する`/cont`のような短い別名があります。アプリ内のすべてのコマンドを見るには、次のように入力します。

```text
/help
```

ブラウザー内で動作し、費用がかからないコマンドもあります。そのほかのコマンドはモデルに文章を書かせるため、アカウントを使い、トークン(サービスが数えて課金する単位)を消費することがあります。

スラッシュコマンドは、ConversationとRoleplayのメッセージ入力欄で使えます。Gameで動作するのは、範囲やプロンプトを付けない`/illustrate`(または`/ill`)だけで、Gameのイラストを画像用のアカウントで設定している場合に限ります。それ以外のスラッシュから始まる入力は、通常のテキストとして送信されます。RoleplayとConversationでは、`/photo`、`/illustrate`、`/selfie`、`/video`の各コマンドにIllustratorエージェントが必要で、インストールしている場合にだけ表示されます。

いくつかのコマンドはメッセージ番号を使います。Marinaraは、チャットの最初のメッセージを1番として数えます。`/goto`、`/hide`、`/unhide`がこの番号を使います。**Show message numbers**(メッセージ番号を表示)をオンにすると、番号が表示されます。[メッセージの操作](messages.md#message-display-toggles)を参照してください。

## チャットとメッセージのコマンド

これらはConversationとRoleplayで使えます。

| コマンド | 動作 |
| --- | --- |
| `/help` | すべてのスラッシュコマンドを一覧表示します。 |
| `/send` | 返信を求めずに、自分のペルソナとしてメッセージを投稿します。**Send**と同じように、マクロが展開されます。書式は`/send [message]`です。 |
| `/continue` | 新しいメッセージを作らずに、直前のAIの返信に続きの文章を足します。別名は`/cont`です。**Settings → General → Responses → Add a new line before /continue text**(設定 → 一般 → 応答 → /continueの文章の前に改行を追加)で、続きを空行のあとから始めるか、途切れた位置から始めるかを決めます。 |
| `/goto` | 指定した番号のメッセージまでチャットをスクロールします。別名は`/jump`、`/scroll`です。書式は`/goto [number]`です。 |
| `/hide` | 以降のターンで、メッセージをモデルから隠します。書式は`/hide [range] [name (optional)]`です。 |
| `/unhide` | 隠したメッセージを、再びモデルに送るようにします。書式は`/unhide [range] [name (optional)]`です。 |
| `/sys` | システムメッセージを追加します。チャットに表示されてモデルの動きを誘導しますが、どのキャラクターの発言にもなりません。別名は`/system`です。書式は`/sys [message]`です。 |
| `/prompt` | メッセージを送信せずに、このチャットのプロンプトのプレビューを開きます。`{{prompt}}`を入力しても同じです。[Peek prompt](peek-prompt.md)を参照してください。 |
| `/macros` | `{{user}}`や`{{char}}`などのプロンプトマクロを一覧表示します。別名は`/macro`です。 |
| `/photo` | **Generate a picture**を開き、画像を作って次のメッセージに添付します。コマンドの後に入力した文章が画像の説明になります。Illustratorエージェントが必要です。[画像の生成](sending-and-streaming.md#generate-a-picture)を参照してください。書式: `/photo [what it shows (optional)]`。 |
| `/remind` | タイマーを設定し、時間になったらチャットにリマインダーを投稿します。別名は`/reminder`、`/timer`です。書式は`/remind [time] [message]`です。 |

例:

```text
/goto 27
/hide 3-8
/remind 30m check the oven
```

`/hide`と`/unhide`には、番号1つ、範囲、またはその組み合わせを指定できます。たとえば`/hide 5`、`/hide 3-8`、`/hide 2-5,9,12`です。隠したメッセージはチャットに残りますが、モデルは読みません。

Roleplayでは、範囲のあとにキャラクター名を付けると、そのキャラクターに対してだけメッセージを隠したり、元に戻したりできます。ほかのキャラクターが読める内容は変わりません。

```text
/hide 3-8 Maukie
/hide 2-5,9 "Powers That Be"
/unhide 3-8 Maukie
```

名前を付けない`/unhide`で戻るのは、全員から隠したメッセージだけです。名前を付けると、全員から隠したメッセージは対象になりません。

空白を含む名前は引用符で囲んでください。`/hide Maukie 3-8`のように名前を先に書く従来の形式も、引き続き使えます。名前が複数のキャラクターに一致する場合は、名前を省略せずに入力してください。数字だけの名前は、`/hide 1 "123"`のように引用符で囲み、メッセージ番号と区別してください。メッセージが誰から隠されているかを確認するには、Roleplayのグループチャットで、そのメッセージの**Hide from AI**(AIから隠す)のアバター選択を開きます。

`/remind`には、`h`(時間)、`m`(分)、`s`(秒)を付けた時間と、メッセージを指定します。リマインダーはブラウザーのセッション内に保持されるため、通知されるまでタブを開いたままにしてください。

## ストーリーとロールプレイのコマンド

| コマンド | 動作 |
| --- | --- |
| `/guided` | 次の返信を誘導します。別名は`/narrator`、`/narrate`、`/nar`です。書式は`/guided [direction]`です。 |
| `/as` | キャラクターとしてメッセージを投稿するか、そのキャラクターに返信させます。入力欄に添付したファイルは、キャラクターのメッセージと一緒に投稿されます。別名は`/respond`です。書式は`/as [name] [message (optional)]`です。 |
| `/dm` | Roleplay専用です。物語のキャラクターにテキストメッセージを送ります。送り先は、リンクしたConversation、または`private`を付けたときはそのキャラクターとのプライベートチャットです。`group`を付けると、キャラクターを選ばずにリンクしたConversationの全員に送られます。キャラクターはそこで返信し、Roleplayは返信しません。別名は`/text`です。[物語からキャラクターにテキストメッセージを送る](connected-chats.md#text-a-character-from-the-story)を参照してください。書式は`/dm [name] [message]`、`/dm private [name] [message]`、`/dm group [message]`(名前なし)です。 |
| `/emote` | スプライトの表情を一覧表示するか、切り替えます。別名は`/emotion`、`/sprite`です。書式は`/emote [expression]`です。 |
| `/roll` | ダイスを振って結果を投稿します。別名は`/r`、`/dice`です。書式は`/roll [dice (optional)]`です。 |
| `/random` | 予想外の出来事を加えるよう、モデルに頼みます。別名は`/rand`、`/event`です。 |
| `/scene` | チャットから分岐するRoleplayのシーンを始めます。ConversationとRoleplayで使えます。別名は`/rp`です。書式は`/scene [description (optional)]`です。 |
| `/illustrate` | Roleplay専用です。ギャラリーの画像を生成します。Illustratorエージェントが必要です。別名は`/ill`です。書式は`/illustrate [range=N-M] [characters="Name, Name"] [template=name] [prompt]`です。 |
| `/html` | Roleplay専用です。最新の返信の末尾に、`a spellbook page`のような作中世界のアーティファクトを1つ作ります。書式は`/html [what you want]`です。 |
| `/video` | Roleplay専用です。最新の返信、または指定した内容の短いクリップを、その返信の下に作ります。Illustratorの**First frame**(開始フレーム)設定に従います。Illustratorが必要です。書式は`/video [description]`です。 |
| `/impersonate` | ペルソナとして返信を書きます。通常は投稿し、Chat settingsの**Result goes to**(結果の送り先)が**Message draft**(メッセージの下書き)ならメッセージ入力欄に下書きを作成します。別名は`/imp`です。書式は`/impersonate [direction (optional)]`です。 |
| `/impersonate_draft` | 送信前に編集できるよう、ペルソナの返信をメッセージ入力欄に書きます。投稿はしません。別名は`/impd`、`/imp_draft`です。書式は`/impersonate_draft [direction (optional)]`です。 |
| `/impersonate_post` | **Result goes to**に関係なく、ペルソナの返信をすぐに書いて投稿します。別名は`/impp`、`/imp_post`です。書式は`/impersonate_post [direction (optional)]`です。 |
| `/impersonate_prompt` | このチャットで`/impersonate`が使う指示を設定します。別名は`/imp_prompt`です。書式は`/impersonate_prompt [prompt or reset]`です。 |

ほとんどのコマンドは、Roleplayで使うのに向いています。`/impersonate`系のコマンドは、Conversationでは使えません。

### 返信を誘導する

```text
/guided make him confess he is lying
/guided respond as "Powers That Be" describe the approaching storm
```

`respond as`の代わりに、`reply as`や`respond for`も使えます。[ガイド付き生成とImpersonate](guided-and-impersonate.md)を参照してください。

### キャラクターとして投稿する

メッセージを省略すると、そのキャラクターの次の返信をモデルが書きます。入力欄に添付したファイルは、そのキャラクターが送ったかのように、キャラクターのメッセージと一緒に投稿されます。ファイルだけでメッセージがない場合は、ファイルが単独で投稿されます。返信先のメッセージを選んでいた場合は、キャラクターのメッセージはそのメッセージへの返信になります。

```text
/as Dottore "The experiment begins."
/as Dottore
```

### ダイスを振る

`/roll 2d6`は、6面ダイスを2個振ります。`/roll 1d20+5`のように補正値を足せます。何も付けずに`/roll`だけを入力すると、`1d20`を振ります。一部のダイスだけを採用するには、`kh`(高い出目を採用)または`kl`(低い出目を採用)と個数を付けます。`/roll 4d6kh3`は高い3個を合計し、`/roll 2d20kl1`は2個のうち低いほうを採用します。`dl`と`dh`は、代わりに低い出目または高い出目を除外します。たとえば`/roll 4d6dl1`です。合計に含まれないダイスも、薄く表示されます。

### スプライトを切り替える

スプライトとは、表情を表したキャラクターの立ち絵です。`/emote`だけを入力すると使える表情の一覧が表示され、表情の名前を指定するとその表情に切り替わります。

```text
/emote joy
/emote "Powers That Be" joy
```

名前を指定して表情を省略すると、そのキャラクターの表情を一覧表示します。スプライトをアップロード済みのRoleplayチャットが必要です。[キャラクターのスプライト](../characters/sprites.md)を参照してください。

<a id="illustrate-and-make-artifacts"></a>

### イラストとアーティファクトを作る

`/illustrate range=12`は、メッセージ12を描きます。`/illustrate range=12-18`は、メッセージ12から18をIllustratorに送ります。`/goto`と同じメッセージ番号を昇順で使い、最大200件まで指定できます。隠したメッセージは除外されます。画像は、範囲内で最後に表示されているメッセージに添付されます。Advanced memoryがオンでも、以前のメッセージを引き続き使えます。`range=`を付けない場合、コマンドは現在のシーンを対象にします。`template=`を付けない場合、入力したプロンプトは書いたとおりに使われます。

`template=`は、Illustratorの**Prompt mode**(プロンプトモード)の選択肢にある別の画風で、絵を1枚描きます。チャット自身の**Prompt mode**は変わりません。画風の名前は、選択肢に表示されるとおりに入力してください。大文字と小文字は区別しません。空白、`-`、`_`は同じものとみなされ、空白を含む名前は引用符で囲みます。`template=default`は**Illustration**(イラスト)です。

```text
/illustrate template=comic-page
/illustrate range=17 template="Comic Page" Aster holds the gate open and looks back
```

`template=`を付けた場合、入力したテキストで、何を描くかをプロンプトを書くモデルに伝えます。テキストは2,000文字までです。画風は引き続きモードで決まります。**Attach card appearance**(カードの外見情報を添付)と**Send avatar references**(アバターを参照画像として送信)は、Galleryの**Illustrate**(イラストを生成)ボタンの場合と同じように動作します。`range=`と`template=`は、テキストより前に置いてください。順序はどちらが先でもかまいません。どの画風にも一致しない名前を指定すると、使える画風が一覧表示されます。同じ名前の画風が2つある場合は、メッセージに括弧付きで表示されるIDを入力してください。

`characters=`には、画像に写る人物の名前をカンマで区切って指定します。チャットで使われる名前か、名だけを書きます。自分のペルソナには`me`を使います。同名のキャラクターがいると`me`は受け付けられません。そのキャラクターを指定するか、指定から外してください。プロンプトを書くモデルに渡るのは、その人物たちの外見、参照画像、NovelAIの場合はキャラクターの記述だけです。`characters=`を省くと、誰を描くかは場面に応じて決まります。`characters=`と一緒にテキストを指定すると、そのまま使われる代わりに、2,000文字までがプロンプトを書くモデルへの指示として渡ります。名前は12人分まで指定できます。

```text
/illustrate characters="Raven, Beast Boy"
/illustrate range=12-18 characters="Raven, me" The two of them on the rooftop
```

`/html a terminal readout`はエージェントが不要で、**HTML artifacts**(HTMLアーティファクト)がオンでもオフでも動作します。**Chat settings → Agents → Commands**(チャット設定 → エージェント → コマンド)で**HTML artifacts**がオンの場合は、ナレーターも`[html: prompt="..."]`で同じものを依頼できます。[オンデマンドのアーティファクト](../roleplay/commands.md#artifacts-on-demand)を参照してください。

### 自分の返信を書く

`/impersonate ask about the weather`は、自分のペルソナの口調で返信を書きます。[Impersonateで自分の返信を書く](guided-and-impersonate.md#write-your-reply-with-impersonate)を参照してください。

## Conversationモードのコマンド

これらは、Conversationのチャットでのみ使えます。

| コマンド | 動作 |
| --- | --- |
| `/games` | インストール済みのゲームの選択画面を開きます。`/game`と`/play`も同じ動作です。 |
| `/selfie` | Illustratorエージェントを使い、キャラクターの自撮り写真を送ります。自分のペルソナの写真なら`me`を指定します。写真に何を描くかも指定できます。[手動で自撮り写真を頼む](../conversation/selfies.md#ask-for-a-selfie-by-hand)を参照してください。グループの自撮り写真には`with="Name, Name"`を加えます。書式は`/selfie [name or me] [with="Name, Name"] [what it should show]`です。 |
| `/video` | チャットの**Video messages**(動画メッセージ)の設定を使い、キャラクターに短い動画メッセージを送ってもらいます。[動画メッセージ](../conversation/selfies.md#video-messages)を参照してください。書式は`/video [name (optional)]`です。 |
| `/lastcard` | チャットにいるキャラクターとLast Cardを始めます。 |
| `/chess` | キャラクターと1対1のチェスを始めます。 |
| `/poker` | キャラクターとテキサスホールデムを始めます。 |
| `/8ball` | キャラクターと1対1のエイトボール(ビリヤード)を始めます。`/pool`でも同じ動作です。 |
| `/status` | キャラクターの在席ステータスを設定または解除します。書式は`/status [online, idle, dnd, offline or clear] [name]`です。 |

ゲームのコマンドは、そのゲームの設定画面を開きます。各コマンドは、そのゲームのエージェントがインストールされている場合にだけ表示されます。1つのチャットで同時に遊べるゲームは1つだけです。[テーブルゲーム](../conversation/table-games.md)を参照してください。

`/status`は、キャラクターの在席状態を上書きします。ステータスは`online`、`idle`、`dnd`(取り込み中)、`offline`のいずれかです。`clear`で上書きを解除します。キャラクターが2人以上いるチャットでは、末尾に名前を付けます。

```text
/status idle
/status online Alice
```

## 関連ガイド

- [ガイド付き生成とImpersonate](guided-and-impersonate.md): `/guided`、`/impersonate`、クイック返信。
- [メッセージの送信とストリーミング](sending-and-streaming.md#the-plus-menu): よく使うコマンドを実行できるプラスメニュー。
- [メッセージの操作: 編集、削除、スワイプ、再生成](messages.md): `/continue`、`/hide`、`/goto`の使いどころ。
- [プロンプトマクロ](../prompts/macros.md): メッセージで使える二重波括弧のマクロ。
