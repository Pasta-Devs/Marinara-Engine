# Game mode: mapa, czas i pogoda

Panel mapy pokazuje, gdzie jest twoja drużyna, i pozwala ją przemieszczać. Ten przewodnik opisuje też systemy, które śledzą świat wokół drużyny: dzień i godzinę, pogodę oraz morale drużyny.

## Panel mapy

Game mode pokazuje na ekranie gry panel mapy. Panel podaje nazwę bieżącej mapy, dzień gry i ikonę nieba oznaczającą porę dnia.

Ta strona opisuje zwykłą mapę trybu Game. Jeśli chcesz mieć mapę miejsc zagnieżdżonych w sobie, takich jak wybrzeże, miasto i gospoda, zainstaluj agenta World Maps. Zobacz [World Maps](../agents/hierarchical-maps.md) i [Hierarchiczna mapa świata a zwykła mapa trybu Game](../agents/hierarchical-maps.md#hierarchical-world-map-versus-the-regular-game-map).

- **Na komputerze** mapa jest wbudowanym panelem, który widać od razu. Panel da się przeciągać i zablokować w wybranym miejscu. Zasady działania przeciąganych paneli opisuje przewodnik [Game mode: widgety HUD](hud-widgets.md).
- **Na telefonie** dotknij **Map** (Mapa), żeby otworzyć panel. Jego przycisk zaczyna w pobliżu lewego górnego rogu i można go przeciągać po czacie. Użyj **Lock window** (Zablokuj okno), żeby przycisk pozostał na miejscu, a **Close** (Zamknij), żeby do niego wrócić. Położenie zapisuje się razem z czatem. Mapa na telefonie korzysta ze stylu widgetów czatu z **Settings → Appearance → App style** (ustawienia, wygląd, styl aplikacji), a jej przycisk pozostaje osobno, poza menu **Chat tools** (narzędzia czatu) z trzema kropkami.

### Widok siatki i widok węzłów

Marinara sama dobiera widok do rodzaju miejsca, które pokazuje mapa. Widoków nie przełącza się ręcznie.

- Widok **grid** (siatka) służy do otwartych przestrzeni, takich jak region albo miasto. Pokazuje kwadraty pokolorowane według terenu: trawa, las, woda, góry, pustynia, śnieg, miasteczko, droga i jaskinia.
- Widok **node** (węzły) służy do zamkniętych przestrzeni, takich jak lochy i wnętrza. Pokazuje lokalizacje jako kółka połączone liniami. Nieodkryta lokalizacja ma znak zapytania. Linia przerywana to ścieżka jeszcze nieprzebyta, a linia ciągła to ścieżka już przebyta.

## Poruszanie drużyną

Wybrać można tylko niektóre miejsca. Na mapie siatki kwadrat musi sąsiadować z drużyną i być już odkryty. Na mapie węzłów węzeł musi łączyć się z bieżącą lokalizacją albo być już odkryty. Pozostałe kwadraty i węzły nie reagują na kliknięcie.

1. Kliknij kwadrat siatki albo węzeł na mapie węzłów.
2. Nad polem wiadomości pojawia się kafelek **Map position:** (pozycja na mapie) z nazwą miejsca.
3. Wpisz wiadomość i wyślij ją. Marinara dopisuje na jej początku krótką linijkę w rodzaju `*moves to <place>*`.

Żeby zrezygnować, kliknij przycisk czyszczenia (X) na kafelku **Map position:**. Jego podpowiedź brzmi **Clear destination** (wyczyszczenie celu).

Na telefonie dotknij węzła raz, żeby go zaznaczyć, a potem dotknij **Set destination** (ustawienie celu) na dole. Węzeł oznaczony jako **You are here** to twoja bieżąca lokalizacja.

Jeśli to nie zadziałało, sprawdź, czy kwadrat sąsiaduje z drużyną i jest odkryty albo czy węzeł łączy się z miejscem, w którym jesteś.

### Przybliżanie, przełączanie i generowanie map

- **Przybliżanie.** Użyj przycisków **Zoom in** (plus) i **Zoom out** (minus) w prawym górnym rogu. Powiększenie mieści się w zakresie od 75% do 180%, ze skokiem co 25%.
- **Przełączanie map.** Gdy gra ma więcej niż jedną mapę albo region, lista rozwijana u góry panelu pozwala obejrzeć inną. Mapa, na której jesteś, ma dopisek **(current)**.
- **Generowanie mapy.** Kliknij przycisk z różdżką **Generate another map** (wygenerowanie kolejnej mapy) w lewym górnym rogu, żeby zastąpić bieżącą mapę nową. Gra bez mapy pokazuje napis **No map yet** i przycisk **Generate**, który robi to samo.

## Ręczne ustawianie dnia i godziny

Sterowanie dniem i godziną znajduje się u góry panelu mapy. Widać tam napis **Day** z liczbą oraz ikonę nieba.

1. Kliknij pole **Day** (dzień).
2. Wpisz numer dnia od 1 do 9999.
3. Wybierz porę dnia: **Dawn**, **Morning**, **Afternoon**, **Evening**, **Night** albo **Midnight**.
4. Kliknij poza polem albo naciśnij <kbd>Enter</kbd>, żeby zapisać.

To ustawienie ręczne, niezależne od automatycznego zegara. Zegar potrafi też sam pokazać **Noon**, ale tej pory nie da się wybrać ręcznie.

<a id="how-time-passes"></a>

## Jak płynie czas

Każda nowa gra zaczyna się w dniu 1 o godzinie 08:00. Po każdej turze analiza scen sprawdza narrację i przestawia zegar, gdy w fabule nadchodzi inna pora dnia, na przykład zapada noc albo nastaje poranek po przespanej nocy. Sama rozmowa ani eksploracja go nie przesuwa. Gdy zegar przechodzi na wcześniejszą porę dnia, na przykład z nocy na poranek, numer dnia rośnie o jeden.

Analiza scen wymaga włączonej w grze opcji **Enable agents** (włączenie agentów) oraz modelu **Scene effects model** (model efektów scen) – zobacz [Wartości domyślne, które warto znać](getting-started.md#defaults-worth-knowing). Gra utworzona z Experience nie wymaga opcji **Enable agents**. Bez analizy scen ustaw dzień i godzinę ręcznie.

## Pogoda

Marinara losuje pogodę na sztywnych obliczeniach, a nie przez AI. Pogoda zależy od biomu (rodzaju miejsca, w którym przebywa drużyna, na przykład pustyni, arktyki, wybrzeża albo gór). Przykłady to bezchmurne niebo, zachmurzenie, deszcz, burza, śnieg, zamieć, mgła i burza piaskowa. Pogoda zmienia się najczęściej, gdy drużyna podróżuje albo odpoczywa, czasem przy eksploracji, a poza tym rzadko. Gdy działa analiza scen (zobacz [Jak płynie czas](#how-time-passes)), zastępuje ją pogoda opisana w narracji. Pogoda wpływa na to, jak GM opisuje każdą scenę.

Żeby zobaczyć pogodę na ekranie, włącz **Settings → Appearance → Weather effects** (Ustawienia → Wygląd → Dynamiczne efekty pogody (deszcz, śnieg, mgła itd.)). Domyślnie jest włączony. Nad grą pojawiają się wtedy cząsteczki deszczu, śniegu i mgły, dopasowane do pogody i pory dnia. Zobacz [Ustawienia wyglądu](../appearance/appearance-settings.md).

## Morale drużyny

Gra prowadzi ukryty wskaźnik morale drużyny w skali od 0 do 100. Ma on pięć poziomów, od najniższego do najwyższego: Broken, Low, Steady, High i Inspired.

Zaczyna się od 50, czyli Steady. Gdy kończysz sesję, AI pisząca podsumowanie ustala je na nowo na podstawie tego, co się wydarzyło. Liczbę widać w danych gry, w sekcji **Time, weather & morale** (czas, pogoda i morale) – zobacz [Ręczna edycja danych gry](sessions-and-saves.md#editing-game-data-by-hand). Morale wpływa na to, jak GM opisuje nastrój drużyny. Nie zmienia twoich rzutów kośćmi.

<a id="dungeons-caves-and-stations"></a>

## Powiązane przewodniki

- [Game mode: pierwsze kroki](getting-started.md)
- [Game mode: widgety HUD](hud-widgets.md)
- [Ustawienia wyglądu](../appearance/appearance-settings.md)
