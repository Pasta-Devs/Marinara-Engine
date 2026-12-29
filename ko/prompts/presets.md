# Preset Editor와 프롬프트 관리

프리셋은 프롬프트의 설계도를 저장해 둔 것입니다. 프롬프트는 Marinara가 답변마다 모델에 보내는 글입니다. 프리셋은 무엇을 어떤 순서로 넣을지 정합니다. 직접 작성한 지시, 캐릭터 카드, 페르소나, 채팅 기록, 로어북 항목 등이 여기에 들어갑니다. **Preset Editor**(프리셋 편집기)로 프리셋을 만든 다음 채팅에 지정하세요.

프리셋은 **Roleplay**(롤플레이) 채팅의 프롬프트를 구성합니다. **Conversation**(대화) 채팅과 **Game** 채팅은 대신 프롬프트 입력란 하나를 씁니다([Conversation 채팅과 Game 채팅](#conversation-and-game-chats) 참고). 프리셋에는 API 키가 필요하지 않지만, 프롬프트를 보내려면 정상 작동하는 계정이 있어야 합니다. [AI 제공자에 연결하기](../connections/connecting-to-a-provider.md)를 참고하세요.

## 채팅에 프리셋 지정하기

프리셋은 채팅이 사용해야 비로소 동작합니다. **Roleplay** 채팅에서는 아래 두 곳 중 한 곳에서 프리셋을 지정할 수 있습니다. 직접 만들려면 [프리셋 만들기](#create-a-preset)를 참고하세요.

**Presets**(프리셋) 패널에서 지정하기:

1. 채팅을 여세요.
2. **Presets** 패널에서 프리셋 행을 찾으세요. 컴퓨터에서는 행 위에 마우스를 올리면 버튼이 나타납니다.
3. 더하기 표시가 있는 채팅 버튼(**Add … to the active chat**, 활성 채팅에 추가)을 클릭하세요. 체크 표시는 프리셋이 사용 중이라는 뜻입니다. 체크 표시를 클릭하면 지정이 해제됩니다.

**Chat Settings**(채팅 설정)에서 지정하기:

1. 채팅을 연 다음 **Chat Settings**를 여세요.
2. **Prompt Preset**(프롬프트 프리셋)을 찾아 드롭다운에서 프리셋을 고르세요.

프리셋에 변수가 있으면 **Configure Preset Variables**(프리셋 변수 구성) 창이 열립니다. [프리셋 변수](preset-variables.md)를 참고하세요. 프리셋을 바꾸면 앞서 고른 변수 값은 지워집니다.

<a id="create-a-preset"></a>

## 프리셋 만들기

1. 상단 표시줄에서 **Presets** 패널을 여세요.
2. **Add**(추가, 플러스 아이콘)를 클릭하세요. **Create preset**(프리셋 만들기) 창이 열립니다.
3. **Name**(이름)을 입력하세요. 필수 입력란입니다. 원하면 **Description**(설명)도 추가하세요.
4. **Create**(만들기)를 클릭하세요. 프리셋이 **Preset Editor**에서 열립니다.
5. **Sections**(섹션) 탭에서 프롬프트를 구성하세요.
6. 다른 탭에서 바꾼 것이 있으면 오른쪽 위의 **Save**(저장)를 클릭하세요.

**Sections**(섹션) 탭은 자동으로 저장됩니다. 섹션, 그룹, 변수는 편집하는 대로 저장됩니다. 다른 탭에서는 바꾼 다음 **Save**를 클릭하세요. **Revert**(되돌리기)는 마지막으로 저장한 상태로 되돌립니다. 저장하지 않은 편집 내용이 있는 채로 편집기를 나가면 Marinara가 그 내용을 저장합니다.

프리셋을 내보내려면 위쪽 막대에서 **More**(더보기, 점 세 개)를 클릭한 다음 **Export preset**(프리셋 내보내기)을 클릭하세요. 저장하지 않은 편집 내용이 있으면 Marinara가 먼저 저장하라고 요청합니다. 프리셋을 삭제하려면 **More**를 클릭한 다음 **Delete preset**(프리셋 삭제)을 클릭하세요.

## Presets 패널

패널에는 **Prompts**(프롬프트), **Regexes**(정규식), **Tools**(도구), **Profiles**(프로필) 탭이 있습니다. 각 탭 상단에는 같은 버튼 줄과 검색창이 있습니다. **Prompts** 탭에서 **Add**로 프리셋을 만들고, **Import / Export**(가져오기 / 내보내기)로 `.json`이나 `.zip` 파일을 불러오거나 프리셋을 파일로 저장하세요. 여러 프리셋을 한 번에 옮기거나 내보내거나 삭제하려면 **More actions**(추가 작업, 검색창 옆의 점 세 개)를 클릭한 다음 **Select presets**(프리셋 선택)를 클릭하세요. **Select all**(모두 선택)은 검색 결과에 나온 모든 프리셋을 체크합니다. **Regexes** 탭에는 [정규식 스크립트](../extending/regex-scripts.md#manage-your-scripts), **Tools** 탭에는 [사용자 지정 도구](../extending/custom-tools.md), **Profiles** 탭에는 [채팅 설정 프로필](../chats/settings-profiles.md#the-profiles-tab)이 있습니다.

- **Search presets**는 목록을 걸러 냅니다.
- 정렬 메뉴에서는 **Manual order**(수동 정렬), **A-Z**, **Z-A**, **Newest**, **Oldest**, **Most tokens**(토큰이 많은 순), **Fewest tokens**(토큰이 적은 순) 중에서 고릅니다. 크기는 프리셋이 항상 보내는 활성 섹션의 텍스트 자체를 기준으로 계산합니다. 캐릭터, 로어북, 채팅 기록 등의 마커 섹션은 채팅별로 채워지므로 집계에 포함되지 않습니다. 각 행에 추정 크기가 표시됩니다. **Manual order**에서는 행을 끌거나, 포커스가 있는 행에서 <kbd>Alt</kbd>+<kbd>Up</kbd> 또는 <kbd>Alt</kbd>+<kbd>Down</kbd>을 누르세요. 터치스크린에서는 행을 길게 눌러 집어 드세요.
- **New Folder**(새 폴더)로 프리셋을 폴더로 묶을 수 있습니다. 프리셋을 폴더 위로 끌어다 놓고, 폴더 이름은 더블 클릭하거나 두 번 탭해서 바꾸세요. 폴더 안에 폴더를 넣을 수 있습니다. [폴더 안의 폴더](../characters/library-organization.md#folders-inside-folders)를 참고하세요.

각 행에는 이름, 래핑 형식, 섹션 개수, 작성자가 표시됩니다. 별표로 지정한 기본 프리셋에는 **DEFAULT**(기본) 배지가 붙습니다. 행을 클릭하면 프리셋이 열립니다.

### Presets 패널 띄우기(컴퓨터)

패널 머리글의 **Float Presets**(Presets를 떠 있는 창으로 열기)를 클릭하거나(화면 속 화면 버튼) 머리글을 힘껏 끌어당기면, 패널이 작업 옆의 별도 창에서 열립니다. 넓게 늘리면 각 탭의 목록이 행을 2열로 보여 주고, 아주 넓은 창에서는 3열로 보여 줍니다. 이동, 고정, 닫기는 Settings와 같습니다. [작업 옆에 패널 띄워 두기](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer)를 참고하세요.

## Preset Editor의 탭

| 탭 | 담긴 내용 |
| --- | --- |
| **Overview**(개요) | 이름, 작성자, 설명, 그림, 래핑 형식. |
| **Parameters**(파라미터) | 시작 생성 설정. [생성 파라미터](generation-parameters.md)를 참고하세요. |
| **Sections** | 블록과 마커로 짜는 프롬프트 구조. |
| **Prompts** | Conversation 채팅과 Game 채팅의 모드 프롬프트. |
| **Regex**(정규식) | 이 프리셋에 연결된 정규식 스크립트와 **Scoped regex default**(범위 정규식 기본값). [정규식 스크립트](../extending/regex-scripts.md)를 참고하세요. |

### Overview 탭

- **Name**은 **Presets** 패널에 표시되는 제목입니다.
- **Description**은 짧은 요약입니다.
- **Wrap Format**(감싸기 형식)은 섹션을 어떤 형식으로 만들지 정합니다([래핑 형식](#wrap-formats) 참고).
- **Author**(작성자)는 선택 사항인 제작자 이름으로, 프리셋을 공유할 때 쓸모가 있습니다.

읽기 전용 카드 두 개에 **Sections**와 **Groups**(그룹) 개수가 표시됩니다.

### Prompts 탭

- **Conversation Mode**(대화 모드)는 이 프리셋의 Conversation 프롬프트를 넣는 텍스트 상자입니다. 비워 두면 내장 프롬프트를 씁니다.
- **Roleplay Mode**(롤플레이 모드)는 여기서 편집할 수 없습니다. Roleplay는 **Sections**에서 조립한 프롬프트를 씁니다.
- **Game Mode**(게임 모드)는 이 프리셋의 Game 프롬프트를 넣는 텍스트 상자입니다. 비워 두면 내장 프롬프트를 씁니다.

<a id="game-story-settings"></a>

#### 게임 스토리 설정

프리셋에 스토리 스타일, 폭력 묘사 수준, 콘텐츠 제한 사항을 담아 Game Mode에 적용하면 게임마다 설정할 필요가 없습니다. [스토리 스타일, 폭력 묘사, 콘텐츠 제한 사항](../game/story-settings.md#story-style-violence-and-content-boundaries)을 참고하세요.

1. **Prompts** 탭에서 **Game story settings**(게임 스토리 설정) 아래의 **Bring story settings to games that use this preset**(이 프리셋을 사용하는 게임에 스토리 설정 적용)을 켜세요.
2. **Story style**(스토리 스타일)과 **Violence**(폭력 묘사) 수준을 고르세요. **Follow rating**(등급 따르기)은 각 게임의 폭력 묘사를 해당 등급의 기본값으로 유지합니다.
3. 선택 사항으로 **Content boundaries**(콘텐츠 제한 사항)를 한 줄에 하나씩 적으세요.
4. **Save**를 클릭하세요.

설정 마법사나 **Chat Settings → Prompt Preset**(채팅 설정 → 프롬프트 프리셋)에서 게임에 사용할 프리셋을 고르면 게임에 그 프리셋의 스토리 스타일과 폭력 묘사가 적용됩니다. 프리셋의 제한 사항은 게임의 기존 제한 사항에 추가되므로 게임 자체의 제한 사항은 하나도 삭제되지 않습니다. 나중에 프리셋을 편집해도 이미 그 프리셋을 선택한 게임은 바뀌지 않습니다. 프리셋을 복제하거나 내보내거나 가져올 때도 이 설정이 유지됩니다.

## Marinara's Universal Preset 편집하기

**Marinara's Universal Preset**(Marinara 범용 프리셋)은 기본 제공 프리셋이며, **Presets** 패널에서 **Built-in**(내장) 표시가 붙어 있습니다. 다른 프리셋처럼 열어서 편집하세요. 편집 내용은 Marinara를 업데이트해도 유지됩니다.

편집 내용을 취소하려면 기본 제공 버전으로 되돌리세요.

1. 프리셋을 열고 위쪽 막대에서 **More**(점 세 개)를 클릭하세요. 프리셋이 기본 제공 버전과 달라지면 메뉴에 **Restore defaults**(기본값 복원)가 있습니다.
2. **Restore defaults**를 클릭한 다음 **Restore defaults**를 한 번 더 클릭해 확인하세요. 프리셋에 저장한 편집 내용과 저장하지 않은 편집 내용이 모두 기본 제공 버전으로 바뀝니다.

**Presets** 패널에서 이 프리셋을 삭제해도 프리셋이 지워지지 않고 기본값으로 복원되므로, 이 프리셋을 쓰는 채팅은 프리셋을 그대로 유지합니다.

업데이트로 이 프리셋의 새 버전이 나오면, Marinara는 프리셋을 편집하지 않은 경우에만 새 버전을 적용합니다. 편집했다면 편집 내용이 유지되며, **Restore defaults**는 현재 프리셋을 새 버전으로 교체합니다.

이 프리셋은 프롬프트 텍스트는 제공하지만 생성 파라미터는 제공하지 않으므로, **Parameters** 탭에는 설정이 없습니다. 예전에 저장된 샘플링, 추론, 서식, 토큰 설정은 무시되고, 대신 모델 설정, 채팅별 덮어쓰기, 앱 기본값이 적용됩니다.

<a id="sections-and-markers"></a>

## 섹션과 마커

프롬프트는 **Sections** 탭에서 만듭니다. 섹션은 위에서 아래 순서로 조립됩니다.

1. **Add Section**(섹션 추가)을 클릭하세요.
2. **Prompt Block**(프롬프트 블록)이나 마커, 에이전트 섹션을 고르세요. 목록은 섹션이 넣는 내용별로 묶여 있고, 검색창에서는 이름이나 설명으로 섹션을 찾을 수 있습니다. **In preset**은 프리셋에 이미 들어 있는 섹션을 보여 줍니다.

**Prompt Block**은 직접 쓰는 글입니다. 시스템 지시, 어조 규칙처럼 모든 프롬프트에 넣고 싶은 것을 씁니다. 마커에는 자체 글이 없습니다. Marinara가 프롬프트를 보낼 때 채팅의 실제 내용으로 채웁니다.

| 마커 | 삽입되는 내용 |
| --- | --- |
| **Character Info** | 현재 캐릭터 카드의 세부 정보. |
| **Persona**(페르소나) | 현재 페르소나의 세부 정보. |
| **Chat History**(채팅 히스토리) | 채팅 메시지. |
| **Recent History** | **Chat History**에서 가져온 최신 채팅 메시지. [Recent History로 기록 나누기](#split-the-history-with-recent-history)를 참고하세요. |
| **Chat Summary**(채팅 요약) | 취합된 채팅 요약. |
| **Older Summaries** | **Semantic retrieval**이 답변마다 회상하는 오래된 요약으로, **Chat Summary**에서 가져옵니다. [회상된 요약을 Older Summaries로 옮기기](#move-recalled-summaries-with-older-summaries)를 참고하세요. |
| **Dialogue Examples** | 캐릭터의 예시 대화. |
| **Lorebook Marker (All)** | 활성 로어북 항목 전체. |
| **Lorebook Marker (Before)** | 앞에 들어가도록 설정한 로어북 항목. |
| **Lorebook Marker (After)** | 뒤에 들어가도록 설정한 로어북 항목. |
| **Memory Recall**(기억 회상) | [Memory Recall](../agents/memory.md)이 각 답변을 위해 찾은 기억입니다. 이 마커가 없으면 채팅 기록 바로 앞에 들어갑니다. |

마커 행에는 **MARKER**(마커) 배지가 붙습니다. 대부분의 마커에는 직접 입력할 수 없습니다. 로어북 항목을 앞과 뒤로 나누려는 것이 아니라면 **Lorebook Marker (All)**을 쓰세요.

드물게 쓰는 마커가 다섯 가지 더 있습니다.

- **Current Scene Summary**(현재 장면 요약)와 **Recalled Scenes**(회상된 장면)는 Advanced Memory Recall이 만든 요약을 배치합니다. **Recalled Scenes** 마커가 없으면 요약은 채팅 기록 앞에 나타납니다. [Advanced Memory Recall](../agents/advanced-memory.md#preset-placement)을 참고하세요.
- **Others' Public Faces**(다른 캐릭터의 Public Face)는 Individual 모드의 그룹 Roleplay 채팅에서 **Others' Public Faces**가 켜져 있을 때 다른 캐릭터의 Public Face를 배치합니다. 등장인물 정보를 한데 모으려면 **Character Info**나 **Persona** 옆에 두세요. 이 마커가 없거나 숨겨져 있으면 첫 번째 시스템 메시지 바로 뒤에 들어갑니다. [그룹 채팅과 여럿이 나누는 대화](../chats/group-chats.md)를 참고하세요.
- **Current Wardrobe**(현재 옷장)는 이 채팅에서 각 캐릭터가 무엇을 입고 있는지 알려 주는 메모를 배치합니다. 이 마커가 없으면 채팅 기록 바로 뒤에 들어갑니다. 메모를 빼려면 마커를 숨기세요. [캐릭터 만들기와 편집](../characters/creating-and-editing-characters.md)을 참고하세요.
- **ID Macro Cards**(ID 매크로 카드)는 캐릭터의 카드 ID를 이중 중괄호 안에 입력해 프롬프트로 불러온 캐릭터 카드를 배치합니다. 이 마커가 없으면 기본 위치에 들어갑니다. [프롬프트 매크로](macros.md)를 참고하세요.

활성화된 **Dialogue Examples** 마커가 없으면, 비어 있지 않은 예시 대화가 프리셋의 래핑 형식에 맞춰 **Character Info**의 시나리오 뒤에 덧붙습니다. 위치를 직접 정하려면 이 마커를 추가하세요. Marinara가 예시 대화를 두 번 넣는 일은 없습니다.

채팅에 활성 로어북이 있는데 프리셋에 로어북 마커가 없으면 "Add a lorebook marker when this preset should receive active lorebook entries."라는 경고가 나타납니다. 항목이 모델에 전달되도록 로어북 마커를 추가하세요. [로어북 개요](../lorebooks/overview.md)를 참고하세요.

"inject as section"을 켠 사용자 지정 에이전트가 있으면 추가 메뉴에 **Agent Sections**(에이전트 섹션)가 나타납니다. 각 섹션은 해당 에이전트의 최신 출력을 넣으며, 그 앞뒤로 직접 지시를 덧붙일 수 있습니다.

### 섹션 편집하기

1. 섹션 이름이나 화살표를 클릭해 펼치세요.
2. **Name**이나 역할(**System**, **User**, **Assistant**)을 바꾸세요.
3. **Prompt Block**이라면 텍스트를 편집하세요. 텍스트에는 [매크로](macros.md)를 쓸 수 있습니다.

변경할 때마다 자동으로 저장됩니다.

행의 컨트롤은 다음과 같습니다.

- **Duplicate**(복제)는 섹션을 복사합니다.
- 눈 아이콘은 섹션을 켜거나 끕니다.
- **Delete**(삭제)는 섹션을 지웁니다.
- 순서를 바꾸려면 손잡이를 끌거나, 위아래 화살표를 쓰거나, 터치스크린에서 길게 누르세요.

### 그룹

그룹은 여러 섹션을 컨테이너 하나로 묶습니다.

1. **Sections** 탭에서 **Groups**를 클릭한 다음 **New Group**(새 그룹)을 클릭하세요.
2. 그룹 이름을 클릭해 이름을 바꾸세요.
3. 섹션을 펼치고 **Group**(그룹) 드롭다운에서 그 그룹을 고르세요.

**XML**이면 그룹은 부모 태그 하나가 됩니다. **MARKDOWN**이면 제목 하나가 됩니다. 같은 그룹에 속해 있어도 서로 붙어 있지 않은 섹션에는 각각 별도의 태그나 제목이 붙습니다. 그룹을 삭제해도 안에 있던 섹션은 지워지지 않습니다. 그룹에서 빠질 뿐입니다.

### 위치와 깊이

각 섹션의 편집기에는 **Position**(위치)이 있습니다.

- **Ordered (in sequence)**(순서대로)는 섹션을 목록에 놓인 자리에 그대로 넣습니다. 보통은 이 방식을 씁니다.
- **Depth (from end of chat)**(깊이, 채팅 끝 기준)은 **Depth**(깊이) 숫자를 써서, 채팅 끝에서 지정한 메시지 수만큼 위쪽에 섹션을 넣습니다. 깊이가 0이면 마지막 메시지 뒤에 들어갑니다. 모델이 최신 메시지 가까이에서 봐야 하는 당부에 쓰세요.

<a id="wrap-formats"></a>

## 래핑 형식

**Overview** 탭의 **Wrap Format**은 각 섹션을 어떻게 감쌀지 정합니다.

| 형식 | 결과 |
| --- | --- |
| **XML** | 각 섹션이 태그 안에 들어갑니다. 그룹은 부모 태그가 됩니다. 기본값입니다. |
| **MARKDOWN** | 각 섹션에 제목이 붙습니다. 그룹은 한 단계 위의 제목이 됩니다. |
| **NONE** | 감싸지 않습니다. 내용이 쓴 그대로 전송됩니다. |

대부분의 모델에는 XML이 잘 맞습니다. 태그가 없을 때 모델이 더 잘 답하는 경우에만 다른 형식을 시도해 보세요.

**Prompt Block** 하나만 태그나 제목 없이 보내려면 그 블록을 펼치고 **Send without wrapper**(래퍼 없이 전송)를 켜세요. 그룹의 태그가 여전히 블록을 감쌀 수 있으므로, 아무것도 감싸지 않은 상태로 보내려면 블록을 그룹에서 빼세요. 마커는 항상 래퍼를 유지하며, 형식이 **NONE**이면 이 스위치는 표시되지 않습니다.

<a id="conversation-and-game-chats"></a>

## Conversation 채팅과 Game 채팅

이 채팅들은 Sections로 프롬프트를 조립하지 않습니다. 모드 프롬프트 하나를 씁니다. **Chat Settings**의 **Prompt Preset** 섹션에는 저장된 프리셋이 나열된 **Prompt source**(프롬프트 소스) 드롭다운이 있습니다. 처음에는 **Default conversation prompt**(기본 대화(콘보) 프롬프트) 또는 **Default game prompt**(기본 게임 프롬프트)로 시작하며, 프리셋이 하나도 없으면 **No presets available**(사용 가능한 프리셋 없음)이라고 표시됩니다. Conversation 채팅이 열려 있는 동안에는 **Presets** 패널에 프리셋을 채팅에 추가하는 버튼이 없습니다.

드롭다운 아래의 배지는 프롬프트를 어디서 가져오는지 보여 줍니다.

| 배지 | 의미 |
| --- | --- |
| **Default** | 내장 프롬프트. |
| **Preset** | 고른 프리셋의 프롬프트. |
| **Style**(스타일) | 선택한 GM 프롬프트 스타일의 프롬프트. Game 채팅에만 있습니다. |
| **Custom** | 이 채팅에만 적용되는 채팅 전용 편집본. 다른 모든 것보다 우선합니다. |

텍스트 상자에는 사용 중인 프롬프트가 표시됩니다. 내용을 고치면 채팅 전용 사본이 만들어집니다. 입력한 글이 프리셋이나 기본값과 완전히 같으면 Marinara는 사용자 지정이 아닌 것으로 처리합니다. 사용자 지정 편집본이 있는 동안에는 툴팁이 **Reset to default prompt**(기본 프롬프트로 초기화)인 초기화 아이콘이 나타납니다.

Game 채팅에는 컨트롤이 더 있습니다. **Story style**, **Violence**, **Content boundaries**, **Rating guidelines**(등급 지침)는 게임 이야기에 무엇이 들어갈 수 있는지 정합니다. [게임 도중 변경하기](../game/story-settings.md#change-them-during-a-game)를 참고하세요. 프롬프트를 조정하는 컨트롤도 두 개 있습니다. **GM prompt style**(GM 프롬프트 스타일)은 Game 프롬프트만 대체하며, 채팅 전용 편집본이 여전히 우선합니다. **Extra instructions**(추가 지침)는 Game 프롬프트에 글을 덧붙입니다. 길이는 2000자까지이며, "Write in the style of Terry Pratchett." 같은 지시를 넣을 수 있습니다.

<a id="order-sections-for-prompt-caching"></a>

## 프롬프트 캐시를 위한 섹션 순서 정하기

프롬프트 캐시는 서비스가 이미 읽은 프롬프트의 앞부분을 재사용하게 하므로, 긴 채팅의 비용이 줄고 답변이 빨라집니다. 서비스는 지난 메시지 이후 처음 바뀐 텍스트 앞까지만 프롬프트를 재사용합니다. 따라서 바뀌지 않는 텍스트는 위쪽에 두고, 자주 바뀌는 텍스트는 프롬프트 뒤쪽에 두세요. 요금과 캐시에 필요한 최소 길이는 제공자와 모델에 따라 다릅니다.

메시지마다 자주 바뀌는 텍스트:

- **회상한 기억.** 기본적으로 채팅 기록 앞에 배치되므로, 기억이 바뀌면 서비스가 캐시된 기록을 재사용할 수 없습니다. 기억을 직접 배치하려면 프리셋에 **Memory Recall** 마커를 추가하세요. **Chat History** 아래로 끌거나 **Position**을 **Depth (from end of chat)**로 설정해 기록 안에 넣으세요. 모델이 이야기보다 기억을 먼저 읽으면 답변이 기억을 더 잘 따르므로, 기본적으로 기록 앞에 배치합니다.
- **회상한 요약.** **Semantic retrieval**이 회상하는 요약도 같은 식으로 바뀝니다. **Older Summaries** 마커를 쓰면 그 요약을 기록 아래로 옮길 수 있습니다. [회상된 요약을 Older Summaries로 옮기기](#move-recalled-summaries-with-older-summaries)를 참고하세요.
- 로어북 항목이나 에이전트 섹션처럼 **이야기 도중 바뀌는 세부 정보**. **Chat History**와 **Recent History** 사이에 두세요. [Recent History로 기록 나누기](#split-the-history-with-recent-history)를 참고하세요.
- **판정 블록과 프리셋 변수.** 판정 분기나 판정이 바꾼 변수 값이 달라지면 그 지점부터 재사용이 중단됩니다. 바뀌지 않은 앞부분은 여전히 재사용할 수 있습니다. [판정 블록과 프롬프트 캐시](#decision-blocks-and-prompt-caching)를 참고하세요.
- **잘라 낸 채팅 기록.** **Limit Context Messages**(메시지 컨텍스트 제한)가 매 턴 가장 오래된 메시지를 제외하면 기록의 시작 부분도 매 턴 바뀝니다. [오래된 메시지를 단계적으로 제외하기](generation-parameters.md#drop-old-messages-in-steps)를 참고하세요.

직접 연결한 Anthropic 계정에서 **Enable prompt caching**(프롬프트 캐싱 활성화)을 켜면, Marinara는 시스템 프롬프트의 끝과 최신 메시지에서 **Cache depth**(캐시 깊이)개만큼 앞선 채팅 메시지(기본값 5)에 표시를 합니다. 기록 앞의 내용이 바뀌면 시스템 경계와 그 뒤 기록의 캐시가 무효화될 수 있습니다. 표시된 기록 경계 뒤의 내용이 바뀌면 캐시된 부분을 유지할 수 있습니다. 제공자의 최신 [Anthropic 프롬프트 캐시 가이드](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) 또는 [OpenAI 프롬프트 캐시 가이드](https://developers.openai.com/api/docs/guides/prompt-caching)를 참고하세요.

<a id="decision-blocks-and-prompt-caching"></a>

### 판정 블록과 프롬프트 캐시

섹션에 `{{#if decision:"..."}}` 판정 블록을 넣으면, 채팅에 관한 문장이 참일 때만 그 부분을 보냅니다. [Decision 모델에 묻기](conditional-prompts.md#asking-the-decision-model)를 참고하세요.

자주 바뀌는 판정 블록은 기록 뒤 지침이나 깊이가 얕은 작가 노트처럼 프롬프트 뒤쪽에 두세요. 답이 거의 바뀌지 않는 판정만 위쪽에 두세요. 프리셋 변수 옵션도 텍스트가 `{{name}}`이 있는 곳에 들어가므로 같은 원리가 적용됩니다. 재생성 시 판정 답변을 재사용하는 Marinara 자체 답변 캐시는 제공자의 프롬프트 캐시와 별개입니다. [답변 재사용](conditional-prompts.md#answer-reuse)을 참고하세요.

비활성화된 섹션과 그룹의 문장은 절대 묻지 않으며, **Decision statements per turn**(턴당 판단문 수)에도 포함되지 않습니다.

## AI가 받은 내용 확인하기

**Peek Prompt**는 메시지에 대해 조립이 끝난 프롬프트 전체를 보여 줍니다. 이상한 답변의 원인을 찾는 가장 빠른 방법입니다. [Peek Prompt: AI가 받은 내용 확인하기](../chats/peek-prompt.md)를 참고하세요.

<a id="split-the-history-with-recent-history"></a>

## Recent History로 기록 나누기

**Recent History**는 목록에서 자신이 놓인 위치에 최신 채팅 메시지를 삽입하고, **Chat History**는 그보다 오래된 메시지를 삽입합니다. 두 마커 사이에 놓은 섹션은 오래된 메시지와 최신 메시지 사이에 들어갑니다. 장면의 장소나 등장인물처럼 이야기 도중 바뀌는 정보에 쓰세요. 바뀌지 않는 정보는 **Chat History** 위에 두세요.

1. **Sections** 탭에서 **Add Section**을 클릭한 다음 **Recent History**를 클릭하세요. **Chat History** 바로 뒤에 배치됩니다.
2. 펼친 다음 **Recent messages**를 설정하세요. 기본값은 4입니다.
3. **Lorebook Marker**나 에이전트 섹션처럼 내용이 바뀌는 섹션을 **Chat History**와 **Recent History** 사이로 끄세요.

이렇게 하면 두 가지 이점이 있습니다. 모델이 최신 메시지 가까이에서 바뀌는 정보를 읽으므로 그 정보를 기억합니다. 오래된 메시지는 다음 메시지를 보낼 때도 그대로이므로, 프롬프트 캐시를 지원하는 서비스가 재사용할 수 있습니다. Claude를 쓰고 캐시를 켜면 기록의 캐시 지점은 오래된 메시지의 끝에 놓입니다.

- **Chat History**의 **Max messages**는 두 부분을 합쳐서 셉니다. 모든 메시지를 보내려면 비워 두세요.
- 메시지 수가 **Recent messages**보다 적으면 모두 **Recent History**로 들어갑니다.
- **Depth (from end of chat)**로 설정한 섹션은 채팅 메시지만 셉니다. 깊이가 **Recent messages**보다 크면 오래된 메시지 사이에 들어가므로 캐시에서 그 메시지를 재사용할 수 없게 됩니다.
- **Chat History**가 없으면 **Recent History**가 기록 전체를 보냅니다. **Recent History**가 **Chat History** 위에 있거나 두 번째로 추가된 것이면 아무것도 보내지 않습니다. 각 경우에 해당 행에 경고가 표시됩니다.
- **XML**에서는 오래된 메시지를 `<chat_history>`, 최신 메시지를 `<recent_history>`, 가장 최신 메시지를 `<last_message>`로 감쌉니다.
- 예전 Marinara 버전은 **Recent History**를 인식하지 못하므로, 이 마커가 들어 있는 프리셋을 가져올 때 거부할 수 있습니다.

<a id="move-recalled-summaries-with-older-summaries"></a>

## 회상된 요약을 Older Summaries로 옮기기

**Semantic retrieval**을 켠 긴 Roleplay 채팅에서는 답변에 최신 요약과, 지금 일어나는 일과 맞는 오래된 요약이 함께 들어갑니다. 이 마커가 없으면 **Chat Summary**가 둘 다 담습니다. 마커가 있으면 **Chat Summary**에는 최근 요약이 남고, **Older Summaries**는 자신이 놓인 위치에 회상된 요약을 삽입합니다. [Semantic retrieval](../agents/memory.md#semantic-retrieval)을 참고하세요.

다음 순서를 권장합니다.

1. **Chat Summary**: 최근 요약. 이어지는 메시지 바로 앞에 옵니다.
2. **Chat History**: 오래된 메시지.
3. **Older Summaries**: 지금 일어나는 일과 맞는 오래된 요약.
4. 로어북 마커와 내용이 바뀌는 다른 섹션.
5. **Recent History**: 최신 메시지.

회상된 요약은 메시지마다 바뀔 수 있습니다. **Chat History** 아래에 두면 더 이상 이 요약 때문에 기록이 프롬프트 캐시에서 제외되지 않습니다.

추가하려면 **Add Section**을 클릭한 다음 **Older Summaries**를 클릭하세요. **Recent History** 바로 앞에 배치됩니다. **Recent History**가 없으면 **Chat Summary** 바로 뒤에 들어가며, 더 아래로 끌 수 있습니다.

- 최근 요약과 회상된 요약의 개수는 채팅의 **Chat Summary** 패널에 있는 **Semantic retrieval** 아래 슬라이더에서 정해집니다.
- **Semantic retrieval**이 꺼져 있거나 임베딩 소스가 없으면 모든 요약이 **Chat Summary**에 남고 마커는 아무것도 보내지 않습니다.
- 마커를 숨기면 회상된 요약이 다시 **Chat Summary**로 들어갑니다.
- Advanced Memory가 켜져 있으면 Advanced Memory가 요약을 직접 배치하므로 마커는 아무것도 보내지 않습니다.
- 프리셋에서는 첫 번째 **Older Summaries**만 쓰입니다.
- **Peek Prompt**(프롬프트 미리보기)의 **Exact Text Model Request** 배지 아래에는 각 요약이 어디에 들어갔는지 표시됩니다. **Live Preview**는 아무것도 회상하지 않으므로, 거기서는 모든 요약이 **Chat Summary**에 들어 있습니다.
- 예전 Marinara 버전은 **Older Summaries**를 인식하지 못하므로, 이 마커가 들어 있는 프리셋을 가져올 때 거부할 수 있습니다.

## 관련 가이드

- [프리셋 변수](preset-variables.md)
- [프롬프트 매크로](macros.md)
- [생성 파라미터](generation-parameters.md)
- [설정 프로필](../chats/settings-profiles.md)
- [채팅 설정 개요](../chats/chat-settings.md)
- [Peek Prompt: AI가 받은 내용 확인하기](../chats/peek-prompt.md)
