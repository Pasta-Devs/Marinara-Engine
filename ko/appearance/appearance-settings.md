# 모양 설정

이 가이드에서는 Marinara의 겉모습을 바꾸는 **Appearance**(모양) 탭을 설명합니다. 이 탭에서 색상, 글자 크기, 채팅 레이아웃, 채팅 모드별 메시지 스타일을 바꿉니다.

다른 내용을 찾고 있다면 아래 가이드를 참고하세요.

- 다른 폰트: [사용자 지정 폰트와 Google Fonts](fonts.md)
- 채팅 배경 이미지: [채팅 배경](chat-backgrounds.md)
- **Settings → Appearance → Theme library**(설정 → 모양 → 테마 라이브러리)의 사용자 지정 테마: [사용자 지정 CSS 테마](custom-css-themes.md)
- 채팅에서 캐릭터 고유의 모습: [카드 CSS 테마 가이드](card-css-theming.md)

## 모양 설정 열기

1. **Settings**를 여세요.
2. **Appearance** 탭을 선택하세요.
3. 주제를 고르거나 **All settings**를 선택하세요.

주제는 **App style**(앱 스타일), **Theme library**(테마 라이브러리), **Text & scale**(텍스트 및 배율), **Tracker panel**(트래커 패널), **Conversation presentation**(대화 표시), **Roleplay presentation**(롤플레이 표시 방식), **Game presentation**(게임 연출), **Atmosphere**(분위기), **Backgrounds**(배경)입니다.

처음부터 다시 시작하려면 **App style** 맨 위의 **Reset appearance**(외형 초기화)를 클릭하세요. 탭 전체가 Marinara 기본값으로 돌아가고, 현재 채팅의 배경이 지워지며, Theme library에서 적용해 둔 테마도 꺼집니다.

## App 버튼

### 색상 구성과 비주얼 스타일

**App style**의 **Color scheme**(색상 구성) 드롭다운에는 **Dark**(어둡게)와 **Light**(라이트)가 있으며, 기본값은 **Dark**입니다. 고르는 즉시 앱이 바뀝니다. 어두운 화면용 기본값과 밝은 화면용 기본값이 따로 있는 색상은 직접 지정하기 전까지 이 설정을 따릅니다.

**Visual style**(비주얼 스타일)에는 카드가 두 개 있습니다. **Default (Marinara)**는 글로우 효과가 있는 레트로 Y2K 스타일입니다. **SillyTavern**은 깔끔하고 미니멀한 스타일입니다. 이 설정은 겉모습만 바꾸며, SillyTavern에서 데이터를 가져오는 기능과는 아무 관계가 없습니다.

### 앱 배경과 강조 색상

**Accent color**는 단색이나 그라데이션을 받습니다. 그라데이션은 두 가지 이상의 색이 부드럽게 섞이는 표현입니다. 기본값으로 되돌리려면 **Reset to default**(기본값으로 초기화)로 입력란을 비우세요.

| 설정 | 칠하는 곳 | 기본값 |
| --- | --- | --- |
| **Accent color**(강조 색상) | 버튼, 활성 아이콘, 포커스 링, 하이라이트, 패널 외곽선, 채팅 주변의 컨트롤입니다. | **Marinara gradient**(Marinara 그라디언트). 분홍, 주황, 청록이 섞인 그라데이션입니다 |

앱 기본 화면 틀의 배경을 바꾸려면 **App style**의 **UI editor**(UI 편집기)를 사용하세요.

1. **Choose what to change…**(변경할 대상 선택) 드롭다운을 열고 **Whole app**(앱 전체) 항목을 선택하세요.
2. **Background**(배경) 항목을 클릭하고 색이나 그라데이션을 선택하세요.
3. **Save**(저장)를 클릭하세요.

저장된 배경이 없으면 앱은 Dark에서 `#121114`, Light에서 `#faf8ff`를 사용합니다. 기본값으로 되돌리려면 **Whole app** 항목을 다시 열고 **Reset to default**를 클릭하세요.

`#121114` 같은 값은 색을 짧게 적는 방식인 16진수 색상 코드입니다.

스위치 두 개가 강조 색상의 동작을 바꿉니다. 한 번에 하나만 켤 수 있습니다.

- **Pulse accent colors**(강조 효과)는 강조 색상에 애니메이션을 적용합니다. 단색은 밝아졌다 어두워지고, 그라데이션은 색 사이를 순환합니다. 기본값은 꺼짐입니다.
- **RGB mode**(RGB 모드)는 강조 색상이 무지개 색을 따라 순환하게 합니다. 저장해 둔 **Accent color**는 바뀌지 않습니다. 기본값은 꺼짐입니다.

기기에 모션 줄이기가 설정되어 있으면 두 애니메이션 모두 나타나지 않습니다.

**Tint menus with the accent color**(강조 색상으로 메뉴 색 입히기)는 기본값이 꺼짐이며, 켜면 모든 메뉴, 목록, 팝업에 강조 색상을 반투명하게 입힙니다. 휴대폰에서도 같습니다. 입힌 색상은 왼쪽 위가 더 진하고 오른쪽 아래로 갈수록 옅어집니다. 색은 **Pulse accent colors**와 **RGB mode**를 따라 바뀝니다. 둘 다 꺼져 있고 강조 색상이 그라데이션이면 그라데이션의 주된 색을 씁니다. 아주 밝은 강조 색상은 Dark에서 밝기가 낮아지고, 아주 어두운 강조 색상은 Light에서 밝기가 높아지므로 글자를 계속 읽기 쉽습니다. 떠 있는 창은 자기 색을 유지합니다.

<a id="other-app-style-controls"></a>
### 그 밖의 App style 컨트롤

- **Marinara mouse pointer**(사용자 지정 마우스 포인터, 기본값 켜짐)는 Marinara의 강조 색상 커서를 사용합니다. 시스템 커서를 쓰거나 사용자 지정 테마에 커서를 맡기려면 끄세요.
- **Reduce motion and effects**(앰비언트 애니메이션 및 효과 줄이기)는 장식용 애니메이션, 주변 파티클, 회전하는 미리보기, 텍스트가 서서히 나타나는 효과를 멈춥니다. 기기에 모션 줄이기가 설정되어 있을 때도 Marinara가 같은 동작을 합니다. 데스크톱 앱은 [트레이 아이콘 메뉴](../installation/desktop-app.md#use-the-tray-icon)에서 **Hardware acceleration**(하드웨어 가속)을 끄면 이 설정을 켭니다. 이 설정은 다시 끌 수 있습니다.
- **Show dice rolls as text**(주사위 굴림을 텍스트로 표시, 기본값 꺼짐)는 움직이는 주사위 대신 각 주사위 굴림을 주사위, 각 결과, 합계가 담긴 짧은 텍스트 한 줄로 보여 줍니다. 주사위 굴림은 그대로 일어나며, 모델과 게임도 그 결과를 그대로 받습니다. 스킬 판정 안의 주사위를 포함해 모든 채팅 모드에 적용됩니다.
- **Desktop sidebar width**(데스크톱 사이드바 너비)는 컴퓨터에서 사이드바의 너비를 280에서 480 px 사이로 정합니다. **Chats**(채팅)와 **Characters**(캐릭터), **Settings** 같은 패널이 모두 이 사이드바 하나에 열립니다. **Reset width**(너비 초기화)를 누르면 320 px로 돌아갑니다. 사이드바의 안쪽 가장자리를 드래그해도 됩니다. 휴대폰과 태블릿은 전체 화면 패널을 유지합니다.
- **Sidebar side**(사이드바 위치)는 사이드바를 창의 **Right**(오른쪽)(기본값) 또는 **Left**(왼쪽)에 배치합니다. **Left**를 고르면 상단 바의 좌우가 바뀌어 **Chats**와 패널 버튼은 왼쪽으로, **Home**(홈)은 오른쪽으로 이동합니다. 휴대폰과 태블릿에서도 상단 바의 좌우가 바뀝니다. 세로 화면의 휴대폰에서는 **More**(더보기) 버튼이 왼쪽으로 이동하고, 메뉴도 그쪽에서 열립니다. 패널은 여전히 전체 화면으로 열립니다.
- **Compact app header**(간결한 앱 머리글)는 상단 바와 **Home** 탭을 한 줄에 배치합니다. 공간이 부족하면 고정한 앱이 먼저 표시됩니다.
- **Full-width top bar**(전체 너비 상단 막대)는 데스크톱 사이드바와 도킹된 창을 상단 바 아래에 배치해 상단 바 버튼의 위치를 유지합니다.
- **Seasonal themes**(계절 테마, 기본값 켜짐)는 명절에 장식을 달고 Mari를 바꿉니다. 꺼져 있어도 명절 Mari는 같은 날에 잠금 해제됩니다.
- **Chat settings in the top bar**(상단 바에 채팅 설정 표시, 기본값 꺼짐)를 켜면 휴대폰이나 너비 768픽셀 미만의 창에서 **Chat settings** 버튼이 채팅 위에 뜨는 대신 상단 바의 **More** 버튼 옆에 놓입니다. 모든 채팅 모드에서 작동합니다. 넓은 창에서는 계속 떠 있는 버튼을 사용합니다.

<a id="chat-widget-style"></a>
### App icon

데스크톱 앱과 휴대폰 앱은 다른 아이콘을 표시할 수 있습니다. 브라우저와 Termux APK에는 이 설정이 없습니다.

1. **Settings → Appearance → App style**(설정 → 모양 → 앱 스타일)를 여세요.
2. **App icon**(앱 아이콘)에서 일곱 가지 아이콘 중 하나를 고르세요.

원래 아이콘으로 돌아가려면 **Default**(기본값)를 고르세요.

| 앱 | 고른 아이콘이 표시되는 곳 |
| --- | --- |
| Android | 홈 화면과 앱 목록. 앱에서 나가고 몇 초 뒤에 바뀝니다. |
| iPhone과 iPad | 홈 화면. 바로 바뀌며 시스템이 메시지를 표시합니다. |
| Windows | 창, 작업 표시줄, 알림 영역. 바로 가기는 기본 아이콘을 유지합니다. |
| macOS | 앱이 열려 있는 동안의 Dock. |
| Linux | 창과 시스템 트레이. 독과 앱 메뉴는 기본 아이콘을 유지할 수 있습니다. |

앱은 이 선택을 고른 기기에만 저장합니다. 백업이나 프로필에는 들어가지 않으며, 다른 기기는 각자의 아이콘을 유지합니다. 앱을 업데이트해도 바뀌지 않습니다.

### 채팅 위젯 스타일

**Chat widget style**(채팅 위젯 스타일)은 이동 가능한 채팅 버튼, 창, 섹션의 모양을 바꿉니다. CSS는 필요하지 않습니다.

1. **Settings → Appearance → App style**(설정 → 모양 → 앱 스타일)를 여세요.
2. **App style** 아래쪽에서 **Chat widget style**을 찾으세요.
3. 스타일을 고르세요.

| 스타일 | 모습 |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Default**(기본값) | 원래 모습입니다. |
| **Dottore** | 차가운 파란색 계기 프레임, 옅은 금속 테두리, 잘린 모서리입니다. |
| **Prof. Mari** | 금색 테두리의 동화책 프레임, 보석빛 파란색, 창 제목의 원석 장식입니다. 버튼은 창과 같은 배경을 사용합니다. |

휴대폰 앱이 휴대폰 자체에서 Marinara를 실행할 때는 **Dottore** 스타일이 없습니다.

각 스타일에는 자체 폰트가 있고 라이트와 다크 모드에서 모두 작동하며, 버튼, 창, 펼칠 수 있는 섹션의 스타일을 함께 바꿉니다. 스타일을 고르면 **Font**, **Shape**(모양), 세 가지 색상이 모두 초기화됩니다. 창 위치는 유지됩니다.

다음 설정은 따로 바꿀 수 있습니다.

- **Font**와 **Shape**는 다른 값을 고르기 전까지 스타일을 따릅니다(**Preset font**(프리셋 폰트), **Preset shape**(프리셋 모양)). **Font** 목록에는 Marinara에 설치한 폰트도 포함됩니다.
- **Border and button color**(테두리 및 버튼 색상)는 외곽선과 버튼 아이콘을 바꿉니다. 아이콘은 그라데이션의 첫 번째 색상을 사용합니다.
- **Background color**(배경 색상)는 버튼, 창, 펼칠 수 있는 섹션, 편집 가능한 필드를 채웁니다.
- **Text color**(텍스트 색상)는 위젯 글자 색을 바꿉니다. 그라데이션은 제목과 라벨에 표시되며, 편집 가능한 필드에는 첫 번째 색상을 사용합니다.

각 색상에는 단색용 색상 선택기와 그라데이션 선택지가 있습니다. 컨트롤 옆의 **Reset color**(색상 초기화)를 누르면 다시 스타일의 라이트 또는 다크 색상을 따릅니다. 장식 문양은 원래 색상을 유지합니다.

**Button size (px)**(버튼 크기(px))는 **Display size**(디스플레이 사이즈)를 바꾸지 않고 이동 가능한 채팅 버튼과 아이콘의 크기를 바꿉니다. 32에서 96 사이의 값을 입력하거나, 비워 두면 기본값을 씁니다.

이 선택은 같은 Marinara 서버를 사용하는 모든 브라우저에 동기화됩니다. 휴대폰에서는 **Chat tools**(채팅 도구) 메뉴도 위젯 스타일을 따릅니다.

<a id="use-the-widget-style-in-the-chat"></a>
<a id="carry-the-style-into-the-chat"></a>
#### 채팅에 위젯 스타일 사용하기

색상 선택기 아래의 스위치 세 개는 채팅에 스타일을 적용합니다. 각 스위치는 처음에는 꺼져 있고 독립적으로 작동합니다. 하나를 끄면 해당 부분이 평소 채팅 스타일로 돌아가며, 다른 스타일을 골라도 스위치 선택은 유지됩니다.

| 스위치 | 적용 내용 |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Use widget font in chat**(프리셋 폰트 적용) | 메시지, 입력란, 채팅 컨트롤에 위젯 폰트를 적용합니다. |
| **Use widget shape in chat**(프리셋 모양 적용) | Roleplay 메시지(클래식과 비주얼 노벨), Game 대화 상자, 입력란, 컨트롤에 프레임 모양을 적용합니다. Conversation 메시지는 자체 모양을 유지합니다. |
| **Use widget colors in chat** | Conversation 메시지를 포함한 해당 영역에 테두리, 배경, 글자 색을 적용합니다. 사용자 지정 색상과 그라데이션도 적용됩니다. 따옴표 안의 대사는 각 캐릭터나 페르소나의 고유한 Dialogue highlight color를 유지합니다. 에이전트가 스타일을 적용한 카드처럼 HTML로 된 메시지는 자체 지정한 글자 색을 유지합니다. |

기록 버튼(**Load more**(더 불러오기), **Show newer**(최신 보기))도 다른 채팅 컨트롤처럼 스위치를 따릅니다. Game mode에서는 방백, HUD 위젯, 지도 패널, 캐릭터 시트, 로그, 인벤토리, 전투 패널, 팝업 창에도 적용됩니다. Professor Mari가 이 영역에 쓸 사용자 지정 테마를 만들 수도 있습니다.

사용자 지정 테마가 이 스타일보다 우선할 수 있습니다. [미리 만들어진 채팅 창 스타일](custom-css-themes.md#ready-made-chat-window-styles)을 참고하세요.

<a id="display-size-and-chat-font-size"></a>
### 디스플레이 사이즈와 채팅 폰트 사이즈

**Text & scale** 섹션에 있는 설정입니다.

- **Display size**는 이 기기에서 앱 전체의 기준 글자 크기를 정합니다. 변경 사항은 즉시 적용됩니다. 다음 중 하나를 고르세요.

| 선택지 | 크기 |
| --- | --- |
| **Tiny**(매우 작음) | 12 px |
| **Small**(작음) | 14 px |
| **Medium**(중간) | 16 px |
| **Default** | 17 px |
| **Large**(큼) | 19 px |
| **Huge**(매우 큼) | 22 px |
| **Extra large**(매우 크게) | 26 px |
| **Extra extra large**(매우 매우 크게) | 30 px |
| **Maximum**(최대) | 34 px |

- **Chat font size**(채팅 폰트 사이즈)는 채팅 메시지 글자 크기를 정하는 슬라이더입니다. 범위는 12 px에서 72 px까지이고, 기본값은 16 px입니다.
- **Chat picture size**(채팅 이미지 크기)는 Conversation과 Roleplay 메시지에 표시되는 이미지 크기를 정합니다. **Small**, **Medium**, **Large**(기본값), **Full** 중에서 고르며, **Full**은 높이 제한 없이 메시지 너비를 채웁니다. 크기를 따로 정한 채팅이나 이미지는 그 크기를 유지합니다. [채팅 하나의 이미지 크기 바꾸기](#change-the-size-of-pictures-in-one-chat)를 참고하세요. **Full**에서 너비를 채우는 것은 메시지 본문의 이미지뿐이며, 첨부 이미지는 확대되지 않습니다.
- **Bold dialogue in quotes**(따옴표 안의 대사를 굵게 표시, 기본값 켜짐)는 `"I missed you," she said.`의 따옴표 안 단어처럼 채팅 메시지에서 따옴표로 묶인 대사를 굵게 표시합니다. 대사 강조 색상은 계속 적용됩니다. 굵게 표시하지 않고 대사 색상만 유지하려면 끄세요.
- **Quote style**(따옴표 스타일)은 메시지 입력란과 AI 답변에서 직선형 따옴표와 둥근 따옴표를 통일하는 방식을 정합니다. **Straight**(기본값)는 일반 따옴표를 유지합니다. **Typographic**은 둥근 따옴표와 아포스트로피로 바꿉니다. 두 표시 스위치와 달리 입력하고 저장하는 텍스트 자체를 바꿉니다.
- **Convert LaTeX symbols**(LaTeX 기호 변환, 기본값 켜짐)는 모델이 쓰는 LaTeX 명령을 일반 기호로 보여 줍니다. `\rightarrow`, `\neq`, `\times`, `\alpha`가 `→`, `≠`, `×`, `α`로 표시됩니다. 코드는 그대로 두며 저장된 메시지는 원문을 유지합니다.
- **Use solid colors for inline names**(인라인 이름에 단색 강제 적용)는 각 이름 그라데이션에서 가장 밝은 색상을 사용합니다. **Chat settings → Card theming**(채팅 설정 → 카드 테마)에서 인라인 이름 색상을 켜야 합니다.

**Font**(폰트) 드롭다운도 같은 섹션에 있습니다. [사용자 지정 폰트와 Google Fonts](fonts.md)를 참고하세요.

<a id="change-the-size-of-pictures-in-one-chat"></a>

#### 채팅 하나의 이미지 크기 바꾸기

1. 메시지에 있는 이미지를 마우스 오른쪽 버튼으로 클릭하세요. 휴대전화나 태블릿에서는 이미지를 길게 누르세요.
2. 이 이미지만 바꾸려면 **Only this picture**(이 이미지만)를 선택하세요. 나중에 선택을 해제하면 이미지가 다시 채팅의 크기를 따릅니다.
3. **Picture size**(이미지 크기) 슬라이더를 드래그하세요. 슬라이더 끝에서는 크기가 **Full width**(전체 너비)가 됩니다.

같은 메뉴는 **Picture options**(이미지 옵션) 버튼으로도 열립니다. 이미지에 포인터를 올리거나 휴대전화에서 메시지를 탭하면 버튼이 보입니다. 이 메뉴에서 이미지를 열고 다운로드할 수도 있습니다. 휴대전화나 태블릿에서는 브라우저가 공유를 지원하면 이미지를 공유할 수 있습니다. 컴퓨터에서는 Marinara Engine을 같은 컴퓨터에서 열거나 HTTPS로 연 경우 이미지를 복사할 수도 있습니다.

첨부 이미지를 메시지에서 빼려면 메뉴에서 **Remove from message**(메시지에서 제거)를 선택하세요. Marinara Engine이 확인을 요청합니다. Marinara Engine이 생성한 이미지는 갤러리에 남습니다. 직접 첨부한 이미지는 메시지에만 저장되어 있으므로 제거하면 되돌릴 수 없습니다.

카드가 직접 스타일을 지정한 이미지는 카드의 크기를 유지합니다. 브라우저의 기본 이미지 메뉴로 되돌리려면 **Settings → General → Input & editing → Right-click context menus**에서 **Chat messages & avatars** 항목을 끄세요. 컴퓨터에서는 `Shift`를 누른 채 마우스 오른쪽 버튼으로 클릭해도 됩니다.

### 채팅 텍스트 색상과 윤곽선

역시 **Text & scale** 섹션에 있는 설정입니다.

- **Chat text color**(채팅 글자색)는 메시지 본문의 기본 글자 색입니다. 기본값은 Dark에서 `#d4d4d4`, Light에서 `#1a1025`입니다.
- **Default dialogue color**(기본 대사 색상)는 캐릭터나 페르소나에 자체 Dialogue highlight color가 없을 때 따옴표 안의 대사에 쓰입니다. 캐릭터나 페르소나에 지정된 색상이 우선합니다. **Use widget colors in chat**(채팅에서 위젯 색상 사용)이 켜져 있는 동안에는 대사에 채팅 스타일의 글자 색상이 쓰입니다.
- **Chat interface text color**(채팅 UI 텍스트 색상)는 트래커 위젯, 폴더 라벨, 설정 설명문처럼 채팅 주변 컨트롤의 글자 색을 정합니다. 기본값은 **Chat text color**와 같습니다.
- **Text outline / stroke**(텍스트 윤곽선 / 스트로크)는 글자에 윤곽선을 넣어 복잡한 배경 위에서도 읽기 쉽게 합니다. 색상을 정하고 **Width**(굵기)를 0에서 5 px 사이로 지정하세요. 기본값은 0.5 px이고, 0으로 두면 윤곽선이 꺼집니다.

색상 입력란을 비우면 해당 색상 구성의 기본값으로 돌아갑니다.

### 분위기

**Weather effects**(동적 날씨 효과(비, 눈, 안개 등))는 기본값이 켜짐입니다. 이야기 속 날씨와 시간대에 맞춰 날씨 파티클을 보여 줍니다. 해당 채팅에서 **World State**(월드 트래커) 에이전트가 켜져 있으면 에이전트가 이야기에서 날씨를 읽고, 효과도 저절로 바뀝니다. [에이전트: 채팅을 도와주는 AI](../agents/agents-overview.md)를 참고하세요. Roleplay에서는 **Chat settings → Background**(채팅 설정 → 배경)의 **Weather effect**에서 효과를 직접 고를 수도 있습니다. 이야기 속 날씨가 바뀌면 World State 에이전트가 직접 고른 효과를 덮어씁니다.

<a id="backgrounds"></a>
### 배경

**Backgrounds**에서 이미지를 고르고 **Background blur**(배경 흐림)를 설정하세요. **Chat list backgrounds**(채팅 목록 배경)는 각 채팅의 이미지를 행 뒤에 은은한 배너로 보여 줍니다. **Active & hovered**, **Every row**, **Off** 중에서 고르세요. [채팅 배경](chat-backgrounds.md)을 참고하세요.

## Conversation 버튼

- **Conversation presentation**에 있는 **Chat layout**(채팅 레이아웃)은 Conversation 메시지의 표시 방식을 바꾸며, 실시간 미리보기를 보여 줍니다. **Linear**(기본값)는 채팅 형식의 행으로, **Bubbles**는 메신저 형식의 말풍선으로 표시합니다.
- **Custom bubble width**(말풍선 너비 사용자 지정, 기본값 꺼짐)는 넓은 화면에서 **Bubbles** 레이아웃의 말풍선이 얼마나 넓어질 수 있는지 정합니다. 꺼져 있으면 한 줄에 약 65~75자를 읽을 수 있는 너비에서 멈춥니다. 켜면 채팅 영역의 40%에서 100%까지 정할 수 있는 **Bubble width** 슬라이더가 나타납니다. 시작값은 75%이며, 100%에서는 말풍선이 아바타 옆의 행을 채웁니다. 내 말풍선과 캐릭터 말풍선, 여러 캐릭터가 말하는 답변에 적용됩니다. **Linear** 행은 이미 전체 너비를 쓰므로 달라지지 않습니다.
- **Custom message box width**(메시지 입력란 너비 사용자 지정, 기본값 꺼짐)는 채팅 아래쪽의 메시지 입력란을 좁혀 가운데에 둡니다. 켜면 채팅 영역의 40%에서 100%까지 정할 수 있는 **Message box width** 슬라이더가 나타나며, 시작값은 75%입니다.
- 휴대폰과 너비 768픽셀 미만인 창에서는 두 설정 모두 기본 너비를 유지합니다.
- **Avatar shape**(아바타 모양)는 **Circular**(원형) 또는 **Square**(사각형)입니다. 아바타 크기는 그대로입니다.
- **Always show swipe controls**(항상 스와이프 컨트롤 표시)는 첫 응답부터 스와이프 화살표와 카운터를 보여 줍니다. 재생성한 뒤에만 보이게 하려면 끄세요.
- **Conversation gradient**(대화 그라데이션)는 모든 Conversation 채팅에 두 색상 배경을 설정하며, **Dark**와 **Light**의 색을 따로 정합니다. **Conversation background image opacity**(대화 배경 이미지 불투명도)는 그 색 너머로 이미지가 얼마나 진하게 보일지 정합니다.

## Roleplay 버튼

**Tracker panel**은 Roleplay 트래커 사이드 패널의 모양을 정합니다. [Roleplay HUD와 트래커](../roleplay/hud-and-trackers.md)를 참고하세요.

**Tracker panel** 카드에서 **World State in the top bar**(상단 바에 월드 상태 표시, 기본값 꺼짐)를 켜면 휴대폰이나 너비 768픽셀 미만의 창에서 **World State** 버튼이 채팅 위 대신 상단 바의 여유 공간 가운데에 놓입니다. 버튼을 탭하면 World State가 열리고 다시 탭하면 닫힙니다. 넓은 창에서는 달라지지 않습니다.

**Roleplay presentation**은 Roleplay 메시지의 모양을 정합니다.

| 설정 | 하는 일 | 기본값 |
| --- | --- | --- |
| **Chat position**(채팅 위치) | 넓은 화면에서 메시지와 입력 상자가 놓일 위치입니다. **Left**, **Center**(가운데), **Right** 중에서 고릅니다. 같은 쪽에 열린 사이드바나 Tracker panel이 있으면 그만큼 옆으로 밀려납니다(**Sidebar side** 참고). 휴대폰에서는 화면 너비를 그대로 씁니다. | **Center** |
| **Visual novel display**(비주얼 노벨 표시) | 완성된 문단을 한 번에 하나씩, 대화 초상화와 설정해 둔 스프라이트와 함께 보여 줍니다. 현재 Roleplay 채팅과, 저장된 스타일이 없는 채팅의 기본값이 함께 바뀝니다. | 꺼짐 |
| **Roleplay messages background opacity**(롤플레이 메시지 배경 불투명도) | 0%에서 100%까지의 슬라이더입니다. 값을 낮추면 말풍선 너머로 배경이 비쳐 보입니다. | 90% |
| **Roleplay avatars**(롤플레이 아바타) | 메시지 옆에 붙는 아바타 스타일입니다. **None**, **Small circles**, **Small rectangles**, **Glued side panel** 중에서 고릅니다. 이 기기에만 저장됩니다. | **Small circles** |
| **Keep avatars in view**(아바타를 화면에 유지) | 긴 메시지를 스크롤하는 동안에도 아바타가 계속 보이게 합니다. | 꺼짐 |
| **Message avatar scale**(메시지 아바타 크기) | 75%에서 250%까지의 슬라이더입니다. 이 기기에만 저장됩니다. | 100% |
| **Default sprite scale**(기본 스프라이트 배율) | 50%에서 175%까지의 슬라이더입니다. 채팅별로 지정한 스프라이트 크기가 계속 우선합니다. | 100% |

이 섹션에는 **Custom chat width**(사용자 지정 채팅 너비), **Always show swipe controls**, **Simplify Roleplay effects**(렌더링 효과 간소화), **Show reasoning in messages**(메시지에 추론 표시), **Keep reasoning expanded**(생각 접지 않기), **Cycle narrator avatars**(내레이터 아바타 순환), **Color narrator avatar borders**(내레이터 아바타 테두리)도 있습니다. **Simplify Roleplay effects**는 화면을 그리는 속도를 늦추는 투명 효과와 그림자를 제거해 화면 이동을 매끄럽게 유지합니다. **Color narrator avatar borders**는 각 캐릭터의 이름 색상이나 그라데이션의 첫 번째 색상을 사용합니다. **Paragraph delay**(문단 지연 시간)를 정할 수 있는 **Auto-play paragraphs**(VN 문단 자동 재생), **Dialogue portrait scale**(대화 초상화 배율), **Full-body sprite scale**(전신 스프라이트 크기)은 **Visual novel display**가 켜져 있을 때만 작동합니다.

## Game 버튼

**Game presentation**의 **Portraits and sprites**(게임 비주얼노벨 아트)에는 슬라이더가 두 개 있습니다. **Dialogue portrait scale**(75%에서 175%, 기본값 100%)과 **Full-body sprite scale**(75%에서 275%, 기본값 135%)입니다.

**Dialogue display**(게임 대사 화면)는 대화 상자의 동작 방식을 정합니다.

- **Classic dialogue box**(기본값)는 현재 구간 하나만 보여 줍니다. 지난 대사는 **Logs**(로그) 버튼에 있습니다.
- **History above dialogue box**는 이전 구간을 대화 상자 위쪽에 표시하며, 그 자리에서 세션 전체를 스크롤할 수 있습니다.

**Game text effects**(게임 텍스트 효과, 기본값 켜짐)는 극적인 단어, 모두 대문자로 쓴 강조, 괄호 속 방백, 텍스트 효과 태그에 애니메이션을 적용합니다. 평범한 텍스트로 보려면 끄세요.

## 이 기기에만 저장되는 설정

Appearance 설정 대부분은 다른 기기와 동기화됩니다. **Display size**, **Chat font size**, **Roleplay avatars**, **Message avatar scale**, **Pulse accent colors**, **RGB mode**, **Tint menus with the accent color**, **Marinara mouse pointer**, **Simplify Roleplay effects**는 동기화되지 않으며, 지금 쓰는 브라우저에 저장됩니다. 무엇이 동기화되는지는 [설정 개요](../settings/settings-overview.md)를 참고하세요.

## 관련 가이드

- [사용자 지정 폰트와 Google Fonts](fonts.md)
- [채팅 배경](chat-backgrounds.md)
- [사용자 지정 CSS 테마(Theme library)](custom-css-themes.md)
- [카드 CSS 테마 가이드](card-css-theming.md)
- [설정 개요](../settings/settings-overview.md)
