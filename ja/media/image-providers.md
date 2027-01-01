# 画像生成プロバイダーと設定

画像生成は、シーンの挿絵、自撮り写真、シーン背景、そして生成されるアバター、ポートレート、スプライトを支える機能です。このガイドでは、画像サービスを追加する方法と、各サービスに必要なものを説明します。画像モデルが1つ動けば、アプリ内のすべての画像機能がそれを使えます。

<a id="add-an-image-service"></a>

## 画像サービスを追加する

APIキーとは、サービスが発行する秘密のコードで、Marinaraが自分のアカウントを使えるようにするものです。各サービスのWebアドレスはMarinaraが自動で入力するので、自分で入力することはほとんどありません。

1. 上部バーの**Connections**(接続)をクリックし、**Add**(追加)をクリックします。**Add account**(アカウントの追加)ウィンドウが開きます。
2. サービスを探します。絞り込み用の**Image**(画像)をクリックするか、**Search providers**(プロバイダーを検索)に入力します。
3. **API key**(APIキー)欄にキーを貼り付けます。無料サービスとローカルサービスにはキーは不要です。自分で動かしているサーバーの場合は、アドレスの欄に入力します。
4. **Connect**(接続)をクリックします。Marinaraがアカウントをテストします。
5. **Found in … — use it for:**の下で**Images**にチェックを入れます。サービスがモデル一覧を提供しない場合は、行にモデルIDを入力します。**Done**(完了)をクリックします。
6. 画像モデルを開き、**Test image**(画像をテスト)をクリックします。Marinaraが小さなテスト画像を作ります。
7. 手順5で**Images**にチェックを入れると、**Connections**パネルの**Jobs**(役割)タブで**Images**も設定されます。後から変更するには、そこで**Images**をクリックします。

アカウントに別の画像モデルを追加するには、そのアカウントの**⋯**メニューを開き、**Add model**(モデルを追加)をクリックします。ウィンドウ全体については[AIプロバイダーへの接続](../connections/connecting-to-a-provider.md)を参照してください。

うまくいかなかった場合: キーかアドレスが間違っていると、**Test image**は失敗します。まずその両方を確認してください。アカウントの**⋯**メニューにある**Test**(テスト)は、Marinaraがサービスに到達できるかどうかだけを確認します。**Test image**は実際に画像を作るので、クレジットを消費することがあります。

## チャットで画像を作る

画像モデルを**Images**(画像)の役割に設定したら、チャットで画像を依頼します。

1. RoleplayのチャットにIllustratorエージェントを追加します。[Illustratorエージェント](illustrator-agent.md)を参照してください。
2. **Chat settings**(チャット設定)を開き、**Gallery**(ギャラリー)を展開して、**Illustrate**(イラストを生成)をクリックします。
3. **Generating...**の表示が終わるまで待ちます。画像がGalleryに表示されます。

Roleplayのチャットでは、`/illustrate`コマンドも使えます。[スラッシュコマンド](../chats/slash-commands.md)を参照してください。

## サービスの選び方

各サービスのアドレスはMarinaraが自動で入力します。クラウドサービスにはアカウントが必要で、ほとんどはAPIキーも必要です。無料サービスにキーは要りません。ローカルサービスは、自分のコンピューターで画像生成ソフトを動かします。

**いちばん手軽な始め方:** **Pollinations**を選びます。無料で、アカウントもキーも要りません。もっと良い画像がほしくなったら、あとでより高性能なサービスを選んでください。

| サービス | APIキー | 動作場所 |
| --- | --- | --- |
| OpenAI | 必要 | クラウド |
| OpenAI (ChatGPT) | 不要、`codex login`を使用 | クラウド |
| Arli AI | 必要 | クラウド |
| NovelAI | 必要 | クラウド |
| OpenRouter | 必要 | クラウド |
| xAI / Grok | 必要 | クラウド |
| Venice.ai | 必要 | クラウド |
| Z.AI | 必要 | クラウド |
| Atlas Cloud | 必要 | クラウド |
| fal.ai | 必要 | クラウド |
| SpicyAPI | 必要 | クラウド |
| NanoGPT | 必要 | クラウド |
| Block Entropy | 必要 | クラウド |
| RunPod Serverless (ComfyUI) | 必要 | クラウド |
| Pollinations | 不要 | 無料クラウド |
| Stable Horde | 任意 | 無料クラウド |
| SD Web UI (AUTOMATIC1111 / Forge) | 不要 | ローカル |
| ComfyUI | 不要 | ローカル |
| SwarmUI | 任意 | ローカル |
| Draw Things | 不要 | ローカル |

**Stability AI**は2026年12月10日に画像サービスを終了し、**Together AI**は2027年1月4日に画像サービスを終了します。**Add account**では、どちらも画像用としては選べなくなりました。追加済みのアカウントでは、エディターと**Test**(テスト)に終了日が表示されます。その日を過ぎると画像を作れなくなるため、別のサービスを選んでください。これらのサービスと同じ方式で動く自前のサーバーは、引き続き使えます。

設定の簡単なサービスについての補足です。

- **OpenAI**: GPT Imageのモデルを利用できます。ループするGIFを作れるのはGPT Image 2.6だけです。[GPT Image 2.6](#gpt-image-26)を参照してください。
- **OpenRouter**: 1つのアカウントで多くの画像モデルを使えます。Marinaraは、各モデルが受け付ける内容をOpenRouter自身の一覧から読み取り、サイズとアスペクト比、そしてモデルが受け付ける枚数までの参照画像を送ります。**Custom parameters**(カスタムパラメーター)を設定したモデルでは、以前と同じリクエスト形式を使うため、設定したパラメーターはそのまま使えます。ただし、背景が透明な画像だけは新しい形式を使います。
- **xAI / Grok**: Grok Imagineを使います。
- **NanoGPT**: 複数のサービスをまとめるアグリゲーターなので、NanoGPTのモデル一覧から選んでください。Marinaraは、NanoGPTが各モデルについて示しているサイズをそのモデルに送ります。たとえば`1344x768`ではなく、`1.5k`とアスペクト比を送ります。参照画像も、モデルが受け付ける枚数だけ送ります。モデルがネガティブプロンプトを拒否した場合、Marinaraはネガティブプロンプトなしで画像を描き、サーバーに警告を記録します。
- **Pollinations**: 画像生成をいちばん手早く試せます。アカウントは不要です。
- **Stable Horde**: 有志のコンピューターを集めたクラウドソーシング型のネットワークです。無料のキーを取得すると、順番待ちの優先度が上がります。
- **SD Web UI**と**Draw Things**: ソフトウェアは、アプリケーションインターフェイスをオンにした状態で起動してください。MarinaraはDraw ThingsをAUTOMATIC1111のサーバーと同じように扱います(このアプリはmacOSまたはiOSで動きます)。
- **Block Entropy**: MarinaraにはBlock Entropy専用の処理がないため、OpenAI互換のリクエストを送ります。互換性は確認されていません。本格的に使う前に**Test image**(画像をテスト)で試してください。

**OpenAI**、**xAI / Grok**、**OpenAI-compatible**(OpenAI互換)のアカウントで自分でアドレスを入力するときは、サービスのドキュメントに書かれているアドレスを入力します。Marinaraは末尾に`/images/generations`を追加し、参照画像を送るときは`/images/edits`を追加します。`?api-version=…`のようなクエリーはそのまま残します。`https://example.com`のようにパスのないアドレスには、`/v1/images/generations`が付きます。すでに`/images/generations`か`/images/edits`で終わるアドレスはそのまま使い、必要に応じて末尾の部分をこの2つのあいだで切り替えます。例外が2つあります。`https://nano-gpt.com/api/v1`のようなNanoGPTのアドレスはNanoGPTの`/v1/images/generations`に送られ、**OpenAI-compatible**のアカウントで使うGeminiの画像モデルは、代わりにそのアドレスの`/chat/completions`に送られます。

## 特別な設定が必要なサービス

### GPT Image 2.6

GPT Image 2.6は**OpenAI**のアカウントで動きます。**GPT Image 2.6 Flare**は速いほうのモデルです。**GPT Image 2.6 Sunburst**は品質がより高く、編集を重ねてもより安定します。どちらもGPT Image 2.5と同じサイズと透過背景に対応し、**Image quality**(画質)は**Max**(最大)まで上げられます。

このモデルは、描く前に画像ごとに計画を立てます。計画を減らすには、画像モデルの**Custom parameters**(カスタムパラメーター)に`{"complexity": "low"}`または`{"complexity": "medium"}`を追加してください。デフォルトは`high`です。complexityが高いほど時間がかかることがあり、編集では頼んだ以上に変更されることがあります。

GPT Image 2.6は、短いループGIFも作れます。MarinaraがGIFを依頼するのは、機能やダウンロードしたエージェントがGIFを提供している場合だけです。

| 制限 | 値 |
| --- | --- |
| アカウント | APIキーを使う**OpenAI** |
| モデル | GPT Image 2.6 FlareまたはSunburst |
| フレーム数 | 2から12枚、デフォルトは9枚 |
| フレームの長さ | 20から2000 ms、デフォルトは200 ms |
| フレームサイズ | 約0.66 MP: 正方形なら816x816、縦長なら608x1088 |
| 送る画像 | なし。GIFはプロンプトだけから描かれます |
| 透過背景 | 非対応 |

OpenAIはもっと多くのフレームを認めていますが、1つのGIFに使えるピクセル数を公開していないため、Marinaraは小さなフレーム12枚までにとどめます。**OpenAI (ChatGPT)**、**OpenRouter**、**NanoGPT**、その他のサービスはGIFを作れません。Marinaraはこうしたリクエストを何も送らないうちに拒否するので、料金はかかりません。Marinaraは**OpenAI-compatible**(OpenAI互換)のアカウントにも、OpenAIと同じ方法でGIFのリクエストを送ります。

失敗したGIFが静止画に置き換えられることはありません。サービスが静止画を返した場合、リクエストは失敗します。**Images**(画像)の役割の**If it fails**(失敗したとき)のモデルは、GIFを作れる場合にだけ試されます。

> **Warning:** OpenAIはGIFの料金を公開していません。GIF 1つで画像数枚分の料金がかかるものと考えてください。代わりに静止画が返ってきた場合も、その分の料金がかかります。

### OpenAI (ChatGPT)

このサービスはAPIキーの代わりにChatGPTのプランを使うので、画像生成にOpenAIのAPIクレジットは要りません。

1. Marinaraが動いているコンピューターにCodex CLIをインストールし、`codex login`を一度だけ実行します。ChatGPTのチャット用アカウントが使うのと同じサインインです。[Claude、ChatGPT、Grokのサブスクリプション接続](../connections/subscription-clis.md#openai-chatgpt)を参照してください。
2. **OpenAI (ChatGPT)**を選びます。キーやアドレスを入力する必要はありません。モデルには、Codexが画像に使う`gpt-image-2`をMarinaraが自動で入力します。

アカウントの**⋯**メニューにある**Test**(テスト)は、MarinaraがCodexのログイン情報を読み取れるかどうかだけを確認します。**Test image**(画像をテスト)は実際に画像を作るので、ChatGPTの画像生成の利用上限にカウントされます。GPT Image 2.6のモデルIDを指定しても、このサービスではGIFを作れません。参照画像がある場合、Marinaraは最大16枚の参照画像を付けて編集リクエストを送ります。ChatGPTは異なるピクセルサイズで画像を返すことがあるため、Marinaraは希望するアスペクト比をプロンプトにも明記します。このサービスはOpenAIの公開APIではなく、Codexが使うChatGPTの画像エンドポイントを使うため、OpenAIによって予告なく変更される可能性があります。

### Arli AI

ホスト型のStable Diffusionモデルを動かします。モデルの指定が必須なので、使いたいArli AIの画像モデルの名前を入力してください。**Local image defaults**(ローカル画像のデフォルト設定)では、SD Web UIと同じ欄を使います([Local Image Defaults](#local-image-defaults-per-connection)を参照)。参照画像は、1枚目が元画像として使われます。このサービスは画像専用です。Arli AIのチャットモデルについては、[対応しているAIプロバイダー](../connections/providers-reference.md#arli-ai)を参照してください。

### NovelAI

NovelAIはアニメ調のイラストを得意とします。V4、V4.5、V5のモデルでは、絵コンテ、Illustratorのシーン、Professor Mariの画像に対して、Marinaraが画面に登場するキャラクターごとに1つずつ、1人だけの場合も含めて、キャラクターごとのプロンプトをNovelAI標準の形式で送ります。プロンプトに位置が付くのは、シーンの配置がはっきりしている場合だけで、そうでない場合はNovelAIがキャラクターを配置します。精密な参照画像は、V4.5とV5のモデルで動作します。

`nai-diffusion-5-full-medium`は、NovelAIの処理の度合い(effort)をMediumにしたV5 Fullです。このモデルでは、ステップ数、サンプラー、ノイズスケジュール、ガイダンスの再スケールをNovelAIが決め、除外したい内容(undesired content)の指定も受け付けません。そのため、Marinaraはこれらに設定した値とネガティブプロンプトを送りません。

### Venice.ai

MarinaraはVenice独自の画像エンドポイントを使い、Veniceの任意設定であるセーフモードのぼかしをオフにして、指定されたサイズを各モデルのサイズ形式に変換します。それでも、Venice自身のポリシーやモデルの制限によってリクエストが拒否されることはあります。

### Z.AI

Z.AIの一般向けAPIキーを使ってください。GLM Coding Planのキーと`/api/coding/paas/v4`のアドレスは、画像生成には使えません。**GLM-Image**か**CogView 4**を選びます。Marinaraはアスペクト比をモデルが対応するサイズに変換し、一時的な結果をローカルストレージにダウンロードします。text-to-image専用で、参照画像は送りません。

### Atlas Cloud

MarinaraはAtlas Cloudの最新のtext-to-imageとimage-to-imageのカタログを読み込みます。読み込めない場合は、初期リスト(Nano Banana、Gemini Flash Image、FLUX 1.1 Pro)を表示します。正確なモデルIDは、いつでも直接入力できます。ジョブは非同期で実行されるため、Marinaraはジョブを開始し、画像ができあがるまで状態を問い合わせます。Marinaraはリクエストごとに、モデルが公開している入力項目の一覧を読み込み、アスペクト比、解像度、参照画像を、そのモデルが受け付ける形で送ります。参照画像は、編集、image-to-image、reference-to-image、Kontextのモデルに送られます。Nano Banana 3やFLUX 3.1で参照画像を使うには、`/edit`で終わるモデルIDを選んでください。

### fal.ai

[fal.ai](https://fal.ai/dashboard/keys)でAPIキーを作成します。初期リストにはFLUX.1、FLUX 3.1、Nano Banana 3、Muse Image 2があります。入力と出力の形式が対応している、別のtext-to-imageエンドポイントIDも入力できます。アカウントの**⋯**メニューにある**Test**(テスト)は設定だけを確認します。**Test image**(画像をテスト)は実際にリクエストを送り、fal.aiのクレジットを消費します。

Marinaraはプロンプトとサイズを送り、最初に返された画像をダウンロードします。ネガティブプロンプトはテキストとして追加されます。`seed`、`num_inference_steps`、`image_size`などのモデルのオプションには、**Custom parameters**(カスタムパラメーター)を使ってください。同期式のtext-to-imageリクエストを使い、参照画像は送らず、中断したジョブは再開しません。モデルの[APIリファレンス](https://fal.ai/models/fal-ai/flux/schnell/api)を参照してください。

### SpicyAPI

[SpicyAPIのコンソール](https://spicyapi.ai/console/keys)でキーを作成し、**SpicyAPI**を選びます。モデルには`alibaba/z-image-spicy-pro/text-to-image`をMarinaraが自動で入力します。`bytedance/seedream-5.0-pro/text-to-image`のように、別のIDを入力することもできます。アカウントの**⋯**メニューにある**Test**(テスト)はモデル一覧を読み取るだけなので、費用はかかりません。**Test image**(画像をテスト)は実際に画像を作り、残高を消費します。

**SpicyAPI**のサービスを選んでください。**OpenAI**や、SpicyAPIのアドレスを入れたOpenAI互換のアカウントは使わないでください。SpicyAPIのOpenAI形式のアドレスは、テキストしか扱いません。

モデルごとに受け付ける設定が異なります。Marinaraは、モデルが受け付ける設定をSpicyAPIに問い合わせてそれだけを送り、モデルが用意している形式のうち最も近いもの(アスペクト比、幅と高さ、固定サイズ)を使います。ネガティブプロンプトの欄がないモデルでは、ネガティブプロンプトをプロンプトの末尾に追加します。`seed`、`resolution`、`loras`などのその他のオプションには、**Custom parameters**(カスタムパラメーター)を使ってください。

画像は1枚ずつタスクとして処理されます。Marinaraは完了を待ち、1分ほどたったら状態を確認し直してから、結果をダウンロードします。接続が切れた場合は、新しいタスクに料金を払うのではなく、同じタスクを引き継ぎます。編集モデル(IDが`/edit`で終わるもの)には参照画像が送られます。SpicyAPIが受け付けるのは1枚あたり1 MBまで、1リクエストあたり2 MBまでなので、Marinaraは大きい画像を縮小し、収まらない分の画像は送りません。

### SwarmUI

SwarmUIは、ComfyUIの処理を独自のキューに振り分けられます。アカウントのないローカルサーバーなら、キーは不要です。サーバーでアカウントが必要な場合は、**API key**(APIキー)にSwarm Auth tokenを貼り付けます。モデル一覧には、SwarmUIサーバーにあるモデルが表示されます。

**ComfyUI workflow (optional)**(ComfyUIワークフロー、任意)欄は空のままでかまいません。空のままにするとSwarmUI自身の画像設定を使います。ワークフローを貼り付けることもできます(後述)。各画像をSwarmUIの出力フォルダーにも残すには、**Local image defaults**(ローカル画像のデフォルト設定)で**Save images in SwarmUI**(SwarmUIに画像を保存)をオンにします。どちらの場合も、Marinaraは自分用のコピーを保存します。

### ネットワーク上のローカルサービス

`localhost`は、Marinaraが動いているコンピューターを指します。そのコンピューター上のローカル画像サーバーなら、追加の設定なしで使えます。サーバーがネットワーク上の別のコンピューターで動いている場合は、そのコンピューターのアドレスを使います。そこで**OpenAI-compatible**の画像サーバーを動かしている場合は、サーバーの設定でローカルネットワークのアドレスも許可してください。[サーバー設定リファレンス](../CONFIGURATION.md)を参照してください。

サービスが画像データではなくURLを返す場合、Marinaraは通常の外部リクエストの確認を通して、公開CDNのURLをダウンロードします。結果のURLがプライベートアドレスやループバックの場合は、スキーム、ホスト名、ポートが設定済みの画像サービスと完全に一致するときだけ受け入れます。そのオリジンからのリダイレクトで、別のローカルサービスへ飛ぶことはできません。ローカルのプロキシが結果を別のプライベートオリジンに保存している場合は、画像APIと同じオリジンからそれらのファイルを配信するようにしてください。

## 既存の画像を編集する

ギャラリーで画像を開き、**Regenerate image**(画像を再生成)を選びます。アバターの場合は、キャラクターやペルソナのエディターの**Basics**セクションで**Edit**(編集)をクリックします。画像モデルを選んでから、**Edit image**(画像を編集)を選びます。使える操作は、選んだサービスによって変わります。

| サービス | 画像全体の編集 | マスクを描いた編集 |
| --- | --- | --- |
| NovelAI独自のサービス | 対応 | 対応 |
| SD Web UI (AUTOMATIC1111 / Forge) | 対応 | 対応 |
| Draw Things | 対応 | 非対応 |

プロンプトと**Strength**(強度)を変えてから、**Apply edit**(編集を適用)を選びます。マスクのツールが使える場合は、描き直す範囲を塗ってから**Inpaint image**(画像をインペイント)を選びます。**Noise**(ノイズ)と**Reuse original seed**(元のシードを再使用)は、NovelAI独自のサービスでのみ使えます。ほかのサービスでも、プロンプトを変えた通常の再生成はできます。

編集では、表示されている画像を元のキャンバスとして使います。マスクに対応していないサービスに切り替えると、描いたマスクは消えます。アバターの編集は、**Use as avatar**(アバターとして使用)を選ぶまでプレビューのままです。

## ComfyUIのワークフローJSONとRunPod

**ComfyUI**、**SwarmUI**、**RunPod Serverless (ComfyUI)**では、**ComfyUI workflow (optional)**(ComfyUIワークフロー、任意)または**(required)**(必須)の欄が表示されます。ComfyUIのバージョンに応じて、**Save (API Format)**、**Export (API)**、**Export to API**のいずれかで書き出したワークフローJSONを貼り付けます。この欄はComfyUIとSwarmUIでは任意、RunPodでは必須です。RunPodには、APIキーとしてのRunPodのAPIトークン、**RunPod endpoint ID**(RunPodのエンドポイントID)、そしてワークフローが必要です。

Marinaraに値を入れてほしい位置に、ワークフロー内で次のテキストマーカーを書いておきます。

- `%prompt%`と`%negative_prompt%`はプロンプトに使います。
- `%width%`、`%height%`、`%seed%`はサイズとシードに使います。
- `%model%`、`%steps%`、`%cfg%`、`%sampler%`、`%scheduler%`、`%denoise%`は生成設定に使います。
- `%reference_image%`と`%reference_image_01%`から`%reference_image_04%`までは、参照画像のデータに使います。
- `%reference_image_name%`と`%reference_image_name_01%`から`%reference_image_name_04%`までは、参照画像をアップロードし、ComfyUIのLoadImageノード用にそのファイル名を入れます。

中でも重要なのは`%prompt%`です。これがないと、エディターが警告します。ComfyUIでは、欄が空のときは組み込みのデフォルトワークフローを使います。SwarmUIでは、SwarmUI自身の設定を使います。RunPodにはデフォルトがないので、ワークフローが必須です。3つとも、base64の生データの参照画像を最大4枚まで受け付けます。ファイル名でアップロードするプレースホルダーは、ComfyUIとRunPodで使えますが、SwarmUIでは使えません。

エクスポートの詳しい手順、例、引用符のルール、参照画像、キャラクターごとのワークフロー、ネットワークからのアクセス、トラブルシューティングについては、[ComfyUIワークフローの設定](comfyui.md)を参照してください。

<a id="local-image-defaults-per-connection"></a>

## 接続ごとのLocal Image Defaults

**SD Web UI (AUTOMATIC1111 / Forge)**、**ComfyUI**、**NovelAI**、**Draw Things**、**Arli AI**、**SwarmUI**、**RunPod Serverless (ComfyUI)**の画像モデルには、**Local image defaults**(ローカル画像のデフォルト設定)パネルが表示されます。Draw ThingsとArli AIにはSD Web UIの欄が、SwarmUIとRunPodにはComfyUIの欄が表示されます。これらの設定は、このモデルで画像を作るときにだけ適用されます。**Reset**(リセット)で組み込みの値に戻せます。

どのサービスにも**シード**欄があります。-1にすると、画像ごとにランダムなシードを使います。ほかの数値を入れると、毎回そのシードを使います。そのほかの欄はサービスによって異なります。

| サービス | 欄 | デフォルト |
| --- | --- | --- |
| AUTOMATIC1111 / Forge | Steps | 20 |
| AUTOMATIC1111 / Forge | CFG scale | 7 |
| AUTOMATIC1111 / Forge | Sampler | Euler a |
| AUTOMATIC1111 / Forge | Img2img denoise | 0.6 |
| ComfyUI | Steps | 20 |
| ComfyUI | CFG scale | 7 |
| ComfyUI | Sampler | euler_ancestral |
| ComfyUI | Scheduler | normal |
| ComfyUI | Denoise | 1 |
| NovelAI | Steps | 自動 |
| NovelAI | Prompt guidance | 自動 |
| NovelAI | Sampler | k_euler_ancestral |
| NovelAI | Noise schedule | karras |

どのサービスにも**Prompt prefix**と**Negative prefix**の欄もあります。ここに入れたテキストは、このモデルで送るすべてのプロンプトの先頭に追加されます。AUTOMATIC1111 / ForgeとComfyUIには**Clip skip**欄があります。AUTOMATIC1111 / Forgeにはさらに**Restore faces**トグルがあります。ComfyUIには、参照画像がないときに極小のプレースホルダー画像をアップロードするトグルがあります。これは、参照画像のプレースホルダーを含むカスタムワークフローでだけ意味を持ちます。NovelAIには**Guidance rescale**と**UC preset**があります。

NovelAIの**Steps**と**Prompt guidance**はデフォルトでは空欄で、これは**Automatic**(自動)を意味します。Marinaraは、そのモデルに対するNovelAI自身のデフォルト値を送ります。この値は空欄の中に表示されます。ステップ数は23、ガイダンスはV5で7、V4.5で5、V4で5.5です。自分の値を使うには、数値を入力します。自動に戻すには、欄を空にします。

NovelAIには、デフォルトでオフの**Background dataset for backgrounds**(背景に背景データセットを使う)もあります。オンにすると、V4.5とV5のモデルでは、背景画像(キャラクターやペルソナのGalleryの背景、チャットやIllustratorのシーン背景、チャットのギャラリーの場所の画像、ゲームの背景)のプロンプトの先頭に、NovelAIの`background dataset`タグが追加されます。NovelAIの背景データセットは写真風の画像になりやすいため、アニメ調のチャットに背景を合わせたい場合は、オフのままにしてください。

<a id="transparent-backgrounds"></a>

## 透過背景

スプライトやステッカー、絵文字のシートは、背景が透明な状態がいちばんきれいです。各画像モデルには、透明な背景を描けるかどうかを指定する**Transparent backgrounds**(透過背景)設定があります。

- **自動**はデフォルトで、Marinaraが把握しているモデルの対応状況を使います。OpenAI、OpenRouter、OpenAI (ChatGPT)のGPT Image 1、1.5、2.5、2.6と、NovelAI独自のサービスのNovelAI V5(FullまたはCurated)、さらにOpenRouterのNano Banana 3、Riverflow Pro 2.5以降、MAI Image 2.7、Seedream 5.0と5.5では**Automatic (supported)**(自動(対応))と表示されます。GPT Image 2を含むそれ以外のモデルでは**Automatic (not supported)**(自動(非対応))と表示されます。
- **対応**: モデルやワークフローが、実際に背景が透明な画像を返します。たとえば、保存前に背景を取り除くComfyUIのワークフローが該当します。
- **Not supported**(非対応): より良い方法を使えるモデルでも、常に単色の背景を使い、Marinaraが取り除きます。

モデルが透明な背景を描ける場合、スプライトやシートでは透明な背景を要求し、結果を描かれたまま保ちます。それ以外の場合は、単色のグリーン、マゼンタ、シアンのいずれかの背景を要求し、Marinaraが背景を取り除きます。どの設定でも、背景が透明な画像が返ってきた場合は、再び背景除去を行いません。対応モデルが透明でない背景の画像を返した場合は、描かれたまま残してスプライトの確認手順で印を付けます。そこで**背景除去を適用**を使うと背景を取り除けます。

NovelAIには、専用のタグ`transparent background, alpha transparency`を使って要求します。単色背景へのフォールバックは指定しません。タグを使うモデルは、それを描く対象として解釈してしまうためです。

透過用に独自のオプションを必要とするOpenAI互換サーバーには、**カスタムパラメーター**から、たとえば`"background": "transparent"`を渡せます。

## サービスごとに異なる参照画像への対応

参照画像とは、プロンプトと一緒に送る既存の画像で、新しい画像にキャラクターの顔や絵柄を引き継ぐためのものです。

| サービス | 参照画像 |
| --- | --- |
| OpenAI | 最大16枚、GPT Imageのモデルのみ。GIFの場合はなし |
| OpenAI (ChatGPT) | 最大16枚 |
| NovelAI | 最大16枚、V4.5とV5のモデルのみ |
| xAI / Grok | 最大3枚 |
| NanoGPT | 最大3枚、モデルの上限の範囲内。text-to-imageのモデルではなし |
| ComfyUI、RunPod Serverless (ComfyUI)、SwarmUI | 最大4枚、ワークフローのプレースホルダー経由 |
| Arli AI、SD Web UI、Draw Things | 1枚目のみ、image to imageとして使用 |
| Atlas Cloud | 画像を編集できるモデルのみ、モデルの上限まで |
| SpicyAPI | 編集モデルのみ、モデルの上限まで。収まるように縮小 |
| OpenRouter | OpenRouterがそのモデルについて示している上限まで |
| Venice.ai、Z.AI | text-to-imageでは非対応 |
| Pollinations、Stable Horde、fal.ai | 非対応 |

NovelAIの精密な参照画像は、`nai-diffusion-4-5-full`や`nai-diffusion-5-full`のようなV4.5とV5のモデルで動作します。それより古いモデルでは、Marinaraは参照画像なしで画像を生成し、サーバーに警告を記録します。V5にはスタイルの忠実度がないため、**Style fidelity (V4.5 only)**は無視されます。参照画像には、画像を生成するたびに1枚ごとに、NovelAI自身の料金として5 Anlasがかかります。

この料金に上限を設けるには、接続のNovelAI設定で**Reference pictures per image**(画像1枚あたりの参照画像数)を設定します。空欄のままなら無制限です。スタイルの参照画像も数に含まれます。チャットの画像(Illustrator、自撮り写真、Regenerate)の参照画像が上限を超えると、Marinaraはロアブックの画像、Mapsの場所の画像、衣装の画像の順に外し、キャラクター自身の画像を最も長く残します。Game modeやエージェントパッケージなど、同じ接続を使うほかの機能では、リストの先頭から上限までの画像を残し、残りを外します。0にすると参照画像をまったく送りません。

同じ設定にある**Reference strength**(参照画像の強さ)は、画像が参照画像にどれだけ忠実に従うかを決めます。V5では5まで上げられ、NovelAIによるとかなり高めの強さがうまくいくことが多いため、既定値は2です。キャラクターが本人らしく見えないときは上げてください。画像が参照画像のポーズや表情まで写してしまうときは下げてください。これは非常に高い値で起こります。V4.5の上限は1なので、それより大きい数値は1として扱われます。スタイルの参照画像を除くすべての参照画像に適用され、スタイルの参照画像には専用の**Style strength**(スタイルの強さ)があります。

V5では、チャットの画像(Illustrator、自撮り写真、Regenerate)で、それぞれの参照画像の用途をNovelAIに伝えます。アバター、Character sheet、変身の画像はキャラクターが誰かを示すため、**Prefer same outfit**(同じ衣装を優先)をオフにして送り、プロンプトの服装を優先します。着用中の衣装の画像ではオンにして、衣装を保ちます。ワードローブで**Only the outfit**(衣装のみ)と指定した画像は、NovelAIのOutfit referenceとして送り、顔ではなく服を取り込みます。プロンプトに1語か2語でも服装を記すと、よりうまく働きます。プロンプトに服装がない場合でも、NovelAIは参照画像から衣装をコピーします。場所とロアブックの画像は、通常の設定のまま送ります。

**Character references without their art style**(画風を含めずにキャラクターを参照)は、これらの画像をNovelAIのCharacter & StyleではなくCharacter referenceとして送ります。画像はキャラクターの特徴と服装を伝え、プロンプトのスタイルタグで画風を決められます。キャラクターのワードローブで衣装を生成するときに送るアバター画像や、Otome Hearthなどのエージェントパッケージが描くキャラクターも対象です。デフォルトはオフで、V5だけに適用されます。

<a id="use-another-model-for-pictures-with-references"></a>

## 参照画像があるときは別のモデルを使う

テキストだけから上手に描ける画像モデルもあれば、参照画像の顔や衣装を写し取れる画像モデルもあります。この2つは併用できます。一方のモデルが普段の画像を描き、参照画像がある画像はすべてもう一方のモデルに任せます。

始める前に、両方のモデルを追加しておきます。[画像サービスを追加する](#add-an-image-service)を参照してください。

1. **Connections**で、普段の画像を描く画像モデルを開きます。
2. **Connection for pictures with references**(参照画像があるときに使う接続)で、もう一方の画像モデルを選びます。
3. **Save**(保存)をクリックします。

これで、参照画像を付けて依頼する画像は、すべてもう一方のモデルが描きます。参照画像になるのは、アバターやキャラクターシート、衣装、ロアブックのエントリーや場所の画像、Professor Mariに変更を依頼した既存の画像です。もう一方のモデルは、自分の設定、**Image prompting instructions**(画像プロンプトの指示)、スタイルプロファイルを使います。チャットでスタイルプロファイルを選んでいる場合は、引き続きそちらが優先されます。Galleryには、画像を描いたモデルの名前が保存されます。参照画像のない画像は、これまでどおり最初のモデルが描きます。

うまくいかなかった場合: もう一方のモデルが参照画像を受け付けないときは、欄の下にその旨が1行で表示されます。その場合は、最初のモデルがすべての画像を描きます。**This connection**(この接続)を選んでいるときや、もう一方のモデルを削除した後も同じです。

次の場合は、この設定に従いません。

- **Regenerate image**は、画像を描いたモデルをそのまま使うか、そこで選んだモデルを使います。
- **Edit image**と**Inpaint image**は、そこで選んだモデルを使います。
- **Send avatar references**(アバターの参照を送信)がオフのときは、キャラクターシートが一緒に送られてもう一方のモデルが描く場合でも、プロンプトは最初のモデルの**Image prompting instructions**に沿って書かれます。
- ダウンロードしたエージェントの中には、画像を直接依頼するものがあります。その画像は、すべて最初のモデルが描きます。
- もう一方のモデル自身の**Connection for pictures with references**は無視されます。

<a id="queue-media-generation-requests"></a>

## 画像と動画のリクエストを順番に処理

**Queue image and video requests**(メディア生成リクエストを順番待ちにする)トグルは、**Settings → Images & video → Overall generations**(設定 → 画像と動画 → 生成全般)にあります。デフォルトはオンです。

オンのとき、Marinaraは画像のジョブを画像のアカウントごとに1件ずつ、動画のジョブを動画のアカウントごとに1件ずつ、別々のキューで送ります。同じアカウントでも、画像と動画は同時に処理できます。これは、画像や動画を求めるすべての機能に適用されます。対象は、Illustrator、トラッカー、コマンド、Gallery、Gameのアセット、Slurpのようなダウンロードしたエージェントです。アドレスとAPIキーが同じ2つのモデルは、キューを共有します。異なるアカウントは、引き続き同時に処理されます。NovelAIでは、ジョブの間に短い間隔も空けます。NovelAIが混雑していると応答した場合、Marinaraは待ってから、さらに2回まで再試行します。

同時に2件のリクエストを受け付けないサービスでは、オンのままにしてください。サービスが同時に多くのリクエストを処理でき、速さを優先したい場合だけオフにします。

## 関連ガイド

- [ComfyUIワークフローの設定](comfyui.md)
- [Illustratorエージェント](illustrator-agent.md)
- [画像スタイルプロファイル](style-profiles.md)
- [シーン背景とギャラリー](scene-backgrounds.md)
- [自撮り写真](../conversation/selfies.md)
- [対応しているAIプロバイダー](../connections/providers-reference.md)
