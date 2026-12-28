# Kolory postaci i Statystyki Roleplay

Sekcje **Colors** (kolory) i **Game stats** (statystyki gry) znajdują się zarówno w edytorze postaci, jak i w edytorze persony. Kolory zmieniają wygląd postaci albo persony na czacie. Statystyki ustawiają wartości, które da się śledzić, takie jak zdrowie czy głód.

<a id="the-colors-tab"></a>

## Ustawianie kolorów postaci

Sekcja **Colors** ustawia trzy kolory: kolor imienia, kolor dialogu i kolor pola wiadomości. Zostaw pole puste, żeby dana część używała koloru z motywu aplikacji.

1. Otwórz postać albo personę w jej edytorze.
2. Otwórz sekcję **Kolory**.
3. Panel **Preview** (podgląd) z podglądem na żywo pokazuje przykładowe imię i dymek wiadomości, a pod nim są pola kolorów. Podgląd odświeża się przy każdej zmianie koloru, jeszcze przed zapisem.

### Przycisk **Extract Colors from Avatar**

**Extract Colors from Avatar** (pobranie kolorów z awatara) dobiera wszystkie trzy kolory na podstawie obrazka awatara. Zanim awatar zostanie dodany, przycisk jest nieaktywny i ma napis **Upload an avatar first**. Potem każdy kolor nadal da się zmienić ręcznie.

<a id="the-three-colors"></a>

### Trzy kolory

Każdy z nich ustaw w polu wyboru koloru albo wpisz wartość:

| Pole | Co koloruje | Przykładowa wartość |
| --- | --- | --- |
| **Name Display Color** | Imię. Przyjmuje też gradient, zobacz niżej. | `#f59e0b` |
| **Dialogue Highlight Color** | Tekst w cudzysłowach dialogowych. | `#ffd700` |
| **Message Box Color** | Tło dymka wiadomości w trybie Roleplay. | `#123456` |

**Name Display Color** przyjmuje też gradient CSS, czyli płynne przejście między kolorami:

```text
linear-gradient(90deg, #f59e0b, #ef4444)
```

**Other names** (inne nazwy), np. przezwiska, pełne imiona i nazwiska lub tytuły takie jak `Clark Kent, Kal-El, Mr. Kent`, znajdziesz w sekcji **Basics** (podstawy), pod polem **Name** (nazwa). W wiadomościach w czatach Roleplay mają ten sam kolor co główne imię. Włącz tę opcję osobno dla każdego czatu: **Color Character Names in Text** (kolorowanie imion postaci w tekście) w **Chat Settings → Characters** (ustawienia czatu, postacie) oraz **Color Persona Name in Text** (kolorowanie imienia persony w tekście) w **Chat Settings → Persona** (ustawienia czatu, persona).

Przezroczystość zmienisz w **Settings → Appearance → Roleplay Presentation → Roleplay Messages Background Opacity** (ustawienia, wygląd, prezentacja trybu Roleplay, nieprzezroczystość tła wiadomości w trybie Roleplay).

Suwak skaluje przezroczystość zapisaną w kolorze pola wiadomości postaci i persony: jeśli kolor ma własną wartość alfa (przezroczystości), na przykład `rgba(255, 255, 255, 0.25)` lub `#FFFFFF40`, dymek używa tej wartości pomnożonej przez wartość suwaka. Zapisane wartości kolorów pozostają bez zmian. Ustawienie nie wpływa na kolor imienia ani dialogu.

Przy włączonej opcji **Zastosuj kolory presetu** kolor tła wybrany dla widgetu czatu jest używany jako kolor dymka, a jego przezroczystość ustala wyłącznie suwak.

Ustawienia tła w niestandardowym motywie oraz CSS karty nadal mogą nadpisać styl dymków aplikacji.

<a id="where-your-colors-show"></a>

### Gdzie widać ustawione kolory

- Kolor imienia koloruje wyświetlaną nazwę w wiadomościach na czacie. U postaci koloruje też nazwę na zakładkach paska bocznego. U persony koloruje też nazwę w oknach wyboru persony.
- Kolor dialogu koloruje tekst w cudzysłowach dialogowych, zarówno w prostych cudzysłowach, jak i w innych ich stylach. Ten tekst da się też pogrubić w sekcji **Settings** (Ustawienia). Czaty Conversation z niego nie korzystają.
- Kolor pola wiadomości ustawia tło dymków wiadomości danej postaci albo persony w czatach Roleplay. Czaty Conversation i Game z niego nie korzystają.

<a id="the-stats-tab"></a>

## Konfiguracja statystyk

Sekcja **Game stats** ustawia liczby takie jak HP (punkty zdrowia), STR (siła) czy pasek głodu. Po włączeniu statystyk Marinara dopisuje wartości do promptu (prompt to tekst, który Marinara wysyła do AI), dzięki czemu AI zna aktualny stan. Ustawione wartości są domyślnymi wartościami startowymi dla nowych czatów. Później agenci mogą zmieniać część z nich w trakcie gry (zobacz [Jak agenci aktualizują statystyki](#how-agents-update-your-stats)).

Sekcje **Game stats** postaci i persony mają różny układ.

### Statystyki postaci

Postać ma jeden przełącznik, **Enable Roleplay Stats** (Włącz Statystyki Roleplay). Gdy jest wyłączony, nic poniżej nie jest widoczne ani wysyłane. Po włączeniu pojawiają się dwie sekcje:

- **Pools** (pule) to nazwane paski z wartością bieżącą, wartością maksymalną i kolorem. Nowe postacie mają na starcie HP i MP, każde na poziomie 100 ze 100.
- **Attributes** (atrybuty) to nazwane liczby. Nowe postacie mają na starcie STR, DEX, CON, INT, WIS i CHA, każdy o wartości 10.

Kliknij **Add** (dodaj), aby dodać pulę albo atrybut, i X w wierszu, aby go usunąć.

<a id="persona-stats"></a>

### Statystyki persony

Sekcja **Game stats** persony ma dwa osobne bloki, każdy z własnym przełącznikiem.

- **Persona Status Bars** (paski stanu persony), włączane przełącznikiem **Enable Persona Stats** (włączenie statystyk persony), śledzą potrzeby fizyczne i psychiczne. Paski startowe to Satiety, Energy, Hygiene i Mood, każdy na poziomie 100 ze 100. W sekcji **Status Bars** każdy pasek ma kolor, ikonę, nazwę i wartość maksymalną. Kliknij **Add**, aby dodać pasek, a X, aby go usunąć.
- **Enable Roleplay Stats** (Włącz Statystyki Roleplay) działa tak samo jak w karcie postaci. Daje personie sekcję **Pools** (na starcie HP i MP na poziomie 100 ze 100) oraz sekcję **Attributes** (na starcie STR, DEX, CON, INT, WIS i CHA o wartości 10).

<a id="say-what-a-status-bar-means"></a>

#### Określanie, co oznacza pasek stanu

Pod każdym paskiem stanu kliknij **More options** (więcej opcji), aby ustawić jego działanie. Każda opcja jest nieobowiązkowa. Pasek, którego nie zmienisz, ma zakres od 0 do swojego maksimum, a zła jest niska wartość.

| Opcja | Co robi |
| --- | --- |
| **Minimum** (minimum) | Najniższa wartość paska. Może być mniejsza niż 0. Zostaw pole puste, jeśli ma to być 0. |
| **Bad end** (zły koniec) | **Low is bad** (nisko znaczy źle) pasuje do paska takiego jak energia. **High is bad** (wysoko znaczy źle) pasuje do paska takiego jak zmęczenie. **Neither** (żaden) pasuje do paska, w którym dobry jest środek, na przykład do temperatury ciała. Ta opcja decyduje, kiedy okrągły wskaźnik pokazuje kolor ostrzegawczy, a agent **Persona Stats** ją odczytuje. |
| **Tracking note** (notatka do śledzenia) | Mówi agentowi **Persona Stats**, co oznaczają końce paska i jak szybko pasek się zmienia. Mieści do 2000 znaków. Czyta ją tylko ten agent, a nie model, który pisze historię. |
| **Ranges** (zakresy) | Nazwy części paska, na przykład Wypoczęta, Zmęczona i Wyczerpana. Pasek mieści ich do 20. |

Aby dodać zakres:

1. W sekcji **Ranges** kliknij **Add range** (dodanie zakresu).
2. Ustaw **From** (od) i **To** (do). Obie wartości należą do zakresu.
3. Wpisz **Label** (etykieta). Widać ją obok paska, dopóki wartość jest w tym zakresie.
4. Opcjonalnie: w polu **Effect in the story (macros work)** (wpływ na historię) napisz, co ten stan robi z twoją personą, na przykład `Sluggish; yawns and tires more easily.`
5. Opcjonalnie: kliknij **Add a color** (dodanie koloru). Pasek ma ten kolor, dopóki wartość jest w zakresie.
6. Zapisz personę.

Etykieta i wpływ bieżącego zakresu trafiają do promptu historii, obok wartości paska. Zakresy bez wpływu oraz te, w których wartości nie ma, niczego do promptu nie dodają. [Makra](../prompts/macros.md) we wpływie są wypełniane na nowo dla każdej odpowiedzi, więc `{{random::stumbles::yawns}}` za każdym razem może wybrać inne słowo.

- Gdy dwa zakresy się pokrywają, liczy się pierwszy z listy.
- Gdy wartość wypada między dwoma zakresami, na przykład 49,5 między 0-49 a 50-79, liczy się niższy zakres.

Te opcje zostają na karcie persony. Zmiana działa od razu w każdym czacie z tą personą.

Jeśli etykiety zakresu nie widać, sprawdź, czy pasek w czacie ma taką samą nazwę jak pasek na karcie.

#### Kopiowanie i wklejanie pasków stanu w formacie JSON

JSON to format danych zapisywany zwykłym tekstem. Pozwala skopiować cały zestaw pasków stanu do innej persony albo wkleić zestaw z przewodnika.

1. W sekcji **Game stats** persony włącz **Enable Persona Stats**.
2. Obok tytułu sekcji **Status Bars** kliknij **JSON**. Paski wyświetlają się jako lista i każdy ma `name`, `value`, `max` i `color`. Wartość `value` to punkt startowy paska w nowym czacie.
   Pasek z [dodatkowymi opcjami](#say-what-a-status-bar-means) ma też `min`, `direction` (`low_bad`, `high_bad` lub `neutral`), `trackingNote` albo `ranges`. Zakres ma `min`, `max` i `label`, a może mieć też `color` i `effect`.
3. Skopiuj tekst albo zastąp go listą, której potrzebujesz.
4. Kliknij **Save** (zapis) w nagłówku.

Jeśli tekst nie jest poprawnym kodem JSON, pasek nie ma `name`, `value`, `max` lub `color` albo nie da się użyć którejś z jego pozostałych wartości, błąd nad polem tekstowym mówi, co poprawić. Paski zostają bez zmian, dopóki tego nie poprawisz. Żeby znów zobaczyć paski jako wiersze, kliknij **Fields** (pola).

<a id="tracker-custom-fields"></a>

### Własne pola trackera

**Tracker Custom Fields** (własne pola trackera) to pola tekstowe, które trackery na bieżąco aktualizują, na przykład obrażenia albo reputacja. Każde ma nazwę i wartość początkową. Mają je postacie i persony, a działają także przy wyłączonych przełącznikach statystyk.

- Pola postaci są kopiowane do każdego nowego czatu Roleplay z tą postacią. Aktualizuje je agent **Character Tracker**.
- Pola persony wymagają włączenia **Custom fields** (pola niestandardowe) w **Persona fields** (pola persony) agenta **Persona Stats**. Czat, który nie ma jeszcze pól persony, zaczyna od nazw z ustawień agenta i od pól persony. Gdy ta sama nazwa jest w obu miejscach, używana jest wartość początkowa z persony.

Żeby dodać pole do persony:

1. W sekcji **Game stats** persony znajdź **Tracker Custom Fields** i kliknij **Add**.
2. Wpisz **Field name** (nazwę pola) i **Initial value** (wartość początkową).
3. Opcjonalnie: w polu poniżej napisz, jak agent ma śledzić to pole, na przykład kiedy je zmieniać. Tę notatkę czyta tylko agent Persona Stats.
4. Kliknij **Save** w nagłówku.

Czat, który ma już pola persony, zachowuje własną listę, gdy zmienisz kartę albo przełączysz się na inną personę. Aby dodać do niej nowe pola, użyj [Sync from card](../roleplay/hud-and-trackers.md#bring-card-changes-into-a-chat).

<a id="mrpg-picks-on-a-card"></a>

### Wybory MRPG na karcie

Obie sekcje **Game stats** mają sekcję **Game Mode** (tryb Game Mode) z blokiem **MRPG** dla gier korzystających z klas MRPG (czyli każdej nowej gry). Gra losuje statystyki MRPG każdej postaci od nowa, więc karta nie przechowuje liczb, a tylko trzy wybory. Kreator przeprowadza przez nie krok po kroku:

1. **Tree** (drzewko): drzewko, w którym postać zaczyna. Opcja **Auto** (automatycznie) odczytuje je z opisu i osobowości na karcie oraz pokazuje, które drzewko z nich wynika.
2. **Strong in** (mocne statystyki): maksymalnie dwie statystyki, które rosną szybciej u tej postaci. Przy każdej statystyce podano jej działanie.
3. **Weak in** (słaba statystyka): jedna statystyka, która rośnie wolniej, albo żadna.
4. **Przegląd**: klasa, którą postać ma na poziomie 1 w nowej grze, wraz z jej szeregiem w walce, wszystkimi statystykami, MP i Stamina.

Każdy wybór jest zachowywany na bieżąco, a przyciski **Back** (wstecz), **Next** (dalej) oraz nazwy kroków pozwalają przechodzić między krokami. W ostatnim kroku kliknij **Finish** (zakończ). Blok pokaże wtedy przegląd: klasę początkową i jej statystyki, z oznaczeniem mocnych i słabej. Kliknij **Edit** (edytuj), aby ponownie przejść przez kreator. Zapisz kartę jak zwykle, aby zachować zmiany.

Wybory **Mocne statystyki** i **Słaba statystyka** zwiększają lub zmniejszają szansę wzrostu wybranych statystyk w każdej grze. Siostrzane drzewko postaci zależy od jej temperamentu w grze, a nie od karty. Zobacz [Game Mode: klasy MRPG](../game/mrpg-classes.md#choose-a-characters-trees).

Znajdująca się pod blokiem sekcja **Roleplay Stats** (Statystyki Roleplay) zawiera opisane wyżej pule i atrybuty. Korzystają z nich czaty Roleplay i gry Legacy. Gra MRPG używa zamiast nich bloku MRPG i nigdy nie tworzy na ich podstawie arkusza.

<a id="game-mode-icon"></a>

### Ikona trybu Game Mode

Obie sekcje **Game stats** mają blok **Game Mode Icon** (ikona trybu Game Mode). Ustawia on obraz na okrągłym tokenie tej postaci lub persony na planszy podczas walki w trybie Game Mode. Mały token obok opcji pokazuje, co pojawi się na planszy.

- **Avatar** (awatar) to opcja domyślna. Używa awatara, a gdy go nie ma, inicjałów.
- **Custom image** (własny obraz) używa obrazu z galerii danej karty. Wybierz jeden z pokazanych tam obrazów albo prześlij nowy, który zostanie dodany do galerii. Zanim z tego skorzystasz, zapisz kartę co najmniej raz.
- **Initials** (inicjały) zawsze pokazuje inicjały, nawet gdy jest awatar.

Ten sam obraz pojawia się dla tej postaci w innych stylach walki. Jeśli usuniesz wybrany obraz z galerii, blok o tym poinformuje. Wybierz inny albo wróć do **Avatar**.

<a id="ruleset-sheets"></a>

### Arkusze zestawów zasad

Po instalacji zestawu zasad Game Mode, na przykład 5e (SRD 5.1), obie sekcje **Game stats** dostają pod opisanymi wyżej sekcjami blok **Ruleset sheets** (arkusze zestawów zasad). Ma on po jednym rozwijanym wpisie na każdy zainstalowany zestaw. Pojawia się też wtedy, gdy karta nadal przechowuje arkusz zestawu, którego już nie masz.

Arkusz to początkowa konfiguracja tej postaci dla danego zestawu zasad. Nowa gra na tym zestawie bierze jego kopię. Zmiany wprowadzone w grze zostają w tej grze i nigdy nie wracają na kartę.

1. Otwórz wpis i kliknij **Add a sheet** (dodaj arkusz). Dostaniesz pusty arkusz, w którym każda wartość ma ustawienie domyślne zestawu zasad.
2. Wypełnij go. Układ pochodzi z zestawu zasad: wartości cech z ich modyfikatorami, pola pogrupowane w sekcje, listy takie jak ataki i zaklęcia oraz umiejętności i rzuty obronne z poziomem wyszkolenia i dodatkową premią. Wartości obliczane, na przykład premia biegłości albo pasywna Percepcja, aktualizują się podczas pisania i nie da się ich edytować.
3. Zapisz postać albo personę jak zwykle.

Możesz też poprosić asystentkę Professor Mari o wypełnienie albo zmianę arkusza, na przykład "ustaw postaci Rook wartość Brawn na 2 i dodaj łom do ekwipunku postaci Rook". Asystentka zapisuje tylko arkusz tego zestawu zasad, utrzymuje każdą wartość w granicach zestawu i pokazuje zmianę na karcie zmiany.

Niektóre zestawy zasad zawierają gotowe zaklęcia, ataki i zdolności. Listy, które wypełniają, mają przycisk **Add from catalog** (dodaj z katalogu), który otwiera okno wyboru z wyszukiwaniem. Dodane w ten sposób wiersze są kopiami, które da się edytować jak każde inne.

- Niektóre komórki są wypełniane przez zestaw zasad, na przykład liczba użyć zależna od wartości cechy albo zasób klasy rosnący wraz z poziomem. Widać je, ale nie da się w nich pisać. Mają dopisek "Set by the ruleset" i są wyliczane od nowa przy każdej edycji arkusza.
- Gdy zestaw zasad zmieni tekst wiersza po jego dodaniu, linia pod listą podaje, ile wierszy ma nowszy tekst, i pokazuje przycisk **Review** (przejrzyj). Przegląd pokazuje każdy wiersz z twoim tekstem obok tekstu zestawu zasad oraz pole wyboru przy każdym wierszu. **Update selected** (aktualizuj wybrane) zapisuje tylko zaznaczone wiersze. Porównywany jest tylko tekst. Liczby, przełączniki i wszystko, co wpisano w innej kolumnie, pozostają nietknięte.

Arkusz zestawu zasad, którego nie masz zainstalowanego, zostaje zachowany. Wyświetla się jako jeden wiersz z przyciskiem **Remove** (usuń) i nigdy nie trafia do AI. Po zainstalowaniu tego zestawu znów da się go edytować. Jest dołączany przy eksporcie karty. Arkusz zainstalowanego zestawu zasad, którego ta wersja aplikacji nie potrafi odczytać, na przykład zapisany przez nowszą wersję, również zostaje zachowany bez zmian. Jego wpis oferuje tylko **Remove this sheet** (usuń ten arkusz), więc nowy arkusz nigdy go przypadkiem nie nadpisze. Każdy arkusz może mieć najwyżej 64 KB.

Arkusze zestawów zasad są niezależne od **Enable Roleplay Stats** (Włącz Statystyki Roleplay). Gra na własnych zasadach aplikacji Marinara Engine je pomija. Gra na zestawie zasad używa do testów arkusza zamiast opisanych wyżej atrybutów (Attributes).

<a id="how-agents-update-your-stats"></a>

## Jak agenci aktualizują statystyki

Sekcja **Game stats** ustawia stan początkowy czatu. Agenci aktualizują tylko wartości należące do trackerów.

| Wartość | Kto ją zmienia |
| --- | --- |
| **Pools** postaci, takie jak HP | Agent **Character Tracker**, na podstawie walki, leczenia i wydarzeń fabularnych. Nie śledzi persony gracza. |
| **Persona Status Bars** | Agent **Persona Stats**, po każdej wiadomości. |
| **Pools** persony, takie jak HP | Agent **Persona Stats**, gdy w **Persona fields** (polach persony) włączone jest **RPG pools** (pule RPG). Każdy czat zaczyna od podanych tu wartości. |
| **Tracker Custom Fields** | W przypadku postaci agent **Character Tracker**. W przypadku twojej persony agent **Persona Stats**, gdy w **Persona fields** włączone jest **Custom fields**. |
| **Roleplay Stats** (Statystyki Roleplay), takie jak STR i DEX | Żaden agent. Są wysyłane razem z kartą na potrzeby walki i trybu Game Mode oraz opcjonalnych rzutów w trybie Roleplay lub Game Mode. |

Jeśli nie włączysz odpowiedniego agenta, wartości należące do trackerów pozostają na ustawionych przez ciebie wartościach domyślnych. Sama sekcja **Game stats** niczego nie aktualizuje w trakcie gry. Sposób włączania tych agentów opisuje przewodnik [Agenci do pobrania: przegląd pakietów](../agents/built-in-agents.md).

## Jak statystyki wyglądają na pasku HUD

Włączone statystyki pojawiają się w trakcie czatu na pasku HUD. Pasek HUD to niewielki panel z bieżącymi wartościami. Paski są wyświetlane jako gradienty z kolorami przypisanymi do poziomów. Pasek stanu pokazuje też etykietę bieżącego [zakresu](#say-what-a-status-bar-means), a jeśli jego minimum nie wynosi 0, także oba końce. Jak przenieść albo ukryć pasek HUD, opisuje przewodnik [Pasek HUD i trackery](../roleplay/hud-and-trackers.md).

## Powiązane przewodniki

- [Tworzenie i edycja postaci](creating-and-editing-characters.md)
- [Persony](personas.md)
- [Pasek HUD i trackery](../roleplay/hud-and-trackers.md)
- [Agenci do pobrania: przegląd pakietów](../agents/built-in-agents.md)
