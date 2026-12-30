# Marinara Engine 설치

Marinara는 내 기기에서 실행됩니다. 아래에서 내 기기에 맞는 가이드를 고르세요.

## 플랫폼 고르기

| 내 기기 | 가이드 |
| --- | --- |
| Windows, macOS 또는 Linux | [데스크톱 앱](installation/desktop-app.md) |
| Android 휴대폰 또는 태블릿 | [Android 앱](installation/android-app.md) |
| Docker 또는 Podman | [컨테이너로 실행하기](installation/containers.md) |
| iPhone 또는 iPad | [iPhone 및 iPad 앱](installation/iphone-app.md) 또는 [Safari](installation/ios-pwa.md) |

## 어떤 방법을 골라야 하나요?

- **Windows, macOS 또는 Linux:** 데스크톱 앱을 쓰세요. 파일 하나만 다운로드하면 Marinara가 전용 창에서 열립니다. 이 컴퓨터에서 이미 Marinara를 쓰고 있다면 앱이 데이터를 복사하겠다고 제안합니다.
- **Android:** Android 앱을 쓰세요. 휴대폰만으로 Marinara를 실행합니다. 다른 기기의 Marinara를 열 수도 있습니다.
- **홈 서버 등 화면이 없는 컴퓨터:** Docker나 Podman을 쓰세요. 컨테이너는 Node.js가 필요 없고 아무것도 빌드하지 않지만, Docker를 먼저 설치해야 합니다.
- **iPhone 또는 iPad:** 앱은 iPhone이나 iPad만으로 Marinara를 실행합니다. 다른 기기의 Marinara를 열 수도 있습니다. 앱은 테스트 중이며, Apple의 승인을 받으면 App Store에 나옵니다. 그때까지는 컴퓨터나 홈 서버에서 Marinara를 실행하고 [Safari로 여세요](installation/ios-pwa.md).
- **코드를 직접 고치고 싶다면:** 소스에서 실행하세요. 코드를 다운로드해서 내 컴퓨터에서 앱을 빌드한다는 뜻입니다. [Windows에서 런처 없이 설치하기](installation/windows.md#manual-setup-without-the-launcher)나 [macOS와 Linux에서 런처 없이 설치하기](installation/macos-linux.md#manual-setup-without-the-launcher)를 참고하세요.

### 이전 설치 방법

새로 설치한다면 위의 앱 중 하나를 쓰세요. 다음 방법은 이후 릴리스에서 제거됩니다. [기존 설치를 앱으로 옮기기](UPGRADING.md#move-an-existing-install-into-an-app)를 참고하세요. 서버 등에서 Marinara를 창 없이(헤드리스) 실행하는 방식은 앞으로도 Docker나 Podman으로 지원됩니다.

| 이전 방법 | 가이드 |
| --- | --- |
| Windows 설치 프로그램 또는 `start.bat` | [Windows 설치](installation/windows.md) |
| macOS 또는 Linux의 `start.sh` | [macOS / Linux 설치](installation/macos-linux.md) |
| Android의 Termux | [Android (Termux) 설치](installation/android-termux.md) |

## 필요한 것

- 데스크톱 앱에는 더 필요한 것이 없습니다.
- Android 앱에는 Android 8 이상이 필요합니다. 휴대폰 자체에서 Marinara를 실행하려면 최근 버전의 **Android System WebView**도 필요합니다. [시작하기 전에](installation/android-app.md#before-you-start)를 참고하세요.
- iPhone 및 iPad 앱을 쓰려면 iOS 16 또는 iPadOS 16 이상이 필요합니다. 기기 자체에서 Marinara를 실행하려면 17.4 이상이 필요합니다.
- 소스에서 실행하려면 **Node.js** 24, 25 또는 26과 **Git**이 필요합니다. Node.js는 앱을 실행합니다. Git은 코드를 다운로드하고 업데이트합니다. 두 프로그램의 다운로드 링크는 각 플랫폼 가이드에 있습니다.
- Docker나 Podman에는 Node.js가 필요 없습니다. 권장하는 Compose 설정은 프로젝트 파일을 다운로드할 때 Git을 한 번 사용합니다.

## Marinara 열기

데스크톱 앱과 휴대폰 앱은 Marinara를 전용 창에 표시합니다. 다른 방식으로 설치했다면 Marinara가 실행 중일 때 같은 기기의 브라우저에서 다음 주소를 여세요. 다른 기기에서는 이 주소를 쓰지 마세요.

```text
http://127.0.0.1:7860
```

`127.0.0.1`은 이 기기를 뜻합니다. `7860`은 기본 포트이며, 앱이 연결을 기다리는 번호입니다.

## 휴대폰에서 Marinara 열기

[Android 앱](installation/android-app.md)과 [iPhone 및 iPad 앱](installation/iphone-app.md)은 다른 기기 없이 Marinara를 실행합니다. 컴퓨터나 홈 서버에서 실행 중인 Marinara를 휴대폰에서 열려면 [휴대폰이나 태블릿에서 접속하기](REMOTE_ACCESS.md#access-from-a-phone-or-tablet)를 참고하세요. iPhone이나 iPad의 Safari에서 열려면 [iOS와 iPadOS](installation/ios-pwa.md)를 참고하세요.

## 설치 후

연결을 추가하고, 캐릭터를 만들거나 가져오고, 채팅을 시작하려면 [Marinara Engine 시작하기](home/welcome.md)를 읽으세요. 나중에 업데이트하려면 [Marinara Engine 업데이트](UPGRADING.md)를 참고하세요. **Staging/UAT**나 **ui/kolacheee** 같은 프리릴리스 버전을 써 보려면 [릴리스 채널](installation/release-channels.md)을 참고하세요.

## 관련 가이드

- [Marinara Engine 업데이트](UPGRADING.md)
- [원격 접속: 로그인과 IP 허용 목록](REMOTE_ACCESS.md)
- [서버 설정 참고서](CONFIGURATION.md)
- [Marinara Engine 시작하기](home/welcome.md)
