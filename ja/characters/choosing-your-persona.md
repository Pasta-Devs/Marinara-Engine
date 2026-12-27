# チャットで使うペルソナの選択

チャットにはそれぞれ専用のペルソナがあります。ペルソナとは、自分を表すキャラクターカードです。ペルソナはChat Settingsで選ぶほか、チャットの作成時や、メッセージ入力欄の近くにあるクイック切り替えでも選べます。

始める前に: ペルソナを作成してください。[ペルソナ](personas.md)を参照してください。

選択はそのチャットだけに適用されるので、チャットごとに別のペルソナを使えます。ペルソナを使わない場合は**None**(なし)を選んでください。その場合、AIは「User」という名前で呼びかけ、ペルソナの情報は受け取りません。これはConversation、Roleplay、Game Modeのすべてに当てはまります。

## 開いているチャットですばやく切り替える

これがいちばん速い方法です。コンピューターでは、メッセージ入力欄の近くにある小さな丸いアバターのボタンが**Quick Persona Switcher**(ペルソナの簡易切り替え)です。ツールチップにはペルソナの名前が表示され、ペルソナが未設定のときは**Quick Persona Switcher**と表示されます。メニューを開くと、**None**(なし)の行には**No persona selected**と表示されます。

1. アバターのボタンをクリックします。**Personas**(ペルソナ)というメニューが開きます。
2. ペルソナをクリックすると、すぐに切り替わります。ペルソナを使わない場合は**None**をクリックします。

ペルソナはフォルダーごとにまとまって表示されます。フォルダーに入っていないペルソナは**Ungrouped**(グループなし)の下に並びます。

スマートフォンでは、ペルソナの切り替えと接続の切り替えが1つのメニューにまとまっています。メッセージ入力欄の近くにある**Quick Switcher**(クイック切り替え)の山形アイコンをタップし、**Personas**タブを開きます。**Connections**(接続)タブも同じメニューの中にあります。

チャットの途中でペルソナを切り替えても、それまでのメッセージは書き換わりません。送信済みのメッセージは、送信時のペルソナのまま残ります。

## Chat Settingsからの選択

1. **Chat Settings**(チャット設定)を開きます。移動していなければ、ボタンはチャットの右上にあります。
2. **Persona**(ペルソナ)セクションを探します。説明文は「Your persona defines who you are in this chat.」で始まります。
3. **Choose Persona**(ペルソナを選ぶ)をクリックします。ペルソナを設定すると、このボタンは**Change Persona**(ペルソナを変更)に変わります。設定する前は、セクションに「No persona selected.」と表示されます。
4. ピッカーで検索し(プレースホルダーは**Search personas**(ペルソナを検索))、ペルソナをクリックします。

ペルソナを解除するには、隣にあるXをクリックするか、ピッカーで**None**(なし)を選びます。

うまくいかなかった場合: 選べるのは、すでに作成したペルソナだけです。先にペルソナを作成するか、ピッカーの**Create your persona**(自分のペルソナを作る)を使ってください([Player Setup](interactive-onboarding.md)を参照)。

Game Modeでは、このセクションにはゲーム内のパーティーの情報が表示されますが、ラベルは**Persona**のままです。

<a id="color-your-name-in-messages"></a>

### メッセージ内のペルソナ名の色

Roleplayチャットでは、**Persona**セクションに**Color Persona Name in Text**(本文中のペルソナ名に色を付ける)があります。メッセージに出てくるペルソナの名前、Conversationの表示名、**Other names**(別名)を、ペルソナの名前の色で表示します。この設定を変更するまでは、**Characters**セクションの**Color Character Names in Text**(本文中のキャラクター名に色を付ける)に従います。同じ名前のキャラクターがチャットにいる場合、そのキャラクターには自身の色が使われます。色を表示するには、Persona Editorの**Colors**(色)セクションで名前の色を設定してください。

<a id="send-only-your-public-face"></a>

### Public Faceだけの送信

Roleplayチャットでは、**Persona**セクションに**Send Public Face**(公開情報だけを送信)もあります。オンにすると、ペルソナの秘密をキャラクターに知られずに済みます。各返信には、ペルソナの**Description**(説明)、**Personality**(性格)、**Backstory**(背景設定)、**Appearance**(外見)、**Scenario**(シナリオ)、**Example Dialogue**(会話例)の代わりに、ペルソナの名前と**Public Face**(周囲に知られている情報)が渡されます。RPGの属性は引き続き送られます。デフォルトではオフで、チャットごとに設定します。

- **Public Face**が空のペルソナは、すべての内容が送られます。
- Impersonateではモデルが自分として書くので、ペルソナの全内容を読みます。
- エージェントは、それぞれの**Persona**ソースに従います。[その他の設定](../agents/custom-agents.md#other-settings)を参照してください。
- プリセットに置いた`{{persona}}`や`{{personaBackstory}}`などのマクロは、指定した内容をそのまま送ります。このスイッチが変えるのは、プリセットの**Persona**マーカーです。[プリセット](../prompts/presets.md)を参照してください。

**Public Face**に書く内容は、[性格と物語](personas.md#personality--story)を参照してください。

## チャットを新規作成するとき

New Chatの設定ウィザードには**Your Persona**(自分のペルソナ)欄があります。同じ検索付きのピッカーと**None**(なし)の選択肢を使います。New Game Setupの設定ウィザードでは、この欄の名前は**Player's Persona**(プレイヤーのペルソナ)になり、チャットはその選択を保持します。

RoleplayまたはConversationのチャットでは、ピッカーに**Create your persona**(自分のペルソナを作る)が表示されることもあります。これを選ぶと、キャラクターカードの質問が表示され、ペルソナが作られます。[Player Setup](interactive-onboarding.md)を参照してください。

## キャラクターとしてプレイする

キャラクターカードを自分として使うには、**Settings → Advanced → Message Tools**(設定 → 詳細設定 → メッセージツール)で**Show characters in Persona pickers**(ペルソナ選択にキャラクターを表示)をオンにします。すると、ピッカーに**Play as a character**(キャラクターとしてプレイ)のグループが表示され、自分のキャラクターが並びます。

## 関連ガイド

- [ペルソナ](personas.md)
- [Player Setup](interactive-onboarding.md)
- [Chat Settingsの概要](../chats/chat-settings.md)
