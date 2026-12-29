# 캐릭터 카드 가져오기와 내보내기

캐릭터 카드는 캐릭터 한 명의 정보를 담은 파일 하나입니다. 이름, 설명, 성격, 인사말이 들어가고 아바타 이미지가 함께 담기는 경우도 많습니다. 다른 앱이나 사이트의 캐릭터를 추가하려면 카드를 가져오세요. 직접 만든 캐릭터를 백업하거나 공유하려면 내보내세요.

<a id="importing-a-character"></a>

## 캐릭터 가져오기

시작하기 전에: 기기에 캐릭터 카드 파일을 준비하세요. 대신 온라인에서 카드를 찾으려면 [Card Browser](bot-browser.md)를 참고하세요.

1. 상단 바에서 **Characters**(캐릭터)를 클릭하세요. 보이지 않으면 먼저 **More**(더보기)를 여세요.
2. 툴바에서 **Import / Export**(가져오기 / 내보내기)를 클릭한 다음 **Import**(가져오기)를 클릭하세요. **Import character**(캐릭터 가져오기) 창이 열립니다.
3. 아래의 가져오기 옵션을 설정하세요. 이 옵션은 이번에 가져오는 파일 전체에 적용됩니다.
4. 창 위에 파일을 놓거나, 창을 탭하거나 클릭해 기기의 파일 선택 창을 여세요. 파일을 여러 개 고를 수 있고, 형식이 서로 달라도 됩니다.
5. 창이 저절로 닫힐 때까지 기다리세요. `Imported "Name"` 또는 가져온 캐릭터 수가 메시지로 표시됩니다.
6. **Characters**에서 새 캐릭터를 찾으세요.

확인이 필요하면 창이 결과 목록과 함께 계속 열려 있습니다. 파일을 가져오지 못한 경우(빨간색 표시와 오류), 카드를 건너뛴 경우, 내장된 로어북을 만들지 못한 경우, **Split description into fields** 옵션이 텍스트를 옮긴 경우입니다.

Marinara는 다음 파일 형식을 받습니다.

| 파일 형식 | 설명 |
| --- | --- |
| **.json** | 텍스트로 저장된 카드입니다. Marinara 내보내기 파일(`.marinara.json`)도 .json 파일입니다. |
| **.png** | 카드 데이터가 그림 안에 숨겨진 카드 이미지입니다. |
| **.charx** | zip 파일로 저장된 카드 패키지입니다. |
| **.marinara** | Marinara 내보내기 파일입니다. |
| **.zip** | 일괄 내보내기처럼 카드 파일 여러 개를 담은 zip입니다. Marinara가 압축을 풀고 각 카드를 가져옵니다. |

Marinara 내보내기 파일이 정보를 가장 많이 담습니다. 나머지 형식은 SillyTavern, Chub, Risu 같은 도구에서 나온 것입니다.

작동하지 않는 경우: 파일 옆의 빨간색 메시지를 읽으세요. 이번에 함께 고른 다른 파일은 그대로 가져옵니다.

<a id="import-options"></a>
### 가져오기 옵션

| 옵션 | 선택지 |
| --- | --- |
| **Imported card tags**(가져온 카드 태그) | **All tags**: 태그를 전부 유지합니다. 기본값입니다. |
| | **No tags**: 태그를 가져오지 않습니다. |
| | **Existing only**: 라이브러리에 이미 있는 태그만 유지합니다. |
| **Imported regex scripts**(가져온 정규식 스크립트) | **Character only**: 규칙이 이 캐릭터에 대해 작동합니다. 기본값입니다. |
| | **Global**: 규칙이 **Presets → Regexes**(프리셋 → 정규식)에 추가되어 여러 채팅에서 실행될 수 있습니다. |
| **Split description into fields**(설명을 필드별로 분할) | 기본값은 꺼짐입니다. 체크하면 라벨이 붙은 성격, 외모 같은 텍스트를 **Description**(설명)에서 꺼내 각자의 필드로 옮깁니다. |

정규식 스크립트는 텍스트를 찾아 바꾸는 작은 규칙입니다. 규칙을 모든 곳에 적용하려는 것이 아니라면 **Character only**를 그대로 두세요. 분할은 내레이터 카드, 세계관 카드, 캐릭터 여러 명이 담긴 카드를 바꾸지 않고 그대로 둡니다.

<a id="cards-with-a-built-in-lorebook"></a>
### 로어북이 들어 있는 카드

로어북은 AI가 채팅 도중 찾아보는 배경 정보 모음입니다. 카드에 로어북이 내장되어 있으면 가져오기가 잠시 멈추고 **Embedded lorebook found**(내장 로어북을 찾음)가 표시됩니다. 파일 목록과 함께 항목이 몇 개인지 보여 줍니다. 이번에 가져오는 파일 전체에 적용할 선택지 하나를 고르세요.

- **Import lorebook**(로어북 가져오기)은 캐릭터에 연결된 독립 Marinara 로어북도 함께 만듭니다.
- **Skip lorebook**(가져오지 않음)는 로어북을 카드 안에만 둡니다.

### SillyTavern 폴더 통째로 가져오기

SillyTavern 설치본 전체를 옮기려면 **Settings → Data**(설정 → 데이터)의 일괄 가져오기 기능을 쓰세요. 캐릭터, 채팅, 프리셋, 로어북을 한꺼번에 가져옵니다. [SillyTavern에서 가져오기](../data/importing-from-sillytavern.md)를 참고하세요.

<a id="update-a-character-you-already-have"></a>
## 이미 보유한 캐릭터 업데이트하기

카드 제작자가 새 버전을 내놓으면 두 번째 캐릭터를 추가하는 대신 기존 사본을 업데이트할 수 있습니다. 캐릭터의 **Title / comment**(제목 / 설명), 채팅, 기억, 갤러리, 스프라이트, 폴더, 즐겨찾기 별, 색상, 직접 지정한 태그는 유지됩니다. 자동 버전 관리가 꺼져 있어도 현재 카드를 먼저 **Version history**(버전 히스토리)에 저장하므로 되돌릴 수 있습니다.

### Import 창에서 업데이트하기

1. 평소처럼 새 카드 파일을 가져오세요(위 단계 참고).
2. 이미 보유한 캐릭터로 보이면 가져오기가 **Already in your library**(이미 라이브러리에 있음)에서 멈춥니다. Marinara는 같은 Card Browser 페이지에서 다운로드했거나 이름과 제작자가 같은 카드를 찾습니다. 각 선택지 아래에 일치한 이유가 표시됩니다.
3. 카드마다 하나를 고르세요.
   - **Update "Name"**("Name" 업데이트): 해당 캐릭터를 업데이트합니다. 기본값입니다.
   - **Update another character…**(다른 캐릭터 업데이트…): 목록에서 아무 캐릭터나 고릅니다. 웹사이트에서 SillyTavern을 거쳐 Marinara로 가져와 이름이나 제작자가 더 이상 일치하지 않는 카드처럼, 다른 경로로 온 카드에 쓰세요.
   - **Add as a new character**(새 캐릭터로 추가): 둘 다 유지합니다.
   - **Skip this card**(이 카드 건너뛰기): 이 카드는 제외합니다.
4. **Use the new card's picture**(새 카드의 사진 사용) 여부와 **Creator's Notes**(제작자 노트)의 처리 방법을 고르세요(아래 참고).
5. **Continue**(계속)를 클릭하세요. 카드에 로어북이 내장되어 있으면 평소처럼 다음 단계에서 처리 방법을 묻습니다. 업데이트한 캐릭터의 연결된 로어북은 두 번째 사본을 만드는 대신 새 항목으로 갱신됩니다.
6. 창이 닫히고 `Updated "Name". Its old card is in Version history.`라는 메시지가 표시됩니다. 카드를 건너뛰었다면 창이 계속 열려 있고 결과가 표시됩니다.

### 캐릭터 편집기에서 업데이트하기

1. 캐릭터를 열고 변경 사항이 있다면 먼저 저장하세요.
2. **Save**(저장) 옆의 **…**(**More actions**(추가 작업))를 클릭하고 **Update from card file…**(카드 파일로 업데이트…)를 고르세요.
3. 새 카드(.png, .json, .charx)를 고르고 선택 사항을 확인한 뒤 **Update**(업데이트)를 클릭하세요.

[Card Browser](bot-browser.md)에서 다운로드한 캐릭터라면 같은 메뉴에 **Check for update**(업데이트 확인)가 있습니다. Card Browser에서 해당 카드 페이지가 열리므로 새 버전을 비교하고 가져올 수 있습니다.

### 제작자 노트

제작자 노트는 카드에 대한 작성자의 메모이며, 여기에 사용자 지정 CSS를 보관하는 사람도 있습니다. 하나를 고르세요.

| 선택지 | 처리 방식 |
| --- | --- |
| **Merge: keep mine, add the author's changes**(병합: 내 노트를 유지하고 제작자의 변경 사항 추가)(기본값) | 내 텍스트와 CSS는 유지됩니다. 제작자가 추가한 줄은 첫 스타일 블록 앞에 들어가며, 제작자가 삭제한 줄은 내가 수정하지 않았다면 삭제됩니다. 노트를 한 번도 편집하지 않았다면 그대로 새 카드의 노트가 됩니다. |
| **Use the card's notes**(카드의 노트 사용) | 내 노트를 카드의 노트로 대체합니다. |
| **Keep mine**(내 노트 유지) | 내 노트를 그대로 유지합니다. |

Marinara에 카드의 원래 노트 사본이 없으면 첫 병합에서는 아직 없는 줄만 추가합니다.

### 업데이트 되돌리기

캐릭터를 열고 **Card details**(카드 세부 정보) 섹션에서 **Version history**를 찾아 업데이트 전 버전을 복원하세요. [버전 히스토리](creating-and-editing-characters.md#version-history)을 참고하세요.

## 캐릭터 내보내기

1. 편집기에서 캐릭터를 여세요.
2. 헤더에서 **…**를 클릭한 다음 **Export character**(캐릭터 내보내기)를 클릭하세요. **Export Character** 창이 열립니다.
3. 형식을 고르세요. Marinara가 파일을 다운로드합니다.

| 형식 | 저장되는 내용 | 적합한 상황 |
| --- | --- | --- |
| **Marinara Native** | Marinara 메타데이터, 스프라이트, 갤러리 이미지, 연결된 로어북이 담긴 `.marinara.json` 파일입니다. | Marinara 설치 환경 사이에서 캐릭터를 정보 손실 없이 옮길 때 |
| **Compatible JSON** | 다른 앱에서 읽을 수 있는 일반 카드 파일입니다. 스프라이트나 갤러리 이미지처럼 Marinara에만 있는 부가 정보는 빠집니다. | JSON 카드를 읽는 다른 앱 |
| **Compatible PNG Card** | 데이터를 그림 안에 담은 카드 이미지입니다. 스프라이트는 담기지만 갤러리 이미지는 담기지 않습니다. | SillyTavern, Chub, Risu처럼 PNG 카드를 쓰는 앱과 사이트 |

두 **Compatible** 형식은 비어 있지 않은 **Backstory**(배경 이야기)와 **Appearance**(외모) 필드를 표준 **Description** 뒤에 덧붙이므로, 다른 앱에서도 그 정보가 유지됩니다. 저장된 카드는 바뀌지 않습니다.

세 형식 모두 캐릭터 이름 아래에 표시되는 짧은 메모인 **Title / comment**를 유지합니다. 직접 또는 카드를 공유받은 사람이 파일을 Marinara에 새 캐릭터로 가져오면 새 캐릭터에도 같은 메모가 들어갑니다. 다른 앱은 이 메모를 무시합니다.

**Marinara Native**와 **Compatible PNG Card**는 카드의 [Player Setup](interactive-onboarding.md)을 유지하므로, 누군가 그 카드를 Marinara로 가져와도 카드가 여전히 질문을 합니다. **Compatible JSON**은 Player Setup을 빼고 내보냅니다.

<a id="export-many-characters-at-once"></a>
## 캐릭터 여러 개 한꺼번에 내보내기

1. 상단 바에서 **Characters**를 클릭하세요(보이지 않으면 먼저 **More**를 여세요).
2. 툴바에서 **Import / Export**를 클릭한 다음 **Export**(내보내기)를 클릭하고, 내보낼 캐릭터에 체크하세요.
3. **Export (N)**을 클릭하세요. **Export Character** 창이 열립니다.
4. 형식을 고르세요. Marinara가 선택한 형식의 파일을 캐릭터마다 하나씩 담은 zip 하나를 다운로드합니다. 파일 이름은 `marinara-characters.zip`, `compatible-characters.zip`, `compatible-png-characters.zip` 중 하나입니다.

캐릭터를 하나만 선택하면 zip 없이 해당 캐릭터의 파일을 받습니다. 캐릭터를 선택하는 다른 방법은 [캐릭터 라이브러리 정리하기](library-organization.md#export-or-delete-many-characters)를 참고하세요.

<a id="import-and-export-personas"></a>
## 페르소나 가져오기와 내보내기

페르소나는 캐릭터와 같은 가져오기 도구와 내보내기 형식을 사용합니다.

- **가져오기**: **Personas**(페르소나) 패널에서 **Import / Export**를 클릭한 다음 **Import**를 클릭하세요. **Import Persona**(페르소나 가져오기) 창은 **Import character**와 같은 파일 형식과 옵션을 지원하며, 각 카드를 페르소나에 추가합니다.
- **페르소나 하나 내보내기**: 페르소나를 열고 **…**(**More actions**)를 클릭한 다음 **Export persona**(페르소나 내보내기)를 클릭하세요. **Export Persona**(페르소나 내보내기) 창에는 **Marinara Native**, **Compatible JSON**, **Compatible PNG Card**가 있습니다. **Marinara Native**는 Marinara의 모든 페르소나 세부 정보, 스프라이트, 갤러리 이미지, 첨부된 로어북을 유지합니다.
- **여러 개 내보내기**: **Personas** 패널에서 **Import / Export**를 클릭한 다음 **Export**를 클릭하세요. 페르소나에 체크하고 **Export (N)**을 클릭하세요. 선택한 형식의 파일을 페르소나마다 하나씩 담은 zip 하나를 받습니다.

캐릭터 카드를 페르소나로 쓰거나 그 반대로 쓰려면 [Characters와 Personas 사이에서 카드 옮기기](personas.md#move-a-card-between-characters-and-personas)를 참고하세요.

## 관련 가이드

- [캐릭터 만들기와 편집](creating-and-editing-characters.md)
- [Card Browser: 캐릭터 찾아서 가져오기](bot-browser.md)
- [페르소나](personas.md)
- [SillyTavern에서 가져오기](../data/importing-from-sillytavern.md)
