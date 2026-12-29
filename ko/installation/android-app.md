# Android 앱 설치 가이드

이 가이드에서는 Marinara Engine Android 앱을 설치하고 사용하는 방법을 설명합니다. 이 앱은 휴대폰이나 태블릿만으로 Marinara를 실행합니다. 컴퓨터도 Termux도 필요 없습니다. 컴퓨터 같은 다른 기기에서 실행 중인 Marinara를 열 수도 있습니다.

<a id="before-you-start"></a>

## 시작하기 전에

- Android 8 이상이 필요합니다.
- 휴대폰 자체에서 Marinara를 실행하려면 **Android System WebView** 버전 124 이상도 필요합니다. 앱 안에 웹 페이지를 표시하는 Android의 구성 요소이며, Google Play에서 업데이트됩니다. 일부 휴대폰에서는 Chrome이 이 역할을 합니다. 어느 쪽을 업데이트해야 하는지는 앱이 알려 줍니다.

이보다 오래된 버전이라도 다른 기기의 Marinara는 앱으로 열 수 있습니다.

<a id="install-the-app"></a>

## 앱 설치하기

1. 휴대폰에서 [Android 앱 다운로드](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk)를 누르세요. 파일 이름은 `marinara-engine-android-app.apk`입니다. APK는 Android 앱 설치 파일입니다.
2. 다운로드한 파일을 열고 Android가 앱을 설치하도록 허용하세요.
3. **Marinara Engine**을 여세요.
4. **Are you 18 or older?**(만 18세 이상인가요?) 아래에서 **Yes**(예)를 누르세요. **No**(아니요)를 누르면 앱이 닫힙니다.
5. 이용 약관의 주요 내용을 읽고 **Accept**(동의)를 누르세요.

앱은 나이를 한 번만 묻습니다. 나중에 약관이 바뀌면 한 번 더 보여 줄 수 있습니다.

> **참고:** 이름에 `-app`이 없는 `marinara-engine-android.apk`는 Termux APK입니다. Android에서 Marinara를 실행하던 이전 방식이며, 이 앱과는 별개의 앱입니다. [Android (Termux) 설치 가이드](android-termux.md)를 참고하세요.

## 휴대폰에서 Marinara 시작하기

1. **Start Marinara Engine**(Marinara Engine 시작)을 누르세요.
2. Marinara 홈 화면이 열릴 때까지 기다리세요.
3. AI 서비스 계정을 추가하세요. [AI 제공자에 연결하기](../connections/connecting-to-a-provider.md)를 참고하세요.

다음부터는 앱을 열면 Marinara가 저절로 시작됩니다.

채팅과 캐릭터는 휴대폰에 저장됩니다. 이 Marinara는 앱에서만 열 수 있으며, 브라우저나 다른 기기에서는 열 수 없습니다.

작동하지 않는 경우:

- **Start Marinara Engine 버튼이 없습니다.** Android System WebView나 Chrome이 너무 오래된 버전입니다. 화면에 표시된 앱을 Google Play에서 업데이트한 다음 Marinara Engine을 다시 여세요.
- **This is taking longer than usual.** 평소보다 오래 걸린다는 뜻입니다. 계속 기다리거나 **Try again**(다시 시도)을 누르세요.

다른 메시지는 [Android 앱 문제](../TROUBLESHOOTING.md#android-app-problems)를 참고하세요.

<a id="connect-to-marinara-on-another-device"></a>

## 다른 기기의 Marinara에 연결하기

시작하기 전에 그 기기가 휴대폰의 접속을 허용하는지, 로그인이 설정되어 있는지 확인하세요. [원격 접근](../REMOTE_ACCESS.md#option-1-login-recommended)을 참고하세요. [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale)을 쓰지 않는다면 두 기기가 같은 네트워크에 있어야 합니다.

1. 시작 화면에서 **Click here to connect to it**(여기를 눌러 연결)을 누르세요. **Connect to your Engine**(내 Engine에 연결) 상자가 열립니다.
2. 다른 기기의 주소를 입력하세요. 예를 들면 `192.168.1.50:7860`입니다.
   또는 **Scan**(스캔)을 누르고, 다른 기기의 **Settings → Advanced → Access**(설정 → 고급 → 접근)에 있는 QR 코드를 휴대폰으로 비추세요. 그러면 앱이 알아서 연결합니다.
3. **Connect**(연결)를 누르세요.
4. Marinara가 로그인을 요구하면 로그인하세요.

Marinara 앞에 있는 [로그인 프록시](../REMOTE_ACCESS.md#login-proxies-forward-auth)는 자체 로그인 페이지를 앱 안에 표시할 수 있지만, Google의 로그인 페이지는 앱 안에서 열리지 않습니다.

**Scan**을 누르면 앱이 카메라 권한을 요청합니다. Android 17 이상에서는 처음에 **Nearby devices**(근처 기기) 권한도 묻습니다. 이 권한이 없으면 앱이 네트워크에 접근할 수 없으므로 허용하세요.

<a id="switch-between-your-phone-and-another-device"></a>

### 휴대폰과 다른 기기 사이에서 전환하기

앱은 마지막으로 사용한 Marinara를 엽니다. 전환하려면 **Settings → Advanced → Engine in this app**(설정 → 고급 → 이 앱의 Engine)으로 이동하세요. Marinara가 휴대폰에서 실행 중이면 **Connect to another device**(다른 기기에 연결)를, 다른 기기에서 실행 중이면 **Switch Engine**(Engine 전환)을 누르세요. 앱 아이콘을 길게 누른 다음 **Change server**(서버 변경)를 눌러도 됩니다.

## 휴대폰에서 다르게 작동하는 기능

Marinara를 휴대폰 자체에서 실행하면 일부 기능은 작동하지 않습니다.

| 휴대폰에서 쓸 수 없는 기능 | 대신 할 수 있는 일 |
| --- | --- |
| **Built-in model**(내장 모델), 로컬 음성 인식, 내장 음성 | 서비스 계정을 쓰세요. |
| Claude, ChatGPT, Grok 구독 | API 키를 쓰세요. 구독을 쓰려면 컴퓨터에서 실행되는 프로그램이 필요합니다. |
| Calls, Noodle, Slurp처럼 휴대폰 버전이 없는 에이전트 | **Agent organizer**에서 확인하세요. 이런 에이전트에는 **No phone version yet**이 표시됩니다. |
| Marinara 안에서 캐릭터 카드와 로어북 다운로드 | 브라우저에서 파일을 다운로드한 다음 [가져오세요](../characters/import-export.md#importing-a-character). |
| 스프라이트 만들기, 배경 제거, 그림 편집 | 컴퓨터에서 하세요. |
| SillyTavern 폴더 전체 가져오기 | 캐릭터, 채팅, 프리셋, 로어북을 하나씩 가져오세요. |
| Professor Mari의 프로그램 파일 작업 | 대신할 방법이 없습니다. 캐릭터, 페르소나, 로어북, 프리셋은 똑같이 만들고 편집할 수 있습니다. |
| 다른 사람이 만든 확장 | 컴퓨터에서 실행하는 Marinara를 쓰세요. 휴대폰에서 Professor Mari가 작성해 준 확장은 실행됩니다. |
| 멀티플레이어, GIF 검색, 별도 창, 서버 설정이 담긴 `.env` 파일 | 컴퓨터에서 실행하는 Marinara를 쓰세요. |

스크립트를 실행하는 사용자 지정 도구는 휴대폰에서도 작동하지만 처음에는 꺼져 있습니다. **Settings → Advanced → Custom script tools**(설정 → 고급 → 사용자 지정 스크립트 도구)에서 **Run custom script tools**(사용자 지정 스크립트 도구 실행)을 켜세요.

앱에서 다른 기기의 Marinara를 열었다면 작업은 그 기기가 합니다. 이때 쓸 수 없는 것은 별도 창뿐입니다.

Marinara를 휴대폰 자체에서 실행할 때는 **Settings → Advanced → Background requests**(설정 → 고급 → 백그라운드 요청)에서 백그라운드 다운로드 두 가지를 끌 수 있습니다. **Marinara notices**(Marinara 공지)는 보안 문제 등을 알리는 [메인테이너의 경고](../CONFIGURATION.md#marinara-notices)를 매시간 다운로드합니다. **Background model list refresh**(백그라운드 모델 목록 새로고침)는 [온라인 서비스의 모델 목록](../CONFIGURATION.md#background-model-list-refresh)을 하루에 한 번 다운로드합니다. 두 번째 항목을 켜거나 끈 다음에는 앱을 닫았다가 다시 여세요.

Marinara를 휴대폰 자체에서 실행할 때는 채팅을 AI 서비스로 보내기 전에 서비스마다 한 번씩 묻습니다. 질문은 예를 들어 서비스 이름이 들어간 **Send your chats to …?**(채팅을 …(으)로 보낼까요?)입니다. 동의하면 **Allow**(허용)를 누르세요. **Not now**(나중에)를 누르면 그 서비스로 아무것도 보내지 않습니다. 답을 바꾸려면 **Connections**(연결)를 열고 계정의 **⋯**을 누른 다음 **Edit account**(계정 편집)를 고르고 **What this phone sends**(이 휴대폰이 보내는 것) 아래를 보세요. 휴대폰이나 집 네트워크에 있는 모델에 대해서는 묻지 않습니다. Google Translate나 DeepL로 메시지를 처음 번역할 때도 같은 질문이 나옵니다. 그 답은 **Chat settings**(채팅 설정)의 **Translation**(번역)에서 바꿀 수 있습니다. [Discord 미러](../integrations/discord-mirror.md)나 사용자 지정 도구의 웹훅처럼 직접 설정한 다른 서비스에는 질문이 나오지 않습니다.

### 앱 아이콘 바꾸기

**Settings → Appearance → App style**을 열고 **App icon**(앱 아이콘)에서 하나를 고르세요. 앱에서 나가고 몇 초 뒤에 홈 화면에 표시됩니다. 이때 앱이 닫히므로 다음에 열면 새로 시작합니다. [App icon](../appearance/appearance-settings.md#app-icon)을 참고하세요.

<a id="leave-the-app-during-a-reply"></a>

### 답변을 쓰는 동안 앱에서 나가기

Marinara가 답변을 쓰는 동안 다른 앱을 쓰거나 휴대폰을 잠가도 됩니다. 답변은 백그라운드에서 끝까지 작성됩니다. 그동안 Android에 **Finishing your reply**(답변을 마무리하는 중) 알림이 표시될 수 있습니다.

답변이 준비되었을 때 알림을 받으려면 다음과 같이 하세요.

1. **Settings → General → Notifications**를 여세요.
2. **System notifications**(시스템 알림)에서 **Generation completions**(생성 완료)를 켜세요. 앱이 알림을 보내도 되는지 Android가 묻습니다.
3. **Allow**(허용)를 누르세요.

알림에는 누가 썼는지와 "Open Marinara to read it." 문구가 표시됩니다. 알림을 누르면 앱이 열립니다. 알림을 허용하지 않았더라도 Android 설정에서 Marinara Engine의 알림을 나중에 허용할 수 있습니다.

앱에서 다른 기기의 Marinara를 열었다면 앱을 떠난 뒤 몇 초 안에 답변이 준비된 경우에만 이 알림이 옵니다. 더 긴 답변에는 [푸시 알림](../settings/settings-overview.md#get-notifications-on-your-phone-while-marinara-is-closed)을 사용하세요.

최근 앱 목록에서 앱을 밀어서 닫지 말고, Android의 활성 앱 목록에서 **Stop**(중지)을 누르지 마세요. 끝나지 않은 답변이 사라집니다. Android 설정에서 앱의 배터리 사용이 **Restricted**(제한됨)로 되어 있을 때도 답변이 끊길 수 있습니다.

<a id="update-the-app"></a>

## 앱 업데이트하기

앱은 새 버전이 있는지 스스로 확인하지 않습니다. 지금 버전을 보려면 **Settings → Advanced → App version**(설정 → 고급 → 앱 버전)을 여세요.

Google Play에서 앱을 설치했다면 Google Play가 앱을 업데이트합니다. GitHub의 파일로 설치했다면 다음과 같이 하세요.

1. [Android 앱 다운로드](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk)를 다시 누르세요. 이 링크로는 항상 최신 릴리스를 받습니다.
2. 다운로드한 파일을 열고 Android가 지금 앱 위에 덮어 설치하도록 허용하세요.

채팅과 설정은 그대로 남습니다.

> **경고:** 업데이트하려고 앱을 제거하지 마세요. 앱을 제거하면 Android가 채팅과 캐릭터도 함께 삭제합니다.

앱에서 다른 기기의 Marinara를 열어 쓴다면 그 기기의 Marinara도 업데이트하세요. [Marinara Engine 업데이트](../UPGRADING.md)를 참고하세요.

<a id="switch-to-a-pre-release-channel"></a>

## 사전 출시 채널로 전환하기

릴리스 채널은 앱이 실행하는 Marinara의 버전입니다. **Latest Stable**은 앱에 포함되어 있습니다. **Staging/UAT** 같은 다른 채널은 아직 테스트 중인 버전입니다. 새 기능을 먼저 받지만 버그가 있을 수 있습니다.

릴리스 채널은 GitHub에서 받은 앱에만 있습니다. Google Play에서 설치한 앱은 Google Play에서 버전을 받으며 **Release Channel**이 없습니다.

1. **Settings → Advanced → App Version**(설정 → 고급 → 서버 및 업데이트)를 열고 **Release Channel**(릴리스 채널)을 찾습니다.
2. 채널을 선택합니다. 아래 줄에 어떤 채널인지 표시됩니다.
3. **Switch channel**(채널 전환)을 탭합니다. 앱이 채널을 다운로드하고 진행 상황을 보여줍니다.
4. **Restart now**(지금 다시 시작)를 탭합니다. Marinara가 새 채널로 다시 시작됩니다.

다운로드에는 인터넷 연결과 여유 저장 공간이 필요합니다. 앱은 다운로드한 것을 사용하기 전에 매번 확인합니다. 채널이 시작 중에 두 번 멈추면 앱은 **Latest Stable**로 돌아가고 **Release Channel**에 이유를 표시합니다. 데이터가 이미 **Latest Stable**이 열 수 없는 형식이라면 앱은 채널에 그대로 남습니다.

채널이 데이터를 현재보다 새로운 저장 형식으로 저장하는 경우, 앱은 먼저 데이터를 앱 전용 저장 공간에 백업합니다. 앱의 **Latest Stable**은 새로운 형식의 데이터를 열지 못할 수 있습니다. 어디서든 복원할 수 있는 사본을 남기려면 전환하기 전에 [백업을 다운로드](#keep-a-copy-of-your-data)하세요.

<a id="update-a-pre-release-channel"></a>

### 사전 출시 채널 업데이트하기

채널에 새 버전이 있으면 Marinara가 시작할 때 물어봅니다. **Download update**(업데이트 다운로드)를 탭하고, 준비되면 **Restart now**를 탭합니다. **Later**(나중에)를 선택하면 다음에 다시 물어봅니다.

채널의 일부 버전은 더 새로운 버전의 앱 자체가 필요합니다. 그러면 **Release Channel**에 먼저 앱을 업데이트하라고 표시됩니다. [앱 업데이트하기](#update-the-app)를 참고하세요.

<a id="go-back-to-latest-stable"></a>

### Latest Stable로 돌아가기

**Release Channel**에서 **Latest Stable**을 선택하고 **Switch channel**, 이어서 **Restart now**를 탭합니다. 데이터의 저장 형식이 앱의 **Latest Stable**이 열 수 있는 형식보다 새롭다면 앱은 되돌리기를 거부합니다. 그 형식을 여는 **Latest Stable**이 앱 업데이트로 나올 때까지 채널에 머무르거나, 전환하기 전의 백업을 복원하세요.

<a id="keep-a-copy-of-your-data"></a>

## 데이터 사본 보관하기

데이터는 다른 앱이 읽을 수 없는 앱 전용 저장 공간에 있습니다. 앱을 제거하거나 **Clear storage**(저장 공간 비우기)를 쓰면 Android가 이 데이터를 삭제합니다. 자동 백업도 같은 저장 공간에 있으므로 함께 삭제됩니다.

1. **Settings → Data → Backup & restore**(설정 → 데이터 → 백업 및 복원)를 여세요.
2. **Download backup**(백업 다운로드)을 누르세요. 앱이 다운로드 폴더에 ZIP 파일을 저장합니다.
3. 그 파일을 다른 기기로 복사하세요.

> **경고:** 백업에는 저장된 API 키와 그 키를 푸는 파일이 들어 있습니다. 절대 남에게 공유하지 마세요.

### 새 휴대폰으로 옮기기

Android 12부터는 휴대폰 사이에서 데이터를 옮기는 Android 자체 기능이 Marinara 데이터도 2 GB까지 함께 옮깁니다. 2 GB를 넘으면 아무것도 옮기지 않으며, 그 사실을 알려 주지도 않습니다. Google 클라우드 백업에는 이 데이터가 절대 들어가지 않습니다. 먼저 백업을 만들고, 새 휴대폰에서 채팅이 보일 때까지 이전 휴대폰을 그대로 두세요.

다른 기기에 있는 Marinara의 주소와 로그인은 옮겨지지 않습니다. 새 휴대폰에서 다시 연결하세요.

<a id="move-your-data-over-from-termux"></a>

## Termux에서 데이터 옮겨 오기

Termux에 있는 데이터는 백업 파일로 앱에 옮깁니다. 두 앱을 휴대폰에 동시에 둘 수 있으므로, 처음부터 다시 하게 되더라도 잃는 것은 없습니다.

시작하기 전에 [앱을 설치](#install-the-app)하고 여유 공간을 확보하세요. 가져올 때는 백업 파일 자체 외에 그 파일 크기의 약 두 배가 더 필요합니다.

1. Termux에서 Marinara를 시작하고, 같은 휴대폰의 Chrome에서 `http://127.0.0.1:7860`을 여세요. `PORT`나 `HOST`를 바꿨거나 인증서(`SSL_CERT`)를 설정했다면, 대신 Termux가 `Local browser URL` 뒤에 출력하는 주소를 여세요. 그 줄이 없으면 `Starting Marinara Engine on` 뒤의 주소를 여세요.
   Termux APK를 쓴다면 APK의 런처에서 **Open in browser**(브라우저에서 열기)를 누른 다음 **Retry connection**(연결 다시 시도)을 누르세요. APK 자체 창에서는 백업을 저장할 수 없으므로 그 창은 쓰지 마세요.
2. Marinara가 답변과 그림을 모두 끝낼 때까지 기다리세요. 그런 다음 **Settings → Data → Backup & restore**를 열고 **Download backup**을 누르세요. Chrome이 다운로드 폴더에 파일을 저장합니다. 파일 이름은 `marinara-backup-` 뒤에 날짜가 붙은 형태입니다.
3. Android 앱을 열고 **Start Marinara Engine**을 누르세요. **Settings → Data → Backup & restore**로 이동해 **Import profile (JSON/ZIP)**(프로필 가져오기 (JSON/ZIP))을 누르고 그 파일을 고르세요. 앱이 찾은 내용을 보여 줍니다. **Import**(가져오기)를 누르고 **Profile import complete with warnings**(경고가 있는 상태로 프로필 가져오기 완료) 메시지가 나올 때까지 기다리세요. 경고에는 꺼진 상태로 옮겨진 항목이 표시됩니다.
4. API 키를 다시 입력하고, 쓰고 싶은 항목을 켜고, 에이전트를 다시 설치하세요.
5. Termux를 제거하면 그 안의 데이터도 사라지므로, 제거하기 전에 모두 옮겨졌는지 확인하세요. 먼저 채팅과 그림을 살펴보세요. 그런 다음 파일 관리 앱에서 백업 파일을 열고 그 안의 `RESTORE.txt`를 읽으세요. Marinara가 읽지 못한 파일이나 폴더가 있으면 이 메모의 끝에 그 이름이 적힌 경고가 있으며, 그 부분은 옮겨지지 않은 것입니다. 빠진 것이 없으면 다운로드 폴더에서 백업 파일을 삭제하거나 안전한 곳으로 옮기세요. 이 파일에는 모든 채팅과 저장된 API 키가 들어 있습니다.

작동하지 않는 경우:

- **앱이 ZIP에 에셋 파일이 빠져 있다고 합니다.** **Cancel**(취소)을 누르고 백업을 새로 만드세요. 앱이 같은 파일을 다시 알리면 Termux의 Marinara가 그 파일을 읽지 못하는 것입니다. 이때는 그대로 가져오세요. 나머지는 옮겨집니다.
- **`Import failed: ENOSPC: no space left on device`.** 휴대폰의 저장 공간이 가득 찼습니다. 앱에 있는 데이터는 전과 같습니다. 공간을 확보한 다음 다시 가져오세요.
- **JSON 파일이 너무 큽니다.** **Export profile**(프로필 내보내기)로 만든 파일을 고른 것입니다. 대신 **Download backup**을 쓰세요.

### 옮겨지는 것

- 캐릭터, 페르소나, 그룹.
- 모든 채팅과 그 메시지, 스와이프, 분기, 요약, 기억.
- 로어북, 프리셋, 설정 프로필, 정규식 스크립트, 에이전트, 게임.
- 갤러리, 배경, 스프라이트, 아바타, 글꼴, 이모지, 스티커, 소리, 지식 소스.
- 설정. 단, 푸시 알림이나 음성 서버의 주소처럼 한 설치에만 속하는 몇 가지는 옮겨지지 않습니다. [목록](../data/backup-and-restore.md#enter-your-keys-again)을 참고하세요.

### 꺼진 상태로 옮겨지는 것

파일은 다른 사람이 만든 것일 수도 있으므로, 가져올 때마다 다음 항목이 꺼집니다. 내용을 확인한 다음 원하는 것을 켜세요.

- **Connections**(연결)에 있는 계정. 각 계정은 열어서 확인하고 저장할 때까지 꺼져 있으며, 기본으로 지정된 계정도 없습니다.
- 스크립트를 실행하거나 웹훅을 호출하는 사용자 지정 도구. 스크립트를 실행하는 도구를 쓰려면 **Settings → Advanced → Custom script tools**에서 **Run custom script tools**도 켜야 합니다. [Script](../extending/custom-tools.md#script)를 참고하세요.
- Professor Mari의 지침.
- 확장. Marinara를 휴대폰에서 실행하는 동안에는 Professor Mari가 작성해 준 확장이라도 켤 수 없습니다. Marinara는 가져온 확장을 모두 다른 사람이 만든 것으로 취급합니다.
- 사용하던 테마.

### 옮겨지지 않는 것

- API 키, 계정에 따로 추가한 헤더의 값, 웹훅 주소, 에이전트의 키.
- 분기와 원래 채팅을 잇는 링크. 분기는 이름과 함께 그대로 있습니다.
- 설치한 에이전트. 에이전트의 데이터는 대부분 옮겨지며, 그 에이전트를 설치하면 다시 나타납니다. Slurp의 데이터는 옮겨지지 않습니다.
- 다운로드한 모델, 예전 백업, 로그.

<a id="report-a-problem"></a>

## 문제 신고하기

앱에는 버그를 신고하는 양식이 있습니다. GitHub나 Discord 계정이 없어도 쓸 수 있습니다.

1. **Settings**(설정)를 열고 맨 아래의 **Report a problem**(문제 신고)을 누르세요. 홈에서는 북마크의 **FAQ** 옆에도 있습니다.
2. 문제의 종류를 고르고 무슨 일이 있었는지 쓰세요. 비밀번호, 키, 개인 정보는 쓰지 마세요. 그림은 보낼 수 없으니 무엇이 보이는지 글로 설명하세요.
3. **Offensive AI reply**(불쾌한 AI 답변)를 고르면 그 답변도 붙여 넣을 수 있습니다. AI 서비스와 열려 있는 채팅의 모델은 앱이 채워 넣습니다.
4. **Check before sending**(보내기 전에 확인)을 누르세요. 신고에 들어가는 내용이 모두 표시됩니다. 바꾸거나 빼고 싶은 것이 있으면 **Go back**(뒤로)을 누르세요.
5. **Send**(전송)를 누르세요.

보내지 못하면 앱이 이유를 알려 주고, 쓴 내용은 그대로 남습니다. **Try again**(다시 시도)을 누르세요.

신고는 Discord의 Marinara 팀에 전달되고 90일 뒤에 삭제됩니다. 연락처가 들어 있지 않아 아무도 답장할 수 없습니다. 답장을 받으려면 다음 주소로 메일을 보내세요: marinara_spaghetti@proton.me

웹사이트를 열 때와 마찬가지로 요청을 보내면 인터넷 주소도 상대에게 보입니다. 앱에서 다른 기기의 Marinara를 열었다면 그 Marinara의 주소도 보입니다.

## 관련 가이드

- [Marinara Engine 설치](../INSTALLATION.md)
- [Marinara Engine 업데이트](../UPGRADING.md)
- [Marinara 백업과 복원](../data/backup-and-restore.md)
- [원격 접근: 로그인과 IP 허용 목록](../REMOTE_ACCESS.md)
