# Pasek HUD i trackery w trybie Roleplay

Pasek HUD (heads-up display) pokazuje na żywo szczegóły opowieści w czacie Roleplay: godzinę, pogodę, obecne postacie, twoje statystyki, przedmioty i zadania. Każdą wartość możesz poprawić ręcznie, zablokować, żeby AI przestała ją zmieniać, i na żądanie ponownie uruchomić tracker.

Wartości pochodzą od agentów śledzących, czyli trackerów. Agent to pomocnik, który działa obok odpowiedzi. Agent śledzący obserwuje opowieść i po każdej wiadomości aktualizuje jedną część paska HUD. Widget pojawia się tylko wtedy, gdy w danym czacie jest włączony jego agent albo [własny agent](../agents/custom-agents.md), który aktualizuje ten sam tracker.

## Włącz pasek HUD

Zanim zaczniesz: zainstaluj wybranych agentów śledzących, takich jak **World State**, z sekcji **Agenci → Agent Organizer**.

1. Otwórz **Chat Settings** (ustawienia czatu) przyciskiem z suwakami w czacie.
2. Przejdź do **Agents** (agenci) i włącz **Enable Agents** (włączenie agentów).
3. Dodaj agentów z list pod przełącznikiem. Do podstawowego paska HUD dodaj najpierw **World State**. Po więcej dodaj **Persona Stats**, **Character Tracker** albo **Quest Tracker**.
4. Wyślij wiadomość.

Po odpowiedzi pojawia się tracker. Na telefonie widzisz przycisk **World State**. Na komputerze widzisz **Tracker Panel** (panel trackerów) albo okno **Trackers** (opis niżej). Tabela widgetów pokazuje, który agent zasila który widget.

Jeśli to nie zadziałało: gdy żaden agent śledzący nie jest włączony, pasek HUD nie pokazuje widgetów. Sprawdź, czy **Enable Agents** jest włączone.

## Gdzie pojawia się pasek HUD

Na telefonie trackery to ruchome przyciski **World State** i **Player & Tracker**. Dotknij jednego z nich, żeby otworzyć jego panel, a **X**, żeby go zamknąć. Gdy World State ma już szczegóły, jego przycisk pokazuje mały baner z lokalizacją, dniem, godziną, pogodą i temperaturą. Oba przyciski możesz przeciągnąć w dowolne miejsce, a czat zapamięta, gdzie je ustawisz. Wygląd przycisków zależy od ustawienia **Chat widget style** (styl widgetów czatu) w **Settings → Appearance → App Style** (ustawienia, wygląd, styl aplikacji). Jeśli nie chcesz, żeby przycisk World State unosił się nad czatem, włącz **World State in the top bar** (stan świata na górnym pasku) na karcie **Tracker Panel** w **Settings → Appearance → Tracker Panel**. Przycisk pojawi się na górnym pasku i nie będzie można go przeciągnąć.

Na komputerze te same trackery pojawiają się w jednym z dwóch miejsc:

- **Tracker Panel**: panel boczny obok wiadomości. Domyślnie jest włączony. Włącza go i wyłącza przycisk z kostką na pasku tytułu **Chat Settings**.
- Okno **Trackers**: ruchome okno, w którym są trackery, gdy Tracker Panel jest wyłączony.

Naraz korzystasz tylko z jednego z nich. Zobacz [Panel **Tracker Panel**](#the-tracker-panel) i [Okno Trackers](#the-trackers-window).

<a id="the-hud-widgets"></a>

## Widgety paska HUD

| Widget | Wymagany agent | Co pokazuje |
| --- | --- | --- |
| **World State** | World State | Miejsce, datę, godzinę, pogodę, temperaturę i własne pola świata |
| **Persona Stats** | Persona Stats | Paski stanu persony i wiersz stanu, a po włączeniu także pule RPG, strój i pola niestandardowe |
| **Present Characters** | Character Tracker | Kto jest w scenie, wraz z nastrojem, wyglądem i własnymi polami |
| **Inventory** | Inventory Tracker | Osobne listy walut, założonego wyposażenia i noszonych przedmiotów |
| **Active Quests** | Quest Tracker | Bieżący cel |
| **Custom** | Custom Tracker | Własne nazwane pola, na przykład liczniki albo walutę |

Widget **Inventory** sortuje wpisy w trzy grupy – **Currencies** (waluty), **Equipped** (założone) i **Inventory** (ekwipunek) – i nigdy nie pokazuje założonego wyposażenia dwa razy.

Każdy wpis pojawia się jako mała zaokrąglona etykietka. Liczba sztuk, na przykład `×4`, jest widoczna tylko wtedy, gdy przekracza jeden. Aby zmienić liczbę sztuk wpisu, który ma tylko jedną, włącz tryb dodawania albo tryb blokady: oba pokazują pole liczby przy każdym wpisie. Tryb dodawania włącza przycisk **+** ukryty pod ikoną suwaków w nagłówku Tracker Panel. [Tryb blokady](#lock-mode) opisuje sekcja niżej.

[Własny agent](../agents/custom-agents.md#what-a-tracker-agent-may-return) może włączyć widget bez agenta z tabeli. O tym, który to widget, decyduje jego **Result Type** (typ wyniku). **Game State** włącza **World State**. **Persona Stats**, **Character Tracker**, **Inventory Tracker** i **Custom Tracker** włączają widget agenta o tej samej nazwie.

Sekcja zwinięta w oknie Trackers pokazuje mały podgląd: **Inventory** liczbę wpisów, a **Custom** swoje pola, po jednym naraz.

## Zmień wartość trackera

Każde pole można edytować, więc wartość źle ustawioną przez AI da się poprawić. Zmiana zapisuje się od razu. Kolejna odpowiedź wychodzi od poprawionej wartości, także wtedy, gdy ponownie generujesz poprawioną odpowiedź albo tworzysz jej nowy swipe.

1. Otwórz tracker: na telefonie dotknij jego przycisku, a na komputerze otwórz jego sekcję w Tracker Panel albo w oknie Trackers.
2. Kliknij wartość i wpisz nową. Na telefonie dotknij wartości dwa razy w **Player & Tracker**.
3. Przy długim tekście kliknij **Expand editor** (rozwinięcie edytora, dwie strzałki nad polem), żeby pisać w dużym edytorze. Na telefonie wypełnia on cały ekran. Zamknij go, żeby zapisać tekst.

**Expand editor** pojawia się podczas edycji tekstu, takiego jak **Look**, **Outfit**, **Thinks**, wartość świata, własne pole albo zadanie. Gdy pole ma tylko jeden wiersz, tekst z podziałami wierszy od razu otwiera się w dużym edytorze. Jeśli odpowiedź zmieni pole, gdy edytor jest otwarty, po zamknięciu zostaje tekst wpisany przez ciebie, a jeśli nic nie zostało wpisane, tekst z odpowiedzi. Gdy odpowiedź przeformułuje albo usunie cel zadania, który edytujesz, edytor zamyka się bez zapisywania. Tracker wydzielony do osobnego okna przeglądarki nie ma przycisku **Expand editor**.

- **World State**: pola **Location**, **Date**, **Time**, **Weather**, **Temperature** oraz własne pola świata. Aby wybrać datę z kalendarza, kliknij ikonę kalendarza obok niej, wybierz dzień i kliknij **Set date** (Ustaw datę). Marinara zapisuje datę po angielsku razem z dniem tygodnia, na przykład "Wednesday, October 14, 2026".
- **Persona Stats**: linia **Status** oraz nazwane paski z wartością bieżącą i maksymalną. Paski da się dodawać i usuwać. Pasek, który ma [zakresy na karcie persony](../characters/colors-and-stats.md#say-what-a-status-bar-means), pokazuje też nazwę bieżącego zakresu. Pasek z własnym minimum pokazuje oba końce, a jego wartość zostaje między nimi. Po włączeniu odpowiednich opcji **Persona fields** (pola persony) w agencie pod paskami pojawią się wiersz **Outfit** (strój), pola niestandardowe oraz pule RPG, takie jak HP i MP. Edytuj i blokuj je tak samo jak paski. Pule pochodzą z karty persony, a nazwy pól niestandardowych z ustawień agenta.
- **Present Characters**: dodawanie i usuwanie postaci. Każdej z nich da się zmienić emoji, imię, pola **Mood**, **Look**, **Outfit**, **Thinks** (prywatne myśli) i własne pola. Do każdej postaci można wgrać awatar. W Tracker Panel i w oknie Trackers przycisk z ikoną Sparkles włącza i wyłącza automatyczne awatary.
- **Inventory**: dodawanie i usuwanie wpisów w grupach **Currencies**, **Equipped** i **Inventory** oraz zmiana nazw i liczby sztuk. Aby przenieść przedmiot do innej grupy, usuń go i dodaj w tamtej grupie.
- **Active Quests**: dodawanie i usuwanie zadań. Każde zadanie ma cele z polami wyboru.
- **Custom**: dodawanie, usuwanie i zmiana pól z nazwą i wartością.

Aby poprawić wiele wartości naraz, skorzystaj z edytora [State Editor](#the-state-editor).

<a id="lock-mode"></a>

## Tryb blokady

Agenci śledzący nadpisują wartości na pasku HUD po każdej turze. Tryb blokady pozwala chronić wartość. Kolejne automatyczne uruchomienie nie zmienia zablokowanego pola. Korzystaj z trybu blokady, gdy AI wciąż zmienia jakąś wartość na błędną.

1. Otwórz tracker.
2. Kliknij przełącznik kłódki przy górnej krawędzi trackera (podpowiedź **Enter lock mode**). W Tracker Panel jest on ukryty pod ikoną suwaków w nagłówku. Obok każdej edytowalnej wartości pojawia się mały przycisk kłódki.
3. Kliknij przycisk kłódki przy wartości (podpowiedź **Lock field**). Zablokowane pola są oznaczone.

Aby odblokować, kliknij ten sam przycisk ponownie (podpowiedź **Unlock field**). Aby wyjść z trybu blokady, kliknij ponownie górny przełącznik (podpowiedź **Exit lock mode**). Tryb blokady obejmuje cały pasek HUD, więc włączenie go w jednym trackerze pokazuje przyciski kłódki wszędzie.

Blokady dotyczą też [własnych agentów](../agents/custom-agents.md#what-a-tracker-agent-may-return), którzy edytują trackery.

Tracker może już wymieniać kogoś jako postać poboczną. Jeśli potem dodasz do czatu kartę tej postaci, następne uruchomienie trackera powiąże jej wpis z tą kartą i zachowa blokady i ukryte pola wpisu. Karta zachowa własny portret. Krótsza nazwa zostanie powiązana z kartą, jeśli jest w niej wymieniona w polu **Other names**. Tracker nadal pokazuje nazwę używaną w historii.

## Ponownie uruchom tracker

Aby zaktualizować tracker od razu, bez czekania na kolejną wiadomość, kliknij przycisk z okrągłą strzałką w jego wnętrzu. Uruchamia on ponownie tylko ten tracker dla ostatniej tury. Podpowiedź wymienia nazwę trackera, na przykład **Re-run world state tracker only**. Tracker, który aktualizuje tylko własny agent, nie ma tego przycisku.

Aby tracker uruchamiał się tylko na twoje żądanie, otwórz **Chat Settings → Agents → Trackers Control** (ustawienia czatu, agenci, sterowanie trackerami) i włącz ten tracker w sekcji **Individual tracker schedule** (harmonogram poszczególnych trackerów). Ręczny tracker nie uruchamia się po każdej odpowiedzi.

Gdy przynajmniej jeden tracker działa ręcznie, pojawia się przycisk odświeżania: na telefonie u góry czatu, a na komputerze obok tytułu okna Trackers. Kliknij go, żeby uruchomić ręczne trackery dla bieżącej tury.

W **Agent activity** (aktywność agentów) uruchomisz ponownie wszystkie trackery, ponowisz działanie agentów, którym się nie udało, i użyjesz **Clear Trackers** (wyczyszczenie trackerów). Zobacz [Agent activity](getting-started.md#agent-activity).

> **Ostrzeżenie:** **Clear Trackers** kasuje cały śledzony stan świata w czacie i nie da się tego cofnąć.

<a id="fill-in-trackers-from-earlier-messages"></a>

## Uzupełnij trackery z wcześniejszych wiadomości

Trackery czytają tylko najnowsze wiadomości. Jeśli włączysz tracker w długim czacie albo dodasz pasek lub własne pole, użyj **Backfill Trackers** (uzupełnienie trackerów), żeby tracker przeczytał wiadomości, które go ominęły.

Zanim zaczniesz: włącz trackery w tym czacie. Uzupełnianie wysyła do modelu wiele żądań, więc najpierw sprawdź liczbę podaną w oknie.

1. Otwórz [Agent activity](getting-started.md#agent-activity) i kliknij **Backfill Trackers** pod przyciskiem **Re-run Trackers** (ponowne uruchomienie trackerów).
2. W sekcji **Trackers** odznacz każdy tracker, który nie ma się uruchomić.
3. W sekcji **Messages** (wiadomości) wybierz **Whole chat** (cały czat) albo **Last messages** (ostatnie wiadomości) i podaj liczbę. Cały czat zaczyna się od wiadomości oznaczonej przez **Mark as new start** (oznacz jako nowy początek), jeśli taka jest. Wiadomości ukryte przed AI są pomijane.
4. Ustaw **Messages per step** (wiadomości na krok). Tyle wiadomości trackery czytają naraz, od najstarszych do najnowszych.
5. Sprawdź wiersz na dole, na przykład "12 steps, about 12 requests." (12 kroków, około 12 żądań), i kliknij **Start Backfill** (rozpocznij uzupełnianie).

Okno pokazuje, które wiadomości czytają trackery. Możesz je zamknąć i dalej czytać czat, ale do końca uzupełniania nie wyślesz wiadomości. Żeby znów je zobaczyć, kliknij **Show Backfill Progress** (pokaż postęp) w Agent activity. Na koniec pojawi się komunikat, a trackery pokażą nowe wartości, zapisane przy najnowszej odpowiedzi.

- **Keep values that are already filled in** (zachowaj wartości, które już są wpisane; domyślnie włączone): uzupełnia tylko to, co jest puste albo nadal ma wartość początkową. Wyłącz tę opcję, żeby zastąpić obecne wartości. [Zablokowane pola](#lock-mode) w obu przypadkach zachowują swoją wartość.
- **Messages per step**: od 5 do 100, domyślnie 20. Mniej wiadomości na krok pozwala wychwycić więcej szczegółów i mieści się w modelach z małym oknem kontekstu (ilością tekstu, którą model czyta naraz). Więcej wiadomości na krok oznacza mniej żądań.

Przed końcem nic nie jest zapisywane. Jeśli klikniesz **Stop** (zatrzymaj), zamkniesz aplikację Marinara albo jeden krok nie uda się dwa razy, trackery zostaną takie, jakie były.

Jeśli się nie udało: komunikat o błędzie podaje wiadomości, których trackery nie mogły przeczytać. Zacznij od nowa z mniejszą liczbą **Messages per step** albo użyj dla agentów śledzących modelu z większym oknem kontekstu.

<a id="the-trackers-window"></a>

## Okno Trackers

Na komputerze trackery pojawiają się w oknie **Trackers**, gdy Tracker Panel jest wyłączony. Jeśli obok wiadomości jest miejsce, okno otwiera się po lewej stronie. W przeciwnym razie zaczyna jako mały przycisk **Trackers** w lewym górnym rogu czatu. Kliknij przycisk, żeby otworzyć okno. Czat z zapisanym układem zachowuje twoje rozmieszczenie.

Okno przesuwasz za pasek tytułu, a jego rozmiar zmieniasz za krawędzie. W prawym górnym rogu ma przyciski:

- **Pin** (przypięcie): utrzymuje okno otwarte po kliknięciu w innym miejscu. Okno jest początkowo przypięte.
- **Lock** (blokada): blokuje przesuwanie i zmianę rozmiaru okna i nie pozwala przeciągać jego przycisku. Przycisk nadal otwiera okno.
- **Close** (zamknięcie): zwija okno do ruchomego przycisku **Trackers**.

**Reset View** (przywrócenie widoku) w Chat Settings usuwa zapisane rozmieszczenie. Marinara pokazuje wtedy okno albo przycisk, zależnie od dostępnego miejsca.

Każdy tracker ma własną zwijaną sekcję. Kliknij jej nagłówek, żeby zwinąć ją do małego podglądu, i kliknij ponownie, żeby ją otworzyć. Marinara zapamiętuje, które sekcje są zwinięte.

Aby dać jednemu trackerowi własne okno, kliknij przycisk wydzielania obok jego strzałki albo przeciągnij jego tytuł poza okno Trackers. Nowe okno nie jest początkowo przypięte. Przypnij je, żeby pozostało otwarte. **X** zwija je do małego przycisku z ikoną trackera. **World State** zwija się natomiast do banera z tą samą lokalizacją, datą, godziną, pogodą i temperaturą co na telefonie, więc możesz przeciągnąć go w dowolne miejsce, na przykład na środek górnej krawędzi czatu. Najedź kursorem na ikonę na banerze, żeby zobaczyć jej wartość. Aby przywrócić tracker, kliknij **Put back in Trackers** (zakrzywiona strzałka tuż po lewej od **X**) albo przeciągnij go na okno Trackers. Każdy czat zapamiętuje, które trackery wydzielono i gdzie je umieszczono.

<a id="the-tracker-panel"></a>

## Panel **Tracker Panel**

**Tracker Panel** to większy panel boczny z tymi samymi danymi. Pokazuje też portrety i myśli postaci.

1. Otwórz **Chat Settings**.
2. Kliknij przycisk **Tracker Panel** (kostka) na jego pasku tytułu, obok przypięcia i kłódki. Przycisk pozostaje wyróżniony, dopóki panel jest włączony.
3. Kliknij go ponownie, żeby ukryć panel. Na komputerze trackery pojawią się wtedy w oknie Trackers.

Na komputerze panel mieści się obok wiadomości, maksymalnie do szerokości ustawionej w **Desktop size** (rozmiar na komputerze). Gdy okno jest za wąskie na jedno i drugie, na przykład przy otwartym pasku bocznym czatów, wiadomości i pole wiadomości nieco się zwężają. Na telefonie lub tablecie włączenie panelu dodaje przycisk Tracker Panel, który można przeciągać. Dotknij go, żeby otworzyć panel, i dotknij ponownie, żeby go zamknąć. Gdy panel lub inny ekran zasłania czat, ruchome przyciski czatu są ukryte i wracają potem na te same miejsca.

### Dostosuj pola trackerów

Kliknij ikonę suwaków (**Open tracker settings**) w nagłówku panelu. Jej przyciski zmieniają strukturę trackera:

- **+** włącza tryb dodawania. W sekcji World pojawia się **Add world field** (dodanie pola świata), a na karcie każdej obecnej postaci – **Add custom field** (dodanie własnego pola). Nazwy pól pozostają widoczne w trybie normalnym.
- Ikona kosza włącza tryb usuwania, w którym usuwasz własne pola świata lub postaci. Usunięcie pola usuwa też jego blokady.
- Ikona kłódki włącza tryb blokady. Własne pola blokują się tak samo jak wbudowane.
- Ikona przekreślonego oka włącza tryb ukrywania. Wybierz **Mood**, **Look**, **Outfit** albo **Thoughts** na karcie postaci. Ukryte pole znika z Tracker Panel i z paska HUD, zostaje wyczyszczone i pozostaje zablokowane, więc agenci go nie uzupełniają. Włącz tryb ukrywania ponownie, żeby pokazać je jako puste pole. Aby tracker przestał zapisywać pole dla wszystkich postaci na wszystkich czatach, wyłącz je w sekcji **Character fields** (pola postaci) w ustawieniach agenta [Character Tracker](../agents/built-in-agents.md#character-tracker).

Agenci aktualizują wartości twoich własnych pól. Agent może też usunąć pole świata albo pole **Custom Tracker**, gdy poda jego nazwę w `removed` w swojej odpowiedzi. Aby zachować pole, [zablokuj je](#lock-mode).

<a id="bring-card-changes-into-a-chat"></a>

### Przenieś zmiany z karty do czatu

Czat ma własne paski i własne pola. Gdy dodasz coś do karty albo zmienisz maksimum lub kolor paska, rozpoczęty już czat zostaje taki, jaki był. **Sync from card** (synchronizuj z kartą) go aktualizuje i niczego nie wysyła do modelu.

1. Kliknij ikonę suwaków (**Open tracker settings**) w nagłówku Tracker Panel.
2. Kliknij przycisk z kartą (**Sync from card**). Komunikat wymienia, co dodano lub zaktualizowano.

[State Editor](#the-state-editor) ma ten sam przycisk. Widać go tylko wtedy, gdy w czacie włączony jest agent **Persona Stats** lub **Character Tracker**.

- **Paski persony**: dodaje paski, których czat nie ma, a pozostałym nadaje maksimum i kolor z karty. Wartość powyżej nowego maksimum spada do niego, a wartość poniżej nowego minimum do niego rośnie. Zablokowana wartość lub zablokowane maksimum się nie zmienia.
- **Własne pola persony**: dodaje brakujące pola z karty i z ustawień agenta **Persona Stats**.
- **Postacie w scenie**: dodaje własne pola, które są na ich karcie, a których im brakuje.

Bieżące wartości zostają, podobnie jak paski i pola, które ma tylko czat.

### Utwórz nowy portret

Na dużej karcie postaci da się utworzyć nowy portret, gdy agent Character Tracker ma połączenie do obrazów. Na kompaktowej karcie kliknij **Feature character card** (wyróżnienie karty postaci), żeby otworzyć dużą kartę. Okno Trackers zawsze pokazuje duże karty. Najedź na portret i kliknij przycisk z ikoną oka, żeby utworzyć portret na podstawie pola **Look**, albo przycisk z ikoną koszuli, żeby utworzyć go na podstawie pól **Look** i **Outfit**. Przycisk z ikoną koszuli pojawia się tylko wtedy, gdy postać ma strój. W przypadku kart postaci zapisuje to portret tylko dla bieżącej sceny i nie zastępuje awatara samej karty, a żeby wrócić do portretu z karty, kliknij **Revert to card portrait** (powrót do portretu z karty) w prawym górnym rogu. Stary portret zostaje, dopóki nowy nie będzie gotowy; jeśli tworzenie się nie powiedzie, zostaje stary portret. Postacie pokazywane w danej chwili ze sprite'em wyrazu twarzy ukrywają te przyciski, dopóki ustawienie **Use expression sprites for tracker portraits** jest włączone i istnieje pasujący sprite.

Włącz **Rewrite portrait prompts with AI** (przepisywanie promptów portretów przez AI) w ustawieniach agenta Character Tracker, żeby model agenta Illustrator łączył pola **Look** i **Mood** oraz górną część stroju z pola **Outfit** w jeden prompt portretu. Jeśli chcesz dostosować instrukcje tego przepisywania, możesz edytować pole promptu.

### Wybierz obraz samodzielnie

Przydaje się to, gdy masz już obraz postaci, na przykład przy jej wpisie w lorebooku.

1. Kliknij okrągły obraz postaci na kompaktowej karcie albo przycisk wgrywania w prawym dolnym rogu portretu na dużej karcie.
2. Wybierz, skąd ma pochodzić obraz:
   - **Lorebook** pokazuje obrazy przy wpisach w lorebookach, których używa ten czat. Wpisy nazwane tak jak postać są na początku.
   - **Gallery** (galeria) pokazuje własne obrazy czatu oraz galerie i sprite'y jego postaci i persony.
   - **Upload from this device** (wgrywanie z tego urządzenia) otwiera twoje pliki.
3. Kliknij obraz. Zastąpi on obraz postaci w trackerze.

Marinara zapisuje kopię, więc oryginał można później usunąć. W przypadku kart postaci ten obraz dotyczy tylko bieżącej sceny, a **Revert to card portrait** przywraca portret z karty.

Dopóki postać jest pokazywana ze sprite'em wyrazu twarzy, duża karta nie ma przycisku wgrywania i nie pokazuje wybranego obrazu. Wyłącz **Use expression sprites for tracker portraits**, żeby go tam zobaczyć.

### Ustawienia Tracker Panel

Otwórz **Settings → Appearance → Tracker Panel** (ustawienia, wygląd, panel trackerów).

| Ustawienie | Co robi |
| --- | --- |
| **Tracker Panel** | Włącza i wyłącza panel, tak jak przycisk z kostką. Domyślnie włączony. Po włączeniu etykieta brzmi "Shown in the Roleplay HUD". |
| **Dock Tracker Panel to edge** (zadokowanie Tracker Panel przy krawędzi) | Umieszcza panel przy krawędzi ekranu i odsuwa od niego pobliskie kontrolki czatu. |
| **Use expression sprites for tracker portraits** (sprite'y wyrazów twarzy jako portrety trackerów) | Używa aktualnego sprite'a wyrazu twarzy postaci zamiast zwykłego awatara, o ile taki istnieje. Zobacz [Sprite'y postaci](../characters/sprites.md). |
| **Panel background** (tło panelu) | Kolor lub gradient panelu. |
| **Desktop size** | Szerokość panelu: **Compact**, **Standard** albo **Expanded**. |
| **Thought display mode** (sposób wyświetlania myśli) | **Docked** otwiera myśli wewnątrz karty postaci. **Floating** otwiera je jako dymek obok portretu. |
| **Always show Docked thoughts** (zawsze widoczne zadokowane myśli) | Przy ustawieniu **Docked** myśl każdej wyróżnionej postaci pozostaje widoczna, zamiast chować się pod przyciskiem. |
| **Stat display mode** (sposób wyświetlania statystyk) | Pokazuje statystyki jako paski albo okrągłe wskaźniki. |
| **Temperature unit** (jednostka temperatury) | **°C** (domyślnie) albo **°F**. Zmienia się tylko sposób wyświetlania, a nie zapisana wartość. |

<a id="the-state-editor"></a>

## State Editor

**State Editor** pokazuje wszystkie wartości trackerów z bieżącej tury w jednym oknie, więc możesz znaleźć wartość i ją poprawić bez otwierania każdego trackera z osobna. Działa także na telefonie.

Możesz go otworzyć z każdego z tych miejsc:

- Ikona suwaków (**Open tracker settings**) w nagłówku Tracker Panel, a potem przycisk **{ }** (**Open in State Editor**).
- Przycisk **{ }** na pasku tytułu okna **Trackers** albo wydzielonego trackera.
- Na telefonie przycisk **{ }** w panelach **World State** i **Player & Tracker**.
- Link **Open in State Editor** pod nagłówkiem **Tracker Data** w **Agent Suite**.

Edytor otwiera się na sekcji trackera, z którego go otwarto. Na przykład World State otwiera go na sekcji **Scene**.

- **Linia tury**: wiersz pod polem wyszukiwania. Podaje wiadomość i swipe, które edytujesz, na przykład "Editing message #12 · swipe 2 of 3". **Latest** (najnowsza) oznacza najnowszą turę. Każdy swipe ma własny stan, więc żeby edytować inny, najpierw przełącz swipe'a.
- **Sekcje**: **Scene**, **Present Characters**, **Persona Stats**, **Inventory Tracker**, **Custom Tracker Fields** i **Active Quests**. Na telefonie są chipami nad edytorem. Kropka oznacza sekcję ze zmianami. **Persona Stats** pokazuje też pola wyłączone w ustawieniach agenta.
- **Sync from card**: przenosi nowe paski i własne pola z kart do tej tury. Zobacz [Przenieś zmiany z karty do czatu](#bring-card-changes-into-a-chat).
- **Wyszukiwanie**: wpisz klucz lub wartość, na przykład `mood`. Kliknij wynik, aby od razu do niego przejść.
- **Fields** (pola): każda sekcja otwiera się jako **Fields**, z polami na tekst, liczby i wartości włącz/wyłącz.
- **No value** (brak wartości): puste pole pokazuje wybór między **Text** (tekst), **Number** (liczba) i **On/off** (włącz/wyłącz).
- **Add item** (dodanie elementu): dodaje wpis, kopiując ten powyżej.
- **Add** (dodaj): dodaje nazwane pole do sekcji, do pustej karty albo do własnych pól postaci.
- **×**: usuwa wpis albo czyści wartość.
- **JSON**: edycja surowych danych. **Format** (formatuj) porządkuje dane. Sekcji z błędnym kodem JSON nie da się zapisać, dopóki go nie naprawisz.
- **Revert** (cofnij): cofa twoje zmiany w jednej sekcji.

Nie możesz tu dodawać nowych kart postaci ani zadań, bo tworzy je opowieść. Możesz natomiast edytować listy w ich wnętrzu, na przykład statystyki postaci.

Aby zapisać:

1. Kliknij **Review changes** (przejrzyj zmiany), żeby zobaczyć każdą zmianę linia po linii.
2. Kliknij **Save changes** (zapisz zmiany). Wszystkie sekcje zapisują się naraz w turze, którą edytujesz.

Dopóki nie zapiszesz, zmiany zostają w oknie. Jeśli zamkniesz okno, Marinara zapyta, zanim je odrzuci.

Jeśli to nie zadziałało: gdy historia posunęła się naprzód podczas edycji, edytor nie nadpisze nowych wartości. Po nowej odpowiedzi lub swipe'ie albo aktualizacji trackera w zmienianej przez ciebie sekcji zapis zostaje odrzucony i pojawia się przycisk **Reload** (wczytaj ponownie). **Reload** pokazuje najnowszy stan i odrzuca twoje szkice.

## Powiązane przewodniki

- [Agenci do pobrania: przegląd pakietów](../agents/built-in-agents.md)
- [Agenci: pomocnicy AI w czatach](../agents/agents-overview.md)
- [Kolory postaci i Statystyki Roleplay](../characters/colors-and-stats.md): sekcja **Game stats** (statystyki gry) ustawia paski i atrybuty, z którymi startuje persona lub postać.
- [Tryb Roleplay: pierwsze kroki](getting-started.md)
- [Game Mode: widgety HUD](../game/hud-widgets.md)
