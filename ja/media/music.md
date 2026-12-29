# Music DJ: Spotify、YouTube、ローカルの音楽

**Music DJ**は、シーンに合った背景音楽を流します。このガイドでは、Spotify、YouTube、手元の音声ファイルをつなぐ方法、音楽プレイヤーの使い方、Game modeとConversationで音楽を使う方法を説明します。

Music DJが流すのは、すでにある曲です。Marinaraに新しい音楽や効果音を作らせるには、[音楽と効果音を生成する](#generate-music-and-sound-effects)を参照してください。

## Music DJとは

**Music DJ**は、任意でダウンロードするエージェントです。エージェントとは、チャットの裏側で動くヘルパーです。Music DJは返信のたびにシーンの雰囲気を読み取り、それに合った音楽を流せます。

始める前に: **Agents**(エージェント)を開き、**Agent organizer**を選んで**Music DJ**をインストールしてください。インストール直後はオフです。ほかのエージェントと同じように、チャットごとにオンにします。Roleplayのチャットで使えるほか、Game modeでは専用のトグルで([Game modeでのMusic DJ](#music-dj-in-game-mode))、Conversationでは**Music**コマンドで([ConversationのMusicコマンド](#the-conversation-music-command))使えます。

再生するソースは3つあります。任意のエージェント**Procedural Music**を追加すると、自分で音楽を作曲する4つ目のソース**Procedural**が加わります。

| ソース | 必要なアカウント | 費用 | 向いている用途 |
| --- | --- | --- | --- |
| **Spotify** | 自分のSpotifyアカウントと、再生用のSpotify Premium | 設定は無料、再生にはPremiumが必要 | 自分のデバイスで、実在の曲を曲名どおりに流す |
| **YouTube** | 無料のGoogle APIキー | 無料 | ログインもPremiumも不要で再生する |
| **Custom** | 不要 | 無料 | 自分の音声ファイルを流す |

有効なソースは、上部バーに固定される小さな**Music player**(音楽プレイヤー)として表示されます。スマートフォンや幅の狭いウィンドウでは、ドラッグして動かせる小さな丸いウィジェットになります。

Music DJの設定は、共通の1か所で行います。右側の**Agents**パネルを開き、**Music DJ**を開きます。ミニプレイヤーの歯車アイコン(ツールチップは**Music DJ setup**)をクリックしても開けます。

### 音楽ソースの選択

**Music DJ**の編集画面では、**Music player**欄に**Spotify**、**YouTube**、**Custom**など、ソースごとのボタンがあります。その下の行に、どのプレイヤーが有効かが表示されます。たとえば「Visible player: Spotify. Saved provider: Spotify.」のように表示されます。この選択はアプリ全体で共有され、チャットごとには保存されません。**Custom**で再生するフォルダーは、チャットやキャラクターごとに変えられます。[チャットやキャラクターごとに別のフォルダーを使う](#use-a-different-folder-for-a-chat-or-character)を参照してください。

## Spotifyの設定

Spotifyでは、自分で作る無料のSpotifyデベロッパーアプリを使います。貼り付けるのは**Spotify Client ID**だけです。クライアントシークレットはありません。

1. **Music DJ**の編集画面で、**Spotify connection**を探します。
2. アプリに表示されるリンクから**Spotify Developer Dashboard**を開きます。
3. 新しいアプリを作成し、「Web API」を選びます。
4. そのアプリのRedirect URIsに、アプリ内の設定ボックスの手順3でMarinaraが表示するリダイレクトアドレスを、そのまま追加します。リダイレクトアドレスとは、ログイン後にSpotifyが戻る先のアドレスです。
5. **Client ID**をコピーし、**Spotify Client ID**に貼り付けます。
6. エージェントを保存し、**Connect Spotify account**(Spotifyアカウントの接続)をクリックします。

Spotifyのログインと許可のウィンドウが開きます。許可すると、短い成功ページが表示されて閉じます。Marinaraには、緑色の**Connected to Spotify**のバッジが表示されます。**Disconnect**(接続を解除)を押すと、保存した接続が削除されます。

> **Note:** 再生、一時停止、スキップ、音量の操作には、Spotify Premium(有料プラン)が必要です。無料のアカウントでも接続はできます。トークンは自動的に更新されます。

うまくいかなかった場合: 別のコンピューターでは、ログインウィンドウが失敗することがあります(下記を参照)。それ以外の場合は、リダイレクトアドレスが完全に一致しているかを確認してください。

### Spotifyのデバイス

Spotifyは、スマートフォン、デスクトップのSpotifyアプリ、アプリ内プレイヤーなどのデバイスを通じて再生します。

- デスクトップでは、ミニプレイヤーのノート型コンピューターのアイコン(**Enable Marinara player**または**Use Marinara player**)をクリックすると、ブラウザーのタブが「Marinara Engine」という名前のSpotifyデバイスになります。タブでのストリーミングにはPremiumが必要です。
- モバイルでは、プレイヤーはスマートフォン自身のSpotifyデバイスを優先するため、音楽はバックグラウンドのタブではなくスマートフォンで再生されます。
- デバイスが遠隔からの音量操作に対応していない場合、スライダーの代わりに**Use device volume**が表示されます。デバイス本体の音量ボタンを使ってください。

### 別のコンピューターで動かしているSpotify

Spotifyが受け付けるリダイレクトアドレスは、安全な`https://`か、ループバックアドレスの`http://127.0.0.1`(同じコンピューター)だけです。Marinaraを別のコンピューターで、暗号化なしの`http`で動かしている場合、ログインウィンドウが失敗することがあります。対処法は2つあります。

- 接続の途中で、**Connect Spotify account**の下にある「Browser couldn't reach the callback?」を開きます。失敗したウィンドウのアドレスをすべてコピーしてボックスに貼り付け、**Complete connection**をクリックします。
- または、リダイレクトアドレスを環境変数(起動時に読み込まれるサーバーの設定)で固定します。

```text
SPOTIFY_REDIRECT_URI=https://your-address/api/spotify/callback
```

[サーバー設定リファレンス](../CONFIGURATION.md)を参照してください。

### Spotifyが曲を選ぶ範囲を決める(Roleplay)

Music DJがRoleplayのチャットで動いているとき、そのカードには**Spotify source**(Spotifyのソース)の一覧があります。

- **Liked Songs**: 保存済みの曲から優先的に選びます。
- **Playlist**: 1つのプレイリストの中だけから選びます。プレイリストは**Playlist**の一覧で選びます。
- **Artist**: 1人のアーティストの周辺を探します。アーティストは**Artist**欄に入力します。
- **Any Spotify**: 場面に検索が合うときは、DJにSpotify検索を使わせます。

<a id="set-up-youtube"></a>

## YouTubeの設定

YouTubeモードには、無料のYouTube Data APIキーが必要です。APIキーとは、Marinaraが代わりにサービスを使えるようにする秘密の文字列です。YouTubeへのログインもPremiumも必要ありません。

1. **Music DJ**の編集画面で、**YouTube connection**を探します。
2. アプリのリンクから**Google Cloud Console**を開き、プロジェクトを作成するか、既存のものを選びます。
3. **YouTube Data API v3**を有効にします。
4. Credentials、Create credentials、API keyの順に進みます。
5. キーを**YouTube Data API key**に貼り付けます。
6. **Save key**(キーの保存)をクリックします。ボタンの表示が**Update key**に変わり、緑色の「API key configured」のバッジが表示されます。**Remove**を押すと、キーが削除されます。

キーには制限をかけないままにするか、APIによる制限だけをかけてYouTube Data API v3に限定してください。HTTPリファラーによる制限はかけないでください。検索はサーバー側で実行されるため、リファラー制限をかけると検索が通らなくなります。アプリの説明によると、無料のクォータ(1日に約100回の検索)は個人のDJには十分です。この数値はアプリの表示によるもので、変わる可能性があります。キーはサーバーに暗号化して保管されます。

## 自分の音楽ファイルを使う

Customモードでは、Marinaraを動かしているコンピューターの音声ファイルを再生します。対応する形式は`.mp3`、`.ogg`、`.wav`、`.flac`、`.m4a`、`.aac`、`.webm`です。

**Music DJ**の編集画面で、**Custom music library**を探します。ここには**Use game assets music folder**というスイッチが1つあります。

- **On**(オン): CustomモードはGame assetsにアップロードした音声を読み込みます。Game assetsは、Game mode用のMarinaraの素材ライブラリーです。**Game assets music folder**でフォルダーを指定します。ライブラリー全体なら`music`、サブフォルダーなら`music/combat`のように入力します。**Open folder**を押すと、サーバーのコンピューター上でそのフォルダーが開きます。
- **Off**(オフ): Customモードはサーバーのデバイス上のフォルダーを読み込みます。**Select folder**を押すと、サーバーのコンピューターでフォルダー選択画面が開きます。**Default music folder on this device**にパスを貼り付けてもかまいません。専用のフォルダーがないチャットは、すべてこのデフォルトのフォルダーを使います。

Game assetsの外にあるフォルダーから再生するには、サーバー上でのローカルアクセスが必要です。入力したフォルダーのパスを保存するにも、フォルダー選択画面と同じアクセスが必要です。ログインや管理用のシークレットなしで別のデバイスから使っている場合、どちらもブロックされることがあります。[リモートアクセス: ログインとIP許可リスト](../REMOTE_ACCESS.md)を参照してください。

<a id="use-a-different-folder-for-a-chat-or-character"></a>

### チャットやキャラクターごとに別のフォルダーを使う

チャットやキャラクターには、それぞれ専用の音楽フォルダーを持たせられます。これにより、物語ごとに別のサウンドトラックを流せます。キャラクターのフォルダーは、そのキャラクターだけが参加するすべてのチャットで再生されます。

1. チャットを開き、**Chat settings**(チャット設定)を開きます。
2. **Music DJ**の設定で**Custom**プレイヤーを選んだ状態で、**Apply to**(適用対象)を開き、フォルダーの保存先を選びます。
3. **Choose folder**(フォルダーを選択)をクリックするか、**Music folder on this device**(この端末の音楽フォルダー)にパスを貼り付けます。

| Apply to | フォルダーを使うチャット |
| --- | --- |
| **This chat**(このチャット) | このチャットだけです。分岐は同じフォルダーで始まり、あとから変更できます。 |
| キャラクターの名前 | そのキャラクターだけが参加するすべてのチャットです。キャラクターが1人のチャットでだけ表示されます。 |
| **All chats (default)**(すべてのチャット、デフォルト) | 専用のフォルダーがないすべてのチャットです。**Music DJ**の編集画面で設定したデフォルトのフォルダーです。 |

Music DJは、最初に見つかったフォルダーを使います。探す順番は、このチャットのフォルダー、キャラクターのフォルダー、デフォルトのフォルダーです。グループチャットでは、キャラクターのフォルダーは使われません。デフォルトのソースがGame assetsの場合でも、Music DJはチャットやキャラクターのフォルダーから再生します。

この端末上にそのチャット専用のフォルダーがなく、チャットがGame assetsから再生しているあいだは、**This chat**を選ぶと**Game assets music folder**(ゲームアセットの音楽フォルダー)も表示されます。`music/combat`のようなGame assetsのサブフォルダーを入力すると、このチャットだけでそのフォルダーが再生されます。空欄のままにすると、デフォルトが使われます。

**In use:**には、このチャットで再生するフォルダーと、その出どころが表示されます。出どころは**This chat**、**From**とキャラクターの名前、**Default**のどれかです。

- **Use default**(デフォルトを使用)は、このチャットのフォルダーの指定を外します。そのあと、チャットではキャラクターのフォルダーか、デフォルトのフォルダーが再生されます。
- **Unlink from**(リンクを解除)とキャラクターの名前が書かれたボタンは、そのキャラクターのフォルダーの指定をすべてのチャットから外します。

チャットにMusic DJを追加するときにも、同じ**Apply to**の選択肢が表示されます。チャット専用のフォルダーは、チャットのエクスポート、設定プロファイル、**Export profile**のファイルには含まれません。エージェントのエクスポートには、デフォルトのフォルダーとキャラクターのフォルダーが含まれません。どのパスもこのサーバー上のファイルを指しているため、そのパスは別のサーバーでは機能しません。

## 音楽プレイヤーの使い方

**Music player**は、デスクトップでは上部バーの小さなバッジ、モバイルではドラッグできるウィジェットです。表示と非表示を切り替えるには、**Settings → General → App behavior**(設定 → 一般 → アプリの動作)を開き、**Music player**をオンまたはオフにします。デフォルトではオンです。Music DJかProcedural Musicをインストールするまで、このスイッチはオフのままで、プレイヤーも表示されません。

新しいプロファイルでは、ソースは最初**YouTube**になっています。ソースは、プレイヤーの丸いソース切り替えボタン(ツールチップは「Switch to ... player」)、編集画面の**Music player**のボタン、チャットの**Music DJ**設定のどれかで変更できます。

プレイヤーには、曲のカバー画像またはサムネイル、タイトル、アーティスト名またはチャンネル名が表示されます。操作できる内容は、ソースによって変わります。

- **Spotify**: シャッフル、**Previous**、再生と一時停止、**Next**、リピート、ミュート付きの音量、**DJ**、ノート型コンピューターのアイコンの**Marinara player**ボタン、**Music DJ setup**の歯車。Spotifyが接続されていないときは、プレイヤーに「Spotify not connected」と表示されます。歯車をクリックして接続してください。
- **YouTube**: 再生と一時停止、16:9の小さな動画パネルを開く矢印、**Stop**、ミュート付きの音量。
- **Custom**: 再生と一時停止、**Stop**、ミュート付きの音量。

AndroidアプリやiPhoneアプリが端末自体でMarinaraを動かしている場合、YouTubeはプレーヤーが見えている間だけ再生されます。プレーヤーは、最初の曲と一緒に上部バーの下に開きます。何かに隠れたとき、アプリを離れたとき、**Pause and hide video**(一時停止して動画を隠す)をクリックしたときに一時停止し、また見えるようになると続きを再生します。iPhoneアプリのプレーヤーには音量の調節がありません。iOSでは、アプリからYouTubeの音量を変えられないためです。iPhoneやiPadの音量ボタンを使います。

## DJ Mari: AIによるプレイリスト作成

Spotifyのミニプレイヤーにある**DJ**ボタン(「DJ Mari composes a playlist for you!」)は、テーマに沿ったプレイリストを作ります。DJ Mariは、ペルソナ、いちばんよく使うキャラクター、すべてのチャットの最近のやり取りをもとに、接続済みのAIモデルにプレイリストを作らせます。見つかった曲は、「DJ Mari」と当日の日付を組み合わせた名前の新しいSpotifyプレイリストに追加され、そのプレイリストの再生が始まります。

DJ Mariに必要なものは2つです。

- **Music DJ**エージェントにモデルが割り当てられていること。割り当てがないと、「Configure a model connection on the Music DJ agent before using DJ Mari.」と表示されます。[AIプロバイダーへの接続](../connections/connecting-to-a-provider.md)を参照してください。
- 一致するSpotifyの曲が少なくとも25曲あること。DJ Mariは最大50曲を選びます。一致する曲が25曲に満たない場合は、Liked Songsを増やしてからやり直すようDJ Mariが案内します。

成功すると、「DJ Mari playlist is ready」と**Open playlist**ボタンが表示されます。

<a id="music-dj-in-game-mode"></a>

## Game modeでのMusic DJ

Game modeには、Game assetsを使った独自の背景音楽があります。代わりにMusic DJを使うには、Gameの設定で**Music DJ**トグル(「Use the Music DJ for this game instead of local music assets」)をオンにします。デフォルトではオフです。Gameの設定で選ぶのは、Spotify用の**Music source**(音楽のソース)だけです。Roleplayと同じ**Spotify**、**YouTube**、**Custom**の選択肢と設定欄は、ゲームの**Chat settings**の**Music DJ**カードにあります。

Spotifyの場合は、シーンのたびに、サーバーが選んだソースから実在する候補曲の短いリストを作り、AIがその中から1曲を選びます。これにより、AIが存在しない曲を作り出すことを防ぎます。Game modeでは、一度に1曲をループ再生します。現在のシーンの曲を選び直すには、**Game controls**(ゲームの操作)を開き、**Retry Music DJ**を選びます。[Gameの操作](../game/getting-started.md#the-games-controls)を参照してください。

<a id="the-conversation-music-command"></a>

## ConversationのMusicコマンド

Conversationでは、Music DJをエージェントとして追加できません。代わりに、キャラクターが**Music**コマンドで曲を流します。

1. チャットの**Commands**(コマンド)セクションを開き、親となる**Commands**トグルをオンにします。
2. **Music**(「Let characters play songs through the active music player」)をオンにします。

これで、キャラクターはSpotify向けに曲名を挙げたり、YouTube向けに曲の雰囲気を書いたりでき、Marinaraが有効なソースで再生します。Music DJのインストールは必要ですが、チャットで有効にする必要はありません。このコマンドに必要なのは、Spotifyの接続か、保存済みのYouTubeキーだけです。Spotifyが接続されていない場合や再生の権限がない場合、Spotify向けの曲コマンドは何も起こさず、エラーも表示しません。

<a id="generate-music-and-sound-effects"></a>

## 音楽と効果音を生成する

Marinaraは、Music DJを使わずに、新しいインストゥルメンタルの音楽や効果音を作ることもできます。Game modeとGacha Forgeは両方を作り、Roleplayの**Sound cues**(効果音の合図)は効果音を作ります。それには、ElevenLabs、SunoAPI、または自分の互換サーバーの**Music & sound effects**(音楽と効果音)のアカウントが必要です。追加するには、**Connections → Add account**(接続 → アカウントの追加)を開き、**Music**(音楽)をクリックします。[Music & sound effectsのアカウントを追加する](../connections/connecting-to-a-provider.md#adding-a-music--sound-effects-account)と[生成される効果音と音楽](../game/game-assets.md#generated-sound-effects-and-music)を参照してください。

<a id="game-music-and-sound-effects-on-a-compatible-audio-server"></a>

### 互換オーディオサーバーでのGameの音楽と効果音

1. **Connections → Add account**(接続 → アカウントの追加)で、**Music**(音楽)、**Own music server**(自分の音楽サーバー)の順にクリックします。**Server address**(サーバーアドレス)とキーを入力し、**Connect**(接続)をクリックします。アカウントのモデルエディターが開きます。既存の**Music & sound effects**(音楽と効果音)アカウントを変更する場合は、**Edit model**(モデルを編集)で開き、**Custom compatible server**(カスタム互換サーバー)を選びます。
2. アドレスとキーを確認し、音楽や効果音のサーバーのモデルを入力します。
3. **Generation API format**(生成APIの形式)を設定し、サーバーが提供するエンドポイントパスを入力します。パスが空欄の機能は使えません。
4. **Music generation**(音楽生成)、**Sound-effect generation**(効果音生成)、または両方をオンにします。
5. Gameのセットアップまたはゲームのオーディオ設定で、このアカウントを選びます。音声用のアカウントは、**Voice**(音声)の役割の音声設定で、別に選んだままにしてください([Text to speech (TTS)の設定](tts-setup.md)を参照)。

エンドポイントパスは、アカウントのBase URLに追加されます。`http://localhost:8002/v1`の場合、`chat/completions`を使うと`/v1/chat/completions`に届きます。ローカルのHTTPエンドポイントには、`.env`で`TTS_LOCAL_URLS_ENABLED=true`を設定する必要があります。

対応するAPI形式は2つあります。

- **Prompt JSON → MP3 audio**(プロンプトJSON → MP3音声)は、`{ "model": "your-model", "prompt": "the requested sound", "duration": 5, "response_format": "mp3" }`をPOSTし、MP3のバイト列を受け取ります。Gameの音楽には、場面に応じた曲の長さ(デフォルトは120秒)を使います。効果音は5秒で要求します。NanoGPTの場合は、アドレスに`https://api.nano-gpt.com/api/v1`、エンドポイントパスに`audio/speech`を使います。プロンプトは、NanoGPTが読み取るフィールドに入れて送られます。長さを指定するフィールドはないため、曲の長さは`google/lyria-4`などのモデルが決めます。
- **Chat Completions → inline audio (ACE-Step compatible)**(Chat Completions → インライン音声(ACE-Step互換))は、`model`、ユーザーの`messages`エントリー1つ、`stream: false`、そして`duration`、`instrumental: true`、`format: "mp3"`を含む`audio_config`をPOSTします。`choices[0].message.audio`内のインラインMP3を受け取ります。形式は、base64データURLを含むACE-Stepの音声URL配列、またはbase64の`data`を含むオブジェクトです。[ACE-Step互換APIの仕様](https://github.com/ace-step/ACE-Step-1.5/blob/main/docs/en/Openrouter_API_DOC.md)を参照してください。リモートの結果URLと非同期ジョブAPIには対応していません。

サーバーが実装している機能だけをオンにしてください。OpenAI互換の音声エンドポイントがあるだけでは、音楽や効果音にも対応しているとは限りません。Infermaticなどのサービスでは、これらの形式のいずれかを提供するか、アダプターを用意する必要があります。ElevenLabsやSunoAPIのネイティブな生成には、**Music & sound effects**で該当する生成元を使ってください。[アカウントのリファレンス](../connections/providers-reference.md#music--sound-effects)を参照してください。

場面に応じた音楽は、エリアや遭遇の段階ごとに一度だけ生成され、再利用されます。繰り返す効果音には音声キャッシュを使います。生成に失敗しても、キャッシュ済みの音声は使えるままで、再試行できます。

## トラブルシューティング

- **ミニプレイヤーが見当たらない**: **Settings → General → App behavior**(設定 → 一般 → アプリの動作)で**Music player**をオンにします。
- **Spotifyで何も再生されない**: 再生にはSpotify Premiumと、動作中のSpotifyデバイスが必要です。どれかのデバイスでデスクトップアプリを開くか、デスクトップで**Enable Marinara player**をクリックします。
- **別のコンピューターでSpotifyのログインウィンドウが失敗する**: 「Browser couldn't reach the callback?」の貼り付けボックスを使うか、サーバーに`SPOTIFY_REDIRECT_URI`を設定します。
- **YouTubeの検索が失敗する**: プロジェクトで**YouTube Data API v3**が有効になっていること、キーにHTTPリファラー制限がかかっていないことを確認します。1日のクォータに達した場合は、翌日にやり直すか、別のキーを使います。
- **リモートアクセスで、デバイスのフォルダーからCustomの音楽が再生されない、または入力したフォルダーのパスが保存されない**: どちらにも、サーバー上でのローカルアクセスが必要です。[リモートアクセス: ログインとIP許可リスト](../REMOTE_ACCESS.md)を参照してください。
- **チャットで違うフォルダーが再生される**: チャットの**Music DJ**の設定で**In use:**を確認します。**This chat**(このチャット)のフォルダーはキャラクターのフォルダーより優先されるため、もう一度キャラクターのフォルダーを使うには**Use default**(デフォルトを使用)をクリックします。
- **Conversationでキャラクターの曲コマンドが効かない**: Spotifyを接続するかYouTubeキーを保存し、**Commands**と**Music**のトグルがオンになっていることを確認します。

## 関連ガイド

- [ダウンロードできるエージェント一覧](../agents/built-in-agents.md)
- [エージェント: チャットを支えるAIヘルパー](../agents/agents-overview.md)
- [AIプロバイダーへの接続](../connections/connecting-to-a-provider.md)
- [ゲームアセット](../game/game-assets.md)
- [Conversationモード: はじめに](../conversation/getting-started.md)
