# 설정 개요

이 가이드에서는 **Settings**(설정)의 어느 부분에 어떤 조작 항목이 있는지 안내하고, **General**(일반) 탭을 설정하는 방법과 설정이 기기 사이에서 동기화되는 방식을 설명합니다.

## Settings 패널과 탭 6개

상단 바의 톱니바퀴 아이콘으로 **Settings**를 여세요. 위쪽의 **Search all settings**(모든 설정 검색)에 `delete`, `streaming`, `quotes` 같은 단어를 입력하고 검색 결과를 선택하면 해당 주제가 열립니다. 인터페이스 언어와 영어로 설정 이름을 찾을 수 있습니다.

패널에는 탭이 6개 있습니다. 탭에서 주제를 고르거나 **All settings**(모든 설정)를 선택해 모든 섹션을 둘러보세요.

### 하고 싶은 일

| 하고 싶은 일 | 이동할 곳 |
| --- | --- |
| 언어 바꾸기 | **Settings → General → App behavior → Language**(설정 → 일반 → 앱 동작 → 언어) |
| 글자 크게 하기 | **Settings → Appearance → Text & scale**(설정 → 모양 → 텍스트 및 배율) |
| 테마나 색상 바꾸기 | **Settings → Appearance → App style**(설정 → 모양 → 앱 스타일) |
| 알림 소리 정하기 | **Settings → General → Notifications**(설정 → 일반 → 알림) |
| 퀵 리플라이 추가하기 | **Settings → General → Input & editing**(설정 → 일반 → 입력 및 편집) |
| 백업 만들기 | **Settings → Data → Backup & restore**(설정 → 데이터 → 백업 및 복원) |
| 내 데이터 삭제하기 | **Settings → Advanced → Danger zone**(설정 → 고급 → 위험 구역) |
| Marinara 업데이트하기 | **Settings → Advanced → Server & updates**(설정 → 고급 → 서버 및 업데이트) |

### 탭별 구성

- **General**(일반)에는 **App behavior**(앱 동작), **Search and Professor Mari**(검색 및 Mari 교수님), **Notifications**(알림), **Responses**(응답), **Input & editing**(입력 및 편집)이 있습니다.
- **Appearance**(모양)에는 앱 스타일, 테마, 텍스트, 각 채팅 모드, 배경을 다루는 주제 9개가 있습니다. [모양 설정](../appearance/appearance-settings.md)을 참고하세요.
- **Images & video**(이미지 및 동영상)에는 **Overall generations**(전체 생성), **Style profiles**(스타일 프로필), **Canvases**(캔버스), **Video generation**(동영상 생성), **Prompt overrides**(프롬프트 재정의)가 있습니다. Illustrator를 설치하지 않아도 이 설정을 사용할 수 있습니다.
- **Addons**(애드온)에는 **Revision history**(확장 수정 기록)와 **Personal extensions**(개인 확장)가 있습니다. 잠금을 풀면 **External extensions**(외부 확장)도 표시됩니다. [개인 확장](../extending/personal-extensions.md)을 참고하세요.
- **Data**(데이터)에는 **Backup & restore**(백업 및 복원), **Game assets**(게임 에셋), **SillyTavern import**(SillyTavern 가져오기), **Storage optimization**(저장 공간 최적화)이 있습니다. [Marinara 백업과 복원](../data/backup-and-restore.md)을 참고하세요.
- **Advanced**(고급)에서는 접근, 멀티플레이어, 기능 스위치, 업데이트, 진단, 시간 제한, 매개변수, 메시지 도구, 데이터 삭제를 다룹니다. [Advanced 탭](#the-advanced-tab)을 참고하세요.

<a id="float-a-panel-beside-your-work-computer"></a>

### 작업 옆에 패널 띄워 두기(컴퓨터)

<a id="float-an-editor-over-the-chat-computer"></a>

컴퓨터에서는 Settings 머리글의 **Float Settings**(Settings를 떠 있는 창으로 열기)를 클릭하세요(화면 속 화면 버튼). Settings가 별도 창에서 열리며, 이동하거나 크기를 바꾸거나 화면 가장자리에 고정할 수 있습니다. 다른 패널과 편집기도 같은 방식으로 띄울 수 있습니다. [작업 옆에 패널 띄워 두기](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer)와 [채팅 위에 편집기 띄우기](../chats/windows-and-layouts.md#float-an-editor-over-the-chat-computer)를 참고하세요.

## General 탭

**General** 탭의 각 섹션은 **Settings** → **General**에 있습니다.

| 섹션 | 제어하는 내용 |
| --- | --- |
| **App behavior** | 언어, 채팅의 **Help**(도움말) 버튼, 업적, **Music player**(음악 플레이어). [App behavior](#app-behavior)를 참고하세요. |
| **Notifications** | 알림 소리, 브라우저 알림과 Android 알림, ntfy를 통한 푸시 알림. [Notifications](#notifications)를 참고하세요. |
| **Responses** | 스트리밍, 다듬기, **Messages per page**(한 번에 표시할 메시지 수). [메시지 보내기와 스트리밍](../chats/sending-and-streaming.md)을 참고하세요. |
| **Input & editing** | **Send on Enter**(엔터 키로 전송), **Quick replies**(퀵 리플라이), 스와이프와 편집 단축키. [Input and Editing](#input-and-editing)을 참고하세요. |
| **Search and Professor Mari** | 검색, 빠른 답변, Mari 설정. Search와 Mari에서도 바로 열 수 있습니다. |

<a id="app-behavior"></a>

### App behavior

| 설정 | 하는 일 |
| --- | --- |
| **Language** | 인터페이스 언어를 정합니다. 모델 프롬프트나 채팅 내용은 바꾸지 않습니다. 아직 번역되지 않은 글은 영어로 표시됩니다. 아랍어는 오른쪽에서 왼쪽으로 읽는 배치를 씁니다. 새로 설치하면 가장 먼저 언어를 묻습니다. 기본값: 영어. |
| **Documentation language**(문서 언어) | 내장 가이드의 언어를 정합니다. 아래 내용을 참고하세요. 기본값: 영어. |
| **Chat Help button**(채팅 도움말 버튼) | Conversation, Roleplay, Game 채팅에 **Help**(도움말) 버튼을 표시합니다. 기본값: 켜짐. |
| **Show Android status bar**(Android 상태 표시줄 표시) | 시간, 배터리, 알림 아이콘을 Marinara 위에 계속 표시합니다. Android 앱에서만 작동합니다. 기본값: 꺼짐. |
| **Achievements**(업적) | 업적을 기록하고, 잠금 해제 알림과 홈 화면의 북마크 및 위젯을 표시합니다. [업적](../home/achievements.md)을 참고하세요. 기본값: 켜짐. |
| **Music player**(음악 플레이어) | 작은 Music player를 표시합니다. **Agents**(에이전트) → **Agent organizer**에서 받는 **Music DJ** 또는 **Procedural Music** 에이전트가 필요하며, 둘 중 하나를 설치하기 전까지 흐리게 표시됩니다. [음악](../media/music.md)을 참고하세요. 기본값: 켜짐. |

**General → Search and Professor Mari**를 열면 그 자리에서 설정을 바꿀 수 있습니다. Search와 Mari의 설정 버튼을 누르면 각각의 창에서 같은 항목이 열립니다. [Professor Mari](../home/professor-mari.md)를 참고하세요.

인터페이스 언어는 아랍어, 중국어 간체, 영어, 프랑스어, 독일어, 힌디어, 일본어, 한국어, 폴란드어, 브라질 포르투갈어, 러시아어, 스페인어입니다. 번역을 개선하거나 언어를 추가하려면 GitHub의 [UI 지역화](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/development/localization.md)를 참고하세요.

**Documentation language**에서 영어는 내장되어 있습니다. 다른 언어를 고르고 **Download & replace**(다운로드 및 교체)를 클릭하세요. Marinara가 그 언어 팩을 한 번 다운로드하고 이전 팩을 지우므로, 다운로드된 언어는 하나만 남습니다. 아직 번역되지 않은 가이드는 작은 `EN` 배지와 함께 영어로 열립니다. 가이드 검색은 현재 사용 중인 언어로 작동합니다. 고른 언어는 업데이트 후에도 유지되고, 번역이 바뀌면 업데이트 뒤에 팩을 새로 받습니다. 다운로드한 가이드가 사라지거나 손상되면 **Fix documentation**(문서 복구) 버튼이 나타납니다. 이 버튼은 팩을 다시 다운로드하고, 다운로드 위치에 접근할 수 없으면 가이드를 영어로 되돌립니다.

<a id="notifications"></a>

### Notifications

Marinara는 알림에 기본 내장 소리를 재생합니다. 직접 고른 소리를 쓰려면 다음 단계를 따르세요.

1. **Settings** → **General** → **Notifications**를 여세요.
2. **Reply sound**(답변 소리)에 파일을 업로드하세요. MP3, WAV, OGG, M4A, MP4, WebM 형식으로 최대 10MB까지 지원합니다.

이 소리는 이 서버에 연결된 모든 기기에서 재생됩니다. 미리 듣기, 교체, 제거를 할 수 있습니다. 파일을 읽을 수 없으면 Marinara는 기본 내장 소리를 재생합니다. 이 파일은 백업과 프로필 내보내기에 포함됩니다.

**System notifications**(시스템 알림)에서 **Automatic Conversation replies**(Conversation 자동 답변)와 **Generation completions**(생성 완료) 각각에 **Browser**(브라우저) 또는 **Android**를 선택하세요. Marinara를 사용하는 동안에도 알림을 받으려면 **Show notifications when Marinara is focused**(Marinara에 포커스가 있을 때도 알림 표시)를 켜세요. 브라우저와 Android 알림에는 메시지 본문이 표시되지 않습니다.

휴대폰의 Marinara Engine 앱에서는 두 종류 모두 **This app**(이 앱) 아래에 있습니다. 앱이 화면에 없는 동안에만 알림이 표시됩니다. 처음 켤 때 앱이 알림을 보내도 되는지 휴대폰이 묻습니다.

<a id="get-notifications-on-your-phone-while-marinara-is-closed"></a>

#### Marinara를 닫아 둔 동안 휴대폰으로 알림 받기

**Push notifications (ntfy)**(푸시 알림, ntfy)는 Marinara 탭을 모두 닫고 Android 앱까지 닫아 둔 상태에서도 휴대폰에 도착합니다. 이 알림은 Marinara 서버가 ntfy를 통해 보냅니다. ntfy는 Android와 iPhone용 앱이 있는 무료 알림 서비스입니다.

시작하기 전에 휴대폰에 ntfy 앱을 설치하세요. 서버를 실행하는 컴퓨터에서 Marinara를 열거나, 이 기기에 관리자 시크릿을 저장해 두어야 합니다. [원격 접근](../REMOTE_ACCESS.md)을 참고하세요.

1. **Settings → General → Notifications**를 열고 **Send push notifications**(푸시 알림 전송)를 켜세요. Marinara가 알림이 전달될 비공개 채널인 **Topic**(주제)을 무작위로 만듭니다.
2. 휴대폰에서 **Open in ntfy**(ntfy에서 열기)를 클릭하거나, **Copy**(복사)를 클릭한 다음 ntfy 앱에서 그 주제를 구독하세요.
3. **Send test notification**(테스트 알림 전송)을 클릭하세요. 휴대폰에 "Marinara test notification" 알림이 표시됩니다.

어떤 메시지에 알림을 받을지는 다음 스위치 두 개로 고릅니다.

- **Messages characters send on their own**(캐릭터가 스스로 보내는 메시지): 직접 입력하지 않아도 캐릭터가 쓰는 Conversation 메시지입니다. Marinara를 열어 둔 기기가 하나도 없을 때도 서버가 이 메시지를 씁니다.
- **Replies that finish after I close Marinara**(Marinara를 닫은 뒤에 끝난 응답): 응답이 저장되기 전에 Marinara를 닫거나 페이지를 떠났을 때만 알림이 옵니다. Marinara가 열려 있을 때는 Marinara 자체 알림이 그 응답을 알려 줍니다.

알림에는 누가 썼는지와 "Open Marinara to read it." 문구가 표시됩니다. **Show a message preview**(메시지 미리보기 표시)를 켜면 이 문구 대신 응답의 앞부분을 최대 200자까지 보냅니다. 알림을 탭하면 **Marinara address**(Marinara 주소)으로 그 채팅이 열립니다. 이 주소는 알림을 켤 때 사용한 주소입니다. 휴대폰에서 다른 주소로 Marinara에 접속한다면 이 주소를 바꾸세요.

> **참고:** `ntfy.sh`를 쓰면 알림 제목과 미리보기가 공개 서버를 거치므로, 주제를 아는 사람은 누구나 읽을 수 있습니다. 다른 사람이 주제를 알게 되었다면 **New topic**(새 주제)을 클릭하세요. 모든 것을 내 기기 안에서만 처리하려면 ntfy 서버를 직접 운영하고 그 주소를 **ntfy server**(ntfy 서버)에 입력하세요. 로컬 네트워크에 있는 서버도 쓸 수 있습니다.

테스트가 실패하면 Marinara가 그 이유를 알려 주는 메시지를 표시합니다. 가장 흔한 원인은 Marinara 서버가 접속할 수 없는 **ntfy server** 주소입니다.

<a id="input-and-editing"></a>

### Input and Editing

**Settings** → **General** → **Input & editing**의 설정은 다음과 같습니다.

| 설정 | 하는 일 |
| --- | --- |
| **Send on Enter** | Enter를 눌렀을 때 메시지를 보낼 모드를 고릅니다. |
| **Use drafts to guide replies** | 답변을 다시 생성하거나 캐릭터에게 답변을 요청할 때 초안을 지침으로 사용합니다. |
| **Keep guidance after regenerating**(재생성 후 지침 유지) | 지침을 적용한 재생성 뒤에도 방향을 메시지 입력란에 남겨 둡니다. 기본값은 켜짐입니다. |
| **Add CYOA choices to draft**(초안에 CYOA 선택지 추가) | 클릭한 선택지를 메시지 입력란에 넣어 먼저 고칠 수 있게 합니다. |
| **Quick replies** | 전송 버튼 옆에 초안 작업 버튼을 추가합니다. [지침 기반 생성과 Impersonate](../chats/guided-and-impersonate.md)를 참고하세요. |
| **Speech-to-text**(음성-텍스트 변환) | 채팅 입력란에 마이크 버튼을 표시합니다. |
| **Intuitive swipe navigation**(직관적인 스와이프 탐색) | 화살표 키나 터치 스와이프로 스와이프(메시지 하나에 남겨 둔 여러 답변) 사이를 오갑니다. |
| **Reroll past the newest swipe**(최신 스와이프 이후 다시 생성) | 가장 새로운 스와이프에서 한 번 더 스와이프하면 새 응답을 만듭니다. |
| **Up arrow edits last message**(위쪽 화살표로 마지막 메시지 편집) | 입력란이 비어 있을 때 Up Arrow를 누르면 내 메시지든 캐릭터의 메시지든 가장 최근 메시지를 편집합니다. |
| **Double-click edits messages in Roleplay**(더블 클릭으로 메시지 편집) | Roleplay 메시지를 더블 클릭하면 편집합니다. |

**Responses** 섹션에는 **Stream responses**(스트리밍 활성화), **Streaming speed**(스트리밍 속도), **Trim incomplete sentences from the response**(응답에서 완성되지 않은 문장 제거), **Add a new line before /continue text**(/continue 텍스트 앞에 새 줄 추가)(기본값은 켜짐), **Messages per page**가 있습니다. [메시지 보내기와 스트리밍](../chats/sending-and-streaming.md)을 참고하세요. 메시지 조작은 [메시지 조작](../chats/messages.md)을 참고하세요.

<a id="text-rules"></a>

### Text rules

<a id="bold-dialogue-in-quotes"></a>
<a id="convert-latex-symbols"></a>

**Bold dialogue in quotes**(따옴표 안의 대사를 굵게 표시), **Quote style**(따옴표 스타일), **Convert LaTeX symbols**(LaTeX 기호 변환)는 **Settings → Appearance → Text & scale**에 있습니다. [화면 크기와 채팅 글꼴 크기](../appearance/appearance-settings.md#display-size-and-chat-font-size)를 참고하세요.

<a id="automatically-load-external-images"></a>

### 외부 이미지 자동으로 불러오기

이 스위치는 **Settings → General → App behavior**에 있습니다. 이 설정을 끄면 메시지, 인사말, 카드 미리보기에 있는 다른 웹사이트의 이미지 대신 그 웹사이트 이름과 **Load image**(이미지 불러오기) 버튼이 표시됩니다. 그래서 메시지가 자동으로 다른 사이트에 접속하지 못합니다. **Load image**를 선택하면 그 이미지가 표시되며, Marinara는 이 선택을 모든 기기에서 기억합니다. 모든 이미지를 바로 표시하려면 이 설정을 켜세요. 갤러리 그림, 아바타, 스프라이트처럼 Marinara에 저장된 이미지는 항상 표시됩니다.

<a id="the-advanced-tab"></a>

## Advanced 탭

섹션은 다음 순서로 표시됩니다. 일부는 앱에서만 또는 컴퓨터에서만 표시됩니다.

| 섹션 | 포함된 내용 | 자세히 보기 |
| --- | --- | --- |
| **Engine in this app**(이 앱의 Engine) | 휴대폰 앱에서 열 Engine을 휴대폰의 Engine과 다른 기기의 Engine 중에서 고릅니다. 휴대폰 앱에만 있습니다. | [Android 앱](../installation/android-app.md#switch-between-your-phone-and-another-device), [iPhone 및 iPad 앱](../installation/iphone-app.md#switch-between-your-iphone-and-another-device) |
| **Access**(접근) | 다른 기기에서 Marinara를 열 수 있게 하는 로그인입니다. Marinara가 휴대폰 자체에서 실행되는 동안에는 표시되지 않습니다. | [원격 접근](../REMOTE_ACCESS.md) |
| **Multiplayer**(멀티플레이어) | 공유 세션 호스팅과 참가입니다. Marinara가 휴대폰 자체에서 실행되는 동안에는 표시되지 않습니다. | [멀티플레이어](multiplayer.md) |
| **Features**(기능) | 선택적인 서버 동작입니다. 기본값은 모두 꺼짐입니다. | [기능 스위치](features.md) |
| **Server & updates**(서버 및 업데이트) | 관리자 접근, 서버 재시작, 업데이트, **Refresh app**(앱 새로고침)입니다. Marinara가 휴대폰 자체에서 실행되는 동안에는 이 섹션이 **App version**(앱 버전)입니다. | [Marinara Engine 업데이트](../UPGRADING.md) 및 [관리자 접근](../REMOTE_ACCESS.md#admin-access-and-privileged-actions) |
| **Source mode**(소스 모드) | 소스 코드 사본으로 데스크톱 앱을 실행합니다. 데스크톱 앱 창에만 있습니다. | [데스크톱 앱](../installation/desktop-app.md#turn-on-source-mode) |
| **Debug & support**(디버그 및 지원) | 지원 진단 정보, 디버그 로그, 서버 콘솔입니다. | [디버그 및 지원](#debug-and-support) |
| **Background requests**(백그라운드 요청) | Marinara가 휴대폰 자체에서 실행될 때 공지와 백그라운드 모델 목록 새로고침을 끕니다. | [Marinara 공지](../CONFIGURATION.md#marinara-notices) |
| **Custom script tools** | Marinara가 휴대폰 자체에서 실행될 때 사용자 지정 도구가 스크립트를 실행하도록 허용합니다. | [권한이 필요한 API](../CONFIGURATION.md#privileged-apis-admin_secret) |
| **Request timeouts** | 텍스트, 에이전트, 미디어가 느린 백엔드를 기다리는 시간입니다. | [타임아웃](../CONFIGURATION.md#timeouts) |
| **Model request parameters** | Top A나 시드처럼 재사용할 수 있는 추가 요청 필드입니다. | [생성 매개변수](../prompts/generation-parameters.md) |
| **Message tools**(메시지 도구) | 메시지 표시와 내보내기 스위치입니다. | [Message tools](#message-tools) |
| **Danger zone**(위험 구역) | 데이터 삭제, 사용자 지정 에이전트와 확장 가져오기를 허용하는 스위치입니다. | [데이터 지우기와 초기화](../data/clearing-data.md) |

<a id="message-tools"></a>

### Message tools

이 스위치들은 **Settings** → **Advanced** → **Message tools**에 있습니다. **Show context usage**(컨텍스트 사용량 표시)와 **Show when older messages were left out**("전송되지 않은 이전 메시지" 안내 표시)를 제외하면 모두 기본값이 꺼짐입니다.

| 스위치 | 하는 일 |
| --- | --- |
| **Show message timestamps**(타임스탬프 표시) | Conversation과 Classic Roleplay에서 메시지 시간을 표시합니다. 함께 묶인 메시지는 시간이 한 번만 표시됩니다. |
| **Show characters in persona pickers**(페르소나 선택기에서 캐릭터 표시) | 페르소나 선택기에 캐릭터를 나열하므로, 캐릭터 중 하나로 플레이할 수 있습니다. |
| **Show model name on messages**(메시지에 모델 이름 표시) | 각 응답을 쓴 모델을 표시합니다. |
| **Show token usage on messages**(메시지에 토큰 사용량 표시) | 메시지별 프롬프트와 응답의 토큰 수를 표시합니다. |
| **Show context usage** | 마지막으로 측정한 요청에서 컨텍스트 창이 얼마나 찼는지를 연결 전환기와 Game 채팅 설정에 표시합니다. |
| **Show message numbers**(메시지 번호 표시) | 메시지마다 번호를 표시합니다. |
| **Show when older messages were left out** | 이전 메시지가 프롬프트에 다 들어가지 못했을 때 최신 응답 아래에 안내를 표시합니다. 잘리거나 비어 있는 응답에는 여전히 그 응답의 안내가 표시됩니다. |
| **Include reasoning in exports**(내보내기에 추론 포함) | 채팅 내보내기에 모델의 숨겨진 사고 과정을 넣습니다. |
| **Include private notes in exports**(내보내기에 비공개 메모 포함) | JSONL 및 텍스트 내보내기에 비공개 메시지 메모를 넣습니다. 채팅 기록을 공유할 때는 꺼 두세요. |

자세한 내용은 [메시지 조작](../chats/messages.md), [사용자 페르소나](../characters/personas.md), [한 채팅에 쓸 모델 고르기](../connections/connecting-to-a-provider.md#choosing-a-model-for-one-chat), [Peek prompt](../chats/peek-prompt.md), [지침 기반 생성과 Impersonate](../chats/guided-and-impersonate.md), [채팅 내보내기와 가져오기](../chats/export-import.md), [Marinara Engine 문제 해결](../TROUBLESHOOTING.md)을 참고하세요.

<a id="debug-and-support"></a>

### 디버그 및 지원

**Settings → Advanced → Debug & support**(설정 → 고급 → 디버그 및 지원)를 여세요. **Copy support diagnostics**(진단 정보 복사)는 지원 요청에 필요한 정보를 복사합니다. **Debug mode**(디버그 모드)는 모델에 보낸 요청과 받은 답변을 기록합니다. **Show tap timings**(탭 시간 표시)은 이 기기가 탭과 클릭에 얼마나 빨리 반응하는지 측정합니다.

**Open console**(콘솔 열기)을 누르면 최근 서버 로그가 이동할 수 있는 읽기 전용 창에 표시됩니다. 서버를 실행하는 컴퓨터에서 사용하거나 **Server & updates → Admin access**에 관리자 시크릿을 저장하세요. 컴퓨터에서는 팝아웃 버튼으로 콘솔을 별도 창에 열 수 있습니다.

<a id="how-settings-sync-across-devices"></a>

## 설정이 기기 사이에서 동기화되는 방식

Marinara는 대부분의 설정을 서버에 저장합니다. 그래서 어느 브라우저와 기기에서나 같은 설정이 적용됩니다.

1. **Settings**에서 설정을 바꾸세요.
2. 약 1초 뒤에 Marinara가 그 설정을 서버에 저장합니다.
3. 같은 서버를 여는 다른 브라우저가 그 설정을 불러옵니다.

가장 나중에 바꾼 값이 이깁니다. 변경한 직후 두 번째 기기에서 Marinara를 열면, 그 기기의 이전 사본이 방금 바꾼 값을 덮어쓸 수 있습니다. 기기를 옮기기 전에 잠시 기다리세요.

일부 설정은 동기화되지 않습니다. 각 기기에서 다시 설정하세요:

- **Display size**(디스플레이 사이즈)와 **Chat font size**(채팅 폰트 사이즈): **Settings** → **Appearance** → **Text & scale**
- **Pulse accent colors**, **RGB mode**, **Tint menus with the accent color**, **Marinara mouse pointer**: **Settings** → **Appearance** → **App style**
- **Roleplay avatars**(롤플레이 아바타), **Message avatar scale**(메시지 아바타 크기), **Simplify Roleplay effects**(렌더링 효과 간소화): **Settings** → **Appearance** → **Roleplay presentation**
- **Send on Enter**(엔터 키로 전송): **Settings** → **General** → **Input & editing**
- **Debug mode**(디버그 모드): **Settings** → **Advanced** → **Debug & support**

[모양 설정](../appearance/appearance-settings.md)을 참고하세요. 서버에 연결할 수 없으면 앱은 기기에 있는 설정으로 계속 동작하고, 다음에 설정을 바꿀 때 다시 저장을 시도합니다.

## 관련 가이드

- [모양 설정](../appearance/appearance-settings.md)
- [메시지 조작](../chats/messages.md)
- [Marinara가 데이터를 저장하는 위치](../data/where-data-is-stored.md)
- [Marinara Engine 문제 해결](../TROUBLESHOOTING.md)
