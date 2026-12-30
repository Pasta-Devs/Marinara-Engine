# Instalacja aplikacji Marinara Engine

Marinara działa na twoim własnym urządzeniu. Wybierz poniżej przewodnik dla swojego urządzenia.

## Wybierz platformę

| Twoje urządzenie | Przewodnik |
| --- | --- |
| Windows, macOS lub Linux | [Przewodnik instalacji aplikacji desktopowej](installation/desktop-app.md) |
| Telefon lub tablet z systemem Android | [Przewodnik instalacji aplikacji na system Android](installation/android-app.md) |
| Docker lub Podman | [Uruchamianie w kontenerze (Docker / Podman)](installation/containers.md) |
| iPhone lub iPad | [Aplikacja na iPhone'a i iPada](installation/iphone-app.md) albo [Safari](installation/ios-pwa.md) |

## Co wybrać?

- **Windows, macOS lub Linux:** użyj aplikacji desktopowej. Pobierasz jeden plik, a Marinara otwiera się we własnym oknie. Jeśli na tym komputerze jest już używana aplikacja Marinara Engine, aplikacja desktopowa zaproponuje skopiowanie danych.
- **Android:** użyj aplikacji na system Android. Działa na telefonie samodzielnie. Potrafi też otworzyć aplikację Marinara Engine na innym urządzeniu.
- **Domowy serwer albo inny komputer bez ekranu:** użyj programu Docker lub Podman. Kontener nie wymaga Node.js ani budowania czegokolwiek, ale najpierw trzeba zainstalować program Docker.
- **iPhone lub iPad:** aplikacja działa na iPhonie lub iPadzie samodzielnie. Potrafi też otworzyć aplikację Marinara na innym urządzeniu. Aplikacja jest w fazie testów i trafi do App Store, gdy Apple ją zatwierdzi. Do tego czasu uruchom aplikację Marinara Engine na komputerze albo domowym serwerze i [otwórz ją w przeglądarce Safari](installation/ios-pwa.md).
- **Chcesz edytować kod:** uruchom aplikację ze źródeł. Oznacza to, że pobierasz kod i budujesz aplikację na swoim komputerze. Zobacz [Windows bez programu uruchamiającego](installation/windows.md#manual-setup-without-the-launcher) albo [macOS i Linux bez programu uruchamiającego](installation/macos-linux.md#manual-setup-without-the-launcher).

### Wcześniejsze sposoby instalacji

Przy nowej instalacji użyj jednej z aplikacji opisanych wyżej. Te sposoby zostaną usunięte w późniejszym wydaniu; zobacz [Przeniesienie istniejącej instalacji do aplikacji](UPGRADING.md#move-an-existing-install-into-an-app). Uruchamianie aplikacji Marinara bez okna (headless), na przykład na serwerze, jest nadal obsługiwane w kontenerze Docker lub Podman.

| Wcześniejszy sposób | Przewodnik |
| --- | --- |
| Instalator dla systemu Windows lub `start.bat` | [Przewodnik instalacji w systemie Windows](installation/windows.md) |
| `start.sh` w systemie macOS lub Linux | [Przewodnik instalacji na macOS i Linux](installation/macos-linux.md) |
| Termux w systemie Android | [Przewodnik instalacji na Android (Termux)](installation/android-termux.md) |

## Czego potrzebujesz

- Do aplikacji desktopowej: nic więcej.
- Do aplikacji na system Android: system Android 8 lub nowszy. Żeby Marinara działała na samym telefonie, potrzebny jest też aktualny składnik **Android System WebView**. Zobacz [Zanim zaczniesz](installation/android-app.md#before-you-start).
- Do aplikacji na iPhone'a i iPada: iOS 16 lub iPadOS 16 albo nowszy. Żeby Marinara działała na samym urządzeniu, potrzebujesz wersji 17.4 lub nowszej.
- Do uruchomienia ze źródeł: **Node.js** w wersji 24, 25 lub 26 oraz **Git**. Node.js uruchamia aplikację. Git pobiera kod i go aktualizuje. Przewodniki dla poszczególnych platform zawierają linki do pobrania obu narzędzi.
- Dla kontenera Docker lub Podman: Node.js nie jest potrzebny. Zalecana konfiguracja z Compose używa narzędzia Git tylko raz, do pobrania plików projektu.

## Otwieranie aplikacji Marinara Engine

Aplikacja desktopowa i aplikacje na telefon pokazują aplikację Marinara Engine we własnym oknie. Przy każdej innej instalacji otwórz ten adres w przeglądarce na tym samym urządzeniu, gdy Marinara działa. Nie używaj go z innego urządzenia.

```text
http://127.0.0.1:7860
```

`127.0.0.1` oznacza to urządzenie. `7860` to domyślny port, czyli numer, na którym aplikacja nasłuchuje.

## Otwieranie aplikacji Marinara Engine na telefonie

[Aplikacja na system Android](installation/android-app.md) i [aplikacja na iPhone'a i iPada](installation/iphone-app.md) działają bez innego urządzenia. Żeby z telefonu otworzyć aplikację Marinara Engine działającą na komputerze lub domowym serwerze, zobacz [Dostęp z telefonu lub tabletu](REMOTE_ACCESS.md#access-from-a-phone-or-tablet). Żeby otworzyć ją w przeglądarce Safari na iPhonie lub iPadzie, zobacz [iOS i iPadOS](installation/ios-pwa.md).

## Po instalacji

Przeczytaj przewodnik [Pierwsze kroki z aplikacją Marinara Engine](home/welcome.md), żeby dodać połączenie, utworzyć lub zaimportować postać i rozpocząć czat. Jak później zaktualizować aplikację, opisuje dokument [Aktualizacja aplikacji Marinara Engine](UPGRADING.md). Aby wypróbować wersję przedpremierową, taką jak **Staging/UAT** lub **ui/kolacheee**, zobacz [Kanały wydań](installation/release-channels.md).

## Powiązane przewodniki

- [Aktualizacja aplikacji Marinara Engine](UPGRADING.md)
- [Dostęp zdalny: logowanie i lista dozwolonych adresów IP](REMOTE_ACCESS.md)
- [Ustawienia serwera](CONFIGURATION.md)
- [Pierwsze kroki z aplikacją Marinara Engine](home/welcome.md)
