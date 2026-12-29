# Roleplayモード: はじめに

Roleplayは物語のためのチャットモードです。メッセージの背後にステージ(背景とキャラクターのスプライト)を、さらに物語の詳細を示すヘッドアップディスプレイ(HUD)を加えます。エージェントとは返信と並行して動く補助役で、たとえば天候を追跡するものや、スプライトを選ぶものがあります。

物語のシーンを楽しむならRoleplayを選びます。ふつうのメッセージのやり取りには[Conversation](../conversation/getting-started.md)を、パーティー、戦闘、ダイスを備えた構造化されたゲームには[Game mode](../game/getting-started.md)を選びます。Roleplayは画像生成なしでも、テキストだけのチャットとして動きます。その場合、スプライトの枠は空のまま、背景は単色になりますが、HUDは引き続き物語を追跡します。

## ロールプレイの始め方

始める前に: **接続**パネルでアカウントを追加してください。[AIプロバイダーへの接続](../connections/connecting-to-a-provider.md)を参照してください。

1. 上部バーの**チャット**をクリックしてから、**RP**タブをクリックします。
2. チャット一覧の上部付近にある**Add**(追加、**+**ボタン)をクリックします。ツールチップには**新しいRoleplay**と表示されます。

チャットが開き、**Chat settings**(チャット設定)と、5つのステップからなる設定ウィザードが表示されます。必須なのはアカウントだけです。すべて後から変更できます。

1. **Name & connection**(名前と接続)。ロールプレイに名前を付け(任意)、返信を担当する接続を選びます。
2. **Pick a preset**(プリセットの選択)。プリセットはプロンプトの構成と生成の値を決めます。ほとんどのチャットではデフォルトで十分です。
3. **Persona & characters**(ペルソナとキャラクター)。自分のペルソナと、シーンに登場するキャラクターを選びます。このステップにある**Create your persona**(自分のペルソナを作る)というボタンを使うと、いくつかの質問からペルソナを作れます。[Player setup](../characters/interactive-onboarding.md)を参照してください。
4. **Attach lorebooks**(ロアブックの添付)。ロアブックとは、キーワードが出てきたときにAIが読み込む世界の設定をまとめたものです。任意です。
5. **Enable agents**(エージェントを有効にする)。このチャットで動かすエージェントを選びます。後から**Chat settings → Agents**(チャット設定 → エージェント)で変更できます。
   新規インストールにはエージェントが含まれていません。**Background**、**Expression Engine**、**World State**、**Combat**など、使いたいものを先に**Agents → Agent organizer**(エージェント → エージェント整理)からインストールしてください。[エージェント: チャットを手伝うAI](../agents/agents-overview.md)を参照してください。

終えると、メッセージ入力欄のあるチャットが表示されます。最初のメッセージを入力して送信してください。

## ステージ: 背景、スプライト、HUD

- **背景**: メッセージの背後に表示されるシーン全体の画像です。切り替わるときはフェードします。**Background**エージェントにターンごとに選ばせることも、チャットごとに1枚に固定することもできます。[Roleplayの背景](backgrounds.md)を参照してください。
- **スプライト**: ステージ上に立つキャラクターの立ち絵です。スプライトが有効なキャラクターは、全員表示できます。キャラクターのカードにスプライトをアップロードする必要があります。ない場合、その枠は空のままです。[キャラクターのスプライト(表情と全身)](../characters/sprites.md)を参照してください。
- **HUD**: トラッカー(日付、時刻、天候、場所、その場にいるキャラクター、インベントリー、クエスト、能力値)です。**Chat settings → Agents**(チャット設定 → エージェント)でオンにします。[Roleplay HUDとトラッカー](hud-and-trackers.md)を参照してください。

### スプライトの表示設定

**Chat settings**(チャット内のスライダーボタン)を開いて**Agents**に進み、**Expression Engine**カードを探します。これはスプライトの表情を選ぶエージェントです。スプライトを有効にしたキャラクターが1人以上いると、次の設定が表示されます。

| 設定 | 働き |
| --- | --- |
| **Sprite source**(スプライトの種類) | **Expressions**、**Full-body**、またはその両方を選びます。少なくとも1つはオンのままにする必要があります。 |
| **Expression size**、**Full-body size** | それぞれの種類のスプライトの大きさを決めます。 |
| **Expression opacity**、**Full-body opacity** | それぞれの種類の透け具合を決めます。 |
| **Default side**(デフォルトの表示位置) | **Left**か**Right**です。新しいスプライトが最初に表示される側を決めます。 |
| **Expression avatars**(表情アバター) | オンにすると、メッセージのアバターに、そのキャラクターの現在の表情スプライトが使われます。 |

スプライトの大きさ、透け具合、左右の側、位置は、このブラウザーにだけ保存されます。ほかのデバイスには同期しません。

スプライトを手で動かすには、次の手順に従います。

1. **Expression Engine**カードの**Arrange**(配置)をクリックします。ボタンは**Done**に変わります。
2. スプライトを好きな位置へドラッグします。離すと、それぞれ保存されます。
3. 終わったら**Done**か、スプライトの上の小さなチェックをクリックします。**Reset**を押すと、手で配置した位置がすべて消えます。

入力して表情を指定するには、シーン全体なら`/emote happy`、1人のキャラクターなら`/emote "Aria" angry`を送信します。`/emote`だけを送信すると、各キャラクターの表情の一覧が表示されます。

うまくいかなかった場合: スプライトを表示するには、キャラクターにスプライトライブラリーをアップロードしておく必要があります。ない場合、表情のエージェントは動いても、表示するものがありません。

## チャットのツール

チャットのツール(検索、分岐、要約、有効なコンテキスト、Agent activity、Author's notes、Gallery)は、**Chat settings**のセクションです。チャット内のスライダーボタンで開きます。それぞれの働きは[Chat settingsの概要](../chats/chat-settings.md)を参照してください。[セクションを独立したウィンドウに切り離す](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window)もあわせて参照してください。

### Author's notes

**Author's notes**(作者ノート)は、AIが返信のたびに読むメモです。口調のルールや隠された事実など、常に効かせておきたい指示に使います。

1. **Chat settings**を開き、**Agents**の下にある**Author's notes**を展開します。
2. メモを入力します。例:「暗くサスペンスのある雰囲気を保つこと。」
3. よくわからない場合、**Injection depth**(挿入の深さ)はそのままにしてください。メモをチャットのどの位置に置くかを決める設定です。0は最新のメッセージの後、4は末尾から4つ前のメッセージの位置です。

長いメモを書くときは、コンピューターでは入力欄の下の角をドラッグします。Author's notesはGame modeとConversationモードでも同じように使えます。

## Agent activity

**Agent activity**(エージェントの動作)は、チャットのエージェントが行った処理を表示します。チャットでエージェントかAdvanced memoryを使うと表示されます。**Chat settings**の**Agents**のすぐ下にある独立したセクションのほか、Tracker panelの下部と、コンピューターではTrackersウィンドウの下部にもあります。

- **Activity**タブ: エージェントが保存した出力で、思考バブルと呼ばれます。1つずつ消すことも、**Clear all**でまとめて消すこともできます。カスタムエージェントの出力もここに表示されます。
- エージェントの作業中は、アイコンがスピナーに変わります。エージェントが失敗すると、開くまでアイコンに点が表示されます。
- 失敗したエージェントは、再試行ボタン付きで一覧表示されます。実行中のエージェントの停止、トラッカーの再実行、**Clear trackers**(トラッカーの消去)もできます。
- **Injections**タブ: **Debug mode**(デバッグモード)がオンのときだけ表示されます(**Settings → Advanced**(設定 → 詳細設定))。**Knowledge Retrieval**、**Knowledge Router**、カスタムエージェントなどのエージェントが、直前の返信のプロンプトに加えたテキストが並びます。断片は表示と編集ができます。この2つのKnowledgeエージェント以外の断片は、再実行もできます。編集で変わるのは、その同じ返信を再生成するときに使われる内容だけなので、再生成の結果は再現できるままです。画面上の返信は変わりません。

エージェント全般は[エージェント: チャットを支えるAIヘルパー](../agents/agents-overview.md)を参照してください。物語を導くエージェントについては[Narrative DirectorとSecret plot](narrative-director.md)を参照してください。

## 戦闘とシーン

- Roleplayには軽量な戦闘の仕組みがあります。Combatエージェントをインストールして追加してから、チャット入力欄の上にある**Encounter**(エンカウント)をクリックします。[戦闘エンカウント(Roleplay)](combat-encounters.md)を参照してください。
- シーンとは、回想や別の場所を描くための脇道の分岐です。[シーン: Roleplayを枝分かれさせる](scenes.md)を参照してください。
- 話の流れを導くには、[Narrative DirectorとSecret plot](narrative-director.md)を参照してください。
- 卓上ルールで、ダイス判定とキャラクターシートを使って遊ぶには、[Roleplay: ルールセットで遊ぶ](rulesets.md)を参照してください。

## モデルの選び方

キャラクターの文章を書くのはチャット用の接続です。性能の高いモデルほど、長いシーンでもキャラクターの口調が安定します。エージェント用の接続は、状態を読み取る、表情を選ぶといった小さな定型処理を担当しますが、小さなモデルではこれを誤ることがあります。チャットには高性能なモデル、エージェントには高速で安価なモデルを使う人が多くいます。HUDの値やスプライトが頻繁に間違う場合は、エージェントをより高性能なモデルに移してください。サンプラーの設定は[生成パラメーター](../prompts/generation-parameters.md)を参照してください。

## コマンド

<a id="turn-on-a-command"></a>
<a id="illustrations"></a>
<a id="sound-cues"></a>
<a id="artifacts-on-demand"></a>
<a id="whispers-and-secrets"></a>
<a id="notes-in-a-merged-group"></a>
<a id="your-private-notes"></a>
<a id="video-clips"></a>
<a id="character-interruptions"></a>

コマンドは、キャラクターが自分から行える任意の操作です。返信の中に`[illustrate: ...]`のような短い角括弧付きのテキストで書かれます。キャラクターは、[イラスト](commands.md#illustrations)や[動画クリップ](commands.md#video-clips)の表示、[効果音](commands.md#sound-cues)の再生、[物語内のアーティファクト](commands.md#artifacts-on-demand)の作成、[秘密のささやき](commands.md#whispers-and-secrets)、[非公開メモ](commands.md#your-private-notes)の保存、ダイスロール、戦闘の開始、[発言への割り込み](commands.md#character-interruptions)ができます。**Chat settings → Agents → Commands**(チャット設定 → エージェント → コマンド)で[オンにしてください](commands.md#turn-on-a-command)。各コマンドと必要なものについては、[Roleplayのコマンド](commands.md)を参照してください。

## Echo Chamber

**Echo Chamber**は、シーンに反応する架空の観客をリアルタイムで加える任意のエージェントです。配信のコメント欄のように、一定の間隔で新しい反応を投稿します。オンにするには、**Chat settings → Agents**(チャット設定 → エージェント)の**Echo Chamber**カードを使います。

- コンピューターでは、タイトルバーをドラッグして移動し、辺をドラッグしてサイズを変えます。開いたままにするにはピン留めします。**X**を押すとウィンドウが閉じ、移動できるボタンになります。
- スマートフォンでは、最初はメッセージの上に小さなウィンドウとして表示されます。タイトルバーをドラッグすると移動でき、辺や角をドラッグするとサイズを変えられます。**Pin**(ウィンドウをピン留め)を使うと、ほかの場所をタップしてもウィンドウが開いたままになり、**Lock**(ウィンドウをロック)を使うと誤って動かすのを防げます。
- 見た目は**Settings → Appearance → App style**(設定 → 外観 → アプリのスタイル)の**Chat widget style**(チャットウィジェットのスタイル)に従います。レイアウトはチャットごとに記憶されます。

## CYOAの選択肢

CYOAはChoose Your Own Adventureの略です。CYOA Choicesエージェントはデフォルトでオフで、Roleplayでのみ動作します。オンにすると、返信の後にクリックできる選択肢のボタンが追加され、クリックするとそれが次のメッセージとして送信されます。**Re-roll**(振り直し)をクリックすると新しい選択肢が作られ、**Guided**(ガイド付き)をクリックすると新しい選択肢で何をしたいかを入力できます。選択肢を組み合わせたり、先に編集したりするには、**Settings → General → Input & editing**(設定 → 一般 → 入力と編集)で**Add CYOA choices to draft**(CYOAの選択肢を下書きに追加)をオンにします。すると、選択肢をクリックしたときに、その文章がメッセージ入力欄に追加されます。

## トラブルシューティング

| 症状 | 対処 |
| --- | --- |
| HUDの値が正しくない。 | 手で編集し、ロックして次の実行で変わらないようにします。[Roleplay HUDとトラッカー](hud-and-trackers.md)を参照してください。値が頻繁に間違う場合は、より高性能なエージェント用のモデルを使ってください。 |
| スプライトが変わらない。 | キャラクターにスプライトライブラリーがあるか確認してください。`/emote`を使うこともできます。 |
| 背景がまったく変わらない。 | **Background**エージェントはライブラリーから選ぶので、背景を追加してください。[Roleplayの背景](backgrounds.md)を参照してください。 |
| 再生成しても返信の方向が変わらない。 | **Debug mode**(デバッグモード)をオンにし、**Agent activity → Injections**を開いてから、再生成する前に保存された断片を編集するか再実行してください。 |

ほかの対処法は[Marinara Engineのトラブルシューティング](../TROUBLESHOOTING.md)を参照してください。

## 関連ガイド

- [Roleplayのコマンド](commands.md)
- [Roleplayの背景](backgrounds.md)
- [Roleplay HUDとトラッカー](hud-and-trackers.md)
- [戦闘エンカウント(Roleplay)](combat-encounters.md)
- [Narrative DirectorとSecret plot](narrative-director.md)
- [Roleplay: ルールセットで遊ぶ](rulesets.md)
- [シーン: Roleplayを枝分かれさせる](scenes.md)
- [キャラクターのスプライト(表情と全身)](../characters/sprites.md)
- [ConversationをRoleplayやGameにつなぐ](../chats/connected-chats.md)
- [マクロ](../prompts/macros.md)
