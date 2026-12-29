# Własne motywy CSS (Theme library)

Własny motyw CSS zmienia wygląd całej aplikacji Marinara Engine. W sekcji **Theme library** (biblioteka motywów) możesz tworzyć, importować, eksportować i przełączać motywy. Ten przewodnik wymienia też zmienne i klasy CSS, z których może korzystać motyw, i wyjaśnia, jak motywy współpracują z Card CSS. Aby szybko zmienić wygląd bez CSS, zobacz [Styl widgetów czatu](appearance-settings.md#chat-widget-style).

Zanim zaczniesz: jeśli otwierasz aplikację Marinara Engine z innego urządzenia, na przykład z telefonu, serwer potrzebuje sekretu administratora, zanim będzie można tworzyć, edytować, importować lub usuwać motywy. Przełączenie na już zainstalowany motyw nie wymaga sekretu. Na komputerze, na którym działa serwer, sekret nie jest potrzebny.

1. Na serwerze ustaw `ADMIN_SECRET` w pliku `.env`.
2. W aplikacji otwórz **Settings → Advanced → Server & updates → Admin access** (ustawienia, zaawansowane, serwer i aktualizacje, dostęp administracyjny) i wpisz tę samą wartość.

Zobacz dokument [Konfiguracja serwera](../CONFIGURATION.md) oraz przewodnik [Dostęp zdalny](../REMOTE_ACCESS.md). Aby przełączyć się na motyw, który ktoś ci przekazał, przejdź do sekcji [Włączanie motywu](#activating-a-theme).

## Czym jest własny motyw

CSS, czyli Cascading Style Sheets, to kod, który ustala kolory, obramowania i odstępy. Motyw to blok kodu CSS, który może zmienić tło strony, kolor akcentu, karty, obramowania, tekst i sporo więcej.

Motywy są przechowywane w sekcji **Theme library** na twoim serwerze Marinara, więc synchronizują się z każdym urządzeniem połączonym z tym samym serwerem. Aktywny może być tylko jeden motyw naraz, a w bibliotece możesz trzymać dowolnie wiele motywów.

## Gdzie znaleźć sekcję Theme library

1. Otwórz **Settings** (Ustawienia).
2. Przejdź do zakładki **Appearance** (wygląd).
3. Znajdź sekcję **Theme library**.

## Tworzenie motywu

1. W sekcji **Theme library** kliknij przycisk **Create theme** (utworzenie motywu).
2. Wpisz nazwę w polu nazwy (widać w nim tekst "Theme name...").
3. Wpisz lub wklej kod CSS w dużym polu tekstowym.
4. Zostaw przełącznik **Preview** (podgląd) włączony, żeby widzieć zmiany na żywo podczas pisania. Wyłącz go, aby zatrzymać podgląd na żywo.
5. Kliknij przycisk **Save**.

Nowy motyw powstaje z szablonu, który wypisuje najczęściej używane zmienne jako zakomentowane przykłady. Usuń znaki komentarza i wpisz własne wartości. Zupełnie nowy motyw zostaje włączony od razu po zapisaniu, a na ekranie pojawia się komunikat: Theme "My Theme" saved and activated.

Aby zmienić motyw później, znajdź go na liście **Installed themes** (zainstalowane motywy), kliknij ikonę kodu (jej podpowiedź brzmi **Edit theme CSS**), wprowadź zmiany i kliknij przycisk **Save**. Edycja nie zmienia tego, który motyw jest aktywny.

## Importowanie i eksportowanie motywów

Aby zaimportować motyw:

1. Kliknij przycisk **Import file** (import pliku) w sekcji **Theme library**.
2. Wybierz plik `.css` albo `.json`.
3. Przeczytaj komunikat. Podaje on, ile motywów zostało zaimportowanych, pominiętych lub odrzuconych.

Plik `.css` staje się jednym motywem, a jego nazwa pochodzi od nazwy pliku. Plik `.json` może zawierać jeden motyw lub więcej. Plik wyeksportowany z aplikacji Marinara Engine zaimportuj bez zmian albo samodzielnie napisz mały plik:

```json
{ "name": "My Theme", "css": "..." }
```

Zaimportowane motywy nie włączają się same. Motyw o tej samej nazwie i z tym samym kodem CSS co motyw, który już jest na serwerze, zostaje pominięty.

Aby wyeksportować motyw, kliknij ikonę wysyłania (jej podpowiedź brzmi **Export theme**) w jego wierszu na liście **Installed themes**. Marinara pobiera plik `.json`, który da się zaimportować w innym miejscu.

<a id="activating-a-theme"></a>
## Włączanie motywu

Lista **Installed themes** pokazuje wszystkie motywy, a na samej górze znajduje się pozycja **Default theme** (motyw domyślny).

1. Kliknij nazwę motywu, aby go włączyć. Aktywny motyw jest oznaczony haczykiem.
2. Kliknij **Default theme**, aby wyłączyć własne motywy i wrócić do wbudowanego wyglądu.

Przycisk **Reset appearance** (przywrócenie wyglądu) na górze sekcji **App style** (styl aplikacji) w **Settings → Appearance** (ustawienia, wygląd) także wyłącza aktywny motyw.

Aby usunąć motyw, kliknij ikonę kosza (jej podpowiedź brzmi **Remove theme**) i potwierdź w oknie **Delete theme** (usunięcie motywu). To trwale kasuje kod CSS motywu z serwera.

Jeśli to nie zadziałało: gdy aplikacja wygląda źle, sprawdź zarówno aktywny motyw, jak i Card CSS w czacie. Zobacz [Motywy i Card CSS](#themes-and-card-css).

<a id="ready-made-chat-window-styles"></a>
## Gotowe style okien czatu

<a id="carry-the-style-into-the-chat"></a>

**Chat widget style** (Styl widgetów czatu) zmienia wygląd przycisków, okien i sekcji czatu bez CSS. Zobacz [Styl widgetów czatu](appearance-settings.md#chat-widget-style) i [Używanie stylu widgetów w czacie](appearance-settings.md#use-the-widget-style-in-the-chat).

Własny motyw nadal może nadpisywać style. Zmienne okien i rozwijanych sekcji opisane w sekcji [Styl okien czatu i rozwijanych sekcji](#styling-chat-windows-and-drawers) mają pierwszeństwo przed kolorami stylu. Zmienna `--mari-window-font-family` ustawia czcionkę okien, `--mari-drawer-radius` zmienia narożniki sekcji, a `--mari-window-ornament: none` ukrywa ozdobę przy tytule. Aby usunąć wszystkie ozdoby stylu, najpierw wybierz **Default**.

<a id="themes-and-card-css"></a>
## Motywy i Card CSS

Marinara ma dwa sposoby na dodanie własnego kodu CSS i oba mogą być aktywne jednocześnie.

- Własny motyw zmienia wygląd całej aplikacji. Wolno mu nadpisywać podstawowe zmienne aplikacji Marinara Engine, używać `!important` oraz `position: fixed`.
- Card CSS jest osadzony w karcie postaci lub persony i włącza się go osobno dla każdego czatu. Jest czyszczony ostrzej: nie może nadpisać podstawowych zmiennych, `!important` zostaje usunięty, a `position: fixed` zamienia się w `position: absolute`. Nadaje styl wiadomościom w czacie, a nie całej aplikacji. Zobacz [Przewodnik po stylowaniu kart w CSS](card-css-theming.md).

## Limity rozmiaru i nazwy

Nazwa motywu może mieć do 200 znaków. Kod CSS może zajmować do 256 KiB, liczone w bajtach UTF-8. Większy motyw zostaje odrzucony przy zapisie lub imporcie. Kod CSS własnego motywu przechodzi też przez czyszczenie, zanim zacznie działać: style, które wczytują plik z innej strony, nie działają. Zamiast tego osadź obrazek albo czcionkę jako URI `data:`.

## Wykaz zmiennych CSS

Ta sekcja i kolejne to materiał referencyjny dla autorów motywów.

Edytor motywu ma rozwijaną sekcję **CSS variable reference**. Kliknij ją, aby zobaczyć najbardziej przydatne zmienne, które można nadpisać. Motyw zmienia wygląd aplikacji, ustawiając te zmienne w bloku `:root`. Wykaz wymienia następujące zmienne:

| Zmienna | Za co odpowiada |
| --- | --- |
| `--background` | Tło strony |
| `--foreground` | Główny tekst |
| `--primary` | Akcent i przyciski |
| `--primary-foreground` | Tekst na kolorze primary |
| `--secondary` | Karty i pola |
| `--card` | Tło karty |
| `--border` | Obramowania |
| `--muted-foreground` | Przygaszony tekst |
| `--sidebar` | Tło paska bocznego |
| `--sidebar-border` | Obramowanie paska bocznego |
| `--marinara-shell-edge-border` | Lewa i prawa krawędź obudowy |
| `--destructive` | Błędy i usuwanie |
| `--popover` | Kilka małych przycisków |
| `--accent` | Podświetlenia pod kursorem |

Motyw może ustawić dowolną zmienną CSS używaną przez aplikację Marinara Engine, nie tylko te. Niektóre efekty mają własne zmienne. Na przykład `--marinara-theme-accent-pulse: enabled` prosi o animację pulsowania akcentu.

## Która zmienna ustala kolor której części aplikacji

Niektóre zmienne ustalają kolory większej liczby elementów, niż sugerują ich nazwy w tabeli, a w ustawieniach dwie z nich przyjmują wartość trzeciej. Jeśli zmiana wydaje się nie mieć skutku, znajdź tutaj daną część aplikacji.

| Część aplikacji | Zmienna ustalająca kolor |
| --- | --- |
| Pasek boczny oraz panel otwarty obok niego albo pływający we własnym oknie (Settings, Chats, Characters, Personas, Lorebooks, Presets, Connections, Agents) | `--sidebar` |
| Strony edytorów (edytory postaci, person, presetów, lorebooków, połączeń i agentów) | `--sidebar` w trybie Dark ze stylem wizualnym **Default (Marinara)**, w pozostałych przypadkach `--background` |
| Karty, ramki wewnątrz edytorów oraz panele i przyciski kontrolek czatu | `--card` |
| Menu: menu kontekstowe, listy i selektory, menu pola czatu i asystentki Professor Mari, okna wyskakujące, podpowiedzi i dymki pomocy | `--mari-menu-bg`. Gdy nie jest ustawiona, używa `--mari-window-bg`, a w dalszej kolejności `--card` (zobacz [Stylowanie menu](#styling-menus)) |
| Przyciski odbierania i odrzucania rozmowy przychodzącej oraz kilka innych małych przycisków leżących nad czymś innym | `--popover` |
| Chat settings i pozostałe okna czatu | `--mari-window-bg`. Gdy nie jest ustawiona, używa własnego koloru stylu widgetów czatu (style **Prof. Mari** i **Dottore** ustawiają własny), a w dalszej kolejności `--card`. Przy tych stylach samo `--card` nie zmienia koloru okien; ustaw `--mari-window-bg` (zobacz [Styl okien i rozwijanych sekcji czatu](#styling-chat-windows-and-drawers)) |
| Strona za wszystkim | `--background` |

**W panelu Settings** zmienne `--background` i `--secondary` są obie ustawione na `--sidebar`, więc zmiana `--background` niczego tam nie daje. Karty sekcji w ustawieniach mają 55% nieprzezroczystości tego koloru, więc półprzezroczysty `--sidebar` sprawia, że karty są jeszcze bardziej przezroczyste: przy nieprzezroczystości 0,65 karty mają w efekcie około 0,36.

**Dla półprzezroczystego motywu (efekt szkła)** zostaw `--background` w pełni nieprzezroczysty, a powierzchnie nad nim zrób półprzezroczyste. Panel pływający nad inną zawartością potrzebuje większej nieprzezroczystości, żeby pozostać czytelny, niż panel obok niej. Gdy panele trudno się czyta, zwiększ najpierw nieprzezroczystość `--sidebar`, potem `--card`, a na końcu kolorów `--mari-window-*`:

```css
:root {
  --background: #0b1220;
  --sidebar: rgb(16 28 46 / 0.88);
  --card: rgb(24 40 64 / 0.8);
}
```

<a id="styling-chat-windows-and-drawers"></a>
## Styl okien i rozwijanych sekcji czatu

Na komputerze **Chat settings** (ustawienia czatu) otwiera się jako przesuwane okno. Jego rozwijane sekcje nazywają się po angielsku **drawers**. Sekcję można wydzielić do osobnego okna, a potem zminimalizować do małego, przesuwanego przycisku, nazywanego **bubble**.

Takie okna i przyciski służą też innym narzędziom czatu, w tym **Game controls** (sterowanie grą), **Session** (sesja), **Volume** (głośność), **Game assets** (zasoby gry), powiązanym czatom i kontrolkom pakietów. Na telefonie większość okien otwiera się jako panele na całą szerokość; Echo Chamber pozostaje niewielkim oknem, które można przesuwać i którego rozmiar można zmieniać. Narzędzia wydzielone z Chat settings znajdziesz w przesuwanym menu **Chat tools** (narzędzia czatu) z trzema kropkami; przyciski trackerów pozostają osobno.

Poniższe klasy, atrybuty i zmienne pozwalają nadać tym elementom wspólny styl. Reguły własnego motywu nadpisują ustawienia domyślne bez `!important`.

### Klasy

| Element | Klasa |
| --- | --- |
| Okno | `.mari-window` |
| Pasek tytułu | `.mari-window__header` |
| Tytuł z ikoną | `.mari-window__title-row` |
| Tytuł | `.mari-window__title` |
| Przyciski paska tytułu (**Reset view**, gwiazdka ulubionego układu, **Tracker panel**, przypięcie, blokada, zamknięcie, **Put back**) | `.mari-window__controls` (każdy przycisk ma klasę `.mari-window__control`) |
| Zawartość okna | `.mari-window__body` |
| Krawędzie i narożniki do zmiany rozmiaru | `.mari-window__resize-handle` |
| Znacznik w narożniku widoczny, gdy wskaźnik lub fokus klawiatury znajduje się w oknie | `.mari-window__resize-grip` |
| Rozwijana sekcja | `.mari-drawer` |
| Nagłówek i tytuł sekcji | `.mari-drawer__header`, `.mari-drawer__title` |
| Ikona sekcji, plakietka z liczbą i **?** | `.mari-drawer__icon`, `.mari-drawer__count`, `.mari-drawer__help` |
| Podgląd zwiniętej sekcji (mały widget trackera) | `.mari-drawer__summary` |
| Przyciski sekcji obok strzałki i przycisk wydzielenia do okna | `.mari-drawer__actions`, `.mari-drawer__popout` |
| Strzałka i zawartość sekcji | `.mari-drawer__arrow`, `.mari-drawer__body` |
| Podgląd, który podąża za wskaźnikiem podczas przeciągania sekcji poza okno | `.mari-drawer-ghost` |
| Przycisk zminimalizowanego okna (bubble) | `.mari-window-bubble` |
| Aktualne podsumowanie, które przycisk pokazuje zamiast ikony (baner World State) | `.mari-window-bubble__banner` |
| Linia pomocnicza widoczna, gdy przeciągany przycisk wyrównuje się z innym | `.mari-window-snap-guide` |
| Kropka widoczna podczas pracy agentów (przycisk **Chat settings**, okno **Trackers**) | `.mari-agents-running-dot` |

### Atrybuty danych

- `data-window` określa okno i jego przycisk: `chat-settings`, `trackers`, okna kontrolek `control:game`, `control:session`, `control:volume`, `control:assets`, `control:connected-chat`, `control:package:<package>` i `control:beholder:<package>` oraz `drawer:<window>:<drawer>` dla wydzielonej sekcji, na przykład `drawer:chat-settings:chat-name`.
- `data-drawer` określa sekcję, na przykład `chat-name`. Niektóre nazwy zaczynają się od trybu czatu, jak `roleplay-agents` lub `conversation-agents`. Trackery korzystają z nazw `tracker-world`, `tracker-persona`, `tracker-characters`, `tracker-quests`, `tracker-inventory`, `tracker-custom` i `agent-activity`.
- `data-presentation` ma wartość `"window"` w oknie na komputerze albo `"sheet"` w panelu na telefonie.
- `data-pinned` i `data-locked` mają wartość `"true"`, gdy okno jest przypięte lub zablokowane.
- `data-window-control` określa przycisk paska tytułu: `"pop-out"`, `"pin"`, `"lock"`, `"close"` lub `"put-back"`. Włączony przycisk przypięcia lub blokady ma też `aria-pressed="true"`.
- `data-chat-settings-control` oznacza dodatkowe przyciski paska tytułu **Chat settings**: `"reset-view"`, `"favorite-layout"` i `"tracker-panel"`. Gwiazdka ulubionego układu ma `aria-pressed="true"` i wypełnioną ikonę, gdy bieżący układ odpowiada zapisanemu ulubionemu.
- `data-edge` ma wartość `"n"`, `"s"`, `"e"`, `"w"`, `"ne"`, `"nw"`, `"se"` lub `"sw"` na odpowiednim uchwycie zmiany rozmiaru.
- Przycisk otwartej sekcji wewnątrz `.mari-drawer__header` ma `aria-expanded="true"`.
- `data-drawer-control="pop-out"` oznacza przycisk wydzielenia sekcji do osobnego okna.
- `data-outside="true"` oznacza podgląd przeciągania wystarczająco daleko poza oknem, aby po upuszczeniu powstało osobne okno.
- `data-axis` ma wartość `"x"` dla pionowej linii wyrównania, a `"y"` dla poziomej.
- `data-detached` ma wartość `"true"`, gdy sekcja jest pokazana w osobnym oknie; atrybut występuje na oknie i sekcji w jego wnętrzu. Okno wydzielonej sekcji ma nazwę `data-window="drawer:<window>:<drawer>"`, na przykład `data-window="drawer:chat-settings:chat-name"`, a `data-drawer-host` określa okno, z którego pochodzi sekcja.
- `data-dragging` ma wartość `"true"` na sekcji podczas przeciągania jej tytułu, a `data-drop-target` ma wartość `"true"` na oknie, nad którym trzymasz wydzieloną sekcję gotową do włożenia z powrotem.
- Przycisk zminimalizowanego okna ma jego `data-window` i `data-minimized="true"`, na przykład `.mari-window-bubble[data-window="control:volume"]`. Okna kontrolek mają nazwy `control:game`, `control:session`, `control:volume`, `control:assets`, `control:connected-chat`, `control:package:<package>` i `control:beholder:<package>`. Podczas przeciągania przycisku `data-dragging` ma na nim wartość `"true"`. Przycisk, który zamiast ikony pokazuje aktualne podsumowanie, na przykład zminimalizowany tracker World State, ma `data-banner="true"` i rozszerza się do szerokości tego podsumowania.
- Zablokowany przycisk, także przycisk **Chat settings**, ma `data-locked="true"`. Nadal otwiera swoje okno, ale nie da się go przesunąć, dopóki okno jest zablokowane. Użyj `.mari-window-bubble[data-locked="true"]`, aby wyróżnić takie przyciski.
- Na telefonie okna mają `data-presentation="sheet"`. Ten sam atrybut mają ich nieco większe przyciski. Przycisk **Tracker panel** to `.mari-window-bubble[data-tracker-panel-toggle="bubble"]`.
- Przycisk **Chat settings** także jest przyciskiem okna: `.mari-window-bubble[data-chat-settings-button]`. Ma `data-open="true"`, gdy **Chat settings** jest otwarte. Gdy włączone jest **Chat settings in the top bar** (ustawienia czatu na górnym pasku), telefon pokazuje go zamiast tego jako przycisk górnego paska, który ma te same dwa atrybuty, ale nie ma tej klasy.
- Wydzielona sekcja zmniejsza się do przycisku z `data-drawer-host` (oknem, z którego pochodzi). Przycisk **Put back** (włożenie z powrotem) w jej oknie to `[data-window-control="put-back"]`.

### Zmienne

Każda zmienna domyślnie korzysta ze wspólnych kolorów interfejsu czatu, więc motyw potrzebuje tylko tych zmiennych, które ma zmienić.

| Zmienna | Co ustawia |
| --- | --- |
| `--mari-window-bg` | Tło okna |
| `--mari-window-text` | Tekst w oknie |
| `--mari-window-border`, `--mari-window-border-width` | Obramowanie okna |
| `--mari-window-radius` | Zaokrąglenie narożników okna |
| `--mari-window-shadow` | Cień okna |
| `--mari-window-backdrop-filter` | Rozmycie za oknem |
| `--mari-window-header-bg`, `--mari-window-header-text`, `--mari-window-header-border` | Kolory paska tytułu |
| `--mari-window-header-padding` | Odstępy na pasku tytułu |
| `--mari-window-control-color`, `--mari-window-control-color-hover`, `--mari-window-control-bg-hover` | Przyciski paska tytułu, w tym gwiazdkę ulubionego układu |
| `--mari-window-control-color-active`, `--mari-window-control-bg-active` | Włączone przyciski paska tytułu, w tym przypięcie, blokadę i wypełnioną gwiazdkę |
| `--mari-window-control-radius`, `--mari-window-control-gap` | Zaokrąglenie i odstępy przycisków |
| `--mari-window-focus-ring` | Obrys fokusu klawiatury i okna, do którego można włożyć sekcję z powrotem |
| `--mari-window-resize-handle-size` | Szerokość krawędzi zmiany rozmiaru |
| `--mari-window-bubble-size`, `--mari-window-bubble-radius`, `--mari-window-bubble-shadow` | Rozmiar, zaokrąglenie i cień przycisku okna |
| `--mari-window-bubble-bg`, `--mari-window-bubble-bg-hover`, `--mari-window-bubble-border` | Tło i obramowanie przycisku okna |
| `--mari-window-bubble-text`, `--mari-window-bubble-text-hover` | Kolor ikony przycisku okna |
| `--mari-window-snap-guide` | Kolor linii wyrównania |
| `--mari-drawer-bg`, `--mari-drawer-border` | Tło sekcji i linię podziału |
| `--mari-drawer-header-bg`, `--mari-drawer-header-bg-hover` | Kolory nagłówka sekcji |
| `--mari-drawer-header-padding`, `--mari-drawer-body-padding-inline`, `--mari-drawer-body-padding-bottom` | Odstępy w sekcji |
| `--mari-drawer-title-color`, `--mari-drawer-icon-color`, `--mari-drawer-arrow-color` | Tekst i ikony nagłówka sekcji |
| `--mari-drawer-count-bg`, `--mari-drawer-count-text` | Plakietkę z liczbą w sekcji |

Ustaw zmienną w `:root`, aby zmienić wszystkie okna, albo na wybranym selektorze, aby zmienić jedno:

```css
:root {
  --mari-window-radius: 0.5rem;
  --mari-window-bubble-bg: #3b0764;
}

[data-window="chat-settings"] .mari-drawer[data-drawer="chat-name"] {
  --mari-drawer-border: transparent;
}
```

<a id="styling-menus"></a>
## Stylowanie menu

Menu kontekstowe, listy i selektory otwierane z pola, menu w polu czatu i u asystentki Professor Mari, okna wyskakujące z emoji i inne oraz dymki pomocy mają klasę `.mari-menu`. Wyglądają jak okna czatu, więc motyw ustawiający zmienne `--mari-window-*` dostaje pasujące menu. Aby nadać menu własny wygląd, ustaw te zmienne:

| Zmienna | Co ustawia | Bez wartości używa |
| --- | --- | --- |
| `--mari-menu-bg` | Tło menu | `--mari-window-bg`, potem `--card` |
| `--mari-menu-text` | Tekst menu; szary tekst jest z niego mieszany | `--mari-window-text`, potem `--foreground` |
| `--mari-menu-border` | Kolor obramowania menu | `--mari-window-border` |
| `--mari-menu-radius` | Zaokrąglenie rogów menu | `--mari-window-radius` |
| `--mari-menu-shadow` | Cień menu | `--mari-window-shadow` |
| `--mari-menu-backdrop-filter` | Rozmycie za menu | `--mari-window-backdrop-filter`, potem rozmycie 12 px |

Na przykład ten kod sprawia, że każde menu jest bardziej przezroczyste niż okna i ma mocniejsze rozmycie:

```css
:root {
  --mari-menu-bg: rgb(24 40 64 / 0.55);
  --mari-menu-backdrop-filter: blur(20px);
}
```

Gdy w **Settings → Appearance** włączony jest **Tint menus with the accent color** (podbarwianie menu kolorem akcentu), na tle menu leży półprzezroczysta warstwa koloru akcentu. Aby użyć innego koloru, ustaw `--mari-menu-tint` w `:root`, na przykład `--mari-menu-tint: #7cc8ff;`. Przyjmuje jeden kolor, nie gradient, i nic nie robi przy wyłączonym przełączniku. Twój kolor jest używany tak, jak go zapiszesz, więc sprawdź, czy szary tekst na nim nadal jest czytelny.

- **Model for this chat** (model dla tego czatu) pozostaje nieprzezroczysty, żeby niespokojne tło czatu nigdy nie prześwitywało przez nazwy modeli. Przy włączonym **Use widget colors in chat** podąża za `--mari-menu-bg` i `--mari-window-bg` jak inne menu.
- Przy włączonym **Use widget colors in chat** menu czatu przyjmują kolory stylu widgetów czatu, jeśli motyw nie ustawia żadnej z tych dwóch zmiennych. Zmienne `--mari-chat-*` ustalają kolory wiadomości i pól wpisywania, a nie menu.
- Tam, gdzie efekty są ograniczone, nie ma rozmycia, więc półprzezroczyste tło menu leży na nieprzezroczystym kolorze strony.
- Wiersz pod wskaźnikiem dostaje delikatny odcień koloru tekstu menu, więc pasuje do każdego tła menu. `--accent` go nie zmienia.
- Tło ustawione dla **Menus and pop-ups** (menu i wyskakujące okna) w **UI editor** (edytor interfejsu) zastępuje całe tło menu, także tło wspomnianych wyżej nieprzezroczystych menu i podbarwienie akcentem. Ustawiony tam półprzezroczysty kolor sprawia, że **Model for this chat** też staje się półprzezroczysty.
- Na telefonie wiele menu otwiera się jako panel wysuwany od dołu ekranu. Używają tych samych zmiennych, z tą różnicą, że taki panel ma własne zaokrąglenie u góry. Na urządzeniach iPhone i iPad większość takich paneli nie ma rozmycia, więc półprzezroczyste tło menu leży tam również na nieprzezroczystym kolorze strony.

## Stylowanie pływających paneli

Na komputerze panele Settings, Chats, Characters, Personas, Lorebooks, Presets, Connections i Agents mogą pływać we własnym oknie (zobacz [Pływające okno panelu obok twojej pracy (komputer)](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer)). Te okna nie są oknami czatu, więc powyższe klasy ich nie obejmują. Motyw może użyć tych:

| Element | Klasa lub atrybut |
| --- | --- |
| Warstwa, która zawiera pływający panel | `.mari-snap-float` |
| Okno panelu | `.mari-snap-float__panel` |
| Jego pasek tytułu | `.mari-snap-float__header` |
| Miejsce okna | `data-snap-float` na `.mari-snap-float`: `"free"`, gdy okno jest umieszczone w dowolnym miejscu, `"left"` albo `"right"`, gdy jest zadokowane przy krawędzi ekranu, `"max"`, gdy wypełnia ekran |

Tłem okna jest `--sidebar`, więc motyw, który ustawia `--sidebar`, już zmienia tło okna. Klas używaj do obramowań, zaokrągleń, cieni albo rozmycia za oknem. Reguły twojego motywu nadpisują wartości domyślne bez `!important`:

```css
.mari-snap-float__panel {
  backdrop-filter: blur(14px);
}

.mari-snap-float[data-snap-float="free"] > .mari-snap-float__panel {
  box-shadow:
    0 0 0 1px rgb(120 170 255 / 0.3),
    0 24px 48px -12px rgb(0 0 0 / 0.5);
}
```

Nadawaj styl tylko tym oknom. Nigdy nie używaj ich do ukrywania, zasłaniania ani przesuwania kontrolki.

## Stylowanie wiadomości, pól wpisywania i kontrolek czatu

Trzy przełączniki **Use widget … in chat** pozwalają też własnemu motywowi stosować wygląd widgetów w pozostałej części czatu. Motyw może nadpisywać poszczególne elementy za pomocą poniższych zmiennych. Jeśli nie chcesz pisać CSS, poproś asystentkę Professor Mari o pasujący motyw czatu.

| Element | Klasa |
| --- | --- |
| Pola wiadomości Roleplay i Game, uwagi poboczne Game, widgety paska HUD, panel mapy i karty postaci oraz pola wpisywania wiadomości | `.mari-chat-style-surface` |
| Dzienniki, ekwipunek, panele walki, opcje wyboru i okna dialogowe Game; panele mają też atrybut `data-game-section` ze swoją nazwą, np. `logs`, `inventory` albo `combat-actions` | `.mari-game-section.mari-chat-style-surface` |
| Treści Game w oknie, takie jak zakładka Journal, które korzystają z kolorów okna | `.mari-game-section` |
| Wiadomości Conversation (tylko czcionka i kolory) | `.mari-chat-style-conversation` |
| Tekst wiadomości Conversation bez obramowania | `.mari-chat-style-text` |
| Kontrolki czatu, w tym Calls i kontrolki grup Conversation | `.mari-chat-style-control` |
| Przyciski historii: **Load more**, **Show older**, **Show newer** (pokaż nowsze), **Latest** (najnowsze) oraz **Older** (starsze), **All** (wszystkie) i **Show more older logs** (pokaż więcej starszych dzienników) w dziennikach Game. Mają też `.mari-chat-style-control` | `.mari-chat-history-pager` |
| Wiadomość złożona z HTML, na przykład ostylowany blok od agenta. Ustawione w niej kolory tekstu zostają zachowane przy włączonym **Use widget colors in chat** | `.mari-html-content` |

| Zmienna | Co zmienia |
| --- | --- |
| `--mari-chat-font-family` | Czcionkę odpowiednich obszarów czatu |
| `--mari-chat-bg` | Tło pola; przyjmuje kolor lub gradient |
| `--mari-chat-text` | Czytelny, jednolity kolor tekstu |
| `--mari-chat-border` | Obramowanie pola; przyjmuje kolor lub gradient |
| `--mari-chat-border-color` | Jednolity kolor obramowania używany jako wartość zapasowa |
| `--mari-chat-radius` | Zaokrąglenie pól z wyjątkiem wiadomości Conversation |
| `--mari-chat-control-bg`, `--mari-chat-control-bg-hover` | Tła przycisków czatu |
| `--mari-chat-control-color`, `--mari-chat-control-radius` | Kolor ikon i zaokrąglenie przycisków czatu |
| `--mari-chat-input-bg` | Tło wewnątrz pól edycji |

Na przykład przy włączonych **Use widget font in chat** i **Use widget colors in chat**:

```css
:root {
  --mari-chat-font-family: Georgia, serif;
  --mari-chat-bg: #251e29;
  --mari-chat-text: #f4e8dc;
  --mari-chat-border: linear-gradient(100deg, #d6aa66, #dda0b2);
}
```

Nieustawione zmienne korzystają z ustawień widgetów i presetu. Aby te zmienne działały przez wbudowane style, odpowiedni przełącznik musi być włączony. Wiadomości Conversation zachowują swój kształt nawet przy włączonym **Use widget shape in chat**. Własne motywy mogą też bezpośrednio odwoływać się do klas; ozdobne przycinanie nie powinno obejmować obrysów fokusu, menu ani treści wiadomości.

Dymki w trybie Conversation mają domyślną maksymalną szerokość `32rem`. Aby ją zmienić, ustaw `--mari-conversation-bubble-max-width`, niezależnie od przełączników **Use widget … in chat**, na przykład `:root { --mari-conversation-bubble-max-width: 100%; }`. Na komputerze włączona opcja **Custom bubble width** (własna szerokość dymków) w **Settings → Appearance → Conversation presentation** ma pierwszeństwo.

Na telefonach menu z trzema kropkami rozwija się w okrągłe przyciski. Jego przycisk otwierający to `[data-chat-tools-menu-button]`, rozwinięta kolumna to `[data-chat-tools-menu]`, a każda pozycja listy ma `data-chat-tools-menu-item` ustawione na identyfikator swojego okna. Przyciski narzędzi używają `.mari-window-bubble.mari-chat-tools-button` i `data-chat-tools-menu-tool` z tym samym identyfikatorem. Kolumna nie ma ramki okna; jej przyciski korzystają z kolorów widgetów i ustawionego rozmiaru przycisków, niezależnie od trzech przełączników dla reszty czatu, a przy tym zachowują okrągły kształt.

## Stylowanie arkuszy postaci

Arkusz postaci zestawu zasad wygląda tak samo w trybie Roleplay i w trybie Game mode. Poniższe klasy i atrybuty danych pozwalają motywowi nadać mu styl.

| Część | Klasa | Atrybuty danych |
| --- | --- | --- |
| Cały arkusz | `.mari-ruleset-sheet` | `data-ruleset` (identyfikator zestawu zasad, na przykład `local/my-rules`), `data-rank-display` (`value`, `label`, `dots`, `roman` albo `number`), `data-editing="true"` podczas edycji |
| Tytuł i przycisk **Edit ruleset sheet** (edycja arkusza zestawu zasad) | `.mari-ruleset-sheet__header` | |
| Zakładki | `.mari-ruleset-sheet__tabs` | każda zakładka ma `data-tab-id` i `aria-selected` |
| Nagłówek grupy | `.mari-ruleset-sheet__heading` | |
| Pole u góry arkusza | `.mari-ruleset-sheet__field` (w `.mari-ruleset-sheet__fields`) | `data-field` albo `data-derived` dla wartości obliczanej |
| Statystyka | `.mari-ruleset-sheet__ability` (w `.mari-ruleset-sheet__abilities`); jej wynik i wartość testu to `__ability-score` i `__ability-value` | `data-ability`; grupa statystyk ma `data-section` |
| Pula, na przykład Health | `.mari-ruleset-sheet__pool` (w `.mari-ruleset-sheet__pools`) | `data-pool`; grupa pul ma `data-pool-group` |
| Tor | `.mari-ruleset-sheet__track` (w `.mari-ruleset-sheet__tracks`) | `data-track`; tor ran ma dodatkowo `data-wound="true"` |
| Stany | `.mari-ruleset-sheet__conditions` | |
| Wyszkolona umiejętność lub rzut obronny | `.mari-ruleset-sheet__rank` (w `.mari-ruleset-sheet__trained`, pogrupowane w `.mari-ruleset-sheet__rank-group`); jej ranga albo jej wartość testu, gdy zestaw zasad pokazuje rangi jako wartości testu (`data-rank-display="value"`), to `__rank-value`, wartość testu pokazywana obok niej na telefonie to `__rank-check`, a jej postęp ćwiczenia to `__practice` | `data-skill` albo `data-save`, `data-tier` (identyfikator poziomu wyszkolenia), `data-rank` (`0` bez wyszkolenia, `1` następny poziom i tak dalej) |
| Umiejętność lub rzut obronny podczas edycji arkusza | `.mari-ruleset-sheet-editor__rank` | `data-skill` albo `data-save`, `data-tier`, `data-rank` |
| Lista, na przykład Gear | `.mari-ruleset-sheet__list`; każdy wiersz to `.mari-ruleset-sheet__list-row` | `data-list`; zaznaczony wiersz ma `data-marked="true"` |

Na przykład poniższe reguły pokazują rangę 2 jednego zestawu zasad jako dwie gwiazdki. Dodaj taką parę reguł dla każdej rangi, którą chcesz zmienić. Używaj tego tylko w zestawie zasad, który pokazuje rangi jako kropki, nazwy, cyfry rzymskie albo liczby: tam, gdzie pokazuje wartości testu, `__rank-value` zawiera wartość testu, a te reguły by ją ukryły.

```css
.mari-ruleset-sheet[data-ruleset="local/my-rules"]
  .mari-ruleset-sheet__rank[data-rank="2"]
  .mari-ruleset-sheet__rank-value {
  font-size: 0;
}
.mari-ruleset-sheet[data-ruleset="local/my-rules"]
  .mari-ruleset-sheet__rank[data-rank="2"]
  .mari-ruleset-sheet__rank-value::after {
  content: "★★";
  font-size: 0.6875rem;
}
```

## Powiązane przewodniki

- [Przewodnik po stylowaniu kart w CSS](card-css-theming.md)
- [Ustawienia wyglądu](appearance-settings.md)
- [Konfiguracja serwera](../CONFIGURATION.md)
- [Dostęp zdalny: logowanie i lista dozwolonych adresów IP](../REMOTE_ACCESS.md)
