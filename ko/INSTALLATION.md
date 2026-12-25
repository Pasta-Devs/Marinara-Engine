# Marinara Engine 설치

Marinara는 내 기기에서 실행됩니다. 아래에서 내 기기에 맞는 가이드를 고르세요.

## 플랫폼 고르기

| 내 기기 | 가이드 |
| --- | --- |
| Windows, macOS 또는 Linux | [데스크톱 앱](installation/desktop-app.md) |
| Android 휴대폰 또는 태블릿 | [Android 앱](installation/android-app.md) |
| Docker 또는 Podman | [컨테이너로 실행하기](installation/containers.md) |
| iPhone 또는 iPad | [iOS / iPadOS](installation/ios-pwa.md) |

## 어떤 방법을 골라야 하나요?

- **Windows, macOS 또는 Linux:** 데스크톱 앱을 쓰세요. 파일 하나만 다운로드하면 Marinara가 전용 창에서 열립니다. 이 컴퓨터에서 이미 Marinara를 쓰고 있다면 앱이 데이터를 복사하겠다고 제안합니다.
- **Android:** Android 앱을 쓰세요. 휴대폰만으로 Marinara를 실행합니다. 다른 기기의 Marinara를 열 수도 있습니다.
- **홈 서버 등 화면이 없는 컴퓨터:** Docker나 Podman을 쓰세요. 컨테이너는 Node.js가 필요 없고 아무것도 빌드하지 않지만, Docker를 먼저 설치해야 합니다.
- **iPhone 또는 iPad:** 이 기기에서는 Marinara 서버를 실행할 수 없습니다. 컴퓨터, 홈 서버 또는 Android 기기에서 실행한 다음 Safari로 여세요. 방법은 iOS 가이드에서 설명합니다.
- **코드를 직접 고치고 싶다면:** 소스에서 실행하세요. 코드를 다운로드해서 내 컴퓨터에서 앱을 빌드한다는 뜻입니다. [Windows에서 런처 없이 설치하기](installation/windows.md#manual-setup-without-the-launcher)나 [macOS와 Linux에서 런처 없이 설치하기](installation/macos-linux.md#manual-setup-without-the-launcher)를 참고하세요.

### 이전 설치 방법

다음 방법은 이번 릴리스에서는 계속 작동하지만, 이후 릴리스에서 제거됩니다. 새로 설치한다면 위의 앱 중 하나를 쓰세요. 데이터를 앱으로 옮기려면 [기존 설치를 앱으로 옮기기](UPGRADING.md#move-an-existing-install-into-an-app)를 참고하세요.

| 이전 방법 | 가이드 |
| --- | --- |
| Windows 설치 프로그램 또는 `start.bat` | [Windows 설치](installation/windows.md) |
| macOS 또는 Linux의 `start.sh` | [macOS / Linux 설치](installation/macos-linux.md) |
| Android의 Termux | [Android (Termux) 설치](installation/android-termux.md) |

## 필요한 것

- 데스크톱 앱에는 더 필요한 것이 없습니다.
- Android 앱에는 Android 8 이상이 필요합니다. 휴대폰 자체에서 Marinara를 실행하려면 최근 버전의 **Android System WebView**도 필요합니다. [시작하기 전에](installation/android-app.md#before-you-start)를 참고하세요.
- 소스에서 실행하려면 **Node.js** 24, 25 또는 26과 **Git**이 필요합니다. Node.js는 앱을 실행합니다. Git은 코드를 다운로드하고 업데이트합니다. 두 프로그램의 다운로드 링크는 각 플랫폼 가이드에 있습니다.
- Docker나 Podman에는 Node.js가 필요 없습니다. 권장하는 Compose 설정은 프로젝트 파일을 다운로드할 때 Git을 한 번 사용합니다.

## Marinara 열기

데스크톱 앱과 Android 앱은 Marinara를 전용 창에 표시합니다. 다른 방식으로 설치했다면 Marinara가 실행 중일 때 같은 기기의 브라우저에서 다음 주소를 여세요. 다른 기기에서는 이 주소를 쓰지 마세요.

```text
http://127.0.0.1:7860
```

`127.0.0.1`은 이 기기를 뜻합니다. `7860`은 앱이 요청을 받는 번호인 기본 포트입니다. 런처(Marinara를 시작하는 스크립트)는 같은 네트워크의 다른 기기도 Marinara에 접속할 수 있게 하지만, 로그인을 설정하기 전까지 그 기기들은 차단됩니다. 데스크톱 앱은 [다른 기기의 접속을 허용](installation/desktop-app.md#let-other-devices-connect)하기 전까지 이 컴퓨터에서만 응답합니다. Docker나 Podman 설치는 포트 줄을 바꾸기 전까지 이 기기에서만 응답합니다. [컨테이너로 실행하기](installation/containers.md#open-marinara-from-another-device)를 참고하세요.

## 휴대폰에서 Marinara 열기

Android 휴대폰에서는 [Android 앱](installation/android-app.md)이 다른 기기 없이 Marinara를 실행합니다. 다른 곳에서 실행 중인 Marinara를 열려면 다음과 같이 하세요.

1. 컴퓨터나 홈 서버에 Marinara를 설치하고 시작하세요.
   데스크톱 앱이라면 먼저 [다른 기기의 접속 허용하기](installation/desktop-app.md#let-other-devices-connect)를 따라 하세요. Docker나 Podman이라면 먼저 [다른 기기에서 Marinara 열기](installation/containers.md#open-marinara-from-another-device)를 따라 하세요.
2. 그 기기에서 로그인을 설정하세요. [원격 접근](REMOTE_ACCESS.md#option-1-login-recommended)을 참고하세요.
3. 그 기기의 Marinara에서 **Settings → Advanced → Access**(설정 → 고급 → 접근)로 이동하세요. **Open on a phone or tablet**(휴대폰이나 태블릿에서 열기)에 주소와 그 주소의 QR 코드가 표시됩니다. 주소가 여러 개면 휴대폰이 쓰는 네트워크의 주소를 고르세요. 주소가 표시되지 않으면 [휴대폰이나 태블릿에서 접근하기](REMOTE_ACCESS.md#access-from-a-phone-or-tablet)를 따라 하세요.
4. 휴대폰 카메라로 QR 코드를 스캔하거나 브라우저에서 그 주소를 여세요. Android 앱에서는 [앱에서 연결](installation/android-app.md#connect-to-marinara-on-another-device)하세요.

iPhone이라면 [iOS / iPadOS](installation/ios-pwa.md)를 참고하세요.

## 설치 후

연결을 추가하고, 캐릭터를 만들거나 가져오고, 채팅을 시작하려면 [Marinara Engine 시작하기](home/welcome.md)를 읽으세요. 나중에 업데이트하려면 [Marinara Engine 업데이트](UPGRADING.md)를 참고하세요.

## 관련 가이드

- [데스크톱 앱 설치](installation/desktop-app.md)
- [Android 앱 설치](installation/android-app.md)
- [컨테이너로 실행하기](installation/containers.md)
- [Windows 설치](installation/windows.md)
- [macOS / Linux 설치](installation/macos-linux.md)
- [Android (Termux) 설치](installation/android-termux.md)
- [iOS / iPadOS](installation/ios-pwa.md)
- [Marinara Engine 업데이트](UPGRADING.md)
- [Marinara Engine 시작하기](home/welcome.md)
