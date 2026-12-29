# Zmienne presetu

Zmienna presetu to opisany wybór wbudowany w preset promptu. Autor presetu definiuje ją raz, a każdy, kto z presetu korzysta, wybiera opcje w momencie przypisania presetu do czatu. Dzięki niej jeden preset może działać na różne sposoby bez zmieniania tekstu promptu.

Nadajesz zmiennej nazwę, piszesz pytanie i wypisujesz opcje. Potem wpisujesz nazwę w podwójnych klamrach, na przykład `{{tone}}`, w dowolnej sekcji promptu. Kiedy AI generuje odpowiedź, Marinara podmienia `{{tone}}` na wartość opcji wybranej przez użytkownika.

Zmienne presetu wymagają presetu promptu, więc działają w czatach w trybie Roleplay. Nie działają w czatach w trybie Conversation ani Game mode, które zamiast sekcji używają jednego tekstu promptu. Same presety opisuje przewodnik [Edytor presetów i menedżer promptów](presets.md).

## Rodzaje zmiennej presetu

Zmienna z kilkoma opcjami to domyślnie pojedynczy wybór. Użytkownik wskazuje jedną opcję, pokazaną jako przyciski radiowe. Zmieniają to trzy ustawienia.

| Rodzaj | Jak go uzyskać | Działanie |
| --- | --- | --- |
| **Boolean toggle** (przełącznik dwustanowy) | Daj zmiennej dokładnie jedną opcję. | Przełącznik włącz/wyłącz. Po włączeniu wstawiana jest wartość opcji. Po wyłączeniu nie wstawia się nic. |
| **Multi-select** (wybór wielokrotny) | Włącz **Multi-select**. | Użytkownik wskazuje kilka opcji. Wartości łączą się za pomocą separatora, domyślnie `, `. Romance, Fantasy i Action dają "Romance, Fantasy, Action". |
| **Random pick** (losowy wybór) | Włącz **Random pick**. | Przy zmiennej z pojedynczym wyborem Marinara losowo zaznacza opcję przy każdym nowym czacie, a wybór pozostaje stały, dopóki go nie zmienisz. Przy włączonym **Multi-select** użytkownik wybiera pulę, a każda odpowiedź losuje z niej jedną opcję. |

## Dodawanie zmiennej presetu

1. Otwórz panel **Presets** (Presety) i kliknij preset, żeby otworzyć okno **Preset editor** (edytor presetów).
2. Przejdź do zakładki **Sections** (Sekcje) i przewiń na dół, do panelu **Preset variables** (zmienne presetu).
3. Kliknij **Add variable** (dodanie zmiennej). Pojawia się nowa karta zmiennej. Kliknij ją, żeby ją rozwinąć.
4. Wypełnij pole **Variable name** (nazwa zmiennej). Pole zachowuje tylko litery, cyfry i podkreślenia. To tę nazwę wpisujesz w klamrach.
5. Wypełnij pole **Question (shown to user)** (pytanie widoczne dla użytkownika). Użytkownik czyta je przy wybieraniu.
6. Uzupełnij listę **Options** (opcje). Każda opcja ma pole **Label** (etykieta), które widzi użytkownik, oraz **Value** (tekst wstawiany do promptu). Pusta wartość nie wstawia niczego.
7. W sekcji **Presentation** (sposób wyświetlania) wybierz **Auto**, styl przyciskowy (**Radios** lub **Checkboxes**) albo styl kompaktowy (**Dropdown** lub **Listbox**). Włącz **Alphabetical option display**, żeby posortować opcje według etykiet.

Zmiany zapisują się same. Przy długiej wartości **Expand value editor** (Rozwiń edytor wartości) otwiera większe okno. Naciśnij <kbd>Escape</kbd> albo kliknij **Done**, żeby je zamknąć.

Teraz wpisz nazwę w klamrach w sekcji promptu. Na przykład umieść `{{tone}}` w sekcji i utwórz zmienną o nazwie `tone` z opcją **Gentle** i opcją **Harsh**. Kiedy użytkownik wybierze **Harsh**, sekcja dostaje jej wartość.

Zmienna zawsze zachowuje co najmniej jedną opcję. Przy próbie usunięcia ostatniej Marinara ją zostawia.

## Odpowiadanie na zmienne

Kiedy przypisujesz do czatu preset ze zmiennymi, otwiera się okno **Configure preset variables** (konfiguracja zmiennych presetu). Widnieje w nim napis: "This preset has configurable variables. Select option(s) for each to customize your experience."

Przy każdej zmiennej widać jej pytanie, jej symbol, na przykład `{{tone}}`, oraz plakietkę (**Boolean toggle**, **Multi-select** albo **Random pick**) tam, gdzie ma to zastosowanie. Na komputerze, gdy preset ma więcej niż jedną zmienną, okno od razu otwiera się na tyle szeroko, że mieści dwie kolumny zmiennych. Przeciągnij krawędź albo róg, żeby zmienić jego rozmiar. Następnym razem okno otworzy się w tym samym rozmiarze.

1. Wskaż wartość dla każdej zmiennej.
2. Kliknij **Confirm choices** (potwierdzenie wyborów).

Pozostałe elementy sterujące:

- **Save as default** (zapisanie jako domyślne) to przełącznik. Włącz go przed kliknięciem **Confirm choices** (potwierdzenie wyborów), żeby zapisać wybory w presecie. Następnym razem są już wypełnione.
- **Skip** (pominięcie) zamyka okno bez zapisywania.

**Confirm choices** pozostaje nieaktywny, dopóki każda zmienna pojedynczego wyboru nie ma wartości. Zmienne **Przełącznik tak/nie** i **Wielokrotny wybór** nie wymagają wyboru. Przełączenie na inny preset kasuje wybory dla poprzedniego.

## Późniejsza zmiana odpowiedzi

W panelu **Chat settings** (ustawienia czatu) sekcja **Prompt preset** pokazuje przycisk z ołówkiem, **Edit preset variables** (edycja zmiennych presetu), gdy wybrany preset ma zmienne. Kliknij go, żeby ponownie otworzyć okno z aktualnymi wyborami.

## Nazwy, które nie są zmiennymi

Marinara najpierw rozwiązuje wbudowane makra, takie jak `{{user}}` i `{{char}}`. Potem porównuje każdy inny zapis `{{NAME}}` (litery, cyfry i podkreślenia) ze zmiennymi presetu. Jeśli żadna nie pasuje, sprawdza zmienne samego czatu z sekcji **Chat variables** (zmienne czatu) panelu **Chat settings**. Zmienna presetu ma pierwszeństwo, gdy obie używają tej samej nazwy. Jeśli nazwy nie ma w żadnej z nich, tekst zostaje dokładnie taki, jak został wpisany, bez błędu. Zobacz [Makra promptów](macros.md).

## Bloki decyzyjne w opcjach

Wartość opcji może zawierać blok decyzyjny, `{{#if decision:"..."}}`, jak każdy tekst promptu. Marinara pyta model decyzyjny tylko o stwierdzenia w opcjach wybranych w czacie, a te stwierdzenia wliczają się do limitu **Stwierdzenia decyzyjne na turę**. Dla zmiennej **Losowy wybór** Marinara pyta o każdą opcję z puli, bo każda może zostać wylosowana. Zobacz [Pytanie modelu decyzyjnego](conditional-prompts.md#asking-the-decision-model).

Jeśli decyzja zmieni wartość, może nie być możliwe ponowne wykorzystanie promptu z pamięci podręcznej od miejsca, w którym znajduje się jej `{{name}}`. Zobacz [Bloki decyzyjne i pamięć podręczna promptu](presets.md#decision-blocks-and-prompt-caching).

## Powitania

Zmienne presetu są rozwijane także w powitaniach postaci, również dla wyborów potwierdzonych już po utworzeniu powitania. Oryginalne powitanie pozostaje edytowalne i zachowuje swoje makra.

## Powiązane przewodniki

- [Edytor presetów i menedżer promptów](presets.md)
- [Makra promptów](macros.md)
