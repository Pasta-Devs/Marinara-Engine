# 自撮り写真

自撮り写真とは、キャラクターが自分で生成し、Conversationのチャットに送ってくる画像です。メッセージアプリで共有される写真のようなものです。このガイドでは、自撮り写真のオン、見た目の選び方、手動で依頼する方法、動画メッセージを説明します。

自撮り写真は、任意の**Illustrator**パッケージから届き、画像生成を使います。自撮り写真1枚は、選んだサービスへの画像リクエスト1回です。そのため、設定するまで何も起きません。RoleplayやGame Modeのシーンの画像とは別のものです。

## 自撮り写真をオンにする

始める前に: **Agents → Agent Organizer**から**Illustrator**をインストールし、画像アカウント(画像を作るサービスのアカウント)を追加してください([画像生成プロバイダーとセットアップ](../media/image-providers.md)を参照)。

1. Conversationのチャットを開き、**Chat Settings**を開きます。
2. **Agents**セクションを探し、**Illustrator Settings**を開きます。
3. **Generated Selfies**をオンにします。自撮り写真の設定が、その下に表示されます。
4. **Selfie model**で、画像アカウントを選ぶか、空のままにしてデフォルトのImagesモデル(**Connections → Jobs**(接続 → 役割))を使います。

**Generated Selfies**をオンにすると、そのチャットのマスターの**Commands**スイッチもオンになります。

キャラクターが自撮り写真を送るのは、画像モデルがある場合だけです。**Selfie model**か、デフォルトのImagesモデルのどちらかが必要です。どちらもない場合、設定には「Choose a Selfie Provider to let characters generate selfie images.」と表示されます。

うまくいかなかった場合: **Illustrator Settings**は、Illustratorをインストールしたときだけ表示されます。自撮り写真には、**Commands**の**Selfies**コマンドもオンである必要があります([キャラクターが使えるCommandsの選択](getting-started.md#choose-which-commands-a-character-can-use)を参照)。

## 自撮り写真の設定

これらはすべて**Illustrator Settings**にあり、現在のチャットだけに適用されます。

- **Selfie model**: 絵を描く画像アカウントです。デフォルトは**Default Images model**で、**Connections → Jobs**にあるデフォルトのImagesモデルを使います。この欄には実際に使われるモデルが表示されます。デフォルトのImagesモデルがない場合は、**None (no default Images model)**と表示されます。
- **Prompt Model**: 画像の説明を書くテキストモデルです。デフォルトは**Agent default**(エージェントのデフォルト)で、Illustrator専用のモデル、なければAgentsのモデル、それもなければチャットのモデルを使います。この欄には実際に使われるモデルが表示されます。
- **Image Style**: 「anime」のような、絵のスタイルを表す言葉を保存したものです。デフォルトは、詳細設定のスタイルプロファイルにあるデフォルトのスタイルです。[画像スタイルプロファイル](../media/style-profiles.md)を参照してください。
- **Images Per Generation**: イラストや自撮り写真1回で作るバリエーションの数です。
- **Resolution**: 画像のサイズです。自撮り写真に画像モデルがある場合に表示されます。デフォルトは896x1152です。
- **Send Avatar References**: キャラクターのアバターまたはスプライトを、参照画像として送ります。デフォルトはオフです。画像サービスが参照画像に対応している場合にだけ働きます。
- **Attach Card Appearance**: 名前を挙げた各キャラクターのカードの**Appearance**テキストを、プロンプトに追加します。デフォルトはオフです。

**Resolution**の選択肢は、512x512、512x768、768x768、768x1024、896x1152、1024x1024です。896x1152は縦長のポートレートで、ほとんどの自撮り写真に合います。

**Send Avatar References**と**Attach Card Appearance**には、それぞれ**Off**、**Images only**、**Videos only**、**Images and videos**の選択肢があります。

カードやペルソナで**Image tags**(画像タグ)を使用中の場合(エディターの**Appearance**の**Image tags**タブで**Use for image prompts**(画像プロンプトに使用)にチェックが入っている場合)、Marinaraは**Appearance**の説明文の代わりにそのタグを送ります。チャットで有効なAppearanceの代替がある場合は、その代替のタグか説明文を使います。**Appearance**が画像向けではなく物語向けに書かれている場合に使ってください。**Attach Card Appearance**がオンで、自撮り写真に写るキャラクターが1人の場合、そのキャラクターの**Negative tags**(避けたい語)がネガティブプロンプトに加わります。グループの自撮り写真では含まれません。

キャラクターが返信の中で送る自撮り写真には、画像サービスが参照画像を受け付ける場合、その返信で発動したロアブックのエントリーの**Reference images**(参照画像)にある画像も添えられます。これをオンにする設定はありません。Stability AI、Arli AI、SD Web UI、Draw Thingsには送られません。エントリーの画像が自撮り写真の元画像として使われてしまうためです。手動で頼んだ自撮り写真では送られません。

<a id="ask-for-a-selfie-by-hand"></a>

## 手動で自撮り写真を頼む

メッセージ欄に`/selfie`を入力するか、チャットの**Gallery**で**Selfie**をクリックします。自撮り写真1枚につき、**Selfie model**への画像リクエストが1回発生します。

1. `/selfie`の後に、写る人物と描く内容を順に入力します。
   - `/selfie at the beach`: チャットの最初のキャラクターを浜辺で撮ります。
   - `/selfie Emma at the beach`: Emmaを撮ります。その名のキャラクターが1人だけなら、名だけで指定できます。ほかにもいる場合はフルネームを入力します。
   - `/selfie me in the rain`: 自分のペルソナを撮ります。`myself`やペルソナの名前も使えます。
   - `/selfie Emma with="James, me" at the beach`: Emmaが撮るグループの自撮り写真に、Jamesと自分が写ります。名前の後ろの`with=`で最大6人を指定できます。フルネーム、その名のキャラクターが1人だけなら名、または`me`が使えます。
2. **Send**をクリックします。チャットモードで**Send on Enter**がオンなら<kbd>Enter</kbd>を押しても送れます。コマンドメニューが開いている場合は、送信するために<kbd>Enter</kbd>をもう一度押します。
3. **Review image and video prompts**がオンの場合(**Settings → Images & Video → Overall Generations**)は、プロンプトを確認または編集して、**Generate**をクリックします。取り消すと、画像のリクエストは送られません。

自撮り写真は、その人物からの新しいメッセージとして届き、ギャラリーにも保存されます。自分の自撮り写真は自分のメッセージとして投稿され、返信は要求しません。キャラクターに返事をしてほしいときは、メッセージを送ります。キャラクターが送った自撮り写真と同じように、その後の返信には写真の内容を伝える短いメモが渡ります。

画像のプロンプトを書くモデルは、写っている内容を簡単な一文で添えます。画像をクリックすると、プロンプトの上で読めます。その後の返信では、プロンプトの代わりにこの一文を読みます。**Image captioning**がオンの場合は、キャプションを付けるモデルの説明を読みます。一文が付かなかった場合は、プロンプトの冒頭を読みます。

描く内容を説明するモデルは、Illustratorが画像1枚のために読むのと同じ件数の最近のメッセージ(**Agent Budget**)を読みます。名前の後ろに入力した内容は最後に渡るので、描く内容を指示できます。`/selfie me group selfie with everyone`のように頼むと、全キャラクターが写ります。自分で撮る写真には自分も写ります。

プラスメニューの**Selfie**行を選んでも、同じことができるフォームが開きます。**Who's in the picture**(写真に写る人)では、キャラクターを何人でも選べます。自分を入れるには**Me**を選びます。最初に選んだ人物が写真を送り、ほかの人物は写真に写ります。フォームに`/selfie "Emma" with="James, me"`のような実行行が表示されます。名前にカンマや引用符があるキャラクターは、最初に選べば写真を送れます。`with="..."`のリストにはその名前を書けないので、ほかに写る人物には追加できません。フォームにその旨が表示されます。`with=`に送り手の名前をもう一度入れても、何も変わりません。

グループの自撮り写真は、撮った人物が投稿します。画像を描くモデルにはほかに誰が写るかが伝わります。**Send Avatar References**と**Attach Card Appearance**の設定に従い、それぞれ本人の外見と参照画像から描かれます。その人物たちの**Negative tags**は使われません。その後の返信には`[Emma sent a selfie with James and Fel: …]`などのメモが渡ります。

単語の途中は名前に一致しません。`/selfie a cozy morning`の場合、テキスト全体が画像の説明になります。名前として確実に認識させるには、`/selfie "Emma Frost" waving`のように引用符で囲みます。

ギャラリーから操作する場合の手順です。

1. **Chat Settings**を開き、**Gallery**セクションを展開します。
2. **Selfie**をクリックします。キャラクターが複数いる場合は、ボタンの隣の一覧から、撮るキャラクターを選びます。
3. ボタンに**Generating...**と表示されている間、待ちます。

「Selfie generated.」と表示され、画像がチャットに現れます。

うまくいかなかった場合: 作成した写真を投稿できなければ、ギャラリーに保存され、「The selfie was saved to the Gallery.」と表示されます。`/selfie me`を使うには、チャットにペルソナを選んでおく必要があります。

## キャラクターが自撮り写真を送る仕組み

キャラクターは、自撮り写真をいつ送るかを自分で決めます。自分で入力する必要はありません。Marinaraが画像を生成して投稿し、その後の返信には、写真の内容を説明する短いメモが渡されます。

返信の前に動いてテキストを追加する[カスタムエージェント](../agents/custom-agents.md)(**Pre-Generation**(生成前)で**Context Injection**を使うもの)がチャットにある場合、画像の説明を書くモデルは、エージェントがその返信のために書いた内容も読みます。そのため、キャラクターの居場所や、着ているもの、持っているものを記録するエージェントは、写真にも影響します。両者が食い違う場合は、自撮り写真自体の説明が優先されます。手動で頼んだ自撮り写真では、これらのメモは読まれません。

グループチャットで**Character Exchanges**がオンの場合(**Chat Settings → Autonomous Messaging**)、キャラクターはそのチャットのほかのキャラクターと一緒に自撮りできます。タグに人物名を書き、写真にはその全員が写ります。**Character Exchanges**がオフの場合や、その名前の人物がチャットのキャラクターにいない場合は、送ったキャラクター1人だけが写ります。**Character Exchanges**がオフの場合は、キャラクター自身が返信の中で「group selfie with everyone」と頼んだ場合も同じです。手動で同じ文言を使う場合は、引き続きチャットの全員が写ります。

うまくいかなかった場合: メッセージにそのままの文字列`[selfie...]`が表示されたら、チャットがConversationモードで、**Commands**と**Selfies**がオンで、**Generated Selfies**がオンで、**Selfie model**かデフォルトのImagesモデルが設定されているかを確認してください。生成が始まっても失敗する場合は、画像アカウントについてのエラーを読んでください。

## 自撮り写真を作り直す

1. チャットの自撮り写真をクリックして、開きます。
2. **Regenerate image**(ピンボタンの隣の円形の矢印)をクリックします。
3. 必要ならプロンプトを編集します(**Character prompts**を含みます)。**Image model**を選ぶか、**Chat's image provider**のままにします。
4. **Generate image**をクリックします。

新しい画像が、メッセージの古い画像に置き換わります。古い画像はギャラリーに残ります。プロンプトを変えなければ、新しい画像にも、その内容を説明する文が残ります。プロンプトや**Character prompts**を編集した場合や、**Inpaint image**を使った場合は、その文はなくなります。1回の試行は、画像リクエスト1回です。

<a id="video-messages"></a>

## 動画メッセージ

キャラクターは、短い動画クリップを送れます。先にIllustratorをインストールしてください。自撮り写真は、オフのままでもかまいません。

自分で頼むには、`/video`と入力するか、`/video Aster`のように入力してキャラクターを選びます。または、チャットの**Gallery**で**Video**をクリックします。この場合は、そこで選んだキャラクターが使われます。クリップは新しいメッセージとして届き、チャットの中で再生されます。会話の最新の場面が使われます。クリップを書くモデルは、Illustratorが絵に使うのと同じ数の最近のメッセージを読みます(**Agent Budget**)。ギャラリーにある画像から動画にすることもできます。クリップはその画像から続き、最新の返信に付きます。

クリップをチャットに追加できなかった場合でも、ギャラリーの**Videos**タブに保存されます。キャラクター自身のギャラリーに動画が一覧表示されるのは、そのクリップにそのキャラクターが写っているときだけです([キャラクターとペルソナのギャラリー](../characters/galleries.md)を参照)。

### 動画の設定

**Chat Settings → Agents → Illustrator Settings**、**Video messages**を開きます。

- **Generated Videos**: キャラクターが自分で動画メッセージを送れるようにします。各クリップは動画リクエスト1回なので、新しいチャットではデフォルトでオフです。**Commands**の一覧にも、**Videos**として表示されます。
- **Video Run Interval**: **Generated Videos**をオンにすると表示されます。動画の間に何通のメッセージを挟むかを決めます。**0**にすると、自動での動画生成が止まります。
- **Video model**: 動画アカウントです。**Default video provider**は、デフォルトのアカウントを使います。
- **First frame**: クリップを始める画像です(下記を参照)。

`/video`とギャラリーの**Video**ボタンは、どちらの設定でも動作し、間隔を無視します。クリップを送った返信をスワイプすると、新しいスワイプで、その返信ならではのクリップを送れます。グループチャットでは、**Settings → Images & Video → Video Generation**の**Max videos per reply**(応答ごとの動画数)(デフォルトは3)の範囲で、各キャラクターが返信ごとに1つのクリップを送れます。

**First frame**の選択肢は次のとおりです。

- **New selfie, or the avatar if no selfie provider**(デフォルト): 自撮り写真がオンで画像モデルがあれば新しい自撮り写真、そうでなければアバターを使います。
- **New selfie, then animate it**: 常に新しい自撮り写真を作り、ギャラリーにも保存します。自撮り写真がオンで、画像モデルが必要です。
- **Avatar or sprite**: アバター。アバターがなければ、全身のスプライトを使います。
- **Prompt only (no picture)**: 画像なしです。ComfyUIのワークフローには、これがないと失敗するものがあります。**Send Avatar References**に動画が含まれている場合は、**Prompt only (avatar from Send Avatar References)**と読み替えて、アバターから始めます。

**Review image and video prompts**がオンの場合は、動画プロンプトと一緒に自撮り写真のプロンプトも確認します。

WebPなど別の形式の画像は、動画サービス向けに変換されます。動画メッセージ1つは、動画リクエスト1回です。新しい自撮り写真から始める場合は、画像リクエストがもう1回加わります。**Prompt Model**が、動画のプロンプトを書きます。その指示は、**Settings → Images & Video → Prompt Overrides**(設定 → 画像と動画 → プロンプトの上書き)の**Video prompt templates**(動画プロンプトテンプレート)にあります([画像と動画のプロンプトの上書き](../media/prompt-overrides.md)を参照)。

## キャラクターが写真に触れたのに送ってこない場合

モデルが「写真を送るね」と書きながら、タグを省くことがあります。Marinaraは英語とドイツ語のよくある予告表現を認識し、その場合も自撮り写真を作成します。約束だけの写真、条件付きの写真、断られた写真は送られません。

ほかの言い回しや言語に対応するには、チャットの**Illustrator Settings**で**Decision model check**(判定モデルによる確認)をオンにします。写真に触れているのにタグがない返信を[Decision model](../connections/decision-models.md)(判定モデル)が読み、自撮り写真を送るかどうかを判断します。初期状態はオフで、Decision modelが必要です。

## リファレンス: 自撮り写真のタグ

キャラクターは、返信に入れるタグで自撮り写真を頼みます。自分で入力することはありません。形は`[selfie]`のようで、任意で文脈を付けられます。

```text
[selfie: context="standing beside the river at sunset"]
```

`[selfie: "standing beside the river"]`や`[selfie: standing beside the river]`も使え、どの大文字小文字でも動きます。Marinaraがタグを取り除き、画像を投稿します。

**Character Exchanges**がオンの場合、タグにほかに写る人物の名前を追加できます。`context`はその前後どちらにも置けます。

```text
[selfie: with="Starfire, Raven" context="the three of us on the rooftop"]
```

## 関連ガイド

- [Conversationモード: はじめに](getting-started.md)
- [画像生成プロバイダーとセットアップ](../media/image-providers.md)
- [画像スタイルプロファイル](../media/style-profiles.md)
