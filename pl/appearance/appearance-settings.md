# Ustawienia wyglądu

Zakładka **Appearance** (wygląd) zmienia wygląd aplikacji Marinara Engine: kolory, rozmiar tekstu, układ czatu i styl wiadomości w każdym trybie czatu.

Szukasz czegoś innego?

- Inna czcionka: [Własne czcionki i Google Fonts](fonts.md).
- Obraz tła czatu: [Tła czatu](chat-backgrounds.md).
- Własny motyw z sekcji **Settings → Appearance → Theme library** (ustawienia, wygląd, biblioteka motywów): [Własne motywy CSS](custom-css-themes.md).
- Własny wygląd postaci w czacie: [Przewodnik po stylowaniu kart w CSS](card-css-theming.md).

## Otwieranie ustawień wyglądu

1. Otwórz panel **Settings**.
2. Wybierz zakładkę **Appearance**.
3. Wybierz temat albo **All settings** (wszystkie ustawienia).

Tematy to **Styl aplikacji**, **Biblioteka motywów**, **Tekst i skala**, **Panel trackerów**, **Prezentacja rozmowy**, **Prezentacja trybu Roleplay**, **Prezentacja gry**, **Atmosfera** i **Tła**.

Żeby zacząć od nowa, kliknij **Reset appearance** (przywrócenie domyślnego wyglądu) na górze sekcji **App style**. Przycisk przywraca całą zakładkę do ustawień domyślnych aplikacji Marinara Engine, czyści tło bieżącego czatu i wyłącza aktywny motyw z biblioteki Theme library.

## Przycisk App

### Color scheme i Visual style

W sekcji **App style** lista rozwijana **Color scheme** (schemat kolorów) ma opcje **Dark** (domyślnie) i **Light**. Aplikacja zmienia się od razu. Kolory, które mają osobne wartości domyślne dla trybu ciemnego i jasnego, idą za tym ustawieniem, dopóki nie ustawisz własnych.

**Visual style** (styl wizualny) ma dwa kafelki. **Default (Marinara)** to retrowy wygląd w stylu Y2K z efektami poświaty. **SillyTavern** to czysty, minimalistyczny wygląd. To ustawienie zmienia wyłącznie wygląd i nie ma nic wspólnego z importem z aplikacji SillyTavern.

### Tło aplikacji i Kolor akcentu

**Kolor akcentu** przyjmuje jednolity kolor albo gradient, czyli płynne przejście między dwoma lub większą liczbą kolorów. Żeby wrócić do wartości domyślnej, wyczyść pole przyciskiem **Reset to default** (przywrócenie wartości domyślnej).

| Ustawienie | Co koloruje | Domyślnie |
| --- | --- | --- |
| **Kolor akcentu** (kolor akcentu) | Przyciski, aktywne ikony, obwódki fokusu, podświetlenia, kontury paneli i kontrolki wokół czatu. | **Marinara gradient** (gradient Marinara), mieszanka różu, pomarańczu i cyjanu |

Żeby zmienić tło głównej powłoki aplikacji, użyj **UI editor** (edytor interfejsu) w **App style**:

1. Otwórz listę rozwijaną z napisem **Choose what to change…** (wybór tego, co zmienić) i wybierz **Whole app** (cała aplikacja).
2. Kliknij **Background** (tło) i wybierz kolor albo gradient.
3. Kliknij **Save** (zapis).

Bez zapisanego tła aplikacja używa `#121114` w trybie Dark i `#faf8ff` w trybie Light. Żeby wrócić do domyślnego tła, otwórz ponownie **Whole app** i kliknij **Reset to default**.

Wartość taka jak `#121114` to szesnastkowy kod koloru, czyli krótki zapis barwy.

Zachowaniem akcentu sterują dwa przełączniki. Naraz może być włączony tylko jeden.

- **Pulse accent colors** animuje kolor akcentu. Kolory jednolite rozjaśniają się i przygasają, a gradienty przechodzą po kolei przez swoje barwy. Domyślnie jest wyłączony.
- **RGB mode** przeprowadza akcent przez tęczową paletę. Zapisany kolor **Kolor akcentu** pozostaje bez zmian. Domyślnie jest wyłączony.

Jeśli urządzenie prosi o ograniczenie ruchu, obie animacje są pomijane.

**Tint menus with the accent color** (podbarwianie menu kolorem akcentu; domyślnie wyłączone) dodaje półprzezroczyste zabarwienie w kolorze akcentu do każdego menu, każdej listy i każdego okna wyskakującego, także na telefonach. Zabarwienie jest mocniejsze w lewym górnym rogu i zanika ku prawemu dolnemu. Zmienia kolor razem z **Pulsowanie kolorów akcentu** i **Tryb RGB**. Gdy żaden z nich nie jest włączony, a akcent to gradient, zabarwienie używa głównego koloru gradientu. Bardzo jasne akcenty są łagodzone w trybie Dark, a bardzo ciemne w trybie Light, żeby tekst pozostał czytelny. Pływające okna zachowują własny kolor.

<a id="other-app-style-controls"></a>

### Pozostałe kontrolki sekcji App style

- **Kursor myszy Marinara** (domyślnie włączony) wyświetla kursor aplikacji Marinara Engine w kolorze akcentu. Wyłącz go, żeby korzystać z kursora systemowego albo żeby o kursorze decydował własny motyw.
- **Reduce motion and effects** (ograniczenie animacji i efektów otoczenia) zatrzymuje ozdobne animacje, cząsteczki otoczenia, obracające się podglądy i stopniowe odsłanianie tekstu. Marinara robi to też wtedy, gdy urządzenie prosi o ograniczenie ruchu. Aplikacja na komputer włącza to ustawienie, gdy wyłączysz **Hardware acceleration** (akceleracja sprzętowa) w [menu jej ikony w zasobniku](../installation/desktop-app.md#use-the-tray-icon). Możesz je z powrotem wyłączyć.
- **Show dice rolls as text** (rzuty kośćmi jako tekst, domyślnie wyłączone) pokazuje każdy rzut kośćmi jako krótki wiersz tekstu z kośćmi, ich wynikami i sumą zamiast animowanych kości. Rzuty nadal się odbywają, a model i gra nadal dostają ich wyniki. Działa to w każdym trybie czatu, także dla kości w testach umiejętności.
- **Szerokość paska bocznego na komputerze** ustawia szerokość paska bocznego na komputerze w zakresie od 280 do 480 px. **Czaty** i panele, takie jak **Postacie** czy **Ustawienia**, otwierają się w tym samym pasku bocznym. Przycisk **Resetuj szerokość** przywraca 320 px. Możesz też przeciągnąć wewnętrzną krawędź paska. Telefony i tablety zachowują panele pełnoekranowe.
- **Strona paska bocznego** umieszcza pasek po stronie **Prawa** (domyślnej) lub **Lewa** okna. Przy opcji **Lewa** górny pasek zostaje odbity: **Czaty** i przyciski paneli przesuwają się w lewo, a **Strona główna** w prawo. Na telefonach i tabletach górny pasek też zostaje odbity: na telefonie trzymanym pionowo przycisk **Więcej** przesuwa się w lewo, a jego menu otwiera się z tej strony. Panele nadal otwierają się tam na pełnym ekranie.
- **Compact app header** (kompaktowy nagłówek aplikacji) umieszcza górny pasek i zakładki **Strona główna** w jednym wierszu. Gdy brakuje miejsca, przypięte aplikacje mają pierwszeństwo.
- **Full-width top bar** (górny pasek na całą szerokość) umieszcza pasek boczny na komputerze i zadokowane okna pod górnym paskiem, więc jego przyciski pozostają na miejscu.
- **Seasonal themes** (motywy sezonowe, domyślnie włączone) dodaje dekoracje i zmienia Mari w święta. Świąteczne wersje Mari odblokowują się w te same dni, nawet gdy przełącznik jest wyłączony.
- **Chat settings in the top bar** (ustawienia czatu na górnym pasku, domyślnie wyłączone) przenosi przycisk **Chat settings** znad czatu na górny pasek, obok **More** (więcej), na telefonie lub w oknie o szerokości poniżej 768 pikseli. Działa w każdym trybie czatu. W szerszych oknach przycisk nadal pływa nad czatem.

### App icon

Aplikacja na komputer i aplikacje na telefon mogą pokazywać inną ikonę. W przeglądarce tego ustawienia nie ma, w pakiecie Termux APK też nie.

1. Otwórz **Settings → Appearance → App style** (ustawienia, wygląd, styl aplikacji).
2. W części **App icon** (ikona aplikacji) wybierz jedną z siedmiu ikon.

Żeby wrócić do zwykłej ikony, wybierz **Default** (domyślna).

| Aplikacja | Gdzie widać twoją ikonę |
| --- | --- |
| Android | Na ekranie głównym i na liście aplikacji, kilka sekund po wyjściu z aplikacji. |
| iPhone i iPad | Na ekranie początkowym, od razu. System pokazuje komunikat o zmianie. |
| Windows | W oknie, na pasku zadań i w obszarze powiadomień. Skróty zachowują domyślną ikonę. |
| macOS | W Docku, dopóki aplikacja jest otwarta. |
| Linux | W oknie i w zasobniku systemowym. Dok i menu aplikacji mogą zachować domyślną ikonę. |

Aplikacja zapamiętuje ten wybór na urządzeniu, na którym go dokonasz. Nie ma go w kopiach zapasowych ani w profilu, a inne urządzenia zachowują własną ikonę. Aktualizacja aplikacji go nie zmienia.

### Chat widget style

**Styl widgetów czatu** zmienia wygląd przesuwanych przycisków, okien i sekcji czatu. Nie wymaga CSS.

1. Otwórz **Ustawienia → Wygląd → Styl aplikacji**.
2. Na dole sekcji **Styl aplikacji** znajdź **Styl widgetów czatu**.
3. Wybierz styl.

| Styl | Wygląd |
| --- | --- |
| **Domyślny** | Oryginalny wygląd. |
| **Dottore** | Lodowoniebieskie ramki przyrządów, krawędzie z jasnego metalu i ścięte narożniki. |
| **Prof. Mari** | Bajkowe ramki ze złotymi wykończeniami, błękit szlachetnych kamieni i Primogemy na tytułach okien. Przyciski używają tego samego tła co okna. |

Gdy Marinara działa w aplikacji mobilnej na samym telefonie, stylu **Dottore** nie ma.

Każdy styl ma własną czcionkę, działa w trybie jasnym i ciemnym oraz nadaje wspólny wygląd przyciskom, oknom i rozwijanym sekcjom. Wybór stylu resetuje ustawienia **Czcionka**, **Kształt** i wszystkie trzy kolory. Pozycje okien pozostają.

Te ustawienia możesz zmieniać osobno:

- **Czcionka** i **Kształt** podążają za stylem (**Czcionka presetu**, **Kształt presetu**), dopóki nie wybierzesz innych. Lista **Czcionka** zawiera czcionki zainstalowane w aplikacji Marinara Engine.
- **Kolor obramowań i przycisków** zmienia obrysy i ikony przycisków. Ikony używają pierwszego koloru gradientu.
- **Kolor tła** wypełnia przyciski, okna, rozwijane sekcje i pola edycji.
- **Kolor tekstu** zmienia tekst widgetów. Gradienty pojawiają się na nagłówkach i etykietach, a pola edycji używają pierwszego koloru.

Każdy kolor ma selektor jednolitego koloru i opcję gradientu. **Resetuj kolor** obok kontrolki przywraca kolory stylu dla trybu jasnego lub ciemnego. Ozdobne emblematy zachowują oryginalne kolory.

**Rozmiar przycisków (px)** zmienia rozmiar przesuwanych przycisków czatu i ich ikon bez zmiany ustawienia **Rozmiar wyświetlania**. Wpisz wartość od 32 do 96 albo zostaw pole puste, żeby użyć rozmiaru domyślnego.

Te wybory synchronizują się ze wszystkimi przeglądarkami korzystającymi z tego samego serwera Marinara. Na telefonie menu **Narzędzia czatu** też używa stylu widgetów.

<a id="use-the-widget-style-in-the-chat"></a>

<a id="carry-the-style-into-the-chat"></a>
#### Używanie stylu widgetów w czacie

Trzy przełączniki pod selektorami kolorów stosują ten styl do czatu. Każdy jest początkowo wyłączony i działa niezależnie. Wyłączenie przywraca zwykły wygląd danej części czatu, a wybór innego stylu zachowuje ustawienia przełączników.

| Przełącznik | Co stosuje |
| --- | --- |
| **Używaj czcionki widgetów w czacie** | Czcionkę widgetów do wiadomości, pól wpisywania i kontrolek czatu. |
| **Używaj kształtu widgetów w czacie** | Kształt ramki do wiadomości Roleplay (klasycznych i Visual novel), pola dialogowego Game, pól wpisywania i kontrolek. Wiadomości Conversation zachowują własny kształt. |
| **Używaj kolorów widgetów w czacie** | Kolory obramowania, tła i tekstu do tych obszarów, w tym wiadomości Conversation. Obowiązują też własne kolory i gradienty. Dialog w cudzysłowie zachowuje własny kolor wyróżnienia dialogów postaci lub persony. Wiadomość z HTML, na przykład stylizowana karta agenta, zachowuje zdefiniowane przez siebie kolory tekstu. |

Przyciski historii (**Wczytaj więcej**, **Pokaż starsze**) stosują przełączniki tak jak inne kontrolki czatu. W trybie Game mode obejmują one też uwagi poboczne, widgety paska HUD, panel mapy, arkusze postaci, dzienniki, Ekwipunek, panele walki i okna dialogowe. Asystentka Professor Mari może też tworzyć własne motywy dla tych obszarów.

Własny motyw może nadpisać te style. Zobacz [Gotowe style okien czatu](custom-css-themes.md#ready-made-chat-window-styles).

<a id="display-size-and-chat-font-size"></a>

### Display size i Chat font size

W sekcji **Text & scale**:

- **Display size** ustawia bazowy rozmiar tekstu dla całej aplikacji na tym urządzeniu. Zmiana działa od razu. Wybierz jedną z tych opcji:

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

- **Chat font size** (rozmiar czcionki czatu) to suwak rozmiaru tekstu wiadomości w czacie, od 12 px do 72 px. Domyślnie jest to 16 px.
- **Chat picture size** (rozmiar obrazów w czacie) określa, jak duże są obrazy w wiadomościach w trybach Conversation i Roleplay: **Small**, **Medium**, **Large** (domyślnie) lub **Full**, który wypełnia szerokość wiadomości bez limitu wysokości. Czat lub obraz, którego rozmiar ustawisz osobno, zachowuje ten rozmiar. Zobacz [Zmiana rozmiaru obrazów w jednym czacie](#change-the-size-of-pictures-in-one-chat). Przy **Full** szerokość wypełniają tylko obrazy w treści wiadomości; załączone obrazy nie są powiększane.
- **Pogrubiaj dialogi w cudzysłowie** (domyślnie włączone) pogrubia dialog w cudzysłowie w wiadomościach czatu, na przykład słowa wewnątrz cudzysłowu w `"I missed you," she said.` Kolory wyróżnienia dialogów nadal obowiązują. Wyłącz tę opcję, żeby zachować kolor dialogu bez pogrubienia.
- **Styl cudzysłowów** określa, jak proste i typograficzne cudzysłowy są ujednolicane w polu wiadomości i odpowiedziach AI. **Straight** (proste, domyślnie) zachowuje proste znaki. **Typographic** (typograficzne) zamienia je na typograficzne cudzysłowy i apostrofy. W odróżnieniu od dwóch przełączników wyświetlania zmienia wpisywany i zapisywany tekst.
- **Konwertuj symbole LaTeX** (domyślnie włączone) wyświetla komendy LaTeX pisane przez modele jako zwykłe symbole: `\rightarrow`, `\neq`, `\times` i `\alpha` pojawiają się jako `→`, `≠`, `×` i `α`. Kod pozostaje bez zmian, a zapisane wiadomości zachowują oryginalny tekst.
- **Use solid colors for inline names** (jednolite kolory imion w tekście) używa najjaśniejszego koloru z gradientu każdego imienia. Wymaga włączonych kolorów imion w tekście w sekcji **Chat settings → Card theming** (ustawienia czatu, stylowanie kart).

W tej samej sekcji jest lista rozwijana **Font** (czcionka). Zobacz [Własne czcionki i Google Fonts](fonts.md).

<a id="change-the-size-of-pictures-in-one-chat"></a>

#### Zmiana rozmiaru obrazów w jednym czacie

1. Kliknij obraz w wiadomości prawym przyciskiem myszy. Na telefonie lub tablecie przytrzymaj obraz.
2. Aby zmienić rozmiar tylko tego obrazu, zaznacz **Only this picture** (tylko ten obraz). Odznacz tę opcję później, aby obraz znów miał rozmiar ustawiony dla czatu.
3. Przeciągnij suwak **Picture size** (rozmiar obrazu). Na końcu suwaka rozmiar to **Full width** (pełna szerokość).

To samo menu otwiera przycisk **Picture options** (opcje obrazu). Aby go zobaczyć, wskaż obraz lub stuknij wiadomość na telefonie. W tym menu można też otworzyć i pobrać obraz. Na telefonie lub tablecie można go udostępnić, jeśli przeglądarka to obsługuje. Na komputerze można go również skopiować, jeśli otwierasz aplikację Marinara Engine na tym samym komputerze lub przez HTTPS.

Aby usunąć załączony obraz z wiadomości, wybierz w menu **Remove from message** (usuń z wiadomości). Marinara Engine poprosi o potwierdzenie. Obraz wygenerowany przez aplikację Marinara Engine pozostaje w galerii. Obraz załączony przez ciebie jest zapisany tylko w wiadomości, więc nie da się go odzyskać.

Obraz, któremu styl nadaje sama karta, zachowuje rozmiar z karty. Aby przywrócić menu obrazu z przeglądarki, wyłącz **Chat messages & avatars** w **Settings → General → Input & editing → Right-click context menus**. Na komputerze możesz też przytrzymać `Shift` podczas klikania prawym przyciskiem myszy.

### Kolory tekstu czatu i obrys

Również w sekcji **Text & scale**:

- **Chat text color** (kolor tekstu czatu) to główny kolor tekstu wiadomości. Domyślnie jest to `#d4d4d4` w trybie Dark i `#1a1025` w trybie Light.
- **Domyślny kolor dialogu** koloruje wypowiedzi w cudzysłowie, gdy postać lub persona nie ma własnego koloru Dialogue highlight color. Kolor postaci lub persony ma pierwszeństwo. Gdy przełącznik **Używaj kolorów widgetów w czacie** jest włączony, wypowiedzi przyjmują kolor tekstu ze stylu czatu.
- **Chat interface text color** ustawia tekst kontrolek wokół czatu: widgetów trackerów, etykiet folderów i opisów ustawień. Ma te same wartości domyślne co **Chat text color**.
- **Text outline / stroke** (obrys tekstu) dodaje obwódkę, dzięki której tekst pozostaje czytelny na niespokojnym tle. Ustaw kolor i szerokość **Width** od 0 do 5 px. Domyślnie jest to 0,5 px, a 0 wyłącza obrys.

Wyczyszczenie pola koloru przywraca wartość domyślną schematu.

### Sekcja Atmosphere

Przełącznik **Weather effects** (efekty pogody) jest domyślnie włączony. Pokazuje cząsteczki pogodowe zgodnie z pogodą i porą dnia w historii. Gdy dla czatu włączony jest agent **World State**, odczytuje on pogodę z historii, a efekt zmienia się sam. Zobacz [Agenci: pomocnicy AI w czatach](../agents/agents-overview.md). W trybie Roleplay efekt możesz też wybrać samodzielnie z listy rozwijanej **Weather effect** (efekt pogody) w **Chat settings → Background** (ustawienia czatu, tło). Agent World State zastępuje twój wybór, gdy pogoda w historii się zmieni.

<a id="backgrounds"></a>

### Sekcja Backgrounds

W sekcji **Backgrounds** (tła) wybierz obraz i ustaw **Background blur** (rozmycie tła). **Chat list backgrounds** (tła na liście czatów) pokazuje obraz każdego czatu jako przygaszony baner za jego wierszem. Wybierz **Active & hovered** (aktywny i wskazany kursorem), **Every row** (każdy wiersz) albo **Off** (wyłączone). Zobacz [Tła czatu](chat-backgrounds.md).

## Przycisk Conversation

- **Chat layout** (układ czatu, w sekcji **Conversation presentation**) zmienia wygląd wiadomości w trybie Conversation i pokazuje podgląd na żywo. **Linear** (domyślnie) wyświetla wiersze w stylu czatu. **Bubbles** wyświetla dymki w stylu komunikatora.
- **Custom bubble width** (własna szerokość dymków, domyślnie wyłączone) określa maksymalną szerokość dymków w układzie **Bubbles** na szerokim ekranie. Po wyłączeniu dymek mieści około 65–75 znaków w wierszu, aby tekst wygodnie się czytało. Włącz opcję, aby wyświetlić suwak **Bubble width** (szerokość dymku) od 40% do 100% obszaru czatu, z początkowym ustawieniem 75%. Przy 100% dymki wypełniają wiersz obok awatara. Dotyczy to twoich dymków, dymków postaci i odpowiedzi, w których mówi kilka postaci. Wiersze **Linear** już zajmują całą szerokość.
- **Custom message box width** (własna szerokość pola wiadomości, domyślnie wyłączone) zwęża pole wiadomości na dole czatu i ustawia je pośrodku. Włącz opcję, aby wyświetlić suwak **Message box width** (szerokość pola wiadomości) od 40% do 100% obszaru czatu, z początkowym ustawieniem 75%.
- Na telefonach i w oknach węższych niż 768 pikseli oba ustawienia zachowują domyślne szerokości.
- **Avatar shape** (kształt awatara) to **Circular** (okrągły) albo **Square** (kwadratowy). Rozmiar awatara się nie zmienia.
- **Always show swipe controls** (zawsze pokazuj przyciski swipe'ów) pokazuje strzałki swipe'ów i licznik od pierwszej odpowiedzi. Wyłącz to ustawienie, żeby pojawiały się dopiero po ponownym wygenerowaniu.
- **Conversation gradient** (gradient w trybie Conversation) ustawia dwukolorowe tło wszystkich czatów w trybie Conversation, z osobnymi kolorami dla **Dark** i **Light**. **Conversation background image opacity** (nieprzezroczystość obrazu tła w trybie Conversation) ustawia, jak mocno obraz widać przez te kolory.

## Przycisk Roleplay

Sekcja **Tracker panel** odpowiada za styl bocznego panelu trackerów w trybie Roleplay. Zobacz [Pasek HUD i trackery w trybie Roleplay](../roleplay/hud-and-trackers.md).

**World State in the top bar** (stan świata na górnym pasku, domyślnie wyłączone, na karcie **Tracker panel**) przenosi przycisk **World State** znad czatu na górny pasek na telefonie lub w oknie o szerokości poniżej 768 pikseli. Przycisk pojawia się pośrodku wolnego miejsca. Dotknij go, aby otworzyć World State, i dotknij ponownie, aby zamknąć. W szerszych oknach nic się nie zmienia.

Sekcja **Roleplay presentation** (prezentacja trybu Roleplay) odpowiada za styl wiadomości w trybie Roleplay.

| Ustawienie | Do czego służy | Domyślnie |
| --- | --- | --- |
| **Położenie czatu** | Gdzie na szerokim ekranie stoją wiadomości i pole wpisywania: **Po lewej**, **Na środku** lub **Po prawej**. Otwarty pasek boczny lub Tracker panel po tej samej stronie odsuwa je na bok (zobacz **Strona paska bocznego**). Na telefonie czat zajmuje całą szerokość. | **Na środku** |
| **Visual novel display** (widok visual novel) | Pokazuje po jednym gotowym akapicie naraz, z portretem dialogowym i twoimi sprite'ami. Zmienia bieżący czat w trybie Roleplay oraz ustawienie domyślne dla czatów bez zapisanego stylu. | Wyłączone |
| **Roleplay messages background opacity** | Suwak od 0% do 100%. Zmniejsz wartość, żeby tło prześwitywało przez dymki wiadomości. | 90% |
| **Roleplay avatars** | Styl awatara przy każdej wiadomości: **None**, **Small circles**, **Small rectangles** albo **Glued side panel**. Zapisywane tylko na tym urządzeniu. | **Small circles** |
| **Keep avatars in view** | Utrzymuje awatary na widoku podczas przewijania długiej wiadomości. | Wyłączone |
| **Message avatar scale** | Suwak od 75% do 250%. Zapisywane tylko na tym urządzeniu. | 100% |
| **Domyślna skala sprite'ów** | Suwak od 50% do 175%. Rozmiar sprite'ów ustawiony dla czatu nadal ma pierwszeństwo. | 100% |

W tej sekcji są też **Własna szerokość czatu**, **Always show swipe controls**, **Simplify Roleplay effects** (usuwa przezroczystość i cienie spowalniające wyświetlanie, żeby nawigacja pozostała płynna), **Pokazuj rozumowanie w wiadomościach**, **Zostawiaj rozumowanie rozwinięte**, **Przełączaj awatary narratora** i **Kolorowe obramowania awatarów narratora** (używa koloru imienia każdej postaci lub pierwszego koloru gradientu). **Automatyczne odtwarzanie akapitów** z ustawieniem **Opóźnienie akapitów**, **Skala portretu dialogowego** i **Skala sprite'ów całej postaci** działają tylko przy włączonym **Widok Visual novel**.

## Przycisk Game

W sekcji **Game presentation** grupa **Portrety i sprite'y** ma dwa suwaki: **Dialogue portrait scale** (od 75% do 175%, domyślnie 100%) i **Full-body sprite scale** (od 75% do 275%, domyślnie 135%).

**Wyświetlanie dialogów** decyduje o zachowaniu pola dialogowego.

- **Classic dialogue box** (klasyczne pole dialogowe, domyślnie) pokazuje jeden aktywny fragment. Wcześniejsze linijki są dostępne pod przyciskiem **Logs** (dziennik).
- **History above dialogue box** (historia nad polem dialogowym) pokazuje wcześniejsze fragmenty nad polem, a cała sesja pozostaje tam do przewijania.

Przełącznik **Game text effects** (efekty tekstu w trybie Game, domyślnie włączony) animuje dramatyczne słowa, wyróżnienia pisane WIELKIMI LITERAMI, wtrącenia w nawiasach i tagi efektów tekstowych. Wyłącz go, żeby wyświetlać zwykły tekst.

## Ustawienia, które zostają na tym urządzeniu

Większość ustawień wyglądu synchronizuje się z pozostałymi urządzeniami. **Display size**, **Chat font size**, **Roleplay avatars**, **Message avatar scale**, **Pulse accent colors**, **RGB mode**, **Tint menus with the accent color**, **Marinara mouse pointer** i **Simplify Roleplay effects** nie. Zapisują się w przeglądarce, której używasz. Co się synchronizuje, opisuje [Przegląd ustawień](../settings/settings-overview.md).

## Powiązane przewodniki

- [Własne czcionki i Google Fonts](fonts.md)
- [Tła czatu](chat-backgrounds.md)
- [Własne motywy CSS (Theme library)](custom-css-themes.md)
- [Przewodnik po stylowaniu kart w CSS](card-css-theming.md)
- [Przegląd ustawień](../settings/settings-overview.md)
