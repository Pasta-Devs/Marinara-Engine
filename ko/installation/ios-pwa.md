# iOS / iPadOS PWA 가이드

앱 없이 iPhone이나 iPad에서 Marinara Engine을 사용합니다. 다른 기기에서 실행 중인 Marinara를 Safari로 엽니다. 그런 다음 홈 화면에 PWA로 저장할 수 있습니다. PWA(Progressive Web App)는 앱처럼 자체 창으로 열리는 웹사이트입니다.

iPhone이나 iPad 자체에서 Marinara를 실행하려면 [iPhone 및 iPad 앱](iphone-app.md)을 참고하세요. 앱은 테스트 중이며, Apple의 승인을 받으면 App Store에 나옵니다.

## 서버를 실행하는 곳

다음 중 하나에서 Marinara를 실행하고 계속 켜 두세요:

- [데스크톱 앱](desktop-app.md)을 설치한 Windows, macOS 또는 Linux 컴퓨터. 그런 다음 [다른 기기의 접속 허용하기](desktop-app.md#let-other-devices-connect)를 따라 하세요.
- [Docker 또는 Podman](containers.md)을 사용하는 홈 서버나 컴퓨터.
- 이전 설치: [Windows](windows.md), [macOS 또는 Linux](macos-linux.md), [Android의 Termux](android-termux.md).

[Android 앱](android-app.md)과 [iPhone 및 iPad 앱](iphone-app.md)은 다른 기기에 서버를 제공할 수 없습니다.

<a id="quick-path"></a>
<a id="connect-from-safari"></a>
<a id="find-the-address-yourself"></a>

## Safari에서 Marinara 열기

1. 서버 기기에서 [휴대폰이나 태블릿에서 접근하기](../REMOTE_ACCESS.md#access-from-a-phone-or-tablet)를 따라 하세요. 로그인을 설정하고 **Settings → Advanced → Access**(설정 → 고급 → 접근)에서 주소를 찾으세요. 주소가 표시되지 않으면 [직접 주소 찾기](../REMOTE_ACCESS.md#find-the-address-yourself)를 참고하세요.
2. iPhone이나 iPad의 카메라로 QR 코드를 스캔하거나, **Safari**를 열고 `http://192.168.1.42:7860` 같은 주소로 이동하세요.
3. 서버의 사용자 이름과 비밀번호로 로그인하세요. 대신 설정 페이지가 보이면 서버 로그에 나온 1회용 설정 코드를 입력하고 사용자 이름과 비밀번호를 정하세요.

Marinara 홈 화면이 열립니다. iPhone이나 iPad에서는 `127.0.0.1`을 쓰지 마세요. 이 주소는 iPhone 자신을 가리킵니다. 다른 네트워크에서 연결하려면 [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale)을 사용하세요.

작동하지 않는 경우: 서버가 아직 실행 중인지, 두 기기가 같은 네트워크나 Tailscale에 연결되어 있는지 확인하세요. IP 주소와 포트도 확인하세요. [Marinara Engine 문제 해결](../TROUBLESHOOTING.md#app-not-loading-on-mobile--another-device)을 참고하세요.

<a id="add-to-home-screen"></a>

## 홈 화면에 추가하기

1. **Safari**에서 Marinara 서버를 여세요.
2. 공유 버튼을 누르세요. 위쪽 화살표가 그려진 사각형 아이콘입니다.
3. 공유 시트를 아래로 스크롤해 **Add to Home Screen**(홈 화면에 추가)을 누르세요.
4. 이름을 바꾸고 싶으면 바꾼 뒤 **Add**(추가)를 누르세요.

홈 화면에 Marinara 아이콘이 생깁니다. 이 아이콘을 누르면 Safari 주소 표시줄 없이 자체 창에서 Marinara가 열립니다.

## 앱이 이상하게 동작하면 HTTPS 쓰기

PWA는 `https://`로 시작하는 안전한 연결인 HTTPS에서 가장 잘 동작합니다. 일반 `http://` 주소도 Safari에서는 동작합니다. 다만 일부 iOS와 iPadOS 버전은 일반 `http://` 주소의 홈 화면 앱을 제한합니다. 그럴 때는 Marinara를 HTTPS로 제공하거나, Safari 북마크로 두고 쓰세요.

Tailscale만으로는 주소가 HTTPS가 되지 않습니다. HTTPS를 제공하는 Tailscale 구성을 쓰거나, 서버 운영자에게 Marinara를 HTTPS 뒤에 두어 달라고 요청하세요. [원격 접근](../REMOTE_ACCESS.md#serving-over-https)을 참고하세요.

<a id="clearing-and-reinstalling-the-pwa"></a>

## PWA 지우고 다시 설치하기

Safari가 예전 버전의 앱을 계속 보여 주거나, 저장해 둔 앱이 멈춰 버릴 때가 있습니다. 다시 설치하면 대개 해결됩니다. 채팅, 캐릭터, 설정은 서버에 있으므로 다시 설치해도 지워지지 않습니다.

1. 홈 화면의 Marinara 아이콘을 길게 누르세요.
2. 앱을 제거하는 항목을 누른 뒤 확인하세요.
3. iPhone 또는 iPad에서 **Settings**(설정) 앱을 여세요.
4. **Safari**를 누르세요. 최신 iOS와 iPadOS 버전에서는 **Apps**를 누른 다음 **Safari**를 눌러야 할 수 있습니다.
5. **Advanced**(고급)를 누른 다음 **Website Data**(웹사이트 데이터)를 누르세요.
6. Marinara 주소로 된 항목을 찾으세요. 보이지 않으면 **Show All Sites**(모든 사이트 표시)를 누르세요.
7. 그 항목을 왼쪽으로 밀고 **Delete**(삭제)를 누르세요.
8. **Safari**에서 Marinara를 다시 열고, 위의 단계에 따라 홈 화면에 다시 추가하세요.

## 문제 해결

**Safari에서 페이지가 열리지 않습니다.** 서버가 실행 중인지, 두 기기가 같은 네트워크나 Tailscale에 연결되어 있는지, IP 주소와 포트 `7860`이 맞는지 확인하세요. [원격 접근](../REMOTE_ACCESS.md)과 [Marinara Engine 문제 해결](../TROUBLESHOOTING.md)을 참고하세요.

**업데이트 후 Safari에 로그인 또는 설정 페이지가 나옵니다.**

- `/login`에서 서버의 사용자 이름과 비밀번호로 로그인하세요.
- 로그인이 없다면 서버 로그에 나온 1회용 설정 코드를 설정 페이지에 입력하세요.
- 서버가 코드를 출력하지 않는다면 서버 기기의 **Settings → Advanced → Access**에서 로그인을 설정하세요.
- **403**은 iPhone이 `IP_ALLOWLIST`에 없다는 뜻일 수 있습니다. 그 목록은 서버 운영자가 바꿉니다.
- PWA에서는 서버 로그인을 초기화할 수 없습니다. 서버 소유자가 초기화할 수 있습니다. [방법 1: 로그인](../REMOTE_ACCESS.md#option-1-login-recommended)을 참고하세요.

[업데이트 후 접속이 막혔을 때](../REMOTE_ACCESS.md#locked-out-after-updating)를 참고하세요.

**Safari가 예전 빌드를 계속 보여 줍니다.** 페이지를 다시 불러오세요. 그래도 예전 모습이면 위의 단계에 따라 PWA를 다시 설치하세요.

**생성 중 홈 화면 앱이 닫히거나 빈 화면이 됩니다.** 앱을 다시 열고 채팅으로 돌아가세요. 정상인 서버는 계속 작업합니다. 채팅 답변과 Illustrator 이미지 요청은 서버에서 계속 실행되고, 다시 연 채팅은 작업이 끝나면 새로 고쳐집니다. **Stop**(중지)은 여전히 선택한 채팅의 생성을 취소합니다. 빈 화면이 계속 반복되면 Support diagnostics(지원 진단 정보)와 함께 보고하세요.

**저장이 조용히 실패한다는 빨간 배너가 표시됩니다.** iPhone이나 iPad의 문제가 아니라 서버가 보내는 네트워크 신뢰 경고입니다. 서버 운영자가 내 주소를 신뢰하도록 설정해야 합니다. [원격 접근](../REMOTE_ACCESS.md#why-is-my-save-blocked-csrf)을 참고하세요.

**권한이 필요한 작업이 막힙니다.** 일부 관리 작업에는 서버 운영자에게 받은 관리자 시크릿(두 번째 비밀번호)이 필요합니다. iPhone이나 iPad의 **Settings → Advanced → Server & updates → Admin access**(설정 → 고급 → 서버 및 업데이트 → 관리자 접근)에 저장하세요. [원격 접근](../REMOTE_ACCESS.md#admin-access-and-privileged-actions)을 참고하세요.

## 관련 가이드

- [iPhone 및 iPad 앱 설치 가이드](iphone-app.md)
- [원격 접근: 로그인과 IP 허용 목록](../REMOTE_ACCESS.md)
- [자주 묻는 질문](../FAQ.md)
- [Marinara Engine 문제 해결](../TROUBLESHOOTING.md)
- [Android (Termux) 설치 가이드](android-termux.md)
