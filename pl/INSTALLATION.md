# Instalacja aplikacji Marinara Engine

Marinara działa na twoim własnym urządzeniu. Wybierz poniżej przewodnik dla swojego urządzenia.

## Wybierz platformę

| Twoje urządzenie | Przewodnik |
| --- | --- |
| Windows, macOS lub Linux | [Przewodnik instalacji aplikacji desktopowej](installation/desktop-app.md) |
| Telefon lub tablet z systemem Android | [Przewodnik instalacji aplikacji na system Android](installation/android-app.md) |
| Docker lub Podman | [Uruchamianie w kontenerze (Docker / Podman)](installation/containers.md) |
| iPhone lub iPad | [Przewodnik po PWA na iOS / iPadOS](installation/ios-pwa.md) |

## Co wybrać?

- **Windows, macOS lub Linux:** użyj aplikacji desktopowej. Pobierasz jeden plik, a Marinara otwiera się we własnym oknie. Jeśli na tym komputerze jest już używana aplikacja Marinara Engine, aplikacja desktopowa zaproponuje skopiowanie danych.
- **Android:** użyj aplikacji na system Android. Działa na telefonie samodzielnie. Potrafi też otworzyć aplikację Marinara Engine na innym urządzeniu.
- **Domowy serwer albo inny komputer bez ekranu:** użyj programu Docker lub Podman. Kontener nie wymaga Node.js ani budowania czegokolwiek, ale najpierw trzeba zainstalować program Docker.
- **iPhone lub iPad:** na tych urządzeniach Marinara nie może uruchomić serwera. Uruchom aplikację Marinara Engine na komputerze, domowym serwerze albo urządzeniu z systemem Android, a potem otwórz ją w przeglądarce Safari. Jak to zrobić, wyjaśnia przewodnik dla systemu iOS.
- **Chcesz edytować kod:** uruchom aplikację ze źródeł. Oznacza to, że pobierasz kod i budujesz aplikację na swoim komputerze. Zobacz [Windows bez programu uruchamiającego](installation/windows.md#manual-setup-without-the-launcher) albo [macOS i Linux bez programu uruchamiającego](installation/macos-linux.md#manual-setup-without-the-launcher).

### Wcześniejsze sposoby instalacji

Te sposoby nadal działają w tym wydaniu, a późniejsze wydanie je usunie. Przy nowej instalacji użyj jednej z aplikacji opisanych wyżej. Jak przenieść dane do aplikacji, opisuje sekcja [Przeniesienie istniejącej instalacji do aplikacji](UPGRADING.md#move-an-existing-install-into-an-app).

| Wcześniejszy sposób | Przewodnik |
| --- | --- |
| Instalator dla systemu Windows lub `start.bat` | [Przewodnik instalacji w systemie Windows](installation/windows.md) |
| `start.sh` w systemie macOS lub Linux | [Przewodnik instalacji na macOS i Linux](installation/macos-linux.md) |
| Termux w systemie Android | [Przewodnik instalacji na Android (Termux)](installation/android-termux.md) |

## Czego potrzebujesz

- Do aplikacji desktopowej: nic więcej.
- Do aplikacji na system Android: system Android 8 lub nowszy. Żeby Marinara działała na samym telefonie, potrzebny jest też aktualny składnik **Android System WebView**. Zobacz [Zanim zaczniesz](installation/android-app.md#before-you-start).
- Do uruchomienia ze źródeł: **Node.js** w wersji 24, 25 lub 26 oraz **Git**. Node.js uruchamia aplikację. Git pobiera kod i go aktualizuje. Przewodniki dla poszczególnych platform zawierają linki do pobrania obu narzędzi.
- Dla kontenera Docker lub Podman: Node.js nie jest potrzebny. Zalecana konfiguracja z Compose używa narzędzia Git tylko raz, do pobrania plików projektu.

## Otwieranie aplikacji Marinara Engine

Aplikacja desktopowa i aplikacja na system Android pokazują aplikację Marinara Engine we własnym oknie. Przy każdej innej instalacji otwórz ten adres w przeglądarce na tym samym urządzeniu, gdy Marinara działa. Nie używaj go z innego urządzenia.

```text
http://127.0.0.1:7860
```

`127.0.0.1` oznacza to urządzenie. `7860` to domyślny port, czyli numer, na którym aplikacja nasłuchuje. Programy uruchamiające (skrypty, które uruchamiają aplikację Marinara Engine) pozwalają też innym urządzeniom w twojej sieci łączyć się z aplikacją, ale te urządzenia pozostają zablokowane, dopóki nie ustawisz logowania. Aplikacja desktopowa odpowiada tylko na tym komputerze, dopóki nie włączysz [dostępu dla innych urządzeń](installation/desktop-app.md#let-other-devices-connect). Instalacja w kontenerze Docker lub Podman odpowiada tylko na tym urządzeniu, dopóki nie zmienisz w niej wiersza z portem; zobacz [Uruchamianie w kontenerze](installation/containers.md#open-marinara-from-another-device).

## Otwieranie aplikacji Marinara Engine na telefonie

Na telefonie z systemem Android [aplikacja na system Android](installation/android-app.md) działa bez innego urządzenia. Żeby otworzyć aplikację Marinara Engine, która działa gdzie indziej:

1. Zainstaluj i uruchom aplikację Marinara Engine na komputerze albo domowym serwerze.
   W przypadku aplikacji desktopowej najpierw wykonaj kroki z sekcji [Dostęp dla innych urządzeń](installation/desktop-app.md#let-other-devices-connect). W przypadku kontenera Docker lub Podman najpierw wykonaj kroki z sekcji [Otwieranie aplikacji Marinara Engine z innego urządzenia](installation/containers.md#open-marinara-from-another-device).
2. Ustaw tam logowanie. Zobacz [Dostęp zdalny](REMOTE_ACCESS.md#option-1-login-recommended).
3. Przejdź tam w aplikacji Marinara Engine do **Settings → Advanced → Access** (ustawienia, zaawansowane, dostęp). W sekcji **Open on a phone or tablet** (otwórz na telefonie lub tablecie) zobaczysz adres i jego kod QR. Jeśli adresów jest kilka, wybierz ten z sieci, której używa telefon. Jeśli nie ma tam adresu, wykonaj kroki z sekcji [Dostęp z telefonu lub tabletu](REMOTE_ACCESS.md#access-from-a-phone-or-tablet).
4. Zeskanuj kod QR aparatem telefonu albo otwórz ten adres w przeglądarce na telefonie. W aplikacji na system Android [połącz się z tym urządzeniem](installation/android-app.md#connect-to-marinara-on-another-device).

Jeśli masz iPhone'a, zobacz [Przewodnik po PWA na iOS / iPadOS](installation/ios-pwa.md).

## Po instalacji

Przeczytaj przewodnik [Pierwsze kroki z aplikacją Marinara Engine](home/welcome.md), żeby dodać połączenie, utworzyć lub zaimportować postać i rozpocząć czat. Jak później zaktualizować aplikację, opisuje dokument [Aktualizacja aplikacji Marinara Engine](UPGRADING.md).

## Powiązane przewodniki

- [Przewodnik instalacji aplikacji desktopowej](installation/desktop-app.md)
- [Przewodnik instalacji aplikacji na system Android](installation/android-app.md)
- [Uruchamianie w kontenerze (Docker / Podman)](installation/containers.md)
- [Przewodnik instalacji w systemie Windows](installation/windows.md)
- [Przewodnik instalacji na macOS i Linux](installation/macos-linux.md)
- [Przewodnik instalacji na Android (Termux)](installation/android-termux.md)
- [Przewodnik po PWA na iOS / iPadOS](installation/ios-pwa.md)
- [Aktualizacja aplikacji Marinara Engine](UPGRADING.md)
- [Pierwsze kroki z aplikacją Marinara Engine](home/welcome.md)
