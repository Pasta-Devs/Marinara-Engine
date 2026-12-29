# Gdzie Marinara przechowuje dane

Dowiedz się, w którym folderze aplikacja Marinara Engine trzyma twoje dane i które jego części musisz zachować, gdy go przenosisz lub kopiujesz.

Aplikacja Marinara Engine działa na twoim własnym komputerze i zapisuje tam postacie, czaty i ustawienia. Gdy generujesz odpowiedź, Marinara nadal wysyła treść czatu do usługi AI wskazanej w połączeniu.

<a id="find-the-data-folder"></a>

## Znajdź folder danych

Wszystko, co tworzysz, leży w jednym folderze na komputerze, na którym działa serwer. To jest folder danych. Wskazuje na niego ustawienie `DATA_DIR`, czyli wartość, którą podajesz serwerowi przed startem (zmienna środowiskowa). Nie ma jej w panelu **Settings** (ustawienia).

- W aplikacji desktopowej jest to `%APPDATA%\Marinara Engine\data` w systemie Windows, `~/Library/Application Support/Marinara Engine/data` w systemie macOS i `~/.config/Marinara Engine/data` w systemie Linux, o ile folder nie został przeniesiony.
- W aplikacji na system Android leży on w prywatnej pamięci aplikacji, której nie możesz otworzyć. Zobacz [Skopiuj dane z Androida](#copy-your-data-from-android).
- W aplikacji na iPhone'a i iPada leży on we własnej pamięci aplikacji. Aplikacja Pliki go nie pokazuje. Własna kopia zapasowa urządzenia, w iCloud lub na komputerze, obejmuje ten folder. Zobacz [Kopia twoich danych](../installation/iphone-app.md#keep-a-copy-of-your-data).
- W pozostałych instalacjach jest to domyślnie folder o nazwie `data`, który leży obok plików serwera. Gdy ustawiono `DATA_DIR`, jest to folder wskazany w `DATA_DIR`.
- W oficjalnym kontenerze Docker jest to `/app/data`.
- Aby zobaczyć dokładną ścieżkę, spójrz na okno, w którym uruchomiono aplikację Marinara Engine (terminal lub konsolę). Przy starcie aplikacja wypisuje tam linię zaczynającą się od `[storage] DATA_DIR=`, a po niej ścieżkę. Jeśli nie możesz znaleźć tego okna, poszukaj folderu `data` wewnątrz folderu aplikacji Marinara Engine.

Jak przenieść ten folder w aplikacji desktopowej, opisuje sekcja [Przenoszenie folderu danych](../installation/desktop-app.md#move-the-data-folder). W pozostałych instalacjach ustaw `DATA_DIR` i uruchom aplikację Marinara Engine ponownie. Zobacz [Konfiguracja serwera](../CONFIGURATION.md).

Aplikacja desktopowa trzyma też w swoim folderze danych dwie rzeczy, które inne instalacje mają gdzie indziej: plik `.env` z ustawieniami serwera oraz dziennik w folderze `logs`.

## Co jest w środku

Dane tekstowe leżą w folderze `storage`: postacie, czaty, wiadomości, lorebooki, presety i połączenia. Marinara zapisuje je jako wiele małych plików. Po aktualizacji ze starszego układu w folderze `storage/tables/` mogą pojawić się stare kopie z nazwami kończącymi się na `.pre-shard`. Marinara nigdy ich nie usuwa. Gdy wszystko działa, możesz je usunąć samodzielnie, aby zwolnić miejsce.

Twoje obrazy, dźwięki i inne pliki leżą we własnych folderach obok folderu `storage`. Oto nazwy tych folderów:

| Folder | Co zawiera |
| --- | --- |
| `avatars` | Awatary postaci i person |
| `sprites` | Grafiki sprite'ów postaci |
| `avatar-models` | Pliki agentów **2D Avatars** i **3D Avatars**, na przykład obrazki PNGTuber i modele 3D |
| `backgrounds` | Wgrane tła czatów |
| `gallery` | Obrazy z galerii |
| `fonts` | Dodane własne czcionki |
| `knowledge-sources` | Pliki wgrane dla agentów wiedzy |
| `game-assets` | Zasoby trybu Game mode |
| `game-scene-videos` | Filmy scen w trybie Game mode |
| `package-data` | Pliki zainstalowanych agentów, po jednym folderze na agenta, na przykład klipy i dźwięki z połączeń oraz pamięć długoterminowa |
| `custom-emojis` | Własne obrazki emoji |
| `custom-stickers` | Własne obrazki naklejek |
| `notification-sounds` | Twój własny dźwięk powiadomień |
| `conversation-call-character-videos`, `long-term-memory` | Klipy z połączeń i pamięć długoterminowa ze starszych wersji tych agentów |
| `lorebooks/images`, `prompts/images`, `agents/images`, `connections/images` | Obrazy dołączone do lorebooków, presetów, agentów i kont |

W folderze danych leżą też folder `backups/` (twoje [automatyczne kopie zapasowe](backup-and-restore.md#automatic-backups)), plik z kluczem szyfrowania oraz folder `capability-packages/` z agentami zainstalowanymi z **Agent organizer** (zobacz [Repozytoria agentów i rozszerzenia zewnętrzne](../agents/agent-repositories.md#how-installed-agent-packages-are-kept)). Dane logowania i zalogowanych przeglądarek są w plikach `.remote-login.json` i `.remote-sessions.json`, a odcisk sekretu administratora w pliku `.admin-secret.json`. Przycisk **Download backup** (pobranie kopii zapasowej) obejmuje każdy folder z tabeli, folder `storage` i plik z kluczem. Programiści mogą przeczytać [Przechowywanie danych w plikach](../development/file-storage.md).

<a id="keep-the-encryption-key-file"></a>

## Zachowaj plik z kluczem szyfrowania

Marinara szyfruje zapisane klucze API. Kluczem do tego szyfrowania jest plik `.encryption-key` w folderze danych.

Jeśli skopiujesz dane na nowy komputer bez tego pliku, Marinara nie odczyta zapisanych kluczy API. Musisz wtedy wpisać je ponownie. Kopiuj ten plik razem z resztą folderu danych.

Niektóre konfiguracje podają klucz przez zmienną środowiskową `ENCRYPTION_KEY` zamiast przez plik. Wtedy nie ma pliku do skopiowania. Przechowuj tę wartość bezpiecznie osobno. Zobacz [Konfiguracja serwera](../CONFIGURATION.md).

W aplikacji na iPhone'a i iPada klucz jest w pęku kluczy urządzenia, czyli tam, gdzie iOS przechowuje hasła. Nie ma pliku z kluczem. Jeśli przeniesiesz dane na innego iPhone'a, a klucz nie przejdzie razem z nimi, baner wymieni konta, które znowu potrzebują swojego klucza API. Wpisz każdy klucz w **Connections** (Połączenia).

<a id="copy-your-data-from-android"></a>

## Skopiuj dane z Androida

W systemie Android folder danych leży w pamięci aplikacji, do której nie masz dostępu bez uprawnień roota, więc nie możesz go skopiować. Dotyczy to zarówno aplikacji na system Android, jak i środowiska Termux. Użyj **Settings → Data → Backup & restore → Download backup** (ustawienia, dane, kopia zapasowa i przywracanie, pobranie kopii zapasowej). Plik `.zip` zawiera plik `.encryption-key`, jeśli on istnieje. Zobacz [Kopia zapasowa i przywracanie danych aplikacji Marinara](backup-and-restore.md).

Automatyczne kopie zapasowe trafiają do tej samej pamięci aplikacji. Odinstalowanie lub zresetowanie aplikacji może usunąć je razem z bieżącymi danymi, więc trzymaj kopię w innym miejscu.

Jak przenieść dane ze środowiska Termux do aplikacji na system Android, opisuje sekcja [Przenoszenie danych ze środowiska Termux](../installation/android-app.md#move-your-data-over-from-termux).

## Powiązane przewodniki

- [Kopia zapasowa i przywracanie danych aplikacji Marinara](backup-and-restore.md)
- [Czyszczenie i resetowanie danych](clearing-data.md)
- [Konfiguracja serwera](../CONFIGURATION.md)
- [Przechowywanie danych w plikach](../development/file-storage.md)
