# Przewodnik instalacji aplikacji desktopowej

Aplikacja desktopowa Marinara Engine działa na twoim komputerze, we własnym oknie. Jest dostępna dla systemów Windows, macOS i Linux i to ją najlepiej wybrać przy nowej instalacji. Nie potrzebujesz przeglądarki, Node.js ani Git.

## Pobieranie aplikacji

1. Otwórz stronę z [najnowszym wydaniem](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest).
2. Pobierz plik dla swojego komputera. W tabeli `<version>` oznacza numer wersji.

| Twój komputer | Plik |
| --- | --- |
| Windows, 64-bitowy procesor Intel lub AMD | `Marinara-Engine-<version>-windows-x64.exe` |
| Mac z układem Apple Silicon | `Marinara-Engine-<version>-macos-arm64.dmg` |
| Mac z procesorem Intel | `Marinara-Engine-<version>-macos-x64.dmg` |
| Ubuntu, Debian i inne systemy Linux, które używają plików `.deb`, 64-bitowy procesor Intel lub AMD | `Marinara-Engine-<version>-linux-x64.deb` |
| Pozostałe systemy Linux, 64-bitowy procesor Intel lub AMD | `Marinara-Engine-<version>-linux-x64.AppImage` |

`Marinara-Engine-Installer-<version>.exe` to inny plik. Jest to wcześniejszy [instalator dla systemu Windows](windows.md).

Jeśli w wydaniu nie ma pliku dla twojego komputera, zainstaluj aplikację Marinara Engine według [przewodnika dla systemu Windows](windows.md), [przewodnika dla systemów macOS i Linux](macos-linux.md) albo [w kontenerze](containers.md). Poza komputerami Mac nie ma pliku dla procesorów ARM.

## Instalacja aplikacji

### Windows

1. Otwórz pobrany plik `.exe`. Instaluje on aplikację dla twojego konta Windows. O nic nie pyta i nie wymaga uprawnień administratora.
2. Otwórz **Marinara Engine** z menu Start albo skrótem na pulpicie.

Skrót na pulpicie nazywa się tak samo jak skrót z wcześniejszego [instalatora dla systemu Windows](windows.md). Po zainstalowaniu aplikacji desktopowej skrót **Marinara Engine** na pulpicie otwiera właśnie ją, a wcześniejszą instalację nadal uruchomisz plikiem `start.bat` w jej folderze. Jeśli odinstalujesz wcześniejszą instalację, zniknie też ten skrót na pulpicie. Pozycja aplikacji w menu Start zostanie i możesz z niej utworzyć nowy skrót.

### macOS

1. Otwórz pobrany plik `.dmg`. Pojawi się okno z aplikacją i folderem Aplikacje.
2. Przeciągnij aplikację na folder Aplikacje.
3. Otwórz **Marinara Engine** z folderu Aplikacje.

### Linux: plik .deb

1. Otwórz terminal, czyli okno, w którym wpisuje się polecenia, w folderze z pobranym plikiem.
2. Zainstaluj plik.

   ```bash
   sudo apt-get install ./Marinara-Engine-*-linux-x64.deb
   ```

3. Otwórz **Marinara Engine** z menu aplikacji albo uruchom `marinara-engine`.

### Linux: plik AppImage

AppImage to jeden plik, w którym mieści się cała aplikacja. Niczego się nie instaluje.

1. Przenieś plik do folderu, w którym może zostać na stałe. Aplikacja aktualizuje się sama tylko w folderze, w którym może zapisywać, a plik zachowuje swoją nazwę.
2. Otwórz terminal w tym folderze.
3. Nadaj plikowi uprawnienia do uruchamiania, a potem go uruchom.

   ```bash
   chmod +x Marinara-Engine-*-linux-x64.AppImage
   ./Marinara-Engine-*-linux-x64.AppImage
   ```

> **Ostrzeżenie:** W systemie Ubuntu 24.04 użyj pliku `.deb`. AppImage uruchamia się tam bez piaskownicy, czyli ochrony, która oddziela strony w oknie aplikacji od reszty komputera.

## Pierwsze uruchomienie

Przy pierwszym uruchomieniu aplikacja zadaje jedno pytanie: **Do you already use Marinara Engine on this computer?** (Czy używasz już Marinara Engine na tym komputerze?)

- **Start fresh** (Zacznij od nowa) otwiera nową, pustą aplikację.
- **Bring my data** (Skopiuj moje dane) kopiuje postacie, czaty, połączenia i ustawienia z instalacji, którą już masz. Kroki są opisane poniżej.

Aplikacja pyta o to tylko dopóty, dopóki nie ma własnych danych. Żeby przenieść dane później albo z innego komputera, użyj funkcji **Download Backup** (Pobierz kopię zapasową) w tamtej instalacji, a **Import Profile** (Importuj profil) w tej aplikacji. Zobacz [Kopia zapasowa i przywracanie danych aplikacji Marinara](../data/backup-and-restore.md).

<a id="bring-your-data-from-an-earlier-install"></a>

### Kopiowanie danych z wcześniejszej instalacji

Aplikacja kopiuje twoje dane. We wcześniejszej instalacji nigdy niczego nie zmienia, nie przenosi ani nie usuwa.

Zanim zaczniesz, zamknij wcześniejszą aplikację Marinara. Kopia zrobiona w trakcie zapisywania mogłaby być uszkodzona.

1. Kliknij **Bring my data**.
2. Wybierz folder, w którym jest zainstalowana wcześniejsza aplikacja Marinara, czyli ten z plikiem `start.bat` lub `start.sh`. Możesz też wybrać jej folder danych. W systemie Windows okno wyboru otwiera się od razu na folderze instalatora dla systemu Windows, jeśli taki istnieje.
3. Sprawdź folder i rozmiar, a potem kliknij **Copy** (Kopiuj). Otworzy się okno postępu. **Cancel** (Anuluj) przerywa kopiowanie.
4. Poczekaj na komunikat **Your data is in the app** (Twoje dane są w aplikacji).
5. Przejrzyj czaty i postacie. Gdy wszystko jest na miejscu, możesz usunąć wcześniejszą instalację.

Warto wiedzieć:

- Na dysku z danymi aplikacji musi być miejsce na kopię oraz dodatkowo na jedną dziesiątą jej rozmiaru albo 512 MiB, zależnie od tego, co jest większe.
- Zapisane klucze API działają dalej, jeśli wcześniejsza instalacja ma swój klucz szyfrowania. Jeśli aplikacja poinformuje, że nie ma klucza, wpisz klucze API ponownie.
- Kopiowane są też ustawienia z pliku `.env` wcześniejszej instalacji, więc Marinara używa tego samego portu co dotąd. Naraz może działać tylko jedna z tych dwóch instalacji.
- Jeśli komunikat **Your data is in the app** wymienia ustawienia, które nadal używają plików z wcześniejszej instalacji, zachowaj te pliki.

Jeśli to nie zadziałało, komunikat podpowiada, co zrobić, na przykład zamknąć wcześniejszą aplikację Marinara albo zwolnić miejsce. Po anulowanym lub nieudanym kopiowaniu nic nie zostaje, a aplikacja znowu zadaje swoje pytanie.

## Zamykanie okna i kończenie pracy

- **W systemach Windows i macOS** Marinara działa dalej po zamknięciu okna. Za pierwszym razem aplikacja o tym informuje.
- **W systemie Linux** zamknięcie okna kończy pracę aplikacji, bo niektóre środowiska graficzne nie pokazują ikon w zasobniku.

Żeby to zmienić, użyj opcji **Keep running when the window is closed** (Działaj dalej po zamknięciu okna) w menu ikony w zasobniku. Żeby zatrzymać aplikację, wybierz w tym samym menu **Quit Marinara Engine** (Zakończ Marinara Engine).

## Ikona w zasobniku

Gdy aplikacja działa, jej ikona jest w obszarze powiadomień paska zadań (Windows), na pasku menu (macOS) albo w zasobniku systemowym (Linux). System Windows może ją ukryć pod strzałką.

- **Windows:** kliknij ikonę, żeby otworzyć okno. Kliknij ją prawym przyciskiem myszy, żeby otworzyć menu.
- **macOS:** kliknij ikonę, żeby otworzyć menu. Okno otwiera ikona w Docku.
- **Linux:** kliknięcie otwiera menu albo okno, zależnie od środowiska graficznego.

| Pozycja menu | Co robi |
| --- | --- |
| **Open Marinara Engine** (Otwórz Marinara Engine) | Pokazuje okno. |
| **Open in browser** (Otwórz w przeglądarce) | Otwiera aplikację w przeglądarce. |
| **Update to Marinara Engine** (Zaktualizuj do Marinara Engine) i numer wersji | Instaluje nową wersję. Widać ją tylko wtedy, gdy taka wersja jest. |
| **Check for updates now** (Sprawdź aktualizacje teraz) | Od razu szuka nowej wersji. |
| **Check for updates automatically** (Automatycznie sprawdzaj aktualizacje) | Włącza lub wyłącza automatyczne sprawdzanie. |
| **Keep running when the window is closed** | Zostawia aplikację działającą w tle. Domyślnie włączone w systemach Windows i macOS. |
| **Hardware acceleration** (Akceleracja sprzętowa) | Rysuje okno za pomocą karty graficznej. Domyślnie włączone. Zmiana wymaga ponownego uruchomienia, które aplikacja sama proponuje. |
| **Move data folder…** (Przenieś folder danych…) | Przenosi dane do innego folderu lub na inny dysk. |
| **Quit Marinara Engine** | Zatrzymuje aplikację. |

Jeśli w twoim systemie Linux nie widać ikony, uruchom aplikację jeszcze raz, a okno wróci. Żeby zakończyć jej pracę, naciśnij <kbd>Ctrl</kbd>+<kbd>Q</kbd>.

Menu i własne komunikaty aplikacji są w języku wybranym w **Settings → General → App Behavior → Language** (ustawienia, ogólne, zachowanie aplikacji, język).

<a id="update-the-app"></a>

## Aktualizacja aplikacji

Aplikacja szuka nowej wersji przy uruchomieniu. Jeśli zostawiasz ją włączoną, możesz to sprawdzić od razu opcją **Check for updates now** w menu ikony w zasobniku. Aplikacja niczego nie pobiera bez twojej zgody, a aktualizacja nie rusza folderu danych.

1. Gdy aplikacja poinformuje o nowej wersji, kliknij **Install and restart** (Zainstaluj i uruchom ponownie). Po kliknięciu **Later** (Później) nowa wersja czeka w menu ikony w zasobniku.
2. Poczekaj, aż aplikacja ją pobierze. Marinara działa w tym czasie dalej. Potem zatrzymuje się, co przerywa pisaną właśnie odpowiedź, i uruchamia się ponownie w nowej wersji.

Żeby wyłączyć automatyczne sprawdzanie, wyłącz **Check for updates automatically** w menu ikony w zasobniku. Aplikacja szuka wtedy nowej wersji tylko po wybraniu **Check for updates now**.

Instalacja z pliku `.deb` nie potrafi podmienić się sama, tak samo jak AppImage w folderze, w którym nie może zapisywać. Aplikacja proponuje wtedy **Open the download page** (Otwórz stronę pobierania). Pobierz nową wersję, zakończ pracę aplikacji i zainstaluj nową wersję na obecnej.

<a id="find-your-data-and-settings"></a>

## Gdzie są dane i ustawienia

Postacie, czaty i pliki leżą w jednym folderze, czyli w folderze danych.

| System | Folder danych, o ile nie został przeniesiony |
| --- | --- |
| Windows | `%APPDATA%\Marinara Engine\data` |
| macOS | `~/Library/Application Support/Marinara Engine/data` |
| Linux | `~/.config/Marinara Engine/data` |

Są w nim jeszcze dwie rzeczy:

- `.env`, czyli plik tekstowy z ustawieniami serwera. Zobacz [Konfiguracja serwera](../CONFIGURATION.md).
- `logs/server.log`, czyli dziennik, na który wskazują komunikaty błędów.

Jeśli folder danych został przeniesiony i nie pamiętasz dokąd, otwórz plik `desktop-settings.json`. Zawsze leży on w folderze `Marinara Engine` twojego systemu, na przykład `%APPDATA%\Marinara Engine` w systemie Windows. Miejsce podaje w nim wiersz `dataDir`.

Co zawierają pozostałe foldery, opisuje przewodnik [Gdzie Marinara przechowuje dane](../data/where-data-is-stored.md).

<a id="move-the-data-folder"></a>

### Przenoszenie folderu danych

Dane możesz przenieść, na przykład na drugi dysk.

1. Wybierz **Move data folder…** w menu ikony w zasobniku.
2. Wybierz pusty folder albo dysk lub folder, w którym są już inne pliki. W tym drugim przypadku aplikacja proponuje utworzenie tam nowego folderu o nazwie `Marinara Engine Data`. Kliknij **Make the folder** (Utwórz folder).
3. Sprawdź oba foldery, a potem kliknij **Move** (Przenieś). Marinara zatrzymuje się, co przerywa pisaną właśnie odpowiedź. Aplikacja kopiuje dane, sprawdza kopię i uruchamia się ponownie z nowym folderem.
4. Aplikacja pyta: **Do you want to remove the old folder?** (Czy chcesz usunąć stary folder?) Kliknij **No** (Nie), żeby go zachować. Możesz go później usunąć samodzielnie.

> **Ostrzeżenie:** **Yes** (Tak) usuwa stary folder i wszystko, co w nim jest.

Jeśli przenoszenie się nie uda albo je anulujesz, aplikacja dalej używa starego folderu.

Jeśli `FILE_STORAGE_DIR` w pliku `.env` trzyma czaty, postacie i ustawienia w folderze poza folderem danych, ten folder zostaje na swoim miejscu. Aplikacja informuje o tym przed przeniesieniem.

W systemie Windows nowy folder na drugim dysku przejmuje uprawnienia miejsca, w którym powstaje. Inni użytkownicy tego komputera mogą wtedy mieć do niego dostęp.

<a id="let-other-devices-connect"></a>

## Dostęp dla innych urządzeń

Aplikacja desktopowa odpowiada tylko własnemu komputerowi, chyba że wiersz `HOST` w jej pliku `.env` stanowi inaczej. Programy uruchamiające z wcześniejszych instalacji otwierają aplikację na twoją sieć bez tego wiersza. Dlatego te kroki mogą być potrzebne nawet wtedy, gdy telefon łączył się dotąd bez nich. Jeśli dane zostały skopiowane z wcześniejszej instalacji, a w jej pliku `.env` był wiersz `HOST`, aplikacja go używa.

1. Otwórz plik `.env` z folderu danych w edytorze tekstu.
2. Dodaj ten wiersz albo zmień wiersz `HOST`, który już tam jest. Potem zapisz plik.

   ```env
   HOST=0.0.0.0
   ```

3. W aplikacji kliknij **Restart Server** (Uruchom ponownie serwer) w **Settings → Advanced → Server & Updates** (ustawienia, zaawansowane, serwer i aktualizacje).
4. Ustaw logowanie. Zobacz [Dostęp zdalny](../REMOTE_ACCESS.md#option-1-login-recommended).

Sekcja **Settings → Advanced → Access** (ustawienia, zaawansowane, dostęp) pokazuje potem adres dla telefonu i jego kod QR.

## Czym różni się od uruchamiania ze źródeł

- **Professor Mari** nie może czytać ani zmieniać plików programu, uruchamiać poleceń powłoki ani instalować bibliotek. Aplikacja nie ma plików programu, które mogłaby zmieniać. Asystentka nadal tworzy i edytuje postacie, persony, lorebooki i presety.
- **Claude (Subscription)** ma przycisk **Sign in** (Zaloguj się), dopóki Claude Code, czyli program, z którego korzysta to połączenie, nie jest zalogowany. Przycisk widać tylko we własnym oknie aplikacji, a nie w przeglądarce.
- **Claude Code** nie jest częścią aplikacji. Marinara używa programu z twojego komputera, jeśli jest wystarczająco nowy. W przeciwnym razie pobiera własną kopię, gdy pierwszy raz przetestujesz konto albo go użyjesz. Zobacz [Kiedy Marinara pobiera Claude Code](../connections/subscription-clis.md#when-marinara-downloads-claude-code).
- **Na komputerze Mac z procesorem Intel** nie działają małe modele lokalne dla funkcji Memory Recall, zamiany mowy na tekst, głosów i czytnika nastroju awatarów. W przypadku trzech pierwszych możesz zamiast tego użyć konta w usłudze.
- **Speech-to-text** (zamiana mowy na tekst), czyli przycisk mikrofonu w polach wpisywania czatu, nie działa w oknie aplikacji. Wybierz **Open in browser** w menu ikony w zasobniku i dyktuj tam, w przeglądarce, która to obsługuje, na przykład Chrome lub Safari. Na komputerze Mac aplikacja w ogóle nie może używać mikrofonu.
- **Sprawdzanie pisowni** w systemach Windows i Linux dopasowuje się do języka systemu i działa bez połączenia z internetem w językach: angielskim, francuskim, niemieckim, hindi, koreańskim, polskim, portugalskim, rosyjskim i hiszpańskim. Dla innych języków w systemie Linux nie ma sprawdzania pisowni, a Windows używa własnego, jeśli dany język jest w nim zainstalowany. System macOS używa własnego sprawdzania pisowni.
- **Kliknij prawym przyciskiem myszy** podkreślone słowo i wybierz sugerowaną pisownię albo **Add to dictionary** (Dodaj do słownika). W systemach macOS i Windows **Add to dictionary** dodaje słowo także do systemowego słownika, z którego korzystają inne programy. W każdym polu tekstowym kliknięcie prawym przyciskiem myszy pokazuje **Cut** (Wytnij), **Copy** i **Paste** (Wklej).
- **Aktualizacje** pochodzą z samej aplikacji. W panelu **Settings** nie ma pozycji **Release Channel** (kanał wydań) ani **Apply Update** (wgranie aktualizacji).

## Odinstalowanie aplikacji

- **Windows:** odinstaluj **Marinara Engine** w ustawieniach systemu, na stronie **Installed apps** (zainstalowane aplikacje).
- **macOS:** zakończ pracę aplikacji, a potem usuń ją z folderu Aplikacje.
- **Linux, plik `.deb`:** uruchom `sudo apt-get remove marinara-engine-desktop`.
- **Linux, AppImage:** zakończ pracę aplikacji, a potem usuń plik.

Dane zostają na komputerze, więc późniejsza instalacja znowu je znajdzie. Żeby usunąć także dane, usuń folder `Marinara Engine`, w którym leży folder danych (zobacz [Gdzie są dane i ustawienia](#find-your-data-and-settings)). Jeśli folder danych został przeniesiony, usuń także jego. Zanim to zrobisz, poszukaj `FILE_STORAGE_DIR` w pliku `.env` w folderze danych, a także w zmiennych środowiskowych komputera, jeśli mogło tam zostać ustawione. Wartość ze środowiska [ma pierwszeństwo](../CONFIGURATION.md#edit-the-env-file). Jeśli wskazuje folder w innym miejscu, postacie i czaty są właśnie tam, więc usuń również ten folder.

> **Ostrzeżenie:** Usunięcie tych folderów usuwa twoje postacie i czaty. Najpierw [pobierz kopię zapasową](../data/backup-and-restore.md#download-backup).

Na komputerze Mac zostaje też folder `~/Library/Caches/marinara-engine-desktop-updater`. Zawiera ostatnią pobraną aktualizację i możesz go usunąć.

## Kiedy coś pójdzie nie tak

Zobacz [Problemy z aplikacją desktopową](../TROUBLESHOOTING.md#desktop-app-problems).

## Powiązane przewodniki

- [Instalacja aplikacji Marinara Engine](../INSTALLATION.md)
- [Aktualizacja aplikacji Marinara Engine](../UPGRADING.md)
- [Dostęp zdalny: logowanie i lista dozwolonych adresów IP](../REMOTE_ACCESS.md)
- [Gdzie Marinara przechowuje dane](../data/where-data-is-stored.md)
