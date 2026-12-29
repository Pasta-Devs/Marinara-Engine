# Importowanie i eksportowanie kart postaci

Karta postaci to jeden plik z jedną postacią: jej nazwą, opisem, osobowością, powitaniami i często też awatarem. Importuj karty, żeby dodać postacie z innych aplikacji i stron. Eksportuj własne postacie, żeby zrobić ich kopię zapasową albo je udostępnić.

<a id="importing-a-character"></a>

## Importowanie postaci

Zanim zaczniesz: przygotuj plik karty postaci na swoim urządzeniu. Jeśli wolisz poszukać kart w internecie, zobacz [Card browser](bot-browser.md).

1. Kliknij **Characters** (postacie) na górnym pasku nawigacji. Jeśli tej pozycji nie widzisz, najpierw otwórz **More** (więcej).
2. Kliknij **Import / Export** (import i eksport) na pasku narzędzi, a potem **Import** (import). Otwiera się okno **Import character** (import postaci).
3. Ustaw opisane niżej opcje importu. Obowiązują dla każdego pliku w tej partii.
4. Upuść pliki na to okno albo je dotknij lub kliknij, żeby otworzyć okno wyboru plików na swoim urządzeniu. Możesz wybrać kilka plików, także różnych typów.
5. Poczekaj, aż okno samo się zamknie. Komunikat brzmi `Imported "Name"` albo podaje liczbę zaimportowanych postaci.
6. Nową postać znajdziesz w panelu **Characters**.

Okno pozostaje otwarte z listą wyników, gdy coś wymaga uwagi: import pliku się nie udał (czerwony znak z błędem), karta została pominięta, nie udało się utworzyć wbudowanego lorebooka albo opcja **Split description into fields** przeniosła tekst.

Marinara przyjmuje te typy plików:

| Typ pliku | Co to jest |
| --- | --- |
| **.json** | Karta zapisana jako tekst. Eksporty z aplikacji Marinara Engine (`.marinara.json`) to również pliki .json. |
| **.png** | Obrazek karty z danymi karty ukrytymi wewnątrz obrazu. |
| **.charx** | Pakiet karty zapisany jako plik zip. |
| **.marinara** | Plik eksportu aplikacji Marinara Engine. |
| **.zip** | Kilka plików kart w jednym archiwum zip, na przykład z eksportu zbiorczego. Marinara rozpakowuje je i importuje każdą kartę. |

Eksport z aplikacji Marinara Engine zachowuje najwięcej szczegółów. Pozostałe typy pochodzą z SillyTavern, Chub, Risu i podobnych narzędzi.

Jeśli to nie zadziałało: przeczytaj czerwony komunikat obok pliku. Pozostałe pliki z partii i tak zostaną zaimportowane.

<a id="import-options"></a>

### Opcje importu

| Opcja | Możliwości |
| --- | --- |
| **Imported card tags** (tagi importowanej karty) | **All tags** (domyślnie): zachowanie każdego tagu. |
| | **No tags**: pominięcie tagów. |
| | **Existing only**: zachowanie tylko tych tagów, które już są w twojej bibliotece. |
| **Imported regex scripts** (importowane skrypty regex) | **Character only** (domyślnie): reguły działają dla tej postaci. |
| | **Global**: reguły trafiają do sekcji **Presets → Regexes** (presety, regexy) i mogą działać w różnych czatach. |
| **Split description into fields** (podział opisu na pola) | Domyślnie wyłączona. Zaznacz ją, żeby teksty opatrzone etykietami, takie jak osobowość czy wygląd, przenieść z pola **Description** (opis) do osobnych pól. |

Skrypty regex to małe reguły zamiany tekstu. Zostaw **Character only**, chyba że reguły mają działać wszędzie. Podział nie zmienia kart narratora, kart świata ani kart z wieloma postaciami.

<a id="cards-with-a-built-in-lorebook"></a>

### Karty z wbudowanym lorebookiem

Lorebook to zbiór faktów o tle historii, do których AI zagląda w trakcie czatu. Jeśli karta ma wbudowany lorebook, import zatrzymuje się i pokazuje **Embedded lorebook found** (znaleziono wbudowany lorebook). Widać tam każdy plik i liczbę jego wpisów. Wybierz jedną opcję dla całej partii:

- **Importuj lorebook** tworzy dodatkowo osobny lorebook aplikacji Marinara Engine powiązany z postacią.
- **Skip lorebook** (pominięcie lorebooka) zostawia lorebook wyłącznie wewnątrz karty.

### Importowanie całego folderu SillyTavern

Aby przenieść całą instalację SillyTavern, użyj importera zbiorczego w **Ustawienia → Dane**. Przenosi on jednocześnie postacie, czaty, presety i lorebooki. Zobacz [Importowanie z SillyTavern](../data/importing-from-sillytavern.md).

<a id="update-a-character-you-already-have"></a>

## Aktualizowanie posiadanej postaci

Gdy autor karty opublikuje nowszą wersję, możesz zaktualizować swoją kopię zamiast dodawać drugą. Postać zachowuje pole **Title / comment** (tytuł / komentarz), czaty, wspomnienia, galerię, sprite'y, folder, gwiazdkę ulubionych, kolory i twoje tagi. Jej obecna karta najpierw trafia do sekcji **Historia wersji** (nawet przy wyłączonym automatycznym wersjonowaniu), więc możesz do niej wrócić.

### Z okna importu

1. Zaimportuj nowszy plik karty jak zwykle (kroki powyżej).
2. Jeśli przypomina posiadaną postać, import zatrzymuje się na ekranie **Już w twojej bibliotece**. Marinara dopasowuje kartę pobraną z tej samej strony przeglądarki kart albo o tym samym imieniu i twórcy. Powód widać pod każdą opcją.
3. Dla każdej karty wybierz jedną opcję:
   - **Zaktualizuj "Name"**: zaktualizuj tę postać na miejscu (opcja domyślna).
   - **Zaktualizuj inną postać...**: wybierz dowolną postać z listy. Użyj tej opcji dla karty pozyskanej inną drogą, na przykład ze strony internetowej do aplikacji SillyTavern, a potem do aplikacji Marinara, przez co jej imię lub twórca już się nie zgadzają.
   - **Dodaj jako nową postać**: zachowaj obie.
   - **Pomiń tę kartę**: pomiń ją.
4. Wybierz, czy włączyć **Użyj obrazu z nowej karty**, i co zrobić z polem **Notatki twórcy** (zobacz niżej).
5. Kliknij **Kontynuuj**. Jeśli karta ma wbudowany lorebook, następny krok pyta o niego jak zwykle. Powiązany lorebook aktualizowanej postaci otrzymuje nowe wpisy, zamiast tworzyć drugą kopię.
6. Okno się zamyka, a komunikat brzmi `Updated "Name". Its old card is in Version history.` Jeśli jakaś karta została pominięta, okno pozostaje otwarte i pokazuje wyniki.

### Z edytora postaci

1. Otwórz postać i najpierw zapisz zmiany.
2. Kliknij **…** (**Więcej działań**) obok **Zapisz** i wybierz **Zaktualizuj z pliku karty...**.
3. Wybierz nowszą kartę (.png, .json lub .charx), sprawdź opcje i kliknij **Zaktualizuj**.

Dla postaci pobranej z [przeglądarki kart](bot-browser.md) to samo menu zawiera opcję **Sprawdź aktualizację**. Otwiera ona stronę tej karty w przeglądarce kart, gdzie możesz porównać i zaimportować nowszą wersję.

### Notatki twórcy

Notatki twórcy to uwagi autora o karcie. Niektórzy przechowują tam własny CSS. Wybierz jedną opcję:

| Opcja | Co się dzieje |
| --- | --- |
| **Połącz: zachowaj moje i dodaj zmiany autora** (domyślna) | Twój tekst i CSS zostają. Wiersze dodane przez autora trafiają przed pierwszy blok stylów, a usunięte przez autora znikają, o ile nie zostały przez ciebie zmienione. Jeśli notatki nigdy nie były edytowane, zostają po prostu zastąpione notatkami z nowej karty. |
| **Użyj notatek z karty** | Twoje notatki zostają zastąpione notatkami z karty. |
| **Zachowaj moje** | Twoje notatki pozostają dokładnie takie, jakie są. |

Gdy Marinara nie ma kopii pierwotnych notatek karty, pierwsze scalenie tylko dodaje wiersze, których jeszcze nie masz.

### Cofanie aktualizacji

Otwórz postać, znajdź **Historia wersji** w sekcji **Card details** (szczegóły karty) i przywróć wersję sprzed aktualizacji. Zobacz [Historia wersji](creating-and-editing-characters.md#version-history).

## Eksportowanie postaci

1. Otwórz postać w edytorze.
2. Kliknij **…** w nagłówku, a potem **Export character** (eksport postaci). Otwiera się okno **Export character**.
3. Wybierz format. Marinara pobiera plik.

| Format | Co otrzymujesz | Najlepszy do |
| --- | --- | --- |
| **Marinara native** | Plik `.marinara.json` z metadanymi aplikacji Marinara Engine, sprite'ami, obrazami z galerii i dołączonymi lorebookami. | Przenoszenia postaci między instalacjami aplikacji Marinara Engine z pełnią szczegółów. |
| **Compatible JSON** | Zwykły plik karty, który odczytają inne aplikacje. Pomija dodatki dostępne tylko w aplikacji Marinara Engine, takie jak sprite'y i obrazy z galerii. | Innych aplikacji, które czytają karty JSON. |
| **Compatible PNG card** | Obrazek karty z danymi wewnątrz obrazu. Zawiera twoje sprite'y, ale nie obrazy z galerii. | Aplikacji i stron, które oczekują karty PNG, takich jak SillyTavern, Chub i Risu. |

Oba formaty **Compatible** dopisują niepuste pola **Backstory** (historia postaci) i **Appearance** (wygląd) do standardowego pola **Description**, żeby inne aplikacje zachowały te informacje. Twoja zapisana karta pozostaje bez zmian.

Wszystkie trzy formaty zachowują pole **Title / comment** postaci, czyli krótką notatkę pod jej nazwą. Gdy ty albo osoba, której udostępnisz kartę, zaimportuje plik do aplikacji Marinara Engine jako nową postać, ta postać będzie mieć tę samą notatkę. Inne aplikacje ją ignorują.

Funkcja [Player setup](interactive-onboarding.md) zapisana w karcie zostaje zachowana w formatach **Marinara native** i **Compatible PNG card**, więc karta nadal zadaje swoje pytania, gdy ktoś zaimportuje ją do aplikacji Marinara Engine. Format **Compatible JSON** ją pomija.

<a id="export-many-characters-at-once"></a>

## Eksportowanie wielu postaci naraz

1. Kliknij **Characters** na górnym pasku nawigacji (albo najpierw **More**, jeśli tej pozycji nie widać).
2. Kliknij **Import / Export** na pasku narzędzi, a potem **Export** (eksport), i zaznacz wybrane postacie.
3. Kliknij **Export (N)**. Otwiera się okno **Export character** (eksport postaci).
4. Wybierz format. Marinara pobiera jedno archiwum zip z jednym plikiem na postać w tym formacie: `marinara-characters.zip`, `compatible-characters.zip` lub `compatible-png-characters.zip`.

Gdy zaznaczysz jedną postać, otrzymasz jej plik bez archiwum zip. Więcej sposobów zaznaczania postaci opisuje przewodnik [Porządkowanie biblioteki postaci](library-organization.md#export-or-delete-many-characters).

<a id="import-and-export-personas"></a>

## Importowanie i eksportowanie person

Persony korzystają z tego samego importera i formatów eksportu co postacie.

- **Import**: kliknij **Import / Export** w panelu **Personas** (persony), a potem **Import**. Okno **Import persona** (import persony) przyjmuje te same typy plików i opcje co **Import character** i dodaje każdą kartę do twoich person.
- **Eksport jednej persony**: otwórz ją, kliknij **…** (**Więcej działań**), a potem **Eksportuj personę**. Okno **Eksportuj personę** oferuje formaty **Marinara native**, **Compatible JSON** i **Compatible PNG card**. **Marinara native** zachowuje wszystkie szczegóły persony z aplikacji Marinara, sprite'y, obrazy z galerii i dołączone lorebooki.
- **Eksport wielu person**: w panelu **Personas** kliknij **Import / Export**, a potem **Export**. Zaznacz persony i kliknij **Export (N)**. Otrzymasz jedno archiwum zip z jednym plikiem na personę w wybranym formacie.

Aby użyć karty postaci jako persony lub odwrotnie, zobacz [Przenoszenie karty między postaciami a personami](personas.md#move-a-card-between-characters-and-personas).

## Powiązane przewodniki

- [Tworzenie i edycja postaci](creating-and-editing-characters.md)
- [Card browser: wyszukiwanie i importowanie postaci](bot-browser.md)
- [Persony](personas.md)
- [Importowanie z SillyTavern](../data/importing-from-sillytavern.md)
