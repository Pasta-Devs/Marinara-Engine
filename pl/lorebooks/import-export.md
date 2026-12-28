# Importowanie i eksportowanie lorebooków

Importuj lorebooki, żeby wczytać fakty o świecie z plików, i eksportuj je, żeby je udostępnić albo zrobić ich kopię zapasową. Ten przewodnik omawia pojedyncze pliki, wiele plików naraz oraz cztery formaty eksportu. Lorebook to zbiór notatek wyzwalanych słowami kluczowymi, które Marinara dokłada do promptu (tekstu wysyłanego do AI), gdy padnie pasujące słowo. W innych narzędziach ta funkcja nazywa się World Info.

## Co można zaimportować

Marinara sama rozpoznaje rodzaj pliku i nie potrzebujesz konta ani klucza API.

| Plik | Co to jest |
| --- | --- |
| `.json` | Lorebook wyeksportowany z aplikacji Marinara, który zachowuje każde pole i każdy folder, albo plik World Info z innego narzędzia, na przykład SillyTavern World Info lub format "character-book" z kart postaci V2. Marinara przekłada jego pola na własne. |
| `.md` lub `.csv` | Plik Markdown lub CSV w formacie eksportowanym przez aplikację Marinara. Każdy plik staje się nowym lorebookiem nazwanym tak jak plik. Format opisuje sekcja [Importowanie wpisów z plików Markdown lub CSV](#import-entries-from-markdown-or-csv). |
| `.zip` | Kilka powyższych plików w jednym archiwum zip, na przykład z eksportu zbiorczego. Marinara rozpakowuje je i importuje każdy plik. |

## Importowanie lorebooka

1. Otwórz panel **Lorebooks** (lorebooki).
2. Kliknij ikonę strzałki pobierania w górnym rzędzie, środkową z trzech ikon. Jej podpowiedź brzmi **Import**. Ikona plusa to **New**, a ikona znacznika to **Select**.
3. W oknie **Importuj lorebook** dotknij albo kliknij pole z napisem **Drop one or more lorebook files here or click to browse** i wskaż pliki. Na komputerze możesz też upuścić pliki na to pole. Możesz wybrać kilka naraz i łączyć różne typy plików.
4. Poczekaj, aż okno samo się zamknie. Komunikat podaje nazwę lorebooka albo liczbę zaimportowanych. Nowe lorebooki są w panelu **Lorebooks**.
5. Jeśli okno pozostaje otwarte, przeczytaj uwagę przy każdym pliku, a potem kliknij **Close**. Dzieje się tak, gdy import pliku się nie udał (czerwony znak z błędem) albo gdy Marinara przeniosła wpisy w inne miejsce promptu, na przykład te, które SillyTavern umieszcza obok notatki autora.

Marinara zachowuje datę zapisaną w pliku jako datę utworzenia.

Jeśli to nie zadziałało: przeczytaj błąd przy pliku. Plik, który nie jest lorebookiem albo jest uszkodzony, zawodzi sam, a pozostałe pliki się importują.

<a id="download-a-lorebook-from-chub"></a>

## Pobieranie lorebooka z serwisu Chub

Lorebooki udostępnione w serwisie [Chub](https://chub.ai/lorebooks) można zaimportować bez wcześniejszego zapisywania pliku. Gdy Marinara działa w aplikacji mobilnej na samym telefonie, przycisk **Download** jest wyszarzony i zamiast tego importujesz plik lorebooka.

1. Otwórz panel **Lorebooks**.
2. Kliknij u góry **Download** (pobranie). Przeglądarka kart otworzy się z tytułem **Browse lorebooks online** (przeglądanie lorebooków online).
3. Użyj wyszukiwarki, sortowania lub filtra tagów, a potem kliknij lorebook. Jego strona pokazuje opis i pierwszych 30 wpisów. Kliknij wpis, żeby go przeczytać.
4. W sekcji **Imported tags** (importowane tagi) wybierz **All tags** (wszystkie tagi), **No tags** (bez tagów) albo **Existing only** (tylko tagi, których już używają twoje lorebooki).
5. Kliknij **Import**. Lorebook, wszystkie jego wpisy, obraz i wybrane tagi pojawią się w panelu **Lorebooks**.

Serwis Chub nie udostępnia filtrowania lorebooków dla dorosłych, więc pozostają widoczne. Lorebook, którego tagi zawierają NSFW, ma plakietkę **NSFW**, a jego obraz jest rozmyty, dopóki pole wyboru **NSFW** jest wyłączone. Zaznacz je, żeby zobaczyć te obrazy. Obrazy lorebooków bez takiego tagu nie są rozmywane bez względu na treść.

## Po imporcie

Zaimportowany lorebook od razu działa ze słowami kluczowymi. Jeśli korzystasz z wyszukiwania semantycznego, zbuduj jego wektory od nowa. Zobacz [Wyszukiwanie semantyczne w lorebookach](semantic-search.md).

## Eksportowanie lorebooka

1. W panelu **Lorebooks** kliknij lorebook, żeby go otworzyć.
2. Kliknij **…** (**Więcej działań**) w nagłówku edytora, a potem **Eksportuj lorebook**.
3. W oknie **Export Lorebook** (eksport lorebooka) wybierz format. Przeglądarka pobiera plik.

| Format | Co dostajesz | Do czego służy |
| --- | --- | --- |
| **Marinara Native** | Każde pole wpisu i każdy folder. Nazwa pliku kończy się na `.marinara.json`. | Przeniesienie lorebooka do innej instalacji aplikacji Marinara Engine. |
| **Compatible JSON** | Plik World Info bez folderów, z nazwą kończącą się na `.json`. Część szczegółów właściwych tylko dla aplikacji Marinara Engine przepada. | Inne narzędzia do roleplayu. |
| **Markdown** | Jeden nagłówek `## Name` na każdy wpis, z linią `Keys:`. | Czytanie i edycja w edytorze tekstu. |
| **CSV** | Arkusz z kolumnami name, keys, content, folder, enabled, constant i probability. | Edycja wielu wpisów w arkuszu kalkulacyjnym. |

## Eksportowanie wielu lorebooków naraz

1. W panelu **Lorebooks** kliknij ikonę znacznika (**Select**).
2. Zaznacz każdy lorebook, który chcesz wyeksportować.
3. Kliknij **Export** na pasku na dole. Otwiera się okno **Eksportuj lorebook**.
4. Wybierz format. Przeglądarka pobiera jedno archiwum zip z jednym plikiem na lorebook w tym formacie, na przykład `marinara-lorebooks.zip`.

Gdy zaznaczysz jeden lorebook, otrzymasz jego plik bez archiwum zip. Żeby ponownie wczytać archiwum zip, zaimportuj je w oknie **Importuj lorebook**. Użyj formatu **Marinara Native**, żeby przywrócić każde pole i każdy folder.

<a id="import-entries-from-markdown-or-csv"></a>

## Importowanie wpisów z plików Markdown lub CSV

Wpisy można dodać do lorebooka z pliku tekstowego Markdown lub CSV, na przykład takiego, który zmieniono po eksporcie.

1. Otwórz lorebook, kliknij **…** (**Więcej działań**) w nagłówku edytora, a potem **Import entries from Markdown or CSV** (import wpisów z plików Markdown lub CSV).
2. W oknie **Import entries** (import wpisów) kliknij **Choose file** (wybór pliku) albo wklej tekst do pola.
3. Sprawdź pole **Format**. Marinara odgaduje format na podstawie tekstu.
4. Przeczytaj podgląd. W Markdown użyj jednego nagłówka `## Name` na każdy wpis, opcjonalnej linii `Keys: a, b`, a potem tekstu. W CSV użyj wiersza nagłówka z kolumnami name, keys i content oraz opcjonalnymi kolumnami folder, enabled, constant i probability. Podgląd pokazuje, ile wpisów jest gotowych, i wypisuje błędy oraz ostrzeżenia z numerami linii.
5. W polu **Import into** (cel importu) wybierz **This lorebook** (ten lorebook) albo **New lorebook** (nowy lorebook). Dla nowego wpisz nazwę w polu **New lorebook name** (nazwa nowego lorebooka).
6. W polu **When an entry name already exists** (gdy nazwa wpisu już istnieje) wybierz **Skip the imported entry** (pominięcie importowanego wpisu), **Import as a renamed copy** (import jako kopii pod zmienioną nazwą) albo **Overwrite the existing entry** (nadpisanie istniejącego wpisu).
7. Kliknij przycisk **Import**, który pokazuje liczbę wpisów.

Podręczne powiadomienie mówi, ile wpisów dodano, nadpisano i pominięto.

Jeśli to nie zadziałało: przycisk pozostaje nieaktywny, gdy plik ma błąd dotyczący całego pliku, na przykład brak wymaganych kolumn, albo gdy żaden wpis nie jest poprawny. Popraw linie wskazane w podglądzie.

## Importowanie całego folderu SillyTavern

Import z pełnego folderu aplikacji SillyTavern, razem z postaciami, czatami i presetami, opisuje przewodnik [Importowanie z SillyTavern](../data/importing-from-sillytavern.md).

## Powiązane przewodniki

- [Lorebooki – przegląd](overview.md)
- [Podpinanie lorebooków do postaci i person](linking-to-characters.md)
- [Wyszukiwanie semantyczne w lorebookach](semantic-search.md)
- [Importowanie z SillyTavern](../data/importing-from-sillytavern.md)
