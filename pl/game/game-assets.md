# Zasoby gry: muzyka, dźwięki, sprite'y i tła

Zasoby gry to pliki multimedialne, które Game Mode odtwarza i pokazuje: muzyka, dźwięki, grafika postaci i tła scen. Ten przewodnik pokazuje, jak korzystać z zestawu startowego, wgrywać własne pliki w menedżerze **Asset Browser** (przeglądarka zasobów), ograniczać zasoby dostępne dla gry oraz generować efekty dźwiękowe i muzykę.

Game Mode automatycznie korzysta z biblioteki. Muzykę, dźwięki otoczenia i tła dobiera do sceny, więc w trakcie gry nie przypisujesz zasobów ręcznie.

| Kategoria | Co to jest |
| --- | --- |
| **Music** | Ścieżki muzyki w tle, zmieniające się razem ze sceną. |
| **Ambient** | Zapętlone dźwięki otoczenia, na przykład natura, miasto lub wnętrza. |
| **Sound Effects** (SFX) | Krótkie dźwięki do menu, walki i eksploracji. |
| **Sprites** | Grafika postaci i obiektów pokazywana na ekranie. |
| **Backgrounds** | Obrazy scen widoczne za historią. |

## Zestaw startowy

Marinara instaluje darmową bibliotekę startową przy pierwszym uruchomieniu serwera, a przy kolejnych uruchomieniach odświeża ją, jeśli wbudowany zestaw się zmienił. Zestaw zawiera:

- Pięć ścieżek **Music** dla różnych nastrojów sceny.
- Pętle **Ambient** w folderach `nature`, `urban` i `interior`.
- **Sound Effects** do menu, walki i eksploracji.

Foldery **Backgrounds** i **Sprites** w panelu Asset Browser są na starcie puste. Wbudowanych sprite'ów postaci nie ma, więc dodaj grafikę pasującą do własnych gier. Przy tłach Game Mode korzysta też z własnej biblioteki teł aplikacji. W nowej instalacji zawiera ona 13 startowych obrazów i zwykły `Black.jpg`, a gry mogą ich używać bez wgrywania czegokolwiek. Jeśli w tym folderze były już obrazy, przywracany jest tylko `Black.jpg`. Wygenerowana grafika scen i wgrane przez ciebie pliki są do nich dodawane.

Wszystkie wbudowane pliki audio mają licencję CC0 (domena publiczna, można ich używać bez ograniczeń). Informacje o autorach każdego pliku znajdują się w pliku `CREDITS.md`, który trafia na dysk razem z zasobami. Aplikacja go nie wyświetla.

Wbudowane pliki i foldery są chronione. Nie da się ich usunąć ani przenieść w panelu **Asset Browser**, ale można zmieniać ich nazwy i je kopiować.

## Otwieranie panelu Asset Browser

**Asset Browser** to menedżer plików dla zasobów gry. Otwórz go z panelu **Settings** (Ustawienia):

1. Otwórz **Settings**.
2. Przejdź do zakładki **Data**.
3. Znajdź sekcję **Game Assets** i kliknij **Asset Browser**.

Albo otwórz go z gry:

1. Otwórz czat w trybie Game Mode.
2. Kliknij lub dotknij przycisk **Game Assets** (ikona folderu) blisko prawego górnego rogu czatu. Na komputerze i telefonie możesz przeciągnąć go w inne miejsce.

Przycisk pojawia się tylko w czatach w trybie Game Mode. Otwiera **Game Assets** z panelem **Asset Browser** w środku: jako ruchome okno na komputerze albo panel na całą szerokość ekranu na telefonie. Jeśli okno zostało przeniesione przyciskiem **Put back in Chat Settings**, otwórz zamiast niego sekcję **Game Assets** w Chat Settings.

Pasek narzędzi pokazuje ścieżkę nawigacji zaczynającą się od **Game Assets**, przełącznik **Grid view** i **List view**, przyciski **Upload**, **New**, **Rescan** i **Open in system folder** oraz pole **Search in folder**. Na szerszych ekranach drzewo folderów po lewej stronie pozwala przeskakiwać między kategoriami.

## Wgrywanie własnych zasobów

Marinara sprawdza każdy wgrywany plik według zasad z części [Typy i rozmiary plików](#file-types-and-sizes). Wybierz jeden z dwóch sposobów.

### Wgrywanie z panelu Asset Browser

1. Otwórz panel **Asset Browser**.
2. Otwórz jeden z pięciu folderów kategorii albo podfolder w jego środku.
3. Kliknij **Upload** i wskaż pliki albo przeciągnij je na obszar plików.

Musisz być wewnątrz folderu kategorii. Jeśli upuścisz pliki na najwyższym poziomie, aplikacja poprosi o otwarcie folderu kategorii.

### Wgrywanie z panelu Settings

1. Otwórz **Settings** i przejdź do zakładki **Data**.
2. W sekcji **Game Assets** wybierz kategorię z listy **Type**: **Music**, **Ambient**, **Sound Effects**, **Sprites** albo **Backgrounds**.
3. Ustaw miejsce docelowe w polu **Folder** albo zostaw wartość domyślną.
4. Kliknij **Choose Files** i zaznacz pliki.
5. Kliknij **Upload to Server**.

Jeśli to nie zadziałało: komunikat błędu wymienia dopuszczalne typy plików dla tej kategorii. Przy muzyce sprawdź ścieżkę folderu (zobacz [Zasada folderów muzycznych](#the-music-folder-rule)).

Domyślne wartości pola **Folder**:

| Typ | Folder domyślny |
| --- | --- |
| **Music** | `exploration/fantasy/calm` |
| **Ambient** | `nature` |
| **Sound Effects** | `exploration` |
| **Sprites** | `generic-fantasy` |
| **Backgrounds** | `custom` |

<a id="file-types-and-sizes"></a>

### Typy i rozmiary plików

| Kategoria | Dopuszczalne typy plików |
| --- | --- |
| Music, Ambient, Sound Effects | MP3, OGG, WAV, FLAC, M4A, AAC, WebM |
| Sprites | PNG, JPG, JPEG, GIF, WebP, AVIF, SVG |
| Backgrounds | PNG, JPG, JPEG, GIF, WebP, AVIF |

Pliki audio i obrazy mogą mieć do 50 MB każdy. Pliki tekstowe mogą mieć do 10 MB.

<a id="the-music-folder-rule"></a>

### Zasada folderów muzycznych

Każda ścieżka muzyczna musi znajdować się w trzypoziomowej ścieżce `state/genre/intensity`, na przykład `exploration/fantasy/calm`. Jeśli ścieżka nie pasuje, wgrywanie kończy się błędem. Dzięki temu układowi Game Mode wie, kiedy odtworzyć każdą ścieżkę.

- Stan: `exploration`, `dialogue`, `combat`, `travel_rest`.
- Gatunek: `fantasy`, `horror`, `romance`, `mystery`, `scifi`, `modern`, `slice_of_life`, `adventure`, `drama` albo `custom`.
- Intensywność: `calm`, `tense`, `intense`.

Foldery dźwięków otoczenia, efektów dźwiękowych, sprite'ów i teł nie mają takiej zasady. Ich podfoldery możesz nazywać dowolnie.

## Porządkowanie zasobów

Kliknij plik lub folder prawym przyciskiem myszy na komputerze albo użyj jego menu "...", żeby zobaczyć dostępne działania.

| Działanie na pliku | Co robi |
| --- | --- |
| **Rename** | Nie powiedzie się, jeśli taka nazwa jest już zajęta w tym folderze. |
| **Move**, **Copy** | Wysyła plik do innego folderu przez okno wyboru folderu. |
| **Delete**, **Download** | Usuwa plik albo zapisuje go na twoim urządzeniu. |

| Działanie na folderze | Co robi |
| --- | --- |
| **Create subfolder** | Tworzy w nim nowy folder. |
| **Open in system folder** | Pokazuje go w menedżerze plików komputera. |
| **Delete folder** | Jeśli są w nim pliki, najpierw zaznacz **Delete everything inside**. |

Przycisk **New** na pasku narzędzi tworzy w bieżącym folderze **New folder**, **New text file** albo **New markdown file**. Żeby zadziałać na wielu plikach, zaznacz ich pola wyboru. Pasek pokazuje, ile plików zaznaczono, oraz przyciski **Select all**, **Move**, **Copy** i **Delete**. Duże foldery wczytują się w częściach. Kliknij **Wczytaj więcej**, żeby zobaczyć następną część.

Do każdego folderu można dopisać krótką notatkę. Kliknij tekst opisu albo podpowiedź **Add description...**, żeby ją napisać. Pięć folderów kategorii ma stałe opisy.

### Ponowne skanowanie po zmianach spoza aplikacji

Marinara trzyma wewnętrzną listę zasobów, żeby Game Mode szybko je odnajdywał. Przy wgrywaniu przez aplikację lista aktualizuje się sama. Jeśli skopiujesz pliki do folderu zasobów gry na komputerze poza aplikacją, kliknij **Rescan**, żeby ponownie odczytać folder. **Rescan** jest na pasku narzędzi panelu **Asset Browser** i w sekcji **Game Assets** w panelu **Settings**.

### Otwieranie folderu na komputerze

**Open in system folder** działa tylko wtedy, gdy korzystasz z aplikacji na tym samym komputerze, na którym działa serwer. Na telefonie, tablecie lub innym komputerze aplikacja informuje, że foldery systemowe można otworzyć wyłącznie z urządzenia, na którym działa aplikacja Marinara.

## Wybór zasobów dostępnych dla gry

Czat w trybie Game Mode może korzystać tylko z części folderów zasobów, na przykład po to, żeby wesoła muzyka nie trafiła do gry grozy.

1. W trakcie konfiguracji rozwiń sekcję **Adjust Game Assets for this Game** (dopasowanie zasobów do tej gry) w kroku **Features** (funkcje). W istniejącej grze otwórz okno **Game Assets** tej gry.
2. Kliknij **Game assets**. Napis zmieni się na **Selecting**.
3. Użyj małej kontrolki stanu przy każdym folderze, żeby go włączyć albo wykluczyć.

Pasek pokazuje "All folders included" albo liczbę wykluczonych folderów. **Reset to all** znów włącza wszystkie. Wybór zapisuje się tylko dla tego czatu. Zmienia foldery, z których Game Mode może wybierać, ale nie usuwa ani nie ukrywa żadnego pliku.

<a id="match-assets-by-meaning"></a>

## Dopasowywanie zasobów po znaczeniu

Game Mode i **Sound Cues** (sygnały dźwiękowe) w trybie Roleplay wybierają zasób według słów w nazwach jego folderów i pliku, więc zapytanie o "crackling fire" nie znajdzie pliku o nazwie `hearth.ogg`. Ustawienie **Match assets by meaning** (dopasowywanie zasobów po znaczeniu) porównuje też znaczenie. Korzysta z embeddingów, czyli liczb, które model tworzy z tekstu tak, żeby teksty o tej samej rzeczy dostawały zbliżone liczby. Działa dla muzyki, dźwięków otoczenia, efektów dźwiękowych i teł.

**Zanim zaczniesz:** wybierz model w zadaniu **Embeddings** (embeddingi) w panelu **Connections** (Połączenia) albo zostaw **Marinara's own search** (własne wyszukiwanie aplikacji Marinara). Zobacz [Embeddingi](../connections/providers-reference.md#embeddings).

1. Otwórz **Settings** i przejdź do zakładki **Data**.
2. W sekcji **Game Assets** włącz **Match assets by meaning**.

Ustawienie jest początkowo wyłączone. Po jego włączeniu Marinara wektoryzuje każdy plik muzyki, dźwięku otoczenia, efektu dźwiękowego i tła, czyli raz tworzy liczby dla każdego pliku. Przy dużej bibliotece to trochę trwa, a do zakończenia tego procesu scena może dopasowywać zasoby tylko po słowach. Potem wektoryzowane są tylko nowe lub zmienione pliki, na przykład po wgraniu albo po użyciu **Rescan**. Jeśli zmienisz model w zadaniu **Embeddings**, Marinara ponownie wektoryzuje bibliotekę.

Marinara porównuje zapytanie z kategorią każdego zasobu, nazwami folderów, nazwą pliku, notatkami folderów, a przy wygenerowanym dźwięku także z jego opisem. Z modelem embeddingów odczytującym obrazy, takim jak wbudowany Nemotron-3.5-Embed-1B, tło jest też porównywane na podstawie tego, co przedstawia obraz, więc mało konkretna nazwa pliku ma mniejsze znaczenie. Plik zostaje wybrany tylko wtedy, gdy jest wystarczająco bliski znaczeniem. Jeśli żaden plik nie jest wystarczająco bliski znaczeniem, Marinara dopasowuje zasoby po słowach, tak jak przy wyłączonym ustawieniu.

Jeśli to nie zadziałało: przetestuj model embeddingów przyciskiem **Test embedding** (test embeddingu) w jego koncie. **Marinara's own search** nie działa w wersjach Lite ani w systemie Android, więc tam wybierz model embeddingów, bo inaczej dopasowanie korzysta tylko ze słów.

<a id="generated-sound-effects-and-music"></a>

## Generowane efekty dźwiękowe i muzyka

Game Mode potrafi generować efekty dźwiękowe i muzykę przez konto **Music & Sound Effects** (muzyka i efekty dźwiękowe). Wybierz ElevenLabs, SunoAPI albo własny zgodny serwer. Każdy nowy dźwięk lub utwór korzysta z konta w tej usłudze. Wbudowane pliki audio są dostępne bez generowania.

**Zanim zaczniesz:** potrzebujesz konta **Music & Sound Effects**. W **Connections → Add account** (połączenia, dodanie konta) kliknij **Music**, a potem swoją usługę. Zobacz [Dodawanie konta muzyki i efektów dźwiękowych](../connections/connecting-to-a-provider.md#adding-a-music--sound-effects-account). Jeśli nie masz takiego konta, karta **Game Audio** (dźwięk w grze) w kreatorze konfiguracji ma przycisk **Add account**, który otwiera to samo okno.

Żeby później zmienić konto:

1. W panelu **Connections** otwórz model konta przyciskiem **Edit model** (edycja modelu).
2. Wybierz usługę, wpisz jej klucz i wybierz modele muzyki oraz efektów dźwiękowych. Muzyka SunoAPI wymaga też publicznego adresu zwrotnego HTTPS. Własny serwer potrzebuje ścieżek endpointów.
3. Włącz **Sound-effect generation** (generowanie efektów dźwiękowych), **Music generation** (generowanie muzyki) albo oba przełączniki.
4. Zapisz konto. Zobacz [konfigurację dostawców i limity](../connections/providers-reference.md#music--sound-effects).

Potem włącz generowanie przy tworzeniu gry:

1. W kroku **Features** kreatora konfiguracji znajdź kartę **Game Audio**.
2. Przy wyborze konta wybierz swoje konto albo zostaw **Use the default Music & Sound Effects account** (użycie domyślnego konta muzyki i efektów dźwiękowych).
3. Zostaw włączone **Sound effects** (efekty dźwiękowe) i **Music** (muzyka) albo wyłącz to, czego nie chcesz.

Każdy przełącznik wymaga włączenia odpowiedniej funkcji w wybranym koncie. Konto Audio obsługujące wyłącznie mowę nie jest używane do generowania.

W trakcie gry:

- **Sound effects.** Po turach GM Marinara prosi usługę o krótkie dźwięki pasujące do sceny.
- **Music.** Marinara komponuje jeden instrumentalny utwór, trwający około dwóch minut, dla każdego miejsca odwiedzanego przez drużynę i dla każdego rodzaju walki, na przykład walki z bossem. Każdy utwór powstaje raz i jest używany ponownie. Utwór nowego miejsca zaczyna grać przy późniejszej zmianie sceny, więc muzyka nie zmienia się w środku sceny. Utwór walki płynnie się pojawia, gdy tylko jest gotowy.

Wygenerowane dźwięki i utwory zapisują się razem z zasobami gry, więc ten sam dźwięk nie powstaje dwa razy. Wygenerowany dźwięk zachowuje też opis, z którego powstał. Dzięki temu Game Mode i **Sound Cues** w trybie Roleplay mogą go wybrać przy późniejszym zapytaniu sformułowanym inaczej. Jeśli muzykę w grze odtwarza agent **Music DJ**, Game Mode nie generuje muzyki.

## Własny folder muzyki dla agenta Music DJ

**Music DJ** to pomocniczy agent, który potrafi odtwarzać muzykę w trakcie gry. W trybie Custom odtwarza ścieżki z wybranego folderu. Po włączeniu agenta **Music DJ** dla czatu ustawienia Music DJ w tym czacie pokazują **Apply to** (zastosowanie do). To ustawienie określa, czy folder jest zapisywany dla tego czatu, dla jedynej postaci w czacie czy dla wszystkich czatów. **In use:** (w użyciu) pokazuje folder, z którego czat odtwarza muzykę. Przy **All chats (default)** (wszystkie czaty, domyślnie) źródło **Game Assets** przyjmuje ścieżkę wewnątrz zasobów gry, na przykład `music` albo `music/combat`. Żeby dać czatowi albo postaci własny folder, zobacz [Osobny folder dla czatu lub postaci](../media/music.md#use-a-different-folder-for-a-chat-or-character).

Pełny edytor agenta **Music DJ** ma sekcję **Custom Music Library**. Przełącznik **Use Game Assets music folder** przełącza między dwoma trybami:

- Włączony: pole **Game Assets music folder** wskazuje folder wewnątrz zasobów gry. **Open Folder** otwiera go na komputerze z serwerem.
- Wyłączony: **Default music folder on this device** (domyślny folder muzyki na tym urządzeniu) odtwarza muzykę z dowolnego folderu na komputerze, na którym działa serwer. Kliknij **Select Folder** albo wklej ścieżkę.

Wybór folderu spoza aplikacji wymaga podwyższonych uprawnień. Na tym samym komputerze co serwer działa bez dodatkowej konfiguracji. Z innego urządzenia lub przez zdalny dostęp najpierw skonfiguruj dostęp administracyjny. Zobacz [Dostęp zdalny](../REMOTE_ACCESS.md). Resztę informacji o odtwarzaczu muzyki znajdziesz w przewodniku [Music DJ](../media/music.md).

## Powiązane przewodniki

- [Music DJ: Spotify, YouTube i muzyka lokalna](../media/music.md)
- [Obsługiwani dostawcy AI](../connections/providers-reference.md)
- [Game Mode: pierwsze kroki](getting-started.md)
- [Dostęp zdalny: logowanie i lista dozwolonych adresów IP](../REMOTE_ACCESS.md)
