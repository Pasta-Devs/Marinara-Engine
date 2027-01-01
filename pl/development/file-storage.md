# Przechowywanie danych w plikach

Ten przewodnik opisuje architekturę lokalnego zapisu danych w aplikacji Marinara Engine. Układ folderów widoczny dla użytkownika opisuje przewodnik [Gdzie Marinara przechowuje dane](../data/where-data-is-stored.md).

## Źródło prawdy

Marinara zapisuje wiersze aplikacji jako migawki JSON w folderze `DATA_DIR/storage`:

```text
storage/
├── manifest.json
├── message-index-cache.json
└── tables/
    ├── chats/
    │   ├── <encoded-chat-id>.json
    │   └── ...
    ├── characters/
    │   ├── <encoded-character-id>.json
    │   └── ...
    ├── messages/
    │   ├── <encoded-chat-id>.json
    │   └── ...
    ├── message_swipes/
    │   └── <encoded-chat-id>.json
    └── ...
```

Zmienna `FILE_STORAGE_DIR` może wskazać inny folder niż `storage`. Każdy plik tabeli zawiera tablicę JSON. Plik `manifest.json` przechowuje wersję formatu zapisu, czas zapisu, identyfikator backendu oraz liczbę wierszy dla każdej zarejestrowanej tabeli.

Plik `message-index-cache.json` to pamięć podręczna, która przyspiesza uruchamianie. Magazyn musi wiedzieć, do którego czatu należy każda wiadomość, i odczytuje to z plików w folderze `messages`. Kilka sekund po starcie serwer zapisuje wynik w tym pliku, a przy następnym starcie czyta tylko te pliki z folderu `messages`, których rozmiar lub czas modyfikacji się zmienił. Źródłem prawdy pozostają pliki w folderze `messages`. Tę pamięć podręczną możesz usunąć w dowolnej chwili: przy następnym starcie serwer przeczyta wtedy wszystkie pliki z folderu `messages` i zapisze ją od nowa. Kopie zapasowe jej nie zawierają.

### Tabele podzielone na fragmenty

Od formatu zapisu 5 silnik przechowuje **każdą tabelę plikową w fragmentach indeksowanych kluczem właściciela**, zamiast przepisywać jeden globalny plik JSON całej tabeli. Wiersze podrzędne są grupowane pod encją, do której należy ich cykl życia i sposób dostępu: wiadomości, pamięć, uruchomienia Agentów i stan gry według czatu; historia kart i galerie według postaci lub persony; wpisy, foldery i powiązania lorebooków według lorebooka; elementy promptu według presetu; dane społecznościowe według konta lub posta. Samodzielne rekordy używają jednego pliku na klucz główny. Jedynym przypadkiem pośrednim jest `message_swipes`, który ustala właściciela przez wiadomość nadrzędną. Wiążącą definicją są `FILE_BACKED_TABLES` i `getFileTableShardStrategy()` w `file-table-rows.ts`; aby bezpiecznie wracać do starszej wersji, polecenie offline `unshard` w `scripts/protect-launcher-data.mjs` odzwierciedla pełną listę tabel, a test regresji sprawdza, czy obie listy są zgodne.

Śledzenie zmian działa na poziomie fragmentu, więc opróżnienie bufora dotyka tylko zmienionych właścicieli. Fragment, w którym liczba wierszy spadnie do zera, jest usuwany zamiast zapisywania pustej tablicy. Nazwy plików powstają przez kodowanie procentowe klucza właściciela, z awaryjnymi skrótami dla nazw zbyt długich lub zastrzeżonych. To kodowanie stanowi granicę bezpieczeństwa, ponieważ importowane profile mogą mieć dowolne identyfikatory. Nazwa pliku tylko grupuje wiersze; każdy wiersz przechowuje własne klucze.

Przy pierwszym uruchomieniu kompilacji z nowo podzielonymi tabelami istniejące pliki monolityczne migrują automatycznie: wiersze są grupowane według właściciela i zapisywane jako fragmenty, po czym plik monolityczny **oraz jego `.bak`** otrzymują nazwę `.pre-shard`. To automatyczna kopia sprzed migracji, której Engine nigdy nie usuwa. Znacznik `.migrating` wskazuje przy odzyskiwaniu po awarii, której kopii ufać: dopóki nie zostanie usunięty, źródłem prawdy pozostaje plik monolityczny. Jeśli starsza kompilacja później odtworzy plik monolityczny obok fragmentów, używane są fragmenty, a plik powodujący konflikt zostaje odizolowany z datowanym sufiksem `.post-downgrade-` — nigdy nie jest scalany. Osierocone wiersze podrzędne trafiają do fragmentu `orphaned-rows`, zamiast zostać utracone. Manifest zapisany przez nowszy format przechowywania odmawia załadowania.

### Biblioteki kart (format 12)

Postacie i persony współdzielą jeden zestaw tabel: `characters`, `character_card_versions`, `character_images` i `character_groups`. Kolumna `library` (`"character"` albo `"persona"`) określa bibliotekę karty albo grupy. Listy, wyszukiwanie i wyszukiwanie po nazwie filtrują po niej; odczyty po identyfikatorze nie, więc kartę da się odnaleźć niezależnie od tego, w której jest bibliotece. API person (`/api/characters/personas/...`) jest widokiem biblioteki person: odpowiada tylko dla kart person, wymienia zapisane wersje jako płaską migawkę persony i grupy z `personaIds` oraz zgłasza `isActive: "false"` (aktywna persona jest w ustawieniach).

Trasy list kart (`GET /api/characters`, `/catalog`, `/catalog/tags`, `/groups/list`) przyjmują `?library=character|persona`, domyślnie `character`. `POST /api/characters/:id/move` umieszcza kartę w drugiej bibliotece pod tym samym identyfikatorem, więc jej wersje, galeria i czaty pozostają powiązane. W każdej bibliotece są dwa foldery przenoszone z kartą: `avatar-models/<library>/<id>` i `gallery/<library>-videos/<id>` (`services/storage/card-library-folders.ts`). Przeniesienie zmienia ich nazwy przed zapisem `library`, a każde uruchomienie przywraca folder umieszczony w niewłaściwej bibliotece do biblioteki jego karty (`reconcileCardLibraryFolders`). Przywrócenie zapisanej wersji persony przywraca całą kartę, chyba że wersja jest dokładnie kartą odtworzoną z jej płaskich pól, tak jak każda wersja zmigrowana z formatu 11; te zachowują bieżące pola karty niewystępujące w płaskiej personie.

Trasy kart po identyfikatorze (`/api/characters/:id/...`) obsługują kartę z każdej biblioteki. Trasy person (`/api/characters/personas/:id/...`) pozostają do czasu odejścia od nich pakietów Agents: ich trasy galerii, klipów i wersji to te same procedury obsługi zarejestrowane dla tras person (`registerCardMediaRoutes` w `characters.routes.ts`), a płaskie zapisy przechodzą przez kodek person na tej samej kolejce i z tymi samymi kontrolami. Zapisy jednej karty czekają w jednej kolejce (`withCardUpdateQueue` w `characters.storage.ts`), niezależnie od trasy; kolejność blokad to kolejka, potem blokada karty albo pliku awatara, a następnie transakcja magazynu. Zapis `data` karty zastępuje całe ustawienia, zamiast je scalać (`WHOLE_VALUE_CARD_EXTENSIONS`, `null` czyści pojedyncze ustawienie), i sprawdza nowe kolory, wygląd trackera i kadr awatara w obu bibliotekach; niezmieniane wartości nie są ponownie sprawdzane, więc kartę ze starszą zapisaną wartością nadal można zapisać w całości. Zapisana wersja, której JSON nie daje się odczytać, pojawia się na liście jako pusta karta i nie można jej przywrócić. To, co karta posiada w czatach, zależy od jej roli, nie biblioteki: usunięcie czyści powiązania lorebooków i oba rodzaje kont Noodle, a jej klipy scen i Card field alternatives uwzględniają czaty, w których należy do obsady albo jest graczem. Tworzenie (`POST /api/characters` z `library`), duplikowanie i eksport przechodzą przez własną bibliotekę karty, więc persona wyeksportowana przez trasę kart importuje się z powrotem jako persona.

Format 11 i starsze przechowywały persony w `personas`, `persona_card_versions`, `persona_images` i `persona_groups`. Tabele te pozostają zarejestrowane jako `RETIRED_FILE_BACKED_TABLES`, żeby zwykłe odzyskiwanie pojedynczych plików mogło je wczytać, a `mergeLegacyPersonaTables()` scala je z tabelami postaci raz przy uruchomieniu, bez zmiany identyfikatorów (`db/persona-library-migration.ts`). Identyfikator używany już przez postać blokuje start stroną blokady przechowywania, zanim cokolwiek zostanie zapisane; w pozostałych przypadkach manifest przechodzi na wersję 12, wiersze są utrwalane w tabelach postaci, `storage/persona-library-merge.done` zapisuje scalone klucze, a każdy stary folder pozostaje jako `tables/<name>.pre-v12`. Kopie zapasowe profili nadal przenoszą persony w czterech tabelach person, w strukturze formatu 11, żeby starsza instalacja mogła je zaimportować; import mapuje je z powrotem (`services/backup/profile-card-tables.ts`).

### Wpisy podsumowania czatu (format 13)

Format 13 przeniósł wpisy podsumowania czatu: znajdują się w tabeli `chat_summary_entries`, po jednym wierszu na wpis, podzielonej na fragmenty według `chatId`, zamiast w `metadata.summaryEntries` wiersza czatu. Funkcja `moveSummaryEntriesOutOfChatRows()` w pliku `db/summary-entries-migration.ts` przenosi wpisy pozostałe w metadanych czatu do wierszy, scalając je po identyfikatorze wpisu. Uruchamia się przy każdym starcie, a nie tylko raz, bo kompilacja formatu 12 po przejściu na starszą wersję zapisuje wpisy z powrotem w metadanych. Błąd przenoszenia czatu jest zapisywany w logach, a próba ponawiana przy następnym starcie. Kompilacja formatu 12 pokazywałaby złożone podsumowanie jako jeden sztuczny wpis, dlatego numer formatu został podniesiony.

### Grupowane tabele pakietów (format 14)

`STORAGE_VERSION` wynosi 14. Pakiet funkcji może zarejestrować swoje tabele za pomocą `registerTables(tables, { groupRows: true })`. Taka tabela trzyma wiersze w 32 plikach na tabelę zamiast w jednym pliku na wiersz, ponieważ otwieranie dużej tabeli pakietu plik po pliku jest powolne. Bez tej opcji tabela jest przechowywana jak dotąd. Kompilacja z formatem 13 nie odczytałaby nowych plików i pokazałaby tabelę jako pustą, dlatego podniesiono numer formatu.

`tables/<table>/` zawiera wtedy pliki od `group_0000.jsonl` do `group_0031.jsonl`, każdy z plikiem `.bak` o tej samej treści, oraz `layout.marker` z jego kopią `layout.marker.bak`. Plik wiersza wyznacza skrót FNV-1a jego klucza głównego modulo 32 (`platform/grouped-table-files.ts`). Wiersze z brakującym, pustym lub nietekstowym kluczem zostają w `orphaned-rows.json`.

Każda linia to jeden rekord: CRC-32, tabulator oraz JSON z rosnącym numerem `n`, kluczem `k` i wierszem `r`. Rekord bez wiersza oznacza usunięcie. Przepisany plik zaczyna się linią podającą `n`, do którego jest kompletny (`upTo`), oraz liczbę bajtów, które po niej następują (`rest`), aby ucięty plik nie został uznany za kompletny. Przy przepisywaniu ta linia jest dopełniana spacją, gdy nowy plik miałby taki rozmiar, jaki ma już plik `.bak`, aby niedokończone przepisanie zawsze było widoczne jako różnica rozmiaru. Zapis dopisuje do pliku, synchronizuje go, a potem robi to samo z plikiem `.bak`. Plik jest przepisywany z pamięci, obie kopie atomowo, gdy przekroczyłby dwukrotność rozmiaru swoich aktualnych danych (lub 64 KB), po nieudanym zapisie lub synchronizacji oraz po tym, jak wczytywanie wykryło uszkodzenie. Wczytywanie bierze najwyższe `n` dla każdego klucza, pomija uszkodzoną linię, czyta plik `.bak`, gdy plik główny jest uszkodzony, ucięty lub ma inny rozmiar, i zachowuje kopię `.corrupt` pliku z uszkodzoną linią, której nie zastępuje żadna inna kopia. Pliki grup nigdy nie są usuwane.

O układzie decyduje folder: folder zgrupowany jest odczytywany i zapisywany jako zgrupowany, nawet gdy pakiet rejestruje tabelę bez tej opcji. Opcja jedynie uruchamia konwersję, która działa w tle, po jednej tabeli naraz:

1. Sprawdź wolne miejsce. Jeśli jest go za mało, tabela zostaje w plikach wierszy, a następne uruchomienie spróbuje ponownie.
2. Podnieś `manifest.json` i `manifest.json.bak` do 14 i zapisz `layout.converting`.
3. Zapisz archiwum `tables/<table>.json.pre-v14` z plików wierszy w takim stanie, w jakim są na dysku, a następnie wszystkie 32 pliki grup z zatwierdzonych wierszy. W tym czasie zapisy nadal tworzą pliki wierszy.
4. Podczas zapisu bez otwartej transakcji dopisz do plików grup to, co zmieniło się od tamtej pory, a potem zapisz znacznik. Od tej chwili obowiązują pliki grup.
5. Usuń pliki wierszy. Plik wiersza nowszy niż znacznik zostaje zachowany, nie jest czytany i jest zgłaszany w logu.

Tabela bez plików jest grupowana od pierwszego zapisu. Konwersja i usuwanie plików wierszy czekają, gdy kopia zapasowa ZIP lub folderowa kopiuje folder pamięci, a kopia ZIP bierze rosnący plik grupy w takim stanie, w jakim jest w chwili otwarcia.

Aby przywrócić archiwum, zatrzymaj serwer i opróżnij `tables/<table>/`, ale zachowaj `orphaned-rows.json` i `orphaned-rows.json.bak`, które zawierają wiersze bez klucza tekstowego i nie ma ich w archiwum. Umieść kopię archiwum w folderze pod nazwą `restored_archive.json` i uruchom serwer. Aplikacja Engine czyta tę kopię tylko wtedy, gdy w folderze nie ma znacznika układu ani plików wierszy. Zapisuje wiersze od razu do plików grup, także dla tabeli bez `groupRows`, a potem usuwa kopię. Dopóki znacznik nie zostanie zapisany, wczytywana jest kopia, więc przerwane przywracanie zaczyna się od nowa. Jeśli obok leży znacznik lub pliki wierszy, kopia nie jest czytana: aplikacja Engine zmienia jej nazwę na `restored_archive.json.unused-<time>` i zapisuje ostrzeżenie w logu. Aplikacja Engine czyta plik jako jeden ciąg znaków, więc archiwum większego niż około 512 MB nie da się przywrócić w ten sposób. Samo archiwum nigdy nie jest usuwane automatycznie.

## Model działania

Funkcja `createFileNativeDB()` z pliku `packages/server/src/db/file-backed-store.ts` wczytuje migawki tabel do pamięci przy starcie. Plik `db/file-table-store.ts` trzyma wiersze w pamięci i wykonuje zapytania oraz transakcje bez importowania modułów Node, a `platform/file-table-disk.ts` odczytuje i zapisuje pliki. Serwer odczytuje i zmienia te wiersze przez operacje plikowe udostępniane przez `db/file-query.ts`. Plik `db/file-schema.ts` dostarcza odporne na kolizje metadane tabel i kolumn dla definicji z folderu `db/schema/`.

Płynne API `select`, `insert`, `update` i `delete` utrzymuje usługi zapisu w zwięzłej formie, a przy tym nie wymaga zewnętrznej bazy danych ani ORM. Obsługiwane filtry i sortowanie to jawne obiekty wyrażeń, więc magazyn nigdy nie parsuje zapytań tekstowych.

Tabele deklarują klucze naturalne przez `fileTable(..., { uniqueBy: [...] })`. Operacje wstawiania i aktualizacji sprawdzają klucze główne oraz zadeklarowane klucze naturalne na podstawie całej proponowanej zmiany, zanim ruszą wiersze w pamięci. Dzięki temu naruszone ograniczenie zostawia tabelę nietkniętą. Reguła może zawierać predykat `when`, jeśli unikalność dotyczy tylko części wierszy.

Pobrane pakiety funkcji (capability packages) mogą mieć własne instancje tabel plikowych. Magazyn odnajduje je po zarejestrowanej nazwie tabeli, gdy porównanie tożsamości obiektów nie da wyniku. Dzięki temu kod zapisu należący do pakietu może bezpiecznie korzystać z tabel silnika.

## Zapis i odzyskiwanie danych

Każdy zapis oznacza zmienione tabele jako wymagające utrwalenia. Krótkie opóźnienie łączy zmiany następujące blisko siebie, a licznik bezpieczeństwa co jakiś czas zapisuje zaległą pracę. Przy kontrolowanym wyłączeniu serwer czeka na trwające zapisy, a potem utrwala wiersze zmienione w ich trakcie.

Marinara zapisuje każdą migawkę do pliku tymczasowego, opróżnia bufor i atomowo zmienia nazwę pliku. Przed podmianą odświeża poprzednią zdrową migawkę jako plik `.bak`. Przy starcie odtwarza nieczytelny plik główny z kopii, o ile to możliwe. Jeśli żadna z kopii nie nadaje się do użytku, Marinara odsuwa uszkodzone pliki, dodając do nazwy znacznik czasu, i startuje z pustą tylko tą jedną tabelą, żeby interfejs pozostał dostępny i dało się naprawić dane.

## Dzierżawa zapisu

Tylko jeden proces serwera naraz zapisuje do katalogu przechowywania. Przy starcie magazyn tworzy w nim katalog `.writer-lease` z plikiem `owner.json`, który zapisuje PID procesu zapisującego, identyfikator hosta, identyfikator rozruchu, przestrzeń nazw PID, nazwę hosta i losowy token, a przy zamykaniu usuwa ten katalog. Drugi proces, który znajdzie dzierżawę, odmawia startu z błędem `StorageWriterLeaseError`, chyba że potrafi udowodnić, że poprzedni proces zapisujący już nie działa.

Żeby to udowodnić, drugi proces musi najpierw ustalić, że oba działały na tej samej maszynie: zgodnego identyfikatora hosta, prywatnego katalogu domowego środowiska Termux albo, gdy jedna ze stron nie ma identyfikatora hosta, pamięci masowej dostępnej tylko z tej maszyny. W systemach Linux i Android jest to lokalny system plików. W systemie Windows jest to dysk typu `Fixed` (a nie ścieżka sieciowa, wymienna ani UNC), a dzierżawa musi pochodzić od natywnego procesu zapisującego systemu Windows z nazwą tego komputera. Dzierżawa na tej samej maszynie jest odzyskiwana, gdy należy do wcześniejszego rozruchu (w systemie Windows czasy rozruchu różniące się najwyżej o 5 minut liczą się jako ten sam rozruch), gdy jej gniazdo sprawdzania aktywności przestało odpowiadać (Docker i Termux) albo gdy jej PID zakończył działanie lub (poza dowodem dla dysku Windows) należy teraz do nowszego procesu. Współdzielona lub sieciowa pamięć masowa pozostaje zablokowana, a błąd wskazuje dzierżawę do ręcznego usunięcia po zatrzymaniu wszystkich procesów.

Dowody obejmuje `scripts/regressions/server/storage-writer-lock.regression.ts`.

## Transakcje

Transakcje działają na migawkach kopiowanych przy zapisie (copy-on-write), a ich zasięg wyznacza `AsyncLocalStorage`. Tabela jest klonowana dopiero wtedy, gdy dana transakcja pierwszy raz ją zmienia. Jeśli funkcja zwrotna zgłosi błąd, przywracane są tylko tabele zmienione przez tę transakcję, a równoległe zapisy w innych tabelach zostają nienaruszone.

## Dodawanie tabeli

Przy dodawaniu trwałych danych wykonaj kolejno te kroki:

1. Zdefiniuj tabelę w `packages/server/src/db/schema/`, używając `fileTable` i plikowych konstruktorów kolumn.
2. Wyeksportuj ją z `db/schema/index.ts`.
3. Zadeklaruj klucze naturalne opcją tabeli `uniqueBy`.
4. Zarejestruj jej nazwę w `FILE_BACKED_TABLES`; jeśli wiersze mają być grupowane pod właścicielem zamiast według klucza głównego, dodaj stabilną kolumnę nadrzędną do `SHARD_KEY_COLUMNS`.
5. Zdefiniuj w `file-table-rows.ts` relacje kaskadowe lub ustawiające wartość null, jeśli są potrzebne. Tabela przechowująca wiersze dla poszczególnych swipe'ów wiadomości (kolumna `swipeIndex`) trafia do `SWIPE_KEYED_TABLES` w `services/storage/swipe-state.ts`, żeby usunięcie swipe'a usuwało jego wiersze i zmieniało numerację późniejszych, albo do `SWIPE_INDEX_EXEMPT_TABLES` z uzasadnieniem. Test regresji stanu swipe'ów nie przejdzie, dopóki tabela nie znajdzie się na jednej z tych list. Stan zmieniający inne wiersze, gdy jego swipe jest wyświetlany, trafia na listę procedur obsługi wyświetlanego swipe'a w `chats.storage.ts`; te procedury działają wewnątrz transakcji wiadomości. Dwa skutki są zapisywane po zatwierdzeniu transakcji, bo korzystają z kolejki metadanych czatu: zebrane przez procedury zmiany zmiennych czatu i czasu działania lorebooków (odtwarzane po zwolnieniu kolejek wiadomości) oraz ekwipunek trybu Game mode, który przełączają samodzielnie `setActiveSwipe` i `removeSwipe`.
6. Dodaj metadane kolumn JSON w `services/mari-db/mari-db.service.ts`, gdy pole tekstowe zawiera ustrukturyzowany JSON.
7. Sprawdź, czy kopia zapasowa profilu i jej przywracanie działają poprawnie.
8. Uruchom `pnpm check` oraz odpowiednie testy regresyjne zapisu danych.

Definicje tabel, metadane relacji, przenośność profilu i walidację Mari DB utrzymuj zgodne w ramach jednej zmiany.
