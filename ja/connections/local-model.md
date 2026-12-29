# 内蔵モデルのセットアップ

**Built-in model**(内蔵モデル)は、Marinaraがダウンロードして自分のコンピューターで動かす小さなAIモデルです。APIキーもオンラインのアカウントも必要なく、何もコンピューターの外に出ません。

小さいモデルなので、裏方の補助作業に向いています。トラッカーエージェント(ストーリーの細部を追い続ける補助役)、Game Modeのシーン効果、ロアブックの埋め込み、判定のチェックなどです。良いロールプレイやProfessor Mariによる編集には力不足です。そうした用途には、より高性能なアカウントを使ってください。[AIプロバイダーへの接続](connecting-to-a-provider.md)を参照してください。

**Connections**(接続)パネルの**Built-in**(内蔵)タブにある**On this device**(この端末)に表示されます。Marinaraがその端末で動かせるほかのモデル、**Built-in decision model**(内蔵の判断モデル)、**Built-in model (embeddings)**(内蔵モデル(埋め込み))、内蔵の音声、文字起こしモデルも並びます。そこに**Built-in model**が見当たらない場合は、「Lite」版をインストールしています。Lite版は、ローカルランタイムを含めずに軽量化したビルドです。

## 内蔵モデルをダウンロードする

始める前に、モデルを置ける空きディスク容量とメモリー(RAM)があることを確認してください。サイズは下の表にあります。

1. 上部バーの**Connections**(接続)をクリックし、**Built-in**(内蔵)タブをクリックします。
2. **Built-in model**(内蔵モデル)をクリックします。**Not downloaded**と表示されています。モデルのページが開きます。
3. **Runtime settings**(ランタイムの設定)をクリックします。**Built-in model**というタイトルのウィンドウが開きます。
4. **Which model?**(どのモデル?)でモデルを選びます。**Gemma 4 E2B — Q8 (Best Quality)**には**Recommended**(おすすめ)のタグが付いています。コンピューターのメモリーが少ない場合は、**Q4_K_M**を選んでください。RAMが5.4 GBではなく、約3.4 GBで済みます。
5. 下部の**Download**ボタンをクリックします。ボタンには、**Download 5.0 GB**のようにモデルのサイズが表示されています。
6. 待ちます。ウィンドウには、**Install runtime**(ランタイムをインストール)、**Download model**(モデルをダウンロード)、**Start and test**(起動とテスト)の3つのステップが表示されます。ランタイムとは、モデルを動かすプログラムのことです。ランタイムがない場合、Marinaraは先にそれをインストールします。
7. ウィンドウに、緑の点と一緒にモデル名が表示されたら、**Test**(テスト)をクリックします。**Local test message**(ローカルのテストメッセージ)というタイトルのボックスに、**Succeeded**と、返信にかかった時間が表示されます。
8. **Done**(完了)をクリックします。

**Built-in model**の行には、**Running**などの状態と、担当する役割が表示されるようになります。再起動を求めるメッセージが表示されたら、モデルを使う前にMarinaraを完全に再起動してください。

ウィンドウを開かずにすぐダウンロードするには、**Built-in model**の行の**Download**(ダウンロード)、またはモデルのページの**Download now**(今すぐダウンロード)をクリックします。Marinaraは小さいほうのプリセット(Q4_K_M、Apple Siliconでは4-bit MLX)をダウンロードします。

うまくいかなかった場合:

- **Sidecar runtime install is disabled**(エラーメッセージ)。ランタイムのインストールは保護された操作です。[ランタイムのインストールを許可する](#allow-runtime-installs)を参照してください。
- **Local runtime failed to start**と表示される。[トラブルシューティング](#troubleshooting)を参照してください。
- **Download failed**と表示される。ウィンドウにエラーが表示されます。インターネット接続と空きディスク容量を確認してから、もう一度ダウンロードボタンをクリックしてください。

まだアカウントがない場合、空の**Connections**パネルに**Where do your models come from?**(モデルの入手先はどこですか?)と表示されます。そこの**Built-in model**ボタンでも同じページが開きます。

### 厳選済みプリセット

ウィンドウには、Googleの小さなモデルであるGemma 4 E2Bの、あらかじめ用意された2つのプリセットがあります。Apple Siliconのコンピューターでは、GGUFファイルの代わりにMLX版が使われます。GGUFとMLXは、ローカルモデルの2つのファイル形式です。下のサイズは、ウィンドウに表示される値です(単位はGBで、1 GBは1024 × 1024 × 1024バイトです)。

| プリセット | ダウンロード | 実行時のRAM |
| --- | --- | --- |
| Q8 (Best Quality) | 5.0 GB | 5.4 GB |
| Q4_K_M (Smaller, Faster) | 3.0 GB | 3.4 GB |

Apple Siliconでは、代わりに2つのMLXプリセットが表示されます。

| プリセット | ダウンロード | 実行時のRAM |
| --- | --- | --- |
| 8-bit MLX (Best Quality) | 5.5 GB | 7.0 GB |
| 4-bit MLX (Smaller, Faster) | 3.4 GB | 4.5 GB |

Marinaraがディスク上に保持する内蔵モデルは、常に1つだけです。別のモデルを選ぶと、最初のモデルと置き換わります。あとで切り替えるには、モデルのページを開き、**Runtime settings**(ランタイムの設定)をクリックして、**Built-in model**ウィンドウで**Change model**(モデルを変更)をクリックします。モデルのページでは、**Model**(モデル)の横にあるボタン(**Q8**と**Q4**、それぞれサイズ付き)でプリセットを切り替えられます。その際、先にダウンロードサイズの確認を求められます。

### 自分のモデルを使う

**Your own model**(自分のモデル)では、Hugging Face(公開のモデル共有サイト)のGGUFモデルか、Marinaraを動かしているコンピューター上のファイルを使えます。

1. **Your own model**をクリックし、**Hugging Face**か**File on the server**(サーバー上のファイル)のタブを選びます。
2. **Hugging Face**では、リポジトリー名を`owner/repo`の形式で入力し、**Find files**(ファイルを探す)をクリックします。一覧からファイルを1つ選びます。
3. **File on the server**では、`.gguf`ファイルのフルパスを入力します。Marinaraはファイルをその場所のまま使い、コピーはしません。
4. 下部のボタンをクリックします。ボタンは**Download**です。サーバー上のファイルの場合は**Use this file**(このファイルを使う)です。

Apple Siliconでは、**Find files**が**Validate repo**(リポジトリーを検証)になり、リポジトリーはMLXネイティブである必要があります。サーバー上のGGUFファイルはApple Siliconでも使えます。その場合はMLXではなくllama.cppを使います。

## 内蔵モデルを補助の役割に使う

ダウンロードしたあとで、**Built-in**(内蔵)タブの**Built-in model**(内蔵モデル)をクリックします。そのページには、状態、メモリー使用量、**Used by**(使用先)が表示され、次の操作があります。

| 操作 | 内容 |
| --- | --- |
| **Use for tracker agents (roleplay)**(ロールプレイのトラッカーエージェントに使う) | トラッカーエージェントのためにモデルを動かします。デフォルトはオフです。 |
| **Use for game scene analysis**(ゲームのシーン解析に使う) | 背景、音楽、天候などのGame Modeのシーン効果のためにモデルを動かします。デフォルトはオンです。 |
| **Use the built-in model for all tracker agents**(すべてのトラッカーエージェントに内蔵モデルを使う) | 標準搭載のトラッカーエージェントすべてを、このモデルに向けます。エージェント自体はオンになりません。 |

両方のスイッチがオフの場合、モデルは自動では起動しません。どちらかをオンにしたとき、またはチャットや役割がモデルを使うときに起動します。15分間使われないと、次に必要になるまでMarinaraがモデルをアンロードします。この時間は、ページの**When unused**(使われていないとき)で変更できます。エージェントを有効にする方法は、[Memory Recallとチャットの要約](../agents/memory.md)を参照してください。

Game Modeのセットアップでは、**Scene effects model**(シーン効果のモデル)に内蔵モデルを使えます。[Game Mode: はじめに](../game/getting-started.md)を参照してください。

### ロアブックの埋め込み

埋め込みとは、ロアブックやMemory Recallで意味による検索ができるようにするための数値です。埋め込みには、別のモデルである**Built-in model (embeddings)**(内蔵モデル(埋め込み))を使ってください。[内蔵の埋め込みモデルを使う](#use-the-built-in-embedding-model)を参照してください。

内蔵モデル自体も埋め込みを作れます。ロアブックの**Semantic search (embeddings)**(セマンティック検索(埋め込み))パネルで、ソースとして**Built-in model**(内蔵モデル)を選んでください。ランタイムの設定で**Embedding endpoint**(埋め込みのエンドポイント)を**Mean**にし、先に**Use for tracker agents (roleplay)**(トラッカーエージェントに使う(ロールプレイ))か**Use for game scene analysis**(ゲームのシーン分析に使う)をオンにしてください。オフのままだとリクエストは失敗します。この方法にはGGUFランタイムが必要なため、Apple SiliconのMLXでは動きません。[ロアブックのセマンティック検索](../lorebooks/semantic-search.md)を参照してください。

### Decisionモデル

内蔵モデルをDecisionモデルとして選ぶこともできます。[内蔵モデルを使う](decision-models.md#use-the-built-in-model)を参照してください。内蔵モデルと並行して動く判断専用のモデルについては、[内蔵の判断モデルをインストールする](#install-the-built-in-decision-model)を参照してください。

### チャットモデル

内蔵モデルとチャットするには、次のようにします。

1. ConversationまたはRoleplayのチャットを開き、チャット入力欄のモデルボタン(リンクのアイコン)をクリックします。
2. **Model for this chat**(このチャットのモデル)で、**Built-in model**を選びます。一覧のいちばん下にあります。まだモデルをダウンロードしていない場合は、選ぶとセットアップが開きます。
3. メッセージを送ります。モデルが小さいため、返信が遅い、短い、品質が低いといったことがあります。

<a id="use-the-built-in-embedding-model"></a>

## 内蔵の埋め込みモデルを使う

**Built-in model (embeddings)**(内蔵モデル(埋め込み))は、Marinaraがアカウントなしで自分のコンピューター上で動かす、独立した埋め込みモデルです。ロアブックのセマンティック検索とMemory Recallに使います。内蔵モデルがインストールするllama.cppプログラムで動くため、先に内蔵モデルをダウンロードしてください。

1. 上部バーの**Connections**(接続)をクリックし、**Built-in**(内蔵)タブをクリックします。
2. **Built-in model**(内蔵モデル)をクリックし、**Built-in model (embeddings)**までスクロールします。
3. **Model**(モデル)でモデルを選びます。
4. モデルの名前とサイズが付いた**Download**(ダウンロード)をクリックし、確認します。ウィンドウには、ダウンロードサイズ、使用するメモリー、ライセンスが表示されます。
5. **Use for Embeddings**(埋め込みに使用)をクリックし、**Embeddings**(埋め込み)の役割に設定します。

| モデル | ダウンロード | 向いている用途 |
| --- | --- | --- |
| Qwen3-Embedding-0.6B (**Recommended**(おすすめ)) | 0.64 GB | 高品質なテキスト検索、長い文章 |
| EmbeddingGemma-300M | 0.33 GB | 小型のコンピューター、短い文章 |
| Nemotron-3.5-Embed-1B | 2.06 GB | テキストと画像 |

Nemotron-3.5-Embed-1Bは画像も読み取れます。**Embeddings**モデルにすると、[Knowledge Retrieval](../agents/knowledge-sources.md#search-files-by-page)は見た目の内容からPDFのページを探し、[意味でアセットを照合](../game/game-assets.md#match-assets-by-meaning)は背景画像を調べ、[背景の再利用](../media/illustrator-agent.md#check-pictures-with-a-decision-model)はライブラリーの画像を調べます。必要なメモリーは多くなり(動作中は約3.6 GB)、プロセッサーでは画像1枚の読み取りに約10から15秒かかります。グラフィックカードなら速くなります。コンピューターにまだない場合は、判断モデルが使う新しいllama.cppプログラムも一緒にダウンロードします。ポーランド語には対応していません。

**Runs on**(実行環境)では、**Graphics card**(グラフィックカード。デフォルトで、使えなければプロセッサーに切り替わります)か**Processor only**(プロセッサーのみ)を選びます。**Remove files**(ファイルを削除)は、モデルを停止してファイルを削除します。

モデルは安全に切り替えられます。Marinaraは2つのモデルのベクトルを混ぜません。切り替えたら、ロアブックと記憶をもう一度ベクトル化してください。ファイルのページ、アセットの照合、背景画像については、自動で作り直されます。アカウントの埋め込み設定については、[埋め込み](providers-reference.md#embeddings)を参照してください。

<a id="install-the-built-in-decision-model"></a>

## 内蔵の判断モデルをインストールする

**Built-in decision model**(内蔵の判断モデル)は、Marinaraがダウンロードし、自分のコンピューター上で内蔵モデルと並行して動かす判断専用のモデルです。何もコンピューターの外に出ません。判断モデルには、チャットモデルが使う分とは別にメモリーが必要です。どれをインストールするかは、[内蔵の判断モデルの選び方](decision-models.md#which-built-in-decision-model)を参照してください。

1. 上部バーの**Connections**(接続)をクリックし、**Built-in**(内蔵)タブをクリックします。
2. **Built-in model**(内蔵モデル)をクリックし、**Built-in model (decisions)**(内蔵モデル(判断))までスクロールします。Lite版では、このページは判断モデル専用です。
3. **Model**(モデル)一覧でモデルを選びます。その下に説明、**Answers**(回答)と**Reads**(読み取れるもの)([モデルのページに表示される内容](decision-models.md#what-a-model-page-lists)を参照)、対応言語、ライセンスが表示されます。
4. モデルの名前とサイズが付いた**Download**(ダウンロード)をクリックします。サイズ、ハードウェアの適合判定、ライセンスを確認してください。確認するまでは何もダウンロードされません。
5. **Use for Decision**(判断に使う)をクリックするか、**Jobs**(役割)タブで**Decision**(判断)をクリックし、**Built-in model (decisions)**を選びます。

ダウンロードを始める前に、Marinaraはコンピューターでモデルが動くかを確認します。確認するのは、システム、プロセッサーの機能、グラフィックカードとそのライブラリー、空きメモリーです。動かせないモデルも一覧には残り、**(cannot run here)**と理由が表示されます。

一度動かしたモデルのページには、**On this computer**(このコンピューター上)として、その環境でかかった時間も表示されます。チャット数ターン分と、対応するモデルでは画像や動画クリップの処理時間です。自分のコンピューターで測った時間なので、判定文で画像の確認を求めると、どれほど遅くなるかがわかります。

切り替えるには、一覧で別のモデルを選びます。以前ダウンロードしたモデルには**(downloaded)**と表示され、**Use this model**(このモデルを使う)で再ダウンロードせずに切り替えられます。

ページ上のほかの操作:

- **Turn off**(オフにする)は、ファイルを残してモデルを停止します。**Turn on**(オンにする)で再び起動します。
- **Runs on**(実行環境)では、NVIDIAカードが複数あるコンピューターで、使うカードを選びます。変更するとモデルが停止し、新しいカードで再び起動します。
- **Starts**(起動)は、デフォルトの**When an agent first needs it**(エージェントが初めて必要としたとき)か、**With Marinara**(Marinaraと同時)を選べます。
- **Install from a repository**(リポジトリーからインストール)には、Hugging Face上の判断モデルを`owner/model-name`の形式で指定します。Open-Jevのチェックポイント、判断モデルであることを宣言したGGUF、ValenのGGUFパッケージに対応しています。GGUFのサイズを指定するには、名前の後に`:Q8_0`を付けてください。**Check**(確認)をクリックします。Marinaraはファイル自身に記載された情報を読み取り、サイズとライセンスを表示します。Marinaraがリポジトリーを検証できない場合は、そのリポジトリーを拒否し、理由を知らせます。その後、**Download and install this one**(これをダウンロードしてインストール)をクリックしてください。
- **Remove files**(ファイルを削除)は、モデルとそのランタイムを削除します。
- **Reinstall**(再インストール)は、インストール済みのモデルのファイルやランタイムがないか古くなっていて、起動できないときに表示されます。通常はアップデート後に起こります。モデルには**Needs reinstall**と表示されます。再インストールでは、ダウンロード済みで完全なファイルを残すため、通常はランタイムだけを再ダウンロードします。

モデルは起動後の最初の回答が遅くなるため、Marinaraは読み込み中にウォームアップ用の質問を1つ送ります。それに失敗してもモデルは起動しますが、最初の実際の質問で待ち時間が発生します。起動直後にモデルが停止した場合は、必要な機能がプロセッサーにないなどの理由がページに表示されます。

## ランタイムの設定

開くには、モデルのページで**Runtime settings**(ランタイムの設定)をクリックするか、**Built-in model**(内蔵モデル)ウィンドウで**Settings**(設定)をクリックします。設定は4つのグループに分かれています。ドロップダウンとスイッチは、すぐに保存されます。数値の欄は、**Apply settings**(設定を適用)をクリックしたときに保存されます。**Physical batch size**(物理バッチサイズ)と**Custom GPU layers**(GPUレイヤー数を指定)には、それぞれ専用の**Apply**(適用)があります。

**Speed**(速度)

| 設定 | デフォルト | 内容 |
| --- | --- | --- |
| **Runtime target**(ランタイムの対象) | Auto detect | Marinaraがどのグラフィックスカードの系統向けにインストールするか。 |
| **GPU offload**(GPUオフロード) | Auto offload | どれだけの処理をグラフィックスカードに任せるか。**Auto offload**、**CPU only**、**Custom GPU layers**(1から1024)から選びます。 |

**Memory**(メモリー)

| 設定 | デフォルト | 内容 |
| --- | --- | --- |
| **Context window**(コンテキストウィンドウ) | 8192 | モデルが一度に読む文章の量(トークン数)。512以上。 |
| **KV cache type**(KVキャッシュの種類) | f16 | モデルが読んだ内容をどう保存するか。f16、q8_0、q4_0から選びます。後の2つはメモリーの使用量が少なく、Flash Attentionへの対応が必要です。 |

**Replies**(返信)

| 設定 | デフォルト | 内容 |
| --- | --- | --- |
| **Max response tokens**(返信の最大トークン数) | 4096 | モデルが書ける返信の最大の長さ。64以上。 |
| **Temperature** | 0.3 | 返信のランダムさ。0から2。 |
| **Top P** | 0.95 | 単語選択の制限。0より大きく、1以下。 |
| **Top K** | 64 | 単語選択の制限。0から500。 |

**Expert**(上級者向け)

| 設定 | デフォルト | 内容 |
| --- | --- | --- |
| **Native tool calls**(ネイティブのツール呼び出し) | On | モデルにツールを使わせます。Professor Mariとカスタムエージェントには、これをオンにする必要があります。 |
| **At once**(同時処理数) | Auto | モデルが同時に処理するリクエストの数です。リクエストごとに、コンテキストのコピーをメモリーに保持します。**Auto**(自動)は2つ分の空きがあれば2、なければ1を選び、**Auto (2 now)**のように選んだ数を表示します。1、2、3、4、6、8から選ぶこともできます。 |
| **Embedding endpoint** | None | ロアブック検索のために、モデルがテキストを数値に変える方法。ロアブックの埋め込みには**Mean**を選びます。 |
| **Physical batch size** | 512 | ロアブックの埋め込みの1バッチあたりのテキスト量。128から32768。長いエントリーが失敗するときは値を上げてください。Gemmaでは、多くの場合1024で動きます。 |

システムによって異なる設定もあります。

- WindowsとLinux (x64)の**Runtime target**では、Auto detect、NVIDIA GPU、AMD GPU、Intel GPU、Vulkan GPU、CPU only、System llama-serverを選べます。ほかのシステムでは選択肢が少なくなります。
- Apple Siliconでは、MLXがアクセラレーターを自動で選びます。**Runtime target**と**GPU offload**には説明だけが表示され、**KV cache type**、**Native tool calls**、**Embedding endpoint**、**Physical batch size**は表示されません。
- **Max response tokens**は、Game Modeのシーン解析には上限を設けません。シーン解析には独自の上限があります。
- **Expert**の**Diagnostics**(診断)には、ランタイムのビルド、検出されたグラフィックスカード、最後の起動コマンドが表示されます。

<a id="allow-runtime-installs"></a>

### ランタイムのインストールを許可する

ランタイムのインストールと再インストールは、保護された操作です。Windowsのワンクリックインストール版では、自動的に許可されます。macOS、Linux、Dockerでは、次のどちらかを行ってから、もう一度試してください。

- **Settings → Advanced → Server & Updates → Admin Access**(設定 → 詳細設定 → サーバーとアップデート → 管理者アクセス)で管理者用シークレットを入力します。管理者用シークレットとは、リスクのある操作に使う2つ目のパスワードです。サーバーのコンピューター上の**Admin Access**で作成するか、サーバーの`.env`ファイルに`ADMIN_SECRET`として設定します。[Admin Access](../REMOTE_ACCESS.md#admin-access-and-privileged-actions)を参照してください。
- サーバーの`.env`ファイルに`SIDECAR_RUNTIME_INSTALL_ENABLED=true`を追加し、Marinaraを再起動します。`.env`ファイルは、Marinaraのフォルダーにあるテキストファイルです。[.envファイルの編集](../CONFIGURATION.md#edit-the-env-file)を参照してください。

Marinaraがダウンロードするのは、使っているリリースで承認されたllama.cpp、MLX、uvのバージョンだけです。何かを実行する前に、各ファイルのサイズとSHA-256チェックサムを確認します。

## ローカル音声モデル

**Local speech model**(ローカルの音声モデル。**Built-in**(内蔵)タブでは**Built-in model (dictation)**(内蔵モデル(文字起こし)))は、Conversationの通話のために、自分のコンピューター上で声をテキストに変換します。これはWhisperモデル、つまり音声をテキストに変換するモデルです。**Agents → Agent Organizer**でインストールする**Calls**エージェントパッケージが必要です。

1. 上部バーの**Connections**(接続)をクリックし、**Built-in**(内蔵)タブをクリックします。
2. **Built-in model (dictation)**をクリックします。
3. **Model**(モデル)でモデルを選びます。
4. モデルの名前とサイズが付いた**Download**(ダウンロード)をクリックします。
5. ダウンロードが終わるまで待ちます。Callsを使う前に、Marinaraを完全に再起動してください。

| モデル | ダウンロード | 実行時のRAM |
| --- | --- | --- |
| Whisper Tiny (Multilingual) | 約180 MB | 約350 MB |
| Whisper Base (Multilingual) | 約320 MB | 約650 MB |

スマートフォンや古いコンピューターでは、まずTinyがおすすめです。Baseは聞き取りにくい音声でも精度が上がりますが、起動は遅くなります。ダウンロードしたモデルを削除するには、モデルのページの**Remove files**(ファイルを削除)をクリックします。同じ選択肢は、**Jobs**(役割)タブの**Dictation**(音声入力)の役割の設定にある**Local speech model**の下にもあります。Callsをアンインストールしても削除されます。

音声はコンピューターの外に出ません。チャットモデルに送られるのはテキストだけです。通話で使うには、通話の音声入力をLocal Whisperに設定します。[Conversationの音声通話とビデオ通話](../conversation/calls.md)を参照してください。代わりに**Dictation**の役割の設定に自分の音声認識サーバーを入力すると、通話では音声がそのサーバーに送られます。[自分の音声認識サーバーを使う](../conversation/calls.md#use-your-own-speech-to-text-server)を参照してください。

<a id="troubleshooting"></a>

## トラブルシューティング

| 症状 | 対処 |
| --- | --- |
| **Sidecar runtime install is disabled**(エラーメッセージ)。 | [ランタイムのインストールを許可する](#allow-runtime-installs)を参照してください。 |
| **Local runtime failed to start**と表示される。ウィンドウにエラーとログファイルのパスが表示されます。モデルのページには**Local runtime unavailable**と表示されます。 | **Retry startup**(起動を再試行)をクリックします。それでも失敗する場合は、**Reinstall runtime**(ランタイムを再インストール)をクリックするか、別の**Runtime target**(ランタイムの対象)を選びます。**Continue without local AI**(ローカルAIなしで続ける)をクリックすると、補助用のスイッチがオフになり、モデルなしでMarinaraを使い続けられます。 |
| ランタイムのダウンロードで、サイズかSHA-256の不一致が報告される。 | Marinaraはそのファイルを破棄しています。Marinaraをアップデートしてから、もう一度試してください。それでも失敗する場合は、そのファイルを自分で開かないでください。ランタイムの対象とエラーを報告してください。 |
| ロアブックの検索で、ローカルモデルが有効になっていないと表示される。 | **Use for tracker agents (roleplay)**(ロールプレイのトラッカーエージェントに使う)か**Use for game scene analysis**(ゲームのシーン解析に使う)をオンにしてから、もう一度ベクトル化してください。 |
| Game Modeのバナーに**Local scene helper failed to start**と表示される。 | バナーの**Open Local AI Model**(ローカルAIモデルを開く)をクリックすると、再試行、モデルの切り替え、ローカルのシーン解析のオフができます。 |

さらに詳しい情報は、[Marinara Engineのトラブルシューティング](../TROUBLESHOOTING.md)を参照してください。

## 関連ガイド

- [AIプロバイダーへの接続](connecting-to-a-provider.md)
- [Decisionモデル](decision-models.md)
- [ローカルモデルやセルフホストモデルへの接続](local-self-hosted.md)
- [Memory Recallとチャットの要約](../agents/memory.md)
- [Conversationの音声通話とビデオ通話](../conversation/calls.md)
- [Game Mode: はじめに](../game/getting-started.md)
- [ロアブックのセマンティック検索](../lorebooks/semantic-search.md)
