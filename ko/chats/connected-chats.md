# Conversation을 Roleplay나 Game에 연결하기

이 가이드에서는 Conversation(대화) 채팅을 Roleplay(롤플레이)나 Game 채팅에 연결해 두 채팅이 컨텍스트를 공유하게 하는 방법을 설명합니다. Roleplay와 연결할 때는 Conversation이 무엇인지 고를 수 있습니다. 이야기에 대해 캐릭터 밖(OOC)에서 대화하는 곳으로 쓰거나, 이야기 안에서 캐릭터와 주고받는 문자 메시지로 쓸 수 있습니다.

**Chat settings**(채팅 설정)의 **Connected chats**(연결된 채팅) 섹션에는 서로 다른 기능 두 가지가 있습니다. **Connected chats** 연결은 일대일이며 직접 설정합니다. **Cross-chat awareness**(채팅방 인지)는 연결이 필요 없으며, 캐릭터가 자신이 등장하는 다른 Conversation 채팅을 기억하게 합니다. [Cross-chat awareness](#cross-chat-awareness)를 참고하세요.

## 연결의 작동 방식

연결은 Conversation 하나를 Roleplay 또는 Game 채팅 하나와 이어 줍니다. 각 채팅은 한 번에 연결을 하나만 가질 수 있습니다.

- Conversation은 연결된 이야기 채팅의 최근 메시지를 매 턴 자동으로 읽습니다. World State 트래커의 현재 장면(장소, 시간, 날짜, 날씨)도 함께 읽습니다. Roleplay의 경우 [이야기 세부 정보](#story-details)를 켜면 캐릭터 정보도 공유합니다. 끄면 장면과 캐릭터 정보가 모두 공유되지 않습니다.
- 캐릭터는 명령어로 반대 방향으로 정보를 전달합니다. [연결을 통해 정보 전달하기](#passing-information-across-the-link)를 참고하세요. 연결이 Roleplay 이야기의 일부라면 새로 보낸 문자도 그 이야기에 들어갑니다. 그 밖의 경우 이야기 채팅은 Conversation을 거꾸로 읽지 않습니다.

## Conversation을 Roleplay나 Game 채팅에 연결하기

시작하기 전에: 두 채팅을 모두 준비해 두세요. [채팅 목록 관리](managing-chats.md)를 참고하세요.

1. Conversation 채팅을 열고 **Chat settings**를 여세요. [채팅 설정 개요](chat-settings.md)를 참고하세요.
2. **Connected chats** 섹션을 여세요.
3. **Link to roleplay or game**(롤플레이 또는 게임에 연결)을 클릭하세요.
4. 선택 창에서 채팅을 검색한 다음 클릭하세요.

그러면 섹션에 연결된 채팅의 이름과 모드가 작은 연결 해제 버튼과 함께 표시됩니다. 이름을 클릭하면 그 채팅이 열립니다. Roleplay라면 [Conversation이 무엇인지](#out-of-character-or-part-of-the-story)도 함께 묻습니다.

작동하지 않는 경우: 선택 창에는 아직 연결되지 않은 채팅만 나타납니다. 먼저 다른 채팅의 연결을 해제하세요.

Conversation 대신 Roleplay나 Game 채팅에서 시작하려면 그 채팅의 **Chat settings → Connected chats**를 열고 **Link to conversation**(대화 연결)을 클릭한 다음 Conversation을 고르세요.

### 연결 해제하기

**Chat settings → Connected chats**를 열고 **Disconnect**(연결 해제)라는 라벨이 붙은 연결 해제 버튼을 클릭하세요. 그러면 그 연결에 딸린 대기 중인 영향 지시와 저장된 노트도 함께 지워집니다. 채팅을 삭제해도 연결이 해제됩니다.

<a id="out-of-character-or-part-of-the-story"></a>

## 캐릭터 밖인지, 이야기의 일부인지

연결된 채팅 아래에서 **Connected chats**는 **The Conversation is**(Conversation의 역할)를 묻습니다. 이 선택은 두 채팅의 설정이 공유하므로 어느 쪽에서든 바꿀 수 있습니다.

- **Out of character**(캐릭터 밖): Roleplay에 대해 이야기 바깥에서 대화합니다. 이야기와 Conversation은 서로 분리되어, 거기에 쓴 내용은 이야기의 일부가 되지 않고, 나와 캐릭터 사이의 문자는 비공개 채팅으로 갑니다. 새 연결은 이 상태로 시작합니다.
- **Part of the story**(이야기의 일부): 나와 캐릭터가 Roleplay 안에서 Conversation으로 문자를 주고받습니다. [연결이 이야기의 일부일 때](#when-the-link-is-part-of-the-story)를 참고하세요.

언제든 바꿀 수 있습니다. Conversation이 캐릭터 밖이던 동안 오간 내용은 바꾼 뒤에도 이야기에 들어가지 않습니다.

시작 상태가 다르거나 선택할 수 없는 연결도 있습니다.

- 비공개 채팅을 그 채팅을 연 Roleplay에 연결하면, 원래 이야기의 일부였으므로 계속 이야기의 일부로 남습니다.
- Game과의 연결에는 이 선택이 없고, 진행 중인 장면에도 없습니다.

<a id="count-the-roleplay-as-time-together"></a> <a id="time-together"></a>

## 함께 보낸 시간

**Time together**(함께 보낸 시간)는 Roleplay나 Game에 연결된 Conversation의 **Connected chats**(연결된 채팅) 섹션에 있는 토글입니다. Roleplay가 연 비공개 채팅에도 표시되며, 이때는 해당 Roleplay에서 함께 보낸 시간을 계산합니다. 기본값은 꺼짐입니다.

켜 두면 연결된 채팅에서 캐릭터와 보낸 시간이 Conversation에서도 그 캐릭터와 보낸 시간으로 계산됩니다.

- 연결된 채팅을 플레이하는 동안 자율 메시지는 기다립니다. 거기서 새 턴이 진행되면, 이어지던 후속 메시지는 Conversation에서 답변했을 때처럼 끝납니다. 타이밍, 쿨다운, 하루 상한은 그대로입니다.
- 자율 메시지는 캐릭터에게 내가 조용했거나 자리를 비웠다고 알려 주지 않습니다.
- 프레즌스 카드의 **Last contact**는 연결된 채팅에 있는 캐릭터의 메시지도 셉니다.

Conversation이 캐릭터 밖이든 이야기의 일부이든 똑같이 동작합니다.

<a id="when-the-link-is-part-of-the-story"></a>

## 연결이 이야기의 일부일 때

이때 Conversation은 이야기 바깥에서 이야기에 대해 나누는 채팅이 아니라, 나와 이야기 속 캐릭터가 주고받는 문자 메시지가 됩니다.

- Roleplay는 Conversation이 전달하는 내용을 캐릭터 밖 OOC 노트가 아니라, 캐릭터들이 알고 있는 문자 메시지로 받습니다.
- Roleplay는 캐릭터에게 `<ooc>` 태그를 제공하지 않습니다.
- Roleplay에서 온 DM(내레이터가 보낸 것이든 내가 쓴 `/dm`이든)은 두 채팅을 한동안 하나로 묶습니다. 최대 8라운드까지 이어지며, 한 라운드는 내가 보낸 메시지와 거기에 달린 답변입니다. 채팅이 `[influence]`로 무언가를 전달하거나 내가 Roleplay에 다시 글을 쓰면, 그로부터 2라운드 뒤에 끝납니다. `[influence]`를 한 번 더 쓸 때마다 다시 2라운드가 주어지지만, 합계 8라운드를 넘지는 않습니다. 다음 DM이 오면 처음부터 다시 시작합니다.
- 그동안 Conversation의 캐릭터는 이야기의 시간을 따릅니다. Roleplay의 World State 트래커에 있는 시간과 날짜, 또는 최근 메시지가 보여 주는 시간입니다. 실제 시계와 캐릭터의 오늘 스케줄은 프롬프트에서 빠집니다. 스케줄상 바쁘거나 오프라인인 캐릭터도 내 메시지에 기다림 없이 답변합니다. 내가 직접 설정한 상태는 그동안에도 적용됩니다. 두 채팅이 묶여 있는 기간이 끝나면 프롬프트가 다시 실제 시간과 스케줄을 사용합니다. 채팅의 메시지 시각, 프레즌스, 자율 메시지는 항상 실제 시간을 기준으로 합니다.
- Conversation 상단의 캐릭터 이름 옆에 있는 시계는 다음 메시지가 이야기의 시간을 따른다는 표시입니다. 이름을 선택하면 그곳이 몇 시인지, 앞으로 몇 라운드 더 이어지는지 볼 수 있습니다.
- 그동안 주고받은 문자는 Roleplay에서 내 다음 턴에 **Texts with** 카드로 기록에 들어갑니다. 그 뒤의 대화는 Conversation에 남습니다. [이야기에 합류하는 문자](#texts-join-the-story)를 참고하세요.
- Conversation의 캐릭터는 자신의 문자가 이야기의 일부라는 안내를 받고, 이야기에서 중요한 내용을 `[influence]`로 전달하도록 권장받습니다.

Roleplay가 연 비공개 채팅([이야기에서 캐릭터에게 문자 보내기](#text-a-character-from-the-story) 참고)은 항상 이야기의 일부로 취급됩니다.

<a id="what-the-other-chat-knows"></a>

## 상대 채팅이 아는 것

연결된 Conversation이나 Roleplay에서 연 비공개 채팅은 답변하기 전마다 Roleplay의 최근 메시지 20개를 읽습니다. Marinara는 이 메시지를 이야기 속 사건으로 제시합니다. 내레이터의 텍스트(내레이터가 보낸 문자가 그 안에 들어 있습니다)와, 카드에 해당하는 "Ylli texted Raven privately" 같은 줄입니다. 이야기의 서술은 이런 채팅 모두에 전달됩니다. 문자, 그에 대한 답변, 전달된 내용은 그 채팅의 캐릭터 중 하나가 보내거나 받은 채팅에만 전달됩니다. 그래서 Raven에게 보낸 비공개 문자는 Raven이 없는 그룹 채팅에 나타나지 않습니다. **Peek prompt**는 답변이 받는 것과 같은 텍스트를 보여 줍니다.

<a id="story-details"></a>

### 이야기 세부 정보

**Story details**(이야기 세부 정보)는 연결된 두 채팅과 Roleplay가 연 비공개 채팅의 **Connected chats** 섹션에 있는 토글입니다. 기본값은 켜짐입니다. 켜 두면 Conversation에서 항상 다음 정보를 받습니다.

- **장면**: Roleplay의 World State 트래커에 기록된 장소, 시간, 날짜, 날씨입니다.
- **캐릭터**: Roleplay의 [Character Tracker](../agents/built-in-agents.md#character-tracker)가 마지막으로 저장한 기분과 옷차림, 현재 장면에 등장하는지와 어디에 있는지입니다. 현재 장면에 없는 캐릭터는 이야기에서 마지막으로 등장한 장소와 시간을 알려 줍니다.
- **생각과 목표**: 일대일 채팅과 캐릭터가 각자 답하는 그룹(**Individual**)에서는 각 캐릭터에게 자신의 생각과 목표만 전달됩니다. **Grouped**(그룹) 방식의 그룹에서는 모두의 답변을 한 번에 작성하므로 각자의 생각과 목표가 이름과 함께 전달됩니다. 내가 쓴 메시지를 다시 생성할 때는 프롬프트에 누구의 생각이나 목표도 포함되지 않습니다.

이야기 밖에서 나누는 Conversation에서는 이 정보가 모두 이야기 속 내용이라고 표시됩니다. 캐릭터는 자신이 맡은 인물이 이야기 속에서 무엇을 입고 어떻게 느끼며 무슨 생각을 하는지 압니다.

끄면 나중에 다른 Roleplay에 연결해도 Conversation에 이 정보가 전달되지 않습니다. Roleplay에서 일어난 일은 여전히 전달되고, 다이렉트 메시지에 답하는 동안에는 이야기 속 시간을 따릅니다.

캐릭터의 트래커 카드에서 **Goal** 또는 **Goals**라는 이름의 사용자 지정 필드에 적힌 내용을 목표로 사용합니다. 장소와 시간에는 World State 트래커가 필요합니다.

Conversation에서는 트래커가 실행되지 않으며 추가 요청도 보내지 않습니다. 트래커 카드에서 숨겼거나 Character Tracker 설정에서 끈 필드는 공유되지 않습니다. Roleplay에서 Character Tracker가 꺼져 있으면 Conversation에는 장면 정보만 전달됩니다. Game과 연결할 때는 이 토글이 없습니다.

### Cross-chat awareness

연결이 없어도 Conversation은 캐릭터의 다른 채팅에서 일어난 일을 알 수 있습니다. **Cross-chat awareness**는 Conversation의 **Connected chats** 섹션에 있는 토글입니다. 설명 문구는 "Characters know what happens in their other chats"입니다. 한 캐릭터가 Conversation 채팅 여러 개에 등장하면, 그 캐릭터는 다른 채팅에서 있었던 일을 기억하고 언급할 수 있습니다. Marinara는 이런 채팅을 공통 사용자가 아니라 공통 캐릭터를 기준으로 찾습니다. 기본값은 켜짐입니다.

프롬프트에서 다른 채팅에서 온 각 줄에는 누가 말했는지가 적힙니다. **Grouped** 그룹 채팅의 답변은 캐릭터별로 한 줄씩 나뉘고, Roleplay에서 온 **From** 카드는 이야기의 서술로 제시되며, 답변이 `[influence]`로 전달한 정보에는 전달된 내용이라는 표시가 붙습니다. 캐릭터에게 숨겨진 메시지는 그 캐릭터의 다른 채팅에서도 계속 숨겨집니다.

<a id="passing-information-across-the-link"></a>

## 연결을 통해 정보 주고받기

캐릭터는 메시지 안에 이런 명령어를 쓰고, Marinara가 내게 보이는 텍스트에서 이를 지웁니다. 직접 할 일은 없습니다. `<influence>`와 `<note>` 태그도 동작합니다.

| 명령어 | 하는 일 |
| --- | --- |
| `[influence]` | Conversation에서 연결된 이야기 채팅으로, 또는 비공개 채팅에서 그 채팅을 연 Roleplay로 보내는 일회성 방향 지시입니다. 다음 이야기 답변이 이를 사용합니다. Roleplay는 그 답변의 기록에 이를 남기므로 이후 턴에서도 알고 있습니다. 연결이 이야기의 일부일 때는 비공개 문자에서 왔는지 그룹 채팅에서 왔는지도 기록됩니다. 그 답변을 재생성하면 다시 사용되고, 답변이 실패하면 다음 답변이 받습니다. Game은 다음 답변이 시작될 때 한 번만 사용합니다. |
| `[note]` | Conversation이나 비공개 채팅의 지속되는 사실 하나를 이야기 채팅에 저장합니다. 지울 때까지 이야기 채팅의 프롬프트에 매 턴 남아 있습니다. |
| `<ooc>` | Roleplay 캐릭터가 이야기 밖으로 나와 연결된 Conversation에 답하게 합니다. Marinara가 그 내용을 그곳에 올립니다. |

### Conversation notes

저장된 `[note]` 사실은 이야기 채팅의 **Chat settings**에 있는 **Conversation notes**(대화 노트) 섹션에 나타납니다. 노트마다 삭제 버튼이 있습니다. **Clear all notes**(모든 노트 지우기)는 확인을 거친 뒤 노트를 모두 지우며, 지운 뒤에는 되돌릴 수 없습니다. 노트가 없으면 섹션에 `[note]`로 저장한 노트가 이곳에 표시된다는 안내가 나옵니다.

<a id="texts-join-the-story"></a>

### 이야기에 합류하는 문자

연결이 이야기의 일부일 때, 그리고 Roleplay가 연 모든 비공개 채팅에서는 DM 뒤에 오가는 문자가 그 이야기 안에서 일어난 일이 됩니다. 기간은 [두 채팅이 묶여 있는 동안](#when-the-link-is-part-of-the-story)입니다. Roleplay에서 내 다음 턴이 되면 새 문자가 먼저 기록에 추가됩니다.

- 채팅마다 카드가 한 장씩, 내 메시지 위에 붙습니다. **Texts with Raven**, 비공개 채팅이면 **Private texts with Raven**, 그룹이면 **Texts in**과 채팅 이름입니다. 여러 채팅에서 대기 중인 문자는 한꺼번에 추가됩니다. 내레이터는 문자를 한 글자도 바꾸지 않고 그대로 읽으며, 요약과 기억에도 이야기의 나머지와 똑같이 포함됩니다. 모델 요청이 더 필요하지 않습니다.
- 카드에는 지난 턴 이후의 최신 메시지 20개가 담기고, 그보다 앞선 메시지가 몇 개 빠졌는지 알려 줍니다. 긴 메시지는 줄여서 담습니다.
- 그 밖의 메시지는 이야기에 추가되지 않습니다. 캐릭터가 그 메시지에서 `[influence]`로 무언가를 전달하면 내 메시지와 거기에 달린 답변만 함께 추가됩니다. 내 메시지와 그 답변 사이에 Roleplay에서 턴을 진행했어도 마찬가지입니다.
- 처음에는 Roleplay의 마지막 답변보다 새로운 문자만 추가되므로, 오래된 채팅의 메시지가 이야기에 한꺼번에 쏟아지는 일은 없습니다.
- 이야기에 이미 나와 있는 문자는 다시 추가되지 않습니다. 내레이터가 보낸 DM, 내가 `/dm`으로 보낸 문자, 그에 대한 **Text from** 답변이 그렇습니다. AI에게서 숨긴 메시지, 또는 Roleplay의 캐릭터 중 한 명에게서 숨긴 메시지는 제외됩니다.
- 카드는 원래 문자 내용을 그대로 보관합니다. 나중에 채팅에서 메시지를 수정하거나 삭제해도 카드는 바뀌지 않습니다. 카드를 삭제할 수 있으며, 그 문자는 다시 추가되지 않습니다.
- 답변을 재생성하거나 이어 써도 아무것도 추가되지 않으며, 새 문자는 내 다음 턴에 추가됩니다. 장면과 호스팅한 멀티플레이어 방에는 카드가 붙지 않습니다.

캐릭터 밖(OOC) 대화에 쓰는 연결은 이야기에 문자를 더하지 않습니다.

<a id="seeing-what-crossed-the-link"></a>

### 연결을 통해 오간 내용 확인하기

카드는 한 채팅에서 다른 채팅으로 무엇이 넘어갔는지 보여 줍니다. 각 카드에는 상대 채팅으로 가는 **Open chat** 버튼이 있고, 긴 텍스트에는 **Show all**이 있습니다. 상대 채팅이 삭제되면 카드는 버튼 없이 기록으로 남습니다.

- Roleplay 답변의 **Text from Raven**: 내레이터가 보낸 DM입니다. Raven의 사진이 붙고, 이야기에서 쓰인 위치에 표시됩니다. 그룹이면 채팅 이름도 나오고(**Text from Raven in GalChat**), 비공개 채팅으로 갔으면 **Private text from Raven**이라고 표시됩니다.
- Conversation의 DM 위에 있는 **From**과 Roleplay 이름: 그 DM이 답하는 Roleplay 메시지입니다.
- Conversation 답변 아래의 **Passed to**와 Roleplay 이름: 그 답변이 `[influence]`로 전달한 내용입니다.
- 문자를 보낸 Roleplay의 **You texted Raven**: 이야기에서 **Text a character**나 `/dm`으로 보낸 문자입니다. 비공개 채팅이면 **privately**라고 표시되고, 아니면 문자가 간 채팅의 이름이 표시됩니다.
- 내 문자 다음에 Roleplay에 나타나는 **Text from Raven**: 그 문자에 대한 Raven의 첫 답변이며, 제목은 같은 방식으로 붙습니다. 그 답변을 재생성하면 카드가 갱신됩니다.
- Conversation에서 그 문자 위에 있는 **Texted from**과 Roleplay 이름: 문자를 보낸 곳입니다. **Open chat**으로 돌아갈 수 있습니다.
- 내레이터의 마지막 답변 바로 뒤 Roleplay에 나타나는 **From your texts with Raven**: Conversation이 전달한 내용입니다. **Grouped** 그룹 채팅은 답변한 캐릭터 대신 채팅 이름으로 표시됩니다. Conversation이 내용을 전달하는 즉시 카드가 나타납니다. 다음 Roleplay 답변이 이를 사용합니다.
- 내 메시지 위 Roleplay에 나타나는 **Texts with Raven**: 그 채팅의 새 문자입니다. [이야기에 합류하는 문자](#texts-join-the-story)를 참고하세요.

<a id="text-a-character-from-the-story"></a>

## 이야기에서 캐릭터에게 문자 보내기

Roleplay를 떠나지 않고 캐릭터에게 문자를 보내려면 메시지 상자 옆의 더하기 메뉴를 열어 **Text a character**를 고르거나 `/dm`을 입력하세요. 문자를 받을 사람을 고르고 내용을 쓰세요. Conversation이 연결되어 있으면 목록 맨 앞에 **Everyone in the linked chat**도 있습니다. 이를 고르면 문자가 일반 메시지처럼 들어가고 그룹이 평소처럼 답변합니다. 연결된 채팅에 캐릭터가 여럿인데 한 명을 고르면 문자가 `@Name`으로 시작해서, 그 캐릭터가 답변합니다. **Send to**에서 **Linked chat**과 **Private chat** 중 고를 수 있습니다. 연결된 Conversation이 없거나 그 캐릭터가 그곳에 없으면 문자는 그 캐릭터와의 비공개 채팅으로 가며, 처음에는 Marinara가 이 채팅을 만듭니다.

연결된 Conversation이 [캐릭터 밖](#out-of-character-or-part-of-the-story)일 때는 캐릭터 한 명에게 보내는 문자가 항상 비공개 채팅으로 가고, **Send to**는 나타나지 않습니다. **Everyone in the linked chat**으로 보낸 문자는 그곳에서 캐릭터 밖의 일반 메시지가 됩니다. 그룹은 평소처럼 답변하고, Roleplay에는 카드가 나타나지 않으며, 내레이터도 읽지 않습니다.

그 밖의 모든 문자는 다음과 같습니다.

- 문자는 그 채팅에 내 메시지로 도착하며, 위에는 Roleplay 이름과 이야기의 현재 상황이 담긴 **From** 카드가 붙습니다.
- 캐릭터는 스케줄상 바쁘거나 오프라인이어도 곧바로 답변합니다. 이야기는 자체 시간으로 흐르므로, 답변에는 캐릭터의 실시간 스케줄과 그로 인한 상태가 반영되지 않습니다. `/status`로 **Offline**으로 해 두어도 휴대폰을 확인한 것처럼 답변합니다. 그룹 Conversation에서는 내가 고른 캐릭터가 답변합니다. `@Name`이 그룹에서 그 캐릭터를 지정해 줍니다. **Everyone in the linked chat**으로 보낸 문자에는 평소의 발언자들이 답변합니다.
- Roleplay는 답변하지 않습니다. **You texted** 카드가 표시되고, 내레이터는 다음 턴에 그 문자를 읽습니다.
- 캐릭터의 첫 답변은 **Text from** 카드로 Roleplay에 돌아옵니다. 돌아오기 전까지는 내레이터가 다음 두 번의 답변 동안, 그 캐릭터가 아직 답하지 않았다는 안내를 받아 직접 답을 쓰지 않습니다.
- 비공개 채팅은 연결된 Conversation처럼 Roleplay의 최근 메시지와 장면을 읽습니다. 그 캐릭터들은 `[influence]`와 `[note]`로 그 Roleplay에만 내용을 돌려보낼 수 있으며, 연결된 채팅과 같은 카드가 쓰입니다. 그곳의 이후 문자는 내 다음 턴에 이야기에 합류합니다.
- **You texted** 카드를 삭제하면 채팅의 문자도 삭제되고, 문자를 삭제하면 카드도 삭제됩니다. 캐릭터의 답변과 **From** 카드는 남지만, 그 답변의 **Text from** 카드는 사라집니다. 답변을 삭제하면 그 **Text from** 카드도 삭제되고, 그 카드를 삭제해도 답변은 남습니다.

```text
/dm Raven "Running late, save me the window seat."
/dm private Raven Just between us.
/dm group Who wants to come hang out?
```

`group`을 쓰면 캐릭터를 고르지 않고 연결된 채팅의 모두에게 문자가 갑니다. 그 채팅이 캐릭터 밖이면 그곳의 일반 메시지가 되며 이야기의 일부는 아닙니다.

<a id="switching-between-connected-chats"></a>

## 연결된 채팅 사이 전환하기

연결이 있으면 두 채팅 모두에 양방향 화살표 아이콘의 **Connected chat**(연결된 채팅) 버튼이 나타납니다. 컴퓨터에서는 처음에 오른쪽 위에 있으며, 끌어서 옮길 수 있습니다. 휴대폰에서는 **Chat tools**(채팅 도구) 점 세 개 메뉴를 열고 **Connected chat**을 연 다음, **Switch to**와 상대 채팅 이름으로 된 항목을 고르세요.

이 컨트롤을 Chat settings 안에 두려면 **Put back in Chat settings**(채팅 설정에 되돌려 놓기)를 선택하세요. 그러면 별도의 **Connected chat** 섹션으로 표시됩니다. 다시 별도 창으로 꺼내려면 그 섹션의 별도 창 버튼을 사용하세요.

## 이 섹션의 다른 컨트롤

- **Discord mirror**(Discord 미러): `https://discord.com/api/webhooks/`로 시작하는 플레이스홀더가 있는 입력란입니다. 웹훅 URL을 붙여 넣으면 채팅 메시지를 Discord 채널에 미러링합니다. [Discord 메시지 미러](../integrations/discord-mirror.md)를 참고하세요.
- **Allow Noodle references**(Noodle 참조 허용): Noodle 타임라인이 이 채팅의 최근 메시지를 가져올 수 있게 합니다. 기본값은 꺼짐이며 Noodle이 설치되어 있을 때만 나타납니다.
- Roleplay의 **Allow character DMs**(캐릭터 DM 허용): Roleplay 캐릭터가 이야기 안에서 나와의 새 Conversation DM을 열 수 있게 합니다. 기본값은 꺼짐이며 연결이 없어도 동작합니다. Roleplay가 이야기의 일부인 Conversation에 연결되어 있고 그 캐릭터가 그 Conversation에 있으면 메시지는 새 DM 대신 그곳에 도착합니다. 그 밖의 캐릭터는 비공개 채팅으로 문자를 보냅니다. 메시지 위에는 Roleplay 이름이 적힌 **From** 카드가 있어, 그 메시지가 답하는 Roleplay 메시지를 보여 줍니다. 캐릭터는 그 카드를 이야기에서 온 맥락으로 읽으며, DM에 내가 쓴 내용으로는 읽지 않습니다. Roleplay 답변에는 DM이 전송된 위치에 **Text from** 카드가 나타나고, 내레이터는 이후 턴에서도 이를 기억합니다. 내레이터는 연결된 채팅 대신 그 캐릭터와의 비공개 채팅으로 DM을 보낼 수도 있습니다.

캐릭터의 DM에 답하는 동안 Conversation은 이것이 문자 대화이며, 그 캐릭터를 직접 만나는 일은 Roleplay에서 이어진다는 안내를 받습니다. 캐릭터는 `[influence]` 명령이 켜져 있으면 `[scene]`으로 장면을 시작하는 대신 문자 대화의 결과를 전달합니다. 같은 채팅의 다른 캐릭터와 한 약속은 여전히 장면을 시작할 수 있습니다.

## 관련 가이드

- [Conversation mode: 시작하기](../conversation/getting-started.md): 자율 메시지와 스케줄.
- [Roleplay mode: 시작하기](../roleplay/getting-started.md): 연결에서 이야기를 담당하는 쪽.
- [Peek prompt: AI가 받은 내용 보기](peek-prompt.md): 한 채팅이 다른 채팅에서 읽은 내용 확인하기.
- [슬래시 명령어 참고](slash-commands.md): `/dm`과 다른 명령어.
