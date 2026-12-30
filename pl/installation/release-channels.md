# Kanały wydań

Kanał wydań to wersja aplikacji Marinara, której używasz. Większość osób zostaje przy **Latest stable**. Przełącz się na inny kanał, aby wypróbować nowe funkcje przed ich wydaniem, i wróć, kiedy chcesz.

| Kanał | Gałąź | Czym jest |
| --- | --- | --- |
| **Latest stable** | `main` | Najnowsze wydanie. To zwykły wybór. |
| **Staging/UAT** | `staging` | Następne wydanie w trakcie testów. Dostaje nowe funkcje jako pierwsze i może mieć błędy. |
| **ui/kolacheee** | `ui/kolacheee` | Wersja kolacheee z innym układem i wyglądem. Codziennie dostaje zmiany ze **Staging/UAT** oraz własne zmiany. |

Gałąź to jedna linia prac w kodzie aplikacji Marinara na GitHubie. Lista kanałów może się zmienić bez aktualizacji aplikacji.

> **Ostrzeżenie:** Kanał przedpremierowy może zapisać twoje dane w nowszym formacie przechowywania, którego **Latest stable** nie otworzy. Przed przełączeniem zrób kopię zapasową przyciskiem **Download backup** (pobierz kopię zapasową). Zobacz [Powrót do starszej wersji](../UPGRADING.md#downgrading-to-an-older-version).

<a id="which-way-works-on-your-device"></a>

## Sposób dla twojego urządzenia

| Twoja instalacja | Jak się przełączyć |
| --- | --- |
| Aplikacja na komputer z systemem Windows, macOS lub Linux | W **Settings** (Ustawienia) aplikacji. Zobacz [Aplikacja na komputer](#desktop-app). |
| Aplikacja na Androida z GitHuba | W **Settings** (Ustawienia) aplikacji. Zobacz [Aplikacja na Androida](#android-app). |
| Aplikacja na Androida z Google Play | Niemożliwe. Instalacje z Google Play nie mają **Release channel** (kanał wydań). Aby wypróbować kanał, użyj aplikacji z GitHuba. |
| Aplikacja na iPhone'a lub iPada | Przez link do TestFlight dla każdego kanału. Zobacz [Aplikacja na iPhone'a i iPada](#iphone-and-ipad-app). |
| `start.bat`, `start.sh` lub Termux | W **Settings** (Ustawienia) albo dwoma poleceniami. Zobacz [Instalacje z programem uruchamiającym lub ze źródeł](#launcher-and-source-installs). |
| Docker lub Podman | Tylko **Latest stable** i **Staging/UAT**. Zobacz [Docker lub Podman](#docker-or-podman). |

<a id="desktop-app"></a>

## Aplikacja na komputer

Aplikacja na komputer przychodzi z kanałem **Latest stable**. Kanał zmieniasz w aplikacji. Przy nowej instalacji najpierw zainstaluj aplikację, zobacz [Aplikacja na komputer](desktop-app.md), a potem się przełącz.

### Przełączanie na ui/kolacheee lub Staging/UAT

1. Otwórz **Settings → Advanced → Server & updates** (Ustawienia → Zaawansowane → Serwer i aktualizacje) i znajdź **Release channel** (kanał wydań).
2. Wybierz **ui/kolacheee** lub **Staging/UAT**. Wiersz pod spodem mówi, czym jest ten kanał.
3. Kliknij **Switch channel** (zmień kanał), a potem **Accept** (akceptuj) w pytaniu aplikacji.
4. Kliknij **Restart now** (uruchom ponownie teraz) albo **Later** (później), aby przełączyć się przy następnym uruchomieniu aplikacji.

Pierwsze uruchomienie na kanale trwa dziesięć minut lub dłużej, bo aplikacja pobiera gałąź z GitHuba i ją buduje. Potem menu ikony w zasobniku pokazuje **Channel:** (kanał) i nazwę kanału.

### Powrót do Latest stable

Wybierz **Latest stable** w **Release channel** (kanał wydań), kliknij **Switch channel** (zmień kanał) i uruchom aplikację ponownie. Aby przejść między **ui/kolacheee** a **Staging/UAT**, wybierz drugi kanał w ten sam sposób.

O aktualizacjach, kopiach zapasowych i o tym, co się dzieje, gdy kompilacja się nie uda, przeczytasz w sekcji [Przełączanie na kanał przedpremierowy](desktop-app.md#switch-to-a-pre-release-channel).

<a id="android-app"></a>

## Aplikacja na Androida

Kanały wydań są tylko w aplikacji na Androida z GitHuba. Kopia z Google Play dostaje wersje przez Google Play. Jak zainstalować aplikację z GitHuba, opisuje [Aplikacja na Androida](android-app.md).

### Przełączanie na ui/kolacheee lub Staging/UAT

1. Otwórz **Settings → Advanced → App version** (Ustawienia → Zaawansowane → Wersja aplikacji) i znajdź **Release channel** (kanał wydań).
2. Wybierz **ui/kolacheee** lub **Staging/UAT**.
3. Stuknij **Switch channel** (zmień kanał). Aplikacja pobiera kanał i pokazuje postęp.
4. Stuknij **Restart now** (uruchom ponownie teraz). Marinara uruchamia się ponownie na nowym kanale.

Pobieranie wymaga połączenia z internetem i trochę wolnego miejsca.

### Powrót do Latest stable

Wybierz **Latest stable** w **Release channel** (kanał wydań), stuknij **Switch channel** (zmień kanał), a potem **Restart now** (uruchom ponownie teraz).

O aktualizacjach i o tym, co się dzieje, gdy kanał się nie uruchamia, przeczytasz w sekcji [Przełączanie na kanał przedpremierowy](android-app.md#switch-to-a-pre-release-channel).

<a id="iphone-and-ipad-app"></a>

## Aplikacja na iPhone'a i iPada

Aplikacja na iPhone'a nie może sama pobrać swojej nowej wersji. Dlatego każdy kanał przedpremierowy jest osobną kompilacją w TestFlight. TestFlight to aplikacja Apple do testowania aplikacji, zanim trafią do App Store.

### Przełączanie na ui/kolacheee lub Staging/UAT

1. Zainstaluj **TestFlight** z App Store.
2. Na iPhonie lub iPadzie otwórz link kanału, który chcesz: [ui/kolacheee w TestFlight](https://testflight.apple.com/join/dQFpkG5g) lub [Staging/UAT w TestFlight](https://testflight.apple.com/join/j5NWcw7e).
3. Stuknij **Accept** (akceptuj), a potem **Install** (zainstaluj) w TestFlight. Kompilacja z TestFlight zastępuje twoją aplikację, a dane zostają.

Dołącz tylko do jednego kanału. Przy dwóch TestFlight instaluje tę kompilację, która jest nowsza. Aby przejść z jednego kanału na drugi, otwórz w TestFlight kanał, który opuszczasz, stuknij **Stop Testing** (zakończ testowanie), a potem otwórz link drugiego.

Aby sprawdzić, którego kanału używasz, otwórz **Settings → Advanced → App version** (Ustawienia → Zaawansowane → Wersja aplikacji) i znajdź **Release channel** (kanał wydań).

### Powrót do Latest stable

Zainstaluj Marinara Engine z App Store, gdy Apple zatwierdzi aplikację. Do tego czasu kanały w TestFlight są jedynym sposobem na korzystanie z aplikacji. Zobacz [Wypróbowanie wersji przedpremierowej](iphone-app.md#try-a-pre-release-version).

<a id="launcher-and-source-installs"></a>

## Instalacje z programem uruchamiającym lub ze źródeł

Dotyczy to aplikacji Marinara zainstalowanej przez `start.bat`, `start.sh` lub Termux albo skonfigurowanej ręcznie z kodu. Takie instalacje są kopią Git jednej gałęzi. Przy każdym starcie program uruchamiający aktualizuje się z gałęzi, na której jesteś, o ile ta gałąź jest kanałem z listy.

### Przełączanie w ustawieniach

1. Otwórz Marinarę pod adresem `http://127.0.0.1:7860` na komputerze, na którym działa.
2. Otwórz **Settings → Advanced → Server & updates** (Ustawienia → Zaawansowane → Serwer i aktualizacje) i znajdź **Release channel** (kanał wydań).
3. Wybierz **ui/kolacheee**, **Staging/UAT** lub **Latest stable**.
4. Kliknij **Switch to** (przełącz na) z nazwą kanału. W trakcie przycisk pokazuje **Switching…** (przełączanie…).
5. Poczekaj na komunikat „Update applied successfully. Please relaunch the app to use the new version.” (aktualizacja zastosowana, uruchom aplikację ponownie, aby użyć nowej wersji). Marinara się wtedy zatrzymuje. Uruchom ją ponownie swoim programem uruchamiającym.

Wersje 2.5.4 i starsze pokazują tylko **Latest stable** i **Staging/UAT**. W nich najpierw przełącz się na **Staging/UAT**. Wtedy na liście pojawi się **ui/kolacheee** i możesz przełączyć się jeszcze raz.

Przycisk działa na komputerze, na którym działa Marinara. Inne urządzenie potrzebuje ustawień z sekcji [Apply update](../UPGRADING.md#apply-update).

### Przełączanie poleceniami

Zatrzymaj Marinarę, a potem otwórz terminal w folderze aplikacji Marinara: wiersz polecenia w systemie Windows, Termux na Androidzie. Polecenia są takie same w każdym systemie.

Dla **ui/kolacheee**:

```bash
git fetch origin +refs/heads/ui/kolacheee:refs/remotes/origin/ui/kolacheee
git checkout -B ui/kolacheee origin/ui/kolacheee
```

Dla **Staging/UAT**:

```bash
git fetch origin +refs/heads/staging:refs/remotes/origin/staging
git checkout -B staging origin/staging
```

Powrót do **Latest stable**:

```bash
git fetch origin +refs/heads/main:refs/remotes/origin/main
git checkout -B main origin/main
```

Potem uruchom Marinarę jak zwykle swoim programem uruchamiającym (`start.bat`, `./start.sh` lub `./start-termux.sh`). Instaluje on i buduje nową gałąź, a potem podąża za nią przy każdym starcie.

Jeśli `git checkout` mówi, że twoje lokalne zmiany zostałyby nadpisane, to znaczy, że pliki w folderze aplikacji Marinara zostały zmienione. Zachowaj ich kopię, uruchom `git stash` i wykonaj polecenia jeszcze raz.

### Instalacja ui/kolacheee od początku

Aby założyć nową kopię na **ui/kolacheee**, podaj gałąź przy pobieraniu kodu:

```bash
git clone --branch ui/kolacheee https://github.com/Pasta-Devs/Marinara-Engine.git
```

Potem wykonaj resztę kroków z [Instalacja w systemie Windows](windows.md#install-from-source) lub [Instalacja w systemach macOS i Linux](macos-linux.md).

<a id="docker-or-podman"></a>

## Docker lub Podman

Obrazy kontenerów istnieją tylko dla **Latest stable** i **Staging/UAT**, więc kontenery nie mogą uruchomić **ui/kolacheee**. Aby przejść między tymi dwoma, zmień tag obrazu, zobacz [Instalacja w kontenerze](containers.md). Daj **Staging/UAT** osobny wolumin, aby nie mógł zmienić twoich stabilnych danych.

Aby wypróbować **ui/kolacheee** na serwerze, użyj zamiast tego [instalacji z programem uruchamiającym lub ze źródeł](#launcher-and-source-installs).
