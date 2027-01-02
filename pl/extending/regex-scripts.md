# Skrypty regex

Skrypt regex to reguła "znajdź i zamień", która automatycznie przepisuje tekst czatu. Użyj go, żeby uporządkować odpowiedź AI, przekształcić własną wiadomość albo zmienić tekst, który otrzymuje model. Do korzystania z niego nie trzeba umieć programować.

Regex to skrót od "regular expression", czyli wyrażenia regularnego: wzorca wyszukiwania, który znajduje tekst pasujący do reguły. Wzorzec ustawiasz raz, a potem działa w każdej pasującej wiadomości.

Przykład: niektóre modele otaczają opisy czynności gwiazdkami.

```text
*She smiles* Hello there.
```

Skopiuj dokładnie ten wzorzec: `\*([^*]+)\*`. Zamień go na `$1`, żeby usunąć gwiazdki i zachować tekst z ich wnętrza:

```text
She smiles Hello there.
```

`$1` oznacza "tekst przechwycony przez pierwszą parę nawiasów". Inne typowe zastosowania to usuwanie uwag spoza roli w nawiasach, cenzurowanie wybranego słowa i poprawianie dziwactw formatowania jednej postaci.

## Tworzenie skryptu regex

Twoje globalne skrypty znajdują się w panelu **Presets** (presety), w sekcji **Regexes** (skrypty regex). Otwórz go przyciskiem **Presets** na górnym pasku.

<a id="creating-a-regex-script"></a>

1. Otwórz **Presets** i znajdź **Regexes**.
2. Kliknij **Add** (dodaj). Otwiera się pełny edytor.
3. Wpisz nazwę na górze. Nowy skrypt ma nazwę "New regex script".
4. W polu **Find pattern (regex)** (wzorzec wyszukiwania) wpisz `\*([^*]+)\*` (zobacz [Pola edytora](#editor-fields)).
5. W polu **Replace with** (zamiana na) wpisz `$1`.
6. W polu **Apply to** (zakres stosowania) zostaw zaznaczone **AI output** (odpowiedzi AI). Domyślny tryb zastosowania **Only display** (tylko wyświetlanie) jest bezpiecznym wyborem (zobacz [Wybór miejsca działania skryptu](#choose-where-a-script-runs)).
7. Wklej `*She smiles* Hello there.` do sekcji **Live test** (test na żywo). Pod **Result:** powinien pojawić się tekst `She smiles Hello there.`
8. Kliknij **Save** (zapis). Na moment pojawi się zielona notatka **Saved**.
9. Sprawdź to w czacie: gdy odpowiedź AI zawiera tekst między gwiazdkami, gwiazdki nie są już widoczne.

Jeśli to nie zadziałało:

- Czerwony komunikat pod polem **Find pattern (regex)** blokuje zapis. Podaje, co jest nie tak ze wzorcem, na przykład że brakuje nawiasu zamykającego.
- Skrypt z etykietą **Took too long** (działał zbyt długo) został zatrzymany. Zobacz [Bezpieczeństwo i wydajność](#safety-and-performance).

<a id="manage-your-scripts"></a>

### Zarządzanie skryptami

Każdy wiersz pokazuje nazwę skryptu, tag **AI** albo **Użytkownik** i wzorzec w postaci `/pattern/flags`. Kliknij nazwę lub **Edytuj regex**, aby otworzyć edytor. Użyj przełącznika obok skryptu, aby zmienić, czy działa, lub **Usuń regex**, aby go usunąć. Gdy nie ma skryptów ani folderów, zakładka pokazuje "Nie ma jeszcze regexów". Skrypty przypisane do postaci są przechowywane razem z nią. Zobacz [Ograniczenie skryptu do jednej postaci](#limit-a-script-to-one-character).

Aby znaleźć skrypt, wpisz tekst w polu **Search regexes** (szukaj skryptów regex). Wyszukiwanie obejmuje nazwy i wzorce skryptów oraz otwiera foldery z pasującymi skryptami. Podczas wyszukiwania nie da się przeciągać skryptów, aby zmienić ich kolejność.

<a id="organize-scripts-in-folders"></a>

### Porządkowanie skryptów w folderach

1. Kliknij **New folder** (nowy folder) i nazwij folder.
2. Kliknij ikonę folderu w wierszu skryptu, żeby otworzyć **Move to folder** (przeniesienie do folderu).
3. Wybierz folder. Żeby przenieść skrypt poza folder, wybierz **No folder (top level)** (bez folderu, poziom główny).

Kliknij nazwę folderu, żeby go rozwinąć lub zwinąć. Wyłącz przełącznik folderu, żeby wstrzymać jego skrypty we wszystkich czatach. Nagłówek pokazuje **Paused** (wstrzymane). Każdy skrypt zachowuje zapisane ustawienie przełącznika. Włączony skrypt we wstrzymanym folderze ma szary przełącznik i etykietę **Paused by folder** (wstrzymane przez folder). Folder wewnątrz wstrzymanego folderu też jest wstrzymany. Usunięcie folderu przenosi skrypty do folderu nadrzędnego albo na poziom główny, gdzie działają zgodnie z własnymi przełącznikami. Foldery mogą zawierać inne foldery: zobacz [Foldery w folderach](../characters/library-organization.md#folders-inside-folders).

Foldery grupują skrypty bez zmiany kolejności ich uruchamiania. Kliknij **Execution order** (kolejność wykonania), żeby zobaczyć pełną listę w kolejności uruchamiania. Przeciągnij skrypt za uchwyt, żeby zmienić kolejność. Jeśli nie ma folderów, lista jest już w tej kolejności. W tym widoku ikona pauzy oznacza włączony skrypt, którego folder jest wstrzymany.

### Zmienianie kilku skryptów naraz

1. Otwórz **More actions** (więcej działań, **…**) obok pola wyszukiwania i wybierz **Select regex scripts**.
2. Zaznacz skrypty, które chcesz zmienić.
3. Kliknij **Enable** (włącz), **Disable** (wyłącz) lub **Move** (przenieś). Możesz też wyeksportować albo usunąć zaznaczone skrypty.

**Enable** zmienia przełączniki poszczególnych skryptów. Wznów wstrzymany folder, żeby włączone skrypty mogły znowu działać.

<a id="editor-fields"></a>

## Pola edytora

### Pole **Find pattern (regex)**

Wzorzec wyszukiwania. Wpisz sam wzorzec, bez ukośnika na początku ani na końcu. Tekst zastępczy pokazuje przykład: `\*([^*]+)\*`.

### Pole **Replace with**

Tekst zastępujący każde dopasowanie. Zostaw puste pole, aby usunąć dopasowanie. Użyj `$1`, `$2` itd., aby ponownie wstawić przechwycony tekst. `$0`, `$&` i `{{match}}` wstawiają z powrotem całe dopasowanie, tak jak w aplikacji SillyTavern. Przed przechwyconą grupą działają następujące zmiany wielkości liter:

| Zapis | Wynik |
| --- | --- |
| `\u$1` | Zamienia pierwszą literę przechwycenia na wielką |
| `\U$1\E` | Zapisuje całe przechwycenie wielkimi literami |
| `\l$1` | Zamienia pierwszą literę przechwycenia na małą |
| `\L$1\E` | Zapisuje całe przechwycenie małymi literami |

Dosłowny tekst z odwrotnym ukośnikiem, np. ścieżka Windows w rodzaju `C:\Users`, zostaje taki, jak go zapisano.

### Sekcja **Regex flags**

Przyciski przełączające (flagi wyrażenia regularnego), które zmieniają sposób dopasowania wzorca. Nowy skrypt startuje z włączonymi `g` i `i`.

| Flaga | Znaczenie |
| --- | --- |
| `g` | Global: zamienia każde dopasowanie, nie tylko pierwsze |
| `i` | Case-insensitive: bez rozróżniania wielkości liter |
| `m` | Multiline: `^` i `$` dopasowują się przy podziałach wierszy |
| `s` | dotAll: `.` dopasowuje także znaki nowej linii |
| `u`, `y`, `d` | Unicode, sticky i match indices, do szczególnych przypadków |

### Sekcja **Trim strings**

Opcjonalna lista zwykłych ciągów tekstu do usunięcia. Kliknij **Dodaj ciąg do przycięcia**, aby dodać wiersz, a przycisk **X**, aby go usunąć. Użyj jej do stałego fragmentu tekstu, który łatwiej wpisać niż dopasować wzorcem.

Gdy skrypt ma ciąg do przycięcia, pole **Usuwaj z** określa, skąd ciągi są usuwane:

- **Całego wyniku**: z całej wiadomości po zastąpieniu, nawet tam, gdzie wzorzec nie pasuje. To ustawienie początkowe nowych skryptów.
- **Dopasowanego tekstu (jak w aplikacji SillyTavern)**: tylko z dopasowanego tekstu wstawianego z powrotem przez `$0`, `{{match}}` lub `$1`. Tekst wpisany w polu **Zastąp przez** i reszta wiadomości pozostają bez zmian, a tam, gdzie wzorzec nie pasuje, nic się nie zmienia.

Skrypty importowane z aplikacji SillyTavern używają opcji **Dopasowanego tekstu**. Jeśli starszy zaimportowany skrypt usuwa zbyt dużo, zobacz [Starsze skrypty i wiadomości](#older-scripts-and-messages).

### Sekcja **Live test**

Wklej przykładowy tekst, a wynik pojawi się pod **Result:**. **Live test** sprawdza tylko logikę wyszukiwania, zamiany i przycinania. Wypróbuj skrypt na czacie, żeby sprawdzić miejsce działania, wstrzymanie folderu, stan przełączników, zakres postaci lub głębokość. We wzorcu, w tekście zamiany i w przycinanych ciągach możesz używać makr takich jak `{{user}}` i `{{char}}`. W **Live test** przyjmują wartości przykładowe. Zobacz [Makra](../prompts/macros.md).

<a id="choose-where-a-script-runs"></a>

## Wybór miejsca działania skryptu

### Pole **Apply to**

**Apply to** decyduje, po której stronie czatu działa skrypt. Zostaw zaznaczoną co najmniej jedną opcję. Możesz wybrać obie.

- **AI output**: działa na odpowiedziach AI.
- **User input** (wiadomości użytkownika): działa na twoich własnych wiadomościach.

### Selektor **Apply mode**

**Apply mode** (tryb zastosowania) znajduje się w sekcji **Advanced options** (opcje zaawansowane). Decyduje o tym, co zmienia przepisanie. Nowy skrypt startuje w trybie **Only display**.

- **Only display**: zmienia to, co widzisz w czacie. Zapisana wiadomość i późniejszy kontekst modelu pozostają bez zmian. Najbezpieczniejsza opcja przy porządkowaniu wyglądu odpowiedzi.
- **Only prompt** (tylko prompt): zmienia to, co otrzymuje model, co widać też w podglądzie promptu. Widok i zapisana wiadomość pozostają bez zmian. Użyj go, żeby usunąć coś, co model uparcie kopiuje.
- **Both** (oba): zmienia widok i tekst promptu.

Skrypty **User input** działają tak samo jak na odpowiedziach AI, tak jak w aplikacji SillyTavern. Skrypt **Only display** zmienia wygląd twojej wiadomości w czacie, a wiadomość jest zapisywana tak, jak ją wpisujesz. **Both** zmienia też to, co otrzymuje model, a **Only prompt** zmienia tylko to. Wiadomości importowane z aplikacji SillyTavern są zapisywane w oryginalnej postaci, więc skrypty są do nich stosowane.

### Kolejność wykonania i zakres głębokości

Oba ustawienia są w sekcji **Advanced options**.

- **Execution order** (kolejność wykonania) to liczba. Niższe liczby działają pierwsze, co ma znaczenie, gdy do tego samego tekstu może pasować kilka skryptów. Nowy skrypt startuje od 0, a przy zapisie aplikacja przydziela kolejną wolną liczbę. Aby zmienić kolejność z panelu, zobacz [Organizowanie skryptów w folderach](#organize-scripts-in-folders).
- **Depth range** (zakres głębokości) ogranicza, jak daleko wstecz działa skrypt, za pomocą pól **Min** i **Max**. Najnowsza wiadomość ma głębokość 0, poprzednia głębokość 1 i tak dalej. Zostaw oba pola puste, żeby skrypt działał na każdej głębokości. Zapis jest zablokowany, gdy **Min** jest większe od **Max**.

### Czaty grupowe

Dotyczy to trybów **Only prompt** i **Both** w czacie **Roleplay** z grupowym trybem **Individual** (osobne odpowiedzi).

- Miejsce działania zależy od postaci, która otrzymuje prompt.
- Twoje wiadomości i wiadomości innych postaci liczą się jako **User input**.
- Własne odpowiedzi odpowiadającej postaci liczą się jako **AI output**, także wcześniejsze odpowiedzi w tej samej turze grupowej.
- Ograniczenia do postaci nadal decydują, kto otrzymuje przepisany prompt. Narrator wykluczony ze skryptu ukrywającego myśli zachowuje oryginalne myśli.

## Wyświetlanie HTML w wiadomości

Skrypt może zamienić część wiadomości na HTML, na przykład na panel statusu z zakładkami. W trybie Roleplay taki HTML wyświetla się w wiadomościach. Nowy skrypt zmienia tylko odpowiedzi, więc jeśli ma działać także na twoich wiadomościach, zaznacz w polu **Apply to** również **User input**. W ustawieniu **Apply mode** zostaw **Only display**, żeby model nie czytał kodu HTML.

Taki tekst w polu **Replace with** umieszcza przechwycony tekst w ramce z listą rozwijaną, która zmienia kolory:

```html
<style>
.scene:has(option[value="night"]:checked) { background: #1b2340; color: #dfe6ff; }
</style>
<div class="scene"><select><option value="day">Dzień</option><option value="night">Noc</option></select> $1</div>
```

| Część wiadomości | Jaki HTML wpisać |
| --- | --- |
| Tekst, listy, tabele, obrazy | Zwykłe znaczniki, takie jak `<div>`, `<ul>`, `<table>` i `<img>` |
| Tekst rozwijany po kliknięciu | `<details>` z elementem `<summary>` |
| Pola wyboru i zakładki | `<input type="checkbox">` lub `<input type="radio">`, zawsze z elementem `<label>` |
| Listy rozwijane | `<select>` z wierszami `<option>` |
| Wyskakujące okna i przyciski do nich | Element z atrybutami `popover` i `id` oraz `<button popovertarget="the-id">` |
| Kolory i układ | Blok `<style>` lub atrybut `style` |

O tym, co zmienia pole wyboru, zakładka lub lista rozwijana, decyduje CSS za pomocą `:checked` i `:has()`, tak jak w przykładzie. W CSS karty nie można używać `:has()`, ale w wiadomości można.

Z wiadomości usuwane są:

- JavaScript i wszystko inne, co uruchamia kod, na przykład `onclick`.
- Formularze, pola tekstowe, suwaki i wszystkie inne rodzaje `<input>`.
- `!important`, `position: fixed` i inny kod CSS, który mógłby zasłonić aplikację.

Każda wiadomość działa niezależnie od innych. Etykieta lub przycisk wpływa tylko na swoją wiadomość, także wtedy, gdy kilka wiadomości używa tych samych nazw. Wyskakujące okno otwiera się tylko po kliknięciu jego przycisku. Żeby je zamknąć, kliknij poza nim lub naciśnij <kbd>Esc</kbd>.

To, co zaznaczysz lub wybierzesz, nie jest zapisywane. Po odświeżeniu strony lub przejściu do innego swipe'a wiadomość znowu wygląda tak, jak została napisana.

<a id="limit-a-script-to-one-character"></a>

## Ograniczenie skryptu do jednej postaci

Skrypt może należeć do wybranych postaci, zamiast działać wszędzie. Są dwa sposoby.

- W edytorze: włącz **Specific characters** (wybrane postacie) w sekcji **Apply to** i wybierz jedną lub kilka postaci. Przy wyłączonym przełączniku skrypt "Applies to all characters". Gdy jest włączony, wybierz co najmniej jedną postać.
- Na karcie postaci: otwórz postać, przejdź do sekcji **Prompts & scripts** (prompty i skrypty) i znajdź **Regex scripts** (skrypty regex). Widać tam tylko skrypty tej postaci oraz osobne przyciski **Create regex**, importu i eksportu. Najpierw zapisz postać, inaczej pojawi się informacja, że nie można jeszcze dodawać skryptów.

Otwarcie pełnego edytora z tej sekcji opuszcza edytor postaci (Character editor). Jeśli postać ma niezapisane zmiany, aplikacja najpierw cię ostrzega.

<a id="the-per-chat-scoped-regex-scripts-setting"></a>

### Ustawienie **Scoped regex scripts** dla pojedynczego czatu

Skrypty przypisane do postaci nie działają same z siebie w każdym czacie. Steruje nimi ustawienie osobne dla każdego czatu. Otwórz **Chat settings** (ustawienia czatu). Sekcja **Scoped regex scripts** pojawia się tylko wtedy, gdy co najmniej jedna postać w tym czacie ma przypisane skrypty.

| Tryb | Co się dzieje |
| --- | --- |
| **Disabled** (domyślnie) | Skrypty przypisane do postaci są wyłączone. Działają tylko skrypty globalne. |
| **Exclusive** | Każdy przypisany skrypt zmienia tylko wiadomości swojej postaci. |
| **Chat** | Każdy przypisany skrypt zmienia każdą wiadomość w czacie. |

**Use preset default** (użyj ustawienia domyślnego presetu) stosuje ustawienie **Scoped regex default** (domyślny tryb skryptów regex przypisanych do postaci) z presetu promptu. Wybranie trybu zastępuje je w tym czacie. Żeby nowe czaty zaczynały z wybranym trybem, użyj jednego z tych sposobów:

- Ustaw go jako ustawienie domyślne presetu.
- Zapisz go w swoim [domyślnym profilu ustawień](../chats/settings-profiles.md#choosing-the-default-profile).
- Wybierz go, a potem kliknij gwiazdkę ulubionego układu obok **Reset view** (zobacz [Wybór układu dla nowych czatów](../chats/windows-and-layouts.md#choose-a-layout-for-new-chats)).

Pod trybami panel wypisuje przypisane skrypty każdej postaci, każdy z własnym przełącznikiem. To przełącznik samego skryptu, więc zmienia skrypt we wszystkich czatach. Tryb steruje skryptami działającymi po stronie widoku. Skrypty promptu zawsze idą za postacią, która generuje odpowiedź.

<a id="limit-a-script-to-prompt-presets"></a>

## Ograniczenie skryptu do presetów promptów

Skrypt może też działać tylko wtedy, gdy używane są określone presety promptów. Są na to dwa sposoby.

- W edytorze włącz **Specific prompt presets** (Wybrane presety promptów) w sekcji **Apply to** i wybierz co najmniej jeden preset za pomocą **Add prompt preset…** (Dodaj preset promptu…). Skrypt działa wtedy tylko wtedy, gdy jeden z tych presetów jest aktywny. Przy wyłączonym przełączniku skrypt ma opis "Applies to all prompt presets". Przy włączonym wybierz co najmniej jeden preset.
- W presecie: otwórz preset i przejdź do sekcji **Regex**. Karta **Regex scripts** zawiera skrypty powiązane z tym presetem. Kliknij **Create regex**, żeby utworzyć skrypt od razu powiązany z tym presetem, **Import** (importuj), żeby powiązać z nim wszystkie skrypty z pliku regex, albo użyj **Add existing script** (Dodaj istniejący skrypt), żeby powiązać istniejący skrypt. Zaimportowane skrypty trafiają do folderu o nazwie presetu w **Presets → Regexes**.

Powiązanie globalnego skryptu z presetem sprawia, że przestaje on działać z innymi presetami. Ta sama sekcja zawiera ustawienie **Scoped regex default** presetu; zobacz [Presety](../prompts/presets.md).

<a id="import-and-replace-scripts"></a>

## Import i zastępowanie skryptów

<a id="import-from-sillytavern"></a>

### Import z aplikacji SillyTavern

Marinara odczytuje skrypty regex dołączone do karty postaci z aplikacji SillyTavern. Przy imporcie karty sekcja **Imported regex scripts** (zaimportowane skrypty regex) oferuje dwie możliwości:

- **Character only** (tylko postać; domyślnie): skrypty pozostają przypisane do tej postaci.
- **Global** (globalnie): skrypty trafiają do **Presets → Regexes** i mogą działać w różnych czatach.

Ten wybór pojawia się w oknie importu pojedynczej postaci i w zbiorczym imporcie **Import from SillyTavern folder**. Marinara pomija skrypty z pustym lub błędnym wzorcem oraz skrypty, które działają tylko na komendach slash, World Info lub rozumowaniu. Żeby zaimportować zwykły plik JSON ze skryptami, kliknij w sekcji **Regexes** przycisk **Import / Export** (import i eksport), a potem **Import** (importuj). Zobacz [Importowanie z SillyTavern](../data/importing-from-sillytavern.md).

Preset z aplikacji SillyTavern też może zawierać własne skrypty regex. Gdy [zaimportujesz preset](../data/importing-from-sillytavern.md), jego skrypty zostają z nim powiązane, więc działają tylko wtedy, gdy używasz tego presetu. Każdy skrypt pozostaje włączony lub wyłączony, tak jak w pliku. Skrypty trafiają do folderu o nazwie presetu w **Presets → Regexes**. Użyj przełącznika tego folderu, żeby wstrzymać lub wznowić wszystkie naraz.

**Export regexes to JSON** w menu **More actions** (**…**) zapisuje wszystkie globalne skrypty do jednego pliku. Żeby zapisać tylko niektóre, kliknij **Import / Export**, a potem **Export** (eksportuj), albo użyj **Export** podczas zaznaczania skryptów. Eksport regexów do JSON zachowuje ustawienia pojedynczych skryptów. Użyj **Export profile** w formacie **Marinara native**, aby zachować także przypisanie do folderów i ustawienia wstrzymania. Zobacz [Eksport profilu](../data/backup-and-restore.md#export-a-profile). Skrypty importowane w sekcji **Regexes** pojawiają się na poziomie głównym. Po imporcie możesz przenieść je do folderu.

### Zastępowanie pakietu regexów

1. W **Presets → Regexes** (presety, skrypty regex) otwórz **More actions** (**…**) i wybierz **Select regex scripts** (wybierz skrypty regex).
2. Zaznacz wpisy starego pakietu. **Select all** (zaznacz wszystko) zaznacza całą bibliotekę, w tym skrypty w zwiniętych folderach.
3. Kliknij **Delete** (usuń) na pasku akcji. Marinara poprosi o potwierdzenie. Żeby najpierw zachować kopię, kliknij **Export** (eksportuj) przed usunięciem.
4. Zaimportuj zaktualizowany pakiet.
5. Jeśli pakiet ma własny folder, przenieś do niego nowe skrypty.

Wpisy, których nie udało się usunąć, pozostają zaznaczone, żeby dało się spróbować ponownie. Niezaznaczone skrypty pozostają na miejscu. Żeby nowe skrypty działały tylko z określonymi presetami promptów, zobacz [Ograniczenie skryptu do presetów promptów](#limit-a-script-to-prompt-presets).

<a id="safety-and-performance"></a>

## Bezpieczeństwo i wydajność

Niektóre wzorce szybko radzą sobie z większością tekstów, ale przy innych mogą szukać dopasowań całymi minutami. Marinara rozpoznaje te typowe po kształcie i uruchamia je z limitem czasu, żeby nie zawieszały aplikacji. Powolny wzorzec, którego nie rozpozna, nie ma w czacie limitu. Gdy edytujesz wzorzec z limitem czasu, pod polem **Find pattern (regex)** widać ten tekst:

```text
This regex can take long on some texts. Marinara then stops it and shows the text without it.
```

To wskazówka, a nie błąd. Skrypt można zapisać i będzie działać.

### Gdy regex działa zbyt długo

- **W czacie**: Marinara zatrzymuje regex po mniej więcej sekundzie i pokazuje wiadomość bez niego. Pozostałe skrypty nadal zmieniają tę wiadomość. Za pierwszym razem krótki komunikat podaje nazwę skryptu. Jeśli to się powtarza, skrypt pozostaje wyłączony, dopóki nie odświeżysz strony albo nie zmienisz jego wzorca lub flag.
- **W tekście, który otrzymuje model**: skrypt jest pomijany tylko dla tej jednej wiadomości. Jeśli wzorzec z tą wskazówką wciąż działa zbyt długo w jednym prompcie, jest też pomijany w starszych wiadomościach.

Skrypt zatrzymany w czacie ma szarą etykietę **Took too long**. Widać ją w **Presets → Regexes**, na liście skryptów postaci lub presetu oraz pod wzorcem w edytorze. Etykieta znika po odświeżeniu strony albo po zmianie wzorca lub flag.

### Jak przyspieszyć regex

Otwórz skrypt i wklej wiadomość, przy której działa wolno, do sekcji **Live test**. Zmieniaj wzorzec, aż tekst pod **Result:** będzie prawidłowy, a etykieta **Took too long** przestanie się pojawiać. Najwięcej problemów powodują poniższe konstrukcje. Symbol wieloznaczny oznacza tu element taki jak `.*`, `\s*` lub `\w+`.

| Konstrukcja | Przykład | Co pomaga |
| --- | --- | --- |
| Powtarzalna grupa wewnątrz innej powtarzalnej grupy | `(a+)+` | Zostaw jedno powtórzenie: `(a+)`. Zachowaj nawiasy, jeśli tekst zastępczy używa `$1` |
| Dwa symbole wieloznaczne obok siebie | `\s*\w*` | Usuń jeden z nich |
| Trzy lub więcej symboli wieloznacznych, nawet gdy dzieli je inny tekst | `<b>.*<i>.*<u>.*` | Wpisz `[^<]*` zamiast `.*`, żeby każda część zatrzymywała się na następnym `<` |
| Ponad 1000 znaków | | Podziel wzorzec na kilka skryptów |

<a id="older-scripts-and-messages"></a>

## Starsze skrypty i wiadomości

- Skrypty, które Marinara uznawała za niebezpieczne: starsze wersje zachowywały niektóre zaimportowane skrypty, ale nigdy ich nie uruchamiały. Teraz te skrypty działają, z opisanym wyżej limitem czasu. Wyłącz te, których nie chcesz.
- **Usuwaj z** w starszych importach: skrypty zaimportowane przed wprowadzeniem opcji **Usuwaj z** używają ustawienia **Całego wyniku**. Jeśli któryś usuwa zbyt dużo, zaimportuj go ponownie albo przełącz na **Dopasowanego tekstu**.
- Twoje starsze wiadomości: niektóre mają już wyniki działania skryptów **Only display** i **Both** w zapisanym tekście. Są wyświetlane w zapisanej postaci, żeby skrypt nie działał dwa razy.

## Powiązane przewodniki

- [Makra](../prompts/macros.md)
- [Tworzenie i edycja postaci](../characters/creating-and-editing-characters.md)
- [Importowanie z SillyTavern](../data/importing-from-sillytavern.md)
