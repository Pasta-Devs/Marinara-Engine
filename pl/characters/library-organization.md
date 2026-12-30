# Porządkowanie biblioteki postaci

Panel **Characters** (postacie) to lista na pasku bocznym ze wszystkimi postaciami, które utworzono lub zaimportowano. Służy do wyszukiwania, sortowania, grupowania postaci w foldery, oznaczania ulubionych, filtrowania po tagach oraz eksportowania i usuwania wielu postaci naraz.

## Panel Characters

Z górnej części panelu możesz:

- Kliknąć **Download** (pobranie), żeby otworzyć [Card browser](bot-browser.md) i znaleźć postacie w publicznych serwisach.
- Kliknąć **Add** (dodaj), żeby otworzyć okno **Create character** (tworzenie postaci).
- Kliknąć **Import / Export** (import i eksport), żeby zaimportować pliki postaci albo wyeksportować kilka postaci. Zobacz [Importowanie i eksportowanie kart postaci](import-export.md).
- Kliknąć **More actions** (więcej działań, przycisk **⋯** obok menu sortowania) i wybrać **Select characters** (zaznaczanie postaci), żeby włączyć tryb zaznaczania do działań zbiorczych.

Każdy wiersz pokazuje awatar, nazwę, opcjonalną linię z tytułem, autora i wersję, do 3 tagów oraz przybliżoną liczbę tokenów. Mała plakietka z gwiazdką oznacza ulubioną postać. Po najechaniu na wiersz pojawiają się **Duplicate** (duplikowanie) i **Delete** (usuwanie). Przy dużej liczbie postaci kliknij **Load more** (wczytanie kolejnych) na dole, żeby wczytać następną stronę.

### Widok siatki

Przyciski **List view** (widok listy) i **Grid view** (widok siatki) znajdują się na końcu nagłówka **Characters**, nad listą. Marinara zapamiętuje wybór dla każdego panelu.

Siatka pokazuje obraz każdej postaci, a im szerszy panel, tym więcej kolumn. Przeciągnij suwak **Picture size** (rozmiar obrazów) obok przycisków, żeby zmniejszyć lub powiększyć obrazy, od 10% do 300%. Przycisk **Full screen** (pełny ekran) w nagłówku panelu otwiera siatkę na całe okno. Na telefonie tego przycisku nie ma. Naciśnij **Escape** lub przycisk zamykania, żeby wrócić. Otwarcie edytora też ją zamyka. Kliknij obraz, żeby zobaczyć kartę w powiększeniu. Stamtąd **Edit character** (edytuj postać) otwiera edytor, a **Chat now** (rozpocznij czat) zaczyna czat.

### Pływające okno panelu Characters (komputer)

Kliknij **Float Characters** (pływające okno Characters) w nagłówku panelu (przycisk obrazu w obrazie) albo zdecydowanie przeciągnij nagłówek, żeby otworzyć panel we własnym oknie obok swojej pracy. Po rozciągnięciu panel pokazuje wiersze listy w dwóch kolumnach, a w bardzo szerokim oknie w trzech. Przesuwanie, dokowanie i zamykanie działają tak samo jak w panelu Settings: zobacz [Pływające okno panelu obok twojej pracy](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

<a id="search"></a>

## Wyszukiwanie

Wpisz tekst w pole wyszukiwania na górze. Tekst zastępczy brzmi **Search characters/tags** (szukaj postaci/tagów). Zwykły tekst jest porównywany z nazwą postaci, tytułem, opisem i tagami, bez rozróżniania wielkości liter. Po wpisaniu `knight` zobaczysz każdą postać, która ma "knight" w którymkolwiek z tych miejsc.

| Zapytanie | Co znajduje |
| --- | --- |
| `male genshin` albo `male,genshin` | Karty, które mają oba dokładne tagi. |
| `male "Modern AU"` | Tag ze spacjami lub przecinkami ujmij w cudzysłów. |
| `-tag:"slow burn"` | Ukrywa każdą kartę z tym tagiem, nawet jeśli reszta zapytania do niej pasuje. |
| `-vampire` | To samo dla tagu jednowyrazowego. Cudzysłowy można pominąć. |
| `mage -tag:"villain"` | Karty pasujące do "mage", bez tych z tagiem "villain". |

Zwykłe wyszukiwanie fraz nadal działa. Ten sam sposób wyszukiwania działa też dla person.

## Sortowanie

Wybierz kolejność na liście rozwijanej sortowania obok pola wyszukiwania.

| Opcja | Działanie |
| --- | --- |
| **Manual order** | Kolejność ustawiona przez ciebie. |
| **A-Z** | Nazwy od A do Z. |
| **Z-A** | Nazwy od Z do A. |
| **Newest** | Najpierw ostatnio utworzone. |
| **Oldest** | Najpierw najstarsze. |
| **Favorites** | Najpierw ulubione, potem cała reszta. |
| **Most tokens** (najwięcej tokenów) | Najpierw największe karty, według szacunku pokazanego w każdym wierszu. Foldery są sortowane według łącznego rozmiaru kart. |
| **Fewest tokens** (najmniej tokenów) | Najpierw najmniejsze karty. |

Sortowanie według rozmiaru pomaga znaleźć karty do skrócenia lub rozbudowania. Licznik szacuje rozmiar tekstu samej karty. Nie korzysta z tokenizatora twojego modelu. Persony, lorebooki i presety promptów mają te same dwie opcje sortowania.

Żeby ustawić własną kolejność, przeciągnij wiersz w górę lub w dół albo naciśnij <kbd>Alt</kbd>+<kbd>Up</kbd> lub <kbd>Alt</kbd>+<kbd>Down</kbd> na wierszu, który ma fokus. Każdy z tych sposobów przełącza sortowanie na **Manual order** (kolejność ręczna).

## Foldery

Foldery grupują pokrewne postacie, na przykład według historii albo serii, dzięki czemu długą listę łatwiej przejrzeć. Są opcjonalne.

1. Kliknij **New folder** (nowy folder), wpisz nazwę i kliknij **Create** (utwórz).
2. Żeby później zmienić jego nazwę, kliknij go dwukrotnie, dotknij go dwukrotnie albo zaznacz go i naciśnij <kbd>F2</kbd>. Wpisz nową nazwę i naciśnij <kbd>Enter</kbd>.
3. Przeciągnij wiersz postaci na folder, żeby umieścić ją w środku. Gdy masz już folder, wyświetla się wskazówka **Drag and drop characters to folders, double-click or double-tap to rename**.

Żeby wyjąć postać z folderu, najedź na jej wiersz wewnątrz folderu i kliknij przycisk usuwania z folderu albo przeciągnij ją na zewnątrz. Kliknięcie folderu rozwija go lub zwija. Liczba obok jego nazwy mówi, ile postaci jest w środku.

Na ekranie dotykowym naciśnij i przytrzymaj wiersz, żeby go podnieść, a potem przeciągnij. Zwykłe przesunięcie palcem nadal przewija listę.

Żeby przenieść kilka postaci naraz, przytrzymaj jeden wiersz i stuknij drugim palcem inne wiersze, żeby dodać je do stosu. Potem przeciągnij stos na folder.

Żeby usunąć folder, najedź na niego i kliknij jego przycisk kosza. Folder z postaciami prosi o potwierdzenie: **Delete "name"? Its N characters will stay in the library and move out of the folder.** Pusty folder znika od razu. Usunięcie folderu nigdy nie usuwa postaci, które są w środku.

<a id="folders-inside-folders"></a>

### Foldery w folderach

Folder może zawierać inne foldery, do sześciu poziomów zagnieżdżenia. Na przykład folder **Fantasy** może zawierać osobny folder dla każdej serii. Foldery zagnieżdża się tak samo w panelach Characters, Personas, Lorebooks, Agents i Presets, w panelu **Connections** (Połączenia) i na liście czatów.

- Żeby utworzyć folder w innym folderze, najedź na folder, w którym ma się znaleźć, kliknij **New subfolder** (nowy podfolder) i wpisz nazwę. W panelu **Connections** opcje **New subfolder** i **Move folder** (przeniesienie folderu) są w menu **⋯** folderu.
- Żeby umieścić folder w innym, przeciągnij go na nazwę tamtego folderu. Jeśli zamiast tego upuścisz go nad innym folderem albo pod nim, trafi obok tego folderu, na ten sam poziom.
- Możesz też najechać na folder, kliknąć **Move folder** i wybrać, dokąd ma trafić. **Top level** (poziom główny) wyjmuje go ze wszystkich folderów. Foldery skryptów regex, narzędzi i profili można przenosić tylko przy użyciu **Move folder**.

Zwinięcie folderu ukrywa też foldery w jego środku. Liczba obok folderu obejmuje wszystko, co jest w nim i w jego podfolderach. Wyszukiwanie rozwija wszystkie foldery na ścieżce do znalezionego elementu. Selektory, na przykład selektory presetów i lorebooków w ustawieniach czatu, też pokazują podfoldery pod folderem nadrzędnym.

Usunięcie folderu, który leży w innym folderze, przenosi jego zawartość, razem z podfolderami, do folderu nadrzędnego. Usunięcie folderu z poziomu głównego przenosi jego podfoldery na poziom główny.

Folderu nie da się umieścić w nim samym ani w żadnym z jego podfolderów, ani głębiej niż na szóstym poziomie. Przy takiej próbie Marinara wyjaśnia, dlaczego się nie da.

### Folder jako skład czatu grupowego

Każdy folder jest też zapisanym składem postaci do czatów grupowych. Podczas przygotowywania czatu z więcej niż jedną postacią przycisk **Dodaj wszystkie** przy folderze w selektorze postaci dodaje wszystkie postacie z tego folderu w jednym kroku. Zobacz [Czaty grupowe w trybach Conversation i Roleplay](../chats/group-chats.md).

## Ulubione i tagi

### Ulubione

Otwórz postać i kliknij jej gwiazdkę **Favorite** (ulubione), żeby włączyć lub wyłączyć oznaczenie. Nie da się go ustawić z listy w panelu. Ulubione postacie mają małą plakietkę z gwiazdką. Pod polem wyszukiwania są trzy przyciski filtrujące listę:

- **All** pokazuje wszystkie postacie.
- **Favs** pokazuje tylko ulubione.
- **Non-favs** pokazuje tylko postacie, które nie są ulubione.

Możesz też wybrać **Favorites** na liście rozwijanej sortowania, żeby przenieść ulubione na górę.

<a id="tags"></a>

### Tagi

Tagi to etykiety takie jak `fantasy` albo `slow burn`. Dodaje się je w edytorze postaci. Zobacz [Podstawy](creating-and-editing-characters.md#basics). W panelu kliknij kafelek tagu w dowolnym wierszu, żeby zawęzić listę do postaci z tym samym tagiem.

Gdy postacie mają tagi, pojawia się przycisk **Tags** (tagi) z liczbą, na przykład **Tags (12)**. Kliknij go, żeby otworzyć pełną listę:

- Kliknij tag, żeby dodać go do filtrów. Drugie kliknięcie go wyklucza, a trzecie czyści.
- Przy kilku dodanych tagach **All (AND)** (domyślnie) pokazuje postacie, które mają je wszystkie. **Any (OR)** pokazuje postacie, które mają co najmniej jeden.
- Kliknij przycisk kosza przy tagu, żeby usunąć ten tag ze wszystkich postaci, które go mają. Pojawia się prośba o potwierdzenie: **Remove tag "name" from all characters?**
- **Clear** (wyczyszczenie) pojawia się, gdy filtr tagów jest aktywny. Kliknij go, żeby wyczyścić filtry tagów.

Tag da się też wykluczyć za pomocą `-tag:` w polu wyszukiwania, jak pokazano w sekcji [Wyszukiwanie](#search).

<a id="export-or-delete-many-characters"></a>

## Eksport i usuwanie wielu postaci

1. Kliknij **More actions** (przycisk **⋯** obok menu sortowania), a potem **Select characters**. W każdym wierszu pojawia się pole wyboru.
2. Kliknij postacie, które chcesz zaznaczyć. Nagłówek panelu pokazuje, ile jest zaznaczonych.
3. Skorzystaj z paska akcji na dole.

Pasek akcji ma te przyciski:

- **Move** (przeniesienie) umieszcza zaznaczone postacie w folderze.
- **Tags** dodaje, usuwa lub przemianowuje tagi u nich wszystkich.
- **Export** (eksport) otwiera okno **Eksportuj postać**, w którym wybierasz format. Marinara pobiera jeden plik zip z osobnym plikiem dla każdej postaci albo tylko plik danej postaci, gdy zaznaczona jest jedna. Zobacz [Eksport wielu postaci naraz](import-export.md#export-many-characters-at-once).
- **Delete** usuwa zaznaczone postacie. Najpierw pojawia się pytanie: **Delete N characters?**

W trybie zaznaczania da się też przeciągnąć zaznaczone postacie razem do folderu. Formaty plików opisuje przewodnik [Importowanie i eksportowanie kart postaci](import-export.md).

## Powiązane przewodniki

- [Importowanie i eksportowanie kart postaci](import-export.md)
- [Tworzenie i edycja postaci](creating-and-editing-characters.md)
- [Czaty grupowe w trybach Conversation i Roleplay](../chats/group-chats.md)
