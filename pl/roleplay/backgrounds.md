# Tła w trybie Roleplay

Czat w trybie Roleplay pokazuje za wiadomościami obraz na całą scenę. Możesz pozwolić, żeby agent **Background** dobierał go po każdej odpowiedzi, utworzyć nowy obraz ręcznie albo przypiąć jeden obraz do konkretnego czatu. Gdy obraz się zmienia, Marinara płynnie przenika stary obraz w nowy.

Generowanie obrazów nie jest wymagane. Bez konta do generowania obrazów tło jest jednolitym kolorem, a czat działa jako zwykły czat tekstowy.

Przypięte miejsca i miejsca z galerii same przełączają obraz tylko wtedy, gdy Marinara wie, gdzie toczy się historia: z lokalizacji agenta **World State** albo z **World Maps**. Bez obu tych źródeł agent Background nadal widzi tła z galerii po nazwach ich miejsc.

## Ustaw tło dla jednego czatu

Użyj tej opcji, aby za otwartym czatem stale widniał jeden obraz, zamiast zostawiać wybór agentowi. Zmienia to tylko ten czat.

1. Otwórz czat. Potem otwórz **Settings → Appearance** (ustawienia, wygląd) i znajdź sekcję **Backgrounds** (tła).
2. W polu **Chat Background** (tło czatu) wskaż wgrany obraz albo jedno z teł z zasobów gry.

Obraz widać za twoimi wiadomościami. Aby wrócić do domyślnego tła, kliknij **Remove** (usunięcie) obok pola **Chat Background**.

Nie masz jeszcze żadnych obrazów? Najpierw wgraj jakiś. Zobacz [Tła czatu](../appearance/chat-backgrounds.md).

## Pozwól agentowi Background dobierać tło

Agent **Background** to pomocnik, który działa obok odpowiedzi. Po każdej odpowiedzi czyta bieżącą scenę i spośród wszystkich twoich teł wybiera obraz, który pasuje najlepiej. Wybiera wyłącznie istniejące obrazy. Nowe obrazy tworzy automatycznie agent **Illustrator**.

1. Otwórz czat w trybie Roleplay.
2. Otwórz **Chat Settings** (ustawienia czatu) przyciskiem z suwakami w czacie.
3. Otwórz sekcję **Agents** i włącz przełącznik **Enable Agents**.
4. Dodaj agenta **Background**.

Od teraz tło zmienia się samo, w miarę jak fabuła przenosi się między miejscami.

Agent czyta tekst, nie obrazy, więc wybiera według tego, jak nazywa się dany obraz:

- **Obrazy biblioteki** według nazwy pliku i tagów, także w folderach.
- **Tła z galerii** postaci i persony czatu według przypisanych miejsc (np. `dorm kitchen`) i opisu.
- **Przypięte miejsca** w tym czacie według nazw przypiętych obrazów.

Obraz biblioteki z nazwą złożoną tylko z losowych liter i cyfr (np. `70c60b32-6b8c-….jpg`) i bez tagów jest pomijany, bo nic nie określa jego miejsca. Dodaj tag miejsca lub czytelną nazwę, aby można go było wybrać. Jeśli nic z listy nie przedstawia miejsca sceny, agent zachowuje bieżący obraz zamiast zgadywać.

**Ustawienia czatu → Tło** pokazuje pod podglądem powód wyboru bieżącego obrazu. Wiersz znika, gdy wybierzesz obraz samodzielnie.

Jeśli nie działa: przy jednym lub dwóch tłach agent ciągle wybiera te same. Dodaj więcej do biblioteki. Jeśli działa wolno, sprawdź jego połączenie: gdy obsługuje jedno żądanie naraz, czeka na innych agentów, np. Lorebook Keeper.

## Ponowne używanie posiadanych obrazów

Gdy Illustrator sam tworzy tła, a historia przenosi się w nowe miejsce, najpierw szuka tła przypiętego do tego miejsca (zobacz [Przypinanie tła do miejsca](#pin-a-background-to-a-place)). W przypiętym miejscu nie maluje niczego nowego, tylko wersje przypiętego obrazu dopasowane do pogody i pory dnia, jeśli są włączone. W przeciwnym razie szuka w bibliotece teł. Obraz pasuje do miejsca, jeśli jego nazwa pliku albo jeden z tagów o co najmniej dwóch słowach występuje w lokalizacji World State. Na przykład `john-bedroom.png` pasuje do "Smith House, John's bedroom". Wielkość liter, akcenty i "'s" nie mają znaczenia, a bardziej szczegółowa nazwa wygrywa ze zwykłym `bedroom.png`.

Gdy brak lokalizacji World State, nazwa miejsca zapisana przez agenta Illustrator dla nowego tła jest dopasowywana w ten sam sposób. Jeśli obraz pasuje, zostaje wyświetlony i nic nie jest malowane. Tylko miejsce bez dopasowania otrzymuje nowy obraz.

Aby miejsce zachowało swój obraz, nazwij plik od tego miejsca (`kitchen.png` dla "Kitchen"). Tag też działa, jeśli ma co najmniej dwa słowa, na przykład `smith house kitchen`; jednowyrazowe tagi, takie jak `kitchen` lub `night`, są ignorowane, ponieważ zwykle opisują wygląd obrazu.

<a id="weather-versions-of-backgrounds"></a>

## Wersje teł dopasowane do pogody

Po włączeniu tej opcji tło podąża za pogodą w historii. Gdy przy gospodzie zaczyna padać, Illustrator przemalowuje jej tło, dodając deszcz na oknach. We wnętrzach animowany deszcz pada tylko za szybami, nigdy w całym pokoju.

1. Otwórz **Ustawienia czatu → Agenci → Illustrator**.
2. Włącz **Warianty pogodowe teł** (wersje teł dopasowane do pogody).

Potrzebny jest model obrazów, który potrafi zacząć od gotowego obrazu. Większość to potrafi, w tym OpenAI, Gemini, NovelAI i ComfyUI z wejściem obrazu. Przy modelu bez tej możliwości obraz pozostaje bez zmian.

Co się dzieje:

- Każda para obrazu i pogody jest malowana **raz**. Gdy wróci ta sama pogoda albo historia wróci do gospody w deszczu, zapisana wersja pojawi się ponownie bez dodatkowego kosztu.
- Wersja zapisuje się obok oryginału jako `name--wx-rain.png`. Pozostałe rodzaje to `storm`, `snow`, `blizzard`, `hail`, `fog`, `sand`, `ash`, `embers`, `blossom` i `aurora`, a także `clear` dla suchej kopii obrazu utworzonego pierwotnie przy złej pogodzie. Nietypowa pogoda otrzymuje wersję nazwaną słowami z historii: deszcz meteorów to `name--wx-meteor-shower.png`.
- Przy bezchmurnej, słonecznej, pochmurnej, wietrznej i innej łagodnej pogodzie pozostaje zwykły obraz.
- Pogoda jest odczytywana od agenta **World State** albo ze sprawdzenia przez model decyzyjny (poniżej).
- Opcja obejmuje każde tło w bibliotece – wybrane przez ciebie, przez agenta Background lub namalowane przez agenta Illustrator – a także przypięte miejsca i tła z galerii podążające za postacią. Agent **Background** wybiera spośród zwykłych obrazów, a pasująca wersja pogodowa pojawia się, jeśli istnieje.

<a id="windows-where-the-moving-weather-falls"></a>

### Okna: gdzie pada animowany deszcz lub śnieg

Gdy obraz wnętrza po raz pierwszy otrzymuje wersję pogodową, Illustrator pyta też model obrazów, gdzie na obrazie są okna. Zapisuje odpowiedź jako niewielką czarno-białą maskę, wspólną dla wszystkich wersji pogodowych tego pokoju. Animowana pogoda (smugi deszczu, płatki śniegu, płatki kwiatów) jest wtedy rysowana tylko na szybach.

- W pokoju bez okien nie ma animowanej pogody, tylko jej kolorystyka i błyski piorunów.
- Zorza, deszcz meteorów i inne rodzaje pogody bez spadających cząsteczek pozostają nieruchome: widać je na obrazie, ale nic się nad nim nie porusza.
- Maski są przechowywane w `backgrounds/weather-masks` w folderze danych.

<a id="remake-a-weather-picture-or-its-windows"></a>

### Ponowne tworzenie obrazu pogody lub jego okien

Gdy czat pokazuje wersję pogodową, w **Ustawienia czatu → Agenci → Illustrator** pod opcją **Warianty pogodowe teł** pojawia się wiersz nazwany według pogody, na przykład **Ten obraz: rain**:

- **Odtwórz obraz** (utwórz obraz ponownie) maluje tę wersję pogodową od nowa na podstawie zwykłego obrazu.
- **Odtwórz okna** (utwórz okna ponownie) ponownie prosi model obrazów o maskę okien. Użyj tej opcji, gdy deszcz pada na poduszki albo omija okno.
- **Bez animowanych efektów pogody** (bez animowanej pogody) wyłącza maskę dla tego pokoju. Jego wersje pogodowe pokazują tylko kolorystykę pogody i błyskawice. **Odtwórz okna** przywraca maskę.

Jeśli się nie udało: sprawdź, czy World State czatu pokazuje **Pogoda** (albo czy włączone jest sprawdzanie pogody opisane poniżej) i czy agent **Illustrator** jest dodany do czatu z modelem obrazów.

<a id="time-of-day-versions-of-backgrounds"></a>

## Wersje teł dla pór dnia

Po włączeniu tło podąża za zegarem opowieści. Gdy w gospodzie zapada noc, Illustrator przemalowuje jej tło: na zewnątrz ciemne niebo, w środku zapalone lampy i świece. Miejsce, układ i kamera pozostają bez zmian; zmienia się tylko światło.

1. Otwórz **Ustawienia czatu → Agenci → Illustrator**.
2. Włącz **Wersje tła według pory dnia**.

Podobnie jak wersje pogody wymaga to modelu obrazów, który może zacząć od obrazu.

Co się dzieje:

- Są cztery pory: **Świt**, **Dzień**, **Zachód słońca** i **Noc**. Decyduje czas World State: godzina (`7:40 PM`, `21:15`) ma pierwszeństwo, a w jej braku słowa takie jak "zmierzch", "północ" czy "wczesny ranek". Przed 5:00 i od 20:00 jest noc, od 5:00 do 7:00 świt, od 7:00 do 17:00 dzień, a od 17:00 do 20:00 zachód słońca.
- Przyjmuje się, że obraz pokazuje porę, w której go namalowano. Illustrator zapamiętuje ją dla swoich obrazów. Dla pozostałych liczy się słowo w nazwie pliku lub tagu (`tavern-night.png`, `#sunset`); reszta jest uznawana za dzień. Obraz dzienny dostaje więc wersję nocną, a nocny dzienną, nigdy drugą nocną.
- Każda para obrazu i pory jest malowana **raz**, a potem wyświetlana bezpłatnie. Wersje są zapisywane obok oryginału jako `name--tod-night.png` (także `--tod-dawn`, `--tod-day` i `--tod-sunset`).
- Przy włączonych wersjach pogody jeden obraz obejmuje oba warunki: deszcz nocą to `name--wx-rain--tod-night.png`, namalowany raz z podstawowego obrazu. Gdy zmienia się tylko pogoda, pora zostaje, i odwrotnie.
- Czas jest sprawdzany po każdej odpowiedzi, nie tylko przy uruchomieniu Illustrator. Obraz nocny pojawia się więc, gdy zegar World State osiągnie noc. Dotyczy to tylko czasu: nowe miejsce nadal czeka na uruchomienie Illustrator lub kontrolę miejsca poniżej.
- Nakładane zabarwienie nieba, słońce, księżyc i gwiazdy są mniej widoczne na wersji pory dnia, bo obraz ma już własne niebo.
- Bez czasu World State porę może ustalić kontrola modelu decyzyjnego (poniżej).

Gdy czat pokazuje wersję pory dnia, pojawia się ten sam wiersz co przy obrazach pogody, np. **Ten obraz: Noc**, z **Odtwórz obraz**.

W oknie wyboru **Tła** wersje są zebrane pod oryginalnym obrazem, a jego karta pokazuje ich liczbę. Naciśnij **Wersje** obok liczby teł, aby każda wersja pojawiła się jako osobna karta.

<a id="check-every-reply-with-a-decision-model"></a>

## Sprawdzanie każdej odpowiedzi przez model decyzyjny

Illustrator zwykle sprawdza scenę tylko w swoim interwale uruchamiania, więc nowe miejsce może czekać na tło przez kilka odpowiedzi. [Model decyzyjny](../connections/decision-models.md), czyli mały model odpowiadający tak lub nie, może zamiast tego sprawdzać każdą odpowiedź.

Zanim zaczniesz: wybierz model decyzyjny w **Połączenia** i włącz **Generuj tła scen**, **Warianty pogodowe teł**, **Wersje tła według pory dnia** lub ich dowolne połączenie.

1. Otwórz **Ustawienia czatu → Agenci → Illustrator**.
2. W **Kontrole modelu decyzyjnego** wybierz jedną kontrolę, np. **Scena przeniosła się w nowe miejsce**, **Pogoda się zmieniła** lub **Zmieniła się pora dnia**, albo wszystkie włączone, np. **Nowe miejsce, zmiany pogody i pory dnia**. Widoczne są tylko kontrole włączonych ustawień. Domyślnie: **Wył.**.

Po każdej odpowiedzi:

- Sprawdzenie nowego miejsca pyta, czy ostatnia wiadomość przenosi scenę w nowe miejsce. Odpowiedź twierdząca zapewnia temu miejscu tło, w miarę możliwości wykorzystując obraz, który już masz. Model promptów pisze prompt nowego tła tylko po odpowiedzi twierdzącej.
- Sprawdzenie pogody pyta, czy pogoda zmienia się w ostatniej wiadomości. Odpowiedź twierdząca wyświetla lub maluje wersję pogodową bieżącego tła. Jeśli World State nie podaje pogody, model decyzyjny wybiera też jej rodzaj.
- Kontrola pory dnia pyta, czy najnowsza wiadomość zmienia porę dnia. Odpowiedź twierdząca pokazuje lub maluje wersję bieżącego tła dla danej pory. Bez czasu World State model decyzyjny wybiera też świt, dzień, zachód słońca lub noc.
- Sprawdzenia tylko dodają okazje do działania. Własne uruchomienia agenta Illustrator i zmiany lokalizacji w World State nadal się liczą.
- Przy braku odpowiedzi (brak modelu, przekroczenie limitu czasu lub błąd) sprawdzenie jest pomijane.

Jeśli się nie udało: bez wybranego modelu decyzyjnego lista jest wyszarzona i podaje, gdzie go wybrać.

## Wygeneruj tło ręcznie

Na podstawie sceny (gatunek, świat, miejsce, pogoda i pora dnia) Marinara buduje prompt obrazu (prompt to tekst, który Marinara wysyła do AI) i tworzy nowe tło.

Zanim zaczniesz: zainstaluj agenta **Illustrator** i ustaw dla niego konto do generowania obrazów albo oznacz jedno konto do generowania obrazów jako domyślne. Zobacz [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md). Nie musisz dodawać agenta Illustrator do czatu.

1. Otwórz **Chat Settings** przyciskiem z suwakami w czacie i rozwiń sekcję **Gallery** (galeria).
2. Kliknij **Background**. W trakcie pracy przycisk pokazuje **Generating...**, a w sekcji Gallery widać komunikat "Illustrator is generating a background image for this scene."
3. Zaczekaj, aż generowanie się zakończy. Nowy obraz trafia do biblioteki teł i zostaje ustawiony w scenie.

Ręczne generowanie korzysta z konta obrazów agenta Illustrator, a w razie jego braku z twojego domyślnego konta do generowania obrazów. Działa w trybach Roleplay i Game Mode, ale nie w trybie Conversation.

Jeśli to nie zadziałało: komunikat "Choose an image generation connection for the Illustrator agent, or mark one as the default image connection." oznacza, że Marinara nie znalazła żadnego konta obrazów. Ustaw je i spróbuj ponownie. Jeśli brakuje przycisku **Background**, agent Illustrator nie jest zainstalowany.

<a id="make-a-weather-or-time-of-day-version-yourself"></a>

## Samodzielne tworzenie wersji pogody lub pory dnia

Obraz pokazuje sypialnię za dnia, ale opowieść zaczyna się tam nocą w deszczu. Nie musisz czekać na Illustrator:

1. Otwórz **Ustawienia czatu** przyciskiem z suwakami w czacie i rozwiń **Tło**. Czat musi mieć wybrane tło.
2. W **Utwórz wersję tego tła** wybierz **Pogoda** i **Pora dnia**. **Jak namalowano** zachowuje dany element taki jak na obrazie.
3. Kliknij **Utwórz wersję**.

Konto obrazów Illustratora maluje obraz na nowo na podstawie oryginału, także obrazu z galerii, a czat pokazuje nową wersję. Zostaje ona zapisana w bibliotece teł, więc historia może później użyć jej bez ponownego tworzenia. Jeśli taka wersja już istnieje, pojawia się od razu. Konto obrazów musi pozwalać na rozpoczęcie generowania od obrazu.

<a id="pin-a-background-to-a-place"></a>

## Przypnij tło do miejsca

Użyj tego, gdy miejsce w twojej historii ma zawsze wyglądać tak samo: sypialnia Johna zawsze pokazuje `john-bedroom`, a twoja własna sypialnia zawsze pokazuje `my-bedroom`. Gdy historia dociera do przypiętego miejsca, pojawia się jego obraz, niezależnie od tego, co wybrałby agent Background.

1. Otwórz **Ustawienia czatu** przyciskiem z suwakami w czacie i otwórz sekcję **Tło**.
2. W sekcji **Przypięte miejsca** kliknij **Dodaj miejsce**.
3. Kliknij puste pole obrazu i wybierz tło. Wpisz miejsce tak, jak jest zapisywane w opowieści, na przykład `John's bedroom`.
4. Opcjonalnie: poniżej dodaj inne nazwy, których może używać opowieść, oddzielając je przecinkami, na przykład `John's room, the master bedroom`.

Szybszy sposób: gdy opowieść jest w danym miejscu i wyświetla się właściwy obraz, kliknij **Przypnij ten obraz do miejsca "John's bedroom"**.

Jak rozróżniane są miejsca:

- Wygrywa najbardziej szczegółowa nazwa. `John's bedroom` i `{{user}}'s bedroom` nigdy się nie mieszają, a przypięcie o samej nazwie `bedroom` jest używane tylko dla sypialni, których nikt nie przypiął.
- Jedno lub dwa słowa pomiędzy nadal pozwalają na dopasowanie: "John's guest bedroom" pasuje do `John's bedroom`, chyba że inne przypięcie nazywa to miejsce dokładnie.
- `{{user}}` to imię twojej persony, a `{{char}}` – dowolnej postaci w czacie, więc `{{user}}'s bedroom` pasuje do "Alyssa's bedroom".
- "My" i "our" odnoszą się do autora wiadomości. Gdy w odpowiedzi Johna opowieść toczy się w "my bedroom", chodzi o sypialnię Johna; "your bedroom" w jego odpowiedzi oznacza twoją sypialnię. W twojej wiadomości "your bedroom" oznacza sypialnię postaci, jeśli w czacie jest tylko jedna postać.
- Wielkość liter, znaki diakrytyczne i apostrofy nie mają znaczenia. Nazwy pasują do całych słów: `John` nigdy nie pasuje do "Johnson".
- Jeśli korzystasz z **World Maps**, wybierz miejsce z listy **Miejsce na mapach świata**. Przypięty budynek obejmuje też te pomieszczenia, które nie mają własnego przypięcia.

Co się dzieje:

- Obraz pojawia się raz, po przybyciu na miejsce. Jeśli podczas pobytu wybierzesz ręcznie inne tło, twój wybór pozostaje, dopóki opowieść nie przeniesie się dalej.
- W przypiętym miejscu agent Background nie może zmienić obrazu, a Illustrator nie maluje dla niego nowego tła.
- Potrzebna jest lokalizacja od agenta **World State** (lub World Maps). Dół listy pokazuje, gdzie historia rozgrywa się teraz, a **Tutaj** oznacza używane przypięcie. Przypięcia działają w czatach w trybie Roleplay.

Jeśli to nie zadziałało: sprawdź, czy pole **Historia rozgrywa się w** pod listą pokazuje to miejsce i czy występuje w nim jedna z nazw przypięcia.

### Tła podążające za postacią

Obraz w sekcji **Galeria** postaci (lub persony), oznaczony jako tło, pojawia się w każdym czacie z tą postacią, bez potrzeby przypinania go osobno w każdym czacie.

1. Otwórz sekcję **Galeria** postaci, kliknij przycisk tagu na obrazie i wybierz **Użyj jako tła**.
2. Wpisz przedstawione na nim miejsca, oddzielając je przecinkami, na przykład `{{char}}'s bedroom, {{char}}'s room`. W galerii postaci `{{char}}` oznacza tę postać, a w galerii persony `{{user}}` oznacza tę personę. Zostaw pole puste, jeśli obraz nie przedstawia jednego miejsca.

Obrazy nazywające miejsca działają jak przypięte miejsca w każdym czacie z tą postacią i są wymienione w sekcji **Przypięte miejsca** w **Ustawienia czatu → Tło**. Przypięcie ustawione w samym czacie ma pierwszeństwo przed obrazem z galerii o tej samej nazwie.

## Biblioteka teł i rozmycie

Obrazy do wyboru znajdują się w tej samej sekcji **Backgrounds**. Import, tagi, zmianę nazw, usuwanie, suwak **Background Blur** i domyślne tło nowych czatów w trybie Roleplay opisuje przewodnik [Tła czatu](../appearance/chat-backgrounds.md).

## Powiązane przewodniki

- [Tła czatu](../appearance/chat-backgrounds.md): biblioteka wgranych obrazów i ustawienia wyglądu.
- [Tła scen i galeria](../media/scene-backgrounds.md): grafiki scen tworzone przez AI z twojej galerii.
- [Tryb Roleplay: pierwsze kroki](getting-started.md): scena trybu Roleplay, sprite'y i pasek HUD.
