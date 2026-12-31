# シーン動画の生成

シーン動画は、場面を映す短いMP4クリップです。Galleryの画像を開始フレームにして、AIが動きを加えることができます。Roleplayでは、物語だけから作ることもできます。このガイドでは、動画サービスの設定、GalleryとGame modeからクリップを作る方法、動画の設定の変え方を説明します。

シーン動画は、RoleplayとGame modeのチャットで使えます。Conversationのチャットでは、代わりに動画メッセージが送られます。[動画メッセージ](../conversation/selfies.md#video-messages)を参照してください。

Game modeと**Animate illustration**は必ず画像から始まるため、先に画像を生成するかアップロードしてください。Roleplayの`/video`とGalleryの**Video**ボタンは、Illustratorの**First frame**(開始フレーム)設定に従います。First frameを選んでいなければ、画像は必要ありません。

シーン動画には、画像モデルではなく動画モデルが必要です。完成したクリップはチャットとともに保存され、Galleryに表示されます。Galleryでは、ピン留め、ダウンロード、再生ができます。

## 動画サービスを設定する

1. 上部バーの**Connections**(接続)をクリックし、続いて**Add**(追加)をクリックします。**Add account**(アカウントの追加)ウィンドウが開きます。
2. 種類のボタンで**Video**(動画)をクリックし、サービスを選びます。サービスの一覧は下にあります。
3. クラウドサービスの場合は、APIキーを貼り付けます。ローカルのComfyUIには不要です。SwarmUIでは、サーバーでアカウントが必要な場合にだけSwarm Auth tokenが要ります。
4. **Connect**(接続)をクリックします。**Found in … — use it for:**(見つかったモデルの用途)で**Video**にチェックを入れます。その行に空の欄がある場合は、モデルIDを入力します。**Done**(完了)をクリックします。NanoGPTにはデフォルトがないため、一覧から1つ選んでください。ComfyUIとSwarmUIでは、この欄は空のままでかまいません。ワークフローが`%model%`を使う場合だけ、モデルを入力します。
5. 動画モデルを開き、**Test video**(動画をテスト)をクリックして確認します。

各サービスは、デフォルトのアドレスと、該当する場合はデフォルトのモデルを自動で入力します。NanoGPTにはデフォルトのモデルがないため、1つ選んでください。

| 動画サービス | デフォルトのモデル | 備考 |
| --- | --- | --- |
| **Google Gemini** | `gemini-omni-1.2-flash` | Gemini API経由でGemini Omniを実行します。 |
| **xAI / Grok** | `grok-imagine-video-1.5` | xAI Videos API経由のGrok Imagine動画です。 |
| **OpenRouter** | `google/veo-3.1` | OpenRouterが現在提供している動画モデルを一覧表示します。 |
| **NanoGPT** | なし、自分で選ぶ | NanoGPT経由の動画モデルです。 |
| **Atlas Cloud** | `google/veo3.1/text-to-video` | ホストされた、テキストから動画、画像から動画のモデルです。 |
| **Seedance 2.0** | `seedance-2-0` | テキスト、最初のフレーム、最初と最後のフレームの各モードに対応します。 |
| **Kling** | `kling-4.5-preview` | Kling独自のモデルです。Klingで作成したAPIキーを使います。 |
| **ComfyUI** | ワークフローで指定 | ローカルのWANなど、API形式の動画ワークフローです。 |
| **SwarmUI** | ワークフローで指定 | SwarmUIサーバー経由で実行するComfyUIの動画ワークフローです。 |

Googleは2026年10月22日に、Veoのモデルと`gemini-omni-flash-preview`の提供を終了しました。Googleの動画モデルにまだこれらの名前が残っている場合は、そのモデルを開いて`gemini-omni-1.2-flash`を選んでください。

**ComfyUI**では`http://127.0.0.1:8188`を使い、API形式の動画ワークフローを**ComfyUI workflow (required)**(ComfyUIワークフロー、必須)に貼り付けます。プレースホルダーと出力ノードについては、[ComfyUIワークフローの設定](comfyui.md#comfyui-video-workflows)を参照してください。

**SwarmUI**では、Marinaraが`http://127.0.0.1:7801`を入力します。API形式の動画ワークフローを**ComfyUI workflow (required)**に貼り付けます。SwarmUIでは`%reference_image_name%`のプレースホルダーを使えないため、`%reference_image%`を使ってください。サーバーでアカウントが必要な場合は、**API key**(APIキー)にSwarm Auth tokenを貼り付けます。

<a id="make-it-the-default-video-model"></a>

### デフォルトの動画モデルにする

チャットに独自の動画モデルがないときに使う動画モデルを決めるには、**Connections**(接続)パネルの**Jobs**(役割)タブで**Video**(動画)の役割を設定します。Chat settingsとGameの設定ウィザードでは、これが**Default video provider**と表示されます。チャットのモデルもデフォルトもない場合、動画の操作時にモデルを選ぶよう警告が表示されます。

### Video prompting instructions

各動画モデルには、**Video prompting instructions**(動画プロンプトの指示)欄があります。動画のプロンプトを書くAIに、カメラの動き、プロンプトの長さ、音など、使う動画モデルが求めるものを伝えます。この指示は、RoleplayのGalleryのアニメーション、Conversationの動画メッセージ、Storyboardの**Image-aware shot planning**(画像を考慮したショット計画)に使われます。AIがこの欄の文をまるごとプロンプトに写した場合、Marinaraはその文を取り除きます。Game modeのシーン動画、通話のクリップ、アニメーション表情はプロンプトを別に作るため、この指示を無視します。

### モデルごとの動画デフォルト

動画モデルには、クリップのデフォルトの長さ、アスペクト比、解像度を設定する**Video defaults**(動画のデフォルト設定)パネルがあります。これらは、アプリ全体のフォールバックの長さより優先されます。

サービスごとのデフォルトの長さ、範囲、アスペクト比、解像度は次のとおりです。

- Gemini Omni: 10秒、3秒から15秒、16:9、720p
- xAI / Grok: 10秒、1秒から15秒、16:9、720p
- OpenRouter: 10秒、16:9、720p。パネルでは、OpenRouterがそのモデルについて示している長さと解像度を選べます。OpenRouterの一覧にないモデルでは、1秒から60秒を選べます。
- Atlas Cloud: 8秒、1秒から60秒、16:9、720p
- Seedance 2.0: 5秒、4秒から15秒、16:9、720p
- Kling: 10秒、16:9、1080p。パネルでは、選んだモデルが対応する長さと解像度を選べます。[Klingのモデル](#kling-models)を参照してください。
- ComfyUIとSwarmUI: 5秒、1秒から60秒、16:9、720p

<a id="seedance-reference-frames"></a>

### Seedanceの参照フレーム

Seedanceは、公開Webリンク経由で参照画像を取得する必要があります。ローカルのMarinaraサーバーには公開リンクがないため、そのままのローカル環境ではもう1手順必要です。

1. Seedanceのモデルを開きます。
2. **Upload Seedance reference frames temporarily**(Seedanceの参照フレームを一時的にアップロードする)をオンにします。フレームは一時的な公開リンクにアップロードされます。
3. 任意: **Temporary link lifetime**(一時リンクの有効期間)を設定します。デフォルトは12時間です。

Marinaraサーバーにすでに公開アドレスがある場合は、代わりに環境変数を設定できます。[サーバー設定リファレンス](../CONFIGURATION.md)を参照してください。

## Galleryから動画を作る

RoleplayとGame modeのチャットでは、Galleryからシーン動画を作れます。**Chat settings**(チャット設定)を開き、**Gallery**(ギャラリー)を展開してください。Galleryには**Images**タブと**Videos**タブがあり、それぞれ件数が表示されます。これはチャットのGalleryで、キャラクターカードのGalleryとは別のものです([キャラクターとペルソナのギャラリー](../characters/galleries.md)を参照)。

### Roleplayの場合

Gallery上部の操作列にある**Video**は、`/video`と同じく、最新の返信のクリップを作ります。何を映すか指定するには、`/video`の後に説明を加えてください。

- **First frame**(開始フレーム): Illustratorの**First frame**設定に従います。最新の返信を描いた新しいIllustrator画像(先に描いてから動かします)、キャラクターのアバターやスプライト、または画像なしのいずれかです。何も選んでいなければ、物語だけからクリップを作ります。
- **アバター**: 説明の中で最初に名前を挙げた人物から始まります。ペルソナも対象です。ほかの人と重ならない名前の一部を、先頭を大文字にして書けば十分です(「Dr. Lena Kowalski」に対する「Lena」など)。名前を挙げなければ、チャットのキャラクターから始まります。
- **確認**: **Review image and video prompts**(送信前にメディアのプロンプトを表示)がオンなら、先にクリップのプロンプトを確認して編集できます。
- **文脈**: AIは、Illustratorが画像を作るときと同じ件数の最近のメッセージを読みます(Illustratorの設定画面の**Agent budget**(エージェントの予算)にある**Context size**(コンテキストサイズ))。
- **画像なし**: 画像なし、またはアバターから始まるクリップでは、AIが場面自体を描写します。その指示は、**Settings → Images & video → Prompt overrides → Video prompt templates**(設定 → 画像と動画 → プロンプトの上書き → 動画プロンプトのテンプレート)の**Roleplay clip director**(Roleplayクリップの演出)です。

完成したクリップは、画像がそれより前の返信のものでも、最新の返信の下でその場で再生されます。クリップが自動でフローティングウィンドウに開くことはありません。フローティング表示にするには、**Videos**の**Pin video to chat**(動画をチャットにピン留め)を使います。メッセージからクリップを外すには、その**X**ボタンを使います。外したクリップはGalleryに残ります。

### Game modeの場合

始める前に: **Chat settings → Agents → Illustrator**(チャット設定 → エージェント → Illustrator)で**Enable scene videos**をオンにしてください。新しいゲームではオフになっていて、オフの間はGalleryに動画のボタンが表示されません。

1. ゲームにシーンのイラストがあることを確かめます。**Illustrate**で作れます。クリップは最新のイラストから始まります。
2. Gallery上部の操作列で**Video**をクリックします。
3. **Settings → Images & video → Overall generations**(設定 → 画像と動画 → 生成全般)で**Review image and video prompts**(送信前にメディアのプロンプトを表示)がオンになっている場合は、プロンプトを確認または編集し、**Generate**をクリックします。キャンセルした場合、リクエストは送られません。
4. ボタンが**Generating...**になり、動画生成が進行中であることを知らせるバナーが出ます。
5. 完成すると、クリップが**Videos**に表示されます。

イラストがない場合、Marinaraは「Generate a scene illustration before generating a scene video.」と表示します。イラストを作ってから、もう一度試してください。アップロードした画像を動かす方法は、[1枚の画像を動かす](#animate-one-picture)を参照してください。

<a id="animate-one-picture"></a>

### 1枚の画像を動かす

1. **Images**タブを開きます。
2. 画像にカーソルを合わせます。
3. **Animate illustration**ボタン(フィルムのアイコン)をクリックします。

プロンプトの確認がオンの場合、その画像に使われる、組み立て済みのプロンプト、長さ、アスペクト比、解像度が、そのままウィンドウに表示されます。ここでの編集は、そのクリップにだけ適用されます。Roleplayでは、動きを計画するAIが、Illustratorと同じ件数の最近のメッセージを読みます。読み取る範囲は、その画像が属する返信で終わります。繰り返し使うその指示は、**Settings → Images & video → Prompt overrides → Video prompt templates**(設定 → 画像と動画 → プロンプトの上書き → 動画プロンプトのテンプレート)の**Roleplay gallery animation director**です。

**Videos**の各クリップはその場で再生され、長さとモデル名が表示されます。**Pin video to chat**(動画をチャットにピン留め)か**Download scene video**(シーン動画をダウンロード)を使えます。クリップがない場合、タブには**No videos yet**と表示されます。

## サービスを選ぶ

9つのサービスはいずれも、画像から短いクリップを作ります。

- **Google Gemini**: Gemini Omniを使います。3秒から15秒で、解像度は720pか1080pです。
- **xAI / Grok**: 1秒から15秒。プロンプトの上限が、ほかの多くのサービスより短めです。
- **OpenRouter**: 1つのアカウントで多くの動画モデルを使えます。Marinaraは、各モデルが受け付ける内容をOpenRouter自身の一覧から読み取り、設定した長さを、一覧にあるいちばん近い長さに変更します。設定した解像度にモデルが対応していない場合、Marinaraは1段階上の解像度を使います。画像は、モデルが受け付ける方法に合わせて、最初のフレームか参照画像として送ります。
- **NanoGPT**: 1秒から60秒。デフォルトのモデルはありません。
- **Atlas Cloud**: Atlas Cloudの最新の動画カタログを読み込み、画像から動画のモデルを先に表示します。各モデルには、出力1秒あたりの開始価格が表示されます。読み込めない場合、MarinaraはVeo 3.1とSeedance 2.0の初期モデルを表示します。正確なモデルIDを入力することもできます。モデルの制限は引き続き適用されます。
- **Seedance 2.0**: 4秒から15秒。最初のフレームのモードと、最初と最後のフレームのモードがあります。参照画像への公開リンクが必要です。
- **Kling**: 3秒から45秒。モデルによって異なります。[Klingのモデル](#kling-models)を参照してください。
- **ComfyUI**: API形式のワークフローによるローカル生成です。ワークフローが`%reference_image_name%`を使っている場合、Marinaraは参照画像を直接アップロードします。
- **SwarmUI**: ワークフローとSwarmUIサーバーによるローカル生成です。参照画像は`%reference_image%`で渡します。

動画の処理には時間がかかります。サービスが処理を開始し、Marinaraはクリップが完成するまで待って状態を確認します。1本に数分かかることもあります。大きなローカルのWANモデルでは、デフォルトの30分では足りない場合があります。**Settings → Advanced → Request timeouts**(設定 → 詳細設定 → リクエストのタイムアウト)の**Video generation**(動画生成)の値を上げ、Marinaraを再起動してください。

### Atlas Cloudのモデルごとの違い

Atlas Cloudのモデルが受け付ける設定は一律ではありません。Marinaraはリクエストごとに、`static.atlascloud.ai`で公開されているモデルの入力スキーマを読み込み、デフォルト設定をそれに合わせます。

- Marinaraは、元の画像をそのモデルが使う画像フィールドに入れます。
- Marinaraは、クリップの長さをモデルが対応する長さのうち最も近い値に変更します。5秒または10秒だけに対応するモデルでは、デフォルトの8秒は10秒になります。
- 設定した解像度にモデルが対応していない場合、Marinaraは1段階上の解像度を使い、それより上がなければ最も高い解像度を使います。ピクセル単位のサイズを受け付けるモデルには、アスペクト比と解像度に最も近い`width*height`が送られます。
- Marinaraは、モデルが対応していない設定を省くため、モデルのデフォルトが使われます。

変更された値はすべて、サーバーログの`[video-gen/atlas-cloud] fitted request`で始まる行に記録されます。スキーマを読み取れない場合、Marinaraは従来と同じ汎用リクエストを送ります。

シーン動画には、画像から動画のモデルを選んでください。テキストから動画のモデルには、画像フィールドがありません。画像を無視してプロンプトから無関係なクリップを作り、そのことがサーバーログに記録されます。モデルが画像を必要とする場合、**Test video**(動画をテスト)は単純なグラデーションを最初のフレームとして送るため、画像から動画のモデルもテストに合格できます。

多くのAtlas Cloudモデルには、`negative_prompt`、`seed`、`generate_audio`、`shot_type`、`enable_prompt_expansion`、LoRAリストなどの独自の入力があります。

1. Atlas Cloudのモデルを開き、モデルを選ぶか入力します。
2. **Video defaults**(動画のデフォルト設定)を展開し、続いて**Atlas Cloud setup**(Atlas Cloudの設定)を展開します。
3. 長さ、アスペクト比、解像度の項目の下にある**Model options**(モデルオプション)を探します。

**Model options**の上部には、モデルが受け付ける長さ、解像度、フレームサイズ、アスペクト比が一覧表示されます。テキストから動画のモデルでは、警告も表示されます。各オプションにはAtlas Cloud自身の名前と説明が使われ、最初は**Model default**(モデルのデフォルト)で、デフォルト値が括弧内に表示されます。**Model default**のままのオプションは送信されません。変更すると、**Test video**を含め、このモデルで作るすべての動画にその値が送られます。LoRAなどのリストやオブジェクトの入力には、JSONを使います。

選択内容はモデルごとに保存されます。**Reset model options**(モデルオプションをリセット)は、現在のモデルの選択内容を消去します。変更を保持するには、**Save**(保存)をクリックします。保存済みのオプションがモデルに合わなくなった場合、Marinaraはそのオプションを送信せず、ログ行にその名前を記録します。

<a id="kling-models"></a>

### Klingのモデル

**Kling**では、Kling自身のAPIを通じて、自分のAPIキーでクリップを作ります。キーは[kling.ai/dev/api-key](https://kling.ai/dev/api-key)で作成してください。アクセスキーとシークレットキーを組み合わせた以前の形式のキーは使えません。

KlingのAPIの料金は、[Klingの料金ページ](https://kling.ai/dev/pricing)で前もって購入したユニットで支払います。Klingアプリのサブスクリプションに、ユニットは含まれません。

| モデル | 長さ | 解像度 | 画像 |
| --- | --- | --- | --- |
| `kling-4.5-preview` | 3秒から45秒 | 480p、1080p | 最初と最後のフレーム |
| `kling-4.0` | 3秒から30秒 | 720p、1080p | 最初と最後のフレーム |
| `kling-4.0-flash` | 3秒から20秒 | 720p | 最初のフレーム |
| `kling-3.0-turbo` | 3秒から15秒 | 720p、1080p | 最初のフレーム |

- 設定した長さや解像度にモデルが対応していない場合、Marinaraは、モデルが対応する中で最も近いものを使います。
- 画像から始まるクリップは、その画像のアスペクト比のままになります。アスペクト比の設定は、画像を使わないクリップのためのものです。
- `kling-3.0-turbo`が読み取るプロンプトは2,500文字までです。それより長いプロンプトは、Marinaraが短くします。
- **Connect**(接続)と、アカウントの**⋯**メニューにある**Test**(テスト)は、APIキーを確認します。料金はかかりません。**Test video**(動画をテスト)はクリップを作り、ユニットを消費します。

## Game assetsで動画を作る

Game modeには、シーン動画を作る2つ目の場所として**Game assets**(ゲームアセット)があります。チャットの右上付近にあるフォルダーボタンをクリックしてください。コンピューターではウィンドウ、スマートフォンでは画面幅いっぱいのパネルとして開きます。Chat settingsに移した場合は、そこの**Game assets**セクションを開いてください。

1. **Game assets**を開きます。
2. **Generate video**(「Generate a scene video from the latest illustration」)をクリックします。
3. 完成すると、いちばん新しいクリップがそこで再生されます。

**Generate video**は、**Enable scene videos**がオンのときに表示されます。シーンのイラストと動画モデル(ゲーム独自のもの、またはデフォルトの**Video**モデル)がそろうまで押せません。Galleryでは、「Choose a video generation connection in Game settings first.」(ゲームの動画モデルを選ぶか、デフォルトを設定してください)や、「Generate a scene illustration before generating a scene video.」と表示されることがあります。クリップの生成に失敗すると、パネルに「Scene video generation failed.」と表示されます。もう一度試し、それでも失敗が続く場合はキーを確認してください。

## チャットで使う動画モデルを選ぶ

動画モデルは、チャットごとに**Illustrator**カードの**Chat settings → Agents → Illustrator → Scene videos**(チャット設定 → エージェント → Illustrator → シーン動画)で選びます。

- **Roleplay**: **Scene videos**(「Generate manual MP4 scene videos from gallery images」)の操作は、動画モデルの一覧の1つだけです。
- **Game mode**: まず**Enable scene videos**(シーン動画を有効にする)をオンにします。新しいゲームではオフです。オンにすると、その下に操作の多い**Scene videos**(「Generate MP4 scene videos from game illustrations」)が表示されます。動画モデルの一覧でモデルを選びます。**Game video prompt**は、画像をどう動かすかを決めるテンプレートです。組み込みのデフォルトは**Cinematic scene video**です。その文章を変えるには、**Settings → Images & video → Prompt overrides → Video prompt templates**で**Game video**を編集します。

**Game video prompt**は、Game modeでGalleryとGame assetsから手動で作る動画に適用されます。RoleplayのGalleryのアニメーションでは、代わりに**Roleplay gallery animation director**を使います。Storyboardエージェントは、独自のデフォルトの**Storyboard video prompt**を持ちます。チャットごとに、**Chat settings → Agents → Storyboards**(チャット設定 → エージェント → 絵コンテ)で上書きできます。リセットすると、Storyboardエージェントのデフォルトに戻ります。

Game modeのチャットを作成するとき、**Illustrator**をオンにすると、設定ウィザードの**Features**ステップに動画モデルの選択欄が表示されます。

## 動画生成の設定

動画のデフォルトの一部は、アプリ全体の設定です。**Settings → Images & video**(設定 → 画像と動画)を開き、**Video generation**(「Set default clip lengths for Game, Gallery, and Calls」)を探します。

- **Default scene video length**(シーン動画のデフォルトの長さ): 選んだ動画モデルに独自の長さがない場合にだけ使われます。デフォルトは10秒です。範囲は1から60です。
- 同じタブの**Prompt overrides**(プロンプトの上書き)セクションにある**Video prompt templates**(動画プロンプトのテンプレート): 繰り返し使う動画プロンプトを編集します。**Roleplay gallery animation director**は、RoleplayのGalleryのクリップを作る前にPrompt modelへ送る指示を決めます。その`${durationSeconds}`変数は、クリップの長さに置き換わります。
- **Max videos per reply**(返信ごとの動画数): Conversationのキャラクターが1返信で送れる動画メッセージの数と、IllustratorがRoleplayの1返信に追加するクリップの数です。デフォルトは3です。範囲は1から10です。Conversationの各キャラクターが送るのは最大1本です。この上限は、グループチャットや複数の動画をまとめて頼むときに関係します。値を増やすと、より多くのキャラクターがクリップを送れます。値を下げると、リクエストを節約できます。上限を超えるクリップはスキップされます。`/video`とGalleryの**Video**ボタンは、数に含まれません。
- **Animated expression length**は、アニメーションする立ち絵スプライトの設定です。[アニメーション表情](animated-expressions.md)を参照してください。

## 絵コンテ

ダウンロードできるStoryboard agentは、シーンを順番のあるキーフレーム画像にし、動画モデルで動かすこともできます。[Storyboardエージェントガイド](../game/storyboard.md)を参照してください。ComfyUIでのLTX 2.3ワークフローについては、[Game modeでのLTX 2.3 Storyboard](ltx-2-3-storyboards.md)を参照してください。

## トラブルシューティング

### 「Choose a video generation connection」と表示される

チャットに動画モデルがなく、デフォルトもありません。**Chat settings → Agents → Illustrator → Scene videos**(チャット設定 → エージェント → Illustrator → シーン動画)を開いて選ぶか、[デフォルトを設定](#make-it-the-default-video-model)してください。Game modeでは、先にそこで**Enable scene videos**をオンにします。一覧が空の場合は、**Connections**(接続)で追加します。

### 「Generate a scene illustration before generating a scene video」と表示される

Game modeの**Video**ボタンには、シーンのイラストが必要です。**Illustrate**で作るか、手持ちの画像で**Animate illustration**をクリックしてください。Roleplayでは、開始フレームを選んでいなければ、物語だけからクリップを作れます。

### 動画の生成に時間がかかる

これは正常です。Google、xAI、OpenRouter、NanoGPT、Atlas Cloud、Seedance、Klingはいずれも処理を開始し、Marinaraがその完了を待ちます。1本に数分かかることがあります。

### Seedanceが参照画像を読み取れない

Seedanceには、画像への公開リンクが必要です。ローカルサーバーの場合は、Seedanceのモデルで**Upload Seedance reference frames temporarily**(Seedanceの参照フレームを一時的にアップロードする)をオンにします。[Seedanceの参照フレーム](#seedance-reference-frames)を参照してください。

### Klingがクリップの生成を拒否する

メッセージの最初には通常、わかりやすい言葉で理由が書かれ、その後にKling自身のメッセージが続きます。ユニットを使い切ったか、ユニットの期限が切れている場合は、[Klingの料金ページ](https://kling.ai/dev/pricing)で買い足してください。画像が拒否された場合は、縦横それぞれ300ピクセル以上の画像を使ってください。

### 動画のリクエストが失敗し続ける

アカウントに有効なAPIキーが設定されていること、動画機能が使えることを確かめてください。**Connections**(接続)でアカウントを開き、キーとモデルを確認します。サーバーのタイムアウトについては、[サーバー設定リファレンス](../CONFIGURATION.md)を参照してください。

## 関連ガイド

- [アニメーション表情](animated-expressions.md)
- [Storyboardエージェントガイド](../game/storyboard.md)
- [Game modeのLTX 2.3絵コンテ](ltx-2-3-storyboards.md)
- [対応しているAIプロバイダー](../connections/providers-reference.md)
- [サーバー設定リファレンス](../CONFIGURATION.md)
