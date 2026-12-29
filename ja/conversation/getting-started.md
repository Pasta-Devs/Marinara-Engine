# Conversationモード: はじめに

Conversationモードは、メッセンジャー風のチャットモードです。1人以上のキャラクター、入力バー、スクロールする履歴で構成され、友達とテキストメッセージをやり取りする感覚で使えます。ゲームマスターもシーンのアートもありません。キャラクターから先にメッセージが届いたり、週ごとのスケジュールに従って動いたり、自撮り写真を送ったり、テーブルゲームで遊んだりもできます。これらの機能は、このモードだけにあります。

## Conversationのチャットを始める

始める前に: **Connections**でアカウントを追加し([AIプロバイダーへの接続](../connections/connecting-to-a-provider.md)を参照)、キャラクターを1人以上用意してください。ペルソナ(自分を表すキャラクターカード)は、なくてもかまいません([ペルソナの作成と編集](../characters/personas.md)を参照)。

1. チャットのサイドバーで**CONVO**タブを開き、**New conversation**をクリックします。4ページのセットアップウィザードが開きます。
2. 最初のページ**Name & connection**で、チャットに名前を付け、返信を書くアカウントを選びます。
3. 2ページ目の**Prompt preset**で、Conversationのプロンプト用のプリセットを選びます。デフォルトのままでもかまいません。
4. 3ページ目の**Persona & characters**で、ペルソナと、1人以上のキャラクターを選びます。プレイヤーへの質問があるカードは、ここで**Create your persona**(自分のペルソナを作る)を表示でき、**Next**(次へ)をクリックするとその質問が開きます。[Player setup](../characters/interactive-onboarding.md)を参照してください。
5. 最後のページ**Automation**で、キャラクターが自分でどこまで動くかを選びます(下の表を参照)。
6. **Start chatting**をクリックします。

キャラクターが1人ならプライベートチャットになります。2人以上ならグループチャットになり、追加のモードは必要ありません。順番の決め方は[グループチャットとグループでの会話](../chats/group-chats.md)を参照してください。

うまくいかなかった場合: **Start chatting**には、アカウントとキャラクター1人以上が必要です。ウィザードを閉じて、すべて後から**Chat settings**で設定できます。

## Automationの選択肢

| 選択肢 | デフォルト | 働き |
| --- | --- | --- |
| **Autonomous messages** | オン | しばらく反応がないと、キャラクターから先にメッセージが届きます。 |
| **Generate schedules** | オフ | キャラクターごとに、週ごとのルーティンを作ります。**Autonomous messages**がオンのときだけ表示されます。 |
| **Commands** | オフ | キャラクターが自分で行う操作のマスタースイッチです。 |

**Generate schedules**をオンにすると、タイムゾーンを入力する欄が表示されます。**Chat settings**では、同じスイッチが**Schedules**という名前です。スケジュールとチェックインの上限については、[キャラクタースケジュールと自律メッセージ](schedules.md)を参照してください。

**Autonomous messages**と**Schedules**は後から**Chat settings → Autonomous messaging**で、**Commands**は**Chat settings → Agents**で変更できます。キャラクターのメッセージが多すぎる場合は、**Autonomous messages**をオフにするか、自分の在席状況を**Do not disturb**に設定してください。

<a id="choose-which-commands-a-character-can-use"></a>

## キャラクターが使えるCommandsの選択

Commandsは、キャラクターが自分で決めて行う操作です。利用者が入力するものではありません。セットアップの後、**Chat settings → Agents → Commands**を開いてください。マスターの**Commands**スイッチがすべての系統を制御します。オフのときは、どの系統も動きません。

系統ごとに専用のスイッチがあります。**Videos**と**Gallery pictures**を除いて、すべて最初からオンです。この2つは自分でオンにする必要があります。任意のエージェントに属する系統は、そのエージェントを**Agents → Agent organizer**からインストールしたときだけ表示されます。

| 系統 | キャラクターができること | 必要なエージェント |
| --- | --- | --- |
| **Schedule updates** | 自分の現在のステータスを変更する。 | なし |
| **Cross-post** | 別のチャットにメッセージを送る。 | なし |
| **Memories** | ほかのキャラクターの記憶を作る。 | なし |
| **Scenes** | 没入感のあるシーンを始めます。[シーン](../roleplay/scenes.md)を参照してください。 | いいえ |
| **Influence** | つながっているチャットに影響を与える。 | なし |
| **Notes** | つながっているチャットのために、長く残るメモを保存する。 | なし |
| **Reactions** | 絵文字バッジでメッセージにリアクションする。 | なし |
| **Gallery pictures** | 自分のギャラリーから画像を送る。 | なし |
| **Selfies** | 生成した自撮り写真を送ってくる。 | Illustrator |
| **Videos** | 短い動画メッセージを送る。 | Illustrator |
| **Music** | アクティブなMusic playerで曲を再生する。 | Music DJ |
| **Haptics** | 接続した触覚デバイスを操作する。 | Haptic Feedback |
| **Calls** | 通話をかけてくる。 | Calls |
| **Last Card** | Last Cardを始める、またはLast Cardの誘いを受ける。 | Last Card |
| **Chess** | チェスの勝負を受ける。 | Chess |
| **Poker** | テキサスホールデムの席に着く。 | Poker |
| **8-Ball Pool** | ビリヤードのラックを組む。 | 8-Ball Pool |
| **Tic-tac-toe** | 三目並べの勝負を受ける。 | Tic-Tac-Toe |
| **Rock-paper-scissors** | 勝負を受ける。 | Rock-Paper-Scissors |
| その他のゲーム(ゲーム名で呼び出し) | ゲームを始めるか、申し出を受けます。 | BlackjackやFive Lettersなど、該当するゲーム |

**Influence**と**Notes**については、[ConversationをRoleplayやGameにつなぐ](../chats/connected-chats.md)を参照してください。右端の列は、**Agent organizer**からインストールするエージェントの名前です。

**Gallery pictures**では、各キャラクターに、そのキャラクター自身のギャラリーから新しい順に最大20枚の画像を、説明で示します。キャラクターは、合うときにその中から1枚を選びます。説明のない画像と、絵文字やスタンプとして登録した画像は示されません。説明を付けるには、[画像の説明](../characters/galleries.md#describe-pictures)を参照してください。

<a id="your-presence-status"></a>

## 在席ステータス

在席ステータスは、サイドバーのフッターにある色付きのピルです。どのチャットでも同じです。クリックして選びます。

| ステータス | 意味 |
| --- | --- |
| **Active** | オンラインです。 |
| **Idle** | 離席中です。 |
| **Do not disturb** | 自律メッセージを止めます。 |
| **Invisible** | モデルからステータスを隠します。 |

**Active**のまま10分間何も操作しないと、Marinaraは**Idle**にし、戻ってくると再び**Active**にします。ステータスを自分で選んだ場合、この自動切り替えは、もう一度**Active**を選ぶまで止まります。**Idle**ではチェックインは止まりません。

ピルの隣にはステータスの入力欄があり、空のときは「What's up?」と表示されます。キャラクターに伝わるように、現在の活動を入力します(120文字まで)。最近の入力は**Recent status**の下に表示されるので、再利用できます。

<a id="react-and-get-notified"></a>

## リアクションと通知

メッセージの**Add reaction**で、絵文字でリアクションします。その後の返信では、キャラクターがそのリアクションを見られます。**Reactions**コマンドがオンのときは、キャラクターがユーザーのメッセージや、お互いのメッセージにリアクションできます。

見ていないチャットにキャラクターがメッセージを書くと、画面の端にアバターのバブルが表示されます。クリックするとそのチャットが開きます。Xをクリックすると閉じます。スマートフォンでは、複数のバブルが、タップできる1つのグループにまとまります。

## 知っておくと役立つこと

Conversationのチャットでは、キャラクターカードの**First message**、**Dialogue highlight color**、**Message box color**は使いません。**Name display color**は、上の名前の色として引き続き使われます。[色が表示される場所](../characters/colors-and-stats.md#where-your-colors-show)を参照してください。

## トラブルシューティング

| 症状 | 対処 |
| --- | --- |
| キャラクターのメッセージが多すぎる | **Autonomous messages**をオフにするか、**Do not disturb**に設定するか、[スケジュール](schedules.md)でより多くの時間帯を離席に設定してください。 |
| グループで1人のキャラクターがすべてに答える | [グループチャットとグループでの会話](../chats/group-chats.md)で、発言者の決め方を設定してください。 |
| キャラクターが以前のチャットを忘れる | コンテキストウィンドウ(一度に読めるテキストの量)が大きいモデルを使うか、ロアブックのエントリーに重要な事実を追加してください。 |
| 自撮り写真がキャラクターに似ていない | [自撮り写真](selfies.md)を参照してください。 |

詳しくは、[Marinara Engineのトラブルシューティング](../TROUBLESHOOTING.md)を参照してください。

<a id="related-features"></a>

## 関連ガイド

- [自撮り写真](selfies.md): キャラクターが、自分の生成した写真を送ってきます。
- [Conversationの音声通話とビデオ通話](calls.md)
- [Conversationモードのテーブルゲーム](table-games.md): `/lastcard`、`/chess`、`/poker`、`/8ball`、`/tictactoe`、`/rps`でゲームを始めます。
- [キャラクタースケジュールと自律メッセージ](schedules.md)
- [Conversationモードのプロフィール(表示名、About me、振る舞い)](profiles.md)
- [カスタム絵文字、カスタムスタンプ、GIF](emoji-stickers-gifs.md)
- [シーン: Roleplayの分岐](../roleplay/scenes.md): チャットから短いRoleplayのシーンを始める。
- [ConversationをRoleplayやGameにつなぐ](../chats/connected-chats.md)
