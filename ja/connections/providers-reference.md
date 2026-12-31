# 対応しているAIプロバイダー

このページは、Marinara Engineが接続できる主なサービスのリファレンスです。サービスごとに、APIキーの入手先、デフォルトのアドレス、知っておきたいクセをまとめています。アカウントを順を追って追加する方法は、先に[AIプロバイダーへの接続](connecting-to-a-provider.md)を読んでください。

サービスは、**Add account**(アカウントの追加)ウィンドウで選びます。1つのリストにまとまっており、**Search providers**(プロバイダーを検索)に入力するか、種類のチップ(**Text**(テキスト)、**Image**(画像)、**Video**(動画)、**Voice**(音声)、**Decision**(判定)、**Music**(音楽))をクリックすると、その種類を生成するサービスだけを表示できます。タイルには、以下に挙げる名前が表示されます。アドレスとは、Marinaraがリクエストを送る宛先のWebアドレスです。アカウントエディターでは**Address**(アドレス)、モデルエディターでは**Base URL**(ベースURL)と呼ばれます。既知のサービスなら、Marinaraが自動で入力します。変更するのは、プロキシや自分で動かしているサーバーを使う場合だけにしてください。

モデルは頻繁に入れ替わるため、このページには一覧を載せていません。接続すると、選択画面にモデルの一覧が読み込まれます。読み込み直すには、選択画面で**Refresh model list**(モデル一覧を更新)をクリックします。

## チャットサービス

これらのサービスはAPIキーを使います。ただし、3つのサブスクリプションサービスは、自分のコンピューター上でのサインインを使います。

| サービス | キーの入手先 |
| --- | --- |
| LinkAPI | `linkapi.ai` |
| OpenAI | `platform.openai.com/api-keys` |
| Anthropic | `console.anthropic.com/settings/keys` |
| Google Gemini | `aistudio.google.com/apikey` |
| Google Vertex AI | `cloud.google.com/vertex-ai/docs/authentication`(資格情報のガイド) |
| Mistral | `console.mistral.ai/api-keys` |
| Cohere | `dashboard.cohere.com/api-keys` |
| OpenRouter | `openrouter.ai/keys` |
| NanoGPT | `nano-gpt.com/api` |
| xAI / Grok | `console.x.ai` |
| Arli AI | `www.arliai.com/account` |
| Z.AI | `z.ai/manage-apikey/apikey-list` |
| DeepSeek | `platform.deepseek.com/api_keys` |
| AI Horde | `aihorde.net/register`(任意。[AI Horde](#ai-horde)を参照) |
| BeaverNet | `net.beaverai.org/account` |
| OpenAI-compatible、Claude (Subscription)、OpenAI (ChatGPT)、Grok CLI (Subscription) | キーのページはありません。下の注記を参照してください。 |

デフォルトのアドレスは次のとおりです。Marinaraが自動で入力します。

- LinkAPI: `https://linkapi.ai/v1`(独自のキーを使うOpenAI互換のゲートウェイ)
- OpenAI: `https://api.openai.com/v1`
- Anthropic: `https://api.anthropic.com/v1`
- Google Gemini: `https://generativelanguage.googleapis.com/v1beta`
- Google Vertex AI: `https://us-central1-aiplatform.googleapis.com/v1/projects/YOUR_PROJECT_ID/locations/us-central1`
- Mistral: `https://api.mistral.ai/v1`
- Cohere: `https://api.cohere.ai/compatibility/v1`
- OpenRouter: `https://openrouter.ai/api/v1`
- NanoGPT: `https://nano-gpt.com/api/v1`
- xAI / Grok: `https://api.x.ai/v1`
- Arli AI: `https://api.arliai.com/v1`
- Z.AI: `https://api.z.ai/api/paas/v4`
- DeepSeek: `https://api.deepseek.com/v1`
- AI Horde: `https://oai.aihorde.net/v1`
- BeaverNet: `https://net.beaverai.org/v1`
- OpenAI-compatibleとサブスクリプションサービス: なし。アドレスを自分で入力するか、アドレスが不要です。

キーのページのアドレスは、すべて`https://`で始まります。

3つのサブスクリプションサービスでは、**API key**(APIキー)欄とアドレス欄が表示されません。埋め込みにも対応していません。インストールとサインインの手順は[Claude、ChatGPT、Grokのサブスクリプション接続](subscription-clis.md)にあり、プランの使用量についてもそちらで説明しています。

アグリゲーターとは、1つのキーで多くの企業のモデルを利用できるサービスです。OpenRouterとNanoGPTはアグリゲーターです。ゲートウェイも同じ考え方のもので、自分で動かすか借りて使うプロキシを指します。

## サービスごとの注意点

### OpenAI

**OpenAI**はGPTシリーズのモデルを提供しています。GPT Imageの画像を使うには、**OpenAI**を追加し、同じアカウントで**Image**(画像)のモデルを選びます。同じキーで画像を作れるほかのサービスでも同様です。

### Anthropic

**Anthropic**はClaudeのモデルを提供しています。プロンプトキャッシュを使うと、サービスがプロンプトの冒頭部分を再利用できるため、長いチャットのコストを抑えられることがあります。モデルエディターの**Enable prompt caching**(プロンプトキャッシュを有効にする)でオンにします。**Anthropic**は埋め込みに対応していません([埋め込み](#embeddings)を参照)。

### Google GeminiとGoogle Vertex AI

**Google Gemini**は、Google AI Studio経由でGeminiのモデルを提供します。Googleの選択肢のうち、こちらのほうが手軽です。どちらのGoogleの選択肢でも、MarinaraはGoogleの調整可能なセーフティフィルターをオフにします。ただし、**Custom parameters**(カスタムパラメーター)で自分で設定したカテゴリーは除きます。児童の安全などに関するGoogleの基本的な保護は引き続き適用されます。

**Google Vertex AI**は、Google CloudのプロジェクトからGeminiを利用するもので、設定の手間が多くかかります。アドレスを編集し、`YOUR_PROJECT_ID`を自分のプロジェクトIDに置き換えてください。リージョンが`us-central1`でない場合は、そこも変更します。**API key**(APIキー)欄には次のいずれかを入力でき、どれを貼り付けたかはMarinaraが判別します。

1. サービスアカウントのJSONキー(Google Cloudが発行する、サービスアカウントを指定したファイル)。
2. OAuthのアクセストークン(たとえば`gcloud auth print-access-token`で取得したもの)。
3. Vertex APIキー。この種類のキーにはGoogleがモデルの一覧を提供しないため、モデルの選択画面にはMarinara独自の一覧が表示されます。

Googleのドキュメントに沿ったMarinaraのコード内の注記によると、**Gemini 4 Argon**、**Gemini 4 Carbon**、**Gemini 4 Neon**は`global`、`us`、`eu`のロケーションでのみ動作し、`us-central1`のような単一のリージョンでは動きません。いずれを使う場合も、アドレスを`https://aiplatform.googleapis.com/v1/projects/YOUR_PROJECT_ID/locations/global`に設定してください。ほかのロケーションではGoogleがエラーを返し、Marinaraがそのエラーを表示します。

### Cohere

**Cohere**はOpenAI互換のエンドポイントを使います。古いCohere v2のアドレスを貼り付けた場合は、Marinaraが互換エンドポイントに切り替えます。

### OpenRouter

**OpenRouter**はアグリゲーターで、モデルエディターに次の2つの項目が追加されます。

- **Preferred provider**(優先プロバイダー)は、転送先を名前で指定した1つのバックエンドに固定します。名前は、OpenRouterのモデルページに表示されているものと一致させる必要があります。自動で振り分ける場合は空のままにします。
- **Enable prompt caching**(プロンプトキャッシュを有効にする)は、次のメッセージでモデルが再利用できるプロンプトの部分に印を付け、長いチャットの費用を抑えます。OpenRouterアカウントに追加する各モデルでは、最初からオンになっています。どこに印を付けるかはモデルによって異なります。

| モデル | キャッシュする内容 | 保持時間 |
| --- | --- | --- |
| Claude | システムプロンプト、**Cache depth**(キャッシュの深さ)までのチャット履歴、最新のメッセージ | 5分、または**Extended token caching (1 hour)**(トークンキャッシュの延長(1時間))で1時間 |
| Qwen | システムプロンプトと**Cache depth**までのチャット履歴 | 5分 |
| Gemini | システムプロンプト | 5分 |
| GPT-5.6以降 | システムプロンプト、10メッセージごとの固定位置のうち**Cache depth**以上さかのぼった位置までのチャット履歴、最新のメッセージ | 30分 |
| 旧バージョンのGPT、DeepSeek、Grok、Kimiなど | スイッチのオンとオフにかかわらず、サービスが独自にキャッシュします | サービスが決定 |

Marinaraは、前のメッセージのキャッシュが残るように、各チャットで同じバックエンドを使い続けることもOpenRouterに求めます。これはスイッチがオフでも機能します。**Preferred provider**を設定すると、代わりにそのバックエンドに固定します。

OpenAI自身がGPT-5.6以降を実行する場合、チャット履歴はキャッシュされたままです。Google Vertexが実行する場合、新しいメッセージがキャッシュから読み込むのはシステムプロンプトだけで、プロンプト全体がキャッシュから読み込まれるのは、変更せずに再送信したプロンプトだけです。AzureやAmazon Bedrockなど、OpenRouterがGPTを振り分ける他のサービスはテストされていません。OpenRouterに最初にOpenAIを試させるには、モデルの**Preferred provider**を`openai`に設定してください。OpenAIがリクエストを受けられない場合、OpenRouterが別のサービスに送ることがあり、そのメッセージではチャット履歴をキャッシュなしで読み直します。

メッセージ間でプロンプトの先頭が変わらない場合に、キャッシュの節約効果が最も大きくなります。[プロンプトキャッシュに合わせたセクションの順序](../prompts/presets.md#order-sections-for-prompt-caching)を参照してください。

> **注:** キャッシュへの書き込みは通常の入力より費用がかかります。たとえばClaudeでは、5分のキャッシュで1.25倍、1時間のキャッシュで2倍です。読み取りは大幅に安くなります。OpenRouterの[プロンプトキャッシュガイド](https://openrouter.ai/docs/guides/best-practices/prompt-caching)を参照してください。

### NanoGPT

**NanoGPT**は、モデル一覧を内蔵していないアグリゲーターです。接続すると、アカウントで使えるモデルが選択画面に読み込まれます。選択画面はNanoGPTの詳細なカタログを読み、サブスクリプションの対象となるモデルに印を付けます。

| バッジ | 意味 |
| --- | --- |
| **Plan**(プラン) | サブスクリプションに含まれ、通常の消費率です。 |
| **Plan ×2**などのより高い率 | 含まれますが、トークン1個につき、割り当てをその倍数だけ消費します。 |
| **Paid**(有料)、または価格 | 含まれません。使用料は有料残高から差し引かれます。 |
| バッジなし | NanoGPTにそのモデルのサブスクリプション情報がありませんでした。 |

#### サブスクリプション使用量

NanoGPTのサブスクリプションがある場合、アカウントに現在の割り当てを表示できます。

1. アカウントの行にある**⋯**をクリックし、**Edit account**(アカウントの編集)を選んで、**Usage and balance**(使用量と残高)を開きます。
2. 外部からの読み取りがオフになっている場合は、**Turn on**(オンにする)をクリックします。管理キーを追加するには、**Add a usage-only key**(使用量専用のキーを追加)をクリックし、キーを貼り付けて、**Show usage**(使用量を表示)をクリックします。
3. **Show the usage meter on the card**(カードに使用量メーターを表示)をオンにして保存します。

メーターには、週ごとと日ごとの入力トークンの割り当てが、残量とそれぞれのリセットまでの時間とともに表示されます。たとえば`42M remaining · resets in 4d`です。NanoGPTが報告できない割り当ては、未使用ではなく不明として表示されます。無効なサブスクリプションは、全量が残っているようには描かれず、その状態が明示されます。更新ボタンで読み取り直せます。

使用量の読み取りには、次の2種類の認証情報を使えます。

- **管理キー**(推奨)。`https://nano-gpt.com/settings#management-api-tokens`で、使用量の読み取り専用として作成します。割り当てを読み取れますが、モデルの実行や残高の消費はできません。Marinaraは暗号化して保存し、NanoGPTの管理エンドポイントにだけ送信します。
- **自分のAPIキー**。管理キーが保存されていない場合に使われます。これでも動作しますが、割り当ての読み取りに、残高を消費できるキーを使うことになります。

同じメーターは、チャットの接続選択にあるコンテキストバーの下と、チャットの**Connection**(接続)設定にも表示されます。チャットのモデルがNanoGPTのもので、メーターがオンになっている場合だけ表示され、**Shuffle**(シャッフル)では表示されません。

### xAI / Grok

**xAI / Grok**はGrokのモデルを提供しています。Grok 4.6と4.7は、500,000トークンのコンテキストウィンドウと、**Extra high**までの推論に対応しています。**Web Search**(ウェブ検索)を含むチャットツールに対応しているため、検索結果を完成した返信に反映できます。

### Arli AI

**Arli AI**は、モデル一覧を内蔵していないホスト型のチャットサービスです。接続すると、選択画面にモデルが読み込まれます。Arli AIで画像を作るには、**Arli AI**を追加し、同じアカウントで**Image**(画像)のモデルを選びます。

### Z.AI

**Z.AI**は、GLMモデル(GLM 5.4、GLM 5.3、GLM 5.3 Flash、およびそれ以前のモデル)を独自のAPIで提供しています。GLM 5.2、5.3、5.4のモデルは、**Max**(最大)の推論レベルを受け付けます。デフォルトのアドレスは従量課金用のエンドポイントです。Z.AIのCoding Planは別のエンドポイントを使うため、Coding Planのキーはここでは動作しない場合があります。

GLM Coding Planのキーを使うには、アカウントの**Address**(アドレス)を`https://api.z.ai/api/coding/paas/v4`に設定します。

GLM 5.3とGLM 5.4は常に思考するため、Marinaraは**Reasoning effort**(推論の度合い)を**Low**、**High**、**Max**のいずれかで送信し、**Off**では送りません。

### DeepSeek

**DeepSeek**は`deepseek-flash`と`deepseek-v4-pro`を提供しています。DeepSeekはデフォルトで思考します。**Reasoning effort**(推論の度合い)にはDeepSeek独自の段階を使い、**Off**(オフ)にするとそのリクエストでは思考しません。DeepSeekは**Medium**(中)のリクエストを**High**(高)として処理します。思考の内容は、いつもの思考表示で返信に表示されます。

適用されないパラメーターもあるため、パネルではそれらを表示しません。**Verbosity**、**Top K**、各種ペナルティーは廃止されており、無視されます。**Temperature**(温度)は、思考がオフのときだけ表示されます。**Top P**は、`deepseek-v4-pro`では思考がオフのとき、`deepseek-flash`では思考がオンのときに表示されます。

DeepSeekには、**OpenAI**にDeepSeekのアドレスを指定するのではなく、DeepSeek専用のタイルで接続してください。OpenAIのサービスはOpenAIのモデルを前提としているため、DeepSeekのモデルでは生成の設定項目が非表示になり、設定のほとんどが送信されません。

DeepSeekの料金は、ピーク時間帯以外は半額になります。今どちらの料金が適用されていて、いつ切り替わるのかを確認するには、アカウントの行にある**⋯**をクリックし、**Edit account**(アカウントの編集)を選んで、**Usage and balance**(使用量と残高)を見てください。MarinaraがDeepSeekのモデルの横に料金を表示しているときは、それが今適用されている料金です。

### AI Horde

**AI Horde**は、有志が自分のコンピューターでモデルを動かす無料のネットワークです。このタイルは、AI Hordeのアドレスを入れた**OpenAI-compatible**(OpenAI互換)のアカウントを作ります。

**API key**(APIキー)欄には、最初から匿名キーの`0000000000`が入っています。このキーはアカウントなしで使えます。匿名のリクエストは、順番待ちがいちばん長くなります。`aihorde.net/register`で無料のキーを取得すると待ち時間が短くなり、自分のコンピューターをネットワークに提供するとkudos(リクエストの順番を早めるHordeのポイント)がたまります。

kudosがない場合、AI Hordeは返信とプロンプト(メッセージと一緒にMarinaraが送る内容全体)の長さも制限します。ネットワークが混み合うと、この上限は小さくなります。そのときMarinaraは、短めの返信を求めて自動的にリクエストを送り直します。プロンプトが長すぎる場合は、いちばん古いメッセージを省いて送ります。

モデルの一覧には、その時点で有志が動かしているモデルが表示されるため、内容は頻繁に変わります。返信にかかる時間は順番待ち次第で、数秒のこともあれば数分かかることもあります。返信がタイムアウトした場合は、別のモデルを試すか、サーバーの制限時間を延ばしてください([タイムアウト](#timeouts)を参照)。

### BeaverNet

**BeaverNet**は無料のコミュニティネットワークです。グラフィックカードに余裕のある人がモデルを動かし、ほかの人がそれを使います。このタイルは、BeaverNetのアドレスを入れた**OpenAI-compatible**(OpenAI互換)のアカウントを作ります。`net.beaverai.org/account`で無料のキーを作成してください。

### OpenAI-compatible

**OpenAI-compatible**は、Ollama、LM Studio、KoboldCppなど、OpenAIのリクエスト形式を受け付けるサーバーやプロキシに接続します。**Add account**(アカウントの追加)ウィンドウでは、**OpenAI-compatible address**(OpenAI互換のアドレス)として表示されます。ほとんどのローカルサーバーでは、キーは空のままでかまいません。アドレスには、サーバーの`/v1`のアドレスか、`/chat/completions`で終わるチャット用の完全なアドレスを自分で入力します。[ローカルモデルやセルフホストモデルへの接続](local-self-hosted.md)を参照してください。Marinaraが自分で動かす小さなモデルについては、[内蔵モデルのセットアップ](local-model.md)を参照してください。

## 画像と動画

**Add account**で**Image**または**Video**をクリックすると、これらのタイルが表示されます。それぞれに独自のアドレスと、キーが必要かどうかの決まりがあります。タイルはNovelAI、Venice.ai、Atlas Cloud、fal.ai、SpicyAPI、Pollinations、Stable Horde、Seedance 2.0、Kling、Block Entropyと、自分で動かすサーバーのComfyUI、SD Web UI (AUTOMATIC1111 / Forge)、SwarmUI、RunPod Serverless (ComfyUI)、Draw Thingsです。Draw Things、ComfyUI、SwarmUI、SD Web UI、RunPodには**Self-hosted**(セルフホスト)のタグが付いています。

OpenAI、OpenRouter、xAI、NanoGPT、Arli AI、Z.AI、Googleの画像と動画のモデルは、そのサービスのチャット用アカウントから使います。チャット用のアカウントを追加し、そのアカウントで**Image**(画像)または**Video**(動画)のモデルを選んでください。

**Kling**には、[kling.ai/dev/api-key](https://kling.ai/dev/api-key)で作成したAPIキーと、前払いのユニットが必要です。Klingアプリのサブスクリプションに、ユニットは含まれません。[Klingのモデル](../media/scene-video.md#kling-models)を参照してください。

[画像生成プロバイダーと設定](../media/image-providers.md)と[シーン動画の生成](../media/scene-video.md)を参照してください。

## Decision

**Add account**の**Decision**の種類チップには、**TypeSafe**(デフォルトのアドレスは`https://api.typesafe.ai`)、**Own decision server**(自分の判定サーバー)と、独自の判定モデルを提供する**NanoGPT**、**OpenRouter**、**Google Gemini**が並びます([NanoGPT経由](decision-models.md#through-nanogpt)と[OpenRouterまたはGoogle Gemini経由](decision-models.md#through-openrouter-or-google-gemini)を参照)。OpenAIのチャット形式を使うほかのチャットサービスでも判定できますが、対数確率(回答候補ごとのスコア)を返すモデルが必要です。判定モデルは、チャットについてのはい・いいえの質問に答えます。[判定モデル](decision-models.md)を参照してください。

## Audio

オーディオサービスは、キャラクターの声やナレーションを読み上げます。**Add account**で**Voice**をクリックすると、これらのサービスが表示されます。**Edit model**(モデルの編集)の**Audio source**(音声のソース)には、追加したサービスの名前が表示されます。

| ソース | 内容 |
| --- | --- |
| ElevenLabs | キャラクターの声とナレーション。 |
| OpenAI-compatible | OpenAIの音声形式に合わせた任意のサーバーと、OpenRouter、Mistral、NanoGPT。アドレスには、`/audio/speech`で終わる音声用の完全なURLも使えます。 |
| PocketTTS | 自分のコンピューターで動かす無料の音声サーバー。 |
| xAI Voice | xAIの音声サービス。 |

**Add**(追加)で種類のチップの**Voice**(音声)を選ぶと、**ElevenLabs**、**PocketTTS**、**Own speech server**(自分の音声サーバー)、コンピューターで動かせる場合は**Built-in model (TTS)**(内蔵モデル)、そしてキーで音声合成も使えるチャットサービス(OpenRouter、Mistral、xAI、NanoGPT)が表示されます。OpenAIは、2027年1月6日に[音声モデルの提供を終了する](../media/tts-setup.md#set-the-address-key-and-model)ため、ここには含まれません。**Own speech server**は、KokoroやAllTalkのように自分で動かすOpenAI互換の音声サーバーで、**Server address**(サーバーのアドレス)と任意のキーを指定します。[自分の音声サーバー](../media/tts-setup.md#your-own-speech-server)を参照してください。

ソースごとに、デフォルトのアドレスとモデルが入力されます。**Default voice**(デフォルトの声)は、キャラクターごとの声など、より細かい指定がないときに使われる声です。**Request timeout (seconds)**(リクエストのタイムアウト、秒単位)は、Marinaraが読み上げる1行を待つ時間です。音声サーバーが遅い場合は値を大きくしてください。

Marinaraがデフォルトで使う音声アカウントを選ぶには、**Jobs**(役割)タブの**Voice**(音声)をクリックします。アカウントを使ってメッセージを読み上げるには、**Voice**にそのアカウントのモデルを選びます。[Text to speech (TTS)の設定](../media/tts-setup.md)と[音声の接続を使う](../media/tts-setup.md#use-a-voice-model-from-an-account)を参照してください。

<a id="music--sound-effects"></a>

## Music & sound effects

この種類のアカウントは、読み上げとは別に、インストゥルメンタルの音楽と効果音を作ります。追加するには、**Add account**(アカウントの追加)で**Music**(音楽)をクリックし、**ElevenLabs**、**SunoAPI**、**Own music server**(自分の音楽サーバー)のいずれかをクリックします。[Music & sound effectsのアカウントを追加する](connecting-to-a-provider.md#adding-a-music--sound-effects-account)を参照してください。アップグレード(下記を参照)やインポートで作られることもあります。編集は**Edit model**で行い、そこでサービスを選んで、**Music generation**(音楽生成)、**Sound-effect generation**(効果音生成)、またはその両方をオンにします。Gameのセットアップでは**Music & sound effects account**(音楽と効果音のアカウント)でアカウントを指定します。デフォルトの選択肢は**Use the default music & sound effects account**(デフォルトの音楽と効果音のアカウントを使用)です。

サービスは次のとおりです。

- **ElevenLabs**: デフォルトのアドレスは`https://api.elevenlabs.io`です。ElevenLabsのキーが必要です。音楽と効果音には別々のモデル欄があります。ElevenLabsは、`music_v1`を2027年1月31日に、`eleven_text_to_sound_v2`を2027年3月1日に廃止します。アカウントの設定にまだどちらかが残っている場合、Marinaraは代わりに`music_v2_5`または`eleven_text_to_sound_v3`を要求し、すでにある曲はそのまま残します。
- **SunoAPI**: デフォルトのアドレスは`https://apibox.erweima.ai`です。[sunoapi.org](https://sunoapi.org/)のキーが必要で、音楽をオンにする場合は公開HTTPSの**SunoAPI music callback URL**(SunoAPIの音楽コールバックURL)も必要です。これはSunoAPI独自のサービスで、Sunoのサブスクリプションへのサインインではありません。
- **Custom compatible server**(カスタム互換サーバー、**Add account**では**Own music server**): 自分のサーバーのアドレスです。音楽または効果音の明示的なエンドポイントパスと、対応するリクエスト形式が必要です。[互換オーディオの入出力仕様](../media/music.md#game-music-and-sound-effects-on-a-compatible-audio-server)を参照してください。

注意点:

- Marinaraはトラックの完成を自分で確認しますが、SunoAPIにはコールバックアドレスが必要です。アドレスは自分で用意してください。Marinaraは作成しません。
- 音楽スタイルのプロンプトは最大1,000文字、効果音のプロンプトは最大500文字です。
- リクエストごとに、プロバイダーの料金が発生する場合があります。[音楽API](https://docs.sunoapi.org/suno-api/generate-music)と[効果音API](https://docs.sunoapi.org/suno-api/generate-sounds)を参照してください。SunoAPIの効果音は、有料アカウントではまだ検証していません。

このアカウントの種類がなかったバージョンからアップグレードすると、AudioアカウントからMusic & sound effectsアカウントが作成されることがあります。[データと任意のダウンロード](../UPGRADING.md#your-data-and-optional-downloads)を参照してください。

生成オーディオはGameごとにオンにします。または、Roleplayのコマンド設定で**Sound cues**(サウンドキュー)をオンにすると、`[sound: description="..."]`を使えます。Gacha Forgeには独自のオーディオ生成設定があります。生成がオフでも、同梱のGameの音声は使えます。

<a id="embeddings"></a>

## 埋め込み

埋め込みは、テキストを数値の並びに変換し、Marinaraが関連するテキストを見つけられるようにする仕組みです。ロアブックのセマンティック検索とMemory recallを支えています。ほとんどのチャットサービスでは、モデルの**Edit model**で**More**(その他) → **Semantic search (embeddings)**(埋め込みによるセマンティック検索)を開き、埋め込みモデルと、必要なら**Embedding endpoint URL**(埋め込みのエンドポイントURL)を設定できます。

**Anthropic**、**Claude (Subscription)**、**OpenAI (ChatGPT)**、**Grok CLI (Subscription)**は埋め込みを作れません。これらを使う場合は、**Embedding provider**(埋め込み用のプロバイダー)ドロップダウンで、OpenAI互換のアカウント、**Google Gemini**、**Built-in model**(内蔵モデル)など、ほかのアカウントを借ります。

独自の埋め込み設定がないすべてのアカウントで1つの埋め込みの生成元を使うには、**Jobs**(役割)タブの**Embeddings**(埋め込み)をクリックします。**Marinara's own search**(Marinara独自の検索)を選ぶと、内蔵の埋め込みモデルを使い続けます。アカウント自身の埋め込みモデルや**Embedding provider**の設定は、引き続き優先されます。変更した後は、ロアブックと記憶をベクトル化し直してください。[ロアブックのセマンティック検索](../lorebooks/semantic-search.md)を参照してください。

<a id="built-in-embedding-model"></a>

### 内蔵の埋め込みモデル

Marinaraは、アカウントを使わずに、自分のコンピューターで埋め込みモデルを動かすこともできます。**Built-in**(内蔵)タブの**Built-in model (embeddings)**(内蔵モデル(埋め込み))です。選べるモデルとダウンロード方法については、[内蔵の埋め込みモデルを使う](local-model.md#use-the-built-in-embedding-model)を参照してください。

<a id="timeouts"></a>

## タイムアウト

遅いモデルでは、チャットの返信やエージェントの呼び出しがサーバーの制限時間に達することがあります。制限時間を延ばすには、**Settings → Advanced → Request timeouts**(設定 → 詳細設定 → リクエストのタイムアウト)を開きます。[サーバー設定](../CONFIGURATION.md#timeouts)を参照してください。

## 関連ガイド

- [AIプロバイダーへの接続](connecting-to-a-provider.md)
- [Claude、ChatGPT、Grokのサブスクリプション接続](subscription-clis.md)
- [ローカルモデルやセルフホストモデルへの接続](local-self-hosted.md)
- [画像生成プロバイダーと設定](../media/image-providers.md)
- [シーン動画の生成](../media/scene-video.md)
- [Decisionモデル](decision-models.md)
- [Text to speech (TTS)の設定](../media/tts-setup.md)
