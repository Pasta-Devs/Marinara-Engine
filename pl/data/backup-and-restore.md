# Kopia zapasowa i przywracanie danych aplikacji Marinara

Zapisz kopię danych aplikacji Marinara Engine, aby móc je później przywrócić. Zrób to przed aktualizacją, zmianą urządzenia lub [wyczyszczeniem danych](clearing-data.md).

## Którą opcję wybrać

| Opcja | Co tworzy | Kiedy jej użyć |
| --- | --- | --- |
| **Download backup** | Plik `.zip` ze wszystkimi danymi i plikami. | Gdy potrzebujesz jednej pełnej kopii. |
| **Export profile** | Mniejszy plik z danymi konta (postaciami, czatami, lorebookami i innymi danymi). | Gdy potrzebujesz kopii bez sekretów lub plików dla innych narzędzi. |

Plik `.zip` mieści wiele plików. Pobieranie, eksport i przywracanie są w sekcji **Settings → Data → Backup & restore** (ustawienia, dane, kopia zapasowa i przywracanie).

**Zanim zaczniesz:** na komputerze, na którym działa aplikacja Marinara Engine, te narzędzia działają bez dodatkowej konfiguracji. Aby użyć ich z telefonu, tabletu lub innego urządzenia, ustaw sekret administratora na serwerze i wpisz tę samą wartość w **Settings → Advanced → Server & updates → Admin access** (ustawienia, zaawansowane, serwer i aktualizacje, dostęp administratora). Sekret administratora to hasło w pliku `.env` serwera, zapisane jako `ADMIN_SECRET`. Zobacz sekcję "Privileged APIs (ADMIN_SECRET)" w dokumencie [Konfiguracja serwera](../CONFIGURATION.md) oraz przewodnik [Dostęp zdalny](../REMOTE_ACCESS.md).

## Download backup

1. Otwórz **Settings → Data → Backup & restore**.
2. Kliknij **Download backup** (pobranie kopii zapasowej). Przycisk wyświetli **Creating backup…** (tworzenie kopii zapasowej).
3. Zapisz plik, gdy przeglądarka o to poprosi, albo znajdź go w folderze pobranych plików.

Plik `.zip` zawiera:

- zapisane dane tekstowe (postacie, czaty, lorebooki, presety, połączenia i ustawienia);
- przesłane i wygenerowane pliki, w tym awatary, sprite'y, tła, obrazy z galerii, czcionki, własne emoji i naklejki oraz własny dźwięk powiadomień;
- plik `.encryption-key`, jeśli istnieje. Aplikacja na iPhone'a i iPada go nie ma (zobacz [Zachowaj plik z kluczem szyfrowania](where-data-is-stored.md#keep-the-encryption-key-file));
- plik `RESTORE.txt` z instrukcją ręcznego przywracania danych (zobacz [Ręczne przywracanie](#restore-by-hand)).

Nazwy folderów znajdziesz w przewodniku [Gdzie Marinara przechowuje dane](where-data-is-stored.md).

> **Ostrzeżenie:** Kopia zapasowa zawiera zapisane klucze API oraz plik `.encryption-key`, który je odblokowuje. Nigdy jej nie udostępniaj. Przechowuj ją w prywatnym miejscu.

W systemie Android oraz na iPhonie i iPadzie nie masz dostępu do folderu danych aplikacji. Użyj **Download backup**, aby skopiować dane poza urządzenie.

Jeśli operacja się nie powiedzie: po komunikacie "Backup preparation timed out after one hour." spróbuj ponownie. Jeśli nie da się pobrać kopii z innego urządzenia, sprawdź **Admin access** (opis wyżej).

<a id="automatic-backups"></a>

## Automatyczne kopie zapasowe

Marinara może regularnie tworzyć pełną kopię zapasową na komputerze, na którym działa.

1. Otwórz **Settings → Data → Backup & restore**.
2. Włącz **Automatic backups** (automatyczne kopie zapasowe).
3. Wybierz **Daily** (codziennie), **Weekly** (co tydzień) lub **Monthly** (co miesiąc).
4. Ustaw **Automatic backups kept** (liczba zachowywanych kopii automatycznych) na wartość od 1 do 9999.

Marinara tworzy pierwszą kopię niedługo po włączeniu tej opcji. Po każdym wykonaniu zachowuje wskazaną liczbę najnowszych kopii i usuwa starsze kopie automatyczne. Nigdy nie usuwa kopii utworzonych przez **Download backup**.

Automatyczne kopie leżą w folderze `backups/` wewnątrz folderu danych. Najnowsza ma nazwę `marinara-automatic-backup.zip`. Starsze mają w nazwie datę i godzinę. Ich format jest taki sam jak format kopii z **Download backup**.

Każde wykonanie wymaga wolnego miejsca na jeszcze jedno pełne archiwum, ponieważ poprzednia kopia pozostaje na dysku aż do zakończenia nowej. Jeśli miejsca nie wystarcza, Marinara pomija wykonanie i wyświetla przyczynę obok ustawienia. Ponawia próbę po zwolnieniu miejsca.

> **Wskazówka:** Przechowuj drugą kopię poza folderem danych. Awaria dysku lub usunięcie danych aplikacji usuwa też automatyczne kopie zapasowe.

<a id="export-a-profile"></a>

## Eksport profilu

1. Otwórz **Settings → Data → Backup & restore**.
2. Kliknij **Export profile** (eksport profilu). Otworzy się okno o tej samej nazwie.
3. Wybierz format.
4. Przeglądarka pobierze plik.

- **Marinara native** (format natywny) zachowuje postacie, persony, czaty, lorebooki, presety, agentów, motywy, kod rozszerzeń Personal extension i multimedia. Nie przywraca kluczy API, adresów webhooków, niektórych ustawień czatu ani ustawień należących do jednej instalacji (zobacz [Ponowne wpisanie kluczy](#enter-your-keys-again)). Da się go przywrócić w aplikacji Marinara Engine.
- **Compatible JSON** (zgodny format JSON) tworzy plik `.zip` ze zwykłymi plikami postaci, person i lorebooków dla innych narzędzi. Nie da się go przywrócić w aplikacji Marinara Engine.

Profil natywny pobiera się jako `marinara-profile.json`. Jeśli jest za duży, Marinara proponuje zamiast niego plik ZIP. Kliknij **Export ZIP** (eksport ZIP), aby pobrać `marinara-profile.zip`.

Profil natywny zachowuje skrypty regex, ich foldery i ustawienie wstrzymania każdego folderu. Aby udostępnić pojedyncze skrypty jako JSON, zobacz [Skrypty regex](../extending/regex-scripts.md#import-and-replace-scripts).

Profil natywny zachowuje kod Personal extension, lecz nie zachowuje informacji o włączeniu ani zatwierdzeniu rozszerzenia. Każde przywrócone rozszerzenie jest wyłączone. Przejrzyj je ponownie w **Settings → Addons** (ustawienia, dodatki).

## Przywracanie przez Import profile

**Import profile** (import profilu) wczytuje plik profilu lub plik `.zip` utworzony przez **Download backup**.

1. Otwórz **Settings → Data**.
2. W sekcji **Backup & restore** kliknij **Import profile (JSON/ZIP)** (import profilu JSON/ZIP).
3. Wybierz `marinara-profile.json`, `marinara-profile.zip` albo plik `.zip` z kopią zapasową. Przycisk wyświetli **Scanning profile...** (sprawdzanie profilu).
4. Przeczytaj treść okna **Import profile**. Pokazuje znalezione dane. Elementy, które już są w aplikacji Marinara Engine, zostaną zastąpione wersjami z pliku, chyba że [dodasz tylko brakujące dane](#only-add-whats-missing).
5. Kliknij **Import** (import), aby kontynuować, albo **Cancel** (anulowanie), aby przerwać. Przycisk wyświetli **Importing profile...** (importowanie profilu). Marinara najpierw zapisze kopię bezpieczeństwa twoich danych, a następnie pojawi się pasek postępu. Po zakończeniu zobaczysz potwierdzenie importu.

Jeśli operacja się nie powiedzie:

- Poza adresami `localhost`, `127.0.0.1` i `[::1]` import profilu wymaga HTTPS. Komunikat błędu brzmi "Profile import requires HTTPS outside local development." Otwórz aplikację Marinara Engine przez adres HTTPS.
- Jeśli w pliku `.zip` brakuje części multimediów, import i tak się kończy. Ostrzeżenie zawiera listę brakujących plików, a Marinara importuje pozostałe dane.
- Jeśli na dysku brakuje miejsca na kopię bezpieczeństwa, nic nie zostanie zaimportowane. Komunikat błędu zaczyna się od "Nothing was imported, because a safety copy could not be saved first." Zwolnij mniej więcej tyle miejsca, ile zajmuje pełna kopia zapasowa, a potem zaimportuj profil ponownie.
- Jeśli kopia bezpieczeństwa nie mogła objąć pliku, który import miałby zastąpić, nic nie zostanie zaimportowane. Komunikat błędu podaje nazwę pliku. Zamknij każdą aplikację, w której jest otwarty, a potem zaimportuj profil ponownie.

Jeśli zaimportujesz ten sam profil dwukrotnie, Marinara zaktualizuje istniejące elementy zamiast je powielać. Profile z dużo starszych wersji mogą jednak utworzyć duplikaty.

<a id="only-add-whats-missing"></a>

### Dodawanie tylko brakujących danych

Aby odzyskać coś usuniętego bez utraty późniejszych zmian, włącz opcję **Keep my current versions** (zachowanie obecnych wersji) nad przyciskiem **Import profile (JSON/ZIP)**, a potem zaimportuj profil jak wyżej. Każdy element i plik, który już jest w aplikacji Marinara Engine, pozostaje bez zmian, a dodawane jest tylko to, czego w niej brakuje. Obejmuje to wszystko, co zostało usunięte od zapisania pliku, na przykład pojedyncze wiadomości lub wpisy lorebooka, a nie tylko element, który chcesz odzyskać. Pamięć długoterminowa liczy się jako jeden element. Jeśli w aplikacji Marinara Engine jest już pamięć długoterminowa, pamięć z pliku nie zostanie dodana.

Nic nie jest zastępowane, więc Marinara nie zapisuje kopii bezpieczeństwa, a **Undo last import** (cofnięcie ostatniego importu) nadal cofa poprzedni import.

Profile z dużo starszych wersji tego nie potrafią: zawsze dodają swoje elementy obok twoich, a okno **Import profile** o tym informuje.

### Cofanie importu

Przed każdym importem, który zastępuje elementy, Marinara zapisuje pełną kopię danych w folderze `backups/` wewnątrz folderu danych, jako plik, którego nazwa zaczyna się od `marinara-before-import-`, a dalej zawiera datę i godzinę. Po zakończeniu importu kopia z poprzedniego importu jest usuwana, więc zostaje tylko najnowsza.

1. Otwórz **Settings → Data → Backup & restore**.
2. Kliknij **Undo last import**. Wiersz pod przyciskiem pokazuje, kiedy zapisano kopię bezpieczeństwa.
3. Kliknij **Undo last import** w oknie, aby potwierdzić.

Cofnięcie przywraca twoje wersje elementów i plików zastąpionych przez ostatni import. Jeśli po imporcie któryś z tych elementów został zmieniony, ta zmiana przepada. Wszystko inne pozostaje bez zmian, w tym elementy dodane przez import. Import można cofnąć raz, a potem kopia bezpieczeństwa jest usuwana.

Import wyłącza niektóre elementy ze względów bezpieczeństwa, a cofnięcie importu nie włącza ich ponownie. Te elementy włącz ponownie ręcznie:

- aktywny motyw;
- rozszerzenia Personal extension (przejrzyj je ponownie w **Settings → Addons**);
- własne narzędzia, które uruchamiają skrypt lub webhook;
- wspomnienia asystentki Professor Mari.

Jeśli import wyczyścił klucz API połączenia, wpisz go ponownie (zobacz [Ponowne wpisanie kluczy](#enter-your-keys-again)). Jeśli było to twoje połączenie domyślne lub zapasowe, ustaw je tak ponownie.

Gałęzie czatu zastąpione przez import pozostają odłączone od czatu, z którego powstały. Import już usunął to powiązanie, a cofnięcie nie może go przywrócić.

Profile z dużo starszych wersji tylko dodają elementy, więc Marinara nie zapisuje dla nich kopii bezpieczeństwa i nie ma czego cofać.

Jeśli Marinara zatrzyma się w trakcie importu albo jego cofania, na przykład z powodu przerwy w dostawie prądu, część twoich elementów może być już zastąpiona, a część nie. Przy następnym otwarciu aplikacji pojawi się komunikat "The last profile import or undo did not finish". Kliknij w nim **Open Backup & restore** (otwarcie sekcji kopii zapasowej i przywracania), a potem użyj **Undo last import** tak jak powyżej, aby przywrócić swoje wersje.

Kopia bezpieczeństwa zajmuje tyle miejsca co pełna kopia zapasowa. Aby zwolnić to miejsce bez cofania importu, kliknij **Delete safety copy** (usunięcie kopii bezpieczeństwa) w sekcji **Backup & restore**, a następnie potwierdź. Twoje dane pozostają bez zmian, ale nie da się już cofnąć tego importu. Jeśli starsza wersja aplikacji Marinara Engine zatrzymała się w trakcie importu, przycisk **Delete safety copy** może pojawić się sam; wtedy kopii nie da się użyć do cofnięcia, ale nadal można ją usunąć.

<a id="enter-your-keys-again"></a>

## Ponowne wpisanie kluczy

**Import profile** nigdy nie przywraca kluczy API ani adresów webhooków, nawet z pliku `.zip` utworzonego przez **Download backup**. Klucz API to tajny kod otrzymany od usługi. Te wartości są wyczyszczone w pliku profilu oraz w profilu wewnątrz kopii zapasowej. Po imporcie na nowym komputerze wpisz je ponownie:

1. Otwórz **Connections** (połączenia) na górnym pasku.
2. Otwórz każde używane konto, wpisz klucz API i zapisz. Zobacz [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md).
3. Wpisz ponownie adres webhooka w każdym własnym narzędziu, które go używa.

Niektóre ustawienia czatu z adresami lub kluczami (Discord, DeepL, Intiface) też są puste po imporcie. Wpisz je ponownie w **Chat settings** (ustawienia czatu) każdego czatu.

Niektóre ustawienia należą do instalacji, w której je ustawiono. Profil je pomija, a import zachowuje te, które ta instalacja już ma. Na nowym komputerze ustaw je ponownie:

- powiadomienia push: **Send push notifications** (wysyłaj powiadomienia push), **ntfy server** (serwer ntfy) i **Topic** (temat) (zobacz [Notifications](../settings/settings-overview.md#notifications));
- ustawienia Professor Mari: **Permissions mode** (tryb uprawnień), **Runtime** (środowisko uruchomieniowe) i **Read the handbook before the first write** (przeczytanie podręcznika przed pierwszym zapisem);
- **Allow custom agent imports** (zezwolenie na import własnych agentów) i **Allow third-party extension imports** (zezwolenie na import rozszerzeń od osób trzecich);
- adres i klucz API usługi syntezy mowy oraz serwera zamiany mowy na tekst. Głosy i pozostałe ustawienia mowy nadal przechodzą razem z profilem.

Import nigdy nie usuwa kluczy już zapisanych w tej samej instalacji.

<a id="move-to-a-new-computer"></a>

## Przeniesienie danych na nowy komputer

1. Zainstaluj aplikację Marinara Engine na nowym komputerze i uruchom ją. Zobacz [Instalacja](../INSTALLATION.md).
2. Otwórz **Settings → Data → Backup & restore** i kliknij **Import profile (JSON/ZIP)**.
3. Wybierz plik `.zip` utworzony przez **Download backup** albo plik profilu, a następnie kliknij **Import**.
4. Wpisz ponownie klucze API zgodnie z opisem wyżej.

Plik klucza z kopii zapasowej pomaga tylko wtedy, gdy ręcznie kopiujesz cały folder danych, jak opisano niżej.

<a id="restore-by-hand"></a>

## Ręczne przywracanie

Użyj tej metody tylko wtedy, gdy nie da się użyć **Import profile**. W pliku `.zip` znajduje się folder, na przykład `marinara-backup-...`, z instrukcją `RESTORE.txt`.

1. Zatrzymaj aplikację Marinara Engine.
2. Rozpakuj kopię zapasową.
3. Skopiuj foldery oraz plik `.encryption-key` z rozpakowanego folderu do folderu danych. Zobacz [Gdzie Marinara przechowuje dane](where-data-is-stored.md).
4. Uruchom aplikację Marinara Engine.

Trzymaj plik `.encryption-key` razem z folderem `storage`, inaczej nie da się odczytać zapisanych kluczy API. Kopia zapasowa z aplikacji na iPhone'a lub iPada nie ma tego pliku, więc wpisz klucze API ponownie.

Lista **Existing backups** (istniejące kopie zapasowe) w sekcji **Backup & restore** pokazuje foldery kopii, które opcja **Save a backup first** (najpierw zapisz kopię zapasową) utworzyła podczas [czyszczenia danych](clearing-data.md). Marinara przechowuje je, dopóki ich tam nie usuniesz.

## Powiązane przewodniki

- [Gdzie Marinara przechowuje dane](where-data-is-stored.md)
- [Czyszczenie i resetowanie danych](clearing-data.md)
- [Aktualizacja aplikacji Marinara Engine](../UPGRADING.md)
- [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md)
- [Dostęp zdalny: logowanie i lista dozwolonych adresów IP](../REMOTE_ACCESS.md)
