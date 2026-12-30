# ペルソナ

ペルソナとは、チャットの中で自分を表すキャラクターカードです。自分の名前、説明、そのほか任意の詳細からなります。Marinaraはこれらを毎回のプロンプトで送るため、AIは誰と話しているのかを把握できます。ペルソナはいくつでも持てて、チャットごとに1つを選べます。使い方は[チャットで使うペルソナの選択](choosing-your-persona.md)を参照してください。

## ペルソナの作成

1. 上部のナビゲーションバーで**Personas**(ペルソナ)をクリックします。見当たらない場合は、先に**More**(その他)を開きます。
2. **Add**(追加)をクリックします。**Create persona**(ペルソナを作成)ウィンドウが開きます。
3. **Name**(名前)に名前を入力します。必須の欄はこれだけです。
4. **Create**(作成)をクリックします。

ペルソナは説明が空の状態で作成され、Persona editor(ペルソナエディター)で開きます。

5. **Personality & story**(性格と物語)セクションを開き、**Description**に自分の名前、見た目、ふるまいを書きます。
6. ヘッダーの**Save**(保存)をクリックします。

その後、使いたいチャットでペルソナを選びます。[チャットで使うペルソナの選択](choosing-your-persona.md)を参照してください。

## ペルソナの役割

Marinaraは毎回のプロンプトで、ペルソナをAIに送ります。ペルソナを送らないようにするには、チャットで**None**(なし)を選びます。ペルソナがない場合、AIは「User」と呼びかけます。

`{{user}}`マクロはプレースホルダーです。Marinaraはプロンプトを送る前に、これをペルソナの名前に置き換えます。ペルソナの名前がAlexなら、`{{user}}`はAlexになります。[マクロ](../prompts/macros.md)を参照してください。

## Personasパネル

**Personas**パネルはペルソナのライブラリーです。**List view**では行をクリックすると、そのペルソナがPersona editorで開きます。**Grid view**では画像をクリックして拡大表示し、**Edit persona**(ペルソナを編集)でエディターを開きます。

| 操作 | 動作 |
| --- | --- |
| **Download**(ダウンロード) | [Card browser](bot-browser.md)を開きます。PlotLightのペルソナもここで探せます。 |
| **List view**(リスト表示) / **Grid view**(グリッド表示) | **Personas**見出しの右端にあります。**Grid view**は画像を表示します。画像をクリックするとペルソナが拡大表示されます。ボタンの横にある**Picture size**(画像のサイズ)スライダーで、画像を縮小、拡大できます。パネルのヘッダーにある**Full screen**(全画面)ボタンを押すと、グリッドがウィンドウ全体に開きます。スマートフォンにはこのボタンはありません。 |
| **Add** | ペルソナを作成します。 |
| **Import / Export**(インポート / エクスポート) | **Import / Export personas**ウィンドウを開きます。 |
| **More actions**(その他の操作、**⋯**) | **Select personas**(ペルソナを選択)で選択モードをオンにして、複数のペルソナをまとめて移動、エクスポート、削除できます。 |
| 検索ボックス | プレースホルダーは**Search personas/tags**(ペルソナ/タグを検索)です。名前、説明、コメント、タグに一致するものを探します。タグでの検索については[検索](library-organization.md#search)を参照してください。 |
| 並べ替えのドロップダウン | **Manual order**(手動の順番)、**A-Z**、**Z-A**、**Newest**、**Oldest**、**Most tokens**(トークン数が多い順)、**Fewest tokens**(トークン数が少ない順、各行にも推定サイズを表示)のいずれかです。 |
| **New folder**(新しいフォルダー) | フォルダーを作成します。フォルダーの中にはフォルダーを入れられます。[フォルダーの中のフォルダー](library-organization.md#folders-inside-folders)を参照してください。 |
| **Tags**(タグ) | 絞り込み用のタグ一覧を開きます。[タグ](library-organization.md#tags)を参照してください。 |

**Manual order**では、行をドラッグするか、行にフォーカスを合わせて<kbd>Alt</kbd>+<kbd>Up</kbd>または<kbd>Alt</kbd>+<kbd>Down</kbd>を押します。タッチスクリーンでは、行を長押しして持ち上げます。行にカーソルを合わせると、**Duplicate**(複製)と**Delete**(削除)が表示されます。1ページに収まらないほどペルソナが多いときは、**Load more**(さらに読み込む)ボタンが表示されます。ペルソナが1つもないときは、パネルに**No personas yet**と表示されます。

### Personasパネルを浮かべる(コンピューター)

パネルのヘッダーにあるピクチャーインピクチャーのボタン**Float Personas**(Personasをフローティング表示)をクリックするか、ヘッダーを強めにドラッグすると、パネルが専用のウィンドウで作業画面の横に開きます。広げるとリストの行が2列で表示され、とても広いウィンドウでは3列になります。移動、ドッキング、閉じる操作はSettingsと同じです。[作業画面の横にパネルを浮かべる](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer)を参照してください。

## Persona editor

ペルソナを開くと、チャット画面が全画面のPersona editor(ペルソナエディター)に切り替わります。ヘッダーには次の要素があります。

- **Back**(戻る)矢印。
- アバターのタイル。クリックすると画像をアップロードできます。画像生成の接続を設定してある場合は、杖のボタンで画像を生成することもできます。
- 名前の欄と、コメントの欄。コメントの欄は、`Modern AU version`のような短いラベル用です。
- **Save**(保存)。何かを変更するまではオフのままです。
- **…**(**More actions**)メニュー。**Ask Professor Mari**(Prof. Mariに聞く)、**Export persona**(ペルソナのエクスポート)、**Move to Characters**(キャラクターに移動)、**Add persona as character**(ペルソナをキャラクターとして追加)、**Duplicate persona**(ペルソナの複製)、**Delete persona**(ペルソナの削除)。

エディターを離れると、先に変更が保存されます。保存に失敗した場合は、下書きを残したままエディターが開いた状態になります。

ペルソナエディターは[キャラクターエディター](creating-and-editing-characters.md#the-character-editor-at-a-glance)と同じように動作します。サイドパネルにセクションがグループごとに並び、すべてのセクションがスクロールできる1つのページにまとまっています。以下では、異なる点を説明します。

| セクション | ペルソナ固有の注意点 |
| --- | --- |
| **Basics**(基本情報) | アバター、**Name**(名前)、**Creator**(作成者)、**Title / comment**(タイトル / コメント)、**Phonetic name**(読み仮名。音声合成が自分の名前を読み上げるときにだけ使います)、**Other names**(別名)、**Tags**(タグ)です。Roleplayチャットでは、別名にも名前の色を付けられます。[メッセージ内のペルソナ名の色](choosing-your-persona.md#color-your-name-in-messages)を参照してください。 |
| **Personality & story**(性格と物語) | 下の[Personality & story](#personality--story)を参照してください。 |
| **Appearance**(外見) | 見た目を設定します。キャラクターと同じく、**Image tags**(画像タグ)と**Wardrobe**(ワードローブ)があります。 |
| **Colors** | 名前、セリフ、メッセージボックスの色です。[キャラクターの色とロールプレイ用ステータス](colors-and-stats.md)を参照してください。 |
| **Images**(画像) | **Character sheet**(キャラクターシート)、**Sprites**(スプライト)、**Gallery**(ギャラリー)があり、キャラクターと同じです。[キャラクターのスプライト](sprites.md)と[キャラクターとペルソナのギャラリー](galleries.md)を参照してください。 |
| **Dialogue**(会話) | **Example dialogue**(会話例): やり取りの見本です。`<START>`で区切ります。ペルソナには`{{user}}`、相手のキャラクターには`{{char}}`を使います。ペルソナには挨拶メッセージはありません。 |
| **Conversation** | Conversationモードでのみ使われる欄です。[Conversationモードのプロフィール](../conversation/profiles.md)を参照してください。 |
| **Lorebook**(ロアブック) | このペルソナがチャットにいるときに発動するロアブックを紐付けます。[キャラクターとペルソナへのロアブックの紐付け](../lorebooks/linking-to-characters.md)を参照してください。 |
| **Game stats**(ゲームのステータス) | ステータスバーとRPGの能力値です。[ペルソナのステータス](colors-and-stats.md#persona-stats)を参照してください。 |
| **Card details**(カードの詳細) | **Copy**(コピー)付きの**Persona ID**、**Automatic versioning**(自動バージョン管理)スイッチ付きの**Version**(バージョン。デフォルトは`1.0`)、**Summary**(要約。カードのプレビューと**Personas**での検索に使う1～2文で、チャットではAIに送られません)、**Creator notes**(作成者のメモ。AIには送られません)、**Version history**(バージョン履歴)です。 |

ペルソナには**Greetings & dialogue**(挨拶と会話)、**Player setup**(プレイヤー設定)、**Voice**(音声)、**Prompts & scripts**(プロンプトとスクリプト)のセクションはありません。

<a id="card-tab"></a>

### Personality & story

**Personality & story**(性格と物語)セクションには、AIに自分のことを伝える欄があります。

| 欄 | 書く内容 | AIへの送信 |
| --- | --- | --- |
| **Description** | 全体的な人物像と役割です。 | 毎回のプロンプト |
| **Personality** | 気質、ふるまい、話し方の癖です。 | はい |
| **Backstory** | 経歴、出自、人間関係です。 | はい |
| **Scenario** | ロールプレイでのデフォルトの状況です。 | はい |
| **Public face**(周囲に知られている情報) | カードから非公開情報を除いた内容。 | `{{personaPublicFace}}`を使うか、エージェントの**Persona**ソースを**Public face**に設定するか、Roleplayチャットの**Send public face**を使ったときのみ |

**Public face**と、**Appearance**の**Image tags**(画像タグ)タブおよびその**Negative tags**(避けたい語)は、キャラクターと同じように動作します。[Personality & story](creating-and-editing-characters.md#personality--story)と[Appearance](creating-and-editing-characters.md#appearance)を参照してください。Roleplayチャットでは、カードのほかの部分の代わりに**Public face**を送ることもできます。[Public faceだけの送信](choosing-your-persona.md#send-only-your-public-face)を参照してください。テキスト欄はマクロに対応しています。

次の機能は、対象がペルソナになるだけで、キャラクターと同じように動作します。

- 各欄の上にある杖のボタンで、その欄を書いてもらえます。[杖でカードの欄を書く](creating-and-editing-characters.md#write-a-card-field-with-the-wand)を参照してください。
- **Appearance**の**Wardrobe**(ワードローブ)には衣装や変身を保存でき、チャットの**Chat settings → Wardrobe**(チャット設定 → ワードローブ)で選べます。[ワードローブ: 衣装と変身](wardrobe.md)を参照してください。
- 各欄の下にある**Add alternative field**(代替項目を追加)を使うと、選んだチャットで別のバージョンを使えます。**Active in**の一覧にはこのペルソナを使うチャットだけが表示され、チャットが別のペルソナを選ぶと割り当ては休止します。代替項目にはそれぞれ名前を付けられ、**Chat settings → Card field alternatives**(チャット設定 → カード項目の代替)で切り替えられます。[選択したチャットで代替項目を使う](creating-and-editing-characters.md#use-an-alternative-field-in-selected-chats)を参照してください。
- **Version history**(バージョン履歴)は**Card details**(カードの詳細)セクションにあります。最初の編集の前は`Previous persona states will appear here after the next edit.`と表示されます。**Reset**(リセット)はすべてのスナップショットを削除し、バージョンを1.0に設定します。[バージョン履歴](creating-and-editing-characters.md#version-history)を参照してください。

<a id="stats-tab"></a>

### Game stats

**Game stats**(ゲームのステータス)セクションには、独立した2つのブロックがあります。**Enable Persona Stats**(Persona Statsを有効にする)は空腹や気分などの状態を示すステータスバーで、物語の進行に合わせて**Persona Stats**エージェントが調整します。**Enable Roleplay stats**(ロールプレイ用ステータスを有効にする)はHPなどのプールや筋力などの能力値です。**Tracker custom fields**([トラッカーのカスタム項目](colors-and-stats.md#tracker-custom-fields)を参照)と**Game mode icon**(Game modeのアイコン)もあり、Game modeのルールセットがインストールされていると**Ruleset sheets**(ルールセットのシート)も表示されます。ここで設定した値は、新しいチャットの開始時のデフォルトです。[ペルソナのステータス](colors-and-stats.md#persona-stats)と[エージェントによるステータスの更新](colors-and-stats.md#how-agents-update-your-stats)を参照してください。

## ペルソナのインポートとエクスポート

ペルソナのインポートウィンドウとエクスポート形式はキャラクターと同じです。インポートするには、**Personas**パネルの**Import / Export**、**Import**(インポート)の順にクリックします。**Import persona**(ペルソナをインポート)ウィンドウでは**Import character**(キャラクターをインポート)と同じファイルを扱え、複数を一度に読み込めます。エクスポートするには、エディターで**…**をクリックしてから**Export persona**(ペルソナをエクスポート)を選びます。複数をエクスポートするには、**Import / Export**、**Export**(エクスポート)の順にクリックし、ペルソナにチェックを入れて**Export (N)**をクリックします。**Export persona**(ペルソナをエクスポート)ウィンドウでは、**Marinara native**(Marinara形式)、**Compatible JSON**(互換JSON)、**Compatible PNG card**(互換PNGカード)を選べます。[ペルソナのインポートとエクスポート](import-export.md#import-and-export-personas)を参照してください。

## ペルソナの複製と削除

複製するには、行の**Duplicate**(複製)か、エディターの**…**メニューにある**Duplicate persona**(ペルソナの複製)をクリックします。コピーの名前は「{original name} (copy)」になり、カードの全項目、色、ステータス、Convoの項目が引き継がれます。どのチャットのペルソナも変わりません。

削除するには、行の**Delete**(削除)か、エディターの**…**メニューにある**Delete persona**(ペルソナの削除)をクリックし、確認します。元に戻すことはできません。まとめて削除するには、**More actions**(**⋯**)、**Select personas**の順にクリックしてペルソナにチェックを入れ、選択バーの**Delete**を使います。削除に失敗したペルソナは選択されたまま残るので、やり直せます。

<a id="move-a-card-between-characters-and-personas"></a>

## CharactersとPersonasの間でのカードの移動

Persona editorの**…**メニューの**Move to Characters**(キャラクターに移動)と、Character editorの**Move to Personas**(ペルソナに移動)は、同じカードをもう一方のライブラリーへ移します。コピーは作りません。カードのチャット、ギャラリー、バージョン、ロアブック、声は保たれ、エディターもそのカードを開いたままです。

- 未保存の変更を先に保存します。保存に失敗した場合、カードは元の場所に残ります。
- ライブラリーごとにフォルダーがあるため、カードはフォルダーから外れます。
- 数秒間、メッセージに**Undo**(元に戻す)が表示されます。カードを元のライブラリーと、以前入っていたフォルダーに戻します。
- Professor Mariはキャラクターのままです。
- そのカードを演じているチャットでは、移動後も引き続きそのカードを演じます。そのチャットのロアブック、衣装、メッセージ履歴はそのまま残ります。
- 既存のゲームでは、移動後もプレイヤーは変わりません。新しいゲームのプレイヤーは、ペルソナからだけ選べます。

カードを残したまま、もう一方のライブラリーに独立したコピーを作るには、代わりに**Add persona as character**(ペルソナをキャラクターとして追加)か**Import character as persona**(ペルソナとしてインポート)を使ってください。

## ペルソナをキャラクターとして追加

エディターのヘッダーの**…**メニューにある**Add persona as character**(ペルソナをキャラクターとして追加)を使うと、キャラクターに新しいカードが作成されます。カードの項目とアバターがコピーされますが、ギャラリーとキャラクターシートはコピーされません。新しいカードでは、アバターの切り抜き、ギャラリーから選んだ**Game mode icon**、代替項目を使うチャットの3つを設定し直してください。ペルソナは元のまま残ります。新しいカードの編集については[キャラクターの作成と編集](creating-and-editing-characters.md)を参照してください。

## 関連ガイド

- [チャットで使うペルソナの選択](choosing-your-persona.md)
- [キャラクターの色とロールプレイ用ステータス](colors-and-stats.md)
- [ワードローブ: 衣装と変身](wardrobe.md)
- [キャラクターの作成と編集](creating-and-editing-characters.md)
- [Conversationモードのプロフィール](../conversation/profiles.md)
- [マクロ](../prompts/macros.md)
