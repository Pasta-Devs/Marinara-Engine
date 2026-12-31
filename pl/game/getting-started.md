# Game mode: pierwsze kroki

Game mode zmienia aplikację Marinara Engine w jednoosobową grę fabularną prowadzoną przez postać Game Master sterowaną przez AI. Z tego przewodnika dowiesz się, jak rozpocząć grę, rozegrać pierwszą turę i znaleźć kontrolki.

Game mode to jeden z trzech trybów czatu (Conversation, Roleplay i Game mode). Game Master (GM), czyli mistrz gry, to AI, które opowiada o świecie, wciela się w każdą spotkaną postać i decyduje, co stanie się dalej, jak Dungeon Master w grze przy stole. Marinara śledzi mapę, twoją drużynę, postacie niezależne (NPC), przedmioty, zadania, czas w świecie gry i pogodę. Długą grę da się podzielić na kilka **sesji**, jak wieczory z grą w ramach jednej kampanii.

Nie trzeba używać każdej mechaniki. Możesz pominąć walkę i kości i grać dla samej historii.

## Gdzie szukać poszczególnych tematów

- [Game mode: walka](combat.md): starcia, menu akcji, obliczanie obrażeń i wydarzenia na czas.
- [Game mode: klasy MRPG](mrpg-classes.md): wybieranie klas, statystyki, poziomy i awanse klas, arkusz klas, gry współdzielone oraz przenoszenie gry Legacy.
- [Game mode: ustawienia historii](story-settings.md): kategoria treści, styl historii, przemoc i granice treści.
- [Game Mode: prowadzenie gry jako DM](running-as-dm.md): pisz sceny samodzielnie, a AI zajmie się zasadami, gdy grasz jako DM lub Co-DM.
- [Game mode: drużyna i postacie NPC](party-and-npcs.md): Character profiles, arkusze postaci i Adventure journal.
- [Game mode: sesje i zapisy gry](sessions-and-saves.md): kończenie i rozpoczynanie sesji, historia i punkty kontrolne.
- [Game mode: mapa, czas i pogoda](map-time-weather.md): widoki mapy, zegar, pogoda i morale.
- [Game mode: rzuty kośćmi i testy umiejętności](dice-and-skill-checks.md): menu kości i zasady testów umiejętności.
- [Gra z zestawem zasad](rulesets.md): zdobywanie, wybór i tworzenie zestawu zasad, jego testy i arkusz.
- [Game mode: walki według zestawu zasad](fighting-on-a-ruleset.md): bitwy rozstrzygane zgodnie z regułami zestawu zasad.
- [Game mode: widgety HUD](hud-widgets.md): widgety stanu widoczne na ekranie.
- [Zasoby gry](game-assets.md): biblioteka muzyki, dźwięków, sprite'ów i teł.
- [Przewodnik po agencie Storyboard](storyboard.md): storyboardy w trybach Game mode i Roleplay.
- [Tryb Roleplay: pierwsze kroki](../roleplay/getting-started.md): funkcja Author's notes (notatki autora) działa tu tak samo.

## Zanim zaczniesz

Potrzebna jest jedna rzecz: konto AI dla postaci GM. Jeśli nie masz jeszcze żadnego konta, zajrzyj do przewodnika [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md).

Cała reszta jest opcjonalna i domyślnie wyłączona. Możesz dodać ją później:

- **Obrazy.** Agent **Illustrator** rysuje portrety postaci NPC, tła miejsc i obrazy scen. Pobierz go z **Agents → Agent organizer** (agenci, organizowanie agentów). Wymaga konta do generowania obrazów. Bez niego nadal działa historia, śledzenie stanu i walka, ale obszary wizualne pozostają puste.
- **Efekty sceniczne z modelu wbudowanego.** Marinara może uruchomić mały model na twoim komputerze, który bez kosztów wybiera tła i muzykę. Po pobraniu staje się domyślną wartością pola **Scene effects model** (model efektów scen). Do tego czasu wartość domyślna to **Skip - use inline tags from GM** (pominięcie, użycie znaczników z tekstu GM). Zobacz [Konfiguracja modelu wbudowanego](../connections/local-model.md).
- **Storyboardy.** Pobierz agenta Storyboard, a potem włącz go dla gry. Zobacz [Przewodnik po agencie Storyboard](storyboard.md).
- **Wideo.** Konto do generowania wideo jest potrzebne tylko do filmów ze scen albo animowanych storyboardów.
- **Muzyka.** Agent **Music DJ** odtwarza muzykę z usługi Spotify, z YouTube albo z lokalnego folderu z muzyką.

## Rozpoczynanie gry

1. Kliknij **Chats** (Czaty) na górnym pasku, otwórz zakładkę **GM** i kliknij **Add** (Dodaj, przycisk **+**). Możesz też kliknąć **Game** (gra) na ekranie głównym. Otworzy się kreator konfiguracji. Zobacz [Zarządzanie listą czatów](../chats/managing-chats.md).
2. W pierwszym kroku wybierz **Model**, który obsługuje postać GM. Wybierz jedno z wcześniej dodanych kont. Jeśli lista jest pusta, najpierw dodaj konto. Do generowania świata wybierz mocny płatny model (zobacz [Wybór modelu](#choosing-a-model)).
3. W każdym kroku klikaj **Next** (dalej). Każde inne pole ma wartość domyślną, więc możesz po prostu przejść przez kreator.
4. W ostatnim kroku kliknij **Create world** (utworzenie świata). Podczas budowania świata przycisk pokazuje **Generating world…** (generowanie świata). To jedno duże zapytanie do twojego modelu, więc poczekaj, aż się zakończy.
5. Gdy świat jest gotowy, ekran gry pokazuje **Start game** (rozpoczęcie gry). Kliknij ten przycisk. Postać GM pisze wtedy pierwszą wiadomość.

Gdy własne widgety HUD są włączone (domyślnie tak jest), pod przyciskiem **Start game** znajduje się przycisk **Review starting widgets** (przegląd widgetów początkowych). Możesz go pominąć albo najpierw zmienić w nim widgety startowe. Zobacz [Game mode: widgety HUD](hud-widgets.md).

> **Wskazówka:** Jeśli dopiero poznajesz Game mode, zostaw opcję **Game Master mode** (tryb mistrza gry) na wartości **Standalone GM** (samodzielny GM). Marinara zbuduje dla ciebie złośliwego narratora.

Jeśli coś nie zadziałało, zajrzyj do sekcji [Generowanie świata kończy się błędem formatu JSON albo błędem 422](#world-generation-fails-with-a-json-or-422-error).

### Kreator konfiguracji

| Krok | Co ustawiasz |
| --- | --- |
| **Connection** (połączenie) | **Game name** (nazwa gry), **Model**, który obsługuje postać GM, oraz opcjonalny **Scene effects model**. Każda nowa gra to gra **VN**. |
| **World** (świat) | Gatunek, realia, ton, poziom trudności, klasyfikacja treści, styl historii, przemoc, granice treści i język. **Combat preference** (preferowany rodzaj walki) to **Turn-based**, **Tactical**, **Choose Your Action** albo **Narrated** (zobacz [Walka](combat.md)). Każda nowa gra korzysta z klas **MRPG** (Marinara RPG) (zobacz [Klasy MRPG](mrpg-classes.md)). Gdy jest zainstalowany zestaw zasad, pojawia się wybór **Rules** (zasady) (zobacz [Wybór zasad](#choose-rules)). |
| **Party** (drużyna) | Twoja persona (postać, w którą się wcielasz), **Game Master mode**, członkowie drużyny i **GM intro message** (wiadomość otwierająca GM; zobacz [Wiadomość otwierająca GM](#the-gm-intro-message)). Początkowe drzewko MRPG każdego członka wynika z sekcji **Game mode** na jego karcie (zobacz [Wybieranie drzewek postaci](mrpg-classes.md#choose-a-characters-trees)). |
| **Goals** (cele) | Czego oczekujesz od przygody. |
| **Lorebooks** (lorebooki) | Lorebooki, które postać GM traktuje jako kanon. Lorebook to zbiór faktów o świecie w tle. Zobacz [Lorebooki](../lorebooks/overview.md). |
| **Features** (funkcje) | **Enable agents** (włączenie agentów), a pod nim karta każdego pobranego agenta (**Illustrator**, **Music DJ**, **Lorebook Keeper**), a także **Custom HUD widgets** (własne widgety HUD), **Quick time events** (wydarzenia na czas) i **Start muted** (start z wyciszonym dźwiękiem). |
| **GM** | Styl prezentacji i **GM prompt** (prompt GM). |

Pomysły podsuwane przy realiach i celach zmieniają się przy każdym otwarciu kreatora. W grze Tactical postać GM pisze krótki opis każdej walki, a Marinara buduje na jego podstawie planszę. Zobacz [Game mode: walka](combat.md#tactical-battles-and-terrain).

Krok **World** zawiera też opcje walki. Zobacz [Walka](combat.md).

| Opcja | Domyślnie | Co robi |
| --- | --- | --- |
| **GM directs bosses** (Mistrz gry kieruje bossami) | Włączone | GM decyduje o turach bossów za pomocą twojego połączenia GM, co może chwilę potrwać. Zwykłymi wrogami steruje gra, chyba że zestaw zasad gry powierza przeciwników mistrzowi gry (zobacz [Tekst mistrza gry](../extending/ruleset-sheets.md#game-master-text)). |
| **Mistrz gry kieruje też imiennymi i genialnymi przeciwnikami** | Włączone | Widoczne, gdy **GM directs bosses** jest włączone. GM kieruje także postaciami mającymi imiona i bardzo sprytnymi wrogami. |
| **Companions fight on their own** (Towarzysze walczą samodzielnie) | Włączone | Wyłącz, żeby samodzielnie kierować całą drużyną. |
| **Let cruel opponents strike the fallen** (Pozwól okrutnym przeciwnikom atakować powalonych) | Wyłączone | Przeciwnicy oznaczeni jako okrutni, tacy jak ghule lub diabły, mogą atakować postać, która już leży i umiera. |
| **Permadeath** | Wyłączone | Tylko nowe gry. Członek drużyny, który padnie w walce i nie zostanie uratowany przed jej końcem, umiera na stałe. Zobacz [Arkusz postaci](mrpg-classes.md#the-character-sheet). |

Gdy agent [World Maps](../agents/hierarchical-maps.md) jest pobrany, a **Enable agents** jest włączone, krok **Features** może też przygotować szkic mapy **Hierarchical world map** (hierarchiczna mapa świata), użyć zapisanego szablonu mapy albo podłączyć udostępniony świat.

<a id="defaults-worth-knowing"></a>

### Wartości domyślne, które warto znać

| Ustawienie | Domyślnie | Uwagi |
| --- | --- | --- |
| Genre | Fantasy | Można wybrać kilka, a także dopisać własne. |
| Tone | Heroic | Można wybrać kilka. |
| Difficulty | Normal | **Casual**, **Normal**, **Hard** albo **Brutal**. Wyższe ustawienia utrudniają walki: w grze MRPG dodają liczniejszych i silniejszych przeciwników (zobacz [Walki w grze MRPG](combat.md#battles-in-an-mrpg-game)), a w grze Legacy zwiększają obrażenia zadawane przez wrogów (zobacz [Skalowanie trudności](combat.md#difficulty-scaling)). |
| Content rating (sexual content) (Kategoria treści (treści seksualne)) | SFW | **SFW** albo **NSFW**. Dotyczy wyłącznie treści seksualnych. NSFW dopuszcza je, ale ich nie wymusza. |
| Story style (Styl historii) | Standard (Standardowy) | **Gentle** (Łagodny) oznacza mniej stresującą grę prowadzoną przez GM. Zobacz [Game mode: ustawienia historii](story-settings.md). |
| Violence (Przemoc) | Serious (Poważna, SFW) albo Graphic (Dosłowna, NSFW) | **Mild** (Łagodna), **Serious** albo **Graphic**. Ustawiana niezależnie od kategorii treści. |
| Content boundaries (Granice treści) | Brak | Tematy, które GM pomija w historii. |
| Language | English | W tym języku powstaje cały tekst w grze. |
| Game Master mode | Standalone GM | **Character GM** (GM z karty postaci) używa jednej z twoich kart postaci jako postaci GM. |
| Scene effects model | Built-in model | Dopiero po jego pobraniu. Do tego czasu wartość domyślna to **Skip - use inline tags from GM**. |
| Enable agents | Off | Włącz, żeby zobaczyć karty agentów. |
| Illustrator | Off | Wymaga agenta Illustrator i konta do generowania obrazów. |
| Music DJ | Off | Wymaga usługi Spotify, klucza API YouTube albo lokalnego folderu z muzyką. |
| Custom HUD widgets | On | Model projektuje widgety stanu dla nowego świata. |
| Quick time events | On | Wyłącz do gry z czytnikiem ekranu albo bez limitów czasu. |
| Start muted | Off | Gra zaczyna się z wyciszonym całym dźwiękiem. |
| Game presentation | Standard | Zobacz niżej. |

<a id="the-gentle-story-style"></a><a id="change-them-during-a-game"></a>
<a id="content-boundaries"></a>
<a id="edit-the-rating-guidelines"></a>

### Styl historii, przemoc i granice treści

Krok **World** zawiera cztery ustawienia, które określają, co może się pojawić w historii i jak mocno będzie oddziaływać: **Content rating (sexual content)** (Kategoria treści (treści seksualne)), **Story style** (**Standard** lub mniej stresujący **Gentle**), **Violence** (Przemoc) i **Content boundaries** (Granice treści, czyli tematy, które GM pomija w historii). Po rozpoczęciu gry możesz zmienić je wszystkie poza kategorią treści w **Chat settings → Prompt preset** (Ustawienia czatu → Preset promptu). Zobacz [Game mode: ustawienia historii](story-settings.md), w tym [Granice treści](story-settings.md#content-boundaries) i [Edytuj wytyczne kategorii treści](story-settings.md#edit-the-rating-guidelines).

<a id="choose-rules"></a>

### Wybór zasad

Opcja **Rules** pojawia się tylko przy nowej grze i tylko wtedy, gdy zainstalowano co najmniej jeden zestaw zasad. Domyślna opcja to **Marinara's own rules** (własne zasady aplikacji Marinara): wbudowane testy d20 i arkusz postaci z sześcioma atrybutami. Zestaw zasad, na przykład **5e (SRD 5.1)**, zastępuje je testami i arkuszem postaci danego systemu gier fabularnych, a walki też może rozstrzygać według własnych zasad. Kreator pokazuje, co obejmuje każdy zestaw zasad. Po utworzeniu gry wyboru nie da się zmienić. Zobacz [Game mode: gra z zestawem zasad](rulesets.md).

<a id="the-gm-intro-message"></a>

### Wiadomość otwierająca GM

Pole **GM intro message** (w kroku **Party**) decyduje o tym, jak zaczyna się gra:

- **None** (brak, wartość domyślna): postać GM otwiera grę tak, jak uzna za stosowne.
- **Defined** (określona): wpisz pierwszą wiadomość dokładnie tak, jak ma brzmieć. Gra zaczyna się od tego tekstu, a ponowne wygenerowanie daje ten sam tekst.
- **Guided** (z przewodnikiem): opisz, jak ma wyglądać początek, na przykład gdzie się zaczyna i kto tam jest. Postać GM pisze otwarcie na tej podstawie.

Tekst może mieć do 8 000 znaków. Nie może zawierać podwójnych nawiasów klamrowych, a tekst **Guided** nie może też zawierać nawiasów kwadratowych. Pole informuje, gdy tekstu nie da się użyć. Niektóre gry mają wprowadzenie ustalone przez twórcę. Pole pokazuje je wtedy jako zablokowane i nie da się go zmienić.

### Prezentacja Storyboard optimized

W kroku **GM** opcja **Game presentation** (prezentacja gry) może mieć wartość **Standard** albo **Storyboard optimized** (zoptymalizowana pod storyboard). **Storyboard optimized** korzysta z promptu Storyboard Game prompt, który kształtuje tury postaci GM w wizualne momenty gotowe do sfilmowania. Nie pobiera ani nie włącza agenta Storyboard, nie włącza generowania obrazów ani wideo i nie zmienia twoich kont. Po utworzeniu gry skonfiguruj to w **Chat settings → Agents → Storyboards** (ustawienia czatu, agenci, storyboardy).

Edytor **GM prompt** pokazuje podgląd promptu dla wybranej prezentacji. Jeśli zostawisz tekst bez zmian, nadal wybrany jest wbudowany preset. Jeśli go edytujesz, twój tekst zastępuje preset.

Alternatywne jednoujęciowe zestawienie w stylu anime pozostaje dostępne po konfiguracji: wybierz **Anime episode director** dla planera **Animation planner** (planer animacji) i **Anime Game video** dla promptu Storyboard video prompt.

## Rozgrywanie pierwszej tury

Wpisz, co robi albo mówi twoja postać, i wyślij wiadomość. Postać GM odpowiada, aktualizuje świat i może poprosić o rzut kością albo rozpocząć walkę.

Przycisk z dymkiem obok przycisku dołączania plików, z podpowiedzią **Choose who to address** (wybór adresata), ustala, do kogo trafia twoja wiadomość:

| Tryb | Co robi |
| --- | --- |
| Domyślny | Wiadomość trafia do sceny jako działanie albo kwestia dialogowa. Postać GM i drużyna odpowiadają w ramach historii. |
| **Talk to party** (rozmowa z drużyną) | Dodaje znacznik `[To the party]` i kieruje wypowiedź do towarzyszy. Widoczny tylko wtedy, gdy drużyna nie jest pusta. |
| **Talk to GM** (rozmowa z GM) | Dodaje znacznik `[To the GM]` i zadaje pytanie postaci GM poza rolą, na przykład "Czy moja postać wie o świątyni?". |

Aktywny tryb ma w menu oznaczenie **On** (włączony). Kliknij tę samą pozycję jeszcze raz, żeby go wyłączyć.

<a id="interrupt-the-gm"></a>

### Przerywanie mistrzowi gry

Gdy GM pisze, możesz mu przerwać przyciskiem **Interrupt** (Przerwij). Wpisany tekst nie jest wysyłany, dopóki go nie wyślesz.

1. Kliknij **Interrupt**. Otworzy się okno **Attempt to interrupt?** (Spróbować przerwać?).
2. Wybierz jedną z opcji:
   - **Anuluj** pozwala postaci GM pisać dalej.
   - **Force interrupt** (Wymuś przerwanie) natychmiast zatrzymuje narrację. GM nie dowiaduje się o przerwaniu. Pole wiadomości otrzymuje zielone obramowanie.
   - **Spróbuj przerwać** podejmuje próbę przerwania w ramach fabuły, której GM może się oprzeć. Pole wiadomości zmienia kolor na czerwony, a aplikacja pokazuje podpowiedź "using dice recommended" i pulsujący przycisk kości. Rzut kośćmi może pomóc.
3. Wpisz wiadomość i wyślij ją.

Jeśli zmienisz zdanie, naciśnij **Resume** (Wznów). Anuluje to oczekujące przerwanie, a narracja jest kontynuowana.

<a id="the-games-controls"></a>

## Kontrolki gry

Na komputerze kontrolki otwierają się przyciskami blisko prawego górnego rogu czatu. Na telefonie znajdziesz je w ruchomym menu **Chat tools** (narzędzia czatu) z trzema kropkami.

| Kontrolka | Co zawiera |
| --- | --- |
| **Game controls** (Kontrolki gry, ikona kontrolera do gier) | **Retry turn**, **Retry scene analysis**, **Retry Music DJ** (gdy Music DJ odtwarza muzykę) i **Retry assets image generation**. Przy tle ze storyboardu także ponowne odtwarzanie, odtwarzanie/pauza i wyciszenie. **Edit game data** (edycja danych gry) pozwala ręcznie poprawić zapisane dane (zobacz [Ręczna edycja danych gry](sessions-and-saves.md#editing-game-data-by-hand)). **Checkpoints** (punkty kontrolne) cofa grę do wcześniejszego momentu (zobacz [Jak gra zapisuje postępy](sessions-and-saves.md#how-your-game-saves)). |
| **Session** (sesja, ikona pióra) | Historia sesji, dziennik i kontrolki sesji. Zobacz [Game mode: sesje i zapisy gry](sessions-and-saves.md). |
| **Volume** (głośność, ikona głośnika) | Głośność **Master**, **Music**, **Sound effects**, **TTS** i **Ambient**. |
| **Game assets** (zasoby gry, ikona folderu) | Multimedia sceny i Asset browser. Zobacz [Zasoby gry](game-assets.md). |
| **Connected chat** (połączony czat) | Widoczna, gdy gra jest połączona z czatem Conversation. Zobacz [Łączenie czatu Conversation z czatem Roleplay lub Game](../chats/connected-chats.md#switching-between-connected-chats). |

Wybierz narzędzie, żeby otworzyć je w ruchomym oknie na komputerze albo w panelu na całą szerokość ekranu na telefonie. Na komputerze przeciągnij przycisk narzędzia, żeby go przenieść. Na telefonie przesuń menu z trzema kropkami albo je odblokuj, żeby zmienić kolejność narzędzi w środku. Zobacz [Okna narzędzi i ich przyciski](../chats/windows-and-layouts.md#control-windows-and-their-buttons).

Kontrolkę możesz też trzymać wewnątrz **Chat settings**. Otwórz okno kontrolki i wybierz **Put back in Chat settings** (przeniesienie do Chat settings). Pojawi się tam jako rozwijana sekcja, a jej przycisk wydzielenia znów zmieni ją w okno. Każda gra zapisuje twój wybór. **Reset view** (przywrócenie widoku) przywraca początkowy układ.

**Character profiles** (profile postaci) zostaje poza menu Chat tools zarówno na komputerze, jak i na telefonie. Przeciągnij przycisk z portretem w wybrane miejsce, a potem otwórz go, żeby wybrać członka drużyny i obejrzeć albo edytować jego arkusz postaci. Na telefonach **Map** (mapa) też ma własny ruchomy przycisk. Oba przyciski korzystają z twojego stylu widgetów czatu, zapisują swoje położenie dla tej gry i można je zablokować z poziomu otwartego okna.

<a id="choosing-a-model"></a>

## Wybór modelu

Generowanie świata to najtrudniejsza część trybu Game mode. Wymaga od modelu jednego długiego, ścisłego dokumentu JSON (formatu tekstowego, który musi być bezbłędny, inaczej gra go nie odczyta) bez brakujących pól. Model, który dobrze radzi sobie z czatem, i tak może polec na tym kroku.

- Do generowania świata użyj mocnego, aktualnego modelu z najwyższej półki na płatnym koncie. W 2026 roku gracze zgłaszają dobre wyniki z flagowych modeli największych dostawców, takich jak Anthropic Claude, OpenAI GPT i Google Gemini. Nazwy modeli często się zmieniają, więc traktuj je jako przykłady, a nie stałą listę.
- Najtańsze polecane przez nas modele, oba przetestowane w rozgrywce na dzień 31 października 2026 roku, to DeepSeek V4 Flash i Claude Haiku 5.5.
- Do późniejszych tur czasem wystarcza tańszy model, bo tury wymagają narracji, a nie ścisłego formatu JSON. Jeśli postać GM zapomina o postaciach NPC albo przeczy wcześniejszym szczegółom, wróć do mocniejszego modelu.
- Unikaj darmowych modeli i automatycznego doboru modelu przy generowaniu świata. Zapytanie może trafić do małego modelu, który nie utworzy poprawnego formatu JSON. Małe modele z otwartymi wagami zwykle też zawodzą.

Pełny opis parametrów znajdziesz w przewodniku [Parametry generowania](../prompts/generation-parameters.md).

## Ile kosztuje tura

Game mode wysyła do AI trzy rodzaje zapytań:

1. **Generowanie świata.** Raz, po kliknięciu **Create world** (Utwórz świat). Jedno duże zapytanie, które zwraca opis świata, mapę startową, postacie NPC, arkusze postaci drużyny i widgety.
2. **Tury rozgrywki.** Każda wiadomość buduje świeży prompt z aktualnym stanem gry. Postać GM opowiada dalszy ciąg i aktualizuje świat. Matematykę rund walki liczy silnik, a nie model, więc wyniki są uczciwe.
3. **Podsumowania sesji.** Po zakończeniu sesji postać GM pisze streszczenie i notatki o ciągłości. Na starcie następnej sesji pisze krótką wiadomość pomostową. Starsze sesje są kompresowane do streszczeń, dzięki czemu długie kampanie mieszczą się w tym, co model może przyjąć.

<a id="optional-tool-planning-and-lore-searches"></a>

## Opcjonalne planowanie narzędzi i wyszukiwanie w lorebookach

Podczas gry otwórz **Chat settings → Function calling** (ustawienia czatu, wywoływanie funkcji).

- **Let the GM search lore** (pozwól postaci GM przeszukiwać lorebooki) pozwala postaci GM wyszukiwać fakty z lorebooków według znaczenia. Najpierw włącz wektoryzację lorebooków i zwektoryzuj ich wpisy. Wyszukiwanie uwzględnia włączone lorebooki, foldery i przełączniki wpisów dla danego czatu. Korzysta z twojego konta do embeddingów i może dodać zapytanie do modelu. W czatach Game wyszukiwanie w lorebookach wymaga tego przełącznika, nawet gdy **Enable tool use** (zezwolenie na korzystanie z narzędzi) jest włączone. Przy wyłączonym przełączniku `search_lorebook` jest niedostępne w selektorze narzędzi.
- **Game tool provider** (dostawca narzędzi gry) ma domyślną wartość **Same as narrator** (takie samo jak narrator), która zachowuje zwykłą pętlę narzędzi (do czterech rund narzędzi na turę). Wybór innego konta uruchamia jedno osobne zapytanie planujące przed narracją. Ten model wybiera narzędzia, a narrator otrzymuje ich wyniki jako tekst. Kosztuje to jedno dodatkowe zapytanie na turę na tym koncie. Tańszy model może obniżyć koszt, ale może wybrać inne narzędzia. Jeden przebieg planowania nie może po pierwszym wyszukiwaniu uruchomić kolejnego.
- **Finish rolled turns in one request** (kończenie tur z rzutami jednym żądaniem) jest domyślnie włączone i oszczędza jedno zapytanie w turach z rzutem kośćmi. Zobacz [Game mode: rzuty kośćmi i testy umiejętności](dice-and-skill-checks.md#finishing-a-rolled-turn-in-one-request).

Konta subskrypcyjne Claude i Grok nie obsługują natywnych wywołań narzędzi. Kontrolki to wyjaśniają i pozostają wyłączone, dopóki nie wybierzesz obsługiwanego dostawcy w polu **Game tool provider**. Polecenia tekstowe i znaczniki kości nadal działają. Jeśli osobnego konta brakuje albo jego zapytanie się nie powiedzie, tura zgłasza błąd zamiast prowadzić narrację bez pracy narzędzi.

Jeśli lokalne modele współdzielą ograniczoną pamięć GPU, otwórz **Chat settings → Agents** (ustawienia czatu, agenci) i włącz **Run Game tasks one at a time** (wykonuj zadania Game pojedynczo). Narracja, agenci i multimedia sceny czekają wtedy na siebie w obrębie tego czatu Game. Opcja jest domyślnie wyłączona i nie rezerwuje GPU względem innych czatów ani aplikacji.

## Włączanie agentów

Agenci to opcjonalni pomocnicy AI, którzy działają obok postaci GM. Wysyłają dodatkowe zapytania, więc podnoszą koszty. Aby ich użyć, otwórz podczas gry **Chat settings → Agents** i włącz **Enable agents**. W trybie Game mode przydają się dwaj:

- **Game session keeper** pomaga utrzymać ciągłość między sesjami.
- **Music DJ** dobiera muzykę w tle.

**Review agent outputs** (przeglądanie wyników agentów) pozwala sprawdzić, co wytworzył agent. Zobacz [Agenci: pomocnicy AI w czatach](../agents/agents-overview.md).

## Rozwiązywanie problemów

<a id="world-generation-fails-with-a-json-or-422-error"></a>

### Generowanie świata kończy się błędem formatu JSON albo błędem 422

Najpewniej model nie zdołał utworzyć kompletnego dokumentu JSON. Wypróbuj kolejno te kroki.

1. Sprawdź, z jakiego modelu korzysta postać GM. Jeśli to model darmowy albo dobierany automatycznie, przełącz się na mocny model płatny.
2. Spróbuj jeszcze raz. Część błędów zdarza się jednorazowo.
3. Skróć długie pole realiów albo preferencji. Długie dane wejściowe zostawiają mniej miejsca na JSON.

Jeśli zapytanie prawie się udało, Marinara proponuje okno dialogowe **Repair game setup JSON** (naprawa danych JSON konfiguracji gry) z surowym wynikiem modelu w edytorze z numerami linii. Linia stanu mówi, czy JSON jest poprawny, albo pokazuje błąd odczytu. Kliknij **Format** (formatowanie), żeby uporządkować poprawny JSON, a potem **Apply repaired JSON** (zastosowanie naprawionego JSON), żeby użyć poprawki bez płacenia za ponowienie. Podobne okno, na przykład **Repair session 2 summary JSON**, pojawia się przy podsumowaniach sesji i innych uporządkowanych zapytaniach. Więcej sposobów naprawy znajdziesz w przewodniku [Rozwiązywanie problemów w aplikacji Marinara Engine](../TROUBLESHOOTING.md).

### Postać GM opowiada pogodnie mimo wybranego mrocznego tonu

Sprawdź, czy ustawienie **Story style** gry ma wartość **Standard**: **Gentle** celowo łagodzi niepowodzenia (zobacz [Łagodny styl historii](story-settings.md#the-gentle-story-style)). Część modeli pozostaje radosna. Dopisz wyraźną instrukcję w polu preferencji w kreatorze, na przykład "utrzymuj ponury ton narracji, nie łagodź porażek". Albo przełącz się na model, którego domyślny głos pasuje do tonu.

<a id="the-model-declines-a-turn"></a>

### Model odmawia napisania tury

Powiadomienie **The model declined this request** informuje, że model odmówił napisania tury. Niektóre modele odmawiają z powodu konkretnych sformułowań w wytycznych kategorii treści gry, presecie lub karcie postaci. Spróbuj kolejno:

1. Ponów turę. Niektóre odmowy zdarzają się tylko raz.
2. Jeśli wytyczne kategorii treści zostały zmienione, otwórz **Chat settings → Prompt preset** i przywróć w **Rating guidelines** wbudowany tekst.
3. Wypróbuj w tej grze inny model.
