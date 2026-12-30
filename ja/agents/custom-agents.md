# カスタムエージェントの作成

カスタムエージェントとは、自分で書くヘルパーです。指示の内容、動くタイミング、変更してよいものを自分で決めます。やりたいことをこなす[ダウンロードできるエージェント](built-in-agents.md)がないときに作ってください。インストール済みのエージェントに近いものがあれば、**Agents**(エージェント)パネルでそのカードにマウスを合わせ、**Copy agent**(エージェントをコピー)をクリックすると、編集できるコピーが作られます。

始める前に: [エージェント: チャットを支えるAIヘルパー](agents-overview.md)を読んでください。エージェントは作っただけでは動きません。作ったあとでチャットに追加します。カスタムエージェントは、どのチャットモードでも動きます。

## カスタムエージェントの作り方

1. **Agents**パネルを開きます。
2. 上部にある**Add**(追加)ボタン(プラスアイコン)をクリックします。全画面のエージェントエディターが開きます。
3. タイトル欄に名前を入力します。たとえば`Weather Reporter`のようにします。
4. **Description**(説明)と**Author**(作者)を記入します。
5. **Pipeline phase**(実行フェーズ)を選びます([Pipeline phase](#pipeline-phase)を参照)。
6. **Custom agent abilities**(カスタムエージェントの権限)で、エージェントに必要な権限をオンにします。
7. エージェントが出力する内容に合う**Result type**(結果の種類)を選びます。迷ったら**Context injection**を選んでください。権限も、厳密な出力形式も必要ありません。
8. **Prompt template**(プロンプトテンプレート)に、エージェントへの指示を書きます。
9. 上部バーの**Save**(保存)をクリックします。緑色の**Saved**バッジが表示されます。

作成したエージェントは、**Agents**パネルの**Custom agents**(カスタムエージェント)セクションに表示されます。使うときは、チャットを開いて**Chat settings**(チャット設定)に移動し、**Enable agents**(エージェントを有効にする)をオンにしてから、**Custom agents**でエージェントを追加します。

## Pipeline phase

**Pipeline phase**は、エージェントが動くタイミングを決めます。

- **Pre-generation**: 返信の前に動きます。コンテキストを追加したり、プロンプトを変更したりできます。
- **Parallel**: 返信と同時に動きます。完成した返信は見えません。
- **Post-processing**: 返信のあとに動きます。返信を読めるほか、一部の結果の種類では返信を編集できます。

結果の種類によっては、フェーズが固定されます。**Text rewrite**を選ぶと、フェーズは**Post-processing**に切り替わります。**Prompt patch**と**Character activity**を選ぶと、フェーズは**Pre-generation**に切り替わります。

Post-processingのエージェントには、**Turn data access**(ターンデータへのアクセス)セクションも表示されます。ここには**Pre-generation injections**と**Parallel agent results**という2つのトグルがあります。オンにすると、同じターンで他のエージェントが生成した内容をエージェントが読めるようになります。

## Custom agent abilities

権限は、明示的にオンにしたときだけ使える機能です。どの権限も、トグルをオンにするまではブロックされたままです。

- **Create lorebooks**(ロアブックを作成): ロアの出力に対象が指定されていないとき、エージェントが作るロアブックを新しく作成します。
- **Edit lorebooks**(ロアブックを編集): ロアブックのエントリーを書き込むか、ロアブックの更新結果を返します。
- **Edit chat messages**(チャットメッセージを編集): 生成されたメッセージのテキストを置き換えるか、続きの選択肢を追加します。
- **Edit trackers**(トラッカーを編集): ゲーム、キャラクター、ペルソナ、カスタムの各トラッカーの状態を更新します。
- **Change frontend styling**(フロントエンドのスタイルを変更): 生成中に一時的な視覚スタイルを適用します。
- **Change chat backgrounds**(チャットの背景を変更): チャットの背景を変更して保存します。
- **Change character sprites**(キャラクターのスプライトを変更): チャットに表示されるキャラクターとペルソナの表情を変更します。
- **Control media playback**(メディアの再生を制御): Spotify、YouTube、手元の音楽を操作します。
- **Control haptic devices**(ハプティクスデバイスを制御): 接続されたハプティックデバイスに、範囲を限定したコマンドを送ります。
- **Edit about me details**(About meの詳細を編集): チャットごとのAbout meのテキストを変更します。公開されるカードの変更には、引き続き承認が必要です。
- **Trigger image generation**(画像生成を実行): 画像生成に画像プロンプトを送ります。
- **Access vectors and embeddings**(ベクトルと埋め込みへのアクセス): ベクトルのコンテキストを使います。ベクトルを使うと、Marinaraは意味からテキストを検索できます。
- **Edit the main prompt**(メインプロンプトを編集): メインのモデルに送るプロンプトを編集します。
- **Create character cards**(キャラクターカードを作成): 新しいキャラクターカードを提案します。保存されるのは、内容を確認して受け入れたあとだけです。
- **Choose active chat characters**(チャットで有効なキャラクターを選ぶ): 現在のConversationまたはRoleplayの返信で、チャットに追加されたキャラクターのうちどれを有効にするかを選びます。

**Edit lorebooks**をオンにすると、**Lorebook writer**(ロアブックへの書き込み)セクションが表示されます。**Allow lorebook entry writes**をオンにして、**Target lorebook**でロアブックを1つ選びます。エージェントが書き込めるのは、そのロアブックだけです。

## Result type

**Result type**は、エージェントの回答をMarinaraがどう読み取るかを決めます。ほとんどの種類はJSONを前提にしています。JSONは、波括弧と引用符で書くテキスト形式です。種類は、必要な権限をオンにするまでグレーアウトしたままです。

権限が不要な種類:

- **Context injection**: 生成前にテキストを追加するか、生成後にメモを記録します。いちばん始めやすい種類です。

**Edit chat messages**が必要な種類:

- **Text rewrite**: 返信のあとに、メッセージのテキストを置き換えます。
- **Interactive choices**: メッセージに続きの選択肢を追加します。

**Edit trackers**が必要な種類(正確な形式は[トラッカーエージェントが返せる内容](#what-a-tracker-agent-may-return)を参照):

- **Character Tracker**: その場にいるキャラクターを更新します。
- **Persona Stats**: ペルソナのステータスバーと状態の行を更新します。
- **Custom Tracker**: 自作のカスタムトラッカーの項目を、変更分だけ、または新しいリスト全体で更新します。
- **Inventory Tracker**: 通貨、装備中の装具、持ち歩いている品物を更新します。
- **Game state**: 世界の状態にあたるゲームデータを更新します。

それぞれ専用の権限が必要なその他の種類:

- **Lorebook update**(Edit lorebooksまたはCreate lorebooks): ロアブックのエントリーを作成または更新します。
- **Image prompt**(Trigger image generation): 画像生成にシーンを描かせます。
- **Prompt patch**(Edit the main prompt): プロンプトのセクションを追加、先頭に挿入、または置き換えます。
- **Frontend style**(Change frontend styling): 一時的なスタイル効果を適用します。
- **Background change**(Change chat backgrounds): 使える背景を選んで保存します。
- **Sprite change**(Change character sprites): チャットに表示される表情を変更します。
- **Spotify control**、**YouTube control**、**Local music control**(Control media playback): 再生を操作します。
- **Haptic command**(Control haptic devices): ハプティックデバイスに、範囲を限定したコマンドを送ります。
- **About me update**(Edit about me details): チャットごとのAbout meのテキストを更新し、公開用の編集を提案します。
- **Character card creation**(Create character cards): 編集できるキャラクターカードを1枚提案し、承認を求めます。
- **Character activity**(Choose active chat characters): 現在の返信で使うキャラクターカードを選びます。返信の前に動き、チャットに追加されたキャラクターを少なくとも1人選ぶ必要があります。

<a id="what-a-tracker-agent-may-return"></a>

### トラッカーエージェントが返せる内容

トラッカーを編集するエージェントは、変わった部分だけを返すことも、新しいリスト全体を返すこともできます。変更分だけのほうが短く、項目を書き忘れても削除されません。以下の例は**Custom Tracker**のものです。最初に3つの項目があり、`Coins`は12、`Torches`は3、`Reputation`は中立です。

変更分を返すには、変更した項目と新しい項目を`updates`に、削除する名前を`removed`に入れます。どちらか一方だけでも使えます。次の回答は、`Coins`を変更し、`Rations`を追加し、`Torches`を削除し、`Reputation`はそのまま残します。

```json
{
  "fields": {
    "updates": [
      { "name": "Coins", "value": "10" },
      { "name": "Rations", "value": "4" }
    ],
    "removed": ["Torches"]
  }
}
```

短い形では`fields`を省きます。結果は同じです。

```json
{
  "updates": [
    { "name": "Coins", "value": "10" },
    { "name": "Rations", "value": "4" }
  ],
  "removed": ["Torches"]
}
```

すべての項目を置き換えるには、リストを返します。次の回答のあとに残るのは、`Coins`と`Rations`だけです。空のリストは、すべての項目を削除します。

```json
{
  "fields": [
    { "name": "Coins", "value": "10" },
    { "name": "Rations", "value": "4" }
  ]
}
```

何も変わっていないときは、`{}`を返せます。

- **名前**: Marinaraは項目を名前で探します。大文字・小文字の違いや余分な空白は影響しません。名前のない項目は無視されます。リスト全体を返すと、ロックのある項目を除き、名前はエージェントが書いたとおりに保存されます。そのため、正確な名前を使うよう指示してください。
- **値**: テキストは引用符で囲みます。数値は引用符があってもなくてもかまいません。Marinaraは`10`をテキストの`"10"`として保存します。
- **ロック**: [ロック](../roleplay/hud-and-trackers.md#lock-mode)した値はそのまま残ります。`removed`でも、その項目を含まないリストでも削除されません。これは、トラッカーの結果の種類すべてに共通です。
- **フェーズ**: **Parallel**か**Post-processing**を選びます。**Pre-generation**のエージェントが返したトラッカーの結果は保存されません。この2つを組み合わせると、エディターに注意書きが表示されます。
- **表示される場所**: Roleplayでは、エージェントが保存した内容が[HUD](../roleplay/hud-and-trackers.md#the-hud-widgets)に表示され、メインプロンプトにも入ります。対応するダウンロード型のトラッカーは必要ありません。値はHUDで編集もロックもできます。**Persona Stats**では、ダウンロード型の**Persona Stats**がオフの間、何を表示するかはエージェント自身の**Persona fields**のスイッチで決まります。

ほかの種類も同じように動きますが、次の違いがあります。

- **Character Tracker**: キーは`presentCharacters`です。Marinaraはキャラクターを`characterId`で探し、エージェントがIDを書いていない場合は`name`で探します。`updates`で省いた情報は残ります。リスト全体を返すと、リストにないキャラクターは外れます。リストにあるキャラクターについては、書かれた情報と、カスタムフィールドと能力値だけが残ります。空のリストでは何も変わりません。
- **Persona Stats**: キーは、ステータスバー用の`stats`と、状態の行用の`status`です。エージェントが変えられるのは、ペルソナにあるバーの値だけです。リストは`updates`と同じ働きをするので、省いたバーは残ります。新しいバーと`removed`は無視されます。バーの最大値を超えた値は最大値まで下げられ、最小値(ペルソナのカードで別の値を決めていなければ0)を下回る値は最小値まで上げられます。`pools`、`outfit`、`customFields`は、**Persona fields**(ペルソナフィールド)でそれぞれのスイッチがオンのときに使えます。
- **Inventory Tracker**: キーは`currencies`、`equipped`、`inventory`です。どれも変更分かリスト全体を受け取り、省いたキーの品物は残ります。`equipped`に加えた品物は、`inventory`から外れます。短い形が使えるのは、すでにトラッカーにある品物だけです。名前のない品物や`qty`が1未満の品物が1つでもあると、Marinaraは回答全体を受け付けません。
- **Game state**: キーは`date`、`time`、`location`、`weather`、`temperature`、`worldCustomFields`です。省いたキーや`null`のキーは、そのまま残ります。`worldCustomFields`では、リストにない項目も残ります。項目を削除できるのは`removed`だけです。短い形は、ここでは何も起こしません。

### トラッカーエージェントに現在の値を読ませる方法

新しいカスタムエージェントには、トラッカーが見えません。**Context sources**(コンテキストのソース)で、**Tracker data**(トラッカーのデータ)を**All**(すべて)にするか、**Pick**(選択)にして**Custom fields**(カスタムフィールド)などのセクションを選びます。するとエージェントは、返信前の値を`<current_game_state>`内のJSONとして受け取ります。**Custom fields**を選んだ場合は、次のようになります。

```json
{
  "playerStats": {
    "customTrackerFields": [
      { "name": "Coins", "value": "12" },
      { "name": "Torches", "value": "3" }
    ]
  },
  "fieldLocks": { "player.custom.name:Torches.value": true }
}
```

`fieldLocks`には、ロックした値が並びます。これらの名前は**Prompt template**で使えます。たとえば「`customTrackerFields`のうち、変わった項目を更新してください。名前は正確に使ってください。」のように書きます。

### チャット内での画像エージェントのコントロール

**Trigger image generation**の権限を持つエージェントには、**Chat settings → Agents → Custom agents**(チャット設定 → エージェント → カスタムエージェント)に2つのコントロールが追加されます。

- **Image model**(画像モデル): このチャットでだけ、このエージェントの画像接続を上書きします。エージェント自身の設定を使うには、**Agent default**のままにします。チャットの**Image style**(画像スタイル)も、カスタムエージェントの画像に適用されます。
- **Camera button**(カメラボタン): 起動キーワードを待たずに、今すぐ画像を作ります。エージェントのテンプレートがプロンプトを書かなかった場合は、画像の代わりにエラートーストが表示されます。

## Activation keywords

デフォルトでは、エージェントは通常の周期(どのくらいの頻度で動くか)で動きます。**Activation keywords**(起動キーワード)を設定すると、場面に関係がないときはエージェントを動かさないため、トークンを節約できます。

1. **Activation keywords**に、`tavern`や`secret door`のようなキーワードやフレーズを、1行に1つずつ入力します。
2. **Scan depth**(検索する深さ)に、検索する直近のメッセージ数を設定します。デフォルトは5、最大は200です。

これで、それらのメッセージにキーワードが現れたときだけ、エージェントが動きます。欄を空にすると、このフィルターは無効になります。周期と、設定した起動質問は引き続き適用されます。

ダウンロードできるエージェントにも同じセクションがあります。[Activation keywordsと起動質問](built-in-agents.md#activation-keywords-and-questions)を参照してください。

## ツールの追加

エージェントはツールを呼び出せます。ツールとは、AIが実行して何かを取得したり変更したりし、その結果を読み取る関数のことです。function calling(関数呼び出し)とも呼ばれます。

1. エージェントエディターで**Tools / Function calling**を開き、使いたいツールをそれぞれオンにします。一覧には、組み込みのツールと自作のツールが並びます。ツールの作り方は[カスタムツール](../extending/custom-tools.md)を参照してください。
2. **Chat settings**で**Function calling**を開き、**Enable tool use**(ツールの使用を有効にする)をオンにします。これがオフのままだと、エージェントのツールは使えません。

インポートしたエージェントには、ツールの利用権限が付きません。インポートしたエージェントを確認してから、使わせるツールを自分で選んでください。

エージェントは1回の実行で、最大16ラウンドまでツールを呼び出せます(サーバーの`MAX_TOOL_ROUNDS`のほうが小さい場合は、それより少なくなります)。その後は、手元の情報で回答します。一度に1つのツールしか呼ばないモデルは呼び出しごとに1ラウンドを使うため、多くのエントリーを保存するエージェントは、1回の応答で複数の呼び出しを行うようにしてください。ロアブックのバックフィルの実行では、最大64ラウンドまで使えます。

## Named prompt options

1つのエージェントに、複数のプロンプトの候補を持たせられます。チャットごとに、エージェントを編集しなくても候補を1つ選べます。

1. **Prompt template**の下にある**Named prompt options**(名前付きプロンプト)を探します。
2. **Add option**(候補の追加)をクリックします。
3. 名前と短い説明を付け、その候補で使うプロンプト本文を最後まで書きます。

このエージェントをチャットに追加すると、**Prompt mode**(プロンプトモード)ドロップダウンに候補が並びます。候補がなければ、デフォルトのプロンプトだけが表示されます。

<a id="other-settings"></a>

## その他の設定

- **Model override**(モデルの上書き): このエージェントだけ別のモデルを使います。たとえば、より安価なモデルです。空のままにすると、**Agents**の役割に設定したモデルを使い、それがなければチャットのモデルを使います。エージェントは、その接続に保存された生成パラメーターを送信します。[エージェントのパラメーター](../prompts/generation-parameters.md#parameters-for-agents)を参照してください。
- **Agent budget**(エージェントの予算): **Context size**(コンテキストサイズ)は、エージェントが読む直近のメッセージ数です(デフォルトは5)。エージェントは各メッセージを全文読みます。すべてがモデルのコンテキストに収まらない場合は、古いものから順に省かれます。**Max output tokens**(最大出力トークン)は、エージェントの回答用に確保するトークン数です(デフォルトは4096、範囲は128から32768まで)。
- **Add as prompt section**(プロンプトセクションとして追加): エージェントの最新の出力を、プロンプトプリセットに配置できるセクションとして使えるようにします。
- **Context sources**(コンテキストのソース): 指示以外にエージェントが読み取る情報です。**Characters**(キャラクター)と**Persona**(ペルソナ)には、それぞれ**Off**(オフ)、**Full card**(カード全体)、**Public face**(周囲に知られている情報)の3つの選択肢があります。**Public face**では、名前とカードの**Public face**欄だけを送ります。その欄が空の場合は名前だけを送ります。書き方は[性格と物語](../characters/creating-and-editing-characters.md#personality--story)を参照してください。複数のエージェントが1つのリクエストを共有する場合、各ソースでは、その中で最も広い選択肢を使います。優先順は**Full card**、**Public face**、**Off**です。
- **Previous output**(前回の出力)(**Context sources**内): エージェントが自身の前回の成功した出力を読みます。**JSON context output**(JSONコンテキスト出力)では、`{"text":"main prompt content","agent-context":"private continuation context"}`を返してください。メインプロンプトには`text`だけが入ります。**Hide output as spoilers**(出力をネタバレとして隠す)をオンにすると、保存済みの出力は折りたたまれたままになります。再生成では置き換えるターンを除外し、削除されたメッセージや選択されていないスワイプはコンテキストに使えません。

**Prompt template**では、`{{user}}`や`{{char}}`などのマクロが使えます。[マクロ](../prompts/macros.md)を参照してください。

## 作例

このエージェントは、返信をすべてイギリス英語に書き換えます。

1. 名前を`British English Editor`にします。
2. **Custom agent abilities**で**Edit chat messages**をオンにします。
3. **Result type**で**Text rewrite**を選びます。フェーズは**Post-processing**に切り替わります。
4. **Prompt template**に次の内容を貼り付けます。

   ```text
   You are a copy editor. Rewrite the latest reply into British English.
   Change spelling and vocabulary only. Do not change the meaning, tone, or events.
   Return JSON with an "editedText" field holding the full rewritten reply,
   and a "changes" array of short notes describing what you changed.
   ```

5. **Save**をクリックします。
6. Roleplayのチャットを開き、**Chat settings**で**Enable agents**をオンにして、**Custom agents**からエージェントを追加します。

返信のたびに、エージェントは次のようなJSONを返します。

```json
{"editedText":"The colour of the harbour caught her eye.","changes":[{"description":"color to colour, harbor to harbour"}]}
```

Marinaraは`editedText`を返信と差し替えます。`changes`のメモは、短い要約として表示されます。

<a id="import-and-export-agents"></a>

## エージェントのインポートとエクスポート

1つのエージェントをエクスポートするには、エディターの上部バーにある**Export agent**(エージェントのエクスポート)ボタン(アップロードアイコン)をクリックします。ファイルにはエージェントのプロンプトと設定が入り、カスタムツールの定義は含まれません。複数をエクスポートするには、**Agents**パネルの**⋯**メニューにある**Select agents**(エージェントを選択)を使い、対象を選んでエクスポートします。

外部からのインポートは、デフォルトでロックされています。

1. **Settings → Advanced → Danger zone**(設定 → 詳細設定 → 危険な操作)を開き、**Allow custom agent imports**(カスタムエージェントのインポートを許可)をオンにします。`.env`の変更は必要ありません。
2. **Agents**パネルで**Import / Export**(インポート / エクスポート)、**Import**(インポート)の順にクリックし、エージェントのファイルかフォルダーを選びます。代わりにリポジトリーからエージェントを同期するには、[独自のエージェントリポジトリーを追加する](agent-repositories.md#add-a-custom-agent-repository)を参照してください。
3. Marinaraが表示する権限の一覧を確認します。承認するのは、そのエージェントに必要なものだけにしてください。チェックしていない機能は、ブロックされたままです。

このロックが影響するのは、ファイル、フォルダー、カスタムリポジトリーから取り込むエージェントだけです。自分で作ったエージェントと、**Agent organizer**の公式エージェントは通常どおり動きます。インポートしたファイルには毎回新しいカスタムの識別子が割り当てられるため、公式エージェントを置き換えることはできません。

安全のため、Marinaraは同梱された関数を無視し、ツールの選択を消去し、一時的なCSSを無害化します。さらに、インポートしたエージェントがメッセージ、トラッカー、ロアブック、背景、スプライト、メディア、ハプティクス、About meのデータ、プロンプト、画像を変更する前に、承認済みの機能かどうかを確認します。信頼できる関数は別途インポートして内容を確認し、自分でエージェントに紐付けてください。**Danger zone**のトグルをオフにすると、インポートしたエージェントは動かなくなります。

<a id="activation-questions"></a>

## 起動質問

起動質問は、直近の場面でこのエージェントが必要かどうかを尋ねます。キーワードでは拾えない言い換えも捉えられます。起動質問には**Decision model**(判定モデル)が必要です。これは、はいかいいえで答える質問に回答する小型のモデルです。Connectionsパネルで1つ選んでください。[Decisionモデル](../connections/decision-models.md)を参照してください。**Decision model**がデフォルトの**None**(なし)のままだと、質問の欄は無効のままで、質問があるエージェントも質問がない場合と同じように動きます。

1. カスタムエージェントを開きます。
2. 最大500文字の**Question**(質問)を入力します。マクロの`{{user}}`と`{{char}}`も使えます。
3. **Run when probability is at least**(実行に必要な最小確率)に、このエージェントのしきい値を設定します。「はい」の確率がこの値以上のときにエージェントが動くため、値を高くするほど実行を省く回数が増えます。エディターには、使っているモデルに合わせた推奨値が表示されます。ローカルのチャットモデルとDecisionアカウントでは0.5、ほとんどの内蔵判定モデルでは0.3または0.5、組み込みのOpen-Jevモデルでは0.1です。モデルを切り替えたら、自分のチャットで値を確認してください。[しきい値](../connections/decision-models.md#thresholds)を参照してください。
4. 任意: **Show the decision model**(判断モデルに見せるもの)で、質問時に参照する**Pictures**(画像、最新の1～3枚)または**Clips**(クリップ)を選び、**Ask only when a picture or clip is in**(画像やクリップがあるときだけ質問する範囲)で直近のメッセージ数を指定します。これには、画像を読み取れる内蔵判定モデル(Liquid d1、Valen、Winnow、クリップにはValenの完全版)が必要で、それ以外ではグレー表示になります。範囲を設定すると、その範囲に画像やクリップがないターンではエージェントの実行を省きます。画像やクリップが増えるほど質問に時間がかかります。[画像とクリップ](../connections/decision-models.md#pictures-and-clips)を参照してください。
5. 任意: **Bypass the question after this many messages without a successful run**(指定メッセージ数の間に実行が成功しなければ質問を省略)を設定します。その数のメッセージが進むと質問が省略されるため、「いいえ」と答え続けるモデルがエージェントをずっと止めてしまうことはありません。キーワードと周期は引き続き適用されます。

質問は、`The latest message moves the scene to a new place.`のように、最新のメッセージについて述べる文として書いてください。小型のモデルは、`Did the scene change?`よりもこちらのほうが安定して答えました。[判定文の書き方](../prompts/conditional-prompts.md#writing-statements)を参照してください。

動作の仕組み:

- キーワードと周期を先に確認するため、省かれたエージェントは判定リクエストを使いません。スキャン深度が同じ質問は、フェーズごとにまとめて問い合わせます。
- **Scan depth**は、キーワードと質問の両方が使うメッセージを決めます。
- 生成前と並行のエージェントは、返信前のチャットを使います。後処理のエージェントは、完成した返信も読みます。
- 時間切れ、モデルが使えない、無効な回答のいずれかの場合、エージェントは通常どおり動きます。制限時間は、モデルの種類と、モデルが先に考える必要があるかどうかで変わります。[制限時間](../connections/decision-models.md#time-limits)を参照してください。
- 起動質問または判定文を持つエージェントをインポートすると、Decisionモデルのガイドへのリンクが付いた通知が表示されます。Decisionモデルがない場合、エージェントはキーワードと**Trigger cadence**(起動頻度)が許すたびに動き、プロンプトの判定文は「いいえ」として扱われます。

[Activation keywordsと起動質問](built-in-agents.md#activation-keywords-and-questions)に挙げた例外を除き、ダウンロードできるエージェントでも起動質問は同じように動作します。

<a id="decision-statements-in-the-agents-prompt"></a>

## エージェントのプロンプト内の判定文

起動質問は、エージェントが動くかどうかを決めます。**Prompt template**内の判定文は、動いているエージェントに何を伝えるかを決めます。構文は[条件付きプロンプト](../prompts/conditional-prompts.md#asking-the-decision-model)で説明しています。

```text
{{#if decision:"In the latest message, the characters move to a different location"}}
Update the location field.
{{else}}
Leave the location as it is.
{{/if}}
```

判定文を使うと、動きの少ないターンには小さなプロンプトを送れます。トラッカーは、場所が変わったときだけ場所を更新できます。画像エージェントは、場面が変わったときだけ新しい絵を記述できます。音楽エージェントは、雰囲気が変わったときだけ曲を変えられます。複数の指示セットから1つを選ぶには、`{{#if decision_choice:"The kind of scene in the latest message" == "combat"}}`、続いて`{{else if decision_choice:"The kind of scene in the latest message" == "dialogue"}}`のように書いていきます。[条件付きプロンプト](../prompts/conditional-prompts.md#asking-the-decision-model)を参照してください。

- 生成前と並行のエージェントは返信前のチャットを読み、回答をメインプロンプトと共有します。後処理のエージェントは完成した返信を読み、判定文はその返信を含めて改めて問い合わせられます。
- エージェントを再実行すると、同じターン、モデル、判定文についてキャッシュに残っている正常な回答を再利用します。[回答の再利用](../prompts/conditional-prompts.md#answer-reuse)を参照してください。
- エージェントのプロンプトでは、`{{char}}`はチャット内のすべてのキャラクターの名前に置き換えられるため、グループでは`{{char}} is angry`が「Kaelen, Alyssa is angry」になります。キャラクターの名前を書くか、「a character」と書いてください。
- 回答がなければ、判定文は「いいえ」として扱われます。Decisionモデルを使っていない利用者も多いため、`{{else}}`分岐でも妥当な動作になるようにしてください。

Marinara-Agentsからインストールしたエージェントも、同じ方法でプロンプトを処理します。

## 関連ガイド

- [エージェント: チャットを支えるAIヘルパー](agents-overview.md)
- [エージェントリポジトリーと外部拡張機能](agent-repositories.md)
- [Decisionモデル](../connections/decision-models.md)
- [ダウンロードできるエージェント一覧](built-in-agents.md)
- [カスタムツール](../extending/custom-tools.md)
- [マクロ](../prompts/macros.md)
