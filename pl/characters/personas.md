# Persony

Persona to karta postaci, która reprezentuje cię w czacie: twoje imię, twój opis i inne opcjonalne szczegóły. Marinara wysyła je w każdym prompcie (prompt to tekst, który Marinara wysyła do AI), żeby AI wiedziało, z kim rozmawia. Możesz mieć wiele person i wybierać jedną dla każdego czatu. Jak użyć persony, opisuje [Wybór persony w czacie](choosing-your-persona.md).

## Tworzenie persony

1. Kliknij **Personas** (persony) na górnym pasku nawigacji. Jeśli go nie widzisz, najpierw otwórz **More** (więcej).
2. Kliknij **Add** (dodaj). Otwiera się okno **Create persona** (tworzenie persony).
3. Wpisz nazwę w polu **Name** (nazwa). To jedyne wymagane pole.
4. Kliknij **Create** (utwórz).

Persona powstaje z pustym opisem i otwiera się w edytorze **Persona editor** (edytor persony).

5. Otwórz sekcję **Personality & story** (osobowość i historia) i napisz **Description** (opis): swoje imię, wygląd i sposób zachowania.
6. Kliknij **Save** (zapis) w nagłówku.

Potem wybierz ją w czacie, w którym chcesz jej używać. Zobacz [Wybór persony w czacie](choosing-your-persona.md).

## Co robi persona

Marinara wysyła twoją personę do AI w każdym prompcie. Wybierz w czacie **None** (brak), żeby nie wysyłać żadnej persony. Bez persony AI zwraca się do ciebie "User".

Makro `{{user}}` to symbol zastępczy. Marinara zamienia je na nazwę persony przed wysłaniem promptu. Jeśli twoja persona nazywa się Alex, `{{user}}` staje się Alex. Zobacz [Makra promptów](../prompts/macros.md).

## Panel Personas

Panel **Personas** to twoja biblioteka person. W widoku **List view** kliknij wiersz, żeby otworzyć tę personę w edytorze **Persona editor**. W widoku **Grid view** kliknij obraz, żeby zobaczyć personę w powiększeniu, a potem **Edit persona** (edytuj personę), żeby otworzyć edytor.

| Kontrolka | Do czego służy |
| --- | --- |
| **Download** (pobranie) | Otwiera [Card browser](bot-browser.md), w którym znajdziesz też persony z serwisu PlotLight. |
| **List view** (widok listy) / **Grid view** (widok siatki) | Na końcu nagłówka **Personas**. **Grid view** pokazuje obrazy. Kliknij obraz, żeby zobaczyć personę w powiększeniu. Suwak **Picture size** (rozmiar obrazów) obok tych przycisków zmniejsza lub powiększa obrazy. Przycisk **Full screen** (pełny ekran) w nagłówku panelu otwiera siatkę na całe okno. Na telefonie tego przycisku nie ma. |
| **Add** | Tworzy personę. |
| **Import / Export** (import i eksport) | Otwiera okno **Import / Export personas**. |
| **More actions** (więcej działań, **⋯**) | **Select personas** (zaznaczanie person) włącza tryb zaznaczania, żeby przenieść, wyeksportować lub usunąć kilka naraz. |
| Pole wyszukiwania | Tekst zastępczy **Search personas/tags** (szukaj person/tagów). Przeszukuje nazwę, opis, komentarz i tagi. Wyszukiwanie po tagach opisuje sekcja [Wyszukiwanie](library-organization.md#search). |
| Lista rozwijana sortowania | **Manual order** (kolejność ręczna), **A-Z**, **Z-A**, **Newest** (najnowsze), **Oldest** (najstarsze), **Most tokens** (najwięcej tokenów) albo **Fewest tokens** (najmniej tokenów) (szacowany rozmiar, widoczny także w każdym wierszu). |
| **New folder** (nowy folder) | Tworzy folder. Foldery mogą zawierać inne foldery: zobacz [Foldery w folderach](library-organization.md#folders-inside-folders). |
| **Tags** (tagi) | Otwiera listę tagów do filtrowania. Zobacz [Tagi](library-organization.md#tags). |

W kolejności **Manual order** przeciągnij wiersz albo naciśnij <kbd>Alt</kbd>+<kbd>Up</kbd> lub <kbd>Alt</kbd>+<kbd>Down</kbd> na wierszu, który ma fokus. Na ekranie dotykowym naciśnij i przytrzymaj wiersz, żeby go podnieść. Po najechaniu na wiersz pojawiają się **Duplicate** (duplikowanie) i **Delete** (usunięcie). Gdy person jest więcej, niż mieści jedna strona, pojawia się przycisk **Load more** (wczytanie kolejnych). Gdy nie ma żadnej persony, panel wyświetla **No personas yet**.

### Pływające okno panelu Personas (komputer)

Kliknij **Float Personas** (pływające okno Personas) w nagłówku panelu (przycisk obrazu w obrazie) albo zdecydowanie przeciągnij nagłówek, żeby otworzyć panel we własnym oknie obok swojej pracy. Po rozciągnięciu panel pokazuje wiersze listy w dwóch kolumnach, a w bardzo szerokim oknie w trzech. Przesuwanie, dokowanie i zamykanie działają tak samo jak w panelu Settings: zobacz [Pływające okno panelu obok twojej pracy](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## Edytor Persona editor

Otwarcie persony zastępuje obszar czatu pełnoekranowym edytorem **Persona editor**. W nagłówku znajdziesz:

- Strzałkę **Back** (powrót).
- Kafelek awatara. Kliknij go, żeby wgrać obraz. Przy skonfigurowanym połączeniu do generowania obrazów przycisk z różdżką może też go wygenerować.
- Pole nazwy i pole komentarza, na krótką etykietę w rodzaju `Modern AU version`.
- **Save**, nieaktywny, dopóki czegoś nie zmienisz.
- Menu **…** (**More actions**, więcej działań) zawiera **Ask Professor Mari** (zapytaj Professor Mari), **Export persona** (eksport persony), **Move to Characters** (przeniesienie do postaci), **Add persona as character** (dodanie persony jako postaci), **Duplicate persona** (duplikowanie persony) i **Delete persona** (usunięcie persony).

Opuszczenie edytora najpierw zapisuje zmiany. Jeśli zapis się nie powiedzie, edytor pozostaje otwarty z twoją wersją roboczą.

Edytor persony działa jak [edytor postaci](creating-and-editing-characters.md#the-character-editor-at-a-glance): panel boczny pokazuje sekcje w grupach, a wszystkie sekcje są na jednej przewijanej stronie. Poniższe uwagi opisują różnice.

| Sekcja | Uwagi dotyczące person |
| --- | --- |
| **Basics** (podstawy) | Awatar, **Name**, **Creator** (Twórca), **Title / comment** (Tytuł / komentarz), **Phonetic name** (Nazwa fonetyczna, używana tylko wtedy, gdy synteza mowy czyta twoje imię), **Other names** (Inne imiona) i **Tags**. Czat Roleplay może wyświetlać twoje inne imiona w kolorze imienia. Zobacz [Kolor imienia w wiadomościach](choosing-your-persona.md#color-your-name-in-messages). |
| **Personality & story** | Zobacz niżej [Osobowość i historia](#personality--story). |
| **Appearance** (Wygląd) | Twój wygląd, z **Image tags** (Tagi obrazów) i **Wardrobe** (Garderoba), tak jak u postaci. |
| **Colors** | Kolory nazwy, dialogu i pola wiadomości. Zobacz [Kolory postaci i Statystyki Roleplay](colors-and-stats.md). |
| **Images** (Obrazy) | **Character sheet** (Arkusz postaci), **Sprites** (sprite'y) i **Gallery** (Galeria), tak samo jak u postaci. Zobacz [Sprite'y postaci](sprites.md) i [Galerie postaci i person](galleries.md). |
| **Dialogue** (dialog) | **Example dialogue** (Przykładowy dialog): przykładowe wymiany zdań. Rozdzielaj je znacznikiem `<START>`. Używaj `{{user}}` dla swojej persony, a `{{char}}` dla drugiej postaci. Persona nie ma powitań. |
| **Conversation** | Pola używane wyłącznie w trybie Conversation. Zobacz [Profile w trybie Conversation mode](../conversation/profiles.md). |
| **Lorebook** | Przypisz lorebooki, które włączają się, gdy ta persona jest w czacie. Zobacz [Łączenie lorebooków z postaciami i personami](../lorebooks/linking-to-characters.md). |
| **Game stats** (statystyki gry) | Paski stanu i atrybuty RPG. Zobacz [Statystyki persony](colors-and-stats.md#persona-stats). |
| **Card details** (szczegóły karty) | **Persona ID** (ID persony) z przyciskiem **Copy** (Kopiuj), **Version** (Wersja, domyślnie `1.0`) z przełącznikiem **Automatic versioning** (Automatyczne wersjonowanie), **Summary** (Podsumowanie: jedno lub dwa zdania do podglądu karty i wyszukiwania w panelu **Personas**, w czatach niewysyłane do AI), **Creator notes** (Notatki twórcy, nigdy niewysyłane do AI) i **Version history** (Historia wersji). |

Persona nie ma sekcji **Greetings & dialogue** (powitania i dialog), **Player setup** (konfiguracja gracza), **Voice** (Głos) ani **Prompts & scripts** (prompty i skrypty).

<a id="card-tab"></a>

<a id="personality--story"></a>

### Osobowość i historia

Sekcja **Personality & story** zawiera pola, które opisują cię dla AI.

| Pole | Co wpisać | Wysyłane do AI |
| --- | --- | --- |
| **Description** | Twoja ogólna tożsamość i rola. | W każdym prompcie |
| **Personality** (osobowość) | Temperament, zachowanie, nawyki językowe. | Tak |
| **Backstory** (historia postaci) | Historia, pochodzenie, relacje. | Tak |
| **Scenario** (scenariusz) | Twoja domyślna sytuacja w roleplayach. | Tak |
| **Public face** (publiczny wizerunek) | Karta bez prywatnych informacji. | Tylko przez `{{personaPublicFace}}`, źródło **Persona** agenta ustawione na **Public face** albo opcję **Send public face** (wysyłanie publicznego wizerunku) w czacie Roleplay |

**Public face** oraz zakładka **Image tags** w sekcji **Appearance**, z jej polem **Negative tags** (Tagi negatywne), działają tak jak u postaci. Zobacz [Osobowość i historia](creating-and-editing-characters.md#personality--story) oraz [Wygląd](creating-and-editing-characters.md#appearance). Czat Roleplay może też wysyłać twoje pole **Public face** zamiast reszty karty. Zobacz [Wysyłanie tylko publicznego wizerunku](choosing-your-persona.md#send-only-your-public-face). Pola tekstowe obsługują makra.

Te funkcje działają tak samo jak u postaci, tylko ich przedmiotem jest persona:

- Przycisk z różdżką nad każdym polem pisze je za ciebie. Zobacz [Generowanie pola karty różdżką](creating-and-editing-characters.md#write-a-card-field-with-the-wand).
- **Wardrobe** w sekcji **Appearance** zawiera stroje i przemiany, które czat może wybierać w **Chat settings → Wardrobe** (ustawienia czatu, garderoba). Zobacz [Garderoba: stroje i przemiany](wardrobe.md).
- **Add alternative field** (dodaj alternatywne pole) pod każdym polem daje wybranym czatom inną wersję tego pola. Lista **Active in** (aktywne w) pokazuje tylko czaty, które używają tej persony, a przypisania są wstrzymywane, gdy czat wybierze inną personę. Każdy wariant można nazwać, a między wariantami przełączać się w **Chat settings → Card field alternatives** (ustawienia czatu → alternatywne pola karty). Zobacz [Alternatywne pola w wybranych czatach](creating-and-editing-characters.md#use-an-alternative-field-in-selected-chats).
- **Version history** jest w sekcji **Card details**. Przed pierwszą edycją wyświetla `Previous persona states will appear here after the next edit.` **Reset** usuwa wszystkie migawki i ustawia wersję na 1.0. Zobacz [Historia wersji](creating-and-editing-characters.md#version-history).

<a id="stats-tab"></a>

### Statystyki gry

Sekcja **Game stats** ma dwa osobne bloki: **Enable Persona Stats** (włączenie statystyk persony, czyli pasków potrzeb takich jak głód i nastrój, które agent **Persona Stats** dostosowuje w miarę rozwoju historii) i **Enable Roleplay stats** (Włącz Statystyki Roleplay, czyli pule takie jak HP i atrybuty takie jak siła). Zawiera też **Tracker custom fields** (zobacz [Własne pola trackera](colors-and-stats.md#tracker-custom-fields)), **Game mode icon** (ikona trybu Game mode), a gdy jest zainstalowany zestaw zasad Game mode, również **Ruleset sheets** (arkusze zestawów zasad). Ustawione tu wartości są domyślnymi wartościami startowymi dla nowych czatów. Zobacz [Statystyki persony](colors-and-stats.md#persona-stats) i [Jak agenci aktualizują twoje statystyki](colors-and-stats.md#how-agents-update-your-stats).

## Import i eksport person

Persony korzystają z tego samego okna importu i formatów eksportu co postacie. Aby zaimportować personę, kliknij **Import / Export** w panelu **Personas**, a potem **Import** (import). Okno **Import persona** (import persony) przyjmuje te same pliki co **Import character** (Importuj postać), także kilka naraz. Aby wyeksportować personę, kliknij **…**, a potem **Export persona** w edytorze. Aby wyeksportować kilka, kliknij **Import / Export**, a potem **Export** (eksport), zaznacz persony i kliknij **Export (N)**. Okno **Export persona** (Eksportuj personę) oferuje **Marinara native** (Natywny format Marinara), **Compatible JSON** (Zgodny JSON) i **Compatible PNG card** (Zgodna karta PNG). Zobacz [Import i eksport person](import-export.md#import-and-export-personas).

## Duplikowanie i usuwanie persony

Aby zduplikować personę, kliknij **Duplicate** w wierszu albo **Duplicate persona** w menu **…** edytora. Kopia nosi nazwę "{oryginalna nazwa} (copy)" i zachowuje wszystkie pola karty, kolory, statystyki i pola zakładki Convo. Żaden czat nie zmienia swojej persony.

Aby usunąć personę, kliknij **Delete** w wierszu albo **Delete persona** w menu **…** edytora, a potem potwierdź. Tego nie da się cofnąć. Aby usunąć wiele person, kliknij **More actions** (**⋯**), a potem **Select personas**, zaznacz persony i użyj **Delete** na pasku zaznaczenia. Jeśli usunięcie się nie powiedzie, te persony pozostają zaznaczone, więc da się spróbować ponownie.

<a id="move-a-card-between-characters-and-personas"></a>

## Przenoszenie karty między Characters a Personas

**Move to Characters** w menu **…** edytora Persona editor i **Move to Personas** (przeniesienie do person) w menu edytora Character editor przenoszą tę samą kartę do drugiej biblioteki. Nic nie jest kopiowane. Karta zachowuje czaty, galerię, wersje, lorebooki i głos, a edytor pozostaje na niej otwarty.

- Niezapisane zmiany zapisują się najpierw. Jeśli zapis się nie powiedzie, karta pozostaje na miejscu.
- Każda biblioteka ma własne foldery, więc karta jest usuwana ze swoich folderów.
- Komunikat przez kilka sekund oferuje **Cofnij**. Przenosi kartę z powrotem do folderów, w których była wcześniej.
- Professor Mari pozostaje postacią.
- Jeśli grasz tą kartą w czacie, po przeniesieniu nadal nią grasz. Jej lorebooki, strój i historia wiadomości w tym czacie zostają zachowane.
- Istniejąca gra zachowuje gracza po przeniesieniu. W nowej grze możesz wybrać gracza tylko spośród swoich person.

Żeby zachować kartę i utworzyć niezależną kopię w drugiej bibliotece, użyj zamiast tego **Add persona as character** albo **Import character as persona** (import postaci jako persony).

## Dodanie persony jako postaci

**Add persona as character** w menu **…** w nagłówku edytora tworzy nową kartę wśród twoich postaci. Kopiuje pola karty i awatar, ale bez galerii i arkusza postaci. Na nowej karcie ustaw ponownie trzy rzeczy: kadrowanie awatara, **Game mode icon** wybraną z galerii i czaty, które używają alternatywnego pola. Persona pozostaje bez zmian. Edycję nowej karty opisuje przewodnik [Tworzenie i edycja postaci](creating-and-editing-characters.md).

## Powiązane przewodniki

- [Wybór persony w czacie](choosing-your-persona.md)
- [Kolory postaci i Statystyki Roleplay](colors-and-stats.md)
- [Garderoba: stroje i przemiany](wardrobe.md)
- [Tworzenie i edycja postaci](creating-and-editing-characters.md)
- [Profile w trybie Conversation mode](../conversation/profiles.md)
- [Makra promptów](../prompts/macros.md)
