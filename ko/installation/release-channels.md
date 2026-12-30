# 릴리스 채널

릴리스 채널은 내가 실행하는 Marinara의 버전입니다. 대부분은 **Latest stable**을 그대로 씁니다. 새 기능을 출시 전에 써 보려면 다른 채널로 바꾸고, 언제든 다시 돌아올 수 있습니다.

| 채널 | 브랜치 | 설명 |
| --- | --- | --- |
| **Latest stable** | `main` | 가장 최신 릴리스입니다. 보통은 이것을 고릅니다. |
| **Staging/UAT** | `staging` | 테스트 중인 다음 릴리스입니다. 새 기능이 가장 먼저 들어오고, 버그가 있을 수 있습니다. |
| **ui/kolacheee** | `ui/kolacheee` | 레이아웃과 디자인이 다른 kolacheee의 버전입니다. 매일 **Staging/UAT**의 변경을 받고, 자체 변경도 더해집니다. |

브랜치는 GitHub에 있는 Marinara 코드의 작업 흐름 하나입니다. 채널 목록은 앱을 업데이트하지 않아도 바뀔 수 있습니다.

> **경고:** 프리릴리스 채널은 **Latest stable**이 열 수 없는 새 저장 형식으로 데이터를 저장할 수 있습니다. 바꾸기 전에 **Download backup**(백업 다운로드)으로 백업을 만들어 두세요. [이전 버전으로 되돌리기](../UPGRADING.md#downgrading-to-an-older-version)를 참고하세요.

<a id="which-way-works-on-your-device"></a>

## 기기별로 바꾸는 방법

| 설치 방식 | 바꾸는 방법 |
| --- | --- |
| Windows, macOS, Linux의 데스크톱 앱 | 앱의 **Settings**(설정)에서 바꿉니다. [데스크톱 앱](#desktop-app)을 참고하세요. |
| GitHub에서 받은 Android 앱 | 앱의 **Settings**(설정)에서 바꿉니다. [Android 앱](#android-app)을 참고하세요. |
| Google Play에서 받은 Android 앱 | 바꿀 수 없습니다. Google Play에서 설치한 앱에는 **Release channel**(릴리스 채널)이 없습니다. 채널을 써 보려면 GitHub의 앱을 쓰세요. |
| iPhone 또는 iPad 앱 | 채널마다 있는 TestFlight 링크로 바꿉니다. [iPhone 및 iPad 앱](#iphone-and-ipad-app)을 참고하세요. |
| `start.bat`, `start.sh` 또는 Termux | **Settings**(설정)에서 바꾸거나 명령 두 개로 바꿉니다. [런처 및 소스 설치](#launcher-and-source-installs)를 참고하세요. |
| Docker 또는 Podman | **Latest stable**과 **Staging/UAT**만 됩니다. [Docker 또는 Podman](#docker-or-podman)을 참고하세요. |

<a id="desktop-app"></a>

## 데스크톱 앱

데스크톱 앱에는 **Latest stable**이 들어 있습니다. 채널은 앱 안에서 바꿉니다. 새로 설치한다면 먼저 앱을 설치한 다음 바꾸세요. [데스크톱 앱](desktop-app.md)을 참고하세요.

### ui/kolacheee 또는 Staging/UAT로 바꾸기

1. **Settings → Advanced → Server & updates**(설정 → 고급 → 서버 및 업데이트)를 열고 **Release channel**(릴리스 채널)을 찾습니다.
2. **ui/kolacheee** 또는 **Staging/UAT**를 고릅니다. 아래 줄에 그 채널이 무엇인지 나옵니다.
3. **Switch channel**(채널 바꾸기)을 클릭한 다음, 앱의 질문에서 **Accept**(수락)를 클릭합니다.
4. **Restart now**(지금 다시 시작)를 클릭합니다. 다음에 앱을 시작할 때 바꾸려면 **Later**(나중에)를 클릭합니다.

앱이 GitHub에서 브랜치를 내려받아 빌드하기 때문에, 채널로 처음 시작할 때는 10분 이상 걸립니다. 그 뒤 트레이 아이콘 메뉴에 **Channel:**(채널)과 채널 이름이 표시됩니다.

### Latest stable로 돌아가기

**Release channel**(릴리스 채널)에서 **Latest stable**을 고르고 **Switch channel**(채널 바꾸기)을 클릭한 다음 앱을 다시 시작합니다. **ui/kolacheee**와 **Staging/UAT** 사이를 오갈 때도 같은 방법으로 다른 쪽을 고릅니다.

업데이트, 백업, 빌드가 실패할 때의 일은 [프리릴리스 채널로 바꾸기](desktop-app.md#switch-to-a-pre-release-channel)를 참고하세요.

<a id="android-app"></a>

## Android 앱

릴리스 채널은 GitHub에서 받은 Android 앱에만 있습니다. Google Play에서 받은 앱은 Google Play를 통해 새 버전을 받습니다. GitHub에서 앱을 설치하는 방법은 [Android 앱](android-app.md)을 참고하세요.

### ui/kolacheee 또는 Staging/UAT로 바꾸기

1. **Settings → Advanced → App version**(설정 → 고급 → 앱 버전)을 열고 **Release channel**(릴리스 채널)을 찾습니다.
2. **ui/kolacheee** 또는 **Staging/UAT**를 고릅니다.
3. **Switch channel**(채널 바꾸기)을 탭합니다. 앱이 채널을 내려받으며 진행 상황을 보여 줍니다.
4. **Restart now**(지금 다시 시작)를 탭합니다. Marinara가 새 채널로 다시 시작합니다.

다운로드에는 인터넷 연결과 약간의 여유 저장 공간이 필요합니다.

### Latest stable로 돌아가기

**Release channel**(릴리스 채널)에서 **Latest stable**을 고르고 **Switch channel**(채널 바꾸기)을 탭한 다음 **Restart now**(지금 다시 시작)를 탭합니다.

업데이트와 채널이 시작되지 않을 때의 일은 [프리릴리스 채널로 바꾸기](android-app.md#switch-to-a-pre-release-channel)를 참고하세요.

<a id="iphone-and-ipad-app"></a>

## iPhone 및 iPad 앱

iPhone 앱은 자신의 새 버전을 직접 내려받을 수 없습니다. 그래서 프리릴리스 채널마다 별도의 TestFlight 빌드로 나옵니다. TestFlight는 App Store에 나오기 전의 앱을 테스트하는 Apple의 앱입니다.

### ui/kolacheee 또는 Staging/UAT로 바꾸기

1. App Store에서 **TestFlight**를 설치합니다.
2. iPhone 또는 iPad에서 원하는 채널의 링크를 엽니다: [TestFlight의 ui/kolacheee](https://testflight.apple.com/join/dQFpkG5g) 또는 [TestFlight의 Staging/UAT](https://testflight.apple.com/join/j5NWcw7e).
3. **Accept**(수락)를 탭한 다음 TestFlight에서 **Install**(설치)을 탭합니다. TestFlight 빌드가 지금 있는 앱을 대신하고, 데이터는 그대로 남습니다.

채널은 하나에만 참여하세요. 두 개에 참여하면 TestFlight는 더 새로운 빌드를 설치합니다. 다른 채널로 옮기려면 TestFlight에서 떠날 채널을 열고 **Stop Testing**(테스트 중단)을 탭한 다음 다른 채널의 링크를 엽니다.

어떤 채널을 쓰고 있는지 보려면 **Settings → Advanced → App version**(설정 → 고급 → 앱 버전)을 열고 **Release channel**(릴리스 채널)을 확인합니다.

### Latest stable로 돌아가기

Apple이 승인하면 App Store에서 Marinara Engine을 설치합니다. 그때까지는 TestFlight 채널이 앱을 쓰는 유일한 방법입니다. [프리릴리스 버전 써 보기](iphone-app.md#try-a-pre-release-version)를 참고하세요.

<a id="launcher-and-source-installs"></a>

## 런처 및 소스 설치

`start.bat`, `start.sh`, Termux로 설치했거나 코드에서 직접 설정한 Marinara에 해당합니다. 이런 설치는 브랜치 하나의 Git 복사본입니다. 런처는 시작할 때마다 지금 있는 브랜치에서 업데이트합니다. 단, 그 브랜치가 목록에 있는 채널이어야 합니다.

### 설정에서 바꾸기

1. Marinara를 실행하는 컴퓨터에서 `http://127.0.0.1:7860`을 엽니다.
2. **Settings → Advanced → Server & updates**(설정 → 고급 → 서버 및 업데이트)를 열고 **Release channel**(릴리스 채널)을 찾습니다.
3. **ui/kolacheee**, **Staging/UAT**, **Latest stable** 중 하나를 고릅니다.
4. **Switch to**(다음으로 바꾸기)와 채널 이름이 적힌 버튼을 클릭합니다. 작업하는 동안 버튼에 **Switching…**(바꾸는 중…)이 표시됩니다.
5. "Update applied successfully. Please relaunch the app to use the new version."(업데이트를 적용했습니다. 새 버전을 쓰려면 앱을 다시 시작하세요) 메시지가 나올 때까지 기다립니다. 그러면 Marinara가 멈춥니다. 런처로 다시 시작하세요.

버전 2.5.4 이하에는 **Latest stable**과 **Staging/UAT**만 나옵니다. 이 버전에서는 먼저 **Staging/UAT**로 바꿉니다. 그러면 목록에 **ui/kolacheee**가 나오고, 한 번 더 바꿀 수 있습니다.

이 버튼은 Marinara를 실행하는 컴퓨터에서 쓸 수 있습니다. 다른 기기에서 쓰려면 [Apply update](../UPGRADING.md#apply-update)의 설정이 필요합니다.

### 명령으로 바꾸기

Marinara를 멈춘 다음 Marinara 폴더에서 터미널을 엽니다. Windows에서는 명령 프롬프트, Android에서는 Termux를 씁니다. 명령은 모든 시스템에서 같습니다.

**ui/kolacheee**로 바꾸기:

```bash
git fetch origin +refs/heads/ui/kolacheee:refs/remotes/origin/ui/kolacheee
git checkout -B ui/kolacheee origin/ui/kolacheee
```

**Staging/UAT**로 바꾸기:

```bash
git fetch origin +refs/heads/staging:refs/remotes/origin/staging
git checkout -B staging origin/staging
```

**Latest stable**로 돌아가기:

```bash
git fetch origin +refs/heads/main:refs/remotes/origin/main
git checkout -B main origin/main
```

그다음 평소처럼 런처로 Marinara를 시작합니다(`start.bat`, `./start.sh`, `./start-termux.sh`). 런처가 새 브랜치를 설치하고 빌드한 뒤, 시작할 때마다 그 브랜치를 따라갑니다.

`git checkout`이 로컬 변경이 덮어써진다고 하면, Marinara 폴더의 파일이 바뀐 것입니다. 그 파일의 복사본을 저장하고 `git stash`를 실행한 다음 명령을 다시 실행하세요.

### 처음부터 ui/kolacheee 설치하기

**ui/kolacheee**로 새 복사본을 만들려면, 코드를 내려받을 때 브랜치를 지정합니다.

```bash
git clone --branch ui/kolacheee https://github.com/Pasta-Devs/Marinara-Engine.git
```

그다음 [Windows 설치](windows.md#install-from-source) 또는 [macOS 및 Linux 설치](macos-linux.md)의 나머지 단계를 따릅니다.

<a id="docker-or-podman"></a>

## Docker 또는 Podman

컨테이너 이미지는 **Latest stable**과 **Staging/UAT**에만 있으므로, 컨테이너에서는 **ui/kolacheee**를 실행할 수 없습니다. 이 둘 사이를 바꾸려면 이미지 태그를 바꿉니다. [컨테이너 설치](containers.md)를 참고하세요. **Staging/UAT**에는 따로 볼륨을 주어 안정 버전 데이터를 바꾸지 못하게 하세요.

서버에서 **ui/kolacheee**를 써 보려면 대신 [런처 또는 소스 설치](#launcher-and-source-installs)를 쓰세요.
