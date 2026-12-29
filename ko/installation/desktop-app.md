# 데스크톱 앱 설치 가이드

이 가이드에서는 Marinara Engine 데스크톱 앱을 설치하고 사용하는 방법을 설명합니다. 데스크톱 앱은 내 컴퓨터에서 Marinara를 실행하고 전용 창에 표시합니다. Windows, macOS, Linux에서 쓸 수 있으며, 이 시스템에 새로 설치한다면 가장 먼저 고를 방법입니다. 브라우저, Node.js, Git은 필요 없습니다.

## 앱 다운로드하기

1. [최신 릴리스](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest)를 여세요.
2. 내 컴퓨터에 맞는 파일을 다운로드하세요. 표의 `<version>` 자리에는 실제 버전 번호가 들어갑니다.

| 내 컴퓨터 | 파일 |
| --- | --- |
| Windows, 64비트 Intel 또는 AMD 프로세서 | `Marinara-Engine-<version>-windows-x64.exe` |
| Apple Silicon을 쓰는 Mac | `Marinara-Engine-<version>-macos-arm64.dmg` |
| Intel 프로세서를 쓰는 Mac | `Marinara-Engine-<version>-macos-x64.dmg` |
| Ubuntu, Debian 등 `.deb` 파일을 쓰는 Linux, 64비트 Intel 또는 AMD 프로세서 | `Marinara-Engine-<version>-linux-x64.deb` |
| 그 밖의 Linux, 64비트 Intel 또는 AMD 프로세서 | `Marinara-Engine-<version>-linux-x64.AppImage` |

`Marinara-Engine-Installer-<version>.exe`는 다른 파일입니다. 이전 방식인 [Windows 설치 프로그램](windows.md)입니다.

릴리스에 내 컴퓨터에 맞는 파일이 없다면 [Windows 가이드](windows.md), [macOS와 Linux 가이드](macos-linux.md), [컨테이너](containers.md) 중 하나로 Marinara를 설치하세요. ARM 프로세서용 파일은 Mac용만 있습니다.

## 앱 설치하기

### Windows

1. 다운로드한 `.exe` 파일을 여세요. 지금 쓰는 Windows 계정에 앱이 설치됩니다. 설치하면서 아무것도 묻지 않으며, 관리자 권한도 필요 없습니다.
2. 시작 메뉴나 바탕 화면 바로 가기에서 **Marinara Engine**을 여세요.

바탕 화면 바로 가기는 이전 [Windows 설치 프로그램](windows.md)이 만든 것과 이름이 같습니다. 앱을 설치하고 나면 바탕 화면의 **Marinara Engine** 바로 가기는 앱을 엽니다. 이전 설치는 그 폴더에 있는 `start.bat`으로 계속 시작할 수 있습니다. 이전 설치를 제거하면 이 바탕 화면 바로 가기도 사라집니다. 앱의 시작 메뉴 항목은 남으며, 거기에서 바로 가기를 새로 만들 수 있습니다.

### macOS

1. 다운로드한 `.dmg` 파일을 여세요. 앱과 응용 프로그램 폴더가 있는 창이 나타납니다.
2. 앱을 응용 프로그램 폴더로 끌어다 놓으세요.
3. 응용 프로그램 폴더에서 **Marinara Engine**을 여세요.

### Linux(.deb 파일)

1. 다운로드한 파일이 있는 폴더에서 터미널을 여세요. 터미널은 명령을 입력하는 창입니다.
2. 파일을 설치하세요.

   ```bash
   sudo apt-get install ./Marinara-Engine-*-linux-x64.deb
   ```

3. 응용 프로그램 메뉴에서 **Marinara Engine**을 열거나 `marinara-engine`을 실행하세요.

### Linux(AppImage)

AppImage는 앱 전체가 들어 있는 파일 하나입니다. 시스템에는 아무것도 설치되지 않습니다.

1. 파일을 계속 둘 수 있는 폴더로 옮기세요. 앱은 쓰기가 가능한 폴더에 있을 때만 스스로 업데이트하며, 업데이트해도 파일 이름은 그대로입니다.
2. 그 폴더에서 터미널을 여세요.
3. 파일을 실행 가능하게 만든 다음 시작하세요.

   ```bash
   chmod +x Marinara-Engine-*-linux-x64.AppImage
   ./Marinara-Engine-*-linux-x64.AppImage
   ```

> **경고:** Ubuntu 24.04에서는 `.deb` 파일을 쓰세요. 이 버전에서 AppImage는 샌드박스 없이 시작됩니다. 샌드박스는 앱 창에 표시되는 페이지를 컴퓨터의 나머지 부분과 분리해 주는 보호 기능입니다.

## 앱 처음 시작하기

앱을 처음 시작하면 질문이 하나 나옵니다. **Do you already use Marinara Engine on this computer?**(이 컴퓨터에서 이미 Marinara Engine을 사용하고 있나요?)

- **Start fresh**(새로 시작)를 고르면 비어 있는 새 Marinara가 열립니다.
- **Bring my data**(내 데이터 가져오기)를 고르면 이미 쓰고 있는 설치에서 캐릭터, 채팅, 연결, 설정을 복사합니다. 단계는 아래에서 설명합니다.

앱은 자체 데이터가 아직 없을 때만 이 질문을 합니다. 데이터를 나중에 옮기거나 다른 컴퓨터에서 옮기려면, 데이터가 있는 Marinara에서 **Download backup**(백업 다운로드)을 쓴 다음 이 앱에서 **Import profile**(프로필 가져오기)을 쓰세요. [Marinara 백업과 복원](../data/backup-and-restore.md)을 참고하세요.

<a id="bring-your-data-from-an-earlier-install"></a>

### 이전 설치에서 데이터 가져오기

앱은 데이터를 복사합니다. 이전 설치에 있는 것을 바꾸거나 옮기거나 지우는 일은 없습니다.

시작하기 전에 이전 Marinara를 종료하세요. 저장하는 중에 만든 사본은 손상될 수 있습니다.

1. **Bring my data**를 클릭하세요.
2. Marinara를 설치한 폴더를 고르세요. `start.bat`이나 `start.sh`가 있는 폴더입니다. 그 설치의 데이터 폴더를 골라도 됩니다. Windows에서는 Windows 설치 프로그램으로 설치한 폴더가 있으면 폴더를 고르는 창이 그 위치에서 열립니다.
3. 폴더와 크기를 확인한 다음 **Copy**(복사)를 클릭하세요. 진행률을 보여 주는 창이 열립니다. 복사를 멈추려면 **Cancel**(취소)을 클릭하세요.
4. **Your data is in the app**(데이터를 앱으로 가져왔습니다) 메시지가 나타날 때까지 기다리세요.
5. 채팅과 캐릭터를 살펴보세요. 빠진 것이 없으면 이전 설치를 지워도 됩니다.

알아 둘 점은 다음과 같습니다.

- 앱의 데이터가 있는 디스크에는 사본이 들어갈 공간에 더해, 사본 크기의 10분의 1과 512 MiB 중 더 큰 쪽만큼 여유 공간이 필요합니다.
- 이전 설치에 암호화 키가 있으면 저장된 API 키를 계속 쓸 수 있습니다. 앱이 키를 찾지 못했다고 하면 API 키를 다시 입력하세요.
- 이전 설치의 `.env` 파일에 있는 설정도 함께 가져오므로 Marinara는 전과 같은 포트를 씁니다. 그래서 이전 설치와 앱을 동시에 실행할 수는 없습니다.
- **Your data is in the app** 메시지에 이전 설치의 파일을 아직 쓰는 설정이 표시되면 그 파일은 남겨 두세요.

복사하지 못했다면 이전 Marinara를 종료하거나 공간을 확보하는 등 무엇을 해야 하는지 메시지에 표시됩니다. 취소하거나 실패한 복사는 아무것도 남기지 않으며, 앱은 같은 질문을 다시 합니다.

## 창 닫기와 앱 종료하기

- **Windows와 macOS에서는** 창을 닫아도 Marinara가 계속 실행됩니다. 처음 창을 닫을 때 앱이 이 점을 알려 줍니다.
- **Linux에서는** 창을 닫으면 앱이 종료됩니다. 트레이 아이콘을 표시하지 않는 Linux 데스크톱이 있기 때문입니다.

이 동작을 바꾸려면 트레이 아이콘 메뉴의 **Keep running when the window is closed**(창을 닫아도 계속 실행)를 쓰세요. Marinara를 멈추려면 같은 메뉴에서 **Quit Marinara Engine**(Marinara Engine 종료)을 고르세요.

<a id="use-the-tray-icon"></a>

## 트레이 아이콘 사용하기

앱이 실행되는 동안 앱 아이콘이 Windows에서는 작업 표시줄의 알림 영역에, macOS에서는 메뉴 막대에, Linux에서는 시스템 트레이에 표시됩니다. Windows에서는 화살표 안에 숨겨져 있을 수 있습니다.

- **Windows:** 아이콘을 클릭하면 창이 열립니다. 메뉴를 열려면 마우스 오른쪽 버튼으로 클릭하세요.
- **macOS:** 아이콘을 클릭하면 메뉴가 열립니다. 창은 Dock 아이콘으로 여세요.
- **Linux:** 클릭하면 메뉴나 창이 열립니다. 어느 쪽이 열리는지는 데스크톱 환경에 따라 다릅니다.

| 메뉴 항목 | 하는 일 |
| --- | --- |
| **Open Marinara Engine**(Marinara Engine 열기) | 창을 표시합니다. |
| **Open in browser**(브라우저에서 열기) | 브라우저에서 Marinara를 엽니다. |
| **Update to Marinara Engine**(Marinara Engine 업데이트)과 버전 번호 | 새 버전을 설치합니다. 새 버전이 있을 때만 표시됩니다. |
| **Check for updates now**(지금 업데이트 확인) | 새 버전이 있는지 바로 확인합니다. |
| **Check for updates automatically**(업데이트 자동 확인) | 자동 확인을 켜거나 끕니다. |
| **Keep running when the window is closed** | 창을 닫아도 Marinara를 백그라운드에서 계속 실행합니다. Windows와 macOS에서는 기본값이 켜짐입니다. |
| **Hardware acceleration**(하드웨어 가속) | 그래픽 카드를 써서 창을 그립니다. 기본값은 켜짐입니다. 바꾼 설정은 앱을 다시 시작해야 적용되며, 앱이 다시 시작할지 묻습니다. |
| **Move data folder…**(데이터 폴더 이동…) | 데이터를 다른 폴더나 드라이브로 옮깁니다. |
| **Quit Marinara Engine** | Marinara를 멈춥니다. |

이 컴퓨터에서 모델을 실행한다면 **Hardware acceleration**을 꺼서 그래픽 카드의 메모리를 모델에 남겨 두세요. 그러면 프로세서가 창을 그리므로, 앱이 [**Reduce motion and effects**](../appearance/appearance-settings.md#other-app-style-controls)(앰비언트 애니메이션 및 효과 줄이기)도 켭니다. 이 Marinara를 여는 다른 기기도 이 설정을 함께 씁니다.

효과를 유지하려면 **Settings → Appearance → App style**(설정 → 모양 → 앱 스타일)에서 **Reduce motion and effects**를 끄세요. 앱은 다음에 **Hardware acceleration**을 끌 때만 이 설정을 다시 켭니다. **Hardware acceleration**을 다시 켜면 효과도 돌아옵니다. 단, 설정을 직접 바꾼 경우에는 그대로 둡니다.

Linux 데스크톱에 아이콘이 보이지 않는다면 앱을 한 번 더 시작하세요. 그러면 창이 다시 나타납니다. 종료하려면 <kbd>Ctrl</kbd>+<kbd>Q</kbd>를 누르세요.

앱 아이콘을 바꾸려면 **Settings → Appearance → App style**의 [**App icon**](../appearance/appearance-settings.md#app-icon)(앱 아이콘)을 쓰세요. macOS 메뉴 막대의 아이콘은 바뀌지 않습니다.

메뉴와 앱 자체 메시지는 **Settings → General → App behavior → Language**(설정 → 일반 → 앱 동작 → 언어)에서 고른 언어로 표시됩니다.

<a id="update-the-app"></a>

## 앱 업데이트하기

앱은 시작할 때 새 버전이 있는지 확인합니다. 앱을 계속 켜 두고 있다면 트레이 아이콘 메뉴의 **Check for updates now**로 바로 확인할 수 있습니다. 앱은 동의하기 전에는 아무것도 다운로드하지 않으며, 업데이트해도 데이터 폴더는 건드리지 않습니다.

1. 새 버전이 있다고 앱이 알려 주면 **Install and restart**(설치하고 재시작)를 클릭하세요. **Later**(나중에)를 고르면 새 버전은 트레이 아이콘 메뉴에 남아 있습니다.
2. 앱이 새 버전을 다운로드하는 동안 기다리세요. 그동안 Marinara는 계속 실행됩니다. 그다음 Marinara가 멈췄다가 새 버전으로 다시 시작합니다. 이때 작성 중이던 답변은 중간에 끊깁니다.

자동 확인을 멈추려면 트레이 아이콘 메뉴에서 **Check for updates automatically**를 끄세요. 그러면 앱은 **Check for updates now**를 고를 때만 확인합니다.

`.deb`로 설치한 앱과 쓰기가 불가능한 폴더에 있는 AppImage는 스스로를 새 버전으로 바꿀 수 없습니다. 이때 앱에는 **Open the download page**(다운로드 페이지 열기)가 표시됩니다. 새 버전을 다운로드하고 Marinara를 종료한 다음, 지금 버전 위에 덮어 설치하세요.

<a id="switch-to-a-pre-release-channel"></a>

## 프리릴리스 채널로 바꾸기

앱에는 최신 릴리스인 **Latest stable**이 들어 있습니다. **Staging/UAT** 같은 프리릴리스 브랜치로 바꾸면 새 기능을 출시 전에 써 볼 수 있습니다. 프리릴리스 빌드는 완성되지 않았을 수 있습니다.

1. **Settings → Advanced → Server & updates**(설정 → 고급 → 서버 및 업데이트)를 열고 **Release channel**(릴리스 채널)을 찾습니다.
2. 채널을 고릅니다. 아래 줄에 그 채널이 무엇인지 나옵니다.
3. **Switch channel**(채널 바꾸기)을 클릭한 다음, 앱의 질문에서 **Accept**(수락)를 클릭합니다.
4. **Restart now**(지금 다시 시작)를 클릭합니다. 다음에 앱을 시작할 때 바꾸려면 **Later**(나중에)를 클릭합니다.

새 채널로 처음 시작할 때는 10분 이상 걸립니다. 앱이 GitHub에서 브랜치를 내려받고 모든 파일을 확인한 다음, 진행 상황을 보여 주는 창에서 설치하고 빌드합니다. 그 뒤 Marinara가 그 채널로 시작하고, 트레이 아이콘 메뉴에 **Channel:**(채널)과 채널 이름이 표시됩니다.

채널이 지금 데이터보다 새로운 저장 형식으로 데이터를 저장하면, 앱은 먼저 데이터 폴더 안의 `storage-backups` 폴더에 데이터를 복사하고 위치를 알려 줍니다. 이전 버전은 새 형식의 데이터를 열 수 없으므로, 그 채널을 계속 쓰기로 확실히 정할 때까지 이 사본을 보관하세요.

<a id="update-a-pre-release-channel"></a>

### 프리릴리스 채널 업데이트하기

앱은 시작할 때마다 채널의 브랜치에 새 버전이 있는지 확인하고, 업데이트하기 전에 묻습니다. 채널 확인은 앱 자체가 최신 상태일 때만 합니다. **Update**(업데이트)를 클릭하면 Marinara가 계속 실행되는 동안 새 버전을 빌드합니다. 빌드가 끝나면 Marinara가 다시 시작됩니다. **Later**를 고르면 다음 새 버전이 나왔을 때, 또는 트레이 아이콘 메뉴에서 **Check for updates now**를 골랐을 때 다시 묻습니다.

<a id="go-back-to-latest-stable"></a>

### Latest stable로 돌아가기

**Release channel**에서 **Latest stable**을 고르고 **Switch channel**을 클릭한 다음 앱을 다시 시작합니다. 다음에 시작할 때 앱이 채널의 파일을 지웁니다.

채널이 이미 데이터를 새로운 저장 형식으로 저장했다면, Latest stable은 그 데이터를 열 수 없으므로 앱이 되돌아가기를 거부합니다. Latest stable이 따라잡을 때까지 그 채널에 머물거나, `storage-backups`의 사본을 복원하세요.

채널의 빌드가 실패하거나 시작되지 않으면, Marinara는 그번 시작에는 Latest stable로 실행하고 이유를 알려 준 다음 다음 시작 때 다시 시도합니다. 채널과 [소스 모드](#let-professor-mari-change-marinaras-own-code)는 동시에 켤 수 없습니다. 채널로 바꾸면 소스 모드가 꺼집니다.

<a id="find-your-data-and-settings"></a>

## 데이터와 설정 찾기

캐릭터, 채팅, 파일은 모두 폴더 하나에 있습니다. 이 폴더가 데이터 폴더입니다.

| 시스템 | 데이터 폴더(옮기지 않은 경우) |
| --- | --- |
| Windows | `%APPDATA%\Marinara Engine\data` |
| macOS | `~/Library/Application Support/Marinara Engine/data` |
| Linux | `~/.config/Marinara Engine/data` |

이 폴더에는 다음 두 가지도 있습니다.

- `.env`: 서버 설정이 담긴 텍스트 파일입니다. [서버 설정 참고 문서](../CONFIGURATION.md)를 참고하세요.
- `logs/server.log`: 오류 메시지가 가리키는 로그 파일입니다.

옮긴 폴더의 위치를 잊었다면 `desktop-settings.json`을 여세요. 이 파일은 데이터 폴더를 옮겨도 시스템의 `Marinara Engine` 폴더에 남아 있습니다. 예를 들어 Windows에서는 `%APPDATA%\Marinara Engine`입니다. `dataDir` 줄에 옮긴 위치가 적혀 있습니다.

다른 폴더에 무엇이 들어 있는지는 [Marinara가 데이터를 저장하는 위치](../data/where-data-is-stored.md)를 참고하세요.

<a id="move-the-data-folder"></a>

### 데이터 폴더 옮기기

데이터를 두 번째 드라이브 같은 다른 위치로 옮길 수 있습니다.

1. 트레이 아이콘 메뉴에서 **Move data folder…** 항목을 고르세요.
2. 빈 폴더를 고르세요. 드라이브나 다른 파일이 들어 있는 폴더를 골라도 됩니다. 그러면 앱이 그 안에 `Marinara Engine Data`라는 새 폴더를 만들겠다고 제안합니다. **Make the folder**(폴더 만들기)를 클릭하세요.
3. 두 폴더를 확인한 다음 **Move**(이동)를 클릭하세요. Marinara가 멈추며, 작성 중이던 답변은 중간에 끊깁니다. 앱이 데이터를 복사하고, 사본에 문제가 없는지 확인한 뒤 새 폴더로 다시 시작합니다.
4. 앱이 **Do you want to remove the old folder?**(이전 폴더를 제거할까요?)라고 묻습니다. 남겨 두려면 **Keep old folder**(이전 폴더 유지)를 클릭하세요. 나중에 직접 지울 수 있습니다.

> **경고:** **Remove old folder**(이전 폴더 제거)를 클릭하면 그 폴더와 그 안에 있는 모든 것이 삭제됩니다.

옮기지 못했거나 도중에 취소하면 앱은 이전 폴더를 계속 씁니다.

`.env`의 `FILE_STORAGE_DIR` 설정으로 채팅, 캐릭터, 설정을 데이터 폴더 밖의 폴더에 보관하고 있다면, 그 폴더는 지금 위치에 그대로 남습니다. 앱은 옮기기 전에 이 점을 알려 줍니다.

Windows에서는 두 번째 드라이브에 만든 새 폴더가 그 위치의 권한을 따릅니다. 이 컴퓨터의 다른 계정이 그 폴더를 읽을 수도 있습니다.

<a id="let-other-devices-connect"></a>

## 다른 기기의 접속 허용하기

데스크톱 앱은 `.env` 파일의 `HOST` 줄에서 다르게 정하지 않는 한 자신이 실행 중인 컴퓨터에만 응답합니다. 반면 이전 설치의 런처는 이 줄이 없어도 Marinara를 네트워크에 엽니다. 그래서 전에는 휴대폰으로 접속할 수 있었더라도 이 단계가 필요할 수 있습니다. 데이터를 가져왔고 그 `.env`에 `HOST` 줄이 있었다면 앱은 그 줄을 씁니다.

1. 데이터 폴더에 있는 `.env` 파일을 텍스트 편집기로 여세요.
2. 다음 줄을 추가하세요. `HOST` 줄이 이미 있다면 그 줄을 바꾸세요. 그런 다음 파일을 저장하세요.

   ```env
   HOST=0.0.0.0
   ```

3. Marinara의 **Settings → Advanced → Server & updates**(설정 → 고급 → 서버 및 업데이트)에서 **Restart server**(서버 재시작)를 클릭하세요.
4. 로그인을 설정하세요. [원격 접근](../REMOTE_ACCESS.md#option-1-login-recommended)을 참고하세요.

그러면 **Settings → Advanced → Access**(설정 → 고급 → 접근)에 휴대폰에서 열 주소와 그 주소의 QR 코드가 표시됩니다. 나머지 단계는 [휴대폰이나 태블릿에서 접속하기](../REMOTE_ACCESS.md#access-from-a-phone-or-tablet)를 참고하세요.

<a id="let-professor-mari-change-marinaras-own-code"></a>

## Professor Mari에게 Marinara 코드 변경 맡기기

소스 모드는 Marinara 자체의 동작을 [Professor Mari](../home/professor-mari.md)가 바꿔 주기를 원하는 사람을 위한 기능입니다. 소스 모드를 켜면 앱은 프로그램을 만드는 바탕이 되는 파일인 소스 코드의 사본에서 Marinara를 실행하고, Professor Mari는 그 사본을 편집할 수 있습니다. 다른 용도로는 필요하지 않습니다. 직접 켜기 전에는 꺼져 있습니다.

시작하기 전에 `desktop-settings.json`이 있는 디스크에 여유 공간이 4 GB 있는지 확인하세요([데이터와 설정 찾기](#find-your-data-and-settings) 참고). 그중 약 2.5 GB는 계속 사용됩니다.

<a id="turn-on-source-mode"></a>

### 소스 모드 켜기

1. 앱 자체 창에서 **Settings → Advanced → Source mode**(설정 → 고급 → 소스 모드)를 여세요. 이 섹션은 브라우저에는 표시되지 않습니다.
2. **Run Marinara Engine from its source**(소스에서 Marinara Engine 실행)를 켜세요. 앱이 **Turn on source mode?**(소스 모드를 켤까요?)라고 묻고 무엇을 다운로드하는지 알려 줍니다.
3. **Accept**(수락)를 클릭하세요. 그 전에는 앱이 아무것도 다운로드하지 않으며, **Decline**(거절)을 클릭하면 아무것도 바뀌지 않습니다.
4. 기다리세요. 앱은 소스 코드를 GitHub에서, 소스 코드에 필요한 라이브러리를 프로그램 라이브러리의 공개 저장소인 npm 레지스트리에서 모두 합쳐 약 650 MB 다운로드합니다. 그런 다음 사본을 빌드합니다. 10분 이상 걸릴 수 있습니다. 그동안 Marinara는 계속 실행되며, 진행률 창의 **Cancel**을 클릭하면 작업이 중단됩니다.
5. 작업이 끝나면 Marinara가 다시 시작되고, 쓰고 있던 답변은 끊깁니다. 그러면 섹션에 **On. Marinara Engine runs from the copy of its source.**(켜짐. Marinara Engine이 소스 사본에서 실행됩니다.)라고 표시됩니다.

캐릭터, 채팅, 설정은 그대로입니다. 두 버전은 같은 데이터 폴더를 씁니다.

제대로 되지 않았다면 앱이 이유를 알려 주고, Marinara는 내장 버전으로 계속 실행됩니다. 멈춘 지점부터 이어서 진행하려면 스위치를 다시 켜세요.

### Professor Mari를 통해 켜기

Professor Mari에게 Marinara 자체 코드의 변경을 부탁하세요. 버튼 색을 바꾸는 일 등이 그 예입니다. 앱은 앱이 실행 중인 컴퓨터에 같은 질문을 표시하고, 그 위에 Professor Mari가 밝힌 이유를 보여 줍니다. **Accept**나 **Decline**을 클릭하세요.

다시 시작된 뒤에 Professor Mari가 스스로 이어서 하지는 않습니다. Marinara가 돌아오면 다시 메시지를 보내세요. **Decline**을 클릭한 뒤에는 Professor Mari가 요청해도 10분 동안 새 질문이 표시되지 않습니다. **Settings**의 스위치는 바로 작동합니다.

### 변경 후 사본 빌드하기

사본의 변경은 앱이 사본을 다시 빌드한 뒤에 적용됩니다. Professor Mari가 무언가를 바꿨을 때는 Professor Mari가 직접 빌드를 시작합니다. 직접 변경한 뒤에는 **Settings → Advanced → Source mode**에서 **Build again**(다시 빌드)을 클릭하세요.

**Settings → Advanced → Source mode**에 사본의 위치가 표시됩니다. `desktop-settings.json` 옆의 `source` 폴더입니다([데이터와 설정 찾기](#find-your-data-and-settings) 참고). 데이터 폴더에 속하지 않으므로 백업에는 들어가지 않습니다.

<a id="if-a-build-fails"></a>

### 빌드가 실패할 때

앱은 무엇이 실패했는지 알려 주고 내장 버전을 실행합니다. 소스 모드는 켜진 채로 남고, 사본에서 삭제되는 것은 없습니다. 바뀐 사본이 시작하자마자 멈출 때도 마찬가지입니다.

- Professor Mari에게 변경을 고쳐 달라고 부탁하세요. Professor Mari는 무엇이 실패했는지 읽을 수 있고 사본에도 계속 접근할 수 있습니다.
- 아니면 사본의 변경을 되돌린 다음 **Build again**을 클릭하세요.

내장 버전이 읽을 수 없는 방식으로 데이터를 저장하게 만드는 변경은 앱이 거부합니다. 이때 Marinara는 전과 같이 계속 실행됩니다.

### 앱 업데이트 시 동작

앱은 평소처럼 업데이트되며, 사본의 변경 사항도 새 버전에 적용됩니다. 소스 모드가 켜져 있으면 업데이트 후 다음 과정이 진행됩니다.

1. Marinara가 내장 버전으로 시작하므로 바로 계속 사용할 수 있습니다.
2. 앱은 새 버전의 소스 코드를 다운로드하고 그 위에 변경 사항을 적용합니다. 진행률 창에 얼마나 진행되었는지 표시됩니다. **Cancel**을 클릭하면 일단 중단됩니다.
3. 새 사본의 빌드가 끝나면 Marinara가 다시 시작되고, 쓰고 있던 답변은 끊깁니다. 그러면 새 사본에서 실행되며, 앱은 이전 사본을 삭제합니다.

이 과정에서 약 150 MB와 이번 버전에 새로 필요한 라이브러리를 다운로드합니다. 여유 공간은 2 GB가 필요합니다. 오프라인이거나 **Cancel**을 클릭하면 앱은 이전 사본을 보관하고 다음에 시작할 때 다시 시도합니다.

소스 모드가 꺼져 있으면 앱은 업데이트 후 아무것도 다운로드하지 않습니다. 소스 모드를 다시 켜면 변경 사항이 새 버전에 적용됩니다.

### 변경 사항이 새 버전과 충돌할 때

사용자나 Professor Mari가 바꾼 줄에 새 버전에서는 다른 텍스트가 있을 수 있습니다. 이때 앱은 해당 파일을 최대 10개까지 알려 주고, 사본의 변경 사항을 하나도 적용하지 않습니다. 데이터 폴더의 `logs/server.log`에는 해당 파일이 모두 나옵니다. Marinara는 내장 버전으로 실행되고, 소스 모드는 꺼지며, 이전 사본은 그대로 남습니다.

1. 이 파일들의 변경 사항을 제외하고 계속하려면 메시지에서 **Accept**를 클릭하세요. 나머지 변경 사항은 모두 적용됩니다. 나중에 하려면 소스 모드를 다시 켜세요. 수락하기 전에 앱이 같은 파일들을 알려 줍니다.
2. Marinara가 새 사본에서 실행되면 Professor Mari에게 빠진 변경 사항을 다시 적용해 달라고 부탁하세요. Professor Mari는 새 사본의 `left-out-changes` 폴더에서 변경 전 파일과 함께 그 변경 사항을 찾을 수 있습니다. **Settings → Advanced → Source mode**에 그 폴더의 위치가 표시됩니다.
3. 더 이상 필요하지 않으면 `left-out-changes` 폴더를 삭제하세요.

앱은 모든 변경 사항이 담긴 이전 사본도 `desktop-settings.json` 옆의 `source` 폴더에 보관합니다. 폴더 이름에는 이전 버전 번호가 들어 있습니다. 이 폴더는 이름이 같고 끝에 `.tools`가 붙은 폴더와 함께 삭제해도 됩니다.

변경 사항이 충돌 없이 새 버전에 적용되더라도 제대로 작동하지 않아 처음에는 새 사본을 빌드하거나 시작하지 못할 수도 있습니다. 이때도 앱은 이전 사본을 보관합니다. [빌드가 실패할 때](#if-a-build-fails)를 참고하세요.

### 소스 모드 끄기

1. **Settings → Advanced → Source mode**에서 **Run Marinara Engine from its source**를 끄세요.
2. **Accept**를 클릭하세요. Marinara가 다시 시작되고 내장 버전을 실행합니다.

사본은 변경된 내용과 함께 디스크에 남아 있고, 소스 모드를 켜면 앱이 다시 사용합니다. 공간을 비우려면 소스 모드를 끈 다음 `source` 폴더를 삭제하세요.

## 소스에서 실행할 때와 다른 점

- **Professor Mari**는 프로그램 파일을 읽거나 바꿀 수 없고, 셸 명령을 실행하거나 라이브러리를 설치할 수도 없습니다. [소스 모드](#let-professor-mari-change-marinaras-own-code)를 켜기 전에는 앱에 Professor Mari가 바꿀 수 있는 프로그램 파일이 없습니다. 캐릭터, 페르소나, 로어북, 프리셋은 똑같이 만들고 편집할 수 있습니다.
- **Claude (Subscription)** 계정에는 바탕이 되는 프로그램인 Claude Code에 로그인되어 있지 않은 동안 **Sign in**(로그인) 버튼이 있습니다. 이 버튼은 앱 자체 창에만 표시되고 브라우저에는 표시되지 않습니다.
- **Claude Code**는 앱에 들어 있지 않습니다. 컴퓨터에 있는 Claude Code가 충분히 새로우면 Marinara는 그것을 씁니다. 그렇지 않으면 계정을 처음 테스트하거나 사용할 때 자체 사본을 다운로드합니다. [Marinara의 Claude Code 다운로드](../connections/subscription-clis.md#when-marinara-downloads-claude-code)를 참고하세요.
- **Intel 프로세서를 쓰는 Mac에서는** Memory recall(기억 회상), 음성 인식, 음성 합성, 아바타의 감정 판독기에 쓰는 작은 로컬 모델이 실행되지 않습니다. 앞의 세 가지는 대신 서비스 계정을 쓸 수 있습니다.
- **Speech-to-text**(음성-텍스트 변환), 즉 채팅 입력란의 마이크 버튼은 앱 창에서 작동하지 않습니다. 트레이 아이콘 메뉴에서 **Open in browser**를 고른 다음, Chrome이나 Safari처럼 이 기능을 지원하는 브라우저에서 음성으로 입력하세요. Mac에서는 앱이 마이크를 전혀 쓸 수 없습니다.
- **맞춤법 검사**는 Windows와 Linux에서 시스템 언어를 따르며, 영어, 프랑스어, 독일어, 힌디어, 한국어, 폴란드어, 포르투갈어, 러시아어, 스페인어에서는 인터넷 연결 없이 작동합니다. 그 밖의 언어는 Linux에서 맞춤법 검사를 쓸 수 없고, Windows에서는 해당 언어가 설치되어 있으면 Windows의 자체 맞춤법 검사를 씁니다. macOS는 자체 맞춤법 검사를 씁니다.
- **마우스 오른쪽 버튼**으로 밑줄이 그어진 단어를 클릭하면 제안된 단어나 **Add to dictionary**(사전에 추가)를 고를 수 있습니다. macOS와 Windows에서는 **Add to dictionary**가 다른 프로그램이 사용하는 시스템 사전에도 단어를 추가합니다. 어느 텍스트 입력란에서든 마우스 오른쪽 버튼으로 클릭하면 **Cut**(잘라내기), **Copy**, **Paste**(붙여넣기)가 나옵니다.
- **업데이트**는 앱이 직접 합니다. **Settings**에는 **Release channel**(릴리스 채널)은 있지만 **Apply update**(업데이트 적용)는 없습니다. [프리릴리스 채널로 바꾸기](#switch-to-a-pre-release-channel)를 참고하세요.

## 앱 제거하기

- **Windows:** **Installed apps**(설치된 앱)에서 **Marinara Engine**을 제거하세요.
- **macOS:** 앱을 종료한 다음 응용 프로그램 폴더에서 삭제하세요.
- **Linux, `.deb` 파일:** `sudo apt-get remove marinara-engine-desktop`을 실행하세요.
- **Linux, AppImage:** 앱을 종료한 다음 파일을 삭제하세요.

데이터는 컴퓨터에 남으므로 나중에 다시 설치하면 앱이 그 데이터를 다시 찾습니다. 데이터도 지우려면 데이터 폴더가 들어 있는 `Marinara Engine` 폴더를 삭제하세요([데이터와 설정 찾기](#find-your-data-and-settings) 참고). 데이터 폴더를 옮겼다면 옮긴 폴더도 삭제하세요. 삭제하기 전에 데이터 폴더의 `.env` 파일에 `FILE_STORAGE_DIR`이 있는지 확인하세요. 컴퓨터의 환경 변수에 이 값을 설정한 적이 있다면 그쪽도 확인하세요. 둘 다 있으면 환경 변수의 값이 [우선합니다](../CONFIGURATION.md#edit-the-env-file). 이 값이 다른 위치의 폴더를 가리킨다면 캐릭터와 채팅은 그 폴더에 있으므로 그 폴더도 삭제하세요.

> **경고:** 이 폴더들을 삭제하면 캐릭터와 채팅도 삭제됩니다. 먼저 [백업을 다운로드](../data/backup-and-restore.md#download-backup)하세요.

Mac에서는 `~/Library/Caches/marinara-engine-desktop-updater` 폴더도 남습니다. 마지막으로 다운로드한 업데이트가 들어 있는 폴더이며, 삭제해도 됩니다.

## 문제가 생겼을 때

[데스크톱 앱 문제](../TROUBLESHOOTING.md#desktop-app-problems)를 참고하세요.

## 관련 가이드

- [Marinara Engine 설치](../INSTALLATION.md)
- [Marinara Engine 업데이트](../UPGRADING.md)
- [원격 접근: 로그인과 IP 허용 목록](../REMOTE_ACCESS.md)
- [Marinara가 데이터를 저장하는 위치](../data/where-data-is-stored.md)
