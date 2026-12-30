# Lorebooki – przegląd

Lorebook to zbiór faktów o świecie, które AI czyta, gdy w czacie padną ich słowa kluczowe. Zapisz w nim miejsca, frakcje, historie postaci i zasady, żeby nie powtarzać ich w każdej wiadomości.

Każdy lorebook zawiera wpisy. Wpis składa się z wyzwalających słów kluczowych i bloku tekstu. Kiedy słowo kluczowe pojawi się w niedawnych wiadomościach, Marinara dodaje tekst wpisu do promptu, czyli tekstu wysyłanego do modelu przy jednej odpowiedzi. W innych narzędziach lorebooki nazywają się też World Info.

Na przykład wpis ze słowem kluczowym `Eldoria` i poniższym tekstem sprawia, że AI zna to miasto za każdym razem, gdy ktoś o nim wspomni.

```text
Eldoria is a rainy port city ruled by a council of nine merchants.
```

Dopasowanie po słowach kluczowych działa z każdym modelem i nie wymaga konfiguracji. Żeby dopasowywać wpisy po znaczeniu, a nie po dokładnych słowach, zobacz [Wyszukiwanie semantyczne w lorebookach](semantic-search.md).

## Tworzenie lorebooka i dodawanie wpisu

1. Otwórz panel **Księgi wiedzy** z górnego paska.
2. Kliknij **Add** (Dodaj, znak plus). Otwiera się okno **Utwórz lorebook**.
3. Wpisz nazwę w polu **Name** (nazwa). To pole jest wymagane.
4. Jeśli chcesz, dodaj opis w polu **Description** (opis).
5. Wybierz kategorię w polu **Category** (kategoria). Domyślnie jest to **Other**. Jeśli zamierzasz podpiąć ten lorebook do postaci, wybierz **Character**, bo lista wyboru w postaci pokazuje tylko tę kategorię.
6. Opcjonalnie: włącz **Wektory**, żeby po wektoryzacji wpisy mogły być dopasowywane także po znaczeniu. Początkowy stan zależy od opcji **Wektory włączone dla nowych lorebooków** w **Ustawienia → Zaawansowane → Funkcje**; jest wyłączona, dopóki jej nie zmienisz. Zobacz [Wyszukiwanie semantyczne w lorebookach](semantic-search.md).
7. Kliknij **Utwórz lorebook**. Nowy lorebook pojawia się na liście.
8. Kliknij wiersz lorebooka. Otwiera się edytor na całą stronę.
9. Kliknij zakładkę **Entries** (wpisy).
10. Kliknij **Add entry** (dodanie wpisu). Pojawia się nowy, pusty wiersz wpisu.
11. Wpisz w wierszu nazwę, na przykład `Eldoria`, a potem kliknij wiersz, żeby go otworzyć.
12. W polu **Primary keys** (główne słowa kluczowe) wpisz `Eldoria` i naciśnij <kbd>Enter</kbd>.
13. W polu **Content** (treść) napisz tekst dla AI.

Wpis zapisuje się automatycznie chwilę po zakończeniu pisania, a na ekranie widać napis **Saved automatically**. Od teraz wpis dołącza do promptu za każdym razem, gdy jego słowo kluczowe pasuje. Słowa kluczowe, pozycję i czas działania opisuje przewodnik [Wpisy lorebooka: słowa kluczowe, pozycja i czas działania](entries.md).

Jeśli to nie zadziałało: sprawdź, czy lorebook jest aktywny w czacie (zobacz niżej), czy jego przełącznik **Enabled** (włączony) jest włączony i czy słowo kluczowe pada w kilku ostatnich wiadomościach. Marinara przeszukuje tylko tyle wiadomości, ile wskazuje ustawienie **Scan depth**.

## Włączanie lorebooka w czacie

AI dostaje wpisy lorebooka tylko wtedy, gdy lorebook jest aktywny w otwartym czacie. Są trzy sposoby.

| Sposób | Gdzie go ustawić | Aktywny w |
| --- | --- | --- |
| Globalnie | Przełącznik **Global** (globalny) na zakładce **Overview** (przegląd) lorebooka | Każdym czacie |
| Przez powiązanie | Zakładka **Overview** lorebooka albo edytor postaci lub persony | Czatach z tą postacią lub personą |
| Dodany do jednego czatu | **Chat settings → Lorebooks** (ustawienia czatu, lorebooki) albo przycisk czatu w wierszu panelu **Lorebooks** | Tylko tym czacie |

Lorebook nie może być jednocześnie globalny i powiązany. Włączenie przełącznika **Global** kasuje przy zapisie jego powiązania z postaciami i personami.

Żeby nadać innemu lorebookowi te same powiązania, kliknij **Kopiuj powiązania** w zakładce **Przegląd**, otwórz drugi lorebook, kliknij **Wklej powiązania** i zapisz. Wklejanie dodaje powiązania do tych, które lorebook już ma.

Aktywny lorebook nadal musi mieć włączony przełącznik **Enabled**. Powiązania opisuje przewodnik [Podpinanie lorebooków do postaci i person](linking-to-characters.md).

## Ustawienia w zakładce Overview

Otwórz lorebook i kliknij **Overview**, żeby ustawić zachowanie całego lorebooka.

| Ustawienie | Do czego służy | Domyślnie |
| --- | --- | --- |
| **Scan depth** | Ile ostatnich wiadomości Marinara sprawdza pod kątem słów kluczowych. 0 przeszukuje cały czat. | 2 |
| **Token budget** | Największa liczba tokenów, jaką ten lorebook może dodać do jednej odpowiedzi. 0 oznacza brak limitu. | 2048 |
| **Entry limit** | Największa liczba wpisów, jaką ten lorebook może dodać do jednej odpowiedzi. Zakres od 1 do 1000. | 100 |
| **Max depth** | Dodatkowe przebiegi rekurencji. Widoczne tylko przy włączonym przełączniku **Recursive**. Zakres od 1 do 10. | 3 |

Tokeny to małe kawałki tekstu, które liczą modele; w języku angielskim token to mniej więcej trzy czwarte słowa. Działanie każdego limitu i znaczenie rekurencji opisuje przewodnik [Limity tokenów i rekurencja w lorebookach](token-budgets.md).

Zakładka ma też takie przełączniki.

- **Enabled** włącza i wyłącza cały lorebook. Domyślnie jest włączony.
- **Global** sprawia, że lorebook jest aktywny w każdym czacie.
- **Recursive** pozwala, żeby tekst aktywowanego wpisu wyzwalał kolejne wpisy. Domyślnie jest wyłączony.
- **Vectors** pozwala dopasowywać wpisy także po znaczeniu. Nowy lorebook zaczyna od wartości opcji **Wektory włączone dla nowych lorebooków** w **Ustawienia → Zaawansowane → Funkcje** (domyślnie wyłączonej) albo od wyboru dokonanego w oknie **Utwórz lorebook**. Słowa kluczowe działają w obu przypadkach.

Panel **Semantic search (embeddings)** pod przełącznikami opisuje przewodnik [Wyszukiwanie semantyczne w lorebookach](semantic-search.md).

## Obraz lorebooka

Obraz pojawia się w panelu **Lorebooks** i w oknach wyboru lorebooków.

1. Otwórz lorebook i zostań na zakładce **Overview**. Pierwsza sekcja to **Image** (obraz).
2. Kliknij **Upload image** (prześlij obraz) i wybierz plik albo kliknij **Generate with AI** (wygeneruj za pomocą AI), żeby utworzyć okładkę z użyciem połączenia do generowania obrazów. **Generate with AI** jest wyszarzone, dopóki nie skonfigurujesz takiego połączenia.
3. Przeciągnij kwadrat na obrazie, żeby wybrać widoczny fragment, i przeciągnij jego narożniki, żeby zmienić rozmiar. Okrągły podgląd pokazuje wynik.
4. Kliknij **Save** (zapisz).

Nowy obraz jest początkowo nieprzycięty. Żeby go usunąć, kliknij **Remove** (usuń).

## Panel Lorebooks

U góry panelu **Download** (pobranie) otwiera przeglądarkę kart z lorebookami do pobrania (zobacz [Importowanie i eksportowanie lorebooków](import-export.md#download-a-lorebook-from-chub)).

Pod nimi są dwa przyciski.

- **Add** otwiera okno **Utwórz lorebook**.
- **Import / Export** (importuj / eksportuj) importuje pliki lorebooków albo eksportuje lorebooki. Zobacz [Importowanie i eksportowanie lorebooków](import-export.md).
- **More actions** (Więcej działań, trzy kropki) zawiera **Select lorebooks** (Zaznacz lorebooki), które włącza tryb wielokrotnego wyboru, dzięki czemu da się naraz włączyć (**Włącz**), wyłączyć (**Wyłącz**), przenieść (**Move**), wyeksportować (**Export**) lub usunąć (**Delete**) kilka lorebooków.

Pod przyciskami:

- Pole **Search lorebooks** filtruje po nazwie, opisie, nazwach powiązanych postaci i person oraz po tagach.
- Lista **Sort order** oferuje **Manual order** (kolejność ręczna), **A-Z**, **Z-A**, **Newest**, **Oldest**, **Most tokens** (najwięcej tokenów) i **Fewest tokens** (najmniej tokenów). Sortowanie według rozmiaru korzysta z szacowanego rozmiaru wszystkich wpisów lorebooka, również wyłączonych. Szacunek widać także w każdym wierszu. Przy opcji **Manual order** przeciągnij lorebooki na miejsce albo użyj <kbd>Alt</kbd>+<kbd>Up</kbd> i <kbd>Alt</kbd>+<kbd>Down</kbd>.
- **New folder** (nowy folder) tworzy folder biblioteki. Przeciągnij na niego lorebook. Na telefonie przytrzymaj lorebook, a potem go przeciągnij. Te foldery to co innego niż foldery wpisów wewnątrz lorebooka. Foldery mogą zawierać inne foldery: zobacz [Foldery w folderach](../characters/library-organization.md#folders-inside-folders).

Każdy wiersz ma przycisk dodający lorebook do otwartego czatu, **Copy** (kopiowanie, tworzy kopię lorebooka) i **Delete** (usunięcie). Pojawiają się po najechaniu kursorem na wiersz, a na urządzeniach mobilnych widać je zawsze. Wyłączony lorebook ma plakietkę **OFF**. Kliknij obrazek, żeby go wgrać albo podmienić.

### Widok siatki

Przyciski **List view** (widok listy) i **Grid view** (widok siatki) znajdują się na końcu nagłówka **Lorebooks**, nad listą. Siatka pokazuje obraz każdego lorebooka, a im szerszy panel, tym więcej kolumn. Przeciągnij suwak **Picture size** (rozmiar obrazów) obok przycisków, żeby zmniejszyć lub powiększyć obrazy, od 10% do 300%. Przycisk **Full screen** (pełny ekran) w nagłówku panelu otwiera siatkę na całe okno. Na telefonie tego przycisku nie ma. Naciśnij **Escape** lub przycisk zamykania, żeby wrócić. Otwarcie edytora też ją zamyka.

Kliknij obraz, żeby zobaczyć lorebook w powiększeniu. **Edit lorebook** (edytuj lorebook) otwiera edytor. **Active** (aktywny) włącza lub wyłącza lorebook we wszystkich czatach, tak jak jego przełącznik **Enabled**.

### Pływające okno panelu Lorebooks (komputer)

Kliknij **Float Lorebooks** (pływające okno Lorebooks) w nagłówku panelu (przycisk obrazu w obrazie) albo pociągnij mocno za nagłówek, żeby otworzyć panel we własnym oknie obok swojej pracy. Po rozciągnięciu panel pokazuje wiersze listy w dwóch kolumnach, a w bardzo szerokim oknie w trzech. Przesuwanie, dokowanie i zamykanie działają tak samo jak w panelu Settings: zobacz [Pływające okno panelu obok twojej pracy](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

### Kategorie

Kategoria to etykieta porządkująca bibliotekę. Nie zmienia tego, kiedy lorebook się aktywuje. Zakładki to **All**, **Active** (lorebooki związane z otwartym czatem), **World**, **Character**, **NPC**, **Spellbook** i **Other**. Kategorię lorebooka zmienisz na jego zakładce **Overview**, gdzie **Other** nazywa się **Uncategorized**.

## Zapisywanie zestawu lorebooków

Zestaw lorebooków to nazwana grupa lorebooków, których używasz razem, na przykład lorebooków jednego świata. Wybierasz od razu całą grupę zamiast każdego lorebooka osobno. Zestaw wskazuje twoje lorebooki i ich nie kopiuje.

1. W panelu **Lorebooks** kliknij **New set** (nowy zestaw). Nowy zestaw otwiera się w sekcji **Lorebook sets** (zestawy lorebooków).
2. Wpisz nazwę w polu **Set name** (nazwa zestawu).
3. Kliknij **Choose lorebooks** (wybór lorebooków) i zaznacz lorebooki należące do zestawu. Każda zmiana zapisuje się automatycznie.

Aby później edytować zestaw, kliknij go w sekcji **Lorebook sets**. Jego przycisk **Delete set** (usunięcie zestawu) usuwa zestaw, a jego lorebooki zostają w bibliotece. Usunięty lorebook znika ze wszystkich zestawów.

Wybierz zestaw w polu **Use a saved set** (użycie zapisanego zestawu), nad **Choose lorebooks**. Pole pojawia się, gdy masz już jakiś zestaw, w tych miejscach:

- W kroku **Attach lorebooks** (dołączenie lorebooków) przy tworzeniu nowego czatu Roleplay.
- Przy stałych źródłowych lorebookach agenta, takiego jak Knowledge Router. Zobacz [Źródła wiedzy: agenci Knowledge Retrieval i Knowledge Router](../agents/knowledge-sources.md#choose-the-sources).

Wybranie zestawu zastępuje lorebooki wybrane w tym miejscu. Potem możesz dodać lub usunąć lorebooki dla tego czatu lub agenta, a zapisany zestaw się nie zmienia.

## Powiązane przewodniki

- [Wpisy lorebooka: słowa kluczowe, pozycja i czas działania](entries.md)
- [Limity tokenów i rekurencja w lorebookach](token-budgets.md)
- [Wyszukiwanie semantyczne w lorebookach](semantic-search.md)
- [Podpinanie lorebooków do postaci i person](linking-to-characters.md)
- [Importowanie i eksportowanie lorebooków](import-export.md)
- [Źródła wiedzy: agenci Knowledge Retrieval i Knowledge Router](../agents/knowledge-sources.md)
