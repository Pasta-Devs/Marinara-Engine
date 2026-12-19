# 사용자 지정 CSS 테마(Theme Library)

사용자 지정 CSS 테마는 Marinara 전체를 다시 칠합니다. **Theme Library**(테마 라이브러리)에서 테마를 만들고, 가져오고, 내보내고, 바꿀 수 있습니다. 이 가이드에서는 테마에서 쓸 수 있는 CSS 변수와 클래스, 테마가 Card CSS와 함께 동작하는 방식도 설명합니다. CSS 없이 빠르게 바꾸려면 [바로 쓸 수 있는 채팅 창 스타일](#ready-made-chat-window-styles)을 참고하세요.

시작하기 전에: 휴대폰 같은 다른 기기에서 Marinara를 연다면, 테마를 만들고, 편집하고, 가져오고, 활성화하고, 제거하기 전에 서버에 관리자 시크릿이 있어야 합니다. 서버를 실행하는 컴퓨터에서는 시크릿이 필요 없습니다.

1. 서버의 `.env` 파일에 `ADMIN_SECRET`을 설정하세요.
2. 앱에서 **Settings → Advanced → Admin Access**(설정 → 고급 → 관리자 접근)를 열고 같은 값을 입력하세요.

[서버 설정 참고 문서](../CONFIGURATION.md)와 [원격 접근](../REMOTE_ACCESS.md) 가이드를 참고하세요. 다른 사람에게 받은 테마로 바꾸려면 [테마 활성화하기](#activating-a-theme)로 이동하세요.

## 사용자 지정 테마란

CSS는 Cascading Style Sheets의 줄임말로, 색, 테두리, 여백을 정하는 코드입니다. 테마는 페이지 배경, 강조색, 카드, 테두리, 글자 등을 바꿀 수 있는 CSS 덩어리입니다.

테마는 Marinara 서버의 **Theme Library**에 저장되므로 같은 서버에 접속하는 모든 기기와 동기화됩니다. 다른 모양 설정은 대부분 한 기기에만 남습니다. 한 번에 활성화할 수 있는 테마는 하나뿐이며, 테마는 원하는 만큼 보관할 수 있습니다.

## Theme Library 위치

1. **Settings**(설정)를 여세요.
2. **Addons**(애드온) 탭을 여세요.
3. **Theme Library** 섹션을 찾으세요.

## 테마 만들기

1. **Theme Library** 섹션에서 **Create Theme**(테마 만들기)를 클릭하세요.
2. 이름 입력란(플레이스홀더에 "Theme name..."이 표시됩니다)에 이름을 적으세요.
3. 큰 텍스트 상자에 CSS를 쓰거나 붙여넣으세요.
4. 입력하는 동안 변경 사항을 바로 보려면 **Preview**(미리보기)를 켠 채로 두세요. 실시간 미리보기를 멈추려면 끄세요.
5. **Save**(저장)를 클릭하세요.

새 테마는 자주 쓰는 변수가 주석 처리된 예시로 들어 있는 템플릿에서 시작합니다. 주석 기호를 지우고 원하는 값을 넣으세요. 완전히 새로운 테마는 저장하면 바로 활성화되며, 다음 메시지가 표시됩니다: Theme "My Theme" saved and activated.

나중에 테마를 고치려면 **Installed Themes**(등록된 테마)에서 테마를 찾아 코드 아이콘(툴팁 **Edit theme CSS**(테마 CSS 편집))을 클릭하고, 내용을 고친 뒤 **Save**를 클릭하세요. 편집해도 활성화된 테마는 바뀌지 않습니다.

## 테마 가져오기와 내보내기

테마를 가져오는 방법은 다음과 같습니다.

1. **Theme Library** 섹션에서 **Import File**(테마 가져오기)을 클릭하세요.
2. `.css` 또는 `.json` 파일을 고르세요.
3. 메시지를 확인하세요. 가져온 테마, 건너뛴 테마, 실패한 테마의 개수를 알려 줍니다.

`.css` 파일 하나는 테마 하나가 되며, 이름은 파일 이름을 따릅니다. `.json` 파일에는 테마를 하나 이상 담을 수 있습니다. Marinara에서 내보낸 파일은 그대로 가져오거나, 다음과 같은 간단한 파일을 직접 작성하세요.

```json
{ "name": "My Theme", "css": "..." }
```

가져온 테마는 저절로 활성화되지 않습니다. 서버에 이미 있는 테마와 이름과 CSS가 모두 같은 테마는 건너뜁니다.

테마를 내보내려면 **Installed Themes**에서 그 테마 줄의 업로드 아이콘(툴팁 **Export theme**(테마 내보내기))을 클릭하세요. Marinara가 다른 곳에서 가져올 수 있는 `.json` 파일을 다운로드합니다.

<a id="activating-a-theme"></a>

## 테마 활성화하기

**Installed Themes**에는 모든 테마가 표시되고, 맨 위에 **Default Theme**(기본 테마) 항목이 있습니다.

1. 테마 이름을 클릭하면 그 테마가 활성화됩니다. 활성화된 테마에는 체크 표시가 붙습니다.
2. **Default Theme**를 클릭하면 사용자 지정 테마가 꺼지고 기본 제공 모양으로 돌아갑니다.

**Settings → Appearance**(설정 → 모양)의 **App Style**(앱 스타일) 맨 위에 있는 **Reset Appearance**(외형 초기화)도 활성화된 테마를 끕니다.

테마를 삭제하려면 휴지통 아이콘(툴팁 **Remove theme**(테마 제거))을 클릭하고 **Delete Theme**(테마 삭제) 창에서 확인하세요. 테마의 CSS가 서버에서 영구적으로 삭제됩니다.

작동하지 않는 경우: 앱 모양이 이상하면 활성화된 테마와 채팅의 Card CSS를 모두 확인하세요. [테마와 Card CSS](#themes-and-card-css)를 참고하세요.

<a id="ready-made-chat-window-styles"></a>

## 바로 쓸 수 있는 채팅 창 스타일

시작하기 전에: 이 방법에는 CSS가 필요 없습니다.

1. **Settings → Appearance → App**(설정 → 모양 → 앱)을 여세요.
2. **App Style** 아래쪽에서 **Chat widget style**(채팅 위젯 스타일)을 찾으세요.
3. 스타일을 고르세요.

| 스타일 | 모습 |
| --- | --- |
| **Default**(기본값) | 원래 모습입니다. |
| **Dottore** | 얼음빛 파란색 계기판 프레임, 옅은 금속색 테두리, 잘린 모서리. |
| **Prof. Mari** | 금색 테두리의 이야기책 프레임, 보석 같은 파란색, 창 제목의 Primogem. 버튼 배경은 창 배경과 같습니다. |

각 스타일에는 고유한 글꼴이 있고, 라이트 모드와 다크 모드에서 모두 동작하며, 버튼, 창, 펼치는 섹션을 함께 꾸밉니다. 스타일을 고르면 **Font**(폰트), **Shape**(모양), 세 가지 색상이 모두 초기화됩니다. 창 위치는 그대로 유지됩니다.

다음 항목은 따로 바꿀 수 있습니다.

- **Font**와 **Shape**는 다른 값을 고르기 전까지 스타일을 따릅니다(**Preset font**(프리셋 폰트), **Preset shape**(프리셋 모양)).
- **Border & Buttons Color**(테두리 및 버튼 색상)는 윤곽선과 버튼 아이콘의 색을 바꿉니다. 아이콘은 그라데이션의 첫 색을 사용합니다.
- **Background Color**(배경 색상)는 버튼, 창, 펼치는 섹션, 편집 가능한 필드를 채웁니다.
- **Text Color**(텍스트 색상)는 위젯 글자의 색을 바꿉니다. 그라데이션은 제목과 라벨에 나타나고, 편집 가능한 필드는 첫 색을 사용합니다.

각 색상에는 단색을 고르는 색상 선택기와 그라데이션 옵션이 있습니다. 컨트롤 옆의 **Reset color**(색상 초기화)를 누르면 다시 스타일의 라이트 모드나 다크 모드 색상을 따릅니다. 장식 문양은 원래 색을 유지합니다.

### 채팅에 스타일 적용하기

색상 선택기 아래의 스위치 세 개로 스타일을 채팅까지 넓힐 수 있습니다. 각 스위치는 꺼진 상태로 시작하며 독립적으로 동작합니다. 스위치를 끄면 해당 부분이 원래 채팅 스타일로 돌아가고, 다른 스타일을 골라도 스위치 선택은 유지됩니다.

| 스위치 | 적용하는 내용 |
| --- | --- |
| **Use widget font in chat**(채팅에서 위젯 폰트 사용) | 위젯 글꼴. 메시지, 입력란, 채팅 컨트롤에 적용됩니다. |
| **Use widget shape in chat**(채팅에서 위젯 모양 사용) | 프레임 모양. Roleplay 메시지(클래식 및 비주얼 노벨), Game 대화 상자, 입력란, 컨트롤에 적용됩니다. Conversation 메시지는 원래 모양을 유지합니다. |
| **Use widget colors in chat**(채팅에서 위젯 색상 사용) | 해당 영역의 테두리, 배경, 글자 색상. Conversation 메시지도 포함합니다. 사용자 지정 색상과 그라데이션도 적용됩니다. 따옴표 안의 대사는 각 캐릭터나 페르소나에 지정된 Dialogue Highlight Color를 그대로 유지합니다. 에이전트의 스타일 카드처럼 HTML로 된 메시지는 자체적으로 지정한 글자 색상을 유지합니다. |

기록 버튼인 **Load More**(더 불러오기)와 **Show older**(이전 보기)도 다른 채팅 컨트롤처럼 이 스위치를 따릅니다. Game Mode에서는 스위치가 부가 발언, HUD 위젯, 지도 패널, 캐릭터 시트, 로그, 인벤토리, 전투 패널과 팝업 창에도 적용됩니다. Professor Mari가 이 영역의 사용자 지정 테마를 만들어 줄 수도 있습니다.

사용자 지정 테마로 스타일을 덮어쓸 수도 있습니다. 아래의 창 및 드로어 변수는 스타일의 색상보다 우선합니다. 창 글꼴에는 `--mari-window-font-family`, 섹션 모서리에는 `--mari-drawer-radius`를 사용하고, 제목 장식을 숨기려면 `--mari-window-ornament: none`을 사용하세요. 스타일 장식을 모두 없애려면 먼저 **Default**를 고르세요.

<a id="themes-and-card-css"></a>

## 테마와 Card CSS

Marinara에는 사용자 지정 CSS를 넣는 방법이 두 가지 있으며, 둘 다 동시에 켜 둘 수 있습니다.

- 사용자 지정 테마는 앱 전체를 다시 칠합니다. Marinara의 핵심 변수를 덮어쓸 수 있고, `!important`와 `position: fixed`도 쓸 수 있습니다.
- Card CSS는 캐릭터나 페르소나 카드에 들어 있으며 채팅별로 켭니다. 더 엄격하게 걸러지므로 핵심 변수를 덮어쓸 수 없고, `!important`는 제거되며, `position: fixed`는 `position: absolute`로 바뀝니다. 앱 전체가 아니라 채팅 메시지의 모양을 바꿉니다. [카드 CSS 테마 가이드](card-css-theming.md)를 참고하세요.

## 크기와 이름 제한

테마 이름은 200자까지 쓸 수 있습니다. CSS는 UTF-8 바이트 기준으로 최대 256 KiB입니다. 이보다 큰 테마는 저장하거나 가져올 때 거부됩니다. 사용자 지정 테마의 CSS는 실행 전에 걸러지기도 하므로, 다른 웹사이트에서 파일을 불러오는 스타일은 동작하지 않습니다. 대신 이미지나 글꼴을 `data:` URI로 심으세요.

## CSS 변수 참조

테마 편집기에는 펼칠 수 있는 **CSS Variable Reference**(CSS 변수 참조) 항목이 있습니다. 이 항목을 클릭하면 덮어쓸 수 있는 가장 쓸모 있는 변수를 볼 수 있습니다. 테마는 `:root` 블록에서 이 변수들의 값을 정하는 방식으로 앱의 모양을 바꿉니다. 참조 목록에 나오는 변수는 다음과 같습니다.

| 변수 | 적용 대상 |
| --- | --- |
| `--background` | 페이지 배경 |
| `--foreground` | 본문 글자 |
| `--primary` | 강조색과 버튼 |
| `--primary-foreground` | primary 위에 올라가는 글자 |
| `--secondary` | 카드와 입력란 |
| `--card` | 카드 배경 |
| `--border` | 테두리 |
| `--muted-foreground` | 흐린 글자 |
| `--sidebar` | 사이드바 배경 |
| `--sidebar-border` | 사이드바 테두리 |
| `--marinara-shell-edge-border` | 화면 좌우 가장자리 |
| `--destructive` | 오류와 삭제 |
| `--popover` | 일부 작은 버튼 |
| `--accent` | 마우스를 올렸을 때의 강조 |

테마는 이 목록뿐 아니라 Marinara가 쓰는 CSS 변수라면 무엇이든 정할 수 있습니다. 일부 효과에는 전용 변수가 있습니다. 예를 들어 `--marinara-theme-accent-pulse: enabled`는 강조색이 맥동하는 애니메이션을 요청합니다.

## 어떤 변수가 어떤 면을 칠하는가

일부 변수는 표에 적힌 이름보다 넓은 범위를 칠하며, Settings에서는 그중 두 개를 다른 변수로 바꿔 씁니다. 바꿨는데 아무 변화가 없다면 여기서 해당 면을 찾아보세요.

| 면 | 칠하는 변수 |
| --- | --- |
| 사이드바, 그리고 그 옆에 열렸거나 별도 창으로 띄운 패널(Settings, Chats, Characters, Personas, Lorebooks, Presets, Connections, Agents) | `--sidebar` |
| 편집기 페이지(캐릭터, 페르소나, 프리셋, 로어북, 연결, 에이전트 편집기) | Default 비주얼 스타일의 다크 모드에서는 `--sidebar`, 그 외에는 `--background` |
| 카드, 편집기 안의 상자, 채팅 컨트롤의 패널과 버튼 | `--card` |
| 메뉴: 오른쪽 클릭 메뉴, 목록과 선택기, 채팅 입력란과 Professor Mari의 메뉴, 팝업, 힌트와 도움말 풍선 | `--mari-menu-bg`. 지정하지 않으면 `--mari-window-bg`, 그다음 `--card` 순으로 적용됩니다([메뉴 꾸미기](#styling-menus) 참고) |
| 수신 전화의 받기 버튼과 거절 버튼, 그리고 다른 요소 위에 놓이는 일부 작은 버튼 | `--popover` |
| Chat Settings와 그 밖의 채팅 창 | `--mari-window-bg`. 지정하지 않으면 채팅 위젯 스타일 자체의 색(Mari 스타일과 Dottore 스타일은 색이 있습니다), 그다음 `--card` 순으로 적용됩니다. 이 스타일에서는 `--card`만으로는 창 색이 바뀌지 않으므로 `--mari-window-bg`를 지정하세요([채팅 창과 드로어 꾸미기](#styling-chat-windows-and-drawers) 참고) |
| 모든 것의 뒤에 있는 페이지 | `--background` |

**Settings 안에서는** `--background`와 `--secondary`가 모두 `--sidebar`로 설정되므로 `--background`를 바꿔도 아무 변화가 없습니다. Settings의 섹션 카드는 그 색의 55%로 그려지기 때문에 투명한 `--sidebar`는 두 번 비쳐 보입니다. 불투명도가 0.65이면 카드는 약 0.36이 됩니다.

**투명한("글래스") 테마에서는** `--background`를 불투명하게 두고 그 위의 면들을 반투명하게 만드세요. 다른 내용 위에 떠 있는 패널은 옆에 놓인 패널보다 불투명도가 높아야 읽기 쉽습니다. 패널이 읽기 어렵다면 먼저 `--sidebar`의 불투명도를 높이고, 그다음 `--card`, 마지막으로 `--mari-window-*` 색을 높이세요.

```css
:root {
  --background: #0b1220;
  --sidebar: rgb(16 28 46 / 0.88);
  --card: rgb(24 40 64 / 0.8);
}
```

<a id="styling-chat-windows-and-drawers"></a>

## 채팅 창과 드로어 꾸미기

컴퓨터에서 **Chat Settings**(채팅 설정)는 이동 가능한 창으로 열립니다. 펼치고 접는 섹션을 **드로어**라고 합니다. 드로어를 별도 창으로 꺼낸 뒤 작은 이동 버튼으로 최소화할 수 있습니다. 이 버튼을 **버블**이라고 합니다.

Game controls, Session, Volume, Game Assets, 연결된 채팅과 패키지 컨트롤 등 다른 채팅 도구도 이 창과 버튼을 사용합니다. 휴대폰에서는 대부분의 창이 화면 너비의 패널로 열립니다. Echo Chamber는 이동과 크기 조절이 가능한 작은 창으로 유지됩니다. Chat Settings에서 꺼낸 도구는 이동 가능한 점 세 개짜리 **Chat tools**(채팅 도구) 메뉴에 모이며, 트래커 버튼은 별도로 유지됩니다.

아래의 클래스, 데이터 속성, 변수로 이 요소를 함께 꾸밀 수 있습니다. 테마의 규칙은 `!important` 없이 기본값을 덮어씁니다.

### 클래스

| 요소 | 클래스 |
| --- | --- |
| 창 | `.mari-window` |
| 제목 표시줄 | `.mari-window__header` |
| 제목과 아이콘 | `.mari-window__title-row` |
| 제목 | `.mari-window__title` |
| 제목 표시줄 버튼(Reset View, 즐겨찾는 배치의 별, Tracker Panel, 고정, 잠금, 닫기, 되돌려 놓기) | `.mari-window__controls`(각 버튼은 `.mari-window__control`) |
| 창 내용 | `.mari-window__body` |
| 크기 조절 가장자리와 모서리 | `.mari-window__resize-handle` |
| 포인터나 포커스가 창 안에 있을 때 보이는 모서리 표시 | `.mari-window__resize-grip` |
| 드로어 | `.mari-drawer` |
| 드로어 헤더와 제목 | `.mari-drawer__header`, `.mari-drawer__title` |
| 드로어 아이콘, 개수 배지, **?** | `.mari-drawer__icon`, `.mari-drawer__count`, `.mari-drawer__help` |
| 접힌 드로어의 미리보기(작은 트래커 위젯) | `.mari-drawer__summary` |
| 화살표 옆의 드로어 버튼과 별도 창 버튼 | `.mari-drawer__actions`, `.mari-drawer__popout` |
| 드로어 화살표와 내용 | `.mari-drawer__arrow`, `.mari-drawer__body` |
| 드로어를 밖으로 끌 때 포인터를 따라가는 미리보기 | `.mari-drawer-ghost` |
| 최소화한 창의 버튼(버블) | `.mari-window-bubble` |
| 아이콘 대신 버블에 표시되는 실시간 요약(World State의 배너) | `.mari-window-bubble__banner` |
| 끌고 있는 버블이 다른 버블과 나란히 맞춰질 때 보이는 선 | `.mari-window-snap-guide` |
| 에이전트 실행 중에 보이는 점(Chat Settings 버튼, Trackers 창) | `.mari-agents-running-dot` |

### 데이터 속성

- `data-window`는 창과 버블의 이름입니다. `chat-settings`, `trackers`, 컨트롤 창의 `control:game`, `control:session`, `control:volume`, `control:assets`, `control:connected-chat`, `control:package:<package>`, `control:beholder:<package>`와, 밖으로 꺼낸 드로어의 `drawer:<window>:<drawer>`를 사용합니다. 예를 들어 `drawer:chat-settings:chat-name`입니다.
- `data-drawer`는 드로어의 이름이며 예를 들면 `chat-name`입니다. `roleplay-agents`나 `conversation-agents`처럼 채팅 모드로 시작하는 이름도 있습니다. 트래커는 `tracker-world`, `tracker-persona`, `tracker-characters`, `tracker-quests`, `tracker-inventory`, `tracker-custom`, `agent-activity`를 사용합니다.
- `data-presentation`은 컴퓨터 창에서 `"window"`, 휴대폰 패널에서 `"sheet"`입니다.
- 창이 고정되거나 잠겨 있으면 `data-pinned`와 `data-locked`는 `"true"`입니다.
- `data-window-control`은 제목 표시줄 버튼의 이름으로 `"pin"`, `"lock"`, `"close"`, `"put-back"`을 사용합니다. 눌린 고정이나 잠금 버튼에는 `aria-pressed="true"`도 있습니다.
- `data-chat-settings-control`은 Chat Settings의 추가 제목 표시줄 버튼을 구분합니다. `"reset-view"`, `"favorite-layout"`, `"tracker-panel"`입니다. 현재 배치가 저장한 즐겨찾기와 같으면 별 아이콘이 채워지고 `aria-pressed="true"`가 됩니다.
- 각 크기 조절 손잡이의 `data-edge`는 `"n"`, `"s"`, `"e"`, `"w"`, `"ne"`, `"nw"`, `"se"`, `"sw"`입니다.
- 열린 드로어의 `.mari-drawer__header` 안에 있는 토글 버튼에는 `aria-expanded="true"`가 있습니다.
- `data-drawer-control="pop-out"`은 드로어의 별도 창 버튼을 표시합니다.
- `data-outside="true"`는 놓았을 때 별도 창이 될 만큼 원래 창 밖으로 나온 드래그 미리보기를 표시합니다.
- `data-axis`는 세로로 뻗은 정렬 안내선에서 `"x"`, 가로로 뻗은 안내선에서 `"y"`입니다.
- 드로어가 별도 창에 표시되면 창과 그 안의 드로어에 모두 `data-detached`가 `"true"`로 설정됩니다. 꺼낸 드로어의 창 이름은 `data-window="drawer:<window>:<drawer>"`이며, 예를 들면 `data-window="drawer:chat-settings:chat-name"`입니다. `data-drawer-host`는 원래 들어 있던 창의 이름입니다.
- 드로어 제목을 끌고 있는 동안 드로어의 `data-dragging`은 `"true"`입니다. 꺼낸 드로어를 되돌릴 창 위에 올려 두면 그 창의 `data-drop-target`이 `"true"`가 됩니다.
- 버블에는 해당 창의 `data-window`와 `data-minimized="true"`가 있습니다. 예를 들면 `.mari-window-bubble[data-window="control:volume"]`입니다. 컨트롤 창의 이름은 `control:game`, `control:session`, `control:volume`, `control:assets`, `control:connected-chat`, `control:package:<package>`, `control:beholder:<package>`입니다. 버블을 끌고 있는 동안 `data-dragging`은 `"true"`입니다. 최소화한 World State 트래커처럼 아이콘 대신 실시간 요약을 보여 주는 버블에는 `data-banner="true"`가 있으며, 요약 너비만큼 넓어집니다.
- 잠긴 버블에는 `data-locked="true"`가 있으며 Chat Settings 버튼도 마찬가지입니다. 창을 열 수는 있지만, 창의 잠금을 풀기 전까지 옮길 수 없습니다. `.mari-window-bubble[data-locked="true"]`로 이 버튼의 모양을 구분할 수 있습니다.
- 휴대폰에서는 창과 조금 더 큰 버블에 모두 `data-presentation="sheet"`가 있습니다. Tracker Panel의 버블은 `.mari-window-bubble[data-tracker-panel-toggle="bubble"]`입니다.
- Chat Settings 버튼도 버블입니다. `.mari-window-bubble[data-chat-settings-button]`이며 Chat Settings가 열려 있으면 `data-open="true"`가 있습니다.
- 밖으로 꺼낸 섹션은 원래 창을 가리키는 `data-drawer-host`가 있는 버블로 최소화됩니다. 그 창의 **Put back**(되돌려 놓기) 버튼은 `[data-window-control="put-back"]`입니다.

### 변수

각 변수는 값을 지정하지 않으면 공통 채팅 UI 색상을 사용합니다. 바꾸고 싶은 변수만 테마에 넣으면 됩니다.

| 변수 | 바뀌는 요소 |
| --- | --- |
| `--mari-window-bg` | 창 배경 |
| `--mari-window-text` | 창 글자 |
| `--mari-window-border`, `--mari-window-border-width` | 창 테두리 |
| `--mari-window-radius` | 창 모서리의 둥글기 |
| `--mari-window-shadow` | 창 그림자 |
| `--mari-window-backdrop-filter` | 창 뒤의 흐림 효과 |
| `--mari-window-header-bg`, `--mari-window-header-text`, `--mari-window-header-border` | 제목 표시줄 색상 |
| `--mari-window-header-padding` | 제목 표시줄 여백 |
| `--mari-window-control-color`, `--mari-window-control-color-hover`, `--mari-window-control-bg-hover` | 즐겨찾는 배치의 별을 포함한 제목 표시줄 버튼 |
| `--mari-window-control-color-active`, `--mari-window-control-bg-active` | 고정, 잠금, 채워진 별 등 눌린 제목 표시줄 버튼 |
| `--mari-window-control-radius`, `--mari-window-control-gap` | 버튼 둥글기와 간격 |
| `--mari-window-focus-ring` | 키보드 포커스 윤곽선과 드로어를 되돌릴 창의 윤곽선 |
| `--mari-window-resize-handle-size` | 크기 조절 가장자리의 너비 |
| `--mari-window-bubble-size`, `--mari-window-bubble-radius`, `--mari-window-bubble-shadow` | 버블 크기, 둥글기, 그림자 |
| `--mari-window-bubble-bg`, `--mari-window-bubble-bg-hover`, `--mari-window-bubble-border` | 버블 배경과 테두리 |
| `--mari-window-bubble-text`, `--mari-window-bubble-text-hover` | 버블 아이콘 색상 |
| `--mari-window-snap-guide` | 정렬 안내선 색상 |
| `--mari-drawer-bg`, `--mari-drawer-border` | 드로어 배경과 구분선 |
| `--mari-drawer-header-bg`, `--mari-drawer-header-bg-hover` | 드로어 헤더 색상 |
| `--mari-drawer-header-padding`, `--mari-drawer-body-padding-inline`, `--mari-drawer-body-padding-bottom` | 드로어 여백 |
| `--mari-drawer-title-color`, `--mari-drawer-icon-color`, `--mari-drawer-arrow-color` | 드로어 헤더의 글자와 아이콘 |
| `--mari-drawer-count-bg`, `--mari-drawer-count-text` | 드로어의 개수 배지 |

모든 창을 바꾸려면 `:root`에 변수를 지정하세요. 특정 창만 바꾸려면 해당 선택자에 지정하세요.

```css
:root {
  --mari-window-radius: 0.5rem;
  --mari-window-bubble-bg: #3b0764;
}

[data-window="chat-settings"] .mari-drawer[data-drawer="chat-name"] {
  --mari-drawer-border: transparent;
}
```

<a id="styling-menus"></a>

## 메뉴 꾸미기

오른쪽 클릭 메뉴, 필드에서 열리는 목록과 선택기, 채팅 입력란과 Professor Mari의 메뉴, 이모지 등의 팝업, 도움말 풍선에는 모두 `.mari-menu` 클래스가 붙습니다. 모양이 채팅 창과 같으므로 `--mari-window-*` 변수를 정한 테마는 메뉴도 자동으로 거기에 맞춰집니다. 메뉴만 따로 꾸미려면 다음 변수를 정하세요.

| 변수 | 바뀌는 요소 | 지정하지 않으면 쓰는 값 |
| --- | --- | --- |
| `--mari-menu-bg` | 메뉴 배경 | `--mari-window-bg`, 그다음 `--card` |
| `--mari-menu-text` | 메뉴 글자 색상. 회색 글자는 이 색을 섞어 만듭니다 | `--mari-window-text`, 그다음 `--foreground` |
| `--mari-menu-border` | 메뉴 테두리 색상 | `--mari-window-border` |
| `--mari-menu-radius` | 메뉴 모서리 둥글기 | `--mari-window-radius` |
| `--mari-menu-shadow` | 메뉴 그림자 | `--mari-window-shadow` |
| `--mari-menu-backdrop-filter` | 메뉴 뒤의 흐림 효과 | `--mari-window-backdrop-filter`, 그다음 12px 흐림 효과 |

예를 들어 다음과 같이 하면 모든 메뉴가 창보다 더 투명해지고 흐림 효과도 강해집니다.

```css
:root {
  --mari-menu-bg: rgb(24 40 64 / 0.55);
  --mari-menu-backdrop-filter: blur(20px);
}
```

**Settings → Appearance**의 **Tint menus with the accent color**(강조 색상으로 메뉴 색 입히기)를 켜면 메뉴 배경 위에 강조 색상의 얇고 반투명한 막이 깔립니다. 다른 색을 쓰려면 `:root`에 `--mari-menu-tint`를 정하세요. 예: `--mari-menu-tint: #7cc8ff;`. 그라데이션이 아닌 색 하나만 받으며, 스위치가 꺼져 있으면 아무 효과가 없습니다. 지정한 색이 그대로 쓰이므로 그 위의 회색 글자가 여전히 읽히는지 확인하세요.

- **Model for this chat**(이 채팅의 모델)은 불투명하게 유지되어, 복잡한 채팅 배경이 모델 이름 뒤로 비치지 않습니다. **Use widget colors in chat**이 켜져 있으면 다른 메뉴처럼 `--mari-menu-bg`와 `--mari-window-bg`를 따릅니다.
- **Use widget colors in chat**이 켜져 있고 테마가 두 변수 중 어느 것도 정하지 않으면, 채팅의 메뉴는 채팅 위젯 스타일의 색상을 씁니다. `--mari-chat-*` 변수는 메시지와 입력란을 칠하며 메뉴는 칠하지 않습니다.
- 효과를 줄인 환경에서는 흐림 효과가 없으므로, 투명한 메뉴 배경이 불투명한 페이지 색상 위에 놓입니다.
- 포인터 아래의 행에는 메뉴 글자 색상의 옅은 색조가 입혀지므로 어떤 메뉴 배경에도 어울립니다. `--accent`는 이 색을 바꾸지 않습니다.
- **UI Editor**(UI 편집기)에서 **Menus and pop-ups**(메뉴와 팝업)에 정한 배경은 메뉴 배경 전체를 대체합니다. 앞서 말한 불투명한 메뉴의 배경과 강조 색상 막도 포함됩니다. 여기에 투명한 색을 쓰면 **Model for this chat**도 투명해집니다.
- 휴대폰에서는 많은 메뉴가 화면 아래에서 올라오는 시트로 열립니다. 같은 변수를 쓰지만 시트는 위쪽 모서리의 둥글기가 따로 있습니다. iPhone과 iPad에서는 대부분의 시트에 흐림 효과가 없으므로, 거기서도 투명한 메뉴 배경이 불투명한 페이지 색상 위에 놓입니다.

## 플로팅 패널 꾸미기

컴퓨터에서는 Settings, Chats, Characters, Personas, Lorebooks, Presets, Connections, Agents를 별도 창으로 띄울 수 있습니다([작업 옆에 패널 띄워 두기](../settings/settings-overview.md#float-a-panel-beside-your-work-computer) 참고). 이 창들은 채팅 창이 아니므로 위의 클래스가 적용되지 않습니다. 테마에서는 다음을 사용할 수 있습니다.

| 부분 | 클래스 또는 속성 |
| --- | --- |
| 플로팅 패널을 담는 레이어 | `.mari-snap-float` |
| 패널의 창 | `.mari-snap-float__panel` |
| 제목 표시줄 | `.mari-snap-float__header` |
| 창이 놓인 위치 | `.mari-snap-float`의 `data-snap-float`: 아무 곳에나 놓았으면 `"free"`, 화면 가장자리에 고정했으면 `"left"` 또는 `"right"`, 화면을 가득 채우면 `"max"` |

창의 배경은 `--sidebar`이므로 `--sidebar`를 정하는 테마는 이미 이 창도 다시 칠합니다. 테두리, 둥근 모서리, 그림자, 창 뒤의 흐림 효과에는 클래스를 사용하세요. 테마의 규칙은 `!important` 없이 기본값을 덮어씁니다.

```css
.mari-snap-float__panel {
  backdrop-filter: blur(14px);
}

.mari-snap-float[data-snap-float="free"] > .mari-snap-float__panel {
  box-shadow:
    0 0 0 1px rgb(120 170 255 / 0.3),
    0 24px 48px -12px rgb(0 0 0 / 0.5);
}
```

이 창들의 모양만 바꾸세요. 컨트롤을 숨기거나 가리거나 옮기는 데는 절대 쓰지 마세요.

<a id="styling-messages-input-boxes-and-chat-controls"></a>

## 메시지, 입력란과 채팅 컨트롤 꾸미기

세 가지 **Use widget … in chat** 스위치를 사용하면 사용자 지정 테마에서도 채팅의 나머지 영역에 위젯 디자인을 적용할 수 있습니다. 아래 변수로 각 부분을 덮어쓸 수 있습니다. 직접 CSS를 작성하고 싶지 않다면 Professor Mari에게 어울리는 채팅 테마를 요청하세요.

| 부분 | 클래스 |
| --- | --- |
| Roleplay와 Game 메시지 상자, Game 부가 발언, HUD 위젯, 지도 패널, 캐릭터 시트와 채팅 입력란 | `.mari-chat-style-surface` |
| Game 로그, 인벤토리, 전투 패널, 선택지와 팝업 창. 각 패널에는 `logs`, `inventory`, `combat-actions`처럼 그 이름을 담은 `data-game-section`도 있습니다 | `.mari-game-section.mari-chat-style-surface` |
| Journal(일지)처럼 창 안에 표시되는 Game 콘텐츠. 창의 색상을 따릅니다 | `.mari-game-section` |
| Conversation 메시지(글꼴과 색상만 적용) | `.mari-chat-style-conversation` |
| 상자 없는 Conversation 메시지 텍스트 | `.mari-chat-style-text` |
| Calls와 Conversation 그룹 컨트롤을 포함한 채팅 컨트롤 | `.mari-chat-style-control` |
| 기록 버튼: **Load More**, **Show older**, **Show newer**(최신 보기), **Latest**(최신), Game 로그의 **Older**, **All**(전체), **Show more older logs**. `.mari-chat-style-control`도 함께 붙습니다 | `.mari-chat-history-pager` |
| 에이전트의 스타일 카드처럼 HTML로 된 메시지. **Use widget colors in chat**을 켜도 그 안에서 지정한 글자 색상은 유지됩니다 | `.mari-html-content` |

| 변수 | 제어 대상 |
| --- | --- |
| `--mari-chat-font-family` | 해당 채팅 영역의 글꼴 |
| `--mari-chat-bg` | 상자 배경. 단색이나 그라데이션을 사용할 수 있습니다 |
| `--mari-chat-text` | 읽기 쉬운 단색 글자 색상 |
| `--mari-chat-border` | 상자 윤곽선. 단색이나 그라데이션을 사용할 수 있습니다 |
| `--mari-chat-border-color` | 단색 테두리 폴백 |
| `--mari-chat-radius` | Conversation 메시지를 제외한 상자의 모서리 둥글기 |
| `--mari-chat-control-bg`, `--mari-chat-control-bg-hover` | 채팅 버튼 배경 |
| `--mari-chat-control-color`, `--mari-chat-control-radius` | 채팅 버튼 아이콘 색상과 모서리 둥글기 |
| `--mari-chat-input-bg` | 편집 필드 안쪽 배경 |

예를 들어 **Use widget font in chat**과 **Use widget colors in chat**을 켠 상태에서는 다음과 같이 설정할 수 있습니다.

```css
:root {
  --mari-chat-font-family: Georgia, serif;
  --mari-chat-bg: #251e29;
  --mari-chat-text: #f4e8dc;
  --mari-chat-border: linear-gradient(100deg, #d6aa66, #dda0b2);
}
```

설정하지 않은 변수는 위젯 설정과 프리셋을 따릅니다. 내장 스타일을 통해 이 변수를 적용하려면 해당 스위치가 켜져 있어야 합니다. **Use widget shape in chat**이 켜져 있어도 Conversation 메시지는 원래 모양을 유지합니다. 사용자 지정 테마에서 클래스를 직접 지정할 수도 있습니다. 장식 때문에 영역을 잘라 내더라도 포커스 윤곽선, 메뉴와 메시지 내용은 잘리지 않게 하세요.

Conversation 말풍선의 기본 최대 너비는 `32rem`입니다. **Use widget … in chat** 스위치와 관계없이 `--mari-conversation-bubble-max-width`로 바꿀 수 있습니다. 예: `:root { --mari-conversation-bubble-max-width: 100%; }`. 컴퓨터에서는 **Settings → Appearance → Conversation Presentation**의 **Custom bubble width**가 켜져 있을 때 해당 설정이 우선합니다.

휴대폰에서 점 세 개 메뉴를 열면 둥근 버튼들이 펼쳐집니다. 여닫는 버튼은 `[data-chat-tools-menu-button]`, 펼쳐진 버튼 열은 `[data-chat-tools-menu]`이며, 각 목록 항목의 `data-chat-tools-menu-item`에는 해당 창 ID가 설정됩니다. 도구 버튼은 `.mari-window-bubble.mari-chat-tools-button`을 사용하며 `data-chat-tools-menu-tool`에도 같은 ID가 설정됩니다. 버튼 열에는 창 프레임이 없습니다. 버튼은 둥근 모양을 유지하면서 위젯 색상과 버튼 크기를 따르며, 채팅의 나머지 영역에 적용하는 세 스위치와는 독립적으로 동작합니다.

## 캐릭터 시트 꾸미기

규칙 집합의 캐릭터 시트는 Roleplay와 Game에서 똑같이 보입니다. 테마는 다음 클래스와 데이터 속성으로 시트를 꾸밀 수 있습니다.

| 부분 | 클래스 | 데이터 속성 |
| --- | --- | --- |
| 시트 전체 | `.mari-ruleset-sheet` | `data-ruleset`(`local/my-rules` 같은 규칙 집합 ID), `data-rank-display`(`value`, `label`, `dots`, `roman` 또는 `number`), 편집하는 동안에는 `data-editing="true"` |
| 제목과 **Edit ruleset sheet**(시트 편집) 버튼 | `.mari-ruleset-sheet__header` | |
| 탭 | `.mari-ruleset-sheet__tabs` | 각 탭에 `data-tab-id`와 `aria-selected`가 있습니다 |
| 그룹 제목 | `.mari-ruleset-sheet__heading` | |
| 시트 맨 위의 필드 | `.mari-ruleset-sheet__field`(`.mari-ruleset-sheet__fields` 안) | `data-field`, 계산된 값에는 `data-derived` |
| 능력치 | `.mari-ruleset-sheet__ability`(`.mari-ruleset-sheet__abilities` 안). 점수와 판정 값은 `__ability-score`와 `__ability-value`입니다 | `data-ability`. 능력치 묶음에는 `data-section`이 있습니다 |
| 체력 같은 풀 | `.mari-ruleset-sheet__pool`(`.mari-ruleset-sheet__pools` 안) | `data-pool`. 풀 묶음에는 `data-pool-group`이 있습니다 |
| 트랙 | `.mari-ruleset-sheet__track`(`.mari-ruleset-sheet__tracks` 안) | `data-track`. 부상 트랙에는 `data-wound="true"`도 있습니다 |
| 상태 | `.mari-ruleset-sheet__conditions` | |
| 훈련된 기술이나 내성 | `.mari-ruleset-sheet__rank`(`.mari-ruleset-sheet__trained` 안, 그룹별로는 `.mari-ruleset-sheet__rank-group` 안). 등급은 `__rank-value`이며, 규칙 집합이 등급을 판정 값으로 표시하면(`data-rank-display="value"`) 판정 값이 여기에 들어갑니다. 휴대폰에서 등급 옆에 표시되는 판정 값은 `__rank-check`, 연습은 `__practice`입니다 | `data-skill` 또는 `data-save`, `data-tier`(단계 ID), `data-rank`(`0`은 훈련하지 않음, `1`은 그다음 단계, 이런 식으로 이어짐) |
| 시트를 편집하는 동안의 기술이나 내성 | `.mari-ruleset-sheet-editor__rank` | `data-skill` 또는 `data-save`, `data-tier`, `data-rank` |
| 장비 같은 목록 | `.mari-ruleset-sheet__list`. 각 행은 `.mari-ruleset-sheet__list-row`입니다 | `data-list`. 체크 표시한 행에는 `data-marked="true"`가 있습니다 |

예를 들어 다음 CSS는 한 규칙 집합의 등급 2를 별 두 개로 표시합니다. 바꾸려는 등급마다 이런 규칙을 한 쌍씩 추가하세요. 등급을 점, 이름, 로마 숫자, 숫자로 표시하는 규칙 집합에만 사용하세요. 등급을 판정 값으로 표시하는 규칙 집합에서는 `__rank-value`에 판정 값이 들어 있으므로 이 CSS가 판정 값을 가려 버립니다.

```css
.mari-ruleset-sheet[data-ruleset="local/my-rules"] .mari-ruleset-sheet__rank[data-rank="2"] .mari-ruleset-sheet__rank-value {
  font-size: 0;
}
.mari-ruleset-sheet[data-ruleset="local/my-rules"] .mari-ruleset-sheet__rank[data-rank="2"] .mari-ruleset-sheet__rank-value::after {
  content: "★★";
  font-size: 0.6875rem;
}
```

## 관련 가이드

- [카드 CSS 테마 가이드](card-css-theming.md)
- [모양 설정](appearance-settings.md)
- [서버 설정 참고 문서](../CONFIGURATION.md)
- [원격 접근: 로그인과 IP 허용 목록](../REMOTE_ACCESS.md)
