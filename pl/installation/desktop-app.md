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

<a id="use-the-tray-icon"></a>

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

Jeśli uruchamiasz model na tym komputerze, wyłącz **Hardware acceleration**, żeby zostawić mu pamięć karty graficznej. Okno rysuje wtedy procesor, więc aplikacja włącza też [**Reduce motion and effects**](../appearance/appearance-settings.md#other-app-style-controls) (ograniczenie animacji i efektów otoczenia). To ustawienie działa też na innych urządzeniach, które otwierają tę samą kopię aplikacji Marinara Engine.

Żeby zachować efekty, wyłącz **Reduce motion and effects** w **Settings → Appearance → App Style** (ustawienia, wygląd, styl aplikacji). Aplikacja włączy to ustawienie ponownie dopiero wtedy, gdy następnym razem wyłączysz **Hardware acceleration**. Gdy włączysz **Hardware acceleration** z powrotem, efekty też wrócą, chyba że to ustawienie zostało zmienione ręcznie.

Jeśli w twoim systemie Linux nie widać ikony, uruchom aplikację jeszcze raz, a okno wróci. Żeby zakończyć jej pracę, naciśnij <kbd>Ctrl</kbd>+<kbd>Q</kbd>.

Żeby nadać aplikacji inną ikonę, użyj ustawienia [**App icon**](../appearance/appearance-settings.md#app-icon) (ikona aplikacji) w **Settings → Appearance → App Style**. Ikona na pasku menu systemu macOS się nie zmienia.

Menu i własne komunikaty aplikacji są w języku wybranym w **Settings → General → App Behavior → Language** (ustawienia, ogólne, zachowanie aplikacji, język).

<a id="update-the-app"></a>

## Aktualizacja aplikacji

Aplikacja szuka nowej wersji przy uruchomieniu. Jeśli zostawiasz ją włączoną, możesz to sprawdzić od razu opcją **Check for updates now** w menu ikony w zasobniku. Aplikacja niczego nie pobiera bez twojej zgody, a aktualizacja nie rusza folderu danych.

1. Gdy aplikacja poinformuje o nowej wersji, kliknij **Install and restart** (Zainstaluj i uruchom ponownie). Po kliknięciu **Later** (Później) nowa wersja czeka w menu ikony w zasobniku.
2. Poczekaj, aż aplikacja ją pobierze. Marinara działa w tym czasie dalej. Potem zatrzymuje się, co przerywa pisaną właśnie odpowiedź, i uruchamia się ponownie w nowej wersji.

Żeby wyłączyć automatyczne sprawdzanie, wyłącz **Check for updates automatically** w menu ikony w zasobniku. Aplikacja szuka wtedy nowej wersji tylko po wybraniu **Check for updates now**.

Instalacja z pliku `.deb` nie potrafi podmienić się sama, tak samo jak AppImage w folderze, w którym nie może zapisywać. Aplikacja proponuje wtedy **Open the download page** (Otwórz stronę pobierania). Pobierz nową wersję, zakończ pracę aplikacji i zainstaluj nową wersję na obecnej.

<a id="switch-to-a-pre-release-channel"></a>

## Przełącz na kanał przedpremierowy

Aplikacja przychodzi z kanałem **Latest Stable**, czyli najnowszym wydaniem. Możesz przełączyć ją na gałąź przedpremierową, taką jak **Staging/UAT**, aby wypróbować nowe funkcje przed ich wydaniem. Wersje przedpremierowe mogą być niedokończone.

1. Otwórz **Settings → Advanced → Server & Updates** (Ustawienia → Zaawansowane → Serwer i aktualizacje) i znajdź **Release Channel** (kanał wydań).
2. Wybierz kanał. Wiersz pod spodem mówi, czym jest ten kanał.
3. Kliknij **Switch channel** (zmień kanał), a potem **Accept** (akceptuj) w pytaniu aplikacji.
4. Kliknij **Restart now** (uruchom ponownie teraz) albo **Later** (później), aby przełączyć się przy następnym uruchomieniu aplikacji.

Pierwsze uruchomienie na nowym kanale trwa dziesięć minut lub dłużej. Aplikacja pobiera gałąź z GitHuba, sprawdza każdy plik, a potem instaluje ją i buduje w oknie, które pokazuje postęp. Następnie Marinara uruchamia się na tym kanale, a menu ikony w zasobniku pokazuje **Channel:** (kanał) z jego nazwą.

Gdy kanał zapisuje dane w nowszym formacie przechowywania niż ten, którego używają Twoje dane, aplikacja najpierw kopiuje dane do folderu `storage-backups` w folderze danych i mówi, gdzie jest kopia. Starsze wersje nie potrafią otworzyć danych w nowszym formacie, więc zachowaj tę kopię, dopóki nie masz pewności, że chcesz zostać.

<a id="update-a-pre-release-channel"></a>

### Zaktualizuj kanał przedpremierowy

Przy każdym uruchomieniu aplikacja sprawdza, czy gałąź kanału ma nowszą wersję, i pyta przed aktualizacją. Kanał sprawdza dopiero wtedy, gdy sama aplikacja jest aktualna. Kliknij **Update** (aktualizuj), aby zbudować nową wersję, gdy Marinara działa dalej. Po zbudowaniu Marinara uruchamia się ponownie. Po wybraniu **Later** aplikacja zapyta znowu przy kolejnej nowszej wersji albo gdy wybierzesz **Check for updates now** w menu ikony w zasobniku.

<a id="go-back-to-latest-stable"></a>

### Wróć do Latest Stable

Wybierz **Latest Stable** w **Release Channel**, kliknij **Switch channel**, a potem uruchom aplikację ponownie. Przy następnym uruchomieniu aplikacja usuwa pliki kanału.

Jeśli kanał zapisał już Twoje dane w nowszym formacie przechowywania, aplikacja odmawia powrotu, bo Latest Stable nie potrafi otworzyć tych danych. Zostań na kanale, dopóki Latest Stable go nie dogoni, albo przywróć kopię z `storage-backups`.

Jeśli budowanie kanału się nie uda albo kanał się nie uruchomi, Marinara przy tym uruchomieniu działa na Latest Stable, mówi dlaczego i próbuje ponownie przy następnym uruchomieniu. Kanał i [tryb kodu źródłowego](#let-professor-mari-change-marinaras-own-code) nie mogą być włączone jednocześnie: przełączenie na kanał wyłącza tryb kodu źródłowego.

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
4. Aplikacja pyta: **Do you want to remove the old folder?** (Czy chcesz usunąć stary folder?) Kliknij **Keep old folder** (Zachowaj stary folder), żeby go zachować. Możesz go później usunąć samodzielnie.

> **Ostrzeżenie:** **Remove old folder** (Usuń stary folder) usuwa ten folder i wszystko, co w nim jest.

Jeśli przenoszenie się nie uda albo je anulujesz, aplikacja dalej używa starego folderu.

Jeśli `FILE_STORAGE_DIR` w pliku `.env` trzyma czaty, postacie i ustawienia w folderze poza folderem danych, ten folder zostaje na swoim miejscu. Aplikacja informuje o tym przed przeniesieniem.

W systemie Windows nowy folder na drugim dysku przejmuje uprawnienia miejsca, w którym powstaje. Inni użytkownicy tego komputera mogą wtedy mieć do niego dostęp.

<a id="let-other-devices-connect"></a>

## Dostęp dla innych urządzeń

Aplikacja desktopowa odpowiada tylko własnemu komputerowi, chyba że wiersz `HOST` w jej pliku `.env` stanowi inaczej. Programy uruchamiające z wcześniejszych instalacji pozwalają na połączenia z twojej sieci bez tego wiersza. Dlatego te kroki mogą być potrzebne nawet wtedy, gdy telefon łączył się dotąd bez nich. Jeśli dane zostały skopiowane z wcześniejszej instalacji, a w jej pliku `.env` był wiersz `HOST`, aplikacja go używa.

1. Otwórz plik `.env` z folderu danych w edytorze tekstu.
2. Dodaj ten wiersz albo zmień wiersz `HOST`, który już tam jest. Potem zapisz plik.

   ```env
   HOST=0.0.0.0
   ```

3. W aplikacji kliknij **Restart Server** (Uruchom ponownie serwer) w **Settings → Advanced → Server & Updates** (ustawienia, zaawansowane, serwer i aktualizacje).
4. Ustaw logowanie. Zobacz [Dostęp zdalny](../REMOTE_ACCESS.md#option-1-login-recommended).

Sekcja **Settings → Advanced → Access** (ustawienia, zaawansowane, dostęp) pokazuje potem adres dla telefonu i jego kod QR. Dalsze kroki znajdziesz w sekcji [Dostęp z telefonu lub tabletu](../REMOTE_ACCESS.md#access-from-a-phone-or-tablet).

<a id="let-professor-mari-change-marinaras-own-code"></a>

## Zmiany w kodzie aplikacji Marinara z asystentką Professor Mari

Tryb kodu źródłowego jest dla osób, które chcą, żeby [Professor Mari](../home/professor-mari.md) zmieniała działanie samej aplikacji Marinara. Aplikacja desktopowa uruchamia wtedy program Marinara z kopii jego kodu źródłowego, czyli plików, z których powstaje program, a asystentka może edytować tę kopię. Do niczego innego ten tryb nie jest potrzebny. Jest wyłączony, dopóki go nie włączysz.

Zanim zaczniesz, sprawdź, czy na dysku z plikiem `desktop-settings.json` są wolne 4 GB (zobacz [Gdzie są dane i ustawienia](#find-your-data-and-settings)). Około 2,5 GB z tego pozostaje zajęte.

<a id="turn-on-source-mode"></a>

### Włączanie trybu kodu źródłowego

1. W oknie samej aplikacji otwórz **Settings → Advanced → Source mode** (ustawienia, zaawansowane, tryb kodu źródłowego). W przeglądarce tej sekcji nie widać.
2. Włącz **Run Marinara Engine from its source** (Uruchamiaj Marinara Engine z kodu źródłowego). Aplikacja pyta **Turn on source mode?** (Włączyć tryb kodu źródłowego?) i mówi, co pobierze.
3. Kliknij **Accept** (Zaakceptuj). Wcześniej aplikacja niczego nie pobiera, a **Decline** (Odrzuć) niczego nie zmienia.
4. Poczekaj. Aplikacja pobiera kod źródłowy z serwisu GitHub, a jego biblioteki z rejestru npm, czyli publicznego zbioru bibliotek dla programów. Razem to około 650 MB. Potem kompiluje kopię. Może to potrwać dziesięć minut lub dłużej. Marinara działa w tym czasie dalej, a **Cancel** w oknie postępu przerywa całość.
5. Po zakończeniu Marinara uruchamia się ponownie, co przerywa pisaną właśnie odpowiedź. Sekcja pokazuje wtedy **On. Marinara Engine runs from the copy of its source.** (Włączone. Marinara Engine działa z kopii swojego kodu źródłowego.)

Postacie, czaty i ustawienia pozostają bez zmian. Obie wersje używają tego samego folderu danych.

Jeśli się nie udało, aplikacja mówi dlaczego, a Marinara działa dalej w wersji wbudowanej. Włącz przełącznik ponownie, żeby kontynuować od miejsca, w którym proces się zatrzymał.

### Włączanie przez asystentkę Professor Mari

Poproś asystentkę Professor Mari o zmianę w kodzie samej aplikacji Marinara, na przykład o inny kolor przycisku. Aplikacja pokazuje to samo pytanie na komputerze, na którym działa, a nad nim powód podany przez asystentkę. Kliknij **Accept** albo **Decline**.

Po ponownym uruchomieniu asystentka nie kontynuuje sama. Napisz do niej jeszcze raz, gdy Marinara znowu działa. Po kliknięciu **Decline** jej prośby przez dziesięć minut nie pokazują nowego pytania. Przełącznik w **Settings** działa od razu.

### Kompilowanie kopii po zmianie

Zmiana w kopii zaczyna działać, gdy aplikacja skompiluje ją ponownie. Professor Mari sama uruchamia kompilację, gdy coś zmieni. Po własnej zmianie kliknij **Build again** (Skompiluj ponownie) w **Settings → Advanced → Source mode**.

**Settings → Advanced → Source mode** pokazuje, gdzie jest kopia. Leży w folderze `source`, obok pliku `desktop-settings.json` (zobacz [Gdzie są dane i ustawienia](#find-your-data-and-settings)). Nie należy do folderu danych, więc kopia zapasowa jej nie zawiera.

<a id="if-a-build-fails"></a>

### Gdy kompilacja się nie uda

Aplikacja mówi, co się nie udało, i uruchamia wersję wbudowaną. Tryb kodu źródłowego pozostaje włączony, a z kopii nic nie jest usuwane. To samo dzieje się, gdy zmieniona kopia zatrzymuje się zaraz po uruchomieniu.

- Poproś asystentkę Professor Mari o naprawienie zmiany. Może przeczytać, co się nie udało, i nadal ma dostęp do kopii.
- Albo cofnij zmianę w kopii, a potem kliknij **Build again**.

Aplikacja odrzuca zmianę, która zapisywałaby twoje dane w sposób nieczytelny dla wersji wbudowanej. Marinara działa wtedy dalej tak jak przedtem.

### Gdy aplikacja się aktualizuje

Aplikacja aktualizuje się jak zawsze, a zmiany w twojej kopii są nanoszone na nową wersję. Jeśli tryb kodu źródłowego jest włączony, po aktualizacji dzieje się to:

1. Marinara uruchamia wersję wbudowaną, więc od razu możesz korzystać z aplikacji.
2. Aplikacja pobiera kod źródłowy nowej wersji i nanosi na niego zmiany. Okno postępu pokazuje, na jakim jest etapie. **Cancel** przerywa to na razie.
3. Gdy nowa kopia jest skompilowana, Marinara uruchamia się ponownie, co przerywa pisaną właśnie odpowiedź. Potem działa z nowej kopii, a aplikacja usuwa starą.

Pobieranie obejmuje około 150 MB oraz biblioteki, które są nowe w tej wersji. Potrzeba na to 2 GB wolnego miejsca. Jeśli nie masz połączenia z internetem albo klikniesz **Cancel**, aplikacja zachowuje starą kopię i próbuje ponownie przy następnym uruchomieniu.

Jeśli tryb kodu źródłowego jest wyłączony, aplikacja niczego nie pobiera po aktualizacji. Twoje zmiany są nanoszone na nową wersję, gdy ponownie włączysz tryb kodu źródłowego.

### Gdy zmiana powoduje konflikt z nową wersją

Nowa wersja może zawierać inny tekst w tych samych wierszach, w których są twoje zmiany lub zmiany asystentki Professor Mari. Aplikacja wymienia wtedy te pliki, najwyżej dziesięć, i nie nanosi żadnej z twoich zmian. Plik `logs/server.log` w folderze danych wymienia je wszystkie. Marinara działa w wersji wbudowanej, tryb kodu źródłowego jest wyłączony, a stara kopia pozostaje bez zmian.

1. Kliknij **Accept** w tym komunikacie, żeby kontynuować bez zmian w tych plikach. Wszystkie pozostałe zmiany są nanoszone na nową wersję. Żeby zrobić to później, ponownie włącz tryb kodu źródłowego. Aplikacja wymienia te same pliki, zanim zaakceptujesz.
2. Gdy Marinara działa z nowej kopii, poproś asystentkę Professor Mari, żeby ponownie wprowadziła brakujące zmiany. Znajdzie je w folderze `left-out-changes` nowej kopii, obok plików w ich postaci sprzed zmiany. Sekcja **Settings → Advanced → Source mode** pokazuje, gdzie jest ten folder.
3. Usuń folder `left-out-changes`, gdy nie będzie już potrzebny.

Aplikacja zachowuje też starą kopię ze wszystkimi zmianami w folderze `source`, obok pliku `desktop-settings.json`. Folder ma w nazwie numer starej wersji. Możesz go usunąć razem z folderem o tej samej nazwie z końcówką `.tools`.

Zmiana może też zostać naniesiona bez konfliktu, ale nie działać z nową wersją, przez co nowa kopia początkowo nie daje się skompilować albo uruchomić. Aplikacja zachowuje wtedy również starą kopię. Zobacz [Gdy kompilacja się nie uda](#if-a-build-fails).

### Wyłączanie trybu kodu źródłowego

1. Wyłącz **Run Marinara Engine from its source** w **Settings → Advanced → Source mode**.
2. Kliknij **Accept**. Marinara uruchamia się ponownie i działa w wersji wbudowanej.

Kopia zostaje na dysku razem ze zmianami, a aplikacja używa jej znowu, gdy włączysz tryb kodu źródłowego. Żeby zwolnić miejsce, wyłącz tryb kodu źródłowego, a potem usuń folder `source`.

## Czym różni się od uruchamiania ze źródeł

- **Professor Mari** nie może czytać ani zmieniać plików programu, uruchamiać poleceń powłoki ani instalować bibliotek. Aplikacja nie ma plików programu, które mogłaby zmieniać, dopóki nie włączysz [trybu kodu źródłowego](#let-professor-mari-change-marinaras-own-code). Asystentka nadal tworzy i edytuje postacie, persony, lorebooki i presety.
- **Claude (Subscription)** ma przycisk **Sign in** (Zaloguj się), dopóki Claude Code, czyli program, z którego korzysta to połączenie, nie jest zalogowany. Przycisk widać tylko we własnym oknie aplikacji, a nie w przeglądarce.
- **Claude Code** nie jest częścią aplikacji. Marinara używa programu z twojego komputera, jeśli jest wystarczająco nowy. W przeciwnym razie pobiera własną kopię, gdy pierwszy raz przetestujesz konto albo go użyjesz. Zobacz [Kiedy Marinara pobiera Claude Code](../connections/subscription-clis.md#when-marinara-downloads-claude-code).
- **Na komputerze Mac z procesorem Intel** nie działają małe modele lokalne dla funkcji Memory Recall, zamiany mowy na tekst, głosów i czytnika nastroju awatarów. W przypadku trzech pierwszych możesz zamiast tego użyć konta w usłudze.
- **Speech-to-text** (zamiana mowy na tekst), czyli przycisk mikrofonu w polach wpisywania czatu, nie działa w oknie aplikacji. Wybierz **Open in browser** w menu ikony w zasobniku i dyktuj tam, w przeglądarce, która to obsługuje, na przykład Chrome lub Safari. Na komputerze Mac aplikacja w ogóle nie może używać mikrofonu.
- **Sprawdzanie pisowni** w systemach Windows i Linux dopasowuje się do języka systemu i działa bez połączenia z internetem w językach: angielskim, francuskim, niemieckim, hindi, koreańskim, polskim, portugalskim, rosyjskim i hiszpańskim. Dla innych języków w systemie Linux nie ma sprawdzania pisowni, a Windows używa własnego, jeśli dany język jest w nim zainstalowany. System macOS używa własnego sprawdzania pisowni.
- **Kliknij prawym przyciskiem myszy** podkreślone słowo i wybierz sugerowaną pisownię albo **Add to dictionary** (Dodaj do słownika). W systemach macOS i Windows **Add to dictionary** dodaje słowo także do systemowego słownika, z którego korzystają inne programy. W każdym polu tekstowym kliknięcie prawym przyciskiem myszy pokazuje **Cut** (Wytnij), **Copy** i **Paste** (Wklej).
- **Aktualizacje** pochodzą z samej aplikacji. W panelu **Settings** jest pozycja **Release Channel** (kanał wydań), ale nie ma **Apply Update** (wgranie aktualizacji). Zobacz [Przełącz na kanał przedpremierowy](#switch-to-a-pre-release-channel).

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
