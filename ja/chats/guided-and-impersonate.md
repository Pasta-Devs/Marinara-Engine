# ガイド付き生成とImpersonate

チャットの流れを操作する方法は2つあります。ガイド付き生成は、目に見えるメッセージを投稿せずに、次の返信の方向を指示します。Impersonateは、自分の返信をモデルに書かせます。Quick repliesメニューを使うと、この2つを**Send**(送信)の隣に置けます。

## /guidedで返信を導く

指示はキャラクターの外側からのものです。返信の内容を方向づけますが、チャットのメッセージとしては表示されません。

1. メッセージ入力欄に、`/guided`と指示を入力します。
2. <kbd>Enter</kbd>を押すか、**Send**をクリックします。

モデルは、指示した方向に沿って次の返信を書きます。たとえば次のとおりです。

```text
/guided make him admit he is lying
```

`/guided`の代わりに、`/narrator`、`/narrate`、`/nar`と入力することもできます。グループチャットでは、`respond as`、`reply as`、`respond for`を使って、指示を1人のキャラクターに向けられます。

```text
/guided respond as Alice make her admit she is lying
```

## ガイド付きの再生成

再生成するときに、Marinaraはメッセージ入力欄の文章を新しい返信への指示として使えます。

1. **Settings → General → Input & editing**(設定 → 一般 → 入力と編集)を開き、**Use drafts to guide replies**(下書きで返信を方向づける)をオンにします。デフォルトではオフです。
2. チャットで、メッセージ入力欄に指示を入力します。送信はしません。
3. AIのメッセージで**Regenerate**(再生成)をクリックします。入力欄に文章があるときは、ボタンのラベルが**Regenerate (guided)**になります。

再生成の後も指示は入力欄に残るので、手直ししてもう一度再生成できます。指示を消したい場合は、**Settings → General → Input & editing**(設定 → 一般 → 入力と編集)で**Keep guidance after regenerating**(再生成後も指示を残す)をオフにします。

うまくいかなかった場合: ボタンのラベルが**Regenerate (guided)**になっている必要があります。**Regenerate**としか表示されない場合は、設定がオフか、入力欄が空です。

メッセージには指示が記憶されます。後で入力欄を空にして**Regenerate**を実行しても、その指示が再び使われるので、新しいスワイプはどれも同じ指示に従います。指示のないスワイプに戻すには、[保存された指示の削除](#remove-stored-guidance)の手順で削除してください。入力欄を空にするだけでは削除されません。

<a id="read-stored-guidance"></a>

## Stored guidanceを読む

Marinaraは、返信を方向づけた指示を保存します。

1. AIのメッセージにある、巻物の形をした**Stored guidance**(保存された指示)のアイコンをクリックします。
2. **Stored guidance**というタイトルのウィンドウに、指示が表示されます。

ウィンドウには、指示の出どころを示すラベルが付きます。**/guided**、**Guided regenerate**、**Game start**(Game modeの設定)のいずれかです。`/guided`とガイド付き再生成の指示では、**Copy /guided**で、そのまま使える`/guided`コマンドをコピーできます。別のチャットに貼り付けて使えます。グループチャットでは、返信したキャラクターの名前もコマンドに入ります。

<a id="remove-stored-guidance"></a>

## 保存された指示の削除

1. AIのメッセージにある、巻物の形をした**Stored guidance**(保存された指示)のアイコンをクリックします。
2. **Remove guidance**(指示を削除)をクリックします。

ウィンドウが閉じます。ガイド付きの再生成や`/guided`による返信では、巻物のアイコンも消えます。表示中の返信の文章は変わりません。次の**Regenerate**では、指示なしで新しいスワイプが生成されます。同じメッセージのほかのスワイプには、それぞれの指示が残ります。**Game start**の指示はGame modeの設定から来るため、削除できません。

<a id="write-your-reply-with-impersonate"></a>

## Impersonateで自分の返信を書かせる

Impersonateは、次の自分のメッセージを、ペルソナの口調でモデルに書かせます。ペルソナとは自分が演じるキャラクターのことで、`{{user}}`と表されます。[ペルソナ](../characters/personas.md)を参照してください。

始める前に: ImpersonateはRoleplayのチャットでのみ動作します。Conversationでは「Impersonate is not available in Conversation mode.」と表示されます。Gameでも使えません。

1. メッセージ入力欄に`/impersonate`と入力します。必要なら、続けて指示を書きます。
2. <kbd>Enter</kbd>を押すか、**Send**をクリックします。

モデルが、ペルソナとして自分のメッセージを投稿します。たとえば次のように書くと、天気をたずねるメッセージが書かれます。

```text
/impersonate ask about the weather
```

短い別名は`/imp`です。Impersonateが書いたメッセージにも**Regenerate**が使えるので、別の版を作れます。

投稿されたメッセージは自分のターンとして扱われるため、**エージェントをスキップ**がオンでない限り、自分で入力した場合と同じようにエージェントやトラッカーが動きます。**CYOAを方向づけに使う**がオンの状態でCYOAの選択肢を選ぶと、その直後にキャラクターの返答も要求します。それらが動く前に読んで編集したい場合は、Impersonateで下書きを作成します。

<a id="write-a-draft-first"></a>

### まず下書きを作成する

下書きはチャットではなくメッセージ欄に入ります。保存はされず、送信するまで何も実行されません。キャラクターの返答、エージェント、トラッカー、世界の状態の変更もありません。

1. Roleplayチャットで**チャット設定**を開き、**なりすまし**セクションを探します。
2. **結果の送り先**を**メッセージの下書き**にします。既定は**投稿**です。
3. `/impersonate`と、必要なら指示を入力し、<kbd>Enter</kbd>を押します。

下書きがメッセージ欄に順次表示されます。作成中は上に**次のメッセージを執筆中…**と表示されます。そこにある**停止**か欄内の停止ボタンをクリックすると、そこまでの文章を残して止められます。完成後に編集して**送信**をクリックします。送信するまでは、上の行で次を選べます。

| ボタン | 動作 |
| --- | --- |
| **やり直す** | 同じ指示で下書きを書き直し、欄の文章を置き換えます。 |
| **元に戻す** | 下書きを破棄し、欄を元の内容に戻します。 |

別のチャットやタブに移っても作成は続きます。戻ると、そのチャットのメッセージ欄に下書きがあります。チャットごとに別の下書きを持ちます。

設定を変えずに1回だけ動作を選ぶには、次を使います。

| コマンド | 動作 |
| --- | --- |
| `/impersonate_draft` | 下書きを作成します。`/impd`、`/imp_draft`も使えます。 |
| `/impersonate_post` | メッセージを投稿します。`/impp`、`/imp_post`も使えます。 |

**クイック返信**がオンなら、**送信**の隣のメニューにも両方があります。**なりすまし**は設定に従い、もう一方の操作は逆の動作をします。欄が空でも下書きを開始でき、その場合はモデルが発言内容を選びます。

**CYOAを方向づけに使う**がオンで**結果の送り先**が**メッセージの下書き**の場合、CYOAの選択肢をクリックすると、その選択肢を指示として下書きを作成します。選択肢は送信するまで画面に残ります。

<a id="the-impersonate-settings"></a>

### Impersonateの設定

これらの設定は、すべてのウィンドウとデバイスで、すべてのチャットの`/impersonate`に適用されます。Roleplayチャットで**チャット設定**を開き、**なりすまし**セクションを探します。パネルの開き方は[チャット設定](chat-settings.md)を参照してください。

| 項目 | 動作 |
| --- | --- |
| **結果の送り先** | **投稿**はメッセージをすぐにチャットに追加します。**メッセージの下書き**はメッセージ欄に書き込み、自分で編集して送信できます。[まず下書きを作成する](#write-a-draft-first)を参照してください。既定：**投稿**。 |
| **Prompt template**(プロンプトテンプレート) | impersonateのたびに送る任意の指示です。空のままにすると、チャット自身のプロンプト、または組み込みのデフォルトが使われます。`{{user}}`、`{{persona_description}}`、`{{impersonate_direction}}`を使えます。これらは、Marinaraが実際の文章に置き換えるプレースホルダーです。**Built-in default**を選ぶとデフォルトを読めます。**Copy built-in default to edit**でコピーを作って編集を始め、**Save as**で名前を付けてテンプレートを保存し、**Delete template**でテンプレートを削除します。 |
| **Preset** | impersonateの返信にだけ使うプロンプトプリセットです。デフォルトは**Use chat default**です。[プリセット](../prompts/presets.md)を参照してください。 |
| **Connection** | impersonateの返信に使うモデルです。より安価なモデルや速いモデルなどを選べます。デフォルトは**Use chat default**です。**Random**も選べます。[AIプロバイダーへの接続](../connections/connecting-to-a-provider.md)を参照してください。 |
| **エージェントをスキップ** | Impersonate中にエージェント（トラッカー、ロアブックのルーターなど）を省略します。処理を速め、世界の状態の変更を防ぎます。既定はオフです。下書きでは常に省略します。[エージェント](../agents/agents-overview.md)を参照してください。 |
| **Send public faces**(公開情報を送信) | Roleplayチャットでは、**Public face**(周囲に知られている情報)のあるキャラクターは、名前とPublic faceだけがImpersonateのプロンプトに入ります。それにより、自分のペルソナが知り得る情報だけに基づいた返信になります。Public faceはカードから送られるほかのすべての情報(Description、Personality、Backstory、Appearance、Scenario、System prompt、会話例、RPGの属性、Post-history instructions、Depth prompt)を置き換えます。Public faceが空ならカード全体を使います。Impersonateのプリセットやプロンプトテンプレートに入れた`{{description}}`などのマクロは、引き続き指定された内容を送信します。チャットの**Send public face**(公開情報だけを送信)スイッチはここでは適用されないため、自分のペルソナはすべての内容が送られます。**Regenerate**(再生成)では、そのメッセージを書いた時点の設定を使います。デフォルトではオフです。[性格と物語](../characters/creating-and-editing-characters.md#personality--story)を参照してください。 |
| **Use CYOA as direction** | CYOA(choose your own adventure、選択肢で進む形式)の選択肢をクリックしたときに、それを投稿する代わりに、impersonateの指示として使います。デフォルトではオフです。**Settings → General → Input & editing**で**Add CYOA choices to draft**(CYOAの選択肢をクリックしても送信せず、メッセージ欄に追加します)がオンの場合、クリックしても文章がメッセージ欄に追加されるだけで、この設定は効果がありません。 |

### 1つのチャットにプロンプトを設定する

1. `/impersonate_prompt`と入力し、続けてプロンプトを引用符で囲んで書きます。
2. <kbd>Enter</kbd>を押します。

```text
/impersonate_prompt "You will now play as my OC:"
```

デフォルトに戻すには、`/impersonate_prompt reset`と入力します。別名は`/imp_prompt`です。

## Sendの隣にQuick repliesを追加する

Quick repliesは、ワンクリックで使える、**Send**の代わりの操作を追加します。スラッシュコマンドを入力する必要はありません。

1. **Settings → General → Input & editing**(設定 → 一般 → 入力と編集)を開きます。
2. **Quick replies**をオンにします。デフォルトではオフです。
3. 展開して、表示する操作を選びます。オンにすると、3つの操作はデフォルトですべてオンです。

| 操作 | 動作 |
| --- | --- |
| **Post only** | 入力したメッセージを、返信なしでチャットに追加します。コマンド`/send <message>`でも同じことができます。 |
| **Guide reply** | 入力した文章を、`/guided`の指示として送ります。 |
| **なりすまし** | 入力した文章を指示としてペルソナ側の返答を生成します。**結果の送り先**に従い、Roleplayでは隣のもう1つの操作が逆の動作をします（**なりすましを下書きに**または**なりすまして投稿**）。Conversationチャットでは非表示です。 |

オンの操作が1つだけのときは、そのボタンが**Send**の隣に表示されます。2つ以上のときは、点が3つ並んだボタン(**Quick replies**)にまとまり、押すとメニューが開きます。

### カスタムのクイック返信

カスタムのクイック返信は、決まった文章を送る自分専用のボタンです。メッセージ、`{{random}}`などのマクロ、`/continue`などのスラッシュコマンドを送れます。

1. **Settings → General → Input & editing**(設定 → 一般 → 入力と編集)を開き、**Quick replies**(クイック返信)をオンにします。
2. **Custom quick replies**(カスタムのクイック返信)で、**Add**(追加)をクリックします。
3. **Button label**(ボタンのラベル)にボタンの名前を入力します。
4. 下の欄(**Message, macro, or /slash command to send**(送信するメッセージ、マクロ、/スラッシュコマンド))に、送信する内容を入力します。
5. 任意: アイコンボタン(**Choose quick reply icon**(クイック返信のアイコンを選択))をクリックし、絵文字を選びます。

ConversationとRoleplayのチャットで、**Send**の隣にあるクイック返信メニューにボタンが表示されます。クリックすると、入力済みの文章を置き換えてボタンの文章がメッセージ入力欄に入り、送信されます。文章の欄が空の項目は、メニューに表示されません。ラベルがない場合、ボタンには文章の冒頭が使われます。削除するには、**Remove quick reply**(クイック返信を削除、ゴミ箱のボタン)をクリックしてください。

## 関連ガイド

- [スラッシュコマンド](slash-commands.md): `/guided`、`/impersonate`、`/send`を含むすべてのコマンド。
- [送信とストリーミング](sending-and-streaming.md): メッセージ入力欄、プラスメニュー、返信の届き方。
- [メッセージの操作](messages.md): 再生成、スワイプ、続きの生成。
- [ユーザーのペルソナ](../characters/personas.md): Impersonateがなりきって書くペルソナ。
