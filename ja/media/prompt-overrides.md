# 画像と動画のPrompt Overrides

Marinaraが画像や動画クリップを作るときは、テンプレートから画像モデルや動画モデルに送るプロンプトを作成します。Prompt Overridesでは、そのテンプレートを編集し、ポートレート、自撮り、スプライト、シーンの絵、Storyboard、動画クリップをモデルにどう説明するかを変えられます。

これらのテンプレートは、画像と動画だけに影響します。例外は2つの**Noodle Timeline**テンプレートで、Noodleの投稿の書き方を変えます。チャットモデルに送る内容を変えるには、代わりにプリセットを編集してください。[プリセットエディターとプロンプト管理](../prompts/presets.md)を参照してください。

スプライトとは、表情やポーズなどを描いたキャラクターの立ち絵です。絵コンテとは、Game Modeの1ターン、または完了したRoleplayのエピソードから作られる、挿絵付きのコマの集まりです。

始める前に: Prompt Overridesが関係するのは、画像や動画を生成する機能だけです。先に画像生成や動画生成のアカウントが必要です。アカウントがなければ、テンプレートは使われません。[画像生成プロバイダーと設定](image-providers.md)と[シーン動画の生成](scene-video.md)を参照してください。

## エディターを探す

**Settings → Images & Video → Prompt Overrides**(設定 → 画像と動画 → プロンプトの上書き)を開きます。エディターのタイトルをクリックすると展開します。

| エディター | 対象のテンプレート |
| --- | --- |
| **Video prompt templates**(動画プロンプトのテンプレート) | GameとGalleryのシーン動画、Conversationの動画メッセージ、Conversationの通話のキャラクタークリップ、動く表情のポートレート。 |
| **Image prompt templates**(画像プロンプトのテンプレート) | Conversationの自撮り写真、GameのNPCポートレート、シーンのイラスト、絵コンテのプロンプト、**Noodle Post Image**テンプレート、エディターの**Generate with AI**(AIで生成)で作る画像、そのほかの画像ビルダー。 |

## テンプレートの編集

1. エディターを開きます。
2. **Prompt to customize**(カスタマイズするプロンプト)からテンプレートを選びます。一覧の中身はエディターによって変わります。
3. 横にあるステータス表示を確認し、ドロップダウンの下にある短い説明を読みます。
4. **Available variables**(使用できる変数)の下にある変数チップをクリックして挿入します。変数は`${charName}`のような形です。
5. **Template**(テンプレート)欄の文章を編集します。
6. **Preview with example values**(例の値でプレビュー)を確認します。Marinaraがテンプレートをどう埋めるかがわかります。
7. **Unknown variables**の警告が出たら直します。**Available variables**の一覧にない名前には値が入りません。
8. **Save**(保存)をクリックします。

「Prompt override saved」と表示され、ステータス表示が**Custom active**に変わります。

| ステータス表示 | 意味 |
| --- | --- |
| **Default** | 独自のテンプレートは保存されていません。 |
| **Custom active** | 保存したテンプレートが使われています。 |
| **Custom paused** | テンプレートは保存されていますが、オフになっています。 |

## テンプレートを使わずに保存しておく

プレビューの下にある**Use custom template**(カスタムテンプレートを使う)をオフにし、**Save**をクリックします。Marinaraは組み込みのテンプレートを使い、編集内容を残したまま**Custom paused**と表示します。

## 組み込みのテンプレートに戻す

**Reset to Default**(デフォルトに戻す)をクリックします。上書きが保存されている場合は、Marinaraが確認を求めます。ステータス表示は**Default**に戻ります。

## エディターのGenerate with AIボタン用テンプレート

キャラクター、ペルソナ、ワードローブ、スプライト、ロアブックの各エディターにある**Generate with AI**(AIで生成)ボタンは、それぞれ**Image prompt templates**(画像プロンプトのテンプレート)の中のテンプレートを使います。

| ボタン | テンプレート |
| --- | --- |
| アバター → **Generate with AI** | **Character Avatar Portrait** |
| **Wardrobe**(ワードローブ) → アイテムの**Images**(画像) → **Generate with AI** | **Wardrobe Outfit Picture** |
| **Character Sheet**(キャラクターシート) → **Generate with AI**、または**Gallery**(ギャラリー) → **Generate with AI** → **Character sheet**(キャラクターシート) | **Character Reference Sheet** |
| **Gallery** → **Generate with AI** → **Background**(背景) | **Character Gallery Background** |
| **Gallery** → **Generate with AI** → **Sticker sheet**(スタンプシート) | **Character Sticker Sheet** |
| **Gallery** → **Generate with AI** → **Emoji sheet**(絵文字シート) | **Character Emoji Sheet** |
| ロアブックエディター → カバー → **Generate with AI** | **Lorebook Cover** |
| **Sprites**(スプライト) → **Full-body**(全身) → **Generate Sprites**(スプライトを生成) | **Full-Body Sprite Framing**。全身スプライトのテンプレートのあとに追加されます |

**Character Avatar Portrait**と**Wardrobe Outfit Picture**は、スタイルプロファイルのタグが追加される画像プロンプトです。`${appearance}`は、**Generate with AI**の画面に入力した外見です。ワードローブのアイテムの場合は、そのアイテムを身に着けたキャラクターになります。外見が送られるのは、テンプレートに`${appearance}`がある場合だけです。組み込みの文章は、画像スタイルプロファイルの**Prompt grammar**によって変わります。**Natural language**か**Hybrid**の場合と、**オフ**プロファイルの場合は、文章になります。**Tags**か**Danbooru tags**の場合は、タグになります。プロファイルにすでにアバター用のタグがある場合、タグ形式の文法で使う組み込みのアバターテンプレートには`${appearance}`だけが入ります。保存したテンプレートは、文法にかかわらず、書いたとおりに送られます。`upper body`のように、スタイルプロファイルがすでに追加しているタグは、二重には送られません。[画像スタイルプロファイル](style-profiles.md)を参照してください。

**Full-Body Sprite Framing**は空のまま保存できます。フレーミングが空の場合、Marinaraはスプライトのプロンプトのあとにフレーミング用の文章を追加しません。`cropped legs`のような全身用のネガティブタグは残ります。

## 関連ガイド

- [画像生成プロバイダーと設定](image-providers.md)
- [シーン動画の生成](scene-video.md)
- [画像スタイルプロファイル](style-profiles.md)
- [Noodleの設定とチャットへの引き継ぎ](../agents/noodle-settings.md)
- [プリセットエディターとプロンプト管理](../prompts/presets.md)
- [生成パラメーター](../prompts/generation-parameters.md)
