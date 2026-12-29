# Text to speech (TTS)の設定

Text to speech (TTS)は、チャットのメッセージとゲームの語りを音声で読み上げます。このガイドでは、TTSをオンにする方法、音声サービスと声の選び方、自動再生の設定、メッセージごとの操作を説明します。

## クイックスタート

1. 上部バーの**Connections**(接続)をクリックし、**Add**(追加)をクリックします。
2. 種類のチップで**Voice**(音声)をクリックし、サービスを選んで**API key**(APIキー)にキーを貼り付けます。**Connect**(接続)をクリックします。
3. **Found in … — use it for:**で**Voice**にチェックを入れ、**Done**(完了)をクリックします。Voiceのモデルを選ぶと音声合成がオンになります。
4. **Jobs**(役割)タブで**Voice**の横にあるスライダーのアイコンをクリックし、**Preview**(試聴)でサンプルを聴きます。チャットでは、メッセージの下の**More actions**(その他の操作)をクリックし、**Speak**(読み上げ)をクリックします。

## 音声合成をオンにする

**Voice**(音声)の役割にモデルを選ぶと、音声合成がオンになります。オンにしただけでMarinaraが自動で読み上げることはありません。各メッセージの**More actions**メニューに**Speak**(読み上げ)が加わり、**Auto-play**(自動再生)の選択肢が表示されます。どの内容をいつ読み上げるかは自分で選べます。

1. 上部バーの**Connections**(接続)をクリックし、**Jobs**(役割)タブを開きます。**Voice**を探します。
2. 行をクリックして音声モデルか音声サービスを選びます。選んだ内容が行に表示されます。
3. 行のスライダーのアイコンをクリックして音声の設定を開きます。音声アカウントがなければ、行の**Add**(追加)をクリックするか、クイックスタートの手順で追加します。
4. オフにするには、行をクリックして**Turn voice off**(音声をオフ)を選びます。行に**Off**(オフ)と表示され、読み上げが止まります。

音声を生成するサービスは、次の中から選べます。

- **OpenAI-compatible**: OpenAIのTTS形式に合わせた任意のサーバー。OpenAIそのものも、2027年1月6日までは使えます。
- **OpenRouter**、**Mistral**、**NanoGPT**: すでにチャットで使っているアカウントで、読み上げもできます。使える声は、サービスとモデルによって異なります。
- **ElevenLabs**: ElevenLabsの音声サービス。
- **PocketTTS**: 自分のコンピューターで動かす無料の音声サーバー。
- **xAI Voice**: xAIの音声サービス。
- **Built-in model (TTS)**(内蔵モデル): 無料の音声モデル。対応できるコンピューターなら、Marinaraが自分でダウンロードして動かします。

Marinaraは、声、速度、そのほかの読み上げ設定をアカウントごとに保存します。アカウントが要らない**Local PocketTTS**(ローカルPocketTTS)と**Built-in model (TTS)**の設定も、それぞれ別に保存します。サービスを元に戻すと、前回使った設定が戻ります。まだ設定していないサービスは、デフォルトの状態から始まります。

リクエストは、Marinara自身のサーバーを経由して送られます。APIキーは、サーバー上で暗号化して保存されます。キーを保存すると、欄には最後の4文字だけが表示され、キー全体がブラウザーに返ることはありません。

<a id="use-an-audio-connection"></a><a id="use-a-voice-model-from-an-account"></a>

### アカウントのVoiceモデルの利用

すでに音声モデルのあるアカウントを追加していれば([対応しているAIプロバイダー](../connections/providers-reference.md#audio)を参照)、詳細を入力し直す必要はありません。そのアカウントの音声モデルが**Voice**(音声)の選択画面に表示されます。

1. **Jobs**(役割)タブの**Voice**をクリックしてモデルを選びます。
2. 行のスライダーのアイコンをクリックして、声やほかの設定を選びます。

Marinaraはアカウントのアドレス、キー、モデル、**Request timeout (seconds)**(リクエストのタイムアウト、秒単位)を使うので、音声の設定にはそれらの欄が表示されません。キーはアカウントに残り、音声の設定へコピーしたりブラウザーへ送信したりしません。キーの更新など、アカウントの変更はすぐに反映されます。

声、速度、ほかの読み上げ設定はアカウントごとに保存します。同じ種類のアカウント間でも共有しません。

選んだアカウントが削除されたり利用できなくなったりすると、行に**The voice account is missing**と表示され、別のモデルを選ぶまで読み上げは行われません。Marinaraが自動で切り替えることはありません。

<a id="set-the-address-key-and-model"></a>

## アドレス、キー、モデルを設定する

**Add account**(アカウントの追加)ウィンドウで求められるのはキーかアドレスだけです。後で変更するには、**Connections**(接続)でアカウントの**⋯**をクリックし、**Edit account**(アカウントの編集)を開きます。

1. **Address**(アドレス)を確認します。アドレスが決まっているサービスでは、**More options**(その他のオプション)の中にあります。サービスごとのデフォルト値は下の表のとおりです。プロキシか自分で動かすサーバーを使う場合だけ変更します。**OpenAI-compatible**(OpenAI互換)の場合、アドレスにはサーバーの`/v1`のアドレスか、`/audio/speech`で終わる音声用の完全なURLを指定できます。
2. **API key**(APIキー)を確認します。保存済みのキーは最後の4文字が表示されます。変更するには、**Replace**(置き換え)をクリックし、新しいキーを貼り付けます。
3. モデルを選ぶか、サービスが対応する別のモデルIDを入力します。

| 音声サービス | デフォルトのアドレス | デフォルトのモデル | デフォルトの声 |
| --- | --- | --- | --- |
| OpenAI-compatible | `https://api.openai.com/v1` | `tts-1` | `alloy` |
| ElevenLabs | `https://api.elevenlabs.io` | `eleven_multilingual_v2` | なし、自分で選ぶ必要があります |
| PocketTTS | `http://localhost:8000` | `pocket-tts` | `alba` |
| xAI Voice | `https://api.x.ai/v1` | `grok-tts` | `eve` |

> **Note:** OpenAIは2027年1月6日に`tts-1`、`tts-1-hd`、`gpt-4o-mini-tts`の提供を終了し、この形式で使えるほかのモデルは用意していません。OpenAIを直接使って読み上げている場合は、それまでに別の音声サービスを選んでください。自分で動かすサーバーには影響がなく、`tts-1`という名前もそのまま使えます。[OpenAIの提供終了日](https://developers.openai.com/api/docs/deprecations)を参照してください。

**ElevenLabs**の場合、**Model**の一覧には、自分のアカウントで使える読み上げモデルが読み込まれます。通常の読み上げモデルを選んでください。IDに`ttv`を含むモデルは音声デザイン用で、テキストを読み上げられません。選ぶと、読み上げモデルを使うように促すエラーが出て、再生に失敗します。

### PocketTTS

PocketTTSはMarinaraに内蔵されていません。[公式PocketTTSサーバー](https://github.com/kyutai-labs/pocket-tts)を別途インストールし、`uvx pocket-tts serve`で起動してください。Marinaraがダウンロードや管理をすることはありません。公式サーバーは`http://localhost:8000`を使います。ホストやポートを変えていなければ、**Address**はこの値のままにします。Marinaraは公式のmultipart `/tts` APIを検出します。[OpenAI互換PocketTTSラッパー](https://github.com/teddybear082/pocket-tts-openai_streaming_server)用の独自URLも引き続き使えます。

<a id="your-own-speech-server"></a>

### 自分の音声サーバー

KokoroやAllTalkなど、OpenAIの音声形式を受け付ける音声サーバーを自分で動かしている場合は、**Own speech server**(自分の音声サーバー)を使います。Marinaraがそのサーバーをインストールしたり起動したりすることはありません。

1. 上部バーの**Connections**(接続)をクリックし、**Add**(追加)をクリックします。
2. 種類のチップで**Voice**(音声)をクリックし、**Own speech server**をクリックします。このタイルには**Self-hosted**(セルフホスト)のタグが付いています。
3. **Server address**(サーバーのアドレス)にアドレスを入力します。サーバーの`/v1`のアドレス(`http://localhost:8880/v1`など)か、`/audio/speech`で終わる音声用の完全なURLを使えます。
4. サーバーにキーが必要な場合は、**API key (optional)**(APIキー、任意)に貼り付けます。**Connect**(接続)をクリックします。
5. **Found in … — use it for:**で**Voice**にチェックを入れ、**Done**(完了)をクリックします。

`/audio/speech`で終わるアドレスは、入力したとおりに読み上げに使います。それ以外のアドレスには、パスに`/audio/speech`を追加します。`?api-version=2`のようなクエリー文字列は、すべてのリクエストに残ります。声の一覧とモデルの一覧も、同じサーバーから取得します。

うまくいかなかった場合: 「TTS provider unreachable」というエラーは、Marinaraがサーバーに到達できなかったことを示します。サーバーが動いていること、**Server address**のホストとポートが正しいことを確認してください。

<a id="request-timeout"></a>

### リクエストのタイムアウト

Marinaraは1行の読み上げにつき最大60秒待ちます。自分のコンピューター、特にノートパソコン上の音声サーバーでは、長い行にさらに時間がかかることがあります。**Voice settings**(音声の設定)の**More**(その他)にある**Request timeout (seconds)**(リクエストのタイムアウト、秒単位)を大きくしてください。**Jobs**(役割)タブで**Voice**(音声)の横にあるスライダーのアイコンから開けます。範囲は10～3,600秒です。

Audioアカウントには固有の**Request timeout (seconds)**があり、モデルの**Edit model**(モデルの編集)で**Default voice**(デフォルトの声)の下、および**Voice settings**にあります。**Voice**に選んだアカウントも含め、Audioアカウント経由の読み上げにはアカウントの上限を使います。**Voice settings**の上限は、**Preview**(試聴)など、その設定から生成する読み上げに適用します。時間がかかりすぎた場合は、Marinaraが待った秒数と、変更すべき設定がエラーに表示されます。

## 声を選ぶ

キャラクターやペルソナに個別の声を設定するまでは、話者全員が**Shared voice**(共通の声)を使います。どちらも**Voice settings**(音声の設定)の**Who speaks**(話者)セクションから設定できます。

<a id="one-voice-for-all"></a>

### 全員で1つの声を使う

声は**Shared voice**(共通の声)で選びます。サービスの実際の声の一覧を読み込むには、**Refresh voices from provider**(プロバイダーから声を再読み込み)ボタン(円形の矢印アイコン)をクリックします。接続する前は、欄が空にならないよう、短い内蔵の一覧が表示されます。ElevenLabsには内蔵の一覧がありません。ElevenLabs、NanoGPT、OpenRouter、Mistralのいずれかがエラーを返した場合、Marinaraはそのエラーを表示します。

Fish S3 Proなど、OpenRouterの一部のモデルには声の一覧がありません。その場合、Marinaraは声を指定せずに送り、モデル自身の声で読み上げられます。

公式PocketTTSサーバーには声の一覧を返すエンドポイントがないため、Marinaraは内蔵の声を表示し、一覧の横に、別の内蔵の名前や対応する音声URLを入力できる欄を残します。互換ラッパーサーバーは、独自の一覧を返し、カスタムIDやパスを受け付けることができます。

**ElevenLabs**では、声を必ず選ぶ必要があります。Marinaraはアカウントのライブラリー全体(個人の声、ワークスペースの声、保存済みの声、デフォルトの声)を読み込みます。選択画面には、検索欄と、読み込んだ声の数があります。最初は「Select an ElevenLabs voice」が選ばれた状態で、実際の声を選ぶまで再生はできません。

ElevenLabsの声が1つも読み込まれない場合、声を選ぶ場所にはどこでも、一覧の代わりに声のIDの入力欄が表示されます。これは、APIキーがないとき、リクエストが失敗したとき、アカウントに声がないときに起こります。声のIDは、ElevenLabsがそれぞれの声に付けるコードです。調べるには、ElevenLabsのWebサイトで**My Voices**(自分の声)を開き、声の3点アイコンをクリックしてから、**Copy voice ID**(声のIDをコピー)をクリックします。

> **Note:** ElevenLabsのデフォルトの声(Default voices)は、2026年12月31日に使えなくなります。デフォルトの声を保存している場合は、それまでに別の声を選んでください。Marinaraが保存済みの声を変更することはありません。デフォルトの声と、代わりに提案されている声の一覧は、ElevenLabsの[What are Default voices?](https://elevenlabs.io/docs/help-center/product/voices/my-voices/what-are-default-voices)にあります。

### キャラクターやペルソナごとに選ぶ

1. **Character and persona voices**(キャラクターとペルソナの声)で**Add voice**(声を追加)をクリックします。
2. 左の一覧からキャラクターかペルソナを選び、右の一覧から声を選びます。
3. 必要な人数分、繰り返します。

キャラクターの声は、**Character editor**(キャラクターエディター)の**Voice**(声)セクションでも設定できます。この設定は、**Voice settings**と同じ項目を変更します。声を共有している場合は、セクションに**All characters share one voice right now.**と表示されます。**Use a voice per character**(キャラクターごとの声を使う)をクリックし、声を選びます。**Open Text to speech settings**(音声合成の設定を開く)から**Voice settings**(音声の設定)へ移動できます。**Character and persona voices**内の**Refresh**(再読み込み)で声の一覧を読み込み直します。先にキャラクターを作成してください。キャラクターがいないときは、ボタンに**Create character**(キャラクターを作成)と表示されます。

個別の声がないキャラクターは、名前が一致するカード(AU版のコピー元など)の声を使います。それもなければ、共有の声を使います。[キャラクターの作成と編集](../characters/creating-and-editing-characters.md)を参照してください。

`Lilya: I was hoping you'd stop by!`のように、チャットにいるキャラクターか自分のペルソナの名前とコロンで始まる行は、そのキャラクターの声で読み上げられます。名前とコロンは読み上げられません。キャラクターの**Convo display name**(Conversationでの表示名)でも同じように動作します。

### 語り手の声

語りとは、シーンの描写やゲームマスターのせりふのように、特定のキャラクターが話すわけではない文章です。

1. **Narrator voice**(語り手の声)で、**Use separate narrator voice**をオンにします。
2. **Narrator source**(語り手の音声ソース)は**Same as character voices**(キャラクターの声と同じ)のままにするか、語りに使う別の音声モデルを選びます。
3. 声を選びます。

この声は、RoleplayとConversationのメッセージで行の話し手がNarrator、GM、Game Master、Systemのいずれかのとき、**Roleplay speaker extractor**(Roleplayの話者抽出)がせりふから切り分けた語り、およびGame modeで話し手の名前がない語りに使われます。ElevenLabsでは、ここで語り手の声を選んでください。空のままにすると、全体の声が設定されているときだけ、語りがその声に切り替わります。

**Narrator source**には、Audioアカウントの音声モデルと、**Voice**(音声)の選択画面で**This device**(この端末)と表示される音声サービスが並びます。後者は**Local PocketTTS**(ローカルPocketTTS)や、内蔵の音声モデルをダウンロードした後の**Built-in model (TTS)**(内蔵モデル)などです。語りはそのソースと、その下で選んだ声で読み上げられ、キャラクターとペルソナには引き続きメインの音声モデルが使われます。たとえば、語りは内蔵モデルで無料で読み上げ、せりふはElevenLabsで読み上げる、という使い分けができます。声を空のままにすると、語りにはそのソースのデフォルトの声が使われます。ElevenLabsには独自のデフォルトの声がないため、ElevenLabsの場合はここで声を選ぶか、そのモデルに**Default voice**(デフォルトの声)を設定してください。どちらもなければ、語りはキャラクターの声のモデルに戻ります。

そのアカウントが削除されたり、内蔵モデルを削除した後などでそのソースが提供されなくなったりすると、語りはキャラクターの声のモデルと語り手の声に戻ります。別のソースを選ぶまで、**Voice settings**(音声の設定)の**Narrator source**の下にその旨が表示されます。

<a id="random-npc-voices"></a>

### NPCのランダムな声

この設定は、Game modeが追跡している脇役のキャラクターに、チェックを入れた声の中から1つを割り当てます。Conversationでは効果がありません。Roleplayでは、**Roleplay speaker extractor**(Roleplayの話者抽出)がオンのときだけ、声が設定されていない話者に使われます。

1. **Random NPC voices**(NPCのランダムな声)で、**Choose voices for random NPCs**(ランダムなNPCに使う声を選ぶ)をオンにします。男性または女性とわかっている声には、Marinaraがチェックを入れます。
2. **Voices for male NPCs**(男性NPCの声)と**Voices for female NPCs**(女性NPCの声)で、手持ちの声のうち、NPCに使ってよいものすべてにチェックを入れます。ElevenLabsの声が読み込まれない場合は、そこに声のIDを入力し、**Add voice ID**(声のIDを追加)をクリックします。

どちらの一覧でも、その一覧の性別とわかっている声が先に並びます。性別がわからない声はその後に続き、最初はチェックが入っていません。自分でクローンした声やデザインした声は、こちらに入ることがよくあります。このような声には、両方の一覧でチェックを入れてもかまいません。ある性別とわかっている声が1つもない場合、その性別の一覧にはすべての声が表示され、最初はすべてにチェックが入っています。

個別の声を持たない追跡中のNPCには、対応する一覧から一定の規則で声が選ばれ、そのセッションのあいだ同じ声を保ちます。声を割り当て済みのNPCは、その声を使います。性別がはっきりしないNPCの声は、両方の一覧から選ばれます。

特定のNPCの声を自分で選ぶには、Adventure journalでそのNPCの行を使います。[NPCの声](../game/party-and-npcs.md#npc-voices)を参照してください。

## 音声形式と速さ

**Audio format**(音声形式)は**MP3**(デフォルト)、**WAV**、**PCM (converted to WAV for playback)**(再生時にWAVに変換)のいずれかです。MP3を生成できないローカルのサーバーではWAVかPCMを使ってください。ElevenLabsは常にMP3を使うため、この項目は表示されません。xAI Voiceでは表示されますが、効果はありません。xAIは常にMP3を返すからです。選んだ形式をOpenRouterやMistralのモデルが生成できない場合、Marinaraはそのモデルが生成できる形式を要求します。

**Speed**(話す速さ)のスライダーの範囲は、音声サービスによって異なります。

| 音声サービス | 範囲 |
| --- | --- |
| OpenAI-compatible | 0.25倍から4.0倍 |
| PocketTTS | 互換ラッパーでは0.25から4.0。公式サーバーは速さを自身で制御します。 |
| ElevenLabs | 0.7～1.2倍。Eleven v3とv4のモデルには速度設定がないため、スライダーはオフになります。 |
| xAI Voice | 0.7倍から1.5倍 |
| OpenRouter | モデルによって異なります。速度設定のないモデルでは、スライダーを動かしても効果はありません。 |
| Mistral | Mistralには速度設定がないため、スライダーを動かしても効果はありません。 |

保存済みの速さが範囲外の場合は、いちばん近い許容値に収められます。ElevenLabsには、さらに2つの項目があります。**Language**(言語を指定するか、**Auto detect**のままにします)と、**Stability**(表情豊かな話し方から安定した話し方まで)です。

## 自動再生

各**Auto-play**(自動再生)トグルは、対応する種類の新しいメッセージの生成が終わるとすぐに読み上げます。**Voice**(音声)の役割にモデルが必要です。初期状態ではすべてオフです。

- **Roleplay messages**: Roleplayの新しい返信
- **Conversation messages**: Conversationの新しい返信
- **Game narration**: Game modeの新しい語りと戦闘の行
- **Progressive playback**: 複数行の返信で、全体を待たずに最初の行からすぐ再生を始めます。
- **Only read dialogues**: 引用符やタグの付いたせりふだけを読み上げ、地の語りは飛ばします。

自動再生が動くのは、いちばん新しい返信が完成したときの1回だけです。チャットを開き直したりスクロールしたりしても、古いメッセージを読み直すことはありません。

Roleplayでは、メインの返信が保存されるとすぐに音声の準備が始まります。Prose Guardianなど、オンにしたエージェントが返信を書き直す場合、Marinaraは最終的なテキストを待ちます。

### Roleplayの効果音の合図

自動再生か**Speak**(読み上げ)でRoleplayの返信を読み上げるときは、**Sound cues**(効果音の合図)の各音が、キャラクターが書いた位置で、読み上げる2つの行のあいだに鳴ります。途中に音がある行は2つに分けて読み上げられ、そのあいだで音が鳴ります。次の行は、音が鳴り終わるのを待ちません。

- 音がまだ生成中の場合、読み上げは最大20秒までその音を待ちます。音の生成に失敗した場合は、その音なしで読み上げを続けます。
- **Only read dialogues**(せりふだけを読み上げる)がオンのときは、読み上げられない地の語りの中にある音は、次に読み上げる行の前に鳴ります。
- 以前の返信には音の位置が保存されていないため、**Speak**ではそれらを音なしで読み上げます。

返信を何も読み上げていないときは、各音は準備ができしだい鳴ります。

<a id="whispers-to-your-persona"></a>

### ペルソナ宛てのささやき

自動再生か**Speak**でRoleplayの返信を読み上げるときは、ペルソナ宛ての[ささやき](../roleplay/commands.md#whispers-and-secrets)も、キャラクターが書いた位置で、返信を送ったキャラクターの声で読み上げられます。ペルソナ宛てのささやきだけの返信も読み上げられます。

- 声には、ささやくように指示が送られます。どう聞こえるかは音声モデルによって異なり、指示を無視するモデルもあります。
- **Only read dialogues**がオンのとき、引用符のないささやきは全文が読み上げられます。
- **Roleplay speaker extractor**にはささやきが渡されません。それでも、ささやきは**Voice script & takes**(音声の台本とテイク)に独立した行として残り、そこで編集できます。
- キャラクター宛てのささやきは、**Reveal a secret**(秘密を表示)を選んだあとでも、読み上げられることはありません。

### テキストのフィルターと感情の指示

これらのフィルターは手動の再生と自動再生の両方に適用され、Gameの語りとRoleplayの話者抽出にも反映されます。コードブロック、絵文字、スタンプはデフォルトで省略されます。ほかの2つは最初はオフです。

- **Skip text inside HTML and custom tags**(HTMLタグとカスタムタグ内のテキストを省略): 非表示の`<simulation>...</simulation>`ブロックなど、囲まれたテキストを取り除きます。声の選択に使う話者タグは残ります。
- **Skip fenced code blocks**(フェンスで囲まれたコードブロックを省略)
- **Skip text inside square brackets**(角括弧内のテキストを省略)
- **Skip emojis and stickers**(絵文字とスタンプを省略): 絵文字、`:wave:`のような絵文字コード、スタンプを除きます。絵文字やスタンプだけのメッセージは読み上げられません。

**Roleplay speaker extractor**(Roleplayの話者抽出)をオンにすると、**Enable emotion indicators**(感情表現の指示を使う)が表示されます。この設定は、せりふの言葉を変えずに声の指示を加えます。感情表現の指示がオンのときは、**Skip text inside square brackets**がオンでも、角括弧内のテキストが音声サービスに送られます。メモも含まれる場合があります。括弧内のメモを読み上げ対象から外すには、感情表現の指示をオフにし、省略の設定はオンのままにしてください。`[Low, steady voice, restrained urgency]`のような指示は、長い行を分割しても途中で切れません。アプリが認識する話者やシーンのラベルは、引き続き取り除かれます。各指示をどう使うかは、音声モデルが決めます。**Voice**(音声)の役割にモデルがあり、**Game narration**、感情表現の指示をオンにすると、Gameのシーン、パーティー、戦闘でのせりふにも指示が含まれることがあります。

## メッセージを1つ読み上げる

**Voice**(音声)の役割にモデルを設定すると、各キャラクターまたはナレーターのメッセージの**More actions**メニューに**Speak**(読み上げ、スピーカーのアイコン)が表示されます。

- **Speak**をクリックすると読み上げます。音声を取得しているあいだ、ボタンは読み込み中の表示になります。
- **Roleplay speaker extractor**(Roleplayの話者抽出)がオンのとき、Roleplayの返信で**Speak**をクリックすると、まず話者抽出で各行の話し手を調べます。自動再生ですでに調べてある場合は、この手順を省きます。このためリクエストが1回増えますが、待つあいだはボタンが読み込み中の表示になります。
- 再生中にもう一度クリックすると停止します。ツールチップは**Stop speaking**になります。
- 読み上げられる文章がないメッセージ(画像だけの場合や、**Skip emojis and stickers**がオンのときに絵文字とスタンプだけの場合など)は**No dialogue to speak**と表示され、ボタンは無効のままです。**Roleplay speaker extractor**がオンのときは、絵文字やスタンプだけのRoleplayの返信でも**Speak**は有効のままですが、何も読み上げません。

Roleplayでは、**More actions**メニューの**Voice controls**(音声の操作、ヘッドホンのアイコン)にほかのボタンがあります。読み上げ中は、**Pause speaking**、**Resume speaking**、**Restart speaking**が表示されます。0から100パーセントの**Line volume**(この読み上げの音量)スライダーもあります(デフォルトは50)。この音量は、Game modeのミキサーとも、Conversationの通話の音量とも別です。

うまくいかなかった場合は、[トラブルシューティング](#troubleshooting)を参照してください。

## 保存済みの音声

Marinaraは生成した音声をブラウザーに保存し、同じ行を2回生成しないようにします。**Voice settings**(音声の設定)の**Cached clips**(キャッシュされたクリップ)セクションには、現在の件数と合計サイズが表示されます。**Export cached TTS clips**(保存済みの音声を書き出す)ボタン(ダウンロードのアイコン)をクリックすると、保存済みの音声をすべて個別の音声ファイルとして保存できます。キャッシュは古いクリップから自動的に整理されます。Roleplayでは、メッセージの**Voice controls**にある**Clear cached voice**(キャッシュされた音声を消去)で、そのメッセージのクリップを削除できます。キャッシュ全体を消去するボタンはありません。キャッシュ全体を空にするには、ブラウザーのデータを削除してください。

## 各チャットモードでのTTS

- **Roleplay**では、**Roleplay messages**のトグルと**Speak**の操作を使います。[Roleplayモード: はじめに](../roleplay/getting-started.md)を参照してください。
- **Conversation**では、**Conversation messages**のトグルと**Speak**を使います。**Voice controls**はありません。音声通話については、[Conversationの音声通話とビデオ通話](../conversation/calls.md)で説明します。
- **Game mode**では、**Game narration**のトグルを使います。ミキサーには、**Master**、**Music**、**Sound effects**、**Ambient**と並んで**TTS**のチャンネルがあります。このチャンネルはゲーム内の読み上げ音声の音量を決め、最初は100パーセントです。[Gameの操作](../game/getting-started.md#the-games-controls)を参照してください。

### Phonetic name(通話での読み方)

声がキャラクターやペルソナの名前を正しく読めないときは、**Phonetic name**(読み仮名)を追加し、どう読むかを入力してください。**Character editor**(キャラクターエディター)では、**Voice**セクションにあります。**Persona editor**(ペルソナエディター)では、基本情報の欄と並んでいます。読み仮名が使われるのは、Conversationの音声通話とビデオ通話、**Voice**セクションの**Preview**だけです。**Speak**、自動再生、Game modeの語りでは使われません。

<a id="troubleshooting"></a>

## トラブルシューティング

- **何も読み上げない**: **Jobs**(役割)タブで**Voice**(音声)が**Off**(オフ)の下にないか確かめてください。次に、対応する**Auto-play**(自動再生)のトグルを確認するか、メッセージの**Speak**(読み上げ)を使います。
- **Voiceの行にThe voice account is missingと表示される**: 音声モデルのアカウントが削除されたか使えなくなっています。別の音声モデルを選んでください。[アカウントのVoiceモデルの利用](#use-a-voice-model-from-an-account)を参照してください。
- **一覧に声がない**: **Voice**の行にモデルと有効なキーがあることを確認し、**Refresh voices from provider**をクリックしてください。公式PocketTTSサーバーでは、Marinara内蔵の一覧を使います。互換PocketTTSラッパーの場合は、`<Address>/v1/voices`が応答するか確かめてください。ElevenLabsでは、代わりに声のIDを入力できます。[全員で1つの声を使う](#one-voice-for-all)を参照してください。
- **ElevenLabsが読み上げない**: プレースホルダーの「Select an ElevenLabs voice」ではなく、実際の声を選んでください。**Model**が読み上げモデルであり、IDに`ttv`を含む音声デザイン用モデルでないことも確認します。
- **ElevenLabsの声がもう使えない、またはIDが間違っているというエラーが出る**: その声はElevenLabsにありません。別の声を選ぶか、入力したIDを確認してください。
- **行が「No audio after 60 s」で止まる**: 音声サーバーにもっと時間が必要です。エラーメッセージに示された場所で**Request timeout (seconds)**の値を大きくしてください。[リクエストのタイムアウト](#request-timeout)を参照してください。
- **ローカルアドレスにある自前のサーバーがブロックされる**: `.env`で`TTS_LOCAL_URLS_ENABLED`をオンにします。これで、ElevenLabs形式のサーバーについて、Marinaraがローカルアドレスやプライベートアドレスへ接続できるようになります。PocketTTSと、**Own speech server**(自分の音声サーバー)などのOpenAI-compatibleのサーバーには、この設定は不要です。[サーバー設定リファレンス](../CONFIGURATION.md)を参照してください。
- **すぐに試す**: **Voice settings**(音声の設定)で**Preview**(試聴)をクリックすると、現在の設定で短いサンプルを聞けます。

<a id="reference-music-sound-effects-and-gacha-forge"></a>
<a id="game-music-and-sound-effects-on-a-compatible-audio-server"></a>

## 音楽と効果音

音楽と効果音の生成には、**Voice**の役割とは別の**Music & sound effects**(音楽と効果音)アカウントを使います。独自の互換オーディオサーバーも含め、設定方法は[音楽と効果音の生成](music.md#generate-music-and-sound-effects)を参照してください。

<a id="gacha-forge-dialogue-and-audio"></a>

### Gacha Forgeの会話と音声

Gacha Forgeでは、**Voice**(音声)の役割で選んだアカウントと、キャラクターごとの声の割り当てを使います。

- **Read character dialogue**(キャラクターの会話を読み上げる)をオンにすると、声が割り当てられたインポート済みキャラクターの会話を読み上げます。この設定は、新しいワールドの**Lore**(背景設定)のセットアップステップ、または既存のワールドの場合はGacha Forge自体のワールド設定にあります。EngineのキャラクターIDを持たない生成ユニット、NPC、声のないキャラクターは、ワールド設定でこの項目の隣にある**Voice other characters**(ほかのキャラクターも読み上げる、デフォルトはオフ)もオンにしないかぎり読み上げません。その場合は、[NPCのランダムな声](#random-npc-voices)の声を使います。ナレーションと思考は読み上げません。Gacha Forgeが、名前が一致するという理由だけでユニットにほかのキャラクターの声を割り当てることはありません。
- **Voice**の役割が**Off**でなければ、選んだAudioアカウントを使えます。
- 同梱のGameの音楽と効果音には、生成用のアカウントは不要です。新しいトラックを作曲するには、Gacha Forgeで**Generate music and sound effects**(音楽と効果音を生成する)をオンにし、**Audio connection**(オーディオ接続)でMusic & sound effectsのアカウントを選んでください。この欄は、生成がオンのときに表示されます。Home、戦闘、ボス、ストーリーシーン、キャラクターストーリーのトラックは、初めて必要になったときに生成され、その後は再利用されます。これらのリクエストには、自分のサービスのアカウントが使われます。[音楽と効果音の生成](music.md#generate-music-and-sound-effects)を参照してください。
- 右上のミュートボタンは、音楽、会話、効果音をまとめて消音します。Gacha Forgeの見た目の設定には、この3つの個別の音量調整(0を含む)と、自動再生の待ち時間(デフォルトは**3秒**で、テキストの表示と会話の読み上げが終わったあとに始まります)があります。選択肢は引き続きプレイヤーを待ちます。シーンを離れると、会話の読み上げは取り消されます。ワールドを離れると、そのワールドの音声は止まります。

## 関連ガイド

- [Conversationの音声通話とビデオ通話](../conversation/calls.md)
- 2Dと3Dのアバター向けの[音声合成によるリップシンク](../agents/avatars.md#lip-sync-with-text-to-speech)
- [Roleplayモード: はじめに](../roleplay/getting-started.md)
- [Game mode: はじめに](../game/getting-started.md)
- [対応しているAIプロバイダー](../connections/providers-reference.md)
- [キャラクターの作成と編集](../characters/creating-and-editing-characters.md)
- [サーバー設定リファレンス](../CONFIGURATION.md)
