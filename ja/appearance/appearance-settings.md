# 外観の設定

**Appearance**(外観)タブでは、Marinaraの見た目を変えられます。対象は、色、文字サイズ、チャットのレイアウト、チャットモードごとのメッセージの見た目です。

ほかのものをお探しですか?

- 別のフォント: [カスタムフォントとGoogle Fonts](fonts.md)
- チャットの背景画像: [チャットの背景](chat-backgrounds.md)
- **Settings → Addons → Theme Library**(設定 → アドオン → テーマライブラリー)のカスタムテーマ: [カスタムCSSテーマ](custom-css-themes.md)
- チャットでのキャラクター独自の見た目: [カードCSSテーマ設定ガイド](card-css-theming.md)

## 外観の設定を開く

1. **Settings**(設定)を開きます。
2. **Appearance**タブを選びます。
3. 上部のボタンから、**App**(アプリ)、**Conversation**、**Roleplay**、**Game**のいずれかを選びます。

ボタンはチャットモードごとに設定をまとめたもので、タブには選んだグループだけが表示されます。

| ボタン | セクション |
| --- | --- |
| **App** | **App Style**、**Text & Scale**、**Atmosphere**、**Backgrounds** |
| **Conversation** | **Conversation Presentation**、**Conversation Theme** |
| **Roleplay** | **Tracker Panel**、**Roleplay Presentation** |
| **Game** | **Game Presentation** |

最初からやり直すには、**App Style**(アプリのスタイル)の先頭にある**Reset Appearance**(外観のリセット)をクリックします。タブ全体がMarinaraのデフォルトに戻り、現在のチャットの背景が消え、Theme Libraryで適用中のテーマもオフになります。

## Appボタン

### Color SchemeとVisual Style

**App Style**(アプリのスタイル)の**Color Scheme**(配色)ドロップダウンには、**Dark**(デフォルト)と**Light**があります。アプリはすぐに切り替わります。ダークとライトで別々のデフォルトを持つ色は、自分で色を指定するまでこの設定に従います。

**Visual Style**(見た目のスタイル)には2つのカードがあります。**Default (Marinara)**(デフォルト)は、発光効果のあるレトロなY2K風の見た目です。**SillyTavern**は、すっきりとしたミニマルな見た目です。変わるのは見た目だけで、SillyTavernからのインポートとは関係ありません。

### アプリの背景とAccent Color

**Accent Color**は単色かグラデーションを指定できます。グラデーションとは、2色以上をなめらかに混ぜた塗り方です。**Reset to default**(デフォルトに戻す)で欄を空にすると、デフォルトに戻ります。

| 設定 | 色を付ける対象 | デフォルト |
| --- | --- | --- |
| **Accent Color**(アクセントカラー) | ボタン、選択中のアイコン、フォーカスリング、ハイライト、パネルの枠線、チャットの周りの操作部品。 | ピンク、オレンジ、シアンを混ぜた**Marinara Gradient** |

アプリ全体の土台となる画面の背景を変えるには、**App Style**にある**UI Editor**(UIエディター)を使います。

1. **Choose what to change…**(変更する対象を選ぶ)と表示されているドロップダウンを開き、**Whole app**(アプリ全体)を選びます。
2. **Background**(背景)をクリックし、色かグラデーションを選びます。
3. **Save**(保存)をクリックします。

背景を保存していない場合、アプリはDarkでは`#050312`、Lightでは`#faf8ff`を使います。デフォルトに戻すには、もう一度**Whole app**を開いて**Reset to default**をクリックします。

`#050312`のような値は16進カラーコードで、色を短く書き表す記法です。

アクセントの動きを変えるスイッチが2つあります。同時にオンにできるのは1つだけです。

- **Pulse accent colors**はアクセントカラーを動かします。単色なら明るさが変化し、グラデーションなら色が順に巡ります。デフォルトでは、デスクトップではオン、スマートフォンではオフです。
- **RGB Mode**はアクセントの色を虹色に巡回させます。保存した**Accent Color**は変わりません。デフォルトはオフです。

デバイス側で視覚効果を減らす設定にしている場合は、どちらのアニメーションも再生しません。

**Tint menus with the accent color**(アクセントカラーでメニューを色づけ、デフォルトはオフ)は、すべてのメニュー、一覧、ポップアップの上に、アクセントカラーの薄い半透明の膜を重ねます。スマートフォンでも同じです。この膜は左上が濃く、右下に向かって薄くなります。色は**Pulse accent colors**や**RGB Mode**と一緒に変わります。どちらもオフでアクセントがグラデーションの場合は、グラデーションの主な色を使います。とても明るいアクセントはDarkで明るさが抑えられ、とても暗いアクセントはLightで暗さが抑えられるので、文字は読みやすいままです。フローティングウィンドウは独自の色のままです。

<a id="other-app-style-controls"></a>

### App Styleのその他の設定

- **Custom Mouse Pointer**(カスタムマウスポインター、デフォルトはオン)は、Marinaraのアクセントカラーのカーソルを使います。システム標準のカーソルを使うときや、カスタムテーマにカーソルを任せるときはオフにします。
- **Reduce Ambient Animations & Effects**(周囲のアニメーションと効果を減らす)は、装飾用のアニメーション、周囲の粒子、回転するプレビュー、文字が少しずつ現れる表示を止めます。デバイス側で視覚効果を減らす設定にしている場合も、Marinaraは同じようにします。
- **Show Dice Rolls as Text**(ダイスロールをテキストで表示、デフォルトはオフ)は、アニメーションのダイスの代わりに、ダイス、その出目、合計を短い1行のテキストで表示します。ダイスはこれまでどおり振られ、モデルとゲームにも結果が渡されます。スキル判定の中のダイスも含め、すべてのチャットモードに適用されます。
- **Desktop sidebar width**(デスクトップのサイドバーの幅)は、コンピューターでのサイドバーの幅を280から480pxの範囲で設定します。**Chats**(チャット)も、**Characters**(キャラクター)や**Settings**(設定)などのパネルも、すべてこの1つのサイドバーで開きます。**Reset width**(幅をリセット)で320pxに戻します。サイドバーの内側の端をドラッグしても調整できます。スマートフォンとタブレットでは、全画面のパネルのままです。
- **Sidebar side**(サイドバーの位置)は、サイドバーをウィンドウの**Right**(右、デフォルト)か**Left**(左)に固定します。**Left**にすると上部バーも左右が入れ替わり、**Chats**とパネルのボタンが左側に、**Home**(ホーム)が右側に移ります。スマートフォンとタブレットでも上部バーの左右が入れ替わります。縦向きのスマートフォンでは**More**(その他)ボタンが左側に移り、そのメニューも左側から開きます。パネルは引き続き全画面で開きます。
- **Chat Settings in the top bar**(上部バーにチャット設定を表示、デフォルトでオフ)をオンにすると、スマートフォンや幅768ピクセル未満のウィンドウで、**Chat Settings**ボタンがチャットの上に浮かぶ代わりに、上部バーの**More**ボタンの横に移動します。すべてのチャットモードで使えます。幅の広いウィンドウではボタンが引き続き浮かびます。

### Chat widget style

**App Style**の下部で、移動できるチャットのボタン、ウィンドウ、セクションに使うスタイルを**Default**(デフォルト)、**Dottore**、**Prof. Mari**から選びます。フォント、形、3つの主な色は個別に変更できます。3つの**Use widget … in chat**(チャットでウィジェットのフォント、形、色を使う)スイッチを使うと、そのスタイルがメッセージ、入力欄、チャットの操作部品にも及びます。**Button size (px)**(ボタンのサイズ、px)は、**Display Size**を変えずに、移動できるチャットボタンとそのアイコンのサイズを変えます。32から96の値を入力するか、欄を空にしてデフォルトにします。すべての操作については[カスタムCSSテーマ](custom-css-themes.md#ready-made-chat-window-styles)を参照してください。

### Display SizeとChat Font Size

**Text & Scale**セクションには、次の設定があります。

- **Display Size**(表示サイズ)は、このデバイスでのアプリ全体の基準となる文字サイズを決めます。変更はすぐに反映されます。次のいずれかを選びます。

| 選択肢 | サイズ |
| --- | --- |
| **Tiny** | 12 px |
| **Small** | 14 px |
| **Medium** | 16 px |
| **Default** | 17 px |
| **Large** | 19 px |
| **Huge** | 22 px |
| **Extra large** | 26 px |
| **Extra extra large** | 30 px |
| **Maximum** | 34 px |

- **Chat Font Size**(チャットの文字サイズ)は、チャットメッセージの文字サイズを決めるスライダーです。範囲は12 pxから72 pxまでで、デフォルトは16 pxです。

**Font**(フォント)ドロップダウンも同じセクションにあります。[カスタムフォントとGoogle Fonts](fonts.md)を参照してください。

### チャットの文字色と縁取り

同じ**Text & Scale**セクションには、次の設定もあります。

- **Chat Text Color**(チャットの文字色)は、メッセージの基本の文字色です。デフォルトはDarkでは`#d4d4d4`、Lightでは`#1a1025`です。
- **Default Dialogue Color**(セリフのデフォルト色)は、キャラクターやペルソナが独自のDialogue Highlight Colorを持たないときに、引用符で囲まれたセリフを着色します。カード側の色が優先されます。**Use widget colors in chat**(チャットでウィジェットの色を使う)がオンの間は、セリフにチャットのスタイルの文字色を使います。
- **Chat Chrome Text Color**は、チャットの周りの操作部品の文字色を決めます。対象は、トラッカーのウィジェット、フォルダーのラベル、設定の説明文です。デフォルトは**Chat Text Color**と同じです。
- **Text Outline / Stroke**(文字の縁取り)は、文字に縁取りを付け、模様の多い背景の上でも読みやすくします。縁取りの色と、0から5 pxまでの**Width**(太さ)を指定します。デフォルトは0.5 pxで、0にするとオフになります。

色の欄を空にすると、その配色のデフォルトに戻ります。

### Atmosphere

**Weather effects**(天候エフェクト)はデフォルトでオンです。物語の中の天候と時刻に合わせて、天候の粒子を表示します。そのチャットで**World State**エージェントがオンのときは、エージェントが物語から天候を読み取り、エフェクトが自動で変わります。[エージェント: チャットを支えるAIヘルパー](../agents/agents-overview.md)を参照してください。Roleplayでは、**Chat Settings → Background**(チャット設定 → 背景)の**Weather effect**(天候エフェクト)で、エフェクトを自分で選ぶこともできます。物語の天候が変わると、World Stateエージェントがその選択を置き換えます。

### Backgrounds

**Backgrounds**(背景)セクションには、**Chat Background**(チャットの背景)ピッカーと**Background Blur**(背景のぼかし)があります。ほかに2つの設定もここにあります。**Conversation background image opacity**(Conversationの背景画像の不透明度)は、グラデーションを残したまま、Conversationモードでチャットの背景をどのくらい強く表示するかを決めます。**Chat List Backgrounds**(チャット一覧の背景)は、チャット一覧の各行の後ろに、そのチャットの背景を控えめなバナーとして表示します。**Active & Hovered**、**Every Row**、**Off**から選びます。[チャットの背景](chat-backgrounds.md)を参照してください。

## Conversationボタン

- **Conversation Presentation**の**Chat Layout**(チャットのレイアウト)は、Conversationのメッセージの見た目を変えます。その場でプレビューが表示されます。**Linear**(デフォルト)はチャット風に行を並べます。**Bubbles**はメッセンジャー風の吹き出しで表示します。
- **Custom bubble width**(吹き出しの幅をカスタマイズ、デフォルトでオフ)は、画面が広いときに**Bubbles**レイアウトの吹き出しがどこまで広がるかを設定します。オフでは1行が約65～75文字の読みやすい幅で止まります。オンにすると、チャット領域の40%から100%まで調整できる**Bubble width**スライダーが表示されます。最初は75%です。100%ではアバターの横で行いっぱいに広がります。自分、キャラクター、複数のキャラクターが発言する返信に適用されます。**Linear**の行はもともと全幅で、変わりません。
- **Custom message box width**(入力欄の幅をカスタマイズ、デフォルトでオフ)は、チャット下部のメッセージ入力欄を狭くして中央に置きます。オンにすると、チャット領域の40%から100%まで調整する**Message box width**スライダーが表示されます。最初は75%です。
- スマートフォンと幅768ピクセル未満のウィンドウでは、どちらもデフォルトの幅になります。
- **Avatar Shape**(アバターの形)は**Circular**(円形)か**Square**(四角形)です。アバターの大きさは変わりません。
- **Always display swipe menu**(スワイプメニューを常に表示)は、最初の返信からスワイプの矢印とカウンターを表示します。オフにすると、再生成した後にだけ表示されます。
- **Conversation Theme**(Conversationのテーマ)は、すべてのConversationチャットの後ろに2色のグラデーションを設定します。**Dark**と**Light**のタブは、それぞれ別のグラデーションを保持します。これはデバイス単位のデフォルトで、チャットごとの設定ではありません。

## Roleplayボタン

**World State in the top bar**(上部バーにワールド状態を表示、デフォルトでオフ、**Tracker Panel**カード内)をオンにすると、スマートフォンや幅768ピクセル未満のウィンドウで、**World State**ボタンがチャットの上から上部バーに移動し、空いている範囲の中央に配置されます。タップするとWorld Stateが開き、もう一度タップすると閉じます。幅の広いウィンドウでは変わりません。

**Tracker Panel**(トラッカーパネル)では、Roleplayのトラッカー用サイドパネルの見た目を設定します。[Roleplay HUDとトラッカー](../roleplay/hud-and-trackers.md)を参照してください。

**Roleplay Presentation**(Roleplayの表示)では、Roleplayのメッセージの見た目を設定します。

| 設定 | 内容 | デフォルト |
| --- | --- | --- |
| **Chat position** | 広い画面でメッセージと入力欄を置く位置です。**Left**、**Center**、**Right**から選びます。同じ側でサイドバーやTracker Panelが開いていると、それに合わせて位置がずれます(**Sidebar side**を参照)。スマートフォンでは画面幅いっぱいのままです。 | **Center** |
| **Visual Novel display** | セリフ用のポートレートとスプライトを添えて、完成した段落を1つずつ表示します。変更は、現在のRoleplayチャットと、スタイルを保存していないチャットのデフォルトに適用されます。 | オフ |
| **Roleplay Messages Background Opacity** | 0%から100%までのスライダーです。値を下げると、メッセージの吹き出しから背景が透けて見えます。 | 90% |
| **Roleplay Avatars** | 各メッセージの横に表示するアバターのスタイルです。**None**、**Small Circles**、**Small Rectangles**、**Glued Side Panel**から選びます。このデバイスにだけ保存されます。 | **Small Circles** |
| **Scrollable Avatars** | 長いメッセージをスクロールしている間もアバターを表示し続けます。 | オフ |
| **Message avatar scale** | 75%から250%までのスライダーです。このデバイスにだけ保存されます。 | 100% |
| **Default sprite scale** | 50%から175%までのスライダーです。チャットごとのスプライトのサイズのほうが優先されます。 | 100% |

このセクションには、**Custom chat width**(チャットの幅を指定)、**Always display swipe menu**(スワイプメニューを常に表示)、**Reduced paint effects**(描画効果を減らす。負荷の大きい透過と影を平らにして、画面の移動をなめらかに保ちます)、**Show Thinking In Messages**(メッセージ内に思考を表示)、**Don't Collapse Thinking**(思考を折りたたまない)、**Narrator's Cycling Avatars**(ナレーターのアバターを切り替える)もあります。**Visual Novel display**をオンにすると、**Paragraph delay**(段落の間隔)付きの**Auto-play VN paragraphs**(VNの段落を自動再生)、**Dialogue portrait scale**、**Full-body sprite scale**も表示されます。

## Gameボタン

**Game Presentation**(Gameの表示)の**Game VN Art**には、2つのスライダーがあります。**Dialogue portrait scale**(セリフ用ポートレートの拡大率、75%から175%、デフォルトは100%)と**Full-body sprite scale**(全身スプライトの拡大率、75%から275%、デフォルトは135%)です。

**Game Dialogue Display**では、セリフ欄の動き方を選びます。

- **Classic Dialogue Box**(デフォルト)は、進行中の1区切りだけを表示します。過去のセリフは**Logs**ボタンから読めます。
- **History Above Dialogue Box**は、それまでの区切りをセリフ欄の上に表示します。そこではセッション全体をスクロールして読み返せます。

**Game text effects**(Gameの文字エフェクト、デフォルトはオン)は、劇的な言葉、すべて大文字の強調、括弧書きの補足、文字エフェクト用のタグをアニメーションで表示します。オフにすると、普通の文字で表示されます。

## このデバイスにだけ残る設定

Appearanceの設定はほとんどが他のデバイスにも同期されます。**Display Size**、**Chat Font Size**、**Roleplay Avatars**、**Message avatar scale**は同期されません。これらは使っているブラウザーに保存されます。何が同期されるかは[設定の概要](../settings/settings-overview.md)を参照してください。

## 関連ガイド

- [カスタムフォントとGoogle Fonts](fonts.md)
- [チャットの背景](chat-backgrounds.md)
- [カスタムCSSテーマ(Theme Library)](custom-css-themes.md)
- [カードCSSテーマ設定ガイド](card-css-theming.md)
- [設定の概要](../settings/settings-overview.md)
