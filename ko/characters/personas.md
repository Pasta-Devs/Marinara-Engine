# 페르소나

페르소나는 채팅에서 나를 나타내는 캐릭터 카드입니다. 내 이름, 내 설명, 그 밖의 선택 항목으로 이루어집니다. Marinara는 이 내용을 모든 프롬프트에 담아 보내므로 AI는 누구와 이야기하는지 알 수 있습니다. 페르소나는 여러 개 보관해 두고 채팅마다 하나를 고를 수 있습니다. 페르소나를 사용하는 방법은 [채팅에서 페르소나 선택하기](choosing-your-persona.md)를 참고하세요.

## 페르소나 만들기

1. 상단 탐색 막대에서 **Personas**(페르소나)를 클릭하세요. 보이지 않으면 먼저 **More**(더보기)를 여세요.
2. **Add**(추가)를 클릭하세요. **Create persona**(페르소나 만들기) 창이 열립니다.
3. **Name**(이름)에 이름을 입력하세요. 필수 항목은 이것 하나뿐입니다.
4. **Create**(만들기)를 클릭하세요.

페르소나는 설명이 빈 상태로 만들어지고 Persona editor(페르소나 편집기)에서 열립니다.

5. **Personality & story**(성격과 이야기) 섹션을 열고 **Description**(설명)에 내 이름, 외모, 행동 방식을 적으세요.
6. 헤더의 **Save**(저장)를 클릭하세요.

그런 다음 사용할 채팅에서 이 페르소나를 고르세요. [채팅에서 페르소나 선택하기](choosing-your-persona.md)를 참고하세요.

## 페르소나가 하는 일

Marinara는 모든 프롬프트에 페르소나를 담아 AI에 보냅니다. 페르소나를 보내지 않으려면 채팅에서 **None**(없음)을 고르세요. 페르소나가 없으면 AI는 나를 "User"라고 부릅니다.

`{{user}}` 매크로는 자리 표시자입니다. Marinara는 프롬프트를 보내기 전에 이 매크로를 페르소나의 이름으로 바꿉니다. 페르소나의 이름이 Alex라면 `{{user}}`는 Alex가 됩니다. [매크로](../prompts/macros.md)를 참고하세요.

## Personas 패널

**Personas** 패널은 내 페르소나 보관함입니다. **List view**에서는 행을 클릭하면 그 페르소나가 Persona editor에서 열립니다. **Grid view**에서는 그림을 클릭해 페르소나를 크게 본 다음 **Edit persona**(페르소나 편집)를 클릭해 편집기를 여세요.

| 컨트롤 | 하는 일 |
| --- | --- |
| **Download**(다운로드) | [Card browser](bot-browser.md)를 엽니다. 여기서 PlotLight의 페르소나도 찾을 수 있습니다. |
| **List view**(목록 보기) / **Grid view**(그리드 보기) | **Personas** 제목의 끝에 있습니다. **Grid view**는 그림을 보여 줍니다. 그림을 클릭하면 페르소나를 더 크게 볼 수 있습니다. 버튼 옆의 **Picture size**(이미지 크기) 슬라이더로 그림 크기를 줄이거나 늘릴 수 있습니다. 패널 헤더의 **Full screen**(전체 화면) 버튼은 그리드를 창 전체에 엽니다. 휴대전화에는 이 버튼이 없습니다. |
| **Add** | 페르소나를 만듭니다. |
| **Import / Export**(가져오기 / 내보내기) | **Import / Export personas**(페르소나 가져오기 / 내보내기) 창을 엽니다. |
| **More actions**(추가 작업, **⋯**) | **Select personas**(페르소나 선택)로 선택 모드를 켜서 여러 페르소나를 한꺼번에 이동하거나 내보내거나 삭제합니다. |
| 검색 상자 | 플레이스홀더는 **Search personas/tags**(페르소나/태그 검색)입니다. 이름, 설명, 코멘트, 태그에서 찾습니다. 태그 검색은 [검색](library-organization.md#search)을 참고하세요. |
| 정렬 드롭다운 | **Manual order**, **A-Z**, **Z-A**, **Newest**, **Oldest**, **Most tokens**(토큰이 많은 순), **Fewest tokens**(토큰이 적은 순, 각 행에도 추정 크기 표시). |
| **New folder**(새 폴더) | 폴더를 만듭니다. 폴더 안에 폴더를 넣을 수 있습니다. [폴더 안의 폴더](library-organization.md#folders-inside-folders)를 참고하세요. |
| **Tags**(태그) | 필터링할 태그 목록을 엽니다. [태그](library-organization.md#tags)를 참고하세요. |

**Manual order**에서는 행을 끌거나, 포커스가 있는 행에서 <kbd>Alt</kbd>+<kbd>Up</kbd> 또는 <kbd>Alt</kbd>+<kbd>Down</kbd>을 누르세요. 터치스크린에서는 행을 길게 눌러 집어 드세요. 행에 마우스를 올리면 **Duplicate**(복제)와 **Delete**(삭제)가 나타납니다. 한 페이지에 다 담기지 않을 만큼 페르소나가 많으면 **Load more**(더 불러오기) 버튼이 나타납니다. 페르소나가 하나도 없으면 패널에 **No personas yet**(아직 페르소나가 없습니다)이라고 표시됩니다.

### Personas 패널 띄우기(컴퓨터)

패널 머리글의 **Float Personas**(Personas를 떠 있는 창으로 열기)를 클릭하거나(화면 속 화면 버튼) 머리글을 힘껏 끌어당기면, 패널이 작업 옆의 별도 창에서 열립니다. 넓게 늘리면 목록이 행을 2열로 보여 주고, 아주 넓은 창에서는 3열로 보여 줍니다. 이동, 고정, 닫기는 Settings와 같습니다. [작업 옆에 패널 띄워 두기](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer)를 참고하세요.

## Persona editor

페르소나를 열면 채팅 영역이 전체 화면 Persona editor로 바뀝니다. 헤더에는 다음이 있습니다.

- **Back**(뒤로) 화살표.
- 아바타 타일. 클릭하면 그림을 업로드합니다. 이미지 생성 연결을 설정해 두었다면 마법봉 버튼으로 그림을 생성할 수도 있습니다.
- 이름 입력란과 코멘트 입력란. 코멘트 입력란은 `Modern AU version` 같은 짧은 라벨용입니다.
- **Save**. 무언가를 바꾸기 전까지는 꺼져 있습니다.
- **…**(**More actions**) 메뉴. **Ask Professor Mari**(Mari 교수님에게 묻기), **Export persona**(페르소나 내보내기), **Move to Characters**(캐릭터로 이동), **Add persona as character**(페르소나를 캐릭터로 추가), **Duplicate persona**(페르소나 복제), **Delete persona**(페르소나 삭제).

편집기를 나가면 먼저 변경 내용이 저장됩니다. 저장에 실패하면 초안을 유지한 채 편집기가 열린 상태로 남습니다.

Persona editor는 [Character editor](creating-and-editing-characters.md#the-character-editor-at-a-glance)와 같은 방식으로 동작합니다. 측면 패널에는 섹션이 그룹별로 나열되며, 모든 섹션은 스크롤하는 한 페이지에 있습니다. 아래 내용은 다른 점을 다룹니다.

| 섹션 | 페르소나에서 다른 점 |
| --- | --- |
| **Basics**(기본 정보) | 아바타, **Name**, **Creator**(제작자), **Title / comment**(제목 / 설명), **Phonetic name**(발음 표기 이름, 음성 합성이 내 이름을 읽을 때만 사용), **Other names**(다른 이름), **Tags**가 있습니다. Roleplay 채팅에서는 다른 이름에도 이름 색상을 적용할 수 있습니다. [메시지 속 페르소나 이름에 색상 적용](choosing-your-persona.md#color-your-name-in-messages)을 참고하세요. |
| **Personality & story** | 아래 [성격과 이야기](#personality--story)를 참고하세요. |
| **Appearance**(모양) | 캐릭터와 마찬가지로 **Image tags**(이미지 태그)와 **Wardrobe**(옷장)를 포함한 외모 설정입니다. |
| **Colors** | 이름, 대사, 메시지 말풍선 색상. [캐릭터 색상과 롤플레이 스탯](colors-and-stats.md)을 참고하세요. |
| **Images**(이미지) | 캐릭터와 같은 **Character sheet**(캐릭터 시트), **Sprites**(스프라이트), **Gallery**(갤러리)가 있습니다. [캐릭터 스프라이트](sprites.md)와 [캐릭터와 페르소나 갤러리](galleries.md)를 참고하세요. |
| **Dialogue**(대화) | **Example dialogue**(예시 대화): 대화 예시입니다. `<START>`로 구분하세요. 내 페르소나에는 `{{user}}`, 상대 캐릭터에는 `{{char}}`를 쓰세요. 페르소나에는 인사말이 없습니다. |
| **Conversation** | Conversation 모드에서만 쓰이는 필드입니다. [Conversation mode 프로필](../conversation/profiles.md)을 참고하세요. |
| **Lorebook**(로어북) | 이 페르소나가 채팅에 있을 때 작동하는 로어북을 연결합니다. [캐릭터와 페르소나에 로어북 연결하기](../lorebooks/linking-to-characters.md)를 참고하세요. |
| **Game stats**(게임 능력치) | 상태 막대와 RPG 속성입니다. [페르소나 스탯](colors-and-stats.md#persona-stats)을 참고하세요. |
| **Card details**(카드 세부 정보) | **Copy**(복사)가 있는 **Persona ID**(페르소나 ID), **Automatic versioning**(자동 버전 관리) 스위치가 있는 **Version**(버전, 기본값 `1.0`), **Summary**(요약, 카드 미리보기와 **Personas** 검색에 쓰는 한두 문장, 채팅에서 AI에 전송되지 않음), **Creator notes**(제작자 노트, AI에 전송되지 않음), **Version history**(버전 히스토리)가 있습니다. |

페르소나에는 **Greetings & dialogue**(인사말과 대화), **Player setup**(플레이어 설정), **Voice**(음성), **Prompts & scripts**(프롬프트와 스크립트) 섹션이 없습니다.

<a id="card-tab"></a>

<a id="personality--story"></a>

### 성격과 이야기

**Personality & story** 섹션에는 AI에 나를 설명하는 필드가 들어 있습니다.

| 필드 | 쓸 내용 | AI에 전송 |
| --- | --- | --- |
| **Description** | 전반적인 정체성과 역할. | 모든 프롬프트 |
| **Personality**(성격) | 기질, 행동, 말버릇. | 예 |
| **Backstory**(배경 이야기) | 이력, 출신, 인간관계. | 예 |
| **Scenario**(시나리오) | 롤플레이에서 나의 기본 상황. | 예 |
| **Public face** | 카드에서 비공개 내용을 뺀 정보입니다. | `{{personaPublicFace}}`를 쓰거나, 에이전트의 **Persona** 소스가 **Public face**이거나, Roleplay 채팅에서 **Send public face**(Public face 전송)를 켰을 때만 전송 |

**Public face**, 그리고 **Appearance**의 **Image tags** 탭과 그 **Negative tags**(네거티브 태그)는 캐릭터에서와 똑같이 동작합니다. [성격과 이야기](creating-and-editing-characters.md#personality--story)와 [외모](creating-and-editing-characters.md#appearance)를 참고하세요. Roleplay 채팅에서는 카드의 나머지 내용 대신 **Public face**를 보낼 수도 있습니다. [Public face만 전송](choosing-your-persona.md#send-only-your-public-face)을 참고하세요. 텍스트 상자에서는 매크로를 쓸 수 있습니다.

다음 기능은 캐릭터에서와 똑같이 동작하며, 대상이 페르소나라는 점만 다릅니다.

- 각 필드 위의 마법봉 버튼으로 필드를 대신 작성할 수 있습니다. [마법봉으로 카드 필드 생성](creating-and-editing-characters.md#write-a-card-field-with-the-wand)을 참고하세요.
- **Appearance** 아래의 **Wardrobe**에는 채팅에서 **Chat settings → Wardrobe**(채팅 설정 → 옷장)로 고를 수 있는 의상과 변신이 들어 있습니다. [옷장: 의상과 변신](wardrobe.md)을 참고하세요.
- 각 필드 아래의 **Add alternative field**(대체 필드 추가)로 선택한 채팅에 다른 버전을 줄 수 있습니다. **Active in** 목록에는 이 페르소나를 쓰는 채팅만 표시되며, 채팅에서 다른 페르소나를 선택하면 할당이 일시 중지됩니다. 각 대체 필드에 이름을 붙일 수 있고, **Chat settings → Card field alternatives**(채팅 설정 → 카드 대체 필드)에서 서로 전환할 수 있습니다. [선택한 채팅에서 대체 필드 사용](creating-and-editing-characters.md#use-an-alternative-field-in-selected-chats)을 참고하세요.
- **Version history**는 **Card details** 섹션에 있습니다. 처음 편집하기 전에는 `Previous persona states will appear here after the next edit.`이 표시됩니다. **Reset**(초기화)은 모든 스냅샷을 삭제하고 버전을 1.0으로 설정합니다. [버전 히스토리](creating-and-editing-characters.md#version-history)를 참고하세요.

<a id="stats-tab"></a>

### 게임 스탯

**Game stats** 섹션에는 서로 다른 두 블록이 있습니다. **Enable Persona Stats**(페르소나 능력치 활성화)는 허기와 기분 같은 욕구를 나타내는 상태 막대이며, **Persona Stats**(페르소나 스탯) 에이전트가 이야기 전개에 따라 조정합니다. **Enable Roleplay stats**(롤플레이 스탯 활성화)는 HP 같은 풀과 힘 같은 속성입니다. **Tracker custom fields**([트래커 커스텀 필드](colors-and-stats.md#tracker-custom-fields) 참고)와 **Game mode icon**(Game mode 아이콘)도 있으며, Game mode 규칙 집합이 설치되어 있으면 **Ruleset sheets**(룰셋 시트)도 있습니다. 여기서 정한 값은 새 채팅을 시작할 때의 기본값입니다. [페르소나 스탯](colors-and-stats.md#persona-stats)과 [에이전트가 스탯을 갱신하는 방식](colors-and-stats.md#how-agents-update-your-stats)을 참고하세요.

## 페르소나 가져오기와 내보내기

페르소나는 캐릭터와 같은 가져오기 창과 내보내기 형식을 사용합니다. 가져오려면 **Personas** 패널에서 **Import / Export**를 클릭한 다음 **Import**(가져오기)를 클릭하세요. **Import persona**(페르소나 가져오기) 창은 **Import character**(캐릭터 가져오기)와 같은 파일을 받으며, 여러 파일을 한꺼번에 가져올 수도 있습니다. 내보내려면 편집기에서 **…**, **Export persona** 순으로 클릭하세요. 여러 개를 내보내려면 **Import / Export**, **Export**(내보내기) 순으로 클릭하고 페르소나에 체크한 다음 **Export (N)**을 클릭하세요. **Export persona** 창에서는 **Marinara native**(Marinara 기본 형식), **Compatible JSON**(호환 JSON), **Compatible PNG card**(호환 PNG 카드)를 고를 수 있습니다. [페르소나 가져오기와 내보내기](import-export.md#import-and-export-personas)를 참고하세요.

## 페르소나 복제하기와 삭제하기

복제하려면 행에서 **Duplicate**를 클릭하거나 편집기의 **…** 메뉴에서 **Duplicate persona**를 클릭하세요. 복사본의 이름은 "{original name} (copy)"이며, 카드 필드, 색상, 스탯, Convo 필드가 모두 유지됩니다. 어느 채팅의 페르소나도 바뀌지 않습니다.

삭제하려면 행에서 **Delete**를 클릭하거나 편집기의 **…** 메뉴에서 **Delete persona**를 클릭한 다음 확인하세요. 삭제는 되돌릴 수 없습니다. 여러 개를 삭제하려면 **More actions**(**⋯**), **Select personas** 순으로 클릭하고 페르소나를 체크한 다음 선택 막대에서 **Delete**를 사용하세요. 삭제에 실패하면 해당 페르소나가 선택된 채로 남으므로 다시 시도할 수 있습니다.

<a id="move-a-card-between-characters-and-personas"></a>

## Characters와 Personas 사이에서 카드 옮기기

Persona editor의 **…** 메뉴에 있는 **Move to Characters**와 Character editor의 **Move to Personas**(페르소나로 이동)는 같은 카드를 다른 라이브러리로 옮깁니다. 복사하지 않습니다. 카드의 채팅, 갤러리, 버전, 로어북, 음성을 유지하며 편집기는 그 카드를 연 채로 남습니다.

- 저장하지 않은 변경 내용을 먼저 저장합니다. 저장에 실패하면 카드는 제자리에 남습니다.
- 각 라이브러리는 자체 폴더를 사용하므로 카드는 기존 폴더에서 빠집니다.
- 메시지에 몇 초 동안 **Undo**(되돌리기)가 표시됩니다. 카드를 이전 라이브러리와 원래 있던 폴더로 되돌립니다.
- Professor Mari는 캐릭터로 남습니다.
- 채팅에서 그 카드로 플레이하고 있었다면 이동 후에도 계속 그 카드로 플레이합니다. 해당 채팅의 로어북, 의상, 메시지 기록은 유지됩니다.
- 기존 게임은 카드를 이동한 뒤에도 플레이어를 유지합니다. 새 게임에서는 페르소나에서만 플레이어를 고를 수 있습니다.

카드를 유지하면서 다른 라이브러리에 독립적인 사본을 만들려면 대신 **Add persona as character**나 **Import character as persona**(캐릭터를 페르소나로 가져오기)를 사용하세요.

## 페르소나를 캐릭터로 추가하기

편집기 헤더의 **…** 메뉴에서 **Add persona as character**는 내 캐릭터에 새 카드를 만듭니다. 카드의 필드와 아바타를 복사하지만, 갤러리와 캐릭터 시트는 복사하지 않습니다. 새 카드에서는 아바타 자르기, 갤러리에서 고른 **Game mode icon**, 대체 필드를 쓰는 채팅, 이 세 가지를 다시 설정하세요. 페르소나는 그대로 남습니다. 새 카드를 편집하려면 [캐릭터 만들기와 편집](creating-and-editing-characters.md)을 참고하세요.

## 관련 가이드

- [채팅에서 페르소나 선택하기](choosing-your-persona.md)
- [캐릭터 색상과 롤플레이 스탯](colors-and-stats.md)
- [옷장: 의상과 변신](wardrobe.md)
- [캐릭터 만들기와 편집](creating-and-editing-characters.md)
- [Conversation mode 프로필](../conversation/profiles.md)
- [매크로](../prompts/macros.md)
