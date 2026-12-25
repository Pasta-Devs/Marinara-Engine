# Ustawienia wyglądu

Zakładka **Appearance** (wygląd) zmienia wygląd aplikacji Marinara Engine: kolory, rozmiar tekstu, układ czatu i styl wiadomości w każdym trybie czatu.

Szukasz czegoś innego?

- Inna czcionka: [Własne czcionki i Google Fonts](fonts.md).
- Obraz tła czatu: [Tła czatu](chat-backgrounds.md).
- Własny motyw z sekcji **Settings → Addons → Theme Library** (ustawienia, dodatki, biblioteka motywów): [Własne motywy CSS](custom-css-themes.md).
- Własny wygląd postaci w czacie: [Przewodnik po stylowaniu kart w CSS](card-css-theming.md).

## Otwieranie ustawień wyglądu

1. Otwórz panel **Settings**.
2. Wybierz zakładkę **Appearance**.
3. Wybierz przycisk na górze: **App** (aplikacja), **Conversation**, **Roleplay** albo **Game**.

Przyciski dzielą ustawienia według trybu czatu, a zakładka pokazuje tylko wybraną grupę.

| Przycisk | Sekcje |
| --- | --- |
| **App** | **App Style**, **Text & Scale**, **Atmosphere**, **Backgrounds** |
| **Conversation** | **Conversation Presentation**, **Conversation Theme** |
| **Roleplay** | **Tracker Panel**, **Roleplay Presentation** |
| **Game** | **Game Presentation** |

Żeby zacząć od nowa, kliknij **Reset Appearance** (przywrócenie domyślnego wyglądu) na górze sekcji **App Style**. Przycisk przywraca całą zakładkę do ustawień domyślnych aplikacji Marinara Engine, czyści tło bieżącego czatu i wyłącza aktywny motyw z biblioteki Theme Library.

## Przycisk App

### Color Scheme i Visual Style

W sekcji **App Style** lista rozwijana **Color Scheme** (schemat kolorów) ma opcje **Dark** (domyślnie) i **Light**. Aplikacja zmienia się od razu. Kolory, które mają osobne wartości domyślne dla trybu ciemnego i jasnego, idą za tym ustawieniem, dopóki nie ustawisz własnych.

**Visual Style** (styl wizualny) ma dwa kafelki. **Default (Marinara)** to retrowy wygląd w stylu Y2K z efektami poświaty. **SillyTavern** to czysty, minimalistyczny wygląd. To ustawienie zmienia wyłącznie wygląd i nie ma nic wspólnego z importem z aplikacji SillyTavern.

### Tło aplikacji i Accent Color

**Accent Color** przyjmuje jednolity kolor albo gradient, czyli płynne przejście między dwoma lub większą liczbą kolorów. Żeby wrócić do wartości domyślnej, wyczyść pole przyciskiem **Reset to default** (przywrócenie wartości domyślnej).

| Ustawienie | Co koloruje | Domyślnie |
| --- | --- | --- |
| **Accent Color** (kolor akcentu) | Przyciski, aktywne ikony, obwódki fokusu, podświetlenia, kontury paneli i kontrolki wokół czatu. | **Marinara Gradient** (gradient Marinara), mieszanka różu, pomarańczu i cyjanu |

Żeby zmienić tło głównej powłoki aplikacji, użyj **UI Editor** (edytor interfejsu) w **App Style**:

1. Otwórz listę rozwijaną z napisem **Choose what to change…** (wybór tego, co zmienić) i wybierz **Whole app** (cała aplikacja).
2. Kliknij **Background** (tło) i wybierz kolor albo gradient.
3. Kliknij **Save** (zapis).

Bez zapisanego tła aplikacja używa `#050312` w trybie Dark i `#faf8ff` w trybie Light. Żeby wrócić do domyślnego tła, otwórz ponownie **Whole app** i kliknij **Reset to default**.

Wartość taka jak `#050312` to szesnastkowy kod koloru, czyli krótki zapis barwy.

Zachowaniem akcentu sterują dwa przełączniki. Naraz może być włączony tylko jeden.

- **Pulse accent colors** animuje kolor akcentu. Kolory jednolite rozjaśniają się i przygasają, a gradienty przechodzą po kolei przez swoje barwy. Domyślnie jest włączony na komputerze i wyłączony na telefonie.
- **RGB Mode** przeprowadza akcent przez tęczową paletę. Zapisany kolor **Accent Color** pozostaje bez zmian. Domyślnie jest wyłączony.

Jeśli urządzenie prosi o ograniczenie ruchu, obie animacje są pomijane.

**Tint menus with the accent color** (podbarwianie menu kolorem akcentu; domyślnie wyłączone) kładzie półprzezroczystą warstwę koloru akcentu na każde menu, każdą listę i każde okno wyskakujące, także na telefonach. Warstwa jest mocniejsza w lewym górnym rogu i zanika ku prawemu dolnemu. Zmienia kolor razem z **Pulse accent colors** i **RGB Mode**. Gdy żaden z nich nie jest włączony, a akcent to gradient, warstwa używa głównego koloru gradientu. Bardzo jasne akcenty są łagodzone w trybie Dark, a bardzo ciemne w trybie Light, żeby tekst pozostał czytelny. Pływające okna zachowują własny kolor.

<a id="other-app-style-controls"></a>

### Pozostałe kontrolki sekcji App Style

- **Custom Mouse Pointer** (własny wskaźnik myszy, domyślnie włączony) wyświetla kursor aplikacji Marinara Engine w kolorze akcentu. Wyłącz go, żeby korzystać z kursora systemowego albo żeby o kursorze decydował własny motyw.
- **Reduce Ambient Animations & Effects** (ograniczenie animacji i efektów otoczenia) zatrzymuje ozdobne animacje, cząsteczki otoczenia, obracające się podglądy i stopniowe odsłanianie tekstu. Marinara robi to też wtedy, gdy urządzenie prosi o ograniczenie ruchu.
- **Show Dice Rolls as Text** (rzuty kośćmi jako tekst, domyślnie wyłączone) pokazuje każdy rzut kośćmi jako krótki wiersz tekstu z kośćmi, ich wynikami i sumą zamiast animowanych kości. Rzuty nadal się odbywają, a model i gra nadal dostają ich wyniki. Działa to w każdym trybie czatu, także dla kości w testach umiejętności.
- **Szerokość paska bocznego na komputerze** ustawia szerokość paska bocznego na komputerze w zakresie od 280 do 480 px. **Czaty** i panele, takie jak **Postacie** czy **Ustawienia**, otwierają się w tym samym pasku bocznym. Przycisk **Resetuj szerokość** przywraca 320 px. Możesz też przeciągnąć wewnętrzną krawędź paska. Telefony i tablety zachowują panele pełnoekranowe.
- **Strona paska bocznego** umieszcza pasek po stronie **Prawa** (domyślnej) lub **Lewa** okna. Przy opcji **Lewa** górny pasek zostaje odbity: **Czaty** i przyciski paneli przesuwają się w lewo, a **Strona główna** w prawo. Na telefonach i tabletach górny pasek też zostaje odbity: na telefonie trzymanym pionowo przycisk **Więcej** przesuwa się w lewo, a jego menu otwiera się z tej strony. Panele nadal otwierają się tam na pełnym ekranie.
- **Chat Settings in the top bar** (ustawienia czatu na górnym pasku, domyślnie wyłączone) przenosi przycisk **Chat Settings** znad czatu na górny pasek, obok **More** (więcej), na telefonie lub w oknie o szerokości poniżej 768 pikseli. Działa w każdym trybie czatu. W szerszych oknach przycisk nadal pływa nad czatem.

### Chat widget style

Na dole sekcji **App Style** wybierz **Default** (domyślny), **Dottore** lub **Prof. Mari** dla przesuwanych przycisków, okien i sekcji czatu. Czcionkę, kształt i trzy główne kolory można zmieniać osobno, a trzy przełączniki **Use widget … in chat** (użycie … widgetu w czacie) przenoszą styl na wiadomości, pola wpisywania i kontrolki czatu. **Button size (px)** (rozmiar przycisków w pikselach) zmienia rozmiar przesuwanych przycisków czatu i ich ikon bez zmiany ustawienia **Display Size** (rozmiar wyświetlania). Wpisz wartość od 32 do 96 albo zostaw pole puste, żeby użyć rozmiaru domyślnego. Wszystkie kontrolki opisuje przewodnik [Własne motywy CSS](custom-css-themes.md#ready-made-chat-window-styles).

### Display Size i Chat Font Size

W sekcji **Text & Scale**:

- **Display Size** ustawia bazowy rozmiar tekstu dla całej aplikacji na tym urządzeniu. Zmiana działa od razu. Wybierz jedną z tych opcji:

| Opcja | Rozmiar |
| --- | --- |
| **Tiny** | 12 px |
| **Small** | 14 px |
| **Medium** | 16 px |
| **Default** | 17 px |
| **Large** | 19 px |
| **Huge** | 22 px |
| **Extra large** | 26 px |
| **Extra extra large** | 30 px |
| **Maximum** | 34 px |

- **Chat Font Size** (rozmiar czcionki czatu) to suwak rozmiaru tekstu wiadomości w czacie, od 12 px do 72 px. Domyślnie jest to 16 px.

W tej samej sekcji jest lista rozwijana **Font** (czcionka). Zobacz [Własne czcionki i Google Fonts](fonts.md).

### Kolory tekstu czatu i obrys

Również w sekcji **Text & Scale**:

- **Chat Text Color** (kolor tekstu czatu) to główny kolor tekstu wiadomości. Domyślnie jest to `#d4d4d4` w trybie Dark i `#1a1025` w trybie Light.
- **Default Dialogue Color** (domyślny kolor dialogów) koloruje wypowiedzi w cudzysłowie, gdy postać lub persona nie ma własnego koloru Dialogue Highlight Color. Kolory z karty mają pierwszeństwo. Gdy przełącznik **Use widget colors in chat** (użycie kolorów widgetu w czacie) jest włączony, wypowiedzi przyjmują kolor tekstu ze stylu czatu.
- **Chat Chrome Text Color** ustawia tekst kontrolek wokół czatu: widgetów trackerów, etykiet folderów i opisów ustawień. Ma te same wartości domyślne co **Chat Text Color**.
- **Text Outline / Stroke** (obrys tekstu) dodaje obwódkę, dzięki której tekst pozostaje czytelny na niespokojnym tle. Ustaw kolor i szerokość **Width** od 0 do 5 px. Domyślnie jest to 0,5 px, a 0 wyłącza obrys.

Wyczyszczenie pola koloru przywraca wartość domyślną schematu.

### Sekcja Atmosphere

Przełącznik **Weather effects** (efekty pogody) jest domyślnie włączony. Pokazuje cząsteczki pogodowe zgodnie z pogodą i porą dnia w historii. Gdy dla czatu włączony jest agent **World State**, odczytuje on pogodę z historii, a efekt zmienia się sam. Zobacz [Agenci: pomocnicy AI w czatach](../agents/agents-overview.md). W trybie Roleplay efekt możesz też wybrać samodzielnie z listy rozwijanej **Weather effect** (efekt pogody) w **Chat Settings → Background** (ustawienia czatu, tło). Agent World State zastępuje twój wybór, gdy pogoda w historii się zmieni.

### Sekcja Backgrounds

Sekcja **Backgrounds** (tła) zawiera selektor **Chat Background** (tło czatu) i **Background Blur** (rozmycie tła). Są tu też dwie inne kontrolki. **Conversation background image opacity** (nieprzezroczystość obrazu tła w trybie Conversation) ustawia, jak mocno widać tło czatu w trybie Conversation; gradient nadal pozostaje widoczny. **Chat List Backgrounds** (tła na liście czatów) pokazuje tło każdego czatu jako przygaszony baner za jego wierszem na liście czatów. Wybierz **Active & Hovered** (aktywny i wskazany kursorem), **Every Row** (każdy wiersz) albo **Off** (wyłączone). Zobacz [Tła czatu](chat-backgrounds.md).

## Przycisk Conversation

- **Chat Layout** (układ czatu, w sekcji **Conversation Presentation**) zmienia wygląd wiadomości w trybie Conversation i pokazuje podgląd na żywo. **Linear** (domyślnie) wyświetla wiersze w stylu czatu. **Bubbles** wyświetla dymki w stylu komunikatora.
- **Custom bubble width** (własna szerokość dymków, domyślnie wyłączone) określa maksymalną szerokość dymków w układzie **Bubbles** na szerokim ekranie. Po wyłączeniu dymek mieści około 65–75 znaków w wierszu, aby tekst wygodnie się czytało. Włącz opcję, aby wyświetlić suwak **Bubble width** (szerokość dymku) od 40% do 100% obszaru czatu, z początkowym ustawieniem 75%. Przy 100% dymki wypełniają wiersz obok awatara. Dotyczy to twoich dymków, dymków postaci i odpowiedzi, w których mówi kilka postaci. Wiersze **Linear** już zajmują całą szerokość.
- **Custom message box width** (własna szerokość pola wiadomości, domyślnie wyłączone) zwęża pole wiadomości na dole czatu i ustawia je pośrodku. Włącz opcję, aby wyświetlić suwak **Message box width** (szerokość pola wiadomości) od 40% do 100% obszaru czatu, z początkowym ustawieniem 75%.
- Na telefonach i w oknach węższych niż 768 pikseli oba ustawienia zachowują domyślne szerokości.
- **Avatar Shape** (kształt awatara) to **Circular** (okrągły) albo **Square** (kwadratowy). Rozmiar awatara się nie zmienia.
- **Always display swipe menu** (stałe wyświetlanie menu swipe'ów) pokazuje strzałki swipe'ów i licznik od pierwszej odpowiedzi. Wyłącz to ustawienie, żeby pojawiały się dopiero po ponownym wygenerowaniu.
- **Conversation Theme** (motyw trybu Conversation) ustawia dwukolorowy gradient za każdym czatem w trybie Conversation. Zakładki **Dark** i **Light** mają każda własny gradient. To ustawienie domyślne dla całego urządzenia, a nie dla pojedynczego czatu.

## Przycisk Roleplay

**World State in the top bar** (stan świata na górnym pasku, domyślnie wyłączone, na karcie **Tracker Panel**) przenosi przycisk **World State** znad czatu na górny pasek na telefonie lub w oknie o szerokości poniżej 768 pikseli. Przycisk pojawia się pośrodku wolnego miejsca. Dotknij go, aby otworzyć World State, i dotknij ponownie, aby zamknąć. W szerszych oknach nic się nie zmienia.

Sekcja **Tracker Panel** odpowiada za styl bocznego panelu trackerów w trybie Roleplay. Zobacz [Pasek HUD i trackery w trybie Roleplay](../roleplay/hud-and-trackers.md).

Sekcja **Roleplay Presentation** (prezentacja trybu Roleplay) odpowiada za styl wiadomości w trybie Roleplay.

| Ustawienie | Do czego służy | Domyślnie |
| --- | --- | --- |
| **Chat position** | Gdzie na szerokim ekranie stoją wiadomości i pole wpisywania: **Left**, **Center** lub **Right**. Otwarty pasek boczny lub Tracker Panel po tej samej stronie odsuwa je na bok (zobacz **Strona paska bocznego**). Na telefonie czat zajmuje całą szerokość. | **Center** |
| **Visual Novel display** (widok visual novel) | Pokazuje po jednym gotowym akapicie naraz, z portretem dialogowym i twoimi sprite'ami. Zmienia bieżący czat w trybie Roleplay oraz ustawienie domyślne dla czatów bez zapisanego stylu. | Wyłączone |
| **Roleplay Messages Background Opacity** | Suwak od 0% do 100%. Zmniejsz wartość, żeby tło prześwitywało przez dymki wiadomości. | 90% |
| **Roleplay Avatars** | Styl awatara przy każdej wiadomości: **None**, **Small Circles**, **Small Rectangles** albo **Glued Side Panel**. Zapisywane tylko na tym urządzeniu. | **Small Circles** |
| **Scrollable Avatars** | Utrzymuje awatary na widoku podczas przewijania długiej wiadomości. | Wyłączone |
| **Message avatar scale** | Suwak od 75% do 250%. Zapisywane tylko na tym urządzeniu. | 100% |
| **Default sprite scale** | Suwak od 50% do 175%. Rozmiar sprite'ów ustawiony dla czatu nadal ma pierwszeństwo. | 100% |

W tej sekcji są też **Custom chat width** (własna szerokość czatu), **Always display swipe menu**, **Reduced paint effects** (ograniczone efekty rysowania, czyli spłaszczenie kosztownej przezroczystości i cieni, żeby nawigacja pozostała płynna), **Show Thinking In Messages** (pokazywanie myślenia w wiadomościach), **Don't Collapse Thinking** (bez zwijania myślenia) i **Narrator's Cycling Avatars** (zmieniające się awatary narratora). Przy włączonym **Visual Novel display** pojawiają się też **Auto-play VN paragraphs** (automatyczne odtwarzanie akapitów VN) z ustawieniem **Paragraph delay** (opóźnienie akapitu), **Dialogue portrait scale** i **Full-body sprite scale**.

## Przycisk Game

W sekcji **Game Presentation** grupa **Game VN Art** (grafika VN w trybie Game) ma dwa suwaki: **Dialogue portrait scale** (od 75% do 175%, domyślnie 100%) i **Full-body sprite scale** (od 75% do 275%, domyślnie 135%).

**Game Dialogue Display** decyduje o zachowaniu pola dialogowego.

- **Classic Dialogue Box** (klasyczne pole dialogowe, domyślnie) pokazuje jeden aktywny fragment. Wcześniejsze linijki są dostępne pod przyciskiem **Logs** (dziennik).
- **History Above Dialogue Box** (historia nad polem dialogowym) pokazuje wcześniejsze fragmenty nad polem, a cała sesja pozostaje tam do przewijania.

Przełącznik **Game text effects** (efekty tekstu w trybie Game, domyślnie włączony) animuje dramatyczne słowa, wyróżnienia pisane WIELKIMI LITERAMI, wtrącenia w nawiasach i tagi efektów tekstowych. Wyłącz go, żeby wyświetlać zwykły tekst.

## Ustawienia, które zostają na tym urządzeniu

Większość ustawień wyglądu synchronizuje się z pozostałymi urządzeniami. **Display Size**, **Chat Font Size**, **Roleplay Avatars** i **Message avatar scale** nie. Zapisują się w przeglądarce, której używasz. Co się synchronizuje, opisuje [Przegląd ustawień](../settings/settings-overview.md).

## Powiązane przewodniki

- [Własne czcionki i Google Fonts](fonts.md)
- [Tła czatu](chat-backgrounds.md)
- [Własne motywy CSS (Theme Library)](custom-css-themes.md)
- [Przewodnik po stylowaniu kart w CSS](card-css-theming.md)
- [Przegląd ustawień](../settings/settings-overview.md)
