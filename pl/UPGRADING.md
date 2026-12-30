# Aktualizacja aplikacji Marinara Engine

Zaktualizuj aplikację Marinara Engine do nowszej wersji, sprawdzaj dostępność aktualizacji w samej aplikacji i wróć do starszej wersji, gdy coś się zepsuje. Czaty i ustawienia zostają zachowane przy aktualizacji.

## Którą metodę aktualizacji wybrać?

| Sposób instalacji | Sposób aktualizacji |
| --- | --- |
| Aplikacja desktopowa | Kliknij **Install and restart** (Zainstaluj i uruchom ponownie), gdy aplikacja o to zapyta. Zobacz [Aplikacja desktopowa](#desktop-app). |
| Aplikacja na system Android | Zaktualizuj ją tam, skąd ją masz. Zobacz [Aplikacja na system Android](#android-app). |
| Docker lub Podman | Pobierz nowy obraz i uruchom kontener ponownie. Zobacz [Docker lub Podman](#docker-or-podman). |
| Instalator dla systemu Windows lub `start.bat` | Zamknij aplikację Marinara i otwórz ją ponownie. Zobacz [Windows](#windows). |
| `start.sh` w systemie macOS lub Linux | Uruchom ponownie `./start.sh`. Zobacz [macOS i Linux](#macos-and-linux). |
| Termux w systemie Android | Uruchom program uruchamiający albo użyj pliku APK dla środowiska Termux. Zobacz [Android (Termux)](#android-termux). |
| Aplikacja na iPhone'a lub iPada | Gdy będzie w App Store, aktualizacje będą przychodzić stamtąd. Zobacz [iPhone i iPad](#iphone-and-ipad). |
| iPhone lub iPad w przeglądarce Safari | Zaktualizuj urządzenie, na którym działa Marinara. Zobacz [iPhone i iPad](#iphone-and-ipad). |

Wiersze Windows, `start.sh` i Termux opisują wcześniejsze sposoby korzystania z aplikacji Marinara. Wersja 3.0 jest dla nich ostatnia. Aby przejść na aplikację, zobacz [Przeniesienie istniejącej instalacji do aplikacji](#move-an-existing-install-into-an-app).

<a id="back-up-first"></a>

## Najpierw kopia zapasowa

Zrób kopię zapasową przed każdym większym skokiem między wersjami i zawsze przed ewentualnym powrotem do starszej wersji.

1. Otwórz panel **Settings** (Ustawienia).
2. Przejdź do zakładki **Data** (Dane).
3. Znajdź sekcję **Backup & restore** (kopia zapasowa i przywracanie).
4. Kliknij przycisk **Download backup** (pobranie kopii zapasowej).
5. Zapisz plik `.zip` w bezpiecznym miejscu.

Na czas pracy przycisk pokazuje **Creating backup…**. Po zakończeniu przeglądarka zapisuje archiwum `.zip` z danymi. Przywracanie opisuje przewodnik [Kopia zapasowa i przywracanie danych aplikacji Marinara](data/backup-and-restore.md).

## Aktualizacja według platformy

Wybierz sekcję pasującą do sposobu, w jaki aplikacja Marinara została zainstalowana. Kopia Git to kopia zainstalowana narzędziem Git. Obejmuje to instalację z instalatora dla systemu Windows i każdą kopię utworzoną poleceniem `git clone`.

<a id="desktop-app"></a>

### Aplikacja desktopowa

Aplikacja szuka nowej wersji przy uruchomieniu.

1. Gdy aplikacja poinformuje o nowej wersji, kliknij **Install and restart**.
2. Poczekaj, aż pobierze nową wersję, zatrzyma aplikację Marinara i uruchomi się ponownie.

Instalacja z pliku `.deb` w systemie Linux nie potrafi podmienić się sama. Proponuje wtedy **Open the download page** (Otwórz stronę pobierania). Ten przypadek, sprawdzanie od razu i wyłączanie sprawdzania opisuje sekcja [Aktualizacja aplikacji](installation/desktop-app.md#update-the-app).

<a id="android-app"></a>

### Aplikacja na system Android

Aplikacja nie szuka nowych wersji sama. Nową wersję pobierz stamtąd, skąd masz aplikację:

- Jeśli aplikacja została zainstalowana z Google Play, aktualizuje ją Google Play.
- Jeśli aplikacja została zainstalowana z pliku z serwisu GitHub, na telefonie [pobierz najnowszą aplikację na system Android](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk). Otwórz pobrany plik i pozwól systemowi Android zainstalować go na obecnej aplikacji.

> **Ostrzeżenie:** Nie usuwaj najpierw aplikacji. Razem z nią Android usuwa twoje czaty i postacie.

### Windows

Program uruchamiający aktualizuje aplikację Marinara, gdy ją uruchamiasz.

> **Uwaga:** Wersja 3.0 jest ostatnią wersją dla instalatora dla systemu Windows i skryptu `start.bat`. Jak otrzymywać późniejsze wersje, opisuje sekcja [Przeniesienie istniejącej instalacji do aplikacji](#move-an-existing-install-into-an-app).

1. Zamknij aplikację Marinara Engine.
2. Otwórz ją ponownie skrótem na pulpicie lub w menu Start albo uruchom `start.bat`.

Program uruchamiający pobiera najnowszy kod, doinstalowuje to, co się zmieniło, przebudowuje aplikację i uruchamia nową wersję. Jeśli w kodzie są twoje własne zmiany, odkłada je na bok i po aktualizacji przywraca na miejsce. Jeśli to się nie uda, zostawia obecną wersję i wypisuje informację. Przed aktualizacją kopiuje dane, a aktualizację, która prowadziłaby do wersji zbyt starej, by odczytać twoje dane, pomija (zobacz [Powrót do starszej wersji](#downgrading-to-an-older-version)). Kopia pomija automatyczne kopie zapasowe (archiwa zip `marinara-automatic-backup` w folderze `backups/` wewnątrz folderu danych). Pozostałe kopie zapasowe z tego folderu są jednak kopiowane.

Żeby jednorazowo pominąć aktualizację, uruchom `start.bat --skip-update`. Żeby zostać na zainstalowanej wersji przy kolejnych uruchomieniach, ustaw `AUTO_UPDATE_ENABLED=false` w pliku `.env` projektu. Wyłącza to tylko automatyczne aktualizacje. Polecenia ręczne i **Settings → Advanced → Server & updates → Check for updates** (ustawienia, zaawansowane, serwer i aktualizacje, sprawdzenie aktualizacji) działają dalej.

Jeśli program uruchamiający zgłasza, że Node.js jest za stary, zainstaluj Node.js 24 LTS (Long Term Support, czyli zalecane stabilne wydanie) i uruchom aplikację Marinara ponownie. Możesz też pobrać najnowszy instalator ze strony GitHub Releases i go uruchomić.

<a id="macos-and-linux"></a>

### macOS i Linux

> **Uwaga:** Wersja 3.0 jest ostatnią wersją dla skryptu `start.sh`. Jak otrzymywać późniejsze wersje, opisuje sekcja [Przeniesienie istniejącej instalacji do aplikacji](#move-an-existing-install-into-an-app).

1. Zamknij aplikację Marinara Engine.
2. Uruchom program uruchamiający z folderu aplikacji Marinara.

```bash
./start.sh
```

Program uruchamiający pobiera najnowszy kod, doinstalowuje zmienione zależności, przebudowuje aplikację i uruchamia nową wersję. Użyj `./start.sh --skip-update`, żeby jednorazowo pominąć aktualizację, albo ustaw `AUTO_UPDATE_ENABLED=false` w pliku `.env`, żeby wyłączyć automatyczne aktualizacje. Jeśli Node.js jest za stary, zainstaluj Node.js 24 LTS i jeszcze raz uruchom program uruchamiający.

<a id="docker-or-podman"></a>

### Docker lub Podman

Kontenery aktualizuje się przez pobranie nowego obrazu, a nie przez program uruchamiający. Zrób kopię zapasową, a potem uruchom to polecenie w folderze, w którym leży plik Compose.

```bash
docker compose pull && docker compose up -d
```

W przypadku narzędzia Podman użyj zamiast tego `podman compose`. Obrazy wydań to `ghcr.io/pasta-devs/marinara-engine:X.Y.Z` i `:latest` oraz odpowiadające im tagi `-lite`. Pobranie obrazu nie rusza danych w woluminie `marinara-data`. Zobacz [Uruchamianie w kontenerze](installation/containers.md).

### Android (Termux)

Termux to aplikacja na system Android, w której działa mały system Linux dla aplikacji Marinara. Program uruchamiający w środowisku Termux aktualizuje aplikację Marinara przy każdym uruchomieniu.

> **Uwaga:** Wersja 3.0 jest ostatnią wersją dla środowiska Termux i pliku APK dla środowiska Termux. Jak otrzymywać późniejsze wersje, opisuje sekcja [Przeniesienie istniejącej instalacji do aplikacji](#move-an-existing-install-into-an-app).

1. Otwórz aplikację Termux.
2. Uruchom program uruchamiający.

```bash
cd Marinara-Engine
./start-termux.sh
```

Program uruchamiający aktualizuje kod, w razie potrzeby podnosi wersję środowiska Node.js, przebudowuje aplikację i uruchamia serwer. Jeśli aktualizacja coś psuje i chcesz zostać na obecnej kopii, dodaj `--skip-update`. Żeby wyłączyć automatyczne aktualizacje, ustaw `AUTO_UPDATE_ENABLED=false` w pliku `.env` projektu.

Jeśli korzystasz z pliku APK dla środowiska Termux, [pobierz jego najnowszą wersję](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android.apk), `marinara-engine-android.apk`, i otwórz ją, żeby Android zaktualizował aplikację. Następnie otwórz aplikację Marinara Engine i dotknij **Install / Start Marinara**, żeby zaktualizować i uruchomić kopię w środowisku Termux. Aktualizacja nigdy nie prosi o poświadczenia podpisu ani o sekret.

<a id="iphone-and-ipad"></a>

### iPhone i iPad

**Aplikacja na iPhone'a i iPada:** aplikacja działa na samym urządzeniu. Jest w fazie testów i trafi do App Store, gdy Apple ją zatwierdzi. Potem aktualizacje będą przychodzić z App Store. Zobacz [Aktualizacja aplikacji](installation/iphone-app.md#update-the-app). Jeśli aplikacja pokazuje aplikację Marinara z innego urządzenia, zaktualizuj też aplikację Marinara na tamtym urządzeniu.

> **Ostrzeżenie:** Nie usuwaj aplikacji, żeby ją zaktualizować. Razem z nią iOS usuwa twoje czaty i postacie.

**Safari lub ikona na ekranie początkowym:** Marinara działa na innym urządzeniu. Ikona to PWA, czyli strona internetowa zapisana na ekranie początkowym, która otwiera się jak aplikacja.

1. Zaktualizuj komputer, host kontenera albo urządzenie z systemem Android, na którym działa serwer Marinara. Skorzystaj z odpowiedniej sekcji powyżej.
2. Odśwież aplikację z ekranu głównego albo kartę w przeglądarce Safari.

Jeśli Safari wciąż pokazuje starszą wersję, zainstaluj PWA ponownie. Zobacz [Czyszczenie i ponowna instalacja aplikacji PWA](installation/ios-pwa.md#clearing-and-reinstalling-the-pwa).

<a id="manual-update-git-copy-no-launcher"></a>

### Ręczna aktualizacja (kopia Git, bez programu uruchamiającego)

Użyj tej metody, jeśli uruchamiasz kopię Git poleceniem `pnpm start` zamiast programem uruchamiającym. Wpisuj te polecenia w folderze aplikacji Marinara.

1. Pobierz najnowszy kod stabilny.

```bash
git fetch origin +refs/heads/main:refs/remotes/origin/main
```

2. Przejdź na niego.

```bash
git merge --ff-only origin/main || git checkout --detach origin/main
```

3. Zainstaluj ponownie zależności, przebuduj aplikację i ją uruchom.

```bash
pnpm install --force --frozen-lockfile
pnpm build
pnpm start
```

W przypadku wersji testowej (staging) uruchom te dwa polecenia zamiast kroków 1 i 2:

```bash
git fetch origin +refs/heads/staging:refs/remotes/origin/staging
git checkout -B staging origin/staging
```

> **Ostrzeżenie:** Wersje staging to przedpremierowe wersje testowe. Zanim ich użyjesz, zrób kopię zapasową danych.

<a id="move-an-existing-install-into-an-app"></a>

## Przeniesienie istniejącej instalacji do aplikacji

Wersja 3.0 jest ostatnią wersją dla instalatora dla systemu Windows, programów uruchamiających `start.bat` i `start.sh` oraz środowiska Termux. Późniejsze wersje są dostępne jako aplikacja desktopowa, aplikacja na system Android i aplikacja na telefon iPhone oraz w kontenerze Docker. Uruchamianie aplikacji Marinara bez okna (headless), na przykład na serwerze lub urządzeniu NAS, jest nadal obsługiwane w kontenerze Docker lub Podman. [Ręczna instalacja z kodu źródłowego](installation/macos-linux.md#manual-setup-without-the-launcher) pozostaje dostępna.

Aplikacje kopiują twoje dane. Istniejąca instalacja zostaje bez zmian, więc możesz do niej wrócić, dopóki jej nie usuniesz.

### Jeśli zostajesz przy wersji 3.0

Instalacja w wersji 3.0 nadal działa, ale nie dostaje późniejszych wersji.

- Program uruchamiający przy każdym starcie wyświetla w terminalu informację. Podaje ona, skąd pobrać aplikację, i zawiera odnośnik do tej sekcji.
- W aplikacji Marinara właściciel widzi baner **Marinara Engine is an app now** (Marinara Engine jest teraz aplikacją) i może go zamknąć. W **Settings → Advanced → Server & updates** pozostają odnośniki do aplikacji i do tej sekcji.
- Gdy nowsza wersja nie zawiera już twojego programu uruchamiającego, program nie wykonuje aktualizacji. Uruchamia wersję, którą masz. **Check for updates** nadal pokazuje nowszą wersję, ale zamiast przycisku **Apply update** widać "No further updates for this way of installing" (koniec aktualizacji dla tego sposobu instalacji).

### Z instalatora dla systemu Windows lub programu uruchamiającego do aplikacji desktopowej

1. Zamknij aplikację Marinara.
2. Zainstaluj aplikację desktopową. Zobacz [Przewodnik instalacji aplikacji desktopowej](installation/desktop-app.md).
3. Uruchom ją. Gdy zapyta **Do you already use Marinara Engine on this computer?** (Czy używasz już Marinara Engine na tym komputerze?), kliknij **Bring my data** (Skopiuj moje dane) i wybierz folder istniejącej instalacji.

Co aplikacja kopiuje i co warto sprawdzić, opisuje sekcja [Kopiowanie danych z wcześniejszej instalacji](installation/desktop-app.md#bring-your-data-from-an-earlier-install). Jeśli otwierasz na telefonie aplikację Marinara z tego komputera, wykonaj też kroki z sekcji [Dostęp dla innych urządzeń](installation/desktop-app.md#let-other-devices-connect).

### Z programu uruchamiającego do kontenera Docker lub Podman

Wybierz ten sposób, jeśli uruchamiasz aplikację Marinara bez okna (headless), na przykład na serwerze. Wybierz go też, jeśli nie ma aplikacji desktopowej dla twojego komputera, na przykład w systemie Linux z procesorem ARM, albo jeśli wolisz kontener.

1. W istniejącej instalacji utwórz kopię zapasową. Zobacz [Najpierw kopia zapasowa](#back-up-first).
2. Zamknij aplikację Marinara.
3. Zainstaluj kontener. Zobacz [Uruchamianie w kontenerze](installation/containers.md).
4. Zaimportuj kopię zapasową w nowej instalacji aplikacji Marinara. Zobacz [Przeniesienie danych na nowy komputer](data/backup-and-restore.md#move-to-a-new-computer).

### Ze środowiska Termux do aplikacji na system Android

Tworzysz kopię zapasową w środowisku Termux i importujesz ją w aplikacji na system Android. Zobacz [Przenoszenie danych ze środowiska Termux](installation/android-app.md#move-your-data-over-from-termux).

### Przejście na aplikację na iPhone'a i iPada

Gdy używasz przeglądarki Safari lub ikony na ekranie początkowym, twoje czaty są na komputerze lub serwerze, na którym działa Marinara. Masz dwie możliwości:

- **Zostawić je tam.** Połącz aplikację z tą aplikacją Marinara. Nie musisz niczego przenosić. Zobacz [Łączenie z aplikacją Marinara na innym urządzeniu](installation/iphone-app.md#connect-to-marinara-on-another-device).
- **Przenieść je na iPhone'a lub iPada.** Potem drugie urządzenie nie jest już potrzebne. Utwórz kopię zapasową na urządzeniu, na którym działa Marinara, i zaimportuj ją w aplikacji. Zobacz [Przenoszenie danych z innej aplikacji Marinara](installation/iphone-app.md#move-your-data-over-from-another-marinara).

## Aktualizacja z poziomu aplikacji

Marinara potrafi sprawdzić w serwisie GitHub, czy jest nowsza wersja. Część instalacji potrafi też wgrać aktualizację prosto z przeglądarki. Aplikacja desktopowa aktualizuje się zamiast tego sama, a aplikacje na telefon nie sprawdzają aktualizacji, więc ta sekcja ich nie dotyczy.

1. Otwórz panel **Settings**.
2. Przejdź do zakładki **Advanced**.
3. Znajdź sekcję **Server & updates** (serwer i aktualizacje).

### Wybór kanału wydań

Lista rozwijana **Release channel** (kanał wydań) określa, które wersje śledzisz.

- **Latest stable**: wydania oznaczone tagiem `vX.Y.Z`. To normalny wybór.
- **Staging/UAT**: przedpremierowe wersje testowe, które mogą być niedokończone. Wybór tej opcji wyświetla ostrzeżenie "Staging builds are pre-release tester builds. Back up your app data before applying them."
- Pojawiają się tu też inne gałęzie przedpremierowe, gdy zespół Marinara je doda, każda z własnym ostrzeżeniem. Lista to plik `release-channels.json` w repozytorium. Instalacje w kontenerze pokazują tylko Latest stable i Staging/UAT, bo tylko te dwa mają obrazy.

Aplikacja na komputer ma własny wybór **Release channel**. Zobacz [Przełącz na kanał przedpremierowy](installation/desktop-app.md#switch-to-a-pre-release-channel). Wszystkie rodzaje instalacji, także aplikacje na telefon i polecenia Git, opisuje [Kanały wydań](installation/release-channels.md).

Gdy wybierzesz inny kanał w przeglądarce na komputerze, na którym działa serwer, przycisk aktualizacji zmienia napis na **Switch to** (przełącz na) z nazwą kanału. Działa nawet wtedy, gdy zwykłe aktualizacje w aplikacji są wyłączone, a na czas pracy pokazuje **Switching…**. Urządzenia zdalne nie mogą tego zrobić, chyba że spełniają opisane niżej warunki przycisku **Apply update**.

### Check for updates

Kliknij przycisk **Check for updates**. Na czas pracy przycisk pokazuje **Checking…**. Pod nim widać pola **Release** (wydanie) z twoją wersją, **Build** (kompilacja) z kodem commita oraz, jeśli jest znana, **Branch** (gałąź).

- Jeśli masz aktualną wersję, zielony wiersz informuje "You're up to date on" razem z kanałem wydań i numerem wersji.
- Jeśli istnieje nowsze wydanie, kafelek pokazuje "vX.Y.Z available" i odnośnik **Release notes** (informacje o wydaniu).
- Jeśli kopia Git jest w tyle, kafelek pokazuje "N commits behind". Commit to jedna zapisana zmiana w kodzie, więc ta liczba może obejmować pracę jeszcze niewydaną.

Wynik sprawdzania wydań jest trzymany w pamięci podręcznej przez około 15 minut, a liczba commitów przez około 5 minut, więc ponowne kliknięcie od razu może pokazać te same liczby.

Jeśli sprawdzanie się nie powiedzie, zobaczysz komunikat "Could not check for updates. Try again later." Zwykle oznacza to problem z siecią albo z serwisem GitHub.

### Apply update

Przycisk **Apply update** (wgranie aktualizacji) aktualizuje kopię Git z poziomu przeglądarki. Pojawia się tylko wtedy, gdy spełnione są wszystkie te warunki:

- Instalacja jest kopią Git. Kontenery i inne instalacje nie mogą wgrywać aktualizacji w ten sposób.
- Gałąź to `main`, `master`, `staging` lub gałąź kanału wydań z listy albo kopia repozytorium jest odłączona (detached). Kopia na każdej innej gałęzi liczy się jako deweloperska kopia repozytorium i Marinara odmawia.
- Właściciel serwera ustawił `UPDATES_APPLY_ENABLED=true` w pliku `.env` serwera.
- Zmienna `UPDATES_APPLY_DISABLED` nie jest ustawiona. Blokuje ona każde wgranie aktualizacji, łącznie ze zmianą kanału, a ustawiają ją programy uruchamiające dla deweloperów.

Do wgrania aktualizacji z komputera, na którym działa serwer, sekret administratora nie jest potrzebny. Otwórz aplikację Marinara pod adresem `http://127.0.0.1:7860` albo `http://localhost:7860`.

Zmieniają to dwa ustawienia:

- Adres udostępniany przez odwrotne proxy lub tunel liczy się jako inne urządzenie. `REQUIRE_AUTH_FOR_LOOPBACK_PROXY=false` sprawia, że tacy goście liczą się jako lokalni, również przy lokalnym pominięciu sekretu administratora. Przy publicznym proxy lub tunelu zostaw to ustawienie włączone.
- `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true` sprawia, że sekretu wymagają nawet żądania lokalne.

Wgrywanie aktualizacji z innego urządzenia jest domyślnie wyłączone. Wymaga wszystkich trzech warunków:

- `UPDATES_ALLOW_REMOTE_APPLY=true` w pliku `.env` serwera.
- `ADMIN_SECRET` ustawiony w pliku `.env` serwera. To drugie hasło do ryzykownych działań.
- Ten sam sekret zapisany na twoim urządzeniu w **Settings → Advanced → Server & updates → Admin access** (ustawienia, zaawansowane, serwer i aktualizacje, dostęp administracyjny).

Kliknij **Apply update**. Gdy serwer pobiera kod, doinstalowuje zależności, przebudowuje aplikację i się wyłącza, przycisk pokazuje **Updating…**. Potem pojawia się komunikat "Update applied successfully. Please relaunch the app to use the new version." Uruchom aplikację Marinara ponownie, żeby dokończyć.

Jeśli to nie zadziałało: gdy przycisku **Apply update** brakuje, Marinara pokazuje dlaczego.

- Instalacje w kontenerze pokazują tag obrazu oraz polecenie `docker compose pull && docker compose up -d` do uruchomienia na hoście.
- Kopie Git z wyłączonym wgrywaniem aktualizacji pokazują ręczne polecenie, które można skopiować.
- Instalacje, których programu uruchamiającego nowa wersja już nie zawiera, pokazują "No further updates for this way of installing". Zobacz [Przeniesienie istniejącej instalacji do aplikacji](#move-an-existing-install-into-an-app).
- Pozostałe instalacje pokazują odnośnik **Download** (pobranie) do wydania w serwisie GitHub.

<a id="refresh-the-app-in-your-browser"></a>

## Odświeżenie aplikacji w przeglądarce

Przycisk **Refresh app** (odświeżenie aplikacji) znajduje się w tej samej sekcji **Server & updates**. Nie aktualizuje serwera. Usuwa service workera (mały skrypt, dzięki któremu przeglądarka pokazuje powiadomienia) oraz wszystko, co starsza wersja aplikacji Marinara Engine zapisała na jej potrzeby, a potem wczytuje aktualną wersję strony. Czaty i ustawienia zostają.

Użyj go, gdy aplikacja wygląda na starą albo pokazuje pustą stronę, choć serwer jest już zaktualizowany. Na czas pracy przycisk pokazuje **Refreshing…**.

<a id="your-data-and-optional-downloads"></a>

## Twoje dane i opcjonalne pobieranie

Aktualizacja podmienia kod aplikacji, a nie folder z danymi ani wolumin `marinara-data`. Czaty, postacie, persony, lorebooki, presety, połączenia i ustawienia zostają na miejscu. Gdzie leżą dane, opisuje przewodnik [Kopia zapasowa i przywracanie danych aplikacji Marinara](data/backup-and-restore.md).

- **Wiek i warunki użytkowania.** Instalacja, która jeszcze o to nie pytała, po aktualizacji raz pyta, czy masz ukończone 18 lat, i wyświetla warunki użytkowania. Zobacz [Potwierdzenie wieku i akceptacja warunków](home/welcome.md#confirm-your-age-and-accept-the-terms). Do czasu odpowiedzi czeka tylko strona aplikacji. Serwer działa dalej, razem z automatycznymi aktualizacjami i połączeniami gości w trybie wieloosobowym.
- **Pakiety opcjonalne.** Przy aktualizacji z wersji, która miała wbudowanych agentów, mapy, rozmowy i gry trybu Conversation od twórców aplikacji, pierwsze uruchomienie pobiera odpowiadające im pakiety opcjonalne. Wybory, ustawienia i historia zostają zachowane. Zadbaj o to, żeby przy tym pierwszym uruchomieniu serwer miał dostęp do sieci. Jeśli źródło pobierania jest nieosiągalne, Marinara próbuje ponownie przy kolejnym starcie i niczego nie usuwa.
- **Język przewodników.** Jeśli korzystasz z pobranego języka dokumentacji (**Settings → General → Documentation language** (ustawienia, ogólne, język dokumentacji)), pierwsze uruchomienie po aktualizacji go odświeża. Jeśli źródło jest nieosiągalne, Marinara zostawia zainstalowany pakiet, brakujące przewodniki pokazuje po angielsku i próbuje ponownie przy następnym starcie.
- **Konta Music & sound effects.** Przy aktualizacji z wersji bez tego typu konta każde konto Audio z włączonym generowaniem zyskuje osobne konto Music & sound effects. Dawne samodzielne ustawienia ElevenLabs dla trybu Game mode mogą utworzyć własne konto, więc może być ich więcej niż jedno. Konta mowy i przypisania głosów pozostają bez zmian, a zapisane identyfikatory kont Game się nie zmieniają. Generowanie działa tylko wtedy, gdy odpowiednie przeniesione konto jest dostępne i ma włączoną opcję muzyki lub efektów dźwiękowych. W przeciwnym razie wybierz inne odpowiednie konto. Usunięcie przeniesionego konta nie odtwarza go przy ponownym uruchomieniu. Endpointy odtworzone z profilu pozostają niedostępne, dopóki ich nie sprawdzisz i nie zapiszesz lokalnie.
- **Połączone czaty.** Powiązania utworzone przed wprowadzeniem wyboru **Out of character** (poza fabułą) / **Part of the story** (część fabuły) nadal działają. Liczą się jako część fabuły, jeśli włączono **Wspólny czas** lub **Zezwalaj na wiadomości prywatne od postaci**, a w przeciwnym razie jako poza fabułą. Zobacz [Połączone czaty](chats/connected-chats.md).
- **Język interfejsu.** Pakiety językowe interfejsu pobiera się osobno i ręcznie. Przy pierwszej aktualizacji z wersji z wbudowanymi tłumaczeniami interfejs wraca do języka angielskiego. Wybierz ponownie swój język w **Settings → General → Language** (ustawienia, ogólne, język). Kolejne aktualizacje zachowują pobrane pakiety. Użyj **Refresh language pack** (odśwież pakiet językowy), żeby pobrać nowe tłumaczenia. Brakujące tłumaczenia pokazują się po angielsku.

<a id="updating-from-250"></a>

## Współdzielone serwery po aktualizacji

Kroki aktualizacji są takie same dla serwera, z którego korzystają inne urządzenia lub inne osoby. Po aktualizacji z wersji 2.5.0 lub starszej sprawdź te punkty:

- **Odwrotne proxy albo tunel na tym samym komputerze.** Goście, których nginx, Caddy, Cloudflare Tunnel, Tailscale Serve lub ngrok przekazują do aplikacji Marinara, liczą się jako zdalni. Bez logowania widzą stronę konfiguracji, a kopie zapasowe i inne chronione działania wymagają sekretu administratora. Zobacz [Odwrotne proxy i tunele na tym samym komputerze](REMOTE_ACCESS.md#reverse-proxies-and-tunnels-on-the-same-computer).
- **Pominięcie logowania w Tailscale.** Bezpośrednie połączenia z adresem Tailscale tego komputera nadal pomijają logowanie. Pozostałe połączenia z `100.64.0.0/10` już go nie pomijają, a odwiedzający przez Tailscale Serve i Funnel muszą się zalogować. Zobacz [Pominięcie dla sieci Tailscale i kontenerów Docker](REMOTE_ACCESS.md#tailscale-and-docker-bypass).
- **Docker z hasłem albo listą dozwolonych adresów.** Gdy ustawiono logowanie (logowanie w aplikacji albo Basic Auth), o logowanie prosi także przeglądarka na komputerze-hoście. To samo dzieje się przy `TRUSTED_AUTH_PROXY`, chyba że łączy się właśnie to proxy. Przy samym `IP_ALLOWLIST` przeglądarka na hoście jest odrzucana, chyba że dopiszesz do listy bramę kontenera, więc użyj logowania. Zobacz [Pominięcie dla sieci Tailscale i kontenerów Docker](REMOTE_ACCESS.md#tailscale-and-docker-bypass).
- **Czaty i profile przeniesione do innej instalacji.** Zapis czatu, profil ustawień ani pełny profil nie przenoszą już do innej instalacji wartości **Discord mirror**, **DeepLX URL** (adres DeepLX), **DeepL API key** (klucz API DeepL) ani **Intiface URL** (adres Intiface). Wpisz je tam ponownie. Twoje własne profile oraz pełny profil przywrócony w tej samej instalacji je zachowują.
- **Zablokowany dostęp po aktualizacji?** Zobacz [Zablokowany dostęp po aktualizacji](REMOTE_ACCESS.md#locked-out-after-updating).

<a id="downgrading-to-an-older-version"></a>

## Powrót do starszej wersji

Starsza kompilacja nie może otworzyć danych zapisanych w nowszym formacie przechowywania. Format przechowywania to numer określający sposób, w jaki Marinara układa dane na dysku. Jest niezależny od numeru wersji i zmienia się tylko wtedy, gdy zmienia się ten układ. Wersja 2.5.4 używa formatu przechowywania 13, którego wersja 2.5.3 nie może otworzyć.

Program uruchamiający pomija automatyczną aktualizację, która prowadziłaby do niezgodnej wersji, a aktualizator w aplikacji odmawia jej wgrania. Żeby wrócić do starszej kompilacji:

1. Zatrzymaj aplikację Marinara.
2. Przywróć pełną kopię zapasową wykonaną przed aktualizacją. Zobacz [Tworzenie i przywracanie kopii zapasowych aplikacji Marinara](data/backup-and-restore.md).
3. Uruchom starszą kompilację.

Nie zmieniaj ręcznie numeru formatu. Gdy dane osiągnęły format 12, Marinara zachowała stare pliki person, w tym wcześniejsze kopie `.pre-v11`, w `storage/tables/personas.pre-v12/`.

Jeśli twoje dane są starsze niż format przechowywania 8, jedno polecenie konwersji może przywrócić plikom czatu poprzedni układ. Zobacz [Po przejściu na starszą wersję czaty nie pokazują wiadomości](TROUBLESHOOTING.md#chats-show-no-messages-after-switching-to-an-older-version).

<a id="going-back-to-250"></a>

### Powrót do wersji 2.5.0

Wersja 2.5.0 nie otwiera danych zaktualizowanych do formatu przechowywania 8 lub nowszego. Użyj kopii zapasowej sprzed aktualizacji.

W przypadku starszych danych, które wersja 2.5.0 potrafi otworzyć, nie zna ona tego, co dodały nowsze funkcje: części ustawień połączeń, szczegółów potrzebnych do ponownego generowania obrazów w czacie oraz części punktów kontrolnych gry, zegarów zestawów zasad i wideo ze scen. Gdy wersja 2.5.0 zapisuje czat lub połączenie, na przykład gdy wysyłasz wiadomość, rozgrywasz turę gry, tworzysz obraz albo zmieniasz połączenie, usuwa te nowsze dane z całego czatu lub połączenia. Ponowna aktualizacja ich nie przywraca.

Żeby móc wrócić dokładnie do obecnego stanu, zrób kopię zapasową przed aktualizacją. Zobacz [Najpierw kopia zapasowa](#back-up-first).

## Gdy aktualizacja się nie powiedzie

Większość niepowodzeń bierze się ze starej wersji środowiska Node.js, niepełnego pobierania albo nieaktualnej pamięci podręcznej przeglądarki.

- Jeśli program uruchamiający zgłasza, że Node.js jest za stary, zainstaluj Node.js 24 LTS i uruchom aplikację ponownie.
- Jeśli aplikacja wygląda na zepsutą po aktualizacji serwera, kliknij **Refresh app**.
- Jeśli kopia Git nie potrafi zaktualizować się czysto, użyj poleceń [ręcznej aktualizacji](#manual-update-git-copy-no-launcher).

Komunikaty błędów i rozwiązania znajdziesz w przewodniku [Rozwiązywanie problemów w aplikacji Marinara Engine](TROUBLESHOOTING.md).

## Powiązane przewodniki

- [Kopia zapasowa i przywracanie danych aplikacji Marinara](data/backup-and-restore.md)
- [Rozwiązywanie problemów w aplikacji Marinara Engine](TROUBLESHOOTING.md)
- [Przewodnik instalacji aplikacji desktopowej](installation/desktop-app.md)
- [Przewodnik instalacji aplikacji na system Android](installation/android-app.md)
- [Przewodnik instalacji aplikacji na iPhone'a i iPada](installation/iphone-app.md)
- [Przewodnik instalacji w systemie Windows](installation/windows.md)
- [Przewodnik instalacji na macOS i Linux](installation/macos-linux.md)
- [Uruchamianie w kontenerze (Docker / Podman)](installation/containers.md)
- [Przewodnik instalacji na Android (Termux)](installation/android-termux.md)
- [Przewodnik po PWA na iOS / iPadOS](installation/ios-pwa.md)
