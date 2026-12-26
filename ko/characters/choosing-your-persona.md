# 채팅에서 페르소나 선택하기

채팅마다 고유한 페르소나가 있습니다. 페르소나는 나를 나타내는 캐릭터 카드입니다. Chat Settings(채팅 설정)에서 고르거나, 채팅을 만들 때 고르거나, 메시지 입력란 근처의 빠른 전환기로 고를 수 있습니다.

시작하기 전에: 페르소나를 만드세요. [페르소나](personas.md)를 참고하세요.

선택은 해당 채팅에만 적용되므로 채팅마다 다른 페르소나를 쓸 수 있습니다. 페르소나를 쓰지 않으려면 **None**(없음)을 선택하세요. 그러면 AI는 나를 "User"라고 부르고 페르소나 정보는 받지 않습니다. 이는 Conversation(대화), Roleplay(롤플레이), Game Mode(게임 모드)에 모두 적용됩니다.

## 열린 채팅에서 빠르게 전환하기

가장 빠른 방법입니다. 컴퓨터에서는 메시지 입력란 근처의 작고 둥근 아바타 버튼이 **Quick Persona Switcher**(빠른 페르소나 전환기)입니다. 툴팁에는 페르소나 이름이 표시되고, 페르소나를 지정하지 않았으면 **Quick Persona Switcher**가 표시됩니다. 메뉴를 열면 **None** 행에 **No persona selected**(페르소나가 선택되지 않았습니다)가 표시됩니다.

1. 아바타 버튼을 클릭하세요. **Personas**(페르소나)라는 제목의 메뉴가 열립니다.
2. 페르소나를 클릭해 곧바로 전환하거나, **None**을 클릭해 페르소나를 쓰지 않도록 하세요.

페르소나는 폴더별로 묶여서 표시됩니다. 폴더가 없는 페르소나는 **Ungrouped**(그룹 없음) 아래에 모입니다.

휴대폰에서는 페르소나 전환과 연결 전환이 한 메뉴를 함께 씁니다. 메시지 입력란 근처의 **Quick Switcher**(빠른 전환기) 화살표를 탭한 다음 **Personas** 탭을 여세요. 같은 메뉴 안에 **Connections**(연결) 탭도 있습니다.

채팅 도중에 페르소나를 바꿔도 앞선 메시지는 다시 쓰이지 않습니다. 이미 보낸 메시지는 각각 보낼 당시의 페르소나를 그대로 간직합니다.

## Chat Settings에서 지정하기

1. **Chat Settings**를 여세요. 버튼은 직접 옮기지 않았다면 채팅 오른쪽 위에 있습니다.
2. **Persona**(페르소나) 섹션을 찾으세요. 안내 문구는 "Your persona defines who you are in this chat."로 시작합니다.
3. **Choose Persona**(페르소나 선택)를 클릭하세요. 페르소나를 지정한 뒤에는 이 버튼이 **Change Persona**로 바뀝니다. 그 전에는 섹션에 "No persona selected."가 표시됩니다.
4. 선택 창에서 검색해(플레이스홀더는 **Search personas**) 페르소나를 클릭하세요.

페르소나를 해제하려면 옆에 있는 X를 클릭하거나 선택 창에서 **None**을 고르세요.

작동하지 않는 경우: 이미 만든 페르소나만 고를 수 있습니다. 먼저 페르소나를 만들거나, 선택 창의 **Create your persona**(내 페르소나 만들기)를 사용하세요([Player Setup](interactive-onboarding.md) 참고).

Game Mode에서는 이 섹션이 게임 속 파티로 표현되지만, 라벨은 그대로 **Persona**입니다.

<a id="color-your-name-in-messages"></a>

### 메시지 속 페르소나 이름에 색상 적용

Roleplay 채팅의 **Persona** 섹션에는 **Color Persona Name in Text**(본문의 페르소나 이름에 색상 적용)가 있습니다. 메시지 속 페르소나 이름, Conversation 표시 이름, **Other names**(다른 이름)를 페르소나의 이름 색상으로 표시합니다. 이 설정을 바꾸기 전까지는 **Characters** 섹션의 **Color Character Names in Text**(본문의 캐릭터 이름에 색상 적용) 설정을 따릅니다. 채팅에 이름이 같은 캐릭터가 있으면 그 캐릭터에는 자체 색상이 적용됩니다. 색상이 표시되려면 Persona Editor의 **Colors**(색상) 섹션에서 페르소나의 이름 색상을 설정하세요.

<a id="send-only-your-public-face"></a>

### Public Face만 전송

Roleplay 채팅의 **Persona** 섹션에는 **Send Public Face**(Public Face 전송)도 있습니다. 페르소나의 비밀을 캐릭터에게 숨기려면 켜세요. 그러면 각 답변에 페르소나의 **Description**(설명), **Personality**(성격), **Backstory**(배경 이야기), **Appearance**(모양), **Scenario**(시나리오), **Example Dialogue**(예시 대화) 대신 페르소나의 이름과 **Public Face**가 전송됩니다. RPG 속성은 그대로 전송됩니다. 기본값은 꺼짐이며 채팅마다 설정합니다.

- **Public Face**가 비어 있는 페르소나는 전체 내용을 보냅니다.
- Impersonate에서는 모델이 나로서 글을 쓰므로 여전히 페르소나 전체를 읽습니다.
- 에이전트는 각자의 **Persona** 소스 설정을 따릅니다. [그 밖의 설정](../agents/custom-agents.md#other-settings)을 참고하세요.
- 프리셋에 넣은 `{{persona}}`나 `{{personaBackstory}}` 같은 매크로는 지정한 내용을 그대로 보냅니다. 이 스위치는 프리셋의 **Persona** 마커를 바꿉니다. [프리셋](../prompts/presets.md)을 참고하세요.

**Public Face**에 쓸 내용은 [성격과 이야기](personas.md#personality--story)을 참고하세요.

## 채팅을 만들 때

New Chat 설정 마법사에는 **Your Persona** 입력란이 있습니다. 여기서도 같은 검색형 선택 창과 **None** 항목을 씁니다. New Game Setup 마법사에서는 이 입력란의 이름이 **Player's Persona**(플레이어 페르소나)이며, 채팅은 그 선택을 유지합니다.

Roleplay나 Conversation 채팅에서는 선택 창에 **Create your persona**도 나타날 수 있습니다. 이 항목은 캐릭터 카드의 질문을 묻고 페르소나를 만들어 줍니다. [Player Setup](interactive-onboarding.md)을 참고하세요.

## 캐릭터로 플레이하기

캐릭터 카드를 내 정체성으로 쓰려면 **Settings → Advanced → Message Tools**(설정 → 고급 → 메시지 도구)에서 **Show characters in Persona pickers**(페르소나 선택기에서 캐릭터 표시)를 켜세요. 그러면 선택 창에 내 캐릭터 목록이 담긴 **Play as a character**(캐릭터로 플레이) 그룹이 나타납니다.

## 관련 가이드

- [페르소나](personas.md)
- [Player Setup](interactive-onboarding.md)
- [채팅 설정 개요](../chats/chat-settings.md)
